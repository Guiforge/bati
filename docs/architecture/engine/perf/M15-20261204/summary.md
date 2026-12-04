# Perf summary, M15-20261204

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M15
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21700 minSdk=26 targetSdk=36  versionName=2.17.0
    commit: 9ca749a38bbd329cb4bcf3e94f5c7651c4df309f
    clk_tck: 100
    date: 2026-12-04T11:25:14+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 93 % / 25.0 C | 94 % / 25.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 94 % / 25.0 C | 94 % / 26.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 94 % / 26.0 C | 94 % / 26.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 94 % / 26.0 C | 94 % / 26.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 94 % / 26.0 C | 95 % / 26.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 95 % / 26.0 C | 95 % / 26.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 96 % / 27.0 C | 96 % / 27.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 96 % / 27.0 C | 96 % / 27.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 96 % / 27.0 C | 96 % / 27.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 96 % / 27.0 C | 96 % / 28.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 96 % / 28.0 C | 97 % / 28.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 97 % / 28.0 C | 97 % / 28.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1386 | 1390 | 3444 | 2975 | 120 | 293.7 | 25 | 3 | 16 |
| 2 | 1348 | 1351 | 2130 | 1604 | 120 | 308.1 | 13 | 1 | 16 |
| 3 | 1464 | 1468 | 2162 | 1674 | 120 | 292.3 | 12 | 2 | 16 |
| 4 | 1224 | 1229 | 1805 | 1352 | 120 | 284.7 | 16 | 1 | 16 |
| 5 | 1206 | 1209 | 1790 | 1335 | 120 | 272.9 | 18 | 2 | 16 |

Median map-ready: 2130 ms (target: G1 baseline, then down); median map-delta: 1604 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1348 ms; median largest opening frame: 292.3 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 2 | 1 | 2 | 2 | 2 | 2 |
| compose | 209 | 210 | 211 | 209 | 208 | 209 |
| first commit | 385 | 403 | 408 | 388 | 385 | 388 |
| level 1 | 387 | 405 | 410 | 390 | 387 | 390 |
| ground loaded | 2073 | 1356 | 1399 | 1131 | 1130 | 1356 |
| plan | 2973 | 1602 | 1672 | 1350 | 1333 | 1602 |
| ready | 2975 | 1604 | 1674 | 1352 | 1335 | 1604 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3595 | 35 | 0.97 | 35 | 36 | 40 | 57 | 39.8 | 78.6 | 3.6 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2644 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 697 | 14 | 2.00 | 40 | 73 | 12 | 0 | 0.00 | 13 | 391.7 |
| pan-framing | 700 | 13 | 1.86 | 44 | 69 | 13 | 0 | 0.00 | 13 | 364.7 |
| pan-max | 684 | 26 | 3.80 | 48 | 73 | 25 | 1 | 0.14 | 26 | 449.3 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 616 | 4 | 0.65 | 38 | 48 | 4 | 0 | 0.00 | 4 | 352.7 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1739 | 1282 | 701 | 9 | 1.28 | 38 | 53 | 7 | 0 | 0.00 | 9 | 362.9 |
| standard | 2354 | 1891 | 701 | 9 | 1.28 | 38 | 53 | 9 | 0 | 0.00 | 8 | 329.8 |
| lite | 2143 | 1698 | 702 | 8 | 1.14 | 38 | 53 | 6 | 0 | 0.00 | 7 | 314.7 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 13 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 18 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 14 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 8 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 19 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 13 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 29 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 26 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 26 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 9 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 16 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 7 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 7 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 9 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 10 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 9 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 8 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 8 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 46689 KiB
- pan: perfetto-pan.perfetto-trace, 28204 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 371.8 | 107.2 | 124.4 | 1883 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 220 | 1.27 | 1 | 49.59 | 133.06 | 22.7 | 371.8 | 0.0 | 7.4 | 1.2 | 14.9 | 12.8 |
| life | 22.72 | 208 | - | - | 13.33 | 133.06 | 22.7 | 371.8 | 0.0 | 7.4 | 1.2 | 14.7 | 12.7 |
| rest | 22.72 | 208 | - | - | 13.33 | 133.06 | 22.7 | 371.8 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 218 | - | - | 13.47 | 133.06 | 22.7 | 396.1 | 0.0 | 11.4 | 2.0 | 12.8 | 8.8 |
| pan-framing-pass3 | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 369.2 | 0.0 | 11.2 | 2.0 | 12.3 | 8.8 |
| pan-max-pass3 | 22.72 | 180 | 2.00 | 1 | 13.47 | 133.06 | 22.7 | 458.0 | 0.0 | 10.4 | 1.7 | 11.6 | 11.4 |
| pans-rest | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 393.3 | 0.0 | 12.0 | 2.2 | 12.1 | 8.7 |
| pans-again | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 392.2 | 0.0 | 9.7 | 1.7 | 11.7 | 8.4 |
