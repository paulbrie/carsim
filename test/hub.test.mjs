import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RaceHub } from '../lib/race/hub.mjs';
import { LIMITS } from '../lib/race/shared.mjs';

function setup() {
  let t = 1_000_000;
  const hub = new RaceHub({ now: () => t, random: () => 0.5 });
  const connect = (id, name = id) => {
    const inbox = [];
    const h = hub.connect({ id, name }, m => inbox.push(m));
    return { ...h, inbox, last: type => inbox.filter(m => m.t === type).at(-1), all: type => inbox.filter(m => m.t === type) };
  };
  return { hub, connect, advance: ms => { t += ms; hub.tick(); }, now: () => t };
}

test('create, join, ready and the room list', () => {
  const { hub, connect } = setup();
  const a = connect('a', 'Ann'), b = connect('b', 'Bob');
  assert.equal(a.last('hello').me.name, 'Ann');
  a.message({ t: 'create', name: 'Dunes', ground: 'earth', laps: 2 });
  const room = a.last('room').room;
  assert.equal(room.name, 'Dunes'); assert.equal(room.ground, 'earth'); assert.equal(room.laps, 2); assert.equal(room.hostId, 'a');
  hub.tick();
  assert.equal(b.last('rooms').rooms[0].id, room.id);          // the lobby hears of it
  b.message({ t: 'join', room: room.id.toLowerCase() });
  const r2 = b.last('room').room;
  assert.equal(r2.players.length, 2);
  assert.notEqual(r2.players[0].vehicle, r2.players[1].vehicle);   // a free car each
  b.message({ t: 'car', vehicle: 'rs6', paint: '#4A90C8' });
  const bp = a.last('room').room.players.find(p => p.id === 'b');
  assert.equal(bp.vehicle, 'rs6'); assert.equal(bp.paint, '#4a90c8');
  b.message({ t: 'car', vehicle: 'tank', paint: 'red' });             // refused, and told so
  assert.equal(a.last('room').room.players.find(p => p.id === 'b').vehicle, 'rs6');
  assert.equal(b.last('error').code, 'no-car');
  b.message({ t: 'car', paint: '#101010' });                          // a colour alone is no refused car
  assert.equal(b.all('error').length, 1);
  assert.equal(a.last('room').room.players.find(p => p.id === 'b').paint, '#101010');
  b.message({ t: 'join', room: 'NOPE1' });
  assert.equal(b.last('error').code, 'no-room');
});

test('a car added while the server runs can be picked (setLists)', () => {
  const { hub, connect } = setup();
  const a = connect('a', 'Ann');
  a.message({ t: 'create' });
  const car = () => a.last('room').room.players[0].vehicle, first = car();
  a.message({ t: 'car', vehicle: 'tank' });
  assert.equal(car(), first); assert.equal(a.last('error').code, 'no-car');
  hub.setLists({ vehicles: [...hub.lists.vehicles, 'tank'], grounds: [], weathers: 'storm' });   // bad lists are left alone
  a.message({ t: 'car', vehicle: 'tank' });
  assert.equal(car(), 'tank'); assert.equal(a.all('error').length, 1);
  a.message({ t: 'settings', ground: 'earth', weather: 'clear' });
  assert.equal(a.last('room').room.ground, 'earth');
  assert.equal(new RaceHub().lists.vehicles.includes('tank'), false);   // another hub's lists are its own
});

test('only the host starts, once the others are ready', () => {
  const { connect } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create' }); const id = a.last('room').room.id;
  b.message({ t: 'join', room: id });
  b.message({ t: 'start' });
  assert.equal(a.last('room').room.phase, 'lobby');
  a.message({ t: 'start' });
  assert.equal(a.last('error').code, 'not-ready');
  b.message({ t: 'ready', ready: true });
  a.message({ t: 'start' });
  const room = a.last('room').room;
  assert.equal(room.phase, 'countdown'); assert.equal(room.startsIn, LIMITS.countdownMs);
  assert.deepEqual(room.players.map(p => p.slot), [0, 1]);
});

test('a race: countdown, positions, laps, finish, results, again', () => {
  const { connect, advance } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create', laps: 2 }); const id = a.last('room').room.id;
  b.message({ t: 'join', room: id }); b.message({ t: 'ready', ready: true });
  a.message({ t: 'start' });
  advance(LIMITS.countdownMs);
  assert.equal(a.last('room').room.phase, 'racing');

  a.message({ t: 's', p: [1, 2, 3], q: [0, 0, 0, 1], v: 10, st: 0.1, sp: 4, prog: 50, lap: 1 });
  b.message({ t: 's', p: [4, 5, 6], q: [0, 0, 0, 1], v: 9, st: 0, sp: 3, prog: 80, lap: 1, sk: 0x0f30, ts: 123456.7 });
  advance(LIMITS.tickMs);
  const snap = a.last('snap');
  assert.deepEqual(snap.cars.map(c => c[0]).sort(), ['a', 'b']);
  assert.deepEqual(snap.cars.find(c => c[0] === 'b').slice(1, 4), [4, 5, 6]);
  assert.equal(snap.cars.find(c => c[0] === 'b')[11], 0x0f30);            // the skid marks (#306) go round as sent
  assert.equal(snap.cars.find(c => c[0] === 'a')[11], 0);                 // none sent: none
  assert.equal(snap.cars.find(c => c[0] === 'b')[12], 123457);           // when, on b's clock (#345), to the ms
  assert.equal(snap.cars.find(c => c[0] === 'a')[12], 0);                 // a sim that doesn't say: 0 (drawn on arrival)
  for (let i = 0; i < 5; i++) advance(LIMITS.tickMs);
  assert.deepEqual(a.last('standings').standings.map(s => s.id), ['b', 'a']);   // b is further on

  b.message({ t: 'lap', lap: 1, time: 30.5, valid: true });
  advance(60_000);
  // 60.3 s since green on the server's clock
  b.message({ t: 'finish', time: 55, missed: 1 });          // too far from the server's: the server's counts
  const bres = a.last('room').room.players.find(p => p.id === 'b');
  assert.equal(bres.finish, 60.3); assert.equal(bres.missed, 1);
  a.message({ t: 'finish', time: 61.5, missed: 0 });        // close enough: its own clock counts
  const room = a.last('room').room;
  assert.equal(room.phase, 'results');
  // b: 60.3 + 5 s penalty = 65.3; a: 61.5
  assert.deepEqual(room.results.map(r => [r.id, r.pos, r.total]), [['a', 1, 61.5], ['b', 2, 65.3]]);
  assert.equal(room.results[1].gap, 3.8);

  b.message({ t: 'again' });                                // not the host
  assert.equal(a.last('room').room.phase, 'results');
  a.message({ t: 'again' });
  assert.equal(a.last('room').room.phase, 'lobby');
});

test('the finish window closes the race; leaving retires', () => {
  const { connect, advance } = setup();
  const a = connect('a'), b = connect('b'), c = connect('c');
  a.message({ t: 'create' }); const id = a.last('room').room.id;
  for (const x of [b, c]) { x.message({ t: 'join', room: id }); x.message({ t: 'ready', ready: true }); }
  a.message({ t: 'start' }); advance(LIMITS.countdownMs);
  c.message({ t: 'leave' });
  assert.equal(c.last('left').t, 'left');
  a.message({ t: 'finish', time: 0.1 });
  assert.equal(a.last('room').room.phase, 'racing');        // b is still out there
  advance(LIMITS.finishWindowMs);
  const room = a.last('room').room;
  assert.equal(room.phase, 'results');
  assert.deepEqual(room.results.map(r => [r.id, r.dnf, r.left]), [['a', false, false], ['b', true, false], ['c', true, true]]);
});

test('a dropped connection keeps its seat for a while; the host passes on', () => {
  const { hub, connect, advance } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create' }); const id = a.last('room').room.id;
  b.message({ t: 'join', room: id });
  a.close();
  assert.equal(b.last('room').room.players.find(p => p.id === 'a').connected, false);
  const a2 = connect('a');                                  // back within the grace period
  a2.message({ t: 'join', room: id });
  assert.equal(a2.last('room').room.hostId, 'a');
  a2.close();
  advance(LIMITS.seatGraceMs);
  const room = b.last('room').room;
  assert.deepEqual(room.players.map(p => p.id), ['b']); assert.equal(room.hostId, 'b');
  b.message({ t: 'leave' });
  assert.equal(hub.rooms.size, 0);
});

test('a second tab takes over the seat', () => {
  const { connect } = setup();
  const a = connect('a');
  a.message({ t: 'create' }); const id = a.last('room').room.id;
  const a2 = connect('a');
  assert.equal(a.last('replaced').t, 'replaced');
  a2.message({ t: 'join', room: id });
  assert.equal(a2.last('room').room.players.length, 1);
  a.message({ t: 'start' });                                // the old tab is dead
  assert.equal(a2.last('room').room.phase, 'lobby');
});

test('car damage: hits relayed and kept, checked, rate-limited, cleared by a repair, given to a late joiner', () => {
  const { connect, advance } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create' }); const id = a.last('room').room.id;
  b.message({ t: 'join', room: id });
  assert.deepEqual(b.last('hits').all, {});                         // nobody dented yet
  const h = [1.2345, 0.5, 2.01, 0, 0, -1, 8.456, 2];
  a.message({ t: 'hit', h });
  const got = b.last('hit');
  assert.equal(got.id, 'a'); assert.deepEqual(got.h, [1.23, 0.5, 2.01, 0, 0, -1, 8.46, 2]);   // rounded as the sims do
  assert.equal(a.all('hit').length, 1);                              // the sender hears it too (its sim skips its own)
  for (const bad of [[1, 2, 3], [0, 0, 0, 0, 0, 0, 5, 1], [0, 0, 0, 1, 0, 0, 5, 7], [0, 0, 0, 1, 0, 0, NaN, 1], 'x', null]) a.message({ t: 'hit', h: bad });
  assert.equal(b.all('hit').length, 1);                              // none of those
  a.message({ t: 'hit', h: [99, -99, 0, 1, 0, 0, 500, 1] });
  assert.deepEqual(b.last('hit').h, [4, -2, 0, 1, 0, 0, 60, 1]);      // clamped to a car's size and a sane speed
  // a burst is cut off, then it refills
  for (let i = 0; i < 100; i++) a.message({ t: 'hit', h });
  const afterBurst = b.all('hit').length;
  assert.ok(afterBurst <= 2 + 40, `burst capped (${afterBurst})`);
  advance(1000);
  a.message({ t: 'hit', h });
  assert.equal(b.all('hit').length, afterBurst + 1);
  // a late joiner gets everyone's hits so far
  const c = connect('c');
  c.message({ t: 'join', room: id });
  assert.equal(c.last('hits').all.a.length, afterBurst + 1); assert.equal(c.last('hits').all.b, undefined);
  // a repair clears them, for everyone
  a.message({ t: 'repair' });
  assert.equal(b.last('repair').id, 'a'); assert.equal(c.last('repair').id, 'a');
  const n = c.all('repair').length; a.message({ t: 'repair' }); assert.equal(c.all('repair').length, n);   // nothing to clear: no message
  const d = connect('d'); d.message({ t: 'join', room: id });
  assert.deepEqual(d.last('hits').all, {});
  // not in a room: nothing
  const e = connect('e'); e.message({ t: 'hit', h }); assert.equal(e.all('hit').length, 0);
});

test('car damage: a player keeps at most HIT_LIMITS.perPlayer hits', async () => {
  const { HIT_LIMITS } = await import('../lib/race/hub.mjs');
  const { connect, advance } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create' }); b.message({ t: 'join', room: a.last('room').room.id });
  for (let i = 0; i < HIT_LIMITS.perPlayer + 50; i++) { a.message({ t: 'hit', h: [0, 0, 1, 0, 0, -1, 3, 1] }); advance(100); }
  assert.equal(b.all('hit').length, HIT_LIMITS.perPlayer);
});

test('the weather: picked when creating, changed by the host in the lobby only, checked', () => {
  const { connect } = setup();
  const a = connect('a'), b = connect('b');
  a.message({ t: 'create', weather: 'sunset' }); const id = a.last('room').room.id;
  assert.equal(a.last('room').room.weather, 'sunset');
  b.message({ t: 'join', room: id });
  b.message({ t: 'settings', weather: 'rain' });                      // not the host
  assert.equal(a.last('room').room.weather, 'sunset');
  a.message({ t: 'settings', weather: 'hail' });                      // no such weather
  assert.equal(a.last('room').room.weather, 'sunset');
  a.message({ t: 'settings', weather: 'rain' });
  assert.equal(b.last('room').room.weather, 'rain');
  const { connect: connect2 } = setup();                              // (a hub of its own: the test hub's room codes repeat)
  const c = connect2('c'); c.message({ t: 'create' }); assert.equal(c.last('room').room.weather, 'clear');
});

test('best laps: valid ones, per map, ground, car and driver, checked against the clock, to the room', async () => {
  const { connect, advance } = setup();
  const a = connect('a', 'Ann'), b = connect('b', 'Bob');
  a.message({ t: 'create', laps: 1 }); const id = a.last('room').room.id;
  assert.deepEqual(a.last('records'), { t: 'records', map: 'figure-8', v: 0, ground: 'earth', list: [] });   // on joining
  b.message({ t: 'join', room: id });
  a.message({ t: 'car', vehicle: 'rs6' });
  advance(40_000);
  a.message({ t: 'lap', lap: 1, time: 38.2, valid: false });            // invalid: no record
  assert.deepEqual(a.last('records').list, []);
  advance(37_000);
  a.message({ t: 'lap', lap: 2, time: 39, valid: true });                // longer than since the last lap: no
  assert.deepEqual(a.last('records').list, []);
  advance(36_000);
  a.message({ t: 'lap', lap: 3, time: 35.5, valid: true, splits: [null, 12.25, 99, 'x'] });   // driving around the room counts
  let rec = b.last('records').list;                                       // everyone in the room hears of it
  assert.deepEqual(rec.map(e => [e.id, e.name, e.vehicle, e.time]), [['a', 'Ann', 'rs6', 35.5]]);
  assert.deepEqual(rec[0].splits, [null, 12.25, null, null]);
  const n = b.all('records').length;
  advance(40_000);
  a.message({ t: 'lap', lap: 4, time: 36, valid: true });                // slower: kept as it was, nothing sent
  assert.equal(b.all('records').length, n);
  // another car is another record
  a.message({ t: 'car', vehicle: 'p911' });
  advance(34_000);
  a.message({ t: 'lap', lap: 5, time: 33, valid: true });
  assert.deepEqual(a.last('records').list.map(e => [e.vehicle, e.time]), [['p911', 33], ['rs6', 35.5]]);
  // a race lap counts, from green
  b.message({ t: 'ready', ready: true }); a.message({ t: 'start' });
  b.message({ t: 'lap', lap: 1, time: 1, valid: true });                 // on the grid: no
  advance(LIMITS.countdownMs + 31_000);
  b.message({ t: 'lap', lap: 1, time: 30.9, valid: true });
  assert.deepEqual(a.last('records').list.map(e => [e.id, e.time]), [['b', 30.9], ['a', 33], ['a', 35.5]]);
  // another ground has its own
  a.message({ t: 'finish', time: 31 }); b.message({ t: 'finish', time: 31 });
  a.message({ t: 'again' });
  a.message({ t: 'settings', ground: 'road' });
  assert.deepEqual(b.last('records'), { t: 'records', map: 'figure-8', v: 0, ground: 'road', list: [] });
  a.message({ t: 'settings', ground: 'earth' });
  assert.equal(b.last('records').list.length, 3);
});

test('best laps: an earlier layout\'s time shows without its splits', async () => {
  // (the records in memory here; kept in the database: test/records.test.mjs)
  const { RecordStore } = await import('../lib/race/records.mjs');
  const s = new RecordStore(null, { now: () => 5 });
  const lap = { map: 'm', mv: 2, ground: 'earth', vehicle: 'x7', user: { id: 'u', name: 'U' }, time: 40.1234, splits: [null, 20] };
  assert.equal(s.submit({ ...lap, time: 3 }), null);                     // too short to be a lap
  assert.equal(s.submit(lap).time, 40.123);
  assert.equal(s.submit({ ...lap, time: 41 }), null);
  assert.deepEqual(s.list('m', 'earth').map(r => [r.id, r.vehicle, r.time, r.mv]), [['u', 'x7', 40.123, 2]]);
  assert.deepEqual(s.list('m', 'road'), []);
  // in a room on version 3 of the map: the time, not its splits
  const { RaceHub } = await import('../lib/race/hub.mjs');
  const hub = new RaceHub({ records: s, maps: { info: id => id === 'm' || id === 'figure-8' ? { id, name: id, v: id === 'm' ? 3 : 0 } : null } });
  const inbox = []; const c = hub.connect({ id: 'u', name: 'U' }, m => inbox.push(m));
  c.message({ t: 'create', map: 'm' });
  const r = inbox.filter(m => m.t === 'records').at(-1);
  assert.equal(r.v, 3); assert.deepEqual(r.list.map(e => [e.time, e.mv, e.splits]), [[40.123, 2, []]]);
});

test('ghosts: a best lap\'s path kept with it, checked, given to who asks, only on the map as it is now', async () => {
  const { RecordStore, GHOST } = await import('../lib/race/records.mjs');
  const { RaceHub } = await import('../lib/race/hub.mjs');
  const trace = time => Buffer.alloc((Math.floor(time / GHOST.dt + 1e-6) + 1) * GHOST.fields * 2, 7).toString('base64');
  let t = 1_000_000, v = 1;
  const maps = { info: id => id === 'figure-8' ? { id, name: 'Figure-8', v } : null };
  const hub = new RaceHub({ now: () => t, records: new RecordStore(null, { now: () => t }), maps });
  const inbox = []; const c = hub.connect({ id: 'a', name: 'Ann' }, m => inbox.push(m));
  const last = type => inbox.filter(m => m.t === type).at(-1);
  // the path comes from the records' store: the answer follows the question
  const ghost = async vehicle => { const n = inbox.length; c.message({ t: 'ghost', id: 'a', vehicle }); await new Promise(r => setImmediate(r)); assert.equal(inbox.length, n + 1); return last('ghost'); };
  c.message({ t: 'create' });
  t += 31_000; c.message({ t: 'lap', lap: 1, time: 30, valid: true, trace: trace(30) });
  assert.equal(last('records').list[0].ghost, true);
  const vehicle = last('records').list[0].vehicle;
  let g = await ghost(vehicle);
  assert.equal(g.trace, trace(30)); assert.equal(g.name, 'Ann'); assert.equal(g.time, 30);
  // a path that doesn't cover the lap: the record, no ghost (and the old one goes)
  t += 30_000; c.message({ t: 'lap', lap: 2, time: 29, valid: true, trace: trace(20) });
  assert.deepEqual([last('records').list[0].time, last('records').list[0].ghost], [29, false]);
  assert.equal((await ghost(vehicle)).trace, null);
  t += 30_000; c.message({ t: 'lap', lap: 3, time: 28, valid: true, trace: 'not base64!' });
  assert.equal(last('records').list[0].ghost, false);
  t += 30_000; c.message({ t: 'lap', lap: 4, time: 27.5, valid: true, trace: trace(27.5) });
  assert.equal(last('records').list[0].ghost, true);
  assert.equal((await ghost('no-such-car')).trace, null);
  // the map edited: its old path doesn't fit any more
  v = 2; c.message({ t: 'start' }); t += LIMITS.countdownMs + 1000; hub.tick();
  assert.equal(last('records').v, 2); assert.equal(last('records').list[0].ghost, false);
  assert.equal((await ghost(vehicle)).trace, null);
  // a store that fails: no path, the room goes on
  hub.records.ghost = async () => { throw new Error('down'); };
  v = 1; c.message({ t: 'again' }); c.message({ t: 'start' });
  const warn = console.warn; console.warn = () => { };
  try { assert.equal((await ghost(vehicle)).trace, null); } finally { console.warn = warn; }
});

test('a waiting room follows its map\'s saves within a second; a race keeps the version it started on (#324)', () => {
  let t = 1_000_000, v = 1, gone = false;
  const maps = { info: id => id === 'figure-8' ? { id, name: 'Figure-8', v: 0 } : id === 'gen' && !gone ? { id, name: 'Generated', v } : null };
  const hub = new RaceHub({ now: () => t, maps });
  const inbox = []; const c = hub.connect({ id: 'a', name: 'Ann' }, m => inbox.push(m));
  const room = () => inbox.filter(m => m.t === 'room').at(-1).room;
  const tick = ms => { for (let k = 0; k < ms / LIMITS.tickMs; k++) { t += LIMITS.tickMs; hub.tick(); } };
  c.message({ t: 'create', map: 'gen' });
  assert.deepEqual(room().map, { id: 'gen', name: 'Generated', v: 1 });
  v = 2; tick(1000);                                                   // saved in the map editor meanwhile
  assert.equal(room().map.v, 2);
  assert.equal(inbox.filter(m => m.t === 'records').at(-1).v, 2);
  c.message({ t: 'start' }); tick(LIMITS.countdownMs + 100);
  assert.equal(room().phase, 'racing');
  v = 3; tick(2000);                                                   // not in the middle of a race
  assert.equal(room().map.v, 2);
  c.message({ t: 'finish', time: 60 }); tick(LIMITS.finishWindowMs + 100);
  assert.equal(room().phase, 'results'); assert.equal(room().map.v, 3);
  gone = true; tick(1000);                                             // deleted: back on the figure-8
  assert.equal(room().map.id, 'figure-8');
});

test('a network\'s laps are best laps of their own, named and credited as the server has the network (#333)', async () => {
  const { RecordStore } = await import('../lib/race/records.mjs');
  let t = 1_000_000;
  const nets = { info: async id => id === 'abcdefabcdef' ? { name: 'Swift', ownerName: 'Cleo', weights: 42, h: 4 } : null };
  const hub = new RaceHub({ now: () => t, records: new RecordStore(null, { now: () => t }), nets });
  const inbox = []; const c = hub.connect({ id: 'u1', name: 'Ann' }, m => inbox.push(m));
  const list = () => inbox.filter(m => m.t === 'records').at(-1).list;
  const settle = () => new Promise(r => setImmediate(r));
  c.message({ t: 'create' });
  t += 31_000; c.message({ t: 'lap', lap: 1, time: 30, valid: true });                                  // Ann's own
  t += 29_000; c.message({ t: 'lap', lap: 2, time: 28.5, valid: true, net: { id: 'abcdefabcdef', weights: 1 } });   // a saved network
  await settle();
  t += 29_000; c.message({ t: 'lap', lap: 3, time: 28, valid: true, net: { id: null, weights: 16, h: 0 } });     // her unsaved one
  await settle();
  t += 29_000; c.message({ t: 'lap', lap: 4, time: 27, valid: true, net: { id: 'nosuchnet123' } });             // gone: unsaved
  await settle();
  const L = list();
  assert.deepEqual(L.map(e => [e.id, e.name, e.time, e.net?.creator ?? null]), [
    ['tnn:local:u1', 'Unsaved network', 27, 'Ann'], ['tnn:abcdefabcdef', 'Swift', 28.5, 'Cleo'], ['u1', 'Ann', 30, null]]);
  assert.deepEqual(L[1].net, { autopilot: 'abcdefabcdef', name: 'Swift', creator: 'Cleo', weights: 42, h: 4 });
  assert.equal(L[0].net.weights, 0);                                                               // (the last lap's net said no size)
  // too quick for the clock: refused, as a human's
  t += 5_000; c.message({ t: 'lap', lap: 5, time: 26, valid: true, net: {} }); await settle();
  assert.equal(list()[0].time, 27);
  // not in a race
  c.message({ t: 'start' }); t += LIMITS.countdownMs + 100; hub.tick();
  t += 60_000; c.message({ t: 'lap', lap: 1, time: 20, valid: true, net: {} }); await settle();
  assert.equal(list()[0].time, 27);
});

test('a network\'s lap shows its maker\'s picture: kept with the lap, or found for one set before (#354)', async () => {
  const { RecordStore } = await import('../lib/race/records.mjs');
  let t = 1_000_000;
  const asked = [];
  const nets = { info: async id => { asked.push(id); return id === 'abcdefabcdef' ? { name: 'Swift', owner: 'u2', ownerName: 'Cleo', weights: 42, h: 4 } : null; } };
  const store = new RecordStore(null, { now: () => t });
  // laps of before: Cleo's saved network, Ann's unsaved one, without pictures; Cleo's own lap with hers
  store.submit({ map: 'figure-8', mv: 0, ground: 'earth', vehicle: 'rs6', user: { id: 'tnn:abcdefabcdef', name: 'Swift' }, time: 40, net: { autopilot: 'abcdefabcdef', name: 'Swift', creator: 'Cleo' } });
  store.submit({ map: 'figure-8', mv: 0, ground: 'earth', vehicle: 'rs6', user: { id: 'tnn:local:u1', name: 'Unsaved network' }, time: 41, net: { name: 'Unsaved network', creator: 'Ann' } });
  store.submit({ map: 'figure-8', mv: 0, ground: 'earth', vehicle: 'rs6', user: { id: 'u2', name: 'Cleo', image: 'https://img/cleo' }, time: 42 });
  store.submit({ map: 'figure-8', mv: 0, ground: 'earth', vehicle: 'buggy', user: { id: 'u3', name: 'Dan' }, time: 39 });   // (#377) a car since taken away: kept, not sent to the rooms
  const hub = new RaceHub({ now: () => t, records: store, nets });
  const inbox = []; const c = hub.connect({ id: 'u1', name: 'Ann', image: 'https://img/ann' }, m => inbox.push(m));
  const list = () => inbox.filter(m => m.t === 'records').at(-1).list;
  const settle = () => new Promise(r => setImmediate(r));
  c.message({ t: 'create' });
  const byId = id => list().find(e => e.id === id);
  assert.equal(byId('tnn:local:u1').net.image, 'https://img/ann');               // the player behind it, signed in
  await settle();                                                                // (the saved one's owner, asked once)
  assert.equal(byId('tnn:abcdefabcdef').net.image, 'https://img/cleo');           // its owner, from her best lap
  assert.equal(byId('u2').net, undefined);
  assert.equal(byId('u3'), undefined); assert.equal(store.list('figure-8', 'earth').some(e => e.id === 'u3'), true);
  assert.deepEqual(asked, ['abcdefabcdef']);
  // a new lap keeps it: Ann's unsaved network, then Cleo's saved one driven by Ann
  t += 31_000; c.message({ t: 'lap', lap: 1, time: 30, valid: true, net: { id: null } }); await settle();
  t += 29_000; c.message({ t: 'lap', lap: 2, time: 28, valid: true, net: { id: 'abcdefabcdef' } }); await settle();
  assert.equal(store.list('figure-8', 'earth').find(e => e.id === 'tnn:local:u1').net.image, 'https://img/ann');
  assert.equal(store.list('figure-8', 'earth').find(e => e.id === 'tnn:abcdefabcdef').net.image, 'https://img/cleo');
  // not a picture's address: none
  const { cleanNet } = await import('../lib/race/records.mjs');
  assert.equal(cleanNet({ image: 'javascript:alert(1)' }).image, undefined);
});

test('a network\'s lap driven at 2× or 4× (the lab\'s Drive it sped up) counts; a driver\'s that quick doesn\'t (#353)', async () => {
  const { RecordStore } = await import('../lib/race/records.mjs');
  let t = 1_000_000;
  const hub = new RaceHub({ now: () => t, records: new RecordStore(null, { now: () => t }) });
  const inbox = []; const c = hub.connect({ id: 'u1', name: 'Ann' }, m => inbox.push(m));
  const list = () => inbox.filter(m => m.t === 'records').at(-1)?.list ?? [];
  const settle = () => new Promise(r => setImmediate(r));
  c.message({ t: 'create' });
  t += 61_000; c.message({ t: 'lap', lap: 1, time: 60, valid: true, net: {} }); await settle();       // at 1×
  assert.deepEqual(list().map(e => e.time), [60]);
  t += 15_200; c.message({ t: 'lap', lap: 2, time: 59, valid: true, net: {} }); await settle();       // at 4×: 59 s in 15.2 s
  assert.deepEqual(list().map(e => e.time), [59]);
  t += 29_600; c.message({ t: 'lap', lap: 3, time: 58.5, valid: true, net: {} }); await settle();     // at 2×
  assert.deepEqual(list().map(e => e.time), [58.5]);
  t += 10_000; c.message({ t: 'lap', lap: 4, time: 58, valid: true, net: {} }); await settle();       // faster than 4×: no
  assert.deepEqual(list().map(e => e.time), [58.5]);
  t += 15_200; c.message({ t: 'lap', lap: 5, time: 59, valid: true }); await settle();                // a driver's, as quick: no
  assert.deepEqual(list().map(e => [e.id, e.time]), [['tnn:local:u1', 58.5]]);
});

test('a room on a region: its seed to everyone, the cars\' states of that world alone passed on, no laps, no race without a route (#393)', () => {
  const { hub, connect, advance } = setup();
  const a = connect('a', 'Ann'), b = connect('b', 'Bob');
  a.message({ t: 'create', name: 'Out' });
  const id = a.last('room').room.id;
  assert.equal(a.last('room').room.region, null);
  b.message({ t: 'join', room: id });
  const st = (x, rg) => ({ t: 's', p: [x, 2, 3], q: [0, 0, 0, 1], v: 10, st: 0, sp: 4, prog: 0, lap: 0, ...(rg === undefined ? {} : { rg }) });
  a.message(st(1)); advance(LIMITS.tickMs);
  assert.equal(b.last('snap').cars[0][1], 1);
  b.message({ t: 'settings', region: 'abc12' });                      // not the host
  assert.equal(a.last('room').room.region, null);
  a.message({ t: 'settings', region: 'No Such Seed!' });              // not a seed: the map
  assert.equal(a.last('room').room.region, null);
  a.message(st(2));                                                   // (still to go out when the room changes world)
  a.message({ t: 'settings', region: 'abc12' });
  assert.equal(b.last('room').room.region, 'abc12');
  hub.tick();
  assert.equal(hub.roomList()[0].region, 'abc12');
  const snaps = b.all('snap').length;
  advance(LIMITS.tickMs);
  assert.equal(b.all('snap').length, snaps);                          // the map's last state is not the region's
  a.message(st(3)); a.message(st(4, 'zzzzz')); advance(LIMITS.tickMs);   // still on the map, on another region: dropped
  assert.equal(b.all('snap').length, snaps);
  a.message(st(41234.56, 'abc12')); advance(LIMITS.tickMs);
  assert.equal(b.last('snap').cars[0][1], 41234.56);                  // the region's own metres, to the centimetre
  // no laps, no race
  advance(60_000);
  a.message({ t: 'lap', lap: 1, time: 30, valid: true });
  assert.equal(hub.records.list(a.last('room').room.map.id, 'earth').length, 0);
  a.message({ t: 'start', force: true });
  assert.equal(a.last('error').code, 'no-route'); assert.equal(a.last('room').room.phase, 'lobby');   // (a race there needs a route)
  // another region, then the map again
  a.message({ t: 'settings', region: 'k9' });
  assert.equal(b.last('room').room.region, 'k9');
  a.message(st(5, 'abc12')); advance(LIMITS.tickMs);
  assert.equal(b.last('snap').cars[0][1], 41234.56);
  a.message({ t: 'settings', region: null });
  assert.equal(b.last('room').room.region, null);
  a.message(st(6, 'k9')); a.message(st(7)); advance(LIMITS.tickMs);
  assert.equal(b.last('snap').cars[0][1], 7);
  a.message({ t: 'settings', weather: 'rain' });                      // another setting leaves it where it is
  assert.equal(b.last('room').room.region, null);
});

test('a room opened on a region (#393)', () => {
  const { connect } = setup();
  const c = connect('c', 'Cy');
  c.message({ t: 'create', name: 'Far', region: 'road1' });
  assert.equal(c.last('room').room.region, 'road1');
});

test('a region\'s route: the host\'s, raced from A to B by the metres along it, its best times kept as records of their own with a run\'s path (#393)', async () => {
  const { hub, connect, advance, now } = setup();
  const a = connect('a', 'Ann'), b = connect('b', 'Bob');
  a.message({ t: 'create', name: 'Out', region: 'abc12' });
  const id = a.last('room').room.id;
  b.message({ t: 'join', room: id });
  const route = { a: 'T12', b: 'm40@1234', from: 'Haga', to: 'Haga – Groatad, km 1.2', len: 40000 };
  b.message({ t: 'settings', route });                                // not the host
  assert.equal(a.last('room').room.route, null);
  for (const bad of [{ a: 'T12', b: 'T12' }, { a: 'x', b: 'T1' }, { a: 'T12' }, 'T1>T2', { a: 'T12', b: '../etc@1' }]) {
    a.message({ t: 'settings', route: bad });
    assert.equal(a.last('room').room.route, null, JSON.stringify(bad));
  }
  a.message({ t: 'settings', route: { ...route, from: 'Haga\n<b>', len: 1e9, extra: 1 } });
  assert.deepEqual(b.last('room').room.route, { a: 'T12', b: 'm40@1234', from: 'Haga <b>', to: 'Haga – Groatad, km 1.2', len: 400000 });
  a.message({ t: 'settings', route });
  assert.deepEqual(b.last('room').room.route, route);
  hub.tick();
  assert.deepEqual(hub.roomList()[0].route, { from: 'Haga', to: 'Haga – Groatad, km 1.2', len: 40000 });
  // its best times: none yet, on a "map" of their own
  const key = 'region:abc12|T12|m40@1234';
  assert.deepEqual([b.last('records').map, b.last('records').v, b.last('records').ground, b.last('records').list.length], [key, 0, 'road', 0]);
  // a run from A to B outside races: a best time, with its path (a sample every 0.2 s)
  const trace = n => Buffer.alloc(n * 16).toString('base64');
  advance(200_000);
  b.message({ t: 'run', time: 180.3, valid: true, trace: trace(902) });
  assert.deepEqual(a.last('records').list.map(e => [e.id, e.time, e.ghost]), [['b', 180.3, true]]);
  assert.equal(hub.records.list(key, 'road').length, 1);
  advance(200_000);
  b.message({ t: 'run', time: 170, valid: true, trace: trace(1701) });   // a lap's path (every 0.1 s) is not a run's: kept without
  assert.deepEqual(a.last('records').list.map(e => [e.time, e.ghost]), [[170, false]]);
  advance(30_000);
  b.message({ t: 'run', time: 60, valid: true });                      // quicker than the time since the last: no
  assert.equal(a.last('records').list[0].time, 170);
  advance(200_000);
  a.message({ t: 'run', time: 150.25, valid: true, trace: trace(752) });
  a.message({ t: 'lap', lap: 1, time: 20, valid: true });              // no laps on a region
  assert.deepEqual(b.last('records').list.map(e => [e.id, e.time]), [['a', 150.25], ['b', 170]]);
  // the ghost: the best time's path, asked for
  b.message({ t: 'ghost', id: 'a', vehicle: a.last('room').room.players[0].vehicle });
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual([b.last('ghost').map, b.last('ghost').v, b.last('ghost').ground, b.last('ghost').time, b.last('ghost').trace], [key, 0, 'road', 150.25, trace(752)]);
  // a race: the grid, the standings by the metres, the finish; a run is no record while it is on
  b.message({ t: 'ready', ready: true });
  a.message({ t: 'start' });
  assert.equal(a.last('room').room.phase, 'countdown');
  advance(LIMITS.countdownMs);
  assert.equal(b.last('room').room.phase, 'racing');
  const st = (x, prog) => ({ t: 's', p: [x, 2, 3], q: [0, 0, 0, 1], v: 20, st: 0, sp: 4, prog, lap: 0, rg: 'abc12' });
  a.message(st(1, 3000)); b.message(st(2, 3400));
  for (let i = 0; i < 5; i++) advance(LIMITS.tickMs);
  assert.deepEqual(a.last('standings').standings.map(s => [s.id, s.prog, s.gap]), [['b', 3400, null], ['a', 3000, 400]]);
  advance(25 * 60_000);                                                // longer than a track's race may last: a 40 km route's may
  assert.equal(a.last('room').room.phase, 'racing');
  b.message({ t: 'run', time: 100, valid: true });
  assert.equal(hub.records.list(key, 'road')[0].time, 150.25);
  const t0 = (now() - (LIMITS.countdownMs + 5 * LIMITS.tickMs + 25 * 60_000)) ;
  b.message({ t: 'finish', time: (now() - t0 - LIMITS.countdownMs) / 1000, missed: 0 });
  a.message({ t: 'finish', time: (now() - t0 - LIMITS.countdownMs) / 1000 + 2, missed: 0 });
  assert.equal(a.last('room').room.phase, 'results');
  assert.deepEqual(a.last('room').room.results.map(r => r.id), ['b', 'a']);
  // another route: other best times; another region, or the track: no route
  a.message({ t: 'again' });
  a.message({ t: 'settings', route: { a: 'T3', b: 'T4', from: 'X', to: 'Y', len: 5000 } });
  assert.deepEqual([b.last('records').map, b.last('records').list.length], ['region:abc12|T3|T4', 0]);
  a.message({ t: 'settings', route: null });
  assert.equal(b.last('room').room.route, null);
  assert.deepEqual([b.last('records').map, b.last('records').list.length], ['region:abc12', 0]);
  a.message({ t: 'settings', route });
  a.message({ t: 'settings', region: 'k9' });
  assert.deepEqual([b.last('room').room.region, b.last('room').room.route], ['k9', null]);
  a.message({ t: 'settings', region: 'abc12', route });                // (both at once)
  assert.deepEqual(b.last('room').room.route, route);
  a.message({ t: 'settings', region: '@cluj' });                       // a real place, by its name
  assert.deepEqual([b.last('room').room.region, b.last('room').room.route], ['@cluj', null]);
  a.message({ t: 'settings', route: { a: 'T3', b: 'mw_12-a@400', from: 'X', to: 'Y', len: 9000 } });
  assert.equal(b.last('records').map, 'region:@cluj|T3|mw_12-a@400');
  a.message({ t: 'settings', region: '@Cluj!' });                      // not one: the track
  assert.equal(b.last('room').room.region, null);
  a.message({ t: 'settings', region: 'abc12', route });
  a.message({ t: 'settings', region: null });
  assert.equal(b.last('room').room.route, null);
  a.message({ t: 'settings', route });                                 // no route on a track
  assert.equal(b.last('room').room.route, null);
  assert.equal(b.last('records').map, a.last('room').room.map.id);
});

test('the real places a room\'s region can be are the sim\'s (#393)', async () => {
  const { readFileSync } = await import('node:fs');
  const { REGION_PLACES } = await import('../lib/race/shared.mjs');
  const m = /const REG_PLACES = (\[.*?\]);/s.exec(readFileSync(new URL('../scripts/patches/region-block.js', import.meta.url), 'utf8'));
  assert.deepEqual(REGION_PLACES.map(p => [p.key, p.name]), new Function(`return ${m[1]}`)().map(p => [p.name, p.title]));
});
