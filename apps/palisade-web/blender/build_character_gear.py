"""Builds Palisade's 9 modular equipment test models matching the 1.70m base character.

Reads `apps/palisade-web/assets/staging/characters/character_base.blend` read-only
for exact contours, bone rest transforms, and live vertex weights.

Rigid Socket Models (static, zero skinning cost, authored in socket-local space):
  - gear_helm_iron.glb       (HelmSocket)
  - gear_cape_cloak.glb      (CapeSocket)
  - gear_belt_leather.glb    (WaistSocket)
  - weapon_sword_iron.glb    (HandSocket.R)
  - weapon_bow_wood.glb      (HandSocket.L)

Shared-Skeleton Skinned Armor (exact 52-bone SmartRigArmature, NO animation clips,
built with physical cuff/hem clearance to avoid z-fighting at seams):
  - gear_body_tunic.glb      (replaces BaseCharacter_Torso)
  - gear_legs_trousers.glb   (replaces BaseCharacter_Legs_Default + Pelvis + UpperLegs)
  - gear_boots_leather.glb   (replaces BaseCharacter_Feet)
  - gear_gloves_leather.glb  (replaces BaseCharacter_Hands)
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = Path(
    os.environ.get(
        "PALISADE_REPO",
        str(Path(__file__).resolve().parents[3]),
    )
)
CHAR_BLEND = REPO_ROOT / "apps/palisade-web/assets/staging/characters/character_base.blend"
OUT_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/items"


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def make_mat(
    name: str,
    hex_col: str,
    rough: float = 0.78,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = hex_rgba(hex_col)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if emission_hex is not None and emission_strength > 0.0:
        em_rgba = hex_rgba(emission_hex)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = em_rgba
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = em_rgba
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = rgba
    return mat


def export_static(obj: bpy.types.Object, name: str) -> None:
    export_static_objs([obj], name)


def export_static_objs(objs: list[bpy.types.Object], name: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{name}.glb"
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=False,
        export_yup=True,
        export_apply=True,
    )
    tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
        for obj in objs
        if obj.type == "MESH"
    )
    print(f"  [RIGID]   {name:24s} tris={tris:4d} bytes={out_path.stat().st_size:6d}")


def export_skinned(arm_obj: bpy.types.Object, mesh_obj: bpy.types.Object, name: str) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{name}.glb"
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=True,
        export_def_bones=True,
        export_yup=True,
        export_apply=False,
    )
    tris = sum(max(0, len(p.vertices) - 2) for p in mesh_obj.data.polygons)
    print(f"  [SKINNED] {name:24s} tris={tris:4d} bytes={out_path.stat().st_size:6d}")


def finish_mesh(bm: bmesh.types.BMesh, name: str, mats: list[bpy.types.Material], smooth: bool = False) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    return obj


def build_helm(iron_mat: bpy.types.Material, bronze_mat: bpy.types.Material) -> bpy.types.Object:
    bm = bmesh.new()
    segs_u, segs_v = 14, 6
    rx, ry, rz, cz = 0.108, 0.118, 0.122, 0.014
    rings = []
    for iv in range(segs_v):
        frac = iv / (segs_v - 1)
        phi = frac * (math.pi * 0.45)
        ring = []
        for iu in range(segs_u):
            a = (iu / segs_u) * math.tau
            rad = math.cos(phi) * (1.03 if iv == 0 else 1.0)
            px = math.cos(a) * rx * rad
            py = -0.004 + math.sin(a) * ry * rad
            pz = cz + (frac ** 0.85) * rz + (0.012 if iv == segs_v - 1 else 0.0)
            ring.append(bm.verts.new((px, py, pz)))
        rings.append(ring)
    apex = bm.verts.new((0.0, -0.004, cz + rz + 0.030))
    for iv in range(segs_v - 1):
        for iu in range(segs_u):
            ju = (iu + 1) % segs_u
            bm.faces.new((rings[iv][iu], rings[iv][ju], rings[iv + 1][ju], rings[iv + 1][iu])).material_index = 0
    for iu in range(segs_u):
        ju = (iu + 1) % segs_u
        bm.faces.new((rings[-1][iu], rings[-1][ju], apex)).material_index = 0

    b_lo, b_hi = [], []
    for iu in range(segs_u):
        a = (iu / segs_u) * math.tau
        b_lo.append(bm.verts.new((math.cos(a) * (rx + 0.007), -0.004 + math.sin(a) * (ry + 0.007), cz - 0.014)))
        b_hi.append(bm.verts.new((math.cos(a) * (rx + 0.006), -0.004 + math.sin(a) * (ry + 0.006), cz + 0.012)))
    for iu in range(segs_u):
        ju = (iu + 1) % segs_u
        bm.faces.new((b_lo[iu], b_lo[ju], b_hi[ju], b_hi[iu])).material_index = 1

    inner_c = bm.verts.new((0.0, -0.004, cz + 0.010))
    for iu in range(segs_u):
        ju = (iu + 1) % segs_u
        bm.faces.new((b_lo[ju], b_lo[iu], inner_c)).material_index = 0

    ret = bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, -(ry + 0.008), cz - 0.036)) @ Matrix.Diagonal((0.018, 0.012, 0.068, 1.0)),
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    return finish_mesh(bm, "gear_helm_iron", [iron_mat, bronze_mat])


def build_cape(cape_mat: bpy.types.Material, bronze_mat: bpy.types.Material) -> bpy.types.Object:
    """Draped wool cloak authored in CapeSocket-local space (world: Y=+0.095, Z=1.355).
    Clears gear_body_tunic (max back Y=+0.172 -> local +0.077) everywhere by >= 1.8cm
    and arches cleanly over the shoulders with bronze front clasps."""
    bm = bmesh.new()
    # Top row clears tunic back cleanly even during full Run/Punch shoulder twist
    # Lower hem ends around knee/mid-calf and flares back so kicking heels clear it
    rows_spec = [
        (0.038, 0.34, 0.114),
        (-0.025, 0.42, 0.128),
        (-0.145, 0.49, 0.148),
        (-0.320, 0.56, 0.184),
        (-0.540, 0.62, 0.242),
        (-0.740, 0.68, 0.308),
    ]
    segs = 9
    thick = 0.016
    outer_rows, inner_rows = [], []
    for rz, width, y_off in rows_spec:
        orow, irow = [], []
        for i in range(segs):
            u = (i / (segs - 1)) * 2.0 - 1.0  # -1..1
            px = u * (width * 0.5)
            # Convex outward bow across spine (+Y) so sides never dip forward into tunic shoulders
            bow = 0.016 * (1.0 - u * u)
            wave = math.sin(u * math.pi * 2.0) * (0.012 if rz < -0.35 else 0.002)
            py = y_off + bow + wave
            orow.append(bm.verts.new((px, py + thick * 0.5, rz)))
            irow.append(bm.verts.new((px, py - thick * 0.5, rz)))
        outer_rows.append(orow)
        inner_rows.append(irow)

    for r in range(len(rows_spec) - 1):
        for i in range(segs - 1):
            bm.faces.new((outer_rows[r][i], outer_rows[r][i + 1], outer_rows[r + 1][i + 1], outer_rows[r + 1][i]))
            bm.faces.new((inner_rows[r][i + 1], inner_rows[r][i], inner_rows[r + 1][i], inner_rows[r + 1][i + 1]))
    for r in range(len(rows_spec) - 1):
        bm.faces.new((outer_rows[r][0], inner_rows[r][0], inner_rows[r + 1][0], outer_rows[r + 1][0]))
        bm.faces.new((inner_rows[r][-1], outer_rows[r][-1], outer_rows[r + 1][-1], inner_rows[r + 1][-1]))
    for i in range(segs - 1):
        bm.faces.new((inner_rows[0][i], outer_rows[0][i], outer_rows[0][i + 1], inner_rows[0][i + 1]))
        bm.faces.new((outer_rows[-1][i], inner_rows[-1][i], inner_rows[-1][i + 1], outer_rows[-1][i + 1]))

    # Sculpted shoulder yoke straps sweeping up over the shoulders above the tunic
    for sx in (-1.0, 1.0):
        strap_pts = [
            (Vector((sx * 0.145, 0.116, 0.036)), 0.044, 0.016),
            (Vector((sx * 0.142, 0.040, 0.068)), 0.046, 0.016),
            (Vector((sx * 0.136, -0.042, 0.072)), 0.042, 0.016),
            (Vector((sx * 0.128, -0.105, 0.052)), 0.034, 0.014),
        ]
        s_rings = []
        for c_pt, half_w, half_h in strap_pts:
            s_rings.append([
                bm.verts.new((c_pt.x - half_w, c_pt.y, c_pt.z - half_h)),
                bm.verts.new((c_pt.x + half_w, c_pt.y, c_pt.z - half_h)),
                bm.verts.new((c_pt.x + half_w, c_pt.y, c_pt.z + half_h)),
                bm.verts.new((c_pt.x - half_w, c_pt.y, c_pt.z + half_h)),
            ])
        for k in range(len(s_rings) - 1):
            r0, r1 = s_rings[k], s_rings[k + 1]
            for i in range(4):
                j = (i + 1) % 4
                bm.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = 0
        bm.faces.new(list(reversed(s_rings[0]))).material_index = 0
        bm.faces.new(s_rings[-1]).material_index = 0

        # Bronze clasp anchored on top-front of each shoulder strap
        ret = bmesh.ops.create_icosphere(
            bm, subdivisions=1, radius=0.022,
            matrix=Matrix.Translation((sx * 0.128, -0.108, 0.060)),
        )
        for v in ret["verts"]:
            for f in v.link_faces:
                f.material_index = 1

    # Rear collar ridge tying left & right shoulder straps smoothly together
    ret_collar = bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, 0.112, 0.044)) @ Matrix.Diagonal((0.36, 0.034, 0.036, 1.0)),
    )
    for v in ret_collar["verts"]:
        for f in v.link_faces:
            f.material_index = 0

    return finish_mesh(bm, "gear_cape_cloak", [cape_mat, bronze_mat])


def build_belt(leather_mat: bpy.types.Material, bronze_mat: bpy.types.Material) -> bpy.types.Object:
    bm = bmesh.new()
    segs = 16
    rx, ry = 0.172, 0.122
    half_h, thick = 0.032, 0.020
    rings = []
    for z, r_off in [(-half_h, 0.0), (half_h, 0.0), (half_h, -thick), (-half_h, -thick)]:
        rings.append([
            bm.verts.new((math.cos((i / segs) * math.tau) * (rx + r_off), math.sin((i / segs) * math.tau) * (ry + r_off), z))
            for i in range(segs)
        ])
    for k in range(4):
        r0, r1 = rings[k], rings[(k + 1) % 4]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))

    ret = bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((0.0, -(ry + 0.008), 0.0)) @ Matrix.Diagonal((0.068, 0.022, 0.072, 1.0)),
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    ret_p = bmesh.ops.create_cube(
        bm, size=1.0,
        matrix=Matrix.Translation((-rx - 0.018, -0.020, -0.048)) @ Matrix.Diagonal((0.048, 0.095, 0.105, 1.0)),
    )
    for v in ret_p["verts"]:
        for f in v.link_faces:
            f.material_index = 0

    return finish_mesh(bm, "gear_belt_leather", [leather_mat, bronze_mat])


def build_sword(
    iron_mat: bpy.types.Material,
    edge_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
    bronze_mat: bpy.types.Material,
) -> bpy.types.Object:
    """Medieval arming sword with beveled diamond-hex blade, central fuller ridge,
    forward-curved bronze crossguard, ribbed octagonal leather grip, and wheel pommel."""
    bm = bmesh.new()

    # 1. Ribbed octagonal leather grip centered at HandSocket.R origin
    grip_stations = [
        (0.088, 0.015, 0.019),
        (0.048, 0.017, 0.022),
        (0.000, 0.016, 0.020),
        (-0.048, 0.017, 0.022),
        (-0.084, 0.016, 0.021),
    ]
    g_rings = [
        [
            bm.verts.new((math.cos(i / 8 * math.tau) * rx, sy, math.sin(i / 8 * math.tau) * rz))
            for i in range(8)
        ]
        for sy, rx, rz in grip_stations
    ]
    for k in range(len(g_rings) - 1):
        r0, r1 = g_rings[k], g_rings[k + 1]
        for i in range(8):
            j = (i + 1) % 8
            bm.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = 2
    bm.faces.new(list(reversed(g_rings[0]))).material_index = 2
    bm.faces.new(g_rings[-1]).material_index = 2

    # 2. Faceted bronze wheel pommel with peen cap
    pom_mat = Matrix.Translation((0.0, 0.112, 0.0)) @ Matrix.Diagonal((0.032, 0.026, 0.020, 1.0))
    ret_pom = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=pom_mat)
    for v in ret_pom["verts"]:
        for f in v.link_faces:
            f.material_index = 3
    ret_peen = bmesh.ops.create_cube(
        bm,
        size=1.0,
        matrix=Matrix.Translation((0.0, 0.140, 0.0)) @ Matrix.Diagonal((0.018, 0.012, 0.018, 1.0)),
    )
    for v in ret_peen["verts"]:
        for f in v.link_faces:
            f.material_index = 3

    # 3. Slightly forward-curved faceted bronze crossguard
    guard_stations = [
        (-0.102, -0.105, 0.014, 0.014),
        (-0.056, -0.095, 0.015, 0.018),
        (0.000, -0.092, 0.018, 0.023),
        (0.056, -0.095, 0.015, 0.018),
        (0.102, -0.105, 0.014, 0.014),
    ]
    c_rings = [
        [
            bm.verts.new((sx, cy - hy, -hz)),
            bm.verts.new((sx, cy + hy, -hz)),
            bm.verts.new((sx, cy + hy, hz)),
            bm.verts.new((sx, cy - hy, hz)),
        ]
        for sx, cy, hy, hz in guard_stations
    ]
    for k in range(len(c_rings) - 1):
        r0, r1 = c_rings[k], c_rings[k + 1]
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = 3
    bm.faces.new(list(reversed(c_rings[0]))).material_index = 3
    bm.faces.new(c_rings[-1]).material_index = 3

    # 4. Hexagonal-diamond steel blade with brighter beveled edges & raised fuller spine
    blade_stations = [
        (-0.106, 0.030, 0.014, 0.013),
        (-0.260, 0.028, 0.013, 0.012),
        (-0.500, 0.025, 0.011, 0.010),
        (-0.700, 0.021, 0.009, 0.008),
        (-0.790, 0.014, 0.006, 0.005),
    ]
    b_rings = [
        [
            bm.verts.new((-hw, sy, 0.0)),
            bm.verts.new((-fw, sy, ht_core)),
            bm.verts.new((fw, sy, ht_core)),
            bm.verts.new((hw, sy, 0.0)),
            bm.verts.new((fw, sy, -ht_core)),
            bm.verts.new((-fw, sy, -ht_core)),
        ]
        for sy, hw, fw, ht_core in blade_stations
    ]
    tip = bm.verts.new((0.0, -0.880, 0.0))
    face_mats = [1, 0, 1, 1, 0, 1]
    for k in range(len(b_rings) - 1):
        r0, r1 = b_rings[k], b_rings[k + 1]
        for i in range(6):
            j = (i + 1) % 6
            bm.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = face_mats[i]
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((b_rings[-1][i], b_rings[-1][j], tip)).material_index = face_mats[i]

    return finish_mesh(bm, "weapon_sword_iron", [iron_mat, edge_mat, leather_mat, bronze_mat], smooth=False)


def build_bow(
    wood_mat: bpy.types.Material,
    horn_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
    string_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Sculpted ashwood recurve bow split into Weapon_Bow_Body, taut static
    Weapon_Bow_String, and 4 anchor empties (BowStringTop/Mid/Bottom, BowArrowRest)
    so runtime Three.js animates live bowstring draw-back & nocked arrow."""
    from mathutils import Euler

    grip_rot = Euler((1.15293, -0.40386, 0.01012), "XYZ").to_matrix().to_4x4()

    # 1. Bow limbs, horn tips, leather grip wrap, and arrow rest shelf
    bm_body = bmesh.new()
    pts = [
        (0.145, -0.575, 0.010, 0.012, 1),
        (0.105, -0.515, 0.012, 0.014, 0),
        (0.032, -0.375, 0.015, 0.017, 0),
        (-0.022, -0.210, 0.018, 0.021, 0),
        (-0.030, -0.075, 0.020, 0.024, 2),
        (-0.026, 0.000, 0.022, 0.026, 2),
        (-0.030, 0.075, 0.020, 0.024, 2),
        (-0.022, 0.210, 0.018, 0.021, 0),
        (0.032, 0.375, 0.015, 0.017, 0),
        (0.105, 0.515, 0.012, 0.014, 0),
        (0.145, 0.575, 0.010, 0.012, 1),
    ]
    segs = 6
    rings = [
        [
            bm_body.verts.new((math.cos(i / segs * math.tau) * rx, py + math.sin(i / segs * math.tau) * ry, pz))
            for i in range(segs)
        ]
        for py, pz, rx, ry, _m in pts
    ]
    for k in range(len(rings) - 1):
        mat_idx = pts[-1][4] if k == len(rings) - 2 else pts[k][4]
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm_body.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = mat_idx
    bm_body.faces.new(list(reversed(rings[0]))).material_index = 1
    bm_body.faces.new(rings[-1]).material_index = 1

    ret_shelf = bmesh.ops.create_cube(
        bm_body,
        size=1.0,
        matrix=Matrix.Translation((-0.026, -0.026, 0.068)) @ Matrix.Diagonal((0.022, 0.032, 0.012, 1.0)),
    )
    for v in ret_shelf["verts"]:
        for f in v.link_faces:
            f.material_index = 1
    bmesh.ops.transform(bm_body, matrix=grip_rot, verts=bm_body.verts[:])
    body_obj = finish_mesh(bm_body, "Weapon_Bow_Body", [wood_mat, horn_mat, leather_mat], smooth=False)

    # 2. Separate static rest bowstring mesh (hidden at runtime while drawing)
    bm_str = bmesh.new()
    s_top = [
        bm_str.verts.new((math.cos(i / 4 * math.tau) * 0.0035, 0.148 + math.sin(i / 4 * math.tau) * 0.0035, 0.568))
        for i in range(4)
    ]
    s_bot = [
        bm_str.verts.new((math.cos(i / 4 * math.tau) * 0.0035, 0.148 + math.sin(i / 4 * math.tau) * 0.0035, -0.568))
        for i in range(4)
    ]
    for i in range(4):
        j = (i + 1) % 4
        bm_str.faces.new((s_bot[i], s_bot[j], s_top[j], s_top[i])).material_index = 0
    bmesh.ops.transform(bm_str, matrix=grip_rot, verts=bm_str.verts[:])
    str_obj = finish_mesh(bm_str, "Weapon_Bow_String", [string_mat], smooth=False)

    # 3. Anchor empties transformed by exact same grip_rot
    anchor_specs = [
        ("BowStringTop", Vector((0.0, 0.148, 0.568))),
        ("BowStringMid", Vector((0.0, 0.148, 0.0))),
        ("BowStringBottom", Vector((0.0, 0.148, -0.568))),
        ("BowArrowRest", Vector((-0.026, -0.026, 0.078))),
    ]
    objs: list[bpy.types.Object] = [body_obj, str_obj]
    for aname, apos in anchor_specs:
        empty = bpy.data.objects.new(aname, None)
        empty.empty_display_type = "PLAIN_AXES"
        empty.empty_display_size = 0.04
        empty.location = grip_rot @ apos
        bpy.context.scene.collection.objects.link(empty)
        objs.append(empty)

    return objs


def build_fire_bow(
    charred_wood_mat: bpy.types.Material,
    ember_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
    fire_string_mat: bpy.types.Material,
) -> list[bpy.types.Object]:
    """Temporary charred ember recurve bow matching weapon_bow_wood's exact grip
    transform, bowstring mesh, and 4 runtime anchor empties so BowDrawRigController
    drives it with zero custom offsets."""
    from mathutils import Euler

    grip_rot = Euler((1.15293, -0.40386, 0.01012), "XYZ").to_matrix().to_4x4()

    # 1. Charred recurve limbs with flared ember tips, leather grip wrap, flame vanes & rest shelf
    bm_body = bmesh.new()
    pts = [
        (0.155, -0.585, 0.013, 0.015, 1),
        (0.112, -0.515, 0.015, 0.017, 1),
        (0.036, -0.370, 0.017, 0.020, 0),
        (-0.022, -0.205, 0.019, 0.022, 0),
        (-0.030, -0.075, 0.021, 0.025, 2),
        (-0.026, 0.000, 0.023, 0.027, 2),
        (-0.030, 0.075, 0.021, 0.025, 2),
        (-0.022, 0.205, 0.019, 0.022, 0),
        (0.036, 0.370, 0.017, 0.020, 0),
        (0.112, 0.515, 0.015, 0.017, 1),
        (0.155, 0.585, 0.013, 0.015, 1),
    ]
    segs = 6
    rings = [
        [
            bm_body.verts.new((math.cos(i / segs * math.tau) * rx, py + math.sin(i / segs * math.tau) * ry, pz))
            for i in range(segs)
        ]
        for py, pz, rx, ry, _m in pts
    ]
    for k in range(len(rings) - 1):
        mat_idx = pts[-1][4] if k == len(rings) - 2 else pts[k][4]
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm_body.faces.new((r0[i], r0[j], r1[j], r1[i])).material_index = mat_idx
    bm_body.faces.new(list(reversed(rings[0]))).material_index = 1
    bm_body.faces.new(rings[-1]).material_index = 1

    # Flared ember ridge fins along upper and lower limbs
    for sign_z in (-1.0, 1.0):
        fin_mat = (
            Matrix.Translation((0.0, 0.056, sign_z * 0.425))
            @ Euler((sign_z * 0.35, 0.0, 0.0), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((0.012, 0.044, 0.088, 1.0))
        )
        ret_fin = bmesh.ops.create_cube(bm_body, size=1.0, matrix=fin_mat)
        for v in ret_fin["verts"]:
            for f in v.link_faces:
                f.material_index = 1

        # Glowing ember collar band near each grip transition
        collar_mat = Matrix.Translation((0.0, -0.025, sign_z * 0.115)) @ Matrix.Diagonal((0.046, 0.054, 0.020, 1.0))
        ret_col = bmesh.ops.create_cube(bm_body, size=1.0, matrix=collar_mat)
        for v in ret_col["verts"]:
            for f in v.link_faces:
                f.material_index = 1

    # Arrow rest shelf
    ret_shelf = bmesh.ops.create_cube(
        bm_body,
        size=1.0,
        matrix=Matrix.Translation((-0.026, -0.026, 0.068)) @ Matrix.Diagonal((0.024, 0.034, 0.012, 1.0)),
    )
    for v in ret_shelf["verts"]:
        for f in v.link_faces:
            f.material_index = 1

    bmesh.ops.transform(bm_body, matrix=grip_rot, verts=bm_body.verts[:])
    body_obj = finish_mesh(bm_body, "Weapon_Bow_Body", [charred_wood_mat, ember_mat, leather_mat], smooth=False)

    # 2. Taut ember-tinted bowstring (hidden at runtime while drawing)
    bm_str = bmesh.new()
    s_top = [
        bm_str.verts.new((math.cos(i / 4 * math.tau) * 0.004, 0.152 + math.sin(i / 4 * math.tau) * 0.004, 0.576))
        for i in range(4)
    ]
    s_bot = [
        bm_str.verts.new((math.cos(i / 4 * math.tau) * 0.004, 0.152 + math.sin(i / 4 * math.tau) * 0.004, -0.576))
        for i in range(4)
    ]
    for i in range(4):
        j = (i + 1) % 4
        bm_str.faces.new((s_bot[i], s_bot[j], s_top[j], s_top[i])).material_index = 0
    bmesh.ops.transform(bm_str, matrix=grip_rot, verts=bm_str.verts[:])
    str_obj = finish_mesh(bm_str, "Weapon_Bow_String", [fire_string_mat], smooth=False)

    # 3. Exact same 4 anchor empties transformed by grip_rot
    anchor_specs = [
        ("BowStringTop", Vector((0.0, 0.152, 0.576))),
        ("BowStringMid", Vector((0.0, 0.152, 0.0))),
        ("BowStringBottom", Vector((0.0, 0.152, -0.576))),
        ("BowArrowRest", Vector((-0.026, -0.026, 0.078))),
    ]
    objs: list[bpy.types.Object] = [body_obj, str_obj]
    for aname, apos in anchor_specs:
        empty = bpy.data.objects.new(aname, None)
        empty.empty_display_type = "PLAIN_AXES"
        empty.empty_display_size = 0.04
        empty.location = grip_rot @ apos
        bpy.context.scene.collection.objects.link(empty)
        objs.append(empty)

    return objs


def clone_region_as_armor(
    source_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    name: str,
    inflate: float,
    primary_mat: bpy.types.Material,
) -> bpy.types.Object:
    dup = source_obj.copy()
    dup.data = source_obj.data.copy()
    dup.name = name
    dup.data.name = name
    bpy.context.scene.collection.objects.link(dup)

    for v in dup.data.vertices:
        v.co = v.co + v.normal * inflate
    dup.data.update()

    dup.data.materials.clear()
    dup.data.materials.append(primary_mat)
    for p in dup.data.polygons:
        p.use_smooth = True

    dup.parent = arm_obj
    arm_mod = next((m for m in dup.modifiers if m.type == "ARMATURE"), None)
    if arm_mod is None:
        arm_mod = dup.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj
    return dup


def add_ring_tube(
    bm: bmesh.types.BMesh,
    stations: list[tuple[Vector, float, float]],
    segs: int = 12,
    mat_idx: int = 0,
) -> list[list[bpy.types.BMVert]]:
    rings = []
    for center, rx, ry in stations:
        rings.append([
            bm.verts.new((center.x + math.cos((i / segs) * math.tau) * rx, center.y + math.sin((i / segs) * math.tau) * ry, center.z))
            for i in range(segs)
        ])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
    bm.faces.new(list(reversed(rings[0]))).material_index = mat_idx
    bm.faces.new(rings[-1]).material_index = mat_idx
    return rings


def build_seamless_trousers(
    arm_obj: bpy.types.Object,
    trouser_mat: bpy.types.Material,
) -> bpy.types.Object:
    """Single smooth, watertight procedural trouser mesh lofted along actual leg bone axes
    from waist (Z=0.96) down to ankle cuffs (Z=0.13) — zero steps, zero seams."""
    bm = bmesh.new()

    # Pelvis/waist block
    add_ring_tube(bm, [
        (Vector((0.0, -0.008, 0.725)), 0.148, 0.095),
        (Vector((0.0, -0.008, 0.805)), 0.162, 0.105),
        (Vector((0.0, -0.008, 0.895)), 0.160, 0.104),
        (Vector((0.0, -0.008, 0.960)), 0.154, 0.100),
    ], segs=14, mat_idx=0)

    # Smooth tapered trouser legs following exact Left/Right leg bone axes
    for side in ("Left", "Right"):
        thigh = arm_obj.data.bones[f"mixamorig:{side}UpLeg"]
        shin = arm_obj.data.bones[f"mixamorig:{side}Leg"]
        hip_pt = thigh.head_local
        knee_pt = thigh.tail_local
        ankle_pt = shin.tail_local

        leg_stations = [
            (ankle_pt.lerp(knee_pt, 0.08), 0.064, 0.068),
            (ankle_pt.lerp(knee_pt, 0.45), 0.068, 0.074),
            (ankle_pt.lerp(knee_pt, 0.78), 0.078, 0.084),
            (knee_pt, 0.076, 0.082),
            (knee_pt.lerp(hip_pt, 0.35), 0.086, 0.090),
            (knee_pt.lerp(hip_pt, 0.72), 0.094, 0.096),
            (hip_pt + Vector((0.0, -0.004, -0.06)), 0.096, 0.098),
        ]
        add_ring_tube(bm, leg_stations, segs=12, mat_idx=0)

    obj = finish_mesh(bm, "gear_legs_trousers", [trouser_mat], smooth=True)

    # Smooth analytical skinning to exact Mixamo hip/thigh/shin bones
    vg_hips = obj.vertex_groups.new(name="mixamorig:Hips")
    vg_lu = obj.vertex_groups.new(name="mixamorig:LeftUpLeg")
    vg_ll = obj.vertex_groups.new(name="mixamorig:LeftLeg")
    vg_ru = obj.vertex_groups.new(name="mixamorig:RightUpLeg")
    vg_rl = obj.vertex_groups.new(name="mixamorig:RightLeg")

    knee_z = arm_obj.data.bones["mixamorig:LeftUpLeg"].tail_local.z
    for v in obj.data.vertices:
        z = v.co.z
        x = v.co.x
        if z >= 0.875:
            vg_hips.add([v.index], 1.0, "REPLACE")
        elif z >= 0.735:
            t = (0.875 - z) / 0.140
            side_w = min(1.0, max(0.0, t * (0.45 + 0.55 * min(1.0, abs(x) / 0.085))))
            vg_hips.add([v.index], 1.0 - side_w, "REPLACE")
            if x >= 0:
                vg_lu.add([v.index], side_w, "REPLACE")
            else:
                vg_ru.add([v.index], side_w, "REPLACE")
        elif z >= knee_z - 0.04:
            if z <= knee_z + 0.06:
                t = max(0.0, min(1.0, (knee_z + 0.06 - z) / 0.10))
                if x >= 0:
                    vg_lu.add([v.index], 1.0 - t, "REPLACE")
                    vg_ll.add([v.index], t, "REPLACE")
                else:
                    vg_ru.add([v.index], 1.0 - t, "REPLACE")
                    vg_rl.add([v.index], t, "REPLACE")
            else:
                (vg_lu if x >= 0 else vg_ru).add([v.index], 1.0, "REPLACE")
        else:
            (vg_ll if x >= 0 else vg_rl).add([v.index], 1.0, "REPLACE")

    obj.parent = arm_obj
    am = obj.modifiers.new(name="Armature", type="ARMATURE")
    am.object = arm_obj
    return obj


def build_tunic_with_trim(
    arm_obj: bpy.types.Object,
    linen_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
) -> bpy.types.Object:
    """Inflated tunic torso + clean waist skirt hem + collar band hiding jagged seams."""
    torso_src = bpy.data.objects["BaseCharacter_Torso"]
    tunic = clone_region_as_armor(torso_src, arm_obj, "gear_body_tunic", inflate=0.014, primary_mat=linen_mat)

    bm = bmesh.new()
    # Add clean flared tunic waist hem overlapping belt/trouser top cleanly
    add_ring_tube(bm, [
        (Vector((0.0, -0.008, 0.895)), 0.168, 0.114),
        (Vector((0.0, -0.008, 0.945)), 0.162, 0.108),
        (Vector((0.0, -0.008, 1.005)), 0.156, 0.104),
    ], segs=14, mat_idx=0)
    # Clean neckline collar ring around neck base (covers rear & front collar notch cleanly)
    add_ring_tube(bm, [
        (Vector((0.0, 0.008, 1.358)), 0.118, 0.106),
        (Vector((0.0, 0.008, 1.408)), 0.096, 0.088),
    ], segs=14, mat_idx=1)
    trim = finish_mesh(bm, "TunicTrim", [linen_mat, leather_mat], smooth=True)

    vg_spine = trim.vertex_groups.new(name="mixamorig:Spine")
    vg_chest = trim.vertex_groups.new(name="mixamorig:Spine2")
    for v in trim.data.vertices:
        if v.co.z > 1.25:
            vg_chest.add([v.index], 1.0, "REPLACE")
        else:
            vg_spine.add([v.index], 1.0, "REPLACE")

    bpy.ops.object.select_all(action="DESELECT")
    trim.select_set(True)
    tunic.select_set(True)
    bpy.context.view_layer.objects.active = tunic
    bpy.ops.object.join()
    tunic.name = "gear_body_tunic"
    tunic.data.name = "gear_body_tunic"
    return tunic


def build_skinned_armor_set(
    arm_obj: bpy.types.Object,
    linen_mat: bpy.types.Material,
    leather_mat: bpy.types.Material,
    trouser_mat: bpy.types.Material,
) -> None:
    tunic = build_tunic_with_trim(arm_obj, linen_mat, leather_mat)
    export_skinned(arm_obj, tunic, "gear_body_tunic")
    bpy.data.objects.remove(tunic, do_unlink=True)

    trousers = build_seamless_trousers(arm_obj, trouser_mat)
    export_skinned(arm_obj, trousers, "gear_legs_trousers")
    bpy.data.objects.remove(trousers, do_unlink=True)

    boots = clone_region_as_armor(
        bpy.data.objects["BaseCharacter_Feet"], arm_obj, "gear_boots_leather", inflate=0.014, primary_mat=leather_mat
    )
    export_skinned(arm_obj, boots, "gear_boots_leather")
    bpy.data.objects.remove(boots, do_unlink=True)

    gloves = clone_region_as_armor(
        bpy.data.objects["BaseCharacter_Hands"], arm_obj, "gear_gloves_leather", inflate=0.008, primary_mat=leather_mat
    )
    export_skinned(arm_obj, gloves, "gear_gloves_leather")
    bpy.data.objects.remove(gloves, do_unlink=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--only", action="append", default=[])
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    return parser.parse_args(argv)


def run() -> None:
    args = parse_args()
    only = set(args.only)

    print("=== BUILDING POLISHED CHARACTER GEAR & WEAPONS ===")
    bpy.ops.wm.open_mainfile(filepath=str(CHAR_BLEND))
    arm_obj = bpy.data.objects["SmartRigArmature"]
    if arm_obj.animation_data:
        for tr in arm_obj.animation_data.nla_tracks:
            tr.mute = True
        arm_obj.animation_data.action = None
    for pb in arm_obj.pose.bones:
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()

    iron_mat = make_mat("Gear_Iron", "#5E656D", rough=0.38, metallic=0.72)
    edge_mat = make_mat("Gear_SteelEdge", "#9EA6B0", rough=0.28, metallic=0.82)
    bronze_mat = make_mat("Gear_Bronze", "#B08543", rough=0.36, metallic=0.76)
    leather_mat = make_mat("Gear_Leather", "#5A3822", rough=0.82, metallic=0.0)
    linen_mat = make_mat("Gear_Tunic_Linen", "#8C7A62", rough=0.88, metallic=0.0)
    trouser_mat = make_mat("Gear_Trousers_Cloth", "#4B5248", rough=0.90, metallic=0.0)
    cape_mat = make_mat("Gear_Cape_Crimson", "#7E2E2B", rough=0.90, metallic=0.0)
    wood_mat = make_mat("Weapon_Ashwood", "#724E2F", rough=0.74, metallic=0.0)
    horn_mat = make_mat("Weapon_Horn", "#2C241E", rough=0.50, metallic=0.0)
    string_mat = make_mat("Weapon_Bowstring", "#DDD4C4", rough=0.85, metallic=0.0)
    charred_wood_mat = make_mat("Weapon_CharredWood", "#2B1E1A", rough=0.82, metallic=0.05)
    ember_mat = make_mat(
        "Weapon_EmberCore",
        "#F97316",
        rough=0.32,
        metallic=0.1,
        emission_hex="#FF5A1F",
        emission_strength=2.2,
    )
    fire_string_mat = make_mat(
        "Weapon_FireBowstring",
        "#FDE047",
        rough=0.45,
        metallic=0.0,
        emission_hex="#FB923C",
        emission_strength=1.6,
    )

    should_build = lambda name: not only or name in only

    if not only:
        build_skinned_armor_set(arm_obj, linen_mat, leather_mat, trouser_mat)

    for builder, name in [
        (lambda: build_helm(iron_mat, bronze_mat), "gear_helm_iron"),
        (lambda: build_cape(cape_mat, bronze_mat), "gear_cape_cloak"),
        (lambda: build_belt(leather_mat, bronze_mat), "gear_belt_leather"),
        (lambda: build_sword(iron_mat, edge_mat, leather_mat, bronze_mat), "weapon_sword_iron"),
    ]:
        if not should_build(name):
            continue
        obj = builder()
        export_static(obj, name)
        bpy.data.objects.remove(obj, do_unlink=True)

    if should_build("weapon_bow_wood"):
        bow_objs = build_bow(wood_mat, horn_mat, leather_mat, string_mat)
        export_static_objs(bow_objs, "weapon_bow_wood")
        for obj in bow_objs:
            bpy.data.objects.remove(obj, do_unlink=True)

    if should_build("weapon_bow_fire"):
        fire_bow_objs = build_fire_bow(charred_wood_mat, ember_mat, leather_mat, fire_string_mat)
        export_static_objs(fire_bow_objs, "weapon_bow_fire")
        for obj in fire_bow_objs:
            bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    run()
