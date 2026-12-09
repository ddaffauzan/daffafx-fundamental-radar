let memCache = { payload: null, ts: 0 };

async function fetchTimeout(url, ms = 2500) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ac.signal,
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 DAFFAFX-Terminal/1.0" }
    });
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

function normalizeCalendar(rawList, fallbackSource) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => {
      const c = String(item?.country || "").toUpperCase();
      return !c || c === "US" || c === "USD";
    })
    .map((item) => ({
      date: item.date || item.datetime || "",
      title: item.event || item.title || "US Event",
      impact: item.impact || "Medium",
      previous: item.previous ?? item.prev ?? "-",
      forecast: item.estimate ?? item.forecast ?? item.consensus ?? "-",
      actual: extractActualValue(item),
      source: item.source || fallbackSource
    }));
}

async function fetchFreshLive() {
  const FMP_KEY = process.env.FMP_API_KEY || "";
  const now = new Date();
  const from = new Date(now.getTime() - 4 * 86400000).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);

  const [goldRes, fmpRes, ffRes] = await Promise.allSettled([
    fetchTimeout("https://data-asg.goldprice.org/dbXRates/USD", 2200),
    FMP_KEY
      ? fetchTimeout(
          `https://financialmodelingprep.com/api/v3/economic_calendar?from=${from}&to=${to}&apikey=${FMP_KEY}`,
          2500
        )
      : Promise.resolve([]),
    fetchTimeout("https://nfs.faireconomy.media/ff_calendar_thisweek.json", 2200)
  ]);

  const quotes = {};
  if (goldRes.status === "fulfilled" && goldRes.value?.items?.[0]?.xauPrice) {
    quotes.xau = {
      price: Number(goldRes.value.items[0].xauPrice),
      chgPct: Number(goldRes.value.items[0].pcXau || 0)
    };
  }

  const ffList = ffRes.status === "fulfilled" ? normalizeCalendar(ffRes.value, "ForexFactory Live Feed") : [];
  const fmpList = fmpRes.status === "fulfilled" ? normalizeCalendar(fmpRes.value, "FMP Economic Calendar") : [];

  const map = new Map();
  const makeKey = (ev) => {
    const d = new Date(ev.date);
    const bucket = Number.isNaN(d.getTime()) ? String(ev.date || "").slice(0, 13) : d.toISOString().slice(0, 13);
    return `${bucket}_${String(ev.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  };

  for (const item of [...ffList, ...fmpList]) {
    const k = makeKey(item);
    const prev = map.get(k);
    if (!prev) {
      map.set(k, item);
    } else {
      map.set(k, {
        ...prev,
        ...item,
        previous: item.previous && item.previous !== "-" ? item.previous : prev.previous,
        forecast: item.forecast && item.forecast !== "-" ? item.forecast : prev.forecast,
        actual: extractActualValue(item) || extractActualValue(prev)
      });
    }
  }

  const calendarLive = Array.from(map.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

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

  if (!force && memCache.payload && now - memCache.ts < 1200) {
    return res.status(200).json(memCache.payload);
  }

  try {
    const fresh = await fetchFreshLive();
    if ((!fresh.calendarLive || fresh.calendarLive.length === 0) && memCache.payload?.calendarLive) {
      fresh.calendarLive = memCache.payload.calendarLive;
    }
    memCache = { payload: fresh, ts: Date.now() };
    return res.status(200).json(fresh);
  } catch (err) {
    if (memCache.payload) return res.status(200).json(memCache.payload);
    return res.status(200).json({ ok: false, error: err.message, quotes: {}, calendarLive: [] });
  }
}
