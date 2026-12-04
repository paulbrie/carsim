# No Region in the start menu (#408): the menu's card for an invented region (from a seed) is gone, and so is the region
# card's New region; the real places (Cluj-Napoca) stay in the menu. The lobby and a room's panel no longer put a room on a
# region either (components/). Invented regions themselves stay: the simulator module (createSim({ region })), the tests
# and the route trainer use them, and the sim still builds a room's region (#393) if the hub sends one.
# Applies to public/sim/engine.js after the other patches (last in the chain):
#   python3 scripts/patches/noregion.py <dir with engine.js>
import sys, os
d = sys.argv[1]
ep = os.path.join(d, 'engine.js')
s = open(ep, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:140])
    s = s.replace(a, b)

# the menu: the real places' cards alone, after the endless road's
a = "// the menu's card for it, after the endless road's\nfunction regCard(grid) {\n"
i = s.index(a); assert s.count(a) == 1
j = s.index("  for (const p of REG_PLACES) {", i)
body = s[i + len(a):j]
assert body.startswith("  const gen = END.reg && !REG.R?.real, b = document.createElement('button');") and body.endswith("  grid.append(b);\n"), body[:120]
s = s[:i] + "// the menu's cards for the real places, after the endless road's (#408: no card for an invented region)\nfunction regCard(grid) {\n" + s[j:]

# the region's card: Restart alone (New region was an invented region from the menu's)
rep("""${MP.region ? '' : '<button type="button" data-reg="new" title="Another region">New region</button>'}""", "")
rep("e.preventDefault(); b.blur(); if (b.dataset.reg === 'new') regStart(endNewSeed()); else restartRun();",
    "e.preventDefault(); b.blur(); restartRun();")

open(ep, 'w', encoding='utf-8').write(s)
