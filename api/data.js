const SCHEDULE_DEC2026_TO_2027 = [
  // SELASA, 8 DESEMBER 2026
  { title: "NFIB Small Business Index", date: "2026-12-08T06:00:00-05:00", impact: "Low", previous: "93.7", forecast: "94.1", actual: null, fredId: null, source: "NFIB" },
  { title: "Revised Nonfarm Productivity q/q", date: "2026-12-08T08:30:00-05:00", impact: "Medium", previous: "2.2%", forecast: "2.2%", actual: null, fredId: null, source: "U.S. BLS" },
  { title: "Revised Unit Labor Costs q/q", date: "2026-12-08T08:30:00-05:00", impact: "Medium", previous: "1.9%", forecast: "1.5%", actual: null, fredId: null, source: "U.S. BLS" },
  { title: "3-Year Note Auction", date: "2026-12-08T13:00:00-05:00", impact: "Low", previous: "4.15%", forecast: "-", actual: null, fredId: null, source: "U.S. Treasury" },

  // RABU, 9 DESEMBER 2026
  { title: "ADP Weekly Employment Change", date: "2026-12-09T08:15:00-05:00", impact: "Medium", previous: "146K", forecast: "152K", actual: null, fredId: null, source: "ADP Research" },
  { title: "Crude Oil Inventories", date: "2026-12-09T10:30:00-05:00", impact: "Medium", previous: "-1.8M", forecast: "-1.1M", actual: null, fredId: null, source: "U.S. EIA" },
  { title: "10-Year Note Auction", date: "2026-12-09T13:00:00-05:00", impact: "Medium", previous: "4.35%", forecast: "-", actual: null, fredId: null, source: "U.S. Treasury" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2026-12-09T14:00:00-05:00", impact: "High", previous: "3.75%-4.00%", forecast: "4.00%", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "FOMC Statement & Economic Projections", date: "2026-12-09T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "Federal Reserve" },
  { title: "FOMC Press Conference (Fed Chair Powell)", date: "2026-12-09T14:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "Federal Reserve" },

  // KAMIS, 10 DESEMBER 2026
  { title: "Consumer Price Index (CPI m/m) — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.3%", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "Consumer Price Index (CPI y/y) — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "2.6%", forecast: "2.7%", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "Core CPI m/m — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.2%", actual: null, fredId: "CPILFESL", source: "U.S. BLS" },
  { title: "Core CPI y/y — Nov 2026", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "3.3%", forecast: "3.3%", actual: null, fredId: "CPILFESL", source: "U.S. BLS" },
  { title: "Initial Jobless Claims", date: "2026-12-10T08:30:00-05:00", impact: "High", previous: "218K", forecast: "220K", actual: null, fredId: "ICSA", source: "U.S. Dept. of Labor" },
  { title: "Continuing Jobless Claims", date: "2026-12-10T08:30:00-05:00", impact: "Medium", previous: "1870K", forecast: "1875K", actual: null, fredId: "CCSA", source: "U.S. Dept. of Labor" },
  { title: "30-Year Bond Auction", date: "2026-12-10T13:00:00-05:00", impact: "Low", previous: "4.60%", forecast: "-", actual: null, fredId: null, source: "U.S. Treasury" },

  // JUMAT, 11 DESEMBER 2026
  { title: "Producer Price Index (PPI m/m)", date: "2026-12-11T08:30:00-05:00", impact: "High", previous: "0.2%", forecast: "0.2%", actual: null, fredId: "PPIACO", source: "U.S. BLS" },
  { title: "Core PPI m/m", date: "2026-12-11T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.2%", actual: null, fredId: "PPIACO", source: "U.S. BLS" },
  { title: "Prelim UoM Consumer Sentiment", date: "2026-12-11T10:00:00-05:00", impact: "Medium", previous: "71.8", forecast: "73.1", actual: null, fredId: null, source: "Univ. of Michigan" },
  { title: "Prelim UoM Inflation Expectations", date: "2026-12-11T10:00:00-05:00", impact: "Medium", previous: "2.6%", forecast: "2.7%", actual: null, fredId: null, source: "Univ. of Michigan" },

  // MINGGU BERIKUTNYA (15–18 DESEMBER 2026)
  { title: "Empire State Manufacturing Index", date: "2026-12-15T08:30:00-05:00", impact: "Medium", previous: "31.2", forecast: "10.0", actual: null, fredId: null, source: "NY Fed" },
  { title: "Retail Sales m/m", date: "2026-12-16T08:30:00-05:00", impact: "High", previous: "0.4%", forecast: "0.3%", actual: null, fredId: null, source: "U.S. Census Bureau" },
  { title: "Core Retail Sales m/m", date: "2026-12-16T08:30:00-05:00", impact: "High", previous: "0.1%", forecast: "0.4%", actual: null, fredId: null, source: "U.S. Census Bureau" },
  { title: "Industrial Production m/m", date: "2026-12-16T09:15:00-05:00", impact: "Medium", previous: "-0.3%", forecast: "0.3%", actual: null, fredId: null, source: "Federal Reserve" },
  { title: "Flash Manufacturing PMI", date: "2026-12-16T09:45:00-05:00", impact: "High", previous: "49.7", forecast: "49.4", actual: null, fredId: null, source: "S&P Global" },
  { title: "Flash Services PMI", date: "2026-12-16T09:45:00-05:00", impact: "High", previous: "56.1", forecast: "55.7", actual: null, fredId: null, source: "S&P Global" },
  { title: "Initial Jobless Claims", date: "2026-12-17T08:30:00-05:00", impact: "High", previous: "220K", forecast: "219K", actual: null, fredId: "ICSA", source: "U.S. Dept. of Labor" },
  { title: "Philly Fed Manufacturing Index", date: "2026-12-17T08:30:00-05:00", impact: "Medium", previous: "-5.5", forecast: "3.1", actual: null, fredId: null, source: "Philly Fed" },
  { title: "Existing Home Sales", date: "2026-12-18T10:00:00-05:00", impact: "Medium", previous: "3.96M", forecast: "4.09M", actual: null, fredId: null, source: "NAR" },

  // AKHIR DESEMBER 2026
  { title: "GDP q/q (Final)", date: "2026-12-22T08:30:00-05:00", impact: "High", previous: "2.8%", forecast: "2.8%", actual: null, fredId: "GDP", source: "U.S. BEA" },
  { title: "CB Consumer Confidence", date: "2026-12-22T10:00:00-05:00", impact: "High", previous: "111.7", forecast: "113.0", actual: null, fredId: null, source: "Conference Board" },
  { title: "Core PCE Price Index m/m", date: "2026-12-23T08:30:00-05:00", impact: "High", previous: "0.3%", forecast: "0.2%", actual: null, fredId: "PCEPILFE", source: "U.S. BEA" },
  { title: "Core Durable Goods Orders m/m", date: "2026-12-23T08:30:00-05:00", impact: "Medium", previous: "0.2%", forecast: "0.3%", actual: null, fredId: null, source: "U.S. Census Bureau" },
  { title: "Initial Jobless Claims", date: "2026-12-24T08:30:00-05:00", impact: "High", previous: "219K", forecast: "221K", actual: null, fredId: "ICSA", source: "U.S. Dept. of Labor" },
  { title: "FOMC Meeting Minutes", date: "2026-12-30T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "Federal Reserve" },

  // JANUARI – DESEMBER 2027
  { title: "ISM Manufacturing PMI", date: "2027-01-04T10:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "ISM" },
  { title: "JOLTS Job Openings", date: "2027-01-05T10:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "U.S. BLS" },
  { title: "ADP Non-Farm Employment Change", date: "2027-01-06T08:15:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "ADP Research" },
  { title: "ISM Services PMI", date: "2027-01-06T10:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "ISM" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-01-08T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "Unemployment Rate", date: "2027-01-08T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "UNRATE", source: "U.S. BLS" },
  { title: "Average Hourly Earnings m/m", date: "2027-01-08T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: null, source: "U.S. BLS" },
  { title: "US CPI Release (Dec 2026 Data)", date: "2027-01-13T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-01-27T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-02-05T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Jan 2027 Data)", date: "2027-02-11T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-03-05T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Feb 2027 Data)", date: "2027-03-10T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-03-17T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-04-02T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Mar 2027 Data)", date: "2027-04-13T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-04-28T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-05-07T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Apr 2027 Data)", date: "2027-05-12T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-06-04T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (May 2027 Data)", date: "2027-06-10T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-06-16T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-07-02T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Jun 2027 Data)", date: "2027-07-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-07-28T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-08-06T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Jul 2027 Data)", date: "2027-08-11T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-09-03T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Aug 2027 Data)", date: "2027-09-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision & SEP", date: "2027-09-15T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-10-01T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Sep 2027 Data)", date: "2027-10-14T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-10-27T14:00:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-11-05T08:30:00-04:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Oct 2027 Data)", date: "2027-11-10T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" },
  { title: "FOMC Interest Rate Decision", date: "2027-11-17T14:00:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "FEDFUNDS", source: "Federal Reserve" },
  { title: "Non-Farm Employment Change (NFP)", date: "2027-12-03T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "PAYEMS", source: "U.S. BLS" },
  { title: "US CPI Release (Nov 2027 Data)", date: "2027-12-10T08:30:00-05:00", impact: "High", previous: "-", forecast: "-", actual: null, fredId: "CPIAUCSL", source: "U.S. BLS" }
];

const FALLBACK_FRED_SERIES = {
  CPIAUCSL: { actual: "315.4", previous: "314.7", date: "2026-10-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-04", value: 312.1 }, { date: "2026-05", value: 312.6 }, { date: "2026-06", value: 313.0 }, { date: "2026-07", value: 313.5 }, { date: "2026-08", value: 314.0 }, { date: "2026-09", value: 314.7 }, { date: "2026-10", value: 315.4 }] },
  CPILFESL: { actual: "321.8", previous: "321.1", date: "2026-10-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-04", value: 318.9 }, { date: "2026-05", value: 319.4 }, { date: "2026-06", value: 319.9 }, { date: "2026-07", value: 320.3 }, { date: "2026-08", value: 320.7 }, { date: "2026-09", value: 321.1 }, { date: "2026-10", value: 321.8 }] },
  PCEPI: { actual: "125.1", previous: "124.8", date: "2026-10-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-04", value: 123.6 }, { date: "2026-05", value: 123.9 }, { date: "2026-06", value: 124.1 }, { date: "2026-07", value: 124.3 }, { date: "2026-08", value: 124.6 }, { date: "2026-09", value: 124.8 }, { date: "2026-10", value: 125.1 }] },
  PCEPILFE: { actual: "126.4", previous: "126.1", date: "2026-10-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-04", value: 124.9 }, { date: "2026-05", value: 125.2 }, { date: "2026-06", value: 125.5 }, { date: "2026-07", value: 125.7 }, { date: "2026-08", value: 125.9 }, { date: "2026-09", value: 126.1 }, { date: "2026-10", value: 126.4 }] },
  PPIACO: { actual: "256.2", previous: "255.6", date: "2026-10-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-04", value: 253.0 }, { date: "2026-05", value: 253.7 }, { date: "2026-06", value: 254.2 }, { date: "2026-07", value: 254.8 }, { date: "2026-08", value: 255.1 }, { date: "2026-09", value: 255.6 }, { date: "2026-10", value: 256.2 }] },
  UNRATE: { actual: "4.0", previous: "4.1", date: "2026-11-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-05", value: 4.0 }, { date: "2026-06", value: 4.1 }, { date: "2026-07", value: 4.2 }, { date: "2026-08", value: 4.1 }, { date: "2026-09", value: 4.0 }, { date: "2026-10", value: 4.1 }, { date: "2026-11", value: 4.0 }] },
  PAYEMS: { actual: "159120", previous: "158972", date: "2026-11-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-05", value: 158100 }, { date: "2026-06", value: 158280 }, { date: "2026-07", value: 158450 }, { date: "2026-08", value: 158620 }, { date: "2026-09", value: 158790 }, { date: "2026-10", value: 158972 }, { date: "2026-11", value: 159120 }] },
  ICSA: { actual: "218000", previous: "221000", date: "2026-12-03", status: "REFERENCE_BASELINE", history: [{ date: "W1", value: 226000 }, { date: "W2", value: 224000 }, { date: "W3", value: 219000 }, { date: "W4", value: 222000 }, { date: "W5", value: 221000 }, { date: "W6", value: 218000 }] },
  CCSA: { actual: "1870000", previous: "1865000", date: "2026-12-03", status: "REFERENCE_BASELINE", history: [{ date: "W1", value: 1852000 }, { date: "W2", value: 1858000 }, { date: "W3", value: 1861000 }, { date: "W4", value: 1865000 }, { date: "W5", value: 1870000 }] },
  GDP: { actual: "29350.0", previous: "29010.0", date: "2026-09-30", status: "REFERENCE_BASELINE", history: [{ date: "2025-Q4", value: 28320 }, { date: "2026-Q1", value: 28650 }, { date: "2026-Q2", value: 29010 }, { date: "2026-Q3", value: 29350 }] },
  DFII10: { actual: "2.05", previous: "2.02", date: "2026-12-07", status: "REFERENCE_BASELINE", history: [{ date: "D-6", value: 1.96 }, { date: "D-5", value: 1.98 }, { date: "D-4", value: 2.01 }, { date: "D-3", value: 1.99 }, { date: "D-2", value: 2.02 }, { date: "D-1", value: 2.05 }] },
  FEDFUNDS: { actual: "3.88", previous: "3.88", date: "2026-11-01", status: "REFERENCE_BASELINE", history: [{ date: "2026-06", value: 4.38 }, { date: "2026-07", value: 4.13 }, { date: "2026-09", value: 3.88 }, { date: "2026-11", value: 3.88 }] },
  WALCL: { actual: "6985000", previous: "7002000", date: "2026-12-02", status: "REFERENCE_BASELINE", history: [{ date: "W-5", value: 7060000 }, { date: "W-4", value: 7045000 }, { date: "W-3", value: 7025000 }, { date: "W-2", value: 7002000 }, { date: "W-1", value: 6985000 }] }
};

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 4500) {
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
  const json = await fetchJsonWithTimeout(url, { "User-Agent": "Mozilla/5.0" }, 4000);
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
    const json = await fetchJsonWithTimeout(url, {}, 4500);
    const obs = (json?.observations || []).filter((o) => o.value && o.value !== ".");
    if (obs.length === 0) return fallback;
    return {
      actual: obs[0].value,
      previous: obs[1] ? obs[1].value : null,
      date: obs[0].date,
      history: obs.slice(0, 8).reverse().map((o) => ({ date: o.date, value: Number(o.value) })),
      status: "FRED_LIVE_API"
    };
  } catch (e) {
    return fallback;
  }
}

async function fetchCalFeed(url, label) {
  try {
    const bustUrl = `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`;
    const data = await fetchJsonWithTimeout(
      bustUrl,
      {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Accept": "application/json"
      },
      4500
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
        source: label
      }));
  } catch (e) {
    return [];
  }
}

function normalizeEventKey(title, dateIso) {
  const day = String(dateIso || "").slice(0, 10);
  const cleanTitle = String(title || "")
    .toLowerCase()
    .replace(/—.*$/, "")
    .replace(/[^a-z0-9]/g, "");
  return `${day}_${cleanTitle}`;
}

function getWibStartOfTodayMs() {
  const now = new Date();
  const wibDateStr = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  return new Date(`${wibDateStr}T00:00:00+07:00`).getTime();
}

async function fetchUsCalendar(fredMap) {
  const [thisWeek, nextWeek] = await Promise.all([
    fetchCalFeed("https://nfs.faireconomy.media/ff_calendar_thisweek.json", "ForexFactory Live (This Week)"),
    fetchCalFeed("https://nfs.faireconomy.media/ff_calendar_nextweek.json", "ForexFactory Live (Next Week)")
  ]);

  const map = new Map();
  for (const item of SCHEDULE_DEC2026_TO_2027) {
    const key = normalizeEventKey(item.title, item.date);
    map.set(key, { ...item });
  }

  for (const liveItem of [...thisWeek, ...nextWeek]) {
    const key = normalizeEventKey(liveItem.title, liveItem.date);
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        date: liveItem.date || existing.date,
        impact: liveItem.impact || existing.impact,
        previous: liveItem.previous !== "-" ? liveItem.previous : existing.previous,
        forecast: liveItem.forecast !== "-" ? liveItem.forecast : existing.forecast,
        actual: liveItem.actual !== null ? liveItem.actual : existing.actual,
        source: liveItem.actual !== null ? `${liveItem.source} (LIVE ACTUAL)` : liveItem.source
      });
    } else {
      map.set(key, liveItem);
    }
  }

  const nowMs = Date.now();
  const startOfTodayWibMs = getWibStartOfTodayMs();

  const merged = Array.from(map.values()).map((ev) => {
    const evMs = new Date(ev.date).getTime();
    if (!ev.actual && ev.fredId && fredMap[ev.fredId] && !Number.isNaN(evMs) && evMs <= nowMs) {
      const fSeries = fredMap[ev.fredId];
      if (fSeries && fSeries.actual && fSeries.status === "FRED_LIVE_API") {
        return { ...ev, actual: `${fSeries.actual}`, source: `${ev.source} + FRED LIVE` };
      }
    }
    return ev;
  });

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

  const [
    xau, dxy, us02y, us10y, us30y, silver, wti, sp500, nasdaq, usdjpy,
    news,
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

  const calendar = await fetchUsCalendar(fredMap);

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
    fred: fredMap,
    calendar,
    news
  });
};
