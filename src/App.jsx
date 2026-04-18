import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as SeismoAudio from './audio.js';
import { Globe } from './Globe.jsx';
import { InfoPanel, RangeSlider, DualRange, Segmented, Legend } from './UI.jsx';

// Regions (bounding box: [lonMin, lonMax, latMin, latMax])
const REGIONS = {
  all:       { label: 'All',      box: null,                 center: [-140, -10] },
  americas:  { label: 'Americas',         box: [-170, -30, -60, 75], center: [90, -15] },
  europe_af: { label: 'Europe & Africa',  box: [-25, 60, -40, 72],   center: [-15, -15] },
  asia:      { label: 'Asia',             box: [60, 150, -10, 70],   center: [-100, -30] },
  oceania:   { label: 'Pacific / Oceania', box: [110, 240, -50, 30], center: [-170, 0] },
};

const TIME_RANGES = [
  { value: 'hour', label: '1h',  url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson' },
  { value: 'day',  label: '24h', url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson' },
  { value: 'week', label: '7d',  url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson' },
];

function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

function generateFallback() {
  const hotspots = [
    [140, 35, 4], [-120, 38, 3.5], [-70, -30, 4], [90, 25, 3.8], [155, -6, 5],
    [-150, 60, 3.5], [30, 38, 3], [-75, 10, 3.2], [175, -40, 4.5], [60, 30, 3.5],
  ];
  const out = [];
  const now = Date.now();
  for (let i = 0; i < 80; i++) {
    const h = hotspots[i % hotspots.length];
    out.push({
      id: 'fake-' + i,
      mag: Math.max(0.5, h[2] + (Math.random() - 0.7) * 2.5),
      lat: h[1] + (Math.random() - 0.5) * 20,
      lon: h[0] + (Math.random() - 0.5) * 30,
      depth: Math.random() * 80 + 5,
      place: 'Near ' + ['Fiji', 'Alaska', 'Japan', 'Chile', 'Indonesia', 'Turkey'][i % 6],
      time: now - Math.random() * 86400000,
      hash: i * 9973,
    });
  }
  return out;
}

export function App() {
  const [rawQuakes, setRawQuakes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeRange, setTimeRange] = useState('day');
  const [magRange, setMagRange] = useState([1.0, 9.0]);
  const [region, setRegion] = useState('all');
  const [volume, setVolume] = useState(0.7);
  const [reverb, setReverb] = useState(0.4);

  // Center on Pacific Ring of Fire on first load (~140°E, 10°N).
  // d3's geoOrthographic.rotate takes negated [lon, lat], so this looks at +140°E, +10°N.
  const [rotation, setRotation] = useState([-140, -10, 0]);
  const [zoom, setZoom] = useState(1);
  const [hovered, setHovered] = useState(null);
  const [selected, setSelected] = useState(null);
  const [playingIds, setPlayingIds] = useState(new Set());

  const [playMode, setPlayMode] = useState('idle');
  const [dayProgress, setDayProgress] = useState(0);
  const playTimerRef = useRef(null);

  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    function onR() { setViewport({ w: window.innerWidth, h: window.innerHeight }); }
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, []);

  // Unlock audio on first gesture
  useEffect(() => {
    function unlock() { SeismoAudio.init(); SeismoAudio.resume(); }
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Fetch quakes
  useEffect(() => {
    let aborted = false;
    setLoading(true); setError(null);
    const url = TIME_RANGES.find((t) => t.value === timeRange).url;
    fetch(url)
      .then((r) => { if (!r.ok) throw new Error('USGS ' + r.status); return r.json(); })
      .then((data) => {
        if (aborted) return;
        const qs = data.features
          .map((f) => {
            const [lon, lat, depth] = f.geometry.coordinates;
            return {
              id: f.id,
              mag: f.properties.mag ?? 0,
              place: f.properties.place || 'Unknown location',
              time: f.properties.time,
              lon, lat, depth,
              hash: hashString(f.id),
            };
          })
          .filter((q) => typeof q.mag === 'number' && !isNaN(q.mag) && !isNaN(q.lat) && !isNaN(q.lon));
        setRawQuakes(qs);
        setLoading(false);
      })
      .catch((e) => {
        if (aborted) return;
        console.warn('Failed to load USGS feed:', e);
        setRawQuakes(generateFallback());
        setError('Couldn’t reach USGS — showing demo quakes.');
        setLoading(false);
      });
    return () => { aborted = true; };
  }, [timeRange]);

  const quakes = useMemo(() => {
    const box = REGIONS[region].box;
    return rawQuakes.filter((q) => {
      if (q.mag < magRange[0] || q.mag > magRange[1]) return false;
      if (box) {
        const [lonMin, lonMax, latMin, latMax] = box;
        let lon = q.lon;
        if (lonMax > 180 && lon < 0) lon += 360;
        if (lon < lonMin || lon > lonMax) return false;
        if (q.lat < latMin || q.lat > latMax) return false;
      }
      return true;
    });
  }, [rawQuakes, magRange, region]);

  const sortedQuakes = useMemo(() => [...quakes].sort((a, b) => b.mag - a.mag), [quakes]);

  useEffect(() => {
    const c = REGIONS[region].center;
    setRotation([c[0], c[1], 0]);
  }, [region]);

  useEffect(() => { SeismoAudio.setVolume(volume); }, [volume]);
  useEffect(() => { SeismoAudio.setReverb(reverb); }, [reverb]);

  const triggerQuake = useCallback((q) => {
    SeismoAudio.playQuake(q.mag, q.hash);
    setSelected(q);
    setPlayingIds((prev) => { const n = new Set(prev); n.add(q.id); return n; });
    setTimeout(() => {
      setPlayingIds((prev) => { const n = new Set(prev); n.delete(q.id); return n; });
    }, 1500);
  }, []);

  const handleQuakeClick = useCallback((q) => { SeismoAudio.init(); triggerQuake(q); }, [triggerQuake]);

  const lastHoverPlayRef = useRef({ id: null, t: 0 });
  const handleQuakeHover = useCallback((q) => {
    setHovered(q);
    if (!q) return;
    const now = performance.now();
    const last = lastHoverPlayRef.current;
    if (last.id !== q.id || now - last.t > 400) {
      SeismoAudio.init();
      triggerQuake(q);
      lastHoverPlayRef.current = { id: q.id, t: now };
    }
  }, [triggerQuake]);

  // Play modes
  useEffect(() => {
    if (playTimerRef.current) { clearTimeout(playTimerRef.current); playTimerRef.current = null; }
    if (playMode === 'idle' || quakes.length === 0) return;

    if (playMode === 'day') {
      const sorted = [...quakes].sort((a, b) => a.time - b.time);
      const start = sorted[0].time;
      const end = sorted[sorted.length - 1].time;
      const span = Math.max(1, end - start);
      const totalDurationMs = 18000;
      let i = 0;
      const playNext = () => {
        if (i >= sorted.length) { setPlayMode('idle'); setDayProgress(1); return; }
        const q = sorted[i];
        triggerQuake(q);
        setRotation([-q.lon, Math.max(-70, Math.min(70, -q.lat * 0.6)), 0]);
        setDayProgress((q.time - start) / span);
        const nextT = sorted[i + 1] ? sorted[i + 1].time : end;
        const dtMs = ((nextT - q.time) / span) * totalDurationMs;
        i++;
        playTimerRef.current = setTimeout(playNext, Math.max(180, Math.min(1200, dtMs)));
      };
      SeismoAudio.init();
      setDayProgress(0);
      playNext();
    } else if (playMode === 'ambient') {
      const pool = [...quakes];
      const playRandom = () => {
        if (pool.length === 0) { setPlayMode('idle'); return; }
        const weights = pool.map((q) => Math.pow(Math.max(0.5, q.mag), 2));
        const total = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * total;
        let pick = pool[0];
        for (let j = 0; j < pool.length; j++) {
          r -= weights[j];
          if (r <= 0) { pick = pool[j]; break; }
        }
        triggerQuake(pick);
        playTimerRef.current = setTimeout(playRandom, 700 + Math.random() * 1800);
      };
      SeismoAudio.init();
      playRandom();
    }
    return () => { if (playTimerRef.current) clearTimeout(playTimerRef.current); };
  }, [playMode, quakes, triggerQuake]);

  const isMobile = viewport.w <= 820;
  const sidebarW = isMobile ? viewport.w : 340;
  const globeW = isMobile ? viewport.w : viewport.w - sidebarW;
  const globeH = isMobile ? Math.max(viewport.h * 0.5, 280) : viewport.h;

  return (
    <div className="app">
      <div className="bg-wash" />

      <div className="globe-wrap" style={{ width: globeW, height: globeH }}>
        <Globe
          quakes={sortedQuakes}
          rotation={rotation}
          setRotation={setRotation}
          onQuakeClick={handleQuakeClick}
          onQuakeHover={handleQuakeHover}
          hoveredId={hovered?.id}
          playingIds={playingIds}
          selectedQuake={selected}
          zoom={zoom}
          setZoom={setZoom}
          width={globeW}
          height={globeH}
        />

        <div className="zoom-controls">
          <button className="zoom-btn" onClick={() => setZoom((z) => Math.min(6, z * 1.3))} aria-label="Zoom in">+</button>
          <button className="zoom-btn" onClick={() => setZoom((z) => Math.max(0.6, z / 1.3))} aria-label="Zoom out">−</button>
          <button className="zoom-btn small" onClick={() => {
            setZoom(1);
            setRotation([REGIONS[region].center[0], REGIONS[region].center[1], 0]);
          }} aria-label="Reset view">⤢</button>
        </div>

        <div className="brand">
          <div className="brand-mark">
            <svg viewBox="0 0 40 40" width="36" height="36">
              <circle cx="20" cy="20" r="18" fill="#f5d7ae" stroke="#2a2432" strokeWidth="1.2" />
              <path d="M3 22 Q 8 16, 12 22 T 20 22 T 28 22 T 37 22" stroke="#c9665a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
              <circle cx="20" cy="20" r="2.2" fill="#2a2432" />
            </svg>
          </div>
          <div className="brand-text">
            <div className="brand-name">Seismophone</div>
            <div className="brand-tag">a tiny instrument for the restless earth</div>
          </div>
        </div>

        <Legend />

        <div className="play-bar">
          <button
            className={'play-btn ' + (playMode === 'day' ? 'active' : '')}
            onClick={() => { SeismoAudio.init(); setPlayMode(playMode === 'day' ? 'idle' : 'day'); }}
          >
            <PlaySweepIcon /> <span style={{ whiteSpace: 'nowrap' }}>Play the {timeRange === 'hour' ? 'hour' : timeRange === 'day' ? 'day' : 'week'}</span>
            {playMode === 'day' && (
              <span className="progress"><span style={{ width: dayProgress * 100 + '%' }} /></span>
            )}
          </button>
          <button
            className={'play-btn ' + (playMode === 'ambient' ? 'active' : '')}
            onClick={() => { SeismoAudio.init(); setPlayMode(playMode === 'ambient' ? 'idle' : 'ambient'); }}
          >
            <AmbientIcon /> <span>Ambient</span>
          </button>
          <div className="count-badge">{quakes.length} quakes</div>
        </div>

        {loading && <div className="loading">listening for the earth…</div>}
        {error && !loading && <div className="error-note">{error}</div>}
      </div>

      <aside className="sidebar" style={{ width: sidebarW }}>
        <InfoPanel quake={selected} hovered={hovered} />

        <div className="panel controls">
          <div className="panel-title small">Time window</div>
          <Segmented
            options={[
              { value: 'hour', label: 'Last hour' },
              { value: 'day',  label: 'Last 24h' },
              { value: 'week', label: 'Last 7 days' },
            ]}
            value={timeRange}
            onChange={setTimeRange}
          />

          <div className="panel-title small" style={{ marginTop: 18 }}>Region</div>
          <Segmented
            options={Object.entries(REGIONS).map(([k, v]) => ({ value: k, label: v.label }))}
            value={region}
            onChange={setRegion}
          />

          <div style={{ marginTop: 18 }}>
            <DualRange
              label="Magnitude"
              min={0} max={9} step={0.1}
              values={magRange}
              onChange={setMagRange}
              format={(v) => v.toFixed(1)}
            />
          </div>

          <div className="divider" />

          <RangeSlider
            label="Volume"
            min={0} max={1} step={0.01} value={volume} onChange={setVolume}
            format={(v) => Math.round(v * 100) + '%'}
            color="#8a9a6b"
          />
          <RangeSlider
            label="Reverb / Ambience"
            min={0} max={1} step={0.01} value={reverb} onChange={setReverb}
            format={(v) => Math.round(v * 100) + '%'}
            color="#d9a14a"
          />
        </div>

        <div className="foot">
          <span>data · <a href="https://earthquake.usgs.gov/earthquakes/feed/" target="_blank" rel="noopener">USGS</a></span>
          <span>pentatonic · A minor</span>
        </div>
      </aside>
    </div>
  );
}

function PlaySweepIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M4 10 Q 7 4, 10 10 T 16 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="17" cy="10" r="1.6" fill="currentColor" />
    </svg>
  );
}
function AmbientIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="2" fill="currentColor" />
      <circle cx="10" cy="10" r="5" stroke="currentColor" strokeWidth="1.2" opacity="0.7" />
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1" opacity="0.35" />
    </svg>
  );
}
