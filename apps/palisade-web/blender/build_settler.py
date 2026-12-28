"""Builds the initial low-poly medieval Settler character for Palisade via Blender MCP.

Design:
  - Shirtless, bare-footed medieval villager wearing ONLY a pair of cloth trousers (pants)
    with a dark leather/rope waistband belt and rolled pant cuffs.
  - Faceted flat-shaded low-poly geometry (~800-1,100 triangles).
  - Canonical Palisade scale: 1 unit = 1m, ~1.70m tall, origin at feet center (0, 0, 0),
    facing Blender -Y (exports to glTF +Z).
  - Humanoid 13-bone rig (`Settler_RIG`) + `HandSocket.R` empty parented to `forearm.R`.
  - Three NLA animation tracks at 30 fps: `Idle` (loop), `Move` (loop), `Attack`.

Outputs:
  - apps/palisade-web/assets/development/characters/character_settler_raw.blend
  - apps/palisade-web/assets/staging/characters/character_settler.blend
  - apps/palisade-web/assets/staging/characters/character_settler.glb
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.environ.get(
    "PALISADE_REPO",
    "/Users/christiankaseburg/Documents/projects/personal/average.dev",
)
DEV_DIR = os.path.join(REPO_ROOT, "apps/palisade-web/assets/development/characters")
STAGING_DIR = os.path.join(REPO_ROOT, "apps/palisade-web/assets/staging/characters")
SCENE_NAME = "Palisade_Settler"
FPS = 30
TARGET_HEIGHT = 1.70

# Bone hierarchy (Blender Z-up, character faces -Y; +X is character's LEFT, -X is RIGHT).
BONE_SPECS = [
    ("root", None, (0.0, 0.0, 0.0), (0.0, 0.0, 0.14)),
    ("hips", "root", (0.0, 0.0, 0.84), (0.0, 0.0, 0.96)),
    ("spine", "hips", (0.0, 0.0, 0.96), (0.0, 0.0, 1.15)),
    ("chest", "spine", (0.0, 0.0, 1.15), (0.0, 0.0, 1.38)),
    ("head", "chest", (0.0, 0.0, 1.40), (0.0, 0.0, 1.66)),
    ("upper_arm.L", "chest", (0.23, 0.0, 1.33), (0.26, 0.0, 1.07)),
    ("forearm.L", "upper_arm.L", (0.26, 0.0, 1.07), (0.28, -0.02, 0.82)),
    ("upper_arm.R", "chest", (-0.23, 0.0, 1.33), (-0.26, 0.0, 1.07)),
    ("forearm.R", "upper_arm.R", (-0.26, 0.0, 1.07), (-0.28, -0.02, 0.82)),
    ("thigh.L", "hips", (0.105, 0.0, 0.84), (0.105, 0.0, 0.46)),
    ("shin.L", "thigh.L", (0.105, 0.0, 0.46), (0.105, 0.02, 0.07)),
    ("thigh.R", "hips", (-0.105, 0.0, 0.84), (-0.105, 0.0, 0.46)),
    ("shin.R", "thigh.R", (-0.105, 0.0, 0.46), (-0.105, 0.02, 0.07)),
]
BONE_NAMES = [b[0] for b in BONE_SPECS]


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def get_material(name: str, color_hex: str, roughness: float = 0.82) -> bpy.types.Material:
    full_name = f"Palisade_{name}"
    mat = bpy.data.materials.get(full_name)
    if mat is None:
        mat = bpy.data.materials.new(full_name)
    mat.use_nodes = True
    rgba = hex_rgba(color_hex)
    mat.diffuse_color = rgba
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def purge_owned_data() -> None:
    prefixes = ("Palisade_", "Settler_")
    for collection in (
        bpy.data.meshes,
        bpy.data.armatures,
        bpy.data.actions,
        bpy.data.cameras,
    ):
        for item in list(collection):
            if item.users == 0 and item.name.startswith(prefixes):
                collection.remove(item)


def create_clean_scene() -> bpy.types.Scene:
    old = bpy.data.scenes.get(SCENE_NAME)
    if old is not None:
        if len(bpy.data.scenes) == 1:
            bpy.context.window.scene = bpy.data.scenes.new("Palisade_Temp")
        for obj in list(old.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(old)
    purge_owned_data()

    scene = bpy.data.scenes.new(SCENE_NAME)
    scene.render.fps = FPS
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    bpy.context.window.scene = scene
    return scene


class LowPolyBuilder:
    def __init__(self, bones: list[str]) -> None:
        self.bm = bmesh.new()
        self.bones = list(bones)
        self.deform = self.bm.verts.layers.deform.verify()
        self.mat_names: list[str] = []
        self.mats: list[bpy.types.Material] = []

    def _mat_index(self, mat: bpy.types.Material) -> int:
        if mat.name not in self.mat_names:
            self.mat_names.append(mat.name)
            self.mats.append(mat)
        return self.mat_names.index(mat.name)

    @staticmethod
    def _matrix(
        loc: tuple[float, float, float],
        rot: tuple[float, float, float],
        scale: tuple[float, float, float],
    ) -> Matrix:
        rot_m = Euler(rot, "XYZ").to_matrix().to_4x4()
        return Matrix.Translation(loc) @ rot_m @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))

    def _finish(
        self,
        verts: list[bmesh.types.BMVert],
        mat: bpy.types.Material,
        bone: str,
    ) -> None:
        index = self._mat_index(mat)
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.material_index = index
            f.smooth = False
        group = self.bones.index(bone)
        for v in verts:
            v[self.deform][group] = 1.0

    def loft_segment(
        self,
        z0: float,
        z1: float,
        rx0: float,
        ry0: float,
        rx1: float,
        ry1: float,
        cx: float,
        cy: float,
        mat: bpy.types.Material,
        bone: str,
        segs: int = 8,
        y_off1: float = 0.0,
        twist: float = 0.0,
    ) -> None:
        """Builds a faceted tapered prism segment with flat end caps."""
        ring0 = []
        ring1 = []
        for i in range(segs):
            a = (i / segs) * math.tau + twist
            ca, sa = math.cos(a), math.sin(a)
            ring0.append(self.bm.verts.new((cx + ca * rx0, cy + sa * ry0, z0)))
            ring1.append(self.bm.verts.new((cx + ca * rx1, cy + y_off1 + sa * ry1, z1)))
        for i in range(segs):
            j = (i + 1) % segs
            self.bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i]))
        self.bm.faces.new(tuple(reversed(ring0)))
        self.bm.faces.new(tuple(ring1))
        self._finish(ring0 + ring1, mat, bone)

    def box(
        self,
        size: tuple[float, float, float],
        loc: tuple[float, float, float],
        mat: bpy.types.Material,
        bone: str,
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    ) -> None:
        res = bmesh.ops.create_cube(
            self.bm,
            size=1.0,
            matrix=self._matrix(loc, rot, size),
        )
        self._finish(res["verts"], mat, bone)

    def sphere(
        self,
        radius: float,
        loc: tuple[float, float, float],
        mat: bpy.types.Material,
        bone: str,
        scale: tuple[float, float, float] = (1.0, 1.0, 1.0),
        rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
        seg: int = 8,
        rings: int = 5,
    ) -> None:
        res = bmesh.ops.create_uvsphere(
            self.bm,
            u_segments=seg,
            v_segments=rings,
            radius=radius,
            matrix=self._matrix(loc, rot, scale),
        )
        self._finish(res["verts"], mat, bone)

    def build(self, scene: bpy.types.Scene, name: str) -> bpy.types.Object:
        mesh = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.mats:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        for bone in self.bones:
            obj.vertex_groups.new(name=bone)
        return obj


def build_settler_mesh(scene: bpy.types.Scene) -> bpy.types.Object:
    skin = get_material("Skin", "#DCAA82", roughness=0.78)
    pants = get_material("Pants", "#5E4B3A", roughness=0.88)
    pants_cuff = get_material("PantsCuff", "#4B3B2D", roughness=0.9)
    belt = get_material("Belt", "#382518", roughness=0.8)
    buckle = get_material("Buckle", "#A68B5B", roughness=0.45)
    hair = get_material("Hair", "#4A3424", roughness=0.86)
    eyes = get_material("Eyes", "#1E1916", roughness=0.45)

    b = LowPolyBuilder(BONE_NAMES)

    # --- Pants pelvis / hips (wearing only a pair of medieval trousers) ---
    b.loft_segment(0.76, 0.96, 0.18, 0.115, 0.17, 0.11, 0.0, 0.0, pants, "hips", segs=8, twist=math.pi / 8)
    # Waistband & rustic leather belt + brass buckle (facing -Y)
    b.loft_segment(0.91, 0.97, 0.178, 0.118, 0.174, 0.115, 0.0, 0.0, belt, "hips", segs=8, twist=math.pi / 8)
    b.box((0.06, 0.025, 0.055), (0.0, -0.112, 0.94), buckle, "hips")

    # --- Bare torso (waist -> ribcage -> broad shoulders/chest) ---
    b.loft_segment(0.95, 1.16, 0.155, 0.105, 0.172, 0.115, 0.0, 0.0, skin, "spine", segs=8, twist=math.pi / 8)
    b.loft_segment(1.14, 1.38, 0.172, 0.115, 0.21, 0.12, 0.0, -0.005, skin, "chest", segs=8, twist=math.pi / 8)
    # Subtle chest pectorals & collar definition facing -Y
    b.box((0.15, 0.036, 0.11), (0.072, -0.098, 1.27), skin, "chest", rot=(0.06, 0.0, -0.08))
    b.box((0.15, 0.036, 0.11), (-0.072, -0.098, 1.27), skin, "chest", rot=(0.06, 0.0, 0.08))

    # --- Neck, Head, Face & Hair ---
    b.loft_segment(1.36, 1.46, 0.07, 0.064, 0.062, 0.058, 0.0, 0.0, skin, "head", segs=6)
    b.sphere(0.122, (0.0, -0.005, 1.555), skin, "head", scale=(0.88, 0.96, 1.1), seg=8, rings=5)
    # Jaw / chin definition
    b.box((0.11, 0.09, 0.08), (0.0, -0.04, 1.472), skin, "head", rot=(0.15, 0.0, 0.0))
    # Nose pointing toward -Y
    b.box((0.032, 0.045, 0.046), (0.0, -0.122, 1.542), skin, "head", rot=(-0.2, 0.0, 0.0))
    # Cropped medieval hair cap (slightly larger & raised so skin never pokes through crown)
    b.sphere(0.136, (0.0, 0.015, 1.608), hair, "head", scale=(0.92, 1.02, 0.88), seg=8, rings=5)
    b.box((0.165, 0.08, 0.058), (0.0, -0.078, 1.642), hair, "head", rot=(0.18, 0.0, 0.0))
    b.box((0.145, 0.065, 0.095), (0.0, 0.092, 1.575), hair, "head", rot=(-0.18, 0.0, 0.0))
    # Eyes facing -Y
    for sx in (1.0, -1.0):
        b.box((0.028, 0.018, 0.022), (sx * 0.042, -0.11, 1.564), eyes, "head")
        # Ears
        b.box((0.025, 0.038, 0.055), (sx * 0.11, 0.005, 1.548), skin, "head")

    # --- Arms & Legs (mirrored: L at +X, R at -X) ---
    for tag, sx in (("L", 1.0), ("R", -1.0)):
        uarm = f"upper_arm.{tag}"
        farm = f"forearm.{tag}"
        thigh = f"thigh.{tag}"
        shin = f"shin.{tag}"

        # Fuller shoulder cap blending cleanly into the chest & bare upper arm
        b.sphere(0.082, (sx * 0.212, -0.002, 1.32), skin, uarm, scale=(1.05, 0.96, 0.95), seg=6, rings=4)
        b.loft_segment(1.06, 1.33, 0.056, 0.056, 0.072, 0.066, sx * 0.242, 0.0, skin, uarm, segs=6)
        # Centered elbow cap & bare forearm + hand
        b.sphere(0.058, (sx * 0.258, 0.0, 1.07), skin, farm, seg=6, rings=4)
        b.loft_segment(0.84, 1.07, 0.045, 0.045, 0.056, 0.056, sx * 0.268, -0.008, skin, farm, segs=6, y_off1=0.008)
        # Blocky low-poly hand & thumb
        b.box((0.064, 0.088, 0.105), (sx * 0.278, -0.018, 0.79), skin, farm)
        b.box((0.026, 0.038, 0.048), (sx * 0.24, -0.053, 0.805), skin, farm, rot=(0.35, 0.0, 0.0))

        # Pants legs: thigh -> knee -> cuffed calf -> bare ankle -> bare foot flush at Z=0
        b.loft_segment(0.45, 0.84, 0.072, 0.074, 0.095, 0.098, sx * 0.105, 0.0, pants, thigh, segs=8, twist=math.pi / 8)
        b.sphere(0.072, (sx * 0.105, -0.005, 0.46), pants, shin, scale=(0.95, 1.0, 0.9), seg=6, rings=4)
        b.loft_segment(0.20, 0.46, 0.062, 0.064, 0.074, 0.074, sx * 0.105, 0.012, pants, shin, segs=8, y_off1=-0.012, twist=math.pi / 8)
        # Rolled pants cuff
        b.loft_segment(0.17, 0.225, 0.068, 0.07, 0.068, 0.07, sx * 0.105, 0.014, pants_cuff, shin, segs=8, twist=math.pi / 8)
        # Bare ankle & shin bottom
        b.loft_segment(0.07, 0.175, 0.046, 0.05, 0.052, 0.054, sx * 0.105, 0.016, skin, shin, segs=6)
        # Bare foot sitting flush at Z = 0.0, toes pointing forward (-Y)
        b.box((0.095, 0.215, 0.072), (sx * 0.105, -0.048, 0.036), skin, shin)
        b.box((0.09, 0.055, 0.045), (sx * 0.105, -0.15, 0.0225), skin, shin)

    return b.build(scene, "Settler_Mesh")


def build_armature(scene: bpy.types.Scene) -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("Settler_RIG")
    arm_obj = bpy.data.objects.new("Settler_RIG", arm_data)
    scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)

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
    socket.parent_bone = "forearm.R"
    # Origin sits at forearm.R tail (wrist); offset slightly into palm center.
    socket.location = (0.0, -0.04, 0.0)
    return socket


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


def pose_idle(t: float) -> dict:
    s = math.sin(t * math.tau)
    s2 = math.sin(t * math.tau * 2.0)
    return {
        "hips": {"loc": (0.0, 0.0, 0.012 * s), "rot": (0.0, 0.02 * s, 0.0)},
        "spine": {"rot": (0.03 + 0.018 * s, 0.0, 0.0)},
        "chest": {"rot": (0.02 + 0.025 * s, -0.025 * s, 0.0)},
        "head": {"rot": (-0.025 - 0.015 * s, 0.04 * s, 0.0)},
        "upper_arm.L": {"rot": (-0.06 + 0.045 * s, 0.0, -0.10 - 0.02 * s2)},
        "forearm.L": {"rot": (-0.22 - 0.04 * s, 0.0, 0.0)},
        "upper_arm.R": {"rot": (-0.06 - 0.045 * s, 0.0, 0.10 + 0.02 * s2)},
        "forearm.R": {"rot": (-0.22 + 0.04 * s, 0.0, 0.0)},
        "thigh.L": {"rot": (-0.03 + 0.02 * s, 0.0, -0.02)},
        "shin.L": {"rot": (0.06 - 0.02 * s, 0.0, 0.0)},
        "thigh.R": {"rot": (-0.03 - 0.02 * s, 0.0, 0.02)},
        "shin.R": {"rot": (0.06 + 0.02 * s, 0.0, 0.0)},
    }


def pose_move(t: float) -> dict:
    phase = t * math.tau
    stride = math.sin(phase)
    bounce = abs(math.cos(phase))
    # For down-pointing bones: negative X swings forward (-Y), positive X bends knee backward (+Y).
    knee_l = max(0.0, -math.cos(phase)) * 0.72 + 0.10
    knee_r = max(0.0, math.cos(phase)) * 0.72 + 0.10
    return {
        "hips": {"loc": (0.0, 0.0, 0.045 * bounce), "rot": (0.06, -0.10 * stride, 0.0)},
        "spine": {"rot": (0.10, 0.08 * stride, 0.0)},
        "chest": {"rot": (0.06, 0.12 * stride, 0.0)},
        "head": {"rot": (-0.12, -0.06 * stride, 0.0)},
        "thigh.L": {"rot": (-0.58 * stride, 0.0, 0.0)},
        "shin.L": {"rot": (knee_l, 0.0, 0.0)},
        "thigh.R": {"rot": (0.58 * stride, 0.0, 0.0)},
        "shin.R": {"rot": (knee_r, 0.0, 0.0)},
        "upper_arm.L": {"rot": (0.52 * stride, 0.0, -0.10)},
        "forearm.L": {"rot": (-0.55 - 0.25 * max(0.0, -stride), 0.0, 0.0)},
        "upper_arm.R": {"rot": (-0.52 * stride, 0.0, 0.10)},
        "forearm.R": {"rot": (-0.55 - 0.25 * max(0.0, stride), 0.0, 0.0)},
    }


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    u = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return u * u * (3.0 - 2.0 * u)


def lerp(a: float, b: float, u: float) -> float:
    return a + (b - a) * u


def pose_attack(t: float) -> dict:
    # 0.00 -> 0.35: wind-up right side back
    # 0.35 -> 0.58: explosive forward strike (-Y)
    # 0.58 -> 1.00: follow-through & recover to ready stance
    if t < 0.35:
        u = smoothstep(0.0, 0.35, t)
        twist = lerp(0.0, -0.42, u)
        arm_r_x = lerp(-0.10, 0.72, u)
        arm_r_z = lerp(0.10, 0.38, u)
        fore_r_x = lerp(-0.25, -1.10, u)
        arm_l_x = lerp(-0.10, -0.48, u)
        hips_lean = lerp(0.0, -0.06, u)
        step_l = lerp(0.0, -0.22, u)
        step_r = lerp(0.0, 0.18, u)
    elif t < 0.58:
        u = smoothstep(0.35, 0.58, t)
        twist = lerp(-0.42, 0.52, u)
        arm_r_x = lerp(0.72, -1.48, u)
        arm_r_z = lerp(0.38, -0.05, u)
        fore_r_x = lerp(-1.10, -0.22, u)
        arm_l_x = lerp(-0.48, 0.42, u)
        hips_lean = lerp(-0.06, 0.18, u)
        step_l = lerp(-0.22, -0.30, u)
        step_r = lerp(0.18, 0.32, u)
    else:
        u = smoothstep(0.58, 1.0, t)
        twist = lerp(0.52, 0.0, u)
        arm_r_x = lerp(-1.48, -0.10, u)
        arm_r_z = lerp(-0.05, 0.10, u)
        fore_r_x = lerp(-0.22, -0.25, u)
        arm_l_x = lerp(0.42, -0.10, u)
        hips_lean = lerp(0.18, 0.0, u)
        step_l = lerp(-0.30, 0.0, u)
        step_r = lerp(0.32, 0.0, u)

    return {
        "hips": {"loc": (0.0, 0.0, -0.03 * abs(hips_lean)), "rot": (hips_lean * 0.4, twist * 0.45, 0.0)},
        "spine": {"rot": (hips_lean * 0.6, twist * 0.45, 0.0)},
        "chest": {"rot": (hips_lean * 0.5, twist * 0.55, 0.0)},
        "head": {"rot": (-hips_lean * 0.8, -twist * 0.65, 0.0)},
        "upper_arm.R": {"rot": (arm_r_x, 0.0, arm_r_z)},
        "forearm.R": {"rot": (fore_r_x, 0.0, 0.0)},
        "upper_arm.L": {"rot": (arm_l_x, 0.0, -0.16)},
        "forearm.L": {"rot": (-0.65, 0.0, 0.0)},
        "thigh.L": {"rot": (step_l, 0.0, 0.0)},
        "shin.L": {"rot": (max(0.08, -step_l * 0.65), 0.0, 0.0)},
        "thigh.R": {"rot": (step_r, 0.0, 0.0)},
        "shin.R": {"rot": (0.14 + max(0.0, step_r * 0.4), 0.0, 0.0)},
    }


def save_scene_blend(scene: bpy.types.Scene, filepath: str) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.data.libraries.write(filepath, {scene}, fake_user=True, compress=True)


def export_glb(scene: bpy.types.Scene, objs: list[bpy.types.Object], filepath: str) -> int:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.context.window.scene = scene
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.hide_viewport = False
        obj.hide_render = False
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    wanted = {
        "filepath": filepath,
        "export_format": "GLB",
        "use_selection": True,
        "use_active_scene": True,
        "export_apply": False,
        "export_animations": True,
        "export_animation_mode": "NLA_TRACKS",
        "export_nla_strips": True,
        "export_anim_slide_to_zero": True,
        "export_skins": True,
        "export_def_bones": True,
        "export_materials": "EXPORT",
        "export_image_format": "NONE",
        "export_cameras": False,
        "export_lights": False,
        "export_yup": True,
        "export_vertex_color": "NONE",
        "export_optimize_animation_size": True,
        "export_force_sampling": True,
    }
    kwargs = {k: v for k, v in wanted.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**kwargs)
    return os.path.getsize(filepath)


def run() -> dict:
    scene = create_clean_scene()
    mesh_obj = build_settler_mesh(scene)
    arm_obj = build_armature(scene)

    # Normalize exact height to TARGET_HEIGHT (1.70m) with soles flush at Z = 0.
    bpy.context.view_layer.update()
    corners = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    min_z = min(v.z for v in corners)
    max_z = max(v.z for v in corners)
    raw_h = max(1e-5, max_z - min_z)
    scale_factor = TARGET_HEIGHT / raw_h

    for obj in (mesh_obj, arm_obj):
        obj.scale = (scale_factor, scale_factor, scale_factor)
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    bpy.context.view_layer.update()
    corners = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    min_z = min(v.z for v in corners)
    if abs(min_z) > 1e-5:
        for obj in (mesh_obj, arm_obj):
            obj.location.z -= min_z
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # Bind mesh to armature
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    socket = attach_socket(scene, arm_obj)

    add_clip(arm_obj, "Idle", 60, pose_idle, step=4, loop=True)
    add_clip(arm_obj, "Move", 24, pose_move, step=2, loop=True)
    add_clip(arm_obj, "Attack", 24, pose_attack, step=2, loop=False)

    # Mute all tracks so viewport defaults to clean rest pose while glTF still exports every track.
    for track in arm_obj.animation_data.nla_tracks:
        track.mute = True
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)

    dev_blend = os.path.join(DEV_DIR, "character_settler_raw.blend")
    staging_blend = os.path.join(STAGING_DIR, "character_settler.blend")
    staging_glb = os.path.join(STAGING_DIR, "character_settler.glb")

    save_scene_blend(scene, dev_blend)
    save_scene_blend(scene, staging_blend)
    glb_bytes = export_glb(scene, [arm_obj, mesh_obj, socket], staging_glb)

    mesh_obj.data.calc_loop_triangles()
    tris = len(mesh_obj.data.loop_triangles)
    bpy.context.view_layer.update()
    pts = [mesh_obj.matrix_world @ Vector(c) for c in mesh_obj.bound_box]
    mins = [round(min(p[i] for p in pts), 4) for i in range(3)]
    maxs = [round(max(p[i] for p in pts), 4) for i in range(3)]
    dims = [round(maxs[i] - mins[i], 3) for i in range(3)]
    tracks = [t.name for t in arm_obj.animation_data.nla_tracks]

    summary = {
        "tris": tris,
        "bones": len(arm_obj.data.bones),
        "nla_tracks": tracks,
        "dims_blender_xyz": dims,
        "min_blender_xyz": mins,
        "max_blender_xyz": maxs,
        "glb_bytes": glb_bytes,
        "socket": socket.name,
        "dev_blend": dev_blend,
        "staging_blend": staging_blend,
        "staging_glb": staging_glb,
    }
    print("[SETTLER_BUILT] " + json.dumps(summary))
    return summary


if __name__ == "__main__":
    run()
