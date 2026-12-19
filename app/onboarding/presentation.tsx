import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { H1, H2, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Paragraph } from "@/components/common/Paragraph";
import { Text } from "@/components/common/Text";
import { useConfirmDialog } from "@/components/common/useConfirmDialog";
import { ArrowRight } from "@/components/icons";
import { BackupSecretSheet } from "@/components/settings/BackupSecretSheet";
import { CloudRestoreLink } from "@/components/settings/CloudRestoreLink";
import { fade, rawColors } from "@/constants/rawColors";
import { useBackup } from "@/hooks/useBackup";

export default function Presentation() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const {
    busy,
    runImport,
    secretRequest,
    submitSecret,
    cancelSecret,
    dialog: backupDialog,
  } = useBackup();
  const [cloudOpen, setCloudOpen] = useState(false);
  const { ask, dialog } = useConfirmDialog();

  // One link, then the choice: the two ways back are a backup file and the cloud.
  const askSource = () =>
    ask({
      title: t("onboarding.restore_title"),
      body: "",
      confirmLabel: t("backup.onboardingCta"),
      extraLabel: t("sync.onboardingCta"),
      cancelLabel: t("common.cancel"),
      onConfirm: runImport,
      onExtra: () => setCloudOpen(true),
    });

  return (
    <YStack flex={1} bg="background">
      <Image
        source={require("../../assets/onboardings/building.webp")}
        style={{ position: "absolute", width: "100%", height: "100%" }}
        contentFit="cover"
        // Same full-bleed shape as village-setup.tsx. The old `width: 600, left: -190` was a
        // hand-cropped frame for one phone width: it left bare background on anything wider
        // than 410dp (tablet, landscape, split screen). The offset kept the framing left of
        // centre, so that part survives as a percentage.
        contentPosition={{ left: "33%", top: "50%" }}
      />

      <LinearGradient
        colors={[fade(rawColors.bgDark, 0.9), "transparent"]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: "33%" }}
      />
      <LinearGradient
        colors={["transparent", fade(rawColors.bgDark, 0.8), rawColors.bgDark]}
        style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "66%" }}
      />

      <YStack flex={1} justify="space-between" pt={insets.top + 20} pb={insets.bottom + 20} px="5">
        {/* Logo + Title */}
        <YStack items="center" gap="3">
          {/* Use Bati branding here (avoid game icons on presentation) */}
          <Image
            source={require("@/assets/adaptive-icon.png")}
            style={{ width: 110, height: 110 }}
            contentFit="contain"
          />
          <H1
            color="text"
            fontSize={40}
            fontWeight="700"
            textShadowColor={fade(rawColors.black, 0.5)}
            textShadowOffset={{ width: 2, height: 2 }}
            textShadowRadius={0}
          >
            BATI
          </H1>
        </YStack>

        {/* Copy + CTA */}
        <YStack gap="5">
          <YStack gap="2">
            <H2
              color="text"
              fontSize={32}
              fontWeight="700"
              lineHeight="38px"
              style={{ textAlign: "center" }}
            >
              {t("onboarding.presentation_title")}
            </H2>
            <Paragraph
              color="textSecondary"
              fontSize={16}
              lineHeight="24px"
              px="2"
              style={{ textAlign: "center" }}
            >
              {t("onboarding.presentation_description")}
            </Paragraph>
          </YStack>

          <AppButton
            testID="onboarding-presentation-continue"
            variant="primary"
            onPress={() => router.push("/onboarding/village-setup")}
            borderWidth={0}
          >
            <XStack items="center" gap="2">
              <Text color="onPrimary" fontFamily="heading" fontWeight="700" fontSize={18}>
                {t("onboarding.finish")}
              </Text>

              <ArrowRight size={20} color="onPrimary" strokeWidth={3} />
            </XStack>
          </AppButton>

          {/* Offered at the *start* of onboarding: a restore replaces the village name and
              training level the next screens are about to ask for, so asking first would be
              asking twice. No "are you sure" before the restore: there is no history to lose yet. */}
          <Text
            testID="onboarding-restore"
            color="textSecondary"
            fontSize={15}
            textDecorationLine="underline"
            style={{ textAlign: "center" }}
            // A Text with `onPress` is not a button to a screen reader until it says so, and its
            // own line is a 20 dp target. Same shape as the skip on the level screen.
            accessibilityRole="button"
            minH={48}
            verticalAlign="middle"
            opacity={busy ? 0.5 : 1}
            // `disabled` on a Text is an accessibility flag and does not stop `onPress` — the
            // handler has to be the thing that goes away. useBackup guards re-entry too.
            onPress={busy ? undefined : askSource}
          >
            {t("onboarding.restore_cta")}
          </Text>
        </YStack>
      </YStack>
      {/* A new phone restoring an encrypted backup lands here: the password is asked once, and
          the hero is asked whether their next backups should use it (useBackup `offerJoin`). */}
      <CloudRestoreLink open={cloudOpen} onClose={() => setCloudOpen(false)} />
      {dialog}
      {backupDialog}
      <BackupSecretSheet request={secretRequest} onSubmit={submitSecret} onCancel={cancelSecret} />
    </YStack>
  );
}
