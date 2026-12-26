#!/usr/bin/env python3
"""Wojskowe auto (jedna bryła, milion trójkątów) na game/j33p.json i j33p_color.webp: wycięte koła, uproszczona siatka, nowa tekstura.
Użycie: python3 tools/konwertuj_j33p.py MODEL.glb game     (pip install meshoptimizer xatlas opencv-python scipy numpy)"""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, meshoptimizer as mo, numpy as np, xatlas
from scipy.spatial import cKDTree
from glb import crease, load
S, ZF, ZR, CY, RW, XI, X0 = 4.4, .3185, -.2915, -.1245, .1135, .14, .187; CZ = (ZF + ZR) / 2; FLOOR = -.234; TEX = 2048
g, pr, img = load(sys.argv[1]); out = pathlib.Path(sys.argv[2]); tex = cv2.imdecode(np.frombuffer(img(0), np.uint8), 1); H0, W0 = tex.shape[:2]
P = np.concatenate([p['P'] for p in pr]); U = np.concatenate([p['U'] for p in pr]); o = np.cumsum([0] + [len(p['P']) for p in pr]); F = np.concatenate([p['F'] + a for p, a in zip(pr, o)])
u = U[F].mean(1) % 1; col = tex[(u[:, 1] * (H0 - 1)).astype(int), (u[:, 0] * (W0 - 1)).astype(int)]; mid = P[F].mean(1); tree = cKDTree(mid)      # kolor w środku każdego trójkąta
_, first, inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); P = P[first]; F = inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; c = P[F].mean(1)
near = lambda z: (np.hypot(c[:, 2] - z, c[:, 1] - CY) < RW) & (np.abs(c[:, 0]) > XI)
wheel = near(ZF) & (c[:, 0] > 0); body = ~(near(ZF) | near(ZR))
def slim(F, n, e):
    ix = F.astype(np.uint32).ravel().copy(); d = np.zeros_like(ix); k = mo.simplify(d, ix, P.astype(np.float32).copy(order='C'), target_index_count=n * 3, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE); G = d[:k].reshape(-1, 3).astype(np.int64); use, i = np.unique(G, return_inverse=True); return P[use], i.reshape(-1, 3)
bp, bf = slim(F[body], 42000, .003); wp, wf = slim(F[wheel], 7000, .002); print('nadwozie', len(bf), 'koło', len(wf))
atlas = xatlas.Atlas()
for p, f in ((bp, bf), (wp, wf)): p, n, f = crease(p, f, .5); atlas.add_mesh(p.astype(np.float32), f.astype(np.uint32), n.astype(np.float32))
po = xatlas.PackOptions(); po.resolution = TEX; po.padding = 4; po.bilinear = True; atlas.generate(pack_options=po); print('tekstura', atlas.width, atlas.height, 'wysp', atlas.chart_count, 'stron', atlas.atlas_count)
ims, parts = np.zeros((TEX, TEX, 3), np.float32), []; have = np.zeros((TEX, TEX), bool)
for k, (p, f) in enumerate(((bp, bf), (wp, wf))):
    q, n, f2 = crease(p, f, .5); vm, ix, uv = atlas[k]; q, n = q[vm], n[vm]; t = uv[ix] * [TEX, TEX]
    # położenie w przestrzeni dla każdego piksela wyspy, z marginesem na krawędziach
    for m in range(len(ix)):
        a, b, d = t[m]; x0, y0 = np.floor(t[m].min(0) - 1).astype(int).clip(0); x1, y1 = np.ceil(t[m].max(0) + 1).astype(int).clip(None, TEX - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1] - d[1]) * (X + .5 - d[0]) + (d[0] - b[0]) * (Y + .5 - d[1])) / den; w1 = ((d[1] - a[1]) * (X + .5 - d[0]) + (a[0] - d[0]) * (Y + .5 - d[1])) / den; w2 = 1 - w0 - w1; ok = np.minimum(np.minimum(w0, w1), w2) > -.02
        if not ok.any(): continue
        pt = w0[ok][:, None] * q[ix[m, 0]] + w1[ok][:, None] * q[ix[m, 1]] + w2[ok][:, None] * q[ix[m, 2]]; ims[Y[ok], X[ok]] = pt; have[Y[ok], X[ok]] = True
    parts.append((q, n, ix.astype(np.int64), uv))
d, i = tree.query(ims[have], k=4, workers=-1); w = 1 / (d + 1e-5); im = np.zeros((TEX, TEX, 3)); im[have] = (col[i] * w[..., None]).sum(1) / w.sum(1)[:, None]
l = (im / 255) ** 2.2 * 2.3; im = np.clip(np.where(l < .6, l, .6 + .4 * np.tanh((l - .6) / .4)), 0, 1) ** (1 / 2.2) * 255        # w pliku barwy są ciemne, bo model świeci własnym światłem
im = im.round().astype(np.uint8)
for _ in range(6):                                       # rozlanie koloru poza wyspy
    k = cv2.dilate(im, np.ones((3, 3), np.uint8)); im = np.where(have[..., None], im, k); have = have | (k.max(2) > 0)
cv2.imwrite(str(out / 'j33p_color.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 84])
B, H = b'', []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
def part(name, p, n, f, u):
    lo, s = p.min(0), float(np.ptp(p, axis=0).max()); q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127); big = len(p) > 65535
    H.append(dict(name=name, mat=0, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, ulo=[0, 0], us=1., pos=put(q), nor=put(nq), uvf=False, uv=put(np.round(u * 65535).astype(np.uint16)), big=big, idx=put(f.astype(np.uint32 if big else np.uint16)))); print(name, len(f), p.min(0).round(3), p.max(0).round(3))
q, n, f, uv = parts[0]; q = q.copy(); m = (np.abs(q[:, 0]) < .165) & (q[:, 2] < ZF + .115) & (q[:, 2] > ZR - .115); q[m, 1] = np.maximum(q[m, 1], -.118)       # podłoga wyżej, żeby zmieścić mosty i wały
part('body', (q - [0, FLOOR, CZ]) * S, n, f, uv)
q, n, f, uv = parts[1]; q = (q - [X0, CY, ZF]) * S
for name, sg in (('wFL', 1), ('wFR', -1), ('wRL', 1), ('wRR', -1)): part(name, q * [sg, 1, 1], n * [sg, 1, 1], f if sg > 0 else f[:, ::-1], uv)
json.dump({'mats': [dict(color='j33p_color.webp', metal=0., rough=.72)], 'parts': H, 'bin': base64.b64encode(B).decode()}, open(out / 'j33p.json', 'w'), indent=1); print('oś', (CY - FLOOR) * S, 'rozstaw', X0 * S, (ZF - ZR) / 2 * S)
