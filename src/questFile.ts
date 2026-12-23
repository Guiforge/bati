import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { isBundledArt } from "@/constants/assetMap";
import { type TransactionTx, transactionOrFallback } from "@/db/client";
import {
  createUserExercise,
  type Exercise,
  invalidateExercisesCache,
  isUserExercise,
  listExercises,
  officialByName,
  SECONDS_PER_REP_RANGE,
  unretireUserExercise,
} from "@/db/exercises";
import {
  createQuestTemplate,
  invalidateQuestTemplates,
  isUserQuest,
  listQuestTemplates,
  type QuestSlotDraft,
  type QuestTemplate,
  USER_QUEST_AUTHOR,
  updateQuestMeta,
  writeQuestSlots,
} from "@/db/quests";
import {
  difficultyCodes,
  equipmentCodes,
  exerciseStyles,
  movementPatterns,
  muscleCodes,
  questTargetTypes,
} from "@/db/schema";
import { hasExif } from "@/db/sessionPhotos";
import { clampToRange, REST_RANGE, ROUNDS_RANGE, type Target, targetRangeFor } from "@/db/targets";
import { UUID_V7_RE, uuidv7 } from "@/db/uuid";
import { NON_REP_STYLE } from "@/db/workUnits";
import { fromBase64 } from "@/src/base64";
import { imageSize, type Size } from "@/src/carriedImage";

/**
 * A quest the hero wrote, as a file another phone can open.
 *
 * A file and not a link or a QR code: a hero's own movement carries its photo in the row
 * (`src/exercisePhoto.ts`, about 40 KB), and a QR code holds three. The share sheet carries it to
 * a chat, a mail or a drive, and the receiving hero imports it from the quest editor.
 *
 * Seed movements travel by their English name and are found again in the receiving catalogue
 * (`officialByName`, seed rows only); the hero's own travel whole, photo included, and land as
 * that phone's hero's own. The file holds nothing else: no session, no history, no name of the
 * hero who sent it.
 *
 * The quest and every hero movement travel with their uuid (0066), the name they keep across
 * phones. A second import of the same quest updates it in place, and a movement the receiver
 * already has is the one the slot points at, renamed or not.
 */
const KIND = "bati-quest";
const VERSION = 1;
/** Ten times a resized photo: room for a big one, not for a file built to fill a phone. */
const MAX_IMAGE_CHARS = 400_000;
const MAX_TEXT = 2_000;
/** A title or a movement name: longer than any seed one, short enough for a card and a file name. */
const MAX_NAME = 120;
/** Twice the editor's own photos (`MAX_PHOTO_WIDTH`): 4 MB decoded at most, per picture. */
const MAX_IMAGE_SIDE = 1_024;
const MAX_SLOTS = 40;
export const MAX_FILE_BYTES = 8_000_000;
/**
 * The largest pack (`src/packFile.ts`) this version reads: four times a quest file. Twice what it
 * writes (`MAX_WRITTEN_BYTES` there), so that a later version can write bigger packs without the
 * phones still on this one refusing them. Measured on 2026-11-10, release build, x86_64 emulator
 * with 2.4 GB: a 31 MB pack of 480 photos was on screen 11 s after the tap, cold start included,
 * for 90 MB over the idle app. ponytail: read whole in memory, so this is a phone's ceiling and
 * not a format's; past it, the answer is a streamed reader, not a bigger number.
 */
export const MAX_PACK_BYTES = 32_000_000;
/** One suffix for every file Bati writes; the `kind` inside says which it is. */
export const FILE_SUFFIX = ".bati.json";

type QuestText = { en: string; fr: string; de: string; es: string; ru: string; zh: string };

export type OwnMovement = {
  uuid: string;
  name: string;
  description: string;
  image: string;
  muscles: Exercise["muscles"];
  style: Exercise["style"];
  difficulty: Exercise["difficulty"];
  equipment: Exercise["equipment"];
  pattern: Exercise["pattern"];
  measure: Exercise["measure"];
  /** Absent in files written before `0068`, which read as both sides at once, as they were. */
  perSide: boolean;
  secondsPerRep: number;
};

export type Slot = {
  movement: { official: string } | { own: OwnMovement };
  target: {
    type: QuestTemplate["exercises"][number]["baseTarget"]["type"];
    min: number;
    max: number;
  };
};

export type QuestFile = {
  kind: typeof KIND;
  version: typeof VERSION;
  quest: {
    uuid: string;
    title: QuestText;
    description: QuestText;
    rounds: number;
    restSeconds: number;
    roundRestSeconds: number | null;
    image: string | null;
  };
  slots: Slot[];
};

/**
 * Every reason a file is refused. The import button says each one as `quests.import_<reason>`, so
 * the list is a value and not only a type: a test holds each against the four locales, and a
 * reason renamed here without its sentence would show the hero a raw key.
 */
export const QUEST_FILE_REFUSALS = [
  "unreadable",
  "not_a_quest",
  "newer",
  "unknown_movement",
] as const;

export class QuestFileError extends Error {
  readonly reason: (typeof QUEST_FILE_REFUSALS)[number];
  constructor(reason: QuestFileError["reason"]) {
    super(`Quest file refused: ${reason}`);
    this.reason = reason;
  }
}

// ---------------------------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------------------------

/**
 * Throws on a hero row with no uuid: after 0066 only a row written in raw SQL (a dev seed) lacks
 * one, and a file without it could never be recognised on a second import.
 */
function nameOf(uuid: string | null, what: string): string {
  if (uuid === null) throw new Error(`${what} has no uuid to travel under`);
  return uuid;
}

/** A hero's own movement as a file carries it, whole. */
export function movementToFile(ex: Exercise): OwnMovement {
  return {
    uuid: nameOf(ex.uuid, `Exercise ${ex.id}`),
    // A hero writes in one language and the row repeats it in all four.
    name: ex.enName,
    description: ex.enDescription,
    image: ex.imagePath,
    muscles: ex.muscles,
    style: ex.style,
    difficulty: ex.difficulty,
    equipment: ex.equipment,
    pattern: ex.pattern,
    measure: ex.measure,
    perSide: ex.perSide,
    secondsPerRep: ex.secondsPerRep,
  };
}

export function questToFile(quest: QuestTemplate, catalogue: readonly Exercise[]): QuestFile {
  const byId = new Map(catalogue.map((e) => [e.id, e]));
  return {
    kind: KIND,
    version: VERSION,
    quest: {
      uuid: nameOf(quest.uuid, `Quest ${quest.id}`),
      title: {
        en: quest.enTitle,
        fr: quest.frTitle,
        de: quest.deTitle,
        es: quest.esTitle,
        ru: quest.ruTitle,
        zh: quest.zhTitle,
      },
      description: {
        en: quest.enDescription,
        fr: quest.frDescription,
        de: quest.deDescription,
        es: quest.esDescription,
        ru: quest.ruDescription,
        zh: quest.zhDescription,
      },
      rounds: quest.rounds,
      restSeconds: quest.restSeconds,
      roundRestSeconds: quest.roundRestSeconds,
      // `questHead` reads a coverless quest as the placeholder; it travels as no cover at all.
      image: quest.imagePath === "assets/placeholder.jpg" ? null : quest.imagePath,
    },
    slots: quest.exercises.flatMap((slot) => {
      const ex = byId.get(slot.exerciseId);
      if (!ex) return [];
      const movement = isUserExercise(ex) ? { own: movementToFile(ex) } : { official: ex.enName };
      return [{ movement, target: { ...slot.baseTarget } }];
    }),
  };
}

/**
 * The title as a file name, which is what the receiver sees in their chat, so it says which file
 * it is. Cut at 50 letters: a file name is 255 bytes on Android, and four-byte letters plus the
 * suffix reach it at 61.
 */
export function fileStem(title: string, fallback: string): string {
  return (
    [...title.replace(/[^\p{L}\p{N}]+/gu, "-")].slice(0, 50).join("").replace(/^-|-$/g, "") ||
    fallback
  );
}

/**
 * Writes `json` to the cache as `<stem>.bati.json` and hands it to the share sheet.
 *
 * The name says whose file it is; the extension stays `.json` so that Android types it
 * `application/json`. A bare `.bati` was tried on 2026-11-10 and taken back: Android has no type
 * for it, so the file travelled as `application/octet-stream`, which Google Wallet claims too on
 * a Google image (API 35). A tap then opened a chooser of two, and a file sent to Wallet first
 * came back unreadable, where nothing but Bati answered `application/json` on that image.
 *
 * The files shared before are cleared first: a pack is up to 16 MB written, and the share sheet
 * has long since copied what it sent.
 */
export async function shareJsonFile(stem: string, json: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("No share sheet available");
  for (const old of new Directory(Paths.cache).list()) {
    if (old instanceof File && old.name.endsWith(FILE_SUFFIX)) old.delete();
  }
  const file = new File(Paths.cache, `${stem}${FILE_SUFFIX}`);
  if (file.exists) file.delete();
  file.create();
  await file.write(json);

  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    dialogTitle: file.name,
    UTI: "public.json",
  });
}

/** Writes the file `questToShare` returned and hands it to the share sheet. */
export async function shareQuest(json: string, title: string): Promise<void> {
  await shareJsonFile(fileStem(title, "quest"), json);
}

// ---------------------------------------------------------------------------------------------
// Reading. Everything below reads a file from someone else, so nothing in it is trusted.
// ---------------------------------------------------------------------------------------------

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Characters that change how a text is drawn without being part of it: controls (Cc), and the
 * invisible format marks (Cf: zero-width spaces, bidi overrides, word joiners, BOM) that let a
 * title render reversed or a movement pass for a seed one. Line breaks and tabs are left to
 * `text()`. Kept: ZWNJ and ZWJ (U+200C, U+200D), which Persian, Indic scripts and emoji sequences
 * need. Tag characters go too: invisible after any letter, they let "Push-ups" plus a tail pass
 * for the seed name, and a subdivision flag is not worth that.
 */
const INVISIBLE = /(?!\n|\t|\u{200C}|\u{200D})[\p{Cc}\p{Cf}]/gu;

/**
 * A text from the file, cleaned, trimmed and cut to `max`. A title or a name is one line (`\n`
 * and `\t` become spaces); a description keeps its line breaks. Far past `max` is not a quest an
 * editor wrote, and is refused rather than cut.
 */
export function text(value: unknown, max: number, multiline = false): string {
  if (typeof value !== "string" || value.length > max * 4) throw new QuestFileError("not_a_quest");
  const flat = multiline ? value : value.replace(/[\n\t]/g, " ");
  // By code point: a cut through a surrogate pair leaves half an emoji at the end.
  return [...flat.replace(INVISIBLE, "").trim()].slice(0, max).join("").trim();
}

/** A text the row cannot do without: an empty title or name is a file no editor wrote. */
export function name(value: unknown, max = MAX_NAME): string {
  const clean = text(value, max);
  if (clean === "") throw new QuestFileError("not_a_quest");
  return clean;
}

/**
 * A number, held to the range the editors' steppers allow. The writers clamp again on the way in
 * (`createQuestTemplate`, `createUserExercise`); this is so the preview never shows a hero
 * "1000000 rounds" that the quest will not have.
 */
export function count(value: unknown, range: { min: number; max: number }): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new QuestFileError("not_a_quest");
  return clampToRange(value, range);
}

/** A uuid v7, lowercase, as `db/uuid.ts` writes them: the key of a row, so nothing looser. */
export function uuid(value: unknown): string {
  if (typeof value !== "string" || !UUID_V7_RE.test(value)) throw new QuestFileError("not_a_quest");
  return value;
}

/**
 * A code from one of the app's lists. A string this version does not know is a list a newer one
 * grew, so the hero is told to update rather than that the file is not a quest.
 */
export function oneOf<T extends string>(values: readonly T[], value: unknown): T {
  if (values.includes(value as T)) return value as T;
  throw new QuestFileError(typeof value === "string" ? "newer" : "not_a_quest");
}

/** The translations of one text. The English one is required for a title, never for a description. */
function questText(value: unknown, max: number, required: boolean): QuestText {
  if (!isRecord(value)) throw new QuestFileError("not_a_quest");
  const read = (v: unknown) => (required ? text(v, max) : text(v, max, true));
  const en = required ? name(value.en, max) : read(value.en);
  // A missing translation reads as English, as every untranslated seed row already does.
  const or = (v: unknown) => (v === undefined ? en : read(v) || en);
  return {
    en,
    fr: or(value.fr),
    de: or(value.de),
    es: or(value.es),
    ru: or(value.ru),
    zh: or(value.zh),
  };
}

// The header parser lives in `carriedImage`; `quest-file.test.ts` still reaches it from here.
export { imageSize };

/** The size of a carried picture, or null when its base64 is broken, its header unreadable or it still holds EXIF. */
function carriedSize(base64: string): Size | null {
  try {
    const picture = fromBase64(base64);
    // A photo that still carries its EXIF (camera, date, GPS) is someone's location: never kept
    // here, never written back out. The apps' own encoder strips it, so ours never has any.
    return hasExif(picture) ? null : imageSize(picture);
  } catch {
    return null;
  }
}

/**
 * A picture from someone else's phone: a JPEG, PNG or WebP carried in the file, or the name of a
 * picture this app ships. Never a URL, which `getExerciseAsset` would fetch. A quest arriving
 * with `https://` art would turn its every display into a request to a stranger's server, a
 * tracking pixel the privacy policy promises does not exist; `file:` and `content:` would point
 * at whatever is on this phone. Anything else becomes the placeholder.
 *
 * `art` says which bundled names are accepted: a movement's or a quest cover's. Left out, only a
 * carried picture is (the adventure's photos and boss art are never bundled names).
 *
 * A carried picture is sized from its header too: a few hundred KB of PNG can be a 16000 px
 * square, a gigabyte of memory on every screen that draws it.
 */
export function safeImage(value: unknown, art?: "exercise" | "quest"): string | null {
  if (typeof value !== "string" || value.length > MAX_IMAGE_CHARS) return null;
  const data = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(value);
  if (data) {
    const size = carriedSize(data[1] ?? "");
    if (!size || size.width < 1 || size.height < 1) return null;
    return size.width <= MAX_IMAGE_SIDE && size.height <= MAX_IMAGE_SIDE ? value : null;
  }
  // The placeholders are what a hero movement made without a picture, or a coverless quest, is
  // stored as (`DEFAULT_USER_EXERCISE_DRAFT`, `questHead`); they ship with the app but in no art map.
  if (value === "assets/placeholder.jpg" || value === "assets/placeholder.webp") return value;
  return art && isBundledArt(art, value) ? value : null;
}

export function ownMovement(value: unknown): OwnMovement {
  if (!isRecord(value)) throw new QuestFileError("not_a_quest");
  if (!Array.isArray(value.muscles)) throw new QuestFileError("not_a_quest");
  return {
    uuid: uuid(value.uuid),
    name: name(value.name),
    description: text(value.description, MAX_TEXT, true),
    image: safeImage(value.image, "exercise") ?? "assets/placeholder.jpg",
    // A muscle this version does not know is left out: the movement still trains the others.
    muscles: [...new Set(value.muscles.filter((m) => muscleCodes.includes(m)))],
    style: oneOf(exerciseStyles, value.style),
    difficulty: oneOf(difficultyCodes, value.difficulty),
    equipment: oneOf(equipmentCodes, value.equipment),
    // A pattern only groups movements in the picker, so one this version lacks reads as none.
    pattern: movementPatterns.find((p) => p === value.pattern) ?? null,
    measure: value.measure == null ? null : oneOf(questTargetTypes, value.measure),
    // Anything but a literal true is false: an older file has no such key, and a version that
    // only knows both-at-once ignores the key it does not read.
    perSide: value.perSide === true,
    secondsPerRep: count(value.secondsPerRep, SECONDS_PER_REP_RANGE),
  };
}

/**
 * The hero movements a pack lists once (`src/packFile.ts`), by uuid: its quests name them as
 * `{ ref }` instead of carrying each one whole, photo included, in every slot.
 */
export type OwnedMovements = ReadonlyMap<string, OwnMovement>;

/** A pack's slot names its movement; a quest file's carries it. Neither reads the other's form. */
function slotMovement(movement: Record<string, unknown>, owned?: OwnedMovements) {
  if ("official" in movement) return null;
  if (!owned) return ownMovement(movement.own);
  const listed = owned.get(uuid(movement.ref));
  if (!listed) throw new QuestFileError("not_a_quest");
  return listed;
}

function slot(value: unknown, owned?: OwnedMovements): Slot {
  if (!isRecord(value) || !isRecord(value.movement) || !isRecord(value.target)) {
    throw new QuestFileError("not_a_quest");
  }
  const own = slotMovement(value.movement, owned);
  const movement: Slot["movement"] = own ? { own } : { official: name(value.movement.official) };
  const type = oneOf(questTargetTypes, value.target.type);
  // The widest range the type allows: a seed movement's style is only known on this phone, and
  // the writer narrows it then (`targetRangeFor`), as `previewQuest` does for the screen.
  const range = targetRangeFor(type, own?.style ?? NON_REP_STYLE);
  const min = count(value.target.min, range);
  const max = count(value.target.max, range);
  return { movement, target: { type, min: Math.min(min, max), max: Math.max(min, max) } };
}

/** What a quest file and an adventure's embedded quest share: the quest and its slots. */
export type QuestBody = Pick<QuestFile, "quest" | "slots">;

/**
 * The `quest` and `slots` of a file, checked field by field (R66 to R68). `owned` is a pack's
 * list of movements: its slots are then read as references into it.
 */
export function parseQuestBody(data: unknown, owned?: OwnedMovements): QuestBody {
  if (!isRecord(data) || !isRecord(data.quest)) throw new QuestFileError("not_a_quest");
  if (!Array.isArray(data.slots) || data.slots.length === 0 || data.slots.length > MAX_SLOTS) {
    throw new QuestFileError("not_a_quest");
  }
  const q = data.quest;
  const body: QuestBody = {
    quest: {
      uuid: uuid(q.uuid),
      title: questText(q.title, MAX_NAME, true),
      description: questText(q.description, MAX_TEXT, false),
      rounds: count(q.rounds, ROUNDS_RANGE),
      restSeconds: count(q.restSeconds, REST_RANGE),
      roundRestSeconds: q.roundRestSeconds == null ? null : count(q.roundRestSeconds, REST_RANGE),
      image: safeImage(q.image, "quest"),
    },
    slots: data.slots.map((s) => slot(s, owned)),
  };
  // A pack's movements are listed once and checked there: a uuid cannot name two of them.
  if (!owned) refuseRepeatedUuids([body]);
  return body;
}

/**
 * Refuses bodies in which one uuid names two different quests or movements. The preview lists
 * every copy and the import writes the first, so a file could show "Push-ups" and write
 * something else. The same uuid with the same content (a quest used by two steps) is fine.
 * Parsed bodies are built field by field, so their JSON is canonical.
 */
export function refuseRepeatedUuids(bodies: readonly QuestBody[]): void {
  const seen = new Map<string, string>();
  const check = (key: string, content: string) => {
    if (seen.get(key) !== undefined && seen.get(key) !== content) {
      throw new QuestFileError("not_a_quest");
    }
    seen.set(key, content);
  };
  for (const body of bodies) {
    check(`quest:${body.quest.uuid}`, JSON.stringify(body));
    for (const { movement } of body.slots) {
      if ("own" in movement) check(`movement:${movement.own.uuid}`, JSON.stringify(movement.own));
    }
  }
}

/** A parsed JSON value, checked field by field. Throws a `QuestFileError` saying why it is refused. */
export function parseQuestData(data: unknown): QuestFile {
  if (!isRecord(data) || data.kind !== KIND || !isRecord(data.quest)) {
    throw new QuestFileError("not_a_quest");
  }
  if (typeof data.version !== "number" || !Number.isInteger(data.version) || data.version < 1) {
    throw new QuestFileError("not_a_quest");
  }
  if (data.version > VERSION) throw new QuestFileError("newer");
  return { kind: KIND, version: VERSION, ...parseQuestBody(data) };
}

/** One slot of a file, as the preview shows it: the movement it lands on, if this phone has it. */
export type PreviewSlot = {
  /** The seed movement, or the hero's own copy already here. Null for one the file brings. */
  exercise: Exercise | null;
  /** False for a seed movement this version does not have: it cannot be imported. */
  available: boolean;
  /** The target as it will be written: the file's, in the range of the movement it lands on. */
  target: Target;
};

/** What a file's quests would add to this phone, and what would sit beside what the hero already has. */
export type Arrivals = {
  quests: number;
  /** Hero movements not on this phone by uuid, each counted once however many quests name it. */
  movements: number;
  /** Pictures that come with them: quest covers and those movements' photos. */
  photos: number;
  /** Names of arriving movements the hero already has under another uuid: both will stay. */
  clashes: string[];
  /**
   * Names of arriving movements that are also the name of a game exercise, minus those already in
   * `clashes` (one note per movement). The two stay separate: the import finds a hero movement by
   * uuid only, and the hero and game names are different populations (exercise-ownership.md).
   */
  gameNames: string[];
  /** Titles of arriving quests that are also the title of a game quest. */
  gameQuests: string[];
};

/**
 * Read once for the previews. A name is never a key (a hero may name two movements alike, 0036), so a
 * same-name movement with another uuid arrives as a second row: this says so before it does.
 */
export function arrivals(
  bodies: readonly QuestBody[],
  catalogue: readonly Exercise[],
  templates: readonly QuestTemplate[],
): Arrivals {
  const names = new Set(
    catalogue
      .filter((e) => isUserExercise(e) && !e.retiredAt)
      .map((e) => e.enName.trim().toLowerCase()),
  );
  const uuids = new Set(catalogue.filter(isUserExercise).map((e) => e.uuid));
  // The first body naming a quest or a movement is the one that arrives: the writer does the same.
  const quests = bodies.filter(
    (b, i) => bodies.findIndex((o) => o.quest.uuid === b.quest.uuid) === i,
  );
  const fresh = new Map<string, OwnMovement>();
  for (const { slots } of quests) {
    for (const { movement } of slots) {
      if ("own" in movement && !uuids.has(movement.own.uuid) && !fresh.has(movement.own.uuid)) {
        fresh.set(movement.own.uuid, movement.own);
      }
    }
  }
  const arriving = [...fresh.values()];
  // ponytail: English names only, so a French file naming "Pompes" is not flagged. The ceiling is a
  // missed hint, cosmetic; the fix is to compare the localized names too.
  const lower = (n: string) => n.trim().toLowerCase();
  const gameExercises = new Set(
    catalogue.filter((e) => !isUserExercise(e)).map((e) => lower(e.enName)),
  );
  const gameQuests = new Set(templates.filter((q) => !isUserQuest(q)).map((q) => lower(q.enTitle)));
  const mine = new Set(templates.filter(isUserQuest).map((q) => q.uuid));
  const clashes = [...new Set(arriving.filter((m) => names.has(lower(m.name))).map((m) => m.name))];
  const clashed = new Set(clashes.map(lower));
  return {
    quests: quests.length,
    movements: arriving.length,
    photos:
      quests.filter((b) => b.quest.image?.startsWith("data:")).length +
      arriving.filter((m) => m.image.startsWith("data:")).length,
    clashes,
    gameNames: [
      ...new Set(
        arriving
          .filter((m) => gameExercises.has(lower(m.name)) && !clashed.has(lower(m.name)))
          .map((m) => m.name),
      ),
    ],
    gameQuests: [
      ...new Set(
        quests
          .filter((b) => !mine.has(b.quest.uuid) && gameQuests.has(lower(b.quest.title.en)))
          .map((b) => b.quest.title.en),
      ),
    ],
  };
}

export type QuestPreview = {
  slots: PreviewSlot[];
  /** Same-name movements of the file next to the hero's own, by name. */
  clashes: string[];
  /** Movements and quests of the file named like a game exercise or quest (see `Arrivals`). */
  gameNames: string[];
  gameQuests: string[];
  /** The hero's own quest this file would update, when it carries that quest's uuid. */
  existing: QuestTemplate | null;
};

/**
 * What an import would do, read before it does it. The preview screen shows it so a hero sees a
 * quest that replaces one of theirs before it does, and can leave out a movement this version
 * lacks instead of being refused the whole quest.
 */
export async function previewQuest(file: QuestFile): Promise<QuestPreview> {
  const [catalogue, templates] = await Promise.all([listExercises(), listQuestTemplates()]);
  const found = arrivals([file], catalogue, templates);
  return {
    slots: file.slots.map((s) => {
      const target = (style: Exercise["style"] | undefined) => ({
        type: s.target.type,
        value: clampToRange(s.target.max, targetRangeFor(s.target.type, style)),
      });
      if ("official" in s.movement) {
        const official = officialByName(catalogue, s.movement.official) ?? null;
        return {
          exercise: official,
          available: official !== null,
          target: target(official?.style),
        };
      }
      const own = s.movement.own;
      const here = catalogue.find((e) => isUserExercise(e) && e.uuid === own.uuid) ?? null;
      return { exercise: here, available: true, target: target(here?.style ?? own.style) };
    }),
    clashes: found.clashes,
    gameNames: found.gameNames,
    gameQuests: found.gameQuests,
    existing: templates.find((q) => isUserQuest(q) && q.uuid === file.quest.uuid) ?? null,
  };
}

/** What the hero changed on the preview before importing. */
export type QuestFileEdits = {
  /** The title as shown, in the hero's language. */
  title: string;
  language: keyof QuestText;
  /** One per slot of the file: false leaves that movement out. */
  keep: readonly boolean[];
  /** Import beside the hero's own copy instead of updating it. */
  asCopy: boolean;
};

/**
 * The file as the hero chose to import it. A retitled quest carries the new title in all four
 * languages, as a quest the hero wrote does; an untouched one keeps the sender's translations.
 */
export function editQuestFile(file: QuestFile, edits: QuestFileEdits): QuestFile {
  const title = [...edits.title.replace(INVISIBLE, "").trim()].slice(0, MAX_NAME).join("");
  const renamed = title !== "" && title !== file.quest.title[edits.language];
  return {
    ...file,
    quest: {
      ...file.quest,
      uuid: edits.asCopy ? uuidv7() : file.quest.uuid,
      title: renamed
        ? { en: title, fr: title, de: title, es: title, ru: title, zh: title }
        : file.quest.title,
    },
    slots: file.slots.filter((_, i) => edits.keep[i] === true),
  };
}

/** What an import did: the quest's id, and whether it was already here and has been updated. */
export type ImportedQuest = { id: number; updated: boolean };

/**
 * Writes the quest, and the movements it brings, as this phone's hero's own.
 *
 * Recognised by uuid, never by name. A quest already here (imported before, or the hero's own
 * sent back to them) is updated in place, so its id, its history and its place in the gallery
 * stay. A movement already here is the one the slot points at and is left as it is: the receiver
 * may have edited their copy, and the file has no say over it. A retired one comes back, since
 * the hero is choosing it again.
 *
 * Every seed movement is checked before anything is written, and the writes run in one
 * transaction (`transactionOrFallback`): a file naming a movement this version lacks, or a write
 * that fails halfway, leaves no movement without its quest.
 *
 * A file that borrows the uuid of a quest the receiver wrote overwrites that quest. Only someone
 * who was sent it could know it, and the update is what a second import of that quest is for.
 * The preview (`app/quest-import.tsx`) says so before it happens and offers a copy instead.
 *
 * A file emptied of every slot is refused: a quest with no movement cannot be started.
 */
export async function importQuest(file: QuestFile): Promise<ImportedQuest> {
  if (file.slots.length === 0) throw new QuestFileError("not_a_quest");
  const [catalogue, templates] = await Promise.all([listExercises(), listQuestTemplates()]);
  const existing = templates.find((q) => isUserQuest(q) && q.uuid === file.quest.uuid);

  // A seed movement this version lacks is checked before the transaction opens, and again by the
  // writer: nothing is written for a file that cannot be written whole.
  if (
    file.slots.some(
      (s) => "official" in s.movement && !officialByName(catalogue, s.movement.official),
    )
  ) {
    throw new QuestFileError("unknown_movement");
  }
  const write = transactionOrFallback((tx) =>
    // A file naming one movement twice gets one row, not two.
    writeImportedQuest(tx, file, { catalogue, existing, written: new Map() }),
  );

  // After the transaction, whatever its outcome: the writers invalidate as they go, so a read in
  // between may have cached rows a rollback then took back.
  const id = await write.finally(() => {
    invalidateExercisesCache();
    invalidateQuestTemplates();
  });
  return { id, updated: existing !== undefined };
}

/**
 * The transaction body of an import: the movements a quest brings, then the quest, written in `tx`.
 * `existing` is the hero's quest with this uuid, updated in place; none creates it. `written` maps
 * a movement uuid to the row already made for it, shared by the quests of one adventure file so a
 * movement two of them name is one row. The caller owns the transaction and the cache
 * invalidation (`invalidateExercisesCache`, `invalidateQuestTemplates`).
 */
export async function writeImportedQuest(
  tx: TransactionTx,
  body: QuestBody,
  ctx: {
    catalogue: readonly Exercise[];
    existing: QuestTemplate | undefined;
    written: Map<string, number>;
  },
): Promise<number> {
  const { catalogue, existing, written } = ctx;
  const byId = new Map(catalogue.map((e) => [e.id, e]));
  const q = body.quest;
  const head = {
    enTitle: q.title.en,
    frTitle: q.title.fr,
    deTitle: q.title.de,
    esTitle: q.title.es,
    ruTitle: q.title.ru,
    zhTitle: q.title.zh,
    enDescription: q.description.en,
    frDescription: q.description.fr,
    deDescription: q.description.de,
    esDescription: q.description.es,
    ruDescription: q.description.ru,
    zhDescription: q.description.zh,
    rounds: q.rounds,
    restSeconds: q.restSeconds,
    roundRestSeconds: q.roundRestSeconds,
    imagePath: q.image,
  };

  const slots: QuestSlotDraft[] = [];
  for (const s of body.slots) {
    if ("official" in s.movement) {
      const official = officialByName(catalogue, s.movement.official);
      if (!official) throw new QuestFileError("unknown_movement");
      slots.push({
        exerciseId: official.id,
        images: [],
        baseTarget: s.target,
        style: official.style,
      });
      continue;
    }
    const own = s.movement.own;
    const exerciseId = await writeOwnMovement(tx, own, { catalogue, written });
    // The style of the row the slot lands on: the receiver's copy, or the one a pack merged it into.
    const style = byId.get(exerciseId)?.style ?? own.style;
    slots.push({ exerciseId, images: [], baseTarget: s.target, style });
  }

  if (existing) {
    await updateQuestMeta(existing.id, head, tx);
    await writeQuestSlots(tx, existing.id, slots);
    return existing.id;
  }
  return createQuestTemplate(
    { ...head, author: USER_QUEST_AUTHOR, origin: "received", uuid: q.uuid, exercises: slots },
    tx,
  );
}

/**
 * A hero movement from a file, as a row of this phone: the one already written for this import
 * (`written`, which a pack also seeds with the hero's same-name movement it was told to use), the
 * receiver's own copy by uuid, left as it is and brought back if retired, or a new row.
 */
export async function writeOwnMovement(
  tx: TransactionTx,
  own: OwnMovement,
  ctx: { catalogue: readonly Exercise[]; written: Map<string, number> },
): Promise<number> {
  const done = ctx.written.get(own.uuid);
  if (done !== undefined) return done;
  const here = ctx.catalogue.find((e) => isUserExercise(e) && e.uuid === own.uuid);
  if (here?.retiredAt) await unretireUserExercise(here.id, tx);
  const id =
    here?.id ??
    (await createUserExercise(
      {
        name: own.name,
        description: own.description,
        imagePath: own.image,
        muscles: own.muscles,
        style: own.style,
        difficulty: own.difficulty,
        equipment: own.equipment,
        pattern: own.pattern,
        measure: own.measure,
        perSide: own.perSide,
        secondsPerRep: own.secondsPerRep,
      },
      { uuid: own.uuid, exec: tx, origin: "received" },
    ));
  ctx.written.set(own.uuid, id);
  return id;
}

/**
 * Reads a Bati file (a quest, an adventure or a pack) at `uri` as parsed JSON, nothing checked yet: one the picker returned, or one another app opened Bati with (a
 * `content://` from a chat or from Files). Read at once, the grant to a
 * `content://` lasts as long as the activity that received it.
 */
export function readBatiFile(uri: string): unknown {
  // A provider's URI only. Both doors hand one over (the picker and a tapped file), and a path
  // into the filesystem could be `/dev/zero`, which reports no size and never ends.
  // ponytail: Android only. iOS's picker hands over a `file://` copy, which this refuses; the
  // day iOS ships, accept the picker's own copies here.
  if (!uri.startsWith("content://")) throw new QuestFileError("unreadable");
  const file = new File(uri);
  if (file.size != null && file.size > MAX_PACK_BYTES) throw new QuestFileError("not_a_quest");
  // Never `file.text()`: a provider that reports no size (a chat app's, often) would stream a
  // file of any length into memory. One byte past the limit is enough to know it is too big.
  let bytes: Uint8Array;
  const handle = file.open();
  try {
    bytes = handle.readBytesSync(MAX_PACK_BYTES + 1);
  } finally {
    handle.close();
  }
  if (bytes.length > MAX_PACK_BYTES) throw new QuestFileError("not_a_quest");
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new QuestFileError("unreadable");
  }
  // The kind is only known once the file is read, so the read allows a pack's size and the limit
  // of a quest or an adventure is held here.
  const pack = isRecord(data) && data.kind === "bati-pack";
  if (!pack && bytes.length > MAX_FILE_BYTES) throw new QuestFileError("not_a_quest");
  return data;
}

/**
 * Opens the file picker on any file and returns the one the hero chose. Null when they backed out.
 *
 * `*` and not `application/json`: a file that went through a chat app often comes back typed as
 * `application/octet-stream`, and Android's picker greys out what does not match.
 */
export async function pickQuestFile(): Promise<string | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ["*/*"] });
  if (picked.canceled || !picked.result) return null;
  return picked.result.uri;
}
