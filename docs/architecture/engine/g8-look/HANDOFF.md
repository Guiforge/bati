# Village: start here

Read this first in any new session on the iso village. It says where the branch stands, what is
known to be red, and gives one ready brief per follow-up session. The long version is
[`README.md`](README.md) (state, decisions in force, defects, the securing checklist).

## Where it stands (2026-11-29)

- Branch `feat/village-engine-clean` on `origin`: the village engine and the G8 look, then the
  securing pass of 2026-11-28/29 (phases 0 to 4 of the plan), with `origin/main` merged in
  (Expo 58.1.0). Not merged into `main`. Work from this branch.
- The detailed design history (2,321 commits, 4.4 GB) is still only on the owner's machine:
  local branch `feat/village-engine` and the bundles in `~/bati-archives/`. Never push it.
- **Checks at push time:** `tsc`, Biome (whole repo, no error), `npx prek run --all-files`
  (14/14), `npm run deadcode`, `npx expo-doctor` (19/19), `engine -- validate`, `engine -- agree`
  (max 0.0334 px), `roads` 0 unreachable at 5, 8, 9, 12. Full jest: **9 red suites of 726**
  (131 at the start of the pass, list archived outside the repository):
  - `engine-content-fresh`: a scene type is not on the pinned list.
  - `engine-cli-budget`: a ceiling sits above measure plus margin after group H re-based them.
  - `engine-behaviour-plan`: a walk segment's rank 120 ms lead.
  - `engine-scene-properties`: invariant 5 (monotonic for a rising input), real content and
    full production content.
  - `engine-scene-overlay`: the overlay cost sum written by hand leaves out the coin cost.
  - `village-engine-stream`: the stream band's pixels at level 1, day and night (probably the
    ground feather fix, ebdafebcd).
  - `engine-cli-check-map`: two band tests (`warmAccent` above the style band, `cornersClosed`
    0 at 6 and 12 after the repaint).
  - `engine-agree-lights`: level 6 missing lights (light counts per level 0/2/6/5/4, not
    monotone).
  - `village-engine-hidden-work`: the StrictMode mount cost.
- **What ran on a device:** one emulator smoke run (dev build, API 35 and API 28): no crash,
  pinch, tap and night work (README section 6). Never on the reference phone. Maestro was
  dropped by the owner for this pass; perf was not measured.
- Design scores at the last round (Théo / Mara, 2026-11-29): motivation 7.5 / 7.5, wow 7 / 6.5,
  overview 7.5 / 7, walking 7.5 / 7, design 7.5 / 6.5. Changes since are the shell fountain
  restored, the barn roof calmed, the coin ticks moved under the coin, the ready pin rule.
- OpenAI paint: about $1.40 of $20 spent this pass; the ledger's ceiling is still 20 in
  `VALIDATIONS.md` (owner's line), about $2 usable until it is raised.

## Rules that still bind

- Never loosen an assertion or widen a baseline to make a build pass. Re-pin a value only after
  reading why it moved (`README.md` section 5 gives the reason per file).
- No layout change (no building moves cells), no crest or emblem on buildings or banners,
  nothing level-tied on the rampart. Gags and small animations are the owner's to judge.
- Heavy commands (full jest, `tsc`, the content bake, Gradle) go through
  `scripts/iso/team/heavy.sh`; at most two at once, one Gradle. `./gradlew --stop` after a build.
- Caches under `~/.cache/bati-engine/<task>/` (`ENGINE_CACHE`, `TMPDIR`), never `/tmp` (quota).
- Never uninstall an installed Bati. No em dash in user-visible text. Commits in English.
- Do not push to `main`; work on `feat/village-engine-clean` or a branch off it. Never push the
  local `feat/village-engine`: its history is 4.4 GB and the repository is public.

## Follow-up sessions

Each block is a brief to paste into a fresh session. Do them in this order: the phone audit can
run in parallel with the securing pass, perf comes after both.

### 1. Human audit on a phone

> Read `docs/architecture/engine/g8-look/HANDOFF.md` and `README.md` sections 4 and 6. Build the
> dev build of `feat/village-engine` with the `android-builds` skill and install it beside the
> release (never uninstall). With the `device-check` skill, seed a hero at village levels 1, 4,
> 6, 9 and 12 and capture the Village tab by day and by night: opening view, one pinch, a tapped
> building, a ready building. Compare each capture with the still tool's frame for the same
> state (`engine -- png --view app --ui app --state hero --level N`) and list every difference.
> Then walk section 6 ("Never verified") item by item on the device: coins while panning, the
> pinch clamp glide, the fraction coins at 18 dp, the title fold toggle, the fade under the
> title, the three-best tie after a session claim. Report defects with a capture each; fix
> nothing visual without asking.

The owner then looks at the phone himself: the open decisions in `README.md` section 7 (paint
credit, the two one-cell moves, the marks colour rule, the French copy draft) are his to settle
with the app in hand.

### 2. Securing pass (tests and baselines)

> Read `HANDOFF.md` and `README.md` section 5 in full: it is the checklist. Run the whole suite
> once through `heavy.sh` with `rtk proxy` so the real `Test Suites:` line shows, and sort every
> red suite into: pinned on an old value that moved on purpose (re-pin, citing the task that
> moved it), a real regression (fix the code), or a test of something that no longer exists
> (delete with its dead code, check `npm run deadcode`). Then the png, still and profile
> baselines, the goldens (`UPDATE_GOLDEN=1` only after reading the list of moved figures), knip
> entries for the track scripts, missing provenance `how` lines, coverage thresholds (raise,
> never lower). Finish with `npx prek run --all-files`, `npm test`, `npm run deadcode`,
> `npx expo-doctor`. Work in small commits, one kind of drift per commit, and say in each
> message why the value moved.

### 3. Tests that are missing

> After the securing pass. Read `README.md` sections 2 and 6. For each decision in force that no
> test holds (marks colour rule across the three ladder lengths, three-best stability, coin
> collision, walk clamp, the bubble model shared by app and still tool, the light model's
> "flame is the brightest ground" at every level, land continuity between levels, cover ceiling
> 0.187), add the smallest test that would have caught its last regression. Prefer a type over a
> test where two places must agree. Add a Maestro flow that opens the village, pinches once,
> taps a building and asserts the sheet's rank and progress against the seeded database, not
> just that the sheet appeared.

### 4. Performance

> After 1 and 2. Read `docs/architecture/performance.md` and `README.md` section 6. Never measure
> in dev: use the `.perf` release build from the `android-builds` skill. Measure the Village tab
> at levels 1, 6 and 12: cold open, pan, pinch across the 1.04 to 1.12 coin hand-over, night.
> Suspects named by the design phase: about 20 per-coin animated styles during a pan (G8L-90),
> the animated `Plaque`, `OVERLAY_COSTS`, the number and size of terrain and lit textures in
> memory, the APK weight of `assets/images/village/iso`. Report frame times with `gfxinfo`,
> memory, APK size by folder, then propose fixes ranked by gain; change nothing visual.

## Where things are

- State, decisions, defects, securing checklist: [`README.md`](README.md).
- Light knobs: [`LIGHT-KNOBS.md`](LIGHT-KNOBS.md). Growth by level: [`growth-map.md`](growth-map.md).
- `tracks/`: the scripts and prompts each painting came from. Provenance files cite them, so
  they stay. Their work images and all round stills were removed from the tree on 2026-11-28:
  they are in git history before that commit and in the archives below.
- Archives on the owner's machine, `~/bati-archives/`: `2026-11-28-village-branches.bundle`
  (118 branches, every `g8l/*` task branch), `2026-11-28-g8-look-untracked.tgz` (the 24 review
  pages and old untracked stills).
- French copy draft awaiting the owner: section 7 of `README.md`.
