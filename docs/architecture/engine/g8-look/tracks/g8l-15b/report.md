# G8L-15b, trophies finish: report (2026-11-25)

Branch `g8l/15b-trophy-finish`, from `4e43216e3` (G8L-15 landed). 0 $ spent, no model call. No layout change, no new
entity or view: everything is baked into the skirt images every building already has, or into derived decor images.

## What the grey sheds are

The grey sheds the judge saw on the island (N12 at 295,598 / 60,718 / 330,1128) are **decor**, not earned buildings:
`decor:piece_a1b@-7,-3`, `@-7,-2`, `@-6,7` and the others of `content/village/map/decor.json` (`family: "decor"`,
art `piece_a1b`, a lone hut). They have no skirt, so no plinth and no pool. They are receded since G8L-15. Moving them
off the island is a layout change and was not done here.

## 1. By day, the plinth is the mark of a trophy at every rank

`tools/engine/generate-skirts.ts` `apron`: on the clean rounded square around the footprint (`poolOf().past`, cells
past the footprint, no wobble), flagstones out to 0.3 cell (`isoPierreChaudeClair` / `isoPierreChaudeMoyen` per
stone, a lighter worn edge, the look's earth `isoTerre` as mortar, alpha 0.92 so the paint is felt), then a stone kerb
0.08 cell (the light stone lifted, a darker outer face, `isoPierreChaudeSombre`), then a contact shadow 0.16 cell
(`isoOmbreContactSol`, 32 %). The footprint does not change with rank, so a rank 1 tent stands on the same paved
plinth as a mythic hall. Decor has no skirt, so never gets one.
Tried: a kerb in `isoCendreClaire` (near white, read as a drawn selection ring), kept the lifted warm stone.

## 2. Level 1: no pasted patch, no flat mustard

- The flat earth patch is no longer baked (it was the olive tile by day and the flat mustard by night). Its geometry
  stays in the scene for the skirt pieces.
- By night the light is an overlay: the trophy's colour at the light's alpha (normal blend, never opaque), so the
  painted ground's texture shows through at every level. It no longer reads the level 12 night ground at all (that
  was why level 1 got a light computed over another level's ground). The soft part falls as `w^1.5`, a long tail with
  no rim on the ground; the broken edge stays.

## 3. Night: crisp at the foot, a colour per trophy

- A `core` holds 0.16 cell past the footprint and drops fast, so the light is brightest and sharp where it meets the
  sprite; under a small sprite it fades back inward too, so a big footprint under a rank 1 building is not one flat
  plate. Strength: heart 0.5, core 0.42 (0.34 / 0.3 was tried: night lost its trophies).
- `POOL_TINT` by building: fire (forge, armory, campfire, dragon lair) `isoFlamme`; stone (arena, castle wall,
  quarry, watchtower) `isoFlammeCoeur`; water (fountain, well, high road) `isoEclatEau`; the towers (observatory,
  wizard tower) `isoLuciole`; the druid grove `isoLucioleVerte`; the rest `isoLueur`. The core is heated 35 % toward
  `isoEclat`.
- No memory spent: the crispness comes from the core's shape, not from resolution, so skirts stay at 2 px per dp.

## 4. Decor by night: dim windows, no pool

`tools/engine/decor-recede.ts` bakes `<name>.nuit.lueur.webp` from each decor night file with a small dim glow
(core 5 px at 55 %, halo 15 px at 20 %, `isoLueur`, screen blend, opaque pixels only) at the windows of
`DECOR_WINDOWS`, read on the day paintings: 5 on the hamlet (`piece_bourg_f_v1`), 1 and 3 on the two farms. art.json
points their `night` at the lit files. The island huts stay dark on purpose. Not done: the two cottages painted into
the world tile `terrain_21.t4-6` (their night is regraded from the day by `regradeNightArt`).

## 5. Decor by day: hue kept, no seam

`RECEDE` 30 % / 15 % -> 18 % saturation / 8 % contrast. A stamped tile (`terrain_21.t4-6.webp` beside its base
`terrain_21.webp`) is receded only where the stamp differs from its base (`stampMask`: colour difference, feathered by
two 12 px box blurs), so the tile's edges are untouched and match their neighbours. The vertical seam at x 30 to 55 and
the lighter diamond at the top that the judge saw are older than G8L-15 (they show on the G8L-15 `before-*` renders):
a ground veil and paint box edge, not this grade, and not touched here.

## Memory

Level 12 `ground.decodedMb` 46.49 MB day and night (`profile --level 12`, no failure against `profile.json`), under the 47.92 cap; skirts unchanged at 5.79 MB (same boxes, same density). None of the 6.9 MB saved was spent.

## Files

`src/engine/lighting/lights.ts` (`past`), `tools/engine/generate-skirts.ts`, `tools/engine/decor-recede.ts`,
`content/village/map/art.json`, three new `*.nuit.lueur.webp`, regenerated `*.recul.webp`, `terrain_21.t4-6.nuit.webp`,
skirts, kinds and indexes, `scripts/provenance.json`. Tests: `engine-skirt-raster` (plinth bands, the night tint and
core, every named tint is a trophy), `engine-decor-recede` (the lit nights, the stamp mask leaves the edges alone, a
window glow).

## Baselines expected to move

Every skirt image, so every `level-*-day` and `level-*-night` baseline and `look.json` `map:*` rows; the decor night
of the hamlet and farms (levels where they show); `terrain_21.t4-6` day and night (levels 4 to 12); the png fixtures
that hash skirts. `profile.json` should not move (measured equal).

## Not verified

No device. The full suite. `check map` figures. Rank-specific light (the bake still has one skirt per building).
