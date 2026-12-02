import React, { useMemo, useState } from 'react';

export const API = 'http://127.0.0.1:5000/api';
export const tickers = ['BBCA', 'BBRI', 'BMRI', 'TLKM', 'ASII'];

export const features = {
  nfr: 'NFR',
  fpr: 'FPR',
  z_nff20: 'Z-Score NFF₂₀',
  norm_spread: 'Normalized Spread',
  vol_surge: 'Volume Surge',
};

export const columnLabels = {
  date: 'Tanggal',
  status: 'Status',
  ...features,
  skor_if: 'Skor IF',
  skor_lof: 'Skor LOF',
  lebih_ekstrem_dari_pct_if: 'Lebih Ekstrem (%)',
  fitur_paling_menyimpang: 'Fitur Paling Menyimpang',
  simpangan_baku_dari_biasa: 'Simpangan (SD)',
  pola_label: 'Pola',
  pola_semua: 'Semua Pola',
  n_ditandai: 'Jumlah Saham',
  saham_teks: 'Saham',
  skala_label: 'Skala',
  peristiwa_teks: 'Peristiwa',
};

export const explanations = {
  nfr: 'Net Foreign Ratio: selisih beli dan jual asing dibandingkan total transaksi asing.',
  fpr: 'Foreign Participation Ratio: total transaksi asing dibandingkan dua kali volume saham.',
  z_nff20: 'Z-Score NFF₂₀: penyimpangan arus bersih asing dari rata-rata 20 hari bursa.',
  norm_spread: 'Normalized Spread: selisih harga tertinggi dan terendah dibandingkan harga penutupan.',
  vol_surge: 'Volume Surge: volume hari tersebut dibandingkan rata-rata volume 20 hari bursa.',
  skor_if: 'Skor Isolation Forest; semakin negatif, semakin tidak biasa.',
  skor_lof: 'Skor Local Outlier Factor; semakin negatif, semakin tidak biasa.',
};

export async function request(path, opts) {
  let response;
  try {
    response = await fetch(API + path, opts);
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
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

export function download(rows, name) {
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

export function Notice({ kind = 'info', children }) {
  return (
    <div className={'notice ' + kind} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function StatusBadge({ value }) {
  if (!value) return '—';
  let cls = 'status-badge normal';
  if (value.includes('IF dan LOF')) cls = 'status-badge both';
  else if (value.includes('hanya IF')) cls = 'status-badge only-if';
  else if (value.includes('hanya LOF')) cls = 'status-badge only-lof';
  return <span className={cls}>{value}</span>;
}

export function PatternChip({ code, label }) {
  if (!label) return '—';
  const cls = code === 'normal' ? 'pattern-chip muted' : 'pattern-chip';
  return <span className={cls}>{label}</span>;
}

export function formatCell(col, value, row) {
  if (value === null || value === undefined || value === '') return '—';
  if (col === 'status') return <StatusBadge value={String(value)} />;
  if (col === 'pola_label') return <PatternChip code={row?.pola} label={String(value)} />;
  if (col === 'fitur_paling_menyimpang') return features[value] || String(value);
  if (col === 'lebih_ekstrem_dari_pct_if' && typeof value === 'number') {
    return `${value.toFixed(1)}%`;
  }
  if (typeof value === 'number') {
    return Number(value.toFixed(4)).toLocaleString('id-ID');
  }
  return String(value);
}

export function Table({
  rows,
  columns,
  sortable = true,
  emptyText = 'Belum ada data untuk ditampilkan.',
  onRowClick,
  selectedDate,
}) {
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
          {sortedRows.map((r, i) => {
            const isSelected = Boolean(selectedDate && r.date === selectedDate);
            return (
              <tr
                key={r.date ? `${r.date}-${i}` : i}
                className={
                  (onRowClick ? 'clickable-row' : '') + (isSelected ? ' selected-row' : '')
                }
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                {columns.map((c) => (
                  <td key={c}>{formatCell(c, r[c], r)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Guide() {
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
