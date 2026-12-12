# DaffaFX Trading Tools

Standalone-ready website folder for Vercel.

## Import ke Vercel
Import repository `ddaffauzan/daffafx-fundamental-radar`, lalu set **Root Directory** menjadi `daffafx-trading-tools`.

## Environment Variables
- `GEMINI_API_KEY` = API key Gemini (wajib untuk Super AI)
- `GEMINI_MODEL` = opsional, default `gemini-2.5-flash`
- `FUNDAMENTAL_RADAR_URL` = opsional, default `https://fundamental-radar-by-daffafx.vercel.app`

## Data
Fundamental AI mengambil snapshot dari API Fundamental Radar. Technical AI menganalisis OHLC/konteks yang diberikan. Feed MT5/Exness otomatis belum dikonfigurasi; tidak ada klaim harga/order book real-time.
