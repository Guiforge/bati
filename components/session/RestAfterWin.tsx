import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { YStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { RestDefaultRow } from "@/components/settings/RestDefaultRow";
import type { Quest } from "@/db/quests";
import { reportError } from "@/src/reportError";
import { noteRestOfferShown, restOfferDue } from "@/src/restOffer";
import { useSessionStore } from "@/stores/session";

/**
 * On the victory screen of a hero who kept leaving their rests early: the rest setting itself, so
 * one tap settles it without a trip to Settings. `VictoryView` mounts it once the session is saved.
 */
export function RestAfterWin({ quest }: { quest: Quest }) {
  const { t } = useTranslation();
  const cutShort = useSessionStore((s) => s.restsCutShort);
  const [due, setDue] = useState(false);

  useEffect(() => {
    let cancelled = false;
    restOfferDue(cutShort, quest)
      .then((yes) => {
        if (!yes || cancelled) return;
        setDue(true);
        return noteRestOfferShown();
      })
      .catch((e: unknown) => reportError("victory.restOffer", e));
    return () => {
      cancelled = true;
    };
  }, [cutShort, quest]);

  if (!due) return null;
  return (
    <YStack testID="victory-rest-offer" width="100%" maxW={520} gap="2">
      <AppText fontWeight="700" color="text">
        {t("session.rest_offer", { count: cutShort })}
      </AppText>
      <RestDefaultRow />
    </YStack>
  );
}
