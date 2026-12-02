# The view stays where you turned it (#387): a look around the car (Shift/right-drag, freelook.py) no longer eases
# back behind the car by itself a moment after the mouse is let go. Escape brings it back (the same easing, quicker),
# and while it is turned a small hint at the bottom says so (#lookHint). Escape is the view's first: in a replay with
# the view turned, Escape brings it back and a second Escape ends the replay; the lab's full screen still takes it
# first (its own capture listener). C (another camera) puts the view back too, as before. In a duel being watched
# (watch.py), Escape is let through with C and M.
# Applies to public/sim after the other patches (last in the chain):
#   python3 scripts/patches/look-back.py <dir with engine.js and index.html>
import sys, os
d = sys.argv[1]
ep, hp = os.path.join(d, 'engine.js'), os.path.join(d, 'index.html')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

rep("""/* Look around: Shift+drag or right-drag in the chase or cockpit view. look.yaw / look.pitch offset the
   view (drag right: the view turns right, as with the orbit camera; drag down: from higher up / looking
   down); released, it waits a moment and eases back. */
const look = { yaw: 0, pitch: 0, drag: null, idle: 0 };""", """/* Look around: Shift+drag or right-drag in the chase or cockpit view. look.yaw / look.pitch offset the
   view (drag right: the view turns right, as with the orbit camera; drag down: from higher up / looking
   down); released, it stays turned until Escape eases it back (look.back, #387: lookBack). */
const look = { yaw: 0, pitch: 0, drag: null, idle: 0, back: false, hint: '' };
const lookHintEl = document.getElementById('lookHint');""")
rep("""  look.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };""",
    """  look.drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; look.back = false;
  try { window.focus(); } catch (e) { }                     // (a right-drag doesn't focus the frame: Escape must reach it, #387)""")
rep("""function easeLook(dt) {
  if (look.drag || (!look.yaw && !look.pitch)) return;
  if ((look.idle += dt) < 0.7) return;                       // a moment to take it in, then back behind the car
  const k = Math.exp(-4 * dt); look.yaw *= k; look.pitch *= k;
  if (Math.abs(look.yaw) < 0.002 && Math.abs(look.pitch) < 0.002) look.yaw = look.pitch = 0;
}""", """function easeLook(dt) {
  if (look.drag || !look.back || (!look.yaw && !look.pitch)) return;   // it stays turned until Escape (#387)
  const k = Math.exp(-7 * dt); look.yaw *= k; look.pitch *= k;
  if (Math.abs(look.yaw) < 0.002 && Math.abs(look.pitch) < 0.002) { look.yaw = look.pitch = 0; look.back = false; }
}
// Escape: the view back behind the car (or ahead, in the driver's seat); false when it isn't turned, for Escape's other uses
function lookBack() {
  if (!lookable() || (!look.yaw && !look.pitch) || look.back) return false;
  look.back = true; look.drag = null; return true;
}
// the hint while the view is turned (written only when it changes)
function lookHint() {
  const t = lookable() && (look.yaw || look.pitch) && !look.back ? (camMode === 1 ? '<b>Esc</b> · look ahead again' : '<b>Esc</b> · camera back behind the car') : '';
  if (t === look.hint) return;
  look.hint = t; lookHintEl.innerHTML = t; lookHintEl.style.display = t ? '' : 'none';
}""")
rep("""function setCamMode(m) {
  look.yaw = look.pitch = 0; look.drag = null;""", """function setCamMode(m) {
  look.yaw = look.pitch = 0; look.drag = null; look.back = false;""")
rep("""function updateCamera(dt) {
""", """function updateCamera(dt) {
  lookHint();
""")
rep("""  keys[e.code] = true;
  if (e.repeat) return;
""", """  keys[e.code] = true;
  if (e.repeat) return;
  if (e.code === 'Escape' && lookBack()) { e.preventDefault(); return; }   // (#387: the view turned with the mouse comes back)
""")
# watching a duel: Escape too
rep("""e.code === 'KeyC' || e.code === 'KeyM';""", """e.code === 'KeyC' || e.code === 'KeyM' || e.code === 'Escape';""")
# the help lines (the race room's two and the page's)
a = '<b>Shift/right-drag</b> look around &nbsp; '
assert s.count(a) >= 1, a
s = s.replace(a, '<b>Shift/right-drag</b> look around (<b>Esc</b> back) &nbsp; ')
open(ep, 'w', encoding='utf-8').write(s)

h = open(hp, encoding='utf-8').read()
def hrep(a, b):
    global h
    assert h.count(a) == 1, a
    h = h.replace(a, b)
hrep('<b>Shift/right-drag</b> look around the car &nbsp; ', '<b>Shift/right-drag</b> look around the car (<b>Esc</b> back behind it) &nbsp; ')
hrep('<div id="toast"></div>\n', '<div id="toast"></div>\n<div id="lookHint" class="panel" style="display:none"></div>\n')
hrep('  #toast{', '  #lookHint{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);padding:5px 11px;font:500 11.5px/1.3 ui-monospace,monospace;color:#ccc;pointer-events:none;white-space:nowrap}\n  #toast{')
open(hp, 'w', encoding='utf-8').write(h)
print('look-back patched')
