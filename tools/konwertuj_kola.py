#!/usr/bin/env python3
"""Szerokie terenowe koło ze Sketchfab na game/kola2.json i kola2_normal.webp. Użycie: python3 tools/konwertuj_kola.py MODEL.glb game
W pliku jest stos czterech kół; bierzemy drugie od dołu, które leży prosto (oś Y, strona zewnętrzna w górę)."""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, meshoptimizer as mo, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import load
g, pr, img = load(sys.argv[1]); out = pathlib.Path(sys.argv[2]); B, H = b'', []; by = {p['name'].split('_')[1]: p for p in pr}
v = by['17']['P']; C = (v.min(0) + v.max(0)) / 2; R = float(np.hypot(v[:, 0] - C[0], v[:, 2] - C[2]).max()); print('środek', C.round(3), 'promień', R)
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
def comps(P, F, q):
    _, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True); f = inv.ravel()[F]; n = inv.max() + 1
    return connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)))[1][f[:, 0]]
def part(name, l, e, cos):
    Q, V, G, o = [], [], [], 0
    for P, U, F in l:
        P = (P - C) / R; P = np.stack([P[:, 1], -P[:, 0], P[:, 2]], 1); k = np.concatenate([np.round(P / .0004), np.round(U * 2048) if name == 'tire' else U * 0], 1).astype(np.int64); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; P, U = P[first], U[first]
        ix = F.astype(np.uint32).ravel().copy(); d = np.zeros_like(ix); n = mo.simplify(d, ix, P.astype(np.float32).copy(order='C'), target_index_count=0, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE); G.append(d[:n].reshape(-1, 3).astype(np.int64) + o); Q.append(P); V.append(U); o += len(P)
    P, U, F = np.concatenate(Q), np.concatenate(V), np.concatenate(G)
    _, fi, inv = np.unique(np.round(P / .0004).astype(np.int64), axis=0, return_index=True, return_inverse=True); T = inv.ravel()[F]; ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); F, T = F[ok], T[ok]
    w = P[F]; fn = np.cross(w[:, 1] - w[:, 0], w[:, 2] - w[:, 0]); un = fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20); N = np.zeros((len(T) * 3, 3)); cr = T.ravel(); t = np.repeat(np.arange(len(T)), 3); s = np.argsort(cr, kind='stable'); st = np.searchsorted(cr[s], np.arange(len(fi) + 1))
    for a, b in zip(st[:-1], st[1:]):
        q = s[a:b]
        if len(q): N[q] = ((un[t[q]] @ un[t[q]].T) > cos).astype(float) @ fn[t[q]]
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20; key = np.concatenate([F.ravel()[:, None], np.round(N * 30)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, u, n, f = P[F.ravel()][first], U[F.ravel()][first], N[first], inv.reshape(-1, 3)
    lo, s = p.min(0), float(np.ptp(p, axis=0).max()); q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127); assert len(p) < 65536
    h = dict(name=name, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, pos=put(q), nor=put(nq), idx=put(f.astype(np.uint16)))
    if name == 'tire': h['uv'] = put(u.astype(np.float32))
    H.append(h); print(name, 'trójkąty', len(f), lo.round(3), p.max(0).round(3))
one = lambda i: (by[i]['P'], by[i]['U'], by[i]['F'])
part('tire', [one('17'), one('18')], .003, .75); part('rim', [one('6'), one('7')], .0035, .75)
bolts = []
for i in ('2', '3'):
    P, U, F = one(i); L = comps(P, F, .0005)
    for c in np.unique(L):
        w = P[F[L == c]].reshape(-1, 3); m = (w.min(0) + w.max(0)) / 2
        if abs(m[1] - C[1]) < .58 and np.hypot(m[0] - C[0], m[2] - C[2]) < 1: bolts.append((P, U, F[L == c]))
print('śrub', len(bolts)); part('bolts', bolts, .003, .75)
im = cv2.imdecode(np.frombuffer(img(g['materials'][2]['normalTexture']['index']), np.uint8), 1); cv2.imwrite(str(out / 'kola2_normal.webp'), cv2.resize(im, (1024, 1024), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 86])
json.dump({'parts': H, 'bin': base64.b64encode(B).decode()}, open(out / 'kola2.json', 'w'), indent=1)
