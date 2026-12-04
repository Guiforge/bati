# Village engine perf: build plan

Written 2026-11-29 from the Fairphone 6 measure of the same day
([`M8-20261129-direct/summary.md`](M8-20261129-direct/summary.md)), [`open-js.md`](open-js.md),
[`pans.md`](pans.md) and a read of the renderer and of expo-image's and Glide's Android code.

Version 3. The first draft was audited by a fresh reader against the code and the raw dumps; the
audit refuted its main claim, and the section "What the audit changed" says what moved. Version 3
adds when we measure (four device sessions, two certain), an estimated gain per item, who works in
parallel, and a table of ideas taken from other engines with one new item, 2.5. Each line below is
tagged: **[data]** read in a dump, **[code]** read in source, **[model]** computed by rung 0's
decode model, **[guess]** inferred and still to prove. Nothing here was re-run on a device.

After session B the map should run at about 30 ms a frame instead of 400, use roughly half the
memory, and open about 800 ms sooner, with two phone sessions and two full jest runs in total.

## Progress (2026-11-29, owner away, decisions in [`DECISIONS.md`](DECISIONS.md))

Coded, not yet on a device (the phone was not connected):

- **0.4** `scripts/iso/perf.sh` takes the map frame from `wm size` instead of `uiautomator`, waits for the
  `[bati-perf] ready` mark only, waits out the life read from `quality.json`, dumps `gfxinfo framestats`,
  and saves each pan pass's logcat. `perf-summary.sh` gains "Textures and frame stages" (Texture,
  RenderTarget, budget, `Bitmap (malloced)`, stage medians). Zoom-level mark: `markLevel` in
  `dev/perfMarks.ts`, called from `useCamera` on each level change. No Glide keep rule is needed: no R8
  rule strips `Log` calls (`android/app/proguard-rules.pro`, Glide 5.0.5 consumer rules).
- **0.5** `M8-20261129-direct/summary.md` corrected (163 MiB at the open, stage medians).
- **1.6** Life 15 / 60 / 30 s; the `cli-life` pin back to 4 waves.
- **1.4** `World.tsx` passes the quality's decode cap; effect sheets carry a decode size.
- **1.2, done through the decode hint instead of a re-bake**: `zoom.worldDecode` in `layout.json`
  (outer rows 0.5, inner day 0.7, inner night 0.5), applied in `World.tsx` and in rung 0's decode model.
  Files and APK unchanged, masters untouched, one number to undo. World MiB at level 12, density 3
  [model]: zoom level 1, day 122 to 95, night 122 to 68; zoom level 0, 98 to 36 (day) and 25 (night);
  levels 2 and 3 unchanged, because the file size caps the decode there.
- **2.5** `ready` waits only for hosts within the opening view plus a quarter screen
  (`loadGate.seal(skip)`); the atelier bridge still waits for every host. Pure `reachRect`, `viewRect`,
  `intersects` in `src/engine/core/reach.ts`, tested.

Measured on the Fairphone 6 (29/11, evening), then coded:

- **Session B, M9** (`perf/M9-20261129`, all of the above): process start to `ready` 1 976 ms
  (2 850), map delta 1 399 ms (2 350), compose 177 ms (449). Textures 87.6 MiB at the open, which
  rests on zoom level 0; the first gesture settles on level 1 and textures go to 170.6 MiB (every
  image at its file size), sync 200 ms, p50 400 to 450 ms. Life now stops at 60 s.
- **1.1, hardware bitmaps** (`perf/HW-20261129`): Glide 5 makes them opt-in and nothing opted in
  (218 of 218 "disallowed by caller"). With the opt-in, same scene at level 1: texture cache 18 MiB,
  sync 1 ms, p50 34 ms in life and pans, malloced bitmaps 18 MB. Shipped as a `hardwareBitmaps`
  prop added to expo-image at postinstall, set only by `MapImage` (DECISIONS rows 9 and 12): the
  share cards' software Canvas refuses hardware bitmaps.
- **Level 1 decodes at 0.7** (was 1.06): memory, not frames, is the reason now (PSS 557 MB after
  pans with hardware bitmaps). DECISIONS row 10.
- **3.1 `visibleSet`**, pure and tested, wired to nothing yet (DECISIONS row 11).
- **3.1 wired** for zoom levels 2 and 3 (DECISIONS row 13): off-view scene hosts decode at level 1.
- **The pan growth is not art** (DECISIONS row 14): gralloc stays flat while Skia's Scratch textures
  grow 2 to 52 MiB. `perf.sh` now rests after the pans and pans again, and the summary shows Scratch
  and PSS, to tell a bounded cache from a leak.
- Waiting for the phone (a built APK of the commits up to 3.1 has to be rebuilt and installed):
  the M10 `perf.sh` run (level 1 at 0.7 with hardware bitmaps, max zoom with 3.1, the Scratch probe,
  the quality levels), and a share-card capture to confirm it still renders.
- Deliberately not done: 1.7 (securing pass, row 15), 3.2 and phase 4 (rows 13 and 16), 2.2 (cut).

Measured on the Fairphone 6 (29 to 30/11, night), then coded:

- **M10** (`perf/M10-20261129`, hardware bitmaps plus level 1 at 0.7): life 3 577 frames in 60 s,
  1.5 % janky, p50 34 ms; pans 5 to 6 % missed deadlines, p90 about 50 ms; process start to ready
  2 001 ms. Skia's Scratch textures are a bounded cache (80.6 MiB after pans, flat at rest and
  through one more pass). PSS 465 MB at rest, 525 to 584 after pans.
- **Max zoom** (`perf/MAXZOOM-20261129`, through the dev route's new `zoom=`): frames hold (p50 34 to
  36 ms, no upload); render targets grow 14.8 to 74.3 MiB over six pans; PSS 494 to 600 MB.
- **Coded since, not yet on a phone:** the open decodes each image once (the window's level before
  layout) and an unchanged rest re-renders nothing; probe switches on the dev route
  (`probe=noshadow,nofilter,nofar`) to attribute the render targets; the host breakdown in jest
  (`perf/hosts-12-night.md`: 654 React hosts, about 1 012 native views); the owner's two bugs: the
  night vignette now covers the whole map (it was sized to the opening screen), and traders no longer
  stand on the fire's veiled cells (first fix too broad, it removed two villagers; narrowed to the fire).
- **Full jest** (30/11): the suites tonight's commits moved are re-pinned with their reason or fixed;
  the eight red before tonight (HANDOFF list) are left to the securing pass.

### Next phone session (one install of HEAD)

1. `maxzoom.sh <dir>` four times: no probe, `&probe=noshadow`, `&probe=nofilter`, `&probe=nofar`;
   once by day. Decides 4.1 (blurs) and DECISIONS row 22 (bake the night sheets if the filter holds
   15 MiB or more).
2. `perf.sh <serial> M11`: open marks after the single-decode fix, a third and fourth pan pass for
   the native heap growth.
3. Look at the night map while panning (the vignette frame) and at the campfire by night.
4. A share card: it must still render (software bitmaps outside the map).
5. PSS of the Village tab without the map, the basis DECISIONS row 19 proposes. Done on the dev route (DECISIONS row 28, 178 MB); the real tab cannot drop its map by adb.
6. With `trace_processor_shell` on PATH (DECISIONS row 23, the owner's to install), re-run
   `perf-summary.sh` on M9 and M10 for the jank types.

Corrections found while coding:

- World and ground tiles never registered with the load gate, so they never held `ready`. 2.5 only
  frees off-view buildings, decor and actors: its gain is smaller than the 200 to 400 ms estimated.
- Rung 0 counts no world tile (`terrain` has `images: 0` in `src/engine/scene/costs.ts`), so
  `engine budget` cannot show 1.2. Counting them belongs to 1.7, at the securing pass: it moves every
  `decodedMb` pin by about 100 MB.
- 1.3 is replaced by DECISIONS row 6: the outer tiles stay mounted.
- 0.6 (max zoom) is read on the B install, not A (DECISIONS, plan corrections).

Units: `gfxinfo` prints MiB and labels them MB. This page says MiB.

## Where the frames go

- **[data]** The budget is twelve screens: `Max resource usage: 133.06MB (x48)` is
  1116 × 2484 px × 48 bytes = 126.9 MiB. The same cache also holds 12.8 MiB of render targets in
  18 entries (M5: 1), so textures have about 114 MiB.
- **[data]** Textures: 163 MiB in 225 entries at the open, 226 MiB after 18 swipes, same entry
  count. `Bitmap (malloced)`: 168.5 MB at the open, 261 MB after the pans. Max zoom was never
  measured: pans do not change the zoom level.
- **[data]** Per-frame stage medians (`framestats` in the three `M8-20261129-aborted-*` folders,
  117 frames each): the sync stage takes about 180 ms against 0.6 ms at M5; UI thread work is
  16.4 ms (M5: 8.0); draw 14 ms and swap 16 ms, as at M5. The regression is the sync stage. "Slow
  UI thread" on 94 of 102 pan frames is the UI thread waiting on it, not a second cause.
- **[code]** The bitmaps are software and mutable (Glide's `Downsampler` sets `inMutable`).
  **[guess]** HWUI uploads a mutable bitmap as a texture during sync for every node in the tree,
  on screen or not; over budget, they are purged after the frame and uploaded again on the next.
  163 MiB in 180 ms is a plausible upload rate. This is why life runs at 5 fps: any one animated
  host makes a frame, and every frame pays the full upload.
- **[model]** The 12 world tiles are 1257 × 2124 px files on a 591 × 999 dp layout, 10.2 MiB each,
  122 MiB together: 54 % of the map at the opening zoom. They are capped by their file size, so no
  decode factor above 0.71 shrinks them. Whole map by decode factor, level 12, night, density 3:
  0.5 → 91, 0.636 → 148, 0.7 → 177, 1.0 → 219 MiB.
- **[guess]** At the opening zoom (0.69) or closer, only 6 of the 12 world tiles can reach the
  screen. The other 6 (61 MiB) are decoded, uploaded and awaited by `ready` for nothing unless the
  hero pinches out. Rests on `scene.bounds` standing for the island; check `ground.area`.
- **[code]** The decode-size hint *is* wired: `source.width/height` becomes Glide's `.override()`
  (`expo-image/.../records/SourceMap.kt:145-150`), so `zoom.decode` and `decodeCapPxPerDp` are real
  levers. Two holes: `World.tsx:41-47` passes a `null` cap, so the cap never reaches the world
  tiles, and `Effects.tsx` (lines 114, 197, 310) passes no size, so effect sheets decode at view
  size.
- **[data]** Life is three times the spec in all three levels: 45 / 180 / 90 s in
  `content/village/map/quality.json` against SPEC's 15 / 60 / 30 s. Only `lifeAfterTouchMs` drives
  it; nothing re-touches the clock.
- **[data]** The open: compose 449 ms (mask decode, [`open-js.md`](open-js.md) row 1, not fixed),
  then 1 378 ms from first commit to ground loaded, the largest piece. `ready` waits for every
  image host of the first frame (`VillageMap.tsx:352-356`), off-screen world tiles included.

## Done means (Fairphone 6, `.perf`, level 12, night, `rich`)

| Measure | Today | Target | Measured in |
| --- | --- | --- | --- |
| Textures at the open | 163 MiB | ≤ 95 MiB (or textures + render targets ≤ 108) | B |
| Sync stage p50, slow-upload frames | 180 ms, every frame | < 2 ms, 0 | B |
| Frame p50 in life and pans | 400 to 500 ms | about 30 ms (M5's level) | B |
| Frames 65 s after the last touch | 5 fps until 180 s | 0 | B |
| Process start to `ready` | 2 850 ms | ≤ 1 580 ms | B |
| PSS at the open, after pans | 495, 609 MB | ≤ 283 MB, flat within 5 % | B, C |
| Textures at max zoom | not measured | ≤ 95 MiB | A, then C |
| Janky frames in pans | 100 % | ≤ 1 % (SPEC) | D |

The last row is not phase 1's to deliver (session D, and only if B leaves it red): M5 panned at 5 to 6 % janky with 62 MiB of textures and
756 views, and UI thread work has doubled since.

## When we measure

Two phone sessions are certain, two are conditional. No emulator session at all: the emulator
cannot judge the texture budget (different GPU, different screen), and the phone gives the verdict.
Each session is one `.perf` build and about an hour.

| Session | When | One build of | What it answers in one sitting |
| --- | --- | --- | --- |
| **A** | once, at the start | the current code, plus the repaired `perf.sh` and a `cam.level` mark | why hardware bitmaps are declined; each image's real decode size; what grows in pans; **max zoom textures** (decides phase 3 now, not later); what the 18 render targets and 1 693 views are (feeds phase 4); `perf.sh` runs to the end |
| **B** | once, after phases 1 and 2 are all coded | everything from phases 1 and 2 together | textures, sync stage, frame p50, life stops at 60 s, open marks, PSS |
| C | only if A said max zoom is over budget | phase 3 | textures at max zoom, PSS flat across pans |
| D | only if pans still miss 1 % after B | phase 4 items picked from A's breakdown | pan jank, views, UI thread work |

Rules:

- **Nothing is measured between sessions.** Each phase 1 item is checked against rung 0's model
  (`npm run engine -- budget --json`, a few seconds) and world tile quality on `engine png`
  captures, day and night. No device for either.
- **Session A carries every question that needs the current build**, so no later session exists
  just to look something up. The three Glide log probes, the pan growth, max zoom and the view
  breakdown all run on the same install.
- **Session B bundles all of phases 1 and 2.** Cost: if it fails, the bundle hides which item fell
  short. Mitigation: session A's per-image decode log gives a before, session B's gives an after,
  and rung 0's model gives the per-item attribution. A failed session B costs one extra session,
  which is still fewer than one per item.
- **Jest**: targeted suites while working (`npm run test:quick`, or the suite named by the task).
  The full suite runs twice in the whole plan, through `scripts/iso/team/heavy.sh`: once before
  session B's build, once before the final push.
- **Gradle**: one build per session, `./gradlew --stop` after it. If Glide's verbose log calls
  turn out to be stripped by R8, the keep rule goes into session A's build up front rather than
  costing a second build (check `android/app/proguard-rules.pro` and Glide's consumer rules before
  building).

### Session A checklist

Answer each in `summary.md`.

- **0.1 Hardware bitmaps, first.** `adb shell setprop log.tag.HardwareConfig VERBOSE`, cold open,
  read logcat: Glide logs why it declines a `HARDWARE` config (caller, SDK, app state, exif,
  dimensions, file descriptors). Nothing in expo-image forbids them **[code]**. If they can be
  switched on, they are neither uploaded per frame nor **[guess]** counted against the twelve
  screens: the 180 ms sync would go without changing a single decode size, and the malloced copy
  (168 to 261 MB of PSS) with it. Graphics memory stays, so phase 1 still matters for PSS.
- **0.2 What decodes at what size.** `adb shell setprop log.tag.Downsampler VERBOSE`, cold open:
  Glide logs each decode's source and target size. Settles that the hint is honoured, and gives
  the real per-host list to set beside rung 0's model, the "before" for session B. Unknown for both
  probes: whether R8 strips these log calls in `.perf`; see the Gradle rule above.
- **0.3 What grew in the pans.** Same entry count, 63 MiB more, zoom level unchanged: unexplained.
  Read `cam.level` at each settle; take `gfxinfo` and `meminfo` after one tap with no pan, then
  after each pass.
- **0.6 Max zoom.** `gfxinfo` textures at zoom levels 2 and 3, which no dump has: decides phase 3.
- **0.7 Render targets and views.** What the 18 render targets are, and the 1 693 views by kind:
  feeds phase 4.

Pass criteria of A: `perf.sh` runs to the end with the map alive; 0.1 to 0.3, 0.6 and 0.7 each
answered in `summary.md`.

### Pass criteria of B, C and D

- **B**: textures at the open at or under 95 MiB, sync p50 under 2 ms, 0 slow-upload frames, frame
  p50 about 30 ms in life and pans, 0 frames 65 s after the open, first commit to ground loaded
  measured again (it is decode volume, the same lever), PSS and the open marks read.
- **C**: textures at or under 95 MiB at max zoom, PSS flat within 5 %.
- **D**: pans at or under 1 % janky.

## Estimated gain per item

Every figure is an estimate; the tag says where it comes from. Gains on textures overlap, so the
table also gives the running total.

| Item | Effort | Estimated gain | Confidence |
| --- | --- | --- | --- |
| 0.4 `perf.sh` without `uiautomator`, stage medians in its summary | S | no runtime gain; makes sessions B to D one command instead of a hand script | sure |
| 1.1 Hardware bitmaps, if a switch exists | S | sync stage 180 ms to about 0, so frames from 400 ms to about 30 to 45 ms; PSS minus 170 to 260 MB (the malloced copy) | [guess], decided by session A |
| 1.2 World tiles at half resolution | S | world 122 to about 31 MiB: minus 92 MiB; APK a few MB smaller (not measured) | high [model] |
| 1.3 Six outer world tiles only when zoomed out | S | minus 61 MiB alone; minus 15 MiB once 1.2 is in (the two overlap) | [guess], rests on `ground.area` |
| 1.4 Close the two hint holes, choose `zoom.decode` and a `rich` cap | S | about minus 20 to 30 MiB on the non-world art (about 97 MiB) | [model], factor to choose |
| **1.2 to 1.4 together** | | model total 219 to about 85 to 95 MiB, under the 114 MiB left for textures; on the phone 163 to probably 70 to 90 MiB | medium [model] |
| 1.5 RGB_565 on opaque world tiles (fallback) | S | minus 15 MiB after 1.2; excludes 1.1 | low need |
| 1.6 Life 180 s to 60 s | S | two thirds less animated time per open, so battery; no frame gain | sure [data] |
| 1.7 Rung 0 budget in the phone's units | S | no runtime gain; catches a texture regression in jest, which is what keeps device sessions rare | sure |
| **Phase 1 on frames** | | sync 180 ms to under 2 ms, frame p50 400 to 500 ms to about 30 ms (M5's level), slow uploads 0 | high if under budget [data: M5 had 0 uploads at 62 MiB] |
| **Phase 1 on the open** | | first commit to ground loaded 1 378 ms to roughly 700 to 900 ms (less than half the pixels to decode, six images fewer to wait for) | [guess] |
| 2.1 Masks out of the first compose | S | compose 449 ms to about 150 ms: minus 300 ms | high [data: 335 ms on V8] |
| 2.2 `planWave` after the `ready` frame | S | under 5 ms; likely cut | low |
| 2.5 `ready` waits for the opening frame only | S | 200 to 400 ms on the open on top of phase 1 (the map shows while far tiles still decode) | [guess] |
| **Phases 1 and 2 on process start to `ready`** | | 2 850 ms to roughly 1 900 to 2 100 ms; the 1 580 ms target probably needs 4.3 as well | [guess] |
| 3.1 to 3.3 Visible-set decoding | M | max zoom from a modelled 370 to 430 MiB to at most 95; sharp art when zoomed in; PSS flat in pans | needed only if session A says so |
| 4.1 Remove the 18 render targets | S to M | 12.8 MiB of the budget back; fewer offscreen passes per frame | [guess] |
| 4.3 Shadows baked in the ground, overlay pins as images | M | 8 Svg and 57 paths less; first frame minus 100 to 200 ms of raster | [guess, from M5's 298 ms] |
| 4.4 Static layers snapshotted | L | views 1 693 to a few hundred; UI work 16 ms to about 8 ms; the lever for the 1 % pan target | [guess] |
| 4.5 Scene cache, atlas | M | small; kept only as a note | low |

## Who works in parallel

Repo limits that shape it: at most 2 subagents and 2 heavy commands at once, one Gradle, and any
agent that changes branch works in its own worktree. Tracks are cut by the files they touch, so
two tracks never edit the same file. Sonnet codes, per the standing rule; the lead merges.

| Wave | Track 1 | Track 2 | Meanwhile, no agent needed |
| --- | --- | --- | --- |
| **1, before session A** | `perf.sh` repair and the `cam.level` mark (`scripts/iso/perf.sh`, `dev/perfMarks.ts`) | 2.1 masks (`tools/engine/generate-masks.ts`, `generated/masks/`): needs nothing from the phone | owner decides life at 60 s and looks at half-resolution world captures from `engine png` |
| **Session A** | build from track 1 only, so A stays a clean "before" | 1.2 world tiles re-bake (assets and `map/art.json`): does not touch Gradle or the phone | |
| **2, after session A** | textures in the renderer, one agent in sequence because they share `World.tsx`: 1.1 hardware bitmaps if A found a switch, 1.3 outer tiles, 1.4 hint holes and factors, 1.6 life | if A says max zoom is over budget: 3.1 `visibleSet`, a pure function in `src/engine` with its jest test, no renderer file. Otherwise: 4.3 shadows baked into the ground tiles (build side only) | |
| **3, merge** | 1.7 rung 0 budget (`budget.ts`), last because it pins the final figures | 2.5 (`ready` group) | full jest once, then the build for session B |
| **Session B** | | wiring 3.1 into the renderer can start (it will go to session C) | |

What cannot run in parallel: anything on the phone (one device, one Gradle), and 1.3 / 1.4 / 1.1
with each other. What this buys: sessions A and B are the only waits; by the time B's verdict is
in, phase 3 or 4.3 is already half written.

## Ideas taken from other engines

Five ideas from the comparison; the plan uses four, and the table says where.

| Idea | From | In the plan as | Status |
| --- | --- | --- | --- |
| Nothing off-screen costs anything (viewport culling) | melonJS, PlayCanvas, reintech | 1.3 (static, by zoom level: the six outer world tiles), then 3.1 and 3.2 (visible set, off-screen animations paused) | used, in two steps |
| Level of detail by distance | PlayCanvas LOD, mipmaps | 1.2 (far backdrop at half resolution), 1.4 (`zoom.decode` factors, already built in G5-09) | used |
| Declared asset groups: a first-frame group, the rest after | Egret, PlayCanvas, GDevelop | **new item 2.5**: `ready` waits only for the image hosts inside the opening frame, not for every host of the map. The opening camera is known at compose time, so the group is a pure filter over the scene and a test can hold the list | used, new |
| Static batching, `cacheAsBitmap` | PlayCanvas, Egret | 4.3 (shadows baked into the ground tiles), 4.4 (static layers snapshotted per village state) | used, late on purpose: only if session B leaves the pans red |
| Texture atlas | Egret TextureMerger, melonJS | 4.5 | parked: an atlas decodes whole, the gain on memory is uncertain |
| On-device stats HUD | PlayCanvas mini-stats, LittleJS | not built. `perf.sh` writes the same counters to a file from one command; a HUD needs someone watching the phone, which is the cost this version removes | replaced |
| Object pool | melonJS, A-Frame | already there (fixed effect seats, rotating families) | nothing to do |

Not taken: a per-frame JS loop, an ECS, WebGL or Skia, physics, skeletal animation.

## Before session A (half a day, no engine change)

Only two things are written before the first build; the probes wait for session A's checklist.

- **0.4 `scripts/iso/perf.sh` without `uiautomator` on the way in.** Wait for the
  `[bati-perf] ready` logcat mark instead of looking up `village-map`; take the pan frame from
  `wm size`. Add to its summary: `Texture:` and `RenderTarget:` with entries, `Max resource usage`,
  `Bitmap (malloced)`, and the `framestats` stage medians (wait, UI, sync, draw, swap). Do not read
  textures from meminfo's Graphics line: GL mtrack shows 8 to 46 MB where Skia reports 163 to 226.
  Add a `cam.level` mark at each settle (for 0.3).
- **0.5** Correct `summary.md` (226 MiB is after the pans, not the open; add the stage table) and
  commit the `M8-20261129-*` dumps, untracked today.

## Phase 1: under twelve screens (1 to 2 days, mostly configuration)

In this order, re-reading the model's total (`engine budget`) after each; no phone until session B:

- **1.1 Hardware bitmaps**, if 0.1 found a switch. Skip 1.5 in that case: an RGB_565 decode
  **[guess]** rules hardware bitmaps out.
- **1.2 World tiles re-baked smaller.** They are far backdrops under a veil at night. Half
  resolution brings the map to about 136 MiB **[model]**: needed, not sufficient. Also shrinks the
  APK. Judge on an `engine png` capture, day and night.
- **1.3 The six outer world tiles follow the zoom level**: mounted (or decoded) only below the
  opening zoom, a static rule per level with no camera tracking. About 61 MiB at today's file size
  **[guess]**, and six fewer images for `ready` to wait on.
- **1.4 Close the two holes and pick the factors.** `World.tsx` passes `openDecodeCap()`;
  `Effects.tsx` sources carry a size; then choose `zoom.decode` in `layout.json` and a
  `decodeCapPxPerDp` for `rich` from the model's table so that level 1 lands under 95 MiB.
- **1.5 Fallback if short by under 20 MiB and 1.1 did not happen**: `decodeFormat="rgb"` on the
  opaque world tiles. Check banding under the night veil first, on a capture.
- **1.6 Life back to the spec**: 15 / 60 / 30 s. Set during G8, so the owner decides.
- **1.7 Rung 0 counts what the phone counts.** `src/engine/scene/budget.ts`: the per-zoom
  `decodedMb` ceilings (up to 427 MB) give way to one line against the device's budget, in pixels
  or on a 372 × 828 dp viewport at density 3. Today's rung 0 viewport (425 × 946 dp) is 31 % larger
  than the phone's screen and would overstate the budget by as much. Same file as the red suite
  `engine-cli-budget`: goes with or after the securing pass. A ratchet afterwards, never widened.

Pass criteria: session B, above.

## Phase 2: the open's JS (half a day, any time)

- **2.1 Masks out of the first compose** (`tools/engine/generate-masks.ts`,
  `content/village/generated/masks/index.ts:86-91`): one stage on demand, from bytes baked at build
  instead of a `parseInt` per cell. Add a cold-mask step to `engine profile`, which misses it. Worth
  at most about 300 ms of the 1 270 ms the open must lose; the rest is phase 1's decode volume.
- **2.2 `planWave` after the `ready` frame is presented**, not merely after its effect: today both
  run in the same commit's effects (`useWave.ts:212`, `VillageMap.tsx:479`), so reordering them
  moves a mark and nothing else. Cut this line if session B's marks show the plan costs under 5 ms.
- **2.3** The marks go through `console.error` with a stack, inside the intervals they measure.
  Small; fix when touching them.
- **2.4** Re-state the "map delta ≤ 150 ms" target: `mount` moved before the compose since M5, so
  the old figure names a different interval. Owner's decision.
- **2.5 `ready` waits for the opening frame only**, from the asset-group idea in the table above:
  the image hosts inside the opening frame, not every host of the map. The opening camera is known
  at compose time, so the group is a pure filter over the scene and a jest test can hold the list.
  Estimated 200 to 400 ms on the open on top of phase 1 **[guess]**. Risk, checked on `engine png`
  and in session B: a tile popping in at the edge during the first pan, so the group takes the same
  margin as 3.1's visible set.

## Phase 3: zoomed in (about a week, only if session A says max zoom is over budget)

At zoom levels 2 and 3 the buildings alone model 115 to 177 MiB, so no single factor fits.

- **3.1 Visible set**: a pure `visibleSet(scene, camera, viewport, margin)` in `src/engine`. At
  gesture rest, hosts inside it take the level's decode factor, the rest stay at a base factor.
  Nothing unmounts: a fast pan shows soft art, never a hole. Rung 0 takes the worst camera per
  level.
- **3.2 Off-screen animated hosts pause** on the same set.
- **3.3 PSS flat across pans**, once session A's 0.3 has said what grows.

Pass criteria: session C, above.

## Phase 4: the last milliseconds (the ≤ 1 % pan gate)

What is left once uploads are gone is M5's own debt plus what G8 added: UI work at 16.4 ms p50
(26.5 at p90), 1 693 views, overdraw of 12 world and 43 ground tiles, 18 offscreen layers. Each
item is picked from session A's breakdown, and only if session B leaves the pans red (session D).

- 4.1 Remove the 18 render targets (opacity-animated hosts, probably; session A's 0.7 says).
- 4.2 Act on session A's breakdown of the 1 693 views by kind; M5 had neither actors nor painted art.
- 4.3 Drop shadows baked into the ground tiles; overlay pins and coins as images.
- 4.4 Static layers snapshotted into a few tiles per village state (`react-native-view-shot` is
  already a dependency): the only architecture change in this plan.
- 4.5 `Scene` and first `WavePlan` cached on disk; atlas for small art. Unlikely to be needed.

## Not in this plan

Native Kotlin view, Rust, Skia, a whole-map image baked at build. Reasons in the 28/11 audit;
nothing measured since changes them.

## Decisions for the owner

1. Life at 60 s in `rich` (1.6).
2. The world backdrop at half resolution, on a capture (1.2).
3. The new wording of the map-delta target (2.4).
4. Accept the bundled session B (one build, less attribution) rather than a session per item.

## Order against the hand-off

[`../g8-look/HANDOFF.md`](../g8-look/HANDOFF.md) puts perf after the phone audit and the securing
pass. The work before session A and phase 2 touch no baseline and can start now. 1.7 waits for the securing pass. One
Gradle at a time, `./gradlew --stop` after each `.perf` build, never a figure taken in dev.

## What the audit changed

- **Refuted, the first draft's main claim**: that expo-image ignores the decode hint on Android.
  It becomes Glide's `.override()`. The draft's proof by arithmetic (251.26 / 1.06² ≈ 226) compared
  a ceiling, at the wrong density (the phone is 480 dpi, not 420), with a figure taken after the
  pans. Its fix, hosts laid out at decode size and scaled back by a transform, is gone: phase 1 is
  configuration.
- **Refuted**: "226 MiB at the open" (163), and "memory grows with pans because the zoom level
  changes" (it does not change).
- **Refuted**: views as a rival cause of the 400 ms frames. The stage medians put the whole
  regression in sync.
- **Corrected**: a 0.7 factor does not reach 110 MiB (177, because the world tiles are capped by
  their files); the budget's headroom, once units and render targets are counted; phase 2's
  independence from phase 1.
- **Cut**: the `wm density` probe. At 480 dpi the world tiles stay near their file cap, the total
  stays over budget, and a "no change" would have been read as "textures are not the cause".
- **Added**: hardware bitmaps as the first probe, the six outer world tiles, the two holes in the
  hint, the stage medians in `perf.sh`.
- **Version 3 added**: the four device sessions and their rules, an estimated gain per item, the
  parallel waves, the other-engine table and item 2.5. Phase 0 became "Before session A", its
  probes moved into session A's checklist, and the gates became session pass criteria.
- **Still open**: whether Glide's verbose tags survive R8; the real `ground.area` behind the
  six-tile figure; what the 18 render targets are; why hardware bitmaps are declined; what grew
  during the pans.
