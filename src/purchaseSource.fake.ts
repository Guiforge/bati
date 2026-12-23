import type { Purchase, PurchaseSource } from "@/src/purchaseSource";

/** What the pretend store holds. `refunded` answers like `none`: the store lists nothing any more. */
export const FAKE_STATES = ["none", "purchased", "pending", "refunded", "offline"] as const;
export type FakeState = (typeof FAKE_STATES)[number];

// shortcut: in memory, so a restart goes back to the real store; keep it in a preference if a
// scenario needs to survive one.
let state: FakeState | null = null;
let acknowledged = false;

/** Null switches the pretend store off. Anything else also puts Bati+ on sale, in this dev build only. */
export function setFakeState(next: FakeState | null): void {
  state = next;
  acknowledged = false;
}

function reach(): FakeState {
  if (state === null || state === "offline") throw new Error("fake store: offline");
  return state;
}

/** Answers like the store does: later, and with a rejection when it cannot be reached. */
const answer = <T>(read: (held: FakeState) => T): Promise<T> =>
  Promise.resolve().then(() => read(reach()));

/** Google Play for a dev build: `src/plus.ts` reads it under `__DEV__` only. */
const source: PurchaseSource = {
  queryPurchases: () =>
    answer((held): Purchase[] =>
      held === "purchased" || held === "pending"
        ? [{ productId: "bati_plus", token: "fake", acknowledged, pending: held === "pending" }]
        : [],
    ),
  queryProductDetails: (ids) =>
    answer(() => ids.map((productId) => ({ productId, price: "1,23 €" }))),
  launchPurchase: () =>
    answer((held) => {
      if (held !== "pending") setFakeState("purchased");
      return true;
    }),
  acknowledge: () =>
    answer(() => {
      acknowledged = true;
      return true;
    }),
};

export const fakeSource = (): PurchaseSource | null => (state === null ? null : source);
