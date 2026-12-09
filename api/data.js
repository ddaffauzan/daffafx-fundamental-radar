let dataCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 4500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const now = Date.now();

  if (dataCache.payload && now - dataCache.ts < 12000) {
    return res.status(200).json(dataCache.payload);
  }

  const FMP_KEY = process.env.FMP_API_KEY || "";
  const FRED_KEY = process.env.FRED_API_KEY || "";

  const from = new Date(now - 2 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now + 7 * 86400000).toISOString().slice(0, 10);

  const fredIds = ["DFII10", "FEDFUNDS", "CPIAUCSL", "PCEPILFE", "UNRATE", "ICSA", "WALCL"];

  const [goldRes, calRes, ...fredResults] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 3500),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          4500
        )
      : Promise.resolve([]),
    ...fredIds.map((id) =>
      FRED_KEY
        ? fetchTimeout(
            `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${FRED_KEY}&file_type=json&sort_order=desc&limit=10`,
            4500
          )
        : Promise.resolve(null)
    )
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  let calendar = [];
  if (calRes.status === "fulfilled" && Array.isArray(calRes.value)) {
    calendar = calRes.value
      .filter((item) => !item.country || item.country === "US" || item.country === "USD")
      .map((item) => {
        const act = item.actual;
        const hasAct =
          act !== null &&
          act !== undefined &&
          String(act).trim() !== "" &&
          String(act).trim() !== "-" &&
          String(act).trim().toUpperCase() !== "WAIT";

        return {
          date: item.date || item.datetime || "",
          title: item.event || item.title || "US Event",
          impact: item.impact || "Medium",
          previous: item.previous ?? "-",
          forecast: item.estimate ?? item.forecast ?? "-",
          actual: hasAct ? String(act) : null,
          source: "FMP Economic Calendar"
        };
      });
  }

  const fred = {};
  fredIds.forEach((id, idx) => {
    const r = fredResults[idx];
    if (r && r.status === "fulfilled" && Array.isArray(r.value?.observations)) {
      const valid = r.value.observations.filter((o) => o.value && o.value !== ".");
      if (valid[0]) {
        fred[id] = {
          actual: valid[0].value,
          previous: valid[1]?.value || "-",
          date: valid[0].date,
          history: valid
            .slice(0, 8)
            .reverse()
            .map((o) => ({ date: o.date, value: Number(o.value) }))
        };
      }
    }
  });

  const payload = {
    ok: true,
    timestamp: Date.now(),
    apiStatus: {
      fmpConfigured: Boolean(FMP_KEY),
      fredConfigured: Boolean(FRED_KEY),
      marketFeed: true
    },
    quotes,
    calendar,
    fred,
    news: dataCache.payload?.news || []
  };

  dataCache = { payload, ts: Date.now() };
  return res.status(200).json(payload);
}
