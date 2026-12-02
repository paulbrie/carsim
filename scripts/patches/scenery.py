# The countryside's scenery (#376): trees, pines, bushes and rocks, and no grass on the course.
#   - The course is bare earth: the dry grass is taken off it as the world is built (groomTrack), out to a metre past the
#     road's edge and back by the grooming's edge. (It used to go only where the ground is packed, C: the wheels loosen it,
#     and the grass came back wherever one had dug.)
#   - The scenery grows by itself from the world's noise (woods, scrub, open ground), kept off the course; the course's
#     wild growth says how much: none, sparse, normal or dense. The course editor's SCENERY plants more (brushes Trees,
#     Pines, Bushes, Rocks: a click one, a bigger brush and more strength more at once) and Clear takes them away, the
#     self-grown ones too. They are the course's terrain strokes (ops: tree, pine, bush, rock, clear; and wild { s }, the
#     last one counting), so every way a course travels keeps them (saved, exported, a room's map, the autopilot's
#     workers), and they are not in courseKey (as the other strokes are not): best laps and trainings stay the course's.
#   - Trees, pines and rocks are solid (scnCollide, from collideGates: every place the car is stepped): a hit dents and
#     damages as a gate post's does. Bushes are driven through. Nothing grows or is planted on the course.
#   - Drawn as a handful of instanced meshes (none in the autopilot's workers: AI_WK).
# Applies to public/sim/engine.js and index.html after nosand.py (last in the chain):
#   python3 scripts/patches/scenery.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep, hp = os.path.join(d, 'engine.js'), os.path.join(d, 'index.html')
s = open(ep, encoding='utf-8').read()
h = open(hp, encoding='utf-8').read()

def rep(a, b, which='s'):
    global s, h
    t = s if which == 's' else h
    n = t.count(a)
    assert n == 1, (which, n, a[:140])
    t = t.replace(a, b)
    if which == 's': s = t
    else: h = t

# ---- the scenery's state, before anything builds a world
rep("""let COUNTRY = false;                                         // the world was built as countryside (Earth, Road)
""", """let COUNTRY = false;                                         // the world was built as countryside (Earth, Road)
// the scenery (#376, buildScenery): what grows where, the solid ones by 8 m cells (scnCollide), their meshes;
// D: the distance to the course of each cell, from groomTrack (99 far off)
const SCN_KINDS = ['tree', 'pine', 'bush', 'rock'], SCN_OPS = new Set([...SCN_KINDS, 'clear', 'wild']);
const SCN_NAME = { tree: 'a tree', pine: 'a pine', rock: 'a rock' };
const SCN_R = { tree: 0.24, pine: 0.22, rock: 0.85 }, SCN_H = { tree: 5, pine: 6, rock: 0.7 };   // the solid part at scale 1: radius, height
const SCN = { D: null, items: [], grid: new Map(), group: null, geos: null };
""")

# ---- no grass on the course
rep("""  // separable box blur of the dunes (≈4 m) used to soften crests and slip faces on the racing line
""", """  // (#376) the course is bare: no grass on it, out to a metre past the road's edge, back by the grooming's edge
  SCN.D = D;
  if (COUNTRY) for (let k = 0; k < V * V; k++) if (D[k] < RAD) GRASS[k] = GRASS[k] * smooth(clamp((D[k] - ROAD_HALF - 1) / (RAD - ROAD_HALF - 1), 0, 1));
  // separable box blur of the dunes (≈4 m) used to soften crests and slip faces on the racing line
""")

# ---- a scenery stroke is no terrain
rep("""function applyOp(op, live) {
""", """function applyOp(op, live) {
  if (SCN_OPS.has(op.t)) return;                                      // (#376: scenery, buildScenery's)
""")

# ---- built with the circuit (the world, or the editor's strokes)
rep("""  for (const D of BRIDGES) buildBridge(circuitGroup, D);
  paintCourse();
""", """  for (const D of BRIDGES) buildBridge(circuitGroup, D);
  paintCourse();
  buildScenery();
""")

rep("""function buildCircuit() {""", r"""/* ------------------------- the scenery (#376): trees, pines, bushes, rocks ------------------------- */
const scnRnd = (a, b, c) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// the course's wild growth: 0 none, 1 sparse, 2 normal (a course that never said), 3 dense
const scnWild = () => { let w = 2; for (const o of COURSE.ops || []) if (o.t === 'wild' && Number.isFinite(o.s)) w = clamp(Math.round(o.s), 0, 3); return w; };
// room to grow at x, z: d metres from the course's middle, not on asphalt
function scnRoom(x, z, d) {
  if (Math.abs(x) > 168 || Math.abs(z) > 168) return false;
  const k = Math.round((z + HALF) / CELL) * V + Math.round((x + HALF) / CELL);
  return (!SCN.D || SCN.D[k] >= d) && M[k] !== 3 && !RM[k];
}
function scnMake(k, x, z, a, b) {
  const s = k === 'tree' ? 0.75 + 0.55 * a : k === 'pine' ? 0.8 + 0.5 * a : k === 'bush' ? 0.7 + 0.7 * a : 0.45 + 1.1 * a * a;
  return { k, x, z, y: heightAt(x, z), s, rot: b * TAU, c: scnRnd(x * 10, z * 10, 9), r: (SCN_R[k] || 0) * s, h: (SCN_H[k] || 0) * s };
}
function scnItems() {
  let out = [];
  const dens = [0, 0.4, 1, 1.8][scnWild()];
  // grown by itself: a jittered 7 m grid; woods where the noise is high (pines in some), scrub around them, a rock or a
  // lone tree in the open; trees and rocks 13 m from the course's middle, bushes 9 m
  if (dens) for (let j = -166; j < 166; j += 7) for (let i = -166; i < 166; i += 7) {
    const r = c => scnRnd(i, j, c), x = i + r(1) * 7, z = j + r(2) * 7, p = r(3);
    const wood = 0.8 * n2(x / 55 + 17.3, z / 55 - 9.1) + 0.35 * n3(x / 19 - 3.7, z / 19 + 5.2);
    let k = null;
    if (wood > 0.3) k = p < 0.8 * dens ? (n1(x / 90 + 2.2, z / 90 + 7.4) > 0.1 ? 'pine' : 'tree') : p < 0.8 * dens + 0.15 ? 'bush' : null;
    else if (wood > -0.1) k = p < 0.12 * dens ? 'tree' : p < 0.45 * dens ? 'bush' : null;
    else k = p < 0.05 * dens ? 'rock' : p < 0.12 * dens ? 'bush' : p < 0.14 * dens ? 'tree' : null;
    if (k && scnRoom(x, z, k === 'bush' ? 9 : 13)) out.push(scnMake(k, x, z, r(4), r(5)));
  }
  // the editor's: planted (one at a click with the smallest brush; more for a bigger one and more strength), cleared
  const PER = { tree: 1 / 40, pine: 1 / 36, bush: 1 / 12, rock: 1 / 50 };
  for (const o of COURSE.ops || []) {
    if (o.t === 'clear') { out = out.filter(it => Math.hypot(it.x - o.x, it.z - o.z) >= o.r); continue; }
    if (!PER[o.t]) continue;
    const n = o.r <= 2.5 ? 1 : clamp(Math.round(Math.PI * o.r * o.r * PER[o.t] * (Number.isFinite(o.s) ? o.s : 4) / 4), 1, 40), sx = Math.round(o.x * 100), sz = Math.round(o.z * 100);
    for (let q = 0; q < n; q++) {
      const a = scnRnd(sx, sz, q * 7 + 1) * TAU, dd = n === 1 ? 0 : Math.sqrt(scnRnd(sx, sz, q * 7 + 2)) * o.r, x = o.x + Math.cos(a) * dd, z = o.z + Math.sin(a) * dd;
      if (scnRoom(x, z, ROAD_HALF + 1.5)) out.push(scnMake(o.t, x, z, scnRnd(sx, sz, q * 7 + 3), scnRnd(sx, sz, q * 7 + 4)));
    }
  }
  return out;
}
const scnKey = (gx, gz) => (gx + 64) * 1024 + gz + 64;
function buildScenery() {
  SCN.items = COUNTRY ? scnItems() : [];
  SCN.grid.clear();
  for (const it of SCN.items) if (it.r) { const key = scnKey(Math.floor(it.x / 8), Math.floor(it.z / 8)); let L = SCN.grid.get(key); if (!L) SCN.grid.set(key, L = []); L.push(it); }
  scnDraw();
}
// the shapes, low-poly: a broadleaf (trunk and a lumpy crown), a pine (cones), a bush, a rock; at scale 1, standing on 0
function scnGeos() {
  if (SCN.geos) return SCN.geos;
  const lump = (g, amp, seed) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + amp * Math.sin(x * 3.1 + z * 1.7 + seed) * Math.cos(y * 2.3 + x * 0.9 - seed); p.setXYZ(i, x * f, y * f, z * f); } return g; };
  const ico = (r, x, y, z, sy, seed, amp = 0.14) => { const g = lump(new THREE.IcosahedronGeometry(r, 1), amp, seed); g.scale(1, sy, 1); g.translate(x, y, z); return g; };
  const cone = (r, hh, y) => { const g = new THREE.ConeGeometry(r, hh, 7, 1); g.translate(0, y, 0); return g; };
  // (faceted: every face its own normal)
  const merge = parts => {
    const gs = parts.map(g => g.index ? g.toNonIndexed() : g), n = gs.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3);
    let o = 0; for (const g of gs) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.computeVertexNormals(); return out;
  };
  const trunk = new THREE.CylinderGeometry(0.15, 0.26, 2.6, 6, 1); trunk.translate(0, 1.1, 0);
  return SCN.geos = {
    trunk,
    crown: merge([ico(1.55, 0, 3.35, 0, 0.9, 0), ico(1.15, 0.95, 2.85, 0.45, 0.9, 1), ico(1.2, -0.85, 2.95, -0.5, 0.9, 2), ico(1.0, 0.15, 4.25, -0.2, 0.9, 3)]),
    pine: merge([cone(1.6, 2.4, 2.1), cone(1.3, 2.2, 3.3), cone(0.95, 2.0, 4.4), cone(0.55, 1.5, 5.3)]),
    bush: merge([ico(0.7, 0, 0.42, 0, 0.75, 4, 0.18), ico(0.55, 0.55, 0.34, 0.25, 0.75, 5, 0.18), ico(0.58, -0.5, 0.33, -0.3, 0.75, 6, 0.18)]),
    rock: merge([ico(1, 0, 0.12, 0, 0.6, 7, 0.22)]),
  };
}
function scnDraw() {
  if (AI_WK) return;                                                  // (the autopilot's workers: only what is solid)
  if (SCN.group) { scene.remove(SCN.group); for (const m of SCN.group.children) m.dispose(); }
  SCN.group = new THREE.Group(); SCN.group.name = 'scenery'; scene.add(SCN.group);
  if (!SCN.items.length) return;
  const G = scnGeos(), mat = SCN.mat ||= new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const inst = (geo, kinds, tint) => {
    const list = SCN.items.filter(it => kinds.includes(it.k)); if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { q.setFromEuler(e.set(0, it.rot, 0)); m.setMatrixAt(i, m4.compose(v.set(it.x, it.y - 0.08, it.z), q, sc.setScalar(it.s))); tint(col, it.c); m.setColorAt(i, col); });
    m.castShadow = m.receiveShadow = true; SCN.group.add(m);
  };
  // (the colours of a dry countryside: olive crowns, dark pines, scrub from green to straw, grey-brown stone)
  inst(G.trunk, ['tree', 'pine'], (c, t) => c.setHSL(0.07, 0.3, 0.11 + 0.05 * t));
  inst(G.crown, ['tree'], (c, t) => c.setHSL(0.19 + 0.07 * t, 0.42 + 0.1 * t, 0.12 + 0.05 * t));
  inst(G.pine, ['pine'], (c, t) => c.setHSL(0.27 + 0.04 * t, 0.36, 0.08 + 0.04 * t));
  inst(G.bush, ['bush'], (c, t) => c.setHSL(0.14 + 0.09 * t, 0.42 + 0.08 * t, 0.13 + 0.06 * t));
  inst(G.rock, ['rock'], (c, t) => c.setHSL(0.08, 0.06 + 0.06 * t, 0.24 + 0.12 * t));
}
// the car against the solid ones near it (trees' trunks, pines', rocks): as against a gate post, that never gives
const scnV = { rel: new THREE.Vector3(), L: new THREE.Vector3(), qi: new THREE.Quaternion() };
function scnCollide(ax, az, lx_, lz_) {
  if (!SCN.grid.size) return;
  const gx = Math.floor(car.pos.x / 8), gz = Math.floor(car.pos.z / 8);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const L = SCN.grid.get(scnKey(gx + a, gz + b)); if (!L) continue;
    for (const it of L) {
      const dx = it.x - car.pos.x, dz = it.z - car.pos.z, R = it.r;
      if (dx * dx + dz * dz > (R + 3.2) ** 2 || car.pos.y - it.y > it.h + 0.4) continue;
      const lx = dx * lx_ + dz * lz_, lz = dx * ax + dz * az;
      const cx = clamp(lx, -CAR_HW, CAR_HW), cz = clamp(lz, CAR_ZR, CAR_ZF);
      let ox = lx - cx, oz = lz - cz, d = Math.hypot(ox, oz), pen, nlx, nlz;
      if (d > 1e-6) { if (d >= R) continue; pen = R - d; nlx = ox / d; nlz = oz / d; }
      else {
        const px = CAR_HW - Math.abs(lx), pf = CAR_ZF - lz, pr = lz - CAR_ZR, m = Math.min(px, pf, pr);
        if (m === px) { nlx = Math.sign(lx) || 1; nlz = 0; } else if (m === pf) { nlx = 0; nlz = 1; } else { nlx = 0; nlz = -1; }
        pen = m + R;
      }
      const nx = nlx * lx_ + nlz * ax, nz = nlx * lz_ + nlz * az;
      const rel = scnV.rel.set(cx * lx_ + cz * ax, 0.15, cx * lz_ + cz * az);
      const vpx = car.vel.x + car.w.y * rel.z - car.w.z * rel.y, vpz = car.vel.z + car.w.x * rel.y - car.w.y * rel.x;
      const vn = vpx * nx + vpz * nz;
      car.pos.x -= nx * pen; car.pos.z -= nz * pen;
      if (vn <= 0) continue;
      const rxn = rel.z * nx - rel.x * nz, mEff = 1 / (1 / car.mass + rxn * rxn / car.I.y), J = mEff * vn * 1.15;
      car.vel.x -= nx * J / car.mass; car.vel.z -= nz * J / car.mass;
      const Lm = scnV.L.set(rel.y * -nz * J, rel.z * -nx * J - rel.x * -nz * J, -rel.y * -nx * J);
      scnV.qi.copy(car.q).invert(); Lm.applyQuaternion(scnV.qi);
      Lm.x /= car.I.x; Lm.y /= car.I.y; Lm.z /= car.I.z; Lm.applyQuaternion(car.q); car.w.add(Lm);
      if (vn > 0.8) audio?.node.port.postMessage({ crash: Math.min(1, vn * 0.09) });
      if (vn > 1.5) damageCar(cx, cz, nlx, nlz, vn, it);
    }
  }
}
function buildCircuit() {""")

rep("""  const lx_ = az, lz_ = -ax;                                    // body +x (left side) on the ground
  for (const g of TRACK.gates) {""", """  const lx_ = az, lz_ = -ax;                                    // body +x (left side) on the ground
  scnCollide(ax, az, lx_, lz_);                                       // (#376: trees, rocks)
  for (const g of TRACK.gates) {""")

rep("""    const idx = TRACK.gates.indexOf(g);
    flash(`Hit the ${gateName(idx)} gate""", """    const idx = TRACK.gates.indexOf(g);
    if (g?.k) flash(`Hit ${SCN_NAME[g.k] || 'something'} · ${zone} damage ${Math.round(car.dmg[zone] * 100)}%`, '#ff9a6a', 2.2); else   // (#376)
    flash(`Hit the ${gateName(idx)} gate""")

# ---- for tests and the console
rep("""  Object.assign(window.__sim, { sound: { muted: () => muted, set: setMuted } });""", """  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)
  Object.assign(window.__sim, { sound: { muted: () => muted, set: setMuted } });""")

# ---- the editor: SCENERY
rep("""erase: 'Paint back to the base ground (Earth / Road from G).',
};""", """erase: 'Paint back to the base ground (Earth / Road from G).',
  tree: 'Click to plant a tree, or hold and drag to plant along. The smallest brush plants one; a bigger brush and more strength, a copse. Trees, pines and rocks are solid; nothing grows on the course.',
  pine: 'Click to plant a pine, or hold and drag to plant along. The smallest brush plants one; a bigger brush and more strength, a wood.',
  bush: 'Click to plant a bush, or hold and drag. Bushes are driven through.', rock: 'Click to put a rock, or hold and drag to scatter some. Rocks are solid.',
  clear: 'Hold to clear the trees, bushes and rocks under the brush (the ones that grew by themselves too).',
};
const SCN_TOOLS = new Set(['tree', 'pine', 'bush', 'rock', 'clear']);""")

rep("""function terrainOp(p) {
""", """function terrainOp(p) {
  if (SCN_TOOLS.has(ed.tool)) {                                       // (#376) scenery: a stroke every brush's width, built at once
    if (ed.scnLast && Math.hypot(p.x - ed.scnLast.x, p.z - ed.scnLast.z) < Math.max(1.5, ed.size * (ed.tool === 'clear' ? 0.4 : 0.9))) return;
    ed.scnLast = { x: p.x, z: p.z };
    const op = { t: ed.tool, x: +p.x.toFixed(2), z: +p.z.toFixed(2), r: ed.size };
    if (ed.tool !== 'clear') op.s = ed.str;
    COURSE.ops.push(op); buildScenery();
    return;
  }
""")
rep("""    ed.painting = true; ed.flatH = heightAt(p.x, p.z); ed.lastOp = 0; ed.hit = p;""",
    """    ed.painting = true; ed.flatH = heightAt(p.x, p.z); ed.lastOp = 0; ed.hit = p; ed.scnLast = null;""")
rep("""document.getElementById('bstr').addEventListener('input', e => ed.str = +e.target.value);
""", """document.getElementById('bstr').addEventListener('input', e => ed.str = +e.target.value);
// (#376) the wild growth: one stroke (wild), the last of the course's
const wildEl = document.getElementById('eWild');
wildEl.addEventListener('change', () => {
  const v = clamp(Math.round(+wildEl.value), 0, 3);
  COURSE.ops.push({ t: 'wild', x: 0, z: 0, r: 1, s: v });           // (one more stroke: the map page sees a change by their count)
  buildScenery(); wildEl.blur();
});
""")
rep("""    setTool(ed.tool); updatePreview(); genShow(); genLoad().catch(() => { });""",
    """    setTool(ed.tool); updatePreview(); genShow(); genLoad().catch(() => { }); wildEl.value = scnWild();""")
rep("""document.getElementById('eClear').addEventListener('click', () => { COURSE.ops = []; ed.wpDirty = true; flash('Terrain edits cleared', '#fff', 2); });""",
    """document.getElementById('eClear').addEventListener('click', () => { COURSE.ops = []; ed.wpDirty = true; wildEl.value = 2; flash('Terrain edits and scenery cleared', '#fff', 2); });""")

# ---- the editor's page
rep("""<button data-tool="erase">Erase paint</button></div>
""", """<button data-tool="erase">Erase paint</button></div>
  <div class="sec">SCENERY</div>
  <label title="The trees, bushes and rocks that grow by themselves over the countryside, away from the course">Wild growth <select id="eWild"><option value="0">none</option><option value="1">sparse</option><option value="2">normal</option><option value="3">dense</option></select></label>
  <div class="tools"><button data-tool="tree">Trees</button><button data-tool="pine">Pines</button><button data-tool="bush">Bushes</button><button data-tool="rock">Rocks</button><button data-tool="clear" title="Take away the trees, bushes and rocks under the brush">Clear</button></div>
""", 'h')
rep("""<button id="eClear">Clear terrain edits</button>""", """<button id="eClear" title="Take away every terrain stroke, the paint and the scenery planted or cleared by hand (the wild growth back to normal)">Clear terrain edits</button>""", 'h')

open(ep, 'w', encoding='utf-8').write(s)
open(hp, 'w', encoding='utf-8').write(h)
print('scenery patched')
