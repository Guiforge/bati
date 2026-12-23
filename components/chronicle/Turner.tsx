import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { NTitle } from "@/components/journal/nocturne";

/** The room each side of the dots: six of them and two of these fit a 360 dp phone. */
const SIDE = 120;

/** Previous, one dot per panel, next. The dots are buttons too: the final picture is a tap away. */
export function Turner({
  index,
  count,
  onTurn,
}: {
  index: number;
  count: number;
  onTurn: (index: number) => void;
}) {
  const { t } = useTranslation();
  return (
    <XStack items="center" justify="space-between" minH={48}>
      <Turn
        testID="chronicle-previous"
        label={t("chronicle.panels.previous")}
        onPress={index > 0 ? () => onTurn(index - 1) : undefined}
      />
      <XStack items="center">
        {Array.from({ length: count }, (_, i) => (
          <YStack
            // biome-ignore lint/suspicious/noArrayIndexKey: a dot is its position
            key={i}
            testID={`chronicle-dot-${i}`}
            onPress={() => onTurn(i)}
            height={48}
            px={4}
            justify="center"
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            accessibilityLabel={t("chronicle.panels.position", { number: i + 1, total: count })}
          >
            <YStack
              width={i === index ? 16 : 6}
              height={6}
              rounded={3}
              bg={i === index ? "primaryText" : "muted"}
            />
          </YStack>
        ))}
      </XStack>
      <Turn
        testID="chronicle-next"
        label={t("chronicle.panels.next")}
        onPress={index < count - 1 ? () => onTurn(index + 1) : undefined}
        end
      />
    </XStack>
  );
}

/**
 * The way on, a button that looks like one, and a quiet arrow back; or an empty place at either end,
 * so the dots never move.
 */
function Turn({
  label,
  onPress,
  end = false,
  testID,
}: {
  label: string;
  onPress: (() => void) | undefined;
  end?: boolean;
  testID: string;
}) {
  if (!onPress) return <YStack width={SIDE} />;
  return (
    <XStack width={SIDE} justify={end ? "flex-end" : "flex-start"}>
      <XStack
        testID={testID}
        onPress={onPress}
        minW={48}
        height={48}
        px={end ? 14 : 0}
        gap={4}
        items="center"
        justify="center"
        rounded={24}
        borderWidth={1.5}
        borderColor={`${end ? "primary" : "borderStrong"}`}
        bg="surface"
        opacity="press:0.7"
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {end ? (
          <NTitle
            shrink={1}
            fontSize={16}
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {label}
          </NTitle>
        ) : (
          <ChevronLeft size={20} color="textSecondary" />
        )}
        {end ? <ChevronRight size={18} color="primaryText" /> : null}
      </XStack>
    </XStack>
  );
}
