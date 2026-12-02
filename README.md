# Dashboard Deteksi Hari Tidak Biasa pada Aktivitas Investor Asing (LQ45)

**Foreign Activity Monitor (FAM)** menggunakan **React (Vite + Recharts)** sebagai frontend dan **Flask** sebagai backend API yang terhubung langsung ke modul inferensi `deteksi_hari_baru.py` serta model **Isolation Forest (IF)** dan **Local Outlier Factor (LOF)** untuk lima saham LQ45: **BBCA, BBRI, BMRI, TLKM, dan ASII**.

---

## Struktur Proyek

```text
FAS-Monitor/
├─ backend/
│  ├─ app.py                   # Server API Flask
│  └─ requirements.txt         # Dependensi backend (termasuk scikit-learn==1.6.1)
├─ data_pendukung/
│  └─ peristiwa_pasar.json     # Daftar tanggal efektif Rebalancing MSCI (2022–2024)
├─ frontend/
│  ├─ package.json             # Dependensi frontend React + Vite + Recharts
│  ├─ public/logo-pilihan.png  # Logo aplikasi
│  └─ src/
│     ├─ api.jsx               # Helper API, label, dan komponen bersama
│     ├─ LandingPage.jsx       # Halaman beranda interaktif
│     ├─ InsightWidgets.jsx    # Grafik batang fitur, histogram skor, hari serupa, jarak ambang
│     ├─ MarketEvents.jsx      # Tab Peristiwa Pasar lintas 5 saham (kalender heatmap)
│     ├─ main.jsx              # Komponen utama dashboard React
│     ├─ style.css             # Tampilan dashboard (tema terang, aksen hijau limau, font Inter)
│     └─ inter.css             # Font Inter
├─ model_tersimpan/            # Berkas model (.joblib), riwayat_<SAHAM>.csv, hasil_harian.csv
├─ deteksi_hari_baru.py        # Modul inferensi resmi model
├─ contoh_unggahan_BBCA.csv    # Contoh CSV 25 hari bursa untuk Mode A
├─ PRD.md                      # Spesifikasi fitur & uji penerimaan
└─ KONTRAK_TEKNIS.md           # Kontrak antarmuka modul model & API
```

---

## 1. Penempatan Berkas Model

Pastikan folder `model_tersimpan/` berada di akar proyek (sejajar dengan `deteksi_hari_baru.py`) dan berisi 11 berkas berikut:

- `model_BBCA.joblib`, `model_BBRI.joblib`, `model_BMRI.joblib`, `model_TLKM.joblib`, `model_ASII.joblib`
- `riwayat_BBCA.csv`, `riwayat_BBRI.csv`, `riwayat_BMRI.csv`, `riwayat_TLKM.csv`, `riwayat_ASII.csv`
- `hasil_harian.csv`

> **Keamanan:** Gunakan hanya berkas `.joblib` resmi yang disertakan dalam proyek ini; jangan memuat berkas model dari sumber yang tidak tepercaya.

---

## 2. Cara Membuat Lingkungan Python & Memasang Dependensi Backend (Windows PowerShell)

Model `.joblib` disimpan menggunakan **scikit-learn 1.6.1**, sehingga lingkungan backend wajib menggunakan **Python 3.10–3.12** (disarankan **Python 3.12**).

Buka PowerShell di folder proyek:

```powershell
# 1. Buat virtual environment menggunakan Python 3.12
py -3.12 -m venv .venv

# 2. (Opsional) Aktifkan virtual environment
.\.venv\Scripts\Activate.ps1

# 3. Pasang dependensi backend (termasuk scikit-learn==1.6.1)
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

---

## 3. Cara Menjalankan Backend Flask

Dari folder akar proyek pada **Terminal 1** PowerShell:

```powershell
.\.venv\Scripts\python.exe backend\app.py
```

Biarkan terminal ini tetap terbuka. Server Flask berjalan di `http://127.0.0.1:5000`.

---

## 4. Cara Memasang Dependensi & Menjalankan Frontend React

Buka **Terminal 2** PowerShell:

```powershell
cd frontend
npm install
npm run dev
```

Untuk build produksi frontend:

```powershell
cd frontend
npm run build
```

---

## 5. Alamat Aplikasi dan API

- **Frontend React:** `http://127.0.0.1:5173`
- **Backend API Flask:** `http://127.0.0.1:5000`
- **Endpoint utama:**
  - `GET /api/status` — Status koneksi backend, versi `scikit-learn`, serta ketersediaan model dan data
  - `GET /api/saham` — Daftar saham yang didukung beserta rentang tanggal historis
  - `GET /api/riwayat/<ticker>` — Data historis OHLCV + transaksi asing, hasil model, simpangan fitur, dan label pola
  - `GET /api/peristiwa` — Peta peristiwa pasar lintas lima saham (kalender harian, penanda MSCI & setelah libur panjang)
  - `GET /api/distribusi/<ticker>` — Histogram distribusi skor Isolation Forest 737 hari latih beserta ambang 3%
  - `POST /api/serupa/<ticker>` — Mencari 3–5 hari historis dengan profil lima fitur paling mirip
  - `POST /api/nilai/<ticker>` — Unggah CSV untuk penilaian data baru (Mode A)
  - `POST /api/simulasi/<ticker>` — Simulasi what-if pada tanggal historis beserta jarak ke ambang dan hari serupa (Mode C)
  - `GET /api/contoh` — Unduh `contoh_unggahan_BBCA.csv`

---

## 6. Solusi untuk Error Umum

1. **`Tidak dapat terhubung ke backend. Pastikan server Flask berjalan di http://127.0.0.1:5000.`**
   - Pastikan Terminal 1 (`.\.venv\Scripts\python.exe backend\app.py`) sedang berjalan dan tidak ada proses lain yang memakai port `5000`.

2. **`InconsistentVersionWarning` atau error saat memuat `.joblib`**
   - Pastikan backend dijalankan menggunakan `.venv` berbasiskan Python 3.10–3.12 dengan `scikit-learn==1.6.1`, bukan Python 3.14 atau versi `scikit-learn` lain.

3. **`Activate.ps1 cannot be loaded because running scripts is disabled`**
   - Tidak perlu mengaktifkan venv dengan `Activate.ps1`; cukup panggil langsung `.\.venv\Scripts\python.exe` seperti pada langkah di atas.

4. **`Berkas ... belum tersedia di folder model_tersimpan`**
   - Pastikan seluruh 11 berkas model dan data berada langsung di dalam `model_tersimpan\` (bukan di subfolder bersarang seperti `Model (1)\Model\`).

5. **Error validasi CSV saat unggah data baru**
   - Pastikan CSV memiliki kolom wajib `date, high, low, close, volume, foreign_buy, foreign_sell`, minimal 20 hari bursa berurutan, tanpa tanggal ganda, `volume > 0`, `close > 0`, `high >= low`, dan `foreign_buy + foreign_sell > 0`.
