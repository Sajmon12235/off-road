#!/usr/bin/env python3
"""Usuwa z aut nieruchome mosty, wały i zawieszenie, bo gra rysuje ruchome. Użycie: python3 tools/usun_atrapy.py game [auto]"""
import base64, json, pathlib, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def comps(P, F, q):
    _, inv = np.unique(np.round(P / q).astype(np.int64), axis=0, return_inverse=True); f = inv.ravel()[F]; n = inv.max() + 1
    return connected_components(coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (n, n)))[1][f[:, 0]]
# pudełka: [x, y0, y1, z0, z1]; osobna bryła znika, gdy cała mieści się w pudełku
CUT = {
    'car': [[.74, .26, .85, -1.72, -1.15], [.74, .26, .85, .95, 1.4], [.26, .4, .56, -1.26, .12], [.26, .4, .56, .58, 1.3], [.4, .35, .92, -1.73, -1.14], [.4, .35, .65, .64, 1.65]],
    'u469': [[.74, .19, .57, -1.27, -.84], [.74, .19, .57, 1.05, 1.48], [.3, .3, .58, .55, 1.1], [.3, .3, .58, -1.0, .1]],
    'niva': [[.83, .17, .7, -1.3, -.93], [.83, .17, .7, .89, 1.32], [.3, .28, .57, .94, 1.6], [.13, .2, .56, -1.25, -.1]],
    'defender': [[.6, .22, .51, -1.27, -.87], [.6, .22, .52, .86, 1.38], [.24, .33, .5, -.95, .32]],
}
KEEP = {'u469': [[.62, .36, .9, -1.5, -.35], [.62, .36, .9, .72, 1.84]]}      # resory i amortyzatory: znikają dopiero po wymianie zawieszenia
inside = lambda a, b, q: max(-a[0], b[0]) <= q[0] and a[1] >= q[1] and b[1] <= q[2] and a[2] >= q[3] and b[2] <= q[4]
for who in [w for w in CUT if len(sys.argv) < 3 or w == sys.argv[2]]:
    f = pathlib.Path(sys.argv[1]) / f'{who}.json'; d = json.load(open(f)); b = base64.b64decode(d['bin']); B, H = b'', []
    def put(x):
        global B
        B += b'\0' * (-len(B) % 4); o = len(B); B += x.tobytes(); return o
    for h in d['parts']:
        n = h['verts']; get = lambda k, t, m: np.frombuffer(b, t, n * m, h[k]).reshape(-1, m); q, nor, uv = get('pos', np.uint16, 4), get('nor', np.int8, 4), get('uv', np.float32 if h.get('uvf') else np.uint16, 2); F = np.frombuffer(b, np.uint32 if h.get('big') else np.uint16, h['count'], h['idx']).reshape(-1, 3).astype(np.int64)
        if h['name'] == 'axle' and who == 'defender': continue
        sets = [(h['name'], F)]
        if h['name'] == 'body':
            P = q[:, :3] / 65535 * h['s'] + h['lo']; L = comps(P, F, .0012); keep, spring, cut = np.ones(len(F), bool), np.zeros(len(F), bool), []
            for c in np.unique(L):
                t = L == c; v = P[F[t].ravel()]; lo, hi = v.min(0), v.max(0); s = hi - lo
                if any(inside(lo, hi, k) for k in KEEP.get(who, [])) and (s[2] > .8 or s[1] > .3 and s[0] < .1): spring |= t; keep &= ~t
                elif any(inside(lo, hi, k) for k in CUT[who]): keep &= ~t; cut.append(int(t.sum()))
            print(who, h.get('mat'), 'usunięte bryły', len(cut), 'trójkąty', sum(cut), 'resory', int(spring.sum())); sets = [('body', F[keep])] + ([('axle', F[spring])] if spring.any() else [])
        for name, G in sets:
            if not len(G): continue
            use, inv = np.unique(G, return_inverse=True); big = len(use) > 65535; r = dict(h, name=name, verts=len(use), count=int(G.size), pos=put(q[use]), nor=put(nor[use]), uv=put(uv[use]), idx=put(inv.reshape(-1).astype(np.uint32 if big else np.uint16)))
            if 'big' in h or big: r['big'] = big
            H.append(r)
    d['parts'] = H; d['bin'] = base64.b64encode(B).decode(); json.dump(d, open(f, 'w'), indent=1)
