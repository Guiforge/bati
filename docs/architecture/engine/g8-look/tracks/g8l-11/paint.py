"""G8L-11: Klein paint-overs of the land around the village, per band, through iso_loop's guard.

    uv run --no-project --with numpy --with pillow python paint.py <attempt> <n candidates> <job ...> [--dry]
A job is <slug>-<part>: slug band1, band4, band9 (land.py inputs) or yards9 / fields4 (the extra inputs), part whole,
top or bottom (fields4 and yards9 have one part each, named in EXTRA). Image 1 is the input from land.py, image 2 the
farms of the old t4-6 stamp (style). Renders land in ~/.cache/bati-art-loop/iso/g8l-11 (outside the repo, so flux.py
writes a sidecar and not scripts/provenance.json).
"""
import concurrent.futures, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_11_land"
WORK = pathlib.Path.home() / ".cache" / "bati-g8l-11"
SIZES = {"river": (2048, 1792), "whole": (1360, 3072), "top": (2048, 1888), "bottom": (2048, 2032), "yards": (1648, 2048), "fields": (1024, 512)}
STYLE = ("Image 2 shows the painting style to copy: hand-painted farmland in muted olive, ochre and earth brown, small "
         "tufts, tiny wildflowers and bare earth, drawn with fine dark ink marks. ")
LAND = ("Image 1 is a top-down isometric painted map: a small village on a green island in the middle, a blue stream "
        "crossing the whole map from the upper right to the lower left, and open country all around it. " + STYLE +
        "Paint the open country around the island as one continuous landscape, every shape in the same place: the dark "
        "green patches dotted with round crowns are woods of oaks, birches and dark pines, painted as many separate tree "
        "crowns of different sizes and greens with deep shade between them, each crown about one {crown} of the image "
        "wide; the striped yellow, brown and green rectangles are farm fields with straight furrows and rows of crops; "
        "the plain olive patches are rough meadow with tufts and wildflowers; the brown mottled patches are heath of "
        "heather, bracken and low gorse; the lines of small crowns are hedgerows of bushes; the thin pale lines are dirt "
        "tracks with two wheel ruts; the blue band is a winding stream with muddy banks, reeds and a few stones. Every "
        "surface is densely textured with small painted tufts, grass blades, clods and tiny wildflowers as in image 2, "
        "and every field is edged with a narrow strip of grass. "
        "Keep the island, its buildings, its paths and its stream exactly as in image 1. The country is calm, a little "
        "darker and less saturated than the island, with soft late-afternoon light.")
YARDS = ("Image 1 is a top-down isometric painted map of open country with farm buildings. " + STYLE +
         "Under each group of buildings, paint its yard: trodden bare earth and short worn grass, a few stones, puddles "
         "and straw, with a soft dark shadow on the ground at the foot of every wall and fence, cast towards the lower "
         "left. Keep every building, fence and stump, and everything else in the picture, exactly as in image 1, every "
         "shape in the same place with the same framing.")
FIELDS = ("Image 1 is a top-down isometric painted map of a village. " + STYLE +
          "The very dark striped rectangles are small fields of warm brown ploughed earth with straight furrows and rows "
          "of young green crops, lit by soft afternoon sun, clearly lighter than a shadow. Keep everything else exactly "
          "as in image 1, every shape in the same place with the same framing.")


WILD = LAND.replace("the striped yellow, brown and green rectangles are farm fields with straight furrows and rows of crops; ", "").replace(
    "the lines of small crowns are hedgerows of bushes; ", "").replace(", and every field is edged with a narrow strip of grass", "")


RIVER = ("Image 1 is a top-down isometric painted map: the corner of a village at the lower left, a blue stream leaving it "
         "towards the upper right, and farmland and woods around. " + STYLE +
         "Paint the stream from the village to the upper right edge as the same living stream as inside the village: "
         "clear blue water about one fortieth of the image wide, small ripples and soft light reflections on it, a narrow "
         "darker band of wet earth and grass on both banks, clumps of reeds and a few round stones along the water. "
         "Keep everything else exactly as in image 1, every shape in the same place with the same framing.")


def prompt(slug: str, part: str) -> str:
    if part == "river":
        return RIVER
    if slug == "band1":
        return WILD.format(crown="hundred and twentieth" if part == "whole" else "eightieth")
    if slug.startswith("yards"):
        return YARDS
    if slug.startswith("fields"):
        return FIELDS
    return LAND.format(crown="hundred and twentieth" if part == "whole" else "eightieth")


def main() -> None:
    attempt, n = int(sys.argv[1]), int(sys.argv[2])
    dry = "--dry" in sys.argv
    jobs = [a for a in sys.argv[3:] if not a.startswith("--")]
    cache = I.L.WORK / "g8l-11"
    work = []
    for job in jobs:
        slug, part = job.split("-")
        size = SIZES[part]
        for i in range(n):
            work.append((job, slug, part, size, i, cache / f"{slug}-{part}_a{attempt}c{i}.png"))
    price = max(I.klein_price(*w[3]) for w in work)
    print(json.dumps({"jobs": jobs, "images": len(work), "each": price,
                      "prompts": {j: prompt(*j.split("-")) for j in jobs}}, indent=1))
    if dry:
        return
    if any(w[-1].exists() for w in work):
        sys.exit("an attempt is never re-rolled in place")
    batch = I.reserve(len(work), max(I.RESERVE["klein"], price), f"g8l-11 land a{attempt} {','.join(jobs)}", PROBE)
    batch["expected"] = price if len({I.klein_price(*w[3]) for w in work}) == 1 else None
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            fs = []
            for job, slug, part, size, i, o in work:
                key = f"g8l-11/{job}"
                src = slug[4:] if slug.startswith("band") else slug
                refs = (WORK / f"input-{src}-{part}.png", WORK / "style-farms.png")
                fs.append(pool.submit(flux.generate, slug=key, prompt=prompt(slug, part), out=o, width=size[0],
                                      height=size[1], attempts=1, seed=flux.seed_for(key) + 100 * attempt + i,
                                      references=refs, submitted_log=responses, endpoint=I.KLEIN))
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    print(json.dumps({"made": [w[-1].name for w in work if w[-1].exists()],
                      "missing": [w[-1].name for w in work if not w[-1].exists()], "cost": entry["cost"]}))
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")


if __name__ == "__main__":
    main()
