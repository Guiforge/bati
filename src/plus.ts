import { requireOptionalNativeModule } from "expo";
import { getPreference, setPreference } from "@/db/preferences";
import { DISTRIBUTION, PLUS_ON_SALE } from "@/src/distribution";
import { reportError } from "@/src/reportError";

/**
 * What the hero may use, in one place. Never import the native module's folder: it lives in
 * Guiforge/bati-play and only the play build clones it (docs/play-module.md), so it is reached by
 * name and may be null (jest, F-Droid, GitHub, a play build without the clone). What was last known
 * then answers.
 */
type PlayPurchase = { productId: string; token: string; acknowledged: boolean };
type BatiPlayNativeModule = {
  queryPurchases(): Promise<PlayPurchase[]>;
  queryProductDetails(ids: string[]): Promise<unknown[]>;
  launchPurchase(id: string): Promise<boolean>;
  acknowledge(token: string): Promise<boolean>;
  requestReview(): Promise<boolean>;
};

export const playModule = requireOptionalNativeModule<BatiPlayNativeModule>("BatiPlay");

/** What content asks for. It never names a product: the table below does. */
type Right = "creation";

/** What each product opens, `*` being everything. A product added later is one line here. */
const RIGHTS: Readonly<Record<string, readonly (Right | "*")[]>> = { bati_plus: ["*"] };

/** The products this phone's store account owned at the last answer, as JSON. Device-local (db/backup.ts). */
const OWNED_KEY = "ownedProducts";

/**
 * shortcut: unlimited until launch day, when the real ceilings are set here and the "full forge"
 * screen is opened where `canCreate` answers no.
 */
const LIMITS = { exercises: Number.POSITIVE_INFINITY, quests: Number.POSITIVE_INFINITY };

/** Free on fdroid and github, and on play until it is on sale: the store is never asked. */
const open = (): boolean => DISTRIBUTION !== "play" || !PLUS_ON_SALE;

async function lastKnown(): Promise<string[]> {
  const ids: unknown = JSON.parse((await getPreference(OWNED_KEY)) ?? "[]");
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

/**
 * Asks the store, and keeps its answer. Only an answer takes a product away: while the store cannot
 * be reached, for a day or a year, what this phone last knew stands.
 */
async function readOwned(): Promise<string[]> {
  if (playModule) {
    try {
      const owned = (await playModule.queryPurchases()).filter((p) =>
        Object.hasOwn(RIGHTS, p.productId),
      );
      const ids = owned.map((p) => p.productId);
      await setPreference(OWNED_KEY, JSON.stringify(ids));
      // Play refunds what is not acknowledged in three days; a failure here never revokes the answer.
      for (const p of owned) {
        if (p.acknowledged) continue;
        try {
          await playModule.acknowledge(p.token);
        } catch (error) {
          reportError("plus.acknowledge", error);
        }
      }
      return ids;
    } catch (error) {
      reportError("plus.query", error);
    }
  }
  return lastKnown();
}

let inflight: Promise<string[]> | null = null;

/** Single flight: two callers at once share one read, so a token is acknowledged once. */
function ownedProducts(): Promise<string[]> {
  inflight ??= readOwned().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** The one question content asks. Always yes on fdroid and github. */
export async function hasRight(right: Right): Promise<boolean> {
  if (open()) return true;
  return (await ownedProducts()).some((id) =>
    RIGHTS[id]?.some((opened) => opened === "*" || opened === right),
  );
}

/**
 * Whether one more exercise or quest may be written by hand. Import, restore and sync never ask.
 * The count is read only when a limit is set, and a count that cannot be read lets it through.
 */
export async function canCreate(
  kind: keyof typeof LIMITS,
  count: () => Promise<number>,
): Promise<boolean> {
  if (LIMITS[kind] === Number.POSITIVE_INFINITY) return true;
  const current = await Promise.resolve()
    .then(count)
    .catch((error: unknown) => {
      reportError(`plus.limit.${kind}`, error);
      return 0;
    });
  return current < LIMITS[kind] || (await hasRight("creation"));
}
