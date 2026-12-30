import sys,bpy,math; from lib import *
SK={'sachi':'#f2b632','nofie':'#4b86dc','cloud':'#8f5fd6','bruno':'#ee7343','oreo':'#e8629b','tofu':'#35a56c'}
R=math.radians; ONLY=sys.argv[1:] or list(SK)
def cyl(x,y,z,r,d,m,axis='X',v=48,bev=.02,parent=None,r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=v,radius=r,depth=d,location=(x,y,z))
    else: bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r2,depth=d,location=(x,y,z))
    o=bpy.context.object
    o.rotation_euler={'X':(0,R(90),0),'Y':(R(90),0,0),'Z':(0,0,0)}[axis]; o.data.materials.append(m); o.parent=parent
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def ball(x,y,z,r,m,p=None): bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(x,y,z),segments=32,ring_count=16); o=bpy.context.object; o.data.materials.append(m); o.parent=p; bpy.ops.object.shade_smooth(); return o
MOOD={'calm':['.###.','#####','#####','.###.'],'happy':['..#..','.###.','##.##','#...#'],'busy':['##...','####.','#####','.###.'],'shut':['.....','.....','#####','.....']}
def build(id):
    s=reset(280,280,40); s.world.node_tree.nodes['Background'].inputs[1].default_value=.7
    skin=mat('skin',SK[id],.45); blk=mat('blk','#15171b',.35); vis=mat('vis','#0b0c0f',.12); wh=mat('wh','#f4f4f4',.4); gr=mat('gr','#6b7078',.3); led=mat('led','#6cff3a',.5,2.2); tire=mat('tire','#1c1d20',.8)
    root=bpy.data.objects.new('root',None); s.collection.objects.link(root)
    b=box(0,0,.34,1.12,.86,.98,skin,.13,parent=root)
    for v in b.data.vertices:
        if v.co.z>0: v.co.x*=.88; v.co.y*=.8
    box(0,0,.27,1.0,.76,.14,blk,.05,parent=root)
    face=bpy.data.objects.new('face',None); s.collection.objects.link(face); face.parent=root; face.location=(0,-.405,.86); face.rotation_euler=(R(-5),0,0)
    box(0,0,-.28,.86,.07,.62,vis,.07,parent=face)
    eyes={}
    for n,rows in MOOD.items():
        eyes[n]=[box(sx+(i-2)*.052*(1 if not(n=='busy' and sx>0) else -1),-.042,.17-y*.052-.022,.044,.02,.044,led,.006,parent=face) for sx in (-.2,.2) for y,r in enumerate(rows) for i,c in enumerate(r) if c=='#']
    for x in (-.2,.2): cyl(x,-.045,-.15,.075,.05,gr,'Y',parent=face); cyl(x,-.07,-.15,.045,.03,vis,'Y',parent=face); ball(x-.015,-.09,-.135,.012,wh,face)
    for z in (.44,.5): box(0,-.43,z-.02,.3,.02,.025,blk,.008,parent=root)
    for x in (-.6,.6):
        for y in (-.3,.3):
            cyl(x,y,.25,.25,.2,tire,'X',bev=.04,parent=root); cyl(x*1.16,y,.25,.14,.05,skin,'X',parent=root); cyl(x*1.2,y,.25,.05,.05,wh,'X',parent=root)
    T=1.32
    if id=='sachi':
        cyl(0,0,T+.07,.24,.14,wh,'Z',parent=root)
        for k in range(6): a=R(60*k-90); x,y=.2*math.cos(a),.2*math.sin(a); cyl(x,y,T+.21,.085,.2,wh,'Z',12,0,parent=root,r2=.012); ball(x,y,T+.32,.035,skin,root)
    if id=='nofie':
        m=bpy.data.objects.new('m',None); s.collection.objects.link(m); m.parent=root; m.location=(.04,0,T+.3); m.rotation_euler=(0,R(38),0)
        cyl(0,0,0,.2,.07,wh,'Y',parent=m); cyl(0,0,0,.145,.09,mat('lens','#a9d3ff',.15),'Y',parent=m); cyl(0,0,-.3,.04,.24,blk,'Z',parent=m)
    if id=='cloud':
        p=bpy.data.objects.new('p',None); s.collection.objects.link(p); p.parent=root; p.location=(.02,0,T-.03); p.rotation_euler=(0,R(28),0)
        cyl(0,0,.2,.06,.32,mat('yel','#ffcf3f',.5),'Z',6,.004,parent=p); cyl(0,0,.05,.062,.06,mat('pk','#f59ab5',.6),'Z',parent=p); cyl(0,0,.42,.06,.12,mat('wd','#efd1a4',.7),'Z',6,0,parent=p,r2=.018); cyl(0,0,.49,.02,.05,blk,'Z',6,0,parent=p,r2=.002)
    if id=='bruno':
        box(0,0,T-.01,.46,.1,.26,wh,.015,parent=root); box(0,-.052,T+.16,.46,.02,.03,blk,.003,parent=root); a=box(0,0,T+.27,.48,.1,.08,blk,.01,rot=(0,R(-14),0),parent=root); [box((k-1)*.15,-.055,-.03,.05,.012,.06,wh,0,rot=(0,R(20),0),parent=a) for k in range(3)]
    if id=='oreo':
        box(0,0,T-.01,.52,.08,.4,wh,.02,parent=root); box(0,-.035,T+.03,.44,.02,.32,mat('sky','#8fd0f5'),0,parent=root)
        for x,h in ((-.09,.2),(.09,.14)): o=cyl(x,-.05,T+.03+h/2,.13,h,mat('hill','#3f9c62',.6),'Z',4,0,parent=root,r2=.004); o.scale=(1,.12,1); o.rotation_euler=(0,0,R(0))
        ball(.12,-.045,T+.27,.04,mat('sunny','#ffd23f',.5),root)
    if id=='tofu':
        box(0,0,T-.02,.56,.2,.05,blk,.015,parent=root)
        for k,h in enumerate((.14,.25,.38)): box((k-1)*.17,0,T+.02,.12,.12,h,wh,.015,parent=root)
    root.rotation_euler=(0,0,R(24))
    cam(0,0,.78,2.1,28)
    for n in MOOD:
        for k,v in eyes.items():
            for o in v: o.hide_render=k!=n
        shot('bot-%s-%s.png'%(id,n))
def parts():
    s=reset(200,200,40); blk=mat('blk','#15171b',.35); wh=mat('wh','#f4f4f4',.4); gr=mat('gr','#6b7078',.3)
    A=[cyl(0,0,-.17,.05,.34,gr,'Z'),ball(0,0,0,.075,blk),ball(0,0,-.36,.085,wh)]
    P=[cyl(0,0,-.44,.035,.2,blk,'Z'),box(0,0,-.95,.38,.05,.46,mat('pad','#ff7a2f',.4),.1)]
    C=[cyl(0,0,.02,.1,.26,wh,'Z',r2=.13),cyl(0,0,.02,.118,.1,mat('slv','#8a5a34',.7),'Z',r2=.126),cyl(0,0,.16,.135,.03,blk,'Z')]
    cam(0,0,0,2.1,6)
    for n,g in (('arm',A),('paddle',P),('cup',C)):
        for o in A+P+C: o.hide_render=o not in g
        shot('bot-%s.png'%n)
for i in ONLY: build(i) if i in SK else parts()
if not sys.argv[1:]: parts()
