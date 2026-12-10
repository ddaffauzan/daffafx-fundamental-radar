
import { callGemini } from "../lib/server.js";

function getMessage(body) {
  return String(
    body?.message ??
    body?.prompt ??
    body?.text ??
    ""
  ).trim();
}

function isGreeting(message) {
  return /^(halo|hai|hi|hello|hey|pagi|siang|sore|malam|assalamualaikum|test|tes)[!.? ]*$/i.test(message);
}

function greetingReply() {
  return "Halo! Selamat datang di DaffaFx Fundamental Assistant. Saya siap membantu membaca berita ekonomi AS, kalender news, dan menganalisis pengaruhnya terhadap XAUUSD. Silakan tanyakan apa yang ingin kamu analisis.";
}

function fallbackReply(message) {
  return `Saya DaffaFx Fundamental Assistant.

Pertanyaan: ${message}

Saya belum dapat mengakses layanan Gemini saat ini. Pastikan GEMINI_API_KEY sudah diatur pada Environment Variables Vercel dan layanan API tersedia.

Untuk analisis XAUUSD, periksa:
1. Actual dibanding Forecast.
2. Forecast dibanding Previous.
3. Revisi Previous.
4. Reaksi DXY dan US10Y.
5. Konfirmasi pergerakan XAUUSD pada H1, M15, dan M5.

Jika data belum lengkap atau saling bertentangan, gunakan NO TRADE.`;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  try {
    const message = getMessage(req.body);

    if (!message) {
      return res.status(400).json({
        success: false,
        error: "Pesan tidak boleh kosong."
      });
    }

    // Sapaan sederhana tidak membutuhkan Gemini.
    if (isGreeting(message)) {
      return res.status(200).json({
        success: true,
        reply: greetingReply(),
        mode: "greeting"
      });
    }

    // Pertanyaan lainnya diteruskan ke Gemini.
    const result = await callGemini(message);

    const reply =
      typeof result === "string"
        ? result
        : result?.reply ??
          result?.text ??
          result?.response;

    if (reply) {
      return res.status(200).json({
        success: true,
        reply,
        mode: "gemini"
      });
    }

    return res.status(200).json({
      success: true,
      reply: fallbackReply(message),
      mode: "rule-based"
    });

  } catch (error) {
    console.error("DaffaFx Chat Error:", error);

    return res.status(200).json({
      success: true,
      reply: fallbackReply(getMessage(req.body)),
      mode: "rule-based"
    });
  }
}
