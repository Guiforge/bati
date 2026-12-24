import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { NMuted } from "@/components/journal/nocturne";

type Move = (() => void) | null;

/** Back and forward through months or years. A way with nothing at its end keeps its place, empty. */
export function Step({
  testID,
  label,
  onBack,
  onNext,
}: {
  testID: string;
  label?: string;
  onBack: Move;
  onNext: Move;
}) {
  const { t } = useTranslation();
  const arrow = (way: "back" | "next", move: Move) => {
    if (!move) return onBack || onNext ? <YStack width={44} height={36} /> : null;
    const Icon = way === "back" ? ChevronLeft : ChevronRight;
    return (
      <YStack
        testID={`${testID}-${way}`}
        width={44}
        height={36}
        hitSlop={4}
        items="center"
        justify="center"
        opacity="press:0.6"
        accessibilityRole="button"
        accessibilityLabel={t(`chronicle.panels.${way === "back" ? "previous" : "next"}`)}
        onPress={move}
      >
        <Icon size={22} color="text" />
      </YStack>
    );
  };
  return (
    <XStack items="center">
      {arrow("back", onBack)}
      {label ? <NMuted>{label}</NMuted> : null}
      {arrow("next", onNext)}
    </XStack>
  );
}

/** The year on screen, and the steps to the nearest ones that hold something. */
export function YearStep({
  testID,
  dates,
  year,
  onPick,
}: {
  testID: string;
  dates: readonly Date[];
  year: number;
  onPick: (year: number) => void;
}) {
  const years = [...new Set(dates.map((d) => d.getFullYear()))].sort((a, b) => a - b);
  const before = years.findLast((y) => y < year);
  const after = years.find((y) => y > year);
  return (
    <Step
      testID={testID}
      label={String(year)}
      onBack={before === undefined ? null : () => onPick(before)}
      onNext={after === undefined ? null : () => onPick(after)}
    />
  );
}
