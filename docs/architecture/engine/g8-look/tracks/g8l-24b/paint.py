"""G8L-24b: the scaffold at night with a lit lantern and hanging ropes, Klein edits of pass 3's chosen day scaffolds,
through iso_loop's guard (reserve, settle; probe g8l_24b, capped at 0.80 $ by the brief).

    python3 -I paint.py <attempt> night_s night_m night_l [--dry]

Image 1 is pass 3's chosen day render (on chroma green, ~/.cache/bati-art-loop/iso/g8l-24/p3). 2 candidates a job,
752 x 752 (under Klein's first tier). Renders land in ~/.cache/bati-art-loop/iso/g8l-24b; cut.py ships them.
"""
import concurrent.futures, json, pathlib, sys
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_24b"
CAP = 0.80
SRC = I.L.WORK / "g8l-24" / "p3"
CACHE = I.L.WORK / "g8l-24b"
SIZE = (752, 752)
DAY = {"s": "scaffold_s_a1_c0", "m": "scaffold_m_a1_c2", "l": "scaffold_l_a1_c1"}
NIGHT = ("Image 1 is a hand-painted timber scaffold wrapped in canvas, on a chroma green background. Paint the same "
         "scaffold at night, keeping every pole, plank, ladder and fold of canvas in place and at the same size. Add one "
         "small iron lantern hanging by a short rope from the front pole at the height of the lower walkway, its flame "
         "lit, throwing a warm amber glow on the canvas and poles right around it, the glow fading softly into the dark. "
         "Add three or four loose ropes hanging down in slack loops from the top rail along the front. Away from the "
         "lantern the colours are deep and dull: dark umber timber, the canvas a dim warm grey-brown, never blue. Drawn "
         "like a Belgian comic: confident dark ink outlines, flat muted colours, no pale rim light. Unsigned and wordless. "
         "Keep the flat, evenly lit pure chroma green (#00FF00) background to every edge, with no shadow or ground on it.")


def spent() -> float:
    data = json.loads(I.L.BUDGET.read_text()) if hasattr(I.L, "BUDGET") else {}
    return float(data.get(PROBE, 0.0))


def one(attempt: int, job: str) -> dict:
    cls = job.split("_", 1)[1]
    i1 = SRC / f"{DAY[cls]}.png"
    outs = [CACHE / f"{job}_a{attempt}_c{i}.png" for i in range(2)]
    if any(o.exists() for o in outs):
        return {"job": job, "skipped": "an attempt is never re-rolled in place"}
    each = I.klein_price(*SIZE)
    CACHE.mkdir(parents=True, exist_ok=True)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-24b {job} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-24b/{job}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=NIGHT, out=o, width=SIZE[0], height=SIZE[1], attempts=1,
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
        print(json.dumps({"price_each": I.klein_price(*SIZE), "reserve_each": I.RESERVE["klein"], "jobs": jobs}))
        return
    for j in jobs:
        print(json.dumps(one(attempt, j)), flush=True)


if __name__ == "__main__":
    main()
