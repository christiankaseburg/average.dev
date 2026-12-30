"""Builds Tower Defense landmarks and modular canyon/lane props into staging GLBs.

Outputs:
  apps/palisade-web/assets/staging/structures/td_sector_citadel.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_spawn_gateway.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_ravine_cliff.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_ravine_corner.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_chasm_barricade.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_torch_brazier.glb
  apps/palisade-web/assets/staging/maps/tower_defense/td_build_socket_marker.glb

Usage:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/build_tower_defense_kit.py
"""

from __future__ import annotations

import math
from pathlib import Path
import sys

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
from mathutils import Euler, Matrix, Vector  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
DEV_TD_DIR = REPO_ROOT / "apps/palisade-web/assets/development/maps/tower_defense"
STAGE_STRUCT_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/structures"
STAGE_MAP_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/maps/tower_defense"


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
    roughness: float = 0.86,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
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
    mat.diffuse_color = rgba
    return mat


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


def import_and_normalize(
    glb_path: Path,
    name: str,
    target_w: float | None = None,
    target_d: float | None = None,
    target_h: float | None = None,
) -> bpy.types.Object:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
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

    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    sz = mx - mn

    if target_w and target_d and target_h:
        obj.scale = (target_w / max(sz.x, 1e-4), target_d / max(sz.y, 1e-4), target_h / max(sz.z, 1e-4))
    elif target_h:
        s = target_h / max(sz.z, 1e-4)
        obj.scale = (s, s, s)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    obj.location = (
        obj.location.x - (mn.x + mx.x) * 0.5,
        obj.location.y - (mn.y + mx.y) * 0.5,
        obj.location.z - mn.z,
    )
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    return obj


def add_box(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_idx: int,
    rot: tuple[float, float, float] | None = None,
) -> None:
    mat = Matrix.Translation(center)
    if rot is not None:
        mat = mat @ Euler(rot, "XYZ").to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def create_obj(name: str, bm: bmesh.types.BMesh, mats: list[bpy.types.Material]) -> bpy.types.Object:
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


def export_glb(out_dir: Path, out_name: str, objs: list[bpy.types.Object]) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / out_name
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


def build_sector_citadel() -> None:
    body = import_and_normalize(
        DEV_TD_DIR / "td_sector_citadel_raw.glb",
        "Citadel_Body",
        target_w=3.0,
        target_d=3.0,
        target_h=4.6,
    )
    # Trim central peak tip slightly so the tinted Beacon_Crystal hovers cleanly
    bm_b = bmesh.new()
    bm_b.from_mesh(body.data)
    to_del = [
        v for v in bm_b.verts
        if v.co.z > 3.9 and math.hypot(v.co.x, v.co.y) < 0.55
    ]
    if to_del:
        bmesh.ops.delete(bm_b, geom=to_del, context="VERTS")
    bmesh.ops.triangulate(bm_b, faces=bm_b.faces[:])
    bm_b.to_mesh(body.data)
    bm_b.free()
    body.data.update()

    beacon_mat = make_material(
        "Citadel_Beacon_Glow",
        "#FFFFFF",
        roughness=0.2,
        metallic=0.08,
        emission_hex="#FFFFFF",
        emission_strength=2.8,
    )
    bm = bmesh.new()
    top = bm.verts.new((0.0, 0.0, 0.68))
    bot = bm.verts.new((0.0, 0.0, -0.52))
    ring = [
        bm.verts.new((math.cos(i * math.tau / 6.0) * 0.42, math.sin(i * math.tau / 6.0) * 0.42, 0.04))
        for i in range(6)
    ]
    for i in range(6):
        ni = (i + 1) % 6
        bm.faces.new((ring[i], ring[ni], top))
        bm.faces.new((ring[ni], ring[i], bot))
    beacon = create_obj("Beacon_Crystal", bm, [beacon_mat])
    beacon.location = (0.0, 0.0, 4.32)
    export_glb(STAGE_STRUCT_DIR, "td_sector_citadel.glb", [body, beacon])


def build_spawn_gateway() -> None:
    frame = import_and_normalize(
        DEV_TD_DIR / "td_spawn_gateway_raw.glb",
        "Gateway_Frame",
        target_w=4.4,
        target_d=1.5,
        target_h=3.8,
    )
    # Remove baked Meshy iron grate triangles inside/spanning the archway opening
    bm_f = bmesh.new()
    bm_f.from_mesh(frame.data)
    del_faces = []
    for f in bm_f.faces:
        fc = f.calc_center_median()
        in_arch_center = (
            0.02 < fc.z < 2.34
            and abs(fc.x) < 1.06
            and ((fc.x / 1.06) ** 2 + (max(0.0, fc.z - 1.28) / 1.06) ** 2) < 1.02
        )
        xs = [v.co.x for v in f.verts]
        zs = [v.co.z for v in f.verts]
        crosses_center_low = min(xs) < -0.1 and max(xs) > 0.1 and min(zs) < 2.08
        if in_arch_center or crosses_center_low:
            del_faces.append(f)
    if del_faces:
        bmesh.ops.delete(bm_f, geom=del_faces, context="FACES")
    loose = [v for v in bm_f.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm_f, geom=loose, context="VERTS")
    bmesh.ops.triangulate(bm_f, faces=bm_f.faces[:])
    bm_f.to_mesh(frame.data)
    bm_f.free()
    frame.data.update()

    # Add clean carved stone inner archway jambs & arch soffit lining for crisp depth
    stone_light = make_material("Gateway_Lining_Stone", "#CFC6B2", roughness=0.90)
    stone_dark = make_material("Gateway_Lining_Shadow", "#A89F8B", roughness=0.92)
    bm_l = bmesh.new()
    add_box(bm_l, (-1.06, 0.0, 0.68), (0.18, 1.36, 1.36), 0)
    add_box(bm_l, (1.06, 0.0, 0.68), (0.18, 1.36, 1.36), 0)
    add_box(bm_l, (-1.08, 0.0, 1.34), (0.28, 1.46, 0.14), 1)
    add_box(bm_l, (1.08, 0.0, 1.34), (0.28, 1.46, 0.14), 1)
    # Recessed stone spandrel wall sealing the tiny gap between arch crown and battlements
    add_box(bm_l, (0.0, 0.0, 2.74), (2.28, 0.86, 0.52), 0)
    add_box(bm_l, (0.0, 0.0, 2.48), (2.28, 0.92, 0.12), 1)
    arch_segs = 10
    for k in range(arch_segs):
        a0 = math.pi * (k / arch_segs)
        a1 = math.pi * ((k + 1) / arch_segs)
        am = (a0 + a1) * 0.5
        cx = math.cos(am) * 1.06
        cz = 1.32 + math.sin(am) * 1.00
        seg_len = math.hypot(
            (math.cos(a1) - math.cos(a0)) * 1.06,
            (math.sin(a1) - math.sin(a0)) * 1.00,
        ) + 0.06
        rot_y = math.atan2(
            (math.sin(a1) - math.sin(a0)) * 1.00,
            (math.cos(a1) - math.cos(a0)) * 1.06,
        )
        add_box(bm_l, (cx, 0.0, cz), (seg_len, 1.34, 0.16), 0 if k % 2 == 0 else 1, (0.0, -rot_y, 0.0))
    lining = create_obj("Gateway_Arch_Lining", bm_l, [stone_light, stone_dark])

    # Join arch lining cleanly into Gateway_Frame
    bpy.ops.object.select_all(action="DESELECT")
    frame.select_set(True)
    lining.select_set(True)
    bpy.context.view_layer.objects.active = frame
    bpy.ops.object.join()
    frame = bpy.context.view_layer.objects.active
    frame.name = "Gateway_Frame"

    # Build Portcullis_Gate with TOP-BAR pivot at z = 2.28m so open animation retracts
    # smoothly upward into the lintel (never poking above battlements or blocking monsters).
    iron = make_material("Portcullis_Iron", "#3C4047", roughness=0.58, metallic=0.68)
    bronze = make_material("Portcullis_Bronze", "#9F7A40", roughness=0.52, metallic=0.62)
    bm = bmesh.new()
    # Top header bar anchored cleanly at local z = -0.04 (world z = 2.24)
    add_box(bm, (0.0, 0.0, -0.04), (2.00, 0.14, 0.12), 1)
    for bx in (-0.88, -0.53, -0.18, 0.18, 0.53, 0.88):
        add_box(bm, (bx, 0.0, -1.08), (0.09, 0.10, 2.08), 0)
        # Bronze spear tooth at bottom tip (world z ≈ 0.04)
        add_box(bm, (bx, 0.0, -2.18), (0.12, 0.11, 0.16), 1)
    for bz in (-0.64, -1.26, -1.86):
        add_box(bm, (0.0, 0.0, bz), (1.96, 0.13, 0.10), 0)
    portcullis = create_obj("Portcullis_Gate", bm, [iron, bronze])
    portcullis.location = (0.0, 0.0, 2.28)
    export_glb(STAGE_MAP_DIR, "td_spawn_gateway.glb", [frame, portcullis])


def build_ravine_cliff() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Warm sunlit tan-ochre earthen canyon wall with bright meadow turf lip
    rock = make_material("Ravine_Rock", "#B89262", roughness=0.92)
    rock_dark = make_material("Ravine_Rock_Dark", "#8C6A42", roughness=0.94)
    moss = make_material("Ravine_Moss", "#7EB84C", roughness=0.88)
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 1.15), (4.0, 2.0, 2.30), 1)
    add_box(bm, (-0.95, 0.06, 1.55), (2.05, 1.82, 2.90), 0, (0.02, 0.04, 0.0))
    add_box(bm, (0.98, -0.05, 1.48), (2.02, 1.86, 2.75), 0, (-0.02, -0.03, 0.0))
    add_box(bm, (0.0, 0.0, 2.95), (4.05, 1.88, 0.50), 2)
    add_box(bm, (-1.2, -0.2, 2.88), (1.35, 1.45, 0.42), 2, (0.0, 0.0, 0.12))
    add_box(bm, (1.15, 0.18, 2.84), (1.40, 1.38, 0.38), 2, (0.0, 0.0, -0.10))
    obj = create_obj("td_ravine_cliff", bm, [rock, rock_dark, moss])
    export_glb(STAGE_MAP_DIR, "td_ravine_cliff.glb", [obj])


def build_ravine_corner() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rock = make_material("Ravine_Rock", "#B89262", roughness=0.92)
    rock_dark = make_material("Ravine_Rock_Dark", "#8C6A42", roughness=0.94)
    moss = make_material("Ravine_Moss", "#7EB84C", roughness=0.88)
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 1.35), (2.4, 2.4, 2.70), 1)
    add_box(bm, (0.0, 0.0, 1.55), (2.05, 2.05, 2.85), 0, (0.03, -0.02, 0.25))
    add_box(bm, (0.0, 0.0, 2.95), (2.25, 2.25, 0.50), 2, (0.0, 0.0, 0.08))
    obj = create_obj("td_ravine_corner", bm, [rock, rock_dark, moss])
    export_glb(STAGE_MAP_DIR, "td_ravine_corner.glb", [obj])


def build_chasm_barricade() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    wood = make_material("Barricade_Wood", "#7A5838", roughness=0.88)
    wood_dark = make_material("Barricade_Wood_Dark", "#543B25", roughness=0.90)
    rope = make_material("Barricade_Rope", "#A89068", roughness=0.92)
    bm = bmesh.new()
    for i in range(7):
        x = -1.32 + i * 0.44
        tilt = 0.28 if i % 2 == 0 else 0.36
        add_box(bm, (x, -0.06, 0.65), (0.18, 0.18, 1.32), 0 if i % 2 == 0 else 1, (tilt, 0.0, 0.0))
        add_box(bm, (x, 0.16, 0.46), (0.14, 0.14, 0.96), 1, (-0.38, 0.0, 0.0))
    add_box(bm, (0.0, -0.04, 0.46), (2.98, 0.14, 0.16), 2)
    add_box(bm, (0.0, 0.02, 0.88), (2.92, 0.14, 0.14), 2)
    obj = create_obj("td_chasm_barricade", bm, [wood, wood_dark, rope])
    export_glb(STAGE_MAP_DIR, "td_chasm_barricade.glb", [obj])


def build_torch_brazier() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stone = make_material("Brazier_Stone", "#C6BB9F", roughness=0.88)
    bronze = make_material("Brazier_Bronze", "#9A7440", roughness=0.58, metallic=0.62)
    flame = make_material("Flame_Glow", "#FFB845", roughness=0.25, emission_hex="#FF8C24", emission_strength=1.15)
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 0.16), (0.68, 0.68, 0.32), 0)
    add_box(bm, (0.0, 0.0, 0.72), (0.40, 0.40, 0.84), 0)
    add_box(bm, (0.0, 0.0, 1.24), (0.62, 0.62, 0.22), 1)
    add_box(bm, (0.0, 0.0, 1.38), (0.48, 0.48, 0.14), 1)
    # Faceted flame crystal
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=6,
        radius1=0.22,
        radius2=0.02,
        depth=0.46,
        matrix=Matrix.Translation((0.0, 0.0, 1.58)),
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = 2
    obj = create_obj("td_torch_brazier", bm, [stone, bronze, flame])
    export_glb(STAGE_MAP_DIR, "td_torch_brazier.glb", [obj])


def build_socket_marker() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Bright lime-cream pathway build socket tile matching blueprint aesthetic
    trim = make_material("Socket_Trim", "#EEF7D4", roughness=0.88)
    fill = make_material("Socket_Fill", "#9BC95E", roughness=0.92)
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 0.015), (1.78, 1.78, 0.03), 1)
    for sx in (-0.84, 0.84):
        for sy in (-0.84, 0.84):
            add_box(bm, (sx, sy, 0.028), (0.38, 0.10, 0.04), 0)
            add_box(bm, (sx, sy, 0.028), (0.10, 0.38, 0.04), 0)
    obj = create_obj("td_build_socket_marker", bm, [trim, fill])
    export_glb(STAGE_MAP_DIR, "td_build_socket_marker.glb", [obj])


def prep_meshy_prop(raw_name: str, out_name: str, target_h: float, emissive_crystal: bool = False) -> None:
    raw_path = DEV_TD_DIR / raw_name
    if not raw_path.exists():
        print(f"[SKIP] Missing raw prop {raw_path}")
        return
    obj = import_and_normalize(raw_path, out_name.removesuffix(".glb"), target_h=target_h)
    if emissive_crystal:
        for mat in obj.data.materials:
            if not mat:
                continue
            mat.name = "Crystal_Cluster_Glow"
            if mat.use_nodes:
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and "Emission Color" in bsdf.inputs:
                    bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba("#38BDF8")
                    bsdf.inputs["Emission Strength"].default_value = 1.65
    export_glb(STAGE_MAP_DIR, out_name, [obj])


def main() -> None:
    build_sector_citadel()
    build_spawn_gateway()
    build_ravine_cliff()
    build_ravine_corner()
    build_chasm_barricade()
    build_torch_brazier()
    build_socket_marker()
    prep_meshy_prop("td_stylized_pine_raw.glb", "td_stylized_pine.glb", 4.4)
    prep_meshy_prop("td_rock_outcrop_raw.glb", "td_rock_outcrop.glb", 3.4)
    prep_meshy_prop("td_crystal_cluster_raw.glb", "td_crystal_cluster.glb", 1.9, emissive_crystal=False)
    prep_meshy_prop("td_wooden_scaffold_raw.glb", "td_wooden_scaffold.glb", 2.8)
    print("[ALL DONE] Built Tower Defense landmarks and modular props.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
