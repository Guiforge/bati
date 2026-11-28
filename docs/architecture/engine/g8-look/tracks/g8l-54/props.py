"""G8L-54: the plank bridge piece and the high road's mythic (the arched bridge with falls) repainted by OpenAI.

    python3 -I props.py paint <job> <c> [complexity]   # job: plank | high_road
    python3 -I props.py cut <job> <c>
    python3 -I props.py apply <job> <c>

plank: assets/images/village/iso/pieces/eau_canal_pont (water.json's `bridge` piece, drawn where the stream meets a
path, levels 1 to 4 and wherever the stream crosses one). Sent at 2x (1024 x 1536), scaled back, keyed, registered on
the shipped alpha; a soft shadow on the water is laid under it after the key (a blurred copy of its alpha, dark, offset
down-right), since the stream is drawn under the piece. Night: famille_jour.nuit with no lights, as the shipped night.
high_road: content/village/buildings/high_road/mythic, keyed and registered on the shipped stage; its night by
relight.py; masks and provenance as G8L-44's apply.
"""
import json, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
sys.path[:0] = [str(HERE), str(ROOT / "scripts" / "iso")]
import oai  # noqa: E402
from wall import WORK, best_shift, keyed, P  # noqa: E402

STYLE = ("Hand painted and inked like a Belgian comic, nothing vector, nothing 3D-rendered, thin broken dark-brown ink "
         "lines, never a thick black outline, painted light from the upper left, a muted dark-fantasy palette. The "
         "background stays one flat untextured pure magenta (#FF00FF) everywhere around it, no halo, no glow.")
JOBS = {
    "plank": {
        "src": ROOT / "assets/images/village/iso/pieces/eau_canal_pont.jour.webp",
        "night": ROOT / "assets/images/village/iso/pieces/eau_canal_pont.webp",
        "send": (1024, 1536),
        "prompt": (
            "Image 1 is a small plank footbridge over a stream for an isometric dark-fantasy village game, alone on "
            "flat magenta. Image 2 shows buildings of the same game. Repaint it in the hand of image 2, keeping exactly "
            "its place, size, outline, camera and angle: old weathered planks of grey-brown wood, some warped, darker "
            "and greyer than the yellow wood of image 1, never yellow or orange, with worn rope or a rough pole rail; "
            "its two ends rest on low mossy stones and a little dark earth instead of the blue beams, no blue anywhere. "
            "Calm and quiet, it is scenery, not a trophy. " + STYLE),
    },
    "high_road": {
        "src": ROOT / "content/village/buildings/high_road/mythic.jour.webp",
        "send": (896, 1152),
        "prompt": (
            "Image 1 is the top rank of a great stone bridge, a trophy in an isometric dark-fantasy village game, alone "
            "on flat magenta. Image 2 shows the village it stands in. Repaint it in the hand of image 2, keeping the "
            "bridge, its two gate towers, its arches, its lamps and the rocks exactly where they are, same camera, "
            "angle and scale. Change three things. The glowing cyan dashes on the deck become plain worn grey paving. "
            "The two falls under the arches become calm, muted grey-green water with white foam only where it lands, no "
            "cyan, no glow. The water below becomes a moat basin held by banks of rough grey stone that follow the "
            "bridge, and at its right end the basin narrows and fades into reeds, rushes and dark wet mud, never a "
            "straight cut edge; the water a dark muted green-grey, calmer and darker than the bridge. " + STYLE),
    },
}


def on_magenta(f: pathlib.Path, size) -> pathlib.Path:
    im = Image.open(f).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 0, 255, 255))
    bg.alpha_composite(im)
    dest = WORK / f"in_{f.parent.name}_{f.name.split('.')[0]}.png"
    bg.convert("RGB").resize(size, Image.LANCZOS).save(dest)
    return dest


def paint(job: str, c: int, complexity: str = "medium") -> None:
    j = JOBS[job]
    res = oai.call(WORK / f"{job}_c{c}.png", j["prompt"], [on_magenta(j["src"], j["send"]), WORK / "style_wall.png"],
                   f"{j['send'][0]}x{j['send'][1]}", "high", complexity)
    print(json.dumps(res)[:300])


def cut(job: str, c: int) -> pathlib.Path:
    j = JOBS[job]
    ship = Image.open(j["src"]).convert("RGBA")
    im = keyed(Image.open(WORK / f"{job}_c{c}.png"))
    im = im.resize(ship.size, Image.LANCZOS)
    ref = ship.getchannel("A").point(lambda v: 255 if v > 128 else 0)
    # the model may grow the piece: scaled so its opaque box is as wide as the shipped one, centred on it, then shifted
    rb, gb = ref.getbbox(), im.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    k = (rb[2] - rb[0]) / (gb[2] - gb[0])
    # the model also moves it (the plank came back 100 px high): laid on the shipped box first. The high road's box holds
    # water and rocks that change on purpose: it is registered on its deck and towers only (rows above 760)
    if job == "plank":
        small = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        im = Image.new("RGBA", ship.size, (0, 0, 0, 0))
        im.paste(small, (round((rb[0] + rb[2]) / 2 - (gb[0] + gb[2]) / 2 * k), round(rb[3] - gb[3] * k)), small)
    top = Image.new("L", ship.size, 0)
    top.paste(255, (0, 0, ship.width, 760 if job == "high_road" else ship.height))
    dx, dy = best_shift(ImageChops.multiply(im.getchannel("A").point(lambda v: 255 if v > 128 else 0), top),
                        ImageChops.multiply(ref, top), 16 if job == "plank" else 40)
    im = ImageChops.offset(im, dx, dy)
    a = im.getchannel("A")
    edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                               ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
    im = Image.composite(P.despill(im.copy()), im, edge)
    if job == "plank":  # a soft shadow on the water, under the piece
        sh = ImageChops.offset(a, 10, 14).filter(ImageFilter.GaussianBlur(9)).point(lambda v: v * 110 // 255)
        shadow = Image.new("RGBA", im.size, (18, 22, 20, 0))
        shadow.putalpha(sh)
        shadow.alpha_composite(im)
        im = shadow
    dest = WORK / f"{job}_c{c}.cut.webp"
    im.save(dest, "WEBP", quality=92, method=6)
    print(json.dumps({job: c, "scale": round(k, 3), "shift": [dx, dy]}))
    return dest


def apply(job: str, c: int) -> None:
    j = JOBS[job]
    day = Image.open(WORK / f"{job}_c{c}.cut.webp").convert("RGBA")
    entry = {
        "derived_from": f"~/.cache/bati-art-loop/iso/g8l-54/{job}_c{c}.png (image 1: the shipped painting on magenta, "
                        "image 2: the level 9 still with the G8L-54 rampart)",
        "how": (f"G8L-54: repainted in the buildings' hand (docs/architecture/engine/g8-look/tracks/g8l-54/props.py, "
                f"prompt in JOBS['{job}']), keyed, registered on the shipped alpha"
                + (", a soft shadow on the water laid under it" if job == "plank" else "") + ", WebP q90"),
        "licence": "OpenAI terms: the API customer owns the output. Shipped with the rest of assets/ under CC BY-SA 4.0",
    }
    if job == "plank":
        from famille_jour import nuit
        day.save(j["src"], "WEBP", quality=90, method=6)
        day = Image.open(j["src"]).convert("RGBA")
        nuit(day, None).save(j["night"], "WEBP", quality=80, method=6)
        prov_path = ROOT / "scripts/provenance.json"
        prov = json.loads(prov_path.read_text())
        rel = "assets/images/village/iso/pieces/eau_canal_pont"
        prov[f"{rel}.jour.webp"] = {**entry, "model": oai.MODEL, "provider": "OpenAI Images API"}
        prov[f"{rel}.webp"] = {**prov[f"{rel}.jour.webp"], "derived_from": f"{rel}.jour.webp",
                               "how": "its night by famille_jour.nuit with no lights, as scripts/iso/nuit_alentours.py, WebP q80"}
        prov_path.write_text(json.dumps(prov, indent=2, ensure_ascii=False) + "\n")  # biome formats it after
        return
    sys.path[:0] = [str(ROOT / "scripts" / "bld")]
    import relight
    from integrate import ecrire_json, masque
    b = j["src"].parent
    day.save(j["src"], "WEBP", quality=90, method=6)
    day = Image.open(j["src"]).convert("RGBA")
    relight.ecrire(j["src"], b / "mythic.nuit.webp", comme_avant=False)
    prov_path = b / "provenance.json"
    prov = json.loads(prov_path.read_text())
    k = f"content/village/buildings/{b.name}/mythic"
    prov[f"{k}.jour.webp"] = {**entry, "model": f"{oai.MODEL} (OpenAI Images API)"}
    prov[f"{k}.nuit.webp"] = {**prov[f"{k}.jour.webp"], "how": relight.RELIT + " G8L-54: rebuilt from the new day."}
    ecrire_json(prov_path, dict(sorted(prov.items())))
    m = json.loads((b / "masks.json").read_text())
    m["masks"]["mythic"] = masque(day.getchannel("A"))
    m["top"] = min(Image.open(b / f"{s}.jour.webp").getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()[1]
                   for s in ("rough", "solid", "grand", "legendary", "mythic"))
    ecrire_json(b / "masks.json", dict(sorted(m.items())))


if __name__ == "__main__":
    cmd, job, c, *rest = sys.argv[1:]
    {"paint": lambda: paint(job, int(c), *rest), "cut": lambda: cut(job, int(c)), "apply": lambda: apply(job, int(c))}[cmd]()
