import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import { XStack, YStack } from "tamagui";
import { Text } from "@/components/common/Text";
import { CalendarDays, Clock } from "@/components/icons";

const SIDES = [
  {
    id: "adventures",
    href: "/adventures",
    labelKey: "adventures.programmes_section",
    saysKey: "train.programmes_says",
    Icon: CalendarDays,
  },
  {
    id: "quests",
    href: "/quests",
    labelKey: "home.sessions",
    saysKey: "train.sessions_says",
    Icon: Clock,
  },
] as const;

/**
 * The head of the "Train" tab: a programme of several sessions, or one session. The two galleries keep
 * their own routes and stacks; the tab bar shows one door for both, and this is the way across.
 * Each side says what it is, next to the other: the two words alone told a new hero nothing.
 */
export function TrainSwitch({ active }: { active: (typeof SIDES)[number]["id"] }) {
  const { t } = useTranslation();
  const router = useRouter();
  // The words come first: at a large font the icons leave them the width.
  const icons = useWindowDimensions().fontScale < 1.2;
  return (
    <XStack flex={1} minW={0} p={3} gap={3} bg="surface" rounded="3" accessibilityRole="tablist">
      {SIDES.map(({ id, href, labelKey, saysKey, Icon }) => {
        const on = id === active;
        return (
          <YStack
            key={id}
            testID={`train-${id}`}
            // Sized by its word, then stretched: equal halves shrank the longer word alone.
            grow={1}
            shrink={1}
            minH={44}
            px="1"
            py={4}
            items="center"
            justify="center"
            rounded="2"
            bg={`${on ? "surface2" : "transparent"}`}
            opacity="press:0.8"
            // `navigate`: the other gallery is a tab already, never a copy pushed over this one.
            onPress={on ? undefined : () => router.navigate(href as never)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${t(labelKey)}. ${t(saysKey)}`}
          >
            <XStack gap={5} items="center">
              {icons ? <Icon size={15} color={on ? "primaryText" : "textSecondary"} /> : null}
              <Text
                fontFamily="heading"
                fontWeight="700"
                fontSize={15}
                color={`${on ? "primaryText" : "textSecondary"}`}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {t(labelKey)}
              </Text>
            </XStack>
            <Text fontSize={12} color="textSecondary" text="center" numberOfLines={2}>
              {t(saysKey)}
            </Text>
          </YStack>
        );
      })}
    </XStack>
  );
}
