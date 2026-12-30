import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { ChevronRight, Sparkles, X } from "@/components/icons";
import { useHaptics } from "@/hooks/useHaptics";
import { closeProgrammeOffer } from "@/src/programmeOffer";
import { reportError } from "@/src/reportError";

/**
 * What a programme is, said the day it becomes useful: after the first session, when "and now?" is
 * the hero's own question. A line and a cross like the other offers; the tap leads to the goals.
 */
export function ProgrammeCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const haptics = useHaptics();
  const [closed, setClosed] = useState(false);
  if (closed) return null;

  const close = () => {
    haptics.selection();
    setClosed(true);
    closeProgrammeOffer().catch((error: unknown) => reportError("programme.offerClose", error));
  };
  const open = () => {
    close();
    router.push("/adventures" as never);
  };

  return (
    <Card testID="home-programme-offer" mx="4" mt="3" py="2" onPress={open}>
      <XStack items="center" gap="2">
        <Sparkles size={18} color="primaryText" />
        <YStack flex={1}>
          <AppText fontSize="3" fontWeight="700" color="primaryText">
            {t("programme_offer.title")}
          </AppText>
          <AppText fontSize={13} color="textSecondary">
            {t("programme_offer.body")}
          </AppText>
        </YStack>
        <ChevronRight size={16} color="primaryText" />
        <Button
          testID="home-programme-dismiss"
          size="2"
          circular
          chromeless
          hitSlop={8}
          onPress={close}
          icon={<X size={18} color="textSecondary" />}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
      </XStack>
    </Card>
  );
}
