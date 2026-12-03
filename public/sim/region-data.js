// A real place as a region (#395): the roads and the ground scripts/regions/import-osm.mjs made from OpenStreetMap and an
// elevation map (public/regions/<name>/roads.json.gz, terrain.bin.gz), given to the sim as an invented region is
// (public/sim/region-gen.js): the same R, its roads as edges with their metre points, heights and limits each way, their
// junctions, the roads near a place, the nearest road, the ways on from a junction. Plus R.real, R.terrain(x, z) (the
// ground, metres above the centre: the sim's hills there), R.title and R.attribution. No DOM but loadPlace's fetch.
//
// - An edge is an OSM road between two junctions (nodes two roads share) or a dead end; its points are OSM's, followed by
//   the same centripetal Catmull-Rom as an invented road's (curve()). Its width from its class and lanes.
// - Heights: the ground under it averaged over ±80 m along it, pinned at its junctions to theirs (the ground round the
//   node, the importer's), eased in over at most 200 m (120 on a local road); a bridge goes straight from end to end.
// - Limits: the importer's (maxspeed, else 50 in a place, 90 out of one...), lower in a tight bend each way (the
//   invented region's rule, the endless road's).
import { curve, addRoutes } from './region-gen.js';

const TILE = 1000, SMOOTH = 80, ALAT = 4, DEC = 3, JOIN = 120, LIMS = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = t => t * t * (3 - 2 * t);
const limSign = (kmh, cap) => { let L = 20; for (const x of LIMS) if (x <= kmh + 0.5 && x <= cap) L = x; return Math.min(L, cap); };
function turn(c, a, b, d) {
  const h1 = Math.atan2(c.X[b] - c.X[a], c.Z[b] - c.Z[a]), h2 = Math.atan2(c.X[d] - c.X[b], c.Z[d] - c.Z[b]);
  let t = h2 - h1; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return t;
}
function nearestOn(c, x, z, maxD, a0 = 0, a1 = c.n) {
  let bi = -1, bd = maxD * maxD;
  for (let i = a0; i < a1; i++) { const d = (c.X[i] - x) ** 2 + (c.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0) return null;
  let best = { i: bi, d: Math.sqrt(bd) };
  for (const a of [bi - 1, bi]) {
    if (a < a0 || a >= a1 - 1) continue;
    const ex = c.X[a + 1] - c.X[a], ez = c.Z[a + 1] - c.Z[a], l2 = ex * ex + ez * ez || 1, t = clamp(((x - c.X[a]) * ex + (z - c.Z[a]) * ez) / l2, 0, 1);
    const d = Math.hypot(x - c.X[a] - ex * t, z - c.Z[a] - ez * t); if (d < best.d) best = { i: a + t, d };
  }
  return best;
}
// a road's width (half of it), its bed, how far a pin is eased in, by its class, lanes and way
const shape = (cls, lanes, oneway) => {
  const half = cls === 'motorway' ? lanes * 1.875 + 1.5 : cls === 'ramp' ? Math.max(3.25, lanes * 1.75 + 1) : oneway ? Math.max(2.75, lanes * 1.75 + 1) : cls === 'main' ? Math.max(6, lanes * 1.75 + 2.5) : 3.5;
  return { half, flat: half + 1.5, ease: cls === 'motorway' ? 300 : cls === 'main' ? 200 : 120 };
};
const NAMES = { motorway: 'motorway', ramp: 'slip road', main: 'main road', local: 'street' };

/** The region from the importer's files: roads (its JSON) and the terrain's int16 differences (as stored). */
export function createPlace(D, terr) {
  const n = D.terrain.n, step = D.terrain.step, unit = D.terrain.unit, half = D.km * 500, G = new Float32Array(n * n);
  for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { v += terr[j * n + i]; G[j * n + i] = v * unit; } }
  const terrain = (x, z) => {
    const fi = clamp((x + half) / step, 0, n - 1.001), fj = clamp((z + half) / step, 0, n - 1.001), i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
    return (G[j * n + i] * (1 - a) + G[j * n + i + 1] * a) * (1 - b) + (G[(j + 1) * n + i] * (1 - a) + G[(j + 1) * n + i + 1] * a) * b;
  };
  const R = { seed: '@' + D.name, name: D.name, title: D.title, attribution: D.attribution, km: D.km, half, real: true, terrain, towns: [], mains: [], edges: new Map(), junctions: new Map() };
  R.towns = D.places.map((p, id) => ({ id, name: p.name, kind: p.kind, x: p.x, z: p.z, radius: p.radius, roads: [] }));
  const tiles = new Map(), tk = (i, j) => i * 100003 + j;
  D.edges.forEach((d, k) => {
    const ctrl = []; for (let q = 0; q < d.pts.length; q += 2) ctrl.push([d.pts[q], d.pts[q + 1]]);
    const id = 'o' + k, sh = shape(d.cls, d.lanes, d.oneway);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of ctrl) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const label = [d.ref, d.name].filter(Boolean).join(' · ') || NAMES[d.cls];
    const e = { id, cls: d.cls, ...sh, lim: d.lim, lanes: d.lanes, oneway: !!d.oneway, bridge: !!d.bridge, label, ctrl, bb: [x0 - 2, z0 - 2, x1 + 2, z1 + 2], ends: [d.a != null ? { node: d.a } : null, d.b != null ? { node: d.b } : null] };
    Object.defineProperty(e, 'nodes', { get: () => nodesOf(e) });   // (its junctions: their places along it need its metre points, so when asked)
    // the coarse line (the map's): OSM's own points
    const cx = new Float32Array(ctrl.length), cz = new Float32Array(ctrl.length); let L = 0;
    ctrl.forEach(([x, z], q) => { cx[q] = x; cz[q] = z; if (q) L += Math.hypot(x - ctrl[q - 1][0], z - ctrl[q - 1][1]); });
    e.c = { X: cx, Z: cz, n: ctrl.length, L, ds: L / Math.max(1, ctrl.length - 1) };
    R.edges.set(id, e);
    if (d.cls !== 'local') R.mains.push(e);
    for (let tj = Math.floor(z0 / TILE); tj <= Math.floor(z1 / TILE); tj++) for (let ti = Math.floor(x0 / TILE); ti <= Math.floor(x1 / TILE); ti++) { const key = tk(ti, tj); let L = tiles.get(key); if (!L) tiles.set(key, L = []); L.push(e); }
  });
  // junctions: N<index> → the roads' ends there; each road's own (s = 0 or its length, once its metre points are known)
  for (const e of R.edges.values()) e.ends.forEach((a, k) => { if (!a) return; const j = 'N' + a.node; let L = R.junctions.get(j); if (!L) R.junctions.set(j, L = []); L.push({ e: e.id, k, get s() { return jS(e, k); } }); });   // (s as an invented region's: its metre points made when asked)
  const jS = (e, k) => k ? fine(e).L : 0;
  const nodesOf = e => { if (!e._nodes) e._nodes = e.ends.map((a, k) => a && { s: jS(e, k), j: 'N' + a.node }).filter(Boolean); return e._nodes; };
  Object.defineProperty(R, 'junctionsAt', { value: j => (R.junctions.get(j) || []).map(b => ({ e: b.e, s: jS(R.edges.get(b.e), b.k) })) });

  // ---- each road's metre points, heights and limits (made when asked; the latest few thousand kept) ----
  const FINE = new Map(), FINE_MAX = 3000;
  function fine(e) {
    let F = FINE.get(e.id);
    if (F) { FINE.delete(e.id); FINE.set(e.id, F); return F; }
    const c = curve(e.ctrl, 1);
    F = { X: c.X, Z: c.Z, n: c.n, L: c.L, ds: c.ds, H: null, base: null, lim: [null, null] };
    FINE.set(e.id, F); if (FINE.size > FINE_MAX) FINE.delete(FINE.keys().next().value);
    // the ground under it, averaged over ±SMOOTH m (every 4 m)
    const st = Math.max(1, Math.round(4 / F.ds)), m = Math.ceil((F.n - 1) / st) + 1, t = new Float64Array(m), w = Math.round(SMOOTH / (st * F.ds));
    for (let k = 0; k < m; k++) { const i = Math.min(F.n - 1, k * st); t[k] = terrain(F.X[i], F.Z[i]); }
    const b = new Float64Array(m);
    for (let k = 0; k < m; k++) { let a = 0, ww = 0; for (let j = -w; j <= w; j++) { const q = 1 - (j / (w + 1)) ** 2; a += q * t[clamp(k + j, 0, m - 1)]; ww += q; } b[k] = a / ww; }
    const base = new Float32Array(F.n);
    for (let i = 0; i < F.n; i++) { const k = i / st, k0 = Math.min(m - 1, Math.floor(k)), k1 = Math.min(m - 1, k0 + 1); base[i] = b[k0] + (b[k1] - b[k0]) * (k - k0); }
    // pinned at its junctions; a bridge straight between its ends
    const pins = e.ends.map((a, k) => a && [k ? F.L : 0, D.junctions[a.node]]).filter(Boolean);
    const H = new Float32Array(F.n);
    if (e.bridge) {
      const h0 = e.ends[0] ? D.junctions[e.ends[0].node] : base[0], h1 = e.ends[1] ? D.junctions[e.ends[1].node] : base[F.n - 1];
      for (let i = 0; i < F.n; i++) H[i] = h0 + (h1 - h0) * i / (F.n - 1);
    } else for (let i = 0; i < F.n; i++) {
      const s = i * F.ds; let corr = 0;
      for (const [ps, ph] of pins) { const g = Math.min(e.ease, F.L / (pins.length > 1 ? 2 : 1)); corr += (ph - base[Math.round(ps / F.ds)]) * (1 - smooth(clamp(Math.abs(s - ps) / Math.max(g, 1e-6), 0, 1))); }
      H[i] = base[i] + corr;
    }
    F.base = base; F.H = H;
    return F;
  }
  const lim = (e, dir) => {
    const F = fine(e), w = dir > 0 ? 0 : 1;
    if (F.lim[w]) return F.lim[w];
    const n = F.n, z = new Uint8Array(n).fill(e.lim), base = e.lim / 3.6;
    const k5 = Math.max(1, Math.round(5 / F.ds)), post = Math.round(25 / F.ds);
    for (let i = k5; i < n - k5; i++) {
      const kap = Math.abs(turn(F, i - k5, i, i + k5)) / (2 * k5 * F.ds);
      const L = limSign(Math.sqrt(ALAT / Math.max(kap, 1e-6)) * 3.6, e.lim); if (L >= e.lim) continue;
      const pre = Math.round((base * base - (L / 3.6) ** 2) / (2 * DEC) / F.ds);
      const a = dir > 0 ? i - pre : i - post, b = dir > 0 ? i + post : i + pre;
      for (let j = Math.max(0, a); j <= Math.min(n - 1, b); j++) if (L < z[j]) z[j] = L;
    }
    const J = Math.round(JOIN / F.ds);
    for (let i = 1; i < n;) {
      if (z[i] > z[i - 1]) { let j = i; while (j < n && z[j] >= z[i]) j++; if (j < n && j - i < J) { const v = Math.max(z[i - 1], z[j]); for (let q = i; q < j; q++) z[q] = Math.min(z[q], v); } i = j; }
      else i++;
    }
    return F.lim[w] = z;
  };
  R.edge = id => R.edges.get(id);
  R.fine = fine;
  R.lim = lim;
  R.edgesIn = (x0, z0, x1, z1) => {
    const out = new Set();
    for (let tj = Math.floor(z0 / TILE); tj <= Math.floor(z1 / TILE); tj++) for (let ti = Math.floor(x0 / TILE); ti <= Math.floor(x1 / TILE); ti++) for (const e of tiles.get(tk(ti, tj)) || []) if (e.bb[0] <= x1 && e.bb[2] >= x0 && e.bb[1] <= z1 && e.bb[3] >= z0) out.add(e);
    return [...out];
  };
  R.nearest = (x, z, maxD = 50) => {
    let best = null;
    for (const e of R.edgesIn(x - maxD, z - maxD, x + maxD, z + maxD)) {
      const f = nearestOn(fine(e), x, z, maxD); if (!f) continue;
      if (!best || f.d < best.d) best = { e, i: f.i, d: f.d };
    }
    return best;
  };
  R.branches = (e, i, dir) => {
    const F = fine(e), k = dir > 0 ? 1 : 0, a = e.ends[k];
    if (!a) return null;
    const out = [];
    for (const b of R.junctionsAt('N' + a.node)) {
      const f = R.edges.get(b.e), G = fine(f), ib = b.s / G.ds;
      for (const d of [1, -1]) {
        if (f === e && d === -dir) continue;
        if (d > 0 ? ib >= G.n - 1.5 : ib <= 0.5) continue;
        if (f.oneway && d < 0) continue;                                    // (not the wrong way down a one-way road)
        out.push({ e: f, i: ib, dir: d });
      }
    }
    return { node: 'N' + a.node, i: dir > 0 ? F.n - 1 : 0, out };
  };
  // the start: on the main road nearest the largest place's middle, along it
  const big = R.towns.find(t => t.kind === 'city') || R.towns[0] || { x: 0, z: 0 };
  let st = null;
  for (let r = 100; !st && r <= 5000; r *= 2) {
    let best = null;
    for (const e of R.edgesIn(big.x - r, big.z - r, big.x + r, big.z + r)) {
      if (e.cls !== 'main') continue;
      const F = fine(e); if (F.L < 120) continue;
      const q = nearestOn(F, big.x, big.z, r); if (q && (!best || q.d < best.d)) best = { e, i: clamp(Math.round(q.i), 30, F.n - 31), d: q.d };
    }
    if (best) st = { e: best.e, i: best.i, dir: 1, town: big };
  }
  R.start = st;
  // routes from A to B (#390's planner: points are '<road>@<m>'; a place is no point of its own, its roads end at OSM nodes)
  addRoutes(R);
  const roadNear = t => { for (let r = 150; r <= 2400; r *= 2) { const q = R.nearest(t.x, t.z, r); if (q && q.e.cls !== 'motorway' && q.e.cls !== 'ramp') return { e: q.e.id, s: Math.round(q.i * fine(q.e).ds) }; } return null; };
  /** A route between two places from dice r() (0..1), from d0 to d1 m apart as the crow flies, each from its nearest road. */
  R.randomRoute = (r, d0 = 3000, d1 = 12000) => {
    const T = R.towns; if (T.length < 2) return null;
    const a = T[Math.floor(r() * T.length)], c = T.filter(t => t !== a && Math.hypot(t.x - a.x, t.z - a.z) >= d0 && Math.hypot(t.x - a.x, t.z - a.z) <= d1);
    const b = c.length ? c[Math.floor(r() * c.length)] : T.filter(t => t !== a).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
    const A = roadNear(a), B = roadNear(b);
    return A && B ? R.route(A, B) : null;
  };
  return R;
}

/** The region of a place from its files (a URL ending in /): fetched, gunzipped (DecompressionStream). */
export async function loadPlace(base) {
  const get = async f => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
  const D = JSON.parse(new TextDecoder().decode(await get('roads.json.gz')));
  const T = new Int16Array(await get(D.terrain.file));
  return createPlace(D, T);
}
