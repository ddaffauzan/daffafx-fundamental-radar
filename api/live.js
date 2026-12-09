const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*"
};

let liveFmpCache = { data: [], fetchedAt: 0 };

function normalizeActual(val, unit = "") {
  if (val === undefined || val === null) return null;
  const str = String(val).trim();
  if (!str || str === "-" || str.toUpperCase() === "NULL" || str.toUpperCase() === "WAIT") {
    return null;
  }
  if (unit === "%" && !str.endsWith("%")) return `${str}%`;
  return str;
}

function normalizeField(val, fallback = "-", unit = "") {
  if (val === undefined || val === null) return fallback;
  const str = String(val).trim();
  if (!str || str.toUpperCase() === "NULL") return fallback;
  if (unit === "%" && !str.endsWith("%")) return `${str}%`;
  return str;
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

function getWibStartOfTodayMs() {
  const now = new Date();
  const wibDateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return new Date(`${wibDateStr}T00:00:00+07:00`).getTime();
}

async function fetchFmpLiveCalendar(fmpKey) {
  if (!fmpKey) return [];
  const nowMs = Date.now();

  // Cek apakah ada rilis penting dalam 15 menit terakhir/mendatang
  const hasNearRelease = liveFmpCache.data.some((ev) => {
    const t = new Date(ev.date).getTime();
    return !Number.isNaN(t) && Math.abs(t - nowMs) <= 15 * 60 * 1000 && ev.actual === null;
  });

  // Saat jam rilis & actual belum keluar -> cache 45 detik. Saat normal -> cache 4 menit (hemat kuota 250/hari)
  const cacheTtl = hasNearRelease ? 45000 : 240000;
  if (liveFmpCache.data.length > 0 && nowMs - liveFmpCache.fetchedAt < cacheTtl) {
    return liveFmpCache.data;
  }

  try {
    const fromDate = new Date(nowMs - 3 * 86400000).toISOString().slice(0, 10);
    const toDate = new Date(nowMs + 10 * 86400000).toISOString().slice(0, 10);
    const url = `https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${encodeURIComponent(fmpKey)}`;
    const raw = await fetchJsonFast(url, {}, 6000);

    if (!Array.isArray(raw)) return liveFmpCache.data;

    const mapped = raw
      .filter((item) => String(item?.country || "").trim().toUpperCase() === "US")
      .map((item) => {
        const rawDate = String(item.date || "").trim();
        const isoDate = rawDate.includes("T")
          ? rawDate
          : new Date(rawDate.replace(" ", "T") + "Z").toISOString();
        const unit = item.unit || "";

        return {
          title: normalizeField(item.event, "-"),
          date: isoDate,
          impact: normalizeField(item.impact, "Medium"),
          previous: normalizeField(item.previous, "-", unit),
          forecast: normalizeField(item.estimate, "-", unit),
          actual: normalizeActual(item.actual, unit),
          source: "FMP_LIVE"
        };
      })
      .filter((ev) => ev.date !== "" && ev.title !== "-");

    if (mapped.length > 0) {
      liveFmpCache = { data: mapped, fetchedAt: nowMs };
    }
    return mapped;
  } catch (e) {
    return liveFmpCache.data;
  }
}

async function parseFallbackFeed(url, sourceTag) {
  try {
    const data = await fetchJsonFast(`${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`, {}, 4500);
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

async function fetchLiveUsdCalendarBrief(fmpKey) {
  let rawEvents = await fetchFmpLiveCalendar(fmpKey);

  if (!rawEvents || rawEvents.length === 0) {
    const [thisWeek, nextWeek] = await Promise.all([
      parseFallbackFeed("https://nfs.faireconomy.media/ff_calendar_thisweek.json", "FF_LIVE_THIS_WEEK"),
      parseFallbackFeed("https://nfs.faireconomy.media/ff_calendar_nextweek.json", "FF_LIVE_NEXT_WEEK")
    ]);
    rawEvents = [...thisWeek, ...nextWeek];
  }

  const dedup = new Map();
  for (const ev of rawEvents) {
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

  const merged = Array.from(dedup.values());
  const startOfTodayWibMs = getWibStartOfTodayMs();

  const todayAndUpcoming = merged
    .filter((ev) => new Date(ev.date).getTime() >= startOfTodayWibMs)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const pastEvents = merged
    .filter((ev) => new Date(ev.date).getTime() < startOfTodayWibMs)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return [...todayAndUpcoming, ...pastEvents];
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const fmpKey = process.env.FMP_API_KEY || "";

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
    fetchLiveUsdCalendarBrief(fmpKey)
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
