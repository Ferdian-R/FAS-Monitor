import React, { useEffect, useMemo, useState } from 'react';
import { download, Notice, request, StatusBadge, Table } from './api.jsx';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const SKALA_LABEL = {
  luas: 'Peristiwa pasar luas (≥ 3 saham)',
  beberapa: 'Beberapa saham (2 saham)',
  satu: 'Satu saham',
  normal: 'Normal',
};

function heatClass(n) {
  if (n >= 4) return 'hm-4';
  if (n === 3) return 'hm-3';
  if (n === 2) return 'hm-2';
  if (n === 1) return 'hm-1';
  return 'hm-0';
}

export default function MarketEvents({ onJumpToHistory }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [activeDay, setActiveDay] = useState(null);

  useEffect(() => {
    let alive = true;
    setErr('');
    request('/peristiwa?min_saham=1')
      .then((d) => {
        if (!alive) return;
        setData(d);
        setStart(d.rentang?.mulai || '');
        setEnd(d.rentang?.akhir || '');
        const featured =
          d.hari.find((h) => h.date === '2023-05-31') ||
          d.hari.find((h) => h.n_ditandai >= 3) ||
          d.hari[0] ||
          null;
        setActiveDay(featured);
      })
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const minDate = data?.rentang?.mulai || '';
  const maxDate = data?.rentang?.akhir || '';

  const filteredCalendar = useMemo(() => {
    if (!data?.kalender) return [];
    return data.kalender.filter((d) => {
      if (start && d.date < start) return false;
      if (end && d.date > end) return false;
      if (yearFilter !== 'all' && !d.date.startsWith(yearFilter)) return false;
      return true;
    });
  }, [data, start, end, yearFilter]);

  const summary = useMemo(() => {
    const flaggedDays = filteredCalendar.filter((d) => d.n_ditandai >= 1);
    const wideDays = flaggedDays.filter((d) => d.n_ditandai >= 3);
    const msciDays = flaggedDays.filter((d) => d.peristiwa.includes('Rebalancing MSCI'));
    const holidayDays = flaggedDays.filter((d) =>
      d.peristiwa.includes('Hari pertama setelah libur panjang'),
    );
    const totalRows = flaggedDays.reduce((acc, d) => acc + d.n_ditandai, 0);
    const msciRows = msciDays.reduce((acc, d) => acc + d.n_ditandai, 0);
    const holidayRows = holidayDays.reduce((acc, d) => acc + d.n_ditandai, 0);
    return {
      tanggal_ditandai: flaggedDays.length,
      peristiwa_luas: wideDays.length,
      tanggal_msci: msciDays.length,
      tanggal_libur: holidayDays.length,
      baris_ditandai: totalRows,
      baris_msci: msciRows,
      baris_libur: holidayRows,
    };
  }, [filteredCalendar]);

  const months = useMemo(() => {
    const groups = new Map();
    for (const day of filteredCalendar) {
      const ym = day.date.slice(0, 7);
      if (!groups.has(ym)) groups.set(ym, []);
      groups.get(ym).push(day);
    }
    return [...groups.entries()].map(([ym, days]) => {
      const [y, m] = ym.split('-');
      return {
        key: ym,
        label: `${MONTH_NAMES[Number(m) - 1]} ${y}`,
        days,
      };
    });
  }, [filteredCalendar]);

  const multiStockRows = useMemo(
    () =>
      filteredCalendar
        .filter((d) => d.n_ditandai >= 2)
        .map((d) => ({
          date: d.date,
          n_ditandai: d.n_ditandai,
          saham_teks: d.saham.map((s) => s.ticker).join(', '),
          skala_label: SKALA_LABEL[d.skala] || d.skala,
          peristiwa_teks: d.peristiwa.length ? d.peristiwa.join(' · ') : '—',
          _raw: d,
        })),
    [filteredCalendar],
  );

  const exportRows = useMemo(
    () =>
      multiStockRows.map(({ date, n_ditandai, saham_teks, skala_label, peristiwa_teks }) => ({
        date,
        jumlah_saham: n_ditandai,
        saham: saham_teks,
        skala: skala_label,
        peristiwa: peristiwa_teks === '—' ? '' : peristiwa_teks,
      })),
    [multiStockRows],
  );

  const years = useMemo(() => {
    if (!data?.kalender) return [];
    return [...new Set(data.kalender.map((d) => d.date.slice(0, 4)))];
  }, [data]);

  return (
    <>
      <div className="sectionhead">
        <div>
          <h2>Peristiwa Pasar · Lintas 5 Saham LQ45</h2>
          <p>
            Membandingkan hari tidak biasa yang terjadi bersamaan pada BBCA, BBRI, BMRI, TLKM, dan ASII. Tab ini
            mencakup seluruh lima saham (tidak bergantung pada pemilih saham di sidebar).
          </p>
        </div>
        <span className="pill">LINTAS SAHAM</span>
      </div>

      {err ? (
        <Notice kind="error">{err}</Notice>
      ) : !data ? (
        <div className="empty">Memuat peta peristiwa pasar...</div>
      ) : (
        <>
          <div className="filters events-filters">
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
            <div className="year-chips" role="group" aria-label="Filter tahun">
              <button
                type="button"
                className={'marker-chip' + (yearFilter === 'all' ? ' active' : '')}
                onClick={() => setYearFilter('all')}
              >
                Semua tahun
              </button>
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  className={'marker-chip' + (yearFilter === y ? ' active' : '')}
                  onClick={() => setYearFilter(y)}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          {start && end && start > end && (
            <Notice kind="error">Tanggal awal harus sebelum atau sama dengan tanggal akhir.</Notice>
          )}

          <div className="metrics metrics-4">
            <div>
              <small>TANGGAL DITANDAI</small>
              <strong>{summary.tanggal_ditandai}</strong>
              <span>minimal 1 saham ({summary.baris_ditandai} baris)</span>
            </div>
            <div>
              <small>PERISTIWA PASAR LUAS</small>
              <strong>{summary.peristiwa_luas}</strong>
              <span>tanggal dengan ≥ 3 saham bersamaan</span>
            </div>
            <div>
              <small>BERTEPATAN MSCI</small>
              <strong>{summary.tanggal_msci}</strong>
              <span>tanggal ({summary.baris_msci} dari {summary.baris_ditandai} baris)</span>
            </div>
            <div>
              <small>SETELAH LIBUR PANJANG</small>
              <strong>{summary.tanggal_libur}</strong>
              <span>tanggal ({summary.baris_libur} baris ditandai)</span>
            </div>
          </div>

          <Notice>
            Peristiwa pasar luas berarti banyak saham tidak biasa pada hari yang sama. Penyebabnya perlu ditelusuri;
            label MSCI dan libur hanya penanda tanggal yang diketahui.
          </Notice>

          <div className="card">
            <div className="chart-head">
              <div>
                <h3>Kalender intensitas anomali harian</h3>
                <p>
                  Setiap kotak adalah satu hari bursa. Klik salah satu kotak tanggal untuk melihat daftar saham yang
                  ditandai.
                </p>
              </div>
              <div className="hm-legend" aria-label="Legenda warna kalender">
                <span><i className="hm-swatch hm-0" /> 0</span>
                <span><i className="hm-swatch hm-1" /> 1</span>
                <span><i className="hm-swatch hm-2" /> 2</span>
                <span><i className="hm-swatch hm-3" /> 3</span>
                <span><i className="hm-swatch hm-4" /> 4–5 saham</span>
                <span><i className="hm-swatch hm-0 hm-msci-sample" /> MSCI</span>
                <span><i className="hm-swatch hm-0 hm-hol-sample" /> Libur panjang</span>
              </div>
            </div>

            {activeDay && (
              <div className="hm-inspector">
                <div className="hm-inspector-head">
                  <div>
                    <strong>{activeDay.date}</strong>
                    <span className="hm-inspector-sub">
                      {activeDay.n_ditandai} saham ditandai
                      {activeDay.n_kedua_model > 0 ? ` (${activeDay.n_kedua_model} disepakati IF & LOF)` : ''}
                    </span>
                  </div>
                  <div className="hm-inspector-tags">
                    {activeDay.peristiwa.map((p) => (
                      <span key={p} className="event-tag">
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
                {activeDay.saham.length === 0 ? (
                  <p className="hm-inspector-empty">Tidak ada saham LQ45 yang ditandai pada tanggal ini.</p>
                ) : (
                  <div className="hm-stock-pills">
                    {activeDay.saham.map((s) => (
                      <button
                        key={s.ticker}
                        type="button"
                        className="hm-stock-btn"
                        onClick={() => onJumpToHistory?.(s.ticker, activeDay.date)}
                        title={`Buka Riwayat ${s.ticker} sekitar ${activeDay.date}`}
                      >
                        <b>{s.ticker}</b>
                        <StatusBadge value={s.status} />
                        <span>Lihat →</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="hm-months">
              {months.map((m) => (
                <div key={m.key} className="hm-month">
                  <div className="hm-month-label">{m.label}</div>
                  <div className="hm-cells">
                    {m.days.map((d) => {
                      const isMsci = d.peristiwa.includes('Rebalancing MSCI');
                      const isHoliday = d.peristiwa.includes('Hari pertama setelah libur panjang');
                      const isSelected = activeDay?.date === d.date;
                      const tip = `${d.date}: ${d.n_ditandai} saham${d.peristiwa.length ? ` · ${d.peristiwa.join(', ')}` : ''}`;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          title={tip}
                          aria-label={tip}
                          className={
                            'hm-cell ' +
                            heatClass(d.n_ditandai) +
                            (isMsci ? ' hm-msci' : '') +
                            (isHoliday ? ' hm-hol' : '') +
                            (isSelected ? ' hm-selected' : '')
                          }
                          onClick={() => setActiveDay(d)}
                        >
                          {Number(d.date.slice(8))}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="sectionhead">
            <div>
              <h3>
                Tanggal dengan ≥ 2 saham ditandai <em>({multiStockRows.length} tanggal)</em>
              </h3>
              <p>Klik salah satu baris untuk membuka saham pertama pada tanggal tersebut di Tab Riwayat.</p>
            </div>
            <button
              className="secondary"
              disabled={!exportRows.length}
              onClick={() => download(exportRows, 'peristiwa_pasar_lq45.csv')}
            >
              Unduh CSV
            </button>
          </div>

          <Table
            rows={multiStockRows}
            columns={['date', 'n_ditandai', 'saham_teks', 'skala_label', 'peristiwa_teks']}
            emptyText="Tidak ada tanggal dengan minimal 2 saham ditandai pada rentang ini."
            selectedDate={activeDay?.date}
            onRowClick={(row) => {
              setActiveDay(row._raw);
              const firstTicker = row._raw?.saham?.[0]?.ticker;
              if (firstTicker && onJumpToHistory) {
                onJumpToHistory(firstTicker, row.date);
              }
            }}
          />
        </>
      )}
    </>
  );
}
