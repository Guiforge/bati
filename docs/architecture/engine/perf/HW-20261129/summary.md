# Hardware bitmaps on the Fairphone 6, 29 Nov 2026

The M9 build (phases 1 and 2) plus one change: Glide's `Downsampler.ALLOW_HARDWARE_CONFIG` set
to true on expo-image's view path (the first, unconditional form of
`scripts/expo-image-hardware-bitmaps.mjs`). Same route as M9: level 12, night, rich. A short run
from `hw.sh` beside this file, not `perf.sh`: one cold open with Glide's HardwareConfig log, a
short drag (the camera settles on zoom level 1 and life restarts), 30 s of life, then 6 pans.

| Phase | Texture MiB (entries) | Frames | Janky | p50 | Slow uploads | Sync stage | PSS MB | Graphics MB | Malloced bitmaps MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Open (level 0) | 18.0 (201) | 596 | 7 | 34 ms | 1 | 1.0 ms | 375 | 119 | 18 |
| Life, 30 s (level 1) | 18.0 (200) | 1 792 | 41 | 34 ms | 0 | 1.0 ms | 435 | 179 | 18 |
| Pans (level 1) | 18.0 (209) | 580 | 40 | 36 ms | 0 | 1.5 ms | 557 | 256 | 18 |

M9, same scene on software bitmaps: textures 170.6 MiB, every frame an upload, sync 200 ms,
p50 400 to 450 ms, malloced bitmaps 197 MB, PSS 609 MB after pans.

- Glide logs no "Hardware config disallowed by caller" any more (218 of 218 before).
- Hardware bitmaps live outside HWUI's texture cache, so the twelve-screen budget no longer binds.
- Memory moves to graphics and still grows with pans (Graphics 119 to 256 MB): phase 3 and
  `zoom.decode[1]` (DECISIONS row 10) are the levers on it.
- Frames are at M5's level (p50 31 ms), not 60 fps: draw 14 ms and swap 12 ms per frame remain.
