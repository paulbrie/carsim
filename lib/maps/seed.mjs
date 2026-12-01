// The maps in git reach a server's database by themselves (#371): scripts/maps/*.json, courses as the editor's Export
// course writes them, each added once to a database that has no map of its name. The server does it before it
// listens (server.mjs), so a map made on the dev box gets to production with its file: commit it, the deploy does
// the rest. Named after the file (serpentine.json: Serpentine), as scripts/maps/add.mjs names them.
// Once: what became of each file is noted (app_meta: maps_seeded), so a map the super admin deletes or renames
// afterwards does not come back at the next start, and a file that changes later is not saved over its map (the map's
// best laps would become an earlier layout's): `node scripts/maps/add.mjs <file> --replace` is for that, by hand.
// A map of that name, or with the id that name would get, is left as it is. A file that can't be read as a course
// is skipped with a warning and not noted: it is read again at the next start.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import { appMeta } from '../db/schema.mjs';
import { MapStore, cleanCourse, cleanName, slug } from './store.mjs';

export const MAPS_DIR = fileURLToPath(new URL('../../scripts/maps', import.meta.url));
const MARK = 'maps_seeded';
const LOCK = 371_000_001;      // any number of our own (two processes starting together: one after the other)

/** The name of the map a course file makes: its own, words capitalised (two-bridges.json: Two Bridges). */
export const mapNameOf = file => path.basename(file, '.json').replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/**
 * @param {{ pool: import('pg').Pool, q: any }} db
 * @param {string} dir the course files (scripts/maps)
 * @returns the maps added: [{ file, id, name }]
 */
export async function seedMaps(db, dir = MAPS_DIR, { now = Date.now } = {}) {
  let files;
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort(); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return []; }
  if (!files.length) return [];
  return db.q.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK})`);
    const [row] = await tx.select().from(appMeta).where(eq(appMeta.key, MARK));
    const seen = { ...(row?.value || {}) }, todo = files.filter(f => !seen[f]);
    if (!todo.length) return [];
    const store = new MapStore({ q: tx, pool: db.pool }, { now }), have = await store.list(), added = [];
    for (const f of todo) {
      let name, course;
      try { name = cleanName(mapNameOf(f)); course = cleanCourse(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); }
      catch (e) { console.warn(`[maps] ${path.join(dir, f)} is not a course (${e.message}): left out`); continue; }
      // (looked for first: an insert that fails on a taken id would end this transaction)
      const had = have.find(m => m.name.toLowerCase() === name.toLowerCase() || m.id === slug(name));
      if (had) { seen[f] = { at: now(), id: had.id, there: true }; continue; }
      const m = await store.create({ name, course, by: 'scripts/maps' });
      have.push({ id: m.id, name: m.name });
      seen[f] = { at: now(), id: m.id };
      added.push({ file: f, id: m.id, name: m.name });
    }
    const mark = { key: MARK, value: seen, at: new Date(now()) };
    await tx.insert(appMeta).values(mark).onConflictDoUpdate({ target: appMeta.key, set: { value: mark.value, at: mark.at } });
    return added;
  });
}
