import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { rawColors } from "../constants/rawColors";
import * as schema from "../db/schema";
import { clientMock, createTestDb } from "./helpers/testDb";

const { completedQuest, userPreferences } = schema;

const ensureMigrations = jest.fn();
const reportError = jest.fn();
// The widget primitives, rendered as nothing: the suite reads what the task hands them.
const renderNothing = () => null;

/** What the OS says the device speaks. Swapped per test. */
let deviceLocales: { languageCode: string; languageTag: string }[] = [];

/**
 * The blank-widget bug: the headless task threw on a database whose migrations had never run,
 * the promise rejected with no catch, and the OS left the placeholder up forever. These cases
 * pin the two properties that make that impossible again — the handler always resolves, and it
 * always hands the OS *something* to draw.
 */
describe("src/widget", () => {
  const t = createTestDb();

  beforeAll(() => {
    jest.resetModules();
    jest.doMock("../db/client", () => clientMock(t));
    // The real runner needs expo-sqlite's async client; the test db has already applied the
    // real migrations, so the handler's call is what matters, not the runner.
    jest.doMock("../db/migrate", () => ({ ensureMigrations }));
    jest.doMock("../src/reportError", () => ({ reportError }));
    // The pivot is explicit, long before any session below: a sleeping flame reads the same
    // whatever the real clock says.
    jest.doMock("../constants/flame", () => ({
      ...jest.requireActual("../constants/flame"),
      FLAME_PIVOT: new Date(2000, 0, 1),
    }));
    jest.doMock("react-native-android-widget", () => ({
      FlexWidget: renderNothing,
      TextWidget: renderNothing,
      SvgWidget: renderNothing,
      requestWidgetUpdate: jest.fn().mockResolvedValue(undefined),
    }));
    // The real `expo-localization`, so the widget resolves its language through the same
    // `resolveAppLanguage` the app uses instead of a test-local reimplementation of the rule.
    jest.doMock("expo-localization", () => ({ getLocales: () => deviceLocales }));
    // The headless task must never load the locale files: that is why its strings are in the
    // code (the `ponytail:` note in src/widget.tsx). Any module on its import path that reads
    // them (`src/i18n/copy.ts`, `i18n.ts`) would bring all of them in without a word.
    jest.doMock("../locales/en.json", () => {
      throw new Error("the widget task loaded a locale file");
    });
  });

  afterAll(() => {
    t.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    ensureMigrations.mockResolvedValue(undefined);
    deviceLocales = [{ languageCode: "en", languageTag: "en-US" }];
    t.db.delete(completedQuest).run();
    t.db.delete(userPreferences).run();
  });

  function widget() {
    return require("../src/widget") as typeof import("../src/widget");
  }

  function taskProps(widgetName: "Flame" | "Weekly") {
    const renderWidget = jest.fn();
    const props = {
      widgetAction: "WIDGET_UPDATE",
      widgetInfo: { widgetName, widgetId: 1, width: 110, height: 110 },
      renderWidget,
    } as unknown as WidgetTaskHandlerProps;
    return { props, renderWidget };
  }

  /** The language on the element the handler actually gave the OS to draw. */
  function renderedLang(renderWidget: jest.Mock) {
    const element = renderWidget.mock.calls[0][0] as { props: { lang: string } };
    return element.props.lang;
  }

  test("Flame renders on an empty database instead of rejecting", async () => {
    const { props, renderWidget } = taskProps("Flame");

    await expect(widget().widgetTaskHandler(props)).resolves.toBeUndefined();

    expect(ensureMigrations).toHaveBeenCalled();
    expect(renderWidget).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
  });

  test("Weekly renders on an empty database instead of rejecting", async () => {
    const { props, renderWidget } = taskProps("Weekly");

    await expect(widget().widgetTaskHandler(props)).resolves.toBeUndefined();

    expect(renderWidget).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
  });

  /**
   * The widget used to read the *stored* language and default a `null` to French, while the app
   * read the device. On an English phone a fresh install showed FLAMME / jours next to an English
   * app until the hero opened Settings and tapped Language once (F-Droid MR !45076, finding 4).
   * These assert the resolved language on the element the OS is handed, not that a frame appeared.
   */
  test.each(["Flame", "Weekly"] as const)(
    "%s speaks the device's language when the hero never chose one",
    async (name) => {
      const { props, renderWidget } = taskProps(name);

      await widget().widgetTaskHandler(props);

      expect(renderedLang(renderWidget)).toBe("en");
    },
  );

  test("a stored choice still beats the device", async () => {
    t.db.insert(userPreferences).values({ key: "language", value: "fr" }).run();
    const { props, renderWidget } = taskProps("Flame");

    await widget().widgetTaskHandler(props);

    expect(renderedLang(renderWidget)).toBe("fr");
  });

  /**
   * A launcher that has not filled the widget's options bundle yet reports 0 for both sides —
   * `RNWidgetUtil.getWidgetSizeInDp` reads it with `getInt(key, 0)`. The weekly bar was
   * `size.width - 48` with no floor, so that cell handed Android a negative LayoutParams width,
   * which is neither MATCH_PARENT nor WRAP_CONTENT: the progress bar simply disappeared.
   */
  test("the weekly bar keeps a positive width on a cell the launcher has not measured", () => {
    expect(widget().weeklyBarWidth({ width: 0, height: 0 }, 1)).toBeGreaterThan(0);
    // And a real cell is still driven by the cell, not by the floor.
    expect(widget().weeklyBarWidth({ width: 110, height: 110 }, 1)).toBe(62);
    expect(widget().weeklyBarWidth({ width: 400, height: 200 }, 2)).toBe(280);
  });

  test("a failing migration still resolves and still draws a fallback", async () => {
    ensureMigrations.mockRejectedValueOnce(new Error("database is on fire"));
    const { props, renderWidget } = taskProps("Flame");

    await expect(widget().widgetTaskHandler(props)).resolves.toBeUndefined();

    // The failure is reported, and the OS still gets a frame — never the blank placeholder.
    expect(reportError).toHaveBeenCalledWith("widget.task", expect.any(Error));
    expect(renderWidget).toHaveBeenCalledTimes(1);
    // And it speaks the device's language. The error path hardcoded "fr" long after the happy
    // path was fixed, precisely because this test asserted that a frame appeared and not what
    // was in it.
    expect(renderedLang(renderWidget)).toBe("en");
  });

  test("the fallback follows the device too, not a hardcoded locale", async () => {
    deviceLocales = [{ languageCode: "fr", languageTag: "fr-FR" }];
    ensureMigrations.mockRejectedValueOnce(new Error("database is on fire"));
    const { props, renderWidget } = taskProps("Weekly");

    await widget().widgetTaskHandler(props);

    expect(renderedLang(renderWidget)).toBe("fr");
  });
  /** Every text the element draws, by running its component the way the OS bridge would. */
  function textsOf(renderWidget: jest.Mock): string[] {
    const element = renderWidget.mock.calls[0][0] as {
      type: (p: object) => unknown;
      props: object;
    };
    const texts: string[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === "object" && "props" in node) {
        const p = (node as { props: { text?: string; children?: unknown } }).props;
        if (p.text) texts.push(p.text);
        walk(p.children);
      }
    };
    walk(element.type(element.props));
    return texts;
  }

  async function addSession(daysAgo: number) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setHours(12, 0, 0, 0);
    await t.db.insert(completedQuest).values({
      questId: 1,
      performedAt: date,
      durationSeconds: 1800,
      userLevel: "medium",
      xpEarned: 100,
    });
  }

  test("a sleeping flame shows its count with 'banked' under it, not 'days'", async () => {
    // The quota met 40 and 39 days ago, nothing since: out, with 12 lit days asleep.
    await addSession(40);
    await addSession(39);
    // The day's memo still holds the empty database the earlier tests read.
    (require("../db/streaks") as typeof import("../db/streaks")).invalidateStreakInfo();
    const { props, renderWidget } = taskProps("Flame");

    await widget().widgetTaskHandler(props);

    const texts = textsOf(renderWidget);
    expect(texts).toContain("12");
    expect(texts).toContain("banked");
    expect(texts).not.toContain("days");
  });

  describe("the three-state flame cell, never a verdict", () => {
    const cell = (current: number, dormant: number, litDays: number) =>
      widget().flameCell({ current, dormant }, litDays);

    test("lit from the first tier: the live count, in days", () => {
      expect(cell(3, 0, 40)).toMatchObject({ streak: 3, unit: "days", flameLevel: 1 });
      expect(cell(23, 0, 40)).toMatchObject({ streak: 23, unit: "days", flameLevel: 3 });
    });

    test("banked: the sleeping count wins, under its own label", () => {
      expect(cell(0, 45, 128)).toMatchObject({ streak: 45, unit: "dormant", flameLevel: 0 });
    });

    test("one or two days lit is below a tier: banked, on the live count", () => {
      expect(cell(1, 0, 9)).toMatchObject({ streak: 1, unit: "dormant", flameLevel: 0 });
      expect(cell(2, 0, 9)).toMatchObject({ streak: 2, unit: "dormant" });
    });

    test("a wiped count with lit days behind it says the total", () => {
      expect(cell(0, 0, 128)).toMatchObject({ streak: 128, unit: "total" });
    });

    test("before the first lit day the fire is banked, with no figure and no dash", async () => {
      expect(cell(0, 0, 0)).toMatchObject({ streak: null, unit: "dormant", flameLevel: 0 });
      (require("../db/streaks") as typeof import("../db/streaks")).invalidateStreakInfo();
      const { props, renderWidget } = taskProps("Flame");
      await widget().widgetTaskHandler(props);
      expect(textsOf(renderWidget).join("")).not.toMatch(/\d/);
      expect(textsOf(renderWidget)).toContain("banked");
    });

    test("the total's unit agrees with its number in each language", () => {
      const { widgetUnit } = widget();
      expect(widgetUnit("en", "total", 1)).toBe("day in all");
      expect(widgetUnit("en", "total", 128)).toBe("days in all");
      expect(widgetUnit("fr", "total", 128)).toBe("jours en tout");
    });
  });

  test("a wiped count with lit days behind it reaches the widget as the total", async () => {
    // Two sessions long past, the count wiped after 56 days: current 0, dormant 0, litDays > 0.
    await addSession(200);
    await addSession(199);
    (require("../db/streaks") as typeof import("../db/streaks")).invalidateStreakInfo();
    const { props, renderWidget } = taskProps("Flame");

    await widget().widgetTaskHandler(props);

    const texts = textsOf(renderWidget);
    expect(texts.some((x) => /^\d+$/.test(x))).toBe(true);
    expect(texts).toContain("days in all");
  });

  /** Every node's props the element draws, by running its component the way the OS bridge would. */
  function propsOf(renderWidget: jest.Mock, override: object = {}): Record<string, unknown>[] {
    const element = renderWidget.mock.calls[0][0] as {
      type: (p: object) => unknown;
      props: object;
    };
    const all: Record<string, unknown>[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === "object" && "props" in node) {
        const p = (node as { props: Record<string, unknown> }).props;
        all.push(p);
        walk(p.children);
      }
    };
    walk(element.type({ ...element.props, ...override }));
    return all;
  }

  describe("glyphs, not emoji", () => {
    const emoji = /\p{Extended_Pictographic}/u;

    test.each(["Flame", "Weekly"] as const)("%s draws no emoji and an SVG glyph", async (name) => {
      await addSession(1);
      (require("../db/streaks") as typeof import("../db/streaks")).invalidateStreakInfo();
      const { props, renderWidget } = taskProps(name);
      await widget().widgetTaskHandler(props);

      const nodes = propsOf(renderWidget, name === "Weekly" ? { done: 1, quota: 3 } : {});
      expect(
        nodes
          .filter((n) => typeof n.text === "string")
          .map((n) => n.text)
          .join(" "),
      ).not.toMatch(emoji);
      expect(nodes.some((n) => typeof n.svg === "string" && n.svg.includes("<path"))).toBe(true);
    });

    test("the flame glyph is braise when lit, muted when banked, ember when unfed in the evening", () => {
      const { flameCell } = widget();
      const noon = new Date(2026, 11, 5, 12, 0);
      const night = new Date(2026, 11, 5, 21, 0);
      const fed = { current: 12, dormant: 0, lastWorkoutDate: "2026-12-05" };
      const unfed = { current: 12, dormant: 0, lastWorkoutDate: "2026-12-04" };
      expect(flameCell(unfed, 0, noon).glyph).toBe("lit");
      expect(flameCell(unfed, 0, new Date(2026, 11, 5, 19, 59)).glyph).toBe("lit");
      expect(flameCell(unfed, 0, night).glyph).toBe("ember");
      expect(flameCell(fed, 0, night).glyph).toBe("lit");
      // A pause is a promise of no pressure: no dimming on a paused day.
      const pause = [{ from: "2026-12-04", until: "2026-12-10" }];
      expect(flameCell(unfed, 0, night, pause).glyph).toBe("lit");
      expect(flameCell(unfed, 0, night, [{ from: "2026-11-01", until: "2026-12-05" }]).glyph).toBe(
        "ember",
      );
      // A banked flame is already out: nothing to dim.
      expect(flameCell({ current: 0, dormant: 40 }, 0, night).glyph).toBe("out");
    });

    test("the glyph's fill follows its state", async () => {
      const { props, renderWidget } = taskProps("Flame");
      await widget().widgetTaskHandler(props);
      const fill = (glyph: string) => {
        const svg = propsOf(renderWidget, { glyph }).find((n) => typeof n.svg === "string")?.svg;
        return String(svg);
      };
      expect(fill("lit")).toContain(`fill="${rawColors.primaryText}"`);
      expect(fill("ember")).toContain(`fill="${rawColors.isoFlamme}"`);
      expect(fill("out")).toContain(`fill="${rawColors.muted}"`);
    });

    test("level dots are ember, the last lit one at its heart", async () => {
      const { props, renderWidget } = taskProps("Flame");
      await widget().widgetTaskHandler(props);
      const dots = propsOf(renderWidget, { flameLevel: 3 })
        .map((n) => n.style as { backgroundColor?: string; width?: number } | undefined)
        .filter((st) => st?.backgroundColor && st.width === 8)
        .map((st) => st?.backgroundColor);
      expect(dots).toEqual([
        rawColors.isoFlamme,
        rawColors.isoFlamme,
        rawColors.isoFlammeCoeur,
        rawColors.muted,
        rawColors.muted,
      ]);
    });
  });

  describe("the weekly bar", () => {
    async function weekly(done: number, quota: number) {
      const { props, renderWidget } = taskProps("Weekly");
      await widget().widgetTaskHandler(props);
      return propsOf(renderWidget, { done, quota });
    }

    test("one segment per sworn session, the done ones gold, on a gold800 track", async () => {
      const nodes = await weekly(1, 3);
      const track = nodes.find(
        (n) => (n.style as { backgroundColor?: string }).backgroundColor === rawColors.gold800,
      );
      const segments =
        (track?.children as { props: { style: { backgroundColor?: string } } }[]) ?? [];
      expect(segments.map((x) => x.props.style.backgroundColor)).toEqual([
        rawColors.resourceGold,
        undefined,
        undefined,
      ]);
    });

    test("the count turns gold only once the quota is met", async () => {
      const color = (nodes: Record<string, unknown>[], text: string) =>
        (nodes.find((n) => n.text === text)?.style as { color: string } | undefined)?.color;
      expect(color(await weekly(2, 3), "2/3")).toBe(rawColors.text);
      expect(color(await weekly(3, 3), "3/3")).toBe(rawColors.resourceGold);
    });
  });

  describe("tap and screen reader", () => {
    test("each widget opens its own screen, by deep link", async () => {
      for (const [name, uri] of [
        ["Flame", "bati:///journal"],
        ["Weekly", "bati:///oath"],
      ] as const) {
        const { props, renderWidget } = taskProps(name);
        await widget().widgetTaskHandler(props);
        const root = propsOf(renderWidget)[0];
        expect(root).toMatchObject({ clickAction: "OPEN_URI", clickActionData: { uri } });
      }
    });

    test("the root reads aloud in the widget's own language", async () => {
      const label = async (name: "Flame" | "Weekly", lang: string, extra: object) => {
        const { props, renderWidget } = taskProps(name);
        await widget().widgetTaskHandler(props);
        return propsOf(renderWidget, { lang, ...extra })[0]?.accessibilityLabel;
      };
      expect(await label("Flame", "en", { streak: 12, unit: "days" })).toBe("Flame, 12 days");
      expect(await label("Flame", "fr", { streak: 12, unit: "days" })).toBe("Flamme, 12 jours");
      expect(await label("Flame", "ru", { streak: 2, unit: "days" })).toBe("Пламя, 2 дня");
      expect(await label("Weekly", "es", { done: 2, quota: 3 })).toBe("Semana, 2/3 sesiones");
    });
  });

  test("the unit under the number agrees with it, in each language's own plural rule", () => {
    const { widgetUnit } = widget();
    // French counts 0 and 1 as singular, English only 1.
    expect(widgetUnit("fr", "days", 0)).toBe("jour");
    expect(widgetUnit("fr", "days", 1)).toBe("jour");
    expect(widgetUnit("fr", "days", 2)).toBe("jours");
    expect(widgetUnit("en", "days", 0)).toBe("days");
    expect(widgetUnit("en", "days", 1)).toBe("day");
    expect(widgetUnit("de", "days", 1)).toBe("Tag");
    expect(widgetUnit("es", "days", 1)).toBe("día");
    // Russian has three: 1 and 21 день, 2 to 4 дня, the rest and the teens дней.
    expect(widgetUnit("ru", "days", 1)).toBe("день");
    expect(widgetUnit("ru", "days", 3)).toBe("дня");
    expect(widgetUnit("ru", "days", 11)).toBe("дней");
    expect(widgetUnit("ru", "days", 21)).toBe("день");
    expect(widgetUnit("ru", "days", null)).toBe("дней");
    expect(widgetUnit("fr", "sessions", 1)).toBe("séance");
    expect(widgetUnit("en", "sessions", 1)).toBe("session");
    expect(widgetUnit("de", "sessions", 1)).toBe("Einheit");
    expect(widgetUnit("es", "sessions", 1)).toBe("sesión");
    // No reading (the error fallback) keeps the plural.
    expect(widgetUnit("fr", "days", null)).toBe("jours");
  });

  // "1/3" reads as "one of three sessions": the unit is the quota's, not the count's.
  test("the weekly unit agrees with the quota, so 1/3 is never '1/3 session'", async () => {
    const { props, renderWidget } = taskProps("Weekly");
    await widget().widgetTaskHandler(props);
    const element = renderWidget.mock.calls[0][0] as {
      type: (p: object) => unknown;
      props: object;
    };
    const texts: string[] = [];
    const walk = (node: unknown) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === "object" && "props" in node) {
        const p = (node as { props: { text?: string; children?: unknown } }).props;
        if (p.text) texts.push(p.text);
        walk(p.children);
      }
    };
    walk(element.type({ ...element.props, done: 1, quota: 3, lang: "en" }));
    expect(texts).toContain("sessions");
    texts.length = 0;
    walk(element.type({ ...element.props, done: 0, quota: 1, lang: "en" }));
    expect(texts).toContain("session");
  });

  // Hermes ships Intl.Collator, DateTimeFormat and NumberFormat, and no PluralRules: a call to it
  // throws in the headless task and the widget stays a placeholder.
  test("the unit agrees without Intl.PluralRules, which Hermes does not have", () => {
    const { widgetUnit } = widget();
    const real = Intl.PluralRules;
    Reflect.deleteProperty(Intl, "PluralRules");
    try {
      expect(widgetUnit("fr", "days", 0)).toBe("jour");
      expect(widgetUnit("en", "days", 0)).toBe("days");
      expect(widgetUnit("de", "sessions", 1)).toBe("Einheit");
    } finally {
      Object.defineProperty(Intl, "PluralRules", {
        value: real,
        configurable: true,
        writable: true,
      });
    }
  });
});
