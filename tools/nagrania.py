#!/usr/bin/env python3
"""Robi z nagrań silników równe pętle do gry. Użycie: python3 tools/nagrania.py diesel1.wav diesel2.wav game benzyna1.wav benzyna2.wav opony1.wav opony2.wav   (mono, 44,1 kHz)
Każde nagranie daje cztery pętle: niskie i wysokie obroty, bez gazu i z gazem. Niskie to samo nagranie z wyrównaną wysokością i szwem
dobranym do fali, wysokie to te same cykle silnika ułożone gęściej, więc auto nie brzmi jak przyspieszona taśma."""
import json, subprocess, sys, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt
SR = 44100
load = lambda p: wavfile.read(p)[1].astype(float) / 32768
def track(x, f, w=.13):
    """okres pracy silnika co 50 ms, z autokorelacji wokół f Hz, wygładzony"""
    y = sosfiltfilt(butter(2, [30, 450], 'bp', fs=SR, output='sos'), x); T = np.arange(.15, len(x) / SR - .15, .05); C = []; k = np.arange(int(SR / f / (1 + w)), int(SR / f / (1 - w)))
    for t in T: a = int((t - .15) * SR); z = y[a:a + int(.3 * SR)]; n = len(z); F = np.fft.rfft(z, 2 * n); C.append(np.fft.irfft(abs(F) ** 2)[k] / (n - k)); C[-1] = C[-1] / (abs(C[-1]).max() + 1e-9)
    C = np.array(C); D = np.zeros_like(C); B = np.zeros(C.shape, int); D[0] = C[0]; K = np.arange(len(k))          # najgładsza ścieżka przez całe nagranie
    for i in range(1, len(C)): M = D[i - 1][None] - .004 * abs(K[:, None] - K[None]) ** 1.2; B[i] = M.argmax(1); D[i] = C[i] + M.max(1)
    p = [int(D[-1].argmax())]
    for i in range(len(C) - 1, 0, -1): p.append(B[i][p[-1]])
    F = SR / k[np.array(p[::-1])]; F = np.convolve(np.pad(F, 3, 'edge'), np.ones(7) / 7, 'valid'); print('  obroty (Hz)', F[::max(1, len(F) // 10)].round(1)); return T, F
def straight(x, f): T, F = track(x, f); t = np.arange(len(x)) / SR; ph = np.cumsum(np.interp(t, T, F)) / SR; m = int(ph[-1] / f * SR); return np.interp(np.interp(np.arange(m) / SR * f, ph, t), t, x)
def even(x, win=.35): w = np.hanning(int(win * SR) * 2 + 1); n = len(x) + 2 * int(win * SR); e = np.sqrt(np.fft.irfft(np.fft.rfft(np.pad(x, int(win * SR), 'reflect') ** 2, 2 * n) * np.fft.rfft(w / w.sum(), 2 * n))[2 * int(win * SR):][:len(x)].clip(0)); return x / (e + .05 * e.max())
def loop(x, fade=.6):
    """długa pętla z nieruszonego nagrania: koniec przechodzi w początek tam, gdzie fale najlepiej do siebie pasują"""
    n = int(fade * SR); head = x[:n]; lo = sosfiltfilt(butter(2, 500, 'lp', fs=SR, output='sos'), x); best = max(range(len(x) - n - int(1.2 * SR), len(x) - n), key=lambda s: 0 if s % 8 else np.dot(lo[s:s + n:8], lo[:n:8])); c = np.corrcoef(lo[best:best + n], lo[:n])[0, 1]
    t = np.linspace(0, np.pi / 2, n); a, b = np.cos(t), np.sin(t); g = 1 / np.sqrt(1 + 2 * a * b * max(np.corrcoef(x[best:best + n], head)[0, 1], 0)); y = x[:best].copy(); y[:n] = (x[best:best + n] * a + head * b) * g; print(f'  pętla {best / SR:.2f}s, zgodność szwu {c:.2f}'); return y
def higher(x, f, q, secs, seed):
    """pojedyncze zapłony wycięte w tej samej fazie i ułożone q razy gęściej: obroty rosną, a barwa silnika zostaje"""
    r = np.random.default_rng(seed); P = SR / f; n = int(P); low = sosfiltfilt(butter(2, 400, 'lp', fs=SR, output='sos'), x); ref = low[int(P * 9):int(P * 9) + n]; M = []; s = 0
    for _ in range(4):                                      # wzorzec zapłonu uśredniany z całego nagrania
        M = []; s = P * 3
        while s < len(x) - 5 * P: a = int(s - P * .3); z = low[a:a + n + int(P * .6)]; c = np.correlate(z, ref, 'valid') / (np.sqrt(np.convolve(z ** 2, np.ones(n), 'valid')) + 1e-9); m = a + int(c.argmax()); M.append(m); s = .7 * m + .3 * s + P
        ref = np.mean([low[m:m + n] for m in M], 0)
    O = P / q; K = int(secs * SR / O); N = int(round(K * O)); h = int(P * .95); w = np.hanning(2 * h + 1)[:-1]; y = np.zeros(N + 4 * h); k = 0
    for i in range(K):
        a = int(round(i * O)); m = M[k]; g = x[m - h // 2:m - h // 2 + 2 * h]; y[a:a + 2 * h] += g * w * (1 + r.normal() * .04); k = k + 1 if r.random() < .93 else int(r.integers(len(M)))
        if k >= len(M): k = int(r.integers(len(M) // 4))
    y[:len(y) - N] += y[N:]; return y[:N]
def weave(x, f, secs, seed, fade=.12):
    """długa pętla z sekundowych fragmentów w losowej kolejności; miejsca cięcia dobrane do fali, żeby nie było ich słychać"""
    r = np.random.default_rng(seed); n = int(fade * SR); P = int(SR / f); low = sosfiltfilt(butter(2, 500, 'lp', fs=SR, output='sos'), x); t = np.linspace(0, np.pi / 2, n); a, b = np.cos(t), np.sin(t); cur = int(r.integers(P, SR)); first = cur; y = np.zeros(0); hist = []
    def fit(want, s): z = low[s - P:s + P + n]; c = np.correlate(z, want, 'valid') / (np.sqrt(np.convolve(z ** 2, np.ones(n), 'valid')) + 1e-9); return s - P + int(c.argmax()), c.max()
    def glue(u, v): return (u * a + v * b) / np.sqrt(1 + 2 * a * b * max(np.corrcoef(u, v)[0, 1], 0))
    head = None
    while len(y) < secs * SR:
        L = int((.8 + r.random() * .7) * SR); L = min(L, len(x) - cur - n - 1); seg = x[cur:cur + L].copy()
        if head is not None: seg[:n] = glue(head, seg[:n])
        y = np.concatenate([y, seg]); head = x[cur + L:cur + L + n]; want = low[cur + L:cur + L + n]
        if len(y) >= secs * SR: break
        cur = max((fit(want, int(r.integers(P + 1, len(x) - 2 * SR))) for _ in range(14)), key=lambda q: q[1] - .5 * any(abs(q[0] - h) < SR * .5 for h in hist[-3:]))[0]; hist.append(cur)
    z = low[first:first + n]; e = len(y); tail = [(np.dot(y[e - n - k:e - k], z) / np.linalg.norm(y[e - n - k:e - k]), k) for k in range(0, 2 * P, 4)]; k = max(tail)[1]; y = y[:e - k]; y[:n] = glue(y[-n:], y[:n]); return y[:-n]
def shelf(x, f, g): return x + sosfiltfilt(butter(2, f, 'hp', fs=SR, output='sos'), x) * g
def dull(x, f): return .8 * sosfiltfilt(butter(1, f, 'lp', fs=SR, output='sos'), x) + .2 * x
def save(name, x, rms):
    """MP3 z zapasem na początku i na końcu: gra zapętla środek (od 0,5 s), więc nie słychać przerwy kodeka"""
    x = sosfiltfilt(butter(2, 32, 'hp', fs=SR, output='sos'), np.tile(x, 3))[len(x):2 * len(x)]; x = np.tanh(x * rms / np.sqrt((x ** 2).mean()) * 1.1) / 1.1; L = len(x) / SR; y = np.concatenate([x[-SR // 2:], x, x[:SR // 2]])
    wavfile.write('/tmp/p.wav', SR, (np.clip(y, -1, 1) * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/p.wav', '-ar', '32000', '-b:a', '80k', f'{sys.argv[3]}/{name}.mp3'], check=True); LEN[name] = round(L, 5); print(name, f'{L:.2f}s szczyt {abs(x).max():.2f} szew {abs(x[0] - x[-1]) / np.abs(np.diff(x)).mean():.1f}x')
LEN = {}
#            nagranie, od i do której sekundy, zapłony na sekundę
SRC = {'diesel1': (sys.argv[1], 4.3, 15, 67), 'diesel2': (sys.argv[2], 0, 15, 55), 'benzyna1': (sys.argv[4], .5, 9.5, 40), 'benzyna2': (sys.argv[5], .3, 9.6, 47)}
for n, (id, (p, t0, t1, f)) in enumerate(SRC.items(), 1):
    print(id); x = straight(even(load(p)[int(t0 * SR):int(t1 * SR)]), f); lo = loop(x); g = id[0] == 'b'; hi = weave(x, f, 15 + n, n) if g else higher(x, f, 1.7, 12.3 + n * .6, n)      # w benzynowych słychać co drugi zapłon mocniej, więc wysokie obroty to po prostu szybsze nagranie
    save(f'{id}_off', dull(lo, 1500 if g else 1100), .19); save(f'{id}_on', shelf(lo, 500, .35), .23); save(f'{id}_off2', dull(hi, 1900 if g else 1500), .19); save(f'{id}_on2', shelf(hi, 600, .4), .24)
# opony na ziemi: nagrania to przejazdy obok mikrofonu, więc bierzemy środek, wyrównujemy głośność i mieszamy krótkie kawałki
def roll(x, secs, seed):
    r = np.random.default_rng(seed); x = even(sosfiltfilt(butter(2, 85, 'hp', fs=SR, output='sos'), x), .12); n = int(.09 * SR); a = np.sin(np.linspace(0, np.pi / 2, n)); N = int(secs * SR); y = np.zeros(N); p = 0; hist = []
    while p < N:
        L = min(int((.28 + r.random() * .4) * SR), N - p) if N - p > .9 * SR else N - p; q = 1 + (r.random() - .5) * .14; s = max((int(r.integers(0, len(x) - (L + n) * q - 2)) for _ in range(8)), key=lambda s: min([abs(s - h) for h in hist[-3:]] or [0])); hist.append(s)
        g = np.interp(s + np.arange(L + n) * q, np.arange(len(x)), x) * (1 + r.normal() * .06); g[:n] *= a; g[-n:] *= a[::-1]; np.add.at(y, (p + np.arange(L + n)) % N, g); p += L
    return y
for n, (p, t0, t1) in enumerate([(sys.argv[6], 1.45, 3.5), (sys.argv[7], 3.0, 5.0)], 1): save(f'opony{n}', roll(load(p)[int(t0 * SR):int(t1 * SR)], 12.4 + n, n), .2)
print('const LEN =', json.dumps(LEN).replace('"', "").replace('{', '{ ').replace('}', ' }') + ';')
