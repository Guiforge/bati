import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";
import { getPreference, setPreference } from "@/db/preferences";
import { DISTRIBUTION, PLUS_ON_SALE } from "@/src/distribution";
import { reportError } from "@/src/reportError";

/**
 * The entitlement, in one place. Never import the native module's folder: it is removed from the
 * F-Droid build by the recipe, so it is reached by name and may be null (jest, F-Droid, GitHub,
 * and any build before the module ships). Every call below then answers from the cache.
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

/** The product ids, one home. */
const PRODUCTS = { subscription: "bati_plus", lifetime: "bati_plus_lifetime" } as const;
const PRODUCT_IDS: readonly string[] = Object.values(PRODUCTS);

/** What the phone last knew, so an offline launch keeps what was bought. Device-local (db/backup.ts). */
const CACHE_KEY = "plusEntitledCache";

/**
 * shortcut: unlimited until launch day, when the real ceilings are set here and the "full forge"
 * screen is opened where `canCreate` answers no.
 */
const LIMITS = { exercises: Number.POSITIVE_INFINITY, quests: Number.POSITIVE_INFINITY };

type PlusAction = "night" | "forge";

/** Free on fdroid and github, and on play until it is on sale: no read of the module or the cache. */
const open = (): boolean => DISTRIBUTION !== "play" || !PLUS_ON_SALE;

async function entitled(): Promise<boolean> {
  if (playModule) {
    try {
      const owned = (await playModule.queryPurchases()).filter((p) =>
        PRODUCT_IDS.includes(p.productId),
      );
      for (const p of owned) if (!p.acknowledged) await playModule.acknowledge(p.token);
      await setPreference(CACHE_KEY, owned.length > 0 ? "1" : "0");
      return owned.length > 0;
    } catch (error) {
      reportError("plus.query", error);
    }
  }
  return (await getPreference(CACHE_KEY)) === "1";
}

async function can(_action: PlusAction): Promise<boolean> {
  return open() || (await entitled());
}

/** True at once when open, else once the entitlement is read (false until then). */
export function usePlus(): boolean {
  const [plus, setPlus] = useState(open);
  useEffect(() => {
    if (open()) return;
    let cancelled = false;
    can("night")
      .then((v) => {
        if (!cancelled) setPlus(v);
      })
      .catch((e: unknown) => reportError("plus.read", e));
    return () => {
      cancelled = true;
    };
  }, []);
  return plus;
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
  return current < LIMITS[kind] || (await can("forge"));
}
