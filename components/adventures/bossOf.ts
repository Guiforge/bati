import { type ArtSource, getBossAsset, getBossKey } from "@/constants/assetMap";
import { bossLocalizedName } from "@/constants/bosses";
import type { Adventure } from "@/db";
import type { AppLanguage } from "@/stores/settings";

export type Boss = { name: string; art: ArtSource };

const NO_NAME = { en: "", fr: "", de: "", es: "", ru: "", zh: "" };

/**
 * The monster an adventure ends on, by its painting's name. Only a painted one: the promise "un
 * boss à la fin" shows who, and invents no one, so a route or an unpainted boss gives null.
 */
export function bossOf(
  a: Pick<Adventure, "kind" | "bossImagePath">,
  language: AppLanguage,
): Boss | null {
  if (a.kind !== "boss" || !a.bossImagePath || !getBossKey(a.bossImagePath)) return null;
  const name = bossLocalizedName(a.bossImagePath, 0, NO_NAME)[language];
  return name ? { name, art: getBossAsset(a.bossImagePath) } : null;
}
