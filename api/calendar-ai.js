import { callCalendarGemini } from "../lib/gemini.js";

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const cleaned = String(value).trim().replace(/,/g, "").replace(/%/g, "");
  if (!cleaned || ["-", "—", "n/a", "na"].includes(cleaned.toLowerCase())) return null;
  const match = cleaned.match(/[-+]?\d*\.?\d+/);
  if (!match) return null;
  const n = Number(match[0]);
  return Number.isFinite(n) ? n : null;
}

function isInflationEvent(title = "") {
  const t = String(title).toLowerCase();
  return /\b(core\s*)?(pce|cpi|ppi)\b|consumer price|producer price|inflation/.test(t);
}

function formatPct(value) {
  return value === null ? "tidak tersedia" : `${value}%`;
}

function deriveInflationBias(event) {
  const baseline = numeric(event.revisedPrevious) ?? numeric(event.previous);
  const forecast = numeric(event.forecast);
  const actual = numeric(event.actual);
  if (baseline === null || forecast === null) return null;

  // For inflation indicators, lower inflation is generally supportive of gold;
  // higher inflation tends to keep the Fed more hawkish and pressure gold.
  const expectedDelta = forecast - baseline;
  const expBias = expectedDelta < 0 ? "BULLISH" : expectedDelta > 0 ? "BEARISH" : "NEUTRAL";

  let postBias = "WAIT";
  let postReason = "Actual belum dirilis; belum ada dasar untuk menyimpulkan hasil aktual.";
  if (actual !== null) {
    const surprise = actual - forecast;
    postBias = surprise < 0 ? "BULLISH" : surprise > 0 ? "BEARISH" : "NEUTRAL";
    postReason = surprise < 0
      ? `Actual ${formatPct(actual)} lebih rendah ${Math.abs(surprise).toFixed(2)} poin persentase dari Forecast ${formatPct(forecast)}. Ini merupakan kejutan inflasi yang lebih lunak dari perkiraan dan cenderung mengurangi tekanan hawkish The Fed, sehingga mendukung emas.`
      : surprise > 0
        ? `Actual ${formatPct(actual)} lebih tinggi ${surprise.toFixed(2)} poin persentase dari Forecast ${formatPct(forecast)}. Ini merupakan kejutan inflasi yang lebih panas dari perkiraan dan dapat mempertahankan sikap hawkish The Fed, sehingga menekan emas.`
        : `Actual ${formatPct(actual)} sesuai Forecast ${formatPct(forecast)}. Tidak ada kejutan langsung terhadap ekspektasi; arah emas perlu menunggu respons yield dan USD.`;
  }

  return {
    expBias,
    postBias,
    reasonExp: expectedDelta < 0
      ? `Forecast ${formatPct(forecast)} turun dari ${event.revisedPrevious != null ? "Revised Previous" : "Previous"} ${formatPct(baseline)} (turun ${Math.abs(expectedDelta).toFixed(2)} poin persentase). Untuk ${event.title}, pasar sedang memperkirakan laju inflasi inti melambat; tekanan inflasi yang lebih rendah cenderung mengurangi alasan The Fed mempertahankan suku bunga tinggi dan memberi dukungan awal bagi XAUUSD. Ini baru ekspektasi, bukan hasil rilis.`
      : expectedDelta > 0
        ? `Forecast ${formatPct(forecast)} naik dari ${event.revisedPrevious != null ? "Revised Previous" : "Previous"} ${formatPct(baseline)} (naik ${expectedDelta.toFixed(2)} poin persentase). Untuk ${event.title}, pasar memperkirakan tekanan inflasi meningkat; hal ini dapat membuat The Fed lebih berhati-hati melonggarkan kebijakan dan cenderung menekan XAUUSD. Ini baru ekspektasi, bukan hasil rilis.`
        : `Forecast ${formatPct(forecast)} sama dengan Previous ${formatPct(baseline)}. Belum ada perubahan ekspektasi inflasi dari angka sebelumnya, sehingga data ini sendiri belum memberi arah kuat bagi XAUUSD.`,
    reasonPost: postReason
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ success: false });
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 24) : [];
  if (!events.length) return res.status(400).json({ success: false });

  const input = events.map((e, i) => ({
    id: i,
    title: String(e.title || "").slice(0, 180),
    date: e.date || e.time || null,
    country: e.country || e.countryCode || null,
    type: e.type || null,
    sector: e.sector || null,
    period: e.period || null,
    source: e.source || null,
    previous: e.previous ?? null,
    revisedPrevious: e.revisedPrevious ?? null,
    forecast: e.forecast ?? null,
    actual: e.actual ?? null,
    unit: e.unit ?? null,
    impact: e.impact ?? null
  }));

  try {
    const ai = await callCalendarGemini(
      `Anda adalah analis makroekonomi dan analis dampak kalender untuk XAUUSD. Tugas Anda BUKAN memberi penjelasan ekonomi generik. Anda WAJIB membaca angka pada event yang diberikan, membandingkannya, lalu menyimpulkan dampaknya secara spesifik.

ATURAN ANALISIS:
1. Mulai intro dengan menjelaskan INDIKATOR INI MENGUKUR APA, periode datanya, dan mengapa pasar/The Fed memperhatikannya. Jangan mengalihkan pembahasan ke indikator lain.
2. Sebutkan angka Previous, Revised Previous bila tersedia, Forecast, dan Actual bila sudah rilis. Hitung selisihnya secara eksplisit dalam satuan yang tepat.
3. Untuk PRE-RELEASE, bandingkan Forecast dengan Revised Previous (jika tersedia), jika tidak gunakan Previous. Jelaskan apa yang sedang diperkirakan pasar, bukan seolah-olah hasilnya sudah terjadi.
4. Untuk POST-RELEASE, bandingkan Actual dengan Forecast terlebih dahulu. Actual lebih penting untuk mengukur kejutan data. Sebutkan apakah hasil lebih tinggi, lebih rendah, atau sesuai perkiraan.
5. Kenali arah ekonomi tiap indikator. Inflasi (CPI/PCE/PPI) lebih tinggi biasanya hawkish USD/yield dan menekan emas; inflasi lebih rendah biasanya lebih dovish dan mendukung emas. Klaim pengangguran naik biasanya melemahkan tenaga kerja; NFP/pertumbuhan naik biasanya menguatkan tenaga kerja/ekonomi. Jangan menerapkan aturan naik/turun yang sama pada semua indikator.
6. Untuk Core PCE Price Index y/y, angka adalah laju inflasi inti tahunan. Forecast 3.2% dibanding Previous 3.3% berarti ekspektasi laju inflasi turun 0.1 poin persentase, sehingga bias pra-rilis secara mekanis cenderung mendukung emas (BULLISH), bukan bearish. Jangan membalik arah ini.
7. Jangan menyebut data lain, DXY, US10Y, real yield, atau konfirmasi teknikal seolah-olah sudah diamati. Jika relevan, sebut sebagai faktor yang perlu dipantau setelah rilis.
8. Bias kalender bukan sinyal entry dan bukan kepastian pergerakan harga. Bila data tidak cukup atau indikator ambigu, pilih NEUTRAL/WAIT dan jelaskan keterbatasannya.
9. Semua teks wajib bahasa Indonesia, ringkas, spesifik, dan konsisten dengan bias. Jangan pernah menulis alasan bullish jika bias bearish atau sebaliknya.

KELUARAN:
Kembalikan JSON object valid saja dengan properti results berupa array. Setiap objek di dalam results wajib berisi {id, expBias, postBias, intro, reasonExp, reasonPost}. Nilai bias hanya BULLISH, BEARISH, NEUTRAL, WAIT. intro maksimal 2 kalimat dan menjawab "news ini tentang apa". reasonExp maksimal 3 kalimat, wajib menyebut angka pembanding dan kesimpulan. reasonPost maksimal 3 kalimat; jika Actual kosong, tulis bahwa belum ada kesimpulan aktual dan postBias WAIT. Jangan mengarang angka, fakta rilis, atau reaksi pasar.`,
      JSON.stringify(input),
      Math.min(3000, 700 + input.length * 120)
    );

    const raw = String(ai.text).trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "").trim();
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const first = raw.indexOf("[");
      const last = raw.lastIndexOf("]");
      if (first < 0 || last <= first) throw new Error("AI tidak mengembalikan JSON array yang valid");
      parsed = JSON.parse(raw.slice(first, last + 1));
    }
    if (!Array.isArray(parsed) && Array.isArray(parsed?.results)) parsed = parsed.results;
    if (!Array.isArray(parsed)) throw new Error("AI mengembalikan format JSON yang tidak sesuai (results array tidak ditemukan).");

    const valid = new Set(["BULLISH", "BEARISH", "NEUTRAL", "WAIT"]);
    const results = parsed
      .filter(x => x && Number.isInteger(x.id) && x.id >= 0 && x.id < input.length)
      .map(x => {
        const event = input[x.id];
        const deterministic = isInflationEvent(event.title) ? deriveInflationBias(event) : null;
        const hasActual = numeric(event.actual) !== null;
        return {
          id: x.id,
          // Known inflation indicators get a deterministic numeric direction check
          // so the model cannot return a bias that contradicts Forecast vs Previous.
          expBias: deterministic?.expBias || (valid.has(x.expBias) ? x.expBias : "WAIT"),
          postBias: !hasActual ? "WAIT" : deterministic?.postBias || (valid.has(x.postBias) ? x.postBias : "WAIT"),
          intro: String(x.intro || "").slice(0, 900),
          reasonExp: String(x.reasonExp || "").slice(0, 1200),
          reasonPost: String(x.reasonPost || "").slice(0, 1200)
        };
      });

    if (results.length !== input.length || results.some(item => !item.intro || !item.reasonExp || !item.reasonPost)) {
      throw new Error("AI tidak mengembalikan alasan lengkap untuk seluruh event.");
    }

    return res.status(200).json({ success: true, engine: ai.engine, model: ai.model, results });
  } catch (error) {
    console.error("[Calendar AI] Provider unavailable; using transparent deterministic fallback:", error?.status || "", error?.message || error);
    const results = input.map((event, id) => {
      const baseline = numeric(event.revisedPrevious) ?? numeric(event.previous);
      const forecast = numeric(event.forecast);
      const actual = numeric(event.actual);
      const title = String(event.title || "").toLowerCase();
      const inflation = isInflationEvent(event.title);
      const inverse = /unemployment rate|jobless claims|initial claims|continuing claims/.test(title);
      const released = actual !== null;
      const reference = released ? forecast : baseline;
      const observed = released ? actual : forecast;
      let bias = "WAIT";
      let reason = "Angka pembanding belum lengkap atau karakter indikator belum cukup jelas; jangan memaksakan bias.";
      if (reference !== null && observed !== null) {
        const delta = observed - reference;
        if (Math.abs(delta) < 1e-10) {
          bias = "NEUTRAL";
          reason = released
            ? "Actual sesuai Forecast sehingga tidak ada kejutan langsung. Reaksi USD, yield, dan XAUUSD tetap perlu dikonfirmasi."
            : "Forecast sama dengan Previous sehingga belum ada perubahan ekspektasi yang memberi arah kuat.";
        } else if (inflation || inverse || /payroll|employment|gdp|retail sales|ism|pmi|industrial production/.test(title)) {
          const strongerUsd = inverse ? delta < 0 : delta > 0;
          bias = strongerUsd ? "BEARISH" : "BULLISH";
          const comparison = released ? "Actual " + event.actual + " dibanding Forecast " + event.forecast : "Forecast " + event.forecast + " dibanding " + (event.revisedPrevious != null ? "Revised Previous " + event.revisedPrevious : "Previous " + event.previous);
          reason = comparison + (delta > 0 ? " lebih tinggi" : " lebih rendah") + " pada indikator ini. " + (strongerUsd
            ? "Kejutan cenderung mendukung USD/ekspektasi kebijakan lebih ketat dan dapat menekan emas."
            : "Kejutan cenderung melemahkan USD/ekspektasi kebijakan lebih ketat dan dapat mendukung emas.") + " Ini bias awal, bukan konfirmasi pergerakan harga.";
        }
      }
      const exp = baseline !== null && forecast !== null
        ? (inflation || !inverse ? (forecast > baseline ? "BEARISH" : forecast < baseline ? "BULLISH" : "NEUTRAL") : (forecast < baseline ? "BEARISH" : forecast > baseline ? "BULLISH" : "NEUTRAL"))
        : "WAIT";
      return {
        id,
        expBias: exp,
        postBias: released ? bias : "WAIT",
        intro: event.title + " merupakan indikator ekonomi AS yang dapat memengaruhi ekspektasi The Fed, USD, yield, dan daya tarik emas.",
        reasonExp: released ? "Pra-rilis: " + (baseline === null || forecast === null ? "data pembanding tidak lengkap." : "Forecast " + event.forecast + " dibanding Previous " + event.previous + " memberi konteks ekspektasi, bukan hasil aktual.") : reason,
        reasonPost: released ? reason : "Actual belum dirilis; belum ada kesimpulan pasca-rilis."
      };
    });
    return res.status(200).json({
      success: true,
      engine: "daffafx-rule-fallback",
      fallback: true,
      warning: "Penyedia AI sedang tidak merespons. Analisis cadangan dihitung dari angka kalender, bukan generasi AI.",
      results
    });
  }
}
