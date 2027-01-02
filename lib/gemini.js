// Shared AI adapter: gunakan provider yang dikonfigurasi, lalu fallback ke provider lain yang memiliki API key.
const PROVIDER_COOLDOWNS = new Map();

function providerOrder(kind = "chat") {
  const preferred = String(process.env.AI_PROVIDER || "groq").trim().toLowerCase();
  const available = {
    groq: Boolean(process.env.GROQ_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    cloudflare: Boolean(process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ACCOUNT_ID)
  };
  // Calendar analysis has a Gemini-first lane. Fundamental/chat use Groq, then Gemini.
  // Cloudflare is opt-in only to prevent repeated calls after its daily quota is exhausted.
  const requested = kind === "calendar" ? ["gemini", "groq"] : ["groq", "gemini"];
  const order = [...new Set([...requested, preferred])]
    .filter(name => ["groq", "gemini"].includes(name) && available[name] && Date.now() >= (PROVIDER_COOLDOWNS.get(name) || 0));
  if (String(process.env.ENABLE_CLOUDFLARE_AI_FALLBACK || "").toLowerCase() === "true"
      && available.cloudflare) order.push("cloudflare");
  return order;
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
    const timer = setTimeout(() => controller.abort(), 14000);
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
        // JSON is requested in the prompt and validated by the caller; omit response_format because this Workers AI endpoint may reject it.
      })
    });
    const raw = await response.text(); let data; try { data = JSON.parse(raw); } catch { data = null; }
    if (!response.ok) { const e = new Error(data?.error?.message || raw || `HTTP ${response.status}`); e.status = response.status; throw e; }
    const reply = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!reply) { const e = new Error("Groq mengembalikan jawaban kosong."); e.status = 502; throw e; }
    return { text: reply, engine: "groq", model };
  } finally { clearTimeout(timer); }
}
async function callCloudflareProvider(systemInstruction, userText, maxTokens, jsonMode) {
  const token = process.env.CLOUDFLARE_API_TOKEN || "";
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "";
  if (!token || !/^[a-f0-9]{32}$/i.test(accountId)) {
    const e = new Error("Cloudflare Workers AI belum dikonfigurasi lengkap di Vercel.");
    e.status = 503;
    throw e;
  }

  // Cloudflare's documented OpenAI-compatible endpoint returns choices[].message.content.
  // Gemma 4 is used as the default Workers AI fallback model; it can be overridden in Vercel.
  const model = process.env.CLOUDFLARE_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`;
    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: String(systemInstruction || "").slice(0, 10000)
          },
          {
            role: "user",
            content: String(userText || "").slice(0, 24000)
          }
        ],
        temperature: 0.35,
        max_tokens: Math.max(256, Math.min(Number(maxTokens) || 900, 3000)),
        stream: false,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {})
      })
    });

    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { data = null; }

    if (!response.ok || data?.success === false || data?.error) {
      const message = data?.errors?.map(item => item?.message).filter(Boolean).join("; ")
        || data?.error?.message
        || raw
        || `HTTP ${response.status}`;
      const e = new Error(message);
      e.status = response.status || 502;
      throw e;
    }

    // Native Workers AI REST responses wrap the OpenAI-compatible payload in
    // data.result; some deployments return the choices at the top level.
    const result = data?.result ?? data;
    const message = result?.choices?.[0]?.message ?? data?.choices?.[0]?.message ?? {};
    let reply = String(
      message?.content
      ?? message?.reasoning_content
      ?? message?.reasoning
      ?? result?.response
      ?? result?.output_text
      ?? ""
    ).trim();

    // Some reasoning models include an internal <think> block; never show it to users.
    reply = reply.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

    if (!reply) {
      const shape = {
        topKeys: Object.keys(data || {}).slice(0, 12),
        resultKeys: Object.keys(result || {}).slice(0, 12),
        choiceKeys: Object.keys(message || {}).slice(0, 12)
      };
      console.error("[Cloudflare Workers AI] Empty response shape", shape);
      const e = new Error("Cloudflare Workers AI tidak mengembalikan teks jawaban. Periksa format respons model.");
      e.status = 502;
      throw e;
    }

    return { text: reply, engine: "cloudflare-workers-ai", model };
  } finally {
    clearTimeout(timer);
  }
}
async function generate(systemInstruction, userText, maxTokens, jsonMode = false, kind = "chat") {
  const order = providerOrder(kind);
  if (!order.length) { const e = new Error("Belum ada provider AI yang memiliki API key aktif. Periksa GROQ_API_KEY, GEMINI_API_KEY, atau Cloudflare pada Vercel."); e.status = 503; throw e; }
  const localizedSystem = `ATURAN BAHASA WAJIB: Seluruh penjelasan, alasan, ringkasan, dan nilai teks yang ditampilkan kepada pengguna HARUS menggunakan bahasa Indonesia yang natural dan profesional. Pertahankan hanya ticker, nama resmi, kode, dan istilah teknis yang memang perlu. Jika keluaran berupa JSON, pertahankan nama properti JSON sesuai skema, tetapi semua isi string wajib bahasa Indonesia. Jangan menjawab dalam bahasa Inggris.\\n\\n${String(systemInstruction || "")}`;
  let last;
  for (const provider of order) {
    try {
      const result = provider === "groq"
        ? await callGroqProvider(localizedSystem, userText, maxTokens, jsonMode)
        : provider === "cloudflare"
          ? await callCloudflareProvider(localizedSystem, userText, maxTokens, jsonMode)
          : await callGeminiProvider(localizedSystem, userText, maxTokens, jsonMode, kind);
      console.log("[DaffaFx AI] Provider success", { provider: result.engine, model: result.model, kind, jsonMode });
      return result;
    } catch (e) {
      last = e;
      const status = Number(e?.status || 0);
      if (status === 429) {
        const retry = String(e?.message || "").match(/try again in\s+(\d+)m\s*(\d+)s/i);
        const cooldown = retry ? (Number(retry[1]) * 60 + Number(retry[2])) * 1000 : 15 * 60 * 1000;
        PROVIDER_COOLDOWNS.set(provider, Date.now() + cooldown);
      } else if (status === 401 || status === 403) {
        PROVIDER_COOLDOWNS.set(provider, Date.now() + 30 * 60 * 1000);
      } else if (status >= 500 || !status) {
        PROVIDER_COOLDOWNS.set(provider, Date.now() + 30 * 1000);
      }
      console.warn("[DaffaFx AI] Provider failed; trying next", { provider, status, message: String(e?.message || e).slice(0, 220) });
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
