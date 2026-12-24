"""Builds the Sleigh Race assets for Goofy Goofer (flat-shaded low poly, palette from gg_common/build_maps).

Outputs
  development/vehicles/Sleigh_wip.blend         raw build (sleigh + both reindeer)
  staging/vehicles/Sleigh.blend + sleigh.glb, reindeer.glb, reindeer_lead.glb
  development/maps/SleighRace_wip.blend         raw build (items + decor)
  staging/maps/SleighRace.blend + item_box, trap_present, snowball, candy_turbo, golden_bell,
                                  sleigh_gate, boost_pad, gingerbread_house, candy_fence  (.glb)

Conventions (see .agents/skills/goofy-goofer-game-assets/SKILL.md, section "Vehicles")
  * Sleigh: origin at the centre of the runner base (z=0 = underside of the runners), faces Blender -Y.
    Empties (child nodes in the glb): `Seat` = where a character's feet-origin goes (hips rest on the cushion),
    `Harness` = centre point on the ground between the two reindeer (reindeer sit at +-REINDEER_X).
  * Reindeer: origin at feet centre, faces -Y, 8-bone rig root, body, neck, head, leg.FL, leg.FR, leg.BL, leg.BR.
    Clips: Idle, Gallop, Dizzy, Cheer.

Run from the Blender MCP:
    import sys, importlib
    sys.path.insert(0, '<repo>/apps/goofy-goofer-web/blender')
    import gg_common, build_sleigh_race
    importlib.reload(gg_common); importlib.reload(build_sleigh_race)
    build_sleigh_race.run()
"""
import math

import bpy

import gg_common as cp

M = cp.get_material
PI = math.pi

# Layout constants shared with the SKILL.md / client code.
SEAT = (0.0, 0.3, 0.55)  # character origin (feet) when seated; cushion top surface
HARNESS = (0.0, -2.7, 0.0)  # midpoint on the ground between the reindeer
SPARK_LEFT = (-0.5, 1.15, 0.08)  # rear tip of the left runner (glTF -0.5, 0.08, -1.15)
SPARK_RIGHT = (0.5, 1.15, 0.08)  # rear tip of the right runner (glTF +0.5, 0.08, -1.15)
REINDEER_X = 0.62  # reindeer sit at x = +-REINDEER_X, y = HARNESS.y
BUDGETS = {
    "sleigh": 1800,
    "reindeer": 1600,
    "reindeer_lead": 1600,
    "item_box": 700,
    "trap_present": 400,
    "snowball": 200,
    "candy_turbo": 300,
    "golden_bell": 500,
    "sleigh_gate": 1800,
    "boost_pad": 300,
    "gingerbread_house": 1100,
    "candy_fence": 300,
}


def palette():
    return {
        "red": M("santa_red", "#D7263D"),
        "red_dark": M("cranberry_dark", "#A31A2E"),
        "gold": M("gold", "#FFC933", roughness=0.35),
        "gold_dark": M("gold_dark", "#D99A12", roughness=0.4),
        "white": M("candy_white", "#FFFFFF"),
        "snow": M("snow_white", "#F7FBFF"),
        "cream": M("marshmallow", "#FFF3E0"),
        "wood": M("trunk", "#6A4325"),
        "wood_light": M("sleigh_wood", "#A8703A"),
        "pine": M("pine", "#1F7A45"),
        "green": M("present_green", "#2A9D4B"),
        "blue": M("present_blue", "#3A86FF"),
        "pink": M("candy_pink", "#FF7EB6"),
        "ice": M("ice", "#9AD7F5", roughness=0.35),
        "ice_light": M("ice_light", "#D6F1FF", roughness=0.3),
        "dark": M("dark", "#2B1B17"),
        "black": M("black", "#1B1B22"),
        "sack": M("sack_tan", "#C9A26B"),
        "gb_brown": M("gb_brown", "#B8692A"),
        "gb_icing": M("gb_icing", "#FFF6E0"),
        "orange": M("carrot", "#FF8A1F"),
        "navy": M("pad_navy", "#2B3F7A"),
        # reindeer
        "deer": M("deer_brown", "#8A5530"),
        "deer_dark": M("deer_hoof", "#3B2418"),
        "deer_belly": M("deer_cream", "#F3E2C2"),
        "antler": M("antler_tan", "#E0C08A"),
        "nose_dark": M("deer_nose", "#4A2C1C"),
        "nose_glow": M("rudolph_nose", "#FF2A2A", roughness=0.3, emission="#FF2A2A"),
    }


def _emit_full(mat, strength=1.0):
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = strength


# --------------------------------------------------------------------------- helpers
def curve_struts(b, pts, radius, mats, seg=5, bone=None):
    """Chains struts along a list of 3D points, alternating through `mats`."""
    for i in range(len(pts) - 1):
        b.strut(pts[i], pts[i + 1], radius, mats[i % len(mats)], bone, seg=seg)
        b.sphere(radius * 1.02, pts[i + 1], mats[i % len(mats)], bone, seg=5, rings=3)


# 3x5 pixel font (rows top to bottom)
FONT = {
    "S": ["111", "100", "111", "001", "111"],
    "L": ["100", "100", "100", "100", "111"],
    "E": ["111", "100", "111", "100", "111"],
    "I": ["111", "010", "010", "010", "111"],
    "G": ["111", "100", "101", "101", "111"],
    "H": ["101", "101", "111", "101", "101"],
    "R": ["110", "101", "110", "101", "101"],
    "A": ["010", "101", "111", "101", "101"],
    "C": ["111", "100", "100", "100", "111"],
    "?": ["111", "001", "011", "000", "010"],
}


def glyph(b, ch, origin_x, origin_z, px, depth, mat, y_center=0.0, face_y=None, extra_depth=0.0):
    """Draws a glyph from merged horizontal runs. x grows to the viewer's right when looking toward +Y."""
    rows = FONT[ch]
    for r, row in enumerate(rows):
        c = 0
        while c < 3:
            if row[c] == "1":
                start = c
                while c < 3 and row[c] == "1":
                    c += 1
                length = c - start
                cx = origin_x + (start + length / 2.0) * px
                cz = origin_z - (r + 0.5) * px
                b.box((length * px, depth, px), (cx, y_center, cz), mat)
            else:
                c += 1


# --------------------------------------------------------------------------- sleigh
def build_sleigh(scene, m):
    b = cp.MeshBuilder("Prop_sleigh")
    # Runners: curled up at the front (-Y), small back curl.
    curve = [
        (1.15, 0.2), (1.05, 0.09), (0.6, 0.05), (-0.5, 0.05), (-0.95, 0.07),
        (-1.25, 0.2), (-1.4, 0.45), (-1.35, 0.68), (-1.15, 0.78), (-1.0, 0.7),
    ]
    for sx in (-1, 1):
        pts = [(sx * 0.5, y, z) for y, z in curve]
        curve_struts(b, pts, 0.055, [m["gold"]], seg=5)
        b.box((0.11, 1.9, 0.06), (sx * 0.5, 0.0, 0.03), m["gold_dark"])  # flat sole
        # Swept-back runner tail fin cap where drift spark flares originate.
        b.box((0.09, 0.22, 0.14), (sx * 0.5, 1.16, 0.16), m["gold"], rot=(-0.45, 0, 0))
        b.sphere(0.065, (sx * 0.5, 1.24, 0.24), m["gold"], seg=5, rings=3)
        for y in (0.7, -0.55):
            b.strut((sx * 0.5, y, 0.05), (sx * 0.48, y, 0.36), 0.05, m["wood"], seg=4)
    # Hull
    b.box((1.1, 2.0, 0.12), (0, 0.1, 0.39), m["red_dark"])  # floor
    for sx in (-1, 1):
        b.box((0.1, 1.85, 0.4), (sx * 0.52, 0.12, 0.64), m["red"])  # side
        b.box((0.13, 1.95, 0.07), (sx * 0.52, 0.1, 0.87), m["gold"])  # top trim
        b.sphere(0.12, (sx * 0.52, -0.9, 0.9), m["gold"], seg=6, rings=4)  # front finial
        b.sphere(0.12, (sx * 0.52, 1.05, 0.9), m["gold"], seg=6, rings=4)  # back finial
        # side swoop: front of the side panel curls up and forward
        b.box((0.1, 0.5, 0.36), (sx * 0.52, -0.95, 0.78), m["red"], rot=(0.5, 0, 0))
    b.box((1.14, 0.1, 0.62), (0, -0.88, 0.68), m["red"], rot=(0.35, 0, 0))  # dash
    b.box((1.18, 0.12, 0.07), (0, -1.0, 0.98), m["gold"], rot=(0.35, 0, 0))  # dash trim
    b.box((0.16, 0.16, 0.05), (0, -0.89, 0.7), m["gold"], rot=(0.35, 0, 0))  # dash badge
    # Seat
    b.box((0.94, 1.3, 0.16), (0, 0.1, 0.47), m["cream"])  # cushion (top = 0.55)
    b.box((0.98, 0.06, 0.1), (0, -0.55, 0.47), m["gold"])  # piping
    b.box((1.0, 0.12, 0.5), (0, 0.66, 0.78), m["red"], rot=(-0.12, 0, 0))  # backrest
    b.box((1.04, 0.14, 0.06), (0, 0.69, 1.04), m["gold"], rot=(-0.12, 0, 0))
    for dx in (-0.25, 0.25):
        b.sphere(0.05, (dx, 0.58, 0.8), m["gold"], seg=5, rings=3)  # buttons
    # Gift sack behind the seat (kept low so the driver stays visible from the chase camera)
    b.sphere(0.3, (0, 1.0, 0.66), m["sack"], scale=(1.15, 0.9, 1.0), seg=8, rings=5)
    b.cyl(0.12, 0.08, (0, 1.0, 0.94), m["gold"], seg=6)
    for loc, size, mat, rot in [
        ((0.2, 0.97, 0.98), (0.24, 0.24, 0.24), "green", (0.2, 0.3, 0.4)),
        ((-0.2, 1.0, 0.95), (0.22, 0.22, 0.22), "blue", (0.0, -0.3, 0.2)),
    ]:
        b.box(size, loc, m[mat], rot=rot)
        b.box((size[0] * 1.05, 0.05, size[2] * 1.05), loc, m["gold"], rot=rot)
    # Pole + yoke + reins (reindeer attach here)
    yoke_y = HARNESS[1] - 0.3
    b.strut((0, -1.0, 0.5), (0, yoke_y, 1.0), 0.06, m["wood_light"], seg=5)
    b.box((REINDEER_X * 2 + 0.34, 0.11, 0.11), (0, yoke_y, 1.0), m["wood_light"])
    for sx in (-1, 1):
        b.strut((sx * 0.5, -1.02, 0.55), (sx * REINDEER_X, yoke_y, 0.98), 0.025, m["dark"], seg=4)
        b.sphere(0.1, (sx * (REINDEER_X + 0.17), yoke_y, 1.0), m["gold"], seg=6, rings=4)
    obj = b.build(scene, "Prop_sleigh")
    seat = bpy.data.objects.new("Seat", None)
    seat.empty_display_type = "ARROWS"
    seat.empty_display_size = 0.3
    seat.location = SEAT
    harness = bpy.data.objects.new("Harness", None)
    harness.empty_display_type = "ARROWS"
    harness.empty_display_size = 0.3
    harness.location = HARNESS
    spark_left = bpy.data.objects.new("SparkLeft", None)
    spark_left.empty_display_type = "ARROWS"
    spark_left.empty_display_size = 0.2
    spark_left.location = SPARK_LEFT
    spark_right = bpy.data.objects.new("SparkRight", None)
    spark_right.empty_display_type = "ARROWS"
    spark_right.empty_display_size = 0.2
    spark_right.location = SPARK_RIGHT
    for e in (seat, harness, spark_left, spark_right):
        cp.link(scene, e)
        e.parent = obj
    return [obj, seat, harness, spark_left, spark_right]


# --------------------------------------------------------------------------- reindeer
DEER_BONES = [
    ("root", None, (0, 0, 0), (0, 0, 0.12)),
    ("body", "root", (0, 0, 0.95), (0, 0, 1.2)),
    ("neck", "body", (0, -0.5, 1.1), (0, -0.74, 1.5)),
    ("head", "neck", (0, -0.74, 1.5), (0, -1.0, 1.62)),
    ("leg.FL", "body", (0.2, -0.42, 0.72), (0.2, -0.42, 0.0)),
    ("leg.FR", "body", (-0.2, -0.42, 0.72), (-0.2, -0.42, 0.0)),
    ("leg.BL", "body", (0.2, 0.45, 0.72), (0.2, 0.45, 0.0)),
    ("leg.BR", "body", (-0.2, 0.45, 0.72), (-0.2, 0.45, 0.0)),
]
DEER_BONE_NAMES = [x[0] for x in DEER_BONES]


def build_reindeer_mesh(b, m, lead):
    b.sphere(0.5, (0, 0.05, 0.95), m["deer"], "body", scale=(0.62, 1.45, 0.8), seg=10, rings=7)  # torso
    b.sphere(0.5, (0, 0.0, 0.82), m["deer_belly"], "body", scale=(0.52, 1.2, 0.5), seg=8, rings=5)
    b.sphere(0.12, (0, 0.8, 1.02), m["deer_belly"], "body", seg=6, rings=4)  # tail
    # Neck + head
    b.strut((0, -0.5, 1.05), (0, -0.78, 1.5), 0.17, m["deer"], "neck", seg=7, radius2=0.12)
    b.sphere(0.5, (0, -0.92, 1.58), m["deer"], "head", scale=(0.48, 0.75, 0.44), seg=8, rings=6)
    b.sphere(0.5, (0, -1.2, 1.5), m["deer_belly"], "head", scale=(0.34, 0.5, 0.3), seg=7, rings=5)  # muzzle
    b.sphere(0.075, (0, -1.4, 1.53), m["nose_glow"] if lead else m["nose_dark"], "head", seg=6, rings=4)
    for sx in (1, -1):
        b.sphere(0.045, (sx * 0.15, -1.06, 1.65), m["black"], "head", seg=5, rings=3)  # eyes
        b.sphere(0.13, (sx * 0.23, -0.82, 1.74), m["deer"], "head", scale=(1.0, 0.45, 1.6), rot=(0, sx * 0.6, 0), seg=5, rings=3)  # ears
        # antlers: beam + 2 tines
        base = (sx * 0.1, -0.8, 1.75)
        mid = (sx * 0.3, -0.72, 2.1)
        top = (sx * 0.38, -0.78, 2.45)
        b.strut(base, mid, 0.04, m["antler"], "head", seg=4)
        b.strut(mid, top, 0.035, m["antler"], "head", seg=4)
        b.strut((sx * 0.22, -0.76, 1.95), (sx * 0.08, -1.0, 2.2), 0.03, m["antler"], "head", seg=4)
        b.strut(mid, (sx * 0.58, -0.7, 2.3), 0.03, m["antler"], "head", seg=4)
    # Collar with jingle bell, harness band around the chest
    b.cyl(0.24, 0.11, (0, -0.6, 1.2), m["red"], "neck", rot=(-0.55, 0, 0), seg=8)
    b.sphere(0.09, (0, -0.72, 1.07), m["gold"], "neck", seg=6, rings=4)
    b.cyl(1.0, 0.13, (0, -0.28, 0.95), m["red"], "body", scale=(0.3, 0.38, 1.0), rot=(PI / 2, 0, 0), seg=8)
    b.box((0.1, 0.13, 0.1), (0, -0.28, 1.34), m["gold"], "body")  # harness ring on the back
    if lead:
        b.cyl(0.28, 0.12, (0, -0.6, 1.2), m["gold"], "neck", rot=(-0.55, 0, 0), seg=8)
    # Legs
    for name, x, y in (("FL", 0.2, -0.42), ("FR", -0.2, -0.42), ("BL", 0.2, 0.45), ("BR", -0.2, 0.45)):
        bone = f"leg.{name}"
        b.strut((x, y, 0.7), (x, y, 0.1), 0.095, m["deer"], bone, seg=6, radius2=0.055)
        b.cone(0.075, 0.09, 0.14, (x, y, 0.07), m["deer_dark"], bone, seg=6)


def s(t, phase=0.0, cycles=1):
    return math.sin(2 * PI * (t * cycles + phase))


def deer_idle(t, f):
    return {
        "root": {"loc": (0, 0, 0.01 * s(t))},
        "body": {"rot": (0.02 * s(t, 0.1), 0, 0)},
        "neck": {"rot": (0.06 * s(t, 0.2), 0, 0)},
        "head": {"rot": (0.1 * s(t, 0.4), 0.18 * s(t, 0, 1), 0)},
    }


def deer_gallop(t, f):
    legs = {}
    for name, phase in (("FL", 0.0), ("FR", 0.04), ("BL", 0.3), ("BR", 0.34)):
        legs[f"leg.{name}"] = {"rot": (-0.9 * s(t, phase), 0, 0)}
    legs["root"] = {"loc": (0, 0, 0.09 * (0.5 + 0.5 * s(t, 0.25, 1)))}
    legs["body"] = {"rot": (0.11 * s(t, 0.15), 0, 0)}
    legs["neck"] = {"rot": (-0.15 * s(t, 0.15) + 0.1, 0, 0)}
    legs["head"] = {"rot": (0.14 * s(t, 0.4), 0, 0)}
    return legs


def deer_dizzy(t, f):
    return {
        "root": {"loc": (0, 0, 0)},
        "body": {"rot": (0.05, 0.12 * s(t), 0.13 * s(t, 0.25))},
        "neck": {"rot": (0.55 + 0.05 * s(t, 0.5), 0, 0.15 * s(t))},
        "head": {"rot": (0.35, 0.3 * s(t, 0.2), 0.45 * s(t))},
        "leg.FL": {"rot": (0.18 * s(t), 0, 0.1)},
        "leg.FR": {"rot": (-0.18 * s(t), 0, -0.1)},
        "leg.BL": {"rot": (-0.18 * s(t, 0.5), 0, 0.1)},
        "leg.BR": {"rot": (0.18 * s(t, 0.5), 0, -0.1)},
    }


def deer_cheer(t, f):
    hop = abs(s(t, 0, 1))
    return {
        "root": {"loc": (0, 0, 0.16 * hop)},
        "body": {"rot": (-0.32, 0, 0.06 * s(t))},
        "neck": {"rot": (-0.35, 0, 0)},
        "head": {"rot": (-0.2, 0.28 * s(t, 0, 2), 0)},
        "leg.FL": {"rot": (-1.1 + 0.3 * s(t, 0, 2), 0, 0)},
        "leg.FR": {"rot": (-1.1 + 0.3 * s(t, 0.5, 2), 0, 0)},
        "leg.BL": {"rot": (0.32, 0, 0)},
        "leg.BR": {"rot": (0.32, 0, 0)},
    }


DEER_CLIPS = {
    "Idle": (48, deer_idle, 2, True),
    "Gallop": (20, deer_gallop, 1, True),
    "Dizzy": (36, deer_dizzy, 2, True),
    "Cheer": (30, deer_cheer, 1, True),
}


def make_reindeer(scene, m, name, lead):
    b = cp.MeshBuilder(f"Prop_{name}", bones=DEER_BONE_NAMES)
    build_reindeer_mesh(b, m, lead)
    mesh = b.build(scene, f"Prop_{name}")
    rig = cp.make_armature(scene, f"Rig_{name}", DEER_BONES)
    cp.skin(mesh, rig)
    for clip, (frames, fn, step, loop) in DEER_CLIPS.items():
        cp.add_clip(rig, clip, frames, fn, step=step, loop=loop)
    return rig, mesh


# --------------------------------------------------------------------------- items
def build_item_box(scene, m):
    b = cp.MeshBuilder("Map_item_box")
    size = 0.9
    b.box((size, size, size), (0, 0, 0), m["pink"])
    # gold ribbons across the top
    b.box((0.16, size + 0.04, 0.06), (0, 0, size / 2 + 0.005), m["gold"])
    b.box((size + 0.04, 0.16, 0.06), (0, 0, size / 2 + 0.005), m["gold"])
    b.sphere(0.13, (0.1, 0, size / 2 + 0.08), m["gold"], scale=(1.3, 0.7, 0.8), rot=(0, 0.5, 0), seg=6, rings=4)
    b.sphere(0.13, (-0.1, 0, size / 2 + 0.08), m["gold"], scale=(1.3, 0.7, 0.8), rot=(0, -0.5, 0), seg=6, rings=4)
    # Embossed "?" on the four sides (viewed from outside each face). Ribbon only crosses the top, so ?s sit on the faces.
    px = 0.12
    gw, gh = 3 * px, 5 * px
    off = size / 2 + 0.02
    # -Y face (front): viewer looks toward +Y, x grows right
    for rot_z, face in ((0, "front"), (PI, "back"), (PI / 2, "right"), (-PI / 2, "left")):
        import bmesh
        from mathutils import Matrix

        start = len(b.bm.verts)
        glyph(b, "?", -gw / 2, gh / 2, px, 0.05, m["gold"], y_center=-off)
        verts = list(b.bm.verts)[start:]
        bmesh.ops.rotate(b.bm, cent=(0, 0, 0), matrix=Matrix.Rotation(rot_z, 3, "Z"), verts=verts)
    return b.build(scene, "Map_item_box")


def build_trap_present(scene, m):
    b = cp.MeshBuilder("Map_trap_present")
    b.box((0.7, 0.7, 0.55), (0, 0, 0.275), m["green"])
    b.box((0.76, 0.76, 0.1), (0, 0, 0.5), m["green"])  # lid
    b.box((0.14, 0.78, 0.6), (0, 0, 0.28), m["gold"])
    b.box((0.78, 0.14, 0.6), (0, 0, 0.28), m["gold"])
    for sx in (-1, 1):
        b.sphere(0.15, (sx * 0.14, 0, 0.66), m["gold"], scale=(1.2, 0.7, 0.9), rot=(0, -sx * 0.5, 0), seg=6, rings=4)
    b.sphere(0.07, (0, 0, 0.62), m["red"], seg=5, rings=3)
    return b.build(scene, "Map_trap_present")


def build_snowball(scene, m):
    b = cp.MeshBuilder("Map_snowball")
    b.sphere(0.4, (0, 0, 0), m["snow"], seg=8, rings=6)
    b.sphere(0.17, (0.26, -0.18, 0.18), m["snow"], seg=5, rings=3)
    b.sphere(0.15, (-0.24, 0.2, -0.16), m["ice_light"], seg=5, rings=3)
    return b.build(scene, "Map_snowball")


def build_candy_turbo(scene, m):
    b = cp.MeshBuilder("Map_candy_turbo")
    stem_x = 0.2
    for i in range(4):
        b.cyl(0.095, 0.2, (stem_x, 0, -0.48 + 0.1 + i * 0.2), m["red"] if i % 2 == 0 else m["white"], seg=6)
    cz = 0.4
    r = 0.2
    pts = [(math.cos(a) * r, 0, cz + math.sin(a) * r) for a in (0, PI / 5, 2 * PI / 5, 3 * PI / 5, 4 * PI / 5, PI)]
    for i in range(len(pts) - 1):
        b.strut(pts[i], pts[i + 1], 0.095, m["white"] if i % 2 == 0 else m["red"], seg=6)
    return b.build(scene, "Map_candy_turbo")


def build_golden_bell(scene, m):
    b = cp.MeshBuilder("Map_golden_bell")
    b.sphere(0.5, (0, 0, 0.12), m["gold"], scale=(0.76, 0.76, 0.8), seg=10, rings=6)
    b.cone(0.46, 0.34, 0.22, (0, 0, -0.18), m["gold"], seg=10)
    b.cyl(0.5, 0.07, (0, 0, -0.3), m["gold_dark"], seg=10)
    b.sphere(0.1, (0, 0, -0.38), m["gold_dark"], seg=6, rings=4)  # clapper
    b.sphere(0.07, (0, 0, 0.55), m["gold_dark"], seg=6, rings=4)  # loop
    for sx in (-1, 1):
        b.sphere(0.12, (sx * 0.11, 0, 0.6), m["red"], scale=(1.3, 0.7, 0.8), rot=(0, -sx * 0.5, 0), seg=6, rings=4)
    b.sphere(0.06, (0, 0, 0.6), m["red"], seg=5, rings=3)
    b.box((0.06, 0.04, 0.25), (0.16, 0, 0.45), m["white"], rot=(0, 0.3, 0))  # shine streak
    return b.build(scene, "Map_golden_bell")


# --------------------------------------------------------------------------- decor
def build_sleigh_gate(scene, m):
    """16 m wide arch spanning X, origin bottom-centre, front (readable side) faces -Y."""
    b = cp.MeshBuilder("Map_sleigh_gate")
    px_x = 7.6
    stripe_h = 0.93
    for sx in (-1, 1):
        for i in range(6):
            b.cyl(0.38, stripe_h, (sx * px_x, 0, stripe_h * (i + 0.5)), m["red"] if i % 2 == 0 else m["white"], seg=8)
        b.sphere(0.5, (sx * px_x, 0, 5.75), m["gold"], seg=8, rings=5)
        b.box((1.2, 1.2, 0.2), (sx * px_x, 0, 0.1), m["gold_dark"])
        # wreath: green disc + berries + bow
        b.cyl(0.62, 0.2, (sx * (px_x - 0.9), -0.45, 2.3), m["pine"], rot=(PI / 2, 0, 0), seg=8)
        for k in range(5):
            a = k * 2 * PI / 5
            b.sphere(0.07, (sx * (px_x - 0.9) + math.cos(a) * 0.45, -0.58, 2.3 + math.sin(a) * 0.45), m["red"], seg=4, rings=3)
        for dx in (-1, 1):
            b.sphere(0.2, (sx * (px_x - 0.9) + dx * 0.2, -0.6, 1.78), m["red"], scale=(1.2, 0.5, 0.8), rot=(0, dx * 0.5, 0), seg=5, rings=3)
    # Beam (candy striped)
    count = 16
    seg = 15.2 / count
    for i in range(count):
        b.box((seg, 0.55, 0.55), (-7.6 + seg * (i + 0.5), 0, 5.4), m["red"] if i % 2 == 0 else m["white"])
    # Banner
    bw, bh = 12.4, 2.1
    bz = 3.9
    b.box((bw, 0.25, bh), (0, -0.05, bz), m["pine"])
    b.box((bw + 0.3, 0.3, 0.12), (0, -0.05, bz + bh / 2), m["gold"])
    b.box((bw + 0.3, 0.3, 0.12), (0, -0.05, bz - bh / 2), m["gold"])
    for sx in (-1, 1):
        b.strut((sx * 5.6, 0, 5.15), (sx * 5.6, 0, bz + bh / 2), 0.06, m["gold_dark"], seg=4)
    text = "SLEIGH RACE"
    px = 0.3
    pitch = 1.04  # glyph width 3px = 0.9 + 0.14 gap
    total = len(text) * pitch - (pitch - 3 * px)
    x0 = -total / 2
    for i, ch in enumerate(text):
        if ch == " ":
            continue
        glyph(b, ch, x0 + i * pitch, bz + 5 * px / 2, px, 0.4, m["white"] if i % 2 == 0 else m["gold"], y_center=-0.05)
    return b.build(scene, "Map_sleigh_gate")


def build_boost_pad(scene, m):
    b = cp.MeshBuilder("Map_boost_pad")
    b.box((5.0, 5.0, 0.08), (0, 0, 0.04), m["navy"])
    for sx in (-1, 1):
        b.box((0.28, 5.0, 0.1), (sx * 2.5, 0, 0.05), m["red"])
    for sy in (-1, 1):
        b.box((5.0, 0.28, 0.1), (0, sy * 2.5, 0.05), m["red"])
    for apex in (-1.6, -0.4, 0.8):
        arm = 2.2
        d = arm / math.sqrt(2)
        b.box((arm, 0.5, 0.05), (d / 2, apex + d / 2, 0.095), m["gold"], rot=(0, 0, PI / 4))
        b.box((arm, 0.5, 0.05), (-d / 2, apex + d / 2, 0.095), m["gold"], rot=(0, 0, -PI / 4))
    return b.build(scene, "Map_boost_pad")


def build_gingerbread_house(scene, m):
    """~4.4 x 4.4 footprint, ~4.4 m tall, origin bottom-centre, door faces -Y."""
    b = cp.MeshBuilder("Map_gingerbread_house")
    b.box((3.8, 3.8, 2.3), (0, 0, 1.15), m["gb_brown"])
    b.cone(3.2, 0.0, 1.8, (0, 0, 3.2), m["snow"], seg=4, rot=(0, 0, PI / 4))  # iced pyramid roof
    b.box((4.6, 0.14, 0.2), (0, -2.15, 2.33), m["white"])  # eave icing
    b.box((4.6, 0.14, 0.2), (0, 2.15, 2.33), m["white"])
    b.box((0.14, 4.6, 0.2), (-2.15, 0, 2.33), m["white"])
    b.box((0.14, 4.6, 0.2), (2.15, 0, 2.33), m["white"])
    # chimney
    b.box((0.6, 0.6, 1.3), (1.0, 0.8, 3.3), m["red"])
    b.box((0.7, 0.7, 0.14), (1.0, 0.8, 3.98), m["white"])
    # door + windows (front, -Y)
    b.box((1.0, 0.14, 1.55), (0, -1.93, 0.78), m["red"])
    b.sphere(0.07, (0.3, -2.03, 0.8), m["gold"], seg=5, rings=3)
    for sx in (-1, 1):
        b.box((0.9, 0.12, 0.9), (sx * 1.3, -1.92, 1.45), m["white"])
        b.box((0.7, 0.14, 0.7), (sx * 1.3, -1.93, 1.45), m["ice"])
        b.box((0.9, 0.14, 0.1), (sx * 1.3, -1.94, 1.45), m["white"])
    # candy-cane corner posts
    for cx, cy in ((-1.95, -1.95), (1.95, -1.95), (-1.95, 1.95), (1.95, 1.95)):
        for i in range(3):
            b.cyl(0.13, 0.78, (cx, cy, 0.39 + i * 0.78), m["red"] if i % 2 == 0 else m["white"], seg=6)
    # gumdrops
    def roof_z(x, y):  # surface of the pyramid roof (base z=2.3, apex z=4.1, half-side 2.26)
        return 4.1 - 1.8 * max(abs(x), abs(y)) / 2.26

    roof_drops = [
        ((-1.0, -1.0), "red"), ((1.0, -1.0), "green"), ((0.0, -1.5), "blue"), ((-1.5, 0.2), "pink"),
        ((1.5, -0.2), "gold"), ((-0.5, -0.5), "green"), ((0.6, -0.4), "red"), ((-1.7, -1.5), "blue"),
        ((1.7, -1.6), "pink"), ((0.0, 0.9), "gold"),
    ]
    for (x, y), mat in roof_drops:
        b.sphere(0.2, (x, y, roof_z(x, y) + 0.02), m[mat], scale=(1, 1, 0.85), seg=5, rings=3)
    for loc, mat in [
        ((-1.6, -2.25, 0.2), "red"), ((-1.2, -2.3, 0.17), "green"), ((1.6, -2.25, 0.2), "blue"), ((1.2, -2.3, 0.17), "pink"),
    ]:
        b.sphere(0.2, loc, m[mat], scale=(1, 1, 0.85), seg=5, rings=3)
    return b.build(scene, "Map_gingerbread_house")


def build_candy_fence(scene, m):
    """2 m long segment along X, origin bottom-centre."""
    b = cp.MeshBuilder("Map_candy_fence")
    for sx in (-0.85, 0.85):
        for i in range(4):
            b.cyl(0.07, 0.25, (sx, 0, 0.125 + i * 0.25), m["red"] if i % 2 == 0 else m["white"], seg=6)
        b.sphere(0.1, (sx, 0, 1.03), m["gold"], seg=5, rings=3)
    for z in (0.35, 0.7):
        b.box((1.8, 0.06, 0.1), (0, 0, z), m["red"] if z < 0.5 else m["white"])
    return b.build(scene, "Map_candy_fence")


# --------------------------------------------------------------------------- entry points
def build_vehicles():
    scene = cp.new_scene("GG_SleighRaceVehicles")
    m = palette()
    _emit_full(m["nose_glow"], 1.0)
    sleigh_objs = build_sleigh(scene, m)
    deer, deer_mesh = make_reindeer(scene, m, "reindeer", lead=False)
    lead, lead_mesh = make_reindeer(scene, m, "reindeer_lead", lead=True)
    assets = {
        "sleigh": (sleigh_objs, False),
        "reindeer": ([deer, deer_mesh], True),
        "reindeer_lead": ([lead, lead_mesh], True),
    }
    # Preview layout: sleigh with the pair hitched; the lead on the left.
    deer.location = (REINDEER_X, HARNESS[1], 0)
    lead.location = (-REINDEER_X, HARNESS[1], 0)
    cp.save_blend(scene, cp.tier_path("development", "vehicles", "Sleigh_wip.blend"))

    stats = {}
    for name, (objs, animated) in assets.items():
        root = objs[0]
        old = root.location.copy()
        root.location = (0, 0, 0)
        meshes = [o for o in objs if o.type == "MESH"]
        tris = sum(cp.triangle_count(o) for o in meshes)
        if tris > BUDGETS[name]:
            raise RuntimeError(f"{name} over triangle budget: {tris} > {BUDGETS[name]}")
        mins, maxs = [1e9] * 3, [-1e9] * 3
        for o in meshes:
            lo, hi = cp.bounds(o)
            mins = [min(a, c) for a, c in zip(mins, lo)]
            maxs = [max(a, c) for a, c in zip(maxs, hi)]
        stats[name] = {
            "tris": tris,
            "budget": BUDGETS[name],
            "size_xyz": [round(maxs[0] - mins[0], 2), round(maxs[2] - mins[2], 2), round(maxs[1] - mins[1], 2)],
            "min_up": round(mins[2], 3),
        }
        stats[name]["bytes"] = cp.export_glb(scene, objs, cp.tier_path("staging", "vehicles", f"{name}.glb"), animations=animated)
        root.location = old
    cp.save_blend(scene, cp.tier_path("staging", "vehicles", "Sleigh.blend"))
    cp.report("vehicles", stats)
    return scene, stats


def build_map_pieces():
    scene = cp.new_scene("GG_SleighRaceMap")
    m = palette()
    assets = {
        "item_box": [build_item_box(scene, m)],
        "trap_present": [build_trap_present(scene, m)],
        "snowball": [build_snowball(scene, m)],
        "candy_turbo": [build_candy_turbo(scene, m)],
        "golden_bell": [build_golden_bell(scene, m)],
        "sleigh_gate": [build_sleigh_gate(scene, m)],
        "boost_pad": [build_boost_pad(scene, m)],
        "gingerbread_house": [build_gingerbread_house(scene, m)],
        "candy_fence": [build_candy_fence(scene, m)],
    }
    budgets = {k: v for k, v in BUDGETS.items() if k in assets}
    stats = cp.finalize_group(scene, "maps", "SleighRace", assets, budgets, spacing=20.0)
    return scene, stats


def run():
    _, v = build_vehicles()
    _, p = build_map_pieces()
    return {"vehicles": v, "map": p}
