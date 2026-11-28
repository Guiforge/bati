# Engine progress
chunk: C1 (M0, M1)        state: blocked
start: 11beac93f86c48ec8e6c92502bceb5b9d7e1828d   last green: none   turn: 1/50
node: v26.13.0            gstack: /home/guiforge/.claude/skills/gstack

Preflight: branch feat/village-engine, tree clean, node_modules present. This is a git
worktree, so `.git` is a file: the hooks are in the common dir
(`git rev-parse --git-path hooks` = /home/guiforge/Documents/code/bati/.git/hooks), and
pre-commit and pre-push are both there and executable.

## Baseline (untouched tree, 11beac93f)
| gate | result |
| --- | --- |
| npx biome ci --error-on-warnings . | exit 1: 97 errors, all `format` (41 scripts/iso/blockouts/bld/pilote/*.json, 21 scripts/bld/final, 3 scripts/bld/concepts, 33 docs/designs/village*/**, constants/isoOrdre.json, __tests__/iso-bld-tap-stade.test.ts); 19 warnings (29 useTestHooksInOrder, 4 useTestHooksOnTop, 12 noExcessiveCognitiveComplexity, 3 noConditionalExpect, 2 useExpect, 1 useExhaustiveDependencies, 1 unused suppression in components/village/iso/IsoVillage.tsx; info-level included in the counts) |
| npx tsc --noEmit --project tsconfig.json | exit 0 |
| npm test -- --coverage | not run: two gates were already red, which is a stop |
| npm run deadcode | exit 1: 7 unused files in scripts/atelier/web/ (_layout.tsx, db-client-stub.ts, index.tsx, scopeSvgIds.ts, svg-stub.tsx, tamagui-animations-stub.ts, widget-stub.ts) |

## Exit items
| id | done | item | proof command | last result | by |
| --- | --- | --- | --- | --- | --- |
| C1-01 | [ ] | preflight and baseline gates recorded | this section | recorded, 2 gates red | agent |
| C1-02 | [ ] | 10 baselines committed | ls docs/architecture/engine/baselines \| wc -l | not started | agent |
| C1-03 | [ ] | ratchets.json committed | npx jest engine-ratchets | not started | agent |
| C1-04 | [ ] | src/engine/CLAUDE.md with the agent rules and the flag matrix | cat | not started | agent |
| C1-05 | [ ] | import guard | npx jest engine-imports | not started | agent |
| C1-06 | [ ] | CLI skeleton | npm run -s engine -- schema --json / validate --json / nosuch --json | not started | agent |
| C1-07 | [ ] | grid, projection, footprint, depth, rng, time, occupancy, A* | npx jest engine- | not started | agent |
| C1-08 | [ ] | rng.ts reproduces hasard and graine bit for bit | named tests | not started | agent |
| C1-09 | [ ] | no test.failing left | rg -l '(test\|it)\.failing' __tests__ -g '*engine-*' \| wc -l | not started | agent |
| C1-10 | [ ] | repo gates | the four CI commands | biome and deadcode red on the untouched tree | agent |
| C1-H1 | [ ] | baselines confirmed | look at docs/architecture/engine/baselines | pending | HUMAN |
| C1-H2 | [ ] | Fairphone baseline with scripts/iso/perf.sh | perf.sh | pending | HUMAN |

## Acceptance tests (opened at <sha>)
none yet

## Baselines
none yet

## Next step
Wait for Guillaume to answer the question below, then rerun the four gates and start Order step 2 (baselines).

## Questions for Guillaume
- [ ] `feat/village-engine` at 11beac93f is red on `biome ci --error-on-warnings .` (97 format errors in art JSON, docs, `constants/isoOrdre.json` and one test, plus warnings) and on `npm run deadcode` (`scripts/atelier/web/*` unused). Every fix is outside C1's writes allowed. Either fix it on the branch yourself (for example `npx biome format --write` on those paths, the test-hook order, and a knip entry for `scripts/atelier/web/`), or write down that these reds are the accepted baseline and that C1 is judged on not adding any. (blocks: C1-01, C1-10, everything after)

## Log
(this commit) PROGRESS.md: preflight ok, baseline biome and deadcode red, blocked
