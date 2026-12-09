let memCache = { payload: null, ts: 0 };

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

function normalizeFmpCalendar(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => !item.country || item.country === "US" || item.country === "USD")
    .map((item) => ({
      date: item.date || item.datetime || "",
      title: item.event || item.title || "US Event",
      impact: item.impact || "Medium",
      previous: item.previous ?? item.prev ?? "-",
      forecast: item.estimate ?? item.forecast ?? item.consensus ?? "-",
      actual: extractActualValue(item),
      source: "FMP Economic Calendar"
    }));
}

function normalizeFfCalendar(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => String(item.country || "").toUpperCase() === "USD")
    .map((item) => ({
      date: item.date || "",
      title: item.title || "US Event",
      impact: item.impact || "Medium",
      previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
      forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
      actual: extractActualValue(item),
      source: "ForexFactory Live Feed"
    }));
}

function mergeDualCalendars(fmpList, ffList) {
  const map = new Map();
  const makeKey = (ev) => {
    const d = new Date(ev.date);
    const bucket = Number.isNaN(d.getTime()) ? String(ev.date || "").slice(0, 13) : d.toISOString().slice(0, 13);
    return `${bucket}_${String(ev.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  };

  for (const item of [...ffList, ...fmpList]) {
    const key = makeKey(item);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, item);
    } else {
      map.set(key, {
        ...prev,
        ...item,
        previous: item.previous && item.previous !== "-" ? item.previous : prev.previous,
        forecast: item.forecast && item.forecast !== "-" ? item.forecast : prev.forecast,
        actual: extractActualValue(item) || extractActualValue(prev)
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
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

async function fetchFreshLive() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const now = new Date();
  const from = new Date(now.getTime() - 4 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const [goldRes, dxyRes, wtiRes, us10yRes, us30yRes, fmpCalRes, ffCalRes] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2200),
    fetchYahooQuote("DX-Y.NYB"),
    fetchYahooQuote("CL=F"),
    fetchYahooQuote("^TNX"),
    fetchYahooQuote("^TYX"),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          2500
        )
      : Promise.resolve([]),
    fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2200)
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }
  if (dxyRes.status === "fulfilled" && dxyRes.value) quotes.dxy = dxyRes.value;
  if (wtiRes.status === "fulfilled" && wtiRes.value) quotes.wti = wtiRes.value;
  if (us10yRes.status === "fulfilled" && us10yRes.value) quotes.us10y = us10yRes.value;
  if (us30yRes.status === "fulfilled" && us30yRes.value) quotes.us30y = us30yRes.value;

  const fmpCal = fmpCalRes.status === "fulfilled" ? normalizeFmpCalendar(fmpCalRes.value) : [];
  const ffCal = ffCalRes.status === "fulfilled" ? normalizeFfCalendar(ffCalRes.value) : [];
  const calendarLive = mergeDualCalendars(fmpCal, ffCal);

  return {
    ok: true,
    timestamp: Date.now(),
    quotes,
    calendarLive
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();
  const force = req.query?.force === "1";

  if (!force && memCache.payload && now - memCache.ts < 2000) {
    return res.status(200).json(memCache.payload);
  }

  try {
    const fresh = await fetchFreshLive();
    if ((!fresh.quotes || Object.keys(fresh.quotes).length === 0) && memCache.payload?.quotes) {
      fresh.quotes = memCache.payload.quotes;
    }
    if ((!fresh.calendarLive || fresh.calendarLive.length === 0) && memCache.payload?.calendarLive) {
      fresh.calendarLive = memCache.payload.calendarLive;
    }
    memCache = { payload: fresh, ts: Date.now() };
    return res.status(200).json(fresh);
  } catch (err) {
    if (memCache.payload) return res.status(200).json(memCache.payload);
    return res.status(200).json({ ok: false, error: err.message, quotes: {}, calendarLive: [] });
  }
}
