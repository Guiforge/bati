"""G8L-16 on wave4: which yards must be repainted. For each trophy, the ground its yard was painted into (inputs/) against
the ground under it now (inputs-w4/: wave4 position, the level it first stands at), inside the yard mask.

    python3 -I compare.py   # one line per building: moved, mean colour difference under the mask, verdict
"""
import json, pathlib
from PIL import Image, ImageChops, ImageStat

C = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-16"
LIMIT = 8.0  # mean absolute RGB difference under the mask above which the ground is called changed


def raw(d: pathlib.Path, name: str, mode: str) -> Image.Image:
    b = (d / name).read_bytes()
    w, h = int.from_bytes(b[0:4], "big"), int.from_bytes(b[4:8], "big")
    return Image.frombytes(mode, (w, h), b[8:])


def main() -> None:
    old, new = json.loads((C / "inputs/boxes.json").read_text()), json.loads((C / "inputs-w4/boxes.json").read_text())
    repaint = []
    for bid in sorted(new):
        moved = old[bid]["footprint"]["corner"] != new[bid]["footprint"]["corner"]
        a = raw(C / "inputs", f"{bid}.ground.rgba", "RGBA").convert("RGB")
        b = raw(C / "inputs-w4", f"{bid}.ground.rgba", "RGBA").convert("RGB").resize(a.size)
        m = raw(C / "inputs", f"{bid}.mask.gray", "L")
        diff = ImageStat.Stat(ImageChops.difference(a, b), m).mean
        d = sum(diff) / 3
        verdict = "repaint" if moved or d > LIMIT else "keep"
        if verdict == "repaint":
            repaint.append(bid)
        print(f"{bid:16s} moved={str(moved):5s} level={new[bid]['level']:2d} diff={d:5.1f} {verdict}")
    print("REPAINT", " ".join(repaint))


if __name__ == "__main__":
    main()
