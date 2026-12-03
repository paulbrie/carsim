// A real place as a region (#395): Cluj-Napoca's files (scripts/regions/import-osm.mjs, from OpenStreetMap and the
// Copernicus elevation map) read as the sim reads them: the city where it is and the places round it the right way
// round (north is -z), its roads meeting at one height, the ways on from a junction, one-way roads, the limits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createPlace } from '../public/sim/region-data.js';

const dir = new URL('../public/regions/cluj/', import.meta.url);
const D = JSON.parse(gunzipSync(readFileSync(new URL('roads.json.gz', dir))));
const R = createPlace(D, new Int16Array(gunzipSync(readFileSync(new URL(D.terrain.file, dir))).buffer.slice(0)));
const place = name => R.towns.find(t => t.name === name);

test('Cluj-Napoca: the city in the middle, the places round it where they are', () => {
  assert.equal(D.kind, 'carsim-region'); assert.equal(R.km, 100); assert.ok(R.real);
  assert.match(D.attribution, /OpenStreetMap/); assert.match(D.attribution, /Copernicus/);
  const cj = place('Cluj-Napoca');
  assert.equal(cj.kind, 'city'); assert.ok(Math.hypot(cj.x, cj.z) < 1500, 'the city at the middle');
  // west, east, south: Florești, Apahida, Feleacu (north is -z, east is +x)
  assert.ok(place('Florești').x < -5000 && Math.abs(place('Florești').z) < 4000);
  assert.ok(place('Apahida').x > 8000);
  assert.ok(place('Feleacu').z > 5000);
  // the ground: Feleacu's hill well above the Someș at the city's middle
  assert.ok(R.terrain(place('Feleacu').x, place('Feleacu').z) > R.terrain(0, 0) + 200);
  assert.ok(R.edges.size > 30000 && R.mains.length > 10000);
  assert.match(R.start.e.label, /DN1/);
});

test('its roads: they meet at one height, the ways on from a junction, not the wrong way down a one-way road', () => {
  const near = R.edgesIn(-3000, -3000, 3000, 3000);
  let n = 0;
  for (const e of near.slice(0, 1500)) for (const q of e.nodes) {
    const L = R.junctions.get(q.j);
    const hs = L.map(b => { const F = R.fine(R.edge(b.e)); return F.H[Math.round(b.s / F.ds)]; });
    assert.ok(Math.max(...hs) - Math.min(...hs) < 0.05, `${q.j}: ${hs.map(h => h.toFixed(2))}`);
    n++;
  }
  assert.ok(n > 1000);
  const ow = near.find(e => e.oneway && e.ends[0] && R.junctions.get('N' + e.ends[0].node).length >= 3);
  assert.ok(ow, 'a one-way road from a junction');
  // arriving at the junction where it starts: it is a way on; driving it backwards is not
  const into = R.junctions.get('N' + ow.ends[0].node).find(b => b.e !== ow.id && b.k === 1);
  if (into) {
    const e = R.edge(into.e), F = R.fine(e), br = R.branches(e, F.n - 2, 1);
    assert.ok(br.out.some(o => o.e === ow && o.dir === 1));
    assert.ok(!br.out.some(o => o.e === ow && o.dir === -1));
  }
  assert.ok(!R.branches(ow, 1, -1) || R.branches(ow, 1, -1).out.every(o => !(o.e.oneway && o.dir < 0)));
});

test('the limits: each road\'s own or lower, 50 in the city, lower in a tight bend', () => {
  const near = R.edgesIn(-2000, -2000, 2000, 2000);
  for (const e of near) for (const dir of [1, -1]) { const L = R.lim(e, dir); assert.ok(L.every(v => v > 0 && v <= e.lim), e.id); }
  assert.ok(near.filter(e => e.cls === 'main').every(e => e.lim <= 60), 'the city centre at 50 (60 where posted)');
  const bend = near.find(e => { const L = R.lim(e, 1); return Math.min(...L) < e.lim; });
  assert.ok(bend, 'a bend posted lower');
  const q = R.nearest(R.start.e.ctrl[0][0] + 2, R.start.e.ctrl[0][1], 20);
  assert.ok(q && q.d < 3);
});

test('routes on it (#390\'s planner): from the city\'s middle to Florești by the roads, not the wrong way down a one-way road', () => {
  const A = { e: R.start.e.id, s: 40 }, f = place('Florești'), q = R.nearest(f.x, f.z, 400), B = { e: q.e.id, s: Math.round(q.i * R.fine(q.e).ds) };
  const rt = R.route(A, B);
  assert.ok(rt && rt.legs.length > 3, 'a route');
  const crow = Math.hypot(f.x - R.pointAt(A).x, f.z - R.pointAt(A).z);
  assert.ok(rt.L > crow && rt.L < crow * 2, `${Math.round(rt.L)} m for ${Math.round(crow)} as the crow flies`);
  for (const l of rt.legs) if (R.edge(l.e.id ?? l.e).oneway) assert.equal(l.dir, 1);
  assert.equal(R.parsePoint(R.pointKey(B)).e, B.e);
  assert.ok(R.routeTurns(rt).length >= 2);
  let k = 7; const dice = () => (k = (k * 16807) % 2147483647) / 2147483647;
  assert.ok(R.randomRoute(dice));
});
