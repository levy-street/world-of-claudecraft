"""Hollis Reedwater's rod, modelled in Blender.

Run through scripts/fishing_tournament/blender/export_angler_props.mjs. Writes
<out>/angler_rod.glb: his everyday rod (cork grip, green blank, a silver spool reel), the
rod skins' own body (rod_skins.py), grip on the origin. His hat is code-built
(scripts/fishing_tournament/build_angler_props_glb.mjs).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rod_skins as rods  # noqa: E402

OUT = rods.OUT

# --- the rod ---------------------------------------------------------------------

rods.reset()
mats = rods.mats(grip=rods.material("cork", 0xC49A62, roughness=0.85))
rod = rods.join([*rods.rod_body(mats), *rods.spool_reel(mats, 1.15)], "angler_rod")
rods.export("angler_rod", [rod])

