"""Procedural rigged & animated Survivor NPC kit generator for Palisade.

Builds and exports 4 animated GLBs to apps/palisade-web/assets/staging/npcs/:
  1. npc_tower_archer   (~1.70m, derived from character_base.blend 52-bone SmartRigArmature,
                         hooded watchman gear + embedded recurve bow with draw anchors,
                         clips: Idle, Attack_Bow_Shot)
  2. npc_raider_goblin  (~1.50m, continuous-skin low-poly horned raider with bronze cleaver,
                         clips: Idle, Run, Attack_1, Death)
  3. npc_siege_brute    (~1.94m, continuous-skin bronze-armored siege breacher with maul + shield,
                         clips: Idle, Run, Attack_1, Death)
  4. npc_minotaur_boss  (~2.86m, continuous-skin towering Minotaur Warlord with horns, pauldrons,
                         ember eyes, and obsidian greataxe,
                         clips: Idle, Run, Attack_1, Special_Attack, Death)

Key features:
  - Continuous multi-ring tubular limbs & torso with blended joint vertex weights so shoulders,
    elbows, wrists, hips, knees, and ankles NEVER disconnect or show gaps during extreme swings.
  - True parent-inherited hierarchical local-delta baking so unkeyed child bones (hands, weapons,
    head, feet) follow parent arcs naturally with zero wrist counter-rotation snap.
  - Blender 5.x slotted Action API + AUTO_CLAMPED Bezier curves + quaternion hemisphere continuity.

Usage:
  blender --background --python-exit-code 1 --python apps/palisade-web/blender/build_survivor_npcs.py
"""

from __future__ import annotations

import math
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
from mathutils import Euler, Matrix, Quaternion, Vector  # type: ignore[import-not-found]

REPO_ROOT = (
    Path(__file__).resolve().parents[3]
    if "__file__" in globals()
    else Path("/Users/christiankaseburg/Documents/projects/personal/average.dev")
)
CHAR_BASE_BLEND = REPO_ROOT / "apps/palisade-web/assets/staging/characters/character_base.blend"
ITEMS_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/items"
DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/npcs"
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/npcs"
FPS = 30

WeightList = list[tuple[str, float]]
RingSpec = tuple[tuple[float, float, float], float, float, int, WeightList]


def hex_to_linear_rgba(hex_str: str) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")

    def srgb_to_lin(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (
        srgb_to_lin(int(h[0:2], 16) / 255.0),
        srgb_to_lin(int(h[2:4], 16) / 255.0),
        srgb_to_lin(int(h[4:6], 16) / 255.0),
        1.0,
    )


def make_material(
    name: str,
    hex_color: str,
    roughness: float = 0.82,
    metallic: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgba = hex_to_linear_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.25
    if emission_hex and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_to_linear_rgba(emission_hex)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = rgba
    return mat


def assign_action(arm_obj: bpy.types.Object, action: bpy.types.Action) -> None:
    ad = arm_obj.animation_data_create()
    ad.action = action
    if hasattr(ad, "action_slot") and hasattr(action, "slots") and len(action.slots) > 0:
        ad.action_slot = action.slots[0]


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


def set_bezier_auto_clamped(action: bpy.types.Action) -> None:
    for fc in get_action_fcurves(action):
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
        fc.update()


def record_weights(
    wmap: dict[bmesh.types.BMVert, WeightList],
    verts: list[bmesh.types.BMVert],
    weights: WeightList | str,
) -> None:
    wlist: WeightList = [(weights, 1.0)] if isinstance(weights, str) else list(weights)
    for v in verts:
        wmap[v] = wlist


def add_box(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_index: int,
    weights: WeightList | str,
    rot_euler: tuple[float, float, float] | None = None,
) -> list[bmesh.types.BMVert]:
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_index
    record_weights(wmap, verts, weights)
    return verts


def add_box_transformed(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    parent_mat: Matrix,
    local_center: tuple[float, float, float],
    size: tuple[float, float, float],
    mat_index: int,
    weights: WeightList | str,
    local_rot: tuple[float, float, float] | None = None,
) -> list[bmesh.types.BMVert]:
    mat = parent_mat @ Matrix.Translation(local_center)
    if local_rot is not None:
        mat = mat @ Euler(local_rot, "XYZ").to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_index
    record_weights(wmap, verts, weights)
    return verts


def add_cone(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    center: tuple[float, float, float],
    r1: float,
    r2: float,
    depth: float,
    segments: int,
    mat_index: int,
    weights: WeightList | str,
    rot_euler: tuple[float, float, float] | None = None,
) -> list[bmesh.types.BMVert]:
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ Euler(rot_euler, "XYZ").to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=True,
        segments=segments,
        radius1=r1,
        radius2=r2,
        depth=depth,
        matrix=mat,
    )
    verts = ret["verts"]
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_index
    record_weights(wmap, verts, weights)
    return verts


def add_sphere(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    center: tuple[float, float, float],
    scale: tuple[float, float, float],
    mat_index: int,
    weights: WeightList | str,
    subdivisions: int = 1,
) -> list[bmesh.types.BMVert]:
    mat = Matrix.Translation(center) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0, matrix=mat)
    verts = ret["verts"]
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_index
    record_weights(wmap, verts, weights)
    return verts


def _compute_ring_axes(tangent: Vector, fallback_fwd: Vector) -> tuple[Vector, Vector]:
    t = tangent.normalized()
    ref = fallback_fwd
    if abs(t.dot(ref)) > 0.92:
        ref = Vector((1.0, 0.0, 0.0))
    side = t.cross(ref).normalized()
    fwd = side.cross(t).normalized()
    return side, fwd


def add_skinned_tube(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    rings: list[RingSpec],
    segments: int = 8,
    cap_start: bool = True,
    cap_end: bool = True,
    axis_hint: tuple[float, float, float] = (0.0, -1.0, 0.0),
) -> None:
    """Lofts a continuous faceted low-poly tube through `rings`, assigning per-ring
    multi-bone vertex weights so articulations bend cleanly without gaps or floating boxes.

    Each ring tuple: `(center_xyz, rx_side, ry_fwd, mat_index, weights)`.
    """
    n = len(rings)
    centers = [Vector(r[0]) for r in rings]
    hint = Vector(axis_hint).normalized()
    ring_verts: list[list[bmesh.types.BMVert]] = []

    prev_side: Vector | None = None
    for i, (_, rx, ry, _, weights) in enumerate(rings):
        if i == 0:
            tangent = centers[1] - centers[0]
        elif i == n - 1:
            tangent = centers[-1] - centers[-2]
        else:
            tangent = centers[i + 1] - centers[i - 1]
        if tangent.length < 1e-5:
            tangent = Vector((0.0, 0.0, 1.0))

        side, fwd = _compute_ring_axes(tangent, hint)
        if prev_side is not None and side.dot(prev_side) < 0.0:
            side = -side
            fwd = -fwd
        prev_side = side

        verts: list[bmesh.types.BMVert] = []
        for s in range(segments):
            ang = (s / segments) * math.tau + (math.pi / segments)
            pos = centers[i] + side * (math.cos(ang) * rx) + fwd * (math.sin(ang) * ry)
            v = bm.verts.new(pos)
            verts.append(v)
        record_weights(wmap, verts, weights)
        ring_verts.append(verts)

    for i in range(n - 1):
        r0 = ring_verts[i]
        r1 = ring_verts[i + 1]
        mat_idx = rings[i][3]
        for s in range(segments):
            sn = (s + 1) % segments
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            f.material_index = mat_idx

    if cap_start:
        f = bm.faces.new(list(reversed(ring_verts[0])))
        f.material_index = rings[0][3]
    if cap_end:
        f = bm.faces.new(ring_verts[-1])
        f.material_index = rings[-1][3]


def lerp3(
    a: tuple[float, float, float],
    b: tuple[float, float, float],
    t: float,
) -> tuple[float, float, float]:
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def add_continuous_arm(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    side: str,
    shoulder: tuple[float, float, float],
    elbow: tuple[float, float, float],
    wrist: tuple[float, float, float],
    hand_tip: tuple[float, float, float],
    radii: tuple[float, float, float, float],  # (deltoid, bicep/elbow, forearm, fist)
    mats: tuple[int, int, int],  # (upper_mat, forearm_mat, hand_mat)
    chest_inset_x: float = 0.08,
) -> None:
    """Builds a single continuous multi-ring arm starting *inside* the torso shoulder socket
    with 3 blended elbow rings and 2 blended wrist rings so swings never crack or detach."""
    sx = 1.0 if side == "L" else -1.0
    ua = f"UpperArm.{side}"
    fa = f"ForeArm.{side}"
    ha = f"Hand.{side}"
    r_delt, r_elb, r_fa, r_fist = radii
    m_up, m_fa, m_ha = mats

    socket_in = (shoulder[0] - sx * chest_inset_x, shoulder[1], shoulder[2] - 0.01)
    rings: list[RingSpec] = [
        # Embedded inside chest so shoulder never opens even when raised 160°
        (socket_in, r_delt * 0.92, r_delt * 0.92, m_up, [("Chest", 0.72), (ua, 0.28)]),
        (shoulder, r_delt * 1.05, r_delt * 1.02, m_up, [("Chest", 0.28), (ua, 0.72)]),
        (lerp3(shoulder, elbow, 0.42), r_delt * 0.90, r_delt * 0.90, m_up, [(ua, 1.0)]),
        # 3-ring elbow articulation
        (lerp3(shoulder, elbow, 0.84), r_elb * 0.98, r_elb * 0.95, m_up, [(ua, 0.75), (fa, 0.25)]),
        (elbow, r_elb * 0.96, r_elb * 0.94, m_fa, [(ua, 0.50), (fa, 0.50)]),
        (lerp3(elbow, wrist, 0.16), r_fa * 1.02, r_fa * 0.98, m_fa, [(ua, 0.25), (fa, 0.75)]),
        # Forearm body
        (lerp3(elbow, wrist, 0.58), r_fa * 0.98, r_fa * 0.95, m_fa, [(fa, 1.0)]),
        # 2-ring wrist articulation
        (lerp3(elbow, wrist, 0.90), r_fa * 0.84, r_fa * 0.82, m_fa, [(fa, 0.65), (ha, 0.35)]),
        (wrist, r_fist * 0.92, r_fist * 0.88, m_ha, [(fa, 0.28), (ha, 0.72)]),
        # Fist / gauntlet
        (lerp3(wrist, hand_tip, 0.62), r_fist * 1.02, r_fist * 0.96, m_ha, [(ha, 1.0)]),
        (hand_tip, r_fist * 0.72, r_fist * 0.68, m_ha, [(ha, 1.0)]),
    ]
    add_skinned_tube(bm, wmap, rings, segments=6, cap_start=True, cap_end=True)


def add_continuous_leg(
    bm: bmesh.types.BMesh,
    wmap: dict[bmesh.types.BMVert, WeightList],
    side: str,
    hip: tuple[float, float, float],
    knee: tuple[float, float, float],
    ankle: tuple[float, float, float],
    toe: tuple[float, float, float],
    radii: tuple[float, float, float],  # (thigh, knee, shin)
    mats: tuple[int, int, int],  # (thigh_mat, shin_mat, boot_mat)
    boot_size: tuple[float, float, float],
) -> None:
    """Builds a continuous multi-ring leg embedded in the pelvis with blended knee & ankle rings."""
    ul = f"UpLeg.{side}"
    lg = f"Leg.{side}"
    ft = f"Foot.{side}"
    r_th, r_kn, r_sh = radii
    m_th, m_sh, m_bt = mats

    hip_in = (hip[0], hip[1], hip[2] + 0.05)
    rings: list[RingSpec] = [
        (hip_in, r_th * 1.02, r_th * 1.02, m_th, [("Hips", 0.60), (ul, 0.40)]),
        (lerp3(hip, knee, 0.22), r_th, r_th * 1.04, m_th, [(ul, 1.0)]),
        (lerp3(hip, knee, 0.62), r_th * 0.90, r_th * 0.94, m_th, [(ul, 1.0)]),
        # 3-ring knee articulation
        (lerp3(hip, knee, 0.86), r_kn * 1.02, r_kn * 0.98, m_th, [(ul, 0.72), (lg, 0.28)]),
        (knee, r_kn, r_kn, m_sh, [(ul, 0.50), (lg, 0.50)]),
        (lerp3(knee, ankle, 0.16), r_sh * 1.04, r_sh * 1.04, m_sh, [(ul, 0.28), (lg, 0.72)]),
        # Shin
        (lerp3(knee, ankle, 0.62), r_sh * 0.96, r_sh * 0.98, m_sh, [(lg, 1.0)]),
        # Ankle
        (ankle, r_sh * 0.88, r_sh * 0.92, m_bt, [(lg, 0.45), (ft, 0.55)]),
    ]
    add_skinned_tube(bm, wmap, rings, segments=6, cap_start=True, cap_end=True)

    # Sculpted grounded boot/hoof overlapped slightly over ankle
    bw, bd, bh = boot_size
    boot_cx = (ankle[0] + toe[0]) * 0.5
    boot_cy = (ankle[1] + toe[1]) * 0.5
    add_box(bm, wmap, (boot_cx, boot_cy, bh * 0.5), (bw, bd, bh), m_bt, ft)


def finalize_rigged_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    materials: list[bpy.types.Material],
    arm_obj: bpy.types.Object,
    wmap: dict[bmesh.types.BMVert, WeightList],
) -> bpy.types.Object:
    # Capture weights by BMVert identity BEFORE triangulation/conversion
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()

    weights_by_idx: dict[int, WeightList] = {}
    for v in bm.verts:
        wl = wmap.get(v)
        if wl:
            weights_by_idx[v.index] = wl

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = False

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for m in materials:
        obj.data.materials.append(m)

    groups: dict[str, bpy.types.VertexGroup] = {
        b.name: obj.vertex_groups.new(name=b.name) for b in arm_obj.data.bones
    }
    for vi, wl in weights_by_idx.items():
        if vi >= len(obj.data.vertices):
            continue
        total = sum(w for _, w in wl if w > 0.0)
        if total <= 1e-5:
            groups["Hips"].add([vi], 1.0, "REPLACE")
            continue
        for bname, w in wl:
            if bname in groups and w > 0.0:
                groups[bname].add([vi], w / total, "REPLACE")

    for v in obj.data.vertices:
        if sum(g.weight for g in v.groups) < 1e-4:
            groups["Hips"].add([v.index], 1.0, "REPLACE")

    obj.parent = arm_obj
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    return obj


def export_rigged_npc(
    npc_id: str,
    objs: list[bpy.types.Object],
    arm_obj: bpy.types.Object,
) -> dict:
    DEV_DIR.mkdir(parents=True, exist_ok=True)
    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    dev_blend = DEV_DIR / f"{npc_id}.blend"
    stage_blend = STAGING_DIR / f"{npc_id}.blend"
    stage_glb = STAGING_DIR / f"{npc_id}.glb"

    arm_obj.data.pose_position = "POSE"
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()

    bpy.ops.wm.save_as_mainfile(filepath=str(dev_blend), compress=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(stage_blend), compress=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    kwargs = {
        "filepath": str(stage_glb),
        "export_format": "GLB",
        "use_selection": True,
        "export_animations": True,
        "export_animation_mode": "NLA_TRACKS",
        "export_nla_strips": True,
        "export_anim_slide_to_zero": True,
        "export_skins": True,
        "export_def_bones": True,
        "export_force_sampling": True,
        "export_optimize_animation_size": True,
        "export_yup": True,
        "export_apply": False,
        "export_cameras": False,
        "export_lights": False,
    }
    bpy.ops.export_scene.gltf(**{k: v for k, v in kwargs.items() if k in valid_props})

    tris = sum(
        sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        for o in objs
        if o.type == "MESH"
    )
    clips = [t.name for t in arm_obj.animation_data.nla_tracks] if arm_obj.animation_data else []
    info = {
        "id": npc_id,
        "tris": tris,
        "clips": clips,
        "glbBytes": stage_glb.stat().st_size,
    }
    print(f"[NPC] Exported {stage_glb.name} | {info}")
    return info


def create_humanoid_armature(name: str, p: dict[str, tuple[float, float, float]]) -> bpy.types.Object:
    """Builds a clean 17-bone humanoid armature facing Blender -Y (glTF +Z)."""
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    def add_bone(
        bname: str,
        head: tuple[float, float, float],
        tail: tuple[float, float, float],
        parent: str | None = None,
    ):
        eb = arm_data.edit_bones.new(bname)
        eb.head = head
        eb.tail = tail
        if parent:
            eb.parent = arm_data.edit_bones[parent]
        return eb

    add_bone("Hips", p["hips"], p["spine"])
    add_bone("Spine", p["spine"], p["chest"], "Hips")
    add_bone("Chest", p["chest"], p["neck"], "Spine")
    add_bone("Neck", p["neck"], p["head"], "Chest")
    add_bone("Head", p["head"], p["head_top"], "Neck")

    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"UpperArm.{side}",
            (sx * p["shoulder_x"][0], p["shoulder_x"][1], p["shoulder_x"][2]),
            (sx * p["elbow_x"][0], p["elbow_x"][1], p["elbow_x"][2]),
            "Chest",
        )
        add_bone(
            f"ForeArm.{side}",
            (sx * p["elbow_x"][0], p["elbow_x"][1], p["elbow_x"][2]),
            (sx * p["hand_x"][0], p["hand_x"][1], p["hand_x"][2]),
            f"UpperArm.{side}",
        )
        add_bone(
            f"Hand.{side}",
            (sx * p["hand_x"][0], p["hand_x"][1], p["hand_x"][2]),
            (sx * p["hand_tip_x"][0], p["hand_tip_x"][1], p["hand_tip_x"][2]),
            f"ForeArm.{side}",
        )
        add_bone(
            f"UpLeg.{side}",
            (sx * p["hip_x"][0], p["hip_x"][1], p["hip_x"][2]),
            (sx * p["knee_x"][0], p["knee_x"][1], p["knee_x"][2]),
            "Hips",
        )
        add_bone(
            f"Leg.{side}",
            (sx * p["knee_x"][0], p["knee_x"][1], p["knee_x"][2]),
            (sx * p["ankle_x"][0], p["ankle_x"][1], p["ankle_x"][2]),
            f"UpLeg.{side}",
        )
        add_bone(
            f"Foot.{side}",
            (sx * p["ankle_x"][0], p["ankle_x"][1], p["ankle_x"][2]),
            (sx * p["toe_x"][0], p["toe_x"][1], p["toe_x"][2]),
            f"Leg.{side}",
        )

    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm_obj


def bake_pose_clip(
    arm_obj: bpy.types.Object,
    clip_name: str,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]], tuple[float, float, float]]],
) -> bpy.types.Action:
    """Bakes smooth quaternion keyframes using TRUE parent-inherited local deltas!

    Right-handed Blender axes (character faces -Y, +X left, -X right, +Z up):
      - Unkeyed child bones receive exact identity (1,0,0,0) so Hand+weapon, Head, and Feet
        inherit parent rotations naturally with ZERO counter-rotation snap.
      - Spine / Chest / Neck / Head (+Z up): rx > 0 leans FORWARD (-Y), rx < 0 leans BACK (+Y),
        rz > 0 twists LEFT, rz < 0 twists RIGHT.
      - UpperArm / UpLeg (-Z down): rx < 0 swings FORWARD (-Y), rx > 0 swings BACK (+Y).
        ry > 0 moves toward -X (abducts R / adducts L); ry < 0 moves toward +X (abducts L / adducts R).
      - ForeArm (local to UpperArm): rx < 0 (-15°..-115°) = anatomical elbow bend forward.
      - Hand (local to ForeArm): rx > 0 cocks wrist back; rx < 0 whips wrist forward through impact.
      - Leg (local to UpLeg): rx > 0 (+10°..+105°) = anatomical knee bend backward.
    """
    action = bpy.data.actions.new(f"{arm_obj.name}_{clip_name}_act")
    assign_action(arm_obj, action)

    rest_w: dict[str, Matrix] = {b.name: b.matrix_local.to_3x3() for b in arm_obj.data.bones}
    hips_rest_inv = rest_w["Hips"].inverted()
    prev_q: dict[str, Quaternion] = {}

    for frame, rot_deg_map, hips_loc in keyframes:
        for bone in arm_obj.data.bones:
            bname = bone.name
            rx, ry, rz = rot_deg_map.get(bname, (0.0, 0.0, 0.0))
            if rx == 0.0 and ry == 0.0 and rz == 0.0:
                q = Quaternion((1.0, 0.0, 0.0, 0.0))
            else:
                local_delta = Euler(
                    (math.radians(rx), math.radians(ry), math.radians(rz)), "XYZ"
                ).to_matrix()
                local_basis = rest_w[bname].inverted() @ local_delta @ rest_w[bname]
                q = local_basis.to_quaternion().normalized()

            pq = prev_q.get(bname)
            if pq is not None and pq.dot(q) < 0.0:
                q = -q
            prev_q[bname] = q.copy()

            pb = arm_obj.pose.bones[bname]
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            if bname == "Hips":
                pb.location = hips_rest_inv @ Vector(hips_loc)
                pb.keyframe_insert("location", frame=frame)

    set_bezier_auto_clamped(action)
    arm_obj.animation_data.action = None
    for pb in arm_obj.pose.bones:
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    add_nla_clip(arm_obj, clip_name, action)
    return action


def add_goblin_clips(arm_obj: bpy.types.Object) -> None:
    s = 0.88
    idle_pose = {
        "Spine": (8, 0, 0),
        "Chest": (6, 0, -4),
        "Head": (-10, 0, 4),
        "UpperArm.L": (-14, -14, 0),
        "ForeArm.L": (-28, 0, 0),
        "UpperArm.R": (-20, 14, 0),
        "ForeArm.R": (-34, 0, 0),
        "UpLeg.L": (-8, 0, 0),
        "Leg.L": (14, 0, 0),
        "UpLeg.R": (6, 0, 0),
        "Leg.R": (10, 0, 0),
    }

    # Idle (48f = 1.60s)
    bake_pose_clip(
        arm_obj,
        "Idle",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (16, {**idle_pose, "Spine": (12, 0, 2), "Chest": (9, 0, 0), "Head": (-12, 0, -3), "UpperArm.R": (-26, 18, 0), "ForeArm.R": (-42, 0, 0)}, (0, 0, -0.045 * s)),
            (32, {**idle_pose, "Spine": (6, 0, -2), "Chest": (4, 0, -6), "Head": (-8, 0, 6), "UpperArm.L": (-18, -16, 0)}, (0, 0, -0.015 * s)),
            (48, idle_pose, (0, 0, -0.02 * s)),
        ],
    )

    # Run (18f = 0.60s seamless predatory sprint)
    run_a = {
        "Spine": (18, 0, -9), "Chest": (10, 0, -7), "Head": (-18, 0, 12),
        "UpLeg.L": (-46, 0, 0), "Leg.L": (28, 0, 0), "UpLeg.R": (38, 0, 0), "Leg.R": (38, 0, 0),
        "UpperArm.L": (34, -14, 0), "ForeArm.L": (-44, 0, 0),
        "UpperArm.R": (-38, 16, 0), "ForeArm.R": (-52, 0, 0),
    }
    run_mid_a = {
        "Spine": (20, 0, 0), "Chest": (12, 0, 0), "Head": (-20, 0, 0),
        "UpLeg.L": (-6, 0, 0), "Leg.L": (56, 0, 0), "UpLeg.R": (-14, 0, 0), "Leg.R": (16, 0, 0),
        "UpperArm.L": (2, -12, 0), "ForeArm.L": (-40, 0, 0),
        "UpperArm.R": (-6, 14, 0), "ForeArm.R": (-46, 0, 0),
    }
    run_b = {
        "Spine": (18, 0, 9), "Chest": (10, 0, 7), "Head": (-18, 0, -12),
        "UpLeg.R": (-46, 0, 0), "Leg.R": (28, 0, 0), "UpLeg.L": (38, 0, 0), "Leg.L": (38, 0, 0),
        "UpperArm.R": (34, 16, 0), "ForeArm.R": (-44, 0, 0),
        "UpperArm.L": (-38, -14, 0), "ForeArm.L": (-52, 0, 0),
    }
    run_mid_b = {
        "Spine": (20, 0, 0), "Chest": (12, 0, 0), "Head": (-20, 0, 0),
        "UpLeg.R": (-6, 0, 0), "Leg.R": (56, 0, 0), "UpLeg.L": (-14, 0, 0), "Leg.L": (16, 0, 0),
        "UpperArm.R": (2, 14, 0), "ForeArm.R": (-40, 0, 0),
        "UpperArm.L": (-6, -12, 0), "ForeArm.L": (-46, 0, 0),
    }
    bake_pose_clip(
        arm_obj,
        "Run",
        [
            (1, run_a, (0, 0, -0.04 * s)),
            (5, run_mid_a, (0, 0, 0.055 * s)),
            (10, run_b, (0, 0, -0.04 * s)),
            (14, run_mid_b, (0, 0, 0.055 * s)),
            (19, run_a, (0, 0, -0.04 * s)),
        ],
    )

    # Attack_1 (28f = 0.93s — full feral diagonal cleaver sweep, impact at f13 ≈ 0.42s)
    bake_pose_clip(
        arm_obj,
        "Attack_1",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (5, {
                "Spine": (2, 0, -14), "Chest": (-4, 0, -12), "Head": (-4, 0, 20),
                "UpperArm.R": (-78, 30, 0), "ForeArm.R": (-58, 0, 0), "Hand.R": (16, 0, 0),
                "UpperArm.L": (-18, -22, 0), "ForeArm.L": (-36, 0, 0),
                "UpLeg.L": (-14, 0, 0), "Leg.L": (18, 0, 0), "UpLeg.R": (14, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, 0.04 * s, -0.02 * s)),
            (9, {
                # High-right windup apex
                "Spine": (-6, 0, -24), "Chest": (-8, 0, -22), "Head": (6, 0, 34),
                "UpperArm.R": (-128, 42, 0), "ForeArm.R": (-52, 0, 0), "Hand.R": (26, 0, 0),
                "UpperArm.L": (-32, -26, 0), "ForeArm.L": (-48, 0, 0),
                "UpLeg.L": (-20, 0, 0), "Leg.L": (24, 0, 0), "UpLeg.R": (20, 0, 0), "Leg.R": (16, 0, 0),
            }, (0, 0.07 * s, 0.02 * s)),
            (12, {
                # Explosive mid-swing acceleration
                "Spine": (14, 0, -4), "Chest": (10, 0, 0), "Head": (-14, 0, 2),
                "UpperArm.R": (-88, 12, 0), "ForeArm.R": (-24, 0, 0), "Hand.R": (-8, 0, 0),
                "UpperArm.L": (12, -20, 0), "ForeArm.L": (-36, 0, 0),
                "UpLeg.L": (-26, 0, 0), "Leg.L": (30, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (20, 0, 0),
            }, (0, -0.06 * s, -0.05 * s)),
            (14, {
                # Impact front-center
                "Spine": (24, 0, 14), "Chest": (16, 0, 14), "Head": (-22, 0, -20),
                "UpperArm.R": (-52, -24, 0), "ForeArm.R": (-18, 0, 0), "Hand.R": (-24, 0, 0),
                "UpperArm.L": (34, -18, 0), "ForeArm.L": (-42, 0, 0),
                "UpLeg.L": (-30, 0, 0), "Leg.L": (36, 0, 0), "UpLeg.R": (22, 0, 0), "Leg.R": (22, 0, 0),
            }, (0, -0.10 * s, -0.07 * s)),
            (18, {
                # Far-left-low follow-through
                "Spine": (22, 0, 22), "Chest": (16, 0, 20), "Head": (-20, 0, -30),
                "UpperArm.R": (-34, -44, 0), "ForeArm.R": (-26, 0, 0), "Hand.R": (-18, 0, 0),
                "UpperArm.L": (40, -16, 0), "ForeArm.L": (-46, 0, 0),
                "UpLeg.L": (-28, 0, 0), "Leg.L": (34, 0, 0), "UpLeg.R": (20, 0, 0), "Leg.R": (20, 0, 0),
            }, (0, -0.09 * s, -0.06 * s)),
            (23, {
                "Spine": (14, 0, 8), "Chest": (10, 0, 6), "Head": (-14, 0, -8),
                "UpperArm.R": (-28, -10, 0), "ForeArm.R": (-36, 0, 0), "Hand.R": (-4, 0, 0),
                "UpperArm.L": (4, -14, 0), "ForeArm.L": (-34, 0, 0),
                "UpLeg.L": (-16, 0, 0), "Leg.L": (22, 0, 0), "UpLeg.R": (12, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, -0.04 * s, -0.03 * s)),
            (28, idle_pose, (0, 0, -0.02 * s)),
        ],
    )

    # Death (30f = 1.00s)
    bake_pose_clip(
        arm_obj,
        "Death",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (8, {"Spine": (-18, 0, 10), "Chest": (-14, 0, 8), "Head": (-20, 0, -12), "UpperArm.L": (-55, -35, 0), "UpperArm.R": (-62, 38, 0), "UpLeg.L": (-18, 0, 0), "Leg.L": (34, 0, 0)}, (0, 0.10 * s, -0.10 * s)),
            (18, {"Hips": (-42, 0, 0), "Spine": (-18, 0, 6), "Head": (-14, 0, 8), "UpperArm.L": (-30, -48, 0), "UpperArm.R": (-25, 48, 0), "UpLeg.L": (-28, 0, 0), "Leg.L": (64, 0, 0), "UpLeg.R": (-20, 0, 0), "Leg.R": (56, 0, 0)}, (0, 0.28 * s, -0.34 * s)),
            (30, {"Hips": (-88, 0, 0), "Spine": (4, 0, 0), "Chest": (4, 0, 0), "Head": (-8, 0, 14), "UpperArm.L": (10, -52, 0), "UpperArm.R": (10, 56, 0), "ForeArm.L": (-20, 0, 0), "ForeArm.R": (-20, 0, 0), "UpLeg.L": (8, 0, 0), "UpLeg.R": (6, 0, 0), "Leg.L": (12, 0, 0), "Leg.R": (10, 0, 0)}, (0, 0.42 * s, -0.60 * s)),
        ],
    )


def add_brute_clips(arm_obj: bpy.types.Object) -> None:
    s = 1.08
    idle_pose = {
        "Spine": (5, 0, -4),
        "Chest": (4, 0, -4),
        "Head": (-6, 0, 6),
        "UpperArm.L": (-34, -12, 0),
        "ForeArm.L": (-56, 0, 0),
        "UpperArm.R": (-16, 12, 0),
        "ForeArm.R": (-30, 0, 0),
        "UpLeg.L": (-6, 0, 0),
        "Leg.L": (12, 0, 0),
        "UpLeg.R": (6, 0, 0),
        "Leg.R": (10, 0, 0),
    }

    # Idle (48f = 1.60s)
    bake_pose_clip(
        arm_obj,
        "Idle",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (24, {**idle_pose, "Spine": (9, 0, -2), "Chest": (7, 0, 0), "UpperArm.L": (-40, -14, 0), "UpperArm.R": (-20, 16, 0)}, (0, 0, -0.045 * s)),
            (48, idle_pose, (0, 0, -0.02 * s)),
        ],
    )

    # Run (24f = 0.80s heavy armored charge)
    run_a = {
        "Spine": (14, 0, -6), "Chest": (8, 0, -4), "Head": (-14, 0, 8),
        "UpLeg.L": (-34, 0, 0), "Leg.L": (24, 0, 0), "UpLeg.R": (28, 0, 0), "Leg.R": (28, 0, 0),
        "UpperArm.L": (-42, -10, 0), "ForeArm.L": (-62, 0, 0),
        "UpperArm.R": (-24, 14, 0), "ForeArm.R": (-42, 0, 0),
    }
    run_mid_a = {
        "Spine": (16, 0, 0), "Chest": (9, 0, 0), "Head": (-16, 0, 0),
        "UpLeg.L": (-6, 0, 0), "Leg.L": (42, 0, 0), "UpLeg.R": (-10, 0, 0), "Leg.R": (14, 0, 0),
        "UpperArm.L": (-38, -10, 0), "ForeArm.L": (-58, 0, 0),
        "UpperArm.R": (4, 14, 0), "ForeArm.R": (-38, 0, 0),
    }
    run_b = {
        "Spine": (14, 0, 6), "Chest": (8, 0, 4), "Head": (-14, 0, -8),
        "UpLeg.R": (-34, 0, 0), "Leg.R": (24, 0, 0), "UpLeg.L": (28, 0, 0), "Leg.L": (28, 0, 0),
        "UpperArm.L": (-46, -12, 0), "ForeArm.L": (-64, 0, 0),
        "UpperArm.R": (24, 16, 0), "ForeArm.R": (-34, 0, 0),
    }
    bake_pose_clip(
        arm_obj,
        "Run",
        [
            (1, run_a, (0, 0, -0.045 * s)),
            (7, run_mid_a, (0, 0, 0.03 * s)),
            (13, run_b, (0, 0, -0.045 * s)),
            (19, run_mid_a, (0, 0, 0.03 * s)),
            (25, run_a, (0, 0, -0.045 * s)),
        ],
    )

    # Attack_1 (36f = 1.20s — massive overhead battering-maul smash, impact at f17 ≈ 0.56s)
    bake_pose_clip(
        arm_obj,
        "Attack_1",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (7, {
                "Spine": (-6, 0, -14), "Chest": (-6, 0, -10), "Head": (6, 0, 18),
                "UpperArm.R": (-98, 20, 0), "ForeArm.R": (-52, 0, 0), "Hand.R": (22, 0, 0),
                "UpperArm.L": (-48, -22, 0), "ForeArm.L": (-68, 0, 0),
                "UpLeg.L": (-14, 0, 0), "Leg.L": (20, 0, 0), "UpLeg.R": (14, 0, 0), "Leg.R": (16, 0, 0),
            }, (0, 0.05 * s, 0.01 * s)),
            (13, {
                # Maul hoisted high overhead
                "Spine": (-12, 0, -20), "Chest": (-10, 0, -16), "Head": (12, 0, 26),
                "UpperArm.R": (-154, 18, 0), "ForeArm.R": (-44, 0, 0), "Hand.R": (30, 0, 0),
                "UpperArm.L": (-56, -24, 0), "ForeArm.L": (-74, 0, 0),
                "UpLeg.L": (-20, 0, 0), "Leg.L": (26, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (20, 0, 0),
            }, (0, 0.08 * s, 0.04 * s)),
            (16, {
                # Accelerating down
                "Spine": (12, 0, 0), "Chest": (10, 0, 0), "Head": (-10, 0, 0),
                "UpperArm.R": (-105, 4, 0), "ForeArm.R": (-20, 0, 0), "Hand.R": (0, 0, 0),
                "UpperArm.L": (-10, -22, 0), "ForeArm.L": (-54, 0, 0),
                "UpLeg.L": (-24, 0, 0), "Leg.L": (30, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (22, 0, 0),
            }, (0, -0.04 * s, -0.03 * s)),
            (18, {
                # Heavy downward smash impact
                "Spine": (28, 0, 14), "Chest": (18, 0, 12), "Head": (-22, 0, -18),
                "UpperArm.R": (-38, -8, 0), "ForeArm.R": (-16, 0, 0), "Hand.R": (-26, 0, 0),
                "UpperArm.L": (22, -20, 0), "ForeArm.L": (-48, 0, 0),
                "UpLeg.L": (-28, 0, 0), "Leg.L": (36, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (24, 0, 0),
            }, (0, -0.10 * s, -0.12 * s)),
            (24, {
                # Grounded impact follow-through hold
                "Spine": (26, 0, 16), "Chest": (16, 0, 12), "Head": (-20, 0, -18),
                "UpperArm.R": (-32, -12, 0), "ForeArm.R": (-22, 0, 0), "Hand.R": (-22, 0, 0),
                "UpperArm.L": (18, -18, 0), "ForeArm.L": (-52, 0, 0),
                "UpLeg.L": (-26, 0, 0), "Leg.L": (34, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (22, 0, 0),
            }, (0, -0.09 * s, -0.11 * s)),
            (31, {
                "Spine": (12, 0, 4), "Chest": (8, 0, 2), "Head": (-10, 0, -4),
                "UpperArm.R": (-24, 6, 0), "ForeArm.R": (-34, 0, 0), "Hand.R": (-6, 0, 0),
                "UpperArm.L": (-18, -14, 0), "ForeArm.L": (-54, 0, 0),
                "UpLeg.L": (-14, 0, 0), "Leg.L": (20, 0, 0), "UpLeg.R": (10, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, -0.04 * s, -0.05 * s)),
            (36, idle_pose, (0, 0, -0.02 * s)),
        ],
    )

    # Death (30f = 1.00s)
    bake_pose_clip(
        arm_obj,
        "Death",
        [
            (1, idle_pose, (0, 0, -0.02 * s)),
            (9, {"Spine": (-16, 0, 8), "Chest": (-12, 0, 8), "Head": (-18, 0, -10), "UpperArm.L": (-48, -32, 0), "UpperArm.R": (-42, 34, 0), "UpLeg.L": (-16, 0, 0), "Leg.L": (30, 0, 0)}, (0, 0.08 * s, -0.08 * s)),
            (19, {"Hips": (-42, 0, 0), "Spine": (-14, 0, 6), "UpperArm.L": (-26, -42, 0), "UpperArm.R": (-24, 46, 0), "UpLeg.L": (-26, 0, 0), "Leg.L": (62, 0, 0), "UpLeg.R": (-18, 0, 0), "Leg.R": (54, 0, 0)}, (0, 0.28 * s, -0.40 * s)),
            (30, {"Hips": (-88, 0, 0), "Spine": (4, 0, 0), "Chest": (4, 0, 0), "Head": (-8, 0, 12), "UpperArm.L": (8, -48, 0), "UpperArm.R": (8, 52, 0), "ForeArm.L": (-22, 0, 0), "ForeArm.R": (-22, 0, 0), "UpLeg.L": (8, 0, 0), "UpLeg.R": (6, 0, 0), "Leg.L": (10, 0, 0), "Leg.R": (10, 0, 0)}, (0, 0.44 * s, -0.76 * s)),
        ],
    )


def add_minotaur_clips(arm_obj: bpy.types.Object) -> None:
    s = 1.55
    idle_pose = {
        "Spine": (8, 0, 0),
        "Chest": (6, 0, -4),
        "Head": (-10, 0, 4),
        "UpperArm.L": (-16, -16, 0),
        "ForeArm.L": (-28, 0, 0),
        "UpperArm.R": (-20, 16, 0),
        "ForeArm.R": (-34, 0, 0),
        "UpLeg.L": (-6, 0, 0),
        "Leg.L": (12, 0, 0),
        "UpLeg.R": (6, 0, 0),
        "Leg.R": (10, 0, 0),
    }

    # Idle (48f = 1.60s heavy intimidating breathing)
    bake_pose_clip(
        arm_obj,
        "Idle",
        [
            (1, idle_pose, (0, 0, -0.025 * s)),
            (22, {**idle_pose, "Spine": (12, 0, 0), "Chest": (10, 0, 2), "Head": (-14, 0, -4), "UpperArm.L": (-22, -20, 0), "UpperArm.R": (-26, 20, 0)}, (0, 0, -0.055 * s)),
            (48, idle_pose, (0, 0, -0.025 * s)),
        ],
    )

    # Run (26f = 0.87s thunderous horns-first charge)
    run_a = {
        "Spine": (16, 0, -8), "Chest": (10, 0, -6), "Head": (-18, 0, 10),
        "UpLeg.L": (-36, 0, 0), "Leg.L": (26, 0, 0), "UpLeg.R": (30, 0, 0), "Leg.R": (28, 0, 0),
        "UpperArm.L": (26, -18, 0), "ForeArm.L": (-40, 0, 0),
        "UpperArm.R": (-32, 18, 0), "ForeArm.R": (-44, 0, 0),
    }
    run_mid = {
        "Spine": (18, 0, 0), "Chest": (12, 0, 0), "Head": (-20, 0, 0),
        "UpLeg.L": (-8, 0, 0), "Leg.L": (46, 0, 0), "UpLeg.R": (-10, 0, 0), "Leg.R": (16, 0, 0),
        "UpperArm.L": (0, -16, 0), "ForeArm.L": (-36, 0, 0),
        "UpperArm.R": (-4, 16, 0), "ForeArm.R": (-42, 0, 0),
    }
    run_b = {
        "Spine": (16, 0, 8), "Chest": (10, 0, 6), "Head": (-18, 0, -10),
        "UpLeg.R": (-36, 0, 0), "Leg.R": (26, 0, 0), "UpLeg.L": (30, 0, 0), "Leg.L": (28, 0, 0),
        "UpperArm.R": (26, 18, 0), "ForeArm.R": (-40, 0, 0),
        "UpperArm.L": (-32, -18, 0), "ForeArm.L": (-44, 0, 0),
    }
    bake_pose_clip(
        arm_obj,
        "Run",
        [
            (1, run_a, (0, 0, -0.055 * s)),
            (7, run_mid, (0, 0, 0.03 * s)),
            (14, run_b, (0, 0, -0.055 * s)),
            (20, run_mid, (0, 0, 0.03 * s)),
            (27, run_a, (0, 0, -0.055 * s)),
        ],
    )

    # Attack_1 (38f = 1.27s — huge sweeping 160° horizontal-diagonal greataxe cleave, impact at f18 ≈ 0.58s)
    bake_pose_clip(
        arm_obj,
        "Attack_1",
        [
            (1, idle_pose, (0, 0, -0.025 * s)),
            (7, {
                "Spine": (0, 0, -16), "Chest": (-4, 0, -14), "Head": (0, 0, 22),
                "UpperArm.R": (-82, 34, 0), "ForeArm.R": (-48, 0, 0), "Hand.R": (18, 0, 0),
                "UpperArm.L": (-24, -24, 0), "ForeArm.L": (-38, 0, 0),
                "UpLeg.L": (-12, 0, 0), "Leg.L": (18, 0, 0), "UpLeg.R": (12, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, 0.04 * s, 0.0)),
            (13, {
                # Massive coil far right-high
                "Spine": (-8, 0, -28), "Chest": (-8, 0, -26), "Head": (8, 0, 40),
                "UpperArm.R": (-118, 48, 0), "ForeArm.R": (-42, 0, 0), "Hand.R": (26, 0, 0),
                "UpperArm.L": (-36, -32, 0), "ForeArm.L": (-48, 0, 0),
                "UpLeg.L": (-18, 0, 0), "Leg.L": (24, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (18, 0, 0),
            }, (0, 0.08 * s, 0.03 * s)),
            (17, {
                # High-velocity mid-cleave
                "Spine": (14, 0, -2), "Chest": (10, 0, 2), "Head": (-14, 0, 0),
                "UpperArm.R": (-84, 8, 0), "ForeArm.R": (-20, 0, 0), "Hand.R": (-6, 0, 0),
                "UpperArm.L": (14, -22, 0), "ForeArm.L": (-34, 0, 0),
                "UpLeg.L": (-22, 0, 0), "Leg.L": (28, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (20, 0, 0),
            }, (0, -0.06 * s, -0.06 * s)),
            (19, {
                # Cleave impact zone
                "Spine": (24, 0, 18), "Chest": (16, 0, 16), "Head": (-22, 0, -26),
                "UpperArm.R": (-54, -26, 0), "ForeArm.R": (-16, 0, 0), "Hand.R": (-24, 0, 0),
                "UpperArm.L": (34, -22, 0), "ForeArm.L": (-42, 0, 0),
                "UpLeg.L": (-26, 0, 0), "Leg.L": (34, 0, 0), "UpLeg.R": (20, 0, 0), "Leg.R": (22, 0, 0),
            }, (0, -0.10 * s, -0.09 * s)),
            (24, {
                # Wide left-low follow-through
                "Spine": (22, 0, 26), "Chest": (16, 0, 22), "Head": (-20, 0, -34),
                "UpperArm.R": (-38, -46, 0), "ForeArm.R": (-26, 0, 0), "Hand.R": (-18, 0, 0),
                "UpperArm.L": (40, -18, 0), "ForeArm.L": (-46, 0, 0),
                "UpLeg.L": (-24, 0, 0), "Leg.L": (32, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (20, 0, 0),
            }, (0, -0.09 * s, -0.08 * s)),
            (31, {
                "Spine": (14, 0, 10), "Chest": (10, 0, 6), "Head": (-14, 0, -10),
                "UpperArm.R": (-30, -8, 0), "ForeArm.R": (-36, 0, 0), "Hand.R": (-6, 0, 0),
                "UpperArm.L": (6, -16, 0), "ForeArm.L": (-34, 0, 0),
                "UpLeg.L": (-14, 0, 0), "Leg.L": (20, 0, 0), "UpLeg.R": (12, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, -0.04 * s, -0.04 * s)),
            (38, idle_pose, (0, 0, -0.025 * s)),
        ],
    )

    # Special_Attack (48f = 1.60s — Boss Molten Seismic Slam, impact at f22 ≈ 0.72s)
    bake_pose_clip(
        arm_obj,
        "Special_Attack",
        [
            (1, idle_pose, (0, 0, -0.025 * s)),
            (7, {
                # Gather power & crouch
                "Spine": (10, 0, 0), "Chest": (6, 0, 0), "Head": (-8, 0, 0),
                "UpperArm.L": (-68, -22, 0), "UpperArm.R": (-72, 22, 0),
                "ForeArm.L": (-42, 0, 0), "ForeArm.R": (-42, 0, 0),
                "UpLeg.L": (-16, 0, 0), "Leg.L": (24, 0, 0), "UpLeg.R": (-10, 0, 0), "Leg.R": (18, 0, 0),
            }, (0, 0.02 * s, -0.06 * s)),
            (14, {
                # Rear back & hoist both arms high overhead
                "Spine": (-16, 0, 0), "Chest": (-12, 0, 0), "Head": (18, 0, 0),
                "UpperArm.L": (-152, -18, 0), "UpperArm.R": (-156, 18, 0),
                "ForeArm.L": (-38, 0, 0), "ForeArm.R": (-38, 0, 0), "Hand.R": (26, 0, 0),
                "UpLeg.L": (-14, 0, 0), "Leg.L": (18, 0, 0), "UpLeg.R": (16, 0, 0), "Leg.R": (14, 0, 0),
            }, (0, 0.06 * s, 0.06 * s)),
            (18, {
                # Telegraph hover at apex
                "Spine": (-18, 0, 0), "Chest": (-14, 0, 0), "Head": (20, 0, 0),
                "UpperArm.L": (-160, -14, 0), "UpperArm.R": (-162, 14, 0),
                "ForeArm.L": (-36, 0, 0), "ForeArm.R": (-36, 0, 0), "Hand.R": (32, 0, 0),
                "UpLeg.L": (-18, 0, 0), "Leg.L": (22, 0, 0), "UpLeg.R": (18, 0, 0), "Leg.R": (16, 0, 0),
            }, (0, 0.08 * s, 0.09 * s)),
            (21, {
                # Explosive downward slam mid-arc
                "Spine": (18, 0, 0), "Chest": (14, 0, 0), "Head": (-14, 0, 0),
                "UpperArm.L": (-95, -10, 0), "UpperArm.R": (-98, 10, 0),
                "ForeArm.L": (-22, 0, 0), "ForeArm.R": (-22, 0, 0), "Hand.R": (-6, 0, 0),
                "UpLeg.L": (-26, 0, 0), "Leg.L": (34, 0, 0), "UpLeg.R": (16, 0, 0), "Leg.R": (24, 0, 0),
            }, (0, -0.05 * s, -0.08 * s)),
            (23, {
                # Ground slam impact!
                "Spine": (36, 0, 0), "Chest": (22, 0, 0), "Head": (-26, 0, 0),
                "UpperArm.L": (-42, -8, 0), "UpperArm.R": (-44, 8, 0),
                "ForeArm.L": (-18, 0, 0), "ForeArm.R": (-18, 0, 0), "Hand.R": (-28, 0, 0),
                "UpLeg.L": (-34, 0, 0), "Leg.L": (46, 0, 0), "UpLeg.R": (22, 0, 0), "Leg.R": (32, 0, 0),
            }, (0, -0.10 * s, -0.22 * s)),
            (31, {
                # Shockwave hold
                "Spine": (32, 0, 0), "Chest": (20, 0, 0), "Head": (-24, 0, 0),
                "UpperArm.L": (-38, -10, 0), "UpperArm.R": (-40, 10, 0),
                "ForeArm.L": (-22, 0, 0), "ForeArm.R": (-22, 0, 0), "Hand.R": (-22, 0, 0),
                "UpLeg.L": (-30, 0, 0), "Leg.L": (40, 0, 0), "UpLeg.R": (20, 0, 0), "Leg.R": (28, 0, 0),
            }, (0, -0.09 * s, -0.20 * s)),
            (40, {
                "Spine": (18, 0, 0), "Chest": (12, 0, 0), "Head": (-14, 0, 0),
                "UpperArm.L": (-26, -14, 0), "UpperArm.R": (-28, 14, 0),
                "ForeArm.L": (-30, 0, 0), "ForeArm.R": (-30, 0, 0), "Hand.R": (-6, 0, 0),
                "UpLeg.L": (-16, 0, 0), "Leg.L": (24, 0, 0), "UpLeg.R": (12, 0, 0), "Leg.R": (18, 0, 0),
            }, (0, -0.04 * s, -0.08 * s)),
            (48, idle_pose, (0, 0, -0.025 * s)),
        ],
    )

    # Death (34f = 1.13s)
    bake_pose_clip(
        arm_obj,
        "Death",
        [
            (1, idle_pose, (0, 0, -0.025 * s)),
            (10, {"Spine": (-16, 0, 8), "Chest": (-12, 0, 8), "Head": (-20, 0, -10), "UpperArm.L": (-55, -34, 0), "UpperArm.R": (-50, 36, 0), "UpLeg.L": (-18, 0, 0), "Leg.L": (32, 0, 0)}, (0, 0.08 * s, -0.10 * s)),
            (21, {"Hips": (-44, 0, 0), "Spine": (-14, 0, 4), "UpperArm.L": (-26, -42, 0), "UpperArm.R": (-24, 44, 0), "UpLeg.L": (-28, 0, 0), "Leg.L": (64, 0, 0), "UpLeg.R": (-20, 0, 0), "Leg.R": (56, 0, 0)}, (0, 0.28 * s, -0.44 * s)),
            (34, {"Hips": (-88, 0, 0), "Spine": (4, 0, 0), "Chest": (4, 0, 0), "Head": (-8, 0, 14), "UpperArm.L": (10, -50, 0), "UpperArm.R": (8, 52, 0), "ForeArm.L": (-24, 0, 0), "ForeArm.R": (-22, 0, 0), "UpLeg.L": (8, 0, 0), "UpLeg.R": (6, 0, 0), "Leg.L": (12, 0, 0), "Leg.R": (10, 0, 0)}, (0, 0.46 * s, -0.78 * s)),
        ],
    )


def reset_scene() -> None:
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for arm in list(bpy.data.armatures):
        bpy.data.armatures.remove(arm, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act, do_unlink=True)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


def build_npc_raider_goblin(save: bool = True) -> dict:
    """~1.50m agile horned goblin raider with continuous skinned limbs & jagged bronze cleaver."""
    reset_scene()
    bpy.context.scene.render.fps = FPS

    skin = make_material("Goblin_Skin", "#5c7a3e", 0.80)
    skin_dark = make_material("Goblin_Skin_Dark", "#3f5728", 0.84)
    leather = make_material("Goblin_Leather", "#4a3525", 0.88)
    bronze = make_material("Goblin_Bronze", "#b08642", 0.45, metallic=0.62)
    iron = make_material("Goblin_Iron", "#61666e", 0.48, metallic=0.65)
    eye = make_material("Goblin_Eye", "#facc15", 0.3, emission_hex="#f59e0b", emission_strength=2.5)
    mats = [skin, skin_dark, leather, bronze, iron, eye]

    shoulder_r = (-0.23, -0.02, 1.06)
    elbow_r = (-0.29, -0.02, 0.86)
    wrist_r = (-0.31, -0.06, 0.68)
    hand_tip_r = (-0.31, -0.08, 0.58)

    arm_obj = create_humanoid_armature(
        "GoblinArmature",
        {
            "hips": (0.0, 0.0, 0.66),
            "spine": (0.0, 0.0, 0.80),
            "chest": (0.0, -0.02, 0.96),
            "neck": (0.0, -0.04, 1.12),
            "head": (0.0, -0.06, 1.18),
            "head_top": (0.0, -0.06, 1.48),
            "shoulder_x": (0.23, -0.02, 1.06),
            "elbow_x": (0.29, -0.02, 0.86),
            "hand_x": (0.31, -0.06, 0.68),
            "hand_tip_x": (0.31, -0.08, 0.58),
            "hip_x": (0.12, 0.0, 0.66),
            "knee_x": (0.13, -0.03, 0.37),
            "ankle_x": (0.13, 0.02, 0.09),
            "toe_x": (0.13, -0.14, 0.03),
        },
    )

    bm = bmesh.new()
    wmap: dict[bmesh.types.BMVert, WeightList] = {}

    # Continuous sculpted torso (Hips -> Spine -> Chest -> Neck)
    add_skinned_tube(
        bm,
        wmap,
        [
            ((0.0, 0.0, 0.60), 0.16, 0.11, 2, [("Hips", 1.0)]),
            ((0.0, 0.0, 0.72), 0.17, 0.12, 2, [("Hips", 0.85), ("Spine", 0.15)]),
            ((0.0, -0.01, 0.80), 0.15, 0.11, 0, [("Hips", 0.45), ("Spine", 0.55)]),
            ((0.0, -0.01, 0.89), 0.17, 0.12, 0, [("Spine", 0.80), ("Chest", 0.20)]),
            ((0.0, -0.02, 0.96), 0.20, 0.13, 2, [("Spine", 0.40), ("Chest", 0.60)]),
            ((0.0, -0.02, 1.07), 0.23, 0.14, 2, [("Chest", 1.0)]),
            ((0.0, -0.04, 1.13), 0.10, 0.09, 0, [("Chest", 0.45), ("Neck", 0.55)]),
            ((0.0, -0.05, 1.20), 0.09, 0.08, 0, [("Neck", 0.35), ("Head", 0.65)]),
        ],
        segments=8,
    )

    # Bronze left pauldron riding smoothly with UpperArm.L + Chest
    add_sphere(bm, wmap, (0.24, -0.02, 1.08), (0.11, 0.11, 0.09), 3, [("Chest", 0.35), ("UpperArm.L", 0.65)], 1)

    # Head, pointed ears, horns, glowing eyes, snout
    add_sphere(bm, wmap, (0.0, -0.06, 1.30), (0.16, 0.18, 0.16), 0, "Head", 1)
    for sx in (-1.0, 1.0):
        add_cone(bm, wmap, (sx * 0.22, -0.03, 1.31), 0.05, 0.01, 0.18, 4, 1, "Head", (0.0, sx * 1.25, -0.2 * sx))
        add_cone(bm, wmap, (sx * 0.09, -0.08, 1.44), 0.032, 0.008, 0.12, 4, 3, "Head", (0.35, sx * 0.3, 0.0))
        add_sphere(bm, wmap, (sx * 0.065, -0.22, 1.33), (0.028, 0.02, 0.022), 5, "Head", 0)
    add_box(bm, wmap, (0.0, -0.20, 1.25), (0.12, 0.10, 0.08), 1, "Head")

    # Continuous skinned arms & legs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_continuous_arm(
            bm, wmap, side,
            (sx * 0.23, -0.02, 1.06),
            (sx * 0.29, -0.02, 0.86),
            (sx * 0.31, -0.06, 0.68),
            (sx * 0.31, -0.08, 0.58),
            radii=(0.068, 0.056, 0.050, 0.056),
            mats=(0, 2, 0),
            chest_inset_x=0.09,
        )
        add_continuous_leg(
            bm, wmap, side,
            (sx * 0.12, 0.0, 0.66),
            (sx * 0.13, -0.03, 0.37),
            (sx * 0.13, 0.02, 0.09),
            (sx * 0.13, -0.14, 0.03),
            radii=(0.075, 0.062, 0.054),
            mats=(2, 0, 2),
            boot_size=(0.12, 0.22, 0.09),
        )

    # Cleaver gripped INSIDE Hand.R palm, angled forward-and-upward for clear arcs
    grip_mat = Matrix.Translation((-0.31, -0.08, 0.62)) @ Euler((math.radians(38), 0.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.04, 0.0), (0.04, 0.24, 0.045), 2, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.34, 0.02), (0.028, 0.44, 0.13), 4, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.34, -0.055), (0.034, 0.42, 0.032), 3, "Hand.R")

    mesh_obj = finalize_rigged_mesh("npc_raider_goblin", bm, mats, arm_obj, wmap)
    add_goblin_clips(arm_obj)

    return export_rigged_npc("npc_raider_goblin", [arm_obj, mesh_obj], arm_obj) if save else {"id": "npc_raider_goblin"}


def build_npc_siege_brute(save: bool = True) -> dict:
    """~1.94m broad bronze-armored siege breacher with continuous skinned limbs, maul & buckler."""
    reset_scene()
    bpy.context.scene.render.fps = FPS

    iron = make_material("Brute_Iron", "#50545c", 0.50, metallic=0.72)
    bronze = make_material("Brute_Bronze", "#b08642", 0.42, metallic=0.68)
    crimson = make_material("Brute_Crimson", "#8f2d2d", 0.86)
    leather = make_material("Brute_Leather", "#4b3523", 0.88)
    timber = make_material("Brute_Timber", "#6b4423", 0.86)
    eye = make_material("Brute_Eye", "#ef4444", 0.3, emission_hex="#dc2626", emission_strength=2.5)
    mats = [iron, bronze, crimson, leather, timber, eye]

    arm_obj = create_humanoid_armature(
        "BruteArmature",
        {
            "hips": (0.0, 0.0, 0.88),
            "spine": (0.0, 0.0, 1.06),
            "chest": (0.0, 0.0, 1.28),
            "neck": (0.0, 0.0, 1.50),
            "head": (0.0, 0.0, 1.56),
            "head_top": (0.0, 0.0, 1.92),
            "shoulder_x": (0.33, 0.0, 1.42),
            "elbow_x": (0.39, 0.0, 1.15),
            "hand_x": (0.40, -0.04, 0.90),
            "hand_tip_x": (0.40, -0.06, 0.77),
            "hip_x": (0.17, 0.0, 0.86),
            "knee_x": (0.18, -0.02, 0.48),
            "ankle_x": (0.18, 0.02, 0.11),
            "toe_x": (0.18, -0.16, 0.03),
        },
    )

    bm = bmesh.new()
    wmap: dict[bmesh.types.BMVert, WeightList] = {}

    # Continuous armored torso
    add_skinned_tube(
        bm,
        wmap,
        [
            ((0.0, 0.0, 0.80), 0.24, 0.16, 2, [("Hips", 1.0)]),
            ((0.0, 0.0, 0.95), 0.24, 0.16, 2, [("Hips", 0.85), ("Spine", 0.15)]),
            ((0.0, 0.0, 1.06), 0.23, 0.16, 0, [("Hips", 0.45), ("Spine", 0.55)]),
            ((0.0, 0.0, 1.18), 0.26, 0.17, 0, [("Spine", 0.78), ("Chest", 0.22)]),
            ((0.0, 0.0, 1.29), 0.30, 0.19, 0, [("Spine", 0.38), ("Chest", 0.62)]),
            ((0.0, 0.0, 1.44), 0.32, 0.20, 0, [("Chest", 1.0)]),
            ((0.0, 0.0, 1.52), 0.13, 0.12, 0, [("Chest", 0.45), ("Neck", 0.55)]),
            ((0.0, 0.0, 1.60), 0.12, 0.11, 0, [("Neck", 0.35), ("Head", 0.65)]),
        ],
        segments=8,
    )
    # Tabard & chest crest
    add_box(bm, wmap, (0.0, -0.17, 0.76), (0.24, 0.04, 0.30), 2, "Hips")
    add_box(bm, wmap, (0.0, -0.20, 1.36), (0.40, 0.06, 0.22), 1, "Chest")

    # Pauldrons weighted to ride smoothly with shoulders
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw: WeightList = [("Chest", 0.32), (f"UpperArm.{side}", 0.68)]
        add_sphere(bm, wmap, (sx * 0.35, 0.0, 1.45), (0.15, 0.16, 0.12), 1, pw, 1)
        add_cone(bm, wmap, (sx * 0.44, 0.0, 1.56), 0.042, 0.01, 0.13, 4, 0, pw)

    # Horned iron siege helm
    add_box(bm, wmap, (0.0, 0.0, 1.72), (0.28, 0.30, 0.30), 0, "Head")
    add_box(bm, wmap, (0.0, -0.16, 1.72), (0.22, 0.04, 0.06), 5, "Head")
    add_box(bm, wmap, (0.0, -0.02, 1.90), (0.08, 0.28, 0.09), 2, "Head")
    for sx in (-1.0, 1.0):
        add_cone(bm, wmap, (sx * 0.18, -0.02, 1.80), 0.04, 0.01, 0.18, 4, 1, "Head", (0.0, sx * 1.1, 0.0))

    # Continuous skinned arms & legs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_continuous_arm(
            bm, wmap, side,
            (sx * 0.33, 0.0, 1.42),
            (sx * 0.39, 0.0, 1.15),
            (sx * 0.40, -0.04, 0.90),
            (sx * 0.40, -0.06, 0.77),
            radii=(0.105, 0.088, 0.078, 0.084),
            mats=(0, 3, 0),
            chest_inset_x=0.12,
        )
        add_continuous_leg(
            bm, wmap, side,
            (sx * 0.17, 0.0, 0.86),
            (sx * 0.18, -0.02, 0.48),
            (sx * 0.18, 0.02, 0.11),
            (sx * 0.18, -0.16, 0.03),
            radii=(0.11, 0.092, 0.082),
            mats=(3, 0, 0),
            boot_size=(0.18, 0.28, 0.12),
        )

    # Buckler mounted flush on ForeArm.L
    add_box(bm, wmap, (0.49, -0.05, 1.02), (0.06, 0.42, 0.54), 1, "ForeArm.L")
    add_box(bm, wmap, (0.53, -0.05, 1.02), (0.04, 0.30, 0.40), 2, "ForeArm.L")

    # Heavy timber-and-iron siege maul gripped INSIDE Hand.R palm, angled forward-and-up
    grip_mat = Matrix.Translation((-0.40, -0.06, 0.84)) @ Euler((math.radians(40), 0.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.24, 0.0), (0.07, 0.96, 0.07), 4, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.68, 0.0), (0.28, 0.24, 0.40), 0, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.68, 0.0), (0.31, 0.12, 0.42), 1, "Hand.R")

    mesh_obj = finalize_rigged_mesh("npc_siege_brute", bm, mats, arm_obj, wmap)
    add_brute_clips(arm_obj)

    return export_rigged_npc("npc_siege_brute", [arm_obj, mesh_obj], arm_obj) if save else {"id": "npc_siege_brute"}


def build_npc_minotaur_boss(save: bool = True) -> dict:
    """~2.86m towering Minotaur Warlord Boss with continuous skinned limbs & obsidian greataxe."""
    reset_scene()
    bpy.context.scene.render.fps = FPS

    hide = make_material("Mino_Hide", "#5c3424", 0.86)
    hide_dark = make_material("Mino_Hide_Dark", "#3c2016", 0.88)
    horn = make_material("Mino_Horn", "#e2d5bd", 0.65)
    crimson = make_material("Mino_Crimson", "#9b2c2c", 0.80)
    gold = make_material("Mino_Gold", "#d69e2e", 0.38, metallic=0.72)
    obsidian = make_material("Mino_Obsidian", "#23252c", 0.35, metallic=0.78)
    ember = make_material("Mino_Ember", "#ff6b1a", 0.25, emission_hex="#ff5a1f", emission_strength=4.0)
    mats = [hide, hide_dark, horn, crimson, gold, obsidian, ember]

    arm_obj = create_humanoid_armature(
        "MinotaurArmature",
        {
            "hips": (0.0, 0.0, 1.24),
            "spine": (0.0, 0.0, 1.52),
            "chest": (0.0, -0.04, 1.88),
            "neck": (0.0, -0.10, 2.22),
            "head": (0.0, -0.16, 2.34),
            "head_top": (0.0, -0.16, 2.74),
            "shoulder_x": (0.50, -0.04, 2.08),
            "elbow_x": (0.62, -0.04, 1.68),
            "hand_x": (0.64, -0.08, 1.28),
            "hand_tip_x": (0.64, -0.12, 1.08),
            "hip_x": (0.26, 0.0, 1.24),
            "knee_x": (0.28, -0.04, 0.68),
            "ankle_x": (0.28, 0.04, 0.16),
            "toe_x": (0.28, -0.22, 0.04),
        },
    )

    bm = bmesh.new()
    wmap: dict[bmesh.types.BMVert, WeightList] = {}

    # Continuous massive bull torso
    add_skinned_tube(
        bm,
        wmap,
        [
            ((0.0, 0.0, 1.14), 0.36, 0.24, 3, [("Hips", 1.0)]),
            ((0.0, 0.0, 1.38), 0.38, 0.25, 4, [("Hips", 0.85), ("Spine", 0.15)]),
            ((0.0, 0.0, 1.52), 0.34, 0.23, 0, [("Hips", 0.45), ("Spine", 0.55)]),
            ((0.0, -0.02, 1.70), 0.40, 0.27, 0, [("Spine", 0.78), ("Chest", 0.22)]),
            ((0.0, -0.04, 1.88), 0.47, 0.30, 0, [("Spine", 0.36), ("Chest", 0.64)]),
            ((0.0, -0.06, 2.12), 0.49, 0.31, 0, [("Chest", 1.0)]),
            ((0.0, -0.10, 2.24), 0.22, 0.19, 1, [("Chest", 0.45), ("Neck", 0.55)]),
            ((0.0, -0.14, 2.36), 0.20, 0.18, 1, [("Neck", 0.35), ("Head", 0.65)]),
        ],
        segments=8,
    )
    # Spartan kilt flap, chest harness, back mane
    add_box(bm, wmap, (0.0, -0.26, 1.06), (0.32, 0.06, 0.42), 3, "Hips")
    add_box(bm, wmap, (0.0, -0.34, 2.00), (0.56, 0.08, 0.32), 4, "Chest")
    add_box(bm, wmap, (0.0, 0.22, 2.16), (0.64, 0.24, 0.42), 1, "Chest")

    # Massive Spartan pauldrons weighted mostly to Chest so they stay perched on shoulders overhead
    for side, sx in (("L", 1.0), ("R", -1.0)):
        pw: WeightList = [("Chest", 0.72), (f"UpperArm.{side}", 0.28)]
        add_sphere(bm, wmap, (sx * 0.54, -0.04, 2.12), (0.24, 0.26, 0.20), 4, pw, 1)
        add_cone(bm, wmap, (sx * 0.68, -0.04, 2.28), 0.07, 0.015, 0.22, 4, 5, pw, (0.0, sx * 0.75, 0.0))

    # Bull head, muzzle, nose ring, sweeping horns, ember eyes
    add_box(bm, wmap, (0.0, -0.18, 2.46), (0.42, 0.46, 0.38), 1, "Head")
    add_box(bm, wmap, (0.0, -0.46, 2.38), (0.30, 0.28, 0.24), 0, "Head")
    add_box(bm, wmap, (0.0, -0.61, 2.32), (0.14, 0.04, 0.14), 4, "Head", (0.0, math.pi / 4, 0.0))
    for sx in (-1.0, 1.0):
        add_sphere(bm, wmap, (sx * 0.13, -0.42, 2.52), (0.055, 0.04, 0.042), 6, "Head", 0)
        add_cone(bm, wmap, (sx * 0.30, -0.14, 2.58), 0.095, 0.06, 0.30, 6, 2, "Head", (0.0, sx * 1.25, 0.0))
        add_cone(bm, wmap, (sx * 0.48, -0.22, 2.74), 0.06, 0.015, 0.34, 6, 2, "Head", (-0.35, sx * 0.35, 0.0))
        add_box(bm, wmap, (sx * 0.26, -0.06, 2.44), (0.14, 0.06, 0.08), 0, "Head")

    # Continuous massive arms & legs
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_continuous_arm(
            bm, wmap, side,
            (sx * 0.50, -0.04, 2.08),
            (sx * 0.62, -0.04, 1.68),
            (sx * 0.64, -0.08, 1.28),
            (sx * 0.64, -0.12, 1.08),
            radii=(0.17, 0.14, 0.125, 0.135),
            mats=(0, 4, 1),
            chest_inset_x=0.18,
        )
        add_continuous_leg(
            bm, wmap, side,
            (sx * 0.26, 0.0, 1.24),
            (sx * 0.28, -0.04, 0.68),
            (sx * 0.28, 0.04, 0.16),
            (sx * 0.28, -0.22, 0.04),
            radii=(0.165, 0.135, 0.12),
            mats=(0, 1, 5),
            boot_size=(0.26, 0.38, 0.16),
        )

    # Obsidian & ember war greataxe gripped INSIDE Hand.R palm, angled forward-and-up
    grip_mat = Matrix.Translation((-0.64, -0.10, 1.18)) @ Euler((math.radians(38), 0.0, 0.0), "XYZ").to_matrix().to_4x4()
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.34, 0.0), (0.09, 1.56, 0.09), 1, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.98, 0.0), (0.12, 0.46, 0.72), 5, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -1.10, 0.0), (0.07, 0.18, 0.80), 6, "Hand.R")
    add_box_transformed(bm, wmap, grip_mat, (0.0, -0.84, 0.0), (0.16, 0.20, 0.26), 4, "Hand.R")

    mesh_obj = finalize_rigged_mesh("npc_minotaur_boss", bm, mats, arm_obj, wmap)
    add_minotaur_clips(arm_obj)

    return export_rigged_npc("npc_minotaur_boss", [arm_obj, mesh_obj], arm_obj) if save else {"id": "npc_minotaur_boss"}


def build_npc_tower_archer(save: bool = True) -> dict:
    """1.70m watchtower archer derived directly from character_base.blend's 52-bone rig."""
    bpy.ops.wm.open_mainfile(filepath=str(CHAR_BASE_BLEND))
    bpy.context.scene.render.fps = FPS

    arm_obj = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    empties = [o for o in bpy.data.objects if o.type == "EMPTY"]

    keep_clips = {"Idle", "Attack_Bow_Shot"}
    if arm_obj.animation_data:
        arm_obj.animation_data.action = None
        for tr in list(arm_obj.animation_data.nla_tracks):
            if tr.name not in keep_clips:
                arm_obj.animation_data.nla_tracks.remove(tr)
    for act in list(bpy.data.actions):
        if not any(act.name.endswith(c) or c in act.name for c in keep_clips):
            bpy.data.actions.remove(act, do_unlink=True)

    remove_regions = {
        "BaseCharacter_Torso",
        "BaseCharacter_Legs_Default",
        "BaseCharacter_Pelvis",
        "BaseCharacter_UpperLegs",
        "BaseCharacter_Feet",
        "BaseCharacter_Hands",
    }
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name in remove_regions:
            bpy.data.objects.remove(o, do_unlink=True)

    surviving_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    extra_objs: list[bpy.types.Object] = []

    def import_skinned_gear(glb_name: str, tint_hex: str | None = None) -> None:
        glb_path = ITEMS_DIR / glb_name
        if not glb_path.exists():
            print(f"[WARN] Missing fitted gear {glb_path}")
            return
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        imported = [o for o in bpy.data.objects if o not in before]
        for o in imported:
            if o.type == "MESH" and o.name.startswith("Icosphere"):
                bpy.data.objects.remove(o, do_unlink=True)
                continue
            if o.type == "MESH":
                o.parent = arm_obj
                mod = next((m for m in o.modifiers if m.type == "ARMATURE"), None)
                if mod is None:
                    mod = o.modifiers.new(name="Armature", type="ARMATURE")
                mod.object = arm_obj
                if tint_hex:
                    for mat in o.data.materials:
                        if mat and mat.node_tree and ("Tunic" in mat.name or "Cloth" in mat.name or "Linen" in mat.name):
                            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                            if bsdf:
                                rgba = hex_to_linear_rgba(tint_hex)
                                bsdf.inputs["Base Color"].default_value = rgba
                                mat.diffuse_color = rgba
                extra_objs.append(o)
            elif o.type == "ARMATURE":
                bpy.data.objects.remove(o, do_unlink=True)

    import_skinned_gear("gear_body_tunic.glb", tint_hex="#2f5d42")
    import_skinned_gear("gear_legs_trousers.glb")
    import_skinned_gear("gear_boots_leather.glb")
    import_skinned_gear("gear_gloves_leather.glb")

    def import_socket_gear(glb_name: str, socket_name: str) -> None:
        glb_path = ITEMS_DIR / glb_name
        if not glb_path.exists():
            print(f"[WARN] Missing socket gear {glb_path}")
            return
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        imported = [o for o in bpy.data.objects if o not in before]
        sock = bpy.data.objects.get(socket_name)
        roots = [o for o in imported if o.parent is None]
        if sock:
            for r in roots:
                r.parent = sock
                r.location = (0.0, 0.0, 0.0)
                r.rotation_euler = (0.0, 0.0, 0.0)
                r.scale = (1.0, 1.0, 1.0)
        extra_objs.extend(imported)

    import_socket_gear("gear_helm_iron.glb", "HelmSocket")
    import_socket_gear("gear_belt_leather.glb", "WaistSocket")
    import_socket_gear("weapon_bow_wood.glb", "HandSocket.L")

    back_sock = bpy.data.objects.get("BackSocket")
    if back_sock:
        leather_mat = make_material("Archer_Quiver_Leather", "#5c3d24", 0.85)
        fletch_mat = make_material("Archer_Quiver_Fletch", "#9b2c2c", 0.86)
        bm_q = bmesh.new()
        wmap_q: dict[bmesh.types.BMVert, WeightList] = {}
        add_cone(bm_q, wmap_q, (0.04, 0.06, 0.02), 0.048, 0.058, 0.44, 6, 0, "Spine2", (0.12, -0.34, 0.0))
        for dx in (-0.02, 0.0, 0.02):
            add_cone(bm_q, wmap_q, (-0.04 + dx, 0.09, 0.24), 0.015, 0.004, 0.11, 4, 1, "Spine2", (0.12, -0.34, 0.0))
        bmesh.ops.recalc_face_normals(bm_q, faces=bm_q.faces[:])
        bmesh.ops.triangulate(bm_q, faces=bm_q.faces[:])
        q_mesh = bpy.data.meshes.new("Archer_Quiver")
        bm_q.to_mesh(q_mesh)
        bm_q.free()
        q_obj = bpy.data.objects.new("Archer_Quiver", q_mesh)
        bpy.context.scene.collection.objects.link(q_obj)
        q_obj.data.materials.append(leather_mat)
        q_obj.data.materials.append(fletch_mat)
        q_obj.parent = back_sock
        q_obj.location = (0.0, 0.0, 0.0)
        q_obj.rotation_euler = (0.0, 0.0, 0.0)
        extra_objs.append(q_obj)

    export_objs = [arm_obj, *surviving_meshes, *empties, *extra_objs]
    return export_rigged_npc("npc_tower_archer", export_objs, arm_obj) if save else {"id": "npc_tower_archer"}


def build_all() -> list[dict]:
    return [
        build_npc_raider_goblin(save=True),
        build_npc_siege_brute(save=True),
        build_npc_minotaur_boss(save=True),
        build_npc_tower_archer(save=True),
    ]


if __name__ == "__main__":
    build_all()
