import { getSnapshot } from "../lib/server.js";
import { callGemini } from "../lib/gemini.js";
function parseBody(req){if(req.body&&typeof req.body==="object")return req.body;if(typeof req.body==="string"){try{return JSON.parse(req.body)}catch{}}return{};}
function compact(s){return{timestamp:s.timestamp,apiStatus:s.apiStatus,quotes:s.quotes||{},fred:s.fred||{},calendar:(s.calendar||[]).slice(0,45),news:(s.news||[]).slice(0,35),cot:s.cot||null}}

function extractBias(mode, analysis) {
  const value = String(analysis || "");
  if (mode === "geopolitical") {
    const match = value.match(/GEOPOLITICAL\s+BIAS\s*:\s*(BULLISH GOLD|BEARISH GOLD|MIXED-WAIT)/i);
    const token = match?.[1]?.toUpperCase() || "";
    return { bias: token.startsWith("BULLISH") ? "BULLISH" : token.startsWith("BEARISH") ? "BEARISH" : "NEUTRAL", conviction: null };
  }
  const biasMatch = value.match(/BIAS\s+XAUUSD\s*:\s*(BULLISH|BEARISH|NEUTRAL(?:[- /]WAIT)?)/i);
  const convictionMatch = value.match(/CONVICTION\s*:\s*(LOW|MEDIUM|HIGH)/i);
  const token = biasMatch?.[1]?.toUpperCase() || "";
  return { bias: token.startsWith("BULLISH") ? "BULLISH" : token.startsWith("BEARISH") ? "BEARISH" : token ? "NEUTRAL" : null, conviction: convictionMatch?.[1]?.toUpperCase() || null };
}

const SYSTEM="Kamu adalah DAFFAFX Institutional Macro & Geopolitical Intelligence. Jawab Bahasa Indonesia, profesional dan berbasis data input. Pisahkan fakta, interpretasi, dan skenario. Jangan mengarang angka, harga, kejadian, sumber, atau status live. FRED umumnya periodik/tertinggal; jangan sebut tick real-time. Actual null berarti belum rilis. Analisis transmisi ke XAUUSD melalui inflasi, tenaga kerja, pertumbuhan, The Fed, DXY, nominal/real yield, energi dan geopolitik. Jika data kurang atau sinyal silang, simpulkan WAIT / NO TRADE. Sebutkan data yang tidak tersedia."; 
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store, max-age=0, must-revalidate");
 if(req.method!=="POST")return res.status(405).json({ok:false,error:"Use POST"});
 const mode=String(parseBody(req).mode||"fundamental");
 if(mode!=="fundamental"&&mode!=="geopolitical"&&mode!=="quick")return res.status(400).json({ok:false,error:"Unknown mode"});
 try{const s=compact(await getSnapshot(false));
 const task=mode==="quick"?"Analisis cepat bias fundamental XAUUSD dari snapshot terbaru. Balas ringkas dan awali persis dengan dua baris: BIAS XAUUSD: BULLISH / BEARISH / NEUTRAL-WAIT dan CONVICTION: LOW / MEDIUM / HIGH. Lalu maksimal 3 poin: faktor pendukung, faktor penekan/konflik, dan alasan WAIT bila data tidak cukup. Prioritaskan perubahan DXY, US02Y/US05Y/US10Y/US30Y, real yield DFII10, VIX (utamakan quote tersedia; fallback CBOE VIX via FRED adalah daily close dan wajib sebut tanggal observasi, bukan intraday), S&P500, data Actual vs Forecast AS yang sudah rilis, berita terbaru, dan CFTC COT hanya sebagai konteks mingguan. Gunakan hanya angka yang ada di snapshot; sebutkan tanggal data. Jika sinyal saling bertentangan, feed stale, atau data inti kurang, pilih NEUTRAL-WAIT dan conviction LOW. Jangan keluarkan entry, target, atau klaim real-time untuk data periodik. Batasi 130 kata.":mode==="geopolitical"?"Awali jawaban dengan baris persis: GEOPOLITICAL BIAS: BULLISH GOLD / BEARISH GOLD / MIXED-WAIT. Lalu buat monitor risiko geopolitik XAUUSD. Kelompokkan konflik/aktor/wilayah, sanksi/tarif, jalur perdagangan, energi/minyak, eskalasi/de-eskalasi. Tiap isu: headline, sumber, tanggal, status verifikasi (headline saja/data tak cukup/didukung), tahap, risiko LOW/MEDIUM/HIGH hanya bila didukung, transmisi ke emas/DXY/US10Y/minyak, horizon, indikator pantauan, invalidasi. Jangan menyatakan kejadian aktif dari judul lama. Bedakan fakta berita dari interpretasi pasar.":"Awali jawaban dengan dua baris persis: BIAS XAUUSD: BULLISH / BEARISH / NEUTRAL-WAIT dan CONVICTION: LOW / MEDIUM / HIGH. Lakukan analisis fundamental multi-faktor XAUUSD: kondisi makro AS, CPI/PCE/PPI, tenaga kerja, pertumbuhan, The Fed hawkish/dovish, DXY, US02Y/US05Y/US10Y/US30Y, real yield, VIX (jika dari FRED VIXCLS, gunakan sebagai daily close dan sebut tanggal observasi; jangan klaim intraday), S&P 500, energi, berita, geopolitik, intermarket confirmation/divergence, dan CFTC Gold COT positioning. Gunakan COT hanya sebagai positioning mingguan (posisi Selasa, umumnya terbit Jumat), bukan order flow real-time. Hitung non-commercial net (bukan Managed Money) dan perubahan mingguannya hanya dari data CFTC Legacy yang tersedia. Jangan samakan COT dengan seluruh pasar spot atau ETF flow. Buat tiga skenario bullish/base/bearish dengan pemicu, konfirmasi, faktor penentang, invalidasi, dan horizon. Sebutkan angka dan tanggal yang benar-benar tersedia, arah dampak, keterbatasan data. Beri conviction hanya sesuai kelengkapan serta keselarasan data. Jika FRED tidak tersedia, nyatakan indikator FRED tidak tersedia dan jangan mengarang nilainya. Jika sinyal silang/data kurang, gunakan NEUTRAL-WAIT. Jangan pastikan BUY/SELL.";
 const ai=await callGemini(SYSTEM,task+"\n\nSNAPSHOT:\n"+JSON.stringify(s),mode==="quick"?420:2200); const analysis=ai.text;
 const parsed = extractBias(mode, analysis);
 return res.status(200).json({ok:true,mode,engine:ai.engine,model:ai.model,analysis,...parsed,dataTimestamp:s.timestamp,generatedAt:Date.now(),dataQuality:{fredConfigured:!!s.apiStatus?.fredConfigured,fmpConfigured:!!s.apiStatus?.fmpConfigured,newsProvider:s.apiStatus?.fmpNewsProvider,newsCount:s.news.length,calendarCount:s.calendar.length,quoteKeys:Object.keys(s.quotes),fredKeys:Object.keys(s.fred),cotAvailable:s.cot?.available!==false,cotReportDate:s.cot?.reportDate||null,cotStale:Boolean(s.cot?.stale)}});
 }catch(e){return res.status(200).json({ok:false,mode,error:String(e&&e.message||e),analysis:"AI tidak tersedia. Periksa GEMINI_API_KEY dan log deployment. Tidak ada bias yang dibuat.",generatedAt:Date.now()});}
}