import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CAMEO_LINGER_MS,
  CUE_MOMENTS,
  cameoLingerMs,
  LINE_LENGTH_CAP,
  MINIMUM_POOL,
  MOMENT_CAST,
  POSES_AWAITING_A_MOMENT,
  READ_MS_PER_CHAR,
  VILLAGER_IDS,
  VILLAGER_POSES,
} from "@/constants/villagers";
import de from "@/locales/de.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";
import fr from "@/locales/fr.json";
import ru from "@/locales/ru.json";

/**
 * The writing rules, enforced where a machine can enforce them.
 *
 * These are a ratchet, not a target. Every one is a bug this repo's flavour text has already
 * shipped at least once, or one the research says is the difference between a line that keeps
 * working and one that stops: a pool short enough that the rotation showed, a sentence that named
 * a number it had no business knowing, and — the silent one — an `fr` array that grew by a line
 * while `en` did not, so one index pair said two different things in two languages.
 *
 * The lines themselves live in locales/*.json, so this reads them from there. `constants/villagers.ts`
 * only says who exists and who may speak when.
 */

type Pools = Record<string, Record<string, string[]>>;
const EN = en.villagers as unknown as Pools;
const FR = fr.villagers as unknown as Pools;
const DE = de.villagers as unknown as Pools;
const ES = es.villagers as unknown as Pools;
const RU = ru.villagers as unknown as Pools;

/**
 * Every language the lines ship in. zh stays out of the shape rule: its punctuation is not
 * followed by a space, so the sentence split does not apply.
 */
const ALL = [
  ["en", EN],
  ["fr", FR],
  ["de", DE],
  ["es", ES],
  ["ru", RU],
] as const;

/** Every (villager, moment) pair the cast table says should exist. */
const PAIRS = CUE_MOMENTS.flatMap((moment) =>
  MOMENT_CAST[moment].speakers.map((villager) => [villager, moment] as const),
);

describe("villager pools", () => {
  test.each(PAIRS)("%s has lines for %s, in both languages", (villager, moment) => {
    expect(EN[villager]?.[moment]).toBeDefined();
    expect(FR[villager]?.[moment]).toBeDefined();
    expect(EN[villager]?.[moment]?.length).toBeGreaterThan(0);
    // The anti-repetition ring keys on `villager:moment:index` so it survives a language switch,
    // which only holds while `en[i]` and `fr[i]` are the same line. Different lengths means they
    // are not, and one index pair is quietly saying two different things.
    for (const [, pools] of ALL) {
      expect(pools[villager]?.[moment]).toHaveLength(EN[villager]?.[moment]?.length ?? -1);
    }
  });

  test.each(PAIRS)("%s has enough lines for %s that the rotation does not show", (v, moment) => {
    expect(EN[v]?.[moment]?.length ?? 0).toBeGreaterThanOrEqual(
      MINIMUM_POOL[MOMENT_CAST[moment].priority],
    );
  });

  test.each(PAIRS)("%s stays inside the bubble's cap for %s", (villager, moment) => {
    const cap = LINE_LENGTH_CAP[MOMENT_CAST[moment].priority];
    for (const line of ALL.flatMap(([, pools]) => pools[villager]?.[moment] ?? [])) {
      expect(line.length).toBeLessThanOrEqual(cap);
    }
  });

  /**
   * "Ambient never cites data" is not a style preference. An ambient villager has no data —
   * nothing just happened for them to have data *about* — so a number in an ambient line is
   * either invented or contradicts the counter on the same screen.
   */
  const AMBIENT = PAIRS.filter(([, m]) => MOMENT_CAST[m].priority === "ambient");
  test.each(AMBIENT)("%s cites no data at %s", (villager, moment) => {
    for (const line of ALL.flatMap(([, pools]) => pools[villager]?.[moment] ?? [])) {
      expect(line).not.toMatch(/\d/);
      expect(line).not.toContain("{{");
    }
  });

  /**
   * The hero's avatar has no fixed gender, so a French line may never agree a participle with
   * them. `tu t'es …` is the trap: it forces "arrêté" or "arrêtée" and there is no third option.
   * Explicit inclusive spellings are the other way the same mistake arrives.
   *
   * `tu es …é` is the third, and it is the one that got through: `Tu n'es pas obligé de tout
   * comprendre` shipped and was found by a person reading, on 10 September 2026, because the two
   * patterns above are the only ones that were ever checked. `être` plus a participle in -é always
   * agrees, so this needs no word list to be exact.
   *
   * Still blind to a plain adjective — `tu es prêt`, `tu es sûr`, `tu es seul` — which would need
   * one, and a list of gendered adjectives is a thing that gets widened to land a batch. That half
   * stays with whoever reads the copy.
   */
  test.each(PAIRS)("%s does not gender the hero at %s, in French", (villager, moment) => {
    for (const line of FR[villager]?.[moment] ?? []) {
      expect(line).not.toMatch(/tu t'es /i);
      expect(line).not.toMatch(/\(e\)|·e\b|é\(e\)/);
      // No `\b` after the `é`: JavaScript's `\w` is ASCII-only, so a word boundary never falls
      // after an accent and `/\w+és?\b/` silently matches nothing. A negative lookahead for a
      // letter is what actually ends the word here.
      expect(line).not.toMatch(/\btu (?:n')?es (?:pas )?[a-zà-ÿ]+é(?:es?|s)?(?![a-zà-ÿ])/i);
    }
  });

  /**
   * The metronome test.
   *
   * Every line in this layer was once built the same way: a statement, a full stop, and a second
   * short sentence commenting on the first. 80% of the 201 French lines, and all seven villagers
   * between 75% and 84% of it, which is why they read as one narrator wearing seven hats. Content
   * cannot fix that, because a reader hears rhythm before they hear vocabulary.
   *
   * So the shape is capped rather than prescribed: no pool may be more than three quarters one
   * shape. `constants/villagers.ts` says which shape each villager leans on; this only refuses
   * the uniformity, in both languages, because English drifted into the same 76%.
   *
   * Guides are exempt by construction — a one-line pool is 100% of one shape and always will be.
   * A ratchet: tighten it when the pools get more varied, never loosen it to land a batch.
   */
  const SHAPE_CAP = 0.75;
  const sentenceCount = (line: string) =>
    line
      .trim()
      .split(/(?<=[.!?…])\s+/)
      .filter(Boolean).length;

  test.each(PAIRS)("%s does not write every %s line the same shape", (villager, moment) => {
    const tooUniform: string[] = [];

    for (const [language, pools] of ALL) {
      const lines = pools[villager]?.[moment] ?? [];
      if (lines.length < MINIMUM_POOL.event) continue;

      const shapes = new Map<number, number>();
      for (const line of lines) {
        const shape = sentenceCount(line);
        shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
      }

      const share = Math.max(...shapes.values()) / lines.length;
      if (share > SHAPE_CAP) {
        tooUniform.push(`${language}: ${Math.round(share * 100)}% of ${lines.length} lines`);
      }
    }

    expect(tooUniform).toEqual([]);
  });

  /**
   * No villager says the same thing twice.
   *
   * The metronome test above measures the *shape* of a pool, so it is satisfied by a pool of
   * identical lines as long as their sentence counts are spread: six copies of one line and two
   * of another is a legal 75%. That was found by mutation on 10 September 2026 — the whole cast
   * of the champion replaced by six distinct strings, the suite still green — and it is the one
   * hole through which generated copy walks in, because repetition is what a generator produces
   * and what every other check here happens to tolerate.
   *
   * Across a villager rather than inside a pool: the rotation ring keys on `villager:moment:index`
   * and never crosses moments, so the same sentence in two of a villager's pools is two chances to
   * hear it in one session.
   */
  test.each(VILLAGER_IDS)("%s never says the same line twice", (villager) => {
    const repeated: string[] = [];
    for (const [language, pools] of ALL) {
      const seen = new Set<string>();
      for (const line of Object.values(pools[villager] ?? {}).flat()) {
        if (seen.has(line)) repeated.push(`${language}: ${line.slice(0, 70)}`);
        seen.add(line);
      }
    }

    expect(repeated).toEqual([]);
  });

  /** A pool nobody is cast to speak is content that can never appear. */
  test("no villager carries a pool for a moment they never speak", () => {
    const expected = new Set(PAIRS.map(([v, m]) => `${v}.${m}`));
    const orphans: string[] = [];
    for (const villager of VILLAGER_IDS) {
      for (const moment of Object.keys(EN[villager] ?? {})) {
        if (!expected.has(`${villager}.${moment}`)) orphans.push(`${villager}.${moment}`);
      }
    }
    expect(orphans).toEqual([]);
  });
});

describe("villager cast", () => {
  test.each(CUE_MOMENTS)("%s has at least one speaker, and all of them exist", (moment) => {
    const { speakers } = MOMENT_CAST[moment];
    expect(speakers.length).toBeGreaterThan(0);
    for (const id of speakers) {
      expect(VILLAGER_IDS).toContain(id);
    }
  });

  /**
   * Art with no reader is the failure mode AGENTS.md calls out by name: knip cannot see it (the
   * module is imported), coverage cannot (the asset map counts as a hit), and the only question
   * that finds it is "who consumes this?". So the answer is written down and checked both ways —
   * a pose cannot quietly stay unused, and cannot quietly stay on the waiting list once wired.
   */
  test("every pose is either cued by a moment or listed as waiting for one", () => {
    const cued = new Set(CUE_MOMENTS.map((moment) => MOMENT_CAST[moment].pose));
    const waiting = new Set(POSES_AWAITING_A_MOMENT);

    for (const pose of VILLAGER_POSES) {
      expect(cued.has(pose) || waiting.has(pose)).toBe(true);
      expect(cued.has(pose) && waiting.has(pose)).toBe(false);
    }
  });
});

describe("how long a bubble stays", () => {
  test("a short line keeps its floor, a long one gets its reading time", () => {
    expect(cameoLingerMs("Hi.", "ambient")).toBe(CAMEO_LINGER_MS.ambient);
    const long = "x".repeat(LINE_LENGTH_CAP.guide);
    expect(cameoLingerMs(long, "guide")).toBe(LINE_LENGTH_CAP.guide * READ_MS_PER_CHAR);
    expect(cameoLingerMs(long, "guide")).toBeGreaterThan(CAMEO_LINGER_MS.guide);
  });
});

describe("one villager registry", () => {
  const root = path.join(__dirname, "..");
  const actorDir = path.join(root, "content", "village", "actors");
  const homes: Record<string, string> = {};
  for (const f of fs.readdirSync(actorDir)) {
    if (!f.endsWith(".json") || f === "styles.json") continue;
    const actor = JSON.parse(fs.readFileSync(path.join(actorDir, f), "utf8")) as {
      id?: unknown;
      home?: unknown;
      lines?: unknown;
    };
    assert(typeof actor.id === "string" && typeof actor.home === "string", f);
    // an extra (`lines: null`, G8L-27) is no villager: no name, no line, not in the cast
    if (actor.lines !== null) homes[actor.id] = actor.home;
  }
  assert(Object.keys(homes).length > 0);

  // Maps id -> "building:<building column>" from every 4-column cast row.
  const castTable = (text: string) => {
    const out: Record<string, string> = {};
    for (const line of text.split("\n")) {
      const cells = line
        .replace(/^\s*\*?\s*/, "")
        .split("|")
        .map((c) => c.trim());
      const id = /^`(\w+)`$/.exec(cells[1] ?? "")?.[1];
      const building = /^`(\w+)`$/.exec(cells[3] ?? "")?.[1];
      if (id && building) out[id] = `building:${building}`;
    }
    return out;
  };

  test("VILLAGER_IDS is exactly the set of actor ids", () => {
    expect([...VILLAGER_IDS].sort()).toEqual(Object.keys(homes).sort());
  });

  test("the cast table in constants/villagers.ts gives each villager their actor home", () => {
    const text = fs.readFileSync(path.join(root, "constants", "villagers.ts"), "utf8");
    expect(castTable(text)).toEqual(homes);
  });

  test("the cast table in docs/gameplay/villagers.md gives each villager their actor home", () => {
    const text = fs.readFileSync(path.join(root, "docs", "gameplay", "villagers.md"), "utf8");
    const section = text.split("## The cast")[1]?.split(/\n## /)[0];
    assert(section);
    expect(castTable(section)).toEqual(homes);
  });
});
