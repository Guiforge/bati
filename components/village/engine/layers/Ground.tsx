import { useContext } from "react";
import { PixelRatio } from "react-native";
import Svg, { ClipPath, Defs, G, Path } from "react-native-svg";
import type { Rect } from "@/src/engine/core/projection";
import { shadowPathsByTile } from "@/src/engine/scene/costs";
import { decodeSize } from "@/src/engine/scene/decode";
import { bled, GROUND_RASTER } from "@/src/engine/scene/ground";
import type { Entity, Scene, SceneInput } from "@/src/engine/scene/types";
import { reportError } from "@/src/reportError";
import { colourOf } from "../colour";
import { groundRasterAt, mapMeta, shadowsOf } from "../content";
import { openDecodeCap, RestLevelContext, uriOf, useDecodeLevel } from "../kinds/art";
import { MapImage as Image } from "../kinds/MapImage";
import { Skirt } from "../kinds/Skirt";
import { useHeldEntities } from "../runtime/useHeldEntities";

/** One tile's Svg: absolute at the tile's rect, its viewBox the same rect. */
function TileSvg({ id, rect: r, children }: { id: string; rect: Rect; children: React.ReactNode }) {
  return (
    <Svg
      testID={id}
      style={{ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h }}
      width={r.w}
      height={r.h}
      viewBox={`${r.x} ${r.y} ${r.w} ${r.h}`}
    >
      {children}
    </Svg>
  );
}

/** One baked tile: its webp at its pose, decoded at the rest level's size; the reload contract is svgVariables. */
function TileImage({
  entity,
  tile,
  onTile,
}: {
  entity: Entity;
  tile: { source: number; size: readonly [number, number] };
  onTile?: (id: string) => void;
}) {
  const rest = useContext(RestLevelContext);
  const decode = useDecodeLevel(entity.id);
  const { x, y, w, h } = bled(entity.pose);
  const size = decodeSize(
    entity.pose,
    { w: tile.size[0], h: tile.size[1] },
    PixelRatio.get(),
    openDecodeCap(),
    mapMeta.zoom.decode[decode] ?? 1,
  );
  return (
    <Image
      testID={entity.id}
      source={{ uri: uriOf(tile.source), width: size.w, height: size.h }}
      contentFit="contain"
      svgVariables={{ "--detail": rest }}
      transition={0}
      style={{ position: "absolute", left: x, top: y, width: w, height: h }}
      onLoad={() => onTile?.(entity.id)}
      onError={(e) => {
        reportError("village.image", e.error);
        onTile?.(entity.id);
      }}
    />
  );
}

export function Ground({
  scene,
  input,
  light,
  onTile,
}: {
  scene: Scene;
  input: SceneInput;
  light: "day" | "night";
  onTile?: (id: string) => void;
}) {
  const level = input.village.villageLevel;
  const { tiles } = groundRasterAt(level, light);
  const entities = scene.layers.ground.filter((e) => e.configId === GROUND_RASTER);
  const byTile = shadowPathsByTile(scene, shadowsOf);
  // a building's patch is mounted with it and stays, hidden, when a lower input drops it
  const held = useHeldEntities(scene.layers.ground);
  return (
    <>
      {entities.map((e) => {
        const tile = tiles.find((t) => t.key === e.slot[0]?.visual);
        if (!tile) throw new Error(`no ground tile for ${e.id} (${e.slot[0]?.visual})`);
        return <TileImage key={e.id} entity={e} tile={tile} onTile={onTile} />;
      })}
      {held.shown
        .filter((e) => e.kind === "skirt")
        .map((e) => (
          <Skirt key={e.id} entity={e} light={light} hidden={!held.isCurrent(e.id)} />
        ))}
      {entities.map((e, i) => {
        const paths = byTile.get(e.id) ?? [];
        if (paths.length === 0) return null;
        const r = e.pose;
        const clip = `s-${i}`;
        return (
          <TileSvg key={`shadow:${e.id}`} id={`shadow:${e.id}`} rect={r}>
            <Defs>
              <ClipPath id={clip}>
                {paths.map((d) => (
                  <Path key={d} d={d} />
                ))}
              </ClipPath>
            </Defs>
            <G clipPath={`url(#${clip})`} clipRule="nonzero">
              <Path
                d={`M${r.x} ${r.y}H${r.x + r.w}V${r.y + r.h}H${r.x}Z`}
                fill={colourOf("isoOmbrePeinte")}
              />
            </G>
          </TileSvg>
        );
      })}
    </>
  );
}
