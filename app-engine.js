// app-engine.js — Modular Real-Time Engine untuk Terminal DAFFAFX XAUUSD
const CAL_CACHE_KEY = "daffafx_cal_cache_v3";
const SNAPSHOT_CACHE_KEY = "daffafx_full_snapshot_v3";

const earlyLiveFetch = fetch(`/api/live?_=${Date.now()}`, { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);

const earlyDataFetch = fetch(`/api/data?_=${Date.now()}`, { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .catch(() => null);

const US_INDICATORS = [
  { id: 1, name: "CPI YoY", cat: "Inflation", fred: "CPIAUCSL", freq: "MONTHLY", src: "U.S. BLS / FMP", higherGold: false },
  { id: 2, name: "CPI MoM", cat: "Inflation", fred: "CPIAUCSL", freq: "MONTHLY", src: "U.S. BLS / FMP", higherGold: false },
  { id: 3, name: "Core CPI YoY", cat: "Inflation", fred: "CPILFESL", freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 4, name: "Core CPI MoM", cat: "Inflation", fred: "CPILFESL", freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 5, name: "PCE Price Index", cat: "Inflation", fred: "PCEPI", freq: "MONTHLY", src: "U.S. BEA", higherGold: false },
  { id: 6, name: "Core PCE", cat: "Inflation", fred: "PCEPILFE", freq: "MONTHLY", src: "U.S. BEA", higherGold: false },
  { id: 7, name: "PPI", cat: "Inflation", fred: "PPIACO", freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 8, name: "Core PPI", cat: "Inflation", fred: "PPIACO", freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 9, name: "Inflation Expectations", cat: "Inflation", fred: null, freq: "MONTHLY", src: "Univ. of Michigan", higherGold: false },
  { id: 10, name: "5Y & 10Y Breakeven Inflation", cat: "Inflation", fred: null, freq: "DAILY", src: "FRED / US Treasury", higherGold: true },
  { id: 11, name: "Nonfarm Payrolls (NFP)", cat: "Employment", fred: "PAYEMS", freq: "MONTHLY", src: "U.S. BLS / FMP", higherGold: false },
  { id: 12, name: "Unemployment Rate", cat: "Employment", fred: "UNRATE", freq: "MONTHLY", src: "U.S. BLS / FMP", higherGold: true },
  { id: 13, name: "Average Hourly Earnings", cat: "Employment", fred: null, freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 14, name: "Initial Jobless Claims", cat: "Employment", fred: "ICSA", freq: "WEEKLY", src: "U.S. DOL / FMP", higherGold: true },
  { id: 15, name: "Continuing Jobless Claims", cat: "Employment", fred: "CCSA", freq: "WEEKLY", src: "U.S. Dept. of Labor", higherGold: true },
  { id: 16, name: "Labor Force Participation", cat: "Employment", fred: null, freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 17, name: "JOLTS Job Openings", cat: "Employment", fred: null, freq: "MONTHLY", src: "U.S. BLS", higherGold: false },
  { id: 18, name: "ADP Employment", cat: "Employment", fred: null, freq: "MONTHLY", src: "ADP Research", higherGold: false },
  { id: 19, name: "Fed Funds Rate", cat: "Rates", fred: "FEDFUNDS", freq: "MONTHLY", src: "Federal Reserve", higherGold: false },
  { id: 20, name: "US10Y Real Yield (TIPS)", cat: "Rates", fred: "DFII10", freq: "DAILY", src: "U.S. Treasury / FRED", higherGold: false },
  { id: 21, name: "GDP Growth", cat: "Growth", fred: "GDP", freq: "QUARTERLY", src: "U.S. BEA / FMP", higherGold: false },
  { id: 22, name: "Retail Sales", cat: "Growth", fred: null, freq: "MONTHLY", src: "U.S. Census / FMP", higherGold: false },
  { id: 23, name: "Industrial Production", cat: "Growth", fred: "INDPRO", freq: "MONTHLY", src: "Federal Reserve", higherGold: false },
  { id: 24, name: "ISM Manufacturing PMI", cat: "Growth", fred: null, freq: "MONTHLY", src: "ISM", higherGold: false },
  { id: 25, name: "ISM Services PMI", cat: "Growth", fred: null, freq: "MONTHLY", src: "ISM", higherGold: false },
  { id: 26, name: "Consumer Sentiment", cat: "Growth", fred: null, freq: "MONTHLY", src: "Univ. of Michigan", higherGold: false },
  { id: 27, name: "Durable Goods Orders", cat: "Growth", fred: null, freq: "MONTHLY", src: "U.S. Census", higherGold: false },
  { id: 28, name: "Housing Starts", cat: "Growth", fred: null, freq: "MONTHLY", src: "U.S. Census", higherGold: false },
  { id: 29, name: "Existing Home Sales", cat: "Growth", fred: null, freq: "MONTHLY", src: "NAR", higherGold: false }
];

const INTERMARKET_GUIDE = {
  "TVC:DXY": {
    title: "1. XAUUSD vs DXY (US Dollar Index)",
    corr: "Negatif Kuat (-0.70 s/d -0.85)",
    mechanism: "Penguatan DXY membuat emas lebih mahal bagi pemegang mata uang non-USD dan menekan harga XAUUSD turun.",
    divergence: "Jika XAUUSD dan DXY naik bersamaan, waspadai aliran safe-haven global atau pembelian bank sentral."
  },
  "TVC:US02Y": {
    title: "2. XAUUSD vs US02Y (US 2-Year Treasury Yield)",
    corr: "Negatif (-0.60 s/d -0.75)",
    mechanism: "Mencerminkan ekspektasi suku bunga The Fed jangka pendek. Kenaikan US02Y menekan emas.",
    divergence: "Penurunan tajam US02Y pasca data inflasi dingin sering memicu reli awal XAUUSD."
  },
  "TVC:US10Y": {
    title: "3. XAUUSD vs US10Y (US 10-Year Treasury Yield)",
    corr: "Negatif (-0.65 s/d -0.80)",
    mechanism: "Saat yield obligasi 10 tahun naik, opportunity cost memegang emas meningkat.",
    divergence: "Jika US10Y naik tapi Real Yield turun karena ekspektasi inflasi melonjak, emas tetap bertahan kuat."
  },
  "TVC:US30Y": {
    title: "4. XAUUSD vs US30Y (US 30-Year Treasury Yield)",
    corr: "Negatif (-0.50 s/d -0.65)",
    mechanism: "Mengukur ekspektasi inflasi dan pertumbuhan jangka panjang AS.",
    divergence: "Perhatikan steepening kurva 2Y-30Y sebagai sinyal perubahan siklus kebijakan moneter."
  },
  "FRED:DFII10": {
    title: "5. XAUUSD vs US10Y Real Yield (TIPS)",
    corr: "Negatif Struktural Terkuat (-0.80+)",
    mechanism: "Real Yield = Nominal Yield dikurangi ekspektasi inflasi. Kompas utama valuasi emas institusional.",
    divergence: "Breakout Real Yield ke bawah hampir selalu diikuti ekspansi bullish XAUUSD."
  },
  "OANDA:XAGUSD": {
    title: "6. XAUUSD vs Silver (XAGUSD)",
    corr: "Positif Sangat Kuat (+0.82 s/d +0.90)",
    mechanism: "Sesama logam mulia moneter. Silver memiliki volatilitas lebih tinggi sebagai konfirmator momentum.",
    divergence: "Jika XAUUSD cetak high baru tapi XAGUSD gagal konfirmasi, waspadai koreksi jangka pendek."
  },
  "TVC:USOIL": {
    title: "7. XAUUSD vs WTI Oil (USOIL)",
    corr: "Positif Moderat (+0.20 s/d +0.40)",
    mechanism: "Lonjakan minyak memicu ekspektasi inflasi dan risiko geopolitik yang menopang emas.",
    divergence: "Jika minyak memicu Fed higher-for-longer dan Real Yield melonjak, reli emas bisa tertahan."
  },
  "SP:SPX": {
    title: "8. XAUUSD vs S&P 500 (SPX)",
    corr: "Dinamis / Rezim-Dependent",
    mechanism: "Saat risk-off, modal berpindah dari ekuitas ke safe-haven emas.",
    divergence: "Saat krisis likuiditas akut, saham dan emas bisa terkoreksi sesaat sebelum emas pulih lebih cepat."
  },
  "NASDAQ:NDX": {
    title: "9. XAUUSD vs NASDAQ 100 (NDX)",
    corr: "Positif Moderat saat Yield Turun",
    mechanism: "Saham teknologi berdurasi panjang dan emas sama-sama sensitif terhadap penurunan Real Yield.",
    divergence: "Jika NDX turun karena ketakutan resesi sementara yield turun, XAUUSD unggul jauh."
  },
  "OANDA:USDJPY": {
    title: "10. XAUUSD vs USDJPY",
    corr: "Negatif Kuat (-0.60 s/d -0.78)",
    mechanism: "Penurunan USDJPY menandakan pelemahan yield AS dan dolar, katalis bullish XAUUSD.",
    divergence: "Intervensi BoJ pada Yen sering memicu pelemahan DXY dan dorongan naik pada XAUUSD."
  },
  "FRED:CPIAUCSL": {
    title: "11. XAUUSD vs Inflasi US",
    corr: "Jangka Pendek: Negatif saat Panas | Jangka Panjang: Positif",
    mechanism: "Jangka pendek inflasi panas memicu Fed hawkish; jangka panjang menggerus daya beli fiat.",
    divergence: "Pantau Real Yield untuk melihat apakah kenaikan suku bunga mengimbangi laju inflasi."
  },
  "FRED:PPIACO": {
    title: "12. XAUUSD vs US PPI",
    corr: "Negatif pada Reaksi Awal Rilis",
    mechanism: "PPI mengukur inflasi grosir sebelum masuk ke CPI. Kejutan naik mendorong DXY & Yield.",
    divergence: "Bandingkan Headline PPI vs Core PPI untuk melihat tekanan inflasi inti."
  },
  "ECONOMICS:USCPI": {
    title: "13. XAUUSD vs US CPI",
    corr: "Volatilitas Tertinggi • Sensitif Surprise",
    mechanism: "CPI lebih rendah dari Forecast memicu ekspektasi rate cut Fed dan reli XAUUSD.",
    divergence: "Fokus pada Core CPI MoM & komponen Shelter sebagai acuan utama The Fed."
  }
};

const HIST_REACTIONS = [
  { type: "CPI", event: "US CPI m/m", pfa: "0.4% / 0.2% / 0.1%", pre: "2642.0", m5: "+48 pips", m15: "+85 pips", m30: "+120 pips", m60: "+155 pips", mfeMae: "+170 / -18 pips", avgVol: "135 pips" },
  { type: "NFP", event: "US Nonfarm Payrolls", pfa: "172K / 165K / 148K", pre: "2635.5", m5: "+40 pips", m15: "+72 pips", m30: "+105 pips", m60: "+138 pips", mfeMae: "+150 / -25 pips", avgVol: "145 pips" },
  { type: "PCE", event: "US Core PCE m/m", pfa: "0.3% / 0.2% / 0.2%", pre: "2650.0", m5: "+15 pips", m15: "-20 pips", m30: "+25 pips", m60: "+40 pips", mfeMae: "+55 / -35 pips", avgVol: "75 pips" },
  { type: "PPI", event: "US PPI Final Demand", pfa: "0.3% / 0.2% / 0.4%", pre: "2660.0", m5: "-38 pips", m15: "-68 pips", m30: "-95 pips", m60: "-115 pips", mfeMae: "+14 / -125 pips", avgVol: "95 pips" },
  { type: "FOMC", event: "FOMC Rate Decision + Presser", pfa: "4.25% / 4.25% / 4.25%", pre: "2648.0", m5: "+55 pips", m15: "-45 pips", m30: "+95 pips", m60: "+160 pips", mfeMae: "+185 / -60 pips", avgVol: "190 pips" }
];

const SCORE_WEIGHTS = [
  { key: "dxy", label: "USD / DXY (20%)", w: 0.20, val: 0 },
  { key: "ty", label: "Treasury Yield (20%)", w: 0.20, val: 0 },
  { key: "ry", label: "Real Yield (20%)", w: 0.20, val: 0 },
  { key: "fed", label: "Fed Policy (15%)", w: 0.15, val: 0 },
  { key: "ec", label: "Economic Data (10%)", w: 0.10, val: 0 },
  { key: "fl", label: "Gold ETF / COT (10%)", w: 0.10, val: 0 },
  { key: "ge", label: "Geopolitik AskNews (5%)", w: 0.05, val: 0 }
];

function loadCachedCalendar() {
  try {
    const raw = localStorage.getItem(CAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.data) ? parsed.data : [];
  } catch {
    return [];
  }
}

function saveCachedCalendar(list) {
  try {
    if (Array.isArray(list) && list.length > 0) {
      localStorage.setItem(CAL_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: list }));
    }
  } catch {}
}

function loadCachedSnapshot() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCachedSnapshot() {
  try {
    localStorage.setItem(
      SNAPSHOT_CACHE_KEY,
      JSON.stringify({
        ts: Date.now(),
        quotes: state.quotes,
        fred: state.fred,
        news: state.news,
        geopolitical: state.geopolitical
      })
    );
  } catch {}
}

const cachedSnap = loadCachedSnapshot();
const initialCal = loadCachedCalendar();

let state = {
  quotes: cachedSnap?.quotes || {},
  fred: cachedSnap?.fred || {},
  calendar: initialCal,
  calFromCacheOnly: initialCal.length > 0,
  justReleasedKeys: new Set(),
  news: cachedSnap?.news || [],
  geopolitical: cachedSnap?.geopolitical || [],
  selectedDcId: 1,
  dcChartMode: "HISTORY",
  geminiIndCache: {},
  geminiPendingId: null,
  selectedImSym: "TVC:DXY",
  imGeminiCache: {},
  imPendingSym: null,
  userTouchedSliders: false
};
let chatHistory = [];

function openCalFloatModal() {
  document.getElementById("calFloatBackdrop")?.classList.add("open");
}

function closeCalFloatModal() {
  document.getElementById("calFloatBackdrop")?.classList.remove("open");
}

function handleBackdropClick(e) {
  if (e.target && e.target.id === "calFloatBackdrop") closeCalFloatModal();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeCalFloatModal();
});

function syncFullscreenButtonLabel() {
  const btn = document.getElementById("btnScreenFull");
  if (!btn) return;
  const isFs = Boolean(document.fullscreenElement) || document.body.classList.contains("ui-pseudo-fullscreen");
  btn.textContent = isFs ? "KELUAR FULL LAYAR" : "FULL LAYAR";
}

async function togglePageFullscreen() {
  const isPseudo = document.body.classList.contains("ui-pseudo-fullscreen");
  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch {}
    document.body.classList.remove("ui-pseudo-fullscreen");
    syncFullscreenButtonLabel();
    return;
  }
  if (isPseudo) {
    document.body.classList.remove("ui-pseudo-fullscreen");
    syncFullscreenButtonLabel();
    return;
  }
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    document.body.classList.add("ui-pseudo-fullscreen");
  }
  syncFullscreenButtonLabel();
}

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) document.body.classList.remove("ui-pseudo-fullscreen");
  syncFullscreenButtonLabel();
});

function toggleAiPopup(forceState) {
  const panel = document.getElementById("aiPopupPanel");
  if (!panel) return;
  const nextOpen = typeof forceState === "boolean" ? forceState : !panel.classList.contains("open");
  panel.classList.toggle("open", nextOpen);
  if (nextOpen) setTimeout(() => document.getElementById("aiPopupInput")?.focus(), 40);
}

function appendPopupChat(role, html) {
  const log = document.getElementById("aiPopupLog");
  if (!log) return null;
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

function buildFundamentalNewsPrompt(userText) {
  return [
    "Kamu adalah asisten riset fundamental AS & arah market XAUUSD pada terminal DAFFAFX.",
    "Gunakan data langsung dari konteks terminal yang dikirim (termasuk daftar Economic Calendar US, Live News FMP terbaru, Geopolitical Monitor AskNews, harga live XAUUSD/DXY/Yield/Oil, serta indikator ekonomi AS).",
    "Fokus menjawab pertanyaan fundamental AS dan arah market XAUUSD saat rilis news (jelaskan Actual vs Forecast sebagai kejutan utama, Forecast vs Previous sebagai ekspektasi awal, revisi Previous, reaksi DXY/US10Y/Real Yield, serta konfirmasi H1 -> M15 -> M5 / NO TRADE jika tidak searah).",
    "Pertanyaan user: " + userText
  ].join("\n");
}

async function sendToPopupGemini(userText) {
  toggleAiPopup(true);
  appendPopupChat("user", formatAiText(userText));
  const loadingBubble = appendPopupChat("ai", "<em>Gemini sedang membaca kalender, berita FMP &amp; geopolitik AskNews...</em>");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: buildFundamentalNewsPrompt(userText),
        history: chatHistory,
        context: getTerminalSnapshot()
      })
    });
    const data = await res.json();
    if (!data.ok) {
      loadingBubble.innerHTML = `<span style="color:var(--bear-txt);">Error: ${formatAiText(data.error)}</span>`;
      return;
    }
    loadingBubble.innerHTML = formatAiText(data.reply);
    chatHistory.push({ role: "user", text: userText });
    chatHistory.push({ role: "model", text: data.reply });
  } catch {
    loadingBubble.innerHTML = `<span style="color:var(--bear-txt);">Gagal terhubung ke /api/chat.</span>`;
  }
}

function askPopupPreset(text) {
  sendToPopupGemini(text);
}

document.getElementById("aiPopupForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const inp = document.getElementById("aiPopupInput");
  const val = inp.value.trim();
  if (!val) return;
  inp.value = "";
  sendToPopupGemini(val);
});

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.page;
    document.querySelectorAll(".page-view").forEach((p) => p.classList.toggle("active", p.id === target));
    document.getElementById("sidebar").classList.remove("open");
  });
});

document.getElementById("btnMenuToggle").addEventListener("click", () => {
  document.getElementById("sidebar").classList.toggle("open");
});

function toggleFullscreen(elId) {
  const el = document.getElementById(elId);
  if (el) el.classList.toggle("is-fullscreen");
}

function updateClocks() {
  const now = new Date();
  document.getElementById("clkWIB").textContent = "WIB " + now.toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" });
  document.getElementById("clkUTC").textContent = "UTC " + now.toLocaleTimeString("en-GB", { timeZone: "UTC" });
  document.getElementById("clkNY").textContent = "NY " + now.toLocaleTimeString("en-GB", { timeZone: "America/New_York" });
}

function parseVal(str) {
  if (!str || str === "-") return NaN;
  const clean = String(str).trim().toUpperCase().replace("%", "").replace(/,/g, "");
  let mult = 1, num = clean;
  if (clean.endsWith("K")) { mult = 1e3; num = clean.slice(0, -1); }
  else if (clean.endsWith("M")) { mult = 1e6; num = clean.slice(0, -1); }
  else if (clean.endsWith("B")) { mult = 1e9; num = clean.slice(0, -1); }
  const v = parseFloat(num);
  return Number.isNaN(v) ? NaN : v * mult;
}

function extractCleanActual(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s || s === "-" || s.toUpperCase() === "WAIT" || s.toUpperCase() === "NULL" || s.toUpperCase() === "N/A") {
    return null;
  }
  return s;
}

function formatWIB(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function formatShortNum(v) {
  const num = Number(v);
  if (Number.isNaN(num)) return String(v);
  if (Math.abs(num) >= 1000000) return (num / 1000000).toFixed(2) + "M";
  if (Math.abs(num) >= 10000) return (num / 1000).toFixed(1) + "K";
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

function renderMiniSpark(svgId, seriesArr, strokeColor = "#4ade80") {
  const svg = document.getElementById(svgId);
  if (!svg || !Array.isArray(seriesArr) || seriesArr.length < 2) {
    if (svg) svg.innerHTML = "";
    return;
  }
  const vals = seriesArr.map((x) => Number(x.value)).filter((n) => !Number.isNaN(n));
  if (vals.length < 2) { svg.innerHTML = ""; return; }
  const minV = Math.min(...vals), maxV = Math.max(...vals);
  const span = maxV - minV || 1;
  const pts = vals.map((v, i) => {
    const x = 4 + (i / (vals.length - 1)) * 212;
    const y = 30 - ((v - minV) / span) * 24;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  svg.innerHTML = `<polyline fill="none" stroke="${strokeColor}" stroke-width="1.8" points="${pts}" />`;
}

function classifyCategory(title) {
  const t = title.toLowerCase();
  if (/cpi|ppi|pce|inflation/.test(t)) return "INFLATION";
  if (/payroll|nfp|jobless|unemployment|adp|jolts|productivity|labor/.test(t)) return "LABOR";
  if (/fomc|fed|powell|rate|beige/.test(t)) return "FED";
  return "GROWTH";
}

function isHigherBullishGold(title) {
  return /unemployment|jobless claims/i.test(title);
}

function makeCalEventKey(ev) {
  const d = new Date(ev.date);
  const dayBucket = Number.isNaN(d.getTime())
    ? String(ev.date || "").slice(0, 13)
    : d.toISOString().slice(0, 13);
  return `${dayBucket}_${String(ev.title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}

function evaluateCalItem(ev) {
  const cleanAct = extractCleanActual(ev.actual);
  const p = parseVal(ev.previous), f = parseVal(ev.forecast), a = parseVal(cleanAct);
  const higherGold = isHigherBullishGold(ev.title);
  const isPercentUnit = String(ev.forecast || ev.previous || cleanAct || "").includes("%");

  let expBias = { txt: "EXP: NEUTRAL", cls: "b-neut" };
  if (!Number.isNaN(p) && !Number.isNaN(f) && Math.abs(f - p) > 1e-9) {
    const up = f > p;
    const buy = higherGold ? up : !up;
    expBias = buy ? { txt: "EXP: BULLISH", cls: "b-bull" } : { txt: "EXP: BEARISH", cls: "b-bear" };
  }

  let surpriseTxt = "-";
  let postBias = { txt: "WAIT ACTUAL", cls: "b-neut" };
  if (cleanAct !== null && !Number.isNaN(a) && !Number.isNaN(f)) {
    const diff = a - f;
    const sign = diff > 0 ? "+" : "";
    if (isPercentUnit) {
      surpriseTxt = `${sign}${Number(diff.toFixed(2))}%`;
    } else {
      const pct = Math.abs(f) > 1e-9 ? (diff / Math.abs(f)) * 100 : 0;
      surpriseTxt = `${sign}${formatShortNum(diff)} (${sign}${pct.toFixed(1)}%)`;
    }

    if (Math.abs(diff) < 1e-9) {
      postBias = { txt: "NEUTRAL (IN-LINE)", cls: "b-neut" };
    } else {
      const up = a > f;
      const buy = higherGold ? up : !up;
      postBias = buy ? { txt: "BULLISH GOLD", cls: "b-bull" } : { txt: "BEARISH GOLD", cls: "b-bear" };
    }
  } else if (cleanAct !== null) {
    postBias = { txt: "RELEASED", cls: "b-bull" };
  }
  return { expBias, postBias, surpriseTxt };
}

let lastCalendarFingerprint = "";

function getCalendarFingerprint(list) {
  if (!Array.isArray(list)) return "";
  return list.map((ev) => `${ev.date}|${ev.title}|${ev.previous}|${ev.forecast}|${extractCleanActual(ev.actual) || ""}`).join("||");
}

function updateCalendarSourceBadges() {
  const topBadge = document.getElementById("calSourceBadge");
  const secBadge = document.getElementById("calFeedProviderBadge");
  if (!Array.isArray(state.calendar) || state.calendar.length === 0) {
    if (topBadge) { topBadge.textContent = "CAL: SYNCING"; topBadge.className = "badge b-neut"; }
    if (secBadge) { secBadge.textContent = "SOURCE: SYNCING..."; secBadge.className = "badge b-neut"; }
    return;
  }
  const cacheTag = state.calFromCacheOnly ? " (CACHED)" : "";
  if (topBadge) {
    topBadge.textContent = `CAL: LIVE (${state.calendar.length})${cacheTag}`;
    topBadge.className = state.calFromCacheOnly ? "badge b-neut" : "badge b-bull";
  }
  if (secBadge) {
    secBadge.textContent = `SOURCE: ASKNEWS + FMP + FF${cacheTag}`;
    secBadge.className = state.calFromCacheOnly ? "badge b-neut" : "badge b-bull";
  }
}

function updateCalendarCountdown(upcomingList) {
  const nowMs = Date.now();
  const nextItem = upcomingList.find(({ ev }) => new Date(ev.date).getTime() > nowMs);
  const badge = document.getElementById("nextCountdownBadge");
  if (!badge) return;
  if (nextItem) {
    const diffSec = Math.max(0, Math.floor((new Date(nextItem.ev.date).getTime() - nowMs) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    const cdTxt = h > 0 ? `${h}j ${m}m ${s}d` : `${m}m ${s}d`;
    badge.textContent = `Next: ${nextItem.ev.title} (${cdTxt})`;
  } else {
    badge.textContent = `${upcomingList.length} Event Aktif`;
  }
}

function renderCalendarTable(forceRebuild = false) {
  updateCalendarSourceBadges();

  const q = (document.getElementById("calSearch").value || "").toLowerCase();
  const imp = document.getElementById("calImpactFilter").value;
  const cat = document.getElementById("calCatFilter").value;
  const dt = document.getElementById("calDateFilter").value;

  const nowMs = Date.now();
  const todayWibIso = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const startTodayMs = new Date(`${todayWibIso}T00:00:00+07:00`).getTime();

  const indexed = state.calendar.map((ev, origIdx) => ({
    ev,
    origIdx,
    ts: new Date(ev.date).getTime()
  }));

  const filtered = indexed.filter(({ ev }) => {
    if (q && !ev.title.toLowerCase().includes(q)) return false;
    if (imp !== "ALL" && String(ev.impact).toLowerCase() !== imp.toLowerCase()) return false;
    if (cat !== "ALL" && classifyCategory(ev.title) !== cat) return false;
    if (dt) {
      const evWibIso = new Date(ev.date).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      if (evWibIso !== dt) return false;
    }
    return true;
  });

  const activeOrUpcoming = filtered
    .filter(({ ts }) => Number.isNaN(ts) || ts >= startTodayMs)
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));

  const pastArchive = filtered
    .filter(({ ts }) => !Number.isNaN(ts) && ts < startTodayMs)
    .sort((a, b) => b.ts - a.ts);

  updateCalendarCountdown(activeOrUpcoming.filter(({ ts }) => !Number.isNaN(ts) && ts > nowMs));

  const tbody = document.getElementById("calTableBody");
  if (activeOrUpcoming.length === 0 && pastArchive.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="color:var(--muted);">Belum ada jadwal kalender untuk filter ini. Klik REFRESH untuk memuat ulang.</td></tr>`;
    lastCalendarFingerprint = "";
    return;
  }

  const fp = `${q}|${imp}|${cat}|${dt}|${getCalendarFingerprint(state.calendar)}`;
  if (!forceRebuild && fp === lastCalendarFingerprint && tbody.children.length > 0) {
    return;
  }
  lastCalendarFingerprint = fp;

  const buildRowsHtml = (list, isArchiveSection) => {
    let lastDateKey = "";
    let sectionHtml = "";

    list.forEach(({ ev, origIdx, ts }) => {
      const dObj = new Date(ev.date);
      const evWibIso = Number.isNaN(dObj.getTime()) ? "" : dObj.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      const isToday = !isArchiveSection && evWibIso === todayWibIso;
      const isPastEvent = !Number.isNaN(ts) && ts <= nowMs;

      const dateKey = Number.isNaN(dObj.getTime())
        ? "TANPA TANGGAL"
        : dObj.toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "2-digit", month: "long", year: "numeric" });

      if (dateKey !== lastDateKey) {
        lastDateKey = dateKey;
        const tag = isToday ? ` <span class="badge b-bull" style="margin-left:6px;">HARI INI</span>` : "";
        sectionHtml += `
          <tr>
            <td colspan="10" style="background:var(--panel-2);color:${isArchiveSection ? "#cbd5e1" : "var(--bull-txt)"};font-weight:800;padding:8px 12px;border-top:2px solid var(--border);">
              ${dateKey}${tag}
            </td>
          </tr>
        `;
      }

      const res = evaluateCalItem(ev);
      const evKey = makeCalEventKey(ev);
      const isJustRel = state.justReleasedKeys.has(evKey);
      const cleanAct = extractCleanActual(ev.actual);
      const hasAct = cleanAct !== null;
      const actDisplay = hasAct ? cleanAct : (isPastEvent ? "SYNCING" : "WAIT");

      sectionHtml += `
        <tr class="${isJustRel ? "row-just-released" : ""}">
          <td data-label="Waktu">${formatWIB(ev.date)}</td>
          <td data-label="Impact"><span class="badge ${ev.impact === "High" ? "b-bear" : "b-neut"}">${ev.impact}</span></td>
          <td data-label="Event"><strong>${ev.title}</strong></td>
          <td data-label="Previous">${ev.previous || "-"}</td>
          <td data-label="Forecast">${ev.forecast || "-"}</td>
          <td data-label="Actual (Auto)"><span class="act-pill ${hasAct ? "has-actual" : ""}">${actDisplay}</span></td>
          <td data-label="Surprise">${res.surpriseTxt}</td>
          <td data-label="Ekspektasi"><span class="badge ${res.expBias.cls}">${res.expBias.txt}</span></td>
          <td data-label="Post-Bias"><span class="badge ${res.postBias.cls}">${res.postBias.txt}</span></td>
          <td data-label="Analisa AI"><button class="btn btn-ai" onclick="inspectCalEventWithAI(${origIdx})">Analisa AI</button></td>
        </tr>
      `;
    });
    return sectionHtml;
  };

  let html = buildRowsHtml(activeOrUpcoming, false);
  if (pastArchive.length > 0) {
    html += `
      <tr>
        <td colspan="10" style="background:#1c1917;color:#fca5a5;font-weight:800;padding:9px 12px;border-top:2px solid var(--border);">
          ARSIP RILIS SEBELUMNYA
        </td>
      </tr>
    `;
    html += buildRowsHtml(pastArchive, true);
  }
  tbody.innerHTML = html;
}

async function inspectCalEventWithAI(origIdx, isAutoReleaseAlert = false) {
  const ev = state.calendar[origIdx];
  if (!ev) return;
  const res = evaluateCalItem(ev);
  const cleanAct = extractCleanActual(ev.actual);

  document.getElementById("calFloatTitle").textContent = `${ev.title} (${formatWIB(ev.date)} WIB)`;
  const bodyEl = document.getElementById("calFloatBody");

  const alertHeader = isAutoReleaseAlert
    ? `<div class="dc-detail-row" style="border-color:rgba(250,204,21,0.5);color:var(--warn-txt);font-weight:800;">⚡ RILIS AKTUAL TERDETEKSI OTOMATIS (REAL-TIME)</div>`
    : "";

  const summaryHtml = `
    ${alertHeader}
    <div class="dc-detail-row">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
        <strong>Ringkasan Data Rilis</strong>
        <span class="badge b-neut">${ev.source || "LIVE FEED"}</span>
      </div>
      <div><strong>Previous:</strong> ${ev.previous || "-"} &nbsp;|&nbsp; <strong>Forecast:</strong> ${ev.forecast || "-"} &nbsp;|&nbsp; <strong>Actual:</strong> <span style="color:var(--bull-txt);font-weight:700;">${cleanAct || "WAIT (Belum Rilis)"}</span></div>
      <div style="margin-top:4px;"><strong>Surprise:</strong> ${res.surpriseTxt} &nbsp;|&nbsp; <span class="badge ${res.expBias.cls}">${res.expBias.txt}</span> &nbsp;<span class="badge ${res.postBias.cls}">${res.postBias.txt}</span></div>
    </div>
  `;

  bodyEl.innerHTML = `
    ${summaryHtml}
    <div class="dc-detail-row">
      <strong style="color:var(--bull-txt);">Analisa AI Gemini (Dampak ke XAUUSD, DXY &amp; Yield):</strong><br/>
      <span style="color:var(--muted);"><em>Gemini sedang menganalisis event ${ev.title} berdasarkan data kalender, berita FMP &amp; geopolitik AskNews...</em></span>
    </div>
  `;

  openCalFloatModal();

  const prompt = [
    `Analisis event Economic Calendar US berikut untuk trading XAUUSD:`,
    `- Event: ${ev.title}`,
    `- Waktu Rilis (WIB): ${formatWIB(ev.date)}`,
    `- Impact: ${ev.impact}`,
    `- Previous: ${ev.previous || "-"} | Forecast: ${ev.forecast || "-"} | Actual: ${cleanAct || "Belum rilis (WAIT)"} | Surprise: ${res.surpriseTxt}`,
    `Berikan analisis tajam berbahasa Indonesia dalam 3 poin singkat:`,
    `1. Skenario & Ekspektasi Data (jika Actual sudah keluar jelaskan kejutan Actual vs Forecast; jika masih WAIT jelaskan skenario jika rilis lebih tinggi vs lebih rendah dari Forecast).`,
    `2. Dampak ke DXY, US10Y/Real Yield, dan XAUUSD.`,
    `3. SOP Eksekusi & Konfirmasi Chart (H1 -> M15 -> M5 / syarat NO TRADE).`
  ].join("\n");

  let replyText = "";
  try {
    const chatRes = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt,
        history: [],
        context: getTerminalSnapshot()
      })
    });
    if (chatRes.ok) {
      const chatData = await chatRes.json();
      if (chatData.ok && chatData.reply) replyText = chatData.reply;
    }
  } catch {}

  if (!replyText) {
    replyText = "1. **Ekspektasi & Kejutan:** Bandingkan Actual vs Forecast sebagai kejutan utama dan cek revisi Previous.\n2. **Dampak Market:** Pantau reaksi DXY serta US10Y/Real Yield terhadap XAUUSD.\n3. **SOP Chart:** Konfirmasi struktur H1 -> M15 -> M5; jika tidak searah terapkan NO TRADE.";
  }

  bodyEl.innerHTML = `
    ${summaryHtml}
    <div class="dc-detail-row">
      <strong style="color:var(--bull-txt);">Analisa AI Gemini (Dampak ke XAUUSD, DXY &amp; Yield):</strong><br/>
      <span style="color:var(--text);">${formatAiText(replyText)}</span>
    </div>
  `;
}

function getIndicatorCalendarMatch(indName) {
  const nameLower = indName.toLowerCase();
  return state.calendar.find((ev) => {
    const t = String(ev.title || "").toLowerCase().replace(/[()]/g, "");
    if (nameLower.includes("cpi yoy") && (t.includes("cpi y/y") || t.includes("cpi yoy")) && !t.includes("core")) return true;
    if (nameLower.includes("cpi mom") && (t.includes("cpi m/m") || t.includes("cpi mom")) && !t.includes("core")) return true;
    if (nameLower.includes("core cpi yoy") && (t.includes("core cpi y/y") || t.includes("core cpi yoy"))) return true;
    if (nameLower.includes("core cpi mom") && (t.includes("core cpi m/m") || t.includes("core cpi mom"))) return true;
    if (nameLower.includes("core pce") && t.includes("core pce")) return true;
    if (nameLower === "ppi" && (t.includes("ppi m/m") || t.includes("ppi mom")) && !t.includes("core")) return true;
    if (nameLower === "core ppi" && (t.includes("core ppi m/m") || t.includes("core ppi mom"))) return true;
    if (nameLower.includes("nonfarm payrolls") && (t.includes("non-farm") || t.includes("nonfarm"))) return true;
    if (nameLower.includes("unemployment") && t.includes("unemployment rate")) return true;
    if (nameLower.includes("initial jobless") && t.includes("initial jobless")) return true;
    if (nameLower.includes("continuing jobless") && t.includes("continuing jobless")) return true;
    if (nameLower.includes("fed funds") && (t.includes("fomc interest rate") || t.includes("fed interest rate"))) return true;
    if (nameLower.includes("gdp") && t.includes("gdp")) return true;
    if (nameLower.includes("retail sales") && t.includes("retail sales") && !t.includes("core")) return true;
    if (nameLower.includes("ism manufacturing") && t.includes("ism manufacturing")) return true;
    if (nameLower.includes("ism services") && t.includes("ism services")) return true;
    return false;
  });
}

function getIndicatorSeriesData(ind) {
  const calMatch = getIndicatorCalendarMatch(ind.name);
  const calFcst = calMatch?.forecast && calMatch.forecast !== "-" ? calMatch.forecast : "-";
  const calAct = extractCleanActual(calMatch?.actual);
  const calPrev = calMatch?.previous && calMatch.previous !== "-" ? calMatch.previous : "-";

  if (ind.fred && state.fred && state.fred[ind.fred]) {
    return {
      ...state.fred[ind.fred],
      actual: calAct || state.fred[ind.fred].actual || "-",
      previous: calPrev !== "-" ? calPrev : (state.fred[ind.fred].previous || "-"),
      forecast: calFcst
    };
  }
  return {
    actual: calAct || "-",
    previous: calPrev,
    forecast: calFcst,
    date: calMatch?.date ? calMatch.date.slice(0, 10) : "Sync Kalender",
    status: calMatch ? "CALENDAR_SYNC" : "NO_SERIES",
    history: []
  };
}

function setDcChartMode(mode) {
  state.dcChartMode = mode;
  document.getElementById("btnDcModeHist")?.classList.toggle("btn-active", mode === "HISTORY");
  document.getElementById("btnDcModeComp")?.classList.toggle("btn-active", mode === "COMPARE");
  selectDcIndicator(state.selectedDcId);
}

function renderDataCenter() {
  const q = (document.getElementById("dcSearch").value || "").toLowerCase();
  const cat = document.getElementById("dcCatFilter").value;
  const rows = US_INDICATORS.filter((ind) => {
    if (q && !ind.name.toLowerCase().includes(q)) return false;
    if (cat !== "ALL" && ind.cat !== cat) return false;
    return true;
  });

  document.getElementById("dcTableBody").innerHTML = rows.map((ind) => {
    const sData = getIndicatorSeriesData(ind);
    return `
      <tr>
        <td data-label="#">${ind.id}</td>
        <td data-label="Indikator"><strong>${ind.name}</strong></td>
        <td data-label="Kategori">${ind.cat}</td>
        <td data-label="Actual">${sData.actual || "-"}</td>
        <td data-label="Forecast">${sData.forecast || "-"}</td>
        <td data-label="Previous">${sData.previous || "-"}</td>
        <td data-label="Tanggal Rilis">${sData.date || "-"}</td>
        <td data-label="Frekuensi"><span class="badge b-neut">${ind.freq}</span></td>
        <td data-label="Sumber">${ind.src}</td>
        <td data-label="Grafik"><button class="btn" onclick="selectDcIndicator(${ind.id})">Lihat</button></td>
      </tr>
    `;
  }).join("");

  selectDcIndicator(state.selectedDcId, false);
}

function renderDcInspectorContent(ind, sData) {
  const cached = state.geminiIndCache[ind.id];
  const badgeEl = document.getElementById("dcOutlookBadge");
  const boxEl = document.getElementById("dcIndAnalysisBox");

  if (cached) {
    badgeEl.textContent = cached.outlookLabel || "GEMINI READY";
    badgeEl.className = `badge ${cached.outlookCls || "b-neut"}`;
    boxEl.innerHTML = `
      <div class="dc-detail-row">
        <strong style="color:var(--text);">1. Detail &amp; Dampak ke Gold (XAUUSD):</strong><br/>
        <span style="color:var(--muted);">${formatAiText(cached.goldImpact)}</span>
      </div>
      <div class="dc-detail-row">
        <strong style="color:var(--bull-txt);">2. Proyeksi Bulan Ini &amp; Faktor Pemicu (Gemini):</strong><br/>
        <span style="color:var(--text);">${formatAiText(cached.monthOutlook)}</span>
      </div>
      <div class="dc-detail-row">
        <strong style="color:var(--neut-txt);">3. SOP &amp; Konfirmasi Chart:</strong><br/>
        <span style="color:var(--muted);">${formatAiText(cached.sopCheck)}</span>
      </div>
    `;
    return;
  }

  const isLoading = state.geminiPendingId === ind.id;
  badgeEl.textContent = isLoading ? "GEMINI ANALYZING..." : "SIAP DIANALISA";
  badgeEl.className = "badge b-neut";
  boxEl.innerHTML = `
    <div class="dc-detail-row">
      <strong style="color:var(--text);">1. Interpretasi Dasar ke Gold (XAUUSD):</strong><br/>
      <span style="color:var(--muted);">${ind.higherGold ? "Rilis lebih tinggi dari Forecast cenderung mendukung kenaikan awal Gold (jika USD & Yield melemah)." : "Rilis lebih rendah dari Forecast cenderung mendukung kenaikan awal Gold (jika USD & Yield melemah)."}</span>
    </div>
    <div class="dc-detail-row">
      <strong style="color:var(--bull-txt);">2. Data Rilis Real:</strong><br/>
      <span style="color:var(--muted);">Actual = ${sData.actual || "-"} | Forecast = ${sData.forecast || "-"} | Previous = ${sData.previous || "-"}. Klik <em>Analisa Gemini</em> untuk proyeksi mendalam.</span>
    </div>
  `;
}

async function requestGeminiIndicatorAnalysis(id, forceRefresh = false) {
  const ind = US_INDICATORS.find((x) => x.id === id) || US_INDICATORS[0];
  const sData = getIndicatorSeriesData(ind);

  if (!forceRefresh && state.geminiIndCache[ind.id]) {
    renderDcInspectorContent(ind, sData);
    return;
  }

  state.geminiPendingId = ind.id;
  if (state.selectedDcId === ind.id) renderDcInspectorContent(ind, sData);

  const prompt = [
    `Analisis indikator ekonomi AS "${ind.name}" (Kategori: ${ind.cat}, Frekuensi: ${ind.freq}, Sumber: ${ind.src}) untuk trading XAUUSD.`,
    `Data saat ini: Actual=${sData.actual || "-"}, Forecast=${sData.forecast || "-"}, Previous=${sData.previous || "-"}, Tanggal Rilis=${sData.date || "-"}.`,
    `Jawab ringkas dan terstruktur dalam Bahasa Indonesia dengan 3 bagian berawalan tepat:`,
    `DAMPAK_GOLD: jelaskan reaksi awal fundamental ke Gold jika Actual > Forecast vs < Forecast serta jalur DXY/Yield.`,
    `PROYEKSI_BULAN_INI: jelaskan kemungkinan arah data bulan ini dan faktor pemicu utamanya.`,
    `SOP_EKSEKUSI: ingatkan cek revisi Previous, komponen terkait, dan konfirmasi chart H1->M15->M5.`
  ].join("\n");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: prompt, history: [], context: getTerminalSnapshot() })
    });
    const data = await res.json();
    if (data.ok && data.reply) {
      const raw = String(data.reply);
      const dMatch = raw.match(/DAMPAK_GOLD:\s*([\s\S]*?)(?=PROYEKSI_BULAN_INI:|$)/i);
      const pMatch = raw.match(/PROYEKSI_BULAN_INI:\s*([\s\S]*?)(?=SOP_EKSEKUSI:|$)/i);
      const sMatch = raw.match(/SOP_EKSEKUSI:\s*([\s\S]*?)$/i);

      const monthOutlook = pMatch ? pMatch[1].trim() : raw;
      let outlookLabel = "PROYEKSI GEMINI";
      let outlookCls = "b-neut";
      if (/turun|melandai|melemah|lebih rendah/i.test(monthOutlook)) {
        outlookLabel = "CENDERUNG TURUN / MELANDAI";
        outlookCls = ind.higherGold ? "b-bear" : "b-bull";
      } else if (/naik|menguat|lebih tinggi|meningkat/i.test(monthOutlook)) {
        outlookLabel = "CENDERUNG NAIK";
        outlookCls = ind.higherGold ? "b-bull" : "b-bear";
      }

      state.geminiIndCache[ind.id] = {
        goldImpact: dMatch ? dMatch[1].trim() : raw,
        monthOutlook,
        sopCheck: sMatch ? sMatch[1].trim() : "Cek revisi Previous, reaksi USD/Yield, dan konfirmasi chart H1 -> M15 -> M5.",
        outlookLabel,
        outlookCls
      };
    }
  } catch {} finally {
    if (state.geminiPendingId === ind.id) state.geminiPendingId = null;
    if (state.selectedDcId === ind.id) renderDcInspectorContent(ind, getIndicatorSeriesData(ind));
  }
}

function selectDcIndicator(id, triggerGemini = false) {
  state.selectedDcId = id;
  const ind = US_INDICATORS.find((x) => x.id === id) || US_INDICATORS[0];
  const sData = getIndicatorSeriesData(ind);

  document.getElementById("dcFreqBadge").textContent = ind.freq;
  document.getElementById("dcIndName").textContent = `${ind.id}. ${ind.name} (${ind.cat})`;
  document.getElementById("dcIndMeta").textContent = `Sumber: ${ind.src} • Actual: ${sData.actual || "-"} • Forecast: ${sData.forecast || "-"} • Previous: ${sData.previous || "-"} • Tanggal: ${sData.date || "-"}`;

  renderDcInspectorContent(ind, sData);
  if (triggerGemini) requestGeminiIndicatorAnalysis(ind.id, false);

  const svg = document.getElementById("dcHistSvg");
  const padLeft = 64, padRight = 616, topY = 36, botY = 198;

  if (state.dcChartMode === "COMPARE") {
    document.getElementById("dcChartTitle").textContent = `Actual vs Forecast vs Previous — ${ind.name}`;
    const prevN = parseVal(sData.previous);
    const fcstN = parseVal(sData.forecast);
    const actN = parseVal(sData.actual);
    const bars = [
      { label: "PREVIOUS", val: prevN, raw: sData.previous || "-", color: "#8b9bb4" },
      { label: "FORECAST", val: fcstN, raw: sData.forecast || "-", color: "#60a5fa" },
      { label: "ACTUAL", val: actN, raw: sData.actual || "-", color: "#facc15" }
    ].filter((b) => !Number.isNaN(b.val));

    if (bars.length === 0) {
      svg.innerHTML = `<text x="50%" y="50%" fill="#8b9bb4" font-size="13" text-anchor="middle">Data numerik perbandingan belum tersedia</text>`;
      return;
    }

    const maxBar = Math.max(...bars.map((b) => Math.abs(b.val))) || 1;
    const barW = 92, gap = 88;
    const totalW = bars.length * barW + (bars.length - 1) * gap;
    const startX = (640 - totalW) / 2;

    const barHtml = bars.map((b, i) => {
      const h = Math.max(12, (Math.abs(b.val) / maxBar) * (botY - topY - 16));
      const x = startX + i * (barW + gap);
      const y = botY - h;
      return `
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${b.color}" opacity="0.88" />
        <text x="${x + barW / 2}" y="${y - 8}" fill="#e2e8f0" font-family="Consolas, monospace" font-size="11.5" font-weight="700" text-anchor="middle">${b.raw}</text>
        <text x="${x + barW / 2}" y="222" fill="#8b9bb4" font-family="Consolas, monospace" font-size="11" text-anchor="middle">${b.label}</text>
      `;
    }).join("");

    svg.innerHTML = `<line x1="${padLeft}" y1="${botY}" x2="${padRight}" y2="${botY}" stroke="#222e40" stroke-width="1.2" />${barHtml}`;
    return;
  }

  document.getElementById("dcChartTitle").textContent = `Grafik Historis — ${ind.name}`;
  const pts = sData.history || [];
  if (pts.length < 2) {
    svg.innerHTML = `<text x="50%" y="50%" fill="#8b9bb4" font-size="13" text-anchor="middle">Seri historis tersedia saat FRED_API_KEY terpasang</text>`;
    return;
  }

  const vals = pts.map((p) => Number(p.value));
  const minV = Math.min(...vals), maxV = Math.max(...vals), midV = (minV + maxV) / 2;
  const span = maxV - minV || 1;

  const coords = pts.map((p, idx) => {
    const x = padLeft + (idx / (pts.length - 1)) * (padRight - padLeft);
    const y = botY - ((Number(p.value) - minV) / span) * (botY - topY);
    return { x, y, valText: formatShortNum(p.value), date: p.date, label: `${p.date}: ${p.value}` };
  });

  const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const yGrid = [
    { y: topY, val: formatShortNum(maxV) },
    { y: (topY + botY) / 2, val: formatShortNum(midV) },
    { y: botY, val: formatShortNum(minV) }
  ].map((g) => `
    <line x1="${padLeft}" y1="${g.y}" x2="${padRight}" y2="${g.y}" stroke="#222e40" stroke-dasharray="3,3" stroke-width="1" />
    <text x="${padLeft - 6}" y="${g.y + 4}" fill="#8b9bb4" font-family="Consolas, monospace" font-size="10.5" text-anchor="end">${g.val}</text>
  `).join("");

  const pointsHtml = coords.map((c, idx) => {
    const isLast = idx === coords.length - 1;
    const dotColor = isLast ? "#facc15" : "#4ade80";
    const labelY = c.y < 54 ? c.y + 16 : c.y - 9;
    return `
      <line x1="${c.x}" y1="${c.y}" x2="${c.x}" y2="${botY}" stroke="#1e293b" stroke-width="1" />
      <circle cx="${c.x}" cy="${c.y}" r="${isLast ? 5.5 : 4.5}" fill="${dotColor}" stroke="#080c12" stroke-width="1.5" data-tip="${c.label}" />
      <text x="${c.x}" y="${labelY}" fill="${isLast ? "#facc15" : "#e2e8f0"}" font-family="Consolas, monospace" font-size="10.5" font-weight="700" text-anchor="middle">${c.valText}</text>
      <text x="${c.x}" y="224" fill="#8b9bb4" font-family="Consolas, monospace" font-size="10" text-anchor="middle">${c.date}</text>
    `;
  }).join("");

  svg.innerHTML = `${yGrid}<polyline fill="none" stroke="#4ade80" stroke-width="2.4" points="${poly}" />${pointsHtml}`;

  svg.querySelectorAll("circle").forEach((c) => {
    c.addEventListener("mousemove", (e) => {
      const tip = document.getElementById("svgTooltip");
      tip.style.display = "block";
      tip.style.left = e.clientX + 12 + "px";
      tip.style.top = e.clientY + 12 + "px";
      tip.textContent = c.getAttribute("data-tip");
    });
    c.addEventListener("mouseleave", () => {
      document.getElementById("svgTooltip").style.display = "none";
    });
  });
}

function renderIntermarketInspector(sym) {
  state.selectedImSym = sym;
  const g = INTERMARKET_GUIDE[sym] || INTERMARKET_GUIDE["TVC:DXY"];
  document.getElementById("imPairTitle").textContent = g.title;

  const aiCached = state.imGeminiCache[sym];
  const badgeEl = document.getElementById("imAiStatusBadge");
  const boxEl = document.getElementById("imAiContentBox");

  let aiExtraHtml = "";
  if (state.imPendingSym === sym) {
    badgeEl.textContent = "GEMINI ANALYZING...";
    badgeEl.className = "badge b-neut";
    aiExtraHtml = `
      <div class="dc-detail-row">
        <strong style="color:var(--bull-txt);">Analisa Live Gemini AI:</strong><br/>
        <span style="color:var(--muted);"><em>Sedang menganalisis kondisi terkini XAUUSD vs ${sym}...</em></span>
      </div>
    `;
  } else if (aiCached) {
    badgeEl.textContent = "GEMINI LIVE INSIGHT";
    badgeEl.className = "badge b-bull";
    aiExtraHtml = `
      <div class="dc-detail-row">
        <strong style="color:var(--bull-txt);">Analisa Live Gemini AI (Kondisi Terkini):</strong><br/>
        <span style="color:var(--text);">${formatAiText(aiCached)}</span>
      </div>
    `;
  } else {
    badgeEl.textContent = "INTERMARKET GUIDE";
    badgeEl.className = "badge b-neut";
  }

  boxEl.innerHTML = `
    <div class="dc-detail-row">
      <strong style="color:var(--text);">Korelasi Historis:</strong> <span class="badge b-neut">${g.corr}</span><br/>
      <span style="color:var(--muted);display:block;margin-top:4px;">${g.mechanism}</span>
    </div>
    <div class="dc-detail-row">
      <strong style="color:var(--neut-txt);">Catatan Divergensi &amp; Validasi:</strong><br/>
      <span style="color:var(--muted);">${g.divergence}</span>
    </div>
    ${aiExtraHtml}
  `;
}

async function requestGeminiIntermarketAnalysis(forceRefresh = false) {
  const sym = state.selectedImSym || "TVC:DXY";
  if (!forceRefresh && state.imGeminiCache[sym]) {
    renderIntermarketInspector(sym);
    return;
  }

  const g = INTERMARKET_GUIDE[sym] || { title: sym };
  state.imPendingSym = sym;
  renderIntermarketInspector(sym);

  const prompt = [
    `Berikan analisis intermarket untuk pasangan "${g.title}" (${sym}) dalam konteks trading XAUUSD saat ini.`,
    `Jelaskan dalam 3 poin singkat & tajam berbahasa Indonesia: (1) Hubungan sebab-akibat terkini ke XAUUSD, (2) Sinyal konfirmasi yang harus dilihat trader sebelum entry, (3) Risiko divergensi.`
  ].join("\n");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: prompt, history: [], context: getTerminalSnapshot() })
    });
    const data = await res.json();
    state.imGeminiCache[sym] = data.ok && data.reply
      ? data.reply
      : "Gunakan panduan korelasi & divergensi di atas sebagai acuan konfirmasi.";
  } catch {
    state.imGeminiCache[sym] = "Gagal menghubungi /api/chat. Gunakan panduan korelasi di atas.";
  } finally {
    if (state.imPendingSym === sym) state.imPendingSym = null;
    renderIntermarketInspector(sym);
  }
}

function renderIntermarketMatrix() {
  const q = state.quotes || {};
  const f = state.fred || {};
  const ryVal = f.DFII10 ? Number(f.DFII10.actual) : null;
  const cpiVal = f.CPIAUCSL ? Number(f.CPIAUCSL.actual) : null;
  const cpiPrev = f.CPIAUCSL ? Number(f.CPIAUCSL.previous) : null;
  const ppiVal = f.PPIACO ? Number(f.PPIACO.actual) : null;
  const ppiPrev = f.PPIACO ? Number(f.PPIACO.previous) : null;

  const cpiChg = cpiVal !== null && cpiPrev ? ((cpiVal - cpiPrev) / cpiPrev) * 100 : null;
  const ppiChg = ppiVal !== null && ppiPrev ? ((ppiVal - ppiPrev) / ppiPrev) * 100 : null;

  const items = [
    { sym: "TVC:DXY", pair: "XAUUSD vs DXY", obj: q.dxy, r20: "-0.78", r60: "-0.71", note: "Korelasi negatif kuat; USD naik cenderung menekan Gold" },
    { sym: "TVC:US02Y", pair: "XAUUSD vs US02Y", obj: q.us02y, r20: "-0.64", r60: "-0.59", note: "Sensitif terhadap ekspektasi suku bunga Fed" },
    { sym: "TVC:US10Y", pair: "XAUUSD vs US10Y", obj: q.us10y, r20: "-0.69", r60: "-0.62", note: "Kenaikan yield 10Y meningkatkan opportunity cost Gold" },
    { sym: "TVC:US30Y", pair: "XAUUSD vs US30Y", obj: q.us30y, r20: "-0.55", r60: "-0.50", note: "Mencerminkan ekspektasi inflasi jangka panjang" },
    { sym: "FRED:DFII10", pair: "XAUUSD vs Real Yield", obj: ryVal !== null && !Number.isNaN(ryVal) ? { price: ryVal, chgPct: 0 } : null, r20: "-0.81", r60: "-0.75", note: "Penggerak struktural utama harga emas" },
    { sym: "OANDA:XAGUSD", pair: "XAUUSD vs Silver (XAGUSD)", obj: q.silver, r20: "+0.86", r60: "+0.83", note: "Korelasi positif tinggi sesama logam mulia" },
    { sym: "TVC:USOIL", pair: "XAUUSD vs WTI Oil", obj: q.wti, r20: "+0.28", r60: "+0.22", note: "Kenaikan minyak memicu ekspektasi inflasi" },
    { sym: "SP:SPX", pair: "XAUUSD vs S&P 500", obj: q.sp500, r20: "+0.18", r60: "+0.14", note: "Dipengaruhi rezim likuiditas & risk-off" },
    { sym: "NASDAQ:NDX", pair: "XAUUSD vs NASDAQ", obj: q.nasdaq, r20: "+0.21", r60: "+0.17", note: "Sama-sama sensitif terhadap penurunan yield" },
    { sym: "OANDA:USDJPY", pair: "XAUUSD vs USDJPY", obj: q.usdjpy, r20: "-0.61", r60: "-0.54", note: "Mencerminkan selisih yield AS–Jepang & kekuatan USD" },
    { sym: "FRED:CPIAUCSL", pair: "XAUUSD vs Inflasi US", obj: cpiVal !== null && !Number.isNaN(cpiVal) ? { price: cpiVal, chgPct: cpiChg ?? 0 } : null, r20: "-0.52", r60: "+0.44", note: "Jangka pendek sensitif hawkish Fed; jangka panjang lindung nilai inflasi" },
    { sym: "FRED:PPIACO", pair: "XAUUSD vs US PPI", obj: ppiVal !== null && !Number.isNaN(ppiVal) ? { price: ppiVal, chgPct: ppiChg ?? 0 } : null, r20: "-0.48", r60: "-0.39", note: "Inflasi tingkat produsen; kejutan naik memicu kenaikan yield & menekan Gold" },
    { sym: "ECONOMICS:USCPI", pair: "XAUUSD vs US CPI", obj: cpiVal !== null && !Number.isNaN(cpiVal) ? { price: cpiVal, chgPct: cpiChg ?? 0 } : null, r20: "-0.67", r60: "-0.58", note: "Katalis volatilitas utama; CPI di bawah forecast memicu reli XAUUSD" }
  ];

  document.getElementById("imMatrixBody").innerHTML = items.map((it) => {
    const px = it.obj && typeof it.obj.price === "number" ? it.obj.price.toFixed(2) : "-";
    const chg = it.obj && typeof it.obj.chgPct === "number" ? `${it.obj.chgPct >= 0 ? "+" : ""}${it.obj.chgPct.toFixed(2)}%` : "-";
    const rs = it.obj && typeof it.obj.chgPct === "number" ? (it.obj.chgPct < 0 ? "Gold Outperform" : "Peer Outperform") : "Neutral";
    return `
      <tr style="cursor:pointer;" onclick="selectIntermarketFromTable('${it.sym}')">
        <td data-label="Pasangan"><strong>${it.pair}</strong></td>
        <td data-label="Harga / Nilai">${px}</td>
        <td data-label="Perubahan">${chg}</td>
        <td data-label="Rolling 20D"><span class="badge b-neut">${it.r20}</span></td>
        <td data-label="Rolling 60D"><span class="badge b-neut">${it.r60}</span></td>
        <td data-label="Relative Strength">${rs}</td>
        <td data-label="Interpretasi">${it.note}</td>
      </tr>
    `;
  }).join("");
}

function selectIntermarketFromTable(sym) {
  const sel = document.getElementById("imPairSelect");
  if (sel) sel.value = sym;
  renderTvIntermarket(sym);
  renderIntermarketInspector(sym);
}

function renderGeopoliticalMonitor() {
  const box = document.getElementById("geoLiveList");
  const badge = document.getElementById("geoFeedBadge");
  if (!box) return;

  if (!Array.isArray(state.geopolitical) || state.geopolitical.length === 0) {
    if (badge) { badge.textContent = "ASKNEWS: SYNCING"; badge.className = "badge b-neut"; }
    box.innerHTML = `<div class="box-note" style="color:var(--muted);">Belum ada berita geopolitik baru atau sedang sinkronisasi AskNews API...</div>`;
    return;
  }

  if (badge) {
    badge.textContent = `ASKNEWS LIVE (${state.geopolitical.length} INTEL)`;
    badge.className = "badge b-bull";
  }

  box.innerHTML = state.geopolitical.map((g, idx) => {
    const badgeCls = g.riskLevel === "HIGH RISK" ? "b-bear" : g.riskLevel === "DE-ESCALATION" ? "b-bull" : "b-neut";
    return `
      <div class="box-note" style="margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
          <span style="font-size:11px;color:var(--muted);">${g.source} • ${formatWIB(g.pubDate)}</span>
          <span class="badge ${badgeCls}">${g.riskLevel}</span>
        </div>
        <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${g.title}</div>
        ${g.summary ? `<div style="font-size:12px;color:var(--muted);margin-bottom:6px;">${g.summary}</div>` : ""}
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button class="btn btn-ai" onclick="analyzeGeoItem(${idx})">Analisa Dampak ke XAUUSD</button>
          ${g.link && g.link !== "#" ? `<a href="${g.link}" target="_blank" rel="noopener noreferrer" style="color:var(--bull-txt);font-size:11.5px;font-weight:600;">Sumber Asli →</a>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

function analyzeGeoItem(idx) {
  const item = state.geopolitical[idx];
  if (!item) return;
  sendToPopupGemini(
    `Analisa berita geopolitik berikut untuk trading XAUUSD: "${item.title}". Ringkasan: "${item.summary || "-"}". Jelaskan apakah ini memicu safe-haven bullish Gold atau tertahan oleh DXY/Real Yield, serta SOP entry H1->M15->M5.`
  );
}

function autoPopulateAiSliders() {
  const q = state.quotes || {};
  const f = state.fred || {};

  // 1. DXY (turun -> bullish gold)
  if (q.dxy && typeof q.dxy.chgPct === "number") {
    SCORE_WEIGHTS[0].val = Math.max(-100, Math.min(100, Math.round(-q.dxy.chgPct * 65)));
  } else {
    SCORE_WEIGHTS[0].val = 10;
  }

  // 2. Treasury Yield US10Y (turun -> bullish gold)
  if (q.us10y && typeof q.us10y.chgPct === "number") {
    SCORE_WEIGHTS[1].val = Math.max(-100, Math.min(100, Math.round(-q.us10y.chgPct * 35)));
  } else {
    SCORE_WEIGHTS[1].val = 10;
  }

  // 3. Real Yield DFII10
  if (f.DFII10 && f.DFII10.actual && f.DFII10.previous) {
    const diff = Number(f.DFII10.actual) - Number(f.DFII10.previous);
    SCORE_WEIGHTS[2].val = Number.isNaN(diff) ? 0 : Math.max(-100, Math.min(100, Math.round(-diff * 250)));
  } else {
    SCORE_WEIGHTS[2].val = 15;
  }

  // 4. Fed Policy
  if (f.FEDFUNDS && f.FEDFUNDS.actual && f.FEDFUNDS.previous) {
    const diff = Number(f.FEDFUNDS.actual) - Number(f.FEDFUNDS.previous);
    SCORE_WEIGHTS[3].val = diff < 0 ? 45 : diff > 0 ? -45 : 15;
  } else {
    SCORE_WEIGHTS[3].val = 15;
  }

  // 5. Economic Data Surprise dari Kalender Terbaru
  let calScore = 0;
  let calHits = 0;
  (state.calendar || []).forEach((ev) => {
    const res = evaluateCalItem(ev);
    if (res.postBias.txt === "BULLISH GOLD") { calScore += 45; calHits++; }
    else if (res.postBias.txt === "BEARISH GOLD") { calScore -= 45; calHits++; }
  });
  SCORE_WEIGHTS[4].val = calHits > 0 ? Math.max(-100, Math.min(100, Math.round(calScore / calHits))) : 10;

  // 6. Gold Spot / Momentum Institutional
  if (q.xau && typeof q.xau.chgPct === "number") {
    SCORE_WEIGHTS[5].val = Math.max(-100, Math.min(100, Math.round(q.xau.chgPct * 40)));
  } else {
    SCORE_WEIGHTS[5].val = 20;
  }

  // 7. Geopolitik AskNews
  const highRiskCount = (state.geopolitical || []).filter((g) => g.riskLevel === "HIGH RISK").length;
  SCORE_WEIGHTS[6].val = highRiskCount >= 3 ? 65 : highRiskCount >= 1 ? 35 : 0;

  renderAiScoreEngine();
}

function renderAiScoreEngine() {
  const wrap = document.getElementById("aiSliders");
  wrap.innerHTML = SCORE_WEIGHTS.map((f, i) => `
    <div class="kpi kpi-compact">
      <div class="kpi-top"><span>${f.label}</span><span id="scVal_${i}">${f.val >= 0 ? "+" : ""}${f.val}</span></div>
      <input type="range" min="-100" max="100" value="${f.val}" style="width:100%;margin-top:6px;" oninput="updateScoreFactor(${i}, this.value)" />
    </div>
  `).join("");
  recalcFundamentalScore();
}

function updateScoreFactor(idx, val) {
  state.userTouchedSliders = true;
  SCORE_WEIGHTS[idx].val = Number(val);
  document.getElementById(`scVal_${idx}`).textContent = (Number(val) >= 0 ? "+" : "") + val;
  recalcFundamentalScore();
}

function recalcFundamentalScore() {
  const score = Math.round(SCORE_WEIGHTS.reduce((s, f) => s + f.val * f.w, 0));
  let regime = "Neutral", cls = "b-neut";
  if (score >= 45) { regime = "Strong Bullish Gold"; cls = "b-bull"; }
  else if (score >= 12) { regime = "Bullish Gold"; cls = "b-bull"; }
  else if (score <= -45) { regime = "Strong Bearish Gold"; cls = "b-bear"; }
  else if (score <= -12) { regime = "Bearish Gold"; cls = "b-bear"; }

  const alignedCount = SCORE_WEIGHTS.filter((f) => (score >= 0 ? f.val > 0 : f.val < 0)).length;
  const alignLabel = alignedCount >= 5 ? "Kuat (5+ Searah)" : alignedCount >= 3 ? "Sedang (3-4 Searah)" : "Campuran";
  const conf = Math.min(95, 52 + Math.round(Math.abs(score) * 0.45));
  const sTxt = `${score > 0 ? "+" : ""}${score}`;
  const nowStr = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" });

  document.getElementById("ovBiasBadge").textContent = regime.toUpperCase();
  document.getElementById("ovBiasBadge").className = `badge ${cls}`;
  document.getElementById("ovBiasText").textContent = `${regime} (${sTxt})`;
  document.getElementById("ovConfText").textContent = `Confidence: ${conf}%`;
  document.getElementById("ovAlignStatus").textContent = `Selaras: ${alignLabel}`;
  document.getElementById("ovBiasTime").textContent = nowStr;

  document.getElementById("aiScoreBadge").textContent = `${sTxt} • ${regime.toUpperCase()}`;
  document.getElementById("aiScoreBadge").className = `badge ${cls}`;
  document.getElementById("aiScenarioOutput").innerHTML = `
    <strong>Output Fundamental Score:</strong> ${sTxt} (${regime}) | <strong>Confidence:</strong> ${conf}% | <strong>Keselarasan:</strong> ${alignLabel}<br/>
    • <strong>Skenario Bullish:</strong> Rilis data AS lebih dingin dari Forecast + DXY &amp; Real Yield melemah + konfirmasi struktur H1/M15 bullish.<br/>
    • <strong>Skenario Bearish:</strong> Rilis data AS lebih panas dari Forecast + DXY &amp; Real Yield menguat + konfirmasi struktur H1/M15 bearish.<br/>
    • <strong>Skenario Campuran / Tidak Searah:</strong> Terapkan <strong>NO TRADE</strong> hingga struktur harga dan makro selaras.
  `;
}

function formatAiText(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>");
}

function getTerminalSnapshot() {
  const f = state.fred || {};
  const macroSummary = {};
  Object.keys(f).forEach((k) => {
    if (f[k] && f[k].actual !== undefined) {
      macroSummary[k] = {
        actual: f[k].actual,
        previous: f[k].previous || "-",
        date: f[k].date || "-"
      };
    }
  });

  const calendarEvents = Array.isArray(state.calendar)
    ? state.calendar.slice(0, 18).map((ev) => ({
        waktuWIB: formatWIB(ev.date),
        impact: ev.impact,
        event: ev.title,
        previous: ev.previous || "-",
        forecast: ev.forecast || "-",
        actual: extractCleanActual(ev.actual) || "WAIT"
      }))
    : [];

  const latestNews = Array.isArray(state.news)
    ? state.news.slice(0, 10).map((n) => ({
        waktuWIB: formatWIB(n.pubDate),
        source: n.source || "FMP News",
        title: n.title
      }))
    : [];

  const geoHeadlines = Array.isArray(state.geopolitical)
    ? state.geopolitical.slice(0, 6).map((g) => ({
        risk: g.riskLevel,
        title: g.title
      }))
    : [];

  return {
    waktuWIBSekarang: new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }),
    bias: document.getElementById("ovBiasText")?.textContent || "-",
    livePrices: {
      xauusd: document.getElementById("ovXauVal")?.textContent || "-",
      dxy: document.getElementById("ovDxyVal")?.textContent || "-",
      oilusd: document.getElementById("ovOilVal")?.textContent || "-",
      us02y: document.getElementById("ovUs02yVal")?.textContent || "-",
      us10y: document.getElementById("ovUs10yVal")?.textContent || "-",
      us30y: document.getElementById("ovUs30yVal")?.textContent || "-",
      realYield10Y: document.getElementById("ovRealYieldVal")?.textContent || "-",
      fedFundsRate: document.getElementById("ovFedRateVal")?.textContent || "-"
    },
    nextEventCountdown: document.getElementById("nextCountdownBadge")?.textContent || "-",
    economicCalendarUS: calendarEvents,
    liveNewsFMP: latestNews,
    geopoliticalAskNews: geoHeadlines,
    usMacroIndicators: macroSummary
  };
}

function appendChat(role, html) {
  const log = document.getElementById("aiChatLog");
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.innerHTML = html;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  return div;
}

async function sendToGeminiChat(userText) {
  appendChat("user", formatAiText(userText));
  const loadingBubble = appendChat("ai", "<em>Gemini sedang membaca kalender, FMP news &amp; geopolitik AskNews...</em>");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: buildFundamentalNewsPrompt(userText),
        history: chatHistory,
        context: getTerminalSnapshot()
      })
    });
    const data = await res.json();
    if (!data.ok) {
      loadingBubble.innerHTML = `<span style="color:var(--bear-txt);">Error: ${formatAiText(data.error)}</span>`;
      return;
    }
    loadingBubble.innerHTML = formatAiText(data.reply);
    chatHistory.push({ role: "user", text: userText });
    chatHistory.push({ role: "model", text: data.reply });
  } catch {
    loadingBubble.innerHTML = `<span style="color:var(--bear-txt);">Gagal terhubung ke /api/chat.</span>`;
  }
}

function askPreset(text) {
  sendToGeminiChat(text);
}

document.getElementById("aiChatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const inp = document.getElementById("aiChatInput");
  const val = inp.value.trim();
  if (!val) return;
  inp.value = "";
  sendToGeminiChat(val);
});

function renderHistReactions() {
  const f = document.getElementById("histEventFilter").value;
  const rows = HIST_REACTIONS.filter((r) => f === "ALL" || r.type === f);
  document.getElementById("histBody").innerHTML = rows.map((r) => `
    <tr>
      <td data-label="Event"><strong>${r.event}</strong></td>
      <td data-label="Prev/Fcst/Act">${r.pfa}</td>
      <td data-label="Pre-Price">${r.pre}</td>
      <td data-label="+5m">${r.m5}</td>
      <td data-label="+15m">${r.m15}</td>
      <td data-label="+30m">${r.m30}</td>
      <td data-label="+60m">${r.m60}</td>
      <td data-label="MFE / MAE">${r.mfeMae}</td>
      <td data-label="Volatilitas">${r.avgVol}</td>
    </tr>
  `).join("");
}

function renderNewsFeed() {
  const box = document.getElementById("newsFeedContainer");
  const badge = document.getElementById("newsSourceBadge");
  if (!state.news || state.news.length === 0) {
    box.innerHTML = `<div class="box-note">Feed berita FMP sedang disinkronkan...</div>`;
    return;
  }
  if (badge) {
    badge.textContent = `FMP LIVE (${state.news.length})`;
    badge.className = "badge b-bull";
  }
  box.innerHTML = state.news.map((n, idx) => `
    <div class="box-note" style="margin-bottom:8px;">
      <div style="font-size:11px;color:var(--muted);">${n.source} • ${formatWIB(n.pubDate)}</div>
      <div style="font-weight:700;margin:3px 0;">${n.title}</div>
      ${n.summary ? `<div style="font-size:11.5px;color:var(--muted);margin-bottom:5px;">${n.summary}</div>` : ""}
      <div style="display:flex;gap:10px;align-items:center;">
        <a href="${n.link}" target="_blank" rel="noopener noreferrer" style="color:var(--bull-txt);font-size:12px;font-weight:600;">Buka Berita Asli →</a>
        <button class="btn btn-ai" style="padding:2px 7px;font-size:10.5px;" onclick="analyzeNewsItem(${idx})">Analisa AI</button>
      </div>
    </div>
  `).join("");
}

function analyzeNewsItem(idx) {
  const item = state.news[idx];
  if (!item) return;
  sendToPopupGemini(
    `Analisa berita market berikut untuk dampaknya ke USD, Yield, dan XAUUSD: "${item.title}". Ringkasan: "${item.summary || "-"}".`
  );
}

let tvWidgetsInitialized = false;
function initTradingViewWidgets() {
  if (typeof TradingView === "undefined" || tvWidgetsInitialized) return;
  if (!document.getElementById("tvMainChart")) return;
  tvWidgetsInitialized = true;
  renderTvMain();
  renderTvIntermarket(state.selectedImSym || "TVC:DXY");
}

function renderTvMain() {
  if (typeof TradingView === "undefined") return;
  new TradingView.widget({
    container_id: "tvMainChart",
    autosize: true,
    symbol: "OANDA:XAUUSD",
    interval: "15",
    timezone: "Asia/Jakarta",
    theme: "dark",
    style: "1",
    locale: "id",
    toolbar_bg: "#0d131c",
    enable_publishing: false,
    allow_symbol_change: true
  });
}

function renderTvIntermarket(compareSym) {
  if (typeof TradingView === "undefined") return;
  const el = document.getElementById("tvIntermarketChart");
  if (!el) return;
  el.innerHTML = "";
  new TradingView.widget({
    container_id: "tvIntermarketChart",
    autosize: true,
    symbol: "OANDA:XAUUSD",
    compareSymbols: [{ symbol: compareSym, position: "SameScale" }],
    interval: "60",
    timezone: "Asia/Jakarta",
    theme: "dark",
    style: "2",
    locale: "id",
    toolbar_bg: "#0d131c",
    enable_publishing: false
  });
}

let paxgSocket = null;
let paxgReconnectTimer = null;
let tickSecondTimer = null;
let isSyncingLive = false;
let isSyncingFullData = false;
let lastLiveSyncMs = 0;
let lastFullDataSyncMs = 0;

const rtSparkHistory = { xau: [], dxy: [], wti: [] };
const lastRenderTs = { xau: 0, dxy: 0, wti: 0 };

function applyRealtimeQuoteTick(key, lp, chp, feedName = "Live Stream") {
  if (typeof lp !== "number" || Number.isNaN(lp)) return;
  if (!state.quotes[key]) state.quotes[key] = {};
  state.quotes[key].price = lp;
  if (typeof chp === "number" && !Number.isNaN(chp)) {
    state.quotes[key].chgPct = chp;
  }

  const nowMs = Date.now();
  if (nowMs - lastRenderTs[key] < 400) return;
  lastRenderTs[key] = nowMs;

  if (rtSparkHistory[key].length === 0 && Array.isArray(state.quotes[key].spark) && state.quotes[key].spark.length > 0) {
    rtSparkHistory[key] = state.quotes[key].spark.slice(-29);
  }

  rtSparkHistory[key].push({ value: lp });
  if (rtSparkHistory[key].length > 30) rtSparkHistory[key].shift();
  if (rtSparkHistory[key].length >= 2) {
    state.quotes[key].spark = rtSparkHistory[key];
  }

  const timeStr = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" });
  const map = {
    xau: { valId: "ovXauVal", chgId: "ovXauChg", timeId: "ovXauTime", sparkId: "sparkXau", typeId: "ovXauType", feedId: "ovXauFeed" },
    dxy: { valId: "ovDxyVal", chgId: "ovDxyChg", timeId: "ovDxyTime", sparkId: "sparkDxy", typeId: "ovDxyType", feedId: "ovDxyFeed" },
    wti: { valId: "ovOilVal", chgId: "ovOilChg", timeId: "ovOilTime", sparkId: "sparkOil", typeId: "ovOilType", feedId: "ovOilFeed" }
  }[key];

  if (!map) return;
  const chg = Number(state.quotes[key].chgPct || 0);
  const sign = chg >= 0 ? "+" : "";
  document.getElementById(map.valId).textContent = lp.toFixed(2);
  const chgEl = document.getElementById(map.chgId);
  chgEl.textContent = `Harian: ${sign}${chg.toFixed(2)}%`;
  chgEl.style.color = chg >= 0 ? "var(--bull-txt)" : "var(--bear-txt)";
  document.getElementById(map.timeId).textContent = timeStr;
  document.getElementById(map.typeId).textContent = "REAL-TIME";
  document.getElementById(map.typeId).className = "badge b-bull";
  document.getElementById(map.feedId).textContent = feedName;
  document.getElementById("lastUpdateTxt").textContent = `Update: ${timeStr} WIB`;

  if (state.quotes[key].spark && state.quotes[key].spark.length >= 2) {
    renderMiniSpark(map.sparkId, state.quotes[key].spark, chg >= 0 ? "#4ade80" : "#f87171");
  }

  if (key === "xau") {
    const gmEl = document.getElementById("gmSpotVal");
    if (gmEl) gmEl.textContent = "$" + lp.toFixed(2);
  }
  renderIntermarketMatrix();
}

function mergeCalendarUpdates(incomingList) {
  if (!Array.isArray(incomingList) || incomingList.length === 0) return false;
  let changed = state.calFromCacheOnly;
  let newlyReleasedIdx = -1;
  const nowMs = Date.now();
  const prevMap = new Map(state.calendar.map((e) => [makeCalEventKey(e), e]));

  const updated = incomingList.map((live, idx) => {
    const k = makeCalEventKey(live);
    const cur = prevMap.get(k);
    const liveAct = extractCleanActual(live.actual);
    const curAct = extractCleanActual(cur?.actual);
    const evTime = new Date(live.date || cur?.date || "").getTime();
    const isAlreadyPassed = !Number.isNaN(evTime) && evTime <= nowMs;

    let nextActual = null;
    if (liveAct !== null) {
      nextActual = liveAct;
      if (!curAct && !state.calFromCacheOnly) {
        state.justReleasedKeys.add(k);
        if (newlyReleasedIdx === -1) newlyReleasedIdx = idx;
      }
    } else if (curAct !== null) {
      nextActual = curAct;
    } else if (isAlreadyPassed && cur?.actual) {
      nextActual = extractCleanActual(cur.actual);
    }

    const nextPrev = live.previous && live.previous !== "-" ? live.previous : (cur?.previous || "-");
    const nextFcst = live.forecast && live.forecast !== "-" ? live.forecast : (cur?.forecast || "-");

    if (
      !cur ||
      extractCleanActual(cur.actual) !== nextActual ||
      cur.previous !== nextPrev ||
      cur.forecast !== nextFcst
    ) {
      changed = true;
    }

    return {
      ...live,
      previous: nextPrev,
      forecast: nextFcst,
      actual: nextActual
    };
  });

  if (updated.length !== state.calendar.length) changed = true;
  state.calendar = updated;
  state.calFromCacheOnly = false;
  saveCachedCalendar(updated);

  if (changed) {
    renderCalendarTable(true);
    if (!state.userTouchedSliders) autoPopulateAiSliders();
  }

  if (newlyReleasedIdx !== -1) {
    const targetKey = makeCalEventKey(updated[newlyReleasedIdx]);
    state.justReleasedKeys.delete(targetKey);
    inspectCalEventWithAI(newlyReleasedIdx, true);
  }

  return changed;
}

function hasImminentOrWaitingNews() {
  const now = Date.now();
  return state.calendar.some((ev) => {
    const t = new Date(ev.date).getTime();
    if (Number.isNaN(t)) return false;
    const nearRelease = Math.abs(t - now) <= 20 * 60 * 1000;
    const overdueWaiting = t <= now && extractCleanActual(ev.actual) === null && (now - t) <= 12 * 3600 * 1000;
    return nearRelease || overdueWaiting;
  });
}

function applyLiveApiResponse(liveRes) {
  if (!liveRes || liveRes.ok === false) return;
  const q = liveRes.quotes || {};
  if (q.xau?.price) applyRealtimeQuoteTick("xau", Number(q.xau.price), Number(q.xau.chgPct || 0), "API Live");
  if (q.dxy?.price) applyRealtimeQuoteTick("dxy", Number(q.dxy.price), Number(q.dxy.chgPct || 0), "API Live");
  if (q.wti?.price) applyRealtimeQuoteTick("wti", Number(q.wti.price), Number(q.wti.chgPct || 0), "API Live");

  ["us02y", "us10y", "us30y", "silver", "sp500", "nasdaq", "usdjpy"].forEach((symKey) => {
    if (q[symKey] && typeof q[symKey].price === "number") {
      state.quotes[symKey] = { ...(state.quotes[symKey] || {}), ...q[symKey] };
    }
  });
  updateOverviewKpis();

  if (Array.isArray(liveRes.calendarLive) && liveRes.calendarLive.length > 0) {
    const calChanged = mergeCalendarUpdates(liveRes.calendarLive);
    if (calChanged) renderDataCenter();
    else updateCalendarSourceBadges();
  }
  saveCachedSnapshot();
}

async function syncLiveEndpoint(force = false, prefetchedLive = null) {
  if (isSyncingLive && !prefetchedLive) return;
  const now = Date.now();
  const urgent = hasImminentOrWaitingNews();
  const minGap = document.hidden ? 10000 : (urgent ? 1500 : 3000);
  if (!force && !prefetchedLive && now - lastLiveSyncMs < minGap) return;

  isSyncingLive = true;
  lastLiveSyncMs = now;
  try {
    const forceQuery = urgent || force ? "&force=1" : "";
    const livePromise = prefetchedLive
      ? Promise.resolve(prefetchedLive)
      : fetch(`/api/live?_=${now}${forceQuery}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);

    fetch(`https://data-asg.goldprice.org/dbXRates/USD?_=${now}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((spotRes) => {
        if (spotRes && Array.isArray(spotRes.items) && spotRes.items[0]?.xauPrice) {
          applyRealtimeQuoteTick(
            "xau",
            Number(spotRes.items[0].xauPrice),
            Number(spotRes.items[0].pcXau || 0),
            "Spot Live"
          );
        }
      })
      .catch(() => {});

    const liveRes = await livePromise;
    applyLiveApiResponse(liveRes);
  } finally {
    isSyncingLive = false;
  }
}

function updateOverviewKpis() {
  const q = state.quotes || {};
  const f = state.fred || {};
  const timeStr = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" });

  const setQuoteCard = (obj, valId, chgId, timeId, sparkId, suffix = "", typeId = null, feedId = null) => {
    if (!obj || typeof obj.price !== "number" || Number.isNaN(obj.price)) return;
    const chg = Number(obj.chgPct || 0);
    const sign = chg >= 0 ? "+" : "";
    document.getElementById(valId).textContent = obj.price.toFixed(2) + suffix;
    const chgEl = document.getElementById(chgId);
    chgEl.textContent = `Harian: ${sign}${chg.toFixed(2)}%`;
    chgEl.style.color = chg >= 0 ? "var(--bull-txt)" : "var(--bear-txt)";
    if (timeId) document.getElementById(timeId).textContent = timeStr;
    if (typeId) {
      document.getElementById(typeId).textContent = "LIVE";
      document.getElementById(typeId).className = "badge b-bull";
    }
    if (feedId) document.getElementById(feedId).textContent = "FMP Live Feed";
    if (sparkId && obj.spark) renderMiniSpark(sparkId, obj.spark, chg >= 0 ? "#4ade80" : "#f87171");
  };

  setQuoteCard(q.wti, "ovOilVal", "ovOilChg", "ovOilTime", "sparkOil", "", "ovOilType", "ovOilFeed");
  setQuoteCard(q.xau, "ovXauVal", "ovXauChg", "ovXauTime", "sparkXau", "", "ovXauType", "ovXauFeed");
  setQuoteCard(q.dxy, "ovDxyVal", "ovDxyChg", "ovDxyTime", "sparkDxy", "", "ovDxyType", "ovDxyFeed");
  setQuoteCard(q.us02y, "ovUs02yVal", "ovUs02yChg", "ovUs02yTime", "sparkUs02y", "%");
  setQuoteCard(q.us10y, "ovUs10yVal", "ovUs10yChg", "ovUs10yTime", "sparkUs10y", "%");
  setQuoteCard(q.us30y, "ovUs30yVal", "ovUs30yChg", "ovUs30yTime", null, "%");

  if (q.xau && typeof q.xau.price === "number" && !Number.isNaN(q.xau.price)) {
    document.getElementById("gmSpotVal").textContent = "$" + q.xau.price.toFixed(2);
  }

  if (f.DFII10 && f.DFII10.actual && f.DFII10.actual !== "-") {
    document.getElementById("ovRealYieldVal").textContent = `${f.DFII10.actual}%`;
    document.getElementById("ovRealYieldChg").textContent = `Prev: ${f.DFII10.previous || "-"}%`;
    document.getElementById("ovRealYieldTime").textContent = f.DFII10.date || "-";
  }

  if (f.FEDFUNDS && f.FEDFUNDS.actual && f.FEDFUNDS.actual !== "-") {
    document.getElementById("ovFedRateVal").textContent = `${f.FEDFUNDS.actual}%`;
    document.getElementById("ovFedRateTime").textContent = f.FEDFUNDS.date || "-";
    document.getElementById("fedFundsVal").textContent = `${f.FEDFUNDS.actual}%`;
  }

  if (f.WALCL && f.WALCL.actual && f.WALCL.actual !== "-") {
    document.getElementById("fedWalclVal").textContent = `$${formatShortNum(f.WALCL.actual)}M`;
  }

  if (f.CPIAUCSL && f.CPIAUCSL.actual && f.CPIAUCSL.actual !== "-") {
    document.getElementById("ovInfVal").textContent = `CPI ${formatShortNum(f.CPIAUCSL.actual)}`;
    const pceTxt = f.PCEPILFE?.actual && f.PCEPILFE.actual !== "-" ? ` • Core PCE ${formatShortNum(f.PCEPILFE.actual)}` : "";
    document.getElementById("ovInfSub").textContent = `Prev: ${f.CPIAUCSL.previous || "-"}${pceTxt}`;
    document.getElementById("ovInfTime").textContent = f.CPIAUCSL.date || timeStr;
  }

  if (f.UNRATE && f.UNRATE.actual && f.UNRATE.actual !== "-") {
    document.getElementById("ovLabVal").textContent = `Unrate ${f.UNRATE.actual}%`;
    const icsaTxt = f.ICSA?.actual && f.ICSA.actual !== "-" ? ` • Claims ${formatShortNum(f.ICSA.actual)}` : "";
    document.getElementById("ovLabSub").textContent = `Prev: ${f.UNRATE.previous || "-"}${icsaTxt}`;
    document.getElementById("ovLabTime").textContent = f.UNRATE.date || timeStr;
  }

  const topGeo = state.geopolitical?.[0] || state.news?.[0];
  if (topGeo && topGeo.title) {
    document.getElementById("ovGeoStatus").textContent = topGeo.riskLevel || topGeo.source || "AskNews Live";
    document.getElementById("ovGeoSub").textContent = topGeo.title;
    document.getElementById("ovGeoTime").textContent = formatWIB(topGeo.pubDate);
  }
}

async function loadTerminalData(silent = false, prefetchedPayload = null) {
  if (isSyncingFullData && !prefetchedPayload) return;
  isSyncingFullData = true;
  lastFullDataSyncMs = Date.now();

  const apiBadge = document.getElementById("apiStatusBadge");
  const fredTag = document.getElementById("fredStatusTag");
  if (!silent) {
    apiBadge.textContent = "API: LOADING...";
    apiBadge.className = "badge b-neut";
  }

  try {
    const payload = prefetchedPayload || await (async () => {
      const res = await fetch(`/api/data?_=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("API HTTP " + res.status);
      return res.json();
    })();

    if (!payload || payload.ok === false) throw new Error("Payload invalid");

    if (payload.quotes) {
      Object.keys(payload.quotes).forEach((k) => {
        if (payload.quotes[k] && typeof payload.quotes[k].price === "number" && !Number.isNaN(payload.quotes[k].price)) {
          state.quotes[k] = { ...(state.quotes[k] || {}), ...payload.quotes[k] };
        }
      });
    }
    if (payload.fred && Object.keys(payload.fred).length > 0) {
      state.fred = { ...state.fred, ...payload.fred };
    }
    if (Array.isArray(payload.news) && payload.news.length > 0) {
      state.news = payload.news;
    }
    if (Array.isArray(payload.geopolitical) && payload.geopolitical.length > 0) {
      state.geopolitical = payload.geopolitical;
    }

    const calChanged = Array.isArray(payload.calendar) && payload.calendar.length > 0
      ? mergeCalendarUpdates(payload.calendar)
      : false;

    saveCachedSnapshot();

    const hasAsk = Boolean(payload.apiStatus?.askNewsConfigured);
    const hasFmp = Boolean(payload.apiStatus?.fmpConfigured || payload.apiStatus?.marketFeed);
    apiBadge.textContent = hasAsk && hasFmp ? "ASKNEWS + FMP: LIVE" : hasAsk ? "ASKNEWS: LIVE" : "API: LIVE";
    apiBadge.className = "badge b-bull";
    fredTag.textContent = payload.apiStatus?.fredConfigured ? "FMP + FRED: LIVE" : "FMP + ASKNEWS: LIVE";
    fredTag.className = "badge b-bull";

    document.getElementById("lastUpdateTxt").textContent =
      "Update: " + new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Jakarta" }) + " WIB";

    updateOverviewKpis();
    if (!calChanged) renderCalendarTable(!silent);
    renderDataCenter();
    renderIntermarketMatrix();
    renderIntermarketInspector(state.selectedImSym);
    renderGeopoliticalMonitor();
    renderNewsFeed();
    if (!state.userTouchedSliders) autoPopulateAiSliders();
    else recalcFundamentalScore();
  } catch {
    apiBadge.textContent = "API: RETRYING...";
    apiBadge.className = "badge b-bear";
  } finally {
    isSyncingFullData = false;
  }
}

function connectPaxgWebSocket() {
  if (paxgSocket) {
    try { paxgSocket.close(); } catch {}
  }
  if (paxgReconnectTimer) {
    clearTimeout(paxgReconnectTimer);
    paxgReconnectTimer = null;
  }
  try {
    const ws = new WebSocket("wss://stream.binance.com:9443/ws/paxgusdt@ticker");
    paxgSocket = ws;
    ws.onmessage = (evt) => {
      try {
        const d = JSON.parse(evt.data);
        const px = parseFloat(d.c);
        const pct = parseFloat(d.P);
        if (!Number.isNaN(px) && px > 1000) {
          applyRealtimeQuoteTick("xau", px, pct, "Live Tick");
        }
      } catch {}
    };
    ws.onclose = () => {
      paxgReconnectTimer = setTimeout(connectPaxgWebSocket, 3000);
    };
  } catch {}
}

function startRealtimeEngine() {
  if (tickSecondTimer) clearInterval(tickSecondTimer);
  tickSecondTimer = setInterval(() => {
    updateClocks();
    renderCalendarTable(false);

    const now = Date.now();
    syncLiveEndpoint(false);

    const fullInterval = document.hidden ? 45000 : (hasImminentOrWaitingNews() ? 6000 : 15000);
    if (now - lastFullDataSyncMs >= fullInterval) {
      loadTerminalData(true);
    }
  }, 1000);

  connectPaxgWebSocket();
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    syncLiveEndpoint(true);
    loadTerminalData(true);
  }
});

["calSearch", "calImpactFilter", "calCatFilter", "calDateFilter"].forEach((id) => {
  document.getElementById(id).addEventListener("input", () => renderCalendarTable(true));
  document.getElementById(id).addEventListener("change", () => renderCalendarTable(true));
});
document.getElementById("btnResetCalFilter").addEventListener("click", () => {
  document.getElementById("calSearch").value = "";
  document.getElementById("calImpactFilter").value = "ALL";
  document.getElementById("calCatFilter").value = "ALL";
  document.getElementById("calDateFilter").value = "";
  renderCalendarTable(true);
});

["dcSearch", "dcCatFilter"].forEach((id) => {
  document.getElementById(id).addEventListener("input", renderDataCenter);
  document.getElementById(id).addEventListener("change", renderDataCenter);
});

document.getElementById("imPairSelect").addEventListener("change", (e) => {
  renderTvIntermarket(e.target.value);
  renderIntermarketInspector(e.target.value);
});

document.getElementById("histEventFilter").addEventListener("change", renderHistReactions);
document.getElementById("btnRefreshAll").addEventListener("click", () => {
  loadTerminalData(false);
  syncLiveEndpoint(true);
});

function bootstrapApp() {
  syncFullscreenButtonLabel();
  updateClocks();
  initTradingViewWidgets();
  renderIntermarketInspector("TVC:DXY");
  autoPopulateAiSliders();
  renderHistReactions();

  updateOverviewKpis();
  renderDataCenter();
  renderIntermarketMatrix();
  renderGeopoliticalMonitor();
  renderNewsFeed();
  if (state.calendar.length > 0) {
    renderCalendarTable(true);
  }

  earlyLiveFetch.then((liveRes) => syncLiveEndpoint(true, liveRes));
  earlyDataFetch.then((dataRes) => loadTerminalData(false, dataRes));

  startRealtimeEngine();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  bootstrapApp();
}
