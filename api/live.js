import {
  getLiveSnapshot,
  getSnapshot,
  extractActual
} from "../lib/server.js";
import { callGemini } from "../lib/gemini.js";

function parseBody(req) {
  if (req.body && typeof req.body === "object") return req.body;

  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }

  return {};
}

function ruleAnalysis(event = {}, quotes = {}) {
  const title = String(event.title || event.name || "US Economic Event");
  const actual = extractActual(event.actual);
  const forecast = extractActual(event.forecast);
  const previous = extractActual(event.previous);
  const revised = extractActual(event.revisedPrevious);

  const xau = quotes?.xau?.price ?? quotes?.xauusd ?? "belum tersedia";
  const dxy = quotes?.dxy?.price ?? "belum tersedia";
  const us10y = quotes?.us10y?.price ?? "belum tersedia";

  const lower = title.toLowerCase();
  const inverse = /unemployment rate|jobless claims|initial claims|continuing claims/.test(lower);

  const category = /cpi|ppi|pce|inflation|price index/.test(lower)
    ? "inflasi"
    : /payroll|nonfarm|employment|job openings|jolts|wage/.test(lower)
      ? "tenaga kerja"
      : /fomc|interest rate|federal funds|fed decision/.test(lower)
        ? "kebijakan The Fed"
        : /gdp|retail sales|ism|pmi|industrial production/.test(lower)
          ? "pertumbuhan ekonomi"
          : "makro AS";

  let shock = "Belum dapat dihitung karena Actual atau Forecast belum tersedia.";
  let bias = "WAIT / NO TRADE";

  if (actual !== null && forecast !== null) {
    const diff = actual - forecast;
    const pct = Math.abs(forecast) > 1e-12
      ? (diff / Math.abs(forecast)) * 100
      : null;

    const direction = Math.abs(diff) < 1e-10
      ? "sesuai ekspektasi"
      : diff > 0
        ? "di atas Forecast"
        : "di bawah Forecast";

    shock = `Actual ${actual} dibanding Forecast ${forecast}: ${direction}${pct === null ? "" : ` (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}% dari Forecast)`}.`;

    if (Math.abs(diff) < 1e-10) {
      bias = "NETRAL AWAL";
    } else {
      const strongerUsd = inverse ? diff < 0 : diff > 0;
      bias = strongerUsd
        ? "BERPOTENSI BEARISH GOLD"
        : "BERPOTENSI BULLISH GOLD";
    }
  }

  return [
    `**Event:** ${title} (${category}), impact ${event.impact || "tidak diketahui"}.`,
    `**Pembacaan data:** ${shock} Previous: ${previous === null ? "tidak tersedia" : previous}. Revised Previous: ${revised === null ? "tidak ada / tidak tersedia" : revised}. Actual null berarti belum dipublikasikan, bukan nol.`,
    `**Bias awal XAUUSD:** ${bias}. Ini hanya interpretasi kejutan data, bukan sinyal entry. Perhatikan DXY (${dxy}) dan US10Y (${us10y}) untuk konfirmasi. Harga XAUUSD terpantau ${xau}.`,
    "**Validasi:** tunggu reaksi awal mereda, periksa DXY dan yield, lalu konfirmasi struktur H1/M15/M5. Jika yield dan DXY bergerak berlawanan atau harga tidak mengonfirmasi, pilih NO TRADE. Periksa revisi Previous dan konteks komponen data."
  ].join("\n\n");
}

async function analyzeEvent(event, quotes, calendar) {
  const fallback = ruleAnalysis(event, quotes);

  try {
    const prompt = `Analisis event ekonomi AS berikut untuk trader XAUUSD. Jangan mengarang angka dan jangan menganggap null sebagai nol.\n\nEVENT:\n${JSON.stringify(event)}\n\nKUTIPAN PASAR:\n${JSON.stringify(quotes || {})}\n\nEVENT KALENDER TERKAIT:\n${JSON.stringify((calendar || []).slice(0, 18))}\n\nBerikan: (1) Actual vs Forecast, (2) Previous dan revisinya, (3) apakah kejutan cenderung hawkish/dovish atau kuat/lemah, (4) dampak potensial ke USD, DXY, US10Y/real yield dan XAUUSD, (5) skenario dan risiko, (6) konfirmasi teknikal. Pisahkan fakta dari interpretasi. Jangan memberi kepastian BUY/SELL; gunakan NO TRADE bila data belum lengkap atau sinyal silang.`;

    const system = "Kamu adalah DaffaFx Macro Intelligence, analis fundamental makro Amerika Serikat dan XAUUSD. Jawab Bahasa Indonesia, ringkas tetapi tajam, berbasis angka yang diberikan. Dilarang mengarang rilis, consensus, atau harga. Jelaskan bahwa respons pasar dapat berbeda dari teori bila faktor lain dominan.";
    const analysis = await callGemini(system, prompt, 1100);

    return { ok: true, engine: "gemini", analysis };
  } catch (error) {
    return {
      ok: true,
      engine: "rule-fallback",
      analysis: fallback,
      warning: String(error?.message || error)
    };
  }
}

export default async function handler(req, res) {
  const body = parseBody(req);
  const action = String(req.query?.action || body.action || "");
  const force = String(req.query?.force || "") === "1";
  const isLiveGet = req.method === "GET" && !action;
  res.setHeader("Cache-Control", isLiveGet && !force ? "public, max-age=0, s-maxage=15, stale-while-revalidate=45" : "no-store, max-age=0, must-revalidate");
  if (!isLiveGet || force) res.setHeader("Pragma", "no-cache");

  if (req.method === "POST" && action === "analyze-event") {
    const event = body.event || {};

    try {
      const base = await getLiveSnapshot(false);
      const result = await analyzeEvent(
        event,
        body.quotes || base.quotes || {},
        base.calendarLive || []
      );

      return res.status(200).json({
        ...result,
        timestamp: Date.now(),
        event
      });
    } catch (error) {
      return res.status(200).json({
        ok: true,
        engine: "rule-fallback",
        analysis: ruleAnalysis(event, body.quotes || {}),
        warning: String(error?.message || error)
      });
    }
  }

  if (req.method !== "GET") {
    return res.status(405).json({
      ok: false,
      error: "Use GET for live data or POST action=analyze-event."
    });
  }

  try {
    // getLiveSnapshot already contains the shared snapshot fields. Do not
    // request the same upstream feeds twice for one browser poll.
    const live = await getLiveSnapshot(force);
    const snapshot = await getSnapshot(false);

    return res.status(200).json({
      ...live,
      news: Array.isArray(snapshot?.news) ? snapshot.news : [],
      timestamp: Date.now()
    });
  } catch (error) {
    console.error("/api/live failed:", error);

    return res.status(200).json({
      ok: false,
      error: String(error?.message || error),
      timestamp: Date.now(),
      quotes: {},
      calendarLive: [],
      news: []
    });
  }
}
