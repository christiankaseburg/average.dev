"""Idempotent headless Blender script to build a seamless 90-degree mitered
BorderCliffCorner asset from the staged `BorderCliff.blend`.

The corner is authored in Blender Z-up space for the NW arena corner:
- North wall arm extends along Blender +X (Three.js +X)
- West wall arm extends along Blender -Y (Three.js +Z)
- Outer cliff back meets at (-0.755, +0.755) in Blender XY (Three.js -X, -Z)
- Inner parapet faces (+X, -Y) in Blender XY (Three.js +X, +Z)

Usage:
  blender --background assets/staging/barrowfolk/map/BorderCliff.blend \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/build-border-cliff-corner.py \
    -- --render-preview /path/to/previews
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
STAGING_MAP_DIR = REPO_ROOT / "assets/staging/barrowfolk/map"
CORNER_BLEND_PATH = STAGING_MAP_DIR / "BorderCliffCorner.blend"
CORNER_GLB_PATH = STAGING_MAP_DIR / "BorderCliffCorner.glb"

ARM_REACH = 0.82
TARGET_TRIS = 650


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Build BorderCliffCorner from BorderCliff.blend")
    parser.add_argument("--render-preview", type=Path, default=None, help="Directory for preview PNG")
    return parser.parse_args(argv)


def count_tris(mesh_data: bpy.types.Mesh) -> int:
    return sum(max(0, len(p.vertices) - 2) for p in mesh_data.polygons)


def world_bounds(obj: bpy.types.Object) -> tuple[tuple[float, float], tuple[float, float], tuple[float, float]]:
    bpy.context.view_layer.update()
    corners = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    xs = [v.x for v in corners]
    ys = [v.y for v in corners]
    zs = [v.z for v in corners]
    return (min(xs), max(xs)), (min(ys), max(ys)), (min(zs), max(zs))


def bisect_and_cap(
    obj: bpy.types.Object,
    plane_co: tuple[float, float, float],
    plane_no: tuple[float, float, float],
    clear_inner: bool = False,
    clear_outer: bool = False,
) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.active
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    res = bmesh.ops.bisect_plane(
        bm,
        geom=geom,
        dist=1e-4,
        plane_co=plane_co,
        plane_no=plane_no,
        clear_inner=clear_inner,
        clear_outer=clear_outer,
    )
    cut_edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    if cut_edges:
        fill_res = bmesh.ops.edgeloop_fill(bm, edges=cut_edges)
        # Assign simple limestone UVs on newly capped end faces so texture blends cleanly.
        if uv_layer is not None:
            for face in fill_res.get("faces", []):
                for loop in face.loops:
                    co = loop.vert.co
                    loop[uv_layer].uv = (
                        0.45 + ((co.x + co.y) * 0.08) % 0.12,
                        0.45 + (co.z * 0.08) % 0.12,
                    )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def duplicate_mesh_obj(src: bpy.types.Object, name: str) -> bpy.types.Object:
    dup = src.copy()
    dup.data = src.data.copy()
    dup.name = name
    dup.data.name = name
    dup.parent = None
    bpy.context.scene.collection.objects.link(dup)
    bpy.context.view_layer.update()
    return dup


def bake_world_rotation(obj: bpy.types.Object, rot_z_rad: float) -> None:
    obj.parent = None
    mat = obj.matrix_world.copy()
    obj.matrix_world = mathutils.Matrix.Identity(4)
    obj.data.transform(mathutils.Matrix.Rotation(rot_z_rad, 4, "Z") @ mat)
    obj.data.update()
    bpy.context.view_layer.update()


def apply_transforms(obj: bpy.types.Object) -> None:
    mat = obj.matrix_world.copy()
    obj.matrix_world = mathutils.Matrix.Identity(4)
    obj.data.transform(mat)
    obj.data.update()
    bpy.context.view_layer.update()


def render_corner_preview(
    cliff_src: bpy.types.Object,
    corner_obj: bpy.types.Object,
    out_dir: Path,
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    if hasattr(scene.render.image_settings, "media_type"):
        scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"

    # Assemble a 3-piece NW corner test rig matching survivalMapLayout.ts:
    # Corner at (0, 0), North cliff at (+2.75, 0), West cliff at (0, -2.75) rotated +90 deg Z.
    north = duplicate_mesh_obj(cliff_src, "PreviewNorth")
    north.rotation_mode = "XYZ"
    north.location = (2.75, 0.0, 0.0)
    north.rotation_euler = (0.0, 0.0, 0.0)

    west = duplicate_mesh_obj(cliff_src, "PreviewWest")
    bake_world_rotation(west, math.pi / 2)
    west.location = (0.0, -2.75, 0.0)
    bpy.context.view_layer.update()
    print("[PREVIEW] corner:", world_bounds(corner_obj))
    print("[PREVIEW] north:", world_bounds(north))
    print("[PREVIEW] west:", world_bounds(west))

    cliff_src.hide_render = True
    corner_obj.hide_render = False
    north.hide_render = False
    west.hide_render = False

    cam_data = bpy.data.cameras.new("CornerPreviewCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("CornerPreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Inside view (looking from arena center toward the NW corner)
    target = mathutils.Vector((0.6, -0.6, 0.9))
    cam_obj.location = mathutils.Vector((5.8, -5.8, 5.2))
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(out_dir / "border_cliff_corner_inside.png")
    bpy.ops.render.render(write_still=True)

    # Outside view (looking from outside wilderness back toward the corner joint)
    cam_obj.location = mathutils.Vector((-5.2, 5.2, 5.0))
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = str(out_dir / "border_cliff_corner_outside.png")
    bpy.ops.render.render(write_still=True)

    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)
    bpy.data.objects.remove(north, do_unlink=True)
    bpy.data.objects.remove(west, do_unlink=True)
    cliff_src.hide_render = False


def main() -> None:
    args = parse_args()
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No MESH found in BorderCliff.blend.")
    cliff_src = mesh_objs[0]
    xb, yb, zb = world_bounds(cliff_src)
    half_depth = max(abs(yb[0]), abs(yb[1]))
    print(f"[SRC] {cliff_src.name} bounds X={xb} Y={yb} Z={zb} tris={count_tris(cliff_src.data)}")

    # Shift each arm inward along its length so the center portion forms a rich rocky corner.
    arm_a = duplicate_mesh_obj(cliff_src, "ArmA")
    bake_world_rotation(arm_a, 0.0)
    print("[ARM_A start]", world_bounds(arm_a), "verts:", len(arm_a.data.vertices))
    # Keep North wall half: x + y >= 0 (discard x + y < 0)
    bisect_and_cap(arm_a, (0.0, 0.0, 0.0), (-1.0, -1.0, 0.0), clear_outer=True)
    # Trim +X end cleanly at ARM_REACH so it embeds ~0.07m into adjacent North BorderCliff.
    bisect_and_cap(arm_a, (ARM_REACH, 0.0, 0.0), (1.0, 0.0, 0.0), clear_outer=True)
    # Trim -X outer overhang at -half_depth so back edge matches West arm exactly.
    bisect_and_cap(arm_a, (-half_depth, 0.0, 0.0), (-1.0, 0.0, 0.0), clear_outer=True)
    print("[ARM_A trimmed]", world_bounds(arm_a), "verts:", len(arm_a.data.vertices))

    arm_b = duplicate_mesh_obj(cliff_src, "ArmB")
    bake_world_rotation(arm_b, math.pi / 2)
    print("[ARM_B start]", world_bounds(arm_b), "verts:", len(arm_b.data.vertices))
    # Keep West wall half: x + y <= 0 (discard x + y > 0)
    bisect_and_cap(arm_b, (0.0, 0.0, 0.0), (1.0, 1.0, 0.0), clear_outer=True)
    # Trim -Y end cleanly at -ARM_REACH so it embeds ~0.07m into adjacent West BorderCliff.
    bisect_and_cap(arm_b, (0.0, -ARM_REACH, 0.0), (0.0, -1.0, 0.0), clear_outer=True)
    # Trim +Y outer overhang at +half_depth so back edge matches North arm exactly.
    bisect_and_cap(arm_b, (0.0, half_depth, 0.0), (0.0, 1.0, 0.0), clear_outer=True)
    print("[ARM_B trimmed]", world_bounds(arm_b), "verts:", len(arm_b.data.vertices))

    # Join arms into BorderCliffCorner.
    bpy.ops.object.select_all(action="DESELECT")
    arm_a.select_set(True)
    arm_b.select_set(True)
    bpy.context.view_layer.objects.active = arm_a
    bpy.ops.object.join()

    corner = arm_a
    corner.name = "BorderCliffCorner"
    corner.data.name = "BorderCliffCorner"

    # Weld miter seam vertices.
    bm = bmesh.new()
    bm.from_mesh(corner.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(corner.data)
    bm.free()
    corner.data.update()

    # Ground min.z = 0.0 without shifting X/Y away from the miter origin (0, 0).
    _, _, czb = world_bounds(corner)
    corner.location.z -= czb[0]
    apply_transforms(corner)

    # Decimate only if over budget (preserving UVs).
    tris = count_tris(corner.data)
    if tris > TARGET_TRIS:
        mod = corner.modifiers.new(name="Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = TARGET_TRIS / max(1, tris)
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        tris = count_tris(corner.data)

    # Keep preview render BEFORE deleting the original cliff source.
    if args.render_preview:
        render_corner_preview(cliff_src, corner, args.render_preview.resolve())

    # Remove original BorderCliff so the saved .blend/.glb contains only BorderCliffCorner.
    bpy.data.objects.remove(cliff_src, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    cxb, cyb, czb = world_bounds(corner)
    print(f"[CORNER] {corner.name} bounds X={cxb} Y={cyb} Z={czb} tris={tris}")

    STAGING_MAP_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(CORNER_BLEND_PATH))
    print(f"[SAVED] {CORNER_BLEND_PATH.relative_to(REPO_ROOT)}")

    bpy.ops.object.select_all(action="DESELECT")
    corner.select_set(True)
    bpy.context.view_layer.objects.active = corner

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    export_kwargs = {
        "filepath": str(CORNER_GLB_PATH),
        "export_format": "GLB",
        "use_selection": True,
        "export_yup": True,
        "export_apply": True,
        "export_materials": "EXPORT",
        "export_texcoords": True,
        "export_normals": True,
    }
    filtered = {k: v for k, v in export_kwargs.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**filtered)
    print(f"[EXPORTED] {CORNER_GLB_PATH.relative_to(REPO_ROOT)} ({CORNER_GLB_PATH.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
