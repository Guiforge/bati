// Engine ratchets (SPEC Appendix C1): the same mount and tree walk as iso-perf-compteur, at tier 12
// by night. Writes the counts to node_modules/.cache/engine-ratchets.json, then holds them under
// docs/architecture/engine/ratchets.json. views = that file's `noeuds`; svg = host types matching
// /svg/ and /view$/; images = host types matching /image/ (same regexes).
import "react-native-gesture-handler/jestSetup";
import "@/i18n";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { configure, render, screen } from "@testing-library/react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { IsoVillage } from "@/components/village/iso/IsoVillage";
import { buildingCodes } from "@/db/schema";

jest.mock("react-native-worklets", () => ({
  ...jest.requireActual("react-native-worklets"),
  getUIRuntimeHolder: () => ({}),
}));
jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));
jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));

configure({ defaultIncludeHiddenElements: true });

// Weight, not a hang: the whole map mounts.
jest.setTimeout(120_000);

type Noeud = { type: string; children: (Noeud | string)[] | null };
type Compte = { views: number; svg: number; images: number };

function parcourir(n: Noeud | string | null, c: Compte) {
  if (n === null || typeof n === "string") return;
  c.views++;
  if (/svg/i.test(n.type) && /view$/i.test(n.type)) c.svg++;
  if (/image/i.test(n.type)) c.images++;
  for (const e of n.children ?? []) parcourir(e, c);
}

afterEach(() => {
  jest.useRealTimers();
});

// The map reads the wall clock for the village day: pinned, at noon and at 23:30.
test.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])(
  "the full map at palier 12, night, stays under the committed ratchets at %s",
  async (_label, h, m) => {
    jest.useFakeTimers({ now: new Date(2026, 10, 2, h, m), advanceTimers: true });
    const buildings = buildingCodes.map((code) => ({ code, level: 30 }));
    await render(
      <GestureHandlerRootView>
        <IsoVillage tier={12} buildings={buildings} width={411} height={520} lumiere="nuit" />
      </GestureHandlerRootView>,
    );
    const c: Compte = { views: 0, svg: 0, images: 0 };
    const json = screen.toJSON() as Noeud | Noeud[] | null;
    for (const n of Array.isArray(json) ? json : [json]) parcourir(n, c);

    mkdirSync("node_modules/.cache", { recursive: true });
    writeFileSync(
      "node_modules/.cache/engine-ratchets.json",
      `${JSON.stringify({ images: c.images, svg: c.svg, views: c.views }, null, 2)}\n`,
    );

    const r = JSON.parse(readFileSync("docs/architecture/engine/ratchets.json", "utf8")) as Partial<
      Record<"views" | "svg" | "images" | "sourceMegapixels", number>
    >;
    expect(c.views).toBeLessThanOrEqual(Number(r.views));
    expect(c.svg).toBeLessThanOrEqual(Number(r.svg));
    expect(c.images).toBeLessThanOrEqual(Number(r.images));
    const mp = r.sourceMegapixels;
    assert(typeof mp === "number");
    expect(mp).toBeGreaterThan(0);
  },
);
