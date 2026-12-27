// Skały: kształty liczone z przeciętych płaszczyzn, siatki wysokości dla kół i spis głazów w terenie. Bez three.js, żeby dało się to sprawdzić w node.
import { HALF, clamp, smooth, lerp, rng, noise, fbm } from './terrain.js';

const RAD = Math.PI / 180, LOW = -1.05, W = 1.9, M = 80;          // LOW: spód (zawsze w ziemi), W: połowa boku siatki wysokości, M: jej podział
// bryła: płaszczyzny [azymut, nachylenie ściany od poziomu, odległość przy ziemi], do tego wierzch [wysokość, pochylenie, azymut] i środek
const K = [
  [{ top: [.62, 9, 40], w: [[0, 66, 1.2], [62, 52, 1.25], [118, 70, 1.05], [180, 58, 1.2], [235, 74, 1.05], [300, 48, 1.3]] }],
  [{ top: [.6, 5, 200], w: [[10, 27, 1.5], [75, 62, 1.05], [135, 74, 1.1], [190, 68, 1.15], [260, 60, 1.05], [320, 50, 1.3]] }],
  [{ top: [.7, 13, 120], w: [[20, 78, 1.0], [95, 58, 1.15], [160, 42, 1.35], [215, 80, 1.0], [290, 64, 1.1]] }, { top: [.34, 6, 300], w: [[330, 46, 1.45], [40, 60, 1.3], [110, 66, 1.0], [250, 62, 1.35]] }],
  [{ top: [.42, 7, 20], w: [[0, 33, 1.5], [70, 48, 1.3], [140, 36, 1.45], [200, 60, 1.3], [270, 40, 1.4]] }],
  [{ top: [.66, 8, 250], c: [.35, .15], w: [[30, 60, .8], [100, 70, .75], [170, 34, 1.3], [240, 64, .85], [310, 56, .9]] }, { top: [.44, 10, 80], c: [-.5, -.2], w: [[0, 60, .9], [80, 40, 1.0], [150, 62, .85], [215, 36, 1.0], [290, 66, .8]] }],
  [{ top: [.74, 18, 330], w: [[15, 72, .95], [80, 38, 1.35], [150, 76, .9], [205, 60, 1.05], [270, 80, .9], [330, 62, 1.05]] }, { top: [.36, 12, 160], w: [[45, 64, 1.35], [135, 50, 1.35], [225, 60, 1.4], [315, 44, 1.4]] }],
];
export const KINDS = K.length, RAMPS = [1, 3, 4, 2, 0];        // na duże głazy głównie kształty z łagodnym podjazdem

const planes = (b, r) => {
  const [cx, cz] = b.c || [0, 0], l = b.w.map(([a, s, d]) => { const y = Math.cos(s * RAD), h = Math.sin(s * RAD), n = [h * Math.cos(a * RAD), y, h * Math.sin(a * RAD)]; return [...n, d * h + n[0] * cx + n[2] * cz]; });
  const [h, s, a] = b.top, n = [Math.sin(s * RAD) * Math.cos(a * RAD), Math.cos(s * RAD), Math.sin(s * RAD) * Math.sin(a * RAD)]; l.push([...n, h * n[1] + n[0] * cx + n[2] * cz]);
  for (let i = 0; i < 13; i++) { const e = (22 + r() * 50) * RAD, q = r() * 6.283, m = [Math.sin(e) * Math.cos(q), Math.cos(e), Math.sin(e) * Math.sin(q)]; l.push([...m, ray(l, ...m) * (.93 + r() * .1)]); }   // odłupane krawędzie
  return l.filter(p => p[3] > .05);
};
const ray = (P, x, y, z) => { let q = 0; for (const p of P) { const k = (p[0] * x + p[1] * y + p[2] * z) / p[3]; if (k > 0) q += Math.pow(k, 30); } return q ? Math.pow(q, -1 / 30) : 9; };   // zaokrąglone krawędzie

// kula z trójkątów, dowolna gęstość, wspólne wierzchołki
function sphere(f) {
  const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], F = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const id = new Map(), P = [], I = []; const v = (a, b, c, i, j) => { const k = f - i - j, p = [0, 1, 2].map(n => (a[n] * i + b[n] * j + c[n] * k) / f), l = Math.hypot(...p), q = p.map(x => x / l), s = q.map(x => Math.round(x * 1e4)).join(); let n = id.get(s); if (n === undefined) { id.set(s, n = P.length); P.push(q); } return n; };
  for (let k = 0; k < 60; k += 3) { const [a, b, c] = [V[F[k]], V[F[k + 1]], V[F[k + 2]]]; for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) { I.push(v(a, b, c, i + 1, j), v(a, b, c, i, j + 1), v(a, b, c, i, j)); if (j < f - i - 1) I.push(v(a, b, c, i + 1, j), v(a, b, c, i + 1, j + 1), v(a, b, c, i, j + 1)); } }
  return { P, I };
}
export function shape(kind, f) {                                // { pos, nor, ao, idx }
  const R0 = rng(kind * 31 + 7), B = K[kind].map(b => planes(b, R0)), S = sphere(f), n = S.P.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), ao = new Float32Array(n), o = kind * 17.3;
  for (let i = 0; i < n; i++) {
    let [x, y, z] = S.P[i]; const u = fbm(x * 2.1 + o, z * 2.1 + y * 1.7 - o, 3) * .1, v = fbm(z * 2.1 - o, y * 2.4 + x * 1.3 + o, 3) * .1; const X = x + u, Z = z + v, l = Math.hypot(X, y, Z);   // lekko pogięte ściany
    const R = B.map(b => ray(b, X / l, y / l, Z / l)).sort((a, b) => b - a); let r = R[0], c = 0; if (R[1]) c = Math.exp(-(R[0] - R[1]) * 14);                // styk dwóch brył: ciemna szczelina
    const h = r * y, cr = 1 - Math.min(1, Math.abs(fbm(x * 2.3 - o + h, z * 2.3 + y * 2.6 + o, 2)) * 9), st = Math.sin(h * 21 + fbm(x * 2 + o, z * 2, 2) * 5), g = noise(x * 6 + o, z * 6 + y * 7);
    const up = smooth(.93, .75, y);                             // wierzch gładszy niż boki
    r *= 1 - cr * cr * .075 - c * .05 + st * .02 * up + g * .026 + fbm(x * 3 - o, y * 3 + z * 3, 2) * .05;
    if (r * y < LOW) r = LOW / y; const q = Math.hypot(x, z) * r; if (q > W - .06) r *= (W - .06) / q;
    pos[i * 3] = x * r; pos[i * 3 + 1] = y * r; pos[i * 3 + 2] = z * r; ao[i] = clamp(1 - cr * cr * .4 - c * .35 + (st - 1) * .05 * up + g * .1, .3, 1.1);
  }
  const idx = []; for (let k = 0; k < S.I.length; k += 3) { const t = [S.I[k], S.I[k + 1], S.I[k + 2]]; if (t.some(a => pos[a * 3 + 1] > LOW + .02)) idx.push(...t); }
  for (let k = 0; k < idx.length; k += 3) { const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], e = [0, 1, 2].map(i => pos[b + i] - pos[a + i]), g = [0, 1, 2].map(i => pos[c + i] - pos[a + i]), m = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; for (const v of [a, b, c]) for (let i = 0; i < 3; i++) nor[v + i] += m[i]; }
  for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  return { pos, nor, ao, idx };
}
function grid({ pos, idx }) {                                   // wysokość wierzchu bryły w siatce M×M
  const h = new Float32Array(M * M).fill(LOW), q = 2 * W / (M - 1);
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3], ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2], D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-9) continue;
    const I = v => (v + W) / q; for (let j = Math.ceil(I(Math.min(az, bz, cz))); j <= I(Math.max(az, bz, cz)); j++) for (let i = Math.ceil(I(Math.min(ax, bx, cx))); i <= I(Math.max(ax, bx, cx)); i++) {
      const x = i * q - W, z = j * q - W, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const y = u * pos[a + 1] + v * pos[b + 1] + (1 - u - v) * pos[c + 1]; if (y > h[j * M + i]) h[j * M + i] = y;
    }
  }
  return h;
}

export class Rocks {
  constructor(f = 13) { this.near = K.map((_, i) => shape(i, f)); this.H = this.near.map(grid); this.list = []; this.cells = new Map(); }
  key(x, z) { return Math.floor((x + HALF) / 8) * 4096 + Math.floor((z + HALF) / 8); }
  add(x, y, z, s, sy, a, kind) { const o = { x, y, z, s, sy, a, kind, c: Math.cos(a), n: Math.sin(a), H: this.H[kind], R: W * s }, k = this.key(x, z); this.list.push(o); (this.cells.get(k) || this.cells.set(k, []).get(k)).push(o); return o; }
  shape(o) { o.c = Math.cos(o.a); o.n = Math.sin(o.a); const k = this.key(o.x, o.z); (this.cells.get(k) || this.cells.set(k, []).get(k)).push(o); return o; }      // kłoda, płyta, garb (places.js): wierzch liczy o.f
  drop(ok) { const go = new Set(this.list.filter(o => !ok(o))); if (!go.size) return; this.list = this.list.filter(o => !go.has(o)); for (const [k, l] of this.cells) this.cells.set(k, l.filter(o => !go.has(o))); }
  around(x, z, r, out = []) { out.length = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = this.cells.get(this.key(x + i * 8, z + j * 8)); if (l) for (const o of l) if (Math.hypot(o.x - x, o.z - z) < r + o.R) out.push(o); } return out; }
}
export function top(o, x, z) {                                  // wierzch jednego głazu w punkcie świata; -1e9 poza nim
  if (o.f) return o.f(o, x, z); const X = x - o.x, Z = z - o.z, u = ((X * o.c - Z * o.n) / o.s + W) * (M - 1) / (2 * W), v = ((X * o.n + Z * o.c) / o.s + W) * (M - 1) / (2 * W), i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= M - 1 || j >= M - 1) return -1e9;
  const H = o.H, k = j * M + i, h = lerp(lerp(H[k], H[k + 1], u - i), lerp(H[k + M], H[k + M + 1], u - i), v - j); return h <= LOW + .01 ? -1e9 : o.y + h * o.sy;
}
export function tops(l, x, z) { let h = -1e9; for (const o of l) h = Math.max(h, top(o, x, z)); return h; }
