import type { ReactNode } from "react";
import Svg, { Line } from "react-native-svg";
import { XStack } from "tamagui";
import { NMuted } from "@/components/journal/nocturne";

/** One entry of a chart's or the calendar's key: its sign, then its words. */
export function Legend({ children, label }: { children: ReactNode; label: string }) {
  return (
    <XStack items="center" gap={5}>
      {children}
      <NMuted>{label}</NMuted>
    </XStack>
  );
}

/** A line's own stroke as its sign, so a key does not lean on the colour. */
export function Stroke({ color, dash }: { color: string; dash?: string }) {
  return (
    <Svg width={20} height={4}>
      <Line x1={0} x2={20} y1={2} y2={2} stroke={color} strokeWidth={3} strokeDasharray={dash} />
    </Svg>
  );
}
