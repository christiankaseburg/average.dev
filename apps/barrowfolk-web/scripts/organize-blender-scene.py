"""Idempotent Blender scene organizer for Barrowfolk low-poly character assets.

Run inside the open Blender session (does NOT auto-save `.blend` so you can
inspect the Outliner and save manually with Cmd+S).

Target collection hierarchy:
- Scene Collection
  - Low Poly Character
    - Character_RIG (ARMATURE)
    - Base Char (Base Character, Hair)
    - Outfit (Shirt, Belt, Pants, Shoes)
    - Armor
      - default_armor_set
        - Body Armor (Hood, Arm Guard, Shoulder Armor, Arm Armor)
        - Legs Armor (Shin Cloth, Shin Cloth 2, Knee Guard)
      - Quiver (Arrow Box, Arrow1)
    - Weapon (Sword, Bow)
    - Projectiles (default_arrow — renamed from Arrow3.001)
  - Render (untouched: Camera, Low Poly Character empty, Plane)

Also creates/assigns `Outfit 1_Fixed` (copied from `Outfit 1`, sharing the same
image textures) to Shoulder Armor, Arm Armor, and Knee Guard so the collection-driven
export preserves fixed vs. tintable armor colors with zero hardcoded mesh lists.
"""

import bpy


def ensure_collection(name: str, parent: bpy.types.Collection) -> bpy.types.Collection:
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)

    # Unlink from any existing parent other than the requested parent.
    scene_root = bpy.context.scene.collection
    if col.name in scene_root.children and parent != scene_root:
        scene_root.children.unlink(col)
    for other in bpy.data.collections:
        if other != parent and col.name in other.children:
            other.children.unlink(col)

    if col.name not in parent.children:
        parent.children.link(col)
    return col


def move_object_exclusively(obj: bpy.types.Object, target_col: bpy.types.Collection) -> None:
    for col in list(obj.users_collection):
        if col != target_col:
            col.objects.unlink(obj)
    if obj.name not in target_col.objects:
        target_col.objects.link(obj)


def assign_single_material(obj: bpy.types.Object, mat: bpy.types.Material) -> None:
    if obj.type != "MESH" or obj.data is None:
        return
    mesh = obj.data
    mesh.materials.clear()
    mesh.materials.append(mat)
    for poly in mesh.polygons:
        poly.material_index = 0


def dump_collection(col: bpy.types.Collection, indent: int = 0) -> None:
    prefix = "  " * indent
    print(f"{prefix}- Collection: {col.name}")
    for obj in sorted(col.objects, key=lambda o: o.name):
        parent_name = obj.parent.name if obj.parent else None
        mats = []
        if obj.type == "MESH" and obj.data:
            mats = [m.name for m in obj.data.materials if m]
        mat_str = f" | mats={mats}" if mats else ""
        print(f"{prefix}  * {obj.name} ({obj.type}) | parent={parent_name}{mat_str}")
    for child in col.children:
        dump_collection(child, indent + 1)


def organize_scene() -> None:
    scene_root = bpy.context.scene.collection
    lpc_col = bpy.data.collections.get("Low Poly Character")
    if lpc_col is None:
        raise RuntimeError("Collection 'Low Poly Character' not found in Blender scene.")

    # Ensure collection hierarchy (moves existing Armor out of Outfit under Low Poly Character).
    base_char_col = ensure_collection("Base Char", lpc_col)
    outfit_col = ensure_collection("Outfit", lpc_col)
    armor_col = ensure_collection("Armor", lpc_col)
    default_set_col = ensure_collection("default_armor_set", armor_col)
    body_armor_col = ensure_collection("Body Armor", default_set_col)
    legs_armor_col = ensure_collection("Legs Armor", default_set_col)
    quiver_col = ensure_collection("Quiver", armor_col)
    weapon_col = ensure_collection("Weapon", lpc_col)
    projectiles_col = ensure_collection("Projectiles", lpc_col)

    # Rename Arrow3.001 -> default_arrow (both object and mesh datablock).
    old_arrow = bpy.data.objects.get("Arrow3.001")
    if old_arrow is not None and bpy.data.objects.get("default_arrow") is None:
        old_arrow.name = "default_arrow"
        if old_arrow.data is not None:
            old_arrow.data.name = "default_arrow"
        print("Renamed 'Arrow3.001' -> 'default_arrow'")

    # Move Character_RIG and all character meshes strictly to their target collections.
    placements: dict[str, bpy.types.Collection] = {
        "Character_RIG": lpc_col,
        "Base Character": base_char_col,
        "Hair": base_char_col,
        "Shirt": outfit_col,
        "Belt": outfit_col,
        "Pants": outfit_col,
        "Shoes": outfit_col,
        "Hood": body_armor_col,
        "Arm Guard": body_armor_col,
        "Shoulder Armor": body_armor_col,
        "Arm Armor": body_armor_col,
        "Shin Cloth": legs_armor_col,
        "Shin Cloth 2": legs_armor_col,
        "Knee Guard": legs_armor_col,
        "Arrow Box": quiver_col,
        "Arrow1": quiver_col,
        "Sword": weapon_col,
        "Bow": weapon_col,
        "default_arrow": projectiles_col,
    }

    for obj_name, target_col in placements.items():
        obj = bpy.data.objects.get(obj_name)
        if obj is None:
            raise RuntimeError(f"Expected object not found in Blender scene: {obj_name!r}")
        move_object_exclusively(obj, target_col)

    # Ensure persistent Outfit 1_Fixed material sharing the exact same texture images as Outfit 1.
    outfit_mat = bpy.data.materials.get("Outfit 1")
    if outfit_mat is None:
        raise RuntimeError("Material 'Outfit 1' not found in Blender scene.")

    outfit_fixed = bpy.data.materials.get("Outfit 1_Fixed")
    if outfit_fixed is None:
        outfit_fixed = outfit_mat.copy()
        outfit_fixed.name = "Outfit 1_Fixed"
        print("Created persistent material 'Outfit 1_Fixed' from 'Outfit 1'")

    tintable_names = ("Hood", "Arm Guard", "Shin Cloth", "Shin Cloth 2")
    fixed_names = ("Shoulder Armor", "Arm Armor", "Knee Guard")

    for name in tintable_names:
        assign_single_material(bpy.data.objects[name], outfit_mat)
    for name in fixed_names:
        assign_single_material(bpy.data.objects[name], outfit_fixed)

    print("\n=== ORGANIZED SCENE TREE ===")
    dump_collection(scene_root)


if __name__ == "__main__":
    organize_scene()
