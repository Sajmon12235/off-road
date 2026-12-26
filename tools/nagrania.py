#!/usr/bin/env python3
"""Robi z nagrań silników równe pętle do gry. Użycie: python3 tools/nagrania.py diesel.wav benzyna.wav game   (mono, 44,1 kHz)
Rozpędzanie w nagraniu jest prostowane do stałej wysokości dźwięku, a potem sklejane w pętlę bez szwu."""
import json, subprocess, sys, numpy as np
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
def cycles(x, lo, hi):
    """najlepszy okres powtarzania (cykl silnika) między lo a hi sekund"""
    y = x - x.mean(); n = len(y); F = np.fft.rfft(y, 2 * n); a = np.fft.irfft(F * np.conj(F))[:n] / (n - np.arange(n)); k = np.arange(int(lo * SR), int(hi * SR)); b = k[np.argmax(a[k])]; print(f'  cykl {b / SR * 1000:.1f} ms, podobieństwo {a[b] / a[0]:.2f}'); return int(b)
def spin(x, secs, lo, hi, seed):
    """Pętla z pojedynczych cykli silnika w losowej kolejności. Każdy cykl nachodzi na następny, a miejsce cięcia jest dobrane tak,
    żeby fala pasowała. Sąsiednie cykle idą po kolei tylko przez chwilę, więc ucho nie znajduje powtarzającego się wzoru."""
    r = np.random.default_rng(seed); H = cycles(x, lo, hi); K = int(secs * SR / H); w = np.hanning(2 * H + 1)[:-1]; y = np.zeros(K * H); top = len(x) - 3 * H; ref = x[int(top * .4):int(top * .4) + 2 * H]
    # znaczniki początku cykli: wszystkie w tej samej fazie co wzorzec
    marks = []; s = 0
    while s < top: c = np.correlate(x[s:s + 3 * H - 1], ref, 'valid') / (np.sqrt(np.convolve(x[s:s + 3 * H - 1] ** 2, np.ones(2 * H), 'valid')) + 1e-9); marks.append((s + int(np.argmax(c)), c.max())); s += max(H // 3, 1)
    best = max(m[1] for m in marks); M = sorted({m[0] for m in marks if m[1] > best * .55}); print('  różnych cykli', len(M)); recent = []; cur = 0
    for k in range(K):
        nxt = [i for i, m in enumerate(M) if abs(m - (M[cur] + H)) < H * .12]
        cur = nxt[0] if nxt and r.random() < .6 else int(r.choice([i for i in range(len(M)) if i not in recent[-min(6, len(M) // 2):]] or [0])); recent.append(cur)
        g = x[M[cur]:M[cur] + 2 * H] * w * (1 + r.normal() * .05); a = k * H; e = min(len(y), a + 2 * H); y[a:e] += g[:e - a]; y[:2 * H - (e - a)] += g[e - a:]
    return y
def grain(x, secs, hop, seed, look=.013):
    """Dla dźwięku bez wyraźnego cyklu (diesel, bieg jałowy): krótkie ziarna z losowych miejsc nagrania, każde dosunięte tak,
    żeby pasowało do końcówki poprzedniego. Do tego powolne, losowe zmiany tempa i jasności, jak w prawdziwym silniku."""
    r = np.random.default_rng(seed); H = int(hop * SR); K = int(secs * SR / H); w = np.hanning(2 * H + 1)[:-1]; y = np.zeros(K * H); S = int(look * SR); hist = []; pos = S
    src = [x] + [np.interp(np.arange(0, len(x) - 2, q), np.arange(len(x)), x) for q in (.985, 1.015, .97, 1.03)]; cur = src[0]
    for k in range(K):
        want = cur[pos + H:pos + 2 * H]; best = None
        for c in range(10):
            z = src[r.integers(len(src))]; s = int(r.integers(S, len(z) - 3 * H - S)); a = z[s - S:s + S + H]; cc = np.correlate(a, want, 'valid') / (np.sqrt(np.convolve(a ** 2, np.ones(H), 'valid')) * np.linalg.norm(want) + 1e-9); i = int(np.argmax(cc)); v = cc[i] - .25 * sum(abs(s - h) < H * .7 for h in hist[-5:]) + r.random() * .12
            if best is None or v > best[0]: best = (v, z, s - S + i)
        _, cur, pos = best; hist.append(pos); g = cur[pos:pos + 2 * H] * w * (1 + r.normal() * .06); a = k * H; e = min(len(y), a + 2 * H); y[a:e] += g[:e - a]; y[:2 * H - (e - a)] += g[e - a:]
    hi = sosfiltfilt(butter(1, 500, 'hp', fs=SR, output='sos'), y); t = np.linspace(0, 2 * np.pi, len(y)); m = sum(r.normal() * np.sin(t * q + r.random() * 6) for q in range(2, 15)) / 3.6; return y + hi * .28 * m
def shelf(x, f, g): return x + sosfiltfilt(butter(2, f, 'hp', fs=SR, output='sos'), x) * g
def save(name, x, rms):
    """MP3 z zapasem na początku i na końcu: gra zapętla środek (od 0,5 s), więc nie słychać przerwy kodeka"""
    x = sosfiltfilt(butter(2, 32, 'hp', fs=SR, output='sos'), np.tile(x, 3))[len(x):2 * len(x)]; x = np.tanh(x * rms / np.sqrt((x ** 2).mean()) * 1.1) / 1.1; L = len(x) / SR; y = np.concatenate([x[-SR // 2:], x, x[:SR // 2]])
    wavfile.write('/tmp/p.wav', SR, (np.clip(y, -1, 1) * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/p.wav', '-ar', '32000', '-b:a', '72k', f'{sys.argv[3]}/{name}.mp3'], check=True); LEN[name] = round(L, 5); print(name, f'{L:.2f}s szczyt {abs(x).max():.2f} szew {abs(x[0] - x[-1]) / np.abs(np.diff(x)).mean():.1f}x')
LEN = {}
d, m = load(sys.argv[1]), load(sys.argv[2])
dd = even(d[int(.02 * SR):int(.8 * SR)], .05); soft = shelf(sosfiltfilt(butter(2, 850, 'lp', fs=SR, output='sos'), dd), 240, 2.2)
save('diesel_off', grain(soft, 12.6, .061, 1), .19); save('diesel_on', grain(shelf(dd, 380, 1.1), 13.7, .053, 2), .23)
save('benzyna_off', grain(shelf(even(m[int(7.72 * SR):int(9.35 * SR)], .12), 220, 2.6), 12.1, .071, 3), .19)      # bieg jałowy, 82 Hz
save('benzyna_on', spin(even(straight(m, (1.0, 1.9, 88, 140), 110)), 11.3, .03, .06, 4), .23)                             # rozpędzanie, dół: 110 Hz
save('benzyna_off2', spin(even(straight(m, (3.5, 4.55, 198, 158), 150)), 12.9, .025, .05, 5), .19)                        # schodzenie z obrotów: 150 Hz
save('benzyna_on2', spin(even(straight(m, (2.35, 3.05, 135, 236), 180)), 13.3, .02, .045, 6), .24)                        # góra: 180 Hz
print('const LEN =', json.dumps(LEN).replace('"', "").replace('{', '{ ').replace('}', ' }') + ';')
