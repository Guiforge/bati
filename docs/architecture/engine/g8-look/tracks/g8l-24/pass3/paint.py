"""G8L-24 pass 3: the ritual's art, painted by Klein through iso_loop's guard (reserve, settle; probe g8l_24).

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
CACHE = I.L.WORK / "g8l-24" / "p3"
SIZE = (752, 752)
GREEN = "Keep the flat, evenly lit pure chroma green (#00FF00) background to every edge, with no shadow or ground on it."
HAND = ("Drawn like a Belgian comic: confident dark ink outlines, flat muted earthy colours with hard-edged shadows, "
        "light from the upper left, the right-hand faces in shadow. Unsigned and wordless.")
SITE = ("Image 1 is a rough layout on a chroma green background: a grey block on a small brown diamond of earth, with "
        "brown poles standing around it at uneven heights. Paint, in the same place and at the same size, a block wrapped "
        "in a large weathered canvas of dull oatmeal linen, patched and rain-stained, that hangs from rope rails between "
        "the poles and sags in deep folds, with a ragged hem near the ground and dark gaps where it does not meet; the "
        "canvas drapes over a rope ridge, so there is no flat top and no box edge anywhere. The poles are rough unbarked "
        "timber of uneven heights, some leaning, lashed together with rope at every crossing, with narrow plank walkways "
        "at two levels, a short ladder, and at the foot on the brown earth a few planks, a coil of rope and a bucket. "
        "Nothing of the block shows. ")
PROMPTS = {
    "scaffold_s": SITE + "It is tall and narrow. " + HAND + " " + GREEN,
    "scaffold_m": SITE + HAND + " " + GREEN,
    "scaffold_l": SITE + "It is wide. " + HAND + " " + GREEN,
    "dust": ("Image 1 is a layout on a chroma green background: three soft brown-grey blobs, small to large, left to "
             "right. Paint them as three moments of the same puff of dry earth dust rising from the ground: on the left "
             "a small low curl just thrown up, in the middle a full billowing cloud of soft rounded curls, on the right "
             "the same cloud thinning and drifting apart. Soft feathered edges that fade into the background, no "
             "outline, no hard edge, no spikes, no straw. Earthy dull ochre-brown and grey-brown, denser and darker at "
             "the bottom, paler and thinner at the top. Light from the upper left. Unsigned and wordless. " + GREEN),
}
POLES = ("Image 1 is a hand-painted timber scaffold wrapped in canvas, on a chroma green background. Paint the same "
         "scaffold with the canvas taken away: keep every pole, rope lashing, walkway, ladder, plank, rope coil and "
         "bucket exactly in place, at the same size, and show only the empty frame of poles with the green background "
         "through it. " + HAND + " " + GREEN)
NIGHT = ("Image 1 is a hand-painted object on a chroma green background. Paint the same picture at night: keep every "
         "shape, line and position exactly; only the palette changes. Deep dark blue-grey shadows, the colours dulled "
         "and much darker, the outlines stay dark ink with no pale rim light and no light edge anywhere, no lamp, no "
         "fire, no warm light. " + GREEN)
INPUTS = {"scaffold_s": "scaffold_s.layout.png", "scaffold_m": "scaffold_m.layout.png",
          "scaffold_l": "scaffold_l.layout.png", "dust": "dust.layout.png"}


def one(attempt: int, job: str) -> dict:
    edit = job.split("_", 1)[0] in ("night", "poles")
    i1 = CACHE / ("edit_in" / pathlib.Path(job.split("_", 1)[1] + ".png") if edit else pathlib.Path(INPUTS[job]))
    text = NIGHT if job.startswith("night_") else POLES if job.startswith("poles_") else PROMPTS[job]
    outs = [CACHE / f"{job}_a{attempt}_c{i}.png" for i in range(2 if "_" in job and job.split("_", 1)[0] in ("night", "poles") else I.CANDIDATES)]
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
        print(json.dumps({j: PROMPTS.get(j, POLES if j.startswith("poles_") else NIGHT) for j in jobs}, indent=1))
        return
    for j in jobs:
        print(json.dumps(one(attempt, j)), flush=True)


if __name__ == "__main__":
    main()
