"""top85.cut with the R4 work dir: keyed, scaled to MAX_W x MAX_H dp, lowest row on the mythic anchor. cut.py <c> [maxh]"""
import importlib.util, json, math, pathlib, sys
from PIL import Image, ImageChops, ImageFilter

W = pathlib.Path("/home/guiforge/Documents/code/bati-engine-lotC")
T = W / "docs/architecture/engine/g8-look/tracks"
sys.path[:0] = [str(T / "g8l-75"), str(W / "scripts/iso")]
spec = importlib.util.spec_from_file_location("heart59", T / "g8l-59/heart.py")
H = importlib.util.module_from_spec(spec); spec.loader.exec_module(H)
WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/r4-fountain"
B = W / "content/village/buildings/fountain"
c = int(sys.argv[1]); MAX_W = 128; MAX_H = float(sys.argv[2]) if len(sys.argv) > 2 else 100
ship = Image.open(B / "mythic.jour.webp")
orig = WORK / "orig"; orig.mkdir(parents=True, exist_ok=True)
for k in ("jour", "nuit"):
    if not (orig / f"mythic.{k}.webp").exists():
        Image.open(B / f"mythic.{k}.webp").save(orig / f"mythic.{k}.webp", lossless=True)
w, h = ship.width, math.ceil(ship.height / 16) * 16
src = Image.open(WORK / f"top_fountain_c{c}.png").resize((w, h), Image.LANCZOS).crop((0, 0, ship.width, ship.height))
ax, ay = json.loads((B / "building.json").read_text())["stages"]["mythic"]["anchor"]
solid = lambda im: im.getchannel("A").point(lambda v: 255 if v > 128 else 0)  # noqa: E731
piece = H.keyed(src)
piece = piece.crop(solid(piece).getbbox())
f = min(1.0, MAX_W * ship.width / 140 / piece.width, MAX_H * ship.height / 180 / piece.height)
piece = piece.resize((round(piece.width * f), round(piece.height * f)), Image.LANCZOS)
canvas = Image.new("RGBA", ship.size, (0, 0, 0, 0))
canvas.paste(piece, (round(ax - piece.width / 2), ay - piece.height + 1))
a = canvas.getchannel("A")
edge = ImageChops.multiply(a.point(lambda v: 255 if v else 0),
                           ImageChops.invert(a.point(lambda v: 255 if v > 250 else 0).filter(ImageFilter.MinFilter(7))))
canvas = Image.composite(H.P.despill(canvas.copy()), canvas, edge)
canvas = H.specks(H.holes(H.defringe(canvas)))
canvas.save(WORK / f"top_fountain_c{c}_cut.webp", "WEBP", lossless=True)
bb = solid(canvas).getbbox()
print(json.dumps({"scale": round(f, 3), "bbox": bb, "h_dp": round((bb[3] - bb[1]) * 180 / ship.height),
                  "w_dp": round((bb[2] - bb[0]) * 140 / ship.width)}))
# side by side: grand, legendary, new mythic, old mythic on grey
ims = [Image.open(B / f"{s}.jour.webp").convert("RGBA") for s in ("grand", "legendary")] + [canvas, Image.open(orig / "mythic.jour.webp").convert("RGBA")]
o = Image.new("RGBA", (ship.width * 4, ship.height), (150, 160, 140, 255))
for i, im in enumerate(ims): o.alpha_composite(im, (i * ship.width, 0))
o.crop((0, 300, o.width, ship.height)).convert("RGB").save(WORK / f"cmp_c{c}.jpg", quality=88)
