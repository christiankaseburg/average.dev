"""Prepares, scales, segments, sockets, and animates Palisade's 52-bone base character.

Reads (non-destructively):
  - apps/palisade-web/assets/development/characters/base_character_updated.glb
      (Meshy 52-bone SmartRigArmature, 3,000 tris, 1.90m, Idle_12/Walking/Running @ 30 fps)
  - apps/palisade-web/assets/development/characters/base_character_punches_raw.glb
      (Meshy API rig task 01a2be20-7e81-7159-96d3-2326c7ac9944, animation task
       01a2be21-4a4c-7416-b9be-2cad5f8e14af, Left/Right Jab from Guard @ 30 fps)
  - apps/palisade-web/assets/development/characters/base_character_weapons_raw.glb
      (Meshy API animation task 01a2be4f-65a3-7685-b28b-72008e99e4ec,
       Right_Hand_Sword_Slash, Left_Slash, Thrust_Slash, Archery_Shot, Archery_Shot_1 @ 30 fps)
  - apps/palisade-web/assets/development/characters/base_character_sword_combos_raw.glb
      (Meshy API animation task 01a2be61-0d2f-703d-bb35-15deeaddcbcc,
       Double_Combo_Attack, Weapon_Combo, Weapon_Combo_1, Weapon_Combo_2 @ 30 fps)
  - apps/palisade-web/assets/development/characters/base_character.blend
      (Used read-only with CLOTH_UV_ISLANDS for deterministic loincloth face classification)

Outputs:
  - apps/palisade-web/assets/staging/characters/character_base.blend
  - apps/palisade-web/assets/staging/characters/character_base.glb

Key guarantees:
  1. Exact 1.70m hero height baked into mesh vertices, bone head/tail, and animation
     Hips locations so armature, meshes, and all 12 sockets keep exact (1, 1, 1) scale.
  2. Anatomical 7-region mesh segmentation for zero-z-fighting / zero-overdraw culling:
       BaseCharacter_Head, BaseCharacter_Torso, BaseCharacter_Hands, BaseCharacter_Pelvis,
       BaseCharacter_UpperLegs, BaseCharacter_Feet (Character_Skin), plus
       BaseCharacter_Legs_Default (Character_Cloth).
  3. 12 canonical bone-parented sockets aligned to Palisade world axes in rest pose.
  4. 8 cleaned, in-place 30 fps NLA clips: Idle, Walk, Run, Attack_Punch_1, Attack_Punch_2,
     Attack_Sword_1, Attack_Sword_2, Attack_Bow_Shot.
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector, bvhtree

REPO_ROOT = Path(
    os.environ.get(
        "PALISADE_REPO",
        str(Path(__file__).resolve().parents[3]),
    )
)
DEV_CHARS_DIR = REPO_ROOT / "apps/palisade-web/assets/development/characters"
UPDATED_GLB = DEV_CHARS_DIR / "base_character_updated.glb"
PUNCHES_GLB = DEV_CHARS_DIR / "base_character_punches_raw.glb"
WEAPONS_GLB = DEV_CHARS_DIR / "base_character_weapons_raw.glb"
SWORD_COMBOS_GLB = DEV_CHARS_DIR / "base_character_sword_combos_raw.glb"
MAGE_GLB = DEV_CHARS_DIR / "base_character_mage_fantasy_raw.glb"
INFERNO_GLB = REPO_ROOT / "apps/palisade-web/assets-src/raw/base_character_inferno_raw.glb"
LEGACY_DEV_BLEND = DEV_CHARS_DIR / "base_character.blend"

STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/characters"
STAGING_BLEND = STAGING_DIR / "character_base.blend"
STAGING_GLB = STAGING_DIR / "character_base.glb"

FPS = 30
TARGET_HEIGHT = 1.70
DEFAULT_SKIN_HEX = "#DCAA82"
DEFAULT_CLOTH_HEX = "#7A634B"

# UV islands belonging exclusively to the loincloth wrap inside base_character.blend.
LEGACY_CLOTH_UV_ISLANDS = {
    14, 15, 20, 21, 22, 23, 24, 25, 26, 27,
    29, 32, 35, 36, 37, 38, 42, 43, 45, 46,
    50, 51, 52, 53, 54, 55, 56, 57,
}

# Exact bone map from Meshy 24-bone API rig -> Meshy 52-bone SmartRigArmature.
PUNCH_TO_SMART_MAP = {
    "Hips": "mixamorig:Hips",
    "Spine02": "mixamorig:Spine",
    "Spine01": "mixamorig:Spine1",
    "Spine": "mixamorig:Spine2",
    "neck": "mixamorig:Neck",
    "Head": "mixamorig:Head",
    "LeftShoulder": "mixamorig:LeftShoulder",
    "LeftArm": "mixamorig:LeftArm",
    "LeftForeArm": "mixamorig:LeftForeArm",
    "LeftHand": "mixamorig:LeftHand",
    "RightShoulder": "mixamorig:RightShoulder",
    "RightArm": "mixamorig:RightArm",
    "RightForeArm": "mixamorig:RightForeArm",
    "RightHand": "mixamorig:RightHand",
    "LeftUpLeg": "mixamorig:LeftUpLeg",
    "LeftLeg": "mixamorig:LeftLeg",
    "LeftFoot": "mixamorig:LeftFoot",
    "LeftToeBase": "mixamorig:LeftToeBase",
    "RightUpLeg": "mixamorig:RightUpLeg",
    "RightLeg": "mixamorig:RightLeg",
    "RightFoot": "mixamorig:RightFoot",
    "RightToeBase": "mixamorig:RightToeBase",
}

CLOTH_ALLOWED_BONES = {
    "mixamorig:Hips",
    "mixamorig:Spine",
    "mixamorig:LeftUpLeg",
    "mixamorig:RightUpLeg",
    "mixamorig:LeftLeg",
    "mixamorig:RightLeg",
}

HAND_BONES_L = {
    "mixamorig:LeftHand",
    "mixamorig:LeftHandIndex1", "mixamorig:LeftHandIndex2", "mixamorig:LeftHandIndex3",
    "mixamorig:LeftHandMiddle1", "mixamorig:LeftHandMiddle2", "mixamorig:LeftHandMiddle3",
    "mixamorig:LeftHandRing1", "mixamorig:LeftHandRing2", "mixamorig:LeftHandRing3",
    "mixamorig:LeftHandPinky1", "mixamorig:LeftHandPinky2", "mixamorig:LeftHandPinky3",
    "mixamorig:LeftHandThumb1", "mixamorig:LeftHandThumb2", "mixamorig:LeftHandThumb3",
}
HAND_BONES_R = {n.replace("Left", "Right") for n in HAND_BONES_L}
HAND_BONES = HAND_BONES_L | HAND_BONES_R
HEAD_BONES = {"mixamorig:Head", "mixamorig:Neck"}
FOOT_BONES = {
    "mixamorig:LeftFoot", "mixamorig:LeftToeBase",
    "mixamorig:RightFoot", "mixamorig:RightToeBase",
}
LEG_BONES = {
    "mixamorig:LeftUpLeg", "mixamorig:LeftLeg",
    "mixamorig:RightUpLeg", "mixamorig:RightLeg",
} | FOOT_BONES


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def get_action_fcurves(action: bpy.types.Action) -> list:
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    if hasattr(action, "layers"):
        return [
            fc
            for layer in action.layers
            for strip in layer.strips
            for cb in getattr(strip, "channelbags", [])
            for fc in cb.fcurves
        ]
    return []


def remove_fcurve(action: bpy.types.Action, fc) -> None:
    if hasattr(action, "fcurves"):
        action.fcurves.remove(fc)
        return
    if hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                for cb in getattr(strip, "channelbags", []):
                    if fc in cb.fcurves[:]:
                        cb.fcurves.remove(fc)
                        return


def assign_action(arm_obj: bpy.types.Object, action: bpy.types.Action) -> None:
    ad = arm_obj.animation_data_create()
    ad.action = action
    if hasattr(ad, "action_slot") and hasattr(action, "slots") and len(action.slots) > 0:
        ad.action_slot = action.slots[0]


def configure_material(
    base_mat: bpy.types.Material,
    name: str,
    color_hex: str,
    roughness: float,
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)
    mat = base_mat.copy()
    mat.name = name
    rgba = hex_rgba(color_hex)
    mat.diffuse_color = rgba
    if mat.node_tree:
        bsdf = next(
            (n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"),
            None,
        )
        if bsdf:
            base_color_input = bsdf.inputs["Base Color"]
            for link in list(base_color_input.links):
                mat.node_tree.links.remove(link)
            base_color_input.default_value = rgba
            bsdf.inputs["Roughness"].default_value = roughness
            bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def compute_uv_islands(bm: bmesh.types.BMesh) -> list[list[bmesh.types.BMFace]]:
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.active
    vert_uv_faces: dict[tuple[int, tuple[float, float]], list[bmesh.types.BMFace]] = {}
    for face in bm.faces:
        for loop in face.loops:
            uv = (round(loop[uv_layer].uv.x, 4), round(loop[uv_layer].uv.y, 4))
            vert_uv_faces.setdefault((loop.vert.index, uv), []).append(face)
    visited: set[int] = set()
    islands: list[list[bmesh.types.BMFace]] = []
    for face in bm.faces:
        if face.index in visited:
            continue
        stack = [face]
        visited.add(face.index)
        island: list[bmesh.types.BMFace] = []
        while stack:
            cur = stack.pop()
            island.append(cur)
            for loop in cur.loops:
                uv = (round(loop[uv_layer].uv.x, 4), round(loop[uv_layer].uv.y, 4))
                for nb in vert_uv_faces.get((loop.vert.index, uv), []):
                    if nb.index not in visited:
                        visited.add(nb.index)
                        stack.append(nb)
        islands.append(island)
    return islands


def build_legacy_cloth_bvhs() -> tuple[bvhtree.BVHTree, bvhtree.BVHTree]:
    """Loads untouched development/base_character.blend into memory to build cloth/body BVHs."""
    with bpy.data.libraries.load(str(LEGACY_DEV_BLEND), link=False) as (data_from, data_to):
        data_to.objects = list(data_from.objects)

    legacy_obj = next(o for o in data_to.objects if o is not None and o.type == "MESH")
    bm_cloth = bmesh.new()
    bm_body = bmesh.new()
    bm_src = bmesh.new()
    bm_src.from_mesh(legacy_obj.data)
    islands = compute_uv_islands(bm_src)

    cloth_face_indices = set()
    for idx, isl in enumerate(islands):
        if idx in LEGACY_CLOTH_UV_ISLANDS:
            for f in isl:
                cloth_face_indices.add(f.index)

    verts_cloth = [bm_cloth.verts.new(legacy_obj.matrix_world @ v.co) for v in bm_src.verts]
    verts_body = [bm_body.verts.new(legacy_obj.matrix_world @ v.co) for v in bm_src.verts]
    for f in bm_src.faces:
        if f.index in cloth_face_indices:
            bm_cloth.faces.new([verts_cloth[v.index] for v in f.verts])
        else:
            bm_body.faces.new([verts_body[v.index] for v in f.verts])

    cloth_bvh = bvhtree.BVHTree.FromBMesh(bm_cloth)
    body_bvh = bvhtree.BVHTree.FromBMesh(bm_body)

    bm_src.free()
    bm_cloth.free()
    bm_body.free()
    for o in data_to.objects:
        if o is not None:
            bpy.data.objects.remove(o, do_unlink=True)
    return cloth_bvh, body_bvh


def bake_uniform_scale_and_ground(
    mesh_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    target_height: float,
) -> float:
    """Bakes exact scale + grounding into mesh verts, edit bones, and action Hips locations."""
    verts_w = [mesh_obj.matrix_world @ v.co for v in mesh_obj.data.vertices]
    min_x = min(v.x for v in verts_w)
    max_x = max(v.x for v in verts_w)
    min_y = min(v.y for v in verts_w)
    max_y = max(v.y for v in verts_w)
    min_z = min(v.z for v in verts_w)
    max_z = max(v.z for v in verts_w)
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5
    scale = target_height / (max_z - min_z)
    offset = Vector((-cx, -cy, -min_z))

    # Bake vertices
    for v in mesh_obj.data.vertices:
        wp = mesh_obj.matrix_world @ v.co
        v.co = (wp + offset) * scale
    mesh_obj.matrix_world = Matrix.Identity(4)
    mesh_obj.data.update()

    # Bake armature edit bones
    arm_world = arm_obj.matrix_world.copy()
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in arm_obj.data.edit_bones:
        eb.head = ((arm_world @ eb.head) + offset) * scale
        eb.tail = ((arm_world @ eb.tail) + offset) * scale
    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.matrix_world = Matrix.Identity(4)

    # Scale animation location fcurves (relative pose bone offsets) by `scale`.
    for act in bpy.data.actions:
        for fc in get_action_fcurves(act):
            if fc.data_path.endswith(".location"):
                for kp in fc.keyframe_points:
                    kp.co.y *= scale
                    kp.handle_left.y *= scale
                    kp.handle_right.y *= scale
                fc.update()

    return scale


def extract_region_mesh(
    source_obj: bpy.types.Object,
    face_indices: set[int],
    name: str,
    mat: bpy.types.Material,
    arm_obj: bpy.types.Object,
) -> bpy.types.Object:
    """Copies a subset of faces preserving UVs, normals, and exact vertex group weights."""
    dup_data = source_obj.data.copy()
    dup_data.name = name
    dup_obj = bpy.data.objects.new(name, dup_data)
    bpy.context.scene.collection.objects.link(dup_obj)
    dup_obj.matrix_world = Matrix.Identity(4)

    # Copy vertex groups definition + weights automatically via object copy!
    temp_copy = source_obj.copy()
    temp_copy.data = dup_data
    bpy.data.objects.remove(dup_obj, do_unlink=True)
    temp_copy.name = name
    bpy.context.scene.collection.objects.link(temp_copy)
    temp_copy.matrix_world = Matrix.Identity(4)

    # Delete faces NOT in face_indices while keeping surviving vertices + weights intact.
    bpy.ops.object.select_all(action="DESELECT")
    temp_copy.select_set(True)
    bpy.context.view_layer.objects.active = temp_copy
    bm = bmesh.new()
    bm.from_mesh(temp_copy.data)
    bm.faces.ensure_lookup_table()
    to_delete = [f for f in bm.faces if f.index not in face_indices]
    bmesh.ops.delete(bm, geom=to_delete, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(temp_copy.data)
    bm.free()

    temp_copy.data.materials.clear()
    temp_copy.data.materials.append(mat)
    for poly in temp_copy.data.polygons:
        poly.use_smooth = True
    temp_copy.data.update()

    # Bind to armature cleanly
    temp_copy.parent = arm_obj
    temp_copy.parent_type = "OBJECT"
    arm_mod = next((m for m in temp_copy.modifiers if m.type == "ARMATURE"), None)
    if arm_mod is None:
        arm_mod = temp_copy.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj
    return temp_copy


def build_pelvis_core(
    scene: bpy.types.Scene,
    arm_obj: bpy.types.Object,
    skin_mat: bpy.types.Material,
) -> bpy.types.Object:
    """Adds recessed skin pelvis core tucked inside the loincloth for zero gaps when bare."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    def add_ring(z: float, rx: float, ry: float, cy: float = -0.005, segs: int = 12):
        return [
            bm.verts.new((math.cos((i / segs) * math.tau) * rx, cy + math.sin((i / segs) * math.tau) * ry, z))
            for i in range(segs)
        ]

    def loft(r0, r1):
        n = len(r0)
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.smooth = True
            for loop in f.loops:
                loop[uv_layer].uv = (0.02, 0.02)

    def cap_ring(ring, flip: bool = False):
        f = bm.faces.new(list(reversed(ring)) if flip else ring)
        f.smooth = True
        for loop in f.loops:
            loop[uv_layer].uv = (0.02, 0.02)

    rings = [
        add_ring(0.730, 0.082, 0.056, cy=-0.008, segs=12),
        add_ring(0.805, 0.106, 0.068, cy=-0.008, segs=12),
        add_ring(0.880, 0.118, 0.072, cy=-0.010, segs=12),
        add_ring(0.955, 0.116, 0.070, cy=-0.012, segs=12),
    ]
    for i in range(len(rings) - 1):
        loft(rings[i], rings[i + 1])
    cap_ring(rings[0], flip=True)
    cap_ring(rings[-1], flip=False)

    # Compact upper-thigh sockets recessed cleanly under loincloth hem
    for sx in (1.0, -1.0):
        t0 = [
            bm.verts.new((
                sx * 0.102 + math.cos((i / 10) * math.tau) * 0.052,
                -0.004 + math.sin((i / 10) * math.tau) * 0.054,
                0.665,
            ))
            for i in range(10)
        ]
        t1 = [
            bm.verts.new((
                sx * 0.104 + math.cos((i / 10) * math.tau) * 0.058,
                -0.004 + math.sin((i / 10) * math.tau) * 0.060,
                0.840,
            ))
            for i in range(10)
        ]
        loft(t0, t1)
        cap_ring(t0, flip=True)
        cap_ring(t1, flip=False)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new("BaseCharacter_Pelvis")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("BaseCharacter_Pelvis", mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(skin_mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True

    vg_hips = obj.vertex_groups.new(name="mixamorig:Hips")
    vg_l = obj.vertex_groups.new(name="mixamorig:LeftUpLeg")
    vg_r = obj.vertex_groups.new(name="mixamorig:RightUpLeg")
    for v in obj.data.vertices:
        if v.co.z < 0.785 and abs(v.co.x) > 0.045:
            t = max(0.0, min(1.0, (0.785 - v.co.z) / 0.10))
            (vg_l if v.co.x > 0 else vg_r).add([v.index], 0.35 + 0.55 * t, "REPLACE")
            vg_hips.add([v.index], 1.0 - (0.35 + 0.55 * t), "REPLACE")
        else:
            vg_hips.add([v.index], 1.0, "REPLACE")

    obj.parent = arm_obj
    arm_mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = arm_obj
    return obj


def clean_weights(
    mesh_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    allowed_bones: set[str] | None = None,
) -> dict:
    groups_by_index = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    groups_by_name = {vg.name: vg for vg in mesh_obj.vertex_groups}

    reassigned = 0
    for vert in mesh_obj.data.vertices:
        if allowed_bones is not None:
            for g in list(vert.groups):
                if groups_by_index.get(g.group, "") not in allowed_bones:
                    mesh_obj.vertex_groups[g.group].remove([vert.index])

        remaining = sorted(
            ((g.group, g.weight) for g in vert.groups if g.weight > 1e-5),
            key=lambda item: item[1],
            reverse=True,
        )
        if len(remaining) > 4:
            for gid, _ in remaining[4:]:
                mesh_obj.vertex_groups[gid].remove([vert.index])
            remaining = remaining[:4]
        total = sum(w for _, w in remaining)
        if total < 1e-5:
            fallback = "mixamorig:Hips"
            if fallback not in groups_by_name:
                groups_by_name[fallback] = mesh_obj.vertex_groups.new(name=fallback)
            groups_by_name[fallback].add([vert.index], 1.0, "REPLACE")
            reassigned += 1
        elif abs(total - 1.0) > 1e-4:
            for gid, w in remaining:
                mesh_obj.vertex_groups[gid].add([vert.index], w / total, "REPLACE")

    unweighted = sum(
        1 for v in mesh_obj.data.vertices if sum(g.weight for g in v.groups) < 1e-4
    )
    return {"verts": len(mesh_obj.data.vertices), "reassigned": reassigned, "unweighted": unweighted}


def dominant_bone_name(mesh_obj: bpy.types.Object, poly: bpy.types.MeshPolygon) -> str:
    totals: dict[str, float] = {}
    vgs = mesh_obj.vertex_groups
    for vi in poly.vertices:
        v = mesh_obj.data.vertices[vi]
        for g in v.groups:
            name = vgs[g.group].name
            totals[name] = totals.get(name, 0.0) + g.weight
    if not totals:
        return "mixamorig:Hips"
    return max(totals.items(), key=lambda kv: kv[1])[0]


def segment_character_meshes(
    source_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    skin_mat: bpy.types.Material,
    cloth_mat: bpy.types.Material,
    cloth_bvh: bvhtree.BVHTree,
    body_bvh: bvhtree.BVHTree,
) -> dict[str, bpy.types.Object]:
    """Splits Mesh_0 into 6 skin region meshes + 1 default loincloth mesh (+ pelvis core)."""
    regions: dict[str, set[int]] = {
        "BaseCharacter_Head": set(),
        "BaseCharacter_Torso": set(),
        "BaseCharacter_Hands": set(),
        "BaseCharacter_UpperLegs": set(),
        "BaseCharacter_Feet": set(),
        "BaseCharacter_Legs_Default": set(),
    }

    for poly in source_obj.data.polygons:
        c = poly.center
        _, _, _, dc = cloth_bvh.find_nearest(c)
        _, _, _, db = body_bvh.find_nearest(c)
        # Strict loincloth check within waist/thigh band
        if dc < db and 0.56 <= c.z <= 1.04:
            regions["BaseCharacter_Legs_Default"].add(poly.index)
            continue

        bname = dominant_bone_name(source_obj, poly)
        if bname in HAND_BONES and c.z < 0.855:
            regions["BaseCharacter_Hands"].add(poly.index)
        elif bname in HEAD_BONES or c.z > 1.395:
            regions["BaseCharacter_Head"].add(poly.index)
        elif bname in FOOT_BONES or c.z < 0.145:
            regions["BaseCharacter_Feet"].add(poly.index)
        elif bname in LEG_BONES or (c.z < 0.90 and abs(c.x) < 0.305):
            regions["BaseCharacter_UpperLegs"].add(poly.index)
        else:
            regions["BaseCharacter_Torso"].add(poly.index)

    created: dict[str, bpy.types.Object] = {}
    for name, fset in regions.items():
        mat = cloth_mat if name == "BaseCharacter_Legs_Default" else skin_mat
        obj = extract_region_mesh(source_obj, fset, name, mat, arm_obj)
        allowed = CLOTH_ALLOWED_BONES if name == "BaseCharacter_Legs_Default" else None
        stats = clean_weights(obj, arm_obj, allowed)
        print(f"  [REGION] {name:28s}: faces={len(fset):4d} verts={stats['verts']:4d} unweighted={stats['unweighted']}")
        created[name] = obj

    pelvis_obj = build_pelvis_core(bpy.context.scene, arm_obj, skin_mat)
    stats_p = clean_weights(pelvis_obj, arm_obj, None)
    print(f"  [REGION] {'BaseCharacter_Pelvis':28s}: faces={len(pelvis_obj.data.polygons):4d} verts={stats_p['verts']:4d} unweighted={stats_p['unweighted']}")
    created["BaseCharacter_Pelvis"] = pelvis_obj

    bpy.data.objects.remove(source_obj, do_unlink=True)
    return created


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 <= edge0:
        return 1.0 if x >= edge1 else 0.0
    u = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return u * u * (3.0 - 2.0 * u)


def smootherstep(edge0: float, edge1: float, x: float) -> float:
    if edge1 <= edge0:
        return 1.0 if x >= edge1 else 0.0
    u = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return u * u * u * (u * (6.0 * u - 15.0) + 10.0)


ARM_BONE_TOKENS = (
    "LeftShoulder",
    "LeftArm",
    "LeftForeArm",
    "LeftHand",
    "RightShoulder",
    "RightArm",
    "RightForeArm",
    "RightHand",
)


def is_arm_bone(bone_name: str) -> bool:
    return any(tok in bone_name for tok in ARM_BONE_TOKENS)


def set_bezier_auto_clamped(action: bpy.types.Action) -> None:
    for fc in get_action_fcurves(action):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
        fc.update()


def verify_quaternion_continuity(action: bpy.types.Action, label: str) -> tuple[int, float, str]:
    by_bone: dict[str, dict[int, list[float]]] = {}
    for fc in get_action_fcurves(action):
        if "rotation_quaternion" in fc.data_path:
            by_bone.setdefault(fc.data_path, {})[fc.array_index] = [
                kp.co.y for kp in fc.keyframe_points
            ]
    flips = 0
    max_step_deg = 0.0
    worst = ""
    for dp, comps in by_bone.items():
        if len(comps) != 4:
            continue
        n = len(comps[0])
        for i in range(1, n):
            q0 = Quaternion((comps[0][i - 1], comps[1][i - 1], comps[2][i - 1], comps[3][i - 1])).normalized()
            q1 = Quaternion((comps[0][i], comps[1][i], comps[2][i], comps[3][i])).normalized()
            d = q0.dot(q1)
            if d < 0.0:
                flips += 1
            ang = math.degrees(2.0 * math.acos(min(1.0, abs(d))))
            if ang > max_step_deg:
                max_step_deg = ang
                worst = f"{dp}@{i}"
    print(f"  [SMOOTH] {label:16s}: flips={flips} max_step={max_step_deg:.1f}deg ({worst})")
    return flips, max_step_deg, worst


def capture_idle_pose(
    arm_obj: bpy.types.Object,
    idle_action: bpy.types.Action,
) -> tuple[dict[str, Quaternion], Vector]:
    scene = bpy.context.scene
    assign_action(arm_obj, idle_action)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    idle_quats: dict[str, Quaternion] = {}
    for pb in arm_obj.pose.bones:
        q = (
            pb.rotation_quaternion.copy()
            if pb.rotation_mode == "QUATERNION"
            else pb.rotation_euler.to_quaternion()
        )
        idle_quats[pb.name] = q.normalized()
    idle_hips_loc = arm_obj.pose.bones["mixamorig:Hips"].location.copy()
    return idle_quats, idle_hips_loc


def build_hand_grip_quats(side: str, grip_mode: str) -> dict[str, Quaternion]:
    """Returns per-finger rest-relative curl quaternions for a given hand grip preset."""
    sign = 1.0 if side == "Left" else -1.0
    presets = {
        "fist": {
            "Index1": 1.05, "Index2": 1.30, "Index3": 0.90,
            "Middle1": 1.12, "Middle2": 1.35, "Middle3": 0.95,
            "Ring1": 1.15, "Ring2": 1.35, "Ring3": 0.95,
            "Pinky1": 1.18, "Pinky2": 1.32, "Pinky3": 0.90,
            "Thumb1": 0.65, "Thumb2": 0.70, "Thumb3": 0.55,
        },
        "sword": {
            "Index1": 0.98, "Index2": 1.18, "Index3": 0.78,
            "Middle1": 1.05, "Middle2": 1.24, "Middle3": 0.85,
            "Ring1": 1.08, "Ring2": 1.26, "Ring3": 0.88,
            "Pinky1": 1.12, "Pinky2": 1.22, "Pinky3": 0.82,
            "Thumb1": 0.52, "Thumb2": 0.60, "Thumb3": 0.45,
        },
        "bow": {
            "Index1": 0.85, "Index2": 1.08, "Index3": 0.72,
            "Middle1": 0.92, "Middle2": 1.14, "Middle3": 0.76,
            "Ring1": 0.96, "Ring2": 1.16, "Ring3": 0.78,
            "Pinky1": 1.00, "Pinky2": 1.12, "Pinky3": 0.74,
            "Thumb1": 0.25, "Thumb2": 0.28, "Thumb3": 0.18,
        },
        "bowstring": {
            "Index1": 0.92, "Index2": 1.18, "Index3": 0.80,
            "Middle1": 0.96, "Middle2": 1.22, "Middle3": 0.84,
            "Ring1": 0.92, "Ring2": 1.15, "Ring3": 0.78,
            "Pinky1": 0.55, "Pinky2": 0.62, "Pinky3": 0.40,
            "Thumb1": 0.30, "Thumb2": 0.25, "Thumb3": 0.20,
        },
        "relaxed": {
            "Index1": 0.36, "Index2": 0.44, "Index3": 0.28,
            "Middle1": 0.40, "Middle2": 0.48, "Middle3": 0.32,
            "Ring1": 0.44, "Ring2": 0.50, "Ring3": 0.34,
            "Pinky1": 0.48, "Pinky2": 0.52, "Pinky3": 0.36,
            "Thumb1": 0.18, "Thumb2": 0.20, "Thumb3": 0.12,
        },
        "open_palm": {
            "Index1": 0.08, "Index2": 0.10, "Index3": 0.06,
            "Middle1": 0.10, "Middle2": 0.12, "Middle3": 0.08,
            "Ring1": 0.14, "Ring2": 0.16, "Ring3": 0.10,
            "Pinky1": 0.18, "Pinky2": 0.20, "Pinky3": 0.12,
            "Thumb1": 0.05, "Thumb2": 0.06, "Thumb3": 0.04,
        },
    }
    curl = presets.get(grip_mode, presets["fist"])
    out: dict[str, Quaternion] = {}
    for seg, angle in curl.items():
        fname = f"mixamorig:{side}Hand{seg}"
        if "Thumb" in seg:
            out[fname] = Euler(
                (-0.35 * angle, -sign * 0.45 * angle, sign * angle * 1.15)
            ).to_quaternion().normalized()
        else:
            out[fname] = Euler((0.0, 0.0, sign * angle)).to_quaternion().normalized()
    return out


def retarget_action(
    src_arm: bpy.types.Object,
    src_action: bpy.types.Action,
    dst_arm: bpy.types.Object,
    dst_name: str,
    frame_start: int,
    frame_end: int,
    output_frames: int,
    idle_quats: dict[str, Quaternion],
    idle_hips_loc: Vector,
    entry_blend_frames: int = 3,
    entry_start_weight: float = 0.0,
    exit_blend_frames: int = 5,
    hand_grip_l: str = "fist",
    hand_grip_r: str = "fist",
    yaw_offset_deg: float = 0.0,
    head_aim_downrange: bool = False,
    keep_hips_yaw_forward: bool = False,
    bowstring_release_start: float = 0.72,
    bowstring_release_end: float = 0.82,
    entry_pose_quats: dict[str, Quaternion] | None = None,
    lead_in_frames: int = 0,
    recovery_tail_frames: int = 0,
    recovery_hold_frac: float = 0.12,
    recovery_arm_lag: float = 0.0,
    recovery_smootherstep: bool = False,
) -> bpy.types.Action:
    """Analytical parent-first hierarchical retargeting with zero stale parent matrices,
    strict quaternion hemisphere continuity, optional dedicated lead-in anticipation
    and recovery settle tail (so full active swings & follow-throughs play unaltered),
    per-hand grip presets, optional world-Z yaw alignment, optional downrange head gaze,
    and AUTO_CLAMPED Bezier curves."""
    scene = bpy.context.scene
    assign_action(src_arm, src_action)
    yaw_rot = Matrix.Rotation(math.radians(yaw_offset_deg), 3, "Z")

    # Precompute rest world 3x3 rotations and parent-relative rest rotations
    src_rest_w: dict[str, Matrix] = {}
    dst_rest_w: dict[str, Matrix] = {}
    for sb, db in PUNCH_TO_SMART_MAP.items():
        src_rest_w[sb] = (src_arm.matrix_world @ src_arm.data.bones[sb].matrix_local).to_3x3()
        dst_rest_w[db] = (dst_arm.matrix_world @ dst_arm.data.bones[db].matrix_local).to_3x3()

    all_dst_rest_w: dict[str, Matrix] = {
        b.name: (dst_arm.matrix_world @ b.matrix_local).to_3x3()
        for b in dst_arm.data.bones
    }
    dst_rest_rel: dict[str, Matrix] = {}
    for b in dst_arm.data.bones:
        if b.parent:
            dst_rest_rel[b.name] = b.parent.matrix_local.to_3x3().inverted() @ b.matrix_local.to_3x3()
        else:
            dst_rest_rel[b.name] = Matrix.Identity(3)

    # Topological parent-first traversal over all destination bones
    topo_bones: list[bpy.types.Bone] = []
    visited_b: set[str] = set()

    def visit(bone: bpy.types.Bone) -> None:
        if bone.name in visited_b:
            return
        if bone.parent:
            visit(bone.parent)
        visited_b.add(bone.name)
        topo_bones.append(bone)

    for b in dst_arm.data.bones:
        visit(b)

    dst_to_src = {db: sb for sb, db in PUNCH_TO_SMART_MAP.items()}

    dst_action = bpy.data.actions.new(dst_name)
    assign_action(dst_arm, dst_action)

    for pb in dst_arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)

    # Measure raw hips at frame_start for grounded in-place motion
    scene.frame_set(frame_start)
    bpy.context.view_layer.update()
    hips0 = src_arm.matrix_world @ src_arm.pose.bones["Hips"].matrix @ Vector((0, 0, 0))
    hips_bone = dst_arm.data.bones["mixamorig:Hips"]
    hips_rest_inv = hips_bone.matrix_local.to_3x3().inverted()

    finger_closed_quats: dict[str, Quaternion] = {}
    finger_closed_quats.update(build_hand_grip_quats("Left", hand_grip_l))
    finger_closed_quats.update(build_hand_grip_quats("Right", hand_grip_r))

    total_frames = output_frames
    sampled_frames: list[tuple[dict[str, Quaternion], Vector]] = []

    for out_frame in range(0, output_frames + 1):
        src_f = frame_start + (out_frame / output_frames) * (frame_end - frame_start)
        scene.frame_set(int(src_f), subframe=src_f - int(src_f))
        bpy.context.view_layer.update()

        progress = out_frame / float(max(1, total_frames))

        # Blend weights: 1.0 = full action pose, 0.0 = Idle/entry pose.
        # Dedicated lead-in / recovery tails take over outside the active slice.
        if entry_blend_frames > 0:
            in_u = smoothstep(0.0, float(entry_blend_frames), float(out_frame))
            in_w = entry_start_weight + (1.0 - entry_start_weight) * in_u
        else:
            in_w = 1.0

        if exit_blend_frames > 0:
            out_w = 1.0 - smoothstep(
                float(max(0, total_frames - exit_blend_frames)),
                float(total_frames),
                float(out_frame),
            )
        else:
            out_w = 1.0

        pose_w = min(in_w, out_w)

        # Release bowstring fingers cleanly at exact measured Archery_Shot release frame
        bowstring_release_w = (
            1.0 - smoothstep(bowstring_release_start, bowstring_release_end, progress)
            if hand_grip_r == "bowstring"
            else 1.0
        )

        # Fresh world-space rotations for THIS frame (never reading stale dpb.parent.matrix!)
        dst_pose_w: dict[str, Matrix] = {}
        frame_quats: dict[str, Quaternion] = {}
        absorbed_hips_yaw = 0.0

        for bone in topo_bones:
            db = bone.name
            idle_q = idle_quats.get(db, Quaternion((1.0, 0.0, 0.0, 0.0)))
            entry_q = (entry_pose_quats or idle_quats).get(db, idle_q)
            use_entry = in_w <= out_w
            blend_ref_q = entry_q if use_entry else idle_q

            if db in dst_to_src:
                sb = dst_to_src[db]
                spb = src_arm.pose.bones[sb]
                src_pose_w = (src_arm.matrix_world @ spb.matrix).to_3x3()
                delta_w = src_pose_w @ src_rest_w[sb].inverted()
                desired_w = yaw_rot @ delta_w @ dst_rest_w[db]

                if keep_hips_yaw_forward:
                    if db == "mixamorig:Hips":
                        hips_fwd = desired_w @ dst_rest_w[db].inverted() @ Vector((0.0, -1.0, 0.0))
                        absorbed_hips_yaw = math.atan2(hips_fwd.x, -hips_fwd.y)
                        desired_w = Matrix.Rotation(-absorbed_hips_yaw, 3, "Z") @ desired_w
                    elif db == "mixamorig:Spine":
                        desired_w = Matrix.Rotation(-absorbed_hips_yaw * 0.58, 3, "Z") @ desired_w
                    elif db == "mixamorig:Spine1":
                        desired_w = Matrix.Rotation(-absorbed_hips_yaw * 0.25, 3, "Z") @ desired_w

                if head_aim_downrange and db in ("mixamorig:Neck", "mixamorig:Head"):
                    fwd_w = desired_w @ dst_rest_w[db].inverted() @ Vector((0.0, -1.0, 0.0))
                    cur_yaw = math.atan2(fwd_w.x, -fwd_w.y)
                    share = 0.35 if db == "mixamorig:Neck" else 1.0
                    desired_w = Matrix.Rotation(-cur_yaw * share, 3, "Z") @ desired_w

                if bone.parent:
                    parent_w = dst_pose_w[bone.parent.name]
                    local_basis = (parent_w @ dst_rest_rel[db]).inverted() @ desired_w
                else:
                    local_basis = dst_rest_w[db].inverted() @ desired_w

                raw_q = local_basis.to_quaternion().normalized()
                # SLERP cleanly toward entry/exit pose during blend windows
                if blend_ref_q.dot(raw_q) < 0.0:
                    raw_q = -raw_q
                final_q = blend_ref_q.slerp(raw_q, pose_w).normalized()
            elif db in finger_closed_quats:
                closed_q = finger_closed_quats[db]
                if blend_ref_q.dot(closed_q) < 0.0:
                    closed_q = -closed_q
                w = pose_w * (bowstring_release_w if "RightHand" in db else 1.0)
                final_q = blend_ref_q.slerp(closed_q, w).normalized()
            else:
                final_q = idle_q.copy()

            # Propagate exact achieved local rotation forward to children
            local_m = final_q.to_matrix()
            if bone.parent:
                dst_pose_w[db] = dst_pose_w[bone.parent.name] @ dst_rest_rel[db] @ local_m
            else:
                dst_pose_w[db] = all_dst_rest_w[db] @ local_m

            frame_quats[db] = final_q

        hips_w = src_arm.matrix_world @ src_arm.pose.bones["Hips"].matrix @ Vector((0, 0, 0))
        delta_world = yaw_rot @ Vector((
            (hips_w.x - hips0.x) * 0.45,
            (hips_w.y - hips0.y) * 0.35,
            (hips_w.z - hips0.z) * 0.85,
        ))
        hips_delta_local = hips_rest_inv @ delta_world
        frame_hips_loc = idle_hips_loc.lerp(idle_hips_loc + hips_delta_local, pose_w)
        sampled_frames.append((frame_quats, frame_hips_loc))

    prev_quats: dict[str, Quaternion] = {}
    write_frame = 0

    def emit_pose(quats: dict[str, Quaternion], hips_loc: Vector) -> None:
        nonlocal write_frame
        for bone in topo_bones:
            db = bone.name
            dpb = dst_arm.pose.bones[db]
            q = quats[db].copy()
            prev_q = prev_quats.get(db)
            if prev_q is not None and prev_q.dot(q) < 0.0:
                q = -q
            prev_quats[db] = q.copy()
            dpb.rotation_quaternion = q
            dpb.keyframe_insert("rotation_quaternion", frame=write_frame)
            if db == "mixamorig:Hips":
                dpb.location = hips_loc
                dpb.keyframe_insert("location", frame=write_frame)
        write_frame += 1

    # 1. Dedicated lead-in anticipation (Idle -> frame_start pose)
    if lead_in_frames > 0:
        start_quats, start_hips = sampled_frames[0]
        ease_fn = smootherstep if recovery_smootherstep else smoothstep
        for k in range(lead_in_frames):
            t = ease_fn(0.0, float(lead_in_frames), float(k))
            blended: dict[str, Quaternion] = {}
            for bone in topo_bones:
                db = bone.name
                iq = idle_quats.get(db, Quaternion((1.0, 0.0, 0.0, 0.0)))
                sq = start_quats[db]
                if iq.dot(sq) < 0.0:
                    sq = -sq
                blended[db] = iq.slerp(sq, t).normalized()
            emit_pose(blended, idle_hips_loc.lerp(start_hips, t))

    # 2. Full unaltered active swing & follow-through
    for frame_quats, frame_hips_loc in sampled_frames:
        emit_pose(frame_quats, frame_hips_loc)

    # 3. Dedicated recovery settle tail (follow-through -> Idle)
    if recovery_tail_frames > 0:
        end_quats, end_hips = sampled_frames[-1]
        for k in range(1, recovery_tail_frames + 1):
            frac = float(k) / float(recovery_tail_frames)
            if recovery_smootherstep:
                body_end = max(recovery_hold_frac + 0.05, 1.0 - recovery_arm_lag)
                arm_start = min(0.95, recovery_hold_frac + recovery_arm_lag)
                t_body = smootherstep(recovery_hold_frac, body_end, frac)
                t_arm = smootherstep(arm_start, 1.0, frac)
            else:
                t_body = smoothstep(recovery_hold_frac, 1.0, frac)
                t_arm = t_body
            blended = {}
            for bone in topo_bones:
                db = bone.name
                eq = end_quats[db]
                iq = idle_quats.get(db, Quaternion((1.0, 0.0, 0.0, 0.0)))
                if eq.dot(iq) < 0.0:
                    iq = -iq
                t = t_arm if is_arm_bone(db) else t_body
                blended[db] = eq.slerp(iq, t).normalized()
            emit_pose(blended, end_hips.lerp(idle_hips_loc, t_body))

    set_bezier_auto_clamped(dst_action)
    return dst_action


def strip_redundant_tracks(action: bpy.types.Action) -> tuple[int, int]:
    """Removes constant scale (~1.0) and constant non-Hips location (~0.0) fcurves."""
    removed = 0
    kept = 0
    for fc in get_action_fcurves(action):
        dp = fc.data_path
        vals = [kp.co.y for kp in fc.keyframe_points]
        if not vals:
            remove_fcurve(action, fc)
            removed += 1
            continue
        span = max(vals) - min(vals)
        if dp.endswith(".scale") and span < 1e-3 and abs(vals[0] - 1.0) < 1e-3:
            remove_fcurve(action, fc)
            removed += 1
            continue
        if dp.endswith(".location") and "mixamorig:Hips" not in dp and span < 1e-4 and abs(vals[0]) < 1e-4:
            remove_fcurve(action, fc)
            removed += 1
            continue
        kept += 1
    return kept, removed


def make_loop_seamless_hips_xy(action: bpy.types.Action) -> None:
    """Zeroes net start->end horizontal drift on Walk/Run loops."""
    for fc in get_action_fcurves(action):
        if "mixamorig:Hips" in fc.data_path and fc.data_path.endswith(".location"):
            if fc.array_index in (0, 2) and len(fc.keyframe_points) >= 2:
                kps = fc.keyframe_points
                drift = kps[-1].co.y - kps[0].co.y
                if abs(drift) > 1e-4:
                    t0, t1 = kps[0].co.x, kps[-1].co.x
                    span = max(1e-5, t1 - t0)
                    for kp in kps:
                        frac = (kp.co.x - t0) / span
                        kp.co.y -= drift * frac
                        kp.handle_left.y -= drift * frac
                        kp.handle_right.y -= drift * frac
                    fc.update()


def add_nla_clip(arm_obj: bpy.types.Object, clip_name: str, action: bpy.types.Action) -> None:
    action.name = f"{arm_obj.name}_{clip_name}"
    ad = arm_obj.animation_data_create()
    track = ad.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, action)
    strip.name = clip_name
    if hasattr(strip, "action_slot") and hasattr(action, "slots") and len(action.slots) > 0:
        strip.action_slot = action.slots[0]
    track.mute = True


def add_world_aligned_socket(
    scene: bpy.types.Scene,
    arm_obj: bpy.types.Object,
    name: str,
    bone_name: str,
    world_pos: Vector,
) -> bpy.types.Object:
    """Creates a bone-parented Empty whose rest world transform has exact pos, identity rot, and 1.0 scale."""
    bone = arm_obj.data.bones[bone_name]
    socket = bpy.data.objects.new(name, None)
    socket.empty_display_type = "ARROWS"
    socket.empty_display_size = 0.08
    scene.collection.objects.link(socket)

    socket.parent = arm_obj
    socket.parent_type = "BONE"
    socket.parent_bone = bone_name
    socket.matrix_parent_inverse = Matrix.Identity(4)

    bone_world = arm_obj.matrix_world @ bone.matrix_local
    tail_offset = Matrix.Translation((0.0, bone.length, 0.0))
    parent_tail_world = bone_world @ tail_offset
    target_world = Matrix.Translation(world_pos)
    socket.matrix_basis = parent_tail_world.inverted() @ target_world
    bpy.context.view_layer.update()

    err = (socket.matrix_world.translation - world_pos).length
    sc = socket.matrix_world.to_scale()
    print(
        f"  [SOCKET] {name:18s} -> {bone_name:20s} "
        f"pos=({socket.matrix_world.translation.x:+.3f},{socket.matrix_world.translation.y:+.3f},{socket.matrix_world.translation.z:+.3f}) "
        f"scale=({sc.x:.3f},{sc.y:.3f},{sc.z:.3f}) err={err:.5f}"
    )
    return socket


def attach_canonical_sockets(
    scene: bpy.types.Scene,
    arm_obj: bpy.types.Object,
    meshes: dict[str, bpy.types.Object],
) -> dict[str, bpy.types.Object]:
    head_mesh = meshes["BaseCharacter_Head"]
    head_verts = [v.co for v in head_mesh.data.vertices]
    head_top_z = max(v.z for v in head_verts)
    head_front_y = min(v.y for v in head_verts if v.z > head_top_z - 0.14)

    def bone_mid(bname: str, t: float = 0.5) -> Vector:
        b = arm_obj.data.bones[bname]
        return b.head_local.lerp(b.tail_local, t)

    # Exact rest positions derived from the 1.70m scaled character geometry & bones
    socket_specs = [
        ("HairSocket", "mixamorig:Head", Vector((0.0, -0.004, head_top_z - 0.095))),
        ("FacialHairSocket", "mixamorig:Head", Vector((0.0, head_front_y + 0.015, head_top_z - 0.175))),
        ("HelmSocket", "mixamorig:Head", Vector((0.0, -0.012, head_top_z - 0.105))),
        ("CapeSocket", "mixamorig:Spine2", Vector((0.0, 0.095, 1.355))),
        ("BackSocket", "mixamorig:Spine2", Vector((0.0, 0.125, 1.245))),
        ("BodySocket", "mixamorig:Spine2", Vector((0.0, 0.0, 1.245))),
        ("WaistSocket", "mixamorig:Hips", Vector((0.0, 0.0, 0.945))),
        ("HandSocket.R", "mixamorig:RightHand", bone_mid("mixamorig:RightHand", 0.95) + Vector((0.018, -0.018, -0.015))),
        ("HandSocket.L", "mixamorig:LeftHand", bone_mid("mixamorig:LeftHand", 0.95) + Vector((-0.018, -0.018, -0.015))),
        ("ShieldSocket.L", "mixamorig:LeftForeArm", bone_mid("mixamorig:LeftForeArm", 0.65) + Vector((0.048, 0.008, 0.0))),
        ("BootSocket.L", "mixamorig:LeftFoot", bone_mid("mixamorig:LeftFoot", 0.35)),
        ("BootSocket.R", "mixamorig:RightFoot", bone_mid("mixamorig:RightFoot", 0.35)),
    ]

    sockets: dict[str, bpy.types.Object] = {}
    for sname, bname, wpos in socket_specs:
        sockets[sname] = add_world_aligned_socket(scene, arm_obj, sname, bname, wpos)
    return sockets


def export_glb(objs: list[bpy.types.Object], filepath: Path) -> int:
    filepath.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    wanted = {
        "filepath": str(filepath),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": True,
        "export_animation_mode": "NLA_TRACKS",
        "export_nla_strips": True,
        "export_anim_slide_to_zero": True,
        "export_skins": True,
        "export_def_bones": True,
        "export_materials": "EXPORT",
        "export_image_format": "AUTO",
        "export_cameras": False,
        "export_lights": False,
        "export_yup": True,
        "export_apply": False,
        "export_optimize_animation_size": True,
        "export_force_sampling": True,
    }
    bpy.ops.export_scene.gltf(**{k: v for k, v in wanted.items() if k in valid_props})
    return filepath.stat().st_size


def build_inferno_ascension_action(
    arm_obj: bpy.types.Object,
    idle_quats: dict[str, Quaternion],
    idle_hips_loc: Vector,
) -> bpy.types.Action:
    """Builds a smooth, hand-keyframed 4.10s (123f @ 30fps) Cast_Inferno_Ascension clip
    directly on SmartRigArmature matching every beat of special_skill.mp4:
      f=0   (0.00s): Idle start
      f=11  (0.37s): Overhead ignition clap (arms high, slight upward bounce)
      f=28  (0.93s): Deep power crouch slamming palms toward the rune circle (-0.28m)
      f=34  (1.13s): Held coil before liftoff
      f=56  (1.87s): Ascension peak (+1.85m), left knee bent up, arms spread WIDE open
      f=78  (2.60s): Orbital gathering hover (+1.92m), hands sweep inward cupping orb
      f=90  (3.00s): Crisp anticipation recoil (elbows draw back, slight crouch tuck)
      f=97  (3.23s): Explosive two-hand forward thrust (-Y), torso driving ahead
      f=104 (3.47s): Thrust follow-through hold
      f=115 (3.83s): Graceful landing cushion (-0.12m)
      f=123 (4.10s): Smooth settle back into exact Idle pose
    """
    action = bpy.data.actions.new(name="Cast_Inferno_Ascension_Tmp")
    arm_obj.animation_data.action = action
    arm_mat3 = arm_obj.matrix_world.to_3x3().normalized()

    hips_bone = arm_obj.data.bones["mixamorig:Hips"]
    hips_up_local = (
        arm_obj.matrix_world.to_3x3() @ hips_bone.matrix_local.to_3x3()
    ).inverted() @ Vector((0.0, 0.0, 1.0))

    # Forward-kinematic world-direction solver preserving clean bone roll
    def solve_world_dirs(
        hips_pitch_deg: float,
        hips_yaw_deg: float,
        dirs: dict[str, tuple[float, float, float]],
    ) -> dict[str, Quaternion]:
        solved: dict[str, Quaternion] = {}
        world_rot: dict[str, Matrix] = {}

        def set_bone_rot(name: str, r_local: Matrix) -> None:
            bone = arm_obj.data.bones[name]
            parent = bone.parent
            r_rest = arm_mat3 @ bone.matrix_local.to_3x3()
            if parent and parent.name in world_rot:
                r_p_rest = arm_mat3 @ parent.matrix_local.to_3x3()
                r_base = world_rot[parent.name] @ (r_p_rest.inverted() @ r_rest)
            else:
                r_base = r_rest
            q_local = r_local.to_quaternion().normalized()
            solved[name] = q_local
            world_rot[name] = r_base @ q_local.to_matrix()

        def aim_bone(name: str, target_xyz: tuple[float, float, float]) -> None:
            bone = arm_obj.data.bones[name]
            parent = bone.parent
            r_rest = arm_mat3 @ bone.matrix_local.to_3x3()
            if parent and parent.name in world_rot:
                r_p_rest = arm_mat3 @ parent.matrix_local.to_3x3()
                r_base = world_rot[parent.name] @ (r_p_rest.inverted() @ r_rest)
            else:
                r_base = r_rest
            cur_dir = (r_base @ Vector((0.0, 1.0, 0.0))).normalized()
            tgt = Vector(target_xyz).normalized()
            q_world = cur_dir.rotation_difference(tgt)
            r_desired = q_world.to_matrix() @ r_base
            set_bone_rot(name, r_base.inverted() @ r_desired)

        # Hips root orientation (Euler pitch leans forward toward -Y, yaw turns around +Z)
        r_hips_world_delta = Euler(
            (math.radians(-hips_pitch_deg), 0.0, math.radians(hips_yaw_deg)),
            "XYZ",
        ).to_matrix()
        r_hips_rest = arm_mat3 @ hips_bone.matrix_local.to_3x3()
        set_bone_rot(
            "mixamorig:Hips",
            r_hips_rest.inverted() @ (r_hips_world_delta @ r_hips_rest),
        )

        # Spine -> head chain
        ordered_chain = (
            "mixamorig:Spine",
            "mixamorig:Spine1",
            "mixamorig:Spine2",
            "mixamorig:Neck",
            "mixamorig:Head",
            "mixamorig:LeftShoulder",
            "mixamorig:LeftArm",
            "mixamorig:LeftForeArm",
            "mixamorig:LeftHand",
            "mixamorig:RightShoulder",
            "mixamorig:RightArm",
            "mixamorig:RightForeArm",
            "mixamorig:RightHand",
            "mixamorig:LeftUpLeg",
            "mixamorig:LeftLeg",
            "mixamorig:LeftFoot",
            "mixamorig:RightUpLeg",
            "mixamorig:RightLeg",
            "mixamorig:RightFoot",
        )
        for name in ordered_chain:
            if name in dirs:
                aim_bone(name, dirs[name])
            else:
                set_bone_rot(name, idle_quats.get(name, Quaternion((1, 0, 0, 0))).to_matrix())

        return solved

    # World axes on SmartRigArmature: -Y = forward, +Z = up, +X = character left, -X = character right
    pose_keyframes: list[tuple[int, float, float, float, dict[str, tuple[float, float, float]]]] = [
        # (frame, lift_m, hips_pitch_deg, hips_yaw_deg, bone world directions)
        (
            0, 0.00, 0.0, 0.0, {}  # exact idle
        ),
        # Overhead ignition clap (f=11, 0.37s)
        (
            11, 0.07, -8.0, 0.0, {
                "mixamorig:Spine": (0.0, 0.05, 1.0),
                "mixamorig:Spine1": (0.0, 0.12, 1.0),
                "mixamorig:Spine2": (0.0, 0.15, 1.0),
                "mixamorig:Neck": (0.0, -0.05, 1.0),
                "mixamorig:Head": (0.0, -0.08, 1.0),
                "mixamorig:LeftShoulder": (0.85, 0.0, 0.52),
                "mixamorig:LeftArm": (0.48, -0.28, 0.83),
                "mixamorig:LeftForeArm": (-0.18, -0.18, 0.96),
                "mixamorig:LeftHand": (-0.12, -0.20, 0.97),
                "mixamorig:RightShoulder": (-0.85, 0.0, 0.52),
                "mixamorig:RightArm": (-0.48, -0.28, 0.83),
                "mixamorig:RightForeArm": (0.18, -0.18, 0.96),
                "mixamorig:RightHand": (0.12, -0.20, 0.97),
                "mixamorig:LeftUpLeg": (0.12, -0.12, -0.98),
                "mixamorig:LeftLeg": (0.10, 0.18, -0.97),
                "mixamorig:LeftFoot": (0.12, -0.82, -0.55),
                "mixamorig:RightUpLeg": (-0.12, 0.08, -0.98),
                "mixamorig:RightLeg": (-0.10, 0.12, -0.98),
                "mixamorig:RightFoot": (-0.12, -0.82, -0.55),
            }
        ),
        # Deep power crouch slamming palms toward the rune circle (f=28, 0.93s)
        (
            28, -0.10, 32.0, -6.0, {
                "mixamorig:Spine": (0.0, -0.45, 0.89),
                "mixamorig:Spine1": (0.0, -0.55, 0.84),
                "mixamorig:Spine2": (0.0, -0.52, 0.85),
                "mixamorig:Neck": (0.0, -0.28, 0.96),
                "mixamorig:Head": (0.0, -0.42, 0.91),
                "mixamorig:LeftShoulder": (0.85, -0.35, -0.15),
                "mixamorig:LeftArm": (0.42, -0.62, -0.66),
                "mixamorig:LeftForeArm": (0.15, -0.52, -0.84),
                "mixamorig:LeftHand": (0.10, -0.38, -0.92),
                "mixamorig:RightShoulder": (-0.85, -0.35, -0.15),
                "mixamorig:RightArm": (-0.42, -0.62, -0.66),
                "mixamorig:RightForeArm": (-0.15, -0.52, -0.84),
                "mixamorig:RightHand": (-0.10, -0.38, -0.92),
                "mixamorig:LeftUpLeg": (0.28, -0.68, -0.68),
                "mixamorig:LeftLeg": (0.14, 0.56, -0.82),
                "mixamorig:LeftFoot": (0.16, -0.92, -0.32),
                "mixamorig:RightUpLeg": (-0.28, -0.22, -0.93),
                "mixamorig:RightLeg": (-0.14, 0.68, -0.72),
                "mixamorig:RightFoot": (-0.16, -0.86, -0.48),
            }
        ),
        # Held crouch coil right before liftoff (f=34, 1.13s)
        (
            34, -0.09, 26.0, -4.0, {
                "mixamorig:Spine": (0.0, -0.38, 0.92),
                "mixamorig:Spine1": (0.0, -0.44, 0.90),
                "mixamorig:Spine2": (0.0, -0.40, 0.92),
                "mixamorig:Neck": (0.0, -0.22, 0.97),
                "mixamorig:Head": (0.0, -0.35, 0.94),
                "mixamorig:LeftShoulder": (0.88, -0.22, -0.15),
                "mixamorig:LeftArm": (0.58, -0.52, -0.62),
                "mixamorig:LeftForeArm": (0.28, -0.62, -0.73),
                "mixamorig:LeftHand": (0.16, -0.45, -0.88),
                "mixamorig:RightShoulder": (-0.88, -0.22, -0.15),
                "mixamorig:RightArm": (-0.58, -0.52, -0.62),
                "mixamorig:RightForeArm": (-0.28, -0.62, -0.73),
                "mixamorig:RightHand": (-0.16, -0.45, -0.88),
                "mixamorig:LeftUpLeg": (0.26, -0.62, -0.74),
                "mixamorig:LeftLeg": (0.12, 0.52, -0.84),
                "mixamorig:LeftFoot": (0.14, -0.88, -0.45),
                "mixamorig:RightUpLeg": (-0.26, -0.18, -0.94),
                "mixamorig:RightLeg": (-0.12, 0.62, -0.78),
                "mixamorig:RightFoot": (-0.14, -0.84, -0.52),
            }
        ),
        # Ascension peak (+1.85m): proud arch, arms WIDE open, left knee raised (f=56, 1.87s)
        (
            56, 1.85, -10.0, 0.0, {
                "mixamorig:Spine": (0.0, 0.14, 0.99),
                "mixamorig:Spine1": (0.0, 0.22, 0.98),
                "mixamorig:Spine2": (0.0, 0.20, 0.98),
                "mixamorig:Neck": (0.0, -0.04, 1.0),
                "mixamorig:Head": (0.0, -0.16, 0.99),
                "mixamorig:LeftShoulder": (0.98, 0.10, 0.16),
                "mixamorig:LeftArm": (0.94, 0.18, 0.28),
                "mixamorig:LeftForeArm": (0.90, -0.22, 0.36),
                "mixamorig:LeftHand": (0.86, -0.35, 0.36),
                "mixamorig:RightShoulder": (-0.98, 0.10, 0.16),
                "mixamorig:RightArm": (-0.94, 0.18, 0.28),
                "mixamorig:RightForeArm": (-0.90, -0.22, 0.36),
                "mixamorig:RightHand": (-0.86, -0.35, 0.36),
                "mixamorig:LeftUpLeg": (0.14, -0.78, -0.60),
                "mixamorig:LeftLeg": (0.06, 0.56, -0.82),
                "mixamorig:LeftFoot": (0.05, -0.28, -0.96),
                "mixamorig:RightUpLeg": (-0.10, 0.22, -0.97),
                "mixamorig:RightLeg": (-0.06, 0.34, -0.94),
                "mixamorig:RightFoot": (-0.05, -0.22, -0.97),
            }
        ),
        # Orbital gathering hover (+1.92m): sweeping hands smoothly forward to cup the solar orb (f=78, 2.60s)
        (
            78, 1.92, 6.0, 0.0, {
                "mixamorig:Spine": (0.0, -0.08, 0.99),
                "mixamorig:Spine1": (0.0, -0.14, 0.99),
                "mixamorig:Spine2": (0.0, -0.16, 0.99),
                "mixamorig:Neck": (0.0, -0.12, 0.99),
                "mixamorig:Head": (0.0, -0.22, 0.97),
                "mixamorig:LeftShoulder": (0.88, -0.42, 0.18),
                "mixamorig:LeftArm": (0.52, -0.84, -0.14),
                "mixamorig:LeftForeArm": (-0.28, -0.95, 0.14),
                "mixamorig:LeftHand": (-0.22, -0.92, 0.30),
                "mixamorig:RightShoulder": (-0.88, -0.42, 0.18),
                "mixamorig:RightArm": (-0.52, -0.84, -0.14),
                "mixamorig:RightForeArm": (0.28, -0.95, 0.14),
                "mixamorig:RightHand": (0.22, -0.92, 0.30),
                "mixamorig:LeftUpLeg": (0.14, -0.82, -0.55),
                "mixamorig:LeftLeg": (0.06, 0.62, -0.78),
                "mixamorig:LeftFoot": (0.05, -0.28, -0.96),
                "mixamorig:RightUpLeg": (-0.10, 0.24, -0.96),
                "mixamorig:RightLeg": (-0.06, 0.38, -0.92),
                "mixamorig:RightFoot": (-0.05, -0.20, -0.98),
            }
        ),
        # Crisp anticipation coil before thrust (f=90, 3.00s)
        (
            90, 1.88, -6.0, 0.0, {
                "mixamorig:Spine": (0.0, 0.06, 1.0),
                "mixamorig:Spine1": (0.0, 0.08, 1.0),
                "mixamorig:Spine2": (0.0, 0.06, 1.0),
                "mixamorig:Neck": (0.0, -0.10, 0.99),
                "mixamorig:Head": (0.0, -0.20, 0.98),
                "mixamorig:LeftShoulder": (0.86, 0.28, 0.10),
                "mixamorig:LeftArm": (0.76, -0.18, -0.62),
                "mixamorig:LeftForeArm": (-0.18, -0.96, 0.18),
                "mixamorig:LeftHand": (-0.10, -0.98, 0.12),
                "mixamorig:RightShoulder": (-0.86, 0.28, 0.10),
                "mixamorig:RightArm": (-0.76, -0.18, -0.62),
                "mixamorig:RightForeArm": (0.18, -0.96, 0.18),
                "mixamorig:RightHand": (0.10, -0.98, 0.12),
                "mixamorig:LeftUpLeg": (0.16, -0.88, -0.45),
                "mixamorig:LeftLeg": (0.08, 0.72, -0.69),
                "mixamorig:LeftFoot": (0.06, -0.25, -0.97),
                "mixamorig:RightUpLeg": (-0.12, 0.28, -0.95),
                "mixamorig:RightLeg": (-0.08, 0.44, -0.89),
                "mixamorig:RightFoot": (-0.06, -0.20, -0.98),
            }
        ),
        # Explosive two-hand forward thrust launching the solar comet (f=97, 3.23s)
        (
            97, 1.78, 22.0, 0.0, {
                "mixamorig:Spine": (0.0, -0.32, 0.95),
                "mixamorig:Spine1": (0.0, -0.42, 0.91),
                "mixamorig:Spine2": (0.0, -0.45, 0.89),
                "mixamorig:Neck": (0.0, -0.20, 0.98),
                "mixamorig:Head": (0.0, -0.35, 0.94),
                "mixamorig:LeftShoulder": (0.55, -0.82, 0.14),
                "mixamorig:LeftArm": (0.12, -0.98, 0.14),
                "mixamorig:LeftForeArm": (-0.06, -0.99, 0.10),
                "mixamorig:LeftHand": (-0.06, -0.94, 0.32),
                "mixamorig:RightShoulder": (-0.55, -0.82, 0.14),
                "mixamorig:RightArm": (-0.12, -0.98, 0.14),
                "mixamorig:RightForeArm": (0.06, -0.99, 0.10),
                "mixamorig:RightHand": (0.06, -0.94, 0.32),
                "mixamorig:LeftUpLeg": (0.12, -0.42, -0.90),
                "mixamorig:LeftLeg": (0.05, 0.45, -0.89),
                "mixamorig:LeftFoot": (0.04, -0.22, -0.97),
                "mixamorig:RightUpLeg": (-0.12, 0.35, -0.93),
                "mixamorig:RightLeg": (-0.06, 0.28, -0.96),
                "mixamorig:RightFoot": (-0.05, -0.18, -0.98),
            }
        ),
        # Follow-through hold drifting downward (f=104, 3.47s)
        (
            104, 1.32, 14.0, 0.0, {
                "mixamorig:Spine": (0.0, -0.22, 0.97),
                "mixamorig:Spine1": (0.0, -0.28, 0.96),
                "mixamorig:Spine2": (0.0, -0.30, 0.95),
                "mixamorig:Neck": (0.0, -0.16, 0.99),
                "mixamorig:Head": (0.0, -0.28, 0.96),
                "mixamorig:LeftShoulder": (0.68, -0.72, 0.10),
                "mixamorig:LeftArm": (0.28, -0.94, -0.14),
                "mixamorig:LeftForeArm": (0.08, -0.98, -0.12),
                "mixamorig:LeftHand": (0.04, -0.94, 0.28),
                "mixamorig:RightShoulder": (-0.68, -0.72, 0.10),
                "mixamorig:RightArm": (-0.28, -0.94, -0.14),
                "mixamorig:RightForeArm": (-0.08, -0.98, -0.12),
                "mixamorig:RightHand": (-0.04, -0.94, 0.28),
                "mixamorig:LeftUpLeg": (0.12, -0.26, -0.96),
                "mixamorig:LeftLeg": (0.06, 0.34, -0.94),
                "mixamorig:LeftFoot": (0.05, -0.38, -0.92),
                "mixamorig:RightUpLeg": (-0.12, 0.18, -0.98),
                "mixamorig:RightLeg": (-0.06, 0.26, -0.96),
                "mixamorig:RightFoot": (-0.05, -0.32, -0.94),
            }
        ),
        # Soft landing cushion (f=115, 3.83s)
        (
            115, -0.02, 12.0, 0.0, {
                "mixamorig:Spine": (0.0, -0.18, 0.98),
                "mixamorig:Spine1": (0.0, -0.22, 0.97),
                "mixamorig:Spine2": (0.0, -0.20, 0.98),
                "mixamorig:Neck": (0.0, -0.10, 0.99),
                "mixamorig:Head": (0.0, -0.18, 0.98),
                "mixamorig:LeftShoulder": (0.86, -0.18, -0.22),
                "mixamorig:LeftArm": (0.58, -0.32, -0.75),
                "mixamorig:LeftForeArm": (0.34, -0.45, -0.82),
                "mixamorig:LeftHand": (0.20, -0.35, -0.92),
                "mixamorig:RightShoulder": (-0.86, -0.18, -0.22),
                "mixamorig:RightArm": (-0.58, -0.32, -0.75),
                "mixamorig:RightForeArm": (-0.34, -0.45, -0.82),
                "mixamorig:RightHand": (-0.20, -0.35, -0.92),
                "mixamorig:LeftUpLeg": (0.18, -0.38, -0.91),
                "mixamorig:LeftLeg": (0.12, 0.36, -0.92),
                "mixamorig:LeftFoot": (0.14, -0.86, -0.48),
                "mixamorig:RightUpLeg": (-0.18, -0.24, -0.95),
                "mixamorig:RightLeg": (-0.12, 0.38, -0.92),
                "mixamorig:RightFoot": (-0.14, -0.86, -0.48),
            }
        ),
        # Exact idle settle (f=123, 4.10s)
        (
            123, 0.00, 0.0, 0.0, {}
        ),
    ]

    grip_quats = {
        **build_hand_grip_quats("Left", "open_palm"),
        **build_hand_grip_quats("Right", "open_palm"),
    }
    prev_quats: dict[str, Quaternion] = {}
    for frame, lift_m, hips_pitch, hips_yaw, dirs in pose_keyframes:
        solved = solve_world_dirs(hips_pitch, hips_yaw, dirs) if dirs else dict(idle_quats)
        hips_pb = arm_obj.pose.bones["mixamorig:Hips"]
        hips_pb.location = idle_hips_loc + hips_up_local * lift_m
        hips_pb.keyframe_insert(data_path="location", frame=frame)

        for pb in arm_obj.pose.bones:
            pb.rotation_mode = "QUATERNION"
            if pb.name in grip_quats and dirs:
                q = grip_quats[pb.name].copy().normalized()
            elif pb.name in solved:
                q = solved[pb.name].copy().normalized()
            elif pb.name in idle_quats:
                q = idle_quats[pb.name].copy().normalized()
            else:
                continue
            prev = prev_quats.get(pb.name)
            if prev is not None and prev.dot(q) < 0.0:
                q.negate()
            prev_quats[pb.name] = q.copy()
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

    set_bezier_auto_clamped(action)
    arm_obj.animation_data.action = None
    return action


def run() -> dict:
    print("=== PREPARING UPDATED PALISADE BASE CHARACTER ===")
    cloth_bvh, body_bvh = build_legacy_cloth_bvhs()

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    bpy.ops.import_scene.gltf(filepath=str(UPDATED_GLB))

    # Remove glTF importer bone-display helper objects (e.g. Icosphere)
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.parent is None:
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.type not in {"MESH", "ARMATURE"}:
            bpy.data.objects.remove(obj, do_unlink=True)

    arm_obj = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    source_mesh = next(o for o in bpy.data.objects if o.type == "MESH")

    scale_applied = bake_uniform_scale_and_ground(source_mesh, arm_obj, TARGET_HEIGHT)
    print(f"[SCALE] Baked uniform scale {scale_applied:.6f} -> exact {TARGET_HEIGHT:.2f}m")

    # Configure materials preserving normal map
    base_mat = source_mesh.data.materials[0]
    skin_mat = configure_material(base_mat, "Character_Skin", DEFAULT_SKIN_HEX, roughness=0.78)
    cloth_mat = configure_material(base_mat, "Character_Cloth", DEFAULT_CLOTH_HEX, roughness=0.90)

    # Rename imported SmartRig actions cleanly
    action_map: dict[str, bpy.types.Action] = {}
    for act in list(bpy.data.actions):
        if act.name == "Idle_12":
            action_map["Idle"] = act
        elif act.name == "Walking":
            action_map["Walk"] = act
        elif act.name == "Running":
            action_map["Run"] = act

    # Remove NLA tracks from SmartRig before rebuilding clean canonical ones
    if arm_obj.animation_data:
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)
        arm_obj.animation_data.action = None

    # Import Meshy punch clips & retarget onto SmartRigArmature
    before_objs = set(bpy.data.objects)
    before_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(PUNCHES_GLB))
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_acts = [a for a in bpy.data.actions if a not in before_acts]

    punch_arm = next(o for o in new_objs if o.type == "ARMATURE")
    left_act = next(a for a in new_acts if "Left_Jab" in a.name)
    right_act = next(a for a in new_acts if "Right_Jab" in a.name)

    # Capture Idle frame-0 pose so both punch clips blend seamlessly into/out of Idle
    idle_quats, idle_hips_loc = capture_idle_pose(arm_obj, action_map["Idle"])
    arm_obj.animation_data.action = None

    action_map["Attack_Punch_1"] = retarget_action(
        punch_arm,
        left_act,
        arm_obj,
        "Punch1_Tmp",
        frame_start=2,
        frame_end=36,
        output_frames=22,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=4,
        entry_start_weight=0.0,
        exit_blend_frames=5,
        hand_grip_l="fist",
        hand_grip_r="fist",
    )
    action_map["Attack_Punch_2"] = retarget_action(
        punch_arm,
        right_act,
        arm_obj,
        "Punch2_Tmp",
        frame_start=2,
        frame_end=38,
        output_frames=24,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=3,
        entry_start_weight=0.35,
        exit_blend_frames=6,
        hand_grip_l="fist",
        hand_grip_r="fist",
    )

    # Clean up temporary punch rig objects & unused raw actions
    for obj in new_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    for act in new_acts:
        if act not in action_map.values():
            bpy.data.actions.remove(act, do_unlink=True)

    # Import Meshy bow clip from WEAPONS_GLB & alternating sword combo from SWORD_COMBOS_GLB
    before_w_objs = set(bpy.data.objects)
    before_w_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(WEAPONS_GLB))
    w_objs = [o for o in bpy.data.objects if o not in before_w_objs]
    w_acts = [a for a in bpy.data.actions if a not in before_w_acts]

    weapon_arm = next(o for o in w_objs if o.type == "ARMATURE")
    bow_act = next(a for a in w_acts if a.name == "Archery_Shot")

    action_map["Attack_Bow_Shot"] = retarget_action(
        weapon_arm,
        bow_act,
        arm_obj,
        "BowShot_Tmp",
        frame_start=48,
        frame_end=106,
        output_frames=26,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=5,
        entry_start_weight=0.0,
        exit_blend_frames=6,
        hand_grip_l="bow",
        hand_grip_r="bowstring",
        yaw_offset_deg=-90.0,
        head_aim_downrange=True,
        keep_hips_yaw_forward=True,
        bowstring_release_start=0.72,
        bowstring_release_end=0.82,
    )

    for obj in w_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    for act in w_acts:
        if act not in action_map.values():
            bpy.data.actions.remove(act, do_unlink=True)

    # Import alternating Right->Left / Left->Right sword combo (Weapon_Combo_1)
    before_sc_objs = set(bpy.data.objects)
    before_sc_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(SWORD_COMBOS_GLB))
    sc_objs = [o for o in bpy.data.objects if o not in before_sc_objs]
    sc_acts = [a for a in bpy.data.actions if a not in before_sc_acts]

    sc_arm = next(o for o in sc_objs if o.type == "ARMATURE")
    combo_act = next(a for a in sc_acts if a.name == "Weapon_Combo_1")

    action_map["Attack_Sword_1"] = retarget_action(
        sc_arm,
        combo_act,
        arm_obj,
        "Sword1_Tmp",
        frame_start=0,
        frame_end=22,
        output_frames=15,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=0,
        exit_blend_frames=0,
        lead_in_frames=5,
        recovery_tail_frames=16,
        recovery_hold_frac=0.06,
        recovery_arm_lag=0.16,
        recovery_smootherstep=True,
        hand_grip_l="relaxed",
        hand_grip_r="sword",
    )
    action_map["Attack_Sword_2"] = retarget_action(
        sc_arm,
        combo_act,
        arm_obj,
        "Sword2_Tmp",
        frame_start=23,
        frame_end=36,
        output_frames=14,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=2,
        entry_start_weight=0.85,
        exit_blend_frames=0,
        lead_in_frames=0,
        recovery_tail_frames=15,
        recovery_hold_frac=0.06,
        recovery_arm_lag=0.16,
        recovery_smootherstep=True,
        hand_grip_l="relaxed",
        hand_grip_r="sword",
    )

    for obj in sc_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    for act in sc_acts:
        if act not in action_map.values():
            bpy.data.actions.remove(act, do_unlink=True)

    # Import medieval fantasy palm-cast combo (Meshy CastingSpell presets 136 & 137)
    before_m_objs = set(bpy.data.objects)
    before_m_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(MAGE_GLB))
    m_objs = [o for o in bpy.data.objects if o not in before_m_objs]
    m_acts = [a for a in bpy.data.actions if a not in before_m_acts]

    mage_arm = next(o for o in m_objs if o.type == "ARMATURE")
    mage_act_1 = next(a for a in m_acts if a.name == "mage_soell_cast_7")
    mage_act_2 = next(a for a in m_acts if a.name == "mage_soell_cast_8")

    action_map["Attack_Mage_1"] = retarget_action(
        mage_arm,
        mage_act_1,
        arm_obj,
        "Mage1_Tmp",
        frame_start=4,
        frame_end=46,
        output_frames=16,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=0,
        exit_blend_frames=0,
        lead_in_frames=3,
        recovery_tail_frames=8,
        recovery_hold_frac=0.14,
        keep_hips_yaw_forward=True,
        hand_grip_l="open_palm",
        hand_grip_r="open_palm",
    )
    action_map["Attack_Mage_2"] = retarget_action(
        mage_arm,
        mage_act_2,
        arm_obj,
        "Mage2_Tmp",
        frame_start=2,
        frame_end=26,
        output_frames=14,
        idle_quats=idle_quats,
        idle_hips_loc=idle_hips_loc,
        entry_blend_frames=2,
        entry_start_weight=0.75,
        exit_blend_frames=0,
        recovery_tail_frames=8,
        recovery_hold_frac=0.14,
        hand_grip_l="open_palm",
        hand_grip_r="open_palm",
    )

    for obj in m_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    for act in m_acts:
        if act not in action_map.values():
            bpy.data.actions.remove(act, do_unlink=True)

    # Smooth hand-keyframed Inferno Ascension special skill (4.10s @ 30fps, open palms, cubic Bezier)
    action_map["Cast_Inferno_Ascension"] = build_inferno_ascension_action(
        arm_obj,
        idle_quats,
        idle_hips_loc,
    )

    all_clips = (
        "Idle",
        "Walk",
        "Run",
        "Attack_Punch_1",
        "Attack_Punch_2",
        "Attack_Sword_1",
        "Attack_Sword_2",
        "Attack_Bow_Shot",
        "Attack_Mage_1",
        "Attack_Mage_2",
        "Cast_Inferno_Ascension",
    )
    # Strip redundant tracks and enforce in-place loops
    for clip_name in all_clips:
        act = action_map[clip_name]
        if clip_name in ("Walk", "Run"):
            make_loop_seamless_hips_xy(act)
        kept, removed = strip_redundant_tracks(act)
        fr = act.frame_range
        print(f"  [CLIP] {clip_name:16s}: frames=[{fr[0]:.1f},{fr[1]:.1f}] ({(fr[1]-fr[0])/FPS:.2f}s) fcurves={kept} (stripped {removed})")
        flips, _max_step, _worst = verify_quaternion_continuity(act, clip_name)
        if flips > 0:
            raise RuntimeError(f"{clip_name} has {flips} quaternion sign flips!")
        add_nla_clip(arm_obj, clip_name, act)

    arm_obj.animation_data.action = None
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    scene.frame_set(1)
    bpy.context.view_layer.update()

    # Segment into 7 anatomical regions (zero z-fighting)
    meshes = segment_character_meshes(source_mesh, arm_obj, skin_mat, cloth_mat, cloth_bvh, body_bvh)

    # Attach 12 canonical world-aligned 1.0-scale sockets
    sockets = attach_canonical_sockets(scene, arm_obj, meshes)

    # Purge orphaned data blocks
    try:
        bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    except Exception:
        pass

    # Verify combined mesh bounds
    xs, ys, zs = [], [], []
    total_tris = 0
    for mobj in meshes.values():
        total_tris += sum(max(0, len(p.vertices) - 2) for p in mobj.data.polygons)
        for v in mobj.data.vertices:
            wp = mobj.matrix_world @ v.co
            xs.append(wp.x); ys.append(wp.y); zs.append(wp.z)
    print(
        f"[BOUNDS] tris={total_tris} W={max(xs)-min(xs):.3f}m D={max(ys)-min(ys):.3f}m "
        f"H={max(zs)-min(zs):.3f}m Z=[{min(zs):.4f},{max(zs):.4f}]"
    )

    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(STAGING_BLEND), compress=True)
    export_objs = [arm_obj, *meshes.values(), *sockets.values()]
    glb_bytes = export_glb(export_objs, STAGING_GLB)
    summary = {
        "blend": str(STAGING_BLEND),
        "glb": str(STAGING_GLB),
        "glbBytes": glb_bytes,
        "tris": total_tris,
        "regions": sorted(meshes.keys()),
        "sockets": sorted(sockets.keys()),
        "clips": list(all_clips),
    }
    print("RIG_SUMMARY:", json.dumps(summary, indent=2))
    return summary


if __name__ == "__main__":
    run()
