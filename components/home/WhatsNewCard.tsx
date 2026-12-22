import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { ChevronRight, X } from "@/components/icons";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { hasUnseenNotes, markNotesSeen, releaseNotes } from "@/src/whatsNew";
import { useSettingsStore } from "@/stores/settings";
import { useUserStore } from "@/stores/user";

/**
 * After an update, once: the notes of the version just installed. Not a modal, for the reason
 * `UpdateCard` is not one: a patch with two lines of notes must never stand between a hero and
 * the session they opened the app for. One row, so it costs Home's first viewport as little as
 * a card can.
 */
export function WhatsNewCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const haptics = useHaptics();
  const villageName = useUserStore((s) => s.villageName).trim();
  const hasNotes = useSettingsStore((s) => releaseNotes(s.language).length > 0);
  const [visible, setVisible] = useState(false);

  // On focus rather than on mount: Home stays mounted under the stack, and notes read from
  // Settings in the meantime must take the card down on the way back.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      hasUnseenNotes()
        .then((unseen) => {
          if (!cancelled) setVisible(unseen);
        })
        .catch((error: unknown) => reportError("whatsNew.card", error));
      return () => {
        cancelled = true;
      };
    }, []),
  );

  if (!visible || !hasNotes) return null;

  const dismiss = () => {
    setVisible(false);
    markNotesSeen().catch((error: unknown) => reportError("whatsNew.dismiss", error));
  };

  return (
    <Card
      testID="home-whats-new-open"
      mx="4"
      mt="3"
      py="2"
      onPress={() => {
        haptics.selection();
        dismiss();
        router.push("/whats-new" as never);
      }}
    >
      <XStack items="center" gap="2">
        {/* One line whatever the text size: it lies over the village, which it must not hide. */}
        <AppText
          flex={1}
          fontSize="4"
          fontWeight="700"
          color="text"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {villageName
            ? t("whats_new.card_title", { village: villageName })
            : t("whats_new.card_title_unnamed")}
        </AppText>
        <ChevronRight size={16} color="primaryText" />
        <Button
          testID="home-whats-new-dismiss"
          size="2"
          circular
          chromeless
          hitSlop={8}
          onPress={() => {
            haptics.selection();
            dismiss();
          }}
          icon={<X size={18} color="textSecondary" />}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
      </XStack>
    </Card>
  );
}
