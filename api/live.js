export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const now = new Date();
  const fromDate = new Date(now.getTime() - 14 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 21 * 86400000).toISOString().slice(0, 10);

  async function fetchJsonSafe(url) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      const r = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "application/json, text/plain, */*"
        }
      });
      clearTimeout(timer);
      if (!r.ok) return null;
      const data = await r.json();
      if (data && typeof data === "object" && !Array.isArray(data) && (data["Error Message"] || data.error)) {
        return null;
      }
      return data;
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

  function normalizeEventDate(rawDate) {
    if (!rawDate) return now.toISOString();
    const d = new Date(String(rawDate).trim());
    return Number.isNaN(d.getTime()) ? now.toISOString() : d.toISOString();
  }

  const [fmpCalStable, fmpCalV3, ffThisWeek, ffNextWeek, fmpQuotesRaw] = await Promise.all([
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/api/v3/economic_calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`)
      : Promise.resolve(null),
    fetchJsonSafe("https://nfs.faireconomy.media/ff_calendar_thisweek.json"),
    fetchJsonSafe("https://nfs.faireconomy.media/ff_calendar_nextweek.json"),
    fmpKey
      ? fetchJsonSafe(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB&apikey=${fmpKey}`)
      : Promise.resolve(null)
  ]);

  const quotes = {};
  extractArray(fmpQuotesRaw).forEach((item) => {
    const sym = String(item.symbol || "").toUpperCase();
    const px = Number(item.price);
    const chg = Number(item.changesPercentage ?? item.changePercentage ?? 0);
    if (Number.isNaN(px)) return;
    if (sym === "GCUSD") quotes.xau = { price: px, chgPct: chg };
    if (sym === "SIUSD") quotes.silver = { price: px, chgPct: chg };
    if (sym === "CLUSD") quotes.wti = { price: px, chgPct: chg };
    if (sym === "DX-Y.NYB") quotes.dxy = { price: px, chgPct: chg };
    if (sym === "USDJPY") quotes.usdjpy = { price: px, chgPct: chg };
  });

  let calendarLive = [];
  const fmpCalArr = extractArray(fmpCalStable).length > 0 ? extractArray(fmpCalStable) : extractArray(fmpCalV3);

  if (fmpCalArr.length > 0) {
    const usOnly = fmpCalArr.filter((e) => {
      const c = String(e.country || "").toUpperCase();
      const cur = String(e.currency || "").toUpperCase();
      return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
    });
    const list = usOnly.length > 0 ? usOnly : fmpCalArr;

    calendarLive = list.map((e) => ({
      date: normalizeEventDate(e.date || e.datetime),
      title: e.event || e.title || e.name || "Economic Event",
      impact: e.impact || "Medium",
      previous: e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
      forecast: e.estimate !== null && e.estimate !== undefined && String(e.estimate).trim() !== "" ? String(e.estimate).trim() : "-",
      actual: e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
      source: "FMP Live Calendar"
    }));
  } else {
    const ffCombined = [...extractArray(ffThisWeek), ...extractArray(ffNextWeek)];
    const ffUsd = ffCombined.filter((e) => String(e.country || "").toUpperCase() === "USD");
    const targetList = ffUsd.length > 0 ? ffUsd : ffCombined;

    if (targetList.length > 0) {
      calendarLive = targetList.map((e) => ({
        date: normalizeEventDate(e.date),
        title: e.title || "US Economic Event",
        impact: e.impact === "Holiday" ? "Low" : e.impact || "Medium",
        previous: e.previous && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
        forecast: e.forecast && String(e.forecast).trim() !== "" ? String(e.forecast).trim() : "-",
        actual: e.actual && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
        source: "ForexFactory Live Feed"
      }));
    }
  }

  calendarLive.sort((a, b) => new Date(b.date) - new Date(a.date));

  return res.status(200).json({
    ok: true,
    quotes,
    calendarLive
  });
}
