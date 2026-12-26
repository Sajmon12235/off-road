#!/usr/bin/env python3
"""Mosty, wahacze i wały ze Sketchfab na game/mosty.json oraz game/wal_*.webp.
Użycie: python3 tools/konwertuj_mosty.py MY_SUSPENSION.glb DRIVESHAFT.glb game     (pip install meshoptimizer opencv-python scipy numpy)
Każda część ma wagę ruchu w (0..1, w osi mv): gra rozciąga nią belkę mostu, wał, sprężyny i wahacze."""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, meshoptimizer as mo, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import crease, load
out = pathlib.Path(sys.argv[3]); B, H = b'', []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
def comps(P, F, q):
    _, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True); f = inv.ravel()[F]; n = inv.max() + 1
    return connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)))[1][f[:, 0]]
def weld(P, F, q, U=None):
    k = np.round(P / q).astype(np.int64); k = k if U is None else np.concatenate([k, np.round(U * 1024).astype(np.int64)], 1); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); F = inv.ravel()[F]
    return first, F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
def slim(P, F, e):
    ix = F.astype(np.uint32).ravel().copy(); d = np.zeros_like(ix); n = mo.simplify(d, ix, P.astype(np.float32).copy(order='C'), target_index_count=0, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE | mo.SIMPLIFY_PRUNE); return d[:n].reshape(-1, 3).astype(np.int64)
def part(name, l, mv, w):
    """l: (P, N, F, UV) w metrach; w(P): waga"""
    o, Fs = 0, []
    for q in l: Fs.append(q[2] + o); o += len(q[0])
    p, n, u, f = np.concatenate([q[0] for q in l]), np.concatenate([q[1] for q in l]), np.concatenate([q[3] for q in l]), np.concatenate(Fs); lo, s = p.min(0), float(np.ptp(p, axis=0).max()); assert len(p) < 65536
    q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127)
    H.append(dict(name=name, mv=mv, verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, pos=put(q), nor=put(nq), uv=put(u.astype(np.float32)), w=put(np.round(w(p) * 127).astype(np.int8)), idx=put(f.astype(np.uint16)))); print(name, 'trójkąty', len(f), lo.round(3), p.max(0).round(3))

# ---------- zawieszenie: jednostki modelu na metry, środek w osi kół ----------
K = .0175; g, pr, _ = load(sys.argv[1]); CX, CY = -.5, 11.7
#       r, g, b, metal, szorstkość: żeliwo, stal, mosiądz, czerwony lakier, guma, ciemna stal, konstrukcja
PAL = [[.2, .2, .21, .85, .5], [.55, .55, .55, .95, .35], [.62, .46, .14, .95, .4], [.55, .025, .02, .1, .42], [.02, .02, .02, 0, .85], [.4, .4, .42, .95, .35], [.12, .122, .13, .8, .52]]
C = []
for p in pr:
    L = comps(p['P'], p['F'], .002)
    for c in np.unique(L): f = p['F'][L == c]; v = p['P'][np.unique(f)]; C.append(dict(m=p['mat'], P=p['P'], F=f, a=v.min(0), b=v.max(0)))
def take(ok, z, e, shift=(0, 0), flip=False):
    r = []
    for c in C:
        if not ok(c): continue
        P = (c['P'] - [CX + shift[0], CY + shift[1], z]) * K; first, F = weld(P, c['F'], .0002); P = P[first]; F = slim(P, F, e)
        if not len(F): continue
        P, N, F = crease(P, F, .75); r.append((P, N, F, np.tile([(c['m'] + .5) / len(PAL), .5], (len(P), 1))))
    return r
rear = lambda c: c['b'][2] < 20; size = lambda c: c['b'] - c['a']; mid = lambda c: (c['a'] + c['b']) / 2
Z, ZF = -45.7, 61.5
tube = lambda c: rear(c) and (c['m'] == 0 and c['a'][1] > 6 and c['b'][1] < 16.8 and abs(mid(c)[0] + 1.7) < 9 or c['m'] == 6 and c['a'][1] > 9 and c['b'][1] < 15.5 and (size(c)[0] > 5 and size(c)[2] < 6))
bar = lambda P: np.sign(P[:, 0]) * np.clip((np.abs(P[:, 0]) - .2) / (.5 - .2), 0, 1)
part('most', take(tube, Z, .0016), 'x', bar)
shock = lambda c: rear(c) and c['a'][0] > 22.9 and c['b'][0] < 28.6 and c['a'][1] > 15.5
part('sprezyna', take(shock, -46.9, .0011, (25.7 - CX, 0)), 'y', lambda P: np.clip((.29 - P[:, 1]) / .2, 0, 1))
arm = lambda c: rear(c) and c['a'][0] > 18 and c['b'][2] < -41 and (c['m'] == 3 and len(c['F']) < 200 or c['m'] == 6 and c['a'][0] > 26.9 and c['b'][0] < 34.5 and len(c['F']) < 120)
part('wahacz', take(arm, -46.95, .001, (33 - CX, 0)), 'y', lambda P: np.clip((P[:, 0] + .24) / .2, 0, 1))
rod = lambda c: c['a'][2] > 66 and c['b'][1] < 7
part('drazek', take(rod, ZF, .001), 'x', bar)
brace = lambda c: rear(c) and c['m'] == 4
part('rozporka', take(brace, -46.9, .002), 'x', bar)

# ---------- wał: przegub A w zerze, wał w stronę +Z ----------
S = .088; g, pr, img = load(sys.argv[2]); p = pr[0]; P, U = p['P'] * S, p['U']; L = comps(p['P'], p['F'], .001); J = 2.44 * S; E = {'krzyzak_a': [], 'wal': [], 'krzyzak_b': []}
for c in np.unique(L):
    f = p['F'][L == c]; v = p['P'][np.unique(f)]; a, b = v.min(0), v.max(0); m = (a + b) / 2; own = np.ptp(v[:, 2]) > 4 or abs(abs(m[1]) - .49) < .03 and abs(m[0]) < .02 or .6 < b[0] - a[0] < .7 and abs(abs(m[2]) - 2.44) < .02
    k = 'wal' if own else 'krzyzak_a' if m[2] < 0 else 'krzyzak_b'; z = J if k == 'krzyzak_b' else -J
    first, F = weld(P, f, .00002, U); Q, uv = P[first], U[first]; F = slim(Q, F, .0009 if len(f) > 200 else .0006)
    if not len(F): continue
    # normalne liczone po położeniu, tekstura zostaje
    _, fi, inv = np.unique(np.round(Q / .0001).astype(np.int64), axis=0, return_index=True, return_inverse=True); G = inv.ravel()[F]; good = (G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2]); F, G = F[good], G[good]
    v3 = Q[fi][G]; fn = np.cross(v3[:, 1] - v3[:, 0], v3[:, 2] - v3[:, 0]); un = fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20); N = np.zeros((len(G) * 3, 3)); cr = G.ravel(); t = np.repeat(np.arange(len(G)), 3); o = np.argsort(cr, kind='stable'); st = np.searchsorted(cr[o], np.arange(len(fi) + 1))
    for x, y in zip(st[:-1], st[1:]):
        q = o[x:y]
        if len(q): N[q] = ((un[t[q]] @ un[t[q]].T) > .7).astype(float) @ fn[t[q]]
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-20; key = np.concatenate([F.ravel()[:, None], np.round(N * 30)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); E[k].append((Q[F.ravel()][first] - [0, 0, z], N[first], inv.reshape(-1, 3), uv[F.ravel()][first]))
a, b = (-1.55 + 2.44) * S, (-.75 + 2.44) * S      # rozciąga się tylko gruba rura
for k in E: part(k, E[k], 'z', (lambda P: np.clip((P[:, 2] - a) / (b - a), 0, 1)) if k == 'wal' else lambda P: np.zeros(len(P)))
m = g['materials'][0]; tex = lambda i: cv2.imdecode(np.frombuffer(img(i), np.uint8), cv2.IMREAD_COLOR); f = m['pbrMetallicRoughness']['baseColorFactor'][0]
def web(n, im, q): cv2.imwrite(str(out / n), cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
col = tex(m['pbrMetallicRoughness']['baseColorTexture']['index']); web('wal_color.webp', np.round(((col / 255.) ** 2.2 * f) ** (1 / 2.2) * 255).astype(np.uint8), 84); web('wal_mr.webp', tex(m['pbrMetallicRoughness']['metallicRoughnessTexture']['index']), 80); web('wal_normal.webp', tex(m['normalTexture']['index']), 84)
json.dump({'palette': PAL, 'len': 2 * J, 'parts': H, 'bin': base64.b64encode(B).decode()}, open(out / 'mosty.json', 'w'), indent=1); print('razem', sum(h['count'] for h in H) // 3)
