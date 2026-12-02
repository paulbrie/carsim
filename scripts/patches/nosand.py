# No sand ground (#373): the ground is Earth or Road. Sand stays a surface (painted on a course in patches), not a
# ground to pick: the start menu has Earth and Road, G switches between the two, and any course, room, link or saved
# setting that still says sand (older maps, networks saved on it, this browser's last choice) is on earth. Since #375 the
# course editor's Paint sand brush is commented out too (the patches courses already have stay).
# Applies to public/sim/engine.js and index.html after the other patches (last in the chain):
#   python3 scripts/patches/nosand.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep, hp = os.path.join(d, 'engine.js'), os.path.join(d, 'index.html')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

# a course's base is earth (BASES: what a course file may say; anything else, sand included, is earth)
rep("const BASES = ['sand', 'earth'];", "const BASES = ['earth'];                                     // (#373) no sand ground: a course that says sand is on earth")
rep("let SURF = SURFACES.sand;", "let SURF = SURFACES.earth;")
rep("base: BASES.includes(c.base) ? c.base : 'sand'", "base: 'earth'", 3)
rep("let COURSE = { wp: DEFAULT_WP.map(p => p.slice()), ops: [], base: 'sand', bridges: [], noBridge: [] };",
    "let COURSE = { wp: DEFAULT_WP.map(p => p.slice()), ops: [], base: 'earth', bridges: [], noBridge: [] };")
rep("COURSE = mpCourseFrom(pc?.course, MP.on ? MPQ.get('ground') || 'sand' : null);",
    "COURSE = mpCourseFrom(pc?.course, MP.on ? MPQ.get('ground') || 'earth' : null);")
rep("    : { wp: DEFAULT_WP.map(p => p.slice()), ops: [], base: 'sand', road: false, bridges: [], noBridge: [] };\n  if (ground) { C.base = ground === 'earth' || ground === 'road' ? 'earth' : 'sand'; C.road = ground === 'road'; }",
    "    : { wp: DEFAULT_WP.map(p => p.slice()), ops: [], base: 'earth', road: false, bridges: [], noBridge: [] };\n  if (ground) C.road = ground === 'road';")
rep("  C.base = ROAD || SURF === SURFACES.earth ? 'earth' : 'sand'; C.road = ROAD;", "  C.base = 'earth'; C.road = ROAD;")

# G: earth and road
rep("if (e.code === 'KeyG') { setSurface(ROAD ? 'sand' : SURF === SURFACES.sand ? 'earth' : 'road');",
    "if (e.code === 'KeyG') { setSurface(ROAD ? 'earth' : 'road');")

# setSurface: 'road' or earth (anything else, 'sand' too)
rep("""// 'sand' / 'earth' = off-road course on that ground (the dunes / the countryside); 'road' = the course is paved,
// through the countryside. Another landscape or road bed rebuilds the world: true when it did.
function setSurface(name) {
  const road = name === 'road';
  SURF = road ? SURFACES.earth : SURFACES[name] || SURFACES.sand;
  const changed = road !== ROAD || (road || SURF === SURFACES.earth) !== COUNTRY;
  ROAD = road; COURSE.road = road;
  COURSE.base = SURF === SURFACES.earth ? 'earth' : 'sand'; saveCourse();""",
    """// 'earth' = an off-road course through the countryside; 'road' = the course is paved, through the countryside. There
// is no sand ground (#373): any other name is earth. Another landscape or road bed rebuilds the world: true when it did.
function setSurface(name) {
  const road = name === 'road';
  SURF = SURFACES.earth;
  const changed = road !== ROAD || !COUNTRY;
  ROAD = road; COURSE.road = road;
  COURSE.base = 'earth'; saveCourse();""")

# a saved network's preview: one trained on sand drives on earth
rep("    if (['sand', 'earth', 'road'].includes(n.ground) && n.ground !== (ROAD ? 'road' : COURSE.base)) setSurface(n.ground);",
    "    const ng = n.ground === 'road' ? 'road' : 'earth';             // (#373) one trained on sand drives on earth\n    if (ng !== (ROAD ? 'road' : COURSE.base)) setSurface(ng);")

# a room's ground: a room still on sand (made before) is on earth
rep("""function mpGround(g) {
  if (!['sand', 'earth', 'road'].includes(g) || g === mpGroundNow()) return;""",
    """function mpGround(g) {
  if (g === 'sand') g = 'earth';                                // (#373) no sand ground
  if (!['earth', 'road'].includes(g) || g === mpGroundNow()) return;""")
# the editor's Erase paint hint
rep("erase: 'Paint back to the base ground (Sand / Earth / Road from G).'", "erase: 'Paint back to the base ground (Earth / Road from G).'")
open(ep, 'w', encoding='utf-8').write(s)

h = open(hp, encoding='utf-8').read()
def hrep(a, b):
    global h
    c = h.count(a)
    assert c == 1, (c, a[:140])
    h = h.replace(a, b)
hrep('<button data-s="sand" style="background:#c8963f">Sand<small>soft, deep ruts, roost</small></button>', '')
hrep('<b>G</b> sand / earth', '<b>G</b> earth / road')
# (#375) nor a surface to paint, for now: the editor's Paint sand brush is commented out (a course's sand patches, painted
# before, stay; the brush comes back by taking the comment away)
hrep('<button data-tool="sand">Paint sand</button>', '<!-- <button data-tool="sand">Paint sand</button> (#375: no sand for now) -->')
open(hp, 'w', encoding='utf-8').write(h)
