// Teren: wysokości, rodzaje nawierzchni i droga. Czysta logika, bez grafiki.
export const N = 768, STEP = 1.6, HALF = N * STEP / 2, V = N + 1, WATER = 0;
export const SURF = { grass: 0, sand: 1, rock: 2, mud: 3, snow: 4, road: 5, water: 6, bog: 7, clay: 8, gravel: 9, dry: 10, forest: 11, asphalt: 12, wood: 13 };
// mu: przyczepność, roll: opór toczenia. Zapadanie: deep: najgłębsza dziura (m), rest: jaka jej część powstaje pod samym ciężarem,
// dig: jak szybko kopie buksujące koło, slip: od jakiego poślizgu (m/s), res: jak mocno wykopana ziemia trzyma koło
const S = (name, mu, roll, bump, dust, dustAmt, deep = 0, rest = 0, dig = 0, slip = 9, res = 0) => ({ name, mu, roll, bump, dust, dustAmt, deep, rest, dig, slip, res });
export const SURFACES = [
  S('Trawa',  .92, .03,  .03,  [.42, .38, .24], .25, .035, .15, .25, 2.5, .3),
  S('Piasek', .7,  .04,  .03,  [.86, .68, .44], 1,   .17,  .16, .7,  1.8, .65),
  S('Skała',  1.05, .02, .06,  [.55, .52, .48], .25),
  S('Błoto',  .56, .05,  .05,  [.2, .14, .09],  .8,  .3,   .22, .6,  1.6, .8),
  S('Śnieg',  .42, .035, .02,  [.95, .97, 1],   .9,  .2,   .4,  .8,  1.5, .45),
  S('Szuter', .95, .018, .012, [.68, .56, .42], .42, .012, .1,  .3,  3,   0),
  S('Woda',   .55, .08,  .03,  [.75, .85, .9],  1,   .3,   .22, .6,  1.6, .8),
  S('Bagno',  .5,  .06,  .03,  [.13, .1, .055], 1,   .56,  .36, 1,   .9,  1),
  S('Glina',  .6,  .035, .03,  [.55, .3, .18],  .5,  .09,  .14, .4,  2,   .7),
  S('Żwir',   .78, .032, .045, [.6, .58, .54],  .5,  .055, .1,  .8,  2,   .3),
  S('Sucha ziemia', .96, .018, .02, [.74, .6, .42], .9, .014, .1, .2, 3, 0),
  S('Ściółka leśna', .76, .04, .04, [.3, .22, .13], .25, .05, .2, .4, 2, .4),
  S('Asfalt', 1.08, .012, .002, [.5, .5, .5],   .04),
  S('Drewno', .86, .014, .004, [.42, .33, .22], .03),
];
export const DEEP = .56;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const PERM = new Float32Array(65536);
{ const r = rng(77123); for (let i = 0; i < 65536; i++) PERM[i] = r() * 2 - 1; }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let u = x - xi, v = y - yi;
  u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = (yi & 255) << 8, b = (yi + 1 & 255) << 8, c = xi & 255, d = xi + 1 & 255;
  return lerp(lerp(PERM[a | c], PERM[a | d], u), lerp(PERM[b | c], PERM[b | d], u), v);
}
export function fbm(x, y, o) { let s = 0, a = .5; while (o--) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5; } return s; }
function ridged(x, y, o) { let s = 0, a = .5, w = 1; while (o--) { let n = 1 - Math.abs(noise(x, y)); n *= n * w; w = clamp(n * 1.6); s += a * n; x = x * 2.07 + 31; y = y * 2.07 + 7; a *= .5; } return s; }

// punkty kontrolne pętli: łąki -> pustynia -> góry -> las -> bagna
const LOOP = [[0, 60], [120, 95], [230, 40], [350, 95], [455, 10], [400, -120], [440, -235], [320, -300], [235, -395], [90, -355], [20, -440], [-120, -395],
  [-215, -290], [-330, -330], [-435, -215], [-370, -80], [-440, 45], [-360, 170], [-420, 300], [-300, 405], [-170, 340], [-80, 425], [60, 380], [130, 270], [20, 200], [-90, 130]];

// Rozkopana ziemia: siatka co 12,5 cm w kaflach 4 x 4 m, tworzona tylko tam, gdzie coś przejechało.
// Dodatnia głębokość to koleina, ujemna to wał ziemi wypchniętej na boki. `tex` to okno 32 x 32 m dla karty graficznej.
export const CELL = .125, TN = 32, WIN = 8, ZERO = 73, SCALE = 300;
export class Field {
  constructor() { this.tiles = new Map(); this.tex = new Uint8Array(256 * 256 * 2); for (let i = 0; i < this.tex.length; i += 2) this.tex[i] = ZERO; this.slot = new Array(64).fill(null); this.perm = []; this.dirty = true; this.cx = this.cz = 1e9; }
  clear() { this.tiles.clear(); this.slot.fill(null); this.cx = 1e9; for (const p of this.perm) this.stamp(...p); }   // perm: stałe koleiny toru
  key(i, j) { return (i + 4096) * 8192 + j + 4096; }
  tile(i, j, make) { const k = this.key(i, j); let t = this.tiles.get(k); if (!t && make) { t = { d: new Float32Array(TN * TN), c: new Uint8Array(TN * TN) }; this.tiles.set(k, t); if (this.tiles.size > 1600) this.tiles.delete(this.tiles.keys().next().value); } return t; }
  cell(i, j) { const t = this.tiles.get(this.key(i >> 5, j >> 5)); return t ? t.d[(j & 31) * TN + (i & 31)] : 0; }
  depth(x, z) { const u = x / CELL, v = z / CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (this.cell(i, j) * (1 - a) + this.cell(i + 1, j) * a) * (1 - b) + (this.cell(i, j + 1) * (1 - a) + this.cell(i + 1, j + 1) * a) * b; }
  put(i, j, t, k) {
    const I = i >> 5, J = j >> 5; if (this.cx > 1e8 || I < this.cx - 4 || I > this.cx + 3 || J < this.cz - 4 || J > this.cz + 3) return;
    const o = ((j & 255) * 256 + (i & 255)) * 2; this.tex[o] = clamp(ZERO + t.d[k] * SCALE, 0, 255); this.tex[o + 1] = t.c[k]; this.dirty = true;
  }
  // odcisk opony: rowek pod kołem, wały po bokach, a przy buksowaniu ziemia wyrzucona za koło
  stamp(x, z, fx, fz, d, half, mark, thrown) {
    const r = thrown ? 1.25 : .8, i0 = Math.floor((x - r) / CELL), i1 = Math.ceil((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.ceil((z + r) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - x, dz = j * CELL - z, f = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx), af = Math.abs(f);
      const core = smooth(half + .13, half - .03, s) * smooth(.46, .2, af); let h = 0;
      if (core < .03) { if (d < .012) continue; h = Math.min(d * .55, .16) * smooth(half + .06, half + .2, s) * smooth(half + .52, half + .24, s) * smooth(.6, .25, af); if (thrown) { const b = -f * Math.sign(thrown); h = Math.max(h, Math.abs(thrown) * d * smooth(.4, .62, b) * smooth(1.2, .7, b) * smooth(half + .4, half, s)); } if (h < .004) continue; }
      const t = this.tile(i >> 5, j >> 5, true), k = (j & 31) * TN + (i & 31), o = t.d[k];
      if (core >= .03) { const n = d * core; if (n > o) t.d[k] = o < 0 ? o + (n - o) * .5 : n; t.c[k] = Math.max(t.c[k], 255 * mark * core); } else { if (o > .012 || -h > o) continue; t.d[k] = -h; t.c[k] = Math.max(t.c[k], 150 * mark); }
      this.put(i, j, t, k);
    }
  }
  center(x, z) {                              // okno przesuwa się z autem, dogrywane są tylko nowe kafle
    const I = Math.floor(x / 4), J = Math.floor(z / 4); if (I === this.cx && J === this.cz) return; this.cx = I; this.cz = J;
    for (let j = J - 4; j < J + 4; j++) for (let i = I - 4; i < I + 4; i++) {
      const s = (j & 7) * 8 + (i & 7), k = this.key(i, j); if (this.slot[s] === k) continue; this.slot[s] = k; const t = this.tiles.get(k), bx = (i & 7) * 32, bz = (j & 7) * 32;
      for (let b = 0; b < 32; b++) for (let a = 0; a < 32; a++) { const o = ((bz + b) * 256 + bx + a) * 2, q = b * 32 + a; this.tex[o] = t ? clamp(ZERO + t.d[q] * SCALE, 0, 255) : ZERO; this.tex[o + 1] = t ? t.c[q] : 0; } this.dirty = true;
    }
  }
}

// asfalt przez środek mapy, z zachodu na wschód
const ASPHALT = [[-640, -20], [-520, -45], [-400, -10], [-300, -45], [-190, -85], [-70, -80], [30, -50], [110, -45], [190, -12], [290, -5], [390, 50], [500, 60], [640, 25]];
// miejsca misji, wyznaczone skryptem tools/miejsca.mjs na równym terenie
export const SPOTS = { oboz: [31, 16], wieza: [170, 150], przystan: [-87, 79], oaza: [430, 173], wrak: [322, -60], schronisko: [173, -512], maszt: [-19, -515], kamieniolom: [352, -438], lesniczowka: [-379, -275], chata: [-406, 351], ciezarowka: [-201, 330, 1], biwak: [327, 397], farma: [61, 296], stacja: [215, 25], lotnisko: [120, -130], cegielnia: [-230, -137], zwirownia: [-232, -307], mysliwi: [-446, 72], garaz: [-22, -98] };
export class Terrain {
  constructor() {
    this.field = new Field();
    this.h = new Float32Array(V * V);
    this.w = new Uint8Array(V * V * 4);      // trawa, piasek, skała, błoto
    this.soft = new Uint8Array(V * V);       // 0 twardo, 255 grząskie bagno: jak głęboko zapadają się koła
    this.y = new Uint8Array(V * V * 4);      // glina, żwir, sucha ziemia, ściółka leśna
    this.x = new Uint8Array(V * V * 4);      // śnieg, droga, cień zagłębień, -
  }
  biome(x, z) {
    const wx = x + fbm(x * .006, z * .006, 3) * 130, wz = z + fbm(x * .006 + 50, z * .006, 3) * 130;
    const mount = smooth(-170, -330, wz) * smooth(620, 300, wx);
    const desert = smooth(150, 260, wx) * (1 - mount);
    const marsh = smooth(170, 290, wz) * smooth(140, 20, wx) * (1 - desert);
    return { mount, desert, marsh };
  }
  raw(x, z) {
    const b = this.biome(x, z);
    const plain = 1 - b.mount - b.desert * (1 - b.mount) - b.marsh;
    let h = 7.5 + fbm(x * .0045, z * .0045, 3) * 10;
    const roll = Math.abs(fbm(x * .016 + 9, z * .016, 3));
    h += clamp(plain) * (roll * 5 + fbm(x * .05, z * .05, 2) * .6);
    if (b.desert > 0) {                       // wydmy: łagodny stok nawietrzny, stromy zawietrzny
      const q = x * .021 + z * .008 + fbm(x * .009, z * .009, 2) * 2.6, f = q - Math.floor(q);
      const d = f < .7 ? smooth(0, .7, f) : 1 - smooth(.7, 1, f);
      const amp = 2.2 + 3 * (noise(x * .008, z * .008) + 1) * .5;
      const q2 = (x * .3 - z) * .05 + noise(x * .02, z * .02) * 2;
      h += b.desert * (d * amp + Math.sin(q2 * 6.283 * .35) * .45 + 1.5);
    }
    if (b.mount > 0) {
      const r = ridged(x * .0062, z * .0062, 5);
      h += b.mount * (r * r * 54 + fbm(x * .06, z * .06, 3) * 3);
    }
    if (b.marsh > 0) h = lerp(h, 1.1 + fbm(x * .022, z * .022, 3) * 5.2, b.marsh * .94);
    const lake = Math.hypot((x + 150) / 1.25, z - 20 + 0) + noise(x * .025, z * .025) * 16;
    h = lerp(-4.5, h, smooth(28, 78, lake));
    const e = Math.max(Math.abs(x), Math.abs(z)) + noise(x * .02, z * .02) * 18;
    h += smooth(HALF - 105, HALF - 5, e) * smooth(32, 105, Math.abs(z - (x < 0 ? -30 : 45))) * (52 + 24 * noise(x * .013, z * .013));
    return h;
  }
  build() {
    const { h } = this;
    for (let j = 0, k = 0; j < V; j++) for (let i = 0; i < V; i++, k++) h[k] = this.raw(i * STEP - HALF, j * STEP - HALF);
    this.makeRoads(); this.paint(); return this;
  }
  spline(P, closed, step = 1.5) {
    const n = P.length, out = [], g = i => closed ? P[(i + n) % n] : P[clamp(i, 0, n - 1)], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), m = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let q = 0; q < m; q++) { const o = [cr(a[0], b[0], c[0], d[0], q / m), cr(a[1], b[1], c[1], d[1], q / m)]; if (b.length > 2) o.push(cr(a[2], b[2], c[2], d[2], q / m)); out.push(o); } }
    return out;
  }
  // droga: wygładzony profil i wyrównany pas; flat: połowa równej części, R: szerokość skarp, win: długość wygładzania, grade: największe nachylenie
  way(pts, { closed = false, flat, R, win, grade, kind, ends, level }) {
    const M = pts.length, at = i => closed ? (i + M) % M : clamp(i, 0, M - 1); let y = level ? pts.map(p => p[2]) : pts.map(p => Math.max(this.height(p[0], p[1]), WATER + (kind === 'asphalt' ? 1.8 : 1.1))); const y0 = y[0], y1 = y[M - 1];
    if (!level) for (let pass = 0; pass < 3; pass++) {
      const o = new Array(M); let s = 0; for (let i = -win; i <= win; i++) s += y[at(i)]; for (let i = 0; i < M; i++) { o[i] = s / (2 * win + 1); s += y[at(i + win + 1)] - y[at(i - win)]; } y = o;
      if (!pass) for (let it = 0; it < 4; it++) for (let q = 0; q < (closed ? 2 : 1) * M; q++) { const i = it & 1 ? M - 1 - q % M : q % M, a = at(i + (it & 1 ? 1 : -1)); if (a === i) continue; const m = grade * Math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]); y[i] = clamp(y[i], y[a] - m, y[a] + m); }
    }
    if (ends) for (let i = 0; i < M; i++) { const a = smooth(26, 0, i * 1.5), b = smooth(26, 0, (M - 1 - i) * 1.5); y[i] = lerp(lerp(y[i], y0, a), y1, b); }   // końce dochodzą dokładnie do innych dróg
    if (kind !== 'asphalt') {                       // skrzyżowanie: profil dociągnięty do poziomu asfaltu
      const near = i => this.ad[this.idx(pts[i][0], pts[i][1])], fix = new Float32Array(M), wt = new Float32Array(M);
      for (let i = 0; i < M; i++) { const w = smooth(13, 6, near(i)); if (w <= 0) continue; const dl = (this.height(pts[i][0], pts[i][1]) - y[i]) * w; for (let q = -28; q <= 28; q++) { const k = at(i + q), f = smooth(28, 0, Math.abs(q)) * w; if (f > wt[k]) { wt[k] = f; fix[k] = dl * f / (w || 1); } } }
      for (let i = 0; i < M; i++) y[i] += fix[i];
    }
    const D = new Float32Array(V * V).fill(99), H = new Float32Array(V * V), out = pts.map((p, i) => ({ x: p[0], z: p[1], y: y[i] }));
    for (const p of out) {
      const i0 = Math.max(0, Math.ceil((p.x - R + HALF) / STEP)), i1 = Math.min(N, Math.floor((p.x + R + HALF) / STEP)), j0 = Math.max(0, Math.ceil((p.z - R + HALF) / STEP)), j1 = Math.min(N, Math.floor((p.z + R + HALF) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * STEP - HALF - p.x, j * STEP - HALF - p.z), k = j * V + i; if (d < D[k]) { D[k] = d; H[k] = p.y; } }
    }
    const A = this.ad, B = this.rd; for (let k = 0; k < D.length; k++) if (D[k] < R) {
      const keep = kind === 'asphalt' ? 1 : smooth(5, 12, A[k]) * (kind === 'spur' ? smooth(2.6, 7, B[k]) : 1); this.h[k] = lerp(this.h[k], H[k], (1 - smooth(flat, R, D[k])) * keep);
    }
    for (let k = 0; k < D.length; k++) { if (kind === 'asphalt') { A[k] = D[k]; B[k] = Math.min(B[k], Math.max(0, D[k] - 2)); } else B[k] = Math.min(B[k], D[k] + (kind === 'spur' ? .5 : 0)); }
    this.ways.push({ kind, closed, pts: out }); return out;
  }
  makeRoads() {
    this.ad = new Float32Array(V * V).fill(99); this.rd = new Float32Array(V * V).fill(99); this.ways = []; this.exits = [];
    this.asphalt = this.way(this.spline(ASPHALT, false), { flat: 5, R: 24, win: 22, grade: .09, kind: 'asphalt' });
    this.road = this.way(this.spline(LOOP, true), { closed: true, flat: 3.4, R: 17, win: 9, grade: .3, kind: 'loop' });
    // równe place pod miejsca misji
    for (const id in SPOTS) { const [x, z, wet] = SPOTS[id]; if (wet) continue; const y = this.height(x, z); for (let j = Math.floor((z - 20 + HALF) / STEP); j <= (z + 20 + HALF) / STEP; j++) for (let i = Math.floor((x - 20 + HALF) / STEP); i <= (x + 20 + HALF) / STEP; i++) { const k = j * V + i, d = Math.hypot(i * STEP - HALF - x, j * STEP - HALF - z); this.h[k] = lerp(this.h[k], y, smooth(20, 11, d) * smooth(5, 12, this.ad[k]) * smooth(5, 13, this.rd[k]) * (id === 'garaz' ? 1 : .85)); } }
    this.spurs();
  }
  // zjazdy: najkrótsze wygodne trasy od asfaltu do każdego miejsca (jedno rozlanie Dijkstry po siatce 4,8 m)
  spurs() {
    const C = 4.8, K = Math.floor(HALF * 2 / C), co = new Float32Array(K * K).fill(1e9), pr = new Int32Array(K * K).fill(-1), P = i => i * C - HALF, hp = [], Y = new Float32Array(K * K), cost = new Float32Array(K * K);
    for (let j = 0, k = 0; j < K; j++) for (let i = 0; i < K; i++, k++) { Y[k] = this.height(P(i), P(j)); const n = this.idx(P(i), P(j)); cost[k] = (this.rd[n] < 4 ? .45 : 1 + smooth(1.6, .4, Y[k]) * 2.5) + (Y[k] < -.2 ? 25 : 0); }
    const up = a => { let i = hp.push(a) - 1; while (i) { const p = i - 1 >> 1; if (co[hp[p]] <= co[a]) break; hp[i] = hp[p]; i = p; } hp[i] = a; }, down = () => { const r = hp[0], a = hp.pop(), n = hp.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && co[hp[c + 1]] < co[hp[c]]) c++; if (co[hp[c]] >= co[a]) break; hp[i] = hp[c]; i = c; } hp[i] = a; } return r; }, seen = new Uint8Array(K * K);
    for (const p of this.asphalt) { const i = Math.round((p.x + HALF) / C), j = Math.round((p.z + HALF) / C); if (i < 2 || j < 2 || i > K - 3 || j > K - 3 || Math.abs(p.x) > HALF - 110) continue; const k = j * K + i; if (co[k]) { co[k] = 0; up(k); } }
    while (hp.length) { const k = down(); if (seen[k]) continue; seen[k] = 1; const i = k % K, j = k / K | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const I = i + a, J = j + b, m = J * K + I; if ((!a && !b) || I < 1 || J < 1 || I >= K - 1 || J >= K - 1 || seen[m]) continue; const L = a && b ? 1.414 : 1, g = Math.abs(Y[m] - Y[k]) / (C * L), c = co[k] + L * cost[m] * (1 + g * 7 + (g > .4 ? 30 : 0)); if (c < co[m]) { co[m] = c; pr[m] = k; up(m); } } }
    const done = new Set();
    for (const id in SPOTS) {
      const [x, z, wet] = SPOTS[id]; let k = Math.round((z + HALF) / C) * K + Math.round((x + HALF) / C); const chain = [k]; while (pr[k] >= 0) { k = pr[k]; chain.push(k); } const e = chain[chain.length - 1]; this.exits.push({ id, x: P(e % K), z: P(e / K | 0), route: chain.map(k => [P(k % K), P(k / K | 0)]).reverse() });
      if (wet) chain.splice(0, 10);                  // do ciężarówki droga się nie dociąga: ostatnie metry to bagno
      let run = []; const flush = () => { if (run.length > 2) this.dirt(run.map(k => [P(k % K), P(k / K | 0)]), !done.size || true); run = []; };
      for (const k of chain) { const on = this.rd[this.idx(P(k % K), P(k / K | 0))] < 3 || done.has(k); run.push(k); if (on) { flush(); run = [k]; } done.add(k); } flush();
    }
  }
  dirt(p) {
    let q = p; for (let it = 0; it < 5; it++) q = q.map((a, i) => i && i < q.length - 1 ? [(q[i - 1][0] + a[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + a[1] * 2 + q[i + 1][1]) / 4] : a);
    const c = q.filter((_, i) => i % 3 === 0 || i === q.length - 1); if (c.length > 1) this.way(this.spline(c, false), { flat: 2.4, R: 13, win: 6, grade: .24, kind: 'spur', ends: true });
  }
  paint(i0 = 0, i1 = N, j0 = 0, j1 = N) {
    const { h, w, x: X, rd } = this;
    for (let j = j0; j <= j1; j++) for (let i = i0, k = j * V + i0; i <= i1; i++, k++) {
      const x = i * STEP - HALF, z = j * STEP - HALF, b = this.biome(x, z), y = h[k];
      const l = h[k - (i > 0)], r = h[k + (i < N)], u = h[k - (j > 0 ? V : 0)], d = h[k + (j < N ? V : 0)];
      const slope = Math.hypot(r - l, d - u) / (2 * STEP), n = fbm(x * .04, z * .04, 3);
      let sand = Math.max(smooth(.35, .65, b.desert + n * .3), smooth(WATER + 1.3, WATER + .5, y + n) * (1 - b.marsh));
      let mud = Math.max(b.marsh * smooth(2.6, .9, y + n * 2.4), smooth(.42, .5, fbm(x * .013 + 80, z * .013, 3) + .12) * (1 - b.desert) * (1 - b.mount));
      let rock = Math.max(smooth(.62, .95, slope + n * .25) * (1 - b.desert * .75), b.mount * smooth(.35, .6, slope + n * .5));
      const snow = smooth(22, 31, y + n * 10) * smooth(1.25, .75, slope) * (1 - b.desert);
      rock = Math.max(rock, snow * .001); mud *= 1 - rock; sand *= (1 - rock) * (1 - mud);
      w[k * 4] = 255 * (1 - rock - mud - sand); w[k * 4 + 1] = 255 * sand; w[k * 4 + 2] = 255 * rock; w[k * 4 + 3] = 255 * mud;
      X[k * 4] = 255 * snow; X[k * 4 + 1] = 255 * smooth(4.3, 2.6, rd[k] + n * 1.5);
      // dodatkowe podłoża: płaty na łąkach, u podnóża gór, na skraju pustyni i pod drzewami
      const base = (1 - rock) * (1 - mud) * (1 - snow) * (1 - b.marsh * .6), big = fbm(x * .0085 + 140, z * .0085 - 60, 3), mid = fbm(x * .014 - 35, z * .014 + 90, 3);
      const forest = base * (1 - sand) * smooth(.06, .2, fbm(x * .011 + 5, z * .011, 3) + b.mount * .16 + n * .08), dry = base * Math.max(smooth(.05, .3, b.desert) * smooth(.75, .4, b.desert + n * .3), smooth(.2, .32, -big + n * .1) * (1 - sand)) * (1 - forest);
      const gravel = base * (1 - sand * .8) * Math.max(smooth(.12, .4, b.mount) * smooth(.95, .6, b.mount) * smooth(-.12, .1, mid), smooth(.25, .35, mid + n * .1)) * (1 - forest) * (1 - dry), clay = base * (1 - sand) * smooth(.13, .24, big + n * .1) * (1 - forest) * (1 - dry) * (1 - gravel);
      this.y[k * 4] = 255 * clamp(clay); this.y[k * 4 + 1] = 255 * clamp(gravel); this.y[k * 4 + 2] = 255 * clamp(dry); this.y[k * 4 + 3] = 255 * clamp(forest);
      // grząskość: kałuże błota na łąkach i w lesie do 60%, bagna do 100%; droga jest twarda
      const bog = b.marsh * smooth(-.12, .2, fbm(x * .02 + 31, z * .02 + 7, 3)) * smooth(3.4, 1.7, y + n) * (1 - rock) * (1 - sand), firm = smooth(5.5, 8.5, rd[k] + n * 1.5);
      // miejscami grząsko, miejscami ubite: każde podłoże ma swoją głębokość i własne miękkie płaty
      const pat = smooth(-.18, .22, fbm(x * .035 - 71, z * .035 + 13, 2)), mix = (1 - rock - mud - sand) * (1 - clay - gravel - dry - forest) * .035 * (.3 + .7 * pat) + sand * (1 - dry) * .17 * (.25 + .75 * pat) + snow * .2 * (.4 + .6 * pat) + clay * .09 * (.3 + .7 * pat) + gravel * .055 + dry * .014 + forest * .05 * (.5 + .5 * pat);
      this.soft[k] = 255 * clamp(Math.max(mix, mud * .3 * (.3 + .7 * pat), bog * DEEP) / DEEP) * Math.min(firm, smooth(4.2, 6.5, rd[k]));
      if (bog > .25) { const m = Math.max(w[k * 4 + 3], 255 * smooth(.2, .5, bog) * firm); const q = (255 - m) / Math.max(1, 255 - w[k * 4 + 3]); w[k * 4] *= q; w[k * 4 + 1] *= q; w[k * 4 + 2] *= q; w[k * 4 + 3] = m; }
      X[k * 4 + 2] = 255 * clamp(.5 + ((l + r + u + d) / 4 - y) * .55); X[k * 4 + 3] = 255 * smooth(.5, .8, bog) * firm;
    }
  }
  height(x, z) {                              // ta sama triangulacja co w siatce ekranowej
    const fx = clamp((x + HALF) / STEP, 0, N - .001), fz = clamp((z + HALF) / STEP, 0, N - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i, h = this.h;
    const a = h[k], b = h[k + 1], c = h[k + V], d = h[k + V + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  normal(x, z, o) {
    const e = .7, dx = this.height(x + e, z) - this.height(x - e, z), dz = this.height(x, z + e) - this.height(x, z - e), l = 1 / Math.hypot(dx, 2 * e, dz);
    o.x = -dx * l; o.y = 2 * e * l; o.z = -dz * l; return o;
  }
  asphaltAt(x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - .001), fz = clamp((z + HALF) / STEP, 0, N - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i, s = this.ad; if (s[k] > 8) return 99;
    return (s[k] * (1 - u) + s[k + 1] * u) * (1 - v) + (s[k + V] * (1 - u) + s[k + V + 1] * u) * v;
  }
  roadLift(x, z) {                                 // o ile jezdnia leży nad gruntem; ten sam kształt rysuje roads.js
    const d = this.asphaltAt(x, z); if (d >= 3.95) return 0; const u = Math.min(1, d / 3.6);
    return (.045 + (1 - u * u) * .035) * clamp((3.95 - d) / .35);
  }
  softness(x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - .001), fz = clamp((z + HALF) / STEP, 0, N - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i, s = this.soft;
    return ((s[k] * (1 - u) + s[k + 1] * u) * (1 - v) + (s[k + V] * (1 - u) + s[k + V + 1] * u) * v) / 255;
  }
  idx(x, z) { return clamp(Math.round((z + HALF) / STEP), 0, N) * V + clamp(Math.round((x + HALF) / STEP), 0, N); }
  surface(x, z, y = 99) {
    const k = this.idx(x, z) * 4, w = this.w, X = this.x;
    if (y < WATER - .05) return SURF.water;
    if (this.asphaltAt(x, z) < 3.55) return SURF.asphalt;
    if (X[k + 1] > 120) return SURF.road;
    if (X[k] > 120) return SURF.snow;
    if (X[k + 3] > 120) return SURF.bog;
    const Y = this.y; for (let i = 0; i < 4; i++) if (Y[k + i] > 125) return SURF.clay + i;
    let m = 0; for (let i = 1; i < 4; i++) if (w[k + i] > w[k + m]) m = i; return m;
  }
}
