// Shared multi-provider AI adapter: Groq and Gemini with automatic failover.
function providerOrder() {
  const preferred = String(process.env.AI_PROVIDER || "gemini").trim().toLowerCase();
  return preferred === "groq" ? ["groq", "gemini"] : ["gemini", "groq"];
}
function retryable(status) {
  return [400, 401, 403, 404, 408, 413, 429, 500, 502, 503, 504].includes(Number(status));
}
async function callGeminiProvider(systemInstruction, userText, maxTokens, jsonMode, kind) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!key) { const e = new Error("GEMINI_API_KEY belum diatur."); e.status = 503; throw e; }
  const primary = kind === "calendar"
    ? (process.env.CALENDAR_GEMINI_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite")
    : (process.env.GEMINI_MODEL || process.env.CALENDAR_GEMINI_MODEL || "gemini-3.5-flash-lite");
  // Avoid burning quota by trying multiple Gemini models after a quota/rate-limit response.
  const models = [...new Set([primary, process.env.GEMINI_FALLBACK_MODEL].map(v => String(v || "").trim()).filter(Boolean))];
  let last;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST", signal: controller.signal, cache: "no-store",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(systemInstruction || "").slice(0, 10000) }] },
          contents: [{ role: "user", parts: [{ text: String(userText || "").slice(0, 24000) }] }],
          generationConfig: { temperature: 0.35, topP: 0.9, maxOutputTokens: Math.max(256, Math.min(Number(maxTokens) || 900, 3000)), ...(jsonMode ? { responseMimeType: "application/json" } : {}) }
        })
      });
      const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = null; }
      if (!response.ok) { const e = new Error(data?.error?.message || raw || `HTTP ${response.status}`); e.status = response.status; throw e; }
      const reply = (data?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("\n").trim();
      if (!reply) { const e = new Error("Gemini mengembalikan jawaban kosong."); e.status = 502; throw e; }
      return { text: reply, engine: "gemini", model };
    } catch (e) {
      last = e;
      // Quota exhaustion is provider-wide; don't waste more Gemini requests on alternate model names.
      if ([429, 401, 403].includes(Number(e?.status))) break;
      if (!retryable(e?.status)) break;
    } finally { clearTimeout(timer); }
  }
  throw last || new Error("Gemini tidak tersedia.");
}
async function callGroqProvider(systemInstruction, userText, maxTokens, jsonMode) {
  const key = process.env.GROQ_API_KEY || "";
  if (!key) { const e = new Error("GROQ_API_KEY belum diatur pada Vercel."); e.status = 503; throw e; }
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", signal: controller.signal, cache: "no-store",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: String(systemInstruction || "").slice(0, 10000) },
          { role: "user", content: String(userText || "").slice(0, 24000) }
        ],
        temperature: 0.35,
        max_tokens: Math.max(256, Math.min(Number(maxTokens) || 900, 3000)),
        // Let the model follow the requested JSON shape; Calendar expects a top-level array.
      })
    });
    const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = null; }
    if (!response.ok) { const e = new Error(data?.error?.message || raw || `HTTP ${response.status}`); e.status = response.status; throw e; }
    const reply = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!reply) { const e = new Error("Groq mengembalikan jawaban kosong."); e.status = 502; throw e; }
    return { text: reply, engine: "groq", model };
  } finally { clearTimeout(timer); }
}
async function generate(systemInstruction, userText, maxTokens, jsonMode = false, kind = "chat") {
  const order = providerOrder();
  let last;
  for (const provider of order) {
    try {
      const result = provider === "groq"
        ? await callGroqProvider(systemInstruction, userText, maxTokens, jsonMode)
        : await callGeminiProvider(systemInstruction, userText, maxTokens, jsonMode, kind);
      console.log("[DaffaFx AI] Provider success", { provider: result.engine, model: result.model, kind, jsonMode });
      return result;
    } catch (e) {
      last = e;
      console.warn("[DaffaFx AI] Provider failed; trying next", { provider, status: e?.status || 0, message: String(e?.message || e).slice(0, 220) });
    }
  }
  const error = new Error(last?.message || "Semua layanan AI tidak tersedia.");
  error.status = last?.status || 503;
  throw error;
}
export async function callGemini(systemInstruction, userText, maxTokens = 900) {
  return generate(systemInstruction, userText, maxTokens, false, "chat");
}
export async function callCalendarGemini(systemInstruction, userText, maxTokens = 1200) {
  return generate(systemInstruction, userText, maxTokens, true, "calendar");
}
