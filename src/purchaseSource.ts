import { requireOptionalNativeModule } from "expo";

export type Purchase = {
  productId: string;
  token: string;
  acknowledged: boolean;
  /** Paid for later, in cash for instance: nothing is owned yet. */
  pending?: boolean;
};

/** Where purchases come from: Google Play, or the fake one of a dev build (`purchaseSource.fake.ts`). */
export type PurchaseSource = {
  queryPurchases(): Promise<Purchase[]>;
  queryProductDetails(ids: string[]): Promise<{ productId: string; price: string | null }[]>;
  /** False when the hero backed out. True says nothing of a right: read `queryPurchases`. */
  launchPurchase(id: string): Promise<boolean>;
  acknowledge(token: string): Promise<boolean>;
};

/**
 * Never import the native module's folder: it lives in Guiforge/bati-play and only the play build
 * clones it (docs/play-module.md), so it is reached by name and may be null (jest, F-Droid, GitHub,
 * a play build without the clone).
 */
export const playModule = requireOptionalNativeModule<
  PurchaseSource & { requestReview(): Promise<boolean> }
>("BatiPlay");
