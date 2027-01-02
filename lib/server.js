const CACHE = {
  calendar: { value: null, ts: 0 },
  quotes: { value: null, ts: 0 },
  fred: { value: null, ts: 0 },
  news: { value: null, ts: 0 },
  cot: { value: null, ts: 0 },
  vix: { value: null, ts: 0 },
  snapshot: { value: null, ts: 0 }
};

const TTL = {
  calendar: 60_000,
  quotes: 30_000,
  fred: 10 * 60_000,
  news: 60_000,
  cot: 6 * 60 * 60_000,
  vix: 6 * 60 * 60_000,
  snapshot: 10_000
};

// ======================================================
// HTTP FETCH
// ======================================================

export async function fetchJson(url, timeoutMs = 8000, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        ...(init.headers || {})
      }
    });

    const text = await response.text();

    if (!response.ok) {
      let providerMessage = text;

      try {
        const parsed = JSON.parse(text);
        providerMessage =
          parsed?.error?.message ||
          parsed?.message ||
          text;
      } catch {
        // Respons bukan JSON.
      }

      const error = new Error(
        `HTTP ${response.status}: ${String(providerMessage).slice(0, 1500)}`
      );

      error.status = response.status;
      error.providerBody = text.slice(0, 2500);

      throw error;
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new Error("Provider returned invalid JSON");
    }
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(`Request timeout setelah ${timeoutMs} ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// ======================================================
// CACHE
// ======================================================

function cacheFresh(key) {
  return (
    CACHE[key].value !== null &&
    Date.now() - CACHE[key].ts < TTL[key]
  );
}

function setCache(key, value) {
  CACHE[key] = {
    value,
    ts: Date.now()
  };
  return value;
}

// ======================================================
// DATA NORMALIZATION
// ======================================================

function calendarFieldValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value).trim();
  if (!text || ["-", ".", "n/a", "na", "—"].includes(text.toLowerCase())) return null;
  return safeNumber(text) ?? text;
}

function safeNumber(value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    value === "-" ||
    value === "."
  ) {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  const n = Number(
    String(value).replace(/,/g, "").replace(/%$/, "").trim()
  );

  return Number.isFinite(n) ? n : null;
}

function isoOrNull(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ======================================================
// BIQUOTE ECONOMIC CALENDAR
// ======================================================

export function normalizeBiQuoteEvent(event) {
  const time = isoOrNull(event?.time);

  if (
    !time ||
    String(event?.countryCode || "").toUpperCase() !== "US"
  ) {
    return null;
  }

  const actual = calendarFieldValue(event.actual);
  const forecast = calendarFieldValue(event.forecast);
  const previous = calendarFieldValue(event.previous);
  const revisedPrevious = calendarFieldValue(event.revisedPrevious);

  const importance = String(
    event.importance || "low"
  ).toLowerCase();

  return {
    id: String(
      event.id ||
      event.eventId ||
      `${time}_${event.name || "event"}`
    ),
    eventId: event.eventId || null,
    date: time,
    time,
    timeMode: event.timeMode || "exact",
    title: String(event.name || "US Economic Event"),
    name: String(event.name || "US Economic Event"),
    country: "US",
    countryCode: "US",
    currency: "USD",
    impact: ({
      high: "High",
      medium: "Medium",
      low: "Low"
    })[importance] || "Low",
    type: event.type || "indicator",
    sector: event.sector || "",
    previous,
    forecast,
    actual,
    revisedPrevious,
    revision: event.revision ?? null,
    unit: event.unit || "",
    multiplier: event.multiplier || "",
    digits: event.digits ?? null,
    period: event.period || null,
    source: "BiQuote",
    sourceUrl: event.sourceUrl || null,
    actualStatus: actual === null ? "WAITING" : "RELEASED"
  };
}

const FOREX_FACTORY_CALENDAR_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
// Forex Factory updates its weekly export roughly hourly and rate-limits downloads.
// Keep a separate long cache so page polling does not hammer the free feed.
let forexFactoryCache = { value: null, ts: 0, error: null };
const FOREX_FACTORY_TTL = 55 * 60_000;

function normalizeForexFactoryEvent(event, fetchedAt) {
  const date = isoOrNull(event?.date || event?.time);
  const currency = String(event?.country || event?.currency || "").toUpperCase();
  if (!date || currency !== "USD") return null;

  const impactRaw = String(event?.impact || "low").toLowerCase();
  const impact = impactRaw.includes("high") ? "High"
    : impactRaw.includes("medium") ? "Medium"
    : impactRaw.includes("holiday") ? "Low" : "Low";
  const title = String(event?.title || event?.name || "").trim();
  if (!title) return null;

  const actual = calendarFieldValue(event?.actual);
  return {
    id: "ff_" + date + "_" + title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    eventId: null,
    date,
    time: date,
    timeMode: "exact",
    title,
    name: title,
    country: "US",
    countryCode: "US",
    currency: "USD",
    impact,
    type: "indicator",
    sector: "",
    previous: calendarFieldValue(event?.previous),
    forecast: calendarFieldValue(event?.forecast),
    actual,
    revisedPrevious: null,
    revision: null,
    unit: event?.unit || "",
    multiplier: "",
    digits: null,
    period: null,
    source: "Forex Factory",
    sources: ["Forex Factory"],
    sourceUrl: "https://www.forexfactory.com/calendar",
    providerFetchedAt: fetchedAt,
    actualStatus: actual === null ? "WAITING" : "RELEASED"
  };
}

async function getForexFactoryCalendar() {
  if (forexFactoryCache.value && Date.now() - forexFactoryCache.ts < FOREX_FACTORY_TTL) {
    return { data: forexFactoryCache.value, stale: false, error: null, fetchedAt: new Date(forexFactoryCache.ts).toISOString() };
  }
  try {
    const raw = await fetchJson(FOREX_FACTORY_CALENDAR_URL, 9000);
    if (!Array.isArray(raw)) throw new Error("Forex Factory feed bukan array JSON");
    const fetchedAt = new Date().toISOString();
    const events = raw.map(item => normalizeForexFactoryEvent(item, fetchedAt)).filter(Boolean);
    forexFactoryCache = { value: events, ts: Date.now(), error: null };
    return { data: events, stale: false, error: null, fetchedAt };
  } catch (error) {
    forexFactoryCache.error = String(error?.message || error);
    return {
      data: forexFactoryCache.value || [],
      stale: Boolean(forexFactoryCache.value),
      error: forexFactoryCache.error,
      fetchedAt: forexFactoryCache.ts ? new Date(forexFactoryCache.ts).toISOString() : null
    };
  }
}

function mergeCalendarSources(primary, secondary) {
  const merged = (primary || []).map(event => ({ ...event, sources: ["BiQuote"], source: "BiQuote" }));
  for (const event of secondary || []) {
    const match = merged.find(item => {
      const sameTitle = String(item.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
        === String(event.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const delta = Math.abs(new Date(item.date).getTime() - new Date(event.date).getTime());
      return sameTitle && delta <= 10 * 60_000;
    });
    if (!match) {
      merged.push(event);
      continue;
    }
    for (const field of ["actual", "forecast", "previous", "revisedPrevious"]) {
      if (match[field] === null || match[field] === undefined) {
        match[field] = event[field];
        if (event[field] !== null && event[field] !== undefined) {
          match.fieldSources = { ...(match.fieldSources || {}), [field]: "Forex Factory" };
        }
      }
    }
    match.sources = [...new Set([...(match.sources || ["BiQuote"]), "Forex Factory"])];
    match.actualStatus = match.actual === null || match.actual === undefined ? "WAITING" : "RELEASED";
  }
  return merged.sort((a, b) => new Date(a.date) - new Date(b.date));
}

async function getCalendar() {
  if (cacheFresh("calendar")) {
    return { data: CACHE.calendar.value, stale: false, error: null };
  }

  const now = new Date();
  const from = new Date(now.getTime() - 7 * 86400000).toISOString();
  const to = new Date(now.getTime() + 21 * 86400000).toISOString();
  const url = new URL("https://biquote.io/api/calendar");
  url.searchParams.set("countries", "US");
  url.searchParams.set("from", from);
  url.searchParams.set("to", to);
  url.searchParams.set("limit", "500");

  const [biquoteResult, forexFactory] = await Promise.allSettled([
    fetchJson(url.toString(), 9000),
    getForexFactoryCalendar()
  ]);
  let biquoteEvents = [];
  let biquoteError = null;
  if (biquoteResult.status === "fulfilled" && Array.isArray(biquoteResult.value)) {
    biquoteEvents = biquoteResult.value.map(normalizeBiQuoteEvent).filter(Boolean);
  } else {
    biquoteError = biquoteResult.status === "rejected"
      ? String(biquoteResult.reason?.message || biquoteResult.reason)
      : "BiQuote calendar response is not an array";
  }
  const ff = forexFactory.status === "fulfilled" ? forexFactory.value : { data: [], error: "Forex Factory fetch failed", stale: false };
  const events = mergeCalendarSources(biquoteEvents, ff.data || []);
  if (events.length) {
    setCache("calendar", events);
    return {
      data: events,
      stale: Boolean(biquoteError && ff.error && ff.stale),
      error: [biquoteError, ff.error].filter(Boolean).join(" | ") || null,
      providers: { biquote: biquoteError ? "unavailable" : "ok", forexFactory: ff.error ? "unavailable_or_cached" : "ok" },
      forexFactoryFetchedAt: ff.fetchedAt || null
    };
  }

  const cached = CACHE.calendar.value;
  return {
    data: Array.isArray(cached) ? cached : [],
    stale: Array.isArray(cached),
    error: [biquoteError, ff.error].filter(Boolean).join(" | ") || "All calendar providers returned no events"
  };
}
// ======================================================
// MARKET QUOTES
// ======================================================

async function getGoldQuote() {
  const data = await fetchJson(
    "https://data-asg.goldprice.org/dbXRates/USD",
    7000,
    {
      headers: {
        Referer: "https://goldprice.org/",
        Origin: "https://goldprice.org"
      }
    }
  );

  const item = data?.items?.[0];
  const price = safeNumber(item?.xauPrice);

  if (price === null) {
    throw new Error("Gold quote missing");
  }

  return {
    price,
    chgPct: safeNumber(item?.pcXau) ?? 0,
    source: "GoldPrice.org"
  };
}

async function getYahooDxyQuote() {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/DX-Y.NYB?interval=1d&range=5d";
  const data = await fetchJson(url, 7000);
  const result = data?.chart?.result?.[0];
  const meta = result?.meta;
  const price = safeNumber(meta?.regularMarketPrice);

  if (price === null || price < 70 || price > 140) {
    throw new Error("Invalid Yahoo DXY price");
  }

  const prevClose =
    safeNumber(meta?.chartPreviousClose) ??
    safeNumber(meta?.previousClose) ??
    price;

  const chgPct =
    Math.abs(prevClose) > 1e-9
      ? ((price - prevClose) / Math.abs(prevClose)) * 100
      : 0;

  const closes = (result?.indicators?.quote?.[0]?.close || [])
    .map(safeNumber)
    .filter(v => v !== null);
  const timestamps = result?.timestamp || [];

  const spark = closes.map((val, idx) => ({
    date: timestamps[idx]
      ? new Date(timestamps[idx] * 1000).toISOString().slice(0, 10)
      : String(idx),
    value: Number(val.toFixed(2))
  }));

  return {
    price: Number(price.toFixed(2)),
    chgPct: Number(chgPct.toFixed(2)),
    source: "ICE DXY (Yahoo)",
    symbol: "DX-Y.NYB",
    spark: spark.length >= 2 ? spark : undefined
  };
}

async function getBasketDxyQuote() {
  // Rumus resmi ICE US Dollar Index (6 mata uang: EUR, JPY, GBP, CAD, SEK, CHF)
  const fx = await fetchJson("https://open.er-api.com/v6/latest/USD", 7000);
  const r = fx?.rates;
  if (!r || !r.EUR || !r.JPY || !r.GBP || !r.CAD || !r.SEK || !r.CHF) {
    throw new Error("FX rates incomplete for ICE DXY");
  }

  const eurusd = 1 / Number(r.EUR);
  const usdjpy = Number(r.JPY);
  const gbpusd = 1 / Number(r.GBP);
  const usdcad = Number(r.CAD);
  const usdsek = Number(r.SEK);
  const usdchf = Number(r.CHF);

  const dxy =
    50.14348112 *
    Math.pow(eurusd, -0.576) *
    Math.pow(usdjpy, 0.136) *
    Math.pow(gbpusd, -0.119) *
    Math.pow(usdcad, 0.091) *
    Math.pow(usdsek, 0.042) *
    Math.pow(usdchf, 0.036);

  if (!Number.isFinite(dxy) || dxy < 70 || dxy > 140) {
    throw new Error("Calculated ICE DXY out of range");
  }

  return {
    price: Number(dxy.toFixed(2)),
    chgPct: 0,
    source: "ICE DXY Basket (FX)"
  };
}

async function getFmpQuotes() {
  const key = process.env.FMP_API_KEY || "";
  if (!key) return {};

  const symbols =
    "DX-Y.NYB,CLUSD,^TNX,^FVX,^TYX,^VIX,XAGUSD,^GSPC,^NDX,USDJPY";

  const url =
    `https://financialmodelingprep.com/stable/batch-quote` +
    `?symbols=${encodeURIComponent(symbols)}` +
    `&apikey=${encodeURIComponent(key)}`;

  const rows = await fetchJson(url, 8000);
  if (!Array.isArray(rows)) return {};

  const map = {
    "DX-Y.NYB": "dxy",
    "CLUSD": "wti",
    "^TNX": "us10y",
    "^FVX": "us05y",
    "^TYX": "us30y",
    "^VIX": "vix",
    "XAGUSD": "silver",
    "^GSPC": "sp500",
    "^NDX": "nasdaq",
    "USDJPY": "usdjpy"
  };

  const out = {};

  for (const row of rows) {
    const keyName = map[row?.symbol];
    const price = safeNumber(row?.price);

    if (!keyName || price === null) continue;
    // Pastikan DXY berada di rentang ICE DXY (~105), bukan Broad Dollar Index (~124)
    if (keyName === "dxy" && (price < 70 || price > 140)) continue;

    out[keyName] = {
      price: Number(price.toFixed(2)),
      chgPct: safeNumber(row.changesPercentage) ?? 0,
      source: "FMP",
      symbol: row.symbol
    };
  }

  return out;
}

async function getPublicFredVix() {
  if (cacheFresh("vix")) return CACHE.vix.value;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=VIXCLS", {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "text/csv,text/plain,*/*", "User-Agent": "DaffaFx-Fundamental-Radar/1.0" }
    });
    if (!response.ok) throw new Error(`FRED VIX CSV HTTP ${response.status}`);
    const csv = await response.text();
    const rows = csv.trim().split(/\r?\n/).slice(1).map(line => {
      const parts = line.split(",");
      return { date: parts[0]?.replace(/^"|"$/g, ""), value: safeNumber(parts[1]?.replace(/^"|"$/g, "")) };
    }).filter(row => row.date && row.value !== null).sort((a,b) => b.date.localeCompare(a.date));
    if (!rows.length) throw new Error("FRED VIX CSV has no valid observations");
    const latest = rows[0];
    const previous = rows[1] || latest;
    const quote = {
      price: Number(latest.value.toFixed(2)),
      chgPct: previous.value ? Number(((latest.value - previous.value) / Math.abs(previous.value) * 100).toFixed(2)) : 0,
      source: "CBOE VIX via FRED (daily close)",
      symbol: "VIXCLS",
      observationDate: latest.date,
      frequency: "Daily close",
      stale: (Date.now() - Date.parse(latest.date + "T23:59:59Z")) > 5 * 86400000
    };
    setCache("vix", quote);
    return quote;
  } finally {
    clearTimeout(timer);
  }
}

function attachFredQuotes(quotesObj, fredObj) {
  const fredQuoteMap = [
    { fredId: "DGS2", quoteKey: "us02y" },
    { fredId: "DGS5", quoteKey: "us05y" },
    { fredId: "DGS10", quoteKey: "us10y" },
    { fredId: "DGS30", quoteKey: "us30y" },
    { fredId: "DCOILWTICO", quoteKey: "wti" },
    { fredId: "VIXCLS", quoteKey: "vix" }
  ];

  for (const { fredId, quoteKey } of fredQuoteMap) {
    const series = fredObj?.[fredId];
    const currentPrice = safeNumber(series?.actual);
    if (currentPrice === null) continue;

    if (!quotesObj[quoteKey] || typeof quotesObj[quoteKey].price !== "number") {
      const prevPrice = safeNumber(series?.previous) ?? currentPrice;
      const chgPct =
        Math.abs(prevPrice) > 1e-9
          ? ((currentPrice - prevPrice) / Math.abs(prevPrice)) * 100
          : 0;

      quotesObj[quoteKey] = {
        price: currentPrice,
        chgPct: Number(chgPct.toFixed(2)),
        source: `FRED (${fredId})`,
        spark: Array.isArray(series?.history) ? series.history : undefined
      };
    }
  }
  // FRED DTWEXBGS sengaja TIDAK dipakai untuk quotes.dxy karena nilainya ~124 (Broad Index), bukan ICE DXY (~105).
}

async function getQuotes(fredData = {}) {
  if (cacheFresh("quotes")) {
    const cached = { ...CACHE.quotes.value };
    attachFredQuotes(cached, fredData);
    return {
      data: cached,
      stale: false,
      error: null
    };
  }

  const [gold, fmp, yahooDxy] = await Promise.allSettled([
    getGoldQuote(),
    getFmpQuotes(),
    getYahooDxyQuote()
  ]);

  const out = {};

  if (fmp.status === "fulfilled") {
    Object.assign(out, fmp.value);
  }

  if (gold.status === "fulfilled") {
    out.xau = gold.value;
  }

  if (!out.dxy || typeof out.dxy.price !== "number") {
    if (yahooDxy.status === "fulfilled") {
      out.dxy = yahooDxy.value;
    } else {
      try {
        out.dxy = await getBasketDxyQuote();
      } catch {
        // Biarkan kosong jika semua gagal
      }
    }
  }

  attachFredQuotes(out, fredData);

  if (!Object.keys(out).length) {
    const old = CACHE.quotes.value;

    return {
      data: old || {},
      stale: Boolean(old),
      error: "No market quote provider responded"
    };
  }

  setCache("quotes", out);

  return {
    data: out,
    stale: false,
    error: null
  };
}

// ======================================================
// FRED ECONOMIC DATA
// ======================================================

async function fetchFredSeries(seriesId, apiKey, options = {}) {
  const {
    limit = 12,
    historyLimit = 8,
    frequency = null,
    aggregationMethod = null
  } = options;
  const url = new URL("https://api.stlouisfed.org/fred/series/observations");

  url.searchParams.set("series_id", seriesId);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("file_type", "json");
  url.searchParams.set("sort_order", "desc");
  url.searchParams.set("limit", String(limit));
  // Convert daily FOMC target bounds to month-end observations so the chart
  // plots policy decisions, not a handful of repeated daily values.
  if (frequency) url.searchParams.set("frequency", frequency);
  if (aggregationMethod) url.searchParams.set("aggregation_method", aggregationMethod);

  const result = await fetchJson(url.toString(), 6500);
  const observations = (result?.observations || [])
    .filter(x => x.value !== "." && x.value !== null && x.value !== undefined)
    .map(x => ({ date: x.date, value: safeNumber(x.value) }))
    .filter(x => x.value !== null);

  if (!observations.length) return null;
  const chronological = observations.slice().reverse();

  return {
    actual: String(observations[0].value),
    previous: String(observations[1]?.value ?? observations[0].value),
    date: observations[0].date,
    status: "LIVE_FRED",
    history: chronological.slice(-historyLimit)
  };
}

async function fetchPublicFredSeries(seriesId, options = {}) {
  const { historyLimit = 18, monthEnd = false } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" + encodeURIComponent(seriesId);
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "text/csv,text/plain,*/*", "User-Agent": "DaffaFx-Fundamental-Radar/1.0" }
    });
    if (!response.ok) throw new Error("FRED CSV " + seriesId + " HTTP " + response.status);
    const csv = await response.text();
    const rows = csv.trim().split(/\r?\n/).slice(1).map(line => {
      const parts = line.split(",");
      return { date: String(parts[0] || "").replace(/^"|"$/g, ""), value: safeNumber(String(parts[1] || "").replace(/^"|"$/g, "")) };
    }).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.value !== null);
    let observations = rows;
    if (monthEnd) {
      const byMonth = new Map();
      for (const row of rows) byMonth.set(row.date.slice(0, 7), row);
      observations = [...byMonth.values()];
    }
    observations = observations.slice(-historyLimit);
    if (!observations.length) return null;
    return {
      actual: String(observations[observations.length - 1].value),
      previous: String(observations[observations.length - 2]?.value ?? observations[observations.length - 1].value),
      date: observations[observations.length - 1].date,
      status: "LIVE_FRED_CSV",
      history: observations
    };
  } finally {
    clearTimeout(timer);
  }
}

// Keep FRED requests below burst limits. Large Promise.all batches can
// intermittently omit otherwise valid series and leave the dashboard half-empty.
async function mapWithConcurrency(items, worker, concurrency = 4) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      try {
        results[index] = { status: "fulfilled", value: await worker(items[index], index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

async function getPublicFredBundle() {
  const specs = [
    ["DFEDTARL", 48, true], ["DFEDTARU", 48, true],
    ["FEDFUNDS", 48, false], ["DFF", 24, false],
    ["CPIAUCSL", 180, false], ["CPIAUCNS", 180, false], ["CPILFESL", 180, false], ["CPILFENS", 180, false],
    ["PCEPI", 180, false], ["PCEPILFE", 180, false], ["PPIACO", 180, false], ["PPICOR", 180, false],
    ["T5YIE", 260, false], ["T10YIE", 260, false], ["EXPINF1YR", 180, false], ["DGORDER", 180, false], ["HOUST", 180, false], ["EXHOSLUSM495S", 180, false], ["NAPM", 180, false],
    ["UNRATE", 180, false], ["U6RATE", 180, false], ["PAYEMS", 180, false],
    ["ICSA", 260, false], ["CCSA", 260, false], ["JTSJOL", 180, false],
    ["CES0500000003", 180, false], ["CIVPART", 180, false],
    ["UMCSENT", 180, false], ["RSAFS", 180, false], ["PSAVERT", 180, false],
    ["WHLSLRSMSA", 180, false], ["WHLSLRIRSA", 180, false], ["TSIFRGHT", 180, false],
    ["DGS2", 260, false], ["DGS10", 260, false]
  ];
  const settled = await mapWithConcurrency(specs, ([id, historyLimit, monthEnd]) =>
    fetchPublicFredSeries(id, { historyLimit, monthEnd }), 4);
  const data = {}, errors = [];
  settled.forEach((result, i) => {
    const id = specs[i][0];
    if (result.status === "fulfilled" && result.value) data[id] = result.value;
    else if (result.status === "rejected") errors.push(id + ": " + String(result.reason?.message || result.reason));
  });
  return { data, errors };
}

async function getFred() {
  if (cacheFresh("fred")) {
    return {
      data: CACHE.fred.value,
      stale: false,
      error: null
    };
  }

  const key = process.env.FRED_API_KEY || "";

  if (!key) {
    const fallback = await getPublicFredBundle();
    if (Object.keys(fallback.data).length) setCache("fred", fallback.data);
    return {
      data: Object.keys(fallback.data).length ? fallback.data : (CACHE.fred.value || {}),
      stale: !Object.keys(fallback.data).length && Boolean(CACHE.fred.value),
      error: fallback.errors.length ? "Public FRED CSV fallback: " + fallback.errors.slice(0, 5).join(" | ") : "FRED API key not configured; using public FRED CSV observations"
    };
  }

  const ids = [
    "DFII10",
    "DGS2",
    "DGS5",
    "T5YIE",
    "T10YIE",
    "VIXCLS",
    "DGS10",
    "DGS30",
    "DCOILWTICO",
    "DTWEXBGS",
    "FEDFUNDS",
    "DFF",
    "PCEPI",
    "PAYEMS",
    "CES0500000003",
    "DFEDTARL",
    "DFEDTARU",
    "WALCL",
    "CPIAUCSL",
    "CPIAUCNS",
    "T5YIE",
    "T10YIE",
    "EXPINF1YR",
    "DGORDER",
    "HOUST",
    "EXHOSLUSM495S",
    "NAPM",
    "CPILFESL",
    "CPILFENS",
    "PCEPILFE",
    "PPIACO",
    "UNRATE",
    "U6RATE",
    "ICSA",
    "CCSA",
    "JTSJOL",
    "CIVPART",
    "UMCSENT",
    "RSAFS",
    "PSAVERT",
    "WHLSLRSMSA",
    "WHLSLRIRSA",
    "TSIFRGHT",
    "GDP",
    "INDPRO"
  ];

  const settled = await mapWithConcurrency(ids, id => {
    if (id === "DFEDTARL" || id === "DFEDTARU") {
      return fetchFredSeries(id, key, { limit: 60, historyLimit: 60, frequency: "m", aggregationMethod: "eop" });
    }
    // Keep enough observations for year-over-year calculations and readable history charts.
    const historyLimit = ["ICSA", "CCSA", "DGS2", "DGS10", "T5YIE", "T10YIE"].includes(id) ? 260 : 180;
    return fetchFredSeries(id, key, { limit: historyLimit, historyLimit });
  }, 10);

  const data = {};
  const fredErrors = [];

  settled.forEach((result, i) => {
    if (result.status === "fulfilled" && result.value) {
      data[ids[i]] = result.value;
    } else if (result.status === "rejected") {
      fredErrors.push(ids[i] + ": " + String(result.reason?.message || result.reason));
    }
  });

  // Retry important Fed/inflation series that may fail transiently under provider load.
  const priorityIds = ["DFEDTARL", "DFEDTARU", "PCEPI", "PAYEMS", "UNRATE", "U6RATE", "ICSA", "CCSA", "JTSJOL", "CIVPART", "UMCSENT", "RSAFS", "PSAVERT", "WHLSLRSMSA", "WHLSLRIRSA", "TSIFRGHT", "CPIAUCSL", "CPIAUCNS", "CPILFESL", "CPILFENS", "PCEPILFE", "PPIACO", "PPICOR", "UNRATE", "DGS2", "DGS10", "T5YIE", "T10YIE", "EXPINF1YR", "DGORDER", "HOUST", "EXHOSLUSM495S", "NAPM"];
  const retryIds = priorityIds.filter(id => !data[id] && !fredErrors.some(message => message.startsWith(id + ": HTTP 429"))).slice(0, 10);
  if (retryIds.length) {
    await new Promise(resolve => setTimeout(resolve, 250));
    const retryResults = await mapWithConcurrency(retryIds, id => {
      if (id === "DFEDTARL" || id === "DFEDTARU") {
        return fetchFredSeries(id, key, { limit: 60, historyLimit: 60, frequency: "m", aggregationMethod: "eop" });
      }
      const historyLimit = ["ICSA", "CCSA", "DGS2", "DGS10", "T5YIE", "T10YIE"].includes(id) ? 260 : 180;
      return fetchFredSeries(id, key, { limit: historyLimit, historyLimit });
    }, 8);
    retryResults.forEach((result, index) => {
      if (result.status === "fulfilled" && result.value) data[retryIds[index]] = result.value;
      else if (result.status === "rejected") fredErrors.push(retryIds[index] + " retry: " + String(result.reason?.message || result.reason));
    });
  }

  // Keep the current in-progress month visible: month-end aggregation omits
  // it until the month closes, so also fetch the latest daily target bounds.
  const dailyTargetBounds = await Promise.allSettled([
    fetchFredSeries("DFEDTARL", key, { limit: 2, historyLimit: 2 }),
    fetchFredSeries("DFEDTARU", key, { limit: 2, historyLimit: 2 })
  ]);
  if (dailyTargetBounds[0].status === "fulfilled" && dailyTargetBounds[0].value) {
    data.DFEDTARL_DAILY = dailyTargetBounds[0].value;
  } else if (dailyTargetBounds[0].status === "rejected") fredErrors.push("DFEDTARL daily: " + String(dailyTargetBounds[0].reason?.message || dailyTargetBounds[0].reason));
  if (dailyTargetBounds[1].status === "fulfilled" && dailyTargetBounds[1].value) {
    data.DFEDTARU_DAILY = dailyTargetBounds[1].value;
  } else if (dailyTargetBounds[1].status === "rejected") fredErrors.push("DFEDTARU daily: " + String(dailyTargetBounds[1].reason?.message || dailyTargetBounds[1].reason));

  // Public CSV fallback fills missing high-value macro series if the keyed API is partially unavailable.
  const publicSpecs = [
    ["DFEDTARL", 48, true], ["DFEDTARU", 48, true],
    ["CPIAUCSL", 180, false], ["CPIAUCNS", 180, false], ["CPILFESL", 180, false], ["CPILFENS", 180, false],
    ["PCEPI", 180, false], ["PCEPILFE", 180, false], ["PPIACO", 180, false], ["PPICOR", 180, false],
    ["T5YIE", 260, false], ["T10YIE", 260, false], ["EXPINF1YR", 180, false], ["DGORDER", 180, false], ["HOUST", 180, false], ["EXHOSLUSM495S", 180, false], ["NAPM", 180, false],
    ["UNRATE", 180, false], ["U6RATE", 180, false], ["PAYEMS", 180, false],
    ["ICSA", 260, false], ["CCSA", 260, false], ["JTSJOL", 180, false],
    ["CES0500000003", 180, false], ["CIVPART", 180, false],
    ["UMCSENT", 180, false], ["RSAFS", 180, false], ["PSAVERT", 180, false],
    ["WHLSLRSMSA", 180, false], ["WHLSLRIRSA", 180, false], ["TSIFRGHT", 180, false],
    ["DGS2", 260, false], ["DGS10", 260, false], ["DFII10", 260, false], ["GDP", 80, false], ["INDPRO", 180, false]
  ].filter(([id]) => !data[id]);
  if (publicSpecs.length) {
    const fallbackRows = await mapWithConcurrency(publicSpecs, ([id, historyLimit, monthEnd]) =>
      fetchPublicFredSeries(id, { historyLimit, monthEnd }), 10);
    fallbackRows.forEach((result, i) => {
      if (result.status === "fulfilled" && result.value) data[publicSpecs[i][0]] = result.value;
    });
  }

  if (Object.keys(data).length) {
    setCache("fred", data);
  }

  return {
    data: Object.keys(data).length ? data : (CACHE.fred.value || {}),
    stale: !Object.keys(data).length && Boolean(CACHE.fred.value),
    error: fredErrors.length ? [...new Set(fredErrors)].slice(0, 8).join(" | ") : null
  };
}

// ======================================================
// NEWS RSS
// ======================================================

function decodeXml(value = "") {
  return String(value)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function parseRss(xml, source = "Google News") {
  if (typeof xml !== "string") return [];

  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .slice(0, 25)
    .map(match => {
      const block = match[1];

      const field = name =>
        decodeXml(
          block.match(
            new RegExp(
              `<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`,
              "i"
            )
          )?.[1] || ""
        ).trim();

      const title = field("title");
      const link = field("link");
      const pubDate = isoOrNull(field("pubDate"));
      const publisher = field("source") || source;

      return title && link
        ? {
            title,
            link,
            pubDate,
            source: publisher,
            description: field("description")
          }
        : null;
    })
    .filter(Boolean);
}

async function getFmpNews() {
  if (cacheFresh("news")) {
    return {
      data: CACHE.news.value.items || [],
      stale: false,
      provider: CACHE.news.value.provider || "News cache",
      error: null
    };
  }

  const key = process.env.FMP_API_KEY || "";
  let fmpError = null;

  if (key) {
    try {
      const url =
        `https://financialmodelingprep.com/stable/news/forex-latest` +
        `?page=0&limit=40&apikey=${encodeURIComponent(key)}`;

      const rows = await fetchJson(url, 9000);

      if (!Array.isArray(rows)) {
        throw new Error("FMP news response is not an array");
      }

      const items = rows
        .map(item => ({
          title: String(item.title || ""),
          link: item.url || item.link || "",
          pubDate:
            isoOrNull(item.publishedDate || item.date) ||
            new Date().toISOString(),
          source: item.publisher || item.site || "FMP",
          description: item.text || item.description || "",
          symbol: item.symbol || null,
          provider: "FMP"
        }))
        .filter(x => x.title && x.link)
        .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

      if (items.length) {
        setCache("news", {
          items,
          provider: "FMP Forex News"
        });

        return {
          data: items,
          stale: false,
          provider: "FMP Forex News",
          error: null
        };
      }

      fmpError = "FMP returned no news items";
    } catch (error) {
      fmpError = String(error?.message || error);
    }
  } else {
    fmpError = "FMP_API_KEY not configured";
  }

  try {
    const queries = [
      "gold OR XAUUSD OR bullion OR precious metals",
      "Federal Reserve OR FOMC OR Jerome Powell OR US interest rates",
      "US CPI OR PCE OR PPI OR NFP OR payrolls OR unemployment",
      "US dollar OR DXY OR Treasury yields OR geopolitical risk"
    ];
    const feeds = await Promise.allSettled(queries.map(async query => {
      const rssUrl = "https://news.google.com/rss/search?q=" +
        encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
      const response = await fetch(rssUrl, {
        cache: "no-store",
        headers: { "Accept": "application/rss+xml, application/xml, text/xml, */*" }
      });
      if (!response.ok) throw new Error(`Google News RSS HTTP ${response.status}`);
      return parseRss(await response.text(), "Google News RSS");
    }));
    const byLink = new Map();
    for (const feed of feeds) {
      if (feed.status !== "fulfilled") continue;
      for (const item of feed.value) {
        const key = item.link || item.title;
        if (!byLink.has(key)) byLink.set(key, { ...item, provider: "Google News RSS", receivedAt: new Date().toISOString() });
      }
    }
    const items = [...byLink.values()]
      .sort((a, b) => (Date.parse(b.pubDate || "") || 0) - (Date.parse(a.pubDate || "") || 0))
      .slice(0, 40);
    if (!items.length) {
      const errors = feeds.filter(x => x.status === "rejected").map(x => x.reason?.message || String(x.reason));
      throw new Error(errors.join("; ") || "Google News RSS returned no articles");
    }

    if (items.length) {
      setCache("news", {
        items,
        provider: "Google News RSS fallback"
      });

      return {
        data: items,
        stale: false,
        provider: "Google News RSS fallback",
        error: fmpError
      };
    }
  } catch (error) {
    fmpError = `${fmpError}; RSS: ${error.message}`;
  }

  const old = CACHE.news.value?.items || [];

  return {
    data: old,
    stale: old.length > 0,
    provider: old.length
      ? `${CACHE.news.value.provider || "Cached news"} (cached)`
      : "Unavailable",
    error: fmpError
  };
}

// ======================================================
// CFTC COMMITMENT OF TRADERS — GOLD (COMEX)
// Weekly positions as of Tuesday; normally published Friday.
// ======================================================
async function getGoldCot() {
  if (cacheFresh("cot")) return { ...CACHE.cot.value, stale: false };
  const url = new URL("https://publicreporting.cftc.gov/resource/6dca-aqww.json");
  url.searchParams.set("$select", "report_date_as_yyyy_mm_dd,market_and_exchange_names,open_interest_all,noncomm_positions_long_all,noncomm_positions_short_all,comm_positions_long_all,comm_positions_short_all");
  url.searchParams.set("$where", "cftc_contract_market_code='088691'");
  url.searchParams.set("$order", "report_date_as_yyyy_mm_dd DESC");
  url.searchParams.set("$limit", "3");
  try {
    const rows = await fetchJson(url.toString(), 10000);
    if (!Array.isArray(rows) || !rows.length) throw new Error("CFTC returned no Gold COT rows");
    const parsed = rows.map(row => {
      const long = safeNumber(row.noncomm_positions_long_all);
      const short = safeNumber(row.noncomm_positions_short_all);
      const oi = safeNumber(row.open_interest_all);
      if ([long, short, oi].some(v => v === null || v < 0)) return null;
      const commLong = safeNumber(row.comm_positions_long_all);
      const commShort = safeNumber(row.comm_positions_short_all);
      return {
        reportDate: String(row.report_date_as_yyyy_mm_dd || "").slice(0, 10),
        market: row.market_and_exchange_names || "GOLD - COMEX",
        openInterest: oi, nonCommercialNet: long - short, nonCommercialLong: long, nonCommercialShort: short,
        commercialNet: commLong !== null && commShort !== null ? commLong - commShort : null,
        netPctOpenInterest: oi > 0 ? Number(((long - short) / oi * 100).toFixed(2)) : null
      };
    }).filter(Boolean);
    if (!parsed.length) throw new Error("CFTC Gold COT fields were incomplete");
    const latest = parsed[0], previous = parsed[1] || null;
    const result = {
      available: true, ...latest, previousReportDate: previous?.reportDate || null,
      previousNonCommercialNet: previous?.nonCommercialNet ?? null,
      weeklyNetChange: previous ? latest.nonCommercialNet - previous.nonCommercialNet : null,
      source: "CFTC Legacy Futures Only",
      sourceUrl: "https://publicreporting.cftc.gov/resource/6dca-aqww.json",
      fetchedAt: new Date().toISOString(),
      publicationNote: "Data posisi per Selasa; laporan umumnya dipublikasikan Jumat."
    };
    setCache("cot", result);
    return { ...result, stale: false };
  } catch (error) {
    const old = CACHE.cot.value;
    if (old) return { ...old, stale: true, error: String(error?.message || error) };
    return { available: false, stale: false, error: String(error?.message || error), source: "CFTC Legacy Futures Only", sourceUrl: "https://publicreporting.cftc.gov/resource/6dca-aqww.json", fetchedAt: new Date().toISOString() };
  }
}
// ======================================================
// MAIN SNAPSHOT
// ======================================================

// Share one in-flight snapshot between /api/data and /api/live. Without this,
 // simultaneous browser requests can multiply provider calls and leave the UI
 // waiting while FRED/calendar feeds compete with each other.
let snapshotInFlight = null;

export async function getSnapshot(force = false) {
  if (!force && cacheFresh("snapshot")) return CACHE.snapshot.value;
  if (snapshotInFlight) return snapshotInFlight;

  snapshotInFlight = (async () => {
    const settled = await Promise.allSettled([
      getCalendar(),
      getFred(),
      getFmpNews(),
      getGoldCot()
    ]);

    const calendar = settled[0].status === "fulfilled"
      ? settled[0].value
      : { data: CACHE.calendar.value || [], stale: Boolean(CACHE.calendar.value), error: String(settled[0].reason?.message || settled[0].reason) };
    const fred = settled[1].status === "fulfilled"
      ? settled[1].value
      : { data: CACHE.fred.value || {}, stale: Boolean(CACHE.fred.value), error: String(settled[1].reason?.message || settled[1].reason) };
    const news = settled[2].status === "fulfilled"
      ? settled[2].value
      : { data: CACHE.news.value?.items || [], stale: Boolean(CACHE.news.value), provider: CACHE.news.value?.provider || "News cache", error: String(settled[2].reason?.message || settled[2].reason) };
    const cot = settled[3].status === "fulfilled"
      ? settled[3].value
      : { available: false, stale: true, error: String(settled[3].reason?.message || settled[3].reason), source: "CFTC" };

    let quotes;
    try {
      quotes = await getQuotes(fred.data || {});
    } catch (error) {
      quotes = {
        data: CACHE.quotes.value || {},
        stale: Boolean(CACHE.quotes.value),
        error: String(error?.message || error)
      };
    }

    let vixFallbackError = null;
    if (!quotes.data.vix || typeof quotes.data.vix.price !== "number") {
      try { quotes.data.vix = await getPublicFredVix(); }
      catch (error) { vixFallbackError = String(error?.message || error); }
    }

    const snapshot = {
      ok: true,
      timestamp: Date.now(),
      apiStatus: {
        calendarProvider: "BiQuote + Forex Factory (free)",
        calendarAvailable: Array.isArray(calendar.data) && calendar.data.length > 0,
        calendarStale: Boolean(calendar.stale),
        calendarCount: Array.isArray(calendar.data) ? calendar.data.length : 0,
        calendarError: calendar.error || null,
        calendarUpdatedAt: calendar.stale ? null : new Date().toISOString(),
        calendarReceivedAt: calendar.stale ? null : new Date().toISOString(),
        calendarProviders: calendar.providers || null,
        forexFactoryFetchedAt: calendar.forexFactoryFetchedAt || null,
        fmpConfigured: Boolean(process.env.FMP_API_KEY),
        fmpNewsProvider: news.provider || "Fallback",
        newsUpdatedAt: CACHE.news.ts ? new Date(CACHE.news.ts).toISOString() : null,
        newsStale: Boolean(news.stale),
        newsError: news.error || null,
        fredConfigured: Object.keys(fred.data || {}).length > 0,
        fredApiKeyConfigured: Boolean(process.env.FRED_API_KEY),
        fredProvider: process.env.FRED_API_KEY ? "FRED API" : "Public FRED CSV",
        vixAvailable: Boolean(quotes.data.vix && Number.isFinite(quotes.data.vix.price)),
        vixSource: quotes.data.vix?.source || null,
        vixObservationDate: quotes.data.vix?.observationDate || null,
        vixStale: Boolean(quotes.data.vix?.stale),
        vixFallbackError,
        marketFeed: Object.keys(quotes.data || {}).length > 0,
        quoteStale: Boolean(quotes.stale),
        quoteError: quotes.error || null,
        fredStale: Boolean(fred.stale),
        fredError: fred.error || null,
        fredSeriesCount: Object.keys(fred.data || {}).length,
        cotAvailable: cot.available !== false,
        cotStale: Boolean(cot.stale),
        cotReportDate: cot.reportDate || null,
        cotUpdatedAt: cot.fetchedAt || null,
        providerErrors: settled.map((item, index) => item.status === "rejected"
          ? ["calendar", "fred", "news", "cot"][index] + ": " + String(item.reason?.message || item.reason)
          : null).filter(Boolean)
      },
      quotes: quotes.data || {},
      fred: fred.data || {},
      cot,
      calendar: Array.isArray(calendar.data) ? calendar.data : [],
      news: Array.isArray(news.data) ? news.data : []
    };

    setCache("snapshot", snapshot);
    return snapshot;
  })();

  try {
    return await snapshotInFlight;
  } finally {
    snapshotInFlight = null;
  }
}

export async function getLiveSnapshot(force = false) {
  const snapshot = await getSnapshot(force);

  return {
    ok: snapshot.ok,
    timestamp: snapshot.timestamp,
    apiStatus: snapshot.apiStatus,
    quotes: snapshot.quotes,
    cot: snapshot.cot,
    calendarLive: snapshot.calendar
  };
}

export function extractActual(value) {
  return safeNumber(value);
}

// ======================================================
// DAFFAFX AI ENGINE — provider adapter
// ======================================================

async function callGeminiLegacy(systemInstruction, userText, maxTokens = 900) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!key) {
    const error = new Error("Gemini provider is not configured");
    error.status = 500;
    throw error;
  }

  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite";
  const models = [...new Set([primaryModel, fallbackModel].map(x => String(x).trim()).filter(Boolean))];
  let lastError = null;

  for (let index = 0; index < models.length; index++) {
    const model = models[index];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    try {
      const data = await fetchJson(url, 25000, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(systemInstruction || "") }] },
          contents: [{ role: "user", parts: [{ text: String(userText || "") }] }],
          generationConfig: { maxOutputTokens: maxTokens }
        })
      });
      const candidate = data?.candidates?.[0];
      const reply = (candidate?.content?.parts || []).map(part => part.text || "").join("\n").trim();
      if (!reply) {
        const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || "Unknown";
        throw new Error(`Gemini returned empty response. Reason: ${reason}`);
      }
      return reply;
    } catch (error) {
      lastError = error;
      const retryable = [400, 404, 429, 500, 502, 503, 504].includes(error.status);
      if (!(retryable && index < models.length - 1)) throw error;
    }
  }
  throw lastError || new Error("Gemini models failed");
}

async function callGroq(systemInstruction, userText, maxTokens = 900) {
  const key = process.env.GROQ_API_KEY || "";
  if (!key) {
    const error = new Error("GROQ_API_KEY belum diatur di Vercel Environment Variables.");
    error.status = 500;
    throw error;
  }
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  // Groq free/on-demand TPM can be much lower than the model context window.
  // Bound every endpoint centrally so oversized chat context cannot break all AI routes.
  const systemContent = String(systemInstruction || "").slice(0, 5000);
  const userContent = String(userText || "").slice(0, 12000);
  const outputBudget = Math.max(256, Math.min(Number(maxTokens) || 900, 2200));
  console.log("[DaffaFx AI] Groq request chars:", {
    system: systemContent.length,
    user: userContent.length,
    outputBudget
  });
  const data = await fetchJson("https://api.groq.com/openai/v1/chat/completions", 45000, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: userContent }
      ],
      max_completion_tokens: outputBudget
    })
  });
  const reply = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!reply) {
    const error = new Error("Groq mengembalikan jawaban kosong.");
    error.status = 502;
    throw error;
  }
  return reply;
}

// Calendar News memakai Gemini secara terpisah; tidak mengikuti AI_PROVIDER Groq.
export async function callCalendarGemini(systemInstruction, userText, maxTokens = 1200) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  if (!key) {
    const error = new Error("GEMINI_API_KEY belum diatur di Vercel Environment Variables.");
    error.status = 500;
    throw error;
  }
  const model = process.env.CALENDAR_GEMINI_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const data = await fetchJson(url, 30000, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: String(systemInstruction || "") }] },
      contents: [{ role: "user", parts: [{ text: String(userText || "") }] }],
      generationConfig: { maxOutputTokens: Math.min(1600, Math.max(500, Number(maxTokens) || 1200)), responseMimeType: "application/json" }
    })
  });
  const candidate = data?.candidates?.[0];
  const reply = (candidate?.content?.parts || []).map(part => part.text || "").join("\\n").trim();
  if (!reply) {
    const error = new Error(`Gemini Calendar mengembalikan jawaban kosong: ${candidate?.finishReason || data?.promptFeedback?.blockReason || "Unknown"}`);
    error.status = 502;
    throw error;
  }
  console.log("[DaffaFx Calendar AI] Provider: Gemini", { model });
  return reply;
}

// Nama fungsi lama dipertahankan agar seluruh endpoint AI tetap kompatibel.
export async function callGemini(systemInstruction, userText, maxTokens = 900) {
  const provider = String(process.env.AI_PROVIDER || "groq").trim().toLowerCase();
  if (provider === "groq") {
    console.log("[DaffaFx AI] Provider: Groq");
    return callGroq(systemInstruction, userText, maxTokens);
  }
  if (provider === "gemini" || provider === "google") {
    console.log("[DaffaFx AI] Provider: Gemini (legacy)");
    return callGeminiLegacy(systemInstruction, userText, maxTokens);
  }
  const error = new Error(`AI_PROVIDER tidak dikenal: ${provider}`);
  error.status = 500;
  throw error;
}
