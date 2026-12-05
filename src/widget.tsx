"use no memo";

import { Platform } from "react-native";
import {
  FlexWidget,
  requestWidgetUpdate,
  SvgWidget,
  TextWidget,
  type WidgetTaskHandlerProps,
} from "react-native-android-widget";
import { isPausedOn, type PausePeriod } from "@/constants/pause";
import { rawColors } from "@/constants/rawColors";
import { dayKey } from "@/db/dates";
import { ensureMigrations } from "@/db/migrate";
import { preferences } from "@/db/preferences";
import {
  type FlameChip,
  type FlameLevel,
  flameChip,
  getFlameDetail,
  getFlameLevel,
  getPausePeriods,
  getStreakInfo,
  getWeeklyProgress,
} from "@/db/streaks";
import { formatCount } from "@/db/targets";
import {
  type AppLanguage,
  getDevicePreferredAppLanguage,
  type Localized,
  resolveAppLanguage,
} from "@/src/i18n/deviceLanguage";
import { type PluralCategory, pluralCategory } from "@/src/i18n/pluralRules";
import { reportError } from "./reportError";
import { flameGlyph, swordsGlyph } from "./widgetGlyphs";

// These used to be literals, because importing tamagui.config into a headless task drags in
// font loading and platform branches. constants/rawColors.ts is a plain object with type-only
// imports, so it costs nothing at runtime and the widget shares the app's palette for real.
const GOLD_COLOR = rawColors.resourceGold;
const GOLD_TRACK_COLOR = rawColors.gold800;
const DIM_COLOR = rawColors.muted;
const TEXT_COLOR = rawColors.text;
const SUBTLE_COLOR = rawColors.textSecondary;
// One warm light on ink: the braise is the action (a lit flame), gold is what was earned.
const BRAISE_COLOR = rawColors.primaryText;
const EMBER_COLOR = rawColors.isoFlamme;
const EMBER_HEART_COLOR = rawColors.isoFlammeCoeur;

// The file names the plugin copies from @expo-google-fonts/noto-sans (app.json, `fonts`), minus
// the extension: the library finds the asset by that prefix. The app's body face, never the
// serif: the widget has no title and no figure in Alegreya (DESIGN.md, type rules).
const FONT_REGULAR = "NotoSans_400Regular";
const FONT_BOLD = "NotoSans_700Bold";

/** From this local hour, a flame not yet fed today burns lower: no text, nothing to read. */
const EVENING_HOUR = 20;

// Same frame the app draws around its screens: a surface fading into the void, held by the
// hairline border — not a flat dark slab.
const ROOT_STYLE = {
  height: "match_parent",
  width: "match_parent",
  alignItems: "center",
  justifyContent: "center",
  backgroundGradient: {
    from: rawColors.surface2,
    to: rawColors.bgDark,
    orientation: "TOP_BOTTOM",
  },
  borderWidth: 1,
  borderColor: rawColors.borderStrong,
  borderRadius: 16,
} as const;

/**
 * The launcher decides the cell, not us: a 2×2 grid hands ~110dp, while Bliss on /e/OS gives
 * its widget panel the full screen width and a tall cell — fixed sizes drown in one and would
 * overflow the other. Everything below scales from the cell's short side instead.
 */
type CellSize = { width: number; height: number };

function scaleFor(size: CellSize): number {
  const ref = Math.min(size.width, size.height);
  return Math.min(Math.max(ref / 110, 1), 2.4);
}

const titleStyle = (k: number) =>
  ({
    fontSize: 11 * k,
    letterSpacing: 2,
    fontFamily: FONT_BOLD,
    color: SUBTLE_COLOR,
  }) as const;
const unitStyle = (k: number) =>
  ({ fontSize: 11 * k, fontFamily: FONT_REGULAR, color: SUBTLE_COLOR }) as const;
const numberStyle = (k: number, color: `#${string}` = TEXT_COLOR) =>
  ({ fontSize: 26 * k, fontFamily: FONT_BOLD, color }) as const;
const glyphSize = (k: number) => 22 * k;

// ponytail: two labels per widget, hardcoded next to their one consumer instead of wired
// through i18next (whose init drags the whole app's locale files into the headless task).
// Typed on every app language, so a new one is a compile error here rather than a blank widget.
// Ceiling: these strings appearing anywhere else — then move them to locales/.
// `few` and `many` for a language that has them: the rule picks, and `other` stands in.
type Unit = { one: string; other: string } & Partial<Record<PluralCategory, string>>;
// `dormant` ("the fire is banked") is one plain label, not a plural: it sits under the count of a sleeping flame, and
// each word is short enough for a 110 dp cell.
type WidgetStrings = {
  flame: string;
  /** The widget's name for a screen reader: the label above, in a case it will not spell out. */
  flameName: string;
  weekName: string;
  days: Unit;
  dormant: string;
  /** Under the total of lit days, shown only when nothing is lit or banked. */
  total: Unit;
  week: string;
  sessions: Unit;
};
const STRINGS: Localized<WidgetStrings> = {
  fr: {
    flame: "FLAMME",
    flameName: "Flamme",
    weekName: "Semaine",
    days: { one: "jour", other: "jours" },
    dormant: "couve",
    total: { one: "jour en tout", other: "jours en tout" },
    week: "SEMAINE",
    sessions: { one: "séance", other: "séances" },
  },
  en: {
    flame: "FLAME",
    flameName: "Flame",
    weekName: "Week",
    days: { one: "day", other: "days" },
    dormant: "banked",
    total: { one: "day in all", other: "days in all" },
    week: "WEEK",
    sessions: { one: "session", other: "sessions" },
  },
  de: {
    flame: "FLAMME",
    flameName: "Flamme",
    weekName: "Woche",
    days: { one: "Tag", other: "Tage" },
    dormant: "glimmt",
    total: { one: "Tag gesamt", other: "Tage gesamt" },
    week: "WOCHE",
    sessions: { one: "Einheit", other: "Einheiten" },
  },
  es: {
    flame: "LLAMA",
    flameName: "Llama",
    weekName: "Semana",
    days: { one: "día", other: "días" },
    dormant: "en brasas",
    total: { one: "día en total", other: "días en total" },
    week: "SEMANA",
    sessions: { one: "sesión", other: "sesiones" },
  },
  ru: {
    flame: "ПЛАМЯ",
    flameName: "Пламя",
    weekName: "Неделя",
    days: { one: "день", few: "дня", many: "дней", other: "дней" },
    dormant: "тлеет",
    total: { one: "день всего", few: "дня всего", many: "дней всего", other: "дня всего" },
    week: "НЕДЕЛЯ",
    sessions: { one: "тренировка", few: "тренировки", many: "тренировок", other: "тренировок" },
  },
  zh: {
    flame: "火焰",
    flameName: "火焰",
    weekName: "本周",
    dormant: "余烬",
    days: { one: "天", other: "天" },
    total: { one: "天累计", other: "天累计" },
    week: "本周",
    sessions: { one: "次", other: "次" },
  },
};
type Lang = AppLanguage;

/**
 * The unit under a number, agreed with it by the language's own plural rule (French counts 0 as
 * singular, English does not). No reading, the error fallback, keeps the plural. Written out
 * rather than `Intl.PluralRules`: Hermes has no PluralRules, and the call threw in the headless
 * task. The counts here are whole and never negative, which is all these rules need.
 */
export function widgetUnit(
  lang: Lang,
  unit: "days" | "sessions" | "dormant" | "total",
  count: number | null,
): string {
  if (unit === "dormant") return STRINGS[lang].dormant;
  const forms = STRINGS[lang][unit];
  return forms[pluralCategory(lang, count)] ?? forms.other;
}

/** The app's own stored language, resolved by the same rule the app itself uses. */
async function getLang(): Promise<Lang> {
  const [stored, chosenOn] = await Promise.all([
    preferences.getLanguage(),
    preferences.getLanguageChosenOn(),
  ]);
  return resolveAppLanguage(stored, chosenOn);
}

// A `null` value is the error fallback: the branded surface with an em dash beats the blank
// rn_widget placeholder the OS shows when the task handler's promise rejects, and the next
// update tick self-heals.

/**
 * What the flame cell shows, from the same chip rule as the Journal. The level dots stay on
 * `current`, which is 0 while the flame is banked: they are lit or they are not. One function for
 * both render sites, so the headless task and the update poke cannot disagree.
 *
 * The glyph is braise while the flame is lit, muted when it is banked or wiped. From 20:00 local
 * time, a lit flame the hero has not fed today drops to the ember tone: `now` is a parameter so
 * the hour is testable. `lastWorkoutDate` is the cached local day of the last session.
 */
export function flameCell(
  {
    current,
    dormant,
    lastWorkoutDate = null,
  }: { current: number; dormant: number; lastWorkoutDate?: string | null },
  litDays: number,
  now: Date = new Date(),
  pauses: readonly PausePeriod[] = [],
) {
  const chip: FlameChip = flameChip({ current, dormant, litDays });
  // A pause is a promise of no pressure: the flame never dims on a paused day.
  const unfedTonight =
    now.getHours() >= EVENING_HOUR &&
    lastWorkoutDate !== dayKey(now) &&
    !isPausedOn(pauses, dayKey(now));
  return {
    streak: chip.count,
    flameLevel: getFlameLevel(current),
    glyph: (chip.kind !== "lit" ? "out" : unfedTonight ? "ember" : "lit") as GlyphState,
    unit:
      chip.kind === "lit"
        ? ("days" as const)
        : chip.kind === "banked"
          ? ("dormant" as const)
          : ("total" as const),
  };
}

type GlyphState = "lit" | "ember" | "out";
const GLYPH_COLORS: Record<GlyphState, string> = {
  lit: BRAISE_COLOR,
  ember: EMBER_COLOR,
  out: DIM_COLOR,
};

/** The lit-day total is only read when nothing else is left to say: one journal read, not two. */
async function readFlameCell(now = new Date()) {
  const [info, pauses] = await Promise.all([getStreakInfo(), getPausePeriods()]);
  const quiet = info.dormant === 0 && info.current === 0;
  return flameCell(info, quiet ? (await getFlameDetail()).litDays : 0, now, pauses);
}

// Drawn by a headless Android task, never mounted in the React tree, so Fast Refresh has
// nothing to refresh here — the render sites below are the only consumers.
// biome-ignore lint/style/useComponentExportOnlyModules: headless widget task, not a screen
function FlameWidget({
  streak,
  flameLevel,
  glyph = "out",
  unit = "days",
  lang,
  size,
}: {
  streak: number | null;
  flameLevel: FlameLevel;
  glyph?: GlyphState;
  unit?: "days" | "dormant" | "total";
  lang: Lang;
  size: CellSize;
}) {
  const s = STRINGS[lang];
  const k = scaleFor(size);
  // A banked flame with no figure yet is the glyph alone; a dash is the error fallback.
  const figure = streak === null ? (unit === "dormant" ? "" : "–") : formatCount(lang, streak);
  const unitText = widgetUnit(lang, unit, streak);
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: "bati:///journal" }}
      accessibilityLabel={[`${s.flameName},`, figure, unitText].filter(Boolean).join(" ")}
      style={ROOT_STYLE}
    >
      <TextWidget text={s.flame} style={titleStyle(k)} />
      {/* The same separator the app writes: a widget saying "1822" beside a Journal saying
          "1,822 days lit" is the widget having its own idea of how a number is written, which is
          how it came to have its own idea of which language it spoke (F-Droid MR !45076). */}
      <FlexWidget
        style={{
          flexDirection: "row",
          alignItems: "center",
          flexGap: 4 * k,
          marginTop: 2 * k,
        }}
      >
        <SvgWidget
          svg={flameGlyph(GLYPH_COLORS[glyph])}
          style={{ width: glyphSize(k), height: glyphSize(k) }}
        />
        {figure ? <TextWidget text={figure} style={numberStyle(k)} /> : null}
      </FlexWidget>
      <TextWidget text={unitText} style={unitStyle(k)} />
      <FlexWidget style={{ flexDirection: "row", flexGap: 4 * k, marginTop: 8 * k }}>
        {([0, 1, 2, 3, 4] as const).map((i) => (
          <FlexWidget
            key={i}
            style={{
              width: 8 * k,
              height: 8 * k,
              borderRadius: 4 * k,
              // Lit dots in the flame's ember, the last one lit at its heart.
              backgroundColor:
                i >= flameLevel
                  ? DIM_COLOR
                  : i === flameLevel - 1
                    ? EMBER_HEART_COLOR
                    : EMBER_COLOR,
            }}
          />
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

/**
 * A bar spanning a full-width panel cell reads as a divider, not a gauge — cap it. The floor
 * matters more: a launcher that has not filled the widget's options bundle yet reports a size of
 * 0 (`getAppWidgetOptions().getInt(key, 0)` in the library's RNWidgetUtil), which made this
 * `-48`, and a negative is neither MATCH_PARENT nor WRAP_CONTENT — the bar vanished. Exported for
 * the test; the widget declares `minWidth: 110dp`, so a real cell never lands under the floor.
 */
export function weeklyBarWidth(size: CellSize, k: number): number {
  return Math.round(Math.max(Math.min(size.width - 48, 140 * k), 60));
}

// biome-ignore lint/style/useComponentExportOnlyModules: headless widget task, not a screen
function WeeklyWidget({
  done,
  quota,
  lang,
  size,
}: {
  done: number | null;
  quota: number | null;
  lang: Lang;
  size: CellSize;
}) {
  const s = STRINGS[lang];
  const k = scaleFor(size);
  const known = done !== null && quota !== null;
  // The sworn quota reached is the week's small victory: the count pays out in gold.
  const met = known && quota > 0 && done >= quota;
  const barWidth = weeklyBarWidth(size, k);
  const unitText = widgetUnit(lang, "sessions", quota);
  const figure = known ? `${done}/${quota}` : "–/–";
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: "bati:///oath" }}
      accessibilityLabel={`${s.weekName}, ${figure} ${unitText}`}
      style={ROOT_STYLE}
    >
      <TextWidget text={s.week} style={titleStyle(k)} />
      <FlexWidget
        style={{
          flexDirection: "row",
          alignItems: "center",
          flexGap: 4 * k,
          marginTop: 2 * k,
        }}
      >
        {known ? (
          <SvgWidget
            svg={swordsGlyph(TEXT_COLOR)}
            style={{ width: glyphSize(k), height: glyphSize(k) }}
          />
        ) : null}
        <TextWidget text={figure} style={numberStyle(k, met ? GOLD_COLOR : TEXT_COLOR)} />
      </FlexWidget>
      {/* "1/3" reads as one of three sessions: the unit agrees with the quota. */}
      <TextWidget text={unitText} style={unitStyle(k)} />
      {/* One segment per sworn session on a dark-gold track; each session done fills one. */}
      <FlexWidget
        style={{
          flexDirection: "row",
          flexGap: 2 * k,
          width: barWidth,
          height: 8 * k,
          borderRadius: 4 * k,
          marginTop: 8 * k,
          backgroundColor: GOLD_TRACK_COLOR,
        }}
      >
        {Array.from({ length: known ? quota : 0 }, (_, i) => (
          <FlexWidget
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length segments, never reordered
            key={i}
            style={{
              flex: 1,
              height: "match_parent",
              borderRadius: 4 * k,
              ...(i < (done ?? 0) ? { backgroundColor: GOLD_COLOR } : {}),
            }}
          />
        ))}
      </FlexWidget>
    </FlexWidget>
  );
}

async function renderFlame(renderWidget: WidgetTaskHandlerProps["renderWidget"], size: CellSize) {
  const [cell, lang] = await Promise.all([readFlameCell(), getLang()]);
  renderWidget(<FlameWidget {...cell} lang={lang} size={size} />);
}

async function renderWeekly(renderWidget: WidgetTaskHandlerProps["renderWidget"], size: CellSize) {
  const [{ done, quota }, lang] = await Promise.all([getWeeklyProgress(), getLang()]);
  renderWidget(<WeeklyWidget done={done} quota={quota} lang={lang} size={size} />);
}

/** Registered once from the custom entry point (index.ts). Handles every widget lifecycle event. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetAction, widgetInfo, renderWidget } = props;
  if (
    widgetAction !== "WIDGET_ADDED" &&
    widgetAction !== "WIDGET_UPDATE" &&
    widgetAction !== "WIDGET_RESIZED"
  ) {
    return;
  }

  try {
    // The headless task can run before the app has ever opened (widget added on a fresh
    // install, or an OS tick after an update ships a schema bump). Nothing else runs
    // migrations on this path — without this line the first query throws and the widget
    // stays on the blank placeholder forever.
    await ensureMigrations();
    if (widgetInfo.widgetName === "Weekly") {
      await renderWeekly(renderWidget, widgetInfo);
    } else {
      await renderFlame(renderWidget, widgetInfo);
    }
  } catch (e) {
    reportError("widget.task", e);
    // The database is broken enough that the *stored* language is unreachable — but the device's
    // is not: `getDevicePreferredAppLanguage()` reads expo-localization, not SQLite. This used to
    // hardcode "fr" on that reasoning, which drew FLAMME on an English phone every time the widget
    // errored. Same rule as the happy path, minus the half that needs the DB.
    const lang = getDevicePreferredAppLanguage();
    renderWidget(
      widgetInfo.widgetName === "Weekly" ? (
        <WeeklyWidget done={null} quota={null} lang={lang} size={widgetInfo} />
      ) : (
        <FlameWidget streak={null} flameLevel={0} lang={lang} size={widgetInfo} />
      ),
    );
  }
}

/**
 * Poke both widgets to redraw now, instead of waiting for the OS's 30-minute
 * `updatePeriodMillis` tick. Call after anything that can move the streak or the weekly count —
 * a saved session, an oath sworn or broken, a cold start. Android-only and best-effort: callers
 * fire it and report a failure, they never wait on it.
 */
export async function requestWidgetsUpdate(): Promise<void> {
  if (Platform.OS !== "android") return;
  const [cell, weekly, lang] = await Promise.all([readFlameCell(), getWeeklyProgress(), getLang()]);
  await Promise.all([
    requestWidgetUpdate({
      widgetName: "Flame",
      renderWidget: (info) => <FlameWidget {...cell} lang={lang} size={info} />,
    }),
    requestWidgetUpdate({
      widgetName: "Weekly",
      renderWidget: (info) => (
        <WeeklyWidget done={weekly.done} quota={weekly.quota} lang={lang} size={info} />
      ),
    }),
  ]);
}
