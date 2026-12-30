# Fits "Race Track" by ReliefRain (CC BY 4.0) to the RC corner: python race-track.py in.glb docs/art/race-track.glb (Python with numpy and Pillow)
# In metres around the middle of the track, x along the straights, y up. The road is widened inward so that two cars fit, and everything is a little taller so it reads from above.
import io,json,struct,sys
import numpy as np
from PIL import Image
S=.0264; UP=1.55; WIDE=1.62; OUT=87.0; HALF=99.4; LOW=.05 # model units: the road's outer radius and half of a straight
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); raw=b[28+n:]
view=lambda i:raw[j['bufferViews'][i].get('byteOffset',0):][:j['bufferViews'][i]['byteLength']]
def read(i):
    a=j['accessors'][i]; w={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; t={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); z=np.dtype(t).itemsize*w; s=v.get('byteStride',z)
    return np.frombuffer(b''.join(raw[o+k*s:o+k*s+z] for k in range(a['count'])),t).reshape(-1,w)
blob=b''; views=[]; acc=[]
def put(x,target=None,**k):
    global blob
    blob+=b'\0'*(-len(blob)%4); views.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(x),**({'target':target} if target else {})}); blob+=x; return len(views)-1
def arr(v,ct,ty,target,**k): acc.append({'bufferView':put(v.tobytes(),target),'componentType':ct,'count':len(v),'type':ty,**k}); return len(acc)-1
low=min(read(p['attributes']['POSITION'])[:,2].min() for m in j['meshes'] for p in m['primitives']); prims=[]
for m in j['meshes']:
    for p in m['primitives']:
        v=read(p['attributes']['POSITION']).astype('f8'); name=j['materials'][p['material']]['name']
        x,y,z=v[:,1].copy()-.19,v[:,0].copy()+.11,v[:,2].copy()
        if name in ('4K_Wet_road_02','yellow'): # the road and its yellow edge
            mid=np.clip(x,-HALF,HALF); dx,dy=x-mid,y; d=np.hypot(dx,dy); e=np.where(d<OUT,OUT-(OUT-d)*WIDE,d)/np.maximum(d,1e-6); x,y=mid+dx*e,dy*e
        q=np.stack([x*S,(z-low)*S*UP+LOW,y*S],1).astype('<f4') # model x,y swapped with z up is a mirror twice over: the faces keep their side
        if name=='4K_Wet_road_02': r=np.hypot(np.maximum(np.abs(q[:,0])-HALF*S,0),q[:,2]); print('road: radius %.3f to %.3f, height %.3f to %.3f, inner %.3f outer %.3f'%(r.min(),r.max(),q[:,1].min(),q[:,1].max(),q[r<r.min()+.03,1].max(),q[r>r.max()-.03,1].max()))
        f=read(p['indices']).astype('<u4').ravel(); t=q[f].reshape(-1,3,3); fn=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); nv=np.zeros_like(q); [np.add.at(nv,f.reshape(-1,3)[:,k],fn) for k in range(3)]; nv/=np.maximum(np.linalg.norm(nv,axis=1,keepdims=True),1e-9)
        a={'POSITION':arr(q,5126,'VEC3',34962,min=q.min(0).tolist(),max=q.max(0).tolist()),'NORMAL':arr(nv.astype('<f4'),5126,'VEC3',34962)}
        if 'baseColorTexture' in j['materials'][p['material']].get('pbrMetallicRoughness',{}): a['TEXCOORD_0']=arr(read(p['attributes']['TEXCOORD_0']).astype('<f4'),5126,'VEC2',34962)
        prims.append({'attributes':a,'indices':arr(f.astype('<u2') if len(q)<65536 else f,5123 if len(q)<65536 else 5125,'SCALAR',34963),'material':p['material']}); print(name,len(f)//3,q.min(0).round(3),q.max(0).round(3))
images=[]; tex=[]; mats=[]
for m in j['materials']:
    c=m.get('pbrMetallicRoughness',{}); e={'name':m['name'],'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.75,'baseColorFactor':c.get('baseColorFactor',[1,1,1,1])}}
    if 'baseColorTexture' in c:
        im=Image.open(io.BytesIO(view(j['images'][j['textures'][c['baseColorTexture']['index']]['source']]['bufferView']))).convert('RGB'); im=im.resize((512,512) if im.width==im.height else (512,128),Image.LANCZOS); o=io.BytesIO(); im.save(o,'JPEG',quality=82)
        images.append({'bufferView':put(o.getvalue()),'mimeType':'image/jpeg'}); tex.append({'source':len(images)-1,'sampler':0}); e['pbrMetallicRoughness']['baseColorTexture']={'index':len(tex)-1}
    if m['name']=='Emission': e['emissiveFactor']=[1,.93,.75]
    mats.append(e)
g={'asset':j['asset'],'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':'race-track'}],'meshes':[{'primitives':prims}],'materials':mats,'textures':tex,'images':images,'samplers':[{'wrapS':10497,'wrapT':10497,'magFilter':9729,'minFilter':9987}],'accessors':acc,'bufferViews':views}
blob+=b'\0'*(-len(blob)%4); g['buffers']=[{'byteLength':len(blob)}]; h=json.dumps(g,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
open(sys.argv[2],'wb').write(struct.pack('<4sII',b'glTF',2,28+len(h)+len(blob))+struct.pack('<I4s',len(h),b'JSON')+h+struct.pack('<I4s',len(blob),b'BIN\0')+blob); print(28+len(h)+len(blob),'bytes')
