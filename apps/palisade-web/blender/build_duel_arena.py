"""Normalize and preview both Meshy AI Floating Duel Platform variants (Option A & Option B).

Runs headless via:
  /opt/homebrew/bin/blender --background --python apps/palisade-web/blender/build_duel_arena.py
"""

import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[3]
RAW_DIR = REPO_ROOT / "apps/palisade-web/assets-src/raw"
OUT_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/maps/duel_arena"
PREVIEW_DIR = Path(
    "/Users/christiankaseburg/.gemini/antigravity/brain/73985189-2adb-4fa3-bb72-7664fc57756e/scratch/duel_arena"
)

TARGET_DECK_RADIUS_METERS = 11.2
VARIANTS = [
    ("duel_platform_option_a_raw.glb", "duel_platform_option_a.glb", "duel_option_a_preview.png"),
    ("duel_platform_option_b_raw.glb", "duel_platform_option_b.glb", "duel_option_b_preview.png"),
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def collect_world_verts(objs):
    verts = []
    for obj in objs:
        if obj.type != "MESH":
            continue
        mw = obj.matrix_world
        for v in obj.data.vertices:
            verts.append(mw @ v.co)
    return verts


def find_deck_z(verts):
    """Find the dominant horizontal fighting terrace elevation near the upper middle."""
    if not verts:
        return 0.0
    zs = [v.z for v in verts]
    z_min, z_max = min(zs), max(zs)
    height = max(1e-4, z_max - z_min)

    # Search in the upper-middle band [35%..80%] of height where the stone deck sits
    # (above the rocky crag underside, below the tall pillar tops).
    bins = 60
    counts = [0] * bins
    lo = z_min + height * 0.35
    hi = z_min + height * 0.80
    span = max(1e-4, hi - lo)
    for v in verts:
        if lo <= v.z <= hi:
            idx = min(bins - 1, max(0, int((v.z - lo) / span * bins)))
            counts[idx] += 1

    best_idx = max(range(bins), key=lambda i: counts[i])
    return lo + (best_idx + 0.5) / bins * span


def compute_horizontal_radius(verts, z_center, z_tol):
    radii = []
    for v in verts:
        if abs(v.z - z_center) <= z_tol:
            radii.append(math.hypot(v.x, v.y))
    if not radii:
        radii = [math.hypot(v.x, v.y) for v in verts]
    radii.sort()
    # Use 96th percentile to avoid tiny protruding roots or loose hanging vines skewing radius
    return radii[min(len(radii) - 1, int(len(radii) * 0.96))]


def soften_materials():
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED":
                if "Roughness" in node.inputs and not node.inputs["Roughness"].is_linked:
                    node.inputs["Roughness"].default_value = max(
                        0.82, node.inputs["Roughness"].default_value
                    )
                if "Specular IOR Level" in node.inputs:
                    node.inputs["Specular IOR Level"].default_value = 0.25


def render_preview(preview_path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 400
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(preview_path)

    # Sky background color matching Mediterranean theme
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.42, 0.67, 0.88, 1.0)
        bg.inputs[1].default_value = 1.15

    # Camera 3/4 view showing deck + underside rock crag + banners
    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 38
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (24.0, -24.0, 15.0)
    direction = Vector((0.0, 0.0, -1.5)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    # Key sun + cool fill
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    scene.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(38))

    bpy.ops.render.render(write_still=True)


def process_variant(raw_name, out_name, preview_name):
    raw_path = RAW_DIR / raw_name
    out_path = OUT_DIR / out_name
    preview_path = PREVIEW_DIR / preview_name
    if not raw_path.exists():
        print(f"SKIP missing: {raw_path}")
        return

    clear_scene()
    bpy.ops.import_scene.gltf(filepath=str(raw_path))
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        print(f"ERROR no meshes in {raw_path}")
        return

    # Measure raw bounds
    raw_verts = collect_world_verts(meshes)
    xs = [v.x for v in raw_verts]
    ys = [v.y for v in raw_verts]
    zs = [v.z for v in raw_verts]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    deck_z = find_deck_z(raw_verts)
    raw_height = max(1e-4, max(zs) - min(zs))
    raw_radius = max(1e-4, compute_horizontal_radius(raw_verts, deck_z, raw_height * 0.06))
    scale = TARGET_DECK_RADIUS_METERS / raw_radius

    # Apply uniform transform via parent empty so all sub-meshes move cleanly
    root = bpy.data.objects.new("ArenaRoot", None)
    bpy.context.scene.collection.objects.link(root)
    for obj in list(bpy.context.scene.objects):
        if obj != root and obj.parent is None:
            obj.parent = root

    root.scale = (scale, scale, scale)
    root.location = (-cx * scale, -cy * scale, -deck_z * scale)
    bpy.context.view_layer.update()

    # Apply transforms on meshes & remove temp root
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.data.objects.remove(root, do_unlink=True)

    soften_materials()

    # Print final normalized bounds
    final_verts = collect_world_verts(meshes)
    fxs = [v.x for v in final_verts]
    fys = [v.y for v in final_verts]
    fzs = [v.z for v in final_verts]
    print(
        f"NORMALIZED {out_name}: "
        f"deck_z_raw={deck_z:.3f} raw_r={raw_radius:.3f} scale={scale:.3f} | "
        f"W={max(fxs)-min(fxs):.2f} D={max(fys)-min(fys):.2f} H={max(fzs)-min(fzs):.2f} | "
        f"minZ={min(fzs):.2f} maxZ={max(fzs):.2f}"
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        use_selection=True,
        export_apply=True,
    )

    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    render_preview(preview_path)


def main():
    for raw_name, out_name, preview_name in VARIANTS:
        process_variant(raw_name, out_name, preview_name)


if __name__ == "__main__":
    main()
