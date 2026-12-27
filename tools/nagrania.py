#!/usr/bin/env python3
"""Robi pętle silnika benzynowego z nagrania „E-type Jaguar, car engine, rev, idle, mono.wav” (Dan_AudioFile, freesound.org/s/614700, CC BY 4.0).
Użycie: ffmpeg -i nagranie.wav -ac 1 -ar 44100 j.wav; python3 tools/nagrania.py j.wav game
Bieg jałowy i przegazówka są prostowane do stałej wysokości, wyrównywane i sklejane w długie pętle bez szwu."""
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
def weave(x, f, secs, seed, fade=.12, lo=.8, hi=1.5):
    """długa pętla z fragmentów w losowej kolejności; miejsca cięcia dobrane do fali, żeby nie było ich słychać"""
    r = np.random.default_rng(seed); n = int(fade * SR); P = int(SR / f); low = sosfiltfilt(butter(2, 500, 'lp', fs=SR, output='sos'), x); t = np.linspace(0, np.pi / 2, n); a, b = np.cos(t), np.sin(t); cur = int(r.integers(P, len(x) // 3)); first = cur; y = np.zeros(0); hist = []
    def fit(want, s): z = low[s - P:s + P + n]; c = np.correlate(z, want, 'valid') / (np.sqrt(np.convolve(z ** 2, np.ones(n), 'valid')) + 1e-9); return s - P + int(c.argmax()), c.max()
    def glue(u, v): return (u * a + v * b) / np.sqrt(1 + 2 * a * b * max(np.corrcoef(u, v)[0, 1], 0))
    head = None
    while len(y) < secs * SR:
        L = int((lo + r.random() * (hi - lo)) * SR); L = min(L, len(x) - cur - n - 1); seg = x[cur:cur + L].copy()
        if head is not None: seg[:n] = glue(head, seg[:n])
        y = np.concatenate([y, seg]); head = x[cur + L:cur + L + n]; want = low[cur + L:cur + L + n]
        if len(y) >= secs * SR: break
        cur = max((fit(want, int(r.integers(P + 1, len(x) - n - int(hi * SR) - 2))) for _ in range(40)), key=lambda q: q[1] - .5 * any(abs(q[0] - h) < SR * lo * .6 for h in hist[-3:]))[0]; hist.append(cur)
    z = low[first:first + n]; e = len(y); tail = [(np.dot(y[e - n - k:e - k], z) / np.linalg.norm(y[e - n - k:e - k]), k) for k in range(0, 2 * P, 4)]; k = max(tail)[1]; y = y[:e - k]; y[:n] = glue(y[-n:], y[:n]); return even(np.tile(y[:-n], 3), .06)[len(y) - n:2 * (len(y) - n)]
def shelf(x, f, g): return x + sosfiltfilt(butter(2, f, 'hp', fs=SR, output='sos'), x) * g
def dull(x, f): return .8 * sosfiltfilt(butter(1, f, 'lp', fs=SR, output='sos'), x) + .2 * x
def save(name, x, rms):
    """MP3 z zapasem na początku i na końcu: gra zapętla środek (od 0,5 s), więc nie słychać przerwy kodeka"""
    x = sosfiltfilt(butter(2, 32, 'hp', fs=SR, output='sos'), np.tile(x, 3))[len(x):2 * len(x)]; x = np.tanh(x * rms / np.sqrt((x ** 2).mean()) * 1.1) / 1.1; L = len(x) / SR; y = np.concatenate([x[-SR // 2:], x, x[:SR // 2]])
    wavfile.write('/tmp/p.wav', SR, (np.clip(y, -1, 1) * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/p.wav', '-ar', '32000', '-b:a', '80k', f'{sys.argv[2]}/{name}.mp3'], check=True); LEN[name] = round(L, 5); print(name, f'{L:.2f}s szczyt {abs(x).max():.2f} szew {abs(x[0] - x[-1]) / np.abs(np.diff(x)).mean():.1f}x')
LEN = {}
j = load(sys.argv[1]); idle = straight(even(j[int(4.5 * SR):int(13.9 * SR)]), 33.6); rev = straight(even(j[int(16.55 * SR):int(18.3 * SR)], .2), 103)      # zapłony na sekundę: ok. 670 i 2060 obr./min w rzędowej szóstce
a, b = weave(idle, 33.6, 14, 1), weave(rev, 103, 12, 2, .05, .22, .5)
save('jaguar_off', dull(a, 1700), .19); save('jaguar_on', shelf(a, 420, .6), .22); save('jaguar_off2', dull(b, 1500), .19); save('jaguar_on2', b, .24)
print('const LEN =', json.dumps(LEN).replace('"', "").replace('{', '{ ').replace('}', ' }') + ';')
