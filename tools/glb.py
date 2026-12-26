import json,struct,numpy as np
T={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}
def load(f):
  b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);B=b[28+n:]
  def acc(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];t=T[a['componentType']]
    return np.ndarray((a['count'],k),t,B,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride') or k*t().nbytes,t().nbytes)).copy()
  out=[]
  def W(i,M):
    n=g['nodes'][i]
    if 'matrix' in n:L=np.array(n['matrix']).reshape(4,4).T
    else:
      x,y,z,w=n.get('rotation',[0,0,0,1]);L=np.eye(4);L[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*n.get('scale',[1,1,1]);L[:3,3]=n.get('translation',[0,0,0])
    M=M@L
    if 'mesh' in n:
      for p in g['meshes'][n['mesh']]['primitives']:
        a=p['attributes'];P=acc(a['POSITION'])@M[:3,:3].T+M[:3,3];N=acc(a['NORMAL'])@np.linalg.inv(M[:3,:3]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
        F=acc(p['indices']).reshape(-1,3).astype(np.int64)
        if np.linalg.det(M[:3,:3])<0:F=F[:,::-1]
        out.append(dict(name=n.get('name',''),mat=p.get('material'),P=P,N=N,U=acc(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(P),2)),F=F))
    for c in n.get('children',[]):W(c,M)
  for r in g['scenes'][g.get('scene',0)]['nodes']:W(r,np.eye(4))
  def img(tex):
    v=g['bufferViews'][g['images'][g['textures'][tex]['source']]['bufferView']];o=v.get('byteOffset',0);return B[o:o+v['byteLength']]
  return g,out,img

def crease(P, F, cos=.62):
    """normalne liczone od nowa: gładko przez łagodne krawędzie, ostro na kantach"""
    v = P[F]; fn = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]); ln = np.linalg.norm(fn, axis=1); ok = ln > 1e-12; F, fn = F[ok], fn[ok]; un = fn / ln[ok][:, None]
    c = F.ravel(); t = np.repeat(np.arange(len(F)), 3); o = np.argsort(c, kind='stable'); st = np.searchsorted(c[o], np.arange(len(P) + 1)); N = np.zeros((len(c), 3))
    for a, b in zip(st[:-1], st[1:]):
        k = o[a:b]; q = t[k]
        if len(k): N[k] = ((un[q] @ un[q].T) > cos).astype(float) @ fn[q]
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; key = np.concatenate([c[:, None], np.round(N * 30)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[c][first], N[first], inv.reshape(-1, 3)
