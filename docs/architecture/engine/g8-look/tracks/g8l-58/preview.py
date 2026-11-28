"""G8L-58 (from G8L-54): a candidate seen in the village before it is applied: the lit copies the map draws are swapped for the
candidate's files for one still, then put back (checked by bytes). The candidate is not toned by the one light here.

    python3 -I preview.py <out.png> <level> <day|night> <lit-rel>=<file> [...]   # lit-rel under content/village/generated/lit
"""
import pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[5]
LIT = ROOT / "content/village/generated/lit"  # a key starting with assets/ is read from the repo root instead


def _at(k: str) -> pathlib.Path:
    return ROOT / k if k.startswith(("assets/", "content/")) else LIT / k


def still(out: str, level: int, light: str, swaps: dict[str, pathlib.Path], scale: float = 3) -> None:
    saved = {k: _at(k).read_bytes() for k in swaps}
    try:
        for k, f in swaps.items():
            _at(k).write_bytes(f.read_bytes())
        subprocess.run(["npm", "run", "-s", "engine", "--", "png", "--level", str(level), "--light", light, "--state", "max",
                        "--view", "app", "--ui", "app", "--scale", str(scale), "--t", "7000", "--out", out],
                       cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    finally:
        for k, data in saved.items():
            _at(k).write_bytes(data)
            assert _at(k).read_bytes() == data


if __name__ == "__main__":
    out, level, light, *pairs = sys.argv[1:]
    still(out, int(level), light, {p.split("=")[0]: pathlib.Path(p.split("=")[1]) for p in pairs})
