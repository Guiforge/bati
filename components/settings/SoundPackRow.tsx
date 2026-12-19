import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Volume2 } from "@/components/icons";
import { SettingRow } from "@/components/settings/SettingRow";
import { SOUND_PACK_IDS, type SoundPackId } from "@/constants/soundPacks";
import { useHaptics } from "@/hooks/useHaptics";
import { reportError } from "@/src/reportError";
import { playCue, warm } from "@/src/sounds";
import { useSettingsStore } from "@/stores/settings";

/** Literal keys, so `tsc` refuses a pack without copy and the key tests can see each one. */
const PACK_LABEL = {
  wood: "settings.sound_pack_wood",
  soft: "settings.sound_pack_soft",
  beeps: "settings.sound_pack_beeps",
} as const satisfies Record<SoundPackId, string>;

/**
 * Which voice the session sounds have, under the sound switch and gone with it. A tap takes the
 * next pack and plays its start, so the hero chooses by ear.
 */
export function SoundPackRow() {
  const { t } = useTranslation();
  const haptics = useHaptics();
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const pack = useSettingsStore((s) => s.soundPack);
  const setPack = useSettingsStore((s) => s.setSoundPack);

  // Decoded before the first tap: a sample still decoding plays nothing.
  useEffect(() => {
    if (soundEnabled) warm();
  }, [soundEnabled]);

  if (!soundEnabled) return null;

  const next = SOUND_PACK_IDS[(SOUND_PACK_IDS.indexOf(pack) + 1) % SOUND_PACK_IDS.length] ?? "wood";
  return (
    <SettingRow
      testID="settings-sound-pack"
      icon={<Volume2 size={22} color="text" />}
      label={t("settings.sound_pack")}
      hint={t("settings.sound_pack_hint")}
      value={t(PACK_LABEL[pack])}
      onPress={() => {
        haptics.selection();
        // The store changes at once, only the write is awaited: the cue is the new pack's.
        setPack(next).catch((error) => reportError("settings.soundPackWrite", error));
        playCue("go");
      }}
    />
  );
}
