import math
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)
import deteksi_hari_baru as dhb

app = Flask(__name__)
app.json.allow_nan = False
CORS(app, resources={r'/api/*': {'origins': ['http://localhost:5173', 'http://127.0.0.1:5173']}})

DATA = ROOT / 'model_tersimpan'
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
    for name in ['flag_if', 'flag_lof']:
        result[name] = flags(result[name])
    result['status'] = [status(a, b) for a, b in zip(result.flag_if, result.flag_lof)]
    return jsonify(
        success=True,
        ticker=ticker,
        history=records(raw.sort_values('date')),
        results=records(result.sort_values('date')),
    )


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
    model_exists = (DATA / f'model_{ticker}.joblib').is_file()
    if not model_exists:
        return jsonify(
            success=True,
            model_available=False,
            rows=len(clean),
            start=start_date,
            end=end_date,
            warnings=warnings,
        )

    if not get_sklearn_version():
        raise ModuleNotFoundError('scikit-learn', name='scikit-learn')

    result, warnings = dhb.nilai_hari_baru(ticker, df)
    threshold = clean_scalar(dhb.muat_model(ticker)['thr_if'])
    return jsonify(
        success=True,
        model_available=True,
        rows=len(clean),
        start=start_date,
        end=end_date,
        results=records(result),
        warnings=warnings,
        threshold=threshold,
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
    return jsonify(success=True, results=records(result), warnings=warnings)


preload_models()

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=False)
