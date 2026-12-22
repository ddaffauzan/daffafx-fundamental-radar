import { callCalendarGemini } from "../lib/server.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ success: false });
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 8) : [];
  if (!events.length) return res.status(400).json({ success: false });
  const input = events.map((e, i) => ({
    id: i, title: String(e.title || "").slice(0, 180),
    previous: e.previous ?? null, revisedPrevious: e.revisedPrevious ?? null,
    forecast: e.forecast ?? null, actual: e.actual ?? null,
    unit: e.unit ?? null, impact: e.impact ?? null
  }));
  try {
    const reply = await callCalendarGemini(
      `Anda adalah analis ekonomi makro senior yang khusus membaca kalender ekonomi Amerika Serikat dan dampaknya terhadap USD, DXY, US Treasury yields, ekspektasi The Fed, dan XAUUSD. Jawab seluruh isi dalam bahasa Indonesia. Baca setiap event berdasarkan nama indikator, sektor, periode, satuan, Previous, Revised Previous, Forecast, Actual, dan impact. Jangan menerapkan aturan angka naik/turun secara universal: inflasi lebih tinggi umumnya hawkish untuk USD dan cenderung bearish emas; klaim pengangguran lebih tinggi umumnya melemahkan tenaga kerja dan cenderung bullish emas; NFP/pertumbuhan lebih kuat umumnya hawkish dan cenderung bearish emas; gunakan hubungan ekonomi yang sesuai untuk tiap indikator. Pertimbangkan revisi Previous. expBias adalah perkiraan pra-rilis dari Forecast dibanding Previous; postBias wajib berdasarkan Actual dibanding Forecast dan revisi. Jika actual belum ada, postBias WAIT. Jika nilai hilang, satuan tidak sebanding, perubahan tidak bermakna, atau hubungan indikator ambigu, gunakan NEUTRAL atau WAIT dan jelaskan sebabnya. Jangan mengarang angka, berita, harga, atau konfirmasi DXY/yield. Jangan menyamakan bias kalender dengan kepastian harga atau sinyal entry. Kembalikan JSON array valid saja dengan objek {id, expBias, postBias, intro, reasonExp, reasonPost}. expBias dan postBias hanya boleh BULLISH, BEARISH, NEUTRAL, WAIT. Maksimal 2 kalimat jelas untuk setiap alasan.`,
      JSON.stringify(input), Math.min(2200, 500 + input.length * 260)
    );
    const raw = String(reply).trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "").trim();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const first = raw.indexOf("[");
      const last = raw.lastIndexOf("]");
      if (first < 0 || last <= first) throw new Error("AI tidak mengembalikan JSON array yang valid");
      parsed = JSON.parse(raw.slice(first, last + 1));
    }
    if (!Array.isArray(parsed)) throw new Error("Invalid AI response");
    const valid = new Set(["BULLISH", "BEARISH", "NEUTRAL", "WAIT"]);
    const results = parsed.filter(x => x && Number.isInteger(x.id) && x.id >= 0 && x.id < input.length).map(x => ({
      id: x.id, expBias: valid.has(x.expBias) ? x.expBias : "WAIT",
      postBias: input[x.id].actual == null || input[x.id].actual === "" ? "WAIT" : valid.has(x.postBias) ? x.postBias : "WAIT",
      intro: String(x.intro || "").slice(0, 700), reasonExp: String(x.reasonExp || "").slice(0, 700),
      reasonPost: String(x.reasonPost || "").slice(0, 700)
    }));
    return res.status(200).json({ success: true, results });
  } catch (error) {
    console.error("[Calendar AI] Analysis failed:", error?.status || "", error?.message || error);
    return res.status(error?.status === 429 ? 429 : 502).json({ success: false, error: "AI unavailable" });
  }
}
