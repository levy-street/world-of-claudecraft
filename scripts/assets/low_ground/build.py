# Builds the Low tier's painted ground: six paintings (the meadow, earth and rock the higher
# tiers wear, plus sand, snow and scorched earth painted for this set) turned into NEUTRAL
# tiles and packed into one compressed texture array.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/assets/low_ground/build.py
#   scripts/assets/low_ground/encode.sh
#
# Neutral, because on Low the COLOUR of the ground is the vertex colour: that is where every
# zone's palette, its lushness patches, its roads and its shade live, and a full colour tile
# would paint all of them the same green. So a tile carries only what the brush did: its light
# and shade, and a part of its hue variety, round a middle grey. The Low shader multiplies the
# vertex colour by twice the tile, so an average texel changes nothing, and a tile seen from
# far away (its small mips) fades to exactly the plain ground colour.
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "eastbrook_houses"))
import paint  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
EASTBROOK = os.path.join(HERE, "..", "eastbrook_ground", "paint")
OUT = os.path.join(ROOT, "tmp", "low_ground")
SIZE = 512
WORK = 1024
# name -> (painting, spread, hue, flatten): `spread` is the standard deviation the tile's
# brightness ratio ends with (how strong the painting reads), `hue` how much of its colour
# variety it keeps, `flatten` how much of its large soft blotches is taken out (a blotch is
# what the eye picks up as a repeat).
# The order IS the layer order in the array: src/render/low_ground_core.ts reads it back.
LAYERS = [
    ("meadow", os.path.join(EASTBROOK, "meadow.png"), 0.26, 0.45, 0.75),
    ("earth", os.path.join(EASTBROOK, "earth.png"), 0.33, 0.45, 0.6),
    ("rock", os.path.join(EASTBROOK, "rock.png"), 0.34, 0.40, 0.5),
    ("sand", os.path.join(HERE, "paint", "sand.png"), 0.17, 0.35, 0.6),
    ("snow", os.path.join(HERE, "paint", "snow.png"), 0.13, 0.45, 0.6),
    ("scorch", os.path.join(HERE, "paint", "scorch.png"), 0.36, 0.40, 0.6),
]
LOW, HIGH = 0.22, 1.92  # a texel never darkens or lifts the ground past these


def to_linear(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.4505937099 + 0.3321723, -0.8086757660]])
M2[2] = [0.0259040371, 0.7827717662, -0.8086757660]
M1I, M2I = np.linalg.inv(M1), np.linalg.inv(M2)


def to_oklab(lin):
    return np.cbrt(lin @ M1.T) @ M2.T


def from_oklab(lab):
    return (lab @ M2I.T) ** 3 @ M1I.T


def blur_wrap(a, sigma):
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    k = np.exp(-2.0 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * k))


def soft_clip(x, limit):
    return np.tanh(x / limit) * limit


def build(name, source, spread, hue, flatten):
    rgb = paint.load(source)[..., :3]
    rgb = paint.wrap_edges(paint.resize(rgb, WORK, WORK), band=24)
    lab = to_oklab(to_linear(rgb))
    light = lab[..., 0]
    # 1. take the big soft blotches out of the light, keep the brush strokes
    broad = blur_wrap(light, WORK / 9.0)
    light = light - (broad - light.mean()) * flatten
    # 2. the brightness RATIO to the tile's own middle, at the wanted strength. Worked in
    # log so a dark stroke and a light one of equal weight stay equal, then soft limited.
    lin = np.maximum(light, 1e-3) ** 3
    log = np.log(lin / np.exp(np.log(lin).mean()))
    log = log / log.std() * spread
    # Lights are held back and darks deepened: the ground under a tile is often bright already
    # (a sunlit meadow, a pale road), and there a strong light only clips to white while a
    # dark crack always shows. The mean is put back afterwards, so nothing gets darker overall.
    log = np.where(log > 0.0, soft_clip(log * 0.8, 1.9 * spread), soft_clip(log * 1.25, 3.4 * spread))
    ratio = np.exp(log)
    ratio /= ratio.mean()
    # 3. hue variety round neutral (the mean hue belongs to the zone, not the tile)
    a = soft_clip((lab[..., 1] - lab[..., 1].mean()) * hue, 0.03)
    b = soft_clip((lab[..., 2] - lab[..., 2].mean()) * hue, 0.03)
    grey = np.cbrt(np.clip(ratio, LOW, HIGH) * 0.5)
    out = from_oklab(np.stack([grey, a, b], axis=-1))
    # down to size in LINEAR light, so the small mips keep the middle grey too
    out = np.clip(out, 0.0, 1.0)
    out = out.reshape(SIZE, WORK // SIZE, SIZE, WORK // SIZE, 3).mean(axis=(1, 3))
    # 4. exactly neutral per channel: the average texel is the ground's own colour
    for _ in range(6):
        out = np.clip(out * (0.5 / out.reshape(-1, 3).mean(axis=0)), LOW * 0.5, 0.98)
    mean = out.reshape(-1, 3).mean(axis=0)
    luma = out @ np.array([0.2126, 0.7152, 0.0722])
    rgba = np.ones((SIZE, SIZE, 4))
    rgba[..., :3] = to_srgb(out)
    paint.save(os.path.join(OUT, f"{name}.png"), rgba)
    print("TILE", name, "mean", np.round(mean, 4), "sd of ratio", round(float((luma / 0.5).std()), 3), "min/max", round(float(luma.min() * 2), 2), round(float(luma.max() * 2), 2))


os.makedirs(OUT, exist_ok=True)
for row in LAYERS:
    build(*row)
print("WROTE", OUT)
