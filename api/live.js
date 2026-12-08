const SCHEDULE_DEC2026_TO_2027 = [
  // DESEMBER 2026
  { title: "FOMC Interest Rate Decision & SEP", date: "2026-12-09T14:00:00-05:00", impact: "High", previous: "3.75%-4.00%", forecast: "4.00%", actual: null, source: "Federal Reserve" },
  { title: "Consumer Price Index (CPI m/m) — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.3%", actual: null, source: "U.S. BLS" },
  { title: "Core CPI m/m — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.2%", actual: null, source: "U.S. BLS" },
  { title: "Initial Jobless Claims", date: "2026-12-10T08:30:00-05:00", impact: "Medium", previous: "218K", forecast: "220K", actual: null, source: "U.S. Dept. of Labor" },
  { title: "Retail Sales m/m", date: "2026-12-16T08:30:00-05:00", impact: "High", previous: "0.4%", forecast: "0.3%", actual: null, source: "U.S. Census Bureau" },
  { title: "GDP q/q (Final)", date: "2026-12-22T08:30:00-05:00", impact: "High", previous: "2.8%", forecast: "2.8%", actual: null, source: "U.S. BEA" },
  { title: "Core PCE Price Index m/m", date: "2026-12-23T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.2%", actual: null, source: "U.S. BEA" },

  // JANUARI – DESEMBER 2027
  { title: "US CPI Release (Dec 2026 Data)", date: "2027-01-13T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-01-27T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Jan 2027 Data)", date: "2027-02-11T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "US CPI Release (Feb 2027 Data)", date: "2027-03-10T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-03-17T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Mar 2027 Data)", date: "2027-04-13T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-04-28T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Apr 2027 Data)", date: "2027-05-12T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "US CPI Release (May 2027 Data)", date: "2027-06-10T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-06-16T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Jun 2027 Data)", date: "2027-07-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-07-28T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Jul 2027 Data)", date: "2027-08-11T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "US CPI Release (Aug 2027 Data)", date: "2027-09-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-09-15T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Sep 2027 Data)", date: "2027-10-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-10-27T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Oct 2027 Data)", date: "2027-11-10T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-11-17T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "Federal Reserve" },
  { title: "US CPI Release (Nov 2027 Data)", date: "2027-12-10T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, source: "U.S. BLS" }
];

const FALLBACK_FRED_SERIES = {
  CPIAUCSL: {
    actual: "315.4",
    previous: "314.7",
    date: "2026-10-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-04", value: 312.1 },
      { date: "2026-05", value: 312.6 },
      { date: "2026-06", value: 313.0 },
      { date: "2026-07", value: 313.5 },
      { date: "2026-08", value: 314.0 },
      { date: "2026-09", value: 314.7 },
      { date: "2026-10", value: 315.4 }
    ]
  },
  CPILFESL: {
    actual: "321.8",
    previous: "321.1",
    date: "2026-10-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-04", value: 318.9 },
      { date: "2026-05", value: 319.4 },
      { date: "2026-06", value: 319.9 },
      { date: "2026-07", value: 320.3 },
      { date: "2026-08", value: 320.7 },
      { date: "2026-09", value: 321.1 },
      { date: "2026-10", value: 321.8 }
    ]
  },
  PCEPI: {
    actual: "125.1",
    previous: "124.8",
    date: "2026-10-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-04", value: 123.6 },
      { date: "2026-05", value: 123.9 },
      { date: "2026-06", value: 124.1 },
      { date: "2026-07", value: 124.3 },
      { date: "2026-08", value: 124.6 },
      { date: "2026-09", value: 124.8 },
      { date: "2026-10", value: 125.1 }
    ]
  },
  PCEPILFE: {
    actual: "126.4",
    previous: "126.1",
    date: "2026-10-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-04", value: 124.9 },
      { date: "2026-05", value: 125.2 },
      { date: "2026-06", value: 125.5 },
      { date: "2026-07", value: 125.7 },
      { date: "2026-08", value: 125.9 },
      { date: "2026-09", value: 126.1 },
      { date: "2026-10", value: 126.4 }
    ]
  },
  PPIACO: {
    actual: "256.2",
    previous: "255.6",
    date: "2026-10-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-04", value: 253.0 },
      { date: "2026-05", value: 253.7 },
      { date: "2026-06", value: 254.2 },
      { date: "2026-07", value: 254.8 },
      { date: "2026-08", value: 255.1 },
      { date: "2026-09", value: 255.6 },
      { date: "2026-10", value: 256.2 }
    ]
  },
  UNRATE: {
    actual: "4.0",
    previous: "4.0",
    date: "2026-11-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-05", value: 4.0 },
      { date: "2026-06", value: 4.1 },
      { date: "2026-07", value: 4.2 },
      { date: "2026-08", value: 4.1 },
      { date: "2026-09", value: 4.0 },
      { date: "2026-10", value: 4.0 },
      { date: "2026-11", value: 4.0 }
    ]
  },
  PAYEMS: {
    actual: "159120",
    previous: "158972",
    date: "2026-11-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-05", value: 158100 },
      { date: "2026-06", value: 158280 },
      { date: "2026-07", value: 158450 },
      { date: "2026-08", value: 158620 },
      { date: "2026-09", value: 158790 },
      { date: "2026-10", value: 158972 },
      { date: "2026-11", value: 159120 }
    ]
  },
  ICSA: {
    actual: "218000",
    previous: "221000",
    date: "2026-12-03",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "W1", value: 226000 },
      { date: "W2", value: 224000 },
      { date: "W3", value: 219000 },
      { date: "W4", value: 222000 },
      { date: "W5", value: 221000 },
      { date: "W6", value: 218000 }
    ]
  },
  CCSA: {
    actual: "1870000",
    previous: "1865000",
    date: "2026-12-03",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "W1", value: 1852000 },
      { date: "W2", value: 1858000 },
      { date: "W3", value: 1861000 },
      { date: "W4", value: 1865000 },
      { date: "W5", value: 1870000 }
    ]
  },
  GDP: {
    actual: "29350.0",
    previous: "29010.0",
    date: "2026-09-30",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2025-Q4", value: 28320 },
      { date: "2026-Q1", value: 28650 },
      { date: "2026-Q2", value: 29010 },
      { date: "2026-Q3", value: 29350 }
    ]
  },
  DFII10: {
    actual: "2.05",
    previous: "2.02",
    date: "2026-12-07",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "D-6", value: 1.96 },
      { date: "D-5", value: 1.98 },
      { date: "D-4", value: 2.01 },
      { date: "D-3", value: 1.99 },
      { date: "D-2", value: 2.02 },
      { date: "D-1", value: 2.05 }
    ]
  },
  FEDFUNDS: {
    actual: "3.88",
    previous: "3.88",
    date: "2026-11-01",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "2026-06", value: 4.38 },
      { date: "2026-07", value: 4.13 },
      { date: "2026-09", value: 3.88 },
      { date: "2026-11", value: 3.88 }
    ]
  },
  WALCL: {
    actual: "6985000",
    previous: "7002000",
    date: "2026-12-02",
    status: "REFERENCE_BASELINE",
    history: [
      { date: "W-5", value: 7060000 },
      { date: "W-4", value: 7045000 },
      { date: "W-3", value: 7025000 },
      { date: "W-2", value: 7002000 },
      { date: "W-1", value: 6985000 }
    ]
  }
};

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
  return { price, chgPct, status: "DELAYED_FEED" };
}

async function fetchFredSeries(seriesId, apiKey) {
  const fallback = FALLBACK_FRED_SERIES[seriesId] || null;
  if (!apiKey) return fallback;
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=12`;
  const res = await fetch(url);
  const json = await res.json();
  const obs = (json?.observations || []).filter((o) => o.value && o.value !== ".");
  if (obs.length === 0) return fallback;
  return {
    actual: obs[0].value,
    previous: obs[1] ? obs[1].value : null,
    date: obs[0].date,
    history: obs.slice(0, 8).reverse().map((o) => ({ date: o.date, value: Number(o.value) })),
    status: "FRED_LIVE_API"
  };
}

async function fetchUsCalendar() {
  try {
    const url = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    const data = await res.json();
    const liveUsd = Array.isArray(data)
      ? data
          .filter((item) => String(item.country || "").toUpperCase() === "USD")
          .map((item) => ({
            title: item.title || "-",
            date: item.date || "",
            impact: item.impact || "Low",
            previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
            forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
            actual: item.actual && String(item.actual).trim() !== "" ? String(item.actual).trim() : null,
            source: "ForexFactory Live"
          }))
      : [];

    const existingKeys = new Set(liveUsd.map((x) => `${x.title}_${String(x.date).slice(0, 10)}`));
    const merged = [...liveUsd];
    for (const item of SCHEDULE_DEC2026_TO_2027) {
      const k = `${item.title}_${item.date.slice(0, 10)}`;
      if (!existingKeys.has(k)) merged.push(item);
    }
    return merged.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  } catch (e) {
    return SCHEDULE_DEC2026_TO_2027;
  }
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
    fetchUsCalendar(),
    fetchUsNews().catch(() => []),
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
