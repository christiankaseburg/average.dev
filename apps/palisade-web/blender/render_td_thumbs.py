"""Renders transparent isometric PNG thumbnails for all 9 buildable structures + Quadrant Citadel map.

Outputs PNGs to /tmp/palisade_td_thumbs/ so Node `sharp` converts them cleanly to WebP inside
apps/palisade-web/public/assets/ui/.

Usage:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/render_td_thumbs.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import sys

import bpy  # type: ignore[import-not-found]
from mathutils import Vector  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
STAGING_STRUCT = REPO_ROOT / "apps/palisade-web/assets/staging/structures"
STAGING_MAP = REPO_ROOT / "apps/palisade-web/assets/staging/maps/tower_defense"
MAP_JSON = REPO_ROOT / "libs/palisade-shared/src/maps/data/quadrant_citadel.map.json"
OUT_DIR = Path("/tmp/palisade_td_thumbs")

STRUCT_THUMBS = [
    ("wood_wall", STAGING_STRUCT / "wood_wall_straight.glb", 3.6),
    ("wood_tower", STAGING_STRUCT / "wood_tower.glb", 8.8),
    ("wood_gate", STAGING_STRUCT / "wood_gate.glb", 4.6),
    ("maritime_wall", STAGING_STRUCT / "maritime_wall_straight.glb", 3.8),
    ("coastal_watchtower", STAGING_STRUCT / "coastal_watchtower.glb", 9.0),
    ("citadel_gate", STAGING_STRUCT / "citadel_gate.glb", 4.8),
    ("enchanted_wall", STAGING_STRUCT / "enchanted_wall_straight.glb", 3.9),
    ("arcane_watchtower", STAGING_STRUCT / "arcane_watchtower.glb", 9.4),
    ("arcane_gate", STAGING_STRUCT / "arcane_gate.glb", 5.0),
]


def setup_lighting_and_cam(
    target: tuple[float, float, float],
    dist: float,
    res_x: int,
    res_y: int,
    transparent: bool,
    bg_hex: str = "#8fb9d6",
) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.view_settings.view_transform = "AgX"

    if not transparent:
        world = bpy.data.worlds.new("World")
        scene.world = world
        world.use_nodes = True
        bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
        h = bg_hex.lstrip("#")
        bg.inputs["Color"].default_value = (
            int(h[0:2], 16) / 255.0,
            int(h[2:4], 16) / 255.0,
            int(h[4:6], 16) / 255.0,
            1.0,
        )
        bg.inputs["Strength"].default_value = 1.0

    key_data = bpy.data.lights.new("Key", type="SUN")
    key_data.energy = 3.2
    key_data.color = (1.0, 0.96, 0.88)
    key = bpy.data.objects.new("Key", key_data)
    key.rotation_euler = Vector((-1.0, -0.8, -1.2)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(key)

    fill_data = bpy.data.lights.new("Fill", type="SUN")
    fill_data.energy = 1.2
    fill_data.color = (0.78, 0.89, 1.0)
    fill = bpy.data.objects.new("Fill", fill_data)
    fill.rotation_euler = Vector((1.0, 0.6, -0.4)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(fill)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 42.0
    cam = bpy.data.objects.new("Cam", cam_data)
    offset = Vector((dist * 0.68, -dist * 0.72, dist * 0.56))
    cam.location = Vector(target) + offset
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam


def render_structure_thumb(thumb_id: str, glb_path: Path, dist: float) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    min_z = min(v.z for v in pts)
    max_z = max(v.z for v in pts)
    target = (0.0, 0.0, (min_z + max_z) * 0.48)
    setup_lighting_and_cam(target, dist, 256, 256, transparent=True)
    out = OUT_DIR / f"{thumb_id}.png"
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    print(f"[THUMB] {out}")


def import_template(glb_path: Path, name: str) -> bpy.types.Collection:
    existing = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imported = [o for o in bpy.data.objects if o not in existing]
    col = bpy.data.collections.new(f"TPL_{name}")
    for o in imported:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
    return col


def render_map_thumb() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data = json.loads(MAP_JSON.read_text())
    ground_w = float(data["playableSize"])
    ground_d = float(data["playableSize"])
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, -0.02))
    ground = bpy.context.active_object
    ground.scale = (ground_w, ground_d, 1.0)
    gmat = bpy.data.materials.new("Ground")
    gmat.use_nodes = True
    bsdf = next(n for n in gmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.21, 0.48, 0.08, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.94
    ground.data.materials.append(gmat)

    templates: dict[str, bpy.types.Collection] = {}
    for prop in data.get("props", []):
        oid = prop["objectId"]
        glb = STAGING_MAP / f"{oid}.glb"
        if not glb.exists():
            continue
        if oid not in templates:
            templates[oid] = import_template(glb, oid)
        emp = bpy.data.objects.new(f"P_{oid}", None)
        emp.instance_type = "COLLECTION"
        emp.instance_collection = templates[oid]
        emp.location = (float(prop["x"]), -float(prop["z"]), float(prop.get("y", 0.0)))
        emp.rotation_euler = (0.0, 0.0, float(prop.get("rotationY", 0.0)))
        s = float(prop.get("scale", 1.0))
        emp.scale = (s, s, s)
        bpy.context.scene.collection.objects.link(emp)

    cit_col = import_template(STAGING_STRUCT / "td_sector_citadel.glb", "citadel")
    for sec in data.get("sectors", []):
        obj_pos = sec["objectivePos"]
        emp = bpy.data.objects.new(f"Cit_{sec['sectorIndex']}", None)
        emp.instance_type = "COLLECTION"
        emp.instance_collection = cit_col
        emp.location = (float(obj_pos["x"]), -float(obj_pos["z"]), 0.0)
        emp.rotation_euler = (0.0, 0.0, float(obj_pos.get("rotationY", 0.0)))
        bpy.context.scene.collection.objects.link(emp)

    setup_lighting_and_cam((0.0, 0.0, 1.5), 112.0, 640, 400, transparent=False, bg_hex="#6eb4e6")
    out = OUT_DIR / "map-thumb-quadrant-citadel.png"
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    print(f"[THUMB] {out}")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for tid, path, dist in STRUCT_THUMBS:
        if path.exists():
            render_structure_thumb(tid, path, dist)
    if MAP_JSON.exists():
        render_map_thumb()
    print("[ALL DONE] Rendered TD thumbnails.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        sys.exit(1)
