"""G8L-44: three candidate mythic stages for eight buildings, for the owner to choose from (nothing swapped in).

    python3 -I paint.py gen <building> <attempt> [idx,...] [--dry]  # one Klein job: one candidate per idea (default all three)
    python3 -I paint.py cut <building> <attempt> <idea>              # keyed, set on the shipped mythic's canvas and front corner

Klein only, through iso_loop's guard (reserve / settle), probe g8l_44, 1.00 $ in all and 0.20 $ per building. Image 1
is the shipped mythic on magenta (its canvas cropped to 896 x 1152 from the top: every mythic's painted box fits), so
the edit starts from the right plot, camera and height. Renders in ~/.cache/bati-art-loop/iso/g8l-44.
"""
import concurrent.futures, json, pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib"), str(HERE.parent / "g8l-42")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402
from paint import on_key, despill, regrade  # noqa: E402  (g8l-42's helpers, reused as is)

PROBE = "g8l_44"
CAP, CAP_EACH = 1.70, 0.20  # 1.00 for the candidates, 0.70 more for shipping the picks (2026-11-26)
CACHE = I.L.WORK / "g8l-44"
SPEND = CACHE / "spend.jsonl"
B = ROOT / "content" / "village" / "buildings"
GEN = (896, 1152)

NAMES = {
    "quarry": "stone quarry dug into the ground", "watchtower": "stone watchtower", "druid_grove": "druid grove, a great "
    "sacred oak in a ring of standing stones", "wizard_tower": "wizard's tower", "observatory": "round stone observatory "
    "with a domed roof and a telescope", "barn": "great timber barn with a tall tower", "farm": "farmhouse with a giant "
    "corn stalk on its field", "armory": "armory, a timber and stone hall of weapons with a tower",
}
# what the shipped mythic draws that is vector and must go
REMOVE = {
    "watchtower": "Remove the two long light rays and the dotted ring around the brazier completely. ",
    "observatory": "Remove the pale green ring floating above the dome completely. ",
    "barn": "Remove the swirling ring of dust around the tower completely. ",
    "armory": "Remove the blue rings around the helmet and the blue flames completely. ",
    "druid_grove": "Remove the green glowing sparks. ",
}
IDEAS: dict[str, list[str]] = {
    "quarry": [
        "a monumental crane: a great treadwheel crane of dark timber bound in bronze, standing on a squat tower of pale "
        "dressed stone on the back rim, its bronze-capped jib holding a huge squared block over the stepped pit, two long "
        "red banners hanging from the jib",
        "the standing stone: a great dressed block, tall like an obelisk with a carved mason's mark, raised upright on the "
        "back rim inside a timber scaffold with ropes and wedges, the stepped pit below, a red banner on a pole at each "
        "side corner of the rim",
        "the masons' gate: on the back rim a carved arch of pale dressed stone with a bronze-roofed hoist house on top and "
        "a rope down into the pit, the pit's terraces faced with clean ashlar, neat stacks of polished blocks, red banners "
        "hanging from the arch",
    ],
    "watchtower": [
        "a bronze-clad crown: the top storey wider than the shaft, its parapet clad in bronze plates on stone corbels, a "
        "great brazier in an iron cage with a painted flame on top, two long red banners hanging down the walls, a broader "
        "stone base with buttresses",
        "the beacon keep: the top becomes an open iron cage beacon under a pointed bronze cupola with a gilded finial, a "
        "bronze bell hanging beside it, red pennants on poles at the four corners of the parapet, a stepped stone plinth",
        "the war tower: a timber hoarding gallery around the top with round shields painted red and gold hung on it, a "
        "great bronze signal horn on the parapet, the brazier in an iron basket, long red banners, a stone stair and door "
        "at its foot",
    ],
    "druid_grove": [
        "the twin oak: two massive trunks twisted together into one huge canopy flowering with white and pale gold "
        "blossoms, runes carved into every standing stone and inlaid with gold",
        "the golden henge: the standing stones become a ring of great trilithons, pairs of stones with a lintel across, "
        "carved with runes; the oak behind with a canopy of autumn gold leaves, its trunk more massive",
        "the blossom sanctuary: the oak in full bloom with pink and gold blossoms falling, a carved druid platform with a "
        "small thatched shrine raised in its branches, long green cloth banners hanging from the boughs, spiral carvings "
        "on the stones",
    ],
    "wizard_tower": [
        "the stained-glass dome: the main tower capped by a bronze-ribbed dome of coloured stained glass in deep blue, "
        "amber and red, green copper (verdigris) conical roofs on the side turret, gilded finials",
        "the balconied spire: a second tier of carved wooden balconies around the upper storey with purple and gold "
        "banners hanging from them, the roofs of green copper (verdigris), gilded finials",
        "the bridged towers: the side turret joined to the main tower by a covered stone bridge high up, roofs of bronze, "
        "tall arched stained-glass windows in the upper storey, a long banner hanging from the bridge",
    ],
    "observatory": [
        "the gilded dome: the dome clad in gilded brass panels with dark ribs, a much larger brass telescope with bronze "
        "rings and a counterweight, a gilded star finial",
        "the stained-glass wing: a lower stone wing added at the tower's side with a great round stained-glass window in "
        "deep blue and gold and a slate roof, the dome in bronze, the brass telescope larger",
        "the verdigris dome: the dome of green copper (verdigris) with gilded ribs and a gilded star on top, a walled stone "
        "terrace around the tower's foot, long deep blue banners with gold stars hanging down the tower",
    ],
    "barn": [
        "the gilded roof: keep the tall tower; the barn and tower roofs of gilded copper with warm highlights, a great "
        "gilded weathervane of a rooster on the tower's top, red banners hanging from the gables",
        "the harvest hall: keep the tall tower; the barn's timbers painted deep red with carved gilded bargeboards, a great "
        "golden wheat sheaf carved on the front gable, the loft doors open and overflowing with hay, pennants on the tower",
        "the bell tower: keep the tall tower; the roofs of green copper (verdigris), a bronze bell hanging in an open "
        "belfry at the tower's top, garlands of wheat and long banners hanging from the eaves",
    ],
    "farm": [
        "the golden ears: the giant corn stalk carries massive shining golden ears, and a second giant stalk stands beside "
        "it, the ladder between them, baskets of golden corn at their feet",
        "the gilded windmill: a small stone windmill with gilded sails stands at the field's edge on the left corner of the "
        "plot, the giant corn stalk with golden ears behind the house",
        "the harvest crown: the giant corn stalk crowned with a woven straw crown and wrapped with long red and gold "
        "ribbons, the field around it golden wheat, golden pumpkins heaped by the house",
    ],
    "armory": [
        "the giant helm: a giant knight's helm of bronze and gold, painted metal with soft highlights, crowning the tower, "
        "two standards on poles beside it, gilded shields hung on the walls",
        "the shield wall: the tower crowned by a great gilded shield with crossed bronze swords behind it, gilded round "
        "shields hung along the walls, tall red standards on poles at the front corners",
        "the arsenal keep: the tower made a crenellated keep with a bronze pyramid roof, a great red banner with a golden "
        "lion hanging from it, gilded crossed spears and shields as trophies on the walls",
    ],
}
# attempt 2, after reading attempt 1: what the idea lost (the obelisk twice the crane's height, the stones repainted as
# wooden crates, a dome left a cone, a wing that came out as a door, one stalk where two were asked)
REWORD: dict[tuple[str, int], str] = {
    ("quarry", 1): "the standing stone: a great dressed block of pale stone, about as tall as the crane in image 1 and "
    "never taller, standing upright like a short thick obelisk with a carved mason's mark, held in a low timber scaffold "
    "with ropes and wedges on the back rim, the stepped pit below, a red banner on a pole at each side corner of the rim",
    ("druid_grove", 1): "the golden henge: the standing stones stay grey weathered stone, but the tallest ones become "
    "trilithons, two upright stones with a stone lintel across, carved with runes; the oak behind with a canopy of "
    "autumn gold leaves, its trunk more massive",
    ("wizard_tower", 0): "the stained-glass dome: the main tower's pointed roof replaced by a round onion dome made of "
    "stained glass panes in deep blue, amber and red set between bronze ribs, clearly visible, a gilded finial on top; "
    "the side turret's cone roof of green copper (verdigris)",
    ("observatory", 1): "the stained-glass wing: a second, lower building of stone, half as tall as the tower, attached "
    "to the tower's left side inside the plot, its front wall pierced by a great round stained-glass rose window in deep "
    "blue and gold, a slate roof; the dome of bronze; the brass telescope larger",
    ("farm", 0): "the golden ears: two giant corn stalks side by side behind the house, each carrying massive shining "
    "golden ears as big as the house's door, the ladder between them, baskets of golden corn at their feet",
    ("farm", 1): "the gilded windmill: a stone windmill as tall as the house, with gilded sails, stands at the left "
    "corner of the plot at the field's edge; the giant corn stalk with golden ears behind the house",
}
# attempt 3: the block came out twice the crane's height again, and the farm kept one stalk
REWORD3: dict[tuple[str, int], str] = {
    ("quarry", 1): "the great block: a huge cube of dressed pale stone, wider than it is tall, with a carved mason's "
    "mark, set on timber rollers on the back rim where the crane stood, ropes and wedges around it, the stepped pit "
    "below, a red banner on a pole at each side corner of the rim; nothing on the plot is taller than the crane in "
    "image 1",
    ("farm", 0): "the golden ears: the giant corn stalk carries massive shining golden ears, and a second giant corn "
    "stalk, just as tall, stands on the right corner of the field in front of the first one; baskets of golden corn at "
    "their feet",
}
EDIT = ("Image 1 is a hand-painted isometric {name} on a flat magenta background, the top rank of a building a hero earns "
        "over years. Repaint it as its grandest, proudest version, a trophy that reads at a glance: {idea}. Keep exactly the "
        "same ground plot (its place, size and outline), the same camera and the same scale; the building is no taller "
        "than in image 1 and no wider: its highest point stays where image 1's is. {remove}Same ink as image 1, hand "
        "painted like a Belgian comic, nothing vector: no glow, no rings, no rays, no sparkles, no coloured lines, no "
        "neon. Gold, bronze and copper are painted metal with soft highlights and dark ink. Muted palette, light from "
        "the upper left, soft shadows to the lower right. The background stays flat pure magenta.")
FLAT = " The background is one flat untextured pure magenta (#FF00FF) everywhere, as in image 1."  # attempt 1 left two pink, textured


def prompt(b: str, i: int, attempt: int = 1) -> str:
    idea = IDEAS[b][i] if attempt == 1 else REWORD.get((b, i), IDEAS[b][i])
    idea = REWORD3.get((b, i), idea) if attempt > 2 else idea
    return EDIT.format(name=NAMES[b], idea=idea, remove=REMOVE.get(b, "")) + (FLAT if attempt > 1 else "")


def spent_on(b: str) -> float:
    if not SPEND.exists():
        return 0.0
    return sum(e["cost"] for e in map(json.loads, SPEND.read_text().splitlines()) if e["building"] == b)


def spent_all() -> float:
    return sum(e["cost"] for e in map(json.loads, SPEND.read_text().splitlines())) if SPEND.exists() else 0.0


def source(b: str) -> pathlib.Path:
    """The shipped mythic on magenta, its canvas cropped (or padded) to GEN from the top: the anchor stays put."""
    im = Image.open(B / b / "mythic.jour.webp").convert("RGBA")
    box = im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    assert box[3] <= GEN[1], (b, box)  # every painted box fits the crop
    out = CACHE / f"in_{b}.png"
    on_key(im.crop((0, 0) + GEN)).save(out)
    return out


def gen(b: str, attempt: int, which: list[int], dry: bool, texts: dict | None = None, ref: pathlib.Path | None = None) -> None:
    """`texts` and `ref` given: a push or a new building (ship.py), image 1 is `ref` instead of the shipped mythic."""
    texts = texts or {i: prompt(b, i, attempt) for i in which}
    if dry:
        print(json.dumps(texts, indent=1))
        return
    CACHE.mkdir(parents=True, exist_ok=True)
    each = I.klein_price(*GEN)
    room = len(which) * max(I.RESERVE["klein"], each)
    if spent_on(b) + room > CAP_EACH or spent_all() + room > CAP:
        sys.exit(f"cap: {b} {spent_on(b):.3f} / all {spent_all():.3f} spent, {room:.2f} more would pass")
    outs = {i: CACHE / f"{b}_a{attempt}_i{i}.png" for i in which}
    if any(o.exists() for o in outs.values()):
        sys.exit("an attempt is never re-rolled in place")
    ref = ref or source(b)
    batch = I.reserve(len(which), max(I.RESERVE["klein"], each), f"g8l-44/{b}", PROBE)
    batch["expected"] = each
    responses: list = []
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(which)) as pool:
            fs = [pool.submit(flux.generate, slug=f"g8l-44/{b}_{i}", prompt=texts[i], out=outs[i], width=GEN[0],
                              height=GEN[1], attempts=1, seed=flux.seed_for(f"g8l-44/{b}_{i}") + 100 * attempt,
                              references=(ref,), submitted_log=responses, endpoint=I.KLEIN) for i in which]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
        with SPEND.open("a") as fh:
            fh.write(json.dumps({"building": b, "attempt": attempt, "ideas": which, "cost": entry["cost"]}) + "\n")
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    print(json.dumps({"building": b, "attempt": attempt, "cost": entry["cost"], "building_total": round(spent_on(b), 4),
                      "all": round(spent_all(), 4), "made": [str(o) for o in outs.values() if o.exists()]}))


def key(im: Image.Image) -> Image.Image:
    """Klein left some backgrounds pink and textured instead of flat magenta, which g8l-42's fixed thresholds keep
    half opaque. The key here is measured on each image: k = min(r - g, b - g), the background's k read on its border,
    and only the background-like pixels connected to the border cut (a purple pane inside the building stays)."""
    im = im.convert("RGB")
    r, g, bl = im.split()
    k = ImageChops.darker(ImageChops.subtract(r, g), ImageChops.subtract(bl, g))
    w, h = im.size
    border = sorted(k.getpixel(p) for p in [(x, 0) for x in range(0, w, 4)] + [(0, y) for y in range(0, h, 4)]
                    + [(w - 1, y) for y in range(0, h, 4)])
    kb = border[len(border) // 2]
    cb = tuple(sorted(im.getpixel(p)[c] for p in [(x, 0) for x in range(0, w, 8)])[w // 16] for c in range(3))
    d = ImageChops.difference(im, Image.new("RGB", im.size, cb))
    near = ImageChops.lighter(ImageChops.lighter(d.getchannel(0), d.getchannel(1)), d.getchannel(2))
    if kb > 40:  # magenta, flat or textured: keyed on k
        lo, hi = kb * 0.35, kb * 0.65
        bgish = k.point(lambda v: 255 if v > lo else 0)
        soft = k.point(lambda v: 0 if v >= hi else 255 if v <= lo else int(255 * (hi - v) / (hi - lo)))
        hole = ImageChops.multiply(near.point(lambda v: 255 if v < 50 else 0), k.point(lambda v: 255 if v > kb * 0.6 else 0))
    else:  # a dull pink (the push round): keyed on the distance to the background's own colour
        assert kb > 15, f"background not magenta-like (k {kb})"
        bgish = near.point(lambda v: 255 if v < 60 else 0)
        soft = near.point(lambda v: 0 if v <= 40 else 255 if v >= 75 else int(255 * (v - 40) / 35))
        hole = near.point(lambda v: 255 if v < 32 else 0)
    pad = Image.new("L", (w + 2, h + 2), 255)
    pad.paste(bgish, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    outside = pad.crop((1, 1, w + 1, h + 1)).point(lambda v: 255 if v == 128 else 0)
    a = ImageChops.lighter(soft, ImageChops.invert(outside))  # opaque unless outside, soft at the edge
    # enclosed holes (between a tower and its turret, inside a crane's frame): cut only where the colour is the
    # background's own, so a purple pane stays
    a = ImageChops.darker(a, ImageChops.invert(hole.filter(ImageFilter.MaxFilter(3))))
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = im.convert("RGBA")
    out.putalpha(a)
    return out


def cut(b: str, attempt: int, i: int, dx: int = 0, dy: int = 0) -> pathlib.Path:
    """Keyed and put on the shipped mythic's canvas; its front corner (lowest opaque row) set on the mythic's."""
    ship = Image.open(B / b / "mythic.jour.webp").convert("RGBA")
    ref = ship.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    src = key(Image.open(CACHE / f"{b}_a{attempt}_i{i}.png").resize(GEN, Image.LANCZOS))
    got = src.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    out = Image.new("RGBA", ship.size, (0, 0, 0, 0))
    out.paste(src, (dx, ref[3] - got[3] + dy), src)
    # the fringe only: g8l-42's despill greys any purple, which would take the stained glass
    a = out.getchannel("A")
    edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                               ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
    out = Image.composite(despill(out.copy()), out, edge)
    if b == "quarry":
        out = regrade(out)  # Klein's earth is more orange and brighter than the yard's (G8L-42)
    dest = CACHE / f"{b}_a{attempt}_i{i}.cut.webp"
    out.save(dest, "WEBP", quality=90, method=6)
    print(json.dumps({"cut": str(dest), "shift": [dx, ref[3] - got[3] + dy]}))
    return dest


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN
    if args[0] == "gen":
        gen(args[1], int(args[2]), [int(x) for x in args[3].split(",")] if len(args) > 3 else [0, 1, 2], "--dry" in sys.argv)
    elif args[0] == "cut":
        cut(args[1], int(args[2]), int(args[3]), *(int(x) for x in args[4:6]))
