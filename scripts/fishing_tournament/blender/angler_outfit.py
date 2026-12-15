"""Hollis Reedwater's outfit (the Master Baiter Invitational Master), modelled in Blender.

Run through scripts/fishing_tournament/blender/export_angler_outfit.mjs. Imports the WOC
male body (an uncompressed copy of public/models/chars/players/woc/base_male.glb, written
by the export script), builds the clothes on it in its T-pose, and exports them skinned to
the body's own armature as <out>/angler_outfit_male.glb:

  a red flannel shirt (a woven check texture) with rolled cuffs
  olive chest waders and their two suspender straps, buckled at the bib
  black rubber boots with a raised sole

Each garment is a copy of the body cut along clean planes, pushed out, thickened and
smoothed, so it keeps the body's bone weights exactly and bends with it. Small added
pieces (cuffs, buckles) are weighted to the bone they ride. The body is
one unit tall here: feet at z 0, the neck at z 1, front facing -Y, the arms out along X.
"""

import math
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
BODY = argv[argv.index("--body") + 1]
OUT = argv[argv.index("--out") + 1]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BODY)
body = next(o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
for o in list(bpy.data.objects):
    if o not in (body, rig):
        bpy.data.objects.remove(o)
GROUPS = [g.name for g in body.vertex_groups]


def lin(h):
    c = [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name, color, roughness=0.8, metallic=0.0, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Roughness"].default_value = roughness
    p.inputs["Metallic"].default_value = metallic
    if image is None:
        p.inputs["Base Color"].default_value = (*lin(color), 1)
    else:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], p.inputs["Base Color"])
    return m


def flannel_image():
    """A red-and-black woven check with fine cream threads: 128 px, tiling."""
    size = 128
    img = bpy.data.images.new("flannel", size, size)
    red, dark, cream = lin(0x9A2A22), lin(0x2A1412), lin(0xE8D8B8)
    px = []
    for y in range(size):
        for x in range(size):
            bx = (x // 32) % 2
            by = (y // 32) % 2
            c = red
            if bx and by:
                c = dark
            elif bx or by:
                c = [r * 0.62 + d * 0.38 for r, d in zip(red, dark)]
            if x % 32 in (15, 16) or y % 32 in (15, 16):
                c = [v * 0.55 + w * 0.45 for v, w in zip(c, cream)]
            if (x + y) % 2 == 0:  # the twill
                c = [v * 0.92 for v in c]
            px.extend((*c, 1.0))
    img.pixels = px
    img.pack()
    return img


MATS = {
    "shirt": material("Flannel", 0, roughness=0.9, image=flannel_image()),
    "cuff": material("Flannel Cuff", 0x6E1D1A, roughness=0.9),
    "waders": material("Wader Rubber", 0x44523A, roughness=0.45),
    "strap": material("Strap", 0x2C3626, roughness=0.6),
    "buckle": material("Buckle", 0xB8B8B0, roughness=0.35, metallic=0.5),
    "boots": material("Boot Rubber", 0x1F201C, roughness=0.5),
}


def share(v, dl, names):
    w = 0.0
    for gi, gw in v[dl].items():
        if GROUPS[gi] in names:
            w += gw
    return w


HANDS = {"wrist.l", "wrist.r", "hand.l", "hand.r", "handslot.l", "handslot.r"}


def shoulder_swell(co):
    """Extra standoff over the shoulder tops and the base of the neck (0 elsewhere)."""
    up = max(0.0, min(1.0, (co.z - 0.88) / 0.05))
    side = max(0.0, 1.0 - abs(abs(co.x) - 0.09) / 0.09)
    return 0.012 * up * side


def garment(name, cuts, mat, offset, thick, drop=None, subsurf=0):
    """A copy of the body cut by `cuts` (each (point, normal): keep the side the normal
    faces), minus faces whose corners all satisfy `drop`, pushed out along its normals,
    thickened and smoothed."""
    ob = body.copy()
    ob.data = body.data.copy()
    ob.name = name
    ob.data.name = name
    bpy.context.collection.objects.link(ob)
    for m in list(ob.modifiers):
        ob.modifiers.remove(m)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # The body is split along its UV seams: weld it first, or pushing out tears it open.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for co, no in cuts:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_inner=True)
    if drop is not None:
        dl = bm.verts.layers.deform.active
        gone = [f for f in bm.faces if all(drop(v, dl) for v in f.verts)]
        bmesh.ops.delete(bm, geom=gone, context="FACES")
    # Push out along the vertex normals: the base offset, plus a swell over the tops of
    # the shoulders, where the skin folds as the arms come down from the T-pose and
    # would otherwise poke through the cloth.
    bm.normal_update()
    moves = [(v, v.normal * (offset + shoulder_swell(v.co))) for v in bm.verts]
    for v, d in moves:
        v.co += d
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    s = ob.modifiers.new("thick", "SOLIDIFY")
    s.thickness = thick
    s.offset = 1
    if subsurf:
        ss = ob.modifiers.new("smooth", "SUBSURF")
        ss.levels = subsurf
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def keep_above(z):
    return (Vector((0, 0, z)), Vector((0, 0, 1)))


def keep_below(z):
    return (Vector((0, 0, z)), Vector((0, 0, -1)))


def keep_x_below(x):
    return (Vector((x, 0, 0)), Vector((-1, 0, 0)))


def keep_x_above(x):
    return (Vector((x, 0, 0)), Vector((1, 0, 0)))


def weighted(ob, bone):
    """Bind a rigid added piece to one bone of the rig."""
    ob.vertex_groups.clear()
    g = ob.vertex_groups.new(name=bone)
    g.add([v.index for v in ob.data.vertices], 1.0, "REPLACE")
    return ob


def surface_point(near, toward=Vector((0, -1, 0))):
    """The body vertex nearest `near`, and its normal (where a piece sits on the skin)."""
    best = min(body.data.vertices, key=lambda v: (v.co - near).length)
    return best.co.copy(), best.normal.copy()


def ring_measure(axis, at, width=0.006, within=None):
    """Centre and radius of the body's cross-section across `axis` at `at` (only the
    vertices `within` accepts: at the neck's height the T-posed arms are level with it)."""
    pts = [
        v.co
        for v in body.data.vertices
        if abs(v.co[axis] - at) < width and (within is None or within(v.co))
    ]
    c = sum(pts, Vector()) / len(pts)
    r = max((p - c).length for p in pts)
    return c, r


pieces = []

# The shirt: torso and arms to the wrist, tucked into the waders.
pieces.append(
    garment(
        "Outfit_Shirt",
        [keep_above(0.765), keep_below(0.982), keep_x_below(0.47), keep_x_above(-0.47)],
        MATS["shirt"],
        # Far enough off the skin that the body never pokes through where the shoulders
        # fold as the arms come down from the T-pose.
        0.013,
        0.004,
        drop=lambda v, dl: share(v, dl, HANDS) > 0.85,
    )
)
# Rolled cuffs at the wrists.
for s, side in ((1, "l"), (-1, "r")):
    c, r = ring_measure(0, s * 0.445, 0.006)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=r + 0.015, minor_radius=0.009, location=(s * 0.445, c.y, c.z),
        rotation=(0, math.pi / 2, 0), major_segments=24, minor_segments=8,
    )
    cuff = bpy.context.object
    cuff.name = f"Outfit_Cuff_{side}"
    cuff.data.materials.append(MATS["cuff"])
    pieces.append(weighted(cuff, f"lowerarm.{side}"))

# The chest waders, from the boots up to the bib.
pieces.append(
    garment("Outfit_Waders", [keep_above(0.12), keep_below(0.79)], MATS["waders"], 0.02, 0.006,
            drop=lambda v, dl: share(v, dl, HANDS) > 0.3)
)
# The straps: rising out of the waders' top edge, over each shoulder and back down into
# the waders behind, buckled where they meet the bib.
for s in (1, -1):
    lo, hi = (0.042, 0.066) if s > 0 else (-0.066, -0.042)
    pieces.append(
        garment(
            "Outfit_Strap",
            [keep_above(0.775), keep_below(0.978), keep_x_above(lo), keep_x_below(hi)],
            MATS["strap"],
            0.022,
            0.004,
            subsurf=0,
        )
    )
    co, no = surface_point(Vector((s * 0.054, -0.12, 0.79)))
    bpy.ops.mesh.primitive_cube_add(size=1, location=co + no * 0.03)
    b = bpy.context.object
    b.scale = (0.03, 0.008, 0.022)
    bpy.ops.object.transform_apply(scale=True)
    b.name = "Outfit_Buckle"
    b.data.materials.append(MATS["buckle"])
    pieces.append(weighted(b, "spine"))

# Rubber boots to mid-shin, with a raised sole.
pieces.append(garment("Outfit_Boots", [keep_below(0.21)], MATS["boots"], 0.028, 0.008))
pieces.append(garment("Outfit_Soles", [keep_below(0.025)], MATS["boots"], 0.036, 0.012, subsurf=0))

# UVs for the flannel: a projection per garment, the check repeated across it.
shirt = pieces[0]
bpy.ops.object.select_all(action="DESELECT")
shirt.select_set(True)
bpy.context.view_layer.objects.active = shirt
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
bpy.ops.object.mode_set(mode="OBJECT")
uv = shirt.data.uv_layers.active
for loop in uv.data:
    loop.uv = (loop.uv[0] * 5, loop.uv[1] * 5)

# Every piece rides the body's armature.
for p in pieces:
    p.parent = rig
    m = p.modifiers.new("Armature", "ARMATURE")
    m.object = rig

bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
for p in pieces:
    p.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.export_scene.gltf(
    filepath=f"{OUT}/angler_outfit_male.glb",
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_skins=True,
    export_animations=False,
    export_def_bones=False,
    export_normals=True,
    export_texcoords=True,
    export_tangents=False,
    export_materials="EXPORT",
    export_image_format="AUTO",
)
print("wrote angler_outfit_male.glb", len(pieces), "pieces")
