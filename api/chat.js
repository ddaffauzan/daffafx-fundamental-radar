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

function normalizeCalendar(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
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

async function fetchFreshLive() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const now = new Date();
  const from = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);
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
  res.setHeader("Cache-Control", "no-store");
  const now = Date.now();

  if (memCache.payload && now - memCache.ts < 3000) {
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
