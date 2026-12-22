"""Idempotent headless Blender rigging, rest-pose conformance, material split,
and silk loincloth/cape secondary-motion script for GreekHeroicBaseCharacter.

Usage:
  blender --background assets/staging/barrowfolk/character/GreekHeroicBaseCharacter.blend \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/rig-greek-heroic.py \
    -- --render-preview /path/to/previews

What it does:
  1. Preserves an unposed backup mesh datablock (`_GreekHeroic_Unposed`) inside
     the `.blend` file so repeated runs always start from clean rest geometry.
  2. Imports `Character_RIG` (73 bones) from `Brow_Draw.glb` as the exact rest-pose
     reference.
  3. Shifts `GreekHeroicBaseCharacter` in Y (~-0.038m) to match `Character_RIG`'s
     centerline and aligns its arms/legs via a temporary A-pose armature into
     `Character_RIG`'s exact rest pose (keeping `minZ = 0.0`).
  4. Splits `Material_0` into `Hero_Skin` and `Hero_Loincloth` sharing `Image_0`
     by sampling UV texture colors on the loincloth region so skin tinting never
     dyes the white silk loincloth.
  5. Binds the mesh (renamed `Base Character`) to `Character_RIG`, adds 5 deform
     bones (`loincloth_front`, `loincloth_back`, `helm_socket`, `cape_upper`,
     `cape_lower`), cleans/normalizes weights, and applies smooth vertical falloff
     weights to the protruding front/back loincloth flaps (excluding inner crotch
     vertices to prevent thigh tearing).
  6. Authors cyclic secondary-motion actions (`Idle` 1..69 = 2.267s, `Run` 1..20 =
     0.633s at 30 fps) on `loincloth_front`, `loincloth_back`, `cape_upper`, and
     `cape_lower`, pushed onto named NLA tracks.
  7. Saves the rigged `.blend` back in place and exports
     `apps/barrowfolk-web/assets-src/models/GreekHeroicBaseCharacter.glb`.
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
SRC_MODELS_DIR = REPO_ROOT / "apps/barrowfolk-web/assets-src/models"
BROW_DRAW_GLB = SRC_MODELS_DIR / "Brow_Draw.glb"
IDLE_GLB = SRC_MODELS_DIR / "Idle.glb"
RUN_GLB = SRC_MODELS_DIR / "Run.glb"
SWORD_GLB = SRC_MODELS_DIR / "Sword.glb"
COMBINED_GEAR_GLB = SRC_MODELS_DIR / "CombinedGear.glb"
EXPORT_GLB = SRC_MODELS_DIR / "GreekHeroicBaseCharacter.glb"
EXPORT_TOOLS_GLB = SRC_MODELS_DIR / "GreekHeroicTools.glb"
EXPORT_CHOP_GLB = SRC_MODELS_DIR / "GreekHeroicChop.glb"
EXPORT_MINE_GLB = SRC_MODELS_DIR / "GreekHeroicMine.glb"

RIG_NAME = "Character_RIG"
HERO_MESH_NAME = "Base Character"
HERO_ORIG_NAME = "GreekHeroicBaseCharacter"
UNPOSED_BACKUP_NAME = "_GreekHeroic_Unposed"
FPS = 30
# Lower left-hand grip point along Pickaxe shaft (meters behind hand.R palm center).
PICKAXE_LEFT_GRIP_Z = -0.21
HAND_R_PALM_WORLD = (-0.445, -0.055, 0.820)

# Bone subsets kept inactive during ARMATURE_AUTO so non-body / finger bones
# do not steal torso/hand weights from the 1,470-tri low-poly mesh.
NON_BODY_DEFORM_SKIP = {
    "Bone.006",
    "Arrow",
    "Bow",
    "Bow.002",
    "Bow.003",
    "Bow.L",
    "Bow.004",
    "breast.L",
    "breast.R",
    "pelvis.L",
    "pelvis.R",
    "heel.02.L",
    "heel.02.R",
}
EXTRA_BONES = (
    ("loincloth_front", "spine", False, (0.0, -0.145, 0.96), (0.0, -0.135, 0.74)),
    ("loincloth_back", "spine", False, (0.0, 0.055, 0.96), (0.0, 0.075, 0.75)),
    ("helm_socket", "spine.005", False, (0.0, -0.040, 1.60), (0.0, -0.040, 1.76)),
    ("cape_upper", "spine.003", False, (0.0, 0.050, 1.38), (0.0, 0.110, 1.04)),
    ("cape_lower", "cape_upper", True, (0.0, 0.110, 1.04), (0.0, 0.150, 0.62)),
)
CLOTH_ANIM_BONES = ("loincloth_front", "loincloth_back", "cape_upper", "cape_lower")


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(
        description="Rig GreekHeroicBaseCharacter onto Character_RIG with silk loincloth/cape bones."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Optional output .blend path (defaults to current file)",
    )
    parser.add_argument(
        "--export-glb",
        type=Path,
        default=EXPORT_GLB,
        help="Output source GLB path for optimize-assets.mjs",
    )
    parser.add_argument(
        "--render-preview",
        type=Path,
        default=None,
        help="Optional directory to render visual verification PNGs",
    )
    return parser.parse_args(argv)


def find_hero_object() -> bpy.types.Object:
    for candidate in (HERO_ORIG_NAME, HERO_MESH_NAME):
        obj = bpy.data.objects.get(candidate)
        if obj is not None and obj.type == "MESH":
            return obj
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if len(meshes) == 1:
        return meshes[0]
    raise RuntimeError(
        f"Expected hero mesh object {HERO_ORIG_NAME!r} or {HERO_MESH_NAME!r}, found {[o.name for o in meshes]}."
    )


def restore_unposed_hero(hero_obj: bpy.types.Object) -> bpy.types.Object:
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    # Detach parent while keeping transform clean.
    hero_obj.parent = None
    hero_obj.matrix_world = mathutils.Matrix.Identity(4)

    for mod in list(hero_obj.modifiers):
        hero_obj.modifiers.remove(mod)
    hero_obj.vertex_groups.clear()

    # Keep a protected unposed backup datablock for idempotent re-runs.
    backup_mesh = bpy.data.meshes.get(UNPOSED_BACKUP_NAME)
    if backup_mesh is None:
        backup_mesh = hero_obj.data.copy()
        backup_mesh.name = UNPOSED_BACKUP_NAME
        backup_mesh.use_fake_user = True
        print(f"[BACKUP] Saved unposed snapshot {UNPOSED_BACKUP_NAME!r} ({len(backup_mesh.vertices)} verts)")
    else:
        restored_mesh = backup_mesh.copy()
        restored_mesh.name = HERO_MESH_NAME
        hero_obj.data = restored_mesh
        print(f"[RESTORE] Restored unposed mesh from {UNPOSED_BACKUP_NAME!r} ({len(restored_mesh.vertices)} verts)")

    # Remove all other objects (prior rigs, helper imports, cameras/lights).
    for obj in list(bpy.data.objects):
        if obj != hero_obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    for arm in list(bpy.data.armatures):
        if arm.users == 0:
            bpy.data.armatures.remove(arm)

    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)

    hero_obj.name = HERO_MESH_NAME
    hero_obj.data.name = HERO_MESH_NAME
    return hero_obj


def point_to_segment_dist(
    p: mathutils.Vector, a: mathutils.Vector, b: mathutils.Vector
) -> float:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    return (p - (a + ab * t)).length


def import_reference_rig() -> tuple[bpy.types.Object, list[bpy.types.Object]]:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(BROW_DRAW_GLB))
    after = [o for o in bpy.data.objects if o not in before]

    rig = next((o for o in after if o.type == "ARMATURE" and o.name == RIG_NAME), None)
    if rig is None:
        rig = next((o for o in after if o.type == "ARMATURE"), None)
    if rig is None:
        raise RuntimeError(f"Could not find {RIG_NAME!r} in {BROW_DRAW_GLB}")
    rig.name = RIG_NAME
    rig.data.pose_position = "REST"

    # Keep Brow_Draw's original action name mapped cleanly for preview if present.
    ref_objs = [o for o in after if o != rig]
    return rig, ref_objs


def measure_band_center(
    verts: list[mathutils.Vector],
    x_range: tuple[float, float],
    z_range: tuple[float, float],
) -> mathutils.Vector | None:
    pts = [
        v
        for v in verts
        if x_range[0] <= v.x <= x_range[1] and z_range[0] <= v.z <= z_range[1]
    ]
    if not pts:
        return None
    n = float(len(pts))
    return mathutils.Vector(
        (sum(v.x for v in pts) / n, sum(v.y for v in pts) / n, sum(v.z for v in pts) / n)
    )


def conform_hero_to_character_rig(
    hero_obj: bpy.types.Object, rig_obj: bpy.types.Object
) -> float:
    """Shift hero Y to Character_RIG centerline and align A-pose limbs into Character_RIG's rest pose."""
    bpy.ops.object.select_all(action="DESELECT")
    hero_obj.select_set(True)
    bpy.context.view_layer.objects.active = hero_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Measure Y shift using torso/head/pelvis centerline.
    hero_vs = [v.co.copy() for v in hero_obj.data.vertices]
    torso_pts = [v for v in hero_vs if 0.90 <= v.z <= 1.42 and abs(v.x) <= 0.16]
    hero_cy = 0.5 * (min(v.y for v in torso_pts) + max(v.y for v in torso_pts))
    rig_spine_y = rig_obj.data.bones["spine"].head_local.y
    rig_chest_y = rig_obj.data.bones["spine.002"].head_local.y
    rig_cy = 0.5 * (rig_spine_y + rig_chest_y)
    shift_y = rig_cy - hero_cy
    min_z = min(v.z for v in hero_vs)

    for v in hero_obj.data.vertices:
        v.co.y += shift_y
        v.co.z -= min_z
    hero_obj.data.update()
    print(f"[ALIGN] Shifted hero by Y={shift_y:+.4f}m (hero_cy={hero_cy:+.4f} -> rig_cy={rig_cy:+.4f}), minZ grounded to 0.000")

    # Re-measure anatomical landmarks post-shift.
    verts = [v.co.copy() for v in hero_obj.data.vertices]
    sh_l = measure_band_center(verts, (0.14, 0.24), (1.30, 1.42)) or mathutils.Vector((0.187, shift_y + 0.030, 1.357))
    el_l = measure_band_center(verts, (0.34, 0.44), (1.02, 1.16)) or mathutils.Vector((0.394, shift_y + 0.012, 1.103))
    wr_l = measure_band_center(verts, (0.48, 0.56), (0.88, 0.96)) or mathutils.Vector((0.526, shift_y - 0.067, 0.918))
    ha_l = mathutils.Vector((max(v.x for v in verts if 0.78 <= v.z <= 0.90), wr_l.y + 0.04, 0.835))

    hip_l = measure_band_center(verts, (0.05, 0.20), (0.85, 0.95)) or mathutils.Vector((0.111, shift_y - 0.011, 0.906))
    kn_l = measure_band_center(verts, (0.10, 0.25), (0.44, 0.54)) or mathutils.Vector((0.171, shift_y + 0.031, 0.501))
    an_l = measure_band_center(verts, (0.12, 0.28), (0.05, 0.13)) or mathutils.Vector((0.216, shift_y + 0.030, 0.083))
    ft_l = mathutils.Vector((an_l.x + 0.025, an_l.y - 0.14, 0.02))

    # Build temporary alignment armature in hero's current A-pose.
    tmp_arm_data = bpy.data.armatures.new("_TempAlign_RIG")
    tmp_arm = bpy.data.objects.new("_TempAlign_RIG", tmp_arm_data)
    bpy.context.scene.collection.objects.link(tmp_arm)
    bpy.ops.object.select_all(action="DESELECT")
    tmp_arm.select_set(True)
    bpy.context.view_layer.objects.active = tmp_arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = tmp_arm_data.edit_bones

    def add_b(name, h, t, parent=None, connected=False):
        b = eb.new(name)
        b.head = mathutils.Vector(h)
        b.tail = mathutils.Vector(t)
        b.use_deform = True
        if parent:
            b.parent = eb[parent]
            b.use_connect = connected
        return b

    def mirror_x(vec: mathutils.Vector, sx: float) -> tuple[float, float, float]:
        return (sx * vec.x, vec.y, vec.z)

    add_b("torso", (0.0, rig_cy, 0.88), (0.0, rig_cy, 1.40))
    add_b("neck_head", (0.0, rig_cy, 1.40), (0.0, rig_cy, 1.75), parent="torso", connected=True)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_b(f"upper_arm.{side}", mirror_x(sh_l, sx), mirror_x(el_l, sx), parent="torso")
        add_b(f"forearm.{side}", mirror_x(el_l, sx), mirror_x(wr_l, sx), parent=f"upper_arm.{side}", connected=True)
        add_b(f"hand.{side}", mirror_x(wr_l, sx), mirror_x(ha_l, sx), parent=f"forearm.{side}", connected=True)

        add_b(f"thigh.{side}", mirror_x(hip_l, sx), mirror_x(kn_l, sx), parent="torso")
        add_b(f"shin.{side}", mirror_x(kn_l, sx), mirror_x(an_l, sx), parent=f"thigh.{side}", connected=True)
        add_b(f"foot.{side}", mirror_x(an_l, sx), mirror_x(ft_l, sx), parent=f"shin.{side}", connected=True)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Bind hero to temporary armature with clean limb isolation.
    bpy.ops.object.select_all(action="DESELECT")
    hero_obj.select_set(True)
    tmp_arm.select_set(True)
    bpy.context.view_layer.objects.active = tmp_arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    arm_bones_l = ("upper_arm.L", "forearm.L", "hand.L")
    arm_bones_r = ("upper_arm.R", "forearm.R", "hand.R")
    leg_bones_l = ("thigh.L", "shin.L", "foot.L")
    leg_bones_r = ("thigh.R", "shin.R", "foot.R")
    bone_segs = {
        b.name: (b.head_local.copy(), b.tail_local.copy()) for b in tmp_arm_data.bones
    }
    all_names = list(bone_segs.keys())

    def remove_groups(v_idx: int, names: tuple[str, ...]):
        for n in names:
            vg = hero_obj.vertex_groups.get(n)
            if vg is not None:
                vg.remove([v_idx])

    for v in hero_obj.data.vertices:
        co = v.co
        # Keep torso, waist, and loincloth unaffected by arm/leg alignment.
        if abs(co.x) < 0.14 and 0.72 <= co.z <= 1.48:
            remove_groups(v.index, (*arm_bones_l, *arm_bones_r))
        # Isolate arms from legs/opposite arm.
        if co.x > 0.24 and co.z > 0.76:
            remove_groups(v.index, (*arm_bones_r, *leg_bones_l, *leg_bones_r, "torso", "neck_head"))
        elif co.x < -0.24 and co.z > 0.76:
            remove_groups(v.index, (*arm_bones_l, *leg_bones_l, *leg_bones_r, "torso", "neck_head"))
        # Isolate legs from arms and opposite leg.
        if co.z < 0.76:
            remove_groups(v.index, (*arm_bones_l, *arm_bones_r, "neck_head"))
            if co.x > 0.03:
                remove_groups(v.index, leg_bones_r)
            elif co.x < -0.03:
                remove_groups(v.index, leg_bones_l)
        # Keep head locked to neck_head.
        if co.z > 1.48:
            remove_groups(v.index, (*arm_bones_l, *arm_bones_r, *leg_bones_l, *leg_bones_r))

        rem = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
        total = sum(w for _, w in rem)
        if total <= 1e-5:
            best = min(all_names, key=lambda bn: point_to_segment_dist(co, *bone_segs[bn]))
            vg = hero_obj.vertex_groups.get(best) or hero_obj.vertex_groups.new(name=best)
            vg.add([v.index], 1.0, "REPLACE")
        elif abs(total - 1.0) > 1e-4:
            for g_idx, w in rem:
                hero_obj.vertex_groups[g_idx].add([v.index], w / total, "REPLACE")

    # Pose temporary limbs to align direction vectors with Character_RIG's rest bones.
    tmp_arm.data.pose_position = "POSE"
    bpy.context.view_layer.update()

    def align_pose_bone_to_direction(bone_name: str, target_dir: mathutils.Vector) -> None:
        pb = tmp_arm.pose.bones[bone_name]
        cur_dir = (pb.tail - pb.head).normalized()
        tgt_dir = target_dir.normalized()
        rot_world = cur_dir.rotation_difference(tgt_dir).to_matrix().to_4x4()
        mat = pb.matrix.copy()
        loc = mat.to_translation()
        new_mat = rot_world @ mat
        new_mat.translation = loc
        pb.matrix = new_mat
        bpy.context.view_layer.update()

    for bname in ("upper_arm.L", "upper_arm.R", "forearm.L", "forearm.R", "thigh.L", "thigh.R", "shin.L", "shin.R"):
        rb = rig_obj.data.bones[bname]
        tgt_dir = rb.tail_local - rb.head_local
        align_pose_bone_to_direction(bname, tgt_dir)

    # Keep feet flat horizontally against ground plane.
    for side in ("L", "R"):
        pb_f = tmp_arm.pose.bones[f"foot.{side}"]
        cur_f = (pb_f.tail - pb_f.head)
        flat_tgt = mathutils.Vector((cur_f.x, cur_f.y, -0.05)).normalized()
        align_pose_bone_to_direction(f"foot.{side}", flat_tgt)

    # Apply the deformation permanently into the hero mesh.
    bpy.ops.object.select_all(action="DESELECT")
    hero_obj.select_set(True)
    bpy.context.view_layer.objects.active = hero_obj
    hero_mat_world = hero_obj.matrix_world.copy()
    hero_obj.parent = None
    hero_obj.matrix_world = hero_mat_world

    for mod in list(hero_obj.modifiers):
        if mod.type == "ARMATURE":
            bpy.ops.object.modifier_apply(modifier=mod.name)

    hero_obj.vertex_groups.clear()
    bpy.data.objects.remove(tmp_arm, do_unlink=True)
    bpy.data.armatures.remove(tmp_arm_data)

    # Re-ground minZ flush to 0.0 after leg alignment.
    new_min_z = min(v.co.z for v in hero_obj.data.vertices)
    if abs(new_min_z) > 1e-4:
        for v in hero_obj.data.vertices:
            v.co.z -= new_min_z
        hero_obj.data.update()

    vs_after = [v.co for v in hero_obj.data.vertices]
    print(
        f"[CONFORMED] X=[{min(v.x for v in vs_after):+.3f},{max(v.x for v in vs_after):+.3f}] "
        f"Y=[{min(v.y for v in vs_after):+.3f},{max(v.y for v in vs_after):+.3f}] "
        f"Z=[{min(v.z for v in vs_after):+.3f},{max(v.z for v in vs_after):+.3f}]"
    )
    return rig_cy


def classify_and_split_loincloth_material(
    hero_obj: bpy.types.Object,
) -> set[int]:
    """Split source material into Hero_Skin (slot 0) and Hero_Loincloth (slot 1),
    returning the set of vertex indices belonging to the silk loincloth."""
    mesh = hero_obj.data
    if not mesh.materials or mesh.materials[0] is None:
        raise RuntimeError("Hero mesh has no base material to split.")

    base_mat = mesh.materials[0]
    img = None
    if base_mat.use_nodes and base_mat.node_tree:
        for node in base_mat.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image is not None:
                img = node.image
                break
    if img is None:
        raise RuntimeError("Base material has no TEX_IMAGE texture node for UV cloth classification.")

    w, h = img.size
    px = list(img.pixels)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.active
    if uv_layer is None:
        bm.free()
        raise RuntimeError("Hero mesh missing UV layer.")

    cloth_verts: set[int] = set()
    for v in bm.verts:
        if not (0.60 <= v.co.z <= 1.15 and abs(v.co.x) <= 0.22):
            continue
        cols = []
        for loop in v.link_loops:
            uv = loop[uv_layer].uv
            ix = max(0, min(w - 1, int(uv.x * w) % w))
            iy = max(0, min(h - 1, int(uv.y * h) % h))
            idx = (iy * w + ix) * 4
            cols.append((px[idx], px[idx + 1], px[idx + 2]))
        if not cols:
            continue
        r = sum(c[0] for c in cols) / len(cols)
        g = sum(c[1] for c in cols) / len(cols)
        b = sum(c[2] for c in cols) / len(cols)
        if b > 0.28 and (r - b) < 0.22:
            cloth_verts.add(v.index)

    cloth_face_indices = {
        f.index for f in bm.faces if sum(1 for v in f.verts if v.index in cloth_verts) >= 2
    }
    bm.free()

    # Recreate two distinct materials referencing the same texture so glTF preserves
    # Hero_Skin and Hero_Loincloth as separate primitives.
    old_skin = bpy.data.materials.get("Hero_Skin")
    if old_skin and old_skin != base_mat:
        bpy.data.materials.remove(old_skin, do_unlink=True)
    old_cloth = bpy.data.materials.get("Hero_Loincloth")
    if old_cloth and old_cloth != base_mat:
        bpy.data.materials.remove(old_cloth, do_unlink=True)

    mat_skin = base_mat.copy()
    mat_skin.name = "Hero_Skin"
    mat_cloth = base_mat.copy()
    mat_cloth.name = "Hero_Loincloth"

    # Slightly differentiate scalar roughness so Blender/glTF keep materials distinct even before extras.
    for mat, rough in ((mat_skin, 0.72), (mat_cloth, 0.52)):
        if mat.use_nodes and mat.node_tree:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf and "Roughness" in bsdf.inputs and not bsdf.inputs["Roughness"].is_linked:
                bsdf.inputs["Roughness"].default_value = rough

    mesh.materials.clear()
    mesh.materials.append(mat_skin)
    mesh.materials.append(mat_cloth)

    for poly in mesh.polygons:
        poly.material_index = 1 if poly.index in cloth_face_indices else 0

    print(
        f"[MATERIAL SPLIT] Hero_Skin faces={len(mesh.polygons) - len(cloth_face_indices)} | "
        f"Hero_Loincloth faces={len(cloth_face_indices)} | cloth_verts={len(cloth_verts)}"
    )
    return cloth_verts


def bind_to_character_rig_with_extra_bones(
    hero_obj: bpy.types.Object,
    rig_obj: bpy.types.Object,
    cloth_verts: set[int],
) -> None:
    """Bind hero mesh to Character_RIG's 73 bones, then add 5 secondary/slot bones and cloth weights."""
    rig_obj.data.pose_position = "REST"
    bpy.context.view_layer.update()

    # Temporarily disable deform on non-body bones so ARMATURE_AUTO assigns clean humanoid weights.
    orig_deform: dict[str, bool] = {}
    for bone in rig_obj.data.bones:
        orig_deform[bone.name] = bone.use_deform
        is_finger = (
            bone.name.startswith("palm.")
            or bone.name.startswith("f_")
            or bone.name.startswith("thumb.")
        )
        if bone.name in NON_BODY_DEFORM_SKIP or is_finger:
            bone.use_deform = False

    bpy.ops.object.select_all(action="DESELECT")
    hero_obj.select_set(True)
    rig_obj.select_set(True)
    bpy.context.view_layer.objects.active = rig_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    # Restore deform flags on all 73 original Character_RIG bones.
    for bone in rig_obj.data.bones:
        bone.use_deform = orig_deform.get(bone.name, True)

    # Clean humanoid weights & fill any unweighted vertices via nearest active body bone.
    active_body_bones = [
        b.name
        for b in rig_obj.data.bones
        if orig_deform.get(b.name, True)
        and b.name not in NON_BODY_DEFORM_SKIP
        and not (
            b.name.startswith("palm.")
            or b.name.startswith("f_")
            or b.name.startswith("thumb.")
        )
    ]
    bone_segs = {
        name: (
            rig_obj.matrix_world @ rig_obj.data.bones[name].head_local,
            rig_obj.matrix_world @ rig_obj.data.bones[name].tail_local,
        )
        for name in active_body_bones
    }
    arm_l = ("shoulder.L", "upper_arm.L", "forearm.L", "hand.L")
    arm_r = ("shoulder.R", "upper_arm.R", "forearm.R", "hand.R")
    leg_l = ("thigh.L", "shin.L", "foot.L", "toe.L")
    leg_r = ("thigh.R", "shin.R", "foot.R", "toe.R")

    def rm_vgs(v_idx: int, names: tuple[str, ...]):
        for n in names:
            vg = hero_obj.vertex_groups.get(n)
            if vg is not None:
                vg.remove([v_idx])

    fallback_count = 0
    for v in hero_obj.data.vertices:
        co = hero_obj.matrix_world @ v.co
        if co.z < 0.72:
            rm_vgs(v.index, (*arm_l, *arm_r, "spine.004", "spine.005"))
            if co.x > 0.03:
                rm_vgs(v.index, leg_r)
            elif co.x < -0.03:
                rm_vgs(v.index, leg_l)
        if abs(co.x) > 0.25 and co.z > 0.76:
            rm_vgs(v.index, (*leg_l, *leg_r, "spine", "spine.001"))
            if co.x > 0:
                rm_vgs(v.index, arm_r)
            else:
                rm_vgs(v.index, arm_l)
        if co.z > 1.50:
            rm_vgs(v.index, (*arm_l, *arm_r, *leg_l, *leg_r))

        rem = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
        total = sum(w for _, w in rem)
        if total <= 1e-5:
            best = min(
                active_body_bones,
                key=lambda bn: point_to_segment_dist(co, *bone_segs[bn]),
            )
            vg = hero_obj.vertex_groups.get(best) or hero_obj.vertex_groups.new(name=best)
            vg.add([v.index], 1.0, "REPLACE")
            fallback_count += 1
        elif abs(total - 1.0) > 1e-4:
            for g_idx, w in rem:
                hero_obj.vertex_groups[g_idx].add([v.index], w / total, "REPLACE")

    # Add 5 new deform bones to Character_RIG.
    bpy.ops.object.select_all(action="DESELECT")
    rig_obj.select_set(True)
    bpy.context.view_layer.objects.active = rig_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = rig_obj.data.edit_bones
    for bname, parent_name, connected, head, tail in EXTRA_BONES:
        if bname in eb:
            eb.remove(eb[bname])
        b = eb.new(bname)
        b.head = mathutils.Vector(head)
        b.tail = mathutils.Vector(tail)
        b.use_deform = True
        b.parent = eb[parent_name]
        b.use_connect = connected
    bpy.ops.object.mode_set(mode="OBJECT")

    # Ensure vertex groups exist for all 5 new bones so export/skinning preserves them.
    vg_front = hero_obj.vertex_groups.get("loincloth_front") or hero_obj.vertex_groups.new(name="loincloth_front")
    vg_back = hero_obj.vertex_groups.get("loincloth_back") or hero_obj.vertex_groups.new(name="loincloth_back")
    vg_spine = hero_obj.vertex_groups.get("spine") or hero_obj.vertex_groups.new(name="spine")
    for slot_bone in ("helm_socket", "cape_upper", "cape_lower"):
        if hero_obj.vertex_groups.get(slot_bone) is None:
            hero_obj.vertex_groups.new(name=slot_bone)

    # Smooth vertical-falloff weights for protruding front/back silk loincloth flaps.
    spine_y = rig_obj.data.bones["spine"].head_local.y
    front_count = 0
    back_count = 0
    for v in hero_obj.data.vertices:
        if v.index not in cloth_verts:
            continue
        co = v.co
        if not (co.z < 0.96 and abs(co.x) < 0.13):
            continue
        dy = co.y - spine_y
        if abs(dy) < 0.065:
            # Skip inner crotch / thigh-adjacent cloth vertices so skin never pinches.
            continue

        t = max(0.0, min(1.0, (0.96 - co.z) / (0.96 - 0.77)))
        smooth = t * t * (3.0 - 2.0 * t)
        lc_w = 0.85 * smooth
        if lc_w <= 1e-4:
            continue
        spine_w = 1.0 - lc_w

        for vg in hero_obj.vertex_groups:
            vg.remove([v.index])
        if dy < 0.0:
            vg_front.add([v.index], lc_w, "REPLACE")
            front_count += 1
        else:
            vg_back.add([v.index], lc_w, "REPLACE")
            back_count += 1
        vg_spine.add([v.index], spine_w, "REPLACE")

    if front_count == 0 or back_count == 0:
        raise RuntimeError(
            f"Expected >0 weighted loincloth vertices (front={front_count}, back={back_count}). "
            f"Check spine_y={spine_y:.4f} and cloth vertex coordinates."
        )

    print(
        f"[WEIGHTS] total bones={len(rig_obj.data.bones)} | fallback verts={fallback_count} | "
        f"loincloth_front verts={front_count} | loincloth_back verts={back_count}"
    )


def world_euler_to_bone_quat(
    rig_obj: bpy.types.Object, bone_name: str, deg_xyz: tuple[float, float, float]
) -> mathutils.Quaternion:
    rest_rot = rig_obj.data.bones[bone_name].matrix_local.to_3x3().normalized()
    w_rot = mathutils.Euler(
        (math.radians(deg_xyz[0]), math.radians(deg_xyz[1]), math.radians(deg_xyz[2])),
        "XYZ",
    ).to_matrix()
    local_rot = rest_rot.transposed() @ w_rot @ rest_rot
    return local_rot.to_quaternion()


def get_action_fcurves(action: bpy.types.Action):
    fcurves = []
    if hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    for bag in strip.channelbags:
                        fcurves.extend(bag.fcurves)
    elif hasattr(action, "fcurves"):
        fcurves.extend(action.fcurves)
    return fcurves


def reset_cloth_pose(rig_obj: bpy.types.Object) -> None:
    for bn in CLOTH_ANIM_BONES:
        pb = rig_obj.pose.bones.get(bn)
        if pb is not None:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)


def build_cloth_action(
    rig_obj: bpy.types.Object,
    name: str,
    frame_end: int,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]]]],
) -> bpy.types.Action:
    if rig_obj.animation_data is None:
        rig_obj.animation_data_create()

    old = bpy.data.actions.get(name)
    if old is not None:
        bpy.data.actions.remove(old, do_unlink=True)

    reset_cloth_pose(rig_obj)
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    rig_obj.animation_data.action = action

    for frame, deg_map in keyframes:
        bpy.context.scene.frame_set(frame)
        for bn in CLOTH_ANIM_BONES:
            pb = rig_obj.pose.bones[bn]
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = world_euler_to_bone_quat(
                rig_obj, bn, deg_map.get(bn, (0.0, 0.0, 0.0))
            )
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

    fcurves = get_action_fcurves(action)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
        if len(fc.keyframe_points) >= 3:
            kp_first = fc.keyframe_points[0]
            kp_second = fc.keyframe_points[1]
            kp_prev = fc.keyframe_points[-2]
            kp_last = fc.keyframe_points[-1]
            period = float(kp_last.co.x - kp_first.co.x)
            if period > 1e-4:
                dt_next = float(kp_second.co.x - kp_first.co.x)
                dt_prev = float(kp_last.co.x - kp_prev.co.x)
                slope = float(kp_second.co.y - kp_prev.co.y) / max(1e-4, dt_next + dt_prev)
                h_right = dt_next / 3.0
                h_left = dt_prev / 3.0
                kp_first.handle_left_type = "FREE"
                kp_first.handle_right_type = "FREE"
                kp_first.handle_left = (kp_first.co.x - h_left, kp_first.co.y - slope * h_left)
                kp_first.handle_right = (kp_first.co.x + h_right, kp_first.co.y + slope * h_right)
                kp_last.handle_left_type = "FREE"
                kp_last.handle_right_type = "FREE"
                kp_last.handle_left = (kp_last.co.x - h_left, kp_last.co.y - slope * h_left)
                kp_last.handle_right = (kp_last.co.x + h_right, kp_last.co.y + slope * h_right)
        fc.update()

    track = rig_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.action_frame_start = 1.0
    strip.action_frame_end = float(frame_end)
    track.mute = False

    rig_obj.animation_data.action = None
    reset_cloth_pose(rig_obj)
    print(f"[CLOTH ACTION] {name} | frames: 1..{frame_end} ({(frame_end - 1) / FPS:.3f}s) | fcurves: {len(fcurves)}")
    return action


def author_cloth_animations(rig_obj: bpy.types.Object) -> None:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0
    bpy.context.scene.frame_start = 1

    # Clear existing actions & NLA tracks imported from Brow_Draw.glb.
    if rig_obj.animation_data is not None:
        rig_obj.animation_data.action = None
        for tr in list(rig_obj.animation_data.nla_tracks):
            rig_obj.animation_data.nla_tracks.remove(tr)

    # For downward (-Z) bones facing -Y:
    #   -X swings lower tip FORWARD (-Y)
    #   +X swings lower tip BACKWARD (+Y)
    #   +Y tilts lower tip RIGHT (-X); -Y tilts lower tip LEFT (+X)

    # Idle (69 frames at 30 fps = 2.267s, matching Idle.glb) — subtle gentle breeze/breathing sway.
    build_cloth_action(
        rig_obj,
        "Idle",
        69,
        [
            (1, {"loincloth_front": (-2.0, 0.5, 0.0), "loincloth_back": (1.5, -0.5, 0.0), "cape_upper": (1.5, 0.0, 0.0), "cape_lower": (2.5, 0.0, 0.0)}),
            (18, {"loincloth_front": (-4.0, -1.5, 0.0), "loincloth_back": (3.0, 1.0, 0.0), "cape_upper": (3.5, 1.0, 0.0), "cape_lower": (5.5, 1.5, 0.0)}),
            (35, {"loincloth_front": (-1.0, 1.2, 0.0), "loincloth_back": (0.8, -1.0, 0.0), "cape_upper": (1.0, -0.8, 0.0), "cape_lower": (1.5, -1.2, 0.0)}),
            (52, {"loincloth_front": (-3.5, 1.5, 0.0), "loincloth_back": (2.8, 0.8, 0.0), "cape_upper": (3.0, -1.0, 0.0), "cape_lower": (5.0, -1.5, 0.0)}),
            (69, {"loincloth_front": (-2.0, 0.5, 0.0), "loincloth_back": (1.5, -0.5, 0.0), "cape_upper": (1.5, 0.0, 0.0), "cape_lower": (2.5, 0.0, 0.0)}),
        ],
    )

    # Run (20 frames at 30 fps = 0.633s, matching Run.glb stride cycle):
    #   f=1:  left thigh forward -> front flap kicks out forward-left, back trails right
    #   f=6:  mid-pass -> slight dip/bounce
    #   f=10: right thigh forward -> front flap kicks out forward-right, back trails left
    #   f=15: mid-pass -> slight dip/bounce
    #   f=20: loops back to f=1
    build_cloth_action(
        rig_obj,
        "Run",
        20,
        [
            (1, {"loincloth_front": (-21.0, -5.5, 0.0), "loincloth_back": (20.0, 4.5, 0.0), "cape_upper": (24.0, 3.0, 0.0), "cape_lower": (22.0, 5.0, 0.0)}),
            (6, {"loincloth_front": (-13.0, 1.0, 0.0), "loincloth_back": (12.0, -1.0, 0.0), "cape_upper": (18.0, -2.0, 0.0), "cape_lower": (14.0, -3.5, 0.0)}),
            (10, {"loincloth_front": (-22.0, 5.5, 0.0), "loincloth_back": (21.0, -4.5, 0.0), "cape_upper": (26.0, -3.0, 0.0), "cape_lower": (24.0, -5.0, 0.0)}),
            (15, {"loincloth_front": (-13.5, -1.0, 0.0), "loincloth_back": (12.5, 1.0, 0.0), "cape_upper": (19.0, 2.0, 0.0), "cape_lower": (15.0, 3.5, 0.0)}),
            (20, {"loincloth_front": (-21.0, -5.5, 0.0), "loincloth_back": (20.0, 4.5, 0.0), "cape_upper": (24.0, 3.0, 0.0), "cape_lower": (22.0, 5.0, 0.0)}),
        ],
    )


def make_pbr_material(
    name: str,
    color_rgba: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.82,
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)
    mat = bpy.data.materials.new(name=name)
    mat.diffuse_color = color_rgba
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = color_rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def compute_hand_r_grip_matrix(rig_obj: bpy.types.Object) -> mathutils.Matrix:
    """Build orthonormal tool grip matrix at Greek Heroic's right palm:
      +Z = shaft forward (-Y in world)
      +Y = blade / main spike strike direction (downward -Z in world)
      +X = blade thickness axis (left/right)
    """
    hand_mat = rig_obj.data.bones["hand.R"].matrix_local.to_3x3().normalized()
    z_axis = hand_mat.col[2].copy().normalized()
    y_raw = hand_mat.col[1].copy()
    y_axis = (y_raw - z_axis * y_raw.dot(z_axis)).normalized()
    x_axis = y_axis.cross(z_axis).normalized()
    # Ensure blade points generally downward (-Z) in REST pose.
    if y_axis.z > 0.0:
        y_axis = -y_axis
        x_axis = -x_axis

    rot_4 = mathutils.Matrix(
        (
            (x_axis.x, y_axis.x, z_axis.x, HAND_R_PALM_WORLD[0]),
            (x_axis.y, y_axis.y, z_axis.y, HAND_R_PALM_WORLD[1]),
            (x_axis.z, y_axis.z, z_axis.z, HAND_R_PALM_WORLD[2]),
            (0.0, 0.0, 0.0, 1.0),
        )
    )
    return rot_4


def _add_tool_tube(
    bm: bmesh.types.BMesh,
    rings: list[tuple[float, float, float, float, float]],
    sides: int,
    mat_index: int,
    cap_bottom: bool = True,
    cap_top: bool = True,
) -> None:
    ring_verts: list[list[bmesh.types.BMVert]] = []
    for cx, cy, z, rx, ry in rings:
        verts = []
        for i in range(sides):
            ang = (i / sides) * math.tau + math.pi / sides
            verts.append(bm.verts.new((cx + math.cos(ang) * rx, cy + math.sin(ang) * ry, z)))
        ring_verts.append(verts)
    for r in range(len(ring_verts) - 1):
        a, b = ring_verts[r], ring_verts[r + 1]
        for i in range(sides):
            ni = (i + 1) % sides
            f = bm.faces.new((a[i], a[ni], b[ni], b[i]))
            f.material_index = mat_index
    if cap_bottom:
        f0 = bm.faces.new(list(reversed(ring_verts[0])))
        f0.material_index = mat_index
    if cap_top:
        f1 = bm.faces.new(ring_verts[-1])
        f1.material_index = mat_index


def _add_tool_strip(
    bm: bmesh.types.BMesh,
    sections: list[list[tuple[float, float, float]]],
    mat_index: int,
    cap_start: bool = True,
    cap_end: bool = True,
) -> None:
    vert_sections = [[bm.verts.new(pt) for pt in sec] for sec in sections]
    n = len(sections[0])
    for s in range(len(vert_sections) - 1):
        a, b = vert_sections[s], vert_sections[s + 1]
        for i in range(n):
            ni = (i + 1) % n
            f = bm.faces.new((a[i], a[ni], b[ni], b[i]))
            f.material_index = mat_index
    if cap_start:
        f0 = bm.faces.new(list(reversed(vert_sections[0])))
        f0.material_index = mat_index
    if cap_end:
        f1 = bm.faces.new(vert_sections[-1])
        f1.material_index = mat_index


def _finalize_greek_tool(
    name: str,
    bm: bmesh.types.BMesh,
    materials: list[bpy.types.Material],
    rig_obj: bpy.types.Object,
    grip_matrix: mathutils.Matrix,
) -> bpy.types.Object:
    bmesh.ops.transform(bm, matrix=grip_matrix, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)

    old_obj = bpy.data.objects.get(name)
    if old_obj is not None:
        bpy.data.objects.remove(old_obj, do_unlink=True)
    old_mesh = bpy.data.meshes.get(name)
    if old_mesh is not None and old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = False
    for mat in materials:
        mesh.materials.append(mat)
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = rig_obj
    obj.parent_type = "OBJECT"
    obj.matrix_parent_inverse = rig_obj.matrix_world.inverted()

    vg = obj.vertex_groups.new(name="hand.R")
    vg.add([v.index for v in mesh.vertices], 1.0, "REPLACE")

    arm_mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = rig_obj

    tris = sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)
    print(f"[GREEK TOOL] {name} | verts: {len(mesh.vertices)} | tris: {tris}")
    return obj


def build_greek_tools(rig_obj: bpy.types.Object) -> tuple[bpy.types.Object, bpy.types.Object, mathutils.Vector]:
    """Create Mediterranean Greek-styled Hatchet (1H) and Pickaxe (2H) fitted to GreekHeroic palm."""
    grip_matrix = compute_hand_r_grip_matrix(rig_obj)

    mat_olive = make_pbr_material("Hatchet_Wood", (0.31, 0.19, 0.09, 1.0), metallic=0.0, roughness=0.84)
    mat_steel = make_pbr_material("Hatchet_Steel", (0.60, 0.65, 0.70, 1.0), metallic=0.78, roughness=0.34)
    mat_bronze = make_pbr_material("Hatchet_Bronze", (0.72, 0.50, 0.22, 1.0), metallic=0.76, roughness=0.36)

    # 1. Greek Hatchet (1-handed woodcutting axe; blade extends along +Y strike axis).
    bm_axe = bmesh.new()
    _add_tool_tube(
        bm_axe,
        [
            (0.0, -0.010, -0.11, 0.025, 0.020),
            (0.0, -0.005, -0.04, 0.021, 0.017),
            (0.0, 0.000, 0.06, 0.020, 0.016),
            (0.0, 0.004, 0.24, 0.021, 0.017),
            (0.0, 0.002, 0.42, 0.023, 0.019),
            (0.0, 0.000, 0.54, 0.025, 0.020),
            (0.0, 0.000, 0.57, 0.020, 0.016),
        ],
        sides=8,
        mat_index=0,
    )
    # Bronze grip wrap & flared pommel ferrule
    _add_tool_tube(
        bm_axe,
        [
            (0.0, -0.004, -0.03, 0.0235, 0.0195),
            (0.0, 0.001, 0.11, 0.023, 0.019),
        ],
        sides=8,
        mat_index=2,
    )
    # Bronze socket collar reinforcing eye
    _add_tool_tube(
        bm_axe,
        [
            (0.0, 0.001, 0.42, 0.030, 0.027),
            (0.0, 0.000, 0.54, 0.031, 0.027),
        ],
        sides=8,
        mat_index=2,
    )
    # Curved bearded cutting blade extending along +Y (strike direction)
    _add_tool_strip(
        bm_axe,
        [
            [(-0.020, 0.016, 0.430), (0.020, 0.016, 0.430), (0.020, 0.016, 0.535), (-0.020, 0.016, 0.535)],
            [(-0.014, 0.095, 0.390), (0.014, 0.095, 0.390), (0.014, 0.095, 0.548), (-0.014, 0.095, 0.548)],
            [(-0.008, 0.168, 0.352), (0.008, 0.168, 0.352), (0.008, 0.168, 0.562), (-0.008, 0.168, 0.562)],
            [(-0.0025, 0.212, 0.336), (0.0025, 0.212, 0.336), (0.0025, 0.212, 0.572), (-0.0025, 0.212, 0.572)],
        ],
        mat_index=1,
    )
    # Rear blunt hammer poll along -Y
    _add_tool_strip(
        bm_axe,
        [
            [(-0.020, -0.016, 0.440), (0.020, -0.016, 0.440), (0.020, -0.016, 0.525), (-0.020, -0.016, 0.525)],
            [(-0.016, -0.068, 0.452), (0.016, -0.068, 0.452), (0.016, -0.068, 0.514), (-0.016, -0.068, 0.514)],
        ],
        mat_index=1,
    )
    hatchet = _finalize_greek_tool("Hatchet", bm_axe, [mat_olive, mat_steel, mat_bronze], rig_obj, grip_matrix)

    # 2. Greek Two-Handed Pickaxe (extended lower haft for left-hand grip at PICKAXE_LEFT_GRIP_Z).
    mat_pick_wood = make_pbr_material("Pickaxe_Wood", (0.27, 0.16, 0.08, 1.0), metallic=0.0, roughness=0.86)
    mat_pick_iron = make_pbr_material("Pickaxe_Iron", (0.48, 0.53, 0.58, 1.0), metallic=0.82, roughness=0.36)
    mat_pick_bronze = make_pbr_material("Pickaxe_Bronze", (0.70, 0.48, 0.21, 1.0), metallic=0.76, roughness=0.38)

    bm_pick = bmesh.new()
    _add_tool_tube(
        bm_pick,
        [
            (0.0, 0.0, -0.32, 0.028, 0.023),
            (0.0, 0.0, -0.26, 0.022, 0.018),
            (0.0, 0.0, -0.10, 0.021, 0.017),
            (0.0, 0.0, 0.08, 0.021, 0.017),
            (0.0, 0.0, 0.36, 0.023, 0.019),
            (0.0, 0.0, 0.54, 0.026, 0.021),
            (0.0, 0.0, 0.66, 0.027, 0.022),
            (0.0, 0.0, 0.70, 0.021, 0.017),
        ],
        sides=8,
        mat_index=0,
    )
    # Lower left-hand bronze grip wrap & pommel ring
    _add_tool_tube(
        bm_pick,
        [
            (0.0, 0.0, -0.26, 0.0245, 0.0205),
            (0.0, 0.0, -0.13, 0.0238, 0.0198),
        ],
        sides=8,
        mat_index=2,
    )
    # Upper right-hand bronze grip wrap
    _add_tool_tube(
        bm_pick,
        [
            (0.0, 0.0, -0.04, 0.024, 0.020),
            (0.0, 0.0, 0.09, 0.024, 0.020),
        ],
        sides=8,
        mat_index=2,
    )
    # Bronze reinforced head socket
    _add_tool_tube(
        bm_pick,
        [
            (0.0, 0.0, 0.535, 0.034, 0.030),
            (0.0, 0.0, 0.655, 0.035, 0.030),
        ],
        sides=8,
        mat_index=2,
    )
    # Arched main mining spike along +Y (strike direction)
    _add_tool_strip(
        bm_pick,
        [
            [(-0.024, 0.020, 0.555), (0.024, 0.020, 0.555), (0.024, 0.020, 0.642), (-0.024, 0.020, 0.642)],
            [(-0.019, 0.115, 0.548), (0.019, 0.115, 0.548), (0.019, 0.115, 0.625), (-0.019, 0.115, 0.625)],
            [(-0.012, 0.215, 0.520), (0.012, 0.215, 0.520), (0.012, 0.215, 0.578), (-0.012, 0.215, 0.578)],
            [(-0.004, 0.305, 0.482), (0.004, 0.305, 0.482), (0.004, 0.305, 0.502), (-0.004, 0.305, 0.502)],
        ],
        mat_index=1,
    )
    # Counter chisel adze blade along -Y
    _add_tool_strip(
        bm_pick,
        [
            [(-0.024, -0.020, 0.555), (0.024, -0.020, 0.555), (0.024, -0.020, 0.642), (-0.024, -0.020, 0.642)],
            [(-0.026, -0.115, 0.544), (0.026, -0.115, 0.544), (0.026, -0.115, 0.614), (-0.026, -0.115, 0.614)],
            [(-0.032, -0.215, 0.510), (0.032, -0.215, 0.510), (0.032, -0.215, 0.526), (-0.032, -0.215, 0.526)],
        ],
        mat_index=1,
    )
    pickaxe = _finalize_greek_tool("Pickaxe", bm_pick, [mat_pick_wood, mat_pick_iron, mat_pick_bronze], rig_obj, grip_matrix)

    left_grip_world = grip_matrix @ mathutils.Vector((0.0, 0.0, PICKAXE_LEFT_GRIP_Z))
    left_grip_in_hand_r = rig_obj.data.bones["hand.R"].matrix_local.inverted() @ left_grip_world
    return hatchet, pickaxe, left_grip_in_hand_r


def sample_rest_base_pose(rig_obj: bpy.types.Object) -> dict[str, dict[str, object]]:
    """Return Character_RIG's clean squared REST pose so Chop and Mine swing straight forward (-Y)."""
    return {
        pb.name: {
            "quat": mathutils.Quaternion((1.0, 0.0, 0.0, 0.0)),
            "loc": mathutils.Vector((0.0, 0.0, 0.0)),
            "scale": mathutils.Vector((1.0, 1.0, 1.0)),
        }
        for pb in rig_obj.pose.bones
    }


def world_offset_to_bone_loc(
    rig_obj: bpy.types.Object, bone_name: str, world_xyz: tuple[float, float, float]
) -> mathutils.Vector:
    rest_rot = rig_obj.data.bones[bone_name].matrix_local.to_3x3().normalized()
    return rest_rot.transposed() @ mathutils.Vector(world_xyz)


def set_cyclic_bezier(action: bpy.types.Action) -> list:
    fcurves = get_action_fcurves(action)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
        if len(fc.keyframe_points) >= 3:
            kp_first = fc.keyframe_points[0]
            kp_second = fc.keyframe_points[1]
            kp_prev = fc.keyframe_points[-2]
            kp_last = fc.keyframe_points[-1]
            period = float(kp_last.co.x - kp_first.co.x)
            if period > 1e-4:
                dt_next = float(kp_second.co.x - kp_first.co.x)
                dt_prev = float(kp_last.co.x - kp_prev.co.x)
                slope = float(kp_second.co.y - kp_prev.co.y) / max(1e-4, dt_next + dt_prev)
                h_right = dt_next / 3.0
                h_left = dt_prev / 3.0
                kp_first.handle_left_type = "FREE"
                kp_first.handle_right_type = "FREE"
                kp_first.handle_left = (kp_first.co.x - h_left, kp_first.co.y - slope * h_left)
                kp_first.handle_right = (kp_first.co.x + h_right, kp_first.co.y + slope * h_right)
                kp_last.handle_left_type = "FREE"
                kp_last.handle_right_type = "FREE"
                kp_last.handle_left = (kp_last.co.x - h_left, kp_last.co.y - slope * h_left)
                kp_last.handle_right = (kp_last.co.x + h_right, kp_last.co.y + slope * h_right)
        fc.update()
    return fcurves


def _build_layered_tool_action(
    rig_obj: bpy.types.Object,
    base_pose: dict[str, dict[str, object]],
    action_name: str,
    frame_end: int,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]], tuple[float, float, float]]],
) -> bpy.types.Action:
    existing = bpy.data.actions.get(action_name)
    if existing is not None:
        bpy.data.actions.remove(existing, do_unlink=True)

    action = bpy.data.actions.new(name=action_name)
    action.use_fake_user = True
    rig_obj.data.pose_position = "POSE"
    rig_obj.animation_data.action = action

    target_bones = [pb for pb in rig_obj.pose.bones if pb.bone.use_deform]
    for frame, deltas_deg, spine_offset in keyframes:
        bpy.context.scene.frame_set(frame)
        for pb in target_bones:
            snap = base_pose[pb.name]
            base_q: mathutils.Quaternion = snap["quat"].copy()  # type: ignore[assignment]
            base_loc: mathutils.Vector = snap["loc"].copy()  # type: ignore[assignment]
            deg = deltas_deg.get(pb.name, (0.0, 0.0, 0.0))
            if any(abs(a) > 1e-4 for a in deg):
                final_q = base_q @ world_euler_to_bone_quat(rig_obj, pb.name, deg)
            else:
                final_q = base_q

            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = final_q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

            if pb.name == "spine" and any(abs(v) > 1e-5 for v in spine_offset):
                pb.location = base_loc + world_offset_to_bone_loc(rig_obj, "spine", spine_offset)
            else:
                pb.location = base_loc
            pb.keyframe_insert(data_path="location", frame=frame)

            pb.scale = snap["scale"].copy()  # type: ignore[assignment]
            pb.keyframe_insert(data_path="scale", frame=frame)

    fcurves = set_cyclic_bezier(action)
    print(f"[TOOL ACTION] {action_name} | frames: 1..{frame_end} ({(frame_end - 1) / FPS:.3f}s) | fcurves: {len(fcurves)}")
    return action


def _aim_pose_bone_world(
    rig_obj: bpy.types.Object, bone_name: str, target_world: mathutils.Vector
) -> None:
    pb = rig_obj.pose.bones[bone_name]
    head_w = rig_obj.matrix_world @ pb.head
    cur_dir = (rig_obj.matrix_world @ pb.tail) - head_w
    tgt_dir = target_world - head_w
    if cur_dir.length < 1e-6 or tgt_dir.length < 1e-6:
        return
    rot_delta = cur_dir.normalized().rotation_difference(tgt_dir.normalized()).to_matrix().to_4x4()
    mat_w = rig_obj.matrix_world @ pb.matrix
    pos_w = mat_w.to_translation()
    new_mat_w = rot_delta @ mat_w
    new_mat_w.translation = pos_w
    pb.matrix = rig_obj.matrix_world.inverted() @ new_mat_w
    bpy.context.view_layer.update()


def _solve_arm_ik_world(
    rig_obj: bpy.types.Object,
    side: str,
    target_world: mathutils.Vector,
    pole_hint: mathutils.Vector,
    hand_aim_target: mathutils.Vector | None = None,
) -> float:
    pb_upper = rig_obj.pose.bones[f"upper_arm.{side}"]
    pb_fore = rig_obj.pose.bones[f"forearm.{side}"]
    pb_hand = rig_obj.pose.bones[f"hand.{side}"]

    s_w = rig_obj.matrix_world @ pb_upper.head
    l1 = pb_upper.bone.length
    l2 = pb_fore.bone.length
    to_w = target_world - s_w
    dist_raw = to_w.length
    if dist_raw < 1e-5:
        return 0.0
    d = max(abs(l1 - l2) + 0.01, min(dist_raw, (l1 + l2) * 0.992))
    dir_sw = to_w.normalized()

    cos_a = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d)))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))
    pole_perp = pole_hint - dir_sw * pole_hint.dot(dir_sw)
    if pole_perp.length < 1e-4:
        sx = 1.0 if side == "L" else -1.0
        pole_perp = mathutils.Vector((sx, 0.0, 0.0)) - dir_sw * (sx * dir_sw.x)
    pole_perp.normalize()

    elbow_w = s_w + dir_sw * (l1 * cos_a) + pole_perp * (l1 * sin_a)
    _aim_pose_bone_world(rig_obj, f"upper_arm.{side}", elbow_w)
    _aim_pose_bone_world(rig_obj, f"forearm.{side}", target_world)
    if hand_aim_target is not None:
        _aim_pose_bone_world(rig_obj, f"hand.{side}", hand_aim_target)
    return ((rig_obj.matrix_world @ pb_hand.head) - target_world).length


def solve_two_handed_mine_ik(
    rig_obj: bpy.types.Object,
    action: bpy.types.Action,
    frame_end: int,
    left_grip_in_hand_r: mathutils.Vector,
) -> float:
    """Solve BOTH arms symmetrically via analytical 2-bone IK so the Pickaxe
    sweeps cleanly down the centerline with BOTH hands locked to the haft."""
    rig_obj.data.pose_position = "POSE"
    rig_obj.animation_data.action = action
    scene = bpy.context.scene

    # Keyframe specs: (frame, right_hand_world, shaft_dir_unit, strike_dir_hint)
    # Facing Blender -Y, +Z up; Pickaxe shaft = +Z_tool (toward head), main spike = +Y_tool.
    keys = [
        (1,  (-0.08, -0.44, 1.08), (0.04, -0.64,  0.77), (0.0, -0.77, -0.64)),  # ready
        (5,  (-0.08, -0.40, 1.40), (0.03, -0.20,  0.98), (0.0, -0.98, -0.20)),  # lift
        (10, (-0.08, -0.06, 1.72), (0.02,  0.58,  0.81), (0.0, -0.81,  0.58)),  # overhead apex (clear of head)
        (15, (-0.08, -0.48, 0.90), (0.04, -0.96, -0.28), (0.0,  0.28, -0.96)),  # rock impact (spike down)
        (18, (-0.08, -0.46, 0.96), (0.04, -0.92,  0.39), (0.0, -0.39, -0.92)),  # recoil
        (22, (-0.08, -0.44, 1.03), (0.04, -0.74,  0.67), (0.0, -0.67, -0.74)),  # recover
        (25, (-0.08, -0.44, 1.08), (0.04, -0.64,  0.77), (0.0, -0.77, -0.64)),  # seamless loop
    ]

    def catmull_rom_vec(p0, p1, p2, p3, t: float) -> mathutils.Vector:
        t2, t3 = t * t, t * t * t
        return 0.5 * (
            (2.0 * p1)
            + (-p0 + p2) * t
            + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
            + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
        )

    def sample_curve(frame: int) -> tuple[mathutils.Vector, mathutils.Vector, mathutils.Vector]:
        n = len(keys) - 1
        for i in range(n):
            f0, f1 = keys[i][0], keys[i + 1][0]
            if f0 <= frame <= f1:
                t = (frame - f0) / max(1, f1 - f0)
                idx = [max(0, (i - 1) % n), i, i + 1, (i + 2) % n]
                # Wrap seamlessly around the cyclic loop
                if i == 0:
                    idx[0] = n - 1
                if i + 1 == n:
                    idx[3] = 1
                r_pos = catmull_rom_vec(*(mathutils.Vector(keys[k][1]) for k in idx), t)
                shaft = catmull_rom_vec(*(mathutils.Vector(keys[k][2]) for k in idx), t).normalized()
                strike_raw = catmull_rom_vec(*(mathutils.Vector(keys[k][3]) for k in idx), t)
                strike = (strike_raw - shaft * strike_raw.dot(shaft)).normalized()
                return r_pos, shaft, strike
        return (
            mathutils.Vector(keys[0][1]),
            mathutils.Vector(keys[0][2]).normalized(),
            mathutils.Vector(keys[0][3]).normalized(),
        )

    # Precompute exact local tool-to-hand.R rotation offset so we can orient hand.R
    # directly from desired (shaft, strike) axes!
    grip_mat = compute_hand_r_grip_matrix(rig_obj).to_3x3().normalized()
    hand_r_rest = rig_obj.data.bones["hand.R"].matrix_local.to_3x3().normalized()
    tool_to_hand_r = hand_r_rest.transposed() @ grip_mat  # columns: tool axes in hand.R space

    max_err_r = 0.0
    max_err_l = 0.0

    for frame in range(1, frame_end + 1):
        scene.frame_set(frame)
        bpy.context.view_layer.update()

        r_target, shaft_w, strike_w = sample_curve(frame)
        x_w = strike_w.cross(shaft_w).normalized()
        desired_tool_w = mathutils.Matrix(
            (
                (x_w.x, strike_w.x, shaft_w.x),
                (x_w.y, strike_w.y, shaft_w.y),
                (x_w.z, strike_w.z, shaft_w.z),
            )
        )
        desired_hand_r_w = desired_tool_w @ tool_to_hand_r.transposed()

        # Solve right arm to r_target with outward-down-back elbow pole.
        pole_r = mathutils.Vector((-0.82, 0.25, -0.45 if r_target.z < 1.35 else -0.25))
        err_r = _solve_arm_ik_world(rig_obj, "R", r_target, pole_r, None)

        # Orient hand.R directly so Pickaxe shaft & main spike match exact swing arc.
        pb_hand_r = rig_obj.pose.bones["hand.R"]
        hr_head_w = rig_obj.matrix_world @ pb_hand_r.head
        new_hr_w = desired_hand_r_w.to_4x4()
        new_hr_w.translation = hr_head_w
        pb_hand_r.matrix = rig_obj.matrix_world.inverted() @ new_hr_w
        bpy.context.view_layer.update()

        # Compute exact world position of Pickaxe lower left-hand grip and solve left arm IK.
        l_target = rig_obj.matrix_world @ pb_hand_r.matrix @ left_grip_in_hand_r
        pole_l = mathutils.Vector((0.82, 0.25, -0.45 if l_target.z < 1.35 else -0.25))
        err_l = _solve_arm_ik_world(rig_obj, "L", l_target, pole_l, hr_head_w)

        max_err_r = max(max_err_r, err_r)
        max_err_l = max(max_err_l, err_l)

        if frame in (1, 5, 10, 15, 18, 22, 25):
            print(f"  [2H IK f={frame:2d}] R=({r_target.x:+.2f},{r_target.y:+.2f},{r_target.z:+.2f}) L_grip=({l_target.x:+.2f},{l_target.y:+.2f},{l_target.z:+.2f}) errR={err_r:.4f}m errL={err_l:.4f}m")

        for side in ("R", "L"):
            for bn in (f"upper_arm.{side}", f"forearm.{side}", f"hand.{side}"):
                pb = rig_obj.pose.bones[bn]
                pb.rotation_mode = "QUATERNION"
                pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
                pb.keyframe_insert(data_path="location", frame=frame)
                pb.keyframe_insert(data_path="scale", frame=frame)

    print(f"[2H IK] Locked BOTH hands onto Pickaxe haft (frames 1..{frame_end}) | max_errR={max_err_r:.4f}m | max_errL={max_err_l:.4f}m")
    return max(max_err_r, max_err_l)


def author_chop_and_mine_actions(
    rig_obj: bpy.types.Object,
    base_pose: dict[str, dict[str, object]],
    left_grip_in_hand_r: mathutils.Vector,
) -> tuple[bpy.types.Action, bpy.types.Action]:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0
    bpy.context.scene.frame_start = 1

    # 1. Chop (1..22 = 0.70s at 30 fps) — crisp squared athletic 1H diagonal woodcutting cleave.
    # Sign reminder (REST pose facing Blender -Y, +Z up):
    #   Torso (+Z up):   +X leans forward (-Y), -X leans back (+Y), +Z twists left
    #   Arms  (-Z down): -X swings forward/up (-Y), +X swings back (+Y)
    #   Right arm (-Z):  +Y abducts outward (-X), -Y adducts inward (+X)
    chop_ready = {
        "spine": (4, 0, -4), "spine.001": (3, 0, -3), "spine.002": (2, 0, -2), "spine.005": (-4, 0, 6),
        "upper_arm.R": (-42, 16, -6), "forearm.R": (-38, 0, 0), "hand.R": (8, 0, 0),
        "upper_arm.L": (-24, -12, 8), "forearm.L": (-36, 0, 0),
        "thigh.L": (-16, 0, 0), "shin.L": (22, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (10, 0, 0), "shin.R": (14, 0, 0), "foot.R": (-14, 0, 0),
        "loincloth_front": (-8, -2, 0), "loincloth_back": (6, 2, 0),
        "cape_upper": (7, 0, 0), "cape_lower": (9, 0, 0),
    }
    chop_anticipation = {
        "spine": (-1, 0, -12), "spine.001": (-1, 0, -10), "spine.002": (-1, 0, -8), "spine.005": (0, 0, 18),
        "shoulder.R": (0, -6, -8), "upper_arm.R": (-78, 24, -12), "forearm.R": (-48, 0, 0), "hand.R": (-12, 0, 0),
        "upper_arm.L": (-34, -18, 14), "forearm.L": (-42, 0, 0),
        "thigh.L": (-18, 0, 0), "shin.L": (24, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (12, 0, 0), "shin.R": (16, 0, 0), "foot.R": (-16, 0, 0),
        "loincloth_front": (-11, -4, 0), "loincloth_back": (9, 4, 0),
        "cape_upper": (11, -4, 0), "cape_lower": (13, -6, 0),
    }
    chop_windup = {
        "spine": (-5, 0, -18), "spine.001": (-4, 0, -14), "spine.002": (-3, 0, -12), "spine.005": (4, 0, 28),
        "shoulder.R": (0, -8, -10), "upper_arm.R": (-108, 28, -16), "forearm.R": (-54, 0, 0), "hand.R": (-24, 0, 0),
        "upper_arm.L": (-42, -22, 18), "forearm.L": (-44, 0, 0),
        "thigh.L": (-20, 0, 0), "shin.L": (26, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (14, 0, 0), "shin.R": (18, 0, 0), "foot.R": (-18, 0, 0),
        "loincloth_front": (-15, -5, 0), "loincloth_back": (13, 5, 0),
        "cape_upper": (15, -6, 0), "cape_lower": (17, -8, 0),
    }
    chop_impact = {
        "spine": (12, 0, 14), "spine.001": (9, 0, 12), "spine.002": (7, 0, 10), "spine.005": (-10, 0, -22),
        "shoulder.R": (0, 6, 14), "upper_arm.R": (-68, -22, 16), "forearm.R": (-14, 0, 0), "hand.R": (26, 0, 0),
        "upper_arm.L": (12, -14, -8), "forearm.L": (-28, 0, 0),
        "thigh.L": (-26, 0, 0), "shin.L": (34, 0, 0), "foot.L": (-8, 0, 0),
        "thigh.R": (16, 0, 0), "shin.R": (18, 0, 0), "foot.R": (-20, 0, 0),
        "loincloth_front": (-18, 6, 0), "loincloth_back": (15, -6, 0),
        "cape_upper": (19, 6, 0), "cape_lower": (22, 8, 0),
    }
    chop_follow = {
        "spine": (10, 0, 16), "spine.001": (8, 0, 13), "spine.002": (6, 0, 10), "spine.005": (-8, 0, -24),
        "upper_arm.R": (-48, -26, 20), "forearm.R": (-12, 0, 0), "hand.R": (24, 0, 0),
        "upper_arm.L": (8, -12, -6), "forearm.L": (-26, 0, 0),
        "thigh.L": (-22, 0, 0), "shin.L": (30, 0, 0), "foot.L": (-8, 0, 0),
        "thigh.R": (14, 0, 0), "shin.R": (16, 0, 0), "foot.R": (-18, 0, 0),
        "loincloth_front": (-14, 5, 0), "loincloth_back": (11, -5, 0),
        "cape_upper": (15, 5, 0), "cape_lower": (17, 6, 0),
    }
    chop_recover = {
        "spine": (6, 0, 6), "spine.001": (5, 0, 4), "spine.002": (4, 0, 4), "spine.005": (-6, 0, -8),
        "upper_arm.R": (-42, 0, 8), "forearm.R": (-30, 0, 0), "hand.R": (12, 0, 0),
        "upper_arm.L": (-10, -12, 2), "forearm.L": (-32, 0, 0),
        "thigh.L": (-18, 0, 0), "shin.L": (25, 0, 0), "foot.L": (-7, 0, 0),
        "thigh.R": (12, 0, 0), "shin.R": (15, 0, 0), "foot.R": (-16, 0, 0),
        "loincloth_front": (-10, 1, 0), "loincloth_back": (8, -1, 0),
        "cape_upper": (9, 1, 0), "cape_lower": (11, 2, 0),
    }
    chop_action = _build_layered_tool_action(
        rig_obj,
        base_pose,
        "Chop",
        22,
        [
            (1, chop_ready, (0.0, 0.0, -0.015)),
            (4, chop_anticipation, (0.0, 0.02, 0.005)),
            (8, chop_windup, (0.0, 0.045, 0.02)),
            (12, chop_impact, (0.0, -0.06, -0.055)),
            (16, chop_follow, (0.0, -0.045, -0.035)),
            (19, chop_recover, (0.0, -0.02, -0.02)),
            (22, chop_ready, (0.0, 0.0, -0.015)),
        ],
    )

    # 2. Mine (1..25 = 0.80s at 30 fps) — smooth looping TWO-HANDED overhead pickaxe strike.
    # Squared athletic stance facing forward (-Y); right arm adducts gently inward (-Y) so
    # both hands comfortably grip the Pickaxe haft near the centerline throughout the full loop.
    mine_ready = {
        "spine": (6, 0, 0), "spine.001": (4, 0, 0), "spine.002": (2, 0, 0), "spine.005": (-8, 0, 0),
        "shoulder.R": (0, -4, 14), "shoulder.L": (0, 4, -14),
        "upper_arm.R": (-64, -22, 6), "forearm.R": (-38, 0, 0), "hand.R": (10, 0, 0),
        "thigh.L": (-16, 0, 0), "shin.L": (22, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (8, 0, 0), "shin.R": (14, 0, 0), "foot.R": (-14, 0, 0),
        "loincloth_front": (-8, 0, 0), "loincloth_back": (6, 0, 0),
        "cape_upper": (7, 0, 0), "cape_lower": (9, 0, 0),
    }
    mine_lift = {
        "spine": (0, 0, -2), "spine.001": (-1, 0, -1), "spine.002": (-1, 0, -1), "spine.005": (0, 0, 2),
        "shoulder.R": (0, -12, 16), "shoulder.L": (0, 12, -16),
        "upper_arm.R": (-112, -18, 4), "forearm.R": (-28, 0, 0), "hand.R": (-10, 0, 0),
        "thigh.L": (-12, 0, 0), "shin.L": (16, 0, 0), "foot.L": (-4, 0, 0),
        "thigh.R": (10, 0, 0), "shin.R": (12, 0, 0), "foot.R": (-14, 0, 0),
        "loincloth_front": (-12, 0, 0), "loincloth_back": (10, 0, 0),
        "cape_upper": (12, 0, 0), "cape_lower": (14, 0, 0),
    }
    mine_apex = {
        "spine": (-6, 0, -2), "spine.001": (-4, 0, -2), "spine.002": (-3, 0, -1), "spine.005": (6, 0, 3),
        "shoulder.R": (0, -18, 16), "shoulder.L": (0, 18, -16),
        "upper_arm.R": (-158, -16, 2), "forearm.R": (-18, 0, 0), "hand.R": (-24, 0, 0),
        "thigh.L": (-10, 0, 0), "shin.L": (14, 0, 0), "foot.L": (-4, 0, 0),
        "thigh.R": (12, 0, 0), "shin.R": (12, 0, 0), "foot.R": (-16, 0, 0),
        "loincloth_front": (-16, 0, 0), "loincloth_back": (13, 0, 0),
        "cape_upper": (16, 0, 0), "cape_lower": (19, 0, 0),
    }
    mine_impact = {
        "spine": (16, 0, 2), "spine.001": (12, 0, 1), "spine.002": (9, 0, 1), "spine.005": (-18, 0, -2),
        "shoulder.R": (0, 4, 18), "shoulder.L": (0, -4, -18),
        "upper_arm.R": (-76, -24, 6), "forearm.R": (-14, 0, 0), "hand.R": (36, 0, 0),
        "thigh.L": (-26, 0, 0), "shin.L": (34, 0, 0), "foot.L": (-8, 0, 0),
        "thigh.R": (14, 0, 0), "shin.R": (20, 0, 0), "foot.R": (-20, 0, 0),
        "loincloth_front": (-20, 0, 0), "loincloth_back": (18, 0, 0),
        "cape_upper": (22, 0, 0), "cape_lower": (24, 0, 0),
    }
    mine_recoil = {
        "spine": (11, 0, 1), "spine.001": (8, 0, 1), "spine.002": (6, 0, 1), "spine.005": (-14, 0, -1),
        "shoulder.R": (0, 0, 16), "shoulder.L": (0, 0, -16),
        "upper_arm.R": (-66, -22, 6), "forearm.R": (-24, 0, 0), "hand.R": (24, 0, 0),
        "thigh.L": (-22, 0, 0), "shin.L": (28, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (12, 0, 0), "shin.R": (18, 0, 0), "foot.R": (-18, 0, 0),
        "loincloth_front": (-14, 0, 0), "loincloth_back": (12, 0, 0),
        "cape_upper": (15, 0, 0), "cape_lower": (17, 0, 0),
    }
    mine_recover = {
        "spine": (8, 0, 0), "spine.001": (6, 0, 0), "spine.002": (4, 0, 0), "spine.005": (-10, 0, 0),
        "shoulder.R": (0, -2, 15), "shoulder.L": (0, 2, -15),
        "upper_arm.R": (-64, -22, 6), "forearm.R": (-32, 0, 0), "hand.R": (14, 0, 0),
        "thigh.L": (-18, 0, 0), "shin.L": (24, 0, 0), "foot.L": (-6, 0, 0),
        "thigh.R": (10, 0, 0), "shin.R": (16, 0, 0), "foot.R": (-16, 0, 0),
        "loincloth_front": (-10, 0, 0), "loincloth_back": (8, 0, 0),
        "cape_upper": (10, 0, 0), "cape_lower": (12, 0, 0),
    }
    mine_action = _build_layered_tool_action(
        rig_obj,
        base_pose,
        "Mine",
        25,
        [
            (1, mine_ready, (0.0, 0.0, -0.02)),
            (5, mine_lift, (0.0, 0.02, 0.01)),
            (10, mine_apex, (0.0, 0.05, 0.03)),
            (15, mine_impact, (0.0, -0.065, -0.065)),
            (18, mine_recoil, (0.0, -0.035, -0.04)),
            (22, mine_recover, (0.0, -0.015, -0.025)),
            (25, mine_ready, (0.0, 0.0, -0.02)),
        ],
    )
    solve_two_handed_mine_ik(rig_obj, mine_action, 25, left_grip_in_hand_r)

    rig_obj.animation_data.action = None
    return chop_action, mine_action


def render_previews(
    hero_obj: bpy.types.Object,
    rig_obj: bpy.types.Object,
    hatchet_obj: bpy.types.Object,
    pickaxe_obj: bpy.types.Object,
    chop_action: bpy.types.Action,
    mine_action: bpy.types.Action,
    out_dir: Path,
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    if hasattr(scene.render.image_settings, "media_type"):
        scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.world = scene.world or bpy.data.worlds.new("PreviewWorld")
    if scene.world:
        scene.world.color = (0.94, 0.90, 0.82)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def shoot(filename: str, direction: tuple[float, float, float], target_z: float = 0.9, dist: float = 3.2):
        center = mathutils.Vector((0.0, -0.04, target_z))
        d = mathutils.Vector(direction).normalized()
        cam_obj.location = center + d * dist
        cam_obj.rotation_euler = (center - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = str(out_dir / filename)
        bpy.ops.render.render(write_still=True)

    # Save cloth NLA state.
    cloth_actions = {
        "Idle": bpy.data.actions.get("Idle"),
        "Run": bpy.data.actions.get("Run"),
    }
    orig_nla_mute = [(t, t.mute) for t in rig_obj.animation_data.nla_tracks]
    for t in rig_obj.animation_data.nla_tracks:
        t.mute = True

    # 1. Rest pose (hide tools so silhouette stays clear)
    hatchet_obj.hide_render = True
    pickaxe_obj.hide_render = True
    rig_obj.data.pose_position = "REST"
    bpy.context.view_layer.update()
    shoot("rest_front.png", (0.0, -1.0, 0.12))
    shoot("rest_side.png", (1.0, 0.0, 0.10))

    # 2. Helper to load base action from a reference GLB onto a temporary copy of Character_RIG
    def pose_with_glb_action(
        glb_path: Path,
        cloth_action_name: str | None,
        frame_norm: float,
        show_meshes: tuple[str, ...] = (),
        shot_prefix: str = "",
        angles: tuple[tuple[str, tuple[float, float, float]], ...] = (("front", (0.0, -1.0, 0.12)),),
        include_gear: bool = False,
    ):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        imported = [o for o in bpy.data.objects if o not in before]
        ref_rig = next((o for o in imported if o.type == "ARMATURE"), None)
        if ref_rig is None or not ref_rig.animation_data or not ref_rig.animation_data.action:
            for o in imported:
                bpy.data.objects.remove(o, do_unlink=True)
            return

        ref_act = ref_rig.animation_data.action
        f0, f1 = ref_act.frame_range
        f_eval = f0 + (f1 - f0) * frame_norm
        scene.frame_set(int(round(f_eval)))
        bpy.context.view_layer.update()

        rig_obj.data.pose_position = "POSE"
        rig_obj.animation_data.action = None
        for pb in rig_obj.pose.bones:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
            pb.scale = (1, 1, 1)

        # Copy local pose transforms from ref_rig to rig_obj.
        for pb in rig_obj.pose.bones:
            src_pb = ref_rig.pose.bones.get(pb.name)
            if src_pb is not None:
                pb.rotation_mode = src_pb.rotation_mode
                if src_pb.rotation_mode == "QUATERNION":
                    pb.rotation_quaternion = src_pb.rotation_quaternion.copy()
                else:
                    pb.rotation_euler = src_pb.rotation_euler.copy()
                pb.location = src_pb.location.copy()
                pb.scale = src_pb.scale.copy()

        # Overlay cloth bone pose from our authored Idle / Run action.
        if cloth_action_name and cloth_actions.get(cloth_action_name):
            c_act = cloth_actions[cloth_action_name]
            cf0, cf1 = 1.0, (69.0 if cloth_action_name == "Idle" else 20.0)
            c_frame = cf0 + (cf1 - cf0) * frame_norm
            temp_rig = rig_obj.copy()
            temp_rig.data = rig_obj.data
            scene.collection.objects.link(temp_rig)
            temp_rig.animation_data_clear()
            temp_rig.animation_data_create()
            temp_rig.animation_data.action = c_act
            scene.frame_set(int(round(c_frame)))
            bpy.context.view_layer.update()
            for bn in CLOTH_ANIM_BONES:
                dst = rig_obj.pose.bones[bn]
                src = temp_rig.pose.bones[bn]
                dst.rotation_mode = "QUATERNION"
                dst.rotation_quaternion = src.rotation_quaternion.copy()
            bpy.data.objects.remove(temp_rig, do_unlink=True)

        # Hide all imported meshes except requested weapon/gear previews.
        extra_imported: list[bpy.types.Object] = []
        if include_gear:
            b2 = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(COMBINED_GEAR_GLB))
            extra_imported = [o for o in bpy.data.objects if o not in b2]
            for o in extra_imported:
                if o.type == "MESH" and o.name in show_meshes:
                    o.parent = rig_obj
                    for mod in o.modifiers:
                        if mod.type == "ARMATURE":
                            mod.object = rig_obj
                    o.hide_render = False
                else:
                    o.hide_render = True

        for o in imported:
            if o.type == "MESH":
                if o.name in show_meshes:
                    o.parent = rig_obj
                    for mod in o.modifiers:
                        if mod.type == "ARMATURE":
                            mod.object = rig_obj
                    o.hide_render = False
                else:
                    o.hide_render = True

        bpy.context.view_layer.update()
        for label, dvec in angles:
            shoot(f"{shot_prefix}_{label}.png", dvec, target_z=0.90, dist=3.2)

        for o in [*imported, *extra_imported]:
            if o.name in bpy.data.objects:
                bpy.data.objects.remove(o, do_unlink=True)

    # Idle peaks
    pose_with_glb_action(IDLE_GLB, "Idle", 0.25, shot_prefix="idle_p1", angles=(("front", (0.0, -1.0, 0.12)), ("side", (1.0, 0.0, 0.10))))
    pose_with_glb_action(IDLE_GLB, "Idle", 0.75, shot_prefix="idle_p2", angles=(("side", (1.0, 0.0, 0.10)),))

    # Run stride phases (f=0 left forward, f=0.5 right forward)
    pose_with_glb_action(RUN_GLB, "Run", 0.0, shot_prefix="run_l", angles=(("side", (1.0, 0.0, 0.10)), ("iso", (0.75, -0.85, 0.20))))
    pose_with_glb_action(RUN_GLB, "Run", 0.5, shot_prefix="run_r", angles=(("side", (1.0, 0.0, 0.10)),))

    # Bow Draw (with Bow, Quiver, default_arrow)
    pose_with_glb_action(
        BROW_DRAW_GLB,
        None,
        0.95,
        show_meshes=("Bow", "Quiver", "default_arrow"),
        shot_prefix="bow_draw",
        angles=(("iso", (-0.85, -0.75, 0.20)), ("front", (0.0, -1.0, 0.15))),
        include_gear=True,
    )

    # Sword swing
    pose_with_glb_action(
        SWORD_GLB,
        None,
        0.45,
        show_meshes=("Sword",),
        shot_prefix="sword",
        angles=(("iso", (0.75, -0.85, 0.22)),),
    )

    # Local tool action previews (Chop with Hatchet, 2H Mine with Pickaxe)
    def render_local_action(
        act: bpy.types.Action,
        shots: list[tuple[str, int, tuple[float, float, float], float]],
        show_hatchet: bool,
        show_pickaxe: bool,
    ) -> None:
        hatchet_obj.hide_render = not show_hatchet
        pickaxe_obj.hide_render = not show_pickaxe
        rig_obj.data.pose_position = "POSE"
        rig_obj.animation_data.action = act
        for filename, frame, dvec, dist in shots:
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            shoot(filename, dvec, target_z=0.95, dist=dist)
        rig_obj.animation_data.action = None
        hatchet_obj.hide_render = True
        pickaxe_obj.hide_render = True

    render_local_action(
        chop_action,
        [
            ("chop_windup_iso.png", 8, (-0.85, -0.95, 0.28), 3.3),
            ("chop_impact_iso.png", 12, (-0.85, -0.95, 0.22), 3.3),
        ],
        show_hatchet=True,
        show_pickaxe=False,
    )
    render_local_action(
        mine_action,
        [
            ("mine_ready_iso.png", 1, (-0.85, -0.95, 0.24), 3.4),
            ("mine_apex_iso.png", 10, (-0.85, -0.95, 0.28), 3.6),
            ("mine_apex_side.png", 10, (1.0, -0.15, 0.20), 3.6),
            ("mine_impact_iso.png", 15, (-0.85, -0.95, 0.22), 3.4),
            ("mine_impact_side.png", 15, (1.0, -0.15, 0.14), 3.4),
        ],
        show_hatchet=False,
        show_pickaxe=True,
    )

    # Cleanup camera & restore NLA
    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)
    rig_obj.animation_data.action = None
    for t, muted in orig_nla_mute:
        t.mute = muted
    reset_cloth_pose(rig_obj)
    rig_obj.data.pose_position = "REST"
    bpy.context.view_layer.update()
    print(f"[PREVIEWS] Rendered verification images to {out_dir}")


def export_source_glb(
    hero_obj: bpy.types.Object, rig_obj: bpy.types.Object, out_path: Path
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rig_obj.data.pose_position = "POSE"
    rig_obj.animation_data.action = None
    for t in rig_obj.animation_data.nla_tracks:
        t.mute = False

    bpy.ops.object.select_all(action="DESELECT")
    rig_obj.hide_viewport = False
    rig_obj.hide_render = False
    rig_obj.hide_set(False)
    hero_obj.hide_viewport = False
    hero_obj.hide_render = False
    hero_obj.hide_set(False)
    rig_obj.select_set(True)
    hero_obj.select_set(True)
    bpy.context.view_layer.objects.active = rig_obj

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    kwargs = {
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
    filtered = {k: v for k, v in kwargs.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**filtered)
    print(f"[EXPORTED] {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")


def export_greek_tools_and_anims(
    rig_obj: bpy.types.Object,
    hatchet_obj: bpy.types.Object,
    pickaxe_obj: bpy.types.Object,
    chop_action: bpy.types.Action,
    mine_action: bpy.types.Action,
) -> None:
    """Export GreekHeroicTools.glb (REST), GreekHeroicChop.glb, and GreekHeroicMine.glb."""
    SRC_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())

    def filter_kwargs(kwargs: dict[str, object]) -> dict[str, object]:
        return {k: v for k, v in kwargs.items() if k in valid_props}

    # 1. Tools in REST pose (no animations)
    rig_obj.data.pose_position = "REST"
    rig_obj.animation_data.action = None
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (rig_obj, hatchet_obj, pickaxe_obj):
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig_obj
    bpy.ops.export_scene.gltf(
        **filter_kwargs(
            {
                "filepath": str(EXPORT_TOOLS_GLB),
                "export_format": "GLB",
                "use_selection": True,
                "export_animations": False,
                "export_skins": True,
                "export_def_bones": True,
                "export_yup": True,
                "export_apply": False,
            }
        )
    )
    print(f"[EXPORTED] {EXPORT_TOOLS_GLB} ({EXPORT_TOOLS_GLB.stat().st_size / 1024:.1f} KB)")

    # 2. Chop and Mine animations via isolated temporary NLA tracks at 30 fps (fps_base=1.0)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0
    rig_obj.data.pose_position = "POSE"
    orig_nla_mute = [(t, t.mute) for t in rig_obj.animation_data.nla_tracks]
    for t in rig_obj.animation_data.nla_tracks:
        t.mute = True

    for clip_name, act, frame_end, out_path in (
        ("Chop", chop_action, 22, EXPORT_CHOP_GLB),
        ("Mine", mine_action, 25, EXPORT_MINE_GLB),
    ):
        rig_obj.animation_data.action = None
        temp_track = rig_obj.animation_data.nla_tracks.new()
        temp_track.name = clip_name
        strip = temp_track.strips.new(clip_name, 1, act)
        strip.action_frame_start = 1.0
        strip.action_frame_end = float(frame_end)
        temp_track.mute = False

        bpy.context.scene.frame_start = 1
        bpy.context.scene.frame_end = frame_end
        bpy.context.scene.frame_set(1)
        bpy.context.view_layer.update()

        bpy.ops.object.select_all(action="DESELECT")
        rig_obj.select_set(True)
        bpy.context.view_layer.objects.active = rig_obj
        bpy.ops.export_scene.gltf(
            **filter_kwargs(
                {
                    "filepath": str(out_path),
                    "export_format": "GLB",
                    "use_selection": True,
                    "export_animations": True,
                    "export_animation_mode": "NLA_TRACKS",
                    "export_nla_strips": True,
                    "export_frame_range": True,
                    "export_anim_slide_to_zero": True,
                    "export_skins": True,
                    "export_def_bones": True,
                    "export_yup": True,
                    "export_apply": False,
                }
            )
        )
        rig_obj.animation_data.nla_tracks.remove(temp_track)
        print(f"[EXPORTED] {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")

    for t, was_muted in orig_nla_mute:
        t.mute = was_muted


def main() -> None:
    args = parse_args()
    hero_obj = find_hero_object()
    hero_obj = restore_unposed_hero(hero_obj)

    rig_obj, ref_objs = import_reference_rig()
    conform_hero_to_character_rig(hero_obj, rig_obj)

    # Remove Brow_Draw's reference meshes before binding/saving.
    for obj in ref_objs:
        if obj.name in bpy.data.objects:
            bpy.data.objects.remove(obj, do_unlink=True)

    cloth_verts = classify_and_split_loincloth_material(hero_obj)
    bind_to_character_rig_with_extra_bones(hero_obj, rig_obj, cloth_verts)
    author_cloth_animations(rig_obj)

    # Build Greek-styled Hatchet & 2H Pickaxe, then author smooth Chop & 2H Mine actions.
    hatchet_obj, pickaxe_obj, left_grip_in_hand_r = build_greek_tools(rig_obj)
    rest_base_pose = sample_rest_base_pose(rig_obj)
    chop_action, mine_action = author_chop_and_mine_actions(
        rig_obj, rest_base_pose, left_grip_in_hand_r
    )

    if args.render_preview:
        render_previews(
            hero_obj,
            rig_obj,
            hatchet_obj,
            pickaxe_obj,
            chop_action,
            mine_action,
            args.render_preview.resolve(),
        )

    export_source_glb(hero_obj, rig_obj, args.export_glb.resolve())
    export_greek_tools_and_anims(
        rig_obj, hatchet_obj, pickaxe_obj, chop_action, mine_action
    )

    rig_obj.animation_data.action = None
    reset_cloth_pose(rig_obj)
    rig_obj.data.pose_position = "REST"
    bpy.context.scene.frame_set(1)

    target_blend = str(args.output.resolve()) if args.output else bpy.data.filepath
    if not target_blend:
        raise RuntimeError("No output .blend path specified and current file has no filepath.")
    bpy.ops.wm.save_as_mainfile(filepath=target_blend, compress=True)
    print(f"[SAVED] {target_blend}")


if __name__ == "__main__":
    main()
