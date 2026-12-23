"""Builds the Feast Square edible treat assets for Christmas Party.

Outputs
  development/maps/FeastSquare_wip.blend
  staging/maps/FeastSquare.blend + peppermint.glb, ginger_cookie.glb, marshmallow.glb, cocoa_mug.glb

Conventions (see .agents/skills/christmas-party-game-assets/SKILL.md):
  * 1 unit = 1 metre. Blender Z-up, exported Y-up.
  * Flat-shaded low poly, one Principled material per colour (no textures).
  * Origin at bottom-centre (z = 0 = ground contact).
"""
import math

import cp_common as cp
from build_maps import palette

M = cp.get_material
PI = math.pi

BUDGETS = {
    "peppermint": 350,
    "ginger_cookie": 450,
    "marshmallow": 350,
    "cocoa_mug": 550,
}


def feast_palette():
    m = palette()
    m["gb_brown"] = M("gb_brown", "#B8692A")
    m["icing"] = M("gb_icing", "#FFF6E0")
    m["cream"] = M("whipped_cream", "#FFFDF7")
    m["cocoa_dark"] = M("cocoa_dark", "#4E2A19", roughness=0.35)
    m["wrapper"] = M("candy_wrapper", "#DDF2FF", roughness=0.25)
    return m


def build_peppermint(scene, m):
    """Chunky swirled peppermint candy with twisted wrapper ends, angled to read from overhead."""
    b = cp.MeshBuilder("Map_peppermint")
    tilt = 0.62
    cz = 0.28
    b.cyl(0.38, 0.16, (0, 0, cz), m["white"], rot=(tilt, 0, 0), seg=12)
    b.cyl(0.11, 0.20, (0, 0, cz), m["red"], rot=(tilt, 0, 0), seg=8)
    for i in range(6):
        ang = (i / 6) * math.tau
        dx = math.cos(ang) * 0.21
        dy = math.sin(ang) * 0.21 * math.cos(tilt)
        dz = math.sin(ang) * 0.21 * math.sin(tilt)
        b.box((0.26, 0.115, 0.205), (dx, dy, cz + dz), m["red"], rot=(tilt, 0, ang))
    # Wrapper twists on +-X
    for sx in (-1, 1):
        b.cone(0.22, 0.06, 0.28, (sx * 0.46, 0, cz), m["wrapper"], rot=(0, -sx * PI / 2, 0), seg=6)
        b.cyl(0.07, 0.065, (sx * 0.36, 0, cz), m["red"], rot=(0, PI / 2, 0), seg=6)
    return b.build(scene, "Map_peppermint")


def build_ginger_cookie(scene, m):
    """Cute chunky gingerbread cookie with icing & gumdrop buttons visible from both sides."""
    b = cp.MeshBuilder("Map_ginger_cookie")
    b.box((0.46, 0.18, 0.48), (0, 0, 0.46), m["gb_brown"])
    b.cyl(0.25, 0.19, (0, 0, 0.88), m["gb_brown"], rot=(PI / 2, 0, 0), seg=10)
    for sx in (-1, 1):
        b.cyl(0.105, 0.18, (sx * 0.33, 0, 0.56), m["gb_brown"], rot=(PI / 2, sx * 0.4, 0), seg=6)
        b.cyl(0.115, 0.18, (sx * 0.14, 0, 0.13), m["gb_brown"], rot=(PI / 2, 0, 0), seg=6)
        b.box((0.065, 0.20, 0.14), (sx * 0.36, 0, 0.56), m["icing"])
        b.box((0.18, 0.20, 0.06), (sx * 0.14, 0, 0.11), m["icing"])
    for sy in (-1, 1):
        for sx in (-1, 1):
            b.box((0.065, 0.04, 0.065), (sx * 0.085, sy * 0.105, 0.92), m["black"])
        b.box((0.17, 0.04, 0.045), (0, sy * 0.105, 0.81), m["icing"])
        b.box((0.19, 0.05, 0.08), (0, sy * 0.105, 0.65), m["red"])
        b.sphere(0.065, (0, sy * 0.105, 0.5), m["green"], seg=6, rings=3)
        b.sphere(0.065, (0, sy * 0.105, 0.34), m["red"], seg=6, rings=3)
    return b.build(scene, "Map_ginger_cookie")


def build_marshmallow(scene, m):
    """Plump duo of cocoa-dipped marshmallows with festive holly garnish."""
    b = cp.MeshBuilder("Map_marshmallow")
    b.cyl(0.28, 0.46, (-0.1, 0, 0.27), m["cream"], seg=10)
    b.cyl(0.295, 0.15, (-0.1, 0, 0.44), m["cocoa_dark"], seg=10)
    b.cyl(0.22, 0.34, (0.28, -0.1, 0.21), m["snow"], rot=(0.12, -0.18, 0), seg=8)
    b.cyl(0.235, 0.11, (0.25, -0.11, 0.34), m["cocoa_dark"], rot=(0.12, -0.18, 0), seg=8)
    b.box((0.2, 0.09, 0.04), (-0.2, -0.08, 0.54), m["pine"], rot=(0, 0.25, 0.5))
    b.box((0.2, 0.09, 0.04), (0.02, -0.08, 0.54), m["pine"], rot=(0, -0.25, -0.5))
    b.sphere(0.065, (-0.09, -0.12, 0.56), m["red"], seg=6, rings=3)
    b.sphere(0.055, (-0.03, -0.05, 0.58), m["red"], seg=6, rings=3)
    return b.build(scene, "Map_marshmallow")


def build_cocoa_mug(scene, m):
    """Festive cranberry-red hot cocoa mug with handle, whipped cream, marshmallows & candy cane."""
    b = cp.MeshBuilder("Map_cocoa_mug")
    b.cyl(0.46, 0.72, (0, 0, 0.36), m["red"], seg=10)
    b.cyl(0.49, 0.09, (0, 0, 0.68), m["gold"], seg=10)
    b.cyl(0.44, 0.06, (0, 0, 0.71), m["cocoa_dark"], seg=10)
    # Handle on +X
    b.box((0.24, 0.1, 0.1), (0.54, 0, 0.54), m["gold"])
    b.box((0.1, 0.1, 0.42), (0.64, 0, 0.38), m["red"])
    b.box((0.24, 0.1, 0.1), (0.54, 0, 0.22), m["gold"])
    # Whipped cream swirl
    b.sphere(0.28, (0, 0, 0.76), m["cream"], scale=(1.0, 1.0, 0.7), seg=7, rings=4)
    b.sphere(0.19, (0.08, -0.06, 0.88), m["cream"], scale=(1.0, 1.0, 0.75), seg=6, rings=4)
    b.sphere(0.12, (0.02, -0.02, 0.99), m["cream"], scale=(1.0, 1.0, 0.85), seg=6, rings=3)
    # Mini marshmallows
    b.cyl(0.085, 0.12, (-0.22, -0.18, 0.76), m["snow"], rot=(0.3, 0.2, 0), seg=6)
    b.cyl(0.08, 0.11, (0.22, 0.16, 0.76), m["snow"], rot=(-0.2, 0.3, 0), seg=6)
    # Mini candy cane poking out
    pts = [(-0.16, 0.16, 0.66), (-0.26, 0.24, 0.92), (-0.34, 0.3, 1.12), (-0.22, 0.26, 1.24)]
    for i in range(len(pts) - 1):
        b.strut(pts[i], pts[i + 1], 0.055, m["red"] if i % 2 == 0 else m["white"], seg=6)
    return b.build(scene, "Map_cocoa_mug")


def run():
    scene = cp.new_scene("CP_FeastSquare")
    m = feast_palette()
    assets = {
        "peppermint": [build_peppermint(scene, m)],
        "ginger_cookie": [build_ginger_cookie(scene, m)],
        "marshmallow": [build_marshmallow(scene, m)],
        "cocoa_mug": [build_cocoa_mug(scene, m)],
    }
    return cp.finalize_group(scene, "maps", "FeastSquare", assets, BUDGETS, spacing=3.0)
