# ground-paint.json

The painted layers the ground bake (`npm run content`, `tools/engine/generate-ground-raster.ts`) lays over the code
fills of each level's ground raster. The compositor is `tools/engine/ground-paint.ts`, the schema
`tools/engine/schema/groundPaint.ts`. Nothing here moves a road, a cell or the island: the masks are the engine's.

## Shape

```json
{
  "day": [{ "kind": "interior", "source": "interior-l12.webp", "box": { "x": -392.26, "y": -299.25, "w": 856, "h": 880 }, "from": 1, "until": 12 }],
  "night": []
}
```

- `source`: a webp in `content/village/paint/ground/`, RGB or RGBA (straight alpha). Any size: it is stretched to
  `box` (map dp) and sampled bilinearly, so paint at 4 px per dp (the raster's `groundPxPerDp`) or the deepest zoom
  shows the upscale.
- `from` / `until`: the village levels it is drawn at, both included.
- No layer ever lands on the stream (band and banks): like the roads, its geometry stays the engine's, since bridges
  and banks sit on it.
- `kind`, drawn in this order whatever the list order (within a kind, in list order):
  - `interior`: cut by the level's lawn (the grass outline the code draws), opaque inside it. Covers the code's lawn,
    decals and fields inside the island. Outside `box` the code fill stays.
  - `rim`: drawn as painted, alpha included, never cut. One per island extent: levels 1 to 10 each grow the island,
    10 to 12 share one.
  - `road`: drawn only inside the road bands of its `looks` (`road_earth`, `road_stones`, `road_paving`). Paint it on today's bands (`npm run -s engine -- roads`), or the bands show what lies under. Today `earth.webp` fills `road_earth` and `cobbles.webp` the other two (G8L-04), one painting of the level 12 bands, which every level's bands follow.
  - `stream` (G8L-36): drawn only inside the stream (band and banks), the one exception to the rule above: the water
    is painted (`stream.webp`, Klein over the level 1 ground, `tracks/g8l-36/`), its course stays the engine's.
  - `dressing`: like a rim, for flat things on the ground (plots, logs, turned earth), each with its level range.
- `night`: layers painted for the night itself, laid over the night raster, which is the day raster (code fills and day paint, as seen under the day veil) graded by `tools/engine/ground-night.ts` (G8L-06). Empty is the normal case.

## Refilling

1. Put the webp in `content/village/paint/ground/` and its provenance in `provenance.json` there.
2. Point an entry at it; `npm run -s engine -- validate` checks the schema.
3. `npm run -s content`: every source's bytes are in the raster's input digest, so a changed paint re-bakes its
   levels. A level with any layer is encoded lossy (`PAINTED_QUALITY`), one without stays lossless.
4. Look at `npm run -s engine -- png --level N --light day` for every level the entry covers.

Day paints are pre-compensated for the day veil and wash (`p' = (p - 0.2948 x cream) / 0.7052`, cream `#F2E2B4`)
until G8L-08 lowers the veil; raw paint melts under it.

## The sources (G8L-03)

Painted by Klein over the whole ground area (`x -638, y -230, 1156 x 748 dp`, 2048 x 1328 px) on inputs drawn from the
engine's own layers, then cut, by `docs/architecture/engine/g8-look/tracks/g8l-03/` (`inputs.py`, `paint.py`, `cut.py`,
`write_json.py`; the report there says which candidate each comes from):

- `interior.webp`, levels 1 to 12: the meadow at full extent, no fields and no plots.
- `rim-lNN.webp`, one per island extent (1 to 9 each, `rim-l10` for 10 to 12): a thin, light border of clipped hedge,
  dry-stone wall, rail fence and tall grass on that level's outline, with the island's bays filled with meadow.
- `plots-lNN.webp`, from level N on: a calm, lighter patch under the plot of each building that first stands at N.
- `fields.webp`, from level 4 on: the striped fields, since the interior covers the code's.
- `dressing-l01.webp` (level 1): the staked forge and fountain plots. Its logs and stumps, and the whole of
  `dressing-l01-03.webp` (levels 1 to 3, logs and stumps), were cut away in Lot E (`tracks/lot-e/retouch.py`): red and
  pink, with no ink line and no contact shadow.

Every rim, plot and dressing source is toned to the interior first (their low-frequency difference on plain grass is
added), so no tone seam shows where two paintings meet. A source with the island's frame but its own crop has a smaller
`box`.
