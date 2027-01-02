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
 if(mode!=="fundamental"&&mode!=="geopolitical"&&mode!=="quick"&&mode!=="macro-outlook")return res.status(400).json({ok:false,error:"Unknown mode"});
 try{const s=compact(await getSnapshot(false));
 const task=mode==="macro-outlook"?"Awali dengan dua baris persis: BIAS XAUUSD: BULLISH / BEARISH / NEUTRAL-WAIT dan CONVICTION: LOW / MEDIUM / HIGH. Buat Macro Outlook AS yang menjawab kondisi disinflasi dan ruang pelonggaran Fed tanpa membuat angka proyeksi masa depan. Baca histori CPI, Core CPI, PCE, Core PCE, tenaga kerja, Fed Funds, DXY, US02Y/US10Y, real yield, VIX, serta headline berita yang tersedia. Untuk setiap seri, sebut tanggal observasi; bedakan indeks harga dari laju YoY; hitung tren hanya jika histori memadai. Jangan menyatakan keputusan FOMC mendatang sebagai fakta. Berikan status inflasi (cooling/heating/mixed), tenaga kerja, bias kebijakan (hawkish/dovish/mixed), faktor pendukung dan penentang, apa yang perlu dipantau, serta dampak potensial ke USD dan emas. Untuk berita, klasifikasikan headline yang relevan menjadi bullish/bearish/netral untuk emas, jelaskan mekanisme dan tingkat keyakinan; headline yang tidak cukup konteks harus diberi label BUTUH VERIFIKASI dan jangan dihitung sebagai netral. Jangan menyimpulkan arah hanya dari kata kunci judul. Gunakan hanya snapshot, tanpa mengarang sumber/kejadian/angka. Jika data penting hilang, sebutkan secara eksplisit dan turunkan conviction. Maksimal 650 kata.":mode==="quick"?`Analisis bias fundamental XAUUSD untuk HARI INI. Waktu server: ${new Date().toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB. Gunakan snapshot terbaru di bawah, bukan asumsi atau ingatan lama. Baca seluruh faktor yang benar-benar tersedia: harga dan perubahan XAUUSD, DXY, US02Y/US05Y/US10Y/US30Y, real yield DFII10, ekspektasi inflasi, VIX, S&P500, WTI, data FRED beserta tanggal observasi, kalender AS (Actual vs Forecast, Previous dan revisi), berita terbaru beserta sumber/tanggal/deskripsi, serta COT hanya sebagai konteks mingguan. Jangan menganggap headline lama sebagai berita hari ini. Jangan mengarang harga, angka, tanggal, sumber, rilis, atau sentimen.

METODE WAJIB:
1. Nilai transmisi ke emas, bukan sekadar membaca angka naik/turun. DXY menguat dan yield nominal/riil naik umumnya menekan emas; DXY/yield turun umumnya mendukung emas. Inflasi yang lebih panas dapat menaikkan ekspektasi suku bunga, tetapi periksa reaksi yield dan USD. Data tenaga kerja lemah dapat mendukung emas bila mendorong ekspektasi pelonggaran. Geopolitik hanya dihitung bila headline punya sumber dan konteks yang cukup.
2. Bedakan data intraday/live dari data harian FRED dan COT mingguan. Tulis tanggal observasi untuk data periodik. Tandai feed stale/tertunda. Jangan menyebut data harian sebagai live.
3. Jangan wajibkan semua instrumen tersedia. Bila satu feed hilang, lanjutkan analisis dari faktor valid lain dan turunkan conviction. Jika hanya ada satu faktor lemah, data basi, atau faktor saling bertentangan tanpa konfirmasi, pilih NEUTRAL-WAIT.
4. Berikan arah paling kuat yang didukung bukti saat ini: BULLISH bila mayoritas faktor valid mendukung emas; BEARISH bila mayoritas menekan emas; NEUTRAL-WAIT bila belum ada keunggulan arah. Jangan memilih netral hanya karena satu kolom kosong.
5. Confidence HIGH hanya bila beberapa faktor independen dan data terbaru selaras; MEDIUM bila cukup faktor namun ada keterbatasan; LOW bila data sedikit/tertunda atau sinyal campuran.

FORMAT WAJIB, dua baris pertama harus persis:
BIAS XAUUSD: BULLISH / BEARISH / NEUTRAL-WAIT
CONVICTION: LOW / MEDIUM / HIGH

Setelah itu tulis 3-5 poin ringkas: (a) kesimpulan utama hari ini, (b) 2-3 bukti terkuat beserta angka/tanggal/sumber jika tersedia, (c) faktor yang berlawanan, (d) apa yang perlu dipantau dan kondisi yang membatalkan bias. Jika market tutup atau data terakhir berasal dari sesi sebelumnya, katakan dengan jelas dan gunakan bias terakhir yang terverifikasi, bukan mengklaim kondisi live. Maksimal 170 kata.`:mode==="geopolitical"?"Awali jawaban dengan baris persis: GEOPOLITICAL BIAS: BULLISH GOLD / BEARISH GOLD / MIXED-WAIT. Lalu buat monitor risiko geopolitik XAUUSD. Kelompokkan konflik/aktor/wilayah, sanksi/tarif, jalur perdagangan, energi/minyak, eskalasi/de-eskalasi. Tiap isu: headline, sumber, tanggal, status verifikasi (headline saja/data tak cukup/didukung), tahap, risiko LOW/MEDIUM/HIGH hanya bila didukung, transmisi ke emas/DXY/US10Y/minyak, horizon, indikator pantauan, invalidasi. Jangan menyatakan kejadian aktif dari judul lama. Bedakan fakta berita dari interpretasi pasar.":"Awali jawaban dengan dua baris persis: BIAS XAUUSD: BULLISH / BEARISH / NEUTRAL-WAIT dan CONVICTION: LOW / MEDIUM / HIGH. Lakukan analisis fundamental multi-faktor XAUUSD: kondisi makro AS, CPI/PCE/PPI, tenaga kerja, pertumbuhan, The Fed hawkish/dovish, DXY, US02Y/US05Y/US10Y/US30Y, real yield, VIX (jika dari FRED VIXCLS, gunakan sebagai daily close dan sebut tanggal observasi; jangan klaim intraday), S&P 500, energi, berita, geopolitik, intermarket confirmation/divergence, dan CFTC Gold COT positioning. Gunakan COT hanya sebagai positioning mingguan (posisi Selasa, umumnya terbit Jumat), bukan order flow real-time. Hitung non-commercial net (bukan Managed Money) dan perubahan mingguannya hanya dari data CFTC Legacy yang tersedia. Jangan samakan COT dengan seluruh pasar spot atau ETF flow. Buat tiga skenario bullish/base/bearish dengan pemicu, konfirmasi, faktor penentang, invalidasi, dan horizon. Sebutkan angka dan tanggal yang benar-benar tersedia, arah dampak, keterbatasan data. Beri conviction hanya sesuai kelengkapan serta keselarasan data. Jika FRED tidak tersedia, nyatakan indikator FRED tidak tersedia dan jangan mengarang nilainya. Jika sinyal silang/data kurang, gunakan NEUTRAL-WAIT. Jangan pastikan BUY/SELL.";
 const ai=await callGemini(SYSTEM,task+"\n\nSNAPSHOT:\n"+JSON.stringify(s),mode==="quick"?420:2200); const analysis=ai.text;
 const parsed = extractBias(mode, analysis);
 return res.status(200).json({ok:true,mode,engine:ai.engine,model:ai.model,analysis,...parsed,dataTimestamp:s.timestamp,generatedAt:Date.now(),dataQuality:{fredConfigured:!!s.apiStatus?.fredConfigured,fmpConfigured:!!s.apiStatus?.fmpConfigured,newsProvider:s.apiStatus?.fmpNewsProvider,newsCount:s.news.length,calendarCount:s.calendar.length,quoteKeys:Object.keys(s.quotes),fredKeys:Object.keys(s.fred),cotAvailable:s.cot?.available!==false,cotReportDate:s.cot?.reportDate||null,cotStale:Boolean(s.cot?.stale)}});
 }catch(e){
   const message=String(e&&e.message||e);
   if(mode==="quick"){
     const analysis="BIAS XAUUSD: NEUTRAL-WAIT\\nCONVICTION: LOW\\nAI belum dapat memberi arah yang terverifikasi karena kuota/rate limit penyedia AI sedang tercapai. Sistem tidak akan mengarang bias. Tunggu provider pulih dan konfirmasi kembali DXY, US Treasury yield, real yield, kalender, serta berita terbaru.";
     return res.status(200).json({ok:true,mode,engine:"data-guard",model:"fallback-konservatif",analysis,...extractBias(mode,analysis),fallback:true,warning:"Provider AI sedang terkena batas kuota. Bias netral sementara dipilih agar tidak memaksakan arah.",error:message,generatedAt:Date.now(),dataTimestamp:null});
   }
   return res.status(200).json({ok:false,mode,error:message,analysis:"Layanan AI sedang terkena batas kuota atau tidak merespons. Tidak ada angka atau bias yang direkayasa.",generatedAt:Date.now()});
 }
}