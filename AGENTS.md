# AGENTS.md

## Project overview

Bati is a dark-fantasy fitness RPG built with Expo + React Native + Tamagui, using
SQLite + Drizzle for offline-first persistence and Expo Router for navigation. Where code lives:
[`docs/architecture/technical-architecture.md`](docs/architecture/technical-architecture.md) § Project structure.

## Commands

```bash
npm run typecheck                # types, whole project (tests included); never `npx tsc`, which in a worktree with no node_modules downloads its own TypeScript and prints nothing
npx biome check <files>          # lint + format, the files you touched
npm run check                    # biome --write on the WHOLE tree + tsc: rewrites files you did not touch
npx jest __tests__/<file>        # one suite
npx jest -c jest.engine.config.js <name>   # one village engine suite (`engine-*`, `village-engine-*`): a run of their own, `npm run test:engine`, see src/engine/README.md
npm run test:quick               # suites importing an uncommitted file: a loop, never a gate
npm run deadcode                 # knip, 2 s, also the pre-push hook
npm run licenses:check           # when the lockfile moves
npx expo-doctor                  # when a dependency moves
```

Builds and measurements (dev, `--no-dev --minify`, `.perf` release): the `android-builds` skill. Driving the app: the `device-check` skill.

## Don't run

- **The full `npm test`** by default: CI runs it on every pull request and that is the gate. Run it
  by hand when a change touches jest, `jest.setup.ts` or Expo's globals, on the current LTS.
- **`npm run test:engine`** (25 min sharded in CI, longer locally) unless you touched the village engine:
  CI starts it only when an engine path moves, plus once a week. Never add a heavy suite to `npm test`.
- **Expo Go**: it cannot run this app; use the dev build.
- **`adb uninstall com.guiforge.bati`** (or `pm clear` on it) to fix `INSTALL_FAILED_UPDATE_INCOMPATIBLE`:
  it deletes the hero's SQLite database. The dev build installs beside it as `com.guiforge.bati.dev`
  ([`plugins/withAndroidLocalAppId.js`](plugins/withAndroidLocalAppId.js)), and the measuring build as
  `com.guiforge.bati.perf`; both hold their own database. Hook-enforced.
- **`npm run db:generate`** output committed unread (see Database migrations).
- **`git checkout -- <path>`, `git restore <path>`, `git stash pop`**: they discard the user's
  uncommitted work. Hook-enforced ([`.claude/hooks/guard-bash.sh`](.claude/hooks/guard-bash.sh)).
- **`maestro test` without `--device <serial>`**: Maestro ignores `ANDROID_SERIAL` and once wiped
  the USB phone's app. Hook-enforced.
- A performance number from a dev build.

## Working rules

- Treat the app as **dark-mode only**.
- Prefer Tamagui tokens over hardcoded hex values or inline styles.
- Never import an icon from its package. game-icons.net art goes through `useGameIcon`;
  Lucide goes through [`components/icons.ts`](components/icons.ts), which exists because
  Metro has no tree shaking and the package barrel put all 1761 icons in the bundle.
- Follow [`docs/architecture/performance.md`](docs/architecture/performance.md) for RN
  performance rules (Zustand selectors, list virtualization, Reanimated, images).
- Keep changes small, testable, and aligned with the existing architecture.
- A test added with a fix must fail without the fix. If it passes either way, it proves nothing.
- When you touch durable product or technical knowledge, update the docs wiki too. A pitfall you
  hit goes into Footguns below, or the skill it belongs to, in the same PR as the fix.
- Run the relevant checks before finishing a change. If you move files or change imports, run
  the type/style check again.

## Footguns

Each one passed `tsc`, Biome and jest, and showed only on a device.

```tsx
// BAD: Tamagui's onOpenChange also fires when the *prop* `open` changes (and on mount),
// so this disconnected sync the moment Settings opened.
<Sheet open={open} onOpenChange={(o) => { if (!o) disconnect() }} />
// GOOD: act only when the question was on screen (FormSheet's onClose already does this).
<Sheet open={open} onOpenChange={(o) => { if (!o && open) disconnect() }} />

// BAD: jest.mock factories are hoisted above the const, which is still `undefined` when the
// factory runs: the screen binds it for the whole file, the next tests find no testID.
const mockCreate = jest.fn(); jest.mock("@/db/x", () => ({ create: mockCreate }));
// GOOD: read the mock at call time.
const mockCreate = jest.fn(); jest.mock("@/db/x", () => ({ create: (...a: unknown[]) => mockCreate(...a) }));

// BAD: AppButton grows to fill the row and Yoga gives the text zero width: one letter per line.
<XStack><Text flex={1}>{label}</Text><AppButton>{cta}</AppButton></XStack>
// GOOD: components/settings/SettingRow, or stack them.

// BAD: Tamagui 3 reads a unitless lineHeight as a multiplier: 15 times the font size, a label 180 dp tall.
<Text fontSize={12} lineHeight={15}>{name}</Text>
// GOOD: the unit, as everywhere else in the app.
<Text fontSize={12} lineHeight="15px">{name}</Text>

// BAD: Expo Router decodes params twice; Android grants only the exact content:// URI it sent.
router.push(`/quest-import?uri=${encodeURIComponent(uri)}`)
// GOOD: hold the URI in a module, route a token (src/incomingFile.ts).
router.push(`/quest-import?n=${holdIncomingFile(uri)}`)

// BAD: a JS Pressable backdrop over a gesture-handler view does not stop the native Gesture.Tap
// under it: the touch that closed the village bubble also opened the building beneath.
<Pressable onPress={close} style={StyleSheet.absoluteFill} />
// GOOD: switch the gesture off while the overlay is up (VillageMap `tapsOff`).
Gesture.Tap().enabled(!overlayUp)

// BAD: on Android a Text with both an underline and a minHeight draws the line through its words.
<Text minH={44} textDecorationLine="underline">{link}</Text>
// GOOD: the box holds the target, the text only its own height.
<YStack minH={44} justify="center" onPress={open}><Text textDecorationLine="underline">{link}</Text></YStack>

// BAD: work or a guide started by the opening tab as it mounts. Expo Router mounts it behind the
// splash before the root layout redirects a new hero, so a one-time line is spent unread there.
// GOOD: app/(tabs)/index.tsx renders nothing until `hasFinishedOnboarding` is read true.

// BAD: in Tamagui 3 a bare number is a multiple of the font size: 384 dp a line, the buttons off screen.
<Text fontSize={16} lineHeight={24} />
// GOOD:
<Text fontSize={16} lineHeight="24px" />

// BAD: judging the village on a dev or `.perf` build only. Metro gives them index.dev, which draws
// every painting; a published build reads index.app, which drops `production: false` art (3.0.0
// shipped empty plots in place of 20 buildings).
// GOOD: judged art with a provenance entry is `production: true`; engine-content-app-index checks it.
```

## Checks

Each gate, why it exists and how to run it by hand: [`docs/architecture/ci-gates.md`](docs/architecture/ci-gates.md).

- `npx expo-doctor` is green and a CI gate. Never add a native module to `expo.install.exclude`.
- `npm run licenses:check` blocks GPL/AGPL/LGPL/SSPL/BUSL; F-Droid rejects them a release late.
- 16 KB pages: every arm64 `.so` `LOAD` segment aligned to 0x4000, checked in `release.yml`.
- gitleaks at commit and on the whole history in CI. A real secret is rotated, never ignored.
- Android lint (`./gradlew :app:lintRelease`) and Kotlin ktlint/detekt: their baselines are
  ratchets. Shrink them, never widen them to make a build pass.
- **Strictness**: `strict` + `noUncheckedIndexedAccess`, one tsconfig for app and tests. `!` is
  banned: narrow with `assert(row)` from `node:assert/strict` in tests (Metro cannot resolve
  `node:`, so app code narrows with an `if`), or `?.` inside `expect()`. Six GritQL
  plugins in `.biome/plugins/` reject raw hex, identical ternary arms, dynamic `process.env`,
  network calls outside `src/updateCheck.ts`/`src/cloudSync.ts`, a `Sheet.ScrollView` without
  `onMoveShouldSetResponder`, and Tamagui 2 token sigils. Full list and reasons:
  [`docs/architecture/strictness.md`](docs/architecture/strictness.md).

## Quality rules

Every rule is a bug that shipped past a green `tsc` + Biome + jest. The bug behind each one:
[`docs/architecture/quality-rules.md`](docs/architecture/quality-rules.md).

- **Prefer a type over a test.** Make two places inseparable (`SavedSessionState` is `Pick<SessionState, …>`).
- **Assert state, not navigation.** A flow that checks the next screen appeared passes on wrong data.
- **Test the path the app actually calls.** Coverage counts dead code; run `npm run deadcode`.
- **One writer per piece of state.**
- **One source per value.** `localizedTitle()`, `resolveAppLanguage()`, `unavailableMovements()`;
  colours in `constants/rawColors.ts` only.
- **A second door to an action goes through the first door's handler.**
- **A test that stubs the rule cannot see the rule drift.** Mock the device (`expo-localization`), not the function under test.
- **A control wired to nothing is invisible to every tool you own.** Ask "who consumes this value?".
- **A ternary whose arms are identical is a dead parameter in disguise.**
- **A percentage size measures its parent, so the parent must never be conditional** (issue #29).
- **Every dependency arrives with permissions you did not ask for.** `__tests__/android-permissions.test.ts` is a ratchet.
- **The platform tells you what it deprecated once, in a console, after you shipped.** Generated
  XML is fixed by config plugins; `__tests__/android-adaptive.test.ts` reads the prebuild output.
- **Never write game state before the thing that earned it exists.** Bank it in memory, commit it in `saveSession`.
- **A number shown before the effort has a test that plays and compares** (`xp-honest-pay.test.ts`).
- **A limit that cuts a reward is tested from the honest side too**, not only from the cheat's.
- **A silent `catch` is a bug you find weeks late.** Use `reportError(context, error)`, or write
  down why the silence is deliberate. A Drizzle error message carries its parameters into the
  feedback mail: never bind a secret as one.
- **Coverage thresholds sit just under actual**: a ratchet, never lowered to pass.
- **Seed content and hero content share one table.** Every migration statement reaching
  `exercises` scopes itself to `creator` (`__tests__/seed-migration-guard.test.ts`,
  [`exercise-ownership.md`](docs/architecture/exercise-ownership.md)).
- **Mark a deliberate shortcut with a `ponytail:` comment** naming its ceiling and its trigger.
- **Copy lives in `locales/*.json`, all of it**, read through [`src/i18n/copy.ts`](src/i18n/copy.ts);
  the exceptions are in [`docs/product/writing.md`](docs/product/writing.md) § *Where copy lives*.
- **Copy has rules, and most of them are measured.** No em dash reaches a reader, the app says
  `tu`, only the policy says `vous` (`__tests__/locale-style.test.ts`, `writing.md`). Docs and comments are exempt.

### Data safety

The gates around an update are in [`docs/architecture/data-safety.md`](docs/architecture/data-safety.md).
What to know before touching a migration or a formula:

- A new migration (above `0066`) that drops, deletes or replaces rows carries
  `-- destructive-ok: <why the rows are safe>`; two new migrations in one release need
  `-- multi-migration-ok: <why>` on one of them, or the release workflow refuses the tag.
- `__tests__/golden-hero*.test.ts` freeze every figure a hero reads. When one moves on purpose,
  `UPDATE_GOLDEN=1 npx jest golden-hero`, commit the JSON, and list the moved figures and the reason
  in the PR. Never regenerate it to make a red build green without reading the list.
- Before tagging: `scripts/upgrade-check.sh` on an emulator, previous APK over new. Not in CI.

### Known debt

- `app/(tabs)/quests/[id].tsx` composes `getQuestById` + `getQuestConfig` + `applyQuestConfig`
  in React state, which is what `loadConfiguredQuest()` does in one call. The screen needs the
  config in state so the hero can edit it before starting, so the two are not trivially merged —
  but they must keep reading the same saved config, or Home and the quest screen will start
  different sessions for the same quest.

## Releases

Work goes through a pull request: the ruleset on `main` requires CI `check` and `secrets`, so turn
on auto-merge (`gh pr merge --auto --merge`) and move on. Only `npm run release` pushes to `main`;
the `release` skill covers changelogs, tags and F-Droid. The release keystore
([`plugins/withAndroidReleaseSigning.js`](plugins/withAndroidReleaseSigning.js)) is the one
irreversible asset: lose it and the published app can never be updated again.

Three distributions, `fdroid`, `github` (also every dev build) and `play`, and
[`src/distribution.ts`](src/distribution.ts) is the only place that knows which one is running:
code that differs by channel imports a flag from it, never reads `EXPO_PUBLIC_DISTRIBUTION`.
Details: [`docs/fdroid.md`](docs/fdroid.md) § Three distributions, [`ci-gates.md`](docs/architecture/ci-gates.md) § Releases.

## Git hooks

prek ([`.pre-commit-config.yaml`](.pre-commit-config.yaml)), installed by `npm install`.
pre-commit runs gitleaks, zizmor, `biome check --write` and `rumdl check --fix` on staged
files, and `tsc`; pre-push runs `npm run deadcode`. prek does not re-stage what it rewrote: `git add` the fixes and commit again.
Each hook and its triggers: [`ci-gates.md`](docs/architecture/ci-gates.md) § Git hooks.

## Database migrations

Migrations are hand-written, and registered by hand in `drizzle/migrations.js` and
`drizzle/meta/_journal.json`. Never commit `npm run db:generate` output unread: the snapshots stop
at 0025, so it re-emits every later change and the result breaks the database. The
`drizzle-migration` skill has the full procedure.

## Docs conventions

- Root docs entry: [`docs/README.md`](docs/README.md)
- Wiki protocol: [`docs/meta/wiki-protocol.md`](docs/meta/wiki-protocol.md)
- Docs contribution guide: [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md)

For durable knowledge, keep the docs aligned with the external source-of-truth wiki
under `../proj/wiki/projets/` when it exists.

## Shell usage

- If a command fails because of the environment, stop and diagnose rather than guessing.
