import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useWindowDimensions } from "react-native";
import { AppButton, AppIconButton } from "@/components/common/AppButton";
import { Hammer } from "@/components/icons";
import { compactCreate } from "@/constants/adventureShelves";

/** The sections a gallery's "Create" can ask for (`/forge?section=`): the Forge draws it first. */
export type ForgeSectionKey = "quests" | "adventures" | "exercises";

/**
 * The way to the Forge, in the header of the three galleries: the same word and the same place
 * in each. It says "Create" in words because an icon alone was the `+` nobody could decode, and
 * it takes the place of the old create icons, never sits beside them: the title is what gives
 * way in those rows, and a header with one more control than this is where "Exerci…" came from.
 *
 * `section` is the gallery's own: the Forge draws it first, so "Create" from the exercises lands
 * on "New exercise" instead of on the quests (audit 2026-11-20, F4).
 */
export function ForgeButton({ section }: { section: ForgeSectionKey }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const open = () => router.push(`/forge?section=${section}` as never);
  const hammer = <Hammer size={16} color="text" strokeWidth={2.5} />;

  if (compactCreate(width, fontScale)) {
    return (
      <AppIconButton
        testID="forge-open"
        rounded="3"
        accessibilityRole="button"
        accessibilityLabel={t("forge.open")}
        onPress={open}
      >
        {hammer}
      </AppIconButton>
    );
  }
  return (
    <AppButton
      testID="forge-open"
      variant="outline"
      fullWidth={false}
      fontSize={14}
      px="3"
      icon={hammer}
      onPress={open}
    >
      {t("forge.open")}
    </AppButton>
  );
}
