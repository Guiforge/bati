import * as fs from "node:fs";
import * as path from "node:path";
import { TOKEN } from "./helpers/villageCopy";

// Four rules the locale files drifted on, kept from drifting again.
//
// They are a ratchet, like the permissions test: the fix is to write the string
// correctly, never to widen the rule so a build passes.
//
// 1. One apostrophe. fr.json mixed 18 curly (’) against 378 straight ('), often in
//    the same screen — onboarding.save_error wrote "d’enregistrer" while
//    exercise_editor.save_failed wrote "d'enregistrer". Straight is the form both
//    files now use. Flipping the whole project to ’ later is one sed plus the
//    constant below; mixing the two is what this forbids.
//
// 2. One ellipsis. "Chargement..." and "Lancement…" shipped side by side. The real
//    character wins: three periods are a typewriter workaround.
//
// 3. No em dash, in any language, on any surface a person reads. The rule started
//    narrower: French uses the tiret cadratin for dialogue and, in pairs, to isolate
//    an incise, so the first version of this test counted rather than banned, and
//    exempted English where the medial hinge is correct usage. It was widened by
//    decision, not by drift — the objection was never that the construction is
//    ungrammatical in English, it is that its frequency reads as machine-written
//    whatever any single dash is doing. A comma, a colon, a full stop or a pair of
//    brackets says the same thing and never has to be defended.
//
// 4. One form of address per surface. The app says `tu`; the privacy policy and the
//    safety notices say `vous`, because one is a game speaking to a hero and the
//    other is a document addressing a user. Thirteen strings had drifted across the
//    line, and the GPS work added two more before this was written down. The rule is
//    the allowlist below, and widening it is a decision about which surface a screen
//    belongs to, never a way to land a string.

const ROOT = path.resolve(__dirname, "..");
const LOCALES = path.join(ROOT, "locales");

/**
 * Every file outside `locales/` that a person actually reads: the front page, the policy, the
 * repository's own pages, the store listing including its published release notes, and
 * `app.json`. Add a file here the day a new one starts carrying prose, because nothing else
 * will notice.
 *
 * `app.json` is on the list for the two widget entries, and `locales/native/` for their
 * translations and the iOS permission prompt: the Android widget picker and the OS read those,
 * never `t()`, so none of them passes through `locales/*.json`. The widget entries shipped a dash
 * for months. Checking the source rather than the prebuild output is deliberate: these files are
 * the single writers, they are what a person edits, and `ci.yml`'s prebuild-and-diff step is
 * what proves the committed resources still match them.
 */
function sourceFiles(...roots: string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (full.endsWith(".tsx") || full.endsWith(".ts")) out.push(full);
    }
  };
  for (const root of roots) walk(root);
  return out;
}

function readerFacingFiles(): string[] {
  const listings = fs
    .readdirSync(path.join(ROOT, "fastlane", "metadata", "android"))
    .flatMap((locale) => {
      const dir = path.join("fastlane", "metadata", "android", locale);
      const changelogs = path.join(ROOT, dir, "changelogs");
      return [
        path.join(dir, "full_description.txt"),
        path.join(dir, "short_description.txt"),
        path.join(dir, "title.txt"),
        ...(fs.existsSync(changelogs)
          ? fs.readdirSync(changelogs).map((f) => path.join(dir, "changelogs", f))
          : []),
      ];
    });

  return [
    "app.json",
    // The widget picker and the iOS permission prompt, in every language.
    ...fs
      .readdirSync(path.join(ROOT, "locales", "native"))
      .map((f) => path.join("locales", "native", f)),
    "README.md",
    "CONTRIBUTING.md",
    "SECURITY.md",
    "docs/legal/index.html",
    "docs/legal/privacy.md",
    ...listings,
  ].filter((f) => fs.existsSync(path.join(ROOT, f)));
}

const APOSTROPHE = "'"; // the form both locale files use; ’ is the banned one here
const BANNED_APOSTROPHE = "’";
const EM_DASH = "—";

type Entry = { key: string; value: string };

function collect(node: unknown, trail: string, out: Entry[]): void {
  if (typeof node === "string") {
    out.push({ key: trail, value: node });
    return;
  }
  if (Array.isArray(node)) {
    for (const [i, child] of node.entries()) {
      collect(child, `${trail}[${i}]`, out);
    }
    return;
  }
  if (node && typeof node === "object") {
    for (const [k, child] of Object.entries(node)) {
      collect(child, trail ? `${trail}.${k}` : k, out);
    }
  }
}

function entriesOf(file: string): Entry[] {
  const out: Entry[] = [];
  collect(JSON.parse(fs.readFileSync(path.join(LOCALES, file), "utf8")), "", out);
  return out;
}

function offenders(file: string, predicate: (value: string) => boolean): string[] {
  return entriesOf(file)
    .filter((e) => predicate(e.value))
    .map((e) => `${file} → ${e.key}: ${e.value.slice(0, 70)}`);
}

describe("locale typography", () => {
  it.each(["fr.json", "en.json", "de.json", "es.json", "ru.json", "zh.json"])(
    "%s never uses the curly apostrophe",
    (file) => {
      expect(offenders(file, (v) => v.includes(BANNED_APOSTROPHE))).toEqual([]);
    },
  );

  it.each(["fr.json", "en.json"])("%s uses one apostrophe, not two", (file) => {
    expect(offenders(file, (v) => v.includes(BANNED_APOSTROPHE))).toEqual([]);
    // and the chosen one is actually in use, so a future sed cannot silently invert
    // the rule by emptying the file of apostrophes altogether
    expect(fs.readFileSync(path.join(LOCALES, file), "utf8")).toContain(APOSTROPHE);
  });

  it.each(["fr.json", "en.json", "de.json", "es.json", "ru.json", "zh.json"])(
    "%s spells an ellipsis with one character",
    (file) => {
      expect(offenders(file, (v) => v.includes("..."))).toEqual([]);
    },
  );

  // `ru.json` is off this list on purpose. In Russian the dash is the verb: «Bati — не тренер» has
  // no "is" to carry the sentence, and the 1956 punctuation rules (§ 164) require the dash between
  // a noun subject and a noun predicate. Banning it there would ban the grammar, not a habit. The
  // ban still covers the Russian of the store listing and of `locales/native/`: none of it needs one.
  // Chinese is on the list: the em dash pair (——) is as much a tic there as anywhere else, and a
  // comma, a colon or a full stop does the same work.
  it.each(["fr.json", "en.json", "de.json", "es.json", "zh.json"])(
    "%s uses no em dash at all",
    (file) => {
      expect(offenders(file, (v) => v.includes(EM_DASH))).toEqual([]);
    },
  );

  /**
   * The hero has no fixed gender, and Spanish agrees its adjectives. "¡Bienvenido!", "Estoy listo",
   * "Tranquilo" and "¡Quieto!" all shipped in the first Spanish draft, each deciding the hero was a
   * man. These are the words that only ever describe the person being spoken to; a list of every
   * gendered adjective would be widened to land a batch, so the rest stays with whoever reads it.
   * The policy and the safety notices are exempt, the way they are for `vous`: they may say
   * "embarazada" because they are about a body, not about the hero.
   */
  it("es.json never gives the hero a gender", () => {
    // "la bienvenida" is the noun: "dar la bienvenida" welcomes without an adjective.
    const GENDERED =
      /\b((?<!la )bienvenid[oa]s?|quiet[oa]|tranquil[oa]|cansad[oa]|preparad[oa]|agotad[oa])\b/i;
    const drifted = entriesOf("es.json")
      .filter((e) => !e.key.startsWith("privacy.") && !e.key.startsWith("safety."))
      // The watcher reports on a road, which may well be quiet.
      .filter((e) => !e.key.startsWith("villagers.watcher.boss_defeated"))
      .filter((e) => GENDERED.test(e.value))
      .map((e) => `${e.key}: ${e.value}`);

    expect(drifted).toEqual([]);
  });

  /**
   * Rule 4. Two surfaces are allowed `vous`: the privacy policy and the safety notices. Every other
   * French string is the game talking to a hero. A plural imperative at the start of a sentence
   * ("Jurez plus bas") is the form that slipped through last, so it is matched alongside the
   * pronouns; the three capitalised words that end in -ez without being verbs are named.
   */
  const VOUS_SURFACES = ["privacy.", "safety."];
  const VOUS = /\b(vous|votre|vos)\b|(?:^|[.!?:] )(?!Chez\b|Assez\b|Nez\b)[A-ZÉ][a-zé]+ez\b/;

  it("fr.json says tu everywhere but the policy and the safety notices", () => {
    const drifted = entriesOf("fr.json")
      .filter((e) => !VOUS_SURFACES.some((prefix) => e.key.startsWith(prefix)))
      // The duo's rule speaks to the two players at once: a plural, not a formal "vous". Guillaume's
      // own sentence (multiplayer lot 1, decision 4), kept word for word.
      .filter((e) => e.key !== "duo.rule")
      .filter((e) => VOUS.test(e.value))
      .map((e) => `${e.key}: ${e.value.slice(0, 70)}`);

    expect(drifted).toEqual([]);
  });

  /**
   * The blind spot the first sweep had: `t("key", "fallback")` puts an English string in a `.tsx`,
   * where neither the locale scan nor the reader-facing one can see it. Ten of them still carried
   * a dash after every locale file was clean, and a fallback is what a hero reads the moment a key
   * goes missing.
   *
   * Only the dash. Asserting that a fallback equals its key would be the stronger rule and it
   * fails today on 33 call sites, which is a real finding and a separate decision: those never
   * render while `i18n-keys.test.ts` holds both files to the same keys.
   */
  it("no inline fallback uses an em dash", () => {
    const offending: string[] = [];

    for (const file of sourceFiles(path.join(ROOT, "app"), path.join(ROOT, "components"))) {
      const source = fs.readFileSync(file, "utf8");
      for (const match of source.matchAll(/t\(\s*"([\w.]+)"\s*,\s*"([^"]*)"/g)) {
        const [, key, fallback] = match;
        if (fallback?.includes(EM_DASH)) offending.push(`${path.relative(ROOT, file)} → ${key}`);
      }
    }

    expect(offending).toEqual([]);
  });

  /**
   * The same blind spot, one directory over: `constants/` holds pools of prose the app draws
   * from — the rest-day suggestion on Home, the empty-handed line on the victory screen, the
   * village's flavour text — and twelve of those strings carried a dash while every scan above
   * was green. They are literals in a `.ts`, so no locale file, no `t()` call and no reader-facing
   * path could see them.
   *
   * Comments are stripped first: this file's own prose, and the repo's, is out of the ban.
   */
  it("no constant string uses an em dash", () => {
    const dir = path.join(ROOT, "constants");
    const offending = fs
      .readdirSync(dir)
      .filter((file) => file.endsWith(".ts"))
      // `distanceFormat.ts` returns "—" as its null reading: a table glyph for a distance that
      // does not exist, never a hinge inside a sentence. The only name on this list.
      .filter((file) => file !== "distanceFormat.ts")
      .flatMap((file) => {
        const body = fs
          .readFileSync(path.join(dir, file), "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/\/\/.*$/gm, "");
        return [...body.matchAll(/"(?:[^"\\\n]|\\.)*"/g)]
          .filter((match) => match[0].includes(EM_DASH))
          .map((match) => `constants/${file}: ${match[0].slice(0, 70)}`);
      });

    expect(offending).toEqual([]);
  });

  /**
   * The same blind spot, in `db/` and `src/`: the path names, the widget, the crash-report mail
   * body. A tokenising scan rather than a regex over the raw text, so a comment is skipped and a
   * `//` inside a URL string is not mistaken for one, and all three literal forms are read.
   */
  it("no string literal in db/ or src/ uses an em dash", () => {
    const offending = sourceFiles(path.join(ROOT, "db"), path.join(ROOT, "src")).flatMap((file) =>
      [...fs.readFileSync(file, "utf8").matchAll(TOKEN)]
        .map((m) => m[0])
        .filter((tok) => !tok.startsWith("/") && tok.includes(EM_DASH))
        .map((tok) => `${path.relative(ROOT, file)}: ${tok.slice(0, 70)}`),
    );

    expect(offending).toEqual([]);
  });

  /**
   * The same scan over the rest of the app's source: the village's tier names, the feast and
   * record texts, the stores' toasts. `app/dev.tsx` is the one name on the list, a developer
   * tool no hero opens whose strings are English notes to the person holding the phone. Blind
   * spot: JSX text between tags is not a literal, so it needs `t()` or a reviewer.
   */
  it("no string literal in app/, components/, hooks/ or stores/ uses an em dash", () => {
    const offending = sourceFiles(
      ...["app", "components", "hooks", "stores"].map((d) => path.join(ROOT, d)),
    )
      .filter((file) => path.relative(ROOT, file) !== path.join("app", "dev.tsx"))
      .flatMap((file) =>
        [...fs.readFileSync(file, "utf8").matchAll(TOKEN)]
          .map((m) => m[0])
          .filter((tok) => !tok.startsWith("/") && tok.includes(EM_DASH))
          .map((tok) => `${path.relative(ROOT, file)}: ${tok.slice(0, 70)}`),
      );

    expect(offending).toEqual([]);
  });

  /**
   * The hero has no fixed gender in French either. 2026-09-10 fixed the XP masculine and the
   * 2026-10-03 pass found "entraîné" (in `constants/restMessages.ts`, hence the second source
   * below), "agacé" and "XP gagnée" back. Only the shapes that can
   * only describe the hero are matched: "tu es/t'es + participle" and the reflexive perfect
   * "tu t'es + participle". "Tu as" + participle agrees with nothing, and a noun in -é
   * ("l'été", "la santé") never follows "t'es" or "tu es" directly. A participle that is
   * legitimately invariable ("t'es prêt" is gendered, "t'es arrivé" is too) is never exempt.
   * (`\b` is ASCII-only in JS and never fires after an "é", hence the lookahead.) Blind spot:
   * "t'a + participle" ("qui t'a agacé") agrees only when `te` is a direct object, which a
   * regex cannot tell from "elle t'a rapporté", so that shape stays a reviewer's job.
   */
  it("French copy never gives the hero a gender", () => {
    const GENDERED =
      /\b(?:t'es|tu es|tu t'es|t'étais|tu étais)\s+(?:[a-zà-ÿ]+\s+)?(?:[a-zà-ÿ]+(?:é|ée|és|ées|i|ie|is|ies|u|ue|us|ues)|prête?)(?![a-zà-ÿ])/i;
    // adjectives of the form that are not gendered or are not participles
    const NOT_GENDERED =
      /\b(?:t'es|tu es)\s+(?:ici|ainsi|aussi|ensuite|ok|ou|su|plus|pas|si|vu\b)/i;
    // The prose pools in `constants/` carry French literals no locale file sees. The shapes above
    // are French-only, so the other languages' literals pass through untouched.
    const constants = fs
      .readdirSync(path.join(ROOT, "constants"))
      .filter((file) => file.endsWith(".ts"))
      .flatMap((file) =>
        [
          ...fs
            .readFileSync(path.join(ROOT, "constants", file), "utf8")
            .matchAll(/"(?:[^"\\\n]|\\.)*"/g),
        ].map((m) => ({ key: `constants/${file}`, value: m[0] })),
      );
    const drifted = [...entriesOf("fr.json"), ...constants]
      .filter((e) => !e.key.startsWith("privacy.") && !e.key.startsWith("safety."))
      .filter((e) => GENDERED.test(e.value) && !NOT_GENDERED.test(e.value))
      .map((e) => `${e.key}: ${e.value.slice(0, 70)}`);

    expect(drifted).toEqual([]);
  });

  /**
   * Seed content is the third surface, and it was invisible to all of the above: an exercise or
   * quest description lives in a `drizzle/*.sql` string, reaches the hero through the database,
   * and no locale scan can see it. `0041` shipped three movement instructions with a dash and a
   * `vous` in them, on a branch whose whole point was the outing they describe.
   *
   * A ratchet, like `seed-migration-guard.test.ts`: the seven migrations below carry the same
   * debt and are named rather than fixed, because their rows are already in every installed
   * database. Editing those files changes nothing for a hero who has them; only a new migration
   * would, and that is a copy pass in two languages, not a lint fix. Never add a file to this
   * list. SQL line comments are code, and are skipped like every other comment in the repo.
   */
  const SEED_DEBT = [
    "0006_content_expansion.sql",
    "0016_seed_new_quests.sql",
    "0017_seed_adventures.sql",
    "0024_mobility_branch.sql",
    "0029_fr_tutoiement.sql",
    "0032_calisthenics_rungs.sql",
    "0033_calisthenics_summits.sql",
  ];

  it("no seeded string uses an em dash", () => {
    const dir = path.join(ROOT, "drizzle");
    const offending = fs
      .readdirSync(dir)
      .filter((file) => file.endsWith(".sql") && !SEED_DEBT.includes(file))
      .flatMap((file) => {
        const body = fs
          .readFileSync(path.join(dir, file), "utf8")
          .split("\n")
          .filter((line) => !line.trimStart().startsWith("--"))
          .join("\n");
        return [...body.matchAll(/'((?:[^']|'')*)'/g)]
          .filter((match) => match[1]?.includes(EM_DASH))
          .map(() => file);
      });

    expect(offending).toEqual([]);
  });

  it("no reader-facing file uses an em dash", () => {
    const offending = readerFacingFiles()
      .map((file) => ({ file, text: fs.readFileSync(path.join(ROOT, file), "utf8") }))
      .filter(({ text }) => text.includes(EM_DASH))
      .map(({ file, text }) => {
        const line = text.split("\n").findIndex((l) => l.includes(EM_DASH)) + 1;
        return `${file}:${line}`;
      });

    expect(offending).toEqual([]);
  });
});

// Voices: what the villagers, the bosses and the reminders say. Two ratchets, per language, each
// with a frozen list of the violations that existed when the rule landed (lore v5, plan 4.2 and
// 4.3). The list only shrinks: a new violation fails, and so does an entry that no longer
// violates, so fixing a line forces its removal. Regenerate after a fix with
// `UPDATE_VOICE_RATCHET=1 npx jest locale-style`, and read the diff: it may only remove lines.
const VOICE_LANGS = ["fr", "en", "de", "es", "ru", "zh"] as const;
type VoiceLang = (typeof VOICE_LANGS)[number];
const VOICE_PREFIXES = ["villagers.", "bosses.", "boss.", "reminders.", "village.flavour"];
const FROZEN_FILE = path.join(__dirname, "helpers", "voiceRatchet.json");

/** `!` (and its Spanish and Chinese forms) is the boss's rage and nothing else's. */
const BANG: Record<VoiceLang, RegExp> = {
  fr: /!/,
  en: /!/,
  de: /!/,
  es: /[!¡]/,
  ru: /!/,
  zh: /[!！]/,
};
const BANG_ALLOWED = /^bosses\.[^.]+\.enrage/;

/**
 * No death, no threat (plan 4.3). `\b` only knows ASCII in JavaScript, so the bounds are written
 * out with `\p{L}` and the `u` flag; Chinese has no word boundary, so it has none.
 */
const w = (alt: string) => new RegExp(`(?<!\\p{L})(?:${alt})(?!\\p{L})`, "iu");
const DEATH: Record<VoiceLang, RegExp> = {
  fr: w(
    "tuer|tue|tues|tuent|tué|tuée|tués|tuées|mourir|meurs|meurt|meurent|mort|morte|morts|mortes|cadavres?|sang",
  ),
  en: w(
    "kill|kills|killed|killing|killer|die|dies|died|dying|dead|death|deadly|corpses?|blood|bloody|murder",
  ),
  de: w(
    "töten|tötet|töte|getötet|sterben|stirbt|starb|gestorben|tot|tote|toten|toter|tod|leichen?|blut",
  ),
  es: w(
    "matar|mato|matas|mata|matan|mató|matado|morir|muere|mueren|murió|muerto|muerta|muertos|muertas|muerte|cadáver|cadáveres|sangre",
  ),
  ru: w(
    "убить|убит\\p{L}*|убей\\p{L}*|убий\\p{L}*|умереть|умер\\p{L}*|умира\\p{L}*|мёртв\\p{L}*|мертв\\p{L}*|смерть|смерти|трупы?|труп\\p{L}*|кровь|крови|кровью",
  ),
  zh: /[杀死尸血]/u,
};

/** Written exemptions, plan 4.3 (v4's, kept as they were). Each is a place where the word is the point. */
const DEATH_EXEMPT: RegExp[] = [
  /^villagers\.[^.]+\.pain_/, // pain stops the session, and says what hurts
  /\.safety_line/, // the safety line names the real thing
  /\.rest_messages/, // rest messages talk about bodies and recovery
  /^villagers\.herbalist\.rest\[5\]$/, // the herbalist's one line about blood and healing
  /^session\.below_last_comeback/, // outside the voice prefixes today, kept for when it moves
  /^home\.break_offer/, // same
  /^journal\.lead_rest_lit$/, // same
  /^journal\.lead_rest_out_/, // same
];

function inVoices(key: string): boolean {
  return VOICE_PREFIXES.some((p) => key.startsWith(p));
}

/** The checkers, exported to the witness tests below so they run the code the real tests do. */
function bangViolation(lang: VoiceLang, key: string, value: string): boolean {
  return inVoices(key) && !BANG_ALLOWED.test(key) && BANG[lang].test(value);
}
function deathViolation(lang: VoiceLang, key: string, value: string): boolean {
  return inVoices(key) && !DEATH_EXEMPT.some((r) => r.test(key)) && DEATH[lang].test(value);
}

function voiceViolations(
  check: (lang: VoiceLang, key: string, value: string) => boolean,
): string[] {
  return VOICE_LANGS.flatMap((lang) =>
    entriesOf(`${lang}.json`)
      .filter((e) => check(lang, e.key, e.value))
      .map((e) => `${lang}:${e.key}`),
  );
}

type Frozen = { bang: string[]; death: string[] };
const FROZEN: Frozen = fs.existsSync(FROZEN_FILE)
  ? JSON.parse(fs.readFileSync(FROZEN_FILE, "utf8"))
  : { bang: [], death: [] };

describe("voice ratchet", () => {
  const found = {
    bang: voiceViolations(bangViolation),
    death: voiceViolations(deathViolation),
  };

  if (process.env.UPDATE_VOICE_RATCHET === "1") {
    fs.writeFileSync(FROZEN_FILE, `${JSON.stringify(found, null, 2)}\n`);
    FROZEN.bang = found.bang;
    FROZEN.death = found.death;
  }

  it.each(["bang", "death"] as const)(
    "%s: no new violation, and none left in the frozen list",
    (rule) => {
      const frozen = new Set(FROZEN[rule]);
      const now = new Set(found[rule]);
      expect([...now].filter((v) => !frozen.has(v))).toEqual([]);
      // A fixed line must leave the list, or the list stops shrinking.
      expect([...frozen].filter((v) => !now.has(v))).toEqual([]);
    },
  );

  // One witness per language: a sentence that must be refused, run through the real checker.
  it.each([
    ["fr", "Le dragon va te tuer ce soir."],
    ["en", "The road is dead quiet and the blood is cold."],
    ["de", "Der Baron will dich töten."],
    ["es", "El rey quiere matar al pueblo."],
    ["ru", "Дракон хочет убить тебя."],
    ["ru", "Здесь лежит труп."],
    ["zh", "龙想杀了你。"],
  ] as const)("the %s death list refuses %s", (lang, sentence) => {
    expect(deathViolation(lang, "bosses.x.idle[0]", sentence)).toBe(true);
    // The same sentence is fine outside the voices, and under an exemption.
    expect(deathViolation(lang, "settings.title", sentence)).toBe(false);
    expect(deathViolation(lang, "villagers.herbalist.rest[5]", sentence)).toBe(false);
  });

  it("the bang rule refuses ! outside enrage and allows it inside", () => {
    expect(bangViolation("fr", "villagers.smith.greeting[0]", "Salut !")).toBe(true);
    expect(bangViolation("es", "villagers.smith.greeting[0]", "¡Hola")).toBe(true);
    expect(bangViolation("zh", "bosses.x.crit[0]", "好！")).toBe(true);
    expect(bangViolation("fr", "bosses.x.enrage[0]", "Assez !")).toBe(false);
  });

  it("no Bati+ in the voices", () => {
    const hits = VOICE_LANGS.flatMap((lang) =>
      entriesOf(`${lang}.json`)
        .filter((e) => inVoices(e.key) && e.value.includes("Bati+"))
        .map((e) => `${lang}:${e.key}`),
    );
    expect(hits).toEqual([]);
  });
});
