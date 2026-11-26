# Kontrak Teknis — Antarmuka ke Modul Model

Antarmuka hanya berinteraksi dengan modul `deteksi_hari_baru.py` dan berkas di folder `model_tersimpan/`. Selama kontrak ini tidak berubah, model dapat dilatih ulang tanpa mengubah aplikasi.

## 1. Struktur berkas

```
repo/
├─ app.py                       # dibuat pemilik antarmuka
├─ deteksi_hari_baru.py         # modul model (dari Lutfi, jangan diubah)
├─ requirements.txt
├─ contoh_unggahan_BBCA.csv
└─ model_tersimpan/             # dari Lutfi (keluaran Notebook 5)
   ├─ model_<SAHAM>.joblib      # 5 berkas, dimuat oleh modul
   ├─ riwayat_<SAHAM>.csv       # data mentah harian, 756 baris per saham
   └─ hasil_harian.csv          # hasil model per hari, 3.685 baris
```
`<SAHAM>` ∈ {BBCA, BBRI, BMRI, TLKM, ASII}. Modul mencari folder `model_tersimpan` relatif terhadap **direktori kerja** saat aplikasi dijalankan (jalankan `streamlit run app.py` dari folder repo).

## 2. Fungsi yang boleh dipanggil

```python
import deteksi_hari_baru as dhb

# Mode A: riwayat = DataFrame, >= 20 baris hari bursa berurutan
hasil, peringatan = dhb.nilai_hari_baru("BBCA", riwayat)

# Mode C: tanggal dari riwayat tersimpan; 'ubah' = dict kolom -> nilai baru (boleh None)
hasil_1_baris, peringatan = dhb.simulasikan_hari("BBCA", "2022-11-30", ubah={"volume": 7.2e7})
```

- Kedua fungsi mengembalikan **tuple `(DataFrame, list[str])`**: tabel hasil dan daftar peringatan (boleh kosong).
- Bila masukan tidak valid, fungsi melempar **`ValueError` dengan pesan berbahasa Indonesia yang siap ditampilkan**. Tangkap dan tampilkan dengan `st.error(str(e))`.
- `simulasikan_hari` mengembalikan tepat satu baris (hari yang dipilih).
- Kolom yang boleh diubah lewat `ubah`: `high, low, close, volume, foreign_buy, foreign_sell`.

## 3. Format masukan Mode A (CSV unggahan)

| Kolom | Wajib | Keterangan |
|---|---|---|
| `date` | ya | Format tanggal yang dapat dibaca, disarankan `YYYY-MM-DD` |
| `high`, `low`, `close` | ya | Harga; `high ≥ low`, `close > 0` |
| `volume` | ya | > 0 (lembar saham) |
| `foreign_buy`, `foreign_sell` | ya | ≥ 0 (lembar saham); jumlah keduanya > 0 |
| `open_price` | tidak | Dibutuhkan hanya bila antarmuka ingin menggambar candlestick dari data unggahan |

Aturan: minimal **20 baris** hari bursa berurutan (hari yang dinilai + 19 hari sebelumnya); tanpa tanggal ganda; kolom lain diabaikan; urutan baris bebas (modul mengurutkan). Hari mulai baris ke-20 dinilai, jadi N baris menghasilkan N − 19 hasil. Contoh: `contoh_unggahan_BBCA.csv`.

## 4. Kolom hasil (`hasil`)

| Kolom | Tipe | Arti |
|---|---|---|
| `date` | tanggal | Hari yang dinilai |
| `nfr`, `fpr`, `z_nff20`, `norm_spread`, `vol_surge` | angka | Lima fitur hari itu |
| `skor_if` | angka | Skor Isolation Forest; **makin negatif makin tidak biasa** |
| `flag_if` | bool | `True` bila skor ≤ ambang IF |
| `lebih_ekstrem_dari_pct_if` | angka 0–100 | Persentase hari historis yang kurang ekstrem daripada hari ini |
| `skor_lof` | angka | Skor LOF; makin negatif makin tidak biasa |
| `flag_lof` | bool | `True` bila skor ≤ ambang LOF |
| `status` | teks | Salah satu dari: `Normal`, `Foreign Activity Spike (IF dan LOF)`, `Foreign Activity Spike (hanya IF)`, `Foreign Activity Spike (hanya LOF)` |
| `fitur_paling_menyimpang` | teks | Nama fitur dengan penyimpangan terbesar (salah satu dari lima fitur) |
| `simpangan_baku_dari_biasa` | angka | Penyimpangan fitur tersebut dari kebiasaan saham itu, dalam satuan simpangan baku (bertanda; negatif = di bawah biasa) |

Ambang IF dan LOF tidak perlu diakses antarmuka; cukup pakai `flag_if`, `flag_lof`, dan `status`. Untuk garis ambang pada grafik skor, ambil dari `muat_model(ticker)["thr_if"]` (nilai tunggal per saham).

## 5. Berkas data tersimpan

**`riwayat_<SAHAM>.csv`** (756 baris; 2022-01-03 s.d. 2025-02-21): `date, open_price, high, low, close, volume, foreign_buy, foreign_sell`. Dipakai untuk candlestick dan untuk daftar tanggal Mode C. Catatan: 19 hari pertama hanya konteks dan tidak punya hasil model.

**`hasil_harian.csv`** (3.685 baris = 5 saham × 737 hari): `date, ticker, nfr, fpr, z_nff20, norm_spread, vol_surge, close, skor_if, flag_if, skor_lof, flag_lof`. Dipakai untuk tab Riwayat. Kolom `status` tidak ada di berkas ini; bentuk sendiri dengan aturan yang sama seperti pada bagian 4:

```python
def status(f_if, f_lof):
    if f_if and f_lof: return "Foreign Activity Spike (IF dan LOF)"
    if f_if:           return "Foreign Activity Spike (hanya IF)"
    if f_lof:          return "Foreign Activity Spike (hanya LOF)"
    return "Normal"
```
Gabungkan dengan `riwayat_<SAHAM>.csv` berdasarkan `date` untuk memperoleh `open_price`, `high`, `low`.

## 6. Hal yang tidak boleh dilakukan antarmuka

- Menghitung ulang fitur, skor, atau ambang sendiri.
- Memuat berkas `.joblib` langsung (gunakan fungsi modul).
- Mengubah isi `deteksi_hari_baru.py` atau `model_tersimpan/`.
- Memakai versi scikit-learn selain yang tertulis di `requirements.txt`.

## 7. Memeriksa lingkungan

Jalankan sebelum membangun antarmuka; hasil harus tanpa galat dan status hari terakhir = "Foreign Activity Spike (IF dan LOF)":

```python
import pandas as pd, deteksi_hari_baru as dhb
hasil, peringatan = dhb.nilai_hari_baru("BBCA", pd.read_csv("contoh_unggahan_BBCA.csv"))
print(hasil[["date", "skor_if", "status"]])
```
