# The endless road (#380): one road that never ends, from a seed, built ahead of the car as it drives: no laps, no
# gates; a run is how far it gets along the road. The 400 m world moves with the car (whole 16 m chunks at a time: the
# ground's arrays, the car, the camera, the marks), the strip coming into it built from the road and the countryside's
# hills in the world's own metres; TRACK is the stretch of road around the car. The code is endless-block.js; here
# its hooks: the ground's textures follow the origin (END_U), updateLap / restartRun / respawn / the timer's card are
# the road's while it is on, and what makes no sense on it (the editor, training, bots, a rival, another ground) says
# so. The menu's tracks get its card (endCard); picking a track, or a ground, leaves it (regenerateWorld: endOff).
# Applies to public/sim/engine.js after the rest of the chain (last):
#   python3 scripts/patches/endless.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'endless-block.js'), encoding='utf-8').read()

def rep(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:140])
    s = s.replace(a, b)

# ---- the state, early (saveCourse looks at it at boot), and the textures' offsets ----
rep("""const M = new Uint8Array(V * V);       // painted ground type per cell: 0 = course base, 1 = sand, 2 = earth
""", """const M = new Uint8Array(V * V);       // painted ground type per cell: 0 = course base, 1 = sand, 2 = earth
// the endless road (#380, endless-block.js): on, its road and the world's origin; END_U the ground's textures' offsets for it
const END = { on: false, ox: 0, oz: 0, todo: [] };
const END_U = { uv: { value: new THREE.Vector2() }, w: { value: new THREE.Vector2() } };
""")
rep("""  sh.uniforms.paintMap = paintU;""", """  sh.uniforms.paintMap = paintU; sh.uniforms.uEndUv = END_U.uv; sh.uniforms.uEndW = END_U.w;""")
rep("""  sh.vertexShader = 'attribute float aDist;\\nattribute float aSurf;\\n""", """  sh.vertexShader = 'uniform vec2 uEndUv;\\nattribute float aDist;\\nattribute float aSurf;\\n""")
rep("""vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');""",
    """vWXZ = (modelMatrix * vec4(transformed, 1.0)).xz;')
    .replace('#include <uv_vertex>', THREE.ShaderChunk.uv_vertex.replace('( MAP_UV, 1 )', '( MAP_UV + uEndUv, 1 )').replace('( BUMPMAP_UV, 1 )', '( BUMPMAP_UV + uEndUv, 1 )'));   // (#380: the world's origin)""")
rep("""  sh.fragmentShader = 'varying float vDist;\\nvarying float vSurf;\\nvarying vec2 vWXZ;\\nuniform sampler2D paintMap;""",
    """  sh.fragmentShader = 'uniform vec2 uEndW;\\nvarying float vDist;\\nvarying float vSurf;\\nvarying vec2 vWXZ;\\nuniform sampler2D paintMap;""")
rep("""float macro = texture2D(macroMap, vWXZ / 97.0).r * 0.6 + texture2D(macroMap, vWXZ / 23.0 + 0.4).r * 0.4;""",
    """float macro = texture2D(macroMap, (vWXZ + uEndW) / 97.0).r * 0.6 + texture2D(macroMap, (vWXZ + uEndW) / 23.0 + 0.4).r * 0.4;""")

# (the far ground drawn afresh: where it is; endShift moves it with the world till then)
rep("""function updateFar() {
  if (AI_WK) return;
""", """function updateFar() {
  if (AI_WK) return;
  farMesh.position.set(0, 0, 0);                                       // (#380)
""")

# (the room's best laps: not this road's; the wreck card: no gate, no lap)
rep("""  const show = MP.on && !!MP.records && !ed.on && timerEl.offsetWidth > 0, replayBtn""", """  const show = MP.on && !END.on && !!MP.records && !ed.on && timerEl.offsetWidth > 0, replayBtn""")
rep("""  document.getElementById('wreck').style.display = 'flex';
  flash('WRECKED', '#ff5040', 3);""", """  document.getElementById('wreck').style.display = 'flex'; endWreckCard();
  flash('WRECKED', '#ff5040', 3);""")

# ---- the course stays the one it came from ----
rep("""  if (MP.on || MP.edit) return true;
  try { localStorage.setItem('sandbuggy.course'""", """  if (MP.on || MP.edit || END.on) return true;
  try { localStorage.setItem('sandbuggy.course'""")

# ---- no laps: the run, the start, back on the road, the timer's card ----
rep("""function updateLap(dt) {
""", """function updateLap(dt) {
  if (END.on) { endLap(dt); return; }
""")
rep("""function restartRun() { lap.started = false;""", """function restartRun() { if (END.on) { endRestart(); return; } lap.started = false;""")
rep("""function placeAtGate(i, back) {
""", """function placeAtGate(i, back) {
  if (END.on) { endPlace(END_START); return; }                         // (#380: the road's start; restartRun built the world there)
""")
rep("""function respawn() { if (lap.lastGate < 0)""", """function respawn() { if (END.on) { endRespawn(); return; } if (lap.lastGate < 0)""")
rep("""function resetBest() {
""", """function resetBest() {
  if (END.on) { endResetBest(); return; }
""")
rep("""  const more = !!MP_FOLD.more, netBest = """, """  if (END.on) { endHud(); return; }
  const more = !!MP_FOLD.more, netBest = """)
# (botPath and the line's start: no start gate on it)
rep("""const g0 = TRACK.gates[0]; let s0 = 0, bd = Infinity; P.forEach(""", """const g0 = TRACK.gates[0]; let s0 = 0, bd = Infinity; if (g0) P.forEach(""")
rep("""const g = TRACK.gates[0]; let bi = 0, bd = Infinity; Pt.P.forEach(""", """const g = TRACK.gates[0]; let bi = 0, bd = Infinity; if (g) Pt.P.forEach(""")

# ---- leaving it: a course's world, a ground ----
rep("""function regenerateWorld() {
""", """function regenerateWorld() {
  endOff();                                                            // (#380: off the endless road)
""")
rep("""function setSurface(name) {
""", """function setSurface(name) {
  if (END.on) endLeave();                                              // (#380: the course it came from, then the ground)
""")
rep("""  setSurface(bt.dataset.s); document.getElementById('menu').style.display = 'none'; startAudio();""",
    """  if (!END.on) setSurface(bt.dataset.s); document.getElementById('menu').style.display = 'none'; startAudio();   // (#380: the endless road is a road)""")
rep("""  if (e.code === 'KeyG') { setSurface(""", """  if (e.code === 'KeyG') { if (END.on) { flash('The endless road is a road: pick a track for another ground', '#ffd88a', 2); return; } setSurface(""")

# ---- what it has none of ----
rep("""function toggleEditor(on) {
  if (on === ed.on) return;
""", """function toggleEditor(on) {
  if (on === ed.on) return;
  if (on && END.on) { flash('No editor on the endless road: pick a track first', '#ffd88a', 2); return; }
""")
rep("""function setBots(n) {
""", """function setBots(n) {
  if (END.on) { flash('No bots on the endless road', '#ffd88a', 1.5); return; }
""")
rep("""  if (on && !aiAllowed()) { flash('Not during a race', '#ffd88a', 1.5); return; }
  if (on) {
    if (rp.on) stopReplay();""", """  if (on && !aiAllowed()) { flash('Not during a race', '#ffd88a', 1.5); return; }
  if (on && END.on) { AI.stopWhy = { why: 'no training on the endless road: train on a track, then Drive it here', gen: AI.gen, auto: false }; flash('No training on the endless road: train on a track, then Drive it here', '#ffd88a', 3); aiShow(); return; }
  if (on) {
    if (rp.on) stopReplay();""")
rep("""  if (on && race && AI.rv) AI.rv.ck = null;""", """  if (on && race && END.on) { flash('No rival on the endless road', '#ffd88a', 2); return; }
  if (on && race && AI.rv) AI.rv.ck = null;""")

# ---- the menu: its card after the tracks; a track from it ----
rep("""  if (TRK.busy || ed.on || id === trkNow()) return;""", """  if (TRK.busy || ed.on || (id === trkNow() && !END.on)) return;""")
rep("""    if (id && !trkNow() && !TRK.fresh && !trkSet('carsim.course.mine', COURSE))""", """    if (id && !END.on && !trkNow() && !TRK.fresh && !trkSet('carsim.course.mine', COURSE))""")
rep("""const trkMine = () => !trkNow() ? COURSE : trkGet('carsim.course.mine');""", """const trkMine = () => END.on ? END.prev.mine : !trkNow() ? COURSE : trkGet('carsim.course.mine');""")
rep("""  const grid = TRK.el.querySelector('.trkGrid'), now = trkNow(), mine = trkMine()""", """  const grid = TRK.el.querySelector('.trkGrid'), now = END.on ? null : trkNow(), mine = trkMine()""")
rep("""  grid.querySelectorAll('button').forEach((b, i) => { b.querySelector('b').textContent = cards[i].name; b.addEventListener('click', () => { b.blur(); trkPick(b.dataset.t); }); });
""", """  grid.querySelectorAll('button').forEach((b, i) => { b.querySelector('b').textContent = cards[i].name; b.addEventListener('click', () => { b.blur(); trkPick(b.dataset.t); }); });
  endCard(grid);                                                       // (#380)
""")

# ---- in a race room (#380: outside races, as the autopilot): ours not sent, theirs and the ghost not shown; a race leaves it ----
rep("""  if ((MP.sendT += dt) >= 0.05 && !rp.on && !ed.on && !AI.training) {""", """  if ((MP.sendT += dt) >= 0.05 && !rp.on && !ed.on && !AI.training && !END.on) {""")
rep("""    const show = B.length > 0 && now - pe.rx < PEER_STALE && """, """    const show = !END.on && B.length > 0 && now - pe.rx < PEER_STALE && """)
rep("""  const show = G.course === MP.courseKey && G.ground === mpGroundNow() && !rp.on && !ed.on && t <= dur + 1.5;""",
    """  const show = !END.on && G.course === MP.courseKey && G.ground === mpGroundNow() && !rp.on && !ed.on && t <= dur + 1.5;""")
rep("""function mpSendHit(h) {
  if (AI.training) return;""", """function mpSendHit(h) {
  if (AI.training || END.on) return;""")
rep("""carRepairHook = () => { if (!AI.training) mpPost({ t: 'repair' }); };""", """carRepairHook = () => { if (!AI.training && !END.on) mpPost({ t: 'repair' }); };""")
rep("""function mpGrid(slot) {
  aiHalt(true, 'a race started');""", """function mpGrid(slot) {
  aiHalt(true, 'a race started');
  endLeave();                                                          // (#380: back on the room's track)""")

# ---- the code ----
rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("""  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)
""", """  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)
  Object.assign(window.__sim, { endless: { start: endStart, leave: endLeave, restart: endRestart, END, dist: endDist, best: endBest, lim: endLim, bendAhead: endBendAhead, state: endState } });   // (#380)
""")

open(ep, 'w', encoding='utf-8').write(s)
print('endless: the endless road')
