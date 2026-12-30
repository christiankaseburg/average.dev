"""Procedural + hybrid low-poly modular Duel Arena kit generator for Palisade.

Builds 9 cohesive flat-shaded Mediterranean low-poly assets matching
`greek_wilderness`, `medieval_keep`, `wood_wall`, and `wood_tower`:
  1. duel_island_base        (Ø22.1m floating cliff underside, flat Z=0.000m deck top, roots)
  2. duel_pillar_banner      (4.2m fluted Doric column + bronze finial + crimson wind banner)
  3. duel_pillar_broken      (2.0m sheared fluted Doric column + fallen drum chunk)
  4. duel_crystal_pedestal   (1.65m Meshy-hybrid/procedural limestone pedestal + glowing crystal)
  5. duel_curb_arc           (3.15×0.62×0.58m carved low parapet wall segment)
  6. duel_stair_threshold    (2.9×1.2×0.12m low ring-out drop ledge framing N/S/E/W openings)
  7. duel_cliff_banner       (1.05×2.15m notched cliff-hanging crimson tapestry banner)
  8. duel_moss_edge_cluster  (faceted olive turf overhang cushions + trailing vines)
  9. duel_floating_shard     (1.4m angular floating limestone rock with mossy cap)

Run headlessly via CLI:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/build_duel_arena_kit.py
"""

from __future__ import annotations

import math
import random
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/maps/duel_arena"
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/maps/duel_arena"
MESHY_PEDESTAL_RAW = DEV_DIR / "meshy_pedestal_raw.glb"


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
    roughness: float = 0.88,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    double_sided: bool = False,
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
    mat.use_backface_culling = not double_sided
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


def finish_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    material: bpy.types.Material,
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
    obj.data.materials.append(material)
    return obj


def export_asset(objs: list[bpy.types.Object], name: str) -> None:
    DEV_DIR.mkdir(parents=True, exist_ok=True)
    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    blend_path = DEV_DIR / f"{name}.blend"
    glb_path = STAGING_DIR / f"{name}.glb"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    bpy.ops.export_scene.gltf(
        filepath=str(glb_path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    tri_count = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
    print(f"[DUEL KIT] Exported {name}: {tri_count} tris -> {glb_path.name}")


def add_cylinder(
    bm: bmesh.types.BMesh,
    r1: float,
    r2: float,
    depth: float,
    segments: int,
    z_center: float,
    x_offset: float = 0.0,
    y_offset: float = 0.0,
) -> None:
    mat = mathutils.Matrix.Translation((x_offset, y_offset, z_center))
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=depth,
        matrix=mat,
    )


def add_box(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    rot_euler: tuple[float, float, float] | None = None,
) -> None:
    mat = mathutils.Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ mathutils.Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat = mat @ mathutils.Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)


def add_branch_segment(
    bm: bmesh.types.BMesh,
    p0: tuple[float, float, float],
    p1: tuple[float, float, float],
    r1: float,
    r2: float,
    segments: int = 5,
) -> None:
    v0 = mathutils.Vector(p0)
    v1 = mathutils.Vector(p1)
    vec = v1 - v0
    if vec.length < 1e-4:
        return
    mid = (v0 + v1) * 0.5
    rot = vec.normalized().to_track_quat("Z", "X").to_matrix().to_4x4()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=vec.length,
        matrix=mathutils.Matrix.Translation(mid) @ rot,
    )


def build_duel_island_base() -> None:
    """Floating limestone island with strictly flat Z=0.000m top deck, beveled cornice, crags, and roots."""
    reset_scene()
    rng = random.Random(1301)
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.88)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.90)
    cliff_light = make_material("Cliff_Light", "#8f8576", 0.94)
    cliff_mid = make_material("Cliff_Mid", "#746b5d", 0.95)
    cliff_deep = make_material("Cliff_Deep", "#575046", 0.96)
    moss_light = make_material("Moss_Light", "#6c8444", 0.92)
    root_bark = make_material("Root_Bark", "#5e432c", 0.92)
    objs: list[bpy.types.Object] = []

    # 1. Flat walkable top slab (top face strictly flush at Z = 0.000m)
    bm_deck = bmesh.new()
    add_cylinder(bm_deck, r1=10.95, r2=10.85, depth=0.38, segments=32, z_center=-0.19)
    objs.append(finish_mesh("Island_DeckSlab", bm_deck, marble_sun))

    # 2. Stepped lower cornice collar
    bm_cornice = bmesh.new()
    add_cylinder(bm_cornice, r1=10.45, r2=11.08, depth=0.42, segments=28, z_center=-0.59)
    objs.append(finish_mesh("Island_Cornice", bm_cornice, marble_shade))

    # 3. Faceted rocky underside tiers tapering down to Z = -9.6m
    segs = 20
    tier_specs = [
        (-0.80, 10.65, 0.25),
        (-2.35, 9.55, 0.72),
        (-4.35, 7.65, 0.85),
        (-6.50, 5.10, 0.78),
        (-8.25, 2.45, 0.55),
    ]
    bm_cliff = bmesh.new()
    rings = []
    for t_idx, (z_base, r_base, jitter) in enumerate(tier_specs):
        ring = []
        phase = t_idx * 0.23
        for s in range(segs):
            ang = (s / segs) * math.tau + phase
            r = r_base + rng.uniform(-jitter, jitter)
            z = z_base + (rng.uniform(-0.35, 0.35) if t_idx > 0 else 0.0)
            ring.append(bm_cliff.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)

    # Top cap hidden inside cornice
    top_center = bm_cliff.verts.new((0.0, 0.0, -0.80))
    for s in range(segs):
        bm_cliff.faces.new((top_center, rings[0][s], rings[0][(s + 1) % segs]))

    # Side stratified facets
    for t in range(len(rings) - 1):
        for s in range(segs):
            s_next = (s + 1) % segs
            bm_cliff.faces.new((rings[t][s], rings[t + 1][s], rings[t + 1][s_next], rings[t][s_next]))

    # Bottom spire apex at exact Z = -9.60m
    apex = bm_cliff.verts.new((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), -9.60))
    last_ring = rings[-1]
    for s in range(segs):
        bm_cliff.faces.new((last_ring[s], apex, last_ring[(s + 1) % segs]))

    objs.append(finish_mesh("Island_CliffBody", bm_cliff, cliff_light))

    # 4. Chunky angular protruding crag facets for concept-art silhouette
    bm_crags_mid = bmesh.new()
    bm_crags_deep = bmesh.new()
    for i in range(28):
        ang = (i / 28.0) * math.tau + rng.uniform(-0.12, 0.12)
        tier_z = rng.uniform(-6.8, -1.2)
        radial_t = max(0.32, (tier_z + 9.4) / 8.6)
        rad = radial_t * 10.1 + rng.uniform(-0.2, 0.45)
        sx = rng.uniform(1.35, 2.35)
        sy = rng.uniform(1.1, 1.75)
        sz = rng.uniform(1.45, 2.65)
        target_bm = bm_crags_mid if i % 2 == 0 else bm_crags_deep
        ret = bmesh.ops.create_icosphere(target_bm, subdivisions=1, radius=1.0)
        rot = mathutils.Matrix.Rotation(ang + rng.uniform(-0.3, 0.3), 3, "Z")
        for v in ret["verts"]:
            p = mathutils.Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
            p = rot @ p
            v.co = (
                p.x + math.cos(ang) * rad,
                p.y + math.sin(ang) * rad,
                min(-0.82, p.z + tier_z),
            )
    objs.append(finish_mesh("Island_CragsMid", bm_crags_mid, cliff_mid))
    objs.append(finish_mesh("Island_CragsDeep", bm_crags_deep, cliff_deep))

    # 5. Subtle mossy upper rim lip wedges tucked directly under cornice
    bm_moss = bmesh.new()
    for i in range(14):
        ang = (i / 14.0) * math.tau + rng.uniform(-0.12, 0.12)
        rad = 10.65
        ret = bmesh.ops.create_icosphere(bm_moss, subdivisions=1, radius=1.0)
        sx = rng.uniform(0.9, 1.55)
        sy = rng.uniform(0.45, 0.72)
        sz = rng.uniform(0.26, 0.45)
        rot = mathutils.Matrix.Rotation(ang + math.pi * 0.5, 3, "Z")
        for v in ret["verts"]:
            p = rot @ mathutils.Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
            v.co = (
                p.x + math.cos(ang) * rad,
                p.y + math.sin(ang) * rad,
                min(-0.08, p.z - 0.34),
            )
    objs.append(finish_mesh("Island_RimMoss", bm_moss, moss_light))

    # 6. Gnarled trailing wooden roots cascading cleanly outside the cliff contour
    bm_roots = bmesh.new()
    for i in range(9):
        ang = (i / 9.0) * math.tau + rng.uniform(-0.18, 0.18)
        r0 = 10.35
        p0 = (math.cos(ang) * r0, math.sin(ang) * r0, -1.35)
        ang1 = ang + rng.uniform(-0.22, 0.22)
        p1 = (math.cos(ang1) * 9.25, math.sin(ang1) * 9.25, -3.55 + rng.uniform(-0.4, 0.3))
        ang2 = ang1 + rng.uniform(-0.26, 0.26)
        p2 = (math.cos(ang2) * 7.4, math.sin(ang2) * 7.4, -5.95 + rng.uniform(-0.5, 0.4))
        p3 = (math.cos(ang2 + 0.12) * 5.2, math.sin(ang2 + 0.12) * 5.2, -7.95 + rng.uniform(-0.4, 0.3))
        add_branch_segment(bm_roots, p0, p1, 0.26, 0.18)
        add_branch_segment(bm_roots, p1, p2, 0.18, 0.12)
        add_branch_segment(bm_roots, p2, p3, 0.12, 0.05)
        # Trailing hanging rootlet curving straight downward
        pf = (math.cos(ang1 - 0.18) * 9.45, math.sin(ang1 - 0.18) * 9.45, -5.6)
        add_branch_segment(bm_roots, p1, pf, 0.11, 0.035)
    objs.append(finish_mesh("Island_Roots", bm_roots, root_bark))

    export_asset(objs, "duel_island_base")


def build_banner_sheet(
    name: str,
    width: float,
    top_z: float,
    height: float,
    y_offset: float,
    mat_crimson: bpy.types.Material,
    mat_gold: bpy.types.Material,
    notched: bool = True,
) -> list[bpy.types.Object]:
    """Builds a subdivided hanging banner facing -Y (glTF +Z) so GPU wind ripples cleanly."""
    sub_x = 3
    sub_z = 8
    bm = bmesh.new()
    grid = []
    for iz in range(sub_z + 1):
        t_z = iz / sub_z
        z = top_z - t_z * height
        row = []
        for ix in range(sub_x + 1):
            t_x = ix / sub_x - 0.5
            x = t_x * width
            z_mod = z
            if notched and iz == sub_z and abs(t_x) < 0.25:
                z_mod += height * 0.11
            row.append(bm.verts.new((x, y_offset, z_mod)))
        grid.append(row)

    for iz in range(sub_z):
        for ix in range(sub_x):
            bm.faces.new((grid[iz][ix], grid[iz + 1][ix], grid[iz + 1][ix + 1], grid[iz][ix + 1]))

    banner_obj = finish_mesh(name, bm, mat_crimson)

    # Double-sided gold sun crest medallion + rays centered on cloth plane so both faces match
    bm_gold = bmesh.new()
    emblem_z = top_z - height * 0.42
    add_cylinder(bm_gold, r1=width * 0.18, r2=width * 0.18, depth=0.06, segments=8, z_center=0.0)
    bmesh.ops.rotate(
        bm_gold,
        matrix=mathutils.Matrix.Rotation(math.pi * 0.5, 3, "X"),
        verts=bm_gold.verts,
    )
    bmesh.ops.translate(bm_gold, vec=(0.0, y_offset, emblem_z), verts=bm_gold.verts)
    for ray in range(8):
        ang = (ray / 8.0) * math.tau
        rx = math.cos(ang) * width * 0.27
        rz = emblem_z + math.sin(ang) * width * 0.27
        add_box(bm_gold, (rx, y_offset, rz), (width * 0.14, 0.055, 0.035), (0.0, ang, 0.0))

    # Top crossbar trim bar
    add_box(bm_gold, (0.0, y_offset, top_z - 0.03), (width * 1.18, 0.055, 0.055))
    gold_obj = finish_mesh(f"{name}_Crest", bm_gold, mat_gold)
    return [banner_obj, gold_obj]


def build_duel_pillar_banner() -> None:
    """4.2m tall fluted Doric pillar with spear finial and wind-animated crimson banner."""
    reset_scene()
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.85)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.89)
    bronze = make_material("Bronze_Trim", "#b88b4a", 0.42, metallic=0.72)
    banner_crimson = make_material("Banner_Crimson", "#962b2b", 0.88, double_sided=True)
    banner_gold = make_material("Banner_Gold", "#d9a441", 0.58, metallic=0.35, double_sided=True)

    bm_sun = bmesh.new()
    bm_shade = bmesh.new()
    bm_bronze = bmesh.new()

    # Stepped square plinth
    add_box(bm_shade, (0.0, 0.0, 0.14), (1.02, 1.02, 0.28))
    add_box(bm_sun, (0.0, 0.0, 0.36), (0.86, 0.86, 0.16))
    # Molded collar + fluted 10-sided shaft
    add_cylinder(bm_shade, r1=0.42, r2=0.36, depth=0.18, segments=10, z_center=0.53)
    add_cylinder(bm_sun, r1=0.36, r2=0.31, depth=2.66, segments=10, z_center=1.95)
    # Capital abacus
    add_cylinder(bm_shade, r1=0.34, r2=0.46, depth=0.22, segments=10, z_center=3.39)
    add_box(bm_sun, (0.0, 0.0, 3.57), (0.94, 0.94, 0.16))
    # Bronze spear finial
    add_cylinder(bm_bronze, r1=0.18, r2=0.06, depth=0.16, segments=8, z_center=3.73)
    add_cylinder(bm_bronze, r1=0.09, r2=0.015, depth=0.42, segments=6, z_center=4.01)
    # Horizontal bronze banner crossbar extending toward -Y (glTF +Z, facing arena center)
    add_cylinder(bm_bronze, r1=0.04, r2=0.04, depth=0.46, segments=6, z_center=0.0)
    bmesh.ops.rotate(bm_bronze, matrix=mathutils.Matrix.Rotation(math.pi * 0.5, 3, "X"), verts=bm_bronze.verts[-14:])
    bmesh.ops.translate(bm_bronze, vec=(0.0, -0.38, 3.35), verts=bm_bronze.verts[-14:])

    objs = [
        finish_mesh("Pillar_Sun", bm_sun, marble_sun),
        finish_mesh("Pillar_Shade", bm_shade, marble_shade),
        finish_mesh("Pillar_Bronze", bm_bronze, bronze),
    ]
    objs.extend(
        build_banner_sheet(
            "Pillar_BannerCloth",
            width=0.72,
            top_z=3.34,
            height=1.74,
            y_offset=-0.54,
            mat_crimson=banner_crimson,
            mat_gold=banner_gold,
            notched=True,
        )
    )
    export_asset(objs, "duel_pillar_banner")


def build_duel_pillar_broken() -> None:
    """2.0m broken fluted Doric column with fallen drum fragment."""
    reset_scene()
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.86)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.90)

    bm_shade = bmesh.new()
    add_box(bm_shade, (0.0, 0.0, 0.14), (0.98, 0.98, 0.28))
    add_cylinder(bm_shade, r1=0.41, r2=0.35, depth=0.16, segments=10, z_center=0.50)

    # Fallen drum fragment beside plinth
    bm_frag = bmesh.new()
    add_cylinder(bm_frag, r1=0.25, r2=0.24, depth=0.34, segments=10, z_center=0.0)
    bmesh.ops.rotate(bm_frag, matrix=mathutils.Matrix.Rotation(math.radians(82), 3, "X"), verts=bm_frag.verts)
    for v in bm_frag.verts:
        v.co.x += 0.36
        v.co.y -= 0.38
        v.co.z = max(0.0, v.co.z + 0.22)

    bm_sun = bmesh.new()
    add_box(bm_sun, (0.0, 0.0, 0.35), (0.82, 0.82, 0.14))
    ret = bmesh.ops.create_cone(
        bm_sun,
        cap_ends=True,
        cap_tris=True,
        segments=10,
        radius1=0.35,
        radius2=0.32,
        depth=1.42,
        matrix=mathutils.Matrix.Translation((0.0, 0.0, 1.29)),
    )
    for v in ret["verts"]:
        if v.co.z > 1.8:
            v.co.z -= (v.co.x + 0.35) * 0.42
            v.co.z = min(2.0, v.co.z)

    # Combine shade parts
    tmp_mesh = bpy.data.meshes.new("_tmp_frag")
    bm_frag.to_mesh(tmp_mesh)
    bm_frag.free()
    bm_shade.from_mesh(tmp_mesh)
    bpy.data.meshes.remove(tmp_mesh)

    objs = [
        finish_mesh("BrokenPillar_Sun", bm_sun, marble_sun),
        finish_mesh("BrokenPillar_Shade", bm_shade, marble_shade),
    ]
    export_asset(objs, "duel_pillar_broken")


def build_duel_crystal_pedestal() -> None:
    """1.65m pedestal brazier: uses Meshy smart-topology base if present + emissive floating crystal."""
    reset_scene()
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.86)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.90)
    bronze = make_material("Bronze_Trim", "#b88b4a", 0.42, metallic=0.72)
    crystal_glow = make_material(
        "Duel_Crystal_Glow",
        "#fff7e6",
        roughness=0.18,
        metallic=0.05,
        emission_hex="#ffdf94",
        emission_strength=2.6,
    )
    objs: list[bpy.types.Object] = []
    used_meshy = False

    if MESHY_PEDESTAL_RAW.exists():
        try:
            bpy.ops.import_scene.gltf(filepath=str(MESHY_PEDESTAL_RAW))
            imported = [o for o in bpy.context.scene.objects if o.type == "MESH"]
            if imported:
                bpy.ops.object.select_all(action="DESELECT")
                for o in imported:
                    o.select_set(True)
                bpy.context.view_layer.objects.active = imported[0]
                if len(imported) > 1:
                    bpy.ops.object.join()
                base_obj = bpy.context.view_layer.objects.active
                base_obj.name = "Pedestal_MeshyBase"
                bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

                # Normalize to clean 1.05m pedestal height centered at XY=0, bottom Z=0
                coords = [base_obj.matrix_world @ mathutils.Vector(c) for c in base_obj.bound_box]
                min_x = min(c.x for c in coords)
                max_x = max(c.x for c in coords)
                min_y = min(c.y for c in coords)
                max_y = max(c.y for c in coords)
                min_z = min(c.z for c in coords)
                max_z = max(c.z for c in coords)
                h = max(0.01, max_z - min_z)
                scale_factor = 1.05 / h
                base_obj.scale = (scale_factor, scale_factor, scale_factor)
                bpy.ops.object.transform_apply(scale=True)
                coords = [base_obj.matrix_world @ mathutils.Vector(c) for c in base_obj.bound_box]
                cx = (min(c.x for c in coords) + max(c.x for c in coords)) * 0.5
                cy = (min(c.y for c in coords) + max(c.y for c in coords)) * 0.5
                bz = min(c.z for c in coords)
                base_obj.location = (-cx, -cy, -bz)
                bpy.ops.object.transform_apply(location=True)

                # Clean flat shading + Mediterranean limestone material
                if len(base_obj.data.polygons) > 1100:
                    mod = base_obj.modifiers.new("Decimate", type="DECIMATE")
                    mod.ratio = 900.0 / len(base_obj.data.polygons)
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                for poly in base_obj.data.polygons:
                    poly.use_smooth = False
                base_obj.data.materials.clear()
                base_obj.data.materials.append(marble_sun)
                objs.append(base_obj)
                used_meshy = True
                print("[DUEL KIT] Using Meshy smart-topology pedestal base (cleaned & flat-shaded).")
        except Exception as exc:
            print(f"[DUEL KIT] Meshy pedestal import failed ({exc}); using procedural fallback.")

    if not used_meshy:
        bm_sun = bmesh.new()
        bm_shade = bmesh.new()
        add_box(bm_shade, (0.0, 0.0, 0.12), (0.94, 0.94, 0.24))
        add_box(bm_sun, (0.0, 0.0, 0.56), (0.64, 0.64, 0.64))
        add_box(bm_shade, (0.0, 0.0, 0.96), (0.86, 0.86, 0.16))
        objs.append(finish_mesh("Pedestal_Sun", bm_sun, marble_sun))
        objs.append(finish_mesh("Pedestal_Shade", bm_shade, marble_shade))

    # Bronze cradle ring + crown prongs
    bm_bronze = bmesh.new()
    add_cylinder(bm_bronze, r1=0.28, r2=0.34, depth=0.10, segments=8, z_center=1.08)
    for i in range(4):
        ang = i * (math.pi * 0.5) + math.pi * 0.25
        add_box(
            bm_bronze,
            (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 1.22),
            (0.06, 0.06, 0.22),
            (math.sin(ang) * 0.25, -math.cos(ang) * 0.25, 0.0),
        )
    objs.append(finish_mesh("Pedestal_Bronze", bm_bronze, bronze))

    # Crisp faceted floating crystal orb reaching exact Z = 1.65m (separate emissive material for Bloom!)
    bm_crystal = bmesh.new()
    add_cylinder(bm_crystal, r1=0.21, r2=0.02, depth=0.34, segments=6, z_center=1.48)
    add_cylinder(bm_crystal, r1=0.04, r2=0.21, depth=0.18, segments=6, z_center=1.22)
    objs.append(finish_mesh("Pedestal_Crystal_Glow", bm_crystal, crystal_glow))

    export_asset(objs, "duel_crystal_pedestal")


def build_duel_curb_arc() -> None:
    """3.15×0.62×0.58m carved low limestone parapet segment."""
    reset_scene()
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.86)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.90)

    bm_sun = bmesh.new()
    bm_shade = bmesh.new()
    # Base footing
    add_box(bm_shade, (0.0, 0.0, 0.09), (3.15, 0.62, 0.18))
    # Main sculpted wall body
    add_box(bm_sun, (0.0, 0.0, 0.31), (3.02, 0.48, 0.28))
    # Three vertical stone pilasters for crisp visual rhythm
    for px in (-1.38, 0.0, 1.38):
        add_box(bm_shade, (px, 0.0, 0.31), (0.34, 0.56, 0.30))
    # Overhanging chamfered capstone
    add_box(bm_sun, (0.0, 0.0, 0.51), (3.15, 0.60, 0.14))

    objs = [
        finish_mesh("Curb_Sun", bm_sun, marble_sun),
        finish_mesh("Curb_Shade", bm_shade, marble_shade),
    ]
    export_asset(objs, "duel_curb_arc")


def build_duel_stair_threshold() -> None:
    """2.9×1.2×0.12m low-profile stepped limestone ledge framing ring-out drop zones."""
    reset_scene()
    marble_sun = make_material("Marble_Sun", "#cfc5b2", 0.88)
    marble_shade = make_material("Marble_Shade", "#b2a792", 0.91)

    bm_sun = bmesh.new()
    bm_shade = bmesh.new()
    add_box(bm_sun, (0.0, -0.15, 0.03), (2.9, 0.9, 0.06))
    add_box(bm_shade, (0.0, 0.42, 0.015), (2.7, 0.36, 0.03))
    # Small corner curb stops framing the drop lane
    add_box(bm_shade, (-1.36, 0.0, 0.06), (0.18, 0.95, 0.12))
    add_box(bm_shade, (1.36, 0.0, 0.06), (0.18, 0.95, 0.12))

    objs = [
        finish_mesh("Threshold_Sun", bm_sun, marble_sun),
        finish_mesh("Threshold_Shade", bm_shade, marble_shade),
    ]
    export_asset(objs, "duel_stair_threshold")


def build_duel_cliff_banner() -> None:
    """1.05×2.15m notched crimson banner hanging down from Z=0.0 on the island cliff face."""
    reset_scene()
    banner_crimson = make_material("Banner_Crimson", "#962b2b", 0.88, double_sided=True)
    banner_gold = make_material("Banner_Gold", "#d9a441", 0.58, metallic=0.35, double_sided=True)
    objs = build_banner_sheet(
        "Cliff_BannerCloth",
        width=1.05,
        top_z=0.0,
        height=2.15,
        y_offset=0.0,
        mat_crimson=banner_crimson,
        mat_gold=banner_gold,
        notched=True,
    )
    export_asset(objs, "duel_cliff_banner")


def build_duel_moss_edge_cluster() -> None:
    """Faceted olive moss overhang cushions + low-poly hanging vine tendrils."""
    reset_scene()
    rng = random.Random(1309)
    moss_light = make_material("Moss_Light", "#6c8444", 0.90)
    moss_dark = make_material("Moss_Dark", "#516731", 0.92)

    bm_l = bmesh.new()
    bm_d = bmesh.new()
    cushions = [
        ((0.0, 0.0, -0.05), (0.72, 0.42, 0.24), bm_l),
        ((-0.58, 0.08, -0.11), (0.48, 0.36, 0.22), bm_d),
        ((0.55, 0.05, -0.13), (0.52, 0.34, 0.24), bm_l),
        ((0.12, 0.14, -0.26), (0.44, 0.30, 0.22), bm_d),
    ]
    for pos, scale, bm in cushions:
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in ret["verts"]:
            v.co.x = v.co.x * scale[0] + pos[0] + rng.uniform(-0.04, 0.04)
            v.co.y = v.co.y * scale[1] + pos[1] + rng.uniform(-0.03, 0.03)
            v.co.z = v.co.z * scale[2] + pos[2] + rng.uniform(-0.03, 0.03)

    # Trailing vine tendrils hanging clearly OUTSIDE the cornice edge
    for idx, vx in enumerate((-0.46, -0.12, 0.24, 0.56)):
        length = rng.uniform(1.15, 1.95)
        sway = rng.uniform(-0.08, 0.08)
        p0 = (vx, 0.48, -0.14)
        p1 = (vx + sway, 0.62, -0.14 - length * 0.5)
        p2 = (vx - sway * 0.6, 0.56, -0.14 - length)
        target = bm_d if idx % 2 == 0 else bm_l
        add_branch_segment(target, p0, p1, 0.068, 0.048, segments=4)
        add_branch_segment(target, p1, p2, 0.048, 0.022, segments=4)

    objs = [
        finish_mesh("Moss_LightCluster", bm_l, moss_light),
        finish_mesh("Moss_DarkCluster", bm_d, moss_dark),
    ]
    export_asset(objs, "duel_moss_edge_cluster")


def build_duel_floating_shard() -> None:
    """1.4m sculpted angular floating limestone rock with mossy cap, centered at origin."""
    reset_scene()
    rng = random.Random(1311)
    cliff_light = make_material("Cliff_Light", "#8f8576", 0.94)
    moss_light = make_material("Moss_Light", "#6c8444", 0.92)

    bm_rock = bmesh.new()
    ret = bmesh.ops.create_icosphere(bm_rock, subdivisions=1, radius=1.0)
    for v in ret["verts"]:
        v.co.x *= 0.68 + rng.uniform(-0.08, 0.08)
        v.co.y *= 0.62 + rng.uniform(-0.08, 0.08)
        if v.co.z > 0.0:
            v.co.z *= 0.42
        else:
            v.co.z *= 0.92 + rng.uniform(-0.1, 0.1)

    bm_moss = bmesh.new()
    ret_m = bmesh.ops.create_icosphere(bm_moss, subdivisions=1, radius=1.0)
    for v in ret_m["verts"]:
        v.co.x *= 0.56
        v.co.y *= 0.50
        v.co.z = v.co.z * 0.15 + 0.36

    objs = [
        finish_mesh("Shard_Rock", bm_rock, cliff_light),
        finish_mesh("Shard_MossCap", bm_moss, moss_light),
    ]
    export_asset(objs, "duel_floating_shard")


def build_all() -> None:
    build_duel_island_base()
    build_duel_pillar_banner()
    build_duel_pillar_broken()
    build_duel_crystal_pedestal()
    build_duel_curb_arc()
    build_duel_stair_threshold()
    build_duel_cliff_banner()
    build_duel_moss_edge_cluster()
    build_duel_floating_shard()
    print("[DUEL KIT] All 9 modular Duel Arena assets exported.")


if __name__ == "__main__":
    build_all()
