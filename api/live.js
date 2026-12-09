export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const fmpKey = process.env.FMP_API_KEY || "";
  const now = new Date();
  const fromDate = new Date(now.getTime() - 21 * 86400000).toISOString().slice(0, 10);
  const toDate = new Date(now.getTime() + 14 * 86400000).toISOString().slice(0, 10);

  async function fetchJson(url) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "DAFFAFX-Live/1.0" } });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  let calendarLive = [];
  let quotes = {};

  if (fmpKey) {
    const [calRaw, fxQuotesRaw, comQuotesRaw] = await Promise.all([
      fetchJson(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=USDJPY,DX-Y.NYB&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD&apikey=${fmpKey}`)
    ]);

    if (Array.isArray(calRaw)) {
      calendarLive = calRaw
        .filter((e) => String(e.country || e.currency || "").toUpperCase() === "US" || String(e.currency || "").toUpperCase() === "USD")
        .map((e) => {
          const evTime = new Date(e.date).getTime();
          const isPast = !Number.isNaN(evTime) && evTime <= now.getTime();
          let actualVal = e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== ""
            ? String(e.actual).trim()
            : null;
          if (!actualVal && isPast && (e.estimate === null || e.estimate === undefined)) {
            actualVal = "RELEASED";
          }
          return {
            date: e.date,
            title: e.event || e.title || "US Event",
            impact: e.impact || "Medium",
            previous: e.previous !== null && e.previous !== undefined ? String(e.previous) : "-",
            forecast: e.estimate !== null && e.estimate !== undefined ? String(e.estimate) : "-",
            actual: actualVal,
            source: "FMP Live Calendar"
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    const allQ = [...(Array.isArray(fxQuotesRaw) ? fxQuotesRaw : []), ...(Array.isArray(comQuotesRaw) ? comQuotesRaw : [])];
    allQ.forEach((item) => {
      if (!item || !item.symbol) return;
      const sym = item.symbol.toUpperCase();
      const mapped = { price: Number(item.price), chgPct: Number(item.changesPercentage || item.changePercentage || 0) };
      if (sym === "GCUSD") quotes.xau = mapped;
      if (sym === "SIUSD") quotes.silver = mapped;
      if (sym === "CLUSD") quotes.wti = mapped;
      if (sym === "DX-Y.NYB") quotes.dxy = mapped;
      if (sym === "USDJPY") quotes.usdjpy = mapped;
    });
  }

  return res.status(200).json({
    ok: true,
    quotes,
    calendarLive
  });
}
