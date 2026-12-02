// ---------- a region in a race room (#393): the room's region, driven together ----------
// A room is on a map or on a region (the hub's room.region, a seed: ?region= when the page loads the sim, `region {seed}`
// after). On a region every sim builds it from the seed (regStart), and its car goes to the room in the region's own
// metres (the world's origin added: END.ox / END.oz), marked with the seed (`rg`: the hub drops a state of another
// world). The others' states are kept as they come (pe.buf: the region's metres) and drawn where that is in our
// world, when it is within it (mpNear); the minimap and the card have them at any distance. A driver's own endless
// road or region, in a room on a map, stays apart as before (mpHere: nothing sent, nobody shown).
MP.region = MP.on && /^[a-z0-9]{1,12}$/.test(MPQ.get('region') || '') ? MPQ.get('region') : null;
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
  seed = typeof seed === 'string' && /^[a-z0-9]{1,12}$/.test(seed) ? seed : null;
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
  if (!MP.region || !mpHere() || MP.hold) return;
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
