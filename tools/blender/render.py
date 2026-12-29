"""Ginagawang 3D na video ang project mula sa AI Office app.

Gamit:  /opt/blender-env/bin/python tools/blender/render.py project.json --out out [--still 2]
Kailangan: bpy (pip install bpy) at ffmpeg. Walang boses ang output; idagdag ito pagkatapos.
"""
import argparse
import hashlib
import json
import math
import subprocess
import sys
import urllib.request
from pathlib import Path

import bpy
from mathutils import Vector

SIZES = {"9:16": (1080, 1920), "1:1": (1080, 1080), "16:9": (1920, 1080)}
GAP = 9.0  # layo ng bawat scene sa isa't isa
MAX_BYTES = 80_000_000
MOVE = 0.7  # segundo ng lipad ng camera papunta sa susunod


def fetch(url, folder):
    if not url.startswith("https://"):
        raise ValueError("https lang ang tinatanggap")
    path = folder / hashlib.sha1(url.encode()).hexdigest()[:16]
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "ai-office-render/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("masyadong malaki ang file")
        path.write_bytes(data)
    return path


def still_image(media, trim, folder):
    """Isang malinaw na frame bilang PNG, para pareho ang trato sa larawan at video."""
    src = fetch(media["url"], folder)
    png = folder / f"{src.name}-{trim}.png"
    if not png.exists():
        seek = ["-ss", str(trim + 1)] if media["kind"] == "video" else []
        for s in (seek, []):  # kung mas maikli ang clip sa seek, unang frame
            subprocess.run(["ffmpeg", "-y", "-v", "error", *s, "-i", str(src), "-frames:v", "1", str(png)], check=False)
            if png.exists():
                return png
        raise ValueError("hindi mabasa ang media")
    return png


def material(name, color, emit=0.0, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = 0.45
    if image:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = image
        for socket in ("Base Color", "Emission Color"):
            m.node_tree.links.new(t.outputs["Color"], b.inputs[socket])
    elif emit:
        b.inputs["Emission Color"].default_value = (*color, 1)
    b.inputs["Emission Strength"].default_value = emit
    return m


def panel(x, w, h, image):
    """Kuwadrong may bezel; naka-crop ang larawan para mapuno."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, 0, 0), rotation=(math.pi / 2, 0, 0))
    p = bpy.context.object
    p.scale = (w, h, 1)
    if image:
        iw, ih = image.size
        k = (w / h) / (iw / ih)
        su, sv = (k, 1) if k < 1 else (1, 1 / k)
        for uv in p.data.uv_layers.active.data:
            uv.uv = ((uv.uv[0] - 0.5) * su + 0.5, (uv.uv[1] - 0.5) * sv + 0.5)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0.17, 0))
    f = bpy.context.object
    f.scale = (w + 0.24, 0.3, h + 0.24)
    bev = f.modifiers.new("bevel", "BEVEL")
    bev.width, bev.segments = 0.08, 4
    return p, f


def caption(text, x, z, width, front):
    c = bpy.data.curves.new("caption", "FONT")
    c.body, c.align_x, c.align_y = text, "CENTER", "CENTER"
    c.extrude, c.bevel_depth, c.size = 0.06, 0.008, 0.62
    c.text_boxes[0].width = width
    c.text_boxes[0].x = -width / 2
    o = bpy.data.objects.new("caption", c)
    o.location, o.rotation_euler = (x, -0.75, z), (math.pi / 2, 0, 0)
    c.materials.append(front)
    bpy.context.collection.objects.link(o)
    return o


def key(obj, path, value, frame):
    setattr(obj, path, value)
    obj.keyframe_insert(path, frame=frame)


def build(project, folder, fps):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    W, H = SIZES[project["ratio"]]
    pw, ph = (3.6, 5.6) if H > W else (5.4, 5.4) if H == W else (7.2, 4.05)
    white = material("caption", (1, 1, 1), 0.9)
    mango = material("mango", (1, 0.53, 0.03), 0.7)
    frames = [material("f1", (0.62, 0.05, 0.02)), material("f2", (0.02, 0.17, 0.17)), material("f3", (1, 0.53, 0.03))]

    world = sc.world = bpy.data.worlds.new("world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.045, 0.012, 0.11, 1)

    n = len(project["scenes"])
    mid = (n - 1) * GAP / 2
    bpy.ops.mesh.primitive_plane_add(size=1, location=(mid, 0, -ph / 2 - 0.5))
    floor = bpy.context.object
    floor.scale = (n * GAP + 60, 60, 1)
    floor.data.materials.append(material("floor", (0.05, 0.015, 0.12)))

    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    target = bpy.data.objects.new("target", None)
    sc.collection.objects.link(target)
    track = cam.constraints.new("TRACK_TO")
    track.target, track.track_axis, track.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
    cam_data.lens, cam_data.sensor_fit = 38, "HORIZONTAL" if W >= H else "VERTICAL"
    dist = 12.4 if H > W else 11.2 if H == W else 9.6

    f0, starts = 1, []
    for i, s in enumerate(project["scenes"]):
        x, length = i * GAP, max(1, round(s["seconds"] * fps))
        starts.append((f0, length))
        image = None
        if s.get("media"):
            try:
                image = bpy.data.images.load(str(still_image(s["media"], s.get("trim", 0), folder)))
            except Exception as e:  # tuloy ang render kahit may pumalyang larawan
                print(f"BABALA: scene {i + 1}: {e}", file=sys.stderr)
        p, frame = panel(x, pw, ph, image)
        p.data.materials.append(material(f"media{i}", (0.25, 0.09, 0.45), 0.75 if image else 0.2, image))
        frame.data.materials.append(frames[i % 3])
        if s["caption"]:
            c = caption(s["caption"], x, -ph * 0.3, pw * 0.98, mango if i == 0 else white)
            pop = f0 + (round(min(MOVE * 0.6, s["seconds"] / 5) * fps) if i else 0)
            key(c, "scale", (0.01,) * 3, pop)
            key(c, "scale", (1.08,) * 3, pop + round(fps * 0.22))
            key(c, "scale", (1,) * 3, pop + round(fps * 0.34))
        light = bpy.data.lights.new("key", "AREA")
        light.energy, light.size = 500, 4
        lo = bpy.data.objects.new("key", light)
        lo.location = (x - 3, -6, 5)
        lo.rotation_euler = (Vector((x, 0, 0)) - lo.location).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(lo)

        side = -1 if i % 2 else 1
        go = f0 + (round(min(MOVE, s["seconds"] / 3) * fps) if i else 0)
        end = f0 + length - 1
        key(cam, "location", (x + side * 1.3, -dist, 0.35), go)
        key(cam, "location", (x - side * 1.3, -dist + 0.9, 0.1), max(go + 1, end))
        key(target, "location", (x, 0, 0), go)
        key(target, "location", (x, 0, 0), max(go + 1, end))
        f0 += length

    sc.frame_start, sc.frame_end = 1, f0 - 1
    sc.render.fps = fps
    return sc, starts, (W, H)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("project")
    a.add_argument("--out", default="out")
    a.add_argument("--still", type=int, help="isang larawan lang ng scene na ito (nagsisimula sa 1)")
    a.add_argument("--scale", type=int, default=50, help="porsiyento ng full resolution")
    a.add_argument("--samples", type=int, default=16)
    a.add_argument("--fps", type=int, default=24)
    a.add_argument("--engine", choices=["cycles", "eevee"], default="cycles", help="eevee: mas mabilis, kailangan ng GPU")
    o = a.parse_args()

    project = json.loads(Path(o.project).read_text(encoding="utf-8"))
    if not project.get("scenes"):
        sys.exit("Walang scene ang project.")
    if o.still is not None and not 1 <= o.still <= len(project["scenes"]):
        sys.exit(f"Ang --still ay mula 1 hanggang {len(project['scenes'])}.")
    out = Path(o.out).resolve()
    (out / "media").mkdir(parents=True, exist_ok=True)
    sc, starts, (W, H) = build(project, out / "media", o.fps)

    r = sc.render
    if o.engine == "eevee":
        ids = {e.identifier for e in r.bl_rna.properties["engine"].enum_items}
        r.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in ids else "BLENDER_EEVEE_NEXT"
    else:
        r.engine = "CYCLES"
        sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = o.samples, True, 3
    sc.view_settings.view_transform = "Standard"
    r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, o.scale
    r.image_settings.file_format = "PNG"
    r.use_persistent_data = True
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "project.blend"))

    if o.still:
        first, length = starts[o.still - 1]
        sc.frame_set(first + int(length * 0.6))
        r.filepath = str(out / f"still-{o.still}.png")
        bpy.ops.render.render(write_still=True)
        print("Tapos:", r.filepath)
        return

    r.filepath = str(out / "frames" / "f-####")
    for old in (out / "frames").glob("f-*.png"):
        old.unlink()
    bpy.ops.render.render(animation=True)
    video = out / "video.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-framerate", str(o.fps), "-i", str(out / "frames" / "f-%04d.png"),
                    "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", str(video)], check=True)
    print("Tapos:", video)


if __name__ == "__main__":
    main()
