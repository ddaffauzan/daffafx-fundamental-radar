import { getSnapshot } from "../lib/server.js";
import { callCalendarGemini } from "../lib/gemini.js";
function parseBody(req){if(req.body&&typeof req.body==="object")return req.body;if(typeof req.body==="string"){try{return JSON.parse(req.body)}catch{}}return{};}
function history(s){return (s?.history||[]).slice(-18).map(x=>({date:x.date,value:Number(x.value)})).filter(x=>Number.isFinite(x.value));}
function compact(s){
 const ids=["DFEDTARL","DFEDTARU","FEDFUNDS","DFF","CPIAUCSL","CPILFESL","PCEPI","PCEPILFE","PPIACO","UNRATE","PAYEMS","CES0500000003","DGS2","DGS10","DFII10","DTWEXBGS","VIXCLS"];
 const fred={};for(const id of ids){const v=s.fred?.[id];if(v)fred[id]={actual:v.actual,previous:v.previous,date:v.date,history:history(v)};}
 return {timestamp:s.timestamp,fred,quotes:s.quotes||{},calendar:(s.calendar||[]).slice(0,30),news:(s.news||[]).slice(0,16).map(n=>({title:n.title,description:n.description,source:n.source,pubDate:n.pubDate}))};
}
function valid(p){const a=[Number(p?.hike),Number(p?.hold),Number(p?.cut)];return a.every(x=>Number.isFinite(x)&&x>=0&&x<=100)&&Math.abs(a.reduce((x,y)=>x+y,0)-100)<=1;}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0, must-revalidate");
 if(req.method!=="POST")return res.status(405).json({ok:false,error:"Use POST"});
 try{
  const s=compact(await getSnapshot(false)),meetingDate=String(parseBody(req).meetingDate||"2027-01-27");
  const prompt="Buat analisis makro AS dan ESTIMASI PROBABILITAS keputusan FOMC rapat "+meetingDate+". Jawab Bahasa Indonesia dan JSON valid saja.\n"+
  "PENTING: persentase adalah estimasi model AI DaffaFx dari snapshot, BUKAN data CME FedWatch, bukan harga futures, bukan kepastian. Jangan mengaku mengambil data CME. Gunakan hanya angka pada snapshot; jika data kurang, confidence LOW dan jelaskan keterbatasan.\n"+
  "Isi probabilities.hike, probabilities.hold, probabilities.cut dengan angka 0-100 total 100. Ini penilaian model, bukan market-implied. Pertimbangkan target Fed terkini, inflasi CPI/Core CPI/PCE/Core PCE dan tren MoM/YoY bila histori memadai, pengangguran, payroll, upah, DXY, US2Y/10Y, real yield, berita relevan. Jangan menyimpulkan dari satu indikator.\n"+
  "Keluarkan JSON field meetingDate,currentTarget,probabilities:{hike,hold,cut},mostLikely,reason (maks 3 kalimat),confidence (LOW/MEDIUM/HIGH),usdBias (menguat/melemah/campuran),goldBias (BULLISH/BEARISH/NETRAL),inflationState,laborState,fedBias,macroConclusion (maks 4 kalimat). Jangan mengarang angka atau tanggal observasi.\nSNAPSHOT:\n"+JSON.stringify(s);
  const ai=await callCalendarGemini("Kamu analis makro kebijakan moneter. Dilarang mengarang data/sumber. Keluaran wajib JSON valid.",prompt,1300);
  let out;
  try {
    const raw=String(ai.text||"").trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,"").trim();
    const first=raw.indexOf("{"),last=raw.lastIndexOf("}");
    if(first<0||last<first)throw new Error("JSON object tidak ditemukan");
    out=JSON.parse(raw.slice(first,last+1));
  } catch { throw new Error("Format jawaban AI tidak valid"); }
  if(!valid(out.probabilities))throw new Error("Probabilitas AI tidak valid atau total bukan 100%");
  const lo=s.fred.DFEDTARL?.actual,hi=s.fred.DFEDTARU?.actual;
  return res.status(200).json({ok:true,...out,meetingDate,currentTarget:lo!==undefined&&hi!==undefined?String(lo)+"–"+String(hi)+"%":"Belum tersedia dari FRED",engine:ai.engine,model:ai.model,generatedAt:Date.now(),source:"DaffaFx AI estimate; not CME FedWatch"});
 }catch(e){console.error("[Fed Outlook AI]",e?.message||e);return res.status(200).json({ok:false,error:String(e?.message||e)});}
}
