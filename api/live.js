async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=15m&range=5d`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta) return null;
  const price = meta.regularMarketPrice;
  const prevClose = meta.chartPreviousClose || meta.previousClose || price;
  const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
  const closes = (result?.indicators?.quote?.[0]?.close || []).filter((v) => typeof v === "number");
  return {
    price,
    chgPct,
    history: closes.slice(-24),
    status: "DELAYED_FEED"
  };
}

async function fetchFredSeries(seriesId, apiKey) {
  if (!apiKey) return null;
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=12`;
  const res = await fetch(url);
  const json = await res.json();
  const obs = (json?.observations || []).filter((o) => o.value && o.value !== ".");
  if (obs.length === 0) return null;
  return {
    actual: obs[0].value,
    previous: obs[1] ? obs[1].value : null,
    date: obs[0].date,
    history: obs.slice(0, 8).reverse().map((o) => ({ date: o.date, value: Number(o.value) })),
    status: "FRED_OFFICIAL"
  };
}

async function fetchUsCalendar() {
  const url = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .filter((item) => String(item.country || "").toUpperCase() === "USD")
    .map((item) => ({
      title: item.title || "-",
      date: item.date || "",
      impact: item.impact || "Low",
      previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : null,
      forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : null,
      actual: item.actual && String(item.actual).trim() !== "" ? String(item.actual).trim() : null,
      source: "ForexFactory Feed"
    }));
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
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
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
  const fredKey = process.env.FRED_API_KEY || "";

  const [
    xau, dxy, us02y, us10y, us30y, silver, wti, sp500, nasdaq, usdjpy,
    calendar, news,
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
    fetchUsCalendar().catch(() => []),
    fetchUsNews().catch(() => []),
    fetchFredSeries("CPIAUCSL", fredKey).catch(() => null),
    fetchFredSeries("CPILFESL", fredKey).catch(() => null),
    fetchFredSeries("PCEPI", fredKey).catch(() => null),
    fetchFredSeries("PCEPILFE", fredKey).catch(() => null),
    fetchFredSeries("PPIACO", fredKey).catch(() => null),
    fetchFredSeries("UNRATE", fredKey).catch(() => null),
    fetchFredSeries("PAYEMS", fredKey).catch(() => null),
    fetchFredSeries("ICSA", fredKey).catch(() => null),
    fetchFredSeries("CCSA", fredKey).catch(() => null),
    fetchFredSeries("GDP", fredKey).catch(() => null),
    fetchFredSeries("DFII10", fredKey).catch(() => null),
    fetchFredSeries("FEDFUNDS", fredKey).catch(() => null),
    fetchFredSeries("WALCL", fredKey).catch(() => null)
  ]);

  res.status(200).json({
    ok: true,
    updatedAt: new Date().toISOString(),
    apiStatus: {
      marketFeed: Boolean(dxy || xau || us10y),
      calendarFeed: calendar.length > 0,
      newsFeed: news.length > 0,
      fredConfigured: Boolean(fredKey)
    },
    quotes: { xau, dxy, us02y, us10y, us30y, silver, wti, sp500, nasdaq, usdjpy },
    fred: {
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
    },
    calendar,
    news
  });
};
