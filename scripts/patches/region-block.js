// ---------- a region (#388): a road network 100 km on a side, to drive freely ----------
// The roads come from public/sim/region-gen.js (a seed: towns, main roads between them, local roads, their junctions,
// heights and limits; loaded when first asked for). The world is the endless road's 400 m window moving with the car
// (END.on, END.reg = REG: endShift, endWork and the rest as they are), with the region's hooks in its functions:
// regFill shapes the ground for every road near the strip being built (each cell by the road whose edge is nearest:
// its height, flat across the bed, a bank back into the hills; paved within its half width), regSlice makes TRACK the
// road the car is on (120 m behind, 450 ahead, on through the junctions the straightest way), regFollow keeps the car's
// place on it (another road once it has left this one), regLines / regSigns the main roads' lines and the signs (the
// limits each way, the towns' names). END.sCar and END.sl are the slice's points, so the limits (endLim), the network's
// inputs and the pace notes read it as the endless road's stretch. No traffic yet, no laps: a run is the distance driven.
// The motorway (#391, at the end): its bridges' decks (regDecks: BRIDGES), their meshes, the barrier (drawn, and met:
// regBarrierHit), its exits' boards; the lines, signs and minimap by the roads' classes; one-way roads walked their way.
const REG = { R: null, mod: null, seed: null, cur: null, odo: 0, zoom: 1, lims: null, pe: null, pi: null, pd: null };
const REG_ZOOMS = [600, 1200, 2500, 5000, 10000, 25000, 100000];   // the minimap's width, m
const REG_RAD = { main: END_RAD, local: 18 };                      // the ground shaped for a road out to so far from its middle
REG_RAD.motorway ??= END_RAD; REG_RAD.ramp ??= 18;                  // (#395: a real place's motorways and slip roads)
// a real place (#395): its files made by scripts/regions/import-osm.mjs (public/regions/<name>/), read by region-data.js
const REG_PLACES = [{ name: 'cluj', title: 'Cluj-Napoca' }];
const regDataLoad = async () => REG.dmod ||= await import(new URL('region-data.js', import.meta.url).href);
const regLoad = async () => REG.mod ||= await import(new URL('region-gen.js', import.meta.url).href);
const regKm = m => endKm(m);
// the region from the menu (seed: the region; a new one if none; '@name': a real place's)
async function regStart(seed) {
  if (!endCan() || REG.busy) return;
  REG.busy = true; showBusy('Building the region…');
  try {
    seed = String(seed || endNewSeed());
    if (seed[0] === '@') { showBusy('Loading ' + (REG_PLACES.find(p => '@' + p.name === seed)?.title || seed.slice(1)) + '…'); if (!REG.R || REG.R.seed !== seed) REG.R = await (await regDataLoad()).loadPlace(new URL(`../regions/${seed.slice(1)}/`, location.href)); }
    else { const mod = await regLoad(); if (!REG.R || REG.R.seed !== seed) REG.R = mod.createRegion({ seed, terrain: endTerrain }); }
  } catch (e) { REG.busy = false; showBusy(''); flash('The region could not be built: ' + e.message, '#ff8a7a', 4); return; }
  REG.busy = false; showBusy('');
  if (!endCan()) return;
  if (AI.training) aiTrain(false);
  if (AI.preview) aiPreviewEnd();
  if (!END.on) {
    END.prev = { course: COURSE, mine: trkMine(), road: ROAD, surf: SURF };
    if (!MP.on && !trkNow()) trkSet('carsim.course.mine', COURSE);
  }
  clearBots(); trafClear();
  const R = REG.R, st = R.start, F = R.fine(st.e), i = Math.round(st.i);
  REG.seed = seed; END.reg = REG; END.seed = 'R' + seed; WORLD_NO++;
  const keep = !!AI.w;
  END.on = true; ROAD = true; SURF = SURFACES.earth;
  COURSE = { wp: [0, 40, 80].map(k => { const q = clamp(i + k * st.dir, 0, F.n - 1); return [+F.X[q].toFixed(2), +F.Z[q].toFixed(2)]; }), base: 'earth', road: true, ops: [], bridges: [], noBridge: [], endless: END.seed };
  if (keep) { AI.key = aiKey(); aiSave(); }
  AI.drive = false;
  regRestart();
  document.getElementById('arrow').style.visibility = 'hidden';
  trkSet('carsim.region', { seed });
  trkShow(); aiShow();
}
// off it (the endless road or a course next): nothing of it left in END
function regOff() { END.reg = null; REG.lims = null; REG.cur = null; }
// the cells i0..i1, j0..j1 (their hills and grass just built): every road near them, by the one whose edge is nearest
function regRoads(i0, i1, j0, j1) {
  const E = END, R = REG.R, D = E.D, ox = E.ox - HALF, oz = E.oz - HALF, rc = Math.ceil(END_RAD / CELL), span = 2 * rc + 1;
  // (#395) a real place's ground: its elevation map (the importer's, opened and smoothed), with the countryside's finest ripples
  if (R.real) for (let j = j0; j <= j1; j++) { const z = oz + j * CELL; for (let i = i0; i <= i1; i++) { const x = ox + i * CELL; B[j * V + i] = R.terrain(x, z) + 0.12 * n1(x / 6.5, z / 6.5) + 0.03 * n2(x / 1.9, z / 1.9); } }
  const x0 = ox + i0 * CELL - END_RAD, x1 = ox + i1 * CELL + END_RAD, z0 = oz + j0 * CELL - END_RAD, z1 = oz + j1 * CELL + END_RAD;
  const roads = R.edgesIn(x0, z0, x1, z1); if (!roads.length) return;   // (ox + i * CELL: a cell's place in the world's own metres)
  const w = i1 - i0 + 1, n = w * (j1 - j0 + 1);
  // each cell's two nearest roads (by the edge of their asphalt, from points 3 m apart): their indices and points
  const d1 = new Float32Array(n).fill(1e9), d2 = new Float32Array(n).fill(1e9), r1 = new Int16Array(n).fill(-1), r2 = new Int16Array(n).fill(-1), s1 = new Int32Array(n), s2 = new Int32Array(n);
  const FS = roads.map(e => R.fine(e)), STRIDE = 3, SK = roads.map(e => R.skips ? R.skips(e) : []);   // (SK, #391: where each is on a deck)
  if (!endDT) { endDT = new Float64Array(span * span); for (let dj = -rc; dj <= rc; dj++) for (let di = -rc; di <= rc; di++) endDT[(dj + rc) * span + di + rc] = Math.hypot(di, dj) * CELL; }
  roads.forEach((e, r) => {
    const F = FS[r], rr = Math.ceil(REG_RAD[e.cls] / CELL), half = e.half, last = F.n - 1;
    for (let s = 0; ; s = Math.min(s + STRIDE, last)) {
      const X = F.X[s], Z = F.Z[s]; if (X < x0 || X > x1 || Z < z0 || Z > z1) { if (s === last) break; continue; }
      const ci = Math.round((X - ox) / CELL), cj = Math.round((Z - oz) / CELL);
      const a0 = Math.max(-rr, i0 - ci), a1 = Math.min(rr, i1 - ci), b0 = Math.max(-rr, j0 - cj), b1 = Math.min(rr, j1 - cj);
      for (let dj = b0; dj <= b1; dj++) {
        const row = (dj + rc) * span + rc, q0 = (cj + dj - j0) * w + ci - i0;
        for (let di = a0; di <= a1; di++) {
          const d = endDT[row + di] - half, q = q0 + di;
          if (d < d1[q]) { if (r1[q] !== r) { d2[q] = d1[q]; r2[q] = r1[q]; s2[q] = s1[q]; } d1[q] = d; r1[q] = r; s1[q] = s; }
          else if (d < d2[q] && r1[q] !== r) { d2[q] = d; r2[q] = r; s2[q] = s; }
        }
      }
      if (s === last) break;
    }
  });
  // where a cell is on a road: its segment there (within the points around the nearest), how far across, the height
  const on = (F, s, x, z) => {
    let best = null;
    for (let a = Math.max(0, s - STRIDE); a <= Math.min(F.n - 2, s + STRIDE - 1); a++) {
      const ex = F.X[a + 1] - F.X[a], ez = F.Z[a + 1] - F.Z[a], l2 = ex * ex + ez * ez || 1, t = ((x - F.X[a]) * ex + (z - F.Z[a]) * ez) / l2, tc = clamp(t, 0, 1);
      const px = F.X[a] + ex * tc, pz = F.Z[a] + ez * tc, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { d, h: F.H[a] + (F.H[a + 1] - F.H[a]) * tc };
    }
    return best;
  };
  for (let j = j0; j <= j1; j++) {
    const z = oz + j * CELL;
    for (let i = i0; i <= i1; i++) {
      const q = (j - j0) * w + i - i0; if (r1[q] < 0) continue;
      const x = ox + i * CELL, k = j * V + i;
      let e = roads[r1[q]], p = on(FS[r1[q]], s1[q], x, z), o = null, po = null;
      if (r2[q] >= 0) { const f = roads[r2[q]], p2 = on(FS[r2[q]], s2[q], x, z); if (d2[q] < d1[q] + 2 && p2.d - f.half < p.d - e.half) { o = e; po = p; e = f; p = p2; } else { o = f; po = p2; } }
      // (#391) a road where it is on a bridge's deck shapes no ground: the road under it does (the ground kept under the deck)
      let cap = Infinity;
      const deckd = (r, s) => SK[r].length > 0 && SK[r].some(u => s * FS[r].ds > u[0] && s * FS[r].ds < u[1]);
      if (deckd(e === roads[r1[q]] ? r1[q] : r2[q], e === roads[r1[q]] ? s1[q] : s2[q])) {
        cap = p.h - 1.3;
        if (!o) { if (B[k] > cap) { B[k] = cap; } continue; }
        [e, p, o, po] = [o, po, e, p];
      }
      if (o && deckd(o === roads[r1[q]] ? r1[q] : r2[q], o === roads[r1[q]] ? s1[q] : s2[q])) cap = Math.min(cap, po.h - 1.3);
      const d = p.d, rad = REG_RAD[e.cls]; if (d > rad) { if (B[k] > cap) B[k] = cap; continue; }
      const wgt = d <= e.flat ? 0 : smooth(clamp((d - e.flat) / clamp(2.5 * Math.abs(p.h - B[k]), 4, rad - e.flat), 0, 1));
      // (#391) between a bridge's road and the one beside it at another height (or a ramp and its carriageway): one bank
      // from the one's bed to the other's, not each into the hills (a wall of earth where they met); eased out over the
      // last 6 m of the other's reach
      let h = lerp(p.h, B[k], wgt);
      if (o && (e.bridges?.length || o.bridges?.length) && d > e.flat && po.d > o.flat && po.d < REG_RAD[o.cls]) {
        const hb = lerp(p.h, po.h, smooth((d - e.flat) / (d - e.flat + po.d - o.flat)));
        h = lerp(h, hb, smooth(clamp((REG_RAD[o.cls] - po.d) / 6, 0, 1)) * smooth(clamp((Math.abs(po.h - p.h) - 0.5) / 1.5, 0, 1)));
      }
      B[k] = Math.min(cap, h); D[k] = d - e.half + ROAD_HALF;
      RM[k] = d < e.half ? 1 : 0; C[k] = d < e.flat + 2 ? 0.3 : 0;
      GRASS[k] = GRASS[k] * smooth(clamp((d - e.half - 1) / 5, 0, 1));
    }
  }
}
// what endFill does after the roads (the ground as built, to the drawing)
function regFillEnd(i0, i1, j0, j1) {
  const F = AI.freshC;
  for (let j = j0; j <= j1; j++) { const r = j * V; H.set(B.subarray(r + i0, r + i1 + 1), r + i0); if (F) F.set(C.subarray(r + i0, r + i1 + 1), r + i0); }
  markDirty(i0, j0, i1, j1);
}
// the way on from a road's point (dir along it), through junctions the straightest way: points, each with its road,
// point and way; going `len` m (stops at a dead end or the region's edge)
// (back: the way behind the car, against a one-way road's way: by default the walk from REG.cur against its way, regSlice's #391)
function regWalk(e, i, dir, len, back = !!REG.cur && e === REG.cur.e && i === REG.cur.i && dir === -REG.cur.dir) {
  const R = REG.R, out = [];
  let F = R.fine(e), at = i, guard = 0;
  while (out.length < len && guard++ < 50) {
    const br = R.branches(e, at, dir, back), stop = br ? br.i : dir > 0 ? F.n - 1 : 0;
    for (let k = Math.round(at); dir > 0 ? k <= stop : k >= stop; k += dir) {
      if (out.length && out[out.length - 1].e === e && out[out.length - 1].i === k) continue;
      out.push({ e, i: k, dir }); if (out.length >= len) return out;
    }
    if (!br || !br.out.length) break;
    // on: the branch whose first metres turn least from the way here
    const k0 = clamp(Math.round(br.i) - 5 * dir, 0, F.n - 1), k1 = clamp(Math.round(br.i), 0, F.n - 1);
    const hIn = Math.atan2(F.X[k1] - F.X[k0], F.Z[k1] - F.Z[k0]);
    let best = null, bt = Infinity;
    for (const o of br.out) {
      const G = R.fine(o.e), a = clamp(Math.round(o.i), 0, G.n - 1), b = clamp(a + 8 * o.dir, 0, G.n - 1);
      let t = Math.atan2(G.X[b] - G.X[a], G.Z[b] - G.Z[a]) - hIn; t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) + (o.e === e ? 0 : e.cls === 'ramp' && o.e.cls === 'ramp' ? 1 : 0.1);   // (#391: on along the same road when it goes on, a ramp leaving a motorway at 1°; off a ramp, not onto the next)
      if (t < bt) { bt = t; best = o; }
    }
    e = best.e; dir = best.dir; at = best.i; F = R.fine(e);
    at = dir > 0 ? Math.ceil(at) : Math.floor(at);
  }
  return out;
}
// TRACK: the road the car is on, END_BACK behind and END_AHEAD ahead (its way), and what each point of it is
function regSlice() {
  const E = END, c = REG.cur; if (!c) return;
  const back = regWalk(c.e, c.i, -c.dir, END_BACK + 1).reverse().map(p => ({ ...p, dir: -p.dir })), ahead = regWalk(c.e, c.i, c.dir, END_AHEAD + 1);
  const pts = back.concat(ahead.slice(1));
  const R = REG.R, P = [], n = pts.length, lims = new Uint8Array(n);
  REG.pe = pts.map(p => p.e); REG.pi = pts.map(p => p.i); REG.pd = pts.map(p => p.dir);
  pts.forEach((p, k) => { const F = R.fine(p.e); P.push({ x: F.X[p.i] - E.ox, z: F.Z[p.i] - E.oz }); lims[k] = R.lim(p.e, p.dir)[p.i]; });
  if (P.length < 2) P.push({ x: P[0].x + 0.5, z: P[0].z });
  const curve = endCurve(P), len = P.length - 1;
  TRACK = { curve, len, pts: curve.getSpacedPoints(len), gates: [], half: 8, crossings: [], bridges: [], rejected: [], cross: null, bank: null, grade: null, even: null, open: true };
  REG.lims = lims;
  E.sCar = back.length - 1; E.sl = { s0: 0, s1: len, ref: E.sCar };
  if (AI.dst) AI.dst.i = -1;
  AI.demoCk = null;
  regLines();
}
// where the car is: on the stretch (near its last point), else the nearest road (it turned off), heading its way
function regFollow(wide) {
  const E = END, R = REG.R, x = car.pos.x + E.ox, z = car.pos.z + E.oz;
  if (!wide && REG.pe) {
    let bi = E.sCar, bd = Infinity;
    for (let s = Math.max(0, E.sCar - 40); s <= Math.min(TRACK.pts.length - 1, E.sCar + 60); s++) { const p = TRACK.pts[s], d = (p.x + E.ox - x) ** 2 + (p.z + E.oz - z) ** 2; if (d < bd) { bd = d; bi = s; } }
    const e = REG.pe[bi], half = e ? e.half : 6;
    if (Math.sqrt(bd) < half + 6) { E.sCar = bi; E.off = Math.sqrt(bd); REG.cur = { e, i: REG.pi[bi], dir: REG.pd[bi] }; return; }
  }
  const nr = R.nearest(x, z, wide ? 300 : 40, car.pos.y);              // (#391: on a bridge, its road)
  if (!nr) { E.off = 99; return; }
  const F = R.fine(nr.e), i = clamp(Math.round(nr.i), 0, F.n - 1), a = Math.max(0, i - 1), b = Math.min(F.n - 1, i + 1);
  if (!wide && REG.pe) for (let k = 0; k < REG.pe.length; k++) if (REG.pe[k] === nr.e && Math.abs(REG.pi[k] - i) <= 2) { E.sCar = k; E.off = nr.d; return; }   // (beside the stretch: no new one)
  const dir = nr.e.oneway || (F.X[b] - F.X[a]) * fwd.x + (F.Z[b] - F.Z[a]) * fwd.z >= 0 ? 1 : -1;   // (#391: a one-way road, its way)
  REG.cur = { e: nr.e, i, dir }; E.off = nr.d;
  regSlice();
}
// the roads' lines, not across a junction: a main road's edges and dashed middle; a motorway carriageway's edges and the
// dashes between its lanes (not where it narrows into its towns); a ramp's edges (not where it runs beside its
// carriageway); local roads none. On a bridge they are on its deck (#391: surfaceAt at the road's own height). Then the
// decks, the motorway's barrier and the signs.
const REG_LINES = { main: e => [[e.half - 1.5], [-(e.half - 1.5)], [0, 3, 9]], motorway: () => [[3.6], [-3.6], [0, 6, 18]], ramp: () => [[1.85], [-1.85]] };   // [offset, dash, every] (m)
function regLines() {
  regDecks();
  if (AI_WK) return;
  const E = END, R = REG.R, pos = [], m = HALF - 20;
  let yr = 0;
  const y = (x, z) => surfaceAt(x, z, yr + 0.5) + 0.012;
  const quad = (ax, az, bx, bz, cx, cz, dx, dz) => {
    pos.push(ax, y(ax, az), az, cx, y(cx, cz), cz, bx, y(bx, bz), bz, bx, y(bx, bz), bz, cx, y(cx, cz), cz, dx, y(dx, dz), dz);
  };
  for (const e of R.edgesIn(E.ox - m, E.oz - m, E.ox + m, E.oz + m)) {
    const LN = REG_LINES[e.cls]; if (!LN) continue;
    const F = R.fine(e), lines = LN(e), taper = REG.mod?.MOTORWAY?.TAPER ?? 300;
    const gaps = e.cls === 'motorway' ? [[-1, taper], [F.L - taper, F.L + 1]] : e.nodes.map(q => { const t = q.j[0] === 'T'; let w = t ? 22 : q.j[0] === 'I' ? 11 : 9; if (q.j[0] === 'X') { const o = (R.junctions.get(q.j) || []).find(b => b.e !== e.id); if (o) w = R.edge(o.e).half + 3; } return [q.s - w, q.s + w]; });
    if (e.cls === 'ramp') gaps.push(e.exit ? [-1, 200] : [F.L - 200, F.L + 1]);
    for (let s = 0; s < F.n - 1; s++) {
      const x0 = F.X[s] - E.ox, z0 = F.Z[s] - E.oz, x1 = F.X[s + 1] - E.ox, z1 = F.Z[s + 1] - E.oz;
      if (Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x1), Math.abs(z1)) > m) continue;
      const sm = s * F.ds; if (gaps.some(g => sm > g[0] && sm < g[1])) continue;
      const l0 = Math.hypot(x1 - x0, z1 - z0) || 1, t0x = (x1 - x0) / l0, t0z = (z1 - z0) / l0, nb = Math.min(F.n - 1, s + 2);
      const l1 = Math.hypot(F.X[nb] - F.X[s + 1], F.Z[nb] - F.Z[s + 1]) || 1, t1x = nb > s + 1 ? (F.X[nb] - F.X[s + 1]) / l1 : t0x, t1z = nb > s + 1 ? (F.Z[nb] - F.Z[s + 1]) / l1 : t0z;
      const strip = (off, w) => quad(x0 - t0z * (off + w), z0 + t0x * (off + w), x0 - t0z * (off - w), z0 + t0x * (off - w), x1 - t1z * (off + w), z1 + t1x * (off + w), x1 - t1z * (off - w), z1 + t1x * (off - w));
      yr = F.H[s];
      for (const [off, dash, every] of lines) if (!dash || Math.floor(sm) % every < dash) strip(off, dash ? 0.065 : 0.075);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  if (!END_LINE.mesh) {
    END_LINE.mat = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.75, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    END_LINE.mesh = new THREE.Mesh(g, END_LINE.mat); END_LINE.mesh.frustumCulled = false; END_LINE.mesh.receiveShadow = true; END_LINE.mesh.renderOrder = 1; scene.add(END_LINE.mesh);
  } else { END_LINE.mesh.geometry.dispose(); END_LINE.mesh.geometry = g; }
  END_LINE.mesh.visible = true;
  regDeckMeshes(); regBarrier();
  regSigns();
}
// a town's name board: white, a black edge, its name
function regNameTex(name) {
  const key = 'n:' + name; if (END_SIGN.tex.has(key)) return END_SIGN.tex.get(key);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#111'; g.lineWidth = 7; g.strokeRect(8, 8, 240, 80);
  g.fillStyle = '#111'; let f = 44; g.font = `bold ${f}px Arial, sans-serif`; while (g.measureText(name).width > 220 && f > 18) g.font = `bold ${--f}px Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 128, 50);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; END_SIGN.tex.set(key, t); return t;
}
// the signs of the roads in the world, each way on its right: a limit where it changes, a town's name where it starts
function regSigns() {
  if (AI_WK) return;
  const E = END, R = REG.R, m = HALF - 20, list = [];                 // [key, x, z, rot, height]
  for (const e of R.edgesIn(E.ox - m, E.oz - m, E.ox + m, E.oz + m)) {
    const F = R.fine(e), sk = R.skips ? R.skips(e) : [];
    for (const dir of e.oneway ? [1] : [1, -1]) {                       // (#391: a one-way road, its way only)
      const L = R.lim(e, dir), off = e.half + (e.cls === 'motorway' ? 3 : 1.8);
      const put = (key, i, h) => {
        const a = clamp(i, 0, F.n - 2), tx = (F.X[a + 1] - F.X[a]) * dir, tz = (F.Z[a + 1] - F.Z[a]) * dir, l = Math.hypot(tx, tz) || 1;
        const x = F.X[i] - E.ox - tz / l * off, z = F.Z[i] - E.oz + tx / l * off, s = i * F.ds;
        if (Math.abs(x) < m && Math.abs(z) < m && !e.nodes.some(q => Math.abs(q.s - s) < 14) && !sk.some(q => s > q[0] - 20 && s < q[1] + 20)) list.push([key, x, z, Math.atan2(-tx, -tz), h]);
      };
      for (let k = 1; k < F.n; k++) {
        const i = dir > 0 ? k : F.n - 1 - k, prev = i - dir;
        if (L[i] === L[prev]) continue;
        put('v' + L[i], i, 2);
        if (e.cls === 'main' && L[i] === 50) {                         // (into a town: its name, a little after)
          const t = REG.R.towns[e.ends[dir > 0 ? 1 : 0]?.town], near = t && Math.hypot(F.X[i] - t.x, F.Z[i] - t.z) < t.radius + 60;
          if (near) put('n:' + t.name, clamp(i + 8 * dir, 0, F.n - 1), 1.7);
        }
      }
      if (e.cls === 'motorway') for (const q of e.nodes) {               // (#391: an exit's boards, 1 km and 400 m before it; the limit again after a way on)
        if (q.j[0] !== 'D') continue;
        const i = Math.round(q.s / F.ds);
        if (q.j.endsWith('1')) { const k = clamp(i + Math.round(150 / F.ds), 0, F.n - 1); put('v' + L[k], k, 2); continue; }
        const r = (R.junctions.get(q.j) || []).map(b => R.edge(b.e)).find(f => f.cls === 'ramp'); if (r?.town == null) continue;
        for (const back of [1000, 400]) put(`x:${back}:${R.towns[r.town].name}`, clamp(i - Math.round(back / F.ds), 0, F.n - 1), 2.4);
      }
    }
  }
  if (END_SIGN.group) { scene.remove(END_SIGN.group); for (const c of END_SIGN.group.children) c.dispose(); }
  const G = END_SIGN.group = new THREE.Group(); G.name = 'region signs'; scene.add(G);
  const geo = END_SIGN.geo ||= { pole: new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, 0.5, 0), disc: new THREE.CircleGeometry(0.42, 28), tri: new THREE.PlaneGeometry(0.95, 0.95), board: new THREE.PlaneGeometry(0.5, 0.62), back: new THREE.CircleGeometry(0.42, 28).rotateY(Math.PI) };
  geo.name ||= new THREE.PlaneGeometry(1.5, 0.56); geo.nameBack ||= new THREE.PlaneGeometry(1.5, 0.56).rotateY(Math.PI);
  geo.exit ||= new THREE.PlaneGeometry(3.2, 1.3); geo.exitBack ||= new THREE.PlaneGeometry(3.2, 1.3).rotateY(Math.PI);
  const poleMat = END_SIGN.pole ||= new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.5, metalness: 0.4 });
  const backMat = END_SIGN.back ||= new THREE.MeshStandardMaterial({ color: 0x777a7e, roughness: 0.6, metalness: 0.3 });
  const items = list.map(([key, x, z, rot, h]) => ({ key, x, z, rot, h, y: heightAt(x, z) }));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const inst = (g, mat, its, at) => {
    if (!its.length) return;
    const Mi = new THREE.InstancedMesh(g, mat, its.length);
    its.forEach((it, i) => { at(it); Mi.setMatrixAt(i, m4.compose(v, q.setFromEuler(eu.set(0, it.rot, 0)), sc)); });
    Mi.castShadow = true; Mi.receiveShadow = true; G.add(Mi);
  };
  const front = (it, d) => v.set(it.x - Math.sin(it.rot + Math.PI) * d, it.y + it.h, it.z - Math.cos(it.rot + Math.PI) * d);
  inst(geo.pole, poleMat, items, it => { v.set(it.x, it.y - 0.1, it.z); sc.set(1, it.h + 0.1 + (it.key[0] === 'n' ? 0.28 : it.key[0] === 'x' ? 0.65 : 0.42), 1); });
  for (const key of new Set(items.map(it => it.key))) {
    const nm = key[0] === 'n', ex = key[0] === 'x', mat = END_SIGN.mats.get(key) || new THREE.MeshStandardMaterial({ map: nm ? regNameTex(key.slice(2)) : ex ? regExitTex(key) : endSignTex(key), roughness: 0.55 });
    END_SIGN.mats.set(key, mat);
    const its = items.filter(it => it.key === key);
    inst(nm ? geo.name : ex ? geo.exit : geo.disc, mat, its, it => { front(it, 0.05); sc.set(1, 1, 1); });
    inst(nm ? geo.nameBack : ex ? geo.exitBack : geo.back, backMat, its, it => { front(it, 0.045); sc.set(1, 1, 1); });
  }
}
// the world around a road's point, built whole (a start, a jump)
function regBuild(p) {
  const E = END, R = REG.R, F = R.fine(p.e), i = clamp(Math.round(p.i), 0, F.n - 1), tx = E.ox, tz = E.oz;
  E.ox = Math.round(F.X[i] / 16) * 16; E.oz = Math.round(F.Z[i] / 16) * 16; endTex();
  for (const f of rp.buf) { f.p[0] += tx - E.ox; f.p[2] += tz - E.oz; }
  if (!E.D) { E.D = new Float32Array(V * V); E.I = new Int32Array(V * V); }
  if (!AI_WK && paintU.value) { paintCanvas.getContext('2d').clearRect(0, 0, 4096, 4096); paintU.value.needsUpdate = true; }
  SCN.D = E.D; BRIDGES.length = 0;
  if (circuitGroup) { scene.remove(circuitGroup); circuitGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); circuitGroup = null; }
  REG.cur = { e: p.e, i, dir: p.dir };
  endFill(0, N, 0, N);
  E.todo = []; regSlice(); endScenery();
  for (const ch of chunks.values()) ch.dispose(); chunks.clear(); active.fill(0); dirty.clear();
  AI.freshC = null; aiGT.all = true; AI.roadFor = null;
}
// on a road's point, heading its way, in the right-hand lane
function regPlace(p) {
  if (!p || typeof p !== 'object') p = REG.R.start;
  if (p.e.oneway && p.dir < 0) p = { ...p, dir: 1 };                   // (#391: a one-way road, its way; the right lane of a motorway, a ramp's one)
  const E = END, F = REG.R.fine(p.e), i = clamp(Math.round(p.i), 0, F.n - 2), a = p.dir > 0 ? i : i + 1, b = p.dir > 0 ? i + 1 : i;
  const tx = F.X[b] - F.X[a], tz = F.Z[b] - F.Z[a], l = Math.hypot(tx, tz) || 1, lane = p.e.cls === 'motorway' ? 1.75 : p.e.oneway ? 0 : p.e.half / 2 - 0.4;
  const x = F.X[i] - E.ox - tz / l * lane, z = F.Z[i] - E.oz + tx / l * lane, t = Math.atan2(tx, tz);
  resetCar(x, z, t); lap.prev.copy(car.pos);
  camFwd.set(Math.sin(t), 0, Math.cos(t)); camPos.copy(car.pos).addScaledVector(camFwd, -8).add(v1.set(0, 3, 0)); camLook.copy(car.pos);
}
// the car on a road's point, the world built around it (a test's, a route's start)
function regJump(p) { if (rp.on) stopReplay(); regBuild(p); regPlace(p); refreshChunks(car.pos.x, car.pos.z); updateFar(); regRunStart(); }
function regRunStart() { END.run = { s0: 0, max: 0, t0: simTime, at: simTime, over: null, net: AI.drive ? aiNetMark() : null, fast: 0, odo0: REG.odo }; }
// from the region's start (T, a new region)
function regRestart() {
  if (rp.on) stopReplay();
  repairAll(); clearSkids(); clearParticles();
  const st = REG.R.start;
  regBuild(st); regPlace(st);
  refreshChunks(car.pos.x, car.pos.z); updateFar();
  lap.started = false; lap.time = 0; lap.next = 0; lap.lastGate = -1; lap.splits = []; lap.invalid = false; lap.missed = [];
  if (AI.dst) AI.dst = { i: -1, dist: 0, lat: 0 };
  regRunStart();
}
// back on the nearest road where the car is (R, Enter after a wreck): a new run from there
function regRespawn() {
  const E = END, R = REG.R, x = car.pos.x + E.ox, z = car.pos.z + E.oz, nr = R.nearest(x, z, 400, car.pos.y);
  if (E.run && !E.run.over && endDist() > 20) regOver('reset');
  const F = nr && R.fine(nr.e);
  let p = REG.cur;
  if (nr) { const i = clamp(Math.round(nr.i), 1, F.n - 2), dir = nr.e.oneway || (F.X[i + 1] - F.X[i - 1]) * fwd.x + (F.Z[i + 1] - F.Z[i - 1]) * fwd.z >= 0 ? 1 : -1; p = { e: nr.e, i, dir }; }
  if (!p) p = R.start;
  REG.cur = p; regPlace(p); regFollow(); regRunStart();
}
function regOver(why) {
  const R = END.run; if (!R || R.over) return;
  R.over = why; R.end = simTime;
  if (why !== 'reset') flash(`${why === 'wrecked' ? 'Wrecked' : 'Stuck'} after ${regKm(endDist())}: R puts you back on the road`, '#ffd27d', 5);
  if (AI.drive && why !== 'reset') { AI.drive = false; aiShow(); }
}
// each step (updateLap's place): the distance, the world kept around the car
function regLap(dt) {
  const E = END;
  lap.prev.copy(car.pos); lap.msgT = Math.max(0, lap.msgT - dt);
  regFollow();
  const R = E.run;
  if (!rp.on) REG.odo += Math.hypot(car.vel.x, car.vel.z) * dt;
  if (R && !R.over) {
    if (endDist() > R.max + 5) { R.max = endDist(); R.at = simTime; }
    if (R.net && !AI.drive) R.net = null;
    if (endSpeeding()) R.fast += dt;
    if (car.wrecked) regOver('wrecked');
    else if (AI.drive && simTime - R.at > 20) regOver('stuck');
  }
  const sx = Math.abs(car.pos.x) > END_SHIFT ? Math.trunc(car.pos.x / 16) * 16 : 0, sz = Math.abs(car.pos.z) > END_SHIFT ? Math.trunc(car.pos.z / 16) * 16 : 0;
  if (sx || sz) endShift(sx / CELL, sz / CELL);
  else if (Math.abs(E.sCar - E.sl.ref) > 100) regSlice();
  else endWork();
}
// a tight bend ahead on the stretch (radius under 80 m, within `far` m): { in (m), b: { dir (+ left), R } }
function regBendAhead(s, far = 300) {
  const P = TRACK.pts, n = P.length;
  for (let k = Math.max(5, s); k < Math.min(n - 5, s + far); k++) {
    const a = P[k - 5], b = P[k], c = P[k + 5];
    let t = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z); t = Math.atan2(Math.sin(t), Math.cos(t));
    const R = 10 / Math.max(1e-6, Math.abs(t));
    if (R < END_TIGHT) return { in: Math.max(0, k - s), b: { dir: t > 0 ? 1 : -1, R } };
  }
  return null;
}
// the road the car is on, as people say it: "main road Haga – Groatad", "local road off it"
function regRoadName(e) {
  if (!e) return 'off the road';
  if (e.label) return e.label;                                       // (#395: a real road's ref and name)
  const T = REG.R.towns;
  if (e.cls === 'main') return `${T[e.ends[0].town].name} – ${T[e.ends[1].town].name}`;
  if (e.cls === 'motorway' && e.W) return `${e.W.name} motorway, to ${T[e.ends[1].town].name}`;   // (#391)
  if (e.cls === 'ramp' && e.W) return e.exit ? `exit to ${T[e.town].name}` : `onto the ${e.W.name} motorway`;
  const m = REG.R.edge(e.ends[0].edge);
  return `local road${e.ends[1] ? '' : ' (no through road)'} off ${T[m.ends[0].town].name} – ${T[m.ends[1].town].name}`;
}
// the town ahead on this road, and how far
function regTownAhead() {
  if (REG.cur?.e.cls === 'motorway' && REG.cur.e.W) return regExitAhead(REG.cur);      // (#391: its next exit)
  const c = REG.cur; if (!c || c.e.cls !== 'main' || c.e.ends[c.dir > 0 ? 1 : 0]?.town == null) return null;
  const F = REG.R.fine(c.e), t = REG.R.towns[c.e.ends[c.dir > 0 ? 1 : 0].town], m = (c.dir > 0 ? F.n - 1 - c.i : c.i) * F.ds;
  return { name: t.name, m };
}
function regState() {
  const R = END.run, c = REG.cur, bd = regBendAhead(END.sCar, 300), ta = regTownAhead();
  return { region: REG.seed, distance: endDist(), over: R?.over || null, origin: [END.ox, END.oz], limit: endLim(END.sCar), speeding: Math.round((R?.fast || 0) * 100) / 100,
    road: c ? { id: c.e.id, kind: c.e.cls, name: regRoadName(c.e), way: c.dir } : null, town: ta ? { name: ta.name, in: Math.round(ta.m) } : null,
    bend: bd ? { in: bd.in, dir: bd.b.dir > 0 ? 'left' : 'right', radius: Math.round(bd.b.R) } : null };
}
// the minimap's zoom (- and =): REG_ZOOMS
function regZoom(d) { REG.zoom = clamp(REG.zoom + d, 0, REG_ZOOMS.length - 1); flash(`Map: ${REG_ZOOMS[REG.zoom] >= 1000 ? REG_ZOOMS[REG.zoom] / 1000 + ' km' : REG_ZOOMS[REG.zoom] + ' m'} across`, '#fff', 1.2); }
// the timer's card: the distance, the time; the road, the town ahead; opened: the speed, the buttons
function regHud() {
  const R = END.run, m = endDist(), t = endTime(), more = !!MP_FOLD.more, c = REG.cur, ta = regTownAhead();
  const pad = (s, n) => String(s).padStart(n, ' ');
  const nm = AI.drive ? aiNetMark() : null, who = nm ? `<div style="color:#58d6e6;font-size:11px">${nm.id ? `the network ${mpEsc(nm.name)} drives` : 'a network drives (not saved)'}</div>` : '';
  timerEl.innerHTML = `<div class="lt">${REG.R.real ? mpEsc(REG.R.title.toUpperCase()) : `REGION · ${mpEsc(REG.seed)}`}${R?.over === 'wrecked' ? ' · <span style="color:#ffb0a6">WRECKED</span>' : ''}</div>
    <div class="cur fold" data-fold="more" title="${more ? 'Hide' : 'Show'} the region's details" style="white-space:pre">${pad((m / 1000).toFixed(2), 6)} km</div>
    <div class="row"><span>TIME ${fmt(t)}</span><span>${Math.round(Math.abs(car.vel.dot(fwd)) * 3.6)} km/h</span></div>
    <div style="font-size:11px;opacity:.8;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${mpEsc(regRoadName(c?.e))}">${END.off > 12 ? 'off the road' : mpEsc(regRoadName(c?.e))}</div>${REG.R.real ? `<div style="font-size:10px;opacity:.55" title="${mpEsc(REG.R.attribution)}">© OpenStreetMap contributors · Copernicus DEM</div>` : ''}${who}${!more ? '' : `
    <div class="row" style="font-size:12px;margin-top:4px"><span>${t > 1 ? Math.round(m / t * 3.6) : 0} km/h average</span><span>${REG.R.km} × ${REG.R.km} km</span></div>
    <div class="row" style="font-size:12px${R?.fast > 0.5 ? ';color:#ffb27a' : ''}"><span>over the limit ${R ? R.fast.toFixed(1) : '0.0'} s</span><span>map: − / =</span></div>
    <div class="row" style="margin-top:6px"><button type="button" data-reg="new" title="Another region">New region</button><button type="button" data-reg="restart" title="Back to the start (T)">Restart</button></div>`}`;
  document.getElementById('nav').style.top = (timerEl.offsetHeight + 24) + 'px';
  drawDamage();
  toastEl.textContent = lap.msgT > 0 ? lap.msg : ''; toastEl.style.color = lap.msgCol; toastEl.style.opacity = lap.msgT > 0 ? Math.min(1, lap.msgT * 2) : 0;
  // under it: the limit here, SLOW DOWN over it, the next tight bend, the town ahead
  const lim = endLim(END.sCar), fast = endSpeeding(), bd = regBendAhead(END.sCar, 250);
  const sign = `<span style="display:inline-block;width:28px;height:28px;box-sizing:border-box;border:3.5px solid #d4201c;border-radius:50%;background:#fff;color:#111;font:700 11px/21px Arial,sans-serif;text-align:center;vertical-align:middle;letter-spacing:-.5px">${lim}</span>`;
  const bend = bd ? `<br><span style="color:#ffd27d">⚠ sharp ${bd.b.dir > 0 ? 'left ' : 'right'}${bd.in ? pad(Math.round(bd.in / 10) * 10, 4) + ' m' : '   now'}</span>` : '';
  const town = ta ? `<br><span style="white-space:pre;opacity:.85">→ ${mpEsc(ta.name)} ${pad(ta.m >= 1000 ? (ta.m / 1000).toFixed(1) + ' km' : Math.round(ta.m / 10) * 10 + ' m', 7)}</span>` : '';
  const html = R && R.over === 'wrecked' ? 'R: back on the road' : `${sign} <span style="white-space:pre;${fast ? 'color:#ff6a5a;font-weight:700' : 'opacity:.75'}">${fast ? 'SLOW DOWN' : 'limit    '}</span>${bend}${town}`;
  const de = document.getElementById('dist'); if (de.dataset.end !== html) { de.dataset.end = html; de.innerHTML = html; }
  regMap();
}
// the minimap: the roads around the car (REG_ZOOMS[REG.zoom] across; the local ones up to 5 km), the towns, the car
function regMap() {
  const c = mapCtx, W = mapCv.width, span = REG_ZOOMS[REG.zoom], s = (W - 32) / span, E = END, R = REG.R;
  mapB = { x0: car.pos.x, z0: car.pos.z, s: -s, ox: W / 2, oz: mapCv.height / 2 };   // (#395: north up, east right; mapXY with a negative scale)
  c.clearRect(0, 0, W, mapCv.height);
  const wx0 = car.pos.x + E.ox - span / 2, wz0 = car.pos.z + E.oz - span / 2, wx1 = wx0 + span, wz1 = wz0 + span;
  const roads = span <= 5000 ? R.edgesIn(wx0, wz0, wx1, wz1) : R.mains.concat((R.motorways || []).map(W => W.a)).filter(e => e.bb[0] <= wx1 && e.bb[2] >= wx0 && e.bb[1] <= wz1 && e.bb[3] >= wz0);
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const cls of ['local', 'ramp', 'main', 'motorway']) {           // (#391: motorways blue, over the rest)
    c.strokeStyle = REG_MAP[cls][0]; c.lineWidth = Math.max(REG_MAP[cls][1], Math.min(REG_MAP[cls][2], REG_MAP[cls][3] * s));
    c.beginPath();
    for (const e of roads) {
      if (e.cls !== cls) continue;
      const P = e.c, st = Math.max(1, Math.floor(2 / (s * P.ds)));   // (a point every 2 px or so)
      for (let i = 0; i < P.n; i += st) { const [x, y] = mapXY(P.X[i] - E.ox, P.Z[i] - E.oz); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      const [x, y] = mapXY(P.X[P.n - 1] - E.ox, P.Z[P.n - 1] - E.oz); c.lineTo(x, y);
    }
    c.stroke();
  }
  c.fillStyle = 'rgba(255,140,80,.85)';
  for (const t of R.towns) {
    if (t.x < wx0 - 800 || t.x > wx1 + 800 || t.z < wz0 - 800 || t.z > wz1 + 800) continue;
    const [x, y] = mapXY(t.x - E.ox, t.z - E.oz); c.beginPath(); c.arc(x, y, Math.max(span > 20000 ? 1.6 : 3, Math.min(14, t.radius * s)), 0, TAU); c.fill();
  }
  const [cx, cy] = mapXY(car.pos.x, car.pos.z), h = Math.atan2(fwd.x, fwd.z);
  c.save(); c.translate(cx, cy); c.rotate(Math.PI - h); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
  c.fillStyle = 'rgba(255,255,255,.8)'; c.font = '600 18px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
  c.fillText(span >= 1000 ? span / 1000 + ' km' : span + ' m', 10, mapCv.height - 6);
}
if (!AI_WK) timerEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-reg]'); if (!b || !END.reg || e.button) return;
  e.preventDefault(); b.blur(); if (b.dataset.reg === 'new') regStart(endNewSeed()); else restartRun();
});
// the menu's card for it, after the endless road's
function regCard(grid) {
  const gen = END.reg && !REG.R?.real, b = document.createElement('button'); b.type = 'button'; b.className = 'trk' + (gen ? ' on' : ''); b.disabled = !!TRK.busy || REG.busy;
  const last = trkGet('carsim.region')?.seed, lastGen = last && last[0] !== '@' ? last : null;
  b.innerHTML = `<svg viewBox="0 0 120 72" aria-hidden="true"><path d="M8 62L34 40L62 50L92 20L114 30M34 40L40 10M62 50L70 66M92 20L76 8" class="bed"/><path d="M8 62L34 40L62 50L92 20L114 30M34 40L40 10M62 50L70 66M92 20L76 8" class="ln"/><circle cx="34" cy="40" r="4" class="st"/><circle cx="92" cy="20" r="4" class="st"/></svg><b>Region</b><small>${gen ? `region ${mpEsc(REG.seed)} · click: a new one` : lastGen ? `region ${mpEsc(lastGen)} · 100 × 100 km` : '100 × 100 km of roads and towns'}</small>`;
  b.title = 'A region of 100 × 100 km: towns, the main roads between them, local roads, their junctions. Drive anywhere (- and = zoom the map).';
  b.addEventListener('click', () => { b.blur(); regStart(END.reg && !REG.R?.real ? endNewSeed() : lastGen || endNewSeed()); });
  grid.append(b);
  for (const p of REG_PLACES) {                                        // (#395: real places)
    const on = END.reg && REG.seed === '@' + p.name, c = document.createElement('button'); c.type = 'button'; c.className = 'trk' + (on ? ' on' : ''); c.disabled = !!TRK.busy || REG.busy;
    c.innerHTML = `<svg viewBox="0 0 120 72" aria-hidden="true"><path d="M6 44C30 40 44 30 60 34S92 46 114 30M60 34L58 8M60 34L66 66M30 41L22 64" class="bed"/><path d="M6 44C30 40 44 30 60 34S92 46 114 30M60 34L58 8M60 34L66 66M30 41L22 64" class="ln"/><circle cx="60" cy="34" r="4.5" class="st"/></svg><b>${mpEsc(p.title)}</b><small>its real roads and hills · 100 × 100 km</small>`;
    c.title = `${p.title} and its surroundings, 100 × 100 km: the roads from OpenStreetMap, the ground from the Copernicus elevation map. Drive anywhere (- and = zoom the map).`;
    c.addEventListener('click', () => { c.blur(); regStart('@' + p.name); });
    grid.append(c);
  }
}

// ---------- the motorway (#391): its bridges, their decks, its barrier, its exits ----------
Object.assign(REG_RAD, { motorway: END_RAD, ramp: 20 });              // (the ground shaped for them out to so far)
// the minimap's road classes: a colour, its line's least and greatest width (px) and width per metre
const REG_MAP = { motorway: ['rgba(120,185,255,.9)', 3, 10, 16], main: ['rgba(255,230,190,.75)', 2.5, 8, 12], ramp: ['rgba(120,185,255,.75)', 1.5, 4, 8], local: ['rgba(200,205,215,.5)', 1.5, 5, 7] };
// the bridges' decks in the world: BRIDGES (the car drives on them: surfaceAt) and, for those the stretch is on, TRACK's
// (aiRoad: the network's road heights). In the world's metres, so again whenever the stretch is (endShift's too).
function regDecks() {
  const E = END, R = REG.R; BRIDGES.length = 0;
  if (!R.bridgesIn) return;
  const m = HALF + 40;
  for (const b of R.bridgesIn(E.ox - m, E.oz - m, E.ox + m, E.oz + m)) {
    const D = R.deck(b);
    BRIDGES.push({ cx: D.cx - E.ox, cz: D.cz - E.oz, tx: D.tx, tz: D.tz, halfL: D.halfL, halfW: D.halfW, top: D.top, gr: D.gr, low: D.low, ux: D.ux, uz: D.uz, abut: D.top - D.low + 0.6, kind: 'region', over: D.over, mainOver: b.mainOver });
  }
  regBarrierPts();
  if (TRACK?.open && REG.pe) {
    const on = new Set(REG.pe.map(e => e.id));
    TRACK.bridges = BRIDGES.filter(D => D.over.some(id => on.has(id))).map(D => ({ x: D.cx, z: D.cz, uOver: 0, halfL: D.halfL, ramp: 0, reach: 0, kind: 'region' }));
  }
}
// their meshes: a concrete deck with an asphalt top, parapets with a rail, an abutment at each end down to the road under
// it, and a pier in the motorway's median under a main road's bridge
function regDeckMeshes() {
  if (REG.deckG) { scene.remove(REG.deckG); REG.deckG.traverse(o => o.geometry?.dispose()); }
  const G = REG.deckG = new THREE.Group(); G.name = 'region bridges'; scene.add(G);
  const M = REG.deckMat ||= { conc: new THREE.MeshStandardMaterial({ color: 0xb4ada2, roughness: 0.92 }), road: new THREE.MeshStandardMaterial({ color: 0x404245, roughness: 0.88 }), rail: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.4, metalness: 0.6 }) };
  const box = (w, h, l, mat, x, y, z, parent) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
  for (const D of BRIDGES) {
    if (D.kind !== 'region') continue;
    const g = new THREE.Group(); g.position.set(D.cx, D.top, D.cz); g.rotation.y = Math.atan2(D.tx, D.tz); G.add(g);
    const p = new THREE.Group(); p.rotation.x = -Math.atan(D.gr); g.add(p);
    const L = 2 * D.halfL, W = 2 * D.halfW, ab = D.top - D.low + 0.5 + Math.abs(D.gr) * D.halfL;
    box(W, 1, L, [M.conc, M.conc, M.road, M.conc, M.conc, M.conc], 0, -0.5, 0, p);
    for (const sg of [1, -1]) {
      box(0.35, 0.95, L, M.conc, sg * (D.halfW - 0.175), 0.475, 0, p);
      box(0.08, 0.08, L, M.rail, sg * (D.halfW - 0.175), 1.05, 0, p);
      // the abutment: the deck's width at the top, wider down to the ground as the bank of the road on it spreads
      const X0 = D.halfW + 0.8, X1 = X0 + Math.min(18, 2.5 * ab), sh = new THREE.Shape([new THREE.Vector2(-X1, -1 - ab), new THREE.Vector2(X1, -1 - ab), new THREE.Vector2(X0, -1), new THREE.Vector2(-X0, -1)]);
      const ag = new THREE.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false }); ag.translate(0, 0, sg * (D.halfL - 0.8) - 0.8);
      const am = new THREE.Mesh(ag, M.conc); am.castShadow = am.receiveShadow = true; p.add(am);
    }
    if (D.mainOver) {                                                  // (the pier: along the motorway, in its median)
      const h = D.top - 1 - D.low + 0.3, pier = box(1, h, 2 * D.halfW / Math.max(0.5, Math.abs(D.tx * D.uz - D.tz * D.ux)), M.conc, D.cx, D.low - 0.3 + h / 2, D.cz, G);
      pier.rotation.y = Math.atan2(D.ux, D.uz);
    }
  }
}
// the barrier down the motorway's median (a concrete one, 0.8 m high), not where it narrows into its towns: its points in
// the world, 2 m apart (REG.bar: runs of { x, z, nx, nz (its right), y }), with the decks (regDecks: everywhere, the
// module's too: the car meets it)
function regBarrierPts() {
  const E = END, R = REG.R, m = HALF - 10, SEP = REG.mod?.MOTORWAY?.SEP ?? 7, runs = REG.bar = [];
  for (const W of R.motorways || []) {
    if (!W.g || W.bb[0] > E.ox + m || W.bb[2] < E.ox - m || W.bb[1] > E.oz + m || W.bb[3] < E.oz - m) continue;
    const G = R.fine(W), g = W.g; let run = null;
    for (let i = 0; i < G.n; i += 2) {
      const x = G.X[i] - E.ox, z = G.Z[i] - E.oz;
      if (Math.abs(x) > m || Math.abs(z) > m || g.off[i] < SEP - 0.5) { run = null; continue; }
      if (!run) runs.push(run = []);
      run.push({ x, z, nx: g.NX[i], nz: g.NZ[i], y: surfaceAt(x, z, G.H[i] + 0.5) });
    }
  }
}
// the car against it (collideGates', each step): its corners kept 0.3 m off the barrier's middle on the side it is on
function regBarrierHit(ax, az, lx_, lz_) {
  if (!REG.bar?.length) return;
  let best = null, bd = 64;
  for (const run of REG.bar) for (let k = 0; k < run.length - 1; k++) {
    const p = run[k], q = run[k + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1, t = clamp(((car.pos.x - p.x) * ex + (car.pos.z - p.z) * ez) / l2, 0, 1);
    const d = (car.pos.x - p.x - ex * t) ** 2 + (car.pos.z - p.z - ez * t) ** 2; if (d < bd) { bd = d; best = { p, t, ex, ez }; }
  }
  if (!best) { REG.barSide = 0; return; }
  const { p, t } = best, bx = p.x + best.ex * t, bz = p.z + best.ez * t;
  if (Math.abs(car.pos.y - p.y) > 2.5) return;                         // (on a deck over it, or under one)
  const nx = p.nx, nz = p.nz, dc = (car.pos.x - bx) * nx + (car.pos.z - bz) * nz;
  const side = Math.abs(dc) > 0.4 || !REG.barSide ? Math.sign(dc) || 1 : REG.barSide; REG.barSide = side;
  let pen = 0;
  for (const [u, w] of [[CAR_HW, CAR_ZF], [-CAR_HW, CAR_ZF], [CAR_HW, CAR_ZR], [-CAR_HW, CAR_ZR]]) {
    const cx = car.pos.x + lx_ * u + ax * w, cz = car.pos.z + lz_ * u + az * w;
    pen = Math.max(pen, 0.3 - ((cx - bx) * nx + (cz - bz) * nz) * side);
  }
  if (pen <= 0) return;
  const sx = nx * side, sz = nz * side, vn = car.vel.x * sx + car.vel.z * sz;
  car.pos.x += sx * pen; car.pos.z += sz * pen;
  if (vn >= 0) return;
  const jn = -vn * 1.25, tx = -sz, tz = sx; car.vel.x += sx * jn; car.vel.z += sz * jn;   // (off it, a little bounce; along it, concrete's rub)
  const vt = car.vel.x * tx + car.vel.z * tz, f = Math.sign(vt) * Math.min(Math.abs(vt), 0.4 * jn);
  car.vel.x -= tx * f; car.vel.z -= tz * f;
  if (jn > 2.5) car.w.y *= 0.6;
}
function regBarrier() {
  const pos = [], P = [[-0.3, 0], [-0.1, 0.8], [0.1, 0.8], [0.3, 0]];   // (its section: across, up)
  for (const run of REG.bar || []) {
    let q = null;
    for (const c of run) {
      if (q) for (let k = 0; k < 3; k++) {
        const [a0, b0] = P[k], [a1, b1] = P[k + 1], v = (o, a, b) => [o.x + o.nx * a, o.y + b, o.z + o.nz * a];
        pos.push(...v(q, a0, b0), ...v(c, a0, b0), ...v(q, a1, b1), ...v(q, a1, b1), ...v(c, a0, b0), ...v(c, a1, b1));
      }
      q = c;
    }
  }
  if (REG.barMesh) { scene.remove(REG.barMesh); REG.barMesh.geometry.dispose(); REG.barMesh = null; }
  if (!pos.length) return;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  REG.barMat ||= new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.9, side: THREE.DoubleSide });
  REG.barMesh = new THREE.Mesh(geo, REG.barMat); REG.barMesh.castShadow = REG.barMesh.receiveShadow = true; REG.barMesh.name = 'region barrier'; scene.add(REG.barMesh);
}
// off the region (regOff's): its decks (a course's world builds its own) and their meshes, the barrier
function regDecksOff() {
  BRIDGES.length = 0;
  for (const k of ['deckG', 'barMesh']) if (REG[k]) { scene.remove(REG[k]); REG[k].traverse(o => o.geometry?.dispose()); REG[k] = null; }
}
// an exit's board (x:<m>:<town>): green, the town, EXIT and how far
function regExitTex(key) {
  if (END_SIGN.tex.has(key)) return END_SIGN.tex.get(key);
  const [, m, ...rest] = key.split(':'), name = rest.join(':');
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 208; const g = cv.getContext('2d');
  g.fillStyle = '#0b7a3e'; g.fillRect(0, 0, 512, 208); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 188);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let f = 72; g.font = `bold ${f}px Arial, sans-serif`; while (g.measureText(name).width > 430 && f > 28) g.font = `bold ${--f}px Arial, sans-serif`;
  g.fillText(name, 256, 80);
  g.font = 'bold 40px Arial, sans-serif'; g.fillText(`EXIT ↗  ${m >= 1000 ? m / 1000 + ' km' : m + ' m'}`, 256, 158);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; END_SIGN.tex.set(key, t); return t;
}
// on the motorway: its next exit, and how far (else its end's town)
function regExitAhead(c) {
  const R = REG.R, F = R.fine(c.e), s = c.i * F.ds;
  for (const q of c.e.nodes) {
    if (q.s <= s || q.j[0] !== 'D' || !q.j.endsWith('0')) continue;
    const r = (R.junctions.get(q.j) || []).map(b => R.edge(b.e)).find(f => f.cls === 'ramp');
    if (r) return { name: 'exit ' + R.towns[r.town].name, m: q.s - s };
  }
  return { name: R.towns[c.e.ends[1].town].name, m: F.L - s };
}
