import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView as RNScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Separator, XStack, YStack } from "tamagui";
import { AppButton } from "@/components/common/AppButton";
import { Card } from "@/components/common/Card";
import { Paragraph } from "@/components/common/Paragraph";
import { ScreenBackButton } from "@/components/common/ScreenBackButton";
import { Text } from "@/components/common/Text";
import { ChevronRight, ExternalLink, ScrollText } from "@/components/icons";
import notice from "@/constants/mapStyles/notice.json";

// The four village sounds (T32), CC0 from BigSoundBank; the same lines are in assets/sounds/village/CREDITS.md.
const VILLAGE_SOUNDS = [
  {
    id: "0097",
    name: "Countryside",
    author: "Joseph SARDIN",
    url: "https://bigsoundbank.com/campagne-s0097.html",
  },
  {
    id: "1880",
    name: "Campaign at Night 4",
    author: "Joseph SARDIN",
    url: "https://bigsoundbank.com/campaign-at-night-4-s1880.html",
  },
  {
    id: "3589",
    name: "Anvil 1",
    author: "Pablo BERGEL",
    url: "https://bigsoundbank.com/anvil-1-s3589.html",
  },
  {
    id: "2754",
    name: "Mountain stream #1",
    author: "Pierre SIBANARCO",
    url: "https://bigsoundbank.com/mountain-stream-1-s2754.html",
  },
] as const;

type CreditLinkProps = {
  title: string;
  subtitle?: string;
  url: string;
  onPress: (url: string) => void;
};

function CreditLink({ title, subtitle, url, onPress }: CreditLinkProps) {
  return (
    <Card onPress={() => onPress(url)} p="3">
      <XStack items="center" gap="3">
        <ExternalLink size={20} color="text" />
        <YStack flex={1} gap="1">
          <Text fontSize="4" fontWeight="700" color="text">
            {title}
          </Text>
          {subtitle ? (
            <Text fontSize="2" color="textSecondary">
              {subtitle}
            </Text>
          ) : null}
        </YStack>
      </XStack>
    </Card>
  );
}

export default function CreditsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const openUrl = useCallback(async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) return;
      await Linking.openURL(url);
    } catch {
      // Ignore: opening links can fail on simulators / restricted environments.
    }
  }, []);

  return (
    <YStack flex={1} bg="background" pt={insets.top} pb={insets.bottom}>
      <XStack px="4" py="3" items="center" gap="3">
        <ScreenBackButton />
        <XStack flex={1} items="center" gap="2">
          <ScrollText size={20} color="primaryText" />
          <Text fontFamily="heading" fontSize={22} fontWeight="700" color="text">
            {t("credits.title")}
          </Text>
        </XStack>
      </XStack>

      <RNScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 24 }}>
        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.third_party_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.third_party_body")}</Paragraph>
        </Card>

        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.illustrations_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.illustrations_note")}</Paragraph>

          <Separator />

          <CreditLink
            title={t("credits.everkinetic")}
            subtitle={t("credits.everkinetic_subtitle")}
            url="https://github.com/everkinetic/data"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.workout_guide")}
            subtitle={t("credits.workout_guide_subtitle")}
            url="https://github.com/bryllim/workout-guide"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.mr_yoga")}
            subtitle={t("credits.mr_yoga_subtitle")}
            url="https://commons.wikimedia.org/wiki/File:Mr-yoga-pendant_pose.jpg"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.cc_by_sa_40")}
            subtitle={t("credits.cc_by_sa_40_subtitle")}
            url="https://creativecommons.org/licenses/by-sa/4.0/"
            onPress={openUrl}
          />
        </Card>

        <Card gap="3" testID="credits-sounds">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.sounds_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.sounds_note")}</Paragraph>

          <Separator />

          <CreditLink
            title="SFX Kit, Wyzowl"
            subtitle={t("credits.session_sounds_subtitle")}
            url="https://github.com/wyzowl/sfx-kit"
            onPress={openUrl}
          />
          <CreditLink
            title="VCSL, Versilian Studios"
            subtitle={t("credits.session_sounds_subtitle")}
            url="https://github.com/sgossner/VCSL"
            onPress={openUrl}
          />
          {VILLAGE_SOUNDS.map((s) => (
            <CreditLink
              key={s.id}
              title={`${s.name} #${s.id}`}
              subtitle={t("credits.sound_subtitle", { author: s.author })}
              url={s.url}
              onPress={openUrl}
            />
          ))}
        </Card>

        <Card gap="3" testID="credits-map-styles">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.map_styles_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.map_styles_note")}</Paragraph>

          <Separator />

          <CreditLink
            title={t("credits.openfreemap_styles")}
            subtitle={t("credits.openfreemap_styles_subtitle")}
            url="https://github.com/hyperknot/openfreemap-styles"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.openmaptiles_styles")}
            subtitle={t("credits.openmaptiles_styles_subtitle")}
            url="https://github.com/openmaptiles/dark-matter-gl-style"
            onPress={openUrl}
          />

          <Separator />

          {/* Third-party legal text, verbatim and in English like src/licenses.json: it is not app
              copy, so it is not translated and does not live in locales/. */}
          <Paragraph testID="credits-map-notice" fontSize={11} color="textSecondary" select="text">
            {notice.openmaptiles}
          </Paragraph>
        </Card>

        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.icons_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.game_icons_note")}</Paragraph>

          <Separator />

          <CreditLink
            title={t("credits.game_icons_site")}
            subtitle={t("credits.game_icons_site_subtitle")}
            url="https://game-icons.net/"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.game_icons_about")}
            subtitle={t("credits.game_icons_about_subtitle")}
            url="https://game-icons.net/about.html"
            onPress={openUrl}
          />
          <CreditLink
            title={t("credits.cc_by_30")}
            subtitle={t("credits.cc_by_30_subtitle")}
            url="https://creativecommons.org/licenses/by/3.0/"
            onPress={openUrl}
          />

          <Separator />

          <Paragraph color="textSecondary">{t("credits.attribution_example")}</Paragraph>

          <XStack>
            <AppButton
              variant="outline"
              fullWidth={false}
              onPress={() => openUrl("https://game-icons.net/about.html#authors")}
            >
              {t("credits.view_authors")}
            </AppButton>
          </XStack>
        </Card>

        <Card gap="3">
          <Text fontSize="4" fontWeight="700" color="text">
            {t("credits.open_source_title")}
          </Text>
          <Paragraph color="textSecondary">{t("credits.open_source_body")}</Paragraph>

          <Separator />

          <CreditLink
            title="Expo"
            subtitle="https://expo.dev"
            url="https://expo.dev"
            onPress={openUrl}
          />
          <CreditLink
            title="React Native"
            subtitle="https://reactnative.dev"
            url="https://reactnative.dev"
            onPress={openUrl}
          />
          <CreditLink
            title="Tamagui"
            subtitle="https://tamagui.dev"
            url="https://tamagui.dev"
            onPress={openUrl}
          />
          <CreditLink
            title="Zustand"
            subtitle="https://zustand-demo.pmnd.rs"
            url="https://zustand-demo.pmnd.rs"
            onPress={openUrl}
          />
          <CreditLink
            title="Drizzle ORM"
            subtitle="https://orm.drizzle.team"
            url="https://orm.drizzle.team"
            onPress={openUrl}
          />

          <Separator />

          <Card onPress={() => router.push("/licenses")} p="3">
            <XStack items="center" gap="3">
              <YStack flex={1}>
                <Text fontSize="4" fontWeight="700" color="text">
                  {t("credits.licenses_title")}
                </Text>
              </YStack>
              <ChevronRight size={20} color="textSecondary" />
            </XStack>
          </Card>
        </Card>
      </RNScrollView>
    </YStack>
  );
}
