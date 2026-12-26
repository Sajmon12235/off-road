#!/usr/bin/env python3
"""Robi z nagrań silników równe pętle do gry. Użycie: python3 tools/nagrania.py diesel.wav benzyna.wav game   (mono, 44,1 kHz)
Rozpędzanie w nagraniu jest prostowane do stałej wysokości dźwięku, a potem sklejane w pętlę bez szwu."""
import sys, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt, resample_poly
SR, OUT = 44100, 22050
load = lambda p: wavfile.read(p)[1].astype(float) / 32768
def track(x, t0, t1, f0, f1, w=.16):
    """wysokość dźwięku (Hz) od t0 do t1, szukana wokół prostej f0..f1 i poprawiana na bieżąco"""
    T, F, f = np.arange(t0, t1, .01), [], f0; n = 1 << 15; q = np.fft.rfftfreq(n, 1 / SR)
    for t in T:
        a = int((t - .06) * SR); s = np.zeros(int(.12 * SR)); b = x[max(a, 0):a + len(s)]; s[:len(b)] = b; S = np.abs(np.fft.rfft(s * np.hanning(len(s)), n)); g = f0 * (f1 / f0) ** ((t - t0) / (t1 - t0)); c = .6 * f + .4 * g
        k = (q > c * (1 - w)) & (q < c * (1 + w)); f = q[k][np.argmax(S[k] * np.exp(-((q[k] / c - 1) / w) ** 2))]; F.append(f)
    F = np.convolve(np.pad(F, 4, 'edge'), np.ones(9) / 9, 'valid'); print(f'  {t0}-{t1}s', F[::max(1, len(F) // 8)].round()); return T, F
def straight(x, seg, target):
    T, F = track(x, *seg); t = np.arange(int(seg[0] * SR), int(seg[1] * SR)) / SR; ph = np.cumsum(np.interp(t, T, F)) / SR; m = int(ph[-1] / target * SR); return np.interp(np.interp(np.arange(m) / SR * target, ph, t), np.arange(len(x)) / SR, x)
def even(x, win=.09):
    e = np.sqrt(np.convolve(np.pad(x, int(win * SR), 'reflect') ** 2, np.hanning(int(win * SR) * 2 + 1) / np.hanning(int(win * SR) * 2 + 1).sum(), 'valid')); return x / (e[:len(x)] + .02 * e.max())
def weave(x, secs, seed=1, hop=.17, fade=.045):
    """dłuższy, niepowtarzalny materiał z krótkiego: kawałki dobierane tak, żeby fala pasowała na styku"""
    r = np.random.default_rng(seed); h, f = int(hop * SR), int(fade * SR); y = list(x[:h + f]); w = np.sin(np.linspace(0, np.pi / 2, f)) ** 2; last = 0
    while len(y) < (secs + .45) * SR + f:
        tail = np.array(y[-f:]); best = None
        for c in range(14):
            s = r.integers(0, len(x) - h - 2 * f - 700); if_ = np.correlate(x[s:s + f + 600], tail, 'valid'); k = int(np.argmax(if_)); v = if_[k] / (np.linalg.norm(x[s + k:s + k + f]) + 1e-9) - (.12 * np.linalg.norm(tail) if abs(s - last) < h / 2 else 0)
            if best is None or v > best[0]: best = (v, s + k)
        s = last = best[1]; y[-f:] = tail * (1 - w) + x[s:s + f] * w; y += list(x[s + f:s + f + h])
    return np.array(y)[int(.45 * SR):]                      # początek bywa niespokojny
def loop(x, fade=.06):
    f = int(fade * SR); n = len(x) - f - 900; c = np.correlate(x[n:n + f + 900], x[:f], 'valid'); n += int(np.argmax(c)); w = np.sin(np.linspace(0, np.pi / 2, f)) ** 2; y = x[:n].copy(); y[:f] = x[n:n + f] * (1 - w) + x[:f] * w; return y
def shelf(x, f, g): return x + sosfiltfilt(butter(2, f, 'hp', fs=SR, output='sos'), x) * g
def save(name, x, rms):
    x = sosfiltfilt(butter(2, 32, 'hp', fs=SR, output='sos'), np.tile(x, 3)); n = len(x) // 3; x = resample_poly(x, OUT, SR)[n // 2:n]; x = np.tanh(x * rms / np.sqrt((x ** 2).mean()) * 1.1) / 1.1
    wavfile.write(f'{sys.argv[3]}/{name}.wav', OUT, (np.clip(x, -1, 1) * 32000).astype(np.int16)); print(name, f'{len(x) / OUT:.2f}s szczyt {abs(x).max():.2f} szew {abs(x[0] - x[-1]) / np.abs(np.diff(x)).mean():.1f}x')
d, m = load(sys.argv[1]), load(sys.argv[2])
dd = even(d[int(.02 * SR):int(.72 * SR)]); base = weave(dd, 3.4)
soft = sosfiltfilt(butter(2, 850, 'lp', fs=SR, output='sos'), base)
save('diesel_off', loop(shelf(soft, 240, 2.2)), .19); save('diesel_on', loop(shelf(base, 380, 1.1)), .23)
save('benzyna_off', loop(shelf(weave(even(m[int(7.72 * SR):int(9.35 * SR)], .12), 3.2, 2, .3), 220, 2.6)), .19)                       # bieg jałowy, 82 Hz
save('benzyna_on', loop(weave(even(straight(m, (1.0, 1.9, 88, 140), 110)), 2.8, 3, .2)), .23)                             # rozpędzanie, dół: 110 Hz
save('benzyna_off2', loop(weave(even(straight(m, (3.5, 4.55, 198, 158), 150)), 2.8, 4, .22)), .19)                                             # schodzenie z obrotów: 150 Hz
save('benzyna_on2', loop(weave(even(straight(m, (2.35, 3.05, 135, 236), 180)), 2.8, 5, .17)), .24)                        # góra: 180 Hz
