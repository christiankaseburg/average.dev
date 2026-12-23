"""
Shared helpers for building Christmas Party placeholder assets in Blender through the Blender MCP.

Run (from the MCP `execute_blender_code` tool):

    import sys, importlib
    sys.path.insert(0, '<repo>/apps/christmas-party-web/blender')
    import cp_common, build_characters
    importlib.reload(cp_common); importlib.reload(build_characters)
    build_characters.run()

Conventions (see .agents/skills/christmas-party-game-assets/SKILL.md):
  * 1 unit = 1 metre. Blender Z-up; characters face Blender -Y (exports as glTF +Z).
  * Everything is built in its own Scene, so the artist's open file is never modified.
  * Tiers: development (raw .blend) -> staging (cleaned .blend + .glb) -> production (optimized .glb).
"""
import json
import math
import os

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO = os.environ.get("CP_REPO", "/Users/christiankaseburg/Documents/projects/personal/average.dev")
ASSET_ROOT = os.path.join(REPO, "assets", "christmas_party_assets")
FPS = 30


# --------------------------------------------------------------------------- paths
def tier_path(tier, *parts):
    path = os.path.join(ASSET_ROOT, tier, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


# --------------------------------------------------------------------------- colours / materials
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(value, alpha=1.0):
    value = value.lstrip("#")
    r, g, b = (int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def get_material(name, color_hex, roughness=0.75, emission=None):
    """Flat, palette-style Principled material (no textures => tiny GLBs, one draw call per colour)."""
    full = f"CP_{name}"
    mat = bpy.data.materials.get(full)
    if mat is None:
        mat = bpy.data.materials.new(full)
    mat.use_nodes = True
    rgba = hex_rgba(color_hex)
    mat.diffuse_color = rgba  # viewport / workbench colour (used for thumbnails)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        er = hex_rgba(emission)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = er
            bsdf.inputs["Emission Strength"].default_value = 0.6
    return mat


# --------------------------------------------------------------------------- scenes
OWNED_PREFIXES = ("Char_", "Rig_", "CP_", "Map_", "Prop_", "Fx_")


def purge_owned_data():
    """Removes unused datablocks created by earlier runs (never touches anything the artist owns)."""
    for collection in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.cameras, bpy.data.curves):
        for item in list(collection):
            if item.users == 0 and item.name.startswith(OWNED_PREFIXES):
                collection.remove(item)


def new_scene(name):
    """Creates (replacing any previous run) a dedicated scene and makes it the active window scene."""
    old = bpy.data.scenes.get(name)
    if old:
        if len(bpy.data.scenes) == 1:  # Blender refuses to remove the last scene: park the window on a temp one
            bpy.context.window.scene = bpy.data.scenes.new("CP_Temp")
        for obj in list(old.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(old)
    purge_owned_data()
    scene = bpy.data.scenes.new(name)
    scene.render.fps = FPS
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    bpy.context.window.scene = scene
    return scene


def remove_scene(name):
    scene = bpy.data.scenes.get(name)
    if not scene:
        return
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.scenes.remove(scene)
    purge_owned_data()


def link(scene, obj):
    scene.collection.objects.link(obj)
    return obj


# --------------------------------------------------------------------------- mesh builder
class MeshBuilder:
    """Accumulates primitives into one mesh with per-primitive material and (optional) bone weights."""

    def __init__(self, name, bones=None):
        self.name = name
        self.bm = bmesh.new()
        self.mat_names = []
        self.mats = []
        self.bones = list(bones or [])
        self.deform = self.bm.verts.layers.deform.verify() if self.bones else None

    def _mat_index(self, mat):
        if mat.name not in self.mat_names:
            self.mat_names.append(mat.name)
            self.mats.append(mat)
        return self.mat_names.index(mat.name)

    @staticmethod
    def _matrix(loc, rot, scale):
        rot_m = Euler(rot, "XYZ").to_matrix().to_4x4()
        return Matrix.Translation(loc) @ rot_m @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))

    def _finish(self, verts, mat, bone):
        index = self._mat_index(mat)
        faces = {f for v in verts for f in v.link_faces}
        for f in faces:
            f.material_index = index
            f.smooth = False
        if bone is not None and self.deform is not None:
            group = self.bones.index(bone)
            for v in verts:
                v[self.deform][group] = 1.0

    def sphere(self, radius, loc, mat, bone=None, scale=(1, 1, 1), rot=(0, 0, 0), seg=8, rings=6):
        res = bmesh.ops.create_uvsphere(
            self.bm, u_segments=seg, v_segments=rings, radius=radius, matrix=self._matrix(loc, rot, scale)
        )
        self._finish(res["verts"], mat, bone)

    def cone(self, r1, r2, depth, loc, mat, bone=None, scale=(1, 1, 1), rot=(0, 0, 0), seg=8):
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            cap_tris=False,
            segments=seg,
            radius1=r1,
            radius2=r2,
            depth=depth,
            matrix=self._matrix(loc, rot, scale),
        )
        self._finish(res["verts"], mat, bone)

    def cyl(self, radius, depth, loc, mat, bone=None, scale=(1, 1, 1), rot=(0, 0, 0), seg=8):
        self.cone(radius, radius, depth, loc, mat, bone, scale, rot, seg)

    def strut(self, p0, p1, radius, mat, bone=None, seg=6, radius2=None):
        """Cylinder (or tapered cone) between two points."""
        a, b = Vector(p0), Vector(p1)
        direction = b - a
        length = direction.length
        rot = Vector((0, 0, 1)).rotation_difference(direction.normalized()).to_euler()
        self.cone(radius, radius if radius2 is None else radius2, length, tuple((a + b) / 2), mat, bone, rot=tuple(rot), seg=seg)

    def box(self, size, loc, mat, bone=None, rot=(0, 0, 0)):
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=self._matrix(loc, rot, size))
        self._finish(res["verts"], mat, bone)

    def build(self, scene, name=None, location=(0, 0, 0)):
        mesh = bpy.data.meshes.new(name or self.name)
        self.bm.normal_update()
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.mats:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name or self.name, mesh)
        obj.location = location
        link(scene, obj)
        for bone in self.bones:
            obj.vertex_groups.new(name=bone)
        return obj


def triangle_count(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def bounds(obj):
    pts = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mins = [min(p[i] for p in pts) for i in range(3)]
    maxs = [max(p[i] for p in pts) for i in range(3)]
    return mins, maxs


# --------------------------------------------------------------------------- armature + animation
def make_armature(scene, name, bone_specs, location=(0, 0, 0)):
    """bone_specs: [(name, parent|None, head, tail)]. Local X is aligned with world X for every bone."""
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    arm_obj.location = location
    link(scene, arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, parent, head, tail in bone_specs:
        eb = arm_data.edit_bones.new(bone_name)
        eb.head = head
        eb.tail = tail
        if parent:
            eb.parent = arm_data.edit_bones[parent]
        y = (Vector(tail) - Vector(head)).normalized()
        z = Vector((1, 0, 0)).cross(y)
        eb.align_roll(z)
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
    return arm_obj


def skin(mesh_obj, arm_obj):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj


def add_clip(arm_obj, clip_name, frame_count, pose_fn, step=1, loop=True):
    """
    Bakes one clip into an NLA track named `clip_name` (the glTF exporter uses track names).

    pose_fn(t, frame) -> {bone: {"rot": (x, y, z), "loc": (x, y, z)}} where t in [0, 1].
    For looping clips the last key equals the first so it cycles cleanly.
    """
    ad = arm_obj.animation_data_create()
    action = bpy.data.actions.new(f"{arm_obj.name}_{clip_name}")
    ad.action = action
    for pb in arm_obj.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    frames = list(range(0, frame_count, step))
    if frames[-1] != frame_count:
        frames.append(frame_count)
    for frame in frames:
        t = frame / frame_count
        if loop and frame == frame_count:
            t = 0.0
        pose = pose_fn(t, frame)
        for pb in arm_obj.pose.bones:
            data = pose.get(pb.name, {})
            pb.rotation_euler = data.get("rot", (0, 0, 0))
            pb.location = data.get("loc", (0, 0, 0))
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
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    return action


# --------------------------------------------------------------------------- export / save
def save_blend(scene, path):
    """Writes only this scene (and what it references) to `path`, leaving the live session untouched."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.data.libraries.write(path, {scene}, fake_user=True, compress=True)
    return path


def export_glb(scene, objects, path, animations=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.window.scene = scene
    view_layer = bpy.context.view_layer
    for obj in scene.objects:
        obj.select_set(False)
    for obj in objects:
        obj.select_set(True)
    view_layer.objects.active = objects[0]
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    wanted = {
        "filepath": path,
        "export_format": "GLB",
        "use_selection": True,
        "use_active_scene": True,
        "export_apply": False,
        "export_animations": animations,
        "export_animation_mode": "NLA_TRACKS",
        "export_skins": True,
        "export_materials": "EXPORT",
        "export_image_format": "NONE",
        "export_cameras": False,
        "export_lights": False,
        "export_yup": True,
        "export_vertex_color": "NONE",
        "export_optimize_animation_size": True,
        "export_force_sampling": True,
        "export_nla_strips": True,
    }
    kwargs = {k: v for k, v in wanted.items() if k in props}
    bpy.ops.export_scene.gltf(**kwargs)
    return os.path.getsize(path)


def report(label, data):
    print(f"[{label}] " + json.dumps(data, default=str))


# --------------------------------------------------------------------------- asset groups
def finalize_group(scene, group, blend_name, assets, budgets, spacing=14.0):
    """
    assets: {asset_name: [objects]} (each asset built around the origin).
    Saves the development .blend (raw layout), validates budgets, exports one staging .glb per asset
    and saves the staging .blend. Returns a report dict.
    """
    # Lay assets out in a row so the .blend is easy to browse; exports temporarily zero the offset.
    offsets = {}
    for index, (name, objs) in enumerate(assets.items()):
        offsets[name] = (index * spacing, 0.0, 0.0)
        for obj in objs:
            if obj.parent is None:
                obj.location = offsets[name]
    save_blend(scene, tier_path("development", group, f"{blend_name}_wip.blend"))

    stats = {}
    for name, objs in assets.items():
        tris = sum(triangle_count(o) for o in objs if o.type == "MESH")
        budget = budgets.get(name)
        stats[name] = {"tris": tris, "budget": budget}
        if budget is not None and tris > budget:
            raise RuntimeError(f"{name} over triangle budget: {tris} > {budget}")
        for obj in objs:
            if obj.parent is None:
                obj.location = (0, 0, 0)
        mins = [1e9] * 3
        maxs = [-1e9] * 3
        for obj in objs:
            if obj.type == "MESH":
                lo, hi = bounds(obj)
                mins = [min(a, b) for a, b in zip(mins, lo)]
                maxs = [max(a, b) for a, b in zip(maxs, hi)]
        # Report in glTF axes (x, y=up, z=-blender_y).
        stats[name]["size_xyz"] = [round(maxs[0] - mins[0], 2), round(maxs[2] - mins[2], 2), round(maxs[1] - mins[1], 2)]
        stats[name]["min_up"] = round(mins[2], 3)
        stats[name]["bytes"] = export_glb(scene, objs, tier_path("staging", group, f"{name}.glb"))
        for obj in objs:
            if obj.parent is None:
                obj.location = offsets[name]
    save_blend(scene, tier_path("staging", group, f"{blend_name}.blend"))
    report(group, stats)
    return stats
