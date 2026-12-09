let memCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 4000) {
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

function extractActualValue(item) {
  const candidates = [
    item?.actual,
    item?.actualValue,
    item?.actual_value,
    item?.result,
    item?.value
  ];
  for (const val of candidates) {
    if (val === null || val === undefined) continue;
    const str = String(val).trim();
    if (str !== "" && str !== "-" && str.toUpperCase() !== "WAIT" && str.toUpperCase() !== "NULL") {
      return str;
    }
  }
  return null;
}

function normalizeCalendar(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => !item.country || item.country === "US" || item.country === "USD")
    .map((item) => {
      const actualVal = extractActualValue(item);
      return {
        date: item.date || item.datetime || "",
        title: item.event || item.title || "US Event",
        impact: item.impact || "Medium",
        previous: item.previous ?? item.prev ?? "-",
        forecast: item.estimate ?? item.forecast ?? item.consensus ?? "-",
        actual: actualVal,
        source: item.source || "FMP Economic Calendar"
      };
    });
}

async function fetchFreshLive() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const now = new Date();
  const from = new Date(now.getTime() - 4 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const [goldRes, calRes] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 3500),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          4500
        )
      : Promise.resolve([])
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  const calendarLive =
    calRes.status === "fulfilled" ? normalizeCalendar(calRes.value) : [];

  return {
    ok: true,
    timestamp: Date.now(),
    quotes,
    calendarLive
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const now = Date.now();
  const force = req.query?.force === "1";

  if (!force && memCache.payload && now - memCache.ts < 2000) {
    return res.status(200).json(memCache.payload);
  }

  try {
    const fresh = await fetchFreshLive();
    memCache = { payload: fresh, ts: Date.now() };
    return res.status(200).json(fresh);
  } catch (err) {
    if (memCache.payload) return res.status(200).json(memCache.payload);
    return res.status(200).json({ ok: false, error: err.message, quotes: {}, calendarLive: [] });
  }
}
