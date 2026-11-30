import { haloStops } from "@/src/engine/effects/halo";
import { probeOn } from "../runtime/villageRuntime";

const rgba = (raw: string): [number, number, number, number] => {
  if (raw.startsWith("#")) {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => Number.parseInt(raw.slice(i, i + 2), 16));
    return [r, g, b, 1];
  }
  const [r = 0, g = 0, b = 0, a = 1] = Array.from(raw.matchAll(/[\d.]+/g), (m) => Number(m[0]));
  return [r, g, b, a];
};

/** The default soft shadow: what `boxShadow: 0 0 blur spread colour` draws round a core of w x h, as a transparent box
 * grown by spread + 3 sigma on every side with a radial gradient on the Gaussian falloff, so no offscreen blur mask.
 * Margins keep the core's centre where it was; the core itself is the gradient's inside (alpha near 1). */
const gradShadow = (
  w: number,
  h: number,
  colour: string,
  blur: number,
  spread: number,
  soft: boolean,
) => {
  const sigma = blur / 2;
  const pad = spread + 3 * sigma;
  const [r, g, b, a] = rgba(colour);
  const stops = haloStops(Math.min(w, h) / 2 + spread, sigma)
    .map((s) => `rgba(${r}, ${g}, ${b}, ${+(s.alpha * a).toFixed(3)}) ${+(s.at * 100).toFixed(1)}%`)
    .join(", ");
  // the core is opaque, as the disc's own backgroundColor was: a hard first layer over the falloff
  const core = (w / 2 / (w / 2 + pad)) * 100;
  // `soft` (a light's point, never a marker): the core fades from its centre instead of ending on an edge
  const hard = soft
    ? `radial-gradient(ellipse closest-side, rgba(${r}, ${g}, ${b}, ${a}) 0%, rgba(${r}, ${g}, ${b}, 0) ${core.toFixed(1)}%)`
    : `radial-gradient(ellipse closest-side, rgba(${r}, ${g}, ${b}, ${a}) ${core.toFixed(1)}%, rgba(${r}, ${g}, ${b}, 0) ${core.toFixed(1)}%)`;
  return {
    width: w + 2 * pad,
    height: h + 2 * pad,
    marginLeft: -pad,
    marginTop: -pad,
    borderRadius: 0,
    backgroundColor: "transparent",
    experimental_backgroundImage: `${hard}, radial-gradient(ellipse closest-side, ${stops})`,
  } as const;
};

/** The soft shadow round a w x h core, spread after the core's own style: a radial gradient by default (no offscreen
 * blur mask), the blurred boxShadow under the `blurshadow` probe, nothing under `noshadow`. */
export const softShadow = (
  w: number,
  h: number,
  colour: string,
  blur: number,
  spread: number,
  soft = false,
) =>
  probeOn("noshadow")
    ? {}
    : probeOn("blurshadow")
      ? { boxShadow: `0 0 ${blur}px ${spread}px ${colour}` }
      : gradShadow(w, h, colour, blur, spread, soft);
