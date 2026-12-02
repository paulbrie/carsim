// ---------- normal driving and traffic (#383) ----------
// NORMAL DRIVING (the lab's "driving: normal", AI_CFG.style): a network that drives as people do on a road, not round a
// circuit as fast as it goes. What it follows is the right lane's middle (aiLane: AI_LANE right of the course's centre, in
// place of the racing line), its pace notes are the speed limits (aiLimits: the endless road's signs; on a course the same
// rule from its bends, aiLimitsLoop), and it sees the car ahead in its lane (the input `lead`, aiLeadIn: how near, how
// fast it closes on it, the headway, the time to reach it). A drive is scored as a race's (metres, the lap) less what a
// careful driver doesn't do (AI_PEN's normal keys, AI_PEN_N: seconds over the limit, metres out of its lane, seconds of
// harsh g, seconds closer than 1 s behind the car ahead), and touching the car ahead ends it (a crash). Part of a
// generation's tries (AI_CFG.leadShare) have a car ahead (aiLeadScen): a kinematic one on the lane, cruising, slowing,
// braking to a stop or standing; the exam is a lap behind one that stops and slows at set places (aiLeadExam). Its
// training is another than the racing one (aiSig: +normal), and a saved network keeps its style (AI_CFG).
// TRAFFIC (the endless road's card): cars on the road, the same way as ours and oncoming (TRAF.same, TRAF.onc), each a
// whole car with the physics (the rival's shape: aiCarState, swapped in by aiRvSwap for its steps), driven by its own
// model's normal-driving network (Use for traffic in the lab: carsim.traffic.nets; else the newest normal training of it
// in this browser), or, for want of any, by a plain scripted driver (trafScript). Only those near enough are in the
// world (it is 400 m square: TRAF_EDGE); the others move on along the road by themselves (their road index g, their
// speed v) until they come into it. A car reads its way along the road (TRAF.pathF, the oncoming TRAF.pathR: the road
// reversed) as a network reads a course: botPath gives it (AI_PATH) while it decides. The world moving (endShift) moves
// them (trafShift) and the ways are rebuilt with the stretch (endSlice: trafPaths). Not in races, the editor or workers;
// placed from the road's seed (TRAF.rnd): the same road, the same traffic.
// ACCIDENTS (#386): a car wrecked, on its side or roof, damaged (TRAF_CRASH_DMG over its zones) or off the road for 3 s has
// had an accident (T.crash): it stays where it is, stops driving (brakes to a standstill, then the handbrake alone: the brake
// pedal at a standstill is reverse) and blinks its hazard lights (trafHazards: its own lamps, #389; none on a wreck). It is not taken away: out of the world it
// keeps its place (T.crash.p, .q: in the world's own coordinates, so endShift needn't move it) and comes back into it there,
// dents and all; only once ours has left it far behind (trafFrame's recycling) is it a new car again ahead (trafFar). The
// cars behind it in its lane brake for it and wait (standing behind one is not being stuck).
const AI_LANE = ROAD_HALF * 0.375;                                       // the lane's middle: 2.25 m right of the road's (lanes of 4.5 m)
const AI_LANE_OUT = 1.3;                                                 // out of its lane: its side over the lane's line
const AI_LEAD_FAR = 100, AI_LEAD_LEN = 4.8;                              // the car ahead is seen so far (bumper to bumper); two half-lengths
const AI_LEAD_EXAM = 'normal1';                                         // the exam's version (its car ahead's program)
const AI_PEN_N = ['limit', 'lane', 'harsh', 'close'];                   // AI_PEN's normal-driving keys
function aiNormal() { return AI_CFG.style === 'normal'; }
// the penalties as an exam's kind has them: a race's without the normal ones (their kind as before #383)
function aiPenKey() { const p = {}; for (const k in AI_PEN) if (aiNormal() || !AI_PEN_N.includes(k)) p[k] = AI_PEN[k]; return JSON.stringify(p); }
// an open way (the endless road's stretch, a traffic car's way): no wrapping round from its end to its start
function aiOpen(Pt) { return !!Pt.open || (END.on && !!TRACK.open && Pt.key === TRACK); }

// the right lane as the line it follows: the course's points, AI_LANE to the right (botPath's tangents and bends)
function aiLane() {
  const Pt = botPath();
  if (AI.lineFor === Pt && AI.lineKey === 'lane') return AI.line;
  const P = Pt.P, n = Pt.n, e = new Float32Array(n).fill(-AI_LANE), x = new Float32Array(n), z = new Float32Array(n), tx = new Float32Array(n), tz = new Float32Array(n), k = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = P[i]; x[i] = p.x + p.tz * e[i]; z[i] = p.z - p.tx * e[i]; tx[i] = p.tx; tz[i] = p.tz; k[i] = p.k; }
  AI.lineFor = Pt; AI.lineKey = 'lane';
  return AI.line = { e, x, z, tx, tz, k, ds: Pt.ds, len: Pt.len, lane: true };
}
// the speed limit at each of the course's points, m/s
function aiLimits() {
  const Pt = botPath();
  if (AI.limFor === Pt) return AI.limV;
  const n = Pt.n, v = new Float32Array(n);
  if (Pt.roadS) for (let i = 0; i < n; i++) v[i] = endLim(Math.max(0, Pt.roadS[i])) / 3.6;                       // (a traffic car's way)
  else if (END.on && TRACK.open && END.sl && Pt.key === TRACK) for (let i = 0; i < n; i++) v[i] = endLim(END.sl.s0 + Math.round(i * Pt.ds)) / 3.6;   // (the road's stretch: its signs)
  else { const L = aiLimitsLoop(Pt); for (let i = 0; i < n; i++) v[i] = L[i] / 3.6; }
  AI.limFor = Pt;
  return AI.limV = v;
}
// A course's limits (km/h), by the endless road's rule (endLim: change one, change the other): in a bend what it takes at
// an easy END_ALAT across, rounded down to a sign (20 for a course's hairpins, under the road's 30); posted as far before
// it as END_DEC slows from 110 to it, lifted 25 m after; a higher limit that would last under END_JOIN m is not posted.
// Each point by its own bend (the course's curvature there, botPath's), round the lap
function aiLimitsLoop(Pt) {
  const P = Pt.P, n = Pt.n, ds = Pt.ds, z = new Uint8Array(n).fill(110), wrap = i => ((i % n) + n) % n;
  const sign = v => v * 3.6 < 29.5 ? 20 : endQ(v);
  for (let j = 0; j < n; j++) {
    const L = sign(Math.sqrt(END_ALAT / Math.max(Math.abs(P[j].k), 1e-5))); if (L >= 110) continue;
    const pre = Math.round((END_VMAX ** 2 - (L / 3.6) ** 2) / (2 * END_DEC) / ds), post = Math.round(25 / ds);
    for (let t = j - pre; t <= j + post; t++) { const k = wrap(t); if (L < z[k]) z[k] = L; }
  }
  const J = Math.min(n - 1, Math.round(END_JOIN / ds)), e = new Uint8Array(n), out = new Uint8Array(n);
  for (let j = 0; j < n; j++) { let m = 255; for (let t = j; t <= j + J; t++) { const q = z[wrap(t)]; if (q < m) m = q; } e[j] = m; }
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i - J; j <= i; j++) { const q = e[wrap(j)]; if (q > m) m = q; } out[i] = m; }
  return out;
}
// (the limit d metres on from the start line, as aiLineAt counts)
function aiLimAt(d) { const Pt = botPath(); aiLineAt(0); return aiLimits()[((AI.s0 + Math.round(d / Pt.ds)) % Pt.n + Pt.n) % Pt.n]; }

// ---- the car ahead ----
// the other cars as the one deciding sees them ({ x, z, vx, vz }): a traffic car's (TRAF.me), a try's car ahead, or the
// traffic for ours driving on the endless road
function aiOthers() {
  if (TRAF.me) return TRAF.me;
  if (AI.ep) return AI.ep.lc ? [AI.ep.lc] : [];
  return END.on && TRAF.act.length ? trafSnaps(null) : [];
}
// the nearest car ahead in its lane, within AI_LEAD_FAR m along the course: { gap (bumper to bumper, m), v (its speed along
// the course), x, z } or null. In its lane: across the course, within 2.8 m of the line it follows there
function aiLeadFind(bi) {
  const O = aiOthers(); if (!O.length || bi < 0) return null;
  const Pt = botPath(), P = Pt.P, n = Pt.n, ds = Pt.ds, RL = aiLine(), open = aiOpen(Pt), far = Math.ceil((AI_LEAD_FAR + AI_LEAD_LEN + 3) / ds), reach = (far * ds + 15) ** 2;
  let best = null;
  for (const o of O) {
    const ex = o.x - P[bi].x, ez = o.z - P[bi].z; if (ex * ex + ez * ez > reach) continue;
    let jo = -1, kk = 0, bd = Infinity;
    for (let k = -2; k <= far; k++) {
      let j = bi + k; if (open) { if (j < 0 || j >= n) continue; } else j = ((j % n) + n) % n;
      const q = P[j], d = (q.x - o.x) ** 2 + (q.z - o.z) ** 2; if (d < bd) { bd = d; jo = j; kk = k; }
    }
    if (jo < 0 || bd > 64) continue;                                     // (not on the course here)
    const q = P[jo], lat = (o.x - q.x) * q.tz - (o.z - q.z) * q.tx;
    if (Math.abs(lat - (RL ? RL.e[jo] : 0)) > 2.8) continue;            // (another lane: the oncoming, a car passing)
    const gc = kk * ds; if (gc < 2.5) continue;                          // (alongside, behind)
    const gap = Math.max(0, gc - AI_LEAD_LEN);
    if (!best || gap < best.gap) best = { gap, v: o.vx * q.tx + o.vz * q.tz, x: o.x, z: o.z };
  }
  return best;
}
// the input: how near it is (1 touching, 0 at AI_LEAD_FAR m or none), how fast we close on it (/10 m/s), the headway (1 at
// 0 s, 0 at 3 s or more), the time to reach it at that closing speed (1 at 0 s, 0 at 5 s or more; 0 if not closing)
function aiLeadIn(j, bi, v) {
  const f = AI.leadSeen = aiLeadFind(bi);
  if (!f) { aiX[j] = aiX[j + 1] = aiX[j + 2] = aiX[j + 3] = 0; return j + 4; }
  const cl = v - f.v;
  aiX[j] = clamp(1 - f.gap / AI_LEAD_FAR, 0, 1);
  aiX[j + 1] = clamp(cl / 10, -2, 2);
  aiX[j + 2] = clamp(1 - f.gap / Math.max(Math.abs(v), 0.5) / 3, 0, 1);
  aiX[j + 3] = cl > 0.2 ? clamp(1 - f.gap / cl / 5, 0, 1) : 0;
  return j + 4;
}

// ---- a try's car ahead: kinematic, on the lane, cruising at a share of the limits (cr); an event: slowing at dec to `to`
// of that (0: stopping), held there `hold` s, then on again; a try's after t s, the exam's at places on the lap (atD) ----
// a generation's (AI_CFG.leadShare of them in normal mode; Math.random: the tab plans, the workers get it with the job)
function aiLeadScen() {
  if (Math.random() >= AI_CFG.leadShare) return null;
  const r = Math.random, u = r(), kind = u < 0.25 ? 'cruise' : u < 0.6 ? 'brake' : u < 0.8 ? 'slow' : 'stopped';
  const lc = { kind, gap: kind === 'stopped' ? 40 + r() * 100 : 8 + r() * 25, gapS: kind === 'stopped' ? 1.5 : 0.8 + r() * 1.4, v0: kind === 'stopped' ? 0 : 0.5 + r() * 0.4,
    cr: kind === 'stopped' ? 0 : 0.55 + r() * 0.4, lat: (r() - 0.5) * 0.6, ev: null, evD: null };
  if (kind === 'brake') lc.ev = { t: 1.5 + r() * 7, dec: 3 + r() * 5, to: 0, hold: r() < 0.5 ? 1e9 : 2 + r() * 4 };
  if (kind === 'slow') lc.ev = { t: 1.5 + r() * 7, dec: 1.5 + r() * 2.5, to: 0.25 + r() * 0.35, hold: 3 + r() * 6 };
  return { kind: 'lead', myLat: -AI_LANE, lc };
}
// the exam's (normal mode): 40 m ahead on the grid, at 0.9 of the limits; a hard stop a third of the way round (6 m/s²,
// 3 s standing), a slowing to 0.4 of them two thirds round (2.5 m/s², 6 s); every lap. null: a race's exam (none)
const aiLeadExam = () => !aiNormal() ? null : { kind: 'lead', myLat: -AI_LANE, lc: { kind: 'exam', gap: 40, gapS: 0, v0: 0, cr: 0.9, lat: 0, ev: null,
  evD: [{ at: 0.33, dec: 6, to: 0, hold: 3 }, { at: 0.67, dec: 2.5, to: 0.4, hold: 6 }] } };
// the episode's normal-driving books (E.nm), and its car ahead (E.lc), placed ahead of ours (gapS: seconds at our speed more)
function aiNormStart(E, sc, d) {
  E.nm = { fast: 0, laneM: 0, harsh: 0, close: 0 };
  const lc = sc?.lc; if (!lc) return;
  const v0 = Math.hypot(car.vel.x, car.vel.z), s = (d || -8) + AI_LEAD_LEN + lc.gap + lc.gapS * v0;
  E.lc = { p: lc, s, v: Math.min(lc.v0, lc.cr) * aiLimAt(s), t: 0, ev: null, u: null, x: 0, z: 0, y: 0, fx: 0, fz: 1, vx: 0, vz: 0 };
  aiLcPose(E.lc);
}
// its place on the lane, its heading and velocity, the ground's height under it
function aiLcPose(L) {
  const Pt = botPath(), P = Pt.P, n = Pt.n, RL = aiLane(), f = AI.s0 + L.s / Pt.ds, i0 = Math.floor(f), t = f - i0, a = ((i0 % n) + n) % n, b = (a + 1) % n, o = L.p.lat || 0;
  const tx = lerp(P[a].tx, P[b].tx, t), tz = lerp(P[a].tz, P[b].tz, t), tl = Math.hypot(tx, tz) || 1;
  L.fx = tx / tl; L.fz = tz / tl;
  L.x = lerp(RL.x[a], RL.x[b], t) + L.fz * o; L.z = lerp(RL.z[a], RL.z[b], t) - L.fx * o;
  L.vx = L.fx * L.v; L.vz = L.fz * L.v;
  L.y = surfaceAt(L.x, L.z, car.pos.y + 4);
}
// dt on: its speed (the limits eased to at 2 / 3 m/s², or its event), its place
function aiLcStep(L, dt) {
  const p = L.p, cruise = p.cr * aiLimAt(L.s);
  if (!L.ev && p.ev && L.t >= p.ev.t && !L.done) { L.ev = { ...p.ev, ph: 0 }; L.done = true; }
  if (p.evD) {                                                           // (the exam's: as it passes their places, each lap)
    const len = botPath().len, u = (L.s / len % 1 + 1) % 1;
    if (L.u != null && !L.ev) for (const e of p.evD) if ((L.u < e.at && u >= e.at) || (L.u > u && (e.at > L.u || e.at <= u))) { L.ev = { ...e, ph: 0 }; break; }
    L.u = u;
  }
  const ev = L.ev;
  if (ev) {
    const tgt = ev.to * cruise;
    if (ev.ph === 0) { L.v = Math.max(tgt, L.v - ev.dec * dt); if (L.v <= tgt + 1e-3) ev.ph = 1; }
    else { L.v = tgt; if ((ev.hold -= dt) <= 0) L.ev = null; }
  } else L.v = L.v < cruise ? Math.min(cruise, L.v + 2 * dt) : Math.max(cruise, L.v - 3 * dt);
  L.s += L.v * dt; L.t += dt;
}
// a physics step's worth (in aiStep's, after ours): it moves on; touching it is a crash (the try ends: aiStep's 'crash')
function aiLcSub(E, dt) {
  const L = E.lc; aiLcStep(L, dt); aiLcPose(L);
  if (Math.abs(car.pos.y - L.y) > 2.5) return;
  const A = ccOurs(CC.a), O = ccBody(CC.b, L.x, L.z, L.fx, L.fz, 0.95, 2.4, -2.4, L.vx, L.vz, 0, 0, 0), H = ccSolve(A, O);
  if (!H) return;
  ccOursBack(A);
  if (H.vn > 1.5) aiCarDent(H.nx, H.nz, (H.cx - car.pos.x) * A.fx + (H.cz - car.pos.z) * A.fz, H.vn);
  E.crash = true; E.hitV = Math.max(E.hitV || 0, H.vn || 0);
}
// a step's books (after the physics): over the limit, out of its lane, harsh, too close behind the car ahead
function aiNormTally(E, sp) {
  const N = E.nm, bi = E.st.i; if (bi < 0) return;
  const v = car.vel.x * fwd.x + car.vel.z * fwd.z;
  if (v > aiLimits()[bi] + 5 / 3.6) N.fast += AI_DT;
  if (Math.abs(E.st.lat + AI_LANE) > AI_LANE_OUT) N.laneM += sp;
  if (Math.abs(E.st.gf || 0) > 0.35 || Math.abs(E.st.gs || 0) > 0.5) N.harsh += AI_DT;
  if (E.lc && v > 3) { const f = aiLeadFind(bi); if (f && f.gap < v) N.close += AI_DT; }
}
const aiNormPen = E => AI_PEN.limit * E.nm.fast + AI_PEN.lane * E.nm.laneM + AI_PEN.harsh * E.nm.harsh + AI_PEN.close * E.nm.close;
const aiNormLast = E => ({ fast: +E.nm.fast.toFixed(1), laneM: Math.round(E.nm.laneM), harsh: +E.nm.harsh.toFixed(1), close: +E.nm.close.toFixed(1), pen: Math.round(aiNormPen(E)), lead: E.lc ? E.lc.p.kind : null, hit: E.crash ? +(E.hitV || 0).toFixed(1) : null });

// ---- the lab: the style, the share of tries with a car ahead, the penalties, Use for traffic ----
function aiSetStyle(s) {
  s = s === 'normal' ? 'normal' : 'race';
  if (s === AI_CFG.style) return;
  if (AI.training) aiTrain(false);
  const was = aiWas();
  AI.drive = false; AI_CFG.style = s; aiKeepConfig(); aiLoad();
  if (was && !AI.gen && !AI.best && !was.h === !AI.h) aiCarry(was);  // (a new one starts from the other: it drives as that did)
  aiShow();
  flash(s === 'race' ? 'Racing: a training of its own' : AI.inputs.includes('lead') ? 'Normal driving: a training of its own' : 'Normal driving: tick the car-ahead inputs', '#9fd4ff', 3);
}
// this network as the traffic's driver of this car (the endless road's cars of this model)
function aiUseForTraffic() {
  const w = AI.best || AI.w;
  if (!aiNormal()) { flash('Only a normal-driving network drives in traffic (driving: normal)', '#ffd88a', 2.5); return false; }
  if (!w || (!AI.gen && !AI.best)) { flash('Train it first', '#ffd88a', 2); return false; }
  const all = trkGet('carsim.traffic.nets', {}) || {};
  all[VEH.key] = { w: [...w], inputs: AI.inputs, h: AI.h, hb: AI.hb, kp: AI.kp, ks: AI.ks, nb: AI.nb, cfg: { pace: AI_CFG.pace, lookTime: AI_CFG.lookTime, bearing: AI_CFG.bearing },
    name: AI.ident?.name || null, gen: AI.gen, at: Date.now() };
  if (!trkSet('carsim.traffic.nets', all)) { flash('Browser storage is full', '#ff8a7a', 2.5); return false; }
  TRAF.brains.clear(); aiNormShow();
  flash(`The ${VEH.name}s on the endless road now drive with this network`, '#9fd4ff', 3);
  if (END.on) trafReset();
  return true;
}
function aiNormShow() {
  if (AI_WK || !AI.el) return;
  const sel = AI.el.querySelector('#aiStyle'); if (sel && sel.value !== AI_CFG.style) sel.value = AI_CFG.style;
  const f = AI.el.querySelector('#aiLeadShare'); if (f && document.activeElement !== f) f.value = AI_CFG.leadShare;
  const nets = trkGet('carsim.traffic.nets', {}) || {}, mine = nets[VEH.key], say = AI.el.querySelector('#aiTrafSay');
  if (say) say.textContent = `${mine ? `The ${VEH.short || VEH.name}s in traffic drive with ${mine.name ? `“${mine.name}”` : 'a network of yours'} (generation ${mine.gen}). ` : ''}`
    + `In traffic: ${Object.keys(nets).filter(k => VEHICLE_LIST[k]).map(k => ROAD_CARS[k].short || ROAD_CARS[k].name).join(', ') || 'no car has one yet'}.`;
  const b = AI.el.querySelector('#aiUseTraf'); if (b) b.disabled = !aiNormal() || (!AI.gen && !AI.best);
  const L = AI.lastExam?.normal, el = AI.el.querySelector('#aiNormInfo');
  if (el) el.textContent = aiNormal() && L ? `Normal driving, last exam: ${L.hit != null ? `hit the car ahead (${L.hit} m/s) · ` : ''}${L.fast} s over the limit · ${L.laneM} m out of its lane · ${L.harsh} s harsh · ${L.close} s too close (−${L.pen})` : '';
}
if (!AI_WK) {
  const q = AI.el.querySelector('#aiHQ').closest('label');
  q.insertAdjacentHTML('beforebegin', `<label class="qc" title="Race: round the course as fast as it goes, by the racing line (or the centre) and the pace notes. Normal: as people drive on a road: in the right lane, at the speed limits, braking for the car ahead (part of the tries have one) and never touching it; the endless road's traffic drives with such networks (Use for traffic, in Inputs, outputs and penalties). Each style is a training of its own">driving <select id="aiStyle"><option value="race">race</option><option value="normal">normal</option></select></label>`);
  AI.el.querySelector('#aiRaceInfo').insertAdjacentHTML('afterend', '<div class="sub" id="aiNormInfo"></div>');
  AI.el.querySelector('#aiCfg .card').insertAdjacentHTML('beforebegin', `<div class="card pen" id="aiNormCard"><div class="h3">Normal driving (driving: normal)</div><div class="note">in its lane, at the limits, behind the car ahead; metres off a drive's score</div>
      <label title="The share of generations whose tries have a car ahead in the lane: cruising slower, slowing down, braking to a stop or standing (the others drive alone, for the limits and the lane). The exam always has one: a lap behind a car that stops a third of the way round and slows two thirds round">share of generations with a car ahead <input type="number" id="aiLeadShare" min="0" max="1" step="0.1"></label>
      <label title="Off for each second it drives more than 5 km/h over the speed limit (the endless road's signs; on a course, the same rule from its bends)">− over the limit, a second <input type="number" id="aiPen_limit" min="0" max="200" step="1"></label>
      <label title="Off for each metre it drives with a side over its lane's line (into the oncoming lane, or onto the shoulder)">− out of its lane, a metre <input type="number" id="aiPen_lane" min="0" max="50" step="0.5"></label>
      <label title="Off for each second of harsh driving: braking or speeding up at more than 0.35 g, or more than 0.5 g in a bend">− harsh, a second <input type="number" id="aiPen_harsh" min="0" max="200" step="1"></label>
      <label title="Off for each second it is less than 1 s behind the car ahead (at its speed): tailgating. Touching it ends the try, as going off does">− too close, a second <input type="number" id="aiPen_close" min="0" max="200" step="1"></label>
      <div class="sub" style="margin-top:6px"><button id="aiUseTraf" title="The endless road's cars of this model (its traffic) drive with this network: its best. One network a model; a model without one has a simple scripted driver">Use for traffic</button> <span id="aiTrafSay"></span></div></div>`);
  AI.el.querySelector('#aiStyle').addEventListener('change', e => { e.target.blur(); aiSetStyle(e.target.value); });
  AI.el.querySelector('#aiLeadShare').addEventListener('change', e => { const v = +e.target.value; if (Number.isFinite(v) && v >= 0 && v <= 1) { AI_CFG.leadShare = v; aiKeepConfig(); } });
  AI.el.querySelector('#aiUseTraf').addEventListener('click', e => { e.currentTarget.blur(); aiUseForTraffic(); });
}

// ---------- traffic on the endless road ----------
const TRAF_MAX = 8, TRAF_EDGE = HALF - 22;
const TRAF_CRASH_DMG = 0.15;                                             // (#386) an accident: this much damage over its zones (a hit at ~18 km/h)
const TRAF_PAINT = [0xeeeeee, 0x18191b, 0xa9afb6, 0x5a6068, 0x1d3f7a, 0x7d1d1d, 0x2c4a3b, 0xc4b08a, 0x3a6fa8, 0x6e5a48];
const TRAF_AI = ['inputs', 'h', 'hb', 'kp', 'ks', 'nb', 'nIn', 'nOut', 'np', 'names', 'shows'];
const TRAF_CFG = ['pace', 'lookTime', 'bearing', 'style', 'racingLine', 'lineW', 'onRoad'];
const TRAF_CACHE = ['lineFor', 'lineKey', 'line', 'paceFor', 'paceKey', 'paceV', 'limFor', 'limV', 'roadFor', 'road', 'fieldPt', 'field', 's0path', 's0'];
const TRAF = { same: 3, onc: 3, list: [], act: [], pool: new Map(), rnd: Math.random, pathF: null, pathR: null, me: null, brains: new Map(), lcV: null, show: { speed: false, inputs: false }, labEl: null };
{ const t = trkGet('carsim.traffic'); if (t) { TRAF.same = clamp(t.same | 0, 0, TRAF_MAX); TRAF.onc = clamp(t.onc | 0, 0, TRAF_MAX); TRAF.show.speed = !!t.speed; TRAF.show.inputs = !!t.inputs; } }
const trafKeep = () => trkSet('carsim.traffic', { same: TRAF.same, onc: TRAF.onc, speed: TRAF.show.speed, inputs: TRAF.show.inputs });
// a whole car kept aside, the shape aiRvSwap swaps in (the rival's)
function aiCarState(key, paint) {
  const V = makeRoadVehicle(key); V.mpPaint = paint;                 // (its paint kept when its model loads)
  setPaint(V, V.mpPaint, false); if (MODELS[V.key]) loadModel(V); V.vis.visible = false;
  const c = { mass: V.mass, I: V.I.clone(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), steer: 0, throttle: 0, awd: V.awd, pIdx: V.pIdx, aids: car.aids, split: carSplit(V),
    R: V.R, REST: V.REST, K: V.K, CB: V.CB, CR: V.CR, Iw: V.Iw, wheels: V.wheels, hull: V.hull, eng: { rpm: V.eng.idle, gear: 1, shiftT: 0, load: 0, cut: false, reverse: false, liftT: 9, lastPower: 0, popT: 0, tc: 1, sinceShift: 0 },
    dmg: { front: 0, rear: 0, left: 0, right: 0, roof: 0, under: 0 }, hullC: new Uint8Array(V.hull.length), grace: 0, wrecked: false, isRival: true, rivalCtl: { throttle: 0, brake: 0, steer: 0, handbrake: false } };
  return { key, V, c, keys: [...new Set([...Object.keys(car), ...Object.keys(c)])], VIS: V.vis, ENG: V.eng, P: V.pressures, box: V.box.slice(),
    inp: { throttle: 0, brake: 0, steer: 0, handbrake: false }, f: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)], hc: 1, hook: null, rhook: null,
    in: false, st: { i: -1, dist: 0, lat: 0 }, dAcc: 0 };
}
// ---- the drivers: one network a model ----
// a network as the traffic keeps it ({ w, inputs, h, hb, kp, ks, nb, cfg }) made a driver, or null
function trafBrainFrom(d, name) {
  if (!d || !Array.isArray(d.inputs) || !d.inputs.length || !d.inputs.every(id => AI_INPUTS.some(q => q.id === id)) || !AI_SIZES.includes(d.h)) return null;
  const inputs = AI_INPUTS.map(q => q.id).filter(id => d.inputs.includes(id)), hb = !!d.hb, sh = aiShape(inputs, hb, d.h), w = d.w;
  if (!Array.isArray(w) && !(w instanceof Float32Array) || w.length !== sh.np || ![...w].every(Number.isFinite)) return null;
  const names = [], shows = [];
  for (const q of AI_INPUTS) if (inputs.includes(q.id)) q.names.forEach((nm, j) => { names.push(nm); shows.push(Array.isArray(q.show) ? q.show[j] : q.show); });
  const c = d.cfg || {};
  return { w: Float32Array.from(w), name: name ?? d.name ?? null, ai: { inputs, h: d.h, hb, kp: !!d.kp, ks: !!d.ks, nb: !!d.nb, ...sh, names, shows },
    cfg: { pace: Number.isFinite(c.pace) ? c.pace : 1, lookTime: !!c.lookTime, bearing: Number.isFinite(c.bearing) ? c.bearing : AI_CFG.bearing, style: 'normal', racingLine: false, lineW: 0, onRoad: false } };
}
// this model's driver: the network set for it (Use for traffic), else its newest normal-driving training in this browser
// (any course), else null (the scripted driver)
function trafBrainOf(key) {
  if (TRAF.brains.has(key)) return TRAF.brains.get(key);
  let b = trafBrainFrom((trkGet('carsim.traffic.nets', {}) || {})[key]);
  if (!b) {
    const re = new RegExp(`^sandbuggy\\.ai\\..+\\.${key}\\.(\\d+)\\.(.+)$`); let at = -1;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), m = k && re.exec(k); if (!m) continue;
      const tok = m[2].split('+'); if (!tok.includes('normal')) continue;
      let d; try { d = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (!d?.best || (d.bestAt || 0) <= at) continue;
      const got = trafBrainFrom({ w: d.best, inputs: tok.filter(t => !['hb', 'kp', 'ks', 'nobrake', 'normal'].includes(t)), h: +m[1], hb: tok.includes('hb'), kp: tok.includes('kp'), ks: tok.includes('ks'), nb: tok.includes('nobrake') }, d.ident?.name || null);
      if (got) { b = got; at = d.bestAt || 0; }
    }
  }
  TRAF.brains.set(key, b);
  return b;
}
// (what the scripted driver reads the road with: AI's own shape, normal driving's settings)
TRAF.script = { ai: {}, cfg: { pace: 1, lookTime: false, bearing: AI_CFG.bearing, style: 'normal', racingLine: false, lineW: 0, onRoad: false } };
for (const k of TRAF_AI) TRAF.script.ai[k] = AI[k];
// the models the traffic is made of: those with a driver of their own, or all of them if none has one
function trafKeys() {
  const all = Object.keys(VEHICLE_LIST).filter(k => ROAD_CARS[k]), nets = all.filter(k => trafBrainOf(k));
  return nets.length ? nets : all;
}
// ---- the ways: the road around ours, as a course for its cars (the oncoming: reversed), botPath's shape; roadS: each
// point's index on the road ----
function trafPath(rev) {
  const E = END, a = E.sCar - 400, b = E.sCar + 600; endGrow(b + 2);
  const n = b - a + 1, P = new Array(n), roadS = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const s = rev ? b - i : a + i, p = trafAt(s), sg = rev ? -1 : 1;
    P[i] = { x: p.x, z: p.z, tx: p.tx * sg, tz: p.tz * sg, k: 0, v: 30, acc: 4.2, brk: 7.5, top: 50 }; roadS[i] = s;
  }
  const kr = new Float32Array(n), at = i => P[clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) { const p = at(i - 3), q = at(i + 3); kr[i] = Math.asin(clamp(p.tx * q.tz - p.tz * q.tx, -1, 1)) / 6; }
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -4; j <= 4; j++) s += kr[clamp(i + j, 0, n - 1)]; P[i].k = -s / 9; }
  return { key: 'traffic', P, n, ds: 1, len: n, s0: 0, roadS, open: true, rev, a, b, cache: {} };
}
function trafPaths() {
  if (!END.on || !TRAF.list.length) { TRAF.pathF = TRAF.pathR = null; return; }
  const oF = TRAF.pathF, oR = TRAF.pathR;
  TRAF.pathF = trafPath(false); TRAF.pathR = trafPath(true);
  for (const T of TRAF.list) {                                         // (where each was on its way: the same point of the road)
    const o = T.dir > 0 ? oF : oR, P = T.dir > 0 ? TRAF.pathF : TRAF.pathR;
    if (!o || T.st.i < 0) { T.st.i = -1; continue; }
    const s = o.roadS[clamp(T.st.i, 0, o.n - 1)], i = T.dir > 0 ? s - P.a : P.b - s;
    T.st.i = i >= 0 && i < P.n ? i : -1;
  }
}
// (a way's caches in AI's place, and back)
function trafSwapCache(c) { for (const k of TRAF_CACHE) { const t = AI[k]; AI[k] = c[k]; c[k] = t; } }
function trafSwapBrain(b) {
  for (const k of TRAF_AI) { const t = AI[k]; AI[k] = b.ai[k]; b.ai[k] = t; }
  for (const k of TRAF_CFG) { const t = AI_CFG[k]; AI_CFG[k] = b.cfg[k]; b.cfg[k] = t; }
}
// the cars as one deciding sees them: ours and the traffic's in the world, but itself
function trafSnaps(T) {
  const out = [];
  if (T) out.push({ x: car.pos.x, z: car.pos.z, vx: car.vel.x, vz: car.vel.z });
  for (const o of TRAF.act) if (o !== T) out.push({ x: o.c.pos.x, z: o.c.pos.z, vx: o.c.vel.x, vz: o.c.vel.z });
  return out;
}
// ---- placing: a new car (from the pool of those left), its paint and cruising share from the road's dice ----
function trafTake(key, dir) {
  const r = TRAF.rnd, L = TRAF.pool.get(key), paint = TRAF_PAINT[Math.floor(r() * TRAF_PAINT.length)];
  const T = L?.length ? L.pop() : Object.assign(aiCarState(key, paint), { name: ROAD_CARS[key].short || ROAD_CARS[key].name });
  if (T.V.mpPaint !== paint) { T.V.mpPaint = paint; setPaint(T.V, paint, false); }
  Object.assign(T, { dir, g: 0, v: 0, act: false, cr: 0.8 + r() * 0.17, bad: 0, slow: 0, dAcc: 0, touch: false, crash: null, st: { i: -1, dist: 0, lat: 0 } });
  T.V.vis.visible = false;
  TRAF.list.push(T);
  return T;
}
function trafDrop(T) {
  if (T.act) trafLeave(T);
  if (T.labEl) T.labEl.style.display = 'none';
  T.V.vis.visible = false; T.crash = null; trafHazards(T, false);
  let L = TRAF.pool.get(T.key); if (!L) TRAF.pool.set(T.key, L = []); L.push(T);
}
function trafClear() { for (const T of TRAF.list) trafDrop(T); TRAF.list.length = 0; TRAF.act.length = 0; TRAF.pathF = TRAF.pathR = null; }
// the road's point s in the world: its middle, its direction (before its start: on along its first metre, straight)
function trafAt(s) {
  const E = END, i = clamp(Math.round(s), 1, E.X.length - 2), tx = E.X[i + 1] - E.X[i - 1], tz = E.Z[i + 1] - E.Z[i - 1], l = Math.hypot(tx, tz) || 1;
  if (s < 0) { const ux = E.X[1] - E.X[0], uz = E.Z[1] - E.Z[0], ul = Math.hypot(ux, uz) || 1; return { x: E.X[0] + ux / ul * s - E.ox, z: E.Z[0] + uz / ul * s - E.oz, tx: ux / ul, tz: uz / ul }; }
  const j = clamp(Math.round(s), 0, E.X.length - 1);
  return { x: E.X[j] - E.ox, z: E.Z[j] - E.oz, tx: tx / l, tz: tz / l };
}
// may a car be in the world at the road's point g: within its built part (margin m more inside), on the ways' stretch
// (with room for the look ahead), and not where the oncoming way ends (the road's start)
function trafInZone(g, dir, m = 0) {
  if (!TRAF.pathF || g < (dir > 0 ? 5 : 0) || g < TRAF.pathF.a + 110 || g > TRAF.pathF.b - 110) return false;
  endGrow(Math.ceil(g) + 2); const p = trafAt(g), e = TRAF_EDGE - m;
  return Math.abs(p.x) < e && Math.abs(p.z) < e;
}
// all of them afresh (a start, a new road, the counts set): the same way ahead of ours, the oncoming further on
function trafReset() {
  trafClear();
  if (!END.on || MP.edit) return;
  TRAF.rnd = endRng(END.seed + '/traffic'); TRAF.brains.clear();
  const keys = trafKeys(), r = TRAF.rnd, pick = () => keys[Math.floor(r() * keys.length)];
  let g = END.sCar + 45;
  for (let k = 0; k < TRAF.same; k++) { const T = trafTake(pick(), 1); T.g = g; g += 90 + r() * 170; }
  g = END.sCar + 170;
  for (let k = 0; k < TRAF.onc; k++) { const T = trafTake(pick(), -1); T.g = g; g += 200 + r() * 400; }
  for (const T of TRAF.list) T.v = T.cr * endLim(Math.round(T.g)) / 3.6;
  trafPaths();
}
// the counts changed on the card (t+, t-, o+, o-): one more, or one fewer, of that way (the others stay where they are)
function trafSet(code) {
  if (code[0] === 's') { const k = code === 'ss' ? 'speed' : 'inputs'; TRAF.show[k] = !TRAF.show[k]; trafKeep(); return; }   // (#385: over each car, its speed, what it sees)
  const k = code[0] === 't' ? 'same' : 'onc', dir = k === 'same' ? 1 : -1;
  TRAF[k] = clamp(TRAF[k] + (code[1] === '+' ? 1 : -1), 0, TRAF_MAX);
  trafKeep();
  if (!END.on) return;
  const mine = TRAF.list.filter(T => T.dir === dir);
  if (mine.length > TRAF[k]) { const T = mine.reduce((a, b) => Math.abs(a.g - END.sCar) > Math.abs(b.g - END.sCar) ? a : b); TRAF.list.splice(TRAF.list.indexOf(T), 1); trafDrop(T); }
  else if (mine.length < TRAF[k]) { const keys = trafKeys(), T = trafTake(keys[Math.floor(TRAF.rnd() * keys.length)], dir); trafFar(T); if (!TRAF.pathF) trafPaths(); }
}
// out of sight ahead: the same way 450 m or more on, the oncoming 350 m or more (never in the world)
function trafFar(T) {
  let g = END.sCar + (T.dir > 0 ? 450 : 350) + TRAF.rnd() * 700;
  for (let k = 0; k < 40 && TRAF.pathF && trafInZone(g, T.dir, -20); k++) g += 50;
  T.g = g; T.v = T.cr * endLim(Math.round(g)) / 3.6; T.bad = T.slow = 0; T.crash = null; trafHazards(T, false);
}
// out of the world: on along the road by itself, from where it was
function trafLeave(T) {
  if (T.crash) { const b = T.c; T.crash.p = [b.pos.x + END.ox, b.pos.y, b.pos.z + END.oz]; T.crash.q = b.q.toArray(); T.v = 0; }   // (#386: its place kept)
  T.act = false; T.V.vis.visible = false;
  const i = TRAF.act.indexOf(T); if (i >= 0) TRAF.act.splice(i, 1);
}
// into the world at its road point, in its lane, at its speed (a gear to suit it): false if a car is in the way
function trafEnter(T) {
  if (T.crash?.p) return trafEnterCrashed(T);
  const p = trafAt(T.g), hx = p.tx * T.dir, hz = p.tz * T.dir, x = p.x - hz * AI_LANE, z = p.z + hx * AI_LANE;   // (its lane: to the right of its way)
  if ((car.pos.x - x) ** 2 + (car.pos.z - z) ** 2 < 15 * 15) return false;
  for (const o of TRAF.act) if ((o.c.pos.x - x) ** 2 + (o.c.pos.z - z) ** 2 < 12 * 12) return false;
  aiRvSwap(T);
  try {
    repairCar(); resetCar(x, z, Math.atan2(hx, hz));
    for (const W of car.wheels) Object.assign(W, { omega: 0, spin: 0, t: car.REST, comp: 0, contact: false, sink: 0, slip: 0, slipSpeed: 0 });
    Object.assign(car.eng, { gear: 1, rpm: ENG.idle, cut: false, shiftT: 0, reverse: false, load: 0, liftT: 9, tc: 1, sinceShift: 0, lastPower: 0, popT: 0 });
    const v = T.v, om = v / car.R; car.vel.set(hx * v, 0, hz * v); car.throttle = 0; car.steer = 0;
    for (const W of car.wheels) W.omega = om;
    let gear = 1; while (gear < ENG.gears.length && om * ENG.gears[gear - 1] * ENG.fd * 60 / (2 * Math.PI) > ENG.limiter * 0.8) gear++;
    Object.assign(car.eng, { gear, rpm: Math.max(ENG.idle, om * ENG.gears[gear - 1] * ENG.fd * 60 / (2 * Math.PI)) });
    up.set(0, 1, 0); fwd.set(hx, 0, hz); down.set(0, -1, 0);
    car.rivalCtl = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  } finally { aiRvSwap(T); }
  T.act = true; T.st = { i: -1, dist: 0, lat: 0 }; T.dAcc = AI_DT; T.bad = T.slow = 0; T.touch = false;
  TRAF.act.push(T);
  return true;
}
// (#386) a car that had an accident, back in the world where it was left, as it was (its dents, its pose), standing
function trafEnterCrashed(T) {
  const [px, py, pz] = T.crash.p, x = px - END.ox, z = pz - END.oz;
  if ((car.pos.x - x) ** 2 + (car.pos.z - z) ** 2 < 15 * 15) return false;
  aiRvSwap(T);
  try {
    car.pos.set(x, py, z); car.q.fromArray(T.crash.q); car.vel.set(0, 0, 0); car.w.set(0, 0, 0); car.throttle = 0;
    for (const W of car.wheels) Object.assign(W, { omega: 0, contact: false, slip: 0, slipSpeed: 0 });
    Object.assign(car.eng, { gear: 1, rpm: ENG.idle, cut: false, shiftT: 0, reverse: false, load: 0 });
    up.set(0, 1, 0).applyQuaternion(car.q); fwd.set(0, 0, 1).applyQuaternion(car.q); down.set(0, -1, 0).applyQuaternion(car.q);
    car.rivalCtl = trafStopped(0);
  } finally { aiRvSwap(T); }
  T.act = true; T.st = { i: -1, dist: 0, lat: 0 }; T.dAcc = AI_DT; T.bad = T.slow = 0; T.touch = false; T.v = 0;
  TRAF.act.push(T);
  return true;
}
// (#386) the controls of one that had an accident: the brake while it still moves (at a standstill the pedal is reverse),
// the handbrake always, no throttle, the wheel straight
const trafStopped = v => ({ throttle: 0, brake: v > 1 ? 1 : 0, steer: 0, handbrake: true });
// (#386) an accident: it stops where it is, its hazards on
function trafCrash(T, why) {
  if (T.crash) return;
  T.crash = { why, p: null, q: null }; T.seen = null; T.bad = T.slow = 0;
}
// the next car its way, ahead of it (in the world or not)
function trafNext(T) {
  let best = null, bd = Infinity;
  for (const o of TRAF.list) if (o !== T && o.dir === T.dir) { const d = (o.g - T.g) * T.dir; if (d > 0 && d < bd) { bd = d; best = o; } }
  return best ? { o: best, gap: bd } : null;
}
// one out of the world, a frame on: towards its share of the limit, no closer than 2 s to the next one its way
function trafRoll(T, dt) {
  if (T.crash) { T.v = 0; return; }                                    // (#386: where it was left)
  let vt = T.cr * endLim(Math.max(0, Math.round(T.g))) / 3.6;
  const nx = trafNext(T); if (nx && nx.gap - 6 < 15 + 2 * T.v) vt = Math.min(vt, nx.o.v * (nx.gap > 14 ? 1 : 0.5));
  T.v = Math.max(0, T.v + clamp(vt - T.v, -4 * dt, 1.5 * dt));
  T.g += T.dir * T.v * dt;
}
// ---- a car's decision: its network (or the scripted driver) in its place, on its way, seeing the others ----
function trafDecide(T, snaps) {
  const b = trafBrainOf(T.key), path = T.dir > 0 ? TRAF.pathF : TRAF.pathR; if (!path) return;
  const kx = aiX.slice(), ky = aiY.slice(), kh = aiHid.slice(), ka = AI.applied.slice(), kl = AI.lastCtl, kw = AI.viewW, kn = AI.nAct, kk = AI.look.slice(), kr = AI.rayEnds.slice(), kL = aiLk.slice(), kD = aiLd.slice(), ko = AI.other, kb = AI.hbHeld, ks = AI.leadSeen;
  const sb = b || TRAF.script;                                         // (the scripted driver: normal driving's lane and limits too)
  aiRvSwap(T); AI_PATH = path; trafSwapCache(path.cache); trafSwapBrain(sb); TRAF.me = snaps; AI.other = null;
  let c;
  try {
    c = b ? aiAct(b.w, T.st, AI_DT, false) : trafScript(T); car.rivalCtl = { throttle: c.throttle, brake: c.brake, steer: c.steer, handbrake: !!c.handbrake };
    if (b) T.seen = { x: Array.from(aiX.subarray(0, AI.nIn)), names: AI.names, shows: AI.shows, out: [c.steer, c.throttle - c.brake] };   // (#385: what it saw, what it did)
  }
  finally {
    TRAF.me = null; trafSwapBrain(sb); trafSwapCache(path.cache); AI_PATH = null; aiRvSwap(T);
    aiX.set(kx); aiY.set(ky); aiHid.set(kh); AI.applied[0] = ka[0]; AI.applied[1] = ka[1]; AI.lastCtl = kl; AI.viewW = kw; AI.nAct = kn; AI.look = kk; AI.rayEnds = kr; aiLk.set(kL); aiLd.set(kD); AI.other = ko; AI.hbHeld = kb; AI.leadSeen = ks;
  }
}
// a model with no network of its own: towards its lane 7 m or more ahead (pure pursuit), at the limit here and coming (slowing
// at 2.5 m/s² for it), 2 s behind the car ahead
function trafScript(T) {
  const Pt = botPath(), n = Pt.n, bi = aiTrack(T.st, car.pos.x, car.pos.z), RL = aiLane(), lim = aiLimits();
  const q = car.q, fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), fl = Math.hypot(fx, fz) || 1, cx = fx / fl, cz = fz / fl;
  const v = car.vel.x * cx + car.vel.z * cz, ld = Math.max(6, Math.abs(v) * 0.6), m = Math.min(n - 1, bi + Math.round(ld / Pt.ds));
  const dx = RL.x[m] - car.pos.x, dz = RL.z[m] - car.pos.z, d = Math.hypot(dx, dz) || 1, sa = (cz * dx - cx * dz) / d;   // (+ to the left: steer's sign)
  const lock = VEH.steerLock || 0.6, e = T.st.lat - RL.e[bi];                // (e: how far left of its lane's middle)
  const steer = clamp((Math.atan(2 * 2.9 * sa / d) - 0.03 * e) / lerp(lock, lock * 0.33, clamp(Math.abs(v) / 24, 0, 1)), -1, 1);   // (the lock readInput gives at this speed)
  let vt = lim[bi] * T.cr;
  for (let k = 4; k < 150 && bi + k < n; k += 4) vt = Math.min(vt, Math.sqrt((lim[bi + k] * T.cr) ** 2 + 2 * 2.5 * k * Pt.ds));
  const f = aiLeadFind(bi); if (f) vt = Math.min(vt, Math.max(0, f.v + (f.gap - 6 - 2 * Math.max(v, 0)) * 0.35));
  const dv = vt - v;
  T.seen = { script: true, lead: f ? { gap: f.gap, v: f.v } : null, v, lim: lim[bi], vt };   // (#385: what it went by)
  return { throttle: dv > 0 ? clamp(dv * 0.35, 0, 1) : 0, brake: dv < -0.5 ? clamp(-dv * 0.25, 0, 1) : 0, steer, handbrake: false };
}
// ---- each frame (simulate): the cars out of the world move on, those that come into it are placed; the decisions every
// AI_DT (as the networks were trained) and their controls ----
function trafFrame(dt) {
  if (!END.on || !TRAF.list.length || ed.on) return;
  if (!TRAF.pathF) trafPaths();
  for (const T of TRAF.list) if (!T.act) {
    trafRoll(T, dt);
    const d = T.g - END.sCar;
    if (T.dir > 0 ? d < -300 || d > 2500 : d < -200) trafFar(T);       // (far behind, or the oncoming passed: on again ahead)
    else if (trafInZone(T.g, T.dir)) trafEnter(T);
  }
  if (!TRAF.act.length) return;
  const all = trafSnaps(null);
  for (const T of TRAF.act) {
    if (T.crash) { T.c.rivalCtl = trafStopped(Math.abs(T.v)); aiRvSwap(T); try { readInput(dt); } finally { aiRvSwap(T); } continue; }   // (#386: it drives no more)
    T.dAcc += dt;
    if (T.dAcc >= AI_DT) {
      T.dAcc = Math.min(T.dAcc - AI_DT, AI_DT);
      const k = TRAF.act.indexOf(T), snaps = [{ x: car.pos.x, z: car.pos.z, vx: car.vel.x, vz: car.vel.z }, ...all.filter((_, j) => j !== k)];
      trafDecide(T, snaps);
    }
    aiRvSwap(T); try { readInput(dt); } finally { aiRvSwap(T); }
  }
}
// a physics step of each car in the world, then their touches: with ours, with each other (ccSolve, as the bots')
function trafSub(dt) {
  for (const T of TRAF.act) { aiRvSwap(T); try { stepCar(dt); collideGates(dt); } finally { aiRvSwap(T); } }
  if (rp.on) return;
  for (let i = 0; i < TRAF.act.length; i++) {
    const T = TRAF.act[i]; trafTouchOurs(T);
    for (let j = i + 1; j < TRAF.act.length; j++) trafTouch(T, TRAF.act[j]);
  }
}
const trafBody = (o, T) => { const b = T.c, qb = b.q, [hw, zF, zR] = T.box; return ccBody(o, b.pos.x, b.pos.z, 2 * (qb.x * qb.z + qb.w * qb.y), 1 - 2 * (qb.x * qb.x + qb.y * qb.y), hw, zF, zR, b.vel.x, b.vel.z, b.w.y, b.mass, b.I.y); };
const trafBack = (o, T) => { const b = T.c; b.vel.x = o.vx; b.vel.z = o.vz; b.w.y = o.wy; b.pos.x += o.dx; b.pos.z += o.dz; };
// (a dent in T, struck at H from the other side: n from it toward T)
function trafDent(T, H, nx, nz) {
  const b = T.c, qb = b.q, fx = 2 * (qb.x * qb.z + qb.w * qb.y), fz = 1 - 2 * (qb.x * qb.x + qb.y * qb.y), fl = Math.hypot(fx, fz) || 1;
  aiRvSwap(T); try { aiCarDent(nx, nz, ((H.cx - b.pos.x) * fx + (H.cz - b.pos.z) * fz) / fl, H.vn); } finally { aiRvSwap(T); }
}
function trafTouchOurs(T) {
  const b = T.c; if (Math.abs(car.pos.y - b.pos.y) > 1.6 || (car.pos.x - b.pos.x) ** 2 + (car.pos.z - b.pos.z) ** 2 > 100) { T.touch = false; return; }
  const A = ccOurs(CC.a), O = trafBody(CC.b, T), H = ccSolve(A, O);
  if (!H) { T.touch = false; return; }
  ccOursBack(A); trafBack(O, T);
  if (ccOurHit(H, `the ${T.name}`)) trafDent(T, H, -H.nx, -H.nz);
  if (H.vn > 0.3 && !T.touch && END.run && !END.run.over) END.run.hits = (END.run.hits || 0) + 1;
  T.touch = true;
}
function trafTouch(T, U) {
  const a = T.c, b = U.c; if (Math.abs(a.pos.y - b.pos.y) > 1.6 || (a.pos.x - b.pos.x) ** 2 + (a.pos.z - b.pos.z) ** 2 > 100) return;
  const A = trafBody(CC.a, T), O = trafBody(CC.b, U), H = ccSolve(A, O); if (!H) return;
  trafBack(A, T); trafBack(O, U);
  if (H.vn > 1.5) { trafDent(T, H, H.nx, H.nz); trafDent(U, H, -H.nx, -H.nz); }
}
// after the frame's steps: where each is along its way; one that has an accident (#386: wrecked, over, damaged, off the
// road for 3 s) stays there, stopped; one standing for 20 s with nothing in front (not waiting behind an accident) goes, and
// comes again out of sight ahead; one leaving the world goes on by itself (a crashed one keeps its place)
function trafLate(dt) {
  if (!END.on || !TRAF.act.length) return;
  for (const T of TRAF.act.slice()) {
    const path = T.dir > 0 ? TRAF.pathF : TRAF.pathR; if (!path) continue;
    T.c.grace = Math.max(0, T.c.grace - dt);
    AI_PATH = path; try { aiTrack(T.st, T.c.pos.x, T.c.pos.z); } finally { AI_PATH = null; }
    T.g = path.roadS[T.st.i]; const fw = T.f[1]; T.v = Math.max(0, T.c.vel.x * fw.x + T.c.vel.z * fw.z);
    if (!T.crash) {
      const d = T.c.dmg; let dm = 0; for (const k in d) dm += d[k];
      const why = T.c.wrecked ? 'wrecked' : T.f[0].y < 0.3 ? 'overturned' : dm >= TRAF_CRASH_DMG ? 'damaged' : null;
      T.bad = Math.abs(T.st.lat + AI_LANE) > 7 ? T.bad + dt : 0;
      if (why || T.bad > 3) trafCrash(T, why || 'off the road');
    }
    if (!T.crash) {
      const nx = trafNext(T), waits = nx && nx.o.crash && nx.gap < 40;   // (behind an accident: waiting, not stuck)
      T.slow = waits ? 0 : T.v < 0.5 && !T.c.rivalCtl.brake ? T.slow + dt : T.v < 0.5 ? T.slow + dt * 0.25 : 0;
    }
    if (T.slow > 20) { trafLeave(T); trafFar(T); }
    else if (!trafInZone(T.g, T.dir, -8)) trafLeave(T);
  }
}
// the world moved (endShift): those in it with it
function trafShift(dx, dz) { for (const T of TRAF.act) { T.c.pos.x -= dx; T.c.pos.z -= dz; } }
// ours put back on the road (R): any car where it lands goes on, out of sight
function trafClearNear() { for (const T of TRAF.act.slice()) if ((T.c.pos.x - car.pos.x) ** 2 + (T.c.pos.z - car.pos.z) ** 2 < 30 * 30) { trafLeave(T); trafFar(T); } }
// each frame (before ours: the sun follows ours): their bodies where their states are; the lab's car ahead
function trafSync() {
  for (const T of TRAF.list) {
    const show = T.act && END.on && !rp.on && !ed.on;
    if (T.V.vis.visible !== show) T.V.vis.visible = show;
    if (show) { aiRvSwap(T); try { syncVisual(); } finally { aiRvSwap(T); } }
    trafHazards(T, show && !!T.crash);
  }
  aiLcDraw(); trafLabels();
}
// (#386, #389) the hazard lights: the car's own lamps blinking amber (0.42 s on in 0.8 s), not lamps added to it. At each
// corner the outer end of the lamp cluster there (the headlights' and the tail lights' surfaces, glass or not) and the
// model's own indicators where it has them (hazSig) are drawn over in amber, on those very surfaces, by a mesh that is a child
// of the lamp's mesh: a lamp broken (its pane hidden, glassOf) or knocked off (loose) stays dark, and a wrecked car shows
// none. Made the first time they are needed, and again once the model arrives.
const hazSig = /signal|indicator|blinker|amber|turn_?light/i, hazLamp = /light|lamp|lens|(?<!de)tail|brake|head(?!liner)/i;
const hazNot = /licen[cs]e|plate|ambi|liner|leather|^INT_|interior|window|windscreen|mirror|reflector|chrome|reverse|fog|glow|pinstripe/i;
function hazLamps(V) {
  glassOf(V);                                                 // (a mesh of several panes is split first: a lamp's pane is the one to hang on)
  const BM = V.built?.M || {}, zF = V.box[1], zR = V.box[2], a = new THREE.Vector3(), n = new THREE.Vector3(), inv = new Map();
  const kind = mt => { const n = mt.name || ''; return hazSig.test(n) ? 2 : hazNot.test(n) ? 0
    : mt === BM.lens || mt === BM.tail || mt.userData.sbGlass === 'lamp' || mt.userData.sbGlass === 'tail' || hazLamp.test(n) ? 1 : 0; };
  // front left, front right, rear left, rear right: { m, p (its corners, in the body's frame), ar (its area), fz (how much it
  // faces ahead rather than aside), pz (its area seen from ahead is ar × pz), sig }
  const corner = [[], [], [], []];
  shownIn(V.vis, m => {
    if (!m.isMesh || m.isInstancedMesh || m.userData.sbCrack || m.userData.sbHaz || !m.geometry.attributes.position) return;
    const mats = [].concat(m.material), ks = mats.map(kind); if (!ks.some(k => k)) return;
    const geo = m.geometry, pos = geo.attributes.position, idx = geo.index, nt = (idx ? idx.count : pos.count) / 3 | 0;
    const grp = Array.isArray(m.material) ? geo.groups : null, M4 = localIn(m, V.vis, new THREE.Matrix4()); inv.set(m, M4.clone().invert());
    for (let t = 0; t < nt; t++) {
      const g = grp && grp.find(g => t * 3 >= g.start && t * 3 < g.start + g.count), k = grp ? (g ? ks[g.materialIndex] : 0) : ks[0];
      if (!k) continue;
      const p = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(pos, idx ? idx.getX(t * 3 + j) : t * 3 + j).applyMatrix4(M4));
      const cx = (p[0].x + p[1].x + p[2].x) / 3, cz = (p[0].z + p[1].z + p[2].z) / 3, front = cz > zF - 0.9;
      if (!front && !(cz < zR + 0.9) || Math.abs(cx) < 0.15) continue;
      n.subVectors(p[1], p[0]).cross(a.subVectors(p[2], p[0]));                      // (its facing)
      const ar = n.length() / 2; corner[(front ? 0 : 2) + (cx > 0 ? 0 : 1)].push({ m, p, ar, fz: Math.abs(n.z) / (Math.abs(n.x) + Math.abs(n.z) || 1), pz: Math.abs(n.z) / (2 * ar || 1), sig: k === 2 });
    }
  });
  // a polygon's part where f(point) >= 0
  const clip = (P, f) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], fa = f(a), fb = f(b);
    if (fa >= 0) o.push(a); if ((fa >= 0) !== (fb >= 0)) o.push(a.clone().lerp(b, fa / (fa - fb))); } return o; };
  const out = [];
  corner.forEach((L, ci) => {
    if (!L.length) return;
    // the cluster's outer end, cut out of its triangles (a lamp of a few big ones has none of them there whole): of what faces
    // ahead or behind more than to the side (as an indicator does; the 911's lamps face up as much), the 30 cm in height with
    // the most of its area seen from there (not the reflectors low in a bumper, nor slivers above), and of that a fifth of its
    // width, 10 to 22 cm. With it the model's own indicators there, whole (a side marker faces the side; the X7's rear ones are
    // inside its tail lights: alone they were not seen)
    const s = ci % 2 ? -1 : 1, C = L.filter(e => !e.sig && e.fz > 0.5), polys = L.filter(e => e.sig).map(e => ({ m: e.m, P: e.p }));
    const bins = new Map(); for (const e of C) { const b = Math.floor((e.p[0].y + e.p[1].y + e.p[2].y) / 3 / 0.05); bins.set(b, (bins.get(b) || 0) + e.ar * e.pz); }
    let yb = 0, best = -1; for (const b of bins.keys()) { let w = 0; for (let i = 0; i < 6; i++) w += bins.get(b + i) || 0; if (w > best) { best = w; yb = b; } }
    const band = [];
    for (const e of C) { const P = clip(clip(e.p, q => q.y - yb * 0.05), q => (yb + 6) * 0.05 - q.y); if (P.length > 2) band.push({ m: e.m, P, pz: e.pz }); }
    // its width by its area as seen from ahead or behind, 5 % left out at each side (the 911's glass reaches round the wing and
    // up in slivers no one sees from ahead)
    const W = band.map(e => { let w = 0, x = 0; for (let i = 1; i + 1 < e.P.length; i++) { const t = n.subVectors(e.P[i], e.P[0]).cross(a.subVectors(e.P[i + 1], e.P[0])).length() / 2;
      w += t; x += t * s * (e.P[0].x + e.P[i].x + e.P[i + 1].x) / 3; } return [w ? x / w : 0, w * e.pz]; }).sort((p, q) => p[0] - q[0]);
    const tot = W.reduce((t, w) => t + w[1], 0), at = f => { let c = 0; for (const w of W) if ((c += w[1]) >= f * tot) return w[0]; return W.length ? W[W.length - 1][0] : 0; };
    const x0 = at(0.05), x1 = at(0.95), cut = x1 - clamp(0.2 * (x1 - x0), 0.1, 0.22);
    for (const e of band) { const P = clip(e.P, q => s * q.x - cut); if (P.length > 2) polys.push({ m: e.m, P }); }
    const by = new Map(); for (const e of polys) { let l = by.get(e.m); if (!l) by.set(e.m, l = []); l.push(e.P); }
    for (const [m, list] of by) {
      const v = [], back = inv.get(m);
      for (const P of list) for (let i = 1; i + 1 < P.length; i++) for (const q of [P[0], P[i], P[i + 1]]) { a.copy(q).applyMatrix4(back); v.push(a.x, a.y, a.z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      const o = new THREE.Mesh(g, TRAF.hzMat ||= new THREE.MeshBasicMaterial({ color: 0xff9c1a, toneMapped: false, transparent: true, depthWrite: false,
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));
      o.userData.sbHaz = true; o.renderOrder = 3; o.visible = false; o.castShadow = o.receiveShadow = false; m.add(o); out.push(o);
    }
  });
  return out;
}
// a lamp knocked off flies with its mesh: dark
const hazLoose = o => { for (let p = o.parent; p; p = p.parent) if (p.userData.loose) return true; return false; };
function hazShow(H, lit) { H.lit = lit; for (const o of H.list) o.visible = lit && !hazLoose(o); }
function trafHazards(T, on) {
  if (AI_WK) return;
  let H = T.haz; const V = T.V;
  if (!on || T.c.wrecked) { if (H && H.lit) hazShow(H, false); return; }
  if (!H || H.ms !== V.modelState) {
    if (H) for (const o of H.list) o.removeFromParent();
    H = T.haz = { ms: V.modelState, list: hazLamps(V), lit: false };
  }
  const lit = performance.now() % 800 < 420;
  if (H.lit !== lit) hazShow(H, lit);
}
// (#385) over each car in the world within 140 m, as the card's "show" says: its model and who drives it, its speed against the
// limit there, and what it sees: its network's inputs as the lab shows them and its outputs (the scripted driver's: the car
// ahead, the speed it aims at). A label each, kept and moved (only its text changing when it changes); every figure in a
// field as wide as its widest so far (#368: the label keeps its size, only the digits move)
const trafV3 = new THREE.Vector3();
// (#385) the road card's buttons take the pointer (the card itself lets it through to the drive, as the fold's line does)
if (!AI_WK) document.head.insertAdjacentHTML('beforeend', '<style>#timer [data-end]{pointer-events:auto;cursor:pointer}</style>');
function trafLabels() {
  if (AI_WK) return;
  const on = END.on && !rp.on && !ed.on && (TRAF.show.speed || TRAF.show.inputs);
  if (!TRAF.labEl) {
    if (!on) return;
    TRAF.labEl = document.createElement('div'); TRAF.labEl.id = 'trafLabs';
    TRAF.labEl.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
    document.head.insertAdjacentHTML('beforeend', `<style>#trafLabs .trLab{position:absolute;left:0;top:0;font:500 10.5px/14px ui-monospace,SFMono-Regular,Menlo,monospace;color:#e8eef2;
      background:rgba(12,14,18,.74);border-left:2px solid #9aa4ad;border-radius:3px;padding:1px 6px 2px 5px;white-space:pre;will-change:transform}
      #trafLabs .trLab.net{border-left-color:#58d6e6}#trafLabs .trLab i{font-style:normal;color:#9aa4ad}#trafLabs .trLab b{font-weight:600}#trafLabs .trLab .ov{color:#ff8a7a}</style>`);
    document.body.prepend(TRAF.labEl);                                // (over the drive, under the cards: first of the positioned)
  }
  if ((TRAF.labEl.style.display !== 'none') !== on) TRAF.labEl.style.display = on ? '' : 'none';
  if (!on) return;
  const r = renderer.domElement.getBoundingClientRect();
  for (const T of TRAF.list) {
    let show = T.act && camera.position.distanceToSquared(T.c.pos) < 140 * 140;
    if (show) { trafV3.copy(T.c.pos); trafV3.y += 1.9; trafV3.project(camera); show = trafV3.z < 1 && Math.abs(trafV3.x) < 1.1 && Math.abs(trafV3.y) < 1.1; }
    let el = T.labEl;
    if (!show) { if (el && el.style.display !== 'none') el.style.display = 'none'; continue; }
    if (!el || el.parentNode !== TRAF.labEl) { el = T.labEl = document.createElement('div'); el.className = 'trLab'; TRAF.labEl.appendChild(el); }
    const html = trafLabText(T);
    if (el._h !== html) { el._h = html; el.innerHTML = html; el.classList.toggle('net', !!(T.seen && !T.seen.script)); }
    if (el.style.display === 'none') el.style.display = '';
    el.style.transform = `translate(${Math.round(r.left + (trafV3.x + 1) / 2 * r.width)}px, ${Math.round(r.top + (1 - trafV3.y) / 2 * r.height)}px) translate(-50%, -100%)`;
  }
}
function trafLabText(T) {
  const S = T.seen, W = T.labW ||= {}, fit = (k, t) => { t = String(t); W[k] = Math.max(W[k] || 0, t.length); return t.padStart(W[k]); };
  const kmh = Math.round(T.v * 3.6), lim = endLim(Math.max(0, Math.round(T.g))), net = S && !S.script;
  const rows = [`<b>${mpEsc(T.name)}</b> <i>${T.dir > 0 ? '→ same way' : '← oncoming'} · ${net ? 'network' : 'scripted'}</i>`];
  if (T.crash) rows.push(`<span class="ov">accident (${T.crash.why})${T.c.wrecked ? "" : " · hazards on"}</span>`);   // (#386; #389: none on a wreck)
  if (TRAF.show.speed) rows.push(`<span${kmh > lim + 5 ? ' class="ov"' : ''}>${fit('v', kmh)} km/h</span> <i>limit</i> ${fit('l', lim)}`);
  if (TRAF.show.inputs && S) {
    if (net) {                                                          // (its inputs, then its outputs; in two columns past 8)
      const items = S.x.map((x, j) => [S.names[j], (S.shows[j] || (v => v.toFixed(2)))(x)]);
      items.push(['steer', AI_OUTS[0].fmt(S.out[0])], ['pedal', AI_OUTS[1].fmt(S.out[1])]);
      const N = Math.max(...items.map(q => q[0].length)), two = items.length > 8, h = two ? Math.ceil(items.length / 2) : items.length;
      W.xv = Math.max(W.xv || 0, ...items.map(q => q[1].length));
      const cell = q => `<i>${mpEsc(q[0].padEnd(N))}</i> ${q[1].padStart(W.xv)}`;
      for (let k = 0; k < h; k++) rows.push(cell(items[k]) + (two && items[k + h] ? '   ' + cell(items[k + h]) : ''));
    } else {
      rows.push(`<i>car ahead </i> ${fit('g', S.lead ? Math.round(S.lead.gap) + ' m' : '—')}`, `<i>its speed </i> ${fit('gv', S.lead ? Math.round(S.lead.v * 3.6) + ' km/h' : '—')}`,
        `<i>aims at   </i> ${fit('t', Math.round(S.vt * 3.6) + ' km/h')}`);
    }
  }
  return rows.join('\n');
}
// their wheels' smoke and dust (wheelFx), as ours
function trafFx(dt) { for (const T of TRAF.act) if (camera.position.distanceToSquared(T.c.pos) < FX_FAR2) emitFromWheels(dt, T.c); }
// the lab's car ahead, drawn while it trains (the tab's try)
function aiLcDraw() {
  if (AI_WK) return;
  const L = AI.training && AI.ep?.lc ? AI.ep.lc : null;
  if (!L) { if (TRAF.lcV) TRAF.lcV.vis.visible = false; return; }
  if (!TRAF.lcV) { const key = VEH.key !== 'arteonr' ? 'arteonr' : 'x5m'; TRAF.lcV = makeRoadVehicle(key); TRAF.lcV.mpPaint = 0x8f969e; setPaint(TRAF.lcV, 0x8f969e, false); if (MODELS[key]) loadModel(TRAF.lcV); }
  const V = TRAF.lcV, tRest = V.REST - V.mass * 9.81 / 4 / V.K, lift = V.R - V.wheels[0].hp.y + tRest;
  V.vis.visible = true; V.vis.position.set(L.x, L.y + lift, L.z); V.vis.rotation.set(0, Math.atan2(L.fx, L.fz), 0);
  for (const W of V.wheels) { W.holder.position.set(W.hp.x, W.hp.y - tRest, W.hp.z); W.spinner.rotation.x += L.v / V.R / 60; }
}
// ---- the road's card: the counts, who drives them, the touches; the minimap's dots ----
function trafRow() {
  const nets = Object.keys(VEHICLE_LIST).filter(k => ROAD_CARS[k] && trafBrainOf(k)), b = (c, t) => `<button type="button" data-end="${c}" style="padding:0 7px">${t}</button>`;
  const hits = END.run?.hits || 0, s = (c, t, on) => `<button type="button" data-end="${c}" title="${c === 'ss' ? 'Each car\'s speed, and the limit there' : 'What each car sees: its network\'s inputs and outputs as the lab shows them (a scripted one: the car ahead, the speed it aims at)'}" style="padding:0 7px${on ? ';background:#58d6e6;color:#0b1014' : ''}">${t}</button>`;
  return `<div class="row" style="font-size:12px;margin-top:4px;align-items:center"><span>traffic</span><span style="white-space:pre">${b('t-', '−')} ${String(TRAF.same).padStart(1)} ahead ${b('t+', '+')}  ${b('o-', '−')} ${TRAF.onc} oncoming ${b('o+', '+')}</span></div>`
    + `<div style="font-size:11px;opacity:.8;max-width:260px">${!TRAF.same && !TRAF.onc ? 'no traffic' : nets.length ? `driven by their own networks: ${nets.map(k => mpEsc(ROAD_CARS[k].short || ROAD_CARS[k].name)).join(', ')}` : 'no car has a normal-driving network yet: a simple driver drives them (the lab: driving normal, then Use for traffic)'}</div>`
    + `<div class="row" style="font-size:12px;align-items:center"><span>show over them</span><span>${s('ss', 'speed', TRAF.show.speed)} ${s('si', 'inputs', TRAF.show.inputs)}</span></div>`
    + `<div class="row" style="font-size:12px${hits ? ';color:#ffb27a' : ''}"><span style="white-space:pre">contacts ${String(hits).padStart(3)}</span></div>`;
}
function trafMap(c) {
  const E = END;
  for (const T of TRAF.list) {
    let x, z;
    if (T.act) { x = T.c.pos.x; z = T.c.pos.z; }
    else if (T.crash?.p) { x = T.crash.p[0] - E.ox; z = T.crash.p[2] - E.oz; }
    else { if (Math.abs(T.g - E.sCar) > 400) continue; const p = trafAt(T.g); x = p.x - p.tz * T.dir * AI_LANE; z = p.z + p.tx * T.dir * AI_LANE; }
    const [mx, my] = mapXY(x, z); if (mx < 0 || my < 0 || mx > mapCv.width || my > mapCv.height) continue;
    c.fillStyle = T.crash ? '#ff4a3a' : T.dir > 0 ? '#e9edf1' : '#ffcf5a'; c.beginPath(); c.arc(mx, my, 5, 0, TAU); c.fill();
  }
}
// what the simulator module's state() says of it: the counts, and each car in the world (its model, its way, how far
// along the road from ours, its speed, whether a network drives it, and why it stopped if it had an accident: #386)
function trafState() {
  return { same: TRAF.same, oncoming: TRAF.onc, cars: TRAF.act.map(T => ({ car: T.key, way: T.dir > 0 ? 'same' : 'oncoming', gap: Math.round(T.g - END.sCar), speed: Math.round(T.v * 36) / 10, net: !!trafBrainOf(T.key), accident: T.crash ? T.crash.why : null })) };
}
