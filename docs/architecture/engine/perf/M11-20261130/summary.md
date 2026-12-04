# Perf summary, M11-20261130

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M11
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21600 minSdk=26 targetSdk=36  versionName=2.16.0
    commit: f349c2148289a7e7d2f39793228579301396e590
    clk_tck: 100
    date: 2026-11-30T09:32:35+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 90 % / 28.0 C | 91 % / 27.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 91 % / 27.0 C | 92 % / 28.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 92 % / 28.0 C | 92 % / 28.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 92 % / 28.0 C | 92 % / 28.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 92 % / 28.0 C | 92 % / 28.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 92 % / 28.0 C | 93 % / 28.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 93 % / 28.0 C | 93 % / 28.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 93 % / 28.0 C | 94 % / 29.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 94 % / 29.0 C | 95 % / 29.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 95 % / 29.0 C | 95 % / 29.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 95 % / 29.0 C | 96 % / 30.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 96 % / 30.0 C | 96 % / 30.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1310 | 1312 | 2107 | 1559 | 120 | 306.6 | 13 | 1 | 18 |
| 2 | 1254 | 1257 | 1979 | 1457 | 120 | 285.4 | 12 | 1 | 18 |
| 3 | 1237 | 1238 | 2063 | 1535 | 120 | 298.7 | 14 | 2 | 18 |
| 4 | 1267 | 1268 | 2013 | 1470 | 120 | 291.4 | 13 | 1 | 18 |
| 5 | 1271 | 1273 | 2002 | 1463 | 120 | 274.5 | 10 | 2 | 18 |

Median map-ready: 2013 ms (target: G1 baseline, then down); median map-delta: 1470 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1267 ms; median largest opening frame: 291.4 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 2 | 3 | 2 | 3 | 3 | 3 |
| compose | 177 | 181 | 176 | 178 | 180 | 178 |
| first commit | 293 | 296 | 291 | 296 | 295 | 295 |
| level 1 | 295 | 298 | 293 | 298 | 296 | 296 |
| level 0 | 487 | 496 | 489 | 494 | 485 | 489 |
| ground loaded | 1150 | 1082 | 1126 | 1079 | 1093 | 1093 |
| plan | 1557 | 1455 | 1533 | 1468 | 1461 | 1468 |
| ready | 1559 | 1457 | 1535 | 1470 | 1463 | 1470 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3473 | 159 | 4.58 | 159 | 36 | 46 | 81 | 34.5 | 74.4 | 6.0 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2274 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 667 | 53 | 7.96 | 57 | 81 | 48 | 0 | 0.00 | 53 | 550.1 |
| pan-framing | 670 | 43 | 6.42 | 53 | 85 | 36 | 0 | 0.00 | 43 | 554.0 |
| pan-max | 677 | 34 | 5.02 | 48 | 77 | 28 | 1 | 0.15 | 34 | 578.7 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 616 | 2 | 0.32 | 36 | 44 | 2 | 0 | 0.00 | 2 | 368.1 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 2013 | 1470 | 666 | 48 | 7.22 | 53 | 81 | 43 | 0 | 0.00 | 48 | 557.8 |
| standard | 1940 | 1403 | 665 | 45 | 6.77 | 53 | 81 | 39 | 1 | 0.15 | 45 | 514.1 |
| lite | 1873 | 1337 | 675 | 38 | 5.63 | 48 | 81 | 30 | 0 | 0.00 | 38 | 484.2 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 52 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 53 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 56 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 53 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 43 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 35 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 36 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 34 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 34 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 55 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 48 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 46 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 45 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 48 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 41 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 38 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 37 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 40 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 46485 KiB
- pan: perfetto-pan.perfetto-trace, 33958 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 444.3 | 121.0 | 134.2 | 1694 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 201 | 1.97 | 132 | 24.10 | 133.06 | 22.7 | 444.3 | 0.0 | 6.1 | 1.0 | 14.8 | 12.4 |
| life | 22.72 | 201 | 12.17 | 1715 | 12.89 | 133.06 | 22.7 | 444.3 | 0.0 | 7.9 | 1.1 | 14.7 | 13.4 |
| rest | 22.72 | 201 | 12.17 | 1711 | 12.88 | 133.06 | 22.7 | 444.3 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 211 | 80.65 | 12574 | 12.87 | 133.06 | 22.7 | 563.1 | 0.0 | 11.7 | 1.4 | 14.4 | 13.2 |
| pan-framing-pass3 | 22.72 | 209 | 80.65 | 11890 | 12.87 | 133.06 | 22.7 | 568.1 | 0.0 | 7.8 | 1.4 | 14.1 | 12.3 |
| pan-max-pass3 | 22.72 | 175 | 20.25 | 295 | 73.21 | 133.06 | 22.7 | 587.5 | 0.0 | 8.5 | 1.5 | 13.6 | 11.4 |
| pans-rest | 22.72 | 211 | 80.65 | 11890 | 12.87 | 133.06 | 22.7 | 573.6 | 0.0 | 10.1 | 1.5 | 14.0 | 12.5 |
| pans-again | 22.72 | 212 | 80.51 | 11902 | 13.01 | 133.06 | 22.7 | 577.2 | 0.0 | 8.2 | 1.5 | 13.6 | 12.2 |
