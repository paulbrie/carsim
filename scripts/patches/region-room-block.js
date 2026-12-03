// ---------- a region in a race room (#393): the room's region, driven together ----------
// A room is on a map or on a region (the hub's room.region, a seed: ?region= when the page loads the sim, `region {seed}`
// after). On a region every sim builds it from the seed (regStart), and its car goes to the room in the region's own
// metres (the world's origin added: END.ox / END.oz), marked with the seed (`rg`: the hub drops a state of another
// world). The others' states are kept as they come (pe.buf: the region's metres) and drawn where that is in our
// world, when it is within it (mpNear); the minimap and the card have them at any distance. A driver's own endless
// road or region, in a room on a map, stays apart as before (mpHere: nothing sent, nobody shown).
const MP_SEED = /^(@[a-z0-9-]{1,24}|[a-z0-9]{1,12})$/;                // a region's seed, or a real place's name ('@cluj')
MP.region = MP.on && MP_SEED.test(MPQ.get('region') || '') ? MPQ.get('region') : null;
MP.spawn = Math.max(0, Math.floor(+MPQ.get('spawn') || 0)) % 8;
// is this sim in the room's world: on its region, or (a room on a map) not off on a road or a region of its own
function mpHere() { return MP.region ? !!END.reg && REG.seed === MP.region : !END.on; }
// a car's latest state is inside our world (a region's: the 400 m around us)
function mpNear(B) {
  if (!END.on) return true;
  const S = B[B.length - 1]; return !!S && Math.abs(S.p[0] - END.ox) < HALF - 12 && Math.abs(S.p[2] - END.oz) < HALF - 12;
}
// our car's place as the room has it: the world's own metres
function mpWorldPos() { const p = car.pos.toArray(); if (END.on) { p[0] += END.ox; p[2] += END.oz; } return p; }
// the room goes onto a region, another one, or back to its map (seed null): the others' states were another world's
function mpRegion(seed) {
  seed = typeof seed === 'string' && MP_SEED.test(seed) ? seed : null;
  if (seed === MP.region && (!seed || REG.busy || (END.reg && REG.seed === seed))) return;
  MP.region = seed;
  for (const pe of MP.peers.values()) pe.buf.length = 0;
  if (seed) regStart(seed, true);
  else if (END.on) mpGrid(MP.spawn);                                    // (back on the room's track: each on a place of the grid, not all on one)
}
// where a driver starts in the room's region: the region's start, each 9 m ahead of the one before (as they came in)
function mpRegSpot() {
  const st = REG.R.start; if (!MP.region || !MP.spawn) return st;
  const F = REG.R.fine(st.e);
  return { ...st, i: clamp(st.i + st.dir * MP.spawn * 9 / F.ds, 2, F.n - 3) };
}
// onto the road behind another driver (the room's panel: Go to), the world built there
function mpGoto(id) {
  const pe = MP.peers.get(id), S = pe && pe.buf[pe.buf.length - 1];
  if (!MP.region || !mpHere() || mpRaceLock()) return;
  if (!S) { flash('That driver is not on the road yet', '#ffd88a', 2); return; }   // (their last place, however old: a tab in the background says nothing)
  const R = REG.R, nr = R.nearest(S.p[0], S.p[2], 300);
  if (!nr) { flash(`${pe.name} is far from any road`, '#ffd88a', 2); return; }
  const F = R.fine(nr.e), i0 = clamp(Math.round(nr.i), 1, F.n - 2), gap = Math.max(1, Math.round(12 / F.ds));
  mpV.set(0, 0, 1).applyQuaternion(mpQa.fromArray(S.q));
  const dir = (F.X[i0 + 1] - F.X[i0 - 1]) * mpV.x + (F.Z[i0 + 1] - F.Z[i0 - 1]) * mpV.z >= 0 ? 1 : -1;
  let i = i0 - dir * gap; if (i < 1 || i > F.n - 2) i = i0 + dir * gap;   // (the road ends behind them: ahead of them then)
  if (AI.drive) { AI.drive = false; aiShow(); }
  if (REG.rt && !REG.rt.done && REG.rt.t0 != null) REG.rt.reset = true;   // (a route's run: no record with a jump, as with R)
  repairAll(); clearSkids(); clearParticles();
  regJump({ e: nr.e, i: clamp(i, 1, F.n - 2), dir });
  flash(`With ${pe.name}`, '#fff', 1.5);
}
// the region's minimap: the others, at the edge when they are further than it shows
function mpRegMap() {
  if (!MP.on || !mpHere()) return;
  const c = mapCtx, W = mapCv.width, Hh = mapCv.height, now = performance.now(), [cx, cy] = mapXY(car.pos.x, car.pos.z), m = 14;
  for (const pe of MP.peers.values()) {
    const S = pe.buf[pe.buf.length - 1]; if (!S || now - pe.rx > PEER_STALE) continue;
    let [x, y] = mapXY(S.p[0] - END.ox, S.p[2] - END.oz);
    const dx = x - cx, dy = y - cy, k = Math.min(1, (W / 2 - m) / (Math.abs(dx) || 1), (Hh / 2 - m) / (Math.abs(dy) || 1));
    x = cx + dx * k; y = cy + dy * k;
    c.fillStyle = hexOf(pe.col) != null ? pe.col : '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.globalAlpha = k < 1 ? 0.8 : 1;
    c.beginPath(); c.arc(x, y, k < 1 ? 5.5 : 7.5, 0, TAU); c.fill(); c.stroke(); c.globalAlpha = 1;
  }
}
// the card's opened part in a room: the other drivers and how far each is, the nearest first (the distance in a field
// as wide as its widest, #368)
function mpRegRows() {
  if (!MP.region || !mpHere()) return '';
  const now = performance.now(), L = [];
  for (const pe of MP.peers.values()) { const S = pe.buf[pe.buf.length - 1]; if (S && now - pe.rx < PEER_STALE) L.push([Math.hypot(S.p[0] - END.ox - car.pos.x, S.p[2] - END.oz - car.pos.z), pe]); }
  if (!L.length) return '<div style="font-size:11px;opacity:.7;margin-top:4px">nobody else on the road yet</div>';
  L.sort((a, b) => a[0] - b[0]);
  return L.map(([d, pe]) => `<div class="row" style="font-size:12px"><span style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span style="color:${hexOf(pe.col) != null ? pe.col : '#fff'}">●</span> ${mpEsc(pe.name)}</span>`
    + `<span style="white-space:pre">${(d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m').padStart(8)}</span></div>`).join('');
}

// ---------- races on a route, in a room on a region (#393) ----------
// The room's route (the hub's room.route: A and B as R.pointKey writes them, set by the host from the region's map, F)
// is planned in every sim (R.route gives the same legs everywhere): MP.route { a, b }, MP.plan (rtReady's). A race is
// from A to B: the grid at A (two columns, each row 9 m ahead of the one before: the host first), held till green, the
// route driven as routes are (the stretch, the turns, a new way from wherever the car left it), the standings by the
// metres left to B (mpRegProg), the finish B (the time from green). A race is no record: the grid is ahead of A.
// The route's best times are the room's (the hub's records, `region:<seed>|<A>|<B>`): a run from A outside races that
// counts as #390 says goes to them with its path (`run`; the path every 0.2 s: the first point from A, then steps, as a
// trace's int16s), and the chosen one is the ghost, drawn where it was in the region.
Object.assign(MP, { route: null, plan: null, host: false, gridRace: -1, progLast: 0 });
const mpRacing = () => MP.on && MP.phase === 'racing' && !MP.finished && !MP.spectator;
// a race under way for this car (on the grid or racing): the route is the room's, nothing else may move the car
const mpRaceLock = () => MP.on && !!MP.region && (MP.hold || mpRacing());
const mpRouteKey = () => MP.region && MP.route ? `region:${MP.region}|${MP.route.a}|${MP.route.b}` : null;
// the room's route as the page says it (null: none), and whether we host
function mpRoute(ro, host) {
  MP.host = !!host;
  const ok = k => typeof k === 'string' && /^(T\d{1,5}|[A-Za-z][\w-]{0,31}@\d{1,6})$/.test(k);
  const next = ro && ok(ro.a) && ok(ro.b) ? { a: ro.a, b: ro.b } : null, was = MP.route;
  if ((next ? next.a + '|' + next.b : '') === (was ? was.a + '|' + was.b : '')) return;
  MP.route = next; MP.plan = null; mpPlan();
  if (MP.plan) flash(`The room has a route to race: ${endKm(MP.plan.L)}`, '#9cc4ff', 3);   // (which: the card, the map)
  else if (!next && was && mpHere()) flash('The room has no route now', '#fff', 2);
}
// the room's route planned on the region as it is here (again once the region is built), and a race waiting for it
function mpPlan() {
  MP.plan = null;
  if (MP.route && mpHere()) {
    const R = REG.R, A = R.parsePoint?.(MP.route.a), B = R.parsePoint?.(MP.route.b), ro = A && B && R.route ? R.route(A, B) : null;   // (a region with no planner: no route)
    if (ro) MP.plan = rtReady(ro);
  }
  if (MP.plan && mpRaceLock() && MP.gridRace !== MP.race) mpRegGrid();
}
// the host makes a planned route the room's (the region's map: Race it); the page tells the hub
function mpRouteSet(ro) {
  const R = REG.R;
  mpPost({ t: 'route', a: R.pointKey(ro.A), b: R.pointKey(ro.B), from: R.pointName(ro.A), to: R.pointName(ro.B), len: Math.round(ro.L) });
}
// onto the grid at A for the race (mpGrid's part on a region). The last row is at A and the rows before it each 9 m
// further on, two cars a row, the right one 3 m ahead of the left: the first place (slot 0, the host's) is the furthest
// on. (Ahead of A, not behind it: A may be a town's middle, with no road of the route behind.) A road of one lane, a
// ramp: one behind the other.
function mpRegGrid() {
  if (!MP.region || !mpHere() || !MP.plan || MP.spectator || MP.slot < 0) return false;
  const R = REG.R, ro = R.route(MP.plan.A, MP.plan.B); if (!ro) return false;
  MP.gridRace = MP.race; MP.progLast = 0;
  if (rp.on) stopReplay(); rtClose();
  if (AI.drive) { AI.drive = false; aiShow(); }
  rtDrive(rtReady(ro));
  const g = REG.route.legs[0], F = R.fine(g.e), lo = Math.min(g.a, g.b), hi = Math.max(g.a, g.b);
  const n = Math.max(MP.slot + 1, 1 + [...MP.peers.values()].filter(pe => !pe.spectator).length);   // (the cars on the grid)
  const w = g.e.cls === 'motorway' ? 1.75 : g.e.oneway ? 0 : g.e.half / 2 - 0.4, lane = w * (MP.slot % 2 ? -1 : 1);
  const ahead = w ? (Math.ceil(n / 2) - 1 - (MP.slot >> 1)) * 9 + (MP.slot % 2 ? 0 : 3) : (n - 1 - MP.slot) * 9;
  const i = clamp(Math.round(g.a + g.dir * ahead / F.ds), Math.max(lo, 0), Math.min(hi, F.n - 2)), a = g.dir > 0 ? i : i + 1, b = g.dir > 0 ? i + 1 : i;
  const tx = F.X[b] - F.X[a], tz = F.Z[b] - F.Z[a], l = Math.hypot(tx, tz) || 1, t = Math.atan2(tx, tz);
  resetCar(F.X[i] - END.ox - tz / l * lane, F.Z[i] - END.oz + tx / l * lane, t); lap.prev.copy(car.pos);
  camFwd.set(Math.sin(t), 0, Math.cos(t)); camPos.copy(car.pos).addScaledVector(camFwd, -8).add(v1.set(0, 3, 0)); camLook.copy(car.pos);
  lap.lapNo = 0; lap.last = null; lap.laps = []; lap.valid = []; lap.history = [];
  return true;
}
// each frame: a race's clock is the route's (from green, not from moving off), the run's path kept
function mpRegFrame(dt) {
  if (!MP.region || !END.reg) return;
  const st = REG.rt;
  if (st && !st.done && MP.gridRace === MP.race && MP.hold) st.t0 = null;   // (on the grid: a car settling is not off yet)
  else if (st && !st.done && MP.gridRace === MP.race && MP.phase === 'racing' && !MP.finished && st.t0 !== MP.greenSim) st.t0 = MP.greenSim;
  mpRegRec();
}
// metres raced: the route's length less what is left of the route as it is now (a car that left it has a new one from there)
function mpRegProg() {
  const ro = REG.route, pl = MP.plan; if (!ro || !pl || MP.gridRace !== MP.race) return 0;
  if (REG.rt?.done) return pl.L;
  const p = rtProg(); if (p < 0) return MP.progLast;
  return MP.progLast = Math.max(0, pl.L - (ro.L - p));
}
// B in a race: the finish, the time from green, to the room
function mpRegFinish() {
  const st = REG.rt, t = simTime - MP.greenSim;
  st.done = { t, m: REG.odo - st.odo0, counts: false, race: true };
  MP.finished = true; mpPost({ t: 'finish', time: t, missed: 0 });
  MP.finishFlash = `FINISHED  ${fmt(t)}`;
}
// the run's path as it is driven (RG.dt apart, each sample between the frames around its time): the region's metres
const RG = { dt: 0.2, max: 2800, tr: null };
function mpRegRec() {
  const st = REG.rt;
  if (!st || st.t0 == null || !MP.plan || !REG.route || REG.route.key !== MP.plan.key) { RG.tr = null; return; }
  if (st.done || rp.on) return;
  let T = RG.tr; if (!T || T.st !== st) T = RG.tr = { st, s: [], pt: null, pc: null };
  const now = simTime - st.t0, cur = [car.pos.x + END.ox, car.pos.y, car.pos.z + END.oz, car.q.x, car.q.y, car.q.z, car.q.w, car.steer];
  while (T.s.length * RG.dt <= now + 1e-9 && T.s.length <= RG.max) {
    const ts = T.s.length * RG.dt, f = T.pc && now > T.pt ? clamp((ts - T.pt) / (now - T.pt), 0, 1) : 1;
    T.s.push(T.pc ? cur.map((v, k) => lerp(T.pc[k], v, f)) : cur);
  }
  T.pt = now; T.pc = cur;
}
// it as a trace (GH_F int16s a sample: x, y, z in GH_POS m, the first from A's place, each next from the one before;
// the orientation × 32767; the steering × 10000), or null: too long, not all kept
function mpRegTrace(time) {
  const T = RG.tr, n = Math.floor(time / RG.dt + 1e-6) + 1; if (!T || T.s.length < n || n > RG.max || n < 2) return null;
  const A = REG.R.pointAt(MP.plan.A), dv = new DataView(new ArrayBuffer(n * GH_F * 2)), o = [A.x, 0, A.z], prev = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const S = T.s[i], ql = Math.hypot(S[3], S[4], S[5], S[6]) || 1;
    for (let k = 0; k < 3; k++) { const q = Math.round((S[k] - o[k]) / GH_POS), d = q - prev[k]; if (Math.abs(d) > 32767) return null; dv.setInt16((i * GH_F + k) * 2, d, true); prev[k] = q; }
    for (let k = 3; k < 7; k++) dv.setInt16((i * GH_F + k) * 2, clamp(Math.round(S[k] / ql * 32767), -32768, 32767), true);
    dv.setInt16((i * GH_F + 7) * 2, clamp(Math.round(S[7] * 10000), -32768, 32767), true);
  }
  const u8 = new Uint8Array(dv.buffer); let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
// a run of the room's route that counts (rtArrive: from A, one driver, no reset, on the roads), outside races: to the
// room's best times, with its path; a network's as a network's
function mpRegRun(st) {
  if (!MP.on || !MP.region || !mpHere() || !MP.plan || !st.done.counts || REG.route.key !== MP.plan.key || MP.spectator) return;
  if (MP.phase === 'countdown' || (MP.phase === 'racing' && !MP.finished)) return;
  const trace = mpRegTrace(st.done.t);
  mpPost({ t: 'run', time: st.done.t, valid: true, ...(trace ? { trace } : {}), ...(st.net ? { net: { id: st.net.id, weights: st.net.weights, h: st.net.h } } : {}) });
}
// a ghost of a route (its course 'region:<seed>|<A>|<B>@0'): whose it is; its path is read once the region is here
function mpRegGhost(m) {
  const c = String(m.course);
  return c.startsWith('region:') && c.endsWith('@0') ? { key: c.slice(0, -2), P: null } : null;
}
function mpRegGhostFrame(dt) {
  const G = mpGhost, V = G.V, X = G.rt, st = REG.rt, ro = REG.route;
  let show = mpHere() && !!MP.plan && !!ro && ro.key === MP.plan.key && X.key === mpRouteKey() && !rp.on;
  if (show && !X.P) {                                                 // the path in the region's metres
    const A = REG.R.pointAt(MP.plan.A), P = X.P = new Float64Array(G.n * 3), o = [A.x, 0, A.z], g = (s, k) => G.dv.getInt16((s * GH_F + k) * 2, true);
    for (let i = 0; i < G.n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = (i ? P[i * 3 - 3 + k] - o[k] : 0) + g(i, k) * GH_POS + o[k];
  }
  const t = st && st.t0 != null ? simTime - st.t0 : 0, dur = (G.n - 1) * RG.dt, P = X.P;
  const x = clamp(t / RG.dt, 0, G.n - 1), i = Math.min(Math.floor(x), G.n - 2), f = x - i;
  if (show) {
    const lx = lerp(P[i * 3], P[i * 3 + 3], f) - END.ox, lz = lerp(P[i * 3 + 2], P[i * 3 + 5], f) - END.oz;
    show = t <= dur + 1.5 && Math.abs(lx) < HALF - 12 && Math.abs(lz) < HALF - 12;
    if (show) V.vis.position.set(lx, lerp(P[i * 3 + 1], P[i * 3 + 4], f), lz);
  }
  V.vis.visible = show; G.label.visible = show; if (G.pre) G.pre.visible = show;
  if (!show) return;
  if ((G.lookT += dt) > 0.5) { G.lookT = 0; mpGhostLook(); }
  const g = (s, k) => G.dv.getInt16((s * GH_F + k) * 2, true);
  V.vis.quaternion.copy(mpQa.set(g(i, 3), g(i, 4), g(i, 5), g(i, 6)).normalize()).slerp(mpQb.set(g(i + 1, 3), g(i + 1, 4), g(i + 1, 5), g(i + 1, 6)).normalize(), f);
  const steer = lerp(g(i, 7), g(i + 1, 7), f) / 10000, v = Math.hypot(P[i * 3 + 3] - P[i * 3], P[i * 3 + 5] - P[i * 3 + 2]) / RG.dt;
  if (st && st.t0 != null && t < dur) G.spin += v / (V.R || 0.35) * dt;
  const tRest = V.REST - V.mass * 9.81 / 4 / V.K;
  for (const W of V.wheels) {
    if (!W.holder) continue;
    W.holder.position.set(W.hp.x, W.hp.y - tRest, W.hp.z); W.holder.rotation.set(0, W.front ? steer : 0, 0);
    if (W.spinner) W.spinner.rotation.x = G.spin;
  }
  G.label.position.set(V.vis.position.x, V.vis.position.y + 2.4, V.vis.position.z);
  if (G.pre) { G.pre.position.copy(V.vis.position); G.pre.quaternion.copy(V.vis.quaternion); for (const [o, c] of G.preW) { c.position.copy(o.position); c.quaternion.copy(o.quaternion); } }
}
// the card's rows for the room's route (after the route's own): which it is, its best time with our car (the room's
// records), and, opened, Drive it (a run from A: the way onto the best times)
function mpRegCard(more) {
  if (!MP.region || !MP.plan || !mpHere()) return;
  const R = REG.R, pl = MP.plan, on = REG.route && REG.route.key === pl.key, rec = MP.records, mine = rec && `${rec.map}` === mpRouteKey() && Array.isArray(rec.list) ? rec.list.filter(e => e.vehicle === VEH.key) : [];
  const best = mine[0], me = mine.find(e => e.id === MP.myId);
  const name = `${mpEsc(R.pointName(pl.A))} → ${mpEsc(R.pointName(pl.B))}`;
  timerEl.insertAdjacentHTML('beforeend', `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,.12)">${on ? '' : `
    <div style="font-size:11px;color:#ffd27d;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${name}">THE ROOM'S ROUTE ${name}</div>`}
    <div class="row" style="font-size:11px;white-space:pre"><span style="max-width:170px;overflow:hidden;text-overflow:ellipsis">room's best ${best ? `${fmt(best.time)} ${mpEsc(best.name)}` : '–'}</span><span>${on ? '' : endKm(pl.L).padStart(9)}</span></div>${me && me !== best ? `
    <div class="row" style="font-size:11px;white-space:pre;opacity:.8"><span>yours       ${fmt(me.time)}</span></div>` : ''}${more && !on && !mpRaceLock() ? `
    <div class="row" style="margin-top:4px"><button type="button" data-mpr="drive" title="To A, and the route driven: a run from A to B is timed for the room's best times">Drive the room's route</button></div>` : ''}</div>`);
}
// (the card lets the pointer through to the drive, .panel; its buttons take it: every one of them, the region's and the route's too)
if (!AI_WK) document.head.insertAdjacentHTML('beforeend', '<style>#timer button{pointer-events:auto;cursor:pointer}</style>');
if (!AI_WK) timerEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-mpr]'); if (!b || !END.reg || e.button) return;
  e.preventDefault(); b.blur();
  if (b.dataset.mpr === 'drive' && MP.plan && !mpRaceLock()) { const ro = REG.R.route(MP.plan.A, MP.plan.B); if (ro) rtDrive(rtReady(ro)); }
});
