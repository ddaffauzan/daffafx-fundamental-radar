function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-8)
    .filter((m) => m && typeof m.text === "string" && m.text.trim() !== "")
    .map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: String(m.text).trim() }]
    }));
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) {
    return res.status(500).json({
      ok: false,
      error: "GEMINI_API_KEY belum dipasang di Environment Variables Vercel."
    });
  }

  try {
    const { message, history = [], context = {} } = req.body || {};
    const cleanMessage = String(message || "").trim();
    if (!cleanMessage) {
      return res.status(400).json({ ok: false, error: "Pesan kosong." });
    }

    const now = new Date();
    const wibTime = now.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });

    const systemInstruction = `Kamu adalah Asisten AI Institutional Trading & Fundamental Analyst di terminal DAFFAFX XAUUSD.
Jawablah dalam bahasa Indonesia yang ringkas, tajam, terstruktur, dan langsung ke inti permasalahan.
Fokus utama kamu adalah membantu analisis fundamental AS (CPI, Core CPI, PCE, Core PCE, PPI, NFP, Unemployment Rate, Jobless Claims, GDP, FOMC/Fed) dan arah market XAUUSD saat rilis news, namun tetap dapat menjawab pertanyaan umum lainnya.

Aturan Analisis Fundamental & News XAUUSD:
- Forecast vs Previous = ekspektasi awal sebelum rilis (bukan kepastian hasil).
- Actual vs Forecast = kejutan utama saat data rilis.
- Selalu ingatkan cek revisi Previous, reaksi DXY, US10Y, dan US10Y Real Yield (DFII10), serta konfirmasi struktur harga H1 -> M15 -> M5 (terapkan NO TRADE jika fundamental dan teknikal tidak searah).

Snapshot Terminal Live (${wibTime} WIB):
- Fundamental Bias: ${context.bias ?? "Data Belum Lengkap"} (Score: ${context.score ?? "N/A"})
- XAUUSD: ${context.xau ?? "-"} | DXY: ${context.dxy ?? "-"} | OILUSD (WTI): ${context.oilusd ?? "-"}
- US02Y: ${context.us02y ?? "-"} | US10Y: ${context.us10y ?? "-"} | US30Y: ${context.us30y ?? "-"}
- US10Y Real Yield (DFII10): ${context.realYield ?? "-"} | Fed Funds Rate: ${context.fedRate ?? "-"}
- Event Kalender Terdekat / Terbaru: ${context.nextEvent ?? "-"}`;

    const contents = [
      ...sanitizeHistory(history),
      {
        role: "user",
        parts: [{ text: cleanMessage }]
      }
    ];

    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3-flash-preview"];
    let lastError = "Gagal menghubungi Gemini API.";
    let lastStatus = 500;

    for (const modelName of modelsToTry) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(12000),
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents,
              generationConfig: {
                temperature: 0.55,
                maxOutputTokens: 1024
              }
            })
          }
        );

        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          const reply =
            data?.candidates?.[0]?.content?.parts
              ?.map((p) => p.text || "")
              .join("")
              .trim() || "Maaf, tidak ada respons dari Gemini.";

          return res.status(200).json({
            ok: true,
            reply,
            model: modelName,
            timestamp: now.toISOString()
          });
        }

        lastStatus = response.status;
        lastError = data?.error?.message || lastError;
      } catch (fetchErr) {
        lastError = fetchErr?.name === "TimeoutError"
          ? "Permintaan ke Gemini API timeout."
          : (fetchErr?.message || lastError);
      }
    }

    return res.status(lastStatus).json({ ok: false, error: lastError });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Server error" });
  }
};
