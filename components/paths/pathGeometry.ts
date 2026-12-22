import type { TFunction } from "i18next";
import { PATH_BOX, PATH_PLACES, PATH_POINTS } from "@/constants/pathMap";
import { rawColors } from "@/constants/rawColors";
import type { PathNodeState, PathTree, PathTreeNode } from "@/db/exercises";
import { localizedName } from "@/src/i18n/localized";
import type { AppLanguage } from "@/stores/settings";

const PLACE_ORDER = Object.keys(PATH_PLACES);

/**
 * The trees in the order the screen shows them, and the one to open: the one `wanted` names (a
 * `PATH_PLACES` key), else the one worked last, else the first. The Journal's card and the screen
 * both read it here, so the card names the tree its tap opens.
 */
export function openingOf(
  all: readonly PathTree[],
  wanted?: string,
): { trees: PathTree[]; tree: PathTree | undefined } {
  const rank = (tree: PathTree) => {
    const i = PLACE_ORDER.indexOf(tree.root.enName);
    return i === -1 ? PLACE_ORDER.length : i;
  };
  const trees = [...all].sort((a, b) => rank(a) - rank(b));
  const byKey = trees.find((tr) => wanted && PATH_PLACES[tr.root.enName]?.key === wanted);
  const lastWorked = trees
    .filter((tr) => tr.lastWorkedAt !== null)
    .sort((a, b) => (b.lastWorkedAt ?? 0) - (a.lastWorkedAt ?? 0))[0];
  return { trees, tree: byKey ?? lastWorked ?? trees[0] };
}

/** Where the hero stands on a tree: the first step in progress, else its last movement. */
export function focusOf(tree: PathTree): PathTreeNode | undefined {
  return tree.nodes.find((n) => n.state === "current") ?? tree.nodes[tree.nodes.length - 1];
}

/** "Pousser", or the root's own name for a tree `PATH_PLACES` does not know yet. */
export function treeLabel(tree: PathTree, language: AppLanguage, t: TFunction): string {
  const place = PATH_PLACES[tree.root.enName];
  return place ? t(`pathTrees.group_${place.key}`) : localizedName(tree.root, language);
}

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
    parts.push(t("pathTrees.left", { count: node.required - node.metTarget }));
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

/** A label's widest, in dp. Two neighbours on the paintings stand about this far apart. */
export const LABEL_WIDTH = 112;
const LABEL_FONT = 12;
/** Bold Noto Sans, average advance in em: Android cuts a word that does not fit, it never shrinks it. */
const glyphEm = (word: string) => (/\p{Script=Cyrillic}/u.test(word) ? 0.73 : 0.66);

/** Android does not break after a hyphen unless told it may. Never inside "L-Sit". */
export const breakable = (name: string) => name.replace(/(?<=\p{L}{3})-(?=\p{L}{3})/gu, "-\u200B");

/**
 * The label's font size: it follows the reader's setting up to 1.3, then gives way to its longest
 * word, so "Hohlkörperhaltung" is smaller rather than cut in two. The sheet has it in full size.
 */
export function labelFont(name: string, width: number, fontScale: number): number {
  const words = breakable(name).split(/[\s\u200B]+/);
  const widest = Math.max(...words.map((word) => word.length * glyphEm(word)));
  const fits = (width - 12) / widest;
  return Math.max(9, Math.min(LABEL_FONT * Math.min(fontScale, 1.3), fits));
}
