#!/usr/bin/env python3
"""Części tuningowe ze Sketchfab (glTF) na game/parts.json. Użycie: python3 tools/konwertuj_czesci.py KATALOG_OPON KATALOG_ZAWIESZENIA game"""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import meshoptimizer as mo, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import crease
def load(d):
    g = json.load(open(d + '/scene.gltf', encoding='utf-8')); b = open(d + '/scene.bin', 'rb').read(); T = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; o = []
    def acc(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = T[a['componentType']]
        x = np.ndarray((a['count'], n), t, b, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or n * t().nbytes, t().nbytes)).copy(); return x / np.iinfo(t).max if a.get('normalized') else x
    def walk(i, M):
        n = g['nodes'][i]; M = M @ np.array(n.get('matrix', np.eye(4).ravel())).reshape(4, 4).T
        if 'mesh' in n:
            for p in g['meshes'][n['mesh']]['primitives']:
                a = p['attributes']; P = acc(a['POSITION']) @ M[:3, :3].T + M[:3, 3]; F = acc(p['indices']).reshape(-1, 3).astype(np.int64)
                if np.linalg.det(M[:3, :3]) < 0: F = F[:, ::-1]
                m = g['materials'][p['material']]['pbrMetallicRoughness']; c = np.array(m.get('baseColorFactor', [1, 1, 1, 1])[:3]) * (acc(a['COLOR_0'])[:, :3] if 'COLOR_0' in a else np.ones((len(P), 3)))
                o.append(dict(id=i, mat=p['material'], P=P, F=F, C=c, me=m.get('metallicFactor', 1), ro=m.get('roughnessFactor', 1)))
        for c in n.get('children', []): walk(c, M)
    for r in g['scenes'][0]['nodes']: walk(r, np.eye(4))
    return o
def weld(P, F, q):
    _, first, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]; return first, F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
def slim(P, F, e):
    ix = F.astype(np.uint32).ravel().copy(); d = np.zeros_like(ix); n = mo.simplify(d, ix, P.astype(np.float32).copy(order='C'), target_index_count=0, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE | mo.SIMPLIFY_PRUNE); return d[:n].reshape(-1, 3).astype(np.int64)
B, H, pal = b'', [], []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
def part(name, l):
    o, Fs = 0, []
    for q in l: Fs.append(q[2] + o); o += len(q[0])
    p, n, f, u, w = np.concatenate([q[0] for q in l]), np.concatenate([q[1] for q in l]), np.concatenate(Fs), np.concatenate([q[3] for q in l]), np.concatenate([q[4] for q in l]); lo, s = p.min(0), float(np.ptp(p, axis=0).max())
    q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127)
    H.append(dict(name=name, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, pos=put(q), nor=put(nq), pal=put(u.astype(np.uint8)), w=put(np.round(w * 255).astype(np.uint8)), idx=put(f.astype(np.uint16)))); assert len(p) < 65536; print(name, len(p), len(f), lo.round(2), p.max(0).round(2))
# opona: oś X, strona zewnętrzna +X, promień sprowadzony do 1 m
R = .4397; G = {'tire': [], 'rim': []}
for m in load(sys.argv[1]):
    P = m['P'] / R; first, F = weld(P, m['F'], .0004); P = P[first]; big = np.ptp(P, axis=0).max() > 1.5; F = slim(P, F, .007 if big else .003); P, N, F = crease(P, F, .7); G['tire' if big else 'rim'].append((P, N, F, np.zeros(len(P)), np.zeros(len(P))))
for k in G: part(k, G[k])
# zawieszenie prawego koła: oś koła w (x=23, y=-157), na zewnątrz +Z; w grze na zewnątrz jest -X
K = .0031; SH = {10, 40, 42, 48, 52, 54, 106, 108, 110}; S = {'hub': [], 'arm': []}
wa = lambda z: np.clip((z + 95) / 170, 0, 1)
def colour(c, me, ro):
    key = [round(float(x), 3) for x in c] + [round(float(me), 2), round(max(float(ro), .12), 2)]
    if key not in pal: pal.append(key)
    return pal.index(key)
for m in load(sys.argv[2]):
    first, F = weld(m['P'], m['F'], .15); P, Co = m['P'][first], m['C'][first]
    _, lab = connected_components(coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(P), len(P))))
    for c in np.unique(lab[F[:, 0]]):
        f = F[lab[F[:, 0]] == c]; v = P[np.unique(f)]; f2 = slim(P, f, 1.3)
        if not len(f2) or np.ptp(v, axis=0).max() < 5: continue
        rgb = np.median(Co[np.unique(f)], axis=0); p, n, f2 = crease(P, f2, .7); hub = (v[:, 2].min() + v[:, 2].max()) / 2 > 58
        if hub: w = np.ones(len(p))
        elif m['id'] in SH: w = wa(5) * np.clip((-30 - p[:, 1]) / 110, 0, 1)
        elif v[:, 1].max() > -20: w = np.zeros(len(p))
        else: w = wa(p[:, 2])
        T = lambda a: np.stack([-a[:, 2], a[:, 1], a[:, 0]], 1)
        S['hub' if hub else 'arm'].append((T(p - [23, -157, 105]) * K, T(n), f2, np.full(len(p), colour(rgb, m['me'], m['ro'])), w))
for k in S: part(k, S[k])
print('kolory', len(pal)); json.dump({'palette': pal, 'parts': H, 'bin': base64.b64encode(B).decode()}, open(sys.argv[3] + '/parts.json', 'w'), indent=1)
