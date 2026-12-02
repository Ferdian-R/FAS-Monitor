import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import {
  explanations,
  features,
  Notice,
  PatternChip,
  request,
  StatusBadge,
} from './api.jsx';

const DIST_CACHE = new Map();

function FeatureBarTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="chart-tooltip">
      <div className="tt-date">{d.name}</div>
      <div>
        Simpangan: <b>{d.z >= 0 ? `+${d.z.toFixed(2)}` : d.z.toFixed(2)} SD</b>
      </div>
      <div>
        Nilai asli: <b>{typeof d.raw === 'number' ? Number(d.raw.toFixed(4)).toLocaleString('id-ID') : '—'}</b>
      </div>
      <div className="tt-help">{d.help}</div>
    </div>
  );
}

export function FeatureBars({ row }) {
  const data = useMemo(() => {
    if (!row) return [];
    return Object.keys(features).map((key) => ({
      key,
      name: features[key],
      z: typeof row[`z_${key}`] === 'number' ? row[`z_${key}`] : 0,
      raw: row[key],
      help: explanations[key],
    }));
  }, [row]);

  const maxAbs = useMemo(() => {
    const peak = Math.max(2.6, ...data.map((d) => Math.abs(d.z)));
    return Math.ceil((peak + 0.4) * 2) / 2;
  }, [data]);

  if (!row || typeof row.z_nfr !== 'number') return null;

  return (
    <div className="insight-box">
      <div className="insight-head">
        <h4>Simpangan lima fitur (simpangan baku / SD)</h4>
        <p>Batang di luar pita abu-abu berarti fitur itu jauh dari kebiasaan saham ini.</p>
      </div>
      <div className="chart chart-sm">
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ top: 8, right: 20, left: 12, bottom: 8 }}>
            <CartesianGrid stroke="#edf0f6" horizontal={false} />
            <XAxis
              type="number"
              domain={[-maxAbs, maxAbs]}
              tickFormatter={(v) => (v > 0 ? `+${v}` : String(v))}
              fontSize={11}
            />
            <YAxis type="category" dataKey="name" width={120} fontSize={11} />
            <Tooltip content={<FeatureBarTooltip />} />
            <ReferenceArea
              x1={-2}
              x2={2}
              fill="#e9eee6"
              fillOpacity={0.75}
              label={{ value: 'Rentang wajar', position: 'insideTop', fill: '#7c8a7e', fontSize: 10 }}
            />
            <ReferenceLine x={0} stroke="#8f9e91" />
            <Bar dataKey="z" radius={[4, 4, 4, 4]} barSize={18}>
              {data.map((entry) => {
                const extreme = Math.abs(entry.z) >= 2;
                return (
                  <Cell
                    key={entry.key}
                    fill={extreme ? '#6d28d9' : '#5e8831'}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function DistTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="chart-tooltip">
      <div className="tt-date">
        Rentang skor {d.mulai.toFixed(3)} s.d. {d.akhir.toFixed(3)}
      </div>
      <div>
        Jumlah hari historis: <b>{d.jumlah} hari</b>
      </div>
    </div>
  );
}

export function ScoreDistribution({ ticker, score }) {
  const [dist, setDist] = useState(() => DIST_CACHE.get(ticker) || null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    setErr('');
    if (DIST_CACHE.has(ticker)) {
      setDist(DIST_CACHE.get(ticker));
      return () => {
        alive = false;
      };
    }
    setDist(null);
    request(`/distribusi/${ticker}?bins=30`)
      .then((data) => {
        DIST_CACHE.set(ticker, data);
        if (alive) setDist(data);
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [ticker]);

  const xDomain = useMemo(() => {
    if (!dist?.bins?.length) return ['auto', 'auto'];
    const mins = dist.bins.map((b) => b.mulai);
    const maxs = dist.bins.map((b) => b.akhir);
    let lo = Math.min(...mins, dist.ambang);
    let hi = Math.max(...maxs, dist.ambang);
    if (typeof score === 'number' && Number.isFinite(score)) {
      lo = Math.min(lo, score);
      hi = Math.max(hi, score);
    }
    const pad = (hi - lo) * 0.05 || 0.02;
    return [Number((lo - pad).toFixed(4)), Number((hi + pad).toFixed(4))];
  }, [dist, score]);

  return (
    <div className="insight-box">
      <div className="insight-head">
        <h4>Posisi skor pada distribusi historis ({ticker})</h4>
        <p>
          {dist
            ? `Sebaran ${dist.n} hari latih; ${dist.n_ditandai} hari (${((dist.n_ditandai / dist.n) * 100).toFixed(1)}%) berada di kiri ambang 3%.`
            : 'Memuat distribusi skor historis...'}
        </p>
      </div>
      {err ? (
        <Notice kind="error">{err}</Notice>
      ) : !dist ? (
        <div className="empty compact-empty">Memuat histogram...</div>
      ) : (
        <div className="chart chart-sm">
          <ResponsiveContainer>
            <BarChart data={dist.bins} margin={{ top: 18, right: 16, left: 0, bottom: 18 }}>
              <CartesianGrid stroke="#edf0f6" vertical={false} />
              <XAxis
                type="number"
                dataKey="tengah"
                domain={xDomain}
                tickFormatter={(v) => v.toFixed(2)}
                fontSize={11}
                label={{
                  value: 'Skor Isolation Forest (← makin tidak biasa)',
                  position: 'insideBottom',
                  offset: -10,
                  fill: '#758377',
                  fontSize: 11,
                }}
              />
              <YAxis fontSize={11} width={34} />
              <Tooltip content={<DistTooltip />} />
              <Bar dataKey="jumlah" radius={[3, 3, 0, 0]} maxBarSize={18}>
                {dist.bins.map((b, idx) => (
                  <Cell
                    key={idx}
                    fill={b.tengah <= dist.ambang ? '#c084fc' : '#c9dec1'}
                  />
                ))}
              </Bar>
              <ReferenceLine
                x={dist.ambang}
                stroke="#d97706"
                strokeDasharray="5 5"
                label={{ value: 'Ambang 3%', position: 'top', fill: '#b45309', fontSize: 10 }}
              />
              {typeof score === 'number' && Number.isFinite(score) && (
                <ReferenceLine
                  x={score}
                  stroke="#4338ca"
                  strokeWidth={2.5}
                  label={{ value: 'Hari ini', position: 'insideTopRight', fill: '#312e81', fontSize: 11, fontWeight: 700 }}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function ThresholdBar({ label, distance, threshold, score }) {
  if (typeof distance !== 'number' || !Number.isFinite(distance)) return null;
  const crossed = distance <= 0;
  const scale = Math.max(0.25, Math.abs(distance) * 1.35);
  const ratio = Math.min(1, Math.abs(distance) / scale);
  const pct = (ratio * 50).toFixed(1);

  return (
    <div className="threshold-card">
      <div className="threshold-top">
        <strong>{label}</strong>
        <span className={crossed ? 'thr-tag crossed' : 'thr-tag safe'}>
          {crossed ? 'Melewati ambang (ditandai)' : 'Di atas ambang (aman)'}
        </span>
      </div>
      <div className="thr-track" aria-label={`Jarak ke ambang ${label}`}>
        <div className="thr-center" title="Garis ambang (0)" />
        <div
          className={crossed ? 'thr-fill left' : 'thr-fill right'}
          style={
            crossed
              ? { right: '50%', width: `${pct}%` }
              : { left: '50%', width: `${pct}%` }
          }
        />
      </div>
      <div className="thr-meta">
        <span>← Ditandai</span>
        <span>
          Jarak ke ambang: <b>{distance >= 0 ? `+${distance.toFixed(4)}` : distance.toFixed(4)}</b>
          {typeof score === 'number' && typeof threshold === 'number'
            ? ` (skor ${score.toFixed(4)} vs ambang ${threshold.toFixed(4)})`
            : ''}
        </span>
        <span>Aman →</span>
      </div>
    </div>
  );
}

export function SimilarDays({ items, loading, error, onPick }) {
  return (
    <div className="insight-box">
      <div className="insight-head">
        <h4>Hari serupa di masa lalu</h4>
        <p>Hari serupa dipilih dari kemiripan lima fitur, bukan berarti penyebabnya sama.</p>
      </div>
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : loading ? (
        <div className="empty compact-empty">Mencari hari historis yang paling mirip...</div>
      ) : !items?.length ? (
        <div className="empty compact-empty">Belum ada data hari serupa.</div>
      ) : (
        <div className="similar-grid">
          {items.map((item, idx) => (
            <div key={`${item.date}-${idx}`} className="similar-card">
              <div className="similar-top">
                <span className="similar-rank">#{idx + 1} Paling mirip</span>
                <strong className="similar-date">{item.date}</strong>
              </div>
              <div className="similar-badges">
                <StatusBadge value={item.status} />
                {item.peristiwa?.map((ev) => (
                  <span key={ev} className="event-tag">
                    {ev}
                  </span>
                ))}
              </div>
              <div className="similar-metrics">
                <span>
                  FPR <b>{typeof item.fpr === 'number' ? item.fpr.toFixed(2) : '—'}</b>
                </span>
                <span>
                  Vol Surge <b>{typeof item.vol_surge === 'number' ? `${item.vol_surge.toFixed(2)}×` : '—'}</b>
                </span>
                <span>
                  Skor IF <b>{typeof item.skor_if === 'number' ? item.skor_if.toFixed(3) : '—'}</b>
                </span>
              </div>
              {onPick && (
                <button
                  type="button"
                  className="secondary similar-btn"
                  onClick={() => onPick(item.date)}
                >
                  Lihat di Riwayat →
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DayDetailPanel({
  ticker,
  row,
  excludeSelf = true,
  preloadedSimilar = null,
  onPickDate,
  titlePrefix = 'Penjelasan hari terpilih',
}) {
  const [similar, setSimilar] = useState(preloadedSimilar);
  const [simLoading, setSimLoading] = useState(false);
  const [simErr, setSimErr] = useState('');

  useEffect(() => {
    if (preloadedSimilar !== null) {
      setSimilar(preloadedSimilar);
      setSimLoading(false);
      setSimErr('');
      return undefined;
    }
    if (!row || typeof row.nfr !== 'number') {
      setSimilar([]);
      return undefined;
    }
    const controller = new AbortController();
    setSimLoading(true);
    setSimErr('');
    request(`/serupa/${ticker}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        fitur: {
          nfr: row.nfr,
          fpr: row.fpr,
          z_nff20: row.z_nff20,
          norm_spread: row.norm_spread,
          vol_surge: row.vol_surge,
        },
        kecualikan_tanggal: excludeSelf ? row.date : null,
        k: 5,
      }),
    })
      .then((d) => setSimilar(d.serupa || []))
      .catch((e) => {
        if (e?.name !== 'AbortError') setSimErr(e.message);
      })
      .finally(() => setSimLoading(false));

    return () => controller.abort();
  }, [
    ticker,
    row?.date,
    row?.nfr,
    row?.fpr,
    row?.z_nff20,
    row?.norm_spread,
    row?.vol_surge,
    excludeSelf,
    preloadedSimilar,
  ]);

  if (!row) return null;

  const extraPatterns =
    row.pola_semua && row.pola_semua !== row.pola_label ? row.pola_semua : '';

  return (
    <div className="card detail-panel">
      <div className="detail-head">
        <div>
          <span className="pill">{titlePrefix.toUpperCase()}</span>
          <h3>
            {ticker} · {row.date}
          </h3>
          {row.fitur_paling_menyimpang && typeof row.simpangan_baku_dari_biasa === 'number' && (
            <p>
              Fitur paling menyimpang: <b>{features[row.fitur_paling_menyimpang] || row.fitur_paling_menyimpang}</b> (
              {row.simpangan_baku_dari_biasa >= 0
                ? `+${row.simpangan_baku_dari_biasa.toFixed(2)}`
                : row.simpangan_baku_dari_biasa.toFixed(2)}{' '}
              SD dari kebiasaan).
            </p>
          )}
        </div>
        <div className="detail-badges">
          <StatusBadge value={row.status} />
          <PatternChip code={row.pola} label={row.pola_label} />
        </div>
      </div>

      {extraPatterns && (
        <p className="detail-all-patterns">
          Semua pola yang cocok: <b>{extraPatterns}</b>
        </p>
      )}

      <div className="raw-feature-strip">
        {Object.entries(features).map(([k, label]) => (
          <div key={k}>
            <small>{label}</small>
            <strong>{typeof row[k] === 'number' ? Number(row[k].toFixed(4)).toLocaleString('id-ID') : '—'}</strong>
          </div>
        ))}
      </div>

      <div className="insight-grid">
        <FeatureBars row={row} />
        <ScoreDistribution ticker={ticker} score={row.skor_if} />
      </div>

      <SimilarDays
        items={similar}
        loading={simLoading}
        error={simErr}
        onPick={onPickDate ? (d) => onPickDate(ticker, d) : null}
      />
    </div>
  );
}
