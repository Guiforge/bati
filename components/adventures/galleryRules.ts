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

export type SectionId = "active" | "programmes" | "short" | "yours" | "past";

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

/**
 * The rows of a section, the chapters of one series together: side by side as rows of their own,
 * nothing said that the second follows the first.
 */
export function groupSeries<T extends { id: number }>(
  list: readonly T[],
  chapters: readonly ChapterLink[],
): T[][] {
  const groups: T[][] = [];
  for (const a of list) {
    const group = groups.at(-1);
    const after = chapters.find((c) => c.adventure.id === a.id)?.after.id;
    if (group && after !== undefined && group.at(-1)?.id === after) group.push(a);
    else groups.push([a]);
  }
  return groups;
}

/** Every programme of the game by theme, chapters in order: what the posters show. */
export function seriesOf(adventures: readonly Adventure[], chapters: readonly ChapterLink[]) {
  const number = (a: Adventure) => chapters.find((c) => c.adventure.id === a.id)?.number ?? 1;
  const groups = new Map<string, Adventure[]>();
  for (const a of adventures) {
    const theme = isProgramme(a) ? PROGRAMMES[a.enTitle] : undefined;
    if (theme) groups.set(theme, [...(groups.get(theme) ?? []), a]);
  }
  return [...groups].map(([theme, steps]) => ({
    theme,
    steps: steps.sort((a, b) => number(a) - number(b)),
  }));
}

/**
 * The gallery: who takes the big card, the next chapter announced under it, then the rows. Each
 * adventure appears once.
 */
export function gallerySections({
  adventures,
  runningIds,
  newestRun,
  finishedCounts,
  chapters,
  picked,
}: {
  adventures: readonly Adventure[];
  runningIds: ReadonlySet<number>;
  /** The adventure of the newest run under way. */
  newestRun: number | null;
  finishedCounts: ReadonlyMap<number, number>;
  chapters: readonly ChapterLink[];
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
  // A new hero: nothing under way, nothing finished.
  const newcomer = runningIds.size === 0 && finishedCounts.size === 0;

  if (shown === "done") {
    return {
      featured: undefined,
      following: undefined,
      newcomer,
      hasDone,
      picked: shown,
      soon: false,
      sections: past.length > 0 ? [{ id: "past" as SectionId, list: past }] : [],
    };
  }

  // The programmes, a series kept together in chapter order. Nothing to buy first: the one that
  // needs a bar was the first a new hero met.
  const rank = new Map(order(game).map((a, i) => [a.id, i]));
  const headOf = (a: Adventure): Adventure => {
    const before = chapterOf(a)?.after.id;
    const prev = game.find((b) => b.id === before);
    return prev ? headOf(prev) : a;
  };
  const programmes = game
    .filter(isProgramme)
    .map((a) => ({ a, head: headOf(a) }))
    .sort(
      (x, y) =>
        Number(x.head.kit.length > 0) - Number(y.head.kit.length > 0) ||
        (rank.get(x.head.id) ?? 0) - (rank.get(y.head.id) ?? 0) ||
        (chapterOf(x.a)?.number ?? 1) - (chapterOf(y.a)?.number ?? 1),
    )
    .map((p) => p.a);

  const running = order(adventures.filter((a) => runningIds.has(a.id)));
  // A filter never hides what is under way.
  const featured =
    running[0] ?? (newcomer ? programmes.find((a) => !chapterOf(a) && wanted(a)) : undefined);
  const nextChapter = chapters.find((c) => c.after.id === featured?.id);
  const following = game.find(
    (a) => a.id === nextChapter?.adventure.id && !runningIds.has(a.id) && !isPast(a),
  );

  const waiting = (a: Adventure) =>
    !runningIds.has(a.id) && !isPast(a) && a !== featured && a !== following && wanted(a);
  const weeks = { id: "programmes" as SectionId, list: programmes.filter(waiting) };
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
    // The programmes lead, for a new hero too (decided 2026-12-28).
    weeks,
    short,
    { id: "yours", list: order(own) },
    { id: "past", list: past },
  ];
  return {
    featured,
    following,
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
