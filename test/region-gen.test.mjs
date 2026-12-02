// The region generator (#388): a road network from a seed, the same every time and in any order it is asked for; its
// roads meet where they say they do and at the same height there; they keep their bends, their tiles and their limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegion, tightest, TILE, ROADS } from '../public/sim/region-gen.js';

// hills of the sim's scale (the sim gives its countryside's, endTerrain)
const terrain = (x, z) => 4 + 6 * Math.sin(x / 170 + 1) * Math.cos(z / 150) + 2.6 * Math.sin(x / 74 - z / 90) + 0.6 * Math.cos(x / 26 + z / 31);
const R = createRegion({ seed: 'test1', terrain });
const box = [-8000, -8000, 8000, 8000];
const roads = R.edgesIn(...box);
const at = (e, s) => { const F = R.fine(e), i = Math.min(F.n - 1, Math.max(0, s / F.ds)), a = Math.floor(i), b = Math.min(F.n - 1, a + 1), w = i - a; return { x: F.X[a] + (F.X[b] - F.X[a]) * w, z: F.Z[a] + (F.Z[b] - F.Z[a]) * w, h: F.H[a] + (F.H[b] - F.H[a]) * w }; };

test('a region: towns inside it, every one reachable by main roads, names of their own', () => {
  assert.ok(R.towns.length > 200 && R.towns.length < 400, `${R.towns.length} towns`);
  assert.ok(R.towns.every(t => Math.abs(t.x) < R.half && Math.abs(t.z) < R.half));
  assert.equal(new Set(R.towns.map(t => t.name)).size, R.towns.length);
  const seen = new Set([0]), todo = [0];
  while (todo.length) { const t = R.towns[todo.pop()]; for (const id of t.roads) for (const end of R.edge(id).ends) if (!seen.has(end.town)) { seen.add(end.town); todo.push(end.town); } }
  assert.equal(seen.size, R.towns.length, 'every town reachable');
  const small = createRegion({ seed: 'test1', km: 20, terrain });
  assert.ok(small.towns.length >= 6 && small.towns.every(t => Math.abs(t.x) < 10000 && Math.abs(t.z) < 10000));
  assert.ok(R.start && R.start.town.roads.length >= 2);
});

test('the same seed gives the same region, its local roads the same in whatever order the tiles are asked for', () => {
  const A = createRegion({ seed: 'test1', terrain }), B = createRegion({ seed: 'test1', terrain });
  assert.deepEqual(A.towns.map(t => [t.x, t.z, t.name]), R.towns.map(t => [t.x, t.z, t.name]));
  assert.deepEqual(A.mains.map(e => e.ctrl), R.mains.map(e => e.ctrl));
  const tiles = [[2000, 2000], [-6000, 3000], [4000, -7000], [0, 0]];
  const locals = (S, order) => { for (const [x, z] of order) S.edgesIn(x, z, x + 1, z + 1); return tiles.map(([x, z]) => S.edgesIn(x, z, x + 1, z + 1).filter(e => e.cls === 'local').map(e => [e.id, e.ctrl, [...S.fine(e).H].map(v => +v.toFixed(4))])); };
  assert.deepEqual(locals(A, tiles), locals(B, [...tiles].reverse()));
  assert.notDeepEqual(createRegion({ seed: 'test2', terrain }).towns.map(t => [t.x, t.z]), R.towns.map(t => [t.x, t.z]));
  assert.ok(roads.some(e => e.cls === 'local') && roads.some(e => e.cls === 'main'));
});

test('roads meet where their junctions are, at one height there', () => {
  let n = 0; const mine = new Set(roads.map(e => e.id));
  for (const [id, L] of R.junctions) {
    if (L.length < 2 || !L.some(b => mine.has(b.e))) continue;
    const P = L.map(b => at(R.edge(b.e), b.s));
    if (!P.some(p => p.x > box[0] && p.x < box[2] && p.z > box[1] && p.z < box[3])) continue;
    for (const p of P) {
      assert.ok(Math.hypot(p.x - P[0].x, p.z - P[0].z) < 2, `${id}: the roads ${Math.hypot(p.x - P[0].x, p.z - P[0].z).toFixed(2)} m apart`);
      assert.ok(Math.abs(p.h - P[0].h) < 0.08, `${id}: heights ${P.map(q => q.h.toFixed(3)).join(', ')}`);
    }
    n++;
  }
  assert.ok(n > 20, `${n} junctions looked at`);
  // a town's roads all start at its height
  for (const t of R.towns.slice(0, 30)) for (const id of t.roads) { const e = R.edge(id), s = e.ends[0].town === t.id ? 0 : R.fine(e).L; assert.ok(Math.abs(at(e, s).h - t.h) < 1e-3); }
});

test('roads keep their bends, their tiles, their grades; local roads stay off the main roads but where they meet them', () => {
  for (const e of roads) {
    const F = R.fine(e);
    assert.ok(tightest(F) >= (e.cls === 'main' ? 85 : 28), `${e.id}: tightest ${tightest(F).toFixed(1)} m`);
    let g = 0; for (let i = 10; i < F.n; i += 10) g = Math.max(g, Math.abs(F.H[i] - F.H[i - 10]) / (10 * F.ds));
    assert.ok(g < 0.12, `${e.id}: a grade of ${(g * 100).toFixed(1)} %`);
    if (e.cls !== 'local') continue;
    const [ti, tj] = e.tile;
    for (let i = 0; i < F.n; i += 5) assert.ok(F.X[i] > ti * TILE && F.X[i] < (ti + 1) * TILE && F.Z[i] > tj * TILE && F.Z[i] < (tj + 1) * TILE, `${e.id} leaves its tile`);
    const A = e.ends[0], m = R.edge(A.edge), p = at(m, A.s);
    assert.ok(Math.hypot(F.X[0] - p.x, F.Z[0] - p.z) < 1e-3, `${e.id} starts on ${m.id}`);
    // 60 m in, it is clear of every main road (it leaves at a fair angle)
    const q = R.nearest(F.X[Math.round(60 / F.ds)], F.Z[Math.round(60 / F.ds)], 30);
    assert.ok(!q || q.e === e || q.e.cls === 'local', `${e.id} runs along ${q?.e.id}`);
  }
});

test('limits each way: 50 in a town, the road\'s own outside, lower in a tight bend, posted before it', () => {
  const lims = new Set([30, 50, 70, 90, 110]);
  for (const e of roads) for (const dir of [1, -1]) {
    const L = R.lim(e, dir), F = R.fine(e);
    assert.ok(L.every(v => lims.has(v) && v <= ROADS[e.cls].lim));
    if (e.cls === 'main') { assert.equal(L[1], 50); assert.equal(L[F.n - 2], 50); }
  }
  // a bend's limit is posted before it in the way it is driven: the zone comes earlier one way than the other
  const bendy = roads.filter(f => f.cls === 'local' && R.lim(f, 1).some(v => v < ROADS.local.lim));
  assert.ok(bendy.length > 0);
  for (const e of bendy) {
    const Lf = R.lim(e, 1), Lb = R.lim(e, -1), v = Math.min(...Lf);
    assert.equal(Math.min(...Lb), v);
    assert.ok(Lf.indexOf(v) <= Lb.indexOf(v) && Lf.lastIndexOf(v) <= Lb.lastIndexOf(v), e.id);
  }
});

test('where the car is, and the ways on from a junction', () => {
  const st = R.start, F = R.fine(st.e), i = Math.round(st.i);
  const q = R.nearest(F.X[i] + 2, F.Z[i], 20);
  assert.equal(q.e, st.e); assert.ok(Math.abs(q.i - i) < 3 && q.d < 2.5);
  assert.equal(R.nearest(F.X[i] + 2, F.Z[i], 20).e, st.e);
  // driving out of the town: the next junction ahead, and the roads out of it (not back the way it came)
  const b = R.branches(st.e, st.i, st.dir);
  assert.ok(b && b.out.length >= 1 && b.out.every(o => !(o.e === st.e && o.dir === -st.dir)));
  // into the town: its other roads
  const t = st.town, back = R.branches(st.e, st.i, -st.dir);
  assert.equal(back.node, 'T' + t.id);
  assert.equal(back.out.length, t.roads.length - 1);
});
