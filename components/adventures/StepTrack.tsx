import { XStack, YStack } from "tamagui";

/** The road so far, on every run under way: one segment per step, gold once walked. */
export function StepTrack({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string | null;
}) {
  return (
    <XStack
      px="4"
      pt="3"
      gap={3}
      accessible={label ? true : undefined}
      accessibilityLabel={label ?? undefined}
    >
      {Array.from({ length: total }, (_, i) => (
        <YStack
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length ordinal segments
          key={i}
          flex={1}
          height={4}
          rounded={2}
          bg={`${i < done ? "resourceGold" : "borderStrong"}`}
        />
      ))}
    </XStack>
  );
}
