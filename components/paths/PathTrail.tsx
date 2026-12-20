import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop } from "react-native-svg";
import { PATH_BOX, type PathTrailKind } from "@/constants/pathMap";
import { rawColors } from "@/constants/rawColors";
import type { PathTreeNode } from "@/db/exercises";
import { edgePath, NODE_SIZE, pointOf, RING } from "./pathGeometry";

const TRAILS: Record<PathTrailKind, readonly [string, string]> = {
  stone: [rawColors.pathStone, rawColors.pathStoneGrain],
  grey: [rawColors.pathGrey, rawColors.pathGreyGrain],
  sand: [rawColors.pathSand, rawColors.pathSandGrain],
  mauve: [rawColors.pathMauve, rawColors.pathMauveGrain],
};

type Props = { nodes: PathTreeNode[]; trail: PathTrailKind | null; width: number; height: number };

/**
 * What is drawn under the nodes: a trail on the paintings that have none, then the light on the
 * way the hero has walked or is walking, then a halo under each node reached. Decoration only.
 */
export function PathTrail({ nodes, trail, width, height }: Props) {
  const colors = trail ? TRAILS[trail] : null;
  const pos = new Map(nodes.map((n) => [n.exercise.id, pointOf(n)]));
  const edges = nodes.flatMap((node) => {
    const from = node.parentId === null ? undefined : pos.get(node.parentId);
    const to = pos.get(node.exercise.id);
    return from && to ? [{ node, d: edgePath(from, to) }] : [];
  });
  const lit = edges.filter((e) => e.node.state !== "ahead");

  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${PATH_BOX.width} ${PATH_BOX.height}`}
      style={{ position: "absolute", left: 0, top: 0 }}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Defs>
        {(["acquired", "current"] as const).map((state) => (
          <RadialGradient key={state} id={`halo-${state}`} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.3" stopColor={RING[state]} stopOpacity={0.69} />
            <Stop offset="0.52" stopColor={RING[state]} stopOpacity={0.25} />
            <Stop offset="0.7" stopColor={RING[state]} stopOpacity={0} />
          </RadialGradient>
        ))}
      </Defs>
      {colors ? (
        <G fill="none">
          {edges.map((e) => (
            <Path
              key={`ink-${e.node.exercise.id}`}
              d={e.d}
              stroke={rawColors.pathTrailInk}
              strokeWidth={15}
            />
          ))}
          {edges.map((e) => (
            <Path
              key={`body-${e.node.exercise.id}`}
              d={e.d}
              stroke={colors[0]}
              strokeWidth={10.5}
            />
          ))}
          {edges.map((e) => (
            <Path
              key={`grain-${e.node.exercise.id}`}
              d={e.d}
              stroke={colors[1]}
              strokeWidth={10.5}
              strokeDasharray="1.6 6.4"
            />
          ))}
          {nodes.map((n) => {
            const [x, y] = pointOf(n);
            return (
              <G key={`pad-${n.exercise.id}`}>
                <Ellipse cx={x} cy={y + 21} rx={36} ry={13} fill={rawColors.pathTrailInk} />
                <Ellipse cx={x} cy={y + 18} rx={33} ry={11} fill={colors[0]} />
              </G>
            );
          })}
        </G>
      ) : null}
      {lit.map((e) => {
        const color = RING[e.node.state];
        return (
          <G key={`light-${e.node.exercise.id}`} fill="none" strokeLinecap="round">
            <Path d={e.d} stroke={color} strokeWidth={18} strokeOpacity={0.12} />
            <Path d={e.d} stroke={color} strokeWidth={10} strokeOpacity={0.25} />
            <Path d={e.d} stroke={color} strokeWidth={4} strokeOpacity={0.95} />
          </G>
        );
      })}
      {nodes
        .filter((n) => n.state !== "ahead")
        .map((n) => {
          const [x, y] = pointOf(n);
          return (
            <Circle
              key={`halo-${n.exercise.id}`}
              cx={x}
              cy={y}
              r={NODE_SIZE[n.state] * 0.95}
              fill={`url(#halo-${n.state})`}
            />
          );
        })}
    </Svg>
  );
}
