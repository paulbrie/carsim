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
const REG = { R: null, mod: null, seed: null, cur: null, odo: 0, zoom: 1, lims: null, pe: null, pi: null, pd: null };
const REG_ZOOMS = [600, 1200, 2500, 5000, 10000, 25000, 100000];   // the minimap's width, m
const REG_RAD = { main: END_RAD, local: 18 };                      // the ground shaped for a road out to so far from its middle
const regLoad = async () => REG.mod ||= await import(new URL('region-gen.js', import.meta.url).href);
const regKm = m => endKm(m);
// the region from the menu (seed: the region; a new one if none)
async function regStart(seed) {
  if (!endCan() || REG.busy) return;
  REG.busy = true; showBusy('Building the region…');
  try {
    const mod = await regLoad();
    seed = String(seed || endNewSeed());
    if (!REG.R || REG.R.seed !== seed) REG.R = mod.createRegion({ seed, terrain: endTerrain });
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
  const x0 = ox + i0 * CELL - END_RAD, x1 = ox + i1 * CELL + END_RAD, z0 = oz + j0 * CELL - END_RAD, z1 = oz + j1 * CELL + END_RAD;
  const roads = R.edgesIn(x0, z0, x1, z1); if (!roads.length) return;   // (ox + i * CELL: a cell's place in the world's own metres)
  const w = i1 - i0 + 1, n = w * (j1 - j0 + 1);
  // each cell's two nearest roads (by the edge of their asphalt, from points 3 m apart): their indices and points
  const d1 = new Float32Array(n).fill(1e9), d2 = new Float32Array(n).fill(1e9), r1 = new Int16Array(n).fill(-1), r2 = new Int16Array(n).fill(-1), s1 = new Int32Array(n), s2 = new Int32Array(n);
  const FS = roads.map(e => R.fine(e)), STRIDE = 3;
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
      let e = roads[r1[q]], p = on(FS[r1[q]], s1[q], x, z);
      if (r2[q] >= 0 && d2[q] < d1[q] + 2) { const f = roads[r2[q]], p2 = on(FS[r2[q]], s2[q], x, z); if (p2.d - f.half < p.d - e.half) { e = f; p = p2; } }
      const d = p.d, rad = REG_RAD[e.cls]; if (d > rad) continue;
      const wgt = d <= e.flat ? 0 : smooth(clamp((d - e.flat) / clamp(2.5 * Math.abs(p.h - B[k]), 4, rad - e.flat), 0, 1));
      B[k] = lerp(p.h, B[k], wgt); D[k] = d - e.half + ROAD_HALF;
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
function regWalk(e, i, dir, len) {
  const R = REG.R, out = [];
  let F = R.fine(e), at = i, guard = 0;
  while (out.length < len && guard++ < 50) {
    const br = R.branches(e, at, dir), stop = br ? br.i : dir > 0 ? F.n - 1 : 0;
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
      let t = Math.atan2(G.X[b] - G.X[a], G.Z[b] - G.Z[a]) - hIn; t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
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
  const nr = R.nearest(x, z, wide ? 300 : 40);
  if (!nr) { E.off = 99; return; }
  const F = R.fine(nr.e), i = clamp(Math.round(nr.i), 0, F.n - 1), a = Math.max(0, i - 1), b = Math.min(F.n - 1, i + 1);
  if (!wide && REG.pe) for (let k = 0; k < REG.pe.length; k++) if (REG.pe[k] === nr.e && Math.abs(REG.pi[k] - i) <= 2) { E.sCar = k; E.off = nr.d; return; }   // (beside the stretch: no new one)
  const dir = (F.X[b] - F.X[a]) * fwd.x + (F.Z[b] - F.Z[a]) * fwd.z >= 0 ? 1 : -1;
  REG.cur = { e: nr.e, i, dir }; E.off = nr.d;
  regSlice();
}
// the main roads' lines (edges, dashed middle), not across a junction; local roads have none
function regLines() {
  if (AI_WK) return;
  const E = END, R = REG.R, pos = [], m = HALF - 20;
  const quad = (ax, az, bx, bz, cx, cz, dx, dz) => {
    const y = (x, z) => heightAt(x, z) + 0.012;
    pos.push(ax, y(ax, az), az, cx, y(cx, cz), cz, bx, y(bx, bz), bz, bx, y(bx, bz), bz, cx, y(cx, cz), cz, dx, y(dx, dz), dz);
  };
  for (const e of R.edgesIn(E.ox - m, E.oz - m, E.ox + m, E.oz + m)) {
    if (e.cls !== 'main') continue;
    const F = R.fine(e), gaps = e.nodes.map(q => { const t = q.j[0] === 'T'; let w = t ? 22 : 9; if (q.j[0] === 'X') { const o = (R.junctions.get(q.j) || []).find(b => b.e !== e.id); if (o) w = R.edge(o.e).half + 3; } return [q.s - w, q.s + w]; });
    for (let s = 0; s < F.n - 1; s++) {
      const x0 = F.X[s] - E.ox, z0 = F.Z[s] - E.oz, x1 = F.X[s + 1] - E.ox, z1 = F.Z[s + 1] - E.oz;
      if (Math.max(Math.abs(x0), Math.abs(z0), Math.abs(x1), Math.abs(z1)) > m) continue;
      const sm = s * F.ds; if (gaps.some(g => sm > g[0] && sm < g[1])) continue;
      const l0 = Math.hypot(x1 - x0, z1 - z0) || 1, t0x = (x1 - x0) / l0, t0z = (z1 - z0) / l0, nb = Math.min(F.n - 1, s + 2);
      const l1 = Math.hypot(F.X[nb] - F.X[s + 1], F.Z[nb] - F.Z[s + 1]) || 1, t1x = nb > s + 1 ? (F.X[nb] - F.X[s + 1]) / l1 : t0x, t1z = nb > s + 1 ? (F.Z[nb] - F.Z[s + 1]) / l1 : t0z;
      const strip = (off, w) => quad(x0 - t0z * (off + w), z0 + t0x * (off + w), x0 - t0z * (off - w), z0 + t0x * (off - w), x1 - t1z * (off + w), z1 + t1x * (off + w), x1 - t1z * (off - w), z1 + t1x * (off - w));
      strip(e.half - 1.5, 0.075); strip(-(e.half - 1.5), 0.075);
      if (Math.floor(sm) % 9 < 3) strip(0, 0.065);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  if (!END_LINE.mesh) {
    END_LINE.mat = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.75, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    END_LINE.mesh = new THREE.Mesh(g, END_LINE.mat); END_LINE.mesh.frustumCulled = false; END_LINE.mesh.receiveShadow = true; END_LINE.mesh.renderOrder = 1; scene.add(END_LINE.mesh);
  } else { END_LINE.mesh.geometry.dispose(); END_LINE.mesh.geometry = g; }
  END_LINE.mesh.visible = true;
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
    const F = R.fine(e);
    for (const dir of [1, -1]) {
      const L = R.lim(e, dir), off = e.half + 1.8;
      const put = (key, i, h) => {
        const a = clamp(i, 0, F.n - 2), tx = (F.X[a + 1] - F.X[a]) * dir, tz = (F.Z[a + 1] - F.Z[a]) * dir, l = Math.hypot(tx, tz) || 1;
        const x = F.X[i] - E.ox - tz / l * off, z = F.Z[i] - E.oz + tx / l * off;
        if (Math.abs(x) < m && Math.abs(z) < m && !e.nodes.some(q => Math.abs(q.s - i * F.ds) < 14)) list.push([key, x, z, Math.atan2(-tx, -tz), h]);
      };
      for (let k = 1; k < F.n; k++) {
        const i = dir > 0 ? k : F.n - 1 - k, prev = i - dir;
        if (L[i] === L[prev]) continue;
        put('v' + L[i], i, 2);
        if (e.cls === 'main' && L[i] === 50) {                         // (into a town: its name, a little after)
          const t = REG.R.towns[e.ends[dir > 0 ? 1 : 0].town], near = Math.hypot(F.X[i] - t.x, F.Z[i] - t.z) < t.radius + 60;
          if (near) put('n:' + t.name, clamp(i + 8 * dir, 0, F.n - 1), 1.7);
        }
      }
    }
  }
  if (END_SIGN.group) { scene.remove(END_SIGN.group); for (const c of END_SIGN.group.children) c.dispose(); }
  const G = END_SIGN.group = new THREE.Group(); G.name = 'region signs'; scene.add(G);
  const geo = END_SIGN.geo ||= { pole: new THREE.CylinderGeometry(0.04, 0.04, 1, 6).translate(0, 0.5, 0), disc: new THREE.CircleGeometry(0.42, 28), tri: new THREE.PlaneGeometry(0.95, 0.95), board: new THREE.PlaneGeometry(0.5, 0.62), back: new THREE.CircleGeometry(0.42, 28).rotateY(Math.PI) };
  geo.name ||= new THREE.PlaneGeometry(1.5, 0.56); geo.nameBack ||= new THREE.PlaneGeometry(1.5, 0.56).rotateY(Math.PI);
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
  inst(geo.pole, poleMat, items, it => { v.set(it.x, it.y - 0.1, it.z); sc.set(1, it.h + 0.1 + (it.key[0] === 'n' ? 0.28 : 0.42), 1); });
  for (const key of new Set(items.map(it => it.key))) {
    const nm = key[0] === 'n', mat = END_SIGN.mats.get(key) || new THREE.MeshStandardMaterial({ map: nm ? regNameTex(key.slice(2)) : endSignTex(key), roughness: 0.55 });
    END_SIGN.mats.set(key, mat);
    const its = items.filter(it => it.key === key);
    inst(nm ? geo.name : geo.disc, mat, its, it => { front(it, 0.05); sc.set(1, 1, 1); });
    inst(nm ? geo.nameBack : geo.back, backMat, its, it => { front(it, 0.045); sc.set(1, 1, 1); });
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
  const E = END, F = REG.R.fine(p.e), i = clamp(Math.round(p.i), 0, F.n - 2), a = p.dir > 0 ? i : i + 1, b = p.dir > 0 ? i + 1 : i;
  const tx = F.X[b] - F.X[a], tz = F.Z[b] - F.Z[a], l = Math.hypot(tx, tz) || 1, lane = p.e.half / 2 - 0.4;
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
  const E = END, R = REG.R, x = car.pos.x + E.ox, z = car.pos.z + E.oz, nr = R.nearest(x, z, 400);
  if (E.run && !E.run.over && endDist() > 20) regOver('reset');
  const F = nr && R.fine(nr.e);
  let p = REG.cur;
  if (nr) { const i = clamp(Math.round(nr.i), 1, F.n - 2), dir = (F.X[i + 1] - F.X[i - 1]) * fwd.x + (F.Z[i + 1] - F.Z[i - 1]) * fwd.z >= 0 ? 1 : -1; p = { e: nr.e, i, dir }; }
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
  const T = REG.R.towns;
  if (e.cls === 'main') return `${T[e.ends[0].town].name} – ${T[e.ends[1].town].name}`;
  const m = REG.R.edge(e.ends[0].edge);
  return `local road${e.ends[1] ? '' : ' (no through road)'} off ${T[m.ends[0].town].name} – ${T[m.ends[1].town].name}`;
}
// the town ahead on this road, and how far
function regTownAhead() {
  const c = REG.cur; if (!c || c.e.cls !== 'main') return null;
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
  timerEl.innerHTML = `<div class="lt">REGION · ${mpEsc(REG.seed)}${R?.over === 'wrecked' ? ' · <span style="color:#ffb0a6">WRECKED</span>' : ''}</div>
    <div class="cur fold" data-fold="more" title="${more ? 'Hide' : 'Show'} the region's details" style="white-space:pre">${pad((m / 1000).toFixed(2), 6)} km</div>
    <div class="row"><span>TIME ${fmt(t)}</span><span>${Math.round(Math.abs(car.vel.dot(fwd)) * 3.6)} km/h</span></div>
    <div style="font-size:11px;opacity:.8;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${mpEsc(regRoadName(c?.e))}">${END.off > 12 ? 'off the road' : mpEsc(regRoadName(c?.e))}</div>${who}${!more ? '' : `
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
  mapB = { x0: car.pos.x - span / 2, z0: car.pos.z - span / 2, s, ox: 16, oz: 16 };
  c.clearRect(0, 0, W, mapCv.height);
  const wx0 = car.pos.x + E.ox - span / 2, wz0 = car.pos.z + E.oz - span / 2, wx1 = wx0 + span, wz1 = wz0 + span;
  const roads = span <= 5000 ? R.edgesIn(wx0, wz0, wx1, wz1) : R.mains.filter(e => e.bb[0] <= wx1 && e.bb[2] >= wx0 && e.bb[1] <= wz1 && e.bb[3] >= wz0);
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const cls of ['local', 'main']) {
    c.strokeStyle = cls === 'main' ? 'rgba(255,230,190,.75)' : 'rgba(200,205,215,.5)'; c.lineWidth = cls === 'main' ? Math.max(2.5, Math.min(8, 12 * s)) : Math.max(1.5, Math.min(5, 7 * s));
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
  c.save(); c.translate(cx, cy); c.rotate(-h); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
  c.fillStyle = 'rgba(255,255,255,.8)'; c.font = '600 18px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
  c.fillText(span >= 1000 ? span / 1000 + ' km' : span + ' m', 10, mapCv.height - 6);
}
if (!AI_WK) timerEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-reg]'); if (!b || !END.reg || e.button) return;
  e.preventDefault(); b.blur(); if (b.dataset.reg === 'new') regStart(endNewSeed()); else restartRun();
});
// the menu's card for it, after the endless road's
function regCard(grid) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'trk' + (END.reg ? ' on' : ''); b.disabled = !!TRK.busy || REG.busy;
  const last = trkGet('carsim.region')?.seed;
  b.innerHTML = `<svg viewBox="0 0 120 72" aria-hidden="true"><path d="M8 62L34 40L62 50L92 20L114 30M34 40L40 10M62 50L70 66M92 20L76 8" class="bed"/><path d="M8 62L34 40L62 50L92 20L114 30M34 40L40 10M62 50L70 66M92 20L76 8" class="ln"/><circle cx="34" cy="40" r="4" class="st"/><circle cx="92" cy="20" r="4" class="st"/></svg><b>Region</b><small>${END.reg ? `region ${mpEsc(REG.seed)} · click: a new one` : last ? `region ${mpEsc(last)} · 100 × 100 km` : '100 × 100 km of roads and towns'}</small>`;
  b.title = 'A region of 100 × 100 km: towns, the main roads between them, local roads, their junctions. Drive anywhere (- and = zoom the map).';
  b.addEventListener('click', () => { b.blur(); regStart(END.reg ? endNewSeed() : last || endNewSeed()); });
  grid.append(b);
}
