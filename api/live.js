export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = (process.env.FMP_API_KEY || "").trim();
  const now = new Date();
  const fromDate = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchList(url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Live/1.0" } });
      if (!r.ok) return [];
      const parsed = await r.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && (parsed["Error Message"] || parsed.error)) {
        return [];
      }
      if (Array.isArray(parsed)) return parsed;
      if (Array.isArray(parsed?.data)) return parsed.data;
      if (Array.isArray(parsed?.results)) return parsed.results;
      return [];
    } catch {
      return [];
    }
  }

  let calendarLive = [];
  let quotes = {};

  if (fmpKey) {
    const [calStable, calV3, qStable, qV3] = await Promise.all([
      fetchList(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchList(`https://financialmodelingprep.com/api/v3/economic_calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchList(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB&apikey=${fmpKey}`),
      fetchList(`https://financialmodelingprep.com/api/v3/quote/GCUSD,SIUSD,CLUSD,USDJPY,DX-Y.NYB?apikey=${fmpKey}`)
    ]);

    const calRaw = calStable.length > 0 ? calStable : calV3;
    if (calRaw.length > 0) {
      const usOnly = calRaw.filter((e) => {
        const c = String(e.country || "").toUpperCase();
        const cur = String(e.currency || "").toUpperCase();
        return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
      });
      const list = usOnly.length > 0 ? usOnly : calRaw;

      calendarLive = list
        .map((e) => {
          const rawDate = e.date || e.datetime || new Date().toISOString();
          const evTime = new Date(rawDate).getTime();
          const isPast = !Number.isNaN(evTime) && evTime <= now.getTime();
          let actualVal =
            e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== ""
              ? String(e.actual).trim()
              : null;
          if (!actualVal && isPast && (e.estimate === null || e.estimate === undefined)) {
            actualVal = "RELEASED";
          }
          return {
            date: rawDate,
            title: e.event || e.title || e.name || "Economic Event",
            impact: e.impact || "Medium",
            previous: e.previous !== null && e.previous !== undefined && String(e.previous).trim() !== "" ? String(e.previous) : "-",
            forecast: e.estimate !== null && e.estimate !== undefined && String(e.estimate).trim() !== "" ? String(e.estimate) : "-",
            actual: actualVal,
            source: calStable.length > 0 ? "FMP Stable Calendar" : "FMP v3 Calendar"
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    const qList = qStable.length > 0 ? qStable : qV3;
    qList.forEach((item) => {
      if (!item || !item.symbol) return;
      const sym = String(item.symbol).toUpperCase();
      const px = Number(item.price);
      const chg = Number(item.changesPercentage ?? item.changePercentage ?? 0);
      if (!Number.isNaN(px)) {
        if (sym === "GCUSD") quotes.xau = { price: px, chgPct: chg };
        if (sym === "SIUSD") quotes.silver = { price: px, chgPct: chg };
        if (sym === "CLUSD") quotes.wti = { price: px, chgPct: chg };
        if (sym === "DX-Y.NYB") quotes.dxy = { price: px, chgPct: chg };
        if (sym === "USDJPY") quotes.usdjpy = { price: px, chgPct: chg };
      }
    });
  }

  return res.status(200).json({
    ok: true,
    quotes,
    calendarLive
  });
}
