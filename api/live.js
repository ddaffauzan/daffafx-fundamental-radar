// api/live.js
let memCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 3500, init = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ac.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/2.0",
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

function getAskNewsKey() {
  return (
    process.env.ASKNEWS_API_KEY ||
    "ank_rsEDKmm3XgnEYEWc3hTmycfwKKQ3enskJyoZ3sRsdn"
  ).trim();
}

function getFmpKey() {
  return (process.env.FMP_API_KEY || "").trim();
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
  if (item === null || item === undefined) return null;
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

function formatNumWithUnit(val, referenceStr = "") {
  if (val === null || val === undefined || val === "") return "-";
  const s = String(val).trim();
  if (s === "-" || s.toUpperCase() === "NULL") return "-";
  if (/[%KMBT]$/i.test(s)) return s;
  const ref = String(referenceStr || "");
  if (ref.includes("%") && !s.includes("%")) return `${s}%`;
  return s;
}

function normalizeCalendar(rawList, fallbackSource = "Economic Calendar") {
  const arr = Array.isArray(rawList)
    ? rawList
    : Array.isArray(rawList?.data)
    ? rawList.data
    : [];

  return arr
    .filter((item) => {
      const c = String(item?.country || item?.Country || item?.currency || "").toUpperCase().trim();
      return !c || c === "US" || c === "USD" || c === "UNITED STATES";
    })
    .map((item) => {
      const rawPrev = item.previous ?? item.prev ?? item.Previous ?? "-";
      const rawFcst = item.estimate ?? item.forecast ?? item.consensus ?? item.Forecast ?? "-";
      const rawAct = extractActualValue(item);
      const unitHint = String(rawFcst !== "-" ? rawFcst : rawPrev);

      return {
        date: normalizeDateIso(item.date || item.datetime || item.Date || ""),
        title: item.event || item.title || item.Event || "US Economic Event",
        impact: normalizeImpact(item.impact || item.Importance || "Medium"),
        previous: formatNumWithUnit(rawPrev, unitHint),
        forecast: formatNumWithUnit(rawFcst, unitHint),
        actual: rawAct ? formatNumWithUnit(rawAct, unitHint) : null,
        source: item.source || fallbackSource
      };
    });
}

function normalizeImpact(raw) {
  const s = String(raw || "").toLowerCase();
  if (s === "3" || s.includes("high")) return "High";
  if (s === "1" || s.includes("low")) return "Low";
  return "Medium";
}

function canonicalTitleKey(title = "") {
  return String(title)
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/\b(y\/y|m\/m|q\/q|yoy|mom|qoq|us|united states|final|prelim|flash)\b/gi, "")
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
          impact: prev.impact === "High" || item.impact === "High" ? "High" : (item.impact || prev.impact),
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

async function fetchAskNewsMacroReleases() {
  const askKey = getAskNewsKey();
  if (!askKey) return { articles: [], ok: false };

  const query = encodeURIComponent(
    "US CPI OR Core PCE OR Nonfarm Payrolls OR NFP OR Federal Reserve FOMC OR Initial Jobless Claims OR US GDP OR PPI"
  );
  const url = `https://api.asknews.app/v1/news/search?query=${query}&n_articles=12&return_type=dicts&method=nl&categories=Finance,Politics&sort_by=published_date`;

  try {
    const data = await fetchTimeout(url, 3500, {
      headers: {
        Authorization: `Bearer ${askKey}`,
        "X-API-Key": askKey
      }
    });
    const articles = Array.isArray(data?.as_dicts)
      ? data.as_dicts
      : Array.isArray(data?.articles)
      ? data.articles
      : Array.isArray(data)
      ? data
      : [];
    return { articles, ok: true };
  } catch (err) {
    return { articles: [], ok: false, error: err.message };
  }
}

function enrichCalendarWithAskNews(calendarList, askArticles) {
  if (!Array.isArray(calendarList) || !Array.isArray(askArticles) || askArticles.length === 0) {
    return calendarList;
  }

  const nowMs = Date.now();
  const keywordMatchers = [
    {
      test: (t) => /cpi|consumer price/i.test(t) && !/core/i.test(t),
      newsRegex: /\b(?:us\s+)?cpi\b[^.%]{0,45}?\b(-?\d+\.\d+%)/i
    },
    {
      test: (t) => /core cpi/i.test(t),
      newsRegex: /\bcore\s+cpi\b[^.%]{0,45}?\b(-?\d+\.\d+%)/i
    },
    {
      test: (t) => /core pce/i.test(t),
      newsRegex: /\bcore\s+pce\b[^.%]{0,45}?\b(-?\d+\.\d+%)/i
    },
    {
      test: (t) => /non-?farm|nfp/i.test(t),
      newsRegex: /\b(?:nonfarm\s+payrolls|payrolls|nfp)\b[^0-9-]{0,45}?\b(-?\d+(?:\.\d+)?k)\b/i
    },
    {
      test: (t) => /unemployment rate/i.test(t),
      newsRegex: /\bunemployment\s+rate\b[^.%]{0,45}?\b(\d+\.\d+%)/i
    },
    {
      test: (t) => /initial jobless/i.test(t),
      newsRegex: /\bjobless\s+claims\b[^0-9]{0,45}?\b(\d{3}k)\b/i
    }
  ];

  return calendarList.map((ev) => {
    if (extractActualValue(ev.actual)) return ev;
    const evTime = new Date(ev.date).getTime();
    if (Number.isNaN(evTime) || evTime > nowMs + 60000 || nowMs - evTime > 24 * 3600000) {
      return ev;
    }

    const matcher = keywordMatchers.find((m) => m.test(ev.title || ""));
    if (!matcher) return ev;

    for (const art of askArticles) {
      const pubMs = new Date(art.pub_date || art.published_date || 0).getTime();
      if (!Number.isNaN(pubMs) && pubMs < evTime - 120000) continue;

      const blob = `${art.title || ""} ${art.summary || ""}`;
      const match = blob.match(matcher.newsRegex);
      if (match && match[1]) {
        return {
          ...ev,
          actual: match[1].toUpperCase(),
          source: `${ev.source} + AskNews Live`
        };
      }
    }
    return ev;
  });
}

async function fetchFmpCalendar(from, to, fmpKey) {
  if (!fmpKey) return [];
  try {
    const stableUrl = `https://financialmodelingprep.com/stable/economic-calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(fmpKey)}`;
    const res = await fetchTimeout(stableUrl, 3000);
    if (Array.isArray(res) && res.length > 0) return res;
  } catch {}
  try {
    const v3Url = `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(fmpKey)}`;
    const res = await fetchTimeout(v3Url, 3000);
    if (Array.isArray(res)) return res;
  } catch {}
  return [];
}

async function fetchFreshLive() {
  const FMP_KEY = getFmpKey();
  const now = new Date();
  const from = new Date(now.getTime() - 4 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const [goldRes, ffRes, fmpCalRes, askRes] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2400),
    fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2600),
    fetchFmpCalendar(from, to, FMP_KEY),
    fetchAskNewsMacroReleases()
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  const ffList =
    ffRes.status === "fulfilled"
      ? normalizeCalendar(ffRes.value, "ForexFactory Live")
      : [];
  const fmpList =
    fmpCalRes.status === "fulfilled"
      ? normalizeCalendar(fmpCalRes.value, "FMP Calendar")
      : [];

  const askData = askRes.status === "fulfilled" ? askRes.value : { articles: [], ok: false };
  let calendarLive = mergeCalendars(ffList, fmpList);
  calendarLive = enrichCalendarWithAskNews(calendarLive, askData.articles);

  const askFlashNews = (askData.articles || []).slice(0, 8).map((a) => ({
    title: a.title || "AskNews Macro Update",
    summary: a.summary || "",
    link: a.article_url || a.url || "#",
    pubDate: normalizeDateIso(a.pub_date || a.published_date || new Date().toISOString()),
    source: a.source_id ? `AskNews (${a.source_id})` : "AskNews Live"
  }));

  return {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      askNewsConfigured: Boolean(getAskNewsKey()),
      askNewsActive: Boolean(askData.ok),
      fmpConfigured: Boolean(FMP_KEY),
      ffCount: ffList.length,
      fmpCount: fmpList.length
    },
    quotes,
    calendarLive,
    askFlashNews
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();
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
