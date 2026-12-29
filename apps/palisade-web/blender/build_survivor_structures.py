"""Procedural low-poly Survivor structure kit generator for Palisade.

Builds:
  1. medieval_keep  (3x3 center base citadel, OriginAnchor + ScaleAnchor_Eaves)
  2. wood_gate      (2x1 wooden palisade gate with separate Gate_Door_L / Gate_Door_R hinge leaves)

Can be executed either inside live Blender via the Blender MCP server (`execute_blender_code`)
or headlessly via CLI:
  blender --background --python-exit-code 1 --python apps/palisade-web/blender/build_survivor_structures.py

Outputs:
  - apps/palisade-web/assets/development/structures/medieval_keep.blend
  - apps/palisade-web/assets/development/structures/wood_gate.blend
  - apps/palisade-web/assets/staging/structures/wood_gate.blend
  - apps/palisade-web/assets/staging/structures/wood_gate.glb
"""

from __future__ import annotations

import math
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

REPO_ROOT = (
    Path(__file__).resolve().parents[3]
    if "__file__" in globals()
    else Path("/Users/christiankaseburg/Documents/projects/personal/average.dev")
)
DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/structures"
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/structures"


def hex_to_linear_rgba(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")

    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (
        srgb_to_lin(int(h[0:2], 16) / 255.0),
        srgb_to_lin(int(h[2:4], 16) / 255.0),
        srgb_to_lin(int(h[4:6], 16) / 255.0),
        1.0,
    )


def make_material(
    name: str,
    hex_color: str,
    roughness: float = 0.85,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = hex_to_linear_rgba(hex_color)
    return mat


def reset_scene() -> None:
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


def add_box(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_index: int = 0,
    rot_euler: tuple[float, float, float] | None = None,
) -> list:
    mat = mathutils.Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ mathutils.Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat = mat @ mathutils.Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_index
    return ret["verts"]


def add_cone(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    r1: float,
    r2: float,
    depth: float,
    segments: int = 6,
    mat_index: int = 0,
    rot_euler: tuple[float, float, float] | None = None,
) -> list:
    mat = mathutils.Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ mathutils.Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=depth,
        matrix=mat,
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_index
    return ret["verts"]


def finish_mesh_obj(
    name: str,
    bm: bmesh.types.BMesh,
    materials: list[bpy.types.Material],
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in materials:
        obj.data.materials.append(m)
    return obj


def create_empty(name: str, location: tuple[float, float, float]) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = location
    bpy.context.scene.collection.objects.link(empty)
    return empty


def build_medieval_keep(save: bool = True) -> dict:
    """3x3 Greek/Medieval fortified stone-and-timber keep facing -Y (glTF +Z)."""
    reset_scene()

    limestone = make_material("Keep_Limestone", "#c9bea6", 0.90)
    limestone_dark = make_material("Keep_Limestone_Dark", "#9e927c", 0.92)
    timber = make_material("Keep_Timber", "#6f4a2a", 0.88)
    timber_dark = make_material("Keep_Timber_Dark", "#4f331c", 0.90)
    terracotta = make_material("Keep_Terracotta", "#9e4733", 0.82)
    crimson = make_material("Keep_Crimson", "#8f2d2d", 0.86)
    bronze = make_material("Keep_Bronze", "#d69e2e", 0.42, metallic=0.65)
    iron = make_material("Keep_Iron", "#4a4e54", 0.55, metallic=0.65)
    ember = make_material(
        "Keep_Ember", "#ff7b29", 0.35, emission_hex="#ff6b1a", emission_strength=3.0
    )
    mats = [
        limestone,       # 0
        limestone_dark,  # 1
        timber,          # 2
        timber_dark,     # 3
        terracotta,      # 4
        crimson,         # 5
        bronze,          # 6
        iron,            # 7
        ember,           # 8
    ]

    bm = bmesh.new()

    # 1. Stepped limestone plinth base (2.90m x 2.90m x 0.28m)
    add_box(bm, (0.0, 0.0, 0.10), (2.90, 2.90, 0.20), mat_index=1)
    add_box(bm, (0.0, 0.0, 0.24), (2.72, 2.72, 0.12), mat_index=0)

    # 2. Main stone keep core (2.44m x 2.44m, Z=0.28..2.50)
    add_box(bm, (0.0, 0.0, 1.39), (2.44, 2.44, 2.22), mat_index=0)

    # Subtle stone base banding & mid-course stringer
    add_box(bm, (0.0, 0.0, 0.46), (2.54, 2.54, 0.22), mat_index=1)
    add_box(bm, (0.0, 0.0, 1.32), (2.52, 2.52, 0.10), mat_index=1)

    # 3. Four heavy corner buttresses / pilasters
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            add_box(bm, (sx * 1.18, sy * 1.18, 1.39), (0.44, 0.44, 2.28), mat_index=1)
            add_box(bm, (sx * 1.22, sy * 1.22, 0.42), (0.50, 0.50, 0.44), mat_index=1)
            # Corner parapet cap pillar
            add_box(bm, (sx * 1.20, sy * 1.20, 2.76), (0.52, 0.52, 0.50), mat_index=1)
            add_box(bm, (sx * 1.20, sy * 1.20, 3.04), (0.58, 0.58, 0.10), mat_index=0)

    # 4. Crenellated stone parapet wall at eaves Z=2.50
    add_box(bm, (0.0, 0.0, 2.50), (2.76, 2.76, 0.18), mat_index=1)
    for side_x, side_y, is_x in [
        (0.0, -1.24, True),
        (0.0, 1.24, True),
        (-1.24, 0.0, False),
        (1.24, 0.0, False),
    ]:
        for offset in (-0.60, 0.0, 0.60):
            if is_x:
                add_box(bm, (offset, side_y, 2.74), (0.36, 0.24, 0.34), mat_index=0)
                add_box(bm, (offset, side_y, 2.93), (0.40, 0.28, 0.06), mat_index=1)
            else:
                add_box(bm, (side_x, offset, 2.74), (0.24, 0.36, 0.34), mat_index=0)
                add_box(bm, (side_x, offset, 2.93), (0.28, 0.40, 0.06), mat_index=1)

    # 5. Front arched doorway facing Blender -Y (opening >= 2.15m H clear visual)
    add_box(bm, (0.0, -1.26, 1.18), (1.36, 0.22, 2.02), mat_index=1)
    # Recessed heavy timber double doors
    add_box(bm, (-0.27, -1.33, 1.08), (0.52, 0.10, 1.80), mat_index=2)
    add_box(bm, (0.27, -1.33, 1.08), (0.52, 0.10, 1.80), mat_index=2)
    # Center seam & iron strap bands
    add_box(bm, (0.0, -1.385, 1.08), (0.05, 0.04, 1.80), mat_index=3)
    for bz in (0.55, 1.15, 1.72):
        add_box(bm, (0.0, -1.385, bz), (1.02, 0.03, 0.07), mat_index=7)
    # Timber door frame & arch lintel
    add_box(bm, (-0.60, -1.35, 1.14), (0.16, 0.24, 1.98), mat_index=3)
    add_box(bm, (0.60, -1.35, 1.14), (0.16, 0.24, 1.98), mat_index=3)
    add_box(bm, (0.0, -1.37, 2.15), (1.48, 0.28, 0.20), mat_index=3)
    add_box(bm, (0.0, -1.40, 2.28), (1.58, 0.30, 0.10), mat_index=6)
    # Front stone entry step
    add_box(bm, (0.0, -1.44, 0.11), (1.60, 0.36, 0.22), mat_index=1)

    # Twin flaming bronze braziers flanking entrance
    for sx in (-0.92, 0.92):
        add_box(bm, (sx, -1.40, 0.36), (0.28, 0.28, 0.44), mat_index=1)
        add_cone(bm, (sx, -1.40, 0.68), 0.11, 0.18, 0.22, segments=6, mat_index=6)
        add_cone(bm, (sx, -1.40, 0.88), 0.10, 0.02, 0.24, segments=5, mat_index=8)

    # Flanking Spartan crimson heraldic banners on front wall
    for sx in (-0.92, 0.92):
        add_box(bm, (sx, -1.30, 2.26), (0.44, 0.06, 0.06), mat_index=6)
        add_box(bm, (sx, -1.32, 1.72), (0.36, 0.04, 1.00), mat_index=5)
        add_cone(bm, (sx, -1.32, 1.12), 0.22, 0.02, 0.24, segments=4, mat_index=5, rot_euler=(math.pi, 0.0, math.pi / 4))
        add_box(bm, (sx, -1.345, 1.80), (0.14, 0.02, 0.14), mat_index=6, rot_euler=(0.0, math.pi / 4, 0.0))

    # Side & rear timber framing beams + arrow slits
    for sy in (1.24,):
        add_box(bm, (0.0, sy, 1.48), (0.26, 0.08, 0.72), mat_index=3)
    for sx in (-1.24, 1.24):
        add_box(bm, (sx, 0.0, 1.48), (0.08, 0.26, 0.72), mat_index=3)
        add_box(bm, (sx, -0.55, 1.65), (0.08, 0.14, 0.44), mat_index=3)
        add_box(bm, (sx, 0.55, 1.65), (0.08, 0.14, 0.44), mat_index=3)
    # Rear banner
    add_box(bm, (0.0, 1.28, 2.26), (0.56, 0.06, 0.06), mat_index=6)
    add_box(bm, (0.0, 1.30, 1.68), (0.46, 0.04, 1.06), mat_index=5)

    # 6. Upper Citadel Turret (Z=2.55..3.35) with timber beams & windows
    add_box(bm, (0.0, 0.0, 2.95), (1.68, 1.68, 0.80), mat_index=0)
    for sx in (-0.84, 0.84):
        for sy in (-0.84, 0.84):
            add_box(bm, (sx, sy, 2.95), (0.16, 0.16, 0.84), mat_index=2)
    add_box(bm, (0.0, 0.0, 3.35), (1.84, 1.84, 0.12), mat_index=3)
    # Upper glowing arched windows
    for wx, wy, is_x in [
        (0.0, -0.85, True),
        (0.0, 0.85, True),
        (-0.85, 0.0, False),
        (0.85, 0.0, False),
    ]:
        if is_x:
            add_box(bm, (wx, wy, 2.98), (0.28, 0.06, 0.42), mat_index=8)
            add_box(bm, (wx, wy, 3.20), (0.36, 0.09, 0.08), mat_index=3)
        else:
            add_box(bm, (wx, wy, 2.98), (0.06, 0.28, 0.42), mat_index=8)
            add_box(bm, (wx, wy, 3.20), (0.09, 0.36, 0.08), mat_index=3)

    # 7. Terracotta hipped pyramid roof (Z=3.35..4.20) + bronze finial spire (to ~4.45m)
    add_cone(
        bm,
        (0.0, 0.0, 3.80),
        1.52,
        0.18,
        0.90,
        segments=4,
        mat_index=4,
        rot_euler=(0.0, 0.0, math.pi / 4),
    )
    add_cone(
        bm,
        (0.0, 0.0, 3.42),
        1.64,
        1.48,
        0.14,
        segments=4,
        mat_index=4,
        rot_euler=(0.0, 0.0, math.pi / 4),
    )
    # Bronze finial & crimson pennant
    add_cone(bm, (0.0, 0.0, 4.30), 0.14, 0.03, 0.30, segments=6, mat_index=6)
    add_box(bm, (0.0, 0.0, 4.42), (0.06, 0.06, 0.14), mat_index=6)

    obj = finish_mesh_obj("medieval_keep", bm, mats)

    # Ground bottom strictly at Z = 0
    bpy.context.view_layer.update()
    zs = [(obj.matrix_world @ v.co).z for v in obj.data.vertices]
    min_z = min(zs)
    obj.location.z -= min_z
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Add canonical anchors for stage-assets.py uniform_by_anchor
    create_empty("ScaleAnchor_Eaves", (0.0, 0.0, 2.50))
    create_empty("OriginAnchor", (0.0, 0.0, 0.0))

    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    zs = [(obj.matrix_world @ v.co).z for v in obj.data.vertices]
    xs = [(obj.matrix_world @ v.co).x for v in obj.data.vertices]
    ys = [(obj.matrix_world @ v.co).y for v in obj.data.vertices]
    info = {
        "name": "medieval_keep",
        "tris": tris,
        "dims": (round(max(xs) - min(xs), 3), round(max(ys) - min(ys), 3), round(max(zs) - min(zs), 3)),
    }

    if save:
        DEV_DIR.mkdir(parents=True, exist_ok=True)
        dev_blend = DEV_DIR / "medieval_keep.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(dev_blend), compress=True)
        print(f"[BUILD] Saved {dev_blend} | {info}")

    return info


def build_wood_gate(save: bool = True) -> dict:
    """2x1 wooden palisade gate matching wood_wall & wood_tower.
    Preserves separate Gate_Frame, Gate_Door_L (hinge at x=-0.77), and Gate_Door_R (hinge at x=+0.77)
    so runtime Three.js smoothly animates opening/closing doors.
    """
    reset_scene()

    wood = make_material("Gate_Wood", "#6f4a2a", 0.88)
    wood_dark = make_material("Gate_Wood_Dark", "#4f331c", 0.90)
    iron = make_material("Gate_Iron", "#4a4e54", 0.52, metallic=0.68)
    stone = make_material("Gate_Stone", "#8d8578", 0.92)
    crimson = make_material("Gate_Banner", "#8f2d2d", 0.86)
    bronze = make_material("Gate_Bronze", "#d69e2e", 0.42, metallic=0.65)
    mats = [wood, wood_dark, iron, stone, crimson, bronze]

    # --- 1. Gate_Frame (outer edges flush at X = ±1.00m for wood_wall x_ends connection) ---
    bm_frame = bmesh.new()

    for sx in (-1.0, 1.0):
        # Stone footing collar
        add_box(bm_frame, (sx * 0.885, 0.0, 0.12), (0.26, 0.44, 0.24), mat_index=3)
        # Main heavy vertical gatepost
        add_box(bm_frame, (sx * 0.885, 0.0, 1.18), (0.23, 0.34, 2.12), mat_index=1)
        # Tapered palisade stake cap
        add_cone(
            bm_frame,
            (sx * 0.885, 0.0, 2.34),
            0.13,
            0.03,
            0.22,
            segments=4,
            mat_index=0,
            rot_euler=(0.0, 0.0, math.pi / 4),
        )
        # Outer wall-junction flange stakes touching exactly X = ±1.00m
        add_box(bm_frame, (sx * 0.96, 0.0, 0.95), (0.08, 0.30, 1.90), mat_index=0)
        # Iron reinforcement bands on posts
        for bz in (0.48, 1.12, 1.80):
            add_box(bm_frame, (sx * 0.885, 0.0, bz), (0.25, 0.36, 0.07), mat_index=2)
        # Angled knee braces supporting overhead lintel
        add_box(
            bm_frame,
            (sx * 0.67, 0.0, 1.96),
            (0.32, 0.18, 0.11),
            mat_index=1,
            rot_euler=(0.0, sx * 0.65, 0.0),
        )

    # Overhead horizontal timber lintel (leaves Z=0..2.08m clear doorway)
    add_box(bm_frame, (0.0, 0.0, 2.20), (1.96, 0.36, 0.24), mat_index=1)
    add_box(bm_frame, (0.0, 0.0, 2.33), (2.00, 0.40, 0.07), mat_index=0)

    # Top palisade crown spikes along lintel
    for i in range(9):
        px = -0.80 + i * 0.20
        add_cone(bm_frame, (px, 0.0, 2.42), 0.055, 0.015, 0.16, segments=4, mat_index=0)

    # Center bronze crest & small crimson banner on front (-Y) and back (+Y)
    for sy in (-0.20, 0.20):
        add_box(bm_frame, (0.0, sy, 2.20), (0.30, 0.04, 0.22), mat_index=4)
        add_box(bm_frame, (0.0, sy * 1.12, 2.20), (0.11, 0.03, 0.11), mat_index=5, rot_euler=(0.0, math.pi / 4, 0.0))

    frame_obj = finish_mesh_obj("Gate_Frame", bm_frame, mats)

    # --- 2. Gate_Door_L (hinge pivot strictly at (-0.77, 0, 0), leaf extends +X -> 0..+0.76) ---
    bm_l = bmesh.new()
    plank_count = 4
    plank_w = 0.76 / plank_count
    for i in range(plank_count):
        px = (i + 0.5) * plank_w
        height = 1.98 + (0.06 if i in (2, 3) else 0.0)
        add_box(bm_l, (px, 0.0, height * 0.5 + 0.03), (plank_w - 0.012, 0.12, height), mat_index=0)
    # Crossbars & diagonal brace
    add_box(bm_l, (0.38, 0.0, 0.46), (0.74, 0.16, 0.11), mat_index=1)
    add_box(bm_l, (0.38, 0.0, 1.54), (0.74, 0.16, 0.11), mat_index=1)
    add_box(bm_l, (0.38, 0.0, 1.00), (0.94, 0.15, 0.09), mat_index=1, rot_euler=(0.0, 0.92, 0.0))
    # Iron hinge straps (both faces) & pull ring near center edge
    for bz in (0.46, 1.54):
        add_box(bm_l, (0.28, 0.0, bz), (0.58, 0.18, 0.06), mat_index=2)
    add_box(bm_l, (0.64, -0.10, 1.00), (0.07, 0.05, 0.18), mat_index=2)
    add_box(bm_l, (0.64, 0.10, 1.00), (0.07, 0.05, 0.18), mat_index=2)

    door_l = finish_mesh_obj("Gate_Door_L", bm_l, mats)
    door_l.parent = frame_obj
    door_l.location = (-0.77, 0.0, 0.0)

    # --- 3. Gate_Door_R (hinge pivot strictly at (+0.77, 0, 0), leaf extends -X -> 0..-0.76) ---
    bm_r = bmesh.new()
    for i in range(plank_count):
        px = -(i + 0.5) * plank_w
        height = 1.98 + (0.06 if i in (2, 3) else 0.0)
        add_box(bm_r, (px, 0.0, height * 0.5 + 0.03), (plank_w - 0.012, 0.12, height), mat_index=0)
    add_box(bm_r, (-0.38, 0.0, 0.46), (0.74, 0.16, 0.11), mat_index=1)
    add_box(bm_r, (-0.38, 0.0, 1.54), (0.74, 0.16, 0.11), mat_index=1)
    add_box(bm_r, (-0.38, 0.0, 1.00), (0.94, 0.15, 0.09), mat_index=1, rot_euler=(0.0, -0.92, 0.0))
    for bz in (0.46, 1.54):
        add_box(bm_r, (-0.28, 0.0, bz), (0.58, 0.18, 0.06), mat_index=2)
    add_box(bm_r, (-0.64, -0.10, 1.00), (0.07, 0.05, 0.18), mat_index=2)
    add_box(bm_r, (-0.64, 0.10, 1.00), (0.07, 0.05, 0.18), mat_index=2)

    door_r = finish_mesh_obj("Gate_Door_R", bm_r, mats)
    door_r.parent = frame_obj
    door_r.location = (0.77, 0.0, 0.0)

    bpy.context.view_layer.update()
    all_objs = [frame_obj, door_l, door_r]
    tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in all_objs)
    info = {
        "name": "wood_gate",
        "tris": tris,
        "parts": [o.name for o in all_objs],
    }

    if save:
        DEV_DIR.mkdir(parents=True, exist_ok=True)
        STAGING_DIR.mkdir(parents=True, exist_ok=True)
        dev_blend = DEV_DIR / "wood_gate.blend"
        stage_blend = STAGING_DIR / "wood_gate.blend"
        stage_glb = STAGING_DIR / "wood_gate.glb"
        bpy.ops.wm.save_as_mainfile(filepath=str(dev_blend), compress=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(stage_blend), compress=True)

        bpy.ops.object.select_all(action="DESELECT")
        for o in all_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = frame_obj
        valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
        kwargs = {
            "filepath": str(stage_glb),
            "export_format": "GLB",
            "use_selection": True,
            "export_animations": False,
            "export_yup": True,
            "export_apply": False,
            "export_cameras": False,
            "export_lights": False,
        }
        bpy.ops.export_scene.gltf(**{k: v for k, v in kwargs.items() if k in valid_props})
        info["glbBytes"] = stage_glb.stat().st_size
        print(f"[BUILD] Saved {stage_glb} | {info}")

    return info


if __name__ == "__main__":
    build_medieval_keep(save=True)
    build_wood_gate(save=True)
