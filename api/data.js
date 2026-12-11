import { getSnapshot } from "../lib/server.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
  res.setHeader("Pragma", "no-cache");

  if (req.method !== "GET") {
    return res.status(405).json({
      ok: false,
      error: "Method not allowed. Use GET."
    });
  }

  try {
    const force = String(req.query?.force || "") === "1";
    const payload = await getSnapshot(force);

    return res.status(200).json({
      ...payload,
      news: Array.isArray(payload?.news) ? payload.news : [],
      timestamp: payload?.timestamp || Date.now()
    });
  } catch (error) {
    console.error("/api/data failed:", error);

    return res.status(200).json({
      ok: false,
      error: String(error?.message || error),
      timestamp: Date.now(),
      apiStatus: {
        calendarProvider: "BiQuote",
        calendarAvailable: false
      },
      quotes: {},
      fred: {},
      calendar: [],
      news: []
    });
  }
}
