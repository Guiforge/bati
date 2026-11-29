# Max zoom on the Fairphone 6, 29 Nov 2026

HEAD at fc52d71c4 (hardware bitmaps on the map, level 1 at 0.7, visibleSet at levels 2 and 3, and the
dev route's new `zoom=` parameter). `maxzoom.sh` beside this file: a cold open at `zoom=max`
(level 12, night, rich), 20 s, then 6 pans. The level marks confirm zoom level 3 (`marks.txt`), which
M10's pan-max phase never reached.

| Phase | Image textures MiB (entries) | Scratch textures MiB (entries) | Render targets MiB (entries) | Frames | Janky | p50 | p90 | Uploads | Sync | PSS MB | Graphics MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Open, 20 s | 22.7 (183) | 3.2 (78) | 14.8 (39) | 1 135 | 24 | 34 ms | 38 ms | 4 | 1.4 ms | 494 | 236 |
| 6 pans | 22.7 (197) | 19.2 (278) | 74.3 (319) | 714 | 29 | 36 ms | 46 ms | 0 | 1.7 ms | 600 | 296 |

- Frames hold at max zoom as at level 1: the hardware bitmaps carry it.
- Memory does not: the pans add 60 MiB of Skia render targets (14.8 to 74.3, 39 to 319 entries),
  which level 1 did not show (13 MiB in M10). Offscreen layers per visible host at a high zoom are
  the likely source (an opacity or clip layer per animated host), not proven.
- Graphics 236 to 296 MB, PSS 494 to 600 MB. The visibleSet decode keeps off-view art at level 1's
  size, but the GPU memory here is mostly render targets and window buffers, not art.
