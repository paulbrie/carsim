# A region (#388): a road network 100 km on a side, from a seed (public/sim/region-gen.js: towns, the main roads between
# them, local roads, their junctions, heights and limits), to drive freely. It is the endless road's moving world with
# another source of roads: END.on with END.reg set, and the region's hooks at the top of the endless road's functions
# (the ground's roads, the stretch that is TRACK, the car's place, the lines and signs, a start, back on the road, the
# card, the limits). The code is region-block.js; the menu gets its card after the endless road's; - and = zoom the
# minimap. No traffic on it yet (trafReset), no training (as the endless road: Drive it drives the lab's network).
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/region.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'region-block.js'), encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

def hook(head, line):
    rep(head, head + line)

# ---- the endless road's functions, the region's where it is one
hook("function endLim(s) {\n", "  if (END.reg) return REG.lims ? REG.lims[clamp(Math.round(s), 0, REG.lims.length - 1)] : 90;   // (#388: the stretch's, each point's road and way)\n")
hook("function endBendAhead(s, far = 300) {\n", "  if (END.reg) return regBendAhead(s, far);\n")
rep("  // the road's points within END_RAD of them: the nearest to each cell\n",
    "  if (END.reg) { regRoads(i0, i1, j0, j1); regFillEnd(i0, i1, j0, j1); return; }   // (#388: every road near them)\n"
    "  // the road's points within END_RAD of them: the nearest to each cell\n")
hook("function endSlice() {\n", "  if (END.reg) return regSlice();\n")
hook("function endLines() {\n", "  if (END.reg) return regLines();\n")
hook("function endBuild(s) {\n", "  if (END.reg) return regBuild(s);\n")
hook("function endFollow() {\n", "  if (END.reg) return regFollow();\n")
hook("function endSeek() {\n", "  if (END.reg) return regFollow(true);\n")
hook("function endState() {\n", "  if (END.reg) return regState();\n")
hook("function endOver(why) {\n", "  if (END.reg) return regOver(why);\n")
hook("function endLap(dt) {\n", "  if (END.reg) return regLap(dt);\n")
hook("function endPlace(s) {\n", "  if (END.reg) return regPlace(s);\n")
hook("function endRestart() {\n", "  if (END.reg) return regRestart();\n")
hook("function endRespawn() {\n", "  if (END.reg) return regRespawn();\n")
hook("function endResetBest() {\n", "  if (END.reg) { flash('A region keeps no best: drive anywhere', '#ffd88a', 1.5); return; }\n")
hook("function endHud() {\n", "  if (END.reg) return regHud();\n")
rep("const endDist = () => END.run ? END.run.max - END.run.s0 : 0;",
    "const endDist = () => !END.run ? 0 : END.reg ? REG.odo - END.run.odo0 : END.run.max - END.run.s0;   // (#388: a region's, the distance driven)")
# (another endless road, or off both: no region left)
rep("function endStart(seed) {\n  if (!endCan()) return;\n", "function endStart(seed) {\n  if (!endCan()) return;\n  if (END.reg) regOff();                                               // (#388)\n")
rep("  if (!END.on) return;\n  END.on = false; END.ox = END.oz = 0;", "  if (!END.on) return;\n  regOff();                                                            // (#388)\n  END.on = false; END.ox = END.oz = 0;")
# the endless road's card isn't on while a region is
rep("const b = document.createElement('button'); b.type = 'button'; b.className = 'trk' + (END.on ? ' on' : ''); b.disabled = !!TRK.busy;\n  const last = trkGet('carsim.endless')?.seed",
    "const b = document.createElement('button'); b.type = 'button'; b.className = 'trk' + (END.on && !END.reg ? ' on' : ''); b.disabled = !!TRK.busy;\n  const last = trkGet('carsim.endless')?.seed")
rep("<small>${END.on ? `road ${mpEsc(END.seed)}", "<small>${END.on && !END.reg ? `road ${mpEsc(END.seed)}")
rep("b.addEventListener('click', () => { b.blur(); endStart(END.on ? endNewSeed() : last || endNewSeed()); });",
    "b.addEventListener('click', () => { b.blur(); endStart(END.on && !END.reg ? endNewSeed() : last || endNewSeed()); });")
rep("  endCard(grid);                                                       // (#380)\n",
    "  endCard(grid);                                                       // (#380)\n  regCard(grid);                                                       // (#388)\n")
# no traffic on it (yet)
rep("function trafReset() {\n  trafClear();\n  if (!END.on || MP.edit) return;", "function trafReset() {\n  trafClear();\n  if (!END.on || END.reg || MP.edit) return;                          // (#388: none in a region yet)")
# - and = zoom its minimap
rep("  if (e.code === 'KeyG') {", "  if (END.reg && (e.code === 'Minus' || e.code === 'Equal')) { regZoom(e.code === 'Minus' ? 1 : -1); return; }   // (#388)\n  if (e.code === 'KeyG') {")

# ---- the code, after the endless road's
rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n",
    "  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n"
    "  Object.assign(window.__sim, { region: { start: regStart, REG, state: regState, zoom: regZoom, load: regLoad, place: regJump } });   // (#388)\n")
open(ep, 'w', encoding='utf-8').write(s)
print('region: a road network')
