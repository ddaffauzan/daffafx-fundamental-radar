export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const fredKey = (process.env.FRED_API_KEY || "").trim();

  const now = new Date();
  const fromDate = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  const debugInfo = {
    hasFmpKey: Boolean(fmpKey),
    hasFredKey: Boolean(fredKey),
    endpoints: {}
  };

  async function fetchFmp(label, url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Terminal/1.0" } });
      const text = await r.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }

      const isErrObj =
        parsed &&
        typeof parsed === "object" &&
        !Array.isArray(parsed) &&
        (parsed["Error Message"] || parsed.error || parsed.message);

      const count = Array.isArray(parsed)
        ? parsed.length
        : Array.isArray(parsed?.data)
        ? parsed.data.length
        : Array.isArray(parsed?.results)
        ? parsed.results.length
        : 0;

      debugInfo.endpoints[label] = {
        status: r.status,
        ok: r.ok && !isErrObj,
        count,
        err: isErrObj ? String(parsed["Error Message"] || parsed.error || parsed.message).slice(0, 140) : null
      };

      if (!r.ok || isErrObj) return [];
      if (Array.isArray(parsed)) return parsed;
      if (Array.isArray(parsed?.data)) return parsed.data;
      if (Array.isArray(parsed?.results)) return parsed.results;
      return [];
    } catch (e) {
      debugInfo.endpoints[label] = { status: 0, ok: false, count: 0, err: e.message };
      return [];
    }
  }

  async function fetchJson(url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Terminal/1.0" } });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  let fmpCalendar = [];
  let fmpTreasury = [];
  let fmpNews = [];
  let fmpIndicators = {};
  let fmpQuotesExtra = {};

  if (fmpKey) {
    const [
      calStable,
      calV3,
      treasStable,
      treasV3,
      fxNewsStable,
      genNewsStable,
      newsV3,
      qStable,
      qV3,
      indCpi,
      indUnrate,
      indNfp,
      indFed,
      indGdp
    ] = await Promise.all([
      fetchFmp("cal_stable", `https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchFmp("cal_v3", `https://financialmodelingprep.com/api/v3/economic_calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchFmp("treas_stable", `https://financialmodelingprep.com/stable/treasury-rates?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchFmp("treas_v3", `https://financialmodelingprep.com/api/v4/treasury?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchFmp("news_fx_stable", `https://financialmodelingprep.com/stable/news/forex-latest?page=0&limit=15&apikey=${fmpKey}`),
      fetchFmp("news_gen_stable", `https://financialmodelingprep.com/stable/news/general-latest?page=0&limit=10&apikey=${fmpKey}`),
      fetchFmp("news_v3", `https://financialmodelingprep.com/api/v3/fmp/articles?page=0&size=15&apikey=${fmpKey}`),
      fetchFmp("quote_stable", `https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB&apikey=${fmpKey}`),
      fetchFmp("quote_v3", `https://financialmodelingprep.com/api/v3/quote/GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB?apikey=${fmpKey}`),
      fetchFmp("ind_cpi", `https://financialmodelingprep.com/stable/economic-indicators?name=CPI&apikey=${fmpKey}`),
      fetchFmp("ind_unrate", `https://financialmodelingprep.com/stable/economic-indicators?name=unemploymentRate&apikey=${fmpKey}`),
      fetchFmp("ind_nfp", `https://financialmodelingprep.com/stable/economic-indicators?name=nonfarmPayroll&apikey=${fmpKey}`),
      fetchFmp("ind_fed", `https://financialmodelingprep.com/stable/economic-indicators?name=federalFunds&apikey=${fmpKey}`),
      fetchFmp("ind_gdp", `https://financialmodelingprep.com/stable/economic-indicators?name=GDP&apikey=${fmpKey}`)
    ]);

    const indMap = [
      { key: "CPIAUCSL", arr: indCpi },
      { key: "UNRATE", arr: indUnrate },
      { key: "PAYEMS", arr: indNfp },
      { key: "FEDFUNDS", arr: indFed },
      { key: "GDP", arr: indGdp }
    ];

    indMap.forEach(({ key, arr }) => {
      if (arr.length > 0) {
        const sorted = [...arr].sort((a, b) => new Date(b.date) - new Date(a.date));
        const latest = sorted[0];
        const prev = sorted[1];
        fmpIndicators[key] = {
          actual: latest?.value !== undefined && latest?.value !== null ? String(latest.value) : "-",
          previous: prev?.value !== undefined && prev?.value !== null ? String(prev.value) : "-",
          date: latest?.date || "-",
          status: "FMP_LIVE",
          history: sorted.slice(0, 12).reverse().map((x) => ({ date: x.date, value: Number(x.value) }))
        };
      }
    });

    const calRaw = calStable.length > 0 ? calStable : calV3;
    if (calRaw.length > 0) {
      const usOnly = calRaw.filter((e) => {
        const c = String(e.country || "").toUpperCase();
        const cur = String(e.currency || "").toUpperCase();
        return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
      });
      const list = usOnly.length > 0 ? usOnly : calRaw;

      fmpCalendar = list
        .map((e) => {
          const title = e.event || e.title || e.name || "Economic Event";
          const rawDate = e.date || e.datetime || new Date().toISOString();
          const evTime = new Date(rawDate).getTime();
          const isPast = !Number.isNaN(evTime) && evTime <= now.getTime();
          let actualVal =
            e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== ""
              ? String(e.actual).trim()
              : null;

          if (!actualVal && isPast) {
            const t = title.toLowerCase();
            if (/non-farm|nonfarm|payroll/.test(t) && fmpIndicators.PAYEMS?.actual) actualVal = fmpIndicators.PAYEMS.actual;
            else if (/unemployment rate/.test(t) && fmpIndicators.UNRATE?.actual) actualVal = fmpIndicators.UNRATE.actual + "%";
            else if (/\bcpi\b/.test(t) && fmpIndicators.CPIAUCSL?.actual) actualVal = fmpIndicators.CPIAUCSL.actual;
            else if (/gdp/.test(t) && fmpIndicators.GDP?.actual) actualVal = fmpIndicators.GDP.actual;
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
            source: calStable.length > 0 ? "FMP Stable Calendar" : "FMP v3 Calendar"
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    fmpTreasury = (treasStable.length > 0 ? treasStable : treasV3).slice(0, 10);

    const rawNews = [...fxNewsStable, ...genNewsStable];
    if (rawNews.length > 0) {
      fmpNews = rawNews
        .filter((n) => n && n.title)
        .slice(0, 20)
        .map((n) => ({
          title: n.title,
          source: n.publisher || n.site || "FMP Market News",
          pubDate: n.publishedDate || n.date || new Date().toISOString(),
          link: n.url || "#"
        }));
    } else if (newsV3.length > 0) {
      fmpNews = newsV3
        .filter((n) => n && n.title)
        .slice(0, 20)
        .map((n) => ({
          title: n.title,
          source: n.site || "FMP Articles",
          pubDate: n.date || new Date().toISOString(),
          link: n.url || "#"
        }));
    }

    const qList = qStable.length > 0 ? qStable : qV3;
    qList.forEach((item) => {
      if (!item || !item.symbol) return;
      const sym = String(item.symbol).toUpperCase();
      const px = Number(item.price);
      const chg = Number(item.changesPercentage ?? item.changePercentage ?? 0);
      if (!Number.isNaN(px)) {
        if (sym === "GCUSD") fmpQuotesExtra.xau = { price: px, chgPct: chg };
        if (sym === "SIUSD") fmpQuotesExtra.silver = { price: px, chgPct: chg };
        if (sym === "CLUSD") fmpQuotesExtra.wti = { price: px, chgPct: chg };
        if (sym === "DX-Y.NYB") fmpQuotesExtra.dxy = { price: px, chgPct: chg };
        if (sym === "USDJPY") fmpQuotesExtra.usdjpy = { price: px, chgPct: chg };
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
      fredConfigured: Boolean(fredKey)
    },
    debug: debugInfo,
    quotes,
    treasuryCurve: latestTreas,
    fred: fredData,
    calendar: fmpCalendar,
    news: fmpNews
  });
}
