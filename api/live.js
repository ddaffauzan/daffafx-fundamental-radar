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

  let calendarLive = [];
  let quotes = {};

  if (fmpKey) {
    const [calStable, calV3, fxQuotesRaw, comQuotesRaw] = await Promise.all([
      fetchJson(`https://financialmodelingprep.com/stable/economic-calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/api/v3/economic_calendar?from=${fromDate}&to=${toDate}&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=USDJPY,DX-Y.NYB&apikey=${fmpKey}`),
      fetchJson(`https://financialmodelingprep.com/stable/quote?symbol=GCUSD,SIUSD,CLUSD&apikey=${fmpKey}`)
    ]);

    const calArr = extractArray(calStable).length > 0 ? extractArray(calStable) : extractArray(calV3);
    if (calArr.length > 0) {
      const usOnly = calArr.filter((e) => {
        const c = String(e.country || "").toUpperCase();
        const cur = String(e.currency || "").toUpperCase();
        return c === "US" || c === "USA" || c === "UNITED STATES" || cur === "USD";
      });
      const sourceList = usOnly.length > 0 ? usOnly : calArr;

      calendarLive = sourceList
        .map((e) => {
          const rawDate = e.date || e.datetime || new Date().toISOString();
          const evTime = new Date(rawDate).getTime();
          const isPast = !Number.isNaN(evTime) && evTime <= now.getTime();
          let actualVal = e.actual !== null && e.actual !== undefined && String(e.actual).trim() !== ""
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
            source: "FMP Live Calendar"
          };
        })
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    }

    const allQ = [...extractArray(fxQuotesRaw), ...extractArray(comQuotesRaw)];
    allQ.forEach((item) => {
      if (!item || !item.symbol) return;
      const sym = String(item.symbol).toUpperCase();
      const mapped = {
        price: Number(item.price),
        chgPct: Number(item.changesPercentage || item.changePercentage || 0)
      };
      if (!Number.isNaN(mapped.price)) {
        if (sym === "GCUSD") quotes.xau = mapped;
        if (sym === "SIUSD") quotes.silver = mapped;
        if (sym === "CLUSD") quotes.wti = mapped;
        if (sym === "DX-Y.NYB") quotes.dxy = mapped;
        if (sym === "USDJPY") quotes.usdjpy = mapped;
      }
    });
  }

  return res.status(200).json({
    ok: true,
    quotes,
    calendarLive
  });
}
