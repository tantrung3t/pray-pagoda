# Fill the colour of transparent texels in a leaf atlas from the nearest leaves (push-pull), so linear
# filtering and mipmaps never blend leaf edges with black. Alpha is left untouched.
import sys
import numpy as np
from PIL import Image

src, w, h, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
a = np.fromfile(src, np.uint8).reshape(h, w, 4).astype(np.float64)
rgb = a[..., :3] / 255.0
# work in linear light so the fill matches what the GPU's filtering averages
lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
wgt = (a[..., 3] >= 240).astype(np.float64)

def down(c, m):
    H, W = m.shape
    c2 = (c * m[..., None]).reshape(H // 2, 2, W // 2, 2, 3).sum((1, 3))
    m2 = m.reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    return np.where(m2[..., None] > 0, c2 / np.maximum(m2, 1e-9)[..., None], 0), np.minimum(m2, 1)

levels = [(lin, wgt)]
c, m = lin, wgt
while min(m.shape) > 1:
    c, m = down(c, m)
    levels.append((c, m))
# pull: fill the empty texels of each level from the coarser level, from coarse to fine
fill = levels[-1][0]
for c, m in reversed(levels[:-1]):
    up = np.repeat(np.repeat(fill, 2, 0), 2, 1)
    # soften the blocks of the coarser level a little (3x3 box filter)
    p = np.pad(up, ((1, 1), (1, 1), (0, 0)), mode='edge')
    up = sum(p[i:i + up.shape[0], j:j + up.shape[1]] for i in range(3) for j in range(3)) / 9
    fill = np.where(m[..., None] > 0, c, up)
# Solid texels keep their colour. Edge texels were darkened (blended toward the black background when
# the atlas was composed), which shows as a dark outline after alpha testing: blend them toward the
# colour of the leaves next to them, fully below the alpha-test threshold.
t = np.clip((a[..., 3] - 128) / (240 - 128), 0, 1)[..., None]
t = t * t * (3 - 2 * t)
res = fill * (1 - t) + lin * t
srgb = np.where(res <= 0.0031308, res * 12.92, 1.055 * res ** (1 / 2.4) - 0.055)
o = np.concatenate([np.clip(srgb * 255 + 0.5, 0, 255).astype(np.uint8), a[..., 3:].astype(np.uint8)], -1)
o.tofile(out + '.rgba')
Image.fromarray(o).save(out + '.png')
Image.fromarray(o[..., :3]).resize((w // 2, h // 2)).save(out + '_rgb.png')
