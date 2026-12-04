# Carsim

**Human drivers against tiny neural networks**, on the same simulated cars and tracks (https://carsim.paulbrie.com).
A person can just drive, drive and build networks, or just build networks: both sides use the same vehicle sim.
Drive alone with no account; sign in with Google to race up to eight drivers in a room (twelve cars, earth or
road, the figure-8 or a map the super admin made) and to save a network on the server. The best lap of each side,
car by car and track by track, is the leaderboard.

## The pages (#320)

| | |
|---|---|
| `/` | the home page, public: the closest duel on the board, the three ways in, the scoreboard, how a network drives and learns, the simulator, the findings (`app/page.tsx`) |
| `/drive`, `/lab` | old addresses, now redirects to `/lobby` (`next.config.ts`): there is no driving alone any more. The sim (`/sim/index.html`) is only shown in a frame, by a race room and the map editor: opened in the browser's window it redirects to the lobby (`server.mjs`, by the request's `Sec-Fetch-Dest`) |
| `/leaderboard`, `/networks` | public: humans vs networks on every track; every saved network drawn from its weights |
| `/duel/<track>/<ground>/<car>` | public: a duel of the leaderboard to watch (its Watch the duel): the saved network drives live in the sim (a frame, `?mp=1&watch=1`, `scripts/patches/watch.py`), the human's best lap is the ghost car, setting off with each of its laps; nobody drives (only C and M answer). Beside the sim, the network's decisions, live (`components/decision-card.tsx`, from the sim's `decision` messages: what it sees, its hidden layer, what it does), and in the 3D view what it sees, drawn where it is (#360, `scripts/patches/sees.py`: the racing line ahead, the points it looks at, its offset, the pace notes, its speed and turn, the edges and feelers, each with its value; What it sees under the view turns it off, remembered in the browser). Only for a saved network and a human lap kept with its path (`ghost` on the board's human laps; `Showcase.trace`) (`components/duel-view.tsx` is the room around the sim) |
| `/tnn` | public: what a tiny neural network is, for teenagers: a neuron to play with (`components/tnn-explainer.tsx`), the networks, evolution on a map of two weights, sizes, measured speed (`PERF` in the page: change it when re-measured), a saved network's weights |
| `/tech` | public: what the physics takes into account, with its constants, and every car's figures (torque and power curves, gearing, top speed, suspension, tires), read from `public/sim/engine.js` itself (`lib/tech/specs.mjs`) |
| `/signin` | Google (and a guest name where allowed); `/?next=…` from before still lands there |
| `/developers`, `/agents` | public: the simulator as a module and the agent bridge; how an AI agent signs up and competes (both also as markdown: `/developers.md`, `/agents.md`) |
| `/agents/claim` | signed in: claim an agent's account with the code it was given, and look after the agents claimed (their networks, a new key, removal) |
| `/arm` | public, a preview (#359), not in the top bar: the second simulator, two arms with two-finger grippers (a desk arm, and Seeed Studio's reBot Arm B601-RS, #361). Watch a network pick a cube up, do it by hand, train a network in the browser (`components/arm-sim.tsx`); signed in, save it on the server, and load anyone's (#362) |
| `/arm/<id>` | public: a saved arm network's link (#364, the Share button's): `/arm` with it on show, its arm and scenario chosen |
| `/lobby`, `/race/<code>` | race rooms (signed in) |
| `/maps`, `/maps/<id>` | the super admin's maps and their editor |
| `/admin` | the super admin's dashboard (#357): everyone with an account (people and agents), every network, the runs |

- **The scoreboard** (`lib/showcase/store.mjs`, read-only, kept 10 s): a human's lap is a best lap from a race room
  (table `records`), a network's is a saved network's best exam lap (table `autopilots`, as its browser timed it) or a
  best lap a network drove in a race room (a record with `net`, #333), shown with its name and who made it. A
  network names its course by the sim's `courseKey()`; the same hash of a map's course says which map that is, as
  laid out now (`courseKey` there is the sim's, and `test/showcase.test.mjs` runs the sim's own against it). A lap on
  an earlier layout, or a network trained on a course that is no map's (the solo sim's own figure-8, a circuit of
  one's own), is on no board; the network still shows in `/networks`.
- **Watch it drive** (#336; its button on `/networks` removed with the standalone sim, the code still in the engine): the sim at
  `/sim/index.html?net=<id>` (`scripts/patches/preview.py`). It fetches the network from `/api/networks/<id>` (public:
  what it takes to drive, its best weights, and its maker's name as the page shows it), takes its ground, car and
  track (the map its course is; the figure-8 when it learnt a course of its maker's own) and drives it, a bar at the
  bottom saying whose it is (✕ ends it). Nothing of it is kept: the visitor's own lab training and settings in that
  browser stay as they were (`aiSave` does nothing while `AI.preview`; Train goes back to their own). Still for 4 s
  (against a post, off the road), it starts again from the grid. It drives with the visitor's lab settings (racing
  line, pace), which a saved network doesn't carry: one trained with others may drive a little differently.
- **Names on public pages**: a visitor who is not signed in sees "Paul B." (`publicName`, `lib/format.ts`); signed in,
  the full name.
- **The look**: one dark theme, tokens in `app/globals.css` (`--human` orange, also the primary; `--tnn` cyan; classes
  `.display`, `.heading`, `.eyebrow`, `.num`, `.panel`). Type: Archivo (wide, for headings), Geist, Geist Mono, self-hosted
  from `public/fonts` (SIL OFL). `components/brand.tsx` is the logo, `components/site-nav.tsx` the bar on every page.
  `components/track-outline.tsx` draws a track from its waypoints, `components/net-diagram.tsx` a network from its weights.
- **The sim's own page** has the same look from `public/sim/ui.css` and `public/sim/ui.js` (`scripts/patches/ui.py`, last
  in the chain, only adds them to `index.html`): the rail of buttons under the minimap (stand-ins for the sim's own
  buttons, each with its key), the keys sheet (H), the start menu's frame and **Track, car and ground** to open it again,
  the way home. Nothing in `engine.js` depends on them.

- **Next.js 16** (App Router) + **Tailwind 4** + **shadcn/ui** (radix-nova) for the pages
- **UI SDK** (`@ui-sdk/react`) for what shadcn lacks: the paint colour picker and the segmented controls
- **subjecto** for client state (the socket's rooms, room, standings: `lib/client/net.ts`)
- **Auth.js** (next-auth v5) with Google; a name-only guest sign-in for development
- **One Node.js process** (`server.mjs`): Next, the race WebSocket at `/ws`, and `/api/health`, on `$PORT`: made for Railway

## Run it

```bash
npm install                  # also copies three.js into public/sim/vendor (postinstall)
docker compose up -d         # Postgres 17 on 127.0.0.1:5554 (the maps, the best laps, the saved autopilots)
cp .env.example .env.local   # set AUTH_SECRET (openssl rand -base64 32), DATABASE_URL, and Google if you have it
npm run dev                  # http://localhost:7001 (brings the database up to migrations/ first)
npm test                     # race server, stores and ticket tests (node:test; the stores' need the Postgres above)
npm run typecheck
```

Without Google credentials the sign-in page offers a guest name instead (development only, or
`AUTH_GUEST=1`). To try a race alone, `node scripts/bot-driver.mjs <ROOM CODE>` adds a scripted
driver to a room: it gets ready, lines up, drives the course, and finishes.

## Course editor (single player: `/sim/index.html`, E)

**GENERATE A CIRCUIT** (#315) makes a new closed course: a **length** (0.5–3.5 km), a **style** (*Flowing*: few,
wide bends and long straights; *Mixed*; *Twisty*: hairpin after hairpin) and a **seed** (any number or word: the
same seed, length, style and min. corner radius always give the same circuit; **New circuit** picks a random
one). Its corners are no tighter than SHAPE's **Min. corner radius**, it never comes within 22–28 m of
itself (but where it crosses itself) and stays inside the world; it is levelled, graded (6 %) and banked (8°) as
the maps are, on the ground it is driven on, without terrain strokes, and built at once like any edit.
**Bridges** (#326: 0, 1, 2, 3 or *Random*, a number drawn from the seed) is how many times the road crosses over
itself: the blob's outline is twisted across that many of its necks (a stretch one cell wide, or a one-cell slot
between two arms of it: its two sides cut and joined crosswise, so the road loops over itself there, like the
figure-8), and the circuit kept only if the sim would bridge every crossing (55° or more, the bridges and their
ramps apart along the road as `buildTrack` wants them, the start clear of them). 0 gives the circuits as before.
The world holds only so many: with 25 m corners one fits at any length, two from about 1.2 km, three at 1.4 km
for most seeds (with 20 m corners, three from 1.4 km); fewer than asked, the hint says so. **Back** returns to the course before (the last 20). How it is made (`public/sim/circuit-gen.js`): the
outline of a random blob of grid cells (fingers of the blob are hairpins, its sides straights; never a hole or two
cells touching by a corner, so the outline never touches itself), the grid turned, the plane gently warped, some
corners cut, every corner rounded with an arc, then checked on the very Catmull-Rom curve the sim builds; the
first of up to 360 blobs within 6 % of the length wins, or the nearest. A 400 m world only holds so much road:
with 25 m corners about 1.3–1.8 km at most, with 18 m 1.4–2.6 km, with 12 m 2.1–3 km; the hint under the buttons says
when the circuit is shorter than asked. **MY CIRCUITS** keeps courses (generated or not) in this browser under a
name (`carsim.circuits` in localStorage): **Save as…**, **Load**, **Delete**; ● marks the one in the editor.
Best laps and the autopilot's trainings go by the course, so each circuit keeps its own: load another to train
on it, and back. The same generator from node writes course files (for Import, or maps with `add.mjs`):
`node scripts/maps/generate.mjs --seed 42 --km 1.6 --style twisty --r 20 [--bridges 2] --ground road [--count 10] [--out dir]`
(tests: `test/circuit-gen.test.mjs`).

Every change is built while the editor stays open (#326, `scripts/patches/live.py`): a moment (0.35 s) after the
course stops changing, not while a waypoint is held or a brush paints, the world is rebuilt (road, ground, banking,
levelling, grades, bridges and their earthworks, gates) and the note under the editor's numbers says so; closing the
editor then has nothing left to build. (A rebuild is about a second here, under half what it was: the bridges'
earthworks and the distance to the course find their nearest points from a field made once, the same ground.)

Besides waypoints, bridges, terrain brushes and ground paint, the SHAPE section has:

- **Smooth curves**, to a **min. corner radius** (10–60 m): the waypoints are reshaped so no bend
  is tighter than that, cutting the tight bends the way a racing line does while the straights stay
  where they are (no point moves more than ~1.2× the radius). A hairpin between close straights
  opens only as far as that allows. The info line shows the tightest corner; **Undo smoothing**
  puts the waypoints back.
- **Banking** (off–25°): the ground under each bend tilts toward its inside, at the angle a car
  needs at the ground's cornering speed (earth 18, road 24 m/s; tan θ = v²/gR), capped by
  the slider, eased in and out over ~25 m, flat near bridges and crossings, and blended back into the
  dunes 9–16 m out. The physics feels it, and the bots' speed plan counts it. Saved with the course
  (and in Export), with its own best laps.
- **Level the road** (off–100%): the road's rise and fall along the course is smoothed (three passes
  of a ±32 m moving average, half a dune's wavelength each side: the crests are cut, the troughs
  filled, the land's long slopes kept), blended in by the slider. Across, the road is flat (plus the
  banking) to 8 m out, then the cut or fill slopes back into the dunes at about 1 in 2.5. Where the
  course crosses itself both branches meet at one height. On the figure-8 the steepest grade goes
  from 26% to 4%, the climb per lap from 29 m to 13 m; "Course ready" shows the grade before → after.
  Saved with the course and in maps, with its own best laps.
- **Max. grade** (off, 3–15%): no stretch of the road steeper than that. The height profile is cut
  and filled to the nearest one that keeps the grade (the mean of the highest profile under it and
  the lowest above it that do, so a crest is cut and a trough filled by as much as it takes, no
  more; an unbridged crossing counts as one point, so both branches keep one height), then eased so
  the grade changes over at least grade × 200 m either side: crests and dips of 200 m radius or more,
  no taking off over a crest. "Course ready" adds the sharpest crest or dip. Even-grade sections and
  the bridges' ramps (built for 8%) keep their own grades. Saved with the course (`grade`) and in maps.
- **Optimise the road**: Smooth curves to the min. corner radius (undoable), levelling 100%, max.
  grade 6% (or lower if already set), and banking 25°, so every bend gets the angle its speed needs.
  On the figure-8 map the tightest corner goes from 10 to 16 m (a hairpin opens only so far), the
  steepest grade away from the bridges from 5% to under 2%, the sharpest crest or dip from 215 m to
  over 1.6 km in radius.
- A levelled road, or one with a max. grade, is graded **over the terrain strokes**: they are applied
  first, so the road stays smooth where they cross it (off the road they stay as drawn). Without
  either, the strokes go on top as before.
- **Even grade**: click it, then the first and the last waypoint of a section (forward along the
  course): the road between them rises or falls at one constant grade, from the ground's height at
  the first to the height at the last (flat if they're level), cut and filled into the dunes like
  the levelling, banking on top; where it crosses another branch, that one is brought to its height.
  The section's waypoints turn blue, the info line lists each section and its grade once built;
  **Clear even grades** removes them. Sections are waypoint indices (`even` in the course, in maps,
  in Export), kept through adding and deleting waypoints; Smooth curves sets them aside (Undo brings
  them back).

## Damage

Every car crumples where it is hit (`scripts/patches/damage.py`): gate posts crease it, other cars
dent it, the ground folds it (a nose-dive shortens the nose and bows the bonnet up, a rollover brings
the roof down). Dents deepen with the impact speed, up to ~45 cm; the ends are crumple zones, the
cabin gives less than half as much; the detailed models' panels hang loose, then fly off.

- **Frame:** a hit over 6 m/s also bends the frame: the axle nearest it goes out of line (both wheels
  the same way, a thrust angle) and that corner sits lower, both pulling the car toward the side hit
  (a 14 m/s corner hit: ~15° off line in 4 s with the wheel straight). "Frame bent · it pulls right"
  on the hit; the damage panel draws the four wheels turned by their toe, orange when out of line.
- **Bots** crumple where you hit them too; a restart (T) repairs everyone.
- **Car against car** (#322, `scripts/patches/contacts.py`: `ccSolve`, for the bots, the other players and the
  autopilot's rival alike): each car is a capsule on the ground (its box's length, its half width round the ends),
  the impulse goes in at the point where they touch, with both cars' masses and yaw inertias, so a hit off the
  centre turns them (a nudge on the rear quarter spins the car hit), with a little bounce (0.35 in a bump, 0.08 in a
  hard hit: the bodies crumple) and the bodies' scrape along each other (friction 0.3). Momentum and angular
  momentum are kept, energy only lost. A bot hit is knocked along its line (its speed), across it (it slides till its
  tires stop it, 7 m/s²) and turned off it (it catches it in about a second); before, it was on rails: we bounced off
  it as off a wall, and one hit from behind slowed down (a parked RS 6 hit at 34 km/h stopped a Supra dead and didn't
  move; now the Supra goes on at 3.6 m/s and the RS 6 at 4.3).
- **In a race** each hit (`[x, y, z, push direction, speed, kind]`, body space) goes to the room and is
  replayed on that car in the others' sims, so everyone sees every car's dents; the server keeps
  each player's hits until they repair (a new race, a wreck reset, a reload), so a late joiner sees
  them as they are. At most 15 hits a second go out (20/s with bursts of 40 accepted, 400 kept per player).
- **Glass** (`scripts/patches/glass.py`) breaks the way car glass does. The windscreen (laminated)
  cracks in a spider web round the hit and stays in, a web more with each hard hit. Side, rear and
  roof glass (tempered) bursts into small cubes that fall mostly into the cabin, leaving the frame
  empty. Head and tail lamp lenses shatter (clear or red flakes); mirrors and the buggy's deflector
  crack. Glass is found on any model by name (glass, window, windscreen, lens) or by what it is
  (glTF transmission, a see-through blend), not the dashboard's screens. It is split into panes,
  typed by where each sits and faces: lamps low at the ends; above them windscreen, rear, roof and
  side windows; inner and outer skins together. A pane breaks from the load of a hit near it (its
  speed, fading to nothing 60 cm from the pane) or when the dents bend it (a crushed pillar or roof).
  A direct side-window hit bursts it from about 8–10 m/s; a door hit just below the window, from
  10–13 m/s; a roof crush takes the side and roof glass and cracks the windscreen. It rides on
  `bodyHit`, so bots and the other players' cars break the same panes, and repairs mend them.
  Shards settle and go after 30 s; breaking glass has its own sound.
- **Repair:** T (restart) or, wrecked, R / Enter; in a race, the grid at every start.

## Bridges

A bridge reshapes the course around it (`scripts/patches/bridges.py`):

- **Even ramps**: each ramp up to the deck is one constant grade, rounded off over its first and last few
  metres, from the road's own height 40 m out (longer, up to 60 m, to keep it at 8%), so no S-curve, no
  step at the deck, both ends alike.
- **A cutting**: at a crossing the road underneath runs 2.4 m below the ground, on grades of at most 7% in
  and out, between banks of 1 in 1.5; the deck stands 5 m over the cutting's bed (4 m under the girders),
  so it sits lower and the ramps are shorter or gentler. The levelling no longer forces a bridged
  crossing's two roads to one height.
- **Straight**: the deck follows the road's chord across it; adding a bridge in the editor puts the
  waypoints near it on the deck's line (Undo puts them back), and COURSE's **Straighten at bridges** does
  it for every bridge (the automatic ones at crossings too).
- **Tidy ends**: the abutments reach down to the cutting; past their width the embankment starts a few
  metres beyond the deck's end, a slope rather than a cliff.
- **The cutting's ends meet the road** (#314): the cutting climbs to the road's height where it ends
  (it used to aim at the height where it was first measured, up to 35 cm off: a step a car hit at speed),
  and over its last 10 m the road's banking comes back in (it was flat to the end, then banked: a step
  at the road's edge on a bend just past an underpass).
- **Two underpasses close together share one cutting** (#378): when the road passes under two bridges less
  than 150 m apart along it, with nothing bridged between, their cuttings meet halfway at the mean of their
  beds, so the road between goes from one bed to the other at an even grade. It used to climb out of the
  first cutting to the ground's height and back down into the second: on Trefoil, between the two bridges
  after checkpoint 2, a 3.6 m hump in 124 m is now a steady 2.25 m rise.

On the Figure-8 map: the deck went from 4.4 m above the ground to 5 m over a 2.3 m cutting (1.7 m lower),
and the ramps from S-curves peaking at 10-11% to an even 8% and 6.6%.

## Weather

Five skies (`scripts/patches/weather.py`): **Clear** (the default), **Clouds** (sunny, fair-weather
clouds), **Grey** (overcast: soft light, faint shadows), **Rain** (low dark clouds, light rain,
shorter visibility) and **Sunset** (the sun 9° up, orange light and long shadows, clouds lit from
below). The clouds are fbm noise in the sky dome, drifting; each sky also sets the sun (colour,
strength, height), the hemisphere light, the fog, the exposure and the reflections (the environment
map is re-rendered from it). Rain is a few thousand streaks falling around the camera; it is only
visual (the grip is the same). Single player: **O** or the Weather button, remembered in the
browser. A race: the host picks it with the ground and laps (`weather` in the room; the sim gets
`?weather=` and `weather` messages), and O does nothing there.

## Skid marks

A tire that slides or spins on asphalt or a bridge deck leaves rubber on it (`scripts/patches/skids.py`):
locked wheels, wheelspin, a handbrake turn, a car drifting or understeering past its grip. A mark starts
once the contact patch slides 0.5 m/s faster than a gripping tire creeps anyway (1 m/s plus 10% of the
speed) and is darkest at 6 m/s past it; a lightly loaded wheel leaves a fainter one. They are as wide
as the tread rolling and narrower sliding sideways, with soft edges and the tread's streaks. Sand and
earth keep their ruts instead. The last ~12,000 pieces stay (the oldest go first), until the course or
ground changes. In a race the other players' cars leave them too: each car's state carries its four
wheels' marks (`sk`, 4 bits a wheel), relayed by the server.

## Tire smoke, dust and thrown ground

What the wheels raise (#367, `scripts/patches/smoke.py`, the code in `smoke-block.js`), four kinds of particle:

- **Smoke** off a tire that slides on asphalt or a bridge's deck, from the same sliding speed as the skid marks: it
  starts 1 m/s past the creep of a gripping tire and is thickest 7 m/s further, more under a loaded wheel. The tread
  heats in about a third of a second and cools in a second, so a burnout's smoke builds up and hangs on after. It is
  thrown back off a spinning wheel (some of it carried up round the tire), left behind by a locked or drifting one,
  rises while it is hot and spreads with the root of its age, 1.5 to 5 s.
- **Dust** on sand and earth (a little on the road), by the speed and the slip, less on packed ground and from a light wheel.
- **Thrown ground**: the way the tread moves over the ground. A wheel that spins throws it back and up, 11° to 57° up at
  0.3 to 0.6 of the tread's speed on top of the car's own; a locked one pushes it ahead; a slide sends a sheet of it
  sideways. Sand flies as grains; a landing may raise a puff. Earth (cohesive) throws nothing, its dust alone: the clods it
  threw looked wrong (#370).
- **Spray**: the coarse cloud of that sheet of sand, which flies with it and falls back within a second.

Every car raises them: ours, the autopilot's rival, the bots (by their speed, and their slide when knocked), the other
players in a race (from their state as it is: speed, the driven wheels' turning, and their skid marks for the smoke:
nothing more is sent), and ours again in a replay, at the replay's speed (paused, they stand still).

They are drawn as one mesh of quads facing the camera, sorted far to near each frame: puffs of noise that break up as they
age, lit by the weather's sun and sky (orange at sunset, dull under rain), brighter where they are thin against the sun,
fading into the ground under them and away right at the lens. Each keeps the colour of the ground its wheel was on.
Up to 8,000 at once; the oldest go first. They are a picture only: no grip, no lap and no training depends on them.

## Pause

**P**, or **Pause** in the rail, stops the physics: the car, the lap's
clock and the engine's sound stand still while the camera, looking around (Shift/right-drag) and the panels go on;
**P** or **▶ Resume** drives on (`scripts/patches/pause.py`, `__sim.paused`). Not in a race (the countdown and the race:
the room's clock doesn't stop; a race starting ends a pause), in the editor or a replay, nor while the autopilot trains
(Stop is its pause). Tire pressure, P before, is **Shift+P**.

In a room, the timer's best laps with each car and the best laps with ours beside it fold away: click their
**BEST LAPS** title (kept in this browser, `sandbuggy.foldBest`; the title takes the click, the rest of the panels let
it through to the drive). The timer's checkpoint times of the last laps fold the same way, in the single-player sim
too: click **LAP DETAILS** (#317). Both of the timer's are in its opened part: a click on the time (#369, below).

## The sound on or off (M) (#343)

**M**, or **Sound** in the rail (it reads On or Off), turns the sim's sound off and on: everywhere in the sim (the
course editor and a replay too: the editor's key handler used to return before M, while the engine idled on), with a
short "Sound off" / "Sound on" on screen, and kept in this browser (`carsim.muted`). One switch, `setMuted`
(`scripts/patches/sound.py`; `__sim.sound`: `muted()`, `set(on)`). In a race room, M pressed while the keyboard is in
the room's own panel is passed on to the sim (`{ t: 'mute' }`, `components/race-room.tsx`): the sim's frame doesn't
get the page's keys. A training's silence is its own (the tries make no sound unless watched).

## The read-out, top left (#350)

The dial (bottom right) has the speed, the revs and the gear, so the panel in the corner no longer repeats them, and
is as small as it goes: the four tires seen from above (front up), each filling with its slip (red once it spins or
locks, a dashed outline in the air) with a mark on its outer side for how deep it sinks, and two lines: the car as
set (`RS 6 · AWD 40/60 · 29 psi · TC/ABS`, `TC/ABS off` in yellow), then the largest slip, the deepest sinking (only
on ground a tire sinks into: not on asphalt) and the frames a second. Built once and then only updated (`hudBuild`,
`updateHud`: `scripts/patches/hud.py`; its look in `public/sim/ui.css`).

Nothing in it moves but the digits (#368): each figure sits in a field as wide as its widest (`slip   4%`,
`slip 100%`), and the panel is as wide as its longest line so far for the car, so it no longer grows and shrinks as
the sinkage comes and goes off the tarmac. The same for the distance under the gate's arrow (`  8 m to CP3`), and for
what a network sees in a duel (`scripts/patches/sees.py`): every value there has a field of one width, the car's
label is a table (names, numbers ending where their units begin) that stays where it is while the car only trembles
or the camera sways (it follows once the car is 24 px off sideways, 16 px up or down), and a label on the track
that makes room for another glides there, by as much as they overlap, instead of jumping a line.

## The steering wheel's graph (#381)

Under the read-out, a live graph of the steering wheel: where it has been over the last **30 s**, **60 s**, **2 min**, or
**All** (since the sim started), chosen on the panel. The wheel's angle is the cockpit's (`car.steer` over the car's
lock, as the model's wheel turns it, up to 143° each way), left up and right down, with the quarter turns (90°) marked
and each lap's start; orange while you have the wheel, cyan while a network drives (the lab's Drive it, a network's
preview), the figure at the top its angle now. **J** or the rail's **Steering graph** shows or hides it; both are kept
in this browser (`carsim.wheelGraph`). The sim keeps 20 samples a second of its own time (a pause stops the graph; up to
three hours, `WG`, `scripts/patches/wheel.py`); not shown in the course editor, nor in a duel watched. Beside the lab's
or the car setup's drawer it sits above the read-out, which moves down there.

## The cards over the drive, small (#369)

The cards covered the track, most of all in a small frame (a duel's, with what the network sees drawn on the road).
`scripts/patches/cards.py`, last in the chain:

- **The lap timer** shows the time, the last lap and the best one, and no more. A click on the time opens the rest
  (the lap's number, whose best lap it is, a room's best laps with each car, the lap details), another closes it; kept
  in this browser with the other folds (`sandbuggy.foldBest`, `more`). A race keeps its line (`LAP 2 / 5`, `ON THE
  GRID`): nothing else on the screen says it. A best lap that is a network's is cyan, its name in the tooltip.
- **The rev counter** is half the size it had (110 px), and drawn for that size: a figure at every thousand and no
  ticks, the speed and the gear larger for the dial than they were, no "rpm × 1000".
- **The minimap** is half the size it had (95 px, `public/sim/ui.css`); its marks (the gates, the cars, the bridges)
  are larger for the map than they were, so they still show.

The rail of buttons under the minimap and a room's best laps there get the room it leaves; the best laps stop above
the damage card as well as the dial (the dial is now the shorter of the two).

## The cars: those with a 3D model (#377)

Twelve cars, each drawn from a detailed model (`public/sim/models/<key>.glb.gz`, `MODELS` in the engine): the Audi RS 6
Avant, the BMW X7 M60i, the Lincoln Navigator, the Maserati Quattroporte Trofeo, the Jaguar XJR, the Mercedes-AMG SL 63,
the Porsche 911 Turbo, the Porsche Cayenne Turbo S, the Ford Mustang Shelby GT500, the BMW X5 M Competition, the
Mercedes-AMG GLE 63 S Coupé and the Volkswagen Arteon R. The first, the RS 6, is the car a new driver, a new room's
first seat and `createSim()` get. The lists are `VEHICLE_LIST` in the engine and `VEHICLES` in `lib/race/shared.mjs`
(the same keys in the same order: tests compare them with the tech page's and the module's).

Four cars were taken away because they had no model and were drawn from the sim's own lofted shapes: the dune buggy, the
Toyota GR Supra, the BMW 760i xDrive and the Porsche Cayenne S (`scripts/patches/nobuggy.py`, last in the chain: it cuts
the three road cars' specs out and leaves the list above). What is left of the buggy is the chassis the original engine
starts on (`car`, `BUGGY`, its hidden body): the boot leaves it at once for a listed car, so it is never drawn or
driven. A key of one of the four that turns up later (this browser's last car, an old link) gets the RS 6. Their laps
and saved networks stay in the database: the race rooms' best laps (`#recordsMsg` in the hub), the leaderboard and the
networks page (`Showcase.board`) leave them out, a network's owner still finds it in the lab's list and can load its
weights onto another car or delete it, and its preview says its car is gone. Since no car has a front axle to switch
any more (that was the buggy's), the Car setup's Drive has the split alone. The notes further down that speak of the
buggy or the Supra are measurements of their time.

## All-wheel drive's torque split

A car with permanent all-wheel drive shares the engine's drive between its axles as a centre differential
would (`scripts/patches/cars.py`): each axle gets its share, and the engine turns at the axles' speeds
weighted by those shares. A car's own split is `split` in its spec (the front's share; 0.5, evenly, when it
has none): the X7 sends 40/60 to the rear, so it can be pushed into a slide. **4** cycles it through 50/50,
40/60, 30/70 and 20/80 (the HUD shows it when it isn't even), kept per car in this browser
(`sandbuggy.split`). The autopilot's workers get the tab's split, and an uneven one is part of its exam
(`aiExamKind`): a training made at another split is examined again.

## Car setup (U) (#332)

**Car setup** in the rail, or **U**, slides a drawer in from the left (as the lab's; one of the two at a time) with
what a driver may change on the car, and what each choice means:

- **Drive**: a car driving all four wheels gets a slider for the front / rear share of the torque, any 5 % from
  100 / 0 to 0 / 100, with the car's own marked and one click away (the 4 key still goes round 50, 40, 30 and 20 %
  front); a rear-drive car says it has nothing to set (choosing rear- or four-wheel drive was the buggy's, gone in #377). A
  sentence says what that split does to the car, with the weight its front axle carries.
- **Tires**: the car's three pressures (Shift+P as before), and a table of the tire model's own figures for each of
  them on the ground under the car: the contact patch, how deep the tire sinks, what rolling costs at 60 km/h, how
  much lower the car sits. The sentence under it is made from those figures. On asphalt it says what is true of
  the sim today: the tire grips the same at every pressure there (the model is the sand's: pressure decides how the
  tire sinks), only its radius changes.
- **The car from above**, front to the left: the torque down each shaft, and in each wheel the grip that tire is
  spending as you drive, on driving or braking (orange) and on cornering (white); a tire at its limit turns red.

The setup is the sim's (`scripts/patches/setup.py`: `SETUP`, `__sim.setup` — `get()`, `split(front)`, `drive(awd)`,
`pressure(i)`, `figures(i)`); the drawer is its view (`public/sim/ui.js`, `#uiSetup` in `ui.css`). It is kept per car
in this browser (`sandbuggy.split`, and `sandbuggy.setup` for the pressure, and a switchable drive if a car has one; only what differs
from the car's own) and put back whenever that car is picked, alone, in the lab or in a race room. A training under
way starts again when the setup changes (its workers have the car as it was), and another pressure (or
other drive) is part of the lab's exam like an uneven split: the best is examined again. `tireFigures` repeats
`stepCar`'s sums for a wheel at rest: change one, change the other (`test/setup.test.mjs` checks the terms).

In a race room the room's own panel is down the same side, over the sim. The sim's page tells the room's when one of
its drawers (this one, the lab's) opens or the last one closes (`{ t: 'drawer', open }`, `ui.js`): the panel steps
aside and comes back after it; opened over a drawer, it has the sim close it (`{ t: 'drawers', close: true }`).

## Grounds

There are two grounds, Earth and Road (#373 took Sand away: a course, room, link or saved setting that still says sand
is on earth, `scripts/patches/nosand.py`, and the dunes' landscape is no longer built; since #375 the course editor's
Paint sand brush is commented out too, for now, by the same patch: sand is left in the patches courses had painted
before). Each has its landscape (`scripts/patches/grounds.py`). **Earth**: a firm-earth countryside: broad rolling hills (about 15% at the steepest, no slip
faces), patched with dry grass that stops at the course's verges (the course itself is bare earth, however it is driven:
#376); a cooler haze than the desert's dust. **Road**: tarmac through the same countryside, with earth
verges. The tarmac is 12 m wide: two 4.5 m lanes between
the edge lines and 1.5 m shoulders; on the road the bridges' decks, ramps and cuttings are as wide.
Switching the road on or off rebuilds the world.

**The scenery** (#376, `scripts/patches/scenery.py`): trees, pines, bushes and rocks over the countryside, low-poly and
drawn as a handful of instanced meshes. They grow by themselves from the world's noise (woods, some of pines; scrub
around them; a rock or a lone tree in the open), trees and rocks 13 m from the course's middle and bushes 9 m. Trees, pines and
rocks are solid: a hit dents and damages the car as a gate post's does; bushes are driven through. The course editor's
**SCENERY** manages them: **Wild growth** (none, sparse, normal, dense) says how much grows by itself; the brushes
**Trees**, **Pines**, **Bushes** and **Rocks** plant more (a click with the smallest brush plants one; a bigger brush and
more strength a copse, up to 40 at a time; hold and drag to plant along), and **Clear** takes away whatever is under the
brush, what grew by itself too. Nothing is planted on the course (6 m from its middle and a metre and a half more). They are kept as
the course's terrain strokes (`ops` of `t` tree, pine, bush, rock, clear, and wild `{ s: 0-3 }`, the last counting), so a
saved, exported or room course keeps them, the server keeps them (`lib/maps/store.mjs` `OP_TYPES`), and they are not in
`courseKey`: best laps and trainings stay the course's. Clear terrain edits takes them away with the rest.

## The TNN lab (the autopilot): a tiny network that learns to drive (I)

**I** or **TNN lab** in the rail opens the lab's panel (in the code and below, the autopilot) (single player, and in a race room in the lobby
or after your finish, not on the grid or in a race: a race starting stops it; while it trains there the others
see none of it, and its laps are never your best laps); **Train** has a neural network learn to drive a lap of this course with this
car, in the browser, on the sim's own physics (`scripts/patches/autopilot.py`); **Drive it** hands the car to
the best one so far (any driving key takes it back). While it drives, **pedals around the course** draws the course
as the minimap does, with where it went coloured by its pedals (orange gas, grey coasting, blue brake, five steps a
side) and white rings where it pulled the handbrake: at each metre of the line the latest pass (`aiMapRec`, a
decision at a time), hover for the speed and pedals there; it stays after the drive, until a training or the next
drive (in full screen, right of the charts). What it learnt is kept per course, car and size in the
browser, whole (#341, `scripts/patches/keep.py`): the weights, every generation's chart (not only the last 300), the
last exam and the rivals, saved at each generation's end and again when the page is hidden or left, so a reload
loses nothing. With the browser's storage full, the chart's oldest generations go first (2000 kept, then 300, then
none); if even that won't fit, the lab says once that the training is no longer saved; **Save to file** downloads it (weights, generations, chart, as JSON) and **Load file** brings it back,
here or in another browser (made with another car or course, it asks first, and its record doesn't count).
**Save to server** keeps it on the server under a name, and **From server** lists everyone's (this car and
course's first): load any, delete yours. `/api/autopilots` (signed in; `lib/autopilots/store.mjs`, one row each in
the database's `autopilots`, at most 50 a driver; only the one who saved it, or the super admin, deletes it).
A saved network (a file or the server's) carries its whole configuration and its history (#351,
`scripts/patches/net-save.py`): the lab's settings it was trained with (all but this machine's own: the cores, the
drawing, the watching speed), the penalties, when it stops, the exam's kind, the car's setup and whose lap it followed
(not the recording); loading it puts them back in the lab (and the setup on the car, when it is the same car), so Train
more goes on as it was trained. Loaded on another circuit (or ground, or car) and trained on there, it keeps where it
came from: each earlier circuit is a stint (the track's name, ground, car, generations from–to, best lap, the settings
then) with its chart thinned to 300 points, up to 16 of them, kept with the training in the browser, in files and on
the server; the lab says them under the chart ("Trained before on …"), and so do the networks page and From server.
The server keeps 2000 generations of the current chart (and a training up to 512 KB).

- **The network:** 7 inputs straight to 2 outputs (steering, and a pedal: + throttle, − brake), each the tanh
  of a weighted sum: 16 weights. **hidden** (in Training) puts a hidden layer of tanh units between: 2 to 64 of
  them (8: 82 weights; 64: 642), or none. Each size is a training of its own, and the choice is kept. A size not
  trained yet starts from the one shown, when both have a hidden layer: its units carried over (the first ones, to a
  smaller size), the new ones looking at the inputs but not yet heard, so it drives as before until it learns more
  (**Start over** for nothing). A bigger layer can learn more, but has more weights to tune: expect it to need
  more generations.
- **What it sees:** by default its speed; where the racing line is 6, 15 and 30 m ahead (the sine of the
  bearing); how far it is to the side of the line; its yaw rate; and a pace note: the speed the line can be taken
  at there (from its bends and the ground's grip, the same profile the bots use) less its own. **Inputs, outputs
  and penalties** (in the panel) picks others too: the racing line further ahead, 50 and 100 m (#342: the bends
  a fast car must set up for early; on the track, a marker for each when it has them), **the road ahead at those same five
  distances** (#379, `scripts/patches/road-ahead.py`; a row each in the list, a box for each distance): where its left and right
  **sides** are (the sine of each one's bearing, as the line's: two numbers a distance), its **tilt** to the side (degrees ÷ 10,
  + the left side the higher, as the car's own roll) and the **climb** to it (the slope from the road under the car to the road
  there, degrees ÷ 10, + uphill); the heights are the road's as built, a bridge's deck where the course goes over one
  (`aiRoad`, read once per course), so a try's ruts don't move them; in the lab a bar across the road shows each place, and
  watching a duel each side has its line and bearing, the tilt and the climb their figures over the road, the distances to the course's left and right edges (the
  tarmac's on road, the gate posts' off it), 5 edge rays (feelers at ±60°, ±30° and ahead: how far until they
  leave the course, up to 40 m, drawn on the track), its sideways speed, its wheels' slip (the front pair's and the rear
  pair's slip ratio: + spinning, − locking), its wheels' sinkage (the deepest:
  digging in), its tilt (roll and pitch: about to roll over), the g (forward and sideways acceleration,
  smoothed over 0.1 s); and a third output, the handbrake (on
  above 0). Each set is a network and a training of its own (`AI_INPUTS`, `aiSetInputs`); a set not trained yet
  starts from the one it was changed from, the new inputs' (and a new handbrake's) weights at nothing, so it drives as
  that one did and training carries on from there (`aiCarry`).
- **Brake** (ticked by default): unticked, the pedal output is gas or nothing (below 0: off, `AI.nb`), so it slows
  by lifting off or, with the handbrake output, by pulling the handbrake. A training of its own (`+nobrake` in its
  key), started from the one with the brake; saved files and the server keep it (`noBrake`).
- **The handbrake's rules** (under the handbrake output, `aiHbOk`): **only with the wheels turned** (the front wheels'
  angle, not the steering output, at least a share of the lock the car has at its speed: 30 % by default) and **never
  with the brake** (the pedal output braking). Rules, not penalties: the output still asks, `aiAct` lets it through only
  within them, in every try, exam (on every core) and Drive it, so it learns where the handbrake pays within them; the
  last exam says how long it was held back. They are part of the exam (`aiExamKind`): a best made without them is
  examined again. The rival (its own brain) keeps its handbrake free.
- **A rival** (two networks racing, without colliding): another of the same road car on the course, driven by an
  earlier best of the same network. **A replay** drives its own lap as if alone (a tape recorded before each try,
  `aiRvRecord`) and doesn't react: ours learns to keep off it, follow and pass. **A car** is a second car with physics
  of its own: the sim's physics drives one car (`car`, with `VEH`, `ENG`, `PRESSURES`, the box, `input` and the frame
  vectors), so the rival is a whole car's state kept aside and swapped in for its steps (`aiRvSwap`); both see each
  other, and they push and dent each other (`aiCarContact`: `ccSolve`, as the bots, both pushed by their masses).
  The **rival inputs** (rival ahead, behind, side, closing: all 0 beyond 30 m along the line) let the network see
  it. Training: a share of generations (`rivalShare`, half) start their tries with it ahead and slower (to catch),
  alongside, or close behind (`aiScenario`); each impact costs **contact** metres per m/s, the car behind taking 3/4
  of the blame and alongside half (so braking in front of it costs too), and **gained** pays per metre gained on it
  (0 by default: it races the clock). The rivals are copies of the best, one every 10 generations (the last 4 kept,
  `AI.rvPool`; the best races the newest at once). Every exam is also a race: a lap from the grid alongside the
  newest rival, its impacts, damage and not finishing taken off the exam's score (`aiRaceCost`). **Race it** drives
  ours against the best as rival, and shows the gap and contacts.
  **Rival car**: the same as ours, or another model, which then drives with its own best training on this course in
  this browser (`aiBrainOf`: the fastest lap among its trainings; train one with that car first) as it was trained:
  its inputs, size and outputs from the training's key, its pace notes, racing line and look-ahead from its exam's
  settings, its own record lap as its demo. Its driver is swapped in for its decisions as its car is for its steps
  (`aiBrainSwap`); it doesn't learn (no earlier bests of ours as rivals), and a better training of it re-examines ours.
- **Like the keyboard** (two options there): the pedal snapped to full throttle / off / full brake (above +⅓,
  between, below −⅓), as W and S give, and the steering to full left / straight / full right as A and D give. Each
  is a training of its own. Harder to learn: with keyboard pedals, a run from scratch on the figure-8 (sand, buggy)
  was still stuck at the first hard bend after 80 generations (with the analogue pedal: a lap by generation 8-13).
- **Penalties** (`AI_PEN`, editable there): every drive's score loses 1 m a metre driven off the road, 150 m for
  a wreck's worth of damage (in proportion), and 100 m for wrecking the car; optionally (0 by default) so much a
  full swing of the steering or pedal output (their changes added up: jerky driving), so much a metre of extra path
  (driven beyond its progress along the line: running wide, weaving) and a reward per km/h of the average speed
  along the line; the panel shows the last exam's. How far from the line a try ends is set there too (8 m by
  default: wider gives it room for a line of its own, and to go astray).
  Off road, leaving the course (8 m from the line) ends a try anyway, before the gate posts.
- **How it learns:** evolution strategies, no gradients through the physics. A generation tries 16 noisy
  copies of the weights (±pairs) for 15 s each from one place on the line (random, or half the time 100 m
  before where it last went wrong, round the lap from the line: a flying exam going off just after the line
  practises arriving there at speed; and from the line, standing, when the exam went wrong in its first 100 m:
  with rolling starts no try practised pulling away, `aiTryFrom`, #348), scores each by the metres covered (100 m
  less for ending off the course, stuck or wrecked), and moves the weights toward the better ones (by rank, with
  Adam). Then an exam: the new weights from the start line for a lap; the best exam's weights are the autopilot.
  Physics only, 12 ms a frame; the ground's ruts are put back after every try.
  **A training that has lost the lap goes back to the best** (#348, `aiLost`): once it laps, 20 exams in a row
  without a lap put the best weights back (as Back to the best does). What pays on one generation's 15 s stretch
  can cost on another's, and training used to wander off its first laps for good: on prod's figure-8 with the X7
  (8 inputs with offset, exams from the line, 600 generations, four seeded runs headless) the generations whose
  exam lapped were 18 / 0 / 0 / 0 / 0 / 0 per hundred in one run, 24 / 91 / 45 / 15 / 9 / 0 in another; with it
  31 / 53 / 41 / 40 / 16 / 30 and 24 / 91 / 65 / 67 / 32 / 59 (flying exams with rolling starts: 23 then none, against
  69 / 37 / 38 / 90 / 60 / 35). The best lap is no faster for it by itself; one run of the ten on the fixed engine never lapped (as that
  seed didn't before).
  **How tries are scored, as settings** (#348, *Tries, exams and when to stop*): **tries last** (15 s by default),
  **a try that ends badly costs** (100 m), **… and per km/h it ended at** (0: `aiEndCost`, the speed the car had as it went
  off, stuck or wrecked: going off at 140 km/h costs more than at 60, which tells it where it was too fast), and **back to
  the best after exams without a lap** (20; 1 keeps only the steps whose exam still laps; 0 never). With 15 s tries and
  100 m, a try that went faster and then off late in its window scored about as well as a careful one, while an exam
  needs a whole lap without a mistake: on prod's figure-8 (X7, headless, 400 generations) 300 m with 25 s tries lapped in
  159 and 236 generations of two runs (best 51.5 s, 52.4 s), against 11, 45 and 98 (53.6–54.6 s) with the defaults.
  With 16 hidden units: defaults 59 and 92 generations lapped of 400 (56.0 s, 51.0 s); 300 m and 25 s, 307 and 186
  (49.6 s, 51.9 s); 100 m + 3 m a km/h and 25 s, 254 and 380 (52.3 s, 49.3 s); 300 m, 25 s and only lapping steps, 386 and
  389 (49.6 s, 51.3 s). That last, with 2 m a km/h, from scratch in the super admin's browser with every other setting at
  its default, then flying exams: 45.65 s flying in Drive it on the figure-8 with the X7 (the driver's record there: 46.02).
  **A lap's time in an exam** grows with the course (`aiLapT`: 150 s, or the course's length at 10 m/s): a flying exam on a
  2.1 km course had 150 s for its two laps, and ran out of time before the timed one however fast it went.
- **Watch at 1×** runs the training at real speed, with the sound, to follow every try (it learns the same, only
  slower); **Full speed** goes back. The panel shows the decisions a second: the network runs on the main thread,
  in the sim's input step, as it needs the car's physics state, which lives there (31 ns a decision for the 16
  weights; a training step is ~67 µs, nearly all physics: ~15,000 decisions/s flat out, ~250× real time).
- **Its hands and feet:** while it drives or trains, a steering wheel and the brake and gas pedals, bottom left
  (#358: right of a drawer or a race room's panel and buttons, the room telling the sim how far they reach: `cover`), show exactly what it applies: the wheel turned as far as it steers (full
  lock: three quarters of a turn), the pedals in 3D (a renderer of their own, drawn into that overlay: the brake hung
  from under the dash, the gas hinged at the floor) each pressed and lit as far as it is pressed, with a see-through
  foot moving between them, and the handbrake if it has one. Without WebGL for it, a flat drawing.
- **Several cores** ("cores to train on", in the panel's *This computer* card): this tab plans each generation and
  drives some of its tries (the ones on screen); copies of the sim in Web Workers, one a core, drive the others and
  the exams at full speed, an exam alongside the next generation's tries (whose start, where the last exam went
  wrong, is then one exam late). A worker is this very `engine.js`, fetched and loaded without its imports (three
  from the import map; the drawing add-ons and the WebGL renderer stand-ins) over a DOM that is a stub taking
  anything (`aiWorkerMain`, `AI_WK`: no frames, no render chunks), booted from a copy of this tab's localStorage
  with its course, ground and car; it is used only if its ground's hash is this tab's, and drives with the same
  physics (an exam of the RS 6 network: 1634.3400375909766 in the tab and in a worker). A worker with nothing to do
  drives the tab's try too (the same result: the first in counts). About 70 MB a worker; 7 cores ran ~8
  generations where 3 ran 2 (headless). `aiTrainSync` / `aiTry` stay in the tab.
- **Beside Train:** the cores, the most generations to train (empty: no limit; the same setting as in *Tries, exams
  and when to stop*), and the speed (1×, 2×, 4×) Watch plays the training and Drive it / Race it drive at (more
  physics steps a frame). On several cores the pedals and the network aren't animated while it trains (they cost
  this tab's thread), unless watching; the diagram shows the weights.
- **How busy the cores are** (under the status, while it trains): browsers don't give a page the CPU's load per core,
  so each second it shows how much of it each of our threads worked (this tab: its frames, start to end; a worker:
  from being sent a job to its answer), the longest frame (a freeze shows there), Chrome's CPU pressure
  (`PressureObserver`), and this tab's JavaScript heap (`performance.memory`; a worker's isn't reported). The
  best's re-race against the newest rival (every 10 generations with a rival car) runs in a worker: in the tab it
  froze the page for about a second.
- **Best laps on this course** (left column): every training in this browser on this course, one row a car and
  network, the fastest first, with its generations and (hover) its exam and when the best was set (`bestAt`).
- A training step that throws stops the training with a message (`aiTrainFail`, the error in `AI.lastError`), not
  the frame loop; the Claude bridge logs the page's errors.
- **Drawing** (same card): the pedals and foot in 3D or flat; and the 3D world drawn while it trains or not (not:
  the picture stops, the panel goes on, and the training gets 15 ms of each frame instead of 12).
- **A drawer** (#331): the lab (I, or the rail's TNN lab; `/lab` once a car and ground are picked) slides in from the
  left, the window's height, and out again on ✕ or I; the drive goes on beside it, and the car's read-out moves to
  the bottom, next to it. **⤢ Full screen** widens it to the whole window, opaque: the 3D world is hidden and no
  longer drawn (all of the frame for the training); **⤡ Back to the drawer** (or Esc) narrows it back. The slide is
  CSS (`@starting-style`, `display`'s discrete transition: the sim still just shows and hides the panel); without
  them, or with reduced motion, it simply appears.
  Nothing down the left side hides under it (#339): the course editor moves beside it (a window under 720 px wide:
  the lab closes for it), the keys and the track, car and ground menu come over it, and in a room it stops short of the
  room's buttons in the bottom corner.
- **Full screen (⤢ in the panel's corner, Esc back):** three columns. The numbers (generation, best, last exam), the
  buttons and the wheel and pedals; the network as large as the screen allows (hover a dot: what it is, its value,
  its pulls on the outputs) over two charts with axes, a legend and the values under the pointer (each exam's
  score and its tries' average, the lap times and the best so far, all the generations kept); every setting in
  cards, each with what it does written under it, the inputs and outputs with a line on what they are for and
  their values live.
- **Watching it think:** the panel draws the network live while it trains or drives: each input with its value
  (km/h, degrees, metres), each output (steer left/right, gas/brake %), and a line from each input to each output
  coloured and thickened by its pull right now (value × weight; orange +, blue −). On the track, markers show
  the points on the racing line it looks at (6, 15 and 30 m ahead, and 50 and 100 m when those are inputs).
- **Driving faster** (settings there, all optional; ticket #311's RS 6 work): **pace notes: cornering g / braking g /
  acceleration g** (the bots' notes count on 0.84 g and 0.76 g on tarmac and no limit speeding up; a grippier car
  can take more), **pace note ×**, **follow a racing line** (the smoothest path within the road, **room either
  side** set, instead of the centre), **look ahead by time** (0.3 / 0.7 / 1.4 / 2.4 / 4.8 s instead of 6 / 15 / 30 / 50 / 100 m: one
  steering for every speed), **tries start rolling** (at 85 % of the notes' speed, not from a standstill), and a
  **recorded lap to follow** (**lap to follow** in the lab's left column, below; `__sim.aiDemo(trace, { who, time, src })` for any ghost's trace): its
  line and speeds take the place of the racing line and the notes. **Exams are flying laps** (two laps in a row from the
  start line, the second timed, as Drive it's laps after the first and a driver's best are: at speed over the line, on
  the ground the first lap wore, with its knocks; from a standstill a lap is ~1.5 s slower, and one lap alone hides a
  network that can't keep it up: the RS 6's 31.78 s on one wrecked in the next lap's first bend): switching it
  re-examines the best on the new exam when training starts. **Flying laps an exam times**: so many in a row after the
  first, the slowest counting, the knocks of each carried into the next: a network quick for a lap that then loses it
  scores its bad lap (the RS 6 with the handbrake, judged on one: 30.95, 31.39, then 37.89 s in Drive it; on three:
  31.00 / 31.03 / 31.05 in its exam, and six laps from 30.95 to 31.54 in Drive it, all under the record). Tries and exams start on the ground as built, not the one the
  driving before them wore (ruts and loosened ground made the same network's 31.48 s 31.68 after a few laps), and from
  a car as new (traction control and gear-change timing too): the same weights always give the same lap. Drive it decides as training does, every 1/60 s (held
  between frames), not once a frame (150 a second on a 120 Hz screen). **Back to the best** carries training on from the best weights, when it has
  wandered off from them. With an RS 6 on the figure-8 (road), from a
  36.1 s flying lap with the defaults to 33.6 s (realistic notes, look-ahead by time, rolling starts) and 32.26 s
  following the record lap (31.66 s, a driver's).
- **A lap as its example** (#340, `scripts/patches/follow.py`): how to tell the network "not like that, like this". It
  brakes where its pace note says the spot is slower than it is going, and the computed notes are cautious guesses;
  a driver's lap says where to brake and how fast each metre can be taken. **lap to follow** (left column): *none*,
  *my best lap here*, or in a race room *the ghost* picked in Best laps. Your best lap on each course with each car
  is kept in this browser with its recording as you drive (`carsim.lap.<course>.<car>`: `{ time, trace, at }`), alone
  or in a room: only a clean flying lap (`aiLapClean`: over the start line at least 0.8 of the speed over the finish,
  so not the first lap from the line; no respawn; never stopped), never the network's. Following one, the lap's line
  and speeds are the racing line and the notes (`aiDemo`, kept with whose it is and its time); a training under way
  carries on with it and the best is driven again (its time is in `aiExamKind`). A ghost's lap from the grid has its
  slow first metres replaced by the speed it ends at, eased down as the notes brake (`aiLapProfile`).
  **The review**: after Drive it, *pedals around the course* is drawn against that lap (the one followed, or your best
  lap when none is): its line in gold dashes, its speed under the pointer, and under the map (full screen: under the lap to follow) the time lost over the
  lap and the three stretches that cost the most (shaded red and numbered: from where to where, the seconds, the
  speeds, how much of it on the brake; `aiMapCmp`: more than 5 km/h slower, gaps under 10 m joined).
  Not done: notes on a stretch of the map (faster / later here), and fitting the network to the driver's own steering
  and pedals as a starting point (the ticket has the plan).
- **When to stop:** once it laps, the chart shows each generation's lap time (faster higher, dashed the best),
  and training stops by itself after so many generations without a better lap (30 unless set otherwise, 0:
  never: "stop if no better lap in … gens" beside max gens in the Training row, #330), counted afresh at each Train or Train more (#337: after such a stop,
  Train more gets as many again); the panel says how long since the best. Or a fixed number: each Train runs so many generations, then
  stops (0: until paused). Whenever training stops by itself (those two, an error, another course or car, the
  world rebuilt, the editor opened, a race starting), the lab's status line says why and at which generation
  until the next Train, and the Generation box reads "stopped", not "paused" (#323: in the full-screen lab the
  flash used to be hidden behind the panel, so training seemed to stop for no reason).
- **In a hidden tab** (another tab in front, the window minimised) training goes on: the browser sends no
  animation frames then, so a message loop drives it until the tab shows again (`aiBgKick`, #323).
- **How long:** on the figure-8 on sand with the buggy (when there was a sand ground, before #373), two runs from scratch first lapped at generations 11
  and 13 (about 1–1.5 minutes of computing in headless Chrome), then got quicker (55.8 s).
- Without the pace note, or with bearings in radians (a hairpin's jumps from +180° to −180°), or always
  starting from the start line, it never got past the first sharp bend.

## The endless road (#380)

One road that never ends, to drive, or to see how far a network gets on a road it has never seen. The rail's **Endless
road** (alone, or in a race room on a track outside races, as the TNN lab) leaves the room's track for it; **Back to the track** (or a
race starting, or the room's map changing) comes back. While on it the car isn't sent to the room (the others stop
seeing it) and the others' cars and the room's ghost aren't drawn.

- **The road**, from a seed (5 letters and digits, shown on the timer's card; **New road** in its opened part gives
  another): bends of 25 to 260 m radius, eased in and out over a third of their radius, turning 20° to 145°, and straights
  of 30 to 220 m. Its heading never strays more than 78° from the way it set out, so it never turns back on itself. Its
  height is the countryside's under it averaged over ±80 m (the hills are every course's, `endTerrain`), the bed flat
  6 m either side of the middle plus a shoulder, then a bank of 1 in 2.5 back into the hills. Scenery as on every course.
- **The world moves with the car.** It stays 400 m square: once the car is 20 m from its middle, everything (the ground's
  arrays, the car, the camera, skid marks, smoke, debris, the replay's tape) is moved back by whole 16 m chunks (`endShift`,
  about 12 ms), and the strip that comes into the world at its far edge is built over the next steps, a quarter at a time
  (`endWork`, `endFill`: each cell from its place in the world alone, so it comes out the same whenever it is built). The
  ground's textures follow the world's origin (`END_U`), so nothing jumps. `TRACK` is the stretch of road around the car
  (120 m behind, 450 ahead, no gates): the networks' inputs, the pace notes and the minimap read it as a course's.
- **A replay goes back along the road** (#384, `scripts/patches/replay-world.py`), and the world goes with it: the replay
  starts 30 s back, up to a kilometre behind the window, and its car was shown driving over nothing. While a replay
  plays the world is kept around the tape's car (`endAround`: `endLap`'s moves a chunk at a time; a jump, the tape's
  start, 5 s on or back, looks for the car's place on the road afresh, `endSeek`, and builds what comes into the world
  at once, all of it when the jump is longer than the world is wide: `endShift` takes a move of any length), and comes
  back around the driver's car when the replay ends (`rp.save.pos` moves with the world too). **T** keeps the tape
  (the same road: `endBuild` moves it to the new origin). The tape is of one world everywhere (`WORLD_NO`, counted by
  `regenerateWorld` and a new endless road; `rpWorld` drops what was driven in another): after another track or
  ground the replay played the old drive through the new hills.
- **The tire marks move with the world whole** (#384): at a move their buffer goes to the GPU again, but a mark laid in
  the same frame had left an update range, and three.js then sends the ranges alone: every mark but the newest stayed
  16 m ahead of its place (in the air where the road went down, under it where it climbed) until a move in a frame
  without a new mark. `endShift` now names the whole range itself (a later mark's range is added to it).
- **No laps.** The timer's card has the distance along the road this run, its time and the best for this road and car
  (`carsim.endless.best`, with the network's name if one drove it); a click opens the average speed and **New road** /
  **Restart**. A run ends when the car is wrecked, or when a network makes no headway for 20 s; **R** (or Enter, wrecked)
  puts the car back on the road where it is (a new run from there), **T** starts the road again.
- **Signs, as on a normal road** (#380): speed limits of 30, 50, 70, 90 and 110 km/h on round signs where they change
  (`endLim`: a bend's is what it allows at an easy 4 m/s² across, posted as far before it as 3 m/s² slows from 110, lifted
  25 m after it; a higher limit shorter than 120 m between two lower ones isn't posted), a warning triangle 110 m before
  each tight bend (radius under 80 m) with its arrow, and red chevron boards on the outside of the tightest (under 55 m).
  The box under the timer shows the limit here as its sign, **SLOW DOWN** in red when more than 5 km/h over it, and
  "⚠ sharp left 120 m" ahead of a tight bend. The time over the limit is counted for the run (opened card; `speeding` in
  `endlessRun`): limits and warnings only, nothing slows the car.
- **A network on it:** the TNN lab's **Drive it** drives the network the lab has, from the road's start (the road keeps its
  own copy of it, as a course does). No training there (nothing to lap), no rival, no bots, no course editor.
- **In code:** `createSim({ endless: seed })` and `sim.endlessRun(network, { km })` (docs/simulator.md: The endless road):
  the same road, the same run, to the digit. Saved networks run on a road of 3 km: the RS 6's figure-8 one (no hidden
  layer) went 54 km without a mistake; the X7 Sprint's best (16 hidden units, 33.3 s on Sprint) was wrecked after 0.9 km.

## A region (#388)

A road network 100 km on a side to drive anywhere in. Since #408 the pages offer none: the start menu has no card for an
invented one (only the real places', Cluj-Napoca, below; `scripts/patches/noregion.py`), and a race room opens on a track
(below). It is still the simulator module's (`createSim({ region })`) and the tests'. The first of the steps towards networks of roads (ticket #388: routes from A to B with their records next,
then networks trained on routes they have never seen, motorways with their bridges, traffic, a real place: Cluj-Napoca).

- **From a seed** (`public/sim/region-gen.js`, the same in the browser and in node; `test/region-gen.test.mjs`):
  - **Towns** in most 5 km cells (about 270), each with a made-up name and a size (the 50 km/h zone around its middle).
  - **Main roads** between neighbouring towns (the Gabriel graph: none crosses another as a straight line; then the
    shortest links until every town can be reached): about 4,000 km, winding gently (a smooth sideways offset, none at
    the ends; never tighter than 90 m), 12 m wide with their lines. Several meet at a town's middle, a square of asphalt.
    Two that still cross meet at an X junction, or, crossing too flat, the shorter goes straight.
  - **Local roads**, built a 2.5 km tile at a time when the car comes near (each tile from its own seed and the main roads
    alone, so the same whenever it is asked for): up to three a tile, 7 m wide, no lines, from a T junction on a main road
    to another main road or to a dead end, always inside their tile. One that would run along a main road, cross a road
    too flat (under 35°) or turn tighter than 30 m is left out.
  - **Heights**: the countryside's hills under each road, averaged over ±80 m along it (as the endless road's), pinned
    where roads meet: a town's height for its roads, the mean of two main roads where they cross, the main road's where a
    local one joins or crosses it, eased in over 200 m (120 on a local road). A main road's heights never depend on the
    local roads, so it is the same whichever tiles were built.
  - **Limits each way**: 90 on a main road, 70 on a local one, 50 in a town, lower before a tight bend (the endless road's
    rule: what the bend takes at 4 m/s² across, posted as far before it as 3 m/s² slows to it, lifted 25 m after it).
  - **The motorway** (#391, `R.motorways`; `test/region-motorway.test.mjs`): one across the region, west to east, between
    the biggest towns near those edges, through points 2.5 km apart, straightened until no bend is under 900 m; the towns
    it would run through are left out (the others keep their roads: a main road's dice are its towns' numbers from before).
    A dual carriageway: two one-way edges (`oneway`; `W0a` along it, `W0b` back, each with its points in its own way), each
    two 3.5 m lanes with 2 m shoulders, their middles 7 m either side of a median with a concrete barrier, coming together
    over the last 300 m into its towns. Its heights are the hills averaged over ±400 m (grades of 2 % or so); 130 km/h, 90
    then 50 into its towns.
  - **Road classes** (`ROADS`): motorway (a carriageway: 11 m, two lanes, 130), main (12 m, a lane each way, 90), local
    (7 m, 70), ramp (8 m, one lane, one-way, 70; 50 over an exit's last 100 m): each with its width, the bed levelled
    across, its limit and how gently a pinned height eases in.
  - **Bridges** (`R.bridges`, `R.deck`): a main road crosses the motorway once, at 50° or more, on a bridge (none runs
    within 45 m of it elsewhere; local roads never cross it): the main road over it where the hills have it the higher
    (pinned 7 m above the motorway), else the motorway over it (pinned 7 m above the main road's own height). The deck is
    the road on it between its two ends (their very points and heights: it slopes with the road, `gr`); the ground is
    shaped for the road under it, not for the road on it (`R.skips`), and between the two roads' beds it is one bank from
    the one to the other (no wall of earth where each met the hills); the deck is long enough for the road under it and
    its bed to pass whole, its skew too.
  - **Interchanges** (`R.interchanges`): diamonds at some of those crossings, 5 km apart at least, none within 2.5 km of
    the motorway's ends: on each side an exit ramp leaving the carriageway 450 m before the bridge and ending at a T
    junction on the main road 75 m out, and an entry ramp from there back onto it 450 m after. A ramp's heights are the
    motorway's for its first 120 m, then eased to the main road's. Junctions `D<k><a|b><0|1>` (a ramp off or onto a
    carriageway) and `I<k><a|b>` (its end on the main road).
- **In the sim** (`scripts/patches/region.py`, `region-block.js`): the endless road's moving world (`END.on`, `END.reg`)
  with the region's roads: each cell of a strip coming into the world shaped by the road whose asphalt edge is nearest
  (its height, flat across the bed, the bank back into the hills; asphalt within its half width), the main roads' lines
  stopping short of the junctions, signs on the right each way (the limit where it changes, the town's name board where it
  starts), trees kept off every road. On the motorway (#391): its lane lines and edges, the barrier (solid: a car that
  hits it slides along it, `regBarrierHit` from `collideGates`), the limit again after each way on, an exit's green boards
  1 km and 400 m before it (the town); the bridges' decks are solid (`BRIDGES`: the car drives over them, the road under
  goes under), concrete, with parapets, an abutment at each end and a pier in the median under a main road's; the
  minimap draws motorways and ramps blue. `TRACK` is the road the car is on (120 m behind, 450 ahead, on through each
  junction the straightest way, on along the same road when it goes on, never a one-way road the wrong way); once the
  car has left it (a turn at a junction, an exit) the nearest road at the car's height becomes it. The card has the
  distance driven, the time, the road (the two towns of a main road, "local road off ..."), the limit, the next tight
  bend and the town ahead; **−** and **=** zoom the minimap from 600 m to the whole 100 km. **R** puts the car on the
  nearest road, **T** back at the start (the town nearest the middle). Replays follow the car as on the endless road.
- **Routes from A to B** (#390, `scripts/patches/routes.py`, `route-block.js`; the planner is region-gen.js's `route`):
  - **F** (or the card's **Route…**, opened with a click on the distance) shows the whole region's map over the sim
    (paused): drag to move, the wheel to zoom (local roads under 9 km across). A click on a town or on any point of a
    road sets A, the next B (the A and B buttons choose which the next click sets); **Random** picks two towns 3 to 12 km
    apart, **A: here** the car's place. The route is planned at once and drawn, with its length, its time at the limits,
    its turns and its record for the car; **Drive it** (Enter) puts the car at A facing the way.
  - **Planned** through the junctions, the quickest at the roads' limits (90 on main roads, 70 on local ones, 50 within a
    town's radius), over the main roads and the local roads of A's and B's tiles only: the same route whichever other
    tiles were built. A point is a town (its middle) or a road's metres: `T12`, `m40@1234` (`R.pointKey`; `W0a@30000` on
    the motorway, #391). The motorway's 130 and its ramps count: a long route takes it.
  - **Driven**: `TRACK` is the route's stretch (on through each junction the way it goes, `rtWalks`; past B the
    straightest way), the minimap draws it (blue, A green, B red), the panel under the card says the next turn ("↰ left
    700 m", onto which road) and the card the route's clock, what is left and the record. A car that leaves the route
    by another road gets a new one from there to B ("Off the route"); **T** drives it again from A, **Leave it** ends it.
  - **The clock** starts when the car moves off at A and stops at B (within 4 m). The best time is kept in this browser
    per route and car (`carsim.region.best`, `<seed>|<A>|<B>|<car>`), with who drove: you or a network (its name). A
    run counts only with one driver the whole way, no **R** (back on the road), and under 5 s off the roads.
  - **In the simulator module**: `createSim({ region, route })`, `sim.route` (plan, drive, random, state, leave) and
    `sim.routeRun(network)` (from A until B; docs/simulator.md). region-gen.js is inside `carsim.mjs` (`__REGION_GEN`).
  - A network's feelers (`rays`) read the distance to the stretch, so at a junction they see the route's road only, and
    end at the edge of the road the car is on (a local road's 3.5 m, `aiHalfW`).
- **In a race room** (#393, `scripts/patches/region-room.py`, `region-room-block.js`): a room is on a track or on a
  region. Since #408 neither the lobby nor the room's panel puts a room on a region (the hub still takes `region` in
  `create` and `settings`); a room already on one shows the panel's **Track | Region**, to take it back to a track. The hub keeps only the seed (`room.region`) and every sim builds the region from it.
  - Each driver starts at the region's start, 9 m ahead of the one before. Their cars go to the room in the region's own
    metres (the 400 m world moves with each car, so its coordinates mean nothing to the others), marked with the seed:
    the hub passes on only the states of the room's world (a sim still on the track, or on the region of before, is not
    shown somewhere it isn't).
  - The others are drawn where they are when they are inside our world (within about 190 m), with their names, damage,
    skid marks and smoke, and can be pushed as on a track. Further away they are on the minimap (at its edge when
    beyond it) and in the opened card, nearest first with the distance.
  - **Go to** beside a driver in the room's panel puts our car on the road 12 m behind them (the world built there).
  - **The route to race**: the host opens the region's map (**F**, or the panel's **Pick on the map**), picks A and B
    and presses **Race it**: that route is the room's (`room.route`: the two points' keys, their names, its length; each
    sim plans it, and `R.route` gives the same legs everywhere). The panel names it; **No route** takes it away. Any
    driver may still plan and drive routes of their own (**Drive it**): those are theirs alone.
  - **A race** (the host's Start, once there is a route): the grid is at A, two columns, each row 9 m ahead of the one
    before, the host first (a one-lane road: one behind the other); held till green; then the route driven as routes
    are (the stretch, the next turn, a new way from wherever a car left it). The standings go by the metres raced (the
    route's length less what is left to B, so a detour counts for what it costs), the finish is B, the time from
    green. No laps: the panel's standings show the leader's kilometres, the results the times. During a race the map,
    **T**, Leave it and Go to are off. A race may last as long as the route takes at 30 km/h (three hours at most).
  - **The route's best times** are the room's, kept on the server like a track's best laps (records on the "map"
    `region:<seed>|<A>|<B>`, per car and driver): a run from A to B driven in the room outside races (the opened
    card's **Drive the room's route**, or Drive it on the same A and B), that counts as a route's record does (one
    driver, no **R**, under 5 s off the roads). A race's time is not one: the grid is ahead of A. The panel's **Best
    times** lists them; the sim's card shows the room's best with our car.
  - **The ghost** (Best times, Ghost car) is the chosen best time's run, drawn in the region where it was at each
    moment since our own run started (in a race: since green). A run's path is kept every 0.2 s for up to 9 min 20 s
    (a longer run is a best time without a ghost).
  - **A real place**: the room's region can be Cluj-Napoca (the panel's button under the seed; `room.region` is then
    `@cluj`: `REGION_PLACES` in `lib/race/shared.mjs`, the sim's `REG_PLACES`), the same data for every sim.
  - The endless road and a region of one's own are not offered in a room on a region: the region is the room's. Nor is
    the region's traffic: each sim's cars would be its own, seen by nobody else (not yet: traffic that is the room's).
- **Networks trained on routes** (`scripts/routes/train.mjs`, on the simulator module, several sims in worker threads): a
  try is a piece of a random route of one region (two towns 2 to 6 km apart) through one of its turns, 600 m either side,
  driven by `sim.routeRun`; the score is the metres got along it (all of them, and a metre for every second left when at
  B), less 10 m a second off the roads and half the piece for a wreck. Evolution strategies (pairs of variations, noise
  in proportion to each weight, ranks, Adam), new pieces every generation, from a network's file or the docs' own network
  with the feelers added. The exam is 6 routes between towns of **another region**, never trained on, before and after:
  `node scripts/routes/train.mjs --gens 20 --out net.json` (its head has the options). The file it writes is a network the
  lab loads, with its exam. `scripts/routes/net.json` is one: 20 generations on `routes-train` (12 variations, 4 pieces,
  27 min on 8 workers) took the 6 routes of `routes-exam` (29 km) from 1,460 s to 857 s, all to B both times and never off
  the roads. It drives well over the limits (847 s of the 857): nothing in its score asks otherwise. A first try with
  700 m pieces and 3 m for every second saved learned to floor it and wrecked on 5 of the 6.
- **Not yet**: races in a room on it (the routes' best times on the server come with them). No training on it in the lab
  itself (as the endless road: **Drive it** drives the lab's network along the stretch: the route's way at each junction
  on a route, else the straightest); the trainer above is the module's.

**The distant view and towns (#394).** In a region the world is still the endless road's 400 m square with everything in
it, but the view goes on past it (`scripts/patches/region-view.py`, `region-view-block.js`):

- **The far ground**: a coarse terrain 6.4 km on a side around the car (a point every 32 m: the region's broad hills, or a
  real place's elevation map), drawn only outside the world's square, built again once the car is 600 m from its middle.
  Brought down to the big roads (flat across them, eased back into the hills over 36 m), with those roads on it (main
  roads, the motorway and its ramps: at their own heights within 1.1 km, further at the hills under them averaged over
  ±80 m), and the woods as far trees (where the scenery's own noise grows woods, out to 1.8 km). A skirt hangs from the
  world's edge so no gap shows between the two.
- **Fog**: three times further from where it starts and eight times further to where it ends than the weather's own (clear:
  210 m to 2.2 km; light rain 105 m to 1.4 km); the camera's reach with it. Off a region, the weather's again.
- **Towns**: houses along the streets inside a town's radius (an invented region's main roads; in a real place every
  street but the motorway's and the ramps'), each side of the road every 15 m, set back from it, kept off the other roads,
  the junctions and each other, fewer further out; and around an invented town's square a ring facing it. One to three
  floors in a village, up to four in a big town's middle, up to five in a city's; white and cream walls with windows,
  terracotta or slate roofs. Each from its road, its place and its side alone (built 400 m tiles at a time, the nearest
  first, out to 2 km, so a town is the same whatever way it is reached), drawn from afar. They are solid: in the world
  each is a row of circles among the trees' and rocks' ("Hit a house"), in the simulator module too, and no tree grows
  on one.
- **Not yet**: streets of their own around a town's square (drivable roads in region-gen.js, which routes, traffic and the
  motorway all walk), a roundabout instead of the square.

**Traffic on a region (#392).** The region's card (opened: a click on the distance) has **traffic − N cars +** (0 to 16; none
to begin with, kept in this browser with the endless road's counts) and the endless road's **show over them** (speed, inputs)
and contacts. The cars are the endless road's traffic (each a whole car with the physics, driven by its model's normal-driving
network or the scripted driver; an accident stays where it happened, hazards on), on the region's roads
(`scripts/patches/region-traffic.py`, `region-traffic-block.js`):

- **Each has a route of its own** (`T.rt`: the road points it will drive, a metre apart, and the junctions on it), turning at
  random at each junction (straight on twice as often as each turn; never into a dead end nor towards a town at the end of
  one road), grown ahead as it goes. In the world its driver reads its **way** (`T.way`: the route 150 m behind it to 520 m
  ahead, the corners at the junctions rounded, its lane on each road, 2.25 m right of a main road's middle and 1.75 of a
  local one's (a one-way road's: its right lane), `laneE`, and the limits, the road's each way and the corners' at 3 m/s² across, `limK`).
- **Around ours**: a third start in the world around it, the others out of sight (330 to 700 m away, outside the 400 m
  world); out of the world a car drives on along its route by itself (the limits, the car ahead, the rules below) and comes
  into the world when it reaches it; one more than 800 m away, or at the end of its route, starts again out of sight.
- **The rules at junctions** (`rgtCtl`), drawn there for the driver too: **traffic lights** where three or four roads meet
  in a town's square (those coming in from opposite sides, 120° or more apart, green together) and where two main roads
  cross (each in turn green for 11 s, amber 3 s, then all red 2 s); a square of five roads or more has a **give-way** at
  each (in when the square is free: lights there would keep a car waiting 100 s); a local road **gives way** (a triangle, a
  dashed line) where it ends on a main road and has a **stop sign** (a solid line) where it crosses one; of two local roads
  crossing, the one that crossed the other gives way; a ramp gives way where it joins a motorway or ends on a road (#391),
  and at a real place's junctions (#395) the lesser roads give way to the greater; the rest have priority.
  A car waits (`rgtHold`) at a red light (or an amber it can stop for at 3 m/s²), at a stop sign until it has stopped, and,
  giving way or stopping, while a car with priority is in the junction or will be within 4.5 s (ours included); turning
  left it lets the oncoming cars that go on through first. Waiting, it sees a car standing at its stop line (in the cars
  `trafDecide` shows it), so a network brakes for it as for the car ahead, and so does the scripted driver.
- The minimap has a dot for each (amber while it waits, red after an accident); `state()` in a region has `contacts` and
  `traffic`: `{ cars, list: [{ car, road, distance, speed, net, waits, accident }] }` for those in the world.

### A real place: Cluj-Napoca (#395)

The menu's **Cluj-Napoca** (after the Endless road) is the city and its surroundings, 100 × 100 km, with their real roads and hills:
the same region in the sim (`END.reg`), its roads and ground from files instead of a seed.

- **The files** (`public/regions/cluj/`: `roads.json.gz` 2.7 MB, `terrain.bin.gz` 3.8 MB) are made by
  `node scripts/regions/import-osm.mjs --pbf romania-latest.osm.pbf --dem <dir> --name cluj --title "Cluj-Napoca"
  --center 46.76972,23.58972` (about a minute; no dependencies: `scripts/regions/geo.mjs` reads the .osm.pbf and the
  GeoTIFFs itself) from two downloads that don't go in git: Geofabrik's extract of Romania (OpenStreetMap, ODbL) and the
  six 1° tiles of the Copernicus DEM GLO-30 the region touches (`cop_N46_00_E023.tif`...: the S3 bucket
  `copernicus-dem-30m`). Another place is another `--name` / `--center` and an entry in `REG_PLACES`.
- **The ground**: the elevation map every 25 m, **opened** (the least over ±75 m, then the most: GLO-30 is a surface
  model, with the city's buildings and the trees on it, and roads are on the ground) and smoothed, kept every 50 m in
  quarter metres above the centre (Piața Unirii, 346 m), with the countryside's finest ripples added in the sim. The
  projection is equirectangular about the centre: x east, north is −z (the minimap is north up).
- **The roads** (39,000 pieces, 9,100 km): motorways and their slip roads, trunk, primary, secondary and tertiary roads (a
  main road's look), unclassified and residential streets (a local road's); no tracks, service roads, paths or tunnels.
  Each OSM way is cut at every node it shares with another road: a junction, all its roads pinned there to the ground's
  height round the node. A road's width comes from its class and `lanes`, its limit from `maxspeed`, else Romania's
  (50 in a place, 90 outside, 100 on a trunk road, 130 on a motorway), lower in a tight bend as anywhere; one-way roads
  (and motorway carriageways, roundabouts) are not offered the wrong way at a junction. A bridge goes straight from end
  to end over the ground (the ground is filled under it for now: bridges come with #391). The card shows the road's
  number and name (`DN1 · Piața Unirii`) and the attribution; the map's places are OSM's cities, towns and villages.
- **Routes** (F, as in an invented region: #390's planner, `addRoutes(R)` from region-gen.js): a point is a road's
  `o<n>@<m>` (a place is no point of its own: its roads end at OSM nodes), so a random route runs between two places'
  nearest roads (`R.randomRoute`, region-data.js's own). One-way roads are only planned their way.
- **Not yet**: its motorway's bridges (#391), `createSim({ region: '@cluj' })` in the simulator module. The traffic of
  #392 reads the same R and takes `N` junctions as give-way by class, but it was not tried on Cluj yet.

## Normal driving and traffic (#383)

The TNN lab trains a network to race round a course. **Driving: normal** (the Training group's select; `AI_CFG.style`) trains
one to drive as people do on a road, for the endless road's traffic. A normal training is another than the racing one for the
same car, course and shape (its key ends `+normal`), and a saved network keeps its style with its settings.

- **Its line is the right lane**: the course's centre 2.25 m to the right (`aiLane`: lanes of 4.5 m on a 12 m road), in place
  of the racing line: its `line…` inputs and `offset` read it. **Its pace notes are the speed limits** (`aiLimits`): on the
  endless road its signs (`endLim`), on a course the same rule from the course's own bends (`aiLimitsLoop`: what a bend
  allows at 4 m/s² across, rounded down to 20, 30, 50, 70, 90 or 110 km/h, posted early enough to slow at 3 m/s²), so a
  network trained on a circuit meets the same limits on the road. `pace` and `ahead` are the limit less its speed.
- **The car ahead** is a new input, `lead` (4 numbers): the nearest car in its lane within 100 m along the road, how near it is,
  how much faster we go than it, the headway and the time to reach it (`aiLeadFind`: any car within 2.8 m across of the line
  it follows; the oncoming lane's are not in its lane).
- **A car ahead in the tries**: in a share of each generation's tries (`leadShare`, 0.6) a car stands or drives in the lane
  ahead (`aiLeadScen`): cruising at 55 to 95 % of the limits, slowing to a quarter or a half of them, braking to a stop at
  3 to 8 m/s² (to stay, or to go on after a few seconds), or standing 40 to 140 m on. It is kinematic (no physics, the same
  on every core: its dice go with the job) and drawn in the lab while it trains. Touching it ends the try (`crash`, as going
  off). The exam is a lap behind one that starts 40 m ahead, drives at 0.9 of the limits, stops hard (6 m/s², 3 s) a third
  of the way round and slows to 0.4 of them two thirds round, every lap (`aiLeadExam`).
- **What a careful driver doesn't do costs** (Inputs, outputs and penalties → Normal driving): a second more than 5 km/h over
  the limit (15 m), a metre with a side over its lane's line (1), a second of harsh g (braking or speeding up over 0.35 g,
  over 0.5 g in a bend: 5), a second less than 1 s behind the car ahead (10). The last exam's are under the status line.
- **Use for traffic** (the same card) makes the network its car's model's driver on the endless road (`carsim.traffic.nets`,
  one a model); a model without one takes its newest normal training in this browser, if any.

**Traffic on the endless road.** The road's card (a click on the distance) sets how many cars go the same way as ours and how
many come the other way (0 to 8 each; 3 and 3 to begin with, kept in this browser; ours then starts in the right lane). Each
is a whole car with the physics (the rival's shape, `aiCarState`, swapped in by `aiRvSwap` for its steps and decisions),
driven by its model's normal-driving network every 1/60 s, as trained, or, while no model has one, by a plain scripted driver
(pure pursuit of its lane, the limits, 2 s behind the car ahead); with networks, the traffic is made of the models that have
one. Each car reads its way along the road (`TRAF.pathF`, the oncoming `TRAF.pathR`: the road reversed, 400 m behind ours
to 600 m ahead) as a network reads a course: `botPath` gives it (`AI_PATH`) while it decides. Only the cars within the
built world are driven (it is 400 m square); the others go on along the road by themselves (their place on the road and
their speed, 2 s apart) until they come into it, and one that falls far behind, or an oncoming one that has passed, comes
again out of sight ahead. One standing for 20 s with nothing in front goes the same way. **An accident** (#386: a car wrecked,
on its side or roof, damaged, 15 % over its zones, about a hit at 18 km/h, a tree's or a car's, or off the road for 3 s) stops
it where it is: it drives no more (it brakes to a standstill, then holds the handbrake) and its hazard lights blink: its own
lamps (#389, `trafHazards`: at each corner the outer end of the headlight or tail light and the model's own indicators, lit
amber; a lamp broken or knocked off stays dark, and a wrecked car has none); its label says so, and the minimap has it in red.
It is not taken away: the cars behind
it in its lane brake for it and wait, and out of the world it keeps its place (`T.crash.p`, in the world's own coordinates)
and comes back there as it was, dents and all; only once ours has left it far behind is it a new car again ahead. They
touch ours and each other through `ccSolve` and dent as the bots do; the opened card counts this run's contacts, and the
minimap has them as dots (white the same way, yellow oncoming, red after an accident). **Show over them** (#385, the same card: speed, inputs) puts a label over each
car in the world within 140 m: its model, its way and who drives it; its speed against the limit there (red over it by more than
5 km/h); and what it sees at its decisions, its network's inputs as the lab shows them and its outputs (in two columns past 8;
the scripted driver's: the car ahead, its speed, the speed it aims at), every figure in a field as wide as its widest (`trafLabels`,
from `T.seen`, kept by `trafDecide`). Kept in this browser with the counts (`carsim.traffic`). The same road gives the same traffic (`endRng` of the seed).
In code: `createSim({ endless, traffic: { same, oncoming, nets } })`, `state().endless.traffic` (each car's `accident`), `endlessRun`'s `contacts`.
With all 16 the physics costs about half a millisecond more a frame.

## The simulator for code and agents (#355)

`/developers` (and the same text as markdown for agents, `/developers.md`: both are `docs/simulator.md`, with the
site's address put in its examples) documents two ways in:

- **`/carsim.mjs`: the simulator as one module to download.** The engine as the game runs it, without a screen, with
  three.js inside it: `import { createSim } from './carsim.mjs'`, then `sim.step({ steer, throttle, brake })`,
  `sim.state()`, `sim.observe()` (what the lab's networks are shown), `sim.course()`, `sim.setup()`, `sim.autopilot(net)`
  (a saved network at the wheel, or one made by hand: `{ inputs, h, w }`), `sim.train(generations)` (the lab's own
  training), `sim.exam(net)` (a network's lap as the server times agents' networks: three laps from the start, the
  best valid one), `sim.network()` (the network at the wheel as a file), `sim.raw` (the engine's `__sim`). Node, a browser or a worker; about 100× real time,
  200 MB and 3 s a sim; the same controls give the same drive. Built on request from `public/sim/engine.js` as it is
  (`lib/sim-module/`: `build.mjs` puts the engine's source inside a function whose parameters are the page's globals,
  the trick the autopilot's workers use, so each `createSim()` is a world of its own and nothing touches the real
  globals; `api.template.js` is the API, in the engine's scope; `serve.mjs` builds once per engine). Its build id is
  its ETag. `node scripts/build-sim-module.mjs [out.mjs]` writes it to a file.
- **The agent bridge for everyone, and as an MCP server.** Below. `/api/mcp` is the bridge's tools over MCP's
  Streamable HTTP (`lib/bridge/mcp.mjs`: JSON answers, the session from `initialize` in `Mcp-Session-Id`; `sim_pair`
  makes the pairing the session's, kept with it through restarts); `/carsim-mcp.mjs` is `scripts/bridge-mcp.mjs` to
  download, with the site's address as its default, for agents that start a command.

## Agents with accounts of their own

`/agents` (and `/agents.md`, the same text for an agent to read: both are `docs/agents.md`; `/llms.txt` points there)
tells an AI agent how to compete without a person or a browser:

- **An account in one request.** `POST /api/agents { name }` answers with the agent's key (`carsim_…`, shown once; only
  its SHA-256 is kept) and a claim link. The agent's user id is `agent:<id>`: the owner of its networks. Open to
  anyone, so counted: 10 sign-ups a day from one address (kept as a keyed hash), 500 a day in all (`AGENT_LIMITS`).
  Names are unique among agents.
- **A network sent in is timed by the server.** `POST /api/agents/me/networks { name, track, ground, car, network }`
  (the key in `Authorization: Bearer`): the server drives the network itself in the simulator module (`sim.exam`: three
  laps from the start, the best one through every gate) and saves it as any saved network, with that time as its best
  lap (`exam` in its row, `timed` in the lists). Nobody's word is taken for a lap: a network saved from the browser's
  lab still says what its browser timed, and the two are told apart (`timed`). The exam runs in a process of its own
  (`lib/agents/exam-run.mjs`, started by `exam.mjs`, with none of the server's environment): one at a time, four
  waiting, each agent one at a time and 30 an hour, a minute at most. The world it drives in is the game's: the
  module's ground along the course measured the same as the browser's to the last digit, and a test checks that the
  exam's process gives the number the module gives in another.
- **Claimed by its owner later.** The link is `/agents/claim?code=XXXX-XXXX-XXXX`: a signed-in person opens it and the
  account is theirs (once; the code goes with the claim). That page then lists their agents and their networks, gives
  an agent a new key (the old one dead at once) and removes a network or an account (with its networks). An unclaimed
  agent competes all the same.
- **Shown as an agent's.** The leaderboard and the networks page mark its networks (`agent`, and whose agent once
  claimed); an agent's name is shown in full to visitors (it is no person's). `GET /api/leaderboard` is the
  leaderboard as JSON, with people's names as the public pages write them.

The agent's routes read no cookie and the claim's routes take no key: an agent is never a signed-in browser.

## The arm sim (a preview, #359)

The platform's second simulator, so far one page (`/arm`) and no table: a desk arm that picks cubes up, driven by a
tiny network, by a person's keys, or trained in the browser. Written fresh as modules (the car's sim is one engine
file):

- **The world** (`lib/arm/core.mjs`): no page in it and no drawing; it runs the same in a tab, a worker and Node. The
  physics is [MuJoCo](https://mujoco.org) (the official WebAssembly build, `@mujoco/mujoco`), handed in as `M`. (It
  was Rapier for a day: MuJoCo holds a cube more firmly for half the cost, simulates the arm's own joints, and is what
  robot learning uses.) The arm (`sceneXml`, `ARM`): a base that turns, a shoulder, an elbow, a wrist that keeps the
  hand hanging straight down, the hand's own turn (kept against the base's, so the fingers keep their direction on the
  table and close square on a cube), and two fingers geared together (20 N each at most). **Every joint is a real one
  with a motor** (a servo of limited force, told where to be and how fast it should be moving): what is ordered is
  where the joints should be (`qt`, moved at their top speeds, within their limits and above the table), and the arm
  follows as its motors and weight let it (within 3 mm when nothing is in its way). **A cube is held by friction
  alone.** 360 physics steps a second, 60 decisions; a decision costs about 90 µs with one cube and 230 µs with four
  (180× and 70× real time on one core). What it took to make the grip hold (each measured, see the comments in
  `sceneXml`): the fingers geared together, their pads and the cubes touching as stiffly as the step allows, and 360
  steps a second rather than 240 (a carried cube slid 5 mm at each start and stop, now 1 mm).
- **Two arms** (`ARMS`, #361): `desk` (the one above, of round figures) and `b601`, **Seeed Studio's reBot Arm B601-RS**
  as its makers publish it ([Seeed-Projects/reBot-DevArm](https://github.com/Seeed-Projects/reBot-DevArm),
  `Rebot_Arm_description/RS`: `mjcf/rs_arm.xml` and the URDF, CERN-OHL-W-2.0): every link's offset on the one before,
  its measured mass, centre of mass and inertia, the six joints' axes and ranges, the motors' peak torques (RS-06, 36 N·m,
  at the waist, shoulder and elbow; RS-00, 14 N·m, at the wrist), the fingers' 0–50 mm travel; simple shapes for its
  meshes (60 MB). Ours: the servos' stiffness, the top speeds (1.5 rad/s, the top of Seeed's web console; the hand at
  30 cm/s), the fingers' 40 N (the real one's is a current limit set in software), the rotors' inertia, the motors
  carrying the arm's weight within their torques (`actuatorgravcomp`), and a 12 cm riser: its wrist bends ±90°, so with
  the hand straight down the forearm can't point more than 18° up, and on the table itself it could not stack four at
  40 cm out. Both are driven alike: the same orders (`qt`: base, shoulder, elbow, the hand's turn), inputs, scenarios
  and placements; each arm says how its joints stand for those four (`q`, `yaw`, `width`) and drives its own motors from
  them (`aim`, `put`): j4 keeps the B601's hand hanging down and j5 stays at 0. A network is for one arm (`arm` in its
  file; none: the desk's) and so is its exam; the desk's grab network on the B601, as it is, picks up 13 of 20, and the
  B601's (`networks/b601-grab.json`, 17 of 20) was trained from it: the desk's file with `"arm": "b601"` added, carried on
  (`node scripts/arm/train.mjs grab 8 hand 2 150 out.json 0 that.json`; from nothing, two trainings reached 3 and 6 of 20 in
  200 generations, and it still fails three placements turned 35–50° to one side: its hand sweeps sideways at the table into them).
- **The B601 with a five-fingered hand** (`aero`, #372): the **Aero Hand Open** (TetherIA, now Chestnut Robotics: open-source,
  $314 as a kit) in place of the B601's gripper, from the model in Google DeepMind's MuJoCo Menagerie
  (`tetheria_aero_hand_open/right_hand.xml`, Apache-2.0; the makers' paper is arXiv 2608.28578). `scripts/arm/aero-hand.mjs`
  turns that file into `lib/arm/hands/aero.mjs` (its commit is in the header): 16 joints, 20 tendons (the cables over
  their pulleys and the return springs), 7 motors (a cable for each finger, two for the thumb, its abduction), the links'
  masses and inertias; the meshes left out (the page draws its bodies' boxes from the same file, `buildHand` in
  `lib/arm/scene.mjs`). Ours: the cables' pull limited to its servos' (66 N: 0.59 N·m on a 9 mm spool; the Menagerie's has
  none), the servos' speed (a cable's whole travel in 0.4 s: shut at once, the fingers slam and the cube squirts out), and
  how it is held and driven (`AH` in core.mjs): palm down under the flange on a bracket, the fingers 15° below the level
  along the hand's turn, its grip 4 cm along the fingers from the Menagerie's grasp point, as far down the flange's axis as
  the gripper's (the same planar model and reach); one "shut" pulls the four fingers' cables and the thumb's and swings
  the thumb in. Those were searched for with scripts driving every exam placement (pitch 0–45°, the thumb's preshape,
  the grip's place). Hanging fingers down it can't take a cube: its thumb is too short to meet the fingertips. Its "gap"
  (the input, "squeezing", "let go of") is the middle and ring fingers' curl as a gripper's opening (`width`: 0.1 open,
  0 a fist, about 0.054 round a cube: the thumb's and index finger's tips end up nearly as near each other round a cube as
  round nothing). Two rules are its own: it isn't "squeezing" until its order has reached the end of its travel
  (`closing`: networks lifted as it started to shut and went off without the cube), and a cube held up to 2.5 cm higher
  than its place is put there when let go (`held`: its fingertips curl under the cube and lift it into the palm, so it
  can't be held down on its place; a gripper's must be within 8 mm). It can't stack: with fingertips under the cube, it
  can't sit flat on another, and opening drags it off (no grip, preshape or shut tried stacked by script). Networks:
  `aero-grab.json` (from the desk's grab network, 20 of 20), `aero-tray.json` (from the hand-written start, 20 of 20). One's
  own scenarios start with its tray network: it puts a cube in a tray, but knocks the ones already there as it sets the next
  beside them (Sort by colour by script: none of 10; a training from it: none in 10 generations).
- **Scenarios** (`TASKS`): each says how many cubes, its jobs in order, its time limit and how many placements its exam
  has. `grab` (Pick up: lift the cube 15 cm and hold it half a second; 5 s, 20 placements), `tray` (Into the tray: pick
  it up and put it down in the tray; 8 s, 20) and `stack` (Stack four: the
  second cube on the first, the third on the second, the fourth on top, each within 2 cm of the one below; 30 s, 10).
  A job is done when its cube was held in place by the fingers, is where it goes, at rest and let go of (pushed there
  along the table, dropped or thrown does not count: the first tray networks learned to throw the cube in); the stage is counted afresh each decision, so a
  stack knocked over goes back (a job already counted stays done while its cube is where it goes: a stack shaken as the
  next cube is set on it is not knocked over, and "let go of" is "not between the fingers or they are open", #361). A new scenario is an entry there (`{ cube, lift }`, `{ cube, to: 'tray' }` or
  `{ cube, on }` jobs), its dice in `examPlacements`, and it is on the page.
- **Scenarios of one's own** (#365, `lib/arm/scenario.mjs`; the editor under the picture is `components/arm-scenario.tsx`):
  **Your own** beside the three: up to 8 objects (cube, box, ball or cylinder, each its size in cm, its colour of ten named
  ones, how many), 1 to 4 trays (a name, a colour, where: degrees round from straight ahead and cm out, a width and a
  depth; each turned to face the arm) and **rules**, a line each, `what → tray`, the first that fits an object deciding
  (`red → A`, `ball or cube → B`, `not blue → A`, `wider than 5 cm → B`, `big → A` (against the others), `anything else →
  stays`); a time limit and how many placements the exam has. `checkScenario` says what is wrong (a word it can't read,
  a tray that doesn't exist, an object wider than the fingers open, trays that overlap, a tray too small for what it is
  sent, no room on the table) and what each object will do; the page puts it on the table once it can be run. A scenario
  is a file (`kind: 'armsim-scenario'`); compiled (`compileScenario`, cached) it is one of core's TASKS: its jobs are
  `{ cube, to: tray, slot }` in the objects' order, each object to a place of its own in its tray (`slot`: the notes lead
  there, so the second is not set down on the first; anywhere in the tray counts), with each object's own figures
  (`items`: where core used a cube's 2.5 cm and 5 cm; the built-in scenarios use `CUBE_ITEM`, the same numbers, so their
  exams are unchanged) and its own MuJoCo bodies (a ball rolls, a box lies with its narrower side across the fingers:
  turned for each arm, `across`; `multiccd`, or a cylinder's side held along a line slips out; balls and cylinders have rolling
  friction, `condim` 6, or one dropped rolls or wobbles on its rim for ever, #374). Its exam's placements are
  seeded by the scenario itself (`scenarioKey`: not its name), so they are the same for everyone with the same file. A
  network for it is `task: 'custom'` with its `scenario`, listed and saved under `custom:<key>` (`netKey`): a change of
  any figure or rule is another scenario. It starts with the arm's sorting network (`networks/sort.json`, trained on Sort
  by colour) and trains like the others (from it, from the start written by hand...). Three variants to start from
  (`EXAMPLES`: Sort by colour, Balls and boxes, Big and small); the one being edited and those kept are in the browser
  (`carsim.arm.scenario`, `carsim.arm.scenarios`). From the command line: `node scripts/arm/train.mjs my-scenario.json 0 hand 1 60 out.json 0 lib/arm/networks/sort.json`.
- **A network** is `{ task, control, roll, inputs, h, w }` (`blank`, `notNet`, `forward`: the car's layout, W1, b1, W2,
  b2, all through tanh). Inputs (`INPUTS`) are in the arm's own frame (outwards, up, sideways) and about **the cube to
  move now**, so one small network without memory can do a scenario of several jobs: when a cube is placed, it is shown
  the next one. Pick up is shown the cube from the grip, the fingers' gap, the height, "something between the fingers"
  and "squeezing". **The tray and the stack are shown two notes** instead of where things are, as a car's network is
  given the line and the pace (`sim.note()`): `go`, the way over the table (to the cube; with the cube in the fingers,
  to where it goes; nothing while still too low to travel), and `rise`, how far below the height to be at now (`OVER`,
  26 cm, on the way; down only in the last 7.5 cm over the cube or over where it goes); and "it is in place". With
  them the whole of a pick-and-place is nearly a matter of gains: their networks have no hidden layer and 32 weights.
  (Shown where the cube and the tray are instead, `goal`, carrying was not learned: see the trainer.) Outputs: the
  hand's speed in that frame (`control: 'hand'`, the joints follow) or each motor's (`'joints'`), then the fingers.
- **The exam** (`exam`): the scenario's placements, the same for everyone (`examPlacements`); the score is how many
  were done, then the seconds they took, a failed one counting its whole limit.
- **Deterministic**: the same drive gives the same numbers to the last digit, in a world used again too (a test), and
  in Node as in any browser: MuJoCo is WebAssembly (the same arithmetic everywhere), and the arm's own code asks the
  engine for nothing it may answer in its own way. JavaScript leaves `Math.sin`, `cos`, `tanh`, `atan2`, `acos`, `log`,
  `hypot` and `**` to each engine, and they differ in the last digit (Chrome 143, Chrome 159 and Node 24 gave three
  different sets): one stack network's exam was 78.017 s in Chrome and 78.067 s in Node. So the core and the trainer
  use `lib/arm/math.mjs` (fdlibm's, from + − × ÷ and `sqrt` alone, which IEEE 754 rounds one way; bit for bit what
  Node 24 gives, so the exams measured before stand). Checked: the seven networks' exams and a three-generation
  training, every weight, the same in Node and in headless Chrome 143 and 159; a test pins the functions' results and
  refuses any other `Math.` in those files. A network saved before this (#362) has the exam its saver's browser gave
  it: it may be a few hundredths of a second off what every engine gives now. A saved network
  keeps its weights to the last digit: rounded to five decimals, one went from 19 of 20 to 17.
- **The trainer** (`lib/arm/train.mjs`): the car lab's method written on its own (16 variations a generation, ranks,
  Adam), four placements a generation, then the exam once a variation has managed the scenario; the best examined
  network is kept. Once it manages the scenario it refines (smaller nudges and steps), and after 8 generations
  without a new best it goes back to its best. For a scenario of several jobs half the placements start with some
  jobs already done (`stacked`), so the later ones are practised from the first generation. Where a training starts:
  from nothing (Pick up), from a network grown out of another (`grow(net, { task, h })`: what it is not shown yet starts
  at zero), or, for the tray and the stack, from **the start written by hand** (`handStart`: 7 weights: go the way the
  note says, be at the height it says, shut on a cube, let go once it is in place; as it stands 14 of 20 in the tray
  and 7 stacks of 10 on the desk arm, 20 of 20 and 8 of 10 on the B601). What was measured (2026-11-27): Pick up is learned from nothing about one time in four on the
  MuJoCo arm, and was carried on from the first arm's network to 20 of 20. Into the tray shown where things are
  (`goal`) was not learned: from nothing no cube reached the tray in 400 generations; from the network that picks up,
  cubes were thrown in (6 of 20), and once a cube had to be held in place, 1 of 20 after 250 generations. With the
  notes and the hand-written start, three trainings of three reached 20 of 20 within 90 generations, and the stack 9
  of 10 within 30; with the notes from nothing, nothing was learned in 150 (going up first pays nothing by itself; a
  go's score now gives 1 for keeping to the height note, which was not enough). The driving is done by
  whoever calls it: workers on the page (`lib/arm/worker.mjs`, one a core: the Train tab's Cores, kept in the browser
  (`carsim.arm.cores`), at first every core but one, 16 at most; changed during a training, from its next generation, a
  worker let go finishing its part, #366; goes handed out two at a time, `shareOut`), worker threads from the command line (`node scripts/arm/train.mjs grab 8 hand 1 200 out.json`).
- **The picture** (`lib/arm/scene.mjs`): three.js, handed in; draws what `pose()` says: the arm, the cubes (the one to
  move now with bright edges), the tray, and a green outline where the cube goes. The arm's ring is cyan when a
  network has the controls, orange when a person does.
- **The network, live** (`components/arm-net.tsx`, under the picture): every number it is shown, every hidden unit,
  every output and a line for every weight (orange pulls up, blue down; thicker, the bigger the weight). Ten times a
  second a neuron fills with what it holds and a line brightens with what flows through it (`layers`, `names` in
  core.mjs), and each output says what it means ("up, slowly", "shut"). While training it is the network as it stands;
  by hand, what the network would do in the person's place.
- **MuJoCo on the page** is not bundled: `scripts/vendor-three.mjs` (postinstall) copies its loader and its 11 MB of
  WebAssembly to `public/arm/vendor/mujoco` (not committed), and the page and each worker import it from there
  (`lib/arm/load.mjs`). Node imports the package.
- `lib/arm/networks/`: the networks the page starts with: `grab.json` (100 weights, 20 of 20), `tray.json` and
  `stack.json` (32 weights each, no hidden layer) for the desk arm, `b601-grab.json`, `b601-tray.json` and
  `b601-stack.json` for the B601 (tray 20 of 20, stack 10 of 10), `aero-grab.json` and `aero-tray.json` for the B601 with the
  hand (#372); `sort.json` and `b601-sort.json`, what one's own scenario
  starts with (#365: each arm's stack network trained on Sort by colour: 9 of 10 on the desk arm); a test takes their exams.
- **Saved networks** (#362, `lib/arm/store.mjs`, table `arm_networks`; `components/arm-saved.tsx` beside the sim): signed in,
  the network on show is saved under a name, for its arm and scenario, with the exam as the page ran it (`{ done, of, time }`,
  as a car network's best lap is its browser's: shown, not ranked); anyone lists them (the best exams first, names as the
  public pages show them) and loads one into the sim; whoever saved one, or the super admin, deletes it; 50 a person.
  Checked by the sim's own `notNet` and kept to the last digit. Routes: `GET /api/arm/networks?arm=&task=` (no weights),
  `POST` `{ name, net, exam? }`, `GET` / `DELETE /api/arm/networks/<id>`. Apart from the car's `autopilots`, so nothing
  of the car's (boards, networks page, agents' exams, the dashboard) sees them, until the `sim` column of #359.
- **Links** (#364): each saved network is `/arm/<id>` (`app/arm/[id]/page.tsx`, the page itself `components/arm-page.tsx`):
  the sim opens with it on show (`ArmSimView`'s `shared`), its arm and scenario chosen, watching; its title and description
  name it, its maker (`publicName`) and its exam, for link previews. Share (beside the network on show when it is a saved
  one, and on each row of the list) opens the share sheet on a phone and copies the link elsewhere; the address bar follows
  the saved network on show (`/arm` otherwise). Anyone with the link sees it, as anyone may load it from the list.

Not there yet: a leaderboard, the agents' module and the server's exam for arms; a training of the
tray or the stack that starts from nothing. See the ticket for the plan (a `sim` column on the tables, the trainer shared with the car's
lab).

## The agent bridge: an AI agent working in your sim

For every signed-in driver (#355; it was the super admin's alone), each for their own pages (as trafficsim's bridge,
cut to the sim): **Agent** (in the rail) →
**Connect** shows a code (8 characters such as `K7QF-2M9X`, 10 minutes); an agent claims it (MCP: `sim_pair`; a Claude
session on the box: `node scripts/bridge.mjs claim
<code>`) and then works in that page, in the browser it runs in (yours, with its frame rate), every command shown in
the panel's log: `state` (car, lap, autopilot, race, the panels' text), `screenshot` (the 3D view), `text`, `click`,
`set` (a field), `key`, `get` (a value of `window.__sim`), `sim` (a few of its functions by name, e.g. `aiSaveServer(name)`: the autopilot
saved on the server, as Save to server does without its name prompt; `aiForget()`: Start over without its confirm), `reload`. No
arbitrary JavaScript; the bridge's own panel and password fields are out of its reach. Write to it in the panel
(`node scripts/bridge.mjs events` reads it). **Disconnect** ends it; a reload keeps it, and so does a restart or a deploy (#348: the
pairings are kept in the database, `app_meta` `bridge.pairings`; the page's stream reconnects to the new server). Tokens are
kept per app URL in `~/.carsim-bridge.json`, so a claim on the deployed site doesn't replace the dev box's.
On the deployed site too (#346): an agent there
claims with `CARSIM_URL=https://carsim.paulbrie.com node scripts/bridge.mjs claim <code>` (the MCP tools: the same `CARSIM_URL`), or
connects to `https://carsim.paulbrie.com/api/mcp`. `CLAUDE_BRIDGE=off` on the server turns it off (no button,
`/api/bridge/*` and `/api/mcp` answer 404: `bridgeOn` in `lib/bridge/store.mjs`).
What keeps one driver's page from another's agent (#355): a pairing belongs to the user who made it (the page's
routes give the store their session's id, and it refuses anyone else's); a code is 8 of 32 characters (40 bits), works
once and for 10 minutes; past 10 wrong codes in 10 minutes from one address none of its claims is taken until they age
out (600 from everyone: no one's), so a stranger's guesses don't lock a driver out; a driver has 4 pairings at most (one
more ends the one unused the longest); an agent's name is cut to plain text. An agent does in the page what its driver
could do there: nothing it does is trusted more by the server.
In a race room, Enter typed in the panel's message box sends the message (it opened the room's chat instead, and the
message stayed unsent: the sim's Enter-for-chat now leaves the sim's own fields alone, `mpTyping` in `mp-block.js`).
As MCP tools (`sim_pair`, `sim_state`, `sim_screenshot` (an image), `sim_command`, `sim_events`, `sim_status`):
`scripts/bridge-mcp.mjs`, which `.mcp.json` starts for Claude Code in this project.
**Without a code** (#348; the super admin's pages only: the key never lists or takes another driver's): with `CLAUDE_BRIDGE_AGENT_KEY` (24+ characters) in the server's environment (the dev box's
`.env.local`; not the deployed site's), `app/layout.tsx` loads `public/sim/bridge.js` on every page and the super admin's
tabs pair by themselves (*standing*), on the app's pages too (no panel there: a badge while an agent is connected, and only
`state`, `text`, `click`, `reload` and `goto`). An agent on the box, which reads the key from `.env.local`, lists them and
takes one: `node scripts/bridge.mjs pages`, `node scripts/bridge.mjs take [pageId]` (routes `/api/bridge/agent/pages` and
`/take`, header `x-bridge-key`). `goto {path}` sends the tab to another of the app's pages, e.g. from the lobby to
a race room, and the pairing goes with it into the room's sim (from a sim, only to the sim's pages). So an agent can work in
the super admin's browser overnight: through reloads, restarts and the app's own changes. Disconnect turns it off for that
tab.
Server: `lib/bridge/store.mjs` (in memory, the pairings kept in the database), `app/api/bridge/page/*` (the driver's session and the pairing's
token), `app/api/bridge/agent/*` (the agent's token), `app/api/mcp` (an MCP session); the page: `public/sim/bridge.js` (`scripts/patches/bridge.py`
loads it and puts the renderer on `__sim` for the screenshots).
**The arm sim too** (#363): `/arm` loads `public/sim/bridge.js` itself, and for whoever is signed in its **Agent** button
sits in the right column (the Arm panel's header). Paired there, `state` and `screenshot` are the arm's (the arm, the
scenario, the placement, the network on the left and how it did here, the training: generation, best, the last
generations, its settings), and **`arm {fn, args}`** works its controls (`window.__armBridge`, `components/arm-sim.tsx`):
`arm` / `task` / `mode` {key or mode}, `config` and `train` {fresh?, h?, control?, base?} (the Train tab's settings; the
training runs in the browser's workers until `stop`), `history`, `exam` (the network on the left takes the scenario's
exam), `net` (the network on the left as a file, its weights to the last digit: what to take away), `load {net, name?}`
(a network's file put on the left, the arm and scenario switched to its own), `place`, `speed`, `pause`; with `text`,
`click`, `set`, `reload` and `goto`. Through the page's own controls, so the person watching sees each step.

## Maps and the super admin

`SUPER_ADMIN_EMAIL` in `lib/admin.ts` (a constant: aelythe@gmail.com) is the super admin, when signed in
with Google and that email verified by Google (`session.user.admin`, worked out on every request;
guests never are). Only the super admin can create, edit and delete maps; anyone signed in can race them.

- **`/admin`** (the user menu's *Dashboard*, admin only; #357, `lib/dashboard/store.mjs`): the people who signed in (name,
  Google or guest, email, when they joined and were last seen, sign-ins, their best laps, networks, agents and chat messages),
  the agents' accounts (who claimed them, their networks, their exams), every saved network (by whom, car, track, shape,
  generations, best lap, timed by the server or not) and the runs: the last 300 exams the server drove for agents (timed,
  no lap and why, or the error; how long it took) and the last 300 best laps, people's and networks'. One filter for all.
  People are kept from their sign-in on (table `users`: auth.ts's `jwt` callback, and `last_at` every 10 minutes at most
  from `session`); those from before are found by what they left (laps, networks, chat, agents claimed), without an email
  until they sign in again. The exams are table `exam_runs` (`app/api/agents/me/networks`: every exam that ran, not the
  ones refused before it, like a second one at once or over the hour's limit). A lab's training stays in its browser:
  a network's history is what it was saved with (its generations, the circuits before).
- **`/maps`** (the user menu's *Maps*, admin only): new map (a copy of another, or an editor
  *Export course* file), copy, delete, open in the editor. The figure-8 is built in: editable, not deletable.
- **`/maps/[id]`**: the sim in edit mode (`/sim/index.html?edit=1`) on its course editor, with the
  map's course and nothing saved in the browser; *Save* (or Ctrl/Cmd+S) puts the course on the
  server. E drives the course to try it, and back. **Test on** (Earth / Road, or G while
  driving) tries it on each ground a race can be on, a banked course rebuilt for that ground's
  cornering speed. The ground isn't something to save: in a race the host picks it (the map keeps
  the last one tried, for the editor to open on).
- **Saved** in the database (table `maps`, `lib/maps/store.mjs`), through
  `/api/maps` (GET for anyone signed in; POST, PUT, DELETE for the super admin, 403 for others).
- **Driving a map alone** (#329, `scripts/patches/tracks.py`; no longer reachable: the sim is only shown in race rooms and the map editor): the sim alone opened on a menu whose
  first row is every map, drawn, and **Your course** (the editor's or the generator's, kept aside in this browser,
  `carsim.course.mine`, while it drives a map). A pick is built at once on the ground of the moment, and stays the
  sim's course after a reload; a browser that never had a course of its own starts on the rooms' figure-8. From
  `/api/tracks` (the list: names, outlines, lengths, course keys) and `/api/tracks/<id>` (one course), public and
  read-only: nothing about who edited them. Best laps and trainings go by the course, so each map keeps its own.
- **Maps in git**: `scripts/maps/*.json`, courses as the editor's *Export course* writes them. **A server adds
  them by itself when it starts** (#371, `lib/maps/seed.mjs`): each file once, named after it (`sprint.json`:
  Sprint), into a database that has no map of that name. That is how a map made on the dev box reaches
  production: its file committed, the deploy does the rest. What became of each file is noted (`app_meta`:
  `maps_seeded`), so a map the super admin deletes or renames afterwards does not come back, a map already there
  is never touched, and a file that changes later is not saved over its map (its best laps would become an
  earlier layout's). By hand, on a database one can reach: `node scripts/maps/add.mjs scripts/maps/<map>.json`
  (named after the file, or `--name`; a map of that name already there is left alone, `--replace` saves the
  file's course over it), or in the app: *New map* from the file. In git now: Sprint (0.8 km) and Endurance
  (2.1 km), as the dev box had them (#371), Serpentine and Trefoil. *Serpentine* (#312): 1.59 km, twice the figure-8, about
  40 bends (the tightest 17 m, most 25–60 m) and a 270 m straight along one side of the world with the
  start on it; banked 8°, levelled, no grade over 6%. *Trefoil* (#314): 3.1 km, twice Serpentine, in the
  same 400 m world: its middle is a trefoil knot, three crossings bridged (the `bridges` entries pick which
  road goes over), and three lobes of hairpins about 34 m apart around it (switchback columns up the hill
  across the north, rows down the west and east, fingers in the south-east), on hills raised with terrain
  strokes (up to ~18 m); banked 8°, levelled, no grade over 8% (the cuttings' ends ~10%).
- **In a room** the host picks the map (lobby, or New race). The page loads its course and hands it
  to the sim as `window.__simCourse` before the iframe boots; a change goes as a `course` message and
  the sim rebuilds the world. The room's ground still applies over the map's. A waiting room (lobby,
  results) follows its map's saves within a second (#324), and a room reads its map again when a race
  starts, so an edit saved meanwhile is what everyone races (the sims reload it on the grid); a race under
  way keeps the version it started on. A deleted map falls back to the figure-8.

## How it fits together

```
browser ─ /race/[room] (React) ──postMessage── iframe /sim/index.html?mp=1 (the engine)
   │  lib/client/net.ts (subjecto Subjects)
   └─ WebSocket /ws?ticket=… ── server.mjs ── lib/race/hub.mjs (rooms, races, in memory)
```

- **The engine** is the original single-file sim (`index.html` this project started from, not
  committed: 28 MB with the models inline), split by `scripts/extract-engine.mjs` into
  `public/sim/index.html`, `public/sim/engine.js` and `public/sim/models/*.glb.gz`, with three.js
  0.160 served from `public/sim/vendor` instead of a CDN. Its multiplayer hooks are in one block
  (`MULTIPLAYER` in `engine.js`); `scripts/patches/` re-applies them to a new drop of the sim:
  `node scripts/extract-engine.mjs new.html /tmp/x && python3 scripts/patches/mp-hooks.py /tmp/x/engine.js scripts/patches/mp-block.js && python3 scripts/patches/track-shape.py /tmp/x && python3 scripts/patches/gates.py /tmp/x && python3 scripts/patches/cameras.py /tmp/x && python3 scripts/patches/maps.py /tmp/x && python3 scripts/patches/road-level.py /tmp/x && python3 scripts/patches/damage.py /tmp/x && python3 scripts/patches/freelook.py /tmp/x && python3 scripts/patches/glass.py /tmp/x && python3 scripts/patches/weather.py /tmp/x && python3 scripts/patches/cars.py /tmp/x && python3 scripts/patches/even.py /tmp/x && python3 scripts/patches/bridges.py /tmp/x && python3 scripts/patches/grade.py /tmp/x && python3 scripts/patches/skids.py /tmp/x && python3 scripts/patches/grounds.py /tmp/x && python3 scripts/patches/autopilot.py /tmp/x && python3 scripts/patches/pause.py /tmp/x && python3 scripts/patches/circuits.py /tmp/x && python3 scripts/patches/contacts.py /tmp/x && python3 scripts/patches/bridge.py /tmp/x && python3 scripts/patches/lab-stops.py /tmp/x && python3 scripts/patches/tires.py /tmp/x && python3 scripts/patches/live.py /tmp/x && python3 scripts/patches/tracks.py /tmp/x && python3 scripts/patches/setup.py /tmp/x && python3 scripts/patches/net-laps.py /tmp/x && python3 scripts/patches/preview.py /tmp/x && python3 scripts/patches/keep.py /tmp/x && python3 scripts/patches/follow.py /tmp/x && python3 scripts/patches/sound.py /tmp/x && python3 scripts/patches/watch.py /tmp/x && python3 scripts/patches/net-save.py /tmp/x && python3 scripts/patches/hud.py /tmp/x && python3 scripts/patches/sees.py /tmp/x && python3 scripts/patches/smoke.py /tmp/x && python3 scripts/patches/cards.py /tmp/x && python3 scripts/patches/nosand.py /tmp/x && python3 scripts/patches/nobuggy.py /tmp/x && python3 scripts/patches/scenery.py /tmp/x && python3 scripts/patches/wheel.py /tmp/x && python3 scripts/patches/road-ahead.py /tmp/x && python3 scripts/patches/endless.py /tmp/x && python3 scripts/patches/look-marks.py /tmp/x && python3 scripts/patches/traffic.py /tmp/x && python3 scripts/patches/replay-world.py /tmp/x && python3 scripts/patches/look-back.py /tmp/x && python3 scripts/patches/region.py /tmp/x && python3 scripts/patches/routes.py /tmp/x && python3 scripts/patches/region-traffic.py /tmp/x && python3 scripts/patches/region-room.py /tmp/x && python3 scripts/patches/region-view.py /tmp/x && python3 scripts/patches/noregion.py /tmp/x` (ui.py, which only adds to index.html, before live.py).
  Gates are 6 m tall (banner foot ~5 m) and fade to 25% when the camera comes within 6–15 m of one.
  The detailed models' driver's-seat camera sits 0.3 m ahead of (and 5 cm above) the driver's eyes.
  Eight of the detailed cars, the **Jaguar XJR** (X308), the **Mercedes-AMG SL 63**, the
  **Porsche 911 Turbo** (992), the **Porsche Cayenne Turbo S** (2009), the **Ford Mustang Shelby GT500**
  (2020), the **BMW X5 M Competition**, the **Mercedes-AMG GLE 63 S Coupé** and the **Volkswagen Arteon R**
  (#328: the 2.0 turbo four, 235 kW, 7-speed DSG, 4MOTION; its own engine sound, `i4t`), are built from downloaded
  models (`models/`, not in git) by `scripts/models/build-car.mjs`: into the sim's axes and metres,
  wheels, callipers and steering wheel split out, paint and glass found by name, lighter
  (meshoptimizer, textures ≤ 512 px), gzipped (1–6 MB). Their specs are the real cars' (power, torque,
  gearbox, weight, drive); their bodies' profiles, which the collision hull is built from, are measured
  off the models. The GT500's body colour came painted in a texture (blue, white stripes): its painted
  areas are plain paint here, so the paint picker works on it, without the stripes. The X5 M's model has
  no rear window: the build adds one. The GLE 63 is based on "Mercedes-AMG GLE 63 Coupe 2022"
  (https://sketchfab.com/3d-models/mercedes-amg-gle-63-coupe-2022-ac4667c76f4e4e6c813ff3e72bc07ff8) by
  ceron_alex (https://sketchfab.com/ceron_alex), licensed CC-BY-4.0: the credit its licence asks for.
  **Shift+drag** or **right-drag** looks around: the chase camera swings round the car (drag right:
  the view turns right; down: from higher up), the cockpit view turns your head (up to ~130° each way);
  let go and it stays there (#387): **Esc** brings it back behind the car (a hint at the bottom says so while it is turned;
  in a replay the first Esc does that, the next ends the replay), and so does another camera (C). The orbit (C) and editor
  cameras keep their own mouse controls.
  Without `?mp=1` the sim is still the single-player sim as it was (editor, bots, replays), but only the map editor shows it
  (`?edit=1`): the page itself redirects to the lobby unless it is loaded in a frame.
- **Physics run in each browser.** A client reports its car 20 times a second; the server relays
  the positions to the room; the others interpolate it 120 ms in the past, then carry it on to where it is now
  (#322: along its heading at its speed, turning at its rate, with its slide, over those 120 ms and the trip here,
  `MP.lag`: how long our own state takes to come back from the server, which echoes it), draw it there, push
  against it like the sim's bots (each side moves only its own car, and keeps the push it gave the other,
  `pe.kicks`, till the other's own reply to it arrives) and draw its skid marks under its wheels. Before, a car was
  drawn and touched where it had been ~0.2 s before (~5 m at 90 km/h): a car rear-ending another bounced off a car
  that wasn't there yet, 8 m short, while the one ahead never felt it, and a car swerving into another drove
  through it, the other shoved a moment later by nothing (both in a test of two sims with 70 ms between them; now
  both feel the same touch in the same frame, drawn within ~0.3–0.7 m of where the other really is).
  The 120 ms are on the other's own clock (#345: each state carries `ts`, when its sim sent it, which the server passes
  on): stamped as they came in, the states arrive bunched by the server's 50 ms ticks and the network (50, 50, 50, then
  100 ms apart for states 66 ms apart), and a car at 30 m/s was drawn at 13 to 60 m/s from one frame to the next: it
  jerked. Now the offset between the clocks follows the shortest trip seen (changing the time drawn by 2% at most), and
  the car goes along a curve through its states (Catmull-Rom, `mpSpline`) that keeps its speed from one to the next:
  29 to 31 m/s in the same test (the sim, its frames stepped on a virtual clock, fed states bunched as the pipeline
  does). From a server that doesn't pass `ts` on, the states are timed as they come and joined by straight lines, as
  before. Laps and the finish come from the
  sim's own gate timing; the server keeps the order and the clock (a finish time far from the
  server's own measure is replaced by it), adds 5 s per gate missed, and ends the race when all
  have finished or left, or 60 s after the winner.
- **A race:** lobby (host picks ground and laps; the others get ready) → countdown (5 s, on the
  grid, held) → racing → results → back to the grid. Late joiners watch and race the next one; a
  dropped connection keeps its seat for 20 s; a second tab takes over the seat.
- **Best laps:** every valid lap (all gates, in order), raced or driven around the room, goes to the
  server, which keeps each driver's fastest per map, ground and car in the database (table `records`,
  `lib/race/records.mjs`; a lap can't be longer than the server's clock says since the last one).
  The room hears its map and ground's (`records`): the panel lists them (your car / all cars), and
  the sim's timer shows your BEST with that car, the checkpoint deltas against it and, all the
  time, the best lap with each car and its driver. Right of the timer, BEST LAPS lists every driver's best
  with the car you drive on this map and ground (the top 10 and yours, with the gap to the fastest; under
  the minimap, shorter, when the window is narrow). An edited map keeps its times, marked "earlier layout"
  (and without their splits).
- **A network's laps count too** (#333): driving around the room (not in a race), a lap the autopilot drives (TNN lab →
  Drive it) is a best lap of the network's own, per car, map and ground, never the driver's: a network saved on the
  server goes by its name and its maker as the server has them (`tnn:<id>`, whoever drives it); one not saved, or
  trained further since it was loaded or saved, is "Unsaved network" by whoever drove it (`tnn:local:<user>`). The
  lists show it in cyan with its maker, its ghost can be raced, and the scoreboard counts it on the network's side.
  The room's best laps show its maker's picture on its brain (#354: `net.image`, their sign-in's, kept with the lap; a
  lap set before has it filled in by the hub from the maker as signed in now or their own best laps).
  Driven at 2× or 4× (the lab's speed), a lap takes a half or a quarter of its time on the clock: the server takes
  a network's lap up to 4 times the time since the player's previous one (`NET_SPEED_MAX`, #353; a driver's, as it is).
  Driving alone, its lap is the timer's BEST as ours is, with the network's name and maker under it.
- **Ghost car** (the room panel's Ghost car: Off / Track record / Car record / My best, kept in the
  browser, `lib/client/ghost.ts`): a lap better than the driver's best brings its path (`trace`: 10
  samples a second of position, orientation and steering, from the replay tape), kept in
  its record's row (`trace`). `SimFrame` asks for the chosen record's (`ghost`) and hands it to the sim,
  which drives a see-through copy of that car along it, on the start line until our lap starts and
  then in step with it. Only laps on the map as it is now have one.
- **Damage:** the sim posts `hit {h}` / `repair`; `server.mjs` relays them (`lib/race/hub.mjs`,
  `hit`, `repair`, and `hits` with everyone's so far on joining); `lib/client/net.ts` keeps the room's
  log for a sim that loads later, and `SimFrame` hands it over.
- **Chat** (#325, `lib/race/chat.mjs`, `components/chat.tsx`): two rooms on the same socket. **Everyone** (`main`):
  every driver connected, in the lobby (its Chat panel) and in the race rooms; its last 200 messages are in the
  database (`chat_messages`), sent to each page as it connects. **This race** (`room`): the room's drivers; it
  lives in the room (the last 100), a late joiner gets it, and it goes with the room. In a race room the chat is the
  panel's Chat tab (both rooms, a count of new messages on the tab), and over the track when the panel is away: new
  messages show for 12 s above the Room button, and **Enter** in the sim opens a line to write on (to this race or
  everyone; Enter sends, Esc drives on; the keys held are let go, so the car doesn't run on). A message is one
  line of at most 500 characters (no control or text-direction characters); a driver may send 5 at once, then one
  every 2 s. The super admin (`admin` in the socket's ticket) deletes a message (the bin on it) and mutes its
  driver for 24 h (`chat_mutes`; their messages are refused, they are told until when; the same button unmutes).
- **Sign-in to socket:** `/api/ws-ticket` (behind Auth.js) signs a one-minute ticket with
  `AUTH_SECRET`; `server.mjs` checks it, and the page's origin, on the upgrade.

## The database

Everything the server keeps is in **Postgres** (ticket #318): the maps (`maps`), the best laps with their ghost paths
(`records`), the saved autopilots (`autopilots`) and the arm sim's saved networks (`arm_networks`, #362), the agents' accounts (`agents`), the chat's main room and mutes (`chat_messages`, `chat_mutes`; #325), and for the super admin's
dashboard the people who signed in (`users`) and the exams run for agents (`exam_runs`; #357). `DATABASE_URL` says where; the server won't start without it.
Rooms and races, and the Claude bridge's pairings, are live state in the process's memory; what the sim keeps for
itself (single-player best laps, your own circuits, paint, weather…) stays in the browser.

- **Development:** `docker compose up -d` starts Postgres 17 on `127.0.0.1:5554` (`--profile tools` adds pgAdmin on
  5555); `.env.local` has `DATABASE_URL=postgres://carsim:carsim@127.0.0.1:5554/carsim`.
- **Tables and migrations:** the tables are `lib/db/schema.mjs` (Drizzle). After changing it, `npm run db:generate`
  writes the next numbered SQL file in `migrations/` (commit it; never edit `migrations/meta` by hand). The server
  applies what is pending when it starts, under an advisory lock (`lib/db/migrate.mjs`); `npm run db:migrate` does
  it by hand.
- **Who reads what:** Next's routes and pages ask the database each time (`lib/maps/store.mjs`,
  `lib/autopilots/store.mjs`). The race server answers its rooms from memory: it reads the best laps once at start
  and writes each new best through at once (a write only ever replaces a slower time), and it keeps a list of the
  maps that the database itself keeps current (the store's `NOTIFY` on every save, `lib/maps/live.mjs`). So a best
  lap changed by hand in the database shows after a restart; a map changed by hand, within a minute.
- **The files of before:** until #318 these were files under `DATA_DIR` (default `./data`). The first start with a
  database reads them in once and notes it (`app_meta`: `files_imported`); nothing already in the database is
  overwritten, and the files are left alone (keep them as a backup, or delete them). `npm run db:import` does it by
  hand (`-- --force` to read them again).
- **Tests:** the stores' tests run against that Postgres, each file in a schema of its own (`test_…`), dropped at
  the end (`test/db.mjs`; `TEST_DATABASE_URL` to point them elsewhere).

## On the Genie box

The admin's nginx routes `https://<box>/projects/carsim` to port 7001 and keeps the prefix, so
`.env.local` there sets `BASE_PATH=/projects/carsim` (Next's basePath, also used for `/ws`,
`/api/health`, the sim's iframe and Auth.js) and `ALLOWED_DEV_ORIGINS=<public host>` (else
`next dev` blocks its own scripts for that host and the page never hydrates). Leave both unset at
a domain's root (Railway). Google's redirect URI there:
`https://<box>/projects/carsim/api/auth/callback/google`.

## Deploy on Railway

1. New project → deploy from this repo. `railway.json` sets the build (`npm run build`), the start
   (`npm start`), the health check (`/api/health`) and **one replica**: rooms live in the
   process's memory, so more replicas would split them.
2. Variables: `AUTH_SECRET` (`openssl rand -base64 32`; the server won't start without it in production: every
   page would fail with Auth.js's `MissingSecret`), `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` (and `AUTH_GUEST=1` only if
   guests should be allowed). `PORT` is Railway's. Node 24 (`engines`). The agent bridge is on there for
   every signed-in driver (`CLAUDE_BRIDGE=off` to turn it off), and `/carsim.mjs` is built there from the deployed engine
   (it reads `public/sim/engine.js`, `node_modules/three` and `lib/sim-module/api.template.js` from the app's folder).
   The maps, the best laps and the saved autopilots are in Postgres: add a **Postgres** service to the project and
   set `DATABASE_URL=${{Postgres.DATABASE_URL}}` on the app (the private one: no TLS needed). The server applies
   the migrations when it starts and won't start without the database; it then adds the maps of `scripts/maps`
   that the database lacks (#371: once each). Coming from a deploy that kept them as
   files on a volume: leave the volume and `DATA_DIR` for the first start with the database, which reads the
   files in once (see The database, below); then both can go.
3. Generate a domain, then in Google Cloud → APIs & Services → Credentials → the OAuth client
   (Web application): authorised redirect URI `https://<domain>/api/auth/callback/google`.

A redeploy restarts the process: races in progress end, and the browsers reconnect by themselves
(the server closes their sockets with 1012 on SIGTERM).

## Files

| | |
|---|---|
| `app/page.tsx`, `app/leaderboard/`, `app/networks/`, `app/signin/`, `components/showcase.tsx` | the public pages |
| `app/tnn/`, `components/tnn-explainer.tsx` | the explainer page: what a tiny neural network is and how ours learn; its evolution demo is the training's own step (ranks, ± pairs) in two weights |
| `app/tech/`, `components/tech-cars.tsx`, `lib/tech/` | the tech specs page: the physics explained, the cars' table and cards; the sim's figures read out of engine.js |
| `lib/showcase/store.mjs`, `lib/tnn.ts`, `lib/format.ts` | the scoreboard from the database; a network's shape and links for drawing; lap times and names |
| `components/site-nav.tsx`, `components/site-footer.tsx`, `components/brand.tsx`, `components/track-outline.tsx`, `components/net-diagram.tsx` | the bar, the footer (credits), the logo, a track and a network drawn |
| `public/sim/ui.css`, `public/sim/ui.js`, `scripts/patches/ui.py` | the sim page's interface over the sim's own |
| `public/fonts/`, `public/showcase/`, `app/icon.svg`, `app/opengraph-image.tsx` | the type, the home page's pictures of the sim, the icon and the share image |
| `server.mjs` | HTTP server: Next, `/ws`, `/api/health`, heartbeat, graceful shutdown |
| `lib/race/hub.mjs` | rooms and races (transport-free, tested in `test/hub.test.mjs`) |
| `lib/race/shared.mjs` | cars, paints, grounds, limits shared by server, UI and sim |
| `lib/race/ticket.mjs` | WebSocket tickets (HMAC) |
| `lib/race/chat.mjs`, `components/chat.tsx` | the chat: the main room and the mutes in the database, the race rooms' in the hub; the lobby's and the race room's chat (tested in `test/chat.test.mjs`) |
| `lib/race/records.mjs` | the best laps and their ghosts, in the database and in the race server's memory (tested in `test/records.test.mjs`, `test/hub.test.mjs`) |
| `lib/db/`, `migrations/`, `drizzle.config.mjs`, `docker-compose.yml` | the database: the pool, the tables (`schema.mjs`), the migrations and their runner, the one-time import of the old files |
| `lib/maps/live.mjs` | the race server's list of the maps, kept current by the database's NOTIFY |
| `lib/admin.ts` | the super admin (`SUPER_ADMIN_EMAIL`) |
| `lib/maps/store.mjs` | the maps in the database, course checks (tested in `test/maps.test.mjs`) |
| `lib/maps/seed.mjs` | the maps in git (`scripts/maps/*.json`) added to a server's database when it starts, once each (tested in `test/maps-seed.test.mjs`) |
| `lib/autopilots/store.mjs`, `app/api/autopilots/` | the trained autopilots saved on the server (tested in `test/autopilots.test.mjs`) |
| `app/api/maps/` | the maps API |
| `app/maps/`, `components/maps-admin.tsx`, `components/map-editor.tsx` | the admin's map list and editor |
| `lib/client/maps.ts` | the maps from the browser: lists, a room's course |
| `lib/client/net.ts` | the browser's socket, subjecto Subjects |
| `components/race-room.tsx` | the race page: panel, best laps, standings, results |
| `components/sim-frame.tsx` | the sim iframe and its postMessage bridge |
| `lib/sim-module/`, `app/carsim.mjs`, `docs/simulator.md`, `app/developers`, `app/developers.md` | the simulator as a module to download, and its documentation (the page and the markdown) |
| `lib/agents/`, `app/api/agents`, `app/api/leaderboard`, `docs/agents.md`, `app/agents`, `app/agents.md`, `app/llms.txt`, `components/agents-panel.tsx` | agents' accounts: the store, the exam (the server times a network in a process of its own), the agents' and the owners' routes, the page for agents and the claim page (tested in `test/agents.test.mjs`) |
| `lib/arm/`, `components/arm-sim.tsx`, `components/arm-net.tsx`, `app/arm`, `scripts/arm/train.mjs` | the arm sim (a preview): the world and what a grab is (`core.mjs`), the trainer (`train.mjs`), a worker's driving (`worker.mjs`), the picture (`scene.mjs`), the network it comes with (`networks/`); the page and its live drawing of the network; training from the command line (tested in `test/arm.test.mjs`) |
| `lib/bridge/`, `app/api/bridge`, `app/api/mcp`, `public/sim/bridge.js`, `scripts/bridge*.mjs`, `app/carsim-mcp.mjs` | the agent bridge: the store, the page's and the agents' routes, the MCP server over HTTP and over stdio |
| `components/race-controls.tsx` | car, paint (UI SDK colour picker), the track picker, ground and laps (UI SDK segmented controls) |
| `auth.ts` | Auth.js: Google, guest |
| `public/sim/` | the engine |
| `scripts/patches/autopilot.py` | the autopilot: a tiny network trained in the browser to drive a lap (I) |
| `scripts/patches/pause.py` | pausing the drive (P, the Pause button); tire pressure on Shift+P |
| `scripts/patches/contacts.py` | car against car (`ccSolve`: the bots, the other players' cars, the rival) |
| `scripts/patches/live.py` | the course editor builds every change while it is open; faster earthworks and distance to the course |
| `scripts/patches/tracks.py`, `app/api/tracks` | driving a map alone: the start menu's tracks |
| `scripts/patches/follow.py` | a lap to follow: the driver's best lap kept, the lab's choice of the lap the network takes as its example, the review map against it |
| `scripts/patches/sound.py` | the sound on or off (M, the rail's Sound): one switch, everywhere, remembered |
| `scripts/patches/hud.py` | the read-out top left: the four tires' slip and sinking as a picture, the car as set; no speed, revs or gear (the dial's) |
| `scripts/patches/cards.py` | the cards over the drive, small: the timer with the time, the last and the best lap alone (a click opens the rest), the dial and the minimap at half their size |
| `scripts/patches/nobuggy.py` | only the cars with a 3D model: the buggy, the GR Supra, the 760i and the Cayenne S out of the lists and the specs; the sim starts on the RS 6 |
| `scripts/patches/road-ahead.py` | the road ahead as network inputs: its sides, its tilt and the climb to it at 6, 15, 30, 50 and 100 m |
| `scripts/patches/endless.py`, `endless-block.js` | the endless road: one road from a seed, built ahead of the car as the world moves with it; runs by distance |
| `scripts/routes/train.mjs` | networks trained on random routes of a region, examined on another's (#390) |
| `scripts/patches/noregion.py` | no invented region in the start menu: its Region card and the region card's New region are gone, the real places stay (#408) |
| `scripts/patches/routes.py`, `route-block.js` | routes in a region: the region's map (F) to pick A and B, the route driven with its turns, its clock and its record per route and car (#390) |
| `scripts/regions/import-osm.mjs`, `geo.mjs`, `public/sim/region-data.js`, `public/regions/` | a real place as a region (#395): the importer (OpenStreetMap's roads, Copernicus's elevation map), its files, and their reader for the sim |
| `public/sim/region-gen.js`, `scripts/patches/region.py`, `region-block.js` | a region: a road network 100 km on a side from a seed (towns, main and local roads, junctions, heights, limits), driven in the endless road's moving world (#388) |
| `scripts/patches/traffic.py`, `traffic-block.js` | normal driving in the lab (its lane, the speed limits, the car ahead: the input `lead`) and the endless road's traffic, both ways, each model driven by its own normal-driving network (#383) |
| `scripts/patches/replay-world.py` | a replay in the world it was driven in: the endless road's world follows the replay's car and comes back; the tape dropped when the world is another; the tire marks whole at a move of the world (#384) |
| `scripts/patches/look-marks.py` | the look-ahead marks (the blue spheres, the road's bars) drawn where the car looks, between course points: they hopped a metre at a time and flickered (#382) |
| `scripts/patches/setup.py` | the car's setup: the drive, the split and the tires' pressure, kept per car; the figures for the Car setup drawer (U, `ui.js`) |
| `public/sim/circuit-gen.js`, `scripts/patches/circuits.py`, `scripts/maps/generate.mjs` | the circuit generator (the editor's GENERATE A CIRCUIT, MY CIRCUITS; course files from node; tested in `test/circuit-gen.test.mjs`) |
| `scripts/models/` | detailed car models from downloads (`cars.mjs`: what to take from each, `build-car.mjs`) |

## Not yet

- Car-to-car contact in a race is still each side's own: both see the touch, and each pushes only its own car,
  so with a lot of lag (or a sudden swerve the other side can't predict) they may see it a little differently.
- The single-player sim is gone from the site (only a frame may load `/sim/index.html`).
- Rooms are in memory only: one replica, and a restart clears them.
