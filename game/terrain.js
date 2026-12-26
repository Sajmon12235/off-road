// Teren: wysokości, rodzaje nawierzchni i droga. Czysta logika, bez grafiki.
export const N = 768, STEP = 1.6, HALF = N * STEP / 2, V = N + 1, WATER = 0;
export const SURF = { grass: 0, sand: 1, rock: 2, mud: 3, snow: 4, road: 5, water: 6, bog: 7, clay: 8, gravel: 9, dry: 10, forest: 11 };
export const SURFACES = [
  { name: 'Trawa',  mu: .92, roll: .035, bump: .035, dust: [.42, .38, .24], dustAmt: .25 },
  { name: 'Piasek', mu: .68, roll: .04, bump: .03,  dust: [.86, .68, .44], dustAmt: 1 },
  { name: 'Skała',  mu: 1.05, roll: .02, bump: .06,  dust: [.55, .52, .48], dustAmt: .25 },
  { name: 'Błoto',  mu: .55, roll: .12,  bump: .05,  dust: [.2, .14, .09],  dustAmt: .8 },
  { name: 'Śnieg',  mu: .42, roll: .035, bump: .02,  dust: [.95, .97, 1],   dustAmt: .9 },
  { name: 'Szuter', mu: .95, roll: .018, bump: .012, dust: [.68, .56, .42], dustAmt: .42 },
  { name: 'Woda',   mu: .55, roll: .08,  bump: .03,  dust: [.75, .85, .9],  dustAmt: 1 },
  { name: 'Bagno',  mu: .5,  roll: .1,   bump: .03,  dust: [.13, .1, .055], dustAmt: 1 },
  { name: 'Glina',  mu: .6,  roll: .035, bump: .03,  dust: [.55, .3, .18], dustAmt: .5 },
  { name: 'Żwir',   mu: .78, roll: .032, bump: .045, dust: [.6, .58, .54], dustAmt: .5 },
  { name: 'Sucha ziemia', mu: .96, roll: .018, bump: .02, dust: [.74, .6, .42], dustAmt: .9 },
  { name: 'Ściółka leśna', mu: .76, roll: .04, bump: .04, dust: [.3, .22, .13], dustAmt: .25 },
];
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
  constructor() { this.tiles = new Map(); this.tex = new Uint8Array(256 * 256 * 2); for (let i = 0; i < this.tex.length; i += 2) this.tex[i] = ZERO; this.slot = new Array(64).fill(null); this.dirty = true; this.cx = this.cz = 1e9; }
  clear() { this.tiles.clear(); this.slot.fill(null); this.cx = 1e9; }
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
    h += smooth(HALF - 105, HALF - 5, e) * (52 + 24 * noise(x * .013, z * .013));
    return h;
  }
  build() {
    const { h } = this;
    for (let j = 0, k = 0; j < V; j++) for (let i = 0; i < V; i++, k++) h[k] = this.raw(i * STEP - HALF, j * STEP - HALF);
    this.makeRoad(); this.paint(); return this;
  }
  makeRoad() {
    const P = LOOP, n = P.length, pts = [];
    const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [P[(i + n - 1) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]], m = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5);
      for (let t = 0; t < m; t++) pts.push([cr(a[0], b[0], c[0], d[0], t / m), cr(a[1], b[1], c[1], d[1], t / m)]);
    }
    const M = pts.length; let y = pts.map(p => Math.max(this.height(p[0], p[1]), WATER + 1.1));
    for (let pass = 0; pass < 3; pass++) {    // wygładzenie profilu, zostają łagodne hopki
      const R = 9, o = new Array(M); let s = 0; for (let i = -R; i <= R; i++) s += y[(i + M) % M];
      for (let i = 0; i < M; i++) { o[i] = s / (2 * R + 1); s += y[(i + R + 1) % M] - y[(i - R + M) % M]; } y = o;
      if (!pass) for (let it = 0; it < 4; it++) for (let q = 0; q < 2 * M; q++) {   // najwyżej 30% nachylenia
        const i = it & 1 ? M - 1 - q % M : q % M, a = (i + (it & 1 ? 1 : M - 1)) % M, m = .3 * Math.hypot(pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]);
        y[i] = clamp(y[i], y[a] - m, y[a] + m);
      }
    }
    this.road = pts.map((p, i) => ({ x: p[0], z: p[1], y: y[i] }));
    const D = this.rd = new Float32Array(V * V).fill(99), H = new Float32Array(V * V), R = 17;
    for (const p of this.road) {
      const i0 = Math.max(0, Math.ceil((p.x - R + HALF) / STEP)), i1 = Math.min(N, Math.floor((p.x + R + HALF) / STEP));
      const j0 = Math.max(0, Math.ceil((p.z - R + HALF) / STEP)), j1 = Math.min(N, Math.floor((p.z + R + HALF) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i * STEP - HALF - p.x, j * STEP - HALF - p.z), k = j * V + i;
        if (d < D[k]) { D[k] = d; H[k] = p.y; }
      }
    }
    for (let k = 0; k < D.length; k++) if (D[k] < R) this.h[k] = lerp(H[k], this.h[k], smooth(3.4, R, D[k]));
  }
  paint() {
    const { h, w, x: X, rd } = this;
    for (let j = 0, k = 0; j < V; j++) for (let i = 0; i < V; i++, k++) {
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
      const so = clamp(Math.max(mud * smooth(.3, .8, mud) * .58, bog)) * firm; this.soft[k] = 255 * Math.max(so, (sand * .22 + (1 - rock - mud - sand) * .065 + snow * .3 + clay * .13 + forest * .06 - dry * .045 + gravel * .02) * smooth(3, 5, rd[k] + n));   // piasek i śnieg też się kopią, trawa tylko trochę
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
  softness(x, z) {
    const fx = clamp((x + HALF) / STEP, 0, N - .001), fz = clamp((z + HALF) / STEP, 0, N - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i, s = this.soft;
    return ((s[k] * (1 - u) + s[k + 1] * u) * (1 - v) + (s[k + V] * (1 - u) + s[k + V + 1] * u) * v) / 255;
  }
  idx(x, z) { return clamp(Math.round((z + HALF) / STEP), 0, N) * V + clamp(Math.round((x + HALF) / STEP), 0, N); }
  surface(x, z, y = 99) {
    const k = this.idx(x, z) * 4, w = this.w, X = this.x;
    if (y < WATER - .05) return SURF.water;
    if (X[k + 1] > 120) return SURF.road;
    if (X[k] > 120) return SURF.snow;
    if (X[k + 3] > 120) return SURF.bog;
    const Y = this.y; for (let i = 0; i < 4; i++) if (Y[k + i] > 125) return SURF.clay + i;
    let m = 0; for (let i = 1; i < 4; i++) if (w[k + i] > w[k + m]) m = i; return m;
  }
}
