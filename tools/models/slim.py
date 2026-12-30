"""Pinagagaan ang orihinal na GLB mula sa Sketchfab para sa phone: python slim.py <jeepney|mezz|r1m> <orihinal.glb> <labas.glb>
Labas: nakaharap sa +X, isang `body`, at hiwalay na mga gulong (w0..., o fw at rw sa motor) na umiikot sa sarili nilang gitna."""
import math, sys
import bpy, bmesh
from mathutils import Matrix, Vector

kind, src, dst = sys.argv[-3:]
TRIS, TEX, DUST = {'jeepney': (80000, 1024, 0), 'mezz': (62000, 1024, .25), 'r1m': (52000, 512, .035)}[kind]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
objs = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons) > 0 and o.display_type != 'BOUNDS' and o.name in bpy.context.view_layer.objects and not o.name.startswith('Icosphere')]
turn = Matrix.Rotation(0 if kind == 'r1m' else math.pi / 2, 4, 'Z')
for o in objs:
    world = turn @ o.matrix_world
    if o.data.users > 1: o.data = o.data.copy()
    o.modifiers.clear(); o.parent = None; o.data.transform(world); o.matrix_world = Matrix(); o.vertex_groups.clear()
for o in list(scene.objects):
    if o not in objs: bpy.data.objects.remove(o)

def box(o):
    v = [x.co for x in o.data.vertices]
    return Vector([min(p[i] for p in v) for i in range(3)]), Vector([max(p[i] for p in v) for i in range(3)])
def select(some):
    bpy.ops.object.select_all(action='DESELECT')
    for o in some: o.select_set(True)
    bpy.context.view_layer.objects.active = some[0]

if kind == 'jeepney':  # magkakahalo ang mga bahagi: paghiwalayin ayon sa piraso
    select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.0005); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    objs = [o for o in scene.objects if o.type == 'MESH' and len(o.data.polygons)]
B = {o: box(o) for o in objs}
def drop(o):
    objs.remove(o); B.pop(o); bpy.data.objects.remove(o)
if kind == 'mezz':
    for o in list(objs):
        lo, hi = B[o]; n = o.name.lower()
        # sahig ng larawan, at ang kargang nasa loob na natatakpan ng dingding
        if hi.x - lo.x > 20 or any(w in n for w in ('pallet', 'barrier', 'level_pole', 'buttons')): drop(o)
for o in list(objs):
    if (B[o][1] - B[o][0]).length < DUST: drop(o)

# Mga gulong: bilog sa tagiliran (x at z), at nakasayad sa lupa.
floor = min(b[0].z for b in B.values()); tall = max(b[1].z for b in B.values()) - floor
if kind == 'jeepney': floor = min(b[0].z for o, b in B.items() if (b[1] - b[0]).x > 1.5 and abs((b[1] - b[0]).x / (b[1] - b[0]).z - 1) < .03)
hubs = []
for o, (lo, hi) in B.items():
    d = hi - lo
    if .14 * tall < d.z < .5 * (1.5 if kind == 'r1m' else 1) * tall and abs(d.x / d.z - 1) < .06 and lo.z - floor < .12 * tall and d.y < d.x * .9 and len(o.data.polygons) > 60:
        c = (lo + hi) / 2; r = d.z / 2
        for h in hubs:
            if (h['c'] - c).length < r * .5:
                if r > h['r']: h.update(c=c, r=r)
                break
        else: hubs.append({'c': c, 'r': r, 'parts': []})
for o, (lo, hi) in B.items():
    c = (lo + hi) / 2; d = hi - lo
    for h in hubs:
        flat = Vector((c.x - h['c'].x, 0, c.z - h['c'].z)).length
        inside = max(abs(lo.x - h['c'].x), abs(hi.x - h['c'].x), abs(lo.z - h['c'].z), abs(hi.z - h['c'].z)) <= h['r'] * 1.03 and abs(c.y - h['c'].y) < h['r'] * .6
        spoke = kind == 'r1m' and d.y < .05 and abs(c.y) < .02 and flat < h['r'] * .7
        if inside and (flat < h['r'] * .08 or spoke or (kind == 'jeepney' and d.y < h['r'])): h['parts'].append(o); break
hubs = sorted((h for h in hubs if h['parts']), key=lambda h: (-h['c'].x, h['c'].y))
print('gulong', [([round(v, 2) for v in h['c']], round(h['r'], 2), len(h['parts'])) for h in hubs])

# Pagaanin: mas malaking bahagi, mas maraming tatsulok ang natitira.
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
size = {o: max(.02, (B[o][1] - B[o][0]).length) * (12 if 'carpaint' in o.name else 1) for o in objs}  # ang pintura ng cab ang pinakakita
low, high = 0, 1e7
for _ in range(50):
    k = (low + high) / 2
    if sum(min(tris(o), k * size[o]) for o in objs) > TRIS: high = k
    else: low = k
for o in objs:
    want = low * size[o]
    if tris(o) > want * 1.05:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=(B[o][1] - B[o][0]).length * 1e-4); bm.to_mesh(o.data); bm.free()
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, max(want, 12) / tris(o)); select([o]); bpy.ops.object.modifier_apply(modifier='d')

for m in bpy.data.materials:
    if not m.node_tree: continue
    t = m.node_tree
    for n in t.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            for l in list(t.links):
                if l.to_node == n and l.to_socket.name not in ('Base Color', 'Alpha'): t.links.remove(l)
            n.inputs['Metallic'].default_value = 0; n.inputs['Roughness'].default_value = .5
            c = n.inputs['Base Color'].default_value
            if kind == 'r1m' and c[2] > .25 and c[2] > 3 * max(c[0], c[1]): n.inputs['Base Color'].default_value = (.23, .045, .62, 1)
for i in bpy.data.images:
    w, h = i.size
    if max(w, h) > TEX: i.scale(max(1, w * TEX // max(w, h)), max(1, h * TEX // max(w, h)))

def join(parts, name):
    select(parts)
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35)); return o
used = {o for h in hubs for o in h['parts']}
rest = [o for o in objs if o not in used]
for i, h in enumerate(hubs):
    w = join(h['parts'], ('fw', 'rw')[i] if kind == 'r1m' else f'w{i}')
    w.data.transform(Matrix.Translation(-h['c'])); w.location = h['c']
join(rest, 'body')
print('tatsulok', sum(tris(o) for o in scene.objects if o.type == 'MESH'))
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='JPEG' if kind != 'mezz' else 'AUTO', export_jpeg_quality=82, export_animations=False, export_skins=False, export_morph=False)
