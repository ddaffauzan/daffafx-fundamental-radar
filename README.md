# DaffaFx Fundamental Radar 2.0

Versi rekonstruksi dari kode DaffaFx yang sebelumnya dikirim di percakapan. UI dark dan modul utama dipertahankan, sedangkan backend data/API dirapikan agar sumber kalender tidak tercampur.

## Struktur proyek

```text
daffafx-fundamental-radar/
├── api/
│   ├── chat.js       # Gemini assistant / AI Analyzer
│   ├── data.js       # Full snapshot: calendar, quotes, FRED, news
│   ├── health.js     # Status konfigurasi provider (tanpa membocorkan key)
│   └── live.js       # Live snapshot + AI event analysis
├── lib/
│   └── server.js     # Provider client, normalization, cache, Gemini helper
├── index.html        # Dark terminal UI dan seluruh modul frontend
├── package.json
├── vercel.json
└── .env.example
```

## Provider dan batasannya

### Economic Calendar: BiQuote

- Endpoint publik: `https://biquote.io/api/calendar`
- Tidak membutuhkan API key.
- Kalender dibatasi ke `US`.
- Field yang dipakai: `time`, `timeMode`, `name`, `importance`, `actual`, `forecast`, `previous`, `revisedPrevious`, `unit`, `multiplier`, `sourceUrl`.
- `actual: null` tetap diperlakukan sebagai belum rilis, bukan angka nol.
- `timeMode` selain `exact` ditampilkan sebagai tanggal tanpa countdown.
- Backend melakukan cache pendek dan mengirim penanda `calendarStale` jika provider gagal.

BiQuote menyediakan angka kalender tetapi tidak menerbitkan jaminan SLA bahwa setiap Actual akan masuk dalam hitungan detik. Polling backend bukan jaminan kecepatan publikasi provider. Uji latensi terhadap rilis resmi sebelum mengandalkannya untuk trading.

### News: FMP Forex News

- Endpoint: `https://financialmodelingprep.com/stable/news/forex-latest`
- API key disimpan di Vercel Environment Variables sebagai `FMP_API_KEY`.
- Cache lokal 6 menit untuk menekan pemakaian kuota.
- Jika FMP gagal/tidak memiliki akses News, sistem mencoba Google News RSS sebagai fallback dan menampilkan nama provider. Fallback tidak boleh dianggap sebagai feed FMP.
- Dokumentasi FMP menyatakan halaman sumber berita dipindai berkala (FAQ Forex News menyebut setiap jam); karena itu jangan menyebut feed ini tick-by-tick atau guaranteed real-time.
- Paket FMP Basic gratis tidak mencantumkan Financial Market News; akses endpoint news dapat memerlukan paket yang sesuai. Sistem tetap berjalan dengan fallback jika tidak tersedia.

### FRED

- Opsional. Tambahkan `FRED_API_KEY` untuk seri makro historis seperti DFII10, FEDFUNDS, CPIAUCSL, CPILFESL, PCEPILFE, PPIACO, UNRATE, ICSA, CCSA, GDP, dan INDPRO.
- Cache 60 menit karena mayoritas seri makro diperbarui harian atau bulanan.

### Gemini

- Tambahkan `GEMINI_API_KEY` untuk AI Calendar Event Analysis, AI Analyzer, dan asisten pojok kanan bawah.
- Tanpa key, endpoint memberikan jawaban fallback berbasis aturan dan memberi tahu bahwa Gemini belum aktif.
- Model default: `gemini-2.5-flash`; dapat diubah dengan `GEMINI_MODEL`.

### CFTC Gold COT (gratis, resmi)

- Sumber: CFTC Socrata API, dataset Legacy Futures Only (`6dca-aqww`), kontrak Gold COMEX `088691`.
- Mengambil 3 laporan terakhir; menghitung Non-commercial net (non-commercial long minus short; Legacy COT is not the Managed Money category), perubahan mingguan, net/open interest, dan commercial net.
- Tidak memerlukan API key. Cache server 6 jam agar tidak membebani layanan publik.
- **Frekuensi bukan real-time:** posisi berdasarkan Selasa dan laporan umumnya diterbitkan Jumat. Gunakan sebagai konteks positioning mingguan, bukan order flow intraday.
- Jika provider gagal, data terakhir ditandai stale; jika belum pernah berhasil, tampilkan unavailable. Tidak ada angka pengganti buatan.

### VIX dan Treasury curve

- Batch quote FMP diperluas untuk VIX, US 5Y dan S&P 500 bila entitlement paket FMP mengizinkan simbol tersebut.
- FRED ditambah DGS5, T5YIE, T10YIE dan VIXCLS. FRED adalah data observasi berkala/harian, bukan feed tick.
- VIX atau instrumen yang tidak dikembalikan provider tetap unavailable; tidak diganti dengan estimasi.

### Batas sumber yang sengaja dipertahankan

- ETF gold flows dan pembelian bank sentral tidak ditampilkan sebagai data live karena belum ada endpoint gratis, stabil, dan terverifikasi yang terhubung pada versi ini. Data World Gold Council bersifat publikasi periodik; perlu integrasi dataset resmi yang sesuai sebelum membuat kartu angka.
- Historical Reaction tetap menunggu pasangan timestamp rilis ekonomi dengan candle XAUUSD historis yang sah. Jangan memakai angka pip contoh.
- Macro Surprise memerlukan forecast/actual/revision yang konsisten per event; kalender publik bukan jaminan SLA rilis detik-ke-detik.
## Fed & Inflation Outlook

Menu tambahan **Fed & Inflation Outlook** menggunakan snapshot FRED yang sama dengan terminal:
- Target range FOMC: DFEDTARL dan DFEDTARU (seri harian dan agregasi bulanan).
- Effective Federal Funds Rate: FEDFUNDS serta DFF.
- Inflasi: CPIAUCSL, CPILFESL, PCEPI, PCEPILFE, dan PPIACO.
- Tenaga kerja: UNRATE, PAYEMS, dan CES0500000003.
- Yield: DGS2, DGS10, dan DFII10.

Seri inflasi dan payroll mengambil histori 18 observasi agar grafik serta perbandingan tahunan dapat dihitung bila observasi 13 bulan tersedia. Data FRED mengikuti tanggal publikasi/observasi masing-masing seri, bukan tick real-time. YoY dihitung dari indeks FRED terbaru dibanding observasi 12 bulan sebelumnya.

**Probabilitas rapat FOMC:** tautan CME FedWatch dibuka sebagai sumber resmi eksternal. Dashboard tidak menampilkan persentase buatan karena integrasi feed kontrak Fed Funds futures/CME belum tersedia. Jadwal rapat dan statement diarahkan ke kalender Federal Reserve resmi.

Tombol AI mengirim konteks makro terminal ke endpoint Asisten DaffaFX (/api/chat). AI diminta membedakan fakta dan interpretasi serta tidak mengarang probabilitas hike/hold/cut.

## Environment Variables

Di Vercel: **Project → Settings → Environment Variables**. Tambahkan sesuai provider yang kamu punya:

| Variable | Wajib? | Kegunaan |
|---|---|---|
| `GEMINI_API_KEY` | Disarankan | Semua analisis AI |
| `GEMINI_MODEL` | Opsional | Default `gemini-2.5-flash` |
| `FMP_API_KEY` | Opsional | FMP quotes dan FMP Forex News (tergantung entitlement paket) |
| `FRED_API_KEY` | Opsional | Seri makro FRED |

**Jangan** menaruh API key di `index.html`, file JS frontend, GitHub commit, atau chat publik. Jangan menyalin key AskNews yang pernah tercantum di dokumen lama. Rotasi/revoke key tersebut di dashboard AskNews. AskNews adalah layanan pencarian berita, bukan feed kalender ekonomi terstruktur yang dapat menjamin Actual/Forecast/Previous; kalender versi ini menggunakan BiQuote.

## Deploy ke Vercel

1. Ekstrak ZIP.
2. Buat repository GitHub baru atau ganti isi repository lama setelah membuat backup.
3. Upload semua folder dan file dengan struktur yang sama; jangan menghapus folder `api` atau `lib`.
4. Import repository ke Vercel atau tunggu deployment otomatis jika repository sudah terhubung.
5. Tambahkan Environment Variables di atas.
6. Redeploy setelah menambahkan/mengubah Environment Variables.
7. Buka endpoint pemeriksaan:
   - `/api/health`
   - `/api/data`
   - `/api/live`
8. Buka halaman utama dan periksa Economic Calendar, Live News, AI Analyzer, AI popup, serta Geopolitical Monitor.

## Pengujian

Jalankan secara lokal (Node.js 20+):

```bash
npm run check
```

Pemeriksaan ini memvalidasi sintaks file backend. Inline JavaScript pada `index.html` juga diperiksa saat proses rekonstruksi.

### Arti status

- `BIQUOTE FEED`: permintaan kalender terbaru berhasil.
- `CACHED / STALE`: feed gagal, data lama dipertahankan dan tidak dianggap terbaru.
- `WAIT`: Actual belum tersedia dari provider.
- `WAIT / CHECK FEED`: waktu event sudah lewat tetapi Actual belum diterima; jangan dianggap nol.
- `FMP Forex News`: feed FMP.
- `Google News RSS fallback`: fallback berita, bukan feed FMP.

## Catatan trading

Surprise Actual vs Forecast bukan sinyal BUY/SELL otomatis. CPI/PPI yang lebih tinggi biasanya hawkish untuk USD, sementara klaim pengangguran dan unemployment rate memiliki interpretasi berbeda. Reaksi pasar dapat menyimpang karena revisi data, positioning, yield, DXY, dan faktor geopolitik. Gunakan konfirmasi harga dan manajemen risiko; dashboard bukan jaminan hasil trading.
