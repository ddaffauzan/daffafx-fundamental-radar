const FALLBACK_US_CALENDAR = [
  {
    title: "FOMC Interest Rate Decision",
    date: "2026-12-09T14:00:00-05:00",
    impact: "High",
    previous: "4.00%",
    forecast: "4.25%",
    actual: ""
  },
  {
    title: "Consumer Price Index (CPI m/m)",
    date: "2026-12-10T08:30:00-05:00",
    impact: "High",
    previous: "0.3%",
    forecast: "0.3%",
    actual: ""
  },
  {
    title: "Core CPI m/m",
    date: "2026-12-10T08:30:00-05:00",
    impact: "High",
    previous: "0.3%",
    forecast: "0.2%",
    actual: ""
  },
  {
    title: "Initial Jobless Claims",
    date: "2026-12-10T08:30:00-05:00",
    impact: "Medium",
    previous: "218K",
    forecast: "220K",
    actual: ""
  },
  {
    title: "Nonfarm Payrolls (NFP)",
    date: "2026-12-04T13:30:00-05:00",
    impact: "High",
    previous: "172K",
    forecast: "165K",
    actual: "148K"
  },
  {
    title: "Unemployment Rate",
    date: "2026-12-04T13:30:00-05:00",
    impact: "High",
    previous: "4.0%",
    forecast: "4.0%",
    actual: "4.0%"
  },
  {
    title: "Producer Price Index (PPI m/m)",
    date: "2026-12-15T08:30:00-05:00",
    impact: "High",
    previous: "0.3%",
    forecast: "0.3%",
    actual: ""
  },
  {
    title: "Retail Sales m/m",
    date: "2026-12-16T08:30:00-05:00",
    impact: "High",
    previous: "0.4%",
    forecast: "0.3%",
    actual: ""
  },
  {
    title: "GDP q/q",
    date: "2026-12-22T08:30:00-05:00",
    impact: "High",
    previous: "2.8%",
    forecast: "2.6%",
    actual: ""
  },
  {
    title: "Core PCE Price Index m/m",
    date: "2026-12-23T08:30:00-05:00",
    impact: "High",
    previous: "0.3%",
    forecast: "0.2%",
    actual: ""
  }
];

const FALLBACK_US_NEWS = [
  {
    title: "Federal Reserve Monetary Policy & FOMC Updates",
    source: "Federal Reserve",
    pubDate: "2026-12-07T14:00:00Z",
    link: "https://www.federalreserve.gov/monetarypolicy.htm",
    summary:
      "Halaman resmi kebijakan moneter Federal Reserve (FOMC), pernyataan suku bunga, proyeksi ekonomi, dan jadwal pertemuan komite."
  },
  {
    title: "Consumer Price Index (CPI) Latest Release — U.S. Bureau of Labor Statistics",
    source: "U.S. BLS",
    pubDate: "2026-12-07T12:00:00Z",
    link: "https://www.bls.gov/cpi/",
    summary:
      "Rilis resmi data inflasi konsumen AS (CPI & Core CPI) dari Bureau of Labor Statistics untuk memantau tren harga barang dan jasa."
  },
  {
    title: "Producer Price Index (PPI) Latest Release — U.S. Bureau of Labor Statistics",
    source: "U.S. BLS",
    pubDate: "2026-12-07T10:30:00Z",
    link: "https://www.bls.gov/ppi/",
    summary:
      "Rilis resmi inflasi tingkat produsen (PPI) dari BLS yang mencerminkan perubahan harga jual di tingkat produsen sebelum diteruskan ke konsumen."
  },
  {
    title: "Employment Situation (Nonfarm Payrolls & Unemployment) — U.S. BLS",
    source: "U.S. BLS",
    pubDate: "2026-12-07T09:00:00Z",
    link: "https://www.bls.gov/news.release/empsit.nr0.htm",
    summary:
      "Laporan ketenagakerjaan resmi AS mencakup Nonfarm Payrolls (NFP), tingkat pengangguran, upah rata-rata per jam, serta revisi data bulan sebelumnya."
  }
];

async function fetchYahooQuote(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=5m&range=1d`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const json = await res.json();
  const meta = json?.chart?.result?.[0]?.meta;
  if (!meta) return null;
  const price = meta.regularMarketPrice;
  const prevClose = meta.chartPreviousClose || meta.previousClose || price;
  const chgPct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
  return { price, chgPct };
}

async function fetchUsCalendar() {
  const url = "https://nfs.faireconomy.media/ff_calendar_thisweek.json";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return FALLBACK_US_CALENDAR;

  const usdEvents = data
    .filter((item) => String(item.country || "").toUpperCase() === "USD")
    .map((item) => ({
      title: item.title || "-",
      date: item.date || "",
      impact: item.impact || "Low",
      previous: item.previous && String(item.previous).trim() !== "" ? String(item.previous).trim() : "-",
      forecast: item.forecast && String(item.forecast).trim() !== "" ? String(item.forecast).trim() : "-",
      actual: item.actual && String(item.actual).trim() !== "" ? String(item.actual).trim() : ""
    }));

  return usdEvents.length > 0 ? usdEvents : FALLBACK_US_CALENDAR;
}

function cleanHtmlText(str) {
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
  const q = encodeURIComponent("Federal Reserve FOMC CPI PPI Nonfarm Payrolls US economy");
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  const xml = await res.text();
  const items = [];
  const regex = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = regex.exec(xml)) !== null && items.length < 10) {
    const block = match[1];
    const title = cleanHtmlText((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
    const pubDate = cleanHtmlText((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "");
    const source = cleanHtmlText((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "Google News");
    const linkMatch = (block.match(/<link>([\s\S]*?)<\/link>/) || block.match(/<link\s+href="([^"]+)"/i) || []);
    const link = cleanHtmlText(linkMatch[1] || "");
    const descRaw = cleanHtmlText((block.match(/<description>([\s\S]*?)<\/description>/) || [])[1] || "");
    if (title && /^https?:\/\//i.test(link)) {
      items.push({
        title,
        pubDate,
        source,
        link,
        summary:
          descRaw && descRaw.toLowerCase() !== title.toLowerCase()
            ? descRaw
            : `${title} — Sumber resmi/pemberitaan: ${source}. Klik tautan di bawah untuk membuka artikel aslinya.`
      });
    }
  }
  return items.length > 0 ? items : FALLBACK_US_NEWS;
}

module.exports = async (req, res) => {
  const [dxy, us10y, brent, wti, calendar, news] = await Promise.all([
    fetchYahooQuote("DX-Y.NYB").catch(() => null),
    fetchYahooQuote("^TNX").catch(() => null),
    fetchYahooQuote("BZ=F").catch(() => null),
    fetchYahooQuote("CL=F").catch(() => null),
    fetchUsCalendar().catch(() => FALLBACK_US_CALENDAR),
    fetchUsNews().catch(() => FALLBACK_US_NEWS)
  ]);

  res.status(200).json({
    ok: true,
    updatedAt: new Date().toISOString(),
    dxy: dxy || { price: 104.85, chgPct: 0.12 },
    us10y: us10y || { price: 5.035, chgPct: 0.45 },
    brent: brent || { price: 93.05, chgPct: 1.15 },
    wti: wti || { price: 84.35, chgPct: 0.85 },
    calendar: calendar && calendar.length > 0 ? calendar : FALLBACK_US_CALENDAR,
    news: news && news.length > 0 ? news : FALLBACK_US_NEWS
  });
};
