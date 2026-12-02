import React, { useState } from 'react';

const BBCA_SNAPSHOT = [
  { date: '2022-11-10', open: 8725, high: 8800, low: 8725, close: 8800, flag_if: false, flag_lof: false, fpr: 0.73, vol_surge: 0.95 },
  { date: '2022-11-11', open: 8900, high: 8925, low: 8825, close: 8850, flag_if: false, flag_lof: false, fpr: 0.55, vol_surge: 0.76 },
  { date: '2022-11-14', open: 8875, high: 8900, low: 8750, close: 8750, flag_if: false, flag_lof: false, fpr: 0.74, vol_surge: 0.78 },
  { date: '2022-11-15', open: 8775, high: 8850, low: 8750, close: 8800, flag_if: false, flag_lof: false, fpr: 0.77, vol_surge: 0.62 },
  { date: '2022-11-16', open: 8625, high: 8675, low: 8550, close: 8600, flag_if: false, flag_lof: false, fpr: 0.65, vol_surge: 1.78 },
  { date: '2022-11-17', open: 8625, high: 8825, low: 8600, close: 8725, flag_if: false, flag_lof: false, fpr: 0.63, vol_surge: 0.91 },
  { date: '2022-11-18', open: 8725, high: 8900, low: 8725, close: 8825, flag_if: false, flag_lof: false, fpr: 0.67, vol_surge: 1.08 },
  { date: '2022-11-21', open: 8875, high: 8900, low: 8725, close: 8725, flag_if: false, flag_lof: false, fpr: 0.81, vol_surge: 0.64 },
  { date: '2022-11-22', open: 8900, high: 8950, low: 8850, close: 8900, flag_if: false, flag_lof: false, fpr: 0.80, vol_surge: 1.13 },
  { date: '2022-11-23', open: 8900, high: 8975, low: 8875, close: 8875, flag_if: false, flag_lof: false, fpr: 0.82, vol_surge: 1.14 },
  { date: '2022-11-24', open: 8975, high: 9000, low: 8950, close: 9000, flag_if: false, flag_lof: false, fpr: 0.68, vol_surge: 0.82 },
  { date: '2022-11-25', open: 9000, high: 9000, low: 8900, close: 8975, flag_if: false, flag_lof: false, fpr: 0.80, vol_surge: 0.82 },
  { date: '2022-11-28', open: 9050, high: 9100, low: 8975, close: 9025, flag_if: false, flag_lof: false, fpr: 0.80, vol_surge: 1.07 },
  { date: '2022-11-29', open: 8975, high: 9075, low: 8925, close: 8975, flag_if: false, flag_lof: false, fpr: 0.71, vol_surge: 1.14 },
  { date: '2022-11-30', open: 8875, high: 9400, low: 8850, close: 9300, flag_if: true, flag_lof: true, fpr: 0.88, vol_surge: 4.41 },
  { date: '2022-12-01', open: 9275, high: 9350, low: 9000, close: 9000, flag_if: false, flag_lof: false, fpr: 0.63, vol_surge: 1.46 },
  { date: '2022-12-02', open: 8900, high: 8975, low: 8900, close: 8900, flag_if: false, flag_lof: false, fpr: 0.68, vol_surge: 1.46 },
  { date: '2022-12-05', open: 8800, high: 8900, low: 8775, close: 8775, flag_if: false, flag_lof: false, fpr: 0.66, vol_surge: 1.42 },
  { date: '2022-12-06', open: 8725, high: 8750, low: 8575, close: 8675, flag_if: false, flag_lof: false, fpr: 0.57, vol_surge: 1.73 },
  { date: '2022-12-07', open: 8500, high: 8575, low: 8450, close: 8450, flag_if: false, flag_lof: false, fpr: 0.59, vol_surge: 1.76 },
  { date: '2022-12-08', open: 8375, high: 8575, low: 8350, close: 8500, flag_if: false, flag_lof: false, fpr: 0.52, vol_surge: 1.31 },
  { date: '2022-12-09', open: 8500, high: 8600, low: 8450, close: 8575, flag_if: false, flag_lof: false, fpr: 0.62, vol_surge: 0.65 },
  { date: '2022-12-12', open: 8525, high: 8700, low: 8475, close: 8700, flag_if: false, flag_lof: false, fpr: 0.62, vol_surge: 0.72 },
];

const LQ45_COVERAGE = [
  { ticker: 'BBCA', name: 'Bank Central Asia Tbk', ifCount: 22, lofCount: 22, both: 15 },
  { ticker: 'BBRI', name: 'Bank Rakyat Indonesia Tbk', ifCount: 22, lofCount: 22, both: 16 },
  { ticker: 'BMRI', name: 'Bank Mandiri Tbk', ifCount: 22, lofCount: 22, both: 13 },
  { ticker: 'TLKM', name: 'Telkom Indonesia Tbk', ifCount: 22, lofCount: 22, both: 16 },
  { ticker: 'ASII', name: 'Astra International Tbk', ifCount: 22, lofCount: 22, both: 17 },
];

const fmtId = (v) => v.toLocaleString('id-ID');

function HeroCandlestickPreview({ onOpenTicker }) {
  const spikeIndex = 14; // 2022-11-30
  const [activeIdx, setActiveIdx] = useState(spikeIndex);
  const current = BBCA_SNAPSHOT[activeIdx];

  const W = 520;
  const H = 228;
  const pad = { top: 24, right: 16, bottom: 26, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minP = 8300;
  const maxP = 9480;
  const yOf = (p) => pad.top + ((maxP - p) / (maxP - minP)) * plotH;
  const step = plotW / BBCA_SNAPSHOT.length;
  const candleW = Math.max(6, step * 0.48);
  const ticks = [8400, 8750, 9100, 9450];

  const isSpike = current.flag_if && current.flag_lof;

  return (
    <div className="lp-preview">
      <div className="lp-preview-top">
        <div>
          <span className="lp-eyebrow-sm">CONTOH DATA HISTORIS · BBCA</span>
          <strong>Periode 10 Nov – 12 Des 2022</strong>
        </div>
        <span className={isSpike ? 'status-badge both' : 'status-badge normal'}>
          {isSpike ? 'Foreign Activity Spike (IF dan LOF)' : 'Normal'}
        </span>
      </div>

      <div className="lp-svg-wrap" onMouseLeave={() => setActiveIdx(spikeIndex)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pratinjau candlestick BBCA dengan penanda anomali 30 November 2022">
          {ticks.map((t) => {
            const y = yOf(t);
            return (
              <g key={t}>
                <line x1={pad.left} x2={W - pad.right} y1={y} y2={y} stroke="#eef2ec" strokeWidth="1" />
                <text x={pad.left - 8} y={y + 3.5} textAnchor="end" fontSize="10" fill="#8b978d">
                  {fmtId(t)}
                </text>
              </g>
            );
          })}

          {BBCA_SNAPSHOT.map((d, i) => {
            const cx = pad.left + step * i + step / 2;
            const yHigh = yOf(d.high);
            const yLow = yOf(d.low);
            const yOpen = yOf(d.open);
            const yClose = yOf(d.close);
            const top = Math.min(yOpen, yClose);
            const bodyH = Math.max(2, Math.abs(yClose - yOpen));
            const up = d.close >= d.open;
            const color = up ? '#159c82' : '#dc6572';
            const selected = i === activeIdx;
            const anomaly = d.flag_if && d.flag_lof;

            return (
              <g
                key={d.date}
                className="lp-candle-col"
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => setActiveIdx(i)}
              >
                {selected && (
                  <rect
                    x={cx - step / 2}
                    y={pad.top}
                    width={step}
                    height={plotH}
                    fill="#eaf8d1"
                    opacity="0.55"
                    rx="4"
                  />
                )}
                <line x1={cx} x2={cx} y1={yHigh} y2={yLow} stroke={color} strokeWidth={selected ? 1.8 : 1.3} />
                <rect
                  x={cx - candleW / 2}
                  y={top}
                  width={candleW}
                  height={bodyH}
                  fill={color}
                  rx="1.5"
                />
                {anomaly && (
                  <>
                    <circle cx={cx} cy={yHigh - 10} r="7.5" fill="#8b5cf6" opacity="0.18" />
                    <circle cx={cx} cy={yHigh - 10} r="4.2" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                  </>
                )}
                <rect
                  x={cx - step / 2}
                  y={pad.top}
                  width={step}
                  height={plotH}
                  fill="transparent"
                />
              </g>
            );
          })}

          {[0, 7, 14, 22].map((idx) => {
            const cx = pad.left + step * idx + step / 2;
            const label = BBCA_SNAPSHOT[idx].date.slice(5);
            return (
              <text
                key={idx}
                x={cx}
                y={H - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight={idx === spikeIndex ? '700' : '500'}
                fill={idx === spikeIndex ? '#6b21a8' : '#8b978d'}
              >
                {label}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="lp-readout">
        <div>
          <span>TANGGAL</span>
          <b>{current.date}</b>
        </div>
        <div>
          <span>OPEN / CLOSE</span>
          <b>
            {fmtId(current.open)} / {fmtId(current.close)}
          </b>
        </div>
        <div>
          <span>FPR</span>
          <b>{current.fpr.toFixed(2).replace('.', ',')}</b>
        </div>
        <div>
          <span>VOL SURGE</span>
          <b className={current.vol_surge >= 3 ? 'lp-val-spike' : undefined}>
            {current.vol_surge.toFixed(2).replace('.', ',')}×
          </b>
        </div>
      </div>

      <div className="lp-preview-foot">
        <span className="lp-legend-inline">
          <i style={{ background: '#8b5cf6' }} /> IF &amp; LOF
          <i style={{ background: '#f59e0b' }} /> Hanya IF
          <i style={{ background: '#10b981' }} /> Hanya LOF
        </span>
        <button type="button" className="lp-text-link" onClick={() => onOpenTicker('BBCA')}>
          Buka Riwayat BBCA →
        </button>
      </div>
    </div>
  );
}

export default function LandingPage({ status, modelCount, onOpenDashboard }) {
  return (
    <div className="lp-page">
      <header className="lp-topbar">
        <div className="lp-container lp-topbar-inner">
          <div className="lp-brand">
            <img className="brand-logo" src="/logo-pilihan.png" alt="Logo Foreign Activity Monitor" />
            <div>
              <strong>FAM</strong>
              <small>FOREIGN ACTIVITY MONITOR</small>
            </div>
          </div>

          <nav className="lp-navlinks" aria-label="Navigasi beranda">
            <a href="#ruang-kerja">Ruang Kerja</a>
            <a href="#metode">Metode</a>
            <a href="#saham">Cakupan Saham</a>
          </nav>

          <div className="lp-top-actions">
            <span className="lp-status-pill" title="Status koneksi ke backend Flask">
              <i className={status ? 'dot' : 'dot off'} />
              {status ? `API siap · ${modelCount}/5 model` : 'Backend offline'}
            </span>
            <button type="button" className="lp-cta-primary" onClick={() => onOpenDashboard({})}>
              Buka Dashboard →
            </button>
          </div>
        </div>
      </header>

      <main className="lp-main">
        <section className="lp-hero">
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-pill-tag">LQ45 · UNSUPERVISED ANOMALY DETECTION</span>
              <h1>Deteksi lonjakan aktivitas investor asing tanpa menebak arah harga.</h1>
              <p className="lp-lead">
                Foreign Activity Monitor memindai pola beli-jual asing pada lima saham LQ45 menggunakan{' '}
                <b>Isolation Forest</b> dan <b>Local Outlier Factor</b> — dari riwayat tiga tahun, penilaian CSV
                massal, hingga simulasi <i>what-if</i>.
              </p>

              <div className="lp-hero-cta">
                <button
                  type="button"
                  className="lp-cta-primary lp-cta-lg"
                  onClick={() => onOpenDashboard({ tab: 'Riwayat' })}
                >
                  Buka Dashboard →
                </button>
                <button
                  type="button"
                  className="lp-cta-secondary lp-cta-lg"
                  onClick={() => onOpenDashboard({ tab: 'Nilai data baru', mode: 'Unggah data' })}
                >
                  Unggah Data CSV
                </button>
              </div>

              <p className="lp-disclaimer">
                Hari yang ditandai menunjukkan pola yang tidak biasa secara statistik, bukan bukti peristiwa tertentu
                dan bukan sinyal beli atau jual.
              </p>
            </div>

            <HeroCandlestickPreview
              onOpenTicker={(ticker) => onOpenDashboard({ ticker, tab: 'Riwayat' })}
            />
          </div>
        </section>

        <section className="lp-facts-band" aria-label="Ringkasan cakupan dataset">
          <div className="lp-container lp-facts">
            <div>
              <strong>5</strong>
              <span>Saham LQ45</span>
              <small>BBCA, BBRI, BMRI, TLKM, ASII</small>
            </div>
            <div>
              <strong>3.685</strong>
              <span>Hari bursa dinilai</span>
              <small>756 hari per emiten (2022–2025)</small>
            </div>
            <div>
              <strong>2</strong>
              <span>Model paralel</span>
              <small>Isolation Forest &amp; LOF (ambang 3%)</small>
            </div>
            <div>
              <strong>5</strong>
              <span>Fitur aktivitas asing</span>
              <small>NFR, FPR, Z-NFF₂₀, Spread, Vol Surge</small>
            </div>
          </div>
        </section>

        <section id="ruang-kerja" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow-sm">RUANG KERJA</span>
              <h2>Empat mode analisis dalam satu dashboard.</h2>
              <p>Semua perhitungan langsung dijalankan oleh modul model resmi tanpa mengubah kontrak fitur.</p>
            </div>

            <div className="lp-bento">
              <div className="lp-bento-stack">
                <article className="lp-bento-card lp-bento-lead">
                  <div className="lp-card-meta">
                    <span className="lp-step-num">01</span>
                    <span className="pill">DATA HISTORIS</span>
                  </div>
                  <h3>Riwayat &amp; Candlestick Historis</h3>
                  <p>
                    Telusuri pergerakan harga OHLC sepanjang Januari 2022 – Februari 2025 dengan penanda warna, label
                    pola, batang simpangan fitur, distribusi skor historis, serta daftar hari serupa di masa lalu.
                  </p>
                  <div className="lp-bento-tags">
                    <span className="status-badge both">IF dan LOF</span>
                    <span className="status-badge only-if">Hanya IF</span>
                    <span className="status-badge only-lof">Hanya LOF</span>
                  </div>
                  <button
                    type="button"
                    className="lp-card-action"
                    onClick={() => onOpenDashboard({ tab: 'Riwayat' })}
                  >
                    Jelajahi Riwayat →
                  </button>
                </article>

                <article className="lp-bento-card">
                  <div className="lp-card-meta">
                    <span className="lp-step-num">02</span>
                    <span className="pill">LINTAS 5 SAHAM</span>
                  </div>
                  <h3>Peta Peristiwa Pasar</h3>
                  <p>
                    Kalender heatmap lintas lima saham LQ45 untuk melihat hari ketika beberapa emiten ditandai
                    bersamaan, lengkap dengan penanda tanggal Rebalancing MSCI dan hari pertama setelah libur panjang.
                  </p>
                  <button
                    type="button"
                    className="lp-card-action"
                    onClick={() => onOpenDashboard({ tab: 'Peristiwa Pasar' })}
                  >
                    Buka Peristiwa Pasar →
                  </button>
                </article>
              </div>

              <div className="lp-bento-stack">
                <article className="lp-bento-card">
                  <div className="lp-card-meta">
                    <span className="lp-step-num">03</span>
                    <span className="pill">MODE A · BULK CSV</span>
                  </div>
                  <h3>Unggah &amp; Nilai Data Baru</h3>
                  <p>
                    Unggah berkas CSV minimal 20 hari bursa berurutan. Sistem memvalidasi format otomatis, menampilkan
                    candlestick + grafik Skor IF &amp; LOF di atas tabel, penjelasan fitur per hari, dan menyimpan hasil
                    selama sesi berlangsung.
                  </p>
                  <button
                    type="button"
                    className="lp-card-action"
                    onClick={() => onOpenDashboard({ tab: 'Nilai data baru', mode: 'Unggah data' })}
                  >
                    Buka Unggah Data →
                  </button>
                </article>

                <article className="lp-bento-card">
                  <div className="lp-card-meta">
                    <span className="lp-step-num">04</span>
                    <span className="pill">MODE C · WHAT-IF</span>
                  </div>
                  <h3>Simulasi Slider Interaktif</h3>
                  <p>
                    Geser slider harga, volume, beli asing, atau jual asing pada tanggal historis untuk melihat
                    perubahan jarak ke ambang IF/LOF, posisi skor pada histogram historis, dan hari serupa secara
                    langsung.
                  </p>
                  <button
                    type="button"
                    className="lp-card-action"
                    onClick={() => onOpenDashboard({ tab: 'Nilai data baru', mode: 'Simulasi tanggal' })}
                  >
                    Coba Simulasi →
                  </button>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section id="metode" className="lp-section lp-section-alt">
          <div className="lp-container lp-split">
            <div>
              <span className="lp-eyebrow-sm">METODOLOGI</span>
              <h2>Bagaimana hari tidak biasa dikenali?</h2>
              <p className="lp-split-lead">
                Karena tidak ada label resmi hari anomali di pasar saham, sistem menilai setiap hari bursa dari
                penyimpangan intensitas transaksi asing terhadap kebiasaan 20 hari terakhir.
              </p>

              <ol className="lp-pipeline">
                <li>
                  <span className="lp-pipe-num">01</span>
                  <div>
                    <strong>Bentuk 5 fitur jendela 20 hari</strong>
                    <p>
                      Menghitung <code>nfr</code>, <code>fpr</code>, <code>z_nff20</code>, <code>norm_spread</code>,
                      dan <code>vol_surge</code> hanya menggunakan hari berjalan dan 19 hari bursa sebelumnya.
                    </p>
                  </div>
                </li>
                <li>
                  <span className="lp-pipe-num">02</span>
                  <div>
                    <strong>Penilaian paralel Isolation Forest &amp; LOF</strong>
                    <p>
                      Dua pendekatan berbeda bekerja bersamaan untuk menangkap outlier global maupun kepadatan lokal,
                      dengan ambang 3% skor paling ekstrem untuk masing-masing emiten.
                    </p>
                  </div>
                </li>
                <li>
                  <span className="lp-pipe-num">03</span>
                  <div>
                    <strong>Prioritas peninjauan via kesepakatan model</strong>
                    <p>
                      Hari yang ditandai oleh kedua model sekaligus menjadi prioritas awal peninjauan, dilengkapi
                      identitas fitur yang paling menyimpang dari kebiasaan saham tersebut.
                    </p>
                  </div>
                </li>
              </ol>
            </div>

            <div id="saham" className="lp-coverage-card">
              <div className="lp-coverage-head">
                <div>
                  <span className="lp-eyebrow-sm">CAKUPAN EMITEN</span>
                  <h3>Lima saham LQ45</h3>
                </div>
                <span className="pill">2022–2025</span>
              </div>
              <p className="lp-coverage-sub">
                Klik emiten mana saja untuk langsung membuka grafik candlestick dan tabel hari tidak biasa di dashboard.
              </p>

              <div className="lp-stock-list">
                <div className="lp-stock-row lp-stock-head">
                  <span>Emiten</span>
                  <span>IF</span>
                  <span>LOF</span>
                  <span>Irisan</span>
                  <span />
                </div>
                {LQ45_COVERAGE.map((s) => (
                  <button
                    key={s.ticker}
                    type="button"
                    className="lp-stock-row"
                    onClick={() => onOpenDashboard({ ticker: s.ticker, tab: 'Riwayat' })}
                  >
                    <span className="lp-stock-name">
                      <b>{s.ticker}</b>
                      <small>{s.name}</small>
                    </span>
                    <span className="lp-num">{s.ifCount}</span>
                    <span className="lp-num">{s.lofCount}</span>
                    <span className="lp-num lp-num-both">{s.both}</span>
                    <span className="lp-row-go">Pantau →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-closing">
              <div>
                <span className="lp-closing-kicker">PRINSIP PENGGUNAAN</span>
                <h2>Membaca pola, bukan memprediksi arah.</h2>
                <p>
                  Gunakan Foreign Activity Monitor untuk menandai hari bursa yang patut ditelusuri lebih lanjut. Seluruh
                  hasil model bersumber dari modul inferensi <code>deteksi_hari_baru.py</code> dan bukan merupakan
                  rekomendasi transaksi.
                </p>
              </div>
              <button
                type="button"
                className="lp-closing-btn"
                onClick={() => onOpenDashboard({ tab: 'Riwayat' })}
              >
                Masuk ke Dashboard →
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <span>FOREIGN ACTIVITY MONITOR · TUGAS BESAR MACHINE LEARNING · KELOMPOK 11</span>
          <span>DATA UNTUK PEMAHAMAN, BUKAN REKOMENDASI INVESTASI.</span>
        </div>
      </footer>
    </div>
  );
}
