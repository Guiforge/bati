# M11, 30 Nov 2026: partial

The phone dropped off adb (through the USB hub) at the start of `pans-rest`, so `pans-rest`,
`pan-max`, `growth`, `quality-*` and `perfetto` did not run. Max zoom is covered by
`../MAXZOOM-20261130`. Against M10 (same build family, before the night and campfire fixes):

- Cold open: map-delta median 1 501 ms (target 1 080, row 3), compose 177 ms, first commit 291 ms.
  The open still takes two decode levels (`level 1` at 293 ms, then `level 0` at 480 ms): row 17's
  item 1 (placeholder level from the window) did not remove the second pass on this route.
- Life 60 s: p50 36 ms, 3.1 % missed.
- Pans: 6 to 8 % missed, 0 uploads, PSS 544 to 560 MB.
