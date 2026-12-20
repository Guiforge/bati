import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";
import { SoundPackRow } from "@/components/settings/SoundPackRow";
import "@/i18n";
import { useSettingsStore } from "@/stores/settings";
import config from "@/tamagui.config";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/src/widget", () => ({ requestWidgetsUpdate: jest.fn() }));
const mockSetSoundPack = jest.fn().mockResolvedValue(undefined);
jest.mock("@/db", () => ({ preferences: { setSoundPack: (id: string) => mockSetSoundPack(id) } }));
jest.mock("@/hooks/useHaptics", () => ({ useHaptics: () => ({ selection: jest.fn() }) }));
const mockPlay = jest.fn();
jest.mock("@/modules/bati-beeps", () => ({
  batiBeeps: () => ({ load: jest.fn(), play: (cue: string) => mockPlay(cue) }),
}));

const mount = () =>
  render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <SoundPackRow />
    </TamaguiProvider>,
  );

beforeEach(() => {
  mockSetSoundPack.mockClear();
  mockPlay.mockClear();
  useSettingsStore.setState({ language: "en", soundEnabled: true, soundPack: "wood" });
});

test("is absent while the sounds are off", async () => {
  useSettingsStore.setState({ soundEnabled: false });
  await mount();
  expect(screen.queryByTestId("settings-sound-pack")).toBeNull();
});

test("a tap takes the next pack, writes it, and plays the new one, not the old", async () => {
  await mount();
  expect(screen.getByText("Wood")).toBeTruthy();
  for (const [shown, written] of [
    ["Soft", "soft"],
    ["Beeps", "beeps"],
    ["Wood", "wood"],
  ] as const) {
    await act(async () => {
      await fireEvent.press(screen.getByTestId("settings-sound-pack"));
    });
    expect(screen.getByText(shown)).toBeTruthy();
    expect(mockSetSoundPack).toHaveBeenLastCalledWith(written);
    expect(mockPlay).toHaveBeenLastCalledWith(`${written}_go`);
  }
});

// PR1 item 9: the village is silent (src/sounds.ts setVillage and playHit are no-ops), so the Settings toggle, which
// only switches the workout cues, must not promise the village's ambience. The credits copy (sounds_note) is left alone.
describe("the sounds hint in Settings", () => {
  const VILLAGE = {
    en: /village|ambien/i,
    fr: /village|ambiance/i,
    de: /dorf|umgebung/i,
    es: /pueblo|ambiente/i,
    ru: /деревн|окружен|атмосфер/i,
    zh: /村|环境/,
  } as const;

  test.failing.each(Object.keys(VILLAGE) as (keyof typeof VILLAGE)[])(
    "%s: the hint names the workout sounds and not the village's",
    (lang) => {
      const { settings } = require(`@/locales/${lang}.json`) as {
        settings: { sound_hint: string };
      };
      expect(settings.sound_hint).not.toMatch(VILLAGE[lang]);
      expect(settings.sound_hint.length).toBeGreaterThan(0);
    },
  );
});
