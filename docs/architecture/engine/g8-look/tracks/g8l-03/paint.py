"""G8L-03: Klein paint-overs of the ground, interior and one stage per island extent, through iso_loop's guard.

    uv run --no-project --with numpy --with pillow python paint.py <attempt> [job ...] [--dry]
jobs: interior, rim01 .. rim10 (all by default). One reservation for the whole lot, 3 candidates per job, Klein 2K tier
at 2048 x 1328 (the ground area, 1156 x 748 dp, at 1.77 px per dp). Image 1 is the input from inputs.py, image 2 the
spike's farm crop (style). Renders land in ~/.cache/bati-art-loop/iso/g8l-03 (outside the repo, so flux.py writes a
sidecar and not scripts/provenance.json).
"""
import concurrent.futures, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

SIZE = (2048, 1328)
PROBE = "g8l_03_ground"
INPUTS = pathlib.Path.home() / ".cache" / "bati-g8l-03" / "inputs"
STYLE = ("Image 2 shows the painting style to copy: hand-painted grass in olive and warm green with small tufts, tiny "
         "wildflowers, patches of bare earth and small pebbles, drawn with fine dark ink marks. ")
KEEP = ("Keep the stream, the striped fields, the plain around the island and the camera exactly as in image 1, every "
        "shape in the same place, with the same framing.")
MEADOW = ("clearly darker and greener than the sandy plain, an even rich mid green across the whole island, every change "
          "of tone drawn with a visible painted edge. ")
INTERIOR = ("Image 1 is a top-down isometric map: a green island on a sandy plain, crossed by a blue stream. " + STYLE +
            "Paint the green island as one lush meadow: the three close greens are drifts of different grasses, painted "
            "as short fresh grass, clover and longer meadow grass with small tufts about one hundredth of the image "
            "wide, tiny wildflowers and a few small pebbles, " + MEADOW + KEEP)
RIM = ("Image 1 is a top-down isometric map: a flat green island on a sandy plain, crossed by a blue stream. " + STYLE +
       "Paint the flat green of the island as a lush meadow of rich green grass with painted tufts and clover, " + MEADOW +
       "The paler green patches are calm, close-cropped lawn, smooth and a little lighter, with a soft trodden edge. "
       "The thin band along the island's edge is a light, varied border about one hundredth of the image "
       "wide: the mid green stretches are short runs of low clipped hedge in fresh green, the grey stretches are low "
       "dry-stone walls of pale grey stones, the yellow-green stretches are tall pale grass with wildflowers, and the "
       "yellow-green stretches with a thin brown line are a low wooden rail fence on short posts. ")
DRESS = ("The dark brown rectangles with darker stripes are small beds of freshly turned dark earth in furrows. The short "
         "brown bars are felled logs lying in the grass, each about one fiftieth of the image long. The small light "
         "brown ovals are cut tree stumps showing their pale rings. The thin pale lines with small dark posts at their "
         "corners are building plots marked out with short wooden stakes and a taut string. ")
JOBS = {"interior": ("interior.png", INTERIOR),
        **{f"rim{n:02d}": (f"rim-l{n:02d}.png", RIM + (DRESS if n == 1 else "") + KEEP) for n in range(1, 11)}}


def main() -> None:
    attempt, dry = int(sys.argv[1]), "--dry" in sys.argv
    jobs = [a for a in sys.argv[2:] if not a.startswith("--")] or list(JOBS)
    cache = I.L.WORK / "g8l-03"
    work = [(job, i, cache / f"{job}_a{attempt}_c{i}.png") for job in jobs for i in range(I.CANDIDATES)]
    price = I.klein_price(*SIZE)
    print(json.dumps({"jobs": {j: JOBS[j][1] for j in jobs}, "size": SIZE, "images": len(work), "each": price}, indent=1))
    if dry:
        return
    if any(o.exists() for *_, o in work):
        sys.exit("an attempt is never re-rolled in place")
    batch = I.reserve(len(work), max(I.RESERVE["klein"], price), f"g8l-03 ground a{attempt} {len(jobs)} jobs", PROBE)
    batch["expected"] = price
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            fs = []
            for job, i, o in work:
                slug = f"g8l-03/{job}"
                refs = (INPUTS / JOBS[job][0], INPUTS / "farm-ref.png")
                fs.append(pool.submit(flux.generate, slug=slug, prompt=JOBS[job][1], out=o, width=SIZE[0], height=SIZE[1],
                                      attempts=1, seed=flux.seed_for(slug) + 100 * attempt + i, references=refs,
                                      submitted_log=responses, endpoint=I.KLEIN))
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"made": [o.name for *_, o in work if o.exists()], "missing": [o.name for *_, o in work if not o.exists()],
                      "cost": entry["cost"]}))
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")


if __name__ == "__main__":
    main()
