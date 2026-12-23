"""Builds the 4 playable characters (shared rig + shared animation clips) for Christmas Party.

Outputs
  development/characters/Characters_wip.blend   raw build
  staging/characters/Characters.blend + <id>.glb + thumbnails/<id>.png
"""
import math
import os

import bpy
from mathutils import Vector

import cp_common as cp

SCENE = "CP_Characters"
CLIPS = [
    "Idle", "Run", "Jump", "Fall", "Push", "Knocked", "GetUp", "Celebrate", "Sad", "LobbyWave",
    "Sit", "SitSpin", "SitCheer",  # seated clips for the Sleigh Race (origin = feet, hips dropped onto the Seat)
]
TRIANGLE_BUDGET = 2800

# Shared 8-bone rig. All bones have local X aligned with world X.
# Bone direction: up-pointing bones tilt forward (-Y) with +X rotation; down-pointing bones swing back.
BONES = [
    ("root", None, (0, 0, 0), (0, 0, 0.12)),
    ("hips", "root", (0, 0, 0.3), (0, 0, 0.5)),
    ("spine", "hips", (0, 0, 0.5), (0, 0, 0.75)),
    ("head", "spine", (0, 0, 0.75), (0, 0, 1.15)),
    ("arm.L", "spine", (0.3, 0, 0.68), (0.36, 0, 0.36)),
    ("arm.R", "spine", (-0.3, 0, 0.68), (-0.36, 0, 0.36)),
    ("leg.L", "hips", (0.13, 0, 0.32), (0.13, 0, 0.0)),
    ("leg.R", "hips", (-0.13, 0, 0.32), (-0.13, 0, 0.0)),
]
BONE_NAMES = [b[0] for b in BONES]

M = cp.get_material


def mats():
    return {
        "gb_brown": M("gb_brown", "#B8692A"),
        "gb_icing": M("gb_icing", "#FFF6E0"),
        "gb_red": M("gb_red", "#E63946"),
        "gb_green": M("gb_green", "#2BB673"),
        "gb_blue": M("gb_blue", "#3A86FF"),
        "dark": M("dark", "#2B1B17"),
        "white": M("snow_white", "#F7FBFF"),
        "orange": M("carrot", "#FF8A1F"),
        "red": M("santa_red", "#D7263D"),
        "green_hat": M("hat_green", "#2A9D4B"),
        "skin": M("skin", "#FFC7A0"),
        "nose": M("nose", "#F28B82"),
        "black": M("black", "#1B1B22"),
        "gold": M("gold", "#FFC933", roughness=0.35),
        "wood": M("twig", "#7A4A24"),
        "grinch": M("grinch_green", "#6BBF3B"),
        "grinch_dark": M("grinch_dark", "#4C9A2A"),
        "grinch_belly": M("grinch_belly", "#B8E27A"),
        "yellow": M("eye_yellow", "#FFE14D"),
        "mouth": M("mouth_red", "#B3202E"),
        "scrooge_coat": M("scrooge_coat", "#3D3556"),
        "scrooge_trim": M("scrooge_trim", "#2A243B"),
        "scrooge_skin": M("scrooge_skin", "#F5D0B5"),
    }


def mirror(builder_fn):
    """Calls builder_fn(side, sx) for left (+X) and right (-X)."""
    builder_fn("L", 1)
    builder_fn("R", -1)


# ---------------------------------------------------------------- character definitions
def build_gingerbread(b, m):
    b.sphere(0.3, (0, 0, 0.52), m["gb_brown"], "spine", scale=(1, 0.75, 1.05))
    b.sphere(0.34, (0, 0, 0.95), m["gb_brown"], "head", scale=(1.05, 0.85, 0.92), seg=10, rings=7)
    b.cyl(0.3, 0.05, (0, 0, 0.76), m["gb_icing"], "spine", scale=(1, 0.8, 1), seg=10)
    for i, (z, mat) in enumerate([(0.64, "gb_red"), (0.52, "gb_green"), (0.4, "gb_blue")]):
        b.sphere(0.05, (0, -0.22, z), m[mat], "spine", rings=4)

    def side(tag, sx):
        bone = f"arm.{tag}"
        b.sphere(0.1, (sx * 0.27, 0, 1.2), m["gb_brown"], "head", rings=4)  # ear
        b.sphere(0.045, (sx * 0.12, -0.27, 1.0), m["dark"], "head", seg=6, rings=4)  # eye
        b.cyl(0.085, 0.3, (sx * 0.34, 0, 0.52), m["gb_brown"], bone, rot=(0, -sx * 0.15, 0), seg=6)
        b.sphere(0.1, (sx * 0.37, 0, 0.35), m["gb_brown"], bone, seg=6, rings=4)
        b.cyl(0.095, 0.05, (sx * 0.365, 0, 0.42), m["gb_icing"], bone, seg=6)
        leg = f"leg.{tag}"
        b.cyl(0.1, 0.3, (sx * 0.13, 0, 0.17), m["gb_brown"], leg, seg=6)
        b.sphere(0.12, (sx * 0.13, -0.05, 0.06), m["gb_brown"], leg, scale=(1, 1.3, 0.7), seg=6, rings=4)
        b.cyl(0.105, 0.04, (sx * 0.13, 0, 0.11), m["gb_icing"], leg, seg=6)

    mirror(side)
    for dx, dz in [(-0.1, 0.0), (-0.05, -0.03), (0, -0.04), (0.05, -0.03), (0.1, 0.0)]:
        b.sphere(0.03, (dx, -0.3, 0.88 + dz), m["gb_icing"], "head", seg=5, rings=3)  # smile


def build_snowman(b, m):
    b.sphere(0.32, (0, 0, 0.34), m["white"], "hips", scale=(1, 1, 0.95), seg=10, rings=7)
    b.sphere(0.26, (0, 0, 0.74), m["white"], "spine", seg=10, rings=7)
    b.sphere(0.2, (0, 0, 1.02), m["white"], "head", seg=10, rings=7)
    b.cyl(0.23, 0.03, (0, 0, 1.18), m["black"], "head", seg=10)  # hat brim
    b.cyl(0.13, 0.22, (0, 0, 1.29), m["black"], "head", seg=10)  # hat crown
    b.cyl(0.135, 0.05, (0, 0, 1.22), m["green_hat"], "head", seg=10)
    b.cone(0.04, 0.0, 0.22, (0, -0.28, 1.0), m["orange"], "head", rot=(math.pi / 2, 0, 0), seg=6)  # nose
    for sx in (1, -1):
        b.sphere(0.035, (sx * 0.075, -0.18, 1.07), m["black"], "head", seg=6, rings=4)
    for i in range(5):
        a = (i - 2) * 0.35
        b.sphere(0.02, (math.sin(a) * 0.09, -0.185, 0.97 - 0.02 * (2 - abs(i - 2)) * -1), m["black"], "head", seg=4, rings=3)
    b.cyl(0.17, 0.07, (0, 0, 0.88), m["red"], "head", scale=(1, 0.9, 1), seg=10)  # scarf
    b.box((0.08, 0.04, 0.24), (0.12, -0.16, 0.76), m["red"], "spine")
    for z in (0.82, 0.72, 0.62):
        dz = z - 0.74
        b.sphere(0.035, (0, -math.sqrt(0.26**2 - dz**2) + 0.005, z), m["black"], "spine", seg=6, rings=4)

    def side(tag, sx):
        bone = f"arm.{tag}"
        b.cyl(0.022, 0.4, (sx * 0.41, 0, 0.67), m["wood"], bone, rot=(0, -sx * 1.0, 0), seg=5)
        b.cyl(0.015, 0.12, (sx * 0.56, 0, 0.62), m["wood"], bone, rot=(0, -sx * 0.4, 0), seg=4)
        leg = f"leg.{tag}"
        b.sphere(0.1, (sx * 0.13, -0.2, 0.07), m["black"], leg, scale=(1, 1.4, 0.7), seg=6, rings=4)

    mirror(side)


def build_santa(b, m):
    b.sphere(0.31, (0, 0, 0.5), m["red"], "spine", scale=(1.05, 0.9, 1.15), seg=10, rings=7)
    b.box((0.09, 0.03, 0.5), (0, -0.27, 0.5), m["white"], "spine")
    b.cyl(0.32, 0.07, (0, 0, 0.45), m["black"], "spine", scale=(1.04, 0.92, 1), seg=10)
    b.box((0.1, 0.03, 0.09), (0, -0.3, 0.45), m["gold"], "spine")
    b.sphere(0.22, (0, 0, 0.93), m["skin"], "head", seg=10, rings=7)
    b.sphere(0.04, (0, -0.2, 0.93), m["nose"], "head", seg=6, rings=4)
    b.sphere(0.21, (0, -0.09, 0.82), m["white"], "head", scale=(1.0, 0.8, 0.85), seg=10, rings=6)  # beard
    b.sphere(0.07, (0.06, -0.19, 0.89), m["white"], "head", seg=6, rings=4)  # moustache
    b.sphere(0.07, (-0.06, -0.19, 0.89), m["white"], "head", seg=6, rings=4)
    b.cone(0.21, 0.0, 0.32, (0, 0.04, 1.22), m["red"], "head", rot=(-0.3, 0, 0), seg=10)
    b.cyl(0.235, 0.08, (0, 0, 1.08), m["white"], "head", seg=10)
    b.sphere(0.07, (0, 0.14, 1.36), m["white"], "head", seg=6, rings=4)
    for sx in (1, -1):
        b.sphere(0.03, (sx * 0.08, -0.19, 0.99), m["black"], "head", seg=6, rings=4)

    def side(tag, sx):
        bone = f"arm.{tag}"
        b.cyl(0.09, 0.3, (sx * 0.34, 0, 0.52), m["red"], bone, rot=(0, -sx * 0.15, 0), seg=6)
        b.cyl(0.1, 0.06, (sx * 0.365, 0, 0.4), m["white"], bone, seg=6)
        b.sphere(0.095, (sx * 0.375, 0, 0.33), m["black"], bone, seg=6, rings=4)
        leg = f"leg.{tag}"
        b.cyl(0.11, 0.2, (sx * 0.13, 0, 0.22), m["red"], leg, seg=6)
        b.cyl(0.115, 0.08, (sx * 0.13, 0, 0.12), m["white"], leg, seg=6)
        b.sphere(0.13, (sx * 0.13, -0.05, 0.06), m["black"], leg, scale=(1, 1.35, 0.7), seg=6, rings=4)

    mirror(side)


def build_grumpy(b, m):
    b.sphere(0.27, (0, 0, 0.52), m["grinch"], "spine", scale=(1, 0.85, 1.2), seg=10, rings=7)
    b.sphere(0.2, (0, -0.15, 0.46), m["grinch_belly"], "spine", scale=(1, 0.55, 1.0), seg=8, rings=6)
    b.sphere(0.27, (0, 0, 0.97), m["grinch"], "head", scale=(1, 0.9, 1.1), seg=10, rings=7)
    b.box((0.2, 0.03, 0.06), (0, -0.25, 0.88), m["mouth"], "head")
    for dx in (-0.06, 0.0, 0.06):
        b.box((0.035, 0.03, 0.035), (dx, -0.262, 0.895), m["white"], "head")
    b.cone(0.21, 0.0, 0.32, (0, 0.04, 1.28), m["red"], "head", rot=(-0.4, 0, 0), seg=10)
    b.cyl(0.235, 0.07, (0, 0, 1.17), m["white"], "head", seg=10)
    b.sphere(0.07, (0, 0.17, 1.4), m["white"], "head", seg=6, rings=4)

    def side(tag, sx):
        bone = f"arm.{tag}"
        b.cone(0.06, 0.1, 0.28, (sx * 0.27, 0, 1.08), m["grinch"], "head", rot=(0, sx * 1.2, 0), seg=5)  # ear
        b.sphere(0.065, (sx * 0.1, -0.22, 1.03), m["yellow"], "head", scale=(1, 0.5, 1), seg=6, rings=4)
        b.sphere(0.025, (sx * 0.1, -0.255, 1.03), m["black"], "head", seg=4, rings=3)
        b.box((0.15, 0.03, 0.03), (sx * 0.1, -0.24, 1.12), m["grinch_dark"], "head", rot=(0, -sx * 0.5, 0))
        b.cyl(0.06, 0.34, (sx * 0.33, 0, 0.5), m["grinch"], bone, rot=(0, -sx * 0.1, 0), seg=6)
        b.sphere(0.085, (sx * 0.35, 0, 0.32), m["grinch_dark"], bone, seg=6, rings=4)
        leg = f"leg.{tag}"
        b.cyl(0.07, 0.3, (sx * 0.13, 0, 0.17), m["grinch"], leg, seg=6)
        b.sphere(0.1, (sx * 0.13, -0.06, 0.05), m["grinch_dark"], leg, scale=(1, 1.5, 0.6), seg=6, rings=4)

    mirror(side)


def build_scrooge(b, m):
    # Victorian frock coat torso + flared tailcoat skirt
    b.sphere(0.28, (0, 0, 0.52), m["scrooge_coat"], "spine", scale=(1.0, 0.85, 1.15), seg=10, rings=7)
    b.cone(0.34, 0.29, 0.22, (0, 0.02, 0.33), m["scrooge_coat"], "hips", scale=(1.0, 0.9, 1.0), seg=10)
    b.box((0.1, 0.04, 0.42), (0, -0.23, 0.52), m["scrooge_trim"], "spine")  # lapel panel
    for z in (0.62, 0.5, 0.38):
        b.sphere(0.032, (0, -0.255, z), m["gold"], "spine", seg=5, rings=3)
    # Festive striped scarf
    b.cyl(0.2, 0.08, (0, 0, 0.8), m["red"], "head", scale=(1.0, 0.95, 1.0), seg=10)
    b.box((0.08, 0.04, 0.26), (0.12, -0.2, 0.67), m["red"], "spine", rot=(0.08, 0, -0.1))
    b.box((0.085, 0.045, 0.05), (0.12, -0.21, 0.58), m["gold"], "spine", rot=(0.08, 0, -0.1))
    # Head, face, scowl, mutton-chops, spectacles
    b.sphere(0.22, (0, 0, 0.96), m["scrooge_skin"], "head", seg=10, rings=7)
    b.sphere(0.045, (0, -0.21, 0.95), m["nose"], "head", seg=6, rings=4)
    b.box((0.13, 0.03, 0.028), (0, -0.215, 0.875), m["dark"], "head", rot=(0, 0, 0))  # stern mouth
    b.sphere(0.14, (0, 0.14, 0.97), m["white"], "head", scale=(1.1, 0.7, 0.9), seg=7, rings=5)  # back hair
    # Tall black top hat with gold band + buckle
    b.cyl(0.26, 0.035, (0, 0, 1.15), m["black"], "head", seg=10)
    b.cone(0.145, 0.155, 0.34, (0, 0, 1.33), m["black"], "head", seg=10)
    b.cyl(0.152, 0.055, (0, 0, 1.21), m["gold"], "head", seg=10)
    b.box((0.075, 0.04, 0.07), (0, -0.15, 1.21), m["red"], "head")

    def side(tag, sx):
        bone = f"arm.{tag}"
        # Mutton-chop sideburns
        b.sphere(0.085, (sx * 0.19, -0.04, 0.91), m["white"], "head", scale=(0.8, 1.1, 1.15), seg=6, rings=4)
        # Eyes + bushy furrowed eyebrows + open-frame gold spectacles
        b.sphere(0.055, (sx * 0.08, -0.196, 1.01), m["gold"], "head", scale=(1.0, 0.25, 1.0), seg=8, rings=4)
        b.sphere(0.04, (sx * 0.08, -0.205, 1.01), m["white"], "head", scale=(1.0, 0.25, 1.0), seg=8, rings=4)
        b.sphere(0.022, (sx * 0.08, -0.214, 1.01), m["black"], "head", seg=5, rings=3)
        b.box((0.11, 0.03, 0.03), (sx * 0.085, -0.205, 1.08), m["white"], "head", rot=(0, -sx * 0.42, 0))
        # Coat sleeves + gloves
        b.cyl(0.085, 0.3, (sx * 0.33, 0, 0.52), m["scrooge_coat"], bone, rot=(0, -sx * 0.14, 0), seg=6)
        b.cyl(0.095, 0.05, (sx * 0.36, 0, 0.4), m["scrooge_trim"], bone, seg=6)
        b.sphere(0.09, (sx * 0.37, 0, 0.33), m["black"], bone, seg=6, rings=4)
        # Trousers + dark Victorian boots
        leg = f"leg.{tag}"
        b.cyl(0.095, 0.24, (sx * 0.13, 0, 0.18), m["scrooge_trim"], leg, seg=6)
        b.sphere(0.12, (sx * 0.13, -0.05, 0.06), m["black"], leg, scale=(1, 1.35, 0.7), seg=6, rings=4)

    mirror(side)


CHARACTERS = {
    "gingerbread": build_gingerbread,
    "snowman": build_snowman,
    "santa": build_santa,
    "grumpy": build_grumpy,
    "scrooge": build_scrooge,
}


# ---------------------------------------------------------------- shared animation library
def s(t, phase=0.0, cycles=1):
    return math.sin(2 * math.pi * (t * cycles + phase))


def pose_idle(t, f):
    return {
        "root": {"loc": (0, 0, 0.012 * s(t))},
        "spine": {"rot": (0.03 * s(t, 0.1), 0, 0)},
        "head": {"rot": (0.05 * s(t, 0.25), 0.06 * s(t), 0)},
        "arm.L": {"rot": (0.04 * s(t, 0.3), 0, -0.08 + 0.03 * s(t))},
        "arm.R": {"rot": (-0.04 * s(t, 0.3), 0, 0.08 - 0.03 * s(t))},
    }


def pose_run(t, f):
    swing = 0.95 * s(t)
    return {
        "root": {"loc": (0, 0, 0.07 * abs(s(t, 0, 1)))},
        "hips": {"rot": (0, 0.12 * s(t), 0)},
        "spine": {"rot": (0.2, -0.12 * s(t), 0)},
        "head": {"rot": (-0.12, 0.1 * s(t), 0)},
        "arm.L": {"rot": (0.9 * s(t), 0, -0.1)},
        "arm.R": {"rot": (-0.9 * s(t), 0, 0.1)},
        "leg.L": {"rot": (-swing, 0, 0)},
        "leg.R": {"rot": (swing, 0, 0)},
    }


def pose_jump(t, f):
    k = min(f / 5.0, 1.0)
    return {
        "root": {"loc": (0, 0, 0.05 * k)},
        "spine": {"rot": (0.12 * k, 0, 0)},
        "arm.L": {"rot": (-2.5 * k, 0, -0.35 * k)},
        "arm.R": {"rot": (-2.5 * k, 0, 0.35 * k)},
        "leg.L": {"rot": (-0.7 * k, 0, 0)},
        "leg.R": {"rot": (-0.2 * k, 0, 0)},
    }


def pose_fall(t, f):
    return {
        "spine": {"rot": (0.05, 0, 0.08 * s(t))},
        "arm.L": {"rot": (-2.1 + 0.4 * s(t), 0, -0.9 + 0.3 * s(t, 0.2))},
        "arm.R": {"rot": (-2.1 + 0.4 * s(t, 0.5), 0, 0.9 - 0.3 * s(t, 0.7))},
        "leg.L": {"rot": (-0.5 * s(t), 0, 0)},
        "leg.R": {"rot": (0.5 * s(t), 0, 0)},
        "head": {"rot": (-0.2, 0, 0)},
    }


def pose_push(t, f):
    k = math.sin(min(f / 12.0, 1.0) * math.pi)  # out and back
    return {
        "spine": {"rot": (0.4 * k, 0, 0)},
        "arm.L": {"rot": (-1.55 * k, 0, -0.05)},
        "arm.R": {"rot": (-1.55 * k, 0, 0.05)},
        "leg.L": {"rot": (-0.5 * k, 0, 0)},
        "leg.R": {"rot": (0.4 * k, 0, 0)},
        "root": {"loc": (0, -0.12 * k, 0)},
    }


def pose_knocked(t, f):
    k = min(f / 7.0, 1.0)
    bounce = 0.12 * math.exp(-0.25 * max(f - 7, 0)) * math.sin(0.9 * max(f - 7, 0)) if f > 7 else 0
    return {
        "root": {"rot": (-1.5 * k + bounce, 0, 0), "loc": (0, 0.05 * k, 0.12 * k)},
        "arm.L": {"rot": (0, 0, -1.2 * k)},
        "arm.R": {"rot": (0, 0, 1.2 * k)},
        "leg.L": {"rot": (-0.2 * k, 0, -0.35 * k)},
        "leg.R": {"rot": (-0.2 * k, 0, 0.35 * k)},
        "head": {"rot": (0.25 * k, 0.2 * math.sin(f * 0.4) * k, 0)},
    }


def pose_getup(t, f):
    k = 1.0 - min(f / 12.0, 1.0)
    k = k * k
    return {
        "root": {"rot": (-1.5 * k, 0, 0), "loc": (0, 0.05 * k, 0.12 * k + 0.08 * math.sin(min(f / 12.0, 1.0) * math.pi))},
        "arm.L": {"rot": (-0.5 * k, 0, -1.0 * k)},
        "arm.R": {"rot": (-0.5 * k, 0, 1.0 * k)},
        "spine": {"rot": (0.15 * math.sin(min(f / 12.0, 1.0) * math.pi), 0, 0)},
    }


def pose_celebrate(t, f):
    hop = abs(s(t, 0, 2))
    return {
        "root": {"loc": (0, 0, 0.2 * hop)},
        "spine": {"rot": (0, 0.1 * s(t, 0, 2), 0.06 * s(t))},
        "arm.L": {"rot": (-2.7 + 0.3 * s(t, 0, 2), 0, -0.4 + 0.3 * s(t, 0.25, 2))},
        "arm.R": {"rot": (-2.7 + 0.3 * s(t, 0.5, 2), 0, 0.4 - 0.3 * s(t, 0.25, 2))},
        "leg.L": {"rot": (-0.3 * hop, 0, 0)},
        "leg.R": {"rot": (-0.3 * hop, 0, 0)},
        "head": {"rot": (-0.15, 0.15 * s(t), 0)},
    }


def pose_sad(t, f):
    return {
        "spine": {"rot": (0.22 + 0.03 * s(t), 0, 0.03 * s(t))},
        "head": {"rot": (0.45 + 0.05 * s(t), 0, 0)},
        "arm.L": {"rot": (0.15, 0, -0.05)},
        "arm.R": {"rot": (0.15, 0, 0.05)},
        "root": {"loc": (0, 0, -0.01 * (1 + s(t)))},
    }


def pose_wave(t, f):
    base = pose_idle(t, f)
    base["arm.R"] = {"rot": (0, 0, 2.5 + 0.35 * s(t, 0, 3))}
    base["head"] = {"rot": (0.05 * s(t, 0.25), 0.2 * s(t, 0, 1), 0)}
    return base


# --- seated clips: root drops 0.2 so the hips rest on the sleigh cushion; legs point forward (-Y).
SEAT_DROP = -0.2
SIT_LEG = -1.45


def pose_sit(t, f):
    return {
        "root": {"loc": (0, 0, SEAT_DROP + 0.008 * s(t, 0, 2))},
        "spine": {"rot": (-0.04 + 0.02 * s(t, 0.1), 0, 0.02 * s(t))},
        "head": {"rot": (-0.05 + 0.03 * s(t, 0.25), 0.05 * s(t), 0)},
        "arm.L": {"rot": (-1.0 + 0.06 * s(t, 0, 2), 0, -0.12)},
        "arm.R": {"rot": (-1.0 + 0.06 * s(t, 0.25, 2), 0, 0.12)},
        "leg.L": {"rot": (SIT_LEG, 0, -0.06)},
        "leg.R": {"rot": (SIT_LEG, 0, 0.06)},
    }


def pose_sit_spin(t, f):
    return {
        "root": {"loc": (0, 0, SEAT_DROP + 0.02 * abs(s(t, 0, 2)))},
        "spine": {"rot": (0.1, 0.3 * s(t), 0.25 * s(t, 0.25))},
        "head": {"rot": (0.2, 0.4 * s(t, 0.5), 0.5 * s(t))},
        "arm.L": {"rot": (-1.7 + 0.5 * s(t, 0, 2), 0, -0.7 + 0.3 * s(t, 0.25, 2))},
        "arm.R": {"rot": (-1.7 + 0.5 * s(t, 0.5, 2), 0, 0.7 - 0.3 * s(t, 0.25, 2))},
        "leg.L": {"rot": (SIT_LEG + 0.25 * s(t, 0, 2), 0, -0.25)},
        "leg.R": {"rot": (SIT_LEG + 0.25 * s(t, 0.5, 2), 0, 0.25)},
    }


def pose_sit_cheer(t, f):
    hop = abs(s(t, 0, 2))
    return {
        "root": {"loc": (0, 0, SEAT_DROP + 0.06 * hop)},
        "spine": {"rot": (-0.05, 0.1 * s(t, 0, 2), 0.06 * s(t))},
        "head": {"rot": (-0.18, 0.15 * s(t), 0)},
        "arm.L": {"rot": (-2.7 + 0.3 * s(t, 0, 2), 0, -0.4 + 0.3 * s(t, 0.25, 2))},
        "arm.R": {"rot": (-2.7 + 0.3 * s(t, 0.5, 2), 0, 0.4 - 0.3 * s(t, 0.25, 2))},
        "leg.L": {"rot": (SIT_LEG + 0.2 * s(t, 0, 2), 0, -0.1)},
        "leg.R": {"rot": (SIT_LEG + 0.2 * s(t, 0.5, 2), 0, 0.1)},
    }


CLIP_DEFS = {
    "Idle": (48, pose_idle, 2, True),
    "Run": (18, pose_run, 1, True),
    "Jump": (15, pose_jump, 1, False),
    "Fall": (24, pose_fall, 2, True),
    "Push": (12, pose_push, 1, False),
    "Knocked": (36, pose_knocked, 1, False),
    "GetUp": (15, pose_getup, 1, False),
    "Celebrate": (30, pose_celebrate, 1, True),
    "Sad": (48, pose_sad, 2, True),
    "LobbyWave": (48, pose_wave, 2, True),
    "Sit": (48, pose_sit, 2, True),
    "SitSpin": (24, pose_sit_spin, 1, True),
    "SitCheer": (30, pose_sit_cheer, 1, True),
}


def add_all_clips(rig):
    for name in CLIPS:
        frames, fn, step, loop = CLIP_DEFS[name]
        cp.add_clip(rig, name, frames, fn, step=step, loop=loop)


# ---------------------------------------------------------------- thumbnails
def render_thumbnails(scene, rigs_by_id, out_dir):
    cam_data = bpy.data.cameras.new("CP_ThumbCam")
    cam = bpy.data.objects.new("CP_ThumbCam", cam_data)
    cp.link(scene, cam)
    cam_data.lens = 70
    target = bpy.data.objects.new("CP_ThumbTarget", None)
    cp.link(scene, target)
    target.location = (0, 0, 0.62)
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    scene.camera = cam
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.film_transparent = True
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.frame_set(1)
    for rig, mesh in rigs_by_id.values():
        if rig.animation_data:
            for track in rig.animation_data.nla_tracks:
                track.mute = track.name != "Idle"
            rig.animation_data.action = None
    bpy.context.view_layer.update()
    paths = {}
    for cid, (rig, mesh) in rigs_by_id.items():
        for other_id, (orig, omesh) in rigs_by_id.items():
            hide = other_id != cid
            orig.hide_render = hide
            omesh.hide_render = hide
        loc = rig.location
        cam.location = (loc[0] + 1.35, loc[1] - 3.1, 0.95)
        target.location = (loc[0], loc[1], 0.62)
        path = os.path.join(out_dir, f"{cid}.png")
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths[cid] = path
    for rig, mesh in rigs_by_id.values():
        rig.hide_render = False
        mesh.hide_render = False
        if rig.animation_data:
            for track in rig.animation_data.nla_tracks:
                track.mute = False
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(target, do_unlink=True)
    return paths


# ---------------------------------------------------------------- entry point
def run(thumbnails=True):
    scene = cp.new_scene(SCENE)
    m = mats()
    rigs = {}
    stats = {}
    for index, (cid, fn) in enumerate(CHARACTERS.items()):
        x = index * 1.6
        builder = cp.MeshBuilder(f"Char_{cid}", bones=BONE_NAMES)
        fn(builder, m)
        mesh_obj = builder.build(scene, name=f"Char_{cid}")
        rig = cp.make_armature(scene, f"Rig_{cid}", BONES)
        cp.skin(mesh_obj, rig)
        add_all_clips(rig)
        rig.location = (x, 0, 0)
        rigs[cid] = (rig, mesh_obj)
        mins, maxs = cp.bounds(mesh_obj)
        stats[cid] = {
            "tris": cp.triangle_count(mesh_obj),
            "height": round(maxs[2] - mins[2], 3),
            "width": round(maxs[0] - mins[0], 3),
            "materials": len(mesh_obj.data.materials),
        }
        assert stats[cid]["tris"] <= TRIANGLE_BUDGET, f"{cid} over triangle budget: {stats[cid]['tris']}"

    cp.save_blend(scene, cp.tier_path("development", "characters", "Characters_wip.blend"))

    sizes = {}
    for cid, (rig, mesh_obj) in rigs.items():
        # Export each character at the origin so its GLB is self-contained.
        old = rig.location.copy()
        rig.location = (0, 0, 0)
        sizes[cid] = cp.export_glb(
            scene, [rig, mesh_obj], cp.tier_path("staging", "characters", f"{cid}.glb"), animations=True
        )
        rig.location = old

    thumbs = {}
    if thumbnails:
        thumbs = render_thumbnails(scene, rigs, os.path.dirname(cp.tier_path("staging", "characters", "thumbnails", "x")))
    cp.save_blend(scene, cp.tier_path("staging", "characters", "Characters.blend"))
    cp.report("characters", {"stats": stats, "glb_bytes": sizes, "thumbnails": thumbs})
    return scene
