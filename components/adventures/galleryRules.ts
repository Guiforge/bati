import type { TFunction } from "i18next";
import { type GoalFilter, goalOf, PROGRAMMES } from "@/constants/adventureShelves";
import { type Adventure, adventureOrder } from "@/db/adventures";
import type { Chapter } from "@/db/chapters";
import { adventureWeeks } from "@/db/estimate";
import { USER_QUEST_AUTHOR } from "@/db/quests";

/** A goal to train for, the finished ones, or everything (null). */
export type Picked = GoalFilter | "done" | null;

type ChapterLink = Pick<Chapter, "number"> & {
  adventure: Pick<Chapter["adventure"], "id">;
  after: Pick<Chapter["after"], "id">;
};

export type SectionId = "active" | "short" | "yours" | "past";

export const isProgramme = (a: Adventure) =>
  a.author !== USER_QUEST_AUTHOR && a.enTitle in PROGRAMMES;

/** "Chapter 1 of 2": the series' length, counted from this chapter to the last. */
export function seriesTotal(chapters: readonly ChapterLink[], id: number | null) {
  let total = chapters.find((c) => c.adventure.id === id)?.number ?? 1;
  for (let c = chapters.find((n) => n.after.id === id); c; ) {
    total = c.number;
    const next = c.adventure.id;
    c = chapters.find((n) => n.after.id === next);
  }
  return total;
}

const needsKit = (steps: readonly Adventure[]) => steps.some((a) => a.kit.length > 0);

/**
 * Every programme of the game by theme, chapters in order: what the posters show. Nothing to buy
 * first: the one that needs a bar was the first a new hero met.
 */
export function seriesOf(adventures: readonly Adventure[], chapters: readonly ChapterLink[]) {
  const number = (a: Adventure) => chapters.find((c) => c.adventure.id === a.id)?.number ?? 1;
  const groups = new Map<string, Adventure[]>();
  for (const a of adventures) {
    const theme = isProgramme(a) ? PROGRAMMES[a.enTitle] : undefined;
    if (theme) groups.set(theme, [...(groups.get(theme) ?? []), a]);
  }
  return [...groups]
    .map(([theme, steps]) => ({ theme, steps: steps.sort((a, b) => number(a) - number(b)) }))
    .sort((x, y) => Number(needsKit(x.steps)) - Number(needsKit(y.steps)));
}

/** From here on a hero knows what they came for: the beginner's programme is no longer offered. */
const SETTLED_SESSIONS = 3;

/**
 * The gallery: who takes the big card, then the rows. The programmes are not rows: the posters
 * show them (`seriesOf`).
 */
export function gallerySections({
  adventures,
  runningIds,
  newestRun,
  finishedCounts,
  chapters,
  sessions,
  picked,
}: {
  adventures: readonly Adventure[];
  runningIds: ReadonlySet<number>;
  /** The adventure of the newest run under way. */
  newestRun: number | null;
  finishedCounts: ReadonlyMap<number, number>;
  chapters: readonly ChapterLink[];
  /** Workouts in the journal, any quest. */
  sessions: number;
  picked: Picked;
}) {
  const isPast = (a: Adventure) => (finishedCounts.get(a.id) ?? 0) > 0;
  const chapterOf = (a: Adventure) => chapters.find((c) => c.adventure.id === a.id);
  // The hero's own count too: the "Finished" chip must never open an empty list. One they retired
  // stays gone.
  const finished = adventures.filter(
    (a) =>
      isPast(a) && !runningIds.has(a.id) && (a.author !== USER_QUEST_AUTHOR || a.isActive === 1),
  );
  const hasDone = finished.length > 0;
  // Its chip leaves with the last finished one (replayed): back to "All", not an empty screen.
  const shown = picked === "done" && !hasDone ? null : picked;
  const goal = shown === "done" ? null : shown;
  const wanted = (a: Adventure) => goal === null || goalOf(a)?.filter === goal;
  // Under way first (the newest run leads), then the rest in `adventureOrder`.
  const order = (list: Adventure[]) =>
    adventureOrder(list, newestRun, finishedCounts).sort(
      (a, b) => Number(runningIds.has(b.id)) - Number(runningIds.has(a.id)),
    );
  const game = adventures.filter((a) => a.author !== USER_QUEST_AUTHOR);
  const past = order(finished.filter(wanted));
  // A new hero: nothing under way, nothing finished, hardly any session behind them.
  const newcomer =
    runningIds.size === 0 && finishedCounts.size === 0 && sessions < SETTLED_SESSIONS;

  if (shown === "done") {
    return {
      featured: undefined,
      newcomer,
      hasDone,
      picked: shown,
      soon: false,
      sections: past.length > 0 ? [{ id: "past" as SectionId, list: past }] : [],
    };
  }

  // What a new hero is offered: a first chapter, nothing to buy before one that needs a bar.
  const first = order(game.filter((a) => isProgramme(a) && !chapterOf(a) && wanted(a))).sort(
    (a, b) => Number(a.kit.length > 0) - Number(b.kit.length > 0),
  )[0];

  const running = order(adventures.filter((a) => runningIds.has(a.id)));
  // A filter never hides what is under way.
  const featured = running[0] ?? (newcomer ? first : undefined);
  const waiting = (a: Adventure) =>
    !runningIds.has(a.id) && !isPast(a) && a !== featured && wanted(a);
  const short = {
    id: "short" as SectionId,
    list: order(game.filter((a) => !isProgramme(a) && waiting(a))),
  };
  // The app cannot say what a hero's own adventure is for, so it only shows unfiltered. One
  // retired on another device is under way or gone.
  const own = adventures
    .filter(
      (a) =>
        goal === null &&
        a.author === USER_QUEST_AUTHOR &&
        a.isActive === 1 &&
        !runningIds.has(a.id) &&
        !isPast(a),
    )
    .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));

  const sections: { id: SectionId; list: Adventure[] }[] = [
    { id: "active", list: running.slice(1) },
    short,
    { id: "yours", list: order(own) },
    { id: "past", list: past },
  ];
  return {
    featured,
    newcomer,
    hasDone,
    picked: shown,
    soon: goal === null,
    sections: sections.filter((s) => s.list.length > 0),
  };
}

/** The big line of the card: where the run is, today's session done, or a road not begun. */
export function posterWords(s: {
  run: object | null;
  doneToday: boolean;
  index: number;
  done: number;
  total: number;
}) {
  if (!s.run) return { kind: "new" as const };
  if (s.doneToday) return { kind: "doneToday" as const, done: s.done, total: s.total };
  return { kind: "running" as const, session: s.index + 1, total: s.total };
}

/** The card's two big lines. Null on a road not begun: each page says its length its own way. */
export function posterHeadline(t: TFunction, words: ReturnType<typeof posterWords>) {
  if (words.kind === "doneToday") {
    return {
      headline: t("adventures.count_of", { done: words.done, total: words.total }),
      subline: t("adventures.sessions_done"),
    };
  }
  if (words.kind === "running") {
    return {
      headline: t("adventures.step_label", { count: words.session }),
      subline: t("adventures.of_total", { total: words.total }),
    };
  }
  return null;
}

/** A road not begun, as one big figure with its unit beside it: weeks once the pace is read. */
export function newHeadline(t: TFunction, steps: number, pace: number | null | undefined) {
  if (pace === undefined) {
    return {
      headline: String(steps),
      unit: t("adventures.unit_sessions", { count: steps }),
      subline: null,
    };
  }
  const count = adventureWeeks(steps, pace ?? undefined);
  return {
    headline: `≈ ${count}`,
    unit: t("adventures.unit_weeks", { count }),
    subline: t("adventures.steps", { count: steps }),
  };
}
