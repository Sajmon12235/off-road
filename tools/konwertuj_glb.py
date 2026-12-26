#!/usr/bin/env python3
"""Zamienia model auta .glb ze Sketchfab na pliki gry (mniej trójkątów, mniejsze tekstury, osobne koła).
Użycie: python3 tools/konwertuj_glb.py defender|wrangler|raptor MODEL.glb game     (pip install meshoptimizer opencv-python numpy)"""
import base64, json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import cv2, meshoptimizer as mo, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import crease, load
CONF = {
    # skala, środek kół (x, z), koła: połowa rozstawu, przód, tył, wysokość osi, promień z zapasem; błąd uproszczenia w metrach; rozmiary tekstur
    'defender': dict(scale=1., cx=0., cz=-.3733, wheel=(.705, 1.177, .368, .42), err=.0028, big={3: 2048, 2: 1024}, plate=20),
    'wrangler': dict(scale=98.8, cx=.006505, cz=-.00878, wheel=(.777, 1.2, .405, .43), err=.0008, big={}, plate=None),
    # drop: silnik i spód maski i zaciski hamulców; soft: wnętrze, mocniejsze uproszczenie i bez map normalnych; tint: kolor materiału mnoży teksturę
    'raptor': dict(scale=100., cx=0., cz=0., wheel=None, err=.0034, big={}, plate=None, low=.075, drop=[(303, 324), (438, 447), (137, 140), (146, 149), (158, 158)], soft={0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 13, 22}, tint=True),
}
who, src, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]); C = CONF[who]
g, prims, img = load(src); mats, pal, mid, glass = [], [], {}, {}
soft, tint = C.get('soft', set()), C.get('tint')
prims = [p for p in prims if not any(a <= int(p['name'].split('_')[1]) <= b for a, b in C.get('drop', []))] if C.get('drop') else prims
if not C['wheel']:                                       # koła znalezione po materiale opony, środek auta w połowie rozstawu osi
    c = np.array([(q['P'].min(0) + q['P'].max(0)) / 2 for q in prims if g['materials'][q['mat']].get('name') == 'tire']); f, r = c[c[:, 2] > 0], c[c[:, 2] < 0]; C['cz'] = (f[0, 2] + r[0, 2]) / 2
    C['wheel'] = tuple(np.array([np.abs(c[:, 0]).mean(), (f[0, 2] - r[0, 2]) / 2, 0, .0047]) * C['scale']); t = [q['P'] for q in prims if g['materials'][q['mat']].get('name') == 'tire'][0]; C['cy'] = t[:, 1].min(); C['wheel'] = (*C['wheel'][:2], float(np.ptp(t[:, 1]) / 2 * C['scale']), C['wheel'][3]); print('koła', C['wheel'], c * C['scale'])     # opona stoi na ziemi
hx, hz, hy, hr = C['wheel']
def picture(tex): return cv2.imdecode(np.frombuffer(img(tex), np.uint8), cv2.IMREAD_UNCHANGED)
def write(im, name, size, q=84):
    s = min(size, max(im.shape[:2])); cv2.imwrite(str(out / name), cv2.resize(im, (s, s), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q]); return name
def plate():
    im = np.full((256, 256, 3), 235, np.uint8); cv2.rectangle(im, (5, 5), (250, 250), (30, 30, 30), 5)
    for t, y in (('BEZ', 112), ('4x4', 215)): w = cv2.getTextSize(t, cv2.FONT_HERSHEY_SIMPLEX, 3, 11)[0][0]; cv2.putText(im, t, (128 - w // 2, y), cv2.FONT_HERSHEY_SIMPLEX, 3, (25, 25, 25), 11, cv2.LINE_AA)
    return im
def material(i):
    """(rodzaj, numer): 'pal' = jednolity kolor z palety, 'mat' = własna tekstura"""
    if i in mid: return mid[i]
    m = g['materials'][i]; p = m.get('pbrMetallicRoughness', {}); f = p.get('baseColorFactor', [1, 1, 1, 1]); me, ro = p.get('metallicFactor', 1.), p.get('roughnessFactor', 1.)
    if 'baseColorTexture' not in p:
        if f[3] < .9: key = tuple(round(x, 3) for x in f); r = ('mat', glass.setdefault(key, len(mats))); (r[1] == len(mats)) and mats.append(dict(glass=1, rgb=f[:3], opacity=.5 if who == 'defender' else .6 if not tint or f[3] > .4 else f[3]))
        else: pal.append([*f[:3], me, max(ro, .06)]); r = ('pal', len(pal) - 1)
    else:
        n, S = f'{who}_{i}', C['big'].get(i, 512); im = plate() if i == C['plate'] else picture(p['baseColorTexture']['index'])
        if im.ndim == 2: im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
        if tint and min(f[:3]) < .99: l = (im[..., :3] / 255.) ** 2.2 * np.array(f[:3])[::-1]; im = im.copy(); im[..., :3] = np.round(l ** (1 / 2.2) * 255)
        a = im.shape[2] == 4 and m.get('alphaMode') == 'BLEND' and im[..., 3].min() < 200; d = dict(color=write(im if a else im[..., :3], n + '_color.webp', S, 94 if tint else 84), metal=me, rough=ro)
        if 'metallicRoughnessTexture' in p:
            t = picture(p['metallicRoughnessTexture']['index'])[..., :3]
            if t.reshape(-1, 3)[:, :2].std(0).max() < 4: d['metal'] *= float(t[..., 0].mean() / 255); d['rough'] *= float(t[..., 1].mean() / 255)
            else: d['mr'] = write(t, n + '_mr.webp', S // 2)
        if 'normalTexture' in m and i not in soft: d['normal'] = write(picture(m['normalTexture']['index'])[..., :3], n + '_normal.webp', S)
        r = ('mat', len(mats)); mats.append(d)
    mid[i] = r; return r
groups, before, after, stat = {}, 0, 0, []
for p in prims:
    P = (p['P'] - [C['cx'], C.get('cy', 0), C['cz']]) * C['scale']; N, U, F = p['N'], p['U'], p['F']; before += len(F); lo, hi = P.min(0), P.max(0); name = 'body'
    for sx, a in ((1, 'L'), (-1, 'R')):
        for sz, b in ((1, 'F'), (-1, 'R')):
            c = np.array([sx * hx, hy, sz * hz])
            if (np.abs(np.stack([lo, hi]) - c) < [.2, hr, hr]).all(): name = 'w' + b + a; P = P - c
    if name == 'body': P[:, 1] -= C.get('low', 0)      # nadwozie niżej względem kół
    kind, k = material(p['mat'])
    if kind == 'pal': U = np.tile([(k + .5) / 32, .5], (len(P), 1))
    # spawanie jednakowych wierzchołków, potem upraszczanie z błędem w metrach
    solid = kind == 'pal' and who == 'defender'          # setki drobnych nitów i śrub: mocniejsze uproszczenie
    key = (np.round(P / .0008) if solid else np.concatenate([np.round(P / .0002), np.round(N * 24), np.round(U * 2048)], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    P, N, U, F = P[first], N[first], U[first], inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    e = .014 if p['mat'] in soft else .004 if tint and name != 'body' else .0065 if solid else .0045 if name != 'body' and who == 'defender' else C['err'] * (.8 if g['materials'][p['mat']].get('name') in ('Body_Paint', 'RaptorPaaint') else 1)
    ix = F.astype(np.uint32).ravel().copy(order='C'); dst = np.zeros_like(ix); n = mo.simplify(dst, ix, P.astype(np.float32).copy(order='C'), target_index_count=0, target_error=e, options=mo.SIMPLIFY_ERROR_ABSOLUTE | (mo.SIMPLIFY_PRUNE if kind == 'pal' or p['mat'] in soft else 0)) if len(F) > 60 else 0
    if n: F = dst[:n].reshape(-1, 3).astype(np.int64)
    if solid and len(F): P, N, F = crease(P, F); U = np.tile([(k + .5) / 32, .5], (len(P), 1))
    if not len(F): continue
    stat.append((len(F), p['name'], g['materials'][p['mat']].get('name'), name)); after += len(F); g_id = -1 if kind == 'pal' else k
    if name == 'body' and solid and len(F):               # fabryczne piasty i amortyzatory osobno, bo znikają po wymianie zawieszenia
        Q = np.unique(np.round(P / .0005).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); f = Q[F]; n = Q.max() + 1
        lab = connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)))[1][f[:, 0]]; ax = np.zeros(len(F), bool)
        for c in np.unique(lab):
            t = lab == c; v = P[F[t].ravel()]; a, b = v.min(0), v.max(0); m = (a + b) / 2
            if abs(abs(m[2]) - hz) < .22 and .4 < abs(m[0]) < .87 and m[1] < .8 and (b - a).max() < .75 and a[1] < .7: ax |= t
        if ax.any(): print('  piasta', p['name'], int(ax.sum())); groups.setdefault(('axle', g_id), []).append((P, N, U, F[ax])); F = F[~ax]
        if not len(F): continue
    groups.setdefault((name, g_id), []).append((P, N, U, F))
B, H = b'', []
def put(x):
    global B
    B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
mats.append(dict(palette=pal))
for (name, k), l in sorted(groups.items()):
    o, Fs = 0, []
    for q in l: Fs.append(q[3] + o); o += len(q[0])
    f = np.concatenate(Fs); used, inv = np.unique(f, return_inverse=True); f = inv.reshape(-1, 3); p, n, u = (np.concatenate([q[j] for q in l])[used] for j in range(3))
    lo, s, ul, us = p.min(0), float(np.ptp(p, axis=0).max()), u.min(0), float(np.ptp(u, axis=0).max()) or 1.
    q = np.zeros((len(p), 4), np.uint16); q[:, :3] = np.round((p - lo) / s * 65535); nq = np.zeros((len(p), 4), np.int8); nq[:, :3] = np.round(n * 127); big = len(p) > 65535; wide = us > 8
    H.append(dict(name=name, mat=k % len(mats), verts=len(p), count=int(f.size), lo=lo.tolist(), s=s, ulo=ul.tolist(), us=us, pos=put(q), nor=put(nq), uvf=wide, uv=put(u.astype(np.float32) if wide else np.round((u - ul) / us * 65535).astype(np.uint16)), big=big, idx=put(f.astype(np.uint32 if big else np.uint16))))
json.dump({'mats': mats, 'parts': H, 'bin': base64.b64encode(B).decode()}, open(out / f'{who}.json', 'w'), indent=1)
print(sorted(stat, reverse=True)[:14])
P = np.concatenate([q[0] for (n, k), l in groups.items() if n == 'body' for q in l]); print(who, 'trójkąty', before, '->', after, 'bryła', P.min(0).round(2), P.max(0).round(2)); print({n: sum(len(q[3]) for (a, k), l in groups.items() if a == n for q in l) for n in sorted({a for a, _ in groups})}, 'materiały', len(mats))
