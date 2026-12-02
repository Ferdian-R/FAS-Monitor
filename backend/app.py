import functools
import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)
import deteksi_hari_baru as dhb

app = Flask(__name__)
app.json.allow_nan = False
CORS(app, resources={r'/api/*': {'origins': ['http://localhost:5173', 'http://127.0.0.1:5173']}})

DATA = ROOT / 'model_tersimpan'
SUPPORT_DATA = ROOT / 'data_pendukung'
TICKERS = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII']
SIMULATION_FIELDS = {'high', 'low', 'close', 'volume', 'foreign_buy', 'foreign_sell'}


def error(message, code=400):
    return jsonify(success=False, error=str(message)), code


def ticker_value(value):
    normalized = str(value).strip().upper()
    if normalized not in TICKERS:
        raise ValueError(f'Saham "{value}" tidak dikenal. Pilihan yang didukung: {", ".join(TICKERS)}.')
    return normalized


def read_csv(path):
    if not path.is_file():
        raise FileNotFoundError(f'Berkas {path.name} belum tersedia di folder model_tersimpan.')
    return pd.read_csv(path)


def clean_scalar(value):
    """Mengonversi tipe NumPy/pandas dan mengganti NaN/Infinity dengan None agar JSON standar valid."""
    if value is None:
        return None
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, (np.integer, int)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        val = float(value)
        return val if math.isfinite(val) else None
    if pd.isna(value):
        return None
    return value


def records(df):
    out = df.copy()
    for col in out.columns:
        if pd.api.types.is_datetime64_any_dtype(out[col]):
            out[col] = out[col].dt.strftime('%Y-%m-%d')
    raw_records = out.to_dict(orient='records')
    return [{k: clean_scalar(v) for k, v in row.items()} for row in raw_records]


def status(flag_if, flag_lof):
    if flag_if and flag_lof:
        return 'Foreign Activity Spike (IF dan LOF)'
    if flag_if:
        return 'Foreign Activity Spike (hanya IF)'
    if flag_lof:
        return 'Foreign Activity Spike (hanya LOF)'
    return 'Normal'


def flags(series):
    result = series.astype(str).str.strip().str.lower().map({'true': True, 'false': False, '1': True, '0': False})
    if result.isna().any():
        raise ValueError('Nilai flag model pada hasil_harian.csv tidak valid.')
    return result


def get_sklearn_version():
    try:
        import sklearn
        return sklearn.__version__
    except Exception:
        return None


@functools.lru_cache(maxsize=1)
def load_event_metadata():
    msci_path = SUPPORT_DATA / 'peristiwa_pasar.json'
    msci_dates = set()
    sumber_msci = ''
    if msci_path.is_file():
        payload = json.loads(msci_path.read_text(encoding='utf-8'))
        msci_dates = {str(d).strip() for d in payload.get('msci', [])}
        sumber_msci = str(payload.get('sumber_msci', ''))

    post_holiday = set()
    ref_path = DATA / 'riwayat_BBCA.csv'
    if ref_path.is_file():
        df_ref = pd.read_csv(ref_path, usecols=['date'])
        dates = pd.to_datetime(df_ref['date'], errors='coerce').dropna().drop_duplicates().sort_values().reset_index(drop=True)
        diffs = dates.diff().dt.days
        post_holiday = set(dates[diffs > 3].dt.strftime('%Y-%m-%d').tolist())
    return msci_dates, post_holiday, sumber_msci


def event_labels_for_date(date_str):
    msci_dates, post_holiday, _ = load_event_metadata()
    labels = []
    if date_str in msci_dates:
        labels.append('Rebalancing MSCI')
    if date_str in post_holiday:
        labels.append('Hari pertama setelah libur panjang')
    return labels


def enrich_similar(items):
    out = []
    for item in items:
        clean_item = {k: clean_scalar(v) for k, v in item.items()}
        clean_item['peristiwa'] = event_labels_for_date(clean_item['date'])
        out.append(clean_item)
    return out


def preload_models():
    """Memuat model yang tersedia saat server dimulai agar inferensi pertama cepat."""
    if not get_sklearn_version():
        return
    for ticker in TICKERS:
        path = DATA / f'model_{ticker}.joblib'
        if path.is_file():
            try:
                dhb.muat_model(ticker)
            except Exception as exc:
                app.logger.warning('Gagal memuat model %s saat startup: %s', ticker, exc)


@app.errorhandler(ValueError)
def value_error(e):
    return error(e, 400)


@app.errorhandler(FileNotFoundError)
def file_error(e):
    return error(e, 503)


@app.errorhandler(ModuleNotFoundError)
def module_error(e):
    return error(f'Dependensi Python belum lengkap ({e.name}). Jalankan instalasi requirements terlebih dahulu.', 503)


@app.errorhandler(HTTPException)
def http_error(e):
    return error(e.description, e.code)


@app.errorhandler(Exception)
def server_error(e):
    app.logger.exception('Kesalahan pemrosesan')
    return error('Terjadi kesalahan saat memproses data. Periksa berkas model dan terminal backend.', 500)


@app.get('/api/status')
def health():
    models = {t: (DATA / f'model_{t}.joblib').is_file() for t in TICKERS}
    riwayat = {t: (DATA / f'riwayat_{t}.csv').is_file() for t in TICKERS}
    history_available = (DATA / 'hasil_harian.csv').is_file()
    sklearn_version = get_sklearn_version()
    ready = bool(sklearn_version) and history_available and all(models.values()) and all(riwayat.values())
    return jsonify(
        success=True,
        ready=ready,
        sklearn_version=sklearn_version,
        models=models,
        riwayat=riwayat,
        history=history_available,
    )


@app.get('/api/saham')
def stocks():
    items = []
    for t in TICKERS:
        raw_path = DATA / f'riwayat_{t}.csv'
        model_path = DATA / f'model_{t}.joblib'
        start_date = None
        end_date = None
        rows = 0
        if raw_path.is_file():
            try:
                df_dates = pd.read_csv(raw_path, usecols=['date'])
                dates = pd.to_datetime(df_dates['date'], errors='coerce').dropna()
                if not dates.empty:
                    start_date = dates.min().strftime('%Y-%m-%d')
                    end_date = dates.max().strftime('%Y-%m-%d')
                    rows = int(len(dates))
            except Exception:
                pass
        items.append({
            'ticker': t,
            'model_available': model_path.is_file(),
            'riwayat_available': raw_path.is_file(),
            'rows': rows,
            'start': start_date,
            'end': end_date,
        })
    return jsonify(success=True, stocks=items)


@app.get('/api/contoh')
def example():
    path = ROOT / 'contoh_unggahan_BBCA.csv'
    if not path.is_file():
        raise FileNotFoundError('Berkas contoh_unggahan_BBCA.csv tidak ditemukan.')
    return send_file(path, as_attachment=True, download_name='contoh_unggahan_BBCA.csv')


@app.get('/api/riwayat/<ticker>')
def history(ticker):
    ticker = ticker_value(ticker)
    raw = read_csv(DATA / f'riwayat_{ticker}.csv')
    result = read_csv(DATA / 'hasil_harian.csv')
    raw['date'] = pd.to_datetime(raw.date, errors='raise')
    result = result[result.ticker.astype(str).str.upper() == ticker].copy()
    result['date'] = pd.to_datetime(result.date, errors='raise')
    result = result.sort_values('date').reset_index(drop=True)
    for name in ['flag_if', 'flag_lof']:
        result[name] = flags(result[name])
    result['status'] = [status(a, b) for a, b in zip(result.flag_if, result.flag_lof)]
    if (DATA / f'model_{ticker}.joblib').is_file() and get_sklearn_version():
        result = dhb.tambahkan_penjelasan(ticker, result)
    return jsonify(
        success=True,
        ticker=ticker,
        history=records(raw.sort_values('date')),
        results=records(result),
    )


@app.get('/api/peristiwa')
def market_events():
    df = read_csv(DATA / 'hasil_harian.csv')
    df['date'] = pd.to_datetime(df['date'], errors='raise')
    df['ticker'] = df['ticker'].astype(str).str.strip().str.upper()
    for name in ['flag_if', 'flag_lof']:
        df[name] = flags(df[name])
    df['status'] = [status(a, b) for a, b in zip(df.flag_if, df.flag_lof)]
    df['date_str'] = df['date'].dt.strftime('%Y-%m-%d')

    mulai = request.args.get('mulai', '').strip()
    akhir = request.args.get('akhir', '').strip()
    min_saham_raw = request.args.get('min_saham', '1').strip()
    try:
        min_saham = int(min_saham_raw) if min_saham_raw != '' else 1
    except ValueError:
        raise ValueError('Parameter min_saham harus berupa bilangan bulat.')
    if min_saham < 0:
        raise ValueError('Parameter min_saham tidak boleh negatif.')

    if mulai:
        try:
            mulai_ts = pd.Timestamp(mulai)
            if pd.isna(mulai_ts):
                raise ValueError()
        except Exception:
            raise ValueError('Format parameter mulai tidak valid (gunakan YYYY-MM-DD).')
    else:
        mulai_ts = None

    if akhir:
        try:
            akhir_ts = pd.Timestamp(akhir)
            if pd.isna(akhir_ts):
                raise ValueError()
        except Exception:
            raise ValueError('Format parameter akhir tidak valid (gunakan YYYY-MM-DD).')
    else:
        akhir_ts = None

    if mulai_ts is not None and akhir_ts is not None and mulai_ts > akhir_ts:
        raise ValueError('Tanggal mulai harus sebelum atau sama dengan tanggal akhir.')

    min_date_all = df['date'].min().strftime('%Y-%m-%d')
    max_date_all = df['date'].max().strftime('%Y-%m-%d')

    if mulai_ts is not None:
        df = df[df['date'] >= mulai_ts]
    if akhir_ts is not None:
        df = df[df['date'] <= akhir_ts]

    msci_dates, post_holiday, sumber_msci = load_event_metadata()
    ticker_order = {t: idx for idx, t in enumerate(TICKERS)}

    kalender = []
    baris_ditandai = 0
    baris_msci_ditandai = 0
    baris_libur_ditandai = 0

    for date_str, group in df.groupby('date_str', sort=True):
        flagged = group[group['flag_if'] | group['flag_lof']]
        n_ditandai = int(len(flagged))
        n_kedua = int((flagged['flag_if'] & flagged['flag_lof']).sum())
        if n_ditandai >= 3:
            skala = 'luas'
        elif n_ditandai == 2:
            skala = 'beberapa'
        elif n_ditandai == 1:
            skala = 'satu'
        else:
            skala = 'normal'

        peristiwa = []
        if date_str in msci_dates:
            peristiwa.append('Rebalancing MSCI')
        if date_str in post_holiday:
            peristiwa.append('Hari pertama setelah libur panjang')

        saham_list = [
            {'ticker': row.ticker, 'status': row.status}
            for row in sorted(flagged.itertuples(index=False), key=lambda r: ticker_order.get(r.ticker, 99))
        ]
        baris_ditandai += n_ditandai
        if date_str in msci_dates:
            baris_msci_ditandai += n_ditandai
        if date_str in post_holiday:
            baris_libur_ditandai += n_ditandai

        kalender.append({
            'date': date_str,
            'n_ditandai': n_ditandai,
            'n_kedua_model': n_kedua,
            'skala': skala,
            'peristiwa': peristiwa,
            'saham': saham_list,
        })

    hari_filtered = [h for h in kalender if h['n_ditandai'] >= min_saham]
    ditandai_days = [h for h in kalender if h['n_ditandai'] >= 1]
    ringkasan = {
        'tanggal_ditandai': len(ditandai_days),
        'peristiwa_luas': sum(1 for h in ditandai_days if h['n_ditandai'] >= 3),
        'tanggal_msci_ditandai': sum(1 for h in ditandai_days if 'Rebalancing MSCI' in h['peristiwa']),
        'tanggal_libur_ditandai': sum(1 for h in ditandai_days if 'Hari pertama setelah libur panjang' in h['peristiwa']),
        'tanggal_peristiwa_diketahui': sum(1 for h in ditandai_days if len(h['peristiwa']) > 0),
        'baris_ditandai': baris_ditandai,
        'baris_msci_ditandai': baris_msci_ditandai,
        'baris_libur_ditandai': baris_libur_ditandai,
        'total_hari_bursa': len(kalender),
    }
    return jsonify(
        success=True,
        rentang={'mulai': min_date_all, 'akhir': max_date_all},
        sumber_msci=sumber_msci,
        ringkasan=ringkasan,
        hari=hari_filtered,
        kalender=kalender,
    )


@app.get('/api/distribusi/<ticker>')
def distribution(ticker):
    ticker = ticker_value(ticker)
    if not (DATA / f'model_{ticker}.joblib').is_file():
        raise FileNotFoundError(f'Model {ticker} belum tersedia di folder model_tersimpan.')
    if not get_sklearn_version():
        raise ModuleNotFoundError('scikit-learn', name='scikit-learn')
    bins_raw = request.args.get('bins', '30').strip()
    try:
        bins = int(bins_raw)
    except ValueError:
        raise ValueError('Parameter bins harus berupa bilangan bulat.')
    bins = min(max(bins, 10), 80)
    return jsonify(success=True, ticker=ticker, **dhb.distribusi_skor_if(ticker, bins=bins))


@app.post('/api/serupa/<ticker>')
def similar_days(ticker):
    ticker = ticker_value(ticker)
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get('fitur'), dict):
        raise ValueError('Data fitur wajib dikirim dalam format JSON.')
    raw_fitur = body['fitur']
    if set(raw_fitur.keys()) < set(dhb.FEATURES):
        missing = [c for c in dhb.FEATURES if c not in raw_fitur]
        raise ValueError(f'Fitur wajib belum lengkap: {missing}.')
    fitur = {}
    for col in dhb.FEATURES:
        try:
            val = float(raw_fitur[col])
            if not math.isfinite(val):
                raise ValueError()
            fitur[col] = val
        except (TypeError, ValueError):
            raise ValueError(f'Nilai fitur "{col}" harus berupa angka yang valid.')

    k_raw = body.get('k', 5)
    try:
        k = int(k_raw)
    except (TypeError, ValueError):
        raise ValueError('Parameter k harus berupa bilangan bulat.')
    k = min(max(k, 1), 10)
    kecualikan = body.get('kecualikan_tanggal') or None

    if not (DATA / f'model_{ticker}.joblib').is_file():
        raise FileNotFoundError(f'Model {ticker} belum tersedia di folder model_tersimpan.')
    if not (DATA / 'hasil_harian.csv').is_file():
        raise FileNotFoundError('Berkas hasil_harian.csv belum tersedia di folder model_tersimpan.')
    if not get_sklearn_version():
        raise ModuleNotFoundError('scikit-learn', name='scikit-learn')

    serupa = dhb.cari_hari_serupa(ticker, fitur, k=k, kecualikan_tanggal=kecualikan)
    return jsonify(success=True, ticker=ticker, serupa=enrich_similar(serupa))


@app.post('/api/nilai/<ticker>')
def evaluate(ticker):
    ticker = ticker_value(ticker)
    if 'file' not in request.files:
        raise ValueError('Pilih berkas CSV terlebih dahulu.')
    file = request.files['file']
    if not file or not file.filename:
        raise ValueError('Pilih berkas CSV terlebih dahulu.')
    if not file.filename.lower().endswith('.csv'):
        raise ValueError('Berkas harus berformat CSV (.csv).')
    try:
        df = pd.read_csv(file)
    except (pd.errors.ParserError, pd.errors.EmptyDataError, UnicodeDecodeError):
        raise ValueError('Berkas CSV kosong atau tidak dapat dibaca.')

    clean, warnings = dhb.validasi_input(df)
    start_date = clean.date.min().strftime('%Y-%m-%d')
    end_date = clean.date.max().strftime('%Y-%m-%d')
    price_history = clean[['date', 'high', 'low', 'close']].copy()
    open_col = next((c for c in clean.columns if str(c).strip().lower() in ('open_price', 'open')), None)
    open_series = pd.to_numeric(clean[open_col], errors='coerce') if open_col else pd.Series(np.nan, index=clean.index)
    open_estimated = bool(open_series.isna().any())
    if open_estimated:
        prev_close = price_history['close'].shift(1).fillna(price_history['close'])
        fallback_open = prev_close.clip(lower=price_history['low'], upper=price_history['high'])
        open_series = open_series.fillna(fallback_open)
    price_history['open_price'] = open_series
    has_open = not open_estimated

    model_exists = (DATA / f'model_{ticker}.joblib').is_file()
    if not model_exists:
        return jsonify(
            success=True,
            model_available=False,
            rows=len(clean),
            start=start_date,
            end=end_date,
            history=records(price_history),
            has_open=has_open,
            open_estimated=open_estimated,
            warnings=warnings,
        )

    if not get_sklearn_version():
        raise ModuleNotFoundError('scikit-learn', name='scikit-learn')

    result, warnings = dhb.nilai_hari_baru(ticker, df)
    result = dhb.tambahkan_penjelasan(ticker, result)
    model = dhb.muat_model(ticker)
    threshold = clean_scalar(model['thr_if'])
    threshold_lof = clean_scalar(model['thr_lof'])
    return jsonify(
        success=True,
        model_available=True,
        rows=len(clean),
        start=start_date,
        end=end_date,
        history=records(price_history),
        has_open=has_open,
        open_estimated=open_estimated,
        results=records(result),
        warnings=warnings,
        threshold=threshold,
        threshold_lof=threshold_lof,
    )


@app.post('/api/simulasi/<ticker>')
def simulate(ticker):
    ticker = ticker_value(ticker)
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not body.get('date') or not isinstance(body.get('values'), dict):
        raise ValueError('Tanggal dan nilai simulasi wajib diisi.')
    if set(body['values']) != SIMULATION_FIELDS:
        raise ValueError('Enam nilai simulasi wajib diisi (high, low, close, volume, foreign_buy, foreign_sell).')
    try:
        values = {k: float(v) for k, v in body['values'].items()}
        if not all(math.isfinite(v) for v in values.values()):
            raise ValueError()
    except (TypeError, ValueError):
        raise ValueError('Nilai simulasi harus berupa angka yang valid.')

    if not (DATA / f'model_{ticker}.joblib').is_file():
        raise FileNotFoundError(f'Model {ticker} belum tersedia di folder model_tersimpan.')
    if not (DATA / f'riwayat_{ticker}.csv').is_file():
        raise FileNotFoundError(f'Data riwayat {ticker} belum tersedia di folder model_tersimpan.')
    if not get_sklearn_version():
        raise ModuleNotFoundError('scikit-learn', name='scikit-learn')

    result, warnings = dhb.simulasikan_hari(ticker, body['date'], ubah=values)
    result = dhb.tambahkan_penjelasan(ticker, result)
    model = dhb.muat_model(ticker)
    row = result.iloc[0]
    serupa = dhb.cari_hari_serupa(ticker, row[dhb.FEATURES].to_dict(), k=5, kecualikan_tanggal=body['date'])
    return jsonify(
        success=True,
        results=records(result),
        warnings=warnings,
        threshold_if=clean_scalar(model['thr_if']),
        threshold_lof=clean_scalar(model['thr_lof']),
        jarak_ke_ambang_if=clean_scalar(row.skor_if - model['thr_if']),
        jarak_ke_ambang_lof=clean_scalar(row.skor_lof - model['thr_lof']),
        serupa=enrich_similar(serupa),
    )


preload_models()

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=False)
