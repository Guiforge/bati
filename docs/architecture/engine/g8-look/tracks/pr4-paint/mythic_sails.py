"""PR4 item 1, part 1 (round 3): the golden windmill's (mythic, ranks 9 and 10) sails as a turning sprite, like ranks 1
to 8: a FRONTAL cross, four equal arms at right angles, which the engine squashes and skews into the wall's plane
(motion.ts SAIL_SQUASH, SAIL_SKEW_DEG). Round 2 copied an arm that still carried the painting's perspective and grew it
1.22 times: squashed a second time, one arm shot up and the blades differed (owner: "la roue semble deformee").

The arm is the upper right one of the sails painted into the mythic body (the only one whole), laid flat: its spar,
blade and tip cut by a polygon that leaves out the dome behind, its blade's sloping lower rail (the painting's
perspective) straightened column by column so the blade is a rectangle, its spar moved onto the hub's centre line.
Kept at the painting's own length (tip ~374 px from the hub; the old painted cross's longest arm was ~379 px).
Set four times at right angles, the painted gold hub on top, then turned to REST: at that pose the engine draws the
four arms at equal length on screen (a balanced cross at the rest pose and in stills). Its night is the day sprite
times the painted sails' own night-to-day ratio per channel (median over the arm it is cut from). No paint call.
Reads the mythic body at BASE. Run from the repo root.

Round 4 (owner: the mill nearly faces us while the wheel looks skewed, the painted cross sat better): the wall's plane
is not this mill's. Its preset carries its own disc plane (presets.json sails.mythic squash 1.155, skewDeg -1.25), fitted
to the old painted cross: the four blade end-bar midpoints of the body at 52c1744a1^, (242, 232), (766, 284), (645, 703),
(202, 639) about the hub, fit by least squares as arm tips 300 px long, the disc's squash, skew and phase free (23 px
rms; the painting's own arms differ, 300 to 355 px). So the arms are drawn at SCALE of their cut length (374 to 300
px, about the hub; the gold hub keeps its size), and REST turns the cross to the painted phase: at turn 0 the
blade ends stand where the painted ones stood."""
import io
import subprocess
import numpy as np
from PIL import Image, ImageDraw

BASE = "840732a1e"
DIR = "content/village/buildings/windmill"
HUB = (455, 471)  # the gold rosette's centre in the mythic body (hand.json hub_mythic is [455, 473])
ANGLE = -39.5  # PIL turn (counter-clockwise, degrees) that lays the upper right arm flat to the right
SPAR = 21  # the spar's centre line, px below the hub centre once laid flat
TOP, B = 13, 78  # the arm's upper edge (spar; knobs above it cut near the dome) and the straightened blade's lower rail
TIP = 374  # the arm's end, px from the hub
H = 120  # rows read below the hub


def rail(x):
    """The blade's painted lower rail once laid flat (outer edge), px below the hub: it slopes with the perspective."""
    return 60 + 0.121 * (x - 60)


# the spar alone from the rosette to the blade's inner end bar (x 59), then spar, blade and tip; over the dome (x < 168)
# the cut runs along the spar's own upper edge (y 17), its knobs there left out
ARM = [(25, 17), (168, 17), (168, 6), (TIP, 6), (TIP, 104), (340, rail(340) + 3), (59, rail(59) + 3), (59, 27), (25, 27)]
# round 3: REST = -20, the turn that drew the four arms equally long in the wall's plane (tan 2phi = -0.62/0.5195).
# Round 4: the painted phase in the fitted plane, the blade end-bar midpoints at -125.5 degrees + k quarters on screen
# (y down), each 5.2 degrees clockwise of its spar (34 px off it at the 374 px tip): -REST + 5.2 = 54.5 (mod 90)
REST = 40.7
SCALE = 300 / 374  # the fitted arm length against the cut arm's
R = TIP + 6  # canvas half side
S = 2 * R


def at_base(path):
    return Image.open(io.BytesIO(subprocess.check_output(["/usr/bin/git", "show", f"{BASE}:{path}"]))).convert("RGBA")


day = at_base(f"{DIR}/mythic.jour.webp")
night = at_base(f"{DIR}/mythic.nuit.webp")
hx, hy = HUB
flat = day.rotate(ANGLE, center=HUB, resample=Image.BICUBIC)
src = np.array(flat.crop((hx, hy, hx + R, hy + H))).astype(float)  # x 0..R from the hub, y 0..H below it
m = Image.new("L", (R, H), 0)
ImageDraw.Draw(m).polygon(ARM, fill=255)
mask = np.array(m) > 0
src[..., 3] = np.where(mask, src[..., 3], 0)
src[..., :3] *= src[..., 3:] / 255  # premultiplied, so resampled edges stay clean
# straighten: below TOP, each column's rows TOP..rail(x) laid onto TOP..B (the tip keeps the scale of the blade's end)
out = np.zeros_like(src)
ys = np.arange(H)
for x in range(R):
    k = (rail(min(x, 340)) + 3 - TOP) / (B + 3 - TOP)
    sy = np.where(ys <= TOP, ys, TOP + (ys - TOP) * k)
    ok = sy < H - 1
    y0 = sy[ok].astype(int)
    f = (sy[ok] - y0)[:, None]
    out[ok, x] = src[y0, x] * (1 - f) + src[y0 + 1, x] * f
a = out[..., 3:]
out[..., :3] = np.where(a > 0, out[..., :3] * 255 / np.maximum(a, 1e-6), 0)
arm = Image.new("RGBA", (S, S), (0, 0, 0, 0))
arm.alpha_composite(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGBA"), (R, R - SPAR))
small = arm.resize((round(S * SCALE),) * 2, resample=Image.LANCZOS)
arm = Image.new("RGBA", (S, S), (0, 0, 0, 0))
arm.alpha_composite(small, ((S - small.width) // 2, (S - small.height) // 2))  # S - small even: the hub stays centred
sails = Image.new("RGBA", (S, S), (0, 0, 0, 0))
for k in range(4):
    sails.alpha_composite(arm.rotate(90 * k, resample=Image.BICUBIC))
rad = 36
hub = day.crop((hx - rad, hy - rad, hx + rad, hy + rad))
disc = Image.new("L", hub.size, 0)
ImageDraw.Draw(disc).ellipse((1, 1, 2 * rad - 1, 2 * rad - 1), fill=255)
hub.putalpha(Image.fromarray(np.minimum(np.array(disc), np.array(hub.split()[3]))))
sails.alpha_composite(hub, (R - rad, R - rad))
sails = sails.rotate(REST, resample=Image.BICUBIC)
# kept square and uncropped: the slot centres the image on the pivot
sails.save(f"{DIR}/elements/sails_mythic.jour.webp", quality=90, method=6)

# the night: the painted sails' own night-to-day ratio, over the arm the sprite is cut from
nflat = np.array(night.rotate(ANGLE, center=HUB, resample=Image.BICUBIC).crop((hx, hy, hx + R, hy + H))).astype(float)
dflat = np.array(flat.crop((hx, hy, hx + R, hy + H))).astype(float)
on = mask & (dflat[..., 3] > 200)
ratio = [float(np.median(nflat[on, c] / np.maximum(dflat[on, c], 1))) for c in range(3)]
s = np.array(sails).astype(float)
s[..., :3] *= ratio
Image.fromarray(np.clip(s, 0, 255).astype(np.uint8), "RGBA").save(f"{DIR}/elements/sails_mythic.nuit.webp", quality=90, method=6)
print("night ratio", [round(r, 3) for r in ratio], "size", sails.size)
