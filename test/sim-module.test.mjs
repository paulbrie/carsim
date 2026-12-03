// The simulator as a module to download (ticket #355): carsim.mjs is built from the engine as it is, loads in plain
// Node with nothing around it, and does what docs/simulator.md says. Every part of its API is used here: it reads the
// engine's functions by name (lib/sim-module/api.template.js), so an engine change that breaks it fails here.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { simModule } from '../lib/sim-module/serve.mjs';
import { VEHICLES } from '../lib/race/shared.mjs';

const root = new URL('..', import.meta.url).pathname;
let dir, M, sim;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carsim-module-'));
  const m = simModule(root), file = path.join(dir, 'carsim.mjs');
  assert.match(m.build, /^[0-9a-f]{12}$/);
  assert.equal(simModule(root), m, 'built once for the same files');
  assert.doesNotMatch(m.source, /^\s*import\s.*\sfrom\s/m, 'one file: it imports nothing');
  fs.writeFileSync(file, m.source);
  M = await import(pathToFileURL(file).href);
  sim = await M.createSim({ car: 'rs6', ground: 'road' });
});
after(() => { sim?.dispose(); fs.rmSync(dir, { recursive: true, force: true }); });

// the docs' own driver: towards the racing line, by the pace note
const pilot = s => { const [, line6, line15, , , , pace] = s.observe().values; return { steer: Math.max(-1, Math.min(1, -(2.2 * line15 + 0.8 * line6))), throttle: pace > 0 ? 1 : 0, brake: pace < -0.3 ? 1 : 0 }; };
const sig = s => [s.car.x, s.car.z, s.car.heading, s.car.speed, s.track.driven].map(v => v.toFixed(9)).join(' ');

test('carsim.mjs: a sim starts in Node, on nothing of the page\'s, and says what it is', () => {
  for (const k of ['window', 'document', 'localStorage', '__sim', '__aiWorker', 'requestAnimationFrame']) assert.equal(k in globalThis && k !== 'localStorage' ? typeof globalThis[k] : 'undefined', 'undefined', `${k} was put on the real globals`);
  assert.match(M.VERSION.build, /^[0-9a-f]{12}$/); assert.deepEqual(M.GROUNDS, ['earth', 'road']);
  assert.equal(sim.car, 'rs6'); assert.equal(sim.ground, 'road'); assert.equal(sim.dt, 1 / 60);
  assert.deepEqual(sim.cars.map(c => c.key), VEHICLES.map(v => v.key));   // the race list's, in its order (#377: the cars with a 3D model)
  assert.ok(sim.cars.every(c => c.key && c.name && c.about));
  assert.ok(sim.inputs.find(i => i.id === 'rays').names.length === 5);
  // the pages' names for a network's inputs (lib/tnn.ts) know every input the sim has, with as many values each
  const tnn = fs.readFileSync(new URL('../lib/tnn.ts', import.meta.url), 'utf8').match(/export const INPUT_NAMES: Record<string, string\[\]> = (\{[\s\S]*?\n\});/)[1];
  const NAMES = Function(`return ${tnn}`)();
  for (const i of sim.inputs) assert.equal(NAMES[i.id]?.length, i.names.length, `lib/tnn.ts INPUT_NAMES: ${i.id}`);
  const s = sim.state();
  assert.equal(s.time, 0); assert.equal(s.lap.number, 0); assert.equal(s.lap.started, false);
  assert.ok(Math.abs(s.car.speed) < 0.2, 'standing'); assert.ok(s.wheels.every(w => w.contact && w.ground === 'asphalt'), 'on its wheels, on the road');
  assert.ok(s.track.on && Math.abs(s.track.headingError) < 0.3 && s.car.condition === 1);
  assert.ok(Math.abs(s.track.along - (s.track.length - 8)) < 2, '8 m before the start line');
  const c = sim.course();
  assert.equal(c.ground, 'road'); assert.equal(c.halfWidth, 6); assert.ok(c.length > 700 && c.length < 770 && c.gates.length >= 4 && c.line.length === Math.round(c.length));
  // the state's offset is to the left of the centre line, as the course's own points give it
  const p = c.line.reduce((a, q) => (q.x - s.car.x) ** 2 + (q.z - s.car.z) ** 2 < (a.x - s.car.x) ** 2 + (a.z - s.car.z) ** 2 ? q : a);
  assert.ok(Math.abs((s.car.x - p.x) * Math.cos(p.heading) - (s.car.z - p.z) * Math.sin(p.heading) - s.track.offset) < 0.05);
  assert.ok(Math.abs(sim.heightAt(s.car.x, s.car.z) - s.car.y) < 2); assert.equal(sim.groundAt(s.car.x, s.car.z), 'asphalt');
});

test('carsim.mjs: the controls do what the documentation says; the same drive twice is the same', () => {
  let s = sim.reset();
  const h0 = s.car.heading;
  s = sim.step({ throttle: 0.6, steer: 1 }, 120);                        // + is left: the heading grows, and the car is left of the line
  assert.ok(s.car.speed > 3 && wrap(s.car.heading - h0) > 0.2 && s.track.offset > 0.5 && s.car.steer > 0, JSON.stringify(s.car));
  assert.equal(s.controls.steer, 1); assert.equal(s.controls.throttle, 0.6);
  // progress is counted through a long step too (many steps with no look in between)
  sim.reset(); const far = sim.step({ throttle: 1, steer: 0 }, 240);
  assert.ok(far.track.driven > 25 && Math.abs(far.track.driven - (far.track.along + 8 > far.track.length ? far.track.along + 8 - far.track.length : far.track.along + 8)) < 3, `driven ${far.track.driven} m, ${far.track.along} m along`);
  sim.reset(); sim.step({ throttle: 0.6, steer: 1 }, 120);
  const o = sim.observe();
  assert.deepEqual(o.names, ['speed', 'line 6 m', 'line 15 m', 'line 30 m', 'offset', 'yaw rate', 'pace note']);
  assert.ok(Math.abs(o.values[0] - s.car.speed / 20) < 1e-3 && o.values[4] > 0, 'speed ÷ 20; offset + left');
  assert.ok(o.values[2] > 0, 'the line is to the right of a car that turned left: its bearing is +');
  assert.equal(sim.observe(['speed', 'rays', 'edges']).values.length, 8);
  assert.throws(() => sim.observe(['nope']), /no input/);
  // the brake held at a standstill reverses
  sim.reset(); s = sim.step({ brake: 1 }, 180);
  assert.ok(s.car.speed < -0.5 && s.car.gear === -1, `reversing: ${s.car.speed} in ${s.car.gear}`);
  // the same controls after a reset: the same drive, to the last digit
  const drive = n => { let r; for (let i = 0; i < n; i++) r = sim.step(pilot(sim)); return r; };
  sim.reset(); const a = sig(drive(600)); sim.reset(); const b = sig(drive(600));
  assert.equal(a, b);
  assert.ok(Math.abs(sim.time - 10) < 1e-6);
});
const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

test('carsim.mjs: the road ahead as inputs (#379): its sides, its tilt and the climb to it, at the distances of the line', async () => {
  const ids = sim.inputs.map(i => i.id), D = [6, 15, 30, 50, 100];
  for (const m of D) for (const r of ['sides', 'bank', 'climb']) assert.ok(ids.includes(r + m), r + m);
  assert.deepEqual(ids.slice(ids.indexOf('line100') + 1, ids.indexOf('offset')), ['sides', 'bank', 'climb'].flatMap(r => D.map(m => r + m)));   // (after the line's: older networks' inputs keep their order)
  assert.equal(sim.observe(sim.inputs.map(i => i.id)).values.length, 53);   // (49, and #383's car ahead: 4)
  // an oval, flat but for a hill it climbs along one straight and a slope across the other: the car set down on each
  const wp = Array.from({ length: 12 }, (_, i) => [+(90 * Math.cos(i / 12 * 2 * Math.PI)).toFixed(1), +(60 * Math.sin(i / 12 * 2 * Math.PI)).toFixed(1)]);
  const b = await M.createSim({ car: 'rs6', ground: 'road', course: { wp, bank: 8, level: 0 } });
  try {
    const c = b.course(), n = c.line.length, S = b.raw;
    const look = i => { const p = c.line[i]; S.resetCar(p.x, p.z, p.heading); b.step({ brake: 1 }, 60); const o = b.observe(['tilt', 'sides6', 'sides30', 'bank6', 'bank30', 'climb6', 'climb30', 'climb100']); return Object.fromEntries(o.names.map((nm, k) => [nm, o.values[k]])); };
    // the gentlest part of the line: both sides as far to either side, the left one's bearing the negative (as the line's, + is to the right)
    let st = 0; for (let i = 0; i < n; i++) if (Math.abs(c.line[i].curvature) < Math.abs(c.line[st].curvature)) st = i;
    const a = look(st);
    assert.ok(a['side 6 m L'] < -1 && a['side 6 m R'] > 1 && Math.abs(a['side 6 m L'] + a['side 6 m R']) < 0.25, JSON.stringify(a));
    assert.ok(Math.abs(a['side 30 m L']) < Math.abs(a['side 6 m L']) && a['side 30 m L'] < a['side 30 m R']);   // further off: nearer straight ahead
    // around the lap: the climb is the ground's own slope to there, and where the road leans steadily the car leans as much
    let seen = 0, leaning = 0;
    for (let i = 0; i < n; i += Math.round(n / 16)) {
      const v = look(i), p = c.line[i], q = c.line[(i + 30) % n], want = Math.atan2(b.heightAt(q.x, q.z) - b.heightAt(p.x, p.z), 30) * 18 / Math.PI;
      assert.ok(Math.abs(v['climb 30 m'] - want) < 0.08, `climb 30 m at ${i}: ${v['climb 30 m']} for ${want}`);
      for (const k in v) assert.ok(Number.isFinite(v[k]) && Math.abs(v[k]) <= 2.01, `${k} ${v[k]}`);
      if (Math.abs(v['tilt 6 m']) > 0.5 && Math.abs(v['tilt 6 m'] - v['tilt 30 m']) < 0.1) { leaning++; assert.ok(Math.abs(v.roll * 3 - v['tilt 6 m']) < 0.2, `at ${i} the car leans ${v.roll * 30}°, the road ${v['tilt 6 m'] * 10}°`); }
      seen++;
    }
    assert.ok(seen >= 16 && leaning >= 2, `${leaning} banked places`);
    // the same place again: the road's own figures to the digit (its heights are read once, the ground as built)
    const again = look(st);
    for (const k of ['tilt 6 m', 'tilt 30 m', 'climb 6 m', 'climb 30 m', 'climb 100 m']) assert.equal(again[k], a[k], k);
    assert.ok(Math.abs(again['side 6 m L'] - a['side 6 m L']) < 0.05);
  } finally { b.dispose(); }
});

test('carsim.mjs: the endless road replayed (#384): the world goes where the tape\'s car was, and back; the marks go with the world whole', async () => {
  const a = await M.createSim({ car: 'rs6', endless: 'e384' });
  try {
    const S = a.raw, E = S.endless.END, R = S.replay, rp = R.rp, car = S.car, G = S.skidGeo.attributes;
    assert.ok(R && rp && G.position, 'the replay and the marks, for tests');
    // along the road by its points (the one 8 m and half a second ahead), within its limits; each step a frame: what
    // the marks had to send is sent (a render clears the ranges), then the step, then the tape's new frame noted
    const tape = [], moves = [], wrap = e => e > Math.PI ? e - 2 * Math.PI : e < -Math.PI ? e + 2 * Math.PI : e;
    const drive = (n, hb) => {
      for (let i = 0; i < n; i++) {
        const v = car.vel.length(), s = E.sCar + Math.round(8 + 0.5 * v), q = car.q, lim = Math.min(24, S.endless.lim(E.sCar) / 3.6), ox = E.ox, oz = E.oz;
        const e = wrap(Math.atan2(E.X[s] - E.ox - car.pos.x, E.Z[s] - E.oz - car.pos.z) - Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)));
        for (const k of ['position', 'color', 'uv']) G[k].clearUpdateRanges();
        const quads = S.skidMarks().count;
        a.step({ throttle: v < lim ? 0.7 : 0, brake: v > lim + 3 ? 0.5 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)), handbrake: !!hb });
        if (E.ox !== ox || E.oz !== oz) moves.push({ hb: !!hb, laid: S.skidMarks().count - quads, quads: S.skidMarks().count, ranges: G.position.updateRanges.map(r => [r.start, r.count]) });
        const fr = rp.buf[rp.buf.length - 1];
        if (fr && fr !== tape[tape.length - 1]?.fr) tape.push({ fr, t: fr.t, x: fr.p[0] + E.ox, z: fr.p[2] + E.oz, h: a.heightAt(fr.p[0], fr.p[2]), s: E.sCar });
      }
    };
    drive(1200); drive(70, true); drive(700); drive(60, true); drive(240);
    assert.ok(E.sCar > 600 && E.off < 4, `driven down the road: ${E.sCar} m, ${E.off} from its middle`);
    // the marks: the world moved while a mark was being laid, and all of them go to the GPU again (from the first)
    const sliding = moves.filter(m => m.hb && m.laid > 0);
    assert.ok(sliding.length >= 2, `${sliding.length} moves of the world with a mark laid in the step`);
    for (const m of sliding) assert.ok(m.ranges.length && m.ranges[0][0] === 0 && m.ranges[0][1] >= (m.quads - m.laid) * 18, JSON.stringify(m));
    // the replay: wherever the tape is put, the world is around its car (within 36 m of the middle: 20 and a chunk),
    // the ground under it the ground it drove on, and its place in the world's own metres the one recorded
    drive(60); a.step({ throttle: 0, brake: 1, steer: 0, handbrake: true }, 300);
    const at = () => ({ x: car.pos.x + E.ox, z: car.pos.z + E.oz, y: car.pos.y, h: a.heightAt(car.pos.x, car.pos.z), s: E.sCar, o: [E.ox, E.oz] }), before = at();
    R.start(); rp.paused = true;
    assert.ok(rp.on);
    const look = k => {
      const T = tape[k]; rp.t = T.t; R.play(0);
      assert.ok(Math.max(Math.abs(car.pos.x), Math.abs(car.pos.z)) <= 36.01, `frame ${k}: the car ${car.pos.x.toFixed(1)}, ${car.pos.z.toFixed(1)} from the world's middle`);
      assert.ok(Math.hypot(car.pos.x + E.ox - T.x, car.pos.z + E.oz - T.z) < 1e-6, `frame ${k}: where it was`);
      assert.ok(Math.abs(a.heightAt(car.pos.x, car.pos.z) - T.h) < 1e-6, `frame ${k}: the ground ${a.heightAt(car.pos.x, car.pos.z)}, driven on ${T.h}`);
      assert.ok(Math.abs(E.sCar - T.s) <= 1, `frame ${k}: the road's point ${E.sCar}, then ${T.s}`);
    };
    assert.ok(tape.length > 1000 && tape[0].t >= rp.buf[0].t, 'the whole drive is on the tape');
    look(0);                                                           // (the start: further back than the world is wide)
    assert.notDeepEqual([E.ox, E.oz], before.o, 'the world went back with it');
    for (let k = 0; k < tape.length; k += 7) look(k);                  // (played on: a chunk at a time)
    for (const k of [900, 40, 1100, 400, tape.length - 1, 3]) look(k); // (jumps, both ways)
    for (let k = 600; k > 300; k -= 5) look(k);                        // (and backwards)
    look(20); R.stop();
    assert.ok(!rp.on);
    const after = at();
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 1e-6 && after.y === before.y && after.s === before.s, `the replay over: the car where it was (${JSON.stringify([before, after])})`);
    assert.ok(Math.max(Math.abs(car.pos.x), Math.abs(car.pos.z)) <= 36.01, 'and the world around it again');
    assert.ok(Math.abs(after.h - before.h) < 0.05);
    drive(120); assert.ok(E.off < 4 && !car.wrecked, 'and it drives on');
    // T, the same road from its start: the tape still plays where it was driven; another world: the tape is dropped
    S.endless.restart(); drive(40);
    R.start(); rp.paused = true; look(500); look(5); R.stop();
    const n = rp.buf.length;
    S.endless.start('e384b'); a.step({ throttle: 0, brake: 1 }, 20);
    assert.ok(n > 1000 && rp.buf.length <= 12, `a new road: ${rp.buf.length} frames on the tape (${n} before)`);
    R.start(); assert.ok(!rp.on, 'nothing of it to replay yet');
  } finally { a.dispose(); }
});

test('carsim.mjs: the documentation\'s first drive laps the course', async () => {
  const md = fs.readFileSync(new URL('../docs/simulator.md', import.meta.url), 'utf8');
  const code = md.split('### A first drive')[1].match(/```js\n([\s\S]*?)```/)[1];
  assert.match(code, /import \{ createSim \} from '\.\/carsim\.mjs';/);
  const said = [];
  await new (Object.getPrototypeOf(async () => { }).constructor)('createSim', 'console', code.replace(/^import .*$/m, ''))(M.createSim, { log: (...a) => said.push(a) });
  assert.ok(said[0][0] > 25 && said[0][0] < 70, `a first lap of ${said[0][0]} s`);
  assert.equal(said[0][1], 'seconds');
});

test('carsim.mjs: another car, its setup, a course of the site\'s, a network at the wheel', async () => {
  assert.equal(sim.setCar('p911').car.wrecked, false); assert.equal(sim.car, 'p911');
  assert.throws(() => sim.setCar('nope'), /no car/);
  for (const gone of ['buggy', 'supra', 'bmw7', 'cayenne']) assert.throws(() => sim.setCar(gone), /no car/);   // (#377) the cars without a 3D model
  const up = sim.setup({ pressure: 2, aids: false });
  assert.equal(up.pressure, 2); assert.equal(up.aids, false); assert.equal(up.pressures.length, 3); assert.ok(up.mass > 1000 && up.power > 100);
  assert.throws(() => sim.setup({ awd: true }), /built one way/);
  await assert.rejects(M.createSim({ car: 'nope' }), /no car/);
  await assert.rejects(M.createSim({ car: 'buggy' }), /no car "buggy" \(rs6, /);
  await assert.rejects(M.createSim({ ground: 'ice' }), /ground is one of/);
  await assert.rejects(M.createSim({ ground: 'sand' }), /ground is one of earth, road/);   // (no sand ground since #373)
  await assert.rejects(M.createSim({ course: { wp: [[0, 0]] } }), /at least 3 waypoints/);
  // a course as /api/tracks/<id> answers, one that still says sand (before #373: it is on earth now), with the car a sim has when none is asked for; then a network trained there (a generation) drives it
  const wp = Array.from({ length: 12 }, (_, i) => [+(90 * Math.cos(i / 12 * 2 * Math.PI)).toFixed(1), +(60 * Math.sin(i / 12 * 2 * Math.PI)).toFixed(1)]);
  const b = await M.createSim({ course: { track: { id: 'oval', course: { wp, base: 'sand' } } } });
  try {
    assert.equal(b.ground, 'earth'); assert.equal(b.car, 'rs6');
    const c = b.course(); assert.ok(c.length > 420 && c.length < 520, `an oval of ${c.length} m`); assert.deepEqual(c.waypoints[3], wp[3]);
    assert.ok(b.state().wheels.every(w => w.contact && /earth/.test(w.ground)));
    assert.equal(sim.course().length > 700, true, 'the first sim keeps its own course');
    b.raw.aiTrainSync(1);
    const net = JSON.parse(JSON.stringify(b.raw.aiExport()));
    assert.equal(net.kind, 'carsim-autopilot');
    const info = b.autopilot({ network: { ...net, kind: undefined } });  // (as /api/networks/<id> answers: no kind)
    assert.deepEqual([info.sameCar, info.sameCourse, info.weights, info.inputs.length], [true, true, net.w.length, 7]);
    const s = b.step(240);
    assert.equal(s.time, 4); assert.ok(Number.isFinite(s.controls.steer) && Math.abs(s.controls.steer) <= 1 && s.controls.throttle >= 0);
    assert.throws(() => b.observe(['speed']), /a network is driving/);
    assert.equal(b.observe().values.length, 7);
    assert.throws(() => b.autopilot({ kind: 'carsim-autopilot', h: 0, w: [1, 2] }), /not a carsim network/);
    assert.equal(b.autopilot(false), null);
    assert.equal(b.step({ throttle: 1 }, 60).controls.throttle, 1);
    assert.equal(typeof b.raw.aiTrainSync, 'function');
  } finally { b.dispose(); }
  assert.throws(() => b.state(), /disposed/);
});

test('carsim.mjs: training, a network of one\'s own making, its exam and its file', async () => {
  const a = await M.createSim({ car: 'rs6', ground: 'road' });
  try {
    // a network made by hand (towards the line, no faster than 50 km/h or so): this car's and this course's unless it says otherwise
    const net = { inputs: ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace'], h: 0, w: [0, -0.8, -2.2, 0, 0, 0, 0, -40, 0, 0, 0, 0, 0, 4, 0, 28] };
    const info = a.autopilot(net);
    assert.deepEqual([info.sameCar, info.sameCourse, info.weights, info.hidden], [true, true, 16, 0]);
    const e = a.exam(net);
    assert.equal(e.why, 'laps'); assert.equal(e.laps.length, 3); assert.ok(e.laps.every(l => l.valid));
    assert.equal(e.time, Math.min(...e.laps.map(l => l.time))); assert.ok(e.time > 35 && e.time < 60 && e.seconds > 3 * e.time);
    assert.deepEqual(a.exam(net).laps, e.laps, 'again, in the same sim: the same laps');
    assert.equal(a.exam(net, { laps: 1 }).laps.length, 1);
    // its file: what the lab would save, with the settings and the setup it drove with; examined from the file, the same
    const file = a.network();
    assert.deepEqual([file.kind, file.vehicle, file.course, file.ground, file.h, file.past.length], ['carsim-autopilot', 'rs6', a.course().key, 'Road', 0, 0]);
    assert.equal(file.config.setup.vehicle, 'rs6'); assert.equal(typeof file.config.cfg.pop, 'number');
    assert.deepEqual(a.exam(file).laps, e.laps);
    assert.deepEqual(a.exam({ ...net, w: net.w.map(() => 0) }), { time: null, laps: [], why: 'stuck', seconds: 20.5, network: { ...info, bestLap: null } });
    // one that isn't a network: what is wrong with it
    assert.throws(() => a.autopilot({ ...net, inputs: ['speed', 'nope'] }), /no input "nope" \(speed, line6/); assert.throws(() => a.autopilot({ ...net, h: 3 }), /h, the hidden layer's units, is one of 0, 2, 4/);
    assert.throws(() => a.autopilot({ ...net, w: [1, 2] }), /w is 16 numbers for these inputs and this size \(it has 2\)/); assert.throws(() => a.autopilot([net]), /an object: \{ inputs, h, w \}/);
    a.autopilot(false); assert.throws(() => a.network(), /no network is driving/); assert.throws(() => a.exam(null), /not a carsim network|a network to examine/);
    // the lab's training: generations counted on, the network's shape as asked, and the car back at the start after it
    const r = a.train(2, { hidden: 4, inputs: ['speed', 'line15', 'offset', 'pace'] });
    assert.equal(r.generation, 2); assert.deepEqual([r.network.h, r.network.inputs.length, r.network.w.length], [4, 4, 4 * 4 + 4 + 4 * 2 + 2]);
    assert.ok(r.bestLap === null || r.bestLap > 20); assert.equal(a.state().time, 0); assert.equal(a.state().lap.number, 0);
    assert.equal(a.train(1).generation, 3, 'carries on');
    a.autopilot(net); assert.equal(a.train(1).network.h, 0, 'from the network last at the wheel');
    assert.throws(() => a.train(1, { hidden: 5 }), /hidden is one of/); assert.throws(() => a.train(1, { inputs: ['nope'] }), /no input "nope"/);
    assert.throws(() => a.train(1, { settings: { nope: 1 } }), /no setting "nope"/);
  } finally { a.dispose(); }
});

test('carsim.mjs: the endless road (#380): a road of its own from a seed, the world moving with the car, a network\'s run on it', async () => {
  await assert.rejects(M.createSim({ endless: 'e380', course: { wp: [[0, 0], [50, 0], [0, 50]] } }), /no course, no earth ground/);
  await assert.rejects(M.createSim({ endless: 'e 380!' }), /a road's seed/);
  const a = await M.createSim({ car: 'rs6', endless: 'e380' });
  const b = await M.createSim({ car: 'rs6', endless: 'e380' });
  try {
    const s0 = a.state();
    assert.deepEqual({ ...s0.endless, origin: null, bend: null }, { road: 'e380', distance: 0, over: null, origin: null, limit: s0.endless.limit, speeding: 0, contacts: 0, traffic: { same: 0, oncoming: 0, cars: [] }, bend: null });
    assert.ok([30, 50, 70, 90, 110].includes(s0.endless.limit));
    assert.equal(a.course().gates.length, 0, 'no gates, no laps');
    // the hand-made network of the training test, towards the line by the pace notes: far down the road, as far in both sims
    const net = { inputs: ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace'], h: 0, w: [0, -0.8, -2.2, 0, 0, 0, 0, -40, 0, 0, 0, 0, 0, 4, 0, 28] };
    const r = a.endlessRun(net, { km: 1.5 });
    assert.equal(r.why, 'km'); assert.ok(r.km >= 1.5 && r.kmh > 20, JSON.stringify(r));
    const s = a.state();
    assert.notDeepEqual(s.endless.origin, s0.endless.origin, 'the world moved with the car');
    assert.ok(Math.abs(s.car.x) < 40 && Math.abs(s.car.z) < 40, 'and the car stays in its middle');
    assert.ok(Math.abs(s.track.offset) < 6 && s.wheels.every(w => w.ground === 'asphalt'), 'on the road, built as it came');
    assert.ok(Math.abs(s.car.y - a.heightAt(s.car.x, s.car.z)) < 1.5);
    assert.deepEqual({ ...b.endlessRun(net, { km: 1.5 }), network: null }, { ...r, network: null }, 'the same road, the same run');
    assert.deepEqual(b.state().car.x, s.car.x);
    // the speed limits (#380): a normal road's signs, never more than a tight bend allows across at 4 m/s², lower already
    // well before it; the next tight bend said; the seconds over the limit counted
    const E = a.raw.endless, tight = E.END.bends.filter(q => q.R < 80 && q.s0 > 200 && q.s1 < 1500);
    assert.ok(tight.length >= 1, 'a tight bend in the first 1.5 km');
    for (const q of tight) for (const at of [q.s0 - 60, q.s0, (q.s0 + q.s1) >> 1]) assert.ok(E.lim(at) <= Math.sqrt(4 * q.R) * 3.6 + 0.5, JSON.stringify({ q, at, lim: E.lim(at) }));
    for (let at = 0; at < 1500; at += 7) assert.ok([30, 50, 70, 90, 110].includes(E.lim(at)));
    const all = E.END.bends.filter(q => q.R < 80), t0 = tight.find(q => !all.some(o => o !== q && o.s1 >= q.s0 - 100 && o.s0 < q.s0)), ahead = E.bendAhead(t0.s0 - 100);
    assert.deepEqual([ahead.b, ahead.in], [t0, 100]);
    assert.equal(typeof r.speeding, 'number'); assert.ok(r.speeding >= 0 && r.speeding <= r.seconds);
    // a network that doesn't drive: stuck after 20 s; a sim of a course has no endless road
    assert.equal(a.endlessRun({ ...net, w: net.w.map(() => 0) }).why, 'stuck');
    assert.throws(() => a.train(1), /not on the endless road/); assert.throws(() => a.exam(net), /no laps/);
  } finally { a.dispose(); b.dispose(); }
  // the limits come out the same whatever order they are asked in (built a stretch at a time)
  const d = await M.createSim({ car: 'rs6', endless: 'e380' }), e = await M.createSim({ car: 'rs6', endless: 'e380' });
  try { const D = d.raw.endless, F = e.raw.endless; D.lim(2999); for (let at = 0; at < 3000; at += 13) assert.equal(D.lim(at), F.lim(at), `at ${at}`); } finally { d.dispose(); e.dispose(); }
  const c = await M.createSim({ car: 'rs6' });
  try {
    assert.throws(() => c.endlessRun({}), /a sim of the endless road/); assert.equal(c.state().endless, null);
    // off it again, the course's own world, as built (an earth course came back paved: the lab's workers' worlds differed)
    const f = await M.createSim({ car: 'rs6' }), sig = R => { let x = 2166136261; for (const g of [R.B, R.ai.freshC || R.C, R.M]) { const u = new Uint32Array(g.buffer, g.byteOffset, g.byteLength >> 2); for (let i = 0; i < u.length; i += 7) x = Math.imul(x ^ u[i], 16777619); } return x >>> 0; };
    try { f.raw.endless.start('e380'); f.step(60); f.raw.endless.leave(); assert.equal(sig(f.raw), sig(c.raw)); assert.equal(f.state().wheels.length, 4); f.step(30); assert.equal(f.state().wheels[0].ground, c.step(30).wheels[0].ground); } finally { f.dispose(); }
  } finally { c.dispose(); }
});

test('carsim.mjs: normal driving (#383): its lane, the speed limits, a car ahead; a training of its own', async () => {
  const sim = await M.createSim({ car: 'rs6', ground: 'road' });
  try {
    const raw = sim.raw, signs = [20, 30, 50, 70, 90, 110];
    // a course's limits: the endless road's signs, from its bends
    raw.aiSetStyle('normal');
    const lim = Array.from(raw.aiLimits(), v => Math.round(v * 3.6));
    assert.ok(lim.every(v => signs.includes(v)) && lim.some(v => v < 110), lim.slice(0, 50).join());
    // its line: the right lane's middle (2.25 m right of the centre: offset − 2.25)
    const L = raw.aiLane(); assert.ok(L.e.every(e => Math.abs(e + 2.25) < 1e-6));
    raw.aiSetStyle('race');
    const ins = ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace', 'ahead', 'lead'];
    const race = sim.train(1, { hidden: 0, inputs: ins });
    const r = sim.train(2, { hidden: 0, inputs: ins, settings: { style: 'normal' } });
    assert.equal(r.generation, 2, 'another training than the racing one');
    assert.match(raw.ai.key, /\+normal$/); assert.equal(r.network.config.cfg.style, 'normal');
    const N = raw.ai.lastExam.normal;
    assert.ok(N && N.lead === 'exam' && ['fast', 'laneM', 'harsh', 'close', 'pen'].every(k => Number.isFinite(N[k])), JSON.stringify(raw.ai.lastExam));
    assert.equal(race.network.config.cfg.style, 'race');
    // the car ahead seen: 30 m ahead in its lane, standing
    assert.deepEqual(sim.inputs.find(d => d.id === 'lead').names, ['car ahead', 'closing on it', 'headway', 'time to hit']);
  } finally { sim.dispose(); }
});

test('carsim.mjs: the endless road\'s traffic (#383): cars both ways in their lanes, the same on the same road', async () => {
  await assert.rejects(M.createSim({ car: 'rs6', traffic: { same: 2 } }), /endless road/);
  await assert.rejects(M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 9 } }), /0 to 8/);
  const net = { inputs: ['speed', 'line6', 'line15', 'line30', 'offset', 'yaw', 'pace'], h: 0, w: [0, -0.8, -2.2, 0, 0, 0, 0, -40, 0, 0, 0, 0, 0, 4, 0, 28] };
  const a = await M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 3, oncoming: 3 } });
  const b = await M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 3, oncoming: 3 } });
  try {
    const T = a.raw.traffic.TRAF;
    assert.equal(T.list.length, 6); assert.deepEqual(T.list.map(t => t.dir), [1, 1, 1, -1, -1, -1]);
    // standing at the start: they come by in their lanes (right of their way), at most the limit
    let seen = 0, both = new Set();
    for (let k = 0; k < 60; k++) {
      a.step({ handbrake: true }, 30);
      for (const t of T.act) {
        seen++; both.add(t.dir);
        assert.ok(Math.abs(t.st.lat + 2.25) < 1.2, `in its lane: ${t.key} ${t.dir} ${t.st.lat}`);
        assert.ok(t.v * 3.6 <= a.raw.endless.lim(Math.max(0, Math.round(t.g))) + 6, 'at the limit or under');
      }
    }
    assert.ok(seen > 20 && both.size === 2, `cars both ways came by (${seen})`);
    const st = a.state().endless.traffic;
    assert.equal(st.same, 3); assert.equal(st.oncoming, 3);
    for (const c of st.cars) assert.ok(['same', 'oncoming'].includes(c.way) && c.net === false && Number.isFinite(c.gap));
    // a network's run among them: the same on the same road
    a.reset(); const r = a.endlessRun(net, { km: 1 });
    b.reset(); const q = b.endlessRun(net, { km: 1 });
    assert.equal(typeof r.contacts, 'number');
    assert.deepEqual({ ...q, network: null }, { ...r, network: null }, 'the same road, the same traffic, the same run');
  } finally { a.dispose(); b.dispose(); }
  // a model's own network: given in nets, it drives that model's cars
  const sim = await M.createSim({ car: 'rs6', ground: 'road' });
  let trained;
  try { trained = sim.train(1, { hidden: 0, inputs: ['speed', 'line6', 'line15', 'offset', 'yaw', 'pace', 'lead'], settings: { style: 'normal' } }).network; } finally { sim.dispose(); }
  await assert.rejects(M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 1, nets: { rs6: { ...trained, w: [1, 2], best: null } } } }), /does not fit/);
  const c = await M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 2, oncoming: 0, nets: { x5m: trained } } });
  try {
    assert.deepEqual(c.raw.traffic.TRAF.list.map(t => t.key), ['x5m', 'x5m'], 'the models with a network of their own');
    c.step({ handbrake: true }, 120);
    assert.ok(c.state().endless.traffic.cars.every(t => t.net), JSON.stringify(c.state().endless.traffic));
    // (#385) what each saw at its last decision, for the labels over them: its network's inputs by name, its outputs. Not one
    // that had an accident (#386: it decides no more, trafCrash clears it): the network is one generation from random
    // weights, and in about two runs in five a car of it crashed within these 120 steps
    for (const t of c.raw.traffic.TRAF.act) if (!t.crash) assert.ok(t.seen && !t.seen.script && t.seen.x.length === t.seen.names.length && t.seen.names.includes('car ahead') && t.seen.out.length === 2);
  } finally { c.dispose(); }
});

test('carsim.mjs: an accident on the endless road (#386): the car stays where it is, stopped, and comes back there', async () => {
  const a = await M.createSim({ car: 'rs6', endless: 'e383', traffic: { same: 3, oncoming: 0 } });
  try {
    const T = a.raw.traffic.TRAF, E = a.raw.endless.END;
    for (let k = 0; k < 100 && !T.act.length; k++) a.step({ handbrake: true }, 30);
    const X = T.act[0]; assert.ok(X && X.v > 5, 'a car in the world, driving');
    X.c.dmg.front = 0.2;                                               // (a hit's worth of damage: an accident)
    a.step({ handbrake: true }, 60);
    assert.equal(X.crash?.why, 'damaged');
    assert.deepEqual(a.state().endless.traffic.cars.find(c => c.gap === Math.round(X.g - E.sCar))?.accident, 'damaged');
    for (let k = 0; k < 15; k++) a.step({ handbrake: true }, 60);
    const p = [X.c.pos.x + E.ox, X.c.pos.y, X.c.pos.z + E.oz];
    for (let k = 0; k < 30; k++) a.step({ handbrake: true }, 60);
    assert.ok(X.act && T.list.includes(X), 'still there half a minute on');
    assert.ok(X.v < 0.1 && Math.hypot(X.c.pos.x + E.ox - p[0], X.c.pos.z + E.oz - p[2]) < 0.05, `stopped where it was (${X.v})`);
    // out of the world and back: in the same place, as it was
    a.raw.traffic.leave(X); assert.ok(!X.act && X.crash.p);
    a.step({ handbrake: true }, 2);
    assert.ok(X.act && X.crash && X.c.dmg.front === 0.2, 'back, its accident and its dents with it');
    assert.ok(Math.hypot(X.c.pos.x + E.ox - p[0], X.c.pos.y - p[1], X.c.pos.z + E.oz - p[2]) < 0.05, 'where it was left');
  } finally { a.dispose(); }
});
