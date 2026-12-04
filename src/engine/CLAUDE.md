# src/engine

Pure village engine: data in, data out. Spec: `docs/architecture/engine/SPEC.md`.

## Rules for the agent

1. Read `npm run engine -- schema <kind>` before writing a config; never guess a field.
2. Run `validate` and `budget` after every content change; fix the first error first.
3. A visual change is done only with its `png` (or `render`, `sheet`) capture looked at with Read, and `diff` clean or updated on purpose, with the reason in the commit. `diff` baselines are local (gitignored): render them before the change, `diff` says how when none exist.
4. Time and randomness only through `src/engine/core/time.ts` and `rng.ts`.
5. Performance claims come from the phone, never from the atelier.
6. Never `--no-verify`, `-n`, `SKIP=` or `core.hooksPath`; never weaken a hook, a coverage threshold, a Biome rule level or a knip ignore. Acceptance tests land in the task's first commit as `test.failing` that assert a value, and are all plain `test` before the merge.
7. Undo your own edit with Edit, never `git checkout --`, `git restore` or `git stash pop` (blocked by `.claude/hooks/guard-bash.sh`); a blocked command is never retried through a script, an alias or `bash -c`.
8. No `adb`, `maestro`, Gradle or `scripts/iso/perf.sh` in a task's session: the emulator belongs to the harness's device gate, the phone to Guillaume. What a session measures, it measures without a device (`budget` and `profile`).
9. `rg -n` before `Read`; legacy files are read by line range, never whole.
10. Keep the `svgVariables` reload contract of `PlancheCarte.tsx`: it is the only way to re-decode an image.
11. A pure function the UI thread calls lives in `src/engine` with a `"worklet"` directive, never as a copy under `components/`.

## Visual lots (painting, placing, animating)

Learned on the guardian, rank and gag lots (2026-12). Each line cost a bake or a build once.

1. A spot is checked at every village level it is used at, not only the one in front of you: a building that grows later hides the cell (bear, salmon pond and boar each moved once for this).
2. An audit render is centred on the thing's real cell (`at=gx,gy`) and one is taken at the phone framing (`cadre=app`), day and night. A render framed beside it gets judged blind.
3. Commit the bake before any atelier build: a large dirty diff kills it with `spawnSync git ENOBUFS`. One writer in the tree, nobody writes during `npm run content`.
4. A painted animation is one strip edit (4 or 5 frames), with each frame's changed region pasted on the strip's own first frame. Frame-by-frame edits drift in colour and size; a pasted head shows a seam. A frame that will not paint cleanly is dropped and the loop re-timed, never shipped.
5. Paid calls: a hard USD cap per lot in the brief, at most three in flight, never two sharing an input file, no personal detail in a prompt. The ceilings in `scripts/iso/openai_loop.py` are the owner's to change.
6. The painter does not judge its own lot. Independent auditors (`mara` for painting, `anim` for motion) read the pack, each finding is checked on the image before it is acted on, and two rounds are the limit.
7. A lot that spans several agents leaves a `HANDOVER.md` (scripts, method, state) beside its audit pack; knowledge that outlives the lot goes to `docs/`, not the scratchpad.
8. Guardian (`crest` on a life entry): nothing glows, no fire nearby, no mascot look. It keeps its cell and pose while the screen stays on (`pinnedPlan`), and breathes through the host scale (`breath: true`), never through a two-frame swap, which reads as flicker.
9. `.perf` APK, when the owner asks for one: clean tree, delete `android/app/build/outputs/apk/release/app-release.apk` first (a stale one fails `packageRelease`), build, `./gradlew --stop`, `adb install -r`, never uninstall.

## Flags

- No engine flag: the iso map has one engine.
- `INTEGRATION` (`constants/isoPoc.ts`) is true in local builds (dev, `.perf`) and false in published builds and under jest. The player launch sets it true after the merge, behind its own gate (`CRITERES-V1.md` criteria 1 to 11, T45 round 2); rollback is a patch release with it false.
- One engine for every channel: no flag reads `DISTRIBUTION`; `src/distribution.ts` only decides the light. Flags reach `src/**` as parameters (`SceneInput.layers`, `quality`), never as imports.
- There is no legacy constraint: the old iso code is a source of ideas, never a reference to match.

## Import rules

| From | May import | Must not import |
| --- | --- | --- |
| `src/engine/**` | itself, types of `content/village/generated/index.node.ts` | React, React Native, Reanimated, `expo-*`, anything that imports them (for example `constants/isoPoc.ts`), `db/`, `src/village`, content ids as literals |
| `src/village/**` | `src/engine`, `db/` types | React, components, `expo-*` |
| `components/village/engine/**` | `src/engine`, `src/village`, `components/village/engine/content.ts` (the one door to the generated content: Metro and jest redirect only the exact relative string it uses) | `content/village/generated/index.app.ts`, `index.dev.ts` or `index.node.ts` directly (types aside), `db/` directly, raw content JSON, content ids as literals |
| `tools/engine/**` | `src/engine`, `src/village`, raw content JSON, zod | components |
| `content/village/**` | nothing | n/a |

`.biome/plugins/engineImports.grit` checks direct imports (the generated-index door for all of `components/village/`, no exception), `__tests__/engine-imports.test.ts` the transitive ones, and the `tools/engine` row on every tool file, with a two-entry ratchet (`bubbleModel`, `training`: they read `db/schema` values, which `src/village` may not). No `.tsx` under `src/engine/` or `src/village/`.

## Vocabulary

| Concept | Use | Legacy name (only in legacy files and atelier flags) |
| --- | --- | --- |
| Village level 1 to 12 | `villageLevel` | `VillageTier`, `palier`, `--tier` |
| Building category 1 to 4 | `category` | `tier`, `BuildingTier` |
| Quality level | `QualityLevel` (`rich`, `standard`, `lite`) | none |
| Light | `"day"`, `"night"` | `jour`, `nuit`, `--light jour` |
| Stage | `VisualStage` (rough, solid, grand, legendary, mythic) | `Stade`, `stade` |

The word "tier" alone is not used in new code.
