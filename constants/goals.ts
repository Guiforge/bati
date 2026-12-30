import type { PathPlaceKey } from "@/constants/pathMap";
import type { QuestTargetType } from "@/db/schema";

export type GoalMilestone = {
  /** Seed `enName`. */
  movement: string;
  /** Its short name on the path: `adventures.goal_step_*`. */
  label: "wall" | "free" | "shift" | "fingers" | "one_arm";
  /** Held once per side: the milestone says so. */
  perSide?: true;
  type: QuestTargetType;
  /** Reached with three sets at this value in one session (`reached`, db/chapters.ts). */
  value: number;
  /** The programme that takes the hero there (`enTitle`). */
  programme: string;
};

/**
 * The milestones of a goal, easiest first, by the theme its poster carries (`PROGRAMMES`). A theme
 * without them shows its chapters as cards. Two milestones may name one movement, longer each time.
 */
export const GOAL_STEPS: Readonly<Record<string, readonly GoalMilestone[]>> = {
  handstand: [
    {
      movement: "Wall Handstand",
      label: "wall",
      type: "time",
      value: 30,
      programme: "On Your Hands",
    },
    { movement: "Free Handstand", label: "free", type: "time", value: 5, programme: "Head Down" },
    { movement: "Free Handstand", label: "free", type: "time", value: 30, programme: "Head Down" },
    {
      movement: "Free Handstand",
      label: "free",
      type: "time",
      value: 60,
      programme: "On One Hand",
    },
    {
      movement: "Weight-Shift Handstand",
      label: "shift",
      type: "time",
      value: 10,
      perSide: true,
      programme: "On One Hand",
    },
    {
      movement: "Fingertip Handstand",
      label: "fingers",
      type: "time",
      value: 10,
      perSide: true,
      programme: "On One Hand",
    },
    {
      movement: "One-Arm Handstand",
      label: "one_arm",
      type: "time",
      value: 5,
      perSide: true,
      programme: "On One Hand",
    },
  ],
};

/**
 * What a hero said they can do, as it is stored: the milestone itself, never its rank, so one added
 * later in the middle moves nobody. Empty for "starting out".
 */
export function milestoneId(theme: string, known: number): string {
  const step = GOAL_STEPS[theme]?.[known - 1];
  return step ? `${step.movement}:${step.value}` : "";
}

/** How many milestones that is today. A value since removed reads as the one under it. Null: not an answer. */
export function knownFrom(theme: string, id: unknown): number | null {
  if (typeof id !== "string") return null;
  if (id === "") return 0;
  const [movement, value] = id.split(":");
  const at = (GOAL_STEPS[theme] ?? []).findLastIndex(
    (s) => s.movement === movement && s.value <= Number(value),
  );
  return at === -1 ? null : at + 1;
}

/** The path tree a goal's milestones stand on: what to work before the first of them. */
export const GOAL_TREE: Readonly<Record<string, PathPlaceKey>> = { handstand: "push" };

/** The holds a goal is made of: their target follows the hero's record (`liftedHold`). */
export const GOAL_HOLDS: ReadonlySet<string> = new Set(
  Object.values(GOAL_STEPS).flatMap((steps) =>
    steps.filter((s) => s.type === "time").map((s) => s.movement),
  ),
);

/** What a session of these programmes is for: `adventures.goal_session_*` and its `_why`. */
export type GoalSession = "balance" | "strength" | "one_hand" | "body" | "light";

/** Quest `enTitle` -> its part in the turn the three sessions of a programme take. */
export const GOAL_SESSIONS: Readonly<Record<string, GoalSession>> = {
  "The Mill Wall": "balance",
  "The Windy Jetty": "strength",
  "The Mill Steps": "body",
  "The Night Porch": "balance",
  "The Low Beam": "strength",
  "The Upside-Down Attic": "body",
  "The Clockmaker's Workshop": "balance",
  "Behind the Clock Face": "one_hand",
  "The Handler's Vigil": "light",
};

/** The goal with milestones a programme belongs to. */
export const goalThemeOf = (programme: string): string | undefined =>
  Object.entries(GOAL_STEPS).find(([, steps]) => steps.some((s) => s.programme === programme))?.[0];
