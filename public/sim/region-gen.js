// Region generator (#388): a road network over a square region (100 km on a side by default) from a seed, the same
// network for the same seed every time, in the browser (the sim's Region, loaded on demand by engine.js) and in node
// (test/region-gen.test.mjs). No dependencies, no DOM: the hills come in as a function (terrain(x, z), the sim's
// countryside), the roads go out as edges of a graph, each a line of points about a metre apart with its heights.
//
// How:
// - Towns: one in most 5 km cells of a grid over the region, somewhere in it (jittered), with a name and a size.
// - Main roads: between towns that are neighbours (the Gabriel graph: no third town inside the circle on the two as a
//   diameter, so the roads don't cross as straight lines), then more of the shortest links until every town can be
//   reached. Each one winds a little (a smooth sideways offset, none at its ends), as a centripetal Catmull-Rom curve
//   through points 450 m apart; where two still cross (near a town they share, mostly) they meet at an X junction, or,
//   crossing too flat, the shorter of the two goes straight (straight Gabriel links never cross).
// - Local roads: built a tile at a time (2.5 km tiles, each from its own seed and the main roads alone, so a tile
//   comes out the same whenever it is asked for, in any order): up to three each, from a T junction on a main road to
//   another one (a link) or to nowhere (a dead end), inside their tile (two tiles' local roads never meet). One that
//   would run along a main road, cross one or another local road too flat, or turn too tight is dropped.
// - Heights: the hills under each road averaged over ±80 m along it (as the endless road's), pinned where it meets
//   others: a town's height for its main roads, two main roads' mean where they cross, the main road's where a local
//   road joins or crosses it (a main road's heights never depend on the local roads), each pin eased in over at
//   most 200 m (120 on a local road).
// - Speed limits, each way: 90 on a main road, 70 on a local one, 50 in a town (its radius around its middle), lower in
//   a bend (what it takes at 4 m/s² across, rounded down to a sign; posted as far before it as 3 m/s² slows to it, lifted
//   25 m after it), as the endless road's rule (END_LIMS / END_ALAT / END_DEC in endless-block.js).
// - Routes (#390): from a point to another (a town's middle, or any point of a road) through the junctions, the quickest at
//   the roads' own limits (route); the local roads of the two ends' tiles alone besides the main roads, so a route is the
//   same whichever other tiles were built. Its turns, as a driver is told them (routeTurns).
// The tiles that hold the roads (edgesIn) are the interface: an importer of a real place (OpenStreetMap's roads and an
// elevation map) can give the sim the same edges and junctions.

export const REGION_KM = 100;
export const TILE = 2500, TOWN_CELL = 5000;
export const ROADS = {
  main: { half: 6, flat: 7.5, lim: 90, ease: 200, name: 'main road' },
  local: { half: 3.5, flat: 4.5, lim: 70, ease: 120, name: 'local road' },
};
const LIMS = [30, 50, 70, 90, 110], ALAT = 4, DEC = 3, JOIN = 120, SMOOTH = 80;
const MIN_ANGLE = 35 * Math.PI / 180;

const fnv = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
/** The sim's dice (endRng): the same numbers from the same seed. */
export function rng(seed) {
  let a = fnv(seed);
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const smooth = t => t * t * (3 - 2 * t);
const limSign = kmh => { let L = LIMS[0]; for (const x of LIMS) if (x <= kmh + 0.5) L = x; return L; };

// ---------- names ----------
const ON = ['B', 'Br', 'C', 'Cl', 'D', 'Dr', 'F', 'G', 'Gr', 'H', 'J', 'L', 'M', 'N', 'P', 'Pr', 'R', 'S', 'Sl', 'St', 'T', 'Tr', 'V', 'Z'];
const NU = ['a', 'e', 'i', 'o', 'u', 'ea', 'ia', 'oa', 'ă'];
const MID = ['l', 'r', 'n', 'm', 'd', 'v', 's', 'c', 't', 'g', 'b'];
const END_ = ['a', 'ești', 'eni', 'ița', 'ova', 'aru', 'ani', 'ău', 'ina', 'iu', 'ad', 'ul', 'ea', 'or', 'is', 'ia'];
function townName(r) {
  const pick = A => A[Math.floor(r() * A.length)];
  return pick(ON) + pick(NU) + pick(MID) + (r() < 0.35 ? pick(NU) + pick(MID) : '') + pick(END_);
}

// ---------- curves ----------
// A centripetal Catmull-Rom through the points (open; the ends extended straight), sampled every `step` m or a hair
// less (a whole number of equal steps from end to end): { X, Z, n, L, ds }. Its first and last points are the first
// and last control points exactly.
export function curve(ctrl, step) {
  const P = [[2 * ctrl[0][0] - ctrl[1][0], 2 * ctrl[0][1] - ctrl[1][1]], ...ctrl, [2 * ctrl.at(-1)[0] - ctrl.at(-2)[0], 2 * ctrl.at(-1)[1] - ctrl.at(-2)[1]]];
  // dense samples first (half a metre apart for the metre points, a quarter of the step for coarser ones)
  const h = Math.min(Math.max(0.5, step / 4), 2.5);
  let est = 0; for (let i = 1; i < ctrl.length; i++) est += Math.ceil(Math.hypot(ctrl[i][0] - ctrl[i - 1][0], ctrl[i][1] - ctrl[i - 1][1]) / h) + 1;
  let dx = new Float64Array(est + 4), dz = new Float64Array(est + 4), cum = new Float64Array(est + 4), m = 1;
  let L = 0, px = ctrl[0][0], pz = ctrl[0][1];
  dx[0] = px; dz[0] = pz;
  const kn = (a, b) => Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 1; i < P.length - 2; i++) {
    const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
    const t1 = kn(p0, p1), t2 = t1 + kn(p1, p2), t3 = t2 + kn(p2, p3);
    const seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), k = Math.max(2, Math.ceil(seg / h));
    for (let q = 1; q <= k; q++) {
      let x, z;
      if (q === k) { x = p2[0]; z = p2[1]; }
      else {
        const t = t1 + (t2 - t1) * q / k;
        const l = (a, b, ta, tb) => { const w = (t - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]; };
        const A1 = l(p0, p1, 0, t1), A2 = l(p1, p2, t1, t2), A3 = l(p2, p3, t2, t3);
        const B1 = l(A1, A2, 0, t2), B2 = l(A2, A3, t1, t3), C = l(B1, B2, t1, t2);
        x = C[0]; z = C[1];
      }
      L += Math.hypot(x - px, z - pz); dx[m] = x; dz[m] = z; cum[m] = L; m++; px = x; pz = z;
    }
  }
  const n = Math.max(2, Math.round(L / step) + 1), ds = L / (n - 1), X = new Float32Array(n), Z = new Float32Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds;
    while (j < m - 2 && cum[j + 1] < s) j++;
    const w = cum[j + 1] > cum[j] ? clamp((s - cum[j]) / (cum[j + 1] - cum[j]), 0, 1) : 0;
    X[i] = dx[j] + (dx[j + 1] - dx[j]) * w; Z[i] = dz[j] + (dz[j + 1] - dz[j]) * w;
  }
  X[0] = ctrl[0][0]; Z[0] = ctrl[0][1]; X[n - 1] = ctrl.at(-1)[0]; Z[n - 1] = ctrl.at(-1)[1];
  return { X, Z, n, L, ds };
}
// the tightest radius of a sampled line (its heading's change over ±5 m)
export function tightest(c) {
  const k = Math.max(1, Math.round(5 / c.ds));
  let R = Infinity;
  for (let i = k; i < c.n - k; i++) { const r = 2 * k * c.ds / Math.max(1e-9, Math.abs(turn(c, i - k, i, i + k))); if (r < R) R = r; }
  return R;
}
function turn(c, a, b, d) {
  const h1 = Math.atan2(c.X[b] - c.X[a], c.Z[b] - c.Z[a]), h2 = Math.atan2(c.X[d] - c.X[b], c.Z[d] - c.Z[b]);
  let t = h2 - h1; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return t;
}
const GRIDS = new WeakMap();
// where two sampled lines cross: [{ a, b (their points' indices, fractional), x, z, angle }]
function crossings(A, B, skip = () => false) {
  const out = [], bb = (c, i) => [Math.min(c.X[i], c.X[i + 1]), Math.max(c.X[i], c.X[i + 1]), Math.min(c.Z[i], c.Z[i + 1]), Math.max(c.Z[i], c.Z[i + 1])];
  // B's segments by 100 m cells (kept with it), and its box
  const cell = 100;
  let G = GRIDS.get(B);
  if (!G) {
    const grid = new Map(); let gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
    for (let j = 0; j < B.n - 1; j++) {
      const [x0, x1, z0, z1] = bb(B, j); gx0 = Math.min(gx0, x0); gx1 = Math.max(gx1, x1); gz0 = Math.min(gz0, z0); gz1 = Math.max(gz1, z1);
      for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) for (let gz = Math.floor(z0 / cell); gz <= Math.floor(z1 / cell); gz++) {
        const k = gx * 100003 + gz; let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(j);
      }
    }
    GRIDS.set(B, G = { grid, box: [gx0, gx1, gz0, gz1] });
  }
  const grid = G.grid, [bx0, bx1, bz0, bz1] = G.box;
  const seen = new Set();
  for (let i = 0; i < A.n - 1; i++) {
    const [x0, x1, z0, z1] = bb(A, i);
    if (x1 < bx0 || x0 > bx1 || z1 < bz0 || z0 > bz1) continue;
    const cand = new Set();
    for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) for (let gz = Math.floor(z0 / cell); gz <= Math.floor(z1 / cell); gz++) for (const j of grid.get(gx * 100003 + gz) || []) cand.add(j);
    for (const j of cand) {
      const ax = A.X[i], az = A.Z[i], ux = A.X[i + 1] - ax, uz = A.Z[i + 1] - az, bx = B.X[j], bz = B.Z[j], vx = B.X[j + 1] - bx, vz = B.Z[j + 1] - bz;
      const den = ux * vz - uz * vx; if (Math.abs(den) < 1e-12) continue;
      const t = ((bx - ax) * vz - (bz - az) * vx) / den, u = ((bx - ax) * uz - (bz - az) * ux) / den;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      const a = i + t, b = j + u; if (skip(a * A.ds, b * B.ds)) continue;
      const key = Math.round(a / 3) + ':' + Math.round(b / 3); if (seen.has(key)) continue; seen.add(key);
      const angle = Math.acos(clamp(Math.abs(ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)), 0, 1));
      out.push({ a, b, x: ax + ux * t, z: az + uz * t, angle });
    }
  }
  return out;
}
// the point of a sampled line nearest to (x, z), looked for within maxD: { i (fractional), d } or null
function nearestOn(c, x, z, maxD) {
  let bi = -1, bd = maxD * maxD;
  for (let i = 0; i < c.n; i++) { const d = (c.X[i] - x) ** 2 + (c.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0) return null;
  // on the segments either side of it
  let best = { i: bi, d: Math.sqrt(bd) };
  for (const a of [bi - 1, bi]) {
    if (a < 0 || a >= c.n - 1) continue;
    const ex = c.X[a + 1] - c.X[a], ez = c.Z[a + 1] - c.Z[a], l2 = ex * ex + ez * ez || 1, t = clamp(((x - c.X[a]) * ex + (z - c.Z[a]) * ez) / l2, 0, 1);
    const d = Math.hypot(x - c.X[a] - ex * t, z - c.Z[a] - ez * t); if (d < best.d) best = { i: a + t, d };
  }
  return best;
}

/**
 * A region: { seed, km, half, towns, mains, edge(id), edgesIn(x0, z0, x1, z1), fine(e), lim(e, dir), nearest(x, z, maxD),
 * branches(e, i, dir), start }. Metres, x east and z north as the sim's world (its middle at 0, 0).
 */
export function createRegion({ seed = 'carsim', km = REGION_KM, terrain }) {
  if (typeof terrain !== 'function') throw new Error('createRegion: terrain(x, z) is needed');
  const half = km * 500, R = { seed: String(seed), km, half, towns: [], mains: [], edges: new Map(), junctions: new Map() };
  const S = R.seed;

  // ---- towns ----
  const nC = Math.max(1, Math.floor(2 * half / TOWN_CELL)), off = -nC * TOWN_CELL / 2;
  for (let cj = 0; cj < nC; cj++) for (let ci = 0; ci < nC; ci++) {
    const r = rng(`${S}/town/${ci}/${cj}`);
    if (r() > 0.72) continue;
    const x = off + (ci + 0.5 + (r() - 0.5) * 0.7) * TOWN_CELL, z = off + (cj + 0.5 + (r() - 0.5) * 0.7) * TOWN_CELL;
    const size = r(), radius = Math.round(280 + 420 * size * size);
    let h = 0; for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4; h += terrain(x + (k ? 70 * Math.sin(a) : 0), z + (k ? 70 * Math.cos(a) : 0)); }
    R.towns.push({ id: R.towns.length, x, z, h: h / 9, radius, name: townName(r), roads: [] });
  }
  const T = R.towns;
  { // (no two of the same name)
    const seen = new Map();
    for (const t of T) { const k = seen.get(t.name) || 0; seen.set(t.name, k + 1); if (k) t.name += ' ' + ['de Sus', 'de Jos', 'Nou', 'Mare', 'Mic'][(k - 1) % 5]; }
  }

  // ---- main roads: the Gabriel graph of the towns, then the shortest links until all are joined ----
  const near = new Map(), key = (a, b) => a * 100003 + b;
  for (const t of T) { const k = key(Math.floor((t.x - off) / TOWN_CELL), Math.floor((t.z - off) / TOWN_CELL)); let L = near.get(k); if (!L) near.set(k, L = []); L.push(t); }
  const around = (x, z, cells) => { const ci = Math.floor((x - off) / TOWN_CELL), cj = Math.floor((z - off) / TOWN_CELL), out = []; for (let j = cj - cells; j <= cj + cells; j++) for (let i = ci - cells; i <= ci + cells; i++) for (const t of near.get(key(i, j)) || []) out.push(t); return out; };
  const links = [];
  for (const a of T) for (const b of around(a.x, a.z, 3)) {
    if (b.id <= a.id) continue;
    const d = Math.hypot(b.x - a.x, b.z - a.z); if (d > 14000) continue;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, r2 = (d / 2) ** 2 * 0.92;
    if (around(mx, mz, Math.ceil(d / 2 / TOWN_CELL) + 1).some(c => c !== a && c !== b && (c.x - mx) ** 2 + (c.z - mz) ** 2 < r2)) continue;
    links.push([a.id, b.id, d]);
  }
  const up = T.map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (const [a, b] of links) up[find(a)] = find(b);
  if (T.length > 1) {
    const more = [];
    for (const a of T) for (const b of around(a.x, a.z, 6)) if (b.id > a.id && find(a.id) !== find(b.id)) more.push([a.id, b.id, Math.hypot(b.x - a.x, b.z - a.z)]);
    more.sort((p, q) => p[2] - q[2] || p[0] - q[0] || p[1] - q[1]);
    for (const l of more) if (find(l[0]) !== find(l[1])) { up[find(l[0])] = find(l[1]); links.push(l); }
  }
  links.sort((p, q) => p[0] - q[0] || p[1] - q[1]);

  const mainCtrl = (a, b, amp, r) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.round(L / 450)), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
    const v = Array.from({ length: n + 1 }, () => r() * 2 - 1), ctrl = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, w = i === 0 || i === n ? 0 : (v[i - 1] + 2 * v[i] + v[i + 1]) / 4, o = amp * w * Math.sin(Math.PI * u) ** 0.7;
      ctrl.push([a.x + (b.x - a.x) * u - uz * o, a.z + (b.z - a.z) * u + ux * o]);
    }
    return ctrl;
  };
  const coarse = ctrl => curve(ctrl, 10);
  for (const [ia, ib, d] of links) {
    const a = T[ia], b = T[ib], id = 'm' + R.mains.length;
    let amp = Math.min(320, 0.1 * d), ctrl, c;
    for (let k = 0; k < 4; k++) { ctrl = mainCtrl(a, b, amp, rng(`${S}/main/${ia}/${ib}`)); c = coarse(ctrl); if (k === 3 || tightest(c) >= 90) break; amp = k === 2 ? 0 : amp / 2; }
    const e = { id, cls: 'main', ...ROADS.main, ctrl, c, ends: [{ town: ia }, { town: ib }], nodes: [], amp };
    R.mains.push(e); R.edges.set(id, e); a.roads.push(id); b.roads.push(id);
  }
  // crossings of main roads (away from a town they share): too flat, the shorter goes straight; the rest are X junctions
  const bbox = c => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < c.n; i++) { x0 = Math.min(x0, c.X[i]); x1 = Math.max(x1, c.X[i]); z0 = Math.min(z0, c.Z[i]); z1 = Math.max(z1, c.Z[i]); } return [x0, z0, x1, z1]; };
  const overlap = (p, q, m = 0) => p[0] - m <= q[2] && q[0] - m <= p[2] && p[1] - m <= q[3] && q[1] - m <= p[3];
  const shared = (e, f) => e.ends.map(x => x.town).filter(t => f.ends.some(y => y.town === t));
  const mainX = (e, f) => {
    const sh = shared(e, f).map(t => T[t]);
    return crossings(e.c, f.c, (sa, sb) => sh.some(t => Math.hypot(e.c.X[Math.round(sa / e.c.ds)] - t.x, e.c.Z[Math.round(sa / e.c.ds)] - t.z) < 80));
  };
  for (const e of R.mains) e.bb = bbox(e.c);
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (let i = 0; i < R.mains.length; i++) for (let j = i + 1; j < R.mains.length; j++) {
      const e = R.mains[i], f = R.mains[j]; if (!overlap(e.bb, f.bb)) continue;
      if (!mainX(e, f).some(x => x.angle < MIN_ANGLE)) continue;
      const g = e.c.L <= f.c.L ? e : f; if (!g.amp) continue;
      const a = T[g.ends[0].town], b = T[g.ends[1].town];
      g.ctrl = [[a.x, a.z], [b.x, b.z]]; g.c = coarse(g.ctrl); g.amp = 0; g.bb = bbox(g.c); changed = true;
    }
    if (!changed) break;
  }
  const node = (id, at) => { let L = R.junctions.get(id); if (!L) R.junctions.set(id, L = []); if (!L.some(q => q.e === at.e && Math.abs(q.s - at.s) < 1)) L.push(at); };
  const addNode = (e, s, j) => { const L = e.nodes; let k = L.length; while (k > 0 && L[k - 1].s > s) k--; L.splice(k, 0, { s, j }); };
  for (const e of R.mains) for (let k = 0; k < 2; k++) { const s = k ? e.c.L : 0, j = 'T' + e.ends[k].town; addNode(e, s, j); node(j, { e: e.id, s }); }
  for (let i = 0; i < R.mains.length; i++) for (let j = i + 1; j < R.mains.length; j++) {
    const e = R.mains[i], f = R.mains[j]; if (!overlap(e.bb, f.bb)) continue;
    mainX(e, f).forEach((x, k) => {
      const id = `X${e.id}/${f.id}/${k}`, sa = x.a * e.c.ds, sb = x.b * f.c.ds;
      addNode(e, sa, id); addNode(f, sb, id); node(id, { e: e.id, s: sa }); node(id, { e: f.id, s: sb });
      (e.cross ||= []).push({ s: sa, other: f.id, os: sb }); (f.cross ||= []).push({ s: sb, other: e.id, os: sa });
    });
  }
  // the main roads by tile
  const mainTiles = new Map(), tk = (ti, tj) => ti * 100003 + tj;
  for (const e of R.mains) {
    const seen = new Set();
    for (let i = 0; i < e.c.n; i++) { const k = tk(Math.floor(e.c.X[i] / TILE), Math.floor(e.c.Z[i] / TILE)); if (!seen.has(k)) { seen.add(k); let L = mainTiles.get(k); if (!L) mainTiles.set(k, L = []); L.push(e); } }
  }
  const mainsNear = (x0, z0, x1, z1, m = 0) => {
    const out = new Set();
    for (let tj = Math.floor((z0 - m) / TILE); tj <= Math.floor((z1 + m) / TILE); tj++) for (let ti = Math.floor((x0 - m) / TILE); ti <= Math.floor((x1 + m) / TILE); ti++) for (const e of mainTiles.get(tk(ti, tj)) || []) out.add(e);
    return [...out].filter(e => overlap(e.bb, [x0, z0, x1, z1], m));
  };

  // ---- each road's metre points, heights and limits (made when asked; kept for the latest few hundred) ----
  const FINE = new Map(), FINE_MAX = 400;
  const fine = e => {
    let F = FINE.get(e.id);
    if (F) { FINE.delete(e.id); FINE.set(e.id, F); return F; }
    const c = curve(e.ctrl, 1);
    F = { X: c.X, Z: c.Z, n: c.n, L: c.L, ds: c.ds, H: null, base: null, lim: [null, null] };
    FINE.set(e.id, F);
    if (FINE.size > FINE_MAX) FINE.delete(FINE.keys().next().value);
    F.base = baseOf(F);
    F.H = heightsOf(e, F);
    return F;
  };
  // the hills under it averaged over ±SMOOTH m (sampled every 4 m, weighted 1 - (d / (SMOOTH + 4))²), then each point between
  function baseOf(F) {
    const st = Math.max(1, Math.round(4 / F.ds)), m = Math.ceil((F.n - 1) / st) + 1, t = new Float64Array(m), w = Math.round(SMOOTH / (st * F.ds));
    for (let k = 0; k < m; k++) { const i = Math.min(F.n - 1, k * st); t[k] = terrain(F.X[i], F.Z[i]); }
    const b = new Float64Array(m);
    for (let k = 0; k < m; k++) { let a = 0, ww = 0; for (let j = -w; j <= w; j++) { const q = 1 - (j / (w + 1)) ** 2; a += q * t[clamp(k + j, 0, m - 1)]; ww += q; } b[k] = a / ww; }
    const out = new Float32Array(F.n);
    for (let i = 0; i < F.n; i++) { const k = i / st, k0 = Math.min(m - 1, Math.floor(k)), k1 = Math.min(m - 1, k0 + 1); out[i] = b[k0] + (b[k1] - b[k0]) * (k - k0); }
    return out;
  }
  const at = (A, s, ds) => { const i = s / ds, a = clamp(Math.floor(i), 0, A.length - 1), b = Math.min(A.length - 1, a + 1); return A[a] + (A[b] - A[a]) * (i - a); };
  // the pins (where it meets others), eased in: [s, height]
  function heightsOf(e, F) {
    const pins = [];
    if (e.cls === 'main') {
      for (let k = 0; k < 2; k++) pins.push([k ? F.L : 0, T[e.ends[k].town].h]);
      for (const x of e.cross || []) { const f = R.edges.get(x.other), G = fine(f); pins.push([x.s, (at(F.base, x.s, F.ds) + at(G.base, x.os, G.ds)) / 2]); }
    } else {
      for (let k = 0; k < 2; k++) { const a = e.ends[k]; if (a && a.edge) { const G = fine(R.edges.get(a.edge)); pins.push([k ? F.L : 0, at(G.H, a.s, G.ds)]); } }
      for (const x of e.cross || []) {
        const f = R.edges.get(x.other), G = fine(f);
        pins.push([x.s, f.cls === 'main' ? at(G.H, x.os, G.ds) : (at(F.base, x.s, F.ds) + at(G.base, x.os, G.ds)) / 2]);
      }
    }
    pins.sort((p, q) => p[0] - q[0]);
    const H = new Float32Array(F.n), ease = e.ease;
    for (let i = 0; i < F.n; i++) {
      const s = i * F.ds; let k = 0; while (k < pins.length && pins[k][0] <= s) k++;
      const p = pins[k - 1], q = pins[k];
      let corr = 0;
      if (p) { const g = q ? Math.min(ease, (q[0] - p[0]) / 2) : ease; corr += (p[1] - at(F.base, p[0], F.ds)) * (1 - smooth(clamp((s - p[0]) / Math.max(g, 1e-6), 0, 1))); }
      if (q) { const g = p ? Math.min(ease, (q[0] - p[0]) / 2) : ease; corr += (q[1] - at(F.base, q[0], F.ds)) * (1 - smooth(clamp((q[0] - s) / Math.max(g, 1e-6), 0, 1))); }
      H[i] = F.base[i] + corr;
    }
    return H;
  }
  // the limits each way (dir 1: from its start to its end; -1: back), km/h at each point
  const lim = (e, dir) => {
    const F = fine(e), w = dir > 0 ? 0 : 1;
    if (F.lim[w]) return F.lim[w];
    const n = F.n, z = new Uint8Array(n).fill(e.lim), base = e.lim / 3.6;
    if (e.cls === 'main') for (let k = 0; k < 2; k++) { const t = T[e.ends[k].town], r = t.radius / F.ds; for (let i = 0; i < n; i++) if (k ? n - 1 - i < r : i < r) z[i] = Math.min(z[i], 50); }
    const k5 = Math.max(1, Math.round(5 / F.ds)), post = Math.round(25 / F.ds);
    for (let i = k5; i < n - k5; i++) {
      const kap = Math.abs(turn(F, i - k5, i, i + k5)) / (2 * k5 * F.ds);
      const L = limSign(Math.sqrt(ALAT / Math.max(kap, 1e-6)) * 3.6); if (L >= e.lim) continue;
      const pre = Math.round((base * base - (L / 3.6) ** 2) / (2 * DEC) / F.ds);
      const a = dir > 0 ? i - pre : i - post, b = dir > 0 ? i + post : i + pre;
      for (let j = Math.max(0, a); j <= Math.min(n - 1, b); j++) if (L < z[j]) z[j] = L;
    }
    // a higher limit for less than JOIN m between two lower ones is not posted
    const J = Math.round(JOIN / F.ds);
    for (let i = 1; i < n;) {
      if (z[i] > z[i - 1]) { let j = i; while (j < n && z[j] >= z[i]) j++; if (j < n && j - i < J) { const v = Math.max(z[i - 1], z[j]); for (let q = i; q < j; q++) z[q] = Math.min(z[q], v); } i = j; }
      else i++;
    }
    return F.lim[w] = z;
  };

  // the nearest of a road's metre points to (x, z) around its coarse point ci: { i (fractional), d } or null
  const refine = (e, ci, x, z, maxD) => {
    const F = fine(e), i0 = Math.round(ci * e.c.ds / F.ds), span = Math.ceil(14 / F.ds), a = Math.max(0, i0 - span), b = Math.min(F.n, i0 + span + 1);
    const f = nearestOn({ X: F.X.subarray(a, b), Z: F.Z.subarray(a, b), n: b - a }, x, z, maxD);
    return f && { i: f.i + a, d: f.d };
  };

  // ---- local roads, a tile at a time ----
  const tiles = new Map();
  const tileOf = (ti, tj) => {
    const k = tk(ti, tj); let L = tiles.get(k); if (L) return L;
    tiles.set(k, L = []);
    const x0 = ti * TILE, z0 = tj * TILE, x1 = x0 + TILE, z1 = z0 + TILE;
    if (x1 < -half || x0 > half || z1 < -half || z0 > half) return L;
    const r = rng(`${S}/local/${ti}/${tj}`), want = [0, 1, 1, 2, 2, 3][Math.floor(r() * 6)], M = 60;
    const inTile = (x, z, m = M) => x > x0 + m && x < x1 - m && z > z0 + m && z < z1 - m && Math.abs(x) < half && Math.abs(z) < half;
    const mains = mainsNear(x0, z0, x1, z1, 1500);
    const attachAt = (x, z, maxD, not) => {
      let best = null;
      for (const e of mains) {
        if (e === not?.e) continue;
        const c = nearestOn(e.c, x, z, maxD); if (!c || (best && c.d >= best.d)) continue;
        const f = refine(e, c.i, x, z, maxD + 10);
        if (f) best = { e, i: Math.round(f.i), d: f.d };
      }
      return best;
    };
    let made = 0;
    for (let tries = 0; tries < want * 4 && made < want; tries++) {
      const px = x0 + 200 + r() * (TILE - 400), pz = z0 + 200 + r() * (TILE - 400), side = r(), len = 600 + 1500 * r(), bendA = (r() - 0.5) * 0.9, wig = r(), endPick = r();
      const A = attachAt(px, pz, 1200); if (!A) continue;
      const Fa = fine(A.e), ax = Fa.X[A.i], az = Fa.Z[A.i];
      if (!inTile(ax, az, 100) || A.i * Fa.ds < 350 || (Fa.n - 1 - A.i) * Fa.ds < 350) continue;
      if (A.e.nodes.some(q => Math.abs(q.s - A.i * Fa.ds) < 120)) continue;
      const k2 = Math.max(1, Math.round(3 / Fa.ds)), tx = Fa.X[Math.min(Fa.n - 1, A.i + k2)] - Fa.X[Math.max(0, A.i - k2)], tz = Fa.Z[Math.min(Fa.n - 1, A.i + k2)] - Fa.Z[Math.max(0, A.i - k2)], tl = Math.hypot(tx, tz);
      let nx = -tz / tl, nz = tx / tl; if ((px - ax) * nx + (pz - az) * nz < 0 === side < 0.85) { nx = -nx; nz = -nz; }
      const hx = nx * Math.cos(bendA) - nz * Math.sin(bendA), hz = nx * Math.sin(bendA) + nz * Math.cos(bendA);
      let qx = ax + hx * len, qz = az + hz * len;
      qx = clamp(qx, x0 + 120, x1 - 120); qz = clamp(qz, z0 + 120, z1 - 120);
      if (Math.hypot(qx - ax, qz - az) < 350) continue;
      // its end: on another main road near there (a link), else nowhere (a dead end)
      let Bt = endPick < 0.75 ? attachAt(qx, qz, 450, A) : null, bx = qx, bz = qz, bnx = 0, bnz = 0;
      if (Bt) {
        const Fb = fine(Bt.e); bx = Fb.X[Bt.i]; bz = Fb.Z[Bt.i];
        if (!inTile(bx, bz, 100) || Bt.i * Fb.ds < 350 || (Fb.n - 1 - Bt.i) * Fb.ds < 350 || Bt.e.nodes.some(q => Math.abs(q.s - Bt.i * Fb.ds) < 120) || Math.hypot(bx - ax, bz - az) < 400) Bt = null;
        else {
          const k3 = Math.max(1, Math.round(3 / Fb.ds)), ux = Fb.X[Math.min(Fb.n - 1, Bt.i + k3)] - Fb.X[Math.max(0, Bt.i - k3)], uz = Fb.Z[Math.min(Fb.n - 1, Bt.i + k3)] - Fb.Z[Math.max(0, Bt.i - k3)], ul = Math.hypot(ux, uz);
          bnx = -uz / ul; bnz = ux / ul; if ((ax - bx) * bnx + (az - bz) * bnz < 0) { bnx = -bnx; bnz = -bnz; }
        }
      }
      if (!Bt) { bx = qx; bz = qz; }
      const sx = ax + nx * 70, sz = az + nz * 70, ex = Bt ? bx + bnx * 70 : bx, ez = Bt ? bz + bnz * 70 : bz;
      const d = Math.hypot(ex - sx, ez - sz), m = Math.max(1, Math.round(d / 200)), amp = Math.min(70, 0.08 * d) * (0.3 + 0.7 * wig), ctrl = [[ax, az], [sx, sz]];
      const lx = (ex - sx) / (d || 1), lz = (ez - sz) / (d || 1);
      for (let q = 1; q < m; q++) { const u = q / m, o = amp * Math.sin(2 * Math.PI * u * (1 + Math.floor(wig * 2))) * Math.sin(Math.PI * u); ctrl.push([sx + (ex - sx) * u - lz * o, sz + (ez - sz) * u + lx * o]); }
      ctrl.push([ex, ez]); if (Bt) ctrl.push([bx, bz]);
      const c = curve(ctrl, 10);
      if (tightest(c) < 30) continue;
      if (![...Array(c.n).keys()].every(i => inTile(c.X[i], c.Z[i], 40))) continue;
      // what it meets: main roads (only at its ends, or crossing at a fair angle), this tile's other local roads
      const id = `l${ti}_${tj}_${L.length}`, F = curve(ctrl, 1), cross = [];
      let ok = true;
      for (const f of mains) {
        const xs = crossings(F, fine(f), (sa, sb) => (sa < 15 && f === A.e) || (Bt && f === Bt.e && sa > F.L - 15));
        for (const x of xs) { if (x.angle < MIN_ANGLE) ok = false; const G = fine(f), sb = x.b * G.ds; if (G.L - sb < 300 || sb < 300 || f.nodes.some(q => Math.abs(q.s - sb) < 60)) ok = false; cross.push({ s: x.a * F.ds, other: f.id, os: sb }); }
      }
      for (const g of L) for (const x of crossings(F, fine(g))) { if (x.angle < MIN_ANGLE) ok = false; cross.push({ s: x.a * F.ds, other: g.id, os: x.b * fine(g).ds }); }
      if (!ok) continue;
      // nowhere alongside another road: every 10 m point at least 25 m from the others but near its ends and its crossings
      const free = s => s > 40 && (!Bt || s < F.L - 40) && cross.every(x => Math.abs(x.s - s) > 60);
      for (let i = 0; ok && i < c.n; i++) {
        const s = i * c.ds; if (!free(s)) continue;
        for (const f of mains) { const q = nearestOn(f.c, c.X[i], c.Z[i], 25); if (q) { ok = false; break; } }
        for (const g of L) { const q = nearestOn(g.c, c.X[i], c.Z[i], 20); if (q) { ok = false; break; } }
      }
      if (!ok) continue;
      const e = { id, cls: 'local', ...ROADS.local, ctrl, c, bb: bbox(c), ends: [{ edge: A.e.id, s: A.i * Fa.ds }, Bt ? { edge: Bt.e.id, s: Bt.i * fine(Bt.e).ds } : null], nodes: [], cross, tile: [ti, tj] };
      L.push(e); R.edges.set(id, e); made++;
      // its junctions
      for (let k = 0; k < 2; k++) {
        const a = e.ends[k]; if (!a) continue;
        const j = `A${id}/${k}`, s = k ? F.L : 0;
        addNode(e, s, j); node(j, { e: id, s }); const f = R.edges.get(a.edge); addNode(f, a.s, j); node(j, { e: f.id, s: a.s });
      }
      cross.forEach((x, k) => {
        const j = `X${id}/${x.other}/${k}`, f = R.edges.get(x.other);
        addNode(e, x.s, j); node(j, { e: id, s: x.s }); addNode(f, x.os, j); node(j, { e: f.id, s: x.os });
        if (f.cls === 'local') (f.cross ||= []).push({ s: x.os, other: id, os: x.s });
        else (f.side ||= []).push({ s: x.os, other: id });                  // (a main road's heights don't depend on it: only noted)
        if (f.cls === 'local') { const G = FINE.get(f.id); if (G) { G.H = heightsOf(f, G); } }
      });
    }
    return L;
  };

  // ---- what the sim asks ----
  R.edge = id => R.edges.get(id);
  R.fine = fine;
  R.lim = lim;
  /** The roads within a box (the local roads of the tiles it touches built first). */
  R.edgesIn = (x0, z0, x1, z1) => {
    const out = mainsNear(x0, z0, x1, z1);
    for (let tj = Math.floor(z0 / TILE); tj <= Math.floor(z1 / TILE); tj++) for (let ti = Math.floor(x0 / TILE); ti <= Math.floor(x1 / TILE); ti++) for (const e of tileOf(ti, tj)) if (overlap(e.bb, [x0, z0, x1, z1])) out.push(e);
    return out;
  };
  /** The nearest road point within maxD of (x, z): { e, i (fractional, of its metre points), d } or null. */
  R.nearest = (x, z, maxD = 50) => {
    let best = null;
    for (const e of R.edgesIn(x - maxD, z - maxD, x + maxD, z + maxD)) {
      const c = nearestOn(e.c, x, z, maxD + 10); if (!c) continue;
      const f = refine(e, c.i, x, z, maxD); if (!f) continue;
      if (!best || f.d < best.d) best = { e, i: f.i, d: f.d };
    }
    return best;
  };
  /** The nearest point of a main road within maxD of (x, z), no tile built for it (#390: the region's map, zoomed out). */
  R.nearestMain = (x, z, maxD = 50) => {
    let best = null;
    for (const e of mainsNear(x - maxD, z - maxD, x + maxD, z + maxD)) {
      if (e.cls !== 'main') continue;
      const c = nearestOn(e.c, x, z, maxD + 10); if (!c) continue;
      const f = refine(e, c.i, x, z, maxD); if (!f) continue;
      if (!best || f.d < best.d) best = { e, i: f.i, d: f.d };
    }
    return best;
  };
  /** Going along e from point i in dir (1: to its end, -1: to its start): the next junction, and the roads out of it. */
  R.branches = (e, i, dir) => {
    const F = fine(e), s = i * F.ds;
    const nx = dir > 0 ? e.nodes.find(q => q.s > s + 0.5) : [...e.nodes].reverse().find(q => q.s < s - 0.5);
    if (!nx) return null;
    const out = [];
    for (const b of R.junctions.get(nx.j) || []) {
      const f = R.edges.get(b.e), G = fine(f), ib = b.s / G.ds;
      for (const d of [1, -1]) {
        if (f === e && d === -dir) continue;                                 // (not back the way it came)
        if (d > 0 ? ib >= G.n - 1.5 : ib <= 0.5) continue;                  // (that way it ends here)
        out.push({ e: f, i: ib, dir: d });
      }
    }
    return { node: nx.j, i: nx.s / F.ds, out };
  };
  // a start: the town nearest the middle with two roads or more, on its first road, 60 m out of it
  const t0 = T.filter(t => t.roads.length >= 2).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] || T[0];
  if (t0 && t0.roads.length) {
    const e = R.edges.get(t0.roads[0]), F = fine(e), atStart = e.ends[0].town === t0.id;
    R.start = { e, i: atStart ? 60 / F.ds : F.n - 1 - 60 / F.ds, dir: atStart ? 1 : -1, town: t0 };
  }

  // ---- routes (#390) ----
  // A point: { town } (its middle, where its main roads meet) or { e: a road's id, s: metres along it }. Its key ('T12',
  // 'm40@1234', 'l3_-2_1@310') is what a route's record is kept by, with the region's seed and the car.
  R.pointKey = p => p.town != null ? 'T' + p.town : `${p.e}@${Math.round(p.s)}`;
  R.parsePoint = k => {
    k = String(k); let m = /^T(\d+)$/.exec(k);
    if (m) return T[+m[1]] ? { town: +m[1] } : null;
    m = /^([ml][\w-]*)@(\d+)$/.exec(k); if (!m) return null;
    if (m[1][0] === 'l') { const t = /^l(-?\d+)_(-?\d+)_/.exec(m[1]); if (!t) return null; tileOf(+t[1], +t[2]); }
    const e = R.edges.get(m[1]); return e ? { e: e.id, s: Math.min(+m[2], fine(e).L) } : null;
  };
  // where it is: { e, s } on a road (a town: its first main road's end there), x, z
  const pointOn = p => {
    if (p.town != null) { const t = T[p.town], e = R.edges.get(t.roads[0]); return { e, s: e.ends[0].town === t.id ? 0 : fine(e).L, x: t.x, z: t.z, node: 'T' + t.id }; }
    const e = R.edges.get(p.e); if (!e) return null;
    const F = fine(e), i = clamp(p.s / F.ds, 0, F.n - 1), a = Math.floor(i), b = Math.min(F.n - 1, a + 1);
    return { e, s: i * F.ds, x: F.X[a] + (F.X[b] - F.X[a]) * (i - a), z: F.Z[a] + (F.Z[b] - F.Z[a]) * (i - a), node: null };
  };
  R.pointAt = p => { const q = pointOn(p); return q && { x: q.x, z: q.z }; };
  /** A point's name as a driver says it: a town's, or "<road> km 3.4". */
  R.pointName = p => {
    if (p.town != null) return T[p.town].name;
    const e = R.edges.get(p.e); if (!e) return '?';
    const where = e.cls === 'main' ? `${T[e.ends[0].town].name} – ${T[e.ends[1].town].name}` : `a local road off ${T[R.edges.get(e.ends[0].edge).ends[0].town].name} – ${T[R.edges.get(e.ends[0].edge).ends[1].town].name}`;
    return `${where}, km ${(p.s / 1000).toFixed(1)}`;
  };
  /**
   * The quickest way by road from A to B (at each road's limit: a main road's 90, a local one's 70; a town's 50 within its
   * radius), through the junctions of the main roads and of the local roads in A's and B's tiles: { A, B, legs, L, t }
   * or null (none). legs: [{ e (the road), a, b (its metre points, from and to), dir (1 along it, -1 back) }], one per
   * road in turn; L its metres, t its seconds at the limits. dir0: the way the car faces at A (on a road): the other
   * costs a minute (it turns round).
   */
  R.route = (A, B, { dir0 = 0 } = {}) => {
    const pa = pointOn(A), pb = pointOn(B); if (!pa || !pb) return null;
    // the local roads allowed: those of A's and B's tiles (built first), so other tiles built or not change nothing
    const okLocal = new Set();
    for (const p of [pa, pb]) {
      const ti = Math.floor(p.x / TILE), tj = Math.floor(p.z / TILE);
      for (const e of tileOf(ti, tj)) okLocal.add(e.id);
      if (p.e.cls === 'local') okLocal.add(p.e.id);
    }
    const okEdge = e => e.cls !== 'local' || okLocal.has(e.id);
    const okNode = j => (R.junctions.get(j) || []).every(b => okEdge(R.edges.get(b.e)));
    const speed = e => e.lim / 3.6;
    // the time from s0 to s1 along e (a main road's town ends at 50)
    const cost = (e, s0, s1) => {
      const a = Math.min(s0, s1), b = Math.max(s0, s1); let slow = 0;
      if (e.cls === 'main') { const L = e.c.L; for (let k = 0; k < 2; k++) { const r = T[e.ends[k].town].radius, x0 = k ? L - r : 0, x1 = k ? L : r; slow += Math.max(0, Math.min(b, x1) - Math.max(a, x0)); } }
      return (b - a - slow) / speed(e) + slow / (50 / 3.6);
    };
    // the next allowed node along e from s, its way (dir): { j, s } or null
    const nextNode = (e, s, dir) => {
      const L = e.nodes; if (dir > 0) { for (const q of L) if (q.s > s + 0.5 && okNode(q.j)) return q; }
      else for (let k = L.length - 1; k >= 0; k--) { const q = L[k]; if (q.s < s - 0.5 && okNode(q.j)) return q; }
      return null;
    };
    // Dijkstra over the junctions (few hundred): the starts, A's node or its road's next nodes either way
    const dist = new Map(), prev = new Map(), done = new Set(), open = new Map();
    const relax = (j, d, via) => { if (done.has(j)) return; const o = dist.get(j); if (o == null || d < o - 1e-9) { dist.set(j, d); prev.set(j, via); open.set(j, d); } };
    const END = '#B';
    const toB = (e, s, dir) => { if (pb.node || pb.e !== e) return null; const ds = pb.s - s; return ds * dir > 0.5 || Math.abs(ds) <= 0.5 ? pb.s : null; };
    const fromAt = (e, s, d0, via0) => {                         // from point s of e, both ways: the next nodes, or B on the way
      for (const dir of [1, -1]) {
        if (dir < 0 && e.oneway) continue;                               // (one way only: from its start to its end)
        const turn = dir0 && dir !== dir0 && !pa.node && via0 === null ? 60 : 0, nb = nextNode(e, s, dir), sb = toB(e, s, dir);
        if (sb != null && (!nb || (sb - nb.s) * dir <= 0)) relax(END, d0 + turn + cost(e, s, sb), { from: via0, e, s0: s, s1: sb, dir });
        if (nb) relax(nb.j, d0 + turn + cost(e, s, nb.s), { from: via0, e, s0: s, s1: nb.s, dir });
      }
    };
    if (pa.node) { dist.set(pa.node, 0); prev.set(pa.node, null); open.set(pa.node, 0); }
    else fromAt(pa.e, pa.s, 0, null);
    while (open.size) {
      let j = null, d = Infinity; for (const [k, v] of open) if (v < d || (v === d && k < j)) { d = v; j = k; }
      open.delete(j); done.add(j);
      if (j === END || j === pb.node) break;
      for (const b of R.junctions.get(j) || []) { const e = R.edges.get(b.e); if (okEdge(e)) fromAt(e, b.s, d, j); }
    }
    const goal = pb.node || END; if (!done.has(goal)) return null;
    const steps = []; for (let j = goal; prev.get(j); j = prev.get(j).from) steps.unshift(prev.get(j));
    if (!steps.length) return null;                                  // (A is B)
    // the legs: a road at a time (steps along one road the same way are one leg)
    const legs = [];
    for (const st of steps) {
      const F = fine(st.e), a = Math.round(st.s0 / F.ds), b = Math.round(st.s1 / F.ds), last = legs[legs.length - 1];
      if (last && last.e === st.e && last.dir === st.dir) last.b = b; else legs.push({ e: st.e, a, b, dir: st.dir });
    }
    let L = 0; for (const g of legs) L += Math.abs(g.b - g.a) * fine(g.e).ds;
    return { A, B, legs, L, t: dist.get(goal) };
  };
  /**
   * Its turns, as a driver is told them: at each change of road, { at (m along the route), leg (the one it turns onto),
   * angle (rad, + left), turn ('straight' | 'slight left' | 'left' | 'sharp left' | the same right), others (roads there
   * it doesn't take) }; and last { at: L, turn: 'arrive' }.
   */
  R.routeTurns = route => {
    const out = []; let at = 0;
    const head = (g, i, k) => { const F = fine(g.e), a = clamp(i, 0, F.n - 1), b = clamp(i + k * g.dir, 0, F.n - 1); return Math.atan2(F.X[b] - F.X[a], F.Z[b] - F.Z[a]); };
    route.legs.forEach((g, k) => {
      const F = fine(g.e); at += Math.abs(g.b - g.a) * F.ds;
      const h = route.legs[k + 1]; if (!h) return;
      const hin = head(g, g.b, -15) + Math.PI, hout = head(h, h.a, 15);  // (the way in: from 15 m before, reversed)
      let t = hout - hin; t = Math.atan2(Math.sin(t), Math.cos(t));       // (+: left, as the sim's bends: a heading atan2(x, z) grows turning left)
      const br = R.branches(g.e, g.b - g.dir, g.dir), others = br ? br.out.length - 1 : 0, A = Math.abs(t) * 180 / Math.PI, side = t > 0 ? 'left' : 'right';
      out.push({ at, leg: k + 1, angle: t, turn: A < 20 ? 'straight' : A < 45 ? 'slight ' + side : A < 120 ? side : 'sharp ' + side, others });
    });
    out.push({ at, leg: route.legs.length - 1, angle: 0, turn: 'arrive', others: 0 });
    return out;
  };
  /** A route between two towns from dice r() (0..1): from d0 to d1 m apart as the crow flies (none such: the nearest). */
  R.randomRoute = (r, d0 = 3000, d1 = 12000) => {
    const a = T[Math.floor(r() * T.length)], c = T.filter(t => t !== a && Math.hypot(t.x - a.x, t.z - a.z) >= d0 && Math.hypot(t.x - a.x, t.z - a.z) <= d1);
    const b = c.length ? c[Math.floor(r() * c.length)] : T.filter(t => t !== a).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
    return R.route({ town: a.id }, { town: b.id });
  };
  return R;
}
