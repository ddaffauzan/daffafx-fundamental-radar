const SYMBOL = "XAUUSD=X";
const STOP_DISTANCE = 3.00; // User convention: 1 pip = 0.10, SL 30 pips = 3.00

function numberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

async function fetchCandles() {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(SYMBOL)}?range=1mo&interval=5m`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 DaffaFX-Fundamental-Radar/1.0"
      }
    });
    if (!response.ok) throw new Error(`Yahoo Finance HTTP ${response.status}`);
    const payload = await response.json();
    const result = payload?.chart?.result?.[0];
    if (payload?.chart?.error || !result?.timestamp?.length) {
      throw new Error(payload?.chart?.error?.description || "Data candle XAUUSD tidak tersedia.");
    }
    const q = result.indicators?.quote?.[0] || {};
    const rows = result.timestamp.map((ts, i) => ({
      time: Number(ts),
      open: numberOrNull(q.open?.[i]),
      high: numberOrNull(q.high?.[i]),
      low: numberOrNull(q.low?.[i]),
      close: numberOrNull(q.close?.[i]),
      volume: numberOrNull(q.volume?.[i]) || 0
    })).filter(x => x.time && x.open !== null && x.high !== null && x.low !== null && x.close !== null);
    return { rows, currency: result.meta?.currency || "USD", exchange: result.meta?.exchangeName || "Yahoo Finance" };
  } finally {
    clearTimeout(timer);
  }
}

function resample(rows, minutes) {
  const seconds = minutes * 60;
  const groups = new Map();
  for (const row of rows) {
    const bucket = Math.floor(row.time / seconds) * seconds;
    if (!groups.has(bucket)) groups.set(bucket, []);
    groups.get(bucket).push(row);
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([time, bars]) => ({
    time,
    open: bars[0].open,
    high: Math.max(...bars.map(x => x.high)),
    low: Math.min(...bars.map(x => x.low)),
    close: bars[bars.length - 1].close,
    volume: bars.reduce((sum, x) => sum + x.volume, 0)
  })).filter(x => x.time + seconds <= Math.floor(Date.now() / 1000));
}

function ema(values, period) {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let value = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) value = values[i] * k + value * (1 - k);
  return value;
}

function rsi(values, period = 14) {
  if (values.length <= period) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  let avgGain = gains / period, avgLoss = losses / period;
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, d)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -d)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function atr(bars, period = 14) {
  if (bars.length <= period) return null;
  const trs = [];
  for (let i = 1; i < bars.length; i++) {
    const p = bars[i - 1].close;
    trs.push(Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - p), Math.abs(bars[i].low - p)));
  }
  return trs.slice(-period).reduce((a, b) => a + b, 0) / period;
}

function trend(bars) {
  if (bars.length < 60) return { direction: "UNAVAILABLE", close: null, ema20: null, ema50: null, rsi: null };
  const closes = bars.map(x => x.close);
  const e20 = ema(closes, 20), e50 = ema(closes, 50), last = closes[closes.length - 1];
  return {
    direction: e20 > e50 && last > e20 ? "BULLISH" : e20 < e50 && last < e20 ? "BEARISH" : "MIXED",
    close: Number(last.toFixed(2)),
    ema20: Number(e20.toFixed(2)),
    ema50: Number(e50.toFixed(2)),
    rsi: Number(rsi(closes).toFixed(1))
  };
}

function recentSweep(bars, direction, lookback = 12) {
  if (bars.length < lookback + 2) return null;
  const start = Math.max(1, bars.length - lookback);
  for (let i = bars.length - 1; i >= start; i--) {
    const prior = bars.slice(Math.max(0, i - lookback), i);
    const bar = bars[i];
    if (direction === "BUY") {
      const level = Math.min(...prior.map(x => x.low));
      if (bar.low < level && bar.close > level) return { index: i, level, extreme: bar.low };
    } else {
      const level = Math.max(...prior.map(x => x.high));
      if (bar.high > level && bar.close < level) return { index: i, level, extreme: bar.high };
    }
  }
  return null;
}

function recentFvg(bars, direction, lookback = 12) {
  const from = Math.max(2, bars.length - lookback);
  for (let i = bars.length - 1; i >= from; i--) {
    const older = bars[i - 2], current = bars[i];
    if (direction === "BUY" && current.low > older.high) {
      return { index: i, low: older.high, high: current.low };
    }
    if (direction === "SELL" && current.high < older.low) {
      return { index: i, low: current.high, high: older.low };
    }
  }
  return null;
}

function analyze(rows) {
  const now = Date.now();
  const completedRows = rows.filter(x => x.time + 300 <= Math.floor(now / 1000));
  const last = completedRows[completedRows.length - 1];
  if (!last) throw new Error("Belum ada candle M5 yang selesai.");
  const ageMinutes = (now / 1000 - (last.time + 300)) / 60;
  const t5 = resample(completedRows, 5);
  const t15 = resample(rows, 15);
  const t60 = resample(rows, 60);
  const t240 = resample(rows, 240);
  const frames = { M5: trend(t5), M15: trend(t15), H1: trend(t60), H4: trend(t240) };
  const reasons = [];
  if (rows.length < 500) reasons.push("Riwayat candle belum cukup untuk validasi multi-timeframe.");
  if (ageMinutes > 20) reasons.push("Candle terakhir terlalu lama; feed dianggap stale.");
  if (Object.values(frames).some(x => x.direction === "UNAVAILABLE")) reasons.push("Data salah satu timeframe belum cukup.");
  if (reasons.length) return { status: "WAIT", direction: null, reasons, frames, ageMinutes: Number(ageMinutes.toFixed(1)), lastPrice: last.close, lastCandleAt: new Date(last.time * 1000).toISOString() };

  const bullish = ["M15", "H1", "H4"].every(k => frames[k].direction === "BULLISH");
  const bearish = ["M15", "H1", "H4"].every(k => frames[k].direction === "BEARISH");
  let direction = bullish ? "BUY" : bearish ? "SELL" : null;
  if (!direction) reasons.push("Tren M15, H1, dan H4 belum searah.");
  if (!direction) return { status: "WAIT", direction: null, reasons, frames, ageMinutes: Number(ageMinutes.toFixed(1)), lastPrice: last.close, lastCandleAt: new Date(last.time * 1000).toISOString() };

  const sweep = recentSweep(t5, direction);
  const fvg = recentFvg(t5, direction);
  if (!sweep) reasons.push("Belum ada liquidity sweep yang terkonfirmasi pada M5.");
  if (!fvg) reasons.push("Belum ada FVG M5 yang valid dalam area pemantauan.");
  const last5 = t5[t5.length - 1];
  const rsi5 = rsi(t5.map(x => x.close));
  if (rsi5 === null || (direction === "BUY" && (rsi5 < 42 || rsi5 > 68)) || (direction === "SELL" && (rsi5 < 32 || rsi5 > 58))) {
    reasons.push("RSI M5 tidak mendukung momentum entry yang sehat.");
  }
  if (sweep && fvg) {
    const entry = (fvg.low + fvg.high) / 2;
    const inZone = last.close >= fvg.low - 0.12 && last.close <= fvg.high + 0.12;
    if (!inZone) reasons.push("Harga belum retest area FVG; jangan mengejar harga.");
    const sl = direction === "BUY" ? entry - STOP_DISTANCE : entry + STOP_DISTANCE;
    if ((direction === "BUY" && sl >= sweep.extreme) || (direction === "SELL" && sl <= sweep.extreme)) {
      reasons.push("SL tetap 30 pips tidak berada di luar titik sweep; setup ditolak.");
    }
    if (reasons.length) return { status: "WAIT", direction: null, reasons, frames, ageMinutes: Number(ageMinutes.toFixed(1)), lastPrice: last.close, lastCandleAt: new Date(last.time * 1000).toISOString(), fvg };
    const risk = STOP_DISTANCE;
    return {
      status: "VALIDATED",
      direction,
      reasons: ["Tren M15/H1/H4 searah.", "Liquidity sweep M5 terdeteksi.", "FVG M5 terdeteksi dan harga berada dekat zona retest.", "SL 30 pips lolos pemeriksaan terhadap titik sweep."],
      frames,
      ageMinutes: Number(ageMinutes.toFixed(1)),
      lastPrice: last.close,
      lastCandleAt: new Date(last.time * 1000).toISOString(),
      entry: Number(entry.toFixed(2)),
      entryLow: Number(fvg.low.toFixed(2)),
      entryHigh: Number(fvg.high.toFixed(2)),
      stopLoss: Number(sl.toFixed(2)),
      takeProfit1: Number((direction === "BUY" ? entry + risk : entry - risk).toFixed(2)),
      takeProfit2: Number((direction === "BUY" ? entry + risk * 2 : entry - risk * 2).toFixed(2)),
      takeProfit3: Number((direction === "BUY" ? entry + risk * 3 : entry - risk * 3).toFixed(2)),
      riskPrice: risk,
      sweep: { level: Number(sweep.level.toFixed(2)), extreme: Number(sweep.extreme.toFixed(2)) },
      fvg: { low: Number(fvg.low.toFixed(2)), high: Number(fvg.high.toFixed(2)) }
    };
  }
  return { status: "WAIT", direction: null, reasons, frames, ageMinutes: Number(ageMinutes.toFixed(1)), lastPrice: last.close, lastCandleAt: new Date(last.time * 1000).toISOString() };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0, must-revalidate");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Use GET" });
  try {
    const { rows, currency, exchange } = await fetchCandles();
    if (rows.length < 80) throw new Error("Provider mengirim terlalu sedikit candle intraday.");
    const result = analyze(rows);
    return res.status(200).json({
      ok: true,
      symbol: "XAUUSD",
      providerSymbol: SYMBOL,
      source: "Yahoo Finance public chart",
      exchange,
      currency,
      delayNotice: "Data publik dapat tertunda, dibatasi, atau berbeda dari harga broker Exness.",
      stopLossPips: 30,
      pipSizePrice: 0.10,
      stopDistancePrice: STOP_DISTANCE,
      generatedAt: new Date().toISOString(),
      ...result
    });
  } catch (error) {
    return res.status(200).json({
      ok: false,
      status: "WAIT",
      direction: null,
      source: "Yahoo Finance public chart",
      stopLossPips: 30,
      stopDistancePrice: STOP_DISTANCE,
      error: String(error?.message || error),
      reasons: ["Feed candle intraday tidak tersedia atau gagal diverifikasi. Tidak ada sinyal yang diterbitkan."]
    });
  }
}
