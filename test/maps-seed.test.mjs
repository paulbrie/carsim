// The maps in git reach a database by themselves (#371, lib/maps/seed.mjs): each file once, nothing overwritten.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MapStore, cleanCourse, DEFAULT_MAP_ID } from '../lib/maps/store.mjs';
import { seedMaps, mapNameOf, MAPS_DIR } from '../lib/maps/seed.mjs';
import { testDb } from './db.mjs';

const T = await testDb();
beforeEach(() => T.reset());
after(() => T.drop());
const course = (n = 5, bank = 8) => ({ wp: Array.from({ length: n }, (_, i) => [Math.round(Math.cos(i) * 80), Math.round(Math.sin(i) * 80)]), bank });
const tmp = files => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'carsim-seed-')); for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), typeof c === 'string' ? c : JSON.stringify(c)); return d; };
const ids = async s => (await s.list()).map(m => m.id);

test('the maps of scripts/maps go into a database that lacks them, under their names, and only once', async () => {
  const s = new MapStore(T.db);
  await s.update(DEFAULT_MAP_ID, { course: course(7) });                // (as production was: the figure-8 edited, a map of its own)
  await s.create({ name: '2 bridges', course: course(9) });
  const files = fs.readdirSync(MAPS_DIR).filter(f => f.endsWith('.json')).sort();
  assert.ok(files.includes('sprint.json') && files.includes('endurance.json') && files.includes('serpentine.json') && files.includes('trefoil.json'));
  const added = await seedMaps(T.db);
  assert.deepEqual(added.map(m => m.file), files);
  assert.deepEqual(added.map(m => m.id), files.map(f => f.slice(0, -5)));   // the ids the dev box's maps have: laps and duels go by them
  for (const f of files) {
    const m = await s.get(f.slice(0, -5));
    assert.equal(m.name, mapNameOf(f));
    assert.deepEqual(m.course, cleanCourse(JSON.parse(fs.readFileSync(path.join(MAPS_DIR, f), 'utf8'))));
  }
  assert.equal((await s.get(DEFAULT_MAP_ID)).course.wp.length, 7);     // what was there is as it was
  assert.equal((await s.get('2-bridges')).course.wp.length, 9);
  assert.deepEqual(await seedMaps(T.db), []);
  assert.equal((await s.list()).length, files.length + 2);
});

test('a map deleted or renamed afterwards does not come back; a file added later goes in', async () => {
  const s = new MapStore(T.db), dir = tmp({ 'oval.json': course(5), 'long-loop.json': course(6) });
  assert.deepEqual((await seedMaps(T.db, dir)).map(m => [m.file, m.id, m.name]), [['long-loop.json', 'long-loop', 'Long Loop'], ['oval.json', 'oval', 'Oval']]);
  await s.delete('oval');
  await s.update('long-loop', { name: 'The long one' });
  assert.deepEqual(await seedMaps(T.db, dir), []);
  assert.deepEqual(await ids(s), [DEFAULT_MAP_ID, 'long-loop']);
  fs.writeFileSync(path.join(dir, 'oval.json'), JSON.stringify(course(9)));      // a file that changes is not saved over anything
  fs.writeFileSync(path.join(dir, 'kart.json'), JSON.stringify(course(4)));
  assert.deepEqual((await seedMaps(T.db, dir)).map(m => m.id), ['kart']);
  assert.deepEqual(await ids(s), [DEFAULT_MAP_ID, 'kart', 'long-loop']);
});

test('a map of that name already there is left as it is; a file that is no course is left out and read again', async () => {
  const s = new MapStore(T.db);
  const mine = await s.create({ name: 'oval', course: course(12, 3) });           // the super admin's own, in other letters
  const dir = tmp({ 'oval.json': course(5), 'broken.json': '{"wp": [[1, 2]', 'empty.json': { wp: [] }, 'ring.json': course(6), 'notes.txt': 'not a map' });
  assert.deepEqual((await seedMaps(T.db, dir)).map(m => m.id), ['ring']);
  assert.deepEqual([(await s.get('oval')).course.wp.length, (await s.get('oval')).updatedAt], [12, mine.updatedAt]);
  fs.writeFileSync(path.join(dir, 'broken.json'), JSON.stringify(course(4)));     // mended: it goes in at the next start
  assert.deepEqual((await seedMaps(T.db, dir)).map(m => m.id), ['broken']);
  assert.deepEqual(await ids(s), [DEFAULT_MAP_ID, 'broken', 'oval', 'ring']);
  assert.deepEqual(await seedMaps(T.db, path.join(dir, 'none')), []);            // no such folder: nothing to do
});
