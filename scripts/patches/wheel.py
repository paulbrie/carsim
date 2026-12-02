# The steering wheel's graph (#381): where the wheel has been, live, over the last 30 s, 60 s, 2 min, or since the start.
#   - The sim keeps the wheel's angle 20 times a second of its own time (a pause stops it; up to three hours): as the
#     cockpit's wheel turns (car.steer over the car's lock, the same 3.2 and the same ±2.5 rad stop as the model's wheel),
#     + to the left, and who had the wheel: the driver (orange) or a network driving (cyan, the lab's Drive it, a preview).
#   - The panel sits under the car's read-out (beside a drawer when one is open), its span chosen there (30 s, 60 s,
#     2 min, All: since the sim started), with each lap's start marked; J or the rail's Steering graph shows or hides it,
#     and both are kept in this browser (carsim.wheelGraph). Not in the course editor, nor in a duel watched.
# Applies to public/sim/engine.js and index.html after scenery.py (last in the chain):
#   python3 scripts/patches/wheel.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep, hp = os.path.join(d, 'engine.js'), os.path.join(d, 'index.html')
s = open(ep, encoding='utf-8').read()
h = open(hp, encoding='utf-8').read()

def rep(a, b, which='s'):
    global s, h
    t = s if which == 's' else h
    n = t.count(a)
    assert n == 1, (which, n, a[:140])
    t = t.replace(a, b)
    if which == 's': s = t
    else: h = t

rep("""  recordFrame();
}
// ---------- pausing the drive (P, the Pause button) ----------""", r"""  recordFrame();
  wgRecord();
}
// ---------- the steering wheel's graph (#381): the last 30 s, 60 s, 2 min, or since the start ----------
// WG.t, .a, .n: the samples, 20 a second of the sim's time: when, the wheel's angle in degrees (+ left, as the cockpit's
// wheel turns), 1 while a network drove; .laps: [when, lap] each lap's start. The panel (wgFrame) draws them.
const WG = { t: [], a: [], n: [], laps: [], last: -1, lapAt: -1, on: true, span: 60, el: null, cv: null, now: null, btn: null, vis: null, drawT: 0, sig: '' };
const WG_MAX = 20 * 3600 * 3, WG_DEG = 180 / Math.PI, WG_SPANS = [[30, '30 s'], [60, '60 s'], [120, '2 min'], [0, 'All']];
try { const k = JSON.parse(localStorage.getItem('carsim.wheelGraph') || 'null'); if (k) { WG.on = k.on !== false; if (WG_SPANS.some(([v]) => v === k.span)) WG.span = k.span; } } catch (e) { }
const wgKeep = () => { try { localStorage.setItem('carsim.wheelGraph', JSON.stringify({ on: WG.on, span: WG.span })); } catch (e) { } };
const wgAngle = () => clamp(car.steer / (VEH.steerLock || 0.6) * 3.2, -2.5, 2.5) * WG_DEG;   // (the cockpit's wheel: updateRig's)
function wgRecord() {
  if (simTime - WG.last < 0.045) return;                            // (20 a second: 3 steps of 1/60 s)
  WG.last = simTime; WG.t.push(simTime); WG.a.push(wgAngle()); WG.n.push(AI.drive ? 1 : 0);
  if (lap.started && lap.lapStart !== WG.lapAt) { WG.lapAt = lap.lapStart; WG.laps.push([lap.lapStart, lap.lapNo]); }
  if (WG.t.length > WG_MAX) { const k = WG_MAX >> 2; WG.t.splice(0, k); WG.a.splice(0, k); WG.n.splice(0, k); WG.laps = WG.laps.filter(l => l[0] >= WG.t[0]); }
}
const wgTime = t => t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${Math.round(t)} s`;
const wgDeg = a => Math.abs(a) < 0.5 ? '0°' : `${Math.round(Math.abs(a))}° ${a > 0 ? 'left' : 'right'}`;
if (!AI_WK) {
  document.head.insertAdjacentHTML('beforeend', `<style>
  #wgPanel{position:fixed;top:72px;left:12px;width:304px;box-sizing:border-box;padding:8px 10px 6px;pointer-events:auto;z-index:4}
  #wgPanel .wgHd{display:flex;align-items:center;gap:8px;margin-bottom:4px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;opacity:.85}
  #wgPanel .wgNow{margin-left:auto;letter-spacing:0;text-transform:none;font-variant-numeric:tabular-nums;min-width:8ch;text-align:right}
  #wgPanel .wgX{font:inherit;border:0;background:none;color:inherit;cursor:pointer;padding:0 2px;opacity:.7;letter-spacing:0}
  #wgPanel .wgSeg{display:flex;gap:2px;margin:2px 0 4px}
  #wgPanel .wgSeg button{flex:1;font:inherit;font-size:11px;border:0;border-radius:6px;padding:3px 0;cursor:pointer;color:inherit;background:rgba(255,255,255,.07)}
  #wgPanel .wgSeg button[aria-pressed=true]{background:rgba(255,255,255,.88);color:#111}
  #wgPanel canvas{display:block;width:100%;height:78px}
  #wgPanel .wgFt{display:flex;justify-content:space-between;font-size:10px;opacity:.65;font-variant-numeric:tabular-nums;margin-top:2px}
  #wgPanel .wgFt i{font-style:normal} #wgPanel .wgFt b{font-weight:400;display:inline-block;width:8px;height:3px;border-radius:2px;vertical-align:middle;margin:0 3px 0 8px}
  #wgBtn{position:fixed;left:12px;bottom:12px;font:inherit;font-size:13px;font-weight:700;border:0;border-radius:8px;padding:8px 12px;cursor:pointer;color:#fff;background:rgba(20,14,6,.65)}
  #wgBtn.on{background:rgba(255,210,125,.9);color:#1a1208}
</style>`);
  WG.el = document.createElement('div'); WG.el.id = 'wgPanel'; WG.el.className = 'panel'; WG.el.style.display = 'none';
  WG.el.innerHTML = `<div class="wgHd"><span>Steering wheel</span><span class="wgNow"></span><button class="wgX" type="button" title="Hide the graph (J)" aria-label="Hide the steering graph">✕</button></div>
    <div class="wgSeg" role="group" aria-label="How far back">${WG_SPANS.map(([v, l]) => `<button type="button" data-span="${v}">${l}</button>`).join('')}</div>
    <canvas role="img" aria-label="The steering wheel's angle over time"></canvas><div class="wgFt"><i class="wgFrom"></i><span class="wgKey"></span><i>now</i></div>`;
  WG.cv = WG.el.querySelector('canvas'); WG.now = WG.el.querySelector('.wgNow');
  WG.el.querySelector('.wgX').addEventListener('click', e => { e.currentTarget.blur(); wgShow(false); });
  WG.el.querySelectorAll('[data-span]').forEach(b => b.addEventListener('click', () => { b.blur(); WG.span = +b.dataset.span; wgKeep(); WG.sig = ''; wgFrame(true); }));
  WG.btn = document.createElement('button'); WG.btn.id = 'wgBtn'; WG.btn.type = 'button'; WG.btn.textContent = 'Steering graph'; WG.btn.title = 'The steering wheel over the last seconds (J)';
  WG.btn.addEventListener('click', e => { e.currentTarget.blur(); wgShow(); });
  document.body.append(WG.el, WG.btn);
}
function wgShow(on = !WG.on) { WG.on = on; wgKeep(); WG.sig = ''; wgFrame(true); }
// (from updateLapHud, 20 times a second) shown or not; drawn again when there is something new
function wgFrame(force) {
  if (!WG.el) return;
  const vis = WG.on && !ed.on && !MP.watch;
  if (vis !== WG.vis) { WG.vis = vis; WG.el.style.display = vis ? '' : 'none'; }
  WG.btn.classList.toggle('on', WG.on);
  if (!vis) return;
  const now = performance.now(); if (!force && now - WG.drawT < 90) return;
  const sig = `${WG.t.length}|${WG.span}|${WG.cv.clientWidth}`; if (sig === WG.sig) return;
  WG.sig = sig; WG.drawT = now; wgDraw();
}
function wgDraw() {
  const cv = WG.cv, W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  WG.el.querySelectorAll('[data-span]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.span === WG.span)));
  const T = WG.t, A = WG.a, Nn = WG.n, n = T.length, tEnd = n ? T[n - 1] : simTime;
  const t0 = WG.span ? tEnd - WG.span : n ? T[0] : tEnd, span = Math.max(1, tEnd - t0);
  const MAXA = 150, y = a => H / 2 - clamp(a / MAXA, -1, 1) * (H / 2 - 4), x = t => (t - t0) / span * (W - 1);
  // the middle, the quarter turns each way (90°), their names
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, Math.round(H / 2) + 0.5); g.lineTo(W, Math.round(H / 2) + 0.5); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.setLineDash([3, 4]); g.beginPath();
  for (const a of [90, -90]) { const yy = Math.round(y(a)) + 0.5; g.moveTo(0, yy); g.lineTo(W, yy); }
  g.stroke();
  // each lap's start
  g.strokeStyle = 'rgba(255,255,255,.22)'; g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '9px system-ui, sans-serif';
  for (const [t, k] of WG.laps) { if (t < t0 || t > tEnd) continue; const xx = Math.round(x(t)) + 0.5; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, H); g.stroke(); g.fillText(`lap ${k}`, xx + 3, H - 3); }
  g.setLineDash([]);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillText('90° L', 3, y(90) - 2); g.fillText('90° R', 3, y(-90) + 10);
  // the wheel: a line through the samples, or each pixel's lowest and highest when they are more than the pixels;
  // orange while the driver had it, cyan while a network did
  let i0 = 0, lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (T[m] < t0) lo = m + 1; else hi = m; } i0 = Math.max(0, lo - 1);
  const COL = ['#ff7a33', '#58d6e6'];
  g.lineWidth = 1.6; g.lineJoin = 'round';
  let who = -1, open = false, nets = false, col = -1, cMin = 0, cMax = 0, cLast = 0;
  const flush = () => { if (col < 0) return; const xx = col + 0.5; g.lineTo(xx, y(cMax)); g.lineTo(xx, y(cMin)); g.lineTo(xx, y(cLast)); };
  for (let i = i0; i < n; i++) {
    const w = Nn[i], a = A[i], c = Math.floor(x(T[i]));
    if (w) nets = true;
    if (w !== who) {                                                  // whoever had it changes: a path of its own colour
      if (open) { flush(); g.stroke(); }
      who = w; g.strokeStyle = COL[w]; g.beginPath(); g.moveTo(Math.max(0, x(T[i])), y(a)); open = true; col = -1;
    }
    if (c !== col) { flush(); col = c; cMin = cMax = cLast = a; g.lineTo(Math.max(0, x(T[i])), y(a)); }
    else { cMin = Math.min(cMin, a); cMax = Math.max(cMax, a); cLast = a; }
  }
  if (open) { flush(); g.stroke(); }
  // the figures
  WG.now.textContent = n ? wgDeg(A[n - 1]) : '';
  WG.now.style.color = n && Nn[n - 1] ? COL[1] : '';
  WG.el.querySelector('.wgFrom').textContent = WG.span ? `−${wgTime(WG.span)}` : `since ${wgTime(Math.max(0, tEnd - (n ? T[0] : tEnd)))} ago`;
  WG.el.querySelector('.wgKey').innerHTML = nets ? `<b style="background:${COL[0]}"></b>you<b style="background:${COL[1]}"></b>network` : '';
}
// ---------- pausing the drive (P, the Pause button) ----------""")

# J: shown or hidden (everywhere, as M)
rep("""  if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) { setMuted(); startAudio(); return; }   // (everywhere: the editor and a replay too)
""", """  if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) { setMuted(); startAudio(); return; }   // (everywhere: the editor and a replay too)
  if (e.code === 'KeyJ' && !e.ctrlKey && !e.metaKey && !e.altKey) { wgShow(); return; }   // (#381: the steering wheel's graph)
""")
rep("""  if ((lapHudT += dt) < 0.05) return; lapHudT = 0;
""", """  if ((lapHudT += dt) < 0.05) return; lapHudT = 0;
  wgFrame();                                                          // (#381)
""")
rep("""  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)
""", """  Object.assign(window.__sim, { scenery: SCN, buildScenery, GRASS });   // (#376)
  Object.assign(window.__sim, { wheelGraph: WG, wgShow, wgDraw });   // (#381)
""")
rep("""<b>M</b> sound &nbsp;""", """<b>M</b> sound &nbsp; <b>J</b> steering wheel graph &nbsp;""", 'h')

open(ep, 'w', encoding='utf-8').write(s)
open(hp, 'w', encoding='utf-8').write(h)
print('wheel patched')
