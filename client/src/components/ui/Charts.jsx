import React from 'react';

export const COLORS = { available: '#146C43', reserved: '#C49A45', rented: '#0B5ED7', sold: '#B02A37', pending: '#C49A45', approved: '#146C43', rejected: '#B02A37', navy: '#101F35', gold: '#C49A45', client: '#0B5ED7', agent: '#C49A45', admin: '#101F35', accepted: '#146C43', declined: '#B02A37' };

/** Donut chart with total in the middle and a legend. data: [{ label, value, color }] */
export function DonutChart({ data, total, ariaLabel }) {
  const sum = data.reduce((a, d) => a + d.value, 0);
  const R = 62; const C = 2 * Math.PI * R;
  let off = 0;
  return (
    <div className="donut-wrap chart">
      <svg viewBox="0 0 170 170" role="img" aria-label={ariaLabel}>
        <circle cx="85" cy="85" r={R} fill="none" stroke="#EEF1F6" strokeWidth="22" />
        {sum > 0 && data.filter((d) => d.value > 0).map((d) => {
          const len = (d.value / sum) * C;
          const el = <circle key={d.label} cx="85" cy="85" r={R} fill="none" stroke={d.color} strokeWidth="22" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 85 85)" />;
          off += len;
          return el;
        })}
        <text x="85" y="93" textAnchor="middle" className="donut-total">{total ?? sum}</text>
      </svg>
      <div className="legend">
        {data.map((d) => <span key={d.label}><i style={{ background: d.color }} />{d.label}: <b style={{ color: 'var(--ink)' }}>{d.value}</b></span>)}
      </div>
    </div>
  );
}

/** Grouped vertical bar chart. data: [{ label, values: { key: n } }], series: [{ key, label, color }] */
export function BarChart({ data, series, ariaLabel }) {
  const W = 480; const H = 220; const pad = { l: 30, r: 8, t: 10, b: 28 };
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d.values[s.key] || 0)));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const iw = W - pad.l - pad.r; const ih = H - pad.t - pad.b;
  const gw = iw / data.length; const bw = Math.min(26, (gw - 10) / series.length);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {[0, 1, 2, 3, 4].map((i) => {
          const y = pad.t + ih - (ih * i) / 4;
          return <g key={i}><line x1={pad.l} x2={W - pad.r} y1={y} y2={y} className="axis" /><text x={pad.l - 6} y={y + 4} textAnchor="end">{Math.round((top * i) / 4)}</text></g>;
        })}
        {data.map((d, gi) => {
          const gx = pad.l + gi * gw + (gw - bw * series.length) / 2;
          return (
            <g key={d.label}>
              {series.map((s, si) => {
                const v = d.values[s.key] || 0; const h = (v / top) * ih;
                return <rect key={s.key} x={gx + si * bw} y={pad.t + ih - h} width={bw - 2} height={h} rx="3" fill={s.color}><title>{`${s.label}: ${v}`}</title></rect>;
              })}
              <text x={pad.l + gi * gw + gw / 2} y={H - 8} textAnchor="middle">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <div className="legend">{series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}</div>
    </div>
  );
}

/** Horizontal share bars. rows: [{ label, value, display }] */
export function HBars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbar">
      {rows.map((r) => (
        <div className="row" key={r.label}>
          <span>{r.label}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <b>{r.display ?? r.value}</b>
        </div>
      ))}
    </div>
  );
}
