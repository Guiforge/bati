# Village engine perf: build plan

Written 2026-11-29 from the Fairphone 6 measure of the same day
([`M8-20261129-direct/summary.md`](M8-20261129-direct/summary.md)), [`open-js.md`](open-js.md),
[`pans.md`](pans.md) and a read of the renderer and of expo-image's and Glide's Android code.

Version 2. The first draft was audited by a fresh reader against the code and the raw dumps; the
audit refuted its main claim, and the section "What the audit changed" says what moved. Each line
below is tagged: **[data]** read in a dump, **[code]** read in source, **[model]** computed by
rung 0's decode model, **[guess]** inferred and still to prove. Nothing here was re-run on a device.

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

| Measure | Today | Target | Reached by |
| --- | --- | --- | --- |
| Textures at the open | 163 MiB | ≤ 95 MiB (or textures + render targets ≤ 108) | phase 1 |
| Sync stage p50, slow-upload frames | 180 ms, every frame | < 2 ms, 0 | phase 1 |
| Frame p50 in life and pans | 400 to 500 ms | about 30 ms (M5's level) | phase 1 |
| Frames 65 s after the last touch | 5 fps until 180 s | 0 | phase 1 |
| Process start to `ready` | 2 850 ms | ≤ 1 580 ms | phases 1 and 2 |
| PSS at the open, after pans | 495, 609 MB | ≤ 283 MB, flat within 5 % | phases 1 and 3 |
| Textures at max zoom | not measured | ≤ 95 MiB | phase 3 |
| Janky frames in pans | 100 % | ≤ 1 % (SPEC) | phase 4 |

The last row is not phase 1's to deliver: M5 panned at 5 to 6 % janky with 62 MiB of textures and
756 views, and UI thread work has doubled since.

## Phase 0: a measure loop that works, and three log probes (half a day, no engine change)

- **0.1 Hardware bitmaps, first.** `adb shell setprop log.tag.HardwareConfig VERBOSE`, cold open,
  read logcat: Glide logs why it declines a `HARDWARE` config (caller, SDK, app state, exif,
  dimensions, file descriptors). Nothing in expo-image forbids them **[code]**. If they can be
  switched on, they are neither uploaded per frame nor **[guess]** counted against the twelve
  screens: the 180 ms sync would go without changing a single decode size, and the malloced copy
  (168 to 261 MB of PSS) with it. Graphics memory stays, so phase 1 still matters for PSS.
- **0.2 What decodes at what size.** `adb shell setprop log.tag.Downsampler VERBOSE`, cold open:
  Glide logs each decode's source and target size. Settles on the phone that the hint is honoured,
  and gives the real per-host list to set beside rung 0's model. Unknown for both probes: whether
  R8 strips these log calls in `.perf`. If it does, a build with them kept is one Gradle run.
- **0.3 What grew in the pans.** Same entry count, 63 MiB more, zoom level unchanged: unexplained.
  Mark `cam.level` at each settle; take `gfxinfo` and `meminfo` after one tap with no pan, then
  after each pass.
- **0.4 `scripts/iso/perf.sh` without `uiautomator` on the way in.** Wait for the
  `[bati-perf] ready` logcat mark instead of looking up `village-map`; take the pan frame from
  `wm size`. Add to its summary: `Texture:` and `RenderTarget:` with entries, `Max resource usage`,
  `Bitmap (malloced)`, and the `framestats` stage medians (wait, UI, sync, draw, swap). Do not read
  textures from meminfo's Graphics line: GL mtrack shows 8 to 46 MB where Skia reports 163 to 226.
- **0.5** Correct `summary.md` (226 MiB is after the pans, not the open; add the stage table) and
  commit the `M8-20261129-*` dumps, untracked today.

Gate 0: `perf.sh` runs to the end with the map alive; 0.1 to 0.3 each answered in `summary.md`.

## Phase 1: under twelve screens (1 to 2 days, mostly configuration)

In this order, re-reading the model's total (`engine budget`) after each, phone at the end:

- **1.1 Hardware bitmaps**, if 0.1 found a switch. Skip 1.5 in that case: an RGB_565 decode
  **[guess]** rules hardware bitmaps out.
- **1.2 World tiles re-baked smaller.** They are far backdrops under a veil at night. Half
  resolution brings the map to about 136 MiB **[model]**: needed, not sufficient. Also shrinks the
  APK. Judge on a capture, day and night.
- **1.3 The six outer world tiles follow the zoom level**: mounted (or decoded) only below the
  opening zoom, a static rule per level with no camera tracking. About 61 MiB at today's file size
  **[guess]**, and six fewer images for `ready` to wait on.
- **1.4 Close the two holes and pick the factors.** `World.tsx` passes `openDecodeCap()`;
  `Effects.tsx` sources carry a size; then choose `zoom.decode` in `layout.json` and a
  `decodeCapPxPerDp` for `rich` from the model's table so that level 1 lands under 95 MiB.
- **1.5 Fallback if short by under 20 MiB and 1.1 did not happen**: `decodeFormat="rgb"` on the
  opaque world tiles. Check banding under the night veil first.
- **1.6 Life back to the spec**: 15 / 60 / 30 s. Set during G8, so the owner decides.
- **1.7 Rung 0 counts what the phone counts.** `src/engine/scene/budget.ts`: the per-zoom
  `decodedMb` ceilings (up to 427 MB) give way to one line against the device's budget, in pixels
  or on a 372 × 828 dp viewport at density 3. Today's rung 0 viewport (425 × 946 dp) is 31 % larger
  than the phone's screen and would overstate the budget by as much. Same file as the red suite
  `engine-cli-budget`: goes with or after the securing pass. A ratchet afterwards, never widened.

Gate 1 (phone): textures ≤ 95 MiB at the open, sync p50 under 2 ms, 0 slow-upload frames, frame
p50 about 30 ms in life and pans, 0 frames 65 s after the open, and first commit to ground loaded
measured again (it is decode volume, the same lever).

## Phase 2: the open's JS (half a day, any time)

- **2.1 Masks out of the first compose** (`tools/engine/generate-masks.ts`,
  `content/village/generated/masks/index.ts:86-91`): one stage on demand, from bytes baked at build
  instead of a `parseInt` per cell. Add a cold-mask step to `engine profile`, which misses it. Worth
  at most about 300 ms of the 1 270 ms the open must lose; the rest is phase 1's decode volume.
- **2.2 `planWave` after the `ready` frame is presented**, not merely after its effect: today both
  run in the same commit's effects (`useWave.ts:212`, `VillageMap.tsx:479`), so reordering them
  moves a mark and nothing else. Cut this line if the plan costs under 5 ms on Hermes.
- **2.3** The marks go through `console.error` with a stack, inside the intervals they measure.
  Small; fix when touching them.
- **2.4** Re-state the "map delta ≤ 150 ms" target: `mount` moved before the compose since M5, so
  the old figure names a different interval. Owner's decision.

## Phase 3: zoomed in (about a week, only after a max-zoom measure says so)

At zoom levels 2 and 3 the buildings alone model 115 to 177 MiB, so no single factor fits.

- **3.1 Visible set**: a pure `visibleSet(scene, camera, viewport, margin)` in `src/engine`. At
  gesture rest, hosts inside it take the level's decode factor, the rest stay at a base factor.
  Nothing unmounts: a fast pan shows soft art, never a hole. Rung 0 takes the worst camera per
  level.
- **3.2 Off-screen animated hosts pause** on the same set.
- **3.3 PSS flat across pans**, once 0.3 has said what grows.

Gate 3 (phone): textures ≤ 95 MiB at max zoom, PSS flat within 5 %.

## Phase 4: the last milliseconds (the ≤ 1 % pan gate)

What is left once uploads are gone is M5's own debt plus what G8 added: UI work at 16.4 ms p50
(26.5 at p90), 1 693 views, overdraw of 12 world and 43 ground tiles, 18 offscreen layers. Each
item needs a phone figure naming it first.

- 4.1 Say what the 18 render targets are (opacity-animated hosts, probably) and remove them.
- 4.2 Break the 1 693 views down by kind; M5 had neither actors nor painted art.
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

## Order against the hand-off

[`../g8-look/HANDOFF.md`](../g8-look/HANDOFF.md) puts perf after the phone audit and the securing
pass. Phases 0 and 2 touch no baseline and can start now. 1.7 waits for the securing pass. One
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
- **Still open**: whether Glide's verbose tags survive R8; the real `ground.area` behind the
  six-tile figure; what the 18 render targets are; why hardware bitmaps are declined; what grew
  during the pans.
