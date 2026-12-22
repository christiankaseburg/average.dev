"""Config-driven headless Blender staging script for Barrowfolk Meshy.ai assets.

Orchestrator mode (run outside Blender):
  python3 apps/barrowfolk-web/scripts/stage-meshy-assets.py
  python3 apps/barrowfolk-web/scripts/stage-meshy-assets.py --asset limestone_wall
  python3 apps/barrowfolk-web/scripts/stage-meshy-assets.py --from-staging
  python3 apps/barrowfolk-web/scripts/stage-meshy-assets.py --render-preview /path/to/previews

Worker mode (invoked internally via Blender CLI):
  blender --background <source.blend> --python apps/barrowfolk-web/scripts/stage-meshy-assets.py -- --single <id>

Reads `meshyStaging` and `stagingDir` from `apps/barrowfolk-web/assets-src/pipeline.config.json`.
In default mode (development -> staging) each asset:
  1. Removes non-mesh clutter (lights/cameras/empties) and joins split meshes.
  2. Decimates down to `targetTris` (UV-preserving COLLAPSE) when over budget.
  3. Applies optional flat shading if `flatShading: true`.
  4. Rotates around Z by `rotationZDeg`, scales uniformly to `targetWidth` or `targetHeight`,
     centers X/Y at 0, grounds min.z = 0 (Three.js +Y up, +Z forward via export_yup=True).
  5. Purges unused orphan data blocks and saves the clean editable low-poly `.blend`
     to `assets/staging/barrowfolk/<outputFile with .blend>` right beside its `.glb`.
  6. Exports the clean `.glb` to `assets/staging/barrowfolk/<outputFile>`.

In `--from-staging` mode it opens the already-edited `.blend` in `assets/staging/barrowfolk/`,
skips decimation and re-scaling (preserving manual Blender edits), and re-exports the `.glb`.
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_CONFIG = REPO_ROOT / "apps/barrowfolk-web/assets-src/pipeline.config.json"


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Stage Meshy.ai .blend assets into editable low-poly .blend + .glb files.")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG, help="Path to pipeline.config.json")
    parser.add_argument("--asset", type=str, default=None, help="Stage only the matching asset id")
    parser.add_argument("--from-staging", action="store_true", help="Re-export .glb from edited staged .blend files without re-decimating")
    parser.add_argument("--single", type=str, default=None, help="Internal Blender worker mode for a single asset id")
    parser.add_argument("--render-preview", type=Path, default=None, help="Optional directory to render preview PNGs")
    return parser.parse_args(argv)


def find_blender_binary() -> str:
    found = shutil.which("blender")
    if found:
        return found
    mac_default = Path("/Applications/Blender.app/Contents/MacOS/blender")
    if mac_default.exists():
        return str(mac_default)
    raise RuntimeError("Blender binary not found on PATH or at /Applications/Blender.app/Contents/MacOS/blender.")


def run_orchestrator(args: argparse.Namespace) -> None:
    config_path = args.config.resolve()
    config = json.loads(config_path.read_text(encoding="utf-8"))
    staging_dir = (REPO_ROOT / config.get("stagingDir", "assets/staging/barrowfolk")).resolve()
    entries = config.get("meshyStaging", [])
    if not entries:
        print("No meshyStaging entries found in pipeline config.")
        return

    if args.asset:
        entries = [entry for entry in entries if entry["id"] == args.asset]
        if not entries:
            raise SystemExit(f"Unknown meshyStaging asset id: {args.asset!r}")

    blender_bin = find_blender_binary()
    script_path = Path(__file__).resolve()

    if args.render_preview:
        args.render_preview.mkdir(parents=True, exist_ok=True)

    for entry in entries:
        if args.from_staging:
            source_blend = (staging_dir / entry["outputFile"]).with_suffix(".blend").resolve()
        else:
            source_blend = (REPO_ROOT / entry["sourceBlend"]).resolve()

        if not source_blend.exists():
            raise SystemExit(f"Source blend file not found: {source_blend}")

        cmd = [
            blender_bin,
            "--background",
            str(source_blend),
            "--python-exit-code",
            "1",
            "--python",
            str(script_path),
            "--",
            "--config",
            str(config_path),
            "--single",
            entry["id"],
        ]
        if args.from_staging:
            cmd.append("--from-staging")
        if args.render_preview:
            cmd.extend(["--render-preview", str(args.render_preview.resolve())])

        mode_label = "Re-exporting staged" if args.from_staging else "Staging"
        print(f"\n=== {mode_label} {entry['id']} from {source_blend.name} ===")
        subprocess.run(cmd, check=True)


def run_blender_worker(args: argparse.Namespace) -> None:
    import bpy  # type: ignore[import-not-found]
    import mathutils  # type: ignore[import-not-found]

    config_path = args.config.resolve()
    config = json.loads(config_path.read_text(encoding="utf-8"))
    staging_dir = (REPO_ROOT / config.get("stagingDir", "assets/staging/barrowfolk")).resolve()
    entries = config.get("meshyStaging", [])
    entry = next((e for e in entries if e["id"] == args.single), None)
    if entry is None:
        raise RuntimeError(f"Asset id {args.single!r} not found in meshyStaging.")

    def count_tris(mesh_data) -> int:
        return sum(max(0, len(poly.vertices) - 2) for poly in mesh_data.polygons)

    def get_world_bounds(obj):
        bpy.context.view_layer.update()
        corners = [obj.matrix_world @ mathutils.Vector(corner) for corner in obj.bound_box]
        xs = [v.x for v in corners]
        ys = [v.y for v in corners]
        zs = [v.z for v in corners]
        return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))

    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    out_path = (staging_dir / entry["outputFile"]).resolve()
    blend_out_path = out_path.with_suffix(".blend")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"No MESH objects found for {entry['id']!r}.")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objs:
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    target = mesh_objs[0]
    bpy.context.view_layer.objects.active = target

    if args.from_staging:
        armature_objs = [obj for obj in bpy.data.objects if obj.type == "ARMATURE"]
        has_rig = len(armature_objs) > 0
        export_objs = list(mesh_objs)
        if has_rig:
            for arm in armature_objs:
                arm.hide_viewport = False
                arm.hide_render = False
                arm.hide_set(False)
                arm.data.pose_position = "POSE"
                arm.select_set(True)
            bpy.context.view_layer.objects.active = armature_objs[0]
            export_objs = [*armature_objs, *mesh_objs]

        bpy.ops.object.select_all(action="DESELECT")
        for obj in export_objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = armature_objs[0] if has_rig else target

        total_tris = sum(count_tris(obj.data) for obj in mesh_objs)
        (fx0, fx1), (fy0, fy1), (fz0, fz1) = get_world_bounds(target)
        dims = (fx1 - fx0, fy1 - fy0, fz1 - fz0)

        valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
        if has_rig:
            export_kwargs = {
                "filepath": str(out_path),
                "export_format": "GLB",
                "use_selection": True,
                "export_animations": True,
                "export_animation_mode": "NLA_TRACKS",
                "export_nla_strips": True,
                "export_anim_slide_to_zero": True,
                "export_skins": True,
                "export_def_bones": True,
                "export_yup": True,
                "export_apply": False,
            }
        else:
            export_kwargs = {
                "filepath": str(out_path),
                "export_format": "GLB",
                "use_selection": True,
                "export_animations": False,
                "export_yup": True,
                "export_apply": True,
            }
        filtered_kwargs = {k: v for k, v in export_kwargs.items() if k in valid_props}
        bpy.ops.export_scene.gltf(**filtered_kwargs)

        rig_label = f" | rig: {armature_objs[0].name} ({len(bpy.data.actions)} actions)" if has_rig else ""
        print(
            f"[EXPORTED] {entry['id']} from {blend_out_path.relative_to(REPO_ROOT)} -> "
            f"{out_path.relative_to(REPO_ROOT)} | tris: {total_tris:,}{rig_label} | "
            f"glb: {out_path.stat().st_size / (1024 * 1024):.2f} MB"
        )
        if args.render_preview:
            render_preview(bpy, mathutils, target, dims, args.render_preview.resolve() / f"{entry['id']}_front.png", (0.0, -1.0, 0.25))
            render_preview(bpy, mathutils, target, dims, args.render_preview.resolve() / f"{entry['id']}_iso.png", (0.75, -1.0, 0.55))
        return

    # Remove non-mesh objects so staged .blend, export, and preview are clean.
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)

    if len(mesh_objs) > 1:
        bpy.ops.object.join()
        target = bpy.context.view_layer.objects.active

    orig_tris = count_tris(target.data)
    target_tris = int(entry.get("targetTris", 1200))

    # Apply existing transforms before decimation and normalization.
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    if orig_tris > target_tris > 0:
        ratio = max(0.0001, min(1.0, target_tris / float(orig_tris)))
        mod = target.modifiers.new(name="StageDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    if entry.get("flatShading", False):
        for poly in target.data.polygons:
            poly.use_smooth = False

    # Optional Z rotation so model faces Blender -Y (= Three.js +Z after export_yup=True).
    rot_z_deg = float(entry.get("rotationZDeg", 0.0))
    if abs(rot_z_deg) > 1e-4:
        target.rotation_euler[2] += math.radians(rot_z_deg)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # Scale to canonical meter target.
    # When both `targetWidth` and `targetDepth` are supplied (e.g. modular 2.0m x 2.0m ground tiles),
    # scale X/Y independently to exact grid dimensions so tiles snap seamlessly with zero gaps.
    (min_x, max_x), (min_y, max_y), (min_z, max_z) = get_world_bounds(target)
    cur_w = max(1e-5, max_x - min_x)
    cur_d = max(1e-5, max_y - min_y)
    cur_h = max(1e-5, max_z - min_z)
    target_width = entry.get("targetWidth")
    target_depth = entry.get("targetDepth")
    target_height = entry.get("targetHeight")
    if target_width and target_depth:
        scale_x = float(target_width) / cur_w
        scale_y = float(target_depth) / cur_d
        scale_z = float(target_height) / cur_h if target_height else (scale_x + scale_y) * 0.5
        target.scale = (scale_x, scale_y, scale_z)
    elif target_width:
        scale_factor = float(target_width) / cur_w
        target.scale = (scale_factor, scale_factor, scale_factor)
    elif target_height:
        scale_factor = float(target_height) / cur_h
        target.scale = (scale_factor, scale_factor, scale_factor)
    else:
        target.scale = (1.0, 1.0, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Re-center X/Y at origin and align Z surface flush to 0 ("top" for ground tiles, "bottom" for standing assets).
    (min_x, max_x), (min_y, max_y), (min_z, max_z) = get_world_bounds(target)
    center_x = (min_x + max_x) * 0.5
    center_y = (min_y + max_y) * 0.5
    ground_align = entry.get("groundAlign", "bottom")
    offset_z = -max_z if ground_align == "top" else -min_z
    target.location = (-center_x, -center_y, offset_z)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    final_tris = count_tris(target.data)
    (fx0, fx1), (fy0, fy1), (fz0, fz1) = get_world_bounds(target)
    dims = (fx1 - fx0, fy1 - fy0, fz1 - fz0)

    material_match = entry.get("materialMatch")
    if material_match:
        apply_material_match(bpy, mathutils, target, material_match, dims)

    target.name = out_path.stem
    target.data.name = target.name

    # Purge unused orphan data blocks so the staged .blend contains only the low-poly asset.
    try:
        bpy.ops.outliner.orphans_purge(
            do_local_ids=True,
            do_linked_ids=True,
            do_recursive=True,
        )
    except Exception:
        pass

    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    bpy.context.view_layer.objects.active = target

    # Save editable low-poly .blend file to staging.
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out_path), compress=True)

    # Export clean .glb alongside the staged .blend for production optimization.
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    export_kwargs = {
        "filepath": str(out_path),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": False,
        "export_yup": True,
        "export_apply": True,
    }
    filtered_kwargs = {k: v for k, v in export_kwargs.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**filtered_kwargs)

    print(
        f"[STAGED] {entry['id']} | tris: {orig_tris:,} -> {final_tris:,} | "
        f"dims (W,D,H): ({dims[0]:.3f}, {dims[1]:.3f}, {dims[2]:.3f}) m | "
        f"Z: [{fz0:.4f}, {fz1:.4f}] | "
        f"blend: {blend_out_path.relative_to(REPO_ROOT)} ({blend_out_path.stat().st_size / (1024 * 1024):.2f} MB) | "
        f"glb: {out_path.relative_to(REPO_ROOT)} ({out_path.stat().st_size / (1024 * 1024):.2f} MB)"
    )

    if args.render_preview:
        render_preview(bpy, mathutils, target, dims, args.render_preview.resolve() / f"{entry['id']}_front.png", (0.0, -1.0, 0.25))
        render_preview(bpy, mathutils, target, dims, args.render_preview.resolve() / f"{entry['id']}_iso.png", (0.75, -1.0, 0.55))


def render_preview(bpy, mathutils, target, dims, out_file: Path, direction_xyz: tuple[float, float, float]) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    scene.world = scene.world or bpy.data.worlds.new("PreviewWorld")
    if scene.world:
        scene.world.color = (0.94, 0.90, 0.82)

    center = mathutils.Vector((0.0, 0.0, dims[2] * 0.5))
    max_dim = max(dims[0], dims[1], dims[2], 0.5)
    direction = mathutils.Vector(direction_xyz).normalized()
    cam_pos = center + direction * (max_dim * 2.15)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = cam_pos
    look_vec = center - cam_pos
    cam_obj.rotation_euler = look_vec.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    out_file.parent.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(out_file)
    bpy.ops.render.render(write_still=True)

    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


def apply_material_match(bpy, mathutils, target, spec: dict, dims: tuple[float, float, float]) -> None:
    """Replaces the target mesh material with a matched source blend material and projects clean UVs."""
    source_blend = (REPO_ROOT / spec["sourceBlend"]).resolve()
    if not source_blend.exists():
        raise RuntimeError(f"materialMatch sourceBlend not found: {source_blend}")

    with bpy.data.libraries.load(str(source_blend), link=False) as (data_from, data_to):
        if not data_from.materials:
            raise RuntimeError(f"No materials found in {source_blend}")
        data_to.materials = [data_from.materials[0]]

    matched_mat = data_to.materials[0]
    target.data.materials.clear()
    target.data.materials.append(matched_mat)
    for poly in target.data.polygons:
        poly.material_index = 0

    split_angle_deg = spec.get("splitAngleDeg")
    if split_angle_deg is not None:
        for poly in target.data.polygons:
            poly.use_smooth = True
        edge_split = target.modifiers.new(name="MaterialMatchEdgeSplit", type="EDGE_SPLIT")
        edge_split.split_angle = math.radians(float(split_angle_deg))
        edge_split.use_edge_angle = True
        bpy.ops.object.modifier_apply(modifier=edge_split.name)

    uv_layer = target.data.uv_layers.active or target.data.uv_layers.new(name="UVMap")
    uv_data = uv_layer.data

    cornice_z = float(spec.get("corniceZ", dims[2] * 0.76))
    cap_z = float(spec.get("capZ", dims[2] * 0.84))
    stone_rect = tuple(float(v) for v in spec["stoneUvRect"])
    cornice_rect = tuple(float(v) for v in spec["corniceUvRect"])
    cap_rect = tuple(float(v) for v in spec["capUvRect"])

    max_half_w = max(dims[0] * 0.5, dims[1] * 0.5, 0.25)
    shaft_h = max(cornice_z, 0.5)
    cornice_h = max(cap_z - cornice_z, 0.1)
    cap_h = max(dims[2] - cap_z, 0.1)

    def map_to_rect(nx: float, ny: float, rect: tuple[float, float, float, float]) -> tuple[float, float]:
        u0, v0, u1, v1 = rect
        cx = max(0.02, min(0.98, nx))
        cy = max(0.02, min(0.98, ny))
        return (u0 + (u1 - u0) * cx, v0 + (v1 - v0) * cy)

    for poly in target.data.polygons:
        cz = poly.center.z
        normal = poly.normal
        if cz >= cap_z:
            rect = cap_rect
            z_origin, z_span = cap_z, cap_h
        elif cz >= cornice_z:
            rect = cornice_rect
            z_origin, z_span = cornice_z, cornice_h
        else:
            rect = stone_rect
            z_origin, z_span = 0.0, shaft_h

        use_top_proj = abs(normal.z) >= 0.72
        use_x_axis = abs(normal.y) >= abs(normal.x)
        for loop_idx in poly.loop_indices:
            co = target.data.vertices[target.data.loops[loop_idx].vertex_index].co
            if use_top_proj:
                nx = (co.x / (max_half_w * 2.0)) + 0.5
                ny = (co.y / (max_half_w * 2.0)) + 0.5
            else:
                horiz = co.x if use_x_axis else co.y
                nx = (horiz / (max_half_w * 2.0)) + 0.5
                ny = (co.z - z_origin) / z_span
            uv_data[loop_idx].uv = map_to_rect(nx, ny, rect)


def main() -> None:
    if "--" in sys.argv:
        argv = sys.argv[sys.argv.index("--") + 1 :]
    else:
        argv = sys.argv[1:]
    args = parse_args(argv)
    if args.single:
        run_blender_worker(args)
    else:
        run_orchestrator(args)


if __name__ == "__main__":
    main()
