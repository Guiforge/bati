---
title: Publishing through F-Droid
type: technical
status: active
updated: 2026-08-02
related: [planning/roadmap.md, ../CONTRIBUTING.md]
---

# Publishing through F-Droid

Two different things share the name, and only one of them is a realistic next step.

## Which F-Droid

**The official F-Droid catalogue** builds every app itself, from source, on its own
infrastructure, and rejects anything that pulls in proprietary dependencies. That was written off
here as "a project of its own"; most of it has since been done, and what remains is written down
in [Submitting to the official catalogue](#submitting-to-the-official-catalogue) below.

**Your own repository** is what [the tutorial](https://f-droid.org/en/tutorials/create-repo/)
describes: you generate a signed index over your own APKs and host it anywhere. Users add the URL
once in the F-Droid client and get update notifications from then on. That is the realistic
option, and it is strictly better than handing out APK links — the whole point is that an update
arrives without anyone re-downloading anything by hand.

## Three distributions

One source tree, three builds that differ by one variable. `EXPO_PUBLIC_DISTRIBUTION` is read in
one place, [`src/distribution.ts`](../src/distribution.ts), and an unknown value throws at import
rather than falling back.

| | f-droid.org | GitHub Releases and our repository | Google Play |
|---|---|---|---|
| `EXPO_PUBLIC_DISTRIBUTION` | `fdroid` | `github` (also the default: dev and local builds) | `play` |
| Built by | F-Droid, from the tag | `release.yml`, `foss` build | `release.yml`, `play` build |
| Signed with | F-Droid's key | our key | our key (Play App Signing) |
| Artefact | APK | APK | AAB |
| Version check offered | no | yes | no |
| Google code | none | none, and a CI step proves it | Play Billing and In-App Review |

**A tag produces two builds.** [`release.yml`](../.github/workflows/release.yml) runs the gates
once, then a matrix of two from the same commit with the same versionCode. Two, because Babel
inlines the variable into the JS bundle and one binary cannot be both. Only the `foss` APK reaches
the GitHub Release, so it is the only one `pages.yml` can put in our repository; only the `play`
AAB reaches Play. The `play` build also assembles an APK, which exists for the permission and
16 KB guards and is uploaded nowhere.

The `play` build drops the version check because Play updates the app itself and a card leading
to an APK outside the store is a risk against its policies. It also asks for an in-app review. Nothing else differs today. The split
is in place ahead of an optional one-time purchase on Play: the billing code is a separate public
repository, [Guiforge/bati-play](https://github.com/Guiforge/bati-play), which only the `play`
build clones (into `modules/bati-play`, at a pinned commit). The F-Droid source tree never holds
it, so the f-droid.org recipe needs no change, and the `foss` build fails if the directory exists
or if a `com/android/billingclient` class or the `BILLING` permission turns up in its APK.
See [the Play module](play-module.md).

**The Play listing is the shared one plus an overlay.** `fastlane/metadata/android` stays the
base, read by F-Droid and by `app.config.js`. The `play` job copies it, lays
`fastlane/play/android` on top, and hands the result to `fastlane supply`. The overlay is empty
for now and never holds a changelog: release notes are shown inside the app on every distribution.

## What it needed, and how each piece was found

**All three of these exist now**: the release keystore since 2026-07-31, the public repository and
Pages since the site went up, and the index key since the first `fdroid init`. The section is kept
because each paragraph explains *why* the thing is shaped the way it is, which is what you need
when one of them has to be replaced.

**A stable APK signing key.** This was the blocker, and it is the same one Play has
(see `docs/planning/roadmap.md` §1). Android will only install an update over an existing app if both
are signed with the same key. Today `android/app/build.gradle` signs release builds with Expo's
**debug** keystore, which is fine for handing someone a one-off APK and useless for a repository
that exists to ship updates. Generate the real key once, keep it off the repo, and use it for
F-Droid, Play and the GitHub Releases APK alike.

```bash
keytool -genkeypair -v -keystore bati-release.keystore \
  -alias bati -keyalg RSA -keysize 4096 -validity 10000
```

Store it somewhere you will still have in five years, then put it in the repository secrets as
base64 so CI can sign with it:

```bash
base64 -w0 bati-release.keystore   # -> SIGNING_KEYSTORE_BASE64
```

Plus `SIGNING_STORE_PASSWORD` and `SIGNING_KEY_ALIAS`. `SIGNING_KEY_PASSWORD` is optional:
keytool's default store type is PKCS12, where the key password *is* the store password, so the
workflow falls back rather than failing on a secret that had no reason to exist.

**A public repository with Pages.** The index has to be served over HTTPS. GitHub Pages does it
for free on a public repo — the same requirement that gates the privacy policy, so one decision
covers both.

**A second key, for the repo itself.** `fdroid init` generates it. It signs the *index*, not the
APKs, and it is what tells the client "this catalogue is still the one you subscribed to". Losing
it means every user has to re-add the repository.

## Setting it up, once

```bash
sudo apt install fdroidserver        # or: pipx install fdroidserver
mkdir -p fdroid && cd fdroid
fdroid init                          # creates config.yml and the repo keystore
```

Then edit `fdroid/config.yml` — the name and description are what users see in the client:

```yaml
repo_url: https://getbati.app/fdroid/repo
repo_name: Bati
repo_description: >-
  Dark-fantasy fitness RPG. Offline-first: no account, no servers of ours, no tracking.
```

Drop a signed APK into `fdroid/repo/`, run `fdroid update -c`, and the index appears beside it.
Publish the `fdroid/` directory through Pages and the repository URL is live.

## Why nobody can find it by searching

A self-hosted repository is invisible to F-Droid's search until the user has added it — the client
only ever searches repositories it already knows. This is not a misconfiguration and there is no
setting that changes it; the main catalogue at f-droid.org is a separate repository with its own
submission process (a merge request against `fdroiddata`, and builds F-Droid can reproduce from
source). Until then, every install starts by adding the address.

So the address is only half of it. The other half is the **repository fingerprint** — the SHA-256
of the certificate the index is signed with, which pins the key every future update must carry:

```text
089db12838d660caf285be855d8e6d023407a50d98051b3843095ea09bba2d97
```

Read it back off the published index rather than trusting a note in a file:

```bash
curl -sO https://getbati.app/fdroid/repo/index-v1.jar
unzip -o -q index-v1.jar 'META-INF/*'
keytool -J-Duser.language=en -printcert -file META-INF/*.RSA | grep SHA256
```

`keytool` here reads a JAR signature, which is exactly what `index-v1.jar` carries — unlike the
APK case above, where v1-only parsing is a trap. It also needs the English locale forced: under a
French one it dies with `MissingFormatArgumentException: Format specifier '%2$s'`, which looks
like a broken file rather than a broken message catalogue.

## What is verified, and what is not

`plugins/withAndroidReleaseSigning.js` is verified at the level that matters for *correctness of
the config*: prebuild was run and the generated `android/app/build.gradle` was read back — the
`release` signing config is there and `buildTypes.release` picks it when `MYAPP_UPLOAD_STORE_FILE`
is set. Without the plugin, Expo's template points release at the **debug** key and reads no
upload properties at all, so CI would have produced a debug-signed APK and reported success.

**A signed build has now been run end to end**, with a throwaway key, and `apksigner` reports the
throwaway certificate rather than the debug one. The wiring works.

Check any APK before handing it out:

```bash
$ANDROID_HOME/build-tools/*/apksigner verify --print-certs bati-1.0.1.apk
```

`CN=Android Debug` means the signing did not take effect and the APK must not be published — an
app shipped under the debug key can never be updated by a properly signed one.

**Do not use `keytool -printcert -jarfile` for this.** It reads v1/JAR signatures only, and
modern Gradle signs with APK Signature Scheme v2/v3, so keytool answers "unsigned" for a
perfectly signed APK. That answer is worth recognising as a false alarm.

### The failure that hid all of this

Both the local and the CI build died on `Process 'command 'node'' finished with non-zero exit
value 1`, with nothing else to go on. The cause was appending the signing properties to
`android/gradle.properties` with `>>`: Expo generates that file **without a trailing newline**, so
the first property glued itself onto the last existing line —
`expo.inlineModules.watchedDirectories=[]MYAPP_UPLOAD_STORE_FILE=...` — and autolinking then
choked on a value it could not parse. The workflow writes a newline first.

## Automating it

[`.github/workflows/pages.yml`](../.github/workflows/pages.yml) does the recurring half: it takes
the APK the release workflow built, folds it into the repository index and publishes. The release
workflow starts it as soon as the APK is on the GitHub Release, whatever happens to the Play upload. It needs
`FDROID_KEYSTORE_BASE64` and `FDROID_KEYSTORE_PASSWORD` on top of the signing secrets above, and
skips itself cleanly when they are missing.

It lives in the Pages workflow rather than its own because **a GitHub Pages site has a single
deployment**: two workflows each uploading their own artefact do not merge, the second wipes the
first. So the privacy policy and the F-Droid index are assembled together or not at all.

**It has run, and the repository is live.** The index is served and signed. The version it offers
is whatever the last release published, so this page deliberately does not name one. Read it back
yourself rather than trusting a number typed here, because the index is the only statement of what
subscribers actually see:

```bash
curl -sO https://getbati.app/fdroid/repo/index-v1.jar
unzip -p index-v1.jar index-v1.json | python3 -m json.tool | grep -A3 versionName
```

It used to read `versionCode 1`, and every build ever published claimed that same number — so no
F-Droid client could recognise a newer one, and the update mechanism the repository exists for had
never once been able to fire. `10002` is the first code that could.

## The order that makes sense

1. Generate the release keystore, back it up, add the signing secrets. *(Unblocks Play too.)*
2. Make the repository public, enable Pages. *(Unblocks the privacy policy too.)*
3. `fdroid init` locally, commit `fdroid/config.yml`, add the repo secrets.
4. Cut a release and see whether the index lands.
5. Give people the URL: `https://getbati.app/fdroid/repo`

Steps 1 and 2 are on the release path anyway. F-Droid is mostly a way of getting something back
for work that has to happen regardless.

## Submitting to the official catalogue

Separate from everything above. The self-hosted repository distributes APKs *we* build; f-droid.org
builds them itself, from source, and will not take a binary we hand it. Four things stood in the
way, three of them now cleared.

### The artwork had no licence we could grant — done

`LICENSE` used to say the MIT grant "does not, and cannot" extend to `assets/`. A reviewer reads
that and stops. The illustrations had been generated through Mammouth, an aggregator whose terms
say nothing at all about generated outputs — section 7 covers Customer Data and usage data and
stops there — and which is itself the upstream account holder, so whatever Midjourney or Google
granted went to Mammouth and no further.

Everything is regenerated against Black Forest Labs directly. The FLUX licence is explicit where
Mammouth is silent: no ownership claim over outputs, any purpose including commercial, and outputs
are not derivatives of the model. That grant follows the API key, which is now ours.
The village sprites come from FLUX.2 and from FLUX 3 Image Klein, both through the same API
account and under the same Developer Terms.
`assets/` is CC BY-SA 4.0, and `scripts/provenance.json` records model, prompt and seed for each
image so the claim can be checked rather than taken on trust.

### Expo shipped 22 prebuilt AARs — done

This was the real blocker, and it was hiding behind the Firebase one. Expo SDK 57 distributes its
native modules as **precompiled `.aar` files** in a bundled `local-maven-repo` — 22 of them, 8 MB,
with the Kotlin sources sitting unused beside them. F-Droid builds from source and rejects prebuilt
binaries, so nothing else mattered while this was true. It also meant a source-level patch to
`expo-notifications` changed nothing: the build consumed the AAR and ignored the file.

The switch is one line in `package.json`:

```json
"expo": { "autolinking": { "buildFromSource": [".*"] } }
```

The value is a list of regexes, and `.*` takes everything. Gradle goes from ~20 subprojects to 42,
`:expo-notifications` among them, and the AARs stop being used. Builds get slower; that is the
price, and it buys a build F-Droid can reproduce.

### expo-notifications pulled Firebase — solved by deletion

`com.google.firebase:firebase-messaging` is forbidden outright by the inclusion policy, and
`expo-notifications` pulled it whether or not you used push. This app never did: it scheduled one
local oath reminder and never requested a token.

The first answer was a patch script. A Gradle `exclude` cannot work — fourteen files reference FCM,
one is a `<service>` in the library manifest, and four are also on the local-notification path — so
the script deleted the push-only files and edited the shared ones to drop their FCM branch. It
worked, and it was 200 lines that had to be re-verified against every Expo SDK bump.

**The dependency went instead.** `expo-notifications` was carrying Firebase, ShortcutBadger *and*
the Play install-referrer library, for one reminder three idle days late. Removing it deleted the
patch script, the reminder, and twenty-two of the app's thirty-three Android permissions in one
move. See [gameplay/oaths.md](gameplay/oaths.md) for what the product lost.

What remains is `plugins/withAndroidTrimPermissions.js`, which drops six permissions the app
never exercises: a camera `expo-image-picker` declares and nothing opens, the dev-client's
overlay, two kept from the `expo-audio` years — the microphone and `MODIFY_AUDIO_SETTINGS` — and
the external-storage pair, which the system photo picker and the Storage Access Framework make
unnecessary.
`expo-audio` itself is gone since 2026-11-30 (the beeps are a SoundPool in `modules/bati-beeps`);
both markers stay so the next audio library cannot bring them back unseen.

`__tests__/android-permissions.test.ts` is the first guard: it scans every dependency's manifest
and fails the suite on a permission that is neither justified there, blocked in `app.json`, nor
stripped by the plugin. The list stopped being something you have to remember to look at.

It has one blind spot, and it is worth knowing rather than trusting around. It reads *npm package*
manifests; a Gradle AAR declares permissions too, and none of those are visible to it.
`androidx.work`, which `react-native-android-widget` pulls in to redraw the widget, is how
`WAKE_LOCK` and `FOREGROUND_SERVICE` shipped in every APK for months without appearing in any
list — and how `RECEIVE_BOOT_COMPLETED`, declared by no package manifest, came to sit in
`blockedPermissions` with nothing explaining it. So the release workflow diffs the built APK's
real permission list against [`fdroid/expected-permissions.txt`](../fdroid/expected-permissions.txt)
with `aapt2 dump permissions`. That file is the one that describes the artefact; the test is the
fast pre-check, and a jest case keeps the two from drifting apart.

### The signing key — decided: the break is accepted

F-Droid signs its own builds with its own key, so **nobody who installed from GitHub Releases or
from our own repository can update across to the f-droid.org listing**: Android refuses an install
whose signature differs, and uninstalling first takes the SQLite database — hero, streak, journal —
with it. This is the same failure `plugins/withAndroidLocalAppId.js` avoids in dev.

The alternative was reproducible builds plus `AllowedAPKSigningKeys`, where F-Droid rebuilds,
compares against our signed APK byte for byte, and ships *ours* so nothing breaks. **Not taken**,
deliberately: it is a large job, and the reason to be in the catalogue is to be found by people who
do **not** have the app yet. Everyone who already has it keeps the self-hosted repository, which
keeps updating exactly as it does today.

The cost is real and worth stating plainly: someone who moves from one to the other reinstalls, and
starts a new hero. There is no migration path, and adding one later means adopting reproducible
builds after all.

**Accepting the break means the app must never walk a hero into it.** The version check
([`src/updateCheck.ts`](../src/updateCheck.ts)) sends a hero to the GitHub release page, and a
tester on the f-droid.org build followed it, hit the signature refusal, and had to uninstall: only
a backup saved the hero. So the f-droid.org build has no update check at all: the recipe's
`prebuild:` writes `EXPO_PUBLIC_DISTRIBUTION=fdroid` to `.env`, `expo export:embed` (the bundling
step Gradle runs) loads it, Babel inlines it, and `UPDATE_CHECK_OFFERED`
([`src/distribution.ts`](../src/distribution.ts)) is false, which hides the Settings row and makes
`checkForUpdate()` answer null even for a hero who had switched it on. The GitHub APK and our own
repository are signed with the GitHub key and keep the check. Play is signed with it too and
could install the APK, but has no check either, for its own reason: see
[Three distributions](#three-distributions). The variable has to be in the recipe that
`fdroiddata` master holds, not only in our copy: a recipe without it is a `github` build, and
offers the update.

### The recipe

[`fdroid/fdroiddata-recipe.yml`](../fdroid/fdroiddata-recipe.yml) is our copy of the file that has
to live in a fork of `fdroiddata` as `metadata/com.guiforge.bati.yml`.

> **[MR 45076](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/45076) is merged; the flow
> below has already run.** Review reshaped the recipe (it gained `subdir: android/app` — possible
> since `android/` is committed — `gradleprops`, `scandelete`, and a Java 21 shim), and
> `fdroiddata` master is now authoritative: F-Droid's bot appends a `builds` block per tag, and
> our copy mirrors the file for reference. The original recipe this section describes is in the
> file's git history.

```bash
# 1. Fork https://gitlab.com/fdroid/fdroiddata on GitLab, then:
git clone https://gitlab.com/<your-gitlab-user>/fdroiddata.git
cd fdroiddata

# 2. Drop the recipe in, minus our explanatory comments (fdroiddata keeps its metadata terse).
grep -v '^#' ../bati/fdroid/fdroiddata-recipe.yml | sed '/^$/d' \
  > metadata/com.guiforge.bati.yml

# 3. Check it against the real category and anti-feature lists, which live in this repo.
fdroid lint com.guiforge.bati
fdroid readmeta

# 4. Build it exactly as F-Droid will. This is the step that matters, and the one nobody can skip:
#    it is the only proof the recipe works rather than merely parses.
fdroid build com.guiforge.bati:10002

# 5. Submit.
git checkout -b com.guiforge.bati
git commit -am "New App: com.guiforge.bati"
git push -u origin com.guiforge.bati
```

Then open the merge request against `fdroid/fdroiddata`. Review is done by people, so expect
questions and a wait measured in weeks; publication follows 24–48 h after it is accepted.

**A release that changes the permission list changes the listing.** F-Droid prints every
permission on the app's page, so the expeditions release (`INTERNET`, fine and coarse location,
`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `WAKE_LOCK` and `POST_NOTIFICATIONS`) is
visible to anyone who reads that page before installing. [`fdroid/expected-permissions.txt`](../fdroid/expected-permissions.txt)
is the list the release workflow diffs against `aapt2 dump permissions` on the real APK, so the
listing can never quietly gain one. The `MaintainerNotes` in
[`fdroid/fdroiddata-recipe.yml`](../fdroid/fdroiddata-recipe.yml) say what each is for, and the
privacy policy names both hosts the app talks to, each under its own switch.

**Merged on 2026-08-19, live at <https://f-droid.org/packages/com.guiforge.bati/>.** The README
and site badges point there now; the `fdroid.link/#…` repository link stays beside them because of
the signing-key break above — it is the only update path for copies installed from GitHub Releases.
The recipe carries `AutoUpdateMode: Version` + `UpdateCheckMode: Tags`, so F-Droid's bot picks up
each tag by itself; nothing to do on our side per release.

### What is actually verified

Worth being precise, because "it works" and "it compiles" are different claims.

**Verified locally**, with `buildFromSource` on and the strip applied:
`:expo-notifications:compileReleaseKotlin` and `:app:compileReleaseJavaWithJavac` both reach
`BUILD SUCCESSFUL`. The stripped module compiles, and the app compiles against it. The strip is
idempotent and re-checks itself afterwards.

A full `:app:packageRelease` also completes locally, producing an APK that reports
`versionCode='10001' versionName='1.0.1'` — the derivation in `app.config.js`, proven in an
artefact rather than in a config dump.

And the strip is confirmed where it counts: the same APK built from a pristine tree contains five
Firebase entries, and built from a stripped one contains **zero**.

**Not verified:** the oath reminder has never been fired on a device against a stripped build,
which is the failure a compiler cannot catch — a class removed at build time only explodes when
something reaches for it at runtime. Nor has this recipe been through `fdroid build
com.guiforge.bati`, which is the only thing that proves the recipe rather than the patch.

### Two failures worth not repeating

Both cost time because the log was not read.

**`OutOfMemoryError: Metaspace`.** Building 42 modules from source instead of consuming 22 AARs
means Gradle *lints* all of them too, and Expo's generated `-XX:MaxMetaspaceSize=512m` was sized
for the prebuilt case. It surfaces as three unrelated `lintVitalAnalyzeRelease` task failures, and
the real cause is one line further down — raising `-Xmx` would not have helped, because Metaspace
holds class metadata rather than objects. Fixed by `plugins/withAndroidGradleMemory.js`.

**It only appears on a cold cache.** A local `assembleRelease` had 1725 of 1857 tasks up to date,
so lint never re-ran and the machine never hit the limit — the failure was CI-only, and looked
like a CI-only problem. When checking a build-system change, `--rerun-tasks` or a `clean`, or the
cache hides exactly what you are looking for.

### A third: a green build that shipped an amputated APK

Version 2.0.0 reached the catalogue 4 MiB lighter than the GitHub APK of the same commit, with no
`libmaplibre.so`, no maplibre class in any dex, and a recap screen that closed the app on
`TurboModuleRegistry.getEnforcing('MLRNCameraModule')` (issue #64). The build said
`BUILD SUCCESSFUL in 4m 45s`.

One line of their log, 65 lines above the Gradle output, is the whole story:

```text
INFO: Removing usual suspect 'com.google.android.gms(?!…)' at
      node_modules/@maplibre/maplibre-react-native/android/build.gradle
```

MapLibre's Gradle file names `com.google.android.gms:play-services-location` inside
`if (locationEngine == "google")`, a branch this app never takes. The scanner reads the line
anyway, and `scandelete: node_modules` turns an objection into a deletion. With no
`android/build.gradle`, autolinking stops seeing a native module there and links nothing, which is
not an error to Gradle. The JS bundle kept its import.

The lesson is the shape rather than the package: **the scanner deleting a file is an INFO line, and
losing a native module is not a build failure.** So the check has to happen before the APK exists.
`__tests__/fdroid-scanignore.test.ts` reads every dependency's `android/build.gradle` against
`fdroid/suss-gradle-signatures.txt` — F-Droid's own signature list, vendored as data — and against
the local-maven-url rule that had already cost us `react-native-screens`.

The fix itself lives in this repo, not in the recipe: `scripts/strip-play-services.mjs` takes the
line out on postinstall, and the scanner runs long after `npm ci`. That placement is deliberate.
F-Droid's bot recopies the previous build block on every release, so a recipe-side fix has to be
re-argued in a merge request, while a fix here travels with the commit the bot pins.
