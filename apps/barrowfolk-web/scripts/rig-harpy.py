"""Idempotent headless Blender rigging & animation script for HarpyCreep.

Usage:
  blender --background assets/staging/barrowfolk/npcs/HarpyCreep.blend \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/rig-harpy.py \
    -- --render-preview /tmp/harpy_previews

What it does:
  1. Removes any prior Harpy_RIG, armature modifiers, vertex groups, actions,
     and NLA tracks so repeated runs are clean and reproducible.
  2. Ensures the mesh is centered at X=0, Y=0 with talons grounded at Z=0,
     facing Blender -Y (Three.js +Z).
  3. Builds a symmetric winged humanoid armature (`Harpy_RIG`) tailored to the
     measured 1.80m Harpy silhouette (pelvis/spine/chest/neck/head, 3-segment
     wings `wing_inner/mid/tip.L/R`, and talon legs `thigh/shin/foot.L/R`).
  4. Binds the mesh via `ARMATURE_AUTO`, isolates wing vs. leg weights to
     prevent cross-bleed on hanging feathers, fills any unweighted vertices via
     nearest bone segment, and normalizes all vertex weights.
  5. Authors 5 actions at 30 fps matching `NPC_REGISTRY.harpy_creep.animations`:
       - Idle   (frames 1..61, looping 2.0s)
       - Walk   (frames 1..31, looping 1.0s)
       - Attack (frames 1..27, one-shot 0.9s)
       - Hurt   (frames 1..17, one-shot 0.53s)
       - Death  (frames 1..37, one-shot 1.2s)
     Each action is pushed onto its own named NLA track for multi-clip glTF export.
  6. Saves the rigged `.blend` back in place (or to `--output`).
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

RIG_NAME = "Harpy_RIG"
MESH_NAME = "HarpyCreep"
FPS = 30


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Rig and animate HarpyCreep.blend")
    parser.add_argument("--output", type=Path, default=None, help="Output .blend path (defaults to current file)")
    parser.add_argument("--render-preview", type=Path, default=None, help="Directory to render animation keyframe PNGs")
    return parser.parse_args(argv)


def cleanup_previous_rig(mesh_obj: bpy.types.Object) -> None:
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    if mesh_obj.parent is not None:
        mat = mesh_obj.matrix_world.copy()
        mesh_obj.parent = None
        mesh_obj.matrix_world = mat

    for mod in list(mesh_obj.modifiers):
        if mod.type == "ARMATURE":
            mesh_obj.modifiers.remove(mod)

    mesh_obj.vertex_groups.clear()

    for obj in list(bpy.data.objects):
        if obj.type == "ARMATURE" and (obj.name == RIG_NAME or obj.name.startswith(RIG_NAME)):
            bpy.data.objects.remove(obj, do_unlink=True)

    for arm in list(bpy.data.armatures):
        if arm.users == 0:
            bpy.data.armatures.remove(arm)

    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)


def ensure_centered_and_grounded(mesh_obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    verts = [mesh_obj.matrix_world @ v.co for v in mesh_obj.data.vertices]
    min_x, max_x = min(v.x for v in verts), max(v.x for v in verts)
    min_y, max_y = min(v.y for v in verts), max(v.y for v in verts)
    min_z = min(v.z for v in verts)
    cx = 0.5 * (min_x + max_x)
    cy = 0.5 * (min_y + max_y)

    if abs(cx) > 0.02 or abs(cy) > 0.02 or abs(min_z) > 0.005:
        for v in mesh_obj.data.vertices:
            v.co.x -= cx
            v.co.y -= cy
            v.co.z -= min_z
        mesh_obj.data.update()
        print(f"[CENTERED] shifted mesh by ({-cx:+.3f}, {-cy:+.3f}, {-min_z:+.3f}) m")
    else:
        print(f"[CENTERED] mesh already centered (cx={cx:+.3f}, cy={cy:+.3f}, min_z={min_z:+.3f})")

    new_verts = [v.co for v in mesh_obj.data.vertices]
    print(
        f"[BOUNDS] X=[{min(v.x for v in new_verts):+.3f}, {max(v.x for v in new_verts):+.3f}] "
        f"Y=[{min(v.y for v in new_verts):+.3f}, {max(v.y for v in new_verts):+.3f}] "
        f"Z=[{min(v.z for v in new_verts):+.3f}, {max(v.z for v in new_verts):+.3f}]"
    )


def build_armature() -> bpy.types.Object:
    arm_data = bpy.data.armatures.new(RIG_NAME)
    arm_obj = bpy.data.objects.new(RIG_NAME, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    arm_obj.show_in_front = True

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(
        name: str,
        head: tuple[float, float, float],
        tail: tuple[float, float, float],
        parent: str | None = None,
        connected: bool = False,
        deform: bool = True,
    ):
        bone = eb.new(name)
        bone.head = mathutils.Vector(head)
        bone.tail = mathutils.Vector(tail)
        bone.use_deform = deform
        if parent:
            bone.parent = eb[parent]
            bone.use_connect = connected
        return bone

    # Core spine chain (facing Blender -Y, +Z up)
    add_bone("pelvis", (0.0, 0.01, 0.86), (0.0, 0.01, 1.02))
    add_bone("spine", (0.0, 0.01, 1.02), (0.0, 0.01, 1.18), parent="pelvis", connected=True)
    add_bone("chest", (0.0, 0.01, 1.18), (0.0, 0.02, 1.40), parent="spine", connected=True)
    add_bone("neck", (0.0, 0.02, 1.40), (0.0, 0.01, 1.50), parent="chest", connected=True)
    add_bone("head", (0.0, 0.01, 1.50), (0.0, -0.02, 1.78), parent="neck", connected=True)

    # Wings (Left = +X, Right = -X)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"wing_inner.{side}",
            (sx * 0.14, 0.04, 1.36),
            (sx * 0.42, 0.05, 1.42),
            parent="chest",
            connected=False,
        )
        add_bone(
            f"wing_mid.{side}",
            (sx * 0.42, 0.05, 1.42),
            (sx * 0.70, 0.07, 1.44),
            parent=f"wing_inner.{side}",
            connected=True,
        )
        add_bone(
            f"wing_tip.{side}",
            (sx * 0.70, 0.07, 1.44),
            (sx * 0.96, 0.09, 1.28),
            parent=f"wing_mid.{side}",
            connected=True,
        )

    # Legs & talons
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"thigh.{side}",
            (sx * 0.13, 0.01, 0.86),
            (sx * 0.14, -0.02, 0.52),
            parent="pelvis",
            connected=False,
        )
        add_bone(
            f"shin.{side}",
            (sx * 0.14, -0.02, 0.52),
            (sx * 0.16, 0.03, 0.20),
            parent=f"thigh.{side}",
            connected=True,
        )
        add_bone(
            f"foot.{side}",
            (sx * 0.16, 0.03, 0.20),
            (sx * 0.17, -0.15, 0.03),
            parent=f"shin.{side}",
            connected=True,
        )

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def point_to_segment_dist(
    p: mathutils.Vector, a: mathutils.Vector, b: mathutils.Vector
) -> float:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-8:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / len_sq))
    proj = a + ab * t
    return (p - proj).length


def bind_and_clean_weights(
    mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object
) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    mesh_data = mesh_obj.data
    bone_segments = {
        b.name: (arm_obj.matrix_world @ b.head_local, arm_obj.matrix_world @ b.tail_local)
        for b in arm_obj.data.bones
    }
    wing_bones = (
        "wing_inner.L", "wing_mid.L", "wing_tip.L",
        "wing_inner.R", "wing_mid.R", "wing_tip.R",
    )
    leg_bones = ("thigh.L", "shin.L", "foot.L", "thigh.R", "shin.R", "foot.R")
    all_bone_names = list(bone_segments.keys())

    def get_or_create_group(name: str):
        vg = mesh_obj.vertex_groups.get(name)
        if vg is None:
            vg = mesh_obj.vertex_groups.new(name=name)
        return vg

    fallback_count = 0
    wing_cleaned = 0
    leg_cleaned = 0

    for v in mesh_data.vertices:
        world_co = mesh_obj.matrix_world @ v.co
        idx = v.index

        # Isolate hanging wing feathers from leg/pelvis bones.
        if abs(world_co.x) > 0.26 and world_co.z > 0.78:
            for bn in (*leg_bones, "pelvis"):
                vg = mesh_obj.vertex_groups.get(bn)
                if vg is not None:
                    vg.remove([idx])
            # Also prevent left/right wing cross-bleed.
            opp_side = "R" if world_co.x > 0 else "L"
            for seg in ("wing_inner", "wing_mid", "wing_tip"):
                vg = mesh_obj.vertex_groups.get(f"{seg}.{opp_side}")
                if vg is not None:
                    vg.remove([idx])
            wing_cleaned += 1

        # Isolate legs and pelvis from wing bones.
        if abs(world_co.x) < 0.25 and world_co.z < 0.92:
            for bn in wing_bones:
                vg = mesh_obj.vertex_groups.get(bn)
                if vg is not None:
                    vg.remove([idx])
            leg_cleaned += 1

        # Keep head hair/crest free of wing pull.
        if world_co.z > 1.54 and abs(world_co.x) < 0.20:
            for bn in wing_bones:
                vg = mesh_obj.vertex_groups.get(bn)
                if vg is not None:
                    vg.remove([idx])

        remaining = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
        total = sum(w for _, w in remaining)
        if total <= 1e-5:
            best_name = min(
                all_bone_names,
                key=lambda bn: point_to_segment_dist(world_co, *bone_segments[bn]),
            )
            get_or_create_group(best_name).add([idx], 1.0, "REPLACE")
            fallback_count += 1
        elif abs(total - 1.0) > 1e-4:
            for g_idx, w in remaining:
                mesh_obj.vertex_groups[g_idx].add([idx], w / total, "REPLACE")

    print(
        f"[WEIGHTS] wing verts isolated: {wing_cleaned} | "
        f"leg verts isolated: {leg_cleaned} | "
        f"fallback nearest-bone verts: {fallback_count}"
    )


def world_euler_to_bone_quat(
    arm_obj: bpy.types.Object, bone_name: str, deg_xyz: tuple[float, float, float]
) -> mathutils.Quaternion:
    """Convert a character/world-space XYZ rotation delta (degrees) to local pose quaternion.

    World axes (facing Blender -Y, +Z up):
      +X: pitches upward bones (+Z head/torso) FORWARD (-Y),
          swings downward bones (-Z legs) BACKWARD (+Y).
      -X: pitches upward bones (+Z head/torso) BACKWARD (+Y),
          swings downward bones (-Z legs) FORWARD (-Y).
      +Y: tilts left wing (+X) DOWN (-Z), tilts right wing (-X) UP (+Z).
      -Y: tilts left wing (+X) UP (+Z), tilts right wing (-X) DOWN (-Z).
      +Z: sweeps left wing (+X) BACK (+Y), sweeps right wing (-X) FORWARD (-Y).
    """
    rest_rot = arm_obj.data.bones[bone_name].matrix_local.to_3x3().normalized()
    w_rot = mathutils.Euler(
        (math.radians(deg_xyz[0]), math.radians(deg_xyz[1]), math.radians(deg_xyz[2])),
        "XYZ",
    ).to_matrix()
    local_rot = rest_rot.transposed() @ w_rot @ rest_rot
    return local_rot.to_quaternion()


def world_offset_to_bone_loc(
    arm_obj: bpy.types.Object, bone_name: str, world_xyz: tuple[float, float, float]
) -> mathutils.Vector:
    rest_rot = arm_obj.data.bones[bone_name].matrix_local.to_3x3().normalized()
    return rest_rot.transposed() @ mathutils.Vector(world_xyz)


def reset_pose(arm_obj: bpy.types.Object) -> None:
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def key_pose_frame(
    arm_obj: bpy.types.Object,
    frame: int,
    rotations_deg: dict[str, tuple[float, float, float]],
    pelvis_loc: tuple[float, float, float] = (0.0, 0.0, 0.0),
) -> None:
    bpy.context.scene.frame_set(frame)
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        deg = rotations_deg.get(pb.name, (0.0, 0.0, 0.0))
        pb.rotation_quaternion = world_euler_to_bone_quat(arm_obj, pb.name, deg)
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if pb.name == "pelvis":
            pb.location = world_offset_to_bone_loc(arm_obj, "pelvis", pelvis_loc)
            pb.keyframe_insert(data_path="location", frame=frame)


def build_action(
    arm_obj: bpy.types.Object,
    name: str,
    frame_end: int,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]], tuple[float, float, float]]],
) -> bpy.types.Action:
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()

    reset_pose(arm_obj)
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    arm_obj.animation_data.action = action

    for frame, rots, pel_loc in keyframes:
        key_pose_frame(arm_obj, frame, rots, pel_loc)

    fcurves = []
    if hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    for bag in strip.channelbags:
                        fcurves.extend(bag.fcurves)
    elif hasattr(action, "fcurves"):
        fcurves.extend(action.fcurves)

    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    nla_strip = track.strips.new(name, 1, action)
    nla_strip.action_frame_start = 1.0
    nla_strip.action_frame_end = float(frame_end)
    track.mute = False

    arm_obj.animation_data.action = None
    reset_pose(arm_obj)
    print(f"[ACTION] {name} | frames: 1..{frame_end} ({(frame_end - 1) / FPS:.2f}s) | fcurves: {len(fcurves)}")
    return action


def wing_pose(
    inner_up: float = 0.0,
    mid_up: float = 0.0,
    tip_up: float = 0.0,
    inner_back: float = 0.0,
    mid_back: float = 0.0,
    tip_back: float = 0.0,
) -> dict[str, tuple[float, float, float]]:
    """Symmetric wing helper: positive *_up raises wing tips (+Z), positive *_back sweeps back (+Y)."""
    return {
        "wing_inner.L": (0.0, -inner_up, inner_back),
        "wing_mid.L": (0.0, -mid_up, mid_back),
        "wing_tip.L": (0.0, -tip_up, tip_back),
        "wing_inner.R": (0.0, inner_up, -inner_back),
        "wing_mid.R": (0.0, mid_up, -mid_back),
        "wing_tip.R": (0.0, tip_up, -tip_back),
    }


def author_animations(arm_obj: bpy.types.Object) -> None:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 1

    # 1. Idle (61 frames = 2.0s loop) — poised stance, gentle wing breathing wave, bird-like head scan
    idle_base = {
        "spine": (4, 0, 0),
        "chest": (5, 0, 0),
        "head": (-6, 0, 0),
        **wing_pose(inner_up=-6, mid_up=-4, tip_up=-2, inner_back=12, mid_back=6),
    }
    idle_up = {
        "spine": (1, 0, 0),
        "chest": (-2, 0, 0),
        "neck": (2, 0, 4),
        "head": (-3, 0, 10),
        **wing_pose(inner_up=14, mid_up=12, tip_up=8, inner_back=16, mid_back=8),
    }
    idle_down = {
        "spine": (6, 0, 0),
        "chest": (8, 0, 0),
        "neck": (-2, 0, -5),
        "head": (-8, 0, -12),
        **wing_pose(inner_up=-18, mid_up=-10, tip_up=-4, inner_back=8, mid_back=4),
    }
    build_action(
        arm_obj,
        "Idle",
        61,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (16, idle_up, (0.0, 0.0, 0.04)),
            (32, idle_down, (0.0, 0.0, -0.02)),
            (46, {**idle_up, "head": (-4, 0, -6), "neck": (2, 0, -3)}, (0.0, 0.0, 0.03)),
            (61, idle_base, (0.0, 0.0, 0.0)),
        ],
    )

    # 2. Walk (31 frames = 1.0s loop) — predatory rushing stride with active wing beats
    walk_contact_l = {
        "pelvis": (6, -3, 6),
        "spine": (6, 2, -4),
        "chest": (8, 2, -6),
        "head": (-12, 0, 4),
        "thigh.L": (-28, 0, 0),
        "shin.L": (10, 0, 0),
        "foot.L": (-10, 0, 0),
        "thigh.R": (24, 0, 0),
        "shin.R": (22, 0, 0),
        "foot.R": (-14, 0, 0),
        **wing_pose(inner_up=26, mid_up=18, tip_up=10, inner_back=22, mid_back=10),
    }
    walk_pass_l = {
        "pelvis": (8, 2, 0),
        "spine": (8, 0, 0),
        "chest": (10, 0, 0),
        "head": (-14, 0, 0),
        "thigh.L": (-6, 0, 0),
        "shin.L": (12, 0, 0),
        "foot.L": (-6, 0, 0),
        "thigh.R": (-16, 0, 0),
        "shin.R": (36, 0, 0),
        "foot.R": (-16, 0, 0),
        **wing_pose(inner_up=-22, mid_up=-12, tip_up=-8, inner_back=10, mid_back=6),
    }
    walk_contact_r = {
        "pelvis": (6, 3, -6),
        "spine": (6, -2, 4),
        "chest": (8, -2, 6),
        "head": (-12, 0, -4),
        "thigh.L": (24, 0, 0),
        "shin.L": (22, 0, 0),
        "foot.L": (-14, 0, 0),
        "thigh.R": (-28, 0, 0),
        "shin.R": (10, 0, 0),
        "foot.R": (-10, 0, 0),
        **wing_pose(inner_up=26, mid_up=18, tip_up=10, inner_back=22, mid_back=10),
    }
    walk_pass_r = {
        "pelvis": (8, -2, 0),
        "spine": (8, 0, 0),
        "chest": (10, 0, 0),
        "head": (-14, 0, 0),
        "thigh.L": (-16, 0, 0),
        "shin.L": (36, 0, 0),
        "foot.L": (-16, 0, 0),
        "thigh.R": (-6, 0, 0),
        "shin.R": (12, 0, 0),
        "foot.R": (-6, 0, 0),
        **wing_pose(inner_up=-22, mid_up=-12, tip_up=-8, inner_back=10, mid_back=6),
    }
    build_action(
        arm_obj,
        "Walk",
        31,
        [
            (1, walk_contact_l, (0.0, 0.0, 0.06)),
            (8, walk_pass_l, (0.02, 0.0, -0.02)),
            (16, walk_contact_r, (0.0, 0.0, 0.06)),
            (23, walk_pass_r, (-0.02, 0.0, -0.02)),
            (31, walk_contact_l, (0.0, 0.0, 0.06)),
        ],
    )

    # 3. Attack (27 frames = 0.9s one-shot) — flare wings high back, then vicious forward dive-slash
    attack_windup = {
        "pelvis": (-6, 0, 0),
        "spine": (-12, 0, 0),
        "chest": (-16, 0, 0),
        "neck": (8, 0, 0),
        "head": (10, 0, 0),
        "thigh.L": (-18, 0, 0),
        "shin.L": (24, 0, 0),
        "thigh.R": (12, 0, 0),
        "shin.R": (22, 0, 0),
        **wing_pose(inner_up=46, mid_up=26, tip_up=12, inner_back=38, mid_back=20),
    }
    attack_strike = {
        "pelvis": (14, 0, 0),
        "spine": (22, 0, 0),
        "chest": (24, 0, 0),
        "neck": (-12, 0, 0),
        "head": (-18, 0, 0),
        "thigh.L": (-26, 0, 0),
        "shin.L": (20, 0, 0),
        "thigh.R": (26, 0, 0),
        "shin.R": (14, 0, 0),
        **wing_pose(inner_up=-18, mid_up=-10, tip_up=-8, inner_back=-44, mid_back=-26, tip_back=-14),
    }
    attack_follow = {
        "pelvis": (10, 0, 0),
        "spine": (16, 0, 0),
        "chest": (16, 0, 0),
        "head": (-14, 0, 0),
        "thigh.L": (-18, 0, 0),
        "shin.L": (14, 0, 0),
        "thigh.R": (18, 0, 0),
        "shin.R": (10, 0, 0),
        **wing_pose(inner_up=-24, mid_up=-14, tip_up=-8, inner_back=-30, mid_back=-18),
    }
    build_action(
        arm_obj,
        "Attack",
        27,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (9, attack_windup, (0.0, 0.14, 0.16)),
            (15, attack_strike, (0.0, -0.26, 0.08)),
            (19, attack_follow, (0.0, -0.20, 0.02)),
            (27, idle_base, (0.0, 0.0, 0.0)),
        ],
    )

    # 4. Hurt (17 frames = 0.53s one-shot) — defensive stagger back with wings flared upward
    hurt_hit = {
        "pelvis": (-10, 0, -6),
        "spine": (-18, 0, -6),
        "chest": (-20, 0, -6),
        "neck": (-10, 0, 0),
        "head": (-18, 0, 8),
        "thigh.L": (-14, 0, 0),
        "shin.L": (18, 0, 0),
        "thigh.R": (10, 0, 0),
        "shin.R": (16, 0, 0),
        **wing_pose(inner_up=38, mid_up=22, tip_up=10, inner_back=26, mid_back=12),
    }
    hurt_recover = {
        "pelvis": (-4, 0, -2),
        "spine": (-6, 0, -2),
        "chest": (-6, 0, -2),
        "head": (-6, 0, 2),
        **wing_pose(inner_up=12, mid_up=6, inner_back=16),
    }
    build_action(
        arm_obj,
        "Hurt",
        17,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (5, hurt_hit, (0.0, 0.18, -0.04)),
            (11, hurt_recover, (0.0, 0.07, -0.01)),
            (17, idle_base, (0.0, 0.0, 0.0)),
        ],
    )

    # 5. Death (37 frames = 1.2s one-shot) — stagger back, thrash wings up, collapse flat on back
    death_stagger = {
        "pelvis": (-14, 0, -5),
        "spine": (-16, 0, -5),
        "chest": (-18, 0, -6),
        "head": (-22, 0, 10),
        "thigh.L": (-12, 0, 0),
        "shin.L": (24, 0, 0),
        "thigh.R": (8, 0, 0),
        "shin.R": (28, 0, 0),
        **wing_pose(inner_up=48, mid_up=28, tip_up=14, inner_back=30, mid_back=14),
    }
    death_fall = {
        "pelvis": (-52, 0, 5),
        "spine": (-10, 0, 4),
        "chest": (-8, 0, 4),
        "head": (10, 0, -10),
        "thigh.L": (14, 0, 0),
        "shin.L": (36, 0, 0),
        "foot.L": (-10, 0, 0),
        "thigh.R": (10, 0, 0),
        "shin.R": (24, 0, 0),
        "foot.R": (-8, 0, 0),
        **wing_pose(inner_up=30, mid_up=12, inner_back=10),
    }
    death_ground = {
        "pelvis": (-88, 0, 8),
        "spine": (-2, 0, 0),
        "chest": (-2, 0, 0),
        "neck": (0, 0, -6),
        "head": (6, 0, -16),
        "thigh.L": (4, -8, 0),
        "shin.L": (10, 0, 0),
        "foot.L": (-6, 0, 0),
        "thigh.R": (2, 8, 0),
        "shin.R": (8, 0, 0),
        "foot.R": (-6, 0, 0),
        **wing_pose(inner_up=6, mid_up=-4, tip_up=-8, inner_back=-10, mid_back=-6),
    }
    build_action(
        arm_obj,
        "Death",
        37,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (10, death_stagger, (0.0, 0.16, -0.06)),
            (22, death_fall, (0.0, 0.42, -0.36)),
            (30, death_ground, (0.0, 0.68, -0.70)),
            (37, death_ground, (0.0, 0.68, -0.70)),
        ],
    )


def render_animation_previews(arm_obj: bpy.types.Object, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.image_settings.file_format = "PNG"

    shots = [
        ("Idle", 16, "front", (0.0, -1.0, 0.15)),
        ("Walk", 1, "side", (1.0, -0.35, 0.15)),
        ("Walk", 8, "side", (1.0, -0.35, 0.15)),
        ("Attack", 9, "iso", (0.85, -1.0, 0.30)),
        ("Attack", 15, "iso", (0.85, -1.0, 0.30)),
        ("Hurt", 5, "iso", (0.85, -1.0, 0.25)),
        ("Death", 30, "iso", (0.85, -0.85, 0.45)),
    ]

    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True

    center = mathutils.Vector((0.0, 0.0, 0.95))
    cam_data = bpy.data.cameras.new("AnimPreviewCam")
    cam_data.lens = 40
    cam_obj = bpy.data.objects.new("AnimPreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    for act_name, frame, label, direction in shots:
        act = bpy.data.actions.get(act_name)
        if act is None:
            continue
        arm_obj.animation_data.action = act
        scene.frame_set(frame)
        bpy.context.view_layer.update()

        look_center = mathutils.Vector((0.0, 0.5, 0.35)) if act_name == "Death" else center
        cam_pos = look_center + mathutils.Vector(direction).normalized() * 3.8
        cam_obj.location = cam_pos
        cam_obj.rotation_euler = (look_center - cam_pos).to_track_quat("-Z", "Y").to_euler()
        out_file = out_dir / f"harpy_{act_name.lower()}_f{frame:02d}_{label}.png"
        scene.render.filepath = str(out_file)
        bpy.ops.render.render(write_still=True)

    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)

    arm_obj.animation_data.action = None
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    reset_pose(arm_obj)


def main() -> None:
    args = parse_args()
    mesh_obj = bpy.data.objects.get(MESH_NAME)
    if mesh_obj is None or mesh_obj.type != "MESH":
        raise RuntimeError(f"Expected mesh object {MESH_NAME!r} in scene.")

    cleanup_previous_rig(mesh_obj)
    ensure_centered_and_grounded(mesh_obj)
    arm_obj = build_armature()
    bind_and_clean_weights(mesh_obj, arm_obj)
    author_animations(arm_obj)

    if args.render_preview:
        render_animation_previews(arm_obj, args.render_preview.resolve())

    arm_obj.animation_data.action = None
    reset_pose(arm_obj)
    bpy.context.scene.frame_set(1)

    target_path = str(args.output.resolve()) if args.output else bpy.data.filepath
    if not target_path:
        raise RuntimeError("No output path specified and current .blend file has no filepath.")
    bpy.ops.wm.save_as_mainfile(filepath=target_path, compress=True)
    print(f"[SAVED] {target_path}")


if __name__ == "__main__":
    main()
