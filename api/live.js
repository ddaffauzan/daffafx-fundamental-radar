export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const now = new Date();
  const fromDate = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJsonFast(url, timeoutMs = 3000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept": "application/json, text/plain, */*"
        }
      });
      if (!r.ok) return null;
      const data = await r.json();
      if (data && typeof data === "object" && !Array.isArray(data) && (data["Error Message"] || data.error)) {
        return null;
      }
      return data;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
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

  const [fmpCal, ffThis, ffNext, fmpQuote] = await Promise.all([
    fmpKey ? fetchJsonFast(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`) : null,
    fetchJsonFast("https://nfs.faireconomy.media/ff_calendar_thisweek.json"),
    fetchJsonFast("https://nfs.faireconomy.media/ff_calendar_nextweek.json"),
    fmpKey ? fetchJsonFast(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB&apikey=${fmpKey}`) : null
  ]);

  const quotes = {};
  extractArray(fmpQuote).forEach((item) => {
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
  const fmpArr = extractArray(fmpCal);
  if (fmpArr.length > 0) {
    calendarLive = fmpArr
      .filter((e) => ["US", "USA", "UNITED STATES", "USD"].includes(String(e.country || e.currency || "").toUpperCase()))
      .map((e) => ({
        date: new Date(e.date || e.datetime || now).toISOString(),
        title: e.event || e.title || e.name || "US Economic Event",
        impact: e.impact || "Medium",
        previous: e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
        forecast: e.estimate !== null && e.estimate !== undefined && String(e.estimate).trim() !== "" ? String(e.estimate).trim() : "-",
        actual: e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
        source: "FMP Live"
      }));
  } else {
    const ffAll = [...extractArray(ffThis), ...extractArray(ffNext)];
    const ffUsd = ffAll.filter((e) => String(e.country || "").toUpperCase() === "USD");
    calendarLive = (ffUsd.length > 0 ? ffUsd : ffAll).map((e) => ({
      date: new Date(e.date || now).toISOString(),
      title: e.title || "US Economic Event",
      impact: e.impact === "Holiday" ? "Low" : e.impact || "Medium",
      previous: e.previous && String(e.previous).trim() !== "" ? String(e.previous).trim() : "-",
      forecast: e.forecast && String(e.forecast).trim() !== "" ? String(e.forecast).trim() : "-",
      actual: e.actual && String(e.actual).trim() !== "" ? String(e.actual).trim() : null,
      source: "ForexFactory Live"
    }));
  }

  return res.status(200).json({ ok: true, quotes, calendarLive });
}
