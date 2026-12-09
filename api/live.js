const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*"
};

function normalizeActual(val) {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (!str || str === "-" || str.toUpperCase() === "NULL" || str.toUpperCase() === "WAIT") {
    return null;
  }
  return str;
}

function normalizeField(val, fallback = "-") {
  if (val === undefined || val === null) return fallback;
  const str = String(val).trim();
  return str ? str : fallback;
}

async function fetchJsonFast(url, headers = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { ...DEFAULT_HEADERS, ...headers }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSpotGoldLive() {
  try {
    const json = await fetchJsonFast(
      `https://data-asg.goldprice.org/dbXRates/USD?_=${Date.now()}`,
      {},
      5500
    );
    const item = Array.isArray(json?.items) ? json.items[0] : null;
    const price = Number(item?.xauPrice);
    if (!Number.isFinite(price) || price <= 0) return null;

    const chgPct = Number(item?.pcXau);
    return {
      price,
      chgPct: Number.isFinite(chgPct) ? chgPct : 0,
      updatedAt: new Date().toISOString(),
      source: "GOLDPRICE_SPOT_LIVE"
    };
  } catch (e) {
    return null;
  }
}

async function fetchYahooLiveQuote(symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d&_=${Date.now()}`;
    const json = await fetchJsonFast(url, {}, 6000);
    const meta = json?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    if (!Number.isFinite(price) || price <= 0) return null;

    const rawPrev = Number(meta?.chartPreviousClose ?? meta?.previousClose ?? price);
    const prevClose = Number.isFinite(rawPrev) && rawPrev > 0 ? rawPrev : price;
    const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
    const updatedAt = meta?.regularMarketTime
      ? new Date(Number(meta.regularMarketTime) * 1000).toISOString()
      : new Date().toISOString();

    return {
      price,
      prevClose,
      chgPct,
      updatedAt,
      source: "YAHOO_LIVE"
    };
  } catch (e) {
    return null;
  }
}

async function parseCalendarFeed(url, sourceTag) {
  try {
    const data = await fetchJsonFast(
      `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`,
      {},
      6500
    );
    if (!Array.isArray(data)) return [];

    return data
      .filter((item) => String(item?.country || "").trim().toUpperCase() === "USD")
      .map((item) => ({
        title: normalizeField(item.title, "-"),
        date: normalizeField(item.date, ""),
        impact: normalizeField(item.impact, "Low"),
        previous: normalizeField(item.previous, "-"),
        forecast: normalizeField(item.forecast, "-"),
        actual: normalizeActual(item.actual),
        source: sourceTag
      }))
      .filter((item) => item.date !== "");
  } catch (e) {
    return [];
  }
}

async function fetchLiveUsdCalendarBrief() {
  const [thisWeek, nextWeek] = await Promise.all([
    parseCalendarFeed("https://nfs.faireconomy.media/ff_calendar_thisweek.json", "FF_LIVE_THIS_WEEK"),
    parseCalendarFeed("https://nfs.faireconomy.media/ff_calendar_nextweek.json", "FF_LIVE_NEXT_WEEK")
  ]);

  const dedup = new Map();
  for (const ev of [...thisWeek, ...nextWeek]) {
    const key = `${ev.date}_${ev.title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    const prev = dedup.get(key);
    if (!prev) {
      dedup.set(key, ev);
    } else {
      dedup.set(key, {
        ...prev,
        impact: ev.impact !== "Low" ? ev.impact : prev.impact,
        previous: ev.previous !== "-" ? ev.previous : prev.previous,
        forecast: ev.forecast !== "-" ? ev.forecast : prev.forecast,
        actual: ev.actual !== null ? ev.actual : prev.actual,
        source: ev.actual !== null ? ev.source : prev.source
      });
    }
  }

  return Array.from(dedup.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const [
    spotGold,
    xauFut,
    dxy,
    wti,
    us02y,
    us10y,
    us30y,
    usdjpy,
    sp500,
    nasdaq,
    calendarLive
  ] = await Promise.all([
    fetchSpotGoldLive(),
    fetchYahooLiveQuote("GC=F"),
    fetchYahooLiveQuote("DX-Y.NYB"),
    fetchYahooLiveQuote("CL=F"),
    fetchYahooLiveQuote("^IRX"),
    fetchYahooLiveQuote("^TNX"),
    fetchYahooLiveQuote("^TYX"),
    fetchYahooLiveQuote("USDJPY=X"),
    fetchYahooLiveQuote("^GSPC"),
    fetchYahooLiveQuote("^IXIC"),
    fetchLiveUsdCalendarBrief()
  ]);

  const xau = spotGold || xauFut || null;

  return res.status(200).json({
    ok: true,
    timestamp: new Date().toISOString(),
    quotes: {
      xau,
      dxy,
      wti,
      us02y,
      us10y,
      us30y,
      usdjpy,
      sp500,
      nasdaq
    },
    calendarLive
  });
};
