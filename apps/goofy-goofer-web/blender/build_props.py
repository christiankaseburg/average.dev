"""Builds shared decoration props and FX meshes.

  Props.blend: christmas_tree, present_stack, candy_cane, snow_pile, lamp_post
  Fx.blend:    star, snowflake
"""
import math

import bmesh
import bpy

import gg_common as cp
from build_maps import palette, tree

M = cp.get_material


def build_tree(scene, m):
    b = cp.MeshBuilder("Prop_christmas_tree")
    tree(b, m, 0, 0, 0, 1.0)
    orn = [m["red"], m["gold"], m["blue"], m["pink"]]
    for i in range(10):
        ang = i * 2.4
        level = i % 3
        r = [0.8, 0.6, 0.38][level]
        z = [0.95, 1.7, 2.35][level]
        b.sphere(0.11, (math.cos(ang) * r, math.sin(ang) * r, z), orn[i % 4], seg=6, rings=4)
    return b.build(scene, "Prop_christmas_tree")


def build_present_stack(scene, m):
    b = cp.MeshBuilder("Prop_present_stack")
    spec = [
        ((1.0, 1.0, 0.8), (0, 0, 0.4), "red", 0.2),
        ((0.7, 0.7, 0.6), (0.15, 0.1, 1.1), "blue", 0.9),
        ((0.8, 0.8, 0.6), (1.0, -0.3, 0.3), "green", -0.3),
    ]
    for size, loc, color, rot in spec:
        b.box(size, loc, m[color], rot=(0, 0, rot))
        b.box((size[0] + 0.03, 0.14, size[2] + 0.03), loc, m["gold"], rot=(0, 0, rot))
        b.box((0.14, size[1] + 0.03, size[2] + 0.03), loc, m["gold"], rot=(0, 0, rot))
        top = loc[2] + size[2] / 2
        for sx in (-1, 1):
            b.sphere(0.13, (loc[0] + sx * 0.12, loc[1], top + 0.06), m["gold"], scale=(1, 0.6, 0.55), rot=(0, -sx * 0.5, 0), seg=6, rings=4)
    return b.build(scene, "Prop_present_stack")


def build_candy_cane(scene, m):
    b = cp.MeshBuilder("Prop_candy_cane")
    pts = [(0, 0, 0.0), (0, 0, 1.2)]
    radius = 0.3
    for i in range(1, 9):
        a = math.pi * i / 8
        pts.append((-radius + radius * math.cos(a), 0, 1.2 + radius * math.sin(a)))
    for i in range(len(pts) - 1):
        b.strut(pts[i], pts[i + 1], 0.1, m["red"] if i % 2 == 0 else m["white"], seg=6)
    return b.build(scene, "Prop_candy_cane")


def build_snow_pile(scene, m):
    b = cp.MeshBuilder("Prop_snow_pile")
    b.sphere(0.9, (0, 0, 0), m["snow"], scale=(1.2, 1, 0.55), seg=8, rings=5)
    b.sphere(0.55, (0.7, 0.3, 0), m["snow_shade"], scale=(1, 1, 0.6), seg=7, rings=4)
    b.sphere(0.45, (-0.6, -0.4, 0), m["snow"], scale=(1, 1, 0.6), seg=7, rings=4)
    return b.build(scene, "Prop_snow_pile")


def build_lamp_post(scene, m):
    b = cp.MeshBuilder("Prop_lamp_post")
    b.cyl(0.3, 0.2, (0, 0, 0.1), m["black"], seg=8)
    b.cyl(0.08, 3.0, (0, 0, 1.6), m["pine"], seg=6)
    b.box((0.42, 0.42, 0.55), (0, 0, 3.3), m["gold"])
    b.cone(0.38, 0.0, 0.4, (0, 0, 3.78), m["red"], seg=4, rot=(0, 0, math.pi / 4))
    for i in range(12):
        a = i / 12 * math.tau
        b.sphere(0.08, (math.cos(a) * 0.3, -0.12 + math.sin(a) * 0.04, 2.5 + math.sin(a) * 0.3), m["pine_light"], seg=5, rings=3)
    b.sphere(0.07, (0.2, -0.16, 2.3), m["red"], seg=5, rings=3)
    return b.build(scene, "Prop_lamp_post")


def build_star(scene, m):
    mesh = bpy.data.meshes.new("Fx_star")
    bm = bmesh.new()
    ring = []
    for i in range(10):
        r = 0.5 if i % 2 == 0 else 0.22
        a = math.pi / 2 + i * math.pi / 5
        ring.append(bm.verts.new((math.cos(a) * r, 0, math.sin(a) * r)))
    top = bm.verts.new((0, -0.1, 0))
    bottom = bm.verts.new((0, 0.1, 0))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((top, ring[i], ring[j]))
        bm.faces.new((bottom, ring[j], ring[i]))
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(m["gold"])
    obj = bpy.data.objects.new("Fx_star", mesh)
    cp.link(scene, obj)
    return obj


def build_snowflake(scene, m):
    b = cp.MeshBuilder("Fx_snowflake")
    for i in range(3):
        b.box((0.9, 0.04, 0.06), (0, 0, 0), m["ice_light"], rot=(0, i * math.pi / 3, 0))
    for i in range(6):
        a = i * math.pi / 3
        for k, (d, s) in enumerate([(0.25, 0.14), (0.38, 0.1)]):
            cx, cz = math.sin(a) * d, math.cos(a) * d
            for sgn in (-1, 1):
                b.box((0.14 * (s / 0.14), 0.04, 0.045), (cx + math.cos(a) * sgn * 0.0, 0, cz), m["ice_light"], rot=(0, a + sgn * 0.9, 0))
    return b.build(scene, "Fx_snowflake")


def run():
    scene = cp.new_scene("GG_Props")
    m = palette()
    props = {
        "christmas_tree": [build_tree(scene, m)],
        "present_stack": [build_present_stack(scene, m)],
        "candy_cane": [build_candy_cane(scene, m)],
        "snow_pile": [build_snow_pile(scene, m)],
        "lamp_post": [build_lamp_post(scene, m)],
    }
    budgets = {"christmas_tree": 1100, "present_stack": 600, "candy_cane": 400, "snow_pile": 400, "lamp_post": 500}
    props_report = cp.finalize_group(scene, "props", "Props", props, budgets, spacing=5.0)

    fx_scene = cp.new_scene("GG_Fx")
    fx = {"star": [build_star(fx_scene, m)], "snowflake": [build_snowflake(fx_scene, m)]}
    fx_report = cp.finalize_group(fx_scene, "fx", "Fx", fx, {"star": 100, "snowflake": 400}, spacing=3.0)
    return {"props": props_report, "fx": fx_report}
