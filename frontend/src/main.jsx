import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Scatter,
} from 'recharts';
import './inter.css';
import './style.css';

const API = 'http://127.0.0.1:5000/api';
const tickers = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII'];

const features = {
  nfr: 'NFR',
  fpr: 'FPR',
  z_nff20: 'Z-Score NFF₂₀',
  norm_spread: 'Normalized Spread',
  vol_surge: 'Volume Surge',
};

const columnLabels = {
  date: 'Tanggal',
  status: 'Status',
  ...features,
  skor_if: 'Skor IF',
  skor_lof: 'Skor LOF',
  lebih_ekstrem_dari_pct_if: 'Lebih Ekstrem (%)',
  fitur_paling_menyimpang: 'Fitur Paling Menyimpang',
  simpangan_baku_dari_biasa: 'Simpangan (SD)',
};

const explanations = {
  nfr: 'Net Foreign Ratio: selisih beli dan jual asing dibandingkan total transaksi asing.',
  fpr: 'Foreign Participation Ratio: total transaksi asing dibandingkan dua kali volume saham.',
  z_nff20: 'Z-Score NFF₂₀: penyimpangan arus bersih asing dari rata-rata 20 hari bursa.',
  norm_spread: 'Normalized Spread: selisih harga tertinggi dan terendah dibandingkan harga penutupan.',
  vol_surge: 'Volume Surge: volume hari tersebut dibandingkan rata-rata volume 20 hari bursa.',
  skor_if: 'Skor Isolation Forest; semakin negatif, semakin tidak biasa.',
  skor_lof: 'Skor Local Outlier Factor; semakin negatif, semakin tidak biasa.',
};

async function request(path, opts) {
  let response;
  try {
    response = await fetch(API + path, opts);
  } catch {
    throw Error('Tidak dapat terhubung ke backend. Pastikan server Flask berjalan di http://127.0.0.1:5000.');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw Error('Respons server tidak dapat dibaca sebagai JSON.');
  }
  if (!response.ok || !data.success) {
    throw Error(data.error || 'Permintaan gagal.');
  }
  return data;
}

function Notice({ kind = 'info', children }) {
  return <div className={'notice ' + kind} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

function StatusBadge({ value }) {
  if (!value) return '—';
  let cls = 'status-badge normal';
  if (value.includes('IF dan LOF')) cls = 'status-badge both';
  else if (value.includes('hanya IF')) cls = 'status-badge only-if';
  else if (value.includes('hanya LOF')) cls = 'status-badge only-lof';
  return <span className={cls}>{value}</span>;
}

function formatCell(col, value) {
  if (value === null || value === undefined) return '—';
  if (col === 'status') return <StatusBadge value={String(value)} />;
  if (col === 'fitur_paling_menyimpang') return features[value] || String(value);
  if (col === 'lebih_ekstrem_dari_pct_if' && typeof value === 'number') {
    return `${value.toFixed(1)}%`;
  }
  if (typeof value === 'number') {
    return Number(value.toFixed(4)).toLocaleString('id-ID');
  }
  return String(value);
}

function Table({ rows, columns, sortable = true, emptyText = 'Belum ada data untuk ditampilkan.' }) {
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');

  const sortedRows = useMemo(() => {
    if (!rows?.length || !sortCol) return rows || [];
    return [...rows].sort((a, b) => {
      const va = a[sortCol];
      const vb = b[sortCol];
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      let cmp = 0;
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb;
      } else {
        cmp = String(va).localeCompare(String(vb), 'id');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, sortCol, sortDir]);

  if (!rows?.length) {
    return <div className="empty">{emptyText}</div>;
  }

  function toggleSort(col) {
    if (!sortable) return;
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => {
              const isSorted = sortCol === c;
              const label = columnLabels[c] || c.replaceAll('_', ' ');
              return (
                <th
                  key={c}
                  className={sortable ? 'sortable' : undefined}
                  onClick={() => toggleSort(c)}
                  aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {label}
                  {sortable && isSorted ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r, i) => (
            <tr key={r.date ? `${r.date}-${i}` : i}>
              {columns.map((c) => (
                <td key={c}>{formatCell(c, r[c])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function download(rows, name) {
  if (!rows?.length) return;
  const cols = Object.keys(rows[0]);
  const csv = [cols, ...rows.map((r) => cols.map((k) => r[k] ?? ''))]
    .map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function Guide() {
  return (
    <details>
      <summary>Panduan istilah dan fitur</summary>
      <div className="guide">
        {Object.entries(explanations).map(([k, v]) => (
          <p key={k}>
            <b>{features[k] || columnLabels[k] || k.replace('_', ' ').toUpperCase()}</b> — {v}
          </p>
        ))}
      </div>
    </details>
  );
}

function Candle(props) {
  const { x, y, width, height, payload } = props;
  if (!Number.isFinite(height) || !payload.high || !payload.low) return null;
  const span = payload.high - payload.low || 1;
  const cy = (v) => y + ((payload.high - v) / span) * height;
  const top = Math.min(cy(payload.open_price), cy(payload.close));
  const bottom = Math.max(cy(payload.open_price), cy(payload.close));
  const color = payload.close >= payload.open_price ? '#159c82' : '#dc6572';
  return (
    <g>
      <line x1={x + width / 2} x2={x + width / 2} y1={y} y2={y + height} stroke={color} />
      <rect x={x} y={top} width={Math.max(width, 2)} height={Math.max(bottom - top, 1)} fill={color} />
    </g>
  );
}

function CandleTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const fmt = (v) => (typeof v === 'number' ? v.toLocaleString('id-ID') : '—');
  return (
    <div className="chart-tooltip">
      <div className="tt-date">{d.date}</div>
      <div>Open: <b>{fmt(d.open_price)}</b> · Close: <b>{fmt(d.close)}</b></div>
      <div>High: <b>{fmt(d.high)}</b> · Low: <b>{fmt(d.low)}</b></div>
      {d.statusLabel && <div className="tt-status">Status: <b>{d.statusLabel}</b></div>}
    </div>
  );
}

function ScoreTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="chart-tooltip">
      <div className="tt-date">{d.date}</div>
      <div>Skor IF: <b>{typeof d.skor_if === 'number' ? d.skor_if.toFixed(4) : '—'}</b></div>
      <div>Status: <b>{d.status}</b></div>
    </div>
  );
}

function History({ ticker }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [markerFilter, setMarkerFilter] = useState('all');

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    request('/riwayat/' + ticker)
      .then((d) => {
        if (!alive) return;
        setData(d);
        setStart(d.history[0]?.date || '');
        setEnd(d.history.at(-1)?.date || '');
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [ticker]);

  const minDate = data?.history[0]?.date || '';
  const maxDate = data?.history.at(-1)?.date || '';

  const filtered = useMemo(
    () => data?.results.filter((r) => (!start || r.date >= start) && (!end || r.date <= end)) || [],
    [data, start, end],
  );

  const filterCounts = useMemo(() => {
    const both = filtered.filter((r) => r.flag_if && r.flag_lof).length;
    const onlyIF = filtered.filter((r) => r.flag_if && !r.flag_lof).length;
    const onlyLOF = filtered.filter((r) => !r.flag_if && r.flag_lof).length;
    return {
      all: both + onlyIF + onlyLOF,
      both,
      only_if: onlyIF,
      only_lof: onlyLOF,
    };
  }, [filtered]);

  const filterOptions = [
    { key: 'all', label: 'Semua ditandai', dot: null, count: filterCounts.all },
    { key: 'both', label: 'IF dan LOF', dot: '#8b5cf6', count: filterCounts.both },
    { key: 'only_if', label: 'Hanya IF', dot: '#f59e0b', count: filterCounts.only_if },
    { key: 'only_lof', label: 'Hanya LOF', dot: '#10b981', count: filterCounts.only_lof },
  ];

  const marked = useMemo(() => {
    if (markerFilter === 'both') return filtered.filter((r) => r.flag_if && r.flag_lof);
    if (markerFilter === 'only_if') return filtered.filter((r) => r.flag_if && !r.flag_lof);
    if (markerFilter === 'only_lof') return filtered.filter((r) => !r.flag_if && r.flag_lof);
    return filtered.filter((r) => r.flag_if || r.flag_lof);
  }, [filtered, markerFilter]);

  const chart = useMemo(() => {
    if (!data) return [];
    const map = new Map(filtered.map((r) => [r.date, r]));
    const showBoth = markerFilter === 'all' || markerFilter === 'both';
    const showOnlyIF = markerFilter === 'all' || markerFilter === 'only_if';
    const showOnlyLOF = markerFilter === 'all' || markerFilter === 'only_lof';
    return data.history
      .filter((r) => (!start || r.date >= start) && (!end || r.date <= end))
      .map((r) => {
        const m = map.get(r.date);
        return {
          ...r,
          range: [r.low, r.high],
          statusLabel: m?.status || 'Konteks 19 hari awal',
          both: showBoth && m?.flag_if && m?.flag_lof ? r.high : null,
          onlyIF: showOnlyIF && m?.flag_if && !m?.flag_lof ? r.high : null,
          onlyLOF: showOnlyLOF && !m?.flag_if && m?.flag_lof ? r.high : null,
        };
      });
  }, [data, filtered, start, end, markerFilter]);

  const activeFilterLabel = filterOptions.find((o) => o.key === markerFilter)?.label || 'Semua ditandai';

  return (
    <>
      <div className="sectionhead">
        <div>
          <h2>Riwayat {ticker}</h2>
          <p>Pola historis dan hari yang ditandai model.</p>
        </div>
        <span className="pill">DATA HISTORIS</span>
      </div>

      {error ? (
        <Notice kind="error">
          {error} Pastikan data historis dan hasil model tersedia di folder <code>model_tersimpan</code>.
        </Notice>
      ) : !data ? (
        <div className="empty">Memuat data historis...</div>
      ) : (
        <>
          <div className="filters">
            <label>
              Dari
              <input
                type="date"
                min={minDate}
                max={maxDate}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              Sampai
              <input
                type="date"
                min={minDate}
                max={maxDate}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>

          {start && end && start > end && (
            <Notice kind="error">Tanggal awal harus sebelum atau sama dengan tanggal akhir.</Notice>
          )}

          <div className="metrics">
            <div>
              <small>DITANDAI IF</small>
              <strong>{filtered.filter((r) => r.flag_if).length}</strong>
              <span>hari tidak biasa</span>
            </div>
            <div>
              <small>DITANDAI LOF</small>
              <strong>{filtered.filter((r) => r.flag_lof).length}</strong>
              <span>hari tidak biasa</span>
            </div>
            <div>
              <small>KEDUA MODEL</small>
              <strong>{filterCounts.both}</strong>
              <span>hari disepakati</span>
            </div>
          </div>

          <div className="card">
            <div className="chart-head">
              <div>
                <h3>Pergerakan harga</h3>
                <p>Candlestick harian. Pilih kategori penanda untuk memfilter titik pada grafik dan tabel.</p>
              </div>
              <div className="marker-filters" role="group" aria-label="Filter penanda model">
                {filterOptions.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={'marker-chip' + (markerFilter === opt.key ? ' active' : '')}
                    onClick={() => setMarkerFilter(opt.key)}
                  >
                    {opt.dot && <i className="chip-dot" style={{ background: opt.dot }} aria-hidden="true" />}
                    <span>{opt.label}</span>
                    <b>{opt.count}</b>
                  </button>
                ))}
              </div>
            </div>
            {chart.length === 0 ? (
              <div className="empty" style={{ marginTop: 18 }}>
                Tidak ada data pada rentang tanggal yang dipilih.
              </div>
            ) : (
              <div className="chart">
                <ResponsiveContainer>
                  <ComposedChart data={chart}>
                    <CartesianGrid stroke="#edf0f6" />
                    <XAxis dataKey="date" minTickGap={55} />
                    <YAxis domain={['auto', 'auto']} />
                    <Tooltip content={<CandleTooltip />} />
                    <Bar dataKey="range" name="Harga harian" shape={<Candle />} />
                    {(markerFilter === 'all' || markerFilter === 'both') && (
                      <Scatter dataKey="both" name="IF dan LOF" fill="#8b5cf6" />
                    )}
                    {(markerFilter === 'all' || markerFilter === 'only_if') && (
                      <Scatter dataKey="onlyIF" name="Hanya IF" fill="#f59e0b" />
                    )}
                    {(markerFilter === 'all' || markerFilter === 'only_lof') && (
                      <Scatter dataKey="onlyLOF" name="Hanya LOF" fill="#10b981" />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="sectionhead">
            <div>
              <h3>
                Hari yang ditandai <em>· {activeFilterLabel} ({marked.length})</em>
              </h3>
              <p>
                Hari yang ditandai kedua model membantu menentukan prioritas peninjauan, bukan membuktikan suatu
                peristiwa.
              </p>
            </div>
            <button
              className="secondary"
              disabled={!marked.length}
              onClick={() =>
                download(
                  marked,
                  markerFilter === 'all' ? `riwayat_${ticker}.csv` : `riwayat_${ticker}_${markerFilter}.csv`,
                )
              }
            >
              Unduh CSV
            </button>
          </div>

          <Table
            rows={marked}
            columns={['date', 'status', ...Object.keys(features), 'skor_if', 'skor_lof']}
            emptyText="Tidak ada hari yang cocok dengan filter penanda pada rentang tanggal ini."
          />
          <Guide />
        </>
      )}
    </>
  );
}

function Upload({ ticker }) {
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setResult(null);
    setErr('');
  }, [ticker]);

  async function submit(e) {
    e.preventDefault();
    if (!file) {
      setErr('Pilih file CSV terlebih dahulu.');
      return;
    }
    setErr('');
    setResult(null);
    setLoading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      setResult(await request('/nilai/' + ticker, { method: 'POST', body: form }));
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="card upload">
        <div className="icon" aria-hidden="true">⇧</div>
        <h3>Unggah data harian</h3>
        <p>Minimal 20 hari bursa berurutan tanpa tanggal ganda. Hari mulai baris ke-20 akan dinilai.</p>
        <a href={API + '/contoh'}>↓ Unduh contoh CSV BBCA</a>
        <form onSubmit={submit}>
          <input
            aria-label="Pilih file CSV"
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setFile(e.target.files[0] || null);
              setResult(null);
              setErr('');
            }}
          />
          <button disabled={loading}>{loading ? 'Memproses...' : 'Periksa dan nilai data'}</button>
        </form>
        <p className="hint">
          Kolom wajib: <code>date, high, low, close, volume, foreign_buy, foreign_sell</code> (opsional:{' '}
          <code>open_price</code>)
        </p>
      </div>

      {err && <Notice kind="error">{err}</Notice>}

      {result && (
        <>
          <Notice kind="success">
            Data lolos pemeriksaan: {result.rows} baris ({result.start} s.d. {result.end}). Pastikan tidak ada hari
            bursa yang terlewat.
          </Notice>
          {result.warnings.map((w, i) => (
            <Notice key={i}>{w}</Notice>
          ))}
          {!result.model_available ? (
            <Notice>
              Model {ticker} belum tersedia. Hasil penilaian akan muncul setelah file model tersedia.
            </Notice>
          ) : (
            <>
              <div className="sectionhead">
                <div>
                  <h3>Hasil penilaian ({result.results.length} hari)</h3>
                  <p>Penilaian dimulai dari hari ke-20 karena jendela perhitungan fitur membutuhkan 19 hari sebelumnya.</p>
                </div>
                <button
                  className="secondary"
                  disabled={!result.results?.length}
                  onClick={() => download(result.results, `hasil_${ticker}.csv`)}
                >
                  Unduh CSV
                </button>
              </div>

              <Table
                rows={result.results}
                columns={[
                  'date',
                  'status',
                  ...Object.keys(features),
                  'skor_if',
                  'skor_lof',
                  'lebih_ekstrem_dari_pct_if',
                  'fitur_paling_menyimpang',
                ]}
              />

              {result.threshold !== null && result.threshold !== undefined && (
                <div className="card">
                  <h3>Skor Isolation Forest</h3>
                  <p>Semakin negatif skor, semakin tidak biasa. Garis putus-putus menunjukkan ambang IF saham {ticker}.</p>
                  <div className="chart">
                    <ResponsiveContainer>
                      <LineChart data={result.results}>
                        <CartesianGrid stroke="#edf0f6" />
                        <XAxis dataKey="date" />
                        <YAxis domain={['auto', 'auto']} />
                        <Tooltip content={<ScoreTooltip />} />
                        <ReferenceLine
                          y={result.threshold}
                          stroke="#eaa038"
                          strokeDasharray="5 5"
                          label="Ambang IF"
                        />
                        <Line dataKey="skor_if" stroke="#526ae6" dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              <Guide />
            </>
          )}
        </>
      )}
    </>
  );
}

function Simulation({ ticker }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [date, setDate] = useState('');
  const [values, setValues] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const fields = {
    high: 'Harga tertinggi (high)',
    low: 'Harga terendah (low)',
    close: 'Harga penutupan (close)',
    volume: 'Volume (lembar)',
    foreign_buy: 'Beli asing (foreign_buy)',
    foreign_sell: 'Jual asing (foreign_sell)',
  };

  useEffect(() => {
    let live = true;
    setData(null);
    setErr('');
    setResult(null);
    request('/riwayat/' + ticker)
      .then((d) => {
        if (!live) return;
        setData(d);
        setDate(d.history.at(-1)?.date || '');
      })
      .catch((e) => live && setErr(e.message));
    return () => {
      live = false;
    };
  }, [ticker]);

  const actual = data?.history.find((r) => r.date === date);

  useEffect(() => {
    if (actual) {
      setValues(Object.fromEntries(Object.keys(fields).map((k) => [k, actual[k]])));
      setResult(null);
    }
  }, [date, data]);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      setResult(
        await request('/simulasi/' + ticker, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, values }),
        }),
      );
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Notice>
        Untuk tanggal historis, model sudah pernah melihat hari ini saat dilatih; gunakan mode ini untuk memahami
        cara kerja model, bukan sebagai uji akurasi.
      </Notice>
      {err && <Notice kind="error">{err}</Notice>}
      {!data && !err ? (
        <div className="empty">Memuat daftar tanggal historis...</div>
      ) : (
        data && (
          <form className="card" onSubmit={submit}>
            <label>
              Tanggal historis (mulai hari ke-20)
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                {data.history.slice(19).map((r) => (
                  <option key={r.date} value={r.date}>
                    {r.date}
                  </option>
                ))}
              </select>
            </label>
            <div className="formgrid">
              {Object.entries(fields).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    type="number"
                    step="any"
                    required
                    value={values[k] ?? ''}
                    onChange={(e) => setValues({ ...values, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="actions">
              <button disabled={loading}>{loading ? 'Memproses...' : 'Jalankan simulasi'}</button>
              <button
                type="button"
                className="secondary"
                disabled={!actual}
                onClick={() => {
                  if (!actual) return;
                  setValues(Object.fromEntries(Object.keys(fields).map((k) => [k, actual[k]])));
                  setResult(null);
                  setErr('');
                }}
              >
                Kembalikan nilai aktual
              </button>
            </div>
          </form>
        )
      )}

      {result && (
        <>
          <h3>Hasil simulasi</h3>
          {result.warnings.map((w, i) => (
            <Notice key={i}>{w}</Notice>
          ))}
          <Notice kind="success">
            Status: <StatusBadge value={result.results[0].status} />
          </Notice>
          <p>
            Lebih ekstrem daripada <b>{result.results[0].lebih_ekstrem_dari_pct_if.toFixed(1)}%</b> hari historis.
            Fitur paling menyimpang: <b>{features[result.results[0].fitur_paling_menyimpang]}</b> (
            {result.results[0].simpangan_baku_dari_biasa.toFixed(2)} simpangan baku dari kebiasaan).
          </p>
          <Table
            rows={result.results}
            columns={['date', 'status', ...Object.keys(features), 'skor_if', 'skor_lof']}
            sortable={false}
          />
          <Guide />
        </>
      )}
    </>
  );
}

function About() {
  return (
    <>
      <div className="sectionhead">
        <div>
          <h2>Tentang analisis</h2>
          <p>Bagaimana cara membaca hasil dashboard ini?</p>
        </div>
      </div>
      <div className="card prose">
        <h3>Dua model, satu tujuan</h3>
        <p>
          Isolation Forest (IF) dan Local Outlier Factor (LOF) menandai pola aktivitas investor asing yang tidak biasa
          berdasarkan lima fitur aktivitas asing, harga, dan volume. Ambang setiap model ditetapkan dari 3% skor paling
          ekstrem pada data historis masing-masing saham.
        </p>
        <h3>Memahami status</h3>
        <p>
          🟣 <b>Foreign Activity Spike (IF dan LOF):</b> kedua model menandai hari tersebut; kesepakatan antar-model
          membantu prioritas peninjauan, namun bukan bukti pasti adanya peristiwa tertentu.
        </p>
        <p>
          🟠 <b>Foreign Activity Spike (hanya IF):</b> hanya Isolation Forest yang menandai.
        </p>
        <p>
          🟢 <b>Foreign Activity Spike (hanya LOF):</b> hanya Local Outlier Factor yang menandai.
        </p>
        <p>
          <b>Normal:</b> tidak ditandai oleh kedua model.
        </p>
        <Guide />
        <h3>Batasan</h3>
        <ul>
          <li>
            Model dilatih pada data Januari 2022–Februari 2025 (data historis 2022-01-03 s.d. 2025-02-21); perubahan
            perilaku pasar atau aksi korporasi (seperti stock split) dapat memerlukan pelatihan ulang.
          </li>
          <li>
            Tidak ada label resmi hari anomali, sehingga akurasi klasik tidak dapat dihitung; evaluasi bersifat tidak
            langsung.
          </li>
          <li>
            Data unggahan harus berisi hari bursa berurutan tanpa hari yang terlewat. Pemeriksaan celah tanggal hanya
            memberi peringatan untuk celah &gt; 14 hari.
          </li>
          <li>
            Hasil bukan prediksi harga, bukan sinyal beli atau jual, dan bukan bukti adanya manipulasi atau peristiwa
            pasar tertentu.
          </li>
        </ul>
      </div>
    </>
  );
}

function App() {
  const [ticker, setTicker] = useState('BBCA');
  const [tab, setTab] = useState('Riwayat');
  const [mode, setMode] = useState('Unggah data');
  const [status, setStatus] = useState(null);
  const [connection, setConnection] = useState('');

  useEffect(() => {
    request('/status')
      .then(setStatus)
      .catch((e) => setConnection(e.message));
  }, []);

  const count = status ? Object.values(status.models).filter(Boolean).length : 0;

  return (
    <div className="layout">
      <aside>
        <div className="brand">
          <img className="brand-logo" src="/logo-pilihan.png" alt="Logo Foreign Activity Monitor" />
          <div>
            FAM<small>FOREIGN ACTIVITY MONITOR</small>
          </div>
        </div>
        <div className="side-label">MONITOR PASAR</div>
        <label className="side-picker">
          Pilih saham
          <select value={ticker} onChange={(e) => setTicker(e.target.value)}>
            {tickers.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="side-label">KESIAPAN SISTEM</div>
        <div className="side-status">
          <span className={status ? 'dot' : 'dot off'} />
          {status ? 'Backend terhubung' : 'Backend belum terhubung'}
          <p>{count} / 5 model tersedia</p>
          <div className="progress">
            <i style={{ width: `${count * 20}%` }} />
          </div>
        </div>
        <div className="side-bottom">
          TUGAS BESAR MACHINE LEARNING
          <br />
          <b>Kelompok 11 · LQ45</b>
        </div>
      </aside>

      <main>
        <header>
          <h1>Foreign Activity Monitor</h1>
          <p>Jelajahi pola aktivitas investor asing yang tidak biasa dan pahami faktor di baliknya.</p>
        </header>
        <div className="hero">
          <div>
            <b>Membaca pola, bukan memprediksi arah.</b>
            <p>
              Hari yang ditandai berarti tidak biasa, bukan bukti adanya peristiwa tertentu, dan bukan sinyal beli
              atau jual.
            </p>
          </div>
        </div>

        {connection && <Notice kind="error">{connection}</Notice>}
        {status && status.sklearn_version === null && (
          <Notice kind="error">
            Dependensi <code>scikit-learn</code> belum terpasang di lingkungan Python backend.
          </Notice>
        )}
        {status && count < 5 && (
          <Notice>
            {count} dari 5 model tersedia di folder <code>model_tersimpan</code>. Pastikan seluruh berkas model
            tersedia.
          </Notice>
        )}

        <nav aria-label="Navigasi utama">
          {['Riwayat', 'Nilai data baru', 'Tentang'].map((t, i) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              <svg
                className="nav-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {i === 0 ? (
                  <>
                    <rect x="4" y="4" width="16" height="16" rx="2" />
                    <path d="M9 4v16M15 4v16" />
                  </>
                ) : i === 1 ? (
                  <rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)" />
                ) : (
                  <>
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="M12 11v5" />
                    <circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none" />
                  </>
                )}
              </svg>{' '}
              {t}
            </button>
          ))}
        </nav>

        <section>
          {tab === 'Riwayat' ? (
            <History ticker={ticker} />
          ) : tab === 'Tentang' ? (
            <About />
          ) : (
            <>
              <div className="sectionhead">
                <div>
                  <h2>
                    Nilai data baru <em>· {ticker}</em>
                  </h2>
                  <p>Periksa data baru dari CSV atau coba simulasi pada tanggal historis.</p>
                </div>
              </div>
              <div className="switch">
                {['Unggah data', 'Simulasi tanggal'].map((x) => (
                  <button
                    className={x === mode ? 'selected' : ''}
                    onClick={() => setMode(x)}
                    key={x}
                  >
                    {x}
                  </button>
                ))}
              </div>
              {mode === 'Unggah data' ? <Upload ticker={ticker} /> : <Simulation ticker={ticker} />}
            </>
          )}
        </section>

        <footer>
          FOREIGN ACTIVITY MONITOR <span>DATA UNTUK PEMAHAMAN, BUKAN REKOMENDASI INVESTASI.</span>
        </footer>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
