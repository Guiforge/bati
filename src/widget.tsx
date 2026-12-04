"use no memo";

import { Platform } from "react-native";
import {
  FlexWidget,
  requestWidgetUpdate,
  TextWidget,
  type WidgetTaskHandlerProps,
} from "react-native-android-widget";
import { rawColors } from "@/constants/rawColors";
import { ensureMigrations } from "@/db/migrate";
import { preferences } from "@/db/preferences";
import {
  type FlameChip,
  type FlameLevel,
  flameChip,
  getFlameDetail,
  getFlameLevel,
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

// These used to be literals, because importing tamagui.config into a headless task drags in
// font loading and platform branches. constants/rawColors.ts is a plain object with type-only
// imports, so it costs nothing at runtime and the widget shares the app's palette for real.
const FLAME_COLOR = rawColors.resourceFire;
const GOLD_COLOR = rawColors.resourceGold;
const DIM_COLOR = rawColors.muted;
const TEXT_COLOR = rawColors.text;
const SUBTLE_COLOR = rawColors.textSecondary;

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
  ({ fontSize: 11 * k, letterSpacing: 2, color: SUBTLE_COLOR }) as const;
const unitStyle = (k: number) => ({ fontSize: 11 * k, color: SUBTLE_COLOR }) as const;
const numberStyle = (k: number) =>
  ({ fontSize: 26 * k, fontWeight: "700", color: TEXT_COLOR, marginTop: 2 * k }) as const;

// ponytail: two labels per widget, hardcoded next to their one consumer instead of wired
// through i18next (whose init drags the whole app's locale files into the headless task).
// Typed on every app language, so a new one is a compile error here rather than a blank widget.
// Ceiling: these strings appearing anywhere else — then move them to locales/.
// `few` and `many` for a language that has them: the rule picks, and `other` stands in.
type Unit = { one: string; other: string } & Partial<Record<PluralCategory, string>>;
// `dormant` is one plain label, not a plural: it sits under the count of a sleeping flame, and
// each word is short enough for a 110 dp cell.
type WidgetStrings = {
  flame: string;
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
    days: { one: "jour", other: "jours" },
    dormant: "en veille",
    total: { one: "jour en tout", other: "jours en tout" },
    week: "SEMAINE",
    sessions: { one: "séance", other: "séances" },
  },
  en: {
    flame: "FLAME",
    days: { one: "day", other: "days" },
    dormant: "dormant",
    total: { one: "day in all", other: "days in all" },
    week: "WEEK",
    sessions: { one: "session", other: "sessions" },
  },
  de: {
    flame: "FLAMME",
    days: { one: "Tag", other: "Tage" },
    dormant: "in Ruhe",
    total: { one: "Tag gesamt", other: "Tage gesamt" },
    week: "WOCHE",
    sessions: { one: "Einheit", other: "Einheiten" },
  },
  es: {
    flame: "LLAMA",
    days: { one: "día", other: "días" },
    dormant: "en reposo",
    total: { one: "día en total", other: "días en total" },
    week: "SEMANA",
    sessions: { one: "sesión", other: "sesiones" },
  },
  ru: {
    flame: "ПЛАМЯ",
    days: { one: "день", few: "дня", many: "дней", other: "дней" },
    dormant: "в покое",
    total: { one: "день всего", few: "дня всего", many: "дней всего", other: "дня всего" },
    week: "НЕДЕЛЯ",
    sessions: { one: "тренировка", few: "тренировки", many: "тренировок", other: "тренировок" },
  },
  zh: {
    flame: "火焰",
    dormant: "休眠",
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
 */
export function flameCell(
  { current, dormant }: { current: number; dormant: number },
  litDays: number,
) {
  const chip: FlameChip = flameChip({ current, dormant, litDays });
  return {
    streak: chip.kind === "none" ? null : chip.count,
    flameLevel: getFlameLevel(current),
    unit:
      chip.kind === "lit"
        ? ("days" as const)
        : chip.kind === "none"
          ? null
          : chip.kind === "banked"
            ? ("dormant" as const)
            : ("total" as const),
  };
}

/** The lit-day total is only read when nothing else is left to say: one journal read, not two. */
async function readFlameCell() {
  const info = await getStreakInfo();
  const quiet = getFlameLevel(info.current) === 0 && info.dormant === 0;
  return flameCell(info, quiet ? (await getFlameDetail()).litDays : 0);
}

// Drawn by a headless Android task, never mounted in the React tree, so Fast Refresh has
// nothing to refresh here — the render sites below are the only consumers.
// biome-ignore lint/style/useComponentExportOnlyModules: headless widget task, not a screen
function FlameWidget({
  streak,
  flameLevel,
  unit = "days",
  lang,
  size,
}: {
  streak: number | null;
  flameLevel: FlameLevel;
  /** Null: nothing to say yet, the cell shows a dash and no unit. */
  unit?: "days" | "dormant" | "total" | null;
  lang: Lang;
  size: CellSize;
}) {
  const s = STRINGS[lang];
  const k = scaleFor(size);
  return (
    <FlexWidget clickAction="OPEN_APP" style={ROOT_STYLE}>
      <TextWidget text={s.flame} style={titleStyle(k)} />
      {/* The same separator the app writes: a widget saying "1822" beside a Journal saying
          "1,822 days lit" is the widget having its own idea of how a number is written, which is
          how it came to have its own idea of which language it spoke (F-Droid MR !45076). */}
      <TextWidget
        text={`🔥 ${streak === null ? "–" : formatCount(lang, streak)}`}
        style={numberStyle(k)}
      />
      <TextWidget text={unit === null ? "" : widgetUnit(lang, unit, streak)} style={unitStyle(k)} />
      <FlexWidget style={{ flexDirection: "row", flexGap: 4 * k, marginTop: 8 * k }}>
        {([0, 1, 2, 3, 4] as const).map((i) => (
          <FlexWidget
            key={i}
            style={{
              width: 8 * k,
              height: 8 * k,
              borderRadius: 4 * k,
              backgroundColor: i < flameLevel ? FLAME_COLOR : DIM_COLOR,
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
  const filled = done === null || quota === null ? 0 : Math.min(done, quota);
  const rest = done === null || quota === null ? 1 : Math.max(quota - done, 0);
  // The sworn quota reached is the week's small victory — it pays out in gold.
  const doneColor = filled > 0 && rest === 0 ? GOLD_COLOR : FLAME_COLOR;
  const barWidth = weeklyBarWidth(size, k);
  return (
    <FlexWidget clickAction="OPEN_APP" style={ROOT_STYLE}>
      <TextWidget text={s.week} style={titleStyle(k)} />
      <TextWidget
        text={done === null || quota === null ? "–/–" : `⚔️ ${done}/${quota}`}
        style={numberStyle(k)}
      />
      {/* "1/3" reads as one of three sessions: the unit agrees with the quota. */}
      <TextWidget text={widgetUnit(lang, "sessions", quota)} style={unitStyle(k)} />
      <FlexWidget
        style={{
          flexDirection: "row",
          width: barWidth,
          height: 8 * k,
          borderRadius: 4 * k,
          marginTop: 8 * k,
          backgroundColor: DIM_COLOR,
        }}
      >
        <FlexWidget
          style={{
            flex: filled,
            height: "match_parent",
            borderRadius: 4 * k,
            backgroundColor: doneColor,
          }}
        />
        <FlexWidget style={{ flex: rest, height: "match_parent" }} />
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
