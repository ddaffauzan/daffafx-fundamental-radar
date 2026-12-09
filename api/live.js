async function fetchJsonFast(url, headers = {}, timeoutMs = 3000) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
    headers
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchSpotGoldLive() {
  try {
    const json = await fetchJsonFast(
      `https://data-asg.goldprice.org/dbXRates/USD?_=${Date.now()}`,
      { "User-Agent": "Mozilla/5.0" },
      2800
    );
    const item = Array.isArray(json?.items) ? json.items[0] : null;
    if (!item || typeof item.xauPrice !== "number") return null;
    return {
      price: Number(item.xauPrice),
      chgPct: Number(item.pcXau || 0),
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
    const json = await fetchJsonFast(url, { "User-Agent": "Mozilla/5.0" }, 3000);
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number") return null;

    const price = Number(meta.regularMarketPrice);
    const prevClose = Number(meta.chartPreviousClose || meta.previousClose || price);
    const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
    const updatedAt = meta.regularMarketTime
      ? new Date(meta.regularMarketTime * 1000).toISOString()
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

async function fetchLiveUsdCalendarBrief() {
  try {
    const data = await fetchJsonFast(
      `https://nfs.faireconomy.media/ff_calendar_thisweek.json?_=${Date.now()}`,
      {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
      },
      3200
    );
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => String(item.country || "").toUpperCase() === "USD")
      .map((item) => ({
        title: String(item.title || "-").trim(),
        date: String(item.date || "").trim(),
        impact: String(item.impact || "Low").trim(),
        previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
        forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
        actual: item.actual !== undefined && item.actual !== null && String(item.actual).trim() !== ""
          ? String(item.actual).trim()
          : null,
        source: "FF_LIVE_STREAM"
      }));
  } catch (e) {
    return [];
  }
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
