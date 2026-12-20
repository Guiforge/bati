import type { ClaimedBases, ClaimedStages } from "@/db/village";
import type { BuildingId } from "@/src/engine/scene/types";

export type GagKeptInput = {
  /** The derived level of each building; null until the scene is read (or when it failed). */
  levels: Readonly<Record<BuildingId, number>> | null;
  /** The claimed stages; null until read, or when the read failed. */
  claimed: ClaimedStages | null;
  /** The claimed bases; null until read, or when the read failed (never `{}` standing for a failure). */
  bases: ClaimedBases | null;
  upgrades: Readonly<Partial<Record<BuildingId, BuildingId>>>;
  /** The visit's automatic claim is written (VillageScene `amorceePour`). */
  amorceDone: boolean;
};

/** Writes `villageGagKept` once, when the key is absent and everything it reads was read. */
// red stub: the green commit writes it
export function useGagKept(_: GagKeptInput): void {
  // writes nothing yet
}
