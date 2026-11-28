"""G8L-24 pass 2: the ritual's art, painted by Klein through iso_loop's guard (reserve, settle; probe g8l_24).

    python3 -I paint.py <attempt> <job> [--dry]

Jobs: scaffold_s, scaffold_m, scaffold_l (day, on inputs.py's layouts), dust (the day sheet), burst (the light),
and night_<x> (an edit of a chosen day cut, `night_in/<x>.png`, into its night palette). 3 candidates a job, one
image each call, 752 x 752 (under Klein's first tier). Renders land in ~/.cache/bati-art-loop/iso/g8l-24, never
in the repo; cut.py keys and ships the chosen ones.
"""
import concurrent.futures, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_24"
CACHE = I.L.WORK / "g8l-24"
SIZE = (752, 752)
GREEN = "Keep the flat, evenly lit pure chroma green (#00FF00) background to every edge, with no shadow or ground on it."
HAND = ("Drawn like a Belgian comic: confident dark ink outlines, flat muted earthy colours with hard-edged shadows, "
        "light from the upper left, the right-hand faces in shadow. Unsigned and wordless.")
SITE = ("Image 1 is a rough layout on a chroma green background: a grey block standing on a small brown diamond of "
        "earth. Paint, in the same place and at the same size, a block entirely wrapped in a large weathered canvas "
        "sheet of dull oatmeal linen, patched, with darker rain stains, hanging in heavy folds and tied down with "
        "ropes; around it a timber scaffold of rough unbarked wooden poles lashed together with rope, two levels of "
        "narrow plank walkways, a short wooden ladder leaning on it, and at its foot on the brown earth a few loose "
        "planks, a coil of rope and a wooden bucket. Nothing of the block shows through the canvas. ")
PROMPTS = {
    "scaffold_s": SITE + "It is tall and narrow. " + HAND + " " + GREEN,
    "scaffold_m": SITE + HAND + " " + GREEN,
    "scaffold_l": SITE + "It is wide and low. " + HAND + " " + GREEN,
    "dust": ("Image 1 is a layout on a chroma green background: four soft brown-grey blobs. Paint each blob as its "
             "own puff of dry earth dust thrown up from the ground: soft rounded billows of dull ochre-brown and "
             "grey-brown dust, dense and darker at the bottom, paler and thinner toward the top where it frays out, "
             "a few small clods and grit flying at the edges. A fine dark ink line only along the lower billows, none "
             "on the thin top. Earthy and desaturated: no pink, no peach, no orange. Light from the upper left. Four "
             "separate puffs, one in each quarter, not touching. Unsigned and wordless. " + GREEN),
    "burst": ("Image 1 is a soft pale glow on a black background. Paint it as a burst of warm light, by hand: soft "
              "broad rays of warm golden light spreading from the centre, golden dust motes and small specks of "
              "settling dust drifting in the rays, brightest pale warm gold at the centre, fading to nothing well "
              "before the edges. Visible brush strokes, no hard circle, no lens flare, no star sparkle. Pure black "
              "background to every edge. Unsigned and wordless."),
}
NIGHT = ("Image 1 is a hand-painted object on a chroma green background. Paint the same picture at night: keep every "
         "shape, line and position exactly; only the palette changes. Deep blue-grey shadows, a cold pale moonlight "
         "catching the top edges from the upper left, the colours dulled and darker, no lamp, no fire, no warm light. "
         + GREEN)
INPUTS = {"scaffold_s": "scaffold_s.layout.png", "scaffold_m": "scaffold_m.layout.png",
          "scaffold_l": "scaffold_l.layout.png", "dust": "dust.layout.png", "burst": "burst.layout.png"}


def one(attempt: int, job: str) -> dict:
    night = job.startswith("night_")
    i1 = CACHE / ("night_in" / pathlib.Path(job[6:] + ".png") if night else pathlib.Path(INPUTS[job]))
    text = NIGHT if night else PROMPTS[job]
    outs = [CACHE / f"{job}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        return {"job": job, "skipped": "an attempt is never re-rolled in place"}
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-24 {job} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-24/{job}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=text, out=o, width=SIZE[0], height=SIZE[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return {"job": job, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    attempt, jobs = int(args[0]), args[1:]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if "--dry" in sys.argv:
        print(json.dumps({j: PROMPTS.get(j, NIGHT) for j in jobs}, indent=1))
        return
    for j in jobs:
        print(json.dumps(one(attempt, j)), flush=True)


if __name__ == "__main__":
    main()
