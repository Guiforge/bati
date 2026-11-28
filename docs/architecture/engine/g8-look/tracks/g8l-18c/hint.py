"""G8L-15c: the Klein input of each yard: the ground crop with the yard area tinted a flat muted brown (the hint of
where to paint), rounded to 16 px. python3 -I hint.py -> <cache>/inputs/<id>.hint.png and a contact sheet."""
import json, os, pathlib
from PIL import Image, ImageChops

IN = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-18c" / os.environ.get("ENGINE_YARD_INPUTS", "inputs")
BROWN = (122, 98, 70)


def rgba(name: str, mode: str) -> Image.Image:
    b = (IN / name).read_bytes()
    w, h = int.from_bytes(b[0:4], "big"), int.from_bytes(b[4:8], "big")
    return Image.frombytes(mode, (w, h), b[8:])


def main() -> None:
    boxes = json.loads((IN / "boxes.json").read_text())
    thumbs = []
    for bid in sorted(boxes):
        g = rgba(f"{bid}.ground.rgba", "RGBA")
        m = rgba(f"{bid}.mask.gray", "L")
        flat = Image.new("RGB", g.size, (90, 100, 70))
        flat.paste(g.convert("RGB"), mask=g.getchannel("A"))
        hint = Image.composite(Image.blend(flat, Image.new("RGB", g.size, BROWN), 0.55), flat, m)
        size = (round(g.width / 16) * 16, round(g.height / 16) * 16)
        hint.resize(size, Image.LANCZOS).save(IN / f"{bid}.hint.png")
        thumbs.append(hint.resize((g.width // 3, g.height // 3)))
    W = max(t.width for t in thumbs)
    H = max(t.height for t in thumbs)
    sheet = Image.new("RGB", (W * 5, H * ((len(thumbs) + 4) // 5)), "black")
    for i, t in enumerate(thumbs):
        sheet.paste(t, ((i % 5) * W, (i // 5) * H))
    sheet.save(IN / "hints-sheet.png")
    print(len(thumbs), "hints")


if __name__ == "__main__":
    main()
