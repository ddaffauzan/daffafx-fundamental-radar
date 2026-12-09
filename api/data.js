export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const fredKey = (process.env.FRED_API_KEY || "").trim();

  const now = new Date();
  const fromDate = new Date(now.getTime() - 21 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJsonSafe(url, headers = {}) {
    try {
      const r = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DAFFAFX-Terminal/2.0",
          Accept: "application/json, text/plain, */*",
          ...headers
        }
      });
      if (!r.ok) return null;
      const data = await r.json();
      if (data && typeof data === "object" && !Array.isArray(data) && (data["Error Message"] || data.error)) {
        return null;
      }
      return data;
    } catch {
      return null;
    }
  }

  async function fetchTextSafe(url) {
    try {
      const r = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DAFFAFX-Terminal/2.0",
          Accept: "application/rss+xml, application/xml, text/xml, */*"
        }
      });
      if (!r.ok) return "";
      return await r.text();
    } catch {
      return "";
    }
  }

  function extractArray(raw) {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === "object") {
      if (Array.isArray(raw.data)) return raw.data;
      if (Array.isArray(raw.results)) return raw.results;
    }
    return [];
  }

  function parseRssItems(xmlText, sourceName) {
    if (!xmlText) return [];
    const items = [];
    const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
    let match;
    while ((match = itemRegex.exec(xmlText)) !== null && items.length < 15) {
      const block = match[1];
      const titleMatch = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkMatch = block.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
      const dateMatch = block.match(/<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/i);
      const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : "";
      const link = linkMatch ? linkMatch[1].trim() : "#";
      const pubDate = dateMatch ? new Date(dateMatch[1].trim()).toISOString() : new Date().toISOString();
      if (title) {
        items.push({ title, source: sourceName, pubDate, link });
      }
    }
    return items;
  }

  // 1. PARALLEL FETCH: FMP + PUBLIC REAL-TIME FEEDS (FOREXFACTORY, YAHOO FINANCE, RSS, FRED)
  const fredSeriesIds = ["CPIAUCSL", "CPILFESL", "PCEPI", "PCEPILFE", "PPIACO", "PAYEMS", "UNRATE", "ICSA", "CCSA", "FEDFUNDS", "DFII10", "GDP", "WALCL"];

  const [
    fmpCalRaw,
    ffThisWeek,
    ffNextWeek,
    fmpQuotesRaw,
    yahooQuotesRaw,
    fmpTreasRaw,
    fmpNewsRaw,
    cnbcRss,
    mwRss,
    ...fredResults
  ] = await Promise.all([
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fetchJsonSafe("https://nfs.faireconomy.media/ff_calendar_thisweek.json"),
    fetchJsonSafe("https://nfs.faireconomy.media/ff_calendar_nextweek.json"),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fetchJsonSafe("https://query1.finance.yahoo.com/v7/finance/quote?symbols=GC=F,SI=F,CL=F,DX-Y.NYB,JPY=X,%5EIRX,%5ETNX,%5ETYX,%5EGSPC,%5EIXIC"),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/treasury-rates?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=15&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fetchTextSafe("https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"),
    fetchTextSafe("https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines"),
    ...fredSeriesIds.map((id) =>
      fredKey
        ? fetchJsonSafe(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${fredKey}&file_type=json&sort_order=desc&limit=12`)
        : Promise.resolve(null)
    )
  ]);

  // 2. PROCESS FRED MACRO DATA
  const fredData = {};
  fredSeriesIds.forEach((id, i) => {
    const obs = fredResults[i]?.observations?.filter((o) => o.value !== ".");
    if (obs && obs.length > 0) {
      fredData[id] = {
        actual: obs[0].value,
        previous: obs[1]?.value || "-",
        date: obs[0].date,
        status: "FRED_LIVE",
        history: [...obs].reverse().map((o) => ({ date: o.date, value: Number(o.value) }))
      };
    }
  });

  // 3. PROCESS QUOTES (FMP + YAHOO FINANCE FALLBACK)
  const quotes = {};
  const yList = yahooQuotesRaw?.quoteResponse?.result || [];
  yList.forEach((item) => {
    const sym = String(item.symbol || "").toUpperCase();
    const px = Number(item.regularMarketPrice);
    const chg = Number(item.regularMarketChangePercent || 0);
    if (Number.isNaN(px)) return;

    if (sym === "GC=F") quotes.xau = { price: px, chgPct: chg };
    if (sym === "SI=F") quotes.silver = { price: px, chgPct: chg };
    if (sym === "CL=F") quotes.wti = { price: px, chgPct: chg };
    if (sym === "DX-Y.NYB") quotes.dxy = { price: px, chgPct: chg };
    if (sym === "JPY=X") quotes.usdjpy = { price: px, chgPct: chg };
    if (sym === "^IRX") quotes.us02y = { price: px, chgPct: chg };
    if (sym === "^TNX") quotes.us10y = { price: px, chgPct: chg };
    if (sym === "^TYX") quotes.us30y = { price: px, chgPct: chg };
    if (sym === "^GSPC") quotes.sp500 = { price: px, chgPct: chg };
    if (sym === "^IXIC") quotes.nasdaq = { price: px, chgPct: chg };
  });

  // Override with FMP quotes if available
  extractArray(fmpQuotesRaw).forEach((item) => {
    const sym = String(item.symbol || "").toUpperCase();
    const px = Number(item.price);
    const chg = Number(item.changesPercentage ?? item.changePercentage ?? 0);
    if (Number.isNaN(px)) return;
    if (sym === "GCUSD") quotes.xau = { price: px, chgPct: chg };
    if (sym === "SIUSD") quotes.silver = { price: px, chgPct: chg };
    if (sym === "CLUSD") quotes.wti = { price: px, chgPct: chg };
    if (sym === "DX-Y.NYB") quotes.dxy = { price: px, chgPct: chg };
    if (sym === "USDJPY") quotes.usdjpy = { price: px, chgPct: chg };
  });

  // Treasury curve from FMP if available
  const treasArr = extractArray(fmpTreasRaw);
  const latestTreas = treasArr[0] || {};
  const prevTreas = treasArr[1] || latestTreas;
  const calcChg = (cur, prv) => (cur && prv ? ((Number(cur) - Number(prv)) / Number(prv)) * 100 : 0);

  if (latestTreas.year2) {
    quotes.us02y = {
      price: Number(latestTreas.year2),
      chgPct: calcChg(latestTreas.year2, prevTreas.year2),
      spark: [...treasArr].slice(0, 10).reverse().map((t) => ({ value: Number(t.year2) }))
    };
  }
  if (latestTreas.year10) {
    quotes.us10y = {
      price: Number(latestTreas.year10),
      chgPct: calcChg(latestTreas.year10, prevTreas.year10),
      spark: [...treasArr].slice(0, 10).reverse().map((t) => ({ value: Number(t.year10) }))
    };
  }
  if (latestTreas.year30) {
    quotes.us30y = {
      price: Number(latestTreas.year30),
      chgPct: calcChg(latestTreas.year30, prevTreas.year30)
    };
  }

  // 4. PROCESS ECONOMIC CALENDAR (FMP FIRST, FALLBACK TO FOREXFACTORY LIVE FEED)
  let calendar = [];
  const fmpCalArr = extractArray(fmpCalRaw);

  if (fmpCalArr.length > 0) {
    const usOnly = fmpCalArr.filter((e) => {
      const c = String(e.country || "").toUpperCase();
      const cur = String(e.currency || "").toUpperCase();
      return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
    });
    const list = usOnly.length > 0 ? usOnly : fmpCalArr;

    calendar = list.map((e) => ({
      date: e.date || e.datetime || new Date().toISOString(),
      title: e.event || e.title || e.name || "Economic Event",
      impact: e.impact || "Medium",
      previous: e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
      forecast: e.estimate !== null && e.estimate !== undefined && String(e.estimate).trim() !== "" ? String(e.estimate).trim() : "-",
      actual: e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
      source: "FMP Live Calendar"
    }));
  } else {
    const ffCombined = [...extractArray(ffThisWeek), ...extractArray(ffNextWeek)];
    const ffUsd = ffCombined.filter((e) => String(e.country || "").toUpperCase() === "USD");
    const targetList = ffUsd.length > 0 ? ffUsd : ffCombined;

    calendar = targetList.map((e) => ({
      date: e.date || new Date().toISOString(),
      title: e.title || "US Economic Event",
      impact: e.impact === "Holiday" ? "Low" : e.impact || "Medium",
      previous: e.previous && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
      forecast: e.forecast && String(e.forecast).trim() !== "" ? String(e.forecast).trim() : "-",
      actual: e.actual && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
      source: "ForexFactory Live Feed"
    }));
  }

  // Sort chronological: upcoming & today first, or latest descending
  calendar.sort((a, b) => new Date(b.date) - new Date(a.date));

  // 5. PROCESS NEWS FEED (FMP FIRST, FALLBACK TO CNBC & MARKETWATCH RSS)
  let news = extractArray(fmpNewsRaw)
    .filter((n) => n && n.title)
    .slice(0, 15)
    .map((n) => ({
      title: n.title,
      source: n.publisher || n.site || "FMP Market News",
      pubDate: n.publishedDate || n.date || new Date().toISOString(),
      link: n.url || "#"
    }));

  if (news.length === 0) {
    news = [...parseRssItems(cnbcRss, "CNBC Economy"), ...parseRssItems(mwRss, "MarketWatch Live")]
      .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
      .slice(0, 20);
  }

  return res.status(200).json({
    ok: true,
    apiStatus: {
      marketFeed: true,
      fmpConfigured: Boolean(fmpKey),
      fredConfigured: Boolean(fredKey)
    },
    quotes,
    treasuryCurve: latestTreas,
    fred: fredData,
    calendar,
    news
  });
}
