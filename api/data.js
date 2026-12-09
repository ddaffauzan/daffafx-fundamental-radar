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
        Accept: "application/json, text/plain, application/xml, text/xml, */*",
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

function normalizeICalendarList(rawList, sourceLabel = "TE iCalendar") {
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
        ticker: String(item.Ticker || item.ticker || "").toUpperCase(),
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

function enrichFredWithICalendar(fredObj, iCalItems) {
  if (!Array.isArray(iCalItems) || iCalItems.length === 0) return fredObj;
  const out = { ...fredObj };

  const matchRules = [
    { series: "CPIAUCSL", keys: ["CPIUS"], match: (t) => t.includes("consumer price index") && !t.includes("core") },
    { series: "CPILFESL", keys: ["CPICOREYOYUS", "CPICOREMUS"], match: (t) => t.includes("core consumer price") || t.includes("core cpi") },
    { series: "PCEPILFE", keys: ["COREPCEMUS", "COREPCEUS"], match: (t) => t.includes("core pce") },
    { series: "PPIACO", keys: ["PPIUS"], match: (t) => t.includes("producer price") || t.includes("ppi") },
    { series: "UNRATE", keys: ["USURTOT"], match: (t) => t.includes("unemployment") },
    { series: "ICSA", keys: ["INJCJC"], match: (t) => t.includes("initial jobless") || t.includes("jobless claims") },
    { series: "GDP", keys: ["GDPUS"], match: (t) => t.includes("gdp") },
    { series: "FEDFUNDS", keys: ["FDTR"], match: (t) => t.includes("interest rate") || t.includes("fed funds") }
  ];

  for (const rule of matchRules) {
    const found = iCalItems.find((ev) => {
      const act = extractActualValue(ev.actual);
      if (!act) return false;
      if (ev.ticker && rule.keys.includes(ev.ticker)) return true;
      return rule.match(String(ev.title || "").toLowerCase());
    });

    if (found) {
      const actStr = extractActualValue(found.actual);
      const prevStr = found.previous && found.previous !== "-" ? String(found.previous) : (out[rule.series]?.previous || "-");
      const dateStr = found.date ? found.date.slice(0, 10) : (out[rule.series]?.date || "-");
      out[rule.series] = {
        ...(out[rule.series] || { history: [] }),
        actual: actStr,
        previous: prevStr,
        date: dateStr,
        status: out[rule.series]?.status || "TE_ICALENDAR"
      };
    }
  }

  return out;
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

  const customIndicators = process.env.TE_ICAL_INDICATORS || undefined;
  const customTickers = process.env.TE_ICAL_TICKERS || undefined;
  const spanMonths = Number(process.env.TE_ICAL_SPAN_MONTHS || 3) || 3;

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

  const [goldRes, teIndRes, teTickRes, fmpCalRes, ffCalRes, fmpQuoteRes, newsRes, ...fredSettled] =
    await Promise.allSettled([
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

  const teIndList = teIndRes.status === "fulfilled" ? teIndRes.value : [];
  const teTickList = teTickRes.status === "fulfilled" ? teTickRes.value : [];
  const ffList =
    ffCalRes.status === "fulfilled"
      ? normalizeCalendar(ffCalRes.value, "ForexFactory Live Feed")
      : [];
  const fmpList =
    fmpCalRes.status === "fulfilled"
      ? normalizeCalendar(fmpCalRes.value, "FMP Economic Calendar")
      : [];

  const calendar = mergeCalendars(ffList, fmpList, teIndList, teTickList);

  let fred = {};
  fredSeriesIds.forEach((id, idx) => {
    const res = fredSettled[idx];
    if (res?.status === "fulfilled" && res.value) {
      fred[id] = res.value;
    }
  });
  fred = enrichFredWithICalendar(fred, [...teIndList, ...teTickList]);

  const news =
    newsRes.status === "fulfilled"
      ? parseRssItems(newsRes.value, "Google Market News")
      : [];

  return {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      tradingEconomicsConfigured: Boolean(TE_KEY),
      teIndicatorCount: teIndList.length,
      teTickerCount: teTickList.length,
      fmpConfigured: Boolean(FMP_KEY),
      fredConfigured: Boolean(FRED_KEY),
      marketFeed: Boolean(quotes.xau || teIndList.length > 0 || teTickList.length > 0 || ffList.length > 0)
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
