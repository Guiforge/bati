"""Shared paths of the iso scripts (what `openai_loop.py` imports): the repo root, the iso spec, the work dir.

The Blender render and colour composition helpers went with the art loop on 2026-12-04 (archived outside the repo).
"""

import json
import os
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
ISO = json.loads((ROOT / "constants" / "isoSpec.json").read_text(encoding="utf-8"))
# Not /tmp: a reboot wiped a whole run there (art-loop.py).
WORK = pathlib.Path(os.environ.get("ART_LOOP_DIR", pathlib.Path.home() / ".cache" / "bati-art-loop")) / "iso"


def hex_rgb(colour: str) -> tuple[int, int, int]:
    return tuple(int(colour[i : i + 2], 16) for i in (1, 3, 5))


def raw_colour(name: str) -> str:
    """A colour from constants/rawColors.ts, the app's one palette (prompt v5 §3.2)."""
    text = (ROOT / "constants" / "rawColors.ts").read_text(encoding="utf-8")
    match = re.search(rf"\b{name}: \"(#[0-9A-Fa-f]{{6}})\"", text)
    if not match:
        raise KeyError(name)
    return match.group(1)
