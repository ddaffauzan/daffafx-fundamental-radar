import { callGemini } from "../lib/server.js";

function parseJson(text) {
  const raw = String(text || "").trim()
    .replace(/^\x60\x60\x60(?:json)?\s*/i, "")
    .replace(/\s*\x60\x60\x60$/i, "");
  try { return JSON.parse(raw); } catch {}
  const array = raw.match(/\[[\s\S]*\]/);
  if (array) return JSON.parse(array[0]);
  const object = raw.match(/\{[\s\S]*\}/);
  if (object) return JSON.parse(object[0]);
  throw new Error("Respons AI tidak berisi JSON yang valid.");
}

function normalizeBias(value, allowWait = false) {
  const v = String(value || "").toUpperCase();
  if (v.includes("BULL")) return "BULLISH";
  if (v.includes("BEAR")) return "BEARISH";
  if (v.includes("NEUTRAL")) return "NEUTRAL-WAIT";
  if (allowWait && v.includes("WAIT")) return "WAIT-ACTUAL";
  return "NEUTRAL-WAIT";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed" });

  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 8) : [];
  if (!events.length) return res.status(400).json({ success: false, error: "Events wajib berupa array." });

  const input = events.map((e, id) => ({
    id,
    title: String(e.title || e.name || "US Economic Event").slice(0, 180),
    date: e.date || e.time || null,
    previous: e.previous ?? null,
    revisedPrevious: e.revisedPrevious ?? null,
    forecast: e.forecast ?? null,
    actual: e.actual ?? null,
    unit: e.unit ?? null,
    period: e.period ?? null,
    impact: e.impact ?? null,
    source: e.source ?? null
  }));

  try {
    const reply = await callGemini(
      [
        "Kamu adalah Asisten DaffaFX, analis makro AS untuk dampak event ekonomi terhadap XAUUSD.",
        "Analisis SETIAP event secara independen. Jangan menggunakan rumus naik/turun universal.",
        "EXP: bandingkan Forecast dengan Previous dan Revised Previous. Nilai sifat indikator: inflasi (CPI/PPI/PCE) lebih tinggi biasanya hawkish/USD menguat/emas tertekan; jobless claims dan unemployment lebih tinggi biasanya melemahkan USD/mendukung emas; payroll, upah, aktivitas, konsumsi, dan pertumbuhan lebih kuat umumnya hawkish, tetapi pertimbangkan konteks.",
        "POST-BIAS: bila Actual ada, bandingkan Actual vs Forecast, perhatikan revisi Previous dan karakter indikator. Bila Actual null/kosong, wajib WAIT-ACTUAL.",
        "Jika data kosong, tidak sebanding, sama, konflik, atau makna ekonominya ambigu, pilih NEUTRAL-WAIT. Jangan mengarang angka, dampak pasar yang belum terjadi, atau kepastian arah.",
        "Keluaran HANYA JSON array valid: [{id,expBias,postBias,intro,reasonExp,reasonPost}]. Bias hanya BULLISH, BEARISH, NEUTRAL-WAIT, WAIT-ACTUAL. Bahasa Indonesia singkat. Tidak ada teks di luar JSON."
      ].join("\n"),
      JSON.stringify({
        marketQuotes: req.body?.quotes || {},
        events: input
      }),
      3000
    );

    const parsed = parseJson(reply);
    const rows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.results) ? parsed.results : [];
    const results = input.map((event, id) => {
      const row = rows.find(item => Number(item?.id) === id) || {};
      const hasActual = event.actual !== null && event.actual !== undefined && String(event.actual).trim() !== "";
      return {
        id,
        expBias: normalizeBias(row.expBias),
        postBias: hasActual ? normalizeBias(row.postBias, true) : "WAIT-ACTUAL",
        intro: String(row.intro || "").slice(0, 500),
        reasonExp: String(row.reasonExp || "Forecast/Previous belum cukup untuk menentukan arah.").slice(0, 300),
        reasonPost: hasActual
          ? String(row.reasonPost || "Bandingkan Actual dengan Forecast dan revisi sebelumnya.").slice(0, 300)
          : "Actual belum dirilis; Post-Bias menunggu angka aktual."
      };
    });

    return res.status(200).json({ success: true, engine: "Asisten DaffaFX", results, timestamp: Date.now() });
  } catch (error) {
    console.error("Calendar AI failed:", error);
    return res.status(503).json({
      success: false,
      error: "Asisten DaffaFX belum dapat menganalisis Calendar News. Periksa konfigurasi layanan AI."
    });
  }
}
