module.exports = async (req, res) => {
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
    if (!message || !String(message).trim()) {
      return res.status(400).json({ ok: false, error: "Pesan kosong." });
    }

    const systemInstruction = `Kamu adalah Asisten AI Institutional Trading & Fundamental Analyst di terminal DAFFAFX XAUUSD.
Jawablah dalam bahasa Indonesia yang ringkas, tajam, terstruktur, dan langsung ke inti permasalahan.
Kamu dapat menjawab pertanyaan apa saja (analisis fundamental XAUUSD, makroekonomi AS, DXY, US10Y, Real Yield, FOMC, CPI, NFP, manajemen risiko, SMC/price action, hingga pertanyaan umum).

Konteks Terminal Live Saat Ini:
- Fundamental Score: ${context.score ?? "N/A"} (${context.bias ?? "N/A"})
- XAUUSD: ${context.xau ?? "-"} | DXY: ${context.dxy ?? "-"}
- US02Y: ${context.us02y ?? "-"} | US10Y: ${context.us10y ?? "-"} | US30Y: ${context.us30y ?? "-"}
- US10Y Real Yield (DFII10): ${context.realYield ?? "-"} | Fed Funds Rate: ${context.fedRate ?? "-"}
- Event Kalender Terdekat: ${context.nextEvent ?? "-"}`;

    const contents = [
      ...history.slice(-8).map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: String(m.text || "") }]
      })),
      {
        role: "user",
        parts: [{ text: String(message) }]
      }
    ];

    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3-flash-preview"];
    let lastError = "Gagal menghubungi Gemini API.";
    let lastStatus = 500;

    for (const modelName of modelsToTry) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              temperature: 0.6,
              maxOutputTokens: 1024
            }
          })
        }
      );

      const data = await response.json();
      if (response.ok) {
        const reply =
          data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
          "Maaf, tidak ada respons dari Gemini.";
        return res.status(200).json({ ok: true, reply, model: modelName });
      }

      lastStatus = response.status;
      lastError = data?.error?.message || lastError;
    }

    return res.status(lastStatus).json({ ok: false, error: lastError });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || "Server error" });
  }
};
