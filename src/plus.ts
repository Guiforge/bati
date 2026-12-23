import { AppState } from "react-native";
import { getPreference, setPreference } from "@/db/preferences";
import { DISTRIBUTION, PLUS_ON_SALE } from "@/src/distribution";
import { type PurchaseSource, playModule } from "@/src/purchaseSource";
import { fakeSource } from "@/src/purchaseSource.fake";
import { reportError } from "@/src/reportError";

/**
 * What the hero may use, in one place. A right is read from this phone, at once and offline. The
 * store is asked apart from that: at launch, on the return to the app, and after a purchase.
 */

/** The pretend store of a dev build, once a state is picked in Dev tools. A release never reads it. */
const fake = (): PurchaseSource | null => (__DEV__ ? fakeSource() : null);

const store = (): PurchaseSource | null => fake() ?? playModule;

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
const open = (): boolean => !fake() && (DISTRIBUTION !== "play" || !PLUS_ON_SALE);

async function ownedProducts(): Promise<string[]> {
  const ids: unknown = JSON.parse((await getPreference(OWNED_KEY)) ?? "[]");
  return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
}

async function askStore(): Promise<void> {
  const from = store();
  if (!from) return;
  try {
    const owned = (await from.queryPurchases()).filter(
      (p) => !p.pending && Object.hasOwn(RIGHTS, p.productId),
    );
    await setPreference(OWNED_KEY, JSON.stringify(owned.map((p) => p.productId)));
    // Play refunds what is not acknowledged in three days. A failure here never revokes the answer,
    // and the next read tries again.
    for (const p of owned) {
      if (p.acknowledged) continue;
      await from
        .acknowledge(p.token)
        .catch((error: unknown) => reportError("plus.acknowledge", error));
    }
  } catch (error) {
    reportError("plus.query", error);
  }
}

let inflight: Promise<void> | null = null;

/**
 * Asks the store what is owned and keeps its answer. Only an answer takes a product away: while the
 * store cannot be reached, for a day or a year, what this phone last knew stands. Never throws, and
 * single flight, so a token is acknowledged once.
 */
export function refreshPurchases(): Promise<void> {
  if (open()) return Promise.resolve();
  inflight ??= askStore().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Asks again on each return to the app: a pending payment clears, or a refund lands, outside it. */
export function keepPurchasesInStep(): { remove(): void } {
  return AppState.addEventListener("change", (status) => {
    if (status === "active") {
      refreshPurchases().catch((e: unknown) => reportError("plus.refresh", e));
    }
  });
}

/**
 * Buys `id`, then answers whether it is owned now: false when the hero backed out or the payment is
 * pending. Throws the store's error, unless the product turns out to be owned already.
 */
export async function buy(id: "bati_plus"): Promise<boolean> {
  const from = store();
  if (open() || !from) return false;
  let failure: unknown = null;
  await from.launchPurchase(id).catch((error: unknown) => {
    failure = error;
  });
  // The store's sheet closing is a return to the app: a read may be under way, asked before the
  // purchase was known.
  await inflight;
  await refreshPurchases();
  if ((await ownedProducts()).includes(id)) return true;
  if (failure) throw failure;
  return false;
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
