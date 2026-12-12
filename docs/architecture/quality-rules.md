---
title: Quality rules, with the bug behind each
type: technical
status: active
updated: 2026-12-03
related: [../../AGENTS.md, data-safety.md, exercise-ownership.md]
---

# Quality rules

> AGENTS.md § Quality rules keeps one line per rule; this page keeps the bug that taught it.
> Moved on 2026-12-03, text unchanged.

Every rule below is a bug that shipped past a fully green `tsc` + `biome` + test suite. They
come from a quality audit whose findings are all fixed; its page was deleted once that was true
(`git log --diff-filter=D -- audit.md` if you want the full account). These are the habits that
outlived it.

- **Prefer a type over a test.** When a bug is "we forgot to update the other place", make the
  two places inseparable instead of testing that they agree — `SavedSessionState` is
  `Pick<SessionState, …>`, so persisting a new field is a compile error until both sides
  match. A type costs nothing to run and cannot rot.
- **Assert state, not navigation.** A test that taps through a flow and checks the next screen
  appeared passes while the data underneath is wrong. `.maestro/session-interruptions.yaml`
  performed two boss-damage bugs and passed, because it only asserted that the UI came back.
- **Test the path the app actually calls.** Coverage counts dead code as covered:
  `saveSessionState()` had five tests and no callers, which is exactly how its payload drifted
  from the real writer's without anyone noticing. Run `npm run deadcode` before trusting a green bar.
- **One writer per piece of state.** Two functions serialising the same thing will diverge.
- **One source per value.** A `language === "fr" ? …` copied fourteen times gets forgotten the
  fifteenth — use `localizedTitle()`. Colours live in `constants/rawColors.ts` and nowhere else;
  a lint plugin rejects raw hex everywhere but that file. The home screen widget had its own
  copy of "which language does this speak", defaulting a never-chosen language to `fr` while the
  app asked the device — so a fresh install spoke French on an English phone until Settings was
  opened once. Both now call `resolveAppLanguage()`. The warm-up did the same with "what can this
  hero do": quest slots asked `currentRungFor`, the warm-up asked only about equipment, and a hero
  still on Squat was warmed up with Jump Squats. It reads the rungs through
  `unavailableMovements()` now, and `content-invariants` sweeps every quest against the ladder.
- **A second door to an action goes through the first door's handler.** The adventure's step row
  opened the quest screen with its own URL, missing the run step id the CTA passed. The quest
  screen starts a session either way, so a hero finished the same step on repeat with the next one
  locked. `.maestro/adventure-journey.yaml` now enters by the row and asserts the step statuses
  afterwards, the state the old flow never read.
- **A test that stubs the rule cannot see the rule drift.** `__tests__/store-settings.test.ts`
  mocked `@/src/i18n/deviceLanguage` wholesale, so the store's language resolution was verified
  against a fake and the widget's real disagreement was invisible. Mock the *device*
  (`expo-localization`), not the function under test.
- **A control wired to nothing is invisible to every tool you own.** "Sound Effects" toggled a
  `SOUNDS` map whose every entry was `null`; the Theme row was `disabled` with a comment for a
  handler and no consumer of `s.theme` anywhere; `setReducedMotion` had no caller but its own
  test. All three were *covered* — by tests asserting the plumbing writes to the database, which
  is true and says nothing about whether anything reads it. knip cannot see them (the module is
  imported), coverage cannot (the mock counts as a hit). The only question that finds them is
  "who consumes this value?", and it has to be asked by a person. Ask it before adding the
  fourth layer, not after a reviewer does.
- **A ternary whose arms are identical is a dead parameter in disguise.**
  `lang === "fr" ? \`${m} min\` : \`${m} min\`` shipped for months with six call sites feeding it
  the live language. `.biome/plugins/noIdenticalTernaryArms.grit` rejects it now; Biome's own
  `noUselessTernary` does not, it only covers boolean arms.
- **A percentage size measures its parent, so the parent must never be conditional.** A tile that
  asks for `31.5%` asks whatever node happens to be above it. Mount a wrapper for one state only —
  a pulse, a badge, an animation — and that state silently re-parents the measurement: issue #29
  collapsed a just-grown village tile to a sliver, its name wrapped to one letter per line, and a
  restart "fixed" it by dropping the param that mounted the wrapper. Put the width on the
  outermost node and render that node unconditionally; a component with two tree shapes is a
  component with two layouts, and tests only ever see one of them.
- **Every dependency arrives with permissions you did not ask for.** They land through manifest
  merging, announce nothing, and surface months later in someone else's privacy report —
  `expo-audio` held a microphone, a foreground media service and three permissions for a sound
  map whose every entry was `null`. `__tests__/android-permissions.test.ts` fails on any
  permission not justified, blocked, or stripped. It is a ratchet: write the justification, never
  widen the list to make a build pass. It also has a blind spot worth knowing: it reads
  *dependency* manifests, and a config plugin writes permissions no manifest declares. Code is
  blinder still: `expo-audio` came back for the countdown beeps with every permission switched
  off, and still built a MediaSession per player, which took the hero's headset buttons away
  from their music. The beeps are a SoundPool in `modules/bati-beeps` now, and the fourth test in
  that file keeps audio libraries out of the dependencies.
- **The platform tells you what it deprecated once, in a console, after you shipped.** The Play
  Console reported both a deprecated edge-to-edge parameter and an orientation restriction, and
  both were generated XML nobody in this repo had written: `expo prebuild` puts
  `android:statusBarColor` and `android:navigationBarColor` into `AppTheme` unconditionally, and
  `orientation: "portrait"` in `app.json` becomes `android:screenOrientation`. Neither has an
  `app.json` switch and neither survives being hand-edited, so both answers are config plugins.
  Only one of the two has a lint check behind it: there is none for the window attributes, which
  is why `__tests__/android-adaptive.test.ts` reads the committed prebuild output instead. The
  portrait lock stays, deliberately, and `plugins/withAndroidLint.js` is where the reason is
  written rather than in a silent baseline entry. Android 16 already ignores it on large screens,
  so a tablet resizes the app today whichever way that decision goes.
- **Never write game state before the thing that earned it exists.** Boss damage written during
  a session survived quitting and was double-counted when a round restarted. Bank it in memory,
  commit it in `saveSession`.
- **A number shown before the effort has a test that plays and compares.** The quest tag priced every
  target beaten by 25% and said "up to", so a hero who did the whole quest got a fifth less than they
  had read. `__tests__/xp-honest-pay.test.ts` plays every seeded workout through the real store and
  holds what is paid to what was quoted.
- **A limit that cuts a reward is tested from the honest side too.** The clock that stopped XP earned by
  waiting (1.13.0) also cut fast reps and long rests for three months: 235 XP became 10 after three
  minutes of rest between sets. Its tests only played the cheat, and `store-session.test.ts` stubs the
  XP maths. The same file now plays both sides, so one cannot be fixed by breaking the other.
- **A silent `catch` is a bug you find weeks late.** Use `reportError(context, error)`. If the
  silence is deliberate — a dismissed share sheet is not a failure — write down why; an empty
  block is a lint error.
- **Coverage thresholds sit just under actual**, so they catch deletion. They are a ratchet,
  not a target: raise them when coverage rises, never lower them to make a build pass.
- **Seed content and hero content share one table.** `exercises` holds both, told apart by
  `creator` (`Admin` vs `hero`), and the unique index on `enName` is partial *per population*: a
  hero naming a movement can never make a future content migration fail, and a future migration
  can never take a name away from a hero. One global index made the second case an app that never
  opens again — a `UNIQUE` failure rolls the whole journal back, on every launch, forever. The
  price is one rule: every migration statement that reaches `exercises` — writing it, or
  reading one by `enName` from a join — scopes itself to `creator`. `__tests__/seed-migration-guard.test.ts` fails on any that does not, and
  exempts everything below `0035` because those ran before a hero row could exist. See
  [`docs/architecture/exercise-ownership.md`](exercise-ownership.md).
- **Mark a deliberate shortcut with a `ponytail:` comment** naming its ceiling and what would
  trigger the real fix. "Refactor planned" tells the next reader nothing.
- **Copy lives in `locales/*.json`, all of it.** A label, a name or a pool of lines written as a
  `{ en, fr, … }` table in the code is prose a translator never sees: the first contributed
  language arrived complete and still needed 300 strings written by hand before `tsc` passed.
  Code that needs a `Localized` reads the block through
  [`src/i18n/copy.ts`](../../src/i18n/copy.ts), typed on the code so a missing entry does not compile.
  The four exceptions and their reasons are in
  [`docs/product/writing.md`](../../docs/product/writing.md) § *Where copy lives*.
- **Copy has rules, and most of them are measured.** No em dash reaches a reader, in either
  language and on any surface: a comma, a colon, a full stop or brackets say the same thing. The
  app says `tu` and only the policy says `vous`. A screen whose strings all have the same shape is
  the shape's problem, not the words'. Removing a "not X, it's Y" means finding what the sentence
  is about without the opposition, and compressing it keeps it.
  `__tests__/locale-style.test.ts` and `__tests__/villagers.test.ts` hold what a machine can;
  [`docs/product/writing.md`](../../docs/product/writing.md) holds the rest and says which is which.
  The ban stops at what a reader sees: `docs/` and code comments are out of it on purpose.
