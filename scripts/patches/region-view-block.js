// ---------- a region's distant view and its towns (#394) ----------
// The world is the endless road's 400 m square; in a region the view goes on past it:
// - THE FAR GROUND (rvFar): a coarse terrain RV_SPAN on a side (RV_STEP m between its points) around the car, the region's own
//   hills (endTerrain's broad part, or a real place's elevation map, R.terrain), drawn only outside the world's square (its
//   fragments inside it are discarded: rvMatOf), built again once the car is RV_MOVE m from its middle; a skirt hangs from the
//   world's edge (rvSkirt) so no gap shows between the two. On it the big roads as ribbons (rvRoads: main roads, the motorway
//   and its ramps, from their 10 m points, on the far ground) and the woods as far trees (rvTrees: where the scenery's own noise
//   grows woods, 24 m apart, out to RV_TREES).
// - THE FOG goes further in a region (rvFrame: the weather's, its near ×3 and far ×8) and the camera's far plane with it.
// - TOWNS (rvTile): houses along the streets inside a town's radius (a main road's in a region of our own, any street's but
//   the motorway's in a real place), a slot every RV_SLOT m of each road and each side, each from its road's id, the slot and
//   the side alone (so a tile is the same whenever it is built), set back from the road, kept off other roads, junctions and
//   each other; and around an invented town's square a ring of them facing it. Built a RV_TILE m tile at a time, around the
//   car out to RV_HOUSES, drawn as instances (walls of one or two floors with windows, pitched roofs). They are solid: in the
//   world each is a row of circles among the scenery's (rvHouseItems, from endScenery: scnCollide meets them, "Hit a house"),
//   and the scenery's trees keep off them (scnRoom).
// Everything here is drawn in the region's own coordinates less the world's origin (END.ox / END.oz: rvPlace, at every
// endShift): nothing of it is in the physics but the houses' circles, nor in the workers.
const RV_STEP = 32, RV_N = 201, RV_SPAN = RV_STEP * (RV_N - 1), RV_MOVE = 600, RV_TREES = 1800, RV_TILE = 400, RV_HOUSES = 2000, RV_SLOT = 15;
const RV_LIT = 0.66;                                                 // (the far ground's colours as dark as the world's ground looks: it is lit plainly)
const RV = { on: false, cx: 0, cz: 0, Hc: null, far: null, skirt: null, roads: null, trees: null, mat: null, rmat: null, tmat: null, tiles: new Map(), hg: null, hdirty: false, hT: 0, R: null, cam: 0, geo: null };
SCN_NAME.house = 'a house';
// the region's ground far off: its broad hills (endTerrain's, without its two finest ripples), or a real place's
function rvH(x, z) {
  const R = REG.R; if (R?.real && R.terrain) return R.terrain(x, z);
  return 4 + 6.5 * n1(x / 170 + 3.1, z / 170 - 1.7) + 2.6 * n2(x / 74 - 5, z / 74 + 2) + 0.6 * n3(x / 26 + 1, z / 26 - 3);
}
// the far ground's height at (x, z) (the region's metres), as its triangles have it near enough (bilinear on its grid)
function rvSurf(x, z) {
  if (!RV.Hc) return rvH(x, z);
  const fx = clamp((x - RV.cx) / RV_STEP + (RV_N - 1) / 2, 0, RV_N - 1.001), fz = clamp((z - RV.cz) / RV_STEP + (RV_N - 1) / 2, 0, RV_N - 1.001);
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, H = RV.Hc, k = j * RV_N + i;
  return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - tz) + (H[k + RV_N] * (1 - tx) + H[k + RV_N + 1] * tx) * tz;
}
// a material that draws nothing inside the world's square (the world has the ground, roads and trees there)
function rvMatOf(mat, whole) {                                         // (whole: by an instance's place, all of it or none)
  mat.onBeforeCompile = sh => {
    sh.uniforms.rvHalf = { value: HALF - 0.6 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 rvW;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n  { vec4 w = vec4(${whole ? 'vec3(0.0)' : 'transformed'}, 1.0);\n  #ifdef USE_INSTANCING\n  w = instanceMatrix * w;\n  #endif\n  rvW = (modelMatrix * w).xz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 rvW; uniform float rvHalf;')
      .replace('void main() {', 'void main() {\n  if (abs(rvW.x) < rvHalf && abs(rvW.y) < rvHalf) discard;');
  };
  mat.customProgramCacheKey = () => whole ? 'rvOutWhole' : 'rvOut';
  return mat;
}
// the far ground's colour at (x, z): earth and dry grass in broad patches, the woods darker
function rvCol(x, z, out, o) {
  const g = clamp(0.55 + 0.6 * n2(x / 310 + 9, z / 310 - 4) + 0.25 * n3(x / 90, z / 90 + 6), 0, 1);
  const wood = 0.8 * n2(x / 55 + 17.3, z / 55 - 9.1) + 0.35 * n3(x / 19 - 3.7, z / 19 + 5.2), w = smooth(clamp((wood - 0.2) / 0.3, 0, 1));
  let r = lerp(0.42, 0.53, g), gg = lerp(0.29, 0.45, g), b = lerp(0.17, 0.24, g);
  r = lerp(r, 0.24, w * 0.8); gg = lerp(gg, 0.28, w * 0.8); b = lerp(b, 0.13, w * 0.8);
  out[o] = r * RV_LIT; out[o + 1] = gg * RV_LIT; out[o + 2] = b * RV_LIT;
}

// ---- the far ground around (cx, cz), its roads and its trees ----
function rvFar() {
  const E = END, R = REG.R, cx = Math.round((car.pos.x + E.ox) / RV_STEP) * RV_STEP, cz = Math.round((car.pos.z + E.oz) / RV_STEP) * RV_STEP, h0 = (RV_N - 1) / 2;
  RV.cx = cx; RV.cz = cz; RV.R = R;
  const n = RV_N * RV_N, Hc = RV.Hc = new Float32Array(n);
  for (let j = 0; j < RV_N; j++) for (let i = 0; i < RV_N; i++) Hc[j * RV_N + i] = rvH(cx + (i - h0) * RV_STEP, cz + (j - h0) * RV_STEP);
  const roads = rvRoadPts(); rvCarve(roads);
  if (!RV.geo) {                                                       // (the grid's triangles: made once)
    const idx = new Uint16Array((RV_N - 1) ** 2 * 6); let p = 0;
    for (let j = 0; j < RV_N - 1; j++) for (let i = 0; i < RV_N - 1; i++) { const a = j * RV_N + i, b = a + 1, c = a + RV_N, d = c + 1; idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d; }
    const g = RV.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    RV.mat = rvMatOf(new THREE.MeshLambertMaterial({ vertexColors: true }));
    RV.far = new THREE.Mesh(g, RV.mat); RV.far.frustumCulled = false; RV.far.name = 'region far ground'; scene.add(RV.far);
  }
  RV.far.visible = true;
  const g = RV.geo, pos = g.attributes.position.array, nrm = g.attributes.normal.array, col = g.attributes.color.array;
  for (let j = 0; j < RV_N; j++) for (let i = 0; i < RV_N; i++) {
    const k = j * RV_N + i, o = k * 3, x = (i - h0) * RV_STEP, z = (j - h0) * RV_STEP;
    pos[o] = x; pos[o + 1] = Hc[k]; pos[o + 2] = z;
    const hl = Hc[k - (i > 0 ? 1 : 0)], hr = Hc[k + (i < RV_N - 1 ? 1 : 0)], hd = Hc[k - (j > 0 ? RV_N : 0)], hu = Hc[k + (j < RV_N - 1 ? RV_N : 0)];
    const nx = hl - hr, ny = 2 * RV_STEP, nz = hd - hu, l = Math.hypot(nx, ny, nz);
    nrm[o] = nx / l; nrm[o + 1] = ny / l; nrm[o + 2] = nz / l;
    rvCol(cx + x, cz + z, col, o);
  }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.color.needsUpdate = true;
  g.computeBoundingSphere();
  rvRoads(roads); RV.treesDue = true;                                  // (the trees with the next frame: not all in one)
  RV.hdirty = true;
}
// the region's big roads (main roads, the motorway's carriageways and ramps) near the far ground
function rvBig(x0, z0, x1, z1) {
  const R = REG.R, box = e => e.bb ? e.bb[0] <= x1 && e.bb[2] >= x0 && e.bb[1] <= z1 && e.bb[3] >= z0 : true;
  if (R.real) { try { return R.edgesIn(x0, z0, x1, z1).filter(e => e.cls !== 'local'); } catch (e) { return []; } }
  return [...(R.mains || []), ...(R.motorways || []).flatMap(W => [W.a, W.b]), ...(R.ramps || [])].filter(e => e && e.c && box(e));
}
// their 10 m points in the far ground's box with their heights: near the car (RV_EXACT) the road's own (its metre points'),
// further the hills under it averaged over ±80 m (as a road's are, without the pins where roads meet): [{ X, Z, Y, n, half }]
const RV_EXACT = 1100;
function rvRoadPts() {
  const R = REG.R, hs = RV_SPAN / 2 - RV_STEP, x0 = RV.cx - hs, z0 = RV.cz - hs, x1 = RV.cx + hs, z1 = RV.cz + hs, out = [];
  RV.near = new Map();                                                 // (their points by 40 m cells: the far trees keep off them)
  for (const e of rvBig(x0, z0, x1, z1)) {
    const P = e.c, n = P.n, X = [], Z = [], Y = [], s = new Float64Array(n), T = new Float32Array(n);
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(P.X[i] - P.X[i - 1], P.Z[i] - P.Z[i - 1]);
    let a = -1, b = -1, exact = false;
    for (let i = 0; i < n; i++) {
      RV.near.set(Math.floor(P.X[i] / 40) * 100003 + Math.floor(P.Z[i] / 40), true);
      if (P.X[i] < x0 - 100 || P.X[i] > x1 + 100 || P.Z[i] < z0 - 100 || P.Z[i] > z1 + 100) continue;
      if (a < 0) a = i; b = i;
      if (Math.hypot(P.X[i] - RV.cx, P.Z[i] - RV.cz) < RV_EXACT) exact = true;
    }
    if (a < 0) continue;
    a = Math.max(0, a - 8); b = Math.min(n - 1, b + 8);
    for (let i = a; i <= b; i++) T[i] = rvH(P.X[i], P.Z[i]);
    const F = exact ? R.fine(e) : null;
    for (let i = a; i <= b; i++) {
      let y;
      if (F) y = F.H[clamp(Math.round(s[i] / F.ds), 0, F.n - 1)];
      else { let t = 0, c = 0; for (let k = Math.max(a, i - 8); k <= Math.min(b, i + 8); k++) { t += T[k]; c++; } y = t / c; }
      X.push(P.X[i]); Z.push(P.Z[i]); Y.push(y);
    }
    out.push({ X, Z, Y, n: X.length, half: e.half || 6 });
  }
  return out;
}
// the far ground brought to the roads: flat at their height across their width, eased back into the hills over 36 m
function rvCarve(roads) {
  const Hc = RV.Hc, n = RV_N * RV_N, bd = new Float32Array(n).fill(1e9), by = new Float32Array(n), h0 = (RV_N - 1) / 2, reach = 44;
  for (const r of roads) for (let p = 0; p < r.n; p++) {
    const fi = (r.X[p] - RV.cx) / RV_STEP + h0, fj = (r.Z[p] - RV.cz) / RV_STEP + h0, rr = Math.ceil((r.half + reach) / RV_STEP);
    for (let j = Math.max(0, Math.floor(fj) - rr); j <= Math.min(RV_N - 1, Math.ceil(fj) + rr); j++) for (let i = Math.max(0, Math.floor(fi) - rr); i <= Math.min(RV_N - 1, Math.ceil(fi) + rr); i++) {
      const d = Math.hypot((i - fi) * RV_STEP, (j - fj) * RV_STEP) - r.half, k = j * RV_N + i;
      if (d < bd[k]) { bd[k] = d; by[k] = r.Y[p]; }
    }
  }
  for (let k = 0; k < n; k++) if (bd[k] < reach) Hc[k] = lerp(by[k] - 0.4, Hc[k], smooth(clamp((bd[k] - 8) / (reach - 8), 0, 1)));
}
function rvRoads(roads) {
  const pos = [], ox = RV.cx, oz = RV.cz;
  for (const r of roads) for (let i = 0; i < r.n - 1; i++) {
    const ax = r.X[i], az = r.Z[i], bx = r.X[i + 1], bz = r.Z[i + 1], w = r.half;
    const tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz) || 1, nx = -tz / l * w, nz = tx / l * w, ya = r.Y[i] + 0.15, yb = r.Y[i + 1] + 0.15;
    pos.push(ax + nx - ox, ya, az + nz - oz, bx + nx - ox, yb, bz + nz - oz, ax - nx - ox, ya, az - nz - oz, ax - nx - ox, ya, az - nz - oz, bx + nx - ox, yb, bz + nz - oz, bx - nx - ox, yb, bz - nz - oz);
  }
  if (RV.roads) { scene.remove(RV.roads); RV.roads.geometry.dispose(); RV.roads = null; }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nr = new Float32Array(pos.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));   // (up: lit as the ground)
  RV.rmat ||= rvMatOf(new THREE.MeshLambertMaterial({ color: 0x5c5c60, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  RV.roads = new THREE.Mesh(g, RV.rmat); RV.roads.frustumCulled = false; RV.roads.name = 'region far roads'; scene.add(RV.roads);
}
// the woods far off: a tree every 24 m (jittered) where the scenery's noise grows woods, not on the big roads nor in towns
function rvTrees() {
  const R = REG.R, list = [], h0 = RV_TREES, towns = (R.towns || []).filter(t => Math.abs(t.x - RV.cx) < h0 + t.radius && Math.abs(t.z - RV.cz) < h0 + t.radius);
  for (let gz = Math.floor((RV.cz - h0) / 16); gz * 16 < RV.cz + h0; gz++) for (let gx = Math.floor((RV.cx - h0) / 16); gx * 16 < RV.cx + h0; gx++) {
    const x = gx * 16 + scnRnd(gx, gz, 21) * 14, z = gz * 16 + scnRnd(gx, gz, 22) * 14;
    const wood = 0.8 * n2(x / 55 + 17.3, z / 55 - 9.1) + 0.35 * n3(x / 19 - 3.7, z / 19 + 5.2); if (wood < 0.25 || scnRnd(gx, gz, 23) > 0.85) continue;
    if (Math.hypot(x - RV.cx, z - RV.cz) > h0) continue;
    let near = false; for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1; b++) if (RV.near.has((Math.floor(x / 40) + a) * 100003 + Math.floor(z / 40) + b)) { near = true; break; }
    if (near || towns.some(t => Math.hypot(x - t.x, z - t.z) < t.radius * 0.8)) continue;
    list.push([x, z, 1.1 + 0.6 * scnRnd(gx, gz, 24), scnRnd(gx, gz, 25), n1(x / 90 + 2.2, z / 90 + 7.4) > 0.1]);
  }
  if (RV.trees) { scene.remove(RV.trees); RV.trees.dispose(); RV.trees = null; }
  if (!list.length) return;
  RV.tgeo ||= (() => {                                                 // (a lumpy crown on a stub of trunk, faceted)
    const c = new THREE.IcosahedronGeometry(2.6, 0); c.scale(1, 1.25, 1); c.translate(0, 4.6, 0);
    const t = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 5, 1); t.translate(0, 1.2, 0);
    const parts = [c, t].map(g => g.toNonIndexed()), n = parts.reduce((s, g) => s + g.attributes.position.count, 0), p = new Float32Array(n * 3); let o = 0;
    for (const g of parts) { p.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
  })();
  RV.tmat ||= rvMatOf(new THREE.MeshLambertMaterial({ color: 0xffffff }), true);
  const M = RV.trees = new THREE.InstancedMesh(RV.tgeo, RV.tmat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  list.forEach(([x, z, sc, c, pine], i) => {
    M.setMatrixAt(i, m4.compose(v.set(x - RV.cx, rvSurf(x, z) - 0.3, z - RV.cz), q, s.set(sc * (pine ? 0.75 : 1), sc * (pine ? 1.25 : 1), sc * (pine ? 0.75 : 1))));
    M.setColorAt(i, pine ? col.setHSL(0.27 + 0.04 * c, 0.32, 0.16 + 0.05 * c) : col.setHSL(0.19 + 0.07 * c, 0.4 + 0.1 * c, 0.24 + 0.06 * c));
  });
  M.frustumCulled = false; M.name = 'region far trees'; scene.add(M);
}
// the skirt from the world's edge down (the far ground can be a little lower there): its four sides, 2 m a step
function rvSkirt() {
  if (AI_WK || !RV.far) return;
  const pos = [], col = [], E = END, st = 8, tmp = [0, 0, 0];
  const side = (i0, j0, di, dj) => {
    for (let s = 0; s < N; s += st) {
      const ia = i0 + di * s, ja = j0 + dj * s, ib = ia + di * st, jb = ja + dj * st;
      const xa = -HALF + ia * CELL, za = -HALF + ja * CELL, xb = -HALF + ib * CELL, zb = -HALF + jb * CELL, ya = H[ja * V + ia] - 0.3, yb = H[jb * V + ib] - 0.3;   // (as the world's far ground draws its edge: updateFar)
      const da = Math.min(ya, rvSurf(xa + E.ox, za + E.oz)) - 6, db = Math.min(yb, rvSurf(xb + E.ox, zb + E.oz)) - 6;
      pos.push(xa, ya, za, xb, yb, zb, xa, da, za, xa, da, za, xb, yb, zb, xb, db, zb);
      rvCol(xa + E.ox, za + E.oz, tmp, 0); for (let k = 0; k < 6; k++) col.push(tmp[0], tmp[1], tmp[2]);
    }
  };
  side(0, 0, 1, 0); side(0, N, 1, 0); side(0, 0, 0, 1); side(N, 0, 0, 1);
  if (RV.skirt) { scene.remove(RV.skirt); RV.skirt.geometry.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nr = new Float32Array(pos.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));   // (lit as the ground beside it: no dark line)
  RV.smat ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  RV.skirt = new THREE.Mesh(g, RV.smat); RV.skirt.frustumCulled = false; RV.skirt.name = 'region world skirt'; scene.add(RV.skirt);
  RV.skirtAt = [E.ox, E.oz];
}

// ---- towns: houses ----
// a house's floors: one or two in a village, more in a big town's middle, up to five in a city's (f: how far out, 0 to 1)
const rvFloors = (t, f, u) => clamp(1 + Math.floor((t.kind === 'city' ? 4 : t.kind === 'town' || t.radius > 550 ? 2 : 1) * (1 - f) * 0.7 + u * 1.8), 1, 5);
const rvHash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h | 0; };
// a tile's houses ({ x, z, rot, w, d, fl, y, c, roof }), from the roads in it inside a town (see the head)
function rvTile(ti, tj) {
  const R = REG.R, x0 = ti * RV_TILE, z0 = tj * RV_TILE, x1 = x0 + RV_TILE, z1 = z0 + RV_TILE, out = [];
  const towns = (R.towns || []).filter(t => t.radius && t.x + t.radius > x0 && t.x - t.radius < x1 && t.z + t.radius > z0 && t.z - t.radius < z1);
  if (!towns.length) return out;
  const fits = (x, z, rr) => !out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (rr + o.rr) ** 2 * 0.8);
  const clear = (x, z, rr, e) => { const nr = R.nearest(x, z, rr + 14); return !nr || (nr.e === e ? nr.d >= e.half + rr * 0.55 : nr.d >= nr.e.half + rr + 1.5); };
  let edges; try { edges = R.edgesIn(x0, z0, x1, z1); } catch (err) { return out; }
  for (const e of edges) {
    if (e.cls === 'motorway' || e.cls === 'ramp' || (!R.real && e.cls !== 'main')) continue;
    const F = R.fine(e), L = (F.n - 1) * F.ds, eh = rvHash(e.id);
    for (let k = 1, s = RV_SLOT * 0.5; s < L - 5; k++, s = (k - 0.5) * RV_SLOT) {
      const i = clamp(Math.round(s / F.ds), 2, F.n - 3), px = F.X[i], pz = F.Z[i];
      if (px < x0 || px >= x1 || pz < z0 || pz >= z1) continue;      // (the slot is this tile's where its road point is)
      const t = towns.find(t => (px - t.x) ** 2 + (pz - t.z) ** 2 < (t.radius * 0.9) ** 2); if (!t) continue;
      const dt = Math.hypot(px - t.x, pz - t.z); if (!R.real && dt < 40) continue;
      if (e.nodes?.some(q => Math.abs(q.s - s) < 20)) continue;
      const tx = F.X[i + 2] - F.X[i - 2], tz = F.Z[i + 2] - F.Z[i - 2], tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl;
      for (const sd of [1, -1]) {
        const r = c => scnRnd(eh, k * 2 + (sd > 0 ? 1 : 0), c), f = dt / t.radius;
        if (r(1) < 0.12 + 0.45 * f * f) continue;
        const w = 7 + 4 * r(2), d = 7 + 3 * r(3), fl = rvFloors(t, f, r(4)), back = e.half + 3 + d / 2 + 1.5 * r(5), rr = Math.hypot(w, d) / 2;
        const x = px - uz * back * sd, z = pz + ux * back * sd;
        if (!fits(x, z, rr) || !clear(x, z, rr, e)) continue;
        out.push({ x, z, rot: Math.atan2(ux, uz), w, d, fl, rr, y: F.H[i], c: r(6), roof: r(7) });
      }
    }
  }
  // around an invented town's square, if its middle is in this tile: a ring facing it
  if (!R.real) for (const t of towns) {
    if (t.x < x0 || t.x >= x1 || t.z < z0 || t.z >= z1 || !t.roads?.length) continue;
    const e0 = R.edge(t.roads[0]), F0 = e0 && R.fine(e0), y = F0 ? F0.H[e0.ends[0].town === t.id ? 0 : F0.n - 1] : rvH(t.x, t.z), th = rvHash('T' + t.id);
    const rr0 = 26 + Math.min(10, t.radius / 60);
    for (let a = 0, k = 0; a < TAU - 0.15; k++) {
      const r = c => scnRnd(th, k, c), w = 8 + 4 * r(1), d = 8 + 2 * r(2), fl = Math.max(2, rvFloors(t, 0, r(3))), rc = rr0 + d / 2, rr = Math.hypot(w, d) / 2;
      const x = t.x + Math.cos(a) * rc, z = t.z + Math.sin(a) * rc;
      if (fits(x, z, rr) && clear(x, z, rr, null)) out.push({ x, z, rot: Math.atan2(-Math.sin(a), Math.cos(a)), w, d, fl, rr, y, c: r(4), roof: r(5) });
      a += (w + 2.5) / rc;
    }
  }
  return out;
}
// the tiles around the car (a few each frame), and the instances drawn again once they change or the world is built
function rvHouses(dt, budget = 2) {
  const cx = car.pos.x + END.ox, cz = car.pos.z + END.oz, a0 = Math.floor((cx - RV_HOUSES) / RV_TILE), a1 = Math.floor((cx + RV_HOUSES) / RV_TILE);
  const b0 = Math.floor((cz - RV_HOUSES) / RV_TILE), b1 = Math.floor((cz + RV_HOUSES) / RV_TILE), want = new Set(), miss = [];
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
    const key = a + ',' + b; want.add(key);
    if (!RV.tiles.has(key)) miss.push([key, a, b, ((a + 0.5) * RV_TILE - cx) ** 2 + ((b + 0.5) * RV_TILE - cz) ** 2]);
  }
  miss.sort((p, q) => p[3] - q[3]);                                    // (the nearest first)
  for (const [key, a, b] of miss.slice(0, budget)) {
    const L = rvTile(a, b); RV.tiles.set(key, L);
    if (L.length) RV.hdirty = true;
  }
  for (const k of RV.tiles.keys()) if (!want.has(k)) { if (RV.tiles.get(k).length) RV.hdirty = true; RV.tiles.delete(k); }
  if (RV.hdirty && (RV.hT -= dt) <= 0) { RV.hdirty = false; RV.hT = 0.5; rvHouseDraw(); }
}
// the walls (a floor of windows on every side, for each of its floors) and the roofs (pitched, along the house's width)
function rvHouseGeos() {
  if (RV.hgeo) return RV.hgeo;
  const tex = fl => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64 * fl + 32; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#b9b4aa'; g.fillRect(0, cv.height - 32, cv.width, 32);   // (the plinth)
    g.fillStyle = '#3d4650';
    for (let f = 0; f < fl; f++) for (let c = 0; c < 3; c++) g.fillRect(12 + c * 40, 14 + f * 64, 24, 32);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const walls = () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) if (Math.abs(g.attributes.normal.getY(i)) > 0.5) uv.setXY(i, 0.02, 0.98); return g; };   // (top and bottom: plain)
  const roof = new THREE.BufferGeometry(), P = [];                     // (a prism: its ridge along x at the top, eaves at z ±0.5)
  const tri = (a, b, c) => P.push(...a, ...b, ...c);
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], E2 = [-0.5, 1, 0], F2 = [0.5, 1, 0];
  tri(A, E2, F2); tri(A, F2, B); tri(D, C, F2); tri(D, F2, E2); tri(A, D, E2); tri(B, F2, C);
  roof.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); roof.computeVertexNormals();
  const mats = [];
  return RV.hgeo = { walls: walls(), mat: fl => mats[fl] ||= new THREE.MeshStandardMaterial({ map: tex(fl), roughness: 0.85 }), roof,
    mr: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }) };
}
// a house's base: on the world's ground where it is built (the lowest of its corners), else its road's height
function rvBase(h) {
  const E = END, x = h.x - E.ox, z = h.z - E.oz, m = HALF - 4;
  if (Math.abs(x) > m || Math.abs(z) > m) return Math.min(h.y, rvSurf(h.x, h.z)) - 0.2;
  const c = Math.cos(h.rot), s = Math.sin(h.rot); let y = Infinity;
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const lx = a * h.w / 2, lz = b * h.d / 2; y = Math.min(y, heightAt(clamp(x + lx * s + lz * c, -m, m), clamp(z + lx * c - lz * s, -m, m))); }
  return y - 0.15;
}
function rvHouseDraw() {
  if (AI_WK) return;
  const G = rvHouseGeos(), all = []; for (const L of RV.tiles.values()) for (const h of L) all.push(h);
  if (RV.hg) { scene.remove(RV.hg); for (const m of RV.hg.children) m.dispose(); RV.hg = null; }
  if (!all.length) return;
  const grp = RV.hg = new THREE.Group(); grp.name = 'region houses'; scene.add(grp); grp.position.set(-END.ox, 0, -END.oz);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const WALL = [[0.93, 0.9, 0.84], [0.95, 0.88, 0.72], [0.86, 0.83, 0.78], [0.9, 0.78, 0.66], [0.78, 0.82, 0.8], [0.96, 0.94, 0.9]];
  for (let fl = 1; fl <= 5; fl++) {
    const L = all.filter(h => h.fl === fl); if (!L.length) continue;
    const M = new THREE.InstancedMesh(G.walls, G.mat(fl), L.length);
    L.forEach((h, i) => { h.base = rvBase(h); q.setFromEuler(e.set(0, h.rot, 0)); M.setMatrixAt(i, m4.compose(v.set(h.x, h.base - 1.2, h.z), q, s.set(h.w, fl * 3 + 1.2, h.d))); const c = WALL[Math.floor(h.c * WALL.length)]; M.setColorAt(i, col.setRGB(c[0], c[1], c[2])); });
    M.castShadow = M.receiveShadow = true; M.frustumCulled = false; grp.add(M);
  }
  const RM = new THREE.InstancedMesh(G.roof, G.mr, all.length);
  all.forEach((h, i) => { q.setFromEuler(e.set(0, h.rot, 0)); RM.setMatrixAt(i, m4.compose(v.set(h.x, h.base + h.fl * 3, h.z), q, s.set(h.w + 0.7, h.fl > 2 ? 0.12 * h.d + 0.4 : 0.3 * h.d + 0.8, h.d + 0.7)));   // (a taller one's roof lower)
    RM.setColorAt(i, h.roof < 0.65 ? col.setHSL(0.03 + 0.03 * h.roof, 0.55, 0.32 + 0.08 * h.roof) : col.setHSL(0.6, 0.06, 0.22 + 0.1 * h.roof)); });
  RM.castShadow = true; RM.frustumCulled = false; grp.add(RM);
}
// the tiles under the world, built now (endScenery's first step, in the page and in the simulator module alike: what the car
// meets never waits for the drawing's pace); those far off dropped
function rvWorldTiles() {
  if (RV.R !== REG.R) { RV.tiles.clear(); RV.R = REG.R; RV.Hc = null; }
  const E = END, m = HALF + 30;
  for (let b = Math.floor((E.oz - m) / RV_TILE); b <= Math.floor((E.oz + m) / RV_TILE); b++) for (let a = Math.floor((E.ox - m) / RV_TILE); a <= Math.floor((E.ox + m) / RV_TILE); a++) {
    const key = a + ',' + b; if (!RV.tiles.has(key)) { RV.tiles.set(key, rvTile(a, b)); RV.hdirty = true; }
  }
  for (const key of RV.tiles.keys()) { const [a, b] = key.split(',').map(Number); if (Math.hypot((a + 0.5) * RV_TILE - E.ox, (b + 0.5) * RV_TILE - E.oz) > RV_HOUSES + 2 * RV_TILE) RV.tiles.delete(key); }
}
// in the world: each house as circles along its width, among the scenery's solid things (endScenery's list)
function rvHouseItems(out) {
  const E = END, m = HALF - 4;
  for (const L of RV.tiles.values()) for (const h of L) {
    const x = h.x - E.ox, z = h.z - E.oz; if (Math.abs(x) > m + 12 || Math.abs(z) > m + 12) continue;
    const n = Math.max(1, Math.ceil(h.w / (h.d * 0.85))), r = h.d / 2 * 1.02, sx = Math.sin(h.rot), sz = Math.cos(h.rot), y = h.base ?? rvBase(h);
    for (let k = 0; k < n; k++) { const o = n === 1 ? 0 : (k / (n - 1) - 0.5) * (h.w - h.d), px = x + sx * o, pz = z + sz * o; if (Math.abs(px) < m && Math.abs(pz) < m) out.push({ k: 'house', x: px, z: pz, y, s: 1, rot: 0, c: 0, r, h: h.fl * 3 + 2 }); }
  }
}
// is (x, z) (the world's) on a house, or within m of one (the scenery's trees keep off)
function rvHouseAt(x, z, m = 2) {
  const ax = x + END.ox, az = z + END.oz, L = RV.tiles.get(Math.floor(ax / RV_TILE) + ',' + Math.floor(az / RV_TILE)); if (!L) return false;
  return L.some(h => (h.x - ax) ** 2 + (h.z - az) ** 2 < (h.rr + m) ** 2);
}

// ---- each HUD frame (20 a second): the fog and the camera's reach, the far ground followed, the houses around ----
function rvFrame(dt = 0.05) {
  if (AI_WK) return;
  if (!END.reg) { if (RV.on) rvOff(); return; }
  RV.on = true;
  if (!ed.on) { const f = WEATHER.fog; scene.fog.near = f[0] * 3; scene.fog.far = f[1] * 8; }
  const far = Math.max(4500, scene.fog.far * 1.6); if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
  const ax = car.pos.x + END.ox, az = car.pos.z + END.oz;
  if (!RV.Hc || RV.R !== REG.R || Math.hypot(ax - RV.cx, az - RV.cz) > RV_MOVE) { if (RV.R !== REG.R) { RV.tiles.clear(); RV.hdirty = true; } rvFar(); rvSkirt(); }   // (rvFar sets RV.R)
  else if (RV.treesDue) { RV.treesDue = false; rvTrees(); }
  rvHouses(dt);
  rvPlace();
}
// where they are drawn: the region's place less the world's origin
function rvPlace() {
  if (!RV.on) return;
  const E = END;
  for (const m of [RV.far, RV.roads, RV.trees]) if (m) m.position.set(RV.cx - E.ox, 0, RV.cz - E.oz);
  if (RV.hg) RV.hg.position.set(-E.ox, 0, -E.oz);
  if (RV.skirt && RV.skirtAt) RV.skirt.position.set(RV.skirtAt[0] - E.ox, 0, RV.skirtAt[1] - E.oz);
}
// the world's strips built (the region's lines drawn again): the skirt on its new edge, the houses on the ground as built
function rvLines() { if (AI_WK || !END.reg || !RV.Hc) return; rvSkirt(); RV.hdirty = true; RV.hT = 0; }
// off a region: none of it, the weather's fog and the camera's reach again
function rvOff() {
  RV.on = false;
  for (const k of ['far', 'roads', 'trees', 'skirt', 'hg']) if (RV[k]) RV[k].visible = false;
  if (RV.roads) { scene.remove(RV.roads); RV.roads.geometry.dispose(); RV.roads = null; }
  if (RV.trees) { scene.remove(RV.trees); RV.trees.dispose(); RV.trees = null; }
  if (RV.skirt) { scene.remove(RV.skirt); RV.skirt.geometry.dispose(); RV.skirt = null; }
  if (RV.hg) { scene.remove(RV.hg); for (const m of RV.hg.children) m.dispose(); RV.hg = null; }
  RV.Hc = null; RV.tiles.clear();
  if (!ed.on) { scene.fog.near = WEATHER.fog[0]; scene.fog.far = WEATHER.fog[1]; }
  if (camera.far !== 2000) { camera.far = 2000; camera.updateProjectionMatrix(); }
}
