# Traffic on a region's roads (#392): the endless road's traffic cars (traffic-block.js) on the region's network (region-block.js),
# each with a route of its own (random turns at junctions), kept around ours, and the rules at junctions (traffic lights, stop
# and give-way signs, left turns waiting for the oncoming), drawn there for the driver too. The code is region-traffic-block.js;
# the hooks: traffic's functions take the region's way where it is one (trafReset, trafFrame, trafLate, trafShift, trafFar,
# trafEnter's place, trafDecide's way, trafState, a label's text), a traffic car's way may carry its own limits (limK) and
# lane (laneE: aiLimits, aiLane), and the region's start, jump, respawn, lines, card, minimap and state call it.
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/region-traffic.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'region-traffic-block.js'), encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

def hook(head, line):
    rep(head, head + line)

# ---- a traffic car's way with limits and a lane of its own (a region's: limK, laneE)
rep("const P = Pt.P, n = Pt.n, e = new Float32Array(n).fill(-AI_LANE), x = new Float32Array(n)",
    "const P = Pt.P, n = Pt.n, e = Pt.laneE ? Float32Array.from(Pt.laneE) : new Float32Array(n).fill(-AI_LANE), x = new Float32Array(n)")
rep("  if (Pt.roadS) for (let i = 0; i < n; i++) v[i] = endLim(Math.max(0, Pt.roadS[i])) / 3.6;",
    "  if (Pt.limK) for (let i = 0; i < n; i++) v[i] = Pt.limK[i] / 3.6;                                  // (#392: a region's traffic car's way)\n"
    "  else if (Pt.roadS) for (let i = 0; i < n; i++) v[i] = endLim(Math.max(0, Pt.roadS[i])) / 3.6;")
# ---- traffic's functions, the region's where it is one
rep("  if (!END.on || END.reg || MP.edit) return;                          // (#388: none in a region yet)",
    "  if (!END.on || MP.edit) return;\n  if (END.reg) return rgtReset();                                       // (#392: a region's)")
rep("const trafKeep = () => trkSet('carsim.traffic', { same: TRAF.same, onc: TRAF.onc, speed: TRAF.show.speed, inputs: TRAF.show.inputs });",
    "const trafKeep = () => trkSet('carsim.traffic', { same: TRAF.same, onc: TRAF.onc, reg: TRAF.reg, speed: TRAF.show.speed, inputs: TRAF.show.inputs });   // (#392: reg, a region's count)")
rep("const trafKeep = () =>", "TRAF.reg = clamp((trkGet('carsim.traffic')?.reg ?? 0) | 0, 0, RGT_MAX);    // (#392: a region's cars, none until asked for)\nconst trafKeep = () =>")
hook("function trafFar(T) {\n", "  if (END.reg) return rgtFar(T);                                        // (#392)\n")
rep("  const p = trafAt(T.g), hx = p.tx * T.dir, hz = p.tz * T.dir, x = p.x - hz * AI_LANE, z = p.z + hx * AI_LANE;   // (its lane: to the right of its way)",
    "  const p = END.reg ? rgtAt(T) : trafAt(T.g), ln = p.lane || AI_LANE, hx = p.tx * T.dir, hz = p.tz * T.dir, x = p.x - hz * ln, z = p.z + hx * ln;   // (its lane: to the right of its way; #392: a region's, its route's)")
rep("  const b = trafBrainOf(T.key), path = T.dir > 0 ? TRAF.pathF : TRAF.pathR; if (!path) return;",
    "  const b = trafBrainOf(T.key), path = T.way || (T.dir > 0 ? TRAF.pathF : TRAF.pathR); if (!path) return;   // (#392: a region's car has a way of its own)")
rep("function trafFrame(dt) {\n  if (!END.on || !TRAF.list.length || ed.on) return;\n",
    "function trafFrame(dt) {\n  if (!END.on || !TRAF.list.length || ed.on) return;\n  if (END.reg) return rgtFrame(dt);                                     // (#392)\n")
rep("function trafLate(dt) {\n  if (!END.on || !TRAF.act.length) return;\n",
    "function trafLate(dt) {\n  if (!END.on || !TRAF.act.length) return;\n  if (END.reg) return rgtLate(dt);                                      // (#392)\n")
rep("function trafShift(dx, dz) { for (const T of TRAF.act) { T.c.pos.x -= dx; T.c.pos.z -= dz; } }",
    "function trafShift(dx, dz) { for (const T of TRAF.act) { T.c.pos.x -= dx; T.c.pos.z -= dz; } if (END.reg) rgtShift(); }   // (#392: a region's ways with them)")
hook("function trafState() {\n", "  if (END.reg) return rgtState();                                       // (#392)\n")
rep("  const kmh = Math.round(T.v * 3.6), lim = endLim(Math.max(0, Math.round(T.g))), net = S && !S.script;",
    "  const kmh = Math.round(T.v * 3.6), lim = END.reg ? (T.rt ? rgtLim(T) : 0) : endLim(Math.max(0, Math.round(T.g))), net = S && !S.script;")
rep("<i>${T.dir > 0 ? '→ same way' : '← oncoming'} · ${net ? 'network' : 'scripted'}</i>",
    "<i>${END.reg ? rgtSay(T) : T.dir > 0 ? '→ same way' : '← oncoming'} · ${net ? 'network' : 'scripted'}</i>")
# ---- the region: its traffic with a start or a jump, cleared where ours is put back; the signs with its lines; the card's
# row, the minimap's dots and the lamps each frame; the state's traffic and contacts
rep("function regRestart() {\n", "function regRestart() { regRestart0(); trafReset(); }                 // (#392)\nfunction regRestart0() {\n")
rep("function regJump(p) {", "function regJump(p) { regJump0(p); if (END.reg) trafReset(); }        // (#392)\nfunction regJump0(p) {")
rep("function regRespawn() {\n", "function regRespawn() { regRespawn0(); trafClearNear(); }             // (#392)\nfunction regRespawn0() {\n")
rep("function regLines() {\n", "function regLines() { regLines0(); rgtSigns(); }                      // (#392: the junctions' signs and lights)\nfunction regLines0() {\n")
rep("function regMap() {\n", "function regMap() { regMap0(); rgtMap(mapCtx); rgtLamps(); }           // (#392)\nfunction regMap0() {\n")
rep("function regState() {\n", "function regState() { const s = regState0(); s.contacts = END.run?.hits || 0; s.traffic = trafState(); return s; }   // (#392)\nfunction regState0() {\n")
rep("function regOff() {", "function regOff() { regOff0(); rgtOff(); }                             // (#392)\nfunction regOff0() {")
rep("""    <div class="row" style="margin-top:6px"><button type="button" data-reg="new\"""",
    """    ${rgtRow()}<div class="row" style="margin-top:6px"><button type="button" data-reg="new\"""")

# ---- the code, before the boot's preview (after the region's)
rep("""if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""", block + """
if (PV.id && /^[a-z0-9]{12}$/.test(PV.id)) aiPreviewStart(PV.id);      // (#336)
""")
rep("  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n",
    "  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)\n"
    "  Object.assign(window.__sim, { regTraffic: { RGT, set: rgtSet, ctl: rgtCtl, light: rgtLight, hold: rgtHold, nextJ: rgtNextJ, signs: rgtSigns } });   // (#392)\n")
open(ep, 'w', encoding='utf-8').write(s)
print('region-traffic: traffic on a region')
