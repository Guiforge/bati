import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Linking } from "react-native";
import { Activity } from "@/components/icons";
import { healthConnectNeedsProvider, nativeHealth } from "@/modules/bati-health";
import { reportError } from "@/src/reportError";
import { SettingRow } from "./SettingRow";

const HEALTH_CONNECT_ID = "com.google.android.apps.healthdata";
/** Google's documented link: the store page, then Health Connect's onboarding once installed. */
const STORE_URL = `market://details?id=${HEALTH_CONNECT_ID}&url=healthconnect%3A%2F%2Fonboarding`;
/** Where no store app answers `market://` (a phone without Play): the same page, in a browser. */
const WEB_URL = `https://play.google.com/store/apps/details?id=${HEALTH_CONNECT_ID}`;

type Availability = "ready" | "install" | "absent";

function availability(): Availability {
  if (nativeHealth.available()) return "ready";
  return healthConnectNeedsProvider() ? "install" : "absent";
}

function openStore() {
  Linking.openURL(STORE_URL)
    .catch(() => Linking.openURL(WEB_URL))
    .catch((e: unknown) => reportError("healthExport.install", e));
}

/**
 * Settings' door to Devices and health data. Where Health Connect can be installed or updated
 * (Android 9 to 13), the door leads to the store instead; where it can never be, there is none.
 * Read again when the app comes back: Settings stays mounted while the hero is in the store.
 */
export function HealthDataRow() {
  const router = useRouter();
  const { t } = useTranslation();
  const [state, setState] = useState(availability);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") setState(availability());
    });
    return () => subscription.remove();
  }, []);

  if (state === "absent") return null;
  const install = state === "install";
  return (
    <SettingRow
      testID="settings-health-data"
      icon={<Activity size={22} color="text" />}
      label={t("healthExport.row")}
      // One word on the right: SettingRow cuts its value at 55 % of the row, on one line.
      value={install ? t("healthExport.install") : undefined}
      aria-label={
        install ? `${t("healthExport.row")}, ${t("healthExport.install_hint")}` : undefined
      }
      opens
      onPress={install ? openStore : () => router.push("/health-data" as never)}
    />
  );
}
