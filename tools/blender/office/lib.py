import bpy, math, os, functools
SRC=os.environ['POLYGON_OFFICE'].rstrip('/')+'/' # the SourceFiles folder of the POLYGON Office pack, which is not in this repo
def reset(w,h,samples=24):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.film_transparent=True; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Standard'
    s.world=bpy.data.worlds.new('w'); s.world.use_nodes=True; b=s.world.node_tree.nodes['Background']; b.inputs[0].default_value=(1,1,1,1); b.inputs[1].default_value=.55
    l=bpy.data.lights.new('sun','SUN'); l.energy=2.6; l.angle=.15; o=bpy.data.objects.new('sun',l); o.rotation_euler=(math.radians(38),math.radians(-28),0); s.collection.objects.link(o)
    return s
def mat(name,col,rough=.6,emit=0,alpha=1):
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    c=tuple(((int(col[i:i+2],16)/255)**2.2) for i in (1,3,5))+(1,)
    b.inputs['Base Color'].default_value=c; b.inputs['Roughness'].default_value=rough; b.inputs['Alpha'].default_value=alpha
    if emit: b.inputs['Emission Color'].default_value=c; b.inputs['Emission Strength'].default_value=emit
    return m
def atlas(t='01_A'):
    n='atlas'+t; m=bpy.data.materials.get(n)
    if m: return m
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; i=nt.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(SRC+'Textures/PolygonOffice_Texture_'+t+'.png')
    nt.links.new(i.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color']); nt.nodes['Principled BSDF'].inputs['Roughness'].default_value=.7; return m
KIT={}; SEG=[4] # how round a bevelled box is
def prop(name,x=0,y=0,z=0,rot=0,scale=1,tex='01_A'):
    if name not in KIT: # each model is read once; copies share it
        bpy.ops.object.select_all(action='DESELECT')
        bpy.ops.wm.obj_import(filepath=SRC+'OBJ/SM_'+name+'.obj',global_scale=.01,forward_axis='NEGATIVE_Z',up_axis='Y'); obs=list(bpy.context.selected_objects); KIT[name]=[(o.name,o.data,o.matrix_world.copy()) for o in obs]
        for _,me,_ in KIT[name]: me.use_fake_user=True
        for o in obs: bpy.data.objects.remove(o)
    e=bpy.data.objects.new(name,None); bpy.context.scene.collection.objects.link(e); obs=[]
    for n,me,at in KIT[name]: o=bpy.data.objects.new(n,me.copy()); o.matrix_basis=at; bpy.context.scene.collection.objects.link(o); obs.append(o)
    for o in obs:
        for sl in range(max(1,len(o.data.materials))):
            old=o.data.materials[sl].name.lower() if o.data.materials and o.data.materials[sl] else ''
            m=mat('glass','#cfe8f2',.1,0,.25) if 'glass' in old or 'glass' in o.name.lower() else mat('screen','#9fe8ff',.3,1.2) if 'sceen' in old or 'screen' in old else atlas(tex)
            if o.data.materials: o.data.materials[sl]=m
            else: o.data.materials.append(m)
        o.parent=e
    e.location=(x,y,z); e.rotation_euler=(0,0,math.radians(rot)); e.scale=(scale,)*3
    return e
def box(x,y,z,w,d,h,m,bev=0,rot=(0,0,0),parent=None):
    me=bpy.data.meshes.new('b'); me.from_pydata([(i*w/2,j*d/2,k*h/2) for i in (-1,1) for j in (-1,1) for k in (-1,1)],[],[(0,1,3,2),(2,3,7,6),(6,7,5,4),(4,5,1,0),(2,6,4,0),(7,3,1,5)])
    o=bpy.data.objects.new('b',me); bpy.context.scene.collection.objects.link(o); o.location=(x,y,z+h/2)
    o.rotation_euler=rot; o.data.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=SEG[0]; [setattr(p,'use_smooth',True) for p in o.data.polygons]
    if parent: o.parent=parent
    return o
def cam(x,y,z,scale,elev):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=scale; c.clip_end=500; o=bpy.data.objects.new('c',c); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera=o
    e=math.radians(elev); d=60; o.location=(x,y-d*math.cos(e),z+d*math.sin(e)); o.rotation_euler=(math.pi/2-e,0,0); return o
def shot(p): bpy.context.scene.render.filepath=p; bpy.ops.render.render(write_still=True)
