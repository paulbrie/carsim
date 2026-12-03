# A region in a race room (#393): the room is on a region instead of a map (the hub's room.region, a seed), every sim
# builds it from the seed and the drivers see each other in it. Their cars go to the room in the region's own metres
# (not the 400 m world's, which moves with each car), marked with the seed; the others' are drawn where that is in our
# world when they are within it, and shown on the region's minimap and in its card at any distance; the room's panel
# puts a driver on the road behind another (Go to). The code is region-room-block.js; here its hooks in the
# multiplayer block's functions (mpFrame, mpMessage, the hit and repair hooks, the room's course and ground while on a
# region) and in the region's (regStart for a room, each driver's start, the card, the minimap).
# Races there are on a route from A to B (#390's routes): the room's route (the host's, from the region's map) planned in
# every sim, the grid at A, the standings by the metres left, the finish B; the route's best times are the room's (runs
# from A outside races, with their path), and the chosen one's ghost is drawn in the region.
# Applies to public/sim/engine.js after the other patches (last in the chain, after region.py):
#   python3 scripts/patches/region-room.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'region-room-block.js'), encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

# ---- the room's messages: its region, a jump to another driver
rep("    case 'cover': MP.coverL = ",
    "    case 'region': mpRegion(m.seed); mpRoute(m.route, m.host); break;   // (#393: the room's region, null: its map; its route to race)\n"
    "    case 'goto': mpGoto(m.id); break;                                  // (#393: onto the road behind another driver)\n"
    "    case 'routeMap': if (MP.region && mpHere()) rtOpen(); break;       // (#393: the region's map, to pick the room's route)\n"
    "    case 'cover': MP.coverL = ")

# ---- ours to the room: where the room's world is ours, in the world's own metres, marked with the region
rep("  if ((MP.sendT += dt) >= 0.05 && !rp.on && !ed.on && !AI.training && !END.on) {\n    MP.sendT = 0;\n    const R = car.wheels[2];\n"
    "    mpPost({ t: 's', p: car.pos.toArray(), q: car.q.toArray(), v: car.vel.dot(fwd), st: car.steer, sp: R?.omega || 0, prog: mpProgress(), lap: lap.lapNo, sk: mpSkidsOut(), ts: Math.round(now) });\n"
    "    MP.sent.push({ t: now, x: rd2(car.pos.x), y: rd2(car.pos.y), z: rd2(car.pos.z) });",
    "  if ((MP.sendT += dt) >= 0.05 && !rp.on && !ed.on && !AI.training && mpHere()) {\n    MP.sendT = 0;\n    const R = car.wheels[2], wp = mpWorldPos();   // (#393: the region's metres on a region)\n"
    "    mpPost({ t: 's', p: wp, q: car.q.toArray(), v: car.vel.dot(fwd), st: car.steer, sp: R?.omega || 0, prog: END.on ? mpRegProg() : mpProgress(), lap: lap.lapNo, sk: mpSkidsOut(), ts: Math.round(now), ...(END.on ? { rg: MP.region } : {}) });\n"
    "    MP.sent.push({ t: now, x: rd2(wp[0]), y: rd2(wp[1]), z: rd2(wp[2]) });")
rep("function mpSendHit(h) {\n  if (AI.training || END.on) return;", "function mpSendHit(h) {\n  if (AI.training || !mpHere()) return;")
rep("carRepairHook = () => { if (!AI.training && !END.on) mpPost({ t: 'repair' }); };", "carRepairHook = () => { if (!AI.training && mpHere()) mpPost({ t: 'repair' }); };")

# ---- theirs: shown where the room's world is ours and they are within it; their place in our world
rep("    const show = !END.on && B.length > 0 && now - pe.rx < PEER_STALE && ", "    const show = mpHere() && mpNear(B) && B.length > 0 && now - pe.rx < PEER_STALE && ")
rep("    pe.q.copy(mpQa.fromArray(A.q)).slerp(mpQb.fromArray(C.q), Math.min(f, 1));\n",
    "    if (END.on) { pe.pos.x -= END.ox; pe.pos.z -= END.oz; }             // (#393: from the region's metres to our world's)\n"
    "    pe.q.copy(mpQa.fromArray(A.q)).slerp(mpQb.fromArray(C.q), Math.min(f, 1));\n")

# ---- the room's map and ground while it is on a region: kept for the way back, the region stays
rep("function mpSetCourse(key, course) {\n  if (!key || key === MP.courseKey) return;\n",
    "function mpSetCourse(key, course) {\n  if (!key || key === MP.courseKey) return;\n"
    "  if (MP.region && END.on) { MP.courseKey = key; END.prev.course = mpCourseFrom(course, END.prev.road ? 'road' : END.prev.course.base); return; }   // (#393: the map waits)\n")
rep("    clearSkids(); regenerateWorld(); showBusy('');\n    if (MP.hold && MP.slot >= 0 && !MP.spectator) mpGrid(MP.slot);",
    "    if (MP.region && END.on) { END.prev.course = mpCourseFrom(course, END.prev.road ? 'road' : END.prev.course.base); showBusy(''); return; }   // (#393: the region came first)\n"
    "    clearSkids(); regenerateWorld(); showBusy('');\n    if (MP.hold && MP.slot >= 0 && !MP.spectator) mpGrid(MP.slot);")
# (and off on a road of our own in a room on a map: the room saying its ground again, with every change of the room,
# took the driver off it)
rep("function mpGround(g) {\n  if (g === 'sand') g = 'earth';                                // (#373) no sand ground\n",
    "function mpGround(g) {\n  if (g === 'sand') g = 'earth';                                // (#373) no sand ground\n"
    "  if (MP.region) return;                                             // (#393: a region is a road; the map's ground comes again with the map)\n"
    "  if (END.on && g === (END.prev.road ? 'road' : END.prev.course.base)) return;   // (off on a road of our own: the room's ground is the one we left)\n")

# ---- the region's own functions
# for a room: the room's seed, whatever the driver was doing (a build under way for another seed starts again)
rep("async function regStart(seed) {\n  if (!endCan() || REG.busy) return;", "async function regStart(seed, room) {\n  if (!(room ? MP.region : endCan()) || REG.busy) return;")
rep("  REG.busy = false; showBusy('');\n  if (!endCan()) return;",
    "  REG.busy = false; showBusy('');\n"
    "  if (MP.region ? !room || seed !== MP.region : room || !endCan()) { if (MP.region) regStart(MP.region, true); return; }   // (#393: the room's region, as it is now)")
rep("  const st = REG.R.start;\n  regBuild(st); regPlace(st);", "  const st = mpRegSpot();                                              // (#393: in a room, each driver's own place)\n  regBuild(st); regPlace(st);")
# the room's region is the room's: no road or region of one's own from it, no button back to the track
rep("const endCan = () => !MP.edit && !MP.watch && !MP.spectator && !ed.on && aiAllowed();", "const endCan = () => !MP.edit && !MP.watch && !MP.spectator && !MP.region && !ed.on && aiAllowed();")
rep("    const show = END.on || endCan(), t = END.on ?", "    const show = !MP.region && (END.on || endCan()), t = END.on ?")
# its card: the others and how far they are (where the traffic's rows are, alone); New region is the host's, in the room's panel
rep("""${rgtRow()}<div class="row" style="margin-top:6px"><button type="button" data-reg="new" title="Another region">New region</button>""",
    """${MP.region ? mpRegRows() : rgtRow()}<div class="row" style="margin-top:6px">${MP.region ? '' : '<button type="button" data-reg="new" title="Another region">New region</button>'}""")
# (and no traffic there: each sim's cars would be its own, seen by nobody else)
rep("function rgtReset() {\n", "function rgtReset() {\n  if (MP.region) return;                                               // (#393: none in a room's region)\n")
rep("  regMap();\n}", "  regMap(); mpRegMap();                                                // (#393: the other drivers on it)\n}")

# ---- races on the room's route
# the region built: the room's route planned on it (and a race waiting for it gridded)
rep("  trkSet('carsim.region', { seed });\n  trkShow(); aiShow();\n}", "  trkSet('carsim.region', { seed });\n  trkShow(); aiShow();\n  if (room) mpPlan();                                                  // (#393: the room's route on it)\n}")
# the grid is at A (and at boot, before the region is built, nowhere yet)
rep("function mpGrid(slot) {\n  aiHalt(true, 'a race started');\n", "function mpGrid(slot) {\n  aiHalt(true, 'a race started');\n  if (MP.region) { mpRegGrid(); return; }                             // (#393: a region's grid is at A, on the room's route)\n")
rep("  mpBestFrame(dt); mpGhostFrame(dt);\n", "  mpBestFrame(dt); mpGhostFrame(dt); mpRegFrame(dt);                  // (#393: a route race's clock, a run's path)\n")
# B: the finish in a race; a run that counts, to the room's best times
rep("function rtArrive(t) {\n  const ro = REG.route, st = REG.rt; if (!st || st.done) return;\n",
    "function rtArrive(t) {\n  const ro = REG.route, st = REG.rt; if (!st || st.done) return;\n"
    "  if (MP.region && mpRacing() && MP.gridRace === MP.race) { mpRegFinish(); return; }   // (#393: a race's finish, no record)\n")
rep("  st.done = { t, m: REG.odo - st.odo0, counts: !why };\n", "  st.done = { t, m: REG.odo - st.odo0, counts: !why };\n  mpRegRun(st);                                                        // (#393: the room's best times)\n")
# during a race the route is the room's: no map, no leaving it, no start again
rep("function rtOpen() {\n  if (!END.reg || AI_WK || ed.on) return;\n", "function rtOpen() {\n  if (!END.reg || AI_WK || ed.on) return;\n  if (mpRaceLock()) { flash('Not during a race', '#ffd88a', 1.5); return; }   // (#393)\n")
rep("function rtLeave() { REG.route = null;", "function rtLeave() { if (mpRaceLock()) return; REG.route = null;")
rep("function rtRestart() {\n  const ro = REG.route; if (!ro) return false;\n", "function rtRestart() {\n  const ro = REG.route; if (!ro) return false;\n  if (mpRaceLock()) return true;                                       // (#393: not in a race)\n")
# the region's map: the host makes the planned route the room's
rep("${btn('drive', 'Drive it', 'Go to A and drive the route (Enter)', !!P)}", "${MP.region && MP.host ? btn('room', 'Race it', 'Make it the room\\'s route: races are from its A to its B', !!P) : ''}${btn('drive', 'Drive it', 'Go to A and drive the route (Enter)', !!P)}")
rep("background:${k === 'drive' ? '#2f6cf0' : 'rgba(255,255,255,.06)'}", "background:${k === (MP.region && MP.host ? 'room' : 'drive') ? '#2f6cf0' : 'rgba(255,255,255,.06)'}")   # (the host's main button there is Race it)
rep("    else if (a === 'drive' && RT.plan) { rtClose(); rtDrive(RT.plan); }\n", "    else if (a === 'drive' && RT.plan) { rtClose(); rtDrive(RT.plan); }\n    else if (a === 'room' && RT.plan) { rtClose(); mpRouteSet(RT.plan); }   // (#393)\n")
# the card: the room's route and its best time
rep("  rtCard(more);                                                        // (#390)\n", "  rtCard(more);                                                        // (#390)\n  mpRegCard(more);                                                     // (#393: the room's route)\n")
# the ghost of a route's best time: its path is in the region's metres
rep("  const V = mpGhost.V = mpMakeVehicle(m.vehicle);\n", "  mpGhost.rt = mpRegGhost(m);                                          // (#393: a route's)\n  const V = mpGhost.V = mpMakeVehicle(m.vehicle);\n")
rep("  const G = mpGhost, V = G.V; if (!V) return;\n  const t = lap.started ? simTime - lap.lapStart : 0, dur = (G.n - 1) * GH_DT;",
    "  const G = mpGhost, V = G.V; if (!V) return;\n  if (G.rt) { mpRegGhostFrame(dt); return; }                           // (#393)\n  const t = lap.started ? simTime - lap.lapStart : 0, dur = (G.n - 1) * GH_DT;")

# ---- at boot: the room's region, once the sim is up
rep("  mpPost({ t: 'ready' });\n", "  mpPost({ t: 'ready' });\n  if (MP.region) regStart(MP.region, true);                            // (#393)\n")

# ---- the code, after the region's
rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("  Object.assign(window.__sim, { region: { start: regStart,", "  Object.assign(window.__sim, { mpRoom: { here: mpHere, region: mpRegion, goto: mpGoto, spot: mpRegSpot, route: mpRoute, plan: () => MP.plan, setRoute: mpRouteSet, grid: mpRegGrid, prog: mpRegProg, trace: mpRegTrace, RG, ghost: mpGhost } });   // (#393)\n  Object.assign(window.__sim, { region: { start: regStart,")
open(ep, 'w', encoding='utf-8').write(s)
print('region-room: a region in a race room')
