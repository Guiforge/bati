// The level ritual's door on the Village tab (G8L-24): a village level not seen yet plays on the first opening after
// the change. "Seen" is the big feasts' list (db/preferences.ts): a level is marked there once its ritual is over, so
// one the app was closed on plays again at the next opening. A building's ritual has no door here: it plays on the
// player's Evolve tap (nothing evolves by itself, VI-29), and its claim, written at the growth's end, is its mark.
import { useEffect, useState } from "react";
import { preferences } from "@/db/preferences";
import { reportError } from "@/src/reportError";

const PREFIX = "village-level:";
const keyOf = (level: number) => `${PREFIX}${level}`;

/** The highest level a ritual was seen for, null when none ever was. */
export function seenLevel(ids: readonly string[]): number | null {
  const levels = ids.flatMap((id) =>
    id.startsWith(PREFIX) ? [Number(id.slice(PREFIX.length))] : [],
  );
  return levels.length > 0 ? Math.max(...levels) : null;
}

export function useChangeRitual(a: {
  /** RITUEL with the iso map. */
  on: boolean;
  focused: boolean;
  /** The village level drawn, null before the scene is read. */
  level: number | null;
}) {
  // undefined: not read yet
  const [seen, setSeen] = useState<number | null | undefined>(undefined);
  const known = a.level !== null;
  useEffect(() => {
    if (!a.on || !a.focused || !known) return;
    let live = true;
    preferences
      .getBigFeastsShown()
      .then((ids) => {
        if (live) setSeen(seenLevel(ids));
      })
      .catch((error) => reportError("village.ritualSeen", error));
    return () => {
      live = false;
    };
  }, [a.on, a.focused, known]);
  // The first read ever is the baseline: the level drawn today is taken as seen, so the update replays nothing.
  useEffect(() => {
    if (seen !== null || a.level === null) return;
    const level = a.level;
    preferences
      .markBigFeastShown(keyOf(level))
      .then(() => setSeen(level))
      .catch((error) => reportError("village.ritualSeen", error));
  }, [seen, a.level]);
  const levelChange =
    a.on && typeof seen === "number" && a.level !== null && a.level > seen
      ? { from: seen, to: a.level }
      : null;
  const onLevelSeen = (to: number) => {
    preferences
      .markBigFeastShown(keyOf(to))
      .catch((error) => reportError("village.ritualSeen", error))
      // a failed mark plays it again at the next opening, not again now
      .finally(() => setSeen(to));
  };

  // Stub (PR1 item 6): true once the seen-levels read is done.
  return { levelChange, onLevelSeen, read: true };
}
