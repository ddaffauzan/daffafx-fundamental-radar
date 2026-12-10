import { callGemini } from "../lib/server.js";

function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

function safeFallback(message, context = {}) {
  const q = context?.quotes || context?.livePrices || {};
  const xau = q?.xau?.price ?? q?.xauusd ?? "belum tersedia";
  const dxy = q?.dxy?.price ?? "belum tersedia";
  const events = Array.isArray(context?.calendar) ? context.calendar : [];
  const news = Array.isArray(context?.news) ? context.news : [];
  return [
    "**DaffaFx Fundamental Assistant — mode rule-based**",
    `Pertanyaan: ${String(message).slice(0, 500)}`,
    `Harga XAUUSD: ${xau}; DXY: ${dxy}.`,
    `Konteks yang diterima: ${events.length} event kalender dan ${news.length} berita.`,
    "Untuk membaca news: bandingkan Actual dengan Forecast; cek revisi Previous; lalu validasi reaksi DXY dan US10Y/real yield. Data Actual yang belum tersedia tidak boleh diasumsikan nol.",
    "Jangan mengambil keputusan hanya dari satu angka. Tunggu konfirmasi pergerakan harga dan struktur H1/M15/M5. Jika data atau reaksi pasar saling bertentangan, gunakan NO TRADE.",
    "Catatan: GEMINI_API_KEY belum tersedia atau layanan AI sedang gagal; jawaban ini adalah panduan rule-based, bukan hasil Gemini."
  ].join("\n\n");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  const body = parseBody(req);
  const message = String(body.message || body.prompt || body.question || "").trim();
  if (!message) return res.status(400).json({ ok: false, error: "Pertanyaan kosong." });

  const context = body.context && typeof body.context === "object" ? body.context : {};
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const transcript = history.map(item => `${item?.role === "assistant" || item?.role === "model" ? "ASSISTANT" : "USER"}: ${String(item?.text || item?.content || "").slice(0, 1200)}`).join("\n");
  const userPrompt = [
    `PERTANYAAN USER:\n${message}`,
    transcript ? `RIWAYAT SINGKAT:\n${transcript}` : "",
    `KONTEKS TERMINAL (data dari server; jangan mengarang field yang tidak ada):\n${JSON.stringify(context).slice(0, 9000)}`
  ].filter(Boolean).join("\n\n");
  const system = [
    "Kamu adalah DaffaFx Macro Intelligence, asisten analis fundamental USD dan XAUUSD.",
    "Jawab dalam Bahasa Indonesia. Bedakan fakta, interpretasi, dan skenario.",
    "Untuk kalender ekonomi, prioritaskan Actual vs Forecast sebagai surprise; Forecast vs Previous sebagai ekspektasi; cek Revised Previous.",
    "Jelaskan hubungan potensial dengan DXY, US Treasury yields, real yields, dan emas. Hubungan ini tidak selalu linear dan respons pasar dapat berlawanan karena positioning atau faktor lain.",
    "Jangan mengarang harga, jadwal, angka Actual, Forecast, Previous, berita, atau sumber. Null berarti belum tersedia.",
    "Jangan memberikan kepastian profit atau sinyal BUY/SELL tanpa konfirmasi. Sarankan NO TRADE jika data belum rilis, stale, atau saling bertentangan.",
    "Berikan jawaban terstruktur, praktis, dan sebutkan timestamp/sumber jika tersedia dalam konteks."
  ].join(" ");

  try {
    const reply = await callGemini(system, userPrompt, 1200);
    return res.status(200).json({ ok: true, engine: "gemini", model: process.env.GEMINI_MODEL || "gemini-2.5-flash", reply, timestamp: Date.now() });
  } catch (error) {
    return res.status(200).json({ ok: true, engine: "rule-fallback", reply: safeFallback(message, context), warning: String(error?.message || error), timestamp: Date.now() });
  }
}
