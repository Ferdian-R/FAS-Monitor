import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  API,
  download,
  features,
  Guide,
  Notice,
  PatternChip,
  request,
  StatusBadge,
  Table,
  tickers,
} from './api.jsx';
import {
  DayDetailPanel,
  FeatureBars,
  ScoreDistribution,
  SimilarDays,
  ThresholdBar,
} from './InsightWidgets.jsx';
import MarketEvents from './MarketEvents.jsx';
import LandingPage from './LandingPage.jsx';

const UPLOAD_STORAGE_KEY = 'fam_upload_state_v3';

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
      <div>
        Open: <b>{fmt(d.open_price)}</b> · Close: <b>{fmt(d.close)}</b>
      </div>
      <div>
        High: <b>{fmt(d.high)}</b> · Low: <b>{fmt(d.low)}</b>
      </div>
      {d.statusLabel && (
        <div className="tt-status">
          Status: <b>{d.statusLabel}</b>
        </div>
      )}
    </div>
  );
}

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normalizeIsoDate(raw) {
  const text = String(raw || '').trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseCsvPriceHistory(csvText) {
  const lines = String(csvText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { history: [], openEstimated: false };
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = {
    date: headers.indexOf('date'),
    high: headers.indexOf('high'),
    low: headers.indexOf('low'),
    close: headers.indexOf('close'),
    open: headers.indexOf('open_price') !== -1 ? headers.indexOf('open_price') : headers.indexOf('open'),
  };
  if (idx.date === -1 || idx.high === -1 || idx.low === -1 || idx.close === -1) {
    return { history: [], openEstimated: false };
  }
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const high = Number(cols[idx.high]);
    const low = Number(cols[idx.low]);
    const close = Number(cols[idx.close]);
    const rawOpen = idx.open !== -1 ? Number(cols[idx.open]) : Number.NaN;
    if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) continue;
    rows.push({
      date: normalizeIsoDate(cols[idx.date]),
      high,
      low,
      close,
      open_price: Number.isFinite(rawOpen) ? rawOpen : null,
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  let openEstimated = false;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].open_price === null) {
      openEstimated = true;
      const prevClose = i > 0 ? rows[i - 1].close : rows[i].close;
      rows[i].open_price = Math.min(rows[i].high, Math.max(rows[i].low, prevClose));
    }
  }
  return { history: rows, openEstimated };
}

function ScoreTooltip({ active, payload, scoreKey = 'skor_if', scoreLabel = 'Skor IF' }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const score = d[scoreKey];
  return (
    <div className="chart-tooltip">
      <div className="tt-date">{d.date}</div>
      <div>
        {scoreLabel}: <b>{typeof score === 'number' ? score.toFixed(4) : '—'}</b>
      </div>
      <div>
        Status: <b>{d.status}</b>
      </div>
    </div>
  );
}

function History({ ticker, focusDate, onJumpToHistory }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [markerFilter, setMarkerFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    setSelectedDate('');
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

  useEffect(() => {
    if (!focusDate || !data?.results?.length) return;
    const target = data.results.find((r) => r.date === focusDate);
    if (target) {
      setSelectedDate(focusDate);
      setMarkerFilter('all');
      setStart(data.history[0]?.date || '');
      setEnd(data.history.at(-1)?.date || '');
    }
  }, [focusDate, data]);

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

  const selectedRow = useMemo(() => {
    if (!data?.results?.length) return null;
    if (selectedDate) {
      const exact = data.results.find((r) => r.date === selectedDate);
      if (exact) return exact;
    }
    return marked.at(-1) || null;
  }, [data, selectedDate, marked]);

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
                peristiwa. Klik salah satu baris untuk melihat penjelasan fitur, distribusi skor, dan hari serupa.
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
            columns={[
              'date',
              'status',
              'pola_label',
              'fitur_paling_menyimpang',
              ...Object.keys(features),
              'skor_if',
              'skor_lof',
            ]}
            selectedDate={selectedRow?.date}
            onRowClick={(r) => setSelectedDate(r.date)}
            emptyText="Tidak ada hari yang cocok dengan filter penanda pada rentang tanggal ini."
          />

          {selectedRow && (
            <DayDetailPanel
              ticker={ticker}
              row={selectedRow}
              excludeSelf={true}
              onPickDate={onJumpToHistory}
              titlePrefix="Detail hari historis"
            />
          )}

          <Guide />
        </>
      )}
    </>
  );
}

function Upload({ ticker, saved, onSave, onUpdateFilter, onClear, onJumpToHistory }) {
  const [file, setFile] = useState(null);
  const [inputKey, setInputKey] = useState(0);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');

  const result = saved?.result || null;
  const fileName = saved?.fileName || '';
  const uploadedAt = saved?.uploadedAt || '';
  const markerFilter = saved?.markerFilter || 'all_days';

  useEffect(() => {
    setFile(null);
    setErr('');
    setSelectedDate('');
    setInputKey((k) => k + 1);
  }, [ticker]);

  async function submit(e) {
    e.preventDefault();
    if (!file) {
      setErr('Pilih file CSV terlebih dahulu.');
      return;
    }
    setErr('');
    setLoading(true);
    try {
      const [csvText, data] = await Promise.all([
        file.text(),
        (async () => {
          const form = new FormData();
          form.append('file', file);
          return request('/nilai/' + ticker, { method: 'POST', body: form });
        })(),
      ]);
      let enriched = data;
      if (!Array.isArray(data.history) || data.history.length === 0 || data.history[0]?.open_price === undefined) {
        const parsed = parseCsvPriceHistory(csvText);
        if (parsed.history.length > 0) {
          enriched = {
            ...data,
            history: parsed.history,
            has_open: !parsed.openEstimated,
            open_estimated: parsed.openEstimated,
          };
        }
      }
      const now = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      onSave({
        fileName: file.name,
        uploadedAt: now,
        result: enriched,
        markerFilter: 'all_days',
      });
      setFile(null);
      setSelectedDate('');
      setInputKey((k) => k + 1);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    onClear();
    setFile(null);
    setErr('');
    setSelectedDate('');
    setInputKey((k) => k + 1);
  }

  const evalResults = result?.results || [];
  const priceHistory = result?.history || [];
  const openEstimated = Boolean(result?.open_estimated);

  const filterCounts = useMemo(() => {
    const both = evalResults.filter((r) => r.flag_if && r.flag_lof).length;
    const onlyIF = evalResults.filter((r) => r.flag_if && !r.flag_lof).length;
    const onlyLOF = evalResults.filter((r) => !r.flag_if && r.flag_lof).length;
    const totalIF = evalResults.filter((r) => r.flag_if).length;
    const totalLOF = evalResults.filter((r) => r.flag_lof).length;
    return {
      all_days: evalResults.length,
      marked: both + onlyIF + onlyLOF,
      both,
      only_if: onlyIF,
      only_lof: onlyLOF,
      totalIF,
      totalLOF,
    };
  }, [evalResults]);

  const filterOptions = [
    { key: 'all_days', label: 'Semua hari', dot: null, count: filterCounts.all_days },
    { key: 'marked', label: 'Semua ditandai', dot: null, count: filterCounts.marked },
    { key: 'both', label: 'IF dan LOF', dot: '#8b5cf6', count: filterCounts.both },
    { key: 'only_if', label: 'Hanya IF', dot: '#f59e0b', count: filterCounts.only_if },
    { key: 'only_lof', label: 'Hanya LOF', dot: '#10b981', count: filterCounts.only_lof },
  ];

  const tableRows = useMemo(() => {
    if (markerFilter === 'marked') return evalResults.filter((r) => r.flag_if || r.flag_lof);
    if (markerFilter === 'both') return evalResults.filter((r) => r.flag_if && r.flag_lof);
    if (markerFilter === 'only_if') return evalResults.filter((r) => r.flag_if && !r.flag_lof);
    if (markerFilter === 'only_lof') return evalResults.filter((r) => !r.flag_if && r.flag_lof);
    return evalResults;
  }, [evalResults, markerFilter]);

  const selectedRow = useMemo(() => {
    if (!tableRows.length) return null;
    if (selectedDate) {
      const hit = tableRows.find((r) => r.date === selectedDate);
      if (hit) return hit;
    }
    const lastFlagged = [...tableRows].reverse().find((r) => r.flag_if || r.flag_lof);
    return lastFlagged || tableRows.at(-1);
  }, [tableRows, selectedDate]);

  const priceChart = useMemo(() => {
    if (!priceHistory.length) return [];
    const map = new Map(evalResults.map((r) => [r.date, r]));
    const showBoth = markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'both';
    const showOnlyIF = markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'only_if';
    const showOnlyLOF = markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'only_lof';
    return priceHistory.map((r, i) => {
      const m = map.get(r.date);
      const openVal =
        typeof r.open_price === 'number' && Number.isFinite(r.open_price)
          ? r.open_price
          : Math.min(r.high, Math.max(r.low, i > 0 ? priceHistory[i - 1].close : r.close));
      return {
        ...r,
        open_price: openVal,
        range: [r.low, r.high],
        statusLabel: m?.status || 'Konteks 19 hari awal',
        both: showBoth && m?.flag_if && m?.flag_lof ? r.high : null,
        onlyIF: showOnlyIF && m?.flag_if && !m?.flag_lof ? r.high : null,
        onlyLOF: showOnlyLOF && !m?.flag_if && m?.flag_lof ? r.high : null,
      };
    });
  }, [priceHistory, evalResults, markerFilter]);

  const activeFilterLabel = filterOptions.find((o) => o.key === markerFilter)?.label || 'Semua hari';
  const scoreDot = evalResults.length <= 45 ? { r: 3 } : false;

  return (
    <>
      {!result ? (
        <div className="card upload">
          <div className="icon" aria-hidden="true">⇧</div>
          <h3>Unggah data harian</h3>
          <p>Minimal 20 hari bursa berurutan tanpa tanggal ganda. Hari mulai baris ke-20 akan dinilai.</p>
          <a href={API + '/contoh'}>↓ Unduh contoh CSV BBCA</a>
          <form onSubmit={submit}>
            <input
              key={inputKey}
              aria-label="Pilih file CSV"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setFile(e.target.files[0] || null);
                setErr('');
              }}
            />
            <button disabled={loading}>{loading ? 'Memproses...' : 'Periksa dan nilai data'}</button>
          </form>
          <p className="hint">
            Kolom wajib: <code>date, high, low, close, volume, foreign_buy, foreign_sell</code> (opsional:{' '}
            <code>open_price</code> untuk candlestick)
          </p>
        </div>
      ) : (
        <div className="card upload-active">
          <div className="upload-active-info">
            <span className="pill">DATA UNGGAHAN TERSIMPAN</span>
            <h3>{fileName || `Unggahan ${ticker}`}</h3>
            <p>
              {result.rows} baris ({result.start} s.d. {result.end})
              {uploadedAt ? ` · Diunggah pukul ${uploadedAt}` : ''}. Data tetap tersimpan saat Anda berpindah tab.
            </p>
          </div>
          <div className="upload-active-actions">
            <button type="button" className="secondary danger-btn" onClick={handleReset}>
              ↻ Hapus data &amp; unggah baru
            </button>
          </div>
        </div>
      )}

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
              <div className="metrics metrics-4">
                <div>
                  <small>HARI DINILAI</small>
                  <strong>{filterCounts.all_days}</strong>
                  <span>dari {result.rows} baris</span>
                </div>
                <div>
                  <small>DITANDAI IF</small>
                  <strong>{filterCounts.totalIF}</strong>
                  <span>hari tidak biasa</span>
                </div>
                <div>
                  <small>DITANDAI LOF</small>
                  <strong>{filterCounts.totalLOF}</strong>
                  <span>hari tidak biasa</span>
                </div>
                <div>
                  <small>KEDUA MODEL</small>
                  <strong>{filterCounts.both}</strong>
                  <span>hari disepakati</span>
                </div>
              </div>

              {priceChart.length > 0 && (
                <div className="card">
                  <div className="chart-head">
                    <div>
                      <h3>Pergerakan harga</h3>
                      <p>
                        Candlestick harian. Pilih kategori penanda untuk memfilter titik pada grafik dan tabel.
                        {openEstimated && ' (Harga open tidak ada di CSV, diperkirakan dari close hari sebelumnya.)'}
                      </p>
                    </div>
                    <div className="marker-filters" role="group" aria-label="Filter penanda hasil unggahan">
                      {filterOptions.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          className={'marker-chip' + (markerFilter === opt.key ? ' active' : '')}
                          onClick={() => onUpdateFilter(opt.key)}
                        >
                          {opt.dot && <i className="chip-dot" style={{ background: opt.dot }} aria-hidden="true" />}
                          <span>{opt.label}</span>
                          <b>{opt.count}</b>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="chart">
                    <ResponsiveContainer>
                      <ComposedChart data={priceChart}>
                        <CartesianGrid stroke="#edf0f6" />
                        <XAxis dataKey="date" minTickGap={55} />
                        <YAxis domain={['auto', 'auto']} />
                        <Tooltip content={<CandleTooltip />} />
                        <Bar dataKey="range" name="Harga harian" shape={<Candle />} />
                        {(markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'both') && (
                          <Scatter dataKey="both" name="IF dan LOF" fill="#8b5cf6" />
                        )}
                        {(markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'only_if') && (
                          <Scatter dataKey="onlyIF" name="Hanya IF" fill="#f59e0b" />
                        )}
                        {(markerFilter === 'all_days' || markerFilter === 'marked' || markerFilter === 'only_lof') && (
                          <Scatter dataKey="onlyLOF" name="Hanya LOF" fill="#10b981" />
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="score-charts-grid">
                {result.threshold !== null && result.threshold !== undefined && (
                  <div className="card">
                    <h3>Skor Isolation Forest (IF)</h3>
                    <p>Semakin negatif skor, semakin tidak biasa. Garis putus-putus menunjukkan ambang IF saham {ticker}.</p>
                    <div className="chart">
                      <ResponsiveContainer>
                        <LineChart data={evalResults}>
                          <CartesianGrid stroke="#edf0f6" />
                          <XAxis dataKey="date" minTickGap={40} />
                          <YAxis domain={['auto', 'auto']} />
                          <Tooltip content={<ScoreTooltip scoreKey="skor_if" scoreLabel="Skor IF" />} />
                          <ReferenceLine
                            y={result.threshold}
                            ifOverflow="extendDomain"
                            stroke="#eaa038"
                            strokeDasharray="5 5"
                            label="Ambang IF"
                          />
                          <Line dataKey="skor_if" stroke="#526ae6" dot={scoreDot} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {result.threshold_lof !== null && result.threshold_lof !== undefined && (
                  <div className="card">
                    <h3>Skor Local Outlier Factor (LOF)</h3>
                    <p>Semakin negatif skor, semakin tidak biasa. Garis putus-putus menunjukkan ambang LOF saham {ticker}.</p>
                    <div className="chart">
                      <ResponsiveContainer>
                        <LineChart data={evalResults}>
                          <CartesianGrid stroke="#edf0f6" />
                          <XAxis dataKey="date" minTickGap={40} />
                          <YAxis domain={['auto', 'auto']} />
                          <Tooltip content={<ScoreTooltip scoreKey="skor_lof" scoreLabel="Skor LOF" />} />
                          <ReferenceLine
                            y={result.threshold_lof}
                            ifOverflow="extendDomain"
                            stroke="#10b981"
                            strokeDasharray="5 5"
                            label="Ambang LOF"
                          />
                          <Line dataKey="skor_lof" stroke="#10b981" dot={scoreDot} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>

              <div className="sectionhead">
                <div>
                  <h3>
                    Hasil penilaian <em>· {activeFilterLabel} ({tableRows.length} hari)</em>
                  </h3>
                  <p>
                    Penilaian dimulai dari hari ke-20 karena jendela perhitungan fitur membutuhkan 19 hari sebelumnya.
                    Klik salah satu baris untuk melihat penjelasan fitur, distribusi skor, dan hari serupa.
                  </p>
                </div>
                <button
                  className="secondary"
                  disabled={!tableRows.length}
                  onClick={() =>
                    download(
                      tableRows,
                      markerFilter === 'all_days' ? `hasil_${ticker}.csv` : `hasil_${ticker}_${markerFilter}.csv`,
                    )
                  }
                >
                  Unduh CSV
                </button>
              </div>

              <Table
                rows={tableRows}
                columns={[
                  'date',
                  'status',
                  'pola_label',
                  ...Object.keys(features),
                  'skor_if',
                  'skor_lof',
                  'lebih_ekstrem_dari_pct_if',
                  'fitur_paling_menyimpang',
                ]}
                selectedDate={selectedRow?.date}
                onRowClick={(r) => setSelectedDate(r.date)}
                emptyText="Tidak ada hari yang cocok dengan filter penanda pada data unggahan ini."
              />

              {selectedRow && (
                <DayDetailPanel
                  ticker={ticker}
                  row={selectedRow}
                  excludeSelf={false}
                  onPickDate={onJumpToHistory}
                  titlePrefix="Penjelasan hari unggahan"
                />
              )}

              <Guide />
            </>
          )}
        </>
      )}
    </>
  );
}

function Simulation({ ticker, onJumpToHistory }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [date, setDate] = useState('');
  const [values, setValues] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef(null);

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

  const actual = useMemo(() => data?.history.find((r) => r.date === date) || null, [data, date]);

  useEffect(() => {
    if (actual) {
      setValues(Object.fromEntries(Object.keys(fields).map((k) => [k, actual[k]])));
      setResult(null);
      setErr('');
    }
  }, [date, data]);

  const sliderBounds = useMemo(() => {
    if (!actual) return null;
    const priceMin = Math.max(1, Number((actual.close * 0.85).toFixed(2)));
    const priceMax = Number((actual.close * 1.15).toFixed(2));
    const priceStep = Math.max(0.5, Number((actual.close * 0.0025).toFixed(2)));
    const volMin = Math.max(1, Math.round(actual.volume * 0.2));
    const volMax = Math.max(10, Math.round(actual.volume * 6));
    const volStep = Math.max(1, Math.round(actual.volume * 0.01));
    const curVol = Number(values.volume);
    const foreignMax = Number.isFinite(curVol) && curVol > 0 ? curVol : actual.volume;
    const foreignStep = Math.max(1, Math.round(foreignMax * 0.01));
    return {
      high: { min: priceMin, max: priceMax, step: priceStep },
      low: { min: priceMin, max: priceMax, step: priceStep },
      close: { min: priceMin, max: priceMax, step: priceStep },
      volume: { min: volMin, max: volMax, step: volStep },
      foreign_buy: { min: 0, max: foreignMax, step: foreignStep },
      foreign_sell: { min: 0, max: foreignMax, step: foreignStep },
    };
  }, [actual, values.volume]);

  function handleSliderChange(key, rawValue) {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return;
    setValues((prev) => {
      const next = { ...prev, [key]: num };
      if (key === 'low') {
        if (Number(next.close) < num) next.close = num;
        if (Number(next.high) < num) next.high = num;
      } else if (key === 'high') {
        if (Number(next.close) > num) next.close = num;
        if (Number(next.low) > num) next.low = num;
      } else if (key === 'close') {
        if (Number(next.low) > num) next.low = num;
        if (Number(next.high) < num) next.high = num;
      } else if (key === 'volume') {
        if (Number(next.foreign_buy) > num) next.foreign_buy = num;
        if (Number(next.foreign_sell) > num) next.foreign_sell = num;
      } else if (key === 'foreign_buy' || key === 'foreign_sell') {
        const vol = Number(next.volume);
        if (Number.isFinite(vol) && num > vol) next[key] = vol;
      }
      return next;
    });
  }

  function handleNumericChange(key, rawValue) {
    setValues((prev) => ({ ...prev, [key]: rawValue }));
  }

  async function runSimulation(targetValues, signal) {
    setErr('');
    setLoading(true);
    try {
      const res = await request('/simulasi/' + ticker, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({ date, values: targetValues }),
      });
      setResult(res);
    } catch (e) {
      if (e?.name !== 'AbortError') {
        setErr(e.message);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }

  // Debounce 300 ms saat slider / input berubah dengan pembatalan permintaan lama (AbortController)
  useEffect(() => {
    if (!actual || !date) return undefined;
    const nums = Object.fromEntries(Object.keys(fields).map((k) => [k, Number(values[k])]));
    const valid =
      Object.values(nums).every((v) => Number.isFinite(v)) &&
      nums.volume > 0 &&
      nums.close > 0 &&
      nums.high >= nums.low &&
      nums.foreign_buy >= 0 &&
      nums.foreign_sell >= 0 &&
      nums.foreign_buy + nums.foreign_sell > 0;
    if (!valid) return undefined;

    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      runSimulation(nums, controller.signal);
    }, 300);

    return () => {
      clearTimeout(timer);
    };
  }, [ticker, date, values.high, values.low, values.close, values.volume, values.foreign_buy, values.foreign_sell]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  async function submit(e) {
    e.preventDefault();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await runSimulation(values, controller.signal);
  }

  const simRow = result?.results?.[0] || null;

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
            <p className="sim-hint">
              Geser slider atau ketik angka presisi — hasil simulasi diperbarui otomatis setelah jeda 0,3 detik.
            </p>
            <div className="formgrid sim-grid">
              {Object.entries(fields).map(([k, label]) => {
                const bound = sliderBounds?.[k];
                const numVal = Number(values[k]);
                const sliderVal =
                  bound && Number.isFinite(numVal)
                    ? Math.min(bound.max, Math.max(bound.min, numVal))
                    : bound?.min ?? 0;
                return (
                  <div key={k} className="sim-field">
                    <label>
                      {label}
                      <input
                        type="number"
                        step="any"
                        required
                        value={values[k] ?? ''}
                        onChange={(e) => handleNumericChange(k, e.target.value)}
                      />
                    </label>
                    {bound && (
                      <div className="sim-slider-wrap">
                        <input
                          type="range"
                          aria-label={`Slider ${label}`}
                          min={bound.min}
                          max={bound.max}
                          step={bound.step}
                          value={sliderVal}
                          onChange={(e) => handleSliderChange(k, e.target.value)}
                        />
                        <div className="sim-bounds">
                          <span>{Number(bound.min.toFixed(0)).toLocaleString('id-ID')}</span>
                          <span>{Number(bound.max.toFixed(0)).toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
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
                  setErr('');
                }}
              >
                Kembalikan nilai aktual
              </button>
            </div>
          </form>
        )
      )}

      {result && simRow && (
        <>
          <div className="sectionhead">
            <div>
              <h3>Hasil simulasi {loading ? '· memperbarui...' : ''}</h3>
            </div>
            <div className="detail-badges">
              <StatusBadge value={simRow.status} />
              <PatternChip code={simRow.pola} label={simRow.pola_label} />
            </div>
          </div>

          {result.warnings.map((w, i) => (
            <Notice key={i}>{w}</Notice>
          ))}

          <Notice kind="success">
            Status: <StatusBadge value={simRow.status} /> · Lebih ekstrem daripada{' '}
            <b>{simRow.lebih_ekstrem_dari_pct_if.toFixed(1)}%</b> hari historis. Fitur paling menyimpang:{' '}
            <b>{features[simRow.fitur_paling_menyimpang]}</b> (
            {simRow.simpangan_baku_dari_biasa >= 0
              ? `+${simRow.simpangan_baku_dari_biasa.toFixed(2)}`
              : simRow.simpangan_baku_dari_biasa.toFixed(2)}{' '}
            simpangan baku dari kebiasaan).
          </Notice>

          <div className="threshold-grid">
            <ThresholdBar
              label="Isolation Forest (IF)"
              distance={result.jarak_ke_ambang_if}
              threshold={result.threshold_if}
              score={simRow.skor_if}
            />
            <ThresholdBar
              label="Local Outlier Factor (LOF)"
              distance={result.jarak_ke_ambang_lof}
              threshold={result.threshold_lof}
              score={simRow.skor_lof}
            />
          </div>

          <div className="card">
            <div className="insight-grid">
              <FeatureBars row={simRow} />
              <ScoreDistribution ticker={ticker} score={simRow.skor_if} />
            </div>
            <SimilarDays
              items={result.serupa || []}
              loading={false}
              error=""
              onPick={onJumpToHistory ? (d) => onJumpToHistory(ticker, d) : null}
            />
          </div>

          <Table
            rows={result.results}
            columns={['date', 'status', 'pola_label', ...Object.keys(features), 'skor_if', 'skor_lof']}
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

        <h3>Aturan label pola &amp; peristiwa pasar luas</h3>
        <p>
          Untuk membantu membaca alasan suatu hari ditandai, sistem menambahkan <b>label pola deskriptif</b> dari
          simpangan baku (<i>z-score</i>) kelima fitur terhadap kebiasaan saham tersebut:
        </p>
        <ul>
          <li>
            <b>Volume dan aktivitas asing ramai di dua sisi:</b> simpangan <code>Volume Surge</code> ≥ +2 SD dan{' '}
            <code>FPR</code> ≥ +1,5 SD.
          </li>
          <li>
            <b>Arus bersih asing ekstrem:</b> |simpangan <code>Z-Score NFF₂₀</code>| ≥ 2,5 SD atau |simpangan{' '}
            <code>NFR</code>| ≥ 2,5 SD.
          </li>
          <li>
            <b>Harga bergejolak:</b> simpangan <code>Normalized Spread</code> ≥ +2,5 SD.
          </li>
          <li>
            <b>Aktivitas asing jauh di bawah biasa:</b> simpangan <code>FPR</code> ≤ −2,5 SD.
          </li>
          <li>
            <b>Kombinasi fitur yang tidak biasa:</b> hari ditandai model tanpa satu pun syarat tunggal di atas.
          </li>
        </ul>
        <p>
          Ambang angka pada aturan pola dan ambang <b>peristiwa pasar luas (≥ 3 saham ditandai bersamaan)</b> pada tab
          Peristiwa Pasar adalah <b>pilihan desain tim</b> untuk memudahkan penafsiran, bukan parameter hasil pelatihan
          model.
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
            <b>Hari serupa ≠ penyebab sama:</b> daftar hari serupa di masa lalu dipilih murni dari kemiripan lima fitur
            terbakukan (jarak Euclidean), bukan bukti kesamaan peristiwa atau penyebab pasar.
          </li>
          <li>
            <b>Penanda peristiwa bersifat parsial:</b> hanya sebagian hari yang ditandai bertepatan dengan peristiwa
            kalender yang diketahui (±13% baris ditandai jatuh pada hari efektif Rebalancing MSCI dan ±10% pada hari
            pertama setelah libur panjang).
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

function readRouteView() {
  return window.location.hash.startsWith('#/dashboard') ? 'dashboard' : 'landing';
}

function App() {
  const [view, setView] = useState(readRouteView);
  const [ticker, setTicker] = useState('BBCA');
  const [tab, setTab] = useState('Riwayat');
  const [mode, setMode] = useState('Unggah data');
  const [focusDate, setFocusDate] = useState('');
  const [status, setStatus] = useState(null);
  const [connection, setConnection] = useState('');
  const [uploadsByTicker, setUploadsByTicker] = useState(() => {
    try {
      const raw = sessionStorage.getItem(UPLOAD_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const onHashChange = () => setView(readRouteView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(UPLOAD_STORAGE_KEY, JSON.stringify(uploadsByTicker));
    } catch {
      // Abaikan jika ukuran CSV melebihi kuota sessionStorage; state memori tetap menyimpan selama sesi berjalan.
    }
  }, [uploadsByTicker]);

  useEffect(() => {
    request('/status')
      .then(setStatus)
      .catch((e) => setConnection(e.message));
  }, []);

  function openDashboard(opts = {}) {
    if (opts.ticker) setTicker(opts.ticker);
    if (opts.tab) setTab(opts.tab);
    if (opts.mode) setMode(opts.mode);
    if (opts.focusDate !== undefined) setFocusDate(opts.focusDate);
    if (window.location.hash !== '#/dashboard') {
      window.location.hash = '#/dashboard';
    }
    setView('dashboard');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function jumpToHistory(targetTicker, targetDate) {
    setTicker(targetTicker);
    setFocusDate(targetDate);
    setTab('Riwayat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openLanding() {
    if (window.location.hash) {
      window.location.hash = '#/';
    }
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function saveUpload(entry) {
    setUploadsByTicker((prev) => ({ ...prev, [ticker]: entry }));
  }

  function updateUploadFilter(markerFilter) {
    setUploadsByTicker((prev) =>
      prev[ticker] ? { ...prev, [ticker]: { ...prev[ticker], markerFilter } } : prev,
    );
  }

  function clearUpload() {
    setUploadsByTicker((prev) => {
      if (!prev[ticker]) return prev;
      const next = { ...prev };
      delete next[ticker];
      return next;
    });
  }

  const count = status ? Object.values(status.models).filter(Boolean).length : 0;

  if (view === 'landing') {
    return <LandingPage status={status} modelCount={count} onOpenDashboard={openDashboard} />;
  }

  const tabs = ['Riwayat', 'Peristiwa Pasar', 'Nilai data baru', 'Tentang'];

  return (
    <div className="layout">
      <aside>
        <button type="button" className="brand brand-btn" onClick={openLanding} title="Kembali ke beranda">
          <img className="brand-logo" src="/logo-pilihan.png" alt="Logo Foreign Activity Monitor" />
          <div>
            FAM<small>FOREIGN ACTIVITY MONITOR</small>
          </div>
        </button>
        <button type="button" className="side-home-link" onClick={openLanding}>
          ← Halaman Beranda
        </button>
        <div className="side-label">MONITOR PASAR</div>
        <label className="side-picker">
          Pilih saham
          <select
            value={ticker}
            onChange={(e) => {
              setTicker(e.target.value);
              setFocusDate('');
            }}
          >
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
          {tabs.map((t, i) => (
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
                  <>
                    <rect x="3.5" y="5" width="17" height="15" rx="2" />
                    <path d="M8 3.5v3M16 3.5v3M3.5 10h17" />
                  </>
                ) : i === 2 ? (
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
            <History ticker={ticker} focusDate={focusDate} onJumpToHistory={jumpToHistory} />
          ) : tab === 'Peristiwa Pasar' ? (
            <MarketEvents onJumpToHistory={jumpToHistory} />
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
              {mode === 'Unggah data' ? (
                <Upload
                  ticker={ticker}
                  saved={uploadsByTicker[ticker] || null}
                  onSave={saveUpload}
                  onUpdateFilter={updateUploadFilter}
                  onClear={clearUpload}
                  onJumpToHistory={jumpToHistory}
                />
              ) : (
                <Simulation ticker={ticker} onJumpToHistory={jumpToHistory} />
              )}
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
