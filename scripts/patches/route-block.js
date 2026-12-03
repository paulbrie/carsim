// ---------- routes in a region (#390): from A to B, with their records ----------
// The region's map (F, or the card's Route…): the whole region over the sim, a click on a town or a road for A, another
// for B; the route is planned through the junctions (region-gen.js: R.route, the quickest at the roads' limits) and
// driven from A. While it is driven TRACK is the route's stretch (rtWalks: on through each junction the way it goes, not
// the straightest), the card has the time and what is left, the panel under it the next turn ("↰ left in 300 m"), the
// minimap the route; a car that leaves it gets a new one from where it is to B. The clock starts when the car moves off
// at A and stops at B: the best time is kept per route and car (carsim.region.best: `${seed}|${A}|${B}|${car}`, A and B
// as R.pointKey says them), with who drove it (you or a network: one driver the whole way, no reset with R, under 5 s
// off the roads). REG.route: { A, B, key, legs, L, cum, turns, t }; REG.rt: its run.
const RT = { sg: 1, el: null, cv: null, panel: null, A: null, B: null, plan: null, pick: 'A', view: null, drag: null, paused: false, err: '' };
const RT_GLYPH = { straight: '↑', 'slight left': '↖', left: '↰', 'sharp left': '↶', 'slight right': '↗', right: '↱', 'sharp right': '↷', arrive: '⚑' };
const rtBestAll = () => trkGet('carsim.region.best', {}) || {};
const rtBest = (ro = REG.route) => ro ? rtBestAll()[`${ro.key}|${VEH.key}`] || null : null;
// a planned route ready to drive: its key, where each leg starts along it, its turns (A, B: the route's own, kept over a re-plan)
function rtReady(ro, A = ro.A, B = ro.B) {
  const R = REG.R; let c = 0;
  const cum = ro.legs.map(g => { const v = c; c += Math.abs(g.b - g.a) * R.fine(g.e).ds; return v; });
  return { ...ro, A, B, key: `${REG.seed}|${R.pointKey(A)}|${R.pointKey(B)}`, cum, L: c, turns: R.routeTurns(ro) };
}
// where it starts: A's road point, the way it goes
const rtStartPt = ro => { const g = ro.legs[0]; return { e: g.e, i: g.a, dir: g.dir }; };
// the leg of the route that a road's point (its way) is on, or -1
function rtLegOf(e, i, dir) {
  const L = REG.route?.legs; if (!L) return -1;
  for (let k = 0; k < L.length; k++) { const g = L[k]; if (g.e === e && g.dir === dir && i >= Math.min(g.a, g.b) - 1 && i <= Math.max(g.a, g.b) + 1) return k; }
  return -1;
}
// the route's points from leg k's point i, on (way 1) or back (-1), n of them, each { e, i, dir, k }; past its ends the
// straightest way (k -1)
function rtWalk(k, i, way, n) {
  const Ls = REG.route.legs, out = [];
  let at = i;
  for (;;) {
    const g = Ls[k], d = g.dir * way, stop = way > 0 ? g.b : g.a;
    for (let q = at; d > 0 ? q <= stop : q >= stop; q += d) { out.push({ e: g.e, i: q, dir: d, k }); if (out.length >= n) return out; }
    const h = Ls[k + way];
    if (!h) { for (const p of regWalk(g.e, stop, d, n - out.length + 1).slice(1)) out.push({ ...p, k: -1 }); return out; }
    k += way; at = (way > 0 ? h.a : h.b) + h.dir * way;               // (its junction's point is the last leg's)
  }
}
// regSlice's two walks while the car is on the route (else null: the straightest way)
function rtWalks(c) {
  if (!REG.route || REG.rt?.done) return null;
  const k = c.k >= 0 ? c.k : rtLegOf(c.e, c.i, c.dir); if (k < 0) return null;
  c.k = k;
  return [rtWalk(k, c.i, -1, END_BACK + 1).reverse().map(p => ({ ...p, dir: -p.dir })), rtWalk(k, c.i, 1, END_AHEAD + 1)];
}
// the car's metres along the route (-1: not on it)
function rtProg() {
  const ro = REG.route, c = REG.cur; if (!ro || !c) return -1;
  const k = c.k >= 0 ? c.k : rtLegOf(c.e, c.i, c.dir); if (k < 0) return -1;
  return ro.cum[k] + Math.abs(c.i - ro.legs[k].a) * REG.R.fine(ro.legs[k].e).ds;
}
// off the route on another road (regFollow found it): a new route from here to B, the run going on
function rtReplan() {
  const ro = REG.route, c = REG.cur; if (!ro || !c || REG.rt?.done || rtLegOf(c.e, c.i, c.dir) >= 0) return;
  const R = REG.R, F = R.fine(c.e), nr = R.route({ e: c.e.id, s: c.i * F.ds }, ro.B, { dir0: c.dir });
  if (!nr) return;
  REG.route = rtReady(nr, ro.A, ro.B);
  const back = nr.legs[0].e === c.e && nr.legs[0].dir !== c.dir;     // (it turns round: the route's way is behind the car)
  if (back) c.dir = nr.legs[0].dir;
  c.k = rtLegOf(c.e, c.i, c.dir);
  if (REG.rt) REG.rt.replans++;
  flash(back ? 'Off the route: turn round' : 'Off the route: a new one from here', '#9cc4ff', 2.5);
}
// drive a route from its start: the world built at A, a new run whose clock starts when the car moves
function rtDrive(ro) {
  if (!END.reg || !ro?.legs?.length) return false;
  REG.route = ro.cum ? ro : rtReady(ro);
  REG.rt = { t0: null, done: null, off: 0, reset: false, human: false, net: null, replans: 0, odo0: REG.odo };
  repairAll(); clearSkids(); clearParticles();
  regJump(rtStartPt(REG.route));
  lap.started = false; lap.time = 0;
  if (AI.dst) AI.dst = { i: -1, dist: 0, lat: 0 };
  flash(`Route to ${REG.R.pointName(REG.route.B)}: ${endKm(REG.route.L)} · the clock starts when you move`, '#9cc4ff', 3.5);
  return true;
}
// T: the same route again from A (planned afresh: a re-plan changed its legs)
function rtRestart() {
  const ro = REG.route; if (!ro) return false;
  const nr = REG.R.route(ro.A, ro.B); return nr ? rtDrive(nr) : false;
}
function rtLeave() { REG.route = null; REG.rt = null; regSlice(); flash('No route: drive anywhere', '#fff', 1.5); }
// each step, after regFollow: the clock, who drives, off the roads, B reached
function rtFrame(dt) {
  const ro = REG.route, st = REG.rt; if (!ro || !st || st.done || rp.on) return;
  const moving = Math.hypot(car.vel.x, car.vel.z) > 0.5;
  if (st.t0 == null) { if (!moving) return; st.t0 = simTime - dt; }
  if (moving) { if (AI.drive) st.net ||= aiNetMark(); else st.human = true; }
  if (END.off > 12) st.off += dt;
  const c = REG.cur, k = !c ? -1 : c.k >= 0 ? c.k : rtLegOf(c.e, c.i, c.dir);
  if (k === ro.legs.length - 1 && rtProg() >= ro.L - 4) rtArrive(simTime - st.t0);
}
// B reached: the time, the record if it is one (and counts)
function rtArrive(t) {
  const ro = REG.route, st = REG.rt; if (!st || st.done) return;
  const why = st.reset ? 'put back on the road with R' : st.off >= 5 ? `${st.off.toFixed(0)} s off the roads` : st.net && st.human ? 'a network and you both drove' : null;
  st.done = { t, m: REG.odo - st.odo0, counts: !why };
  const all = rtBestAll(), key = `${ro.key}|${VEH.key}`, b = all[key], who = st.net ? `the network ${st.net.name}` : 'you';
  if (!why && (!b || t < b.t)) {
    all[key] = { t: +t.toFixed(3), m: Math.round(st.done.m), at: Date.now(), A: REG.R.pointName(ro.A), B: REG.R.pointName(ro.B), net: st.net ? { id: st.net.id, name: st.net.name, creator: st.net.creator } : null };
    trkSet('carsim.region.best', all); st.done.best = true;
    flash(`At ${REG.R.pointName(ro.B)} in ${fmt(t)}: a new record for this route (${who})${b ? `, ${(b.t - t).toFixed(2)} s better` : ''}`, '#7dff9a', 6);
  } else flash(`At ${REG.R.pointName(ro.B)} in ${fmt(t)}${why ? ` (not a record: ${why})` : b ? ` (record ${fmt(b.t)})` : ''}`, '#ffd27d', 6);
  if (AI.drive) { AI.drive = false; aiShow(); }
}
// the route's part of the region's state (the simulator module, the bridge)
function rtState() {
  const ro = REG.route, st = REG.rt; if (!ro) return null;
  const R = REG.R, p = rtProg(), nx = rtNext(p), b = rtBest();
  return { from: R.pointKey(ro.A), to: R.pointKey(ro.B), fromName: R.pointName(ro.A), toName: R.pointName(ro.B), length: Math.round(ro.L), along: Math.round(p), left: p < 0 ? null : Math.round(ro.L - p),
    time: st?.done ? st.done.t : st?.t0 != null ? simTime - st.t0 : 0, started: st?.t0 != null, arrived: !!st?.done, counts: st?.done ? st.done.counts : null, replans: st?.replans || 0,
    next: nx ? { turn: nx.turn, in: Math.round(nx.at - p), onto: regRoadName(ro.legs[nx.leg].e) } : null, best: b ? { time: b.t, net: b.net } : null };
}
// the next turn from p metres along
function rtNext(p) { const T = REG.route?.turns; if (!T || p < 0) return null; return T.find(t => t.at > p + 2) || null; }
// the card's rows for it (after the region's): the route, its clock, what is left, the record
function rtCard(more) {
  const ro = REG.route, st = REG.rt;
  if (!ro) { if (more) timerEl.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:4px"><button type="button" data-rt="plan" title="Plan a route from A to B on the region's map (F)">Route…</button></div>`); return; }
  const R = REG.R, p = rtProg(), b = rtBest(), t = st?.done ? st.done.t : st?.t0 != null ? simTime - st.t0 : 0, pad = (s, n) => String(s).padStart(n, ' ');
  const left = st?.done ? 'arrived' : p < 0 ? 'off the route' : endKm(Math.max(0, ro.L - p)) + ' to go';
  timerEl.insertAdjacentHTML('beforeend', `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,.12)">
    <div style="font-size:11px;color:#9cc4ff;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${mpEsc(R.pointName(ro.A))} → ${mpEsc(R.pointName(ro.B))}">ROUTE ${mpEsc(R.pointName(ro.A))} → ${mpEsc(R.pointName(ro.B))}</div>
    <div class="row" style="white-space:pre"><span${st?.done?.best ? ' style="color:#7dff9a"' : ''}>${fmt(t)}</span><span>${pad(left, 14)}</span></div>
    <div class="row" style="font-size:11px;opacity:.8;white-space:pre"><span>record ${b ? fmt(b.t) + (b.net ? ' (network)' : '') : '–'}</span><span>${pad(endKm(ro.L), 9)}</span></div>${!more ? '' : `
    <div class="row" style="margin-top:4px"><button type="button" data-rt="plan" title="The region's map: another route (F)">Route…</button><button type="button" data-rt="again" title="This route again from A (T)">From A</button><button type="button" data-rt="leave" title="Drive anywhere">Leave it</button></div>`}</div>`);
}
// the panel under the card: the next turn, B's distance
function rtHint() {
  const ro = REG.route, st = REG.rt; if (!ro) return '';
  if (st?.done) return `<br><span style="color:#9cc4ff">⚑ at ${mpEsc(REG.R.pointName(ro.B))}</span>`;
  const p = rtProg(); if (p < 0) return `<br><span style="color:#9cc4ff">off the route</span>`;
  const P = TRACK.pts, s = clamp(END.sCar, 0, P.length - 2), tx = P[s + 1].x - P[s].x, tz = P[s + 1].z - P[s].z;
  if ((tx * fwd.x + tz * fwd.z) / (Math.hypot(tx, tz) || 1) < -0.5 && Math.hypot(car.vel.x, car.vel.z) > 1) return `<br><span style="color:#fff;font-weight:700">⟲ turn round</span>`;   // (the route is behind)
  const nx = rtNext(p); if (!nx) return '';
  const d = nx.at - p, dist = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.max(0, Math.round(d / 10) * 10) + ' m';
  const what = nx.turn === 'arrive' ? '⚑ B' : `${RT_GLYPH[nx.turn]} ${nx.turn === 'straight' ? 'straight on' : nx.turn}`, nm = regRoadName(ro.legs[nx.leg].e);
  const onto = `<br><span style="display:inline-block;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:bottom;font-size:11px;opacity:.75" title="${mpEsc(nm)}">${nx.turn === 'arrive' ? mpEsc(REG.R.pointName(ro.B)) : 'onto ' + mpEsc(nm)}</span>`;
  return `<br><span style="white-space:pre;color:${d < 300 ? '#fff' : '#9cc4ff'};font-weight:${d < 300 ? 700 : 400}">${mpEsc(what)} ${String(dist).padStart(7, ' ')}</span>${onto}`;
}
// a route's line on a map: its legs' points (about every px), drawn with the map's own xy
function rtPath(c, ro, xy, px, ox = 0, oz = 0) {
  const R = REG.R; c.beginPath(); let first = true;
  for (const g of ro.legs) {
    const F = R.fine(g.e), st = Math.max(1, Math.floor(px / F.ds)) * (g.b >= g.a ? 1 : -1);
    for (let i = g.a; g.b >= g.a ? i <= g.b : i >= g.b; i += st) { const [x, y] = xy(F.X[i] - ox, F.Z[i] - oz); first ? c.moveTo(x, y) : c.lineTo(x, y); first = false; }
    const [x, y] = xy(F.X[g.b] - ox, F.Z[g.b] - oz); c.lineTo(x, y);
  }
}
function rtMarks(c, ro, xy, r, ox = 0, oz = 0) {
  for (const [p, col, t] of [[ro.A, '#3ddc84', 'A'], [ro.B, '#ff5a4e', 'B']]) {
    const q = p && REG.R.pointAt(p); if (!q) continue;
    const [x, y] = xy(q.x - ox, q.z - oz);
    c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = '#0b0d12'; c.font = `700 ${Math.round(r * 1.2)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y + 0.5);
  }
}
// the minimap's route (regMap, before the towns)
function rtMapDraw(c, s) {
  const ro = REG.route; if (!ro) return;
  c.save(); c.strokeStyle = 'rgba(80,140,255,.95)'; c.lineWidth = Math.max(3, Math.min(9, 10 * s)); c.lineJoin = c.lineCap = 'round';
  rtPath(c, ro, mapXY, 2 / s, END.ox, END.oz); c.stroke();
  rtMarks(c, ro, mapXY, 8, END.ox, END.oz); c.restore();
}

// ---- the region's map: plan a route ----
function rtOpen() {
  if (!END.reg || AI_WK || ed.on) return;
  if (!REG.R.route) { flash('No routes on this map yet', '#ffd88a', 2); return; }
  if (!RT.el) rtBuild();
  RT.sg = mapB && mapB.s < 0 ? -1 : 1;                                 // (turned as the minimap is)
  if (rp.on) stopReplay();
  for (const k in keys) keys[k] = false;                                // (a key held when it opened: let go)
  RT.paused = !window.__sim.paused; if (RT.paused) window.__sim.paused = true;
  const ro = REG.route;
  if (ro) { RT.A = ro.A; RT.B = ro.B; RT.plan = ro; RT.pick = 'B'; } else if (!RT.plan || RT.plan.key?.split('|')[0] !== REG.seed) { RT.A = RT.B = RT.plan = null; RT.pick = 'A'; }
  RT.el.style.display = 'block'; rtSize();
  // the view: the plan, else 12 km around the car
  const cx = car.pos.x + END.ox, cz = car.pos.z + END.oz;
  RT.view = { x: cx, z: cz, s: Math.min(RT.cv.width, RT.cv.height) / 12000 };
  if (RT.plan) rtFit(RT.plan);
  rtPanel(); rtDraw();
}
function rtClose() {
  if (!RT.el || RT.el.style.display === 'none') return;
  RT.el.style.display = 'none';
  if (RT.paused) window.__sim.paused = false; RT.paused = false;
}
const rtIsOpen = () => !!RT.el && RT.el.style.display !== 'none';
function rtBuild() {
  const el = RT.el = document.createElement('div'); el.id = 'regMapView';
  el.style.cssText = 'position:fixed;inset:0;z-index:40;background:#0b0e13;display:none;pointer-events:auto;touch-action:none;font:13px/1.45 system-ui,sans-serif;color:#e8ecf2';
  const cv = RT.cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:crosshair';
  const pn = RT.panel = document.createElement('div');
  pn.style.cssText = 'position:absolute;left:16px;top:16px;width:330px;box-sizing:border-box;padding:14px 16px;border-radius:14px;background:rgba(18,22,30,.92);border:1px solid rgba(255,255,255,.1);box-shadow:0 12px 40px rgba(0,0,0,.5)';
  el.append(cv, pn); document.body.append(el);
  addEventListener('resize', () => { if (rtIsOpen()) { rtSize(); rtDraw(); } });
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); RT.drag = { x: e.clientX, y: e.clientY, vx: RT.view.x, vz: RT.view.z, moved: false }; });
  cv.addEventListener('pointermove', e => {
    const d = RT.drag; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 4) d.moved = true;
    if (d.moved) { const k = devicePixelRatio / RT.view.s * RT.sg; RT.view.x = d.vx + dx * k; RT.view.z = d.vz + dy * k; rtDraw(); }
  });
  cv.addEventListener('pointerup', e => { const d = RT.drag; RT.drag = null; if (d && !d.moved) rtClick(e.clientX * devicePixelRatio, e.clientY * devicePixelRatio); });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const px = e.clientX * devicePixelRatio, py = e.clientY * devicePixelRatio, [wx, wz] = rtWorld(px, py), V = RT.view;
    V.s = clamp(V.s * Math.exp(-e.deltaY * 0.0015), Math.min(RT.cv.width, RT.cv.height) / (REG.R.km * 1300), 2);
    V.x = wx + (px - RT.cv.width / 2) / V.s * RT.sg; V.z = wz + (py - RT.cv.height / 2) / V.s * RT.sg; rtDraw();   // (the point under the pointer stays)
  }, { passive: false });
  pn.addEventListener('click', e => {
    const b = e.target.closest('[data-rtp]'); if (!b) return; b.blur();
    const a = b.dataset.rtp;
    if (a === 'close') rtClose();
    else if (a === 'A' || a === 'B') { RT.pick = a; rtPanel(); }
    else if (a === 'swap') { [RT.A, RT.B] = [RT.B, RT.A]; rtReplanMap(); }
    else if (a === 'random') { const ro = REG.R.randomRoute(Math.random, 3000, 12000); if (ro) { RT.A = ro.A; RT.B = ro.B; RT.plan = rtReady(ro); RT.pick = 'B'; rtFit(RT.plan); rtPanel(); rtDraw(); } }
    else if (a === 'here') { const p = rtHere(); if (p) { RT.A = p; RT.pick = 'B'; rtReplanMap(); } }
    else if (a === 'drive' && RT.plan) { rtClose(); rtDrive(RT.plan); }
    else if (a === 'leave') { rtClose(); rtLeave(); }
  });
  // keys: Esc closes, F too; nothing else reaches the sim while it is open
  addEventListener('keydown', e => {
    if (!rtIsOpen() || e.rtOpened) return;                               // (rtOpened: this very key opened it)
    e.stopImmediatePropagation();
    if (e.code === 'Escape' || e.code === 'KeyF') { e.preventDefault(); rtClose(); }
    else if (e.code === 'Enter' && RT.plan) { e.preventDefault(); rtClose(); rtDrive(RT.plan); }
  }, true);
}
function rtSize() { const W = Math.round(innerWidth * devicePixelRatio), H = Math.round(innerHeight * devicePixelRatio); if (RT.cv.width !== W || RT.cv.height !== H) { RT.cv.width = W; RT.cv.height = H; } }
// the map's screen, turned as the minimap is (mapXY; RT.sg -1: its scale is negative)
const rtXY = (x, z) => [RT.cv.width / 2 - (x - RT.view.x) * RT.view.s * RT.sg, RT.cv.height / 2 - (z - RT.view.z) * RT.view.s * RT.sg];
const rtWorld = (px, py) => [RT.view.x - (px - RT.cv.width / 2) / RT.view.s * RT.sg, RT.view.z - (py - RT.cv.height / 2) / RT.view.s * RT.sg];
function rtFit(ro) {
  const R = REG.R, pts = [R.pointAt(ro.A), R.pointAt(ro.B)];
  for (const g of ro.legs) { const F = R.fine(g.e); pts.push({ x: F.X[g.a], z: F.Z[g.a] }, { x: F.X[(g.a + g.b) >> 1], z: F.Z[(g.a + g.b) >> 1] }); }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) if (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  RT.view = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: Math.min((RT.cv.width - 420 * devicePixelRatio) / Math.max(1500, x1 - x0), (RT.cv.height - 120 * devicePixelRatio) / Math.max(1500, z1 - z0)) };
  RT.view.x -= 190 * devicePixelRatio / RT.view.s * RT.sg;             // (clear of the panel on the left)
}
// the car's place as a point (on the nearest road), or null
function rtHere() {
  const R = REG.R, nr = R.nearest(car.pos.x + END.ox, car.pos.z + END.oz, 60); if (!nr) { RT.err = 'The car is not on a road'; rtPanel(); return null; }
  return { e: nr.e.id, s: Math.round(nr.i * R.fine(nr.e).ds) };
}
// a click: the town under it, else the nearest road (only main roads while they alone are drawn)
function rtClick(px, py) {
  const R = REG.R, [wx, wz] = rtWorld(px, py), V = RT.view, wide = RT.cv.width / V.s;
  let p = null, bt = 12 * devicePixelRatio;
  for (const t of R.towns) { const [x, y] = rtXY(t.x, t.z), d = Math.hypot(x - px, y - py) - Math.min(t.radius * V.s, 14 * devicePixelRatio); if (d < bt) { bt = d; p = { town: t.id }; } }
  if (!p) {
    const maxD = 14 * devicePixelRatio / V.s, nr = wide > RT_LOCAL && R.nearestMain ? R.nearestMain(wx, wz, maxD) : R.nearest(wx, wz, maxD);
    if (nr) p = { e: nr.e.id, s: Math.round(nr.i * R.fine(nr.e).ds) };
  }
  if (!p) return;
  RT[RT.pick] = p; if (RT.pick === 'A') RT.pick = 'B';
  rtReplanMap();
}
const RT_LOCAL = 9000;                                                 // the map's width (m) under which local roads are drawn
function rtReplanMap() {
  RT.err = ''; RT.plan = null;
  if (RT.A && RT.B) {
    if (REG.R.pointKey(RT.A) === REG.R.pointKey(RT.B)) RT.err = 'A and B are the same place';
    else { const ro = REG.R.route(RT.A, RT.B); if (ro) RT.plan = rtReady(ro); else RT.err = 'No road from A to B'; }
  }
  rtPanel(); rtDraw();
}
function rtPanel() {
  const R = REG.R, P = RT.plan, b = P ? rtBestAll()[`${P.key}|${VEH.key}`] : null;
  const row = (k, p) => `<div style="display:flex;align-items:center;gap:8px;margin:3px 0"><button type="button" data-rtp="${k}" title="The next click on the map sets ${k}" style="width:26px;height:26px;border-radius:50%;border:2px solid ${RT.pick === k ? '#fff' : 'transparent'};background:${k === 'A' ? '#3ddc84' : '#ff5a4e'};color:#0b0d12;font-weight:800;cursor:pointer;flex:none">${k}</button><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${p ? '' : 'opacity:.55'}">${p ? mpEsc(R.pointName(p)) : RT.pick === k ? 'click a town or a road' : '–'}</span></div>`;
  const btn = (k, t, title, on = true) => `<button type="button" data-rtp="${k}" title="${title}" ${on ? '' : 'disabled'} style="padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:${k === 'drive' ? '#2f6cf0' : 'rgba(255,255,255,.06)'};color:#fff;cursor:${on ? 'pointer' : 'default'};opacity:${on ? 1 : .45};font:inherit">${t}</button>`;
  RT.panel.innerHTML = `<div style="font-weight:700;font-size:15px;margin-bottom:2px">Region ${mpEsc(REG.seed)}: a route</div>
    <div style="font-size:11.5px;opacity:.65;margin-bottom:8px">${R.towns.length} towns · ${R.km} × ${R.km} km</div>
    ${row('A', RT.A)}${row('B', RT.B)}
    <div style="margin:8px 0 10px;min-height:38px">${RT.err ? `<span style="color:#ffb27a">${mpEsc(RT.err)}</span>` : P ? `<b>${endKm(P.L)}</b> · about ${Math.round(P.t / 60)} min at the limits · ${P.turns.length - 1} turn${P.turns.length === 2 ? '' : 's'}<br><span style="opacity:.8">record (${mpEsc(VEH.name)}): ${b ? `<b>${fmt(b.t)}</b>${b.net ? ` · the network ${mpEsc(b.net.name)}` : ''}` : 'none yet'}</span>` : '<span style="opacity:.6">Pick A, then B</span>'}</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px">${btn('drive', 'Drive it', 'Go to A and drive the route (Enter)', !!P)}${btn('random', 'Random', 'A route between two towns 3 to 12 km apart')}${btn('here', 'A: here', 'A where the car is')}${btn('swap', 'Swap', 'B → A', !!(RT.A && RT.B))}${REG.route ? btn('leave', 'Leave the route', 'Drive anywhere') : ''}${btn('close', 'Close', 'Back to the drive (Esc)')}</div>
    <div style="font-size:11px;opacity:.55;margin-top:10px">Click: a town or a road · drag: move · wheel: zoom (local roads under ${RT_LOCAL / 1000} km across) · F / Esc: close</div>`;
}
function rtDraw() {
  if (!rtIsOpen()) return;
  const c = RT.cv.getContext('2d'), W = RT.cv.width, H = RT.cv.height, V = RT.view, R = REG.R, dp = devicePixelRatio;
  c.fillStyle = '#0b0e13'; c.fillRect(0, 0, W, H);
  const [xa, za] = rtWorld(W, H), [xb, zb] = rtWorld(0, 0), x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb), wide = W / V.s;   // (the view's box in the world)
  // the region's edge
  { const [ax, ay] = rtXY(R.half, R.half), [bx, by] = rtXY(-R.half, -R.half); c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = dp; c.strokeRect(ax, ay, bx - ax, by - ay); }
  const inView = e => e.bb[0] <= x1 && e.bb[2] >= x0 && e.bb[1] <= z1 && e.bb[3] >= z0;
  const roads = wide <= RT_LOCAL ? R.edgesIn(x0, z0, x1, z1) : R.mains.filter(inView);
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const cls of ['local', 'main']) {
    c.strokeStyle = cls === 'local' ? 'rgba(190,198,210,.55)' : 'rgba(255,226,180,.8)'; c.lineWidth = (cls === 'local' ? Math.max(1.2, Math.min(5, 7 * V.s)) : Math.max(1.6, Math.min(9, 12 * V.s))) * (cls === 'local' ? 1 : dp > 1 ? 1.2 : 1);
    c.beginPath();
    for (const e of roads) {
      if ((e.cls === 'local') !== (cls === 'local')) continue;
      const P = e.c, st = Math.max(1, Math.floor(2 * dp / (V.s * P.ds)));
      for (let i = 0; i < P.n; i += st) { const [x, y] = rtXY(P.X[i], P.Z[i]); i ? c.lineTo(x, y) : c.moveTo(x, y); }
      const [x, y] = rtXY(P.X[P.n - 1], P.Z[P.n - 1]); c.lineTo(x, y);
    }
    c.stroke();
  }
  // the route
  if (RT.plan) { c.strokeStyle = 'rgba(80,140,255,.95)'; c.lineWidth = Math.max(4 * dp, Math.min(14 * dp, 14 * V.s)); rtPath(c, RT.plan, rtXY, 2 * dp / V.s); c.stroke(); }
  // the towns, their names when there is room
  const names = wide <= 40000;
  c.font = `600 ${Math.round(12 * dp)}px system-ui, sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle';
  for (const t of R.towns) {
    if (t.x < x0 - 1000 || t.x > x1 + 1000 || t.z < z0 - 1000 || t.z > z1 + 1000) continue;
    const [x, y] = rtXY(t.x, t.z), r = Math.max(2.5 * dp, Math.min(16 * dp, t.radius * V.s));
    c.fillStyle = 'rgba(255,140,80,.85)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    if (names || t.radius > 560) { c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText(t.name, x + r + 4 * dp, y); }
  }
  rtMarks(c, RT, rtXY, 11 * dp);
  // the car
  const [cx, cy] = rtXY(car.pos.x + END.ox, car.pos.z + END.oz), h = Math.atan2(fwd.x, fwd.z);
  c.save(); c.translate(cx, cy); c.rotate(RT.sg < 0 ? Math.PI - h : -h); c.scale(dp, dp); c.fillStyle = '#ff3b30'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 8); c.lineTo(-8, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
  // the scale
  const m = [100, 250, 500, 1000, 2500, 5000, 10000, 25000].find(v => v * V.s > 90 * dp) || 25000, sx = W - 24 * dp - m * V.s, sy = H - 24 * dp;
  c.strokeStyle = c.fillStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2 * dp; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + m * V.s, sy); c.stroke();
  c.textAlign = 'right'; c.textBaseline = 'bottom'; c.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', W - 24 * dp, sy - 6 * dp);
}
if (!AI_WK) timerEl.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-rt]'); if (!b || !END.reg || e.button) return;
  e.preventDefault(); b.blur();
  if (b.dataset.rt === 'plan') rtOpen(); else if (b.dataset.rt === 'again') rtRestart(); else if (b.dataset.rt === 'leave') rtLeave();
});
// the simulator module's and the bridge's: plan, drive, state (points as R.pointKey writes them, or { town } / { e, s })
const rtPoint = p => typeof p === 'string' ? REG.R.parsePoint(p) : p;
const RT_API = {
  plan(A, B) {
    if (!END.reg) throw new Error('route: not in a region');
    const a = rtPoint(A), b = rtPoint(B); if (!a || !b) throw new Error('route: A and B are points: "T12" (a town), "m40@1234" (a road, metres along it)');
    const ro = REG.R.route(a, b); if (!ro) return null;
    const r = rtReady(ro);
    return { from: REG.R.pointKey(a), to: REG.R.pointKey(b), length: Math.round(r.L), time: Math.round(r.t), legs: r.legs.map(g => ({ road: g.e.id, from: g.a, to: g.b, dir: g.dir })), turns: r.turns.map(t => ({ at: Math.round(t.at), turn: t.turn })) };
  },
  drive(A, B) {
    const a = rtPoint(A), b = rtPoint(B); if (!a || !b) throw new Error('route: A and B are points');
    const ro = REG.R.route(a, b); if (!ro) throw new Error('route: no road from A to B');
    return rtDrive(rtReady(ro));
  },
  random(seed) { const ro = REG.R.randomRoute(seed == null ? Math.random : REG.mod.rng(String(seed))); return ro ? rtDrive(rtReady(ro)) : false; },
  state: () => rtState(), leave: () => rtLeave(), open: () => rtOpen(), close: () => rtClose(), prog: () => rtProg(),
};
