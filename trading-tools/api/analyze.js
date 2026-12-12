export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "GEMINI_API_KEY belum dipasang pada Environment Variables project Vercel DaffaFX Trading Tools." });
  try {
    const { type, symbol, timeframe, currentPrice, context } = req.body || {};
    if (!["technical", "fundamental"].includes(type) || !symbol || !String(context || "").trim() && !currentPrice) {
      return res.status(400).json({ error: "Pilih jenis analisis, simbol, dan isi harga atau konteks data terlebih dahulu." });
    }
    const mode = type === "technical" ? "analisis teknikal" : "analisis fundamental";
    const prompt = [
      "Anda adalah analis pasar profesional yang disiplin, kritis, dan berbasis bukti.",
      "Buat " + mode + " untuk instrumen " + symbol + " pada timeframe " + (timeframe || "tidak ditentukan") + ".",
      "Harga terkini yang diberikan pengguna: " + (currentPrice || "tidak diberikan") + ".",
      "Konteks/data yang diberikan pengguna:\n" + (context || "Tidak ada konteks tambahan."),
      "Jawab dalam Bahasa Indonesia dengan struktur:",
      "1. Ringkasan kondisi dan bias (bullish/bearish/neutral).",
      "2. Bukti utama dari data yang benar-benar diberikan.",
      "3. Skenario BUY dan SELL: area pemicu/konfirmasi, entry hanya jika valid, invalidasi/stop area, dan target bertahap bila data memadai.",
      "4. Risiko dan faktor yang dapat membatalkan analisis.",
      "5. Keputusan akhir: WAIT / BUY SETUP / SELL SETUP, dengan confidence 0-100% dan alasan.",
      "Jangan mengarang harga, indikator, berita, kalender ekonomi, order flow, atau data real-time yang tidak diberikan. Jika data tidak cukup, pilih WAIT dan jelaskan data apa yang kurang. Jangan menjanjikan profit. Ini analisis skenario, bukan kepastian atau nasihat investasi."
    ].join("\n\n");
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.25, maxOutputTokens: 1800 } })
    });
    const payload = await response.json();
    if (!response.ok) return res.status(502).json({ error: payload?.error?.message || "Gemini API request gagal." });
    const analysis = payload?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n").trim();
    if (!analysis) return res.status(502).json({ error: "Gemini tidak mengembalikan teks analisis." });
    return res.status(200).json({ analysis, model });
  } catch (error) {
    return res.status(500).json({ error: "Kesalahan server saat analisis AI." });
  }
}