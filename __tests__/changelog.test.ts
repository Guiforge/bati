import * as fs from "node:fs";
import * as path from "node:path";
import appJson from "../app.json";

// `fastlane/metadata/android/<locale>/changelogs/<versionCode>.txt` is named after the integer,
// not the version string — and a missing file fails *silently*: the store entry simply has no
// release notes and nothing anywhere says so. It is the one invariant on the release path with a
// documented silent-failure mode and, until now, no test, while five siblings guarded lesser
// things (versionCode overflow, scanignore, permissions, i18n keys, seeded content).
//
// The number is easy to get wrong by hand, which is the point: it is derived here the same way
// app.config.js derives it, so a bumped version with a changelog written for the old code fails.

const ROOT = path.resolve(__dirname, "..");
const METADATA = path.join(ROOT, "fastlane", "metadata", "android");

/** Google Play truncates past this; the repo's own convention is to stay under it in every locale. */
const PLAY_CHANGELOG_LIMIT = 500;

function localeDirs(): string[] {
  return (
    fs
      .readdirSync(METADATA, { withFileTypes: true })
      // Every listing, not only those that already have a `changelogs/`: ru-RU shipped 2.12.0
      // without notes because the folder it lacked was also what put a locale on this list.
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
  );
}

/**
 * Notes written ahead of the release (`30000.txt` on the PR that starts 3.0.0) are measured the
 * day they land, not at the tag. Returns what is wrong with the files of one locale, given its
 * `<n>.txt` names and a reader; pure, so the test below can feed it a fake.
 */
function aheadProblems(
  names: string[],
  versionCode: number,
  read: (name: string) => string,
): string[] {
  return names
    .filter((f) => /^\d+\.txt$/.test(f) && Number.parseInt(f, 10) > versionCode)
    .flatMap((f) => {
      const raw = read(f);
      return [
        ...(raw.trim().length === 0 ? [`${f} is empty`] : []),
        ...(raw.length > PLAY_CHANGELOG_LIMIT ? [`${f} has ${raw.length} characters`] : []),
      ];
    });
}

describe("release changelogs", () => {
  const versionCode = appJson.expo.android.versionCode;
  const locales = localeDirs();

  test("the metadata tree still has the locales this asserts against", () => {
    // Without this, a renamed or emptied metadata tree would make every test below pass vacuously.
    expect(locales.sort()).toEqual(["de-DE", "en-US", "es-ES", "fr-FR", "ru-RU", "zh-CN"]);
  });

  test.each(localeDirs())("%s has release notes for the versionCode being shipped", (locale) => {
    const file = path.join(METADATA, locale, "changelogs", `${versionCode}.txt`);

    if (!fs.existsSync(file)) {
      throw new Error(
        `Missing ${path.relative(ROOT, file)}.\n` +
          `app.json is at version ${appJson.expo.version} (versionCode ${versionCode}), so that ` +
          `is the file name Fastlane and F-Droid look for. Write the notes before tagging: ` +
          `after the tag it is a release with a blank "What's new".`,
      );
    }

    // Untrimmed: fastlane supply uploads the file as is, and Play counts the trailing newline.
    // 2.5.0's fr-FR notes were 500 trimmed and rejected at 501.
    const raw = fs.readFileSync(file, "utf8");
    expect(raw.trim().length).toBeGreaterThan(0);
    expect(raw.length).toBeLessThanOrEqual(PLAY_CHANGELOG_LIMIT);
  });

  test("notes ahead of the versionCode are measured and present in every locale", () => {
    const dir = (l: string) => path.join(METADATA, l, "changelogs");
    const listed = (l: string) => (fs.existsSync(dir(l)) ? fs.readdirSync(dir(l)) : []);
    const ahead = (l: string) =>
      listed(l).filter((f) => /^\d+\.txt$/.test(f) && Number.parseInt(f, 10) > versionCode);
    const all = new Set(locales.flatMap(ahead));

    const missing = [...all].flatMap((f) =>
      locales.filter((l) => !listed(l).includes(f)).map((l) => `${l}/${f}`),
    );
    const problems = locales.flatMap((l) =>
      aheadProblems(listed(l), versionCode, (f) => fs.readFileSync(path.join(dir(l), f), "utf8")),
    );

    expect(missing).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("aheadProblems catches an empty and an oversized note, and ignores the shipped one", () => {
    const files: Record<string, string> = {
      "20000.txt": "x".repeat(900),
      "30000.txt": "  \n",
      "30001.txt": "x".repeat(501),
      "30002.txt": "fine",
    };
    expect(aheadProblems(Object.keys(files), 20000, (f) => files[f] ?? "")).toEqual([
      "30000.txt is empty",
      "30001.txt has 501 characters",
    ]);
  });
});
