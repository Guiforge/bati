import Svg, { Defs, Ellipse, RadialGradient, Stop } from "react-native-svg";
import { rawColors } from "@/constants/rawColors";
import { SELECT, type Selection } from "@/src/engine/scene/overlay";

const hostStyle = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) =>
  ({ position: "absolute", left: x, top: y, width: w, height: h }) as const;

/**
 * G8L-57: the selected building's halo (overlay.ts selectionOf): its soft bands. G8L-61: drawn whole over the focus
 * (Overlay.tsx), under the lifted building, so a neighbour in front never hides it. G8L-64: a warm glow with no ring and
 * no dust. Steady.
 */
export function Halo({ sel, light }: { sel: Selection; light: "day" | "night" }) {
  const x0 = Math.min(...sel.bands.map((b) => b.cx - b.rx));
  const x1 = Math.max(...sel.bands.map((b) => b.cx + b.rx));
  const y0 = Math.min(...sel.bands.map((b) => b.cy - b.ry));
  const y1 = Math.max(...sel.bands.map((b) => b.cy + b.ry));
  const g = `halo-${sel.id.replace(/\W/g, "_")}`;
  return (
    <Svg
      testID={`selected/${sel.id}/halo`}
      pointerEvents="none"
      style={hostStyle({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })}
      width={x1 - x0}
      height={y1 - y0}
    >
      <Defs>
        <RadialGradient id={g} cx="50%" cy="50%" rx="50%" ry="50%">
          {SELECT.stops.map(([o, a]) => (
            <Stop
              key={o}
              offset={o}
              stopColor={rawColors.isoLueur}
              stopOpacity={SELECT.alpha[light] * a}
            />
          ))}
        </RadialGradient>
      </Defs>
      {sel.bands.map((b) => (
        <Ellipse
          key={`${b.rx} ${b.cx}`}
          cx={b.cx - x0}
          cy={b.cy - y0}
          rx={b.rx}
          ry={b.ry}
          fill={`url(#${g})`}
          opacity={b.share}
        />
      ))}
    </Svg>
  );
}
