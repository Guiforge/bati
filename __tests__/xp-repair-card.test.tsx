import { fireEvent, render, screen } from "@testing-library/react-native";
import { TamaguiProvider } from "tamagui";

import { XpRepairCard } from "@/components/home/XpRepairCard";
import config from "@/tamagui.config";

const mockPush = jest.fn();
const mockClose = jest.fn((): Promise<void> => Promise.resolve());

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { count?: string }) => (values ? `${key} ${values.count}` : key),
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: (...args: unknown[]) => mockPush(...args) }),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("@/db/xpRepair", () => ({ closeXpRepairGift: () => mockClose() }));

beforeEach(async () => {
  jest.clearAllMocks();
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      <XpRepairCard xp={240} />
    </TamaguiProvider>,
  );
});

test("it says how much came back, and closing it is final", async () => {
  expect(screen.getByText("quests.reward_xp 240")).toBeTruthy();

  await fireEvent.press(screen.getByTestId("home-xp-repair-dismiss"));
  expect(mockClose).toHaveBeenCalledTimes(1);
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.queryByTestId("home-xp-repair")).toBeNull();
});

test("the rules are one tap away, and reading them closes it too", async () => {
  await fireEvent.press(screen.getByTestId("home-xp-repair-rules"));
  expect(mockPush).toHaveBeenCalledWith("/xp");
  expect(mockClose).toHaveBeenCalledTimes(1);
});
