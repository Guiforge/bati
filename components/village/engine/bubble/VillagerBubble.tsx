import { useState } from "react";
import { Bulle, ContenuVillageois } from "@/components/village/iso/Bulle";
import type { Role } from "@/components/village/iso/marcheurs";

export type BubbleVillager = {
  id: string;
  role: string;
  habitant: boolean;
  anchor: readonly [number, number];
};

/** A villager's bubble over the map, tail at its head: the legacy frame and content (G8 moves them here). */
export function VillagerBubble({
  villager,
  day,
  zone,
  onClose,
}: {
  villager: BubbleVillager | null;
  day: number;
  zone: { w: number; h: number };
  onClose: () => void;
}) {
  // Mounted at the first opening, as the building's: a closed frame would double the sheet's test ids.
  const [mounted, setMounted] = useState(false);
  if (villager && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <Bulle
      ouverte={
        villager && {
          cible: {
            type: "villageois",
            id: villager.id,
            role: villager.role as Role,
            habitant: villager.habitant,
          },
          ancre: villager.anchor,
        }
      }
      onClose={onClose}
      zone={zone}
      contenu={(o, nom) =>
        o.cible.type === "villageois" ? (
          <ContenuVillageois
            id={o.cible.id}
            role={o.cible.role}
            habitant={o.cible.habitant}
            jour={day}
            nom={nom}
          />
        ) : null
      }
    />
  );
}
