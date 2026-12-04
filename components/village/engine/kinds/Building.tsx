import { useContext, useState } from "react";
import Svg, { Path } from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { CELL_DP, project } from "@/src/engine/core/projection";
import { SITE_COSTS } from "@/src/engine/scene/costs";
import { READY_BRIGHTNESS } from "@/src/engine/scene/overlay";
import type { BuildingId, Entity, SlotPart } from "@/src/engine/scene/types";
import { DoorGlow } from "./DoorGlow";
import { BuildingEffects } from "./Effects";
import { EntityView } from "./EntityView";
import type { EntityViewProps } from "./index";
import { MomentInk, MomentLight, MomentLights, PulseFlare } from "./MomentHosts";
import { LitContext, MomentContext, PulseContext, QuietContext } from "./momentContext";

// shortcut: the vector site (and the hammer in Overlay.tsx) lives in engine render code until content ships a scaffold, heap and hammer image; upgrade when the art is painted (SPEC SVG rule 3).
// All geometry is normalised to a 100 x 100 viewBox and scaled by the Svg.
const EARTH = "M50 0 L100 50 L50 100 L0 50 Z";
const STONES = [
  "M32 56 L41 50 L58 51 L67 56 L58 63 L40 62 Z",
  "M52 60 L58 55 L72 56 L78 61 L70 67 L56 66 Z",
  "M22 50 L28 45 L36 46 L40 51 L35 56 L26 55 Z",
  "M44 43 L48 39 L58 39 L62 43 L58 47 L48 47 Z",
];
const POLES = "M25 15 L25 85 M75 15 L75 85 M20 40 L80 40 M20 65 L80 65";

/** The site is vector, content has no scaffold art: poles and planks, over earth and stones for a heap. */
function Site({
  part,
  entity,
  light,
  ink = false,
}: {
  part: SlotPart;
  entity: Entity;
  light: "day" | "night";
  /** The moment's copy: all in ink, no testID. */
  ink?: boolean;
}) {
  // The footprint's projected box, with the poles one cell width above its diamond; the Svg's
  // bottom is the diamond's bottom, placed in the host (the pose box) by its offset to the pose.
  const { corner, size } = entity.footprint;
  const w = ((size[0] + size[1]) * CELL_DP) / 2;
  const h = w / 2;
  const left = project([corner[0], corner[1] + size[1]])[0];
  const top = project(corner)[1] - CELL_DP;
  const heap = part.visual === "heap";
  return (
    <Svg
      testID={ink ? undefined : `${entity.id}/${part.part}`}
      pointerEvents="none"
      style={{ position: "absolute", left: left - entity.pose.x, top: top - entity.pose.y }}
      width={w}
      height={h + CELL_DP}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      {heap ? (
        <Path
          d={EARTH}
          fill={
            ink ? rawColors.isoInk : light === "night" ? rawColors.isoTerreNuit : rawColors.isoTerre
          }
        />
      ) : null}
      {heap
        ? STONES.map((d) => (
            <Path
              key={d}
              d={d}
              fill={ink ? rawColors.isoInk : rawColors.isoRock}
              stroke={rawColors.isoInk}
              strokeWidth={1}
              strokeLinejoin="round"
            />
          ))
        : null}
      <Path d={POLES} stroke={rawColors.isoInk} strokeWidth={2} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

const siteOf = (part: SlotPart, entity: Entity, light: "day" | "night", ink = false) =>
  part.part === "site" && part.visual in SITE_COSTS ? (
    <Site key={part.part} part={part} entity={entity} light={light} ink={ink} />
  ) : null;

/** A building: its painted parts, and a vector site where the part has no painting. */
export function Building(props: EntityViewProps) {
  const { entity, light, hidden } = props;
  const m = useContext(MomentContext);
  const quiet = useContext(QuietContext) !== null;
  const pulse = useContext(PulseContext);
  const lit = useContext(LitContext).includes(entity.configId);
  const delay =
    entity.kind === "building" ? pulse?.stops.get(entity.configId as BuildingId) : undefined;
  const kind =
    entity.kind === "building" ? m?.items.find((i) => i.id === entity.configId)?.kind : undefined;
  // The slot as drawn before the moment: it is the rank the beat starts from.
  const [before, setBefore] = useState(entity.slot);
  const played = m && kind && !hidden ? { t: m.t, kind } : null;
  if (!played && before !== entity.slot) setBefore(entity.slot);
  // a wall has no door, no pulse and no moment (all keyed on kind building): no child, so a one-part wall is a lone image (costs.ts isLoneImage)
  if (entity.kind === "wall") return <EntityView {...props} fallback={siteOf} />;
  return (
    <>
      {delay !== undefined && pulse ? (
        <PulseFlare entity={entity} delay={delay} t={pulse.t} />
      ) : null}
      {played ? <MomentLight entity={entity} kind={played.kind} t={played.t} /> : null}
      {/* a ready building under a light column is brightened a little (G8L-57) */}
      <EntityView
        {...props}
        fallback={siteOf}
        pop={{ style: undefined, filter: lit ? `brightness(${READY_BRIGHTNESS})` : undefined }}
      >
        {/* Quiet: no door glow (no content ships an `effects` part yet, questions/G6-31.md item 2). */}
        <BuildingEffects entity={entity} light={light} />
        {quiet ? null : <DoorGlow entity={entity} />}
        {played ? (
          <MomentInk
            entity={entity}
            kind={played.kind}
            light={light}
            t={played.t}
            before={before}
            site={(part) => siteOf(part, entity, light, true)}
          />
        ) : null}
        {played?.kind === "stage" ? <MomentLights entity={entity} t={played.t} /> : null}
      </EntityView>
    </>
  );
}
