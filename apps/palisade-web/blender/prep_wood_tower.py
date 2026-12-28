"""Non-destructive Blender prep script that adds scale/origin anchors to wood_tower.blend.

Run from the monorepo root:
  blender --background --python-exit-code 1 --python apps/palisade-web/blender/prep_wood_tower.py

Reads `apps/palisade-web/assets/development/structures/wood_tower.blend` (without modifying it),
detects the flat wooden lookout platform deck (`ScaleAnchor_Deck`) via upward horizontal face
area in the mid-height band, computes the square tower shaft center (`OriginAnchor`) so the
protruding front ladder (Blender -Y / glTF +Z) does not skew grid alignment or wall seams, and
writes `apps/palisade-web/assets/development/structures/wood_tower_prepped.blend`.
"""

from __future__ import annotations

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
STRUCTURES_DEV_DIR = REPO_ROOT / "apps/palisade-web/assets/development/structures"
SOURCE_BLEND = STRUCTURES_DEV_DIR / "wood_tower.blend"
OUTPUT_BLEND = STRUCTURES_DEV_DIR / "wood_tower_prepped.blend"


def create_empty(bpy, name: str, location: tuple[float, float, float]) -> None:
    existing = bpy.data.objects.get(name)
    if existing is not None:
        bpy.data.objects.remove(existing, do_unlink=True)
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.35
    empty.location = location
    bpy.context.scene.collection.objects.link(empty)


def main() -> None:
    import bpy  # type: ignore[import-not-found]

    if not SOURCE_BLEND.exists():
        raise FileNotFoundError(f"Source blend not found: {SOURCE_BLEND}")

    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND))
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    bpy.context.view_layer.update()
    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No MESH objects found in wood_tower.blend")

    zs: list[float] = []
    for obj in mesh_objs:
        mat = obj.matrix_world
        for v in obj.data.vertices:
            zs.append((mat @ v.co).z)
    min_z = min(zs)
    max_z = max(zs)
    total_h = max_z - min_z

    # Find the flat wooden platform deck surface using upward-facing horizontal polygon area.
    bin_step = 0.01 * total_h
    area_bins: dict[float, float] = {}
    for obj in mesh_objs:
        mat = obj.matrix_world
        normal_mat = mat.to_3x3().inverted().transposed()
        for poly in obj.data.polygons:
            n = (normal_mat @ poly.normal).normalized()
            c = mat @ poly.center
            if n.z > 0.85 and (min_z + 0.45 * total_h) <= c.z <= (min_z + 0.56 * total_h):
                key = round((c.z - min_z) / bin_step) * bin_step + min_z
                area_bins[key] = area_bins.get(key, 0.0) + poly.area

    if not area_bins:
        raise RuntimeError("Unable to detect flat deck floor in 0.45..0.56 height band.")

    deck_z = max(area_bins, key=area_bins.get)
    deck_area = area_bins[deck_z]

    # Measure the square deck band just around deck_z to find the ladder-free shaft center.
    band_lo = deck_z - 0.01 * total_h
    band_hi = deck_z + 0.04 * total_h
    bx: list[float] = []
    by: list[float] = []
    for obj in mesh_objs:
        mat = obj.matrix_world
        for v in obj.data.vertices:
            pt = mat @ v.co
            if band_lo <= pt.z <= band_hi:
                bx.append(pt.x)
                by.append(pt.y)

    if not bx:
        raise RuntimeError("No vertices found in deck shaft band.")

    shaft_cx = (min(bx) + max(bx)) * 0.5
    shaft_cy = (min(by) + max(by)) * 0.5

    # Verify shaft symmetry in the lower wall band (0.35..0.40 H) ignoring front ladder (-Y).
    wall_xs: list[float] = []
    wall_ys: list[float] = []
    for obj in mesh_objs:
        mat = obj.matrix_world
        for v in obj.data.vertices:
            pt = mat @ v.co
            if (min_z + 0.35 * total_h) <= pt.z <= (min_z + 0.40 * total_h):
                wall_xs.append(pt.x)
                wall_ys.append(pt.y)

    half_w = (max(wall_xs) - min(wall_xs)) * 0.5
    back_dist = max(wall_ys) - shaft_cy

    create_empty(bpy, "ScaleAnchor_Deck", (shaft_cx, shaft_cy, deck_z))
    create_empty(bpy, "OriginAnchor", (shaft_cx, shaft_cy, min_z))

    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT_BLEND), compress=True)
    print(
        f"[PREPPED] {OUTPUT_BLEND.relative_to(REPO_ROOT)} | "
        f"rawH={total_h:.4f}m | deckZ={deck_z:.4f}m (frac={(deck_z - min_z) / total_h:.4f}, area={deck_area:.3f}m^2) | "
        f"OriginAnchor=({shaft_cx:.4f}, {shaft_cy:.4f}, {min_z:.4f}) | "
        f"deckBand=({max(bx) - min(bx):.3f} x {max(by) - min(by):.3f}m) | "
        f"shaftSymmetry: halfW={half_w:.3f}m, backDist={back_dist:.3f}m"
    )


if __name__ == "__main__":
    main()
