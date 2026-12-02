"""Modul inti sistem: menilai apakah hari (atau rangkaian hari) tidak biasa berdasarkan data historis.

Dipakai oleh dashboard Foreign Activity Monitor (React + Flask). Dua cara pemakaian:
  A. nilai_hari_baru(ticker, riwayat)    -> riwayat = tabel >= 20 hari bursa berurutan (unggahan pengguna)
  C. simulasikan_hari(ticker, tanggal)   -> memakai riwayat tersimpan, hari itu boleh diubah (what-if)
"""
import functools
import os
import numpy as np
import pandas as pd
import joblib

FEATURES = ["nfr", "fpr", "z_nff20", "norm_spread", "vol_surge"]
WINDOW = 20
KOLOM_WAJIB = ["date", "high", "low", "close", "volume", "foreign_buy", "foreign_sell"]
FOLDER = "model_tersimpan"
_CACHE = {}


def muat_model(ticker, folder=FOLDER):
    key = (ticker, folder)
    if key not in _CACHE:
        _CACHE[key] = joblib.load(os.path.join(folder, f"model_{ticker}.joblib"))
    return _CACHE[key]


def validasi_input(riwayat):
    """Memeriksa tabel masukan; melempar ValueError dengan pesan yang jelas. Mengembalikan (tabel_rapi, peringatan)."""
    if not isinstance(riwayat, pd.DataFrame):
        raise ValueError("Masukan harus berupa tabel (DataFrame/CSV).")
    hilang = [c for c in KOLOM_WAJIB if c not in riwayat.columns]
    if hilang:
        raise ValueError(f"Kolom wajib tidak ditemukan: {hilang}. Kolom wajib: {KOLOM_WAJIB}")
    df = riwayat.copy()
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    if df["date"].isna().any():
        raise ValueError("Ada tanggal yang tidak dapat dibaca pada kolom 'date'.")
    for c in KOLOM_WAJIB[1:]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    if df[KOLOM_WAJIB[1:]].isna().any().any():
        raise ValueError("Ada nilai kosong atau bukan angka pada kolom harga, volume, atau transaksi asing.")
    if df["date"].duplicated().any():
        raise ValueError("Ada tanggal ganda.")
    df = df.sort_values("date").reset_index(drop=True)
    if len(df) < WINDOW:
        raise ValueError(f"Butuh minimal {WINDOW} hari bursa berurutan (hari yang dinilai + 19 hari sebelumnya); data ada {len(df)} baris.")
    if (df.volume <= 0).any():
        raise ValueError("Volume harus lebih dari 0.")
    if ((df.foreign_buy < 0) | (df.foreign_sell < 0)).any():
        raise ValueError("foreign_buy dan foreign_sell tidak boleh negatif.")
    if ((df.foreign_buy + df.foreign_sell) <= 0).any():
        raise ValueError("Ada hari dengan foreign_buy + foreign_sell = 0, NFR tidak dapat dihitung.")
    if (df.high < df.low).any():
        raise ValueError("Ada hari dengan high lebih rendah dari low.")
    if (df.close <= 0).any():
        raise ValueError("Harga penutupan (close) harus lebih dari 0.")
    peringatan = []
    selisih = df["date"].diff().dt.days.dropna()
    if (selisih > 14).any():
        peringatan.append("Ada celah tanggal lebih dari 14 hari; pastikan data berupa hari bursa berurutan tanpa hari yang terlewat, "
                          "karena jendela 20 hari menjadi tidak sebanding.")
    return df, peringatan


def bentuk_fitur(df):
    """Lima fitur resmi tim. Jendela 20 hari menyertakan hari yang dinilai; hanya memakai hari sebelumnya dan hari itu sendiri."""
    g = df.sort_values("date").copy()
    tot = g.foreign_buy + g.foreign_sell
    nff = g.foreign_buy - g.foreign_sell
    g["nfr"] = nff / tot
    g["fpr"] = tot / (2 * g.volume)
    g["z_nff20"] = (nff - nff.rolling(WINDOW).mean()) / nff.rolling(WINDOW).std()
    g["norm_spread"] = (g.high - g.low) / g.close
    g["vol_surge"] = g.volume / g.volume.rolling(WINDOW).mean()
    return g.dropna(subset=FEATURES).reset_index(drop=True)


def _status(f_if, f_lof):
    if f_if and f_lof:
        return "Foreign Activity Spike (IF dan LOF)"
    if f_if:
        return "Foreign Activity Spike (hanya IF)"
    if f_lof:
        return "Foreign Activity Spike (hanya LOF)"
    return "Normal"


def nilai_hari_baru(ticker, riwayat, folder=FOLDER):
    """Mode A. riwayat = tabel hari bursa berurutan (>= 20 baris). Setiap hari mulai baris ke-20 dinilai.
    Mengembalikan (hasil, peringatan)."""
    df, peringatan = validasi_input(riwayat)
    m = muat_model(ticker, folder)
    f = bentuk_fitur(df)
    X = m["scaler"].transform(f[FEATURES])
    s_if = np.mean([mod.score_samples(X) for mod in m["if_models"]], axis=0)
    s_lof = m["lof"].score_samples(X)
    out = f[["date"] + FEATURES].copy()
    out["skor_if"] = s_if
    out["flag_if"] = s_if <= m["thr_if"]
    out["lebih_ekstrem_dari_pct_if"] = [(m["train_if"] > s).mean() * 100 for s in s_if]
    out["skor_lof"] = s_lof
    out["flag_lof"] = s_lof <= m["thr_lof"]
    out["status"] = [_status(a, b) for a, b in zip(out.flag_if, out.flag_lof)]
    z = pd.DataFrame(X, columns=FEATURES)
    idx = z.abs().values.argmax(axis=1)
    out["fitur_paling_menyimpang"] = [FEATURES[i] for i in idx]
    out["simpangan_baku_dari_biasa"] = [z.iloc[r, i] for r, i in enumerate(idx)]
    return out.reset_index(drop=True), peringatan


@functools.lru_cache(maxsize=8)
def _baca_riwayat(ticker, folder=FOLDER):
    return pd.read_csv(os.path.join(folder, f"riwayat_{ticker}.csv"), parse_dates=["date"]).sort_values("date").reset_index(drop=True)


def simulasikan_hari(ticker, tanggal, ubah=None, folder=FOLDER):
    """Mode C. Memakai 19 hari tersimpan sebelum 'tanggal' + data hari itu (aktual, atau diubah lewat dict 'ubah').
    Catatan: model akhir dilatih pada seluruh riwayat, sehingga untuk tanggal historis hari itu pernah ada di data latih."""
    r = _baca_riwayat(ticker, folder)
    tgl = pd.Timestamp(tanggal)
    pos = r.index[r.date == tgl]
    if len(pos) == 0:
        raise ValueError(f"Tanggal {tgl.date()} tidak ada pada riwayat tersimpan ({r.date.min().date()} sampai {r.date.max().date()}).")
    i = int(pos[0])
    if i < WINDOW - 1:
        raise ValueError("Riwayat sebelum tanggal ini kurang dari 19 hari; pilih tanggal yang lebih akhir.")
    sub = r.iloc[i - (WINDOW - 1): i + 1].copy()
    if ubah:
        for k, v in ubah.items():
            if k not in KOLOM_WAJIB[1:]:
                raise ValueError(f"Kolom '{k}' tidak dapat diubah. Pilihan: {KOLOM_WAJIB[1:]}")
            sub.loc[sub.index[-1], k] = v
    hasil, peringatan = nilai_hari_baru(ticker, sub, folder)
    return hasil.iloc[[-1]].reset_index(drop=True), peringatan


# ---------- F3: simpangan per fitur dan label pola ----------
LABEL_POLA = {
    "ramai_dua_sisi": "Volume dan aktivitas asing ramai di dua sisi",
    "arus_bersih_ekstrem": "Arus bersih asing ekstrem",
    "harga_bergejolak": "Harga bergejolak",
    "asing_sepi": "Aktivitas asing jauh di bawah biasa",
    "kombinasi_tidak_biasa": "Kombinasi fitur yang tidak biasa",
    "normal": "Normal",
}


def simpangan_fitur(ticker, fitur_df, folder=FOLDER):
    """Simpangan tiap fitur dari kebiasaan saham, dalam satuan simpangan baku (skala StandardScaler model)."""
    m = muat_model(ticker, folder)
    Z = m["scaler"].transform(fitur_df[FEATURES])
    return pd.DataFrame(Z, columns=[f"z_{c}" for c in FEATURES], index=fitur_df.index)


def kenali_pola(z):
    """z: dict/Series berisi z_<fitur>. Mengembalikan list kode pola, urut prioritas. Aturan deskriptif, bukan model."""
    kode = []
    if z["z_vol_surge"] >= 2 and z["z_fpr"] >= 1.5:
        kode.append("ramai_dua_sisi")
    if abs(z["z_z_nff20"]) >= 2.5 or abs(z["z_nfr"]) >= 2.5:
        kode.append("arus_bersih_ekstrem")
    if z["z_norm_spread"] >= 2.5:
        kode.append("harga_bergejolak")
    if z["z_fpr"] <= -2.5:
        kode.append("asing_sepi")
    return kode or ["kombinasi_tidak_biasa"]


def tambahkan_penjelasan(ticker, hasil, folder=FOLDER):
    """Menambah kolom z_<fitur>, pola, pola_label, pola_semua ke tabel hasil (harus punya 5 kolom fitur).
    Pola hanya diberikan untuk hari yang ditandai; hari Normal diberi 'normal'."""
    z = simpangan_fitur(ticker, hasil, folder)
    out = pd.concat([hasil, z], axis=1)
    ditandai = out["flag_if"].astype(bool) | out["flag_lof"].astype(bool)
    pola = [kenali_pola(r) if d else ["normal"] for (_, r), d in zip(z.iterrows(), ditandai)]
    out["pola"] = [p[0] for p in pola]
    out["pola_label"] = [LABEL_POLA[p[0]] for p in pola]
    out["pola_semua"] = [", ".join(LABEL_POLA[k] for k in p) for p in pola]
    if "fitur_paling_menyimpang" not in out.columns:
        idx = z.abs().values.argmax(axis=1)
        out["fitur_paling_menyimpang"] = [FEATURES[i] for i in idx]
        out["simpangan_baku_dari_biasa"] = [z.iloc[r, i] for r, i in enumerate(idx)]
    return out


# ---------- F2: hari serupa ----------
@functools.lru_cache(maxsize=8)
def _hari_latih(ticker, folder=FOLDER):
    """Tabel hari latih saham ini, urut tanggal. Urutannya sama dengan data latih LOF."""
    h = pd.read_csv(os.path.join(folder, "hasil_harian.csv"), parse_dates=["date"])
    h = h[h.ticker.astype(str).str.upper() == ticker].sort_values("date").reset_index(drop=True)
    for c in ["flag_if", "flag_lof"]:
        h[c] = h[c].astype(str).str.strip().str.lower().isin(["true", "1"])
    return h


def cari_hari_serupa(ticker, fitur_baris, k=5, kecualikan_tanggal=None, folder=FOLDER):
    """Mencari k hari historis yang paling mirip (jarak Euclidean di ruang 5 fitur terbakukan),
    memakai data latih yang tersimpan di model LOF. fitur_baris: dict berisi 5 fitur."""
    m = muat_model(ticker, folder)
    lat = _hari_latih(ticker, folder)
    if len(lat) != m["lof"].n_samples_fit_:
        raise ValueError("Data hasil_harian.csv tidak sesuai dengan data latih model; hari serupa tidak dapat dicari.")
    X = m["scaler"].transform(pd.DataFrame([fitur_baris])[FEATURES])
    jarak, idx = m["lof"].kneighbors(X, n_neighbors=k + 1)
    keluar = []
    for d, i in zip(jarak[0], idx[0]):
        baris = lat.iloc[int(i)]
        tgl = baris.date.strftime("%Y-%m-%d")
        if kecualikan_tanggal and tgl == str(pd.Timestamp(kecualikan_tanggal).date()):
            continue
        keluar.append(dict(date=tgl, jarak=float(d), skor_if=float(baris.skor_if),
                           status=_status(bool(baris.flag_if), bool(baris.flag_lof)),
                           **{c: float(baris[c]) for c in FEATURES}))
    return keluar[:k]


# ---------- F4: distribusi skor ----------
def distribusi_skor_if(ticker, bins=30, folder=FOLDER):
    """Histogram skor IF 737 hari latih, ambang IF, dan jumlah hari di bawah ambang."""
    m = muat_model(ticker, folder)
    s = np.asarray(m["train_if"])
    counts, edges = np.histogram(s, bins=bins)
    return dict(
        bins=[dict(mulai=float(a), akhir=float(b), tengah=float((a + b) / 2), jumlah=int(c))
              for a, b, c in zip(edges[:-1], edges[1:], counts)],
        ambang=float(m["thr_if"]), n=int(len(s)), n_ditandai=int((s <= m["thr_if"]).sum()),
    )
