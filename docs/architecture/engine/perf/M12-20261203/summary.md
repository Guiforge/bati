# Perf summary, M12-20261203

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M12
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21700 minSdk=26 targetSdk=36  versionName=2.17.0
    commit: aead0898896570d2e89ca3950b7d54959973f26a
    clk_tck: 100
    date: 2026-12-03T14:58:00+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 25.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 100 % / 25.0 C | 100 % / 26.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 26.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 100 % / 26.0 C | 100 % / 27.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 100 % / 27.0 C | 100 % / 27.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 100 % / 27.0 C | 100 % / 27.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 100 % / 27.0 C | 100 % / 27.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 100 % / 27.0 C | 100 % / 27.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1337 | 1343 | 3302 | 2774 | 120 | 312.4 | 28 | 4 | 16 |
| 2 | 1396 | 1398 | 1917 | 1400 | 120 | 238.7 | 15 | 1 | 16 |
| 3 | 1271 | 1276 | 1874 | 1369 | 120 | 283.8 | 12 | 2 | 16 |
| 4 | 1336 | 1340 | 2002 | 1485 | 120 | 306.2 | 15 | 2 | 16 |
| 5 | 1395 | 1401 | 1890 | 1407 | 120 | 252.0 | 11 | 1 | 16 |

Median map-ready: 1917 ms (target: G1 baseline, then down); median map-delta: 1407 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1337 ms; median largest opening frame: 283.8 ms.

| mark | run 1 | run 2 | run 3 | run 4 | run 5 | median |
|---|---|---|---|---|---|---|
| mount | 0 | 0 | 0 | 0 | 0 | 0 |
| content | 3 | 3 | 4 | 3 | 2 | 3 |
| compose | 196 | 197 | 197 | 200 | 201 | 197 |
| first commit | 380 | 372 | 378 | 388 | 393 | 380 |
| level 1 | 382 | 374 | 381 | 390 | 395 | 382 |
| ground loaded | 2151 | 1180 | 1131 | 1243 | 1185 | 1185 |
| plan | 2773 | 1399 | 1367 | 1483 | 1405 | 1405 |
| ready | 2774 | 1400 | 1369 | 1485 | 1407 | 1407 |

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 3494 | 135 | 3.86 | 135 | 36 | 42 | 77 | 40.0 | 80.7 | 3.6 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 2812 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 699 | 13 | 1.86 | 40 | 69 | 12 | 0 | 0.00 | 13 | 397.9 |
| pan-framing | 703 | 14 | 1.99 | 38 | 65 | 13 | 0 | 0.00 | 12 | 365.9 |
| pan-max | 689 | 23 | 3.34 | 44 | 73 | 21 | 1 | 0.14 | 23 | 456.6 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 615 | 4 | 0.65 | 40 | 48 | 2 | 0 | 0.00 | 4 | 354.6 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1778 | 1316 | 698 | 17 | 2.44 | 38 | 73 | 15 | 0 | 0.00 | 16 | 365.0 |
| standard | 2380 | 1915 | 705 | 12 | 1.70 | 38 | 65 | 11 | 0 | 0.00 | 10 | 335.0 |
| lite | 2136 | 1682 | 704 | 12 | 1.70 | 38 | 65 | 8 | 0 | 0.00 | 11 | 314.2 |

## Frame timeline per pan pass (jank types)

gfxinfo's deadline missed counts a stuffed buffer queue and a slow frame alike; Buffer Stuffing is a frame waiting for a buffer behind an earlier late frame, App Deadline Missed is the app's own frame late. The frame timeline needs Android 12 (API 31) or later; an older AVD gives 0 timeline frames. Perfetto runs during each pass's gfxinfo window, so pan figures of runs from before this change (M5) were taken without it.

| phase | pass | gfxinfo deadline missed | timeline frames | Buffer Stuffing | App Deadline Missed | other jank |
|---|---|---|---|---|---|---|
| pan-0.6 | 1 | 13 | not measured | not measured | not measured | not measured |
| pan-0.6 | 2 | 13 | not measured | not measured | not measured | not measured |
| pan-0.6 | 3 | 17 | not measured | not measured | not measured | not measured |
| pan-framing | 1 | 11 | not measured | not measured | not measured | not measured |
| pan-framing | 2 | 14 | not measured | not measured | not measured | not measured |
| pan-framing | 3 | 14 | not measured | not measured | not measured | not measured |
| pan-max | 1 | 25 | not measured | not measured | not measured | not measured |
| pan-max | 2 | 23 | not measured | not measured | not measured | not measured |
| pan-max | 3 | 23 | not measured | not measured | not measured | not measured |
| quality-rich | 1 | 18 | not measured | not measured | not measured | not measured |
| quality-rich | 2 | 17 | not measured | not measured | not measured | not measured |
| quality-rich | 3 | 15 | not measured | not measured | not measured | not measured |
| quality-standard | 1 | 9 | not measured | not measured | not measured | not measured |
| quality-standard | 2 | 12 | not measured | not measured | not measured | not measured |
| quality-standard | 3 | 13 | not measured | not measured | not measured | not measured |
| quality-lite | 1 | 5 | not measured | not measured | not measured | not measured |
| quality-lite | 2 | 12 | not measured | not measured | not measured | not measured |
| quality-lite | 3 | 12 | not measured | not measured | not measured | not measured |
| perfetto-pan | - | - | not measured | not measured | not measured | not measured |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 44567 KiB
- pan: perfetto-pan.perfetto-trace, 25945 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 373.6 | 107.9 | 124.1 | 1929 |

## Textures and frame stages

The budget is HWUI's `Max resource usage` (twelve screens); textures plus render targets above it re-upload bitmaps every frame. Stage medians in ms over the dump's frames: wait = Vsync - IntendedVsync, ui = Vsync to SyncQueued, sync = SyncStart to IssueDrawCommandsStart (the upload stage), draw, swap.

| dump | Texture MiB | entries | Scratch MiB | entries | RenderTarget MiB | budget MiB | Bitmap malloced MB | PSS MB | wait | ui | sync | draw | swap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cold-open-1 | 22.72 | 219 | 1.27 | 1 | 49.08 | 133.06 | 22.7 | 373.6 | 0.0 | 7.5 | 1.2 | 14.8 | 12.9 |
| life | 22.72 | 206 | - | - | 13.06 | 133.06 | 22.7 | 373.6 | 0.0 | 7.8 | 1.2 | 14.7 | 12.7 |
| rest | 22.72 | 206 | - | - | 13.06 | 133.06 | 22.7 | 373.6 | - | - | - | - | - |
| pan-0.6-pass3 | 22.72 | 216 | - | - | 13.20 | 133.06 | 22.7 | 401.1 | 0.0 | 11.5 | 2.1 | 12.4 | 8.9 |
| pan-framing-pass3 | 22.72 | 214 | - | - | 13.20 | 133.06 | 22.7 | 372.5 | 0.0 | 11.4 | 2.2 | 12.2 | 8.7 |
| pan-max-pass3 | 22.72 | 177 | 2.00 | 1 | 13.20 | 133.06 | 22.7 | 457.2 | 0.0 | 12.1 | 1.7 | 13.2 | 14.5 |
| pans-rest | 22.72 | 214 | - | - | 13.20 | 133.06 | 22.7 | 382.4 | 0.0 | 12.3 | 2.3 | 10.7 | 8.8 |
| pans-again | 22.72 | 214 | - | - | 13.20 | 133.06 | 22.7 | 402.7 | 0.0 | 10.9 | 2.0 | 11.2 | 8.5 |
