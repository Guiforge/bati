# Perf summary, M9-20261129

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M9
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21600 minSdk=26 targetSdk=36  versionName=2.16.0
    commit: c56cad37f1632f2b78096bc88179caf76ee29fcd
    clk_tck: 100
    date: 2026-11-29T21:18:02+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 25.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 86 % / 25.0 C | 86 % / 26.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 26.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 86 % / 26.0 C | 86 % / 27.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 86 % / 27.0 C | 86 % / 27.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 86 % / 27.0 C | 86 % / 27.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 86 % / 27.0 C | 86 % / 28.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 86 % / 28.0 C | 86 % / 28.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 86 % / 28.0 C | 86 % / 28.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1299 | 1307 | 1978 | 1465 | 120 | 313.1 | 10 | 1 | 18 |
| 2 | 1377 | 1382 | 1976 | 1368 | 120 | 286.1 | 9 | 1 | 18 |
| 3 | 1420 | 1422 | 2080 | 1543 | 120 | 367.6 | 16 | 2 | 18 |
| 4 | 1328 | 1334 | 1836 | 1317 | 120 | 293.6 | 10 | 1 | 18 |
| 5 | 1312 | 1315 | 1944 | 1399 | 120 | 340.7 | 10 | 1 | 18 |

Median map-ready: 1976 ms (target: G1 baseline, then down); median map-delta: 1399 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1328 ms; median largest opening frame: 313.1 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 3 | 3 | 3 | 3 | 2 | 3 |
| compose | 177 | 183 | 180 | 181 | 177 | 180 |
| first commit | 286 | 296 | 312 | 292 | 296 | 296 |
| level 1 | 291 | 302 | 317 | 298 | 301 | 301 |
| level 0 | 486 | 502 | 544 | 497 | 496 | 497 |
| ground loaded | 1140 | 1065 | 1225 | 1067 | 1138 | 1138 |
| plan | 1463 | 1365 | 1540 | 1315 | 1397 | 1397 |
| ready | 1465 | 1368 | 1543 | 1317 | 1399 | 1399 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 274 | 274 | 100.00 | 274 | 450 | 450 | 450 | 3.8 | 108.5 | 5.3 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2851 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 61 | 58 | 100.00 | 450 | 450 | 54 | 58 | 100.00 | 58 | 537.9 |
| pan-framing | 61 | 60 | 100.00 | 450 | 450 | 49 | 60 | 100.00 | 60 | 581.5 |
| pan-max | 62 | 60 | 100.00 | 450 | 450 | 55 | 60 | 100.00 | 60 | 556.0 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 616 | 3 | 0.49 | 36 | 48 | 3 | 0 | 0.00 | 3 | 383.1 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1885 | 1370 | 57 | 57 | 100.00 | 450 | 450 | 51 | 57 | 100.00 | 57 | 535.9 |
| standard | 2237 | 1734 | 678 | 37 | 5.46 | 48 | 77 | 30 | 0 | 0.00 | 37 | 430.2 |
| lite | 2052 | 1533 | 666 | 46 | 6.91 | 48 | 81 | 39 | 0 | 0.00 | 46 | 437.6 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 53 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 61 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 58 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 54 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 60 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 61 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 52 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 62 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 60 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 56 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 57 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 57 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 46 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 37 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 32 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 47 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 46 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 42 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 41194 KiB
- pan: perfetto-pan.perfetto-trace, 16122 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 594.6 | 298.1 | 108.2 | 1694 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 87.58 | 218 | 24.08 | 133.06 | 197.2 | 0.0 | 5.7 | 1.4 | 14.2 | 12.0 |
| life | 170.57 | 218 | 12.84 | 133.06 | 197.2 | 200.0 | 15.6 | 204.3 | 15.2 | 17.2 |
| rest | 170.57 | 218 | 12.84 | 133.06 | 197.2 | - | - | - | - | - |
| pan-0.6-pass3 | 170.57 | 218 | 12.84 | 133.06 | 190.9 | 200.0 | 16.1 | 198.9 | 12.4 | 15.2 |
| pan-framing-pass3 | 170.57 | 218 | 12.84 | 133.06 | 188.9 | 200.0 | 15.8 | 200.8 | 12.5 | 15.3 |
| pan-max-pass3 | 170.57 | 218 | 12.84 | 133.06 | 192.0 | 200.0 | 15.8 | 199.1 | 12.7 | 15.2 |
