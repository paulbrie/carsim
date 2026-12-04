# Agents working on carsim

See README.md for the layout. Notes:

- `public/sim/engine.js` is the original engine plus the multiplayer block. When you change the
  multiplayer hooks, change `scripts/patches/mp-block.js` / `mp-hooks.py` too, and for the editor's
  SHAPE tools (smoothing, banking) `scripts/patches/track-shape.py`, (levelling) `road-level.py` and
  (Max. grade, Optimise the road, grading over the terrain strokes) `grade.py`, so a new drop of the sim can be
  re-patched; the gates (height, fade near the camera) are `scripts/patches/gates.py`, the driver's-seat
  camera `cameras.py`, the maps (a room's course, the `?edit=1` map editor) `maps.py`, car damage
  (crumpling, the bent frame, bots' dents, `bodyHit` for the multiplayer sync) `damage.py`, looking
  around the car (Shift/right-drag) `freelook.py`, breaking glass (panes, cracks, shards) `glass.py`,
  the cars made from downloaded models (XJR, SL 63, 911 Turbo, Cayenne Turbo S, GT500, X5 M, GLE 63, Arteon R: specs, sounds, menus; and all-wheel drive's front/rear torque split, `split`, 4 to change it) `cars.py`
  skid marks (ours and, in a race, the others' from their `sk`) `skids.py` and the grounds' landscapes (dunes for
  sand, countryside for earth and road; the road's width) `grounds.py`, the autopilot (a tiny network trained in
  the browser to drive a lap, I; in race rooms outside races) `autopilot.py`, pausing (P; tire pressure on Shift+P)
  `pause.py`, the course editor's GENERATE A CIRCUIT and MY CIRCUITS (the generator itself: `public/sim/circuit-gen.js`,
  also run by `scripts/maps/generate.mjs` and `test/circuit-gen.test.mjs`: keep it free of the DOM and THREE) `circuits.py`,
  car against car (the bots, the other players' cars, the autopilot's rival: `ccBody` / `ccSolve`) `contacts.py`,
  the Claude bridge's loader
  (`bridge.js` in index.html, the renderer on `__sim`) `bridge.py`, the wheels' spin solved implicitly (`wheelSpin`, #327) `tires.py`,
  and the sim page's interface (`ui.css` and `ui.js` in
  index.html, the page's title) `ui.py`, the start menu's tracks (driving a map alone, #329) `tracks.py`, the car's setup (the drive, the split,
  the tires' pressure, kept per car: `SETUP`, #332) `setup.py`, a network's laps as best laps, marked with its name and maker (#333) `net-laps.py`, a saved network's preview (the networks page's Watch it drive, `?net=<id>`, #336) `preview.py`, a training kept whole in the browser (the chart, the last exam, the rivals; storage full: the chart shortened, then a warning, #341) `keep.py`,
  a lap to follow (the driver's best lap kept, the lab's choice, the review against it, #340) `follow.py`,
  the sound's switch (M, the rail's Sound, #343) `sound.py`, watching a leaderboard duel (`?mp=1&watch=1`, the page `/duel/...` as the room) `watch.py`, a saved network's whole configuration and its history over circuits (#351) `net-save.py`,
  the read-out top left (the tires' slip and sinking, the car as set; the dial has the speed, the revs and the gear, #350) `hud.py`,
  what the network sees drawn on the track while it drives a duel (#360: `seeFrame`, from `aiObserve`'s state: an input that is a place
  or a direction in the world gets its mark there, `AI.look`, `AI.rayEnds`, `aiLine`, `aiPace`) `sees.py`,
  tire smoke, dust and the ground the wheels throw (#367: every car's, `wheelFx`; the code itself is `smoke-block.js`) `smoke.py`,
  the cards over the drive, small (#369: the timer's three times, the dial and the minimap at half their size) `cards.py`,
  no sand ground (#373: Earth and Road alone; a course or room that says sand is on earth) `nosand.py`, the scenery (trees, pines, bushes, rocks; the course editor's SCENERY, #376) `scenery.py`,
  only the cars with a 3D model (#377: no buggy, GR Supra, 760i or Cayenne S; the sim starts on the first listed car) `nobuggy.py`,
  the steering wheel's graph (#381: `WG`, recorded in `simulate` by `wgRecord`, drawn by `wgFrame` from `updateLapHud`; J) `wheel.py`,
  the road ahead as network inputs (#379: its sides, its tilt, the climb to it, at the line's five distances) `road-ahead.py`,
  the endless road (#380: one road from a seed, the world moving with the car; the code is `endless-block.js`) `endless.py`,
  the look-ahead marks drawn smoothly (#382: `aiLookPt`; what the network reads is unchanged) `look-marks.py`,
  normal driving and the endless road's traffic (#383: the lab's driving: normal, `aiLane`, `aiLimits`, the input `lead`; the cars, `TRAF`; the code is `traffic-block.js`) `traffic.py`,
  a replay in the world it was driven in (#384: the endless road's world follows the replay's car, `endAround`; the tape of one world, `rpWorld`) `replay-world.py`,
  the view turned with the mouse staying turned until Escape (#387: `lookBack`, the hint `#lookHint`; Escape is the view's
  before a replay's) `look-back.py`,
  a region, a road network 100 km on a side (#388: the endless road's world with the region's roads, `END.reg`; the code is
  `region-block.js`, the roads `public/sim/region-gen.js`; #391: its motorway, bridges and ramps, the decks' grade in `deckAt`) `region.py`,
  routes in a region from A to B (#390: the region's map, F; the route driven, `REG.route`, its turns and records; the code is
  `route-block.js`, the planner `R.route` in region-gen.js) `routes.py`,
  traffic on a region's roads (#392: each car's route, `T.rt`, and way, `T.way`; the rules at junctions, `rgtCtl`, `rgtHold`; the code
  is `region-traffic-block.js`) `region-traffic.py`,
  a region in a race room (#393: the room's region, `MP.region`; the cars in the region's own metres, `mpHere`, `mpNear`; races on
  the room's route, `MP.plan`, `mpRegGrid`, its best times and their ghost; the code is `region-room-block.js`) `region-room.py`,
  a region's distant view and its towns (#394: the far ground, its roads and woods, the fog further; the houses, `rvTile`;
  the code is `region-view-block.js`) `region-view.py`,
  no invented region in the start menu (#408: no Region card, no New region; the real places' cards stay; the lobby and a
  room's panel no longer put a room on a region either; the module and the tests still take a seed) `noregion.py`,
  last in the chain
  (check: extract the original `index.html` to a scratch
  dir, run mp-hooks, track-shape, gates, cameras, maps, road-level, damage, freelook, glass, weather, cars, even, bridges, grade, skids, grounds, autopilot, pause, circuits, contacts, bridge, lab-stops, tires, ui, live, tracks, setup, net-laps, preview, keep, follow, sound, watch, net-save, hud, sees, smoke, cards, nosand, nobuggy, scenery, wheel, road-ahead, endless, look-marks, traffic, replay-world, look-back, region, routes, region-traffic, region-room, region-view, noregion, diff engine.js: it
  must be identical; index.html differs only by the hand-added `body.mp` CSS).
- New detailed cars: the download goes in `models/` (not in git), its recipe in
  `scripts/models/cars.mjs`, then `node scripts/models/build-car.mjs <key>` writes
  `public/sim/models/<key>.glb.gz` and prints its `MODELS` entry; `.cache/models/<key>.json` has the
  dimensions and body profiles for its `roadSpec` (the collision hull comes from those). Rename
  materials there so `attachModel` finds them: `paint`, `glass`/`window`, `tire`, `taillight`. A
  steering wheel buried in a cabin mesh: `--probe <box>` lists the pieces in a box. Deterministic:
  rebuilding gives the same bytes. Start a recipe from `--list` (every part's path, material, size), and
  mind what the sim does with names: any material with `paint` in its name is repainted (a calliper called
  `..._paint1Mtl` went blue), a see-through one that is not named as a lamp (`lens`, `lamp`, `head`, `tail`)
  becomes a dark window, and only `decal_*` keeps a texture's cut-out alpha. The recipe has the tools for
  awkward sources (see the head of `cars.mjs`): `split` one material by place, `texSplit` paint out of a
  painted texture, `panes` for a missing window, `loose` / `merge` to lighten a mesh of many pieces. A new
  car also goes in `VEHICLES` (`lib/race/shared.mjs`) and `DEFAULT_PAINT` (`components/race-controls.tsx`).
- The race server (`server.mjs`: the hub, the records) loads `lib/race/*.mjs` once: a change there is not live
  until it restarts, while the pages are (#313: the lobby offered cars the running server refused). Only the lists
  of cars, grounds and weathers in `shared.mjs` are read again in development (`hub.setLists`, a few seconds after
  the file changes). A restart closes the open rooms and the Claude bridge's pairing: ask the super admin first.
- The tire's force is solved with the wheel's spin (`wheelSpin`, `scripts/patches/tires.py`, #327): a change to the force's
  curve (`Fx` from the slip in `stepCar`) must change it there too, or the wheels shake between slipping both ways at walking pace.
- A network's laps (#333) are best laps (`records`) of a driver of their own: `tnn:<autopilot id>` (a saved network, named and
  credited as the server has it: the hub's `netLap` asks `nets`, the autopilots' store) or `tnn:local:<user id>` (one not saved),
  with `net` ({ autopilot, name, creator, weights, h }). Anything that ranks or lists best laps tells the two apart by `net`
  (humans' have none). The sim sends them with `net` (`aiNetMark`: `AI.ident` while the driving weights are the saved ones).
  `net.image` is the maker's picture (#354, http(s) only: `cleanNet`); a record without one gets it in the hub's `#netPicture`
  (a saved network's owner from `nets.info`'s `owner`): it is for signed-in pages only, the public ones show no pictures.
- Normal driving and traffic (#383, `traffic.py` + `traffic-block.js`): a normal-driving network (`AI_CFG.style`) follows
  `aiLane` and the limits (`aiLimits`) where a racing one follows `aiLine` and `aiPace` (both give way to them while
  `aiNormal()`): **anything new that reads the line or the pace notes goes through `aiLine()` / `aiPace()`**, not the racing
  line's own fields. Its exams' kind has the normal penalties (`AI_PEN_N`) only in normal mode (`aiPenKey`: a racing training's
  kind is as before). The other cars a deciding car sees are `aiOthers()` (a try's car ahead, a traffic car's view, or the
  traffic for ours): a new kind of car that a network should brake for goes there. A traffic car is the rival's shape
  (`aiCarState`, swapped in by `aiRvSwap`) on a way of its own (`AI_PATH`, which `botPath` returns while it decides, with
  its caches, `TRAF_CACHE`, and its network's shape and settings, `TRAF_AI` / `TRAF_CFG`, swapped in): per-decision state
  kept in `AI` must be put back in `trafDecide` as `aiRvAct` does, and a new cache keyed by `botPath()` must be in
  `TRAF_CACHE`. Traffic is placed from the road's seed (`TRAF.rnd`): keep `Math.random` out of it (the module's runs compare).
  A car that had an accident (#386, `T.crash`: `trafCrash`, decided in `trafLate`) stays: nothing may take it away while ours is
  near (no recycling of it in `trafLate`, `trafRoll` leaves it where it is), it makes no decisions (`trafStopped`: never the brake
  pedal at a standstill, which is reverse), and out of the world its place is `T.crash.p` / `.q` in the world's own coordinates
  (`trafLeave` keeps it, `trafEnterCrashed` puts it back): a new way of taking a car out of the world or bringing one in
  must keep that. Only `trafFar` / `trafDrop` (a new car) clear it; its hazards are `trafHazards`.
- The look-ahead marks (#382, `look-marks.py`): what a network reads at a distance is a course point (`AI.look`, `aiLk`: 1 m
  apart), but anything drawn there goes through `aiLookPt(k, line)`, exactly that far ahead of the car between two points (drawn
  at the points, the marks hopped a metre every few frames and flickered). A decision made for another car (the rival's,
  `aiRvAct`) puts our `AI.look`, `aiLk` and `aiLd` back: a new per-decision array of what it looked at must be kept there too.
- A replay and the world (#384, `replay-world.py`): the tape (`rp.buf`) is of one world. Whatever makes the world another
  (a course, a ground, a road) goes through `regenerateWorld` or counts `WORLD_NO` itself, and `rpWorld` drops the tape; a
  world that only moves its origin (the endless road: `endShift`, `endBuild`) moves the tape's positions with it. On the
  endless road a replay moves the world (`endAround` from `playReplay` and `stopReplay`: `endShift` by any distance, further
  than the world is wide too, and backwards), so **`endShift` is not only the driver's car going forward 16 m**: what it
  moves must stand a jump of a kilometre and the jump back (the place the replay returns to, `rp.save.pos`, is moved
  there while `rp.on`), and nothing in a replay may count as driving (`endLap` doesn't run: the run's distance stands).
  A buffer of positions moved wholesale at a shift (the skid marks') must name its whole range to three.js
  (`clearUpdateRanges`, `addUpdateRange(0, …)`): `needsUpdate` alone sends only the ranges already waiting, and the rest
  stayed 16 m off.
- A region in a race room (#393, `region-room.py` + `region-room-block.js`, README: A region, In a race room): the room is on
  a map or on a region (`room.region` in the hub, a seed; `MP.region` in the sim, from `?region=` and the page's `region`
  message). **A position that leaves the sim or comes into it is in the world's own metres** (`mpWorldPos`: `car.pos` +
  `END.ox` / `END.oz`; the others' `pe.buf` holds them as they came, and `mpFrame` takes the origin off as it draws):
  anything new that sends a place to the room, or reads `pe.buf`, must do the same, and `pe.pos` is only good while
  `pe.shown` (the car is inside our 400 m world: `mpNear`). `mpHere()` says whether this sim is in the room's world (on
  its region, or on its map and not off on a road of its own): what goes to the room (`s`, `hit`, `repair`) and what is
  drawn of the others asks it, not `END.on`. The hub drops a state whose `rg` is not the room's region, and forgets the
  states it had when the room changes world (`#newCourse`): keep both, or a car shows for a moment in a world it isn't in
  (a region's start is near the middle, 0 0, where a track is). While `MP.region`, the room's map and ground wait
  (`mpSetCourse`, `mpGround`: nothing may rebuild the track's world under the region), and `endCan()` is false: the
  endless road and a region of one's own are not the room's, nor the region's traffic (`rgtReset`: each sim's cars are
  its own; traffic for a room would have to be the room's). A server started before regions sends no `regions` in its
  `hello` and no `region` in a room: the pages offer no region then (`regions$`, `room.region !== undefined`).
  Races there are on the room's route (`room.route`: `a`, `b` as `R.pointKey` writes them, checked by `cleanRoute`; the
  sim's `MP.route` and `MP.plan`, planned again whenever the region is built: `mpPlan`). **Every sim must plan the same
  legs from the two keys**: a change to `R.route` that depends on anything but the region and A and B (the tiles built,
  the car) breaks the races. The grid is `mpRegGrid` (what `mpGrid` does on a region: called again by `mpPlan` when the
  region or the route came after the race's start), the race's clock the route's (`REG.rt.t0` set to green in
  `mpRegFrame`), the progress `mpRegProg` (the planned length less what is left of the route as re-planned), the finish
  `rtArrive`'s first line (`mpRegFinish`: no record). What may move the car or change its route asks `mpRaceLock()`
  first (`rtOpen`, `rtLeave`, `rtRestart`, `mpGoto`): a new such thing must too. A route's best times are records on the
  "map" `region:<seed>|<A>|<B>` (the hub's `#at(r)`: anything that reads a room's records goes through it, not
  `r.map.id`; pages: `recordsAt`), sent as `run` by `mpRegRun` only for a run that counts and is the room's route. Their
  paths are not a lap's: a sample every 0.2 s (`RG.dt`, the hub's `ROUTE_TRACE_DT`: change both), x, y, z as steps from
  the sample before (the first from A's place: `mpRegTrace`, read back by `mpRegGhostFrame`), because a region's metres
  don't fit a lap trace's int16s; the leaderboard lists maps only, so these records don't show there.
- Routes in a region (#390, `routes.py` + `route-block.js`): a route is `REG.route` ({ A, B, key, legs, L, cum, turns }:
  legs are a road's metre points from `a` to `b` its way, `dir`), its run `REG.rt`. The stretch's points carry their leg
  (`REG.pk`, `REG.cur.k`: -1 off the route), so **a new way of making `TRACK` in a region must keep `rtWalks` first** or
  the car's route stops at the next junction. The planner (`R.route`) uses only the main roads and the local roads of A's
  and B's own tiles (and skips the junctions of any other tile's roads): keep it so, or a route depends on where the car
  has been (a test plans one in two regions with different tiles built). A route's record key is the region's seed and
  `R.pointKey` of A and B: a re-plan (the car left the route) changes its legs, never its key. region-gen.js is built into
  the simulator module (`moduleAsValue` in `lib/sim-module/build.mjs`: `__REGION_GEN`, which `regLoad` takes first): keep it
  plain top-level declarations with no imports, or the module's build throws. The planner is `addRoutes(R)` (exported,
  called by createRegion): it reads only what every region's R has (`edges`, `fine`, `edgesIn`, `branches`, `e.nodes`, the
  junctions through `junctionsAt` or `junctions`, `towns` if any), so a real place's R (region-data.js) gets routes by
  calling it; keep it so. The trainer (`scripts/routes/train.mjs`) drives through `sim.routeRun`: a change to what
  routeRun counts (arrival, the clock, giving up) is a change of its scores and exams.
- A region's motorway (#391, README: A region): edges are classes (`ROADS`: motorway, main, local, ramp) and may be
  one-way (`oneway`: a carriageway, a ramp): **anything that walks the roads goes through `R.branches(e, i, dir, back)`
  or skips the wrong way itself** (`back`: the way behind the car, which follows them backwards: `regWalk`'s). A
  carriageway has no `ctrl`: its points are the motorway's middle (`W.g`, kept) moved out by `W.g.off` along `W.g.NX/NZ`,
  and its heights are the middle's (`fine` makes them so): a ramp's end is one of those very points. Heights depend one
  way only: the motorway's on the main roads' coarse heights at its bridges (`b.low`, made with the region), a main
  road's on the motorway's fine ones (over it), a ramp's on both: never call `fine(main)` from the motorway's. A bridge's
  deck (`R.deck`) is a `BRIDGES` entry with a grade (`gr`: the top at `a` along it is `top + gr * a`, `deckAt` and
  `aiRoad`): anything else reading a deck's height must add it. The ground is not shaped for a road where it is on a deck
  (`R.skips`, `regRoads`), and `regDecks` makes `BRIDGES` (and `TRACK.bridges` for those the stretch is on, and the
  barrier's points, `REG.bar`, which `collideGates` keeps the car off) whenever the stretch is made, so a shift moves them. Local roads stay off the motorway, its ramps and a main road's bridge (200 m).
- A region (#388, `region.py` + `region-block.js`, README: A region) is the endless road's world (`END.on`) with `END.reg`
  set: the region's functions take over at the top of the endless road's (`endFill`'s roads, `endSlice`, `endLines`,
  `endFollow`, `endBuild`, `endPlace`, `endLap`, `endHud`, `endLim`...): **a new endless-road function that reads the one
  road (`END.X`, `END.Z`, `endGrow`, `END.bends`) needs its region side too**, or it reads a road that isn't there.
  `END.sCar` and `END.sl` are then points of the stretch (`TRACK.pts`; `REG.pe` / `REG.pi` / `REG.pd` say which road,
  point and way each is), so `endLim(s)`, `aiLimits` and the pace notes read the stretch as they read the road's.
  The roads come from `public/sim/region-gen.js` (no DOM, no THREE: loaded on demand, tested in node; the hills come in
  as `terrain`, the sim's `endTerrain`). Keep it deterministic and **order-free**: a tile's local roads come from its seed
  and the main roads alone and stay inside it, a main road's heights never depend on local roads (a test builds tiles in
  two orders and compares). A road's metre points (`fine`) are made when asked and dropped for the latest 400: never keep
  one and assume it is still the cached one. The tiles of roads (`edgesIn`) are the interface an importer of a real
  place gives the same edges and junctions through.
  A real place (#395, README: A real place) is `public/sim/region-data.js` reading `public/regions/<name>/` (made by
  `scripts/regions/import-osm.mjs`): the same R with `R.real`, `R.terrain(x, z)` (the sim's ground there instead of the
  countryside's hills, `regRoads`), `e.label` (its road number and name), junction ids `N<n>`, `e.ends[k]` as `{ node }`
  (no towns: code that reads `e.ends[k].town` must allow for none), classes `motorway` and `ramp` beside `main` and
  `local`, `e.oneway`. North is −z there (the projection), so the minimap is drawn north up (`mapB.s < 0`). The files
  keep OpenStreetMap's and Copernicus's attribution, and the card shows it while driving there: keep both.
- A region's distant view and towns (#394, `region-view.py` + `region-view-block.js`): everything there is drawn in the
  region's own coordinates less the world's origin (`rvPlace`, at every `endShift`), outside the world's square only
  (`rvMatOf` discards what is inside it: the world has the real ground there). The far ground's heights are the region's
  broad hills (`rvH`: `endTerrain`'s sum without its two finest ripples, or `R.terrain`): change `endTerrain`, change it. The
  houses come from `rvTile` (a tile's from its roads alone: keep it free of the order tiles are built in and of the car)
  and are solid (`rvHouseItems` from `endScenery`, which builds the world's tiles first, `rvWorldTiles`, in the module too):
  a change to where houses go is a change of what a drive meets. The fog in a region is the weather's times 3 and 8
  (`rvFrame`, each HUD frame): code that sets the fog (the editor, a weather) is overruled there while a region is on.
- Traffic on a region (#392, `region-traffic.py` + `region-traffic-block.js`): a region's traffic car has a route (`T.rt.pts`,
  `{ e, i, dir }` of the region's fine points; `T.g` its place along it in metres; `T.rt.jx` the junctions on it) and, in the
  world, a way of its own (`T.way`, botPath's shape with `limK` and `laneE`, which `aiLimits` and `aiLane` read before the
  endless road's): `trafDecide` takes `T.way` before the endless road's two ways. The traffic functions hand over to the
  region's at their top (`trafReset`, `trafFrame`, `trafLate`, `trafFar`, `trafState`; `trafEnter`'s place): **a new traffic
  function that reads the one road (`TRAF.pathF`, `trafAt`, `endLim(T.g)`) needs its region side too.** A way is in the
  world's coordinates: it is built again at every `endShift` (`rgtShift`). What makes a car wait at a junction is a car
  standing at its stop line in the cars it sees (`rgtHold`, in `rgtFrame`): a rule that holds a car back goes there, not in
  its controls. Junctions are known by the region's node ids (`T…` a town's square, `X…` a crossing, `A…` a local road's
  end, `D…` / `I…` #391's ramps, any other a real place's, #395, by the roads' classes): a new kind of junction needs its
  rule in `rgtCtl`. Its names are `rgt…` / `RGT` (#390's routes have `rt…`).
- The endless road (#380, `endless.py` + `endless-block.js`): while `END.on` the world's origin is `END.ox` / `END.oz` (a
  cell's ground is at x + END.ox, z + END.oz) and `endShift` moves everything by whole 16 m chunks: **anything new that keeps
  a position in the world between frames (a mesh, a particle, a remembered point) must be moved there too**, or it jumps 16 m.
  Each cell is built from its place in the world alone (`endFill`), so a strip built late is the same as one built at the
  start: keep it free of anything else (the order of building, the car). `TRACK` is then an open stretch with no gates
  (`TRACK.open`): code that reads `TRACK.gates[0]` must allow for none, and code that wraps round the course (`% n`) is only
  right away from the stretch's ends (the car is 120 m from its start, 450 from its end). The countryside's hills are
  `countryHeight`'s (`endTerrain` copies its sum, without the calm middle and the rim): change one, change the other.
  Not in the autopilot's training (`aiTrain` refuses), nor the map editor; in a race room outside races only, silent (no `s`,
  `hit` or `repair` goes out), and `mpGrid` leaves it. `COURSE` is a stand-in (`COURSE.endless`, never saved): whatever
  rebuilds the world for a course goes through `regenerateWorld`, whose `endOff` puts the course back.
  Its speed limits (`endLim`) and signs come from the road's bends alone (`END.bends`, `END.Rb`), a stretch at a time:
  keep a point's limit independent of when it is asked for (a test compares two orders), and the module's `endless`
  state and `endlessRun`'s `speeding` in step with docs/simulator.md.
- Bridges' earthworks (`scripts/patches/bridges.py`, after even.py): a bridged crossing keeps its two branches'
  heights apart (`bridgedCrossing`): any profile code that brings crossing branches to one height must skip it.
  Two underpasses of the road less than `CUT_JOIN` (150 m) apart, nothing bridged between, share one cutting (#378): each
  bridge's `bed0` is noted before any earthworks (the ground at its crossing − `CUT`), and each cutting ends halfway at the
  mean of the two (`Lc`, `hu`, 4 m more, `ext`, so no cell between is missed). A change to how deep a cutting is must
  change `bed0` with it.
- The scenery (#376, `scenery.py`): trees, pines, bushes and rocks are built with the circuit (`buildScenery` from
  `buildCircuit`) from the world's noise and the course's scenery strokes (ops tree, pine, bush, rock, clear, wild: no terrain,
  `applyOp` skips them); the solid ones are met in `collideGates` (`scnCollide`), so every place that steps the car (the
  autopilot's tries, its rival) meets them too; the workers build them without meshes. They keep clear of the course by
  `SCN.D` (the distance to it, from `groomTrack`): whatever else must stay clear of them is `scnRoom`'s to say. The grass
  (`GRASS`) is taken off the course there too: its colour no longer depends on how packed the ground is.
- Grounds (#308, `grounds.py`): the world's hills come from the ground: `COUNTRY` (earth or road) builds them with
  `countryHeight` (sand built dunes with `duneHeight`: since #373 there is no sand ground, `nosand.py`, and `COUNTRY` is
  always true; sand is only a surface, `M` = 1, in patches painted before #375, whose Paint sand brush is commented out
  in `index.html` by `nosand.py` for now. Don't offer it as a ground again anywhere: the lists
  are `GROUNDS` in `lib/race/shared.mjs` and in `lib/sim-module/api.template.js`); the road is always on earth (`COURSE.base` is 'earth' whenever
  `COURSE.road`). `setSurface` rebuilds the world when the landscape or the road changes and says so (true):
  don't rebuild again after it. Anything as wide as the road uses `ROAD_HALF` (6 m), not a number.
- The course editor builds every change while it is open (#326, `scripts/patches/live.py`): anything that
  changes the course must set `ed.wpDirty` (or `ed.opsDirty` for terrain strokes alone), and the editor's frame
  (`liveFrame`) rebuilds the world once it has stayed the same for 0.35 s and no waypoint is held (`ed.drag`) or brush
  painting; don't rebuild from an edit's own handler. Its messages don't say "built when you close the editor".
- The circuit generator's bridges (#326, `circuit-gen.js`: `twist`, `crossings`, `bridgesFit`) copy the sim's rules for
  bridging a crossing (`buildTrack`'s `crossBridge` and `fits`, `RAMP`): change one, change the other, or a generated
  circuit gets fewer bridges than it says. `bridges: 0` must keep giving the circuits as before (a test compares).
- Even-grade sections (`COURSE.even`, `scripts/patches/even.py`, last in the chain) are waypoint indices:
  anything that inserts, removes or refits waypoints must keep them pointing at the same stretch (`shiftEven`).
- The weather is `scripts/patches/weather.py`, after `glass.py` in the re-patch chain (it only touches the
  rendering setup, the frame loop, the Bots button's neighbour and the editor's fog lines). Its presets
  (`WEATHERS` in engine.js) and the race's list (`WEATHERS` in `lib/race/shared.mjs`) share their keys.
- Ground shaped along the course (banking, levelling, bridge ramps) must take its height between
  course points (`alongCourse`), not at the nearest one: they are ~1 m apart, and nearest-point
  heights make ridges across every slope (#292).
- The chat (#325): `lib/race/chat.mjs` (main room in the database, mutes) and the hub's `chat` / `chatDel` / `chatMute`
  messages; a race room's chat is `room.chat`. Only the server decides who is the admin (the signed ticket's `admin`):
  the page's delete and mute buttons are only a view. In a race, Enter in the sim posts `chatKey` to the page
  (`mp-block.js`): keep Enter free for it there (a wrecked car's Enter still repairs; Enter typed in one of the sim's
  own fields is that field's, `mpTyping`, #355).
- Best laps (#304): in a race (`?mp=1`) the timer's BEST comes from the server (`mpApplyBest`, from the
  room's `records`), not localStorage; anything that rebuilds the course or changes the car or ground must
  leave `loadBest` / `mpApplyBest` to set it. The server only takes a lap no longer than the time since the
  player's previous one (`lapMark`): reset it wherever the sim restarts its lap (a car, map or ground change). A network's
  lap may be up to `NET_SPEED_MAX` (4) times that (#353: Drive it at 2× or 4×): a faster speed in the lab must raise it.
- The ghost car (#310) is timed by our lap (`simTime - lap.lapStart`) and its path comes from the replay tape
  (`rp.buf`, `mpTrace`): keep `recordFrame` recording in races. It is see-through with a depth-only twin drawn
  after everything solid (`mpGhostDepth`), so only its nearest surfaces show; a model that loads later gets the
  same treatment from `V.onModel`.
- The autopilot (#311) trains on the player's own car with the real physics (`stepCar`, `collideGates`), so
  anything that keeps state between drives must be reset in `aiStartEpisode` (gear, revs, wheel spin...: two
  tries that start differently can't be compared), and it saves `H` / `C` when training starts and puts them
  back after every try: anything that rebuilds the world must call `aiHalt()` first (`regenerateWorld` does).
  In a race room it is off in races (`aiAllowed`, `mpGrid` halts it) and silent while it trains: no `s`, `hit`
  or `repair` goes out, and `mpLap` posts none of the autopilot's laps.
  Every try starts on the ground as built (`B`, and `AI.freshC` from `aiFreshGround` at the end of `generateTerrain`),
  not the worn one: anything else that builds how packed the ground is (`C`) must save it again there.
  Only the 16 m chunks `markDirty` noted since are copied back (`aiGroundBack`, `aiGT`): code that writes `H` or `C`
  must call `markDirty` for what it changed, and anything that sets them wholesale (`H.set`) must set `aiGT.all = true`.
  `aiDemoNow` looks at `courseKey()` again only when `TRACK` or the car changes (or a second on): whatever changes a
  demo line must clear `AI.demoCk`.
  The hidden layer's sizes (`AI_SIZES`, #316) are the server's too (`AUTOPILOT_SIZES` in `lib/autopilots/store.mjs`; a test
  checks they match): change both.
  The exam (`aiExamStart`) is what picks the best: keep it what a real lap is (the flying one: two laps, the second
  timed, nothing put back between), and a change of exam a change of `aiExamKind` (the best is examined again).
  Tests: `__sim.aiTrainSync(gens)`, `__sim.aiTry(weights)` (how a drive ends; `aiTry(w, 0, true)`: the exam's race
  with the rival), one generation per call from a timer (a long synchronous run gets the headless tab killed).
  The autopilot's rival car is a second car's whole state swapped into `car` and the globals for its steps (`aiRvSwap`:
  `car`'s own fields, `VEH`, `VIS`, `ENG`, `PRESSURES`, `CAR_HW/ZF/ZR`, `input`, `up/fwd/down`, `hitCooldown`, the room
  hooks): per-car state the physics or damage code keeps anywhere else must be added there, or the two cars share it.
  `car.isRival` marks it swapped in (no wreck screen, its own controls in `readInput`).
  Training on several cores runs this same `engine.js` in Web Workers over a stub DOM (`aiWorkerMain`, `AI_WK`): code
  at the top level of the engine must not depend on a real page (a value read from the DOM is a stub: `''` or 0), and
  anything a try depends on must reach the workers: the course, ground and car come from the localStorage copy they
  boot with (`aiPoolSpawn`), the network's shape and the car's settings from `aiPoolSetup`, the rest of `AI_CFG` /
  `AI_PEN` and the rivals with each job (`aiPoolPump`). A worker is used only when its ground hashes as the tab's.
- Driving a map alone (#329, `tracks.py`): the sim alone keeps one course (`sandbuggy.course`) and knows which map it is
  by `courseKey()` (and `carsim.track`); the browser's own course waits in `carsim.course.mine`. Its keys are not
  `sandbuggy.*` (the autopilot's workers boot with a copy of those). `/api/tracks` is public: send nothing more there
  than the sim needs (no `updatedBy`).
- The network's inputs (`AI_INPUTS`): a saved network's weights are in the order of its inputs there, so **a new input goes
  in without changing the order of those before it** (#379 put the road's `sides<d>`, `bank<d>` and `climb<d>` after the
  line's), and `aiX` must hold them all at once (64; 53 now). A new input also goes in `INPUT_NAMES` / `INPUT_HINTS`
  (`lib/tnn.ts`, the pages' drawings: a test compares the ids and counts), in the table of `docs/simulator.md`, in `AI_ABOUT`
  (or `AI_ROW` for a row of several distances), and, if it is a place or a direction, in `seeFrame`. The server's limits
  (`AUTOPILOT_LIMITS`: 40 ids, 4,000 weights) must fit every input into the biggest hidden layer. The road's heights for
  inputs come from `aiRoad()` (the ground as built, `B`, and the decks: the same in every try and on every core), never
  from `H` or `heightAt` (worn by the try under way).
- A saved network carries its configuration (#351, `net-save.py`): a new lab setting that shapes a training goes in
  `AI_CFG` (saved with it by `aiNetConfig`; unless it is this machine's own: `AI_CFG_LOCAL`) and must be read in
  `aiConfigRead` with its limits, or loading a network won't put it back. Its history is `AI.past` / `AI.pastHist` (lined
  up, one per earlier circuit) and `AI.fromGen` (`AI.from` is where a try starts): whatever starts a training over (`aiFresh`) or carries one elsewhere keeps them in step.
- Training that stops by itself must say why (#323, `scripts/patches/lab-stops.py`): call `aiStopped(why)`, or pass a
  reason to `aiHalt(drive, why)`, not a bare `aiTrain(false)` (that is for the user's own Pause). A flash alone isn't
  enough: the full-screen lab covers the sim. The training is driven by animation frames, and by `aiBgKick`'s message loop
  while the tab is hidden: a new per-frame step of the training goes in `aiTrainFrame`, which both call.
- The simulator as a module (#355, `/carsim.mjs`, `lib/sim-module/`): the engine's source goes whole inside a function whose
  parameters are the page's globals (`PAGE_GLOBALS` in `build.mjs`), as a worker's engine but in any JS: **a browser global
  the engine starts to name that Node lacks must be added to that list** (or the module throws a ReferenceError in Node where
  the page works), and top-level engine code must keep working on the stub DOM (the workers' rule). `api.template.js` reads
  the engine's functions and state by name (`simulate`, `aiTrack`, `aiObserve`, `aiPlaceCar`, `aiGroundBack`, `botPath`,
  `SETUP`, `lap`, `aiImport`, `aiExport`, `aiTrainSync`...): rename one, change it there; `test/sim-module.test.mjs` builds the module and uses all of it, and runs
  the first example of `docs/simulator.md` as written. That file is the developers' page and `/developers.md` both: a
  change to the module's API, the bridge's commands or its tools is a change there. The module never fetches or writes.
- Agents' accounts (`lib/agents/`, README: Agents with accounts of their own): an agent is the user `agent:<id>`, known by
  its key alone (`agentAuth`, a Bearer header; those routes read no cookie), and a person's session is never an agent:
  keep the two kinds of route apart (`/api/agents/me/...` the agent's, `/api/agents/claim` and `/api/agents/[id]/...` its
  owner's). **A network's lap on the leaderboard that an agent sent is only ever the server's own timing**: `exam` on
  `AutopilotStore.create`, which no request body reaches (`cleanTraining` drops a file's own `exam`); a new way for an agent
  to put a time on a board must go through `exams().submit` too. The exam (`sim.exam` in `lib/sim-module/api.template.js`)
  is what `docs/agents.md` promises agents to the digit: change its rule (the laps, when it gives up) and the page changes,
  and the times already saved were another exam's. It runs in a child process (`exam-run.mjs`) because a sim blocks a
  core for seconds and this process runs the races: never call `createSim` in a route. `docs/agents.md` is the page
  `/agents` and `/agents.md` both; a test checks every route it names exists.
- The arm sim (#359, a preview at `/arm`; README: The arm sim): `lib/arm/core.mjs` has no page and no drawing in it and
  takes the physics as an argument (MuJoCo, loaded: `M`), so it runs the same in a tab, a worker and Node: keep it free of
  the DOM, of `Math.random` and of the clock, **and of the engine's own `Math.sin`, `cos`, `tan`, `tanh`, `atan2`, `acos`, `log`,
  `exp`, `pow` / `**`, `hypot`**: browsers and Node round those differently in the last digit (an exam came out 0.05 s
  apart in Chrome and in Node), so core.mjs and train.mjs take them from `lib/arm/math.mjs` (fdlibm's, bit for bit Node 24's:
  a function added there must be checked against Node's the same way, and an expression reordered there is a change of
  every exam; a test pins their results and refuses any other `Math.` in those files; `abs`, `min`, `max`, `round`, `floor`,
  `sqrt`, `imul` are exact and fine). **Anything that changes what a drive does (the scene's XML: sizes, masses,
  motors, contact settings; the step; the joints' speeds; the scenarios' rules, placements or their dice) changes every
  network's exam**: the network that comes with it (`lib/arm/networks/grab.json`) must be examined again and its `exam`
  rewritten (a test compares), and the networks people saved (`arm_networks`, #362) keep the exam they had: it was another exam's. Settings there that were measured
  and are not to be "simplified" away: the fingers' equality (a cube drifts along their travel without it), the pads'
  stiff contact (`pad`) and 360 steps a second (a carried cube slides 16 mm at each start and stop without the first, 5 mm at
  240 steps), the tool turned against the base (fingers that turn with the arm close on a cube's corners and drop it), and
  the motors' speed orders (the arm lags 5 cm behind without them). The tray and the stack are shown two notes (`go`, `rise`: `sim.note()`, the
  car's line and pace for an arm) and their trainings start from a network written by hand (`handStart`): shown where
  things are instead, or from nothing, carrying a cube was not learned (README has what was tried). The notes are part of
  what a drive is for those networks: change `note()` or `OVER`, and `tray.json` / `stack.json` are re-examined. A network's weights are kept to the last
  digit (rounding changes the exam). MuJoCo's memory is not garbage-collected: `free()` a world when done with it (its
  data is used again by the next one) and never use it after; the views into its memory (`qpos`...) die when that memory
  grows, so `act()` and `pose()` look first: a new method that reads them must too. Inside core the axes are MuJoCo's (z
  up), outside the picture's (y up): `out3` / `in3`. A scenario is an entry in `TASKS`; the page lists them from there.
  `layers` is `forward` with the hidden values kept, for the page's drawing (`components/arm-net.tsx`): change one, change
  the other (a test compares). A speed-up of the training must leave a seed's training the same (a test trains twice,
  the second time shared out in fives).
  Two arms (#361, `ARMS`): the desk arm and Seeed's reBot Arm B601-RS, from its makers' published model (link offsets,
  masses, inertias, joint ranges, motor torques: keep them theirs; what is ours is listed above `B601` in core.mjs). Code
  that reads the arm's joints goes through the arm (`A.q`, `A.yaw`, `A.width`, `A.aim`, `A.put`, `A.nq`: the cubes follow
  its joints in qpos), never qpos[0..6] directly, and the desk arm's scene must stay as it was (a test compares; its
  network's exam is in grab.json). A network is for one arm (`net.arm`), and a change to either arm's drive is a change
  of that arm's exams (`b601-grab.json` too). The trainer (`train.mjs`) is the car lab's method (`aiNewGen` / `aiEndGen`)
  written apart: a change of method there is not one here, and the other way round. MuJoCo reaches the page from
  `public/arm/vendor` (copied on install by `scripts/vendor-three.mjs`, as three.js for the car's sim), not through the
  bundler. Headless checks: the page's engine is `window.__arm` (`__arm.sim`, `__arm.training`, `__arm.pool`).
  The B601 with a five-fingered hand (#372, `aero`): the Aero Hand Open from the MuJoCo Menagerie, written into
  `lib/arm/hands/aero.mjs` by `scripts/arm/aero-hand.mjs` (don't edit that file: run the script; a change to it, to `AH` or
  to the hand's own rules, `closing` and `held`, is a change of `aero-*.json`'s exams). Its joints follow the B601's six in
  qpos (`nq` 22) and its motors the B601's six position orders (`aim`); the drawing (`buildHand`) reads the same file, and a
  test holds its fingertips to MuJoCo's. Those two rules are the hand's alone (`A.closing?.`, `A.held ?? 0`): the other arms'
  exams must not move.
  Scenarios of one's own (#365, `lib/arm/scenario.mjs`): core takes a scenario as a key of TASKS or a scenario's file
  (`taskOf`; a network's: `netTask`, `task: 'custom'` with its `scenario`), so anything that did `TASKS[task]` goes through
  `taskOf`. Core's cube figures became each object's (`IT[i]`: `hz`, `foot`, `wide`, `inn`, `innZ`, `touchGap`); the
  built-in scenarios' are `CUBE_ITEM`, which must stay core's old constants to the last digit (their exams), and their
  trays, scene and placements keep their old code paths (only `T.custom` takes the new ones). A change to how a scenario is
  compiled (its slots, its placements' dice, the objects' masses, the rules' reading) changes the exams of the networks
  saved for such scenarios, and of `sort.json` / `b601-sort.json` (re-examine them: a test compares).
  A saved network's link is `/arm/<id>` (#364): the page is `components/arm-page.tsx` for both routes, and the sim knows
  the saved network on show only while it is that very object (`saved.net === shown`): a new way of putting a network on
  show goes through `putNet` (and a saved one sets `saved` too), or the Share button and the address bar go stale.
- The agent bridge is every signed-in driver's (#355), so its store trusts no caller: every page route passes the session's
  user id and the store refuses a pairing that isn't theirs; `list` / `take` (the agent key) see only pairings made with the
  super admin's session (`admin`); a new agent route must take a token or a claimed code, never a page id alone. The MCP
  server's tools (`lib/bridge/mcp.mjs`) and the stdio one's (`scripts/bridge-mcp.mjs`, also served as `/carsim-mcp.mjs`) are
  the same list (a test compares the names): add a tool to both. `/api/mcp` reads no cookie on purpose (its CORS is open).
- Claude bridge (README; every signed-in driver's since #355, the code-less access below the super admin's only; in production too (#346; `CLAUDE_BRIDGE=off` turns it off, `bridgeOn`; there `CARSIM_URL` is the site's)): to work in the super admin's own browser, ask them for the code (🤝 Agent → Connect) and
  `node scripts/bridge.mjs claim <code>`, then `node scripts/bridge.mjs state | screenshot | click '{"text":"Train"}' …`
  (screenshots are saved to a file to look at); `events` reads what they write. Commands are in `public/sim/bridge.js`.
  Or the MCP tools (`.mcp.json` → `scripts/bridge-mcp.mjs`): `sim_pair { code }`, `sim_state`, `sim_screenshot`, `sim_command`.
  The arm sim (#363): `/arm` loads `bridge.js` itself (an Agent button in its right column) and there the bridge's `arm {fn, args}`
  is `window.__armBridge` (`components/arm-sim.tsx`, `armBridge`): it goes through the page's own controls (`changeArm`, `train`...),
  so a new control the agent should have is a new `fn` there, and in the lists in `lib/bridge/mcp.mjs`, `scripts/bridge-mcp.mjs`
  and `docs/simulator.md`.
- Car against car (#322) is one contact, `ccSolve` (`contacts.py`): the bots' (`updateBots`), the other players'
  (`mpContacts`, mp-block.js) and the rival's (`aiCarContact`). Give it both cars as bodies (`ccBody`: a mass of 0 doesn't
  move) and put the velocities, yaw rates and moves it returns back on them; a new kind of car-to-car touch should
  use it too. In a race the others' `pe.pos` / `pe.q` are where they are now (carried on from 120 ms in the past by
  their speed and turn, `MP.lag` more for the trip), not where they were: anything that wants their last reported
  state reads `pe.buf`. Its states' `t` are on the other's clock (#345, the `ts` of `s`, the snap's 13th field), not ours:
  `pe.off` (ours minus theirs) converts, and `pe.rx` is when the last one came in.
- Tire smoke, dust and thrown ground (#367, `scripts/patches/smoke.py` + `smoke-block.js`): whatever a wheel raises goes
  through `wheelFx(fxSt(W), dt)` with `FX` filled in (where it touches, its heading, its speed over the ground, its tread's
  `wr`, its load, the ground under it): ours and the rival's (`emitFromWheels`), the bots' (`emitOthers`), the other players'
  (`mpPeerFx`, mp-block.js: from `v`, `w` and `sk` of their state), ours in a replay (`replayFx`: the tape's wheel rows end
  with the load and the ground's packing, after `camber`). A new kind of car on screen fills `FX` too, not `emit` by hand.
  Smoke comes from `W.slide` (the skid marks' measure) on asphalt and decks: change one's threshold, look at the other.
  A particle has its own colour (`emit(kind, …, r, g, b)`: no uniform to set when the ground changes) and is only drawn
  through `drawParticles` (each frame, after the camera: sorted far to near, the light taken from `sun` and `hemi` as the
  weather set them): a new weather needs nothing there. The particles are a picture only: nothing in the physics, the
  autopilot's tries or a race may read them, and they may use `Math.random`.
  Earth throws no ground, neither clods nor spray, only its dust (#370: Paul found its clods ugly): don't bring them back.
- Only cars with a 3D model (#377, `nobuggy.py`): twelve, the same keys in the same order in `VEHICLE_LIST` (engine) and
  `VEHICLES` (`lib/race/shared.mjs`), the first the default everywhere (`START_CAR`; a key that is not listed, such as
  `buggy`, `supra`, `bmw7` or `cayenne` from an old link or browser, gets it: `carKeyOr`). **A new car comes with its model**
  (`MODELS`, `public/sim/models/<key>.glb.gz`): don't list one drawn from `buildRoadCar`'s lofted body alone, and don't
  bring the four back. The buggy is still in the engine as the chassis it starts on (`car`, `BUGGY`, `buggy`, `rig`: the
  original's, and the patches' `VEH === BUGGY` branches), left by the boot before anything is drawn: nothing may show or
  drive it, and `VEH` is never `BUGGY` once the sim runs. Laps and networks of the four stay in the tables; whatever
  lists best laps or networks leaves out a car that is not in `VEHICLE_KEYS` (the hub's `#recordsMsg`, `Showcase.board`).
- Car damage is deterministic on purpose: a hit `[cx, cy, cz, dx, dy, dz, vn, kind]` gives the same dents on
  every copy of a car, which is how the other players see ours. Keep `dentBody` / `contactOn` /
  `shedParts` free of `Math.random` (flying debris's velocity may be random: it is not replayed).
- The tech specs page (#335, `/tech`): the cars' and grounds' figures are read from `engine.js` on the server
  (`lib/tech/specs.mjs` cuts `ROAD_CARS`, `BUGGY`, `car`, `ENG`, `PRESSURES`, `SURFACES`, `VEHICLE_LIST`, `SPLITS` and `DT`
  out by name and evaluates them alone): keep them top-level literals that need nothing else when they load
  (`test/tech.test.mjs` checks every car comes out). The physics text in `app/tech/page.tsx` quotes `stepCar`'s constants
  (the aids' slip limits, the damping ratios, the bump stop, the shift times...): change one, change the other.
- `window.__sim` already has getters (TRACK, VEH, BRIDGE): adding another of the same name to it
  with Object.assign throws at boot and the sim never starts.
- Headless Chrome here draws the sim at about a frame a second (software WebGL). To test races,
  step the physics instead: in the iframe, `__sim.step(n)`, `__sim.placeAtGate(i, back)`,
  `__sim.override = { throttle, brake, steer }`; and use `scripts/bot-driver.mjs` for a second driver.
- UI SDK: read `node_modules/@ui-sdk/react/docs/llms.txt` (and the component pages) before using a
  component; its parts are unstyled, styles live in `app/globals.css` (`.seg*`, `.cp-*`).
- shadcn components import `cn` from `@/lib/utils` (the CLI wrote `from "cn"`, an unrelated npm
  package: rewrite it if you add components).
- The interface (#320, README: The pages). The app: one dark theme, tokens and type classes in `app/globals.css`
  (`--human` orange is also the primary, `--tnn` cyan; `.display` / `.heading` / `.eyebrow` / `.num` / `.panel`); every
  page starts with `SiteNav`; a time is `.num`. Humans are orange and networks cyan everywhere: don't use them for
  anything else. The sim's own page: `public/sim/ui.css` restyles what the sim builds (every rule starts at `body`:
  the sim's `<style>` blocks come later in the page and would win by order), `public/sim/ui.js` adds the rail. The
  sim's buttons listed in `ITEMS` there are moved off the screen and shown as stand-ins in the rail: **a new button in
  the sim needs an entry in `ITEMS` and in the `body.ui-rail #…` list of ui.css**, or it sits on top of the rail.
  The stand-ins copy the button's text, `.on` and whether it is displayed, so keep those meaning what they do.
  Public pages (`/`, `/leaderboard`, `/networks`) are seen without signing in: names through `publicName`, nothing
  from the database that a visitor should not see. `courseKey` in `lib/showcase/store.mjs` is the sim's: change
  one, change the other (`test/showcase.test.mjs` compares them).
- The car's setup (#332, `setup.py`, the Car setup drawer in `ui.js`): change the drive, the split or the pressure through
  `setSplit` / `setDrive` / `setPressure` (they keep it for the car and restart a training under way), not by writing
  `car.split`, `car.awd` or `car.pIdx`; a car's own values are its spec's (`split`, `awd`, `pIdx`). `tireFigures` repeats
  `stepCar`'s sums for the tire on the ground (patch, sinking, rolling drag, grip): change them there, change them here,
  or the drawer explains a tire the sim doesn't have. The drawer's buttons and slider blur once used (Space and the
  arrows are the car's).
  A drawer down the sim's left side is under the room's panel in a race room: `ui.js` tells the page (`drawer`), which
  moves its panel away (`onDrawer` in `components/race-room.tsx`); another drawer there must be counted in that message.
- A lap to follow (#340, `follow.py`): the lap followed is `aiDemo`'s (per course and car, `sandbuggy.ai.demo.*`, sent to
  the workers with the rest of `sandbuggy.ai.*`); set it with `aiFollow(id)` / `aiDemo(trace, meta)`, which clear the
  line's and the notes' caches. The driver's own lap is `carsim.lap.<course>.<car>` (not `sandbuggy.ai.*`: a 7 kB trace
  would go to every worker): kept in `finishLap` by `aiKeepLap`, only laps `aiLapClean` passes; anything else that ends
  a lap for the driver must call it too, and anything that moves the car within a lap must stay visible to it on the
  replay's tape (a jump, a stop). The review (`aiMapCmp`) reads `AI.map` and the lap's profile at the same line points.
- The read-out top left (#350, `hud.py`) is built once (`hudBuild`) and then only updated: the tires' picture by
  style, the two lines when their text changes. Its markup needs `public/sim/ui.css` (`body #hud …`). The speed, the
  revs and the gear are the dial's (`drawGauge`): don't put them back there.
- Cards over the drive are small (#369, `cards.py`): the timer shows the time, the last lap and the best one; anything more
  for it goes in its opened part (`MP_FOLD.more`, a click on the time), not in the card as it stands (a race's own line,
  `LAP 2 / 5`, is the exception). The dial is drawn on its 440 px canvas for 110 px on the screen and the minimap on its
  190 px for 95: a mark added to either is sized for that (four, or two, canvas pixels to one on the screen). Whatever is
  placed against the dial (`#gauge`) must look at the damage card too (`#dmgWrap`: it is the taller since).
- Cards over the drive keep their size (#368): a figure that changes while driving goes in a field as wide as its widest
  (`padStart` in a monospace font, `white-space: pre`), never straight into a centred or shrink-to-fit box: the read-out's
  lines (`updateHud`, which also keeps the panel as wide as its longest line so far), the gate's distance (`#dist`), and
  what the network sees in a duel (`sees.py`: a value through `shown` / `txt`, a label through `seeLab` with a key of its
  own, which keeps its element, measures it only when its text changes length, and glides it where it makes room for
  another: don't place a label by hand or estimate its width from its characters).
- The sound (#343): mute through `setMuted(on)` (`sound.py`), not by writing `muted`; M is handled first in the sim's key
  handler, before the editor's and the replay's returns: a key that must work everywhere goes there. Keys pressed in a
  page around the sim (the race room's panel) don't reach its frame: pass on the ones that matter (`SimHandle.mute`).
- Dev server: `npm run dev` on port 7001 (3000 is the admin). `next.config.ts` is read at start: a change to it
  (the `/drive` and `/lab` redirects, now to `/lobby`) needs a restart.
- No standalone sim: `server.mjs` redirects `/sim/index.html` to the lobby unless the browser loads it in a frame
  (`Sec-Fetch-Dest: iframe`): race rooms and the map editor. A headless test that opens the sim must put it in an
  iframe (or send that header).
- The database (#318, README: The database): Postgres, `DATABASE_URL` in `.env.local`, the container from
  `docker compose up -d` (port 5554). Tables in `lib/db/schema.mjs`: change it, then `npm run db:generate` and commit
  the new file in `migrations/` (the server applies it at its next start). The stores are async (`await
  mapStore().get(id)`); the hub is not: it reads maps from `lib/maps/live.mjs` (kept current by the store's NOTIFY:
  any other way of writing a map must announce it too, `MAPS_CHANNEL`) and best laps from memory (`RecordStore`:
  `load()` at start, each new best written through). New server-side data goes in a table, not in a file. Tests
  that need it take a schema of their own from `test/db.mjs` (never the app's tables).
- The super admin's dashboard (#357, `/admin`, `lib/dashboard/store.mjs`) has the people's emails (table `users`): nothing of it
  goes to a public page or route. Its writes (`noteSignIn` / `noteSeen` in auth.ts, `noteExam`) never fail a sign-in or a
  request: keep them fire-and-forget. A new place where the server runs an agent's network should `noteExam` it too.
- Maps from the dev box to production (#371): there is no way into production's database from here. A map travels as its
  course file in `scripts/maps/<name>.json` (the dev database's course, exported), which every server adds once when it
  starts if it has no map of that name or id (`lib/maps/seed.mjs`, noted in `app_meta`: `maps_seeded`). It never
  overwrites: a newer course for a map production already has needs the super admin (the app's editor, or a file).
  The file's name is the map's (`mapNameOf`), and its id must come out as the dev map's (best laps, duels and saved
  networks' links go by it).
- Maps: only the super admin (`lib/admin.ts`) may write them; every write path (`app/api/maps`) checks
  `session.user.admin` on the server. To test as the admin locally, sign a session cookie with
  `AUTH_SECRET` (`@auth/core/jwt` `encode`, salt `authjs.session-token`, claims `provider: 'google'`,
  `email`, `emailVerified: true`).
