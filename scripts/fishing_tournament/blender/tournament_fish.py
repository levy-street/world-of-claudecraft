"""The Master Baiter Invitational's three fish, modelled in Blender.

Run through scripts/fishing_tournament/blender/export_tournament_fish.mjs (background
Blender). Writes <out>/tournament_fish.glb holding three objects named by species id:
spritefin_darter, ribbonback_bream, crowned_kingjaw. Each is ONE mesh whose colours are
painted into a vertex colour layer (`Col`) under one plain material, so the game can draw
every fish of a species in a single instanced draw (src/render/fish_schools.ts). Nose
along Blender -Y (glTF +Z after export), back up +Z (glTF +Y), about one unit long.

Shapes and colours follow the catch-roster concept sheet: the darter's tall sail fin,
finlets and bright side stripe; the bream's red bars and long dorsal ribbon; the
kingjaw's bass mouth, gold-diamond flank and gold crown.
"""

import math
import sys

import bmesh
import bpy

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[argv.index("--out") + 1] if "--out" in argv else "."

bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    c = [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]


def mix(a, b, t):
    """Blend two hex colours, t clamped and eased (a soft boundary, never a sawtooth)."""
    t = max(0.0, min(1.0, t))
    t = t * t * (3 - 2 * t)
    ca = [(a >> k) & 255 for k in (16, 8, 0)]
    cb = [(b >> k) & 255 for k in (16, 8, 0)]
    c = [round(x + (y - x) * t) for x, y in zip(ca, cb)]
    return (c[0] << 16) | (c[1] << 8) | c[2]


def band(x, lo, hi):
    return (x - lo) / (hi - lo)


def clamp01(x):
    return max(0.0, min(1.0, x))


def edge(d, w):
    """1 inside a line of half-width w (d = distance from its centre), soft to 0."""
    return max(0.0, min(1.0, 1 - (abs(d) - w) / (w * 0.8 + 1e-6)))


def paint(obj, fn):
    """Fill the object's `Col` layer: fn(local position) -> hex colour, per corner."""
    me = obj.data
    layer = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            layer.data[li].color = (*lin(fn(co)), 1.0)


def apply_all(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def hump(u, peak):
    u = max(0.0, min(1.0, u))
    if u < peak:
        return math.sin(u / peak * math.pi / 2)
    return math.cos((u - peak) / (1 - peak) * math.pi / 2)


class Body:
    """A lofted body, closed at both ends. u runs 0 (tail) to 1 (nose) along -Y; the
    section is an ellipse of half-height h(u), half-width w(u), centred at z = rise(u)."""

    def __init__(self, h, w, rise):
        self.h, self.w, self.rise = h, w, rise

    def top(self, y):
        u = 0.5 - y
        return self.rise(u) + self.h(u)

    def bottom(self, y):
        u = 0.5 - y
        return self.rise(u) - self.h(u)

    def build(self, name, rings=44, sides=22):
        bm = bmesh.new()
        loops = []
        for r in range(rings + 1):
            # Rings crowd toward the nose and tail, where the shape turns fastest.
            t = r / rings
            u = 0.5 - 0.5 * math.cos(t * math.pi)
            y = 0.5 - u
            ring = []
            for s in range(sides):
                a = s / sides * math.tau
                ring.append(bm.verts.new((math.sin(a) * self.w(u), y, math.cos(a) * self.h(u) + self.rise(u))))
            loops.append(ring)
        for r in range(rings):
            for s in range(sides):
                a, b = loops[r][s], loops[r][(s + 1) % sides]
                c, d = loops[r + 1][(s + 1) % sides], loops[r + 1][s]
                bm.faces.new((a, b, c, d))
        for ring, y in ((loops[0], 0.5), (loops[-1], -0.5)):
            cap = bm.verts.new((0, y, sum(v.co.z for v in ring) / len(ring)))
            for s in range(sides):
                bm.faces.new((cap, ring[s], ring[(s + 1) % sides]) if y < 0 else (cap, ring[(s + 1) % sides], ring[s]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = new_obj(name, bm)
        m = ob.modifiers.new("smooth", "SUBSURF")
        m.levels = 1
        apply_all(ob)
        for p in ob.data.polygons:
            p.use_smooth = True
        return ob


def fin(name, outline, thick=0.006, cuts=0):
    """A fin from an outline of (y, z) points in the fish's mid-plane, given a little
    thickness and a crisp bevelled rim. `cuts` adds grid density so painted rays read."""
    bm = bmesh.new()
    verts = [bm.verts.new((0, y, z)) for y, z in outline]
    face = bm.faces.new(verts)
    if cuts:
        bmesh.ops.triangulate(bm, faces=[face])
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    ob = new_obj(name, bm)
    s = ob.modifiers.new("thick", "SOLIDIFY")
    s.thickness = thick
    s.offset = 0
    b = ob.modifiers.new("edge", "BEVEL")
    b.width = thick * 0.4
    b.segments = 2
    apply_all(ob)
    return ob


def rays(base, tip_dir, light, dark, count, width=0.25):
    """A fin paint: alternating light membrane and darker rays fanning from `base`."""
    by, bz = base

    def col(co):
        a = math.atan2(co.z - bz, co.y - by) - tip_dir
        f = abs(math.sin(a * count))
        return mix(light, dark, edge(1 - f, width) * 0.85)

    return col


def sphere(name, loc, r, scale=(1, 1, 1), seg=14, rings=9):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=rings)
    ob = bpy.context.object
    ob.name = name
    ob.scale = scale
    # Scale only: the mesh stays centred on its own origin, so paint reads local axes.
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def cone(name, loc, r, depth, verts=6, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=0, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.object
    ob.name = name
    return ob


def eye_pair(y, z, x, r, iris, rim=0x1A1A1A, white=0xF6F2E6, pupil=0.8, iris_at=0.8, white_at=0.4):
    """Two eyes looking sideways, zones from the centre out: black pupil, coloured iris,
    white, then a dark rim where the ball sinks into the head."""
    parts = []
    for s in (-1, 1):
        ball = sphere("eye", (s * x, y, z), r, seg=28, rings=18)
        ball.rotation_euler.y = s * math.pi / 2
        bpy.ops.object.select_all(action="DESELECT")
        ball.select_set(True)
        bpy.context.view_layer.objects.active = ball
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

        def col(co, s=s):
            out = co.x * s / r
            if out > pupil:
                return 0x0A0A0A
            if out > iris_at:
                return iris
            if out > white_at:
                return white
            return rim

        paint(ball, col)
        parts.append(ball)
    return parts


def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = name
    ob.data.name = name
    return ob


def gill(co, body, u0, ink=0.006):
    """Distance-to-gill-arc test: an arc bowed toward the tail at u0."""
    u = 0.5 - co.y
    h = max(body.h(u0), 1e-3)
    zz = (co.z - body.rise(u0)) / h
    return edge(u - (u0 - 0.05 * (1 - zz * zz)), ink)


# ---------------------------------------------------------------------------
# Spritefin Darter: small, mackerel-slim, barred blue back, white belly, a bright
# shimmering side stripe, a tall see-through sail fin, finlets and a forked tail.
# ---------------------------------------------------------------------------
def darter():
    B = Body(
        lambda u: 0.01 + 0.078 * hump(u, 0.6) ** 0.75,
        lambda u: 0.008 + 0.052 * hump(u, 0.58) ** 0.85,
        lambda u: 0.004 * hump(u, 0.6),
    )
    b = B.build("darter_body", rings=36, sides=18)

    def col(co):
        u = 0.5 - co.y
        z = co.z
        belly = mix(0xFAFCFE, 0xDCE8F2, band(z, -0.06, -0.01))
        back = mix(0x4A90D8, 0x1C4F96, band(z, 0.005, 0.06))
        c = mix(belly, back, band(z, -0.008, 0.012))
        # Wavy dark bars across the back (the mackerel tiger marks).
        if z > 0.012 and 0.08 < u < 0.86:
            w = math.sin(u * 70 + math.sin(z * 90) * 1.6)
            c = mix(c, 0x123A72, edge(w - 0.75, 0.2) * 0.9)
        # The shimmering stripe down the side, brightest mid-body.
        if 0.06 < u < 0.82:
            fade = min(1.0, (u - 0.06) / 0.1, (0.82 - u) / 0.12)
            c = mix(c, 0xC8F6FF, edge(z + 0.004, 0.006) * fade)
        c = mix(c, 0x9DB4CC, gill(co, B, 0.8, 0.004))
        # A dark mouth line at the snout.
        if u > 0.95:
            c = mix(c, 0x203048, edge(z + 0.006, 0.003))
        return c

    paint(b, col)
    parts = [b]
    tail = fin("darter_tail", [(0.44, 0.0), (0.6, 0.12), (0.64, 0.135), (0.56, 0.01), (0.56, -0.01), (0.64, -0.135), (0.6, -0.12)], cuts=3)
    paint(tail, rays((0.44, 0.0), 0.0, 0x8EE6EE, 0x3FA6BA, 9))
    parts.append(tail)
    # The sail: a tall sickle leaning back, pale cyan with darker rays (it reads as glassy).
    top = B.top(0.0)
    sail = fin(
        "darter_sail",
        [(-0.09, top - 0.012), (-0.06, top + 0.07), (-0.02, top + 0.15), (0.03, top + 0.21), (0.09, top + 0.245),
         (0.075, top + 0.19), (0.065, top + 0.11), (0.08, top + 0.04), (0.11, top - 0.012)],
        0.005,
        cuts=4,
    )
    paint(sail, lambda co: mix(rays((0.0, top), 1.2, 0xB6F2F4, 0x4E9FB4, 12, 0.3)(co), 0xE6FFFF, band(co.z, top + 0.14, top + 0.245) * 0.6))
    parts.append(sail)
    # Finlets: a row of small cyan flags on the back and belly ahead of the tail.
    for i in range(5):
        y = 0.18 + i * 0.05
        t, bt = B.top(y), B.bottom(y)
        up = fin(f"finlet_t{i}", [(y - 0.012, t - 0.006), (y + 0.018, t - 0.004), (y + 0.022, t + 0.022)], 0.004)
        dn = fin(f"finlet_b{i}", [(y - 0.012, bt + 0.006), (y + 0.018, bt + 0.004), (y + 0.022, bt - 0.022)], 0.004)
        paint(up, lambda co: 0x5FC4D6)
        paint(dn, lambda co: 0x8EDCE6)
        parts += [up, dn]
    anal = fin("darter_anal", [(0.06, B.bottom(0.06) + 0.008), (0.14, B.bottom(0.14) + 0.006), (0.15, B.bottom(0.14) - 0.04)], 0.004)
    paint(anal, lambda co: 0x8EDCE6)
    pelvic = fin("darter_pelvic", [(-0.12, B.bottom(-0.12) + 0.008), (-0.06, B.bottom(-0.06) + 0.006), (-0.04, B.bottom(-0.06) - 0.03)], 0.004)
    paint(pelvic, lambda co: 0xBFE8F0)
    parts += [anal, pelvic]
    for s in (-1, 1):
        pect = fin(f"darter_pect{s}", [(-0.24, 0.0), (-0.13, -0.022), (-0.15, 0.005)], 0.004)
        pect.location.x = s * 0.04
        pect.rotation_euler.z = s * 0.25
        paint(pect, lambda co: 0xA8E8F2)
        parts.append(pect)
    parts += eye_pair(-0.4, 0.016, 0.034, 0.017, 0x0A0A0A, rim=0x2A3A4A, pupil=0.86, iris_at=0.86, white_at=0.45)
    return join(parts, "spritefin_darter")


# ---------------------------------------------------------------------------
# Ribbonback Bream: deep golden-orange body with four red bars, a small mouth, a
# dorsal that streams into a long red ribbon past the tail and a shorter one below.
# ---------------------------------------------------------------------------
def bream():
    B = Body(
        lambda u: 0.02 + 0.29 * hump(u, 0.52) ** 0.55,
        lambda u: 0.01 + 0.075 * hump(u, 0.5) ** 0.7,
        lambda u: 0.0,
    )
    b = B.build("bream_body", rings=40, sides=22)

    def col(co):
        u = 0.5 - co.y
        z = co.z
        c = mix(0xFCE2A4, 0xF4A63C, band(z, -0.24, -0.02))
        c = mix(c, 0xD8742A, band(z, 0.12, 0.3))
        # Soft scale crescents across the flank.
        sc = math.sin(u * 95 + math.cos(z * 70) * 1.3) * math.sin(z * 80)
        c = mix(c, 0xE08A30, edge(sc - 0.8, 0.15) * 0.35)
        # Four red bars, the front one just behind the gill.
        bar = max(edge(u - x, 0.026) for x in (0.27, 0.43, 0.58, 0.72))
        c = mix(c, 0xCC2A3A, bar * min(1.0, band(z, -0.29, -0.22)))
        c = mix(c, 0xA8582A, gill(co, B, 0.82, 0.005))
        # The small mouth: a dark tick at the snout.
        if u > 0.955:
            c = mix(c, 0x6A2A1A, edge(z + 0.01, 0.006))
        return c

    paint(b, col)
    parts = [b]
    tail = fin("bream_tail", [(0.45, 0.0), (0.6, 0.15), (0.66, 0.19), (0.58, 0.0), (0.66, -0.19), (0.6, -0.15)], 0.007, cuts=3)
    paint(tail, rays((0.45, 0.0), 0.0, 0xE03A48, 0xA81E2E, 8))
    parts.append(tail)
    # The ribbon: rooted along the back, rising, then streaming back past the tail.
    t = B.top
    ribbon = fin(
        "bream_ribbon",
        [(-0.16, t(-0.16) - 0.02), (0.0, t(0.0) - 0.02), (0.16, t(0.16) - 0.02), (0.28, t(0.28) - 0.02),
         (0.4, 0.27), (0.52, 0.33), (0.66, 0.4), (0.76, 0.44),
         (0.62, 0.43), (0.46, 0.41), (0.3, 0.42), (0.14, 0.42), (0.0, 0.4), (-0.12, 0.36)],
        0.006,
        cuts=4,
    )

    def ribbon_col(co):
        streak = edge(math.sin(co.z * 160 - co.y * 30), 0.15)
        c = mix(0xE24452, 0xF5808A, streak * 0.6)
        return mix(c, 0xB82230, band(co.y, 0.4, 0.76) * 0.4)

    paint(ribbon, ribbon_col)
    parts.append(ribbon)
    bt = B.bottom
    under = fin(
        "bream_under",
        [(0.02, bt(0.02) + 0.02), (0.16, bt(0.16) + 0.02), (0.28, bt(0.28) + 0.02), (0.4, -0.26), (0.52, -0.33),
         (0.4, -0.32), (0.24, -0.33), (0.1, -0.31)],
        0.006,
        cuts=3,
    )
    paint(under, ribbon_col)
    parts.append(under)
    pelvic = fin("bream_pelvic", [(-0.14, bt(-0.14) + 0.01), (-0.06, bt(-0.06) + 0.01), (-0.04, bt(-0.06) - 0.07)], 0.006)
    paint(pelvic, lambda co: 0xF6A436)
    parts.append(pelvic)
    for s in (-1, 1):
        pect = fin(f"bream_pect{s}", [(-0.26, -0.06), (-0.12, -0.13), (-0.14, -0.05)], 0.005, cuts=2)
        pect.location.x = s * 0.075
        pect.rotation_euler.z = s * 0.25
        paint(pect, rays((-0.26, -0.06), -0.5, 0xFAD068, 0xE09A30, 6))
        parts.append(pect)
    parts += eye_pair(-0.36, 0.07, 0.056, 0.03, 0x0A0A0A, rim=0x7A3A1A, pupil=0.88, iris_at=0.88, white_at=0.5)
    return join(parts, "ribbonback_bream")


# ---------------------------------------------------------------------------
# Crowned Kingjaw: heavy, bass-like, olive-bronze; a wide lipped mouth, gold-studded
# brow, armoured gill cover, gold diamonds down the flank, a gold crown.
# ---------------------------------------------------------------------------
def kingjaw():
    B = Body(
        lambda u: 0.035 + 0.165 * hump(u, 0.56) ** 0.6 + 0.018 * clamp01(band(u, 0.85, 0.95)) * (1 - clamp01(band(u, 0.96, 1.0))),
        lambda u: 0.02 + 0.1 * hump(u, 0.52) ** 0.7,
        lambda u: -0.012 * hump(u, 0.8),
    )
    b = B.build("kingjaw_body", rings=44, sides=22)
    dots = [(0.3, 0.1), (0.42, 0.13), (0.55, 0.14), (0.66, 0.12), (0.36, 0.06), (0.5, 0.08), (0.62, 0.07), (0.25, 0.05), (0.72, 0.1)]

    def col(co):
        u = 0.5 - co.y
        z = co.z
        c = mix(0xD2C472, 0x8C9038, band(z, -0.16, -0.04))
        c = mix(c, 0x3E4A1A, band(z, 0.02, 0.16))
        for du, dz in dots:
            if math.hypot((u - du) / 0.012, (z - dz) / 0.012) < 1:
                c = 0xD8B84A
        # Armoured gill cover: a darker plate edged with an ink line.

        # The wide mouth: a dark slit with a pale upper lip back to under the eye.
        reach = band(u, 0.85, 0.9)
        if reach > 0:
            mz = -0.035 - (u - 0.86) * 0.12
            c = mix(c, 0x141808, edge(z - mz, 0.008) * reach)
            c = mix(c, 0xE6D88A, edge(z - (mz + 0.02), 0.007) * reach)
        return c

    paint(b, col)
    parts = [b]
    # The jutting lower jaw, pale-lipped.
    jaw = sphere("kingjaw_jaw", (0, -0.425, -0.07), 0.07, (1.05, 1.05, 0.36), seg=20, rings=10)
    paint(jaw, lambda co: mix(0x8C8838, 0xE6D88A, band(co.z, 0.012, 0.022)))
    parts.append(jaw)
    # The armoured gill cover: a plate standing just proud of the head, its back edge
    # bowed toward the tail and inked dark.
    u0, u1, sides, rings = 0.745, 0.992, 44, 18
    bm = bmesh.new()
    grid = []
    for r in range(rings + 1):
        t = r / rings
        row = []
        for k in range(sides):
            a = k / sides * math.tau
            zz = math.cos(a)
            back = u0 + 0.05 * (1 - zz * zz)
            u = back + t * (u1 - back)
            f = 1.028 - 0.012 * t
            row.append(bm.verts.new((math.sin(a) * B.w(u) * f, 0.5 - u, zz * B.h(u) * f + B.rise(u))))
        grid.append(row)
    for r in range(rings):
        for k in range(sides):
            bm.faces.new((grid[r][k], grid[r][(k + 1) % sides], grid[r + 1][(k + 1) % sides], grid[r + 1][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    plate = new_obj("kingjaw_gill", bm)
    for poly in plate.data.polygons:
        poly.use_smooth = True

    def plate_col(co):
        u = 0.5 - co.y
        zz = (co.z - B.rise(u)) / max(B.h(u), 1e-3)
        back = u0 + 0.05 * (1 - min(1.0, zz * zz))
        c = mix(0xC8BA6C, 0x7E8634, band(co.z, -0.13, -0.04))
        c = mix(c, 0x3E4A1A, band(co.z, 0.02, 0.14))
        # The wide mouth: a dark slit, a pale upper lip above it, back to under the eye.
        reach = clamp01(band(u, 0.85, 0.89))
        mz = -0.035 - (u - 0.86) * 0.12
        c = mix(c, 0x141808, edge(co.z - mz, 0.007) * reach)
        c = mix(c, 0xE6D88A, edge(co.z - (mz + 0.017), 0.006) * reach)
        return mix(0x161A08, c, clamp01(band(u - back, 0.0, 0.018)))

    paint(plate, plate_col)
    parts.append(plate)
    # Gold diamond scales down the lateral line, each a small raised plate ringed dark.
    for i in range(8):
        y = 0.3 - i * 0.075
        u = 0.5 - y
        z = B.rise(u) - 0.004
        for s in (-1, 1):
            for k, (hy, hz, out, colr) in enumerate(((0.027, 0.019, 0.0, 0x2A2A10), (0.019, 0.013, 0.003, 0xEACB52))):
                bm = bmesh.new()
                vs = [bm.verts.new((0, y + dy, z + dz)) for dy, dz in ((-hy, 0), (0, hz), (hy, 0), (0, -hz))]
                bm.faces.new(vs)
                plate = new_obj("diamond", bm)
                sol = plate.modifiers.new("thick", "SOLIDIFY")
                sol.thickness = 0.006
                apply_all(plate)
                plate.location.x = s * (B.w(u) - 0.001 + out)
                paint(plate, lambda co, colr=colr: colr)
                parts.append(plate)
    tail = fin("kingjaw_tail", [(0.42, 0.0), (0.58, 0.16), (0.68, 0.21), (0.6, 0.0), (0.68, -0.2), (0.58, -0.15)], 0.009, cuts=3)
    paint(tail, rays((0.42, 0.0), 0.0, 0x6A7A2A, 0x3E4A16, 8))
    parts.append(tail)
    # Soft dorsal behind the crown, olive.
    t = B.top
    soft = fin("kingjaw_soft", [(0.12, t(0.12) - 0.02), (0.3, t(0.3) - 0.02), (0.34, t(0.3) + 0.04), (0.18, t(0.14) + 0.07)], 0.007, cuts=2)
    paint(soft, rays((0.2, t(0.2)), 1.4, 0x6A7A2A, 0x3E4A16, 7))
    parts.append(soft)
    # The crown: five gold points along the spiny dorsal, the middle tallest.
    base_y = [-0.2, -0.12, -0.04, 0.04, 0.11]
    heights = [0.07, 0.11, 0.15, 0.11, 0.075]
    pts = [(-0.25, t(-0.25) - 0.02)]
    tips = []
    for y, h in zip(base_y, heights):
        base = t(y)
        pts += [(y - 0.03, base + 0.01), (y, base + h), (y + 0.03, base + 0.01)]
        tips.append((y, base + h))
    pts += [(0.15, t(0.15) - 0.02)]
    crown = fin("kingjaw_crown", pts, 0.014)
    crown_top = max(z for _, z in tips)
    paint(crown, lambda co: mix(0xC8901C, 0xFFE070, band(co.z, t(0.0), crown_top) * 0.9 + (0.2 if abs(co.x) > 0.005 else 0)))
    parts.append(crown)
    # Gold studs on the brow above the eyes.
    for s in (-1, 1):
        for k, (y, z) in enumerate(((-0.33, 0.115), (-0.3, 0.135), (-0.27, 0.15))):
            stud = cone("stud", (s * 0.06, y, z + 0.005), 0.015, 0.034, 6, rot=(0, s * -0.5, 0))
            paint(stud, lambda co: 0xF2C83A)
            parts.append(stud)
    bt = B.bottom
    anal = fin("kingjaw_anal", [(0.14, bt(0.14) + 0.02), (0.28, bt(0.28) + 0.02), (0.3, bt(0.28) - 0.06)], 0.007)
    pelvic = fin("kingjaw_pelvic", [(-0.14, bt(-0.14) + 0.02), (-0.04, bt(-0.04) + 0.02), (-0.02, bt(-0.04) - 0.07)], 0.007)
    paint(anal, lambda co: 0x5E6A24)
    paint(pelvic, lambda co: 0x5E6A24)
    parts += [anal, pelvic]
    for s in (-1, 1):
        pect = fin(f"kingjaw_pect{s}", [(-0.2, -0.06), (-0.06, -0.12), (-0.1, -0.03)], 0.007, cuts=2)
        pect.location.x = s * 0.1
        pect.rotation_euler.z = s * 0.25
        paint(pect, rays((-0.2, -0.06), -0.4, 0x7A8A32, 0x48541C, 6))
        parts.append(pect)
    parts += eye_pair(-0.34, 0.07, 0.078, 0.034, 0xF0C030, rim=0x1E220C, pupil=0.9, iris_at=0.6, white_at=0.6)
    return join(parts, "crowned_kingjaw")


fish = [darter(), bream(), kingjaw()]
mat = bpy.data.materials.new("tournament_fish")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.45
for f in fish:
    for p in f.data.polygons:
        p.material_index = 0
    f.data.materials.clear()
    f.data.materials.append(mat)
    print(f.name, "tris", sum(len(p.vertices) - 2 for p in f.data.polygons))
bpy.ops.object.select_all(action="DESELECT")
for f in fish:
    f.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=f"{OUT}/tournament_fish.glb",
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_normals=True,
    export_texcoords=False,
    export_tangents=False,
    export_vertex_color="ACTIVE",
    export_all_vertex_colors=False,
    export_materials="EXPORT",
)
print("wrote tournament_fish.glb")
