export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = process.env.FMP_API_KEY || "";
  const fredKey = process.env.FRED_API_KEY || "";

  const now = new Date();
  const fromDate = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJson(url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Terminal/1.0" } });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  // 1. Ambil semua data dari FMP secara paralel
  let fmpCalendar = [];
  let fmpTreasury = [];
  let fmpNews = [];
  let fmpIndicators = {};

  if (fmpKey) {
    const indNames = [
      { key: "GDP", fmp: "GDP" },
      { key: "CPIAUCSL", fmp: "CPI" },
      { key: "UNRATE", fmp: "unemploymentRate" },
      { key: "PAYEMS", fmp: "nonfarmPayroll" },
      { key: "FEDFUNDS", fmp: "federalFunds" },
      { key: "ICSA", fmp: "initialClaims" },
      { key: "RETAIL", fmp: "retailSales" },
      { key: "INDPRO", fmp: "industrialProduction" },
      { key: "DURABLE", fmp: "durableGoods" },
      { key: "HOUSING", fmp: "housingStarts" },
      { key: "SENTIMENT", fmp: "consumerSentiment" }
    ];

    const [calRaw, treasRaw, fxNewsRaw, genNewsRaw, ...indResults] = await Promise.all([
      fetchJson(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/treasury-rates?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=15&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/news/general-latest?page=0&limit=10&apikey=${fmpKey}`),
      ...indNames.map((item) =>
        fetchJson(`https://financialmodelingprep.com/stable/economic-indicators?name=${item.fmp}&apikey=${fmpKey}`)
      )
    ]);

    // Filter kalender khusus US
    if (Array.isArray(calRaw)) {
      fmpCalendar = calRaw
        .filter((e) => String(e.country || e.currency || "").toUpperCase() === "US" || String(e.currency || "").toUpperCase() === "USD")
        .map((e) => ({
          date: e.date,
          title: e.event || e.title || "US Event",
          impact: e.impact || "Medium",
          previous: e.previous !== null && e.previous !== undefined ? String(e.previous) : "-",
          forecast: e.estimate !== null && e.estimate !== undefined ? String(e.estimate) : "-",
          actual: e.actual !== null && e.actual !== undefined ? String(e.actual) : null,
          source: "FMP Economic Calendar"
        }))
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    // Treasury Rates Kurva Lengkap
    if (Array.isArray(treasRaw)) {
      fmpTreasury = treasRaw.slice(0, 10);
    }

    // Gabungkan Forex News & General Macro News dari FMP
    const combinedNews = [
      ...(Array.isArray(fxNewsRaw) ? fxNewsRaw : []),
      ...(Array.isArray(genNewsRaw) ? genNewsRaw : [])
    ];
    fmpNews = combinedNews
      .filter((n) => n && n.title)
      .slice(0, 20)
      .map((n) => ({
        title: n.title,
        source: n.publisher || n.site || "FMP Market News",
        pubDate: n.publishedDate || new Date().toISOString(),
        link: n.url || "#"
      }));

    // Simpan indikator ekonomi dari FMP
    indNames.forEach((item, idx) => {
      const arr = indResults[idx];
      if (Array.isArray(arr) && arr.length > 0) {
        const sorted = [...arr].sort((a, b) => new Date(b.date) - new Date(a.date));
        const latest = sorted[0];
        const prev = sorted[1];
        fmpIndicators[item.key] = {
          actual: latest?.value !== undefined ? String(latest.value) : "-",
          previous: prev?.value !== undefined ? String(prev.value) : "-",
          date: latest?.date || "-",
          status: "FMP_LIVE",
          history: sorted.slice(0, 12).reverse().map((x) => ({ date: x.date, value: Number(x.value) }))
        };
      }
    });
  }

  // 2. Fallback / Pelengkap dari FRED API jika tersedia
  const fredSeriesIds = ["CPIAUCSL", "CPILFESL", "PCEPI", "PCEPILFE", "PPIACO", "PAYEMS", "UNRATE", "ICSA", "CCSA", "FEDFUNDS", "DFII10", "GDP", "WALCL"];
  const fredData = { ...fmpIndicators };

  if (fredKey) {
    const fredResults = await Promise.all(
      fredSeriesIds.map((id) =>
        fetchJson(`https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${fredKey}&file_type=json&sort_order=desc&limit=12`)
      )
    );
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
  }

  // 3. Quote Live XAU, DXY, WTI, & Treasury Yield dari FMP Treasury
  const latestTreas = fmpTreasury[0] || {};
  const prevTreas = fmpTreasury[1] || latestTreas;
  const calcChg = (cur, prv) => (cur && prv ? ((Number(cur) - Number(prv)) / Number(prv)) * 100 : 0);

  const quotes = {
    us02y: latestTreas.year2 ? { price: Number(latestTreas.year2), chgPct: calcChg(latestTreas.year2, prevTreas.year2), spark: [...fmpTreasury].reverse().map((t) => ({ value: Number(t.year2) })) } : null,
    us10y: latestTreas.year10 ? { price: Number(latestTreas.year10), chgPct: calcChg(latestTreas.year10, prevTreas.year10), spark: [...fmpTreasury].reverse().map((t) => ({ value: Number(t.year10) })) } : null,
    us30y: latestTreas.year30 ? { price: Number(latestTreas.year30), chgPct: calcChg(latestTreas.year30, prevTreas.year30) } : null
  };

  return res.status(200).json({
    ok: true,
    apiStatus: {
      marketFeed: Boolean(fmpKey),
      fmpConfigured: Boolean(fmpKey),
      fredConfigured: Boolean(fredKey)
    },
    quotes,
    treasuryCurve: latestTreas,
    fred: fredData,
    calendar: fmpCalendar,
    news: fmpNews
  });
}
