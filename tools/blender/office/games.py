# The game zone: PlayStation corner, three arcade cabinets and an RC car track. Run by office3d.py, which shares its helpers.
import json
GAME=json.load(open(os.path.join(HERE,'../../../office3d/games.json')))
def neon(n,c): return mat(n,c,.4,1.6)
def prism(pts,x0,x1,z,m):
    """A side profile (metres forward, metres up) pulled along x."""
    n=len(pts); vs=[(x,-(z+f),h) for x in (x0,x1) for f,h in pts]; me=bpy.data.meshes.new('p')
    me.from_pydata(vs,[],[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(k,k+n,(k+1)%n+n,(k+1)%n) for k in range(n)]); me.materials.append(m); o=bpy.data.objects.new('p',me); S.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
def toys():
    """What the workers hold, and the car. Robot space: z up, the front is -y."""
    blk=mat('blk','#15171b',.35); wh=mat('wh','#f4f4f4',.4); gr=mat('gr','#6b7078',.3); red=mat('btnr','#e8412f',.4); blu=mat('btnb','#4b86dc',.4); tire=mat('tire','#1c1d20',.8); skin=bpy.data.materials['skin']
    hands=lambda y: [o for x in (-.27,.27) for o in (box(x*1.25,y+.17,-.05,.09,.36,.09,gr,.03),ball(x,y,0,.085,blk,None))]
    pad=hands(0)+[box(0,-.02,-.04,.46,.2,.09,wh,.04),box(-.21,.06,-.07,.12,.22,.1,wh,.04),box(.21,.06,-.07,.12,.22,.1,wh,.04),box(0,-.03,.045,.16,.1,.015,blk,.005),cyl(-.14,-.02,.06,.035,.05,blk,'Z',10,0),cyl(.14,-.02,.06,.035,.05,blk,'Z',10,0),cyl(.2,.05,.055,.02,.03,red,'Z',8,0),cyl(.2,-.06,.055,.02,.03,blu,'Z',8,0)]
    bpy.context.view_layer.update(); join('pad',pad); wipe()
    rem=hands(0)+[box(0,0,-.08,.42,.16,.2,blk,.03),cyl(-.11,-.085,.03,.045,.04,gr,'Y',10,0),cyl(.11,-.085,.03,.045,.04,gr,'Y',10,0),cyl(.15,.03,.34,.012,.46,wh,'Z',6,0),ball(.15,.03,.58,.03,red,None)]
    bpy.context.view_layer.update(); join('remote',rem); wipe()
    car=[box(0,0,.1,.3,.62,.1,skin,.03),box(0,.03,.19,.24,.28,.11,blk,.04),box(0,.03,.27,.2,.2,.03,skin,.01),box(0,-.27,.17,.24,.12,.03,wh,.01),box(0,.3,.24,.32,.07,.025,blk,.005),cyl(-.1,.29,.22,.012,.1,blk,'Z',6,0),cyl(.1,.29,.22,.012,.1,blk,'Z',6,0),cyl(.08,.14,.36,.006,.22,wh,'Z',5,0)]
    car+=[cyl(x,y,.1,.1,.09,tire,'X',14,.01) for x in (-.19,.19) for y in (-.2,.2)]+[cyl(x*1.22,y,.1,.045,.02,wh,'X',10,0) for x in (-.19,.19) for y in (-.2,.2)]
    bpy.context.view_layer.update(); join('rc',car); wipe()
def games():
    F_=.05; blk=mat('blk2','#1b1d22'); wh=mat('wht','#f4f4f4',.4); pink=neon('neonp','#ff3fb4'); cyan=neon('neonb','#2fe0f0')
    Z=GAME['zones']; deck=mat('deck','#3a3554'); dl=mat('deckl','#4d4770')
    # Paths between the areas, with paver joints and a pale kerb
    path=mat('path','#d8c8ac'); jnt=mat('joint','#c2b08f'); kerb=mat('step','#cfc8bb')
    def way(x0,z0,x1,z1):
        bx(x0,z0,x1,z1,0,.045,path)
        if x1-x0>z1-z0: [bx(x0+k*.8,z0,x0+k*.8+.03,z1,.045,.049,jnt) for k in range(1,int((x1-x0)/.8)+1) if x0+k*.8+.03<x1]; bx(x0,(z0+z1)/2-.015,x1,(z0+z1)/2+.015,.045,.049,jnt)
        else: [bx(x0,z0+k*.8,x1,z0+k*.8+.03,.045,.049,jnt) for k in range(1,int((z1-z0)/.8)+1) if z0+k*.8+.03<z1]; bx((x0+x1)/2-.015,z0,(x0+x1)/2+.015,z1,.045,.049,jnt)
    way(0,19.6,W,21.2); way(6.45,21.2,7.95,27.7); way(0,27.7,W,29.3); way(0,29.3,2.0,34.0); way(12.4,29.3,W,34.0); way(0,34.0,W,D); way(8.0,17.35,9.4,19.6)
    for a in ((0,16.42,W,16.5),(0,17.35,8.0,17.43),(9.4,17.35,W,17.43)): bx(*a,.03,.07,kerb)
    bx(0,16.5,W,17.35,.0,.04,path)
    for k_,c in (('ps',cyan),('arcade',pink),('rc',cyan)):
        x0,z0,x1,z1=Z[k_]; bx(x0,z0,x1,z1,0,.04,deck); [bx(x0+k*1.3,z0,x0+k*1.3+.03,z1,.04,.043,dl) for k in range(1,int((x1-x0)/1.3)+1) if x0+k*1.3+.03<x1]
        for a in ((x0+.08,z0+.06,x1-.08,z0+.11),(x0+.08,z1-.11,x1-.08,z1-.06)): bx(*a,.04,.08,c)
        for x in (x0+.06,x1-.11):
            if k_=='rc' or (x>x0+1)!=(k_=='ps'): bx(x,z0+.11,x+.05,z1-.11,.04,.08,c)
    # PlayStation lounge
    tx,tz=GAME['tv']; tw,th,ty=GAME['tvSize']
    bx(tx-2.5,tz+.7,tx+2.5,tz+4.9,.04,F_+.01,mat('rug','#3d5da8')); bx(tx-2.3,tz+.9,tx+2.3,tz+4.7,F_+.01,F_+.018,mat('rug2','#5478c8'))
    bx(tx-1.9,tz-.3,tx+1.9,tz+.3,.04,.56,mat('stand','#c99e6c'),.02); [bx(tx-1.84+k*.93,tz+.3,tx-.99+k*.93,tz+.315,.1,.5,mat('standd','#a97f52')) for k in range(4)]
    bx(tx-.2,tz-.06,tx+.2,tz+.04,.56,.8,blk); bx(tx-tw/2-.07,tz-.04,tx+tw/2+.07,tz+.03,ty-th/2-.07,ty+th/2+.07,blk,.02)
    for s_ in (-1,1): # speakers, and the console with its cyan lights
        sx=tx+s_*2.3; bx(sx-.24,tz-.22,sx+.24,tz+.22,.04,1.75,blk,.03); [cyl(sx,-(tz+.225),h,r,.03,mat('cone','#6b7078',.4),'Y',18,0) for h,r in ((.5,.17),(.98,.17),(1.42,.1))]
    cx=tx+1.45; [bx(cx+s*.1-.022,tz-.16,cx+s*.1+.022,tz+.2,.6,1.16,wh,.014) for s in (-1,1)]; bx(cx-.075,tz-.14,cx+.075,tz+.18,.6,1.1,blk,.01); [bx(cx+s*.07-.007,tz+.18,cx+s*.07+.007,tz+.205,.66,1.06,cyan) for s in (-1,1)]
    P('Couch_01',tx,tz+4.35,F_,180,1.0); P('Chair_BeanBag_01',tx-2.35,tz+2.9,F_,60,1.0); P('Chair_BeanBag_02',tx-2.2,tz+4.3,F_,40,1.0); P('Chair_BeanBag_03',tx+2.45,tz+4.5,F_,-50,1.0); P('Plant_04',.45,21.65,F_)
    for x in (.35,6.1): bx(x-.05,21.45,x+.05,21.55,.03,3.3,blk)
    bx(.25,21.46,6.2,21.54,2.82,3.34,blk,.02); words('PLAYSTATION',3.22,21.545,3.08,.46,cyan); [bx(.35,21.54,6.1,21.56,h,h+.03,pink) for h in (2.86,3.27)]
    # Arcade
    AS=GAME['arcadeSize']
    for k,(ax,az) in enumerate(GAME['arcade']):
        old=set(S.objects); x,z=0,0
        c=('#e8412f','#2456e6','#8f5fd6','#2f9e6a')[k]; side=mat('arc%d'%k,c,.5); q=lambda pts: [(f,h+.04) for f,h in pts]
        body=q([(0,0),(.6,0),(.6,.74),(.78,.84),(.78,.92),(.42,1.0),(.3,1.52),(.52,1.62),(.52,1.88),(0,1.88)]); edge=q([(0,0),(.64,0),(.64,.74),(.84,.84),(.84,.97),(.5,1.05),(.4,1.52),(.58,1.62),(.58,1.94),(0,1.94)])
        prism(body,x-.36,x+.36,z,blk); prism(edge,x-.42,x-.36,z,side); prism(edge,x+.36,x+.42,z,side)
        bx(x-.33,z+.52,x+.33,z+.535,1.69,1.9,(pink,cyan)[k%2]); words(('RACE','ALIEN','PUNCH','SPACE')[k],x,z+.542,1.795,.17,blk)
        cyl(x-.17,-(z+.66),1.04,.012,.14,wh,'Z',6,0); ball(x-.17,-(z+.66),1.13,.04,mat('btnr','#e8412f',.4),None); [cyl(x+.05+b_*.1,-(z+.66),.98,.035,.05,m_,'Z',10,0) for b_,m_ in enumerate((mat('btny','#ffcf3f',.5),mat('btnb','#4b86dc',.4),mat('btnr','#e8412f',.4)))]
        bx(x-.13,z+.6,x+.13,z+.615,.3,.55,mat('coin','#6b7078',.3)); bx(x-.05,z+.615,x+.05,z+.622,.42,.46,(cyan,pink)[k%2])
        bpy.context.view_layer.update(); Mx=__import__('mathutils').Matrix
        for o in set(S.objects)-old: o.matrix_world=Mx.Translation((ax,-az,.04))@Mx.Scale(AS,4)@Mx.Translation((0,0,-.04))@o.matrix_world
    zx0,zx1=Z['arcade'][0],Z['arcade'][2]
    for x in (zx0+.3,zx1-.3): bx(x-.05,21.35,x+.05,21.45,.03,3.5,blk)
    bx(zx0+.2,21.36,zx1-.2,21.44,2.95,3.52,blk,.02); words('GAME ZONE',(zx0+zx1)/2,21.445,3.235,.52,pink); [bx(zx0+.3,21.44,zx1-.3,21.46,h,h+.03,cyan) for h in (3.0,3.45)]
    P('TableFootball_01',10.3,26.1,F_,90,1.0); P('VendingMachine_01',13.85,24.9,F_,-90,1.0); P('Chair_BeanBag_04',12.6,26.9,F_,-30,1.0); P('Plant_04',13.9,27.2,F_)
    # RC track: only the ground here; the track itself is docs/art/race-track.glb (tools/models/race-track.py)
    T=GAME['track']; X,Z,L_,R0,R1=T['x'],T['z'],T['half'],T['in'],T['out']; pts=[(X+s*L_+R0*math.sin(s*a*math.pi/32)*1.0,-(Z-R0*math.cos(a*math.pi/32))) for s,rg in ((1,range(33)),(-1,range(32,-1,-1))) for a in rg]
    me=bpy.data.meshes.new('infield'); me.from_pydata([(x,y,.05) for x,y in pts],[],[tuple(range(len(pts)))]); me.materials.append(mat('infield','#5fae57')); o=bpy.data.objects.new('infield',me); S.collection.objects.link(o)
    if o.data.polygons[0].normal.z<0: o.data.flip_normals()
    for x,z in ((2.35,29.65),(12.05,29.65),(2.35,33.65),(12.05,33.65)):
        for h in range(3): cyl(x,-z,.12+h*.15,.19,.15,mat('tire2','#1c1d20',.8),'Z',14,.02)
    P('Benchseat_01',1.0,30.6,.05,90,.8); P('Benchseat_01',1.0,32.7,.05,90,.8); P('Benchseat_01',13.4,31.65,.05,-90,.8)
    ax0,ax1=5.4,9.0 # the sign behind the track
    for x in (ax0,ax1): bx(x-.05,29.18,x+.05,29.28,.03,2.2,blk)
    bx(ax0-.1,29.19,ax1+.1,29.27,1.72,2.24,blk,.02); words('RC RACE',X,29.275,1.98,.42,cyan)
    words('RC RACE',X,Z,.07,.62,wh,0,0)
