import { Image, type ImageSource } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  type GetProps,
  type SpaceTokens,
  Spinner,
  styled,
  Text,
  XStack,
  YStack,
  type YStackProps,
} from "tamagui";
import { ChevronLeft } from "@/components/icons";
import { rawColors } from "@/constants/rawColors";

/**
 * Nocturne's pieces, as the Journal needs them.
 *
 * The design project ("Journal Bati", option 3c) takes the structure of the Nocturne design system
 * and keeps Bati's colours. Nocturne ships plain CSS classes (`.card`, `.btn`, `.seg`, `.hr`,
 * `.lighten`); this is their translation, one component each, so a screen never re-types a radius
 * or a letter-spacing. Its one accent is `resourceGold`, stepped by the `gold…` ramp; the stack
 * is wrapped in the `dark_journal` theme, so a shared component mounted here takes the same ground
 * and accent.
 */

const TextFrame = styled(Text, {
  fontFamily: "nocturne",
  color: "text",
  fontSize: 15,
  lineHeight: "22px",
});
const MutedFrame = styled(TextFrame, {
  color: "textSecondary",
  fontSize: 12,
  lineHeight: "17px",
});
const KickerFrame = styled(TextFrame, {
  fontSize: 10,
  lineHeight: "14px",
  letterSpacing: 1,
  textTransform: "uppercase",
  color: "resourceGold",
});
const NumFrame = styled(TextFrame, {
  fontWeight: "500",
  letterSpacing: -0.2,
  fontVariant: ["tabular-nums"],
});

type TextProps = GetProps<typeof TextFrame>;

/** Body text: Inter 400 on the system's text colour. */
export function NText(props: TextProps) {
  return <TextFrame {...props} />;
}

/** Dates, units, definitions. */
export function NMuted(props: TextProps) {
  return <MutedFrame {...props} />;
}

/** The accent kicker above a block: "TO BEAT TONIGHT". */
export function NKicker(props: TextProps) {
  return <KickerFrame {...props} />;
}

/** The quiet kicker: "SEPTEMBER SO FAR". */
export function NKickerQuiet(props: TextProps) {
  return <KickerFrame color="textSecondary" {...props} />;
}

/** A number. Inter 500 in tabular figures, so a column of them lines up. */
export function NNum(props: TextProps) {
  return <NumFrame {...props} />;
}

/** A screen or block title. */
export function NTitle(props: TextProps) {
  return (
    <TextFrame fontFamily="heading" fontWeight="700" fontSize={18} lineHeight="24px" {...props} />
  );
}

/** `.card`: a surface with no border. Nocturne lifts by tone, not by outline. */
export function NBlock({ children, ...props }: YStackProps & { children: ReactNode }) {
  return (
    <YStack
      bg="surface2"
      rounded={8}
      p={11}
      opacity={props.onPress ? "press:0.85" : undefined}
      accessibilityRole={props.onPress ? "button" : undefined}
      {...props}
    >
      {children}
    </YStack>
  );
}

/**
 * A card's title and the caption on its right. They share a row while both fit and the caption
 * drops under the title when they do not: on one unwrapped row at a large font, or in French
 * ("sur les memes 3 jours"), the caption overran the card or clipped.
 */
export function NHeaderRow({
  children,
  px,
  center,
}: {
  children: ReactNode;
  px?: SpaceTokens;
  /** Arrows on the right have no baseline to share: on one, the line below climbed on the title. */
  center?: boolean;
}) {
  return (
    <XStack
      testID="journal-card-header"
      px={px}
      items={center ? "center" : "baseline"}
      justify="space-between"
      flexWrap="wrap"
      columnGap={8}
      rowGap={2}
    >
      {children}
    </XStack>
  );
}

/**
 * `.hr`: a rule that fades out at both ends, the system's signature. A gradient rather than a
 * border, and transparent *text* at the ends rather than `transparent`, which Android paints as
 * transparent black and greys the fade.
 */
export function NRule({ my = 11 }: { my?: number }) {
  return (
    <View style={{ marginVertical: my }}>
      <LinearGradient
        colors={[
          rawColors.glassBorderClear,
          rawColors.glassBorder,
          rawColors.glassBorder,
          rawColors.glassBorderClear,
        ]}
        locations={[0, 0.15, 0.85, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.rule}
      />
    </View>
  );
}

/**
 * The raised panel, the one place the page stops: a gradient from `accent-900` to the surface and
 * an inner accent line. It says "a record fell" and "the last blow", and nothing else.
 */
export function NPanel({ children, center }: { children: ReactNode; center?: boolean }) {
  return (
    <View style={styles.panel}>
      <LinearGradient
        colors={[rawColors.gold900, rawColors.surface2]}
        style={StyleSheet.absoluteFill}
      />
      <YStack px={11} py={17} items={center ? "center" : undefined}>
        {children}
      </YStack>
    </View>
  );
}

type SegOption<T extends string> = { value: T; label: string; testID?: string };

/** `.seg`: two or three options in one pill, the chosen one on a lighter surface. */
export function NSeg<T extends string>({
  options,
  value,
  onChange,
  stretch,
}: {
  options: readonly SegOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Options share the row's width. */
  stretch?: boolean;
}) {
  return (
    <XStack p={3} gap={3} bg="surface" rounded="3" accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <YStack
            key={option.value}
            testID={option.testID}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            flex={stretch ? 1 : undefined}
            minH={44}
            px={stretch ? 4 : 14}
            items={stretch ? "center" : undefined}
            justify="center"
            rounded="2"
            bg={`${selected ? "ink800" : "transparent"}`}
            opacity="press:0.8"
          >
            <NText fontSize={13} lineHeight="18px" color={selected ? "text" : "textSecondary"}>
              {option.label}
            </NText>
          </YStack>
        );
      })}
    </XStack>
  );
}

/**
 * `.btn`: always an outline. Primary is the accent, secondary the divider.
 */
export function NButton({
  children,
  onPress,
  variant = "secondary",
  block,
  minH = 40,
  testID,
  busy = false,
}: {
  children: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  block?: boolean;
  minH?: number;
  testID?: string;
  /** Working: a spinner beside the label, and no press until it is done. */
  busy?: boolean;
}) {
  const primary = variant === "primary";
  const tone = primary ? "resourceGold" : undefined;
  return (
    <YStack
      testID={testID}
      onPress={busy ? undefined : onPress}
      accessibilityRole="button"
      // Always passed: Android keeps a stale `enabled="false"` once the state goes empty.
      aria-disabled={busy}
      minH={minH}
      // The Journal runs at 0.7x density, so its buttons are 40 tall by design and every one of
      // them was 4 dp under the floor. Taken back in hit area rather than in height, and derived
      // from `minH` so a caller passing a shorter one still lands on 44.
      hitSlop={Math.max(0, (44 - minH) / 2)}
      px={10}
      // A label that wraps (Russian at 130 % text) keeps air above and below, and its centre.
      py={6}
      rounded={8}
      borderWidth={1}
      borderColor={tone ?? "glassBorder"}
      items="center"
      justify="center"
      width={block ? "100%" : undefined}
      bg={`press:${primary ? "gold900" : "ink900"}`}
    >
      <XStack items="center" gap={8}>
        {busy ? (
          <Spinner testID={testID && `${testID}-busy`} size="small" color={tone ?? "text"} />
        ) : null}
        <NText
          fontWeight="500"
          fontSize={primary ? 15 : 14}
          color={tone ?? "text"}
          style={{ textAlign: "center" }}
        >
          {children}
        </NText>
      </XStack>
    </YStack>
  );
}

/**
 * `.lighten`: a painting blended into the ground instead of framed on it. Every Bati painting is
 * dark-backed, so the dark values drop out and the subject stays.
 */
export function NImage({
  source,
  size,
  width,
  height,
  radius = 4,
  round,
  position = "center",
}: {
  source: ImageSource | number | null;
  size?: number;
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  round?: boolean;
  /** What a crop keeps: "top" for a tall painting whose subject is its summit. */
  position?: "center" | "top";
}) {
  const w = size ?? width ?? "100%";
  const h = size ?? height ?? 44;
  return (
    <View
      style={[
        styles.lighten,
        { width: w, height: h, borderRadius: round ? 999 : radius, overflow: "hidden" },
      ]}
    >
      {source != null && (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={position}
        />
      )}
    </View>
  );
}

/** A thin track with the accent filled to `progress` (0-100). */
export function NBar({
  progress,
  height = 4,
  fill = "resourceGold",
}: {
  progress: number;
  height?: number;
  fill?: "resourceGold" | "gold600" | "gold700" | "gold800";
}) {
  const width = `${Math.max(0, Math.min(100, progress))}%` as const;
  return (
    <YStack height={height} bg="ink900" rounded={height / 2} overflow="hidden">
      <YStack height="100%" width={width} bg={fill} />
    </YStack>
  );
}

/** A dot in a list of facts: accent for what moved, a lower step for what is still coming. */
export function NFact({
  children,
  tone = "accent",
}: {
  children: ReactNode;
  tone?: "accent" | "soft" | "quiet";
}) {
  const bg = tone === "accent" ? "resourceGold" : tone === "soft" ? "gold600" : "muted";
  return (
    <XStack items="center" gap={11}>
      <YStack width={6} height={6} rounded={3} bg={bg} />
      <YStack flex={1}>{children}</YStack>
    </XStack>
  );
}

/** The header of a page pushed on the Journal: a round back button and a title. */
export function NPageHeader({
  title,
  onBack,
  backLabel,
  right,
}: {
  title: string;
  onBack: () => void;
  backLabel: string;
  right?: ReactNode;
}) {
  return (
    <XStack items="center" gap={11} py={11}>
      <NBackButton onPress={onBack} label={backLabel} />
      {/* flex: without it "The shelf" was measured short and its second word wrapped out of sight. */}
      <NTitle flex={1}>{title}</NTitle>
      {right}
    </XStack>
  );
}

/** A page pushed on the Journal: the header, then its content scrolling under the safe area. */
export function NPage({
  title,
  testID,
  right,
  children,
}: {
  title: string;
  testID?: string;
  /** Beside the title: one quiet link at most. */
  right?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <YStack testID={testID} flex={1} bg="bgDark">
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <YStack px={11}>
          <NPageHeader
            title={title}
            onBack={() => router.back()}
            backLabel={t("common.go_back")}
            right={right}
          />
          {children}
        </YStack>
      </ScrollView>
      <NStatusScrim />
    </YStack>
  );
}

/**
 * The status bar is translucent, so a page that scrolls runs its text under the clock. A strip of
 * the ground behind it, the height of the inset, keeps both readable.
 */
export function NStatusScrim() {
  const insets = useSafeAreaInsets();
  return <YStack position="absolute" t={0} l={0} r={0} height={insets.top} bg="bgOverlay" />;
}

export function NBackButton({
  onPress,
  label,
  veiled,
  testID,
}: {
  onPress: () => void;
  label: string;
  veiled?: boolean;
  testID?: string;
}) {
  return (
    <YStack
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      width={36}
      height={36}
      rounded={18}
      borderWidth={1}
      borderColor="glassBorder"
      bg={veiled ? "bgOverlaySoft press:ink900" : "press:ink900"}
      items="center"
      justify="center"
      hitSlop={6}
    >
      <ChevronLeft size={18} color="text" strokeWidth={2.5} />
    </YStack>
  );
}

const styles = StyleSheet.create({
  rule: { height: 1 },
  panel: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: rawColors.gold700,
    overflow: "hidden",
  },
  lighten: { mixBlendMode: "lighten" },
});
