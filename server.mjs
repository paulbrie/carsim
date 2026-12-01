// One Node process for Railway (or anywhere): the Next.js app, the race WebSocket at /ws,
// and a health check at /api/health, all on $PORT.
//   npm run dev     development (Next dev server, HMR)
//   npm start       production (after npm run build)
import { watchFile } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import next from 'next';
import nextEnv from '@next/env';
import { WebSocketServer } from 'ws';
import { RaceHub } from './lib/race/hub.mjs';
import { LIMITS } from './lib/race/shared.mjs';
import { verifyTicket } from './lib/race/ticket.mjs';
import { mapStore } from './lib/maps/store.mjs';
import { MapIndex } from './lib/maps/live.mjs';
import { seedMaps } from './lib/maps/seed.mjs';
import { autopilotStore } from './lib/autopilots/store.mjs';
import { recordStore } from './lib/race/records.mjs';
import { chatStore } from './lib/race/chat.mjs';
import { closeDb, getDb, pingDb } from './lib/db/index.mjs';
import { migrate } from './lib/db/migrate.mjs';
import { importFiles } from './lib/db/import-files.mjs';

const dev = process.env.NODE_ENV !== 'production';
nextEnv.loadEnvConfig(process.cwd(), dev);        // .env*, as next dev / next start would, before reading AUTH_SECRET
const port = Number(process.env.PORT) || 7001;
// not $HOSTNAME: containers set it to their own name
const hostname = process.env.HOST || '0.0.0.0';
const base = (process.env.BASE_PATH || '').replace(/\/+$/, '');   // e.g. /projects/carsim, see next.config.ts
const secret = process.env.AUTH_SECRET;
// Without it every page that asks who is signed in fails (Auth.js "MissingSecret", a 500) and the race server refuses
// everyone: in production, don't start (on Railway the failed health check keeps the deploy before running, #319).
if (!secret && !dev) {
  console.error('[carsim] AUTH_SECRET is not set: add it to the service\'s variables (openssl rand -base64 32; README: Deploy on Railway)');
  process.exit(1);
}
if (!secret) console.warn('[carsim] AUTH_SECRET is not set: sign-in and the race server will refuse everyone');

// The database first (ticket #318): the maps, the best laps and the saved autopilots live in Postgres. Bring it up to
// the migrations, read the files of before it once (lib/db/import-files.mjs), then what the race server answers from
// memory: the best laps, the chat's main room (#325), and the list of the maps, which follows every change.
let records, maps, chat;
try {
  const db = getDb();
  await migrate(db);
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  const added = await importFiles(db, dataDir);
  if (added) console.log(`[carsim] imported from ${dataDir}: ${added.maps} maps, ${added.records} best laps (${added.ghosts} with a ghost), ${added.autopilots} autopilots`);
  // the maps in git (scripts/maps/*.json), each added once to a database that has no map of its name (#371,
  // lib/maps/seed.mjs): how a map made on the dev box reaches production. Never a reason not to start.
  try { const seeded = await seedMaps(db); if (seeded.length) console.log(`[carsim] maps added from scripts/maps: ${seeded.map(m => m.id).join(', ')}`); }
  catch (e) { console.warn(`[carsim] the maps in scripts/maps were not added: ${e?.message ?? e}`); }
  records = await recordStore().load();
  chat = await chatStore().load();
  maps = await new MapIndex(mapStore()).watch();
} catch (e) {
  console.error(`[carsim] the database is not ready: ${e?.message ?? e}`);
  process.exit(1);
}

// Next fetches pages of its own from this process (the page a server action redirects to, e.g. sign-out's "/"). `next start`
// tells it where (__NEXT_PRIVATE_ORIGIN); a custom server must, or Next takes the request's x-forwarded-proto, and behind
// Railway's TLS proxy speaks https to this plain-http port: "failed to get redirect response ... wrong version number" (#319).
const self = hostname === '0.0.0.0' || hostname === '::' ? '127.0.0.1' : hostname.includes(':') ? `[${hostname}]` : hostname;
process.env.__NEXT_PRIVATE_ORIGIN ??= `http://${self}:${port}`;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();
const nextUpgrade = app.getUpgradeHandler();

// a network's lap (#333) is named and credited as its saved autopilot is
const autopilots = autopilotStore();
const nets = { info: async id => { const a = await autopilots.get(id); return a && { name: a.name, owner: a.owner, ownerName: a.ownerName, weights: a.weights, h: a.h }; } };
const hub = new RaceHub({ maps, records, chat, nets });
const started = Date.now();
// In development the lists of cars, grounds and weathers are read again when shared.mjs changes: this process
// outlives many edits, and a car added since it started was one the lobby showed and a room ignored (#313).
// (Polled: an editor or git replaces the file, which loses a watch on it. Other changes there, and to the hub
// itself, still need a restart.)
if (dev) {
  const sharedUrl = new URL('./lib/race/shared.mjs', import.meta.url);
  watchFile(fileURLToPath(sharedUrl), { interval: 2000 }, async now => {
    if (!now.mtimeMs) return;                                  // gone for a moment (a checkout)
    try {
      const m = await import(`${sharedUrl.href}?v=${now.mtimeMs}`);
      hub.setLists({ vehicles: m.VEHICLE_KEYS, grounds: m.GROUND_KEYS, weathers: m.WEATHER_KEYS });
      console.log(`[carsim] shared.mjs changed: ${hub.lists.vehicles.length} cars, ${hub.lists.grounds.length} grounds, ${hub.lists.weathers.length} weathers`);
    } catch (e) { console.warn('[carsim] shared.mjs changed but could not be read again:', e?.message ?? e); }
  });
}
// maxPayload: a best lap's path (#310) is the biggest message
const wss = new WebSocketServer({ noServer: true, maxPayload: 80 * 1024, perMessageDeflate: false });

// The sim's page is not a page of its own: only race rooms and the map editor show it, in a frame. Opened in the
// browser's window (Sec-Fetch-Dest: document) it goes to the lobby; the page checks it is in a frame too (a proxy
// that drops the header must not break the rooms, so only an explicit 'document' is turned away here).
const simPages = new Set([`${base}/sim`, `${base}/sim/`, `${base}/sim/index.html`]);
const server = createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (simPages.has(path)) {
    if (req.headers['sec-fetch-dest'] === 'document') {
      res.writeHead(302, { location: `${base}/lobby`, 'cache-control': 'no-store', vary: 'Sec-Fetch-Dest' });
      res.end();
      return;
    }
    res.setHeader('vary', 'Sec-Fetch-Dest');
  }
  if (req.url === `${base}/api/health`) {
    // (200 with db: false when the database is away: the process is up, and Railway's check is of the process)
    pingDb().then(db => {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, uptime: Math.round((Date.now() - started) / 1000), rooms: hub.rooms.size, clients: hub.clients.size, db }));
    });
    return;
  }
  handle(req, res);
});

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', 'http://x');
  if (url.pathname !== `${base}/ws`) return nextUpgrade(req, socket, head);   // Next's own (HMR in dev)
  // same-origin pages only (the ticket is the real check; this stops other sites riding on one)
  const origin = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host && new URL(origin).host !== String(host).split(',')[0].trim()) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
  const user = verifyTicket(url.searchParams.get('ticket'), secret);
  if (!user) { socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const client = hub.connect(user, msg => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); });
    ws.on('message', data => {
      let msg; try { msg = JSON.parse(String(data)); } catch { return; }
      client.message(msg);
    });
    ws.on('close', () => client.close());
    ws.on('error', () => client.close());
  });
});

// race clock and position relay
const tick = setInterval(() => hub.tick(), LIMITS.tickMs);
// keep connections alive through proxies (Railway's edge drops idle ones) and drop dead ones
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
}, 25_000);

server.listen(port, hostname, () => console.log(`[carsim] ${dev ? 'dev' : 'production'} on http://${hostname}:${port}${base}`));

// Railway sends SIGTERM on redeploy: tell the browsers to reconnect, then exit
let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => {
  if (stopping) return; stopping = true;
  clearInterval(tick); clearInterval(heartbeat);
  setTimeout(() => process.exit(0), 5000).unref();
  for (const ws of wss.clients) ws.close(1012, 'server restarting');
  // the best laps and chat messages still on their way to the database, then the requests under way, then the pool
  await Promise.allSettled([records.flush(), chat.flush(), maps.stop()]);
  server.close(async () => { await closeDb().catch(() => { }); process.exit(0); });
});
