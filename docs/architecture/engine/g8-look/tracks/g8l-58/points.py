"""G8L-58: every hand point an effect, light or anchor uses while a stage shows, drawn on that stage's day painting
(red ring, name), to check the effects still sit on the repainted art.

    python3 -I points.py <out.jpg> <building>:<stage>[,stage] ...
"""
import json, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[6]
B = ROOT / "content/village/buildings"
DEED = {"heroes_hall", "dragon_lair", "champion_arena"}
UPGRADE = {"armory", "farm", "quarry", "windmill", "wizard_tower", "barn"}  # shortcut: by name, enough for these six


def ranks(b: str, stage: str) -> range:
    if b in UPGRADE:
        return {"rough": range(1, 2), "solid": range(2, 3)}[stage]
    if b in DEED:
        return {"rough": range(1, 3), "solid": range(3, 4)}[stage]
    return {"rough": range(1, 3), "solid": range(3, 5)}[stage]


def main() -> None:
    font = ImageFont.truetype("DejaVuSans.ttf", 16)
    tiles = []
    for arg in sys.argv[2:]:
        b, _, stages = arg.partition(":")
        j = json.loads((B / b / "building.json").read_text())
        pts = json.loads((B / b / "hand.json").read_text())["points"]
        for s in stages.split(","):
            rs = ranks(b, s)
            im = Image.new("RGBA", (896, 1200), (78, 92, 58, 255))
            im.alpha_composite(Image.open(B / b / f"{s}.jour.webp").convert("RGBA"))
            d = ImageDraw.Draw(im)
            for g in j.get("effects", []) + j.get("lights", []) + j.get("anchors", []):
                lo, hi = g.get("from", {}).get("rank", 0), g.get("until", {}).get("rank", 99)
                if not any(lo <= r < hi for r in rs) or not g["at"].startswith("hand:"):
                    continue
                x, y = pts[g["at"][5:]]
                d.ellipse((x - 9, y - 9, x + 9, y + 9), outline=(255, 30, 30), width=3)
                d.text((x + 11, y - 8), f"{g['at'][5:]} {g.get('use') or g.get('kind')}", fill=(255, 255, 255), font=font)
            d.text((10, 10), f"{b} {s}", fill=(255, 255, 255), font=font)
            tiles.append(im.crop((0, 300, 896, 1200)).convert("RGB"))
    out = Image.new("RGB", (896 * min(3, len(tiles)), 900 * ((len(tiles) + 2) // 3)))
    for k, t in enumerate(tiles):
        out.paste(t, ((k % 3) * 896, (k // 3) * 900))
    out.save(sys.argv[1], quality=85)


if __name__ == "__main__":
    main()
