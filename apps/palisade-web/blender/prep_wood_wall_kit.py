"""Headless Blender prep script that slices modular wood wall kit pieces from wood_wall.blend.

Run from the monorepo root:
  blender --background --python-exit-code 1 --python apps/palisade-web/blender/prep_wood_wall_kit.py

Reads `apps/palisade-web/assets/development/structures/wood_wall.blend` (non-destructively),
pre-decimates once so bisect_plane stays fast while preserving UVs/normal maps, and writes:
  - apps/palisade-web/assets/development/structures/wood_wall_straight_raw.blend (1.90m slice)
  - apps/palisade-web/assets/development/structures/wood_wall_arm_raw.blend      (0.95m slice)
  - apps/palisade-web/assets/development/structures/wood_wall_post_raw.blend     (0.48m slice)
"""

from __future__ import annotations

from pathlib import Path
import tempfile

REPO_ROOT = Path(__file__).resolve().parents[3]
STRUCTURES_DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/structures"
SOURCE_BLEND = STRUCTURES_DEV_DIR / "wood_wall.blend"
PRE_DECIMATE_TRIS = 40000

SLICES = (
    ("wood_wall_straight_raw.blend", -0.95, 0.95),
    ("wood_wall_arm_raw.blend", -0.475, 0.475),
    ("wood_wall_post_raw.blend", -0.24, 0.24),
)


def main() -> None:
    import bmesh  # type: ignore[import-not-found]
    import bpy  # type: ignore[import-not-found]
    import mathutils  # type: ignore[import-not-found]

    if not SOURCE_BLEND.exists():
        raise FileNotFoundError(f"Source blend not found: {SOURCE_BLEND}")

    def count_tris(mesh_data) -> int:
        return sum(max(0, len(poly.vertices) - 2) for poly in mesh_data.polygons)

    def center_and_ground(obj) -> tuple[float, float, float]:
        bpy.context.view_layer.update()
        xs: list[float] = []
        ys: list[float] = []
        zs: list[float] = []
        for corner in obj.bound_box:
            pt = obj.matrix_world @ mathutils.Vector(corner)
            xs.append(pt.x)
            ys.append(pt.y)
            zs.append(pt.z)
        cx = (min(xs) + max(xs)) * 0.5
        cy = (min(ys) + max(ys)) * 0.5
        min_z = min(zs)
        obj.location = (
            obj.location[0] - cx,
            obj.location[1] - cy,
            obj.location[2] - min_z,
        )
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        return (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No MESH objects found in wood_wall.blend")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objs:
        obj.select_set(True)
    target = mesh_objs[0]
    bpy.context.view_layer.objects.active = target
    if len(mesh_objs) > 1:
        bpy.ops.object.join()
        target = bpy.context.view_layer.objects.active

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    orig_tris = count_tris(target.data)
    print(f"[SOURCE] wood_wall.blend loaded | tris: {orig_tris:,}")

    if orig_tris > PRE_DECIMATE_TRIS:
        ratio = max(0.0001, min(1.0, PRE_DECIMATE_TRIS / float(orig_tris)))
        mod = target.modifiers.new(name="PreSliceDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.delimit = {"UV"}
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        print(f"[PRE-DECIMATE] tris: {orig_tris:,} -> {count_tris(target.data):,}")

    # Keep smooth shading for baked normal map
    for poly in target.data.polygons:
        poly.use_smooth = True

    with tempfile.TemporaryDirectory() as tmp_dir:
        base_blend = Path(tmp_dir) / "wood_wall_predecimated.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(base_blend), compress=True)

        for out_name, x_min, x_max in SLICES:
            bpy.ops.wm.open_mainfile(filepath=str(base_blend))
            obj = [o for o in bpy.data.objects if o.type == "MESH"][0]

            bm = bmesh.new()
            bm.from_mesh(obj.data)

            def bisect_and_cap(plane_co, plane_no) -> None:
                ret = bmesh.ops.bisect_plane(
                    bm,
                    geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
                    plane_co=plane_co,
                    plane_no=plane_no,
                    clear_outer=True,
                    use_snap_center=False,
                )
                cut_edges = [
                    elem for elem in ret.get("geom_cut", []) if isinstance(elem, bmesh.types.BMEdge)
                ]
                if cut_edges:
                    try:
                        bmesh.ops.holes_fill(bm, edges=cut_edges, sides=0)
                    except Exception as exc:
                        print(f"[WARN] holes_fill partial on {out_name}: {exc}")

            bisect_and_cap((x_min, 0.0, 0.0), (-1.0, 0.0, 0.0))
            bisect_and_cap((x_max, 0.0, 0.0), (1.0, 0.0, 0.0))

            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.to_mesh(obj.data)
            bm.free()
            obj.data.validate(verbose=False)
            obj.data.update()

            dims = center_and_ground(obj)
            tris = count_tris(obj.data)
            out_path = STRUCTURES_DEV_DIR / out_name
            bpy.ops.wm.save_as_mainfile(filepath=str(out_path), compress=True)
            print(
                f"[SLICE] {out_name} | X=[{x_min:.3f}, {x_max:.3f}] | "
                f"tris: {tris:,} | dims (W,D,H): ({dims[0]:.3f}, {dims[1]:.3f}, {dims[2]:.3f}) m | "
                f"size: {out_path.stat().st_size / (1024 * 1024):.1f} MB"
            )

    print("[DONE] Modular wood wall kit raw blends created.")


if __name__ == "__main__":
    main()
