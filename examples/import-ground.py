"""Run with blender --python examples/import-ground.py -- export-directory."""
from array import array
import json
from pathlib import Path
import sys
import bpy

folder = Path(sys.argv[sys.argv.index("--") + 1])
meta = json.loads((folder / "ground.json").read_text())
cols, rows = meta["columns"], meta["rows"]


def read(name):
    data = array("f")
    data.frombytes((folder / name).read_bytes())
    if sys.byteorder != "little":
        data.byteswap()
    return data


def add(name, vertices, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return mesh


height = read(meta["maps"]["height"])
# Rotate about X so +Y becomes Blender +Z and +Z becomes Blender -Y.
vertices = [(meta["x0"] + i % cols * meta["dx"],
             -meta["z0"] - i // cols * meta["dz"], h)
            for i, h in enumerate(height)]
faces = []
for j in range(rows - 1):
    for i in range(cols - 1):
        a = j * cols + i
        faces.extend([(a, a + cols, a + cols + 1), (a, a + cols + 1, a + 1)])
ground = add("Terrain", vertices, faces)
for key, name in meta["maps"].items():
    if key != "height":
        values = read(name)
        attr = ground.attributes.new(key, "FLOAT", "POINT")
        attr.data.foreach_set("value", values)
water = read(meta["water"])
if water:
    points = [(water[i], -water[i + 2], water[i + 1]) for i in range(0, len(water), 3)]
    add("Water", points, [(i, i + 1, i + 2) for i in range(0, len(points), 3)])
