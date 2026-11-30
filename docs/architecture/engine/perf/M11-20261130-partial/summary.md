# Perf summary, M11-20261130

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M11
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21600 minSdk=26 targetSdk=36  versionName=2.16.0
    commit: 1e4930bb3fbf839120d45f35b3cf7ca162f7e202
    clk_tck: 100
    date: 2026-11-30T09:15:08+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1243 | 1248 | 2184 | 1651 | 120 | 282.1 | 13 | 1 | 18 |
| 2 | 1248 | 1251 | 2035 | 1497 | 120 | 306.7 | 9 | 1 | 18 |
| 3 | 1305 | 1308 | 2109 | 1569 | 120 | 305.2 | 10 | 1 | 18 |
| 4 | 1302 | 1303 | 2026 | 1499 | 120 | 289.7 | 13 | 1 | 18 |
| 5 | 1274 | 1276 | 2047 | 1501 | 120 | 321.2 | 11 | 2 | 18 |

Median map-ready: 2047 ms (target: G1 baseline, then down); median map-delta: 1501 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1274 ms; median largest opening frame: 305.2 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 3 | 2 | 3 | 3 | 2 | 3 |
| compose | 177 | 177 | 176 | 177 | 177 | 177 |
| first commit | 292 | 290 | 291 | 291 | 291 | 291 |
| level 1 | 294 | 292 | 293 | 293 | 293 | 293 |
| level 0 | 477 | 476 | 489 | 480 | 480 | 480 |
| ground loaded | 1166 | 1095 | 1114 | 1117 | 1106 | 1114 |
| plan | 1649 | 1495 | 1567 | 1497 | 1499 | 1499 |
| ready | 1651 | 1497 | 1569 | 1499 | 1501 | 1501 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3523 | 110 | 3.12 | 110 | 36 | 44 | 77 | 35.5 | 74.7 | 6.0 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2798 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 662 | 54 | 8.16 | 57 | 85 | 48 | 0 | 0.00 | 54 | 543.5 |
| pan-framing | 673 | 43 | 6.39 | 53 | 81 | 39 | 0 | 0.00 | 43 | 560.2 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run:

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 47 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 67 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 54 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 50 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 42 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 43 | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: missing
- pan: missing

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 438.1 | 118.3 | 121.1 | 1694 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 201 | 1.97 | 132 | 24.10 | 133.06 | 22.7 | 438.1 | 0.0 | 6.1 | 1.0 | 14.7 | 12.5 |
| life | 22.72 | 201 | 2.76 | 412 | 12.88 | 133.06 | 22.7 | 438.1 | 0.0 | 7.4 | 1.1 | 14.9 | 13.6 |
| rest | 22.72 | 201 | 2.76 | 412 | 12.88 | 133.06 | 22.7 | 438.1 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 211 | 80.65 | 12734 | 12.87 | 133.06 | 22.7 | 563.8 | 0.0 | 8.2 | 1.4 | 14.1 | 13.1 |
| pan-framing-pass3 | 22.72 | 209 | 80.65 | 11661 | 12.87 | 133.06 | 22.7 | 569.3 | 0.0 | 8.8 | 1.5 | 13.6 | 12.8 |
