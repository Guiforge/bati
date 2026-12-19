import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { XStack, YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { X } from "@/components/icons";
import { formatCount } from "@/db/targets";
import { closeXpRepairGift } from "@/db/xpRepair";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { useSettingsStore } from "@/stores/settings";

/**
 * The XP `db/xpRepair.ts` gave back, said once, to the heroes it was given to and nobody else. It
 * stays until it is closed or the rules are opened: a total that moved on its own has to have been
 * explained at least once.
 */
export function XpRepairCard({ xp }: { xp: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const haptics = useHaptics();
  const language = useSettingsStore((s) => s.language);
  const [closed, setClosed] = useState(false);
  if (closed) return null;

  const close = () => {
    haptics.selection();
    setClosed(true);
    closeXpRepairGift().catch((error: unknown) => reportError("xp.repairClose", error));
  };

  return (
    <Card testID="home-xp-repair" mx="4" mt="3" gap="2">
      <XStack items="flex-start" gap="2">
        <AppText flex={1} fontSize="4" fontWeight="700" color="text">
          {t("xp_repair.title")}
        </AppText>
        <Button
          testID="home-xp-repair-dismiss"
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
      <XStack items="center" gap="3">
        {/* Decorative: the title beside it already says where Tiggy is. */}
        <Image
          source={require("@/assets/images/notices/tiggy_on_the_register.webp")}
          style={{ width: 96, height: 86 }}
          contentFit="contain"
          accessible={false}
        />
        <YStack flex={1}>
          <AppText fontSize="3" color="textSecondary">
            {t("xp_repair.body")}
          </AppText>
        </YStack>
      </XStack>
      {/* Wraps: at 130 % the link is wider than what the figure leaves it, and ran off the card. */}
      <XStack items="center" justify="space-between" gap="2" flexWrap="wrap">
        <AppText fontSize="5" fontWeight="700" color="resourceGold">
          {t("quests.reward_xp", { count: formatCount(language, xp) })}
        </AppText>
        <Button
          testID="home-xp-repair-rules"
          size="2"
          chromeless
          onPress={() => {
            close();
            router.push("/xp");
          }}
          accessibilityRole="button"
        >
          <AppText fontSize="3" color="primaryText">
            {t("xp_repair.rules")}
          </AppText>
        </Button>
      </XStack>
    </Card>
  );
}
