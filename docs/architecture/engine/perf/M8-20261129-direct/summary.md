# Fairphone 6, 29 Nov 2026: direct measure of feat/village-engine-clean

First phone run of the engine since M5. `.perf` release build (dev index, mock-ups included, so open time,
memory and APK are upper bounds), arm64, branch `feat/village-engine-clean` at `ed674fe50`, untouched tree.
Route `bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich`. Battery 72 %, 29 °C, thermal status 0.

`scripts/iso/perf.sh` could not run: its `uiautomator` lookup of `village-map` never succeeds while the map
is alive (each dump takes about 11 s and the app is absent from it), even with 40 tries instead of 15. The
partial runs are kept as `M8-20261129-aborted-*`. This folder comes from a plain adb script instead
(5 cold opens, 240 s of life and rest, 3 pan passes of 6 swipes); its raw dumps sit beside this file.

## Open, 5 cold starts (ms; marks are `performance.now()` after `mount`)

| Step | Open 1 | 2 | 3 | 4 | 5 | Median |
| --- | --- | --- | --- | --- | --- | --- |
| content | 2 | 3 | 2 | 3 | 2 | 2 |
| compose | 452 | 471 | 445 | 449 | 447 | **449** |
| first commit | 562 | 604 | 561 | 572 | 556 | 562 |
| ground loaded | 1 948 | 2 006 | 1 879 | 1 940 | 1 822 | 1 940 |
| ready (map delta) | 2 350 | 2 614 | 2 305 | 2 378 | 2 240 | **2 350** (target ≤ 150) |
| plan | 2 348 | 2 609 | 2 303 | 2 376 | 2 238 | 2 ms **before** ready, every time |
| process start to ready | 2 850 | 3 281 | 2 827 | 2 902 | 2 733 | **2 850** (M5 1 580, target ≤ 1 580) |

`mount` moved before the first compose since M5 (open-js.md), so the delta is not M5's +846 ms like for like.

## Frames

| Phase | Frames | Janky | p50 | Slow bitmap uploads | GPU p50 |
| --- | --- | --- | --- | --- | --- |
| First 10 s of an open | 69 | 81 % | 350 ms | 54 | |
| Life (240 s window) | 902 | 100 % | 400 ms | 902 (every frame) | |
| Pans at rest (18 swipes) | 102 | 100 % | 500 ms | 102 (every frame) | 12 ms |

Life: about 52 frames every 10 s for **180 s** after the open, then 0. The spec's life is 60 s.

## Memory (dumpsys meminfo, KB to MB)

| When | PSS | Native heap | Graphics | Views |
| --- | --- | --- | --- | --- |
| 10 s after open | 495 MB | 241 MB | 105 MB | 1 699 |
| At rest | 511 MB | 265 MB | 87 MB | 1 693 |
| After pans | **609 MB** | 351 MB | 110 MB | 1 693 |

M5: 283 MB PSS, 756 views.

## What it says

1. **Textures exceed HWUI's budget.** `Max resource usage: 133.06MB` (twelve screens, 126.9 MiB; gfxinfo
   prints MiB as "MB"). GPU image cache 162.92 MiB in 225 entries at the open (`open-1-gfx.txt`), 225.82 MiB
   in 224 entries after the pans (`pan-gfx.txt`), 0 purgeable, plus 12.8 MiB of render targets in 18
   entries. `Bitmap (malloced)` 168.5 MB at the open, 261 MB after the pans: software bitmaps. The render thread re-uploads bitmaps on every frame (slow
   bitmap uploads on 100 % of frames) while the GPU itself draws in 12 ms. This is the 400 to 500 ms frame,
   in life and in pans. Rung 0's `decodedMb` (388 MB at max zoom, world tiles 122 MB) is the matching
   counter; its ceiling (456 MB) is far above what the device can keep resident.
2. **Life lasts 180 s, not 60 s**, at about 5 frames a second, and blocks `uiautomator`.
3. **The open**: compose about 450 ms (mask decode, open-js.md row 1, still there); first commit to ground
   loaded about 1.4 s; `plan` runs before `ready` on every open (open-js.md risk, confirmed).
4. **Memory** has doubled since M5 and grows with pans (decode at new zoom levels).

## Corrections (2026-11-29, after the plan's audit)

- The 225.82 MiB of point 1 is after the pans, not at the open (162.92 MiB). The pans did not change the
  zoom level, so what grew by 63 MiB with the same entry count is unexplained: `PLAN.md` item 0.3.
- Per-frame stages, read by the audit from the framestats of the three aborted runs (117 frames each; those
  folders were not kept): wait before the frame 183 ms (M5: 0), UI thread 16.4 ms (M5: 8.0), sync 177 to
  181 ms (M5: 0.6), draw 14 ms, swap 16 ms. The regression is the sync stage, where bitmaps upload;
  "Slow UI thread" is the UI thread waiting on it. `perf.sh` now writes these stages in its summary.
- The phone's density is 480 (3.0), 1116 x 2484 px.
