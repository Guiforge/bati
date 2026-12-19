import * as Linking from "expo-linking";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView as RNScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { ExternalLink, ScrollText } from "@/components/icons";
import { RELEASES_PAGE_OFFERED } from "@/src/distribution";
import { reportError } from "@/src/reportError";
import { appVersion } from "@/src/updateCheck";
import { ALL_RELEASES_URL, markNotesSeen, releaseNotes } from "@/src/whatsNew";
import { useSettingsStore } from "@/stores/settings";

/** This version's release notes. Home's card and the version line in Settings both open it. */
export default function WhatsNewScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const notes = releaseNotes(language);

  // Reading them is the card's whole job done, whichever door led here.
  useEffect(() => {
    markNotesSeen().catch((error: unknown) => reportError("whatsNew.markSeen", error));
  }, []);

  return (
    <YStack flex={1} bg="background" pt={insets.top} pb={insets.bottom}>
      <XStack px="4" py="3" items="center" gap="3">
        <ScreenBackButton />
        <XStack flex={1} items="center" gap="2">
          <ScrollText size={20} color="primaryText" />
          <Text fontSize={22} fontWeight="700" color="text">
            {t("whats_new.title", { version: appVersion })}
          </Text>
        </XStack>
      </XStack>

      <RNScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        {/* The Watcher's one fixed line, written once and never per version. */}
        <Paragraph testID="whats-new-intro" color="textSecondary" mb="3">
          {t("whats_new.intro")}
        </Paragraph>
        <Card testID="whats-new-notes" gap="3">
          {notes.length > 0 ? (
            notes.map((line, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list, and two notes may read the same
              <XStack key={index} gap="2">
                {/* A Paragraph like the note, so the bullet shares its size and first line. */}
                <Paragraph color="primaryText">•</Paragraph>
                <Paragraph flex={1} color="text">
                  {line}
                </Paragraph>
              </XStack>
            ))
          ) : (
            <Paragraph color="textSecondary">{t("whats_new.empty")}</Paragraph>
          )}
        </Card>

        {/* A hero who skipped versions sees only this one's notes; the rest are one page away. */}
        {RELEASES_PAGE_OFFERED ? (
          <AppButton
            testID="whats-new-all-releases"
            variant="outline"
            mt="3"
            iconAfter={<ExternalLink size={16} color="textSecondary" />}
            onPress={() => {
              Linking.openURL(ALL_RELEASES_URL).catch((error: unknown) => {
                reportError("whatsNew.openReleases", error);
              });
            }}
          >
            {t("whats_new.all_releases")}
          </AppButton>
        ) : null}
      </RNScrollView>
    </YStack>
  );
}
