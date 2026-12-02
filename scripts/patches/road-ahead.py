# The road ahead as inputs (#379): at each distance the network can look at (AI_LOOK: 6, 15, 30, 50 and 100 m, or by
# time with "look ahead by time", as the line's), three more things to choose from, each distance an input of its own:
#   sides<d>  where the road's left and right sides are there (two values: the sine of each one's bearing, as line<d>)
#   bank<d>   how much the road leans to the side there, degrees / 10 (+ its left side the higher)
#   climb<d>  the slope from the road under the car to the road there, degrees / 10 (+ uphill)
# The heights are the road's as built (the ground before any wheel wore it, a bridge's deck where the course goes over
# one), read once per course along the centre line (aiRoad), so a try's ruts don't move them and every core has the same.
# In the lab's list each kind is one row with a box per distance; watching a duel they are drawn on the road (seeFrame).
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/road-ahead.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

# ---- the inputs: after the line's, each distance one to tick
rep("""// the inputs to choose from (Inputs & outputs, in the panel): each gives one number or a few, roughly -1..1, shown in real units
const AI_INPUTS = [""", """// (#379) the road ahead at those distances: its two sides, its tilt, the climb to it. An input each (sides6, bank30,
// climb100…: AI_ROAD_IN says which kind and which distance), a row of the lab's list each kind (`row`)
const AI_ROAD = ['sides', 'bank', 'climb'], AI_ROAD_IN = {};
for (const r of AI_ROAD) AI_LOOK.forEach((m, k) => { AI_ROAD_IN[r + m] = [r, k]; });
const aiSlope = v => (v > 0 ? '+' : '') + (v * 10).toFixed(1) + '°';
const aiLk = new Int32Array(AI_LOOK.length), aiLd = new Float32Array(AI_LOOK.length);   // where the last look went: the line's point, how far
// the inputs to choose from (Inputs & outputs, in the panel): each gives one number or a few, roughly -1..1, shown in real units
const AI_INPUTS = [""")
rep("""  { id: 'offset', names: ['offset'], tip: 'how far it is to the side of the racing line (+ left)', show: v => (v * 5).toFixed(1) + ' m' },
""", """  ...AI_LOOK.map(m => ({ id: 'sides' + m, row: 'sides', names: [`side ${m} m L`, `side ${m} m R`], tip: `where the road's left and right sides are ${m} m ahead (the sine of each one's bearing, as the line's)`, show: aiDeg })),
  ...AI_LOOK.map(m => ({ id: 'bank' + m, row: 'bank', names: [`tilt ${m} m`], tip: `how much the road leans to the side ${m} m ahead, in degrees (+ its left side the higher, − its right)`, show: aiSlope })),
  ...AI_LOOK.map(m => ({ id: 'climb' + m, row: 'climb', names: [`climb ${m} m`], tip: `the slope from the road under the car to the road ${m} m ahead, in degrees (+ uphill, − downhill)`, show: aiSlope })),
  { id: 'offset', names: ['offset'], tip: 'how far it is to the side of the racing line (+ left)', show: v => (v * 5).toFixed(1) + ' m' },
""")
# room for every input at once (29 before, 20 more)
rep("const aiX = new Float32Array(32), aiY = new Float32Array(3),", "const aiX = new Float32Array(64), aiY = new Float32Array(3),")

# ---- the road's heights along the course, as built
rep("function aiFreshGround() { AI.freshC = C.slice(); aiGT.all = true; }", """function aiFreshGround() { AI.freshC = C.slice(); aiGT.all = true; AI.roadFor = null; }
// (#379) the road as built, at each of the line's points (botPath, a metre apart): y, its height on the centre line, and
// bank, how much it leans there in degrees / 10 (+ the left side the higher), from the heights a few metres either side.
// From B, the ground before any wheel wore it, and a bridge's deck where the course goes over one (not under): the same
// for every try, on every core. Read once per course (a new one is a new botPath; the ground built again clears it)
function aiRoad() {
  const Pt = botPath();
  if (AI.roadFor === Pt) return AI.road;
  const P = Pt.P, n = Pt.n, y = new Float32Array(n), bank = new Float32Array(n), w = Math.max(1, Math.min(aiHalfW(), ROAD_HALF) - 2);
  const Bat = (x, z) => { const fx = clamp((x + HALF) / CELL, 0, N - 1e-4), fz = clamp((z + HALF) / CELL, 0, N - 1e-4), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * V + i;
    return (B[k] * (1 - tx) + B[k + 1] * tx) * (1 - tz) + (B[k + V] * (1 - tx) + B[k + V + 1] * tx) * tz; };
  const decks = (TRACK.bridges || []).map(b => ({ b, D: BRIDGES.find(D => Math.hypot(D.cx - b.x, D.cz - b.z) < 2) })).filter(q => q.D);
  const lap = u => Math.abs(u - Math.round(u));                       // how far apart along the course, as a share of the lap
  const at = (x, z, u) => {
    let h = Bat(x, z);
    for (const { b, D } of decks) {
      if (b.uUnder != null && lap(u - b.uOver) >= lap(u - b.uUnder)) continue;   // (the branch that goes under it: on the ground)
      const dx = x - D.cx, dz = z - D.cz;
      if (Math.abs(dx * D.tx + dz * D.tz) <= D.halfL && Math.abs(dz * D.tx - dx * D.tz) <= D.halfW) h = Math.max(h, D.top);
    }
    return h;
  };
  for (let i = 0; i < n; i++) {
    const p = P[i], u = i / n;
    y[i] = at(p.x, p.z, u);
    bank[i] = Math.atan((at(p.x + p.tz * w, p.z - p.tx * w, u) - at(p.x - p.tz * w, p.z + p.tx * w, u)) / (2 * w)) * 18 / Math.PI;
  }
  AI.roadFor = Pt;
  return AI.road = { y, bank };
}""")

# ---- what it is shown: each look keeps where it went; the three kinds of input
rep("""    const m = (bi + Math.round(ahead / Pt.ds)) % n, a = AI.look[k] = RL ? { x: RL.x[m], z: RL.z[m] } : P[m], dx = a.x - car.pos.x, dz = a.z - car.pos.z;
""", """    const m = (bi + Math.round(ahead / Pt.ds)) % n, a = AI.look[k] = RL ? { x: RL.x[m], z: RL.z[m] } : P[m], dx = a.x - car.pos.x, dz = a.z - car.pos.z;
    aiLk[k] = m; aiLd[k] = ahead;
""")
rep("""      aiX[j++] = r * 6 / Math.PI; aiX[j++] = pt * 6 / Math.PI; break;
    }
  }
}""", """      aiX[j++] = r * 6 / Math.PI; aiX[j++] = pt * 6 / Math.PI; break;
    }
    default: {                                                         // (#379) the road ahead: its sides, its tilt, the climb to it
      const r = AI_ROAD_IN[id]; if (!r) break;
      const k = r[1], m = aiLk[k];
      if (r[0] === 'sides') {                                          // the centre line's point there, the road's half width to either side
        const W = aiHalfW(), ox = P[m].tz * W, oz = -P[m].tx * W;
        let dx = P[m].x + ox - car.pos.x, dz = P[m].z + oz - car.pos.z;
        aiX[j++] = (cx * dz - cz * dx) / (Math.hypot(dx, dz) || 1) * AI_CFG.bearing;
        dx = P[m].x - ox - car.pos.x; dz = P[m].z - oz - car.pos.z;
        aiX[j++] = (cx * dz - cz * dx) / (Math.hypot(dx, dz) || 1) * AI_CFG.bearing;
      } else if (r[0] === 'bank') aiX[j++] = aiRoad().bank[m];
      else { const Rd = aiRoad(); aiX[j++] = Math.atan2(Rd.y[m] - Rd.y[bi], Math.max(1, aiLd[k])) * 18 / Math.PI; }
    }
  }
}""")

# ---- in the lab, on the track: a bar across the road at each distance it looks at for these (its lean the tilt), a post at each side
rep("""aiRayLines.renderOrder = 20; aiRayLines.visible = false; aiRayLines.frustumCulled = false; scene.add(aiRayLines);
""", """aiRayLines.renderOrder = 20; aiRayLines.visible = false; aiRayLines.frustumCulled = false; scene.add(aiRayLines);
const aiRoadBars = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(AI_LOOK.length * 18), 3)),
  new THREE.LineBasicMaterial({ color: 0x5fe0ff, transparent: true, opacity: 0.8, depthTest: false }));
aiRoadBars.renderOrder = 20; aiRoadBars.visible = false; aiRoadBars.frustumCulled = false; scene.add(aiRoadBars);
const aiLooksAtRoad = k => AI_ROAD.some(r => AI.inputs.includes(r + AI_LOOK[k]));
""")
rep("""  seeFrame();                                                          // (#360: watching a duel, what it sees on the track)
""", """  { const a = aiRoadBars.geometry.attributes.position; let nb = 0;
    if (live && AI.open && !rp.on && AI.look[0]) for (let k = 0; k < AI_LOOK.length; k++) {
      const pm = aiLooksAtRoad(k) ? botPath().P[aiLk[k]] : null; if (!pm) continue;
      const W = aiHalfW(), xl = pm.x + pm.tz * W, zl = pm.z - pm.tx * W, xr = pm.x - pm.tz * W, zr = pm.z + pm.tx * W;
      const yl = surfaceAt(xl, zl, car.pos.y + 5) + 0.4, yr = surfaceAt(xr, zr, car.pos.y + 5) + 0.4;
      a.setXYZ(nb++, xl, yl, zl); a.setXYZ(nb++, xr, yr, zr);          // across the road, as it leans; a post at each side
      a.setXYZ(nb++, xl, yl, zl); a.setXYZ(nb++, xl, yl + 1.2, zl); a.setXYZ(nb++, xr, yr, zr); a.setXYZ(nb++, xr, yr + 1.2, zr);
    }
    aiRoadBars.visible = nb > 0;
    if (nb) { aiRoadBars.geometry.setDrawRange(0, nb); a.needsUpdate = true; } }
  seeFrame();                                                          // (#360: watching a duel, what it sees on the track)
""")

# ---- watching a duel: the sides a line to each with its bearing, the tilt a bar across the road as it leans, the climb over its middle
rep("SEE_RIB = 160, SEE_SEG = 96;", "SEE_RIB = 160, SEE_SEG = 160;")
rep("for (let k = 0; k < AI_LOOK.length; k++) if (has(AI_LOOK_IDS[k])) far = Math.max(far,", "for (let k = 0; k < AI_LOOK.length; k++) if (has(AI_LOOK_IDS[k]) || aiLooksAtRoad(k)) far = Math.max(far,")
rep("""  // its offset: across to the line
  if (has('offset')) {""", """  // (#379) the road ahead: a line to each of its sides, a bar across it (as it leans), its tilt and the climb to it over its middle
  for (let k = 0; k < AI_LOOK.length; k++) {
    if (!aiLooksAtRoad(k)) continue;
    const m = AI_LOOK[k], pm = P[aiLk[k]], W = aiHalfW(), ids = AI_ROAD.map(r => r + m);
    const xl = pm.x + pm.tz * W, zl = pm.z - pm.tx * W, xr = pm.x - pm.tz * W, zr = pm.z + pm.tx * W, yl = gy(xl, zl) + 0.3, yr = gy(xr, zr) + 0.3;
    if (has(ids[0])) {
      const cl = sgn(val(ids[0], 0)), cr = sgn(val(ids[0], 1));
      seg(X, cy, Z, xl, yl, zl, cl); seeLab('sideL' + k, xl, yl + 0.3, zl, txt(ids[0], 0), cl);
      seg(X, cy, Z, xr, yr, zr, cr); seeLab('sideR' + k, xr, yr + 0.3, zr, txt(ids[0], 1), cr);
    }
    if (has(ids[1]) || has(ids[2])) {
      seg(xl, yl, zl, xr, yr, zr, SEE_LINE);
      seeLab('road' + k, pm.x, gy(pm.x, pm.z) + 1.4, pm.z, [ids[1], ids[2]].filter(has).map(id => txt(id)).join('<br>'), SEE_LINE);
    }
  }
  // its offset: across to the line
  if (has('offset')) {""")
rep("""  aiRayLines.visible = false;
  seeSegs.geometry.setDrawRange(0, 2 * ns);""", """  aiRayLines.visible = false; aiRoadBars.visible = false;
  seeSegs.geometry.setDrawRange(0, 2 * ns);""")

# ---- the lab's list: a row for each kind, a box for each distance (its value under it in the full-screen view)
rep("""  tilt: 'How far it leans and pitches: about to roll over?',
};""", """  tilt: 'How far it leans and pitches: about to roll over?',
  sides: 'Where the road’s two sides are at each distance: the room it has and the shape of the bend, whatever line it follows.',
  bank: 'How much the road leans to the side there: a banked bend holds more speed, one that leans the wrong way less.',
  climb: 'The slope from here to there: up a hill it stops sooner, down one it runs on, and over a crest the car goes light.',
};
const AI_ROW = { sides: 'road’s sides', bank: 'road’s tilt', climb: 'climb' };""")
rep("""AI.el.querySelector('#aiIns').innerHTML = AI_INPUTS.map(d => `<label class="io" title="${d.tip}">""",
    """AI.el.querySelector('#aiIns').innerHTML = AI_INPUTS.map(d => d.row ? (d.id !== d.row + AI_LOOK[0] ? '' : `<div class="io iog"><span class="nm">${AI_ROW[d.row]} <i>at</i></span><span class="chips">${AI_LOOK.map(m => `<label><input type="checkbox" data-in="${d.row + m}" title="${AI_INPUTS.find(q => q.id === d.row + m).tip}"><b title="${AI_INPUTS.find(q => q.id === d.row + m).tip}">${m}</b><span class="v" data-v="${d.row + m}"></span></label>`).join('')}<i>m ahead</i></span><span class="hint">${AI_ABOUT[d.row]}</span></div>`) : `<label class="io" title="${d.tip}">""")
rep("s.textContent = v && x ? v.join(' · ') : v ? 'on' : ''; });", "s.textContent = v && x ? v.join(' · ') : v && !s.closest('.chips') ? 'on' : ''; });")
rep("""  #aiPanel.big .io .nm{font-weight:600}""", """  #aiPanel .iog{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:12px;margin:3px 0}
  #aiPanel .iog i{font-style:normal;font-weight:400;opacity:.6} #aiPanel .iog .chips{display:flex;flex-wrap:wrap;align-items:center;gap:2px 7px}
  #aiPanel .iog .chips label{margin:0;gap:3px} #aiPanel .iog .chips b{font-weight:400}
  #aiPanel.big .iog{font-size:13px;margin:6px 0} #aiPanel.big .iog .nm{flex-basis:100%} #aiPanel.big .iog .chips>i{display:none}
  #aiPanel.big .iog .nm i::after{content:' 6, 15, 30, 50 and 100 m ahead'}
  #aiPanel.big .iog .chips{flex-basis:100%;display:grid;grid-template-columns:repeat(5,1fr);align-items:start}
  #aiPanel.big .iog .chips label{flex-wrap:wrap;margin:0;font-size:13px}
  #aiPanel.big .iog .chips .v{flex-basis:100%;margin:0;max-width:none;text-align:left;font-size:11px;min-height:14px;overflow:visible}
  #aiPanel.big .iog .hint{padding-left:0}
  #aiPanel.big .io .nm{font-weight:600}""")
open(ep, 'w', encoding='utf-8').write(s)
