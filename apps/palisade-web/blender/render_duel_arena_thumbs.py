"""Renders verification views (3/4 + front elevation with 1.70m character ref)
and 16:10 lobby thumbnails for both modular Duel Arena maps.

Run via:
  /opt/homebrew/bin/blender --background --python-exit-code 1 \
    --python apps/palisade-web/blender/render_duel_arena_thumbs.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

REPO_ROOT = Path(__file__).resolve().parents[3]
STAGING_DIR = REPO_ROOT / "apps/palisade-web/assets/staging/maps/duel_arena"
MAP_DATA_DIR = REPO_ROOT / "libs/palisade-shared/src/maps/data"
CHAR_GLB = REPO_ROOT / "apps/palisade-web/assets/staging/characters/character_base.glb"
UI_OUT_DIR = REPO_ROOT / "apps/palisade-web/public/assets/ui"
VERIFY_DIR = Path("/Users/christiankaseburg/.gemini/antigravity/brain/73985189-2adb-4fa3-bb72-7664fc57756e/scratch")


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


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


def import_template(glb_path: Path, name_prefix: str) -> bpy.types.Collection:
    existing = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imported = [o for o in bpy.data.objects if o not in existing]
    col = bpy.data.collections.new(f"TPL_{name_prefix}")
    for o in imported:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
    return col


def instance_collection(
    col: bpy.types.Collection,
    name: str,
    location: tuple[float, float, float],
    rot_z: float,
    scale: float,
) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.instance_type = "COLLECTION"
    empty.instance_collection = col
    empty.location = location
    empty.rotation_euler = (0.0, 0.0, rot_z)
    empty.scale = (scale, scale, scale)
    bpy.context.scene.collection.objects.link(empty)
    return empty


def build_deck_disc(spec: dict) -> None:
    radius = float(spec.get("radiusMeters", 10.45))
    primary = hex_to_linear_rgba(spec.get("primaryStoneHex", "#cfc5b2"))
    accent = hex_to_linear_rgba(spec.get("accentGoldHex", "#c89e4e"))

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius, depth=0.04, location=(0, 0, -0.01))
    disc = bpy.context.active_object
    mat = bpy.data.materials.new("Deck_Stone")
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = primary
    bsdf.inputs["Roughness"].default_value = 0.90
    disc.data.materials.append(mat)

    for ring_r, thick in ((2.6, 0.22), (5.8, 0.16), (8.6, 0.14)):
        bpy.ops.mesh.primitive_torus_add(
            major_segments=48,
            minor_segments=6,
            major_radius=ring_r,
            minor_radius=thick * 0.25,
            location=(0, 0, 0.01),
        )
        torus = bpy.context.active_object
        tmat = bpy.data.materials.new(f"Deck_Gold_{ring_r}")
        tmat.use_nodes = True
        tbsdf = next(n for n in tmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        tbsdf.inputs["Base Color"].default_value = accent
        tbsdf.inputs["Roughness"].default_value = 0.65
        torus.data.materials.append(tmat)


def assemble_map(map_json_path: Path, include_character_ref: bool = False) -> dict:
    reset_scene()
    data = json.loads(map_json_path.read_text())
    env = data["environment"]

    # World sky background
    world = bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = hex_to_linear_rgba(env["backgroundColor"])
    bg.inputs["Strength"].default_value = 1.15

    # Lighting
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = float(env.get("sunIntensity", 1.7)) * 2.2
    sun_data.color = hex_to_linear_rgba(env.get("sunColor", "#fff3d6"))[:3]
    sun_data.angle = math.radians(3.5)
    sun = bpy.data.objects.new("Sun", sun_data)
    sun_pos = env.get("sunPosition", [20, 30, 16])
    # Convert glTF Y-up [x, y, z] -> Blender Z-up [x, -z, y]
    sun_vec = mathutils.Vector((sun_pos[0], -sun_pos[2], sun_pos[1]))
    sun.location = sun_vec
    sun.rotation_euler = (-sun_vec).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(sun)

    rim_data = bpy.data.lights.new("Rim", type="SUN")
    rim_data.energy = float(env.get("rimIntensity", 0.6)) * 1.4
    rim_data.color = hex_to_linear_rgba(env.get("rimColor", "#9cc7e8"))[:3]
    rim = bpy.data.objects.new("Rim", rim_data)
    rim.rotation_euler = mathutils.Vector((1, 1, -0.5)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(rim)

    # Island base
    island_col = import_template(STAGING_DIR / "duel_island_base.glb", "island")
    instance_collection(island_col, "IslandBase", (0.0, 0.0, 0.0), 0.0, 1.0)
    build_deck_disc(data["ground"].get("deckTexture", {}))

    # Props (convert glTF Y-up [x, y, z] -> Blender Z-up [x, -z, y]; rotationY -> rot_z)
    templates: dict[str, bpy.types.Collection] = {}
    for idx, prop in enumerate(data["props"]):
        obj_id = prop["objectId"]
        if obj_id not in templates:
            templates[obj_id] = import_template(STAGING_DIR / f"{obj_id}.glb", obj_id)
        bx = float(prop["x"])
        by = -float(prop["z"])
        bz = float(prop.get("y", 0.0))
        instance_collection(templates[obj_id], f"Prop_{idx}_{obj_id}", (bx, by, bz), float(prop["rotationY"]), float(prop.get("scale", 1.0)))

    # Floating shards ring
    shard_col = import_template(STAGING_DIR / "duel_floating_shard.glb", "shard")
    for i in range(10):
        ang = (i / 10.0) * math.tau + 0.25
        rad = 14.5 + (i % 3) * 2.1
        z = -4.8 + (i % 4) * 1.8
        instance_collection(shard_col, f"Shard_{i}", (math.cos(ang) * rad, math.sin(ang) * rad, z), ang, 0.8 + (i % 3) * 0.35)

    if include_character_ref and CHAR_GLB.exists():
        char_col = import_template(CHAR_GLB, "char")
        instance_collection(char_col, "CharRef_West", (-4.8, 0.0, 0.0), math.pi * 0.5, 1.0)
        instance_collection(char_col, "CharRef_East", (4.8, 0.0, 0.0), -math.pi * 0.5, 1.0)

    return data


def render_camera(
    location: tuple[float, float, float],
    target: tuple[float, float, float],
    out_path: Path,
    res_x: int,
    res_y: int,
    lens: float = 38.0,
) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out_path)
    scene.view_settings.view_transform = "AgX"

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam = bpy.data.objects.new("Cam", cam_data)
    cam.location = location
    direction = mathutils.Vector(target) - mathutils.Vector(location)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(write_still=True)
    print(f"[RENDER] Saved {out_path}")


def main() -> None:
    VERIFY_DIR.mkdir(parents=True, exist_ok=True)
    UI_OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Sky Ruins Terrace verification (3/4 + front elevation w/ character scale ref)
    assemble_map(MAP_DATA_DIR / "duel_arena_sky_ruins.map.json", include_character_ref=True)
    render_camera((24.0, -26.0, 17.5), (0.0, 0.0, -1.6), VERIFY_DIR / "duel_kit_verify_3q.png", 960, 640, 38.0)
    render_camera((0.0, -34.0, 1.5), (0.0, 0.0, -2.2), VERIFY_DIR / "duel_kit_verify_front.png", 960, 640, 42.0)

    # 2. Sky Ruins Terrace lobby thumbnail (no characters)
    assemble_map(MAP_DATA_DIR / "duel_arena_sky_ruins.map.json", include_character_ref=False)
    render_camera((22.0, -24.0, 16.5), (0.0, 0.0, -1.8), VERIFY_DIR / "thumb_sky_ruins.png", 640, 400, 38.0)

    # 3. Shattered Sanctum lobby thumbnail (no characters)
    assemble_map(MAP_DATA_DIR / "duel_arena_shattered_sanctum.map.json", include_character_ref=False)
    render_camera((23.0, -23.0, 15.5), (0.0, 0.0, -1.8), VERIFY_DIR / "thumb_shattered_sanctum.png", 640, 400, 38.0)


if __name__ == "__main__":
    main()
