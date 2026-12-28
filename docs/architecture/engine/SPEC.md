# Bati iso engine: implementation spec

Version 2.4 · 11 Nov 2026 · Guillaume (Guiforge)

Once committed, this file is the reference the agents read. Guillaume changes it, or Claude on his explicit instruction; the supervising session folds into it the decisions it took by audit (Running it, Supervising a run); a task's session never touches it. Decisions taken during the run live in `docs/architecture/engine/questions/` until they are folded back here (Running it, Supervising a run).

## Summary

We rebuild Bati's isometric village on a small, data-driven TypeScript engine: content lives in validated config files, a pure `composeScene()` turns village state into a sorted list of entities, and thin React Native components draw it. Buildings, effects, characters and their behaviours are added by writing config, not engine code. Everything except the final performance verdict can be developed and checked without a phone.

Status: v2.4 (11 Nov 2026), written after an audit of v2.3 against the repo, the M5 phone report and the five goals below, with G0 to G5 done and G6 half done. It changes the goals, the performance method (a ladder: no device, emulator, phone), the look gate, the content seams that keep the engine flexible, the dev loop, the last three groups (G7, G8, G9) and the harness's stops. Nothing already built is thrown away. The audit log at the end lists what changed in each version.

### Goals

Five, in Guillaume's words (2026-11-11). Each has the proof that says it is met; the engine is finished when the five proofs hold.

| Goal | Means | Proof |
| --- | --- | --- |
| **Simple** | Each part has one job (projection, camera, clock, depth, picking, roads, behaviours, effects, lighting, quality), with a tested contract. The spec, the plan and the harness stay small enough to read. | An agent adds a 22nd building and a new villager with `new`, `place` and `check`, and nothing changes under `src/engine` or `components/village/engine`. |
| **Performant** | Budgets counted without a device, regressions caught on an emulator, the verdict on the phone (Performance, The ladder). No work at rest. | The phone targets, as absolute figures, green on the emulator rung and then on the Fairphone. |
| **Bati's** | The engine exists for Bati's village and runs its config: a building, an effect, a villager or a behaviour is a config file plus its assets, and the engine knows no content id. "Easy" means **good by default**: a folder of paintings, a footprint and a position give a building that is grounded, shadowed, lit, alive and right at night, with no other input. | Every row of "Bati features the engine must carry" has its test, and the Village tab draws the new map. |
| **Agent-first** | A CLI with JSON output, deterministic time and seeds, and a loop without a device for the look and for the cost: an agent sees what it built and what it costs in seconds (Agent tooling, The dev loop). | `png`, `film`, `check` and `profile` each answer in under 5 s with no browser, emulator or phone. |
| **Beautiful** | A hand-painted world, warm, dense and alive, inked like a Belgian comic (`docs/designs/village-style-bible.md`): the map of a premium painted RPG, not a diagram of one. | Guillaume approves levels 1, 6 and 12, day and night, on a page of captures and on the Fairphone (Look gate); the rubric score is advice, and the measurable rows of the style bible never get worse (2026-11-17). |

Legacy is a toolbox, never a contract (Guillaume, 2026-11-07 and 2026-11-11): no iso village has shipped, so the old code may give an algorithm or a starting value when it helps, and it never decides a file format or a budget.

### Non-goals

- No ECS, no WebGL, no Skia, no 3D: the village has a few hundred objects (Godot's own argument for scene composition over ECS at this scale).
- No free placement by the player: the grid layout stays fixed and everything derives from the journal (roadmap rule §7).
- No editor GUI: config files, the CLI and the web atelier are the tools.
- No Hermes VM built from source, no MCP server: each waits for a measure or a need.
- No compatibility layer: no adapters over the old code, no second engine behind a flag, no regenerated old constants, no test that imports the old engine. The old code is a source of ideas, then deleted.
- Not in v1, on purpose, with the seam that keeps each one cheap later (Content and config, Seams): seasons, events, a second biome, a second map, a larger map, earned objects, visits, an automatic quality monitor. Their typed inputs exist; nothing else is built for them until one is asked for.

### Decisions

| Decision | Source |
| --- | --- |
| All engine code, types, folders and config keys in English | Guillaume, 2026-11-05 |
| Roads are a built-in engine system, not per-building config | Guillaume, 2026-11-05 |
| Adding a building, an animation or a character must be simple; characters run behaviour loops (an "AI" capability) | Guillaume, 2026-11-05 |
| The engine carries every essential feature of Bati's village | Guillaume, 2026-11-05 |
| If native code is ever needed, it is Rust through uniffi-bindgen-react-native (generated glue, no hand-written C++); none is expected | Guillaume, 2026-11-05 |
| Rendering stays React Native views + Reanimated + expo-image + react-native-svg | `DECISIONS.md`, 2026-10-27, confirmed by the performance research |
| Art direction: Belgian comic, dark fantasy but friendly; Clash of Clans is the reference for interactions only | `DECISIONS.md`, 2026-10-28 and 2026-10-30 |
| No legacy constraint: no iso village has shipped, so the old iso code is a source of ideas, never a reference to match; art, rules and layout can be redrawn. The only data to protect is what players have today: the journal and backups | Guillaume, 2026-11-07 |
| Agents get a scene-to-PNG render in Node, with no browser (`engine png`), beside the atelier's exact render | Guillaume, 2026-11-07 |
| The whole plan runs unattended through a harness that tests, implements, audits and fixes; spending is not the constraint, correctness is | Guillaume, 2026-11-07 |
| The five goals above; "easy" means good by default; the look is a painted premium RPG map inked like a Belgian comic | Guillaume, 2026-11-11 |
| Engine and configuration stay separate so that the map can grow, a second map can reuse the buildings, and seasons can come later without engine work; we do not build those now, we keep their seams | Guillaume, 2026-11-11 |
| Performance is iterated on a ladder: no device first, then the emulator, then the phone | Guillaume, 2026-11-11 |
| After v1 an agent must be able to iterate fast on the look and on the cost without an emulator: the dev loop is part of the engine | Guillaume, 2026-11-11 |
| Finish the engine: what is built stays, changes are added to the remaining groups | Guillaume, 2026-11-11 |
| The automatic quality monitor is not in v1: the three levels measured the same at M5, so the level is the device's RAM class and the player's setting | audit of v2.3, 2026-11-11 |

Decided since v2.3 (they were open): zod is a root dev dependency imported under `tools/` only; Playwright lives in `tools/atelier/package.json`; the engine and the look advance together. Still open, with the default this spec assumes:

- [ ] A "Village animations: rich, lite" setting, and the initial level from a low-RAM check in a local Kotlin module: **default yes**.

## Constraints

The engine lives inside the existing app and inherits all of its rules; `AGENTS.md` and `docs/architecture/performance.md` win over this spec where they are stricter.

### Stack (pinned by the repo, do not upgrade as part of this work)

| Package | Version |
| --- | --- |
| expo | \~58.0.22 |
| react-native | 0.88.1, New Architecture, Hermes V1 |
| react-native-reanimated / react-native-worklets | 4.7.1 / 0.13.0 |
| react-native-svg | 15.16.0 |
| expo-image | \~58.0.18 |
| react-native-gesture-handler | \~3.3.0 |
| react-native-web | \~0.21.4 (used by the atelier) |
| React Compiler | on (`experiments.reactCompiler`), every file must compile (`react-compiler-coverage` test) |

### Hard rules

- **F-Droid strict.** Everything builds from source; no prebuilt binaries, no new native module unless it passes `fdroid/` checks. Native code, if ever needed, is Rust with a pinned toolchain and vendored crates. No Skia, no WebView, no WebAssembly (Hermes has none).
- **Licences.** Art is CC BY-SA 4.0, nothing bought or third-party; art moved under `content/village/` stays under it: the task that moves the paintings out of `assets/` extends the CC BY-SA scope of `LICENSE` to the images under `content/village/` (decided); dependencies pass `npm run licenses:check` (no GPL, AGPL, LGPL, SSPL, BUSL).
- **Permissions.** No dependency may add an Android permission without a justification in `__tests__/android-permissions.test.ts`.
- **TypeScript.** `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `erasableSyntaxOnly` (no `enum`, no `namespace`), no `!`.
- **Biome.** `noImportCycles` is an error; colours only in `constants/rawColors.ts` (GritQL plugin); no network call outside `src/updateCheck.ts` and `src/cloudSync.ts`; no `toSorted` or other API Hermes lacks (`noMissingHermesApi`).
- **Worklets.** Every function called from a `useAnimatedStyle` or a reaction carries `"worklet"`, or the release build crashes (`KNOWLEDGE.md`, L5-T05).
- **Copy.** Every player-visible string lives in `locales/*.json` (fr, en, de, es, ru, zh), read through `src/i18n/copy.ts`; no em dash; the app says `tu`.
- **Look.** Dark mode only; Tamagui tokens over raw values; art direction from `docs/designs/village-style-bible.md`, whose §13 holds the rows a capture is measured on, and the village loop rubric (style, magic and life, personal, finish; archived outside the repository, see "Where the cited documents are").
- **Accessibility.** Reduced motion, a screen reader, the `fige` mode and E2E runs stop all village life; the map has a TalkBack-readable list of buildings.
- **Data safety.** The village is derived from the journal; the engine never writes game state. Claimed stages and bases go through `db/village.ts` `claimStage` and `claimBases` (max only), called once by the screen at the end of the growth the player's Evolve tap started, never by the engine. Nothing ever goes backwards.
- **Measuring.** Performance is measured on a ladder (Performance, The ladder): counters and relative times without a device, regressions on one emulator, and the verdict on a real phone (Fairphone 6 is the reference), always from the `.perf` release build, never from dev or web. Each rung says only what it can: an emulator figure is never quoted as a phone figure. Maestro always runs with `--device`. Never uninstall an installed Bati.
- **Branch and gates.** All engine work is on branch `feat/village-engine`, created from `feat/village-iso` at `47c137a`: the legacy code it ports exists only there, and `scripts/iso/team/commit.sh` and `push.sh` refuse other branches for iso work. The agent never checks out, merges into or pushes to `main`; merging is Guillaume's call after G9. Main is brought into the branch between two waves (Running it, Supervising a run), so the final merge is small; CI on main also runs `npx expo-doctor`, `npm run licenses:check`, the production audit, zizmor and gitleaks, which the branch must pass before that merge (G9). In a harness run, sessions commit only in their own worktree; the harness alone merges into the branch. The pre-commit hook runs Biome and `tsc`; the pre-push hook runs `npm test` and `npm run deadcode`; CI runs only on pull requests and pushes to main (`.github/workflows/ci.yml:3-6`), so the agent runs CI's commands locally: `npx biome ci --error-on-warnings .`, `npx tsc --noEmit --project tsconfig.json`, `npm test -- --coverage`, `npm run deadcode`. Coverage has a global threshold of 100 % of lines (`package.json` `coverageThreshold`). Never `--no-verify`. Agent commits are signed off (`git commit -s`, DCO). For engine work this overrides the "Commit to main" of `AGENTS.md`: the agent commits with `git commit -s`, never through `scripts/iso/team/commit.sh`, and runs `npm run licenses:check` whenever `package-lock.json` changes.
- **Jest.** One config, the `jest-expo` preset; no `projects` (`test/node/jest.config.js` spreads the root config). Pure tests are `__tests__/engine-*.test.ts` and `__tests__/village-engine-*.test.ts` with the `@jest-environment node` docblock, as `__tests__/react-compiler-coverage.test.ts` does; fixtures in `__tests__/fixtures/engine/`. jest runs on Node 24 or later; the agent pastes `node -v` with each full run.
- **Dev dependencies.** Biome rejects a dev dependency in app code (`noUndeclaredDependencies`); zod and tsx are allowed under `tools/` only.
- **Coverage.** New folders get their own `coverageThreshold` keys (`./src/engine/`, `./src/village/`, `./tools/engine/`) at measured values rounded down, never lowered afterwards; `content/village/generated/**` is excluded from `collectCoverageFrom`, guarded by its freshness test.
- **Where the cited documents are.** `DECISIONS.md`, `KNOWLEDGE.md`, `PLAN-PERF.md`, `TODO.md`, `CRITERES-V1.md`, `integrate.py` and the other art-loop history (`docs/designs/village*`, `loop/`, `scripts/bld`, `scripts/growth`, the engine `notes/`, `questions/` and `g8-look/rounds`) were removed from the tree on 2026-12-04 and live in `bati-engine-archive-2026-12-04-docs.tar` beside the repository, and in git history before that date (only `docs/designs/village-iso-v1/VALIDATIONS.md` stays: `scripts/iso/openai_loop.py` reads its budget line); `perf.sh` is `scripts/iso/perf.sh`: on the phone it is run by Guillaume, or by Claude with Guillaume's phone plugged in and his say; on the emulator it is run by the harness's device gate, never by a task's session.
- **Village state on restore.** `villageScenesPlayed` and `villageUpgradeBases` are in neither `MERGED_PREFERENCES` nor `DEVICE_LOCAL_PREFERENCES` today, so a restore overwrites this phone's claims. The engine work adds a max-merge per code of this phone's claims and the backup's in `keepDeviceSettings`, with a data rule beside R34 and a test in `__tests__/db-keep-device-settings.test.ts`. Sync still never carries them: a second device replays the growth, on purpose (`PLAN-SPEC-VI.md`).
- **Derived fields.** Every field `src/village/state.ts` adds (vocation, seed, season, earned objects) is journal-derived and joins `__tests__/golden-hero*.test.ts`. No new stored key without its own line here.
- **Dev tools out of F-Droid's install.** F-Droid runs `npm ci`, which installs dev dependencies: zod and tsx stay root dev dependencies, Playwright lives in `tools/atelier/package.json` and the PNG renderer's libraries in `tools/render/package.json`, each with its own lockfile (`npm run atelier:setup`, `npm run render:setup`). Generated files have sorted keys, LF endings, no timestamp and no absolute path; Gradle never runs `npm run content`.

## Architecture

Five stages in a chain and services beside them. Data flows one way: content and Bati's rules feed a pure scene, a pure wave planner adds motion, a pure growth reducer turns events into effects, and the render layer only draws. The pure part imports nothing from Expo or React Native, so it runs in jest under the `@jest-environment node` docblock and in the CLI.

```text
Content is data, rules make state, the scene describes, render draws

+----------------------------------------------+
| content/village: JSON + art                  |
| buildings, actors, behaviours, effects,      |
| map, roads, decor; validated by schema,      |
| compiled into a typed generated index        |
+----------------------------------------------+
                       |
                       v
+----------------------------------------------+
| src/village: Bati rules                      |      Engine services
| journal to VillageState; events to effects   |      +------------------------------+
| (growth reducer); pure, tested in jest       |      | projection, depth, picking   |
+----------------------------------------------+      | roads (built-in), navigation |
                       |                              | clock and waves              |
                       v                              | effects and sheets           |
+==============================================+      | lighting and ambiance        |
| src/engine/scene: composeScene()             |      | camera and gestures          |
| state + content + village level + seed to a  | <--- | events, one typed union      |
| JSON Scene: entities per layer, objects      |      | quality levels and budgets   |
| sorted once, budgets applied                 |      |                              |
+==============================================+      |                              |
                       |                              |                              |
                       v                              |                              |
+----------------------------------------------+      |                              |
| src/engine/behaviour: planWave()             |      |                              |
| actors' segments for one wave, from          | <--- |                              |
| behaviour configs; pure, seeded by the day   |      |                              |
+----------------------------------------------+      |                              |
                       |                              |                              |
                       v                              |                              |
+----------------------------------------------+      |                              |
| components/village/engine: render            |      |                              |
| one component per layer and entity kind,     | <--- |                              |
| stable tree; reads phase from the clock on   |      |                              |
| the UI thread, computes nothing              |      |                              |
+----------------------------------------------+      +------------------------------+
```

### Module tree

```text
content/village/                    data only, no code
  buildings/<id>/building.json      one folder per building, its art beside it
  actors/<id>.json  actors/styles.json
  behaviours/trade.json             trade state machine parameters
  placements/inhabitants.json       inhabitants' daily placement rules
  life/<animal>.json                animals' pose tables
  effects/*.json  effects/families.json
  map/layout.json (with every building's placement)  places.json  decor.json  dressing.json  art.json  square.json
                 ambiances.json  water.json  roads.json  quality.json
  generated/index.app.ts  index.dev.ts  index.node.ts     GENERATED, committed, checked

src/engine/                         pure TS: no React, no Expo, no content id (it knows Bati's concepts: stage, rank, crest, vocation; never "forge")
  core/      grid.ts  projection.ts  footprint.ts  depth.ts  rng.ts  time.ts
  scene/     types.ts  kinds.ts (registry)  compose.ts  merge.ts  diff.ts  budget.ts
  roads/     network.ts  costs.ts
  nav/       astar.ts  occupancy.ts
  behaviour/ trade.ts  placements.ts  life.ts  gestures.ts  plan.ts
  effects/   registry.ts  resolve.ts  seats.ts
  lighting/  ambiance.ts  lights.ts
  pick/      pick.ts
  quality/   levels.ts

src/village/                        Bati rules (pure): journal to VillageState, events to effects
  state.ts  drawn.ts  growth.ts  events.ts  light.ts
                                    (the VillageState type itself is declared in src/engine/scene/types.ts,
                                     since the engine may not import src/village; state.ts builds the value)

components/village/engine/          React Native only
  VillageMap.tsx                    the layers in order, inside the camera transform
  layers/   World.tsx  Ground.tsx  PaintedForest.tsx  Ambiance.tsx  Objects.tsx  Air.tsx  CloudShadows.tsx  Overlay.tsx
  kinds/    index.ts (kind → component)  Building.tsx  Decor.tsx  Actor.tsx  Statue.tsx  Water.tsx  Prop.tsx
  effects/  index.ts (kind → component)  Sheet.tsx  Glow.tsx  Particles.tsx  Rotate.tsx  Shimmer.tsx  Magic.tsx
  runtime/  villageRuntime.ts  useClock.ts  useCamera.ts  useWave.ts  useGrowth.ts  usePick.ts  useQuality.ts
  dev/      bridge.ts (window.__BATI__)  overlays.tsx

tools/engine/                       the CLI (Node, run with tsx) and the schemas
  cli.ts  schema/*.ts (zod)  convert.ts (one-shot, deleted with the old constants)
```

### Import rules

| From | May import | Must not import |
| --- | --- | --- |
| `src/engine/**` | itself, types of `content/village/generated/index.node.ts` | React, React Native, Reanimated, `expo-*`, anything that imports them (for example `constants/isoPoc.ts`, which imports `expo-file-system`), `db/`, `src/village`, content ids as literals |
| `src/village/**` | `src/engine`, `db/` types | React, components, `expo-*` |
| `components/village/engine/**` | `src/engine`, `src/village`, `index.app.ts` or `index.dev.ts` | `db/` directly, raw content JSON, content ids as literals |
| `tools/engine/**` | `src/engine`, `src/village`, raw content JSON, zod | components |
| `content/village/**` | nothing | n/a |

- Flags that live today in `constants/isoPoc.ts` reach `src/**` as parameters (`SceneInput.layers`, `quality`), never as imports.
- `.biome/plugins/engineImports.grit` rejects direct imports against the table (GritQL works file by file). The transitive rule is `__tests__/engine-imports.test.ts`: it walks the import graph of `src/engine/**` and `src/village/**` with `@babel/parser` and fails on value imports (an `import type` from `@/db` is allowed in `src/village/**`) of `react`, `react-native`, `expo-*`, `@/db`, `@/constants/isoPoc` or `@/components`.
- A Biome override allows dev dependencies (zod, tsx) under `tools/` only.
- No `.tsx` under `src/engine/` or `src/village/`. React files live under `components/`, where `react-compiler-coverage` already looks.
- One registry per extensible axis, each a single file: entity kinds (`src/engine/scene/kinds.ts` and `components/village/engine/kinds/index.ts`), effect kinds (`src/engine/effects/registry.ts` and `components/village/engine/effects/index.ts`), road looks, gestures.
- There is no engine flag. From the first task of G5 the dev route and the atelier draw with the new engine; `INTEGRATION` stays the player launch flag.

### Events

There is no event bus: one typed union, dispatched into the growth reducer or the runtime store. Every door to an action goes through the same handler (`AGENTS.md`).

| Event | Producer | Handled by |
| --- | --- | --- |
| `claimRequested { ids, via: "map" \| "sheet" \| "list" }` | the map bubble's Evolve, the building sheet, the TalkBack list, claim all | `growth.ts` `step` |
| `tick { now }`, `skip`, `unmounted`, `motionReduced` | runtime, a tap during a growth, unmount, settings | `growth.ts` `step` |
| route param `grown` (no event: a prop, `session`) | the session screen | `useHeldInput`/`useWave`: the next wave is a party; `useSessionPanel`: the panel opens 3 s after the map, the session's scene and the level ritual are done |
| `tap { point }` | gesture | `pick`, then the screen (bubble, sheet, crest) |
| `levelUp`, `lightChanged`, `focus`, `touch`, `screenReaderChanged` | app | `composeScene` input, clock |

### Growth, a reducer

The growth sequence is a pure reducer in `src/village/growth.ts`, interpreted by `components/village/engine/runtime/useGrowth.ts`, the only place that runs its effects; `writeClaims` reaches the screen through an `onClaim(items)` prop, since `components/village/engine/**` never imports `db/`.

```ts
type Growth =
  | { phase: "idle" }
  | { phase: "ready"; ids: BuildingId[] }                         // hammer, glow in waves
  | { phase: "playing"; key: string; items: GrowthItem[]; step: "camera" | "site" | "moment" | "hold" | "pulse"; t0: number }
  | { phase: "done"; key: string };

function step(g: Growth, e: VillageEvent, nowMs: number): { next: Growth; effects: GrowthEffect[] };
// effects: writeClaims{items} | camera{...} | cue{name} | haptic | announce{copyKey}
```

Order, as in the code today: ready signal (by rank when `BATIMENT_MOTEUR` is on, through `MONTEE_PAR_RANG` in `montee.ts:22`; rule B bases through `claimBases`), the player taps Evolve, camera glide, site, moment (a stage moment of 1 000 ms or a rank beat of 450 ms), caption (the `hold` step), pulse, then one write of the claim at the end through `db/village.ts` `claimStage` and `claimBases`. At most 2 growths play; the rest swap at once.

- **Caption** key `village.iso.legende.<id>.<visualStage>`; a rise to legendary or mythic shows no caption until its lines exist, never the grand line again.
- **Announcement.** `announce` (`village.evolve_done` or `village.evolve_done_all`) is emitted whenever a claim ends without its moment on screen: reduced motion, a screen reader, `fige` or E2E, the moment flag off, or a building beyond the 2 played. A screen reader counts as reduced motion for the growth. Test: TalkBack on, reduced motion off, the list action gives exactly one announcement.
- **Haptics and cues** obey `hapticsEnabled`, `soundEnabled` and `fige`, as today.
- **Priming.** The first-run rule (`amorce`, `montee.ts:59`, `VillageScene.tsx:530-563`) is written into the reducer with its test.
- **Claim keys.** The engine keeps the two keys and the API it has today: `villageScenesPlayed` and `villageUpgradeBases`, written through `db/village.ts` `claimStage` and `claimBases`. No player has iso claims yet, so the stored shape may change if the growth design needs it, in the same task as Village state on restore and its test. Whatever is stored derives from the journal and only grows. "As today" anywhere in this spec means the default to start from, never an equivalence to test.

## Core data model

One record goes in, one plain-data scene comes out. Every input the village depends on is named in `SceneInput` or `WaveInput`; nothing in `src/engine` reads React, the clock, the database or a flag on its own. Static things are sorted once; actors are merged into that order at their segment changes.

### Coordinate spaces and units

| Space | Unit | Used by |
| --- | --- | --- |
| Grid | cell `(gx, gy)`, origin at −9 today (29 × 29), integers for static things, fractions for walkers; the front of the scene is large `gx + gy` | layout, footprints, roads, navigation |
| Map | dp at zoom 1, `CELL_DP = 48` per cell width, diamond 2:1 | poses, shadows, tiles, picking, camera zoom |
| Art | px of the painted canvas, `S = 384` px per cell, Blender camera X 60° Z 45° orthographic | anchors, masks, effect points in config |
| Screen | dp after the camera transform | gestures, bubbles |

- `project([gx, gy]) → [x, y]`, `unproject([x, y]) → [gx, gy]` and `artToMap(px, sprite)` are the only conversions.
- Zoom has one unit, map dp. Today's second unit (`isoSpec.cellDp = 128` against `COTE = 48`, `carteDemo.ts:82-90`) is converted once in the G3 converter.
- Grids are stored in `src/engine/core/grid.ts` as a dense typed array with an explicit origin. Never `array[gy][gx]` with negative indices: today the new land at negative coordinates is held in array properties that `.map` and `.forEach` skip (`isoLayout.ts:57-61`).
- Serialised floats are rounded to 1e-3. Depth uses integer comparisons only. `Math.sin` and `Math.hypot` are not bit-equal between V8 and Hermes, so no ordering decision depends on them.

### Inputs

```ts
export type VillageState = {
  schemaVersion: number;                        // portable: no device field, so a visit or a share card is composeScene(otherState)
  villageLevel: number;                         // 1-12, journal-derived
  buildings: Readonly<Record<BuildingId, number>>; // levels, journal-derived
  crest: Crest | null;
  vocation: VocationId | null;                  // derived in src/village
  seed: number;                                 // the first session's uuid, hashed (state.ts seedOf), same on every device; it seeds
                                                // the districts only: ground, decor and skirts use the map's own seeds, so a deleted,
                                                // back-dated or synced first session never redraws a player's land
  earned: readonly { kind: EarnedKind; id: string; count: number; since: string }[]; // reserved: trophies, boss statues, stones, banners, Ages
  residents: readonly ResidentId[];             // reserved: journal-derived inhabitants; today a count by level
};

export type SceneInput = {
  village: VillageState;
  drawn: Readonly<Record<BuildingId, number>>;  // per building: min(level, claimed); the old rank during a growth
  growth: GrowthView | null;                    // which buildings are masked, which have a site, the phase
  light: AmbianceId;                            // "day" | "night" today, open for dusk or a winter night
  band: DayBand;                                // "dawn" | "day" | "dusk" | "night", derived in src/village/light.ts beside the light;
                                                // behaviours weight their choices by it (Actors), equal weights until a config says otherwise; added in G7
  season: SeasonId | null;                      // reserved, derived in src/village from the date and the hemisphere
  event: EventId | null;                        // reserved
  biome: BiomeId;
  layers: { paintedGround: boolean; paintedForest: boolean; paintedDecor: boolean };
  mode: "map" | "still" | { single: BuildingId }; // "still": rest pose, no life (share card, widget)
  quality: QualityLevel;
  flame?: number;                               // the hero's flame tier, 0-5 (db/streaks.ts getFlameLevel); only a light with `flame` reads it
                                                // (the campfire's), absent: lights as authored (LM)
  day: number;                                  // the day seed
  partyGathering: boolean;                      // reduced-motion party: everyone placed on the square
};
export function composeScene(input: SceneInput, content: Content): Scene;

export type WaveInput = {
  scene: Scene;
  content: Content;
  day: number;
  band: DayBand;                                // the same band as the scene's; added in G7
  waveNumber: number;                           // from the clock, passed in
  waveSinceMount: number;                       // for rare acts
  start: Readonly<Record<ActorId, Cell>>;       // the previous wave's `ends`: no teleport at a boundary
  party: boolean;                               // first wave after a new session key
  favoured: ActorId | null;                     // trade of the crest animal's practice
  startMs: number;
};
export function planWave(input: WaveInput): WavePlan;  // carries `ends` and the effect seats

export function budget(scene: Scene, plan: WavePlan | null, quality: QualityLevel, env: RenderEnv, content: Content): BudgetReport;
export function diffScenes(a: Scene, b: Scene): { added: EntityId[]; removed: EntityId[]; restaged: EntityId[] };
```

| Concept | Engine name | Legacy name (legal only in legacy files and atelier flags) |
| --- | --- | --- |
| Village level 1 to 12 | `villageLevel` | `VillageTier`, `palier`, `--tier` |
| Building category 1 to 4 | `category` | `tier`, `BuildingTier` |
| Quality level | `QualityLevel = "rich" \| "standard" \| "lite"` | none |
| Light | `"day" \| "night"` | `jour`, `nuit`, `--light jour` |
| Stage | `VisualStage` (rough, solid, grand, legendary, mythic) | `Stade`, `stade` |

The word "tier" alone is not used in new code. The CLI maps its own flags to the atelier's: `--level 6 --light night` becomes `--tier 6 --light nuit`.

State carried between waves (`ends`, `waveSinceMount`, the last session key celebrated, facing overrides) lives in one runtime store, `components/village/engine/runtime/villageRuntime.ts`, and is passed in. Today's module-level `derniereCle` (`habitants.ts:427-436`) becomes a field of that store, with its reason kept: it survives a remount.

### Entity

```ts
export type LayerId =
  | "world"         // the land around the island (Monde.tsx); per biome later
  | "ground"        // terrain, roads (vector), flat fields, stream; the cast shadows are painted in the buildings' skirts
  | "paintedForest" // the painted forest, behind the flag
  | "ambiance"      // veil first, then warm pools: one component, order fixed
  | "objects"       // depth order: buildings with their slot parts, decor, water pieces and their veils,
                    // glints, bridge, hedges, statue, actors and their shadows
  | "air"           // smoke, sparks, birds, fireflies
  | "cloudShadows"  // two by day
  | "overlay";      // hammers, claim glows, bubble anchors

export type SlotPart = {
  part: "behind" | "shadowSocle" | "body" | "seasonDecor" | "underParts" | "parts" | "site" | "effects" | "front" | "ui";
  visual: VisualKey;
  pivot?: readonly [number, number];   // art px, for sails
};

export type Entity = {
  id: EntityId;                        // grammar below; the React key
  kind: EntityKind;                    // from the kind registry
  layer: LayerId;
  owner?: EntityId;                    // a wall stretch belongs to castle_wall: taps go to the owner
  footprint: Footprint;                // corner + size, for depth and occupancy
  onTop?: EntityId;                    // sorts after an overlapping footprint: bridge, roof props, banners
  slot: readonly SlotPart[];           // ordered sub-layers drawn in this one depth rank
  rankRule: "static" | "perSegment" | "fixedSlot";   // building and decor | walker | animal
  blocks: "none" | "stop" | "cross";   // cannot stop on it | cannot cross it
  cyclic?: true;                       // comes from light, season or event: exempt from the monotonic rule
  pose: Rect;                          // map dp
  configId: string;                    // the content file it came from
  traits: {
    shadow?: readonly Polygon[];       // map dp, projected
    lights?: readonly LightRef[];
    effects?: readonly EffectCandidate[]; // every candidate with its family; planWave seats them
    tap?: MaskKey;
    a11yDoor?: "list" | "control" | "decorative"; // every pickable kind declares one
    minHitDp?: number;                 // 48 screen dp by default, or the kind is list-only; the enlarged area only catches
                                       // taps that hit nothing else (Engine services, Picking)
  };
};

export type Scene = {
  layers: Readonly<Record<LayerId, readonly Entity[]>>; // "objects": static entities, sorted
  occupancy: OccupancyGrid;            // per cell: none | stop | cross
  bounds: Rect;                        // the island in map dp
};
```

### Ids

The grammar is `<kind>:<configId>[@gx,gy][/part]`, never an array index: `building:forge`, `building:forge/sails`, `wall:castle_wall@18,10`, `inhabitant:square@12,11`, `decor:oak@3,4`. Today's keys are French and positional (`piece:x,y`, `pan:<index>`, `h<index>`, `carteDemo.ts:596-631`, `habitants.ts:127`); the G3 converter writes an explicit old-to-new id table once, for the port only.

Ties in the depth order never compare free strings: they use `(farCorner, kindOrder, configId, gx, gy)`.

### Invariants

1. `composeScene`, `planWave`, `budget` and `diffScenes` are pure and deterministic: same inputs, byte-identical JSON. They run under the `@jest-environment node` docblock and in the CLI.
2. An entity id never changes for the same thing: a stage change swaps the visual and never remounts. Grid coordinates are absolute and never renumbered, so enlarging the map changes no existing id (test).
3. `objects` holds static entities sorted once (filter the precomputed global order, then first-fit insertions, as today). Actors are merged at segment changes by `mergeRanks(staticOrder, actorFootprints)`: walkers per segment, animals in a fixed slot that their loop must fit, a talking pair as the box of both cells. Inside one rank, actors sort by far corner, then id.
4. No entity holds a function, a React element or a shared value.
5. Progression entities (buildings, stages, decor, earned objects, districts) are monotonic for a rising input: for every village level `l` and standing set, `scene(l + 1)` contains `scene(l)` and every stage is at least as high. Entities marked `cyclic` (light, season, event) may come and go, and only they; a vocation's set is marked `cyclic` too, since a changed vocation swaps a set of the same size. A property test holds both.
6. A lower input (a deleted session, a sync tombstone, an older restore) is a plain swap at the next rest pose: no growth, caption, sound or hammer; removed entities stay mounted and hidden until the next cold open; the claim keys never go down. Test: level 6 to 5 plays no growth effect and unmounts nothing.
7. Time is never read inside the scene. Ambient phase comes from the shared clock at draw time; the growth has its own one-shot timeline in ms from the tap.

## Content and config

Every building, actor, placement, life table, effect, place, road rule and map element is a JSON file under `content/village/`. A zod schema in `tools/engine/schema/` validates it, and `npm run content` compiles it into committed, generated indexes. The app never parses raw JSON at runtime and never builds an asset path.

Today adding one building touches 20 to 25 files. After G9 it touches the building's folder, its position in `map/layout.json`, two entries in `db/schema.ts` (`buildingCodes` and its `buildingDefinitions` row, a `Record` that does not compile without it), its level driver in `db/village.ts` if it is a new kind of driver, and six locale files. Nothing under `src/engine` or `components/village/engine`.

### Seams: what keeps the engine flexible

Guillaume wants to enlarge the map, perhaps open a second one that reuses the buildings, give villagers and animals a natural daily life, and add seasons, without engine work each time; and he does not want all of it built now. So v1 builds none of these features and holds six seams, each a rule with a test. A later feature that needs engine code beyond its seam is a finding against this section. The seams, the smallest valid building and the dev loop are **G7's work**: a G6 task is audited against what the code holds today (a `plot` in `building.json`, no `band`, no skirt) and is never failed for lacking them.

| Seam | Rule | Why | Held by |
| --- | --- | --- | --- |
| **A definition holds no position** | No grid coordinate lives outside `content/village/map/`. A building's `building.json` says what it is (footprint, stages, layers, effects); `map/layout.json` says where each one stands (`placements: [{ "building": "forge", "at": [12, 7] }]`). Cells a definition needs (`passable`) are relative to its footprint corner. Actors name buildings and places, never cells. | The same forge can stand on another map, or move, by editing one line of the map | a content test: no absolute cell under `buildings/`, `actors/`, `behaviours/`, `placements/`, `life/`, `effects/` |
| **A building grounds itself** | Every building gets a **skirt**, generated by `composeScene` from its contact polygon (`measure.contact`, exported with the painting): a patch of trodden earth under it, and tufts, stones and small props from a kit (`map/dressing.json`) along its edge, seeded by the building id and its cell; the ones in front of the base are drawn in front of it. No per-building config: a kit is chosen by ground kind, and later by season. | "Good by default": a new building never sits on a visible base or a clean edge (style bible §4 and §13, rows 7 and 8) | a scene test: every building entity has its skirt; a render test: front pieces sort after the body |
| **Axes compose, they never multiply paintings** | Light, season, event and biome change a picture through layers: the ambiance palette, a mask (`roofMask`), a kit (the skirt's, the decor's), a ground set. None may ask for one more full painting per building and stage. A stage with no night painting gets one derived at content build time from its day painting, the night palette and its `lights` points; a painted night, when it exists, wins. | 5 stages × 2 lights is 10 paintings a building today; 4 seasons would make 40. And a new building is right at night with no extra art | `validate`: a building with day paintings only is valid; the generator writes its night set; a test fails on a content key that multiplies stages by an axis |
| **Life follows the day** | `band` (dawn, day, dusk, night) is an input of the scene and the wave. Behaviour configs may weight places, poses and the number of movers by band (`byBand`); without weights every band behaves as today. | A smith at the forge in the morning, on the square at dusk, home at night; animals that sleep: all of it config | planner tests: equal weights reproduce today's plans; a weighted fixture changes them |
| **The engine proposes a place** | `engine place <building>` lists the cells where the building fits: on the island, overlapping nothing, its largest shadow touching no other, a door that reaches a road. `validate` checks the same rules on every placement. | Guillaume says where things go; the engine says where they can | the command's tests; `validate` on the shipped layout |
| **The ceiling is written** | v1 mounts the whole map (Mounting): right for 29 × 29 cells and about 283 MB of PSS on the reference phone. A larger map is the trigger for mounting by zones around the camera; nothing is built for it before. | Honest about what does not scale, so nobody finds it by surprise | a `ponytail:` comment at the mount, naming this ceiling and its trigger |

The folder stays `content/village/map/` while there is one map. The day a second one exists it becomes `maps/<id>/`, and the first seam is what makes that a move of files.

### Generated indexes

| File | Holds | Used by |
| --- | --- | --- |
| `content/village/generated/index.app.ts` | typed content, every `require()` of painted art, each image with its `{ w, h, anchor }` as literals | the production bundle |
| `content/village/generated/index.dev.ts` | the same plus the blockout mock-ups for stages without art | dev, `.perf` and atelier builds, chosen at build time |
| `content/village/generated/index.node.ts` | the same data with no `require()`: image keys and sizes only | jest tests under the node docblock, and the CLI |

`__tests__/engine-content-fresh.test.ts` imports the generator and compares its output with the committed indexes in memory, so a stale index fails. A test fails if `index.app.ts` reaches a mock-up path: today 2 MB of mock-ups ride in every APK (`carteDemo.ts:419-424`).

### Building: `content/village/buildings/<id>/building.json`

```json
{
  "$schema": "../../schemas/building.json",
  "id": "forge",
  "footprint": [2, 2],
  "passable": [],
  "district": "crafts",
  "scale": 1.25,
  "stages": {
    "rough":     { "visual": "rough",     "anchor": [448, 1079], "status": "judged", "production": true },
    "solid":     { "visual": "solid",     "anchor": [448, 1079], "status": "judged", "production": true },
    "grand":     { "visual": "grand",     "anchor": [448, 1078], "status": "judged", "production": true },
    "legendary": { "visual": "legendary", "anchor": [448, 1078], "status": "judged", "production": true },
    "mythic":    { "visual": "mythic",    "anchor": [448, 1078], "status": "draft",  "production": true }
  },
  "lights":  [{ "kind": "fire", "at": "hand:hearth", "from": { "rank": 5 } }],
  "effects": [{ "use": "smoke.chimney", "at": "hand:chimney", "from": { "rank": 10, "base": 2 }, "count": 2 }],
  "addOns":  [{ "visual": "anvil", "layer": "front", "from": { "rank": 3 }, "until": { "rank": 6 } }],
  "gag":     { "beats": [{ "visual": "gag_r4", "from": { "rank": 4 } }] },
  "teasers": [],
  "nightSprites": [],
  "guardian": null,
  "clanMark": { "at": "hand:clanMark", "forms": { "pennant": "clan_pennant", "glowingCrest": "clan_glow" } },
  "site":    { "solid": { "scaffold": "site_solid" } },
  "sails":   [],
  "magic":   null,
  "anchors": [{ "kind": "smoke", "at": "hand:chimney" }],
  "seasonDecor": { "roofMask": "roof" },
  "sounds":  [{ "loop": "anvil", "maxVolume": 0.7, "byZoom": true }],
  "perch": false,
  "banner": true
}
```

`hand.json` beside it holds the positions Guillaume picks on a painting (`hearth`, `chimney`, `clanMark`, …), referenced as `hand:<name>`; `integrate.py` never rewrites it, as today's `hand:begin` block. The forge's values above are illustrations; the converter writes the real ones.

- **The smallest valid building** is `id`, `footprint` and `stages` (with their paintings beside the file). Every other field has a default in the schema (no add-on, no gag, `banner: true`, `perch: false`, `scale: 1`, no sound), and a file states only what differs from it: no `"guardian": null` to write. What makes it good by default comes from the engine and the blockout export, not from the file: its skirt (Seams), its contact shadow, its footpath from the door, a generic scaffold sized from its footprint, smoke on a `chimney` point, warm windows at night on its `window` points, its derived night painting.
- **Points come from the blockout.** The Blender export writes the named points it knows (`door`, `chimney`, `hearth`, `window*`, `clanMark`) into `masks.json` with the masks and the contact polygon; `hand.json` only overrides or adds. A building with no `hand.json` is valid.
- **No untyped field.** `guardian`, `magic`, `site`, `sails` and `nightSprites` each get a schema with named keys (they are free JSON in the converted files): an agent reads `schema building` and never guesses. Field values are English (`sousAiles`, `fenetre`, `drapeau`, `aile`, `eau`, `parJour` are renamed when their schema is typed); the day and night file suffixes become `.day` and `.night`.
- **No position.** `plot` is not a field: the building's cell is its line in `map/layout.json` (Seams).
- No `tier` field: the building's category lives in `db/schema.ts`, the village level of its plot in `layout.json` (one source per value). No name field: the name is `village.buildings.<id>`.
- Five visual stages, each with its painting, a `status` (`draft` or `judged`) and a `production` flag. `index.app.ts` keeps judged, production stages only; this replaces the `BLD_PEINTS` and `ALENTOURS` flags with data next to the art.
- `from` and `until` gate an entry by `stage`, by `rank`, or by `base` (rule B, the upgrade's base rank).
- **A light follows the hero's flame** with `flame: { low, high? }` (the campfire's fire lights, LM), fed by `SceneInput.flame` (tier 0-5). At tier 0 the light draws `low` instead of its `kind` (the campfire: `window`, a still warm glow, firelight so it lies under the painted flames), at tiers 1-2 its own `kind`, from `HIGH_FLAME` (3) its own `kind` plus `high` over the same point when given (the campfire: `hearth`, on one light per stage so it never stacks on the stage's authored `light.hearth` effect). An effect shows from a flame tier with `fromFlame` (the campfire's `light.hearth` effects: from tier 1, so a tier-0 fire has no wide light on the paving). With no `SceneInput.flame` both stand as authored. The baked consumers (night bake, the legacy painted map) read `kind` and never the flame. `baked` kinds (`pool`, `blaze`) cannot follow it, they are painted into the night ground.
- The file absorbs `BuildingData` (`constants/buildingData.ts:169-200`) field for field: `addOns`, `gag`, `teasers`, `nightSprites`, `guardian`, `clanMark`, the per-stage `site`, `sails` per rank, `magic`, `anchors`. Each layer is a slot-part kind with a render-cost row; a new layer kind is one registry row.
- `passable` lists footprint cells walkers may cross, relative to the footprint's corner; empty by default. The castle\_wall gate cell (`[17, 10]` on today's map) stays closed (`marcheurs.ts:159-171`).
- `seasonDecor.roofMask` names the roof mask of each stage, where snow will land; `sounds` replaces the forge and mill hard-coded in `sonVillage.ts:8-9`.
- Next to the file: images per stage and light, masks and shadows exported from Blender, `hand.json`, `provenance.json`.
- Today's scattered per-code tables become fields: `ECHELLE_BATIMENT` → `scale`, `CODES_A_PERCHOIR` → `perch`, `SANS_BANNIERE` → `banner`, `EFFETS` (`effets.ts:40`) → `effects`.

| Validation rule | Why |
| --- | --- |
| `id` is in `buildingCodes` | the journal and migrations own the list |
| every `VisualStage` the building's ladder can reach (`constants/buildingStages.ts`) has an entry | a missing stage would draw an earlier one |
| a stage without judged art is reported by `assets --production` and falls back in the dev index only | production shows judged painted art |
| anchors, `hand:` points, light and effect points lie inside the canvas and the silhouette mask | effects sit on the building |
| every building of `buildingCodes` has exactly one placement in `map/layout.json`; its footprint there lies on the island and overlaps nothing | the fixed grid, held by the map |
| at its placement, the largest shadow of every stage touches no other building or decor, sails' sweep counted | the shadow spacing rule; `engine place` proposes cells that pass it |
| the name and the caption of every stage exist in all six locales | copy lives in `locales/*.json` |
| every shipped image has a provenance entry whose provider is in `content/village/licences.json`, itself kept in step with `LICENSE` by a test | the art licence trail |

### Places: `content/village/map/places.json`

Every named spot the engine used to hard-code is data: the square, the fire, the gate cells `[18, 10]` and `[19, 10]`, the forest edge, the south road points, the road-rank anchor, the frame anchor, the statue cell `[13, 12]`. The G3 converter writes it from today's rules (`marcheurs.ts:251-280`, `rues.ts:26`, `rues.ts:260-303`, `carteDemo.ts:207-213`); `validate` checks each cell is on the island at its village level and, for walk targets, reachable. A jest test fails if a content id (building, actor, place) appears as a string literal under `src/engine/**` or `components/village/engine/**`.

### Effects: `content/village/effects/*.json`

One format replaces `motion/*.json`, the `Magie` data in `constants/buildings/*.ts`, the `lights` duplicates and the sheets (`planche.ts`). A building refers to a preset by `use` and overrides only `at`, `from`, `count` and a torch's `post`.

```json
{
  "flame.hearth": { "kind": "sheet", "sheet": "flame_hearth", "fps": 8, "frames": 6, "glow": "fire", "family": "fire" },
  "smoke.chimney": { "kind": "particles", "particle": "smoke", "count": 2, "size": 18, "family": "smoke" },
  "wind.sails": { "kind": "rotate", "turnsPerCycle": 0.5, "restShare": 0.15, "family": "wind" },
  "shimmer.water": { "kind": "shimmer", "zone": "mask:water", "family": "water" },
  "magic.observatory": { "kind": "magic", "params": "observatory", "family": "magic" }
}
```

- The kinds live in one registry, `src/engine/effects/registry.ts`: `sheet`, `particles`, `glow`, `rotate`, `sway`, `shimmer`, `magic`, `rig`. What each mounts is `src/engine/scene/costs.ts`'s (`EFFECT_RENDER_COSTS`, `effectCost`), which `budget` sums and the render audit checks against the tree; a preset carries no cost of its own (G8L-28: the per-kind copy it had was read by nothing).
- A standing torch (`torch.post`) is a flame over a painted post: `pole` is the flame's height over the ground, `post` the effect sheet painted under it (one 100 x 200 canvas for all, `motion.ts` `postBox`). A building's entry may name its own `post` (rag, basket, tripod); its `use` stays `torch.post`, since the id made from it seeds the baked night light.
- `magic` ports `MagieBld.tsx` as it is, behind one kind, until a second building needs a new shape.
- `content/village/effects/families.json` lists the families, their seats and their rotation order (today 12 families, 9 seats, `familles.ts:10-60`). Nothing is cut for good: `planWave` seats families per wave under the quality budget, keeping today's rotation, and `WavePlan.effectsOn` lists what plays.

### Actors: three systems, three formats

The village has three kinds of life. Each starts from the algorithm it has today, written anew in the engine with its parameters as data; a better behaviour may replace it when the spec or a recorded decision says so.

| System | Today | Format | Algorithm |
| --- | --- | --- | --- |
| Trades (7 walkers) | `planifierVague`, `planDe`, `planFete` in `marcheurs.ts` | `actors/<id>.json` + `behaviours/trade.json` | a state machine wait, choose, walk, act; `choose` scores destinations as route cost plus a seeded nudge, own places first, legs chained while one fits the 14 s horizon |
| Inhabitants (3 to 12, still) | `placerHabitants`, `donnerPoses`, `rassembler` in `habitants.ts` | `placements/inhabitants.json` | a daily placement in `composeScene`: count by village level, groups, pose needs (a wall, a neighbour), talking pairs, stories (seated gags such as the fire juggler or the stubborn donkey; `storyShare` caps them at half the day's count, so the day's shuffle changes which play; `oneDayIn` makes a story an easter egg, one drawn day of every that many, at its next seat each time), the 30 % occlusion check on the building masks of the stage drawn (`ComposeOptions.masks`) |
| Animals | `vieAnimaux.ts`, `planifierAnimaux` | `life/<animal>.json` | a table of poses with weight, duration, next poses and a rare act, plus one short walk loop |

```json
{
  "id": "smith",
  "system": "trade",
  "home": "building:forge",
  "places": ["building:forge", "building:armory"],
  "styles": ["brisk", "stroller"],
  "sheets": { "walk": "marche/smith", "walkBack": "marche/smith", "idle": "villageois_smith_face" },
  "gesture": "hammer",
  "practice": "strength",
  "lines": "villagers.smith"
}
```

- **One door for the author.** The three systems stay three planners, because they are three behaviours; the person or agent adding someone uses one command, `new villager <id> --as trade|inhabitant|animal`, which writes the right file from the right template, and `check actor <id>` afterwards. Nobody needs to know which planner runs.
- **Good by default.** A new villager with a home building and one sheet walks, rests and talks: styles, gesture, places (its home and the square) and its lines' keys have defaults; a missing back view or night sheet falls back to the front or day one, reported by `assets --production`, never a blank.
- **A drawn walk** (`gait.ts` `WALK`): one strip per painting, 17 cells side by side at 8 px per dp (sheet `scale` 1.5): the figure at rest, 8 poses of a stride from the front, 8 from behind (contact, flat, passing, swing, then the other foot). `walk` and `walkBack` name the same file, the roles in one painting share it (16 roles, 7 strips), and the host clips to a cell while the image slides under it, so a pose, a stop or a turn loads nothing and renders nothing. The cell leaves room for the contact shadow (8 dp left, 13.5 right, 3.75 under the feet). `idle` keeps the single painting the residents and the placements read. A role whose `walk` has one frame still moves by the bob and lean of `gestures.ts`.
- **By band.** Each of the three formats takes an optional `byBand` block (weights of places and poses, movers per wave) read with the `band` input (Seams). None is written in v1 beyond what today's rules already do by light (birds by day, fireflies by night).
- Shared data: walk styles (`actors/styles.json`: brisk 0.92 cells/s, quick 1.05, stroller 0.68, chatty 0.8 with a 2.5 s stop: 0.9 to 1.5 body heights a second, a step of a third to half a body per `STEP_MS`; until 2026-12-27 they were twice that and read as running) and the trade parameters (`behaviours/trade.json`: 4 movers a wave at most, 14 s horizon, favour scale 0.35).
- `practice` links a trade to the crest animal's practice (today `METIER_DE_PRATIQUE`, `habitants.ts:329-335`). A trade appears when its home building stands; that relation is written once, on the actor.
- Gestures stay procedural code in `src/engine/behaviour/gestures.ts`, named in config.
- Reactions apply at wave boundaries only. The party is the first wave after a new session key, once per key. `face` on tap is a view override held until the actor's next walking segment, never a plan change. The reduced-motion party is a placement in `composeScene` (`partyGathering`).
- Reservations, as today: no two actors at rest on one cell; animals' cells are exclusive for the whole wave; nobody stops on an inhabitant's cell. Nobody walks through anybody (2026-12-27): a standing trader's cell is shut to the others' routes, and a mover takes another trip rather than come within 8 dp of one planned before it. The party alone still lets them cross.
- Trips are chosen to be seen (`trade.ts` tiers): of `TRIP_CELLS` (2) cells or more that no painting covers, ending on a clear cell, the role's own places first. A place too far for the horizon, full, or all behind a roof is walked towards and the mover stops on the last clear cell of the road (`wayTo`); it goes on the next wave, planned before the others. Only the favoured trade goes behind a roof, to its own place, when it has a clear one that is taken.
- On a depth conflict, a leg is cut at its middle until a rank fits, as today (`marcheurs.ts:391-404`).
- Line copy keys stay `villagers.<role>.<moment>` (`habitants.ts:371-380`).

### Roads: `content/village/map/roads.json` (built-in system)

Roads are an engine system: the engine derives the network from the layout's road cells, the island and the doors, draws it in vector, and gives navigation its cells.

```json
{
  "kinds": {
    "earth":    { "width": 0.5,  "look": "road_earth" },
    "stones":   { "width": 0.72, "look": "road_stones" },
    "paving":   { "width": 0.94, "look": "road_paving" },
    "footpath": { "width": 0.34, "look": "road_earth" }
  },
  "rank": { "anchor": "place:roadRank", "metric": "chebyshev", "steps": [[3, "paving"], [7, "stones"]], "else": "earth", "edge": "max" },
  "camp": { "belowCells": 100, "kind": "earth", "squareKind": "earth" },
  "footpaths": { "from": "door", "to": "nearestRoad" },
  "wander": { "nodeJitter": 0.12, "sway": 0.2, "period": 7, "seed": 11 },
  "costs": { "road": 1, "grass": 3 }
}
```

- An edge shows when both its cells are on the island; its rank is the higher of its two ends (`rues.ts:102`).
- On an island of 100 cells or fewer, every street is narrow earth and the square is earth (`RuesDessinees.tsx:40`); it widens later and nothing goes back.
- The grand-route on row gy = 10 is a named road in `layout.json`. `high_road` is a building (a 1 × 2 signpost at `[19, 11]`), not a road kind.
- Bridges and the waterfall are water pieces in `objects`; walkers on a bridge sort `onTop` of it.
- The road texture patterns (`MotifsSol`) are named by `look` in a registry in code.
- Baking is decided by a measure, and the measure is read (`perf/M5-20261111/traces.md`): the map's first frame lasts 518 ms on the UI thread, of which 298 ms is react-native-svg rasterising the ground's `Svg`s and about 55 ms creating their path and group views, while 110 image decodes take 163 ms in all on another thread. So in G7 the ground and the roads become raster tiles written at content build time by the PNG renderer, which is also the painted ground the style bible asks for. The road network, its ranks and its geometry stay the engine's. Baking is for the open only: a pan frame already draws in 5.7 ms.

### Map: `content/village/map/*.json`

| File | Holds |
| --- | --- |
| `layout.json` | grid origin and size, ground kind per cell, the village level at which each cell joins the island, the placement of every building (`{ building, at }`, the only place a building's cell is written), rampart sections, fields, districts, the grand-route, roof points |
| `dressing.json` | the skirt kits: per ground kind (and later per season), the small painted pieces (tufts, stones, trodden earth) and how densely they line a building's contact polygon |
| `places.json` | named spots (above) |
| `decor.json` | trees, rocks, props, forest masses: footprint, shadow, village level, `onTop` for roof props |
| `art.json` | the ground art groups (`camp`, `decor`, `fields`, `forest`, `world`): day and night painting per name, `production`; every name `decor.json` draws has an entry |
| `square.json` | the square-side visuals: `rampart` (pieces per stage, `owner` a building), `statue` (animals, materials, plinth), `vocation` (objects and their cells); every image entry carries an `anchor` inside its canvas |
| `ambiances.json` | night, day, biomes: ground palettes, veil tint, which lights burn; no sky (Guillaume, 30/10) |
| `water.json` | the stream ribbon, reflections, and the pieces (bridge, waterfall), each image piece with an `anchor` inside its canvas |
| `quality.json` | the budgets per quality level |

The island's lobes are generated today by `scripts/layout/paliers.py` (see the `_doc` of `isoLayout.json`); it keeps that job and writes `layout.json`.

Migration is one step per content kind, with no adapter: `convert.ts` writes `content/village/**` from today's constants, and in the same task every reader and writer of the old file (app code and the 28 Python scripts, about 80 files in all) moves to the new content, then the old file is deleted (`rg` finds no reader).

### Reserved now for later features

Guillaume's plan keeps day and night, seasons and events, a change of environment and enlargement in the data (`DECISIONS.md`, 28/10), and the roadmap adds collections, share cards and visits. The formats reserve them now so none needs an engine change later:

| Reserved | Where |
| --- | --- |
| Five visual stages, each with painting, caption, `status`, `production` | `building.json` `stages` |
| Every per-building layer, gated by rank, stage and base | `building.json`, `hand.json` |
| Seasonal decor: the `seasonDecor` slot part (today's `decorSaison` in `isoSpec.json`), a roof mask and anchors per stage, legendary and mythic included | `building.json`, Blender exports (`scripts/iso/exports/stage_exports.py` writes `.roof.png`) |
| `season` and `event` inputs, derived in `src/village` from the date and the hemisphere (journal rule R112); `light` an open `AmbianceId` | `SceneInput`, `ambiances.json` axes |
| `cyclic` entities, exempt from the monotonic rule | `Entity` |
| A journal-derived village seed (districts use `graine: 0` today) and an append-only `generatorVersion` that never moves a placed piece | `VillageState.seed`, `content` |
| Earned objects: trophies (T45 round 3), boss statues by victory count, rampart stones, season banners, Ages, with named slots | `VillageState.earned`, `places.json`, kinds `trophy` and `monument` with cost, blocking and `a11yDoor` |
| A world ring per biome around a shared core (`PLAN-SPEC-VI.md`) | `map/biomes/<id>/` |
| Absolute grid coordinates, never renumbered | Ids invariant |
| Actor looks by village level, journal-derived residents, one villager registry for the chorus and the map | `actors/<id>.json` `looks`, `VillageState.residents` |
| Per-building sounds | `building.json` `sounds` |
| A portable, versioned `VillageState` and a `still` mode | visits, share cards, the widget |
| `a11yDoor` and a 48 dp minimum hit area on every pickable kind | kind registry |
| The image-provider allow-list | `content/village/licences.json`, in step with `LICENSE` |

## Engine services

Each service has one job, a pure core in `src/engine` and, where it touches the screen, a thin hook in `components/village/engine/runtime`. Most exist today in some form; the table says what is kept and what changes.

| Service | Contract | Kept from today | Changes |
| --- | --- | --- | --- |
| Projection | `project`, `unproject`, `artToMap`, `diamondPath`, `tiles(ratio)` | maths of `ecranXY`, `tuileDe` | out of `carteDemo.ts` and `dumpSprites.ts`; one zoom unit; `carteDepuisEcran` moves with the camera |
| Depth | `depthOrder(footprints)` precomputed globally; `filterThenInsert(order, shown, inserts)`; `mergeRanks(order, actors)` | `profondeur.ts`, `isoOrdre.json`, `borneRang`, `rangsMarcheurs` | ids and ties per the grammar; `onTop` replaces `dessus` |
| Picking | `pick(point, scene, plan, tMs, overlays) → PickTarget \| null`, with `PickTarget = { kind, ownerId, partId? }` | `tapBatiment.ts` masks, `villageoisAuPoint` | priority written and tested: actors (their drawn box, 0.5 × 0.9 cell), then claim markers, then masks front to back; a wall stretch resolves to its owner; masks as `Uint8Array`. The 48 dp minimum is measured in screen dp, after the camera, and is a second pass: only a tap that hit no box and no mask goes to the nearest pickable thing within the minimum. So a small villager far away is still tappable on bare ground, and never takes a tap from the building behind it |
| Camera | pan, pinch, double tap, focus, shake, bounds, memory across rotation | `useCameraIso.ts`, `navigation.ts` | zoom bounds and steps from `layout.json` |
| Clock | one shared value `t`, bounded timing to the next multiple of `CYCLE_MS` (5 000), waves of at least 15 s; a life ends on a wave border | `horloge.ts` | life duration from the quality level, rounded up to the wave border (`lifeEnd`); reduced motion or a screen reader arriving mid-wave ends the wave at a rest pose |
| Roads | `buildRoads(layout, island, doors, places) → RoadNetwork` | `rues.ts`, `pave.ts`, `ruban.ts`, `solOrganique.ts`, the rules of `RuesDessinees.tsx` | fed by `roads.json` and `places.json` |
| Navigation | `astar(costs, from, to)` (4 neighbours, Manhattan), `OccupancyGrid` with `none \| stop \| cross` | `marcheurs.ts` A\*, road 1, grass 3 | costs from `roads.json` |
| Behaviour | `planWave(input) → WavePlan` (segments, `ends`, `effectsOn`); placements inside `composeScene` | `planifierVague`, `planDe`, `planFete`, `planifierAnimaux`, `placerHabitants` | ported as they are, parameters as data |
| Effects | `resolveEffects(entity, drawn) → EffectCandidate[]`; `seatEffects(candidates, families, quality, wave)` | `motion/`, `MouvementBld`, `MagieBld`, `FeuxDessines`, `familles.ts` | one format, one registry, seats per wave |
| Lighting | `ambiance(light, biome) → palettes, veil, pools, lights on` | `lumiere.ts`, `AmbianceCarte.tsx`, `veilleuses.ts`, `lueurs.ts` | pools drawn above the veil, held by a render test |
| Quality | `QualityLevel` and its budgets from `quality.json` | the animated-node ratchet | see Performance |

Sound is not an engine service. Growth cues (hammer, reveal) are effects of the growth reducer, played by the app through `src/sounds.ts`; the day and night bed and the forge and mill volume by zoom stay in the app hook that `useSonVillage.ts` is today.

### The clock and the wave

```text
focus or touch ──► clock runs toward the first wave border at least the life time away
                    │
                    ├─ each wave boundary (≥ 15 s): planWave() once in JS, from the previous ends
                    │     React learns each actor's segment index, a few times a wave
                    ├─ each frame: worklets read t, compute phase and position
                    └─ life time elapsed with no touch: the timing ends, nothing writes
```

A wave's actors, as `planWave` hands them over:

- A trader's last act is held until the next wave's start plus one cycle (`holdMs` in `plan.ts`), so it is still working when that wave takes over.
- A walk faces where it goes, but a run under 1700 ms (`TURN_RUN_MS`: one cell at the slowest pace, not two at the quickest) that is not the first of its leg keeps the side of the run before it (`strides`); `faceOf` reads the segment's `face`, else the walk's direction, a stop right. A figure at a stop swings to its new side over `TURN_MS` (180, `sideAt`), as a tapped one does; a drawn walk that starts, turns or ends cuts straight to it (`walkerSide`).
- A walk's pieces carry `legT0` and `legMs`, the whole leg from stop to stop: steps (`STEP_MS`) are counted over the leg, so none is cut at a turn or a rank change.
- A drawn walk's pose is the ground covered (`walkCell`), never a clock: a step is `STEP_DP` (8.5 dp, a stride of 0.85 of a figure), a whole number of them per leg, so a walk starts and ends on a passing pose. The front view plays going down the screen or level, the back view going up.
- A trader with one act and no work (`standsStill`) has a plain style: no animated host. A walking one has two, its host and its strip (`actorCost`). A view that was animated keeps its animated style in the waves after (`useOnceTrue`): Reanimated leaves the last values of a removed one on the view, and a remount is forbidden. The budget counts a wave alone, so a later wave can mount a few more.
- A bird crosses `FLIGHT.lift` (180 dp) above its spot's ground.

Quality, light and newly revealed stages change at a wave boundary only, when every element is in its rest pose (rigs excepted: `rigPeriod` stretches each loop by seed, so only the clock's 0 is their painted pose).

### Images on the phone

A source swap decodes for about 100 ms and shows nothing meanwhile. The old sprite stays visible until the new one fires `onLoad`, or the new source is prefetched one wave before; the site's scaffold covers the swap during a growth (`ECHAFAUDAGE_APRES_MS`, `chantier.ts:9`). The map opening stays clear (the floor colour) until its first view painted, the ground tiles and every host the gate holds (`loaded`), then fades in once over 220 ms (instant under reduced motion); past 1 s from mount the host's `waiting` node (the tab's flame, `FlameFlicker`) shows centred on the floor, mounted only until the reveal, so a fast phone never flashes it; a cap reveals the map at 4.5 s from mount, and nothing later hides it again (`VillageMap.tsx` `FADE_MS`, `SLOW_MS`, `WAIT_MS`).

## Bati features the engine must carry

The rows below are what the village needs, taken from `feat/village-iso` at `47c137a` as a starting inventory, not a contract. The new engine is done when every row works, through config where the row says so; a row changes by Guillaume's decision or by a better design recorded in `docs/architecture/engine/questions/`. Paths are relative to `components/village/iso/` unless written in full. Rules in the last column are hard: each one becomes at least one test.

### Inputs from the app

| Input | Today | Rule |
| --- | --- | --- |
| Village level 1 to 12 | `db/village.ts` `getVillageScene` (from hero level, `TIER_LEVEL_FLOORS`) | derived, never stored |
| Buildings and levels | `getVillageBuildings`, a pure function of training history | derived, never stored |
| Claimed stages and bases | `user_preferences` via `claimStage`, `claimBases`; drawn level = min(level, claimed) | max only: nothing ever goes down |
| Growth to play, claimables, crest, light, biome, camera memory, session key | props of `IsoVillage.tsx` (lines 267 to 344), passed by `components/village/VillageScene.tsx` | the engine reads them, never the database |

### Map and ground

| Feature | Today | Hard rule |
| --- | --- | --- |
| Grid 29 × 29 from origin −9, ground kinds (grass, path, bridge, water, waterfall, tree, rocks, grove) | `constants/isoLayout.json`, `isoLayout.ts` | grid is fixed; no free placement |
| Island per village level: a cell shows at its level; a standing building reveals its plot + 2 cells and its path to the campfire | `ileVisible`, `acces`, `sansTrou` | the island only grows and never has a hole |
| Organic ground, variants, pebbles, rim | `solOrganique.ts`, `solVarie.ts`, `bord.ts` | static, seeded by hash |
| Forest edge and painted surroundings (terrain, forest, props) | `lisiere.ts`, `alentours.ts` behind `ALENTOURS` | a decor shows only if the ground under its whole shadow is on the island |
| Stream with reflections | `riviere.ts`, `ruban.ts`, `reflets.ts` | reflections are one animated family ("water") |
| Fields with hedge rows in the depth order | `champs.ts` | drawn once all their cells show |
| Rampart: 18 wall cells, stretches by stage, tap opens castle\_wall | `rempart.ts`, `tapBatiment.ts` | wall cells are always obstacles |
| Camp props on village level 1 cells | `accessoires.ts` | never removed |
| Shadows as flat ground redrawn under a clip | header of `IsoCarteDemo.tsx` | no shadow of a building or decor touches another, sails' sweep counted |
| No sky in the iso view | `DECISIONS.md` 30/10 | night colour goes through the ground tint |

### Roads (the built-in system)

| Feature | Today | Hard rule |
| --- | --- | --- |
| Network from path and bridge cells, jittered and meandering bands | `rues.ts` `noeud`, `bande` | static and seeded |
| Rank by Chebyshev distance to the campfire: ≤ 3 paving, ≤ 7 stones, else earth | `classeDe`, `LARGEURS` | rank never goes down as the village grows |
| Footpaths from each building's door to the nearest street | `SENTIERS` | door point comes from the painted stage |
| Paved square and vector paving | `PLACE`, `pave.ts` |  |
| End stones where a street leaves the shown island; exit roads west, east, south | `bornesDeRue`, `SORTIES`, `PASSAGES_SUD` |  |
| Camp village (≤ 100 cells) has narrow earth streets and an earth square | `RuesDessinees.tsx`, `ILE_DU_CAMP` | it widens later and nothing goes back |
| No ink outline on painted road pieces | `DECISIONS.md` 30/10 |  |
| Costs for walkers: path and bridge 1, grass 3, the rest closed | `marcheurs.ts` | animals, statue, vocation cells and rampart are obstacles |

### Buildings

| Feature | Today | Hard rule |
| --- | --- | --- |
| 21 buildings with their footprints; visual stages `rough`, `solid`, `grand`, `legendary`, `mythic` from the ladders of `constants/buildingStages.ts` (ten-rank ladder: legendary from rank 7, mythic from 10; deeds: mythic at 5; rule B for upgrades); 18 buildings have painted legendary and mythic stages, the 3 deeds a mythic one (12.8 MiB of art) | `constants/isoSpec.json`, `constants/buildingStages.ts`, `peintDe` in `IsoCarteDemo.tsx:898` | every stage with a painting draws its own painting; a building on its last stage never draws an earlier one (test per building); a stage without art falls back to the highest painted stage below it, in the dev index only |
| Mock-up fallback; blockouts still drawn in local builds: the hen's poses, 5 decor pieces, 7 villager backs, statue and scaffold through the same index | `maquettes*.ts`, `peints.ts`, `BLD_PEINTS`, `Statue.tsx:34`, `IsoCroissance.tsx:254` | `index.app.ts` reaches nothing under `blockout/`; each unpainted item is painted or marked `production: false` before the player launch |
| Tap by pixel mask, front first | `masque.ts`, `tapBatiment.ts` | 100 % correct on 2 000 random points outside an 8 px band (criterion 4) |
| Ready to evolve by rank under `BATIMENT_MOTEUR`: a fixed hammer on every ready building, up to 4 glowing during a wave; an upgrade's own marker from its base rank (rule B, `claimBases`); tap opens the bubble, "Evolve" claims; "claim all" | `montee.ts`, `reclame.ts`, `VillageScene.tsx` | nothing evolves without the player's tap |
| Growth: at most 2 played; heap of stones, scaffold after 120 ms, camera glide 700 ms, shake, a stage moment (1 000 ms pulse) or a rank beat (450 ms), quiet village, caption by visual stage, haptic and hammer sound; a tap skips. The moment is off in every build but jest today (`MOMENT_CONTRE_JOUR`, three open bugs) | `IsoVillage.tsx`, `IsoCroissance.tsx`, `Chantier.tsx`, `revelation.ts`, `moment.ts` | when no moment plays (reduced motion, a screen reader, `fige`, the flag off, beyond 2): a clean swap and one spoken announcement |
| End of session: the panel opens on the first ready building 3 s after the map shows and any level ritual ends, once per session key | `bubble.ts`, `useSessionPanel.ts` |  |
| Pride: banners on the last stage (≤ 3 swaying), warm windows, legendary glint (≤ 2 twinkling) | `fierte.ts`, `Fierte.tsx` |  |
| Per-building layers: add-ons (behind, under the sails, front), gag beats, teasers, night sprites, guardian, clan mark in four forms, per-stage site, sails per rank, magic, anchors, each gated by rank, stage or base | `constants/buildingData.ts:169-200`, `constants/buildings/<code>.ts` (hand block), `BatimentMoteur.tsx`, behind `BATIMENT_MOTEUR` | kept field for field in `building.json` |
| Effects: glow, particles, wind, shimmer, flame; magic rings, beam, constellations; drawn fire and smoke; windmill sails half a turn per 5 s gust | `motion/`, `MouvementBld.tsx` (≤ 8 nodes), `MagieBld.tsx`, `FeuxDessines.tsx`, `AilesVivantes` | trade effects ≤ 2 per wave |
| Night lights: windows of 2 buildings, door glow while a villager stands there, static light pools; light rays by day | `veilleuses.ts`, `lueurs.ts` (`RAIS`) |  |
| AUDIT-DA repaint polygons over painted blocks | `Retouches.tsx`, `retouches.ts` | no format: dropped when the block is repainted |

### Characters

| Feature | Today | Hard rule |
| --- | --- | --- |
| 7 trades with walk styles; a trade shows if its building does | `marcheurs.ts` `ROLES`, `ROLE_DEF`, `STYLES` |  |
| Waves: ≤ 4 walkers, 14 s horizon, cheapest free target in sight with a seeded nudge, up to 4 legs, favoured trade from the crest animal's practice | `planifierVague`, `FAVEUR_METIER` | deterministic by day, wave and role |
| Depth while walking: rank changes only at segment changes, taken 120 ms early; a leg is cut when no rank fits | `borneRang`, `rangsMarcheurs` | a walker never draws over what stands in front of it |
| Inhabitants: 3 at village level 1 to 12 at level 12, still, take the trade of the nearest building, avoid cells more than 30 % hidden | `habitants.ts` |  |
| Rest poses (actor sheets, the body visual `<role>.<pose>`), small stories (old man asleep, forge quarrel, apprentice basket), gestures per trade | `reposTable.ts`, `histoires.ts`, `gestes.ts` | gestures add no node |
| Party: the first wave after a new session gathers everyone on the square, cheering | `planFete`, `rassembler` | once per session key; 20 s still gathering under reduced motion |
| Tap a villager: turns in 180 ms, bubble with a daily line | `villageoisAuPoint`, `MOMENT_REPLIQUE` | box 0.5 × 0.9 cell |
| Animals: hen (≤ 2 a wave, rare act), mice, wall cat, roof birds by day, 10 fireflies by night | `vieAnimaux.ts`, `creatures.ts`, `vivant.ts` | not tap targets |

### Square, light, sound, camera, access

| Feature | Today | Hard rule |
| --- | --- | --- |
| Totem statue at \[13, 12\]: wood, stone, bronze, gold by crest stage, plinth 1 to 1.3; empty plinth before the crest; tap opens the crest sheet | `statue.ts`, `Statue.tsx` |  |
| Vocation: grounds round the square, 2 objects, 2 banners at the hall | `vocation.ts`, `EnsembleVocation.tsx` | a changed vocation swaps a set of the same size |
| Districts (dev only today) | `quartiers.ts` | nothing recedes |
| Day 7:00 to 19:59, night otherwise, on every channel (decided 2026-12-23) | `lumiere.ts` | `dayOnly` is for the dev route and the CLI only |
| Veil, vignette, night pools, 2 cloud shadows by day | `AmbianceCarte.tsx`, `OmbresNuages.tsx` | under every sprite |
| Sound: day and night bed at 0.35, forge and mill volume by zoom and closeness (≤ 0.7) | `sonVillage.ts`, `useSonVillage.ts` | muted unfocused, in background, frozen or with sound off |
| Clock: 5 s cycle, 15 s waves, at least 60 s of life after focus or touch, up to the next wave border | `horloge.ts` | off under reduced motion, frozen mode, screen reader |
| Animation families: 12, 9 seats in rotation | `familles.ts` | node ceiling: 64 in `DECISIONS.md`, 68 in `__tests__/iso-ciel.test.tsx`: the spec keeps 64 active at `rich` and 68 mounted (open question) |
| Camera: pan with decay 0.985, pinch 0.3 to 1.0, double tap reframes (off during a growth), half the island always in view, framing on the built village, memory across rotation, focus on a building, re-decode at rest, 220 ms opening fade (once painted, flame past 1 s, 4.5 s cap) | `useCameraIso.ts`, `navigation.ts`, `detail.ts`, `ouverture.ts` |  |
| Rotation unlocked on the Village tab only; map is the page minus the 56 dp drawer strip | `VillageScene.tsx`, `disposition.ts` |  |
| Bubble: villager with a tail, building with a docked panel; bottom sheet above 130 % text or in landscape; Back closes | `Bulle.tsx`, `bulle.ts` | `VillageDetailSheet` stays as fallback |
| Accessibility: the map is hidden from TalkBack; the drawer list is the way in, through the same handler as a tap | `IsoVillage.tsx`, `VillageDrawer.tsx`, `VillageLists.tsx` | a second door goes through the first door's handler (`AGENTS.md`) |
| Image cache cleared when the sprite fingerprint changes | `cacheImages.ts`, `app/_layout.tsx` |  |
| Dev route `bati://dev-iso` with its parameters (`palier`, `peint`, `dump`, `fige`, `ambiance`, `bld`, `rang`, …) | `app/dev-iso.tsx` | dev and `.perf` only; the atelier mounts it |

### Also carried

- **The dragon** breathing in its lair at mythic (`creatures.ts`).
- **The chorus cameo** on the Village tab stays a page child, never an engine entity (`VillageScene.tsx:953`, `docs/gameplay/villagers.md`).
- **One villager registry.** The smith's home is the forge on the map (`marcheurs.ts:85`) and the armory in the chorus (`constants/villagers.ts:66`): `actors/<id>.json` becomes the one source and `constants/villagers.ts` reads it; the G3 converter stops on the mismatch and asks. The farmer has the same split, the farm on the map (`marcheurs.ts:86`) and the barn in the chorus (`constants/villagers.ts:72`, `docs/gameplay/villagers.md:45`): decided, his home is `building:farm`, and the chorus table and the doc follow.
- **Vocation** is derived in `src/village` from the journal, as `TODO.md` plans for `db/village.ts`.

### Copy

Names and lines stay where they are; the engine adds no second key for the same text.

| Text | Key |
| --- | --- |
| Building name (also its TalkBack label) | `village.buildings.<id>` (`BUILDING_LABELS`, `db/village.ts:212`) |
| Growth caption | `village.iso.legende.<id>.<visualStage>`; legendary and mythic lines are written before those stages get a caption, never the grand line again |
| Statue | `village.iso.statue`, `statue_nu`, `matiere_*` |
| Inhabitant | `village.iso.habitant` |
| Claims and announcements | `village.claim_*`, `village.evolve_done`, `village.evolve_done_all` |
| Villager lines | `villagers.<role>.<moment>` |
| Drawer strip | `village.drawer_*` |
| New engine copy (the quality setting) | `village.engine.*`, in six languages, `tu`, no em dash (`locale-style` test) |

Counted keys are plural families (`_one`, `_few`, `_many`, `_other`, `__tests__/i18n-keys.test.ts`); `validate` uses the same rule. The caption lasts `max(1 500, 70 × characters)` ms, longer with the font scale.

Known open debt the engine must not inherit: the drawer-to-sheet race (`openFromList`, `VillageScene.tsx:959`, point 2 of T45 in `TODO.md`), the mock-ups in the bundle, and the pending Fairphone measurement (`TODO.md`).

## Rendering rules

Render components draw the `Scene` and the `WavePlan` and compute nothing: no shadow, no rank, no projection, no plan. The tree follows what shows: a higher village level mounts more, never fewer, and a surviving entity keeps its views (L4-T02, `__tests__/iso-dev-screen.test.tsx:197-208`).

### The map

```tsx
<CameraView>                {/* one Animated.View, transform only */}
  <WorldLayer />            {/* the land around the island */}
  <GroundLayer />           {/* terrain, vector roads, flat fields, stream; the cast shadows are in the skirts */}
  <PaintedForestLayer />    {/* behind its flag */}
  <AmbianceLayer />         {/* veil, then warm pools: pools are never dimmed by the veil */}
  <ObjectsLayer />          {/* static order + merged actors; each entity draws its slot parts in order */}
  <AirLayer />
  <CloudShadowsLayer />
  <OverlayLayer />          {/* hammers, claim glows, bubble anchors */}
</CameraView>
```

`ObjectsLayer` maps `kind` to a component through one table (`kinds/index.ts`); adding a kind adds one row there and one in `src/engine/scene/kinds.ts`.

### Mounting

1. **Progression entities mount on reveal and never unmount.** The island only grows and nothing goes back, so an entity mounts when its level or stage first shows and stays mounted; a higher village level mounts more, never fewer. A hidden view still costs a native view on Android (`display: "none"` does not remove it), and a hidden animated host stays in Reanimated's registry.
2. **Stable keys.** The React key is the entity id. A stage change swaps the image source; it never remounts.
3. **Per-wave things** (night lights, walker shadows, a wave's effects) mount for their wave, as today (`__tests__/iso-ciel.test.tsx:74-79`); they stay mounted and hidden only if they toggle more than once a minute.
4. **Inside one `Svg`**, virtual children are hidden with `display="none"`, which costs no view.
5. **Walkers** move by `transform` only, read from the clock in a worklet. React re-renders an actor only when its walk segment changes.
6. **No culling by unmounting off-screen content** (rejected in `PLAN-PERF.md`).
7. **No animated group opacity.** On Android a group whose opacity is not 1 draws through a layer bitmap the size of its bounds (react-native-svg 15.16 `GroupView.drawGroup`); tints are baked into images. Opacity below 1 is counted per host type in the render audit.

### Images

1. Every image comes from a generated index, never from a path built at runtime.
2. The source is `{ uri, width, height }` with the computed decode size (Performance, Decode size), never the asset's own size; `contentFit` is `contain` or `cover`, never `fill`. A jest test checks every image host.
3. Decode size follows the zoom step and re-decodes at rest (`detail.ts`), through the `svgVariables` reload contract of `PlancheCarte.tsx`.
4. One light set mounted at a time; a day to night change swaps sources at a rest pose.
5. After adding images to a test build, bump `versionCode` or clear the image cache: Glide keys APK images by drawable id, and ids shift (`KNOWLEDGE.md`, L4-AUD). The app clears it when the sprite fingerprint changes (`cacheImages.ts`).

### SVG

1. An `Svg` is an ARGB bitmap at its pixel size: no `Svg` larger than the screen; the ground is cut in tiles of at most 1024 px.
2. Clip paths carry `clipRule="nonzero"` on the clipped group; the Android default is evenodd and turns overlapping shadow parts into holes (L1-T17).
3. Static vector content (road bands, field furrows, shadow unions) is computed once and shipped as path strings in the generated index.

### Accessibility and modes

- The map is hidden from TalkBack; the drawer list (`VillageDrawer.tsx`) is the way in, and its rows open a building through the same handler as a tap.
- Under reduced motion, a screen reader, `fige` or E2E, the clock never starts and every element shows its rest pose (a rig is as painted only at the clock's 0: `rigPeriod` stretches its loop by seed).

## Performance

What costs on a phone is decoded pixels, native views, layer bitmaps and per-frame work; game logic on a 29 × 29 grid costs almost nothing. So every kind declares its render cost, jest counts every budget for every quality level, and only frame times and memory need the phone. Quality has two kinds of lever: live ones that change by themselves between waves, and open ones that change only at a cold open or on the player's setting.

### Targets

The old map never ran on the Fairphone (it crashed on a NaN path, `perf/M1-20261109/`), so there is no G1 baseline: the targets are absolute, and the first phone figures are M5's (`perf/M5-20261111/report.md`, rich, level 12, night, no actor yet). A figure only gets tighter.

| Measure | Target | M5 | Measured by |
| --- | --- | --- | --- |
| Map ready: JS start to `ready()` (every image of the first frame decoded) | ≤ 1 580 ms, then down | 1 580 ms | `[bati-perf]` marks, median of 5 cold starts, `.perf` build |
| Map delta: map ready minus the mount | ≤ 1 400 ms, then down (restated 30/11, perf DECISIONS rows 29 and 30: +150 ms and 1 080 ms were arithmetic, not perception; about 1 300 ms measured) | +846 ms, **fails** | same |
| Ground shown: mount to `ground loaded` (what the hero sees first) | ≤ 1 100 ms; tighten to the measured value plus 5 % at the next `perf.sh` run | not marked | same |
| Frames while panning at zoom 0.6, framing and max | deadline missed ≤ 1 %, `Slow bitmap uploads` < 1 % | 4.6 to 6.0 % missed, **fails**; 0 % uploads. The trace: a frame draws in 5.7 ms; 123 of 129 frames are a stuffed buffer queue started by a late frame at the gesture's start, 6 are real misses (`traces.md`) | `dumpsys gfxinfo` and `framestats` |
| Frames during 60 s of untouched life | deadline missed ≤ 1 %; UI, render and JS thread CPU recorded | not meaningful before actors (G6) | `perf.sh` life phase |
| Rest after life | 0 frames in 10 s; `uiautomator dump` < 3 s | 0 frames; 3.4 s, **fails** | `perf.sh` rest phase (criterion 6) |
| Memory at village level 12 | PSS at rest ≤ 470 MB; after pans at level 1 ≤ 560 MB; at max zoom after pans ≤ 530 MB; ≤ 5 % growth between pan passes; the map's share at rest ≤ 190 MB (restated 30/11, perf DECISIONS rows 19, 28 and 30: 283 MB was M5's unpainted map; M11 rest 444, pans 550 to 568, max zoom 505 with gradient shadows, map share 178) | 283 MB | `dumpsys meminfo` (criterion 7) |
| Tap accuracy | 100 % on 2 000 random points outside an 8 px band (art px) | jest | jest (criterion 4) |

**A failed target is work, not a note.** A target that fails on the phone or regresses on the emulator becomes a fix task of the next wave, planned before any task that adds load to the same path; a report is not `ok` while one of its fails has no task. The three fails of M5 are G7's first tasks.

The Fairphone 6 screen runs from 10 to 120 Hz ([Fairphone](https://support.fairphone.com/hc/en-us/articles/38046290703122)): frame targets are read as deadlines missed, never as fixed milliseconds.

### Open-time budget

Starting ceilings, replaced by the G1 phone measure:

| Step | Ceiling |
| --- | --- |
| Eager engine and content modules | ≤ 150 KB of source (a jest test walks the import graph from `VillageMap.tsx`), ≤ 30 ms to evaluate |
| `composeScene` at village level 12 | ≤ 10 ms (static order, shadows and paths precomputed) |
| First render and commit of `VillageMap` | ≤ 150 ms |
| First-frame decodes and uploads | ≤ 400 ms after the commit; no frame over 100 ms after the first 500 ms |
| First `planWave` | after `ready()`, never before the first frame |

Decided 2026-11-09 (Claude, on Guillaume's standing instruction not to wait for him; wave 2 planning): no ceiling of this table blocks a task on a human. The 150 KB source ceiling is a starting figure with no phone measure behind it (G1-03 is still to run), and today's `compose.ts` graph alone is 98 KB. The eager-graph test asserts the lazy rule (no generated config module and no content data in the static graph from `VillageMap.tsx`; the static graph follows top-level `import`/`require` only, so a module reached only by a `require()` inside an accessor function is lazy and outside it, wherever the accessor itself lives) and prints the graph's size and module count without failing on them, so a later task that adds engine code never fails on size; the figures go into each phone perf report beside the evaluate time. The lazy rule above still holds, so content data never joins the eager graph. Time ceilings are checked on the emulator by the device gate and on the phone at the perf tasks of G5 and G8; a failed one becomes a fix task (Targets) and blocks the final merge until it holds or Guillaume accepts the figure in writing.

The eager index holds ids, image `require()`, sizes and anchors only. Shadows, masks, orders and paths live in per-level or per-building modules reached through accessors that `require()` lazily; masks load after `ready()` or on the first tap. The six mock-up indexes are 2.65 MB of TS today, about 130 ms to evaluate under jest (`PLAN-PERF.md`): the generated index must not become that again.

Marks: `components/village/engine/dev/perfMarks.ts` records `performance.now()` at each step; in the atelier it goes to `window.__BATI__`, in `.perf` to logcat with a `[bati-perf]` prefix through `console.error`, the one console call the release strip keeps (`babel.config.js`).

### Static budgets, counted in jest

Every entity kind and effect kind declares its render cost in `src/engine/scene/costs.ts`: host views, animated hosts, animated props that go through a Fabric commit, its `Svg` sizes, its images with their layout size. `budget(scene: Scene, plan: WavePlan | null, quality: QualityLevel, env: RenderEnv, content: Content)` sums them, with `env = { light?, density, viewport, zoomLevel, zone }` (`light` defaults to day). `content` carries the quality.json ceilings, because the engine never imports content. A render audit test renders `VillageMap` for 5 fixture scenes (levels 1, 3, 6, 9, 12, day and night) and asserts that the host tree matches the declared costs exactly, so the table cannot drift.

| Budget | rich | standard | lite |
| --- | --- | --- | --- |
| Active animated hosts (whose style changes between two frames, sampled every 100 ms of a wave) | 64 | 40 | 20 |
| Mounted animated hosts (villagers keep their node, never remounted) | ≤ 68 | ≤ 68 | ≤ 68 |
| Walkers per wave (Guillaume, 30/10: 4 at most) | 4 | 3 | 2 |
| Animation families at once (`familles.ts`: 9 seats) | 9 | 5 | 3, no animals or birds |
| Sheet frame rate | 8 fps | 4 fps | still frame |
| Cloud shadows | on | off | off |
| Life after a touch | at least 60 s, up to the next wave border | at least 30 s, up to the next wave border | at least 15 s, up to the next wave border |
| Decode cap, px per dp before the zoom factor (open lever) | screen density | 2.0 | 1.5 |
| Distinct (asset, decode size) pairs | ≤ 26, ratchet | same | same |
| Image hosts at opacity < 1 | ≤ 55, 0 in ground, forest, decor | same | same |
| `Svg` count | ≤ 100 | same | same |
| Largest `Svg` | ≤ screen px (Fairphone: 2.77 Mpx) | same | same |
| Total `Svg` bitmap | ≤ 2 screens ARGB (about 22 MB) | same | same |
| Animated SVG children | ≤ 4, each in an `Svg` ≤ 256 × 256 dp | ≤ 2 | 0 |
| Animated props through a Fabric commit | 0 (growth: ≤ 2 for ≤ 1.5 s) | 0 | 0 |
| Reactions per frame | ≤ 3, no allocation | same | same |
| React commits per wave | ≤ 1 + legs; 0 between waves and after life. A leg is each instant at which a trader's drawn sheet or depth rank changes (leaving to walk, arriving to idle, or passing behind or before a building), so the bound is 1 + those instants, all fixed by the wave plan, and animals never commit. | same | same |
| Jest host nodes of `VillageMap` at level 12 | ≤ G1 (1 052 today), ratchet | same | same |

These ceilings came from the old engine's tests (`__tests__/iso-ciel.test.tsx`, `iso-perf-compteur.test.tsx`) and no longer describe this one: at M5 the map has 2 `Svg` against a ceiling of 100, 0.58 screens of `Svg` bitmap against 2, and 19 decode pairs against 26. A ceiling that far above the real value catches nothing. G7 re-bases every static ceiling on the measured value plus a small margin, in `quality.json` and `ratchets.json`, once actors are counted (G6); from there they only go down, and a task that must raise one says why in its commit.

Two budgets are missing and G7 adds them: **decoded MB per zoom level**, which `budget` reports today with no ceiling (155 MB at the deepest zoom on a 2.625 screen, 198 MB at 3.0), set from the phone's PSS; and the counter M5's open points at: the `Svg` raster area and the number of path views mounted in the first frame (`traces.md`: 298 ms of that frame is react-native-svg drawing them on the UI thread), because every static budget was green while the phone failed. Budgets are computed at densities 2.0, 2.625 and 3.0: the reference phone reports 480 dpi (3.0), not 2.625.

`budget` also reports the shipped bytes reachable from `index.app.ts` (images by family and light, generated TS), and each perf report records the APK delta: shipped iso art is about 43 MiB today, against a 67 MiB published APK, and the size gate was removed on 2026-10-18 (`AGENTS.md`). Guillaume sets the size budget at G5; until he does (decided 2026-11-09, as above), `budget` reports the shipped bytes with no ceiling, as `AGENTS.md` has had no APK size gate since 2026-10-18, and no task waits on it. The Play build ships the night set too, because the entitlement unlocks night there.

### Decode size

Decode px = layout dp × min(density, decodeCap) × `DECODE_ZOOM[level]` (0.636, 1.06, 1.75, 2.2 today, `detail.ts:21`), capped at the source size. The source is `{ uri, width, height }` with that decode size, never the asset's own size: giving the asset's size makes Glide decode the whole file (about 124 MB of native heap at level 12, the L1-T16 bug). Decoded MB is checked at every zoom level, with the zone at its worst position, at densities 2.0, 2.625 and 3.0.

expo-image does not reload when only `width` or `height` changes; the `svgVariables` contract of `PlancheCarte.tsx:70-82` is the only reload path. It is kept, and named in `src/engine/CLAUDE.md` (rule 10): do not remove it.

### Choosing the quality level

v1 has no automatic monitor (Decisions): the level is chosen once from the device and changed only by the player.

1. **Initial level.** `rich`, unless the device is a low-RAM class or has less than 4 GB of RAM, then `lite` (one function in an existing local module, `modules/bati-*`, reading `ActivityManager`). `standard` exists in `quality.json` and in the budgets, for the dev route and for a later monitor; nothing selects it in v1.
2. **Live levers** (active families, walkers, life duration, sheet rate, cloud shadows) apply at a rest pose, or at once when the clock is stopped.
3. **Open levers** (decode cap, level-dependent mounts) change only at the next cold open or on the player's setting, behind the opening fade, because they re-decode the map.
4. **System first.** Reduced motion, a screen reader, `fige` and E2E keep all life off.
5. **The setting.** "Village animations: rich, lite" overrides the initial level.
6. **A level must earn its place.** At M5 the three levels opened and panned the same: the levers act on animation, and nothing was animated yet. G8 measures `rich` against `lite` on the emulator and on the phone with actors and effects on; a level that changes no measured figure is removed rather than shipped as a setting that does nothing.
7. **Later, if a measure asks for it:** a monitor that steps down by itself. Its design note (windows of frames, a probe to step up, a freeze after three reversals) is in this file's history at v2.3; one flaw to fix first: it scored no window under 40 fps, so it was blind exactly when a phone struggled.
8. **Storage.** `villageQualityLevel` = `{ level, source: "device" | "setting", appVersion, device: { model, ramClass } }` in `user_preferences`, listed in `DEVICE_LOCAL_PREFERENCES` (`db/backup.ts:836`) so a restore never carries it to another phone, and kept out of `MERGED_PREFERENCES`, with a test. The map raises `onQualityChange`; the screen writes it.

Android's own device-to-device restore copies the whole database (`plugins/withAndroidBackupRules.js`), so the stored level carries `device: { model, ramClass }` and is ignored on a device that does not match; the rule joins `docs/testing/data-rules.md`. The low-RAM function goes in an existing `modules/bati-*` Kotlin module: it needs no permission and adds no `.so`; `expo-device` is avoided because it would be a new native module.

### Hidden work, guarded in jest

With fake timers over one full wave:

1. A `<Profiler>` around `VillageMap` counts commits: ≤ 1 + legs per wave, 0 between waves, 0 after life ends. A leg is each instant at which a trader's drawn sheet or depth rank changes (leaving to walk, arriving to idle, or passing behind or before a building), so the bound is 1 + those instants, all fixed by the wave plan, and animals never commit. Tested over levels 6 and 12, days 1-20, waves 0-3, never one seed.
2. Around a segment change, at most 3 host nodes per walker change props; a zoom level change touches image hosts only.
3. `composeScene` runs once per (state hash, quality level), in a memo, never in a render body; `planWave` once per wave.
4. After life ends: no `scheduleOnRN` call, the frame callback inactive, `jest.getTimerCount() === 0`.
5. A lint rule (`.biome/plugins/noWorkletAllocation.grit`): in a `"worklet"` function under `src/engine/**` and `components/village/engine/**`, no array or object literal, no `.map`, `.join` or template string. One exemption, because Reanimated needs it: the style object a `useAnimatedStyle` or `useAnimatedProps` callback returns, with what is nested in it. Today's offenders: `useMarcheurs.ts:228-241`, `horloge.ts:67-72`.

Known today and fixed directly when G6 ports the planners: the next wave is published at the next absolute multiple of 15 s (`horloge.ts:120-126`), so a wave can last 5 s, and a replan starts from planned ends, so a walker mid-path can jump. The fix publishes at `cibleVague(lastStart)` and replans from positions at the replan time; a property test checks that no actor moves more than its speed × one frame between two frames.

### Rules that pay

1. The decode size rule above; `contentFit` is `contain` or `cover`, never `fill` (13 call sites today: `Alentours.tsx:329, 387, 443, 520, 624, 666`, `Monde.tsx:136`, `Rempart.tsx:175`, `Statue.tsx:62, 72`, `MouvementBld.tsx:664`, `Creatures.tsx:92, 142`, converted in G5, held by a test).
2. The three full-map `Svg`s (`Alentours.tsx:472`, `AmbianceCarte.tsx:84` and `:163`) become one small `Svg` per pool, or images.
3. Every `G` with a `clipPath` has `clipRule="nonzero"` (structural test: the browser hides this bug).
4. Precompute at build time everything static and ship it lazily.
5. No allocation in per-frame or per-tap code.
6. Native code: none is expected. A\* runs once per wave on 29 × 29, picking is a byte lookup, and the measured CPU hot spots vanish with precompute. If ever needed: Rust through uniffi-bindgen-react-native (it generates the C++ glue, so: no hand-written C++), a pinned toolchain, vendored crates, cargo-ndk, and `-Wl,-z,max-page-size=16384` for the 16 KB page gate. The only native levers worth a measure are Kotlin ones (frame metrics, a frame-rate request).

### The ladder

One phone measure per milestone is too slow a loop: M5 came after 110 tasks and failed two targets that every static budget had passed. So performance is climbed in three rungs, cheapest first, and a change goes up a rung only when the one below is green.

| Rung | Where | Who, when | It can say | It cannot say |
| --- | --- | --- | --- | --- |
| 0 | No device: jest and Node (`engine budget`, `engine profile`, the render audit, the hidden-work guards) | every task, in its checks | counts (views, `Svg`, images, animated hosts), decoded MB, drawn area, commits per wave, eager bytes; the time of each step of `composeScene` and `planWave` against the committed reference (advisory: printed, never a failure); the cost of one layer (`profile --without <layer>`) | any absolute time: Node has a JIT, Hermes does not |
| 1 | One emulator (a fixed AVD), the `.perf` build | the harness's device gate, every few merges (`deviceGate` in `tools/harness/config.json`); never a task's session | a regression against the previous emulator run of the same AVD: open marks, frames at rest, missed deadlines, PSS, view count; and what only a release build shows (a worklet without its directive, a class R8 removed, a NaN in a path) | a phone figure: the GPU is the host's. Its reports live under `perf/emulator/`, never beside the phone's |
| 2 | The Fairphone 6, the `.perf` build | at a milestone, once rung 1 is green: Guillaume, or Claude with his phone plugged in | the verdict against the targets | nothing |

What makes the ladder honest:

- **The same question on every rung.** Each layer of the map can be switched off, in `engine profile --without`, in the atelier bridge (`show`) and on the dev route (`bati://dev-iso?hide=ground,air`), so "which layer costs" is asked the same way without a device, on the emulator and on the phone.
- **Rung 0 learns from rung 2.** Each phone report has a line per target: what rung 0 predicted, what the phone measured. When they disagree, the model gains the missing counter in the same wave; M5's disagreement is G7's first task.
- **Rung 1 fails on a band, not on a number.** A regression of more than 15 % against the previous run of the same AVD, twice in a row, is a red device gate; it goes to Guillaume's queue and becomes a fix task (Targets), it never rewinds a merge. `scripts/iso/perf.sh` gets an emulator mode for it (it refuses emulators today), with the same phases and its own output folder.
- **The `.perf` build bundles the dev index** (blockouts included), so its open time, memory and APK size are upper bounds of production's; the APK delta of a report is taken from a build with the production index.

### Measurement pipeline

| Where | What | Not for |
| --- | --- | --- |
| jest (CI) | every static budget per level, the render audit, the hidden-work guards | any timing |
| Node | A/B of pure functions | absolute time (V8 has a JIT, Hermes does not) |
| Hermes CLI | not in v1 (Non-goals: no Hermes VM built from source); a `bench` command waits for a measure that needs it | any gate |
| Web atelier | composition, layer order, pixels for `diff` | view or image counts, decode sizes, SVG clip rules, frame rate |
| `.perf` build on the emulator, by the harness (rung 1) | the same `perf.sh` phases in emulator mode, compared with the previous run | absolute figures, the verdict |
| `.perf` build on the phone (rung 2) | `perf.sh` phases: open × 5 with marks and the first 120 frames; life 60 s untouched with per-thread CPU; rest after life; pans at 0.6, framing and max; growth on a warm start; each quality level through `bati://dev-iso?quality=`; one Perfetto trace of a pan and one of the opening; refresh rate per phase; thermal status and battery | nothing: this is the verdict |

Today's `perf.sh` "rest" window falls inside the 60 s of life (`perf.sh:158`): the rest phase waits for the life to end first.

### Perf report, one per milestone

`docs/architecture/engine/perf/M<n>-<yyyymmdd>/`: the raw dumps of `perf.sh`, the `summary.md` that `perf-summary.sh <dir>` writes from them, and `report.md` and `report.json` with these sections, verdict by hand:

1. Identity: milestone, commit, `versionCode`, `.perf`, image cache cleared, quality level, light, village level, day; device, Android, screen px, density, refresh rate per phase, battery and thermal status.
2. Static budgets per level, from `npm run engine -- budget --quality all --json`.
3. Hermes bench: not in v1.
4. Open: `am start` total, each mark, map ready, map delta, largest opening frame, slow uploads.
5. Life 60 s: frames, deadline missed, janky, p50, p90, p99, CPU of the UI, render and JS threads.
6. Rest after life: frames, `uiautomator dump` time.
7. Pans: deadline missed, p90, p99, slow UI thread, slow bitmap uploads, slow issue draw.
8. Growth on a warm start: the same counters.
9. Memory per step: PSS, native heap, graphics, views, RenderNode kB, GPU textures.
10. Quality switch, if any: frames ±2 s around it, re-decode or not.
11. Verdict per target, deltas against the previous milestone and G1, items for Guillaume.
12. Paths to the raw dumps and traces.

## Agent tooling

Agents succeed where the game is text, its state reads as JSON, time is deterministic and they can see the result; they fail on binary formats and mouse-only editors (Unity, Unreal and Godot MCP reports; on [GameDevBench](https://www.emergentmind.com/papers/2602.11103), video of the game took task success from 33 % to 48 %, and 2D art tasks failed most). So the engine ships a CLI with JSON output; an MCP server is not part of v1.

### The CLI: `npm run engine -- <command> [--json]`

Run with `tsx` (a dev dependency, MIT) against `tools/engine/cli.ts`, which imports `src/engine`, `src/village` and `content/village/generated/index.node.ts`. Every command prints stable JSON with `--json` and exits 0 on success, 1 on a failed check, 2 on bad input, 3 when skipped (no browser). Errors carry `path` (for example `buildings.forge.stages.grand.anchor`), `expected` and `found`.

| Command | Runs in | Returns |
| --- | --- | --- |
| `schema [kind]` | Node | the JSON schema of a content kind |
| `validate [path]` | Node | every content error, with path, expected, found |
| `assets` | Node | missing or orphan images, anchors outside the canvas, sheet frame counts against config, stages without art, provenance entries |
| `scene --level 6 --light night --quality standard --day 3` | Node | the composed `Scene` |
| `inspect <entityId>` | Node | the resolved config, chosen visual, depth rank, slot parts, shadow, lights, effect candidates |
| `wave --day 3 --wave 0` | Node | the `WavePlan`: segments, ends, effect seats |
| `budget [--quality all]` | Node | each budget against its ceiling |
| `roads --level 6` | Node | the network: edges, ranks, footpaths, unreachable doors and places |
| `png --level 6 --light night --t 2500 --out map.png` | Node (`tools/render/`) | the composed scene drawn to a PNG, no browser (Scene to PNG) |
| `png --building forge --stage grand --light night --out forge.png` | Node | one building, cropped to its art, every slot part in place |
| `png ... --overlay ids,footprints,ranks,grid,budget` | Node | the same PNG with debug layers, and a legend in `<out>.json` |
| `render --building forge --stage grand --light night --t 2500` | atelier + Playwright | the exact app pixels, clock frozen at `t` |
| `render --map --level 6 --t 0` | atelier + Playwright | the whole map |
| `sheet forge` | atelier + Playwright | every stage × day and night on one image |
| `diff [--update]` | atelier + Playwright | the difference to the local baselines in `docs/architecture/engine/baselines/engine/` (gitignored since 2026-12-04, the committed set had gone stale; with none, it exits 1 and prints the `render` line that makes one), with a diff image |
| `agree` | Node + atelier | whether `png` and the atelier place every entity box within 1 px (Scene to PNG) |
| `profile --level 12 --light night [--without ground,air] [--update]` | Node | the time of each step and the counters of each layer, against the committed reference (The dev loop) |
| `film --level 12 --from 0 --to 5000 --step 250 --out film.png` | Node | a contact sheet: the same view at successive instants, walkers and effects at their place for each `t` |
| `check building <id>`, `check actor <id>` | Node | one verdict after adding or changing content: `validate`, the budget delta, the thing drawn in its place by day and by night, the measurable rows of the style bible |
| `place <building>` | Node | the cells where the building fits (Seams) |
| `move <id>=<x>,<y> ... [--json]` | Node | moves buildings in layout.json, all together (a swap passes): `x,y` is the footprint corner with the smallest gx and gy; reruns `scripts/layout/paliers.py`, validates the whole layout and restores the file byte for byte on any error. It lists what it did not touch (the building's `island.access`, its `places.json` stand spots, the `decor.json` props tied to it) and the line `npm run content && npm run engine -- validate`: run `npm run content` to see the move in renders |

### Scene to PNG, without a browser

`npm run -s engine -- png` turns the same `Scene` the app draws into a PNG file, in Node, in about a second: no Chromium, no Metro, no phone. It is how an agent looks at what it built, in any session, before and beside the atelier.

- **What it draws.** The frame at time `t`: the ground, each entity's image at its screen box in depth order, the frame of a sheet for `t`, shadows, the ambiance veil, light pools as the app's radial gradient (`POOL_HEART_OPACITY` at the heart, 0 at the edge), slot parts, and the resting pose of effects. It reads `Scene` and `index.node.ts` only, so it shows exactly what `composeScene` decided.
- **What it does not.** No React Native, no Reanimated, no SVG filters: the atelier `render` stays the reference for exact pixels, motion and SVG.
- **Overlays.** `--overlay ids,footprints,ranks,grid,budget` adds boxes, diamonds and numbers in a built-in 5×7 pixel font, with a legend in `<out>.json` (number → entity id, rank, cost), so a picture and a JSON tell the same story.
- **Determinism.** The same input gives the same bytes; tests check a hash per fixture scene.
- **Agreement with the app.** At G5 a test renders five fixture scenes with `png` and with the atelier and checks every entity box agrees within 1 px.
- **Libraries.** Pure JavaScript and WebAssembly, under `tools/render/package.json` with its own lockfile (`npm run render:setup`), so F-Droid's `npm ci` never installs them: `pngjs` 7.0.0 (MIT) to write, `@jsquash/webp` 1.5.0 (Apache-2.0) to decode the WebP art, compositing in typed arrays. No native module (no sharp, no canvas). Checked on 7 Nov 2026 in Node: an 896 × 1152 painted stage decodes and writes back as PNG in about 0.3 s; decoded images are cached under `$ENGINE_CACHE/engine-png/` (the worktree's `.cache/`, else `node_modules/.cache/`) by file hash, so a whole map stays near a second.
- **Sizes.** `--scale` (default 1 map dp = 1 px; 2.625 for the calibration phone) and `--crop <entityId>` keep images small enough to look at.
- **The player's view.** A map png is framed for the whole 411 x 914 dp calibration phone (`PHONE_AREA`), about 18 % taller than the village tab's map box and with no interface. `--view app` keeps that camera (width binds the zoom) and cuts the render to the 412 x 775 dp box a 412 x 915 phone gives the map (`APP_AREA` in `tools/engine/png/resolve.ts`, built from the app's `HAUTEUR_BARRE` and `HAUTEUR_BANDEAU`), a pure centred crop. `--ui scrims` (with `--view app`) draws what the app lays over it: the top scrim, the title block's scrim at the foot, then the drawer strip and the tab bar as flat bands below the map. Judge art with `--view app --ui scrims`. Without `--view` nothing changes.

### The dev loop

The engine is finished when working on it afterwards is fast: adding an animation, a building or a villager, and seeing what it looks like and what it costs, is a loop of seconds with no browser, emulator or phone. Measured on 11 Nov 2026, under load: `scene` 0.5 s, `budget` 0.7 s, `png` of one building 0.6 s, `png` of the whole map 1.3 to 1.8 s. Three commands complete it.

| Question | Command | Answer |
| --- | --- | --- |
| What does it look like? | `png` (exists) | one instant, in about a second |
| How does it move? | `film` | a contact sheet of instants: `png` at `t`, `t + step`, …, on one image, each cell labelled with its `t`. It draws the `WavePlan` of that day and wave: walkers at their place on their segment, sheets at their frame, effects at their phase |
| What does it cost, and where? | `profile` | per step: content load, each phase of `composeScene` (ground, buildings, shadows, decor, skirts, order), `planWave`, `budget`, in ms (median of 5, relative to the committed `docs/architecture/engine/profile.json`); per layer: views, `Svg`, path commands, drawn area in screens, decoded MB, animated hosts. `--without <layers>` gives the same table with those layers off, so the difference is the cost of the layer. Exit 1 when a counter is above its reference. A step 25 % slower is flagged `over (advisory)` and never fails (Guillaume, 2026-11-19: on a shared machine the timings are noise; real timings come from the Fairphone at M8). `--update` re-bases on purpose, with the reason in the commit |
| Is what I added good? | `check building <id>`, `check actor <id>` | `validate` for that id, the budget delta it causes, a `png` of it in its place by day and by night, and the measurable rows of the style bible on those two images (value range, near-black share, warm accent share, largest flat colour, skirt present, nothing floating). One JSON verdict, exit 0 or 1, the images beside it |

- **Loop budget.** Each of `png`, `film` (20 frames), `profile` and `check` answers in under 5 s on the dev machine with no browser or device; a jest test times them on the level-12 fixture and fails above 10 s.
- **The same switches everywhere.** The layers `profile --without` removes are the ones `show()` hides in the atelier and `?hide=` hides on the dev route (The ladder).
- **Limits, said once.** `profile` times are V8's: they rank steps and catch regressions, they are not a phone's. The counters predict the phone only as far as the last phone report confirmed them.

### Look gate

`diff` compares the engine with its own earlier capture: it guards against change, it does not judge the look. The look is judged three ways, cheapest first, like the ladder.

1. **Measured rows** (`docs/designs/village-style-bible.md` §13), by `check` and on every capture a visual task writes: full bleed, the three value tiers, black as a colour, one warm accent family, nothing on a visible base, night that keeps its range and its warm lights. A row may only improve: a task whose change makes one worse than the baseline fails its audit.
2. **The rubric** (the village loop rubric, archived: style, magic and life, personal, finish), scored by the task's auditor on the captures, by day and by night, with a contact sheet when something moves.
3. **Guillaume's eyes**, on a page of images, for the verdicts that are his (`human` tasks).

The G5 baselines are where the count starts, not a reference of beauty: a flat ground around a small island by day, a blue veil by night (measured: no near-black, 1 % of saturated pixels, a value range of 0.15 by day and 0.08 by night, against 0.25 and more asked by §13). The painted ground, forest, decor and world exist in `map/art.json` and none is `production` yet (0 of 67, fields aside); `assets --production` does not see that, because art that is not production is simply absent from the app index. The player launch is gated on the rubric at 8.5 and on those four groups being production (Flags and launch).

### Content workflow

| Command | Does |
| --- | --- |
| `new villager <id> --as trade\|inhabitant\|animal` | the one door for a new character (Actors): the right file from the right template, its sheets' slots, its line keys |
| `new building <id>`, `new actor <id>`, `new animal <id>` | scaffold the folder, `hand.json`, `provenance.json`, the fr locale keys, and stubs in the five other languages that fail `validate` until written; never a placeholder that passes |
| `assets --production` | every entity reachable from `index.app.ts` without judged art (today: the hen, 5 decor pieces, 7 villager backs) |
| `life <id> --days 30` | how often an animal's rare act fires over 30 seeded days (today well under one session in ten, `TODO.md`) |

`scripts/bld/integrate.py` takes `--src` as required (no default path to a worktree) and writes only under `content/village/` from G3 on. One provenance file per folder, merged into `scripts/provenance.json` by `npm run content`; adding an image provider is a change to `LICENSE` first.

`render`, `sheet` and `diff` start the atelier once and reuse it with `--keep`. They need Chromium; today it comes from gstack's Playwright (`scripts/atelier/atelier.js:21-25`), and from G5 it comes from `tools/atelier/package.json` (Constraints, Dev tools out of F-Droid's install).

### The atelier bridge

In the atelier build (`ATELIER_WEB=1`) the map exposes `window.__BATI__`:

```ts
type BatiBridge = {
  ready(): Promise<void>;                 // every image of the frame decoded
  state(): { scene: Scene; wave: WavePlan | null; quality: QualityLevel };
  advanceTime(ms: number): Promise<void>; // the only way time moves in the atelier
  setDay(day: number): void;
  setQuality(level: QualityLevel): void;
  show(layers: readonly LayerId[]): void;
  camera(): BridgeCamera | null;          // the mounted map's camera: the live window's wheel zoom and reframe
};
```

Playwright waits on `ready()`, never on a fixed pause. Overlays switch on from the URL: `?overlay=footprints,ranks,budget`.

The live audit window (G8L-31, `npm run atelier:live`, <http://127.0.0.1:8731/live>) mounts the same map under the same bridge on Metro's dev server: its own loop drives `advanceTime` in real time, and its knobs write in place into the objects the map reads (content configs, `motion.ts` looks, `rawColors`), never into a copy. `docs/architecture/engine/g8-look/tracks/g8l-31/report.md` lists them.

### Rules for the agent (`src/engine/CLAUDE.md`)

Claude Code loads a nested `CLAUDE.md` when it works in that folder; `AGENTS.md` alone would not load next to the root `CLAUDE.md`. A one-line `src/engine/AGENTS.md` says "See CLAUDE.md" for other tools.

1. Read `npm run engine -- schema <kind>` before writing a config; never guess a field.
2. Run `validate` and `budget` after every content change; fix the first error first.
3. A visual change is done only with its `png` (or `render`, `sheet`) capture looked at with Read, and `diff` clean or updated on purpose, with the reason in the commit.
4. Time and randomness only through `src/engine/core/time.ts` and `rng.ts`.
5. Performance claims come from the phone, never from the atelier.
6. Never `--no-verify`, `-n`, `SKIP=` or `core.hooksPath`; never weaken a hook, a coverage threshold, a Biome rule level or a knip ignore. Acceptance tests land in the task's first commit as `test.failing` that assert a value, and are all plain `test` before the merge.
7. Undo your own edit with Edit, never `git checkout --`, `git restore` or `git stash pop` (blocked by `.claude/hooks/guard-bash.sh`); a blocked command is never retried through a script, an alias or `bash -c`.
8. No `adb`, `maestro`, Gradle or `scripts/iso/perf.sh` in a task's session: the emulator belongs to the harness's device gate, the phone to Guillaume. What a session measures, it measures on rung 0 (`profile`, `budget`).
9. `rg -n` before `Read`; legacy files are read by line range, never whole.
10. Keep the `svgVariables` reload contract of `PlancheCarte.tsx`: it is the only way to re-decode an image.

### Preflight

The harness runs the preflight before a run (Running it, step 1). A session started by hand pastes the same checks first: the gstack check of `CLAUDE.md`, `node -v`, `git branch --show-current`, `git status --short`, `ls -d node_modules $(git rev-parse --git-path hooks/pre-commit) $(git rev-parse --git-path hooks/pre-push)` (a worktree has no `.git/hooks`), and stops if one fails. A gate already red before the first edit is a stop, never something to fix in passing; Appendix C0 is the exception, red gates are its input.

### Agent loop

1. While iterating: `npm run test:engine -- engine-` (patterns before any flag: `--testPathIgnorePatterns` swallows what follows it).
2. When a legacy file or a shared module is touched, add `iso- village- villager reduced-motion locale built language`.
3. Commit every green step, about one per service, under about 400 changed lines, in the foreground with a 600 000 ms timeout, never while a background job runs. When a hook rewrote files, `git add` them and commit again.
4. One heavy command at a time (full jest, `tsc`, `expo export`): pre-commit `tsc` is itself heavy.
5. The full suite with coverage is the harness's job (every 5 merges, Running it); a session runs the tests of its task and the fast gate.
6. No push, no branch change: the harness merges.
7. Read the task's notes in `docs/architecture/engine/notes/<id>.md` first: they say what failed before.

### Test layers

| Layer | Where | Holds |
| --- | --- | --- |
| Pure engine and rules | `__tests__/engine-*.test.ts`, `__tests__/village-engine-*.test.ts`, `@jest-environment node` | projection round trips, depth and merge, roads, A\*, the three actor systems, wave plans, growth reducer, budgets, monotonicity, determinism, the import graph |
| Content | same | every file valid, every asset present, the shadow spacing rule, locale keys, no content literal in engine code, generated indexes fresh |
| Render | jest + React Native Testing Library | the render audit, layer order, pools above veil, stable keys, no remount on a stage change, mount grows with the level, worklet directives, the hidden-work guards |
| Visual | `engine png` in Node, atelier + Playwright for exact pixels | captures per building × stage × light and per village level, looked at by the task and its auditor |
| Emulator | `.perf` build, `perf.sh` in emulator mode, run by the harness's device gate | regressions against the previous run, release-only crashes |
| Phone | `.perf` build, `scripts/iso/perf.sh`, when `REVIEW.md` asks | frame targets, open time, memory, at G5 and G8 |

### Development method: test-driven

The pure core is built test first (Guillaume, 2026-11-05): every function of `src/engine` and `src/village` takes data and returns data.

| Part | Method |
| --- | --- |
| `src/engine/**`, `src/village/**` | red, green, refactor: one failing test per behaviour, named by the behaviour, the least code to pass, then clean up |
| Content schemas | a fixture per rule: one valid file, one invalid per error, the message asserted |
| Render components | test right after, on structure |
| Visual result, device performance | not TDD: baseline captures looked at, phone measures |

Rules that keep it honest, from `AGENTS.md`: assert state, not navigation; test the path the app calls; never stub the rule under test; a type beats a test when two places must agree.

## Milestones

The plan is ten task groups, G0 to G9, run by the harness (Running it: the harness). A group is an order, not a gate: a task starts as soon as its own dependencies hold, so independent work of later groups runs in parallel. The planner turns each row below into tasks of one session each (about 400 changed lines at most), with their checks; `docs/architecture/engine/tasks.json` is that list.

There is no legacy constraint (Guillaume, 2026-11-07). No iso village has shipped (`INTEGRATION` is false in published builds before 3.0.0), so the old iso code is a source of ideas to read, never a reference to match, and it is deleted once the new engine draws the map. The only data to protect is what players have today: the journal and backups (Hard rules: Data safety, Village state on restore). Every feature of "Bati features the engine must carry" gets a task, but its rules, look and numbers may improve on today's.

Every code task opens with its acceptance tests as `test.failing(...)` (jest 30) that assert values (`expect(x).toEqual(...)`), never only "does not throw". It is done when the harness's own checks pass in its worktree, the independent auditor reports no MUST, and the fast gate holds after the merge (Running it).

G0 to G5 are done and G6 is under way (11 Nov 2026). The last three groups were rewritten in v2.4: each is one planning wave of about 15 to 25 tasks, in this order because each needs the one before: first the tools to see and measure and the fixes M5 asks for, then the look and the life built with those tools, then the clean-up and the merge.

| Group | Content | Done when |
| --- | --- | --- |
| G0 | Green gates | Appendix C0: the four CI commands exit 0 on the branch, no data or behaviour changed |
| G1 | Baseline and scaffolding | 10 captures of today's map to compare by eye (village levels 1, 3, 6, 9, 12 × day and night, today's local-build flags) and `ratchets.json` (Notes for G1); folders, `src/engine/CLAUDE.md` with the agent rules, `engineImports.grit` and the `engine-imports` test, the Biome override for `tools/`, `tsx`, the CLI skeleton (`schema`, `validate`), coverage keys at measured values; the Fairphone baseline (device task) |
| G2 | Core services | grid, projection, footprint, depth, rng, time, occupancy and A\* in `src/engine/core` and `src/engine/nav`, test first, against the contracts of Engine services and Core data model, with property tests (projection round trips, depth order valid for every overlapping pair, shortest paths, seeded determinism) |
| G3 | Content | zod schemas for every file; `tools/engine/convert.ts` writes `content/village/**` from today's constants; `BuildingData` absorbed field for field, positions in `hand.json`; the three generated indexes and their freshness test; each old constants file deleted in the task that moves its readers and writers (`integrate.py` and the Python scripts write `content/village/`); `validate` and `assets` clean; the content-literal test |
| G4 | Scene | `composeScene` for every entity kind with the tie-break of Ids; validity of every `behind` and `onTop` pair; poses and shadows; the monotonic property test; `scene`, `inspect` and `budget`; byte-identical JSON for the same input; `engine png` (Scene to PNG), the agents' eyes, as early as the first entity kind draws |
| G5 | Render | `components/village/engine` draws a `Scene` and replaces the old renderer on the dev route and in the atelier; the render audit and the hidden-work guards; the 13 `fill` sites gone with the old code; `window.__BATI__`, `render`, `sheet`, `diff`; the baselines re-captured and reviewed (visual tasks); rich measured on the Fairphone (device task) |
| G6 | Events, growth, roads and actors | `VillageEvent`, `src/village/growth.ts`, `useGrowth`, the three claim doors, the `amorce` rule; roads from `roads.json`; trades, inhabitants and animals as data; property tests over 1 000 seeds; the wave-length and replan fixes of Performance; today's growth tests rewritten against the new path |
| G7 | See, measure, fix | **The dev loop**: `profile` with its committed reference and `--without`, `film`, `check`, the `?hide=` switch of the dev route, the loop-budget test, `png` drawing the `WavePlan`. **The ladder**: the report `perf/M5-20261111/traces.md` (written 11 Nov) names the cost of the open (+846 ms) and of the pans (5 %) from the two M5 Perfetto traces; traces are too large for git and exist in the main checkout only, so a later one is read by the supervising session, never by a task; the fixes it names: for the open, ground and roads as raster tiles written at content build time (298 ms of the first frame is their vector raster); for the pans, the late first frames of a gesture, the one Fabric mount per pan frame, and a pan measure that tells a stuffed buffer queue from a slow frame; and the 611 ms of the JS thread during the open, to be looked at; the counter rung 0 lacked; every static ceiling re-based on measured values, and the decoded-MB ceiling; budgets at density 3.0; the emulator mode of `perf.sh` and its `perf-emulator` wrapper for the device gate. **The seams** (Content and config): placements out of `building.json` into `layout.json` with the no-coordinate test, `engine place`, the skirt (kind, kit `dressing.json`, cost row, drawn by `png` and the app), the `band` input with equal weights, the mount ceiling's `ponytail:` note. **The building schema**: defaults, the five typed fields, English values, points from the blockout export, the derived night painting. `new villager`. The clock-tied tests fixed at their source |
| G8 | Look and life | One effect format in place of `motion/`, `Magie`, `lights` and sheets; seats per wave; budgets per quality level in jest. The painted ground, forest, decor and world judged and made `production`; the night that keeps its blacks and its warm lights; the measurable rows of the style bible green on the level 1, 6 and 12 captures, day and night; the rubric scored on each. The quality setting ("rich, lite") in six locales with the initial level from the RAM class, and the measure that shows what each level changes; a level that changes nothing is removed. `rich` and `lite` on the emulator, then on the phone (device task): the M8 report, every target green or its fix planned |
| G9 | Finish | The old iso code and constants deleted (`rg` finds no reader), the POC flags removed or read once, the mock-ups out of `index.app.ts`, `assets --production` clean and the four painted groups production, `knip` clean; main brought in and CI's other commands green (`npx expo-doctor`, `npm run licenses:check`, the production audit, the Android lint when native files moved); this spec split in three files (the engine contract, the harness, the history) with every answered question folded in; `src/engine/CLAUDE.md` and the docs wiki updated; the add-a-building and add-a-villager proof below; then the merge to main, Guillaume's |

From G5 on, a later task whose `diff` exceeds 0.1 % of pixels with ΔE > 2 fails, unless it is a `visual` task that re-captures and passes its audit: `diff` catches what moved by accident. It does not say the map is beautiful; the Look gate does.

### Human and device work

Nothing human blocks the run except the final merge. Each item is a task in `tasks.json`:

| Item | Kind | Who | What it blocks |
| --- | --- | --- | --- |
| Look review of each visual task: its images under `docs/architecture/engine/review/<id>/`, listed in `REVIEW.md` | queue | Guillaume, whenever he wants | nothing: a `<id>: not ok, <reason>` line in `VALIDATIONS.md` becomes a fix task at the next periodic review |
| Baselines confirmed (G1), visual verdict (G5), look verdict at 8.5 (G8) | `human` | Guillaume writes `<id>: ok` in `VALIDATIONS.md`; before G8 the supervising session may pass G1 and G5 after an audit by fresh art agents, from G8 on only Guillaume (2026-11-17) | only the final merge |
| The emulator rung, every few merges | device gate | the harness itself; a red one is a line in `REVIEW.md` | nothing: it becomes a fix task |
| Fairphone: rich (G5, G8), lite on an entry-level phone (G8) | `perf` | Guillaume, or Claude with his phone plugged in: `REVIEW.md` names the commit to build (`npm run android:release`) and the command (`scripts/iso/perf.sh <serial> <milestone>`); `<id>: ok` is written by Guillaume or by the supervising session, and only when every failed target has its fix task; with no phone plugged in it is skipped, the run goes on and the measure is owed | only the final merge |
| The merge to main, then the player launch | `human` | Guillaume | the end of the plan |

### Flags and launch

- **No engine flag.** The iso map has one engine; `ENGINE_V2` is not created.
- **Launch.** The player launch is `INTEGRATION = true` in published builds, after the merge, with its own gate: `CRITERES-V1.md` criteria 1 to 11, the Look gate (Guillaume's approval on the phone, the rubric as advice, the painted ground, forest, decor and world production) and every phone target green.
- **Rollback.** The old Village scene stays in the app for the first release that turns `INTEGRATION` on, so that rollback is a patch release with the flag false and something to show. T45 round 2 (the old scene, its images and the flag removed) comes one release later, once no rollback was needed; after it, a problem is fixed forward.
- **One engine for every channel.** No flag reads `DISTRIBUTION`.

### Look work during the run

The look (paintings, palettes, effect presets, decor, captions) never freezes. Until G3 lands, look work goes into today's files and the G3 converter reads them; from G3 on, `content/village/` is the only source. Order, plan and road tests read no pixels, so look changes never break them. Guillaume picks which FIN items go before G5.

The proof of the whole design, in G9: a fresh agent adds a building (one folder of paintings from `integrate.py`, `new building`, a cell chosen from `engine place`, its `db/schema.ts` entries, six locale keys) and a villager (`new villager`), runs `check` on each, and nothing changes under `src/engine` or `components/village/engine`. It passes when `check` is green for both and the auditor's rubric score of the captures with the newcomer is not lower than without: "good by default" is a test, not a hope.

### Risks

| Risk | Guard |
| --- | --- |
| The verifier is weak, so the agents solve the wrong problem | checks written with the task, run by the harness itself; a test count that never drops; no `skip`, `only` or unexplained `biome-ignore`; an independent auditor per task; a full suite every 5 merges with a bisecting rewind |
| A visual break passes the tests | `png` captures looked at by every visual task and its auditor; from G5 the new engine's captures are the reference for `diff` |
| No browser where a session runs | `render`, `sheet` and `diff` exit 3 ("skipped: no browser"), never 0; a visual task cannot pass on a skipped capture |
| A feature quietly disappears with the old code | the feature tables are hard rules, each with a test; the plan auditor checks every row has a task |
| Player data damaged | the engine never writes the journal; Village state on restore with its test |
| Cold open grows (map ready 1 580 ms and a map delta of +846 ms at M5, against +150 ms) | the open budget in Performance; `profile` on every task, the emulator rung every few merges, the phone at G5 and G8 |
| The branch drifts from main (1 201 commits ahead and 85 behind on 11 Nov 2026) and the final merge fails gates the branch never ran | main brought in between two waves; CI's other commands run in G9 before the merge |
| A test tied to the hour or to the machine's load turns the full suite red and an innocent merge is blamed | the suite is run twice before a red counts, and at the last green commit before any rewind; a run never starts on a red suite |
| The look is judged against the engine's own earlier capture | the Look gate: measured rows, the rubric, Guillaume's eyes |
| React Compiler gives up on a file | `react-compiler-coverage` covers `components/` |
| A worklet calls a plain function and the release build crashes | worklet test, and a `.perf` build on the emulator rung every few merges |
| Parallel tasks collide | disjoint `writes`, exclusive tasks for shared config, merges one at a time with a rebase and a fast gate |
| The run loops or burns time on one task | 3 attempts then blocked, 2 audit rounds per attempt, a session timeout, the STOP file, `maxHours` |
| Coverage drops under 100 % of lines (CI gate) | tests land with the code; thresholds for new folders are ratchets |

### Open questions for Guillaume

- [x] Growth order: kept as built (tap Evolve, then site, reveal, one write of the claim at the end; a skip or an unmount finishes the growth and writes it, `src/village/growth.ts`).
- [ ] Three rows of the style bible's §13 contradict its earlier sections (shadows spotted black against the flat slate tone of §2; ink marks inside the ground against "never on the ground" of §1; a frame closed by content against the rays and edge mist of §5): Guillaume and the art direction settle each before G8 paints.
- [ ] Life at rest: the map freezes at least 60 s after the last touch (15 s at `lite`), up to the next wave border, and the style bible wants something always moving. Keep the freeze, or let one cheap loop (smoke, water) run while the tab is focused, if the emulator shows it costs nothing?
- [x] The least walk cycle worth painting: 8 poses a stride, front and back (2026-12-28, `gait.ts`).
- [ ] Which entry-level phone measures `lite`?
- [ ] Does the 4 walkers per wave cap stay at `rich` once the Fairphone measure is in?
- [ ] Does the "Villagers" setting (`stores/settings.ts`), which silences the chorus today, also hide the map's walkers?
- [ ] The smith's home: the forge (map) or the armory (chorus)?
- [x] Node budgets: 64 active and 68 mounted were the old engine's; G7 re-bases every ceiling on what this engine measures (Static budgets).
- [ ] A request to run the map at 60 Hz while only ambient life runs (Kotlin `setRequestedFrameRate`, an A/B on the Fairphone)?

## Running it: the harness

A deterministic loop, `tools/harness/run.mjs`, runs the plan to the end. It gives each task to a fresh Claude Code session in its own git worktree, checks the work itself, has an independent auditor read the diff, sends failures to a fixer, and merges green work into `feat/village-engine` one task at a time.

Why a script and not `/goal`: the `/goal` evaluator only reads the transcript and runs no command, and one session degrades over a run of hundreds of steps. What works for long runs is fresh sessions with a task list in JSON, a progress log and git; an outer loop; and a verifier "nearly perfect", run by the loop rather than claimed by the model ([Anthropic, long-running agents](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents); [Anthropic, a C compiler built by parallel agents](https://anthropic.com/engineering/building-c-compiler)). Agent teams are not used: they are experimental, cannot run headless, and do not resume ([agent teams](https://code.claude.com/docs/en/agent-teams.md)).

### How a run goes

1. **Preflight.** Node 24 or later, the main checkout on `feat/village-engine` and clean (except `VALIDATIONS.md` and `questions/`, which Guillaume may leave uncommitted), both hooks found with `git rev-parse --git-path`, `node_modules` present, `claude` installed, `SPEC.md` present, the atelier patched to read `ATELIER_BUILD`. A lock in `.harness/run.lock` keeps one run per checkout. `npm run harness probe` checks each configured model once with a tiny session.
2. **Plan, in waves.** The plan is built in five waves (`waves` in `config.json`): G0 to G4, then G5 and G6, then G7, G8 and G9 one at a time, so that each of the last three is small enough to be audited whole (the wave plans of 60 tasks failed their audit in 20 rounds, then in 12). Each wave is planned when the one before it is done or waiting on Guillaume, so its tasks are written against code that exists (the deletions of G9 are planned once the new engine is there to read). A planner session (Opus) amends the current list into this wave's tasks; the harness checks, before any audit, the JSON, the shape and the graph (every task reaches G0-01; no task of a later wave; in the last wave, exactly one final merge task holds every `human` and `perf` task in `hardDeps` and comes after every other task), and runs every `! rg` check on today's tree to refuse one that finds files its task and the tasks it depends on may not change. A plan auditor (Opus, read-only) then returns `blocking` and `minor` findings for this wave's groups. The wave is adopted when nothing is blocking; the minor findings go to `REVIEW.md`. Each round the planner amends its last proposal against every finding so far (`.harness/plan/findings.md`), so a fixed finding stays fixed. Up to 3 audited rounds, plus 3 mechanical refusals that do not count. After the third round without a clean audit, the last proposal that passes the mechanical checks is adopted anyway, its blocking findings written in `REVIEW.md` as left open (Guillaume, 2026-11-11: a plan that loops is worse than a plan with known findings; the task audits and the periodic review catch what the plan missed). A proposal that fails the mechanical checks is never adopted; `npm run harness plan -- --resume` continues from it. Tasks done or waiting are kept as they are. Run the first wave attended: `npm run harness plan`, read `tasks.json`, then start the run; later waves are planned by the run itself, and a wave that is not adopted (mechanical checks still failing) ends the run with that message.
3. **Pick.** A task is ready when its dependencies hold (a human or phone task that waits counts as held only for soft dependencies, unless it is a gate, `gate: true`, whose line must be written first) and its `writes` overlap neither a running task's nor those of a task that asked a question less than 10 minutes ago; a task touching any `package.json` or lockfile, `biome.json`, `knip.json`, `tsconfig.json` or `metro.config.js` runs alone. Up to `workers` tasks (4 since G8) run at once, and the machine's limit of two heavy commands holds per command instead: `tools/harness/bin` comes first on every harness process's PATH, and its `npx`, `npm` and `rtk` send jest, tsc and the test scripts through `scripts/iso/team/heavy.sh`, which waits for one of two machine-wide slots (a heavy command started inside one never waits on a second). A task's checks and the fast gate after a merge run without blocking the loop, so one worker's checks never hold up another's session, each in `../bati-harness/<id>` on branch `harness/<id>`, with the root and `tools/*` `node_modules` linked and its own `.cache/` (`ATELIER_BUILD`, `ENGINE_CACHE`) so builds and captures never mix.
4. **Work.** A lead session (Opus) runs test, implement, audit, fix with its subagents: engine-tester (Sonnet) writes the failing tests, engine-builder (Sonnet) makes them pass, engine-auditor (Opus) reviews. A Stop hook refuses to let the session end while the tree is dirty or the task's checks are red, four times at most. A lead that hits a decision the spec does not settle and cannot undo writes `questions/<id>.md` and ends `blocked`: the harness keeps the question, puts the task in `waiting-human` without charging an attempt, and runs it again once Guillaume answers. A session that stops short (a question, an attempt the audit or a check refused, a usage limit) leaves its changes as a patch in `.harness/wip/<id>.patch`, its question file apart; the task's next session starts with them staged and is told to continue, and when the patch no longer applies the worktree starts clean and the session is told to replay the kept commits (`refs/harness/wip/<id>`) (run 5 lost 5 h 40 of its first 9 hours to sessions started again from nothing).
5. **Verify.** The harness runs its own checks (next table). An audit session (Opus, fresh, read-only) returns a JSON verdict with MUST and SHOULD findings; for a `visual` task it also opens each capture, scores it on the rubric and checks the measurable rows of the style bible (Look gate), and a row made worse or motion shown by one still frame is a MUST. Red checks and MUST findings go to a fix session (Opus since 2026-11-23), then verify and audit again, one round at most, and a task gets three attempts (Fable's review of G8: second Sonnet rounds passed once in three, fresh Opus attempts passed their first audit three times in three); after a fix the checks that were red run first, and the rest only once they pass (the failures say what was not rerun). The MUST findings still open when the attempt fails go into the task's notes, for the next attempt.
6. **Merge.** The task's own commits are replayed on the branch (`git rebase --onto <branch> <base>`) and fast-forwarded into it, then the fast gate runs on the branch. Red means the merge is undone and the attempt counts; a rebase conflict or a dependency sent back by a rewind meanwhile retries for free (twice at most for conflicts). After 3 attempts the task is blocked and the run goes on without it; its notes say why. A merge that changes a `tools/*/package-lock.json` runs `npm ci` there.
7. **Full suite.** The whole suite runs with coverage at the start, right after G0-01 and before the run ends, so at the end of each wave (`fullSuiteEvery` 99, Guillaume, 2026-11-19). The start skips it when the only files changed since the last recorded green commit (`.harness/last-green`) are the queue files the harness commits itself, so a restart after a stop costs nothing, and a merge of main or a code commit is checked whole. A red suite counts only when it is red twice at the same commit; red then green is logged as a flaky test in `REVIEW.md` and the run goes on. Once G0-01 is done a run never starts on a red suite: it halts at once and names the gate log (three runs used to work for over an hour on a red base before halting). If it is red after merges, the harness first runs it at the last green commit: red there too means the machine or the clock, not a merge, and the run halts with nothing rewound. Otherwise it finds the first merge after which it went red, rewinds the branch to just before it, sends that task back with the red log and one more attempt, and re-queues the later ones without charging them. If it was never green once G0-01 is done, the run halts and says so.
8. **Review.** Every 8 merges a reviewer session (Opus, read-only) looks for what task audits miss (duplication, drift from the architecture, a requirement no task covers, slow tests, stale docs, `not ok` lines in `VALIDATIONS.md`) and adds up to 3 tasks.
9. **End.** The run stops when nothing can start: everything done, waiting for Guillaume, or blocked. `.harness/STATUS.md` shows the board; `docs/architecture/engine/PROGRESS.md` logs every event; every reset of the main checkout keeps `tasks.json`, `PROGRESS.md`, `REVIEW.md`, `VALIDATIONS.md`, `notes/` and `questions/`. A run ends with one line, `HARNESS_END {"code", "reason", "next"}`, and that exit code, so whoever restarts it knows what to do without reading logs: 0 finished, 10 waiting for Guillaume (or a wave not adopted), 11 halted on a red gate, 12 blocked tasks, 13 stopped on request; 1 is a crash, 2 a refused start. `npm run harness status` prints the board and, during a run, only reads it.

### What the harness checks itself

A session's report is never proof. Before any merge, in the task's worktree:

| Check | Fails when |
| --- | --- |
| Clean tree | anything is left uncommitted |
| Scope | a changed path matches none of the task's `writes` or `retires` (its `questions/<id>.md` and `review/<id>/` are always allowed), nor an exact path the task declared in `review/<id>/extra-writes.md` (`- \`path\`: why`; accepted only under `extraWritable` in config.json, outside the denylist of owner files and outside the `writes` of every other unfinished task, each reason judged by the auditor; Guillaume, 2026-11-23, after G8-04 and G8-09 lost about 18 h of sessions to "may I also write X"). Existing `__tests__/engine-*` tests and `__tests__/fixtures/engine/**` are shared (`sharedTests`, `sharedFixtures`): a task may update an assertion there that its own behaviour change makes outdated (a new CLI command in an expected list, a new schema kind, a new field), and the auditor is shown each such file and treats a loosened or needless change as a MUST; a new test file still needs `writes` |
| Tests kept | a test file outside the task's `retires` has fewer `it(` or `test(` (with `.each` and `.failing`) than at the task's start, or a retired file still exists |
| No shortcut | a `test.failing` left in a changed test file, an added `skip`, `only`, `xit` or `xdescribe`, a `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, or a `biome-ignore` without its reason, in code files (prose may quote these words) |
| The task's checks | any command of `checks` exits non-zero |
| Fast gate | `npx biome ci --error-on-warnings .`, `npx tsc --noEmit --incremental false --project tsconfig.json` (no shared build-info file between workers), `node tools/harness/coverage-changed.mjs feat/village-engine` (the suites related to the files the task changed, `--findRelatedTests`, with the engine files among them held to their folder's 100 % metrics; a changed engine file no suite reaches fails), `npm run -s deadcode` |
| After the merge | the fast gate again on the branch; the full suite as in step 7 |
| Device gate (the emulator rung) | every `deviceGate.every` merges, the commands of `deviceGate.commands` (a `.perf` build on one AVD, `perf.sh` in emulator mode, the comparison with the run before). Off until G7 writes those commands. A red one never rewinds a merge, an emulator is too noisy for that: it is a line in `REVIEW.md` and a fix task of the next wave |

### Roles and models

| Role | Model | Session | Writes |
| --- | --- | --- | --- |
| Planner | Opus | once per plan, in the main checkout | only `.harness/plan/tasks.proposed.json` |
| Plan auditor | Opus | read-only | nothing |
| Lead | Opus | one per task attempt, in the task's worktree | the task's `writes` |
| engine-tester | Sonnet | subagent of the lead | tests and throwing stubs |
| engine-builder | Sonnet | subagent of the lead | the task's source paths, never tests |
| engine-auditor | Opus | subagent of the lead | nothing |
| Auditor | Opus | separate, read-only, JSON verdict | nothing |
| Fixer | Sonnet | separate, after a red check or a MUST | the task's `writes` |
| Reviewer | Opus | every 8 merges, read-only | nothing; proposes tasks |

Models are set in `tools/harness/config.json` and `agents.json`; `.harness/config.local.json` overrides any key for one machine. The names are Claude Code aliases: through a gateway (Synthetic, OpenRouter), they resolve to whatever the gateway maps them to, and auto mode may not be available; then set `permissionMode` to `acceptEdits` with an `allowedTools` list, or run in a container with `bypassPermissions`, and add the gateway's limit message to `limitPatterns`. `npm run harness probe` tells before the night.

### Guard rails

- **Guard hook** (`tools/harness/guard.mjs`, harness sessions only): no edit to `SPEC.md`, `VALIDATIONS.md`, `tasks.json`, `PROGRESS.md`, `REVIEW.md`, `notes/`, `tools/harness/`, `.claude/`, `.git/`, `.github/` or `.pre-commit-config.yaml`; no write outside the worktree; no `git push`, `rebase`, `merge`, `reset`, `switch`, `worktree` or branch checkout; no `--no-verify`, `-n`, `SKIP=` or `core.hooksPath`; no `pkill`, `killall`, `kill -9`; no `adb`, Maestro, Gradle or running `perf.sh`; no `git -C` or path into another checkout; no publish. Quoted strings and heredocs (a commit message) are not matched. Read-only roles cannot edit or redirect output into a file. The repo's own `guard-bash.sh` still applies.
- **Stop gate** (`tools/harness/stop-gate.mjs`): a lead or fixer cannot end with uncommitted work, red task checks or a red fast-gate command, unless it ends on a question (final status `blocked` with its `questions/<id>.md`). It runs the fast checks first and the related suites last. The harness still reruns every check itself: a record written from inside the session could be forged (Fable's audit, 2026-11-23). A session stopped at its time limit has its work committed as `wip(<id>)` by the harness, never discarded.
- **Permissions.** Sessions run in auto mode with `--permission-prompts none`: a classifier reviews each action and nothing waits for an answer. `bypassPermissions` is only for a container or VM.
- **Limits.** A usage or rate limit makes the session wait 15, 30, 60 then 120 minutes and retry, without counting an attempt. A session ends after 180 minutes (120 until 2026-11-20: G7-24 and G8-02 hit it once the heavy commands queued). `touch .harness/STOP` stops the run after the merges in flight; `maxHours` bounds it.
- **Output.** Commands print their tail only; full logs go to `.harness/logs/<task>/<attempt>-<role>.jsonl` and one `.harness/logs/gate-<time>.log` per gate. A crash or Ctrl+C stops the sessions in flight; the next start removes stale worktrees and starts their tasks again.

### Files

| Path | Owner | Holds |
| --- | --- | --- |
| `tools/harness/run.mjs`, `lib.mjs` | Guillaume | the loop |
| `tools/harness/guard.mjs`, `stop-gate.mjs`, `settings.json` | Guillaume | the hooks, passed to harness sessions with `--settings` |
| `tools/harness/agents.json` | Guillaume | the three subagents, passed with `--agents` |
| `tools/harness/prompts/*.md`, `schemas/*.json` | Guillaume | lead, audit, fix, plan, plan-audit and review prompts; the JSON verdict schemas; `supervise.md`, the runbook of the session that keeps a run going |
| `tools/harness/checks/json-unchanged.mjs` | Guillaume | the "same data" check of Appendix C0 |
| `docs/architecture/engine/tasks.json` | the harness | the plan; sessions never edit it |
| `docs/architecture/engine/PROGRESS.md`, `REVIEW.md`, `notes/<id>.md` | the harness | the event log, Guillaume's review queue, what failed per task |
| `docs/architecture/engine/questions/<id>.md` | sessions | a decision the spec does not settle, with the default applied |
| `docs/architecture/engine/VALIDATIONS.md` | Guillaume only, written in the main checkout and left uncommitted (the harness commits it) | `<id>: ok` lines, and `<id>: not ok, <reason>` |
| `.harness/` | the harness, out of git | logs, worktree state, `STATUS.md`, `STOP`, `config.local.json` |

### Launch

1. Commit this spec as `docs/architecture/engine/SPEC.md`, the kit under `tools/harness/`, the seed `docs/architecture/engine/tasks.json` (G0-01 only, not yet planned) and an empty `VALIDATIONS.md`, on `feat/village-engine`.
2. Add `"harness": "node tools/harness/run.mjs"` to `package.json`, and apply `tools/harness/patches/atelier-build-dir.md` (one line in `scripts/atelier/atelier.js`), then its dry run: a capture from a worktree must work.
3. Check one capture's size: `node scripts/atelier/atelier.js render --tier 12 --light nuit --out /tmp/bati-size`, then `ls -l /tmp/bati-size`. Over 2 048 KB, decide the baseline format first.
4. `npm run harness probe`: every model answers, with the permission mode set.
5. `npm run harness plan`, attended (if it ends not adopted, `npm run harness plan -- --resume`): read `tasks.json` and `REVIEW.md`, change what you disagree with by editing SPEC.md and planning again.
6. In `tmux`, from the main checkout: `npm run harness`; or let a Claude Code session keep it going (Supervising a run). Keep your own edits in another worktree: the harness owns the main checkout during the run.
7. Look at `.harness/STATUS.md` and `REVIEW.md` when you want. Answer with lines in `VALIDATIONS.md` (and in `questions/<id>.md` for a question), left uncommitted in the main checkout; the running harness picks them up, or run `npm run harness` again after a stop.

### Supervising a run

A run is kept going by a Claude Code session with a goal: it starts `npm run harness`, and restarts it after each stop. Its rules are `tools/harness/prompts/supervise.md`. Since 2026-11-11 it runs **without waiting for Guillaume**: it decides by audit, retries, and fixes what stops the run.

- **It reads the exit code** (step 9) and acts: a red gate is fixed at its source, a blocked task is repaired in `tasks.json` or parked after two repairs, a harness bug is fixed between two runs, a plan adopted with findings left open (after three rounds) has each finding judged and the real ones fixed in `tasks.json`.
- **It decides by audit, never alone.** A waiting item is judged by a neutral judge: one fresh subagent that did not build the thing, has no stake in the answer and receives only the evidence. It recommends an option on a question the spec does not settle, and scores a look verdict with the rubric and the style bible's §13 (the art agents may be the judges, they are not required). A phone measure is taken when the phone is plugged in and skipped when it is not: the run goes on and the measure is owed. Every decision is written in `docs/architecture/engine/questions/DECISIONS.md` with what each auditor said and how to undo it, and answered in `VALIDATIONS.md` with "(decided by audit)". What is left for Guillaume (a phone measure skipped, a look accepted below 8.5 after three rounds, a parked task) is an `owed:` line there.
- **It commits as it goes.** Each fix, each repaired task, each decision is its own small signed commit on `feat/village-engine` as soon as it is checked, so the branch's log is the record of the run; nothing is batched, amended or squashed, and nothing is pushed unless Guillaume asks.
- **Three things stay Guillaume's**, because they cannot be taken back: the final merge to main and anything pushed or published; player data, licences, the privacy policy and the release keystore; the player launch. So a `human` or `perf` task of this spec is a gate the supervisor may pass by audit, except the final merge and, since 2026-11-17, every look verdict from G8 on and every question about the look, the layout or the content, which wait for Guillaume (`supervise.md`).
- **One halt is not worked around:** a branch whose full suite stays red after three different fixes. The supervisor reverts its fixes, writes what it learned, and stops.
- **`REVIEW.md` holds one open line per waiting item**; the harness ticks a line when `VALIDATIONS.md` answers it.
- **At each stop** it turns the device gate on once its script exists, makes sure every failed device or phone target has its fix task, brings main into the branch when main moved (in a worktree, the CI commands green before the branch moves), and folds the decisions taken into this spec (`questions/SPEC-patch-<date>.md`; a change of goal or of a hard rule is left to Guillaume).

### Appendix C0: green gates

**Why.** C1 stopped at its baseline on 6 Nov 2026: `feat/village-engine` was red before any edit. CI runs only on pull requests and on main, so the iso branch never ran it, and main's CI would refuse the merge the same way. Measured on `47c137a` with Biome 2.6.4: 107 format errors (105 machine-written JSON under `scripts/iso/blockouts/`, `scripts/bld/` and `docs/designs/`, plus `constants/isoOrdre.json`, `constants/isoLisiere.json`, `__tests__/iso-bld-tap-stade.test.ts` and `scripts/layout/chemins.ts`); lint errors in `scripts/growth/*.html`, `scripts/traces/page.html` and `scripts/layout/chemins.*`; 14 `noExcessiveCognitiveComplexity` warnings and a few test warnings; `scripts/provenance.json` over Biome's 1 MiB limit. knip reported 7 unused files under `scripts/atelier/web/` on Guillaume's machine; not reproduced here, since `knip.json` excludes that folder from `project`.

**Decisions (Guillaume, 6 Nov 2026).**

1. Machine-written JSON is formatted by Biome, once, with `npx biome format --write` on each reported file. The 76 scripts that write JSON stay as they are: the pre-commit hook already runs `biome check --write` on staged JSON, so a regenerated file is formatted when it is committed. From here on, "each file in its writer's format" (G3) means Biome's format.
2. In `components/village/iso/**`, each complexity warning gets `// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: legacy, replaced in G4 to G6`, with no code change.
3. Defaults, recorded in `docs/architecture/engine/questions/G0-01.md`: any other warning or HTML lint error is fixed when the fix cannot change behaviour (a hook order, an `alt` text, a missing `expect`), otherwise it gets a `biome-ignore` with its reason; `files.maxSize` in `biome.json` goes to 2 MiB so `scripts/provenance.json` stays checked; knip is fixed by an `entry` once `npx knip --reporter json` shows why, never by an ignore or a deleted file.

**Start.** Before any fix, run `node scripts/atelier/atelier.js check --tier 12 --out .cache/engine-atelier` (no `--no-build`: the build must be this worktree's) and record its GATE lines in `docs/architecture/engine/questions/G0-01.md`.

**Writes and proof.** The task G0-01 of `tasks.json` holds both: its `writes` are the reported paths, `biome.json` (`files.maxSize` only) and `knip.json` (`entry` only); its `checks` are the four CI commands, `node tools/harness/checks/json-unchanged.mjs` (every reformatted JSON holds the same data) and `npx jest iso- village- villager reduced-motion locale built language`. The atelier `check` must print the same GATE lines as at the start, and every added `biome-ignore` carries its reason (the harness rejects one without).

### Notes for G1: baselines, ratchets, import guard

**Baselines.** Before any engine code: `node scripts/atelier/atelier.js render --tier N --light L --out docs/architecture/engine/baselines` (with `--no-build` after the first, in the same worktree) for N in 1 3 6 9 12 and L in jour nuit; rename each to `level-N-day.png` (jour) or `level-N-night.png` (nuit). Each must be at most 2 048 KB, the large-file hook's limit: measure with `ls -l` before committing; if one is over, stop with the ten sizes in `docs/architecture/engine/questions/<id>.md` and never re-encode, crop or scale on your own. Look at each image and describe it in one line in `docs/architecture/engine/baselines/README.md`. If the atelier fails for want of Playwright or Chromium, the task cannot pass (exit 3 is not 0).

**Ratchets.** `docs/architecture/engine/ratchets.json` holds `{ "views", "svg", "images" }` at village level 12, night (the worst), and `sourceMegapixels`. The counts come from a new `__tests__/engine-ratchets.test.tsx` (default environment): it mounts `IsoVillage` as `__tests__/iso-perf-compteur.test.tsx:1-100` does (its mocks, every building at level 30, `tier={12}`, `lumiere="nuit"`, `Date.now` pinned to 2 Nov 2026 12:00), counts with the same walk (`views` is its `noeuds`), writes the counts to `.cache/engine-ratchets.json` and asserts each one ≤ `ratchets.json`; the agent fills `ratchets.json` from that file once, before any engine module exists. `sourceMegapixels` is the `pixelsUniques` of the `check-<v>.json` that `node scripts/atelier/atelier.js check --tier 12 --out .cache/engine-atelier` writes, divided by 1e6 (distinct files); that command's exit code and `GATE` lines go into `docs/architecture/engine/baselines/README.md` as they are, never fixed. Decoded MB is a device measure (a `perf` task of G5).

**Import guard.** `__tests__/engine-imports.test.ts` walks the import graph (Import rules) and also proves the GritQL rule: it copies `__tests__/fixtures/engine/bad-import.ts.txt` to `<os.tmpdir()>/<run>/src/engine/core/bad-import.ts`, runs `node_modules/.bin/biome lint` on that path from the repo root and asserts exit 1 with the plugin's message; a clean file at the same place exits 0. Measured with Biome 2.6.4: `--stdin-file-path` shows no plugin diagnostic and exits 1 even on a clean file, and a path under `node_modules/` is ignored; a `.txt` fixture is skipped by `biome ci .`, `tsc` and knip. A regex in the `.grit` file uses `(?:…)` groups: a capture group makes Biome report the plugin as errored, at info level, and let the import through.

## Audit log

Each reviewer read the whole spec and the repo at `feat/village-iso`, read-only, and wrote findings with a severity and a fix. The earlier versions stay in the document's history.

| Round | Reviewer | Version read | Found | What changed |
| --- | --- | --- | --- | --- |
| 1 | Game engine architect | v0.1 | 6 blockers, about 30 findings | explicit `SceneInput` and `WaveInput` (light, layers, drawn levels, growth, start cells); a growth reducer in `src/village/growth.ts` with today's order; acceptance tests as `test.failing`; legacy adapters so M4 does not need M5 to M7; two order tests (legacy exactly, then validity); a node runtime path (jest `engine-node`, tsx, schemas under `tools/`, no Expo imports in `src/`); Entity gained `owner`, `onTop`, `slot`, `rankRule`, `blocks`; an id grammar with no index; corrected layers (pools above the veil, water veils, actors' shadows); planners ported as they are, three actor systems; roads corrected (bridges are water pieces, `high_road` is a building, camp rule, edge rank); `places.json` and a no-literal test; "mount only what shows" restored; claim keys corrected; cuts: baking, Hermes VM build, audio service, MCP |
| 1 | React Native performance engineer | v0.2 draft | 4 blockers, 31 findings | decode size rule restored (computed size, never the asset's: the 124 MB bug); mount on reveal, never unmount; live versus open quality levers (no automatic re-decode); two node counts (active by level, mounted ≤ 68); a refresh-aware monitor that skips the opening, growth and re-decodes; the stored level made device-local on restore; a render-cost table with a render audit; new budgets (decode pairs, opacity, Svg area, commit-path props, commits per wave, eager KB); hidden-work guards; phone-measured targets from M0 ("map ready", not `am start`); an open-time budget and lazy generated modules; the perf report template; Rust only through uniffi, none expected |
| 2 | Agent workflow lead | v0.2b | 6 blockers, 14 major, 10 minor | work on `feat/village-engine`, never main; a Preflight (gstack, Node, hooks, baseline gates); CI's exact commands as gates; exit items with proof commands; M1 leaves legacy untouched, with equivalence tests and both legacy generators reproduced; coverage keys for new folders; Human gates with `GOAL-STOP` and `VALIDATIONS.md`; `ratchets.json` at M0; inhabitants through the adapter in M3; `test.failing` asserting values and counted; reverse adapter deep-equal per file; Node 24 or later; docblock tests instead of jest projects and an import-graph test; an Agent loop with commit cadence; guard-hook rules; DCO sign-off; baselines ≤ 2 MB; 15 chunks, `PROGRESS.md`, Appendix C1, the C1 `/goal` and a template; a glossary; corrected paths; `src/engine/CLAUDE.md`; `ENGINE_V2` defined |
| 2 | Bati product and data safety | v0.3 | 3 blockers, 9 major, 2 minor | five visual stages, legendary and mythic paintings kept (the "waouh"), captions by visual stage; `BuildingData` absorbed field for field with `hand.json`; the flag matrix, the player launch gate, M8 split into M8a and M8b, rollback by `ENGINE_V2`; falling input as a plain swap; claim keys max-merged on restore, quality level stamped with the device; one announcement whenever no moment plays, a screen reader counts as reduced motion; two lanes (behaviour freezes per system, look never); no blockout in production, shipped bytes and APK delta reported; provenance and licence allow-list checked; real copy keys and a Copy table; Playwright outside the root lockfile; scaffolders, `assets --production`, `life`; 14 reserved fields for seasons, events, earned objects, biomes, visits |
| 3 | Fresh consistency reviewer | v0.4 | 15 must-fix, 27 should-fix | the C1 `/goal` stop and done rules (a waiting-human stop pastes the final checks first, Turn 1 stops count, turn 50 is in the stop rule); both full runs in the background; no exit code read through `tail`; the scope fence anchored and narrowed (never `SPEC.md` or `VALIDATIONS.md`); an Order for C1 with throwing stubs so `tsc` passes; the import guard proven on a temp copy (Biome 2.6.4's `--stdin-file-path` shows no plugin diagnostic, measured here); atelier output under `node_modules/.cache`; a stop on an oversize baseline; ratchets counted by a new `engine-ratchets` test; equivalence pairs named per M1 module (`tuileDe`, not `carteDepuisEcran`; the legacy tie-break passed in); zod only with its first importer, a CLI without `console`; Playwright in `tools/atelier/` everywhere; stale audio, tier, Hermes bench and `AGENTS.md` mentions removed; claims written at the end of the growth through an `onClaim` prop; later appendices in their own files; C15 split into M8a and M8b; counts corrected (18 painted buildings, 13 `fill` sites) |
| 4 | Fresh harness reviewer | v2.0 draft and the harness kit | 11 must-fix, 12 should-fix | rebase only the task's own commits after a rewind; the red log kept for the culprit; `VALIDATIONS.md`, `questions/`, notes and the log kept across every reset and committed by the harness; `retires` for deleted tests, counted per file; phone measures run by Guillaume; G0-01 checks the full suite, the suite runs after G0-01 and at the end, a run halts if it is never green; one atelier build and `.cache/` per worktree (patch and dry run); questions kept and answered without charging an attempt; backup changes allowed where the spec requires them; plan adopted on no blocking finding, planned attended first, `probe`; guard and stop gate rooted at the worktree, quoted text ignored, `git -C` blocked; run lock and child cleanup; 2 workers, `tsc --incremental false` |
| 5 | Plan runs (Opus plan auditor, 20 rounds) | harness v2.0 to v2.2 on the real repo | a plan of G0 to G8 never adopted | `--resume` honoured and every finding kept (the planner amends its proposal), one final merge checked by the harness, planning in three waves, `! rg` checks run on today's tree before any audit, shape errors cost no round, shared engine tests, `--audit-first` for a plan fixed by hand; decided: the farmer's home is the farm, CC BY-SA extended to `content/village/` |
| 6 | Audit of v2.3 against the repo, the M5 report and the five goals (Claude, 11 Nov 2026) | v2.3, G0 to G5 done, G6 half done | two phone targets failing with no fix task; static ceilings 50 times above the real values; targets pinned to a G1 baseline that does not exist; an accepted baseline that breaks the style bible; positions inside building definitions; "easy" defined as "no engine code" rather than "good by default"; three runs started on a red suite; 14 run starts in 5 days with exit codes that said nothing | v2.4: five goals with their proofs; the perf ladder and a rule that a failed target is a task; absolute targets and re-based ceilings; the automatic quality monitor out of v1; six seams (placement in the map, the skirt, axes that compose with a derived night, life by band, `engine place`, the written ceiling); the smallest valid building; one door for a new villager; the dev loop (`profile`, `film`, `check`); the Look gate; G7, G8, G9 rewritten as three small waves; rollback keeps the old scene one release; picking's 48 dp rule; the harness: no start on red, a guarded rewind, exit codes, a device gate, a supervisor runbook, a queue that closes its lines |

### Sources

- [Game Programming Patterns, Update Method](https://gameprogrammingpatterns.com/update-method.html), Robert Nystrom
- [Fix your timestep](https://gafferongames.com/post/fix_your_timestep/), Glenn Fiedler
- [Why isn't Godot an ECS-based game engine?](https://godotengine.org/article/why-isnt-godot-ecs-based-game-engine/), February 2021
- [Isometric Blocks](https://shaunlebron.github.io/IsometricBlocks), Shaun Lebron
- [Creating isometric worlds: a primer](https://gamedevelopment.tutsplus.com/tutorials/creating-isometric-worlds-a-primer-for-game-developers--gamedev-6511), Envato Tuts+
- [Data driven design](https://manabreak.github.io/devlog/satos/3d/2019/09/28/data-driven-design.html), Manabreak
- [Reanimated, performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance), Software Mansion
- [Margelo × Discord, New Architecture performance](https://margelo.com/blog/margelo-discord-react-native-performance/llms.txt), April 2026
- [drei PerformanceMonitor](https://drei.docs.pmnd.rs/performances/performance-monitor)
- [GameDevBench](https://www.emergentmind.com/papers/2602.11103), February 2026
- [Defold, AI agents](https://defold.com/manuals/ai-agents)
- [Keep Claude working toward a goal](https://code.claude.com/docs/en/goal.md), Claude Code docs
- [Effective harnesses for long-running agents](https://anthropic.com/engineering/effective-harnesses-for-long-running-agents), Anthropic
- [Building a C compiler with a team of parallel Claudes](https://anthropic.com/engineering/building-c-compiler), Anthropic, February 2026
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless.md), [Agent teams](https://code.claude.com/docs/en/agent-teams.md), [Hooks](https://code.claude.com/docs/en/hooks.md), [Permission modes](https://code.claude.com/docs/en/permission-modes.md), Claude Code docs
- Repo `Guiforge/bati`, branch `feat/village-iso`, commit `47c137a`
