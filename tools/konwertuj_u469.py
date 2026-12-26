#!/usr/bin/env python3
"""Zamienia rozpakowany model U469 (glTF ze Sketchfab) na pliki gry. Użycie: python3 -I tools/konwertuj_u469.py KATALOG_MODELU game"""
import base64, json, sys
import cv2, numpy as np
d, out = sys.argv[1], sys.argv[2] + '/'
g = json.load(open(d + '/scene.gltf', encoding='utf-8')); b = open(d + '/scene.bin', 'rb').read()
T = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = T[a['componentType']]
    return np.ndarray((a['count'], n), t, b, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or n * t().nbytes, t().nbytes)).copy()
UP, parts = .989, []
def walk(i, M):
    n = g['nodes'][i]; M = M @ np.array(n.get('matrix', np.eye(4).ravel())).reshape(4, 4).T
    if 'mesh' in n:
        p = g['meshes'][n['mesh']]['primitives'][0]; a = p['attributes']; P = acc(a['POSITION']) @ M[:3, :3].T + M[:3, 3] + [0, UP, 0]; N = acc(a['NORMAL']) @ M[:3, :3].T
        U = acc(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((len(P), 2), np.float32); parts.append((n['mesh'], P, N, U, acc(p['indices']).reshape(-1, 3).astype(int), M[:3, 3] + [0, UP, 0]))
    for c in n.get('children', []): walk(c, M)
walk(0, np.eye(4))
G = {'body': [], 'spare': [], 'glass': []}
for m, P, N, U, F, c in parts:
    mat = g['meshes'][m]['primitives'][0]['material']
    if mat == 2: k = 'glass'
    elif mat == 1: k = 'body'
    elif c[2] < -1.6: k = 'spare'
    else: k = 'w' + ('F' if c[2] > 0 else 'R') + ('L' if c[0] > 0 else 'R'); P = P - c; print(k, c.round(3))
    G.setdefault(k, []).append((P, N, U, F))
B, H = b'', []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
for k, l in G.items():
    o = 0; Fs = []
    for q in l: Fs.append(q[3] + o); o += len(q[0])
    p, n, u, f = np.concatenate([q[0] for q in l]), np.concatenate([q[1] for q in l]), np.concatenate([q[2] for q in l]), np.concatenate(Fs)
    lo, s, ul, us = p.min(0), float(np.ptp(p, axis=0).max()), u.min(0), float(np.ptp(u, axis=0).max()) or 1.
    q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n / np.linalg.norm(n, axis=1, keepdims=True) * 127)
    print(k, len(p), len(f), lo.round(2), p.max(0).round(2), 'uv', ul.round(2), u.max(0).round(2))
    H.append(dict(name=k, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, ulo=ul.tolist(), us=us, pos=put(q), nor=put(nq), uv=put(np.round((u - ul) / us * 65535).astype(np.uint16)), big=False, idx=put(f.astype(np.uint16))))
json.dump({'parts': H, 'bin': base64.b64encode(B).decode()}, open(out + 'u469.json', 'w'), indent=1)
def tex(f, o, s, q):
    im = cv2.imread(d + '/textures/' + f, -1); print(f, im.shape, im[..., 3].min() if im.shape[2] == 4 else ''); cv2.imwrite(out + o, cv2.resize(im[..., :3], (s, s), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
for a, s in (('u469', 2048), ('u469w', 512)): tex(a + '_baseColor.png', a + '_color.webp', s, 84); tex(a + '_metallicRoughness.png', a + '_mr.webp', s // 2, 82); tex(a + '_normal.png', a + '_normal.webp', s, 84)
