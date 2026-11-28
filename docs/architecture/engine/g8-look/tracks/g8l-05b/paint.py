"""G8L-05b: Klein night repaints of building sprites with lit windows, through iso_loop's guard.

    python3 -I paint.py <attempt> <building:stage> ... [--dry]

Per sprite: 3 candidates (iso_loop.CANDIDATES), flux-3-image-klein, image 1 = the shipped night sprite on black (the
05a relight with the 05b pool rim), image 2 = its day painting on black. One reserve/settle per sprite, probe g8l_05b.
Renders land in the art-loop cache (~/.cache/bati-art-loop/iso/g8l-05b), never in the repo; paste.py pastes the
chosen candidate under the hand.json discs. The size sent is the sprite's rounded to 16 px, resized back on paste.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_05b"
CACHE = I.L.WORK / "g8l-05b"
PROMPT = ("Image 1 is a hand-painted building at night, inked like a Belgian comic, on a black background. Image 2 is "
          "the same building by day, to show where its windows and open doorways are. Keep image 1 exactly: the same "
          "outline, roof, walls, timber and stones, the same moonlit blue colours and the same camera. Only the glass "
          "of each window and the dark inside of each open doorway change: a steady lamp behind the glass, warm amber, "
          "fills each pane, brightest at its centre, with the dark wooden frame and mullions kept. A soft warm glow "
          "falls from each opening onto the wall right around it, about one thirtieth of the image wide. Closed wooden "
          "doors keep their wood. No flames, no new objects. Black background.")


def flat(src: pathlib.Path, out: pathlib.Path, size: tuple[int, int]) -> None:
    im = Image.open(src).convert("RGBA")
    bg = Image.new("RGBA", im.size, (0, 0, 0, 255))
    bg.alpha_composite(im)
    bg.convert("RGB").resize(size, Image.LANCZOS).save(out)


def one(attempt: int, b: str, stage: str) -> dict:
    src = ROOT / "content/village/buildings" / b
    w, h = Image.open(src / f"{stage}.jour.webp").size
    size = (round(w / 16) * 16, round(h / 16) * 16)
    CACHE.mkdir(parents=True, exist_ok=True)
    i1, i2 = CACHE / f"in_{b}_{stage}_a{attempt}_night.png", CACHE / f"in_{b}_{stage}_a{attempt}_day.png"
    outs = [CACHE / f"{b}_{stage}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        return {"sprite": f"{b}:{stage}", "skipped": "an attempt is never re-rolled in place"}
    flat(src / f"{stage}.nuit.webp", i1, size)
    flat(src / f"{stage}.jour.webp", i2, size)
    each = I.klein_price(*size)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-05b {b} {stage} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-05b/{b}_{stage}"
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=PROMPT, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1, i2), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return {"sprite": f"{b}:{stage}", "made": sum(o.exists() for o in outs), "cost": entry["cost"]}


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    attempt, items = int(args[0]), [a.split(":") for a in args[1:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN  # the endpoint, checked before any call
    if "--dry" in sys.argv:
        print(json.dumps({"prompt": PROMPT, "items": items, "each": [I.klein_price(896, 1152)]}, indent=1))
        return
    total = 0.0
    for b, s in items:
        r = one(attempt, b, s)
        total += r.get("cost", 0)
        print(json.dumps(r), flush=True)
    print(json.dumps({"total": round(total, 4)}))


if __name__ == "__main__":
    main()
