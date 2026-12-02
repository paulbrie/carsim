# A replay in the world it was driven in (#384).
# - On the endless road the world is a 400 m window around the car, and a replay goes back along the road: the car was
#   shown over nothing (the tape's start is 30 s back: up to a kilometre). The world now follows the replay's car
#   (endAround: endLap's moves a chunk at a time, and a jump of any length, built at once: the tape's start, 5 s on or
#   back), and comes back around the driver's when the replay ends. endShift takes a move of any length for it (further
#   than the world is wide: nothing is kept, all of it is built).
# - The tape is of one world (WORLD_NO: regenerateWorld, a new endless road): what was driven in another is dropped
#   (rpWorld), it was played back through the new one's hills. T on the endless road keeps the tape (the same road:
#   endBuild moves it to the new origin).
# - The tire marks when the world moves (endShift): their whole buffer must go to the GPU again, but a mark laid in the
#   same frame had left an update range, and three.js then sends the ranges alone: every mark but the newest stayed
#   16 m from its place (ahead of the car: in the air where the road went down, under it where it climbed) until a move
#   in a frame without a new mark. The move now names the whole range itself.
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/replay-world.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

# ---- the worlds counted (beside END: regenerateWorld runs before the replay's own state exists)
rep("const END = { on: false, ox: 0, oz: 0, todo: [] };\n",
    "const END = { on: false, ox: 0, oz: 0, todo: [] };\n"
    "let WORLD_NO = 0;                      // (#384) the worlds built so far (a course, a ground, an endless road): a replay's tape is of one (rpWorld)\n")
rep("  endOff();                                                            // (#380: off the endless road)\n",
    "  endOff();                                                            // (#380: off the endless road)\n"
    "  WORLD_NO++;                                                          // (#384: what was driven before was in another world)\n")
rep("  endRoad(seed || endNewSeed()); endGrow(200);\n", "  endRoad(seed || endNewSeed()); endGrow(200); WORLD_NO++;\n")

# ---- endShift: a move of any length, the marks' whole buffer sent, the place the replay goes back to
rep("  for (const A of [B, H, C, M, RM, GRASS, E.D, E.I, AI.freshC].filter(Boolean)) { if (o > 0) A.copyWithin(0, o); else A.copyWithin(-o, 0, A.length + o); }\n",
    "  const far = Math.abs(dI) >= N || Math.abs(dJ) >= N;                  // (#384: further than the world is wide, endAround's: nothing of it is kept)\n"
    "  if (!far) for (const A of [B, H, C, M, RM, GRASS, E.D, E.I, AI.freshC].filter(Boolean)) { if (o > 0) A.copyWithin(0, o); else A.copyWithin(-o, 0, A.length + o); }\n")
rep("  const strips = [];\n  if (dI) { const a = dI > 0", "  const strips = far ? [[0, N, 0, N]] : [];\n  if (dI && !far) { const a = dI > 0")
rep("  if (dJ) { const a = dJ > 0", "  if (dJ && !far) { const a = dJ > 0")
rep("  skidGeo.attributes.position.needsUpdate = true;\n",
    "  // (#384) all of the marks' buffer to the GPU, as a range: with a range left by a mark laid this frame (flushSkids),\n"
    "  // or added by one before the next render, three.js sends the ranges alone, and the other marks stayed 16 m off\n"
    "  { const A = skidGeo.attributes.position; A.clearUpdateRanges(); if (skidCount) A.addUpdateRange(0, skidCount * 18); A.needsUpdate = true; }\n")
rep("  for (const f of rp.buf) { f.p[0] -= dx; f.p[2] -= dz; }\n",
    "  for (const f of rp.buf) { f.p[0] -= dx; f.p[2] -= dz; }\n"
    "  if (rp.on) { rp.save.pos.x -= dx; rp.save.pos.z -= dz; }             // (#384: where the driver's car is, for the replay's end)\n")

# ---- the same road from its start again (T): the tape stays where it was driven
rep("  E.ox = Math.round(E.X[s] / 16) * 16; E.oz = Math.round(E.Z[s] / 16) * 16; endTex();\n",
    "  const tx = E.ox, tz = E.oz;\n"
    "  E.ox = Math.round(E.X[s] / 16) * 16; E.oz = Math.round(E.Z[s] / 16) * 16; endTex();\n"
    "  for (const f of rp.buf) { f.p[0] += tx - E.ox; f.p[2] += tz - E.oz; }   // (#384: the tape, in the new origin's metres; another road's is dropped, rpWorld)\n")

# ---- the world around a car put anywhere along the road
rep("// each step (updateLap's place): the run, the world kept around the car\nfunction endLap(dt) {", """// (#384) The world kept around the car wherever it is put: a replay's car (it goes back along the road, and jumps: the
// tape's start, 5 s on or back), then the driver's again when the replay ends. Near (within END_NEAR of the middle):
// endLap's moves, a chunk at a time, the strips built over the next frames. From further the car's place on the road
// is looked for afresh (endSeek) and what comes into the world is built at once, the ground drawn with it: the car is
// in the middle of it, not a fog away.
const END_NEAR = 48;
function endSeek() {
  const E = END, x = car.pos.x + E.ox, z = car.pos.z + E.oz, g = endAt(endProg(x, z));   // (the road only ever goes further along its way)
  let bi = g, bd = Infinity;
  for (let s = Math.max(0, g - 300); s <= g + 300; s++) { if (s >= E.X.length) endGrow(s + 50); const d = (E.X[s] - x) ** 2 + (E.Z[s] - z) ** 2; if (d < bd) { bd = d; bi = s; } }
  E.sCar = bi; E.off = Math.sqrt(bd);
}
function endAround() {
  const E = END, sx = Math.abs(car.pos.x) > END_SHIFT ? Math.trunc(car.pos.x / 16) * 16 : 0, sz = Math.abs(car.pos.z) > END_SHIFT ? Math.trunc(car.pos.z / 16) * 16 : 0;
  const jump = Math.max(Math.abs(sx), Math.abs(sz)) > END_NEAR;
  if (jump) endSeek(); else endFollow();
  if (sx || sz) { endShift(sx / CELL, sz / CELL); if (jump) { endFlush(); refreshChunks(car.pos.x, car.pos.z); } }
  else if (Math.abs(E.sCar - E.sl.ref) > 100) endSlice();
  else endWork();
}
// each step (updateLap's place): the run, the world kept around the car
function endLap(dt) {""")

# ---- the replay: its tape of this world alone; on the endless road the world goes where its car is, and back
rep("function recordFrame() {\n  if (simTime - rp.lastRec < 1 / 30 - 1e-6) return; rp.lastRec = simTime;\n",
    "// (#384) the tape is of one world: what was driven in another (a course, a ground, an endless road before this one) is\n"
    "// dropped, it was played back through this one's hills\n"
    "function rpWorld() { if (rp.world !== WORLD_NO) { rp.world = WORLD_NO; rp.buf.length = 0; rp.lastLap = null; } }\n"
    "function recordFrame() {\n  rpWorld();\n  if (simTime - rp.lastRec < 1 / 30 - 1e-6) return; rp.lastRec = simTime;\n")
rep("function startReplay() {\n  if (rp.buf.length < 30) {", "function startReplay() {\n  rpWorld();\n  if (rp.buf.length < 30) {")
rep("  car.pos.fromArray(A.p).lerp(v1.fromArray(C.p), f);\n",
    "  car.pos.fromArray(A.p).lerp(v1.fromArray(C.p), f);\n"
    "  if (END.on) endAround();                                             // (#384: the endless road's world, around the car where it was then)\n")
rep("  car.wheels.forEach((W, i) => Object.assign(W, S.wheels[i]));\n  setCamMode(S.cam === 6 || S.cam === 3 ? 0 : S.cam);",
    "  car.wheels.forEach((W, i) => Object.assign(W, S.wheels[i]));\n"
    "  if (END.on) endAround();                                             // (#384: and back around the car where it is)\n"
    "  setCamMode(S.cam === 6 || S.cam === 3 ? 0 : S.cam);")

# ---- for tests and the bridge
rep("  Object.assign(window.__sim, { renderer });", "  Object.assign(window.__sim, { replay: { rp, start: startReplay, stop: stopReplay, play: playReplay }, skidGeo });   // (#384)\n  Object.assign(window.__sim, { renderer });")
open(ep, 'w', encoding='utf-8').write(s)
