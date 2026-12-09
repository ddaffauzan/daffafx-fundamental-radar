let dataCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 3000, init = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      ...init,
      signal: ac.signal,
      cache: "no-store",
      headers: {
        "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/1.0",
        ...(init.headers || {})
      }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const contentType = r.headers.get("content-type") || "";
    if (contentType.includes("xml") || contentType.includes("rss")) {
      return await r.text();
    }
    const rawText = await r.text();
    try {
      return JSON.parse(rawText);
    } catch {
      return rawText;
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
          item.outcome,
          item.result,
          item.value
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

function normalizeTeEventsCalendar(rawList, country = "United States") {
  if (!Array.isArray(rawList)) return [];
  const targetCountry = String(country || "United States").trim().toLowerCase();

  return rawList
    .filter((item) => {
      const c = String(item?.Country || item?.country || "").trim().toLowerCase();
      return !c || c === targetCountry || c === "us" || c === "usa";
    })
    .map((item) => ({
      date: normalizeDateIso(item.Date || item.date || item.UTCDate || ""),
      title: item.Event || item.event || item.Category || item.Indicator || "US Economic Event",
      impact: mapTeImportance(item.Importance ?? item.importance),
      previous: item.Previous ?? item.previous ?? "-",
      forecast: item.Forecast ?? item.forecast ?? item.TEForecast ?? item.Consensus ?? "-",
      actual: extractActualValue(item),
      source: "Trading Economics Events"
    }));
}

async function fetchTradingEconomicsEventsCalendar(country = "United States") {
  const apiKey = getTradingEconomicsKey();
  if (!apiKey) return [];

  const encodedCountry = encodeURIComponent(country);
  const url = `https://api.tradingeconomics.com/calendar/events/country/${encodedCountry}?c=${encodeURIComponent(
    apiKey
  )}&f=json`;

  const data = await fetchTimeout(url, 3200);
  if (!Array.isArray(data)) return [];
  return normalizeTeEventsCalendar(data, country);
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

function mergeCalendars(...lists) {
  const map = new Map();
  const makeKey = (ev) => {
    const d = new Date(ev.date);
    const bucket = Number.isNaN(d.getTime())
      ? String(ev.date || "").slice(0, 13)
      : d.toISOString().slice(0, 13);
    return `${bucket}_${String(ev.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  };

  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const key = makeKey(item);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, item);
      } else {
        const nextActual = extractActualValue(item.actual) || extractActualValue(prev.actual);
        map.set(key, {
          ...prev,
          ...item,
          previous: item.previous && item.previous !== "-" ? item.previous : prev.previous,
          forecast: item.forecast && item.forecast !== "-" ? item.forecast : prev.forecast,
          actual: nextActual,
          source: nextActual && extractActualValue(item.actual) ? item.source : prev.source || item.source
        });
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
}

async function fetchFredSeries(seriesId, apiKey) {
  if (!apiKey) return null;
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(
    seriesId
  )}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=12`;

  const data = await fetchTimeout(url, 3000);
  const obs = (data?.observations || [])
    .filter((o) => o.value && o.value !== ".")
    .map((o) => ({ date: o.date, value: Number(o.value) }))
    .filter((o) => !Number.isNaN(o.value));

  if (obs.length === 0) return null;
  const chrono = obs.slice().reverse();
  const latest = obs[0];
  const prev = obs[1] || latest;

  return {
    actual: String(latest.value),
    previous: String(prev.value),
    date: latest.date,
    status: "LIVE_FRED",
    history: chrono.slice(-8)
  };
}

function parseRssItems(xmlText, defaultSource) {
  if (typeof xmlText !== "string" || !xmlText.includes("<item>")) return [];
  const items = [];
  const itemMatches = xmlText.match(/<item[\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches.slice(0, 10)) {
    const titleRaw =
      (block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/i)?.[1] ||
        block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ||
        "").trim();
    const linkRaw = (block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "#").trim();
    const pubDateRaw = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || "").trim();
    const sourceRaw =
      (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || defaultSource).trim();

    if (titleRaw) {
      items.push({
        title: titleRaw.replace(/&amp;/g, "&").replace(/&quot;/g, '"'),
        link: linkRaw,
        pubDate: normalizeDateIso(pubDateRaw) || new Date().toISOString(),
        source: sourceRaw
      });
    }
  }
  return items;
}

async function fetchFreshData() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const FRED_KEY = process.env.FRED_API_KEY || "";
  const TE_KEY = getTradingEconomicsKey();
  const now = new Date();
  const from = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const fredSeriesIds = [
    "DFII10",
    "FEDFUNDS",
    "WALCL",
    "CPIAUCSL",
    "CPILFESL",
    "PCEPILFE",
    "PPIACO",
    "UNRATE",
    "ICSA",
    "CCSA",
    "GDP",
    "INDPRO"
  ];

  const [goldRes, teRes, fmpCalRes, ffCalRes, fmpQuoteRes, newsRes, ...fredSettled] =
    await Promise.allSettled([
      fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2500),
      TE_KEY ? fetchTradingEconomicsEventsCalendar("United States") : Promise.resolve([]),
      FMP_KEY
        ? fetchTimeout(
            `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
            2800
          )
        : Promise.resolve([]),
      fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2500),
      FMP_KEY
        ? fetchTimeout(
            `https://financialmodelingprep.com/api/v3/quote/DX-Y.NYB,CLUSD,^TNX,^TYX,XAGUSD,^GSPC,^NDX,USDJPY?apikey=${FMP_KEY}`,
            2800
          )
        : Promise.resolve([]),
      fetchTimeout(
        "https://news.google.com/rss/search?q=gold+OR+XAUUSD+OR+Federal+Reserve+OR+US+CPI+OR+NFP&hl=en-US&gl=US&ceid=US:en",
        3000
      ),
      ...fredSeriesIds.map((id) => fetchFredSeries(id, FRED_KEY))
    ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  if (fmpQuoteRes.status === "fulfilled" && Array.isArray(fmpQuoteRes.value)) {
    const symMap = {
      "DX-Y.NYB": "dxy",
      "CLUSD": "wti",
      "^TNX": "us10y",
      "^TYX": "us30y",
      "XAGUSD": "silver",
      "^GSPC": "sp500",
      "^NDX": "nasdaq",
      "USDJPY": "usdjpy"
    };
    for (const q of fmpQuoteRes.value) {
      const targetKey = symMap[q?.symbol];
      if (targetKey && typeof q?.price === "number") {
        quotes[targetKey] = {
          price: Number(q.price),
          chgPct: Number(q.changesPercentage ?? 0)
        };
      }
    }
  }

  const teList = teRes.status === "fulfilled" ? teRes.value : [];
  const ffList =
    ffCalRes.status === "fulfilled"
      ? normalizeCalendar(ffCalRes.value, "ForexFactory Live Feed")
      : [];
  const fmpList =
    fmpCalRes.status === "fulfilled"
      ? normalizeCalendar(fmpCalRes.value, "FMP Economic Calendar")
      : [];

  // teList ditempatkan paling akhir agar nilai Actual dari Trading Economics menimpa entri kosong dari feed lain
  const calendar = mergeCalendars(ffList, fmpList, teList);

  const fred = {};
  fredSeriesIds.forEach((id, idx) => {
    const res = fredSettled[idx];
    if (res?.status === "fulfilled" && res.value) {
      fred[id] = res.value;
    }
  });

  const news =
    newsRes.status === "fulfilled"
      ? parseRssItems(newsRes.value, "Google Market News")
      : [];

  return {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      tradingEconomicsConfigured: Boolean(TE_KEY),
      fmpConfigured: Boolean(FMP_KEY),
      fredConfigured: Boolean(FRED_KEY),
      marketFeed: Boolean(quotes.xau || teList.length > 0 || ffList.length > 0)
    },
    quotes,
    fred,
    calendar,
    news
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();

  if (dataCache.payload && now - dataCache.ts < 2500) {
    return res.status(200).json(dataCache.payload);
  }

  try {
    const fresh = await fetchFreshData();
    if ((!fresh.calendar || fresh.calendar.length === 0) && dataCache.payload?.calendar) {
      fresh.calendar = dataCache.payload.calendar;
    }
    if ((!fresh.news || fresh.news.length === 0) && dataCache.payload?.news) {
      fresh.news = dataCache.payload.news;
    }
    dataCache = { payload: fresh, ts: Date.now() };
    return res.status(200).json(fresh);
  } catch (err) {
    if (dataCache.payload) return res.status(200).json(dataCache.payload);
    return res.status(200).json({
      ok: false,
      error: err.message,
      quotes: {},
      fred: {},
      calendar: [],
      news: []
    });
  }
}
