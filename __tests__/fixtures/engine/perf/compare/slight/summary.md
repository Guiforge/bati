# Perf summary, fixture

Median map-ready: 1580 ms (target: G1 baseline, then down); median map-delta: 846 ms (target: <= +150 ms).

## Pans (medians of 3 passes)

| phase | frames | deadline missed | missed % | p90 ms | p99 ms | slow UI thread | slow bitmap uploads | uploads % | slow issue draw | TOTAL PSS MB |
|---|---|---|---|---|---|---|---|---|---|---|
| pan-0.6 | 131 | 6 | 4.58 | 32 | 44 | 3 | 0 | 0.00 | 0 | 283.0 |
| pan-framing | 131 | 6 | 4.00 | 32 | 44 | 3 | 0 | 0.00 | 0 | 283.0 |
| pan-max | 131 | 6 | 5.00 | 32 | 44 | 3 | 0 | 0.00 | 0 | 283.0 |

## meminfo-12 (village level 12, after the rest)

| TOTAL PSS MB | Native Heap MB | Graphics MB | Views |
|---|---|---|---|
| 311.5 | 61.0 | 80.1 | 612 |
