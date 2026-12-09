// api/data.js
let dataCache = { payload: null, ts: 0 };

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
      ? [item.actual, item.Actual, item.actualValue, item.LatestValue, item.value, item.Value]
      : [item];

  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (
      str !== "" &&
      str !== "-" &&
      str.toUpperCase() !== "WAIT" &&
      str.toUpperCase() !== "NULL" &&
      str.toUpperCase() !== "N/A"
    ) {
      return str;
    }
  }
  return null;
}

function normalizeCalendar(rawList, fallbackSource = "Economic Calendar") {
  const arr = Array.isArray(rawList) ? rawList : [];
  return arr
    .filter((item) => {
      const c = String(item?.country || item?.Country || item?.currency || "").toUpperCase();
      return !c || c === "US" || c === "USD" || c === "UNITED STATES";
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

async function fetchFredSeries(seriesId, apiKey) {
  if (!apiKey) return null;
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(
    seriesId
  )}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=10`;

  const data = await fetchTimeout(url, 3200);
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

async function fetchFmpLiveNews(fmpKey) {
  if (!fmpKey) return [];
  const items = [];

  try {
    const fxNews = await fetchTimeout(
      `https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=12&apikey=${encodeURIComponent(fmpKey)}`,
      3000
    );
    if (Array.isArray(fxNews)) {
      for (const n of fxNews) {
        if (n?.title) {
          items.push({
            title: n.title,
            summary: n.text ? String(n.text).slice(0, 180) + "..." : "",
            link: n.url || "#",
            pubDate: normalizeDateIso(n.publishedDate || new Date().toISOString()),
            source: `FMP • ${n.publisher || n.site || "Forex News"}`
          });
        }
      }
    }
  } catch {}

  if (items.length < 5) {
    try {
      const stkNews = await fetchTimeout(
        `https://financialmodelingprep.com/stable/news/stock-latest?page=0&limit=10&apikey=${encodeURIComponent(fmpKey)}`,
        3000
      );
      if (Array.isArray(stkNews)) {
        for (const n of stkNews) {
          if (n?.title) {
            items.push({
              title: n.title,
              summary: n.text ? String(n.text).slice(0, 180) + "..." : "",
              link: n.url || "#",
              pubDate: normalizeDateIso(n.publishedDate || new Date().toISOString()),
              source: `FMP • ${n.publisher || n.site || "Market News"}`
            });
          }
        }
      }
    } catch {}
  }

  return items.slice(0, 15);
}

async function fetchAskNewsGeopolitical() {
  const askKey = getAskNewsKey();
  if (!askKey) return [];

  const query = encodeURIComponent(
    "geopolitical conflict OR Middle East war OR US China tariffs OR oil supply crisis OR sanctions OR central bank gold reserves"
  );
  const url = `https://api.asknews.app/v1/news/search?query=${query}&n_articles=10&return_type=dicts&method=nl&categories=Politics,World,Finance&sort_by=published_date`;

  try {
    const data = await fetchTimeout(url, 3800, {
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

    return articles.map((a, idx) => {
      const title = a.title || `Geopolitical Update #${idx + 1}`;
      const summary = a.summary || "";
      const textLower = `${title} ${summary}`.toLowerCase();
      let riskLevel = "MODERATE";
      if (/war|missile|strike|sanction|crisis|escalat|blockade|embargo|attack/.test(textLower)) {
        riskLevel = "HIGH RISK";
      } else if (/talks|ceasefire|deal|agreement|ease/.test(textLower)) {
        riskLevel = "DE-ESCALATION";
      }

      return {
        title,
        summary,
        riskLevel,
        source: a.source_id || "AskNews Intelligence",
        pubDate: normalizeDateIso(a.pub_date || a.published_date || new Date().toISOString()),
        link: a.article_url || a.url || "#"
      };
    });
  } catch {
    return [];
  }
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
        summary: "",
        link: linkRaw,
        pubDate: normalizeDateIso(pubDateRaw) || new Date().toISOString(),
        source: sourceRaw
      });
    }
  }
  return items;
}

async function fetchFmpQuotes(fmpKey) {
  if (!fmpKey) return [];
  const symbols = "DX-Y.NYB,CLUSD,^TNX,^TYX,XAGUSD,^GSPC,^NDX,USDJPY";
  try {
    const v3 = await fetchTimeout(
      `https://financialmodelingprep.com/api/v3/quote/${encodeURIComponent(symbols)}?apikey=${encodeURIComponent(fmpKey)}`,
      3000
    );
    if (Array.isArray(v3) && v3.length > 0) return v3;
  } catch {}
  return [];
}

async function fetchFreshData() {
  const FMP_KEY = getFmpKey();
  const FRED_KEY = (process.env.FRED_API_KEY || "").trim();
  const now = new Date();
  const from = new Date(now.getTime() - 5 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const fredSeriesIds = [
    "DFII10",
    "FEDFUNDS",
    "WALCL",
    "CPIAUCSL",
    "CPILFESL",
    "PCEPI",
    "PCEPILFE",
    "PPIACO",
    "PAYEMS",
    "UNRATE",
    "ICSA",
    "CCSA",
    "GDP",
    "INDPRO"
  ];

  const [goldRes, fmpCalRes, ffCalRes, fmpQuoteRes, fmpNewsRes, askGeoRes, rssFallbackRes, ...fredSettled] =
    await Promise.allSettled([
      fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2500),
      FMP_KEY
        ? fetchTimeout(
            `https://financialmodelingprep.com/stable/economic-calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(FMP_KEY)}`,
            3000
          ).catch(() =>
            fetchTimeout(
              `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${encodeURIComponent(FMP_KEY)}`,
              3000
            )
          )
        : Promise.resolve([]),
      fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2600),
      fetchFmpQuotes(FMP_KEY),
      fetchFmpLiveNews(FMP_KEY),
      fetchAskNewsGeopolitical(),
      fetchTimeout(
        "https://news.google.com/rss/search?q=gold+OR+XAUUSD+OR+Federal+Reserve+OR+US+CPI+OR+NFP&hl=en-US&gl=US&ceid=US:en",
        2800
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

  const ffList =
    ffCalRes.status === "fulfilled"
      ? normalizeCalendar(ffCalRes.value, "ForexFactory Live")
      : [];
  const fmpList =
    fmpCalRes.status === "fulfilled"
      ? normalizeCalendar(fmpCalRes.value, "FMP Calendar")
      : [];
  const calendar = mergeCalendars(ffList, fmpList);

  const fred = {};
  fredSeriesIds.forEach((id, idx) => {
    const res = fredSettled[idx];
    if (res?.status === "fulfilled" && res.value) {
      fred[id] = res.value;
    }
  });

  const fmpNews = fmpNewsRes.status === "fulfilled" ? fmpNewsRes.value : [];
  const rssNews =
    rssFallbackRes.status === "fulfilled"
      ? parseRssItems(rssFallbackRes.value, "Market News Feed")
      : [];
  const news = fmpNews.length > 0 ? fmpNews : rssNews;

  const geopolitical = askGeoRes.status === "fulfilled" ? askGeoRes.value : [];

  return {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      askNewsConfigured: Boolean(getAskNewsKey()),
      askGeoCount: geopolitical.length,
      fmpConfigured: Boolean(FMP_KEY),
      fmpNewsCount: fmpNews.length,
      fredConfigured: Boolean(FRED_KEY),
      marketFeed: Boolean(quotes.xau || ffList.length > 0 || fmpList.length > 0)
    },
    quotes,
    fred,
    calendar,
    news,
    geopolitical
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();

  if (dataCache.payload && now - dataCache.ts < 3000) {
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
    if ((!fresh.geopolitical || fresh.geopolitical.length === 0) && dataCache.payload?.geopolitical) {
      fresh.geopolitical = dataCache.payload.geopolitical;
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
      news: [],
      geopolitical: []
    });
  }
}
