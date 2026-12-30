import { Image } from "expo-image";
import { View } from "react-native";
import { peintDe } from "@/components/village/paintedBuildings";
import { type Masque, opaque } from "@/components/village/spriteMask";
import { getBuildingIconAsset } from "@/constants/assetMap";
import { buildingStageFor } from "@/constants/buildingStages";
import type { VillageGrowth } from "@/db/village";

/** The painted part of a sprite, in its pixels: the sprite itself is mostly the sky over the building. */
function paintedBox(m: Masque) {
  let [l, t, r, b] = [m.w, m.h, 0, 0];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++)
      if (opaque(m, x * m.pas, y * m.pas)) {
        l = Math.min(l, x);
        t = Math.min(t, y);
        r = Math.max(r, x + 1);
        b = Math.max(b, y + 1);
      }
  return r > l ? { x: l * m.pas, y: t * m.pas, w: (r - l) * m.pas, h: (b - t) * m.pas } : null;
}

/** A building as the village's map draws it, cut to its own outline; its icon when it has no painting. */
export function BuildingPainting({
  building,
  size,
}: {
  building: Pick<VillageGrowth, "code" | "relatedMuscle" | "newLevel">;
  size: number;
}) {
  const { code, relatedMuscle, newLevel } = building;
  const sprite = peintDe(code, buildingStageFor(code, newLevel), "jour");
  const box = sprite?.masque ? paintedBox(sprite.masque) : null;
  if (!sprite || !box)
    return (
      <Image
        source={getBuildingIconAsset(code, relatedMuscle, newLevel)}
        style={{ width: size, height: size }}
        contentFit="contain"
        accessible={false}
      />
    );
  const k = size / Math.max(box.w, box.h);
  return (
    <View style={{ width: size, height: size, overflow: "hidden" }}>
      <Image
        testID={`building-painting-${code}`}
        source={sprite.image}
        style={{
          position: "absolute",
          width: sprite.size[0] * k,
          height: sprite.size[1] * k,
          left: (size - box.w * k) / 2 - box.x * k,
          // Stood on the foot of the tile, so a row of them shares one ground.
          top: size - (box.y + box.h) * k,
        }}
        contentFit="contain"
        accessible={false}
      />
    </View>
  );
}
