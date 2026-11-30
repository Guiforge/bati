# M11, 30 Nov 2026 (HEAD d110598d1, blurred shadows: `gradshadow` is off by default)

The full run, phone plugged in directly. `../M11-20261130-partial` is the morning's run that dropped
at `pans-rest`. Against the targets in SPEC and DECISIONS rows 3 and 19:

| Target | Measured | Verdict |
| --- | --- | --- |
| map-delta ≤ 1 080 ms (row 3) | 1 470 ms median | missed: the open still settles twice, `level 1` at 296 ms then `level 0` at 489 ms |
| PSS at rest ≤ 480 MB (row 19, proposed) | 444 MB | met |
| PSS after pans at level 1 ≤ 560 MB (row 19) | 550 to 568 MB | borderline |
| PSS at max zoom ≤ 540 MB once render targets are fixed (row 19) | 588 MB with the blurs; `GRADSHADOW-20261130` gives 505 | met with `gradshadow` |
| ≤ 5 % growth between pan passes (row 19) | pans 568, rest 574, again 577 MB (1.6 %) | met |
| Frames | life p50 36 ms, 4.6 % missed; pans 5 to 8 % missed; uploads 0 or 1 | unchanged from M10 |

- Scratch is a bounded cache: 80.7 MiB after the first pans, 80.5 after the rest and a second pass.
- Quality levels: lite 484, standard 514, rich 558 MB after pans; map-delta 1 337 / 1 403 / 1 470 ms.
- The growth (warm start) misses 0.3 % of frames.
- The two Perfetto traces (46 and 34 MB) are not committed, like M9's and M10's.
