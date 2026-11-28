// Scene to PNG, `--ui app`: a static mock of what the village tab draws over and under the map, so a judge sees where
// the interface is and how much room it takes. Every size is the app's, read from the source named beside it; the
// text is sample French and the fonts are the app's files, without kerning (ttf.ts).

import fs from "node:fs";
import i18next, { type TFunction } from "i18next";
import { TITLE_BLOCK } from "@/components/chorus/cameoAnchor";
import { type BubbleFacts, type BubbleModel, bubbleModel } from "@/components/village/bubbleModel";
import { ANIMAL_BOX, SHIELD, VIEW_W } from "@/components/village/crestGeometry";
import { CREST_ICON, sentence } from "@/components/village/crestText";
import { HAUTEUR_BARRE } from "@/components/village/iso/bulle";
import { HAUTEUR_BANDEAU } from "@/components/village/iso/disposition";
import { ANIMAL_TOKEN } from "@/constants/animalColors";
import { buildingCeiling } from "@/constants/buildingLevels";
import type { VisualStage } from "@/constants/buildingStages";
import type { Animal } from "@/db/crestRules";
import { type BuildingCode, buildingDefinitions, buildingLevelThresholds } from "@/db/schema";
import fr from "@/locales/fr.json";
import type { Crest } from "@/src/engine/scene/types";
import { contain, drawImage, fillMask, fillToken, type Pt, type Raster, strokeMask } from "./draw";
import { APP_SCREEN } from "./resolve";
import { drawTtf, fontAt, textWidth } from "./ttf";

const FONTS = "node_modules/@expo-google-fonts";
const HEADING = `${FONTS}/alegreya/700Bold/Alegreya_700Bold.ttf`;
const WEIGHT = { 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold" } as const;
const BODY = (w: keyof typeof WEIGHT) =>
  `${FONTS}/noto-sans/${w}${WEIGHT[w]}/NotoSans_${w}${WEIGHT[w]}.ttf`;

/** G8L-52's sketch (png only, the app is unchanged): crest and name on one row, the level line under it. */
export const COMPACT_TITLE = 96;
/** The title block's height in dp: the app's (TITLE_BLOCK), or the compact sketch's. */
export const titleBlockOf = (compact: boolean) => (compact ? COMPACT_TITLE : TITLE_BLOCK);

// VillageScene.tsx: CREST_SIZE 56, its plate pad CREST_PLATE_PAD ("1-5", 4) + 1, the shield's 96 x 112 view;
// TITLE_BLOCK_STYLE px "4" (18), gap 6; the name row's columnGap 10, rowGap 4; TEXT_LINE 17.
const PX = 18;
const GAP = 6;
const TEXT_LINE = 17;
const plateOf = (crest: number) => ({ w: crest + 10, h: (112 * crest) / 96 + 10 });
/**
 * Hero levels for the sample line, one per village level: the first hero level that reaches it, db/village.ts
 * TIER_LEVEL_FLOORS (copied: that module opens the database). G8L-64: was a guess that printed "13 · Mythique" at level
 * 5 and "Divin" from 8; the app's own title for a level-13 hero is still "Mythique" at 6, and "Divin" from 9 (level 20 up).
 */
const HERO_LEVEL = [1, 3, 5, 8, 10, 13, 15, 18, 20, 25, 32, 40] as const;
const NAME = "Rochebrune";

/**
 * The polygons of any SVG path (the crest's shield, a game-icons glyph), in its own units: curves flattened in 8 steps.
 * shortcut: an arc is drawn as its chord, fine for the glyphs' few shallow arcs at a 56 dp crest; flatten it if a
 * glyph with a round arc shows a facet.
 */
export function svgPolys(d: string): Pt[][] {
  const polys: Pt[][] = [];
  const pen = { x: 0, y: 0, cx: 0, cy: 0, cur: [] as Pt[] };
  for (const [cmd, n] of svgCommands(d)) svgStep(pen, polys, cmd, n);
  return polys;
}

/** Arguments per command (game-icons never packs an arc's flags, so they are read as numbers). */
const ARITY: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

/** The path as [command, its numbers], implicit repeats split out (a repeated M is an L). */
function svgCommands(d: string): [string, number[]][] {
  const out: [string, number[]][] = [];
  const re = /([a-zA-Z])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi;
  let cmd = "";
  let args: number[] = [];
  const flush = () => {
    const k = ARITY[cmd.toUpperCase()] ?? 0;
    if (k === 0 && cmd) out.push([cmd, []]);
    for (let i = 0; k > 0 && i + k <= args.length; i += k) {
      const c = i > 0 && cmd.toUpperCase() === "M" ? (cmd === "m" ? "l" : "L") : cmd;
      out.push([c, args.slice(i, i + k)]);
    }
    args = [];
  };
  for (const m of d.matchAll(re)) {
    if (m[1]) {
      flush();
      cmd = m[1];
    } else args.push(Number(m[2]));
  }
  flush();
  return out;
}

type SvgPen = { x: number; y: number; cx: number; cy: number; cur: Pt[] };

/** A cubic from the pen to (ex, ey), flattened onto the current polygon. */
function cubicTo(p: SvgPen, [x1, y1, x2, y2, ex, ey]: number[]) {
  const [x0, y0] = [p.x, p.y];
  const at = (a: number, b: number, c: number, e: number, t: number) => {
    const u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e;
  };
  for (let k = 1; k <= 8; k++)
    p.cur.push([
      at(x0, x1 ?? 0, x2 ?? 0, ex ?? 0, k / 8),
      at(y0, y1 ?? 0, y2 ?? 0, ey ?? 0, k / 8),
    ]);
  [p.cx, p.cy, p.x, p.y] = [x2 ?? 0, y2 ?? 0, ex ?? 0, ey ?? 0];
}

/** One command on the pen, its numbers made absolute. */
function svgStep(p: SvgPen, polys: Pt[][], cmd: string, raw: number[]) {
  const C = cmd.toUpperCase();
  const rel = cmd !== C;
  // x and y alternate, except H (x), V (y) and an arc's radii, rotation and flags
  const shift = (i: number) => {
    if (C === "H") return p.x;
    if (C === "V") return p.y;
    if (C === "A") return i < 5 ? 0 : i === 5 ? p.x : p.y;
    return i % 2 === 0 ? p.x : p.y;
  };
  const abs = rel ? raw.map((v, i) => v + shift(i)) : raw;
  const quad = (qx: number, qy: number, ex: number, ey: number) => {
    const k = 2 / 3;
    cubicTo(p, [
      p.x + k * (qx - p.x),
      p.y + k * (qy - p.y),
      ex + k * (qx - ex),
      ey + k * (qy - ey),
      ex,
      ey,
    ]);
    [p.cx, p.cy] = [qx, qy];
  };
  const line = (x: number, y: number) => {
    [p.x, p.y, p.cx, p.cy] = [x, y, x, y];
    p.cur.push([x, y]);
  };
  const [a = 0, b = 0, c = 0, e = 0] = abs;
  if (C === "M") {
    p.cur = [];
    polys.push(p.cur);
    line(a, b);
  } else if (C === "L") line(a, b);
  else if (C === "H") line(a, p.y);
  else if (C === "V") line(p.x, a);
  else if (C === "C") cubicTo(p, abs);
  else if (C === "S") cubicTo(p, [2 * p.x - p.cx, 2 * p.y - p.cy, ...abs]);
  else if (C === "Q") quad(a, b, c, e);
  else if (C === "T") quad(2 * p.x - p.cx, 2 * p.y - p.cy, a, b);
  else if (C === "A") line(abs[5] ?? 0, abs[6] ?? 0);
  else if (C === "Z" && p.cur[0]) line(...p.cur[0]);
}

/** The game-icons path of an animal's glyph, read from the one table that requires it (hooks/useGameIcon.ts). */
function glyphOf(animal: Animal): { d: string; view: number } {
  const hook = fs.readFileSync("hooks/useGameIcon.ts", "utf8");
  const file = new RegExp(`${CREST_ICON[animal]}: require\\("@/([^"]+)"\\)`).exec(hook)?.[1];
  const svg = file ? fs.readFileSync(file, "utf8") : "";
  return {
    d: [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(" "),
    view: Number(/viewBox="0 0 (\d+)/.exec(svg)?.[1] ?? 512),
  };
}

/** The app's crest line under the title (components/village/crestLine.ts, one animal, not revealed today). */
function crestLine(crest: Crest | null): string {
  const v = fr.village as unknown as Record<string, string>;
  const place = (v.crest_place_named ?? "").replace("{{name}}", NAME);
  if (crest === null) return (v.crest_line_glow ?? "").replace("{{place}}", place);
  const named =
    crest.stage === "venerable" || crest.stage === "legendary"
      ? v[`crest_${crest.animal}_${crest.stage}`]
      : v[`crest_${crest.animal}`];
  return (v.crest_line_one ?? "")
    .replace("{{animal}}", sentence(named ?? crest.animal))
    .replace("{{place}}", place);
}

/** A rounded rectangle (canvas px) as a polygon. */
function rounded(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const k = Math.min(r, w / 2, h / 2);
  const corner = (cx: number, cy: number, a0: number): Pt[] =>
    Array.from({ length: 7 }, (_, i): Pt => {
      const a = a0 + (i / 6) * (Math.PI / 2);
      return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
    });
  return [
    ...corner(x + w - k, y + k, -Math.PI / 2),
    ...corner(x + w - k, y + h - k, 0),
    ...corner(x + k, y + h - k, Math.PI / 2),
    ...corner(x + k, y + k, Math.PI),
  ];
}

/**
 * Draws the mock on `out` (the scrims' raster: map box, then the drawer strip and the tab bar), `px` pixels per dp,
 * `mapH` the map box's height in px. The title block sits on the map box's foot as the app's titleTop puts it.
 */
/** Drawing helpers on `out` at `px` pixels per dp: fills, strokes and a line of text (its width in dp back). */
function pen(out: Raster, px: number) {
  const dp = (n: number) => n * px;
  const fill = (poly: Pt[], name: string, k = 1) =>
    fillToken(out, fillMask(out.w, out.h, [poly]), name, k);
  const stroke = (polys: Pt[][], name: string, width: number) =>
    fillToken(out, strokeMask(out.w, out.h, polys, dp(width)), name);
  const text = (
    file: string,
    s: string,
    x: number,
    lineTop: number,
    line: number,
    size: number,
    name: string,
  ) => {
    // the line box centres the font's ascender to descender span, as Android lays out a single line
    const f = fontAt(file);
    const span = ((f.ascender - f.descender) / f.upm) * size;
    const base = lineTop + (line - span) / 2 + (f.ascender / f.upm) * size;
    return drawTtf(out, file, s, dp(x), dp(base), dp(size), name) / px;
  };
  return { dp, fill, stroke, text };
}

export function appUi(
  out: Raster,
  px: number,
  mapH: number,
  level: number,
  compact: boolean,
  crest: Crest | null = null,
  title = true,
  walk = false,
): void {
  // G8L-78: the title block (crest, name, streak chip, lines) gives way while a building's panel is open, as the app's
  // `titreCache` does: under the panel its crest stuck out above the parchment. G8L-81: walking, one line.
  if (title && walk) titleLine(out, px, mapH, level);
  else if (title) titleBlock(out, px, mapH, level, compact, crest);
  bottomBands(out, px, mapH, level);
}

/** VillageScene.tsx WALK_SCRIM (copied: that module is the screen): the bottom scrim under the folded title. */
export const WALK_SCRIM = 28 + 28 + 24;

/**
 * G8L-81: the folded title while walking (VillageScene `heroTitleLine`): the name (heading 700, 20, text) and (G8L-87)
 * the tier's name (13 / 500 textSecondary) on one 28 dp line, padding 28 under it, px "4".
 */
function titleLine(out: Raster, px: number, mapH: number, level: number): void {
  const { text } = pen(out, px);
  const y = mapH / px - 28 - 28;
  // the app's row aligns baselines (items "baseline"): each part's line top puts its baseline on the name's
  const baseOf = (file: string, size: number, top: number) => {
    const f = fontAt(file);
    return (
      top + (28 - ((f.ascender - f.descender) / f.upm) * size) / 2 + (f.ascender / f.upm) * size
    );
  };
  const topFor = (file: string, size: number) => y + baseOf(HEADING, 20, y) - baseOf(file, size, y);
  let x = PX;
  x += text(HEADING, NAME, x, y, 28, 20, "text") + 8;
  // G8L-87: the village's tier name, not the hero's level (the mock's village is always named)
  const tier = (fr.village.tiers as Record<string, string>)[String(level)] ?? "";
  text(BODY(500), tier, x, topFor(BODY(500), 13), 28, 13, "textSecondary");
}

function titleBlock(
  out: Raster,
  px: number,
  mapH: number,
  level: number,
  compact: boolean,
  crest: Crest | null,
): void {
  const { dp, fill, stroke, text } = pen(out, px);
  const tier = (fr.village.tiers as Record<string, string>)[String(level)] ?? "";
  const hero = HERO_LEVEL[level - 1] ?? 1;
  const title = (fr.level_titles as Record<string, string>)[String(Math.min(hero, 20))] ?? "";
  const mapDp = mapH / px;
  const top = mapDp - titleBlockOf(compact);
  const crestDp = compact ? 36 : 56;
  const plate = plateOf(crestDp);

  // the crest on its plate: before the reveal a placeholder shield; with --crest (G8L-71) the app's shield in the
  // animal's field colour and its glyph in ink (Crest.tsx; shortcut: no border, quarters, flame band or diamond)
  fill(rounded(dp(PX), dp(top), dp(plate.w), dp(plate.h), dp(9)), "glassBg");
  stroke([rounded(dp(PX), dp(top), dp(plate.w), dp(plate.h), dp(9))], "glassBorder", 1);
  const [sx, sy, sw, sh] = [PX + 5, top + 5, crestDp, (112 * crestDp) / 96];
  if (crest) {
    const u = sw / VIEW_W;
    const at = (polys: Pt[][], k: number, x0: number, y0: number) =>
      polys.map((p) =>
        p.map(([x, y]): Pt => [dp(sx + (x0 + x * k) * u), dp(sy + (y0 + y * k) * u)]),
      );
    const animal = crest.animal as Animal;
    fill(
      at(svgPolys(SHIELD), 1, 0, 0).flat(),
      animal === "boar" ? "animalBear" : ANIMAL_TOKEN[animal],
    );
    const g = glyphOf(animal);
    fillToken(
      out,
      fillMask(
        out.w,
        out.h,
        at(svgPolys(g.d), ANIMAL_BOX.size / g.view, ANIMAL_BOX.x, ANIMAL_BOX.y),
      ),
      "bgDark",
    );
  } else {
    const shield: Pt[] = [
      [sx, sy],
      [sx + sw, sy],
      [sx + sw, sy + sh * 0.45],
      [sx + sw / 2, sy + sh],
      [sx, sy + sh * 0.45],
    ].map(([x, y]) => [dp(x ?? 0), dp(y ?? 0)]);
    fill(shield, "surface2");
    stroke([shield], "gold300", 2);
  }

  // the name in its cartouche (Recitatif: bgDark, border 1 borderStrong, radius "1" 3, px "2" 7, py "1" 2; heading "3", 26 on 32)
  const nameX = PX + plate.w + 10;
  const nameW = textWidth(HEADING, NAME, dp(26)) / px + 2 * 7 + 2;
  const nameH = 32 + 2 * 2 + 2;
  const nameY = top + (plate.h - nameH) / 2;
  fill(rounded(dp(nameX), dp(nameY), dp(nameW), dp(nameH), dp(3)), "bgDark");
  stroke([rounded(dp(nameX), dp(nameY), dp(nameW), dp(nameH), dp(3))], "borderStrong", 1);
  text(HEADING, NAME, nameX + 8, nameY + 3, 32, 26, "text");

  // the flame chip (px 9, py 3, gap 5, FlameFlicker 14, 11.5 / 600, glassBg, border glassBorder, round), wrapped under the name when the row is full
  const chip = `${fr.village.flame_2} · ${fr.village.flame_days.replace("{{days}}", "12")}`;
  const chipW = 9 + 14 + 5 + textWidth(BODY(600), chip, dp(11.5)) / px + 9 + 2;
  const chipH = 16 + 2 * 3 + 2;
  const fits = nameX + nameW + 10 + chipW <= APP_SCREEN.w - PX;
  const [chipX, chipY] = fits
    ? [nameX + nameW + 10, nameY + (nameH - chipH) / 2]
    : [nameX, nameY + nameH + 4];
  if (!compact || fits) {
    fill(rounded(dp(chipX), dp(chipY), dp(chipW), dp(chipH), dp(chipH / 2)), "glassBg");
    stroke([rounded(dp(chipX), dp(chipY), dp(chipW), dp(chipH), dp(chipH / 2))], "glassBorder", 1);
    const [fx, fy] = [chipX + 10, chipY + 4];
    const flame: Pt[] = Array.from({ length: 24 }, (_, i): Pt => {
      const a = (i / 24) * 2 * Math.PI;
      // a drop: round at the foot, pointed at the top
      const r = 5 * (1 - 0.55 * Math.max(0, -Math.sin(a)) ** 3);
      return [
        dp(fx + 7 + Math.cos(a) * r * 0.9),
        dp(fy + 9 + Math.sin(a) * r * (Math.sin(a) < 0 ? 1.6 : 1)),
      ];
    });
    fill(flame, "isoLueur");
    text(BODY(600), chip, chipX + 1 + 9 + 14 + 5, chipY + 4, 16, 11.5, "text");
  }

  // the level line (13 on TEXT_LINE, 500 textSecondary, the level in 700), then the crest line (13, text)
  const rowBottom = Math.max(top + plate.h, fits || compact ? 0 : chipY + chipH);
  let y = rowBottom + (compact ? 4 : GAP);
  let x = PX;
  x += text(
    BODY(500),
    `${tier} · ${fr.village.level_line.replace("{{level}}", "").trimEnd()} `,
    x,
    y,
    TEXT_LINE,
    13,
    "textSecondary",
  );
  x += text(BODY(700), String(hero), x, y, TEXT_LINE, 13, "textSecondary");
  text(BODY(500), ` · ${title}`, x, y, TEXT_LINE, 13, "textSecondary");
  if (!compact) {
    y += TEXT_LINE + GAP;
    text(BODY(500), crestLine(crest), PX, y, TEXT_LINE, 13, "text");
  }
}

/** The drawer strip and the tab bar under the map box. */
function bottomBands(out: Raster, px: number, mapH: number, level: number): void {
  const { dp, fill, stroke, text } = pen(out, px);
  const mapDp = mapH / px;
  // the drawer strip (VillageBandeau: HAUTEUR_BANDEAU, bgDark, border top glassBorder, px 18, 15 / 600, ChevronUp 20)
  const strip = mapDp;
  fill(rounded(0, dp(strip), out.w, dp(HAUTEUR_BANDEAU), 0), "bgDark");
  fill(rounded(0, dp(strip), out.w, dp(1), 0), "glassBorder");
  text(
    BODY(600),
    fr.village.drawer_open.replace("{{tier}}", String(level)),
    PX,
    strip,
    HAUTEUR_BANDEAU,
    15,
    "text",
  );
  const [cx, cy] = [APP_SCREEN.w - PX - 20, strip + (HAUTEUR_BANDEAU - 20) / 2];
  const c = (u: number, v: number): Pt => [dp(cx + (u * 20) / 24), dp(cy + (v * 20) / 24)];
  stroke(
    [
      [c(6, 15), c(12, 9)],
      [c(12, 9), c(18, 15)],
    ],
    "textSecondary",
    2,
  );

  // the tab bar (60 + inset, surface2 (bgLight), border top borderStrong, pt 6, labels 12 / 700; the village tab active)
  const bar = strip + HAUTEUR_BANDEAU;
  fill(rounded(0, dp(bar), out.w, dp(HAUTEUR_BARRE + APP_SCREEN.insetBottom), 0), "surface2");
  fill(rounded(0, dp(bar), out.w, dp(1), 0), "borderStrong");
  const tabs = ["home", "adventures", "quests", "village", "journal"] as const;
  const cell = APP_SCREEN.w / tabs.length;
  tabs.forEach((id, i) => {
    const colour = id === "village" ? "resourceGold" : "text";
    const mid = cell * i + cell / 2;
    fill(rounded(dp(mid - 12), dp(bar + 6), dp(24), dp(24), dp(6)), colour, 0.35);
    const label = fr.tabs[id];
    const w = textWidth(BODY(700), label, dp(12)) / px;
    text(BODY(700), label, mid - w / 2, bar + 6 + 26, 16, 12, colour);
  });
}

/** db/village.ts STARTER_RANK_LEVELS (copied: that module opens the database): the hero level of each starter rank. */
const STARTER_RANK_LEVELS = [1, 3, 5, 8, 10, 18, 26, 34, 42, 50] as const;
/** db/village.ts DEED_SPECS' drivers (copied, same reason). */
const DEED_DRIVER: Partial<Record<BuildingCode, BubbleFacts["driver"]>> = {
  dragon_lair: "bosses",
  heroes_hall: "routes",
  champion_arena: "rematches",
  high_road: "leagues",
};

/** What the building panel mock shows: the selected building, its rank and the village level (`--selected`). */
export type PanelSample = { code: BuildingCode; rank: number; level: number };
/** The building's painting at its rank (the stage the map draws), for the portrait and the legend line. */
export type PanelPainting = { stage: VisualStage; image: Raster | null };

/** The app's `t` on the French copy, so the mock reads the same keys, plurals and helpers (bubbleModel) as the panel. */
const i18n = i18next.createInstance();
i18n
  .init({
    resources: { fr: { translation: fr } },
    lng: "fr",
    initAsync: false,
    interpolation: { escapeValue: false },
  })
  .catch((error: unknown) => {
    throw error;
  });
const t = i18n.t.bind(i18n) as TFunction;

/**
 * A rep building's sample, somewhere up its rung (db/village.ts repsRungStart). G8L-81: its own share, 15 to 90 %, from
 * its code (every judged panel said "déjà 60 %", the fixture's one figure, and read as a stuck number).
 */
function repFacts(code: BuildingCode, rank: number, top: boolean, muscle: boolean) {
  const from = rank <= 1 ? 0 : (buildingLevelThresholds[rank] ?? 0);
  const to = top ? null : (buildingLevelThresholds[rank + 1] ?? null);
  const share = 0.15 + (([...code].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0) % 76) / 100;
  return {
    driver: muscle ? ("muscle" as const) : ("style" as const),
    metricValue: to === null ? from : Math.round((from + share * (to - from)) / 10) * 10,
    nextTarget: to,
  };
}

/**
 * G8L-81: the fixture hero's held movements feed these muscles and styles (planks, stretches), so the hold note shows
 * there and nowhere else, as the app reads it from the building's movements (detailExtra.ts `holds`).
 */
const FIXTURE_HOLDS: readonly string[] = ["abs", "yoga"];

/**
 * The sample building as the app's VillageBuilding would carry it: a rep building up its rung (repFacts), a starter at the
 * mock title's hero level; a deed or an upgrade under its ceiling has some next target (only its being null is read).
 */
function factsOf({ code, rank: asked, level }: PanelSample): BubbleFacts {
  const def = buildingDefinitions[code];
  const ceiling = buildingCeiling({ tier: def.tier, code });
  // the CLI's max fixture ranks every building at the village level; a building stops at its ceiling
  const rank = Math.min(asked, ceiling);
  const top = rank >= ceiling;
  const base = { code, tier: def.tier, level: rank, relatedMuscle: def.relatedMuscle ?? null };
  if (def.tier === 2) return { ...base, ...repFacts(code, rank, top, !!def.relatedMuscle) };
  if (def.tier === 1)
    return {
      ...base,
      driver: "tier",
      metricValue: HERO_LEVEL[level - 1] ?? 1,
      nextTarget: top ? null : (STARTER_RANK_LEVELS[rank] ?? null),
    };
  return {
    ...base,
    driver: DEED_DRIVER[code] ?? "prereq",
    metricValue: rank,
    nextTarget: top ? null : rank + 1,
  };
}

/** The facts' first line, as BuildingFacts words it on the card: the reps sentence, the driver, or nothing (deeds, upgrades). */
function driverOf(f: BubbleFacts, progress: string | null): string | null {
  if (progress) return progress;
  const volume = nbsp(f.metricValue);
  if (f.driver === "muscle")
    return t("village.detail_muscle_driver", {
      volume,
      muscle: lower(t(`muscles.${f.relatedMuscle}`)),
    });
  if (f.driver === "style") {
    const style = t(`village.style_${buildingDefinitions[f.code].relatedStyle ?? "strength"}`);
    return t("village.detail_style_driver", { volume, style });
  }
  if (f.driver === "tier") return t("village.detail_tier_driver", { level: f.metricValue });
  return null;
}

const nbsp = (n: number) => new Intl.NumberFormat("fr").format(n).replace(/\s/g, " ");
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** `s` broken into lines no wider than `width` dp at `size` (the app's Text wraps; the mock draws each line). */
function wrap(file: string, s: string, size: number, width: number, px: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of s.replace(/ /g, " ").split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(file, next, size * px) / px > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

/** A row of the panel: its height in dp and how it draws at a top y; a gap is a row that draws nothing. */
type Row = [number, (y: number) => void];
const gap = (h: number): Row => [h, () => undefined];
const X = 13;
const RIGHT = APP_SCREEN.w - 13;
const PORTRAIT = 84;

/** The panel's pen: `pen`'s, plus a wrapped paragraph as rows. */
function panelPen(out: Raster, px: number) {
  const p = pen(out, px);
  const para = (file: string, s: string, size: number, line: number, name: string, width: number) =>
    wrap(file, s, size, width, px).map(
      (l): Row => [line, (y) => p.text(file, l, X, y, line, size, name)],
    );
  const rect = (y: number, w: number, h: number): Pt[] => [
    [p.dp(X), p.dp(y)],
    [p.dp(X + w), p.dp(y)],
    [p.dp(X + w), p.dp(y + h)],
    [p.dp(X), p.dp(y + h)],
  ];
  return { ...p, para, rect, px };
}
type PanelPen = ReturnType<typeof panelPen>;

/** ContenuBatiment's head: name, rank, legend line, summit, feeds; at least the portrait's height. */
function headRows(g: PanelPen, f: BubbleFacts, m: BubbleModel, portrait: boolean): Row[] {
  const colW = RIGHT - X - (portrait ? PORTRAIT + 13 : 0);
  const rows: Row[] = [
    ...g.para(HEADING, nameOf(f.code), 20, 27, "bgDark", colW),
    gap(2),
    [18, (y) => g.text(BODY(600), m.rank, X, y, 18, 13, "gold700")],
  ];
  if (m.caption) rows.push(gap(2), ...g.para(BODY(400), m.caption, 12.5, 18, "ink800", colW));
  if (m.summit) rows.push(gap(2), ...g.para(HEADING, m.summit, 16, 22, "gold700", colW));
  if (m.feeds)
    rows.push(gap(2), ...g.para(BODY(400), t(`village.feeds_${f.driver}`), 14, 19, "bgDark", colW));
  const h = rows.reduce((n, [rh]) => n + rh, 0);
  return portrait && h < PORTRAIT ? [...rows, gap(PORTRAIT - h)] : rows;
}

/** The reps bar and its two ends (BuildingFacts' ProgressBar; G8L-81: the card's ends from bubbleModel). */
function barRows(
  g: PanelPen,
  f: BubbleFacts & { nextTarget: number },
  ends: NonNullable<BubbleModel["ends"]>,
): Row[] {
  const from = f.level <= 1 ? 0 : (buildingLevelThresholds[f.level] ?? 0);
  const w = RIGHT - X;
  return [
    gap(7),
    [
      6,
      (y) => {
        g.fill(g.rect(y, w, 6), "bgDark", 0.18);
        g.fill(g.rect(y, (w * (f.metricValue - from)) / (f.nextTarget - from), 6), "gold700");
      },
    ],
    gap(6),
    [
      16,
      (y) => {
        // ProgressBar's End: lead and value on one line, joined by a middle dot
        const label = (e: { lead?: string; value: string }) =>
          e.lead === undefined ? e.value : `${e.lead} · ${e.value}`;
        g.text(BODY(600), label(ends.left), X, y, 16, 11.5, "ink800");
        const end = label(ends.right);
        g.text(
          BODY(600),
          end,
          RIGHT - textWidth(BODY(600), end, g.dp(11.5)) / g.px,
          y,
          16,
          11.5,
          "ink800",
        );
      },
    ],
  ];
}

/** BuildingFacts on the card: the driver line, then the full gold bar at the top rank, the reps bar, or a starter's next line; the rep note. */
function factRows(g: PanelPen, f: BubbleFacts, m: BubbleModel): Row[] {
  const reps = f.driver === "muscle" || f.driver === "style";
  const driver = driverOf(f, m.progress);
  const rows: Row[] = [gap(7)];
  if (driver) rows.push(...g.para(BODY(400), driver, 13.5, 20, "bgDark", RIGHT - X));
  if (m.summit) rows.push(gap(7), [8, (y) => g.fill(g.rect(y, RIGHT - X, 8), "gold600")]);
  else if (reps && f.nextTarget !== null && m.ends)
    rows.push(...barRows(g, { ...f, nextTarget: f.nextTarget }, m.ends));
  else if (f.driver === "tier" && f.nextTarget !== null) {
    const next = t("village.next_tier", { target: f.nextTarget });
    rows.push(gap(7), [16, (y) => g.text(BODY(400), next, X, y, 16, 12, "ink800")]);
  }
  const fed = f.relatedMuscle ?? buildingDefinitions[f.code].relatedStyle ?? "";
  if (reps && FIXTURE_HOLDS.includes(fed))
    rows.push(
      gap(13),
      ...g.para(BODY(400), t("village.rep_unit", { seconds: 3 }), 11, 16, "ink800", RIGHT - X),
    );
  return rows;
}

/**
 * G8L-64: a static mock of the building panel the app docks when a building is tapped (Bulle.tsx PanneauBulle with
 * ContenuBatiment, its figures from VillageDetailSheet.tsx BuildingFacts `surCarte`), drawn over the mock from the tab
 * bar's top up: parchment, a 2 dp bgDark top edge, padding "3" (13) and gap "2" (7).
 * G8L-78: what it says and which rows show come from components/village/bubbleModel.ts, as in the app: the name
 * (Alegreya 700, 20), "Rang 9 sur 10" (13 / 600, the parchment theme's resourceGold, gold700), the painting's legend
 * line (12.5 on 18, textSecondary, ink800), at the top rank the summit line (Alegreya 700, 16, gold700), the feeds line
 * (14) where the model keeps it; then the facts: the reps sentence or the driver line (13.5 on 20), the bar (6 dp,
 * gold700 on bgDark at 18 %) and its ends (11.5 / 600, ink800), or at the top rank a full 8 dp bar in gold600, or the
 * next line (12, ink800); the rep note (11 on 16). The building's current day painting in colour at the top right (84
 * dp, Portrait.tsx), in place of G8L-70's ink silhouette of the next stage.
 * shortcut: no sessions or movements lists, no milestone line, no claim button, no follows link of an upgrade, no deed
 * bar; add them if a judge needs them.
 */
export function buildingPanel(
  out: Raster,
  px: number,
  bottom: number,
  sample: PanelSample,
  painting: PanelPainting | null,
): void {
  const g = panelPen(out, px);
  const f = factsOf(sample);
  const m = bubbleModel(f, painting?.stage ?? null, t, "fr");
  const rows = [...headRows(g, f, m, !!painting?.image), ...factRows(g, f, m)];
  const h = 2 + 13 + rows.reduce((n, [rh]) => n + rh, 0) + 13;
  const top = bottom - h;
  const box = (y0: number, y1: number): Pt[] => [
    [0, g.dp(y0)],
    [out.w, g.dp(y0)],
    [out.w, g.dp(y1)],
    [0, g.dp(y1)],
  ];
  g.fill(box(top, bottom), "parchment");
  g.fill(box(top, top + 2), "bgDark");
  let y = top + 2 + 13;
  for (const [rh, draw] of rows) {
    draw(y);
    y += rh;
  }
  const s = painting?.image;
  if (s) {
    const at = {
      x: g.dp(RIGHT - PORTRAIT),
      y: g.dp(top + 2 + 13),
      w: g.dp(PORTRAIT),
      h: g.dp(PORTRAIT),
    };
    drawImage(out, s, contain(at, s.w, s.h));
  }
}

const nameOf = (code: BuildingCode) =>
  (fr.village.buildings as Record<string, string>)[code] ?? code;
