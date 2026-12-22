"""Collection-driven, non-destructive Blender GLB export script for Barrowfolk gear assets.

Run inside the open Blender session (or headless via
`blender --background "low_poly_char/260827_LOW POLY CHARACTER.blend" --python apps/barrowfolk-web/scripts/export-blender-assets.py`).

Reads source meshes directly from Blender Collections (keeping the `.blend` file
completely granular and untouched):
- `Body Armor` collection -> combined `Body Armor` mesh
- `Legs Armor` collection -> combined `Legs Armor` mesh
- `Quiver` collection -> combined `Quiver` mesh
- `Projectiles` collection -> `default_arrow` mesh

Preserves each object's assigned Blender material (`Outfit 1`, `Outfit 1_Fixed`,
`Bow`, etc.) so tintable cloth and fixed-color metal plates stay separate inside
the exported multi-primitive meshes with zero hardcoded piece lists.

Exports `apps/barrowfolk-web/assets-src/models/CombinedGear.glb` with only
`Character_RIG` and those 4 skinned meshes (no animations), keeping `Brow_Draw.glb`
byte-for-byte untouched.
"""

from pathlib import Path
import bpy


REPO_ROOT = Path("/Users/christiankaseburg/Documents/projects/personal/average.dev")
OUTPUT_GLB = REPO_ROOT / "apps/barrowfolk-web/assets-src/models/CombinedGear.glb"

COMBINED_COLLECTION_EXPORTS = (
    ("Body Armor", "Body Armor"),
    ("Legs Armor", "Legs Armor"),
    ("Quiver", "Quiver"),
)


def deselect_all() -> None:
    bpy.ops.object.select_all(action="DESELECT")


def select_only(objs: list[bpy.types.Object], active: bpy.types.Object | None = None) -> None:
    deselect_all()
    for obj in objs:
        obj.select_set(True)
    if active is not None:
        bpy.context.view_layer.objects.active = active
    elif objs:
        bpy.context.view_layer.objects.active = objs[0]


def has_fixed_color_material(obj: bpy.types.Object) -> bool:
    if obj.type != "MESH" or obj.data is None:
        return False
    return any(
        mat is not None and "outfit 1_fixed" in mat.name.lower()
        for mat in obj.data.materials
    )


def make_temp_copy(
    src_name: str,
    temp_objects: list[bpy.types.Object],
    temp_meshes: list[bpy.types.Mesh],
) -> bpy.types.Object:
    src = bpy.data.objects.get(src_name)
    if src is None or src.type != "MESH":
        raise RuntimeError(f"Required source mesh object not found in Blender scene: {src_name!r}")

    dup_mesh = src.data.copy()
    temp_meshes.append(dup_mesh)

    dup_obj = src.copy()
    dup_obj.data = dup_mesh
    dup_obj.name = f"__tmp_export_{src_name}"
    bpy.context.scene.collection.objects.link(dup_obj)
    temp_objects.append(dup_obj)

    # Preserve exact parent/inverse/transforms relative to Character_RIG.
    dup_obj.parent = src.parent
    dup_obj.parent_type = src.parent_type
    dup_obj.parent_bone = src.parent_bone
    dup_obj.matrix_parent_inverse = src.matrix_parent_inverse.copy()
    dup_obj.matrix_basis = src.matrix_basis.copy()
    dup_obj.hide_viewport = False
    dup_obj.hide_render = False
    dup_obj.hide_set(False)

    # Remove inactive UV layers (e.g. unused `map1`) so joined meshes align on `UVMap`.
    uv_layers = dup_mesh.uv_layers
    if "UVMap" in uv_layers:
        uv_layers["UVMap"].active = True
        uv_layers["UVMap"].active_render = True
        for uv in list(uv_layers):
            if uv.name != "UVMap":
                uv_layers.remove(uv)

    # Apply all non-ARMATURE modifiers (e.g. Solidify on Hood, Smooth by Angle) while keeping Armature live.
    select_only([dup_obj], active=dup_obj)
    for mod in list(dup_obj.modifiers):
        if mod.type == "ARMATURE":
            continue
        mod_name = mod.name
        try:
            bpy.ops.object.modifier_apply(modifier=mod_name)
        except RuntimeError as exc:
            raise RuntimeError(
                f"Failed to apply modifier {mod_name!r} ({mod.type}) on temp copy of {src_name!r}: {exc}"
            ) from exc

    return dup_obj


def join_copies(
    copies: list[bpy.types.Object],
    final_name: str,
    temp_objects: list[bpy.types.Object],
    temp_meshes: list[bpy.types.Mesh],
) -> bpy.types.Object:
    if not copies:
        raise RuntimeError(f"No objects provided to join for {final_name!r}")

    target = copies[0]
    if len(copies) > 1:
        select_only(copies, active=target)
        bpy.ops.object.join()
        for joined in copies[1:]:
            if joined in temp_objects:
                temp_objects.remove(joined)

    target.name = final_name
    target.data.name = final_name
    if target.data not in temp_meshes:
        temp_meshes.append(target.data)
    return target


def build_combined_from_collection(
    collection_name: str,
    output_name: str,
    temp_objects: list[bpy.types.Object],
    temp_meshes: list[bpy.types.Mesh],
) -> bpy.types.Object:
    col = bpy.data.collections.get(collection_name)
    if col is None:
        raise RuntimeError(f"Required Blender collection not found: {collection_name!r}")

    mesh_objs = [obj for obj in col.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"Collection {collection_name!r} has no MESH objects to export.")

    # Deterministic order: tintable materials first, fixed-color armor plates second.
    mesh_objs.sort(key=lambda o: (has_fixed_color_material(o), o.name))
    copies = [make_temp_copy(obj.name, temp_objects, temp_meshes) for obj in mesh_objs]
    return join_copies(copies, output_name, temp_objects, temp_meshes)


def get_projectile_source_name() -> str:
    proj_col = bpy.data.collections.get("Projectiles")
    if proj_col is None:
        raise RuntimeError("Required Blender collection not found: 'Projectiles'")

    for candidate in ("default_arrow", "Arrow3.001"):
        obj = proj_col.objects.get(candidate)
        if obj is not None and obj.type == "MESH":
            return obj.name

    mesh_objs = [obj for obj in proj_col.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("Collection 'Projectiles' has no MESH objects to export.")
    return mesh_objs[0].name


def get_gltf_export_kwargs(filepath: Path) -> dict[str, object]:
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    candidates: dict[str, object] = {
        "filepath": str(filepath),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": False,
        "export_skins": True,
        "export_def_bones": True,
        "export_yup": True,
        "export_apply": False,
    }
    return {k: v for k, v in candidates.items() if k in valid_props}


def export_combined_gear() -> None:
    rig = bpy.data.objects.get("Character_RIG")
    if rig is None or rig.type != "ARMATURE":
        raise RuntimeError("Armature 'Character_RIG' not found in scene.")

    orig_mode = bpy.context.object.mode if bpy.context.object else "OBJECT"
    orig_active = bpy.context.view_layer.objects.active
    orig_selected = list(bpy.context.selected_objects)
    orig_pose_pos = rig.data.pose_position

    temp_objects: list[bpy.types.Object] = []
    temp_meshes: list[bpy.types.Mesh] = []

    try:
        if orig_mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")

        # Keep REST pose so modifier application, joining, and exported bind-pose match Character_RIG.
        rig.data.pose_position = "REST"
        bpy.context.view_layer.update()

        exported_meshes: list[bpy.types.Object] = []
        for col_name, out_name in COMBINED_COLLECTION_EXPORTS:
            combined = build_combined_from_collection(
                col_name, out_name, temp_objects, temp_meshes
            )
            mats = [m.name for m in combined.data.materials if m]
            print(f"{out_name}: verts={len(combined.data.vertices)}, mats={mats}")
            exported_meshes.append(combined)

        arrow_src_name = get_projectile_source_name()
        arrow_src_obj = bpy.data.objects[arrow_src_name]
        if arrow_src_name == "default_arrow":
            default_arrow = arrow_src_obj
        else:
            default_arrow = make_temp_copy(arrow_src_name, temp_objects, temp_meshes)
            default_arrow.name = "default_arrow"
            default_arrow.data.name = "default_arrow"
        arrow_mats = [m.name for m in default_arrow.data.materials if m]
        print(f"default_arrow (from {arrow_src_name}): verts={len(default_arrow.data.vertices)}, mats={arrow_mats}")
        exported_meshes.append(default_arrow)

        select_only([rig, *exported_meshes], active=rig)
        OUTPUT_GLB.parent.mkdir(parents=True, exist_ok=True)
        kwargs = get_gltf_export_kwargs(OUTPUT_GLB)
        print(f"Exporting {OUTPUT_GLB} with kwargs={sorted(kwargs.keys())}")
        result = bpy.ops.export_scene.gltf(**kwargs)
        print(f"glTF export result: {result}")
    finally:
        for obj in list(temp_objects):
            try:
                if obj and obj.name in bpy.data.objects:
                    bpy.data.objects.remove(obj, do_unlink=True)
            except ReferenceError:
                pass

        for mesh in list(temp_meshes):
            try:
                if mesh and mesh.name in bpy.data.meshes and mesh.users == 0:
                    bpy.data.meshes.remove(mesh)
            except ReferenceError:
                pass

        rig.data.pose_position = orig_pose_pos

        valid_sel = [o for o in orig_selected if o and o.name in bpy.data.objects]
        deselect_all()
        for obj in valid_sel:
            obj.select_set(True)
        if orig_active and orig_active.name in bpy.data.objects:
            bpy.context.view_layer.objects.active = orig_active
        bpy.context.view_layer.update()

    # Verify source collections and meshes remain intact with no leftover temp objects.
    for col_name in ("Body Armor", "Legs Armor", "Quiver", "Projectiles"):
        col = bpy.data.collections.get(col_name)
        if col is None or not any(o.type == "MESH" for o in col.objects):
            raise RuntimeError(f"Source collection missing or empty after cleanup: {col_name!r}")
    leftover = [o.name for o in bpy.data.objects if o.name.startswith("__tmp_export_")]
    if leftover:
        raise RuntimeError(f"Leftover temp objects found after cleanup: {leftover}")
    print("Verified source collections (Body Armor, Legs Armor, Quiver, Projectiles) remain intact.")


if __name__ == "__main__":
    export_combined_gear()
