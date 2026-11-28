"""G8L-56: light targets. Each source is the engine's own still of a level (png --view app --state max --scale 3
--t 7000, no UI), cropped to what the app shows above the title block and sent at 1024x1280 to OpenAI
gpt-image-2.6-sunburst (through ../g8l-46/oai.py: openai_loop's key, budget and reservations; ledger.jsonl here, cap
2 $) to be painted over in the light we want. A target is a guide for light and colour only, never shipped.

    python3 targets56.py prep <src-dir> <work-dir>          # src-NN-<light>.png -> work/in-NN-<light>.png
    python3 targets56.py paint <work-dir> <dir> <NN>        # one call: work/<dir>-NN.png
    python3 targets56.py cut <work-dir> <out-dir>           # rounds/g8l-56/targets/*.jpg (q85)
"""
import pathlib, sys

from PIL import Image

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "g8l-46"))
import oai  # noqa: E402

oai.SESSION, oai.LEDGER, oai.PROV, oai.CAP = "g8l-56", HERE / "ledger.jsonl", HERE / "provenance.json", 2.00
CROP_H = 2160  # 3x px: the map box's part above the app's title block (the scrims start at 1040/1560 of the screen)
SIZE = (1024, 1280)

KEEP = ("This is a still of a hand-painted isometric village from a dark-fantasy mobile game, seen from above at an "
        "angle. Repaint ONLY its lighting and colour grade. Keep every building, wall, tree, road, field, figure and "
        "the stream exactly where they are, same shapes, same camera and framing; keep the hand-painted gouache look "
        "with ink linework, like a Franco-Belgian comic background. No new objects, no text. ")

DAY = {
    "gold": KEEP + (
        "Light: late afternoon, a low golden sun from the upper left. Long soft shadows fall toward the lower right, "
        "cool blue-violet and transparent, every building and tree casts one. Warm golden rim light on the roofs and "
        "on the left faces of buildings, right faces in cool shade. Grass rich and deep: sap green and moss in the "
        "light, deep cool green in shade, never olive khaki. No haze. The land gets slightly darker and cooler toward "
        "the edges of the picture, so the village centre is the brightest, warmest place. Buildings are the most "
        "readable things on screen, crisp, with a dark contact shadow where they meet the ground."),
    "clear": KEEP + (
        "Light: a clear bright midday-to-afternoon sky, sun from the upper left. Crisp, well defined cast shadows "
        "toward the right, cool blue-grey. Deep saturated greens on the grass, warm ochre paths, clean whites and "
        "warm stone on buildings, red roofs and banners vivid. No haze at all, full contrast. Buildings are the most "
        "readable things on screen, each with a dark contact shadow at its foot. A gentle darkening toward the "
        "picture's edges."),
    "shaft": KEEP + (
        "Light: dark-fantasy overcast. Heavy cloud dims the countryside to cool, deep grey-greens and slate, but a "
        "single broad shaft of warm sunlight breaks through onto the heart of the village, lighting the central "
        "buildings warm gold while the edges of the picture sink into cool shadow. Soft cast shadows toward the "
        "lower right. Grass deep green, not khaki. Moody and dramatic, buildings in the light glowing like trophies."),
}
NIGHT = KEEP + (
    "Light: night under a bright moon from the upper left. The land is dark and quiet, deep blue-green, clearly "
    "moonlit and readable, never black: roofs and the upper left edges of walls catch a cool silver moon rim. The "
    "stream catches the moon, a ribbon of pale silver-blue reflections. Every fire, brazier, torch and window throws "
    "warm orange light that melts softly into the ground around it with no hard edge, the yards are as dark as the "
    "land except where the firelight falls. The central campfire is the brightest warm point of the whole picture, "
    "with a wide warm pool of light. Windows glow amber. Any statue with braziers is lit warmly from them, plinth "
    "and figure. The village centre must stay readable, a warm heart in the cool night.")


def prep(src, work):
    work.mkdir(parents=True, exist_ok=True)
    for p in sorted(src.glob("src-*.png")):
        im = Image.open(p).convert("RGB")
        im.crop((0, 0, im.width, CROP_H)).resize(SIZE, Image.LANCZOS).save(work / p.name.replace("src-", "in-"))


def paint(work, d, n):
    light = "night" if d == "night" else "day"
    src = work / f"in-{n}-{light}.png"
    out = work / f"{d}-{n}.png"
    if out.exists():
        sys.exit("a target is never re-rolled in place")
    oai.call(out, NIGHT if d == "night" else DAY[d], [src], f"{SIZE[0]}x{SIZE[1]}", "high", "low")
    print(d, n, "spent", round(oai.spent(), 4))


def cut(work, out):
    out.mkdir(parents=True, exist_ok=True)
    for p in sorted(work.glob("*-*.png")):
        if p.name.startswith("in-"):
            continue
        Image.open(p).convert("RGB").save(out / (p.stem + ".jpg"), quality=85)


if __name__ == "__main__":
    cmd, *a = sys.argv[1:]
    if cmd == "prep":
        prep(pathlib.Path(a[0]), pathlib.Path(a[1]))
    elif cmd == "paint":
        paint(pathlib.Path(a[0]), a[1], a[2])
    else:
        cut(pathlib.Path(a[0]), pathlib.Path(a[1]))
