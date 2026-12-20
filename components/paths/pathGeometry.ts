import type { TFunction } from "i18next";
import { PATH_BOX, PATH_POINTS } from "@/constants/pathMap";
import { rawColors } from "@/constants/rawColors";
import type { PathNodeState, PathTreeNode } from "@/db/exercises";

/**
 * Where a node is drawn, in the 360 x 803 box. A movement `PATH_POINTS` does not know yet stacks on
 * the centre line, one step per depth: ugly but visible, and `__tests__/path-trees.test.ts` is what
 * makes a content change add its point.
 */
export function pointOf(node: PathTreeNode): readonly [number, number] {
  return PATH_POINTS[node.exercise.enName] ?? [PATH_BOX.width / 2, 700 - 100 * node.depth];
}

/** The curve joining a movement to its prerequisite: it leaves the lower node upward and arrives from below. */
export function edgePath(from: readonly [number, number], to: readonly [number, number]): string {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const rise = y1 - y2;
  return `M${x1} ${y1}C${x1} ${y1 - rise * 0.55} ${x2} ${y2 + rise * 0.45} ${x2} ${y2}`;
}

/** The pips a current movement shows: only when one or two sessions are done, never a scolding 0 of 3. */
export function pipsOf(node: PathTreeNode, lightened: boolean): number | null {
  const shown = node.state === "current" && !lightened && !node.setAside && node.metTarget > 0;
  return shown ? node.metTarget : null;
}

/** The accessible name: the movement, then where the hero stands on it, never colour alone. */
export function nodeLabel(
  node: PathTreeNode,
  name: string,
  lightened: boolean,
  t: TFunction,
): string {
  const parts = [name, t(`pathTrees.state_${node.state}`)];
  if (node.setAside) parts.push(t("pathTrees.aside"));
  if (pipsOf(node, lightened) !== null) {
    parts.push(t("exercises.next_step_progress", { count: node.required - node.metTarget }));
  }
  return parts.join(", ");
}

/** The picture's diameter per state, in dp: every one clears the 48 dp touch floor. */
export const NODE_SIZE: Record<PathNodeState, number> = { acquired: 54, current: 64, ahead: 50 };
export const RING = {
  acquired: rawColors.resourceGold,
  current: rawColors.primaryText,
  ahead: rawColors.textSecondary,
} as const;
