# Perf summary, M16-20261204

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M16
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21700 minSdk=26 targetSdk=36  versionName=2.17.0
    commit: 19f04124bdd6e1ecb1165133b2abfb8fa1591a28
    clk_tck: 100
    date: 2026-12-04T21:31:13+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 96 % / 23.0 C | 96 % / 23.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1210 | 1219 | 1808 | 1343 | 120 | 236.3 | 18 | 9 | 16 |
| 2 | 1256 | 1261 | 1971 | 1486 | 120 | 266.3 | 15 | 3 | 16 |
| 3 | 1410 | 1415 | 1981 | 1507 | 120 | 286.7 | 13 | 1 | 16 |
| 4 | 1345 | 1348 | 1999 | 1484 | 120 | 278.9 | 18 | 2 | 16 |
| 5 | 1430 | 1433 | 1948 | 1456 | 120 | 271.8 | 26 | 2 | 16 |

Median map-ready: 1971 ms (target: G1 baseline, then down); median map-delta: 1484 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1345 ms; median largest opening frame: 271.8 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 2 | 2 | 2 | 2 | 2 | 2 |
| compose | 207 | 210 | 210 | 213 | 213 | 210 |
| first commit | 381 | 391 | 400 | 413 | 412 | 400 |
| level 1 | 383 | 393 | 402 | 415 | 414 | 402 |
| ground loaded | 1126 | 1251 | 1286 | 1262 | 1255 | 1255 |
| plan | 1339 | 1484 | 1505 | 1480 | 1454 | 1480 |
| ready | 1343 | 1486 | 1507 | 1484 | 1456 | 1484 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3420 | 208 | 6.08 | 208 | 36 | 53 | 81 | 39.9 | 78.4 | 3.7 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2388 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 699 | 16 | 2.29 | 40 | 69 | 16 | 0 | 0.00 | 15 | 373.2 |
| pan-framing | 698 | 14 | 2.01 | 44 | 65 | 13 | 0 | 0.00 | 13 | 363.8 |
| pan-max | 684 | 29 | 4.25 | 48 | 77 | 26 | 1 | 0.15 | 29 | 456.9 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 585 | 32 | 5.47 | 53 | 81 | 30 | 0 | 0.00 | 32 | 352.4 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1817 | 1352 | 701 | 17 | 2.43 | 40 | 69 | 15 | 0 | 0.00 | 16 | 367.9 |
| standard | 2055 | 1591 | 698 | 13 | 1.86 | 38 | 61 | 12 | 0 | 0.00 | 11 | 331.6 |
| lite | 2029 | 1526 | 703 | 11 | 1.57 | 38 | 61 | 10 | 0 | 0.00 | 10 | 321.2 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 10 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 16 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 16 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 12 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 14 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 15 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 29 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 25 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 30 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 19 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 17 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 15 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 15 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 8 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 13 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 9 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 11 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 16 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 41978 KiB
- pan: perfetto-pan.perfetto-trace, 27299 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 379.5 | 109.0 | 124.7 | 1883 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 206 | 1.27 | 1 | 24.30 | 133.06 | 22.7 | 379.5 | 0.0 | 8.4 | 1.3 | 14.4 | 12.8 |
| life | 22.72 | 208 | - | - | 13.33 | 133.06 | 22.7 | 379.5 | 0.0 | 7.6 | 1.3 | 14.7 | 12.7 |
| rest | 22.72 | 208 | - | - | 13.33 | 133.06 | 22.7 | 379.5 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 221 | - | - | 13.47 | 133.06 | 22.7 | 373.2 | 0.0 | 11.3 | 2.0 | 12.8 | 8.7 |
| pan-framing-pass3 | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 372.8 | 0.0 | 11.5 | 2.0 | 12.5 | 8.8 |
| pan-max-pass3 | 22.72 | 176 | 2.00 | 1 | 21.20 | 133.06 | 22.7 | 483.9 | 0.0 | 11.4 | 1.7 | 13.6 | 14.0 |
| pans-rest | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 394.0 | 0.0 | 12.3 | 2.2 | 11.2 | 8.9 |
| pans-again | 22.72 | 215 | - | - | 13.47 | 133.06 | 22.7 | 400.0 | 0.0 | 11.1 | 1.8 | 11.3 | 8.5 |
