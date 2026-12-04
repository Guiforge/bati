# Perf summary, M10-20261129

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M10
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21600 minSdk=26 targetSdk=36  versionName=2.16.0
    commit: 56c64d22b8a7e9306f6a49360dd285a17e985355
    clk_tck: 100
    date: 2026-11-29T22:40:21+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 86 % / 24.0 C | 86 % / 25.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 27.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 86 % / 27.0 C | 86 % / 27.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 86 % / 27.0 C | 86 % / 27.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1345 | 1347 | 2500 | 1956 | 120 | 421.1 | 13 | 1 | 18 |
| 2 | 1275 | 1278 | 2035 | 1533 | 120 | 332.4 | 10 | 1 | 18 |
| 3 | 1239 | 1243 | 2001 | 1530 | 120 | 313.0 | 12 | 1 | 18 |
| 4 | 1181 | 1182 | 1934 | 1466 | 120 | 287.9 | 10 | 1 | 18 |
| 5 | 1182 | 1184 | 1941 | 1472 | 120 | 281.1 | 11 | 1 | 18 |

Median map-ready: 2001 ms (target: G1 baseline, then down); median map-delta: 1530 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1239 ms; median largest opening frame: 313.0 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 2 | 2 | 2 | 2 | 2 | 2 |
| compose | 177 | 177 | 177 | 176 | 176 | 177 |
| first commit | 293 | 291 | 290 | 286 | 285 | 290 |
| level 1 | 298 | 296 | 295 | 291 | 290 | 295 |
| level 0 | 505 | 475 | 473 | 483 | 461 | 475 |
| ground loaded | 1392 | 1148 | 1162 | 1083 | 1069 | 1148 |
| plan | 1954 | 1531 | 1528 | 1464 | 1470 | 1528 |
| ready | 1956 | 1533 | 1530 | 1466 | 1472 | 1530 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3577 | 54 | 1.51 | 54 | 34 | 40 | 65 | 35.5 | 75.2 | 6.0 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2909 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 676 | 36 | 5.27 | 48 | 77 | 32 | 0 | 0.00 | 36 | 514.5 |
| pan-framing | 668 | 43 | 6.44 | 53 | 85 | 40 | 0 | 0.00 | 43 | 510.5 |
| pan-max | 672 | 42 | 6.25 | 48 | 81 | 33 | 0 | 0.00 | 42 | 525.0 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 616 | 2 | 0.32 | 36 | 44 | 1 | 0 | 0.00 | 2 | 335.6 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1945 | 1448 | 668 | 43 | 6.44 | 53 | 81 | 37 | 0 | 0.00 | 43 | 552.3 |
| standard | 1881 | 1403 | 665 | 44 | 6.62 | 48 | 81 | 35 | 1 | 0.15 | 44 | 525.9 |
| lite | 1897 | 1417 | 670 | 42 | 6.25 | 48 | 85 | 34 | 0 | 0.00 | 42 | 491.8 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 39 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 31 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 36 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 53 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 36 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 43 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 48 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 42 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 40 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 43 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 36 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 49 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 69 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 44 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 30 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 80 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 38 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 42 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 43358 KiB
- pan: perfetto-pan.perfetto-trace, 31523 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 464.8 | 120.4 | 162.1 | 1694 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 201 | 1.97 | 128 | 26.31 | 133.06 | 22.7 | 464.8 | 0.0 | 6.1 | 1.1 | 14.7 | 12.2 |
| life | 22.72 | 215 | 13.69 | 1928 | 12.88 | 133.06 | 22.7 | 464.8 | 0.0 | 7.4 | 1.1 | 14.6 | 12.2 |
| rest | 22.72 | 215 | 13.69 | 1924 | 12.88 | 133.06 | 22.7 | 464.8 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 209 | 80.65 | 11577 | 12.87 | 133.06 | 22.7 | 530.7 | 0.0 | 8.2 | 1.4 | 13.9 | 10.5 |
| pan-framing-pass3 | 22.72 | 209 | 80.64 | 11610 | 12.87 | 133.06 | 22.7 | 525.0 | 0.0 | 8.7 | 1.6 | 13.8 | 10.5 |
| pan-max-pass3 | 22.72 | 209 | 80.65 | 11674 | 12.87 | 133.06 | 22.7 | 525.0 | 0.0 | 8.9 | 1.5 | 14.0 | 10.5 |
| pans-rest | 22.72 | 211 | 80.64 | 11610 | 12.87 | 133.06 | 22.7 | 546.9 | 0.0 | 8.5 | 1.7 | 13.7 | 10.5 |
| pans-again | 22.72 | 213 | 80.50 | 11566 | 13.01 | 133.06 | 22.7 | 583.7 | 0.0 | 7.7 | 1.6 | 13.9 | 10.3 |
