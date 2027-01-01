import { callCalendarGemini } from "../lib/gemini.js";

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
function safeFallback(item, reason="Konteks berita belum cukup untuk menyimpulkan arah USD dan emas.") {
  return {
    id:item.id,usdBias:"BUTUH VERIFIKASI",goldBias:"BUTUH VERIFIKASI",
    confidence:"LOW",needsVerification:true,reason,watch:"Buka sumber asli dan tunggu konfirmasi DXY, yield AS, serta reaksi XAUUSD."
  };
}
function cleanRow(row,item) {
  const valid=new Set(["BULLISH","BEARISH","NETRAL","BUTUH VERIFIKASI"]);
  const usd=String(row?.usdBias||"").toUpperCase(),gold=String(row?.goldBias||"").toUpperCase();
  const needs=Boolean(row?.needsVerification)||!valid.has(usd)||!valid.has(gold)||usd==="BUTUH VERIFIKASI"||gold==="BUTUH VERIFIKASI";
  return {
    id:item.id,
    usdBias:valid.has(usd)?usd:"BUTUH VERIFIKASI",
    goldBias:valid.has(gold)?gold:"BUTUH VERIFIKASI",
    confidence:["LOW","MEDIUM","HIGH"].includes(String(row?.confidence||"").toUpperCase())?String(row.confidence).toUpperCase():"LOW",
    needsVerification:needs,
    reason:String(row?.reason||"Konteks berita belum cukup untuk disimpulkan.").slice(0,650),
    watch:String(row?.watch||"Verifikasi sumber asli dan reaksi pasar.").slice(0,220)
  };
}

export default async function handler(req,res) {
  res.setHeader("Cache-Control","no-store, max-age=0, must-revalidate");
  if(req.method!=="POST")return res.status(405).json({ok:false,error:"Use POST"});
  const rawItems=Array.isArray(parseBody(req).items)?parseBody(req).items.slice(0,24):[];
  if(!rawItems.length)return res.status(400).json({ok:false,error:"Tidak ada headline untuk dianalisis."});
  const input=rawItems.map((item,id)=>({
    id,title:String(item.title||"").slice(0,220),
    description:String(item.description||"").slice(0,500),
    source:String(item.source||"").slice(0,80),
    publishedAt:String(item.publishedAt||"").slice(0,40)
  }));
  const results=[],engines=[],models=[];
  const system=`Kamu analis berita makro AS dan pasar emas. Jawab Bahasa Indonesia. Gunakan hanya judul, deskripsi, sumber, tanggal. Jangan mengaku membaca artikel lengkap atau mencari web. Nilai isi dan transmisi, bukan kata kunci. USD bias dan Gold bias harus salah satu BULLISH, BEARISH, NETRAL, BUTUH VERIFIKASI. Jika konteks, aktor, arah kebijakan, angka, atau mekanisme tidak jelas, pilih BUTUH VERIFIKASI untuk bias terkait dan confidence LOW. Jangan anggap semua berita geopolitik bullish emas. Pertimbangkan ekspektasi Fed, DXY, US Treasury/real yield, risk sentiment, energi, safe haven, dan permintaan emas. NETRAL hanya bila konteks cukup tetapi transmisi pasar memang tidak jelas/kecil. Jangan buat target harga atau sinyal entry. Kembalikan JSON saja: {"results":[{"id":0,"usdBias":"...","goldBias":"...","confidence":"LOW","needsVerification":true,"reason":"maksimal 2 kalimat, sebut mekanisme","watch":"satu konfirmasi penting"}]}.`;
  for(let offset=0;offset<input.length;offset+=8){
    const chunk=input.slice(offset,offset+8);
    try{
      const ai=await callCalendarGemini(system,JSON.stringify(chunk),950);
      const parsed=parseJsonLoose(ai.text);
      const rows=Array.isArray(parsed?.results)?parsed.results:[];
      const byId=new Map(rows.filter(x=>Number.isInteger(x.id)).map(x=>[x.id,x]));
      for(const item of chunk){
        const row=byId.get(item.id);
        results.push(row?cleanRow(row,item):safeFallback(item,"AI tidak mengembalikan hasil terstruktur untuk berita ini; konteks tidak dipaksakan."));
      }
      if(ai.engine)engines.push(ai.engine);
      if(ai.model)models.push(ai.model);
    }catch(error){
      console.error("[News AI batch]",offset,String(error?.message||error));
      for(const item of chunk)results.push(safeFallback(item,"Layanan analisis sedang terbatas atau respons tidak valid. Judul/deskripsi belum cukup untuk memberi bias yang aman."));
    }
  }
  results.sort((a,b)=>a.id-b.id);
  return res.status(200).json({
    ok:true,engine:engines.length?[...new Set(engines)].join(" + "):"verification-fallback",
    model:models.length?[...new Set(models)].join(" + "):"not-available",
    results,verifiedCount:results.filter(x=>!x.needsVerification).length,
    verificationCount:results.filter(x=>x.needsVerification).length
  });
}
