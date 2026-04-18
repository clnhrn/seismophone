// Painterly pastel globe with orthographic projection.
// Uses d3-geo for math, renders to SVG so quakes can be interactive DOM elements.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoOrthographic, geoPath, geoGraticule } from 'd3-geo';
import { loadWorld } from './world.js';

function magRadius(m) {
  return 1.5 + Math.pow(Math.max(0, m), 1.35) * 0.95;
}
function magColor(m) {
  if (m >= 6) return '#8b2d2a';
  if (m >= 5) return '#c9665a';
  if (m >= 4) return '#d9884a';
  if (m >= 3) return '#d9a14a';
  if (m >= 2) return '#b69d5e';
  return '#8a9a6b';
}

export function Globe({
  quakes, rotation, setRotation, onQuakeClick, onQuakeHover, hoveredId,
  playingIds, width, height, selectedQuake, zoom, setZoom,
}) {
  const [world, setWorld] = useState(null);
  const dragRef = useRef({ active: false, x: 0, y: 0, r0: [0, 0] });
  const svgRef = useRef(null);

  useEffect(() => {
    loadWorld().then(setWorld).catch((e) => console.warn('[seismophone] world load failed', e));
  }, []);

  const radius = Math.min(width, height) * 0.42 * zoom;
  const cx = width / 2;
  const cy = height / 2;

  const projection = useMemo(
    () => geoOrthographic().scale(radius).translate([cx, cy]).rotate(rotation).clipAngle(90),
    [rotation, radius, cx, cy]
  );
  const pathGen = useMemo(() => geoPath(projection), [projection]);

  const landPath = useMemo(() => (world ? pathGen(world) || '' : ''), [world, pathGen]);
  const graticulePath = useMemo(() => pathGen(geoGraticule().step([20, 20])()) || '', [pathGen]);

  // Project quakes; hide ones on the far hemisphere.
  // The view center in lon/lat is the negated rotation.
  const projectedQuakes = useMemo(() => {
    const centerLon = -rotation[0] * Math.PI / 180;
    const centerLat = -rotation[1] * Math.PI / 180;
    return quakes
      .map((q) => {
        const qLon = q.lon * Math.PI / 180;
        const qLat = q.lat * Math.PI / 180;
        const cosDist =
          Math.sin(centerLat) * Math.sin(qLat) +
          Math.cos(centerLat) * Math.cos(qLat) * Math.cos(qLon - centerLon);
        if (cosDist <= 0.005) return null; // far hemisphere
        const p = projection([q.lon, q.lat]);
        if (!p || isNaN(p[0])) return null;
        return { ...q, x: p[0], y: p[1] };
      })
      .filter(Boolean);
  }, [quakes, projection, rotation]);

  // --- Drag to rotate (uses window listeners so child clicks still fire) ---
  function onPointerDown(e) {
    dragRef.current = {
      active: true, moved: false, x: e.clientX, y: e.clientY, r0: [...rotation],
    };
    const move = (ev) => {
      const dx = ev.clientX - dragRef.current.x;
      const dy = ev.clientY - dragRef.current.y;
      if (!dragRef.current.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
        dragRef.current.moved = true;
      }
      if (!dragRef.current.moved) return;
      const sens = 0.4;
      setRotation([
        dragRef.current.r0[0] + dx * sens,
        Math.max(-85, Math.min(85, dragRef.current.r0[1] - dy * sens)),
        0,
      ]);
    };
    const up = () => {
      dragRef.current.active = false;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  // Wheel to zoom
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      setZoom((z) => Math.max(0.6, Math.min(6, z * factor)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setZoom]);

  // Pinch to zoom
  const pinchRef = useRef(null);
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchRef.current = { dist: Math.hypot(dx, dy), zoom: undefined };
        setZoom((z) => { pinchRef.current.zoom = z; return z; });
      }
    };
    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const scale = dist / pinchRef.current.dist;
        setZoom(Math.max(0.6, Math.min(6, pinchRef.current.zoom * scale)));
      }
    };
    const onTouchEnd = () => { pinchRef.current = null; };
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [setZoom]);

  return (
    <svg
      ref={svgRef}
      width={width}
      height={height}
      onPointerDown={onPointerDown}
      style={{ touchAction: 'none', cursor: 'grab', display: 'block' }}
    >
      <defs>
        <radialGradient id="ocean" cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#cfdfe6" />
          <stop offset="65%" stopColor="#a9c4d0" />
          <stop offset="100%" stopColor="#7a9ba9" />
        </radialGradient>
        <linearGradient id="land" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f5d7ae" />
          <stop offset="100%" stopColor="#e6b98b" />
        </linearGradient>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%">
          <stop offset="70%" stopColor="rgba(255, 230, 200, 0)" />
          <stop offset="90%" stopColor="rgba(201, 102, 90, 0.18)" />
          <stop offset="100%" stopColor="rgba(201, 102, 90, 0)" />
        </radialGradient>
        <radialGradient id="specular" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.35)" />
          <stop offset="55%" stopColor="rgba(255,255,255,0.12)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
        <clipPath id="globeClip">
          <circle cx={cx} cy={cy} r={radius} />
        </clipPath>
      </defs>

      <ellipse cx={cx} cy={cy + radius + 18} rx={radius * 0.85} ry={radius * 0.08} fill="rgba(42, 36, 50, 0.18)" />
      <circle cx={cx} cy={cy} r={radius * 1.12} fill="url(#halo)" />
      <circle cx={cx} cy={cy} r={radius} fill="url(#ocean)" />

      <g clipPath="url(#globeClip)">
        <path d={graticulePath} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.6" />
        {landPath && (
          <>
            <path d={landPath} fill="rgba(42,36,50,0.12)" transform="translate(1.5, 2)" />
            <path d={landPath} fill="url(#land)" stroke="#b8875a" strokeWidth="0.4" strokeLinejoin="round" />
          </>
        )}
        <ellipse
          cx={cx - radius * 0.32}
          cy={cy - radius * 0.38}
          rx={radius * 0.5}
          ry={radius * 0.3}
          fill="url(#specular)"
        />

        {projectedQuakes.map((q) => {
          const r = magRadius(q.mag);
          const isHovered = hoveredId === q.id;
          const isSelected = selectedQuake && selectedQuake.id === q.id;
          const isPlaying = playingIds.has(q.id);
          return (
            <g
              key={q.id}
              transform={`translate(${q.x}, ${q.y})`}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => onQuakeHover(q)}
              onMouseLeave={() => onQuakeHover(null)}
              onClick={(e) => { e.stopPropagation(); onQuakeClick(q); }}
            >
              {isPlaying && <RippleRing radius={r} color={magColor(q.mag)} />}
              <circle r={r * 1.6} fill={magColor(q.mag)} opacity="0.22" />
              <circle r={r} fill={magColor(q.mag)} stroke="#fff8ea" strokeWidth={isSelected ? 1.5 : 0.8} opacity="0.95" />
              {(isHovered || isSelected) && (
                <circle r={r + 3} fill="none" stroke="#2a2432" strokeWidth="1" opacity="0.5" strokeDasharray="2 2" />
              )}
            </g>
          );
        })}
      </g>

      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(42,36,50,0.25)" strokeWidth="1" />
    </svg>
  );
}

function RippleRing({ radius, color }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    let start = performance.now();
    let raf;
    const dur = 1400;
    function tick(now) {
      const elapsed = now - start;
      const p = Math.min(1, elapsed / dur);
      setT(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const r = radius + t * 60;
  const op = (1 - t) * 0.7;
  return (
    <>
      <circle r={r} fill="none" stroke={color} strokeWidth={2 * (1 - t) + 0.5} opacity={op} />
      <circle r={r * 0.6} fill="none" stroke={color} strokeWidth={1.5 * (1 - t) + 0.3} opacity={op * 0.6} />
    </>
  );
}

export { magColor };
