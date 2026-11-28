"""G8L-16 (from G8L-15c): Klein paint-overs of each trophy's yard, in context, through iso_loop's guard.

    python3 -I paint.py <attempt> [building ...] [--dry]

Per building: 3 candidates (iso_loop.CANDIDATES), flux-3-image-klein, one image: hint.py's ground crop with the yard
area tinted a flat muted brown, sent at up to twice its size, under Klein's first tier (rounded down to 16 px). One reserve/settle per building, probe
g8l_16. Renders land in the art-loop cache (~/.cache/bati-art-loop/iso/g8l-16), never in the repo; cut.py keeps the
chosen candidate under the yard mask only, so the ground around stays the engine's. No chained edit: every call starts
from the engine's own ground.
"""
import concurrent.futures, json, os, pathlib, sys
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(ROOT / "scripts" / "iso"), str(ROOT / "scripts" / "lib")]
import iso_loop as I  # noqa: E402
import flux  # noqa: E402

PROBE = "g8l_18c"
CACHE = I.L.WORK / "g8l-18c"
IN = CACHE / os.environ.get("ENGINE_YARD_INPUTS", "inputs")  # G8L-16 on wave4: inputs-w4
# What each yard is made of, named by its visible parts, never by the building's trade.
YARDS = {
    "archery_range": "trodden pale straw scattered thinly over dry earth, a few loose straw bundles",
    "armory": "packed grey gravel with a few flat iron-grey stones",
    "barn": "packed brown earth with wisps of straw and a few hoof prints",
    "campfire": "bare earth with soft grey ash patches and a loose ring of small stones",
    "castle_wall": "packed earth and loose grey stones fallen along a line",
    "champion_arena": "pale raked sand with faint rake lines",
    "dragon_lair": "scorched dark earth with black cracks and scattered pale rubble",
    "druid_grove": "deep moss and small pale stones half sunk in the grass, a few fallen leaves",
    "farm": "dark loamy earth with straw wisps and a few cabbage leaves",
    "forge": "dark trodden earth with soot stains, scattered black cinders and one squat grey stone block",
    "fountain": "pale worn paving stones, damp and darker toward the middle",
    "heroes_hall": "trodden earth with a few sunken flat flagstones and grass between them",
    "high_road": "worn rounded cobbles with grass in the joints",
    "observatory": "pale worn flagstones laid in a rough circle",
    "quarry": "pale stone chips and grit on dusty earth",
    "tent": "trampled grass and bare earth with a few wooden pegs",
    "training_dummy": "dusty trodden earth with scuffed footprints",
    "watchtower": "trodden earth with a few flat grey stones",
    "well": "wet dark cobbles with small puddles and moss at their edges",
    "windmill": "trodden earth with spilled grain and straw",
    "wizard_tower": "dark slate flagstones with moss in the joints",
}


# G8L-16: the small objects that say the trade, laid low in the front part of the yard where the sprite does not cover it.
PROPS = {
    "archery_range": "two round straw targets leaning on low trestles and a bundle of arrows",
    "armory": "a low rack of spears lying on the ground and two round shields",
    "barn": "two hay bales, a pitchfork and a small cart wheel",
    "campfire": "a stack of split logs and a cooking pot on three stones",
    "castle_wall": "a few cut building stones and a wooden mallet",
    "champion_arena": "two crossed wooden practice swords and a small rack of shields",
    "dragon_lair": "a scatter of large pale bones and a few gold coins",
    "druid_grove": "a ring of small standing stones and a few mushrooms",
    "farm": "a basket of vegetables, a wooden bucket and a hoe",
    "forge": "an anvil on a tree stump, a water barrel and a heap of black cinders",
    "fountain": "a wooden bucket and a small stone bench",
    "heroes_hall": "two carved wooden posts with small banners and a long bench",
    "high_road": "a stone milestone and a small cart track",
    "observatory": "a brass sundial on a low stone plinth",
    "quarry": "cut stone blocks stacked low and a pickaxe",
    "tent": "a camp chest, a rolled bedroll and a small cooking fire ring",
    "training_dummy": "a rack of wooden practice swords and a straw dummy lying on the ground",
    "watchtower": "a stack of arrows in a barrel and a wooden ladder lying flat",
    "well": "a wooden bucket and a coiled rope",
    "windmill": "sacks of flour and a hand cart",
    "wizard_tower": "a few glowing blue crystals set in the ground and an open book on a stone",
}


def prompt(bid: str, frac: float) -> str:
    return ("Image 1 is a small piece of a hand-painted map seen from above at an angle, inked like a Belgian comic: "
            "grass, paths and a flat muted brown patch. Paint the brown patch as the yard in front of a building: "
            f"{YARDS[bid]}. In the lower part of the patch, nearest the bottom of the image, lie {PROPS[bid]}, small, "
            f"each about one tenth of the patch wide. The patch spans about {frac:.0%} of the image width. It stands "
            "clearly apart from the grass in colour and value, with an irregular edge where tufts of grass grow over "
            "it. Drawn with the same fine dark ink marks as the grass. No building, no wall, no fence. Keep everything "
            "outside the patch exactly as it is: the same grass, paths, stones and colours, the same camera and "
            "framing.")


def frac_of(bid: str) -> float:
    b = (IN / f"{bid}.mask.gray").read_bytes()
    w, h = int.from_bytes(b[0:4], "big"), int.from_bytes(b[4:8], "big")
    box = Image.frombytes("L", (w, h), b[8:]).point(lambda v: 255 if v > 128 else 0).getbbox()
    return (box[2] - box[0]) / w if box else 0.5


def one(attempt: int, bid: str) -> dict:
    hint = Image.open(IN / f"{bid}.hint.png")
    # twice the crop, but kept under Klein's first tier (768 x 768, 0.008 $) with a margin: a size near a tier line was
    # billed a tier below klein_price's guess and stopped the guard (castle_wall, attempt 2)
    f = min(2.0, (0.97 * 768 * 768 / (hint.width * hint.height)) ** 0.5)
    size = (int(hint.width * f / 16) * 16, int(hint.height * f / 16) * 16)
    i1 = CACHE / f"in_{bid}_a{attempt}.png"
    outs = [CACHE / f"{bid}_a{attempt}_c{i}.png" for i in range(I.CANDIDATES)]
    if any(o.exists() for o in outs):
        return {"yard": bid, "skipped": "an attempt is never re-rolled in place"}
    hint.resize(size, Image.LANCZOS).save(i1)
    each = I.klein_price(*size)
    batch = I.reserve(len(outs), max(I.RESERVE["klein"], each), f"g8l-18c yard {bid} a{attempt}", PROBE)
    batch["expected"] = each
    responses: list = []
    slug = f"g8l-18c/{bid}"
    text = prompt(bid, frac_of(bid))
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(outs)) as pool:
            fs = [pool.submit(flux.generate, slug=slug, prompt=text, out=o, width=size[0], height=size[1], attempts=1,
                              seed=flux.seed_for(slug) + 100 * attempt + i, references=(i1,), submitted_log=responses,
                              endpoint=I.KLEIN) for i, o in enumerate(outs)]
            for f in fs:
                f.result()
    finally:
        entry = I.settle(batch, responses)
    if entry.get("klein_stop"):
        sys.exit(f"!! {entry['klein_stop']}")
    return {"yard": bid, "made": sum(o.exists() for o in outs), "cost": entry["cost"]}


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    attempt, items = int(args[0]), args[1:] or sorted(YARDS)
    assert I.KLEIN.endswith("/flux-3-image-klein"), I.KLEIN  # the endpoint, checked before any call
    if "--dry" in sys.argv:
        print(json.dumps({b: prompt(b, frac_of(b)) for b in items[:2]}, indent=1))
        return
    total = 0.0
    for b in items:
        r = one(attempt, b)
        total += r.get("cost", 0)
        print(json.dumps(r), flush=True)
    print(json.dumps({"total": round(total, 4)}))


if __name__ == "__main__":
    main()
