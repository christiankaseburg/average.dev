"""Config-driven headless Blender staging script for Palisade 3D assets.

Orchestrator mode (run outside Blender):
  python3 apps/palisade-web/scripts/stage-assets.py
  python3 apps/palisade-web/scripts/stage-assets.py --asset character_settler
  python3 apps/palisade-web/scripts/stage-assets.py --from-staging

Worker mode (invoked internally via Blender CLI):
  blender --background <source.blend> --python apps/palisade-web/scripts/stage-assets.py -- --single <id>

Reads `stagingDir` and `stagingEntries` from `apps/palisade-web/assets-src/pipeline.config.json`.
Supports feature-anchored uniform scaling (`scaleMode: "uniform_by_anchor"` using Blender
Empties named `ScaleAnchor_*`), footprint-preserving centering (`centerMode: "anchor_xy"`
using `OriginAnchor`), uniform footprint fitting, and explicit non-uniform `fit_box`.
Helper anchor empties are retained inside staged `.blend` files for future edits and
stripped from exported `.glb` files unless listed in `keepExportNodes`.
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
DEFAULT_CONFIG = REPO_ROOT / "apps/palisade-web/assets-src/pipeline.config.json"


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Stage Palisade .blend assets into clean editable .blend + .glb files."
    )
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG,
        help="Path to pipeline.config.json",
    )
    parser.add_argument(
        "--asset",
        type=str,
        default=None,
        help="Stage only the matching asset id",
    )
    parser.add_argument(
        "--pack",
        type=str,
        default=None,
        help="Stage only assets matching the given packId",
    )
    parser.add_argument(
        "--from-staging",
        action="store_true",
        help="Re-export .glb from edited staged .blend files without re-decimating",
    )
    parser.add_argument(
        "--single",
        type=str,
        default=None,
        help="Internal Blender worker mode for a single asset id",
    )
    return parser.parse_args(argv)


def find_blender_binary() -> str:
    found = shutil.which("blender")
    if found:
        return found
    mac_default = Path("/Applications/Blender.app/Contents/MacOS/blender")
    if mac_default.exists():
        return str(mac_default)
    raise RuntimeError(
        "Blender binary not found on PATH or at /Applications/Blender.app/Contents/MacOS/blender."
    )


def run_orchestrator(args: argparse.Namespace) -> None:
    config_path = args.config.resolve()
    config = json.loads(config_path.read_text(encoding="utf-8"))
    staging_dir = (
        REPO_ROOT / config.get("stagingDir", "apps/palisade-web/assets/staging")
    ).resolve()
    entries = config.get("stagingEntries", [])
    if not entries:
        print("No stagingEntries found in pipeline config.")
        return

    if args.asset:
        entries = [entry for entry in entries if entry["id"] == args.asset]
        if not entries:
            raise SystemExit(f"Unknown stagingEntries asset id: {args.asset!r}")
    if args.pack:
        entries = [entry for entry in entries if entry.get("packId") == args.pack]
        if not entries:
            raise SystemExit(f"No stagingEntries found for packId: {args.pack!r}")

    blender_bin = find_blender_binary()
    script_path = Path(__file__).resolve()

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

        mode_label = "Re-exporting staged" if args.from_staging else "Staging"
        print(f"\n=== {mode_label} {entry['id']} from {source_blend.name} ===")
        subprocess.run(cmd, check=True)


def run_blender_worker(args: argparse.Namespace) -> None:
    import bpy  # type: ignore[import-not-found]
    import mathutils  # type: ignore[import-not-found]

    config_path = args.config.resolve()
    config = json.loads(config_path.read_text(encoding="utf-8"))
    staging_dir = (
        REPO_ROOT / config.get("stagingDir", "apps/palisade-web/assets/staging")
    ).resolve()
    entries = config.get("stagingEntries", [])
    entry = next((e for e in entries if e["id"] == args.single), None)
    if entry is None:
        raise RuntimeError(f"Asset id {args.single!r} not found in stagingEntries.")

    scale_anchor_name = entry.get("scaleAnchorNode")
    origin_anchor_name = entry.get("originAnchorNode", "OriginAnchor")
    keep_export_nodes = set(entry.get("keepExportNodes", []))

    def is_helper_anchor(obj) -> bool:
        if obj.type != "EMPTY":
            return False
        if obj.name in keep_export_nodes:
            return False
        return (
            obj.name.startswith("ScaleAnchor_")
            or obj.name == "OriginAnchor"
            or obj.name == scale_anchor_name
            or obj.name == origin_anchor_name
        )

    def count_tris(mesh_data) -> int:
        return sum(max(0, len(poly.vertices) - 2) for poly in mesh_data.polygons)

    def get_combined_bounds(objs):
        bpy.context.view_layer.update()
        xs: list[float] = []
        ys: list[float] = []
        zs: list[float] = []
        for obj in objs:
            for corner in obj.bound_box:
                world_pt = obj.matrix_world @ mathutils.Vector(corner)
                xs.append(world_pt.x)
                ys.append(world_pt.y)
                zs.append(world_pt.z)
        return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))

    def get_band_bounds(objs, z_min: float, z_max: float):
        bpy.context.view_layer.update()
        xs: list[float] = []
        ys: list[float] = []
        for obj in objs:
            mat = obj.matrix_world
            for v in obj.data.vertices:
                pt = mat @ v.co
                if z_min <= pt.z <= z_max:
                    xs.append(pt.x)
                    ys.append(pt.y)
        if not xs:
            return None
        return (min(xs), max(xs)), (min(ys), max(ys))

    def resolve_scale_xyz(cur_w: float, cur_d: float, cur_h: float, min_z: float) -> tuple[float, float, float]:
        scale_mode = entry.get("scaleMode")
        target_width = entry.get("targetWidth")
        target_depth = entry.get("targetDepth")
        target_height = entry.get("targetHeight")
        target_feature_height = entry.get("targetFeatureHeight")
        source_feature_height = entry.get("sourceFeatureHeight")

        if scale_mode == "uniform_by_anchor":
            if not target_feature_height:
                raise RuntimeError(
                    f"{entry['id']}: scaleMode='uniform_by_anchor' requires 'targetFeatureHeight'."
                )
            cur_feature = None
            if scale_anchor_name:
                anchor_obj = bpy.data.objects.get(scale_anchor_name)
                if anchor_obj is not None:
                    bpy.context.view_layer.update()
                    cur_feature = anchor_obj.matrix_world.translation.z - min_z
            if cur_feature is None and source_feature_height:
                cur_feature = float(source_feature_height)
            if cur_feature is None or cur_feature <= 1e-5:
                raise RuntimeError(
                    f"{entry['id']}: missing valid ScaleAnchor ({scale_anchor_name!r}) or sourceFeatureHeight."
                )
            s = float(target_feature_height) / float(cur_feature)
            print(
                f"[SCALE] uniform_by_anchor ({scale_anchor_name}): "
                f"{cur_feature:.4f}m -> {float(target_feature_height):.4f}m (scale={s:.4f})"
            )
            return (s, s, s)

        if scale_mode == "uniform_by_footprint":
            ratios: list[float] = []
            if target_width:
                ratios.append(float(target_width) / cur_w)
            if target_depth:
                ratios.append(float(target_depth) / cur_d)
            if not ratios:
                raise RuntimeError(
                    f"{entry['id']}: scaleMode='uniform_by_footprint' requires targetWidth and/or targetDepth."
                )
            s = min(ratios)
            return (s, s, s)

        if scale_mode == "uniform_by_width" and target_width:
            s = float(target_width) / cur_w
            return (s, s, s)

        if scale_mode == "uniform_by_height" and target_height:
            s = float(target_height) / cur_h
            return (s, s, s)

        if scale_mode == "fit_box" or (target_width and target_depth) or (target_width and target_height):
            if target_width and target_depth:
                sx = float(target_width) / cur_w
                sy = float(target_depth) / cur_d
                sz = float(target_height) / cur_h if target_height else (sx + sy) * 0.5
                scale_tuple = (sx, sy, sz)
            elif target_width and target_height:
                sx = float(target_width) / cur_w
                sz = float(target_height) / cur_h
                scale_tuple = (sx, (sx + sz) * 0.5, sz)
            else:
                s = float(target_height) / cur_h if target_height else (float(target_width) / cur_w if target_width else 1.0)
                scale_tuple = (s, s, s)

            lo = min(scale_tuple)
            hi = max(scale_tuple)
            if lo > 0 and (hi / lo) > 1.15 and not entry.get("allowNonUniform", False):
                print(
                    f"[WARN] {entry['id']}: non-uniform scale ratio {hi / lo:.2f}x "
                    f"({scale_tuple[0]:.3f}, {scale_tuple[1]:.3f}, {scale_tuple[2]:.3f})"
                )
            return scale_tuple

        if target_width:
            s = float(target_width) / cur_w
            return (s, s, s)
        if target_height:
            s = float(target_height) / cur_h
            return (s, s, s)
        return (1.0, 1.0, 1.0)

    def export_selection(out_file: Path, export_objs: list, has_rig: bool) -> None:
        filtered_objs = [obj for obj in export_objs if not is_helper_anchor(obj)]
        bpy.ops.object.select_all(action="DESELECT")
        for obj in filtered_objs:
            obj.hide_viewport = False
            obj.hide_render = False
            obj.hide_set(False)
            obj.select_set(True)
        bpy.context.view_layer.objects.active = filtered_objs[0]

        valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
        if has_rig:
            export_kwargs = {
                "filepath": str(out_file),
                "export_format": "GLB",
                "use_selection": True,
                "export_animations": True,
                "export_animation_mode": "NLA_TRACKS",
                "export_nla_strips": True,
                "export_anim_slide_to_zero": True,
                "export_skins": True,
                "export_def_bones": True,
                "export_force_sampling": True,
                "export_optimize_animation_size": True,
                "export_yup": True,
                "export_apply": False,
                "export_cameras": False,
                "export_lights": False,
            }
        else:
            export_kwargs = {
                "filepath": str(out_file),
                "export_format": "GLB",
                "use_selection": True,
                "export_animations": False,
                "export_yup": True,
                "export_apply": True,
                "export_cameras": False,
                "export_lights": False,
            }
        filtered_kwargs = {k: v for k, v in export_kwargs.items() if k in valid_props}
        bpy.ops.export_scene.gltf(**filtered_kwargs)

    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    out_path = (staging_dir / entry["outputFile"]).resolve()
    blend_out_path = out_path.with_suffix(".blend")
    out_path.parent.mkdir(parents=True, exist_ok=True)

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"No MESH objects found for {entry['id']!r}.")

    keep_rig = bool(entry.get("keepRig", False))
    armature_objs = [obj for obj in bpy.data.objects if obj.type == "ARMATURE"]
    empty_objs = [obj for obj in bpy.data.objects if obj.type == "EMPTY"]
    has_rig = len(armature_objs) > 0

    if args.from_staging:
        export_objs = [*armature_objs, *mesh_objs, *empty_objs] if has_rig else [*mesh_objs, *empty_objs]
        for arm in armature_objs:
            arm.data.pose_position = "POSE"
        export_selection(out_path, export_objs, has_rig)
        total_tris = sum(count_tris(obj.data) for obj in mesh_objs)
        rig_label = (
            f" | rig: {armature_objs[0].name} ({len(bpy.data.actions)} actions)"
            if has_rig
            else ""
        )
        print(
            f"[EXPORTED] {entry['id']} from {blend_out_path.relative_to(REPO_ROOT)} -> "
            f"{out_path.relative_to(REPO_ROOT)} | tris: {total_tris:,}{rig_label} | "
            f"glb: {out_path.stat().st_size / 1024:.1f} KB"
        )
        return

    # Remove cameras/lights; keep armatures when keepRig is enabled and keep anchor/socket empties.
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            continue
        if obj.type == "ARMATURE" and keep_rig:
            continue
        if obj.type == "EMPTY" and ((keep_rig and has_rig) or is_helper_anchor(obj) or obj.name in keep_export_nodes):
            continue
        bpy.data.objects.remove(obj, do_unlink=True)

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    armature_objs = [obj for obj in bpy.data.objects if obj.type == "ARMATURE"]
    empty_objs = [obj for obj in bpy.data.objects if obj.type == "EMPTY"]
    helper_empties = [obj for obj in empty_objs if is_helper_anchor(obj) and obj.parent is None]
    has_rig = keep_rig and len(armature_objs) > 0

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objs:
        obj.select_set(True)
    target = mesh_objs[0]
    bpy.context.view_layer.objects.active = target

    if not has_rig and len(mesh_objs) > 1:
        bpy.ops.object.join()
        target = bpy.context.view_layer.objects.active
        mesh_objs = [target]

    orig_tris = sum(count_tris(obj.data) for obj in mesh_objs)
    target_tris = int(entry.get("targetTris", 1200))

    if not has_rig:
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    if orig_tris > target_tris > 0 and not has_rig:
        ratio = max(0.0001, min(1.0, target_tris / float(orig_tris)))
        mod = target.modifiers.new(name="StageDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        if not entry.get("flatShading", False):
            mod.delimit = {"UV"}
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    if entry.get("flatShading", False):
        for obj in mesh_objs:
            for poly in obj.data.polygons:
                poly.use_smooth = False

    auto_smooth_deg = entry.get("autoSmoothDeg")
    if auto_smooth_deg and not has_rig and not entry.get("flatShading", False):
        for poly in target.data.polygons:
            poly.use_smooth = True
        es = target.modifiers.new(name="StageEdgeSplit", type="EDGE_SPLIT")
        es.use_edge_angle = True
        es.split_angle = math.radians(float(auto_smooth_deg))
        es.use_edge_sharp = False
        bpy.ops.object.modifier_apply(modifier=es.name)

    roots = [
        obj
        for obj in (armature_objs if has_rig else mesh_objs)
        if obj.parent is None
    ]

    rot_z_deg = float(entry.get("rotationZDeg", 0.0))
    if abs(rot_z_deg) > 1e-4:
        rad = math.radians(rot_z_deg)
        rot_mat = mathutils.Matrix.Rotation(rad, 3, "Z")
        for root_obj in roots:
            root_obj.rotation_euler[2] += rad
        for helper_obj in helper_empties:
            helper_obj.location = rot_mat @ helper_obj.location
        if not has_rig:
            bpy.ops.object.select_all(action="DESELECT")
            target.select_set(True)
            bpy.context.view_layer.objects.active = target
            bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    (min_x, max_x), (min_y, max_y), (min_z, max_z) = get_combined_bounds(mesh_objs)
    cur_w = max(1e-5, max_x - min_x)
    cur_d = max(1e-5, max_y - min_y)
    cur_h = max(1e-5, max_z - min_z)
    scale_xyz = resolve_scale_xyz(cur_w, cur_d, cur_h, min_z)

    for root_obj in roots:
        root_obj.scale = (
            root_obj.scale[0] * scale_xyz[0],
            root_obj.scale[1] * scale_xyz[1],
            root_obj.scale[2] * scale_xyz[2],
        )
    for helper_obj in helper_empties:
        helper_obj.location = (
            helper_obj.location[0] * scale_xyz[0],
            helper_obj.location[1] * scale_xyz[1],
            helper_obj.location[2] * scale_xyz[2],
        )
    if not has_rig:
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    (min_x, max_x), (min_y, max_y), (min_z, max_z) = get_combined_bounds(mesh_objs)
    center_mode = entry.get("centerMode", "bounds")
    if center_mode == "anchor_xy":
        origin_obj = bpy.data.objects.get(origin_anchor_name)
        if origin_obj is None:
            raise RuntimeError(
                f"{entry['id']}: centerMode='anchor_xy' requires Empty {origin_anchor_name!r}."
            )
        bpy.context.view_layer.update()
        center_x = origin_obj.matrix_world.translation.x
        center_y = origin_obj.matrix_world.translation.y
        print(f"[CENTER] anchor_xy ({origin_anchor_name}): ({center_x:.4f}, {center_y:.4f})")
    else:
        center_x = (min_x + max_x) * 0.5
        center_y = (min_y + max_y) * 0.5

    ground_align = entry.get("groundAlign", "bottom")
    offset_z = -max_z if ground_align == "top" else -min_z
    for root_obj in roots:
        root_obj.location = (
            root_obj.location[0] - center_x,
            root_obj.location[1] - center_y,
            root_obj.location[2] + offset_z,
        )
    for helper_obj in helper_empties:
        helper_obj.location = (
            helper_obj.location[0] - center_x,
            helper_obj.location[1] - center_y,
            helper_obj.location[2] + offset_z,
        )
    if not has_rig:
        bpy.ops.object.select_all(action="DESELECT")
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    final_tris = sum(count_tris(obj.data) for obj in mesh_objs)
    (fx0, fx1), (fy0, fy1), (fz0, fz1) = get_combined_bounds(mesh_objs)
    dims = (fx1 - fx0, fy1 - fy0, fz1 - fz0)

    if not has_rig:
        target.name = out_path.stem
        target.data.name = target.name
        target.data.validate(verbose=False)

    try:
        bpy.ops.outliner.orphans_purge(
            do_local_ids=True,
            do_linked_ids=True,
            do_recursive=True,
        )
    except Exception:
        pass

    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out_path), compress=True)
    export_objs = [*armature_objs, *mesh_objs, *empty_objs] if has_rig else [*mesh_objs, *empty_objs]
    export_selection(out_path, export_objs, has_rig)

    band_info = ""
    if entry.get("category") == "structure":
        band = get_band_bounds(mesh_objs, 0.4, 1.8)
        if band is not None:
            (bx0, bx1), (by0, by1) = band
            band_info = (
                f" | wallBand(0.4..1.8m): X=[{bx0:.3f},{bx1:.3f}] (W={bx1 - bx0:.3f}m), "
                f"Y=[{by0:.3f},{by1:.3f}] (D={by1 - by0:.3f}m)"
            )

    print(
        f"[STAGED] {entry['id']} | tris: {orig_tris:,} -> {final_tris:,} | "
        f"dims (W,D,H): ({dims[0]:.3f}, {dims[1]:.3f}, {dims[2]:.3f}) m | "
        f"X: [{fx0:.3f}, {fx1:.3f}] | Y: [{fy0:.3f}, {fy1:.3f}] | Z: [{fz0:.4f}, {fz1:.4f}]"
        f"{band_info} | "
        f"blend: {blend_out_path.relative_to(REPO_ROOT)} ({blend_out_path.stat().st_size / 1024:.1f} KB) | "
        f"glb: {out_path.relative_to(REPO_ROOT)} ({out_path.stat().st_size / 1024:.1f} KB)"
    )


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    args = parse_args(argv)
    if args.single:
        run_blender_worker(args)
    else:
        run_orchestrator(args)


if __name__ == "__main__":
    main()
