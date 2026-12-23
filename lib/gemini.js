// Shared Google Gemini adapter for every DaffaFx Fundamental Radar AI feature.
function modelsFor(kind) {
  const primary = kind === "calendar"
    ? (process.env.CALENDAR_GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite")
    : (process.env.GEMINI_MODEL || process.env.CALENDAR_GEMINI_MODEL || "gemini-3.5-flash-lite");
  const fallback = process.env.GEMINI_FALLBACK_MODEL || "";
  // Known working fallback is always attempted if a configured model name is retired or unavailable.
  return [...new Set([primary, fallback, "gemini-3.5-flash-lite"].map(v => String(v || "").trim()).filter(Boolean))];
}

async function generate(systemInstruction, userText, maxTokens, jsonMode = false, kind = "chat") {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!key) {
    const error = new Error("GEMINI_API_KEY belum diatur pada environment Production Vercel.");
    error.status = 500;
    throw error;
  }

  const models = modelsFor(kind);
  let lastError;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(systemInstruction || "").slice(0, 10000) }] },
          contents: [{ role: "user", parts: [{ text: String(userText || "").slice(0, 24000) }] }],
          generationConfig: {
            temperature: 0.35,
            topP: 0.9,
            maxOutputTokens: Math.max(256, Math.min(Number(maxTokens) || 900, 3000)),
            ...(jsonMode ? { responseMimeType: "application/json" } : {})
          }
        })
      });
      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); } catch { data = null; }
      if (!response.ok) {
        const message = data?.error?.message || raw || `HTTP ${response.status}`;
        const error = new Error(`Gemini ${model} gagal (${response.status}): ${String(message).slice(0, 900)}`);
        error.status = response.status;
        throw error;
      }
      const candidate = data?.candidates?.[0];
      const reply = (candidate?.content?.parts || []).map(part => part?.text || "").join("\n").trim();
      if (!reply) {
        const error = new Error(`Gemini ${model} mengembalikan jawaban kosong: ${candidate?.finishReason || data?.promptFeedback?.blockReason || "unknown"}`);
        error.status = 502;
        throw error;
      }
      console.log("[DaffaFx AI] Gemini success", { model, kind, jsonMode });
      return reply;
    } catch (error) {
      lastError = error;
      const retryable = [400, 404, 429, 500, 502, 503, 504].includes(error?.status);
      if (!(retryable && i < models.length - 1)) throw error;
      console.warn("[DaffaFx AI] Gemini model retry", { model, nextModel: models[i + 1], status: error?.status });
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error("Semua model Gemini gagal.");
}

export async function callGemini(systemInstruction, userText, maxTokens = 900) {
  return generate(systemInstruction, userText, maxTokens, false, "chat");
}

export async function callCalendarGemini(systemInstruction, userText, maxTokens = 1200) {
  return generate(systemInstruction, userText, maxTokens, true, "calendar");
}
