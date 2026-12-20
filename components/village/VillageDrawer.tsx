import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";
import { XStack, YStack } from "tamagui";
import { FormSheet } from "@/components/common/FormSheet";
import { FONT_CAPS } from "@/components/common/fontCaps";
import { Text } from "@/components/common/Text";
import { ChevronUp } from "@/components/icons";
import { HAUTEUR_BANDEAU } from "@/src/village/tabLayout";

/**
 * The foot of the iso village page (T45): one button, no badge, that opens the drawer. It says the
 * tier in a short line and nothing else; it is the first node TalkBack reads on the page.
 */
export function VillageBandeau({
  tier,
  line,
  onPress,
}: {
  tier: number;
  /** The next building to rise and when, from `milestoneLine`: one line, never a count of reps; null says nothing. */
  line: string | null;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const label = line
    ? `${t("village.drawer_open", { tier })}. ${line}`
    : t("village.drawer_open", { tier });
  return (
    <Pressable
      testID="village-drawer-open"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ height: HAUTEUR_BANDEAU }}
    >
      <XStack
        flex={1}
        items="center"
        justify="space-between"
        gap="3"
        px="4"
        bg="bgDark"
        borderTopWidth={1}
        borderColor="glassBorder"
      >
        {/* Two lines at most (the tier, the next building), each cut at the end and capped: the 56 px strip is fixed, so a bigger system font must not outgrow the room the map left for it. */}
        <YStack flex={1}>
          <Text
            fontSize={15}
            fontWeight="600"
            color="text"
            numberOfLines={1}
            maxFontSizeMultiplier={FONT_CAPS.label}
          >
            {t("village.drawer_open", { tier })}
          </Text>
          {line ? (
            <Text
              testID="village-bandeau-next"
              fontSize={12}
              color="textSecondary"
              numberOfLines={1}
              maxFontSizeMultiplier={FONT_CAPS.label}
            >
              {line}
            </Text>
          ) : null}
        </YStack>
        <ChevronUp size={20} color="textSecondary" />
      </XStack>
    </Pressable>
  );
}

/**
 * Everything the village list showed, in a sheet over the map: the tier and its bar, "Next to rise",
 * the buildings, the seasons. The same `FormSheet` as the settings forms, which already carries the
 * `Sheet.ScrollView` first-tap fix.
 */
export function VillageDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <FormSheet open={open} title={t("village.drawer_title")} onClose={onClose}>
      <YStack testID="village-drawer" gap={18}>
        {children}
      </YStack>
    </FormSheet>
  );
}
