let dataCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 2500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/1.0" }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchTextTimeout(url, ms = 2500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/1.0" }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

function extractActualValue(item) {
  const candidates = [
    item?.actual,
    item?.actualValue,
    item?.actual_value,
    item?.result,
    item?.value
  ];
  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (str !== "" && str !== "-" && str.toUpperCase() !== "WAIT" && str.toUpperCase() !== "NULL") {
      return str;
    }
  }
  return null;
}

async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=5m&range=1d`;
  const json = await fetchTimeout(url, 2200);
  const res = json?.chart?.result?.[0];
  const meta = res?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number") return null;
  const price = meta.regularMarketPrice;
  const prevClose = meta.chartPreviousClose || meta.previousClose || price;
  const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
  const closes = (res?.indicators?.quote?.[0]?.close || []).filter((v) => typeof v === "number");
  const spark = closes.slice(-24).map((v) => ({ value: v }));
  return { price, chgPct, spark };
}

async function fetchLiveGoldNews() {
  try {
    const xml = await fetchTextTimeout(
      "https://news.google.com/rss/search?q=XAUUSD+OR+%22Gold+price%22+OR+%22Federal+Reserve%22+OR+%22US+CPI%22&hl=en-US&gl=US&ceid=US:en",
      2500
    );
    const items = [];
    const blocks = xml.match(/<item>([\s\S]*?)<\/item>/g) || [];
    for (const block of blocks.slice(0, 12)) {
      const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>|<title>([\s\S]*?)<\/title>/);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
      const title = (titleMatch?.[1] || titleMatch?.[2] || "").replace(/&amp;/g, "&").trim();
      const link = (linkMatch?.[1] || "").trim();
      if (title && link) {
        items.push({
          title,
          link,
          pubDate: dateMatch?.[1]?.trim() || new Date().toISOString(),
          source: (srcMatch?.[1] || "Market News").trim()
        });
      }
    }
    return items;
  } catch (e) {
    return [];
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();

  if (dataCache.payload && now - dataCache.ts < 10000) {
    return res.status(200).json(dataCache.payload);
  }

  const FMP_KEY = process.env.FMP_API_KEY || "";
  const FRED_KEY = process.env.FRED_API_KEY || "";

  const from = new Date(now - 4 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now + 7 * 86400000).toISOString().slice(0, 10);

  const fredIds = [
    "DFII10", "FEDFUNDS", "CPIAUCSL", "CPILFESL", "PCEPI", "PCEPILFE",
    "PPIACO", "PAYEMS", "UNRATE", "ICSA", "CCSA", "GDP", "RETAIL",
    "INDPRO", "SENTIMENT", "DURABLE", "HOUSING", "WALCL", "DGS2"
  ];

  const yahooMap = {
    dxy: "DX-Y.NYB",
    wti: "CL=F",
    us10y: "^TNX",
    us30y: "^TYX",
    silver: "SI=F",
    sp500: "^GSPC",
    nasdaq: "^NDX",
    usdjpy: "JPY=X"
  };

  const [goldRes, fmpCalRes, ffCalRes, newsRes, yahooEntries, fredEntries] = await Promise.all([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2200).catch(() => null),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          2500
        ).catch(() => [])
      : Promise.resolve([]),
    fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2200).catch(() => []),
    fetchLiveGoldNews(),
    Promise.all(
      Object.entries(yahooMap).map(async ([k, sym]) => [k, await fetchYahooQuote(sym).catch(() => null)])
    ),
    Promise.all(
      fredIds.map(async (id) => {
        if (!FRED_KEY) return [id, null];
        try {
          const json = await fetchTimeout(
            `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${FRED_KEY}&file_type=json&sort_order=desc&limit=10`,
            2500
          );
          const valid = (json?.observations || []).filter((o) => o.value && o.value !== ".");
          if (!valid[0]) return [id, null];
          return [
            id,
            {
              actual: valid[0].value,
              previous: valid[1]?.value || "-",
              date: valid[0].date,
              history: valid.slice(0, 8).reverse().map((o) => ({ date: o.date, value: Number(o.value) }))
            }
          ];
        } catch (e) {
          return [id, null];
        }
      })
    )
  ]);

  const prevPayload = dataCache.payload || {};

  const quotes = { ...(prevPayload.quotes || {}) };
  if (goldRes?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.items[0].xauPrice),
      chgPct: Number(goldRes.items[0].pcXau || 0)
    };
  }
  for (const [k, val] of yahooEntries) {
    if (val) quotes[k] = val;
  }

  const fred = { ...(prevPayload.fred || {}) };
  for (const [id, val] of fredEntries) {
    if (val) fred[id] = val;
  }

  if (fred.DGS2 && fred.DGS2.actual) {
    const p2 = Number(fred.DGS2.actual);
    const prev2 = Number(fred.DGS2.previous || p2);
    quotes.us02y = {
      price: p2,
      chgPct: prev2 ? ((p2 - prev2) / prev2) * 100 : 0,
      spark: fred.DGS2.history || []
    };
  }

  const calMap = new Map();
  const makeKey = (ev) => {
    const d = new Date(ev.date);
    const bucket = Number.isNaN(d.getTime()) ? String(ev.date || "").slice(0, 13) : d.toISOString().slice(0, 13);
    return `${bucket}_${String(ev.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  };

  if (Array.isArray(ffCalRes)) {
    for (const item of ffCalRes) {
      if (String(item.country || "").toUpperCase() !== "USD") continue;
      const ev = {
        date: item.date || "",
        title: item.title || "US Event",
        impact: item.impact || "Medium",
        previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
        forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
        actual: extractActualValue(item),
        source: "ForexFactory Live Feed"
      };
      calMap.set(makeKey(ev), ev);
    }
  }

  if (Array.isArray(fmpCalRes)) {
    for (const item of fmpCalRes) {
      if (item.country && item.country !== "US" && item.country !== "USD") continue;
      const ev = {
        date: item.date || item.datetime || "",
        title: item.event || item.title || "US Event",
        impact: item.impact || "Medium",
        previous: item.previous ?? item.prev ?? "-",
        forecast: item.estimate ?? item.forecast ?? item.consensus ?? "-",
        actual: extractActualValue(item),
        source: "FMP Economic Calendar"
      };
      const k = makeKey(ev);
      const prev = calMap.get(k);
      calMap.set(k, prev ? {
        ...prev,
        ...ev,
        previous: ev.previous && ev.previous !== "-" ? ev.previous : prev.previous,
        forecast: ev.forecast && ev.forecast !== "-" ? ev.forecast : prev.forecast,
        actual: extractActualValue(ev) || extractActualValue(prev)
      } : ev);
    }
  }

  const freshCalendar = Array.from(calMap.values()).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const calendar = freshCalendar.length > 0 ? freshCalendar : (prevPayload.calendar || []);
  const news = newsRes.length > 0 ? newsRes : (prevPayload.news || []);

  const payload = {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      fmpConfigured: Boolean(FMP_KEY) || calendar.length > 0,
      fredConfigured: Boolean(FRED_KEY),
      marketFeed: true
    },
    quotes,
    calendar,
    fred,
    news
  };

  dataCache = { payload, ts: Date.now() };
  return res.status(200).json(payload);
}
