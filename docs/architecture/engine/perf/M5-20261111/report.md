# Perf report M5, 2026-11-11

The new map (VillageMap) on the dev route, measured on the Fairphone 6 with `scripts/iso/perf.sh 0c7eca63 M5`. Raw dumps and `summary.md` beside this file. Run by Claude with Guillaume's phone plugged in; the verdict below is a proposal, Guillaume's `G5-24: ok` makes it the M5 report.

## 1. Identity

| | |
| --- | --- |
| Milestone | M5 |
| Commit | `7d3cd6e75` (before G5-39, the non-finite Svg guard, and before G6-15) |
| Build | `.perf` (`com.guiforge.bati.perf`), `npm run android:release`, `BATI_CONTENT=dev`, arm64-v8a, versionCode 21303, versionName 2.13.3 |
| Image cache | not cleared by hand: the app clears it when the sprite fingerprint changes (`cacheImages.ts`), not checked separately |
| Map | `bati://dev-iso?nu=1&palier=12&ambiance=nuit&quality=rich`: village level 12, night, rich |
| Device | Fairphone 6, Android 16 (LineageOS), 1116 x 2484 px, density 480 |
| Refresh rate | 60 Hz in every phase (the panel can go to 120 Hz; it never did here) |
| Thermal, battery | thermal status 0 throughout; battery 86 to 92 % charging, 28 to 29 C |

## 2. Static budgets

`npm run engine -- budget --quality all --json` at level 12 (`budget.json`): every line under its ceiling at rich, standard and lite, day and night. Total Svg bitmap 0.58 screens by day at rich (ceiling 2), 0.05 at night; distinct decode pairs 18 to 19 (ceiling 26); 0 animated hosts (no actors before G6).

## 3. Hermes bench

Not in v1.

## 4. Open (x5 cold, medians)

| `am start` TotalTime | map ready | map delta (ready - mount) | largest opening frame | slow bitmap uploads |
| --- | --- | --- | --- | --- |
| 1 359 ms | 1 580 ms | 846 ms | 524 ms | 1 (runs: 3, 2, 1, 1, 1) |

Marks per open: mount, first commit (+80 to 115 ms), ground loaded (+615 to 1 007 ms after first commit), ready (+35 to 433 ms). The ground load is most of the map's share. Run 1 is the outlier (map ready 2 225 ms, largest frame 868 ms), as a first cold open after install usually is.

## 5. Life, 60 s untouched

0 frames drawn; UI thread 9.6 % CPU, render 0.0 %, JS 0.1 %. Expected before G6: no walker, animal or air layer yet, and cloud shadows are day only.

## 6. Rest after life

0 frames in 10 s. `uiautomator dump` 3 426 ms.

## 7. Pans (medians of 3 passes)

| zoom | frames | deadline missed | p90 | p99 | slow UI thread | slow bitmap uploads | slow issue draw |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0.6 | 134 | 7 (5.97 %) | 34 ms | 44 ms | 1 | 0 | 7 |
| framing | 151 | 7 (4.64 %) | 32 ms | 40 ms | 1 | 0 | 6 |
| max | 141 | 7 (4.96 %) | 32 ms | 38 ms | 1 | 0 | 7 |

Nearly the same 7 missed deadlines at every zoom, with slow issue draw on most of them: the cost looks like the draw of the whole tree on each pan step, not decode (0 slow uploads).

## 8. Growth on a warm start

3 HOT starts, 25 frames, 1 missed deadline (4 %), p90 26 ms, p99 32 ms. `useGrowth` (G6-06) merged after this commit, so whether the growth actually played on the dev route is not proven by this row (questions/G5-20.md item 4).

## 9. Memory, village level 12 after the rest

PSS 283.1 MB, native heap 109.3 MB, graphics 62.9 MB, 756 views. Pans hold 285 to 288 MB, growth 269 MB.

## 10. Quality switch

One cold open per level: rich 1 346 / 772 ms, standard 1 381 / 805 ms, lite 1 341 / 779 ms (map ready / delta), the same pans within one frame. The three levels differ by nothing measurable here: at level 12 night the budgets show they decode nearly the same pairs.

## 11. Verdict per target

| Target | M5 | Verdict |
| --- | --- | --- |
| Map ready: G1 baseline, then down | 1 580 ms | **First figure.** No G1 phone baseline (the old map crashes, G1-03): this is the baseline every later milestone must beat |
| Map delta <= +150 ms | +846 ms | **Fails**, by 5.6x. Most of it is ground loaded (600 to 1 000 ms after first commit) |
| Pans: deadline missed <= 1 %, slow uploads < 1 % | 4.6 to 6.0 % missed, 0 % uploads | **Fails** on deadlines, passes on uploads |
| Life 60 s: G1 baseline, then down | 0 frames, UI 9.6 % | First figure; not meaningful until G6 animates the map |
| Rest: 0 frames in 10 s, dump < 3 s | 0 frames, 3 426 ms | Frames pass, **dump fails** by 0.4 s |
| Memory at level 12: today's Village + 80 MB | 283.1 MB | **Not decidable**: no figure of today's Village (old map crashes). Proposed: this becomes the reference |
| Tap accuracy | jest | not a phone measure |

Deltas: none against M1 or G1, which have no phone figures (questions/G1-03 and VALIDATIONS.md).

Items for Guillaume:

1. The map delta is the biggest miss. The ground load (lazy per-level ground modules, G5-04 and G5-29) sits between first commit and ready. A fix task should measure where those 600 to 1 000 ms go in `perfetto-open.perfetto-trace` before changing anything.
2. Pans miss about 5 % of deadlines at 60 Hz with slow issue draw: look at `perfetto-pan.perfetto-trace` for the RenderThread's draw of the ground Svgs.
3. The quality levels change nothing at level 12 night, so the quality switch cannot rescue a slow phone yet.
4. Accept 1 580 ms map ready and 283 MB PSS as the reference the spec's "then down" counts from, since G1 has none.
5. APK: 109 MB arm64 `.perf` build. No earlier `.perf` APK was kept, so there is no delta; G5-26 (size budget) needs one from the next build.

## 12. Paths

- Summary: `summary.md`; budgets: `budget.json`
- Cold opens: `cold-open-<n>-{coldstart,gfxinfo,logcat,framestats-*}.txt`
- Phases: `life-*`, `rest-*`, `meminfo-12-*`, `pan-*`, `growth-*`, `quality-*` and `env-<phase>-{before,after}-{battery,display,thermal}.txt`
- Traces: `perfetto-open.perfetto-trace`, `perfetto-pan.perfetto-trace` (open in ui.perfetto.dev)
