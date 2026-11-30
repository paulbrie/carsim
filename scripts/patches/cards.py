# The cards over the drive, small (#369): they covered the track, most of all in a small frame (a duel's).
#   - the lap timer shows the time, the last lap and the best one, and no more. The rest (the lap's number, whose best lap
#     it is, a room's best laps with each car, the lap details) opens with a click on the time and closes with another
#     (MP_FOLD.more, kept in this browser with the other folds). A race keeps its count of laps (LAP 2 / 5) and ON THE GRID,
#     which nothing else on the screen says; a best lap that is a network's is cyan, its name in the tooltip;
#   - the rev counter at half its size (110 px), drawn for that size: the figures on the rim, the speed and the gear larger
#     for the dial than they were, thicker strokes, no "rpm × 1000";
#   - the minimap at half its size (95 px: public/sim/ui.css), its marks (gates, cars, bridges) larger for the map than
#     they were, so they still show.
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/cards.py <dir with engine.js>
import sys, os
ep = os.path.join(sys.argv[1], 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:140])
    s = s.replace(a, b)

# ---- the timer
rep("""  timerEl.innerHTML = `<div class="lt">${lap.started ? `LAP ${lap.lapNo}${MP.phase === 'racing' && !MP.finished ? ' / ' + MP.laps : ''}` : MP.hold ? 'ON THE GRID' : 'CROSS START'}${lap.invalid ? ' <span style="color:#ff6a5a">· INVALID</span>' : ''}</div><div class="cur" style="${lap.invalid ? 'color:#ffb0a6' : ''}">${fmt(lap.started ? lap.time : 0)}</div>
    <div class="row"><span style="${lap.lastValid ? '' : 'color:#ff8a7a;text-decoration:line-through'}">LAST ${fmt(lap.last)}</span><span>BEST ${fmt(lap.best)}</span></div>${lap.bestNet ? `<div style=""",
    """  // (#369) the time, the last lap and the best one, and no more: the rest opens with a click on the time (MP_FOLD.more,
  // kept with the other folds). A race keeps its count of laps and the grid's line: nothing else on the screen says them.
  const more = !!MP_FOLD.more, netBest = lap.bestNet ? ` style="color:#58d6e6" title="Set by the network ${mpEsc(lap.bestNet.name)}, made by ${mpEsc(lap.bestNet.creator)}"` : '';
  timerEl.innerHTML = `${more || MP.hold || (MP.phase === 'racing' && !MP.finished) ? `<div class="lt">${lap.started ? `LAP ${lap.lapNo}${MP.phase === 'racing' && !MP.finished ? ' / ' + MP.laps : ''}` : MP.hold ? 'ON THE GRID' : 'CROSS START'}${lap.invalid ? ' <span style="color:#ff6a5a">· INVALID</span>' : ''}</div>` : ''}<div class="cur fold" data-fold="more" title="${more ? 'Hide' : 'Show'} the lap details" style="${lap.invalid ? 'color:#ffb0a6' : ''}">${fmt(lap.started ? lap.time : 0)}</div>
    <div class="row"><span style="${lap.lastValid ? '' : 'color:#ff8a7a;text-decoration:line-through'}">LAST ${fmt(lap.last)}</span><span${netBest}>BEST ${fmt(lap.best)}</span></div>${!more ? '' : `${lap.bestNet ? `<div style=""")
rep("""by the network ${mpEsc(lap.bestNet.name)} (${mpEsc(lap.bestNet.creator)})</div>` : ''}${mpRecRow()}${segTable()}`;""",
    """by the network ${mpEsc(lap.bestNet.name)} (${mpEsc(lap.bestNet.creator)})</div>` : ''}${mpRecRow()}${segTable()}`}`;""")

# ---- the rev counter: half the size, drawn for it
rep("""const gaugeEl = document.getElementById('gauge'), gctx = gaugeEl.getContext('2d'); let gaugeRpm = 0;
""", """// (#369) at half the size it had (110 px; the canvas keeps its 440: what follows is drawn for a quarter of a pixel each)
const gaugeEl = document.getElementById('gauge'), gctx = gaugeEl.getContext('2d'); let gaugeRpm = 0;
gaugeEl.style.width = gaugeEl.style.height = '110px'; gaugeEl.style.right = '154px';
""")
rep("""  g.lineCap = 'butt'; g.lineWidth = 12;
  g.beginPath(); g.arc(0, 0, 186, A0, A1); g.strokeStyle = 'rgba(255,255,255,.13)'; g.stroke();
  g.beginPath(); g.arc(0, 0, 186, ang(lim - 300), A1); g.strokeStyle = '#e0352b'; g.stroke();""",
    """  g.lineCap = 'butt'; g.lineWidth = 22;
  g.beginPath(); g.arc(0, 0, 190, A0, A1); g.strokeStyle = 'rgba(255,255,255,.13)'; g.stroke();
  g.beginPath(); g.arc(0, 0, 190, ang(lim - 300), A1); g.strokeStyle = '#e0352b'; g.stroke();""")
rep("""  g.beginPath(); g.arc(0, 0, 186, A0, ang(gaugeRpm)); g.strokeStyle = hot ? '#ff5a3c' : '#ffcf6b'; g.stroke();""",
    """  g.beginPath(); g.arc(0, 0, 190, A0, ang(gaugeRpm)); g.strokeStyle = hot ? '#ff5a3c' : '#ffcf6b'; g.stroke();""")
rep("""  for (let r = 0; r <= top; r += 500) {
    const a = ang(r), major = r % 1000 === 0, c = Math.cos(a), sn = Math.sin(a);
    g.beginPath(); g.moveTo(c * 178, sn * 178); g.lineTo(c * (major ? 156 : 167), sn * (major ? 156 : 167)); g.lineWidth = major ? 4 : 2; g.strokeStyle = r >= lim - 300 ? '#ff7a6a' : '#e8eaee'; g.stroke();
    if (major) { g.font = '600 24px system-ui, sans-serif'; g.fillStyle = r >= lim - 300 ? '#ff7a6a' : '#e8eaee'; g.fillText(r / 1000, c * 134, sn * 134); }
  }""", """  for (let r = 0; r <= top; r += 1000) {                               // (a figure at every thousand, no ticks between: the dial is small)
    const a = ang(r), c = Math.cos(a), sn = Math.sin(a);
    g.font = '700 42px system-ui, sans-serif'; g.fillStyle = r >= lim - 300 ? '#ff7a6a' : '#e8eaee'; g.fillText(r / 1000, c * 150, sn * 150);
  }""")
rep("""  g.beginPath(); g.moveTo(-26, -5); g.lineTo(172, -1.5); g.lineTo(172, 1.5); g.lineTo(-26, 5); g.closePath(); g.fillStyle = '#ff4a30'; g.fill(); g.restore();
  g.beginPath(); g.arc(0, 0, 96, 0, 7); g.fillStyle = 'rgba(10,11,14,.96)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.18)'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 76px system-ui, sans-serif'; g.fillText(kmh.toFixed(0), 0, -14);
  g.fillStyle = '#aab0ba'; g.font = '600 20px system-ui, sans-serif'; g.fillText('km/h', 0, 36);
  g.fillStyle = '#8f96a0'; g.font = '600 17px system-ui, sans-serif'; g.fillText('rpm × 1000', 0, 66);""",
    """  g.beginPath(); g.moveTo(-30, -9); g.lineTo(200, -3); g.lineTo(200, 3); g.lineTo(-30, 9); g.closePath(); g.fillStyle = '#ff4a30'; g.fill(); g.restore();
  g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fillStyle = 'rgba(10,11,14,.96)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.18)'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 104px system-ui, sans-serif'; g.fillText(kmh.toFixed(0), 0, -22);
  g.fillStyle = '#aab0ba'; g.font = '600 34px system-ui, sans-serif'; g.fillText('km/h', 0, 46);""")
rep("""  g.beginPath(); g.roundRect(-36, 112, 72, 72, 12); g.fillStyle = hot ? '#e0352b' : 'rgba(255,255,255,.1)'; g.fill(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.3)'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 52px system-ui, sans-serif'; g.fillText(gear, 0, 151);""",
    """  g.beginPath(); g.roundRect(-44, 120, 88, 84, 14); g.fillStyle = hot ? '#e0352b' : 'rgba(30,32,38,.96)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.3)'; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 68px system-ui, sans-serif'; g.fillText(gear, 0, 165);""")

# ---- the minimap: half the size (ui.css), its marks larger for it
rep("""  const s = (mapCv.width - 24) / Math.max(x1 - x0, z1 - z0, 1);
  mapB = { x0, z0, s, ox: 12 + (mapCv.width - 24 - (x1 - x0) * s) / 2, oz: 12 + (mapCv.height - 24 - (z1 - z0) * s) / 2 };""",
    """  const s = (mapCv.width - 32) / Math.max(x1 - x0, z1 - z0, 1);     // (#369: 16 px around, for the larger marks)
  mapB = { x0, z0, s, ox: 16 + (mapCv.width - 32 - (x1 - x0) * s) / 2, oz: 16 + (mapCv.height - 32 - (z1 - z0) * s) / 2 };""")
rep("""  c.lineWidth = 6; c.strokeStyle = 'rgba(255,230,190,.55)'; c.lineJoin = 'round'; c.beginPath();""",
    """  // (#369) shown at half the canvas's size: the marks twice as large as they will look
  c.lineWidth = 8; c.strokeStyle = 'rgba(255,230,190,.55)'; c.lineJoin = 'round'; c.beginPath();""")
rep("""c.fillRect(x - 4, y - 4, 8, 8); }""", """c.fillRect(x - 6, y - 6, 12, 12); }""")
rep("""c.arc(x, y, i === lap.next ? 5 : 3.5, 0, TAU); c.fill(); });""", """c.arc(x, y, i === lap.next ? 8 : 5, 0, TAU); c.fill(); });""")
rep("""c.fillStyle = pe.col; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 4.5, 0, TAU); c.fill(); c.stroke(); }""",
    """c.fillStyle = pe.col; c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 7.5, 0, TAU); c.fill(); c.stroke(); }""")
rep("""c.fillStyle = b.col; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill(); c.stroke(); }""",
    """c.fillStyle = b.col; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); c.stroke(); }""")
rep("""c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 5); c.lineTo(-5, 5); c.closePath(); c.fill(); c.restore();""",
    """c.fillStyle = '#ff3b30'; c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.fill(); c.restore();""")
open(ep, 'w', encoding='utf-8').write(s)
print('cards: ok')
