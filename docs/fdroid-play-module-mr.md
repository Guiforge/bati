# The fdroiddata merge request for the Play module

Part of [Publishing through F-Droid](fdroid.md). One merge request, to open **before** the first
tag that contains `modules/bati-play` (the Play-only native module: Billing and In-App Review).

## Why it is needed

The module links proprietary Google libraries. F-Droid's scanner flags them, and `scandelete`
in our recipe covers `node_modules` only (`scandelete: node_modules`, `fdroid/fdroiddata-recipe.yml`
around line 60). `modules/bati-play` lives in our own tree, so nothing deletes it: the scanner fails
the build. The recipe must remove the directory before prebuild autolinks it.

The JS never imports the module's folder (it reaches it by name with `requireOptionalNativeModule`,
see `src/plus.ts`), so the bundle builds with the folder gone.

## The diff

In `metadata/com.guiforge.bati.yml` of fdroiddata, in the `Builds:` block of the new version, next
to `init:` (F-Droid's bot copies the previous block for each tag, so the line then follows
automatically). `rm:` runs before `prebuild:`:

```diff
     init:
       - cd ../..
       - npm ci
       - rm -rf node_modules/expo-dev-client node_modules/expo-dev-launcher node_modules/expo-dev-menu
         node_modules/expo-dev-menu-interface
       - find node_modules -type d -name local-maven-repo -prune -exec rm -rf {} +
+    rm:
+      - modules/bati-play
     gradle:
       - yes
```

`rm:` paths are relative to the repository root, not to `subdir`. Once the merge request is
merged, mirror the same two lines in [`fdroid/fdroiddata-recipe.yml`](../fdroid/fdroiddata-recipe.yml),
which copies fdroiddata master.

## Title and description

Title: `Remove Play-only native module from the F-Droid build: it links proprietary Google libraries`

Description: the module is public in the repository (MIT) and is part of the Play build only. The
recipe removes `modules/bati-play` with `rm:` so the scanner never sees it. The JS reaches the
module optionally, so nothing else changes. The F-Droid APK keeps the same permissions as today.

## The order

1. Check locally (below).
2. Open the merge request and wait for it to be merged.
3. Merge `feat/play-module` into `main`.
4. Tag.

## Check before opening

```bash
rm -rf modules/bati-play
# then the foss build the CI runs (release.yml, variant foss), and:
fdroid scanner   # if installed
```

The build must pass and the APK must hold no `com/android/billingclient` class and no `BILLING`
permission (the `foss` job already checks both).

## If the tag comes first

The F-Droid build fails on the scanner and that version is never published there. The fix is the
same merge request, then a new tag: the failed version number is spent.

## Changes that ship with the module branch

- `.github/workflows/release.yml` (~line 164): `rm -rf modules/bati-play-billing` becomes
  `rm -rf modules/bati-play`.
- `__tests__/fdroid-scanignore.test.ts` (~lines 73-83): exempt only the modules listed in the
  recipe's `rm:`, instead of scanning every module.
- Add `fdroid/expected-permissions-play.txt`, the permission list of the Play build, with `BILLING`.

## Launch-day checklist

1. Create the products in Play Console (ids in `src/plus.ts`).
2. Set `LIMITS` in `src/plus.ts`.
3. Flip `PLUS_ON_SALE` in `src/distribution.ts`.
4. Add the purchase sentence to the privacy policy.
5. Update the Play listing and the changelog.
6. Add a line to `MaintainerNotes` in the recipe.
7. Test a purchase on a closed track.
8. Run `scripts/upgrade-check.sh` (previous APK over new).
