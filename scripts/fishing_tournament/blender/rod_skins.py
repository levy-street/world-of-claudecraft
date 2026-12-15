"""The Master Baiter Invitational's five rod skins, modelled in Blender.

Run through scripts/fishing_tournament/blender/export_rod_skins.mjs (background Blender).
Each skin is written to <out>/<id>.glb to the weapon grip convention: the grip on the
origin, the blank running up +Z (glTF +Y after export), the reel facing -Y (glTF +Z), its
face looking out along +-X. All five share one silhouette (grip, collars, reel seat,
tapered blank, ring guides, a short line from the tip to a lure) so a skin swaps onto the
same model; the reel, grip, blank finish and lure carry each skin's identity, after the
rod-skin concept sheet.

Moving or glowing pieces are their own objects, named as the game animates them:
  every skin       lure                      the line and lure hanging off the tip
  gilded_reel      twinkle                   a star flash that runs up the gold blank
  osmium_glowreel  glow                      violet veins, glowing grip, reel ring: breathing
  emberdrake_rod   drake_head, drake_eyes    an iron-taloned eye housing; the burning eye
  cogwound_rod     cog_main, cog_small, cog_third   a three-cog train that rocks
  sweetheart_rod   heart                     the heart reel, which gently beats
"""

import math
import sys

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[argv.index("--out") + 1] if "--out" in argv else "."

REEL = Vector((0.0, -0.105, 0.09))  # where every reel sits (in front of the grip)
TIP_Z = 1.78
GRIP_TOP = 0.2


# --- scene helpers -----------------------------------------------------------


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(h):
    c = [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def material(name, color, metallic=0.0, roughness=0.5, emission=None, strength=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*srgb(color), 1)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = roughness
    if emission is not None:
        p.inputs["Emission Color"].default_value = (*srgb(emission), 1)
        p.inputs["Emission Strength"].default_value = strength
    return m


def select_only(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def finish(obj, mat, smooth=True, bevel=0.0, subsurf=0):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if bevel > 0:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 2
        m.limit_method = "ANGLE"
    if subsurf:
        m = obj.modifiers.new("subsurf", "SUBSURF")
        m.levels = subsurf
        m.render_levels = subsurf
    if smooth and obj.type == "MESH":
        # Smooth by angle: a cylinder's caps must not bend its side normals (smoothing
        # across a cap darkens a whole blank from one end).
        select_only(obj)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    else:
        for poly in obj.data.polygons:
            poly.use_smooth = False
    return obj


def apply_mods(obj):
    select_only(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def bake(obj):
    """Apply the object's own rotation and scale (never anything else selected)."""
    select_only(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def join(objs, name):
    for o in objs:
        apply_mods(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    return obj


def cylinder(r1, r2, depth, z0, verts=24, name="cyl", loc=(0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=(loc[0], loc[1], z0 + depth / 2)
    )
    o = bpy.context.object
    o.name = name
    return o


def disc(r, thick, centre, name="disc", verts=40):
    """A disc whose faces look along +-X (the reel's face direction)."""
    o = cylinder(r, r, thick, -thick / 2, verts=verts, name=name)
    o.rotation_euler = (0, math.pi / 2, 0)
    bake(o)
    o.location = centre
    return o


def torus(major, minor, loc, rot=(0, 0, 0), name="ring", seg=32, mseg=8):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, location=loc, rotation=rot,
        major_segments=seg, minor_segments=mseg,
    )
    o = bpy.context.object
    o.name = name
    return o


def face_ring(major, minor, centre, name="ring"):
    """A torus lying on the reel face (its axis along X)."""
    return torus(major, minor, centre, (0, math.pi / 2, 0), name)


def sphere(r, loc, scale=(1, 1, 1), name="sph", seg=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=rings)
    o = bpy.context.object
    o.scale = scale
    bake(o)
    o.name = name
    return o


def box(size, loc, rot=(0, 0, 0), name="box"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bake(o)
    o.name = name
    return o


def cone(r, depth, loc, rot=(0, 0, 0), name="cone", verts=12):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    return bake(o)


def tube(points, radius, name, taper=None):
    """A round tube along a polyline (a bevelled curve converted to mesh)."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, p in enumerate(points):
        spline.points[i].co = (*p, 1)
        if taper:
            spline.points[i].radius = taper(i / max(1, len(points) - 1))
    ob = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(ob)
    select_only(ob)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.view_layer.objects.active


def blank_radius(z):
    return 0.019 - (z - 0.36) / 1.36 * 0.0135


def helix(r_of_z, z0, z1, turns, phase, radius, name, steps=120):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        z = z0 + t * (z1 - z0)
        a = phase + t * turns * math.tau
        r = r_of_z(z)
        pts.append((math.cos(a) * r, math.sin(a) * r, z))
    return tube(pts, radius, name)


def heart_mesh(size, thick, name):
    """A rounded heart in the YZ plane (faces along +-X), centred on the origin."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.extrude = thick
    curve.bevel_depth = thick * 0.8
    curve.bevel_resolution = 4
    spline = curve.splines.new("BEZIER")
    s = size / 0.075
    pts = [
        ((0, -0.075), (0.045, -0.035), (-0.045, -0.035)),
        ((0.07, 0.03), (0.07, 0.075), (0.075, -0.01)),
        ((0, 0.045), (-0.02, 0.085), (0.02, 0.085)),
        ((-0.07, 0.03), (-0.075, -0.01), (-0.07, 0.075)),
    ]
    spline.bezier_points.add(len(pts) - 1)
    for i, (co, hr, hl) in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = (co[0] * s, co[1] * s, 0)
        bp.handle_right = (hr[0] * s, hr[1] * s, 0)
        bp.handle_left = (hl[0] * s, hl[1] * s, 0)
    spline.use_cyclic_u = True
    ob = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(ob)
    select_only(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.rotation_euler = (math.pi / 2, 0, math.pi / 2)
    bake(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


# --- the rod every skin shares ----------------------------------------------


def rod_body(m):
    """Smooth grip between two collars, an end cap, the reel seat, the tapered blank,
    ring guides on wrapped feet."""
    parts = []
    parts.append(finish(cylinder(0.031, 0.033, 0.34, -0.14, verts=28, name="grip"), m["grip"]))
    parts.append(finish(cylinder(0.036, 0.036, 0.03, -0.17, verts=28, name="cap"), m["cap"], bevel=0.004))
    for z in (-0.14, 0.135, GRIP_TOP - 0.005):
        parts.append(finish(cylinder(0.035, 0.035, 0.018, z - 0.009, verts=28, name="collar"), m["collar"], bevel=0.003))
    parts.append(finish(cylinder(0.026, 0.026, 0.16, GRIP_TOP, verts=24, name="seat"), m["seat"], bevel=0.002))
    parts.append(finish(cylinder(0.029, 0.029, 0.014, 0.355, verts=24, name="seat_ring"), m["collar"], bevel=0.002))
    parts.append(finish(cylinder(0.019, 0.0055, TIP_Z - 0.06 - 0.36, 0.36, verts=20, name="blank"), m["blank"]))
    parts.append(finish(cylinder(0.0055, 0.0035, 0.06, TIP_Z - 0.06, verts=12, name="tip"), m["tip"]))
    parts.append(finish(sphere(0.006, (0, 0, TIP_Z)), m["guide"]))
    for i, z in enumerate((0.62, 0.9, 1.14, 1.36, 1.55, 1.7)):
        rr = 0.022 * (1 - i * 0.12)
        br = blank_radius(z)
        parts.append(finish(torus(rr, 0.0028, (0, -(br + rr + 0.008), z), (math.pi / 2, 0, 0), "guide", 24, 6), m["guide"]))
        parts.append(finish(box((0.004, br + rr * 0.6, 0.012), (0, -(br + 0.004), z), name="foot"), m["guide"]))
        parts.append(finish(cylinder(br + 0.0025, br + 0.0025, 0.028, z - 0.014, verts=16, name="wrap"), m["wrap"]))
    # The reel foot that joins every reel to the seat.
    parts.append(finish(box((0.014, 0.05, 0.022), (0, -0.05, REEL.z), name="reel_foot"), m["collar"], bevel=0.003))
    return parts


def lure_line(lure_parts, line_mat, drop=0.3):
    """The line from the tip, sagging out and down to the lure, plus the lure itself
    (already built around the origin) hung at its end. One object: `lure`."""
    end = Vector((0, -0.13, TIP_Z - drop))
    pts = []
    for i in range(13):
        t = i / 12
        p = Vector((0, 0, TIP_Z)).lerp(end, t)
        p.y -= math.sin(t * math.pi) * 0.04
        pts.append(tuple(p))
    line = finish(tube(pts, 0.0012, "line"), line_mat)
    for lp in lure_parts:
        lp.location += end + Vector((0, 0, -0.012))
    eye = finish(torus(0.005, 0.0012, end, (math.pi / 2, 0, 0), "lure_eye", 12, 4), line_mat)
    return join([line, eye, *lure_parts], "lure")


def crank(m, k, z_off=0.0):
    """The reel's crank arm and knob, on the +X face."""
    x = 0.034 * k
    arm = finish(box((0.006, 0.012, 0.07 * k), (x, REEL.y + 0.015 * k, REEL.z - 0.03 * k + z_off), (0.5, 0, 0), "crank"), m["crank"], bevel=0.002)
    knob = finish(cylinder(0.01, 0.01, 0.026, 0, verts=16, name="knob"), m["knob"])
    knob.rotation_euler = (0, math.pi / 2, 0)
    bake(knob)
    knob.location = (x + 0.016, REEL.y + 0.032 * k, REEL.z - 0.058 * k + z_off)
    return [arm, knob]


def spool_reel(m, k=1.25, rings=2):
    """A classic spool reel: two side plates, the line spool, concentric rings on the
    face, and the crank."""
    parts = []
    for s in (-1, 1):
        parts.append(finish(disc(0.062 * k, 0.008, (s * 0.024 * k, REEL.y, REEL.z), "plate"), m["reel"], bevel=0.002))
    parts.append(finish(disc(0.05 * k, 0.04 * k, (0, REEL.y, REEL.z), "spool"), m["line"]))
    for i in range(rings):
        parts.append(finish(face_ring((0.05 - i * 0.018) * k, 0.003, (0.03 * k, REEL.y, REEL.z), "face_ring"), m["reel_trim"]))
    parts.append(finish(disc(0.012 * k, 0.012, (0.032 * k, REEL.y, REEL.z), "hub"), m["reel_trim"]))
    return parts + crank(m, k)


def export(id_, keep):
    bpy.ops.object.select_all(action="DESELECT")
    for o in keep:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=f"{OUT}/{id_}.glb",
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_materials="EXPORT",
    )
    print("wrote", id_)


def mats(**over):
    base = {
        "grip": material("grip", 0x2A1A0C, roughness=0.7),
        "cap": material("cap", 0x2A1C12, roughness=0.5),
        "collar": material("collar", 0x8A8A8A, metallic=0.5, roughness=0.35),
        "seat": material("seat", 0x3A3A3A, metallic=0.5, roughness=0.35),
        "blank": material("blank", 0x23402C, roughness=0.35),
        "tip": material("tip", 0xC83A2A, roughness=0.4),
        "guide": material("guide", 0xC8C8C8, metallic=0.6, roughness=0.25),
        "wrap": material("wrap", 0x1A1A1A, roughness=0.5),
        "reel": material("reel", 0xB0B0B0, metallic=0.4, roughness=0.3),
        "reel_trim": material("reel_trim", 0x5A5A5A, metallic=0.4, roughness=0.3),
        "line": material("line", 0xE8E2CC, roughness=0.6),
        "crank": material("crank", 0x5A5A5A, metallic=0.4, roughness=0.3),
        "knob": material("knob", 0x2A1C12, roughness=0.4),
        "fishing_line": material("fishing_line", 0xE8E4D8, roughness=0.4),
    }
    base.update(over)
    return base


# --- 1. Gilded Reel ------------------------------------------------------------
# Flashy polished gold with an occasional twinkle running up the blank; a dark grip
# between gold collars, a gold reel ringed on its face, a gold drop lure.


def gilded():
    reset()
    gold = material("gold", 0xF0C048, metallic=0.32, roughness=0.22)
    pale = material("pale_gold", 0xFFE48A, metallic=0.45, roughness=0.15)
    deep = material("deep_gold", 0xB0862A, metallic=0.45, roughness=0.3)
    m = mats(
        grip=material("ebony", 0x241608, roughness=0.55), cap=gold, collar=gold, seat=deep, blank=gold,
        tip=pale, guide=pale, wrap=deep, reel=gold, reel_trim=deep, line=material("gold_line", 0xF4E2A8, roughness=0.4),
        crank=deep, knob=pale,
    )
    rod = join([*rod_body(m), *spool_reel(m, 1.25, 3)], "rod")
    drop = finish(sphere(0.016, (0, 0, -0.012), (1, 1, 1.0), "drop"), gold, subsurf=1)
    point = finish(cone(0.0155, 0.03, (0, 0, 0.012), name="drop_top", verts=16), gold)
    lure = lure_line([drop, point], m["fishing_line"])
    # The twinkle: a four-point star made of two crossed planes, so it reads from any
    # side; it sits at the foot of the blank and the game runs it up toward the tip.
    bm = bmesh.new()
    for axis in (0, 1):
        pts = []
        for i in range(8):
            a = i / 8 * math.tau
            r = 0.045 if i % 2 == 0 else 0.009
            u, v = math.sin(a) * r, math.cos(a) * r
            pts.append(bm.verts.new((u, 0, v) if axis == 0 else (0, u, v)))
        c = bm.verts.new((0, 0, 0))
        for i in range(8):
            bm.faces.new((c, pts[i], pts[(i + 1) % 8]))
    me = bpy.data.meshes.new("twinkle")
    bm.to_mesh(me)
    tw = bpy.data.objects.new("twinkle", me)
    bpy.context.collection.objects.link(tw)
    tw.location = (0, 0, 0.5)
    tw.data.materials.append(material("twinkle", 0xFFF6C8, emission=0xFFE9A8, strength=6))
    export("gilded_reel", [rod, lure, tw])


# --- 2. Osmium Glowreel --------------------------------------------------------
# Dense blue-silver metal with violet veins, a faint slow purple glow and a softly
# glowing grip; a silver ringed reel, a violet crystal lure.


def osmium():
    reset()
    osm = material("osmium", 0xB4BEE6, metallic=0.22, roughness=0.25)
    dark = material("dark_osmium", 0x5A6090, metallic=0.25, roughness=0.3)
    m = mats(
        grip=dark, cap=material("steel", 0xC8CCE0, metallic=0.5, roughness=0.2), collar=material("steel", 0xC8CCE0),
        seat=dark, blank=osm, tip=material("violet_tip", 0xB08AFF, roughness=0.3), guide=material("steel", 0xC8CCE0),
        wrap=material("violet_wrap", 0x3A2A6A, roughness=0.5), reel=osm, reel_trim=material("steel", 0xC8CCE0),
        line=material("silver_line", 0xDADCEC, roughness=0.4), crank=dark, knob=material("steel", 0xC8CCE0),
    )
    rod = join([*rod_body(m), *spool_reel(m, 1.25, 2)], "rod")
    glow_mat = material("osmium_glow", 0x9A6AFF, emission=0x8A5AFF, strength=3)
    crystal = bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=0, radius=0.02, location=(0, 0, -0.01))
    gem = bpy.context.object
    gem.scale = (0.7, 0.7, 1.6)
    bake(gem)
    gem = finish(gem, material("crystal", 0xB08AFF, roughness=0.15, emission=0x8A5AFF, strength=1.2), smooth=False)
    lure = lure_line([gem], m["fishing_line"])
    # The glow: veins twisting up the blank, a glowing sleeve over the grip, and a ring
    # round the reel; one object so the game breathes them together.
    glows = []
    for k, phase in enumerate((0.0, 2.1, 4.2)):
        glows.append(helix(lambda z: blank_radius(z) + 0.0006, 0.4, 1.66, 2.2 + k * 0.3, phase, 0.0017, f"vein{k}"))
    glows.append(cylinder(0.0335, 0.0345, 0.24, -0.09, verts=28, name="grip_glow"))
    glows.append(face_ring(0.064 * 1.25, 0.0045, (0.026 * 1.25, REEL.y, REEL.z), "reel_glow"))
    for g in glows:
        finish(g, glow_mat)
    glow = join(glows, "glow")
    export("osmium_glowreel", [rod, lure, glow])


# --- 3. Emberdrake Rod -------------------------------------------------------------
# A red scaled blank veined with glowing lava, a red cross-hatched grip; the reel is a
# fiery drake's eye ringed with iron talons; an ember shard lure.


def emberdrake():
    reset()
    red = material("drake_red", 0xB0241A, roughness=0.35)
    iron = material("iron", 0x3A3230, metallic=0.55, roughness=0.4)
    m = mats(
        grip=material("grip_red", 0x8A1A14, roughness=0.55), cap=material("cap_red", 0x6A120E, roughness=0.4), collar=red,
        seat=iron, blank=red, tip=material("ember_tip", 0xFFA020, emission=0xFF7A10, strength=1.5),
        guide=material("ember_gold", 0xD0A060, metallic=0.4, roughness=0.25), wrap=material("black_wrap", 0x1A0A08, roughness=0.5),
        reel=iron, crank=iron, knob=red,
    )
    lava = material("lava", 0xFF8A20, emission=0xFF5A00, strength=2.5)
    rod_parts = rod_body(m)
    # Cross-hatching over the grip: black cord wound both ways.
    for d, ph in ((1, 0.0), (-1, 0.0), (1, math.pi), (-1, math.pi)):
        rod_parts.append(finish(helix(lambda z: 0.0335, -0.125, 0.125, d * 1.5, ph, 0.0018, "hatch", 60), material("hatch", 0x140606, roughness=0.6)))
    # Lava veins: cracks zig-zagging up the blank.
    for k, a0 in enumerate((0.4, 2.6, 4.5)):
        pts = []
        z = 0.42 + k * 0.05
        a = a0
        i = 0
        while z < 1.62:
            r = blank_radius(z) + 0.0004
            pts.append((math.cos(a) * r, math.sin(a) * r, z))
            z += 0.05
            a += 0.5 if i % 2 == 0 else -0.35
            i += 1
        rod_parts.append(finish(tube(pts, 0.0016, f"vein{k}"), lava))
    rod = join(rod_parts, "rod")
    # The eye housing: a dark red bowl on the seat, an iron rim, eight iron talons round it,
    # and a slit pupil laid over each face of the glowing eye.
    k = 1.25
    house = [finish(disc(0.064 * k, 0.05, (0, REEL.y, REEL.z), "bowl"), material("bowl", 0x3A0A08, roughness=0.5), bevel=0.006)]
    for s in (-1, 1):
        house.append(finish(face_ring(0.06 * k, 0.008, (s * 0.026, REEL.y, REEL.z), "rim"), iron))
        house.append(finish(box((0.004, 0.012, 0.07), (s * 0.04, REEL.y, REEL.z)), material("slit", 0x0A0202, roughness=0.3)))
    bone = material("talon", 0xC8B490, roughness=0.45)
    for i in range(12):
        a = i / 12 * math.tau + math.pi / 12
        r = 0.066 * k
        base = Vector((0, REEL.y + math.cos(a) * r, REEL.z + math.sin(a) * r))
        out = Vector((0, math.cos(a), math.sin(a)))
        side = Vector((0, -math.sin(a), math.cos(a)))
        pts = [base - out * 0.006, base + out * 0.016 + side * 0.003, base + out * 0.03 + side * 0.012, base + out * 0.038 + side * 0.026]
        house.append(finish(tube([tuple(p) for p in pts], 0.009, "talon", taper=lambda t: 1.0 - 0.9 * t), bone))
    head = join(house, "drake_head")
    eye_mat = material("drake_eye", 0xFFB020, emission=0xFF6A00, strength=6)
    eye = sphere(0.05 * k, (0, REEL.y, REEL.z), (0.62, 1, 1), "eye", 32, 20)
    drake_eyes = join([finish(eye, eye_mat)], "drake_eyes")
    shard = bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=0, radius=0.018, location=(0, 0, -0.012))
    shard = bpy.context.object
    shard.scale = (0.6, 0.6, 1.9)
    shard.rotation_euler = (0.2, 0.3, 0)
    bake(shard)
    lure = lure_line([finish(shard, material("ember_shard", 0xFF5A2A, roughness=0.2, emission=0xFF3A10, strength=1.5), smooth=False)], m["fishing_line"])
    export("emberdrake_rod", [rod, head, drake_eyes, lure])


# --- 4. Cogwound Rod -------------------------------------------------------------------
# Riveted steel and brass: a steel blank banded in brass, a dark riveted grip; the reel is
# a three-cog gear train in a steel housing, a small cog set on the face; a steel bolt lure.


def gear(radius, teeth, thick, name, mat, spokes=4, hub_mat=None):
    bpy.ops.object.select_all(action="DESELECT")
    bm = bmesh.new()
    inner = radius * 0.8
    pts = []
    for i in range(teeth * 4):
        a = i / (teeth * 4) * math.tau
        r = radius if (i % 4) in (1, 2) else inner
        pts.append((math.cos(a) * r, math.sin(a) * r))
    top = [bm.verts.new((-thick / 2, x, y)) for x, y in pts]
    face = bm.faces.new(top)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    for v in [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]:
        v.co.x += thick
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    for k in range(spokes):
        a = k / spokes * math.tau + math.pi / spokes
        hole = disc(radius * 0.19, thick * 3, (0, math.cos(a) * radius * 0.5, math.sin(a) * radius * 0.5), "hole", 16)
        bpy.context.view_layer.update()
        mod = ob.modifiers.new("hole", "BOOLEAN")
        mod.object = hole
        mod.operation = "DIFFERENCE"
        apply_mods(ob)
        bpy.data.objects.remove(hole)
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for poly in ob.data.polygons:
        poly.material_index = 0
    hub = finish(disc(radius * 0.22, thick * 1.6, (0, 0, 0), "hub", 16), hub_mat or mat)
    return join([ob, hub], name)


def cogwound():
    reset()
    brass = material("brass", 0xC8962A, metallic=0.45, roughness=0.28)
    steel = material("steel", 0xC8CED8, metallic=0.28, roughness=0.25)
    gun = material("gunmetal", 0x3A4048, metallic=0.25, roughness=0.45)
    m = mats(
        grip=gun, cap=brass, collar=brass, seat=steel, blank=steel, tip=brass, guide=brass,
        wrap=brass, reel=steel, reel_trim=gun, crank=steel, knob=brass,
    )
    rod_parts = rod_body(m)
    # Brass bands up the blank, rivet dots on the grip.
    for z in (0.5, 0.78, 1.02, 1.25):
        r = blank_radius(z) + 0.002
        rod_parts.append(finish(cylinder(r, r, 0.022, z - 0.011, verts=20, name="band"), brass, bevel=0.0015))
    for z in (-0.08, 0.0, 0.08):
        for a in (0.0, math.pi):
            rod_parts.append(finish(sphere(0.0045, (math.cos(a) * 0.033, math.sin(a) * 0.033, z), name="rivet", seg=10, rings=6), steel))
    # The housing: a steel back plate with a rim, riveted round.
    k = 1.25
    rod_parts.append(finish(disc(0.064 * k, 0.01, (-0.02, REEL.y, REEL.z), "backplate"), steel, bevel=0.003))
    rod_parts.append(finish(face_ring(0.064 * k, 0.006, (-0.012, REEL.y, REEL.z), "housing_rim"), gun))
    for i in range(10):
        a = i / 10 * math.tau
        rod_parts.append(finish(sphere(0.0045, (-0.012, REEL.y + math.cos(a) * 0.072, REEL.z + math.sin(a) * 0.072), name="rivet", seg=10, rings=6), brass))
    rod_parts += crank(m, k, 0.0)
    rod = join(rod_parts, "rod")
    # The train: a big brass cog in the middle, a second meshing below-left, and the
    # small steel cog set high on the face.
    main = gear(0.05, 14, 0.014, "cog_main", brass, spokes=5, hub_mat=gun)
    main.location = (0.002, REEL.y + 0.008, REEL.z + 0.006)
    third = gear(0.028, 9, 0.012, "cog_third", brass, spokes=3, hub_mat=gun)
    third.location = (0.012, REEL.y - 0.05, REEL.z - 0.042)
    small = gear(0.024, 8, 0.012, "cog_small", steel, spokes=3, hub_mat=brass)
    small.location = (0.016, REEL.y + 0.058, REEL.z + 0.062)
    bolt = bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.018, radius2=0.006, depth=0.04, location=(0, 0, -0.01), rotation=(math.pi, 0, math.pi / 4))
    bolt = bpy.context.object
    bolt.scale = (1, 0.45, 1)
    bake(bolt)
    lure = lure_line([finish(bolt, steel, smooth=False, bevel=0.002)], m["fishing_line"])
    export("cogwound_rod", [rod, main, small, third, lure])


# --- 5. Sweetheart Rod ------------------------------------------------------------------
# A soft pink blank, a pale wrapped grip; a red heart for the reel that gently beats, a
# pink crank across it, and a heart-shaped lure.


def sweetheart():
    reset()
    pink = material("pink", 0xF08CB8, roughness=0.35)
    rose = material("rose", 0xE86AA0, roughness=0.4)
    m = mats(
        grip=material("blush", 0xFAD8E4, roughness=0.55), cap=rose, collar=rose,
        seat=material("pearl", 0xF4E8EE, metallic=0.2, roughness=0.3), blank=pink,
        tip=material("white_tip", 0xFFFFFF, roughness=0.3), guide=material("silver", 0xE0E0E8, metallic=0.5, roughness=0.2),
        wrap=material("red_wrap", 0xD8243A, roughness=0.5), crank=rose, knob=material("knob_red", 0xD8243A, roughness=0.3),
    )
    rod_parts = rod_body(m)
    rod_parts.append(finish(helix(lambda z: 0.0335, -0.125, 0.125, 2.5, 0.0, 0.003, "wrap_ribbon", 80), pink))
    # The crank lies across the heart's face, its knob out past the lower lobe.
    arm = finish(box((0.006, 0.012, 0.11), (0.03, REEL.y + 0.01, REEL.z - 0.02), (0.75, 0, 0), "crank"), rose, bevel=0.002)
    knob = finish(sphere(0.012, (0.03, REEL.y + 0.05, REEL.z - 0.062), name="knob"), m["knob"])
    rod_parts += [arm, knob]
    rod = join(rod_parts, "rod")
    heart = heart_mesh(0.085, 0.014, "heart")
    heart.location = (0, REEL.y, REEL.z)
    finish(heart, material("heart_red", 0xD8243A, roughness=0.25))
    small = heart_mesh(0.018, 0.005, "lure_heart")
    finish(small, material("heart_red", 0xD8243A))
    lure = lure_line([small], m["fishing_line"])
    export("sweetheart_rod", [rod, heart, lure])


if __name__ == "__main__":
    for build in (gilded, osmium, emberdrake, cogwound, sweetheart):
        build()
