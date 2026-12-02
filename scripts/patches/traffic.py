# Normal driving and traffic (#383). The lab gets a second style of driving, "normal" (AI_CFG.style): in the right lane,
# at the speed limits (the endless road's signs; on a course the same rule from its bends), braking for the car ahead (a
# new input, `lead`) and never touching it; part of a generation's tries have a car ahead that cruises, slows, brakes to a
# stop or stands, the exam is a lap behind one, and what a careful driver doesn't do costs (AI_PEN: limit, lane, harsh,
# close). A normal training is another than the racing one (aiSig: +normal). The endless road gets traffic: cars the same
# way as ours and oncoming (its card sets how many), each with the physics and driven by its own model's normal-driving
# network (the lab's Use for traffic), or a scripted driver for want of one. The code is traffic-block.js; here its hooks.
# Applies to public/sim/engine.js after the rest of the chain (last, after look-marks.py):
#   python3 scripts/patches/traffic.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'traffic-block.js'), encoding='utf-8').read()

def rep(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:140])
    s = s.replace(a, b)

# ---- the lab's settings: the style, the share of tries with a car ahead; the penalties ----
rep("""hbNoBrake: false, hbLock: 0.3 };""", """hbNoBrake: false, hbLock: 0.3, style: 'race', leadShare: 0.6 };""")
rep("""const AI_PEN = { offRoad: 1, damage: 150, wreck: 100, smooth: 0, speed: 0, path: 0, contact: 20, gain: 0 };""",
    """const AI_PEN = { offRoad: 1, damage: 150, wreck: 100, smooth: 0, speed: 0, path: 0, contact: 20, gain: 0, limit: 15, lane: 1, harsh: 5, close: 10 };   // (the last four: normal driving's, #383)""")
rep("""  AI_CFG.onRoad = !!c?.onRoad; AI_CFG.hbTurn = !!c?.hbTurn; AI_CFG.hbNoBrake = !!c?.hbNoBrake;""",
    """  AI_CFG.onRoad = !!c?.onRoad; AI_CFG.hbTurn = !!c?.hbTurn; AI_CFG.hbNoBrake = !!c?.hbNoBrake;
  AI_CFG.style = c?.style === 'normal' ? 'normal' : 'race';                // (#383)
  if (Number.isFinite(c?.leadShare) && c.leadShare >= 0 && c.leadShare <= 1) AI_CFG.leadShare = c.leadShare;""")
rep("""nb: AI.nb, pen: AI_PEN })); } catch (e) { } };""", """nb: AI.nb, style: AI_CFG.style, leadShare: AI_CFG.leadShare, pen: AI_PEN })); } catch (e) { } };""")
# (a normal training is one of its own)
rep("""const aiSig = () => AI.hb || AI.kp || AI.ks || AI.nb || AI.inputs.join() !== AI_DEFAULT_INPUTS.join() ? '.' + AI.inputs.join('+') + (AI.hb ? '+hb' : '') + (AI.kp ? '+kp' : '') + (AI.ks ? '+ks' : '') + (AI.nb ? '+nobrake' : '') : '';""",
    """const aiSig = () => AI.hb || AI.kp || AI.ks || AI.nb || aiNormal() || AI.inputs.join() !== AI_DEFAULT_INPUTS.join() ? '.' + AI.inputs.join('+') + (AI.hb ? '+hb' : '') + (AI.kp ? '+kp' : '') + (AI.ks ? '+ks' : '') + (AI.nb ? '+nobrake' : '') + (aiNormal() ? '+normal' : '') : '';""")
rep("""  const pre = `sandbuggy.ai.${courseKey()}.`, flags = ['hb', 'kp', 'ks', 'nobrake'], rows = [];""", """  const pre = `sandbuggy.ai.${courseKey()}.`, flags = ['hb', 'kp', 'ks', 'nobrake', 'normal'], rows = [];""")
rep("""      opts: [tok.includes('hb') && 'handbrake',""", """      opts: [tok.includes('normal') && 'normal driving', tok.includes('hb') && 'handbrake',""")

# ---- the input: the car ahead ----
rep("""  { id: 'tilt', names: ['roll', 'pitch'], tip: 'how far it leans to the side (+ left side up) and noses up or down (+ up): about to roll over?', show: v => Math.round(v * 30) + '°' },
];""", """  { id: 'tilt', names: ['roll', 'pitch'], tip: 'how far it leans to the side (+ left side up) and noses up or down (+ up): about to roll over?', show: v => Math.round(v * 30) + '°' },
  { id: 'lead', names: ['car ahead', 'closing on it', 'headway', 'time to hit'], tip: 'the nearest car ahead in its lane, within 100 m along the road (#383): how near it is (bumper to bumper), how much faster we go than it, the headway (seconds behind it at our speed) and the time to reach it at that closing speed (all 0 when there is none). For normal driving: braking for the car ahead',
    show: [v => v > 0 ? Math.round((1 - v) * 100) + ' m' : '—', v => (v > 0 ? '+' : '') + Math.round(v * 36) + ' km/h', v => v > 0 ? ((1 - v) * 3).toFixed(1) + ' s' : '—', v => v > 0 ? ((1 - v) * 5).toFixed(1) + ' s' : '—'] },
];""")
rep("""    case 'tilt': {                                                     // the body's +x (left) and +z (nose) axes: how high they point""",
    """    case 'lead': j = aiLeadIn(j, bi, v); break;                        // (#383: the car ahead in its lane)
    case 'tilt': {                                                     // the body's +x (left) and +z (nose) axes: how high they point""")
rep("""  rival: 'Where the rival car is: ahead, behind, to the side, and how fast we close on it.',""",
    """  rival: 'Where the rival car is: ahead, behind, to the side, and how fast we close on it.',
  lead: 'The car ahead in its lane: how near, how fast we close on it, the headway and the time to reach it. Normal driving: brake for it, keep 2 s behind.',""")
rep("""    for (const id of ['g', 'wslip', 'sink', 'tilt', 'rival']) if (has(id))""", """    for (const id of ['g', 'wslip', 'sink', 'tilt', 'rival', 'lead']) if (has(id))""")

# ---- its line and pace notes: its lane and the limits ----
rep("""function aiLine() {
  const D = aiDemoNow();""", """function aiLine() {
  if (aiNormal()) return aiLane();                                     // (#383: normal driving: its lane)
  const D = aiDemoNow();""")
rep("""function aiPace() {
""", """function aiPace() {
  if (aiNormal()) return aiLimits();                                   // (#383: normal driving: the speed limits)
""")

# ---- a drive: the car ahead, the books, a crash ----
rep("""  const R = sc ? aiRival() : null;
  if (R) {""", """  const R = sc && !sc.lc ? aiRival() : null;
  if (R) {""")
rep("""  aiPlaceCar(d, sc ? sc.myLat : 0, !d && !sc, true, !!d && AI_CFG.rolling);""",
    """  aiPlaceCar(d, sc ? sc.myLat : aiNormal() ? -AI_LANE : 0, !d && !sc && !aiNormal(), true, !!d && AI_CFG.rolling);""")
rep("""    rv: !!R, sc, contact: 0, touches: 0, touching: false, k: 0 };
}""", """    rv: !!R, sc, contact: 0, touches: 0, touching: false, k: 0 };
  if (aiNormal()) aiNormStart(AI.ep, sc, d);                           // (#383: its books, its car ahead)
}""")
rep("""  while (AI.acc >= DT) { stepCar(DT); collideGates(DT); if (R) aiRvSub(R, E, E.st, DT); AI.acc -= DT; }""",
    """  while (AI.acc >= DT) { stepCar(DT); collideGates(DT); if (R) aiRvSub(R, E, E.st, DT); if (E.lc) aiLcSub(E, DT); AI.acc -= DT; }""")
rep("""  if (offNow) E.offM += sp;
""", """  if (offNow) E.offM += sp;
  if (E.nm) aiNormTally(E, sp);
""")
rep("""  const why = E.times.length >= E.laps ? 'lap' :""", """  const why = E.crash ? 'crash' : E.times.length >= E.laps ? 'lap' :""")
rep("""- AI_PEN.speed * kmh + cpen;""", """- AI_PEN.speed * kmh + cpen + (E.nm ? aiNormPen(E) : 0);""")
rep("""cpen: Math.round(cpen), dmgF: dmg } : null };""", """cpen: Math.round(cpen), dmgF: dmg } : null, normal: E.nm ? aiNormLast(E) : null };""")
rep("""function aiScenario() {
""", """function aiScenario() {
  if (aiNormal()) return aiLeadScen();                                 // (#383: a car ahead, not a rival)
""")
rep("""const aiExamStart = w => { AI_CFG.flying ? aiStartEpisode(w, 0, aiLapT() * (1 + AI_CFG.examLaps) / 2, botPath().len, AI_CFG.examLaps) : aiStartEpisode(w, 0, aiLapT()); AI.ep.exam = true; };""",
    """const aiExamStart = w => { AI_CFG.flying ? aiStartEpisode(w, 0, aiLapT() * (1 + AI_CFG.examLaps) / 2, botPath().len, AI_CFG.examLaps, aiLeadExam()) : aiStartEpisode(w, 0, aiLapT(), 0, 1, aiLeadExam()); AI.ep.exam = true; };""")
rep("""const aiRaceExam = () => AI_CFG.rival !== 'off' && !!aiRival();""", """const aiRaceExam = () => !aiNormal() && AI_CFG.rival !== 'off' && !!aiRival();""")
rep("""function aiRvKeep() {
  if (AI_CFG.rival === 'off'""", """function aiRvKeep() {
  if (aiNormal() || AI_CFG.rival === 'off'""")
rep("""JSON.stringify(AI_PEN), ...(aiRaceExam()""", """aiPenKey(), ...(aiNormal() ? [AI_LEAD_EXAM] : []), ...(aiRaceExam()""")
rep("""${AI.cands && AI.scen ? ` · rival ${AI_RV_KINDS[AI.scen.kind]}` : ''}""",
    """${AI.cands && AI.scen ? (AI.scen.lc ? ` · a car ahead: ${AI.scen.lc.kind}` : ` · rival ${AI_RV_KINDS[AI.scen.kind]}`) : ''}""")
rep("""  aiChartsDraw(); aiMapShow();
  { const lb""", """  aiChartsDraw(); aiMapShow(); aiNormShow();
  { const lb""")

# ---- the rival's car: the shape the traffic's cars take too (aiCarState) ----
rep("""  const V = makeRoadVehicle(key); V.mpPaint = 0x1f6fff;            // blue: told apart from ours (and kept when its model loads)
  setPaint(V, V.mpPaint, false); if (MODELS[V.key]) loadModel(V); V.vis.visible = false;
  const c = { mass: V.mass, I: V.I.clone(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), steer: 0, throttle: 0, awd: V.awd, pIdx: V.pIdx, aids: car.aids, split: carSplit(V),
    R: V.R, REST: V.REST, K: V.K, CB: V.CB, CR: V.CR, Iw: V.Iw, wheels: V.wheels, hull: V.hull, eng: { rpm: V.eng.idle, gear: 1, shiftT: 0, load: 0, cut: false, reverse: false, liftT: 9, lastPower: 0, popT: 0, tc: 1, sinceShift: 0 },
    dmg: { front: 0, rear: 0, left: 0, right: 0, roof: 0, under: 0 }, hullC: new Uint8Array(V.hull.length), grace: 0, wrecked: false, isRival: true, rivalCtl: { throttle: 0, brake: 0, steer: 0, handbrake: false } };
  return AI.rv = { key, ck, brain, V, c, keys: [...new Set([...Object.keys(car), ...Object.keys(c)])], VIS: V.vis, ENG: V.eng, P: V.pressures, box: V.box.slice(),
    inp: { throttle: 0, brake: 0, steer: 0, handbrake: false }, f: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)], hc: 1, hook: null, rhook: null,
    in: false, on: false, st: { i: -1, dist: 0, lat: 0 }, w: null, skill: 1, mode: 'car', tape: null, dAcc: 0 };""",
    """  return AI.rv = Object.assign(aiCarState(key, 0x1f6fff), { ck, brain, on: false, w: null, skill: 1, mode: 'car', tape: null });   // (blue: told apart from ours)""")

# ---- a traffic car's way, as botPath while it decides ----
rep("""function botPath() {
  const key = TRACK;""", """var AI_PATH = null;                                                    // (#383: a traffic car's way along the road, while it decides)
function botPath() {
  if (AI_PATH) return AI_PATH;
  const key = TRACK;""")

# ---- each frame: their decisions and steps, the touches; their bodies, their wheels' smoke ----
rep("""  aiRvFrame(dt);
  acc += dt;""", """  aiRvFrame(dt); trafFrame(dt);
  acc += dt;""")
rep("""if (AI.race) aiRvSub(AI.rv, AI.race, AI.dst, DT); acc -= DT; n++; }""", """if (AI.race) aiRvSub(AI.rv, AI.race, AI.dst, DT); if (TRAF.act.length) trafSub(DT); acc -= DT; n++; }""")
rep("""  aiRvFrameLate(dt);
  updateBots(dt);""", """  aiRvFrameLate(dt); trafLate(dt);
  updateBots(dt);""")
rep("""  aiRvSync(); syncVisual(); syncBots(); mpFrame(dt);""", """  aiRvSync(); trafSync(); syncVisual(); syncBots(); mpFrame(dt);""")
rep("""function emitOthers(dt) {
  const R = AI.rv;""", """function emitOthers(dt) {
  trafFx(dt);
  const R = AI.rv;""")

# ---- the endless road: its ways rebuilt with the stretch, moved with the world; a start, back on the road, off it ----
rep("""  AI.demoCk = null;
  endLines();
}""", """  AI.demoCk = null;
  endLines(); trafPaths();
}""")
rep("""  car.pos.x -= dx; car.pos.z -= dz; lap.prev.x -= dx; lap.prev.z -= dz;
""", """  car.pos.x -= dx; car.pos.z -= dz; lap.prev.x -= dx; lap.prev.z -= dz; trafShift(dx, dz);
""")
rep("""  endRunStart(END_START);
}""", """  endRunStart(END_START); trafReset();
}""")
rep("""  const E = END, x = E.X[s] - E.ox, z = E.Z[s] - E.oz, t = Math.atan2(E.X[s + 1] - E.X[s], E.Z[s + 1] - E.Z[s]);
  resetCar(x, z, t); lap.prev.copy(car.pos);""", """  const E = END, x = E.X[s] - E.ox, z = E.Z[s] - E.oz, t = Math.atan2(E.X[s + 1] - E.X[s], E.Z[s + 1] - E.Z[s]), o = TRAF.same + TRAF.onc ? AI_LANE : 0;
  resetCar(x - Math.cos(t) * o, z + Math.sin(t) * o, t); lap.prev.copy(car.pos);                 // (#383: with traffic, in the right lane)""")
rep("""  endPlace(Math.max(2, E.sCar)); endFollow(); endRunStart(E.sCar);""", """  endPlace(Math.max(2, E.sCar)); endFollow(); endRunStart(E.sCar); trafClearNear();""")
rep("""  END.on = false; END.ox = END.oz = 0; endTex(); END.run = null;""", """  END.on = false; END.ox = END.oz = 0; endTex(); END.run = null; trafClear();""")
# (the card: the counts, who drives, the touches; the minimap's dots; the module's state)
rep("""    <div class="row" style="margin-top:6px"><button type="button" data-end="new\"""", """    ${trafRow()}<div class="row" style="margin-top:6px"><button type="button" data-end="new\"""")
rep("""  TRACK.pts.forEach((p, i) => { const [x, y] = mapXY(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  const [cx, cy] = mapXY(car.pos.x, car.pos.z), h = Math.atan2(fwd.x, fwd.z);
  c.save(); c.translate(cx, cy); c.rotate(-h); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
}""", """  TRACK.pts.forEach((p, i) => { const [x, y] = mapXY(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  const [cx, cy] = mapXY(car.pos.x, car.pos.z), h = Math.atan2(fwd.x, fwd.z);
  trafMap(c);
  c.save(); c.translate(cx, cy); c.rotate(-h); c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();
}""")
rep("""if (!AI_WK) timerEl.addEventListener('click', e => {
  const b = e.target.closest('[data-end]'); if (!b || !END.on) return;""", """if (!AI_WK) timerEl.addEventListener('pointerdown', e => {           // (#385: on the press: the card is drawn afresh every frame, so a click's
  const b = e.target.closest('[data-end]'); if (!b || !END.on || e.button) return;   // press and release met two different buttons, and none clicked)
  e.preventDefault(); e.stopPropagation();""")
rep("""b.blur(); if (b.dataset.end === 'new') endStart(endNewSeed()); else restartRun();""",
    """b.blur(); if (b.dataset.end === 'new') endStart(endNewSeed()); else if (/^(?:[to][+-]|s[si])$/.test(b.dataset.end)) trafSet(b.dataset.end); else restartRun();""")
rep("""speeding: Math.round((R?.fast || 0) * 100) / 100,""", """speeding: Math.round((R?.fast || 0) * 100) / 100, contacts: R?.hits || 0, traffic: trafState(),""")

# ---- the code (after the lab's panel: it adds to it) ----
rep("""// ---- a network's configuration and history (#351)
""", block + """
// ---- a network's configuration and history (#351)
""")
rep("""  Object.assign(window.__sim, { wheelGraph: WG, wgShow, wgDraw });   // (#381)
""", """  Object.assign(window.__sim, { wheelGraph: WG, wgShow, wgDraw });   // (#381)
  Object.assign(window.__sim, { traffic: { TRAF, reset: trafReset, set: trafSet, state: trafState, brainOf: trafBrainOf, useNet: aiUseForTraffic, crash: trafCrash, leave: trafLeave }, aiSetStyle, aiLimits, aiLane, aiLeadFind });   // (#383)
""")

open(ep, 'w', encoding='utf-8').write(s)
print('traffic: normal driving and traffic')
