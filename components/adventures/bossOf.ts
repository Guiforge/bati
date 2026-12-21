import { type ArtSource, getBossAsset, getBossKey } from "@/constants/assetMap";
import type { Adventure } from "@/db";

/**
 * The painting of the monster an adventure ends on, shown before the hero meets it. Only a painted
 * one: a route or an unpainted boss gives null, so the promise invents no one. Its name waits for
 * the fight.
 */
export function bossArt(a: Pick<Adventure, "kind" | "bossImagePath">): ArtSource | null {
  if (a.kind !== "boss" || !a.bossImagePath || !getBossKey(a.bossImagePath)) return null;
  return getBossAsset(a.bossImagePath);
}
