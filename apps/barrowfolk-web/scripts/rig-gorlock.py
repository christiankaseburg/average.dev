"""Idempotent headless Blender rigging & animation script for GorlockBoss.

Usage:
  blender --background assets/staging/barrowfolk/npcs/GorlockBoss.blend \
    --python-exit-code 1 \
    --python apps/barrowfolk-web/scripts/rig-gorlock.py \
    -- --render-preview /tmp/gorlock_previews

What it does:
  1. Removes any prior Gorlock_RIG, armature modifiers, vertex groups, actions,
     and NLA tracks so repeated runs are clean and reproducible.
  2. Ensures Gorlock is centered at X=0, Y=0 with min Z=0, facing Blender -Y
     (Three.js +Z), preserving full crisp clockwork geometry (no decimation).
  3. Splits materials into `Gorlock_Body` and `Gorlock_Gears` (both sharing
     `Image_0`) so Three.js can apply electricity & random spark shaders strictly
     to the gears, chest clockwork, and levitation rings.
  4. Detects connected mesh islands via `bmesh` and maps every major gear, inner
     cyan gear core, chest clockwork dial, and vortex ring to its own dedicated
     rigid bone. Each gear bone's local +Y axis is aligned to its island's PCA
     minimum-variance eigenvector (true disc normal) for zero-wobble rotation.
  5. Binds body/arms/head/spire with `ARMATURE_AUTO`, pins all gear/ring islands
     and small floating rune shards strictly (weight 1.0) to a single bone so
     floating geometry never stretches, cleans cross-bleed, and normalizes.
  6. Authors 5 actions at 30 fps matching `NPC_REGISTRY.gorlock_boss.animations`:
       - Idle   (frames 1..61, looping 2.0s)
       - Walk   (frames 1..37, looping 1.2s)
       - Attack (frames 1..31, one-shot 1.0s)
       - Hurt   (frames 1..17, one-shot 0.53s)
       - Death  (frames 1..37, one-shot 1.2s)
     Gear/ring bones use multi-key LINEAR local-Y quaternion spins so
     continuous counter-rotation survives glTF export with zero shortest-path
     cancellation. Each action is pushed onto a named NLA track.
  7. Saves the rigged `.blend` back in place (or to `--output`).
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import mathutils  # type: ignore[import-not-found]

RIG_NAME = "Gorlock_RIG"
MESH_NAME = "GorlockBoss"
BODY_MAT_NAME = "Gorlock_Body"
GEAR_MAT_NAME = "Gorlock_Gears"
FPS = 30

# Canonical gear & ring bone definitions at 2.60m height.
# `match` inspects (verts, centroid, dims) of each connected island.
GEAR_BONES = {
    "gear_shoulder_outer.L",
    "gear_shoulder_inner.L",
    "gear_shoulder_outer.R",
    "gear_shoulder_inner.R",
    "gear_upper.L",
    "gear_upper.R",
    "gear_lower.L",
    "gear_lower.R",
    "gear_front_hip.L",
    "gear_chest_outer",
    "gear_chest_inner",
    "ring_vortex_upper",
    "ring_vortex_mid",
    "ring_vortex_lower",
}

RING_BONES = {
    "ring_vortex_upper",
    "ring_vortex_mid",
    "ring_vortex_lower",
}

GEAR_PARENT = {
    "gear_shoulder_outer.L": "chest",
    "gear_shoulder_inner.L": "chest",
    "gear_shoulder_outer.R": "chest",
    "gear_shoulder_inner.R": "chest",
    "gear_upper.L": "chest",
    "gear_upper.R": "chest",
    "gear_chest_outer": "chest",
    "gear_chest_inner": "chest",
    "gear_front_hip.L": "pelvis",
    "gear_lower.L": "pelvis",
    "gear_lower.R": "pelvis",
    "ring_vortex_upper": "pelvis",
    "ring_vortex_mid": "spire_mid",
    "ring_vortex_lower": "spire_mid",
}


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Rig and animate GorlockBoss.blend")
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


def setup_materials(mesh_obj: bpy.types.Object) -> tuple[int, int]:
    """Ensure slot 0 is `Gorlock_Body` and slot 1 is `Gorlock_Gears` sharing the base texture."""
    mats = mesh_obj.data.materials
    if not mats or mats[0] is None:
        base_mat = bpy.data.materials.new(BODY_MAT_NAME)
        mats.clear()
        mats.append(base_mat)
    else:
        base_mat = mats[0]
        base_mat.name = BODY_MAT_NAME

    # Find or create a distinct gear material duplicating base_mat (same Image_0 texture).
    gear_mat = None
    for idx in range(1, len(mats)):
        if mats[idx] and mats[idx].name.startswith(GEAR_MAT_NAME):
            gear_mat = mats[idx]
            break

    if gear_mat is None:
        existing = bpy.data.materials.get(GEAR_MAT_NAME)
        if existing is not None and existing != base_mat:
            gear_mat = existing
        else:
            gear_mat = base_mat.copy()
            gear_mat.name = GEAR_MAT_NAME

    # Give gears subtle cyan emission baseline so they also read cleanly in Blender & non-shader viewers.
    if gear_mat.node_tree:
        bsdf = next((n for n in gear_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is not None:
            em_col = bsdf.inputs.get("Emission Color")
            em_str = bsdf.inputs.get("Emission Strength")
            if em_col is not None:
                em_col.default_value = (0.16, 0.72, 0.96, 1.0)
            if em_str is not None:
                em_str.default_value = 0.25

    mats.clear()
    mats.append(base_mat)
    mats.append(gear_mat)

    for poly in mesh_obj.data.polygons:
        poly.material_index = 0

    return 0, 1


def extract_islands(mesh_obj: bpy.types.Object) -> list[dict]:
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    visited: set[int] = set()
    islands: list[dict] = []

    for v in bm.verts:
        if v.index in visited:
            continue
        stack = [v]
        comp_indices: list[int] = []
        pts: list[mathutils.Vector] = []
        while stack:
            cur = stack.pop()
            if cur.index in visited:
                continue
            visited.add(cur.index)
            comp_indices.append(cur.index)
            pts.append(mesh_obj.matrix_world @ cur.co)
            for e in cur.link_edges:
                other = e.other_vert(cur)
                if other.index not in visited:
                    stack.append(other)

        xs = [p.x for p in pts]
        ys = [p.y for p in pts]
        zs = [p.z for p in pts]
        bbox_ctr = mathutils.Vector((
            0.5 * (min(xs) + max(xs)),
            0.5 * (min(ys) + max(ys)),
            0.5 * (min(zs) + max(zs)),
        ))
        mean_ctr = sum(pts, mathutils.Vector((0.0, 0.0, 0.0))) / max(1, len(pts))
        dims = mathutils.Vector((max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)))
        islands.append({
            "vert_indices": comp_indices,
            "pts": pts,
            "count": len(comp_indices),
            "bbox_ctr": bbox_ctr,
            "mean_ctr": mean_ctr,
            "dims": dims,
            "z_min": min(zs),
            "z_max": max(zs),
        })

    bm.free()
    islands.sort(key=lambda item: item["count"], reverse=True)
    return islands


def pca_min_axis(pts: list[mathutils.Vector], fallback: tuple[float, float, float]) -> mathutils.Vector:
    """Compute the smallest-variance eigenvector of 3D points via Jacobi rotations."""
    n = len(pts)
    if n < 3:
        return mathutils.Vector(fallback).normalized()

    mean = sum(pts, mathutils.Vector((0.0, 0.0, 0.0))) / float(n)
    cov = [[0.0, 0.0, 0.0], [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]]
    for p in pts:
        d = p - mean
        vals = (d.x, d.y, d.z)
        for i in range(3):
            for j in range(3):
                cov[i][j] += vals[i] * vals[j]
    for i in range(3):
        for j in range(3):
            cov[i][j] /= float(n)

    # Symmetric 3x3 Jacobi eigendecomposition.
    vecs = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]]
    for _ in range(25):
        # Find largest off-diagonal element.
        p_idx, q_idx = 0, 1
        max_off = abs(cov[0][1])
        if abs(cov[0][2]) > max_off:
            p_idx, q_idx, max_off = 0, 2, abs(cov[0][2])
        if abs(cov[1][2]) > max_off:
            p_idx, q_idx, max_off = 1, 2, abs(cov[1][2])
        if max_off < 1e-10:
            break

        diff = cov[q_idx][q_idx] - cov[p_idx][p_idx]
        if abs(diff) < 1e-12:
            theta = math.pi * 0.25
        else:
            theta = 0.5 * math.atan2(2.0 * cov[p_idx][q_idx], diff)
        c = math.cos(theta)
        s = math.sin(theta)

        app = cov[p_idx][p_idx]
        aqq = cov[q_idx][q_idx]
        apq = cov[p_idx][q_idx]
        cov[p_idx][p_idx] = c * c * app - 2.0 * s * c * apq + s * s * aqq
        cov[q_idx][q_idx] = s * s * app + 2.0 * s * c * apq + c * c * aqq
        cov[p_idx][q_idx] = 0.0
        cov[q_idx][p_idx] = 0.0

        r_idx = 3 - p_idx - q_idx
        arp = cov[r_idx][p_idx]
        arq = cov[r_idx][q_idx]
        cov[r_idx][p_idx] = cov[p_idx][r_idx] = c * arp - s * arq
        cov[r_idx][q_idx] = cov[q_idx][r_idx] = s * arp + c * arq

        for i in range(3):
            vip = vecs[i][p_idx]
            viq = vecs[i][q_idx]
            vecs[i][p_idx] = c * vip - s * viq
            vecs[i][q_idx] = s * vip + c * viq

    diag = [cov[0][0], cov[1][1], cov[2][2]]
    min_i = diag.index(min(diag))
    normal = mathutils.Vector((vecs[0][min_i], vecs[1][min_i], vecs[2][min_i]))
    if normal.length < 1e-6:
        return mathutils.Vector(fallback).normalized()
    normal.normalize()

    # Keep normal pointing consistently outward / toward fallback hemisphere.
    if normal.dot(mathutils.Vector(fallback)) < 0.0:
        normal = -normal
    return normal


def classify_gear_and_ring_islands(
    islands: list[dict],
) -> tuple[dict[str, list[dict]], list[dict], dict[str, tuple[mathutils.Vector, mathutils.Vector]]]:
    """Identify canonical rotating gears, inner cores, chest dial, and vortex rings.

    Returns:
      - bone_to_islands: mapping from gear/ring bone name -> list of island dicts
      - bezel_islands: islands that should receive `Gorlock_Gears` material but stay fixed to `chest`
      - bone_axes: mapping from gear/ring bone name -> (center_world, spin_axis_normal)
    """
    bone_to_islands: dict[str, list[dict]] = {name: [] for name in GEAR_BONES}
    bezel_islands: list[dict] = []

    def add(name: str, isl: dict) -> None:
        bone_to_islands[name].append(isl)

    for isl in islands:
        v = isl["count"]
        c = isl["bbox_ctr"]
        d = isl["dims"]

        # Skip tiny shards from top-level gear ring classification; they will rigidly follow their nearest bone.
        if v < 15:
            continue

        # Left big shoulder gear (X ≈ +0.946, Y ≈ +0.34, Z ≈ +2.085)
        if c.x > 0.78 and 0.18 < c.y < 0.50 and 1.85 < c.z < 2.30:
            if max(d.x, d.y, d.z) > 0.34:
                add("gear_shoulder_outer.L", isl)
            else:
                add("gear_shoulder_inner.L", isl)
            continue

        # Right big shoulder gear (X ≈ -0.946, Y ≈ +0.34, Z ≈ +2.09)
        if c.x < -0.78 and 0.18 < c.y < 0.50 and 1.85 < c.z < 2.30:
            if max(d.x, d.y, d.z) > 0.34:
                add("gear_shoulder_outer.R", isl)
            else:
                add("gear_shoulder_inner.R", isl)
            continue

        # Upper-left small gear + hub (X ≈ +0.36, Y ≈ +0.51, Z ≈ +2.48)
        if 0.24 < c.x < 0.50 and 0.40 < c.y < 0.68 and 2.32 < c.z < 2.60:
            add("gear_upper.L", isl)
            continue

        # Upper-right small gear + hub (X ≈ -0.32, Y ≈ +0.64, Z ≈ +2.35)
        if -0.46 < c.x < -0.18 and 0.50 < c.y < 0.78 and 2.20 < c.z < 2.50:
            add("gear_upper.R", isl)
            continue

        # Lower-left small gear + hub (X ≈ +0.42, Y ≈ +0.18, Z ≈ +1.01)
        if 0.28 < c.x < 0.58 and 0.04 < c.y < 0.32 and 0.85 < c.z < 1.16:
            add("gear_lower.L", isl)
            continue

        # Lower-right small gear + hub (X ≈ -0.45, Y ≈ +0.18, Z ≈ +1.02)
        if -0.60 < c.x < -0.30 and 0.04 < c.y < 0.32 and 0.85 < c.z < 1.18:
            add("gear_lower.R", isl)
            continue

        # Front-lower-left gear (X ≈ +0.27, Y ≈ -0.38, Z ≈ +1.54)
        if 0.16 < c.x < 0.38 and -0.48 < c.y < -0.28 and 1.40 < c.z < 1.68 and v >= 35:
            add("gear_front_hip.L", isl)
            continue

        # Chest clockwork core (X ≈ 0, Y ≈ -0.38, Z ≈ +1.87)
        if abs(c.x) < 0.10 and -0.45 < c.y < -0.28 and 1.78 < c.z < 1.98:
            if max(d.x, d.z) > 0.24 and d.y < 0.08:
                add("gear_chest_outer", isl)
            elif max(d.x, d.z) > 0.12 and d.y < 0.05:
                add("gear_chest_inner", isl)
            elif max(d.x, d.z) > 0.28:
                bezel_islands.append(isl)
            continue

        # Lower horizontal vortex rings (wide flat XY, thin Z)
        is_flat_ring = d.x > 0.30 and d.y > 0.30 and d.z < 0.18 and abs(c.x) < 0.16
        if is_flat_ring:
            if 1.28 < c.z < 1.50:
                add("ring_vortex_upper", isl)
            elif 0.86 < c.z < 1.00:
                add("ring_vortex_mid", isl)
            elif 0.62 < c.z < 0.74:
                add("ring_vortex_lower", isl)

    # Compute PCA normal & center for each gear/ring bone.
    bone_axes: dict[str, tuple[mathutils.Vector, mathutils.Vector]] = {}
    fallback_normals = {
        "gear_shoulder_outer.L": (1.0, 0.35, 0.0),
        "gear_shoulder_inner.L": (1.0, 0.35, 0.0),
        "gear_shoulder_outer.R": (-1.0, 0.35, 0.0),
        "gear_shoulder_inner.R": (-1.0, 0.35, 0.0),
        "gear_upper.L": (0.85, 0.45, 0.0),
        "gear_upper.R": (-0.85, 0.45, 0.0),
        "gear_lower.L": (0.9, 0.35, 0.0),
        "gear_lower.R": (-0.9, 0.35, 0.0),
        "gear_front_hip.L": (0.35, -0.92, 0.0),
        "gear_chest_outer": (0.0, -1.0, 0.0),
        "gear_chest_inner": (0.0, -1.0, 0.0),
    }

    for name in sorted(GEAR_BONES):
        matched = bone_to_islands[name]
        if not matched:
            print(f"[WARN] No islands matched gear/ring bone {name}")
            continue
        all_pts = [p for isl in matched for p in isl["pts"]]
        # Use bounding-box center of the largest island for the gear pivot so tooth asymmetry never shifts center.
        main_isl = max(matched, key=lambda x: x["count"])
        center = main_isl["bbox_ctr"].copy()
        if name in RING_BONES:
            # Force horizontal vortex rings to spin strictly around world +Z.
            axis = mathutils.Vector((0.0, 0.0, 1.0))
        else:
            axis = pca_min_axis(all_pts, fallback_normals.get(name, (0.0, -1.0, 0.0)))
        bone_axes[name] = (center, axis)
        print(
            f"[GEAR] {name:24s} | islands={len(matched)} verts={len(all_pts):3d} | "
            f"ctr=({center.x:+.3f},{center.y:+.3f},{center.z:+.3f}) | "
            f"axis=({axis.x:+.3f},{axis.y:+.3f},{axis.z:+.3f})"
        )

    return bone_to_islands, bezel_islands, bone_axes


def assign_gear_materials(
    mesh_obj: bpy.types.Object,
    gear_mat_slot: int,
    bone_to_islands: dict[str, list[dict]],
    bezel_islands: list[dict],
) -> set[int]:
    gear_verts: set[int] = set()
    for isl_list in bone_to_islands.values():
        for isl in isl_list:
            gear_verts.update(isl["vert_indices"])
    for isl in bezel_islands:
        gear_verts.update(isl["vert_indices"])

    gear_poly_count = 0
    for poly in mesh_obj.data.polygons:
        if all(vi in gear_verts for vi in poly.vertices):
            poly.material_index = gear_mat_slot
            gear_poly_count += 1

    print(f"[MAT] Assigned {GEAR_MAT_NAME} to {gear_poly_count} polygons ({len(gear_verts)} verts)")
    return gear_verts


def build_armature(
    bone_axes: dict[str, tuple[mathutils.Vector, mathutils.Vector]],
) -> bpy.types.Object:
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
        head: tuple[float, float, float] | mathutils.Vector,
        tail: tuple[float, float, float] | mathutils.Vector,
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

    # Core hovering body hierarchy (facing Blender -Y, +Z up, canonical 2.60m height)
    add_bone("root_hover", (0.0, 0.0, 0.0), (0.0, 0.0, 0.35), deform=False)
    add_bone("pelvis", (0.0, -0.04, 1.32), (0.0, -0.04, 1.56), parent="root_hover")
    add_bone("spine", (0.0, -0.04, 1.56), (0.0, -0.05, 1.78), parent="pelvis", connected=True)
    add_bone("chest", (0.0, -0.05, 1.78), (0.0, -0.05, 2.16), parent="spine", connected=True)
    add_bone("neck", (0.0, -0.05, 2.16), (0.0, -0.06, 2.28), parent="chest", connected=True)
    add_bone("head", (0.0, -0.06, 2.28), (0.0, -0.06, 2.59), parent="neck", connected=True)

    # Lower floating vortex spire descending beneath pelvis
    add_bone("spire_mid", (0.0, -0.03, 1.32), (0.0, -0.02, 0.72), parent="pelvis")
    add_bone("spire_tip", (0.0, -0.02, 0.72), (0.0, -0.02, 0.08), parent="spire_mid", connected=True)

    # Arms & massive mechanical gauntlets (Left = +X, Right = -X)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"shoulder.{side}",
            (sx * 0.22, -0.04, 2.10),
            (sx * 0.50, -0.02, 2.04),
            parent="chest",
        )
        add_bone(
            f"upper_arm.{side}",
            (sx * 0.50, -0.02, 2.04),
            (sx * 0.66, -0.06, 1.62),
            parent=f"shoulder.{side}",
            connected=True,
        )
        add_bone(
            f"forearm.{side}",
            (sx * 0.66, -0.06, 1.62),
            (sx * 0.78, -0.22, 1.34),
            parent=f"upper_arm.{side}",
            connected=True,
        )
        add_bone(
            f"hand.{side}",
            (sx * 0.78, -0.22, 1.34),
            (sx * 0.86, -0.34, 1.12),
            parent=f"forearm.{side}",
            connected=True,
        )

    # Dedicated normal-aligned gear & vortex ring bones (local +Y = spin axis!)
    for name, (center, axis) in bone_axes.items():
        parent = GEAR_PARENT[name]
        tail = center + axis.normalized() * 0.22
        add_bone(name, center, tail, parent=parent, connected=False, deform=True)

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
    return (p - (a + ab * t)).length


def bind_and_clean_weights(
    mesh_obj: bpy.types.Object,
    arm_obj: bpy.types.Object,
    islands: list[dict],
    bone_to_islands: dict[str, list[dict]],
    bezel_islands: list[dict],
) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    mesh_data = mesh_obj.data
    deform_segments = {
        b.name: (arm_obj.matrix_world @ b.head_local, arm_obj.matrix_world @ b.tail_local)
        for b in arm_obj.data.bones
        if b.use_deform
    }
    body_bone_names = [name for name in deform_segments if name not in GEAR_BONES]
    arm_l_bones = {"shoulder.L", "upper_arm.L", "forearm.L", "hand.L"}
    arm_r_bones = {"shoulder.R", "upper_arm.R", "forearm.R", "hand.R"}

    def get_or_create_group(name: str):
        vg = mesh_obj.vertex_groups.get(name)
        if vg is None:
            vg = mesh_obj.vertex_groups.new(name=name)
        return vg

    # Build lookup of vertices strictly pinned to gear/ring bones or bezel.
    pinned_vert_bone: dict[int, str] = {}
    for bone_name, isl_list in bone_to_islands.items():
        for isl in isl_list:
            for vi in isl["vert_indices"]:
                pinned_vert_bone[vi] = bone_name

    for isl in bezel_islands:
        for vi in isl["vert_indices"]:
            pinned_vert_bone[vi] = "chest"

    # Pin all small floating shards/particles (< 35 verts) rigidly to their nearest bone
    # with anatomical zone bias so cloak tassels stay on the torso and shoulder-gear
    # trim blocks stay with the chest while gauntlet shards follow the hands.
    shard_count = 0
    torso_bones = ["pelvis", "spine", "chest", "neck", "head", "spire_mid", "spire_tip"]
    for isl in islands:
        if isl["count"] >= 35:
            continue
        if any(vi in pinned_vert_bone for vi in isl["vert_indices"]):
            continue
        ctr = isl["bbox_ctr"]
        # Floating armor/rune blocks flanking the big shoulder gears follow chest cleanly.
        if abs(ctr.x) > 0.68 and ctr.z > 1.82:
            best_bone = "chest"
        # Cloak/tassel strands near the torso, behind the back, or trailing down the left side
        # stay anchored to torso/spire instead of sticking to the swinging left hand.
        elif (abs(ctr.x) < 0.56 and ctr.z < 1.98) or (abs(ctr.x) < 0.68 and ctr.z < 1.08) or (abs(ctr.x) < 0.65 and ctr.y > -0.05 and ctr.z < 1.55):
            best_bone = min(
                torso_bones,
                key=lambda bn: point_to_segment_dist(ctr, *deform_segments[bn]),
            )
        else:
            best_bone = min(
                body_bone_names,
                key=lambda bn: point_to_segment_dist(ctr, *deform_segments[bn]),
            )
        for vi in isl["vert_indices"]:
            pinned_vert_bone[vi] = best_bone
        shard_count += 1

    # Clear all weights on pinned vertices and assign strictly 1.0 to their owning bone.
    pinned_indices_by_bone: dict[str, list[int]] = {}
    for vi, bn in pinned_vert_bone.items():
        pinned_indices_by_bone.setdefault(bn, []).append(vi)

    all_pinned = list(pinned_vert_bone.keys())
    for vg in mesh_obj.vertex_groups:
        vg.remove(all_pinned)
    for bn, indices in pinned_indices_by_bone.items():
        get_or_create_group(bn).add(indices, 1.0, "REPLACE")

    # Clean weights on remaining larger body/head/limb islands.
    gear_groups = [mesh_obj.vertex_groups.get(bn) for bn in GEAR_BONES]
    gear_groups = [g for g in gear_groups if g is not None]
    fallback_count = 0

    for v in mesh_data.vertices:
        idx = v.index
        if idx in pinned_vert_bone:
            continue

        wco = mesh_obj.matrix_world @ v.co

        # Strip any accidental gear/ring bone bleed from body vertices.
        for gg in gear_groups:
            gg.remove([idx])

        # Prevent cross-bleed between torso/spire and arms.
        if abs(wco.x) < 0.34 and wco.z < 1.85:
            for abn in (*arm_l_bones, *arm_r_bones):
                ag = mesh_obj.vertex_groups.get(abn)
                if ag is not None:
                    ag.remove([idx])

        # Prevent left/right arm bleed.
        if wco.x > 0.35:
            for abn in arm_r_bones:
                ag = mesh_obj.vertex_groups.get(abn)
                if ag is not None:
                    ag.remove([idx])
        elif wco.x < -0.35:
            for abn in arm_l_bones:
                ag = mesh_obj.vertex_groups.get(abn)
                if ag is not None:
                    ag.remove([idx])

        remaining = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
        total = sum(w for _, w in remaining)
        if total <= 1e-5:
            best_name = min(
                body_bone_names,
                key=lambda bn: point_to_segment_dist(wco, *deform_segments[bn]),
            )
            get_or_create_group(best_name).add([idx], 1.0, "REPLACE")
            fallback_count += 1
        elif abs(total - 1.0) > 1e-4:
            for g_idx, w in remaining:
                mesh_obj.vertex_groups[g_idx].add([idx], w / total, "REPLACE")

    print(
        f"[WEIGHTS] pinned verts={len(pinned_vert_bone)} (shards={shard_count}) | "
        f"fallback nearest-bone verts={fallback_count}"
    )


def world_euler_to_bone_quat(
    arm_obj: bpy.types.Object, bone_name: str, deg_xyz: tuple[float, float, float]
) -> mathutils.Quaternion:
    rest_rot = arm_obj.data.bones[bone_name].matrix_local.to_3x3().normalized()
    w_rot = mathutils.Euler(
        (math.radians(deg_xyz[0]), math.radians(deg_xyz[1]), math.radians(deg_xyz[2])),
        "XYZ",
    ).to_matrix()
    return (rest_rot.transposed() @ w_rot @ rest_rot).to_quaternion()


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


def get_action_fcurves(action: bpy.types.Action) -> list:
    fcurves = []
    if hasattr(action, "layers"):
        for layer in action.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    for bag in strip.channelbags:
                        fcurves.extend(bag.fcurves)
    elif hasattr(action, "fcurves"):
        fcurves.extend(action.fcurves)
    return fcurves


def build_action(
    arm_obj: bpy.types.Object,
    name: str,
    frame_end: int,
    keyframes: list[tuple[int, dict[str, tuple[float, float, float]], tuple[float, float, float]]],
    gear_spins_deg: dict[str, float],
    gear_step_samples: int = 9,
) -> bpy.types.Action:
    """Build a crisp action with smooth body BEZIER curves and LINEAR multi-key gear spins.

    `gear_spins_deg` maps gear/ring bone name -> total local-Y rotation (degrees)
    across frames `1..frame_end`. Multiple intermediate samples ensure quaternion
    shortest-path never cancels or reverses a full rotation.
    """
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()

    reset_pose(arm_obj)
    action = bpy.data.actions.new(name=name)
    action.use_fake_user = True
    arm_obj.animation_data.action = action

    body_bone_names = [pb.name for pb in arm_obj.pose.bones if pb.name not in GEAR_BONES]
    gear_bone_names = [pb.name for pb in arm_obj.pose.bones if pb.name in GEAR_BONES]

    # Key body & root_hover pose frames.
    for frame, rots, root_loc in keyframes:
        bpy.context.scene.frame_set(frame)
        for bn in body_bone_names:
            pb = arm_obj.pose.bones[bn]
            pb.rotation_mode = "QUATERNION"
            deg = rots.get(bn, (0.0, 0.0, 0.0))
            pb.rotation_quaternion = world_euler_to_bone_quat(arm_obj, bn, deg)
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
            if bn == "root_hover":
                pb.location = world_offset_to_bone_loc(arm_obj, bn, root_loc)
                pb.keyframe_insert(data_path="location", frame=frame)

    # Key dense evenly-spaced local-Y quaternion samples for every gear/ring bone.
    prev_quats: dict[str, mathutils.Quaternion] = {}
    for s_idx in range(gear_step_samples):
        t = s_idx / float(gear_step_samples - 1)
        frame = int(round(1.0 + t * float(frame_end - 1)))
        bpy.context.scene.frame_set(frame)
        for bn in gear_bone_names:
            pb = arm_obj.pose.bones[bn]
            pb.rotation_mode = "QUATERNION"
            total_deg = gear_spins_deg.get(bn, 0.0)
            angle = math.radians(total_deg * t)
            q = mathutils.Quaternion((0.0, 1.0, 0.0), angle)
            # Keep quaternion hemisphere continuous relative to previous key.
            if bn in prev_quats and q.dot(prev_quats[bn]) < 0.0:
                q.negate()
            prev_quats[bn] = q.copy()
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)

    # Apply BEZIER AUTO_CLAMPED to body channels and LINEAR to gear/ring spin channels.
    fcurves = get_action_fcurves(action)
    for fc in fcurves:
        data_path = getattr(fc, "data_path", "")
        is_gear_fc = any(f'pose.bones["{bn}"]' in data_path for bn in GEAR_BONES)
        interp = "LINEAR" if is_gear_fc else "BEZIER"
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
    print(f"[ACTION] {name:6s} | frames: 1..{frame_end} ({(frame_end - 1) / FPS:.2f}s) | fcurves: {len(fcurves)}")
    return action


def make_gear_spins(mult: float) -> dict[str, float]:
    """Counter-rotating gear spin angles (degrees) scaled by `mult`."""
    return {
        "gear_shoulder_outer.L": 360.0 * mult,
        "gear_shoulder_inner.L": -720.0 * mult,
        "gear_shoulder_outer.R": -360.0 * mult,
        "gear_shoulder_inner.R": 720.0 * mult,
        "gear_upper.L": -360.0 * mult,
        "gear_upper.R": 360.0 * mult,
        "gear_lower.L": 360.0 * mult,
        "gear_lower.R": -360.0 * mult,
        "gear_front_hip.L": 720.0 * mult,
        "gear_chest_outer": -360.0 * mult,
        "gear_chest_inner": 720.0 * mult,
        "ring_vortex_upper": 360.0 * mult,
        "ring_vortex_mid": -360.0 * mult,
        "ring_vortex_lower": 720.0 * mult,
    }


def author_animations(arm_obj: bpy.types.Object) -> None:
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 1

    # 1. Idle (61 frames = 2.0s loop) — authoritative hovering construct bob + counter-rotating gears
    idle_base = {
        "spine": (2, 0, 0),
        "chest": (2, 0, 0),
        "head": (-3, 0, 0),
        "upper_arm.L": (-4, -3, 0),
        "forearm.L": (-10, 0, 0),
        "upper_arm.R": (-4, 3, 0),
        "forearm.R": (-10, 0, 0),
        "spire_mid": (2, 0, 0),
    }
    idle_up = {
        "spine": (-2, 0, 0),
        "chest": (-2, 0, 0),
        "head": (-1, 0, 5),
        "shoulder.L": (0, -2, 0),
        "shoulder.R": (0, 2, 0),
        "upper_arm.L": (-10, -8, 0),
        "forearm.L": (-16, 0, 0),
        "upper_arm.R": (-10, 8, 0),
        "forearm.R": (-16, 0, 0),
        "spire_mid": (6, 0, 0),
        "spire_tip": (4, 0, 0),
    }
    idle_scan = {
        "spine": (3, 0, 0),
        "chest": (3, 0, 0),
        "head": (-3, 0, -6),
        "upper_arm.L": (2, -3, 0),
        "forearm.L": (-8, 0, 0),
        "upper_arm.R": (2, 3, 0),
        "forearm.R": (-8, 0, 0),
        "spire_mid": (-2, 0, 0),
    }
    build_action(
        arm_obj,
        "Idle",
        61,
        [
            (1, idle_base, (0.0, 0.0, 0.18)),
            (16, idle_up, (0.0, 0.0, 0.28)),
            (31, idle_base, (0.0, 0.0, 0.16)),
            (46, idle_scan, (0.0, 0.0, 0.25)),
            (61, idle_base, (0.0, 0.0, 0.18)),
        ],
        gear_spins_deg=make_gear_spins(1.0),
        gear_step_samples=17,
    )

    # 2. Walk (37 frames = 1.2s loop) — aggressive forward-leaning hover surge
    walk_a = {
        "pelvis": (10, -2, 3),
        "spine": (4, 0, -2),
        "chest": (5, 0, -3),
        "head": (-14, 0, 3),
        "upper_arm.L": (14, -6, 0),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (20, 6, 0),
        "forearm.R": (-16, 0, 0),
        "spire_mid": (14, 0, 0),
        "spire_tip": (8, 0, 0),
    }
    walk_b = {
        "pelvis": (13, 2, -3),
        "spine": (5, 0, 2),
        "chest": (6, 0, 3),
        "head": (-17, 0, -3),
        "upper_arm.L": (20, -8, 0),
        "forearm.L": (-16, 0, 0),
        "upper_arm.R": (14, 8, 0),
        "forearm.R": (-14, 0, 0),
        "spire_mid": (18, 0, 0),
        "spire_tip": (10, 0, 0),
    }
    build_action(
        arm_obj,
        "Walk",
        37,
        [
            (1, walk_a, (0.0, 0.0, 0.20)),
            (10, walk_b, (0.0, 0.0, 0.30)),
            (19, walk_a, (0.0, 0.0, 0.18)),
            (28, walk_b, (0.0, 0.0, 0.28)),
            (37, walk_a, (0.0, 0.0, 0.20)),
        ],
        gear_spins_deg=make_gear_spins(1.5),
        gear_step_samples=17,
    )

    # 3. Attack (31 frames = 1.0s one-shot) — crisp double-gauntlet windup back/wide -> forward slam/clap
    atk_windup = {
        "pelvis": (-8, 0, 0),
        "spine": (-6, 0, 0),
        "chest": (-10, 0, 0),
        "head": (8, 0, 0),
        "shoulder.L": (0, -8, -10),
        "upper_arm.L": (26, -32, 0),
        "forearm.L": (-24, 0, 0),
        "shoulder.R": (0, 8, 10),
        "upper_arm.R": (26, 32, 0),
        "forearm.R": (-24, 0, 0),
        "spire_mid": (-10, 0, 0),
    }
    atk_slam = {
        "pelvis": (14, 0, 0),
        "spine": (10, 0, 0),
        "chest": (12, 0, 0),
        "head": (-14, 0, 0),
        "shoulder.L": (0, 6, 12),
        "upper_arm.L": (-58, 22, 16),
        "forearm.L": (-16, 0, 0),
        "shoulder.R": (0, -6, -12),
        "upper_arm.R": (-58, -22, -16),
        "forearm.R": (-16, 0, 0),
        "spire_mid": (16, 0, 0),
        "spire_tip": (10, 0, 0),
    }
    atk_follow = {
        "pelvis": (9, 0, 0),
        "spine": (7, 0, 0),
        "chest": (8, 0, 0),
        "head": (-10, 0, 0),
        "upper_arm.L": (-42, 12, 10),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (-42, -12, -10),
        "forearm.R": (-14, 0, 0),
        "spire_mid": (10, 0, 0),
    }
    build_action(
        arm_obj,
        "Attack",
        31,
        [
            (1, idle_base, (0.0, 0.0, 0.18)),
            (10, atk_windup, (0.0, 0.16, 0.34)),
            (16, atk_slam, (0.0, -0.24, 0.14)),
            (22, atk_follow, (0.0, -0.14, 0.18)),
            (31, idle_base, (0.0, 0.0, 0.18)),
        ],
        gear_spins_deg=make_gear_spins(2.0),
        gear_step_samples=21,
    )

    # 4. Hurt (17 frames = 0.53s one-shot) — sharp electrical recoil stagger
    hurt_hit = {
        "pelvis": (-10, 0, -4),
        "spine": (-12, 0, -3),
        "chest": (-14, 0, -4),
        "head": (-14, 0, 6),
        "upper_arm.L": (16, -24, 0),
        "forearm.L": (-26, 0, 0),
        "upper_arm.R": (16, 24, 0),
        "forearm.R": (-26, 0, 0),
        "spire_mid": (-12, 0, 0),
    }
    hurt_recover = {
        "pelvis": (-4, 0, -2),
        "spine": (-4, 0, -1),
        "chest": (-5, 0, -2),
        "head": (-6, 0, 2),
        "upper_arm.L": (6, -10, 0),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (6, 10, 0),
        "forearm.R": (-14, 0, 0),
    }
    build_action(
        arm_obj,
        "Hurt",
        17,
        [
            (1, idle_base, (0.0, 0.0, 0.18)),
            (5, hurt_hit, (0.0, 0.18, 0.12)),
            (11, hurt_recover, (0.0, 0.06, 0.16)),
            (17, idle_base, (0.0, 0.0, 0.18)),
        ],
        gear_spins_deg=make_gear_spins(-0.5),
        gear_step_samples=9,
    )

    # 5. Death (37 frames = 1.2s one-shot) — overload shudder, hover failure collapse onto ground
    death_shudder = {
        "pelvis": (-12, 0, 6),
        "spine": (-10, 0, 4),
        "chest": (-12, 0, 6),
        "head": (-16, 0, -8),
        "upper_arm.L": (18, -32, 0),
        "forearm.L": (-20, 0, 0),
        "upper_arm.R": (18, 32, 0),
        "forearm.R": (-20, 0, 0),
        "spire_mid": (-10, 0, 0),
    }
    death_fall = {
        "pelvis": (44, 0, -10),
        "spine": (10, 0, -3),
        "chest": (8, 0, -4),
        "head": (-12, 0, 10),
        "upper_arm.L": (12, -38, 0),
        "forearm.L": (-14, 0, 0),
        "upper_arm.R": (12, 36, 0),
        "forearm.R": (-14, 0, 0),
        "spire_mid": (12, 0, 0),
    }
    death_down = {
        "pelvis": (84, 0, -8),
        "spine": (3, 0, 0),
        "chest": (2, 0, 0),
        "head": (-8, 0, 12),
        "upper_arm.L": (8, -44, 0),
        "forearm.L": (-8, 0, 0),
        "upper_arm.R": (8, 40, 0),
        "forearm.R": (-8, 0, 0),
        "spire_mid": (6, 0, 0),
    }
    build_action(
        arm_obj,
        "Death",
        37,
        [
            (1, idle_base, (0.0, 0.0, 0.18)),
            (10, death_shudder, (0.0, 0.12, 0.24)),
            (22, death_fall, (0.0, -0.18, -0.22)),
            (30, death_down, (0.0, -0.35, -0.66)),
            (37, death_down, (0.0, -0.35, -0.66)),
        ],
        gear_spins_deg=make_gear_spins(0.25),
        gear_step_samples=9,
    )


def render_animation_previews(arm_obj: bpy.types.Object, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 448
    scene.render.resolution_y = 448
    scene.render.image_settings.file_format = "PNG"
    scene.world = scene.world or bpy.data.worlds.new("PreviewWorld")
    if scene.world:
        scene.world.color = (0.16, 0.18, 0.22)

    shots = [
        ("Idle", 1, "front", (0.0, -1.0, 0.12)),
        ("Idle", 16, "iso", (0.72, -1.0, 0.35)),
        ("Walk", 10, "side", (1.0, -0.3, 0.12)),
        ("Attack", 10, "iso", (-0.75, -1.0, 0.28)),
        ("Attack", 16, "iso", (-0.75, -1.0, 0.28)),
        ("Hurt", 5, "side", (1.0, -0.3, 0.12)),
        ("Death", 30, "iso", (0.85, -0.85, 0.45)),
    ]

    if arm_obj.animation_data is None:
        return
    prev_nla = {t.name: t.mute for t in arm_obj.animation_data.nla_tracks}
    for t in arm_obj.animation_data.nla_tracks:
        t.mute = True

    cam_data = bpy.data.cameras.new("GorlockPreviewCam")
    cam_data.lens = 42
    cam_obj = bpy.data.objects.new("GorlockPreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    center = mathutils.Vector((0.0, 0.0, 1.45))
    for action_name, frame, label, dir_xyz in shots:
        action = bpy.data.actions.get(action_name)
        if action is None:
            continue
        arm_obj.animation_data.action = action
        scene.frame_set(frame)
        bpy.context.view_layer.update()

        direction = mathutils.Vector(dir_xyz).normalized()
        cam_pos = center + direction * 5.2
        cam_obj.location = cam_pos
        cam_obj.rotation_euler = (center - cam_pos).to_track_quat("-Z", "Y").to_euler()
        out_path = out_dir / f"{action_name}_{frame:02d}_{label}.png"
        scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        print(f"[PREVIEW] {out_path}")

    arm_obj.animation_data.action = None
    for t in arm_obj.animation_data.nla_tracks:
        t.mute = prev_nla.get(t.name, False)
    scene.camera = None
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


def main() -> None:
    args = parse_args()
    mesh_obj = bpy.data.objects.get(MESH_NAME) or next(
        (obj for obj in bpy.data.objects if obj.type == "MESH"), None
    )
    if mesh_obj is None:
        raise RuntimeError("No MESH object found in GorlockBoss.blend.")
    mesh_obj.name = MESH_NAME
    mesh_obj.data.name = MESH_NAME

    cleanup_previous_rig(mesh_obj)
    ensure_centered_and_grounded(mesh_obj)
    _, gear_mat_slot = setup_materials(mesh_obj)

    islands = extract_islands(mesh_obj)
    print(f"[ISLANDS] total={len(islands)}")
    bone_to_islands, bezel_islands, bone_axes = classify_gear_and_ring_islands(islands)
    assign_gear_materials(mesh_obj, gear_mat_slot, bone_to_islands, bezel_islands)

    arm_obj = build_armature(bone_axes)
    bind_and_clean_weights(mesh_obj, arm_obj, islands, bone_to_islands, bezel_islands)
    author_animations(arm_obj)

    if args.render_preview:
        render_animation_previews(arm_obj, args.render_preview.resolve())

    out_blend = args.output.resolve() if args.output else Path(bpy.data.filepath).resolve()
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend), compress=True)
    print(f"[SAVED] {out_blend}")


if __name__ == "__main__":
    main()
