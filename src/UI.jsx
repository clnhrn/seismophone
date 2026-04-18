import React from 'react';

export function timeAgo(t) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export function magWord(m) {
  if (m >= 7) return 'Major';
  if (m >= 6) return 'Strong';
  if (m >= 5) return 'Moderate';
  if (m >= 4) return 'Light';
  if (m >= 3) return 'Minor';
  if (m >= 2) return 'Small';
  return 'Micro';
}

export function magColorHex(m) {
  if (m >= 6) return '#8b2d2a';
  if (m >= 5) return '#c9665a';
  if (m >= 4) return '#d9884a';
  if (m >= 3) return '#d9a14a';
  if (m >= 2) return '#b69d5e';
  return '#8a9a6b';
}

export function InfoPanel({ quake, hovered }) {
  const q = quake || hovered;
  if (!q) {
    return (
      <div className="panel info-panel empty">
        <div className="panel-title">Seismophone</div>
        <div className="panel-sub">Hover a dot to hear the earth sing.</div>
        <div className="hint">Drag the globe to rotate · Hover plays a tone</div>
      </div>
    );
  }
  const d = new Date(q.time);
  const fmt = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false };
  const tzShort = d.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ').slice(-1)[0];
  const dateStr = d.toLocaleString('en-US', fmt);
  const utcStr = d.toLocaleString('en-US', { ...fmt, timeZone: 'UTC' });
  const ago = timeAgo(q.time);
  return (
    <div className="panel info-panel">
      <div className="mag-row">
        <div className="mag-num" style={{ color: magColorHex(q.mag) }}>{q.mag.toFixed(1)}</div>
        <div className="mag-label">
          <div className="mag-word">{magWord(q.mag)}</div>
          <div className="mag-unit">magnitude</div>
        </div>
      </div>
      <div className="place">{q.place}</div>
      <div className="stats">
        <div className="stat"><div className="stat-k">Depth</div><div className="stat-v">{q.depth.toFixed(1)} km</div></div>
        <div className="stat"><div className="stat-k">When</div><div className="stat-v">{ago}</div></div>
        <div className="stat stat-wide">
          <div className="stat-k">Coordinates</div>
          <div className="stat-v">{q.lat.toFixed(2)}°, {q.lon.toFixed(2)}°</div>
        </div>
      </div>
      <div className="time-row">
        <div>{dateStr} <span className="tz-local-tag">{tzShort}</span></div>
        <div className="utc-row">{utcStr} <span className="tz-local-tag">UTC</span></div>
      </div>
    </div>
  );
}

export function RangeSlider({ label, min, max, step, value, onChange, format, color = '#c9665a' }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      <div className="slider-top">
        <span className="slider-label">{label}</span>
        <span className="slider-value">{format ? format(value) : value}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        style={{ '--pct': pct + '%', '--thumb': color }}
      />
    </div>
  );
}

export function DualRange({ label, min, max, step, values, onChange, format, color = '#c9665a' }) {
  const [lo, hi] = values;
  const loPct = ((lo - min) / (max - min)) * 100;
  const hiPct = ((hi - min) / (max - min)) * 100;
  return (
    <div className="slider dual">
      <div className="slider-top">
        <span className="slider-label">{label}</span>
        <span className="slider-value">{format ? `${format(lo)} – ${format(hi)}` : `${lo} – ${hi}`}</span>
      </div>
      <div className="dual-track">
        <div className="dual-fill" style={{ left: loPct + '%', right: 100 - hiPct + '%', background: color }} />
        <input
          type="range" min={min} max={max} step={step} value={lo}
          onChange={(e) => onChange([Math.min(parseFloat(e.target.value), hi - step), hi])}
          style={{ '--thumb': color }}
        />
        <input
          type="range" min={min} max={max} step={step} value={hi}
          onChange={(e) => onChange([lo, Math.max(parseFloat(e.target.value), lo + step)])}
          style={{ '--thumb': color }}
        />
      </div>
    </div>
  );
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented-wrap">
      {label && <div className="slider-label" style={{ marginBottom: 6 }}>{label}</div>}
      <div className="segmented">
        {options.map((o) => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={'seg-btn ' + (value === o.value ? 'active' : '')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Legend() {
  const tiers = [
    { label: '<2', color: '#8a9a6b' },
    { label: '2–3', color: '#b69d5e' },
    { label: '3–4', color: '#d9a14a' },
    { label: '4–5', color: '#d9884a' },
    { label: '5–6', color: '#c9665a' },
    { label: '6+', color: '#8b2d2a' },
  ];
  return (
    <div className="legend">
      <div className="legend-title">magnitude</div>
      <div className="legend-row">
        {tiers.map((t) => (
          <div className="legend-item" key={t.label}>
            <span className="legend-dot" style={{ background: t.color }} />
            <span className="legend-lbl">{t.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
