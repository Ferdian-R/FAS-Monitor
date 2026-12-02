# PRD — Dashboard Deteksi Hari Tidak Biasa pada Aktivitas Investor Asing (LQ45)

**Nama Aplikasi:** Foreign Activity Monitor (FAM)  
**Proyek:** Tugas Besar Machine Learning, Kelompok 11 · **Saham:** BBCA, BBRI, BMRI, TLKM, ASII  
**Pemilik model:** Lutfi · **Pemilik antarmuka web:** Tim Antarmuka (Kelompok 11)  
**Teknologi Sistem Utama:** React (Vite + Recharts) + Python (Flask API) + `deteksi_hari_baru.py`

---

## 1. Ringkasan

Model **Isolation Forest (IF)** dan **Local Outlier Factor (LOF)** untuk lima saham LQ45 telah selesai dilatih, disimpan di folder `model_tersimpan/` (11 berkas lengkap), dan terintegrasi ke dalam aplikasi web **Foreign Activity Monitor (FAM)**.

Antarmuka web dibangun menggunakan **React + Vite** yang terhubung ke server **Flask API (`backend/app.py`)**. Seluruh validasi data, rekayasa fitur, inferensi model, simpangan fitur, label pola, histogram distribusi, dan pencarian hari serupa dilakukan di modul `deteksi_hari_baru.py` dan backend (lihat `KONTRAK_TEKNIS.md`).

---

## 2. Masalah dan Tujuan

- **Masalah:** Aktivitas beli/jual investor asing dapat menandai peristiwa pasar yang tidak biasa, tetapi tidak tersedia label resmi "hari anomali". Hari tidak biasa harus dikenali secara *unsupervised* dari pola data historis.
- **Tujuan sistem:** Membantu pengguna menemukan hari dengan pola aktivitas investor asing yang tidak biasa pada saham LQ45, memahami peristiwa pasar lintas saham, dan menelusuri faktor penyebab statistik di baliknya.
- **Bukan tujuan:** Memprediksi arah/level harga saham, memberikan sinyal beli atau jual, maupun membuktikan terjadinya manipulasi atau peristiwa pasar tertentu.

---

## 3. Pengguna

Investor dan analis pasar yang memantau aktivitas investor asing pada saham LQ45 (BBCA, BBRI, BMRI, TLKM, ASII). Pengguna tidak diasumsikan memahami machine learning sehingga setiap istilah teknis disertai penjelasan ringkas berbahasa Indonesia.

---

## 4. Struktur Antarmuka dan Fitur

Aplikasi web terdiri dari **Halaman Beranda (Landing Page)** (`#/`) dan **Dashboard Utama** (`#/dashboard`) dengan **sidebar tetap** serta **empat tab navigasi**: **Riwayat**, **Peristiwa Pasar**, **Nilai data baru**, dan **Tentang**.

### Kerangka Global (Landing Page, Sidebar & Header)
| Kode | Kebutuhan | Rincian Implementasi Saat Ini |
|---|---|---|
| G-00 | Halaman Beranda (Landing Page) | Tampil pada rute awal (`#/`), selaras dengan tema terang beraksen hijau limau. Menampilkan indikator koneksi API, pratinjau candlestick interaktif periode `2022-11-10` s.d. `2022-12-12` (BBCA), ringkasan dataset nyata, kartu 4 ruang kerja, alur metode IF & LOF, tabel cakupan 5 saham LQ45, serta tombol kembali ke beranda di sidebar dashboard |
| G-01 | Identitas & pemilih saham global | Logo `FAM — Foreign Activity Monitor` dan dropdown pilih saham (`BBCA, BBRI, BMRI, TLKM, ASII`, bawaan `BBCA`) di sidebar (berlaku untuk Riwayat & Nilai data baru) |
| G-02 | Indikator kesiapan sistem | Kartu status di sidebar menampilkan status koneksi backend (`Backend terhubung` / `Backend belum terhubung`) dan progres ketersediaan model (`X / 5 model tersedia`) dari `GET /api/status` |
| G-03 | Banner peringatan tetap & notifikasi sistem | Banner peringatan tetap di bagian atas semua tab, ditambah notifikasi galat/info bila backend belum terhubung, `scikit-learn` belum terpasang, atau berkas model belum lengkap |

---

### Tab 1 — Riwayat
| Kode | Kebutuhan | Rincian Implementasi Saat Ini |
|---|---|---|
| R-01 | Pilih saham | Menggunakan pemilih saham global di sidebar; memuat data dari `GET /api/riwayat/<ticker>` |
| R-02 | Pilih rentang tanggal | Input tanggal `Dari` dan `Sampai` (bawaan: `2022-01-03` s.d. `2025-02-21`) dengan validasi rentang |
| R-03 | Grafik candlestick & filter kategori penanda | Grafik candlestick harian (Recharts `ComposedChart` + tooltip OHLC & status) dengan titik penanda **ungu (`#8b5cf6`)** = IF & LOF, **oranye (`#f59e0b`)** = hanya IF, **hijau (`#10b981`)** = hanya LOF, serta chip filter interaktif (`Semua ditandai`, `IF dan LOF`, `Hanya IF`, `Hanya LOF`) |
| R-04 | Tabel hari yang ditandai (dengan Pola & Fitur) | Menampilkan Tanggal, Status, **Pola** (`PatternChip`), **Fitur Paling Menyimpang**, kelima fitur, Skor IF, dan Skor LOF; dapat diurutkan, diunduh CSV, dan baris dapat diklik |
| R-05 | Ringkasan angka | Tiga kartu metrik pada rentang terpilih: **DITANDAI IF**, **DITANDAI LOF**, dan **KEDUA MODEL** |
| R-06 | Panel detail penjelasan hari (F2, F3, F4) | Mengklik baris tabel menampilkan panel detail berisi `PatternChip`, nilai asli 5 fitur, grafik batang simpangan horizontal **`FeatureBars`** (dengan pita rentang wajar −2 s.d. +2 SD), histogram **`ScoreDistribution`** (posisi skor terhadap 737 hari latih & Ambang 3%), serta daftar **`SimilarDays`** (5 hari historis paling mirip, mengecualikan hari itu sendiri, dengan tombol `Lihat di Riwayat →`) |

---

### Tab 2 — Peristiwa Pasar (F1 · Lintas 5 Saham)
| Kode | Kebutuhan | Rincian Implementasi Saat Ini |
|---|---|---|
| P-01 | Peta lintas saham (independen dari pemilih saham) | Memuat data dari `GET /api/peristiwa`; mencakup seluruh 5 saham LQ45 dengan filter rentang tanggal dan chip tahun (`Semua tahun`, `2022`–`2025`) |
| P-02 | Kartu ringkasan peristiwa | Menampilkan jumlah tanggal ditandai (≥ 1 saham), jumlah peristiwa pasar luas (≥ 3 saham bersamaan), jumlah yang bertepatan dengan **Rebalancing MSCI** (`data_pendukung/peristiwa_pasar.json`), dan jumlah pada **Hari pertama setelah libur panjang** (dihitung otomatis dari jeda hari bursa > 3 hari kalender) |
| P-03 | Kalender heatmap bulanan & inspektor hari | Grid bulanan satu kotak per hari bursa dengan gradasi intensitas 0–5 saham, penanda tepi khusus untuk tanggal MSCI dan setelah libur panjang; klik kotak tanggal untuk memperbarui inspektor daftar saham & langsung melompat ke Tab Riwayat |
| P-04 | Tabel peristiwa multi-saham (≥ 2 saham) | Kolom Tanggal, Jumlah Saham, Saham, Skala, Peristiwa; dapat diurutkan, diunduh sebagai `peristiwa_pasar_lq45.csv`, dan klik baris membuka saham pertama di Tab Riwayat |

---

### Tab 3 — Nilai Data Baru

#### Mode A — Unggah data (≥ 20 hari bursa)
| Kode | Kebutuhan | Rincian Implementasi Saat Ini |
|---|---|---|
| A-01 | Unggah CSV, persistensi sesi & reset data | Input berkas `.csv`, tautan unduh `contoh_unggahan_BBCA.csv` (`GET /api/contoh`). Data hasil unggahan tersimpan per saham (state aplikasi + `sessionStorage`) saat berpindah tab/mode, disertai tombol **`↻ Hapus data & unggah baru`** |
| A-02 | Grafik candlestick & skor di atas tabel + detail hari (F2–F4) | Mengirim CSV ke `POST /api/nilai/<ticker>`. Menampilkan 4 kartu ringkasan, grafik **candlestick pergerakan harga** dengan penanda anomali & chip filter kategori, grafik garis **Skor IF** (dengan Ambang IF) dan **Skor LOF** (dengan Ambang LOF) di atas tabel. Di bawah grafik tampil tabel hasil (termasuk kolom **Pola**, *sticky header*, unduh CSV); mengklik baris menampilkan panel penjelasan (`FeatureBars`, `ScoreDistribution`, dan `SimilarDays` via `POST /api/serupa/<ticker>`) |
| A-03 | Penanganan galat & peringatan | Galat validasi/HTTP (`400`/`503`/`500`) dan masalah koneksi tampil pada komponen notifikasi tanpa crash; peringatan modul (mis. celah > 14 hari) tampil terpisah |

#### Mode C — Simulasi tanggal (*what-if* · F2–F5)
| Kode | Kebutuhan | Rincian Implementasi Saat Ini |
|---|---|---|
| C-01 | Pilih tanggal historis | Dropdown tanggal mulai hari ke-20 (`2022-01-28` s.d. `2025-02-21`) |
| C-02 | Form angka presisi + slider interaktif (F5) | Keenam kolom (`high, low, close, volume, foreign_buy, foreign_sell`) memiliki **input angka presisi dan slider** berbatas dinamis dari nilai aktual (`volume`: 0,2×–6× aktual; `foreign_buy`/`foreign_sell`: 0 s.d. `volume` saat ini; `high`/`low`/`close`: ±15% dari `close` aktual dengan aturan `low ≤ close ≤ high`). Perubahan di-*debounce* 300 ms dengan `AbortController` |
| C-03 | Hasil simulasi, jarak ambang & penjelasan visual | Menampilkan status (`StatusBadge`), label pola (`PatternChip`), persentil, fitur paling menyimpang, **indikator bar jarak ke ambang IF & LOF** (`jarak_ke_ambang_if`/`lof` dari backend), **`FeatureBars`** (F3), **`ScoreDistribution`** (F4), **`SimilarDays`** (F2 dari respons simulasi), dan tabel satu baris |
| C-04 | Tombol "Kembalikan nilai aktual" | Mereset keenam input dan slider ke nilai aktual tanggal terpilih |
| C-05 | Catatan simulasi historis | Teks tetap: *"Untuk tanggal historis, model sudah pernah melihat hari ini saat dilatih; gunakan mode ini untuk memahami cara kerja model, bukan sebagai uji akurasi."* |

---

### Tab 4 — Tentang
Menyajikan cara kerja dua model (IF & LOF, lima fitur, ambang 3% paling ekstrem), arti 4 status, **aturan 5 label pola deskriptif** (dengan penjelasan bahwa ambang z-score pola dan ambang peristiwa pasar luas ≥ 3 saham adalah pilihan desain tim), panduan istilah, serta daftar keterbatasan termasuk catatan bahwa hari serupa ≠ penyebab sama dan penanda MSCI/libur hanya mencakup sebagian hari ditandai (±13% MSCI, ±10% setelah libur panjang).

---

## 5. Aturan Tampilan Wajib

1. **Istilah status konsisten:** Gunakan **"Foreign Activity Spike"**; dilarang memakai istilah arah transaksi ("akumulasi", "distribusi", "bullish", "bearish").
2. **Peringatan tetap di semua tab:** *"Hari yang ditandai berarti tidak biasa, bukan bukti adanya peristiwa tertentu, dan bukan sinyal beli atau jual."*
3. **Penjelasan istilah teknis:** Panel lipat **Panduan istilah dan fitur** tersedia di semua tab/mode.
4. **Bahasa Indonesia:** Seluruh label antarmuka, pesan galat, dan penjelasan berbahasa Indonesia.
5. **Tanpa perhitungan model di frontend:** Semua fitur, skor, simpangan baku, pola, histogram, jarak ambang, dan hari serupa dihitung di backend/modul.

---

## 6. Aturan Pola Deskriptif (Pilihan Desain Tim)

Hanya diberikan untuk hari yang ditandai (hari Normal berlabel `Normal`); diurutkan berdasarkan prioritas:

| Kode | Syarat (Simpangan Baku / SD) | Label |
|---|---|---|
| `ramai_dua_sisi` | `z_vol_surge ≥ 2` dan `z_fpr ≥ 1,5` | Volume dan aktivitas asing ramai di dua sisi |
| `arus_bersih_ekstrem` | `|z_z_nff20| ≥ 2,5` atau `|z_nfr| ≥ 2,5` | Arus bersih asing ekstrem |
| `harga_bergejolak` | `z_norm_spread ≥ 2,5` | Harga bergejolak |
| `asing_sepi` | `z_fpr ≤ −2,5` | Aktivitas asing jauh di bawah biasa |
| `kombinasi_tidak_biasa` | tidak memenuhi syarat di atas | Kombinasi fitur yang tidak biasa |

---

## 7. Keterbatasan & Di Luar Cakupan

- **Keterbatasan:** Dilatih pada data `2022-01-03` s.d. `2025-02-21` (perubahan rezim pasar atau *stock split* perlu pelatihan ulang); tidak ada label resmi hari anomali; hari serupa bukan bukti penyebab yang sama; penanda MSCI (±13%) dan setelah libur panjang (±10%) hanya mencakup sebagian hari ditandai; celah tanggal Mode A hanya memberi peringatan untuk celah `> 14` hari; bukan sinyal transaksi.
- **Di luar cakupan:** Data *real-time*, login pengguna, emiten di luar 5 saham LQ45, pelatihan ulang dari antarmuka, notifikasi otomatis.

---

## 8. Persyaratan Non-Fungsional

- **Backend:** Python 3.10–3.12 (`.venv`), Flask, `flask-cors`, `scikit-learn==1.6.1` (`backend/requirements.txt`), berjalan di `http://127.0.0.1:5000`.
- **Frontend:** React 19 + Vite 6 + Recharts (`frontend/package.json`), berjalan di `http://127.0.0.1:5173`, mendukung `npm run build`.
- **Performa & Aksesibilitas:** Model di-preload dan di-cache di memori; slider simulasi memakai debounce 300 ms + `AbortController`; tampilan responsif desktop hingga mobile dengan fokus keyboard dan atribut ARIA dasar.

---

## 9. Kriteria Selesai (Uji Penerimaan)

| No | Uji | Hasil yang Diharapkan |
|---|---|---|
| 1 | Kesiapan sistem (`GET /api/status` & sidebar) | Sidebar menampilkan `Backend terhubung` dan `5 / 5 model tersedia`; galat koneksi tampil rapi bila backend mati; endpoint 404/405 mengembalikan status HTTP sesuai (bukan 500) |
| 2 | Tab Riwayat, tiap saham, seluruh periode | IF = 22 dan LOF = 22 per saham; irisan: BBCA 15, BBRI 16, BMRI 13, TLKM 16, ASII 17 |
| 3 | Tab Riwayat: ubah rentang tanggal & chip filter | Ringkasan, grafik candlestick, tabel, dan CSV unduhan ikut tersaring |
| 4 | Mode C: BBCA `2022-11-30`, nilai aktual | `Foreign Activity Spike (IF dan LOF)`; ≈ 99,9%; `vol_surge`; FPR ≈ 0,88; Vol Surge ≈ 4,41; `jarak_ke_ambang_if < 0` |
| 5 | Mode C: BBCA `2022-11-30`, nilai diubah (`volume=72879650`, `foreign_buy=foreign_sell=49793247`, `high=9346.5`, `low=9253.5`) | Status berubah menjadi `Normal` (≈ 3,5%), kedua jarak ke ambang `> 0` |
| 6 | Mode A: unggah `contoh_unggahan_BBCA.csv` (25 baris), saham BBCA | 6 hari dinilai (`2022-11-23` s.d. `2022-11-30`); hanya `2022-11-30` bukan `Normal`; candlestick, grafik Skor IF & LOF tampil di atas tabel; data tersimpan antar-tab hingga tombol hapus diklik |
| 7 | Mode A: CSV `< 20` baris / tanpa `volume` / `volume = 0` / non-CSV | HTTP `400`, pesan galat tampil, aplikasi tetap berjalan |
| 8 | Mode A: CSV dengan celah tanggal `> 14` hari | Hasil tampil beserta peringatan modul |
| 9 | Ganti saham lalu unggah CSV saham lain | Aplikasi tidak crash |
| 10 | F1 (`GET /api/peristiwa` & Tab Peristiwa Pasar) | 106 tanggal ditandai (≥ 1 saham); 7 peristiwa luas (`2022-05-09, 2022-05-10, 2022-11-30, 2023-01-02, 2023-05-31, 2023-11-30, 2023-12-15`); `2023-05-31` = 4 saham (BBCA, BBRI, BMRI, TLKM) berlabel `Rebalancing MSCI`; `2022-05-09` berlabel `Hari pertama setelah libur panjang`; 18 dari 143 baris ditandai jatuh di hari MSCI |
| 11 | F5 (Slider Simulasi) | Geser cepat hanya menampilkan hasil permintaan terakhir tanpa galat; slider `foreign_buy`/`foreign_sell` tidak melebihi `volume`; `low ≤ close ≤ high` terjaga |
| 12 | F4 (`GET /api/distribusi/BBCA`) | `n = 737`, `n_ditandai = 22`, jumlah seluruh bin `= 737`; penanda `Hari ini` untuk BBCA `2022-11-30` berada di kiri garis `Ambang 3%` |
| 13 | F3 (Penjelasan & Pola) | BBCA `2022-11-30`: `z_vol_surge ≈ +6,7`, `z_norm_spread ≈ +5,5`, pola utama `ramai_dua_sisi` (juga `harga_bergejolak`); BBCA `2023-01-02`: `z_fpr ≈ −4,9` (`asing_sepi`); `2023-05-31` BBCA/BBRI/BMRI/TLKM semuanya `ramai_dua_sisi`; sebaran 143 baris ditandai: `arus_bersih_ekstrem` 66, `kombinasi_tidak_biasa` 23, `ramai_dua_sisi` 21, `harga_bergejolak` 21, `asing_sepi` 12 |
| 14 | F2 (Hari Serupa) | Simulasi BBCA `2022-11-30` menghasilkan 5 hari serupa berurutan: `2023-05-31, 2024-05-31, 2022-09-16, 2022-09-15, 2024-05-30`; BBCA `2024-05-31` teratas `2023-05-31`, diikuti `2022-11-30` dan `2023-11-30`; tanggal sendiri tidak muncul saat `kecualikan_tanggal` diisi |

---

## 10. Pembagian Tanggung Jawab

| Pihak | Tanggung Jawab |
|---|---|
| Lutfi (Tim Model) | `deteksi_hari_baru.py`, folder `model_tersimpan/` (11 berkas), kebenaran angka model, dan pelatihan ulang bila diperlukan |
| Tim Antarmuka | `backend/`, `frontend/`, `data_pendukung/`, dan dokumentasi operasional (`README.md`) |
| Bersama | Perubahan kontrak dilakukan atas kesepakatan kedua pihak; pembaruan model cukup mengganti isi `model_tersimpan/` selama kontrak dan `scikit-learn==1.6.1` tetap sama |
