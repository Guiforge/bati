# Village: start here

Read this first in any new session on the iso village. It says where the branch stands, what is
known to be red, and gives one ready brief per follow-up session. The long version is
[`README.md`](README.md) (state, decisions in force, defects, the securing checklist).

## Where it stands (2026-11-28)

- Branch `feat/village-engine-clean` on `origin`: one commit on top of `main`'s merge base that
  holds the whole village engine and the design phase "G8 look" up to wave 20 plus G8L-92 (land)
  and G8L-93 (marks, walk clamp). Not merged into `main`. Work from this branch.
- The detailed history (2,321 commits, 4.4 GB with the round stills) was not pushed, on purpose:
  it lives on the owner's machine as the local branch `feat/village-engine` (same tree) and in
  the bundle named at the end of this file. `git log` here will not explain a line: read
  `README.md`, or ask the owner for the bundle.
- **The branch is red on purpose.** The design phase ran "design first": no full jest, no
  baseline re-pinned. Dozens of suites still pin old values. It was pushed with `--no-verify`.
  Nothing here may be merged into `main` before the securing session is done.
- Green today: `npm run -s engine -- validate`, `engine -- agree` (max 0.033 px), `tsc`, and the
  suites `locale-style`, `built-locale-keys`, `village-copy-forbidden-words`,
  `village-copy-no-chores`, `village-marks-rule`, `village-walk-clamp`.
- **Nothing has ever run on a device.** Every picture judged so far came from the still tool
  (`npm run -s engine -- png ...`).
- Design scores at the last round (two fresh judges, median of 12 cells, goal 8): motivation 7,
  wow 7.25, overview 7, walking 7, sheet 7.75, design 8. The plateau is explained in
  `README.md` section 4 and 7: what is left needs paint or an owner decision.
- Painting is stopped: the OpenAI account is out of credit, FLUX needs the owner's go.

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
