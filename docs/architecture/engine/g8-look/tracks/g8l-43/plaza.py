"""G8L-43: the monument's plaza (levels 10 to 12) belongs to the ground (defect 1). G8L-36's plaza.webp was pale cream
flagstones under a wide blurred feather: the lightest thing on screen, read as an overlay, and by night the grade kept
it glowing. Its flagstone painting is kept as texture; its colour is moved to the worn grey-brown stone of the streets
(mean and spread per channel, seen by day as about #887F6E), the joints and a noise of wear darkened, a kerb of darker
stones laid along its edge, and the blurred feather replaced by a ragged cut with a two-pixel soft edge.

    uv run --no-project --with numpy --with pillow --with scipy python -I plaza.py <original plaza.webp> <out>
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

CREAM = np.array([242, 226, 180.0])
TARGET = (np.array([136, 127, 110.0]) - 0.2948 * CREAM) / 0.7052  # stored, pre-compensated for the day veil
SPREAD = 0.8  # of the source's own spread per channel
KERB = 9  # px of the 584 x 312 source (2 px per dp): about 4.5 dp


def noise(shape, scale, seed):
    r = np.random.default_rng(seed).random((shape[0] // scale + 2, shape[1] // scale + 2))
    return nd.zoom(r, scale, order=3)[: shape[0], : shape[1]]


def main(src: str, out: str) -> None:
    a = np.asarray(Image.open(src).convert("RGBA"), float)
    rgb, alpha = a[..., :3], a[..., 3]
    solid = alpha > 200
    mu, sd = rgb[solid].mean(0), rgb[solid].std(0)
    col = TARGET + (rgb - mu) / sd * sd * SPREAD
    lum = rgb @ [0.299, 0.587, 0.114]
    joints = np.clip((nd.gaussian_filter(lum, 2) - lum - 4) / 20, 0, 1)
    col *= 1 - 0.35 * joints[..., None]
    col *= (0.88 + 0.18 * noise(lum.shape, 18, 3))[..., None]
    # a ragged cut where the feather was half, then the kerb along it
    ragged = nd.gaussian_filter(alpha, 3) / 255 + 0.22 * (noise(lum.shape, 9, 4) - 0.5)
    inside = ragged > 0.5
    d = nd.distance_transform_edt(inside)
    kerb = (d > 0) & (d <= KERB)
    col[kerb] *= np.array([0.58, 0.56, 0.54]) * (0.9 + 0.2 * noise(lum.shape, 5, 5))[kerb][:, None]
    edge = np.clip(d / 2, 0, 1) * 255
    o = np.dstack([np.clip(col, 0, 255), edge]).astype(np.uint8)
    Image.fromarray(o, "RGBA").save(out, "WEBP", quality=90, method=6, exact=True)


if __name__ == "__main__":
    main(*sys.argv[1:3])
