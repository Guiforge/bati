import type { ComponentProps } from "react";
import { YStack } from "tamagui";
import { Input } from "@/components/common/Input";
import { Text } from "@/components/common/Text";

type Props = Omit<ComponentProps<typeof Input>, "borderColor"> & {
  label: string;
  /** The line under the field, which also turns its border red; null while the field is fine. */
  error: string | null;
  errorTestID: string;
};

/** A labelled field whose red border and message come from the same value: the editors' name. */
export function TextField({ label, error, errorTestID, ...input }: Props) {
  return (
    <YStack gap="2">
      <Text fontWeight="700" fontSize={14} color="textSecondary">
        {label}
      </Text>
      <Input
        bg="background"
        borderColor={`${error ? "error" : "borderStrong"}`}
        color="text"
        {...input}
      />
      {error ? (
        <Text testID={errorTestID} accessibilityLiveRegion="polite" fontSize={13} color="error">
          {error}
        </Text>
      ) : null}
    </YStack>
  );
}
