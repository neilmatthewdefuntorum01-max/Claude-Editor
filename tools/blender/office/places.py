# The east side: meeting room, cafeteria, rooftop garden, cinema and gym. Run by office3d.py, which shares its helpers.
import json; PL=json.load(open(os.path.join(HERE,'../../../office3d/places.json')))
def gear():
    """What the workers hold in the new places. Robot space: z up, the front is -y."""
    blk=mat('blk','#15171b',.35); wh=mat('wh','#f4f4f4',.4); gr=mat('gr','#6b7078',.3); red=mat('btnr','#e8412f',.4); bun=mat('bun','#e0a458',.7); grn=mat('lett','#6fbf4a',.6); corn=mat('corn','#ffe9a8',.8)
    def done(n,obs): bpy.context.view_layer.update(); join(n,obs); wipe()
    hands=lambda y,x=.27: [o for s in (-1,1) for o in (box(s*x*1.25,y+.17,-.05,.09,.36,.09,gr,.03),ball(s*x,y,0,.085,blk,None))]
    done('snack',[cyl(0,0,0,.15,.07,bun,'Z',12,.02),cyl(0,0,.045,.165,.03,grn,'Z',10,0),cyl(0,0,.075,.15,.04,red,'Z',10,0),ball(0,0,.09,.15,bun,None)])
    done('soda',[cyl(0,0,.1,.075,.24,red,'Z',12,.01),cyl(0,0,.1,.078,.06,wh,'Z',12,0),cyl(0,0,.225,.065,.012,gr,'Z',12,0)])
    done('popcorn',hands(0)+[box(-.12+k*.06,0,-.12,.06,.24,.3,red if k%2 else wh,0) for k in range(5)]+[box(x,y,z-.06,.12,.12,.12,corn,0,(x*9,z,y*9)) for x,y,z in ((-.1,-.06,.2),(0,-.06,.22),(.1,-.05,.2),(-.06,.06,.22),(.06,.06,.21),(0,0,.28))])
    done('barbell',hands(0,.4)+[cyl(0,0,0,.028,2.0,gr,'X',8,0)]+[cyl(s*x,0,0,r,.07,m,'X',16,.01) for s in (-1,1) for x,r,m in ((.8,.3,blk),(.89,.22,red))])
    done('weight',[cyl(0,0,0,.03,.34,gr,'X',8,0)]+[cyl(s*.17,0,0,.12,.12,blk,'X',6,.01) for s in (-1,1)])
    done('glove',[ball(0,0,0,.16,red,None),cyl(0,.15,0,.1,.12,wh,'Y',10,.01)])
    bag=[cyl(0,0,-1.0,.27,1.05,red,'Z',16,.04),cyl(0,0,-.72,.275,.07,blk,'Z',16,0),cyl(0,0,-1.3,.275,.07,blk,'Z',16,0),cyl(0,0,-.24,.015,.48,gr,'Z',6,0)]; done('bag',bag)
def places():
    SEG[0]=1
    import random
    F_=.05; blk=mat('blk2','#1b1d22'); wh=mat('wht','#f4f4f4',.4); pink=neon('neonp','#ff3fb4'); cyan=neon('neonb','#2fe0f0'); lit=mat('lit','#ffd98a',.5,1.1); gr=mat('gr','#6b7078',.3); red=mat('btnr','#e8412f',.4)
    Z=PL['zones']; path=mat('path','#d8c8ac'); jnt=mat('joint','#c2b08f'); A0,A1,E=W,15.8,IW
    # The avenue, and a lane between every two places
    bx(A0,-9.7,A1,D,0,.045,path); [bx(A0,.8*k,A1,.8*k+.03,.045,.049,jnt) for k in range(-12,45)]; bx(15.085,-9.7,15.115,D,.045,.049,jnt)
    lanes=((6.2,7.2),(13.0,14.0),(20.0,21.2),(27.9,29.3))
    for a,b in lanes: bx(A1,a,E,b,0,.045,path); [bx(A1+.8*k,a,A1+.8*k+.03,b,.045,.049,jnt) for k in range(1,19)]
    bx(22.6,0,E,D,0,.044,path)
    def sign(t,x,z,w,c,size=.4,h=2.75):
        for s in (-1,1): bx(x+s*w/2-.05,z-.05,x+s*w/2+.05,z+.05,.03,h,blk)
        bx(x-w/2,z-.05,x+w/2,z+.05,h-.5,h+.06,blk,.02); words(t,x,z+.055,h-.22,size,c)
    def seat(x,z,c,face=1,h=0): # a cinema seat; face 1 looks north
        m=mat('seat'+c,c,.8); bx(x-.5,z-.3,x+.5,z+.3,h+.05,h+.42,m,.06); bx(x-.5,z+.28*face-.09,x+.5,z+.28*face+.09,h+.3,h+1.02,m,.07); [bx(x+s*.58-.08,z-.34,x+s*.58+.08,z+.34,h+.05,h+.66,blk,.04) for s in (-1,1)]
    # --- meeting room
    x0,z0,x1,z1=Z['meet']; wood2=mat('wood','#c99e6c'); bl=mat('meetw','#6f86a8')
    bx(x0,z0,x1,z1,0,F_,wood2); [bx(x0,z0+k*.62,x1,z0+k*.62+.03,F_,F_+.005,mat('gap','#a97f52')) for k in range(1,10)]; bx(x0+.9,z0+1.75,x1-.5,z1-.5,F_+.005,F_+.02,mat('rugm','#33456b'))
    back.append(bx(x0,z0,x1,z0+.12,F_,2.75,bl)); back.append(bx(x0,z0-.02,x1,z0+.14,2.75,2.8,wh)); sx,sz,sw,sh,sy=PL['slides']; back.append(bx(sx-sw/2-.08,z0+.12,sx+sw/2+.08,z0+.16,sy-sh/2-.08,sy+sh/2+.08,blk,.01)); back.extend(cobj(words('MEETING ROOM',x0+1.0,z0+.13,2.45,.2,wh)))
    glass=mat('glass','#cfe8f2',.1,0,.25)
    for a,b in ((x0,x0+2.2),(x1-2.2,x1)): bx(a,z1-.06,b,z1,F_,1.15,glass); bx(a,z1-.08,b,z1+.02,1.15,1.2,wh)
    P('Table_Conference_02',19.2,3.4,F_); P('Phone_Conference_01',19.2,3.4,F_+.75)
    for x in (17.9,19.2,20.5): P('Laptop_01',x,3.78,F_+.75,0,.9); P('Chair_04',x,4.75,F_,180)
    P('Chair_04',16.62,3.4,F_,90); P('Chair_04',21.78,3.4,F_,-90); P('Cup_02',17.6,3.2,F_+.75,0,1.3); P('Cup_02',20.8,3.2,F_+.75,0,1.3); P('Plant_04',22.2,5.75,F_)
    nx,nz=PL['notes']; bx(nx-.68,nz-.04,nx+.68,nz,.75,1.72,wh,.02); [bx(nx+s*.6-.03,nz-.05,nx+s*.6+.03,nz-.01,F_,1.8,gr) for s in (-1,1)]; [bx(nx+s*.6-.03,nz-.25,nx+s*.6+.03,nz+.25,F_,F_+.05,gr) for s in (-1,1)]
    # --- cafeteria
    x0,z0,x1,z1=Z['cafe']; ti=mat('tileA','#efe7da'); tj=mat('tileB','#d9b98c')
    bx(x0,z0,x1,z1,0,F_,ti); n=8
    for i in range(n):
        for j in range(7):
            if (i+j)%2: bx(x0+i*.85,z0+j*.8286,x0+(i+1)*.85,z0+(j+1)*.8286,F_,F_+.004,tj)
    back.append(bx(x0,z0,x1,z0+.12,F_,2.6,mat('cafew','#c9563f'))); back.append(bx(x0,z0-.02,x1,z0+.14,2.6,2.65,wh)); back.extend(cobj(words('CAFETERIA',20.1,z0+.13,2.28,.36,mat('cream','#fff3d6'))))
    for k,x in enumerate((19.3,20.2,21.1)): back.append(bx(x-.38,z0+.12,x+.38,z0+.15,1.42,1.98,blk,.01)); [back.append(bx(x-.28,z0+.15,x+.12-.1*(j%2),z0+.155,1.52+j*.13,1.56+j*.13,(lit,wh,wh)[j])) for j in range(3)]
    # two vending machines
    for k,(x,c) in enumerate(((16.45,'#e8412f'),(17.6,'#2456e6'))):
        m=mat('vend%d'%k,c,.5); bx(x-.5,z0+.15,x+.5,z0+.85,F_,1.95,m,.03); bx(x-.42,z0+.85,x+.2,z0+.86,.65,1.75,lit); [bx(x-.42,z0+.86,x+.2,z0+.9,.62+j*.28,.65+j*.28,gr) for j in range(5)]
        for j in range(4):
            for i in range(4): cyl(x-.34+i*.155,-(z0+.89),.72+j*.28,.045,.14,(red,mat('btny','#ffcf3f',.5),mat('btnb','#4b86dc',.4),mat('leaf','#5c9a3f'))[(i+j+k)%4],'Z',8,0)
        bx(x-.4,z0+.85,x+.2,z0+.87,.2,.45,blk); bx(x+.26,z0+.85,x+.44,z0+.87,.95,1.5,blk); bx(x+.29,z0+.87,x+.41,z0+.875,1.3,1.42,cyan)
    [P('Kitchen_Counter_01',x,z0+.12,F_) for x in (19.4,20.4)]; P('Kitchen_CounterSink_01',21.4,z0+.12,F_); P('Fridge_01',22.05,z0+.5,F_)
    P('FruitBowl_01',18.75,7.9,F_+.95); P('Donut_Box_01',19.3,7.9,F_+.95); P('Cake_01',19.85,7.9,F_+.95); P('CoffeeMachine_Small_01',20.25,7.75,F_+.95,0,.7); [P('Sandwich_01',18.65+k*.3,8.15,F_+.95,20) for k in range(3)]
    for tx,tz,ss in ((17.7,11.3,((-1.18,0,90),(1.18,0,-90))),(20.7,11.15,((0,-1.18,0),(0,1.18,180)))):
        P('Table_Round_02',tx,tz,F_)
        for dx,dz,r in ss: P('Chair_09',tx+dx*1.1,tz+dz*1.1,F_,r,.95); P('Dishes_01',tx+dx*.33,tz+dz*.33,F_+.75,0,.8); P('Sandwich_01',tx+dx*.33,tz+dz*.33,F_+.78,30,.9)
        P('Flowers_01',tx,tz,F_+.75,0,.8)
    P('Plant_04',22.2,12.6,F_); P('Bin_01',18.15,7.8,F_)
    # --- rooftop garden: a deck one storey up, with the city behind it
    x0,z0,x1,z1=Z['roof']; H_=PL['roofUp']; brick=mat('brick','#8a5a49',.9); deck=mat('rdeck','#b98d5d',.8); dl=mat('rdeckl','#94693f',.8); lawn=mat('lawn2','#7dbb5c'); soil=mat('soil','#6b4a32',.9)
    bx(x0,z0,x1,z1,0,H_-.06,brick); bx(x0-.06,z0-.06,x1+.06,z1+.06,H_-.06,H_,mat('step','#cfc8bb')); bx(x0+.1,z0+.1,x1-.1,z1-.1,H_,H_+.03,deck); [bx(x0+.1,z0+k*.4,x1-.1,z0+k*.4+.025,H_+.03,H_+.034,dl) for k in range(1,15)]
    for k in range(5): bx(x0+.45+k*1.08,z1,x0+1.05+k*1.08,z1+.03,.35,.85,lit if k!=2 else mat('win','#35405c',.4)); bx(x0+.4+k*1.08,z1,x0+1.1+k*1.08,z1+.05,.3,.35,wh)
    for z in (14.6,15.4,18.4,19.2): bx(x0-.03,z,x0,z+.5,.35,.85,lit)
    for k in range(6): bx(A1+k*.2,16.2,x0,17.7,k*H_/6,(k+1)*H_/6,mat('step','#cfc8bb'))
    for a in ((A1,14.0,x0,16.1),(A1,17.8,x0,20.0)): bx(*a,0,.05,lawn)
    random.seed(11)
    for z in (14.45,15.4,18.5,19.5): P('Plant_09',16.4,z,.05,0,1.9)
    def rail(a,b,c,d): # glass panels with a pale handrail
        bx(a,b,c,d,H_+.03,H_+.62,glass); w=.03; bx(a-w,b-w,c+w,d+w,H_+.62,H_+.68,wh)
    rail(x0+.05,z0+.05,x1-.05,z0+.08); rail(x1-.08,z0+.05,x1-.05,z1-.05); rail(x0+.05,z1-.08,x1-.05,z1-.05); rail(x0+.05,z0+.05,x0+.08,16.15); rail(x0+.05,17.75,x0+.08,z1-.05)
    U=H_+.03
    def bed(a,b,c,d,n):
        bx(a,b,c,d,U,U+.3,mat('planter','#e9e3d6'),.02); bx(a+.06,b+.06,c-.06,d-.06,U+.3,U+.31,soil)
        for _ in range(n):
            x,z=random.uniform(a+.12,c-.12),random.uniform(b+.12,d-.12); h=random.uniform(.16,.32); box(x,-z,U+.3,.025,.025,h,leaf); cyl(x,-z,U+.33+h,.085,.11,random.choice(FL),'Z',6,0,r2=.03)
    bed(17.3,14.25,20.9,14.8,30); bed(17.3,19.15,20.6,19.7,28); bx(18.5,16.35,19.7,17.55,U,U+.12,mat('planter','#e9e3d6'),.03); bx(18.58,16.43,19.62,17.47,U+.12,U+.14,lawn)
    P('Tree_Round_01',19.1,16.95,U+.1,30,1.05); P('Tree_Round_01',22.05,14.6,U,0,.8); P('Plant_09',22.2,19.6,U,0,1.7)
    for z in (15.75,18.15): P('Benchseat_01',20.75,z,U,90,.85)
    cyl(22.1,-16.95,U+.5,.035,1.0,gr,'Z',8,0); cyl(22.15,-16.95,U+1.08,.085,.5,blk,'X',12,.01) # a telescope for the view
    for x,z in ((17.2,14.2),(22.4,14.2),(17.2,19.8),(22.4,19.8)): bx(x-.035,z-.035,x+.035,z+.035,U,U+2.1,wh)
    bx(x0+.2,z1+.06,x0+2.6,z1+.12,H_+.1,H_+.55,blk,.02); words('ROOFTOP',x0+1.4,z1+.125,H_+.325,.36,pink)
    # the city: towers on their own little rock, past the railing
    random.seed(5); cx0,cx1=31.55,32.8; bx(cx0-.15,13.2,cx1+.15,20.8,-.5,-.25,mat('asph','#2d3040'),.05); rk=mat('stone','#8b8f99')
    for z,r in ((14.8,.95),(17.0,1.1),(19.2,.95)): cyl(32.17,-z,-1.35,r*.25,1.75,rk,'Z',8,0,r2=r)
    tow=[mat('tw%d'%k,c,.7) for k,c in enumerate(('#4a5578','#5c4f7a','#3f6076','#6b5a62'))]
    z=13.35; k=0
    while z<20.4:
        w=random.uniform(.62,.95); d_=random.uniform(.6,1.05); h=random.uniform(1.7,4.4); xx=cx0+random.uniform(0,.3); m=tow[k%4]; bx(xx,z,xx+d_,z+w,-.3,h,m); bx(xx+.1,z+.1,xx+d_-.1,z+w-.1,h,h+.16,blk)
        if h>3.3: cyl(xx+d_/2,-(z+w/2),h+.5,.02,.8,gr,'Z',5,0); ball(xx+d_/2,-(z+w/2),h+.92,.05,pink,None)
        for r in range(int((h-.1)/.34)):
            for q in range(3):
                if random.random()<.62: a=z+.08+q*(w-.16)/3; bx(xx-.012,a+.03,xx,a+(w-.16)/3-.03,.1+r*.34,.29+r*.34,lit)
            for q in range(2):
                if random.random()<.55: a=xx+.08+q*(d_-.16)/2; bx(a+.03,z+w,a+(d_-.16)/2-.03,z+w+.012,.1+r*.34,.29+r*.34,lit)
        z+=w+random.uniform(.06,.2); k+=1
    # --- cinema
    x0,z0,x1,z1=Z['film']; fx,fz,fw,fh,fy=PL['film']; car=mat('carpet','#3b1a26',.95); dk=mat('cine','#1a1720',.9)
    bx(x0,z0,x1,z1,0,F_,car); bx(x0,25.65,x1,z1,F_,F_+.3,mat('carpet2','#4a2130',.95)); bx(x0,25.63,x1,25.66,F_+.24,F_+.3,lit); bx(x0+.35,25.2,x0+1.15,25.65,F_,F_+.15,mat('carpet2','#4a2130',.95))
    back.append(bx(x0,z0,x1,z0+.14,F_,3.7,dk)); back.append(bx(fx-fw/2-.08,z0+.14,fx+fw/2+.08,z0+.2,fy-fh/2-.08,fy+fh/2+.08,blk,.01)); cur=mat('curt','#a3202f',.9)
    for s in (-1,1): [back.append(cyl(fx+s*(fw/2+.2+k*.17),-(z0+.24),1.85,.1,3.5,cur,'Z',8,0)) for k in range(4)]
    back.append(bx(x0,z0+.12,x1,z0+.4,3.42,3.72,cur,.03)); back.append(bx(fx-1.35,z0+.4,fx+1.35,z0+.44,3.4,3.78,blk,.01)); back.extend(cobj(words('CINEMA',fx,z0+.445,3.59,.34,pink)))
    for x in PL['seats']:
        for z,h in PL['rows']: seat(x,z+.12,'#b3283a',1,h)
    bx(21.75,22.2,22.35,22.8,F_,.85,red,.02); bx(21.78,22.23,22.32,22.77,.85,1.5,glass); bx(21.72,22.17,22.38,22.83,1.5,1.66,red,.02); [box(21.9+random.uniform(0,.3),-(22.35+random.uniform(0,.3)),.86+random.uniform(0,.2),.1,.1,.1,mat('corn','#ffe9a8',.8),0,(k,k,0)) for k in range(14)]; words('POP',22.05,22.805,.55,.2,lit)
    for x in (x0+.06,x1-.1): bx(x,z0+.5,x+.04,z1-.1,F_,F_+.05,lit)
    # --- gym
    x0,z0,x1,z1=Z['gym']; mt=mat('matt','#2b2f38',.95); mg=mat('matg','#3a404c',.95)
    bx(x0,z0,x1,z1,0,F_,mt); [bx(x0+i*1.36,z0+j*1.26,x0+(i+1)*1.36-.02,z0+(j+1)*1.26-.02,F_,F_+.004,mg) for i in range(5) for j in range(5) if (i+j)%2]
    back.append(bx(x0,z0,x1,z0+.12,F_,2.3,mat('gymw','#3c4250'))); back.append(bx(x0,z0+.12,x1,z0+.14,2.16,2.2,cyan)); back.append(bx(x0+.25,z0+.12,x1-1.7,z0+.14,.45,1.85,mat('mirror','#9fb6c9',.15))); back.extend(cobj(words('GYM',21.75,z0+.13,1.5,.62,cyan)))
    for x,z in PL['belts']:
        bx(x-.5,z-1.0,x+.5,z+.95,F_,.24,blk,.03); bx(x-.36,z-.85,x+.36,z+.9,.24,.25,mt); [bx(x+s*.43-.05,z-1.0,x+s*.43+.05,z+.95,.24,.28,gr) for s in (-1,1)]
        for s in (-1,1): bx(x+s*.45-.03,z-.98,x+s*.45+.03,z-.9,.24,1.25,gr); bx(x+s*.45-.03,z-.95,x+s*.45+.03,z-.3,1.0,1.05,gr)
        bx(x-.5,z-1.02,x+.5,z-.9,1.12,1.5,blk,.02); bx(x-.36,z-.9,x+.36,z-.89,1.2,1.42,cyan)
    # rack of dumbbells
    bx(19.75,29.75,21.75,30.15,F_,.12,blk); [bx(19.75,29.75+j*.02,21.75,30.15,.42+j*.4,.46+j*.4,gr) for j in range(2)]; [bx(x-.03,29.75,x+.03,30.15,F_,.9,blk) for x in (19.78,21.72)]
    for j in range(2):
        for k in range(6): c=(red,mat('btny','#ffcf3f',.5),mat('btnb','#4b86dc',.4))[k//2]; x=19.98+k*.31; [cyl(x,-(29.87+q*.2),.54+j*.4,.085,.08,c,'Y',6,0) for q in range(2)]; cyl(x,-29.97,.54+j*.4,.025,.24,gr,'Y',5,0)
    # squat stand, bench, ball, bag stand, water
    for s in (-1,1): bx(21.0+s*.62-.04,32.05,21.0+s*.62+.04,32.13,F_,1.75,red); bx(21.0+s*.62-.05,31.8,21.0+s*.62+.05,32.4,F_,.12,blk)
    bx(20.38,32.05,21.62,32.13,1.7,1.78,red)
    P('SwissBall_01',21.6,34.55,F_+.34,0,1.0); bx(20.1,33.9,22.3,35.3,F_,F_+.02,mat('yoga','#3f7fd0',.9)); bx(20.3,34.1,20.42,35.1,F_+.02,F_+.5,mat('fr','#6fbf4a',.8),.05)
    gx,gz=PL['bag']; bx(gx-.5,gz-.75,gx+.5,gz-.55,F_,.14,blk); bx(gx-.05,gz-.7,gx+.05,gz-.6,F_,2.4,blk); bx(gx-.05,gz-.7,gx+.05,gz+.06,2.34,2.44,blk)
    P('WaterCooler_01',22.25,30.6,F_,-90)
