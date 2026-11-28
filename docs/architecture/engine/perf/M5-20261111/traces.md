# M5: what the two Perfetto traces say

Read on 11 Nov 2026 with `trace_processor` (perfetto 59.1) from `perfetto-open.perfetto-trace` (16 MB) and `perfetto-pan.perfetto-trace` (7 MB), which stay out of git (the commit hook stops at 2 MB) and exist in the main checkout only. Process `com.guiforge.bati.perf`, the M5 build of `report.md`. Figures are from the app's own slices; nothing here is an estimate unless it says so.

## The open: one frame of 518 ms, and the ground is most of it

The map's first frame is a single `Choreographer#doFrame` of **518 ms** on the UI thread. Inside it:

| Step | Time | What it is |
| --- | --- | --- |
| `Record View#draw()` | **298 ms** | the UI thread drawing the view tree for the first time: react-native-svg rasterises every `Svg` into its bitmap here, on the UI thread |
| `mountViews preMountItems` | 94 ms | creating the native views: 169 `RNSVGPath` (45 ms), 41 `ExpoImage` (19 ms), 125 `RCTView` (10 ms), 85 `RNSVGGroup` (9 ms), 18 `RNSVGSvgView` (2 ms) |
| `postAndWait` | 66 ms | the UI thread waiting for the render thread's first sync and draw |
| `mountViews` (layout, insert) | 29 ms | 612 layout updates and 608 inserts |

What it is not:

- **Not image decoding.** 110 `decodeBitmap` on Glide's thread take 163 ms in all, 8 ms at most each, off the UI thread.
- **Not texture upload.** The largest upload is 8 ms.

So about 350 ms of the 518 ms frame is the vector ground (298 ms of rasterising plus about 55 ms of creating its path and group views). Over the whole trace the UI thread runs 2 091 ms, the JS thread 611 ms and the render thread 438 ms.

**Fix this points at:** the ground and the roads as raster tiles written at content build time. An image costs about 1.5 ms to decode on another thread; the same ground as vector costs 298 ms on the UI thread, in the frame the player waits for. That is the bulk of the +846 ms map delta, not all of it: the JS thread's 611 ms and the wait for the lazy ground modules (`report.md`, section 4) are the rest and need their own look.

## The pans: the frames are cheap, the queue is stuffed

135 frames over the three pan passes.

| Measure | Value |
| --- | --- |
| Render thread, drawing one frame (`Drawing 0 0 1116 2484`) | 3.4 ms at least, **5.7 ms** on average, 13.2 ms at most |
| UI thread, `Record View#draw()` per frame | 0.03 ms: the tree is not redrawn, only moved |
| Render thread, `dequeueBuffer` per frame | **8.1 ms** on average, 26.7 ms at most: waiting for a free buffer |
| UI thread, `postAndWait` per frame | 7.7 ms on average: waiting for the render thread, which is waiting for a buffer |
| Frame timeline, by jank type | **123 Buffer Stuffing**, 5 Display HAL with App Deadline Missed, 1 App Deadline Missed |
| Fabric mounts during the pans (`mountViews mountItems to execute`) | 136, one per frame, 0.7 ms each |
| First touch of the first gesture (`ACTION_DOWN` delivery) | 22 ms, then 4 to 5 ms for the next ones |

Reading:

- **A pan frame is not expensive.** It draws in 5.7 ms and never over 13.2 ms, at 60 Hz (16.6 ms). The report's guess ("the draw of the whole tree on each pan step") is not what the trace shows, and neither was the audit's ("the ground's vector draw is the pan cost").
- **The durations of 32 to 44 ms are queue latency.** Almost every frame is "Buffer Stuffing": a frame was late at the start of the gesture, the buffer queue filled, and each later frame waited about one more refresh for a buffer. The picture still moves at 60 frames a second; it is one frame late on the finger.
- **The real misses are 6 frames in 129**, at the starts of gestures.

**What this points at, in order:**

1. The first frames of a gesture: find what makes them late (the 22 ms first touch is one candidate). Once the queue is not stuffed, the long durations go with it.
2. The measure itself: `perf.sh` pans with `adb input swipe`, and its "deadline missed" does not tell a stuffed queue from a slow frame. Report the frame timeline's jank types beside it, and say which of the two a figure is.
3. One Fabric mount per pan frame. The spec's budget is 0 animated props through a Fabric commit; no jest budget sees this one. It costs 0.7 ms here, so it is not the cause, but it should be explained (to check: whether the camera's transform goes through a shadow-tree commit in this Reanimated version, and whether a synchronous path exists).

Baking the ground does **not** fix the pans. It fixes the open.

## What rung 0 lacked

Every static budget was green at M5 (`budget.json`). The counter that would have warned about the open: the `Svg` raster area and the number of path views mounted in the first frame. It is G7's to add (SPEC.md, Static budgets).

## Not looked at

- The JS thread's 611 ms during the open (no JS sections in the trace).
- Which frames exactly start the buffer stuffing in each pass, and what runs in them.
- The life and growth phases: no trace was recorded for them.
