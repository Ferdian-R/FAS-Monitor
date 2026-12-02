# Kontrak Teknis — Antarmuka Sistem dan Modul Model

Sistem utama menggunakan arsitektur dua lapis: **Frontend React (Vite + Recharts)** berkomunikasi lewat HTTP/JSON ke **Backend API Flask (`backend/app.py`)**, dan hanya backend yang berinteraksi langsung dengan modul inferensi `deteksi_hari_baru.py`, folder `model_tersimpan/`, serta folder `data_pendukung/`. Selama kontrak ini tidak berubah, model dapat dilatih ulang tanpa mengubah backend maupun frontend.

---

## 1. Struktur Berkas

```text
FAS-Monitor/
├─ backend/
│  ├─ app.py                     # Server API Flask (penghubung frontend ke modul model)
│  └─ requirements.txt           # Dependensi backend (termasuk scikit-learn==1.6.1)
├─ data_pendukung/
│  └─ peristiwa_pasar.json       # Daftar tanggal efektif Rebalancing MSCI (2022–2024)
├─ frontend/
│  ├─ index.html                 # Halaman akar Vite
│  ├─ package.json               # Dependensi frontend (React 19, Vite 6, Recharts)
│  ├─ package-lock.json
│  ├─ public/
│  │  ├─ logo-pilihan.png        # Logo utama & favicon aplikasi
│  │  └─ logo.svg
│  └─ src/
│     ├─ api.jsx                 # Helper HTTP/JSON (mendukung AbortSignal), label, komponen bersama
│     ├─ LandingPage.jsx         # Halaman beranda pengantar & navigasi ke dashboard
│     ├─ InsightWidgets.jsx      # FeatureBars, ScoreDistribution, SimilarDays, ThresholdBar, DayDetailPanel
│     ├─ MarketEvents.jsx        # Tab Peristiwa Pasar lintas 5 saham (kalender heatmap & tabel)
│     ├─ main.jsx                # Komponen utama dashboard React
│     ├─ style.css               # Gaya antarmuka (tema terang, aksen hijau limau)
│     └─ inter.css               # Konfigurasi font Inter
├─ model_tersimpan/              # Keluaran pelatihan model (11 berkas, jangan diubah)
│  ├─ model_<SAHAM>.joblib       # 5 berkas model (IF + LOF + scaler + ambang + skor latih)
│  ├─ riwayat_<SAHAM>.csv        # Data mentah harian, 756 baris per saham
│  └─ hasil_harian.csv           # Hasil model historis, 3.685 baris (5 × 737 hari)
├─ deteksi_hari_baru.py          # Modul inferensi resmi model (fungsi lama tidak diubah)
├─ contoh_unggahan_BBCA.csv      # Contoh CSV unggahan Mode A (25 baris)
├─ PRD.md                        # Spesifikasi produk & uji penerimaan
├─ KONTRAK_TEKNIS.md             # Dokumen ini
└─ README.md                     # Panduan instalasi & menjalankan sistem
```

`<SAHAM>` ∈ `{BBCA, BBRI, BMRI, TLKM, ASII}`.

Modul `deteksi_hari_baru.py` mencari folder `model_tersimpan/` relatif terhadap direktori kerja. `backend/app.py` secara otomatis mengatur `sys.path` dan `os.chdir(ROOT)` ke folder akar proyek sehingga `model_tersimpan/` dan `data_pendukung/` selalu ditemukan saat backend dijalankan.

---

## 2. Fungsi Modul Python yang Dipanggil Backend (`deteksi_hari_baru.py`)

### A. Fungsi Inti (Tanda Tangan & Keluaran Tetap)
```python
import deteksi_hari_baru as dhb

# Validasi awal tabel masukan (Mode A, sebelum cek ketersediaan model)
clean_df, peringatan = dhb.validasi_input(riwayat)

# Mode A: riwayat = DataFrame, >= 20 baris hari bursa berurutan
hasil, peringatan = dhb.nilai_hari_baru("BBCA", riwayat)

# Mode C: tanggal dari riwayat tersimpan; 'ubah' = dict kolom -> nilai baru (boleh None)
hasil_1_baris, peringatan = dhb.simulasikan_hari("BBCA", "2022-11-30", ubah={"volume": 7.2e7})

# Memuat objek model (dipakai untuk preload saat startup dan mengambil ambang IF & LOF)
model = dhb.muat_model("BBCA")
thr_if, thr_lof = model["thr_if"], model["thr_lof"]
```

### B. Fungsi Tambahan (Penjelasan Fitur, Hari Serupa, & Distribusi Skor)
```python
# F3: simpangan baku per fitur (z_*) dan label pola deskriptif
z_df = dhb.simpangan_fitur("BBCA", hasil)
hasil_lengkap = dhb.tambahkan_penjelasan("BBCA", hasil)

# F2: k hari historis paling mirip (jarak Euclidean pada ruang 5 fitur terbakukan)
serupa = dhb.cari_hari_serupa("BBCA", fitur_baris, k=5, kecualikan_tanggal="2022-11-30")

# F4: histogram skor IF 737 hari latih beserta ambang 3%
dist = dhb.distribusi_skor_if("BBCA", bins=30)
```

- `validasi_input`, `nilai_hari_baru`, dan `simulasikan_hari` mengembalikan **tuple `(DataFrame, list[str])`**.
- Bila masukan tidak valid, modul melempar **`ValueError` berbahasa Indonesia** yang ditangkap `backend/app.py` menjadi HTTP `400` dengan `{"success": false, "error": "<pesan>"}`.
- `muat_model(ticker)` menyimpan cache di memori (`_CACHE`), `_baca_riwayat` dan `_hari_latih` memakai `functools.lru_cache`, dan `backend/app.py` memanggil `preload_models()` saat server mulai.

---

## 3. Kontrak API Backend Flask (`backend/app.py`)

- **Base URL:** `http://127.0.0.1:5000/api`
- **CORS:** Diizinkan untuk origin `http://localhost:5173` dan `http://127.0.0.1:5173` pada rute `/api/*`.
- **Serialisasi JSON:** `app.json.allow_nan = False`. Nilai `NaN`/`Infinity` dikonversi menjadi `null` melalui `clean_scalar()`, tipe NumPy/pandas dikonversi ke tipe bawaan Python, dan tanggal diformat `YYYY-MM-DD`.

### Daftar Endpoint

| Method & Path | Permintaan (Request) | Respons Sukses (`200 OK`) |
|---|---|---|
| `GET /api/status` | — | `{ success: true, ready: bool, sklearn_version: str\|null, models: {<ticker>: bool}, riwayat: {<ticker>: bool}, history: bool }` |
| `GET /api/saham` | — | `{ success: true, stocks: [{ ticker, model_available, riwayat_available, rows, start, end }] }` |
| `GET /api/contoh` | — | Unduhan berkas `contoh_unggahan_BBCA.csv` (`attachment`) |
| `GET /api/riwayat/<ticker>` | Path param `<ticker>` | `{ success: true, ticker, history: [...], results: [...] }` (`results` mencakup `flag_if`/`flag_lof` boolean, `status`, `z_*`, `pola`, `pola_label`, `pola_semua`, `fitur_paling_menyimpang`, `simpangan_baku_dari_biasa`) |
| `GET /api/peristiwa` | Query opsional: `mulai`, `akhir` (`YYYY-MM-DD`), `min_saham` (default `1`) | `{ success: true, rentang: {mulai, akhir}, sumber_msci, ringkasan: {tanggal_ditandai, peristiwa_luas, tanggal_msci_ditandai, tanggal_libur_ditandai, tanggal_peristiwa_diketahui, baris_ditandai, baris_msci_ditandai, baris_libur_ditandai, total_hari_bursa}, hari: [...], kalender: [...] }` |
| `GET /api/distribusi/<ticker>` | Query opsional: `bins` (10–80, default `30`) | `{ success: true, ticker, bins: [{mulai, akhir, tengah, jumlah}], ambang, n, n_ditandai }` |
| `POST /api/serupa/<ticker>` | `application/json`: `{ "fitur": {nfr, fpr, z_nff20, norm_spread, vol_surge}, "kecualikan_tanggal": "YYYY-MM-DD"\|null, "k": 5 }` | `{ success: true, ticker, serupa: [{date, jarak, skor_if, status, nfr, fpr, z_nff20, norm_spread, vol_surge, peristiwa: [...]}] }` |
| `POST /api/nilai/<ticker>` | `multipart/form-data` dengan field `file` (`.csv`) | Jika model tersedia: `{ success: true, model_available: true, rows, start, end, history: [...], has_open: bool, open_estimated: bool, results: [...], warnings: [...], threshold: float, threshold_lof: float }` <br> Jika model belum tersedia: `{ success: true, model_available: false, rows, start, end, history: [...], has_open: bool, open_estimated: bool, warnings: [...] }` |
| `POST /api/simulasi/<ticker>` | `application/json`: `{ "date": "YYYY-MM-DD", "values": { "high", "low", "close", "volume", "foreign_buy", "foreign_sell" } }` | `{ success: true, results: [<1 baris + z_* & pola>], warnings: [...], threshold_if, threshold_lof, jarak_ke_ambang_if, jarak_ke_ambang_lof, serupa: [...] }` |

### Format Respons Galat

Semua galat dikembalikan dalam format seragam `{"success": false, "error": "<pesan>"}`:

| Kode HTTP | Penyebab |
|---|---|
| `400 Bad Request` | Ticker tidak dikenal, parameter query/JSON tidak valid, berkas bukan CSV/kosong/rusak, atau `ValueError` dari `deteksi_hari_baru.py` |
| `404 / 405` | Rute tidak ditemukan atau metode HTTP tidak diizinkan (ditangani `@app.errorhandler(HTTPException)`) |
| `503 Service Unavailable` | Berkas di `model_tersimpan/` atau `contoh_unggahan_BBCA.csv` tidak ditemukan (`FileNotFoundError`), atau dependensi Python belum terpasang (`ModuleNotFoundError`) |
| `500 Internal Server Error` | Galat pemrosesan tak terduga di sisi server (rincian dicatat pada log terminal backend) |

---

## 4. Format Masukan Mode A (CSV Unggahan)

| Kolom | Wajib | Keterangan |
|---|---|---|
| `date` | ya | Format tanggal yang dapat dibaca `pd.to_datetime`, disarankan `YYYY-MM-DD` |
| `high`, `low`, `close` | ya | Harga; `high ≥ low`, `close > 0` |
| `volume` | ya | `> 0` (lembar saham) |
| `foreign_buy`, `foreign_sell` | ya | `≥ 0` (lembar saham); jumlah keduanya `> 0` |
| `open_price` | tidak | Opsional (juga mengenali kolom `open`); tidak dipakai untuk perhitungan fitur, digunakan untuk menggambar candlestick pada Mode A (bila tidak tersedia, `open_price` tampilan diperkirakan dari `close` hari sebelumnya dalam rentang `[low, high]`) |

Aturan validasi:
- Berkas harus berekstensi `.csv` dan dapat dibaca sebagai CSV.
- Minimal **20 baris** hari bursa berurutan (hari yang dinilai + 19 hari sebelumnya); tanpa tanggal ganda; tanpa nilai kosong/non-numerik pada kolom wajib; kolom lain diabaikan; urutan baris bebas (modul mengurutkan berdasarkan `date`).
- Hari mulai baris ke-20 dinilai, sehingga `N` baris menghasilkan `N − 19` hasil.
- Jika terdapat selisih tanggal antarbaris berurutan `> 14` hari, modul menambahkan peringatan ke daftar `warnings` tanpa menghentikan penilaian.

---

## 5. Kolom Hasil Inferensi & Penjelasan (`results`)

| Kolom | Tipe | Arti |
|---|---|---|
| `date` | string (`YYYY-MM-DD`) | Hari yang dinilai |
| `nfr`, `fpr`, `z_nff20`, `norm_spread`, `vol_surge` | angka | Lima fitur resmi hari tersebut |
| `z_nfr`, `z_fpr`, `z_z_nff20`, `z_norm_spread`, `z_vol_surge` | angka | Simpangan tiap fitur dari kebiasaan saham dalam satuan simpangan baku (`StandardScaler` model) |
| `skor_if` | angka | Skor Isolation Forest; **makin negatif makin tidak biasa** |
| `flag_if` | bool | `True` bila `skor_if ≤ thr_if` |
| `lebih_ekstrem_dari_pct_if` | angka (0–100) | Persentase hari historis yang kurang ekstrem daripada hari ini (Mode A & Mode C) |
| `skor_lof` | angka | Skor LOF; **makin negatif makin tidak biasa** |
| `flag_lof` | bool | `True` bila `skor_lof ≤ thr_lof` |
| `status` | teks | `Normal`, `Foreign Activity Spike (IF dan LOF)`, `Foreign Activity Spike (hanya IF)`, atau `Foreign Activity Spike (hanya LOF)` |
| `fitur_paling_menyimpang` | teks | Nama fitur dengan penyimpangan absolut terbesar |
| `simpangan_baku_dari_biasa` | angka | Penyimpangan fitur paling menyimpang dalam simpangan baku bertanda |
| `pola` | teks | Kode pola deskriptif utama (`ramai_dua_sisi`, `arus_bersih_ekstrem`, `harga_bergejolak`, `asing_sepi`, `kombinasi_tidak_biasa`, atau `normal`) |
| `pola_label` | teks | Label bahasa Indonesia untuk pola utama |
| `pola_semua` | teks | Daftar seluruh label pola deskriptif yang terpenuhi, dipisahkan koma |

---

## 6. Berkas Data Tersimpan & Data Pendukung

- **`model_tersimpan/riwayat_<SAHAM>.csv`** (756 baris; `2022-01-03` s.d. `2025-02-21`): `date, open_price, high, low, close, volume, foreign_buy, foreign_sell`. 19 hari pertama hanya konteks.
- **`model_tersimpan/hasil_harian.csv`** (3.685 baris = 5 × 737; `2022-01-28` s.d. `2025-02-21`): urutan baris per saham identik dengan data latih LOF (`m["lof"]._fit_X`).
- **`data_pendukung/peristiwa_pasar.json`**: daftar 11 tanggal efektif MSCI Index Review (2022–2024). Penanda `"Hari pertama setelah libur panjang"` dihitung otomatis oleh backend dari `riwayat_BBCA.csv` (jarak `> 3` hari kalender dari hari bursa sebelumnya).

---

## 7. Hal yang Tidak Boleh Dilakukan Antarmuka

- Menghitung ulang fitur, skor IF/LOF, simpangan baku, pola, histogram, jarak ke ambang, atau hari serupa di frontend.
- Memuat berkas `.joblib` di luar `dhb.muat_model()`.
- Mengubah isi folder `model_tersimpan/` atau mengubah tanda tangan/keluaran fungsi lama di `deteksi_hari_baru.py`.
- Menjalankan backend dengan versi `scikit-learn` selain `1.6.1` (`backend/requirements.txt`, Python 3.10–3.12).

---

## 8. Memeriksa Lingkungan & Kesiapan Sistem

```powershell
# 1) Uji kesesuaian urutan data latih LOF & distribusi skor (bagian wajib)
.\.venv\Scripts\python.exe -c "import numpy as np, deteksi_hari_baru as dhb
for t in ['BBCA','BBRI','BMRI','TLKM','ASII']:
    m = dhb.muat_model(t); lat = dhb._hari_latih(t)
    assert np.allclose(m['lof']._fit_X, m['scaler'].transform(lat[dhb.FEATURES]), atol=1e-6), t
    assert dhb.distribusi_skor_if(t)['n_ditandai'] == 22, t
print('OK')"

# 2) Uji inferensi Mode A dengan berkas contoh
.\.venv\Scripts\python.exe -c "import pandas as pd, deteksi_hari_baru as dhb; h, p = dhb.nilai_hari_baru('BBCA', pd.read_csv('contoh_unggahan_BBCA.csv')); print(h[['date', 'skor_if', 'status']])"
```
