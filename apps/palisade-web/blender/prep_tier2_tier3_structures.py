"""Preps Tier 2 (Aegean Maritime) & Tier 3 (Enchanted Wilderness) structures into staging GLBs.

Outputs to apps/palisade-web/assets/staging/structures/:
  - maritime_wall_straight.glb (1.0m W x 2.05m H)
  - maritime_wall_arm.glb      (0.5m W x 2.05m H)
  - maritime_wall_post.glb     (0.48m W x 0.48m D x 2.15m H)
  - enchanted_wall_straight.glb (1.0m W x 2.15m H)
  - enchanted_wall_arm.glb      (0.5m W x 2.15m H)
  - enchanted_wall_post.glb     (0.48m W x 0.48m D x 2.25m H)
  - coastal_watchtower.glb     (~2.95m max W x 5.80m H, isolated Turret_Head ballista)
  - arcane_watchtower.glb      (~2.90m max W x 6.10m H, floating Crystal_Core w/ Arcane_Crystal_Glow)
  - citadel_gate.glb           (2.0m W x 2.70m H x 0.55m D, Gate_Frame + Gate_Door_L/R)
  - arcane_gate.glb            (2.0m W x 2.85m H x 0.55m D, Gate_Frame + Gate_Portal_Energy)

Usage:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/prep_tier2_tier3_structures.py
"""

from __future__ import annotations

import math
from pathlib import Path
import sys

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
from mathutils import Euler, Matrix, Vector  # type: ignore[import-not-found]
import numpy as np  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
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
    roughness: float = 0.80,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    mat.diffuse_color = (*rgba[:3], alpha)
    return mat


def import_single_mesh(glb_path: Path, name: str) -> bpy.types.Object:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh in {glb_path}")
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    enforce_flat_matte(obj)
    return obj


def enforce_flat_matte(obj: bpy.types.Object) -> None:
    for poly in obj.data.polygons:
        poly.use_smooth = False
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        bsdf = next(
            (n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"),
            None,
        )
        if not bsdf:
            continue
        rough_in = bsdf.inputs.get("Roughness")
        if rough_in is not None and not rough_in.is_linked:
            rough_in.default_value = max(float(rough_in.default_value), 0.80)
        elif rough_in is not None and rough_in.is_linked:
            tree = mat.node_tree
            link = rough_in.links[0]
            src = link.from_socket
            tree.links.remove(link)
            mnode = tree.nodes.new("ShaderNodeMath")
            mnode.operation = "MAXIMUM"
            mnode.inputs[1].default_value = 0.80
            tree.links.new(src, mnode.inputs[0])
            tree.links.new(mnode.outputs[0], rough_in)


def get_bounds(obj: bpy.types.Object) -> tuple[Vector, Vector, Vector]:
    bpy.context.view_layer.update()
    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx, mx - mn


def normalize_object(
    obj: bpy.types.Object,
    target_w: float | None = None,
    target_d: float | None = None,
    target_h: float | None = None,
    uniform_max_w: float | None = None,
) -> tuple[float, float, float]:
    mn, mx, sz = get_bounds(obj)
    if target_w is not None and target_d is not None and target_h is not None:
        sx = target_w / max(sz.x, 1e-4)
        sy = target_d / max(sz.y, 1e-4)
        sz_s = target_h / max(sz.z, 1e-4)
        obj.scale = (sx, sy, sz_s)
    elif target_h is not None:
        s = target_h / max(sz.z, 1e-4)
        if uniform_max_w is not None:
            max_xy = max(sz.x, sz.y) * s
            if max_xy > uniform_max_w:
                s = uniform_max_w / max(sz.x, sz.y, 1e-4)
        obj.scale = (s, s, s)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    mn, mx, sz = get_bounds(obj)
    cx = (mn.x + mx.x) * 0.5
    cy = (mn.y + mx.y) * 0.5
    obj.location = (obj.location.x - cx, obj.location.y - cy, obj.location.z - mn.z)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    _, _, sz = get_bounds(obj)
    return (sz.x, sz.y, sz.z)


def export_glb(out_name: str, objs: list[bpy.types.Object]) -> None:
    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    out_path = STAGING_DIR / out_name
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    kwargs = {
        "filepath": str(out_path),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": False,
        "export_yup": True,
        "export_apply": True,
        "export_cameras": False,
        "export_lights": False,
    }
    bpy.ops.export_scene.gltf(**{k: v for k, v in kwargs.items() if k in valid_props})
    tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        for o in objs
        if o.type == "MESH"
    )
    print(f"[EXPORT] {out_name} | tris={tris} | bytes={out_path.stat().st_size}")


def match_stone_to_arcane_tower(obj: bpy.types.Object) -> None:
    """Lifts dark mossy Tier 3 wall/gate stone to match arcane_watchtower limestone while preserving runes, moss & vines."""
    seen: set[int] = set()
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type != "TEX_IMAGE" or not node.image or node.image.size[0] == 0:
                continue
            img = node.image
            if id(img) in seen:
                continue
            seen.add(id(img))
            w, h = img.size[0], img.size[1]
            arr = np.empty(w * h * 4, dtype=np.float32)
            img.pixels.foreach_get(arr)
            rgba = arr.reshape((-1, 4))
            r, g, b = rgba[:, 0], rgba[:, 1], rgba[:, 2]
            mx = np.maximum(np.maximum(r, g), b)
            mn = np.minimum(np.minimum(r, g), b)
            sat = (mx - mn) / np.maximum(mx, 1e-4)

            # Soft stone mask excluding glowing cyan runes, green moss, and dark brown vines
            stone_sat = np.clip((0.34 - sat) / 0.14, 0.0, 1.0)
            is_blue = (b - r) > 0.06
            is_moss = ((g - r) > 0.04) & ((g - b) > 0.04)
            is_vine = ((r - b) > 0.07) & (r < 0.42)
            mask = stone_sat * (~is_blue) * (~is_moss) * (~is_vine)

            r_lift = np.clip(r * 1.92, 0.0, 0.96)
            g_lift = np.clip(g * 1.76, 0.0, 0.96)
            b_lift = np.clip(b * 1.75, 0.0, 0.96)
            rgba[:, 0] = r + (r_lift - r) * mask
            rgba[:, 1] = g + (g_lift - g) * mask
            rgba[:, 2] = b + (b_lift - b) * mask
            img.pixels.foreach_set(arr)
            try:
                img.pack()
            except Exception:
                pass


def add_swallowtail_banner(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    width: float,
    height: float,
    face_axis: str,
    banner_mat_idx: int,
    trim_mat_idx: int,
) -> None:
    """Adds a clean low-poly swallowtail cloth banner mounted flat against a pillar face."""
    cx, cy, cz = center
    hw = width * 0.5
    notch_z = cz - height * 0.78
    bot_z = cz - height
    if face_axis in ("-y", "+y"):
        sign = -1.0 if face_axis == "-y" else 1.0
        # Top gold crossbar rod
        make_box_mesh(bm, (cx, cy + sign * 0.015, cz + 0.02), (width + 0.06, 0.035, 0.04), trim_mat_idx)
        y_f = cy + sign * 0.022
        tl = bm.verts.new((cx - hw, y_f, cz))
        tr = bm.verts.new((cx + hw, y_f, cz))
        br = bm.verts.new((cx + hw, y_f, bot_z))
        nm = bm.verts.new((cx, y_f, notch_z))
        bl = bm.verts.new((cx - hw, y_f, bot_z))
        f1 = bm.faces.new((tl, tr, nm) if sign < 0 else (tr, tl, nm))
        f2 = bm.faces.new((tl, nm, bl) if sign < 0 else (nm, tl, bl))
        f3 = bm.faces.new((tr, br, nm) if sign < 0 else (br, tr, nm))
        for f in (f1, f2, f3):
            f.material_index = banner_mat_idx
    else:
        sign = -1.0 if face_axis == "-x" else 1.0
        make_box_mesh(bm, (cx + sign * 0.015, cy, cz + 0.02), (0.035, width + 0.06, 0.04), trim_mat_idx)
        x_f = cx + sign * 0.022
        tl = bm.verts.new((x_f, cy - hw, cz))
        tr = bm.verts.new((x_f, cy + hw, cz))
        br = bm.verts.new((x_f, cy + hw, bot_z))
        nm = bm.verts.new((x_f, cy, notch_z))
        bl = bm.verts.new((x_f, cy - hw, bot_z))
        f1 = bm.faces.new((tl, nm, tr) if sign < 0 else (tr, nm, tl))
        f2 = bm.faces.new((tl, bl, nm) if sign < 0 else (nm, bl, tl))
        f3 = bm.faces.new((tr, nm, br) if sign < 0 else (br, nm, tr))
        for f in (f1, f2, f3):
            f.material_index = banner_mat_idx


def build_maritime_wall_kit() -> None:
    """Clean modular Tier 2 Aegean Maritime wall kit matching wood_wall snapping; azure banners ONLY on posts."""
    def make_mats():
        return [
            make_material("Maritime_Stone", "#E2DDD1", roughness=0.88),        # 0 whitewashed stone
            make_material("Maritime_Trim", "#CBC3B2", roughness=0.90),         # 1 masonry trim
            make_material("Maritime_Footing", "#7C7A73", roughness=0.94),      # 2 rock base
            make_material("Maritime_Timber", "#6E4B2E", roughness=0.86),       # 3 dark cornice beam
            make_material("Maritime_Bronze", "#B68642", roughness=0.52, metallic=0.65),  # 4 bronze clasp
            make_material("Maritime_Banner_Azure", "#2255A4", roughness=0.84), # 5 azure banner
            make_material("Maritime_Gold", "#C99738", roughness=0.50, metallic=0.60),    # 6 banner trim
        ]

    # Straight (1.00m W x 0.36m D x 2.05m H) — NO banner
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bm = bmesh.new()
    make_box_mesh(bm, (0.0, 0.0, 0.14), (1.00, 0.42, 0.28), 2)          # rock footing
    make_box_mesh(bm, (0.0, 0.0, 0.88), (1.00, 0.34, 1.24), 0)          # whitewashed wall body
    make_box_mesh(bm, (0.0, 0.0, 0.42), (1.00, 0.38, 0.10), 1)          # lower ashlar belt
    make_box_mesh(bm, (0.0, 0.0, 1.54), (1.00, 0.40, 0.12), 3)          # dark timber cornice
    make_box_mesh(bm, (0.0, 0.0, 1.66), (1.00, 0.38, 0.14), 1)          # parapet walkway ledge
    for mx in (-0.25, 0.25):
        make_box_mesh(bm, (mx, 0.0, 1.88), (0.30, 0.36, 0.30), 0)       # stone merlon
        make_box_mesh(bm, (mx, 0.0, 2.025), (0.34, 0.40, 0.05), 1)      # beveled merlon cap
    for bx in (-0.42, 0.0, 0.42):
        make_box_mesh(bm, (bx, -0.205, 1.54), (0.06, 0.03, 0.13), 4)
        make_box_mesh(bm, (bx, 0.205, 1.54), (0.06, 0.03, 0.13), 4)
    straight = create_mesh_object("maritime_wall_straight", bm, make_mats())
    dims = normalize_object(straight, target_w=1.00, target_d=0.44, target_h=2.05)
    print(f"  [maritime_wall_straight.glb] dims={tuple(round(v, 3) for v in dims)}")
    export_glb("maritime_wall_straight.glb", [straight])

    # Arm (0.50m W x 0.36m D x 2.05m H) — NO banner, exact half-bay profile
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bm = bmesh.new()
    make_box_mesh(bm, (0.0, 0.0, 0.14), (0.50, 0.42, 0.28), 2)
    make_box_mesh(bm, (0.0, 0.0, 0.88), (0.50, 0.34, 1.24), 0)
    make_box_mesh(bm, (0.0, 0.0, 0.42), (0.50, 0.38, 0.10), 1)
    make_box_mesh(bm, (0.0, 0.0, 1.54), (0.50, 0.40, 0.12), 3)
    make_box_mesh(bm, (0.0, 0.0, 1.66), (0.50, 0.38, 0.14), 1)
    make_box_mesh(bm, (0.0, 0.0, 1.88), (0.26, 0.36, 0.30), 0)
    make_box_mesh(bm, (0.0, 0.0, 2.025), (0.30, 0.40, 0.05), 1)
    make_box_mesh(bm, (0.0, -0.205, 1.54), (0.06, 0.03, 0.13), 4)
    make_box_mesh(bm, (0.0, 0.205, 1.54), (0.06, 0.03, 0.13), 4)
    arm = create_mesh_object("maritime_wall_arm", bm, make_mats())
    dims = normalize_object(arm, target_w=0.50, target_d=0.44, target_h=2.05)
    print(f"  [maritime_wall_arm.glb] dims={tuple(round(v, 3) for v in dims)}")
    export_glb("maritime_wall_arm.glb", [arm])

    # Post (0.48m W x 0.48m D x 2.15m H) — Corner/end bastion WITH azure banners
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bm = bmesh.new()
    make_box_mesh(bm, (0.0, 0.0, 0.16), (0.48, 0.48, 0.32), 2)          # plinth base
    make_box_mesh(bm, (0.0, 0.0, 1.00), (0.42, 0.42, 1.40), 0)          # bastion column
    make_box_mesh(bm, (0.0, 0.0, 0.44), (0.46, 0.46, 0.12), 1)          # lower stone collar
    make_box_mesh(bm, (0.0, 0.0, 1.66), (0.46, 0.46, 0.14), 3)          # timber band
    make_box_mesh(bm, (0.0, 0.0, 1.90), (0.46, 0.46, 0.34), 0)          # upper turret head
    make_box_mesh(bm, (0.0, 0.0, 2.11), (0.48, 0.48, 0.08), 1)          # capstone
    # Azure swallowtail banners ONLY on the bastion pillars
    add_swallowtail_banner(bm, (0.0, -0.215, 1.56), 0.24, 0.88, "-y", 5, 6)
    add_swallowtail_banner(bm, (0.0, 0.215, 1.56), 0.24, 0.88, "+y", 5, 6)
    add_swallowtail_banner(bm, (-0.215, 0.0, 1.56), 0.24, 0.88, "-x", 5, 6)
    add_swallowtail_banner(bm, (0.215, 0.0, 1.56), 0.24, 0.88, "+x", 5, 6)
    post = create_mesh_object("maritime_wall_post", bm, make_mats())
    dims = normalize_object(post, target_w=0.48, target_d=0.48, target_h=2.15)
    print(f"  [maritime_wall_post.glb] dims={tuple(round(v, 3) for v in dims)}")
    export_glb("maritime_wall_post.glb", [post])


def _build_subdivided_quad(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    width: float,
    height: float,
    face_axis: str,
    nx: int = 4,
    nz: int = 3,
    mat_idx: int = 0,
) -> None:
    """Adds a subdivided flat energy ribbon quad facing along +/-X or +/-Y."""
    cx, cy, cz = center
    hw = width * 0.5
    hh = height * 0.5
    grid = []
    for j in range(nz + 1):
        vf = (j / nz) * 2.0 - 1.0
        row = []
        for i in range(nx + 1):
            uf = (i / nx) * 2.0 - 1.0
            if face_axis in ("-y", "+y"):
                pt = (cx + uf * hw, cy, cz + vf * hh)
            else:
                pt = (cx, cy + uf * hw, cz + vf * hh)
            row.append(bm.verts.new(pt))
        grid.append(row)
    for j in range(nz):
        for i in range(nx):
            v00 = grid[j][i]
            v10 = grid[j][i + 1]
            v11 = grid[j + 1][i + 1]
            v01 = grid[j + 1][i]
            if face_axis in ("-y", "+x"):
                f = bm.faces.new((v00, v10, v11, v01))
            else:
                f = bm.faces.new((v10, v00, v01, v11))
            f.material_index = mat_idx


def _measure_front_back_y(
    obj: bpy.types.Object,
    x_abs_max: float,
    z_min: float,
    z_max: float,
) -> tuple[float, float]:
    """Measures the outermost -Y and +Y rune-face coordinates within a bounding window."""
    ys = [
        v.co.y
        for v in obj.data.vertices
        if abs(v.co.x) <= x_abs_max and z_min <= v.co.z <= z_max
    ]
    if not ys:
        return (-0.18, 0.18)
    return (min(ys), max(ys))


def _prepare_enchanted_raw_wall(name: str, height: float = 2.15) -> bpy.types.Object:
    """Imports enchanted_wall_raw.glb, lifts stone to match arcane_watchtower, and normalizes
    directly to full ground-seated height (no plain grey plinth)."""
    wall = import_single_mesh(DEV_DIR / "enchanted_wall_raw.glb", name)
    match_stone_to_arcane_tower(wall)
    normalize_object(wall, target_w=1.00, target_d=0.44, target_h=height)
    bm = bmesh.new()
    bm.from_mesh(wall.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0025)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(wall.data)
    bm.free()
    for p in wall.data.polygons:
        p.use_smooth = False
    wall.data.update()
    return wall


def _add_enchanted_plinth(obj: bpy.types.Object, width: float, plinth_h: float = 0.67) -> None:
    """Lifts the sculpted Meshy wall by plinth_h and adds a matching stepped sunlit limestone base."""
    obj.location.z += plinth_h
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    mat_base = len(obj.data.materials)
    obj.data.materials.append(make_material("Enchanted_Stone", "#CFC9B8", roughness=0.88))
    obj.data.materials.append(make_material("Enchanted_Trim", "#ADA694", roughness=0.90))
    obj.data.materials.append(make_material("Enchanted_Footing", "#7C7A6B", roughness=0.94))
    obj.data.materials.append(make_material("Enchanted_Moss", "#5E8B3B", roughness=0.92))

    # Stepped ashlar plinth matching arcane_watchtower's footing
    make_box_mesh(bm, (0.0, 0.0, 0.14), (width, 0.44, 0.28), mat_base + 2)
    make_box_mesh(bm, (0.0, 0.0, 0.43), (width, 0.40, 0.30), mat_base)
    make_box_mesh(bm, (0.0, 0.0, 0.625), (width, 0.42, 0.09), mat_base + 1)
    # Subtle moss tufts tucked onto plinth corners
    if width >= 0.9:
        make_box_mesh(bm, (-0.34, -0.19, 0.28), (0.18, 0.09, 0.07), mat_base + 3)
        make_box_mesh(bm, (0.30, 0.19, 0.28), (0.16, 0.09, 0.07), mat_base + 3)
    else:
        make_box_mesh(bm, (0.12, -0.19, 0.28), (0.14, 0.08, 0.07), mat_base + 3)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.update()


def _bisect_wall_x(obj: bpy.types.Object, x_min: float, x_max: float) -> None:
    """Cleanly slices a wall mesh flush at x_min and x_max with crisp end-caps."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    geom_all = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm,
        geom=geom_all,
        plane_co=(x_min, 0.0, 0.0),
        plane_no=(-1.0, 0.0, 0.0),
        clear_outer=True,
    )
    geom_all = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(
        bm,
        geom=geom_all,
        plane_co=(x_max, 0.0, 0.0),
        plane_no=(1.0, 0.0, 0.0),
        clear_outer=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    mn, mx, _ = get_bounds(obj)
    cx = (mn.x + mx.x) * 0.5
    if abs(cx) > 1e-4:
        obj.location.x -= cx
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)


def _add_gnarled_branch(
    bm: bmesh.types.BMesh,
    pts: list[tuple[float, float, float]],
    thickness: float,
    mat_idx: int,
) -> None:
    """Builds a segmented low-poly organic vine/root branch along polyline pts."""
    for i in range(len(pts) - 1):
        a = Vector(pts[i])
        b = Vector(pts[i + 1])
        delta = b - a
        length = delta.length
        if length < 1e-4:
            continue
        mid = (a + b) * 0.5
        t = thickness * (1.0 - 0.18 * (i / max(1, len(pts) - 1)))
        quat = delta.normalized().to_track_quat("Z", "Y")
        mat = (
            Matrix.Translation(mid)
            @ quat.to_matrix().to_4x4()
            @ Matrix.Diagonal((t, t, length * 1.08, 1.0))
        )
        ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
        for v in ret["verts"]:
            for f in v.link_faces:
                f.material_index = mat_idx


def build_enchanted_wall_kit() -> None:
    """Restores rich Meshy sculpted Tier 3 Enchanted wall kit color-matched to arcane_watchtower,
    seated on matching stepped limestone plinths with translucent Wall_Arcane_Glow lightning strips."""
    def make_glow_mat():
        # Subtle translucent blue in base GLB so carved stone runes stay visible when Effects are OFF;
        # replaced at runtime by createArcaneWallLightningMaterial additive electric arcs.
        return make_material(
            "Enchanted_Rune_Glow",
            "#38BDF8",
            roughness=0.18,
            emission_hex="#38BDF8",
            emission_strength=1.5,
            alpha=0.14,
        )

    def make_post_mats():
        # Matched to exact sampled warm sunlit limestone of arcane_watchtower (#E2DBCC),
        # arcane_gate (#DFD7CA), and enchanted_wall (#DBD5C5) — zero cold grey slate.
        return [
            make_material("Enchanted_Stone", "#DCD4C2", roughness=0.88),       # 0 sunlit ancient limestone
            make_material("Enchanted_Trim", "#C5BBA6", roughness=0.90),        # 1 weathered trim stone
            make_material("Enchanted_Footing", "#A69E8A", roughness=0.94),     # 2 warm mossy rock plinth
            make_material("Enchanted_Vine", "#4B3423", roughness=0.92),        # 3 gnarled root bark
            make_material("Enchanted_Moss_Dark", "#4E7831", roughness=0.92),   # 4 deep moss cluster
            make_material("Enchanted_Moss_Light", "#6A9640", roughness=0.90),  # 5 sunlit moss tuft
            make_material("Enchanted_Crystal", "#2B84E8", roughness=0.28, emission_hex="#38BDF8", emission_strength=0.95),  # 6 crystal base
        ]

    # ── Straight (1.00m W x 0.44m D x 2.15m H) — ground-seated sculpted stone ─
    straight = _prepare_enchanted_raw_wall("enchanted_wall_straight", height=2.15)
    _bisect_wall_x(straight, -0.50, 0.50)

    # Measure front/back rune band strictly over sculpted blue runes (normalized 2.15m height)
    y_front, y_back = _measure_front_back_y(straight, 0.28, 0.85, 1.38)
    bm_g = bmesh.new()
    rune_z = 1.12
    _build_subdivided_quad(bm_g, (0.0, y_front - 0.016, rune_z), 0.64, 0.40, "-y", nx=4, nz=2)
    _build_subdivided_quad(bm_g, (0.0, y_back + 0.016, rune_z), 0.64, 0.40, "+y", nx=4, nz=2)
    glow_straight = create_mesh_object("Wall_Arcane_Glow", bm_g, [make_glow_mat()])
    dims_s = get_bounds(straight)[2]
    print(f"  [enchanted_wall_straight.glb] dims={tuple(round(v, 3) for v in dims_s)} y_rune=({round(y_front,3)}, {round(y_back,3)})")
    export_glb("enchanted_wall_straight.glb", [straight, glow_straight])

    # ── Arm (0.50m W x 0.44m D x 2.15m H) — clean single-bay center slice ─────
    arm = _prepare_enchanted_raw_wall("enchanted_wall_arm", height=2.15)
    _bisect_wall_x(arm, -0.25, 0.25)

    ay_front, ay_back = _measure_front_back_y(arm, 0.18, 0.85, 1.38)
    bm_ag = bmesh.new()
    _build_subdivided_quad(bm_ag, (0.0, ay_front - 0.016, rune_z), 0.38, 0.40, "-y", nx=3, nz=2)
    _build_subdivided_quad(bm_ag, (0.0, ay_back + 0.016, rune_z), 0.38, 0.40, "+y", nx=3, nz=2)
    glow_arm = create_mesh_object("Wall_Arcane_Glow", bm_ag, [make_glow_mat()])
    dims_a = get_bounds(arm)[2]
    print(f"  [enchanted_wall_arm.glb] dims={tuple(round(v, 3) for v in dims_a)} y_rune=({round(ay_front,3)}, {round(ay_back,3)})")
    export_glb("enchanted_wall_arm.glb", [arm, glow_arm])

    # ── Post (0.48m W x 0.48m D x 2.25m H) — extracted from arcane_gate pier ──
    # Exact match to arcane_gate's weathered Greek masonry, capital, runes, moss, roots & crystals.
    post = import_single_mesh(DEV_DIR / "arcane_gate_raw.glb", "enchanted_wall_post")
    match_stone_to_arcane_tower(post)
    normalize_object(post, target_w=2.0, target_d=0.55, target_h=2.85)

    bm_p = bmesh.new()
    bm_p.from_mesh(post.data)
    # Remove any geometry outside the right pier (x < 0.435 or z > 2.21)
    geom_all = bm_p.verts[:] + bm_p.edges[:] + bm_p.faces[:]
    bmesh.ops.bisect_plane(
        bm_p,
        geom=geom_all,
        plane_co=(0.435, 0.0, 0.0),
        plane_no=(-1.0, 0.0, 0.0),
        clear_outer=True,
    )
    geom_all = bm_p.verts[:] + bm_p.edges[:] + bm_p.faces[:]
    bmesh.ops.bisect_plane(
        bm_p,
        geom=geom_all,
        plane_co=(0.0, 0.0, 2.21),
        plane_no=(0.0, 0.0, 1.0),
        clear_outer=True,
    )
    # Cap open cut loops on the bisected inner (-X) and top (+Z) planes
    boundary_edges = [e for e in bm_p.edges if e.is_boundary]
    if boundary_edges:
        inner_edges = [e for e in boundary_edges if all(v.co.x <= 0.44 for v in e.verts)]
        top_edges = [e for e in boundary_edges if all(v.co.z >= 2.20 for v in e.verts)]
        for edges_group in (inner_edges, top_edges):
            if edges_group:
                try:
                    bmesh.ops.holes_fill(bm_p, edges=edges_group, sides=0)
                except Exception:
                    pass
    bmesh.ops.remove_doubles(bm_p, verts=bm_p.verts[:], dist=0.0025)
    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces[:])
    bmesh.ops.triangulate(bm_p, faces=bm_p.faces[:])
    bm_p.to_mesh(post.data)
    bm_p.free()
    for p in post.data.polygons:
        p.use_smooth = False
    post.data.update()

    # Add a tucked matching limestone inner backing + capstone strictly inside the pier column bounds
    bm_cap = bmesh.new()
    bm_cap.from_mesh(post.data)
    cap_mat_idx = len(post.data.materials)
    post.data.materials.append(make_material("Enchanted_Stone_Cap", "#D7CFC0", roughness=0.92))
    shaft_pts = [v.co for v in post.data.vertices if 0.50 <= v.co.z <= 1.85]
    if shaft_pts:
        sx_min = min(p.x for p in shaft_pts)
        sx_max = max(p.x for p in shaft_pts)
        sy_min = min(p.y for p in shaft_pts)
        sy_max = max(p.y for p in shaft_pts)
        cx_s = (sx_min + sx_max) * 0.5
        cy_s = (sy_min + sy_max) * 0.5
        sw = sx_max - sx_min
        sd = sy_max - sy_min
        make_box_mesh(bm_cap, (sx_min + 0.04, cy_s, 1.12), (0.04, sd * 0.62, 1.86), cap_mat_idx)
        make_box_mesh(bm_cap, (cx_s, cy_s, 2.18), (sw * 0.72, sd * 0.68, 0.05), cap_mat_idx)
    bmesh.ops.triangulate(bm_cap, faces=bm_cap.faces[:])
    bm_cap.to_mesh(post.data)
    bm_cap.free()
    post.data.update()

    dims_p = normalize_object(post, target_w=0.48, target_d=0.48, target_h=2.25)

    # Measure front/back Y rune face bounds on the normalized pier and place translucent lightning strips
    py_front, py_back = _measure_front_back_y(post, 0.18, 0.65, 1.55)
    bm_pg = bmesh.new()
    _build_subdivided_quad(bm_pg, (0.0, py_front - 0.014, 1.12), 0.11, 0.72, "-y", nx=2, nz=4)
    _build_subdivided_quad(bm_pg, (0.0, py_back + 0.014, 1.12), 0.11, 0.72, "+y", nx=2, nz=4)
    glow_post = create_mesh_object("Wall_Arcane_Glow", bm_pg, [make_glow_mat()])

    print(f"  [enchanted_wall_post.glb] dims={tuple(round(v, 3) for v in dims_p)} y_rune=({round(py_front,3)}, {round(py_back,3)})")
    export_glb("enchanted_wall_post.glb", [post, glow_post])


def make_box_mesh(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_idx: int,
    rot_euler: tuple[float, float, float] | None = None,
) -> None:
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def create_mesh_object(name: str, bm: bmesh.types.BMesh, mats: list[bpy.types.Material]) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    return obj


def build_coastal_watchtower() -> None:
    body = import_single_mesh(DEV_DIR / "coastal_watchtower_raw.glb", "Tower_Body")
    dims = normalize_object(body, target_w=2.68, target_d=2.82, target_h=5.80)
    print(f"  [coastal_watchtower] body dims={tuple(round(v,3) for v in dims)}")

    # Remove 100% of the static baked Meshy ballista:
    #   1) inner deck mount/stock (r < 0.72, 3.36 < z < 4.28)
    #   2) front (-Y) bow arms, torsion caps & upper frame sitting above railing (z > 3.76, y < -0.66)
    #   3) protruding bolt tip & outer bow extending past front railing (y < -1.15, 3.30 < z < 4.30)
    #   4) front-center static railing notch plug (|x| < 0.16, y < -0.98, 3.32 < z < 3.76)
    bm_b = bmesh.new()
    bm_b.from_mesh(body.data)
    del_verts = [
        v for v in bm_b.verts
        if (math.hypot(v.co.x, v.co.y) < 0.72 and 3.36 < v.co.z < 4.28)
        or (v.co.y < -0.58 and abs(v.co.x) < 0.55 and 3.30 < v.co.z < 3.45)
        or (v.co.y < -0.66 and abs(v.co.x) < 0.72 and 3.76 < v.co.z < 4.30)
        or (v.co.y < -1.15 and 3.30 < v.co.z < 4.30)
    ]
    if del_verts:
        bmesh.ops.delete(bm_b, geom=del_verts, context="VERTS")
    bmesh.ops.triangulate(bm_b, faces=bm_b.faces[:])
    bm_b.to_mesh(body.data)
    bm_b.free()
    body.data.update()

    # Single sculpted rotating bronze ballista centered at deck (0, 0, 3.38m)
    bronze = make_material("Ballista_Bronze", "#B68642", roughness=0.52, metallic=0.65)
    wood = make_material("Ballista_Wood", "#6B4A2E", roughness=0.82)
    steel = make_material("Ballista_Steel", "#9AA3AC", roughness=0.48, metallic=0.72)

    bm = bmesh.new()
    make_box_mesh(bm, (0.0, 0.0, 0.14), (0.34, 0.34, 0.28), 0)  # octagonal-feel swivel plinth
    make_box_mesh(bm, (0.0, 0.0, 0.29), (0.40, 0.40, 0.06), 0)  # swivel turntable collar
    make_box_mesh(bm, (0.0, -0.18, 0.38), (0.14, 0.94, 0.11), 1)  # central stock rail
    make_box_mesh(bm, (-0.31, -0.34, 0.40), (0.50, 0.09, 0.10), 1, (0.0, 0.0, 0.20))  # left bow arm
    make_box_mesh(bm, (0.31, -0.34, 0.40), (0.50, 0.09, 0.10), 1, (0.0, 0.0, -0.20))  # right bow arm
    make_box_mesh(bm, (-0.54, -0.28, 0.40), (0.09, 0.12, 0.18), 0)  # left torsion cap
    make_box_mesh(bm, (0.54, -0.28, 0.40), (0.09, 0.12, 0.18), 0)  # right torsion cap
    make_box_mesh(bm, (0.0, -0.62, 0.43), (0.065, 0.50, 0.065), 2)  # loaded bolt shaft
    make_box_mesh(bm, (0.0, -0.89, 0.43), (0.15, 0.18, 0.05), 2)  # spear tip
    turret = create_mesh_object("Turret_Head", bm, [bronze, wood, steel])
    turret.location = (0.0, 0.0, 3.38)
    export_glb("coastal_watchtower.glb", [body, turret])


def build_arcane_watchtower() -> None:
    body = import_single_mesh(DEV_DIR / "arcane_watchtower_raw.glb", "Tower_Body")
    dims = normalize_object(body, target_w=2.76, target_d=2.84, target_h=6.10)
    print(f"  [arcane_watchtower] body dims={tuple(round(v,3) for v in dims)}")

    # Trim vertices above z=5.15 inside narrow radius so floating crystal doesn't double-render
    bm_body = bmesh.new()
    bm_body.from_mesh(body.data)
    to_del = [
        v for v in bm_body.verts
        if v.co.z > 5.15 and math.hypot(v.co.x, v.co.y) < 0.72
    ]
    if to_del:
        bmesh.ops.delete(bm_body, geom=to_del, context="VERTS")
    bmesh.ops.triangulate(bm_body, faces=bm_body.faces[:])
    bm_body.to_mesh(body.data)
    bm_body.free()
    body.data.update()

    # Create faceted levitating Crystal_Core with Arcane_Crystal_Glow material
    crystal_mat = make_material(
        "Arcane_Crystal_Glow",
        "#68E0FF",
        roughness=0.22,
        metallic=0.10,
        emission_hex="#47B9FF",
        emission_strength=3.2,
    )
    bm = bmesh.new()
    top = bm.verts.new((0.0, 0.0, 0.72))
    bot = bm.verts.new((0.0, 0.0, -0.64))
    mid_ring = [
        bm.verts.new((math.cos(i * math.tau / 6.0) * 0.44, math.sin(i * math.tau / 6.0) * 0.44, 0.05))
        for i in range(6)
    ]
    for i in range(6):
        ni = (i + 1) % 6
        bm.faces.new((mid_ring[i], mid_ring[ni], top))
        bm.faces.new((mid_ring[ni], mid_ring[i], bot))
    crystal = create_mesh_object("Crystal_Core", bm, [crystal_mat])
    crystal.location = (0.0, 0.0, 5.42)
    export_glb("arcane_watchtower.glb", [body, crystal])


def build_citadel_gate() -> None:
    frame = import_single_mesh(DEV_DIR / "citadel_gate_raw.glb", "Gate_Frame")
    dims = normalize_object(frame, target_w=2.0, target_d=0.55, target_h=2.70)
    print(f"  [citadel_gate] frame dims={tuple(round(v,3) for v in dims)}")

    # Carve central doorway void so hinged doors open cleanly to walk through
    bm_f = bmesh.new()
    bm_f.from_mesh(frame.data)
    del_verts = [
        v for v in bm_f.verts
        if abs(v.co.x) < 0.62 and v.co.z > 0.02 and v.co.z < 1.88
    ]
    if del_verts:
        bmesh.ops.delete(bm_f, geom=del_verts, context="VERTS")
    bmesh.ops.triangulate(bm_f, faces=bm_f.faces[:])
    bm_f.to_mesh(frame.data)
    bm_f.free()
    frame.data.update()

    timber = make_material("Citadel_Door_Wood", "#6B4E34", roughness=0.84)
    bronze = make_material("Citadel_Door_Bronze", "#B68A45", roughness=0.55, metallic=0.65)

    doors: list[bpy.types.Object] = []
    for side, sx, sign in (("L", -0.76, 1.0), ("R", 0.76, -1.0)):
        bm_d = bmesh.new()
        leaf_w = 0.74
        cx = sign * leaf_w * 0.5
        make_box_mesh(bm_d, (cx, 0.0, 0.96), (leaf_w, 0.14, 1.92), 0)
        make_box_mesh(bm_d, (cx, -0.08, 0.45), (leaf_w * 0.92, 0.06, 0.14), 1)
        make_box_mesh(bm_d, (cx, -0.08, 1.48), (leaf_w * 0.92, 0.06, 0.14), 1)
        make_box_mesh(bm_d, (cx, 0.08, 0.45), (leaf_w * 0.92, 0.06, 0.14), 1)
        make_box_mesh(bm_d, (cx, 0.08, 1.48), (leaf_w * 0.92, 0.06, 0.14), 1)
        door = create_mesh_object(f"Gate_Door_{side}", bm_d, [timber, bronze])
        door.location = (sx, 0.0, 0.0)
        doors.append(door)

    export_glb("citadel_gate.glb", [frame, *doors])


def build_arcane_gate() -> None:
    frame = import_single_mesh(DEV_DIR / "arcane_gate_raw.glb", "Gate_Frame")
    match_stone_to_arcane_tower(frame)
    dims = normalize_object(frame, target_w=2.0, target_d=0.55, target_h=2.85)
    print(f"  [arcane_gate] frame dims={tuple(round(v,3) for v in dims)}")

    # Carve 100% of the static baked purple swirl membrane inside the archway
    # including wide triangles spanning x in [-0.55, +0.55] near y = 0,
    # while leaving both thick stone piers completely solid.
    bm_f = bmesh.new()
    bm_f.from_mesh(frame.data)
    del_verts = [
        v for v in bm_f.verts
        if abs(v.co.x) < 0.43 and abs(v.co.y) < 0.14 and 0.12 < v.co.z < 1.88
    ]
    if del_verts:
        bmesh.ops.delete(bm_f, geom=del_verts, context="VERTS")
    del_faces = [
        f for f in bm_f.faces
        if abs(f.calc_center_median().y) < 0.12
        and 0.14 < f.calc_center_median().z < 1.88
        and min(v.co.x for v in f.verts) < -0.20
        and max(v.co.x for v in f.verts) > 0.20
    ]
    if del_faces:
        bmesh.ops.delete(bm_f, geom=del_faces, context="FACES")
    bmesh.ops.triangulate(bm_f, faces=bm_f.faces[:])
    bm_f.to_mesh(frame.data)
    bm_f.free()
    frame.data.update()

    # Subdivided arched/rectangular portal plane with explicit [0..1] UVs
    portal_mat = make_material(
        "Arcane_Portal_Vortex",
        "#2563EB",
        roughness=0.2,
        emission_hex="#60A5FA",
        emission_strength=1.4,
        alpha=0.80,
    )
    bm_p = bmesh.new()
    uv_p = bm_p.loops.layers.uv.verify()
    nx, nz = 6, 8
    x_min, x_max = -0.45, 0.45
    z_min, z_max = 0.10, 1.92
    verts_grid = []
    for j in range(nz + 1):
        vf = j / nz
        z = z_min + vf * (z_max - z_min)
        row = []
        for i in range(nx + 1):
            uf = i / nx
            x = x_min + uf * (x_max - x_min)
            row.append(bm_p.verts.new((x, 0.0, z)))
        verts_grid.append(row)
    for j in range(nz):
        for i in range(nx):
            v00 = verts_grid[j][i]
            v10 = verts_grid[j][i + 1]
            v11 = verts_grid[j + 1][i + 1]
            v01 = verts_grid[j + 1][i]
            f = bm_p.faces.new((v00, v10, v11, v01))
            u0, u1 = i / nx, (i + 1) / nx
            w0, w1 = j / nz, (j + 1) / nz
            for loop, uv in zip(f.loops, ((u0, w0), (u1, w0), (u1, w1), (u0, w1))):
                loop[uv_p].uv = uv
    portal = create_mesh_object("Gate_Portal_Energy", bm_p, [portal_mat])

    # Slender inner glowing arch border strip hugging both pillars + arch top
    glow_mat = make_material(
        "Arcane_Gate_Glow",
        "#60A5FA",
        roughness=0.2,
        emission_hex="#60A5FA",
        emission_strength=1.35,
        alpha=0.45,
    )
    bm_g = bmesh.new()
    uv_g = bm_g.loops.layers.uv.verify()
    # Ordered arch path: up left pillar -> across rounded top arch -> down right pillar
    inner_pts: list[tuple[float, float]] = []
    outer_pts: list[tuple[float, float]] = []
    for k in range(5):
        z = 0.14 + (k / 4.0) * (1.42 - 0.14)
        inner_pts.append((-0.42, z))
        outer_pts.append((-0.465, z))
    for k in range(1, 10):
        ang = math.pi * (1.0 - k / 10.0)
        inner_pts.append((math.cos(ang) * 0.42, 1.42 + math.sin(ang) * 0.46))
        outer_pts.append((math.cos(ang) * 0.465, 1.42 + math.sin(ang) * 0.505))
    for k in range(5):
        z = 1.42 - (k / 4.0) * (1.42 - 0.14)
        inner_pts.append((0.42, z))
        outer_pts.append((0.465, z))
    n_pts = len(inner_pts)
    for y_face in (-0.16, 0.16):
        ring_in = [bm_g.verts.new((pt[0], y_face, pt[1])) for pt in inner_pts]
        ring_out = [bm_g.verts.new((pt[0], y_face, pt[1])) for pt in outer_pts]
        for k in range(n_pts - 1):
            u0 = k / (n_pts - 1)
            u1 = (k + 1) / (n_pts - 1)
            if y_face < 0:
                f = bm_g.faces.new((ring_in[k], ring_in[k + 1], ring_out[k + 1], ring_out[k]))
                uvs = ((u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0))
            else:
                f = bm_g.faces.new((ring_out[k], ring_out[k + 1], ring_in[k + 1], ring_in[k]))
                uvs = ((u0, 1.0), (u1, 1.0), (u1, 0.0), (u0, 0.0))
            for loop, uv in zip(f.loops, uvs):
                loop[uv_g].uv = uv
    glow_trim = create_mesh_object("Gate_Arcane_Glow", bm_g, [glow_mat])

    export_glb("arcane_gate.glb", [frame, portal, glow_trim])


def main() -> None:
    build_maritime_wall_kit()
    build_enchanted_wall_kit()
    build_coastal_watchtower()
    build_arcane_watchtower()
    build_citadel_gate()
    build_arcane_gate()
    print(f"[ALL DONE] Prepped Tier 2 & Tier 3 structures into {STAGING_DIR}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
