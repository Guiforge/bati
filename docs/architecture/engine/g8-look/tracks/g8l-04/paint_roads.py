"""G8L-04: one Klein batch painting the G8L-04 roads onto the painted meadow, through iso_loop's guard.

    python3 paint_roads.py <input png> <farm-ref png> <out dir> <attempt> [--dry]
3 candidates at 1712 x 1760 (Klein 2K tier), probe g8l_04_roads. Renders land in the art-loop cache, then are
copied with their sidecars into <out dir>. The prompt is the spike's ROADS_R2 with its square sentence for cobbles.
"""
import concurrent.futures, json, pathlib, shutil, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

SIZE = (1712, 1760)
PROBE = "g8l_04_roads"
STYLE = ("Image 2 shows the painting style to copy: hand-painted grass in olive and warm green with small tufts, tiny "
         "wildflowers, patches of bare earth and small pebbles, drawn with fine dark ink marks. ")
PROMPT = ("Image 1 is a painted top-down isometric village ground with flat light-brown bands and a grey checkered "
          "square laid on it. " + STYLE +
          "The bands are dirt roads of different importance: paint each one as a packed light earth path like the "
          "path in image 2, with faint cart ruts on the widest ones, pebbles along the sides and grass tufts biting "
          "into the edges; the narrow ones are trodden footpaths that thin out toward their ends. Follow exactly the "
          "same lines and widths as the bands of image 1, with the same curves and the same ends. The grey checkered "
          "square becomes uneven worn cobblestones with earth in the joints, the same shape and size. Keep everything "
          "else in image 1 exactly as it is: the grass, the stream, the hedges, the plain, every colour and every "
          "shape in the same place, with the same framing.")


def main() -> None:
    src, ref, out_dir, attempt = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3]), int(sys.argv[4])
    cache = I.L.WORK / "g8l-04-roads"
    outs = [cache / f"roads_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    print(json.dumps({"prompt": PROMPT, "refs": [src.name, ref.name], "size": SIZE, "each": I.klein_price(*SIZE)}, indent=1))
    if "--dry" in sys.argv:
        return
    if any(o.exists() for o in outs):
        sys.exit("an attempt is never re-rolled in place")
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], I.klein_price(*SIZE)), f"g8l-04 roads a{attempt}", PROBE)
    batch["expected"] = I.klein_price(*SIZE)
    responses: list = []
    slug = "g8l-04/roads"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=SIZE[0], height=SIZE[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(src, ref),
                              submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    out_dir.mkdir(parents=True, exist_ok=True)
    for o in outs:
        if o.exists():
            shutil.copy(o, out_dir / o.name)
            shutil.copy(o.with_suffix(".json"), out_dir / o.with_suffix(".json").name)
    print(json.dumps({"made": [o.name for o in outs if o.exists()], "cost": entry["cost"]}))
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")


if __name__ == "__main__":
    main()
