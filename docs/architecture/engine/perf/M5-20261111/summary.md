# Perf summary, M5-20261111

Raw dumps beside this file. Verdict per target by hand in report.md.

    milestone: M5
    serial: 0c7eca63
    model: Fairphone 6
    android: 16
    screen: 1116x2484, Physical density: 480
    app:  versionCode=21303 minSdk=24 targetSdk=36  versionName=2.13.3
    commit: 7d3cd6e7553986f37b2c0dbbd1730728750ad786
    clk_tck: 100
    date: 2026-11-11T13:46:52+01:00
    map: bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich (village level 12, light nuit, quality rich except the quality-<q> phases)

## Refresh rate, thermal and battery per phase

| phase | refresh Hz before | refresh Hz after | thermal before | thermal after | battery before | battery after |
|---|---|---|---|---|---|---|
| cold-open | 60.000004 | 60.000004 | 0 | 0 | 86 % / 28.0 C | 87 % / 28.0 C |
| life | 60.000004 | 60.000004 | 0 | 0 | 87 % / 28.0 C | 88 % / 29.0 C |
| rest | 60.000004 | 60.000004 | 0 | 0 | 88 % / 29.0 C | 88 % / 29.0 C |
| meminfo-12 | 60.000004 | 60.000004 | 0 | 0 | 88 % / 29.0 C | 88 % / 29.0 C |
| pan-0.6 | 60.000004 | 60.000004 | 0 | 0 | 88 % / 29.0 C | 89 % / 28.0 C |
| pan-framing | 60.000004 | 60.000004 | 0 | 0 | 89 % / 28.0 C | 89 % / 28.0 C |
| pan-max | 60.000004 | 60.000004 | 0 | 0 | 89 % / 28.0 C | 90 % / 28.0 C |
| growth | 60.000004 | 60.000004 | 0 | 0 | 90 % / 28.0 C | 90 % / 28.0 C |
| quality-rich | 60.000004 | 60.000004 | 0 | 0 | 90 % / 28.0 C | 91 % / 28.0 C |
| quality-standard | 60.000004 | 60.000004 | 0 | 0 | 91 % / 28.0 C | 91 % / 28.0 C |
| quality-lite | 60.000004 | 60.000004 | 0 | 0 | 91 % / 28.0 C | 91 % / 28.0 C |
| perfetto | 60.000004 | 60.000004 | 0 | 0 | 91 % / 28.0 C | 92 % / 28.0 C |

## cold-open (x5, the new map at village level 12)

| run | TotalTime ms | WaitTime ms | map-ready ms | map-delta ms (ready - mount) | first frames | largest ms | deadline missed | slow bitmap uploads | [bati-perf] lines |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 1460 | 1462 | 2225 | 1521 | 46 | 868.2 | 4 | 3 | 8 |
| 2 | 1557 | 1559 | 1580 | 846 | 46 | 524.3 | 2 | 2 | 8 |
| 3 | 1279 | 1281 | 1320 | 736 | 46 | 444.0 | 3 | 1 | 8 |
| 4 | 1359 | 1361 | 1638 | 1040 | 47 | 650.1 | 3 | 1 | 8 |
| 5 | 1297 | 1304 | 1346 | 780 | 44 | 448.0 | 3 | 1 | 8 |

Median map-ready: 1580 ms (target: G1 baseline, then down); median map-delta: 846 ms (target: <= +150 ms; ready - mount, a stand-in for the Village tab without the map, not comparable to the +304 ms emulator figure).
Median TotalTime: 1359 ms; median largest opening frame: 524.3 ms.

```
[bati-perf] mount 109935549.41978
[bati-perf] mount 109935549.41978, stack:
[bati-perf] first commit 109935630.607071
[bati-perf] first commit 109935630.607071, stack:
[bati-perf] ground loaded 109936637.462123
[bati-perf] ground loaded 109936637.462123, stack:
[bati-perf] ready 109937070.548113
[bati-perf] ready 109937070.548113, stack:
[bati-perf] mount 109960271.343677
[bati-perf] mount 109960271.343677, stack:
[bati-perf] first commit 109960358.886333
[bati-perf] first commit 109960358.886333, stack:
[bati-perf] ground loaded 109961073.669197
[bati-perf] ground loaded 109961073.669197, stack:
[bati-perf] ready 109961117.050343
[bati-perf] ready 109961117.050343, stack:
[bati-perf] mount 109983610.261428
[bati-perf] mount 109983610.261428, stack:
[bati-perf] first commit 109983694.566116
[bati-perf] first commit 109983694.566116, stack:
[bati-perf] ground loaded 109984309.992574
[bati-perf] ground loaded 109984309.992574, stack:
[bati-perf] ready 109984345.996115
[bati-perf] ready 109984345.996115, stack:
[bati-perf] mount 110006978.380221
[bati-perf] mount 110006978.380221, stack:
[bati-perf] first commit 110007092.271992
[bati-perf] first commit 110007092.271992, stack:
[bati-perf] ground loaded 110007900.597513
[bati-perf] ground loaded 110007900.597513, stack:
[bati-perf] ready 110008018.161783
[bati-perf] ready 110008018.161783, stack:
[bati-perf] mount 110030970.667764
[bati-perf] mount 110030970.667764, stack:
[bati-perf] first commit 110031050.994795
[bati-perf] first commit 110031050.994795, stack:
[bati-perf] ground loaded 110031680.124222
[bati-perf] ground loaded 110031680.124222, stack:
[bati-perf] ready 110031750.675681
[bati-perf] ready 110031750.675681, stack:
```

## life (60 s untouched, tier 12)

| frames | deadline missed | missed % | janky | p50 ms | p90 ms | p99 ms | UI thread CPU % | render thread CPU % | JS thread CPU % |
|---|---|---|---|---|---|---|---|---|---|
| 0 | 0 | - | 0 | 4950 | 4950 | 4950 | 9.6 | 0.0 | 0.1 |

## rest (10 s after the life ended, 0 frames expected; uiautomator dump < 3 s)

| frames | janky | deadline missed | uiautomator dump |
|---|---|---|---|
| 0 | 0 | 0 | ms: 3426 |

## Pans (medians of 3 passes)

Check before reading: the three rows differ only by zoom=0.6 / none / zoom=max on the dev route; if the route ignores zoom= they measure the same framing (questions/G5-20.md item 3).

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 134 | 7 | 5.97 | 34 | 44 | 1 | 0 | 0.00 | 7 | 287.8 |
| pan-framing | 151 | 7 | 4.64 | 32 | 40 | 1 | 0 | 0.00 | 6 | 285.1 |
| pan-max | 141 | 7 | 4.96 | 32 | 38 | 1 | 0 | 0.00 | 7 | 284.9 |

## growth (warm start, medians of 3 runs, the 10 s after the link)

Check before reading: the growth plays only if the dev route honours mode=pret and jouer=1 on the new map; otherwise this row is an idle map (questions/G5-20.md item 4).
LaunchState per run: HOT HOT HOT

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| growth | 25 | 1 | 4.00 | 26 | 32 | 0 | 0 | 0.00 | 1 | 269.2 |

## quality (one cold open per level through quality=, pans at the framing, medians of 3 passes)

| level | map-ready ms | map-delta ms | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rich | 1346 | 772 | 156 | 8 | 5.26 | 40 | 44 | 3 | 0 | 0.00 | 7 | 285.0 |
| standard | 1381 | 805 | 141 | 7 | 4.49 | 32 | 40 | 2 | 0 | 0.00 | 7 | 283.6 |
| lite | 1341 | 779 | 156 | 7 | 4.49 | 32 | 40 | 0 | 0 | 0.00 | 7 | 284.0 |

## Perfetto traces (open in ui.perfetto.dev)

- open: perfetto-open.perfetto-trace, 15384 KiB
- pan: perfetto-pan.perfetto-trace, 6818 KiB

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 283.1 | 109.3 | 62.9 | 756 |
