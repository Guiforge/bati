# heart79.py still.png: the heart crop box (fractions) round the warmest blob of a night still, printed as 4 numbers.
import sys

import numpy as np
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
small = np.asarray(im.resize((im.width // 16, im.height // 16), Image.BOX)).astype(float)
warm = np.clip(small[..., 0] - small[..., 2], 0, None) * small[..., 0]
h = small.shape[0]
warm[int(h * 0.62) :] = 0  # the title block and the tab bar
y, x = np.unravel_index(np.argmax(warm), warm.shape)
cx, cy = (x + 0.5) / small.shape[1], (y + 0.5) / h
print(max(0, cx - 0.4), max(0, cy - 0.12), min(1, cx + 0.4), min(1, cy + 0.12))
