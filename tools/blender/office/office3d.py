import os; HERE=os.path.dirname(os.path.abspath(__file__))
# Builds docs/art/office.glb: python screens.py; POLYGON_OFFICE=.../SourceFiles python office3d.py docs/art/office.glb (Python with bpy)
import os,sys,bpy,math,random; B=os.path.dirname(os.path.abspath(__file__))+'/'; from lib import *
from mathutils import Vector
OUT=sys.argv[1]; sys.argv=['x']
src=open(B+'bot.py').read().split('for i in ONLY')[0]
i=src.index('def parts'); parts_src=src[i:]; src=src[:i]
src=src.replace("s=reset(280,280,40); s.world.node_tree.nodes['Background'].inputs[1].default_value=.7","s=bpy.context.scene").replace("    T=1.32","    TOPS[id]=set(bpy.data.objects); T=1.32").replace("v=48","v=20").replace("b.segments=3","b.segments=1").replace("u_segments=32,v_segments=16","u_segments=12,v_segments=8")
src=src.replace('.044,led,.006','.044,led,0'); src=src[:src.index("    root.rotation_euler=(0,0,R(24))")]+"    return root,eyes\n"
TOPS={}; exec(src)
reset(8,8); S=bpy.context.scene
for o in list(S.objects): bpy.data.objects.remove(o)
OUTC={}
def color(m): return tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)
vc=bpy.data.materials.new('solid'); vc.use_nodes=True; n=vc.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name='Col'; vc.node_tree.links.new(n.outputs[0],vc.node_tree.nodes['Principled BSDF'].inputs['Base Color']); vc.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.75
KEEP=('atlas','skin','led','neonp','neonb','lit','s','glass','tv')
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
        join('body',body)
    wipe()
parts_src=parts_src.replace("s=reset(200,200,40); ","").split("    cam(")[0]+"    K=mat('can','#2f9e8f',.5); W=[cyl(0,0,-.02,.13,.26,K,'Z',r2=.11),box(0,-.2,-.02,.05,.24,.05,K,.01,rot=(R(-35),0,0)),cyl(0,-.31,.09,.03,.08,K,'Z',r2=.075),box(0,.17,.0,.03,.03,.2,K,.01),box(0,.1,.17,.03,.17,.03,K,.01)]; bpy.context.view_layer.update()\n    join('arm',A); join('paddle',P); join('cup',C); join('can',W)\n"
bpy.context.view_layer.update(); exec(parts_src); parts(); wipe(); exec(open(B+'games.py').read()); toys(); wipe(); exec(open(B+'places.py').read()); gear(); wipe()
# ---------- office (metres; z runs toward the viewer) ----------
def P(n,x,z,h=0,r=0,sc=1): return prop('Prop_'+n,x,-z,h,r,sc)
def bx(x0,z0,x1,z1,h0,h1,m,bev=0): return box((x0+x1)/2,-(z0+z1)/2,h0,x1-x0,z1-z0,h1-h0,m,bev)
white=mat('white','#f4f2ee'); wood=mat('wood','#c99e6c'); gap=mat('gap','#a97f52')
# Map in metres. The offices come from docs/js/office-map.js; keep the paths in step with NODES in docs/js/office.js and MAP in office3d/index.js
import re; MAPJS=open(os.path.join(HERE,'../../../docs/js/office-map.js')).read()
RW,RD=map(float,re.search(r'ROOM = \[([\d.]+), ([\d.]+)\]',MAPJS).groups()); AT={k:(float(x),float(z)) for k,x,z in re.findall(r'(\w+): \[(-?[\d.]+), (-?[\d.]+)\]',MAPJS)}
W,D,IW,Z3=14.4,35.6,30.6,-8.1 # W is the width of the old west half, IW the whole island, Z3 the back of the north row
TINT={'sachi':'#dcb765','nofie':'#7ea3da','cloud':'#a493d6','bruno':'#dd9b78','oreo':'#e3a2b5','tofu':'#83bd97','bitong':'#6fbfc4','casper':'#82b7e6','cooper':'#9a9ade','fluppy':'#a6d8bd','mijo':'#e08a8f','bob':'#c3d58a'}
ROOM={k:(x,z,TINT[k]) for k,(x,z) in AT.items()}; BOX={k:(x,z,RW,RD) for k,(x,z) in AT.items()}; BOX['sachi']=tuple(map(float,re.search(r'MANAGER = \[([^\]]+)\]',MAPJS).group(1).split(',')))
F=.06; back=[]; H=2.6
def cobj(*e): return [o for x in e for o in ([x] if x.type=='MESH' else kids(x))]
def wall(n,x,z,h,sc=1): e=P(n,x,z+.09,h,0,sc); back.extend(cobj(e)); return e
def words(t,x,z,h,size,m,r=0,pitch=90):
    bpy.ops.object.text_add(location=(x,-z,h),rotation=(R(pitch),0,R(r))); o=bpy.context.object; o.data.body=t; o.data.size=size; o.data.align_x='CENTER'; o.data.align_y='CENTER'; o.data.resolution_u=2; o.data.extrude=.008; o.data.offset=.006
    bpy.ops.object.convert(target='MESH'); o=bpy.context.object; o.data.materials.clear(); o.data.materials.append(m); return o
cream=mat('cream','#fff3d6'); leaf=mat('leaf','#5c9a3f'); red=mat('awn','#d8432f'); path_=mat('path','#d8c8ac'); hall_=mat('hall','#e4ddd2'); tile_=mat('tile','#cfc6b8')
# lanes: in front of the north row, the strip behind Sachi and Bruno, in front of the two affiliate offices, and the gaps
for x0,z0,x1,z1 in ((0,-1.6,IW,0),(0,0,W,3.1),(7.2,-9.7,23,Z3)): bx(x0,z0,x1,z1,0,F-.005,hall_); [bx(x0+k*1.2,z0,x0+k*1.2+.03,z1,F-.005,F,tile_) for k in range(1,int((x1-x0)/1.2)+1)]
for x0,z0,x1,z1 in ((RW,Z3,7.95,-1.6),(22.25,Z3,24.1,-1.6),(RW,3.1,7.95,9.6)): bx(x0,z0,x1,z1,0,.045,path_)
# every office is its own cube: a tall back wall, low walls on the other sides, a frame around the top and a name over the door
for id,(x,z,c) in ROOM.items():
    m=mat('w'+id,c); dl,dr,sx=x+4.3,x+5.9,x+4.85; bx(x+1.0,z+1.5,x+5.45,z+5.2,F,F+.02,m); x,z,w_,d_=BOX[id]; X,Z_=x+w_,z+d_
    bx(x,z,X,Z_,0,F,wood); [bx(x,z+k*.65,X,z+k*.65+.03,F,F+.005,gap) for k in range(1,int(d_/.65)+1) if k*.65<d_-.1]
    back.append(bx(x,z,X,z+.12,F,H,m)); back.append(bx(x+.1,z+.12,X-.1,z+.16,F,F+.14,white))
    for a in ((x,z+.12,x+.12,Z_),(X-.12,z+.12,X,Z_),(x+.12,Z_-.12,dl,Z_),(dr,Z_-.12,X-.12,Z_)): bx(*a,F,1.0,m); bx(a[0]-.01,a[1]-.01,a[2]+.01,a[3]+.01,1.0,1.05,white)
    for px,pz in ((x,z),(X-.14,z),(x,Z_-.14),(X-.14,Z_-.14)): back.append(bx(px-.01,pz-.01,px+.15,pz+.15,F,H,white))
    for a in ((x-.02,z-.02,X+.02,z+.14),(x-.02,Z_-.14,X+.02,Z_+.02),(x-.02,z+.14,x+.14,Z_-.14),(X-.14,z+.14,X+.02,Z_-.14)): back.append(bx(*a,H,H+.12,white))
    back.append(bx(sx-1.25,Z_-.1,sx+1.25,Z_,H+.12,H+.72,m,.02)); back.append(words({'cloud':'CLOUDY'}.get(id,id.upper()),sx,Z_+.012,H+.42,.46,white))
    P('Bin_01',ROOM[id][0]+4.55,ROOM[id][1]+4.0,F)
def U(id,n,x,z,h=0,r=0,sc=1): return P(n,ROOM[id][0]+x,ROOM[id][1]+z,F+h,r,sc)
def V(id,n,x,h,sc=1): return wall(n,ROOM[id][0]+x,BOX[id][1],h,sc)
def books(id,x,k0=0): U(id,'Shelf_05',x,.42); [U(id,'Book_Group_0%d'%(1+(k+k0)%6),x-.32+k%3*.32,.42,.46+.33*(k//3),0,.8) for k in range(9)]
def lounge(id,seat,x=1.3,z=5.75,r=180): U(id,seat,x,z,0,r)
# Sachi's is the biggest: awards and files along the back, sofas for visitors on the left and a chart board on the right
U('sachi','Shelf_05',-1.1,-.28); [U('sachi','Trophy_01',-1.4+k*.32,-.28,.46,0,.9) for k in range(3)]; U('sachi','Cabinets_01',4.0,-.25); U('sachi','Cabinets_01',5.0,-.25); U('sachi','Plant_04',7.7,-.15); U('sachi','Plant_10',-1.3,5.95,0,0,1.3)
V('sachi','Poster_Stocks_01',.9,1.6,1.9); V('sachi','Clock_01',2.9,1.9,1.7); V('sachi','CorkBoard_02',6.2,1.5,1.1); U('sachi','Globe_01',7.7,5.8,0,0,1.6); U('sachi','Couch_01',-1.05,2.2,0,90,1.1); U('sachi','Couch_02',-1.05,4.4,0,90,1.1); U('sachi','Presentation_Chart_01',7.3,2.6,0,-60)
books('nofie',1.1); books('nofie',2.5,2); U('nofie','Globe_01',3.6,.5,0,0,1.5); U('nofie','Plant_10',5.95,.5,0,0,1.3); V('nofie','CorkBoard_02',4.8,1.4,.95); U('nofie','Chair_BeanBag_02',.75,4.6,0,60,.95)
V('cloud','Whiteboard_01',2.2,1.5,1.5); U('cloud','Chair_BeanBag_01',.8,3.0,0,0,.95); U('cloud','Plant_02',5.95,.5); U('cloud','Plant_09',.5,.55,0,0,1.8); books('cloud',4.6,1); U('cloud','Chair_BeanBag_03',.8,4.6,0,60,.95)
U('bruno','Camera_Tripod_01',.7,.8,0,30); U('bruno','Speaker_Bluetooth_01',4.2,.4,0,0,2.4); U('bruno','Speaker_Bluetooth_01',.6,2.2,0,0,2.4); V('bruno','Poster_01',5.2,1.8,1.0); U('bruno','GreenScreen_01',.55,4.4,0,90,.75); U('bruno','Plant_04',5.95,.55)
V('oreo','Poster_01',1.2,1.85,1.0); V('oreo','Poster_03',3.0,1.75,1.5); U('oreo','Plant_09',.5,.5,0,0,1.7); U('oreo','Balloon_01',5.4,.5,.95,0,.9); V('oreo','CorkBoard_02',4.9,1.35,.8); U('oreo','Table_Drafting_01',.8,3.4,0,90,.9)
for x in (.6,4.5): U('bitong','Speaker_Bluetooth_01',x,.45,0,0,2.8)
bx_,bz_,_=ROOM['bitong']; [back.append(bx(bx_+1.3+k*.5,bz_+.12,bx_+1.74+k*.5,bz_+.2,1.25+.12*(k%2),1.75+.12*(k%2),mat('foam%d'%(k%2),('#2b4a55','#17858c')[k%2]),.02)) for k in range(6)]; U('bitong','Plant_09',.5,5.9,0,0,1.5); U('bitong','Couch_02',.75,3.4,0,90); U('bitong','Jukebox_01',5.7,.6)
V('casper','Poster_03',4.4,1.75,1.4); U('casper','Camera_Tripod_01',5.6,.9,0,-20); U('casper','Plant_10',.5,.55,0,0,1.2); U('casper','Chair_BeanBag_04',.8,3.6,0,60,.95); U('casper','Shelf_05',3.3,.42)
books('cooper',1.1,3); U('cooper','Globe_01',2.3,.5,0,0,1.4); V('cooper','CorkBoard_02',3.7,1.45,1.0); books('cooper',5.2); U('cooper','Plant_02',.55,5.9); U('cooper','Chair_BeanBag_02',.8,3.4,0,60,.95)
V('tofu','Calender_01',1.0,1.6,1.9); V('tofu','Poster_Stocks_01',2.9,1.6,1.7); U('tofu','Cabinets_01',4.7,.45); U('tofu','Plant_04',.55,.55); U('tofu','Couch_01',.75,3.6,0,90); U('tofu','Plant_10',5.95,.55,0,0,1.2)
fx_,fz_,_=ROOM['fluppy']; [back.append(bx(fx_+1.0+k*.46,fz_+.12,fx_+1.32+k*.46,fz_+.18,1.0,1.0+h*1.15,mat('bar%d'%k,c),.01)) for k,(h,c) in enumerate(((.35,'#ffb81c'),(.55,'#ff6f91'),(.45,'#4b86dc'),(.8,'#35a56c'),(1.0,'#8f5fd6')))]; back.append(bx(fx_+.9,fz_+.12,fx_+3.3,fz_+.17,.94,1.0,white)); U('fluppy','Cabinets_01',4.3,.45); U('fluppy','Plant_04',.55,5.9); U('fluppy','Server_Cabinet_01',5.8,.55); U('fluppy','Plant_10',.55,.55,0,0,1.2)
# Mijo packs products for the shop, Bob keeps the links on his board
U('mijo','CardboardBox_Stack_01',.9,.75); U('mijo','CardboardBox_01',.7,2.3,0,15); U('mijo','CardboardBox_03',.8,3.6,0,-20); V('mijo','Poster_03',4.6,1.75,1.4); U('mijo','Cart_01',5.6,2.4,0,90); U('mijo','Plant_04',5.95,.55); U('mijo','Shelf_05',2.6,.42); [U('mijo','Xmas_Present_0%d'%(1+k),2.3+k%3*.32,.42,.46+.33*(k//3),0,.55) for k in range(5)]
V('bob','CorkBoard_02',1.7,1.45,1.1); U('bob','Laptop_01',3.9,.45,.95); U('bob','Cabinets_01',3.9,.45); U('bob','Plant_02',5.95,.55); U('bob','Couch_02',.75,3.4,0,90); U('bob','CardboardBox_02',5.6,2.0,0,10); U('bob','Plant_09',.5,.55,0,0,1.6)
# the lawn at the south end of the east wing, and the grass between the two affiliate offices
bx(24.1,32.2,IW,D,0,.05,mat('lawn','#8fc46d')); P('Tree_Round_01',25.2,34.2,.05,30,1.3); P('Tree_Round_01',29.8,33.3,.05,90,1.1); P('Benchseat_01',27.2,34.6,.05,180,.8); bx(W,-16.2,15.8,-9.7,0,.05,mat('lawn','#8fc46d')); P('Tree_Round_01',15.1,-12.6,.05,10,1.1); P('Small_Hedge_01',15.1,-10.6,.05,0,.6)
for x in (4.5,9.0): P('Benchseat_01',x,.6,F,0,.8)
for x in (6.6,11.2): P('Plant_05',x,.6,F,0,.9)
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
tv=V('bruno','TV_Wall_01',2.4,1.6,1.4); tvs=screen(tv,'bruno'); tv=V('casper','TV_Wall_01',1.9,1.6,1.3); tvs+=screen(tv,'casper'); back+=tvs
for id,(x,z,c) in ROOM.items():
    x+=1.2; z+=1.0 # the desk stands in the middle
    P('Desk_03',x+2.0,z+2.6,F); bx(x+.99,z+2.95,x+3.01,z+3.0,F+.1,F+.7,mat('dark','#3b3f47'))
    m=P('Computer_Monitor_01',x+2.67,z+2.65,F+.75,150); scrs.append((id,screen(m,id)))
    P('Computer_Keyboard_01',x+2.12,z+2.4,F+.75,180); P('Cup_02',x+1.3,z+2.85,F+.75,0,1.5)
    n_,sc,r={'sachi':('Phone_Desk_01',1.2,0),'nofie':('Book_Group_02',1,0),'cloud':('Typewriter_01',.9,180),'bruno':('Headphones_01',1.2,0),'oreo':('Flowers_01',1,0),'tofu':('Calculator_01',1.5,0),'bitong':('Headphones_01',1.2,0),'casper':('Phone_Desk_01',1.2,0),'cooper':('Book_Group_03',1,0),'fluppy':('Calculator_01',1.5,0),'mijo':('Phone_Desk_01',1.2,0),'bob':('Book_Group_02',1,0)}[id]; P(n_,x+1.57,z+2.7,F+.75,r,sc)
# coffee station 1: in the strip behind Sachi
P('Kitchen_Counter_01',.08,1.05,F,90); P('CoffeeMachine_Small_01',.55,1.3,F+.95,90,.75); P('Coffee_Tray_01_Full',.62,1.8,F+.95,90); bx(.04,1.0,.1,2.15,1.55+F,2.0+F,mat('sgn','#2f5d50'),.01); words('COFFEE',.115,1.57,1.78+F,.24,cream,90); bx(.05,1.03,.09,1.09,F,1.6,white); bx(.05,2.06,.09,2.12,F,1.6,white)
# coffee station 2: beside the court
P('Kitchen_Counter_01',W-.08,12.6,F,-90); P('CoffeeMachine_Small_01',W-.55,12.35,F+.95,-90,.75); P('Coffee_Tray_01_Full',W-.62,11.85,F+.95,-90); bx(W-.1,11.55,W-.04,12.7,1.55+F,2.0+F,mat('sgn','#2f5d50'),.01); words('COFFEE',W-.115,12.1,1.78+F,.24,cream,-90); bx(W-.09,11.58,W-.05,11.64,F,1.6,white); bx(W-.09,12.61,W-.05,12.67,F,1.6,white)
# path and pickleball
bx(0,9.6,W,10.95,0,F,mat('path','#d8c8ac')); bx(0,10.95,2.0,15.0,0,F,mat('path','#d8c8ac')); bx(12.4,10.95,W,15.0,0,F,mat('path','#d8c8ac'))
bx(2.0,10.95,12.4,15.0,0,F-.01,mat('out','#5d9a70')); L_,R_,T_,B_=2.4,12.0,11.4,14.6; bx(L_,T_,R_,B_,F-.01,F,mat('court','#2f6cb3')); bx(5.8,T_,8.6,B_,F,F+.006,mat('kitchen','#d7663f'))
ln=mat('line','#ffffff')
for a in ((L_,T_,R_,T_+.06),(L_,B_-.06,R_,B_),(L_,T_+.06,L_+.06,B_-.06),(R_-.06,T_+.06,R_,B_-.06),(5.77,T_+.06,5.83,B_-.06),(8.57,T_+.06,8.63,B_-.06),(L_+.06,12.97,5.77,13.03),(8.63,12.97,R_-.06,13.03)): bx(*a,F,F+.012,ln)
k2=mat('blk2','#1b1d22')
for z in (11.2,14.75): bx(7.16,z,7.24,z+.08,0,1.0,k2)
bx(7.18,11.28,7.22,14.75,.9,.98,ln); [bx(7.19,11.28,7.21,14.75,.14+k*.095,.152+k*.095,k2) for k in range(8)]; [bx(7.19,11.3+k*.125,7.21,11.312+k*.125,.12,.9,k2) for k in range(28)]
# garden
random.seed(7)
bx(0,15.0,W,19.6,0,.03,mat('lawn','#8fc46d'))
for k in range(17):
    x=.7+k*.82; o=bx(x-.31,16.6+random.uniform(-.06,.06),x+.31,17.25+random.uniform(-.06,.06),.03,F+.01,mat('step','#cfc8bb'),.05)
for x in (3.3,5.0): P('Small_Hedge_01',x,15.35,.03,0,.66)
P('Benchseat_01',6.9,15.75,.03,0,.8)
for x,z,sc in ((.9,15.6,1.25),(13.5,15.6,1.35),(.85,18.8,1.45),(13.5,18.7,1.2)): P('Tree_Round_01',x,z,.03,random.randint(0,360),sc)
P('Plant_07',7.3,18.5,.03,0,.85); P('Plant_07',9.75,18.7,.03,0,.85); P('Plant_05',11.9,18.8,.03,0,1.0)
pond=cyl(3.9,-18.35,.04,1,.05,mat('water','#58b7dc'),'Z',28,0); pond.scale=(1.35,.85,1)
for k in range(24):
    a=2*math.pi*k/24; bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=random.uniform(.13,.2),location=(3.9+1.42*math.cos(a),-18.35+.92*math.sin(a),.06)); bpy.context.object.scale=(1,1,.7); bpy.context.object.data.materials.append(mat('rocks','#a3a7ad'))
for x,z,r in ((3.4,18.1,.17),(4.3,18.6,.21),(4.5,18.05,.13)): cyl(x,-z,.075,r,.02,leaf,'Z',10,0)
ball(4.32,-18.6,.12,.07,mat('lotus','#f3a4c4'))
FL=[mat('f%d'%k,c) for k,c in enumerate(('#e8412f','#ffb81c','#f59ab5','#8a55e0','#ffffff','#ff7a2f'))]
def flower(x,z,m):
    h=random.uniform(.22,.38); box(x,-z,.03,.025,.025,h,leaf); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.075,location=(x,-z,h+.05)); bpy.context.object.scale=(1,1,.7); bpy.context.object.data.materials.append(m)
for cx,cz,w,d_,n in ((3.0,16.05,1.2,.2,14),(5.2,16.05,.9,.2,11),(5.75,18.9,.45,.35,9),(2.0,18.9,.4,.35,8),(12.6,18.2,.4,.3,8)):
    for k in range(n): flower(cx+random.uniform(-w,w),cz+random.uniform(-d_,d_),random.choice(FL))
# coffee station 3: a stand in the garden
[P('Kitchen_Counter_01',X_,15.25,.03) for X_ in (10.4,11.4)]; P('CoffeeMachine_01',9.95,15.75,.98,0,.8); P('Cup_03',10.55,15.85,.98,0,1.5); P('Cup_03',10.75,15.7,.98,0,1.5); P('Coffee_Tray_01_Full',11.1,15.8,.98)
for x in (9.32,11.42):
    for z in (15.28,16.2): bx(x,z,x+.06,z+.06,.03,2.05,white)
for k in range(8): bx(9.2+k*.3,15.15,9.5+k*.3,16.5,2.05,2.12,red if k%2 else white); bx(9.2+k*.3,16.5,9.5+k*.3,16.54,1.85,2.12,red if k%2 else white)
bx(9.75,16.3,11.05,16.36,2.14,2.56,mat('sgn','#2f5d50'),.01); words('COFFEE',10.4,16.375,2.35,.27,cream)
games(); places(); SEG[0]=4
# lamps for the night: the places are shared with office3d/index.js, which lights them
import json
LIT=json.load(open(os.path.join(HERE,'../../../office3d/lights.json')))
def tint(e,m):
    for o in kids(e): o.data.materials.clear(); o.data.materials.append(m)
for x,z,r_,sc in LIT['posts']: tint(P('LampPost_01',x,z,.03,r_,sc),mat('post','#8d97ab',.5))
dl_=LIT['desk']
for id,(x,z,c) in ROOM.items():
    P('DeskLamp_05',x+dl_['at'][0],z+dl_['at'][1],F+.75,dl_['turn'],dl_['scale'])
# island
random.seed(4)
def rock(r0,h0,r1,h1,m,j=0,n=28,area=(0,Z3,IW,D)):
    ax,az,bx_,bz_=area; hw,hd,mx,mz=(bx_-ax)/2+.7,(bz_-az)/2+.65,(ax+bx_)/2,(az+bz_)/2
    vs=[];fs=[]
    rings=[(r0,h0),((r0*2+r1)/3,(h0*2+h1)/3),((r0+r1*2)/3,(h0+h1*2)/3),(r1,h1)] if j else [(r0,h0),(r1,h1)]
    for q,(r,h) in enumerate(rings):
        for k in range(n):
            a=2*math.pi*k/n; e=.14 if r>5 else .8; cx,cy=math.cos(a),math.sin(a); f=1+(random.uniform(-j,j) if q else 0)
            vs.append((mx+math.copysign(abs(cx)**e,cx)*r*hw/7.9*f,-mz+math.copysign(abs(cy)**e,cy)*r*hd/7.9*f,h+(random.uniform(-j,j)*1.5 if q else 0)))
        if q: fs+=[((q-1)*n+k,q*n+k,q*n+(k+1)%n,(q-1)*n+(k+1)%n) for k in range(n)]
    fs.append(tuple(range(n))); fs.append(tuple(reversed(range(len(vs)-n,len(vs)))))
    me=bpy.data.meshes.new('r'); me.from_pydata(vs,[],fs); me.materials.append(m); o=bpy.data.objects.new('r',me); S.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
rock(7.9,0,7.9,-.35,mat('grass','#7fb069')); rock(7.8,-.35,7.4,-.9,mat('soil','#8a5f3f')); rock(7.35,-.9,1.7,-5.2,mat('stone','#8b8f99'),.09)
BUMP=(7.95,-16.2,22.25,-7.2); rock(7.9,-.01,7.9,-.36,mat('grass','#7fb069'),area=BUMP); rock(7.8,-.36,7.4,-.91,mat('soil','#8a5f3f'),area=BUMP); rock(7.35,-.91,1.7,-4.2,mat('stone','#8b8f99'),.07,area=BUMP) # the two affiliate offices stand on their own piece
BUMP=(-3.6,2.2,2,10.6); rock(7.9,-.012,7.9,-.36,mat('grass','#7fb069'),area=BUMP); rock(7.8,-.36,7.4,-.92,mat('soil','#8a5f3f'),area=BUMP); rock(7.35,-.92,1.7,-3.6,mat('stone','#8b8f99'),.07,area=BUMP) # and Sachi's office reaches out to the west
bx(-3.6,9.6,0,10.95,0,.045,path_)
for x,z in ((-.4,Z3+.5),(IW+.35,7.4),(-.4,9.9),(IW+.35,23.6)): P('Plant_01',x,z,0,random.randint(0,360),.85)
bpy.context.view_layer.update()
sc_objs=[o for _,v in scrs for o in v]
join('walls',back); [join('screen-'+id,v) for id,v in scrs]
bset=set(back)|set(sc_objs); join('office',[o for o in allm() if o.type=='MESH' and o not in bset]); wipe()
im=[i for i in bpy.data.images if 'Texture_01_A' in i.name]; print('atlas',im[0].size[:]); [i.scale(1024,1024) for i in im]
for o in S.objects: o.data.calc_loop_triangles(); print(o.name,len(o.data.loop_triangles),[m.name for m in o.data.materials])
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_image_format='JPEG',export_jpeg_quality=86,export_apply=True,export_animations=False,export_cameras=False,export_lights=False)
