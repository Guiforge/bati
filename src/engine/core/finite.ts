/** A NaN in an Svg string kills the native parser; a throw reaches the error boundary. Always throws, not only in dev. */
export function finite(n: number, where: string): number {
  if (!Number.isFinite(n)) throw new Error(`non-finite ${n} at ${where}`);
  return n;
}

/** An entity's pose with every number checked, named by component and entity id. */
export function finitePose(
  e: { id: string; pose: { x: number; y: number; w: number; h: number } },
  who: string,
) {
  const at = (k: "x" | "y" | "w" | "h") => finite(e.pose[k], `${who}.${e.id}.pose.${k}`);
  return { x: at("x"), y: at("y"), w: at("w"), h: at("h") };
}
