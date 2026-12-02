// A real place as a region for the sim (#395): its roads from OpenStreetMap and its ground from an elevation map, as the
// files public/sim/region-data.js reads (the same roads, junctions, heights and limits as an invented region's).
//
//   node scripts/regions/import-osm.mjs --pbf romania-latest.osm.pbf --dem <dir of Copernicus GLO-30 tiles>
//        --name cluj --title "Cluj-Napoca" --center 46.76972,23.58972 [--km 100] [--out public/regions]
//
// Sources (download them first; neither goes in git):
// - OpenStreetMap: an extract from Geofabrik (https://download.geofabrik.de/europe/romania.html), © OpenStreetMap
//   contributors, ODbL: the region's files keep the attribution.
// - Copernicus DEM GLO-30 (https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N46_00_E023_00_DEM/...):
//   the 1° tiles the region touches, named cop_N46_00_E023.tif in --dem. © DLR e.V. 2010-2014 and © Airbus Defence and
//   Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA.
//
// What it does:
// - The ground: the elevation map sampled every 25 m over the region (x east, north -z, metres from the centre, as the
//   sim's world; an equirectangular projection about the centre), opened (the least over ±75 m, then the most: it is a
//   surface model, with buildings and trees, and a road rides on the ground, not on the roofs), smoothed, kept every
//   50 m in quarter metres above the centre's height (int16, each row as differences), gzipped: terrain.bin.gz.
// - The roads: highway= motorway, trunk, primary, secondary, tertiary (and their links), unclassified, residential and
//   living_street (no tracks, service roads or paths; no tunnels), cut at every node two roads share (a junction), each
//   piece an edge: its class, one way or both, lanes, the limit (maxspeed, else Romania's: 50 in a place, 90 outside, 100
//   on a trunk road, 130 on a motorway), its name, a bridge or not, its points (metres, a decimetre's precision).
// - The places: city, town and village nodes with a name, for the map and the limits (their size by their kind).
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { readTiff, readPbf } from './geo.mjs';

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; };
const pbf = arg('pbf'), demDir = arg('dem'), name = arg('name'), title = arg('title') || name, km = +(arg('km') || 100), outDir = join(arg('out') || 'public/regions', name || '');
const [lat0, lon0] = (arg('center') || '').split(',').map(Number);
if (!pbf || !demDir || !name || !Number.isFinite(lat0) || !Number.isFinite(lon0)) { console.error('usage: --pbf <file> --dem <dir> --name <key> --center <lat,lon> [--title, --km, --out]'); process.exit(1); }
const half = km * 500, MY = 110574, MX = 111320 * Math.cos(lat0 * Math.PI / 180);
const toXZ = (lat, lon) => [(lon - lon0) * MX, -(lat - lat0) * MY];
const toLL = (x, z) => [lat0 - z / MY, lon0 + x / MX];
const dLat = half / MY, dLon = half / MX;
const box = { s: lat0 - dLat - 0.01, n: lat0 + dLat + 0.01, w: lon0 - dLon - 0.01, e: lon0 + dLon + 0.01 };
const log = (...a) => console.log(`[${(performance.now() / 1000).toFixed(1)} s]`, ...a);

// ---------- the ground ----------
const tiles = new Map();
const tileOf = (lat, lon) => {
  const la = Math.floor(lat), lo = Math.floor(lon), k = `N${String(la).padStart(2, '0')}_00_E${String(lo).padStart(3, '0')}`;
  if (!tiles.has(k)) { const p = join(demDir, `cop_${k}.tif`); if (!existsSync(p)) throw new Error('missing ' + p); tiles.set(k, readTiff(p)); log('dem', k); }
  return tiles.get(k);
};
const dsm = (lat, lon) => {
  const T = tileOf(lat, lon), c = (lon - T.lon0) / T.dlon - 0.5, r = (T.lat0 - lat) / T.dlat - 0.5;
  const c0 = Math.max(0, Math.min(T.w - 2, Math.floor(c))), r0 = Math.max(0, Math.min(T.h - 2, Math.floor(r))), fc = Math.min(1, Math.max(0, c - c0)), fr = Math.min(1, Math.max(0, r - r0));
  return (T.at(c0, r0) * (1 - fc) + T.at(c0 + 1, r0) * fc) * (1 - fr) + (T.at(c0, r0 + 1) * (1 - fc) + T.at(c0 + 1, r0 + 1) * fc) * fr;
};
const FINE = 25, NF = Math.round(2 * half / FINE) + 1;
let G = new Float32Array(NF * NF);
for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) { const [la, lo] = toLL(-half + i * FINE, -half + j * FINE); G[j * NF + i] = dsm(la, lo); }
log('sampled', NF, '×', NF);
// opening: the least over ±R cells, then the most (separable), then a smoothing (a 5-cell binomial, twice)
const pass = (A, r, f, along) => {
  const B = new Float32Array(A.length);
  for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
    let v = A[j * NF + i];
    for (let d = -r; d <= r; d++) { const ii = along ? i + d : i, jj = along ? j : j + d; if (ii < 0 || jj < 0 || ii >= NF || jj >= NF) continue; v = f(v, A[jj * NF + ii]); }
    B[j * NF + i] = v;
  }
  return B;
};
const R_OPEN = 3;
G = pass(pass(G, R_OPEN, Math.min, true), R_OPEN, Math.min, false);
G = pass(pass(G, R_OPEN, Math.max, true), R_OPEN, Math.max, false);
const blur = (A, along) => {
  const B = new Float32Array(A.length), w = [1, 4, 6, 4, 1];
  for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
    let s = 0, n = 0;
    for (let d = -2; d <= 2; d++) { const ii = along ? i + d : i, jj = along ? j : j + d; if (ii < 0 || jj < 0 || ii >= NF || jj >= NF) continue; s += w[d + 2] * A[jj * NF + ii]; n += w[d + 2]; }
    B[j * NF + i] = s / n;
  }
  return B;
};
for (let k = 0; k < 2; k++) G = blur(blur(G, true), false);
const h0 = G[Math.floor(NF / 2) * NF + Math.floor(NF / 2)];
const STEP = 50, NS = Math.round(2 * half / STEP) + 1, ratio = STEP / FINE, terr = new Int16Array(NS * NS);
for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) terr[j * NS + i] = Math.round((G[j * ratio * NF + i * ratio] - h0) * 4);
const enc = new Int16Array(terr.length);
for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) enc[j * NS + i] = i ? terr[j * NS + i] - terr[j * NS + i - 1] : terr[j * NS + i];
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'terrain.bin.gz'), gzipSync(Buffer.from(enc.buffer), { level: 9 }));
log('terrain', NS, '×', NS, 'every', STEP, 'm; the centre at', h0.toFixed(1), 'm');
const ground = (x, z) => {                                              // (the opened ground, metres above the centre)
  const fi = (x + half) / FINE, fj = (z + half) / FINE, i = Math.max(0, Math.min(NF - 2, Math.floor(fi))), j = Math.max(0, Math.min(NF - 2, Math.floor(fj))), a = fi - i, b = fj - j;
  return (G[j * NF + i] * (1 - a) + G[j * NF + i + 1] * a) * (1 - b) + (G[(j + 1) * NF + i] * (1 - a) + G[(j + 1) * NF + i + 1] * a) * b - h0;
};

// ---------- the roads ----------
const KEEP = { motorway: 'motorway', motorway_link: 'ramp', trunk: 'main', trunk_link: 'ramp', primary: 'main', primary_link: 'ramp', secondary: 'main', secondary_link: 'ramp', tertiary: 'main', tertiary_link: 'ramp', unclassified: 'local', residential: 'local', living_street: 'local' };
const nodes = new Map(), places = [], ways = [];
readPbf(pbf, B => {
  B.nodes((id, lat, lon, tags) => {
    if (lat < box.s || lat > box.n || lon < box.w || lon > box.e) return;
    nodes.set(id, [lat, lon]);
    if (tags?.place && tags.name && ['city', 'town', 'village'].includes(tags.place)) places.push({ id, lat, lon, kind: tags.place, name: tags.name, pop: +tags.population || 0 });
  });
  B.ways((id, tags, refs) => {
    const hw = tags.highway; if (!KEEP[hw] || tags.tunnel === 'yes' || tags.area === 'yes' || tags.access === 'no' || tags.access === 'private') return;
    ways.push({ id, tags, refs });
  });
});
log('osm: nodes in the box', nodes.size, 'roads', ways.length, 'places', places.length);
// each way's runs of nodes inside the region
const inside = id => { const p = nodes.get(id); if (!p) return false; const [x, z] = toXZ(p[0], p[1]); return Math.abs(x) < half - 30 && Math.abs(z) < half - 30; };
const runs = [];
for (const w of ways) { let r = []; for (const id of w.refs) { if (inside(id)) r.push(id); else { if (r.length > 1) runs.push({ w, refs: r }); r = []; } } if (r.length > 1) runs.push({ w, refs: r }); }
// junctions: nodes used more than once (by two runs, or twice by one), and every run's ends
const uses = new Map();
for (const r of runs) for (const id of r.refs) uses.set(id, (uses.get(id) || 0) + 1);
for (const r of runs) for (const id of [r.refs[0], r.refs.at(-1)]) uses.set(id, Math.max(uses.get(id), 1) + 0.5);
const isJ = id => uses.get(id) >= 2;
const places2 = places.map(p => { const [x, z] = toXZ(p.lat, p.lon); return { ...p, x, z, radius: p.kind === 'city' ? 4500 : p.kind === 'town' ? 1500 : 650 }; }).filter(p => Math.abs(p.x) < half && Math.abs(p.z) < half);
const inPlace = (x, z) => places2.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < p.radius ** 2);
const speed = (tags, cls, x, z) => {
  const m = String(tags.maxspeed || ''), v = parseInt(m, 10);
  if (v > 0 && v <= 150) return /mph/.test(m) ? Math.round(v * 1.609) : v;
  if (/urban/.test(m)) return 50; if (/rural/.test(m)) return cls === 'motorway' ? 130 : 90;
  if (cls === 'motorway') return 130;
  if (inPlace(x, z)) return 50;
  return tags.highway.startsWith('trunk') ? 100 : cls === 'ramp' ? 60 : cls === 'local' ? 50 : 90;
};
const edges = [];
let dropped = 0;
for (const r of runs) {
  let cur = [r.refs[0]];
  for (let k = 1; k < r.refs.length; k++) {
    cur.push(r.refs[k]);
    if (isJ(r.refs[k]) || k === r.refs.length - 1) {
      // its points, without repeats; a decimetre's precision
      const pts = [];
      for (const id of cur) { const p = nodes.get(id), [x, z] = toXZ(p[0], p[1]); if (!pts.length || Math.hypot(x - pts.at(-1)[0], z - pts.at(-1)[1]) > 0.5) pts.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10]); }
      if (pts.length < 2) { dropped++; cur = [r.refs[k]]; continue; }
      const t = r.w.tags, cls = KEEP[t.highway], oneway = t.oneway === 'yes' || t.oneway === '1' || t.highway === 'motorway' || t.junction === 'roundabout' ? 1 : t.oneway === '-1' ? -1 : 0;
      const mid = pts[Math.floor(pts.length / 2)], lanes = Math.max(1, Math.min(6, parseInt(t.lanes, 10) || (oneway ? (cls === 'motorway' ? 2 : 1) : 2)));
      const e = { id: edges.length, w: r.w.id, cls, hw: t.highway, oneway: oneway === -1 ? 1 : oneway, lanes, lim: speed(t, cls, mid[0], mid[1]),
        name: t.name || null, ref: t.ref || null, bridge: t.bridge && t.bridge !== 'no' ? 1 : 0,
        a: isJ(cur[0]) ? cur[0] : null, b: isJ(cur.at(-1)) ? cur.at(-1) : null, pts: oneway === -1 ? pts.reverse() : pts };
      if (oneway === -1) [e.a, e.b] = [e.b, e.a];
      edges.push(e);
      cur = [r.refs[k]];
    }
  }
}
log('edges', edges.length, 'dropped', dropped);
// junction ids small: 0..n-1, each with its height (the opened ground, averaged over 40 m round it)
const jIndex = new Map(), jH = [];
for (const e of edges) for (const k of ['a', 'b']) {
  if (e[k] == null) continue;
  if (!jIndex.has(e[k])) { const p = nodes.get(e[k]), [x, z] = toXZ(p[0], p[1]); let h = 0; for (let q = 0; q < 9; q++) { const a = q * Math.PI / 4; h += ground(x + (q ? 40 * Math.sin(a) : 0), z + (q ? 40 * Math.cos(a) : 0)); } jIndex.set(e[k], jIndex.size); jH.push(Math.round(h / 9 * 100) / 100); }
  e[k] = jIndex.get(e[k]);
}
const roads = {
  kind: 'carsim-region', name, title, km, center: [lat0, lon0], h0: Math.round(h0 * 10) / 10, projection: 'equirectangular about the centre: x east, z south (north is -z), metres',
  attribution: '© OpenStreetMap contributors (ODbL); Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA',
  terrain: { file: 'terrain.bin.gz', n: NS, step: STEP, unit: 0.25 },
  junctions: jH,
  places: places2.sort((p, q) => q.pop - p.pop || p.name.localeCompare(q.name)).map(p => ({ name: p.name, kind: p.kind, x: Math.round(p.x), z: Math.round(p.z), radius: p.radius })),
  edges: edges.map(e => ({ cls: e.cls, oneway: e.oneway, lanes: e.lanes, lim: e.lim, name: e.name, ref: e.ref, bridge: e.bridge, a: e.a, b: e.b, pts: e.pts.flat() })),
};
const json = JSON.stringify(roads);
writeFileSync(join(outDir, 'roads.json.gz'), gzipSync(json, { level: 9 }));
const len = edges.reduce((s, e) => s + e.pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - e.pts[i - 1][0], p[1] - e.pts[i - 1][1]) : 0, 0), 0);
log('roads', edges.length, 'edges,', Math.round(len / 1000), 'km,', jH.length, 'junctions,', places2.length, 'places;', (json.length / 1e6).toFixed(1), 'MB of JSON');
const byCls = {}; for (const e of edges) byCls[e.cls] = (byCls[e.cls] || 0) + 1; log('by class', JSON.stringify(byCls));
