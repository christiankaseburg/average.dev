"""Procedural low-poly Greek/Mediterranean Wilderness asset kit generator for Palisade.

Can be executed either inside live Blender via the Blender MCP server (`execute_blender_code`)
or headlessly via CLI:
  blender --background --python-exit-code 1 --python apps/palisade-web/blender/build_greek_wilderness_kit.py

Outputs 10 clean single-asset `.blend` files (faceted low-poly, centered X/Y, bottom flush Z=0,
warm Mediterranean Principled BSDF materials) to:
  apps/palisade-web/assets/development/maps/greek_wilderness/<asset_id>.blend
"""

from __future__ import annotations

import math
import random
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3] if "__file__" in globals() else Path(
    "/Users/christiankaseburg/Documents/projects/personal/average.dev"
)
OUT_DIR = REPO_ROOT / "apps/palisade-web/assets/development/maps/greek_wilderness"


def hex_to_linear_rgba(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r = srgb_to_lin(int(h[0:2], 16) / 255.0)
    g = srgb_to_lin(int(h[2:4], 16) / 255.0)
    b = srgb_to_lin(int(h[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


def make_material(name: str, hex_color: str, roughness: float = 0.86) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    return mat


def reset_scene() -> None:
    scene = bpy.context.scene
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for light in list(bpy.data.lights):
        if light.users == 0:
            bpy.data.lights.remove(light)
    _ = scene


def finalize_and_save(objs: list[bpy.types.Object], asset_id: str, center_xy: bool = True) -> None:
    bpy.context.view_layer.update()
    for obj in objs:
        obj.hide_viewport = False
        obj.hide_select = False
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        with bpy.context.temp_override(
            active_object=objs[0],
            selected_objects=objs,
            selected_editable_objects=objs,
        ):
            bpy.ops.object.join()
    target = bpy.context.view_layer.objects.active
    target.name = asset_id
    target.data.name = asset_id
    with bpy.context.temp_override(
        active_object=target,
        selected_objects=[target],
        selected_editable_objects=[target],
    ):
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Faceted low-poly aesthetic
    for poly in target.data.polygons:
        poly.use_smooth = False

    # Triangulate cleanly for predictable triangle budgets
    bm = bmesh.new()
    bm.from_mesh(target.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(target.data)
    bm.free()

    bpy.context.view_layer.update()
    xs, ys, zs = [], [], []
    for corner in target.bound_box:
        pt = target.matrix_world @ mathutils.Vector(corner)
        xs.append(pt.x)
        ys.append(pt.y)
        zs.append(pt.z)
    cx = (min(xs) + max(xs)) * 0.5 if center_xy else 0.0
    cy = (min(ys) + max(ys)) * 0.5 if center_xy else 0.0
    min_z = min(zs)
    target.location = (-cx, -cy, -min_z)
    with bpy.context.temp_override(
        active_object=target,
        selected_objects=[target],
        selected_editable_objects=[target],
    ):
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    tris = sum(max(0, len(p.vertices) - 2) for p in target.data.polygons)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_file = OUT_DIR / f"{asset_id}.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_file), compress=True)
    print(f"[KIT] Saved {asset_id}.blend | tris={tris} | dims=({max(xs)-min(xs):.2f}, {max(ys)-min(ys):.2f}, {max(zs)-min(zs):.2f})m")


def create_mesh_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def jitter_verts(bm: bmesh.types.BMesh, rng: random.Random, amp_xy: float, amp_z: float, min_z: float | None = None) -> None:
    for v in bm.verts:
        if min_z is not None and v.co.z <= min_z:
            continue
        v.co.x += rng.uniform(-amp_xy, amp_xy)
        v.co.y += rng.uniform(-amp_xy, amp_xy)
        v.co.z += rng.uniform(-amp_z, amp_z)


def build_tree_olive() -> None:
    reset_scene()
    rng = random.Random(101)
    bark = make_material("Olive_Bark", "#5e432c", 0.92)
    leaf_a = make_material("Olive_Leaf_Light", "#6f8646", 0.88)
    leaf_b = make_material("Olive_Leaf_Dark", "#556b34", 0.90)
    objs = []

    # Main gnarled trunk with flared base
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=7, radius1=0.42, radius2=0.22, depth=2.55)
    for v in bm.verts:
        v.co.z += 1.275
        if v.co.z > 0.6:
            v.co.x += math.sin(v.co.z * 0.9) * 0.14
            v.co.y += math.cos(v.co.z * 0.7) * 0.08
    objs.append(create_mesh_obj("Trunk", bm, bark))

    # 3 primary spreading limbs
    limbs = [
        ((0.1, 0.0, 2.1), (0.65, 0.35, 3.05), 0.16, 0.08),
        ((-0.05, 0.05, 2.2), (-0.7, 0.25, 3.15), 0.15, 0.08),
        ((0.0, -0.05, 2.25), (0.08, -0.72, 3.1), 0.15, 0.08),
    ]
    for idx, (p0, p1, r1, r2) in enumerate(limbs):
        v0 = mathutils.Vector(p0)
        v1 = mathutils.Vector(p1)
        vec = v1 - v0
        mid = (v0 + v1) * 0.5
        bm_l = bmesh.new()
        bmesh.ops.create_cone(bm_l, cap_ends=True, cap_tris=True, segments=6, radius1=r1, radius2=r2, depth=vec.length)
        rot = vec.normalized().to_track_quat("Z", "X").to_matrix().to_4x4()
        bmesh.ops.transform(bm_l, matrix=mathutils.Matrix.Translation(mid) @ rot, verts=bm_l.verts)
        objs.append(create_mesh_obj(f"Limb_{idx}", bm_l, bark))

    # 5 faceted olive foliage crown puffs
    clusters = [
        ((0.0, 0.0, 3.85), (1.35, 1.25, 0.95), leaf_a),
        ((0.88, 0.42, 3.35), (0.95, 0.88, 0.72), leaf_b),
        ((-0.9, 0.32, 3.4), (0.96, 0.85, 0.7), leaf_a),
        ((0.15, -0.88, 3.35), (0.92, 0.9, 0.68), leaf_b),
        ((-0.25, 0.65, 3.65), (0.78, 0.76, 0.62), leaf_b),
    ]
    for idx, (pos, scale, mat) in enumerate(clusters):
        bm_c = bmesh.new()
        bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=1.0)
        for v in bm_c.verts:
            v.co.x = v.co.x * scale[0] + rng.uniform(-0.1, 0.1) + pos[0]
            v.co.y = v.co.y * scale[1] + rng.uniform(-0.1, 0.1) + pos[1]
            v.co.z = v.co.z * scale[2] + rng.uniform(-0.08, 0.08) + pos[2]
        objs.append(create_mesh_obj(f"Crown_{idx}", bm_c, mat))

    finalize_and_save(objs, "tree_olive")


def build_tree_pine() -> None:
    reset_scene()
    rng = random.Random(202)
    bark = make_material("Pine_Bark", "#543a24", 0.92)
    needle_a = make_material("Pine_Leaf_A", "#3f5e3b", 0.88)
    needle_b = make_material("Pine_Leaf_B", "#4e7048", 0.88)
    objs = []

    bm_t = bmesh.new()
    bmesh.ops.create_cone(bm_t, cap_ends=True, cap_tris=True, segments=7, radius1=0.34, radius2=0.14, depth=2.6)
    for v in bm_t.verts:
        v.co.z += 1.3
    objs.append(create_mesh_obj("Trunk", bm_t, bark))

    tiers = [
        (2.45, 1.48, 0.22, 1.55, 8, needle_a),
        (3.25, 1.24, 0.18, 1.45, 8, needle_b),
        (4.05, 0.96, 0.12, 1.35, 7, needle_a),
        (4.80, 0.64, 0.04, 1.25, 6, needle_b),
    ]
    for idx, (base_z, r1, r2, h, segs, mat) in enumerate(tiers):
        bm_c = bmesh.new()
        bmesh.ops.create_cone(bm_c, cap_ends=True, cap_tris=True, segments=segs, radius1=r1, radius2=r2, depth=h)
        for v in bm_c.verts:
            v.co.z += base_z + h * 0.5
            if v.co.z < base_z + 0.35:
                v.co.x *= rng.uniform(0.92, 1.08)
                v.co.y *= rng.uniform(0.92, 1.08)
                v.co.z += rng.uniform(-0.1, 0.08)
        rot_z = idx * 0.45
        bmesh.ops.rotate(bm_c, matrix=mathutils.Matrix.Rotation(rot_z, 3, "Z"), verts=bm_c.verts)
        objs.append(create_mesh_obj(f"Tier_{idx}", bm_c, mat))

    finalize_and_save(objs, "tree_pine")


def build_tree_stump() -> None:
    reset_scene()
    rng = random.Random(303)
    bark = make_material("Stump_Bark", "#66482e", 0.92)
    heart = make_material("Stump_Heartwood", "#c9a87a", 0.85)
    objs = []

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=8, radius1=0.46, radius2=0.31, depth=0.65)
    for v in bm.verts:
        v.co.z += 0.325
        if v.co.z < 0.08:
            ang = math.atan2(v.co.y, v.co.x)
            flare = 1.0 + 0.22 * math.cos(ang * 4.0)
            v.co.x *= flare
            v.co.y *= flare
        else:
            v.co.x += rng.uniform(-0.02, 0.02)
            v.co.y += rng.uniform(-0.02, 0.02)
    objs.append(create_mesh_obj("StumpBody", bm, bark))

    bm_top = bmesh.new()
    bmesh.ops.create_cone(bm_top, cap_ends=True, cap_tris=True, segments=8, radius1=0.28, radius2=0.28, depth=0.04)
    for v in bm_top.verts:
        v.co.z += 0.65
    objs.append(create_mesh_obj("StumpTop", bm_top, heart))

    finalize_and_save(objs, "tree_stump")


def build_rock_boulder() -> None:
    reset_scene()
    rng = random.Random(404)
    rock_a = make_material("Boulder_Light", "#958d7f", 0.92)
    rock_b = make_material("Boulder_Dark", "#756e62", 0.94)
    objs = []

    blobs = [
        ((0.0, 0.0, 0.62), (0.95, 0.82, 0.72), rock_a),
        ((0.52, -0.28, 0.38), (0.58, 0.52, 0.44), rock_b),
        ((-0.55, 0.25, 0.35), (0.52, 0.48, 0.4), rock_b),
    ]
    for idx, (pos, scale, mat) in enumerate(blobs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in bm.verts:
            v.co.x = v.co.x * scale[0] + rng.uniform(-0.11, 0.11) + pos[0]
            v.co.y = v.co.y * scale[1] + rng.uniform(-0.11, 0.11) + pos[1]
            v.co.z = max(0.0, v.co.z * scale[2] + rng.uniform(-0.08, 0.08) + pos[2])
        objs.append(create_mesh_obj(f"Boulder_{idx}", bm, mat))

    finalize_and_save(objs, "rock_boulder")


def build_stone_rubble() -> None:
    reset_scene()
    rng = random.Random(505)
    rock_a = make_material("Rubble_Light", "#9d9586", 0.93)
    rock_b = make_material("Rubble_Dark", "#7a7367", 0.94)
    objs = []
    chunks = [
        ((0.0, 0.0, 0.12), (0.34, 0.26, 0.18), rock_a),
        ((0.42, 0.18, 0.09), (0.24, 0.22, 0.13), rock_b),
        ((-0.36, 0.24, 0.10), (0.26, 0.20, 0.15), rock_a),
        ((-0.24, -0.32, 0.08), (0.22, 0.19, 0.12), rock_b),
        ((0.28, -0.30, 0.07), (0.19, 0.16, 0.10), rock_a),
    ]
    for idx, (pos, scale, mat) in enumerate(chunks):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in bm.verts:
            v.co.x = v.co.x * scale[0] + rng.uniform(-0.04, 0.04) + pos[0]
            v.co.y = v.co.y * scale[1] + rng.uniform(-0.04, 0.04) + pos[1]
            v.co.z = max(0.0, v.co.z * scale[2] + rng.uniform(-0.02, 0.03) + pos[2])
        objs.append(create_mesh_obj(f"Chunk_{idx}", bm, mat))

    finalize_and_save(objs, "stone_rubble")


def build_olive_shrub() -> None:
    reset_scene()
    rng = random.Random(606)
    leaf_a = make_material("Shrub_Light", "#677f40", 0.90)
    leaf_b = make_material("Shrub_Dark", "#516731", 0.92)
    objs = []
    puffs = [
        ((0.0, 0.0, 0.28), (0.48, 0.44, 0.34), leaf_a),
        ((0.32, 0.18, 0.22), (0.32, 0.30, 0.25), leaf_b),
        ((-0.30, -0.15, 0.21), (0.30, 0.28, 0.24), leaf_b),
        ((-0.14, 0.28, 0.20), (0.28, 0.26, 0.22), leaf_a),
    ]
    for idx, (pos, scale, mat) in enumerate(puffs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in bm.verts:
            v.co.x = v.co.x * scale[0] + rng.uniform(-0.05, 0.05) + pos[0]
            v.co.y = v.co.y * scale[1] + rng.uniform(-0.05, 0.05) + pos[1]
            v.co.z = max(0.0, v.co.z * scale[2] + rng.uniform(-0.04, 0.04) + pos[2])
        objs.append(create_mesh_obj(f"Puff_{idx}", bm, mat))

    finalize_and_save(objs, "olive_shrub")


def build_grass_tuft() -> None:
    reset_scene()
    rng = random.Random(707)
    blade_a = make_material("Grass_Light", "#7f994a", 0.90)
    blade_b = make_material("Grass_Dark", "#637c39", 0.92)
    objs = []
    for i in range(7):
        angle = (i / 7.0) * math.tau + rng.uniform(-0.2, 0.2)
        dist = rng.uniform(0.05, 0.20)
        h = rng.uniform(0.24, 0.38)
        w = rng.uniform(0.07, 0.11)
        lean = rng.uniform(0.18, 0.42)
        bm = bmesh.new()
        v0 = bm.verts.new((-w, 0.0, 0.0))
        v1 = bm.verts.new((w, 0.0, 0.0))
        v2 = bm.verts.new((0.0, lean * h, h))
        bm.faces.new((v0, v1, v2))
        rot = mathutils.Matrix.Rotation(angle, 4, "Z")
        trans = mathutils.Matrix.Translation((math.cos(angle) * dist, math.sin(angle) * dist, 0.0))
        bmesh.ops.transform(bm, matrix=trans @ rot, verts=bm.verts)
        objs.append(create_mesh_obj(f"Blade_{i}", bm, blade_a if i % 2 == 0 else blade_b))

    finalize_and_save(objs, "grass_tuft")


def build_stone_path_slab() -> None:
    reset_scene()
    rng = random.Random(808)
    slab_a = make_material("Slab_Warm", "#c2b6a0", 0.92)
    slab_b = make_material("Slab_Shade", "#aba08a", 0.94)
    objs = []
    slabs = [
        ((-0.30, 0.22), 0.38, 0.30, 0.05, slab_a),
        ((0.28, 0.18), 0.34, 0.28, 0.045, slab_b),
        ((-0.18, -0.28), 0.36, 0.26, 0.045, slab_b),
        ((0.32, -0.24), 0.30, 0.24, 0.04, slab_a),
    ]
    for idx, ((cx, cy), rx, ry, h, mat) in enumerate(slabs):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=6, radius1=1.0, radius2=0.92, depth=h)
        for v in bm.verts:
            v.co.x = v.co.x * rx + rng.uniform(-0.03, 0.03) + cx
            v.co.y = v.co.y * ry + rng.uniform(-0.03, 0.03) + cy
            v.co.z += h * 0.5
        objs.append(create_mesh_obj(f"Slab_{idx}", bm, mat))

    finalize_and_save(objs, "stone_path_slab")


def build_ruin_pillar() -> None:
    reset_scene()
    stone_a = make_material("Marble_Sun", "#cfc5b2", 0.85)
    stone_b = make_material("Marble_Shade", "#b2a792", 0.89)
    objs = []

    # Square base plinth
    bm_base = bmesh.new()
    bmesh.ops.create_cube(bm_base, size=1.0)
    for v in bm_base.verts:
        v.co.x *= 1.12
        v.co.y *= 1.12
        v.co.z = (v.co.z + 0.5) * 0.38
    objs.append(create_mesh_obj("Plinth", bm_base, stone_b))

    # Molded collar
    bm_ring = bmesh.new()
    bmesh.ops.create_cone(bm_ring, cap_ends=True, cap_tris=True, segments=10, radius1=0.52, radius2=0.44, depth=0.22)
    for v in bm_ring.verts:
        v.co.z += 0.49
    objs.append(create_mesh_obj("Collar", bm_ring, stone_a))

    # Fluted broken Doric shaft
    bm_shaft = bmesh.new()
    bmesh.ops.create_cone(bm_shaft, cap_ends=True, cap_tris=True, segments=12, radius1=0.42, radius2=0.37, depth=2.3)
    for v in bm_shaft.verts:
        v.co.z += 1.75
        if v.co.z > 2.6:
            # Diagonal broken top edge
            v.co.z -= (v.co.x + 0.4) * 0.42
    objs.append(create_mesh_obj("Shaft", bm_shaft, stone_a))

    # Small fallen drum fragment at foot
    bm_frag = bmesh.new()
    bmesh.ops.create_cone(bm_frag, cap_ends=True, cap_tris=True, segments=10, radius1=0.28, radius2=0.26, depth=0.28)
    bmesh.ops.rotate(bm_frag, matrix=mathutils.Matrix.Rotation(math.radians(82), 3, "X"), verts=bm_frag.verts)
    for v in bm_frag.verts:
        v.co.x += 0.42
        v.co.y -= 0.44
        v.co.z = max(0.0, v.co.z + 0.24)
    objs.append(create_mesh_obj("Fragment", bm_frag, stone_b))

    finalize_and_save(objs, "ruin_pillar")


def build_border_cliff() -> None:
    reset_scene()
    rng = random.Random(909)
    rock = make_material("Cliff_Rock", "#8f8576", 0.94)
    rock_dark = make_material("Cliff_Dark", "#70685b", 0.95)
    cap = make_material("Cliff_Grass", "#6c8444", 0.90)
    objs = []

    # Main 4.0m wide straight-ended stratified wall block
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        orig_x = v.co.x
        v.co.x = orig_x * 4.0
        v.co.y = v.co.y * 1.55
        v.co.z = (v.co.z + 0.5) * 2.42
        # Keep X ends flush at ±2.0 for seamless perimeter tiling
        if abs(orig_x) < 0.49:
            v.co.y += rng.uniform(-0.14, 0.14)
            if v.co.z > 0.2:
                v.co.z += rng.uniform(-0.12, 0.16)
        # Slight inward slope toward top
        t = v.co.z / 2.42
        v.co.y *= (1.0 - t * 0.18)
    objs.append(create_mesh_obj("CliffBody", bm, rock))

    # Front crag facets for depth
    crags = [
        ((-1.1, -0.58, 0.72), (0.72, 0.34, 0.82)),
        ((0.15, -0.62, 0.88), (0.85, 0.38, 0.96)),
        ((1.22, -0.55, 0.65), (0.64, 0.32, 0.76)),
    ]
    for idx, (pos, scale) in enumerate(crags):
        bm_c = bmesh.new()
        bmesh.ops.create_icosphere(bm_c, subdivisions=1, radius=1.0)
        for v in bm_c.verts:
            v.co.x = max(-1.98, min(1.98, v.co.x * scale[0] + pos[0]))
            v.co.y = v.co.y * scale[1] + pos[1]
            v.co.z = max(0.0, v.co.z * scale[2] + pos[2])
        objs.append(create_mesh_obj(f"Crag_{idx}", bm_c, rock_dark))

    # Grassy cap flush across top edge
    bm_cap = bmesh.new()
    bmesh.ops.create_cube(bm_cap, size=1.0)
    bmesh.ops.subdivide_edges(bm_cap, edges=bm_cap.edges[:], cuts=2, use_grid_fill=True)
    for v in bm_cap.verts:
        orig_x = v.co.x
        v.co.x = orig_x * 4.0
        v.co.y = v.co.y * 1.42
        v.co.z = 2.38 + (v.co.z + 0.5) * 0.22
        if abs(orig_x) < 0.49 and v.co.z > 2.45:
            v.co.z += rng.uniform(-0.04, 0.08)
    objs.append(create_mesh_obj("GrassCap", bm_cap, cap))

    finalize_and_save(objs, "border_cliff", center_xy=False)


def build_all() -> None:
    builders = [
        build_tree_olive,
        build_tree_pine,
        build_tree_stump,
        build_rock_boulder,
        build_stone_rubble,
        build_olive_shrub,
        build_grass_tuft,
        build_stone_path_slab,
        build_ruin_pillar,
        build_border_cliff,
    ]
    for fn in builders:
        fn()
    print("[KIT] All 10 Greek Wilderness .blend files generated.")


if __name__ == "__main__":
    build_all()
