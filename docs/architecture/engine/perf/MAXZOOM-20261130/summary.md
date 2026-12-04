# Max zoom with the probe switches, Fairphone 6, 30 Nov 2026

HEAD at 1e4930bb3. Same script as `../MAXZOOM-20261129/maxzoom.sh` (cold open at `zoom=max`,
level 12, night, rich, 20 s, then 6 pans), once per probe: `none`, `&probe=noshadow`, `&probe=nofilter`,
`&probe=nofar`, then `day` (`maxzoom-day.sh`, the same with `ambiance=jour`, no probe). All five rest on zoom level 3 (`marks.txt`).

| Run | Phase | Image MiB (n) | Scratch MiB (n) | Render targets MiB | Frames | Janky | p50 | p90 | Uploads | wait/ui/sync/draw/swap ms | PSS MB | Graphics MB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | open | 22.72 (124) | 3.17 (84) | 14.77 | 1157 | 10 | 34 | 40 | 2 | 0.0/9.0/1.5/13.6/13.1 | 444.1 | 178.8 |
| none | pan | 22.72 (175) | 22.00 (323) | 71.51 | 707 | 32 | 36 | 44 | 0 | 0.0/9.9/1.6/12.2/14.3 | 583.1 | 280.0 |
| noshadow | open | 22.72 (124) | 2.00 (1) | 12.98 | 1156 | 6 | 34 | 38 | 1 | 0.0/10.1/1.8/13.5/12.5 | 421.4 | 176.5 |
| noshadow | pan | 22.72 (175) | 2.00 (1) | 12.98 | 735 | 10 | 38 | 42 | 0 | 0.0/10.7/1.7/11.8/11.5 | 495.6 | 255.6 |
| nofilter | open | 22.72 (114) | 3.18 (88) | 13.21 | 1164 | 10 | 34 | 40 | 1 | 0.0/8.7/1.5/13.7/13.1 | 412.0 | 174.4 |
| nofilter | pan | 22.72 (171) | 19.06 (276) | 74.46 | 719 | 31 | 36 | 44 | 0 | 0.0/10.4/1.6/13.0/14.4 | 571.5 | 272.9 |
| nofar | open | 22.72 (124) | 3.18 (86) | 14.77 | 1148 | 12 | 34 | 40 | 1 | 0.0/9.2/1.4/13.7/13.1 | 454.0 | 179.0 |
| nofar | pan | 22.72 (175) | 22.75 (335) | 70.59 | 722 | 29 | 36 | 46 | 1 | 0.0/10.4/1.5/13.5/14.7 | 569.6 | 278.7 |
| day | open | 30.44 (186) | 2.31 (73) | 11.78 | 1142 | 27 | 31 | 38 | 6 | 0.0/9.8/1.6/13.7/11.6 | 562.2 | 307.8 |
| day | pan | 30.44 (192) | 2.13 (48) | 50.96 | 730 | 19 | 36 | 42 | 1 | 0.0/9.9/1.6/13.1/13.1 | 601.8 | 310.0 |

- **The shadows are the growth.** With `noshadow` the pans add nothing: render targets stay at 13 MiB
  (71.5 without the probe), Scratch at 2 MiB (22), janky frames 32 to 10, PSS after the pans 583 to 496 MB.
  Row 18's guess (the `boxShadow` blurs, 55 %) holds.
- **The night filter is not it.** `nofilter` changes render targets by under 3 MiB, under row 22's
  15 MiB threshold: the night sheets are not baked.
- **The far decode costs nothing measurable here.** `nofar` moves no column beyond noise.
- **By day** the image textures are 30 MiB (no veil to halve the world tiles), and the render targets still
  grow over the pans (12 to 51 MiB) while Scratch does not: day has fewer blurred shadows than night (no door
  glows, no halos), so the same shadow source, smaller.
- Frames hold everywhere: p50 31 to 38 ms, uploads 0 or 1 after the open, sync under 2 ms.
