// What the public pages show (ticket #320): humans against tiny neural networks, from what the server already
// keeps. A track is a map; a human's lap is a best lap (table records, set in a race room); a network's lap is the
// best lap of a saved autopilot (table autopilots: its exam lap, as its browser timed it), or a best lap a network
// drove in a race room (a record with net, #333: named and credited as it was then, saved or not). A network says which
// course it was trained on by the sim's course key (courseKey in public/sim/engine.js), a hash of the course's
// shape: the same hash of a map's course tells which map that is, as it is laid out now.
// Read-only, and kept for a few seconds: the home page asks on every visit.
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.mjs';
import { agents, autopilots, maps, records } from '../db/schema.mjs';
import { DEFAULT_MAP_ID, DEFAULT_MAP_NAME, DEFAULT_WP } from '../maps/store.mjs';
import { VEHICLE_KEYS } from '../race/shared.mjs';

export const DEFAULT_TRACK = { id: DEFAULT_MAP_ID, name: DEFAULT_MAP_NAME };

/** The sim's courseKey() of a course (null: its own figure-8). Keep in step with engine.js. */
export function courseKey(course) {
  const C = course ?? { wp: DEFAULT_WP };
  let h = 2166136261;
  const s = JSON.stringify(C.wp) + (C.bank ? 'b' + C.bank : '') + (C.level ? 'l' + C.level : '') + (C.grade ? 'g' + C.grade : '')
    + (C.even?.length ? 'e' + JSON.stringify(C.even) : '') + (C.bridges?.length || C.noBridge?.length ? JSON.stringify([C.bridges ?? [], C.noBridge ?? []]) : '');
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

/** A closed course's length in metres, along the straight lines between its waypoints (a little short of the road's). */
export function courseLength(wp) {
  let d = 0;
  for (let i = 0; i < wp.length; i++) { const a = wp[i], b = wp[(i + 1) % wp.length]; d += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return d;
}

const GROUNDS = ['road', 'earth'];                    // (no sand since #373: its laps stay in the table, off the boards)
const TTL_MS = 10_000;

const SHOWCASE_VERSION = 4;
export class Showcase {
  version = SHOWCASE_VERSION;
  /** @param {{ q: any }} db */
  constructor(db, { now = Date.now, ttlMs = TTL_MS } = {}) { this.db = db; this.now = now; this.ttlMs = ttlMs; this.cache = null; }

  /** Every track: its id and name, its course key, its waypoints (to draw it), the grounds' shape that matters here. */
  async tracks() {
    const rows = await this.db.q.select({
      id: maps.id, name: maps.name, updatedAt: maps.updatedAt,
      // the course without its terrain strokes: they are most of it, and nothing here needs them
      course: sql`${maps.course} - 'ops'`,
    }).from(maps);
    const out = rows.map(r => ({ id: r.id, name: r.name, v: r.updatedAt.getTime(), key: courseKey(r.course), wp: r.course?.wp ?? DEFAULT_WP, bridges: r.course?.bridges?.length ?? 0, length: Math.round(courseLength(r.course?.wp ?? DEFAULT_WP)) }));
    if (!out.some(t => t.id === DEFAULT_TRACK.id)) out.push({ ...DEFAULT_TRACK, v: 0, key: courseKey(null), wp: DEFAULT_WP, bridges: 0, length: Math.round(courseLength(DEFAULT_WP)) });
    return out.sort((a, b) => a.length - b.length || a.name.localeCompare(b.name));
  }

  /**
   * Every saved network, newest first, with the weights it drives with (w: its best; null when asked without).
   * agent: an agent sent it in (lib/agents: its owner is `agent:<id>`), ownerName then the agent's name as it is now and
   * agentOwner whoever claimed the agent (null: nobody yet). timed: its best lap is the server's own timing (its exam).
   */
  async networks({ weights = true } = {}) {
    const who = new Map((await this.db.q.select({ id: agents.id, name: agents.name, ownerName: agents.ownerName }).from(agents)).map(a => ['agent:' + a.id, a]));
    const rows = await this.db.q.select({
      id: autopilots.id, name: autopilots.name, owner: autopilots.owner, ownerName: autopilots.ownerName, savedAt: autopilots.savedAt,
      t: weights ? sql`${autopilots.training} - 'adam' - 'hist' - 'pastHist'` : sql`${autopilots.training} - 'adam' - 'hist' - 'pastHist' - 'w' - 'best'`,
    }).from(autopilots).orderBy(desc(autopilots.savedAt));
    return rows.map(({ t, owner, ...r }) => ({
      id: r.id, name: r.name, ownerName: who.get(owner)?.name ?? r.ownerName, savedAt: r.savedAt.getTime(),
      agent: owner.startsWith('agent:'), agentOwner: who.get(owner)?.ownerName ?? null, timed: !!t.exam,
      vehicle: String(t.vehicle ?? ''), course: String(t.course ?? ''), ground: String(t.ground ?? '').toLowerCase(),
      h: Number(t.h) || 0, inputs: Array.isArray(t.inputs) ? t.inputs : [], handbrake: !!t.handbrake, noBrake: !!t.noBrake, keyPedals: !!t.keyPedals, keySteering: !!t.keySteering,
      weights: Number(t.weights) || 0, gen: Number(t.gen) || 0, bestLap: typeof t.bestLap === 'number' ? t.bestLap : null,
      w: weights ? (Array.isArray(t.best) ? t.best : Array.isArray(t.w) ? t.w : null) : null,
      // the circuits it was trained on before the one it was saved on (#351): which, how long, its best lap there
      past: (Array.isArray(t.past) ? t.past : []).map(p => ({ course: String(p?.course ?? ''), trackName: typeof p?.track === 'string' ? p.track : null, ground: String(p?.ground ?? '').toLowerCase(),
        vehicle: String(p?.vehicle ?? ''), from: Number(p?.from) || 0, to: Number(p?.to) || 0, bestLap: typeof p?.bestLap === 'number' ? p.bestLap : null })),
    }));
  }

  /** Every best lap set in a race room (a network's has net, #333), with the map version it was set on. */
  async laps() {
    const rows = await this.db.q.select({
      map: records.map, ground: records.ground, vehicle: records.vehicle, id: records.driverId, name: records.driverName, image: records.driverImage,
      mv: records.mapVersion, time: records.time, at: records.setAt, net: records.net,
      ghost: sql`${records.trace} is not null`.mapWith(Boolean),
    }).from(records);
    return rows.map(r => ({ ...r, at: r.at.getTime(), net: r.net && typeof r.net === 'object' ? r.net : null }));
  }

  /**
   * The scoreboard: for each track and ground with a lap on it, car by car, the best human lap and the best
   * network lap on the track as it is now; and the networks, each with the track it was trained on (or none: a
   * course of its maker's own, or a layout since changed).
   */
  async board() {
    if (this.cache && this.now() - this.cache.at < this.ttlMs) return this.cache.value;
    // (#377) a car that is no longer in the sim: its laps and its networks stay in the tables, off the boards and the lists
    const [tracks, nets, laps] = await Promise.all([this.tracks(), this.networks().then(a => a.filter(n => VEHICLE_KEYS.includes(n.vehicle))), this.laps().then(a => a.filter(l => VEHICLE_KEYS.includes(l.vehicle)))]);
    const byKey = new Map(tracks.map(t => [t.key, t]));
    const networks = nets.map(n => ({ ...n, track: byKey.get(n.course)?.id ?? null, past: n.past.map(p => ({ ...p, track: byKey.get(p.course)?.id ?? null })) }));
    const boards = [];
    for (const t of tracks) for (const ground of GROUNDS) {
      const here = laps.filter(l => l.map === t.id && l.ground === ground && l.mv === t.v);
      const humans = here.filter(l => !l.net);
      // a network's: its exam lap, and its laps in the rooms (the one saved now, if it still is, or as it was then)
      const tnns = networks.filter(n => n.track === t.id && n.ground === ground && n.bestLap != null)
        .map(n => ({ vehicle: n.vehicle, lap: { id: n.id, name: n.name, ownerName: n.ownerName, time: n.bestLap, weights: n.weights, h: n.h, gen: n.gen, saved: true, room: false, agent: n.agent, timed: n.timed } }));
      for (const l of here) if (l.net) {
        const n = l.net.autopilot ? nets.find(q => q.id === l.net.autopilot) : null;
        tnns.push({ vehicle: l.vehicle, lap: n ? { id: n.id, name: n.name, ownerName: n.ownerName, time: l.time, weights: n.weights, h: n.h, gen: n.gen, saved: true, room: true, agent: n.agent, timed: false }
          : { id: l.id, name: l.net.name, ownerName: l.net.creator, time: l.time, weights: l.net.weights, h: l.net.h, gen: null, saved: false, room: true, agent: false, timed: false } });
      }
      if (!humans.length && !tnns.length) continue;
      const cars = new Map();
      const row = v => { let r = cars.get(v); if (!r) cars.set(v, r = { vehicle: v, human: null, tnn: null }); return r; };
      for (const l of humans) { const r = row(l.vehicle); if (!r.human || l.time < r.human.time) r.human = { id: l.id, name: l.name, image: l.image, time: l.time, at: l.at, ghost: !!l.ghost }; }
      for (const { vehicle, lap } of tnns) { const r = row(vehicle); if (!r.tnn || lap.time < r.tnn.time) r.tnn = lap; }
      const best = r => Math.min(r.human?.time ?? Infinity, r.tnn?.time ?? Infinity);
      const rows = [...cars.values()].sort((a, b) => best(a) - best(b));
      const top = k => rows.filter(r => r[k]).sort((a, b) => a[k].time - b[k].time)[0];
      const h = top('human'), n = top('tnn');
      boards.push({
        track: t.id, ground, rows,
        human: h ? { ...h.human, vehicle: h.vehicle } : null, tnn: n ? { ...n.tnn, vehicle: n.vehicle } : null,
        // the closest fight: the cars both have driven, the smallest gap first
        duels: rows.filter(r => r.human && r.tnn).map(r => ({ vehicle: r.vehicle, human: r.human, tnn: r.tnn, gap: r.tnn.time - r.human.time })).sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap)),
      });
    }
    const value = { tracks, boards, networks, at: this.now() };
    this.cache = { at: this.now(), value };
    return value;
  }

  /** the board is read again at the next ask (a network was just saved or removed) */
  forget() { this.cache = null; }

  /** A best lap's path (its ghost, the race rooms' GHOST trace), on the map as it is laid out now (mv): null without one. */
  async trace(map, ground, vehicle, driverId, mv) {
    const [r] = await this.db.q.select({ trace: records.trace }).from(records)
      .where(and(eq(records.map, map), eq(records.ground, ground), eq(records.vehicle, vehicle), eq(records.driverId, driverId), eq(records.mapVersion, mv)));
    return r?.trace ?? null;
  }
}

/** The app's, on the app's database: one for the process, so its few seconds of memory are shared. */
export function showcase() {
  // (a copy of an older version, kept on globalThis by the dev server's reloads, is replaced: it lacks what the pages now ask)
  const s = globalThis.__carsimShowcase;
  return s?.version === SHOWCASE_VERSION ? s : (globalThis.__carsimShowcase = new Showcase(getDb()));
}
