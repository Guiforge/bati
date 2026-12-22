import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { NTitle } from "@/components/journal/nocturne";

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

/** A word to press, or its empty place at either end, so the dots never move. */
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
  if (!onPress) return <YStack width={100} />;
  return (
    <YStack
      testID={testID}
      onPress={onPress}
      width={100}
      height={48}
      justify="center"
      items={end ? "flex-end" : "flex-start"}
      opacity="press:0.7"
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <NTitle fontSize={17} maxFontSizeMultiplier={1.15}>
        {label}
      </NTitle>
    </YStack>
  );
}
