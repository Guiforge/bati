import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { TamaguiProvider } from "tamagui";
import { RoadPlaces } from "@/components/village/RoadPlaces";
import { nextPlace, placeArrived, ROAD_PLACES } from "@/constants/roadPlaces";
import { i18n } from "@/i18n";
import config from "@/tamagui.config";

jest.mock("@/db/client", () => ({ db: {}, schema: {}, runMigrations: jest.fn() }));

const ROOT = path.resolve(__dirname, "..");

describe("the places of the High Road", () => {
  test("each has its painting, its provenance and a short line in every language", () => {
    const files = fs.readdirSync(path.join(ROOT, "assets/images/road")).sort();
    expect(files).toEqual(ROAD_PLACES.map((p) => `${p.slug}.webp`).sort());

    const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/provenance.json"), "utf8"));
    for (const file of files) expect(ledger).toHaveProperty([`assets/images/road/${file}`]);

    for (const lang of ["en", "fr", "de", "es", "ru", "zh"]) {
      const { places } = JSON.parse(
        fs.readFileSync(path.join(ROOT, `locales/${lang}.json`), "utf8"),
      ).road;
      expect(Object.keys(places)).toEqual(ROAD_PLACES.map((p) => p.slug));
      for (const { slug } of ROAD_PLACES) expect(places[slug].line.length).toBeLessThanOrEqual(90);
    }
  });

  test("a threshold is reached on its exact metre, once", () => {
    expect(placeArrived(999, 999)).toBeNull();
    expect(placeArrived(1000, 1)?.slug).toBe("blackbird_hedge");
    expect(placeArrived(1001, 1)).toBeNull();
  });

  test("two places in one outing show the furthest", () => {
    expect(placeArrived(5200, 5200)?.slug).toBe("forgotten_orchard");
  });

  test("a hero already far along gets no place for ground covered before", () => {
    expect(placeArrived(120_000, 4000)).toBeNull();
  });

  test("the next place counts the metres left, and there is none after the last", () => {
    expect(nextPlace(0)).toMatchObject({ place: { slug: "blackbird_hedge" }, remainingM: 1000 });
    expect(nextPlace(1000)).toMatchObject({
      place: { slug: "forgotten_orchard" },
      remainingM: 4000,
    });
    expect(nextPlace(500_000)).toBeNull();
  });

  test("the sheet opens a reached place and keeps the others unnamed", async () => {
    await i18n.changeLanguage("en");
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <TamaguiProvider config={config} defaultTheme="dark">
          <RoadPlaces leagues={5} />
        </TamaguiProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByLabelText("Place to discover, 15 leagues")).toBeTruthy();
    expect(screen.queryByLabelText(/Bare Hills/)).toBeNull();

    await fireEvent.press(screen.getByLabelText("The Forgotten Orchard, 5 leagues"));
    expect(screen.getByText(/They bear fruit all the same/)).toBeTruthy();
  });
});
