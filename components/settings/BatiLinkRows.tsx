import { useTranslation } from "react-i18next";
import { Linking } from "react-native";
import { Code, Globe, MessagesSquare } from "@/components/icons";
import { SettingRow } from "@/components/settings/SettingRow";
import { RELEASES_PAGE_OFFERED } from "@/src/distribution";
import { reportError } from "@/src/reportError";

const open = (url: string) => () => {
  Linking.openURL(url).catch((error: unknown) => reportError("settings.openLink", error));
};

/** Where to find Bati outside the app. Each opens in the hero's own browser. */
export function BatiLinkRows() {
  const { t } = useTranslation();

  return (
    <>
      <SettingRow
        testID="settings-discord"
        icon={<MessagesSquare size={22} color="text" />}
        label={t("settings.discord")}
        opens
        // Our own address, never the invite: docs/legal/discord.html is the one place that holds it.
        onPress={open("https://getbati.app/discord")}
      />
      <SettingRow
        testID="settings-website"
        icon={<Globe size={22} color="text" />}
        label={t("settings.website")}
        value="getbati.app"
        opens
        onPress={open("https://getbati.app")}
      />
      {/* The repository page leads to the APKs, like the releases page: absent from the Play build. */}
      {RELEASES_PAGE_OFFERED ? (
        <SettingRow
          testID="settings-source"
          icon={<Code size={22} color="text" />}
          label={t("settings.source_code")}
          value="GitHub"
          opens
          onPress={open("https://github.com/Guiforge/bati")}
        />
      ) : null}
    </>
  );
}
