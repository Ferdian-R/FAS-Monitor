import os
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import streamlit as st
import deteksi_hari_baru as dhb

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)  # Modul model menggunakan path relatif terhadap direktori kerja.
DATA = ROOT / 'model_tersimpan'
TICKERS = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII']
FEATURES = {'nfr': 'NFR', 'fpr': 'FPR', 'z_nff20': 'Z-Score NFF₂₀', 'norm_spread': 'Normalized Spread', 'vol_surge': 'Volume Surge'}
HELP = {
 'nfr': 'Perbandingan selisih beli dan jual asing dengan total transaksi asing.',
 'fpr': 'Intensitas total transaksi asing dibandingkan dengan volume saham.',
 'z_nff20': 'Seberapa jauh selisih beli dan jual asing dari rata-rata 20 hari, dalam simpangan baku.',
 'norm_spread': 'Selisih harga tertinggi dan terendah dibandingkan harga penutupan.',
 'vol_surge': 'Perbandingan volume hari ini dengan rata-rata volume 20 hari.',
 'skor_if': 'Skor Isolation Forest; semakin negatif, semakin tidak biasa.',
 'skor_lof': 'Skor Local Outlier Factor; semakin negatif, semakin tidak biasa.'}
COLORS = {'IF dan LOF': '#8b5cf6', 'hanya IF': '#f59e0b', 'hanya LOF': '#10b981'}

st.set_page_config(page_title='Foreign Activity Monitor', page_icon='◈', layout='wide')
st.markdown('''<style>
.stApp {background:#f5f7fb; color:#17233b} [data-testid="stSidebar"] {background:#101d35} [data-testid="stSidebar"] * {color:#e5edf9} 
.block-container {padding-top:2.3rem; max-width:1450px} h1,h2,h3 {letter-spacing:-.035em} h1 {font-size:2.25rem!important}
.eyebrow {color:#586de8;font-size:.72rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;margin-bottom:.55rem}
.subtle {color:#63718a;line-height:1.65} .hero {background:linear-gradient(115deg,#152748,#263e70); color:white; padding:1.5rem 1.8rem;border-radius:16px;margin:1rem 0 1.4rem}
.hero strong {font-size:1.05rem} .hero p {color:#cad5eb;margin:.45rem 0 0;line-height:1.55}
[data-testid="stMetric"] {background:white;border:1px solid #e4eaf3;border-radius:14px;padding:1rem 1.15rem} [data-testid="stMetricValue"] {font-size:1.65rem}
.stTabs [data-baseweb="tab-list"] {gap:1.5rem;border-bottom:1px solid #dfe6f0} .stTabs [data-baseweb="tab"] {height:3.3rem;font-weight:600}
.badge {display:inline-block;background:#eef1ff;color:#4d5ed1;border-radius:50px;padding:.3rem .7rem;font-size:.75rem;font-weight:700}
</style>''', unsafe_allow_html=True)


def status(a, b):
    if a and b: return 'Foreign Activity Spike (IF dan LOF)'
    if a: return 'Foreign Activity Spike (hanya IF)'
    if b: return 'Foreign Activity Spike (hanya LOF)'
    return 'Normal'


def bool_column(series):
    return series.astype(str).str.strip().str.lower().map({'true': True, 'false': False, '1': True, '0': False})


@st.cache_data
def read_csv(path, mtime):
    return pd.read_csv(path)


def load_file(path):
    return read_csv(str(path), path.stat().st_mtime_ns)


def ready(ticker):
    return (DATA / f'model_{ticker}.joblib').is_file()


def show_warnings(warnings):
    for warning in warnings: st.warning(warning)


def model_error(exc):
    st.error(f'Tidak dapat memproses data: {exc}')
    st.caption('Pastikan file model lengkap dan sesuai dengan versi pustaka pada requirements.txt.')


def feature_table():
    with st.expander('Panduan istilah dan fitur'):
        for key, text in HELP.items(): st.markdown(f'**{FEATURES.get(key, key.replace("_", " ").upper())}** — {text}')


def historical(ticker):
    hp, rp = DATA / 'hasil_harian.csv', DATA / f'riwayat_{ticker}.csv'
    if not hp.is_file() or not rp.is_file():
        st.info('Data riwayat belum tersedia. Tambahkan `hasil_harian.csv` dan file riwayat saham ke folder `model_tersimpan/` untuk mengaktifkan halaman ini.')
        return
    try:
        results, raw = load_file(hp), load_file(rp)
        required_results = {'date','ticker','flag_if','flag_lof','skor_if','skor_lof',*FEATURES}
        required_raw = {'date','open_price','high','low','close'}
        if required_results - set(results) or required_raw - set(raw):
            raise ValueError('Kolom berkas riwayat tidak sesuai kontrak teknis.')
        results = results[results.ticker.astype(str).str.upper() == ticker].copy()
        results['date'] = pd.to_datetime(results.date, errors='raise')
        raw['date'] = pd.to_datetime(raw.date, errors='raise')
        for col in ['flag_if', 'flag_lof']:
            results[col] = bool_column(results[col])
            if results[col].isna().any(): raise ValueError(f'Kolom {col} harus berisi nilai True atau False.')
        results['status'] = [status(a,b) for a,b in zip(results.flag_if, results.flag_lof)]
        if raw.empty: raise ValueError('Berkas riwayat kosong.')
        raw = raw.sort_values('date')
        dates = st.date_input('Rentang tanggal', (raw.date.min().date(), raw.date.max().date()), min_value=raw.date.min().date(), max_value=raw.date.max().date(), key='dates_'+ticker)
        if not isinstance(dates, (tuple, list)) or len(dates) != 2:
            st.info('Pilih tanggal awal dan akhir.'); return
        start, end = map(pd.Timestamp, dates)
        raw = raw[raw.date.between(start, end)]
        results = results[results.date.between(start, end)]
        a,b,c = st.columns(3)
        a.metric('Ditandai Isolation Forest', int(results.flag_if.sum()), help=HELP['skor_if'])
        b.metric('Ditandai Local Outlier Factor', int(results.flag_lof.sum()), help=HELP['skor_lof'])
        c.metric('Ditandai kedua model', int((results.flag_if & results.flag_lof).sum()), help='Hari yang ditandai oleh kedua model; kesepakatan ini bukan bukti kejadian tertentu.')
        st.markdown('#### Pergerakan harga & hari tidak biasa')
        st.caption('Penanda menunjukkan kesepakatan model pada setiap hari. 19 hari pertama adalah konteks dan belum dinilai.')
        fig = go.Figure(go.Candlestick(x=raw.date, open=raw.open_price, high=raw.high, low=raw.low, close=raw.close, name='Harga', increasing_line_color='#1a9d83', decreasing_line_color='#e26671'))
        merged = raw.merge(results[['date','flag_if','flag_lof']], on='date', how='inner')
        for label, cond in [('IF dan LOF', merged.flag_if & merged.flag_lof), ('hanya IF', merged.flag_if & ~merged.flag_lof), ('hanya LOF', ~merged.flag_if & merged.flag_lof)]:
            subset = merged[cond]
            fig.add_trace(go.Scatter(x=subset.date, y=subset.high, mode='markers', name=label, marker=dict(color=COLORS[label], size=9, symbol='diamond'), hovertemplate='%{x|%d %b %Y}<extra>'+label+'</extra>'))
        fig.update_layout(height=460, margin=dict(l=10,r=10,t=10,b=10), xaxis_rangeslider_visible=False, template='plotly_white', legend=dict(orientation='h', y=1.1))
        st.plotly_chart(fig, use_container_width=True)
        st.markdown('#### Hari yang ditandai')
        st.caption('Kesepakatan kedua model dapat menjadi prioritas untuk ditinjau, tetapi tidak membuktikan adanya peristiwa tertentu.')
        flagged = results[results.flag_if | results.flag_lof].sort_values('date', ascending=False)
        cols = ['date','status',*FEATURES,'skor_if','skor_lof']
        st.dataframe(flagged[cols], use_container_width=True, hide_index=True)
        st.download_button('Unduh hasil CSV', flagged[cols].to_csv(index=False).encode('utf-8'), f'hari_tidak_biasa_{ticker}.csv', 'text/csv')
        feature_table()
    except (ValueError, KeyError, OSError, pd.errors.ParserError) as e: model_error(e)


def upload_mode(ticker):
    st.markdown('#### Unggah data harian')
    st.caption('Sediakan setidaknya 20 hari bursa berurutan. Hari mulai baris ke-20 dapat dinilai menggunakan 19 hari sebelumnya.')
    with open(ROOT / 'contoh_unggahan_BBCA.csv', 'rb') as f:
        st.download_button('↓ Unduh contoh CSV BBCA', f.read(), 'contoh_unggahan_BBCA.csv', 'text/csv')
    file = st.file_uploader('Pilih file CSV', type='csv', help='Kolom wajib: date, high, low, close, volume, foreign_buy, foreign_sell.')
    if file is None: return
    try:
        df = pd.read_csv(file)
        clean, warnings = dhb.validasi_input(df)
        show_warnings(warnings)
        st.success(f'Format data lolos pemeriksaan dasar: {len(clean)} baris, {clean.date.min():%d %b %Y}–{clean.date.max():%d %b %Y}. Pastikan hari bursa tidak ada yang terlewat.')
        with st.expander('Lihat data yang diunggah'): st.dataframe(clean, use_container_width=True, hide_index=True)
        if not ready(ticker):
            st.info(f'Model {ticker} belum tersedia. Penilaian akan aktif setelah `model_{ticker}.joblib` ditambahkan ke folder `model_tersimpan/`.')
            return
        if st.button('Nilai data', type='primary'):
            result, warnings = dhb.nilai_hari_baru(ticker, df)
            show_warnings(warnings)
            if result.empty:
                st.warning('Tidak ada baris yang dapat dinilai. Periksa variasi data pada jendela 20 hari.'); return
            st.markdown('#### Hasil penilaian')
            st.dataframe(result, use_container_width=True, hide_index=True)
            st.download_button('Unduh hasil penilaian', result.to_csv(index=False).encode('utf-8'), f'hasil_{ticker}.csv', 'text/csv')
            fig = go.Figure(go.Scatter(x=result.date, y=result.skor_if, mode='lines+markers', name='Skor IF', line_color='#586de8'))
            fig.add_hline(y=dhb.muat_model(ticker)['thr_if'], line_dash='dash', line_color='#e88c35', annotation_text='Ambang IF')
            fig.update_layout(title='Skor Isolation Forest per hari', template='plotly_white', height=350, margin=dict(l=10,r=10,t=50,b=10))
            st.plotly_chart(fig, use_container_width=True)
            st.caption(HELP['skor_if'])
    except (ValueError, KeyError, OSError, pd.errors.ParserError) as e: model_error(e)
    except Exception as e: model_error(e)


def simulation(ticker):
    st.markdown('#### Simulasi tanggal historis')
    st.caption('Ubah nilai satu hari untuk memahami pengaruhnya terhadap hasil model.')
    st.info('Untuk tanggal historis, model sudah pernah melihat hari ini saat dilatih; gunakan mode ini untuk memahami cara kerja model, bukan sebagai uji akurasi.')
    rp = DATA / f'riwayat_{ticker}.csv'
    if not rp.is_file() or not ready(ticker):
        st.info(f'Simulasi belum tersedia. Diperlukan `riwayat_{ticker}.csv` dan `model_{ticker}.joblib` di folder `model_tersimpan/`.'); return
    try:
        raw = load_file(rp).copy()
        raw['date'] = pd.to_datetime(raw.date, errors='raise')
        raw = raw.sort_values('date').reset_index(drop=True)
        if len(raw) < 20: raise ValueError('Riwayat harus memiliki setidaknya 20 hari.')
        options = raw.date.iloc[19:].dt.strftime('%Y-%m-%d').tolist()
        date = st.selectbox('Tanggal', options, index=len(options)-1, key='sim_date_'+ticker)
        row = raw.loc[raw.date == pd.Timestamp(date)].iloc[0]
        identity = f'{ticker}_{date}'
        if st.button('Kembalikan nilai aktual'):
            for field in ['high','low','close','volume','foreign_buy','foreign_sell']: st.session_state.pop(f'{identity}_{field}', None)
        st.caption('Nilai awal diambil dari data historis. Masukkan nilai baru untuk menjalankan simulasi.')
        labels = {'high':'Harga tertinggi','low':'Harga terendah','close':'Harga penutupan','volume':'Volume','foreign_buy':'Beli asing','foreign_sell':'Jual asing'}
        with st.form('simulation_'+identity):
            cols = st.columns(3)
            changes = {}
            for i, (field, label) in enumerate(labels.items()):
                changes[field] = cols[i % 3].number_input(label, value=float(row[field]), format='%.2f', key=f'{identity}_{field}')
            submitted = st.form_submit_button('Jalankan simulasi', type='primary')
        if submitted:
            result, warnings = dhb.simulasikan_hari(ticker, date, ubah=changes)
            show_warnings(warnings)
            r = result.iloc[0]
            st.markdown('#### Hasil simulasi')
            st.markdown(f"**{r['status']}**")
            x,y = st.columns(2)
            x.metric('Lebih ekstrem daripada', f"{r['lebih_ekstrem_dari_pct_if']:.1f}% hari historis", help='Persentase berdasarkan skor Isolation Forest.')
            y.metric('Fitur paling menyimpang', FEATURES.get(r['fitur_paling_menyimpang'], r['fitur_paling_menyimpang']), f"{r['simpangan_baku_dari_biasa']:+.2f} simpangan baku")
            st.dataframe(result[['date', *FEATURES, 'skor_if', 'skor_lof']], use_container_width=True, hide_index=True)
            feature_table()
    except Exception as e: model_error(e)


with st.sidebar:
    st.markdown('### ◈  FAM')
    st.caption('FOREIGN ACTIVITY MONITOR')
    st.markdown('---')
    st.markdown('**Pilih saham**')
    ticker = st.selectbox('Saham LQ45', TICKERS, label_visibility='collapsed')
    st.markdown('---')
    st.markdown('**Kesiapan sistem**')
    count = sum(ready(t) for t in TICKERS)
    st.markdown(f'{count} / 5 model tersedia')
    st.progress(count / 5)
    st.caption('File model dan data historis disiapkan oleh tim model.')
    st.markdown('---')
    st.caption('TUGAS BESAR MACHINE LEARNING\n\nKelompok 11 · LQ45')

st.markdown('<div class="eyebrow">Dashboard analisis · LQ45</div>', unsafe_allow_html=True)
st.title('Foreign Activity Monitor')
st.markdown('<p class="subtle">Jelajahi hari dengan pola aktivitas investor asing yang tidak biasa dan pahami faktor di baliknya.</p>', unsafe_allow_html=True)
st.markdown('<div class="hero"><strong>◈ &nbsp; Membaca pola, bukan memprediksi arah.</strong><p>Hari yang ditandai berarti tidak biasa, bukan bukti adanya peristiwa tertentu, dan bukan sinyal beli atau jual.</p></div>', unsafe_allow_html=True)
if not DATA.is_dir():
    st.warning('Model masih dalam pengembangan. Dashboard siap dihubungkan setelah folder `model_tersimpan/` diserahkan; hasil analisis belum tersedia.')
tab1, tab2, tab3 = st.tabs(['◫  Riwayat', '◇  Nilai data baru', 'ⓘ  Tentang'])
with tab1:
    st.markdown(f'### Riwayat {ticker}')
    st.caption('Pola historis dan hari yang ditandai oleh model.')
    historical(ticker)
with tab2:
    st.markdown(f'### Nilai data baru · {ticker}')
    mode = st.radio('Pilih mode', ['Unggah data', 'Simulasi tanggal'], horizontal=True, label_visibility='collapsed')
    if mode == 'Unggah data': upload_mode(ticker)
    else: simulation(ticker)
with tab3:
    st.markdown('### Tentang analisis ini')
    st.markdown('Sistem menggunakan **Isolation Forest (IF)** dan **Local Outlier Factor (LOF)** untuk menandai pola yang tidak biasa berdasarkan lima fitur aktivitas asing, harga, dan volume. Ambang disiapkan dari sekitar 3% skor paling ekstrem pada data historis.')
    st.markdown('#### Memahami status')
    st.markdown('- 🟣 **IF dan LOF:** kedua model menandai hari tersebut.\n- 🟠 **Hanya IF:** hanya Isolation Forest yang menandai.\n- 🟢 **Hanya LOF:** hanya Local Outlier Factor yang menandai.\n- **Normal:** tidak ditandai oleh kedua model.')
    feature_table()
    st.markdown('#### Batasan')
    st.markdown('- Model direncanakan menggunakan data Januari 2022–Februari 2025. Pergeseran perilaku pasar atau aksi korporasi dapat membuat pelatihan ulang diperlukan.\n- Tidak ada label resmi hari anomali, sehingga akurasi klasik tidak dapat dihitung; evaluasi bersifat tidak langsung.\n- Data unggahan harus terdiri dari hari bursa berurutan tanpa hari terlewat. Peringatan celah tanggal tidak menjamin seluruh hari bursa tersedia.\n- Hasil bukan prediksi harga, sinyal transaksi, atau bukti manipulasi pasar.')
    st.caption('Tugas Besar Machine Learning · Kelompok 11')
