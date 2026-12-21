import { render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { TamaguiProvider } from "tamagui";
import { GameIcon } from "@/components/common/GameIcon";
import config from "@/tamagui.config";

// The glyph is a require()d asset: give each name its own value so the two images can be told apart.
jest.mock("@/hooks/useGameIcon", () => ({ useGameIcon: (name: string) => name }));

type Host = { type: string; props: Record<string, unknown>; children: Host[] | null };
const walk = (node: Host | Host[] | null): Host[] =>
  node === null ? [] : Array.isArray(node) ? node.flatMap(walk) : [node, ...walk(node.children)];

/** expo-image's tintColor, as the native side receives it (a processed colour number). */
const tintOf = (name: string) =>
  walk(screen.toJSON() as Host | Host[] | null).find(
    (n) => (n.props.source as { uri?: string }[] | undefined)?.[0]?.uri === name,
  )?.props.tintColor;

async function mount(ui: React.ReactElement) {
  await render(
    <TamaguiProvider config={config} defaultTheme="dark">
      {ui}
    </TamaguiProvider>,
  );
}

const RAW = "#123456";
const BADGE = "#abcdef";

test("an icon with no colour is painted in the theme's text colour", async () => {
  await mount(<GameIcon name="sword" />);
  const bare = tintOf("sword");
  expect(bare).toEqual(expect.any(Number));
  await screen.unmount();
  await mount(<GameIcon name="sword" color="text" />);
  expect(tintOf("sword")).toBe(bare);
});

test("a raw colour passes through", async () => {
  await mount(<GameIcon name="sword" color={RAW} />);
  expect(tintOf("sword")).toBe(processColor(RAW));
});

test("a badge with no colour of its own takes the icon's final colour", async () => {
  await mount(<GameIcon name="sword" color={RAW} badge="star" />);
  expect(tintOf("star")).toBe(processColor(RAW));
});

test("a badge with no colour on an icon with none takes the theme's text colour", async () => {
  await mount(<GameIcon name="sword" badge="star" />);
  expect(tintOf("star")).toBe(tintOf("sword"));
  expect(tintOf("star")).toEqual(expect.any(Number));
});

test("a badge colour of its own wins", async () => {
  await mount(<GameIcon name="sword" color={RAW} badge="star" badgeColor={BADGE} />);
  expect(tintOf("star")).toBe(processColor(BADGE));
  expect(tintOf("sword")).toBe(processColor(RAW));
});
