# Perf summary, M13-20261203

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M13
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21700 minSdk=26 targetSdk=36  versionName=2.17.0
    commit: f880011b391471e4af8da77181155d17a803b93d
    clk_tck: 100
    date: 2026-12-03T20:19:09+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 100 % / 24.0 C | 100 % / 24.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 100 % / 24.0 C | 100 % / 25.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 26.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1232 | 1235 | 3059 | 2596 | 120 | 347.0 | 28 | 2 | 16 |
| 2 | 1214 | 1219 | 1794 | 1312 | 120 | 251.5 | 17 | 1 | 16 |
| 3 | 1222 | 1225 | 1776 | 1323 | 120 | 306.3 | 22 | 1 | 16 |
| 4 | 1309 | 1311 | 1827 | 1363 | 120 | 217.5 | 19 | 1 | 16 |
| 5 | 1192 | 1195 | 1878 | 1417 | 120 | 272.2 | 18 | 1 | 16 |

Median map-ready: 1827 ms (target: G1 baseline, then down); median map-delta: 1363 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1222 ms; median largest opening frame: 272.2 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 2 | 1 | 1 | 2 | 2 | 2 |
| compose | 189 | 188 | 189 | 192 | 188 | 189 |
| first commit | 354 | 357 | 363 | 362 | 358 | 358 |
| level 1 | 356 | 359 | 365 | 366 | 360 | 360 |
| ground loaded | 2000 | 1103 | 1110 | 1135 | 1189 | 1135 |
| plan | 2594 | 1310 | 1321 | 1361 | 1415 | 1361 |
| ready | 2596 | 1312 | 1323 | 1363 | 1417 | 1363 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3561 | 69 | 1.94 | 69 | 36 | 40 | 73 | 39.0 | 78.9 | 3.6 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2872 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 702 | 12 | 1.71 | 38 | 61 | 10 | 0 | 0.00 | 12 | 376.7 |
| pan-framing | 702 | 14 | 1.99 | 40 | 65 | 13 | 0 | 0.00 | 14 | 360.6 |
| pan-max | 692 | 26 | 3.76 | 46 | 61 | 22 | 1 | 0.14 | 24 | 431.1 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 617 | 2 | 0.32 | 38 | 46 | 1 | 0 | 0.00 | 2 | 348.0 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1728 | 1280 | 706 | 13 | 1.84 | 38 | 65 | 12 | 0 | 0.00 | 12 | 358.2 |
| standard | 2279 | 1812 | 703 | 13 | 1.85 | 38 | 61 | 12 | 0 | 0.00 | 12 | 330.0 |
| lite | 2193 | 1726 | 709 | 8 | 1.13 | 38 | 48 | 7 | 0 | 0.00 | 7 | 308.8 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 12 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 7 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 16 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 14 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 17 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 14 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 26 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 26 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 21 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 15 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 13 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 13 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 7 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 13 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 14 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 7 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 8 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 10 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 45533 KiB
- pan: perfetto-pan.perfetto-trace, 25705 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 354.1 | 109.0 | 124.1 | 1924 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 217 | 1.27 | 1 | 48.91 | 133.06 | 22.7 | 354.1 | 0.0 | 8.0 | 1.1 | 14.9 | 12.8 |
| life | 22.72 | 205 | - | - | 12.91 | 133.06 | 22.7 | 354.1 | 0.0 | 7.3 | 1.3 | 14.5 | 12.3 |
| rest | 22.72 | 205 | - | - | 12.91 | 133.06 | 22.7 | 354.1 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 215 | - | - | 12.91 | 133.06 | 22.7 | 361.0 | 0.0 | 11.3 | 2.0 | 12.4 | 8.9 |
| pan-framing-pass3 | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 361.9 | 0.0 | 10.9 | 1.9 | 12.5 | 8.6 |
| pan-max-pass3 | 22.72 | 175 | 2.00 | 1 | 12.91 | 133.06 | 22.7 | 433.5 | 0.0 | 9.1 | 1.6 | 11.2 | 13.0 |
| pans-rest | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 383.5 | 0.0 | 12.3 | 2.3 | 11.7 | 8.9 |
| pans-again | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 387.6 | 0.0 | 10.3 | 1.8 | 11.0 | 8.5 |
