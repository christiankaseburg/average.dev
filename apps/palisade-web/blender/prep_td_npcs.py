"""Combines Meshy rig, run, and animation GLBs into canonical staging NPC GLBs.

Outputs to apps/palisade-web/assets/staging/npcs/<npc_id>.glb:
  - npc_peasant_militia     (1.62m): Idle, Run, Attack_1, Death
  - npc_footman             (1.74m): Idle, Run, Attack_1, Death
  - npc_crossbowman         (1.70m): Idle, Run, Attack_1, Death
  - npc_tower_shield_bearer (1.85m): Idle, Run, Attack_1, Death
  - npc_berserker           (1.78m): Idle, Run, Attack_1, Special_Attack, Death
  - npc_battle_mage         (1.72m): Idle, Run, Attack_1, Special_Attack, Death
  - npc_executioner         (2.25m): Idle, Run, Attack_1, Special_Attack, Death

Usage:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/prep_td_npcs.py
"""

from __future__ import annotations

from pathlib import Path
import sys

import bpy  # type: ignore[import-not-found]
from mathutils import Vector  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/npcs"
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/npcs"

NPC_SPECS: list[dict] = [
    {
        "id": "npc_peasant_militia",
        "height": 1.62,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Thrust_Slash",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_footman",
        "height": 1.74,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Right_Hand_Sword_Slash",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_crossbowman",
        "height": 1.70,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Draw_and_Shoot_from_Back",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_tower_shield_bearer",
        "height": 1.85,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Thrust_Slash",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_berserker",
        "height": 1.78,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Double_Combo_Attack",
            "Special_Attack": "Axe_Spin_Attack",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_battle_mage",
        "height": 1.72,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "mage_soell_cast",
            "Special_Attack": "Charged_Spell_Cast",
            "Death": "Dead",
        },
    },
    {
        "id": "npc_executioner",
        "height": 2.25,
        "clips": {
            "Idle": "Idle",
            "Run": "Armature|running|baselayer",
            "Attack_1": "Attack",
            "Special_Attack": "Charged_Slash",
            "Death": "Dead",
        },
    },
]


def remove_helper_icospheres() -> None:
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.name.lower().startswith("icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)


def enforce_flat_matte_materials(mesh_objs: list[bpy.types.Object]) -> None:
    for obj in mesh_objs:
        if obj.type != "MESH" or not obj.data:
            continue
        for poly in obj.data.polygons:
            poly.use_smooth = False
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes:
                continue
            bsdf = next(
                (n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"),
                None,
            )
            if not bsdf:
                continue
            rough_in = bsdf.inputs.get("Roughness")
            if rough_in is not None and not rough_in.is_linked:
                rough_in.default_value = max(float(rough_in.default_value), 0.82)
            elif rough_in is not None and rough_in.is_linked:
                # Disconnect metallic-roughness or clamp roughness via Math MAX
                tree = mat.node_tree
                link = rough_in.links[0]
                src = link.from_socket
                tree.links.remove(link)
                math_node = tree.nodes.new("ShaderNodeMath")
                math_node.operation = "MAXIMUM"
                math_node.inputs[1].default_value = 0.80
                tree.links.new(src, math_node.inputs[0])
                tree.links.new(math_node.outputs[0], rough_in)


def import_actions_from_glb(glb_path: Path) -> dict[str, bpy.types.Action]:
    existing_objs = set(bpy.data.objects)
    existing_acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    new_objs = [o for o in bpy.data.objects if o not in existing_objs]
    new_acts = [a for a in bpy.data.actions if a not in existing_acts]

    captured: dict[str, bpy.types.Action] = {}
    for act in new_acts:
        act.use_fake_user = True
        captured[act.name] = act

    for obj in new_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    return captured


def find_matching_action(
    available: dict[str, bpy.types.Action],
    target_name: str,
) -> bpy.types.Action | None:
    if target_name in available:
        return available[target_name]
    low = target_name.lower()
    for name, act in available.items():
        if low in name.lower() or name.lower().endswith(f"|{low}"):
            return act
    return None


def add_nla_clip(
    arm_obj: bpy.types.Object,
    clip_name: str,
    action: bpy.types.Action,
) -> None:
    ad = arm_obj.animation_data_create()
    cloned = action.copy()
    cloned.name = f"{arm_obj.name}_{clip_name}"
    cloned.use_fake_user = True

    track = ad.nla_tracks.new()
    track.name = clip_name
    start_frame = int(round(cloned.frame_range[0])) if cloned.frame_range else 0
    strip = track.strips.new(clip_name, max(1, start_frame), cloned)
    strip.name = clip_name
    if hasattr(strip, "action_slot") and hasattr(cloned, "slots") and len(cloned.slots) > 0:
        strip.action_slot = cloned.slots[0]
    track.mute = True


def build_npc(spec: dict) -> None:
    npc_id = spec["id"]
    rig_path = DEV_DIR / f"{npc_id}_rig.glb"
    run_path = DEV_DIR / f"{npc_id}_run.glb"
    anims_path = DEV_DIR / f"{npc_id}_anims.glb"
    out_glb = STAGING_DIR / f"{npc_id}.glb"

    for p in (rig_path, run_path, anims_path):
        if not p.exists():
            raise FileNotFoundError(f"Missing required GLB: {p}")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(rig_path))
    remove_helper_icospheres()

    arms = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not arms or not meshes:
        raise RuntimeError(f"Missing armature or mesh in {rig_path}")

    arm_obj = arms[0]
    arm_obj.name = f"Armature_{npc_id}"

    # Clear any default clip0 action on rig
    if arm_obj.animation_data:
        arm_obj.animation_data.action = None
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)

    # Remove actions brought in by rig GLB so only run/anims actions are searched
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a, do_unlink=True)

    run_actions = import_actions_from_glb(run_path)
    anim_actions = import_actions_from_glb(anims_path)
    all_actions: dict[str, bpy.types.Action] = {**anim_actions, **run_actions}

    # Check rest bounds and log
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    min_z = min(v.z for v in pts)
    max_z = max(v.z for v in pts)
    height = max_z - min_z
    print(f"[{npc_id}] raw height={height:.3f}m (z=[{min_z:.3f}, {max_z:.3f}]), avail={list(all_actions.keys())}")

    enforce_flat_matte_materials(meshes)

    missing_clips: list[str] = []
    for canonical_name, source_name in spec["clips"].items():
        act = find_matching_action(all_actions, source_name)
        if act is None:
            missing_clips.append(f"{canonical_name}<-{source_name}")
            continue
        add_nla_clip(arm_obj, canonical_name, act)

    if missing_clips:
        raise RuntimeError(f"[{npc_id}] Missing animation clips: {missing_clips} in {list(all_actions.keys())}")

    # Normalize Meshy 0.01 armature scale (FBX cm->m) to (1,1,1) meters so glTF bounds match world size
    arm_scale = tuple(arm_obj.scale)
    if any(abs(s - 1.0) > 1e-4 for s in arm_scale):
        sx, sy, sz = arm_scale
        bpy.ops.object.select_all(action="DESELECT")
        arm_obj.select_set(True)
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        # Rescale pose bone location keyframes to match applied armature scale
        avg_s = (sx + sy + sz) / 3.0
        for track in arm_obj.animation_data.nla_tracks:
            for strip in track.strips:
                act = strip.action
                if not act:
                    continue
                fcurves = []
                if hasattr(act, "fcurves"):
                    fcurves = list(act.fcurves)
                elif hasattr(act, "layers"):
                    fcurves = [
                        fc
                        for layer in act.layers
                        for st in layer.strips
                        for cb in getattr(st, "channelbags", [])
                        for fc in cb.fcurves
                    ]
                for fc in fcurves:
                    if fc.data_path.endswith(".location"):
                        for kp in fc.keyframe_points:
                            kp.co[1] *= avg_s
                            kp.handle_left[1] *= avg_s
                            kp.handle_right[1] *= avg_s
                        fc.update()

    # Ensure pose is clean rest before export
    arm_obj.animation_data.action = None
    for pb in arm_obj.pose.bones:
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)

    arm_obj.data.pose_position = "POSE"
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()

    # Export
    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    kwargs = {
        "filepath": str(out_glb),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": True,
        "export_animation_mode": "NLA_TRACKS",
        "export_nla_strips": True,
        "export_anim_slide_to_zero": True,
        "export_skins": True,
        "export_def_bones": False,
        "export_force_sampling": True,
        "export_optimize_animation_size": True,
        "export_yup": True,
        "export_apply": False,
        "export_cameras": False,
        "export_lights": False,
    }
    bpy.ops.export_scene.gltf(**{k: v for k, v in kwargs.items() if k in valid_props})

    tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in m.data.polygons)
        for m in meshes
    )
    clips = [t.name for t in arm_obj.animation_data.nla_tracks]
    print(f"[DONE] {out_glb.name} | tris={tris} | clips={clips} | bytes={out_glb.stat().st_size}")


def main() -> None:
    for spec in NPC_SPECS:
        build_npc(spec)
    print(f"[ALL DONE] Prepped {len(NPC_SPECS)} TD NPC GLBs into {STAGING_DIR}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
