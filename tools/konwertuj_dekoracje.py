#!/usr/bin/env python3
"""Elementy krajobrazu ze Sketchfab na game/dekoracje.json i tekstury: stos bali, stos desek, koła.
Użycie: python3 tools/konwertuj_dekoracje.py DREWNO.glb KOLA.glb game     (pip install meshoptimizer opencv-python scipy numpy)"""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, meshoptimizer as mo, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import load
out = pathlib.Path(sys.argv[3]); B, H = b'', []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
def comps(P, F, q):
    _, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True); f = inv.ravel()[F]; n = inv.max() + 1
    return connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)))[1][f[:, 0]]
def slim(P, U, F, e):
    k = np.concatenate([np.round(P / .0005), np.round(U * 1024)], 1).astype(np.int64); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; P, U = P[first], U[first]
    if e: ix = F.astype(np.uint32).ravel().copy(); d = np.zeros_like(ix); n = mo.simplify(d, ix, P.astype(np.float32).copy(order='C'), target_index_count=0, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE); F = d[:n].reshape(-1, 3).astype(np.int64)
    return P, U, F
def part(name, mat, P, U, F, cos):
    """normalne wygładzone po położeniu, z ostrymi krawędziami"""
    _, fi, inv = np.unique(np.round(P / .0005).astype(np.int64), axis=0, return_index=True, return_inverse=True); G = inv.ravel()[F]; good = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2]); F, G = F[good], G[good]
    v = P[F]; fn = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]); un = fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20); N = np.zeros((len(G) * 3, 3)); cr = G.ravel(); t = np.repeat(np.arange(len(G)), 3); o = np.argsort(cr, kind='stable'); st = np.searchsorted(cr[o], np.arange(len(fi) + 1))
    for a, b in zip(st[:-1], st[1:]):
        q = o[a:b]
        if len(q): N[q] = ((un[t[q]] @ un[t[q]].T) > cos).astype(float) @ fn[t[q]]
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20; key = np.concatenate([F.ravel()[:, None], np.round(N * 30)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); p, u, n, f = P[F.ravel()][first], U[F.ravel()][first], N[first], inv.reshape(-1, 3)
    lo, s = p.min(0), float(np.ptp(p, axis=0).max()); q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127); assert len(p) < 65536
    H.append(dict(name=name, mat=mat, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, pos=put(q), nor=put(nq), uv=put(u.astype(np.float32)), idx=put(f.astype(np.uint16)))); print(name, mat, 'trójkąty', len(f), lo.round(2), p.max(0).round(2))
def web(n, im, S, q=82): cv2.imwrite(str(out / n), cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
pic = lambda img, i: cv2.imdecode(np.frombuffer(img(i), np.uint8), cv2.IMREAD_UNCHANGED)

g, pr, img = load(sys.argv[1]); nm = lambda p: g['materials'][p['mat']]['name']
logs, plank, rope = [next(p for p in pr if nm(p) == n) for n in ('Log_Pile_New', 'wood_plank', 'rope')]
def put_wood(name, mat, p, c, s):
    P = (p['P'] - c) * s; part(name, mat, *slim(P, p['U'], p['F'], 0), .8)
ctr = lambda p: np.array([*(p['P'].min(0) + p['P'].max(0))[:1] / 2, 0, (p['P'].min(0) + p['P'].max(0))[2] / 2])
put_wood('bale', 'bale', logs, ctr(logs), .92); c = ctr(plank); put_wood('deski', 'deski', plank, c, .85); put_wood('deski', 'lina', rope, c, .85)
web('dek_bale.webp', pic(img, 1)[..., :3], 1024); web('dek_deski.webp', pic(img, 0)[..., :3], 1024)

g, pr, img = load(sys.argv[2]); p = pr[0]; S = .00292; P, U = p['P'] * S, p['U']; L = comps(p['P'], p['F'], .01); C = [(L == c, p['P'][p['F'][L == c]].reshape(-1, 3)) for c in np.unique(L)]
which = lambda v: 2 if v[:, 0].min() > 90 else 0 if v[:, 1].max() < 60 and v[:, 2].max() < 95 else 1       # 0 leży płasko, 1 oparte, 2 stoi
W = [np.zeros(len(p['F']), bool) for _ in range(3)]
for m, v in C: W[which(v)] |= m
Q, V, F = slim(P, U, p['F'], .0042); mid = Q[F].reshape(-1, 3); q = Q - [(Q[:, 0].min() + Q[:, 0].max()) / 2, Q[:, 1].min(), (Q[:, 2].min() + Q[:, 2].max()) / 2]; part('kola', 'kolo', q, V, F, .6)
Q, V, F = slim(P, U, p['F'][W[0]], .0042); v = Q[np.unique(F)]; part('kolo', 'kolo', Q - [(v[:, 0].min() + v[:, 0].max()) / 2, v[:, 1].min(), (v[:, 2].min() + v[:, 2].max()) / 2], V, F, .6)
m = g['materials'][0]; print({k: v for k, v in m.items() if k != 'extensions'}); src = lambda i: g['textures'][i]['source']
d = pic(img, 0)[..., :3] / 255.; sg = pic(img, 1); d = cv2.resize(d, sg.shape[1::-1]); sp = sg[..., :3] / 255.; gl = sg[..., 3] / 255. if sg.shape[2] == 4 else sp.max(2); print('połysk', gl.mean(), 'spec', sp.mean((0, 1)), 'barwa', d.mean((0, 1)))
me = np.clip((sp.max(2) ** 2.2 - .05) / .25, 0, 1); col = d * (1 - me[..., None]) + np.maximum(sp, d) * me[..., None]; web('dek_kolo.webp', np.round(col * 255).astype(np.uint8), 512, 86); web('dek_kolo_mr.webp', np.round(np.stack([me, np.clip(1 - gl, .3, 1), me * 0 + 1], 2) * 255).astype(np.uint8), 256)
web('dek_kolo_n.webp', pic(img, m['normalTexture']['index'])[..., :3], 512, 86)
json.dump({'parts': H, 'bin': base64.b64encode(B).decode()}, open(out / 'dekoracje.json', 'w'), indent=1)
