import { Image } from "expo-image";
import { type ReactNode, useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { NMuted } from "@/components/journal/nocturne";
import { getDateTimeFormat } from "@/constants/dateFormatters";
import { rawColors } from "@/constants/rawColors";
import { bestMonth, type ChronicleMonth, catMonth } from "@/db/chroniclePanels";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useSettingsStore } from "@/stores/settings";
import { monthName } from "./monthWords";
import { LEAP_MS, RISE_MS } from "./panels";

const LETTERS = 26;
/** The sprite's third pose, sitting: 115 of its 471 px across, from 350. */
const CAT = { sheet: 471, from: 350, width: 115, height: 128, foot: 127 };

/** The towers come up from the ground. */
function Rise({
  ground,
  still,
  children,
}: {
  ground: number;
  still: boolean;
  children: ReactNode;
}) {
  const up = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    up.set(withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.cubic) }));
  }, [up]);
  const rising = useAnimatedStyle(() => ({ transform: [{ scaleY: up.get() }] }));
  return (
    <Animated.View
      style={[{ position: "absolute", transformOrigin: ["50%", ground, 0] }, still ? null : rising]}
    >
      {children}
    </Animated.View>
  );
}

/** A tower per month, a stone per session, under one lit window. A month without one keeps its place, and nothing else. */
export function Towers({
  months,
  width,
  height,
  small = false,
}: {
  months: readonly ChronicleMonth[];
  width: number;
  height: number;
  /** The final picture's row of them: no sky and no cat. */
  small?: boolean;
}) {
  const language = useSettingsStore((s) => s.language);
  const reducedMotion = useReducedMotion();
  const still = small || reducedMotion;
  const ground = height - LETTERS;
  const slot = (width - 20) / months.length;
  const alone = months.length === 1 && !small;
  // Fewer months, wider towers, up to a month told alone: a short year must hold the picture too.
  const narrow = Math.min(24, slot - 4);
  const tower = Math.max(narrow, Math.min(72, slot * 0.6));
  const wider = tower - narrow;
  const most = Math.max(...months.map((m) => m.sessions));
  const crown = (small ? 14 : 28) + wider / 3;
  const cat = small ? 0 : 30 + wider * 0.375;
  // Two stones a course. A very full month sets the course's height, or it would leave the picture.
  const course = Math.min(
    small ? 14 : Math.min(26, 20 + wider / 3),
    (ground - crown - cat - 8) / Math.ceil(most / 2),
  );
  const best = bestMonth(months);
  const built = months.map((month, i) => {
    const x = 10 + slot * (i + 0.5) - tower / 2;
    const y = ground - Math.ceil(month.sessions / 2) * course - crown;
    const c = tower / 5;
    const top = y + crown;
    // Long then short, short then long: courses laid by hand, and never two columns of windows.
    const stones = Array.from({ length: month.sessions }, (_, k) => {
      const row = Math.floor(k / 2);
      const split = tower * (row % 2 === 0 ? 0.6 : 0.4);
      const left = k % 2 === 0;
      const sx = left ? x : x + split;
      return `M${sx + 0.75} ${ground - (row + 1) * course + 0.75}h${(left ? split : tower - split) - 1.5}v${course - 1.5}h${1.5 - (left ? split : tower - split)}z`;
    }).join("");
    const w = tower * 0.28;
    const sill = top - crown * 0.18;
    return {
      month,
      x,
      y,
      gold: month === best,
      wall: `M${x} ${ground}V${top}H${x + tower}V${ground}z`,
      stones,
      // The parapet overhangs, so it reads as a keep's and not as a block's flat roof.
      crown: `M${x - 2} ${top}V${y}h${c + 0.8}v${crown * 0.2}h${c}v${-crown * 0.2}h${c + 0.4}v${crown * 0.2}h${c}v${-crown * 0.2}h${c + 0.8}V${top}l-2 2H${x}z`,
      lit: `M${x + tower / 2 - w / 2} ${sill}v${-crown * 0.28}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${crown * 0.28}z`,
    };
  });
  const seat = catMonth(months);
  const top = built.find((b) => b.month === seat);

  return (
    <View style={{ width, height, backgroundColor: rawColors.isoWaterShadow }}>
      <Svg width={width} height={height} style={{ position: "absolute" }}>
        {small ? null : (
          <>
            <Circle cx={width - 40} cy={34} r={15} fill={rawColors.isoCendreClaire} />
            <Path
              d={`M0 ${ground - 52}l${width * 0.14} -34l${width * 0.13} 28l${width * 0.16} -46l${width * 0.15} 40l${width * 0.16} -28l${width * 0.15} 32l${width * 0.11} -18V${ground}H0z`}
              fill={rawColors.isoWater}
            />
          </>
        )}
        <Rect y={ground} width={width} height={LETTERS} fill={rawColors.bgDark} />
      </Svg>
      <Rise ground={ground} still={still}>
        <Svg width={width} height={height}>
          {built.map(({ month, wall, stones, crown: parapet, lit, gold }) =>
            month.sessions === 0 ? null : (
              <G key={month.start.getTime()}>
                <Path d={wall} fill={rawColors.isoPathShadow} />
                <Path
                  d={stones}
                  fill={gold ? rawColors.isoPierreChaudeClair : rawColors.isoPathLight}
                />
                <Path
                  d={parapet}
                  fill={gold ? rawColors.isoPierreChaudeMoyen : rawColors.isoPathDark}
                  stroke={rawColors.bgDark}
                  strokeWidth={1}
                />
                <Path d={lit} fill={gold ? rawColors.resourceGold : rawColors.isoFlammeCoeur} />
              </G>
            ),
          )}
        </Svg>
      </Rise>
      {built.map(({ month, x, gold }) => (
        <NMuted
          key={month.start.getTime()}
          position="absolute"
          l={x + tower / 2 - slot / 2}
          b={4}
          width={slot}
          fontWeight={gold ? "600" : "400"}
          color={gold ? "resourceGold" : "textSecondary"}
          maxFontSizeMultiplier={1.2}
          style={{ textAlign: "center" }}
        >
          {alone
            ? monthName(language, month.start)
            : getDateTimeFormat(language, { month: "narrow" }).format(month.start)}
        </NMuted>
      ))}
      {top && !small ? <Cat x={top.x + tower / 2} y={top.y} size={cat} still={still} /> : null}
    </View>
  );
}

/** Tiggy, who drops onto the battlements once they are up. */
function Cat({ x, y, size, still }: { x: number; y: number; size: number; still: boolean }) {
  const down = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    down.set(withDelay(RISE_MS, withTiming(1, { duration: LEAP_MS, easing: Easing.bounce })));
  }, [down]);
  const leap = useAnimatedStyle(() => ({
    opacity: Math.min(1, down.get() * 6),
    transform: [{ translateY: (down.get() - 1) * 70 }],
  }));
  const scale = size / CAT.height;
  return (
    <Animated.View
      testID="chronicle-cat"
      style={[
        {
          position: "absolute",
          left: x - (CAT.width * scale) / 2,
          top: y - CAT.foot * scale + 2,
          width: CAT.width * scale,
          height: size,
          overflow: "hidden",
        },
        still ? null : leap,
      ]}
    >
      <Image
        source={require("@/assets/images/village/iso/creatures/cat_bande.webp")}
        style={{ width: CAT.sheet * scale, height: size, marginLeft: -CAT.from * scale }}
        accessible={false}
      />
    </Animated.View>
  );
}
