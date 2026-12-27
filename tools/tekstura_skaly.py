#!/usr/bin/env python3
"""Bitmapy skały liczone od zera (bez cudzych zdjęć): game/skala.webp (kolor) i game/skala_n.webp (R,G normalna, B zacienienie szczelin).
Kafelkują się bez szwu. Użycie: python3 tools/tekstura_skaly.py game     (pip install numpy scipy opencv-python)"""
import pathlib, sys
import cv2, numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
S = 1024; out = pathlib.Path(sys.argv[1]); R = np.random.default_rng(41); Y, X = np.mgrid[0:S, 0:S].astype(float)
fx, fy = np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(S) * S); f = np.hypot(fx, fy); f[0, 0] = 1
def noise(beta, lo=0, hi=1e9, ax=1., ay=1.):
    g = np.hypot(fx * ax, fy * ay); g[0, 0] = 1; a = g ** (-beta / 2) * (f >= lo) * (f <= hi); a[0, 0] = 0; n = np.fft.ifft2(np.fft.fft2(R.normal(size=(S, S))) * a).real; return (n - n.mean()) / n.std()
wrap = lambda im, dx, dy: map_coordinates(im, [(Y + dy) % S, (X + dx) % S], order=1, mode='grid-wrap')
def worley(n, warp):
    p = R.random((n, 2)) * S; P = np.concatenate([p + [i * S, j * S] for i in (-1, 0, 1) for j in (-1, 0, 1)]); wx, wy = noise(3, 2, 60) * warp, noise(3, 2, 60) * warp
    d, i = cKDTree(P).query(np.stack([Y + wy, X + wx], -1), k=2, workers=-1); return d[..., 1] - d[..., 0], R.random(n)[i[..., 0] % n]
big = noise(3.2, 1, 40); mid = noise(2.6, 4); fine = noise(1.7, 20)
e1, c1 = worley(26, 26); e2, c2 = worley(150, 13); e3, c3 = worley(1100, 5)       # bloki, odłamki, drobne ubytki
crack = np.clip(1 - e1 / 9, 0, 1) ** 1.5 * (.45 + .55 * (noise(3, 1, 12) > -.4)); chip = np.clip(1 - e2 / 6, 0, 1) ** 2 * (gaussian_filter((noise(3, 1, 10) > .1).astype(float), 6, mode='wrap'))
strata = np.sin((Y + mid * 16 + big * 26) / S * 2 * np.pi * 9) * .5 + np.sin((Y + mid * 9 + big * 26) / S * 2 * np.pi * 23) * .3
pits = np.clip(noise(1.2, 60, 200) - 1.5, 0, 1.5)
h = big * .55 + mid * .42 + fine * .16 + c1 * 1.5 + c2 * .75 + c3 * .28 + strata * .3 - crack * 2.3 - chip * 1.1 - pits * .5
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.15; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.15; l = np.sqrt(dx * dx + dy * dy + 1)
ao = np.ones((S, S))
for s, k in ((3, .22), (9, .24), (28, .2)): ao -= np.clip(gaussian_filter(h, s, mode='wrap') - h, 0, 2.2) * k
ao = np.clip(ao, .12, 1)
t = np.clip(.5 + big * .1 + mid * .09 + fine * .06 + (c1 - .5) * .22 + (c2 - .5) * .16 + (c3 - .5) * .07 + strata * .07, 0, 1)[..., None]
col = np.array([.30, .285, .27]) * (1 - t) + np.array([.66, .635, .60]) * t
iron = np.clip(noise(3, 1, 30) * .5 - .25 + strata * .25, 0, 1)[..., None]; col = col * (1 - iron * .5) + np.array([.52, .39, .27]) * iron * .5         # rdzawe zacieki
sp = R.random((S, S)); sp = gaussian_filter(sp, .7, mode='wrap'); sp = (sp - sp.mean()) / sp.std(); col *= (1 + np.clip(sp, -2.5, 2.5) * .055)[..., None]              # ziarno minerałów
li, lc = worley(420, 5); lich = np.clip((noise(3, 2, 30) - .75) * 2, 0, 1) * (lc > .5) * np.clip(li / 5, 0, 1) * np.clip(.5 + fine * .5, 0, 1); col = col * (1 - lich[..., None] * .55) + np.array([.62, .64, .52]) * lich[..., None] * .55   # porosty
col *= (.45 + .55 * ao)[..., None]; col = np.clip(col, 0, 1); print('średnia barwa', col.mean((0, 1)))
cv2.imwrite(str(out / 'skala.webp'), np.round(col[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
n = np.stack([ao, .5 + dy / l * .5, .5 - dx / l * .5], -1); cv2.imwrite(str(out / 'skala_n.webp'), np.round(np.clip(n, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
