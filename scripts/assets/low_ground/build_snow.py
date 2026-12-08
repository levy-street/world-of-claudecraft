# Builds the painted set's SNOW layer for the tiers with full splat shading, from the same
# painting the Low set's snow tile comes from (paint/snow.png).
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/assets/low_ground/build_snow.py
#
# It replaces Snow010A, a near blank photo (a spread of three levels in 255): every snowfield
# drawn with it was one flat sheet. The painting is moved onto that photo's brightness and
# pale blue, a little under its white so the drifts' lit edges have room, and keeps its own
# light and shade.
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "eastbrook_houses"))
import paint  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = os.path.join(ROOT, ARGS[0]) if ARGS else os.path.join(ROOT, "public", "textures", "terrain", "Painted_Snow_Color.jpg")
SIZE = 1024
TARGET = np.array([212.0, 228.0, 247.0]) / 255.0  # Snow010A is (223, 239, 252)
CONTRAST = 1.25
HUE = 0.75  # how much of the painting's lavender stays in its shade


def blur_wrap(a, sigma):
    h, w = a.shape[:2]
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    k = np.exp(-2.0 * (np.pi * sigma) ** 2 * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * k))


rgb = paint.wrap_edges(paint.resize(paint.load(os.path.join(HERE, "paint", "snow.png"))[..., :3], SIZE, SIZE), band=24)
# the big soft blotches are what the eye reads as a repeat: half of them go
for c in range(3):
    broad = blur_wrap(rgb[..., c], SIZE / 9.0)
    rgb[..., c] -= (broad - rgb[..., c].mean()) * 0.5
mean = rgb.reshape(-1, 3).mean(axis=0)
delta = (rgb - mean) * CONTRAST
grey = (delta * np.array([0.3, 0.59, 0.11])).sum(axis=-1, keepdims=True)
delta = grey + (delta - grey) * HUE
# a soft shoulder at white, so a lit edge rolls off and does not clip flat
out = TARGET + np.where(delta > 0.0, np.tanh(delta / 0.11) * 0.11, delta)
out = np.clip(out, 0.0, 1.0)
out += TARGET - out.reshape(-1, 3).mean(axis=0)

image = bpy.data.images.new("out", SIZE, SIZE, alpha=False)
rgba = np.ones((SIZE, SIZE, 4), dtype=np.float32)
rgba[..., :3] = np.clip(out, 0.0, 1.0)
image.pixels.foreach_set(rgba[::-1].ravel())
image.filepath_raw = OUT
image.file_format = "JPEG"
scene = bpy.context.scene
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 92
scene.view_settings.view_transform = "Standard"
image.save_render(OUT, scene=scene)
print("SNOW", OUT, "mean", np.round(out.reshape(-1, 3).mean(axis=0) * 255, 1), "sd", np.round(out.reshape(-1, 3).std(axis=0) * 255, 1), os.path.getsize(OUT))
