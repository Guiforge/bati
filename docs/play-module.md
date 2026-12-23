# The Play module

Part of [Publishing through F-Droid](fdroid.md). The Google Play native module (Billing and
In-App Review) is its own public repository, [Guiforge/bati-play](https://github.com/Guiforge/bati-play)
(MIT), and not a folder of this one. Decision of 2026-12-06.

## Why a separate repository

The module links proprietary Google libraries, which F-Droid's scanner flags, and `scandelete`
in our recipe covers `node_modules` only. Kept here, the module would need an fdroiddata merge
request (`rm: modules/bati-play`) and a promise that nothing else ever lands beside it. Kept
there, the F-Droid source tree holds no Google library at all and the recipe stays as it is.

## How it works

- [`release.yml`](../.github/workflows/release.yml) names one commit of `Guiforge/bati-play` in
  `PLAY_MODULE_REF`, at the top of the file. The `play` build clones it into `modules/bati-play`
  before `expo prebuild` autolinks `modules/`, and checks that `HEAD` is that commit.
- The `foss` build never clones it, and fails (`No Play module in the foss build`) if the
  directory exists. Its APK guards (`No Google Play Billing`, `No Google code`) stay as the proof.
- The JavaScript never imports the folder: [`src/purchaseSource.ts`](../src/purchaseSource.ts)
  reaches it by name with `requireOptionalNativeModule("BatiPlay")`,
  which is `null` everywhere the module is absent (jest, F-Droid, GitHub, local builds).
  `__tests__/play-module-not-imported.test.ts` holds that line.
- `modules/bati-play/` is git-ignored, and biome, tsc, knip, jest and
  `__tests__/fdroid-scanignore.test.ts` skip it, so a local clone breaks none of them.
- The play build asks for one permission more than the foss one:
  [`fdroid/expected-permissions-play.txt`](../fdroid/expected-permissions-play.txt) is the list the
  `Permission list` step reads for that variant.

## Bump the module

1. Merge the change in `Guiforge/bati-play` (its CI compiles the module inside this app's `main`).
2. Read the diff since the pinned commit, Gradle dependency bumps included: they are what the
   Play build ships, next to the signing key.
3. Put the new full commit sha in `PLAY_MODULE_REF`, in a pull request here. The owner reviews it,
   because it changes what the release workflow builds.
4. Before merging it, run the release workflow by hand on that branch (`gh workflow run
   release.yml --ref <branch>`) and wait for the play build to pass. No pull request check here
   compiles the module, and a dispatch on a branch publishes nothing.

Never a branch or a tag name: the build checks that `HEAD` equals the value, and that the commit is
on bati-play's `main` (GitHub serves a fork's commits by sha too).

## Local development

```bash
git clone https://github.com/Guiforge/bati-play modules/bati-play
EXPO_PUBLIC_DISTRIBUTION=play npx expo run:android
```

Without the clone or a store account, Dev tools has a pretend store
([`src/purchaseSource.fake.ts`](../src/purchaseSource.fake.ts)): none, purchased, pending, refunded, offline.
It puts Bati+ on sale in that dev build only: a release never reads it (`fake` in `src/plus.ts`).

Remove the clone to get back to what F-Droid builds. After a Gradle build, `cd android && ./gradlew --stop`.

## Launch-day checklist

1. Create the product in Play Console: one non-consumable, `bati_plus` (`RIGHTS` in `src/plus.ts`).
   Mark its buy purchase option as backwards compatible, or the module's product query does not return it.
2. Set `LIMITS` in `src/plus.ts`.
3. Flip `PLUS_ON_SALE` in `src/distribution.ts`.
4. Add the purchase sentence to the privacy policy.
5. Update the Play listing and the changelog.
6. Add a line to `MaintainerNotes` in the recipe.
7. Test a purchase on a closed track.
8. Run `scripts/upgrade-check.sh` (previous APK over new).
