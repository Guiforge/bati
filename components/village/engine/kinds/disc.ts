import { rawColors } from "@/constants/rawColors";
import type { DiscLook } from "@/src/engine/effects/motion";

// A soft disc as png's drawLight reads it: a disc of `size` (a capsule `len` taller) and a box shadow around it.
export const disc = (look: Omit<DiscLook, "size">, size: number) => {
  const colour = rawColors[look.token as keyof typeof rawColors];
  return {
    position: "absolute",
    width: size,
    height: size + (look.len ?? 0),
    borderRadius: size / 2,
    backgroundColor: colour,
    boxShadow: `0 0 ${look.blur}px ${look.spread}px ${colour}`,
    // a ground pool: the disc and its glow squashed flat, as png's drawLight does
    ...(look.flat ? { transform: [{ scaleY: look.flat }] } : {}),
  } as const;
};
