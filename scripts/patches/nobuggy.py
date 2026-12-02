# Only the cars with a 3D model (#377): the dune buggy, the GR Supra, the 760i and the Cayenne S are gone (they were
# drawn from the sim's own lofted bodies; the twelve left each have a model in models/<key>.glb.gz, MODELS). The three
# road cars' specs are cut out; the buggy is no longer a car to pick, to meet in a room or to see: what is left of it is
# the chassis the engine starts on (`car`, BUGGY, its hidden body), which the boot leaves at once for a listed car,
# START_CAR unless this browser, the room or the caller says another. A car's key that is no longer listed (kept in
# this browser, in a link, in a saved network) is START_CAR's.
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/nobuggy.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

def cut(start, until, put=''):
    """what is between `start` (with it) and `until` (without it) becomes `put`"""
    global s
    assert s.count(start) == 1 and s.count(until) == 1, (s.count(start), s.count(until), start, until)
    i = s.index(start); j = s.index(until, i)
    s = s[:i] + put + s[j:]

# ---- the specs of the road cars without a model
cut("  supra: roadSpec({", "  x7: roadSpec({")
cut("  bmw7: roadSpec({", "  navigator: roadSpec({", "\n")           # (it began on the line that ends the RS 6)
cut("  cayenne: roadSpec({", "  quattroporte: roadSpec({")
rep("Iw: S.Iw || (key === 'supra' ? 1.4 : key === 'x7' ? 2.1 : 1.8),", "Iw: S.Iw || (key === 'x7' ? 2.1 : 1.8),")
rep("pops: key === 'x7' || key === 'bmw7' || key === 'navigator' ? 0.25 : 1,", "pops: key === 'x7' || key === 'navigator' ? 0.25 : 1,")
rep("const BOT_CARS = ['rs6', 'supra', 'cayenne', 'bmw7', 'quattroporte', 'x7', 'navigator', 'p911', 'sl63', 'xjr', 'gt500', 'x5m', 'gle63', 'cayennets', 'arteonr'],",
    "const BOT_CARS = ['rs6', 'quattroporte', 'x7', 'navigator', 'p911', 'sl63', 'xjr', 'gt500', 'x5m', 'gle63', 'cayennets', 'arteonr'],")

# ---- the cars to pick: the modelled ones, the RS 6 first (the car the sim starts on)
cut("const VEHICLE_LIST = {", "const VEHICLES = { buggy: BUGGY };", """const VEHICLE_LIST = {
  rs6: { name: ROAD_CARS.rs6.name, blurb: ROAD_CARS.rs6.blurb },
  x7: { name: ROAD_CARS.x7.name, blurb: ROAD_CARS.x7.blurb },
  navigator: { name: ROAD_CARS.navigator.name, blurb: ROAD_CARS.navigator.blurb },
  quattroporte: { name: ROAD_CARS.quattroporte.name, blurb: ROAD_CARS.quattroporte.blurb },
  xjr: { name: ROAD_CARS.xjr.name, blurb: ROAD_CARS.xjr.blurb },
  sl63: { name: ROAD_CARS.sl63.name, blurb: ROAD_CARS.sl63.blurb },
  p911: { name: ROAD_CARS.p911.name, blurb: ROAD_CARS.p911.blurb },
  cayennets: { name: ROAD_CARS.cayennets.name, blurb: ROAD_CARS.cayennets.blurb },
  gt500: { name: ROAD_CARS.gt500.name, blurb: ROAD_CARS.gt500.blurb },
  x5m: { name: ROAD_CARS.x5m.name, blurb: ROAD_CARS.x5m.blurb },
  gle63: { name: ROAD_CARS.gle63.name, blurb: ROAD_CARS.gle63.blurb },
  arteonr: { name: ROAD_CARS.arteonr.name, blurb: ROAD_CARS.arteonr.blurb },
};
// (#377) every car listed has a 3D model (MODELS). The buggy below is only the chassis the engine starts on: the boot
// leaves it for START_CAR (or the car this browser, the room or the caller asks for) before anything is drawn or driven.
const START_CAR = Object.keys(VEHICLE_LIST)[0];
const carKeyOr = key => VEHICLE_LIST[key] ? key : START_CAR;          // a key no longer listed (the buggy, the Supra…): the first car
""")

# ---- the boot: always onto a listed car
rep("else try { const sv = localStorage.getItem('sandbuggy.vehicle'); if (sv && sv !== 'buggy' && VEHICLE_LIST[sv]) switchVehicle(sv); } catch (e) { console.warn(e); }",
    "else { let sv = null; try { sv = localStorage.getItem('sandbuggy.vehicle'); } catch (e) { console.warn(e); } switchVehicle(carKeyOr(sv)); }")
rep("  if (key && key !== 'buggy' && VEHICLE_LIST[key]) switchVehicle(key);\n  if (hex != null) setPaint(VEH, hex, true);",
    "  switchVehicle(carKeyOr(key));\n  if (hex != null) setPaint(VEH, hex, true);")

# ---- a race room: the others' cars are road cars (no copies of the buggy), and so are the best laps and the ghosts
cut("  if (key !== 'buggy' && ROAD_CARS[key]) {\n    const V = makeRoadVehicle(key); V.vis.visible = true;", "function mpLabel(text, col) {",
    """  const k = carKeyOr(key), V = makeRoadVehicle(k); V.vis.visible = true;
  if (MODELS[k]) loadModel(V);
  return V;
}

""")
rep("pe = { id: pl.id, key: V.key === 'buggy' ? 'buggy' : pl.vehicle, V,", "pe = { id: pl.id, key: pl.vehicle, V,")
rep("const col = pl.col || pl.paint || (pl.vehicle === 'buggy' ? '#d9360b' : '#' + new THREE.Color(ROAD_CARS[pl.vehicle]?.color ?? 0xffffff).getHexString());",
    "const col = pl.col || pl.paint || '#' + new THREE.Color(ROAD_CARS[pl.vehicle]?.color ?? 0xffffff).getHexString();")
rep("if ((e.vehicle === 'buggy' || ROAD_CARS[e.vehicle]) && !seen.has(e.vehicle))", "if (ROAD_CARS[e.vehicle] && !seen.has(e.vehicle))")
rep("mpEsc(e ? (ROAD_CARS[e.vehicle] || BUGGY).short : VEH.short)", "mpEsc(e ? ROAD_CARS[e.vehicle]?.short ?? e.vehicle : VEH.short)")
rep("!(m.vehicle === 'buggy' || ROAD_CARS[m.vehicle])) return;", "!ROAD_CARS[m.vehicle]) return;")
rep("  dentablesOf(BUGGY); MP.buggyTpl = buggy.clone(true);       // the others' buggies: copies of ours as built (its body meshes marked to dent)\n", "")
rep("""  if (V.key === 'buggy' && V !== BUGGY) {               // a copy of the buggy (another player's): the meshes marked on ours
    V.vis.traverse(o => { if (o.isMesh && o.userData.sbDent) list.push(o); });
    return V.dentables = list;
  }
""", "")

# ---- a saved network's preview: one for a car that is gone says so (it would drive another car's weights)
rep("    if (VEHICLE_LIST[n.vehicle] && n.vehicle !== VEH.key) switchVehicle(n.vehicle);",
    "    if (!VEHICLE_LIST[n.vehicle]) throw new Error(`its car (${n.vehicleName || n.vehicle || 'none named'}) is no longer in the sim`);\n    if (n.vehicle !== VEH.key) switchVehicle(n.vehicle);")
rep("const car = ROAD_CARS[n.vehicle]?.name || (n.vehicle === 'buggy' ? 'Dune buggy' : n.vehicle);", "const car = ROAD_CARS[n.vehicle]?.name || n.vehicle;")

# ---- words that named the buggy as a car to drive
rep("else flash('The buggy has no driver aids', '#fff', 1.5); }", "else flash('This car has no driver aids', '#fff', 1.5); }")
rep("const aiRivalWhyNot = () => !ROAD_CARS[aiRivalKey()] ? 'A rival needs a road car' : ", "const aiRivalWhyNot = () => !ROAD_CARS[aiRivalKey()] ? 'A rival needs a car of the list' : ")
open(ep, 'w', encoding='utf-8').write(s)
