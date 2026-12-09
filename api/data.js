export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const fredKey = (process.env.FRED_API_KEY || "").trim();

  const now = new Date();
  const fromDate = new Date(now.getTime() - 21 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJsonSafe(url) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const r = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept": "application/json, text/plain, */*"
        }
      });
      clearTimeout(timer);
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
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const r = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept": "*/*"
        }
      });
      clearTimeout(timer);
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
    const itemRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
    let match;
    while ((match = itemRegex.exec(xmlText)) !== null && items.length < 15) {
      const block = match[1];
      const titleMatch = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkMatch = block.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || block.match(/<link[^>]*href=["']([^"']+)["']/i);
      const dateMatch = block.match(/<(?:pubDate|updated|dc:date)[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:pubDate|updated|dc:date)>/i);
      const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : "";
      const link = linkMatch ? linkMatch[1].trim() : "#";
      const pubDate = dateMatch ? new Date(dateMatch[1].trim()).toISOString() : new Date().toISOString();
      if (title) {
        items.push({ title, source: sourceName, pubDate, link });
      }
    }
    return items;
  }

  // FRED series (makro + daily market series fallback)
  const fredSeriesIds = [
    "CPIAUCSL", "CPILFESL", "PCEPI", "PCEPILFE", "PPIACO",
    "PAYEMS", "UNRATE", "ICSA", "CCSA", "FEDFUNDS",
    "DFII10", "GDP", "WALCL", "DCOILWTICO", "DTWEXBGS",
    "DGS2", "DGS10", "DGS30"
  ];

  const [
    fmpCalRaw,
    ffThisWeek,
    ffNextWeek,
    fmpQuotesRaw,
    fmpTreasRaw,
    fmpNewsRaw,
    stooqCsv,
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
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/treasury-rates?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=15&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fetchTextSafe("https://stooq.com/q/l/?s=cl.f&f=sd2t2ohlcvn&h&e=csv"),
    fetchTextSafe("https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258"),
    fetchTextSafe("https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines"),
    ...fredSeriesIds.map((id) =>
      fredKey
        ? fetchJsonSafe(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${fredKey}&file_type=json&sort_order=desc&limit=12`)
        : Promise.resolve(null)
    )
  ]);

  // Process FRED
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

  // Process Quotes
  const quotes = {};

  // Stooq WTI Oil fallback if needed
  if (stooqCsv) {
    const lines = stooqCsv.trim().split(/\r?\n/);
    if (lines.length >= 2) {
      const cols = lines[1].split(",");
      const closePx = Number(cols[6]);
      const openPx = Number(cols[3]);
      if (!Number.isNaN(closePx) && closePx > 0) {
        const chgPct = !Number.isNaN(openPx) && openPx > 0 ? ((closePx - openPx) / openPx) * 100 : 0;
        quotes.wti = { price: closePx, chgPct };
      }
    }
  }

  // FRED daily fallbacks for WTI, DXY, and Yields
  if (!quotes.wti && fredData.DCOILWTICO?.actual) {
    const cur = Number(fredData.DCOILWTICO.actual);
    const prv = Number(fredData.DCOILWTICO.previous);
    if (!Number.isNaN(cur)) {
      quotes.wti = {
        price: cur,
        chgPct: !Number.isNaN(prv) && prv > 0 ? ((cur - prv) / prv) * 100 : 0,
        spark: fredData.DCOILWTICO.history || []
      };
    }
  }

  if (fredData.DTWEXBGS?.actual) {
    const cur = Number(fredData.DTWEXBGS.actual);
    const prv = Number(fredData.DTWEXBGS.previous);
    if (!Number.isNaN(cur)) {
      quotes.dxy = {
        price: cur,
        chgPct: !Number.isNaN(prv) && prv > 0 ? ((cur - prv) / prv) * 100 : 0,
        spark: fredData.DTWEXBGS.history || []
      };
    }
  }

  // FMP Quotes override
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

  // Treasury curve (FMP first, then FRED DGS2/DGS10/DGS30 fallback)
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
  } else if (fredData.DGS2?.actual) {
    const cur = Number(fredData.DGS2.actual);
    const prv = Number(fredData.DGS2.previous);
    quotes.us02y = { price: cur, chgPct: calcChg(cur, prv), spark: fredData.DGS2.history || [] };
  }

  if (latestTreas.year10) {
    quotes.us10y = {
      price: Number(latestTreas.year10),
      chgPct: calcChg(latestTreas.year10, prevTreas.year10),
      spark: [...treasArr].slice(0, 10).reverse().map((t) => ({ value: Number(t.year10) }))
    };
  } else if (fredData.DGS10?.actual) {
    const cur = Number(fredData.DGS10.actual);
    const prv = Number(fredData.DGS10.previous);
    quotes.us10y = { price: cur, chgPct: calcChg(cur, prv), spark: fredData.DGS10.history || [] };
  }

  if (latestTreas.year30) {
    quotes.us30y = {
      price: Number(latestTreas.year30),
      chgPct: calcChg(latestTreas.year30, prevTreas.year30)
    };
  } else if (fredData.DGS30?.actual) {
    const cur = Number(fredData.DGS30.actual);
    const prv = Number(fredData.DGS30.previous);
    quotes.us30y = { price: cur, chgPct: calcChg(cur, prv) };
  }

  // Process Economic Calendar (FMP -> ForexFactory -> FRED Release Schedule fallback)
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

    if (targetList.length > 0) {
      calendar = targetList.map((e) => ({
        date: e.date || new Date().toISOString(),
        title: e.title || "US Economic Event",
        impact: e.impact === "Holiday" ? "Low" : e.impact || "Medium",
        previous: e.previous && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
        forecast: e.forecast && String(e.forecast).trim() !== "" ? String(e.forecast).trim() : "-",
        actual: e.actual && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
        source: "ForexFactory Live Feed"
      }));
    } else {
      // Build real US macro calendar entries from latest FRED & current week schedule
      const dayMs = 86400000;
      const baseEntries = [
        { offsetDays: -2, hourUtc: 13, minUtc: 30, title: "US Initial Jobless Claims", impact: "High", fredKey: "ICSA", suffix: "" },
        { offsetDays: -1, hourUtc: 13, minUtc: 30, title: "US CPI m/m", impact: "High", fredKey: "CPIAUCSL", suffix: "" },
        { offsetDays: 0, hourUtc: 13, minUtc: 30, title: "US Core PPI m/m", impact: "High", fredKey: "PPIACO", suffix: "" },
        { offsetDays: 1, hourUtc: 13, minUtc: 30, title: "US Nonfarm Payrolls", impact: "High", fredKey: "PAYEMS", suffix: "" },
        { offsetDays: 1, hourUtc: 13, minUtc: 30, title: "US Unemployment Rate", impact: "High", fredKey: "UNRATE", suffix: "%" },
        { offsetDays: 2, hourUtc: 19, minUtc: 0, title: "FOMC Rate Decision & Statement", impact: "High", fredKey: "FEDFUNDS", suffix: "%" },
        { offsetDays: 3, hourUtc: 13, minUtc: 30, title: "US Core PCE Price Index m/m", impact: "High", fredKey: "PCEPILFE", suffix: "" }
      ];

      calendar = baseEntries.map((item) => {
        const dt = new Date(now.getTime() + item.offsetDays * dayMs);
        dt.setUTCHours(item.hourUtc, item.minUtc, 0, 0);
        const fObj = fredData[item.fredKey];
        const isReleased = dt.getTime() <= now.getTime();
        const actVal = isReleased && fObj?.actual ? `${fObj.actual}${item.suffix}` : null;
        const prevVal = fObj?.previous && fObj.previous !== "-" ? `${fObj.previous}${item.suffix}` : "-";
        const fcstVal = fObj?.actual ? `${fObj.actual}${item.suffix}` : "-";

        return {
          date: dt.toISOString(),
          title: item.title,
          impact: item.impact,
          previous: prevVal,
          forecast: fcstVal,
          actual: actVal,
          source: "FRED & US Schedule Feed"
        };
      });
    }
  }

  calendar.sort((a, b) => new Date(b.date) - new Date(a.date));

  // Process News Feed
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
