"""Builds Palisade's 3 stylized low-poly hairstyles + 1 handlebar moustache.

Reads `apps/palisade-web/assets/staging/characters/character_base.blend` read-only
and derives each hairstyle's scalp cap directly from `BaseCharacter_Head`'s real
upper-skull polygons so hair conforms 1:1 with zero bald spots, zero gaps, and
clean forehead/ear framing.

All 4 models share the single material `Character_Hair` (default `#3B281E`) so
changing Hair Color tints hairstyle and facial hair together at runtime.
Models are exported as static (non-skinned) GLBs authored in **socket-local space**
(`HairSocket` / `FacialHairSocket`).

Outputs (apps/palisade-web/assets/staging/items/):
  - hair_short_crop.glb
  - hair_swept_warrior.glb
  - hair_topknot.glb
  - facial_hair_moustache.glb
"""

from __future__ import annotations

import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

REPO_ROOT = Path(
    os.environ.get(
        "PALISADE_REPO",
        "/Users/christiankaseburg/Documents/projects/personal/average.dev",
    )
)
CHAR_BLEND = REPO_ROOT / "apps/palisade-web/assets/staging/characters/character_base.blend"
OUT_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/items"

DEFAULT_HAIR_HEX = "#3B281E"


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def make_material(name: str, hex_col: str, rough: float = 0.80) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = hex_rgba(hex_col)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    mat.diffuse_color = rgba
    return mat


def extract_skull_shell(
    head_obj: bpy.types.Object,
    socket_origin: Vector,
    inflate: float,
    back_drop_z: float = 1.545,
    front_min_z: float = 1.622,
    side_min_z: float = 1.588,
    thickness: float = 0.012,
) -> bmesh.types.BMesh:
    """Extracts the upper scalp directly from BaseCharacter_Head above a natural hairline,
    thickens it outward with clean edge walls, and shifts into HairSocket-local coords."""
    bm_src = bmesh.new()
    bm_src.from_mesh(head_obj.data)
    bm_src.faces.ensure_lookup_table()
    bm_src.verts.ensure_lookup_table()

    # Keep faces strictly above the continuous front->side->back hairline curve
    to_remove = []
    for f in bm_src.faces:
        c = f.calc_center_median()
        if c.z < back_drop_z:
            to_remove.append(f)
            continue
        # Exclude face/ears/lower jaw in front of temples
        t_back = max(0.0, min(1.0, (c.y + 0.095) / 0.165))
        min_z = front_min_z * (1.0 - t_back) + back_drop_z * t_back
        if abs(c.x) > 0.068 and c.y < 0.015:
            min_z = max(min_z, side_min_z)
        if c.z < min_z:
            to_remove.append(f)

    bmesh.ops.delete(bm_src, geom=to_remove, context="FACES")
    loose = [v for v in bm_src.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm_src, geom=loose, context="VERTS")

    bmesh.ops.recalc_face_normals(bm_src, faces=bm_src.faces[:])
    bm_src.normal_update()

    # Build thick closed shell: outer surface inflated outward, inner surface hugging skull
    bm_out = bmesh.new()
    outer_verts = {}
    inner_verts = {}
    for v in bm_src.verts:
        n = v.normal.normalized() if v.normal.length > 1e-5 else Vector((0, 0, 1))
        # Subtle extra volume toward crown for stylized silhouette
        crown_bias = max(0.0, (v.co.z - 1.60) * 0.08)
        outer_pos = v.co + n * (inflate + crown_bias) - socket_origin
        inner_pos = v.co + n * max(-0.002, inflate - thickness) - socket_origin
        outer_verts[v.index] = bm_out.verts.new(outer_pos)
        inner_verts[v.index] = bm_out.verts.new(inner_pos)

    for f in bm_src.faces:
        fo = bm_out.faces.new([outer_verts[v.index] for v in f.verts])
        fo.material_index = 0
        fi = bm_out.faces.new([inner_verts[v.index] for v in reversed(f.verts)])
        fi.material_index = 0

    # Stitch boundary rims so hairline reads crisp and solid from every camera angle
    for e in bm_src.edges:
        if len(e.link_faces) == 1:
            v0, v1 = e.verts[0].index, e.verts[1].index
            f_rim = bm_out.faces.new([outer_verts[v0], outer_verts[v1], inner_verts[v1], inner_verts[v0]])
            f_rim.material_index = 0

    bm_src.free()
    bmesh.ops.recalc_face_normals(bm_out, faces=bm_out.faces[:])
    return bm_out


def add_loft_curve(
    bm: bmesh.types.BMesh,
    pts: list[tuple[float, float, float, float, float]],
    segs: int = 6,
    mat_idx: int = 0,
    axis: str = "y",
) -> None:
    rings = []
    for x, y, z, ra, rb in pts:
        r = []
        for i in range(segs):
            a = (i / segs) * math.tau
            if axis == "z":
                r.append(bm.verts.new((x + math.cos(a) * ra, y + math.sin(a) * rb, z)))
            elif axis == "x":
                r.append(bm.verts.new((x, y + math.cos(a) * ra, z + math.sin(a) * rb)))
            else:
                r.append(bm.verts.new((x + math.cos(a) * ra, y, z + math.sin(a) * rb)))
        rings.append(r)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
    bm.faces.new(list(reversed(rings[0]))).material_index = mat_idx
    bm.faces.new(rings[-1]).material_index = mat_idx


def export_cosmetic(
    bm: bmesh.types.BMesh,
    name: str,
    mats: list[bpy.types.Material],
    smooth: bool = True,
) -> None:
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

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{name}.glb"
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_animations=False,
        export_skins=False,
        export_yup=True,
        export_apply=True,
    )
    tris = sum(max(0, len(p.vertices) - 2) for p in obj.data.polygons)
    print(f"  [COSMETIC] {name:24s} tris={tris:4d} bytes={out_path.stat().st_size:6d}")
    bpy.data.objects.remove(obj, do_unlink=True)


def build_short_crop(head_obj: bpy.types.Object, hair_origin: Vector, hair_mat: bpy.types.Material) -> None:
    bm = extract_skull_shell(
        head_obj, hair_origin, inflate=0.011,
        back_drop_z=1.535, front_min_z=1.615, side_min_z=1.582, thickness=0.014,
    )
    # Neat low-profile forward-swept fringe blending directly into the brow shell
    for ox, oy, oz, w in [
        (-0.036, -0.088, 0.056, 0.024),
        (-0.008, -0.095, 0.058, 0.026),
        (0.022, -0.092, 0.057, 0.024),
    ]:
        add_loft_curve(bm, [
            (ox - 0.005, oy + 0.038, oz + 0.024, w, 0.016),
            (ox + 0.004, oy + 0.006, oz + 0.010, w * 0.90, 0.013),
            (ox + 0.012, oy - 0.014, oz - 0.004, w * 0.35, 0.006),
        ], segs=5, mat_idx=0, axis="y")
    export_cosmetic(bm, "hair_short_crop", [hair_mat], smooth=True)


def build_swept_warrior(head_obj: bpy.types.Object, hair_origin: Vector, hair_mat: bpy.types.Material) -> None:
    bm = extract_skull_shell(
        head_obj, hair_origin, inflate=0.015,
        back_drop_z=1.515, front_min_z=1.612, side_min_z=1.568, thickness=0.018,
    )
    # Sleek low-profile swept-back layered ridges flowing over crown down the nape
    for ox, h_off in [(-0.044, 0.0), (-0.016, 0.008), (0.016, 0.008), (0.044, 0.0)]:
        add_loft_curve(bm, [
            (ox, -0.072, 0.076 + h_off, 0.022, 0.016),
            (ox * 1.04, 0.002, 0.104 + h_off, 0.025, 0.018),
            (ox * 1.08, 0.078, 0.068 + h_off * 0.5, 0.024, 0.018),
            (ox * 0.98, 0.104, -0.018, 0.021, 0.016),
            (ox * 0.85, 0.094, -0.092, 0.012, 0.010),
        ], segs=5, mat_idx=0, axis="y")
    export_cosmetic(bm, "hair_swept_warrior", [hair_mat], smooth=True)


def build_topknot(
    head_obj: bpy.types.Object,
    hair_origin: Vector,
    hair_mat: bpy.types.Material,
    tie_mat: bpy.types.Material,
) -> None:
    bm = extract_skull_shell(
        head_obj, hair_origin, inflate=0.009,
        back_drop_z=1.540, front_min_z=1.618, side_min_z=1.586, thickness=0.012,
    )
    # Leather hair band anchored right into upper-back crown surface
    add_loft_curve(bm, [
        (0.0, 0.048, 0.088, 0.028, 0.028),
        (0.0, 0.056, 0.110, 0.030, 0.030),
        (0.0, 0.058, 0.122, 0.026, 0.026),
    ], segs=8, mat_idx=1, axis="z")
    # Curved warrior topknot ponytail emerging tightly out of the leather tie
    add_loft_curve(bm, [
        (0.0, 0.054, 0.112, 0.024, 0.024),
        (0.0, 0.078, 0.150, 0.036, 0.030),
        (0.0, 0.118, 0.144, 0.032, 0.028),
        (0.0, 0.140, 0.104, 0.020, 0.018),
        (0.0, 0.136, 0.068, 0.007, 0.007),
    ], segs=7, mat_idx=0, axis="y")
    export_cosmetic(bm, "hair_topknot", [hair_mat, tie_mat], smooth=True)


def build_moustache(hair_mat: bpy.types.Material) -> None:
    """Handlebar moustache authored in FacialHairSocket-local space (front is -Y)."""
    bm = bmesh.new()
    for sx in (-1.0, 1.0):
        pts = [
            (sx * 0.002, -0.026, 0.004, 0.011, 0.010),
            (sx * 0.016, -0.028, 0.002, 0.012, 0.010),
            (sx * 0.034, -0.020, -0.008, 0.011, 0.009),
            (sx * 0.050, -0.008, -0.016, 0.009, 0.007),
            (sx * 0.060, 0.002, -0.010, 0.006, 0.005),
            (sx * 0.064, 0.006, -0.002, 0.003, 0.003),
        ]
        add_loft_curve(bm, pts, segs=6, mat_idx=0, axis="x")
    export_cosmetic(bm, "facial_hair_moustache", [hair_mat], smooth=False)


def run() -> None:
    print("=== BUILDING CHARACTER COSMETICS (SKULL-CONFORMING) ===")
    bpy.ops.wm.open_mainfile(filepath=str(CHAR_BLEND))
    head_obj = bpy.data.objects["BaseCharacter_Head"]
    hair_origin = bpy.data.objects["HairSocket"].matrix_world.translation.copy()

    hair_mat = make_material("Character_Hair", DEFAULT_HAIR_HEX, rough=0.80)
    tie_mat = make_material("Hair_Tie_Leather", "#5C3B24", rough=0.84)

    build_short_crop(head_obj, hair_origin, hair_mat)
    build_swept_warrior(head_obj, hair_origin, hair_mat)
    build_topknot(head_obj, hair_origin, hair_mat, tie_mat)
    build_moustache(hair_mat)


if __name__ == "__main__":
    run()
