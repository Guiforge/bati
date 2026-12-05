import { useState } from "react";
import { useTranslation } from "react-i18next";
import { requestPinWidget } from "react-native-android-widget";
import { XStack } from "tamagui";
import { AppText } from "@/components/common/AppText";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Flame, X } from "@/components/icons";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { closeWidgetOffer } from "@/src/widgetOffer";

/**
 * Home's invitation to pin the Flame widget: a line, an action, a cross. The launcher answers
 * `true` when it accepted the request, not when the widget was placed, so the offer closes on the
 * tap whatever the answer: it was shown and acted on, and a card that comes back is a nag. A
 * launcher that cannot pin answers `false`, and the card goes without a word.
 */
export function WidgetCard() {
  const { t } = useTranslation();
  const haptics = useHaptics();
  const [closed, setClosed] = useState(false);
  if (closed) return null;

  const close = () => {
    setClosed(true);
    closeWidgetOffer().catch((error: unknown) => reportError("widget.offerClose", error));
  };

  const add = () => {
    haptics.selection();
    close();
    requestPinWidget({ widgetName: "Flame" }).catch((error: unknown) =>
      reportError("widget.pin", error),
    );
  };

  return (
    <Card testID="home-widget-offer" mx="4" mt="3" py="2">
      <XStack items="center" gap="2">
        <Flame size={16} color="primaryText" />
        <AppText flex={1} fontSize="3" color="primaryText">
          {t("widgetCard.line")}
        </AppText>
        <Button
          testID="home-widget-add"
          size="2"
          chromeless
          onPress={add}
          accessibilityRole="button"
        >
          {t("widgetCard.action")}
        </Button>
        <Button
          testID="home-widget-dismiss"
          size="2"
          circular
          chromeless
          hitSlop={8}
          onPress={() => {
            haptics.selection();
            close();
          }}
          icon={<X size={18} color="textSecondary" />}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
      </XStack>
    </Card>
  );
}
