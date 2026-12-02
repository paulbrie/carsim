// ---------- traffic on a region's roads (#392) ----------
// The endless road's traffic (traffic-block.js: whole cars with the physics, each driven by its model's normal-driving
// network or the scripted driver, moving on by themselves out of the world) on a region's network. Each car has a route of
// its own (T.rt: the road points it will drive, about a metre apart, of REG.R's fine points, and the junctions on it, jx; T.g
// its place along it, in metres) that turns at random at junctions (never towards a dead end or a town at the end of one
// road) and grows ahead as it goes. In the world its way (T.way, botPath's shape: its route RGT_BACK m behind to RGT_AHEAD m
// ahead in the world's coordinates, the corners at junctions rounded, its lane at each point, laneE, its limits, limK) is
// what trafDecide hands its driver; it is built again when the world moves (endShift: trafShift) and every 100 m or so.
// TRAF.reg cars (the region card's count, none until the driver asks for them), kept within RGT_FAR of ours: one further,
// or at the end of its route, starts again out of sight (RGT_NEAR to RGT_SPAWN away, outside the world: rgtFar).
// THE RULES AT JUNCTIONS (rgtCtl, from the junction's roads): a town's square with three roads or more, and two main roads
// crossing, have traffic lights (each road green in turn, RGT_GREEN s, then amber, then all red: rgtLight, by simTime); a local
// road gives way to a main road where it ends on it (a T: `A` junctions) and stops where it crosses it (`X`); of two local
// roads crossing, the one that crossed the other gives way; the others have priority. A car that must wait (rgtHold: a red,
// or an amber it can stop for; a stop sign it hasn't stopped at; a car with priority within RGT_GAP s of the junction or in
// it; turning left, an oncoming car going on) sees a car standing at its stop line (pushed into the cars trafDecide shows
// it: a network brakes for it as for the car ahead, and so does the scripted driver); out of the world it slows for the
// line itself (rgtRoll). The signs, the lights and the stop lines are drawn at every junction in the world (rgtSigns, with the
// region's lines): they are the driver's too.
const RGT_MAX = 16, RGT_FAR = 800, RGT_NEAR = 330, RGT_SPAWN = 700, RGT_BACK = 150, RGT_AHEAD = 520, RGT_GAP = 4.5;
const RGT_GREEN = 11, RGT_AMBER = 3, RGT_CYCLE = 16;                     // (s: a road's turn at the lights: green, amber, then all red)
const RGT_RANK = { motorway: 3, main: 2, ramp: 1, local: 0 };       // (who gives way to whom at a real place's junctions)
const RGT = { jc: new Map(), R: null, sig: null, lamps: [], geo: null, mat: null };
const rgtLane = e => e.oneway ? Math.max(0, e.half - 3.75) : Math.min(AI_LANE, e.half / 2);   // (its lane's middle, right of the road's: 2.25 m on a main road, 1.75 on a local one; one-way: the right lane of a carriageway, a ramp's middle)
const rgtIn = (x, z, m = 0) => Math.abs(x) < TRAF_EDGE - m && Math.abs(z) < TRAF_EDGE - m;

// ---- the junctions: who has the lights, who gives way, who stops ----
function rgtCtl(node) {
  const R = REG.R; if (RGT.R !== R) { RGT.jc.clear(); RGT.R = R; }
  let c = RGT.jc.get(node); if (c) return c;
  const L = (R.junctions.get(node) || []).filter(b => R.edge(b.e)), es = [...new Set(L.map(b => b.e))].map(id => R.edge(id));
  if (!L.length) { c = { node, x: 0, z: 0, es, L, kind: 'none', minor: new Map(), off: 0, back: new Map(), groups: [], gOf: new Map() }; RGT.jc.set(node, c); return c; }
  const b0 = L[0], F0 = R.fine(R.edge(b0.e)), k0 = clamp(Math.round(b0.s / F0.ds), 0, F0.n - 1), mains = es.filter(e => e.cls === 'main');
  c = { node, x: F0.X[k0], z: F0.Z[k0], es, L, kind: 'none', minor: new Map(), off: 0, back: new Map(), groups: es.map(e => [e.id]), gOf: new Map() };
  if (node[0] === 'T' && es.length >= 5) { c.kind = 'sign'; for (const e of es) c.minor.set(e.id, 'yield'); }   // (a big square: into it when it is free)
  else if (node[0] === 'T') { if (es.length >= 3) { c.kind = 'light'; c.groups = rgtPairs(c, es.filter(e => rgtInto(e, L.find(b => b.e === e.id).s))); } }   // (a town's square)
  else if (node[0] === 'X' && mains.length === es.length) c.kind = 'light';
  else if (node[0] === 'X') { c.kind = 'sign'; const first = node.slice(1).split('/')[0]; for (const e of es) if (e.cls === 'local' && (mains.length || e.id === first)) c.minor.set(e.id, mains.length ? 'stop' : 'yield'); }
  else if (node[0] === 'A') { c.kind = 'sign'; for (const e of es) if (e.cls === 'local') c.minor.set(e.id, 'yield'); }
  else if (node[0] === 'D' || node[0] === 'I') {                     // (#391's interchanges: a ramp joining a carriageway, D…1, or ending on a main road, I…, gives way)
    if (node[0] === 'I' || node.endsWith('1')) for (const e of es) if (e.cls === 'ramp') c.minor.set(e.id, 'yield');
    if (c.minor.size) c.kind = 'sign';
  }
  else if (node[0] !== 'T') {                                         // (a real place's, #395: the lesser roads give way to the greater)
    const rank = e => RGT_RANK[e.cls] ?? 1, top = Math.max(...es.map(rank));
    for (const e of es) if (rank(e) < top) c.minor.set(e.id, 'yield');
    if (c.minor.size) c.kind = 'sign';
  }
  if (c.kind === 'light' && !c.groups.length) c.kind = 'none';
  c.groups.forEach((g, k) => { for (const id of g) c.gOf.set(id, k); });
  if (c.kind === 'light') { let h = 7; for (const ch of node) h = (h * 31 + ch.charCodeAt(0)) >>> 0; c.off = h % (c.groups.length * RGT_CYCLE); }
  for (const e of es) c.back.set(e.id, Math.max(e.half, ...es.filter(f => f !== e).map(f => f.half)) + 2.5);   // (its stop line: so far before the middle)
  RGT.jc.set(node, c); return c;
}
// a town's square at the lights: the roads that come in from opposite sides (120° or more apart) green together
function rgtPairs(c, es) {
  const R = REG.R, hd = es.map(e => {
    const F = R.fine(e), b = c.L.find(q => q.e === e.id), i = clamp(Math.round(b.s / F.ds), 0, F.n - 1), d = i < F.n / 2 ? 1 : -1, k = clamp(i + 25 * d, 0, F.n - 1);
    return Math.atan2(F.X[k] - F.X[i], F.Z[k] - F.Z[i]);
  });
  const pairs = [];
  for (let a = 0; a < hd.length; a++) for (let b = a + 1; b < hd.length; b++) { const t = Math.abs(Math.atan2(Math.sin(hd[a] - hd[b]), Math.cos(hd[a] - hd[b]))); if (t > 2.1) pairs.push([t, a, b]); }
  pairs.sort((p, q) => q[0] - p[0]);
  const used = new Set(), groups = [];
  for (const [, a, b] of pairs) if (!used.has(a) && !used.has(b)) { used.add(a); used.add(b); groups.push([es[a].id, es[b].id]); }
  es.forEach((e, a) => { if (!used.has(a)) groups.push([e.id]); });
  return groups;
}
// does traffic come into the junction along e (its point s m along it)? Not on a one-way road that leaves it
function rgtInto(e, s) { const F = REG.R.fine(e); return !e.oneway || s / F.ds > 3; }
// the lights for road eid there: 'green', 'amber' or 'red' (each group of roads green in turn; a road that has none, green)
function rgtLight(c, eid) {
  if (!c.gOf.has(eid)) return 'green';
  const P = c.groups.length * RGT_CYCLE, t = ((simTime + c.off) % P + P) % P, k = Math.floor(t / RGT_CYCLE), w = t - k * RGT_CYCLE;
  return c.gOf.get(eid) !== k ? 'red' : w < RGT_GREEN ? 'green' : w < RGT_GREEN + RGT_AMBER ? 'amber' : 'red';
}
const rgtBack = j => rgtCtl(j.node).back.get(j.e.id) || 8;

// ---- a car's route ----
// a way that ends: a dead-end local road, or a main road to a town with no other road
function rgtDead(e, dir) {
  const end = e.ends?.[dir > 0 ? 1 : 0]; if (!end) return true;      // (nothing there: a dead end)
  if (end.town == null) return false;                                 // (a junction's: it goes on)
  const t = REG.R.towns[end.town]; return !t || t.roads.length < 2;
}
function rgtRoute(T, e, i, dir) {
  T.rt = { pts: [{ e, i, dir }], base: 0, jx: [], end: false, br: null }; T.g = 0; T.way = null; T.hold = T.stopAt = T.go = null;
  rgtGrow(T, 300); T.cur = rgtPt(T, 0);
}
const rgtPt = (T, r) => { const P = T.rt.pts; return P[clamp(Math.round(r) - T.rt.base, 0, P.length - 1)]; };
// on to `upto` (route metres): along its road to the next junction, then a road out of it at random (more often straight on)
function rgtGrow(T, upto) {
  const R = REG.R, rt = T.rt, P = rt.pts; let guard = 0;
  while (!rt.end && rt.base + P.length <= upto && guard++ < 60) {
    const last = P[P.length - 1], e = last.e, dir = last.dir, F = R.fine(e);
    if (!rt.br) rt.br = { b: R.branches(e, last.i, dir) };           // (this road's next junction, asked once)
    const br = rt.br.b, stop = br ? br.i : dir > 0 ? F.n - 1 : 0, room = Math.ceil(upto - rt.base - P.length) + 50;
    let k = last.i + dir, m = 0;
    for (; (dir > 0 ? k <= stop : k >= stop) && m < room; k += dir, m++) P.push({ e, i: k, dir });
    if (dir > 0 ? k <= stop : k >= stop) continue;                    // (more of it next time)
    rt.br = null;
    if (!br) { rt.end = true; break; }
    const k1 = P[P.length - 1].i, k0 = clamp(k1 - 6 * dir, 0, F.n - 1), hIn = Math.atan2(F.X[k1] - F.X[k0], F.Z[k1] - F.Z[k0]);
    const opts = [];
    for (const o of br.out) {
      if (rgtDead(o.e, o.dir)) continue;
      const G = R.fine(o.e), a = clamp(Math.round(o.i), 0, G.n - 1), b = clamp(a + 8 * o.dir, 0, G.n - 1);
      let t = Math.atan2(G.X[b] - G.X[a], G.Z[b] - G.Z[a]) - hIn; t = Math.atan2(Math.sin(t), Math.cos(t));
      if (Math.abs(t) < 2.6) opts.push({ o, t, w: Math.abs(t) < 0.5 ? 2 : 1 });   // (+: a left turn; no turning back)
    }
    if (!opts.length) { rt.end = true; break; }
    let u = TRAF.rnd() * opts.reduce((s, q) => s + q.w, 0), pick = opts[0];
    for (const q of opts) if ((u -= q.w) < 0) { pick = q; break; }
    const o = pick.o, G = R.fine(o.e), i0 = clamp(o.dir > 0 ? Math.ceil(o.i - 1e-6) : Math.floor(o.i + 1e-6), 0, G.n - 1);
    rt.jx.push({ r: rt.base + P.length - 1, node: br.node, e, dir, oe: o.e, od: o.dir, turn: pick.t });
    P.push({ e: o.e, i: i0, dir: o.dir });
  }
}
// what is behind it dropped (200 m kept)
function rgtTrim(T) {
  const rt = T.rt, d = Math.floor(T.g - rt.base - 200); if (d < 100) return;
  rt.pts.splice(0, d); rt.base += d; rt.jx = rt.jx.filter(j => j.r > rt.base);
}
// its place in the world: the road's middle there, the way it goes, its lane
function rgtAt(T) {
  const R = REG.R, P = T.rt.pts, k = clamp(Math.round(T.g) - T.rt.base, 0, P.length - 1), p = P[k], a = P[Math.max(0, k - 2)], b = P[Math.min(P.length - 1, k + 2)];
  const F = R.fine(p.e), Fa = R.fine(a.e), Fb = R.fine(b.e), tx = Fb.X[b.i] - Fa.X[a.i], tz = Fb.Z[b.i] - Fa.Z[a.i], l = Math.hypot(tx, tz) || 1;
  return { x: F.X[p.i] - END.ox, z: F.Z[p.i] - END.oz, tx: tx / l, tz: tz / l, lane: rgtLane(p.e) };
}
function rgtXZ(T) {
  if (T.act) return { x: T.c.pos.x, z: T.c.pos.z };
  if (T.crash?.p) return { x: T.crash.p[0] - END.ox, z: T.crash.p[2] - END.oz };
  return rgtAt(T);
}
// its next junction (the one it is in until it is 4 m past its middle), within `far` m
function rgtNextJ(T, far = 150) {
  for (const j of T.rt.jx) if (j.r + 4 > T.g) return j.r - T.g < far ? j : null;
  return null;
}
// the speed limit where it is, km/h
const rgtLim = T => { const p = T.cur || rgtPt(T, T.g); return REG.R.lim(p.e, p.dir)[p.i]; };
// the next car ahead on its road its way (in the world or not)
function rgtAhead(T) {
  const c = T.cur; if (!c) return null;
  let best = null, bd = 80;
  for (const o of TRAF.list) {
    if (o === T || !o.rt || o.park || !o.cur || o.cur.e !== c.e || o.cur.dir !== c.dir) continue;
    const d = (o.cur.i - c.i) * c.dir; if (d > 0 && d < bd) { bd = d; best = o; }
  }
  return best ? { o: best, gap: bd } : null;
}

// ---- may it go on at junction j? ----
function rgtHold(T, j) {
  const c = rgtCtl(j.node), dl = j.r - rgtBack(j) - T.g, v = Math.max(T.v || 0, 0);   // (dl: from its middle to the stop line)
  if (T.go === j.r || dl < -1) return false;                           // (on its way through)
  if (c.kind === 'light') {
    const s = rgtLight(c, j.e.id);
    if (s === 'red') return dl > v * v / 12 - 0.5;                     // (unless even 6 m/s² wouldn't stop it there)
    if (s === 'amber') return dl > v * v / 6 + 1;                      // (if 3 m/s² stops it)
    return j.turn > 0.5 && rgtOncoming(T, j, c);
  }
  if (c.kind === 'sign' && c.minor.has(j.e.id)) {
    if (c.minor.get(j.e.id) === 'stop' && T.stopAt !== j.r) return true;
    return rgtBusy(T, j, c);
  }
  return j.turn > 0.5 && rgtOncoming(T, j, c);
}
// U's junction at that node, if it is coming to it or in it: { j, d (to its middle) }
function rgtAtNode(U, node) {
  if (!U.rt || U.park) return null;
  for (const j of U.rt.jx) if (j.r + 12 > U.g) return j.node === node && j.r - U.g < 150 ? { j, d: j.r - U.g } : null;
  return null;
}
// a car with priority there (not one waiting at another line) coming within RGT_GAP s, or in the junction
function rgtBusy(T, j, c) {
  for (const U of TRAF.list) {
    if (U === T) continue;
    const a = rgtAtNode(U, j.node); if (!a) continue;
    if (c.minor.has(a.j.e.id) && U.go !== a.j.r) continue;            // (waiting too, or behind it)
    if (a.d < 12 || a.d / Math.max(U.v || 0, 1) < RGT_GAP) return true;
  }
  return rgtOurs(c, j, 0);
}
// turning left: an oncoming car going on (straight or right) coming within RGT_GAP s, or in the junction (oncoming: on its
// road the other way, or, at the lights, on a road green with it)
const rgtOpp = (c, j, e, dir) => e === j.e ? dir === -j.dir : c.kind === 'light' && c.gOf.get(e.id) === c.gOf.get(j.e.id);
function rgtOncoming(T, j, c) {
  for (const U of TRAF.list) {
    if (U === T) continue;
    const a = rgtAtNode(U, j.node); if (!a || !rgtOpp(c, j, a.j.e, a.j.dir) || a.j.turn > 0.5 || U.hold === a.j.r) continue;
    if (a.d < 12 || a.d / Math.max(U.v || 0, 1) < RGT_GAP) return true;
  }
  return rgtOurs(c, j, -1);
}
// ours: in the junction, or coming to it within RGT_GAP s (not on the road this one comes in by its way: behind it, or, for
// the oncoming, only on that road the other way)
function rgtOurs(c, j, way) {
  const cur = REG.cur;
  if (cur && cur.e === j.e && cur.dir === j.dir) return false;
  if (way && !(cur && rgtOpp(c, j, cur.e, cur.dir))) return false;
  const x = c.x - END.ox - car.pos.x, z = c.z - END.oz - car.pos.z, d = Math.hypot(x, z); if (d > 90) return false;
  if (d < 10) return true;
  const cl = (car.vel.x * x + car.vel.z * z) / (d || 1); return cl > 1 && d / cl < RGT_GAP;
}
// the marks: stopped at the line (a stop sign done), through the line (no turning back)
function rgtMarks(T, j) {
  if (!j) return;
  const dl = j.r - rgtBack(j) - T.g;
  if ((T.v || 0) < 0.8 && dl < 10 && dl > -2) T.stopAt = j.r;
  if (dl < 3 && T.hold !== j.r) T.go = j.r;
}

// ---- out of the world: on along its route by itself ----
function rgtRoll(T, dt) {
  if (T.crash) { T.v = 0; return; }
  rgtGrow(T, T.g + 250);
  let vt = T.cr * rgtLim(T) / 3.6;
  const j = rgtNextJ(T, 120);
  if (j) {
    const d = j.r - T.g; if (Math.abs(j.turn) > 0.5) vt = Math.min(vt, Math.sqrt(36 + 4 * Math.max(0, d - 8)));
    const h = rgtHold(T, j); T.hold = h ? j.r : null;
    if (h) vt = Math.min(vt, Math.sqrt(6 * Math.max(0, d - rgtBack(j) - 3)));
  } else T.hold = null;
  const nx = rgtAhead(T); if (nx && nx.gap - 6 < 15 + 2 * T.v) vt = Math.min(vt, nx.o.v * (nx.gap > 14 ? 1 : 0.5));
  T.v = Math.max(0, T.v + clamp(vt - T.v, -4 * dt, 1.5 * dt)); T.g += T.v * dt;
  const rt = T.rt; if (rt.end) T.g = Math.min(T.g, rt.base + rt.pts.length - 1);
  rgtTrim(T); T.cur = rgtPt(T, T.g); rgtMarks(T, j);
}
// a new place for it, out of sight: on a road RGT_NEAR to RGT_SPAWN m from ours and outside the world (near: 60 to 170 m, in
// it: the cars there at the start), its way not towards a dead end, 25 m from any other; false (it waits a second) if none
function rgtFar(T, near) {
  const R = REG.R, r = TRAF.rnd, cx = car.pos.x + END.ox, cz = car.pos.z + END.oz, d0 = near ? 60 : RGT_NEAR, d1 = near ? 170 : RGT_SPAWN;
  T.crash = null; trafHazards(T, false); T.bad = T.slow = 0; T.park = 0;
  for (let k = 0; k < 30; k++) {
    const a = r() * TAU, d = d0 + r() * (d1 - d0), nr = R.nearest(cx + Math.cos(a) * d, cz + Math.sin(a) * d, near ? 40 : 120); if (!nr) continue;
    const F = R.fine(nr.e), i = clamp(Math.round(nr.i), 3, F.n - 4), px = F.X[i], pz = F.Z[i], dd = Math.hypot(px - cx, pz - cz);
    if (dd < d0 - 20 || dd > d1 + 80 || (!near && rgtIn(px - END.ox, pz - END.oz, -30))) continue;
    let dir = nr.e.oneway ? 1 : r() < 0.5 ? 1 : -1; if (rgtDead(nr.e, dir) && !nr.e.oneway) dir = -dir; if (rgtDead(nr.e, dir)) continue;
    if (TRAF.list.some(o => o !== T && o.cur && o.cur.e === nr.e && Math.abs(o.cur.i - i) < 25)) continue;
    if (nr.e.nodes.some(q => Math.abs(q.s - i * F.ds) < 30)) continue;   // (not in a junction)
    rgtRoute(T, nr.e, i, dir); T.v = T.cr * R.lim(nr.e, dir)[i] / 3.6;
    return true;
  }
  T.rt = null; T.cur = null; T.park = 1; return false;
}
// all of them afresh (the region's start, a jump): a third in the world around ours, the others out of sight
function rgtReset() {
  TRAF.rnd = endRng(END.seed + '/traffic'); TRAF.brains.clear();
  const keys = trafKeys(), r = TRAF.rnd;
  for (let k = 0; k < TRAF.reg; k++) { const T = trafTake(keys[Math.floor(r() * keys.length)], 1); rgtFar(T, k < Math.ceil(TRAF.reg / 3)); }
}
// the card's − and +: one fewer (the furthest), one more (out of sight)
function rgtSet(code) {
  TRAF.reg = clamp(TRAF.reg + (code === '+' ? 1 : -1), 0, RGT_MAX); trafKeep();
  if (!END.reg) return;
  if (TRAF.list.length > TRAF.reg) {
    const far = T => { const p = rgtXZ(T); return T.rt ? Math.hypot(p.x - car.pos.x, p.z - car.pos.z) : 1e9; };
    const T = TRAF.list.reduce((a, b) => far(a) > far(b) ? a : b); TRAF.list.splice(TRAF.list.indexOf(T), 1); trafDrop(T);
  } else if (TRAF.list.length < TRAF.reg) { const keys = trafKeys(); rgtFar(trafTake(keys[Math.floor(TRAF.rnd() * keys.length)], 1)); }
}

// ---- its way in the world: the route around it, the corners at junctions rounded ----
function rgtWay(T) {
  const R = REG.R, E = END, rt = T.rt; rgtGrow(T, T.g + RGT_AHEAD + 30);
  const a = Math.max(rt.base, Math.floor(T.g) - RGT_BACK), b = Math.min(rt.base + rt.pts.length - 1, Math.floor(T.g) + RGT_AHEAD), n = b - a + 1;
  if (n < 12) return null;
  const X = new Float64Array(n), Z = new Float64Array(n), lim = new Float32Array(n), ln = new Float32Array(n), FS = new Map();
  for (let k = 0; k < n; k++) {
    const p = rt.pts[a + k - rt.base], key = p.e.id + p.dir; let F = FS.get(key); if (!F) FS.set(key, F = { F: R.fine(p.e), L: R.lim(p.e, p.dir) });
    X[k] = F.F.X[p.i] - E.ox; Z[k] = F.F.Z[p.i] - E.oz; lim[k] = F.L[p.i]; ln[k] = -rgtLane(p.e);
  }
  for (const j of rt.jx) {                                             // (a quadratic Bézier through each corner: L m each side)
    if (Math.abs(j.turn) < 0.25) continue;
    const m = j.r - a, L = Math.round(clamp(5 + 6 * Math.abs(j.turn), 7, 15)); if (m - L < 0 || m + L >= n) continue;
    const ax = X[m - L], az = Z[m - L], cx = X[m], cz = Z[m], bx = X[m + L], bz = Z[m + L];
    for (let q = -L + 1; q < L; q++) { const t = (q + L) / (2 * L), u = 1 - t; X[m + q] = u * u * ax + 2 * u * t * cx + t * t * bx; Z[m + q] = u * u * az + 2 * u * t * cz + t * t * bz; }
  }
  const lane = new Float32Array(n);                                    // (from a lane of one road to another's smoothly)
  for (let k = 0; k < n; k++) { let s = 0, c = 0; for (let q = Math.max(0, k - 10); q <= Math.min(n - 1, k + 10); q++) { s += ln[q]; c++; } lane[k] = s / c; }
  const P = new Array(n);
  for (let k = 0; k < n; k++) {
    const i0 = Math.max(0, k - 1), i1 = Math.min(n - 1, k + 1), tx = X[i1] - X[i0], tz = Z[i1] - Z[i0], l = Math.hypot(tx, tz) || 1;
    P[k] = { x: X[k], z: Z[k], tx: tx / l, tz: tz / l, k: 0, v: 30, acc: 4.2, brk: 7.5, top: 50 };
  }
  const kr = new Float32Array(n), at = i => P[clamp(i, 0, n - 1)];      // (its bends: trafPath's)
  for (let i = 0; i < n; i++) { const p = at(i - 3), q = at(i + 3); kr[i] = Math.asin(clamp(p.tx * q.tz - p.tz * q.tx, -1, 1)) / 6; }
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -4; j <= 4; j++) s += kr[clamp(i + j, 0, n - 1)]; P[i].k = -s / 9; }
  for (let i = 0; i < n; i++) { const k = Math.abs(P[i].k); if (k > 1e-3) lim[i] = Math.min(lim[i], Math.max(15, Math.sqrt(3 / k) * 3.6)); }   // (a corner: at 3 m/s² across)
  return { key: 'traffic', P, n, ds: 1, len: n, s0: 0, open: true, r0: a, limK: lim, laneE: lane, ox: E.ox, oz: E.oz, cache: {} };
}
// its way, built again if the world moved or it has gone 100 m on
function rgtWayFor(T, force) {
  const w = T.way;
  if (!force && w && w.ox === END.ox && w.oz === END.oz && T.g - w.r0 < RGT_BACK + 100) return w;
  const nw = rgtWay(T); if (!nw) return w;
  T.way = nw; if (T.st.i >= 0) T.st.i = clamp(Math.round(T.g) - nw.r0, 0, nw.n - 1);
  return nw;
}

// ---- each frame (trafFrame's, in a region) ----
function rgtFrame(dt) {
  for (const T of TRAF.list) if (!T.act) {
    if (!T.rt) { if ((T.park -= dt) <= 0) rgtFar(T); continue; }       // (waiting for a place)
    rgtRoll(T, dt);
    const p = rgtXZ(T), d = Math.hypot(p.x - car.pos.x, p.z - car.pos.z);
    if (d > RGT_FAR || (T.rt.end && T.g >= T.rt.base + T.rt.pts.length - 40)) rgtFar(T);
    else if (rgtIn(p.x, p.z) && !END.todo.length) trafEnter(T);
  }
  if (!TRAF.act.length) return;
  const all = trafSnaps(null);
  for (const T of TRAF.act) {
    if (T.crash) { T.c.rivalCtl = trafStopped(Math.abs(T.v)); aiRvSwap(T); try { readInput(dt); } finally { aiRvSwap(T); } continue; }
    T.dAcc += dt;
    if (T.dAcc >= AI_DT) {
      T.dAcc = Math.min(T.dAcc - AI_DT, AI_DT);
      const W = rgtWayFor(T);
      if (W) {
        const k = TRAF.act.indexOf(T), snaps = [{ x: car.pos.x, z: car.pos.z, vx: car.vel.x, vz: car.vel.z }, ...all.filter((_, q) => q !== k)];
        const j = rgtNextJ(T, 150), h = j && rgtHold(T, j); T.hold = h ? j.r : null; rgtMarks(T, j);
        if (h) {                                                      // (the stop line: a car standing just past it)
          const q = clamp(Math.round(j.r - rgtBack(j) + 6) - W.r0, 0, W.n - 1), p = W.P[q], e = W.laneE[q];
          snaps.push({ x: p.x + p.tz * e, z: p.z - p.tx * e, vx: 0, vz: 0 });
        }
        trafDecide(T, snaps);
      }
    }
    aiRvSwap(T); try { readInput(dt); } finally { aiRvSwap(T); }
  }
}
// after the frame's steps (trafLate's): where each is along its route; an accident (as on the endless road); standing 25 s
// with nothing to wait for: again out of sight; out of the world: on by itself
function rgtLate(dt) {
  for (const T of TRAF.act.slice()) {
    const W = T.way; if (!W) continue;
    T.c.grace = Math.max(0, T.c.grace - dt);
    AI_PATH = W; try { aiTrack(T.st, T.c.pos.x, T.c.pos.z); } finally { AI_PATH = null; }
    T.g = W.r0 + T.st.i; T.cur = rgtPt(T, T.g); const fw = T.f[1]; T.v = Math.max(0, T.c.vel.x * fw.x + T.c.vel.z * fw.z);
    rgtTrim(T);
    if (!T.crash) {
      const d = T.c.dmg; let dm = 0; for (const k in d) dm += d[k];
      const why = T.c.wrecked ? 'wrecked' : T.f[0].y < 0.3 ? 'overturned' : dm >= TRAF_CRASH_DMG ? 'damaged' : null;
      T.bad = Math.abs(T.st.lat - W.laneE[T.st.i]) > 7 ? T.bad + dt : 0;
      if (why || T.bad > 3) trafCrash(T, why || 'off the road');
    }
    if (!T.crash) {
      const nx = rgtAhead(T), waits = T.hold != null || (nx && nx.gap < 30);
      T.slow = waits ? 0 : T.v < 0.5 && !T.c.rivalCtl.brake ? T.slow + dt : T.v < 0.5 ? T.slow + dt * 0.25 : 0;
    }
    if (T.slow > 25) { trafLeave(T); rgtFar(T); }
    else if (!rgtIn(T.c.pos.x, T.c.pos.z, -8)) trafLeave(T);
  }
}
// the world moved: their ways with it
function rgtShift() { for (const T of TRAF.act) if (T.rt) rgtWayFor(T, true); }

// ---- what is shown: the card's row, the minimap's dots, over each car, the module's state ----
function rgtRow() {
  const nets = Object.keys(VEHICLE_LIST).filter(k => ROAD_CARS[k] && trafBrainOf(k)), b = (c, t) => `<button type="button" data-rgt="${c}" style="padding:0 7px">${t}</button>`;
  const hits = END.run?.hits || 0, s = (c, t, on) => `<button type="button" data-end="${c}" title="${c === 'ss' ? 'Each car\'s speed, and the limit there' : 'What each car sees: its network\'s inputs and outputs as the lab shows them (a scripted one: the car ahead, the speed it aims at)'}" style="padding:0 7px${on ? ';background:#58d6e6;color:#0b1014' : ''}">${t}</button>`;
  return `<div class="row" style="font-size:12px;margin-top:4px;align-items:center" title="Cars on the region's roads around yours, each with a route of its own: they keep to the limits, wait at red lights, stop and give way at the signs"><span>traffic</span><span style="white-space:pre">${b('-', '−')} ${String(TRAF.reg).padStart(2)} cars ${b('+', '+')}</span></div>`
    + (!TRAF.reg ? '' : `<div style="font-size:11px;opacity:.8;max-width:260px">${nets.length ? `driven by their own networks: ${nets.map(k => mpEsc(ROAD_CARS[k].short || ROAD_CARS[k].name)).join(', ')}` : 'no car has a normal-driving network yet: a simple driver drives them (the lab: driving normal, then Use for traffic)'}</div>`
    + `<div class="row" style="font-size:12px;align-items:center"><span>show over them</span><span>${s('ss', 'speed', TRAF.show.speed)} ${s('si', 'inputs', TRAF.show.inputs)}</span></div>`
    + `<div class="row" style="font-size:12px${hits ? ';color:#ffb27a' : ''}"><span style="white-space:pre">contacts ${String(hits).padStart(3)}</span></div>`);
}
if (!AI_WK) {
  document.head.insertAdjacentHTML('beforeend', '<style>#timer [data-rgt]{pointer-events:auto;cursor:pointer}</style>');
  timerEl.addEventListener('pointerdown', e => {
    const b = e.target.closest("[data-rgt]"); if (!b || !END.reg || e.button) return;
    e.preventDefault(); e.stopPropagation(); b.blur(); rgtSet(b.dataset.rgt);
  });
}
function rgtMap(c) {
  if (!mapB) return;
  for (const T of TRAF.list) {
    if (!T.rt) continue;
    const p = rgtXZ(T), [mx, my] = mapXY(p.x, p.z); if (mx < 0 || my < 0 || mx > mapCv.width || my > mapCv.height) continue;
    c.fillStyle = T.crash ? '#ff4a3a' : T.hold != null ? '#ffcf5a' : '#e9edf1'; c.beginPath(); c.arc(mx, my, 4.5, 0, TAU); c.fill();
  }
}
// what it is doing, for its label: its road, and why it waits
function rgtSay(T) {
  const kind = T.cur ? (T.cur.e.cls === 'main' ? 'main road' : 'local road') : 'road', j = T.hold != null && T.rt ? rgtNextJ(T, 150) : null;
  if (!j) return kind;
  const c = rgtCtl(j.node), why = c.kind === 'light' ? (rgtLight(c, j.e.id) === 'green' ? 'turning left: lets the oncoming by' : 'waits at the red light')
    : c.minor.has(j.e.id) ? (c.minor.get(j.e.id) === 'stop' && T.stopAt !== j.r ? 'stops at the stop sign' : 'gives way') : 'turning left: lets the oncoming by';
  return `${kind} · ${why}`;
}
const rgtWhy = T => { const s = rgtSay(T), k = s.indexOf(' · '); return k < 0 ? null : s.slice(k + 3); };
// the module's state: the count, and each car in the world (its model, its road, how far from ours, its speed, whether a
// network drives it, why it waits, its accident)
function rgtState() {
  return { cars: TRAF.reg, list: TRAF.act.map(T => ({ car: T.key, road: T.cur ? T.cur.e.cls : null, distance: Math.round(Math.hypot(T.c.pos.x - car.pos.x, T.c.pos.z - car.pos.z)),
    speed: Math.round(T.v * 36) / 10, net: !!trafBrainOf(T.key), waits: T.hold != null ? rgtWhy(T) : null, accident: T.crash ? T.crash.why : null })) };
}

// ---- the signs at the junctions in the world: stop, give way, the traffic lights (their lamps each frame); the stop lines ----
function rgtTex(kind) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  if (kind === 'stop') {
    g.fillStyle = '#c8161b'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4, x = 64 + Math.cos(a) * 57, y = 64 + Math.sin(a) * 57; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 38px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('STOP', 64, 66);
  } else {
    const tri = (r, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(64 - r * 0.866, 64 - r * 0.5); g.lineTo(64 + r * 0.866, 64 - r * 0.5); g.lineTo(64, 64 + r); g.closePath(); g.fill(); };
    if (kind === 'yield') { tri(62, '#c8161b'); tri(40, '#fff'); } else tri(62, '#777a7e');
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function rgtSigns() {
  if (AI_WK || !END.reg) return;
  if (RGT.sig) { scene.remove(RGT.sig); RGT.sig.traverse(o => { if (o.geometry?.userData.own) o.geometry.dispose(); }); RGT.sig = null; }
  RGT.lamps.length = 0;
  const E = END, R = REG.R, m = HALF - 12, G = RGT.sig = new THREE.Group(); G.name = 'region junctions'; scene.add(G);
  const geo = RGT.geo ||= { pole: new THREE.CylinderGeometry(0.045, 0.045, 1, 6).translate(0, 0.5, 0), oct: new THREE.CircleGeometry(0.4, 8, Math.PI / 8), tri: new THREE.PlaneGeometry(0.95, 0.95),
    head: new THREE.BoxGeometry(0.34, 0.98, 0.22), lamp: new THREE.CircleGeometry(0.115, 18), visor: new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14, 1, true, -Math.PI / 2, Math.PI) };
  const mat = RGT.mat ||= { stop: new THREE.MeshStandardMaterial({ map: rgtTex('stop'), roughness: 0.55 }), yield: new THREE.MeshStandardMaterial({ map: rgtTex('yield'), roughness: 0.55, transparent: true, alphaTest: 0.5 }),
    yieldBack: new THREE.MeshStandardMaterial({ map: rgtTex('back'), roughness: 0.6, transparent: true, alphaTest: 0.5 }), back: new THREE.MeshStandardMaterial({ color: 0x777a7e, roughness: 0.6, metalness: 0.3 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.5, metalness: 0.4 }), head: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.7 }),
    off: new THREE.MeshBasicMaterial({ color: 0x26292c }), red: new THREE.MeshBasicMaterial({ color: 0xff3020, toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: 0xffb21c, toneMapped: false }), green: new THREE.MeshBasicMaterial({ color: 0x35ff7a, toneMapped: false }),
    line: new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.75, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
  const seen = new Set(), lines = [];
  for (const e of R.edgesIn(E.ox - m, E.oz - m, E.ox + m, E.oz + m)) for (const q of e.nodes) {
    if (seen.has(q.j)) continue; seen.add(q.j);
    const c = rgtCtl(q.j); if (c.kind === 'none' || Math.abs(c.x - E.ox) > m || Math.abs(c.z - E.oz) > m) continue;
    for (const b of c.L) {
      const f = R.edge(b.e), kind = c.kind === 'light' ? 'light' : c.minor.get(f.id); if (!kind) continue;
      const F = R.fine(f), iN = b.s / F.ds, back = c.back.get(f.id) / F.ds;
      for (const dir of [1, -1]) {
        if ((dir > 0 ? iN < back + 3 : iN > F.n - 1 - back - 3) || (f.oneway && dir < 0)) continue;   // (no road coming in that way)
        const iS = clamp(Math.round(iN - dir * back), 1, F.n - 2), tx = (F.X[iS + 1] - F.X[iS - 1]) * dir, tz = (F.Z[iS + 1] - F.Z[iS - 1]) * dir, l = Math.hypot(tx, tz) || 1, ux = tx / l, uz = tz / l;
        const cx = F.X[iS] - E.ox, cz = F.Z[iS] - E.oz, off = f.half + 1.1, x = cx - uz * off, z = cz + ux * off, rot = Math.atan2(-ux, -uz);
        if (Math.abs(x) > m || Math.abs(z) > m) continue;
        const y = heightAt(x, z), S = new THREE.Group(); S.position.set(x, y, z); S.rotation.y = rot; G.add(S);
        const pole = new THREE.Mesh(geo.pole, mat.pole); pole.scale.y = kind === 'light' ? 2.9 : 2.25; pole.castShadow = true; S.add(pole);
        if (kind === 'light') {
          const h = new THREE.Mesh(geo.head, mat.head); h.position.set(0, 2.55, 0.06); h.castShadow = true; S.add(h);
          const L = [0.3, 0, -0.3].map(dy => { const a = new THREE.Mesh(geo.lamp, mat.off); a.position.set(0, 2.55 + dy, 0.175); S.add(a); const v = new THREE.Mesh(geo.visor, mat.head); v.position.set(0, 2.55 + dy + 0.02, 0.22); S.add(v); return a; });
          RGT.lamps.push({ c, eid: f.id, m: L, st: '' });
        } else {
          const st = kind === 'stop', a = new THREE.Mesh(st ? geo.oct : geo.tri, st ? mat.stop : mat.yield); a.position.set(0, 2.0, 0.05); if (!st) a.scale.setScalar(0.85); S.add(a);
          const bk = new THREE.Mesh(st ? geo.oct : geo.tri, st ? mat.back : mat.yieldBack); bk.rotation.y = Math.PI; bk.position.set(0, 2.0, 0.045); if (!st) bk.scale.setScalar(0.85); S.add(bk);
        }
        // the line across its lane: solid at a stop or the lights, dashed to give way
        const w0 = 0.3, w1 = f.half - 0.4, dash = kind === 'yield';
        for (let s = w0; s < w1 - 0.05; s += dash ? 1.0 : w1) {
          const s1 = Math.min(w1, dash ? s + 0.55 : w1), ax = cx - uz * s, az = cz + ux * s, bx = cx - uz * s1, bz = cz + ux * s1, hw = 0.22;
          lines.push([ax - ux * hw, az - uz * hw, bx - ux * hw, bz - uz * hw, ax + ux * hw, az + uz * hw, bx + ux * hw, bz + uz * hw]);
        }
      }
    }
  }
  if (lines.length) {
    const pos = [], y = (x, z) => heightAt(x, z) + 0.014;
    for (const [ax, az, bx, bz, cx, cz, dx, dz] of lines) pos.push(ax, y(ax, az), az, cx, y(cx, cz), cz, bx, y(bx, bz), bz, bx, y(bx, bz), bz, cx, y(cx, cz), cz, dx, y(dx, dz), dz);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.userData.own = true;
    const M = new THREE.Mesh(g, mat.line); M.renderOrder = 1; M.receiveShadow = true; M.frustumCulled = false; G.add(M);
  }
  rgtLamps(true);
}
// the lamps as the lights are now
function rgtLamps(all) {
  if (AI_WK || !RGT.lamps.length) return;
  const M = RGT.mat;
  for (const L of RGT.lamps) {
    const s = rgtLight(L.c, L.eid); if (s === L.st && !all) continue;
    L.st = s; L.m[0].material = s === 'red' ? M.red : M.off; L.m[1].material = s === 'amber' ? M.amber : M.off; L.m[2].material = s === 'green' ? M.green : M.off;
  }
}
function rgtOff() { if (RGT.sig) { scene.remove(RGT.sig); RGT.sig = null; } RGT.lamps.length = 0; }
