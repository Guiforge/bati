# Perf summary, M14-20261203

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M14
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21700 minSdk=26 targetSdk=36  versionName=2.17.0
    commit: a73ea6aeedf816426c50f53e3dcfc996c15d7224
    clk_tck: 100
    date: 2026-12-03T22:42:29+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 100 % / 22.0 C | 100 % / 23.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 100 % / 23.0 C | 100 % / 23.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 100 % / 23.0 C | 100 % / 23.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 23.0 C | 100 % / 23.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 23.0 C | 100 % / 23.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 100 % / 23.0 C | 100 % / 24.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1169 | 1174 | 1875 | 1428 | 120 | 264.6 | 19 | 1 | 16 |
| 2 | 1201 | 1203 | 1837 | 1364 | 120 | 237.0 | 13 | 1 | 16 |
| 3 | 1303 | 1304 | 1826 | 1372 | 120 | 248.5 | 11 | 1 | 16 |
| 4 | 1275 | 1286 | 1962 | 1459 | 120 | 284.7 | 10 | 1 | 16 |
| 5 | 1371 | 1373 | 1987 | 1525 | 120 | 250.6 | 15 | 1 | 16 |

Median map-ready: 1875 ms (target: G1 baseline, then down); median map-delta: 1428 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1275 ms; median largest opening frame: 250.6 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 1 | 2 | 2 | 2 | 2 | 2 |
| compose | 188 | 189 | 190 | 192 | 193 | 190 |
| first commit | 355 | 354 | 356 | 370 | 369 | 356 |
| level 1 | 357 | 355 | 358 | 372 | 371 | 358 |
| ground loaded | 1187 | 1161 | 1146 | 1228 | 1294 | 1187 |
| plan | 1426 | 1362 | 1370 | 1458 | 1523 | 1426 |
| ready | 1428 | 1364 | 1372 | 1459 | 1525 | 1428 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3596 | 31 | 0.86 | 31 | 36 | 38 | 57 | 38.7 | 78.1 | 3.4 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2584 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 700 | 12 | 1.71 | 46 | 65 | 11 | 0 | 0.00 | 11 | 351.2 |
| pan-framing | 702 | 13 | 1.85 | 40 | 69 | 13 | 0 | 0.00 | 12 | 356.0 |
| pan-max | 693 | 19 | 2.74 | 42 | 65 | 16 | 1 | 0.14 | 19 | 441.4 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 618 | 1 | 0.16 | 38 | 46 | 1 | 0 | 0.00 | 1 | 346.9 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1734 | 1283 | 698 | 14 | 2.01 | 38 | 69 | 13 | 0 | 0.00 | 13 | 354.8 |
| standard | 1686 | 1231 | 706 | 10 | 1.42 | 38 | 53 | 8 | 0 | 0.00 | 9 | 320.7 |
| lite | 1633 | 1178 | 706 | 8 | 1.13 | 38 | 53 | 6 | 0 | 0.00 | 7 | 314.5 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 7 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 12 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 13 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 13 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 16 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 13 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 19 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 26 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 17 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 13 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 15 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 14 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 5 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 10 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 10 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 5 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 10 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 8 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 47190 KiB
- pan: perfetto-pan.perfetto-trace, 26308 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 361.0 | 105.9 | 124.0 | 1872 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 203 | 1.27 | 1 | 23.88 | 133.06 | 22.7 | 361.0 | 0.0 | 7.2 | 1.1 | 14.8 | 12.8 |
| life | 22.72 | 205 | - | - | 12.91 | 133.06 | 22.7 | 361.0 | 0.0 | 7.4 | 1.2 | 14.4 | 12.7 |
| rest | 22.72 | 205 | - | - | 12.91 | 133.06 | 22.7 | 361.0 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 355.5 | 0.0 | 15.5 | 1.8 | 13.4 | 8.8 |
| pan-framing-pass3 | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 356.7 | 0.0 | 11.2 | 1.9 | 12.3 | 8.7 |
| pan-max-pass3 | 22.72 | 171 | 2.00 | 1 | 12.91 | 133.06 | 22.7 | 441.4 | 0.0 | 9.3 | 1.6 | 12.1 | 11.7 |
| pans-rest | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 366.6 | 0.0 | 12.1 | 2.2 | 11.8 | 8.9 |
| pans-again | 22.72 | 211 | - | - | 12.91 | 133.06 | 22.7 | 384.9 | 0.0 | 10.5 | 1.8 | 11.5 | 8.5 |
