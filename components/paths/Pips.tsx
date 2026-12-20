import { XStack, YStack } from "tamagui";

/** Three rings, the first `done` filled: the clean sessions that count towards the rung (`rungProgress`). */
export function Pips({ done, size, gap }: { done: number; size: number; gap: number }) {
  return (
    <XStack gap={gap}>
      {[0, 1, 2].map((i) => (
        <YStack
          key={i}
          width={size}
          height={size}
          rounded={size / 2}
          borderWidth={size > 10 ? 2 : 1.5}
          borderColor="resourceGold"
          bg={i < done ? "resourceGold" : "transparent"}
        />
      ))}
    </XStack>
  );
}
