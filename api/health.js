export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Use GET" });
  return res.status(200).json({
    ok: true,
    app: "DaffaFx Fundamental Radar",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
    providers: {
      economicCalendar: { name: "BiQuote", configured: true, apiKeyRequired: false },
      fmpNews: { name: "Financial Modeling Prep", configured: Boolean(process.env.FMP_API_KEY) },
      fred: { name: "Federal Reserve Economic Data", configured: Boolean(process.env.FRED_API_KEY) },
      goldCot: { name: "CFTC Legacy Futures Only — Gold COMEX", configured: true, apiKeyRequired: false, updateFrequency: "weekly; positions as of Tuesday, normally published Friday" },
      ai: { name: "Google Gemini", provider: "gemini", configured: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY), model: process.env.GEMINI_MODEL || process.env.CALENDAR_GEMINI_MODEL || "gemini-3.5-flash-lite" }
    }
  });
}
