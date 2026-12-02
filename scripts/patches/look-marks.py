# The look-ahead marks drawn smoothly (#382). What a network reads at each distance it looks (AI.look, aiLk) is a point of
# the course, and those are 1 m apart: the blue spheres drawn there (the lab's, watching a duel's) and the road's bars (#379)
# stood still for a few frames and then hopped a metre, several times a second at speed: they flickered. Now they are drawn
# exactly as far ahead of the car as it looks (aiLd), between two course points (aiLookPt). What the network reads is
# unchanged (a drive, an exam, a training: the same), only the picture moves.
# Also: the rival's decision in a race (aiRvAct) put its own look points (aiLk, aiLd) in place of ours; they are kept now.
# Applies to public/sim/engine.js after the other patches (after road-ahead.py):
#   python3 scripts/patches/look-marks.py <dir with engine.js>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, n, a[:140])
    s = s.replace(a, b)

rep("""let aiVizT = 0;
""", """let aiVizT = 0;
// (#382) where look point k is drawn: as far ahead of the car as it looks (aiLd), between the two course points there, from
// where the car is past the one it was nearest (what the network reads is that course point: AI.look, aiLk). line: on the
// line it follows (the marks), else on the course's centre (the road's bars). With the direction of the course there
function aiLookPt(k, line = true) {
  const Pt = botPath(), P = Pt.P, n = Pt.n, ds = Pt.ds, RL = line ? aiLine() : null, s = Math.round(aiLd[k] / ds), i = ((aiLk[k] - s) % n + n) % n;
  // how far past its nearest point the car is, in points: t along a → b where the car is square to the course, its direction
  // taken between theirs (the same at a point from either side: nothing jumps there; along one tangent or one chord, off the
  // centre of a bend, it did at every point): (car − a − t·d) · (ta + t·(tb − ta)) = 0, the root near 0
  const along = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, ex = b.tx - a.tx, ez = b.tz - a.tz, rx = car.pos.x - a.x, rz = car.pos.z - a.z;
    const A = -(dx * ex + dz * ez), Bq = rx * ex + rz * ez - (dx * a.tx + dz * a.tz), C = rx * a.tx + rz * a.tz;
    const h = -0.5 * (Bq + Math.sign(Bq) * Math.sqrt(Math.max(0, Bq * Bq - 4 * A * C))); return h ? C / h : 0;
  };
  let f = along(P[i], P[(i + 1) % n]); if (f < 0) f = along(P[(i - 1 + n) % n], P[i]) - 1;
  const e = f + aiLd[k] / ds - s, j = Math.floor(e), t = e - j;
  const a = ((aiLk[k] + j) % n + n) % n, b = (a + 1) % n, tx = lerp(P[a].tx, P[b].tx, t), tz = lerp(P[a].tz, P[b].tz, t), tl = Math.hypot(tx, tz) || 1;
  return RL ? { x: lerp(RL.x[a], RL.x[b], t), z: lerp(RL.z[a], RL.z[b], t), tx: tx / tl, tz: tz / tl }
    : { x: lerp(P[a].x, P[b].x, t), z: lerp(P[a].z, P[b].z, t), tx: tx / tl, tz: tz / tl };
}
""")

# the lab's marks and the road's bars
rep("""    if (m.visible) m.position.set(q.x, surfaceAt(q.x, q.z, car.pos.y + 5) + 0.6, q.z);""",
    """    if (m.visible) { const L = aiLookPt(k); m.position.set(L.x, surfaceAt(L.x, L.z, car.pos.y + 5) + 0.6, L.z); }""")
rep("""      const pm = aiLooksAtRoad(k) ? botPath().P[aiLk[k]] : null; if (!pm) continue;""",
    """      const pm = aiLooksAtRoad(k) ? aiLookPt(k, false) : null; if (!pm) continue;""")
# watching a duel (seeFrame): the same
rep("""    const m = aiMarks[k], p = AI.look[k], use = has(AI_LOOK_IDS[k]) && !!p; m.visible = use; if (!use) continue;""",
    """    const m = aiMarks[k], use = has(AI_LOOK_IDS[k]) && !!AI.look[k], p = use && aiLookPt(k); m.visible = use; if (!use) continue;""")
rep("""    const m = AI_LOOK[k], pm = P[aiLk[k]], W = aiHalfW()""", """    const m = AI_LOOK[k], pm = aiLookPt(k, false), W = aiHalfW()""")

# the rival's decision leaves our look points as they were
rep("""kk = AI.look.slice(), kr = AI.rayEnds.slice();""", """kk = AI.look.slice(), kr = AI.rayEnds.slice(), kL = aiLk.slice(), kD = aiLd.slice();""")
rep("""AI.look = kk; AI.rayEnds = kr;""", """AI.look = kk; AI.rayEnds = kr; aiLk.set(kL); aiLd.set(kD);""")

open(ep, 'w', encoding='utf-8').write(s)
