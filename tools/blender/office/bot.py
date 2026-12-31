import sys,bpy,math; from lib import *
SK={'sachi':'#f2b632','nofie':'#4b86dc','cloud':'#8f5fd6','bruno':'#ee7343','oreo':'#e8629b','tofu':'#35a56c','bitong':'#17b3b8','casper':'#2f9df4','cooper':'#5b57d6','fluppy':'#86dcae','mijo':'#e03a45','bob':'#b4cf3a'}
R=math.radians; ONLY=sys.argv[1:] or list(SK)
def cyl(x,y,z,r,d,m,axis='X',v=48,bev=.02,parent=None,r2=None):
    import bmesh; q=bmesh.new(); bmesh.ops.create_cone(q,cap_ends=True,segments=v,radius1=r,radius2=r if r2 is None else r2,depth=d); me=bpy.data.meshes.new('c'); q.to_mesh(me); q.free()
    o=bpy.data.objects.new('c',me); bpy.context.scene.collection.objects.link(o); o.location=(x,y,z)
    o.rotation_euler={'X':(0,R(90),0),'Y':(R(90),0,0),'Z':(0,0,0)}[axis]; o.data.materials.append(m); o.parent=parent
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def ball(x,y,z,r,m,p=None):
    import bmesh; q=bmesh.new(); bmesh.ops.create_uvsphere(q,u_segments=32,v_segments=16,radius=r); me=bpy.data.meshes.new('u'); q.to_mesh(me); q.free(); me.materials.append(m); [setattr(f,'use_smooth',True) for f in me.polygons]
    o=bpy.data.objects.new('u',me); bpy.context.scene.collection.objects.link(o); o.location=(x,y,z); o.parent=p; return o
MOOD={'calm':['.###.','#####','#####','.###.'],'happy':['..#..','.###.','##.##','#...#'],'busy':['##...','####.','#####','.###.'],'shut':['.....','.....','#####','.....']}
def build(id):
    s=reset(280,280,40); s.world.node_tree.nodes['Background'].inputs[1].default_value=.7
    skin=mat('skin',SK[id],.45); blk=mat('blk','#15171b',.35); vis=mat('vis','#0b0c0f',.12); wh=mat('wh','#f4f4f4',.4); gr=mat('gr','#6b7078',.3); led=mat('led','#6cff3a',.5,2.2)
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
    if id=='bitong': # headphones
        pts=[(.6*math.cos(R(a)),T-.36+.52*math.sin(R(a))) for a in range(0,181,15)]
        for (x0,z0),(x1,z1) in zip(pts,pts[1:]): box((x0+x1)/2,0,(z0+z1)/2-.035,math.hypot(x1-x0,z1-z0)+.03,.13,.07,wh,.01,rot=(0,-math.atan2(z1-z0,x1-x0),0),parent=root)
        for s_ in (-1,1): cyl(s_*.6,0,T-.4,.19,.14,wh,'X',parent=root); cyl(s_*.68,0,T-.4,.12,.03,blk,'X',parent=root)
    if id=='casper': # a screen with a play button, and film holes
        box(0,0,T-.01,.62,.1,.42,blk,.04,parent=root); [box(x_,-.055,T+z_,.05,.012,.05,wh,.004,parent=root) for x_ in (-.255,.255) for z_ in (.05,.17,.29)]
        o=cyl(-.02,-.06,T+.2,.15,.03,wh,'Y',3,0,parent=root); o.rotation_euler=(R(90),R(90),0)
    if id=='cooper': # a shield with a check mark
        import bmesh; pr=[(0,.5),(.24,.42),(.24,.2),(.17,.06),(0,-.04),(-.17,.06),(-.24,.2),(-.24,.42)]
        for k_,(q_,m_,d_) in enumerate(((1,wh,.12),(.76,skin,.15))):
            me=bpy.data.meshes.new('sh'); n_=8; me.from_pydata([(x*q_,y,T+.03+.23+(z-.23)*q_) for y in (-d_/2,d_/2) for x,z in pr],[],[tuple(range(n_-1,-1,-1)),tuple(range(n_,2*n_))]+[(k,(k+1)%n_,(k+1)%n_+n_,k+n_) for k in range(n_)]); me.materials.append(m_); bm_=bmesh.new(); bm_.from_mesh(me); bmesh.ops.recalc_face_normals(bm_,faces=bm_.faces); bm_.to_mesh(me); bm_.free(); o=bpy.data.objects.new('sh',me); s.collection.objects.link(o); o.parent=root
        box(-.06,-.085,T+.16,.13,.02,.045,wh,.004,rot=(0,R(45),0),parent=root); box(.045,-.085,T+.2,.24,.02,.045,wh,.004,rot=(0,R(-52),0),parent=root)
    if id=='fluppy': # a pie chart with one slice pulled out
        import bmesh
        for a0,a1,m_,dx,dz in ((90,330,wh,0,0),(330,390,mat('pie','#ffb81c',.5),.03,0),(30,90,mat('pie2','#ff6f91',.5),.045,.06)):
            arc=[(.27*math.cos(R(a)),.27*math.sin(R(a))) for a in range(a0,a1+1,15)]; pr=[(0,0)]+arc; n_=len(pr); me=bpy.data.meshes.new('pie'); me.from_pydata([(x+dx,y,T+.26+z+dz) for y in (-.06,.06) for x,z in pr],[],[tuple(range(n_-1,-1,-1)),tuple(range(n_,2*n_))]+[(k,(k+1)%n_,(k+1)%n_+n_,k+n_) for k in range(n_)]); me.materials.append(m_); bm_=bmesh.new(); bm_.from_mesh(me); bmesh.ops.recalc_face_normals(bm_,faces=bm_.faces); bm_.to_mesh(me); bm_.free(); o=bpy.data.objects.new('pie',me); s.collection.objects.link(o); o.parent=root
        box(0,0,T-.03,.3,.16,.06,blk,.015,parent=root)
    if id=='mijo': # a shopping bag
        box(0,0,T-.01,.44,.2,.36,wh,.02,parent=root); box(0,-.104,T+.05,.2,.012,.2,skin,.03,parent=root); box(0,0,T+.27,.45,.21,.05,blk,.01,parent=root)
        for y_ in (-.06,.06): [box(x_,y_,T+z_,w_,.025,h_,blk,.005,parent=root) for x_,z_,w_,h_ in ((-.1,.34,.03,.16),(.1,.34,.03,.16),(0,.48,.23,.03))]
    if id=='bob': # two links of a chain
        for k_,(x_,m_) in enumerate(((-.14,wh),(.14,blk))):
            g=bpy.data.objects.new('g',None); s.collection.objects.link(g); g.parent=root; g.location=(x_,0,T+.2); g.rotation_euler=(R(18 if k_ else -18),R(-25),0)
            for a,b_,c_,d_ in ((0,.12,.42,.075),(0,-.12,.42,.075),(-.18,0,.075,.3),(.18,0,.075,.3)): box(a,0,b_-d_/2,c_,.085,d_,m_,.03,parent=g)
        cyl(0,0,T-.02,.14,.06,blk,'Z',parent=root)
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
