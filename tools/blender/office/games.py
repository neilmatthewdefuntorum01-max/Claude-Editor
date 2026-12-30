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
    bx(0,19.6,W,D,0,.04,mat('deck','#3a3554')); [bx(k*1.2,19.6,k*1.2+.03,D,.04,.043,mat('deckl','#4d4770')) for k in range(1,12)]
    bx(.15,D-.2,W-.15,D-.15,.04,.08,cyan); bx(.15,19.7,8.2,19.75,.04,.08,pink); bx(9.2,19.7,W-.15,19.75,.04,.08,cyan)
    for k in range(3): bx(8.38,17.75+k*.62,9.02,18.2+k*.62,.03,F_+.02,mat('step','#cfc8bb'),.04)
    # PlayStation corner
    tx,tz=GAME['tv']; bx(tx-1.6,tz-.2,tx+1.6,tz+2.75,.04,F_+.01,mat('rug','#3d5da8')); bx(tx-1.45,tz-.05,tx+1.45,tz+2.6,F_+.01,F_+.018,mat('rug2','#5478c8'))
    bx(tx-1.25,tz-.25,tx+1.25,tz+.25,.04,.52,mat('stand','#c99e6c'),.02); [bx(tx-1.2+k*.82,tz+.25,tx-.44+k*.82,tz+.265,.1,.46,mat('standd','#a97f52')) for k in range(3)]
    bx(tx-.12,tz-.06,tx+.12,tz+.06,.52,.74,blk); bx(tx-1.0,tz-.04,tx+1.0,tz+.03,.72,1.88,blk,.02)
    cx=tx+1.12; [bx(cx+s*.075-.018,tz-.17,cx+s*.075+.018,tz+.17,.55,1.0,wh,.012) for s in (-1,1)]; bx(cx-.055,tz-.15,cx+.055,tz+.15,.55,.95,blk,.01); [bx(cx+s*.052-.006,tz+.15,cx+s*.052+.006,tz+.175,.6,.92,cyan) for s in (-1,1)]
    P('Chair_BeanBag_01',tx-1.75,tz+1.9,F_,70,.85); P('Chair_BeanBag_02',tx+1.8,tz+2.1,F_,-60,.85)
    # Arcade
    for k,(x,z) in enumerate(GAME['arcade']):
        c=('#e8412f','#2456e6','#8f5fd6')[k]; side=mat('arc%d'%k,c,.5); q=lambda pts: [(f,h+.04) for f,h in pts]
        body=q([(0,0),(.6,0),(.6,.74),(.78,.84),(.78,.92),(.42,1.0),(.3,1.52),(.52,1.62),(.52,1.88),(0,1.88)]); edge=q([(0,0),(.64,0),(.64,.74),(.84,.84),(.84,.97),(.5,1.05),(.4,1.52),(.58,1.62),(.58,1.94),(0,1.94)])
        prism(body,x-.36,x+.36,z,blk); prism(edge,x-.42,x-.36,z,side); prism(edge,x+.36,x+.42,z,side)
        bx(x-.33,z+.52,x+.33,z+.535,1.69,1.9,(pink,cyan,pink)[k]); words(('RACE','ALIEN','PUNCH')[k],x,z+.542,1.795,.17,blk)
        cyl(x-.17,-(z+.66),1.04,.012,.14,wh,'Z',6,0); ball(x-.17,-(z+.66),1.13,.04,mat('btnr','#e8412f',.4),None); [cyl(x+.05+b_*.1,-(z+.66),.98,.035,.05,m_,'Z',10,0) for b_,m_ in enumerate((mat('btny','#ffcf3f',.5),mat('btnb','#4b86dc',.4),mat('btnr','#e8412f',.4)))]
        bx(x-.13,z+.6,x+.13,z+.615,.3,.55,mat('coin','#6b7078',.3)); bx(x-.05,z+.615,x+.05,z+.622,.42,.46,(cyan,pink,cyan)[k])
    a0,a1=GAME['arcade'][0][0]-.75,GAME['arcade'][-1][0]+.75; zs=GAME['arcade'][0][1]-.12
    for x in (a0,a1): bx(x-.04,zs-.04,x+.04,zs+.04,.03,2.95,blk)
    bx(a0-.1,zs-.03,a1+.1,zs+.03,2.35,2.97,blk,.02); words('GAME ZONE',(a0+a1)/2,zs+.045,2.66,.46,pink); [bx(a0,zs+.03,a1,zs+.05,h,h+.03,cyan) for h in (2.4,2.9)]
    # RC track
    T=GAME['track']; X,Z,A,B_,HW=T['x'],T['z'],T['a'],T['b'],T['half']
    def ring(a0,b0,a1,b1,h,ms,n=48):
        for j,m in enumerate(ms):
            vs=[];fs=[]
            for k in range(n):
                if k%len(ms)!=j: continue
                i0=len(vs)
                for t in (k,k+1):
                    u=2*math.pi*t/n; vs+=[(X+a*math.cos(u),-(Z+b*math.sin(u)),y) for a,b,y in ((a0,b0,.04),(a0,b0,h),(a1,b1,h),(a1,b1,.04))]
                fs+=[(i0+1,i0+5,i0+6,i0+2),(i0,i0+4,i0+5,i0+1),(i0+2,i0+6,i0+7,i0+3)]
            me=bpy.data.meshes.new('ring'); me.from_pydata(vs,[],fs); me.materials.append(m); o=bpy.data.objects.new('ring',me); S.collection.objects.link(o)
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.001); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
            if o.data.polygons[0].normal.z<0: o.data.flip_normals()
    redk=mat('kerbr','#e8412f'); whk=mat('kerbw','#f4f4f4')
    ring(A-HW,B_-HW,A+HW,B_+HW,.055,[mat('road','#24262c')]); ring(A+HW,B_+HW,A+HW+.09,B_+HW+.09,.13,[redk,whk]); ring(A-HW-.08,B_-HW-.08,A-HW,B_-HW,.11,[redk,whk]); ring(.01,.01,A-HW-.08,B_-HW-.08,.07,[mat('infield','#5fae57')])
    ring(A-.012,B_-.012,A+.012,B_+.012,.06,[whk,mat('road','#24262c')])
    r=T['ramp']; prism([(0,.05),(2*HW-.12,.05),(2*HW-.12,.051),(0,.051)],X,X+.01,Z-B_-HW+.06,whk)
    for s in (-1,1): # the ramp: up one side, down the other, at the back of the oval
        vs=[(X+s*.05,-(Z-B_-HW+.05),.055+r*.6),(X+s*.05,-(Z-B_+HW-.05),.055+r*.6),(X+s*.75,-(Z-B_+HW-.05),.055),(X+s*.75,-(Z-B_-HW+.05),.055),(X+s*.05,-(Z-B_-HW+.05),.05),(X+s*.05,-(Z-B_+HW-.05),.05)]
        me=bpy.data.meshes.new('ramp'); me.from_pydata(vs,[],[(0,1,2,3),(4,5,1,0),(1,5,2),(0,3,4),(4,3,2,5)]); me.materials.append(mat('ramp','#ffb81c')); o=bpy.data.objects.new('ramp',me); S.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    for i_ in range(2):
        for j_ in range(6): bx(X+i_*.09,Z+B_-HW+.03+j_*.145,X+.09+i_*.09,Z+B_-HW+.175+j_*.145,.055,.06,whk if (i_+j_)%2 else blk)
    for x,z in ((X-A-HW-.2,Z-B_-HW),(X+A+HW+.05,Z-B_-HW),(X+A+HW+.05,Z+B_+HW)):
        for h in range(3): cyl(x,-z,.12+h*.13,.15,.13,mat('tire2','#1c1d20',.8),'Z',14,.02)
    words('RC RACE',X,Z,.075,.3,whk,0,0)
