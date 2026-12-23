"""Builds the Downhill Sleigh assets for Christmas Party (flat-shaded low poly).

Outputs
  development/vehicles/DownhillSled_wip.blend
  staging/vehicles/DownhillSled.blend + downhill_sled.glb
  development/maps/DownhillSleigh_wip.blend
  staging/maps/DownhillSleigh.blend + jump_ramp.glb, slalom_gate.glb, snow_rock.glb

Conventions (.agents/skills/christmas-party-game-assets/SKILL.md):
  * downhill_sled: origin at runner-base centre (z=0 = underside of runners), faces Blender -Y.
    Child empty `Seat` at (0.0, 0.15, 0.42) = glTF (0, 0.42, -0.15) where character feet-origin sits.
  * jump_ramp: 5.5 m wide x 7.0 m long x 1.8 m tall, origin bottom-centre, rises toward -Y (glTF +Z).
  * slalom_gate / snow_rock: origin bottom-centre.
"""
import math

import bpy

import cp_common as cp

M = cp.get_material
PI = math.pi

DOWNHILL_SEAT = (0.0, 0.15, 0.42)
BUDGETS = {
    "downhill_sled": 1500,
    "jump_ramp": 600,
    "slalom_gate": 400,
    "snow_rock": 400,
}


def palette():
    return {
        "red": M("santa_red", "#D7263D"),
        "red_dark": M("cranberry_dark", "#A31A2E"),
        "gold": M("gold", "#FFC933", roughness=0.35),
        "gold_dark": M("gold_dark", "#D99A12", roughness=0.4),
        "white": M("candy_white", "#FFFFFF"),
        "snow": M("snow_white", "#F7FBFF"),
        "ice": M("ice", "#9AD7F5", roughness=0.35),
        "cream": M("marshmallow", "#FFF3E0"),
        "wood": M("trunk", "#6A4325"),
        "wood_light": M("sleigh_wood", "#A8703A"),
        "rock": M("alpine_rock", "#6F7F93", roughness=0.85),
        "rock_dark": M("alpine_rock_dark", "#526073", roughness=0.9),
        "dark": M("dark", "#2B1B17"),
    }


def curve_struts(b, pts, radius, mat, seg=5):
    for i in range(len(pts) - 1):
        b.strut(pts[i], pts[i + 1], radius, mat, seg=seg)
        b.sphere(radius * 1.02, pts[i + 1], mat, seg=5, rings=3)


def build_downhill_sled(scene, m):
    """Wooden & candy-red downhill racing toboggan sled, no reindeer, Seat empty on top."""
    b = cp.MeshBuilder("Prop_downhill_sled")

    # Two curved gold runners (underside at z=0)
    curve = [
        (1.15, 0.14), (0.95, 0.05), (-0.65, 0.05), (-1.02, 0.12),
        (-1.26, 0.34), (-1.32, 0.56), (-1.14, 0.68),
    ]
    for sx in (-1, 1):
        pts = [(sx * 0.48, y, z) for y, z in curve]
        curve_struts(b, pts, 0.05, m["gold"], seg=5)
        b.box((0.1, 1.75, 0.05), (sx * 0.48, 0.05, 0.025), m["gold_dark"])
        for y in (0.72, 0.0, -0.58):
            b.strut((sx * 0.48, y, 0.06), (sx * 0.46, y, 0.28), 0.045, m["wood"], seg=4)

    # Slatted wooden deck
    for slat_x in (-0.42, -0.21, 0.0, 0.21, 0.42):
        b.box((0.18, 2.05, 0.07), (slat_x, 0.04, 0.29), m["wood_light"] if abs(slat_x) > 0.1 else m["wood"])

    # Crossbars under the deck
    for y in (0.75, 0.0, -0.62):
        b.box((1.16, 0.12, 0.08), (0, y, 0.23), m["wood"])

    # Curled cranberry-red toboggan front bumper & side rails
    b.box((1.18, 0.48, 0.09), (0, -1.04, 0.42), m["red"], rot=(0.55, 0, 0))
    b.box((1.22, 0.11, 0.1), (0, -1.2, 0.62), m["gold"])
    for sx in (-1, 1):
        b.box((0.09, 1.85, 0.16), (sx * 0.56, 0.1, 0.37), m["red"])
        b.box((0.07, 1.55, 0.07), (sx * 0.56, 0.12, 0.52), m["gold"])
        for py in (0.78, -0.52):
            b.strut((sx * 0.56, py, 0.36), (sx * 0.56, py, 0.52), 0.035, m["gold_dark"], seg=4)

    # Padded seat cushion (top at z = 0.42, matches DOWNHILL_SEAT)
    b.box((0.88, 1.12, 0.11), (0, 0.12, 0.365), m["cream"])
    b.box((0.92, 0.08, 0.07), (0, -0.44, 0.365), m["red_dark"])
    # Low backrest behind seat (kept low so seated character stays visible from chase camera)
    b.box((0.96, 0.12, 0.32), (0, 0.72, 0.5), m["red"], rot=(-0.18, 0, 0))
    b.box((1.0, 0.14, 0.06), (0, 0.75, 0.66), m["gold"], rot=(-0.18, 0, 0))
    # Rear racing tail fin accent
    b.box((0.1, 0.45, 0.24), (0, 0.96, 0.42), m["red_dark"], rot=(0.25, 0, 0))
    b.sphere(0.075, (0, 1.1, 0.56), m["gold"], seg=6, rings=4)

    obj = b.build(scene, "Prop_downhill_sled")
    seat = bpy.data.objects.new("Seat", None)
    seat.empty_display_type = "ARROWS"
    seat.empty_display_size = 0.3
    seat.location = DOWNHILL_SEAT
    cp.link(scene, seat)
    seat.parent = obj
    return [obj, seat]


def build_jump_ramp(scene, m):
    """5.5 m wide x 7.0 m long x 1.8 m tall ski-jump ramp rising toward -Y (glTF +Z)."""
    b = cp.MeshBuilder("Map_jump_ramp")
    width = 5.5
    length = 7.0
    height = 1.8
    steps = 7
    half_w = width / 2.0

    def h_at(t):
        return height * (0.35 * t + 0.65 * t * t)

    # Smooth solid snow wedge slabs matching the physics curve cleanly
    seg_len = length / steps
    for i in range(steps):
        t0 = i / steps
        t1 = (i + 1) / steps
        h0 = h_at(t0)
        h1 = h_at(t1)
        h_mid = (h0 + h1) / 2.0
        y_mid = length / 2.0 - (i + 0.5) * seg_len
        tilt = math.atan2(h1 - h0, seg_len)
        # Base fill block clamped at z=0
        fill_h = max(0.08, h_mid)
        b.box((width, seg_len + 0.04, fill_h), (0, y_mid, fill_h / 2.0), m["ice"])
        # Smooth angled snow deck surface (tilts upward toward -Y)
        deck_h = 0.14
        b.box((width - 0.08, seg_len + 0.16, deck_h), (0, y_mid, max(deck_h * 0.55, h_mid - deck_h * 0.2)), m["snow"], rot=(-tilt, 0, 0))
        # Candy-striped side rails
        rail_mat = m["red"] if i % 2 == 0 else m["white"]
        for sx in (-1, 1):
            b.box((0.28, seg_len + 0.1, 0.22), (sx * (half_w - 0.12), y_mid, max(0.11, h_mid + 0.06)), rail_mat, rot=(-tilt, 0, 0))

    # Bright gold takeoff lip & chevron bars pointing forward toward -Y
    b.box((width + 0.08, 0.4, 0.14), (0, -length / 2.0 + 0.2, height + 0.04), m["gold"])
    for apex_y in (1.2, -0.5, -2.2):
        t = (length / 2.0 - apex_y) / length
        hz = h_at(t) + 0.1
        b.box((1.5, 0.32, 0.06), (0.5, apex_y + 0.45, hz), m["gold"], rot=(0, 0, PI / 4))
        b.box((1.5, 0.32, 0.06), (-0.5, apex_y + 0.45, hz), m["gold"], rot=(0, 0, -PI / 4))
    return b.build(scene, "Map_jump_ramp")


def build_slalom_gate(scene, m):
    """Candy-striped alpine slalom pole with pennant flag (~2.1 m tall), origin bottom-centre."""
    b = cp.MeshBuilder("Map_slalom_gate")
    b.cone(0.34, 0.28, 0.16, (0, 0, 0.08), m["snow"], seg=8)
    for i in range(6):
        b.cyl(0.08, 0.32, (0, 0, 0.16 + i * 0.32), m["red"] if i % 2 == 0 else m["white"], seg=8)
    b.sphere(0.13, (0, 0, 2.08), m["gold"], seg=6, rings=4)
    # Festive triangular pennant flag
    b.box((0.68, 0.05, 0.42), (0.38, 0, 1.72), m["red"])
    b.box((0.26, 0.06, 0.32), (0.76, 0, 1.72), m["gold"])
    b.box((0.68, 0.065, 0.07), (0.38, 0, 1.72), m["white"])
    return b.build(scene, "Map_slalom_gate")


def build_snow_rock(scene, m):
    """Chunky faceted alpine boulder dusted with snow (~2.2 m wide x 1.5 m tall), origin bottom-centre."""
    b = cp.MeshBuilder("Map_snow_rock")
    b.sphere(0.95, (0, 0, 0.62), m["rock"], scale=(1.15, 0.95, 0.78), seg=7, rings=5)
    b.sphere(0.62, (0.62, 0.25, 0.36), m["rock_dark"], scale=(1.0, 0.9, 0.72), seg=6, rings=4)
    b.sphere(0.48, (-0.6, -0.22, 0.3), m["rock_dark"], scale=(1.0, 0.9, 0.7), seg=6, rings=4)
    b.sphere(0.76, (-0.04, -0.05, 1.06), m["snow"], scale=(1.1, 0.9, 0.42), seg=7, rings=4)
    b.sphere(0.4, (0.62, 0.22, 0.64), m["snow"], scale=(0.95, 0.85, 0.36), seg=6, rings=3)
    return b.build(scene, "Map_snow_rock")


def build_vehicles():
    scene = cp.new_scene("CP_DownhillSled")
    m = palette()
    objs = build_downhill_sled(scene, m)
    cp.save_blend(scene, cp.tier_path("development", "vehicles", "DownhillSled_wip.blend"))
    meshes = [o for o in objs if o.type == "MESH"]
    tris = sum(cp.triangle_count(o) for o in meshes)
    if tris > BUDGETS["downhill_sled"]:
        raise RuntimeError(f"downhill_sled over budget: {tris} > {BUDGETS['downhill_sled']}")
    out_bytes = cp.export_glb(scene, objs, cp.tier_path("staging", "vehicles", "downhill_sled.glb"), animations=False)
    cp.save_blend(scene, cp.tier_path("staging", "vehicles", "DownhillSled.blend"))
    stats = {"downhill_sled": {"tris": tris, "budget": BUDGETS["downhill_sled"], "bytes": out_bytes}}
    cp.report("downhill_sled", stats)
    return scene, stats


def build_map_pieces():
    scene = cp.new_scene("CP_DownhillSleighMap")
    m = palette()
    assets = {
        "jump_ramp": [build_jump_ramp(scene, m)],
        "slalom_gate": [build_slalom_gate(scene, m)],
        "snow_rock": [build_snow_rock(scene, m)],
    }
    budgets = {k: v for k, v in BUDGETS.items() if k in assets}
    stats = cp.finalize_group(scene, "maps", "DownhillSleigh", assets, budgets, spacing=12.0)
    return scene, stats


def run():
    _, v = build_vehicles()
    _, p = build_map_pieces()
    return {"vehicles": v, "map": p}
