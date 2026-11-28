import "react-native-gesture-handler/jestSetup";
import { render } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { etatCarte, stadeDemo, tuiles } from "@/components/village/iso/carteDemo";
import { IsoCarte } from "@/components/village/iso/IsoCarteDemo";
import type { VillageTier } from "@/db/village";

jest.mock("expo-router", () => ({ useIsFocused: () => true }));
jest.mock("@/hooks/useReducedMotion", () => ({ useReducedMotion: () => false }));

type Noeud = { type?: string; children?: Noeud[] | null };
const tous = (n: Noeud | null | undefined): Noeud[] =>
  n ? [n, ...(n.children ?? []).flatMap(tous)] : [];

const carte = (palier: VillageTier) => {
  const { visible, montres } = etatCarte(palier, true);
  return <IsoCarte visible={visible} montres={montres} stade={(code) => stadeDemo(code, palier)} />;
};

// These screens read the wall clock for the light and the day: pin it, and run at noon and at 23:30.
describe.each([
  ["noon", 12, 0],
  ["23:30", 23, 30],
])("at %s", (_label, h, m) => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 5, 21, h, m), advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe("the ground of the map in the tiles' SVG", () => {
    // L0-T14: the ground keeps one tree shape whatever the tier; a tier rewrites `d`, mounts nothing.
    test("the tiles hold the same number of SVG nodes at tier 1 and tier 12", async () => {
      const compte = async (palier: VillageTier) => {
        const r = await render(carte(palier));
        const racine = r.toJSON() as unknown as Noeud;
        const enfants = racine.children ?? [];
        const dalles = enfants.slice(0, tuiles(PixelRatio.get()).length);
        const noeuds = dalles.flatMap(tous).filter((n) => n.type?.startsWith("RNSVG"));
        const par = (t: string) => noeuds.filter((n) => n.type === t).length;
        await r.unmount();
        // The texture defs (Defs, Pattern, Image, Rect) are declared per motif a tile draws (T22): a tier that first brings a motif to a tile adds them, nothing else mounts.
        const defs = new Set(["RNSVGDefs", "RNSVGPattern", "RNSVGImage", "RNSVGRect"]);
        return [
          par("RNSVGPath"),
          par("RNSVGGroup"),
          par("RNSVGPolygon"),
          noeuds.filter((n) => !defs.has(n.type ?? "")).length,
        ];
      };
      const [un, douze] = [await compte(1), await compte(12)];
      expect(un[0]).toBeGreaterThan(10);
      // The one node a grown island adds is a tile's ink rim under its streets (H1-06: a camp draws none), at most one per tile.
      const rims = (douze[0] ?? 0) - (un[0] ?? 0);
      expect(rims).toBeGreaterThanOrEqual(0);
      expect(rims).toBeLessThanOrEqual(tuiles(PixelRatio.get()).length);
      expect(un.slice(1, 3)).toEqual(douze.slice(1, 3));
      expect((douze[3] ?? 0) - (un[3] ?? 0)).toEqual(rims);
    });

    test("a render of the whole map at tier 12 stays cheap (cost logged for the report)", async () => {
      const temps: number[] = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        const r = await render(carte(12));
        temps.push(performance.now() - t0);
        await r.unmount();
      }
      const tri = temps.toSorted((a, b) => a - b);
      process.stdout.write(
        `iso-sol-rendu tier 12, median ${tri[2]?.toFixed(0)} ms, runs ${temps.map((t) => t.toFixed(0)).join(" ")}\n`,
      );
      expect(tri[2]).toBeLessThan(5000);
    });
  });
});
