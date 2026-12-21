"""PR4 item 1, part 1: the golden windmill's (mythic, ranks 9 and 10) sails as a turning sprite, like ranks 1 to 8.
One arm of the sails painted into the mythic body (the upper right one, the only one whole), straightened, its spar
moved onto the hub's centre, set four times at right angles, the painted gold hub on top, turned back to the painted
pose so the first frame matches the old painting. Its night is the day sprite times the painted sails' own night-to-day
ratio per channel (median over the arm it is cut from). No paint call. Reads the mythic body at BASE. Run from the repo root."""
import io
import subprocess
import numpy as np
from PIL import Image, ImageDraw

BASE = "840732a1e"
DIR = "content/village/buildings/windmill"
HUB = (455, 471)  # the gold rosette's centre in the mythic body (hand.json hub_mythic is [455, 473])
ANGLE = -39.5  # PIL turn (counter-clockwise, degrees) that lays the upper right arm flat to the right
SPAR = 16  # the arm's spar axis, px below the hub centre once laid flat (the painting's perspective)
ARM = [(25, 13), (170, 12), (330, 7), (345, 0), (368, 2), (372, 22), (366, 98), (340, 93), (200, 77), (66, 66), (63, 24), (25, 24)]
R = 385  # arm canvas half side
SCALE = 1.22  # round 2: the engine squashes turning sails to 0.62 across, so the cross read ~30 % smaller than the painted one
S = round(2 * R * SCALE)  # sprite side


def at_base(path):
    return Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"]))).convert("RGBA")


day = at_base(f"{DIR}/mythic.jour.webp")
night = at_base(f"{DIR}/mythic.nuit.webp")
hx, hy = HUB
flat = day.rotate(ANGLE, center=HUB, resample=Image.BICUBIC)
# the arm, in a sprite-sized canvas centred on the hub, its spar on the centre line
arm = Image.new("RGBA", (2 * R, 2 * R), (0, 0, 0, 0))
piece = flat.crop((hx, hy - R, hx + R, hy + R))  # x 0..R from the hub, y -R..R
m = Image.new("L", piece.size, 0)
ImageDraw.Draw(m).polygon([(x, y + R) for x, y in ARM], fill=255)
piece.putalpha(Image.fromarray(np.minimum(np.array(m), np.array(piece.split()[3]))))
arm.alpha_composite(piece, (R, -SPAR))
sails = Image.new("RGBA", (2 * R, 2 * R), (0, 0, 0, 0))
for k in range(4):
    sails.alpha_composite(arm.rotate(90 * k, resample=Image.BICUBIC))
sails = sails.resize((S, S), Image.LANCZOS)  # the arms grow, the painted hub on top keeps its size
rad = 36
hub = flat.crop((hx - rad, hy - rad, hx + rad, hy + rad))
disc = Image.new("L", hub.size, 0)
ImageDraw.Draw(disc).ellipse((1, 1, 2 * rad - 1, 2 * rad - 1), fill=255)
hub.putalpha(Image.fromarray(np.minimum(np.array(disc), np.array(hub.split()[3]))))
sails.alpha_composite(hub, (S // 2 - rad, S // 2 - rad))
sails = sails.rotate(-ANGLE, resample=Image.BICUBIC)
# kept square and uncropped: the slot centres the image on the pivot
sails.save(f"{DIR}/elements/sails_mythic.jour.webp", quality=90, method=6)

# the night: the painted sails' own night-to-day ratio, over the arm the sprite is cut from
nflat = np.array(night.rotate(ANGLE, center=HUB, resample=Image.BICUBIC).crop((hx, hy - R, hx + R, hy + R))).astype(float)
dflat = np.array(flat.crop((hx, hy - R, hx + R, hy + R))).astype(float)
on = np.array(m) > 0
ratio = [float(np.median(nflat[on, c] / np.maximum(dflat[on, c], 1))) for c in range(3)]
s = np.array(sails).astype(float)
s[..., :3] *= ratio
Image.fromarray(np.clip(s, 0, 255).astype(np.uint8), "RGBA").save(f"{DIR}/elements/sails_mythic.nuit.webp", quality=90, method=6)
print("night ratio", [round(r, 3) for r in ratio], "size", sails.size)
