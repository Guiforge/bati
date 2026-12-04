import type { ComponentType } from "react";
import type { EntityKind } from "@/src/engine/scene/kinds";
import type { Entity } from "@/src/engine/scene/types";
import { Actor } from "./Actor";
import { Building } from "./Building";
import { Decor } from "./Decor";
import { Prop } from "./Prop";
import { Skirt } from "./Skirt";
import { Statue } from "./Statue";
import { Water } from "./Water";

export type EntityViewProps = { entity: Entity; light: "day" | "night"; hidden: boolean };

export { Skirt };

export const KIND_VIEWS: Record<EntityKind, ComponentType<EntityViewProps>> = {
  world: Decor,
  ground: Decor,
  forest: Decor,
  ambiance: Decor,
  building: Building,
  wall: Building,
  decor: Decor,
  water: Water,
  bridge: Water,
  statue: Statue,
  prop: Prop,
  inhabitant: Actor,
  trader: Actor,
  animal: Actor,
  trophy: Statue,
  monument: Building,
  air: Prop,
  cloudShadow: Prop,
  overlay: Prop,
  field: Decor,
  hedge: Decor,
  // roads are baked into the ground tile images drawn by Ground.tsx, this row is never mounted.
  road: Decor,
  skirt: Skirt,
  skirtPiece: Skirt,
  // terrain tiles are drawn by layers/World.tsx, this row is never mounted.
  terrain: Decor,
};
