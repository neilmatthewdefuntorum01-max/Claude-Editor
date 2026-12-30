# Builds docs/art/office.glb: python screens.py; POLYGON_OFFICE=.../SourceFiles python office3d.py docs/art/office.glb (Python with bpy)
import os,sys,bpy,math,random; B=os.path.dirname(os.path.abspath(__file__))+'/'; from lib import *
from mathutils import Vector
OUT=sys.argv[1]; sys.argv=['x']
src=open(B+'bot.py').read().split('for i in ONLY')[0]
i=src.index('def parts'); parts_src=src[i:]; src=src[:i]
src=src.replace("s=reset(280,280,40); s.world.node_tree.nodes['Background'].inputs[1].default_value=.7","s=bpy.context.scene").replace("    T=1.32","    TOPS[id]=set(bpy.data.objects); T=1.32").replace("v=48","v=20").replace("b.segments=3","b.segments=1").replace("segments=32,ring_count=16","segments=12,ring_count=8")
src=src.replace('.044,led,.006','.044,led,0'); src=src[:src.index("    root.rotation_euler=(0,0,R(24))")]+"    return root,eyes\n"
TOPS={}; exec(src)
reset(8,8); S=bpy.context.scene
for o in list(S.objects): bpy.data.objects.remove(o)
OUTC={}
def color(m): return tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)
vc=bpy.data.materials.new('solid'); vc.use_nodes=True; n=vc.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name='Col'; vc.node_tree.links.new(n.outputs[0],vc.node_tree.nodes['Principled BSDF'].inputs['Base Color']); vc.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.75
KEEP=('atlas','skin','led','s','glass','tv')
def join(name,obs,origin=None):
    obs=[o for o in obs if o.type=='MESH']; dg=bpy.context.evaluated_depsgraph_get(); new=[]
    for o in obs:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); ca=me.color_attributes.new('Col','BYTE_COLOR','CORNER') if 'Col' not in me.color_attributes else me.color_attributes['Col']
        for p in me.polygons:
            m=me.materials[p.material_index]; k=m.name.split('.')[0]; k='atlas' if k.startswith('atlas') else k; c=(1,1,1,1) if k in KEEP else color(m)
            for l in p.loop_indices: ca.data[l].color=c
        for j,m in enumerate(me.materials):
            k=m.name.split('.')[0]
            if not (k in KEEP or k.startswith('atlas')): me.materials[j]=vc
        while len(me.uv_layers)>1: me.uv_layers.remove(me.uv_layers[-1])
        if me.uv_layers: me.uv_layers[0].name='UV'
        q=bpy.data.objects.new('t',me); S.collection.objects.link(q); new.append(q)
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in new]; bpy.context.view_layer.objects.active=new[0]; bpy.ops.object.join(); q=bpy.context.object; q.name=name; q.data.name=name
    if origin is not None: q.data.transform(__import__('mathutils').Matrix.Translation(-Vector(origin))); q.location=origin
    bpy.ops.object.material_slot_remove_unused(); OUTC[name]=q; return q
def allm(): return [o for o in S.objects if o not in OUTC.values()]
def wipe(keep=()):
    for o in allm():
        if o not in keep: bpy.data.objects.remove(o)
def kids(e): return [c for c in e.children_recursive if c.type=='MESH']
# ---------- robot ----------
for k,id in enumerate(SK):
    bpy.data.materials.get('skin') and None
    before=set(bpy.data.objects); root,eyes=build(id); bpy.context.view_layer.update()
    top=[o for o in bpy.data.objects if o not in TOPS[id] and o not in before]
    join('top-'+id,top)
    if k==0:
        E=[o for v in eyes.values() for o in v]
        for n_,v in eyes.items(): join('mood-'+n_,v)
        body=[o for o in kids(root) if o not in E and o not in top]
        W=[o for o in body if o.matrix_world.translation.z<.26 and abs(o.matrix_world.translation.x)>.5]
        join('body',[o for o in body if o not in W])
        for x in (-.6,.6):
            for y in (-.3,.3):
                w=[o for o in W if o.matrix_world.translation.x*x>0 and o.matrix_world.translation.y*y>0]; s_=1 if x>0 else -1
                w+=[box(x*1.19,y,.25-.01,.03,.24,.03,mat('blk','#15171b')),box(x*1.19,y,.25-.12,.03,.03,.24,mat('blk','#15171b'))]; bpy.context.view_layer.update()
                join('wheel-%d%d'%(x>0,y>0),w,(x,y,.25))
    wipe()
parts_src=parts_src.replace("s=reset(200,200,40); ","").split("    cam(")[0]+"    join('arm',A); join('paddle',P); join('cup',C)\n"
bpy.context.view_layer.update(); exec(parts_src); parts(); wipe()
# ---------- office (metres; z runs toward the viewer) ----------
def P(n,x,z,h=0,r=0,sc=1): return prop('Prop_'+n,x,-z,h,r,sc)
def bx(x0,z0,x1,z1,h0,h1,m,bev=0): return box((x0+x1)/2,-(z0+z1)/2,h0,x1-x0,z1-z0,h1-h0,m,bev)
white=mat('white','#f4f2ee'); wood=mat('wood','#c99e6c'); gap=mat('gap','#a97f52')
ROOM={'sachi':(0,0,'#d98a78'),'nofie':(4,0,'#6fb3ab'),'cloud':(8,0,'#a493d6'),'bruno':(0,4.7,'#7f95d8'),'oreo':(4,4.7,'#e3a2b5'),'cafe':(8,4.7,'#2f5d50')}
F=.06; back=[]; H=2.2
def cobj(*e): return [o for x in e for o in ([x] if x.type=='MESH' else kids(x))]
def wall(n,x,z,h,sc=1): e=P(n,x,z+.09,h,0,sc); back.extend(cobj(e)); return e
bx(0,3.1,12,4.7,0,F,mat('hall','#e4ddd2')); [bx(i*1.0,3.1,i+.03,4.7,F,F+.005,mat('tile','#cfc6b8')) for i in range(1,12)]
for id,(x,z,c) in ROOM.items():
    m=mat('w'+id,c)
    if id!='cafe':
        bx(x,z,x+4,z+3.1,0,F,wood); [bx(x,z+k*.62,x+4,z+k*.62+.03,F,F+.005,gap) for k in range(1,5)]; bx(x+.45,z+.55,x+2.85,z+2.85,F,F+.02,m)
    else:
        bx(x,z,x+4,z+3.1,0,F,mat('cafefloor','#ead7bd')); [bx(x+c_*.5,z+r_*.517,x+c_*.5+.5,z+r_*.517+.517,F,F+.006,mat('chk','#a97a55')) for r_ in range(6) for c_ in range(8) if (r_+c_)%2]
    door=z>0; segs=[(x,x+2.87),(x+3.83,x+4)] if door else [(x,x+4)]
    for a,b in segs: back.append(bx(a,z,b,z+.12,F,H,m)); back.append(bx(a,z+.12,b,z+.16,F,F+.14,white)); back.append(bx(a,z-.02,b,z+.14,H,H+.05,white))
    if door:
        back.append(bx(x+2.87,z,x+3.83,z+.12,F+2.02,H,m)); back.append(bx(x+2.87,z-.02,x+3.83,z+.14,H,H+.05,white))
        for a in (x+2.83,x+3.83): back.append(bx(a,z-.03,a+.05,z+.15,F,F+2.05,white))
        back.append(bx(x+2.83,z-.03,x+3.88,z+.15,F+2.0,F+2.06,white))
for x in (4,8):
    for z in (0,4.7): bx(x-.05,z,x+.05,z+3.1,F,1.0,white,.02)
P('Trophy_01',.35,.45,F,0,1.2); P('Plant_09',3.6,.45,F,0,1.8); wall('Poster_Stocks_01',1.1,0,1.5,1.3); wall('Clock_01',2.9,0,1.6,1.3)
P('Shelf_05',4.95,.42,F); [P('Book_Group_0%d'%(1+k%6),4.63+k%3*.32,.42,F+.46+.33*(k//3),0,.8) for k in range(9)]; P('Globe_01',7.4,.45,F,0,1.4); wall('CorkBoard_02',6.9,0,1.35,.8)
wall('Whiteboard_01',9.4,0,1.45,1.3); P('Chair_BeanBag_01',11.5,.5,F,0,.85); P('Plant_09',8.4,.42,F,0,1.7)
wall('Poster_01',4.75,4.7,1.9,.95); wall('Poster_03',5.95,4.7,1.75,1.3); P('Plant_09',4.35,5.1,F,0,1.7); P('Balloon_01',6.75,5.0,F+.95,0,.9)
P('Camera_Tripod_01',.45,5.3,F,30); P('Speaker_Bluetooth_01',2.35,5.05,F,0,2.2)
scrs=[]
def screen(e,img,strength=1):
    m=bpy.data.materials.new('s'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(B+'s-%s.png'%img); b.inputs['Base Color'].default_value=(.01,.01,.015,1); nt.links.new(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1; b.inputs['Roughness'].default_value=.3
    bpy.context.view_layer.update(); out=[]
    for o in kids(e):
        uv=o.data.uv_layers.active.data; ids=[]
        for p in o.data.polygons:
            q=[uv[l].uv for l in p.loop_indices]
            if (max(a.x for a in q)-min(a.x for a in q))*(max(a.y for a in q)-min(a.y for a in q))>.2: ids.append(p.index)
        if not ids: continue
        me=bpy.data.meshes.new('scr'); vs=[]; fs=[]; us=[]
        for k in ids:
            p=o.data.polygons[k]; fs.append(range(len(vs),len(vs)+len(p.vertices))); 
            for l in p.loop_indices: vs.append(o.matrix_world@(o.data.vertices[o.data.loops[l].vertex_index].co+p.normal*.4 if o.matrix_world.to_scale().x<.02 else o.data.vertices[o.data.loops[l].vertex_index].co+p.normal*.006)); us.append(tuple(uv[l].uv))
        me.from_pydata([tuple(v) for v in vs],[],[list(f) for f in fs]); u=me.uv_layers.new(name='UV'); 
        for l in me.loops: u.data[l.index].uv=us[l.vertex_index]
        me.materials.append(m); q=bpy.data.objects.new('scr',me); S.collection.objects.link(q); out.append(q)
    return out
tv=wall('TV_Wall_01',1.4,4.7,1.45,1.15); tvs=screen(tv,'bruno'); back+=tvs
for id,(x,z,c) in ROOM.items():
    if id=='cafe': continue
    P('Desk_03',x+1.63,z+2.15,F); bx(x+.62,z+2.5,x+2.64,z+2.55,F+.1,F+.7,mat('dark','#3b3f47'))
    m=P('Computer_Monitor_01',x+2.3,z+2.2,F+.75,150); scrs.append((id,screen(m,id)))
    P('Computer_Keyboard_01',x+1.75,z+1.95,F+.75,180); P('Cup_02',x+.85,z+2.2,F+.75,0,1.5)
    n_,sc,r={'sachi':('Phone_Desk_01',1.2,0),'nofie':('Book_Group_02',1,0),'cloud':('Typewriter_01',.9,180),'bruno':('Headphones_01',1.2,0),'oreo':('Flowers_01',1,0)}[id]; P(n_,x+1.2,z+2.25,F+.75,r,sc)
[P('Kitchen_Counter_01',X_,4.85,F) for X_ in (9.1,10.1)]; P('CoffeeMachine_01',8.6,5.35,F+.95,0,.85); P('Cup_03',9.2,5.4,F+.95,0,1.5); P('Cup_03',9.4,5.3,F+.95,0,1.5); P('Donut_Box_01',9.8,5.3,F+.95); P('WaterCooler_01',10.48,5.15,F,0,.95); wall('Blackboard_01',9.4,4.7,1.72,1.0)
P('Table_Round_01',9.4,6.75,F,0,.72); P('Cup_Coffee_Disposable_Closed_01',9.25,6.7,F+.54,0,1.4); P('Donut_01',9.55,6.8,F+.54,0,1.8)
# garden path, pickleball
bx(0,7.8,12,8.75,0,F,mat('path','#d8c8ac'))
for x in (.6,11.6): P('Plant_05',x if x<9 else 11.5,8.05 if x<9 else 9999,F,0,.6) if x<9 else P('Plant_05',7.4,8.1,F,0,.6)
P('Benchseat_01',5.6,8.15,F,0,.8)
bx(.1,8.95,11.9,12.7,0,F-.01,mat('out','#5d9a70')); bx(.7,9.2,11.3,12.45,F-.01,F,mat('court','#2f6cb3')); bx(4.6,9.2,7.4,12.45,F,F+.006,mat('kitchen','#d7663f'))
ln=mat('line','#ffffff')
for a in ((.7,9.2,11.3,9.26),(.7,12.39,11.3,12.45),(.7,9.26,.76,12.39),(11.24,9.26,11.3,12.39),(4.57,9.26,4.63,12.39),(7.37,9.26,7.43,12.39),(.76,10.8,4.57,10.86),(7.43,10.8,11.24,10.86)): bx(*a,F,F+.012,ln)
for z in (9.0,12.6): bx(5.96,z,6.04,z+.08,0,1.0,mat('blk2','#1b1d22'))
bx(5.98,9.08,6.02,12.6,.9,.98,ln); [bx(5.99,9.08,6.01,12.6,.14+k*.095,.152+k*.095,mat('blk2','#1b1d22')) for k in range(8)]; [bx(5.99,9.1+k*.125,6.01,9.112+k*.125,.12,.9,mat('blk2','#1b1d22')) for k in range(28)]
# island
random.seed(4)
def rock(r0,h0,r1,h1,m,j=0,n=28):
    vs=[];fs=[]
    rings=[(r0,h0),((r0*2+r1)/3,(h0*2+h1)/3),((r0+r1*2)/3,(h0+h1*2)/3),(r1,h1)] if j else [(r0,h0),(r1,h1)]
    for q,(r,h) in enumerate(rings):
        for k in range(n):
            a=2*math.pi*k/n; e=2/5 if r>5 else .8; cx,cy=math.cos(a),math.sin(a); f=1+(random.uniform(-j,j) if q else 0)
            vs.append((6+math.copysign(abs(cx)**e,cx)*r*f,-6.35+math.copysign(abs(cy)**e,cy)*r*1.07*f,h+(random.uniform(-j,j)*1.5 if q else 0)))
        if q: fs+=[((q-1)*n+k,q*n+k,q*n+(k+1)%n,(q-1)*n+(k+1)%n) for k in range(n)]
    fs.append(tuple(range(n))); fs.append(tuple(reversed(range(len(vs)-n,len(vs)))))
    me=bpy.data.meshes.new('r'); me.from_pydata(vs,[],fs); me.materials.append(m); o=bpy.data.objects.new('r',me); S.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
rock(6.75,0,6.75,-.35,mat('grass','#7fb069')); rock(6.6,-.35,6.2,-.9,mat('soil','#8a5f3f')); rock(6.15,-.9,1.6,-4.6,mat('stone','#8b8f99'),.09)
for x,z in ((-.35,.4),(12.35,2.2),(-.35,7.9),(12.35,8.2)): P('Plant_01',x,z,0,random.randint(0,360),.8)
bpy.context.view_layer.update()
sc_objs=[o for _,v in scrs for o in v]
join('walls',back); [join('screen-'+id,v) for id,v in scrs]
bset=set(back)|set(sc_objs); join('office',[o for o in allm() if o.type=='MESH' and o not in bset]); wipe()
im=[i for i in bpy.data.images if 'Texture_01_A' in i.name]; print('atlas',im[0].size[:]); [i.scale(1024,1024) for i in im]
for o in S.objects: o.data.calc_loop_triangles(); print(o.name,len(o.data.loop_triangles),[m.name for m in o.data.materials])
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_image_format='JPEG',export_jpeg_quality=86,export_apply=True,export_animations=False,export_cameras=False,export_lights=False)
