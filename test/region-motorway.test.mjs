// A region's motorway (#391): a dual carriageway across it, the main roads over or under it on bridges, diamond
// interchanges with one-way ramps; the same in whatever order its tiles are asked for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegion, tightest, ROADS, MOTORWAY } from '../public/sim/region-gen.js';

const terrain = (x, z) => 4 + 6 * Math.sin(x / 170 + 1) * Math.cos(z / 150) + 2.6 * Math.sin(x / 74 - z / 90) + 0.6 * Math.cos(x / 26 + z / 31);
const R = createRegion({ seed: 'test1', terrain });
const W = R.motorways[0];
const at = (e, s) => { const F = R.fine(e), i = Math.min(F.n - 1, Math.max(0, s / F.ds)), a = Math.floor(i), b = Math.min(F.n - 1, a + 1), w = i - a; return { x: F.X[a] + (F.X[b] - F.X[a]) * w, z: F.Z[a] + (F.Z[b] - F.Z[a]) * w, h: F.H[a] + (F.H[b] - F.H[a]) * w }; };
const grade = (F, step = 10) => { let g = 0; for (let i = step; i < F.n; i += step) g = Math.max(g, Math.abs(F.H[i] - F.H[i - step]) / (step * F.ds)); return g; };

test('one motorway across the region: wide bends, gentle grades, two carriageways side by side, no town on its way', () => {
  assert.ok(W && W.a && W.b, 'a motorway');
  assert.equal(createRegion({ seed: 'test1', km: 20, terrain }).motorways.length, 0, 'none in a small region');
  assert.ok(W.g.L > 60000, `${(W.g.L / 1000).toFixed(1)} km`);
  assert.ok(tightest(R.fine(W.a)) > MOTORWAY.R * 0.9 && tightest(R.fine(W.b)) > MOTORWAY.R * 0.9);
  const G = R.fine(W), A = R.fine(W.a), B = R.fine(W.b);
  assert.ok(grade(G, 20) < 0.05, `a grade of ${(grade(G, 20) * 100).toFixed(1)} %`);
  for (let i = Math.round(1000 / G.ds); i < G.n - 1000 / G.ds; i += 997) {
    const j = B.n - 1 - i;
    assert.ok(Math.abs(Math.hypot(A.X[i] - B.X[j], A.Z[i] - B.Z[j]) - 2 * MOTORWAY.SEP) < 0.05, 'the carriageways 14 m apart');
    assert.equal(A.H[i], B.H[j]);
  }
  for (const t of R.towns) {
    if (W.ends.some(x => x.town === t.id)) continue;
    let d = Infinity; for (let i = 0; i < W.c.n; i++) d = Math.min(d, Math.hypot(W.c.X[i] - t.x, W.c.Z[i] - t.z));
    assert.ok(d > t.radius + 200, `${t.name} on the motorway`);
  }
  // its ends: its towns, at their height; its carriageways one-way
  for (const [k, e] of [[0, W.a], [1, W.b]]) { assert.equal(e.oneway, true); assert.equal(e.ends[0].town, W.ends[k].town); }
  const t = R.towns[W.ends[0].town]; assert.ok(Math.hypot(A.X[0] - t.x, A.Z[0] - t.z) < 0.01 && Math.abs(A.H[0] - t.h) < 1e-3);
});

test('main roads cross it on bridges, 7 m apart, the deck at the road\'s own heights', () => {
  assert.ok(R.bridges.length >= 8, `${R.bridges.length} bridges`);
  assert.ok(R.bridges.some(b => b.mainOver) && R.bridges.some(b => !b.mainOver), 'over and under');
  for (const b of R.bridges) {
    const D = R.deck(b), e = R.edge(b.main);
    assert.ok(D.top - D.low > 6.3, `${b.id}: ${(D.top - D.low).toFixed(2)} m between them`);
    assert.ok(b.angle >= MOTORWAY.ANGLE - 1e-9);
    // the deck's ends on the road that is on it
    const up = b.mainOver ? e : W, s = b.mainOver ? b.fs : b.fms, hL = D.halfL;
    for (const sg of [-1, 1]) {
      const p = at(up, s + sg * hL), q = { x: D.cx + sg * D.tx * hL, z: D.cz + sg * D.tz * hL, h: D.top + sg * D.gr * hL };
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.6, `${b.id}: the deck's end ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)} m off the road`);
      assert.ok(Math.abs(p.h - q.h) < 0.05, `${b.id}: the deck's end ${(p.h - q.h).toFixed(3)} m off the road's height`);
    }
    // the road under it, at the deck's low point
    const lo = b.mainOver ? at(W, b.fms) : at(e, b.fs); assert.ok(Math.abs(lo.h - D.low) < 1e-3);
    // where its roads are on the deck, the ground is not shaped for them
    for (const id of D.over) assert.ok(R.skips(R.edge(id)).length > 0);
  }
  // a main road across it has a bridge there, and no junction with it
  for (const e of R.mains) for (const b of e.bridges || []) assert.ok(!e.nodes.some(q => Math.abs(q.s - b.s) < 30), `${e.id} meets the motorway`);
});

test('interchanges: four one-way ramps each, from the carriageway to the main road and back, meeting where they say', () => {
  assert.ok(R.interchanges.length >= 4, `${R.interchanges.length} interchanges`);
  const ms = R.interchanges.map(ic => ic.s).sort((a, b) => a - b);
  for (let k = 1; k < ms.length; k++) assert.ok(ms[k] - ms[k - 1] >= MOTORWAY.GAP - 1);
  let n = 0;
  for (const ic of R.interchanges) {
    assert.equal(ic.ramps.length, 4);
    for (const id of ic.ramps) {
      const r = R.edge(id), F = R.fine(r);
      assert.equal(r.oneway, true); assert.equal(r.cls, 'ramp');
      assert.ok(tightest(F) >= 45, `${id}: tightest ${tightest(F).toFixed(0)} m`);
      assert.ok(grade(F) < 0.08, `${id}: a grade of ${(grade(F) * 100).toFixed(1)} %`);
      // an exit leaves the carriageway, an entry joins it; the other end on the main road
      const [from, to] = r.ends, cw = R.edge(r.exit ? from.edge : to.edge), main = R.edge(r.exit ? to.edge : from.edge);
      assert.equal(cw.cls, 'motorway'); assert.equal(main.id, ic.main);
      for (const [k, end] of [[0, from], [1, to]]) {
        const p = at(r, k ? F.L : 0), q = at(R.edge(end.edge), end.s);
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1, `${id} ${k}: ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(2)} m from its junction`);
        assert.ok(Math.abs(p.h - q.h) < 0.05, `${id} ${k}: ${(p.h - q.h).toFixed(3)} m apart in height`);
        n++;
      }
      const L = R.lim(r, 1); assert.ok(L.every(v => v <= 70)); if (r.exit) assert.equal(L[F.n - 2], 50);
    }
  }
  assert.ok(n >= 32);
  // driving: off the carriageway at the exit, on the carriageway on; never a one-way road backwards
  const ic = R.interchanges[0], ex = R.edge(ic.ramps[0]), cw = R.edge(ex.ends[0].edge), F = R.fine(cw);
  const br = R.branches(cw, ex.ends[0].s / F.ds - 50, 1);
  assert.deepEqual(br.out.map(o => [o.e.id, o.dir]).sort(), [[cw.id, 1], [ex.id, 1]].sort());
  const top = R.branches(ex, 10, 1);
  assert.ok(top.out.some(o => o.e.id === ic.main && o.dir === 1) && top.out.some(o => o.e.id === ic.main && o.dir === -1));
  for (const o of top.out) assert.ok(!(o.e.oneway && o.dir < 0));
  assert.equal(R.branches(cw, ex.ends[0].s / F.ds + 50, -1)?.out.some(o => o.e.oneway && o.dir < 0) ?? false, false);
});

test('limits: 130 on the motorway, 90 then 50 into its towns', () => {
  for (const e of [W.a, W.b]) {
    const L = R.lim(e, 1), n = L.length;
    assert.equal(L[Math.round(n / 2)], 130); assert.equal(L[1], 50); assert.equal(L[n - 2], 50);
    assert.ok(L.includes(90));
    assert.ok(L.every(v => v <= ROADS.motorway.lim));
  }
});

test('local roads keep off the motorway and its ramps, and come out the same in any order', () => {
  const ic = R.interchanges[0], box = [ic.x - 3000, ic.z - 3000, ic.x + 3000, ic.z + 3000];
  const A = createRegion({ seed: 'test1', terrain }), B = createRegion({ seed: 'test1', terrain });
  const pts = [[ic.x - 2500, ic.z - 2500], [ic.x + 2500, ic.z + 2500], [ic.x + 2500, ic.z - 2500], [ic.x, ic.z]];
  const locals = (S, order) => { for (const [x, z] of order) S.edgesIn(x, z, x + 1, z + 1); return S.edgesIn(...box).filter(e => e.cls === 'local').map(e => [e.id, e.ctrl, [...S.fine(e).H].map(v => +v.toFixed(4))]).sort(); };
  assert.deepEqual(locals(A, pts), locals(B, [...pts].reverse()));
  const roads = R.edgesIn(...box), fast = roads.filter(e => e.cls === 'motorway' || e.cls === 'ramp');
  assert.ok(fast.length >= 6);
  for (const e of roads.filter(e => e.cls === 'local')) {
    const F = R.fine(e);
    for (let i = 0; i < F.n; i += 5) {
      const q = R.nearest(F.X[i], F.Z[i], 25);
      assert.ok(!q || (q.e.cls !== 'motorway' && q.e.cls !== 'ramp'), `${e.id} by ${q?.e.id}`);
    }
  }
});

test('the nearest road on a bridge: the one at the car\'s height', () => {
  const b = R.bridges.find(b => b.mainOver), D = R.deck(b);
  const q = R.nearest(D.cx + D.tx * 3, D.cz + D.tz * 3, 30, D.top + 0.5);
  assert.equal(q.e.id, b.main);
  const u = R.nearest(D.cx + D.tx * 3, D.cz + D.tz * 3, 30, D.low + 0.5);
  assert.equal(u.e.cls, 'motorway');
});
