"""R4 fountain mythic: FLUX 3 Image, image 1 = the shipped legendary on magenta (stays). Ledger + 4 $ cap.
    python3 -I paint.py paint <c> [variant]    python3 -I paint.py cut <c>
"""
import importlib.util, json, os, pathlib, sys, time
from PIL import Image

W = pathlib.Path("/home/guiforge/Documents/code/bati-engine-lotC")
sys.path.insert(0, str(W / "scripts/lib"))
import flux  # noqa: E402

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/r4-fountain"
LEDGER = WORK / "ledger.jsonl"
CAP = 4.00
B = W / "content/village/buildings/fountain"

PROMPT = (
    "Image 1 shows the village fountain of an isometric dark-fantasy village game, alone on flat magenta: a wide low "
    "terrace of pale travertine pools on a square of flagstones. Paint the SAME fountain at its next and final rank, "
    "a trophy the player earned: it must read at a glance as a new, prouder and taller monument, never the same pools "
    "tinted gold, while a player still recognises the same pale cream stone with white lime drips and turquoise water. "
    "Keep the same square flagstone plot, the same size, centred where it is, the same front corner, camera, "
    "isometric angle and scale as image 1. {brief} "
    "Paint in the hand of image 1: hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, "
    "thin broken dark-brown ink lines, painted light from the upper left, muted earthy palette, natural pale stone; "
    "gold only as thin bands and small accents. Plain carved mouldings only. No text, no letters, no people. The "
    "background stays one flat untextured pure magenta (#FF00FF) everywhere around the fountain, no halo, no shadow "
    "on the magenta.")
BRIEF = {
    "a": (
        "A grand civic fountain: a wide low octagonal basin of dressed cream stone with a moulded rim, on a ring of "
        "shallow steps filling the plot, and from its centre a stout fluted stone column carrying two stacked round "
        "basins, each smaller and higher, a jet of water rising from the top and spilling over every rim in clear "
        "curtains into the basin below, spray and white foam where it lands, thick white petrified lime crusts and "
        "icicle-like stone drips hanging under each upper basin, plain bronze pipe spouts round the lower rim, deep "
        "turquoise water with reflections, small pale crystals growing on the stone, a low stone bollard at each "
        "corner of the plot with a small brass lantern. The top jet stays in the lower half of the picture."),
    "b": (
        "The most splendid fountain of the realm: a wide low basin of richly carved cream stone with a scalloped "
        "moulded rim and thin gold bands, on a ring of shallow steps filling the plot, a ring of slender water jets "
        "arching inward from the rim toward the centre; from the centre a stout carved stone column wrapped in "
        "flowing white petrified lime carrying three stacked scalloped basins, each smaller and higher, a tall bright "
        "jet of water crowning the top and spilling over every scalloped rim in clear curtains, white foam and spray "
        "where it lands; thick white lime crusts and stone drips under each basin, clusters of pale violet and white "
        "crystals growing from the crusts and glinting, deep turquoise water with reflections, a low carved stone "
        "bollard with a small brass lantern at each corner of the plot. The top jet stays in the lower half of the "
        "picture."),
    "c": (
        "The most splendid fountain of the realm, kept LOW and BROAD: a wide low basin of richly carved cream stone "
        "with a scalloped moulded rim and thin gold bands, on a ring of shallow steps filling the plot, a ring of "
        "slender water jets arching inward from the rim toward the centre; from the centre a short stout carved "
        "stone column wrapped in flowing white petrified lime carrying TWO stacked scalloped basins only, a short jet "
        "of water on top spilling over every rim in clear curtains, white foam where it lands; white lime crusts and "
        "stone drips under each basin, clusters of pale violet and white crystals growing from the crusts, deep "
        "turquoise water with reflections, a low carved stone bollard with a small brass lantern at each corner of "
        "the plot. The whole fountain, top jet included, is wider than twice its height and stays in the lower "
        "third of the picture, like image 1."),
}


def spent() -> float:
    if not LEDGER.exists():
        return 0.0
    return sum(json.loads(l).get("dollars", 0) for l in LEDGER.read_text().splitlines() if l.strip())


def on_magenta(path: pathlib.Path, out: pathlib.Path) -> None:
    im = Image.open(path).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
    bg.alpha_composite(im)
    bg.convert("RGB").save(out)


def paint(c: int, v: str = "a") -> None:
    if spent() > CAP - 0.25:
        sys.exit(f"cap: {spent():.3f} $ of {CAP}")
    WORK.mkdir(parents=True, exist_ok=True)
    ref = WORK / "in_legendary.png"
    on_magenta(B / "legendary.jour.webp", ref)
    out = WORK / f"top_fountain_c{c}.png"
    log: list = []
    t = time.time()
    ok = flux.generate(slug=f"r4-fountain-mythic-c{c}", prompt=PROMPT.format(brief=BRIEF[v]), out=out,
                       width=896, height=1168, attempts=1, references=(ref,), submitted_log=log)
    dollars = sum(float(r.get("cost") or 0) for r in log) / 100
    with LEDGER.open("a") as f:
        f.write(json.dumps({"out": out.name, "variant": v, "ok": ok, "dollars": dollars, "posts": len(log),
                            "raw": log, "seconds": round(time.time() - t)}) + "\n")
    print(json.dumps({"ok": ok, "dollars": dollars, "spent": round(spent(), 4)}))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:]
    if cmd == "paint":
        paint(int(rest[0]), *(rest[1:2]))
    elif cmd == "spent":
        print(spent())
