"""The Master Baiter Invitational rod skins' card art: one 512px subject render per
skin, from the shipped GLB (public/models/tools/rod_skins/<id>.glb), the rod laid
on the card's diagonal with its grip and reel (each skin's signature) up front.
The render is the SUBJECT on a transparent film; render_rod_skin_cards.mjs paints
the ground under it and writes public/ui/store/rod_skins/<id>.webp.

  blender --background --factory-startup --python \
      scripts/fishing_tournament/blender/render_rod_skin_cards.py -- <glb> <out.png>

Original work for this project.
"""
import math
import sys

import bpy
from mathutils import Euler, Vector

GLB, OUT = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)

# One pivot for every part: lay the rod point up and to the right, reel toward us.
pivot = bpy.data.objects.new("pivot", None)
bpy.context.scene.collection.objects.link(pivot)
for obj in list(bpy.data.objects):
    if obj is not pivot and obj.parent is None:
        obj.parent = pivot
pivot.rotation_mode = "XYZ"
pivot.rotation_euler = Euler((0, math.radians(-42), math.radians(-28)), "XYZ")
bpy.context.view_layer.update()

meshes = [o for o in bpy.data.objects if o.type == "MESH"]
pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
# Close on the grip and reel (each skin's signature): the frame sits a third of
# the way up from the butt, the blank running out past the top left corner.
butt = Vector((hi.x, (lo.y + hi.y) / 2, lo.z))
tip = Vector((lo.x, (lo.y + hi.y) / 2, hi.z))
centre = butt.lerp(tip, 0.3)

sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x = sc.render.resolution_y = 512
sc.render.film_transparent = True
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("w")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.06, 0.07, 0.09, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.6

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = max(hi.x - lo.x, hi.z - lo.z) * 0.62
cam.location = centre + Vector((0, -12, 0))
cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()


def light(name, energy, color, loc, size):
    obj = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    obj.data.energy = energy
    obj.data.color = color
    obj.data.size = size
    obj.location = loc
    obj.rotation_euler = (centre - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(obj)


light("key", 60, (1.0, 0.92, 0.8), centre + Vector((-1.2, -1.8, 1.4)), 1.2)
light("rim", 45, (0.7, 0.85, 1.0), centre + Vector((1.4, 1.2, 0.6)), 1.0)
light("fill", 10, (0.9, 0.9, 1.0), centre + Vector((0.8, -1.6, -1.0)), 1.6)

sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print("CARD", OUT)
