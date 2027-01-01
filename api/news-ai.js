import { callCalendarGemini } from "../lib/gemini.js";

function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch {} }
  return {};
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Use POST" });
  const items = Array.isArray(parseBody(req).items) ? parseBody(req).items.slice(0, 24) : [];
  if (!items.length) return res.status(400).json({ ok: false, error: "Tidak ada headline untuk dianalisis." });
  const input = items.map((item, id) => ({
    id,
    title: String(item.title || "").slice(0, 240),
    description: String(item.description || "").slice(0, 900),
    source: String(item.source || "").slice(0, 120),
    publishedAt: String(item.publishedAt || "").slice(0, 80),
    link: String(item.link || "").slice(0, 500)
  }));
  try {
    const result = await callCalendarGemini(
      `Kamu analis berita makro dan pasar institusional. Analisis berita untuk dampak terhadap USD dan emas (XAUUSD). Bahasa Indonesia.
ATURAN KETAT:
- Gunakan hanya judul, deskripsi, sumber, dan tanggal yang diberikan. Jangan mengaku telah membaca artikel lengkap atau melakukan pencarian web.
- Nilai dampak ekonomi/geopolitik dari isi, bukan sekadar kata kunci atau fakta bahwa harga naik/turun.
- Pisahkan fakta yang tertulis dari interpretasi dampak.
- Jika judul/deskripsi tidak cukup menjelaskan kejadian, aktor, arah kebijakan, angka, atau konteks, tandai needsVerification=true dan kedua bias "BUTUH VERIFIKASI", bukan NETRAL.
- NETRAL hanya jika konteks cukup tetapi dampaknya memang kecil, sudah saling mengimbangi, atau tidak punya transmisi jelas.
- Bias emas: BULLISH, BEARISH, NETRAL, atau BUTUH VERIFIKASI. Bias USD memakai pilihan yang sama.
- Pertimbangkan transmisi melalui ekspektasi Fed, DXY/USD, US Treasury/real yield, risk sentiment, energi, safe haven, dan permintaan emas. Jangan anggap geopolitik otomatis bullish emas.
- Berikan confidence LOW/MEDIUM/HIGH sesuai kelengkapan informasi. Jangan buat prediksi harga atau sinyal entry.
Kembalikan JSON valid saja: {"results":[{"id":0,"usdBias":"...","goldBias":"...","confidence":"LOW","needsVerification":true,"reason":"...","watch":"..."}]}. Setiap input harus memiliki satu hasil dengan id yang sama. reason maksimal 3 kalimat dan menyebut mekanisme; watch satu hal yang perlu dikonfirmasi.`,
      JSON.stringify(input),
      Math.min(3000, 700 + input.length * 100)
    );
    let parsed;
    try {
      const raw=String(result.text||"").trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,"").trim();
      const first=raw.indexOf("{"),last=raw.lastIndexOf("}");
      if(first<0||last<first)throw new Error("JSON object tidak ditemukan");
      parsed=JSON.parse(raw.slice(first,last+1));
    } catch { throw new Error("AI tidak mengembalikan JSON berita yang valid."); }
    const rows = Array.isArray(parsed?.results) ? parsed.results : [];
    const valid = new Set(["BULLISH","BEARISH","NETRAL","BUTUH VERIFIKASI"]);
    const clean = rows.filter(x => Number.isInteger(x.id) && x.id >= 0 && x.id < input.length).map(x => ({
      id:x.id,
      usdBias:valid.has(String(x.usdBias).toUpperCase())?String(x.usdBias).toUpperCase():"BUTUH VERIFIKASI",
      goldBias:valid.has(String(x.goldBias).toUpperCase())?String(x.goldBias).toUpperCase():"BUTUH VERIFIKASI",
      confidence:["LOW","MEDIUM","HIGH"].includes(String(x.confidence).toUpperCase())?String(x.confidence).toUpperCase():"LOW",
      needsVerification:Boolean(x.needsVerification),
      reason:String(x.reason||"Konteks berita belum cukup untuk disimpulkan.").slice(0,900),
      watch:String(x.watch||"Baca sumber asli dan tunggu konfirmasi pasar.").slice(0,300)
    }));
    if (clean.length !== input.length) throw new Error("Sebagian headline tidak mendapat hasil AI.");
    return res.status(200).json({ok:true,engine:result.engine,model:result.model,results:clean});
  } catch (error) {
    console.error("[News AI]", error?.message || error);
    return res.status(200).json({ok:false,error:String(error?.message||error)});
  }
}