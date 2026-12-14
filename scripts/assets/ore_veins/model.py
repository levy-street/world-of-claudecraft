# The ore vein kit: a deterministic Blender factory.
#
# Every ore node in the world is a vein (src/sim/professions/wood_trees.ts runs where
# it stands). The renderer draws it from ONE GLB with named mesh nodes (the names are
# the runtime contract, see contract.mjs):
#
#   vein_<ore>_hi     the standing vein on the High and Ultra presets: a tall leaning
#                     pillar of split stone on a few broken base blocks, fine bright
#                     crack veins wandering over every face, the ore's main bands
#                     raised a touch proud of the stone, and clusters of chunky
#                     ore crystals (broken blocks, not spikes) out of the cracks
#   vein_<ore>_lo     the same vein on Low and Medium: the same shape, bands and
#                     clusters at about a third of the triangles
#   rubble_<ore>      what a player who mined it sees: the broken stump and a heap of
#                     chunks, a few still showing the ore
#
# for <ore> in copper, iron, osmium. Each vein node carries empties named
# Socket_glint_<k>: where the renderer's shimmer glints sit (src/render/ore_glints.ts).
#
#   blender --background --factory-startup --python \
#     scripts/assets/ore_veins/model.py -- --out <dir>
#
# Style: texture-free, every colour a VERTEX colour on smooth-shaded faces with hard
# edges only where the stone was split, so the rock reads as cut stone with soft tonal
# variation rather than flat-coloured triangles. The look follows a reference the
# designer supplied (a tall dark stone with fine pale cracks and crystal clusters); no
# part of it is traced or copied, the shapes and colours are all made here.
#
# Determinism: no clock, no `random`. Every variation comes from `h01`, a sha256 of a
# descriptive tag, and Blender's decimate is deterministic, so the same file always
# builds the same bytes.
#
# Frame: Blender Z-up (the glTF exporter turns it into +Y up), yards. A vein's origin
# is the middle of its footprint at ground level; its foot is buried BURY below, so a
# vein seated on a slope shows no gap under its downhill side.

import hashlib
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

TAU = math.pi * 2.0
BURY = 0.3
# Widen every block across the ground: the vein keeps the old node's girth (about
# two and a half yards) while it grows taller.
GIRTH = 1.12
ORES = ("copper", "iron", "osmium")

# ---------------------------------------------------------------------------
# deterministic variation
# ---------------------------------------------------------------------------


def h01(*parts):
    text = "|".join(str(p) for p in parts)
    return int(hashlib.sha256(text.encode("utf-8")).hexdigest()[:12], 16) / float(1 << 48)


def hs(*parts):
    return h01(*parts) * 2.0 - 1.0


def hdir(*parts):
    z = hs(*parts, "z")
    phi = TAU * h01(*parts, "phi")
    r = math.sqrt(max(0.0, 1.0 - z * z))
    return Vector((math.cos(phi) * r, math.sin(phi) * r, z))


def noise3(p, tag, octaves=3, freq=1.6):
    """Smooth hashed noise over space: summed sine ridges along hashed directions."""
    s = 0.0
    amp = 1.0
    total = 0.0
    f = freq
    for o in range(octaves):
        for k in range(3):
            w = hdir(tag, "n", o, k)
            ph = TAU * h01(tag, "ph", o, k)
            s += amp * math.sin(f * p.dot(w) + ph)
            total += amp
        amp *= 0.5
        f *= 2.07
    return s / (total * 0.62)


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


# ---------------------------------------------------------------------------
# palette (authored in sRGB, stored linear: glTF COLOR_0 is linear)
# ---------------------------------------------------------------------------


def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def srgb(hexv):
    return (
        _lin(((hexv >> 16) & 255) / 255.0),
        _lin(((hexv >> 8) & 255) / 255.0),
        _lin((hexv & 255) / 255.0),
    )


def mix(a, b, t):
    t = clamp(t)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def mul(c, k):
    return tuple(clamp(c[i] * k) for i in range(3))


# Per ore: the stone (dark crevice, body, light worn top), the fine cracks, the main
# bands (edge and bright middle) and the crystals (root and tip). Copper is copper all
# through, iron is charcoal with silver (its bag icon), osmium black with violet-blue.
LOOKS = {
    "copper": {
        "stone": (srgb(0x2E1C14), srgb(0x6A4230), srgb(0x9A6A4C)),
        "crack": srgb(0xFF9440),
        "band": (srgb(0xA8521F), srgb(0xFFC07C)),
        "crystal": (srgb(0xA4501C), srgb(0xF29A52)),
        "cluster": "nugget",
    },
    "iron": {
        "stone": (srgb(0x16181B), srgb(0x34383C), srgb(0x575D63)),
        "crack": srgb(0xC9D3DC),
        "band": (srgb(0x5A6068), srgb(0xE4ECF4)),
        "crystal": (srgb(0x6E767E), srgb(0xF2F6FA)),
        "cluster": "shard",
    },
    "osmium": {
        "stone": (srgb(0x121117), srgb(0x2C2A35), srgb(0x4E4B5B)),
        "crack": srgb(0x9C8FFF),
        "band": (srgb(0x3A2DB0), srgb(0xB0A6FF)),
        "crystal": (srgb(0x4A3CC8), srgb(0xD8D2FF)),
        "cluster": "prism",
    },
}

MAT_STONE = "stone"
MAT_CRYSTAL = "crystal"
MATERIAL_ORDER = (MAT_STONE, MAT_CRYSTAL)
MATERIAL_DEFS = {
    MAT_STONE: {"metallic": 0.0, "roughness": 0.85},
    MAT_CRYSTAL: {"metallic": 0.9, "roughness": 0.28},
}

# ---------------------------------------------------------------------------
# the stone blocks
# ---------------------------------------------------------------------------

# Each block: centre, radii, lean (radians about x and y), subdivision, cut planes.
# The pillar is the tall leaning stone; the rest are the broken blocks at its foot.
BLOCKS = (
    ("pillar", (0.08, 0.02, 1.2), (0.78, 0.66, 1.5), (0.1, -0.12), 5, 13),
    ("foot_a", (-0.58, 0.32, 0.3), (0.74, 0.62, 0.66), (0.05, 0.22), 4, 14),
    ("foot_b", (0.64, -0.4, 0.26), (0.64, 0.68, 0.6), (-0.18, 0.08), 4, 14),
    ("foot_c", (0.1, 0.74, 0.18), (0.52, 0.44, 0.46), (0.24, -0.1), 3, 11),
)
# Triangle targets after decimation (contract.mjs holds the ceilings).
HI_TRIS = 4700
LO_TRIS = 1550


def block_vert(tag, d, radii, cuts):
    """A point on a block's skin along unit direction d (block frame): a lumpy
    ellipsoid capped by flat cut planes, the split faces of the stone."""
    r = 1.0 + 0.05 * noise3(d * 1.3, tag + "lump", 2, 1.4)
    for n, off in cuts:
        along = d.dot(n)
        if along > 0.05:
            r = min(r, off / along)
    return Vector((d.x * r * radii[0], d.y * r * radii[1], d.z * r * radii[2]))


def build_block(bm, tag, centre, radii, lean, level, ncuts):
    cuts = []
    for k in range(ncuts):
        n = hdir(tag, "cut", k)
        # Cuts mostly face up and out: the top is split stone, the foot stays round.
        n.z = abs(n.z) * 0.9 + 0.1 if k % 3 == 0 else n.z * 0.5
        n.normalize()
        cuts.append((n, (0.55 if "foot" in tag else 0.6) + 0.2 * h01(tag, "off", k)))
    ret = bmesh.ops.create_icosphere(bm, subdivisions=level, radius=1.0)
    rot = Matrix.Rotation(lean[0], 3, "X") @ Matrix.Rotation(lean[1], 3, "Y")
    c = Vector((centre[0] * GIRTH, centre[1] * GIRTH, centre[2]))
    radii = (radii[0] * GIRTH, radii[1] * GIRTH, radii[2])
    for v in ret["verts"]:
        d = v.co.normalized()
        p = rot @ block_vert(tag, d, radii, cuts) + c
        # A flat-ish foot, buried below the ground line.
        if p.z < -BURY:
            p.z = -BURY + (p.z + BURY) * 0.15
        v.co = p
    return ret["verts"]


# ---------------------------------------------------------------------------
# the ore in the stone
# ---------------------------------------------------------------------------

# The main bands: three planes through the pillar, warped. A point's distance to the
# nearest one, in band widths (under 1 is on a band).
BANDS = (
    ((1.0, 0.35, 0.55), 1.25),
    ((-0.5, 1.0, 0.7), 0.7),
    ((0.6, -0.8, 0.9), 1.6),
)
BAND_WIDTH = 0.085


def band_distance(p):
    best = 1e9
    for (nx, ny, nz), off in BANDS:
        n = Vector((nx, ny, nz)).normalized()
        warp = 0.06 * math.sin(4.1 * p.x + 2.7 * p.y) + 0.05 * math.sin(5.3 * p.y - 3.1 * p.z)
        best = min(best, abs(p.dot(n) - off + warp) / BAND_WIDTH)
    return best


def crack_field(p):
    """The wandering cracks: two level sets of smooth noise. Returns (fill, rim): fill
    is 1 down a crack's bright middle, rim is 1 on the dark crevice either side."""
    a = abs(noise3(p, "crack_a", 3, 2.0))
    b = abs(noise3(p, "crack_b", 3, 2.9))
    fill = max(clamp(1.0 - a / 0.05), 0.85 * clamp(1.0 - b / 0.04))
    rim = max(clamp(1.0 - a / 0.12), 0.85 * clamp(1.0 - b / 0.1))
    return fill, rim


def crack_strength(p):
    return crack_field(p)[0]


def stone_colour(look, p, n, cav, top):
    low, body, high = look["stone"]
    mottle = noise3(p, "mottle", 3, 3.4)
    c = mix(body, high, clamp(0.35 + 0.35 * top + 0.25 * n.z + 0.2 * mottle))
    c = mix(c, low, clamp(cav * 1.6 + 0.15 * (1.0 - top)))
    v = band_distance(p)
    if v < 1.0:
        edge, bright = look["band"]
        return mix(bright, edge, v * 1.2)
    return c


def vertex_cavity(bm):
    """Per vertex: how far its one ring sits out past it along its normal, over the
    ring's mean edge. Positive is a crevice (darkened)."""
    out = {}
    for v in bm.verts:
        ring = [e.other_vert(v).co for e in v.link_edges]
        if not ring:
            out[v.index] = 0.0
            continue
        avg = sum(ring, Vector()) / len(ring)
        mean = sum((r - v.co).length for r in ring) / len(ring)
        out[v.index] = clamp((avg - v.co).dot(v.normal) / max(mean, 1e-6), -1.0, 1.0)
    return out


def raise_bands(verts):
    """The main bands stand proud of the stone, highest along their middle."""
    for v in verts:
        if v.co.z < -0.1:
            continue
        d = band_distance(v.co)
        if d < 1.0:
            v.co += v.normal * 0.045 * (1.0 - d * d)


# ---------------------------------------------------------------------------
# crack ribbons
# ---------------------------------------------------------------------------

CRACK_WIDTH = 0.016
RIM_WIDTH = 0.04


def trace_crack(tree, start, heading, steps, step, tag):
    """Walk over the surface from `start`, wandering a little each step and staying on
    the skin by casting back onto it. Returns [(point, normal, side)]."""
    hit = tree.find_nearest(start)
    if hit[0] is None:
        return []
    p, n = hit[0], hit[1]
    d = heading - n * heading.dot(n)
    if d.length < 1e-6:
        return []
    d.normalize()
    path = []
    for i in range(steps):
        side = d.cross(n).normalized()
        path.append((p.copy(), n.copy(), side))
        # Mostly straight, with the odd sharp kink: stone cracks run jagged, not curly.
        kink = hs(tag, "kink", i)
        turn = kink * 0.9 if abs(kink) > 0.75 else hs(tag, "turn", i) * 0.18
        d = (d + side * turn).normalized()
        guess = p + d * step
        loc, nrm, _i, _dist = tree.ray_cast(guess + n * 0.4, -n, 1.2)
        if loc is None:
            break
        if nrm.dot(n) < 0.2:  # fell off an edge onto an underside
            break
        p, n = loc, nrm
        d = (d - n * d.dot(n)).normalized()
    return path


def add_ribbon(bm, col, path, width, lift, colour, taper=True, material=0):
    """A flat strip along a traced path, a hair above the stone. The bright ore fill
    goes on the crystal (metal) material so the cracks gleam with the crystals."""
    if len(path) < 2:
        return
    left = []
    right = []
    count = len(path)
    for i, (p, n, side) in enumerate(path):
        t = i / (count - 1)
        w = width * (math.sin(math.pi * t) ** 0.5 if taper else 1.0) + 0.004
        base = p + n * lift
        left.append(bm.verts.new(base + side * w))
        right.append(bm.verts.new(base - side * w))
    for i in range(count - 1):
        f = bm.faces.new((left[i], right[i], right[i + 1], left[i + 1]))
        f.material_index = material
        f.smooth = True
        # Face OUT of the stone: the game culls back faces, so a strip wound inward
        # would vanish (Blender's own preview draws both sides and hides that).
        f.normal_update()
        if f.normal.dot(path[i][1]) < 0.0:
            f.normal_flip()
    for v in left + right:
        v[col] = (colour[0], colour[1], colour[2], 1.0)


def add_cracks(me, look, ore, count, steps):
    """Trace the ore's cracks over a finished mesh and add them to it: a dark crevice
    strip with a bright, thinner fill strip on top."""
    bm = bmesh.new()
    bm.from_mesh(me)
    col = bm.verts.layers.float_color.get("Col")
    tree = BVHTree.FromBMesh(bm)
    low = look["stone"][0]
    made = 0
    k = 0
    while made < count and k < count * 4:
        tag = (ore, "crack", k)
        k += 1
        # Start on the upper pillar mostly, heading downhill-ish.
        a = TAU * h01(tag, "a")
        z = 0.5 + 1.9 * h01(tag, "z")
        start = Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, z))
        heading = Vector((hs(tag, "hx"), hs(tag, "hy"), -0.6 - 0.6 * h01(tag, "hz")))
        path = trace_crack(tree, start, heading, steps, 0.08, tag)
        if len(path) < steps // 3:
            continue
        made += 1
        add_ribbon(bm, col, path, RIM_WIDTH, 0.008, mix(low, look["stone"][1], 0.35))
        add_ribbon(bm, col, path, CRACK_WIDTH, 0.016, look["crack"], material=1)
        # One branch off the middle of every other crack.
        if made % 2 == 0 and len(path) > 6:
            mid = path[len(path) // 2]
            bt = (ore, "branch", k)
            heading = mid[2] * (1 if h01(bt, "s") > 0.5 else -1) + Vector((0, 0, -0.5))
            branch = trace_crack(tree, mid[0], heading, steps // 2, 0.07, bt)
            add_ribbon(bm, col, branch, RIM_WIDTH * 0.8, 0.008, mix(low, look["stone"][1], 0.35))
            add_ribbon(bm, col, branch, CRACK_WIDTH * 0.8, 0.016, look["crack"], material=1)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    me.update()


# ---------------------------------------------------------------------------
# crystal clusters
# ---------------------------------------------------------------------------


def surface_spots(bm, tag, count, min_gap, want):
    """Points on the upper stone, spread out, chosen by hash; `want(p)` filters."""
    faces = [f for f in bm.faces if f.material_index == 0 and f.normal.z > -0.1]
    faces.sort(key=lambda f: h01(tag, "spot", round(f.calc_center_median().x, 3), round(f.calc_center_median().y, 3), round(f.calc_center_median().z, 3)))
    out = []
    for f in faces:
        c = f.calc_center_median()
        if c.z < 0.15 or not want(c):
            continue
        if any((c - o[0]).length < min_gap for o in out):
            continue
        out.append((c.copy(), f.normal.copy()))
        if len(out) == count:
            break
    return out


def add_chunk(bm, base, axis, length, radius, sides, tag):
    """A chunky crystal: a short, wide, faceted block with a flat broken top.

    Three rings (root, shoulder, top) of uneven radius around `axis`; the top is a
    tilted flat cap, so it reads as a broken block rather than a spike."""
    axis = axis.normalized()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    u = axis.cross(ref).normalized()
    w = axis.cross(u)
    tilt = hdir(tag, "tilt") * 0.35 * length
    rings = []
    for level, (h, scale) in enumerate(((-0.08, 0.8), (0.62, 1.0), (1.0, 0.68))):
        ring = []
        for k in range(sides):
            a = TAU * (k + 0.35 * h01(tag, "a", k)) / sides
            r = radius * scale * (0.8 + 0.4 * h01(tag, "r", level, k))
            off = (u * math.cos(a) + w * math.sin(a)) * r
            lift = h * length + (tilt.dot(off) / max(radius, 1e-6) if level == 2 else 0.0)
            ring.append(bm.verts.new(base + axis * lift + off))
        rings.append(ring)
    faces = []
    for lo, hi in ((rings[0], rings[1]), (rings[1], rings[2])):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append(bm.faces.new((lo[k], lo[j], hi[j], hi[k])))
    faces.append(bm.faces.new(rings[2]))
    return faces


def add_nugget(bm, centre, size, tag):
    ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    for v in ret["verts"]:
        d = v.co.normalized()
        r = size * (1.0 + 0.3 * noise3(d, tag, 1, 2.0))
        v.co = centre + Vector((d.x * r, d.y * r, d.z * r * 0.7))
    return list({f for v in ret["verts"] for f in v.link_faces})


def add_cluster(bm, look, centre, normal, tag):
    """One cluster growing out of the stone along its surface normal (leaning up)."""
    faces = []
    up = (normal + Vector((0, 0, 0.8))).normalized()
    # Fewer, bigger pieces: chunky blocks, not spikes.
    count = 4 + int(h01(tag, "n") * 3)
    for k in range(count):
        lean = (up + hdir(tag, "lean", k) * 0.5).normalized()
        if lean.dot(normal) < 0.3:
            lean = (lean + normal).normalized()
        foot = centre + hdir(tag, "foot", k) * 0.22 - normal * 0.06
        if look["cluster"] == "nugget":
            faces += add_nugget(bm, foot + normal * 0.06, 0.15 + 0.1 * h01(tag, "s", k), (tag, k))
        elif look["cluster"] == "shard":
            faces += add_chunk(bm, foot, lean, 0.26 + 0.16 * h01(tag, "l", k), 0.17 + 0.07 * h01(tag, "w", k), 5, (tag, k))
        else:
            faces += add_chunk(bm, foot, lean, 0.28 + 0.18 * h01(tag, "l", k), 0.18 + 0.07 * h01(tag, "w", k), 6, (tag, k))
    for f in faces:
        f.material_index = 1
    return faces


# ---------------------------------------------------------------------------
# assembling one node
# ---------------------------------------------------------------------------


def paint(bm, look):
    """Per-vertex colour: stone with cracks and bands, crystals root to tip."""
    bm.verts.index_update()
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    cav = vertex_cavity(bm)
    zs = [v.co.z for v in bm.verts]
    z0, z1 = min(zs), max(zs)
    crystal_verts = {v for f in bm.faces if f.material_index == 1 for v in f.verts}
    cols = {}
    for v in bm.verts:
        top = (v.co.z - z0) / max(z1 - z0, 1e-6)
        if v in crystal_verts:
            root, tip = look["crystal"]
            # Brighter toward each crystal's outer end and the cluster's top.
            t = clamp(0.35 + 0.5 * top + 0.25 * noise3(v.co, "cr", 1, 6.0))
            cols[v.index] = mix(root, tip, t)
        else:
            cols[v.index] = stone_colour(look, v.co, v.normal, cav[v.index], top)
    return cols


def to_object(name, bm, cols, collection, parent):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    for m in MATERIAL_ORDER:
        me.materials.append(make_material(m))
    attr = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    flat = []
    for i in range(len(me.vertices)):
        c = cols[i]
        flat.extend((c[0], c[1], c[2], 1.0))
    attr.data.foreach_set("color", flat)
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(34.0))
    me.update()
    obj = bpy.data.objects.new(name, me)
    obj.parent = parent
    collection.objects.link(obj)
    return obj


def decimate(obj, ratio, collection):
    """A lighter copy (Blender's collapse decimate keeps the colour attribute)."""
    mod = obj.modifiers.new("decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.remove(mod)
    return me


def build_vein_bm(ore):
    look = LOOKS[ore]
    bm = bmesh.new()
    for tag, centre, radii, lean, level, ncuts in BLOCKS:
        build_block(bm, ore + tag, centre, radii, lean, level, ncuts)
    bm.normal_update()
    # Every vertex so far is stone: the crystals come after.
    raise_bands(list(bm.verts))
    bm.normal_update()
    # Clusters grow where the ore shows: on a band or a crack.
    spots = surface_spots(
        # Off the crown and in from the rim, so no crystal stands above the stone
        # or widens the footprint.
        bm, ore, 6, 0.6, lambda p: p.z < 2.0 and math.hypot(p.x, p.y) < 1.0 and (band_distance(p) < 1.5 or crack_strength(p) > 0.5)
    )
    for i, (c, n) in enumerate(spots):
        add_cluster(bm, look, c, n, (ore, "cluster", i))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm, spots


def glint_points(bm, spots):
    """Where the shimmer glints sit: each cluster's top, then bright band spots."""
    pts = [c + n * 0.18 + Vector((0, 0, 0.12)) for c, n in spots]
    for f in sorted(bm.faces, key=lambda f: -f.calc_center_median().z):
        if len(pts) >= 14:
            break
        c = f.calc_center_median()
        if f.material_index != 0 or c.z < 0.4 or band_distance(c) > 0.6:
            continue
        if any((c - p).length < 0.45 for p in pts):
            continue
        pts.append(c + f.normal * 0.06)
    return pts


def build_rubble_bm(ore):
    """The broken stump of the pillar and a heap of chunks around it."""
    bm = bmesh.new()
    verts = build_block(bm, ore + "stump", (0.05, 0.0, 0.0), (0.85, 0.75, 0.7), (0.05, -0.05), 3, 6)
    for v in verts:
        if v.co.z > 0.28:
            v.co.z = 0.28 + 0.05 * noise3(v.co, ore + "break", 1, 6.0)
    for k in range(9):
        a = TAU * h01(ore, "rub", k)
        reach = 0.7 + 0.55 * h01(ore, "reach", k)
        size = 0.14 + 0.12 * h01(ore, "size", k)
        c = Vector((math.cos(a) * reach, math.sin(a) * reach, size * 0.3 - 0.02))
        build_block(bm, (ore, "chunk", k).__repr__(), tuple(c), (size, size * 0.9, size * 0.6), (0.2, 0.1), 1, 4)
    bm.normal_update()
    # A couple of broken crystal stubs still in the stump.
    look = LOOKS[ore]
    spots = surface_spots(bm, ore + "rubble", 2, 0.5, lambda p: p.z > 0.15 and p.length < 0.8)
    for i, (c, n) in enumerate(spots):
        faces = []
        for k in range(3):
            lean = (n + Vector((0, 0, 0.8)) + hdir(ore, "stub", i, k) * 0.4).normalized()
            foot = c + hdir(ore, "stubfoot", i, k) * 0.08 - n * 0.03
            if look["cluster"] == "nugget":
                faces += add_nugget(bm, foot + n * 0.03, 0.08, (ore, "stub", i, k))
            else:
                sides = 5 if look["cluster"] == "shard" else 6
                faces += add_chunk(bm, foot, lean, 0.1 + 0.05 * h01(ore, "stubl", i, k), 0.1, sides, (ore, "stub", i, k))
        for f in faces:
            f.material_index = 1
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.normal_update()
    return bm


# ---------------------------------------------------------------------------
# materials, kit, export
# ---------------------------------------------------------------------------


def make_material(name):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    spec = MATERIAL_DEFS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = spec["metallic"]
    bsdf.inputs["Roughness"].default_value = spec["roughness"]
    return mat


def tri_count(me):
    return sum(len(p.vertices) - 2 for p in me.polygons)


def build_kit(collection):
    root = bpy.data.objects.new("OreVeinKit", None)
    collection.objects.link(root)
    report = []
    nodes = {}
    for ore in ORES:
        look = LOOKS[ore]
        bm, spots = build_vein_bm(ore)
        cols = paint(bm, look)
        glints = glint_points(bm, spots)
        src = to_object("src_%s" % ore, bm, cols, collection, root)
        bm.free()
        full = tri_count(src.data)
        hi = bpy.data.objects.new("vein_%s_hi" % ore, decimate(src, HI_TRIS / full, collection))
        lo = bpy.data.objects.new("vein_%s_lo" % ore, decimate(src, LO_TRIS / full, collection))
        for obj in (hi, lo):
            obj.data.name = obj.name
            obj.parent = root
            collection.objects.link(obj)
        bpy.data.objects.remove(src)
        add_cracks(hi.data, look, ore, 13, 24)
        add_cracks(lo.data, look, ore, 8, 18)
        for i, p in enumerate(glints):
            e = bpy.data.objects.new("Socket_glint_%s_%d" % (ore, i), None)
            e.location = p
            # Extras keep the empty through the optimizer's prune (keepExtras).
            e["socket"] = "glint"
            e.parent = hi
            collection.objects.link(e)
        rb = build_rubble_bm(ore)
        rcols = paint(rb, look)
        rubble = to_object("rubble_%s" % ore, rb, rcols, collection, root)
        rb.free()
        add_cracks(rubble.data, look, ore, 4, 9)
        for obj in (hi, lo, rubble):
            nodes[obj.name] = tri_count(obj.data)
            report.append("%s tris=%d" % (obj.name, tri_count(obj.data)))
        report.append("glints_%s=%d" % (ore, len(glints)))
    root["sculptRuntime"] = {
        "schemaVersion": 1,
        "assetId": "ore-vein-kit",
        "stage": "final",
        "coordinateFrame": {"up": "+Y", "units": "yards", "pivot": "footprint-centre-at-ground", "bury": BURY},
        "nodes": nodes,
        "identityCues": ["tall-split-stone-pillar", "fine-ore-cracks", "raised-ore-bands", "crystal-clusters", "broken-stump-rubble"],
    }
    return root, report


def export_kit(root, path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [root] + list(root.children_recursive):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_vertex_color="NAME",
        export_vertex_color_name="Col",
        export_all_vertex_colors=False,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_materials="EXPORT",
        export_animations=False,
        export_extras=True,
        export_cameras=False,
        export_lights=False,
    )


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out_dir = argv[argv.index("--out") + 1] if "--out" in argv else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    collection = bpy.data.collections.new("OreVeinKit")
    bpy.context.scene.collection.children.link(collection)
    root, report = build_kit(collection)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
        export_kit(root, os.path.join(out_dir, "ore_veins.glb"))
    print("ORE_VEIN_KIT_REPORT_BEGIN")
    print("\n".join(report))
    print("ORE_VEIN_KIT_REPORT_END")


if __name__ == "__main__":
    main()
