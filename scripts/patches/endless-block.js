// ---------- the endless road (#380): one road that never ends, built ahead of the car as it goes ----------
// A road from a seed (its bends and straights drawn one after another: END.X / END.Z a point a metre from its start,
// in the world's own metres, its height END.Hr the countryside's under it, smoothed), through the countryside of
// every other course (endTerrain: countryHeight's hills, without its calm middle and rim). The 400 m world moves with
// the car: once the car is more than END_SHIFT m from its middle, everything is moved back by whole 16 m chunks
// (endShift: the ground's arrays, the car, the camera, the marks...) and only the strip that comes into the world is
// built (endFill: each cell from its place on the road alone, so a cell comes out the same whenever it is built). The
// world's origin is END.ox / END.oz (a cell's ground is at x + END.ox, z + END.oz); the ground's textures take it from
// END_U (no jump at a shift). TRACK is the stretch of road around the car (endSlice: 120 m behind, 450 ahead, an open
// line, no gates): the autopilot's inputs, the pace notes and the minimap read it as a course's. No laps: a run is the
// distance driven along the road until the car is wrecked (or a network makes no headway for 20 s); the best per road
// and car is kept (carsim.endless.best). Not in race rooms, the map editor or the autopilot's workers; no training here
// (Drive it drives the network the lab had: the road keeps a copy of it, aiKey being the road's).
const END_SWING = 78 * Math.PI / 180;      // the road's heading stays within this of its way (END.dir): it never turns back
const END_RAD = 24;                        // the ground is shaped for the road out to so far from its middle
const END_FLAT = ROAD_HALF + 1.5;          // the road's bed, flat across: the asphalt and a shoulder
const END_SM = 80;                         // its height: the ground under it averaged over ± so many metres
const END_SHIFT = 20, END_BACK = 120, END_AHEAD = 450, END_START = 30;
// the countryside's hills (countryHeight's, without the calm middle and the rim: change one, change the other; endFill
// builds the cells from the same sum, its smooth part on a 1 m grid; and the grass is generateTerrain's)
function endTerrain(x, z) {
  return 4 + 6.5 * n1(x / 170 + 3.1, z / 170 - 1.7) + 2.6 * n2(x / 74 - 5, z / 74 + 2) + 0.6 * n3(x / 26 + 1, z / 26 - 3)
    + 0.12 * n1(x / 6.5, z / 6.5) + 0.03 * n2(x / 1.9, z / 1.9);
}
function endRng(seed) {
  let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const endNewSeed = () => Math.floor(Math.random() * 36 ** 5).toString(36).padStart(5, '0');
// the road from the start: its way (dir), a straight first; then bends (25 to 260 m radius, eased in and out over a third of
// their radius) turning 20° to 145°, and straights; never more than END_SWING off its way, so it never comes back on itself
function endRoad(seed) {
  const rnd = endRng(seed), dir = rnd() * TAU;
  Object.assign(END, { seed: String(seed), rnd, dir, sd: Math.sin(dir), cd: Math.cos(dir), X: [0], Z: [0], T: [endTerrain(0, 0)], Hr: [], Rb: [Infinity], bends: [], lim: [], th: dir, x: 0, z: 0, seg: { n: 120, k: 0, lt: 0, la: 120 }, segAt: 0, straight: true });
}
function endSeg() {
  const E = END, r = E.rnd, rel = E.th - E.dir;
  let seg = null;
  if (E.straight || r() < 0.55) {
    let want = (0.35 + 2.18 * r()) * (r() < 0.5 ? -1 : 1), to = clamp(rel + want, -END_SWING, END_SWING);
    if (Math.abs(to - rel) < 0.3) to = clamp(rel - want, -END_SWING, END_SWING);
    const d = to - rel, R = 25 + 235 * r() ** 1.7;
    if (Math.abs(d) > 0.2) {
      let lt = Math.round(clamp(R / 3, 8, 45)), la = Math.round(Math.abs(d) * R - lt);
      if (la < 0) { lt = Math.max(4, Math.round(Math.abs(d) * R)); la = 0; }
      seg = { k: Math.sign(d) * Math.abs(d) / (lt + la), lt, la, n: 2 * lt + la };   // (k such that it turns d exactly)
      E.bends.push({ s0: E.X.length, s1: E.X.length + seg.n - 1, R: 1 / Math.abs(seg.k), dir: Math.sign(seg.k) });   // (its points; + a left-hand bend)
    }
  }
  E.straight = !seg;
  E.seg = seg || { n: Math.round(30 + 190 * r() ** 1.5), k: 0, lt: 0, la: 0 }; E.segAt = 0;
}
const endK = (g, i) => !g.k ? 0 : i < g.lt ? g.k * (i + 0.5) / g.lt : i < g.lt + g.la ? g.k : g.k * (g.n - i - 0.5) / g.lt;
// the road up to point n, and the ground under it
function endGrow(n) {
  const E = END;
  while (E.X.length <= n) {
    if (E.segAt >= E.seg.n) endSeg();
    const k = endK(E.seg, E.segAt++), m = E.th + k / 2;
    E.th += k; E.x += Math.sin(m); E.z += Math.cos(m);
    E.X.push(E.x); E.Z.push(E.z); E.T.push(endTerrain(E.x, E.z)); E.Rb.push(E.seg.k ? 1 / Math.abs(E.seg.k) : Infinity);
  }
}
// Its speed limits, as a normal road's signs (km/h, END_LIMS): in a bend what it allows at an easy 4 m/s² across (√(a R)),
// rounded down to a sign; posted as far before it as 3 m/s² slows from 110 to it, and lifted 25 m after it; a higher
// limit that would last under END_JOIN m between two lower ones is not posted (they join: an opening, the least over
// every 120 m stretch, then the most of those over each point). Built a stretch at a time,
// each point from the bends around it alone (the same whenever it is built)
const END_LIMS = [30, 50, 70, 90, 110], END_VMAX = 110 / 3.6, END_ALAT = 4, END_DEC = 3, END_TIGHT = 80, END_CHEV = 55, END_JOIN = 120;
const endQ = v => { let L = END_LIMS[0]; for (const x of END_LIMS) if (x <= v * 3.6 + 0.5) L = x; return L; };
function endLim(s) {
  const E = END;
  if (s < E.lim.length) return E.lim[s];
  const a = E.lim.length, S = s + 400, lo = Math.max(0, a - END_JOIN), hi = S + END_JOIN, z = new Uint8Array(hi - lo + 1).fill(110);
  endGrow(hi + 300);
  for (const b of E.bends) {
    if (b.s0 > hi + 300) break;
    const L = endQ(Math.sqrt(END_ALAT * b.R)); if (L >= 110) continue;
    const from = b.s0 - Math.round((END_VMAX ** 2 - (L / 3.6) ** 2) / (2 * END_DEC)), to = b.s1 + 25;
    for (let t = Math.max(lo, from); t <= Math.min(hi, to); t++) if (L < z[t - lo]) z[t - lo] = L;
  }
  const e = new Uint8Array(hi - lo + 1);                               // (the least over the END_JOIN m from each point)
  for (let j = lo; j <= hi - END_JOIN; j++) { let m = 255; for (let t = j; t <= j + END_JOIN; t++) if (z[t - lo] < m) m = z[t - lo]; e[j - lo] = m; }
  for (let i = a; i <= S; i++) { let m = 0; for (let j = Math.max(0, i - END_JOIN); j <= i; j++) { const v = j < lo ? 0 : e[j - lo]; if (v > m) m = v; } E.lim.push(m); }
  return E.lim[s];
}
// the next tight bend (radius under END_TIGHT) that the point s is before or in: { b, in: metres to it (0 in it) } or null
function endBendAhead(s, far = 300) {
  const E = END; endGrow(s + far);
  let lo = 0, hi = E.bends.length;                                     // (the first that ends at s or after: they come in order)
  while (lo < hi) { const m = (lo + hi) >> 1; if (E.bends[m].s1 < s) lo = m + 1; else hi = m; }
  for (let i = lo; i < E.bends.length; i++) {
    const b = E.bends[i]; if (b.s0 > s + far) break;
    if (b.s1 >= s && b.R < END_TIGHT) return { b, in: Math.max(0, b.s0 - s) };
  }
  return null;
}
// its height at point s: the ground under it, averaged over ±END_SM m (weighted to the middle)
function endHr(s) {
  const E = END;
  while (E.Hr.length <= s) {
    const i = E.Hr.length; endGrow(i + END_SM + 1);
    let a = 0, w = 0;
    for (let j = -END_SM; j <= END_SM; j++) { const q = 1 - (j / (END_SM + 1)) ** 2; a += q * E.T[Math.max(0, i + j)]; w += q; }
    E.Hr.push(a / w);
  }
  return E.Hr[s];
}
// how far along its way a point is: the road's points only ever go further (their heading within END_SWING of it)
const endProg = (x, z) => x * END.sd + z * END.cd;
// the first point at least p along the way (the road grown as far as needed)
function endAt(p) {
  const E = END;
  while (endProg(E.X[E.X.length - 1], E.Z[E.Z.length - 1]) < p) endGrow(E.X.length + 200);
  let lo = 0, hi = E.X.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (endProg(E.X[m], E.Z[m]) < p) lo = m + 1; else hi = m; }
  return lo;
}
// the world's cells i0..i1, j0..j1 built afresh: the hills, the grass, then the road's bed and banks through them
let endDT = null;
function endFill(i0, i1, j0, j1) {
  const E = END, D = E.D, I = E.I, ox = E.ox - HALF, oz = E.oz - HALF;
  // the hills' and the grass's smooth parts on a 1 m grid (every 4th cell: whole metres of the world, as the origin is),
  // each cell between them; their finest part (a 1.9 m and a 2.3 m noise) at each cell: four times fewer noises, the same ground
  const c0 = i0 >> 2, c1 = (i1 + 3) >> 2, r0 = j0 >> 2, r1 = (j1 + 3) >> 2, cw = c1 - c0 + 1, HS = new Float64Array(cw * (r1 - r0 + 1)), GS = new Float64Array(HS.length);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const x = ox + c * 4 * CELL, z = oz + r * 4 * CELL, q = (r - r0) * cw + c - c0;
    HS[q] = 4 + 6.5 * n1(x / 170 + 3.1, z / 170 - 1.7) + 2.6 * n2(x / 74 - 5, z / 74 + 2) + 0.6 * n3(x / 26 + 1, z / 26 - 3) + 0.12 * n1(x / 6.5, z / 6.5);
    GS[q] = 0.6 + 0.8 * n2(x / 31 + 9, z / 31 - 4) + 0.35 * n3(x / 8.5, z / 8.5 + 6);
  }
  for (let j = j0; j <= j1; j++) {
    const gz = oz + j * CELL, r = (j >> 2) - r0, fz = (j & 3) / 4;
    for (let i = i0; i <= i1; i++) {
      const gx = ox + i * CELL, k = j * V + i, c = (i >> 2) - c0, fx = (i & 3) / 4, q = r * cw + c, q2 = fz ? q + cw : q, d1 = fx ? 1 : 0;
      const w00 = (1 - fx) * (1 - fz), w01 = fx * (1 - fz), w10 = (1 - fx) * fz, w11 = fx * fz;
      B[k] = HS[q] * w00 + HS[q + d1] * w01 + HS[q2] * w10 + HS[q2 + d1] * w11 + 0.03 * n2(gx / 1.9, gz / 1.9);
      GRASS[k] = 255 * clamp(GS[q] * w00 + GS[q + d1] * w01 + GS[q2] * w10 + GS[q2 + d1] * w11 + 0.15 * n1(gx / 2.3 + 4, gz / 2.3), 0, 1);
      C[k] = 0; M[k] = 0; RM[k] = 0; D[k] = 99; I[k] = -1;
    }
  }
  // the road's points within END_RAD of them: the nearest to each cell
  const rc = Math.ceil(END_RAD / CELL), span = 2 * rc + 1;
  if (!endDT) { endDT = new Float64Array(span * span); for (let dj = -rc; dj <= rc; dj++) for (let di = -rc; di <= rc; di++) endDT[(dj + rc) * span + di + rc] = Math.hypot(di, dj) * CELL; }
  const x0 = ox + i0 * CELL - END_RAD, x1 = ox + i1 * CELL + END_RAD, z0 = oz + j0 * CELL - END_RAD, z1 = oz + j1 * CELL + END_RAD;
  const ps = [endProg(x0, z0), endProg(x1, z0), endProg(x0, z1), endProg(x1, z1)], s0 = Math.max(0, endAt(Math.min(...ps)) - 1), s1 = endAt(Math.max(...ps)) + 1;
  endHr(s1 + 1);
  for (let s = s0; s <= s1; s++) {
    const X = E.X[s], Z = E.Z[s]; if (X < x0 || X > x1 || Z < z0 || Z > z1) continue;
    const ci = Math.round((X - ox) / CELL), cj = Math.round((Z - oz) / CELL);
    const a0 = Math.max(-rc, i0 - ci), a1 = Math.min(rc, i1 - ci), b0 = Math.max(-rc, j0 - cj), b1 = Math.min(rc, j1 - cj);
    for (let dj = b0; dj <= b1; dj++) {
      const row = (dj + rc) * span + rc, kr = (cj + dj) * V + ci;
      for (let di = a0; di <= a1; di++) { const d = endDT[row + di], k = kr + di; if (d < D[k]) { D[k] = d; I[k] = s; } }
    }
  }
  // each cell near it: between the two road points it lies by (not at the nearest: no steps), the road's height there,
  // flat across the bed, then a bank back into the hills (1 in 2.5, 4 to 16 m wide)
  const n = E.X.length;
  for (let j = j0; j <= j1; j++) {
    const z = oz + j * CELL;
    for (let i = i0; i <= i1; i++) {
      const k = j * V + i; if (I[k] < 0) continue;
      const x = ox + i * CELL, s = I[k];
      let a = s < n - 1 ? s : s - 1, b = a + 1, ex = E.X[b] - E.X[a], ez = E.Z[b] - E.Z[a], t = (x - E.X[a]) * ex + (z - E.Z[a]) * ez;
      if (t < 0 && a > 0 && a === s) { a--; b--; ex = E.X[b] - E.X[a]; ez = E.Z[b] - E.Z[a]; t = (x - E.X[a]) * ex + (z - E.Z[a]) * ez; }
      const tc = clamp(t, 0, 1), px = E.X[a] + ex * tc, pz = E.Z[a] + ez * tc, hr = lerp(endHr(a), endHr(b), tc);
      const lat = Math.abs((x - px) * ez - (z - pz) * ex), d = t < 0 || t > 1 ? Math.hypot(x - px, z - pz) : lat;
      const w = d <= END_FLAT ? 0 : smooth(clamp((d - END_FLAT) / clamp(2.5 * Math.abs(hr - B[k]), 4, END_RAD - END_FLAT), 0, 1));
      B[k] = lerp(hr, B[k], w); D[k] = d;
      RM[k] = d < ROAD_HALF ? 1 : 0; C[k] = d < END_FLAT + 2 ? 0.3 : 0;
      GRASS[k] = GRASS[k] * smooth(clamp((d - ROAD_HALF - 1) / 5, 0, 1));
    }
  }
  const F = AI.freshC;                                                 // (the ground as built, that the autopilot's tries start on)
  for (let j = j0; j <= j1; j++) { const r = j * V; H.set(B.subarray(r + i0, r + i1 + 1), r + i0); if (F) F.set(C.subarray(r + i0, r + i1 + 1), r + i0); }
  markDirty(i0, j0, i1, j1);
}
// the road as the stretch of it around the car: an open line through its points (a metre apart), as TRACK
function endCurve(P) {
  const n = P.length - 1, at = u => { const d = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(d)); return [i, d - i]; };
  return {
    getLength: () => n,
    getPointAt(u, o = new THREE.Vector3()) { const [i, f] = at(u); return o.set(lerp(P[i].x, P[i + 1].x, f), 0, lerp(P[i].z, P[i + 1].z, f)); },
    getTangentAt(u, o = new THREE.Vector3()) { const [i] = at(u); return o.set(P[i + 1].x - P[i].x, 0, P[i + 1].z - P[i].z).normalize(); },
    getSpacedPoints(m) { const out = []; for (let k = 0; k <= m; k++) out.push(this.getPointAt(k / m)); return out; },
  };
}
function endSlice() {
  const E = END, s0 = Math.max(0, E.sCar - END_BACK), s1 = E.sCar + END_AHEAD; endGrow(s1 + 1);
  const P = []; for (let s = s0; s <= s1; s++) P.push({ x: E.X[s] - E.ox, z: E.Z[s] - E.oz });
  const curve = endCurve(P), len = P.length - 1;
  TRACK = { curve, len, pts: curve.getSpacedPoints(len), gates: [], half: 8, crossings: [], bridges: [], rejected: [], cross: null, bank: null, grade: null, even: null, open: true };
  E.sl = { s0, s1, ref: E.sCar };
  if (AI.dst) AI.dst.i = -1;                                          // (the network's place on it found afresh)
  AI.demoCk = null;
  endLines();
}
// the road's lines (as paintCourse paints them on a course: its edges, its dashed middle; the start line): strips just
// over the road, built with the stretch (a 4096 px paint layer sent again at every move of the world took too long)
const END_LINE = { mesh: null, mat: null };
function endLines() {
  if (AI_WK) return;
  const E = END, { s0, s1 } = E.sl, pos = [];
  const quad = (ax, az, bx, bz, cx, cz, dx, dz) => {            // a, b: one end (left, right); c, d: the other
    const y = (x, z) => heightAt(x, z) + 0.012;
    pos.push(ax, y(ax, az), az, cx, y(cx, cz), cz, bx, y(bx, bz), bz, bx, y(bx, bz), bz, cx, y(cx, cz), cz, dx, y(dx, dz), dz);
  };
  for (let s = s0; s < s1; s++) {
    const x0 = E.X[s] - E.ox, z0 = E.Z[s] - E.oz, x1 = E.X[s + 1] - E.ox, z1 = E.Z[s + 1] - E.oz;
    if (Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x1), Math.abs(z1)) > HALF - 20) continue;   // (the strips at the edge may be still to build)
    const t0x = x1 - x0, t0z = z1 - z0, nb = s + 2 < E.X.length ? s + 2 : s + 1, t1x = E.X[nb] - E.X[s + 1] || t0x, t1z = E.Z[nb] - E.Z[s + 1] || t0z;
    const strip = (off, w) => quad(x0 - t0z * (off + w), z0 + t0x * (off + w), x0 - t0z * (off - w), z0 + t0x * (off - w), x1 - t1z * (off + w), z1 + t1x * (off + w), x1 - t1z * (off - w), z1 + t1x * (off - w));
    strip(ROAD_HALF - 1.5, 0.075); strip(-(ROAD_HALF - 1.5), 0.075);
    if (s % 9 < 3) strip(0, 0.065);
    if (s === END_START - 8) for (let b = -ROAD_HALF + 0.5; b < ROAD_HALF - 0.5; b += 1) quad(x0 - t0z * (b + 0.5), z0 + t0x * (b + 0.5), x0 - t0z * (b - 0.5), z0 + t0x * (b - 0.5), x0 + t0x * 0.6 - t0z * (b + 0.5), z0 + t0z * 0.6 + t0x * (b + 0.5), x0 + t0x * 0.6 - t0z * (b - 0.5), z0 + t0z * 0.6 + t0x * (b - 0.5));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  if (!END_LINE.mesh) {
    END_LINE.mat = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.75, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    END_LINE.mesh = new THREE.Mesh(g, END_LINE.mat); END_LINE.mesh.frustumCulled = false; END_LINE.mesh.receiveShadow = true; END_LINE.mesh.renderOrder = 1; scene.add(END_LINE.mesh);
  } else { END_LINE.mesh.geometry.dispose(); END_LINE.mesh.geometry = g; }
  END_LINE.mesh.visible = true;
  endSigns();
}
// the signs along the stretch: the speed limit where it changes (and at the start), a warning triangle 110 m before a tight
// bend, chevrons along the outside of the tightest; on the right, facing the cars coming (rebuilt with the lines)
const END_SIGN = { group: null, tex: new Map(), geo: null, mats: new Map() };
function endSignTex(key) {
  if (END_SIGN.tex.has(key)) return END_SIGN.tex.get(key);
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  if (key[0] === 'v') {                                   // a limit: white, a red ring, the number
    g.fillStyle = '#d4201c'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 47, 0, TAU); g.fill();
    g.fillStyle = '#111'; g.font = `bold ${key.length > 3 ? 44 : 54}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(key.slice(1), 64, 68);
  } else if (key[0] === 'w') {                            // a bend: a red triangle, white, the bend's arrow (wL: to the left)
    const tri = (r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(64, 64 - r); g.lineTo(64 + r * 0.92, 64 + r * 0.6); g.lineTo(64 - r * 0.92, 64 + r * 0.6); g.closePath(); g.fill(); };
    g.lineJoin = 'round'; tri(66, '#d4201c'); tri(48, '#fff');
    const m = key[1] === 'L' ? -1 : 1;
    g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); g.moveTo(64 - 6 * m, 92); g.lineTo(64 - 6 * m, 72); g.quadraticCurveTo(64 - 6 * m, 52, 64 + 14 * m, 50); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.moveTo(64 + 26 * m, 50); g.lineTo(64 + 10 * m, 38); g.lineTo(64 + 10 * m, 62); g.closePath(); g.fill();
  } else {                                                // a chevron board (cL: the bend goes left)
    g.fillStyle = '#d4201c'; g.fillRect(0, 0, S, S);
    const m = key[1] === 'L' ? -1 : 1; g.fillStyle = '#fff'; g.beginPath();
    g.moveTo(64 + 30 * m, 64); g.lineTo(64 - 10 * m, 16); g.lineTo(64 - 34 * m, 16); g.lineTo(64 + 6 * m, 64); g.lineTo(64 - 34 * m, 112); g.lineTo(64 - 10 * m, 112); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  END_SIGN.tex.set(key, t); return t;
}
function endSigns() {
  if (AI_WK) return;
  const E = END, { s0, s1 } = E.sl, list = [];                         // [key, s, metres to the right, height]
  const place = (key, s, off, h) => { if (s >= 1 && s >= s0 && s < s1) list.push([key, s, off, h]); };
  for (let s = Math.max(s0, 1); s < s1; s++) if (endLim(s) !== endLim(s - 1)) place('v' + endLim(s), s, ROAD_HALF + 1.8, 2);
  place('v' + endLim(END_START), END_START - 4, ROAD_HALF + 1.8, 2);
  for (const b of E.bends) {
    if (b.s1 < s0 - 150) continue; if (b.s0 > s1 + 150) break;
    if (b.R >= END_TIGHT) continue;
    let w = b.s0 - 110; if (list.some(q => q[0][0] === 'v' && Math.abs(q[1] - w) < 12)) w -= 16;
    place('w' + (b.dir > 0 ? 'L' : 'R'), w, ROAD_HALF + 1.8, 2);
    if (b.R < END_CHEV) for (let q = b.s0 + 8; q <= b.s1 - 8; q += 12) place('c' + (b.dir > 0 ? 'L' : 'R'), q, (ROAD_HALF + 1.6) * b.dir, 1.05);
  }
  if (END_SIGN.group) { scene.remove(END_SIGN.group); for (const m of END_SIGN.group.children) m.dispose(); }
  const G = END_SIGN.group = new THREE.Group(); G.name = 'endless signs'; scene.add(G);
  const geo = END_SIGN.geo ||= { pole: new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, 0.5, 0), disc: new THREE.CircleGeometry(0.42, 28), tri: new THREE.PlaneGeometry(0.95, 0.95), board: new THREE.PlaneGeometry(0.5, 0.62), back: new THREE.CircleGeometry(0.42, 28).rotateY(Math.PI) };
  const poleMat = END_SIGN.pole ||= new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.5, metalness: 0.4 });
  const backMat = END_SIGN.back ||= new THREE.MeshStandardMaterial({ color: 0x777a7e, roughness: 0.6, metalness: 0.3 });
  const items = list.map(([key, s, off, h]) => {
    const tx = E.X[s + 1] - E.X[s], tz = E.Z[s + 1] - E.Z[s], x = E.X[s] - E.ox - tz * off, z = E.Z[s] - E.oz + tx * off;
    return { key, x, z, y: heightAt(x, z), h, rot: Math.atan2(-tx, -tz) };
  }).filter(it => Math.abs(it.x) < HALF - 20 && Math.abs(it.z) < HALF - 20);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const inst = (g, mat, its, at) => {
    if (!its.length) return;
    const M = new THREE.InstancedMesh(g, mat, its.length);
    its.forEach((it, i) => { at(it); M.setMatrixAt(i, m4.compose(v, q.setFromEuler(e.set(0, it.rot, 0)), sc)); });
    M.castShadow = true; M.receiveShadow = true; G.add(M);
  };
  inst(geo.pole, poleMat, items, it => { v.set(it.x, it.y - 0.1, it.z); sc.set(1, it.h + 0.1 + (it.key[0] === 'c' ? 0.3 : 0.42), 1); });
  for (const key of new Set(items.map(it => it.key))) {
    const mat = END_SIGN.mats.get(key) || new THREE.MeshStandardMaterial({ map: endSignTex(key), roughness: 0.55, transparent: key[0] === 'w', alphaTest: key[0] === 'w' ? 0.5 : 0 });
    END_SIGN.mats.set(key, mat);
    const g = key[0] === 'v' ? geo.disc : key[0] === 'w' ? geo.tri : geo.board, its = items.filter(it => it.key === key);
    // (a hair in front of the pole, towards the cars coming)
    inst(g, mat, its, it => { v.set(it.x - Math.sin(it.rot + Math.PI) * 0.05, it.y + it.h, it.z - Math.cos(it.rot + Math.PI) * 0.05); sc.set(1, 1, 1); });
    if (key[0] === 'v') inst(geo.back, backMat, its, it => { v.set(it.x - Math.sin(it.rot + Math.PI) * 0.045, it.y + it.h, it.z - Math.cos(it.rot + Math.PI) * 0.045); sc.set(1, 1, 1); });
  }
}
// the scenery of the world as it is now (scnItems' rules, on its 7 m grid in the world's own metres: a tree stays where it was)
function endScenery() {
  const E = END, out = [], dens = [0, 0.4, 1, 1.8][scnWild()];
  const gi0 = Math.ceil((E.ox - 166) / 7), gj0 = Math.ceil((E.oz - 166) / 7);
  for (let gj = gj0; gj * 7 < E.oz + 166; gj++) for (let gi = gi0; gi * 7 < E.ox + 166; gi++) {
    const i = gi * 7, j = gj * 7, r = c => scnRnd(i, j, c), gx = i + r(1) * 7, gz = j + r(2) * 7, p = r(3);
    const wood = 0.8 * n2(gx / 55 + 17.3, gz / 55 - 9.1) + 0.35 * n3(gx / 19 - 3.7, gz / 19 + 5.2);
    let kd = null;
    if (wood > 0.3) kd = p < 0.8 * dens ? (n1(gx / 90 + 2.2, gz / 90 + 7.4) > 0.1 ? 'pine' : 'tree') : p < 0.8 * dens + 0.15 ? 'bush' : null;
    else if (wood > -0.1) kd = p < 0.12 * dens ? 'tree' : p < 0.45 * dens ? 'bush' : null;
    else kd = p < 0.05 * dens ? 'rock' : p < 0.12 * dens ? 'bush' : p < 0.14 * dens ? 'tree' : null;
    const x = gx - E.ox, z = gz - E.oz;
    if (kd && scnRoom(x, z, kd === 'bush' ? 9 : 13)) { const it = scnMake(kd, x, z, r(4), r(5)); it.c = scnRnd(gx * 10, gz * 10, 9); out.push(it); }
  }
  SCN.items = out; SCN.grid.clear();
  for (const it of out) if (it.r) { const key = scnKey(Math.floor(it.x / 8), Math.floor(it.z / 8)); let L = SCN.grid.get(key); if (!L) SCN.grid.set(key, L = []); L.push(it); }
  scnDraw();
}
// the textures' offsets for the origin (the ground's maps repeat every 220 m, its large-scale variation every 2231)
function endTex() { END_U.uv.value.set((END.ox % 220) / 2.2, (END.oz % 220) / 2.2); END_U.w.value.set(END.ox % 2231, END.oz % 2231); }
// the world moved by dI, dJ cells (whole chunks): the ground's arrays, the things in it; the strips now in it are built over
// the next steps (endWork: they are at the world's edge, 180 m off, a fog away; till then they are the edge's heights)
function endShift(dI, dJ) {
  endFlush();                                                          // (strips still to build moved with the rest: done first)
  const E = END, o = dJ * V + dI, dx = dI * CELL, dz = dJ * CELL, T = [performance.now()], tick = () => T.push(performance.now());
  for (const A of [B, H, C, M, RM, GRASS, E.D, E.I, AI.freshC].filter(Boolean)) { if (o > 0) A.copyWithin(0, o); else A.copyWithin(-o, 0, A.length + o); }
  E.ox += dx; E.oz += dz; endTex();
  // the new strips: the edge's height for now, no road; to build, a slice at a time
  const strips = [];
  if (dI) { const a = dI > 0 ? N - dI + 1 : 0, b = dI > 0 ? N : -dI - 1, e = dI > 0 ? a - 1 : b + 1; for (let j = 0; j <= N; j++) { const r = j * V; H.fill(H[r + e], r + a, r + b + 1); B.fill(B[r + e], r + a, r + b + 1); RM.fill(0, r + a, r + b + 1); M.fill(0, r + a, r + b + 1); } strips.push([a, b, 0, N]); }
  if (dJ) { const a = dJ > 0 ? N - dJ + 1 : 0, b = dJ > 0 ? N : -dJ - 1, e = (dJ > 0 ? a - 1 : b + 1) * V; for (let j = a; j <= b; j++) { H.copyWithin(j * V, e, e + V); B.copyWithin(j * V, e, e + V); RM.fill(0, j * V, j * V + V); M.fill(0, j * V, j * V + V); } strips.push([0, N, a, b]); }
  for (const [i0, i1, j0, j1] of strips) for (let k = 0; k < 4; k++) {    // (four slices each: a few ms a step)
    if (i1 - i0 > j1 - j0) { const w = Math.ceil((i1 - i0 + 1) / 4); if (i0 + k * w <= i1) E.todo.push([i0 + k * w, Math.min(i1, i0 + k * w + w - 1), j0, j1]); }
    else { const w = Math.ceil((j1 - j0 + 1) / 4); if (j0 + k * w <= j1) E.todo.push([i0, i1, j0 + k * w, Math.min(j1, j0 + k * w + w - 1)]); }
  }
  tick();
  // the chunks drawn: the same ground, moved (their vertices are where they are in the world)
  const da = dI / CH, db = dJ / CH, keep = new Map();
  for (const [id, ch] of chunks) {
    const a = ch.a - da, b = ch.b - db;
    active[id] = 0;
    if (a < 0 || b < 0 || a >= NCH || b >= NCH) { ch.dispose(); continue; }
    ch.a = a; ch.b = b; const pos = ch.mesh.geometry.attributes.position.array, uv = ch.mesh.geometry.attributes.uv.array;
    for (let vj = 0; vj < S; vj++) for (let vi = 0; vi < S; vi++) { const q = vj * S + vi, x = -HALF + (a * CH + vi) * CELL, z = -HALF + (b * CH + vj) * CELL; pos[q * 3] = x; pos[q * 3 + 2] = z; uv[q * 2] = x / 2.2; uv[q * 2 + 1] = z / 2.2; }
    const g = ch.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true;   // (their heights, normals, colours: the same ground)
    g.boundingSphere.center.x -= dx; g.boundingSphere.center.z -= dz;
    keep.set(b * NCH + a, ch);
  }
  chunks.clear(); for (const [id, ch] of keep) { chunks.set(id, ch); active[id] = 1; }
  dirty.clear(); aiGT.all = true;
  farMesh.position.x -= dx; farMesh.position.z -= dz;                  // (the far ground as it was drawn, where it is now: drawn afresh once the strips are built)
  if (SCN.group) { SCN.group.position.x -= dx; SCN.group.position.z -= dz; }   // (the same, the trees)
  // everything in the world with it
  car.pos.x -= dx; car.pos.z -= dz; lap.prev.x -= dx; lap.prev.z -= dz;
  for (const v of [camPos, camLook, camera.position, orbit.target, tv.p, tv.look]) { v.x -= dx; v.z -= dz; }
  tv.u = -1;
  for (let i = 0; i < MAXP; i++) { pPos[i * 3] -= dx; pPos[i * 3 + 2] -= dz; }
  for (let i = 0; i < skidPos.length; i += 3) { skidPos[i] -= dx; skidPos[i + 2] -= dz; }
  skidGeo.attributes.position.needsUpdate = true;
  for (const L of skidLast.values()) { L.x -= dx; L.z -= dz; }
  for (const d of debris) { d.m.position.x -= dx; d.m.position.z -= dz; }
  for (const f of rp.buf) { f.p[0] -= dx; f.p[2] -= dz; }
  for (const it of SCN.items) { it.x -= dx; it.z -= dz; }               // (what the car meets: by 8 m cells, again)
  SCN.grid.clear(); for (const it of SCN.items) if (it.r) { const key = scnKey(Math.floor(it.x / 8), Math.floor(it.z / 8)); let L = SCN.grid.get(key); if (!L) SCN.grid.set(key, L = []); L.push(it); }
  tick(); endSlice(); tick();
  E.ms = T.slice(1).map((t, i) => +(t - T[i]).toFixed(1));            // (what the last move cost, ms: the arrays, the chunks and things, the stretch; the new chunks come with refreshChunks' next)
}
// a slice of the strips still to build (each step); the last: the scenery, the lines and the far ground drawn again
function endWork() {
  const E = END; if (!E.todo.length) return;
  endFill(...E.todo.shift());
  if (!E.todo.length) { endScenery(); endLines(); updateFar(); }
}
function endFlush() { while (END.todo.length) endWork(); }
// the world around the road's point s, built whole (a start)
function endBuild(s) {
  const E = END; endGrow(s + 1);
  E.ox = Math.round(E.X[s] / 16) * 16; E.oz = Math.round(E.Z[s] / 16) * 16; endTex();
  if (!E.D) { E.D = new Float32Array(V * V); E.I = new Int32Array(V * V); }
  if (!AI_WK && paintU.value) { paintCanvas.getContext('2d').clearRect(0, 0, 4096, 4096); paintU.value.needsUpdate = true; }   // (the course's lines: gone)
  SCN.D = E.D; BRIDGES.length = 0;                                     // (no bridges on it, nor the course's posts and flags)
  if (circuitGroup) { scene.remove(circuitGroup); circuitGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); }); circuitGroup = null; }
  endFill(0, N, 0, N);
  E.todo = []; E.sCar = s; endSlice(); endScenery();
  for (const ch of chunks.values()) ch.dispose(); chunks.clear(); active.fill(0); dirty.clear();
  AI.freshC = null; aiGT.all = true; AI.roadFor = null;                // (no training here: the ground as built is taken when asked, aiFreshGround)
}
// where the car is along the road (END.sCar: its nearest point, looked for near the last)
function endFollow() {
  const E = END, x = car.pos.x + E.ox, z = car.pos.z + E.oz;
  let bi = E.sCar, bd = Infinity;
  for (let s = Math.max(0, E.sCar - 40); s <= E.sCar + 60; s++) { if (s >= E.X.length) endGrow(s + 50); const d = (E.X[s] - x) ** 2 + (E.Z[s] - z) ** 2; if (d < bd) { bd = d; bi = s; } }
  if (bd > 900) for (let s = E.sl.s0; s <= E.sl.s1; s++) { const d = (E.X[s] - x) ** 2 + (E.Z[s] - z) ** 2; if (d < bd) { bd = d; bi = s; } }
  E.sCar = bi; E.off = Math.sqrt(bd);
}
// a run: from the road's point s, now
function endRunStart(s) { END.run = { s0: s, max: s, t0: simTime, at: simTime, over: null, net: AI.drive ? aiNetMark() : null, fast: 0 }; }
// the speed now against the limit here (km/h): over it by more than 5 is speeding (END.run.fast: its seconds this run)
const endSpeed = () => Math.abs(car.vel.x * fwd.x + car.vel.z * fwd.z) * 3.6;
const endSpeeding = () => endSpeed() > endLim(END.sCar) + 5;
const endKm = m => `${(m / 1000).toFixed(m < 100000 ? 2 : 1)} km`;
const endDist = () => END.run ? END.run.max - END.run.s0 : 0;
const endTime = () => END.run ? (END.run.over ? END.run.end : simTime) - END.run.t0 : 0;
// what the simulator module's state() says of it
function endState() {
  const R = END.run, bd = endBendAhead(END.sCar, 300);
  return { road: END.seed, distance: endDist(), over: R?.over || null, origin: [END.ox, END.oz], limit: endLim(END.sCar), speeding: Math.round((R?.fast || 0) * 100) / 100,
    bend: bd ? { in: bd.in, dir: bd.b.dir > 0 ? 'left' : 'right', radius: Math.round(bd.b.R) } : null };
}
const endBestKey = () => `${END.seed}|${VEH.key}`;
function endBest() { return (trkGet('carsim.endless.best', {}) || {})[endBestKey()] || null; }
function endOver(why) {
  const R = END.run; if (!R || R.over) return;
  R.over = why; R.end = simTime;
  const m = endDist(), b = endBest(), who = R.net ? `the network ${R.net.name}` : 'you';
  if (m > 20 && (!b || m > b.m)) {
    const all = trkGet('carsim.endless.best', {}) || {}; all[endBestKey()] = { m: Math.round(m), t: +endTime().toFixed(1), net: R.net ? { name: R.net.name, creator: R.net.creator } : null }; trkSet('carsim.endless.best', all);
    flash(`${why === 'wrecked' ? 'Wrecked' : why === 'stuck' ? 'Stuck' : 'Run over'} after ${endKm(m)}: a new best on this road (${who})`, '#7dff9a', 5);
  } else flash(`${why === 'wrecked' ? 'Wrecked' : why === 'stuck' ? 'Stuck' : 'Run over'} after ${endKm(m)}${b ? ` (best ${endKm(b.m)})` : ''}`, '#ffd27d', 5);
  if (AI.drive) { AI.drive = false; aiShow(); }
}
// each step (updateLap's place): the run, the world kept around the car
function endLap(dt) {
  const E = END;
  lap.prev.copy(car.pos); lap.msgT = Math.max(0, lap.msgT - dt);
  endFollow();
  const R = E.run;
  if (R && !R.over) {
    if (E.sCar > R.max) { R.at = simTime; R.max = E.sCar; }
    if (R.net && !AI.drive) R.net = null;                             // (taken over: a driver's run)
    if (endSpeeding()) R.fast += dt;
    if (car.wrecked) endOver('wrecked');
    else if (AI.drive && simTime - R.at > 20) endOver('stuck');
  }
  const sx = Math.abs(car.pos.x) > END_SHIFT ? Math.trunc(car.pos.x / 16) * 16 : 0, sz = Math.abs(car.pos.z) > END_SHIFT ? Math.trunc(car.pos.z / 16) * 16 : 0;   // (a chunk at a time, mostly: short strips to build)
  if (sx || sz) endShift(sx / CELL, sz / CELL);
  else if (E.sCar > E.sl.ref + 100) endSlice();
  else endWork();
}
// on the road at its point s, heading along it
function endPlace(s) {
  const E = END, x = E.X[s] - E.ox, z = E.Z[s] - E.oz, t = Math.atan2(E.X[s + 1] - E.X[s], E.Z[s + 1] - E.Z[s]);
  resetCar(x, z, t); lap.prev.copy(car.pos);
  camFwd.set(Math.sin(t), 0, Math.cos(t)); camPos.copy(car.pos).addScaledVector(camFwd, -8).add(v1.set(0, 3, 0)); camLook.copy(car.pos);
}
// from the start of the road (T, Drive it, a new road)
function endRestart() {
  const E = END;
  if (rp.on) stopReplay();
  repairAll(); clearSkids(); clearParticles();
  endBuild(END_START); endPlace(END_START);
  refreshChunks(car.pos.x, car.pos.z); updateFar();
  lap.started = false; lap.time = 0; lap.next = 0; lap.lastGate = -1; lap.splits = []; lap.invalid = false; lap.missed = [];
  if (AI.dst) AI.dst = { i: -1, dist: 0, lat: 0 };
  endRunStart(END_START);
}
// back on the road where the car is (R, Enter after a wreck): a new run from there
function endRespawn() {
  const E = END; endFollow();
  if (E.run && !E.run.over && endDist() > 20) endOver('reset');
  endPlace(Math.max(2, E.sCar)); endFollow(); endRunStart(E.sCar);
}
// the endless road, from the menu (seed: the road; a new one if none)
function endStart(seed) {
  if (!endCan()) return;
  if (AI.training) aiTrain(false);
  if (AI.preview) aiPreviewEnd();
  if (!END.on) {
    END.prev = { course: COURSE, mine: trkMine(), road: ROAD, surf: SURF };   // (its ground too: the road is set below)
    if (!MP.on && !trkNow()) trkSet('carsim.course.mine', COURSE);    // (this browser's own course, to come back to)
  }
  clearBots();
  endRoad(seed || endNewSeed()); endGrow(200);
  const keep = !!AI.w;
  END.on = true; ROAD = true; SURF = SURFACES.earth;
  COURSE = { wp: [0, 100, 200].map(s => [+(END.X[s]).toFixed(2), +(END.Z[s]).toFixed(2)]), base: 'earth', road: true, ops: [], bridges: [], noBridge: [], endless: END.seed };
  if (keep) { AI.key = aiKey(); aiSave(); }                           // (the network the lab had: this road's now)
  AI.drive = false;
  endRestart();
  document.getElementById('arrow').style.visibility = 'hidden';
  trkSet('carsim.endless', { seed: END.seed });
  trkShow(); aiShow();
}
// off the road, as the world is rebuilt for a course (regenerateWorld)
function endOff() {
  if (!END.on) return;
  END.on = false; END.ox = END.oz = 0; endTex(); END.run = null;
  if (END_LINE.mesh) END_LINE.mesh.visible = false;
  if (END_SIGN.group) { scene.remove(END_SIGN.group); for (const m of END_SIGN.group.children) m.dispose(); END_SIGN.group = null; }
  if (COURSE.endless) COURSE = END.prev.course;
  ROAD = END.prev.road; SURF = END.prev.surf; COURSE.road = ROAD;      // (the course's ground again: an earth course was rebuilt paved, and the lab's workers' worlds came out different)
  document.getElementById('arrow').style.visibility = ''; delete document.getElementById('dist').dataset.end;
  if (!AI.training) AI.key = null;                                     // (the course's own training, when next asked)
  if (BOTS.n) setTimeout(() => { if (!END.on && !BOTS.list.length) setBots(BOTS.n); }, 0);
}
// back to the course it came from (the ground's buttons and G: they are a course's)
function endLeave() { if (!END.on) return; COURSE = END.prev.course; regenerateWorld(); }
function endResetBest() {
  const all = trkGet('carsim.endless.best', {}) || {};
  if (!all[endBestKey()]) { flash('No best on this road yet', '#ffd88a', 1.5); return; }
  delete all[endBestKey()]; trkSet('carsim.endless.best', all); flash('Best distance cleared', '#ffd88a', 2);
}
// the timer's card: the run's distance, its time, the best; opened: the speed, who drives, the road's buttons
function endHud() {
  const R = END.run, m = endDist(), t = endTime(), b = endBest(), more = !!MP_FOLD.more;
  const pad = (s, n) => String(s).padStart(n, ' ');
  const nm = AI.drive ? aiNetMark() : null, who = nm ? `<div style="color:#58d6e6;font-size:11px">${nm.id ? `the network ${mpEsc(nm.name)} drives` : 'a network drives (not saved)'}</div>` : '';
  timerEl.innerHTML = `<div class="lt">ENDLESS ROAD · ${mpEsc(END.seed)}${R?.over ? ` · <span style="color:#ffb0a6">${R.over === 'wrecked' ? 'WRECKED' : R.over === 'stuck' ? 'STUCK' : 'ENDED'}</span>` : ''}</div>
    <div class="cur fold" data-fold="more" title="${more ? 'Hide' : 'Show'} the road's details" style="white-space:pre">${pad((m / 1000).toFixed(2), 6)} km</div>
    <div class="row"><span>TIME ${fmt(t)}</span><span${b?.net ? ` style="color:#58d6e6" title="By the network ${mpEsc(b.net.name)} (${mpEsc(b.net.creator)})"` : ''}>BEST ${b ? endKm(b.m) : '–'}</span></div>${who}${!more ? '' : `
    <div class="row" style="font-size:12px;margin-top:4px"><span>${t > 1 ? Math.round(m / t * 3.6) : 0} km/h average</span><span>${Math.round(Math.abs(car.vel.dot(fwd)) * 3.6)} km/h now</span></div>
    <div class="row" style="font-size:12px${R?.fast > 0.5 ? ';color:#ffb27a' : ''}"><span>over the limit ${R ? R.fast.toFixed(1) : '0.0'} s${t > 1 && R ? ` (${Math.round(R.fast / t * 100)} %)` : ''}</span></div>
    <div class="row" style="margin-top:6px"><button type="button" data-end="new" title="Another road">New road</button><button type="button" data-end="restart" title="From the start of this road (T)">Restart</button></div>`}`;
  document.getElementById('nav').style.top = (timerEl.offsetHeight + 24) + 'px';
  drawDamage();
  toastEl.textContent = lap.msgT > 0 ? lap.msg : ''; toastEl.style.color = lap.msgCol; toastEl.style.opacity = lap.msgT > 0 ? Math.min(1, lap.msgT * 2) : 0;
  // the box under it: the limit here as its sign, SLOW DOWN over it, the next tight bend (fields as wide as their widest)
  const lim = endLim(END.sCar), fast = endSpeeding(), bd = endBendAhead(END.sCar, 250);
  const sign = `<span style="display:inline-block;width:28px;height:28px;box-sizing:border-box;border:3.5px solid #d4201c;border-radius:50%;background:#fff;color:#111;font:700 11px/21px Arial,sans-serif;text-align:center;vertical-align:middle;letter-spacing:-.5px">${lim}</span>`;
  const bend = bd ? `<span style="color:#ffd27d">⚠ sharp ${bd.b.dir > 0 ? 'left ' : 'right'}${bd.in ? pad(Math.round(bd.in / 10) * 10, 4) + ' m' : '   now'}</span>` : '';
  const html = R && R.over ? 'R: back on the road' : `${sign} <span style="white-space:pre;${fast ? 'color:#ff6a5a;font-weight:700' : 'opacity:.75'}">${fast ? 'SLOW DOWN' : 'limit    '}</span>${bend ? `<br>${bend}` : ''}`;
  const de = document.getElementById('dist'); if (de.dataset.end !== html) { de.dataset.end = html; de.innerHTML = html; }
  // the minimap: the road around the car, the car in its middle
  const c = mapCtx, W = mapCv.width, s = (W - 32) / 520;
  mapB = { x0: car.pos.x - 260, z0: car.pos.z - 260, s, ox: 16, oz: 16 };
  c.clearRect(0, 0, W, mapCv.height);
  c.lineWidth = 8; c.strokeStyle = 'rgba(255,230,190,.55)'; c.lineJoin = 'round'; c.beginPath();
  TRACK.pts.forEach((p, i) => { const [x, y] = mapXY(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  const [cx, cy] = mapXY(car.pos.x, car.pos.z), h = Math.atan2(fwd.x, fwd.z);
  c.save(); c.translate(cx, cy); c.rotate(-h); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
}
if (!AI_WK) timerEl.addEventListener('click', e => {
  const b = e.target.closest('[data-end]'); if (!b || !END.on) return;
  b.blur(); if (b.dataset.end === 'new') endStart(endNewSeed()); else restartRun();
});
// the menu's card for it, after the tracks
function endCard(grid) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'trk' + (END.on ? ' on' : ''); b.disabled = !!TRK.busy;
  const last = trkGet('carsim.endless')?.seed, best = last ? (trkGet('carsim.endless.best', {}) || {})[`${last}|${VEH.key}`] : null;
  b.innerHTML = `<svg viewBox="0 0 120 72" aria-hidden="true"><path d="M6 60C26 60 22 18 44 22S60 58 80 46S96 12 114 14" class="bed"/><path d="M6 60C26 60 22 18 44 22S60 58 80 46S96 12 114 14" class="ln"/><circle cx="6" cy="60" r="3.2" class="st"/></svg><b>Endless road</b><small>${END.on ? `road ${mpEsc(END.seed)} · click: a new one` : last ? `road ${mpEsc(last)}${best ? ` · best ${endKm(best.m)}` : ''}` : 'a new road, as far as you get'}</small>`;
  b.title = 'One road that never ends, built as you drive: how far can you, or a network, go? (No laps; the network the lab has drives it with Drive it.)';
  b.addEventListener('click', () => { b.blur(); endStart(END.on ? endNewSeed() : last || endNewSeed()); });
  grid.append(b);
}
// may it be driven now: alone, or in a race room outside races (as the autopilot); not the map editor, nor watching
const endCan = () => !MP.edit && !MP.watch && !MP.spectator && !ed.on && aiAllowed();
// its button (the rail's Endless road, ui.js): on it, or back to the track
const endBtn = document.createElement('button');
if (!AI_WK) {
  endBtn.id = 'endBtn'; endBtn.type = 'button'; endBtn.style.cssText = 'position:fixed;top:300px;right:12px;display:none';
  endBtn.title = 'One road that never ends, built as you drive: how far you, or a network (the lab\'s Drive it), can go';
  endBtn.addEventListener('click', e => { e.currentTarget.blur(); if (END.on) endLeave(); else if (endCan()) endStart(trkGet('carsim.endless')?.seed || endNewSeed()); else flash('Not during a race', '#ffd88a', 1.5); });
  document.body.append(endBtn);
  setInterval(() => {
    const show = END.on || endCan(), t = END.on ? '∞ Back to the track' : '∞ Endless road';
    if ((endBtn.style.display !== 'none') !== show) endBtn.style.display = show ? '' : 'none';
    if (endBtn.textContent !== t) { endBtn.textContent = t; endBtn.classList.toggle('on', END.on); }
  }, 250);
}
// the wreck's card says what R and T do here
let endWreckWas = null;
function endWreckCard() {
  const p = document.querySelector('#wreck p:last-child'); if (!p) return;
  endWreckWas ??= p.innerHTML;
  p.innerHTML = END.on ? '<b>R</b> or <b>Enter</b>: repaired, back on the road where you left it (a new run from there)<br><b>T</b>: from the start of this road' : endWreckWas;
}
