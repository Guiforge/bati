"""G8L-30: Klein paint-overs of ground patches that are not a building's yard (the camp's clearing, the stakes, the
monument's square), in context, through iso_loop's guard. paint.py's procedure: one image, the hint (the live ground
with the area tinted a flat brown), sent under Klein's first tier, 3 candidates, one reserve/settle per job, probe
g8l_30, renders in the art-loop cache. No chained edit: every call starts from the engine's own ground.

    python3 -I paint_ground.py <attempt> <job> [--dry]
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_30"
CACHE = I.L.WORK / "g8l-30"
FRAME = ("Image 1 is a small piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: "
         "grass, paths and a flat muted brown patch. ")
KEEP = ("Drawn with the same fine dark ink marks as the grass. Keep everything outside the patch exactly as it is: the "
        "same grass, paths, stones and colours, the same camera and framing.")
JOBS = {
    "camp": FRAME + (
        "Paint the brown patch as a wide trodden clearing of warm packed earth, lighter and warmer than the grass "
        "around it, with soft grey ash and soot darkening toward the middle and a few small stones. Along its upper "
        "edge, the side nearest the top of the image, lie two thick logs laid as seats, two short tree stumps and a "
        "rough plank bench, all turned toward the middle of the clearing, each about one tenth of the patch wide. The "
        "worn earth paths that reach the clearing widen as they enter it and blend into it. The middle of the "
        "clearing stays open bare earth. It has an irregular edge where tufts of grass grow over it. No fire, no "
        "building, no people. ") + KEEP,
    # level 1's plots of the buildings to come: stakes, rope and turned earth in place of G8L-03's pale string
    "stakes": FRAME + (
        "Paint the brown patch as a small plot of land marked out for building: rough freshly turned dark earth in "
        "uneven clods with tufts of grass left standing in it. Short crooked wooden stakes are driven in at its four "
        "corners, joined by a slack brown hemp rope that sags between them and lies broken on the ground on one side. "
        "The rope is thin and dark, half hidden by grass. It has an irregular edge where grass grows over it. No "
        "building, no fence, no people. ") + KEEP,
    # levels 10 to 12: the monument's square at (-3, -5), paved and clear, met by the north street
    "square": FRAME + (
        "Paint the brown patch as a small town square paved with large worn pale grey flagstones laid in irregular "
        "courses, moss and grass in the joints, the edge stones broken and sunk into the grass. Where the dirt road "
        "reaches the patch, it runs onto the paving. The square is empty and clear: no statue, no building, no "
        "people, no objects. ") + KEEP,
    # level 1 to 3: over the ghost well and dead track the terrain sprite keeps at the well's old plot
    "oldwell": ("Image 1 is a small piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: "
                "trees, grass and a flat muted brown patch. Paint the brown patch as the same rough wild grass as the "
                "ground around it, tall tufts, a few ferns and small stones, continuous with its surroundings so that "
                "the patch can no longer be told apart. No path, no well, no stones in a ring, no planks. ") + KEEP,
}
JOB_PROMPT = {"stakes_forge": "stakes", "stakes_fountain": "stakes"}  # a job painted with another's prompt


def one(attempt: int, job: str) -> dict:
    hint = Image.open(CACHE / f"{job}.hint.png")
    # under Klein's first tier (768 x 768, 0.008 $) with a margin, as paint.py
    f = min(2.0, (0.97 * 768 * 768 / (hint.width * hint.height)) ** 0.5)
    size = (int(hint.width * f / 16) * 16, int(hint.height * f / 16) * 16)
    i1 = CACHE / f"in_{job}_a{attempt}.png"
    outs = [CACHE / f"{job}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        return {"job": job, "skipped": "an attempt is never re-rolled in place"}
    hint.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    assert each == 0.008, (size, each)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-30 {job} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-30/{job}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=JOBS[JOB_PROMPT.get(job, job)], out=o, width=size[0], height=size[1],
                              attempts=1, seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,),
                              submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for fu in fs:
                fu.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return {"job": job, "size": size, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    attempt, job = int(args[0]), args[1]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if "--dry" in sys.argv:
        print(JOBS[JOB_PROMPT.get(job, job)])
        return
    print(json.dumps(one(attempt, job)), flush=True)


if __name__ == "__main__":
    main()
