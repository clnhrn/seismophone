// Fetches the world atlas TopoJSON from jsDelivr CDN, with a bundled
// low-resolution fallback (shipped in /public) so the globe renders even
// if the CDN is down.

import { feature } from 'topojson-client';

const CDN_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json';
const FALLBACK_URL = `${import.meta.env.BASE_URL}land-110m.json`;

let cache = null;

export async function loadWorld() {
  if (cache) return cache;

  // Try CDN first (with a 5s timeout so we don't hang forever)
  try {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(CDN_URL, { signal: ctrl.signal });
    clearTimeout(timeout);
    if (!r.ok) throw new Error('CDN ' + r.status);
    const topo = await r.json();
    cache = feature(topo, topo.objects.land);
    return cache;
  } catch (e) {
    console.warn('[seismophone] World atlas CDN failed, falling back to bundled copy:', e?.message || e);
  }

  // Bundled fallback
  const r = await fetch(FALLBACK_URL);
  if (!r.ok) throw new Error('Fallback world atlas missing: ' + r.status);
  const topo = await r.json();
  cache = feature(topo, topo.objects.land);
  return cache;
}
