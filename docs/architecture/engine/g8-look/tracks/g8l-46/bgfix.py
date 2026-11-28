"""G8L-46: a quarry that came back on black with a halo, given back to the model to put the background to flat magenta.

    python3 -I bgfix.py <quarry_cN>      # writes <quarry_cN>m.png in the work dir
"""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import oai  # noqa: E402

WORK = pathlib.Path.home() / ".cache/bati-art-loop/iso/g8l-46"
PROMPT = ("Image 1 is a hand-painted isometric stone quarry on a black background with a soft light halo around it. "
          "Replace the black background and the halo with one flat untextured pure magenta (#FF00FF) everywhere around "
          "the quarry, right up to its edges and in the gaps of the crane's frame. Change nothing of the quarry itself: "
          "the same pixels, the same place, size and colours.")
name = sys.argv[1]
print(json.dumps(oai.call(WORK / f"{name}m.png", PROMPT, [WORK / f"{name}.png"], "896x1152", "high", "low")))
