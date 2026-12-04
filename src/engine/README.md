# The village engine

The isometric village of the Village tab: pure data in, a scene and a wave plan out, drawn by a thin
React Native layer. It changes on its own rhythm, apart from app releases, so it is kept close to a
library: its own folders, its own import rules, its own test run. Spec: `docs/architecture/engine/SPEC.md`. Guardian painting recipe: `docs/architecture/engine/guardian-recipe.md`.

## The five folders

| Folder | What it holds |
| --- | --- |
| `src/engine/` | the pure engine: projection, scene composition, behaviour, lighting, budget |
| `src/village/` | the village rules on top of it: growth, state, light, tab layout, crest |
| `components/village/engine/` | the render layer (React Native, Reanimated) that draws a scene |
| `tools/engine/` | the CLI (`npm run engine -- <command>`), schemas and the content generator |
| `content/village/` | the content: buildings, map, art, and the generated index (never edited by hand) |

What may import what is the table in `src/engine/CLAUDE.md` (Import rules), enforced by
`.biome/plugins/engineImports.grit` and `__tests__/engine-imports.test.ts`.

## Validate and test

- Content: `npm run engine -- validate`, then `npm run engine -- budget`; `profile` for step times
  and counters against `docs/architecture/engine/profile.json`.
- Tests: `npm run test:engine` (`jest.engine.config.js`). One suite:
  `npm run test:engine -- engine-png`. `npm test` is the app's run and does not see these suites;
  `npm run test:all` runs both.
- A suite is the engine's by its name: `__tests__/engine-*` or `__tests__/village-engine-*`. A suite
  that tests code in one of the folders above is named so, or its coverage lands in the wrong run.
- Coverage: `npm run test:engine -- --coverage` holds `src/engine/`, `src/village/` and
  `tools/engine/` to their thresholds in `jest.engine.config.js`.
- CI runs this when a pull request or a push to main touches an engine path (the list is in
  `.github/workflows/ci.yml`), once a week on main, and by hand (`gh workflow run CI`); a dependency
  bump alone does not start it, the weekly run is its net: 6 jest shards (`engine-shard`, each with its threshold check off, coverage
  as JSON), then the `engine` job merges them and holds the sum to the thresholds of
  `jest.engine.config.js` (`tools/engine-coverage-check.js`). Locally it is one run with the thresholds on.
  The default `testTimeout` is 30 s; an explicit longer one multiplies `CI_TIMEOUT_FACTOR`
  (`__tests__/helpers/ciTimeout.ts`, 4 on CI).
