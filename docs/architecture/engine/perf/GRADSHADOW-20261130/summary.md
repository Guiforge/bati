# Gradient shadows (`probe=gradshadow`), Fairphone 6, 30 Nov 2026

HEAD at d110598d1. `../MAXZOOM-20261129/maxzoom.sh` without and with `&probe=gradshadow` (level 12, night, rich, max zoom).

| Run | Phase | Image MiB (n) | Scratch MiB (n) | Render targets MiB | Frames | Janky | p50 | p90 | Uploads | wait/ui/sync/draw/swap ms | PSS MB | Graphics MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | open | 22.72 (124) | 3.18 (84) | 14.77 | 1162 | 9 | 34 | 40 | 2 | 0.0/9.0/1.4/14.0/13.0 | 443.4 | 179.0 |
| none | pan | 22.72 (175) | 20.44 (298) | 73.06 | 709 | 30 | 34 | 44 | 0 | 0.0/11.3/1.7/11.6/11.6 | 574.8 | 276.3 |
| gradshadow | open | 22.72 (124) | 2.00 (1) | 12.98 | 1154 | 14 | 34 | 40 | 1 | 0.0/10.3/1.6/13.8/13.0 | 424.9 | 176.7 |
| gradshadow | pan | 22.72 (175) | 2.00 (1) | 12.98 | 735 | 11 | 36 | 42 | 0 | 0.0/11.1/1.6/12.4/14.6 | 504.5 | 255.8 |

- The gradients remove the whole growth, like `noshadow` did: render targets 13 MiB after the pans
  (73 with the blurs), Scratch 2 MiB (20), janky 30 to 11, PSS 575 to 505 MB.
- Look: `pair-max.jpg` and `pair-zoomed-out-midpan.jpg` (left blurs, right gradients, half size).
  Pixel RMSE 1.75 % at max zoom, 0.28 % zoomed out; no difference visible at that size.
- The night vignette fix holds while panning (no screen-sized square in the mid-pan shots), and the
  campfire has no villager under it (`campfire-gradshadow.jpg`).
- Not shipped: the default stays on the blurs until the owner has looked at the pair (DECISIONS row 25).
- Day pair after the switch (171eb2d18, gradients by default): `pair-max-day.jpg` (left `probe=blurshadow`, right default), RMSE 0.60 %, no visible difference.
