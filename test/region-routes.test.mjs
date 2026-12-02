// Routes in a region (#390) in the simulator module: a sim made on a region with a route drives it from A, a network at
// the wheel gets to B the same way every time, the route's road is what its feelers see at a junction (not the road it
// doesn't take), and reset puts the car back at A.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { simModule } from '../lib/sim-module/serve.mjs';

const root = new URL('..', import.meta.url).pathname;
// the docs' own network (agents.md): steers to the line 15 m ahead, by the pace notes
const NET = { inputs: ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace'], h: 0, w: [0, -0.8, -2.2, 0, 0, 0, 0, -40, 0, 0, 0, 0, 0, 4, 0, 28] };
let dir, M, sim, piece;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carsim-routes-'));
  const file = path.join(dir, 'carsim.mjs');
  fs.writeFileSync(file, simModule(root).source);
  M = await import(pathToFileURL(file).href);
  sim = await M.createSim({ region: 'routes1' });
  // a piece of road through a turn: 300 m before the start road's next junction, 300 m along a road off it
  const R = sim.raw.region.REG.R, st = R.start, F = R.fine(st.e), br = R.branches(st.e, st.i + 400 * st.dir, st.dir), k = Math.round(br.i);
  const hin = Math.atan2(F.X[k] - F.X[k - 10 * st.dir], F.Z[k] - F.Z[k - 10 * st.dir]);
  let o = null, ba = 0;
  for (const q of br.out) { const G = R.fine(q.e), a = Math.round(q.i), b = a + 10 * q.dir; if (b < 0 || b >= G.n) continue; let t = Math.atan2(G.X[b] - G.X[a], G.Z[b] - G.Z[a]) - hin; t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); if (t > ba && t < 2.4) { ba = t; o = q; } }
  assert.ok(o && ba > 0.6, 'a junction to turn at');
  piece = { from: `${st.e.id}@${Math.round((br.i - 300 * st.dir) * F.ds)}`, to: `${o.e.id}@${Math.round((o.i + 300 * o.dir) * R.fine(o.e).ds)}` };
});
after(() => { sim?.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });

test('createSim({ region, route }): its checks, a plan, the route driven from A', async () => {
  await assert.rejects(M.createSim({ region: 'x', course: { wp: [[0, 0], [50, 0], [0, 50]] } }), /a region is roads of its own/);
  await assert.rejects(M.createSim({ route: { from: 'T1', to: 'T2' } }), /route is a region's/);
  await assert.rejects(M.createSim({ region: 'x', route: { from: 1 } }), /route is \{ from, to \}/);
  const p = sim.route.plan(piece.from, piece.to);
  assert.ok(p.legs.length === 2 && p.length > 560 && p.length < 640, JSON.stringify(p));
  assert.deepEqual(p.turns.map(t => t.turn).slice(-1), ['arrive']); assert.match(p.turns[0].turn, /left|right/);
  assert.equal(sim.route.drive(piece.from, piece.to), true);
  const s = sim.state(), rs = s.region.route;
  assert.equal(s.endless, null); assert.equal(rs.from, piece.from); assert.equal(rs.along, 0); assert.equal(rs.next.turn, p.turns[0].turn);
  assert.ok(Math.abs(rs.next.in - p.turns[0].at) < 2);
  // reset: back at A, the clock not started
  sim.step({ throttle: 1 }, 120); sim.reset();
  assert.equal(sim.state().region.route.along, 0); assert.equal(sim.state().region.route.started, false);
});

test('at the junction the feelers see the route\'s road: ahead ends where it turns off, not along the road it leaves', () => {
  sim.route.drive(piece.from, piece.to); sim.reset();
  // up to 30 m before the turn, slowly, on the line
  for (let n = 0; n < 6000; n++) {
    const o = sim.observe(['speed', 'line15']).values, r = sim.state().region.route;
    if (r.next.in < 30) break;
    sim.step({ steer: Math.max(-1, Math.min(1, -2.2 * o[1])), throttle: o[0] * 50 < 12 ? 0.6 : 0, brake: o[0] * 50 > 15 ? 0.5 : 0 }, 4);
  }
  const route = sim.observe(['rays']).values, ahead = route[2] * 40;
  assert.ok(ahead < 38, `ahead ${ahead.toFixed(1)} m: the route turns off 30 m on`);
  sim.route.leave();                                                   // (no route: the straightest way on)
  const free = sim.observe(['rays']).values[2] * 40;
  assert.ok(free > 39, `ahead ${free.toFixed(1)} m on the straightest way, ${ahead.toFixed(1)} m on the route`);
});

test('routeRun: a network drives from A to B through the turn, the same every time', () => {
  sim.route.drive(piece.from, piece.to);
  const a = sim.routeRun(NET), b = sim.routeRun(NET);
  assert.equal(a.why, 'arrived', JSON.stringify(a)); assert.equal(a.arrived, true); assert.equal(a.left !== null && a.left < 5, true);
  assert.ok(a.time > 15 && a.time < 120 && a.km > 0.55 && a.replans === 0 && a.offRoad < 1, JSON.stringify(a));
  assert.deepEqual({ ...b, network: null }, { ...a, network: null });
  assert.equal(sim.state().region.route.best.time, a.time);
  assert.throws(() => { sim.route.leave(); sim.routeRun(NET); }, /a region with a route/);
});
