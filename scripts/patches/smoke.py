# Tire smoke, dust and thrown ground (ticket #367). The sim's dust and roost were round dots of one colour, from our car
# alone, on loose ground alone and not in replays. Now (scripts/patches/smoke-block.js has the code):
#   - four kinds of particle (dust, thrown grains or clods, tire smoke, the spray of a thrown sheet), drawn as quads
#     that face the camera, sorted back to front: puffs of noise that break up as they age, lit by the weather's sun
#     and sky, fading into the ground under them, each with its own colour
#   - smoke off a tire that slides on asphalt or a bridge's deck (W.slide, the skid marks' measure), as its tread heats
#   - the ground thrown the way the tread moves over it: back and up off a spinning wheel, ahead of a locked one,
#     sideways from a slide; sand in grains, earth in clods
#   - every car raises them: ours, the autopilot's rival, the bots, the other players' (mpPeerFx in mp-block.js, from
#     their speed, their driven wheels' turning and their skid marks), and ours again in a replay (the tape has each
#     wheel's load and the ground's packing for it)
# Applies to public/sim after the other patches (last in the chain, after sees.py):
#   python3 scripts/patches/smoke.py <dir with engine.js>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()
block = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'smoke-block.js'), encoding='utf-8').read()
_, particles, wheels = block.split('//@@ ')
particles = particles[len('particles\n'):]
wheels = wheels[len('wheels\n'):]

def rep(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:140])
    s = s.replace(a, b)

def span(a, b, new):
    """replace from a up to (not including) b"""
    global s
    assert s.count(a) == 1 and s.count(b) == 1, (s.count(a), s.count(b), a[:80], b[:80])
    i, j = s.index(a), s.index(b)
    assert i < j
    s = s[:i] + new + s[j:]

span("""/* =====================================================================
   DUST & ROOST PARTICLES
""", """// skid marks (#306): rubber left on asphalt""", particles)
span("""function emitFromWheels(dt) {
""", """
/* =====================================================================
   INPUT, AUDIO, CAMERA, HUD
""", wheels)

# each particle has its colour now, and nothing is sized by the window's height
rep("""  pMat.uniforms.dustCol.value.setRGB(...SURF.dust);
""", "")
rep("""  renderer.setSize(innerWidth, innerHeight); pMat.uniforms.scale.value = innerHeight / 2;""",
    """  renderer.setSize(innerWidth, innerHeight);""")

# the other cars' too
rep("""  emitFromWheels(dt);
  updateSkids();""", """  emitFromWheels(dt); emitOthers(dt);
  updateSkids();""")

# the frame's picture of them, once the camera is where it looks from
rep("""  updateCamera(dt);
  updateWeather(dt);""", """  updateCamera(dt);
  drawParticles();
  updateWeather(dt);""")

# replays: the tape keeps each wheel's load and the ground's packing under it; played, the wheels raise what they did,
# at the replay's own speed (nothing moves while it is paused)
rep("""W.surf, W.deck, W.toe, W.camber]) });
  if (rp.buf.length > RP_MAX)""", """W.surf, W.deck, W.toe, W.camber, W.load || 0, W.cUnder || 0]) });
  if (rp.buf.length > RP_MAX)""")
rep("""  up.set(0, 1, 0).applyQuaternion(car.q); fwd.set(0, 0, 1).applyQuaternion(car.q); down.copy(up).negate();
  if ((rp.hudT = (rp.hudT || 0) + dt) > 0.1) {""", """  up.set(0, 1, 0).applyQuaternion(car.q); fwd.set(0, 0, 1).applyQuaternion(car.q); down.copy(up).negate();
  replayFx(rp.paused ? 0 : dt * rp.speed, A, C);
  if ((rp.hudT = (rp.hudT || 0) + dt) > 0.1) {""")
rep("""  } else if (rp.on) { playReplay(dt); updateParticles(dt);""", """  } else if (rp.on) { playReplay(dt); updateParticles(rp.paused ? 0 : dt * rp.speed);""")

# for tests: how many of each kind are in the air, a wheel's heat
rep("""  Object.assign(window.__sim, { skidMarks: () => ({ count: skidCount, strips: [...skidLast.keys()] }), clearSkids });""",
    """  Object.assign(window.__sim, { skidMarks: () => ({ count: skidCount, strips: [...skidLast.keys()] }), clearSkids });
  Object.assign(window.__sim, { fx: { count() { const n = [0, 0, 0, 0]; for (let i = 0; i < MAXP; i++) if (pLife[i] > 0) n[pKind[i]]++; return { dust: n[P_DUST], clod: n[P_CLOD], smoke: n[P_SMOKE], spray: n[P_SPRAY], live: pLive, drawn: pGeo.instanceCount }; },
    heat: () => car.wheels.map(W => +fxSt(W).heat.toFixed(3)), clear: clearParticles, mesh: points, emit, update: updateParticles, draw: drawParticles,
    list(kind) { const L = []; for (let i = 0; i < MAXP; i++) if (pLife[i] > 0 && pKind[i] === kind) L.push([pPos[i * 3], pPos[i * 3 + 1], pPos[i * 3 + 2], pVel[i * 3], pVel[i * 3 + 1], pVel[i * 3 + 2], pSize[i], pAlpha[i], pAge[i]]); return L; } } });""")

open(ep, 'w', encoding='utf-8').write(s)
