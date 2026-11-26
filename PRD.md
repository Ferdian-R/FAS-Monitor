# PRD — Dashboard Deteksi Hari Tidak Biasa pada Aktivitas Investor Asing (LQ45)

Proyek: Tugas Besar Machine Learning, Kelompok 11 · Saham: BBCA, BBRI, BMRI, TLKM, ASII
Pemilik model: Lutfi · Pemilik antarmuka web: (teman satu kelompok) · Teknologi: Python + Streamlit

## 1. Ringkasan

Model Isolation Forest (IF) dan Local Outlier Factor (LOF) sudah selesai dilatih dan disimpan. Dokumen ini meminta **antarmuka web** yang memperlihatkan hasilnya kepada pengguna dan membiarkan pengguna menilai data baru. Antarmuka **tidak perlu memahami isi model**: semua perhitungan dilakukan oleh modul `deteksi_hari_baru.py` (lihat `KONTRAK_TEKNIS.md`). Tugas antarmuka adalah memanggil fungsi, menampilkan hasil dengan benar, dan menangani kesalahan masukan.

## 2. Masalah dan tujuan

- **Masalah:** aktivitas beli/jual investor asing bisa menandai peristiwa pasar, tetapi tidak ada label resmi "hari anomali". Hari tidak biasa harus dikenali dari pola data.
- **Tujuan sistem:** membantu pengguna menemukan hari dengan pola aktivitas asing yang tidak biasa dan menelusuri alasannya.
- **Bukan tujuan:** memprediksi harga; memberi sinyal beli atau jual; membuktikan adanya manipulasi pasar.

## 3. Pengguna

Investor dan analis yang memantau aktivitas investor asing pada saham LQ45. Pengguna tidak diasumsikan paham machine learning; semua istilah teknis perlu penjelasan singkat.

## 4. Halaman dan fitur

Satu aplikasi Streamlit dengan tiga tab.

### Tab 1 — Riwayat
| Kode | Kebutuhan | Rincian |
|---|---|---|
| R-01 | Pilih saham | Pilihan: BBCA, BBRI, BMRI, TLKM, ASII |
| R-02 | Pilih rentang tanggal | Bawaan: seluruh periode (2022-01 s.d. 2025-02) |
| R-03 | Grafik candlestick | Harga harian (open, high, low, close) dengan penanda hari tidak biasa. Warna penanda: **ungu** = IF dan LOF, **oranye** = hanya IF, **hijau** = hanya LOF. Sertakan legenda |
| R-04 | Tabel hari tidak biasa | Tanggal, status, nilai kelima fitur, skor IF, skor LOF; dapat diurutkan; dapat diunduh sebagai CSV |
| R-05 | Ringkasan angka | Jumlah hari ditandai IF, LOF, dan irisan keduanya pada rentang terpilih |
| R-06 | Penjelasan irisan | Teks singkat: hari yang ditandai **kedua** model adalah yang paling meyakinkan |

### Tab 2 — Nilai Data Baru
**Mode A — Unggah data (≥ 20 hari bursa).**
| Kode | Kebutuhan | Rincian |
|---|---|---|
| A-01 | Pilih saham dan unggah CSV | Format kolom ada di `KONTRAK_TEKNIS.md`; sediakan tautan unduh `contoh_unggahan_BBCA.csv` |
| A-02 | Hasil per hari | Setiap hari mulai baris ke-20 dinilai; tampilkan tabel hasil dan grafik skor IF per tanggal dengan garis ambang |
| A-03 | Penanganan galat | Pesan galat dari modul ditampilkan apa adanya dengan `st.error`; peringatan ditampilkan dengan `st.warning`; aplikasi tidak boleh crash |

**Mode C — Simulasi tanggal (what-if).**
| Kode | Kebutuhan | Rincian |
|---|---|---|
| C-01 | Pilih saham dan tanggal | Tanggal dari riwayat tersimpan (mulai hari ke-20 data) |
| C-02 | Form nilai hari itu | Enam kolom (high, low, close, volume, foreign_buy, foreign_sell) terisi nilai aktual dan **boleh diubah** |
| C-03 | Hasil | Status, "lebih ekstrem daripada X% hari historis", fitur paling menyimpang beserta nilainya, kelima fitur hari itu |
| C-04 | Tombol "Kembalikan nilai aktual" | Mengembalikan form ke nilai asli |
| C-05 | Catatan | Tampilkan teks: *"Untuk tanggal historis, model sudah pernah melihat hari ini saat dilatih; gunakan mode ini untuk memahami cara kerja model, bukan sebagai uji akurasi."* |

### Tab 3 — Tentang
Cara kerja singkat (dua model, lima fitur, hari ditandai bila termasuk 3% skor paling ekstrem pada data historis), arti status, dan keterbatasan (bagian 6).

## 5. Aturan tampilan wajib

1. Pakai istilah **"Foreign Activity Spike"** (sudah ada di kolom `status`). Dilarang memakai istilah yang mengarah ke arah transaksi, misalnya "akumulasi", "distribusi", "bullish", "bearish". Model menangkap lonjakan **intensitas** aktivitas asing, bukan arahnya.
2. Tampilkan peringatan tetap di semua tab: **"Hari yang ditandai berarti tidak biasa, bukan bukti adanya peristiwa tertentu, dan bukan sinyal beli atau jual."**
3. Setiap istilah teknis diberi penjelasan singkat (tooltip atau teks di bawahnya): FPR, NFR, Z-Score NFF₂₀, Normalized Spread, Volume Surge, skor IF, skor LOF.
4. Bahasa Indonesia.
5. Jangan menghitung ulang fitur atau skor di antarmuka. Semua angka berasal dari modul atau berkas hasil.

## 6. Keterbatasan (tampilkan di tab Tentang)

- Model dilatih pada data Januari 2022 – Februari 2025; bila perilaku pasar bergeser jauh atau terjadi aksi korporasi (misalnya stock split), model perlu dilatih ulang.
- Tidak ada label hari anomali, sehingga akurasi klasik tidak dapat dihitung; evaluasi bersifat tidak langsung.
- Masukan Mode A harus hari bursa berurutan tanpa hari yang terlewat.

## 7. Di luar cakupan

Data real-time; login pengguna; menambah saham di luar kelima saham; melatih ulang model dari antarmuka; notifikasi.

## 8. Persyaratan non-fungsional

- Jalan lokal dengan `streamlit run app.py` dan dapat di-deploy ke Streamlit Community Cloud lewat repositori GitHub (seluruh berkas ≈ 32 MB; tiap berkas < 100 MB).
- Model dimuat sekali dengan `@st.cache_resource` (modul sudah menyimpan cache sendiri; cukup pastikan tidak memuat ulang di setiap interaksi).
- Waktu respons: Mode A (≤ 500 baris) dan Mode C di bawah 3 detik.
- Tampilan terbaca di layar laptop; tidak wajib responsif untuk ponsel.

## 9. Kriteria selesai (uji penerimaan)

Angka acuan di bawah berasal dari model buatan Lutfi di Google Colab; desimal bisa berbeda tipis bila model dilatih ulang, tetapi **status** harus sama.

| No | Uji | Hasil yang diharapkan |
|---|---|---|
| 1 | Tab Riwayat, tiap saham, seluruh periode | Hari ditandai IF = 22 dan LOF = 22 untuk setiap saham; irisan: BBCA 15, BBRI 16, BMRI 13, TLKM 16, ASII 17 |
| 2 | Mode C: BBCA, 2022-11-30, tanpa perubahan | Status "Foreign Activity Spike (IF dan LOF)"; lebih ekstrem dari ≈ 99,9% hari historis; fitur paling menyimpang `vol_surge`; FPR ≈ 0,88 dan Volume Surge ≈ 4,41 |
| 3 | Mode C: BBCA, 2022-11-30, ubah `volume` = 72.879.650, `foreign_buy` = `foreign_sell` = 49.793.247, `high` = 9.346,5, `low` = 9.253,5 | Status berubah menjadi "Normal" (≈ 3,5% hari historis lebih ekstrem) |
| 4 | Mode A: unggah `contoh_unggahan_BBCA.csv` (25 baris), saham BBCA | 6 hari dinilai (2022-11-23 s.d. 2022-11-30); hanya 2022-11-30 berstatus bukan "Normal" |
| 5 | Mode A: unggah CSV dengan < 20 baris, tanpa kolom `volume`, atau dengan volume 0 | Pesan galat dari modul tampil di `st.error`, aplikasi tetap berjalan |
| 6 | Mode A: CSV dengan celah tanggal > 14 hari | Hasil tampil beserta `st.warning` dari modul |
| 7 | Mengganti saham di Mode A, tetapi mengunggah data saham lain | Aplikasi tidak crash (hasil tetap dihitung; boleh ditambah catatan bahwa harga tidak sesuai saham terpilih) |
| 8 | Tab Riwayat: ubah rentang tanggal | Ringkasan angka (R-05) ikut berubah sesuai rentang |

## 10. Pembagian tanggung jawab

| Pihak | Tanggung jawab |
|---|---|
| Lutfi (model) | `deteksi_hari_baru.py`, folder `model_tersimpan/`, kebenaran angka, melatih ulang bila perlu |
| Pemilik antarmuka | `app.py` dan seluruh tampilan sesuai dokumen ini |
| Bersama | Mengubah kontrak (nama fungsi, kolom) hanya dengan kesepakatan kedua pihak; model baru cukup menimpa isi `model_tersimpan/` |
