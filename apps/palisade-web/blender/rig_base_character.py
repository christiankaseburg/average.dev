"""Prepares, separates, rigs, and animates Palisade's generated 1.7m base character.

Reads (non-destructively):
  - apps/palisade-web/assets/development/characters/base_character.blend

Separates the loincloth/wrap skirt UV islands into a swappable default legs slot mesh
(`BaseCharacter_Legs_Default`) under the shared armature (`BaseCharacter_RIG`), caps
the pelvis opening inside `BaseCharacter_Body` so future `legs` swaps have no holes,
assigns distinct normal-mapped materials (`Character_Skin` defaulting to tan `#DCAA82`
and `Character_Cloth` `#7A634B`), binds automatic weights with cross-limb cleanup, adds
`HandSocket.R`, and authors smooth 30 fps NLA animations (`Idle`, `Move`, `Attack`).

Outputs:
  - apps/palisade-web/assets/staging/characters/character_base.blend
  - apps/palisade-web/assets/staging/characters/character_base.glb
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

REPO_ROOT = Path(
    os.environ.get(
        "PALISADE_REPO",
        "/Users/christiankaseburg/Documents/projects/personal/average.dev",
    )
)
DEV_BLEND = (
    REPO_ROOT / "apps/palisade-web/assets/development/characters/base_character.blend"
)
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/characters"
STAGING_BLEND = STAGING_DIR / "character_base.blend"
STAGING_GLB = STAGING_DIR / "character_base.glb"

FPS = 30
TARGET_HEIGHT = 1.70
DEFAULT_SKIN_HEX = "#DCAA82"
DEFAULT_CLOTH_HEX = "#7A634B"

# UV islands belonging exclusively to the loincloth wrap, waistband, and knot ties.
CLOTH_UV_ISLANDS = {
    14, 15, 20, 21, 22, 23, 24, 25, 26, 27,
    29, 32, 35, 36, 37, 38, 42, 43, 45, 46,
    50, 51, 52, 53, 54, 55, 56, 57,
}

# Humanoid A-pose armature aligned to base_character.blend (Z-up, facing -Y, +X = Left).
BONE_SPECS = [
    ("root", None, (0.0, 0.0, 0.0), (0.0, 0.0, 0.14)),
    ("hips", "root", (0.0, 0.0, 0.84), (0.0, 0.0, 0.96)),
    ("spine", "hips", (0.0, 0.0, 0.96), (0.0, 0.0, 1.15)),
    ("chest", "spine", (0.0, 0.0, 1.15), (0.0, 0.0, 1.38)),
    ("head", "chest", (0.0, -0.005, 1.40), (0.0, -0.015, 1.67)),
    ("upper_arm.L", "chest", (0.210, 0.030, 1.335), (0.292, 0.047, 1.055)),
    ("forearm.L", "upper_arm.L", (0.292, 0.047, 1.055), (0.344, -0.014, 0.848)),
    ("hand.L", "forearm.L", (0.344, -0.014, 0.848), (0.356, -0.025, 0.762)),
    ("fingers_prox.L", "hand.L", (0.356, -0.025, 0.762), (0.358, -0.028, 0.714)),
    ("fingers_dist.L", "fingers_prox.L", (0.358, -0.028, 0.714), (0.346, -0.032, 0.666)),
    ("thumb.L", "hand.L", (0.326, -0.055, 0.795), (0.304, -0.095, 0.728)),
    ("upper_arm.R", "chest", (-0.210, 0.030, 1.335), (-0.292, 0.047, 1.055)),
    ("forearm.R", "upper_arm.R", (-0.292, 0.047, 1.055), (-0.344, -0.014, 0.848)),
    ("hand.R", "forearm.R", (-0.344, -0.014, 0.848), (-0.356, -0.025, 0.762)),
    ("fingers_prox.R", "hand.R", (-0.356, -0.025, 0.762), (-0.358, -0.028, 0.714)),
    ("fingers_dist.R", "fingers_prox.R", (-0.358, -0.028, 0.714), (-0.346, -0.032, 0.666)),
    ("thumb.R", "hand.R", (-0.326, -0.055, 0.795), (-0.304, -0.095, 0.728)),
    ("thigh.L", "hips", (0.115, 0.0, 0.840), (0.140, 0.004, 0.465)),
    ("shin.L", "thigh.L", (0.140, 0.004, 0.465), (0.169, 0.051, 0.102)),
    ("foot.L", "shin.L", (0.169, 0.051, 0.102), (0.205, -0.105, 0.025)),
    ("thigh.R", "hips", (-0.115, 0.0, 0.840), (-0.140, 0.004, 0.465)),
    ("shin.R", "thigh.R", (-0.140, 0.004, 0.465), (-0.169, 0.051, 0.102)),
    ("foot.R", "shin.R", (-0.169, 0.051, 0.102), (-0.205, -0.105, 0.025)),
]

CLOTH_ALLOWED_BONES = {"hips", "thigh.L", "thigh.R"}
ARM_BONES = {
    "upper_arm.L", "forearm.L", "hand.L",
    "fingers_prox.L", "fingers_dist.L", "thumb.L",
    "upper_arm.R", "forearm.R", "hand.R",
    "fingers_prox.R", "fingers_dist.R", "thumb.R",
}
LEG_BONES = {
    "thigh.L", "shin.L", "foot.L",
    "thigh.R", "shin.R", "foot.R",
}


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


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


def separate_loincloth(
    source_obj: bpy.types.Object,
    skin_mat: bpy.types.Material,
    cloth_mat: bpy.types.Material,
) -> tuple[bpy.types.Object, bpy.types.Object]:
    bm = bmesh.new()
    bm.from_mesh(source_obj.data)
    islands = compute_uv_islands(bm)

    for idx, isl in enumerate(islands):
        mat_idx = 1 if idx in CLOTH_UV_ISLANDS else 0
        for face in isl:
            face.material_index = mat_idx

    source_obj.data.materials.clear()
    source_obj.data.materials.append(skin_mat)
    source_obj.data.materials.append(cloth_mat)
    bm.to_mesh(source_obj.data)
    bm.free()
    source_obj.data.update()

    # Build separate cloth object directly via bmesh (safe in both CLI and live Blender).
    bm_cloth = bmesh.new()
    bm_cloth.from_mesh(source_obj.data)
    cloth_del = [f for f in bm_cloth.faces if f.material_index != 1]
    bmesh.ops.delete(bm_cloth, geom=cloth_del, context="FACES")
    loose_verts_c = [v for v in bm_cloth.verts if not v.link_faces]
    if loose_verts_c:
        bmesh.ops.delete(bm_cloth, geom=loose_verts_c, context="VERTS")

    cloth_mesh = bpy.data.meshes.new("BaseCharacter_Legs_Default")
    bm_cloth.to_mesh(cloth_mesh)
    bm_cloth.free()
    cloth_obj = bpy.data.objects.new("BaseCharacter_Legs_Default", cloth_mesh)
    bpy.context.scene.collection.objects.link(cloth_obj)
    cloth_obj.matrix_world = source_obj.matrix_world.copy()

    bm_body = bmesh.new()
    bm_body.from_mesh(source_obj.data)
    body_del = [f for f in bm_body.faces if f.material_index == 1]
    bmesh.ops.delete(bm_body, geom=body_del, context="FACES")
    loose_verts_b = [v for v in bm_body.verts if not v.link_faces]
    if loose_verts_b:
        bmesh.ops.delete(bm_body, geom=loose_verts_b, context="VERTS")
    bm_body.to_mesh(source_obj.data)
    bm_body.free()

    body_obj = source_obj
    body_obj.name = "BaseCharacter_Body"
    body_obj.data.name = "BaseCharacter_Body"

    body_obj.data.materials.clear()
    body_obj.data.materials.append(skin_mat)
    cloth_obj.data.materials.clear()
    cloth_obj.data.materials.append(cloth_mat)

    for obj in (body_obj, cloth_obj):
        for poly in obj.data.polygons:
            poly.use_smooth = True
        obj.data.update()

    return body_obj, cloth_obj


def cap_pelvis_interior(body_obj: bpy.types.Object) -> int:
    """Adds a smooth skin-toned pelvis core tucked inside the loincloth on BaseCharacter_Body."""
    bm = bmesh.new()
    bm.from_mesh(body_obj.data)
    uv_layer = bm.loops.layers.uv.active

    # Build a smooth tapered pelvis shell + inner upper-thigh sockets tucked inside the wrap.
    def add_ring(z: float, rx: float, ry: float, cy: float = -0.01, segs: int = 12):
        verts = []
        for i in range(segs):
            a = (i / segs) * math.tau
            verts.append(bm.verts.new((math.cos(a) * rx, cy + math.sin(a) * ry, z)))
        return verts

    def loft(r0, r1):
        faces = []
        n = len(r0)
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.smooth = True
            f.material_index = 0
            for loop in f.loops:
                loop[uv_layer].uv = (0.02, 0.02)
            faces.append(f)
        return faces

    def cap_ring(ring, flip: bool = False):
        verts = list(reversed(ring)) if flip else ring
        f = bm.faces.new(verts)
        f.smooth = True
        f.material_index = 0
        for loop in f.loops:
            loop[uv_layer].uv = (0.02, 0.02)
        return f

    # Central pelvis core recessed cleanly inside the waistband (Z=0.945) down to groin (Z=0.735)
    rings = [
        add_ring(0.735, 0.080, 0.056, cy=-0.005, segs=12),
        add_ring(0.800, 0.104, 0.068, cy=-0.005, segs=12),
        add_ring(0.875, 0.114, 0.072, cy=-0.006, segs=12),
        add_ring(0.945, 0.112, 0.070, cy=-0.008, segs=12),
    ]
    added_faces = 0
    for idx in range(len(rings) - 1):
        added_faces += len(loft(rings[idx], rings[idx + 1]))
    cap_ring(rings[0], flip=True)
    cap_ring(rings[-1], flip=False)
    added_faces += 2

    # Compact upper-thigh plugs connecting hips down into the separated thigh tops
    for sx in (1.0, -1.0):
        t0 = []
        t1 = []
        for i in range(10):
            a = (i / 10) * math.tau
            t0.append(
                bm.verts.new((sx * 0.100 + math.cos(a) * 0.050, -0.004 + math.sin(a) * 0.054, 0.680))
            )
            t1.append(
                bm.verts.new((sx * 0.102 + math.cos(a) * 0.056, -0.004 + math.sin(a) * 0.060, 0.835))
            )
        added_faces += len(loft(t0, t1))
        cap_ring(t0, flip=True)
        cap_ring(t1, flip=False)
        added_faces += 2

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(body_obj.data)
    bm.free()
    body_obj.data.validate(verbose=False)
    body_obj.data.update()
    return added_faces


def build_armature(scene: bpy.types.Scene) -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("BaseCharacter_RIG")
    arm_obj = bpy.data.objects.new("BaseCharacter_RIG", arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, parent_name, head, tail in BONE_SPECS:
        eb = arm_data.edit_bones.new(bone_name)
        eb.head = head
        eb.tail = tail
        if parent_name:
            eb.parent = arm_data.edit_bones[parent_name]
        y_axis = (Vector(tail) - Vector(head)).normalized()
        z_axis = Vector((1.0, 0.0, 0.0)).cross(y_axis)
        eb.align_roll(z_axis)
    bpy.ops.object.mode_set(mode="OBJECT")

    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"

    return arm_obj


def attach_socket(scene: bpy.types.Scene, arm_obj: bpy.types.Object) -> bpy.types.Object:
    socket = bpy.data.objects.new("HandSocket.R", None)
    socket.empty_display_type = "ARROWS"
    socket.empty_display_size = 0.12
    scene.collection.objects.link(socket)
    socket.parent = arm_obj
    socket.parent_type = "BONE"
    socket.parent_bone = "hand.R"
    # Positioned at right palm center (slightly forward/inward from hand.R tail).
    socket.location = (0.015, -0.02, 0.0)
    return socket


def bind_automatic_weights(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")


def _nearest_bone_name(
    co: Vector,
    arm_obj: bpy.types.Object,
    allowed: set[str] | None = None,
) -> str:
    best_name = "hips"
    best_dist = float("inf")
    for bone in arm_obj.data.bones:
        if bone.name == "root":
            continue
        if allowed is not None and bone.name not in allowed:
            continue
        a = arm_obj.matrix_world @ bone.head_local
        b = arm_obj.matrix_world @ bone.tail_local
        ab = b - a
        denom = ab.length_squared
        t = max(0.0, min(1.0, (co - a).dot(ab) / denom)) if denom > 1e-8 else 0.0
        closest = a + ab * t
        dist = (co - closest).length
        if dist < best_dist:
            best_dist = dist
            best_name = bone.name
    return best_name


def clean_and_normalize_weights(
    mesh_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    is_cloth: bool,
) -> dict:
    groups_by_name = {vg.name: vg for vg in mesh_obj.vertex_groups}
    groups_by_index = {vg.index: vg.name for vg in mesh_obj.vertex_groups}

    # Ensure root never carries vertex weights
    if "root" in groups_by_name:
        root_vg = groups_by_name["root"]
        root_vg.remove([v.index for v in mesh_obj.data.vertices])

    reassigned = 0
    for vert in mesh_obj.data.vertices:
        world_co = mesh_obj.matrix_world @ vert.co
        # Remove disallowed cross-limb weights
        to_remove: list[int] = []
        for g in vert.groups:
            bname = groups_by_index.get(g.group, "")
            if is_cloth and bname not in CLOTH_ALLOWED_BONES:
                to_remove.append(g.group)
            elif not is_cloth:
                if abs(world_co.x) > 0.23 and 0.62 <= world_co.z <= 1.32:
                    if bname not in ARM_BONES and bname != "chest":
                        to_remove.append(g.group)
                elif world_co.z < 0.62:
                    if bname in ARM_BONES or bname in {"chest", "spine", "head"}:
                        to_remove.append(g.group)
        for gid in to_remove:
            mesh_obj.vertex_groups[gid].remove([vert.index])

        # Keep top 4 influences only (glTF limit) and ensure nonzero normalized total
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
            allowed = CLOTH_ALLOWED_BONES if is_cloth else None
            fallback_bone = _nearest_bone_name(world_co, arm_obj, allowed)
            groups_by_name[fallback_bone].add([vert.index], 1.0, "REPLACE")
            reassigned += 1
        elif abs(total - 1.0) > 1e-4:
            for gid, w in remaining:
                mesh_obj.vertex_groups[gid].add([vert.index], w / total, "REPLACE")

    # Refine hand/finger/thumb weights explicitly so closed fists deform cleanly.
    if not is_cloth:
        for vert in mesh_obj.data.vertices:
            world_co = mesh_obj.matrix_world @ vert.co
            if abs(world_co.x) <= 0.285 or world_co.z >= 0.85:
                continue
            side = "L" if world_co.x > 0 else "R"
            for g in list(vert.groups):
                mesh_obj.vertex_groups[g.group].remove([vert.index])

            z = world_co.z
            y = world_co.y
            ax = abs(world_co.x)
            weights: dict[str, float] = {}
            if ax < 0.326 and y < -0.064 and 0.720 <= z <= 0.812:
                # Thumb vertices strictly inward/forward/above fingertips
                t_blend = max(0.0, min(1.0, (0.812 - z) / 0.032))
                weights[f"thumb.{side}"] = max(0.30, t_blend)
                if t_blend < 1.0:
                    weights[f"hand.{side}"] = 1.0 - t_blend
            elif z < 0.718:
                # Distal finger segments (all four fingers including index tip)
                d_blend = max(0.0, min(1.0, (0.724 - z) / 0.020))
                weights[f"fingers_dist.{side}"] = max(0.65, d_blend)
                if d_blend < 1.0:
                    weights[f"fingers_prox.{side}"] = 1.0 - d_blend
            elif 0.718 <= z < 0.768:
                # Proximal finger segments blended smoothly into knuckles/palm
                p_blend = max(0.0, min(1.0, (0.770 - z) / 0.026))
                weights[f"fingers_prox.{side}"] = max(0.50, p_blend)
                if p_blend < 1.0:
                    weights[f"hand.{side}"] = 1.0 - p_blend
            else:
                # Palm blended smoothly into wrist/forearm (Z ~ 0.845)
                w_blend = max(0.0, min(1.0, (z - 0.825) / 0.025))
                weights[f"hand.{side}"] = max(0.25, 1.0 - w_blend)
                if w_blend > 0.0:
                    weights[f"forearm.{side}"] = w_blend

            total = sum(weights.values())
            for bname, w in weights.items():
                if w > 1e-4 and bname in groups_by_name:
                    groups_by_name[bname].add([vert.index], w / total, "REPLACE")

    # Verify zero unweighted vertices
    unweighted = sum(
        1 for v in mesh_obj.data.vertices if sum(g.weight for g in v.groups) < 1e-4
    )
    return {"verts": len(mesh_obj.data.vertices), "reassigned": reassigned, "unweighted": unweighted}


def set_bezier_auto_clamped(action: bpy.types.Action) -> None:
    if hasattr(action, "fcurves"):
        fcurves = action.fcurves
    elif hasattr(action, "layers"):
        fcurves = [
            fc
            for layer in action.layers
            for strip in layer.strips
            for cb in getattr(strip, "channelbags", [])
            for fc in cb.fcurves
        ]
    else:
        return
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def add_clip(
    arm_obj: bpy.types.Object,
    clip_name: str,
    frame_count: int,
    pose_fn,
    step: int = 2,
    loop: bool = True,
) -> bpy.types.Action:
    ad = arm_obj.animation_data_create()
    action = bpy.data.actions.new(f"{arm_obj.name}_{clip_name}")
    ad.action = action

    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)

    frames = list(range(0, frame_count, step))
    if frames[-1] != frame_count:
        frames.append(frame_count)

    for frame in frames:
        t = frame / frame_count
        if loop and frame == frame_count:
            t = 0.0
        pose = pose_fn(t)
        for pb in arm_obj.pose.bones:
            data = pose.get(pb.name, {})
            pb.rotation_euler = data.get("rot", (0.0, 0.0, 0.0))
            pb.location = data.get("loc", (0.0, 0.0, 0.0))
            pb.keyframe_insert("rotation_euler", frame=frame + 1)
            pb.keyframe_insert("location", frame=frame + 1)

    set_bezier_auto_clamped(action)

    track = ad.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, action)
    strip.name = clip_name
    if hasattr(strip, "action_slot") and len(action.slots) > 0:
        strip.action_slot = action.slots[0]

    ad.action = None
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    return action


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    u = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return u * u * (3.0 - 2.0 * u)


def lerp(a: float, b: float, u: float) -> float:
    return a + (b - a) * u


def fist_pose(side: str, curl: float) -> dict:
    """Returns finger and thumb curl rotations (0 = relaxed open, 1 = clenched fist)."""
    c = max(0.0, min(1.0, curl))
    sign = 1.0 if side == "L" else -1.0
    return {
        f"fingers_prox.{side}": {"rot": (0.0, 0.0, sign * 1.50 * c)},
        f"fingers_dist.{side}": {"rot": (0.0, 0.0, sign * 1.55 * c)},
        f"thumb.{side}": {"rot": (1.10 * c, 0.0, sign * 1.35 * c)},
    }


def pose_idle(t: float) -> dict:
    # Subtle breathing, relaxed arms tucked slightly inward from A-pose, gentle weight shift.
    s = math.sin(t * math.tau)
    s2 = math.sin(t * math.tau * 2.0)
    pose = {
        "hips": {"loc": (0.008 * s, 0.0, 0.010 * s), "rot": (0.01, 0.025 * s, 0.0)},
        "spine": {"rot": (0.025 + 0.016 * s, 0.0, 0.0)},
        "chest": {"rot": (0.015 + 0.022 * s, -0.028 * s, 0.0)},
        "head": {"rot": (-0.022 - 0.014 * s, 0.035 * s, 0.0)},
        "upper_arm.L": {"rot": (-0.04 + 0.035 * s, 0.0, 0.16 + 0.015 * s2)},
        "forearm.L": {"rot": (-0.22 - 0.035 * s, 0.0, 0.0)},
        "hand.L": {"rot": (0.0, 0.0, 0.04)},
        "upper_arm.R": {"rot": (-0.04 - 0.035 * s, 0.0, -0.16 - 0.015 * s2)},
        "forearm.R": {"rot": (-0.22 + 0.035 * s, 0.0, 0.0)},
        "hand.R": {"rot": (0.0, 0.0, -0.04)},
        "thigh.L": {"rot": (-0.025 + 0.018 * s, 0.0, 0.03)},
        "shin.L": {"rot": (0.055 - 0.018 * s, 0.0, 0.0)},
        "foot.L": {"rot": (-0.03, 0.0, 0.0)},
        "thigh.R": {"rot": (-0.025 - 0.018 * s, 0.0, -0.03)},
        "shin.R": {"rot": (0.055 + 0.018 * s, 0.0, 0.0)},
        "foot.R": {"rot": (-0.03, 0.0, 0.0)},
    }
    pose.update(fist_pose("L", 0.25))
    pose.update(fist_pose("R", 0.25))
    return pose


def pose_move(t: float) -> dict:
    # Smooth athletic jog cycle with hip bob, torso counter-twist, knee bend, and ankle roll.
    phase = t * math.tau
    stride = math.sin(phase)
    cos_p = math.cos(phase)
    bounce = abs(cos_p)

    knee_l = max(0.0, -cos_p) * 0.78 + 0.10
    knee_r = max(0.0, cos_p) * 0.78 + 0.10
    thigh_l = -0.58 * stride
    thigh_r = 0.58 * stride
    foot_l = -0.22 * stride + (0.20 if cos_p < 0 else -0.12)
    foot_r = 0.22 * stride + (0.20 if cos_p > 0 else -0.12)

    pose = {
        "hips": {"loc": (0.0, 0.0, 0.048 * bounce - 0.018), "rot": (0.07, -0.11 * stride, 0.0)},
        "spine": {"rot": (0.10, 0.08 * stride, 0.0)},
        "chest": {"rot": (0.06, 0.13 * stride, 0.0)},
        "head": {"rot": (-0.13, -0.06 * stride, 0.0)},
        "thigh.L": {"rot": (thigh_l, 0.0, 0.04)},
        "shin.L": {"rot": (knee_l, 0.0, 0.0)},
        "foot.L": {"rot": (foot_l, 0.0, 0.0)},
        "thigh.R": {"rot": (thigh_r, 0.0, -0.04)},
        "shin.R": {"rot": (knee_r, 0.0, 0.0)},
        "foot.R": {"rot": (foot_r, 0.0, 0.0)},
        "upper_arm.L": {"rot": (0.56 * stride, 0.0, 0.16)},
        "forearm.L": {"rot": (-0.72 - 0.28 * max(0.0, -stride), 0.0, 0.0)},
        "hand.L": {"rot": (-0.08, 0.0, 0.04)},
        "upper_arm.R": {"rot": (-0.56 * stride, 0.0, -0.16)},
        "forearm.R": {"rot": (-0.72 - 0.28 * max(0.0, stride), 0.0, 0.0)},
        "hand.R": {"rot": (-0.08, 0.0, -0.04)},
    }
    pose.update(fist_pose("L", 0.78))
    pose.update(fist_pose("R", 0.78))
    return pose


def pose_attack(t: float) -> dict:
    # Kinetic right cross punch (24 frames @ 30 fps = 0.8s):
    # 0.00 -> 0.28: guard & chamber, both fists clench tightly
    # 0.28 -> 0.48: explosive right cross straight forward (-Y) with pronated fist
    # 0.48 -> 0.60: brief crisp impact hold
    # 0.60 -> 1.00: smooth retraction & fist relaxation back to ready stance
    if t < 0.28:
        u = smoothstep(0.0, 0.28, t)
        curl = lerp(0.25, 1.0, smoothstep(0.0, 0.20, t))
        hips_z = lerp(0.0, -0.055, u)
        hips_lean = lerp(0.0, 0.04, u)
        twist = lerp(0.0, -0.55, u)
        arm_r_x = lerp(-0.04, 0.20, u)
        arm_r_z = lerp(-0.16, 0.25, u)
        fore_r_x = lerp(-0.22, -1.80, u)
        fore_r_y = lerp(0.0, -0.25, u)
        arm_l_x = lerp(-0.04, -0.72, u)
        arm_l_z = lerp(0.16, 0.24, u)
        fore_l_x = lerp(-0.22, -1.55, u)
        step_l = lerp(0.0, -0.28, u)
        step_r = lerp(0.0, 0.24, u)
    elif t < 0.48:
        u = smoothstep(0.28, 0.48, t)
        curl = 1.0
        hips_z = lerp(-0.055, -0.042, u)
        hips_lean = lerp(0.04, 0.20, u)
        twist = lerp(-0.55, 0.62, u)
        arm_r_x = lerp(0.20, -1.62, u)
        arm_r_z = lerp(0.25, -0.08, u)
        fore_r_x = lerp(-1.80, -0.08, u)
        fore_r_y = lerp(-0.25, -1.52, u)
        arm_l_x = lerp(-0.72, -0.22, u)
        arm_l_z = lerp(0.24, 0.30, u)
        fore_l_x = lerp(-1.55, -1.65, u)
        step_l = lerp(-0.28, -0.38, u)
        step_r = lerp(0.24, 0.34, u)
    elif t < 0.60:
        curl = 1.0
        hips_z = -0.042
        hips_lean = 0.20
        twist = 0.62
        arm_r_x = -1.62
        arm_r_z = -0.08
        fore_r_x = -0.08
        fore_r_y = -1.52
        arm_l_x = -0.22
        arm_l_z = 0.30
        fore_l_x = -1.65
        step_l = -0.38
        step_r = 0.34
    else:
        u = smoothstep(0.60, 1.0, t)
        curl = lerp(1.0, 0.25, u)
        hips_z = lerp(-0.042, 0.0, u)
        hips_lean = lerp(0.20, 0.0, u)
        twist = lerp(0.62, 0.0, u)
        arm_r_x = lerp(-1.62, -0.04, u)
        arm_r_z = lerp(-0.08, -0.16, u)
        fore_r_x = lerp(-0.08, -0.22, u)
        fore_r_y = lerp(-1.52, 0.0, u)
        arm_l_x = lerp(-0.22, -0.04, u)
        arm_l_z = lerp(0.30, 0.16, u)
        fore_l_x = lerp(-1.65, -0.22, u)
        step_l = lerp(-0.38, 0.0, u)
        step_r = lerp(0.34, 0.0, u)

    pose = {
        "hips": {
            "loc": (0.0, 0.0, hips_z),
            "rot": (hips_lean * 0.40, twist * 0.42, 0.0),
        },
        "spine": {"rot": (hips_lean * 0.55, twist * 0.46, 0.0)},
        "chest": {"rot": (hips_lean * 0.50, twist * 0.58, 0.0)},
        "head": {"rot": (-hips_lean * 0.72 + 0.06, -twist * 0.78, 0.0)},
        "upper_arm.R": {"rot": (arm_r_x, 0.0, arm_r_z)},
        "forearm.R": {"rot": (fore_r_x, fore_r_y, 0.0)},
        "hand.R": {"rot": (0.16 * curl, 0.0, 0.14 * curl)},
        "upper_arm.L": {"rot": (arm_l_x, 0.0, arm_l_z)},
        "forearm.L": {"rot": (fore_l_x, 0.0, 0.0)},
        "hand.L": {"rot": (0.12 * curl, 0.0, -0.10 * curl)},
        "thigh.L": {"rot": (step_l, 0.0, 0.03)},
        "shin.L": {"rot": (max(0.10, -step_l * 0.72), 0.0, 0.0)},
        "foot.L": {"rot": (-0.08 - step_l * 0.18, 0.0, 0.0)},
        "thigh.R": {"rot": (step_r, 0.0, -0.03)},
        "shin.R": {"rot": (0.16 + max(0.0, step_r * 0.42), 0.0, 0.0)},
        "foot.R": {"rot": (-0.12 - step_r * 0.12, 0.0, 0.0)},
    }
    pose.update(fist_pose("L", curl))
    pose.update(fist_pose("R", curl))
    return pose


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
    kwargs = {k: v for k, v in wanted.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**kwargs)
    return filepath.stat().st_size


def run(open_file: bool = True) -> dict:
    if open_file:
        bpy.ops.wm.open_mainfile(filepath=str(DEV_BLEND))
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    # Clean non-mesh clutter
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)

    source_obj = next(obj for obj in bpy.data.objects if obj.type == "MESH")
    base_mat = source_obj.data.materials[0]
    skin_mat = configure_material(base_mat, "Character_Skin", DEFAULT_SKIN_HEX, roughness=0.78)
    cloth_mat = configure_material(base_mat, "Character_Cloth", DEFAULT_CLOTH_HEX, roughness=0.90)

    body_obj, cloth_obj = separate_loincloth(source_obj, skin_mat, cloth_mat)
    pelvis_cap_faces = cap_pelvis_interior(body_obj)

    arm_obj = build_armature(scene)
    bind_automatic_weights(body_obj, arm_obj)
    bind_automatic_weights(cloth_obj, arm_obj)

    body_weights = clean_and_normalize_weights(body_obj, arm_obj, is_cloth=False)
    cloth_weights = clean_and_normalize_weights(cloth_obj, arm_obj, is_cloth=True)

    socket = attach_socket(scene, arm_obj)

    add_clip(arm_obj, "Idle", 60, pose_idle, step=4, loop=True)
    add_clip(arm_obj, "Move", 24, pose_move, step=2, loop=True)
    add_clip(arm_obj, "Attack", 24, pose_attack, step=2, loop=False)

    # Mute NLA tracks and reset to rest pose for clean default viewport & GLB export.
    scene.frame_start = 1
    scene.frame_end = 61
    scene.frame_set(1)
    for track in arm_obj.animation_data.nla_tracks:
        track.mute = True
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    try:
        bpy.ops.outliner.orphans_purge(
            do_local_ids=True, do_linked_ids=True, do_recursive=True
        )
    except Exception:
        pass

    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(STAGING_BLEND), compress=True)
    glb_bytes = export_glb([arm_obj, body_obj, cloth_obj, socket], STAGING_GLB)

    def count_tris(mesh_data) -> int:
        return sum(max(0, len(p.vertices) - 2) for p in mesh_data.polygons)

    summary = {
        "body_tris": count_tris(body_obj.data),
        "cloth_tris": count_tris(cloth_obj.data),
        "pelvis_cap_faces": pelvis_cap_faces,
        "bones": len(arm_obj.data.bones),
        "nla_tracks": [t.name for t in arm_obj.animation_data.nla_tracks],
        "body_weights": body_weights,
        "cloth_weights": cloth_weights,
        "socket": socket.name,
        "glb_bytes": glb_bytes,
        "staging_blend": str(STAGING_BLEND),
        "staging_glb": str(STAGING_GLB),
    }
    print("[BASE_CHARACTER_BUILT] " + json.dumps(summary))
    return summary


if __name__ == "__main__":
    run()
