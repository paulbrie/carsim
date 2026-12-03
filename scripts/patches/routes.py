# Routes in a region (#390): from A to B on the region's map (F), the route planned through the junctions (region-gen.js:
# R.route), driven with TRACK following it, its next turn under the card, its line on the minimap, a new one from where
# the car is when it leaves it; the best time per route and car kept (carsim.region.best). The code is route-block.js,
# hooked into region-block.js's functions (regSlice's walks, regFollow, regLap, the card, the minimap, the state).
# Applies to public/sim/engine.js after the other patches (after region.py):
#   python3 scripts/patches/routes.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'route-block.js'), encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

def hook(head, line):
    rep(head, head + line)

# the stretch follows the route (its points know their leg: REG.pk)
rep("  const back = regWalk(c.e, c.i, -c.dir, END_BACK + 1).reverse().map(p => ({ ...p, dir: -p.dir })), ahead = regWalk(c.e, c.i, c.dir, END_AHEAD + 1);",
    "  const rw = rtWalks(c);                                               // (#390: on a route, its way through the junctions)\n"
    "  const back = rw ? rw[0] : regWalk(c.e, c.i, -c.dir, END_BACK + 1).reverse().map(p => ({ ...p, dir: -p.dir })), ahead = rw ? rw[1] : regWalk(c.e, c.i, c.dir, END_AHEAD + 1);")
rep("REG.pd = pts.map(p => p.dir);\n", "REG.pd = pts.map(p => p.dir); REG.pk = pts.map(p => p.k ?? -1);\n")
rep("REG.cur = { e, i: REG.pi[bi], dir: REG.pd[bi] }; return; }", "REG.cur = { e, i: REG.pi[bi], dir: REG.pd[bi], k: REG.pk ? REG.pk[bi] : -1 }; return; }")
rep("  REG.cur = { e: nr.e, i, dir }; E.off = nr.d;\n  regSlice();", "  REG.cur = { e: nr.e, i, dir }; E.off = nr.d;\n  rtReplan();                                                          // (#390: off the route, a new one)\n  regSlice();")
# each step: the route's clock, B
rep("  regFollow();\n  const R = E.run;", "  regFollow();\n  rtFrame(dt);                                                         // (#390)\n  const R = E.run;")
# T: the route again from A; R: no record; another region or none: no route
hook("function regRestart() {\n", "  if (REG.route && rtRestart()) return;                              // (#390: the route again from A)\n")
rep("  if (!p || typeof p !== 'object') p = REG.R.start;", "  if (!p || typeof p !== 'object') p = REG.route ? rtStartPt(REG.route) : REG.R.start;   // (#390: a route's start, A)")
hook("function regRespawn() {\n", "  if (REG.rt && !REG.rt.done && REG.rt.t0 != null) REG.rt.reset = true;   // (#390: no record with a reset)\n")
rep("function regOff() { END.reg = null; REG.lims = null; REG.cur = null; }", "function regOff() { END.reg = null; REG.lims = null; REG.cur = null; REG.route = null; REG.rt = null; rtClose(); }")
rep("  REG.seed = seed; END.reg = REG; END.seed = 'R' + seed; WORLD_NO++;\n", "  REG.seed = seed; END.reg = REG; END.seed = 'R' + seed; WORLD_NO++;\n  REG.route = null; REG.rt = null;                                     // (#390)\n")
# the card, the panel under it, the minimap, the state
rep("title=\"Back to the start (T)\">Restart</button></div>`}`;\n  document.getElementById('nav')", "title=\"Back to the start (T)\">Restart</button></div>`}`;\n  rtCard(more);                                                        // (#390)\n  document.getElementById('nav')")
rep("${bend}${town}`;", "${bend}${town}${rtHint()}`;")
rep("  c.fillStyle = 'rgba(255,140,80,.85)';\n  for (const t of R.towns) {", "  rtMapDraw(c, s);                                                     // (#390)\n  c.fillStyle = 'rgba(255,140,80,.85)';\n  for (const t of R.towns) {")
rep("    road: c ? { id: c.e.id,", "    route: rtState(), road: c ? { id: c.e.id,")
# F: the region's map
rep("  if (END.reg && (e.code === 'Minus' || e.code === 'Equal')) {", "  if (END.reg && e.code === 'KeyF') { rtOpen(); e.rtOpened = true; return; }   // (#390)\n  if (END.reg && (e.code === 'Minus' || e.code === 'Equal')) {")
rep("Drive anywhere (- and = zoom the map).'", "Drive anywhere, or from A to B: F opens its map to plan a route (- and = zoom the minimap).'")

# the simulator module has region-gen.js inside it (__REGION_GEN: lib/sim-module/build.mjs), the page imports it
rep("const regLoad = async () => REG.mod ||= await import(new URL('region-gen.js', import.meta.url).href);",
    "const regLoad = async () => REG.mod ||= typeof __REGION_GEN !== 'undefined' ? __REGION_GEN : await import(new URL('region-gen.js', import.meta.url).href);   // (#390: the module's own)")
# a network's feelers end at the edge of the road it is on (a local road is 7 m wide), the route's road only: the field
# they read is the distance to the stretch (TRACK: the route through a junction), not to any asphalt
rep("const aiHalfW = () => ROAD ? ROAD_HALF : (TRACK.gates[0]?.half ?? 9.5);",
    "const aiHalfW = () => END.reg && REG.cur ? REG.cur.e.half : ROAD ? ROAD_HALF : (TRACK.gates[0]?.half ?? 9.5);   // (#390: a region's road's own)")

# ---- the code, after the region's
rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("place: regJump } });   // (#388)\n", "place: regJump } });   // (#388)\n  window.__sim.region.route = RT_API;                                  // (#390)\n")
open(ep, 'w', encoding='utf-8').write(s)
print('routes: from A to B in a region')
