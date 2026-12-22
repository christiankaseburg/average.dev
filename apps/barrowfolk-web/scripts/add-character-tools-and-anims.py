"""Idempotent headless Blender script to add Hatchet (Axe), Pickaxe, Chop, and Mine
assets to `low_poly_char/260827_LOW POLY CHARACTER.blend` and export clean source
GLBs (`Tools.glb`, `Chop.glb`, `Mine.glb`) for `optimize-assets.mjs`.

Usage:
  blender --background "low_poly_char/260827_LOW POLY CHARACTER.blend" \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/add-character-tools-and-anims.py \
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
SRC_MODELS_DIR = REPO_ROOT / "apps/barrowfolk-web/assets-src/models"
RIG_NAME = "Character_RIG"
WEAPON_COLLECTION = "Weapon"
FPS = 30


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Add Hatchet, Pickaxe, Chop, and Mine to character blend.")
    parser.add_argument("--render-preview", type=Path, default=None, help="Directory for preview PNG renders")
    parser.add_argument("--no-save", action="store_true", help="Do not overwrite the .blend file")
    return parser.parse_args(argv)


def find_layer_collection(layer_col: bpy.types.LayerCollection, name: str):
    if layer_col.name == name:
        return layer_col
    for child in layer_col.children:
        found = find_layer_collection(child, name)
        if found is not None:
            return found
    return None


def make_pbr_material(
    name: str,
    color_rgba: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.85,
) -> bpy.types.Material:
    existing = bpy.data.materials.get(name)
    if existing is not None:
        bpy.data.materials.remove(existing, do_unlink=True)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = color_rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_box_uv_if_missing(mesh: bpy.types.Mesh) -> None:
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")


def add_tapered_segment(
    bm: bmesh.types.BMesh,
    rings: list[tuple[float, float, float, float, float]],
    sides: int,
    mat_index: int,
    cap_bottom: bool = True,
    cap_top: bool = True,
) -> None:
    """Create a lofted tube along Z from tuples (cx, cy, z, rx, ry)."""
    ring_verts: list[list[bmesh.types.BMVert]] = []
    for cx, cy, z, rx, ry in rings:
        verts = []
        for i in range(sides):
            ang = (i / sides) * math.tau + math.pi / sides
            v = bm.verts.new((cx + math.cos(ang) * rx, cy + math.sin(ang) * ry, z))
            verts.append(v)
        ring_verts.append(verts)

    for r in range(len(ring_verts) - 1):
        a = ring_verts[r]
        b = ring_verts[r + 1]
        for i in range(sides):
            ni = (i + 1) % sides
            face = bm.faces.new((a[i], a[ni], b[ni], b[i]))
            face.material_index = mat_index

    if cap_bottom:
        f_bot = bm.faces.new(list(reversed(ring_verts[0])))
        f_bot.material_index = mat_index
    if cap_top:
        f_top = bm.faces.new(ring_verts[-1])
        f_top.material_index = mat_index


def add_prism_strip(
    bm: bmesh.types.BMesh,
    sections: list[list[tuple[float, float, float]]],
    mat_index: int,
    cap_start: bool = True,
    cap_end: bool = True,
) -> None:
    """Loft closed polygons across ordered cross-sections (each section has identical length)."""
    vert_sections = [[bm.verts.new(pt) for pt in sec] for sec in sections]
    n = len(sections[0])
    for s in range(len(vert_sections) - 1):
        a = vert_sections[s]
        b = vert_sections[s + 1]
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


def finalize_tool_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    materials: list[bpy.types.Material],
    rig: bpy.types.Object,
    sword_ref: bpy.types.Object,
    weapon_col: bpy.types.Collection,
) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = False
    for mat in materials:
        mesh.materials.append(mat)
    add_box_uv_if_missing(mesh)

    obj = bpy.data.objects.new(name, mesh)
    weapon_col.objects.link(obj)

    # Match Sword's exact attachment transform on Character_RIG.
    obj.parent = rig
    obj.parent_type = "OBJECT"
    obj.matrix_parent_inverse = sword_ref.matrix_parent_inverse.copy()
    obj.location = sword_ref.location.copy()
    obj.rotation_euler = sword_ref.rotation_euler.copy()
    obj.scale = sword_ref.scale.copy()

    # Bind 100% of vertices rigidly to hand.R.
    vg = obj.vertex_groups.new(name="hand.R")
    all_indices = [v.index for v in mesh.vertices]
    vg.add(all_indices, 1.0, "REPLACE")

    arm_mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    arm_mod.object = rig

    tris = sum(max(0, len(p.vertices) - 2) for p in mesh.polygons)
    print(f"[TOOL] {name} | verts: {len(mesh.vertices)} | tris: {tris}")
    return obj


def build_hatchet(
    rig: bpy.types.Object,
    sword_ref: bpy.types.Object,
    weapon_col: bpy.types.Collection,
) -> bpy.types.Object:
    mat_wood = make_pbr_material("Hatchet_Wood", (0.28, 0.14, 0.06, 1.0), metallic=0.0, roughness=0.86)
    mat_steel = make_pbr_material("Hatchet_Steel", (0.64, 0.69, 0.74, 1.0), metallic=0.80, roughness=0.35)
    mat_bronze = make_pbr_material("Hatchet_Bronze", (0.66, 0.45, 0.20, 1.0), metallic=0.72, roughness=0.40)

    bm = bmesh.new()

    # Slightly flared wooden haft along local +Z (grip centered near z = 0.04..0.12).
    haft_rings = [
        (0.014, 0.0, -0.09, 0.025, 0.020),
        (0.008, 0.0, -0.04, 0.021, 0.017),
        (0.000, 0.0, 0.04, 0.019, 0.015),
        (-0.004, 0.0, 0.16, 0.019, 0.015),
        (-0.002, 0.0, 0.32, 0.021, 0.017),
        (0.000, 0.0, 0.44, 0.023, 0.019),
        (0.000, 0.0, 0.56, 0.025, 0.020),
        (0.000, 0.0, 0.60, 0.021, 0.016),
    ]
    add_tapered_segment(bm, haft_rings, sides=8, mat_index=0)

    # Bronze leather-grip wrap collar & pommel ring.
    grip_rings = [
        (0.004, 0.0, -0.02, 0.0225, 0.018),
        (0.000, 0.0, 0.11, 0.022, 0.0175),
    ]
    add_tapered_segment(bm, grip_rings, sides=8, mat_index=2)

    # Bronze socket collar reinforcing the axe head eye.
    eye_rings = [
        (0.0, 0.0, 0.43, 0.030, 0.026),
        (0.0, 0.0, 0.555, 0.031, 0.026),
    ]
    add_tapered_segment(bm, eye_rings, sides=8, mat_index=2)

    # Broad bearded hand-axe blade extending along local -X (forward/down in swing).
    blade_sections = [
        # Eye root (x = -0.015)
        [(-0.015, -0.020, 0.435), (-0.015, 0.020, 0.435), (-0.015, 0.020, 0.550), (-0.015, -0.020, 0.550)],
        # Mid cheek flaring down into beard
        [(-0.095, -0.014, 0.395), (-0.095, 0.014, 0.395), (-0.095, 0.014, 0.562), (-0.095, -0.014, 0.562)],
        # Bevel shoulder
        [(-0.172, -0.009, 0.355), (-0.172, 0.009, 0.355), (-0.172, 0.009, 0.578), (-0.172, -0.009, 0.578)],
        # Sharp cutting edge
        [(-0.215, -0.0025, 0.340), (-0.215, 0.0025, 0.340), (-0.215, 0.0025, 0.585), (-0.215, -0.0025, 0.585)],
    ]
    add_prism_strip(bm, blade_sections, mat_index=1)

    # Rear blunt hammer poll on local +X.
    poll_sections = [
        [(0.015, -0.020, 0.445), (0.015, 0.020, 0.445), (0.015, 0.020, 0.540), (0.015, -0.020, 0.540)],
        [(0.068, -0.016, 0.458), (0.068, 0.016, 0.458), (0.068, 0.016, 0.528), (0.068, -0.016, 0.528)],
    ]
    add_prism_strip(bm, poll_sections, mat_index=1)

    return finalize_tool_mesh("Hatchet", bm, [mat_wood, mat_steel, mat_bronze], rig, sword_ref, weapon_col)


def build_pickaxe(
    rig: bpy.types.Object,
    sword_ref: bpy.types.Object,
    weapon_col: bpy.types.Collection,
) -> bpy.types.Object:
    mat_wood = make_pbr_material("Pickaxe_Wood", (0.23, 0.12, 0.055, 1.0), metallic=0.0, roughness=0.87)
    mat_iron = make_pbr_material("Pickaxe_Iron", (0.48, 0.53, 0.58, 1.0), metallic=0.82, roughness=0.38)
    mat_bronze = make_pbr_material("Pickaxe_Bronze", (0.62, 0.42, 0.19, 1.0), metallic=0.72, roughness=0.42)

    bm = bmesh.new()

    # Sturdy 8-sided wooden haft along local +Z.
    haft_rings = [
        (0.0, 0.0, -0.10, 0.026, 0.021),
        (0.0, 0.0, -0.03, 0.021, 0.017),
        (0.0, 0.0, 0.14, 0.020, 0.016),
        (0.0, 0.0, 0.44, 0.023, 0.018),
        (0.0, 0.0, 0.63, 0.026, 0.020),
        (0.0, 0.0, 0.68, 0.022, 0.017),
    ]
    add_tapered_segment(bm, haft_rings, sides=8, mat_index=0)

    # Bronze grip wrap collar.
    grip_rings = [
        (0.0, 0.0, -0.02, 0.023, 0.019),
        (0.0, 0.0, 0.12, 0.0225, 0.0185),
    ]
    add_tapered_segment(bm, grip_rings, sides=8, mat_index=2)

    # Forged iron head socket block.
    socket_rings = [
        (0.0, 0.0, 0.535, 0.033, 0.028),
        (0.0, 0.0, 0.640, 0.034, 0.028),
    ]
    add_tapered_segment(bm, socket_rings, sides=8, mat_index=2)

    # Arched main mining spike sweeping along local -X and curving down slightly toward grip.
    spike_sections = [
        [(-0.02, -0.024, 0.550), (-0.02, 0.024, 0.550), (-0.02, 0.024, 0.630), (-0.02, -0.024, 0.630)],
        [(-0.11, -0.019, 0.548), (-0.11, 0.019, 0.548), (-0.11, 0.019, 0.618), (-0.11, -0.019, 0.618)],
        [(-0.20, -0.012, 0.528), (-0.20, 0.012, 0.528), (-0.20, 0.012, 0.580), (-0.20, -0.012, 0.580)],
        [(-0.285, -0.004, 0.495), (-0.285, 0.004, 0.495), (-0.285, 0.004, 0.512), (-0.285, -0.004, 0.512)],
    ]
    add_prism_strip(bm, spike_sections, mat_index=1)

    # Counter mattock / chisel adze blade sweeping along local +X.
    adze_sections = [
        [(0.02, -0.024, 0.550), (0.02, 0.024, 0.550), (0.02, 0.024, 0.630), (0.02, -0.024, 0.630)],
        [(0.11, -0.026, 0.544), (0.11, 0.026, 0.544), (0.11, 0.026, 0.608), (0.11, -0.026, 0.608)],
        [(0.21, -0.032, 0.515), (0.21, 0.032, 0.515), (0.21, 0.032, 0.530), (0.21, -0.032, 0.530)],
    ]
    add_prism_strip(bm, adze_sections, mat_index=1)

    return finalize_tool_mesh("Pickaxe", bm, [mat_wood, mat_iron, mat_bronze], rig, sword_ref, weapon_col)


def world_euler_to_bone_quat(
    rig: bpy.types.Object, bone_name: str, deg_xyz: tuple[float, float, float]
) -> mathutils.Quaternion:
    rest_rot = rig.data.bones[bone_name].matrix_local.to_3x3().normalized()
    w_rot = mathutils.Euler(
        (math.radians(deg_xyz[0]), math.radians(deg_xyz[1]), math.radians(deg_xyz[2])),
        "XYZ",
    ).to_matrix()
    local_rot = rest_rot.transposed() @ w_rot @ rest_rot
    return local_rot.to_quaternion()


def world_offset_to_bone_loc(
    rig: bpy.types.Object, bone_name: str, world_xyz: tuple[float, float, float]
) -> mathutils.Vector:
    rest_rot = rig.data.bones[bone_name].matrix_local.to_3x3().normalized()
    return rest_rot.transposed() @ mathutils.Vector(world_xyz)


def sample_base_pose_from_idle(rig: bpy.types.Object) -> dict[str, dict[str, object]]:
    idle_action = bpy.data.actions.get("Idle")
    if idle_action is None:
        raise RuntimeError("Action 'Idle' not found in blend file.")

    rig.data.pose_position = "POSE"
    if rig.animation_data is None:
        rig.animation_data_create()
    rig.animation_data.action = idle_action
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()

    snapshot: dict[str, dict[str, object]] = {}
    for pb in rig.pose.bones:
        if pb.rotation_mode == "QUATERNION":
            base_q = pb.rotation_quaternion.copy()
        else:
            base_q = pb.rotation_euler.to_quaternion()
        snapshot[pb.name] = {
            "mode": pb.rotation_mode,
            "quat": base_q,
            "loc": pb.location.copy(),
            "scale": pb.scale.copy(),
        }
    return snapshot


def build_layered_action(
    rig: bpy.types.Object,
    base_pose: dict[str, dict[str, object]],
    action_name: str,
    frame_end: int,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]], tuple[float, float, float]]],
    cyclic: bool = False,
) -> bpy.types.Action:
    existing = bpy.data.actions.get(action_name)
    if existing is not None:
        bpy.data.actions.remove(existing, do_unlink=True)

    action = bpy.data.actions.new(name=action_name)
    action.use_fake_user = True
    rig.animation_data.action = action

    # Key only deform bones plus spine/pelvis so channels match existing Character.glb clips cleanly.
    target_bones = [pb for pb in rig.pose.bones if pb.bone.use_deform]

    for frame, deltas_deg, spine_offset in keyframes:
        bpy.context.scene.frame_set(frame)
        for pb in target_bones:
            snap = base_pose[pb.name]
            base_q: mathutils.Quaternion = snap["quat"].copy()  # type: ignore[assignment]
            base_loc: mathutils.Vector = snap["loc"].copy()  # type: ignore[assignment]
            deg = deltas_deg.get(pb.name, (0.0, 0.0, 0.0))
            if any(abs(a) > 1e-4 for a in deg):
                delta_q = world_euler_to_bone_quat(rig, pb.name, deg)
                final_q = base_q @ delta_q
            else:
                final_q = base_q

            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = final_q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

            if pb.name == "spine" and any(abs(v) > 1e-5 for v in spine_offset):
                pb.location = base_loc + world_offset_to_bone_loc(rig, "spine", spine_offset)
            else:
                pb.location = base_loc
            pb.keyframe_insert(data_path="location", frame=frame)

            pb.scale = snap["scale"].copy()  # type: ignore[assignment]
            pb.keyframe_insert(data_path="scale", frame=frame)

    # Set smooth AUTO_CLAMPED Bezier handles (Blender 5.x channelbag API or legacy fcurves).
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

        if cyclic and len(fc.keyframe_points) >= 3:
            kp_first = fc.keyframe_points[0]
            kp_second = fc.keyframe_points[1]
            kp_prev = fc.keyframe_points[-2]
            kp_last = fc.keyframe_points[-1]
            period = float(kp_last.co.x - kp_first.co.x)
            if period > 1e-4:
                dt_next = float(kp_second.co.x - kp_first.co.x)
                dt_prev = float(kp_last.co.x - kp_prev.co.x)
                # Wrap slope across the loop boundary for seamless continuous motion.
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

    print(f"[ACTION] {action_name} | frames: 1..{frame_end} ({(frame_end - 1) / FPS:.2f}s) | fcurves: {len(fcurves)} | cyclic={cyclic}")
    return action


def author_chop_and_mine_actions(rig: bpy.types.Object, base_pose: dict[str, dict[str, object]]) -> None:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 1

    # Chop (frames 1..25 = 0.80s) — fluid cyclic diagonal woodcutting cleave.
    # Sign reminder (facing Blender -Y, +Z up):
    #   Torso (+Z): +X leans forward (-Y), -X leans back (+Y), +Z twists left
    #   Right arm (-Z): -X swings forward/up (-Y), +X swings back (+Y), +Y lifts out right (-X)
    chop_ready = {
        "spine": (2, 0, -2),
        "spine.001": (2, 0, -2),
        "spine.002": (1, 0, -1),
        "spine.005": (-2, 0, 3),
        "upper_arm.R": (-42, 22, -6),
        "forearm.R": (-36, 0, 0),
        "hand.R": (0, 0, 0),
        "upper_arm.L": (-18, -12, 4),
        "forearm.L": (-24, 0, 0),
        "thigh.L": (-8, 0, 0),
        "shin.L": (10, 0, 0),
        "thigh.R": (6, 0, 0),
        "shin.R": (8, 0, 0),
    }
    chop_anticipation = {
        "spine": (-2, 0, -7),
        "spine.001": (-2, 0, -6),
        "spine.002": (-2, 0, -5),
        "spine.003": (-1, 0, -4),
        "spine.005": (2, 0, 12),
        "shoulder.R": (0, -5, -5),
        "upper_arm.R": (-76, 36, -12),
        "forearm.R": (-48, 0, 0),
        "hand.R": (12, 0, 0),
        "upper_arm.L": (-28, -16, 10),
        "forearm.L": (-28, 0, 0),
        "thigh.L": (-9, 0, 0),
        "shin.L": (11, 0, 0),
        "thigh.R": (8, 0, 0),
        "shin.R": (10, 0, 0),
    }
    chop_windup = {
        "spine": (-5, 0, -12),
        "spine.001": (-4, 0, -10),
        "spine.002": (-3, 0, -9),
        "spine.003": (-2, 0, -6),
        "spine.005": (5, 0, 20),
        "shoulder.R": (0, -9, -9),
        "upper_arm.R": (-104, 44, -18),
        "forearm.R": (-56, 0, 0),
        "hand.R": (22, 0, 0),
        "upper_arm.L": (-38, -20, 14),
        "forearm.L": (-34, 0, 0),
        "thigh.L": (-12, 0, 0),
        "shin.L": (14, 0, 0),
        "thigh.R": (12, 0, 0),
        "shin.R": (12, 0, 0),
    }
    chop_impact = {
        "spine": (9, 0, 11),
        "spine.001": (7, 0, 10),
        "spine.002": (6, 0, 8),
        "spine.003": (4, 0, 6),
        "spine.005": (-6, 0, -18),
        "shoulder.R": (0, 6, 12),
        "upper_arm.R": (-42, -26, 26),
        "forearm.R": (-16, 0, 0),
        "hand.R": (-28, 0, 0),
        "upper_arm.L": (18, -14, -10),
        "forearm.L": (-18, 0, 0),
        "thigh.L": (-16, 0, 0),
        "shin.L": (20, 0, 0),
        "thigh.R": (14, 0, 0),
        "shin.R": (12, 0, 0),
    }
    chop_follow = {
        "spine": (7, 0, 13),
        "spine.001": (5, 0, 12),
        "spine.002": (4, 0, 9),
        "spine.003": (3, 0, 6),
        "spine.005": (-4, 0, -18),
        "upper_arm.R": (-24, -30, 32),
        "forearm.R": (-14, 0, 0),
        "hand.R": (-26, 0, 0),
        "upper_arm.L": (14, -10, -8),
        "forearm.L": (-18, 0, 0),
        "thigh.L": (-13, 0, 0),
        "shin.L": (17, 0, 0),
        "thigh.R": (10, 0, 0),
        "shin.R": (10, 0, 0),
    }
    chop_recover = {
        "spine": (4, 0, 4),
        "spine.001": (3, 0, 4),
        "spine.002": (2, 0, 3),
        "spine.005": (-2, 0, -6),
        "upper_arm.R": (-30, 0, 10),
        "forearm.R": (-28, 0, 0),
        "hand.R": (-12, 0, 0),
        "upper_arm.L": (-4, -10, 0),
        "forearm.L": (-22, 0, 0),
        "thigh.L": (-10, 0, 0),
        "shin.L": (12, 0, 0),
        "thigh.R": (7, 0, 0),
        "shin.R": (9, 0, 0),
    }
    build_layered_action(
        rig,
        base_pose,
        "Chop",
        25,
        [
            (1, chop_ready, (0.0, 0.0, -0.005)),
            (4, chop_anticipation, (0.0, 0.02, 0.01)),
            (8, chop_windup, (0.0, 0.045, 0.025)),
            (13, chop_impact, (0.0, -0.055, -0.045)),
            (17, chop_follow, (0.0, -0.04, -0.03)),
            (21, chop_recover, (0.0, -0.015, -0.01)),
            (25, chop_ready, (0.0, 0.0, -0.005)),
        ],
        cyclic=True,
    )

    # Mine (frames 1..27 = 0.87s) — fluid cyclic overhead vertical pickaxe strike.
    mine_ready = {
        "spine": (2, 0, 0),
        "spine.001": (2, 0, 0),
        "spine.002": (1, 0, 0),
        "spine.005": (-1, 0, 0),
        "upper_arm.R": (-54, 10, 0),
        "forearm.R": (-38, 0, 0),
        "hand.R": (0, 0, 0),
        "upper_arm.L": (-44, -16, 14),
        "forearm.L": (-38, 0, 0),
        "thigh.L": (-8, 0, 0),
        "shin.L": (12, 0, 0),
        "thigh.R": (-4, 0, 0),
        "shin.R": (10, 0, 0),
    }
    mine_anticipation = {
        "spine": (-3, 0, -2),
        "spine.001": (-2, 0, -2),
        "spine.002": (-2, 0, -2),
        "spine.005": (3, 0, 3),
        "upper_arm.R": (-108, 12, -4),
        "forearm.R": (-48, 0, 0),
        "hand.R": (14, 0, 0),
        "upper_arm.L": (-88, -20, 15),
        "forearm.L": (-44, 0, 0),
        "thigh.L": (-8, 0, 0),
        "shin.L": (10, 0, 0),
        "thigh.R": (4, 0, 0),
        "shin.R": (10, 0, 0),
    }
    mine_windup = {
        "spine": (-7, 0, -4),
        "spine.001": (-5, 0, -4),
        "spine.002": (-5, 0, -3),
        "spine.003": (-3, 0, -2),
        "spine.005": (6, 0, 6),
        "shoulder.R": (0, -10, -4),
        "upper_arm.R": (-150, 14, -8),
        "forearm.R": (-58, 0, 0),
        "hand.R": (26, 0, 0),
        "shoulder.L": (0, 8, 4),
        "upper_arm.L": (-122, -22, 16),
        "forearm.L": (-50, 0, 0),
        "thigh.L": (-8, 0, 0),
        "shin.L": (10, 0, 0),
        "thigh.R": (9, 0, 0),
        "shin.R": (10, 0, 0),
    }
    mine_impact = {
        "spine": (15, 0, 4),
        "spine.001": (12, 0, 4),
        "spine.002": (10, 0, 3),
        "spine.003": (6, 0, 2),
        "spine.005": (-10, 0, -6),
        "shoulder.R": (0, 8, 10),
        "upper_arm.R": (-62, -16, 16),
        "forearm.R": (-16, 0, 0),
        "hand.R": (-34, 0, 0),
        "upper_arm.L": (-48, -18, 22),
        "forearm.L": (-30, 0, 0),
        "thigh.L": (-21, 0, 0),
        "shin.L": (28, 0, 0),
        "thigh.R": (-15, 0, 0),
        "shin.R": (25, 0, 0),
    }
    mine_recoil = {
        "spine": (9, 0, 2),
        "spine.001": (7, 0, 2),
        "spine.002": (5, 0, 2),
        "spine.003": (3, 0, 2),
        "spine.005": (-6, 0, -4),
        "upper_arm.R": (-50, -4, 8),
        "forearm.R": (-30, 0, 0),
        "hand.R": (-16, 0, 0),
        "upper_arm.L": (-44, -16, 18),
        "forearm.L": (-36, 0, 0),
        "thigh.L": (-15, 0, 0),
        "shin.L": (20, 0, 0),
        "thigh.R": (-10, 0, 0),
        "shin.R": (17, 0, 0),
    }
    mine_recover = {
        "spine": (5, 0, 1),
        "spine.001": (4, 0, 1),
        "spine.002": (3, 0, 1),
        "spine.005": (-3, 0, -2),
        "upper_arm.R": (-48, 4, 4),
        "forearm.R": (-36, 0, 0),
        "hand.R": (-8, 0, 0),
        "upper_arm.L": (-42, -16, 16),
        "forearm.L": (-38, 0, 0),
        "thigh.L": (-11, 0, 0),
        "shin.L": (15, 0, 0),
        "thigh.R": (-7, 0, 0),
        "shin.R": (13, 0, 0),
    }
    build_layered_action(
        rig,
        base_pose,
        "Mine",
        27,
        [
            (1, mine_ready, (0.0, 0.0, -0.01)),
            (5, mine_anticipation, (0.0, 0.03, 0.015)),
            (9, mine_windup, (0.0, 0.065, 0.035)),
            (14, mine_impact, (0.0, -0.065, -0.075)),
            (18, mine_recoil, (0.0, -0.03, -0.04)),
            (23, mine_recover, (0.0, -0.01, -0.02)),
            (27, mine_ready, (0.0, 0.0, -0.01)),
        ],
        cyclic=True,
    )


def export_source_glbs(
    rig: bpy.types.Object,
    hatchet: bpy.types.Object,
    pickaxe: bpy.types.Object,
) -> None:
    SRC_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())

    def filter_kwargs(kwargs: dict[str, object]) -> dict[str, object]:
        return {k: v for k, v in kwargs.items() if k in valid_props}

    # 1. Export Tools.glb in REST pose (no animations)
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (rig, hatchet, pickaxe):
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig

    tools_path = SRC_MODELS_DIR / "Tools.glb"
    bpy.ops.export_scene.gltf(
        **filter_kwargs(
            {
                "filepath": str(tools_path),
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
    print(f"[EXPORTED] {tools_path.relative_to(REPO_ROOT)} ({tools_path.stat().st_size / 1024:.1f} KB)")

    # 2. Export Chop.glb and Mine.glb with exact animation clip names via temporary NLA track
    rig.data.pose_position = "POSE"
    orig_nla_mute = [(t, t.mute) for t in rig.animation_data.nla_tracks]
    for t in rig.animation_data.nla_tracks:
        t.mute = True

    for clip_name, frame_end in (("Chop", 25), ("Mine", 27)):
        act = bpy.data.actions[clip_name]
        rig.animation_data.action = None
        temp_track = rig.animation_data.nla_tracks.new()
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
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig

        out_path = SRC_MODELS_DIR / f"{clip_name}.glb"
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
        rig.animation_data.nla_tracks.remove(temp_track)
        print(f"[EXPORTED] {out_path.relative_to(REPO_ROOT)} ({out_path.stat().st_size / 1024:.1f} KB)")

    for t, was_muted in orig_nla_mute:
        t.mute = was_muted


def render_previews(
    rig: bpy.types.Object,
    hatchet: bpy.types.Object,
    pickaxe: bpy.types.Object,
    out_dir: Path,
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    if hasattr(scene.render.image_settings, "media_type"):
        scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"

    # Hide Sword/Bow and armor clutter so tools and silhouette read clearly.
    for hide_name in ("Sword", "Bow", "default_arrow", "Hood", "Shoulder Armor", "Arm Armor", "Arm Guard", "Knee Guard", "Shin Cloth", "Shin Cloth 2", "Arrow Box", "Arrow1"):
        obj = bpy.data.objects.get(hide_name)
        if obj:
            obj.hide_render = True
            obj.hide_viewport = True

    cam_data = bpy.data.cameras.new("ToolPreviewCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("ToolPreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    target = mathutils.Vector((0.0, 0.0, 1.0))
    direction = mathutils.Vector((-0.85, -1.0, 0.25)).normalized()
    cam_obj.location = target + direction * 3.1
    cam_obj.rotation_euler = (target - cam_obj.location).to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("hatchet_windup.png", "Chop", 8, hatchet, pickaxe),
        ("hatchet_impact.png", "Chop", 14, hatchet, pickaxe),
        ("pickaxe_windup.png", "Mine", 9, pickaxe, hatchet),
        ("pickaxe_impact.png", "Mine", 15, pickaxe, hatchet),
    ]
    rig.data.pose_position = "POSE"
    for filename, clip_name, frame, show_obj, hide_obj in shots:
        show_obj.hide_render = False
        show_obj.hide_viewport = False
        hide_obj.hide_render = True
        hide_obj.hide_viewport = True
        rig.animation_data.action = bpy.data.actions[clip_name]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        scene.render.filepath = str(out_dir / filename)
        bpy.ops.render.render(write_still=True)

    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


def main() -> None:
    args = parse_args()
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    rig = bpy.data.objects.get(RIG_NAME)
    if rig is None or rig.type != "ARMATURE":
        raise RuntimeError(f"Armature {RIG_NAME!r} not found.")

    weapon_col = bpy.data.collections.get(WEAPON_COLLECTION)
    if weapon_col is None:
        raise RuntimeError(f"Collection {WEAPON_COLLECTION!r} not found.")

    # Ensure Weapon collection is active & unhidden in ViewLayer for creation and export.
    lc_weapon = find_layer_collection(bpy.context.view_layer.layer_collection, WEAPON_COLLECTION)
    orig_exclude = lc_weapon.exclude if lc_weapon else False
    orig_col_hide_vp = weapon_col.hide_viewport
    if lc_weapon:
        lc_weapon.exclude = False
    weapon_col.hide_viewport = False

    sword_ref = bpy.data.objects.get("Sword")
    if sword_ref is None:
        raise RuntimeError("Reference object 'Sword' not found.")

    orig_action = rig.animation_data.action if rig.animation_data else None
    orig_frame = bpy.context.scene.frame_current
    orig_frame_end = bpy.context.scene.frame_end

    # Remove prior Hatchet/Pickaxe for idempotent reruns.
    for old_name in ("Hatchet", "Pickaxe"):
        old_obj = bpy.data.objects.get(old_name)
        if old_obj is not None:
            bpy.data.objects.remove(old_obj, do_unlink=True)
    for old_mesh_name in ("Hatchet", "Pickaxe"):
        old_mesh = bpy.data.meshes.get(old_mesh_name)
        if old_mesh is not None and old_mesh.users == 0:
            bpy.data.meshes.remove(old_mesh)

    base_pose = sample_base_pose_from_idle(rig)

    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    hatchet = build_hatchet(rig, sword_ref, weapon_col)
    pickaxe = build_pickaxe(rig, sword_ref, weapon_col)

    author_chop_and_mine_actions(rig, base_pose)

    # Save updated character .blend with Idle restored before running destructive export hides.
    rig.animation_data.action = orig_action or bpy.data.actions.get("Idle")
    bpy.context.scene.frame_end = orig_frame_end
    bpy.context.scene.frame_set(orig_frame)
    bpy.context.view_layer.update()

    if not args.no_save:
        bpy.ops.wm.save_mainfile()
        print("[SAVED] Updated character .blend file.")

    export_source_glbs(rig, hatchet, pickaxe)

    if args.render_preview:
        render_previews(rig, hatchet, pickaxe, args.render_preview.resolve())

    if lc_weapon:
        lc_weapon.exclude = orig_exclude
    weapon_col.hide_viewport = orig_col_hide_vp


if __name__ == "__main__":
    main()
