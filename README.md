# Seismophone

A tiny instrument for the restless earth — play live USGS earthquakes as bell tones on a pastel painterly globe.

[Live demo](https://clnhrn.github.io/seismophone/)

## Features

- Real-time earthquake data from the [USGS GeoJSON feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) (past hour, day, or week)
- Interactive SVG globe with drag-to-rotate and scroll-to-zoom
- FM bell synth — magnitude maps to pitch (A minor pentatonic), sustain, amplitude, and brightness; quakes >= M4.5 get a sub-octave thump
- Three play modes: **Play the Hour**, **Play the Day**, and **Play the Week** — chronological sweeps through each time window
- Filter by magnitude range and geographic region
- Falls back to generated demo data if USGS is unreachable

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:5173/seismophone/> (the path matches the `base` in `vite.config.js`).

### World atlas fallback

The app loads its world map from the jsDelivr CDN. A bundled copy at `public/land-110m.json` is used as a fallback if the CDN is unreachable. Download it once:

```bash
curl -o public/land-110m.json \
  https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json
```

It's ~100 KB — commit it so the offline fallback works.

## Building for production

```bash
npm run build     # outputs to ./dist
npm run preview   # preview the production build locally
```

## Deploying to GitHub Pages

1. Create a GitHub repo named `seismophone` and push to `main`.
2. Go to **Settings > Pages** and set **Source: GitHub Actions**.
3. Push to `main` — the included workflow (`.github/workflows/deploy.yml`) builds and deploys automatically.

### Changing the repo name or using a custom domain

Update `base` in `vite.config.js` to match where the site is served:

| Setup | `base` value |
|-------|-------------|
| `https://<you>.github.io/my-app/` | `'/my-app/'` |
| Root user site or custom domain | `'/'` |

## Architecture

| File | Role |
|------|------|
| `src/App.jsx` | Main component — state, data fetching, play modes, filters |
| `src/Globe.jsx` | SVG orthographic globe via `d3-geo` with drag/zoom |
| `src/audio.js` | WebAudio FM synth with convolver reverb |
| `src/UI.jsx` | Presentational components (panels, sliders, legend) and utilities |
| `src/world.js` | Loads TopoJSON world atlas (CDN with bundled fallback) |

---

© 2026 clnhrn. All rights reserved.