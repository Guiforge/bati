# Pans: what a pan frame still costs, and why the first frames are late

G7-06, 2026-11-16. Source of the symptoms: `perf/M5-20261111/traces.md` (one Fabric mount per pan frame,
0.7 ms each; 123 of 129 pan frames are Buffer Stuffing that a late frame starts at the gesture's start; the
first `ACTION_DOWN` takes 22 ms). Everything below is read from the code and from Reanimated 4.7.1's sources
under `node_modules/`, and guarded in jest (`__tests__/village-engine-pan.test.tsx`). No phone figure is
claimed here: whether the pan target now holds is the next phone run's to say.

## Causes found

| # | Cause | Where (before this task) | What it did on a pan | Status |
| --- | --- | --- | --- | --- |
| 1 | The camera's animated style returned `transformOrigin: [0, 0, 0]` beside `transform` | `components/village/engine/VillageMap.tsx:424-435` | Reanimated's synchronous path (`ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS`) takes a view only when every prop of its update is in `isSynchronousPropName` (`react-native-reanimated/Common/cpp/reanimated/Fabric/updates/SynchronousPropNames.h`: `opacity`, colours, radii, `transform`, ... and not `transformOrigin`). `performOperations` partitions with `allowPartialUpdates = false` (`ReanimatedModuleProxy.cpp:797`), so one non-synchronous key sends the whole view's update through a shadow-tree commit: the one Fabric mount per pan frame of `traces.md`. | removed (A) |
| 2 | The pan's `onStart` worklet called `scheduleOnRN(cam.grab)` | `VillageMap.tsx:76-80` | A hop to the JS thread on the first frame of every drag, to clear two refs and cancel an animation the worklet had already cancelled; its closure captured the whole `CameraApi` object, unpacked on the UI runtime at the first touch | removed (B) |
| 3 | The pan's `onEnd` called `scheduleOnRN(cam.fling, vx, vy)` and the glide was started from JS | `VillageMap.tsx:87-90`, `runtime/useCamera.ts` `fling` | The fling waited for the JS thread before it moved: a busy JS thread made the first frames of the glide late, and the glide's start was one more JS round trip | removed (C) |
| 4 | The pinch's `onStart` called `scheduleOnRN(cam.grab)` | `VillageMap.tsx:95-99` | as 2, for a pinch | removed (B) |
| 5 | The village sound's reaction schedules `relire` on the JS thread each time the coarse camera key (`cleSon`, 40 world units, zoom by 0.05) changes | `runtime/useVillageSound.ts:124-131` | Several JS hops during one pan, each re-reading every building's volume | moved to rest (D), one hop stays |
| 6 | The map's `onTouchStart` runs on the JS thread at every touch (`grown.touch()`, the clock's `touch()`) | `VillageMap.tsx` `onTouchStart` | One JS event per touch; it commits nothing outside a growth or a life restart (jest: 0 commits for a pan) | stays, see below |

## What changed

- **A, the camera's style writes `transform` only** (`VillageMap.tsx`, `useAnimatedStyle` of
  `village-camera`). The opening fade's `opacity` has its own animated style on the same view (no new host),
  which never changes during a pan, so a pan frame's update holds `transform` alone. `transformOrigin` left
  the animated style: natively the view keeps RN's default centre
  origin and the translation absorbs it (`zoom * (w/2 - x)` instead of `w/2 - x * zoom`, same screen point,
  checked in jest against RN's matrix order). The atelier (react-native-web, no Fabric) keeps the top-left
  origin as a *static* style (`styles.topLeft`), so its baselines do not move: `engine diff --json` on this
  commit reports `ok: true`, every image at a changed share of 0.
- **B, the gestures' `onStart` stays on the UI thread.** Pan and pinch cancel the camera's animation and bump
  `cam.drag`, a shared counter, instead of `scheduleOnRN(cam.grab)`. `remember` and `giveBack` (a growth's
  focus and its return) compare that counter with the one they saw, so a drag since then still voids the
  give-back without a JS hop at the touch.
- **C, the fling runs on the UI thread** (`runtime/useCamera.ts`, `fling`, now a worklet): the pan's `onEnd`
  calls it in place, it computes the decay's rest point into a scratch shared value (`target`, no allocation)
  and starts the glide there; the one `scheduleOnRN` is the glide's landing (`landed`, then `settle`), when the
  camera rests. With no velocity, or under reduced motion, it settles at once instead of gliding in place. A
  growth that remembers the camera mid-fling keeps the fling's rest point (`flung`, the drag count of the fling
  in flight), as it keeps a JS glide's target. The worklet is built per render inside `useCamera`, not at
  module level: a module-level worklet captures `scheduleOnRN` at import, before the pan test can spy on it,
  so that test could not see the fling's hop.
- **D, the village sound's re-read moved to rest** (`cam.rest`, written by `settle`) instead of the live
  camera, so its coarse-key reaction cannot fire mid-gesture; it re-reads once at rest when the key moved.
  `useVillageSound.ts` itself is untouched (outside this task's writes).
- The map's `onTouchStart` calls `grown.touch()` only while a growth plays, and polls the clock only when the
  touch really restarted a stopped life wave: a plain touch commits nothing.

At rest, a pan costs at most one commit (the zoom level or decode size, G5-09) and at most two JS hops
(`landed`, and the sound's re-read when its key moved). A pinch hops once, at its end, to settle.

**Deviation from the task.** The task allows one JS hop at rest; a pan that moved the sound's coarse key
makes two. The second is `useVillageSound.ts:124-131`: its `useAnimatedReaction` on the camera runs on the UI
thread and hops back with `scheduleOnRN(relire)`. Only a change there removes it (for example `settle` calling
the sound's re-read from JS), and that file is outside this task's writes; the pan test names the `relire` call
and allows it apart. The question is in `docs/architecture/engine/questions/G7-06.md`.

## What stays, and why

- **6, the JS touch handler.** The life restart ("60 s of life after focus or touch", SPEC Square, light,
  sound, camera, access) and the growth's skip on touch need the JS thread; they run once per touch, not per
  frame, and the pan test fires `touchStart` and `touchEnd` around the gesture and still counts 0 commits.
  Fabric delivers the touch to JS asynchronously, so this handler cannot make the UI thread's first frame late.
- **The first `ACTION_DOWN` of 22 ms.** What the code put on that frame was the gesture worklets' first run
  (closure unpacking, 2 and 4) and a JS hop (2); both are gone. The rest of that delivery is
  react-native-gesture-handler's and Fabric's own touch dispatch, which this code does not control. Whether the
  first frames are still late is for the phone's next trace, with the frame timeline's jank types beside it.
- **Baking the ground does not fix the pans** (`traces.md`): it was never the cost of a pan frame.
