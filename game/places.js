// Nowe miejsca (wersja 4.0): wąwóz z mostem, tor przeszkód, bród, ruiny na wzgórzu, punkt widokowy oraz drobiazgi krajobrazu.
// Dokładane na gotowy świat, po wszystkich losowaniach, więc nic starego się nie przesuwa. Czysta logika bez three.js.
import { HALF, STEP, N, V, WATER, clamp, smooth, lerp, rng, noise, fbm } from './terrain.js';
import { KINDS } from './rocks.js';

export const TOR = { x: -10, z: -190, y: 14, w: 50, h: 23, a: -178, b: -202 };       // a, b: osie dwóch prostych toru
export const FORT = { x: -262, z: 172, y: 13, r: 16 };
export const BRIDGE = { x0: 102.5, x1: 124.5, z: -238, y: 20.65, w: 2.05 };
export const NEW_SITES = [
  ['tor', 'Tor przeszkód', -57, -190, 'track'], ['punkt', 'Punkt widokowy', -21, -250, 'view'], ['most', 'Most nad wąwozem', 93, -235.5, 'bridge'],
  ['wawoz', 'Wąwóz', 117, -259, 'gorge'], ['brod', 'Bród', -9, 297, 'ford'], ['ruiny', 'Ruiny', -262, 172, 'ruin'],
];
// [x, z, wysokość]; bez wysokości: po gruncie
const GORGE = [[120, -130], [119, -150], [117, -172], [122, -195], [126, -212, 13.7], [118, -228, 13.2], [112.5, -242, 12.8], [117, -258, 12.5], [114, -274, 12.4], [106, -292, 12.6], [101, -312, 11.6], [97, -335, 9.6], [92, -357]];
const TRAILS = [
  [[-62, -83], [-61, -100], [-60, -122], [-59, -150], [-58, -172, 14], [-57, -190, 14]],
  [[36, -190, 14], [46, -202, 13.4], [58, -214, 14.8], [72, -224, 17.3], [86, -232, 19.9], [97, -237, 20.6], [105, -238, 20.6]],
  [[122, -238, 20.6], [131, -238, 20.6], [146, -231, 19], [160, -222, 16.5], [165, -208, 14.6], [152, -197, 14.2], [136, -192, 14.2], [122, -190]],
  [[50, -206, 13.6], [36, -215, 13.8], [20, -226, 14.8], [6, -236, 17.4], [-8, -244, 19.6], [-21, -250, 20.8]],
  [[59, 296, 5.4], [46, 297, 4.1], [36, 298, 2.1], [28, 298, .45], [21, 297.5, -.42], [12, 297, -.46], [3, 297, -.42], [-4, 297, .35], [-20, 296, 1.5], [-35, 290, 2.7], [-48, 275, 3.7], [-56, 258, 5.4], [-61, 240, 5.6], [-60, 215], [-54, 195], [-48, 168]],
  [[-361, 178], [-335, 186, 3.9], [-312, 186, 4.3], [-299, 181, 6.2], [-287, 174.5, 9.8], [-277, 172, 12.7], [-266, 172, 13]],
];
const at = (i, j) => [i * STEP - HALF, j * STEP - HALF];
export function sculpt(t) {
  const h0 = t.h.slice(), r0 = t.rd.slice(), area = (x, z, r, f) => { for (let j = Math.max(1, Math.floor((z - r + HALF) / STEP)); j <= Math.min(N - 1, (z + r + HALF) / STEP); j++) for (let i = Math.max(1, Math.floor((x - r + HALF) / STEP)); i <= Math.min(N - 1, (x + r + HALF) / STEP); i++) f(j * V + i, ...at(i, j)); };
  // plac toru: równo, z jednym pochyłym odcinkiem
  const T = TOR; area(T.x, T.z, 72, (k, x, z) => { const d = Math.hypot(Math.max(0, Math.abs(x - T.x) - T.w), Math.max(0, Math.abs(z - T.z) - T.h)), s = smooth(15, 0, d); if (s) t.h[k] = lerp(t.h[k], T.y + bank(x, z), s); });
  // wzgórze pod ruinami
  const F = FORT; area(F.x, F.z, 60, (k, x, z) => { const d = Math.hypot(x - F.x, z - F.z) + noise(x * .07, z * .07) * 3 * smooth(F.r, F.r + 8, Math.hypot(x - F.x, z - F.z)), y = F.y - Math.max(0, d - F.r) * .5 + smooth(F.r + 6, F.r + 24, d) * 1.5; t.h[k] = d < F.r ? F.y : Math.max(t.h[k], y); });
  const lift = P => P.map(p => p.length > 2 ? p : [...p, t.height(p[0], p[1])]);
  for (const P of TRAILS) t.way(t.spline(lift(P), false), { flat: 2.6, R: 12, kind: 'spur', level: true });
  // wąwóz: płaskie dno i strome, nierówne ściany przecinające grań
  const G = t.way(t.spline(lift(GORGE), false), { flat: 2.8, R: 3, kind: 'spur', level: true });
  const D = new Map(); for (const p of G) if (p.z < -205 && p.z > -318) area(p.x, p.z, 24, (k, x, z) => { const d = Math.hypot(x - p.x, z - p.z), o = D.get(k); if (!o || d < o[0]) D.set(k, [d, p.y, x, z]); });
  for (const [k, [d, y, x, z]] of D) { const n = fbm(x * .09, z * .09, 3), w = 4.4 + n * 2.6, q = d - w, wall = y + noise(x * .5, z * .5) * .18 * smooth(2.4, 4, d) + (q > 0 ? q * (2.1 + n * 1.6) - smooth(3.2, 5, q) * 1.3 : 0); t.h[k] = Math.min(Math.max(t.h[k], q < 0 ? y - 1 : -99), wall); if (q < 0) t.h[k] = lerp(wall, t.h[k], smooth(w - 1, w, d)); }
  // odświeżenie podłoży tylko tam, gdzie coś się zmieniło
  const Q = 32; for (let b = 0; b < N; b += Q) for (let a = 0; a < N; a += Q) { let c = false; for (let j = Math.max(0, b - 1); j <= Math.min(N, b + Q) && !c; j++) for (let i = Math.max(0, a - 1); i <= Math.min(N, a + Q); i++) { const k = j * V + i; if (t.h[k] !== h0[k] || t.rd[k] !== r0[k]) { c = true; break; } } if (c) t.paint(a, Math.min(N, a + Q - (a + Q < N ? 1 : 0)), b, Math.min(N, b + Q - (b + Q < N ? 1 : 0))); }
  // tor: proste z ubitej ziemi, między nimi trawa, a koleiny w błotnistej glinie
  area(T.x, T.z, 56, (k, x, z) => {
    if (Math.abs(z - T.z) > T.h + 4) return; const n = noise(x * .22, z * .22) * 1.2, lane = Math.min(Math.abs(z - T.a), Math.abs(z - T.b)), turn = x > 22 ? Math.abs(Math.hypot(x - 22, z - T.z) - 12) : 99, on = smooth(5.4, 3.8, Math.min(x < 24 ? lane : 99, turn) + n), rut = smooth(4, 2.6, Math.abs(z - T.b) + n * .5) * smooth(10, 8.4, Math.abs(x + 18) + n), q = k * 4;
    for (let i = 0; i < 4; i++) { t.y[q + i] = i === 2 ? Math.max(255 * on * (1 - rut), t.y[q + i] * (1 - on)) : t.y[q + i] * (1 - on); } if (on > .3) { t.w[q] = 255 * (1 - rut); t.w[q + 1] = t.w[q + 2] = 0; t.w[q + 3] = 255 * rut; t.soft[k] = 255 * rut * .3; }
  });
  t.field.perm = ruts(); t.field.clear();
  return { dh: (x, z) => { const k = t.idx(x, z); return t.h[k] - h0[k]; }, road: (x, z) => { const k = t.idx(x, z); return t.rd[k] < r0[k] - .1 ? t.rd[k] : 99; } };
}
const bank = (x, z) => clamp((TOR.b - z) * .29, -1.5, 1.5) * smooth(11.5, 7, Math.abs(x - 9)) * smooth(9.5, 5, Math.abs(z - TOR.b));     // przechył 16 stopni
const ruts = () => { const o = []; for (let i = 0; i < 80; i++) { const x = -10.5 - i * .19, s = i * .19, w = Math.sin(s * .55) * .3, d = .125 * smooth(0, 2, s) * smooth(15.2, 13, s) * (1 + .35 * Math.sin(s * 2.1)); if (d > .012) for (const e of [-1, 1]) o.push([x, TOR.b + w + e * .77, 1, 0, d, .2, .8, 0]); } return o; };

// ---------- rzeczy, po których się jeździ ----------
// log: kłoda [x, y osi, z, kąt, promień, długość, nachylenie]; slab: płyta z nachyleniem; hump: garb. Kąt a: oś długa wzdłuż lokalnego z
const log = (x, y, z, a, r, l, g = 0, o) => ({ f: logTop, x, y, z, a, r, l: l / 2, g, surf: 13, R: Math.hypot(l / 2, r), k: 'log', ...o });
const slab = (x, y, z, a, w, l, g = 0, u = 0, o) => ({ f: slabTop, x, y, z, a, w, l, g, u, surf: 13, R: Math.hypot(w, l), k: 'slab', ...o });     // w, l: połowy boków, y: środek wierzchu
const hump = (x, y, z, a, w, l, h, o) => ({ f: humpTop, x, y, z, a, w, l, h, surf: 13, R: Math.hypot(w, l), k: 'hump', ...o });
const loc = (o, x, z) => { const X = x - o.x, Z = z - o.z; return [X * o.c - Z * o.n, X * o.n + Z * o.c]; };
const logTop = (o, x, z) => { const [u, v] = loc(o, x, z); return Math.abs(v) > o.l || Math.abs(u) >= o.r ? -1e9 : o.y + o.g * v + Math.sqrt(o.r * o.r - u * u); };
const slabTop = (o, x, z) => { const [u, v] = loc(o, x, z); return Math.abs(v) > o.l || Math.abs(u) > o.w ? -1e9 : o.y + o.g * v + o.u * u; };
const humpTop = (o, x, z) => { const [u, v] = loc(o, x, z); return Math.abs(v) > o.l || Math.abs(u) > o.w ? -1e9 : o.y + o.h * (.5 + .5 * Math.cos(Math.PI * v / o.l)); };

export function objects(t) {                                   // { ride: po czym się jeździ, solid: [x, z, r, wierzch], rocks: małe głazy, deco: tylko obraz }
  const ride = [], solid = [], rocks = [], deco = [], T = TOR, X = Math.PI / 2, gy = (x, z) => t.height(x, z);
  // --- tor, prosta A na wschód: kłody, dylina, wykrzyż, pomost ---
  [[-39, .2], [-36.2, .26], [-33.2, .34]].forEach(([x, r]) => ride.push(log(x, T.y - r * .1, T.a, 0, r, 4.6)));
  for (let i = 0; i < 20; i++) ride.push(log(-28 + i * .29, T.y + .02 + (i & 1) * .015, T.a + ((i * 7) % 5 - 2) * .05, 0, .145, 4.2));
  for (let i = 0; i < 7; i++) ride.push(hump(-16.5 + i * 2.5, T.y - .01, T.a + (i & 1 ? .85 : -.85), X, .72, 1.45, .42));
  const P = [[8, 5], [13.5, 5.5], [19, 5]], H = 1.15; ride.push(slab(9 + 2.5, T.y + H / 2, T.a, X, 1.75, 2.5, H / 5), slab(14 + 2.25, T.y + H, T.a, X, 1.75, 2.25), slab(18.5 + 2.5, T.y + H / 2, T.a, X, 1.75, 2.5, -H / 5));
  // --- prosta B na zachód: przechył (w ziemi), koleiny, głazy, próg z podkładów ---
  { const r = rng(515); for (let i = 0; i < 20; i++) { const x = -31 - i * .68 + r() * .5, z = T.b + (r() - .5) * 4.4, s = .24 + r() * .14; rocks.push([x, T.y - s * .1, z, s, s * .92, r() * 6.283, r() * KINDS | 0]); } }
  // --- most: pomost z belek na przyczółkach ---
  const B = BRIDGE, n = 4, L = (B.x1 - B.x0) / n; for (let i = 0; i < n; i++) ride.push(slab(B.x0 + (i + .5) * L, B.y, B.z, X, B.w, L / 2 + .02, 0, 0, { thin: 1, k: 'most' }));
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) ride.push(slab(B.x0 + (i + .5) * L, B.y + .24, B.z + e * (B.w - .1), X, .1, L / 2 + .01, 0, 0, { thin: 1, k: 'nic' }));
  // --- ruiny: mury obronne, wieża, brama i zawalone kamienie ---
  const F = FORT, walls = []; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, q = noise(i * .7, 3.3), x = F.x + Math.cos(a) * 14, z = F.z + Math.sin(a) * 14, gate = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))); if (gate < .3) continue; const h = i % 9 === 4 ? .35 : clamp(1.7 + q * 2.6, .5, 3.4); walls.push([x, z, a, h]); if (h > .8) for (const e of [-1.1, 0, 1.1]) solid.push([x - Math.sin(a) * e, z + Math.cos(a) * e, .5, F.y + h]); else ride.push(slab(x, F.y + h, z, -a, .42, 1.65, 0, 0, { surf: 2, k: 'nic' })); }
  for (const e of [-1, 1]) solid.push([F.x - 14, F.z + e * 3.1, .75, F.y + 5], [F.x - 13.7, F.z + e * 4.5, .6, F.y + 3]);
  solid.push([F.x + 7.5, F.z - 6.5, 3.2, F.y + 8]);
  { const r = rng(808); for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 7.5 + r() * 9, x = F.x + Math.cos(a) * d, z = F.z + Math.sin(a) * d; if (Math.hypot(x - F.x + 14, z - F.z) < 6 || Math.hypot(x - F.x - 7.5, z - F.z + 6.5) < 3.8 || Math.abs(d - 14) < 1.1) continue; const w = .28 + r() * .32, l = .35 + r() * .45, h = .16 + r() * .3; ride.push(slab(x, gy(x, z) + h, z, r() * 3.14, w, l, (r() - .5) * .3, (r() - .5) * .3, { surf: 2, k: 'kamien' })); } }
  // --- bród: kamienie w nurcie, przez które koła przechodzą ---
  { const r = rng(616); for (let i = 0; i < 16; i++) { const x = 1 + r() * 23, z = 297.3 + (r() - .5) * 9, s = .22 + r() * .22; rocks.push([x, Math.min(gy(x, z), -.1) - s * .15, z, s, s, r() * 6.283, r() * KINDS | 0]); } for (let i = 0; i < 9; i++) { const e = i & 1 ? 1 : -1, x = 1 + r() * 24, z = 297.3 + e * (6.5 + r() * 3), s = .5 + r() * .5; rocks.push([x, gy(x, z) - s * .1, z, s, s, r() * 6.283, r() * KINDS | 0]); } }
  // --- wąwóz: kilka głazów na dnie i pod ścianami, zawsze z wolnym przejazdem ---
  { const r = rng(717), G = t.ways.at(-1).pts.filter(p => p.z < -212 && p.z > -308); for (let i = 3; i < G.length - 3; i += 4) { const p = G[i], q = G[i + 2], l = Math.hypot(q.x - p.x, q.z - p.z) || 1, e = r() < .5 ? 1 : -1, big = r() < .45, d = big ? 4.1 + r() * 1.2 : 2.2 + r() * 2.2, s = big ? .7 + r() * .8 : .25 + r() * .25, x = p.x - (q.z - p.z) / l * d * e, z = p.z + (q.x - p.x) / l * d * e; if (Math.hypot(x - 117, z + 259) < 5) continue; rocks.push([x, gy(x, z) - s * .12, z, s, s * .95, r() * 6.283, r() * KINDS | 0]); } }
  return { ride, solid, rocks, walls };
}

// powalone pnie, pniaki, płoty i słupy z drutami; free(x, z, zapas) mówi, czy miejsce jest wolne
export function details(t, sites, free) {
  const r = rng(90210), logs = [], stumps = [], fences = [], poles = [], S = Object.values(sites), clear = (x, z, d) => S.every(s => Math.hypot(s.x - x, s.z - z) > d), M = HALF - 60;
  for (let k = 0; k < 60000 && logs.length < 90; k++) { const x = (r() - .5) * 2 * M, z = (r() - .5) * 2 * M, i = t.idx(x, z), rd = t.rd[i]; if (rd > 42 || rd < 9 || t.y[i * 4 + 3] < 110 || t.normal(x, z, {}).y < .97 || !clear(x, z, 20)) continue; const R = .15 + r() * .15, L = 4 + r() * 4, a = r() * 3.1416, sx = Math.sin(a), cz = Math.cos(a); let ok = true; for (let e = -1; e < 1.1; e += .5) if (!free(x + sx * L / 2 * e, z + cz * L / 2 * e, 1.1)) ok = false; if (!ok || logs.some(o => Math.hypot(o.x - x, o.z - z) < 16)) continue; const y0 = t.height(x - sx * L / 2, z - cz * L / 2), y1 = t.height(x + sx * L / 2, z + cz * L / 2), y = (y0 + y1) / 2; if (Math.abs(t.height(x, z) - y) > .14) continue; logs.push(log(x, y + R * .55, z, a, R, L, (y1 - y0) / L, { pien: 1 })); }
  for (let k = 0; k < 60000 && stumps.length < 170; k++) { const x = (r() - .5) * 2 * M, z = (r() - .5) * 2 * M, i = t.idx(x, z); if (t.rd[i] > 50 || t.rd[i] < 6 || t.y[i * 4 + 3] < 90 || !clear(x, z, 12) || !free(x, z, .8)) continue; stumps.push({ ...slab(x, t.height(x, z) + .16 + r() * .2, z, r() * 3, .2 + r() * .12, 0), l: 0, k: 'pniak' }); const o = stumps.at(-1); o.l = o.w; o.R = o.w * 1.5; }
  // płoty: pastwisko przy farmie, przy chatach, wzdłuż toru i dróżki do ruin. Odcinek: [x, z, kąt], długość 2,6 m
  const line = P => { for (let q = 0; q < P.length - 1; q++) { const [ax, az] = P[q], [bx, bz] = P[q + 1], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.6), a = Math.atan2(bx - ax, bz - az); for (let i = 0; i < n; i++) { const f = (i + .5) / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (t.rd[t.idx(x, z)] < 3.6 || t.asphaltAt(x, z) < 6 || t.height(x, z) < .3 || !free(x, z, .5) || !clear(x, z, 10) || r() < .06) continue; fences.push([x, z, a]); } } };
  const sq = (x, z, w, h, a = 0) => { const c = Math.cos(a), s = Math.sin(a); line([[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c])); }, s = sites;
  sq(s.farma.x + 42, s.farma.z - 6, 19, 24, .1); sq(s.lesniczowka.x + 4, s.lesniczowka.z + 2, 17, 15, .3); sq(s.chata.x + 3, s.chata.z, 16, 15, .2); sq(s.schronisko.x, s.schronisko.z, 18, 16); line([[TOR.x - 48, TOR.z + 21.5], [TOR.x + 47, TOR.z + 21.5]]); line([[TOR.x - 48, TOR.z - 21.5], [TOR.x + 47, TOR.z - 21.5], [TOR.x + 47, TOR.z - 9]]); line([[-352, 191], [-330, 194], [-312, 193], [-300, 190]]); line([[-30, -256], [-30, -245], [-22, -241]]); line([[30, 304], [44, 303], [52, 303]]);
  // słupy energetyczne po północnej stronie asfaltu
  const A = t.asphalt; let run = null; for (let i = 60, last = -99; i < A.length - 60; i++) { if (i - last < 26) continue; const p = A[i], q = A[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), nx = (q.z - p.z) / l, nz = -(q.x - p.x) / l, x = p.x + nx * 11, z = p.z + nz * 11; if (Math.abs(p.x) > 470) continue; if (!free(x, z, .9) || !clear(x, z, 13) || t.height(x, z) < .5) { if (i - last > 40) run = null; continue; } last = i; if (!run) poles.push(run = []); run.push({ x, z, y: t.height(x, z), a: Math.atan2(q.x - p.x, q.z - p.z) }); }
  return { logs, stumps, fences, poles: poles.filter(p => p.length > 1) };
}
