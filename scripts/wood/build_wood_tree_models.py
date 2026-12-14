# Builds the three choppable tree nodes (and their stumps) in Blender and exports one
# GLB per model, plus preview renders beside the game's own oak and pine.
#
#   D:/blender/blender.exe -b --python scripts/wood/build_wood_tree_models.py -- <out_dir> [tex_dir]
#
# Then scripts/wood/pack_wood_tree_models.mjs swaps the placeholder images for the
# game's own KTX2 bark and leaf sheets and writes public/models/foliage/wood_nodes/.
#
# The trees are made of the same parts as the forest: lofted bark tubes UV'd to the
# kit bark sheet, and canopies of the kit's leaf cards (Leaves_NormalTree clusters for
# the broadleaf woods, Leaf_Pine branch cards for Highpine) scattered over a few
# lobes, with normals bent out of each lobe so the crown shades round like the
# sculpted forest oaks. What tells them apart from the forest is the runtime tint
# per wood (src/render/wood_tree_assets.ts), a smaller, stockier build, a fresh axe
# notch and the chips at the foot. Notch, chips and cut faces use a third material
# ("WoodCut") the drawer maps to its plain vertex-colour surface.
#
# Deterministic: one seeded random per model. Blender is Z-up; the glTF exporter
# writes Y-up. One unit is one yard.

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'tmp/wood_glb')
TEX = os.path.abspath(argv[1]) if len(argv) > 1 else None
os.makedirs(OUT, exist_ok=True)
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))

UV_TILE = 1.15  # yards per bark-texture repeat, as the kit trunks

# Preview tints, mirrored from WOOD_TREE_TINTS in src/render/wood_tree_assets.ts.
TINTS = {
    'ironbark': {'bark': (0.62, 0.6, 0.62), 'leaf': (1.15, 0.3, 0.09)},
    'ashwood': {'bark': (1.9, 1.85, 1.7), 'leaf': (1.55, 1.18, 0.3)},
    'highpine': {'bark': (0.8, 0.62, 0.55), 'leaf': (0.42, 0.85, 1.45)},
}


# ---------------------------------------------------------------- mesh building

class Builder:
    """Collects quads/triangles per material with UVs, colours and custom normals."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.mats = []
        self.normals = {}  # face index -> list of per-loop normals

    def mat(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def face(self, pts, uvs, cols, mat, normals=None):
        verts = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(verts)
        f.material_index = self.mat(mat)
        for loop, uv, c in zip(f.loops, uvs, cols):
            loop[self.uv].uv = uv
            loop[self.col] = (c[0], c[1], c[2], 1.0)
        if normals:
            self.normals[f] = normals
        return f

    def finish(self):
        me = bpy.data.meshes.new(self.name)
        faces = list(self.bm.faces)
        custom = [self.normals.get(f) for f in faces]
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(material(m))
        # Leaf cards keep their bent normals; bark and cuts shade from their geometry.
        loop_normals = []
        for f, poly in zip(custom, me.polygons):
            if f:
                loop_normals.extend(f)
            else:
                loop_normals.extend([tuple(poly.normal)] * poly.loop_total)
        me.normals_split_custom_set(loop_normals)
        # The exporter writes the ACTIVE colour layer as COLOR_0.
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def frames(pts):
    """Parallel-transport frames along a polyline: (tangent, normal, binormal)."""
    out = []
    prev = None
    for i in range(len(pts)):
        a = pts[max(0, i - 1)]
        b = pts[min(len(pts) - 1, i + 1)]
        t = (b - a).normalized()
        if prev is None:
            up = Vector((1, 0, 0)) if abs(t.z) > 0.9 else Vector((0, 0, 1))
            n = up.cross(t).normalized()
        else:
            n = prev - t * prev.dot(t)
            if n.length < 1e-6:
                n = Vector((1, 0, 0)).cross(t)
            n.normalize()
        out.append((t, n, t.cross(n).normalized()))
        prev = n
    return out


def tube(b, pts, radii, segs, mat, col=(1, 1, 1), flare=None, cap=True, shade=None, cut=None):
    """A lofted bark tube. `flare(k, i)` scales ring vertex k of ring i (roots and the
    carved notch); `cut(i, k)` gives a face's cut-wood colour, or None for bark."""
    pts = [Vector(p) for p in pts]
    fr = frames(pts)
    rings = []
    vdist = [0.0]
    for i in range(1, len(pts)):
        vdist.append(vdist[-1] + (pts[i] - pts[i - 1]).length)
    for i, (p, (t, n, bn)) in enumerate(zip(pts, fr)):
        ring = []
        for k in range(segs + 1):
            a = k / segs * math.tau
            r = radii[i] * (flare(k % segs, i) if flare else 1.0)
            ring.append(p + (n * math.cos(a) + bn * math.sin(a)) * r)
        rings.append(ring)
    for i in range(len(rings) - 1):
        circ = math.tau * max(radii[i], 0.05)
        for k in range(segs):
            u0 = k / segs * circ / UV_TILE
            u1 = (k + 1) / segs * circ / UV_TILE
            v0 = vdist[i] / UV_TILE
            v1 = vdist[i + 1] / UV_TILE
            quad = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]]
            wood = cut(i, k) if cut else None
            if wood:
                b.face(quad, [(0, 0), (1, 0), (1, 1), (0, 1)], [wood] * 4, 'WoodCut')
                continue
            c0 = shade(i, k) if shade else col
            c1 = shade(i + 1, k) if shade else col
            b.face(quad, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], [c0, c0, c1, c1], mat)
    if cap:
        top = rings[-1][:-1]
        c = pts[-1]
        for k in range(segs):
            b.face(
                [c, top[k], top[(k + 1) % segs]],
                [(0.5, 0.5), (0.5, 0.6), (0.6, 0.6)],
                [col, col, col],
                mat,
            )
    return rings


def bezier(p0, p1, p2, n):
    p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
    return [p0 * (1 - t) ** 2 + p1 * 2 * (1 - t) * t + p2 * t * t for t in (i / n for i in range(n + 1))]


def card(b, at, normal, up, w, h, mat, col, bend_from=None, uv=((0, 0), (1, 0), (1, 1), (0, 1))):
    """One leaf card: a quad centred on `at`, facing `normal`, texture-up along `up`."""
    normal = Vector(normal).normalized()
    up = (Vector(up) - normal * Vector(up).dot(normal)).normalized()
    side = up.cross(normal).normalized()
    at = Vector(at)
    pts = [
        at - side * w / 2 - up * h / 2,
        at + side * w / 2 - up * h / 2,
        at + side * w / 2 + up * h / 2,
        at - side * w / 2 + up * h / 2,
    ]
    if bend_from is not None:
        nrm = [((p - Vector(bend_from)).normalized() + Vector((0, 0, 0.35))).normalized() for p in pts]
    else:
        nrm = [normal] * 4
    b.face(pts, list(uv), [col] * 4, mat, [tuple(n) for n in nrm])


def rand_dir(rng, min_z=-1.0):
    while True:
        v = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
        if 0.05 < v.length <= 1 and v.normalized().z >= min_z:
            return v.normalized()


def lobe(b, rng, centre, radii, n, mat, base_col, size=(0.95, 1.25)):
    """A canopy lobe: leaf cards over an ellipsoid shell, darker inside and below."""
    centre = Vector(centre)
    for j in range(n):
        inner = j < n * 0.22
        d = rand_dir(rng, -0.55)
        depth = rng.uniform(0.25, 0.55) if inner else rng.uniform(0.78, 1.02)
        at = centre + Vector((d.x * radii[0], d.y * radii[1], d.z * radii[2])) * depth
        tilt = rand_dir(rng)
        normal = (d + tilt * 0.65).normalized()
        up = rand_dir(rng)
        s = rng.uniform(*size) * (0.85 if inner else 1.0)
        light = (0.42 if inner else 0.6) + 0.38 * max(0.0, d.z) + rng.uniform(-0.12, 0.12)
        col = tuple(min(1.0, c * light) for c in base_col)
        card(b, at, normal, up, s, s, mat, col, bend_from=centre)


def pine_branch(b, rng, h, a, reach, light, droop):
    """One pine branch card, trunk to tip: flatter near the trunk, drooping outside.
    The pine sheet's tip (v = 1) points out; its wide foot sits at the trunk."""
    out = Vector((math.cos(a), math.sin(a), 0))
    side = Vector((-out.y, out.x, 0))
    root = Vector((0, 0, h + 0.25))
    mid = root + (out * 0.5 - Vector((0, 0, droop * 0.22))) * reach
    tip = mid + (out * 0.5 - Vector((0, 0, droop * 0.7))) * reach
    w = reach * 1.15
    j = rng.uniform(-0.06, 0.06)
    # Dark at the trunk, bright at the tip: each skirt reads as its own layer.
    rows = [(root, w * 0.75, 0.0, 0.42), (mid, w, 0.5, 0.78), (tip, w * 0.9, 1.0, 1.0)]
    for (p0, w0, v0, l0), (p1, w1, v1, l1) in zip(rows, rows[1:]):
        pts = [p0 - side * w0 / 2, p0 + side * w0 / 2, p1 + side * w1 / 2, p1 - side * w1 / 2]
        face_n = (pts[1] - pts[0]).cross(pts[3] - pts[0]).normalized()
        if face_n.z < 0:
            face_n = -face_n
        nrm = [tuple((face_n + Vector((0, 0, 0.6)) + out * 0.35).normalized())] * 4
        c0 = (min(1.0, (l0 + j) * light),) * 3
        c1 = (min(1.0, (l1 + j) * light),) * 3
        b.face(pts, [(0, v0), (1, v0), (1, v1), (0, v1)], [c0, c0, c1, c1], 'Leaves_Pine', nrm)


def chip(b, rng, at, s, mat):
    """One wood chip lying on the ground: a small flat wedge of pale cut wood."""
    a = rng.uniform(0, math.tau)
    tilt = rng.uniform(-0.35, 0.35)
    rot = Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'X')
    w, l, h = s, s * rng.uniform(1.6, 2.4), s * 0.28
    at = Vector(at) + Vector((0, 0, h * 0.5))
    corners = [Vector((x, y, z)) for x in (-w, w) for y in (-l, l) for z in (-h, h)]
    v = [at + rot @ c for c in corners]
    pale = (0.71, 0.45, 0.19)
    side = (0.34, 0.17, 0.064)
    quads = [((0, 1, 3, 2), side), ((4, 6, 7, 5), side), ((0, 2, 6, 4), side),
             ((1, 5, 7, 3), side), ((2, 3, 7, 6), pale), ((0, 4, 5, 1), side)]
    for q, col in quads:
        pts = [v[i] for i in q]
        nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
        b.face(pts, [(0, 0), (1, 0), (1, 1), (0, 1)], [col] * 4, mat, [tuple(nrm)] * 4)


def chips(b, rng, n, r0, r1, facing):
    f = Vector(facing).normalized()
    for _ in range(n):
        a = math.atan2(f.y, f.x) + rng.uniform(-1.1, 1.1)
        d = rng.uniform(r0, r1)
        chip(b, rng, (math.cos(a) * d, math.sin(a) * d, 0.0), rng.uniform(0.05, 0.09), 'WoodCut')


def resample(pts, radii, notch_at):
    """The trunk path with rings every 0.4 yd, and every 0.05 yd through the notch."""
    pts = [Vector(p) for p in pts]
    out_p, out_r = [], []
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        fine = notch_at is not None and min(a.z, b.z) < notch_at[0] + notch_at[1] + 0.1 and             max(a.z, b.z) > notch_at[0] - notch_at[2] - 0.1
        n = max(1, int((b - a).length / (0.05 if fine else 0.4)))
        for j in range(n):
            t = j / n
            out_p.append(a.lerp(b, t))
            out_r.append(radii[i] + (radii[i + 1] - radii[i]) * t)
    out_p.append(pts[-1])
    out_r.append(radii[-1])
    return out_p, out_r


# Cut wood, linear (Blender vertex colours are linear): the upper cut catches the light,
# the flat lower cut is a shade darker, the bottom of the V darkest.
CUT_UPPER = (0.52, 0.31, 0.12)
CUT_LOWER = (0.4, 0.23, 0.085)
CUT_DEEP = (0.16, 0.08, 0.03)


def trunk_with_roots(b, rng, pts, radii, segs, mat, roots, root_len, root_r, notch=None):
    """A ridged, root-flared trunk. `notch` = (height, upper cut, lower cut, depth): a
    fresh axe bite carved INTO the trunk on its +notch side (Blender -Y, the game's +Z),
    a sloped upper cut down to a flatter lower one, bare pale wood inside."""
    base_z = pts[0][2]
    pts, radii = resample(pts, radii, notch)
    half = math.radians(72)
    depth_at = {}

    def carve(k, i):
        if not notch:
            return 0.0
        z0, up, down, deep = notch
        dz = pts[i].z - z0
        a = k / segs * math.tau
        da = min(a, math.tau - a)
        if da >= half:
            return 0.0
        # A lens, not a box: the bite thins to a point at both sides.
        w = 1.0 - (da / half) ** 2
        u, d = up * w, down * w
        if dz > u or dz < -d or u <= 0:
            return 0.0
        t = 1.0 - dz / u if dz >= 0 else 1.0 - (-dz) / d
        return deep * t * w

    def flare(k, i):
        ridge = 1.0 + (0.06 if k % 2 == 0 else -0.04)
        rise = max(0.0, 1.0 - (pts[i].z - base_z) / 0.9)
        base = 1.0 + 0.35 * rise * (0.5 + 0.5 * math.cos(k / segs * math.tau * roots))
        d = carve(k, i)
        depth_at[(i, k)] = d
        return ridge * base * (1.0 - d)

    def cut(i, k):
        if not notch:
            return None
        corners = [depth_at.get((i, k), 0), depth_at.get((i, (k + 1) % segs), 0),
                   depth_at.get((i + 1, k), 0), depth_at.get((i + 1, (k + 1) % segs), 0)]
        if min(corners) <= 0.01:
            return None
        if max(corners) > notch[3] * 0.8:
            return CUT_DEEP
        return CUT_UPPER if pts[i].z >= notch[0] else CUT_LOWER

    # Rings are built before faces, so every corner's depth is known when cut() runs.
    tube(b, pts, radii, segs, mat, flare=flare, cap=False, cut=cut,
         shade=lambda i, k: (0.78 + 0.22 * min(1.0, (pts[i].z - base_z) / 1.35),) * 3)
    for r in range(roots):
        a = r / roots * math.tau + rng.uniform(-0.2, 0.2)
        c, s = math.cos(a), math.sin(a)
        l = root_len * rng.uniform(0.8, 1.2)
        rp = bezier((c * radii[0] * 0.5, s * radii[0] * 0.5, 0.45),
                    (c * (radii[0] + l * 0.3), s * (radii[0] + l * 0.3), 0.12),
                    (c * (radii[0] + l), s * (radii[0] + l), -0.12), 4)
        tube(b, rp, [root_r, root_r * 0.8, root_r * 0.55, root_r * 0.35, 0.03], 6, mat,
             shade=lambda i, k: (0.72,) * 3)


# ---------------------------------------------------------------- the three woods

FACE = Vector((0, -1, 0))  # the notch faces -Y in Blender, which is +Z in the game


def ironbark():
    """Squat oak: thick grey trunk, four heavy limbs, five round crowns of russet leaf."""
    rng = random.Random(101)
    b = Builder('ironbark')
    trunk = bezier((0, 0, -0.2), (0.05, 0.1, 1.4), (-0.12, 0.05, 2.5), 6)
    radii = [0.5, 0.44, 0.39, 0.36, 0.33, 0.3, 0.27]
    trunk_with_roots(b, rng, trunk, radii, 20, 'Bark_TwistedTree', 6, 0.75, 0.2,
                     notch=(1.05, 0.2, 0.07, 0.4))
    top = Vector(trunk[-1])
    lobes = [((1.25, 0.25, 3.4), (1.25, 1.15, 0.95)), ((-1.15, 0.45, 3.6), (1.2, 1.1, 0.95)),
             ((0.2, -1.1, 3.5), (1.15, 1.1, 0.9)), ((0.1, 1.05, 3.7), (1.1, 1.05, 0.9)),
             ((0.0, 0.0, 4.4), (1.35, 1.3, 1.0))]
    for (c, rr) in lobes:
        c = Vector(c)
        mid = top.lerp(c, 0.5) + Vector((0, 0, 0.35))
        tube(b, bezier(top - Vector((0, 0, 0.5)), mid, c * 0.92 + top * 0.08, 4),
             [0.22, 0.18, 0.14, 0.1, 0.06], 7, 'Bark_TwistedTree')
    for k, (c, rr) in enumerate(lobes):
        lobe(b, rng, c, rr, 175 if k < 4 else 220, 'Leaves_NormalTree', (1, 1, 1), size=(1.1, 1.5))
    chips(b, rng, 9, 0.55, 1.25, FACE)
    return b.finish()


def ashwood():
    """Slender ash: tall pale double stem, an upright oval crown of gold leaf."""
    rng = random.Random(202)
    b = Builder('ashwood')
    main = bezier((0, 0, -0.2), (0.12, 0.0, 2.2), (0.18, -0.05, 4.3), 7)
    trunk_with_roots(b, rng, main, [0.3, 0.26, 0.23, 0.2, 0.18, 0.15, 0.12, 0.08], 18,
                     'Bark_TwistedTree', 5, 0.5, 0.13, notch=(1.0, 0.16, 0.06, 0.42))
    second = bezier((0.0, 0.05, 0.6), (-0.45, 0.15, 2.0), (-0.6, 0.2, 3.7), 6)
    tube(b, second, [0.17, 0.15, 0.13, 0.11, 0.09, 0.07, 0.05], 8, 'Bark_TwistedTree')
    lobes = [((0.25, 0.0, 4.6), (0.95, 0.95, 1.5)), ((-0.65, 0.25, 3.9), (0.8, 0.8, 1.15)),
             ((0.85, 0.3, 3.7), (0.7, 0.7, 1.0)), ((0.1, -0.7, 3.6), (0.7, 0.65, 0.95))]
    for (c, _) in lobes[2:]:
        tube(b, bezier((0.14, 0, 2.6), (0.4, 0, 3.0), Vector(c) * 0.9, 3), [0.08, 0.06, 0.04, 0.03], 6,
             'Bark_TwistedTree')
    for k, (c, rr) in enumerate(lobes):
        lobe(b, rng, c, rr, 200 if k == 0 else 120, 'Leaves_NormalTree', (1, 1, 1), size=(0.95, 1.3))
    chips(b, rng, 7, 0.4, 1.0, FACE)
    return b.finish()


def highpine():
    """Tall pine: a straight red-brown bole and drooping tiers of frosted blue needles."""
    rng = random.Random(303)
    b = Builder('highpine')
    trunk = [(0, 0, -0.2 + i * 0.85) for i in range(9)]
    radii = [0.42 - i * 0.042 for i in range(9)]
    trunk_with_roots(b, rng, trunk, radii, 18, 'Bark_NormalTree', 5, 0.6, 0.16,
                     notch=(1.05, 0.19, 0.07, 0.4))
    # Drooping skirts, like the forest pines: each tier is a ring of wide branch cards
    # that overlap their neighbours, bent down at the middle, a little shorter and
    # steeper towards the top.
    tiers = 7
    for t in range(tiers):
        f = t / (tiers - 1)
        h = 1.75 + f * 4.9
        reach = 2.45 * (1 - f) ** 1.05 + 0.55
        n = max(6, int(13 - f * 7))
        turn = rng.uniform(0, math.tau)
        for k in range(n):
            a = turn + k / n * math.tau + rng.uniform(-0.12, 0.12)
            pine_branch(b, rng, h + rng.uniform(-0.12, 0.12), a, reach * rng.uniform(0.9, 1.08),
                        0.85 + 0.15 * f, 0.55 + 0.35 * f)
    # The leader: crossed upright cards over the last tier.
    for a in (0.0, math.pi / 3, 2 * math.pi / 3):
        n = Vector((math.cos(a), math.sin(a), 0))
        card(b, (0, 0, 7.2), n, (0, 0, 1), 0.95, 1.5, 'Leaves_Pine', (1, 1, 1),
             bend_from=(0, 0, 6.6))
    chips(b, rng, 9, 0.5, 1.2, FACE)
    return b.finish()


def stump(name, seed, bark, r, roots, root_len, root_r):
    """What a player who felled the tree sees: its foot, a pale ringed cut, chips."""
    rng = random.Random(seed)
    b = Builder(name)
    pts = [(0, 0, -0.2), (0, 0, 0.25), (0, 0, 0.55)]
    trunk_with_roots(b, rng, pts, [r * 1.15, r * 1.02, r], 12, bark, roots, root_len, root_r)
    # The cut: a pale disc with two darker growth rings and a splinter left standing.
    top = 0.55
    for rr, col, z in ((r, (0.71, 0.45, 0.19), 0.0), (r * 0.66, (0.45, 0.21, 0.07), 0.006),
                       (r * 0.6, (0.71, 0.45, 0.19), 0.012), (r * 0.3, (0.4, 0.18, 0.06), 0.018),
                       (r * 0.24, (0.68, 0.43, 0.18), 0.024)):
        segs = 14
        for k in range(segs):
            a0, a1 = k / segs * math.tau, (k + 1) / segs * math.tau
            p = [Vector((0, 0, top + z)), Vector((math.cos(a0) * rr, math.sin(a0) * rr, top + z)),
                 Vector((math.cos(a1) * rr, math.sin(a1) * rr, top + z))]
            b.face(p, [(0, 0), (1, 0), (1, 1)], [col] * 3, 'WoodCut', [(0, 0, 1)] * 3)
    sp = Vector((r * 0.45, r * 0.2, top))
    for a in range(3):
        ang = a / 3 * math.tau
        p0 = sp + Vector((math.cos(ang) * r * 0.16, math.sin(ang) * r * 0.16, 0))
        p1 = sp + Vector((math.cos(ang + 2.09) * r * 0.16, math.sin(ang + 2.09) * r * 0.16, 0))
        tip = sp + Vector((0, 0, 0.32))
        nrm = (p1 - p0).cross(tip - p0).normalized()
        b.face([p0, p1, tip], [(0, 0), (1, 0), (0.5, 1)], [(0.66, 0.42, 0.17)] * 3, 'WoodCut',
               [tuple(nrm)] * 3)
    chips(b, rng, 11, r + 0.2, r + 1.1, FACE)
    return b.finish()


# ---------------------------------------------------------------- materials, export

_mats = {}
_tex = {
    'Bark_NormalTree': 'Bark_NormalTree',
    'Bark_TwistedTree': 'Bark_TwistedTree',
    'Leaves_NormalTree': 'Leaves_NormalTree_C',
    'Leaves_Pine': 'Leaf_Pine_C',
}
_preview_tint = None


def material(name):
    key = (name, str(_preview_tint))
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.92
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    nt.links.new(vc.outputs['Color'], mul.inputs['B'])
    if name in _tex and TEX:
        img = bpy.data.images.load(os.path.join(TEX, _tex[name] + '.png'), check_existing=True)
        it = nt.nodes.new('ShaderNodeTexImage')
        it.image = img
        src = it.outputs['Color']
        if _preview_tint:
            # The runtime grade: texture luminance times the wood's tint.
            bw = nt.nodes.new('ShaderNodeRGBToBW')
            nt.links.new(it.outputs['Color'], bw.inputs['Color'])
            tint = _preview_tint['leaf' if name.startswith('Lea') else 'bark']
            tm = nt.nodes.new('ShaderNodeMix')
            tm.data_type = 'RGBA'
            tm.blend_type = 'MULTIPLY'
            tm.inputs['Factor'].default_value = 1.0
            nt.links.new(bw.outputs['Val'], tm.inputs['A'])
            tm.inputs['B'].default_value = (tint[0] * 1.6, tint[1] * 1.6, tint[2] * 1.6, 1)
            src = tm.outputs['Result']
        nt.links.new(src, mul.inputs['A'])
        if name.startswith('Lea'):
            nt.links.new(it.outputs['Alpha'], bsdf.inputs['Alpha'])
            m.blend_method = 'CLIP' if hasattr(m, 'blend_method') else None
            m.use_backface_culling = False
    else:
        mul.inputs['A'].default_value = (1, 1, 1, 1)
    nt.links.new(mul.outputs['Result'], bsdf.inputs['Base Color'])
    _mats[key] = m
    return m


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def export(ob, path):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_vertex_color='ACTIVE',
        export_normals=True,
        export_texcoords=True,
        export_materials='EXPORT',
        export_image_format='NONE',
        export_apply=True,
    )


bpy.ops.wm.read_factory_settings(use_empty=True)
MODELS = {
    'ironbark': ironbark,
    'ashwood': ashwood,
    'highpine': highpine,
    'ironbark_stump': lambda: stump('ironbark_stump', 111, 'Bark_TwistedTree', 0.46, 6, 0.75, 0.2),
    'ashwood_stump': lambda: stump('ashwood_stump', 222, 'Bark_TwistedTree', 0.28, 5, 0.5, 0.13),
    'highpine_stump': lambda: stump('highpine_stump', 333, 'Bark_NormalTree', 0.4, 5, 0.6, 0.16),
}
for name, make in MODELS.items():
    clear()
    ob = make()
    export(ob, os.path.join(OUT, name + '.glb'))
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print('COLORS', name, [a.name for a in ob.data.color_attributes])
    print('BUILT', name, 'tris', tris, 'size', tuple(round(v, 2) for v in ob.dimensions))


# ---------------------------------------------------------------- preview renders

def preview():
    global _preview_tint
    clear()
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {
        e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items
    } else 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = 1800
    scene.render.resolution_y = 900
    scene.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.72, 0.95, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    ground = bpy.context.active_object
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.25, 0.5, 0.12, 1)
    ground.data.materials.append(gm)
    x = -11.0
    # The forest's own oak and pine, as references (raw texture, before biome tint).
    for ref, scale in (('oak_1', 1.0), ('pine_1', 1.0)):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'public/models/foliage', ref + '.glb'))
        for o in set(bpy.data.objects) - before:
            if o.type == 'MESH':
                for slot in o.material_slots:
                    nm = slot.material.name.split('.')[0]
                    _preview_tint = None
                    slot.material = material(nm)
                if o.data.color_attributes:
                    o.data.color_attributes[0].name = 'Col'
                else:
                    o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
                    for d in o.data.color_attributes['Col'].data:
                        d.color = (1, 1, 1, 1)
            if o.parent is None:
                o.location = (x, 0, 0)
                pass
        x += 6.0
    for name in ('ironbark', 'ashwood', 'highpine', 'highpine_stump'):
        _preview_tint = TINTS[name.split('_')[0]]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, name + '.glb'))
        for o in set(bpy.data.objects) - before:
            if o.type == 'MESH':
                if o.data.color_attributes:
                    o.data.color_attributes[0].name = 'Col'
                for slot in o.material_slots:
                    slot.material = material(slot.material.name.split('.')[0])
            if o.parent is None:
                o.location = (x, 0, 0)
        x += 5.2 if 'stump' not in name else 3.0
    # A player-sized marker (about 1.8 yd).
    bpy.ops.mesh.primitive_cylinder_add(radius=0.25, depth=1.8, location=(x - 1.0, -1.5, 0.9))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = 32
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (-0.5, -27, 4.6)
    cam.rotation_euler = (math.radians(84), 0, 0)
    scene.render.filepath = os.path.join(OUT, 'preview_row.png')
    bpy.ops.render.render(write_still=True)
    # Close-ups of the three, from player height.
    for i, name in enumerate(('ironbark', 'ashwood', 'highpine')):
        ob = next(o for o in bpy.data.objects if o.name.startswith(name) and o.type == 'MESH')
        px = ob.matrix_world.translation.x
        cam.location = (px + 1.5, -8.5, 2.4)
        cam.rotation_euler = (math.radians(80), 0, math.radians(9))
        scene.render.resolution_x = 900
        scene.render.resolution_y = 1000
        scene.render.filepath = os.path.join(OUT, f'preview_{name}.png')
        bpy.ops.render.render(write_still=True)


if TEX:
    preview()
print('DONE')
