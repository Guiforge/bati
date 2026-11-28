import { BuildingEffects } from "./Effects";
import { EntityView } from "./EntityView";
import type { EntityViewProps } from "./index";

// shortcut: every kind draws its slot parts alike; split when a kind needs its own tree (actor sheets).
/** A piece of scenery: its slot parts, and the thin chimney smoke a few district houses carry (G8L-19b). */
export function Decor(props: EntityViewProps) {
  return props.entity.traits.effects ? (
    <EntityView {...props}>
      <BuildingEffects entity={props.entity} light={props.light} />
    </EntityView>
  ) : (
    <EntityView {...props} />
  );
}
