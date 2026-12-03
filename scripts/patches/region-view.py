# A region's distant view and its towns (#394): past the world's 400 m square a coarse far ground out to 3 km (the region's
# hills, or a real place's elevation map) with its big roads and its woods, the fog further and the camera's reach with it;
# and houses along the streets of its towns (around an invented town's square too), solid in the world. The code is
# region-view-block.js; the hooks: the region's card each HUD frame (rvFrame), the world's move (endShift: rvPlace), its
# lines drawn again (rvLines), off the region (rvOff), the scenery's solid things and room to grow (endScenery, scnRoom).
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/region-view.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'region-view-block.js'), encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

rep("function regHud() {\n", "function regHud() { regHud0(); rvFrame(); }                          // (#394: the far view, the towns)\nfunction regHud0() {\n")
rep("function regLines() { regLines0(); rgtSigns(); }", "function regLines() { regLines0(); rgtSigns(); rvLines(); }")
rep("function regOff() { regOff0(); rgtOff(); }", "function regOff() { regOff0(); rgtOff(); rvOff(); }")
rep("  tick(); endSlice(); tick();\n", "  if (END.reg) rvPlace();                                              // (#394: the far view with it)\n  tick(); endSlice(); tick();\n")
rep("  SCN.items = out; SCN.grid.clear();\n", "  if (END.reg) rvHouseItems(out);                                      // (#394: the towns' houses, solid)\n  SCN.items = out; SCN.grid.clear();\n")
rep("function endScenery() {\n", "function endScenery() {\n  if (END.reg) rvWorldTiles();                                         // (#394: the houses under the world first)\n")
rep("function scnRoom(x, z, d) {\n", "function scnRoom(x, z, d) {\n  if (END.reg && rvHouseAt(x, z)) return false;                        // (#394: not on a house)\n")

rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n",
    "  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n"
    "  Object.assign(window.__sim, { regView: { RV, far: rvFar, tile: rvTile, frame: rvFrame, houses: rvHouses, houseAt: rvHouseAt } });   // (#394)\n")
open(ep, 'w', encoding='utf-8').write(s)
print('region-view: the distant view and towns')
