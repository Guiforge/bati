import { ADVENTURE_ASSETS, type AdventureAssetKey } from "@/constants/assetMap";
import { invalidateAdventures } from "@/db/adventures";
import {
  BOSS_ART_STATES,
  BOSS_LINE_MOMENTS,
  type BossArt,
  type BossArtState,
  clip,
  type HeroBossLines,
  MAX_BOSS_LINE,
  MAX_BOSS_LINES,
  MAX_BOSS_NAME,
  noBossLines,
} from "@/db/bossVoice";
import { type TransactionTx, transactionOrFallback } from "@/db/client";
import { invalidateExercisesCache, listExercises, officialByName } from "@/db/exercises";
import {
  fileHeroAdventure,
  findHeroAdventureByUuid,
  type HeroAdventureDraft,
  hasActiveRun,
  listMonsters,
  loadHeroAdventureDraft,
  MAX_DESCRIPTION,
  MAX_STEP_TEXT,
  MAX_STEPS,
  MAX_TITLE,
  MIN_STEPS,
  type Monster,
} from "@/db/heroAdventures";
import {
  createHeroBoss,
  getHeroBossByUuid,
  type HeroBoss,
  type HeroBossDraft,
} from "@/db/heroBosses";
import {
  getQuestTemplateById,
  invalidateQuestTemplates,
  isUserQuest,
  listQuestTemplates,
  type QuestTemplate,
} from "@/db/quests";
import { type MuscleCode, muscleCodes } from "@/db/schema";
import { uuidv7 } from "@/db/uuid";
import { localizedTitle, seededLanguage } from "@/src/i18n/localized";
import {
  type Arrivals,
  arrivals,
  fileStem,
  isRecord,
  MAX_FILE_BYTES,
  name,
  parseQuestBody,
  parseQuestData,
  type QuestBody,
  type QuestFile,
  QuestFileError,
  questToFile,
  refuseRepeatedUuids,
  safeImage,
  shareJsonFile,
  text,
  uuid,
  writeImportedQuest,
} from "@/src/questFile";
import type { AppLanguage } from "@/stores/settings";

/**
 * An adventure the hero wrote, as a file another phone can open: a quest file with a cover, an end
 * and up to eight quests in it. A seed quest travels by its English title, a hero quest travels
 * whole (its own movements and their photos inside), exactly the `quest` + `slots` of a quest file.
 *
 * Nothing else travels: no run, no victory, no boss HP, weakness or resistance (recomputed from the
 * monster on arrival), no sort order, no sender, no date. The file is someone else's bytes on
 * arrival, so every field of it is read by name into a fresh object (`parseAdventureData`).
 *
 * The format was frozen at version 1 before its first release (2.13.0). From then on a change is an
 * optional field read by its name: an older Bati ignores it, a file without it is unchanged. `VERSION`
 * moves only for a field an older Bati must refuse rather than misread, and then it is "newer".
 */
const KIND = "bati-adventure";
const VERSION = 1;
/** Files the unreleased dev builds wrote with a voice as 2: the same shape, still read. */
const LAST_READABLE = 2;
/** A bundled art key or a boss key: never a path, never a URL. */
const KEY_RE = /^[a-z0-9_]{1,64}$/;
/** What a photo the file does not carry reads as, in the receiver's quest. */
export const PLACEHOLDER = "assets/placeholder.jpg";

export type AdventureFile = {
  kind: typeof KIND;
  version: typeof VERSION;
  adventure: {
    /** uuid v7, the row's `adventures.uuid`. */
    uuid: string;
    /** One text: the hero writes once, the row repeats it in four columns. */
    title: string;
    description: string;
    /**
     * An `ADVENTURE_ASSETS` key, never a picture. For an adventure with a photo cover it is the
     * bundled cover kept as the fallback, so a Bati that predates `photo` shows a real cover.
     */
    cover: string | null;
    /**
     * The hero's own cover photo, a `data:` image `safeImage` vouches for. Optional and read by
     * name, so an older version ignores it and a file without one is unchanged (still version 1 or 2:
     * a version 3 would have told older builds to update for a picture).
     */
    photo?: string;
    end:
      | { kind: "route" }
      | {
          kind: "boss";
          monster: string;
          name?: string;
          lines?: HeroBossLines;
          /**
           * The hero's own pictures of their boss, by form, each a `data:` image `safeImage` vouches
           * for. Optional and read by name like `photo`: an older Bati ignores it and shows the
           * painted monster, a file without it is unchanged.
           */
          art?: BossArt;
          /** The boss's weakness and resistance when the hero chose them; a muscle this version lacks reads as none. */
          weakness?: MuscleCode;
          resistance?: MuscleCode;
          /**
           * The boss's own uuid (`hero_bosses.uuid`): a receiver that already holds it keeps its
           * copy, as for a quest. A file without one (from a dev build) names the boss after the adventure.
           */
          bossUuid?: string;
        };
  };
  steps: {
    quest: { official: string } | { own: QuestBody };
    /** "Before you set out". */
    narrative: string;
    /** "On the way back". */
    outro: string;
  }[];
};

export type BossEnd = Extract<AdventureFile["adventure"]["end"], { kind: "boss" }>;

/**
 * What a pack lists once (`src/packFile.ts`), by uuid: its adventures name a hero quest and a hero
 * boss as `{ ref }` instead of carrying each one whole in every step.
 */
export type Owned = {
  quests: ReadonlyMap<string, QuestBody>;
  bosses: ReadonlyMap<string, BossEnd>;
};

/** Every reason a file is refused. The screen says each one as `adventures.import_<reason>`. */
export const ADVENTURE_FILE_REFUSALS = [
  "unreadable",
  "not_an_adventure",
  "newer",
  "unknown_quest",
] as const;

export class AdventureFileError extends Error {
  readonly reason: (typeof ADVENTURE_FILE_REFUSALS)[number];
  constructor(reason: AdventureFileError["reason"]) {
    super(`Adventure file refused: ${reason}`);
    this.reason = reason;
  }
}

// ---------------------------------------------------------------------------------------------
// Reading. Everything below reads a file from someone else, so nothing in it is trusted.
// ---------------------------------------------------------------------------------------------

const FROM_QUEST_REASON: Record<QuestFileError["reason"], AdventureFileError["reason"]> = {
  unreadable: "unreadable",
  not_a_quest: "not_an_adventure",
  newer: "newer",
  unknown_movement: "not_an_adventure",
};

function key(value: unknown): string {
  if (typeof value !== "string" || !KEY_RE.test(value))
    throw new AdventureFileError("not_an_adventure");
  return value;
}

/** A pack's step names its hero quest; an adventure file's carries it. Neither reads the other's form. */
function stepQuest(
  q: Record<string, unknown>,
  owned?: Owned,
): AdventureFile["steps"][number]["quest"] {
  const official = Object.hasOwn(q, "official");
  if (official === Object.hasOwn(q, owned ? "ref" : "own")) {
    throw new AdventureFileError("not_an_adventure");
  }
  if (official) return { official: name(q.official) };
  if (!owned) return { own: parseQuestBody(q.own) };
  const listed = owned.quests.get(uuid(q.ref));
  if (!listed) throw new AdventureFileError("not_an_adventure");
  return { own: listed };
}

function step(value: unknown, owned?: Owned): AdventureFile["steps"][number] {
  if (!isRecord(value) || !isRecord(value.quest)) throw new AdventureFileError("not_an_adventure");
  return {
    quest: stepQuest(value.quest, owned),
    narrative: clip(text(value.narrative, MAX_STEP_TEXT, true), MAX_STEP_TEXT),
    outro: clip(text(value.outro, MAX_STEP_TEXT, true), MAX_STEP_TEXT),
  };
}

function end(value: unknown, owned?: Owned): AdventureFile["adventure"]["end"] {
  if (!isRecord(value) || typeof value.kind !== "string")
    throw new AdventureFileError("not_an_adventure");
  if (value.kind === "route") return { kind: "route" };
  // A kind this version lacks is a newer Bati's.
  if (value.kind !== "boss") throw new AdventureFileError("newer");
  // A pack's adventure names the boss the hero made; a painted monster is still read below.
  if (owned && value.ref !== undefined) {
    const listed = owned.bosses.get(uuid(value.ref));
    if (!listed) throw new AdventureFileError("not_an_adventure");
    return listed;
  }
  // A well-formed key this version lacks is kept and handled at preview: it arrives as a route.
  const boss: Extract<AdventureFile["adventure"]["end"], { kind: "boss" }> = {
    kind: "boss",
    monster: key(value.monster),
  };
  // Set only when present, so `parse(write(a))` still equals `write(a)` for a file without a voice.
  if (value.name !== undefined) boss.name = clip(text(value.name, MAX_BOSS_NAME), MAX_BOSS_NAME);
  if (value.lines !== undefined) boss.lines = lines(value.lines);
  const art = bossArt(value.art);
  if (art) boss.art = art;
  // A muscle this version does not know is no choice, not a reason to refuse the file.
  if (muscleCodes.includes(value.weakness as MuscleCode))
    boss.weakness = value.weakness as MuscleCode;
  if (muscleCodes.includes(value.resistance as MuscleCode))
    boss.resistance = value.resistance as MuscleCode;
  if (value.bossUuid !== undefined) boss.bossUuid = uuid(value.bossUuid);
  return boss;
}

/** Only `data:` images that pass `safeImage`: one that does not is dropped, never a reason to refuse the file. */
function bossArt(value: unknown): BossArt | undefined {
  if (!isRecord(value)) return undefined;
  const out: BossArt = {};
  for (const form of BOSS_ART_STATES) {
    const image = safeImage(value[form]);
    if (image?.startsWith("data:")) out[form] = image;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function lines(value: unknown): HeroBossLines {
  if (!isRecord(value)) throw new AdventureFileError("not_an_adventure");
  const out = noBossLines();
  // Unknown moments (a later `resist`) are ignored.
  for (const m of BOSS_LINE_MOMENTS) {
    const list = value[m];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new AdventureFileError("not_an_adventure");
    // Cut before reading any element: a long array costs nothing, and a later Bati may allow more.
    out[m] = list
      .slice(0, MAX_BOSS_LINES)
      .map((item) => clip(text(item, MAX_BOSS_LINE), MAX_BOSS_LINE))
      .filter(Boolean);
  }
  return out;
}

function read(data: unknown): AdventureFile {
  if (!isRecord(data) || data.kind !== KIND || !isRecord(data.adventure)) {
    throw new AdventureFileError("not_an_adventure");
  }
  if (typeof data.version !== "number" || !Number.isInteger(data.version) || data.version < 1) {
    throw new AdventureFileError("not_an_adventure");
  }
  if (data.version > LAST_READABLE) throw new AdventureFileError("newer");
  return readBody(data);
}

/** The `adventure` and `steps` of a file, which is also all a pack holds of one. */
function readBody(data: unknown, owned?: Owned): AdventureFile {
  if (!isRecord(data) || !isRecord(data.adventure)) {
    throw new AdventureFileError("not_an_adventure");
  }
  // The length is read before any element, so a million-element array costs nothing.
  if (!Array.isArray(data.steps) || data.steps.length < MIN_STEPS) {
    throw new AdventureFileError("not_an_adventure");
  }
  // A later Bati may raise the cap.
  if (data.steps.length > MAX_STEPS) throw new AdventureFileError("newer");
  const a = data.adventure;
  const file: AdventureFile = {
    kind: KIND,
    version: VERSION,
    adventure: {
      uuid: uuid(a.uuid),
      title: clip(name(a.title, MAX_TITLE), MAX_TITLE),
      description: clip(text(a.description, MAX_DESCRIPTION, true), MAX_DESCRIPTION),
      // A well-formed key this version lacks is a newer Bati's art (default cover on import); a
      // URL, a picture or a path is no Bati's file.
      cover: a.cover === null ? null : key(a.cover),
      ...coverPhoto(a.photo),
      end: end(a.end, owned),
    },
    steps: data.steps.map((s) => step(s, owned)),
  };
  // A pack's quests are listed once and checked there: a uuid cannot name two of them.
  if (!owned)
    refuseRepeatedUuids(file.steps.flatMap((s) => ("own" in s.quest ? [s.quest.own] : [])));
  return file;
}

/**
 * One adventure of a pack, its hero quests and its hero boss read from the pack's own lists. Throws
 * an `AdventureFileError` or, from the quest readers, a `QuestFileError`.
 */
export function parseAdventureBody(data: unknown, owned: Owned): AdventureFile {
  return readBody(data, owned);
}

/** A boss a pack lists: the `end` of an adventure, with the uuid it is named by. */
export function parseBoss(value: unknown): BossEnd & { bossUuid: string } {
  const boss = end(value);
  if (boss.kind !== "boss" || boss.bossUuid === undefined) {
    throw new AdventureFileError("not_an_adventure");
  }
  return { ...boss, bossUuid: boss.bossUuid };
}

/** A photo that is not a vouched-for `data:` image is dropped, never a reason to refuse the file: the cover key stands. */
function coverPhoto(value: unknown): { photo?: string } {
  const photo = safeImage(value);
  return photo?.startsWith("data:") ? { photo } : {};
}

/** A parsed JSON value, checked field by field. Throws an `AdventureFileError` saying why it is refused. */
export function parseAdventureData(data: unknown): AdventureFile {
  try {
    return read(data);
  } catch (error) {
    // The quest readers speak `QuestFileError`; anything else is a bug and goes up untouched.
    if (error instanceof QuestFileError)
      throw new AdventureFileError(FROM_QUEST_REASON[error.reason]);
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------

export type AdventureToFile = {
  file: AdventureFile;
  /** The exact string that was read back and that `shareAdventure` writes. */
  json: string;
  /** Distinct pictures in the file, quest covers included. */
  photos: number;
  /** Distinct pictures that are not in the file: too big for the budget, or the reader would drop them. */
  leftOut: number;
  /** Steps of the adventure that are not in the file: their quest is gone, or the reader would refuse it. */
  stepsLeft: number;
};

const utf8Length = (s: string) => new TextEncoder().encode(s).length;

/**
 * A picture set aside until the budget decides. `cover`: left out, it reads as no picture at all
 * (null), where a movement's stays the placeholder.
 */
export type Picture = { stored: string; cover: boolean; refs: { image: string | null }[] };

/**
 * The end as the file carries it: a boss always with its voice, empty or not. A boss the hero
 * created travels whole (name, lines, weakness, resistance, uuid, and its pictures as the placeholder
 * until the budget decides, `withBossArt`); a painted one travels as the monster alone.
 */
export function fileEnd(
  { end }: Pick<HeroAdventureDraft, "end">,
  boss: HeroBoss | null,
): AdventureFile["adventure"]["end"] {
  if (end.kind !== "boss") return end;
  const monster = boss?.monsterKey ?? end.monster;
  if (!boss) return { kind: "boss", monster, name: "", lines: noBossLines() };
  const out: AdventureFile["adventure"]["end"] = {
    kind: "boss",
    monster,
    name: boss.name,
    lines: boss.lines,
    bossUuid: boss.uuid,
  };
  if (boss.weakness) out.weakness = boss.weakness;
  if (boss.resistance) out.resistance = boss.resistance;
  const set = BOSS_ART_STATES.filter((form) => boss.art[form]?.startsWith("data:"));
  if (set.length > 0) out.art = Object.fromEntries(set.map((form) => [form, PLACEHOLDER]));
  return out;
}

/** The order the pictures are put back in under the budget (D8): the cover, the boss, the quests, then its other forms. */
const BOSS_FORMS_LAST: readonly BossArtState[] = ["wounded", "defeated", "legendary"];

/** One form of a boss's art as the budget writes it: put back, or removed from the file. */
export function artRef(boss: BossEnd, form: BossArtState): Picture["refs"][number] {
  return {
    get image() {
      return boss.art?.[form] ?? null;
    },
    set image(value: string | null) {
      if (value === null) {
        if (boss.art) delete boss.art[form];
        if (boss.art && Object.keys(boss.art).length === 0) delete boss.art;
      } else boss.art = { ...boss.art, [form]: value };
    },
  };
}

/** An adventure's own photo as the budget writes it: put back, or removed so `cover` stands. */
export function photoRef(adventure: { photo?: string }): Picture["refs"][number] {
  return {
    get image() {
      return adventure.photo ?? null;
    },
    set image(value: string | null) {
      if (value === null) delete adventure.photo;
      else adventure.photo = value;
    },
  };
}

/**
 * The boss's pictures among the others: `fresh` right after the cover, `wounded`, `defeated` and
 * `legendary` after everything else, since each of those has a fallback (the normal picture). One
 * left out is removed from the file, as a cover is.
 */
function withBossArt(
  file: AdventureFile,
  art: BossArt | undefined,
  pictures: ReadonlyMap<string, Picture>,
): ReadonlyMap<string, Picture> {
  const e = file.adventure.end;
  if (e.kind !== "boss" || !e.art || !art) return pictures;
  const boss = e;
  const entry = (form: BossArtState): [string, Picture][] => {
    const stored = art[form];
    if (!stored || !boss.art?.[form]) return [];
    return [[`boss:${form}`, { stored, cover: true, refs: [artRef(boss, form)] }]];
  };
  const all = [...pictures];
  const head = all.filter(([k]) => k.startsWith("adventure:"));
  const rest = all.filter(([k]) => !k.startsWith("adventure:"));
  return new Map([...head, ...entry("fresh"), ...rest, ...BOSS_FORMS_LAST.flatMap(entry)]);
}

/**
 * The hero's adventure as the file another phone reads, or null when fewer than two steps can
 * travel. Bati never writes a file its own reader would refuse (R125): each hero quest goes
 * through `parseQuestBody` and is written as parsed, a step that fails stays out and is counted,
 * photos go in under a byte budget charged per occurrence, one `safeImage` would drop is never
 * sent, and the string is read back by `parseAdventureData` before it is returned.
 */
export async function adventureToFile(id: number): Promise<AdventureToFile | null> {
  const aside = await adventureAside(id);
  if (!aside) return null;
  const { file, stepsLeft } = aside;
  const { photos, leftOut } = putPicturesBack(
    file,
    withBossArt(file, aside.boss?.art, withCoverPhoto(file, aside.photo, aside.pictures)),
  );

  const json = JSON.stringify(file);
  try {
    parseAdventureData(JSON.parse(json));
  } catch (error) {
    const reason = error instanceof AdventureFileError ? error.reason : String(error);
    throw new Error(`adventure file fails its own reader: ${reason}`);
  }
  return { file, json, photos, leftOut, stepsLeft };
}

/**
 * The adventure as its file, every picture set aside under the placeholder: what
 * `adventureToFile` then fills under its budget, and what a pack takes the head and the steps from
 * (`src/packFile.ts`), its pictures filled under the pack's own. Null when fewer than two steps
 * can travel.
 */
export async function adventureAside(id: number): Promise<{
  file: AdventureFile;
  pictures: Map<string, Picture>;
  stepsLeft: number;
  /** The adventure's own photo, when its cover is one. */
  photo: string | null;
  /** The boss the hero made that it ends on, pictures included. */
  boss: HeroBoss | null;
} | null> {
  const draft = await loadHeroAdventureDraft(id);
  if (!draft?.uuid)
    throw new Error(`Adventure ${id} is not an adventure of the hero, or has no uuid`);
  const boss =
    draft.end.kind === "boss" && draft.end.heroBoss
      ? await getHeroBossByUuid(draft.end.heroBoss)
      : null;
  const [templates, catalogue] = await Promise.all([listQuestTemplates(), listExercises()]);
  const byId = new Map(templates.map((q) => [q.id, q]));

  const steps: AdventureFile["steps"] = [];
  // Keyed by the quest uuid for a cover and the movement uuid for a movement, in order of first
  // appearance: step order, the cover, then the slots.
  const pictures = new Map<string, Picture>();
  let stepsLeft = 0;

  for (const s of draft.steps) {
    const quest = byId.get(s.questId);
    if (!quest) {
      stepsLeft += 1;
      continue;
    }
    if (!isUserQuest(quest)) {
      steps.push({ quest: { official: quest.enTitle }, narrative: s.narrative, outro: s.outro });
      continue;
    }
    const own = ownBody(quest, catalogue);
    if (!own) {
      // What the receiver would refuse (a text past 4x its limit, 0 slots) stays out and is counted.
      stepsLeft += 1;
      continue;
    }
    registerPictures(pictures, own);
    steps.push({ quest: { own: own.body }, narrative: s.narrative, outro: s.outro });
  }
  if (steps.length < MIN_STEPS) return null;

  const ownPhoto = draft.imagePath.startsWith("data:") ? draft.imagePath : null;
  const file: AdventureFile = {
    kind: KIND,
    version: VERSION,
    adventure: {
      uuid: draft.uuid,
      title: draft.title,
      description: draft.description,
      ...fileCover(draft.imagePath),
      end: fileEnd(draft, boss),
    },
    steps,
  };
  return { file, pictures, stepsLeft, photo: ownPhoto, boss };
}

export type QuestToShare = { file: QuestFile; json: string; photos: number; leftOut: number };

/**
 * A hero quest as the file another phone reads, held to the same rules as an adventure's (R125):
 * parsed as its receiver would, photos under the byte budget, the string read back before it is
 * returned. Throws when the receiver's reader would refuse the quest.
 */
export async function questToShare(questId: number): Promise<QuestToShare> {
  const [quest, catalogue] = await Promise.all([getQuestTemplateById(questId), listExercises()]);
  if (!quest || !isUserQuest(quest)) throw new Error(`Quest ${questId} is not a quest of the hero`);
  const own = ownBody(quest, catalogue);
  if (!own) throw new Error(`Quest ${questId} would be refused by its own reader`);
  const pictures = new Map<string, Picture>();
  registerPictures(pictures, own);
  const file: QuestFile = { kind: "bati-quest", version: 1, ...own.body };
  const { photos, leftOut } = putPicturesBack(file, pictures);
  const json = JSON.stringify(file);
  parseQuestData(JSON.parse(json));
  return { file, json, photos, leftOut };
}

/** A photo rides in `photo`, under the placeholder until the budget decides; `cover` keeps a bundled key an older version can draw. */
function fileCover(imagePath: string): Pick<AdventureFile["adventure"], "cover" | "photo"> {
  if (!imagePath.startsWith("data:")) return { cover: imagePath };
  return { cover: Object.keys(ADVENTURE_ASSETS)[0] ?? null, photo: PLACEHOLDER };
}

/**
 * The pictures to put back, the adventure's own photo first: it is the image seen first, so it is
 * the last to be left out. A photo that does not fit is dropped from `photo`, and `cover` stands.
 */
function withCoverPhoto(
  file: AdventureFile,
  photo: string | null,
  pictures: ReadonlyMap<string, Picture>,
): ReadonlyMap<string, Picture> {
  if (!photo) return pictures;
  return new Map([
    [
      `adventure:${file.adventure.uuid}`,
      { stored: photo, cover: true, refs: [photoRef(file.adventure)] },
    ],
    ...pictures,
  ]);
}

/**
 * A hero quest as the receiver's reader would return it, its pictures set aside under the
 * placeholder, or null when that reader would refuse it.
 */
export function ownBody(
  quest: QuestTemplate,
  catalogue: Awaited<ReturnType<typeof listExercises>>,
): { body: QuestBody; aside: { key: string; stored: string; slot: number | "cover" }[] } | null {
  const raw = questToFile(quest, catalogue);
  const aside: { key: string; stored: string; slot: number | "cover" }[] = [];
  if (raw.quest.image?.startsWith("data:")) {
    aside.push({ key: `quest:${raw.quest.uuid}`, stored: raw.quest.image, slot: "cover" });
    raw.quest.image = PLACEHOLDER;
  }
  for (const [slot, { movement }] of raw.slots.entries()) {
    if ("own" in movement && movement.own.image.startsWith("data:")) {
      aside.push({ key: movement.own.uuid, stored: movement.own.image, slot });
      movement.own.image = PLACEHOLDER;
    }
  }
  try {
    return { body: parseQuestBody(raw), aside };
  } catch (error) {
    if (error instanceof QuestFileError) return null;
    throw error;
  }
}

/** Puts each picture back in every occurrence while the file stays under the limit, in step order. */
export function putPicturesBack(
  file: object,
  pictures: ReadonlyMap<string, Picture>,
  limit = MAX_FILE_BYTES,
): { photos: number; leftOut: number } {
  // The budget is exact: a picture replaces the placeholder inside the same quotes, and base64 is
  // ASCII that JSON does not escape, so each replacement adds `length - PLACEHOLDER.length` bytes.
  const base = utf8Length(JSON.stringify(file));
  if (base > limit) throw new Error("file is over the limit before any photo");
  let budget = limit - base;
  let photos = 0;
  let leftOut = 0;
  for (const { stored, cover, refs } of pictures.values()) {
    // A picture the reader would drop is not sent, not charged and not counted as sent.
    const cost = (stored.length - PLACEHOLDER.length) * refs.length;
    if (safeImage(stored) !== null && cost <= budget) {
      for (const r of refs) r.image = stored;
      budget -= cost;
      photos += 1;
      continue;
    }
    leftOut += 1;
    // A cover left out reads as no cover at all, as `questToFile` writes a quest without one.
    if (cover) for (const r of refs) r.image = null;
  }

  return { photos, leftOut };
}

/** Remembers each set-aside picture, and every parsed object that must hold it again. */
function registerPictures(
  pictures: Map<string, Picture>,
  own: NonNullable<ReturnType<typeof ownBody>>,
) {
  for (const { key, stored, slot } of own.aside) {
    // `parseQuestBody` builds new objects, and keeps the slots in order.
    const owner = slot === "cover" ? own.body.quest : ownOf(own.body, slot);
    const picture = pictures.get(key) ?? { stored, cover: slot === "cover", refs: [] };
    picture.refs.push(owner);
    pictures.set(key, picture);
  }
}

function ownOf(body: QuestBody, slot: number): { image: string | null } {
  const movement = body.slots[slot]?.movement;
  if (!movement || !("own" in movement)) throw new Error("A set-aside picture lost its movement");
  return movement.own;
}

/** What a preview draws for the adventure: the file's photo, else its bundled cover when this version has that art, else the default cover. */
export function shownCover({ photo, cover }: AdventureFile["adventure"]): string {
  if (photo) return photo;
  return cover !== null && Object.hasOwn(ADVENTURE_ASSETS, cover)
    ? cover
    : (Object.keys(ADVENTURE_ASSETS)[0] ?? "");
}

/** Writes the file `adventureToFile` returned and hands it to the share sheet. */
export async function shareAdventure(json: string, title: string): Promise<void> {
  await shareJsonFile(fileStem(title, "adventure"), json);
}

// ---------------------------------------------------------------------------------------------
// Preview and import
// ---------------------------------------------------------------------------------------------

export type StepPreview = {
  /** here: the quest is on this phone. brings: the file carries it. missing: this version lacks it. */
  status: "here" | "brings" | "missing";
  /** The local quest, when it is here. */
  questId: number | null;
  /** The local title (localized) or the file's, in the hero's language. */
  title: string;
};

export type AdventurePreview = {
  steps: StepPreview[];
  /** What the steps that arrive add to this phone. */
  arrives: Arrivals;
  /** The hero's adventure with this uuid, retired included. */
  existing: { id: number; title: string } | null;
  /** A run of `existing` is under way: it arrives as a copy, forced. */
  running: boolean;
  /** Null for a route. */
  monster: Monster | null;
  /** A boss this version lacks: it arrives as a route. */
  monsterUnknown: boolean;
  /**
   * The file's boss when this phone already holds it (by uuid): the import keeps this copy as it
   * is, so the preview shows it, not the file's words and pictures. `monster` is then its monster.
   */
  boss: HeroBoss | null;
};

type StepStatus = { status: StepPreview["status"]; quest: QuestTemplate | null };

/** One reading for the preview and the import, so they cannot disagree. */
function stepStatuses(
  file: AdventureFile,
  catalogue: Awaited<ReturnType<typeof listExercises>>,
  templates: readonly QuestTemplate[],
): StepStatus[] {
  return file.steps.map(({ quest }) => {
    if ("official" in quest) {
      // A hero quest of the same name is never the seed one.
      const seed = templates.find((q) => !isUserQuest(q) && q.enTitle === quest.official) ?? null;
      return { status: seed ? "here" : "missing", quest: seed };
    }
    const here = templates.find((q) => isUserQuest(q) && q.uuid === quest.own.quest.uuid) ?? null;
    if (here) return { status: "here", quest: here };
    // A quest naming a seed movement this version lacks is left out like a seed quest it lacks.
    const writable = quest.own.slots.every(
      (s) => !("official" in s.movement) || officialByName(catalogue, s.movement.official),
    );
    return { status: writable ? "brings" : "missing", quest: null };
  });
}

/** Whether enough of the adventure's steps exist on this phone for it to be filed (`MIN_STEPS`). */
export function canFile(
  file: AdventureFile,
  catalogue: Awaited<ReturnType<typeof listExercises>>,
  templates: readonly QuestTemplate[],
): boolean {
  return (
    stepStatuses(file, catalogue, templates).filter((s) => s.status !== "missing").length >=
    MIN_STEPS
  );
}

/**
 * The boss a file carries as a creation of the hero's: one with a name, a line, a picture, a weakness
 * or a resistance, named as the sender named it (a file from a dev build, with no uuid, names it after
 * the adventure so a second import finds it). A painted monster with no voice is no creation: it
 * arrives as the monster, exactly as before.
 */
function carriedBoss(file: AdventureFile) {
  const e = file.adventure.end;
  return e.kind === "boss" ? carriedEnd(e, file.adventure.uuid) : null;
}

/** `carriedBoss` on the boss alone, which is how a pack lists one that no adventure of it ends on. */
export function carriedEnd(
  e: BossEnd,
  fallbackUuid: string,
): { uuid: string; draft: Omit<HeroBossDraft, "monster"> } | null {
  const lines = e.lines ?? noBossLines();
  const art = e.art ?? {};
  const speaks = BOSS_LINE_MOMENTS.some((m) => lines[m].length > 0);
  if (!e.name && !speaks && Object.keys(art).length === 0 && !e.weakness && !e.resistance)
    return null;
  return {
    uuid: e.bossUuid ?? fallbackUuid,
    draft: {
      name: e.name ?? "",
      weakness: e.weakness ?? null,
      resistance: e.resistance ?? null,
      lines,
      art,
    },
  };
}

/** What an import would do, read before it does it. */
export async function previewAdventure(
  file: AdventureFile,
  language: AppLanguage,
): Promise<AdventurePreview> {
  const [catalogue, templates, monsters] = await Promise.all([
    listExercises(),
    listQuestTemplates(),
    listMonsters(),
  ]);
  const statuses = stepStatuses(file, catalogue, templates);
  const here = await findHeroAdventureByUuid(file.adventure.uuid);
  const e = file.adventure.end;
  const sent = e.kind === "boss" ? (monsters.find((m) => m.key === e.monster) ?? null) : null;
  const bringing = file.steps.flatMap(({ quest }, i) =>
    statuses[i]?.status === "brings" && "own" in quest ? [quest.own] : [],
  );
  const arrives = arrivals(bringing, catalogue, templates);
  // A boss this phone already holds is kept as it is, so its pictures are no arrival.
  const carried = sent ? carriedBoss(file) : null;
  const boss = carried ? await getHeroBossByUuid(carried.uuid) : null;
  const monster = (boss && monsters.find((m) => m.key === boss.monsterKey)) || sent;
  return {
    // The adventure's own photo arrives too (the sender's dialog counted it), unless the adventure
    // is already here: then, like a quest already here, it is not an arrival.
    arrives: {
      ...arrives,
      photos:
        arrives.photos +
        (!here && file.adventure.photo ? 1 : 0) +
        (carried && !boss ? Object.keys(carried.draft.art).length : 0),
    },
    steps: file.steps.map(({ quest }, i) => ({
      status: statuses[i]?.status ?? "missing",
      questId: statuses[i]?.quest?.id ?? null,
      title: statuses[i]?.quest
        ? localizedTitle(statuses[i].quest, language)
        : "official" in quest
          ? quest.official
          : quest.own.quest.title[seededLanguage(language)],
    })),
    existing: here,
    running: here ? await hasActiveRun(here.id) : false,
    monster,
    monsterUnknown: e.kind === "boss" && monster === null,
    boss,
  };
}

/**
 * Files the adventure with the hero's own, in one transaction: the quests it brings (missing hero
 * movements with them), then the adventure. A hero quest already here (by uuid) is reused as it
 * is, never rewritten here: the file has no say over what the hero edited. A seed quest this
 * version lacks is left out and the steps stay contiguous. Same uuid already here: updated in
 * place and brought back, unless a run of it is under way, then written as a copy.
 *
 * No `can()`, no quota, nowhere on this path: import was always free.
 *
 * ponytail: "never rewritten" holds on this device. A quest the hero edited on device A and that
 * device B has not received yet is created new on B at `now`, newer than the edit, so the next
 * merge hands A the friend's version of it. The same hole the quest-file import has. Fix: date a
 * quest created from a file in the past, which makes the tombstones win (`honourTombstones`); do
 * it the day a hero reports an edit lost this way.
 */
export async function importAdventure(
  file: AdventureFile,
  { asCopy }: { asCopy: boolean },
): Promise<{ id: number; updated: boolean }> {
  const [catalogue, templates, monsters] = await Promise.all([
    listExercises(),
    listQuestTemplates(),
    listMonsters(),
  ]);
  const write = transactionOrFallback((tx) =>
    writeImportedAdventure(tx, file, {
      catalogue,
      templates,
      monsters,
      written: new Map(),
      brought: new Map(),
      asCopy,
    }),
  );

  // After the transaction, whatever its outcome: the writers invalidate as they go, so a read in
  // between may have cached rows a rollback then took back.
  return write.finally(() => {
    invalidateExercisesCache();
    invalidateQuestTemplates();
    invalidateAdventures();
  });
}

/**
 * The transaction body of an adventure import, written in `tx`. `written` and `brought` map a
 * movement and a quest uuid to the row already made for it: a pack shares them between its quests
 * and its adventures, so what two of them name is one row. Refuses, before it writes anything, an
 * adventure fewer than two of whose steps exist here. The caller owns the transaction and the
 * cache invalidation.
 */
export async function writeImportedAdventure(
  tx: TransactionTx,
  file: AdventureFile,
  ctx: {
    catalogue: Awaited<ReturnType<typeof listExercises>>;
    templates: readonly QuestTemplate[];
    monsters: readonly Monster[];
    written: Map<string, number>;
    brought: Map<string, number>;
    asCopy: boolean;
  },
): Promise<{ id: number; updated: boolean }> {
  const { catalogue, templates, monsters, written, brought, asCopy } = ctx;
  const statuses = stepStatuses(file, catalogue, templates);
  const kept = file.steps.flatMap((s, i) => {
    const st = statuses[i];
    return st && st.status !== "missing" ? [{ step: s, quest: st.quest }] : [];
  });
  if (kept.length < MIN_STEPS) throw new AdventureFileError("unknown_quest");

  const a = file.adventure;
  const e = a.end;
  const monster = e.kind === "boss" ? monsters.find((m) => m.key === e.monster) : undefined;
  // The photo wins over the bundled cover kept beside it for older versions.
  const cover =
    a.photo ??
    (a.cover !== null && Object.hasOwn(ADVENTURE_ASSETS, a.cover)
      ? a.cover
      : (Object.keys(ADVENTURE_ASSETS)[0] as AdventureAssetKey));

  const steps: HeroAdventureDraft["steps"] = [];
  for (const { step: s, quest } of kept) {
    // Not on this phone when the import began, so it is a hero quest the file carries (a seed one
    // would be "here"), or one an earlier part of a pack just wrote.
    const questId = quest?.id ?? (await bring(tx, s, { catalogue, written, brought }));
    steps.push({ questId, narrative: s.narrative, outro: s.outro });
  }
  const draft: HeroAdventureDraft = {
    title: a.title,
    description: a.description,
    imagePath: cover,
    end: monster ? { kind: "boss", monster: monster.key } : { kind: "route" },
    steps,
  };
  const carried = monster ? carriedBoss(file) : null;
  if (monster && carried && draft.end.kind === "boss") {
    // A boss already here (by uuid) is kept as it is, never rewritten: the file has no say over
    // what the hero edited, as for a quest.
    if (!(await getHeroBossByUuid(carried.uuid, tx))) {
      await createHeroBoss(
        { ...carried.draft, monster: monster.key },
        { uuid: carried.uuid, exec: tx, origin: "received" },
      );
    }
    draft.end.heroBoss = carried.uuid;
  }
  return fileHeroAdventure(draft, asCopy ? uuidv7() : a.uuid, tx);
}

/** The quest a step carries, written once however many steps name it. */
async function bring(
  tx: TransactionTx,
  step: AdventureFile["steps"][number],
  ctx: {
    catalogue: Awaited<ReturnType<typeof listExercises>>;
    written: Map<string, number>;
    brought: Map<string, number>;
  },
): Promise<number> {
  if (!("own" in step.quest)) throw new Error("A step with no quest reached the writer");
  const own = step.quest.own;
  const done = ctx.brought.get(own.quest.uuid);
  if (done !== undefined) return done;
  const id = await writeImportedQuest(tx, own, {
    catalogue: ctx.catalogue,
    existing: undefined,
    written: ctx.written,
  });
  ctx.brought.set(own.quest.uuid, id);
  return id;
}
