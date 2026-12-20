import { useEffect, useState } from "react";
import { type ClaimedBases, type ClaimedStages, getGagKept, writeGagKeptOnce } from "@/db/village";
import type { BuildingId } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { drawnLevels, gagKeptOf } from "@/src/village/drawn";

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

/**
 * Writes `villageGagKept` once, when the key is absent and everything it reads was read. A failure is reported and the
 * next mount of the village screen (in practice the next app start) retries: a failed write is not retried on focus.
 * Returns the floor the map reads (`SceneInput.gagFloor`): the stored key, or, while it is absent, what the first
 * complete read decided and is about to write. Before both, null: the first visit after the update may draw a few
 * frames without the gag.
 */
export function useGagKept({
  levels,
  claimed,
  bases,
  upgrades,
  amorceDone,
}: GagKeptInput): ClaimedStages | null {
  // undefined: not read yet; null: the key is absent
  const [stored, setStored] = useState<ClaimedStages | null | undefined>(undefined);
  const [decided, setDecided] = useState<ClaimedStages | null>(null);
  const ready = levels !== null && claimed !== null && bases !== null && amorceDone;
  if (ready && decided === null) {
    setDecided(gagKeptOf({ drawn: drawnLevels(levels, claimed), bases, upgrades }));
  }
  useEffect(() => {
    getGagKept()
      .then(setStored)
      .catch((error) => {
        reportError("village.gagKept", error);
        setStored(null); // as absent: writeGagKeptOnce reads the key again before it writes
      });
  }, []);
  useEffect(() => {
    if (decided === null) return;
    writeGagKeptOnce(decided).catch((error) => reportError("village.gagKept", error));
  }, [decided]);
  return stored === undefined ? null : (stored ?? decided);
}
