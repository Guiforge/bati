import { useState } from "react";

import { Bulle, ContenuBatiment } from "@/components/village/MapBubble";
import type { RecentFeeds } from "@/db/milestone";
import type { BuildingCode } from "@/db/schema";
import type { VillageBuilding } from "@/db/village";
import type { VillageYearsView } from "@/db/villageYears";
import type { AppLanguage } from "@/stores/settings";

type Props = {
  /** The open building, or null. */
  code: BuildingCode | null;
  buildings: readonly VillageBuilding[];
  ready: ReadonlySet<BuildingCode>;
  language: AppLanguage;
  feeds: RecentFeeds | null;
  years: VillageYearsView | null;
  baseRankOf: (code: BuildingCode) => number;
  zone: { w: number; h: number };
  onClose: () => void;
  onClaim: (code: BuildingCode) => void;
  onFollow: (code: BuildingCode) => void;
};

/**
 * A building's panel, docked over the map; above 130 % text or in landscape the frame turns it
 * into its bottom sheet with the same content, read live (`etatBulle`). Back closes either form.
 * Mounted at the first opening and kept, so the sheet can slide shut.
 * shortcut: the frame and content are the legacy iso ones (Bulle.tsx), move them here when G8 deletes iso/.
 */
export function BuildingBubble({
  code,
  buildings,
  ready,
  language,
  feeds,
  years,
  baseRankOf,
  zone,
  onClose,
  onClaim,
  onFollow,
}: Props) {
  const [mounted, setMounted] = useState(false);
  if (code && !mounted) setMounted(true);
  const building = code ? buildings.find((b) => b.code === code) : undefined;
  if (!mounted) return null;
  return (
    <Bulle
      ouverte={
        building
          ? { cible: { type: "batiment", code: building.code }, ancre: [0, 0], sansAncre: true }
          : null
      }
      onClose={onClose}
      zone={zone}
      // From the subject the frame hands over, not from `code`: it keeps the closed one while the sheet slides shut.
      contenu={(o, nom) => {
        const { cible } = o;
        const shown =
          cible.type === "batiment" ? buildings.find((b) => b.code === cible.code) : undefined;
        return shown ? (
          <ContenuBatiment
            building={shown}
            pret={ready.has(shown.code)}
            nom={nom}
            language={language}
            feeds={feeds}
            years={years}
            baseRank={baseRankOf(shown.code)}
            onClose={onClose}
            onClaim={(b) => onClaim(b.code)}
            onSuivre={onFollow}
          />
        ) : null;
      }}
    />
  );
}
