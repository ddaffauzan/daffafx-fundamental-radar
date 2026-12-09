async function fetchTimeout(url, ms = 6000, init = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ac.signal,
      cache: "no-store"
    });
    if (!r.ok) {
      const errText = await r.text().catch(() => "");
      throw new Error(`HTTP ${r.status}${errText ? `: ${errText.slice(0, 140)}` : ""}`);
    }
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

function buildFallbackAnalysis(message = "", context = {}) {
  const msg = String(message || "");
  const eventMatch = msg.match(/-\s*Event:\s*(.+)/i);
  const actualMatch = msg.match(/Actual:\s*([^|\n]+)/i);
  const forecastMatch = msg.match(/Forecast:\s*([^|\n]+)/i);
  const prevMatch = msg.match(/Previous:\s*([^|\n]+)/i);

  const eventName = eventMatch ? eventMatch[1].trim() : "Rilis Data Makro AS";
  const actualVal = actualMatch ? actualMatch[1].trim() : "-";
  const forecastVal = forecastMatch ? forecastMatch[1].trim() : "-";
  const prevVal = prevMatch ? prevMatch[1].trim() : "-";
  const xauPx = context?.livePrices?.xauusd || "-";
  const dxyPx = context?.livePrices?.dxy || "-";

  return [
    `1. **Ekspektasi & Kejutan Data (${eventName}):** Previous: **${prevVal}** | Forecast: **${forecastVal}** | Actual: **${actualVal}**. Bandingkan *Actual* terhadap *Forecast* sebagai kejutan utama, lalu cek apakah *Previous* mengalami revisi.`,
    `2. **Dampak ke DXY, Yield & XAUUSD:** Data AS yang lebih panas/kuat dari *Forecast* umumnya mendorong DXY & US10Y/Real Yield naik dan menekan XAUUSD; rilis yang lebih dingin/lemah cenderung menekan DXY & Yield dan membantu kenaikan XAUUSD. *(Spot XAUUSD: ${xauPx} | DXY: ${dxyPx})*.`,
    `3. **SOP Eksekusi Chart:** Validasi arah makro dengan struktur teknikal **H1 -> M15 -> M5**. Jika bias fundamental dan struktur harga tidak searah, terapkan **NO TRADE**.`
  ].join("\n\n");
}

function normalizeContents(message, history = [], context = null) {
  const contents = [];

  if (Array.isArray(history)) {
    for (const h of history.slice(-10)) {
      const role = h?.role === "model" || h?.role === "assistant" ? "model" : "user";
      const txt = String(h?.text || h?.content || "").trim();
      if (txt) {
        contents.push({
          role,
          parts: [{ text: txt }]
        });
      }
    }
  }

  const contextBlock =
    context && typeof context === "object"
      ? `\n\n[DATA KONTEKS TERMINAL REAL-TIME]\n${JSON.stringify(context, null, 2).slice(0, 6500)}`
      : "";

  contents.push({
    role: "user",
    parts: [{ text: `${String(message || "").trim()}${contextBlock}` }]
  });

  return contents;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  let body = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch {
    body = {};
  }

  const message = String(body.message || body.prompt || body.question || "").trim();
  const history = Array.isArray(body.history) ? body.history : [];
  const context = body.context || null;

  if (!message) {
    return res.status(400).json({ ok: false, error: "Pesan/pertanyaan kosong." });
  }

  const fallbackReply = buildFallbackAnalysis(message, context);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

  if (!apiKey) {
    return res.status(200).json({
      ok: true,
      engine: "rule-fallback-no-key",
      reply: `${fallbackReply}\n\n*(Catatan: GEMINI_API_KEY belum terpasang di Environment Variables server)*`
    });
  }

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelName
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemInstruction = [
    "Kamu adalah asisten riset fundamental makro AS & arah XAUUSD pada terminal DAFFAFX.",
    "Jawab selalu dalam Bahasa Indonesia yang jelas, tajam, terstruktur, dan praktis untuk trader.",
    "Utamakan perbandingan Actual vs Forecast sebagai kejutan rilis, Forecast vs Previous sebagai ekspektasi awal, revisi Previous, reaksi DXY/US10Y/Real Yield, dan SOP konfirmasi chart H1 -> M15 -> M5 (atau NO TRADE jika tidak searah)."
  ].join(" ");

  try {
    const data = await fetchTimeout(endpoint, 7000, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: normalizeContents(message, history, context),
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 700
        }
      })
    });

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const reply = parts.map((p) => p?.text || "").join("").trim();

    if (!reply) {
      return res.status(200).json({
        ok: true,
        engine: "rule-fallback-empty",
        reply: fallbackReply
      });
    }

    return res.status(200).json({
      ok: true,
      engine: "gemini",
      model: modelName,
      reply
    });
  } catch (err) {
    return res.status(200).json({
      ok: true,
      engine: "rule-fallback-error",
      reply: fallbackReply,
      warning: err?.message || "Gemini request error"
    });
  }
}
