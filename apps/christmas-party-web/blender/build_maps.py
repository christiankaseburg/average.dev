"""Builds the two minigame maps' GLB pieces.

  Frosty Tiles  -> frosty_tile, frosty_lake, frosty_decor      (FrostyTiles.blend)
  Candy Cane Dash -> sweeper, sliding_present, bumper_snowman, start_arch, finish_arch (CandyCaneDash.blend)

Gameplay geometry comes from the shared layout lib (libs/christmas-party-shared/src/layouts), so the
sizes below mirror those constants. Origin conventions are documented per asset.
"""
import math
import random

import cp_common as cp

M = cp.get_material


def palette():
    return {
        "ice": M("ice", "#9AD7F5", roughness=0.35),
        "ice_light": M("ice_light", "#D6F1FF", roughness=0.3),
        "ribbon": M("ribbon_red", "#E63946"),
        "ribbon_gold": M("ribbon_gold", "#FFC933", roughness=0.35),
        "cocoa": M("cocoa", "#6B3F2A", roughness=0.4),
        "marsh": M("marshmallow", "#FFF3E0"),
        "snow": M("snow_white", "#F7FBFF"),
        "snow_shade": M("snow_shade", "#DCEBFA"),
        "pine": M("pine", "#1F7A45"),
        "pine_light": M("pine_light", "#2FA05A"),
        "trunk": M("trunk", "#6A4325"),
        "red": M("santa_red", "#D7263D"),
        "white": M("candy_white", "#FFFFFF"),
        "green": M("present_green", "#2A9D4B"),
        "blue": M("present_blue", "#3A86FF"),
        "gold": M("gold", "#FFC933", roughness=0.35),
        "black": M("black", "#1B1B22"),
        "orange": M("carrot", "#FF8A1F"),
        "dark": M("dark", "#2B1B17"),
        "pink": M("candy_pink", "#FF7EB6"),
    }


def striped(b, a, z_range_fn, mat_a, mat_b, count, radius, depth_total, axis="z", base=(0, 0, 0), seg=8):
    """Candy-cane striping: alternating cylinder rings along an axis."""
    step = depth_total / count
    for i in range(count):
        mat = mat_a if i % 2 == 0 else mat_b
        off = -depth_total / 2 + step * (i + 0.5)
        if axis == "z":
            b.cyl(radius, step, (base[0], base[1], base[2] + depth_total / 2 + off), mat, seg=seg)
        else:
            b.cyl(radius, step, (base[0], base[1] + off, base[2]), mat, rot=(math.pi / 2, 0, 0), seg=seg)


# --------------------------------------------------------------------------- Frosty Tiles
def build_tile(scene, m):
    b = cp.MeshBuilder("Map_frosty_tile")
    # Origin: centre of the top face (top at z=0). Body 1.9 x 1.9 x 0.5.
    b.box((1.9, 1.9, 0.5), (0, 0, -0.25), m["ice"])
    b.box((1.8, 1.8, 0.04), (0, 0, -0.01), m["ice_light"])  # top at +0.01: avoids z-fighting with the body top
    b.box((0.24, 1.94, 0.52), (0, 0, -0.25), m["ribbon"])
    b.box((1.94, 0.24, 0.52), (0, 0, -0.25), m["ribbon"])
    b.box((0.24, 1.8, 0.05), (0, 0, 0.0), m["ribbon"])
    b.box((1.8, 0.24, 0.05), (0, 0, 0.0), m["ribbon"])
    for sx in (-1, 1):
        b.sphere(0.2, (sx * 0.17, 0, 0.12), m["ribbon"], scale=(1, 0.55, 0.5), rot=(0, -sx * 0.5, 0), seg=8, rings=5)
    b.sphere(0.09, (0, 0, 0.1), m["ribbon_gold"] if "ribbon_gold" in m else m["gold"], seg=6, rings=4)
    return b.build(scene, "Map_frosty_tile")


def build_lake(scene, m):
    # Origin at the cocoa surface centre (y=0 in glTF); placed at world y=-3 by the client.
    b = cp.MeshBuilder("Map_frosty_lake")
    b.cyl(24.0, 0.3, (0, 0, -0.15), m["cocoa"], seg=28)
    rng = random.Random(7)
    for _ in range(22):
        ang = rng.uniform(0, math.tau)
        rad = rng.uniform(2.0, 12.0)
        b.cyl(rng.uniform(0.18, 0.3), 0.18, (math.cos(ang) * rad, math.sin(ang) * rad, 0.04), m["marsh"], seg=7)
    return b.build(scene, "Map_frosty_lake")


def tree(b, m, x, y, z, s=1.0):
    b.cyl(0.18 * s, 0.5 * s, (x, y, z + 0.25 * s), m["trunk"], seg=6)
    b.cone(1.0 * s, 0.2 * s, 1.3 * s, (x, y, z + 1.1 * s), m["pine"], seg=8)
    b.cone(0.78 * s, 0.15 * s, 1.1 * s, (x, y, z + 1.85 * s), m["pine_light"], seg=8)
    b.cone(0.55 * s, 0.0, 1.0 * s, (x, y, z + 2.5 * s), m["pine"], seg=8)
    b.sphere(0.16 * s, (x, y, z + 3.05 * s), m["gold"], seg=6, rings=4)


def build_decor(scene, m):
    """A snowy bank ringing the cocoa lake with trees, presents and candy canes. Origin at lake level."""
    b = cp.MeshBuilder("Map_frosty_decor")
    rng = random.Random(11)
    count = 22
    radius = 17.0
    for i in range(count):
        ang = i / count * math.tau
        x, y = math.cos(ang) * radius, math.sin(ang) * radius
        b.sphere(3.4, (x, y, -0.3), m["snow"] if i % 2 == 0 else m["snow_shade"], scale=(1, 1, 0.5), seg=8, rings=5)
    for i in range(10):
        ang = (i + 0.5) / 10 * math.tau
        r = radius + rng.uniform(-1.0, 1.0)
        tree(b, m, math.cos(ang) * r, math.sin(ang) * r, 1.0, s=rng.uniform(1.2, 1.7))
    for i in range(8):
        ang = (i + 0.25) / 8 * math.tau + 0.2
        r = radius - 2.6
        px, py = math.cos(ang) * r, math.sin(ang) * r
        color = [m["red"], m["blue"], m["green"], m["pink"]][i % 4]
        size = rng.uniform(0.8, 1.3)
        b.box((size, size, size), (px, py, 0.9 + size / 2 - 0.4), color, rot=(0, 0, ang))
        b.box((size + 0.04, 0.16, size + 0.04), (px, py, 0.9 + size / 2 - 0.4), m["gold"], rot=(0, 0, ang))
    return b.build(scene, "Map_frosty_decor")


# --------------------------------------------------------------------------- Candy Cane Dash
def build_sweeper(scene, m):
    # Origin at the base of the pivot post. Arm runs along Blender Y (glTF Z); balls at +-4.2, centre z=0.6.
    b = cp.MeshBuilder("Map_sweeper")
    b.cyl(0.62, 0.14, (0, 0, 0.07), m["white"], seg=12)
    for i in range(4):
        b.cyl(0.24, 0.3, (0, 0, 0.14 + 0.15 + i * 0.3), m["red"] if i % 2 == 0 else m["white"], seg=8)
    b.sphere(0.26, (0, 0, 1.4), m["gold"], seg=8, rings=5)
    for i in range(14):
        y = -4.2 + 0.3 + i * 0.6
        b.cyl(0.085, 0.6, (0, y, 0.6), m["red"] if i % 2 == 0 else m["white"], rot=(math.pi / 2, 0, 0), seg=6)
    for sy in (-1, 1):
        b.sphere(0.55, (0, sy * 4.2, 0.6), m["red"], seg=10, rings=7)
        b.cyl(0.552, 0.12, (0, sy * 4.2, 0.6), m["gold"], seg=10)
        b.cyl(0.14, 0.14, (0, sy * 4.2, 1.17), m["gold"], seg=6)
    return b.build(scene, "Map_sweeper")


def bow(b, m, loc, size=1.0, mat="ribbon"):
    x, y, z = loc
    for sx in (-1, 1):
        b.sphere(0.24 * size, (x + sx * 0.2 * size, y, z), m[mat], scale=(1, 0.6, 0.55), rot=(0, -sx * 0.5, 0), seg=8, rings=5)
    b.sphere(0.1 * size, (x, y, z - 0.01), m["gold"], seg=6, rings=4)


def build_present(scene, m):
    # 2.6 (x) x 1.2 (blender y / glTF z) x 1.0 high; origin bottom-centre.
    b = cp.MeshBuilder("Map_sliding_present")
    b.box((2.6, 1.2, 1.0), (0, 0, 0.5), m["green"])
    b.box((0.3, 1.24, 1.04), (0, 0, 0.5), m["ribbon"])
    b.box((2.64, 0.3, 1.04), (0, 0, 0.5), m["ribbon"])
    bow(b, m, (0, 0, 1.12), 1.2)
    return b.build(scene, "Map_sliding_present")


def build_bumper(scene, m):
    # Fat snowman, base radius ~0.85 (collider 0.9), height ~1.9. Origin bottom-centre.
    b = cp.MeshBuilder("Map_bumper_snowman")
    b.sphere(0.85, (0, 0, 0.6), m["snow"], scale=(1, 1, 0.72), seg=12, rings=8)
    b.sphere(0.55, (0, 0, 1.25), m["snow"], seg=10, rings=7)
    b.sphere(0.42, (0, 0, 1.75), m["snow"], seg=10, rings=7)
    b.cyl(0.46, 0.14, (0, 0, 1.42), m["red"], scale=(1, 1, 1), seg=10)
    b.cone(0.07, 0.0, 0.36, (0, -0.48, 1.72), m["orange"], rot=(math.pi / 2, 0, 0), seg=6)
    for sx in (-1, 1):
        b.sphere(0.06, (sx * 0.14, -0.37, 1.85), m["black"], seg=6, rings=4)
    for z in (1.3, 1.05, 0.8):
        b.sphere(0.06, (0, -0.5, z), m["black"], seg=6, rings=4)
    b.cyl(0.38, 0.05, (0, 0, 2.12), m["black"], seg=10)
    b.cyl(0.24, 0.34, (0, 0, 2.3), m["black"], seg=10)
    b.cyl(0.245, 0.07, (0, 0, 2.17), m["pine_light"], seg=10)
    return b.build(scene, "Map_bumper_snowman")


def build_arch(scene, m, name, finish):
    # 10.8 m wide gate, spans Blender X, origin bottom-centre. Total height 4.9.
    b = cp.MeshBuilder(name)
    for sx in (-1, 1):
        for i in range(7):
            b.cyl(0.36, 0.6, (sx * 5.2, 0, 0.3 + i * 0.6), m["red"] if i % 2 == 0 else m["white"], seg=8)
        b.sphere(0.46, (sx * 5.2, 0, 4.4), m["gold"], seg=8, rings=5)
    if finish:
        cols = 18
        for c in range(cols):
            for r in range(2):
                dark = (c + r) % 2 == 0
                b.box((0.6, 0.5, 0.35), (-5.4 + 0.3 + c * 0.6, 0, 4.1 + r * 0.35), m["black"] if dark else m["white"])
    else:
        b.box((10.8, 0.5, 0.7), (0, 0, 4.2), m["green"])
        b.box((10.8, 0.52, 0.12), (0, 0, 4.58), m["red"])
        for i in range(17):
            mat = m["red"] if i % 2 == 0 else m["gold"]
            b.cone(0.22, 0.0, 0.5, (-4.8 + i * 0.6, -0.1, 3.75), mat, rot=(math.pi, 0, 0), seg=4)
    return b.build(scene, name)


def run_frosty():
    scene = cp.new_scene("CP_FrostyTiles")
    m = palette()
    tile = build_tile(scene, m)
    lake = build_lake(scene, m)
    decor = build_decor(scene, m)
    assets = {"frosty_tile": [tile], "frosty_lake": [lake], "frosty_decor": [decor]}
    budgets = {"frosty_tile": 700, "frosty_lake": 1500, "frosty_decor": 6500}
    return cp.finalize_group(scene, "maps", "FrostyTiles", assets, budgets, spacing=60.0)


def run_candy():
    scene = cp.new_scene("CP_CandyCaneDash")
    m = palette()
    assets = {
        "sweeper": [build_sweeper(scene, m)],
        "sliding_present": [build_present(scene, m)],
        "bumper_snowman": [build_bumper(scene, m)],
        "start_arch": [build_arch(scene, m, "Map_start_arch", False)],
        "finish_arch": [build_arch(scene, m, "Map_finish_arch", True)],
    }
    budgets = {"sweeper": 1800, "sliding_present": 600, "bumper_snowman": 1400, "start_arch": 1400, "finish_arch": 1800}
    return cp.finalize_group(scene, "maps", "CandyCaneDash", assets, budgets, spacing=14.0)


def run():
    return {"frosty": run_frosty(), "candy": run_candy()}
