# Packs normals, colours and texture coordinates of a GLB into bytes and shorts (KHR_mesh_quantization): half the download, half the memory. python slim.py in.glb out.glb
import json,struct,sys
import numpy as np
b=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); raw=b[28+n:]
data=[raw[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']] for v in j['bufferViews']]; size={'VEC2':2,'VEC3':3,'VEC4':4}; seen=set()
for m in j['meshes']:
    for p in m['primitives']:
        for k in [k for k in p['attributes'] if k.startswith('COLOR_') and k!='COLOR_0']: del p['attributes'][k]
        for k,i in p['attributes'].items():
            a=j['accessors'][i]
            if i in seen or a['componentType']!=5126 or a.get('byteOffset') or k=='POSITION': continue
            seen.add(i); v=np.frombuffer(data[a['bufferView']],'<f4').reshape(-1,size[a['type']]); fill=np.zeros((len(v),1),'f4')
            if k=='NORMAL': out=np.hstack([np.round(np.clip(v,-1,1)*127),fill]).astype('i1'); t=5120
            elif k=='COLOR_0': out=np.hstack([np.round(np.clip(v[:,:3],0,1)*65535),fill+65535]).astype('<u2'); t=5123; a['type']='VEC4' # linear light: a byte would band the dark colours
            elif k=='TEXCOORD_0' and v.min()>=0 and v.max()<=1: out=np.round(v*65535).astype('<u2'); t=5123
            else: continue
            data[a['bufferView']]=out.tobytes(); a['componentType']=t; a['normalized']=True; a.pop('min',None); a.pop('max',None)
            if k=='NORMAL': j['bufferViews'][a['bufferView']]['byteStride']=4
used={i for m in j['meshes'] for p in m['primitives'] for i in [*p['attributes'].values(),p['indices']]}; used={j['accessors'][i]['bufferView'] for i in used}|{i['bufferView'] for i in j['images']}
blob=b''
for k,(v,d) in enumerate(zip(j['bufferViews'],data)):
    if k not in used: d=d[:4]
    blob+=b'\0'*(-len(blob)%4); v['byteOffset']=len(blob); v['byteLength']=len(d); blob+=d
for k in ('extensionsUsed','extensionsRequired'): j[k]=sorted({*j.get(k,[]),'KHR_mesh_quantization'})
blob+=b'\0'*(-len(blob)%4); j['buffers']=[{'byteLength':len(blob)}]; h=json.dumps(j,separators=(',',':')).encode(); h+=b' '*(-len(h)%4)
open(sys.argv[2],'wb').write(struct.pack('<4sII',b'glTF',2,28+len(h)+len(blob))+struct.pack('<I4s',len(h),b'JSON')+h+struct.pack('<I4s',len(blob),b'BIN\0')+blob); print(len(b),'to',28+len(h)+len(blob))
