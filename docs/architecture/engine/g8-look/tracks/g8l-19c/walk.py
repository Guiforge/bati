"""G8L-19c walk pilot (WOW-CHECKLIST rule 5: a walker only with a real painted cycle of 6 to 8 frames): Klein paints the
farmer's walk cycle as one sheet of eight frames after her painted sprite, on flat green.

    python3 -I walk.py paint <attempt>     # 3 candidates, through iso_loop's guard, probe g8l_19c
    python3 -I walk.py sheet <attempt>     # keyed candidates on grey, and each one's eight frames as a strip
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops
ROOT = pathlib.Path(__file__).resolve().parents[6]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_19c"
CACHE = I.L.WORK / "g8l-19c"
SRC = ROOT / "assets/images/village/iso/pieces/villageois_farmer_face.webp"
SIZE = (1024, 512)
GREEN = (0, 180, 0)
PROMPT = ("Image 1 is a hand-painted village woman with a pitchfork, inked like a Belgian comic, on flat green. Paint a "
          "walk cycle of this same woman as an animation sheet: eight frames side by side in two rows of four on a flat "
          "green background, every frame the same woman, same clothes, same colours, same size, same ink line, seen "
          "from the same three-quarter front view, walking toward the lower right. Frame by frame her legs and arms "
          "swing through one full stride: contact, down, passing, up, then the same with the other leg. Her feet stand "
          "on the same ground line in every frame, each frame alone in its own square with green all around it.")


def paint(attempt: int) -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGBA")
    src = src.crop(src.getbbox())
    ref = Image.new("RGBA", (768, 768), GREEN + (255,))
    src.thumbnail((520, 700))
    ref.alpha_composite(src, ((768 - src.width) // 2, 768 - src.height - 30))
    i1 = CACHE / f"walk_in_a{attempt}.png"
    ref.convert("RGB").save(i1)
    jobs = [CACHE / f"walk_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in jobs):
        sys.exit("an attempt is never re-rolled in place")
    each = I.klein_price(*SIZE)
    batch = I.reserve(len(jobs), max(I.RESERVE["klein"], each), f"g8l-19c walk pilot a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            fs = [pool.submit(flux.generate, slug="g8l-19c/walk", prompt=PROMPT, out=o, width=SIZE[0], height=SIZE[1],
                              attempts=1, seed=flux.seed_for("g8l-19c/walk") + 100 * attempt + i, references=(i1,),
                              submitted_log=responses, endpoint=I.KLEIN) for i, o in enumerate(jobs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"made": sum(o.exists() for o in jobs), "cost": entry["cost"]}))


def keyed(p: pathlib.Path) -> Image.Image:
    rgb = Image.open(p).convert("RGB")
    r, g, b = rgb.split()
    lead = ImageChops.subtract(g, ImageChops.lighter(r, b))
    alpha = lead.point(lambda v: 0 if v >= 40 else (255 if v <= 15 else round(255 * (40 - v) / 25)))
    return Image.merge("RGBA", (r, g, b, alpha))


def sheet(attempt: int) -> None:
    rows = []
    for i in range(I.CANDIDATES):
        p = CACHE / f"walk_a{attempt}_c{i}.png"
        if p.exists():
            k = keyed(p)
            bg = Image.new("RGBA", k.size, (70, 74, 66, 255))
            bg.alpha_composite(k)
            rows.append(bg.convert("RGB"))
    s = Image.new("RGB", (SIZE[0], SIZE[1] * len(rows)))
    for j, r in enumerate(rows):
        s.paste(r, (0, j * SIZE[1]))
    s.save(CACHE / f"walk_sheet_a{attempt}.png")
    print(CACHE / f"walk_sheet_a{attempt}.png")


if __name__ == "__main__":
    cmd, rest = sys.argv[1], [int(a) for a in sys.argv[2:]]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    {"paint": lambda: paint(rest[0]), "sheet": lambda: sheet(rest[0])}[cmd]()
