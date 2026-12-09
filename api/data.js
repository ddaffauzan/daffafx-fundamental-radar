const FALLBACK_FRED_SERIES = {
  CPIAUCSL: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  CPILFESL: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  PCEPI: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  PCEPILFE: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  PPIACO: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  UNRATE: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  PAYEMS: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  ICSA: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  CCSA: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  GDP: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  DFII10: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  FEDFUNDS: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] },
  WALCL: { actual: "-", previous: "-", date: "-", status: "WAIT_API", history: [] }
};

let fmpCache = { data: [], fetchedAt: 0 };

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 5500) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
    headers
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=5d&_=${Date.now()}`;
  const json = await fetchJsonWithTimeout(url, { "User-Agent": "Mozilla/5.0" }, 4500);
  const result = json?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number") return null;

  const closes = result?.indicators?.quote?.[0]?.close || [];
  const timestamps = result?.timestamp || [];
  const spark = [];
  for (let i = Math.max(0, closes.length - 16); i < closes.length; i++) {
    if (typeof closes[i] === "number") {
      spark.push({ date: timestamps[i] || i, value: closes[i] });
    }
  }

  const price = meta.regularMarketPrice;
  const prevClose = meta.chartPreviousClose || meta.previousClose || price;
  const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
  const updatedAt = meta.regularMarketTime
    ? new Date(meta.regularMarketTime * 1000).toISOString()
    : new Date().toISOString();

  return { price, prevClose, chgPct, updatedAt, spark, status: "LIVE_FEED" };
}

async function fetchFredSeries(seriesId, apiKey) {
  const fallback = FALLBACK_FRED_SERIES[seriesId] || null;
  if (!apiKey) return fallback;
  try {
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=12&_=${Date.now()}`;
    const json = await fetchJsonWithTimeout(url, {}, 5000);
    const obs = (json?.observations || []).filter((o) => o.value && o.value !== ".");
    if (obs.length === 0) return fallback;
    return {
      actual: obs[0].value,
      previous: obs[1] ? obs[1].value : "-",
      date: obs[0].date,
      history: obs.slice(0, 8).reverse().map((o) => ({ date: o.date, value: Number(o.value) })),
      status: "FRED_LIVE_API"
    };
  } catch (e) {
    return fallback;
  }
}

function getWibStartOfTodayMs() {
  const now = new Date();
  const wibDateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return new Date(`${wibDateStr}T00:00:00+07:00`).getTime();
}

function formatFmpValue(val, unit) {
  if (val === null || val === undefined || val === "") return "-";
  const numStr = String(val).trim();
  if (!numStr || numStr === "null") return "-";
  if (unit && !numStr.endsWith(unit) && unit === "%") return `${numStr}%`;
  return numStr;
}

async function fetchFmpCalendar(fmpKey) {
  if (!fmpKey) return [];
  const nowMs = Date.now();
  // Cache 3 menit (180.000 ms) agar hemat kuota 250/hari FMP
  if (fmpCache.data.length > 0 && nowMs - fmpCache.fetchedAt < 180000) {
    return fmpCache.data;
  }

  try {
    const fromDate = new Date(nowMs - 3 * 86400000).toISOString().slice(0, 10);
    const toDate = new Date(nowMs + 10 * 86400000).toISOString().slice(0, 10);
    const url = `https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${encodeURIComponent(fmpKey)}`;
    const raw = await fetchJsonWithTimeout(url, { "User-Agent": "Mozilla/5.0" }, 6000);

    if (!Array.isArray(raw)) return fmpCache.data;

    const mapped = raw
      .filter((item) => String(item?.country || "").toUpperCase() === "US")
      .map((item) => {
        const rawDate = String(item.date || "").trim();
        const isoDate = rawDate.includes("T")
          ? rawDate
          : new Date(rawDate.replace(" ", "T") + "Z").toISOString();

        const unit = item.unit || "";
        const actRaw = item.actual !== null && item.actual !== undefined ? String(item.actual).trim() : "";
        const actualFormatted = actRaw && actRaw !== "null" ? formatFmpValue(actRaw, unit) : null;

        return {
          title: String(item.event || "-").trim(),
          date: isoDate,
          impact: String(item.impact || "Medium").trim(),
          previous: formatFmpValue(item.previous, unit),
          forecast: formatFmpValue(item.estimate, unit),
          actual: actualFormatted,
          source: "FMP Official"
        };
      })
      .filter((ev) => ev.date && ev.title !== "-");

    if (mapped.length > 0) {
      fmpCache = { data: mapped, fetchedAt: nowMs };
    }
    return mapped;
  } catch (e) {
    return fmpCache.data;
  }
}

async function fetchFallbackCalFeed(url, label) {
  try {
    const bustUrl = `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`;
    const data = await fetchJsonWithTimeout(
      bustUrl,
      { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      4500
    );
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => String(item.country || "").toUpperCase() === "USD")
      .map((item) => {
        const rawActual = item.actual !== undefined && item.actual !== null ? String(item.actual).trim() : "";
        return {
          title: String(item.title || "-").trim(),
          date: String(item.date || "").trim(),
          impact: String(item.impact || "Low").trim(),
          previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
          forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
          actual: rawActual !== "" && rawActual !== "-" ? rawActual : null,
          source: label
        };
      });
  } catch (e) {
    return [];
  }
}

async function fetchUsCalendar(fmpKey) {
  let rawEvents = await fetchFmpCalendar(fmpKey);

  // Jika FMP kosong/limit, otomatis fallback ke ForexFactory
  if (!rawEvents || rawEvents.length === 0) {
    const [thisWeek, nextWeek] = await Promise.all([
      fetchFallbackCalFeed("https://nfs.faireconomy.media/ff_calendar_thisweek.json", "ForexFactory Live"),
      fetchFallbackCalFeed("https://nfs.faireconomy.media/ff_calendar_nextweek.json", "ForexFactory Next")
    ]);
    rawEvents = [...thisWeek, ...nextWeek];
  }

  const map = new Map();
  for (const item of rawEvents) {
    const key = `${item.date}_${item.title.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        previous: item.previous !== "-" ? item.previous : existing.previous,
        forecast: item.forecast !== "-" ? item.forecast : existing.forecast,
        actual: item.actual !== null ? item.actual : existing.actual
      });
    } else {
      map.set(key, item);
    }
  }

  const merged = Array.from(map.values());
  const startOfTodayWibMs = getWibStartOfTodayMs();

  const todayAndUpcoming = merged
    .filter((ev) => new Date(ev.date).getTime() >= startOfTodayWibMs)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const pastEvents = merged
    .filter((ev) => new Date(ev.date).getTime() < startOfTodayWibMs)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return [...todayAndUpcoming, ...pastEvents];
}

function cleanHtml(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchUsNews() {
  const q = encodeURIComponent("Federal Reserve FOMC CPI PPI Nonfarm Payrolls US economy gold");
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en&_=${Date.now()}`;
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(4500),
    headers: { "User-Agent": "Mozilla/5.0" }
  });
  const xml = await res.text();
  const items = [];
  const regex = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = regex.exec(xml)) !== null && items.length < 12) {
    const block = match[1];
    const title = cleanHtml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
    const pubDate = cleanHtml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "");
    const source = cleanHtml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "News Feed");
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/) || block.match(/<link\s+href="([^"]+)"/i) || [];
    const link = cleanHtml(linkMatch[1] || "");
    if (title && /^https?:\/\//i.test(link)) {
      items.push({ title, pubDate, source, link });
    }
  }
  return items;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.setHeader("Pragma", "no-cache");

  const fredKey = process.env.FRED_API_KEY || "";
  const fmpKey = process.env.FMP_API_KEY || "";

  const [
    xau, dxy, us02y, us10y, us30y, silver, wti, sp500, nasdaq, usdjpy,
    news, calendar,
    fredCpi, fredCoreCpi, fredPce, fredCorePce, fredPpi, fredUnrate, fredNfp, fredIcsa, fredCcsa, fredGdp, fredReal10y, fredFunds, fredWalcl
  ] = await Promise.all([
    fetchYahooQuote("GC=F").catch(() => null),
    fetchYahooQuote("DX-Y.NYB").catch(() => null),
    fetchYahooQuote("^IRX").catch(() => null),
    fetchYahooQuote("^TNX").catch(() => null),
    fetchYahooQuote("^TYX").catch(() => null),
    fetchYahooQuote("SI=F").catch(() => null),
    fetchYahooQuote("CL=F").catch(() => null),
    fetchYahooQuote("^GSPC").catch(() => null),
    fetchYahooQuote("^IXIC").catch(() => null),
    fetchYahooQuote("USDJPY=X").catch(() => null),
    fetchUsNews().catch(() => []),
    fetchUsCalendar(fmpKey).catch(() => []),
    fetchFredSeries("CPIAUCSL", fredKey),
    fetchFredSeries("CPILFESL", fredKey),
    fetchFredSeries("PCEPI", fredKey),
    fetchFredSeries("PCEPILFE", fredKey),
    fetchFredSeries("PPIACO", fredKey),
    fetchFredSeries("UNRATE", fredKey),
    fetchFredSeries("PAYEMS", fredKey),
    fetchFredSeries("ICSA", fredKey),
    fetchFredSeries("CCSA", fredKey),
    fetchFredSeries("GDP", fredKey),
    fetchFredSeries("DFII10", fredKey),
    fetchFredSeries("FEDFUNDS", fredKey),
    fetchFredSeries("WALCL", fredKey)
  ]);

  const fredMap = {
    CPIAUCSL: fredCpi,
    CPILFESL: fredCoreCpi,
    PCEPI: fredPce,
    PCEPILFE: fredCorePce,
    PPIACO: fredPpi,
    UNRATE: fredUnrate,
    PAYEMS: fredNfp,
    ICSA: fredIcsa,
    CCSA: fredCcsa,
    GDP: fredGdp,
    DFII10: fredReal10y,
    FEDFUNDS: fredFunds,
    WALCL: fredWalcl
  };

  res.status(200).json({
    ok: true,
    updatedAt: new Date().toISOString(),
    apiStatus: {
      marketFeed: Boolean(dxy || xau || us10y),
      calendarFeed: calendar.length > 0,
      newsFeed: news.length > 0,
      fredConfigured: Boolean(fredKey),
      fmpConfigured: Boolean(fmpKey)
    },
    quotes: { xau, dxy, us02y, us10y, us30y, silver, wti, sp500, nasdaq, usdjpy },
    fred: fredMap,
    calendar,
    news
  });
};
