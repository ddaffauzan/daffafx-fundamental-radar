import { callCalendarGemini } from "../lib/gemini.js";

// Reuse analysis for identical headlines during rapid dashboard refreshes.
let newsAiCache = { key: "", value: null, ts: 0 };

function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch {} }
  return {};
}
function parseJsonLoose(value) {
  const raw=String(value||"").replace(/^\uFEFF/,"").trim();
  const cleaned=raw.replace(/^\s*```(?:json)?\s*/i,"").replace(/\s*```\s*$/,"").trim();
  try { return JSON.parse(cleaned); } catch {}
  const start=cleaned.indexOf("{"),end=cleaned.lastIndexOf("}");
  if(start>=0&&end>start) return JSON.parse(cleaned.slice(start,end+1));
  throw new Error("Respons AI tidak berisi objek JSON yang valid.");
}
function verifyRow(item,reason) {
  return {id:item.id,usdBias:"BUTUH VERIFIKASI",goldBias:"BUTUH VERIFIKASI",confidence:"LOW",needsVerification:true,analysisSource:"VERIFICATION",reason,watch:"Buka sumber asli dan periksa DXY, yield AS, serta reaksi XAUUSD."};
}
function conservativeRule(item) {
  const text=(String(item.title||"")+" "+String(item.description||"")).toLowerCase();
  const hotInflation=/\b(cpi|core cpi|pce|core pce|inflation|inflasi)\b.{0,90}\b(hotter|higher|accelerat|surge|jump|rise|rises|increas|above forecast|beat forecast|naik|meningkat|melonjak)\b|\b(hotter than expected|above forecast|inflation heats up|inflation accelerates|inflasi lebih tinggi)\b/.test(text);
  const coolInflation=/\b(cpi|core cpi|pce|core pce|inflation|inflasi)\b.{0,90}\b(cool|cooler|slow|slows|fall|falls|drop|declin|ease|below forecast|miss forecast|turun|melandai|menurun)\b|\b(softer than expected|below forecast|inflation cools|inflasi melandai)\b/.test(text);
  const hawkish=/\b(fed|fomc|powell|federal reserve)\b.{0,90}\b(hawkish|rate hike|hikes rates|raise rates|tighten|higher for longer|kenaikan suku bunga)\b/.test(text);
  const dovish=/\b(fed|fomc|powell|federal reserve)\b.{0,90}\b(dovish|rate cut|cuts rates|lower rates|easing|pemangkasan suku bunga)\b/.test(text);
  const strongJobs=/\b(nfp|payrolls|job growth|employment|tenaga kerja)\b.{0,80}\b(strong|beat|above forecast|surge|accelerat|jobs added|menguat|di atas perkiraan)\b/.test(text);
  const weakJobs=/\b(unemployment|jobless claims|layoffs|payrolls|employment|pengangguran|klaim pengangguran)\b.{0,80}\b(rise|rises|increase|higher|weaker|miss|below forecast|surge|melemah|meningkat|di bawah perkiraan)\b/.test(text);
  const yieldsUp=/\b(yields?|treasury|us10y|us02y|obligasi AS)\b.{0,55}\b(rise|rises|higher|climb|surge|naik|meningkat)\b/.test(text);
  const yieldsDown=/\b(yields?|treasury|us10y|us02y|obligasi AS)\b.{0,55}\b(fall|falls|lower|drop|decline|turun|melemah)\b/.test(text);
  const dollarUp=/\b(dollar|usd|greenback|dolar)\b.{0,45}\b(strengthens|gains|rises|firms|surges|menguat|naik)\b/.test(text);
  const dollarDown=/\b(dollar|usd|greenback|dolar)\b.{0,45}\b(weakens|falls|slips|drops|sinks|melemah|turun)\b/.test(text);
  const bullishUsd=hotInflation||hawkish||strongJobs||yieldsUp||dollarUp;
  const bearishUsd=coolInflation||dovish||weakJobs||yieldsDown||dollarDown;
  if(bullishUsd===bearishUsd)return null;
  const reason=bullishUsd
    ?"Aturan konservatif mendeteksi sinyal inflasi/Fed/tenaga kerja/yield/USD yang cenderung mendukung dolar. Ini petunjuk awal dari headline, bukan pengganti verifikasi isi berita."
    :"Aturan konservatif mendeteksi sinyal inflasi/Fed/tenaga kerja/yield/USD yang cenderung menekan dolar. Ini petunjuk awal dari headline, bukan pengganti verifikasi isi berita.";
  return {id:item.id,usdBias:bullishUsd?"BULLISH":"BEARISH",goldBias:bullishUsd?"BEARISH":"BULLISH",confidence:"LOW",needsVerification:false,analysisSource:"RULE-BASED",reason,watch:"Konfirmasi melalui data resmi, DXY, US02Y/US10Y, real yield, dan reaksi XAUUSD."};
}
function safeRow(item,reason) { return conservativeRule(item)||verifyRow(item,reason); }
function cleanRow(row,item) {
  const valid=new Set(["BULLISH","BEARISH","NETRAL","BUTUH VERIFIKASI"]);
  const usd=String(row?.usdBias||"").toUpperCase(),gold=String(row?.goldBias||"").toUpperCase();
  const needs=Boolean(row?.needsVerification)||!valid.has(usd)||!valid.has(gold)||usd==="BUTUH VERIFIKASI"||gold==="BUTUH VERIFIKASI";
  return {id:item.id,usdBias:valid.has(usd)?usd:"BUTUH VERIFIKASI",goldBias:valid.has(gold)?gold:"BUTUH VERIFIKASI",confidence:["LOW","MEDIUM","HIGH"].includes(String(row?.confidence||"").toUpperCase())?String(row.confidence).toUpperCase():"LOW",needsVerification:needs,analysisSource:"AI",reason:String(row?.reason||"Konteks berita belum cukup untuk disimpulkan.").slice(0,500),watch:String(row?.watch||"Verifikasi sumber asli dan reaksi pasar.").slice(0,180)};
}
export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store, max-age=0, must-revalidate");
  if(req.method!=="POST")return res.status(405).json({ok:false,error:"Use POST"});
  const rawItems=Array.isArray(parseBody(req).items)?parseBody(req).items.slice(0,24):[];
  if(!rawItems.length)return res.status(400).json({ok:false,error:"Tidak ada headline untuk dianalisis."});
  const input=rawItems.map((item,id)=>({id,title:String(item.title||"").slice(0,180),description:String(item.description||"").slice(0,280),source:String(item.source||"").slice(0,70),publishedAt:String(item.publishedAt||"").slice(0,32)}));
  const cacheKey = JSON.stringify(input);
  if (newsAiCache.value && newsAiCache.key === cacheKey && Date.now() - newsAiCache.ts < 180000) {
    return res.status(200).json({ ...newsAiCache.value, cached: true });
  }
  const results=[],engines=[],models=[];
  const system=`Analis berita makro AS dan emas. Bahasa Indonesia. Gunakan hanya judul, deskripsi, sumber, tanggal; jangan mengaku membaca artikel penuh. Nilai transmisi ke USD dan XAUUSD melalui Fed, inflasi, tenaga kerja, DXY, yield/real yield, energi, dan risk sentiment. Geopolitik tidak otomatis bullish emas. Jika konteks kurang, gunakan BUTUH VERIFIKASI. Pilihan bias: BULLISH, BEARISH, NETRAL, BUTUH VERIFIKASI. Kembalikan JSON valid saja: {"results":[{"id":0,"usdBias":"...","goldBias":"...","confidence":"LOW","needsVerification":true,"reason":"maksimal 1 kalimat","watch":"konfirmasi singkat"}]}.`;
  for(let offset=0;offset<input.length;offset+=6){
    const chunk=input.slice(offset,offset+6);
    try{
      const ai=await callCalendarGemini(system,JSON.stringify(chunk),650);
      const parsed=parseJsonLoose(ai.text),rows=Array.isArray(parsed?.results)?parsed.results:[];
      const byId=new Map(rows.filter(x=>Number.isInteger(x.id)).map(x=>[x.id,x]));
      for(const item of chunk){const row=byId.get(item.id);results.push(row?cleanRow(row,item):safeRow(item,"AI tidak mengembalikan hasil terstruktur; penilaian konservatif digunakan jika konteks cukup."));}
      if(ai.engine)engines.push(ai.engine);if(ai.model)models.push(ai.model);
    }catch(error){
      const failureMessage=String(error?.message||error);
      if (/quota|rate limit|belum ada provider ai/i.test(failureMessage)) {
        console.info("[News AI] Provider sedang cooldown; memakai hasil konservatif untuk batch", offset);
      } else {
        console.error("[News AI batch]",offset,failureMessage);
      }
      for(const item of chunk)results.push(safeRow(item,"Layanan AI sedang terbatas; penilaian aturan konservatif digunakan bila sinyal headline jelas."));
    }
  }
  results.sort((a,b)=>a.id-b.id);
  const aiCount=results.filter(x=>x.analysisSource==="AI").length;
  const ruleBasedCount=results.filter(x=>x.analysisSource==="RULE-BASED").length;
  const verificationCount=results.filter(x=>x.needsVerification).length;
  const engineParts=[...new Set(engines)];if(ruleBasedCount)engineParts.push("aturan konservatif");
  const response = {ok:true,engine:engineParts.join(" + ")||"verifikasi konteks",model:[...new Set(models)].join(" + ")||"fallback",results,verifiedCount:aiCount+ruleBasedCount,aiCount,ruleBasedCount,verificationCount};
  newsAiCache = { key: cacheKey, value: response, ts: Date.now() };
  return res.status(200).json(response);
}
