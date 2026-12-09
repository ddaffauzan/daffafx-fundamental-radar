export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = process.env.FMP_API_KEY || "";
  const fredKey = process.env.FRED_API_KEY || "";

  const now = new Date();
  const fromDate = new Date(now.getTime() - 21 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJson(url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Terminal/1.0" } });
      if (!r.ok) return null;
      const json = await r.json();
      if (json && typeof json === "object" && !Array.isArray(json) && (json["Error Message"] || json.error)) {
        return null;
      }
      return json;
    } catch {
      return null;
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

  let fmpCalendar = [];
  let fmpTreasury = [];
  let fmpNews = [];
  let fmpIndicators = {};
  let fmpQuotesExtra = {};
  let debugNotes = [];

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

    const [calStable, calV3, treasStable, fxNewsStable, genNewsStable, qFx, qCom, ...indResults] = await Promise.all([
      fetchJson(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/api/v3/economic_calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/treasury-rates?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=15&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/news/general-latest?page=0&limit=10&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=USDJPY,DX-Y.NYB&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD&apikey=${fmpKey}`),
      ...indNames.map((item) =>
        fetchJson(`https://financialmodelingprep.com/stable/economic-indicators?name=${item.fmp}&apikey=${fmpKey}`)
      )
    ]);

    indNames.forEach((item, idx) => {
      const arr = extractArray(indResults[idx]);
      if (arr.length > 0) {
        const sorted = [...arr].sort((a, b) => new Date(b.date) - new Date(a.date));
        const latest = sorted[0];
        const prev = sorted[1];
        fmpIndicators[item.key] = {
          actual: latest?.value !== undefined && latest?.value !== null ? String(latest.value) : "-",
          previous: prev?.value !== undefined && prev?.value !== null ? String(prev.value) : "-",
          date: latest?.date || "-",
          status: "FMP_LIVE",
          history: sorted.slice(0, 12).reverse().map((x) => ({ date: x.date, value: Number(x.value) }))
        };
      }
    });

    const calArr = extractArray(calStable).length > 0 ? extractArray(calStable) : extractArray(calV3);
    if (calArr.length > 0) {
      const usOnly = calArr.filter((e) => {
        const c = String(e.country || "").toUpperCase();
        const cur = String(e.currency || "").toUpperCase();
        return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
      });
      const sourceList = usOnly.length > 0 ? usOnly : calArr;

      fmpCalendar = sourceList
        .map((e) => {
          const title = e.event || e.title || e.name || "Economic Event";
          const rawDate = e.date || e.datetime || new Date().toISOString();
          const evTime = new Date(rawDate).getTime();
          const isPast = !Number.isNaN(evTime) && evTime <= now.getTime();
          let actualVal = e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== ""
            ? String(e.actual).trim()
            : null;

          if (!actualVal && isPast) {
            const t = title.toLowerCase();
            if (/non-farm|nonfarm|payroll/.test(t) && fmpIndicators.PAYEMS?.actual) actualVal = fmpIndicators.PAYEMS.actual;
            else if (/unemployment rate/.test(t) && fmpIndicators.UNRATE?.actual) actualVal = fmpIndicators.UNRATE.actual + "%";
            else if (/initial jobless/.test(t) && fmpIndicators.ICSA?.actual) actualVal = fmpIndicators.ICSA.actual;
            else if (/\bcpi\b/.test(t) && fmpIndicators.CPIAUCSL?.actual) actualVal = fmpIndicators.CPIAUCSL.actual;
            else if (/gdp/.test(t) && fmpIndicators.GDP?.actual) actualVal = fmpIndicators.GDP.actual;
            else if (/retail sales/.test(t) && fmpIndicators.RETAIL?.actual) actualVal = fmpIndicators.RETAIL.actual;
            else if (/industrial production/.test(t) && fmpIndicators.INDPRO?.actual) actualVal = fmpIndicators.INDPRO.actual;
            else if (/durable goods/.test(t) && fmpIndicators.DURABLE?.actual) actualVal = fmpIndicators.DURABLE.actual;
            else if (/housing starts/.test(t) && fmpIndicators.HOUSING?.actual) actualVal = fmpIndicators.HOUSING.actual;
            else if (/sentiment|confidence/.test(t) && fmpIndicators.SENTIMENT?.actual) actualVal = fmpIndicators.SENTIMENT.actual;
            else if (/fed.*rate|fomc.*rate/.test(t) && fmpIndicators.FEDFUNDS?.actual) actualVal = fmpIndicators.FEDFUNDS.actual + "%";
            else if (e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" && (e.estimate === null || e.estimate === undefined)) {
              actualVal = "RELEASED";
            }
          }

          return {
            date: rawDate,
            title,
            impact: e.impact || "Medium",
            previous: e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" ? String(e.previous) : "-",
            forecast: e.estimate !== null && e.estimate !== undefined && String(e.estimate).trim() !== "" ? String(e.estimate) : "-",
            actual: actualVal,
            source: "FMP Economic Calendar"
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    } else {
      debugNotes.push("Calendar FMP kosong/terbatas pada plan saat ini");
    }

    fmpTreasury = extractArray(treasStable).slice(0, 10);

    const combinedNews = [
      ...extractArray(fxNewsStable),
      ...extractArray(genNewsStable)
    ];
    fmpNews = combinedNews
      .filter((n) => n && n.title)
      .slice(0, 20)
      .map((n) => ({
        title: n.title,
        source: n.publisher || n.site || "FMP Market News",
        pubDate: n.publishedDate || n.date || new Date().toISOString(),
        link: n.url || "#"
      }));

    const allQ = [...extractArray(qFx), ...extractArray(qCom)];
    allQ.forEach((item) => {
      if (!item || !item.symbol) return;
      const sym = String(item.symbol).toUpperCase();
      const mapped = {
        price: Number(item.price),
        chgPct: Number(item.changesPercentage || item.changePercentage || 0)
      };
      if (!Number.isNaN(mapped.price)) {
        if (sym === "GCUSD") fmpQuotesExtra.xau = mapped;
        if (sym === "SIUSD") fmpQuotesExtra.silver = mapped;
        if (sym === "CLUSD") fmpQuotesExtra.wti = mapped;
        if (sym === "DX-Y.NYB") fmpQuotesExtra.dxy = mapped;
        if (sym === "USDJPY") fmpQuotesExtra.usdjpy = mapped;
      }
    });
  }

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

  const latestTreas = fmpTreasury[0] || {};
  const prevTreas = fmpTreasury[1] || latestTreas;
  const calcChg = (cur, prv) => (cur && prv ? ((Number(cur) - Number(prv)) / Number(prv)) * 100 : 0);

  const quotes = {
    ...fmpQuotesExtra,
    us02y: latestTreas.year2 ? { price: Number(latestTreas.year2), chgPct: calcChg(latestTreas.year2, prevTreas.year2), spark: [...fmpTreasury].reverse().map((t) => ({ value: Number(t.year2) })) } : null,
    us10y: latestTreas.year10 ? { price: Number(latestTreas.year10), chgPct: calcChg(latestTreas.year10, prevTreas.year10), spark: [...fmpTreasury].reverse().map((t) => ({ value: Number(t.year10) })) } : null,
    us30y: latestTreas.year30 ? { price: Number(latestTreas.year30), chgPct: calcChg(latestTreas.year30, prevTreas.year30) } : null
  };

  return res.status(200).json({
    ok: true,
    apiStatus: {
      marketFeed: Boolean(fmpKey),
      fmpConfigured: Boolean(fmpKey),
      fredConfigured: Boolean(fredKey),
      notes: debugNotes
    },
    quotes,
    treasuryCurve: latestTreas,
    fred: fredData,
    calendar: fmpCalendar,
    news: fmpNews
  });
}
