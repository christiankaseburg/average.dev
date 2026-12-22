"""Idempotent headless Blender rigging & animation script for MinotaurBoss.

Usage:
  blender --background assets/staging/barrowfolk/npcs/MinotaurBoss.blend \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/rig-minotaur.py \
    -- --render-preview /tmp/minotaur_previews

What it does:
  1. Removes any prior Minotaur_RIG, armature modifiers, vertex groups, actions,
     and NLA tracks so repeated runs are clean and reproducible.
  2. Centers the Minotaur body (excluding the fused right-hand battle axe) at
     X = 0, Y = 0 with hooves seated at Z = 0, facing Blender -Y (Three.js +Z).
  3. Builds a symmetric biped/boss armature (`Minotaur_RIG`) tailored to the
     measured 2.80m Minotaur silhouette, including a dedicated `weapon.R` bone.
  4. Binds the mesh with automatic heat weights (with nearest-bone fallback if
     any vertex is unweighted), then pins 100% of battle-axe vertices strictly
     to `weapon.R` and clears any stray leg/torso bleed.
  5. Authors 5 actions at 30 fps matching `NPC_REGISTRY.minotaur_boss.animations`:
       - Idle   (frames  1..61, looping 2.0s)
       - Walk   (frames  1..37, looping 1.2s)
       - Attack (frames  1..31, one-shot 1.0s)
       - Hurt   (frames  1..17, one-shot 0.53s)
       - Death  (frames  1..37, one-shot 1.2s)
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

RIG_NAME = "Minotaur_RIG"
MESH_NAME = "MinotaurBoss"
FPS = 30


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Rig and animate MinotaurBoss.blend")
    parser.add_argument("--output", type=Path, default=None, help="Output .blend path (defaults to current file)")
    parser.add_argument("--render-preview", type=Path, default=None, help="Directory to render animation keyframe PNGs")
    return parser.parse_args(argv)


def cleanup_previous_rig(mesh_obj: bpy.types.Object) -> None:
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    # Unparent mesh while keeping world transform.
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


def center_body_if_needed(mesh_obj: bpy.types.Object) -> tuple[float, float, float]:
    """Shift Minotaur body centerline (excluding the fused axe) to X=0, Y=0, min Z=0."""
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    verts = [mesh_obj.matrix_world @ v.co for v in mesh_obj.data.vertices]
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)

    # Identify body centerline from torso and hooves, excluding the forward-right axe.
    xs_all = [v.x for v in verts]
    ys_all = [v.y for v in verts]
    y_span = max(ys_all) - min(ys_all)
    y_cutoff = min(ys_all) + y_span * 0.48
    body_verts = [v for v in verts if v.y >= y_cutoff]

    feet_l = [v for v in body_verts if v.z < min_z + 0.22 and v.x > 0.0]
    feet_r = [v for v in body_verts if v.z < min_z + 0.22 and v.x < 0.0]
    if feet_l and feet_r:
        cx = 0.5 * (
            sum(v.x for v in feet_l) / len(feet_l)
            + sum(v.x for v in feet_r) / len(feet_r)
        )
        cy = 0.5 * (
            sum(v.y for v in feet_l) / len(feet_l)
            + sum(v.y for v in feet_r) / len(feet_r)
        )
    else:
        torso = [v for v in body_verts if 0.45 * max_z <= v.z <= 0.72 * max_z]
        cx = sum(v.x for v in torso) / len(torso) if torso else 0.0
        cy = sum(v.y for v in torso) / len(torso) if torso else 0.0

    # Shift mesh vertices directly so the origin is at (0, 0, 0) between the hooves.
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
    return cx, cy, min_z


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
    add_bone("pelvis", (0.0, 0.04, 1.14), (0.0, 0.05, 1.38))
    add_bone("spine", (0.0, 0.05, 1.38), (0.0, 0.06, 1.66), parent="pelvis", connected=True)
    add_bone("chest", (0.0, 0.06, 1.66), (0.0, 0.08, 2.02), parent="spine", connected=True)
    add_bone("neck", (0.0, 0.08, 2.02), (0.0, 0.02, 2.24), parent="chest", connected=True)
    add_bone("head", (0.0, 0.02, 2.24), (0.0, -0.06, 2.66), parent="neck", connected=True)

    # Arms (Left = +X, Right = -X)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"shoulder.{side}",
            (sx * 0.14, 0.08, 1.92),
            (sx * 0.48, 0.10, 1.86),
            parent="chest",
            connected=False,
        )
        add_bone(
            f"upper_arm.{side}",
            (sx * 0.48, 0.10, 1.86),
            (sx * 0.72, 0.04, 1.54),
            parent=f"shoulder.{side}",
            connected=True,
        )
        add_bone(
            f"forearm.{side}",
            (sx * 0.72, 0.04, 1.54),
            (sx * 0.84, -0.09, 1.26),
            parent=f"upper_arm.{side}",
            connected=True,
        )
        add_bone(
            f"hand.{side}",
            (sx * 0.84, -0.09, 1.26),
            (sx * 0.86, -0.15, 1.08),
            parent=f"forearm.{side}",
            connected=True,
        )

    # Rigid battle axe bone parented to right hand
    add_bone(
        "weapon.R",
        (-0.85, -0.16, 1.22),
        (-1.02, -0.82, 0.56),
        parent="hand.R",
        connected=False,
    )

    # Legs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"thigh.{side}",
            (sx * 0.34, 0.06, 1.16),
            (sx * 0.39, 0.04, 0.72),
            parent="pelvis",
            connected=False,
        )
        add_bone(
            f"shin.{side}",
            (sx * 0.39, 0.04, 0.72),
            (sx * 0.42, 0.05, 0.22),
            parent=f"thigh.{side}",
            connected=True,
        )
        add_bone(
            f"foot.{side}",
            (sx * 0.42, 0.05, 0.22),
            (sx * 0.42, -0.20, 0.04),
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


def is_axe_vertex(co: mathutils.Vector) -> bool:
    """Detect vertices belonging to the fused battle axe shaft and double blade."""
    # After centering the body at X=0, Y=0:
    # - Body & hooves stay at Y >= -0.28.
    # - Battle axe sits forward-right at X < -0.52, Y < -0.28, Z < 1.32.
    if co.z < 1.28 and co.x < -0.52 and co.y < -0.28:
        return True
    # Catch axe blade lower-outer tip slightly behind the Y plane if any.
    if co.z < 0.96 and co.x < -0.68 and co.y < -0.18:
        return True
    return False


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
    non_weapon_bones = [name for name in bone_segments if name != "weapon.R"]

    def get_or_create_group(name: str):
        vg = mesh_obj.vertex_groups.get(name)
        if vg is None:
            vg = mesh_obj.vertex_groups.new(name=name)
        return vg

    weapon_group = get_or_create_group("weapon.R")
    hand_r_group = get_or_create_group("hand.R")
    axe_count = 0
    fallback_count = 0

    for v in mesh_data.vertices:
        world_co = mesh_obj.matrix_world @ v.co
        idx = v.index

        if is_axe_vertex(world_co):
            # Remove every other group weight so the battle axe stays 100% rigid.
            for vg in mesh_obj.vertex_groups:
                vg.remove([idx])
            weapon_group.add([idx], 1.0, "REPLACE")
            axe_count += 1
            continue

        # Remove any accidental weapon.R bleed on legs, torso, or arms.
        weapon_group.remove([idx])

        # Prevent right hand / forearm verts from being dragged by the right leg.
        if world_co.x < -0.62 and 0.96 <= world_co.z <= 1.38:
            for leg_name in ("thigh.R", "shin.R", "foot.R"):
                lg = mesh_obj.vertex_groups.get(leg_name)
                if lg is not None:
                    lg.remove([idx])

        # Prevent left hand / forearm verts from being dragged by the left leg.
        if world_co.x > 0.62 and 0.96 <= world_co.z <= 1.38:
            for leg_name in ("thigh.L", "shin.L", "foot.L"):
                lg = mesh_obj.vertex_groups.get(leg_name)
                if lg is not None:
                    lg.remove([idx])

        # Prevent right-side leg verts from being dragged by arm/hand bones.
        if world_co.z < 0.95 and world_co.x > -0.68:
            for arm_name in ("upper_arm.R", "forearm.R", "hand.R", "upper_arm.L", "forearm.L", "hand.L"):
                ag = mesh_obj.vertex_groups.get(arm_name)
                if ag is not None:
                    ag.remove([idx])

        # Check remaining weight sum; if 0 (heat-weighting miss), assign nearest bone.
        remaining = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
        total = sum(w for _, w in remaining)
        if total <= 1e-5:
            # Find nearest non-weapon bone segment.
            best_name = min(
                non_weapon_bones,
                key=lambda bn: point_to_segment_dist(world_co, *bone_segments[bn]),
            )
            get_or_create_group(best_name).add([idx], 1.0, "REPLACE")
            fallback_count += 1
        elif abs(total - 1.0) > 1e-4:
            for g_idx, w in remaining:
                mesh_obj.vertex_groups[g_idx].add([idx], w / total, "REPLACE")

    # Keep right hand vertices weighted cleanly without pulling axe weirdly.
    hand_r_verts = 0
    for v in mesh_data.vertices:
        for g in v.groups:
            if mesh_obj.vertex_groups[g.group].name == "hand.R" and g.weight > 0.2:
                hand_r_verts += 1
                break

    print(
        f"[WEIGHTS] axe verts pinned to weapon.R: {axe_count} | "
        f"fallback nearest-bone verts: {fallback_count} | "
        f"hand.R weighted verts: {hand_r_verts}"
    )


def world_euler_to_bone_quat(
    arm_obj: bpy.types.Object, bone_name: str, deg_xyz: tuple[float, float, float]
) -> mathutils.Quaternion:
    """Convert a character/world-space XYZ rotation delta (degrees) to local pose quaternion.

    World axes (facing Blender -Y, +Z up, right-hand rule around +X left):
      +X: pitches upward bones (+Z head/torso) FORWARD (-Y),
          swings downward bones (-Z arms/legs) BACKWARD (+Y).
      -X: pitches upward bones (+Z head/torso) BACKWARD (+Y),
          swings downward bones (-Z arms/legs) FORWARD (-Y).
      +Y: tilts top (+Z) toward left (+X); tilts bottom (-Z) toward right (-X).
      +Z: twists front (-Y) toward left (+X).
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
    linear_segments: bool = False,
) -> bpy.types.Action:
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()

    reset_pose(arm_obj)
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    arm_obj.animation_data.action = action

    # Blender 5.x slotted actions: let keyframe_insert bind/populate the OBJECT slot.
    for frame, rots, pel_loc in keyframes:
        key_pose_frame(arm_obj, frame, rots, pel_loc)

    # Set interpolation mode for smooth transitions (Blender 5.x channelbag API or legacy fcurves).
    fcurves = []
    if hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    for bag in strip.channelbags:
                        fcurves.extend(bag.fcurves)
    elif hasattr(action, "fcurves"):
        fcurves.extend(action.fcurves)

    interp = "LINEAR" if linear_segments else "BEZIER"
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = interp
            if interp == "BEZIER":
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"

    # Push onto dedicated named NLA track for multi-clip glTF export.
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


def author_animations(arm_obj: bpy.types.Object) -> None:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 1

    # Sign reminder (facing -Y, +Z up):
    #   Torso (+Z): +X = lean forward (-Y), -X = lean back (+Y)
    #   Limbs (-Z): -X = swing forward (-Y) / flex elbow forward, +X = swing back (+Y) / bend knee back

    # 1. Idle (61 frames = 2.0s loop) — heavy breathing + subtle axe sway + menacing head scan
    idle_base = {
        "spine": (4, 0, 0),
        "chest": (4, 0, 0),
        "head": (-5, 0, 0),
        "upper_arm.L": (-4, -5, 0),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (-6, 4, 0),
        "forearm.R": (-16, 0, 0),
        "weapon.R": (4, 0, 0),
    }
    idle_inhale = {
        "spine": (-1, 0, 0),
        "chest": (-3, 0, 0),
        "neck": (2, 0, 0),
        "head": (-2, 0, 6),
        "shoulder.L": (0, -3, 0),
        "shoulder.R": (0, 3, 0),
        "upper_arm.L": (0, -9, 0),
        "forearm.L": (-18, 0, 0),
        "upper_arm.R": (-2, 8, 0),
        "forearm.R": (-22, 0, 0),
        "weapon.R": (-2, 0, 0),
    }
    idle_exhale_scan = {
        "spine": (6, 0, 0),
        "chest": (6, 0, 0),
        "neck": (-2, 0, -4),
        "head": (-6, 0, -8),
        "upper_arm.L": (-6, -4, 0),
        "forearm.L": (-12, 0, 0),
        "upper_arm.R": (-8, 3, 0),
        "forearm.R": (-14, 0, 0),
        "weapon.R": (6, 0, 0),
    }
    build_action(
        arm_obj,
        "Idle",
        61,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (18, idle_inhale, (0.0, 0.0, 0.03)),
            (36, idle_exhale_scan, (0.0, 0.0, -0.025)),
            (50, {**idle_inhale, "head": (-3, 0, -2)}, (0.0, 0.0, 0.02)),
            (61, idle_base, (0.0, 0.0, 0.0)),
        ],
    )

    # 2. Walk (37 frames = 1.2s loop) — heavy boss stomp with counter-twist
    walk_contact_l = {
        "pelvis": (3, -4, 7),
        "spine": (5, 2, -4),
        "chest": (6, 2, -9),
        "head": (-7, 0, 4),
        "thigh.L": (-26, 0, 0),
        "shin.L": (8, 0, 0),
        "foot.L": (-10, 0, 0),
        "thigh.R": (22, 0, 0),
        "shin.R": (20, 0, 0),
        "foot.R": (-12, 0, 0),
        "upper_arm.L": (22, -6, 0),
        "forearm.L": (-20, 0, 0),
        "upper_arm.R": (-24, 7, 0),
        "forearm.R": (-26, 0, 0),
        "weapon.R": (10, 0, 0),
    }
    walk_pass_l = {
        "pelvis": (2, 2, 0),
        "spine": (3, 0, 0),
        "chest": (4, 0, 0),
        "head": (-5, 0, 0),
        "thigh.L": (-6, 0, 0),
        "shin.L": (10, 0, 0),
        "foot.L": (-4, 0, 0),
        "thigh.R": (-14, 0, 0),
        "shin.R": (38, 0, 0),
        "foot.R": (-14, 0, 0),
        "upper_arm.L": (0, -5, 0),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (-6, 7, 0),
        "forearm.R": (-22, 0, 0),
        "weapon.R": (6, 0, 0),
    }
    walk_contact_r = {
        "pelvis": (3, 4, -7),
        "spine": (5, -2, 4),
        "chest": (6, -2, 9),
        "head": (-7, 0, -4),
        "thigh.L": (22, 0, 0),
        "shin.L": (20, 0, 0),
        "foot.L": (-12, 0, 0),
        "thigh.R": (-26, 0, 0),
        "shin.R": (8, 0, 0),
        "foot.R": (-10, 0, 0),
        "upper_arm.L": (-24, -6, 0),
        "forearm.L": (-26, 0, 0),
        "upper_arm.R": (18, 8, 0),
        "forearm.R": (-18, 0, 0),
        "weapon.R": (8, 0, 0),
    }
    walk_pass_r = {
        "pelvis": (2, -2, 0),
        "spine": (3, 0, 0),
        "chest": (4, 0, 0),
        "head": (-5, 0, 0),
        "thigh.L": (-14, 0, 0),
        "shin.L": (38, 0, 0),
        "foot.L": (-14, 0, 0),
        "thigh.R": (-6, 0, 0),
        "shin.R": (10, 0, 0),
        "foot.R": (-4, 0, 0),
        "upper_arm.L": (-6, -5, 0),
        "forearm.L": (-16, 0, 0),
        "upper_arm.R": (-4, 7, 0),
        "forearm.R": (-20, 0, 0),
        "weapon.R": (6, 0, 0),
    }
    build_action(
        arm_obj,
        "Walk",
        37,
        [
            (1, walk_contact_l, (0.0, 0.0, -0.04)),
            (10, walk_pass_l, (0.03, 0.0, 0.06)),
            (19, walk_contact_r, (0.0, 0.0, -0.04)),
            (28, walk_pass_r, (-0.03, 0.0, 0.06)),
            (37, walk_contact_l, (0.0, 0.0, -0.04)),
        ],
    )

    # 3. Attack (31 frames = 1.0s one-shot) — big overhead/diagonal battle-axe cleave
    attack_rest = {
        "spine": (4, 0, 0),
        "chest": (4, 0, 0),
        "head": (-5, 0, 0),
        "upper_arm.L": (-8, -6, 0),
        "forearm.L": (-16, 0, 0),
        "upper_arm.R": (-10, 6, 0),
        "forearm.R": (-18, 0, 0),
    }
    attack_windup = {
        "pelvis": (-2, 0, -20),
        "spine": (-8, 0, -14),
        "chest": (-12, 0, -24),
        "neck": (4, 0, 12),
        "head": (4, 0, 22),
        "thigh.L": (-14, 0, 0),
        "shin.L": (18, 0, 0),
        "thigh.R": (16, 0, 0),
        "shin.R": (16, 0, 0),
        "shoulder.R": (0, -12, -10),
        "upper_arm.R": (-135, 22, -12),
        "forearm.R": (-42, 0, 0),
        "hand.R": (10, 0, 0),
        "weapon.R": (24, 0, 0),
        "upper_arm.L": (-42, -24, 16),
        "forearm.L": (-34, 0, 0),
    }
    attack_impact = {
        "pelvis": (10, 0, 24),
        "spine": (18, 0, 16),
        "chest": (20, 0, 26),
        "neck": (-8, 0, -12),
        "head": (-10, 0, -20),
        "thigh.L": (-24, 0, 0),
        "shin.L": (26, 0, 0),
        "foot.L": (-4, 0, 0),
        "thigh.R": (24, 0, 0),
        "shin.R": (12, 0, 0),
        "shoulder.R": (0, 10, 18),
        "upper_arm.R": (-42, -22, 34),
        "forearm.R": (-20, 0, 0),
        "hand.R": (-10, 0, 0),
        "weapon.R": (-24, 0, 0),
        "upper_arm.L": (34, -18, -14),
        "forearm.L": (-24, 0, 0),
    }
    attack_follow = {
        "pelvis": (8, 0, 28),
        "spine": (14, 0, 16),
        "chest": (16, 0, 28),
        "head": (-8, 0, -22),
        "thigh.L": (-22, 0, 0),
        "shin.L": (24, 0, 0),
        "thigh.R": (20, 0, 0),
        "shin.R": (10, 0, 0),
        "upper_arm.R": (-18, -28, 38),
        "forearm.R": (-14, 0, 0),
        "weapon.R": (-28, 0, 0),
        "upper_arm.L": (26, -14, -10),
        "forearm.L": (-20, 0, 0),
    }
    build_action(
        arm_obj,
        "Attack",
        31,
        [
            (1, attack_rest, (0.0, 0.0, 0.0)),
            (11, attack_windup, (0.0, 0.14, 0.06)),
            (17, attack_impact, (0.0, -0.22, -0.14)),
            (22, attack_follow, (0.0, -0.18, -0.12)),
            (31, attack_rest, (0.0, 0.0, 0.0)),
        ],
    )

    # 4. Hurt (17 frames = 0.53s one-shot) — sharp backward stagger recoil
    hurt_hit = {
        "pelvis": (-10, 0, -8),
        "spine": (-18, 0, -6),
        "chest": (-22, 0, -8),
        "neck": (-12, 0, 0),
        "head": (-18, 0, 6),
        "thigh.L": (-14, 0, 0),
        "shin.L": (18, 0, 0),
        "thigh.R": (10, 0, 0),
        "shin.R": (16, 0, 0),
        "upper_arm.L": (-28, -32, 0),
        "forearm.L": (-34, 0, 0),
        "upper_arm.R": (-24, 30, 0),
        "forearm.R": (-38, 0, 0),
        "weapon.R": (14, 0, 0),
    }
    hurt_recover = {
        "pelvis": (-4, 0, -3),
        "spine": (-6, 0, -2),
        "chest": (-6, 0, -3),
        "head": (-6, 0, 2),
        "upper_arm.L": (-10, -14, 0),
        "forearm.L": (-18, 0, 0),
        "upper_arm.R": (-10, 12, 0),
        "forearm.R": (-18, 0, 0),
    }
    build_action(
        arm_obj,
        "Hurt",
        17,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (5, hurt_hit, (0.0, 0.22, -0.06)),
            (11, hurt_recover, (0.0, 0.09, -0.02)),
            (17, idle_base, (0.0, 0.0, 0.0)),
        ],
    )

    # 5. Death (37 frames = 1.2s one-shot) — stagger back and collapse flat onto the back
    death_stagger = {
        "pelvis": (-14, 0, -6),
        "spine": (-18, 0, -6),
        "chest": (-20, 0, -8),
        "head": (-22, 0, 8),
        "thigh.L": (-12, 0, 0),
        "shin.L": (26, 0, 0),
        "thigh.R": (8, 0, 0),
        "shin.R": (30, 0, 0),
        "upper_arm.L": (-34, -36, 0),
        "forearm.L": (-24, 0, 0),
        "upper_arm.R": (-28, 34, 0),
        "forearm.R": (-18, 0, 0),
        "weapon.R": (16, 0, 0),
    }
    death_fall = {
        "pelvis": (-52, 0, 6),
        "spine": (-10, 0, 4),
        "chest": (-8, 0, 4),
        "head": (10, 0, -8),
        "thigh.L": (16, 0, 0),
        "shin.L": (42, 0, 0),
        "foot.L": (-10, 0, 0),
        "thigh.R": (12, 0, 0),
        "shin.R": (28, 0, 0),
        "foot.R": (-8, 0, 0),
        "upper_arm.L": (-38, -50, 0),
        "forearm.L": (-16, 0, 0),
        "upper_arm.R": (-34, 46, 0),
        "forearm.R": (-12, 0, 0),
        "weapon.R": (20, 0, 0),
    }
    death_ground = {
        "pelvis": (-88, 0, 8),
        "spine": (-2, 0, 0),
        "chest": (-2, 0, 0),
        "neck": (0, 0, -6),
        "head": (6, 0, -14),
        "thigh.L": (4, -10, 0),
        "shin.L": (10, 0, 0),
        "foot.L": (-6, 0, 0),
        "thigh.R": (2, 8, 0),
        "shin.R": (8, 0, 0),
        "foot.R": (-6, 0, 0),
        "upper_arm.L": (-10, -58, 0),
        "forearm.L": (-10, 0, 0),
        "upper_arm.R": (-10, 52, 0),
        "forearm.R": (-8, 0, 0),
        "weapon.R": (18, 0, 0),
    }
    build_action(
        arm_obj,
        "Death",
        37,
        [
            (1, idle_base, (0.0, 0.0, 0.0)),
            (10, death_stagger, (0.0, 0.24, -0.10)),
            (22, death_fall, (0.0, 0.56, -0.46)),
            (30, death_ground, (0.0, 0.86, -0.82)),
            (37, death_ground, (0.0, 0.86, -0.82)),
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
        ("Idle", 18, "front", (0.0, -1.0, 0.18)),
        ("Walk", 1, "side", (1.0, -0.35, 0.15)),
        ("Walk", 19, "side", (1.0, -0.35, 0.15)),
        ("Attack", 11, "iso", (-0.85, -1.0, 0.32)),
        ("Attack", 17, "iso", (-0.85, -1.0, 0.32)),
        ("Hurt", 5, "side", (1.0, -0.35, 0.15)),
        ("Death", 30, "iso", (0.85, -0.85, 0.45)),
    ]

    # Mute all NLA tracks and temporarily activate each action to snapshot pose.
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True

    center = mathutils.Vector((0.0, 0.0, 1.35))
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

        look_center = mathutils.Vector((0.0, 0.6, 0.7)) if act_name == "Death" else center
        cam_pos = look_center + mathutils.Vector(direction).normalized() * 5.2
        cam_obj.location = cam_pos
        cam_obj.rotation_euler = (look_center - cam_pos).to_track_quat("-Z", "Y").to_euler()
        out_file = out_dir / f"{act_name.lower()}_f{frame:02d}_{label}.png"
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
    center_body_if_needed(mesh_obj)
    arm_obj = build_armature()
    bind_and_clean_weights(mesh_obj, arm_obj)
    author_animations(arm_obj)

    if args.render_preview:
        render_animation_previews(arm_obj, args.render_preview.resolve())

    # Leave armature in clean rest pose and save .blend file.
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
