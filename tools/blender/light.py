"""Nire-render sa Blender (Cycles) ang 360° na ilaw na ginagamit ng Three.js engine sa mga sasakyan: python light.py toon/light.jpg"""
import math, random, sys
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 48; s.cycles.use_denoising = False
s.render.resolution_x, s.render.resolution_y = 1024, 512; s.view_settings.view_transform = 'Standard'
def mat(c, glow=0):
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .9
    if glow: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = glow
    return m
def add(op, m, **k): op(**k); bpy.context.object.data.materials.append(m)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']
ramp, sep, co, mapr = (t.nodes.new(n) for n in ('ShaderNodeValToRGB', 'ShaderNodeSeparateXYZ', 'ShaderNodeTexCoord', 'ShaderNodeMapRange'))
t.links.new(co.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], mapr.inputs[0]); mapr.inputs[1].default_value = 0; t.links.new(mapr.outputs[0], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs[0])
ramp.color_ramp.elements[0].color = (.80, .90, 1, 1); ramp.color_ramp.elements[1].color = (.10, .34, .80, 1); bg.inputs[1].default_value = .85
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.collection.objects.link(sun); sun.data.energy = 3; sun.data.color = (1, .9, .74); sun.rotation_euler = (.7, .3, .4)
P = bpy.ops.mesh
add(P.primitive_plane_add, mat((.42, .40, .34)), size=160)
random.seed(4)
for i in range(16):  # mga puno at bahay sa paligid
    a = i / 16 * math.tau; d = random.uniform(13, 20); x, y = math.cos(a) * d, math.sin(a) * d
    if i % 3: add(P.primitive_ico_sphere_add, mat((.10, .32, .07)), radius=random.uniform(2, 3.4), location=(x, y, 2.6), subdivisions=2)
    else: add(P.primitive_cube_add, mat(random.choice([(.8, .45, .2), (.75, .72, .62), (.7, .16, .1)])), size=5, location=(x, y, 1.8))
add(P.primitive_uv_sphere_add, mat((1, .95, .82), 9), radius=5, location=(24, -26, 34))
add(P.primitive_plane_add, mat((1, 1, 1), 2.2), size=22, location=(-10, 8, 26), rotation=(math.pi, 0, 0))
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera = c; c.location = (0, 0, 1.1); c.rotation_euler = (math.pi / 2, 0, 0)
c.data.type = 'PANO'
try: c.data.panorama_type = 'EQUIRECTANGULAR'
except AttributeError: c.data.cycles.panorama_type = 'EQUIRECTANGULAR'
s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 80; s.render.filepath = sys.argv[-1]; bpy.ops.render.render(write_still=True)
