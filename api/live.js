let memCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 2800, init = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ac.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/1.0",
        Accept: "application/json, text/plain, */*",
        ...(init.headers || {})
      }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } finally {
    clearTimeout(t);
  }
}

function getTradingEconomicsKey() {
  return (
    process.env.TRADING_ECONOMICS_KEY ||
    process.env.TE_API_KEY ||
    process.env.TRADINGECONOMICS_API_KEY ||
    ""
  ).trim();
}

function normalizeDateIso(raw) {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(s)) {
    return s.replace(" ", "T") + "Z";
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}

function extractActualValue(item) {
  if (!item) return null;
  const candidates =
    typeof item === "object"
      ? [
          item.actual,
          item.Actual,
          item.actualValue,
          item.actual_value,
          item.actual_text,
          item.LatestValue,
          item.latestValue,
          item.outcome,
          item.result,
          item.value,
          item.Value
        ]
      : [item];

  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (
      str !== "" &&
      str !== "-" &&
      str.toUpperCase() !== "WAIT" &&
      str.toUpperCase() !== "NULL" &&
      str.toUpperCase() !== "N/A" &&
      str.toUpperCase() !== "PENDING"
    ) {
      return str;
    }
  }
  return null;
}

function parseNumeric(str) {
  if (str === null || str === undefined) return NaN;
  const s = String(str).trim().toUpperCase().replace("%", "").replace(/,/g, "");
  if (!s || s === "-") return NaN;
  let mult = 1;
  let numPart = s;
  if (s.endsWith("K")) { mult = 1e3; numPart = s.slice(0, -1); }
  else if (s.endsWith("M")) { mult = 1e6; numPart = s.slice(0, -1); }
  else if (s.endsWith("B")) { mult = 1e9; numPart = s.slice(0, -1); }
  const n = parseFloat(numPart);
  return Number.isNaN(n) ? NaN : n * mult;
}

function isHigherBullishGold(title = "") {
  return /unemployment|jobless claims/i.test(String(title));
}

function buildRuleBasedEventAnalysis(ev, xauPrice) {
  const title = ev?.title || "US Event";
  const prev = ev?.previous ?? "-";
  const fcst = ev?.forecast ?? "-";
  const act = extractActualValue(ev?.actual);
  const higherGold = isHigherBullishGold(title);

  const pNum = parseNumeric(prev);
  const fNum = parseNumeric(fcst);
  const aNum = parseNumeric(act);

  let expText = "Belum ada perbandingan numerik Previous vs Forecast.";
  if (!Number.isNaN(pNum) && !Number.isNaN(fNum) && Math.abs(fNum - pNum) > 1e-9) {
    const fHigher = fNum > pNum;
    const goldExp = higherGold ? (fHigher ? "Bullish Gold" : "Bearish Gold") : (fHigher ? "Bearish Gold" : "Bullish Gold");
    expText = `Forecast (${fcst}) ${fHigher ? "lebih tinggi" : "lebih rendah"} dari Previous (${prev}) -> ekspektasi awal cenderung ${goldExp}.`;
  }

  let shockText = "Actual belum keluar (WAIT). Bandingkan Actual terhadap Forecast begitu rilis masuk sebagai kejutan utama.";
  if (act !== null && !Number.isNaN(aNum) && !Number.isNaN(fNum)) {
    const diff = aNum - fNum;
    if (Math.abs(diff) < 1e-9) {
      shockText = `Actual (${act}) sesuai Forecast (${fcst}) -> kejutan minimal, pantau revisi Previous dan reaksi DXY/US10Y.`;
    } else {
      const aHigher = aNum > fNum;
      const goldInit = higherGold ? (aHigher ? "Bullish Gold" : "Bearish Gold") : (aHigher ? "Bearish Gold" : "Bullish Gold");
      shockText = `Actual (${act}) ${aHigher ? "lebih tinggi (lebih panas/kuat)" : "lebih rendah (lebih dingin/lemah)"} dari Forecast (${fcst}) -> reaksi awal fundamental cenderung ${goldInit}.`;
    }
  } else if (act !== null) {
    shockText = `Actual (${act}) sudah rilis (Forecast: ${fcst}, Previous: ${prev}).`;
  }

  const pxInfo = typeof xauPrice === "number" && !Number.isNaN(xauPrice) ? ` Spot XAUUSD saat ini: ${xauPrice.toFixed(2)}.` : "";

  return [
    `1. **Ekspektasi & Kejutan Rilis (${title}):** ${expText} ${shockText}${pxInfo}`,
    `2. **Dampak ke DXY, Yield & XAUUSD:** Data AS yang lebih panas/kuat dari Forecast umumnya mendorong DXY & US10Y/Real Yield naik dan menekan XAUUSD; data yang lebih dingin/lemah cenderung menekan DXY & Yield dan membantu kenaikan XAUUSD (cek juga revisi Previous).`,
    `3. **SOP Eksekusi Chart:** Konfirmasi arah makro dengan struktur teknikal **H1 -> M15 -> M5**. Jika tidak searah, terapkan **NO TRADE**.`
  ].join("\n\n");
}

async function analyzeEventWithGemini(ev, quotes, calendarLive) {
  const fallbackText = buildRuleBasedEventAnalysis(ev, quotes?.xau?.price);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!apiKey) {
    return { ok: true, engine: "rule-engine", analysis: fallbackText };
  }

  const act = extractActualValue(ev?.actual) || "WAIT (Belum Rilis)";
  const prompt = [
    "Kamu adalah analis fundamental makro AS & XAUUSD untuk terminal trading DAFFAFX.",
    "Analisis event kalender ekonomi AS berikut secara ringkas, tajam, dan praktis dalam Bahasa Indonesia:",
    `- Event: ${ev?.title || "US Event"}`,
    `- Waktu (UTC): ${ev?.date || "-"}`,
    `- Impact: ${ev?.impact || "Medium"}`,
    `- Previous: ${ev?.previous ?? "-"}`,
    `- Forecast: ${ev?.forecast ?? "-"}`,
    `- Actual: ${act}`,
    `- Harga XAUUSD saat ini: ${quotes?.xau?.price ?? "-"}`,
    `- Harga DXY saat ini: ${quotes?.dxy?.price ?? "-"}`,
    `- Total event kalender: ${Array.isArray(calendarLive) ? calendarLive.length : 0}`,
    "Format jawaban dalam 3 poin bernomor (1. Kejutan & Ekspektasi Data, 2. Dampak ke DXY, Yield & XAUUSD, 3. SOP Konfirmasi H1 -> M15 -> M5 / NO TRADE)."
  ].join("\n");

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const data = await fetchTimeout(url, 4500, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 450 }
      })
    });
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p?.text || "").join("").trim();
    if (!text) return { ok: true, engine: "rule-engine-fallback", analysis: fallbackText };
    return { ok: true, engine: "gemini", analysis: text };
  } catch (err) {
    return { ok: true, engine: "rule-engine-fallback", analysis: fallbackText, note: err.message };
  }
}

function mapTeImportance(rawImp) {
  if (rawImp === 3 || rawImp === "3") return "High";
  if (rawImp === 2 || rawImp === "2") return "Medium";
  if (rawImp === 1 || rawImp === "1") return "Low";
  const s = String(rawImp || "").toLowerCase();
  if (s.includes("high")) return "High";
  if (s.includes("med")) return "Medium";
  if (s.includes("low")) return "Low";
  return "Medium";
}

function normalizeICalendarList(rawList, sourceLabel = "Trading Economics iCalendar") {
  const arr = Array.isArray(rawList)
    ? rawList
    : Array.isArray(rawList?.data)
    ? rawList.data
    : [];

  return arr
    .filter((item) => {
      const c = String(item?.Country || item?.country || "").trim().toLowerCase();
      return !c || c === "united states" || c === "us" || c === "usa";
    })
    .map((item) => {
      const cleanAct = extractActualValue(item);
      const rawDate =
        item.Date ||
        item.date ||
        item.UTCDate ||
        item.StartDate ||
        item.LastUpdate ||
        "";
      return {
        date: normalizeDateIso(rawDate),
        title:
          item.Event ||
          item.event ||
          item.Category ||
          item.Indicator ||
          item.Ticker ||
          item.ticker ||
          "US Economic Indicator",
        impact: mapTeImportance(item.Importance ?? item.importance),
        previous: item.Previous ?? item.previous ?? "-",
        forecast: item.Forecast ?? item.forecast ?? item.TEForecast ?? item.Consensus ?? "-",
        actual: cleanAct,
        source: sourceLabel
      };
    });
}

async function fetchTeICalendarByCountryIndicators(
  countries = "united states",
  indicators = "consumer price index cpi,core consumer prices,pce price index mom,core pce price index mom,producer prices,non farm payrolls,unemployment rate,initial jobless claims,gdp growth rate,interest rate",
  spanMonths = 3
) {
  const apiKey = getTradingEconomicsKey();
  if (!apiKey) return [];

  const url = `https://api.tradingeconomics.com/icalendar/country/${encodeURIComponent(
    countries
  )}/indicator/${encodeURIComponent(indicators)}?c=${encodeURIComponent(
    apiKey
  )}&span=${encodeURIComponent(spanMonths)}M`;

  const data = await fetchTimeout(url, 3200);
  return normalizeICalendarList(data, "TE iCalendar Indicator");
}

async function fetchTeICalendarByTickers(
  tickers = "CPIUS,CPICOREYOYUS,PCEUS,COREPCEMUS,PPIUS,NFPUS,USURTOT,INJCJC,GDPUS,FDTR",
  spanMonths = 3
) {
  const apiKey = getTradingEconomicsKey();
  if (!apiKey) return [];

  const url = `https://api.tradingeconomics.com/icalendar/ticker/${encodeURIComponent(
    tickers
  )}?c=${encodeURIComponent(apiKey)}&span=${encodeURIComponent(spanMonths)}M`;

  const data = await fetchTimeout(url, 3200);
  return normalizeICalendarList(data, "TE iCalendar Ticker");
}

function normalizeCalendar(rawList, fallbackSource = "Economic Calendar") {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => {
      const c = String(item?.country || "").toUpperCase();
      return !c || c === "US" || c === "USD";
    })
    .map((item) => ({
      date: normalizeDateIso(item.date || item.datetime || ""),
      title: item.event || item.title || "US Event",
      impact: item.impact || "Medium",
      previous: item.previous ?? item.prev ?? "-",
      forecast: item.estimate ?? item.forecast ?? item.consensus ?? "-",
      actual: extractActualValue(item),
      source: item.source || fallbackSource
    }));
}

function canonicalTitleKey(title = "") {
  return String(title)
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b(y\/y|m\/m|q\/q|yoy|mom|qoq|us|united states)\b/gi, "")
    .replace(/[^a-z0-9]/g, "");
}

function mergeCalendars(...lists) {
  const map = new Map();
  const makeKey = (ev) => {
    const d = new Date(ev.date);
    const bucket = Number.isNaN(d.getTime())
      ? String(ev.date || "").slice(0, 10)
      : d.toISOString().slice(0, 10);
    return `${bucket}_${canonicalTitleKey(ev.title)}`;
  };

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const key = makeKey(item);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, item);
      } else {
        const itemAct = extractActualValue(item.actual);
        const prevAct = extractActualValue(prev.actual);
        const nextActual = itemAct || prevAct;
        map.set(key, {
          ...prev,
          ...item,
          date: item.date || prev.date,
          previous: item.previous && item.previous !== "-" ? item.previous : prev.previous,
          forecast: item.forecast && item.forecast !== "-" ? item.forecast : prev.forecast,
          actual: nextActual,
          source: itemAct ? item.source : (prev.source || item.source)
        });
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
}

async function fetchFreshLive() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const TE_KEY = getTradingEconomicsKey();
  const now = new Date();
  const from = new Date(now.getTime() - 5 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const customIndicators = process.env.TE_ICAL_INDICATORS || undefined;
  const customTickers = process.env.TE_ICAL_TICKERS || undefined;
  const spanMonths = Number(process.env.TE_ICAL_SPAN_MONTHS || 3) || 3;

  const [goldRes, teIndRes, teTickRes, fmpRes, ffRes] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2500),
    TE_KEY
      ? fetchTeICalendarByCountryIndicators("united states", customIndicators, spanMonths)
      : Promise.resolve([]),
    TE_KEY
      ? fetchTeICalendarByTickers(customTickers, spanMonths)
      : Promise.resolve([]),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          2800
        )
      : Promise.resolve([]),
    fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2500)
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  const teIndList = teIndRes.status === "fulfilled" ? teIndRes.value : [];
  const teTickList = teTickRes.status === "fulfilled" ? teTickRes.value : [];
  const ffList = ffRes.status === "fulfilled" ? normalizeCalendar(ffRes.value, "ForexFactory Live Feed") : [];
  const fmpList = fmpRes.status === "fulfilled" ? normalizeCalendar(fmpRes.value, "FMP Economic Calendar") : [];

  // teIndList & teTickList ditempatkan paling akhir agar nilai Actual dari /icalendar menimpa status kosong
  const calendarLive = mergeCalendars(ffList, fmpList, teIndList, teTickList);

  return {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      tradingEconomicsConfigured: Boolean(TE_KEY),
      teIndicatorCount: teIndList.length,
      teTickerCount: teTickList.length,
      fmpConfigured: Boolean(FMP_KEY)
    },
    quotes,
    calendarLive
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();
  const action = String(req.query?.action || req.body?.action || "");

  if (req.method === "POST" || action === "analyze-event") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const basePayload =
        memCache.payload && now - memCache.ts < 8000
          ? memCache.payload
          : await fetchFreshLive().catch(() => memCache.payload || { quotes: {}, calendarLive: [] });

      const targetEvent =
        body.event ||
        (typeof body.eventIndex === "number" && Array.isArray(basePayload.calendarLive)
          ? basePayload.calendarLive[body.eventIndex]
          : null) || {
          title: req.query?.title || "US Economic Event",
          impact: req.query?.impact || "High",
          previous: req.query?.previous || "-",
          forecast: req.query?.forecast || "-",
          actual: req.query?.actual || null,
          date: req.query?.date || new Date().toISOString()
        };

      const aiResult = await analyzeEventWithGemini(
        targetEvent,
        body.quotes || basePayload.quotes || {},
        basePayload.calendarLive || []
      );

      return res.status(200).json({ ...aiResult, timestamp: Date.now(), event: targetEvent });
    } catch (err) {
      return res.status(200).json({
        ok: true,
        engine: "rule-engine-fallback",
        analysis: buildRuleBasedEventAnalysis({}, memCache.payload?.quotes?.xau?.price),
        error: err.message
      });
    }
  }

  const force = req.query?.force === "1";
  if (!force && memCache.payload && now - memCache.ts < 1500) {
    return res.status(200).json(memCache.payload);
  }

  try {
    const fresh = await fetchFreshLive();
    if ((!fresh.calendarLive || fresh.calendarLive.length === 0) && memCache.payload?.calendarLive) {
      fresh.calendarLive = memCache.payload.calendarLive;
    }
    if ((!fresh.quotes || Object.keys(fresh.quotes).length === 0) && memCache.payload?.quotes) {
      fresh.quotes = memCache.payload.quotes;
    }
    memCache = { payload: fresh, ts: Date.now() };
    return res.status(200).json(fresh);
  } catch (err) {
    if (memCache.payload) return res.status(200).json(memCache.payload);
    return res.status(200).json({ ok: false, error: err.message, quotes: {}, calendarLive: [] });
  }
}
