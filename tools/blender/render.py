"""Ginagawang 3D na video ang project mula sa AI Office app.

Gamit:  /opt/blender-env/bin/python tools/blender/render.py project.json --out out [--still 2]
Kailangan: bpy (pip install bpy) at ffmpeg; para sa 2D animation, Node, `npm install` at Playwright din. Walang boses ang output; idagdag ito pagkatapos.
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
from mathutils import Matrix, Quaternion, Vector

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


SHEET = 12  # frame sa sprite sheet ng tauhan (tingnan ang sheet() sa toon/index.jsx)


def card(name, png, at, start, length, fps, cam, sc):
    """Tauhang 2D: transparent na card na laging nakaharap sa camera at nagpapalit ng frame."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    n = {k: nt.nodes.new(t) for k, t in dict(uv="ShaderNodeTexCoord", map="ShaderNodeMapping", img="ShaderNodeTexImage", emit="ShaderNodeEmission",
                                             clear="ShaderNodeBsdfTransparent", mix="ShaderNodeMixShader", out="ShaderNodeOutputMaterial").items()}
    n["img"].image = bpy.data.images.load(str(png))
    n["map"].inputs["Scale"].default_value = (1 / SHEET, 1, 1)
    for a, b in ((n["uv"].outputs["UV"], n["map"].inputs["Vector"]), (n["map"].outputs[0], n["img"].inputs["Vector"]), (n["img"].outputs["Color"], n["emit"].inputs["Color"]),
                 (n["img"].outputs["Alpha"], n["mix"].inputs[0]), (n["clear"].outputs[0], n["mix"].inputs[1]), (n["emit"].outputs[0], n["mix"].inputs[2]), (n["mix"].outputs[0], n["out"].inputs["Surface"])):
        nt.links.new(a, b)
    loc = n["map"].inputs["Location"]
    step = max(1, round(fps / 10))
    for f in range(0, length, step):  # paroo't parito para walang talon
        k = (f // step) % (SHEET * 2 - 2)
        loc.default_value = ((k if k < SHEET else SHEET * 2 - 2 - k) / SHEET, 0, 0)
        loc.keyframe_insert("default_value", frame=start + f)
    act = nt.animation_data.action
    for c in [c for layer in act.layers for strip in layer.strips for bag in strip.channelbags for c in bag.fcurves]:
        for p in c.keyframe_points:
            p.interpolation = "CONSTANT"
    # 1.6 x 2.0 m ang kuha ng sheet; -0.1 m ang ibaba nito.
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.object
    o.name = name
    o.data.transform(Matrix.Translation((0, 0, 0.9)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Diagonal((1.6, 2, 1, 1)))
    o.location = (at[0], -at[1], 0)
    o.data.materials.append(m)
    turn = o.constraints.new("LOCKED_TRACK")
    turn.target, turn.track_axis, turn.lock_axis = cam, "TRACK_NEGATIVE_Y", "LOCK_Z"
    return o


def build2d(project, folder, fps, only):
    """Bawat scene ay may sariling collection na nakikita lang sa oras nito."""
    here = Path(__file__).resolve().parent
    src = folder / "toon"
    (folder / "toon.json").write_text(json.dumps(project), encoding="utf-8")
    subprocess.run(["node", str(here / "cast.mjs"), str(folder / "toon.json"), str(src), str(fps), *([str(only)] if only else [])], check=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    W, H = SIZES[project["ratio"]]
    sc.world = bpy.data.worlds.new("world")
    sc.world.use_nodes = True
    fill = sc.world.node_tree.nodes["Background"].inputs
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.rotation_mode = "QUATERNION"
    cam_data.sensor_fit, cam_data.clip_end = "VERTICAL", 500
    white, mango = material("caption", (1, 1, 1), 1), material("mango", (1, 0.6, 0.05), 1)
    up = Quaternion((1, 0, 0), math.pi / 2)  # Y-up ng Three.js papuntang Z-up ng Blender
    f0, starts = 1, []
    for i, s in enumerate(project["scenes"]):
        length = max(1, round(s["seconds"] * fps))
        starts.append((f0, length))
        if only and only != i + 1:
            f0 += length
            continue
        data = json.loads((src / f"{i}.json").read_text())
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(src / f"{i}.glb"))
        for n, at in enumerate(data["cast"]):
            card(f"tauhan{i}-{n}", src / f"{i}-{n}.png", at, f0, length, fps, cam, sc)
        sun = bpy.data.lights.new("sun", "SUN")
        sun.energy, sun.color, sun.angle = data["sun"]["power"], data["sun"]["color"], 0.03
        so = bpy.data.objects.new("sun", sun)
        x, y, z = data["sun"]["at"]
        so.rotation_euler = Vector((x, -z, y)).to_track_quat("Z", "Y").to_euler()
        sc.collection.objects.link(so)
        for idx, v in enumerate((*data["fill"]["color"], 1)):
            fill[0].default_value[idx] = v
        fill[1].default_value = data["fill"]["power"] * 0.55
        for socket in (fill[0], fill[1]):
            socket.keyframe_insert("default_value", frame=f0)
            socket.keyframe_insert("default_value", frame=f0 + length - 1)
        cam_data.angle = math.radians(data["fov"])
        for f, (px, py, pz, qx, qy, qz, qw) in enumerate(data["camera"]):
            key(cam, "location", (px, -pz, py), f0 + f)
            key(cam, "rotation_quaternion", up @ Quaternion((qw, qx, qy, qz)), f0 + f)
        words = [] if not s["narration"] else s["narration"].split()
        groups = [" ".join(words[k:k + 3]) for k in range(0, len(words), 3)]
        for k, text in enumerate(groups):
            c = bpy.data.curves.new("salita", "FONT")
            c.body, c.align_x, c.align_y, c.size = text, "CENTER", "CENTER", 0.05
            c.extrude, c.bevel_depth = 0.002, 0.0006
            t = bpy.data.objects.new("salita", c)
            t.parent, t.location = cam, (0, -0.158, -1)
            c.materials.append(mango if k == len(groups) - 1 else white)
            sc.collection.objects.link(t)
            a, b = f0 + length * k // len(groups), f0 + length * (k + 1) // len(groups)
            show(t, a, b)
        for o in set(bpy.data.objects) - before:
            if not o.name.startswith("salita"):
                show(o, f0, f0 + length)
        f0 += length
    sc.frame_start, sc.frame_end = 1, f0 - 1
    sc.render.fps = fps
    return sc, starts, (W, H)


def show(o, start, end):
    """Nakikita lang mula `start` hanggang bago ang `end`."""
    for f, hide in ((start - 1, True), (start, False), (end, True)):
        key(o, "hide_render", hide, f)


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
    flat = project.get("format") == "2d"
    sc, starts, (W, H) = build2d(project, out / "media", o.fps, o.still) if flat else build(project, out / "media", o.fps)

    r = sc.render
    if o.engine == "eevee":
        ids = {e.identifier for e in r.bl_rna.properties["engine"].enum_items}
        r.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in ids else "BLENDER_EEVEE_NEXT"
    else:
        r.engine = "CYCLES"
        sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = o.samples, True, 3
        sc.cycles.transparent_max_bounces = 12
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
