// Fizyka auta: bryła sztywna, 4 koła na sprężynach, poślizg opon, napęd 4x4.
import { DEEP, SURFACES, clamp, noise, WATER, HALF } from './terrain.js';
import { top as topOf, tops } from './rocks.js';
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const add = (a, b, s = 1) => { a.x += b.x * s; a.y += b.y * s; a.z += b.z * s; return a; };
export function rot(q, v) { const { x, y, z, w } = q, tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x); return v3(v.x + w * tx + y * tz - z * ty, v.y + w * ty + z * tx - x * tz, v.z + w * tz + x * ty - y * tx); }
const irot = (q, v) => rot({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, v);

// ---------- auta: x w lewo, y w górę od ziemi, z do przodu ----------
const BIAS = .7, G = 9.81, lerp3 = (a, b, k) => a + (b - a) * k;
const mirror = l => l.flatMap(([x, y, z]) => x ? [[x, y, z], [-x, y, z]] : [[x, y, z]]);
// sprężyna: pierwsze centymetry miękkie (koło opada w dziury), dalej twarda, na końcu gumowy odbój; auto stoi dokładnie w pozycji spoczynkowej
function sag(s) { s.C0 = (s.DROOP - s.MASS * G / 4 / s.K) / .65; }
const spring = (s, c) => { const e = Math.max(0, c - s.DROOP - s.BUMP * .5); return s.K * (c < s.C0 ? .35 * c : c - .65 * s.C0) + 1.1e6 * s.k * e * e; };
function spec(s) {
  const m = s.MASS / 2200, C = s.COM; s.k = m; s.REST = s.R + .017 - C.y; s.K = 44000 * m; s.CB = 4400 * m; s.CR = 7000 * m; s.ARB = 15000 * m; s.DROOP = .16; s.BUMP = .16; sag(s); s.H = C.y; s.mu = s.rk = null; s.float = 1; s.stiff = 215000;
  s.wheels = [[s.track, s.front], [-s.track, s.front], [s.track, s.rear], [-s.track, s.rear]]; s.HULL = mirror(s.hull).map(p => v3(p[0] - C.x, p[1] - C.y, p[2] - C.z));
  const lo = s.lo = Math.min(...s.hull.map(p => p[1])); s.BELLY = s.HULL.slice(); for (const x of [-.42, 0, .42]) for (let i = 0; i < 6; i++) s.BELLY.push(v3(x - C.x, lo - C.y + .02, lerp3(s.rear, s.front, i / 5) - C.z)); return s;
}
export const CARS = {
  explorer: spec({ intake: 1.75, name: 'Land Explorer', hp: 135, info: 'Ciężki diesel, spokojny i pewny. 135 KM, do 110 km/h.', MASS: 2200, COM: v3(0, .62, -.1), R: .388, track: .782, front: 1.196, rear: -1.434, I: v3(3300, 3700, 1150), force: 6200, low: 16000, power: 63000, top: 32, lowTop: 9.5, steer: .6, tune: 1,
    hull: [[.75, .45, 2.0], [.75, .42, -2.05], [.85, .42, 0], [.7, 1.15, 1.6], [.68, 2.1, .3], [.68, 2.1, -1.8], [.85, 1.2, -.3], [0, .45, 2.1]], BODY: [[1.45, 1.0], [0, 1.0], [-1.5, 1.0]] }),
  u469: spec({ intake: 1.0, name: 'U469', hp: 75, info: 'Najsłabszy, ale lekki i zwrotny. 75 KM, do 90 km/h.', MASS: 1650, COM: v3(0, .6, .08), R: .37, track: .724, front: 1.29, rear: -1.084, I: v3(2000, 2300, 800), force: 4500, low: 13800, power: 36000, top: 26.5, lowTop: 7.5, steer: .7, tune: 1.16,
    hull: [[.7, .5, 1.85], [.7, .5, -1.7], [.78, .42, 0], [.6, 1.15, 1.5], [.62, 1.88, .3], [.68, 1.88, -1.45], [.78, 1.1, -.3], [0, .5, 1.95], [0, 1, -2.0]], BODY: [[1.15, .9], [0, .9], [-1.15, .9]] }),
  defender: spec({ intake: 1.08, name: 'Defender', hp: 113, info: 'Powolny, ale z mocnym reduktorem. Wysoki i chwiejny. 113 KM, do 100 km/h.', MASS: 2000, COM: v3(0, .66, 0), R: .389, track: .705, front: 1.177, rear: -1.177, I: v3(2700, 2900, 1050), force: 5700, low: 18500, power: 52000, top: 29.5, lowTop: 7, steer: .63, tune: .92,
    hull: [[.75, .5, 1.9], [.7, .5, -1.95], [.82, .45, 0], [.7, 1.1, 1.6], [.6, 1.95, .2], [.74, 2.1, -1.8], [.85, 1.15, -.3], [0, .5, 1.98], [0, 1, -2.15]], BODY: [[1.2, .92], [0, .92], [-1.25, .92]] }),
  niva: spec({ intake: 0.9, name: 'Niva 1600', hp: 80, info: 'Mała, lekka i zwrotna, żwawa na piachu. 80 KM, do 105 km/h.', MASS: 1250, COM: v3(0, .56, .02), R: .382, track: .722, front: 1.11, rear: -1.11, I: v3(1450, 1650, 560), force: 3850, low: 10800, power: 39000, top: 32.5, lowTop: 8.5, steer: .68, tune: 1.22,
    hull: [[.7, .5, 1.7], [.7, .5, -1.8], [.8, .4, 0], [.7, 1.0, 1.4], [.55, 1.6, .2], [.6, 1.6, -1.3], [.8, 1.0, -.3], [0, .45, 1.8], [0, .6, -1.9]], BODY: [[1.05, .85], [0, .85], [-1.1, .85]] }),
  j33p: spec({ intake: 1.35, name: 'J33P III', hp: 190, info: 'Opancerzony wojskowy diesel. Najmocniejszy i najcięższy, najlepiej podjeżdża w błocie, ale skręca niechętnie. 190 KM, do 105 km/h.', MASS: 3000, COM: v3(0, .74, 0), R: .482, track: .823, front: 1.342, rear: -1.342, I: v3(5000, 5400, 1800), force: 9200, low: 25500, power: 92000, top: 30, lowTop: 9, steer: .56, tune: .8,
    hull: [[.9, .7, 1.95], [.9, .7, -2.05], [.95, .55, 0], [.8, 1.25, 1.7], [.7, 1.95, .3], [.75, 1.85, -.8], [.85, 1.45, -1.9], [0, .6, 2.05], [0, .7, -2.15]], BODY: [[1.45, 1.05], [.4, 1.05], [-.6, 1.05], [-1.55, 1.05]] }),
};

// ---------- tuning ----------
export const PARTS = {
  tire: [['Seryjne', 'Fabryczne koła tego auta.'], ['Terenowe', 'Głęboki bieżnik: dużo lepsze trzymanie w błocie, piasku i śniegu, trochę gorsze na szutrze.'], ['Szerokie terenowe', 'Lepsze na piasek, śnieg, skały i drogę. W błocie i bagnie słabsze od zwykłych terenowych.']],
  size: [['33 cale', .42], ['35 cali', .445], ['37 cali', .47]],
  rim: [['Stal', [.3, .3, .31, .85, .38]], ['Czarne', [.015, .015, .017, .4, .45]], ['Białe', [.75, .74, .7, .05, .4]], ['Złote', [.55, .3, .07, .9, .32]]],
  susp: [['Seryjne', 'Fabryczne zawieszenie tego auta.'], ['Terenowe 4x4', 'Mosty na podwójnych wahaczach z długimi amortyzatorami: trochę miększe, z większym skokiem, koła lepiej trzymają się nierówności.']],
  lift: [['Bez podniesienia', 0], ['+5 cm', .05], ['+10 cm', .1]],
  psi: [['Ciśnienie na drogę', 'Twarde opony: pewne prowadzenie i lekkie toczenie na asfalcie i szutrze.'], ['Ciśnienie w teren', 'Spuszczone powietrze: szerszy ślad i lepsze trzymanie na piasku, w błocie, śniegu i na skałach, gorsze na asfalcie i większy opór na twardym.']],
  eng: [['Seria', 1], ['Stopień 1', 1.2], ['Stopień 2', 1.45]],
};
export const STOCK = { tire: 0, size: 0, rim: 0, susp: 0, lift: 0, eng: 0, psi: 0 };
export function fixTune(t) {                       // tylko pasujące do siebie części: duże koła wymagają podniesienia
  const o = {}; for (const k in STOCK) o[k] = Number.isInteger(t?.[k]) && PARTS[k][t[k]] ? t[k] : 0;
  if (!o.susp) o.lift = 0; if (o.tire && o.size > o.lift) { o.susp = 1; o.lift = o.size; } return o;
}
//               trawa piasek skała błoto śnieg szuter woda
const T_MU = [1.1, 1.24, 1.08, 1.42, 1.32, .97, 1.2, 1.5, 1.34, 1.08, 1, 1.18, .94, 1], T_ROLL = [.95, .72, 1.05, .66, .8, 1.25, .8, .66, .8, .9, 1.15, .85, 1.35, 1.1];
const W_MU = [1.06, 1.34, 1.18, 1.04, 1.3, 1.06, 1.05, 1.12, 1.1, 1.14, 1.08, 1.12, 1.07, 1.04], W_ROLL = [.92, .6, .96, 1.05, .72, 1.02, .9, 1.05, .95, .86, 1, .88, 1.05, 1];      // szeroka opona
//            trawa piasek skała błoto śnieg szuter woda bagno glina żwir sucha ściółka asfalt drewno
const P_MU = [1.05, 1.14, 1.09, 1.07, 1.1, .97, 1.05, 1.08, 1.06, 1.04, .99, 1.05, .92, 1], P_ROLL = [1.05, .8, 1.1, .9, .85, 1.35, 1, .9, 1, 1, 1.3, 1, 1.6, 1.4];
export function tuned(id, tune) {
  const b = CARS[id], t = fixTune(tune), s = { ...b, tune2: t }, lift = PARTS.lift[t.lift][1], e = PARTS.eng[t.eng][1];
  if (t.tire) { const big = t.size * .05; s.R = PARTS.size[t.size][1] + Math.max(0, b.R - .4); const w = t.tire === 2; s.mu = (w ? W_MU : T_MU).map(x => x + big * .4); s.rk = (w ? W_ROLL : T_ROLL).map(x => x * (1 - big)); s.float = (w ? .74 : .8) - t.size * .07; s.rut = w ? .2 : .17; s.track = b.track + (w ? .07 : .05); s.wheels = b.wheels.map(([x, z]) => [Math.sign(x) * s.track, z]); }
  if (t.susp) { s.K = b.K * .86; s.CB = b.CB * .95; s.CR = b.CR * .95; s.ARB = b.ARB * .65; s.DROOP = .22; s.BUMP = .2; sag(s); }
  if (t.psi) { const m = s.mu || P_MU.map(() => 1), k = s.rk || P_MU.map(() => 1); s.mu = m.map((x, i) => x * P_MU[i]); s.rk = k.map((x, i) => x * P_ROLL[i]); s.float = (s.float || 1) * .84; s.stiff = 118000; }
  s.REST = b.REST - lift; s.H = b.COM.y + lift + s.R - b.R;
  const gear = b.R / s.R; s.force = b.force * e * gear; s.low = b.low * (1 + (e - 1) * .7) * gear; s.power = b.power * e; s.hp = Math.round(b.hp * e); s.top = b.top * (1 + (e - 1) * .32); return s;
}
export function rating(s) {                        // wartości 0..1 na paski w garażu
  const f = [3, 1, 4].reduce((a, i) => a + SURFACES[i].mu * (s.mu ? s.mu[i] : 1), 0) / 3;
  return { 'Moc': s.power / 134000, 'Przyczepność w terenie': f / .86, 'Prześwit': (s.H - .35) / .42, 'Skok zawieszenia': (s.DROOP + s.BUMP) / .5 };
}

// karoseria a płyta, kłoda lub garb: płytko wypycha w górę, a głębiej w bok, przez najbliższą ściankę
function side(o, x, z, pen) {
  const X = x - o.x, Z = z - o.z, u = X * o.c - Z * o.n, v = X * o.n + Z * o.c, w = o.k === 'log' ? o.r : o.w, a = w - Math.abs(u), b = o.l - Math.abs(v);
  if (pen < .3 || Math.min(a, b) > .7) return v3(0, 1, 0); const su = a < b ? Math.sign(u) || 1 : 0, sv = a < b ? 0 : Math.sign(v) || 1, l = 1 / Math.hypot(1, .3); return v3((su * o.c + sv * o.n) * l, .3 * l, (sv * o.c - su * o.n) * l);
}

export class Car {
  constructor(t, id) {
    this.t = t; this.p = v3(); this.q = { x: 0, y: 0, z: 0, w: 1 }; this.v = v3(); this.w = v3(); this.steer = 0; this.low = false; this.awd = true; this.lockR = this.lockF = false; this.obst = this.rocks = null; this.near = []; this.hit = 0; this.rpm = 800; this.gear = 1; this.throttle = 0;
    this.use(id);
  }
  use(id, tune) {
    const s = this.s = tuned(id, tune);
    this.resetMud(); this.winch = null;
    this.wheels = s.wheels.map(([x, z]) => ({ x, z: z - s.COM.z, y: s.REST, om: 0, ang: 0, ground: false, slip: 0, load: 0, surf: 0, c: v3(), n: v3(0, 1, 0), comp: 0, sink: 0, soft: 0, px: 1e9, pz: 1e9, pd: 0, cap: 0 }));
  }
  resetMud() { this.dead = false; this.flood = this.choke = this.wade = 0; this.air = 9; this.odo = this.hi = 0; this.lo = -1; this.sunk = this.softAvg = 0; for (const w of this.wheels || []) w.sink = 0; }
  place(x, z, yaw, y0) {                             // y0: wysokość z zapisu, odróżnia jazdę po moście od jazdy pod mostem
    const { REST, H } = this.s;
    const n = this.t.normal(x, z, v3()); let h = this.t.height(x, z);
    if (this.rocks) for (const l = this.rocks.around(x, z, 5, []).filter(o => !o.thin || y0 === undefined || y0 > o.y - .5), c = Math.cos(yaw), s = Math.sin(yaw), a = [-2, -1, 0, 1, 2]; l.length;) { for (const i of a) for (const j of a) h = Math.max(h, tops(l, x + i * .45 * c + j * s, z - i * .45 * s + j * c)); break; }
    for (const w of this.wheels) w.ay = NaN; this.p = v3(x, h + H + .25, z); this.v = v3(); this.w = v3(); this.steer = 0;
    const c = Math.cos(yaw / 2), s = Math.sin(yaw / 2), a = { x: n.z, y: 0, z: -n.x, w: 1 + n.y }, l = 1 / Math.hypot(a.x, a.z, a.w);   // a: od pionu do normalnej
    a.x *= l; a.z *= l; a.w *= l;
    this.q = { x: a.x * c - a.z * s, y: a.w * s, z: a.z * c + a.x * s, w: a.w * c };
    for (const w of this.wheels) { w.om = 0; w.y = REST; } this.resetMud(); this.winch = null; this.tow?.reset(this);
  }
  get speed() { return dot(this.v, rot(this.q, v3(0, 0, 1))); }
  force(r, f, F, T) { add(F, f); add(T, cross(r, f)); }
  velAt(r) { return add(cross(this.w, r), this.v); }
  update(dt, inp) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n; this.hit = 0; if (this.rocks) { const l = this.rocks.around(this.p.x, this.p.z, 6, this.near); let n = 0; for (const o of l) if (!o.thin || this.p.y > o.y - .4) l[n++] = o; l.length = n; }
    for (let i = 0; i < n; i++) this.sub(h, inp);
  }
  // koło na skale: opona jako okrąg przetaczany po profilu głazu; za wysoka ściana odpycha zamiast unosić
  climb(w, i, top, up, fwd, left, d, range, F, T) {
    const R = this.s.R, KM = this.s.k, st = i < 2 ? this.steer : 0, c = Math.cos(st), s = Math.sin(st); let hx = fwd.x * c + left.x * s, hz = fwd.z * c + left.z * s; const l = 1 / (Math.hypot(hx, hz) || 1); hx *= l; hz *= l;
    if (up.y < .25) return d; const e = clamp(d, 0, range), cx = this.p.x + top.x - up.x * e, cz = this.p.z + top.z - up.z * e, ty = this.p.y + top.y; let best = -1e9, bs = 0, wall = 0, wx = 0, wz = 0, gx = 0, gz = 0;
    if (!this.near.some(o => Math.hypot(o.x - cx, o.z - cz) < o.R + R)) return d;
    const test = (f, a) => {
      const x = cx + hx * f + hz * a, z = cz + hz * f - hx * a, h = tops(this.near, x, z); if (h < -1e8) return; const need = h + Math.sqrt(R * R - f * f), lift = need - w.ay;
      if (lift > .1) { const e = .05, G = q => q < -1e8 ? h - .8 : q, X = (G(tops(this.near, x + e, z)) - G(tops(this.near, x - e, z))) / (2 * e), Z = (G(tops(this.near, x, z + e)) - G(tops(this.near, x, z - e))) / (2 * e), g = Math.hypot(X, Z); if (g > 1.3) { const p = Math.min(lift / g, .3); if (p > wall) { wall = p; wx = x; wz = z; gx = -X / g; gz = -Z / g; } return; } }
      if (need > best) { best = need; bs = f; }
    };
    for (let k = -6; k <= 6; k++) test(k / 6 * R * .97, 0); test(0, .09); test(0, -.09);
    if (wall) { const r = v3(wx - this.p.x, w.ay - this.p.y, wz - this.p.z), v = this.velAt(r), vn = v.x * gx + v.z * gz, N = clamp(wall * 130000 * KM - vn * 5000 * KM, 0, 40000 * KM), a = -(hx * gx + hz * gz); this.force(r, v3(gx * N, N * .7 * a * Math.tanh(w.om * R - v.y), gz * N), F, T); if (vn < -1.5) this.hit = Math.max(this.hit, -vn * .7); }
    const q = Math.max((ty - best) / up.y, -.25); if (q >= d || q >= range) return d;
    const f = bs / R, u = Math.sqrt(1 - f * f), x = cx + hx * bs, z = cz + hz * bs, h = best - R * u, A = tops(this.near, x + hz * .1, z - hx * .1), B = tops(this.near, x - hz * .1, z + hx * .1), t = A < -1e8 || B < -1e8 ? 0 : clamp((A - B) / .2, -.8, .8);
    const n = v3(-hx * f - hz * t * u, u, -hz * f + hx * t * u), m = 1 / Math.hypot(n.x, n.y, n.z); w.n.x = n.x * m; w.n.y = n.y * m; w.n.z = n.z * m; const V = Math.hypot(this.v.x, this.v.y, this.v.z); if (V > 7) add(F, this.v, -this.s.MASS * 2.2 * clamp((V - 7) / 6) * clamp((.97 - w.n.y) / .2));   // szybki najazd na ścianę: blacha i zawieszenie pochłaniają pęd
    w.rock = w.ground = true; w.surf = 2; w.hy = h; let hs = -1e9; for (const o of this.near) { const y = topOf(o, x, z); if (y > hs) { hs = y; w.surf = o.surf || 2; } } return q;
  }
  // woda: wypór w sześciu punktach podłogi (nadwozie powoli nabiera wody), opór zależny od zanurzenia i kierunku, zalany wlot powietrza gasi silnik
  water(dt, q, fwd, left, up, F, T) {
    const s = this.s, C = s.COM, fl = this.flood; let wet = 0, sum = 0;
    for (const z of [s.rear - .3, (s.rear + s.front) / 2, s.front + .3]) for (const x of [-.6, .6]) {
      const r = rot(q, v3(x, s.lo - C.y, z - C.z)), d = clamp(WATER - this.p.y - r.y, 0, 1.1); if (d <= 0) continue; wet++; sum += d; const V = this.velAt(r), A = (s.front - s.rear + .9) * 1.6 / 6;
      const f = dot(V, fwd), l = dot(V, left), vf = Math.abs(f), vl = Math.abs(l), kf = 500 * d * .27 * (.7 * vf + .4), kl = 500 * d * A * .75 * (1.1 * vl + .5);   // z przodu wąsko, bokiem szeroko
      this.force(r, v3(-fwd.x * f * kf - left.x * l * kl, 9810 * A * Math.min(d, .9) * .34 * (1 - .75 * fl) - V.y * A * 900 * Math.min(1, d * 2), -fwd.z * f * kf - left.z * l * kl), F, T);
    }
    let ww = 0; for (const w of this.wheels) ww += clamp((WATER - w.c.y) / s.R + 1, 0, 2); if (ww) { const f = dot(this.v, fwd), k = ww * (12 + 13 * Math.abs(f)); add(F, fwd, -f * k); }     // same koła też rozpychają wodę
    this.wade = sum / 6; this.flood = clamp(fl + dt * (wet ? sum / 6 * .22 : 0) - (sum < .3 ? dt * .25 : 0));
    const a = rot(q, v3(.7, s.intake - C.y, s.front * .55 - C.z)); this.air = this.p.y + a.y - WATER; this.choke = clamp((this.choke || 0) + (this.air < 0 ? dt / 1.1 : -dt)); if (this.choke >= 1) this.dead = true;
  }
  sub(dt, inp) {
    const { R, MASS, I, REST, K, CB, CR, DROOP, BUMP, ARB, HULL, BODY, mu: TM, rk: TR, k: KM } = this.s;
    const { q, t } = this, fwd = rot(q, v3(0, 0, 1)), up = rot(q, v3(0, 1, 0)), left = rot(q, v3(1, 0, 0)), sp = dot(this.v, fwd), as = Math.abs(sp);
    const F = v3(0, -MASS * G, 0), T = v3();
    const max = this.s.steer * (this.lockF && this.awd ? .8 : 1) / (1 + as * .055 + as * as * .003), target = inp.steer * max, rate = (Math.abs(target) < Math.abs(this.steer) ? 3.2 : 1.9) * dt;
    this.steer += clamp(target - this.steer, -rate, rate);
    const back = inp.rev || 0; let thr = this.dead ? 0 : inp.gas - back, brake = inp.brake; if (this.p.y > WATER + 1.4) { this.flood = Math.max(0, this.flood - dt * .3); this.choke = this.wade = 0; this.air = 9; }
    if (sp > 1.2 && back > 0) brake = Math.max(brake, back); else if (sp < -1.2 && inp.gas > 0) brake = Math.max(brake, inp.gas); if (brake > 0) thr = 0;      // wsteczny wchodzi dopiero po zatrzymaniu, do tego czasu hamuje
    // hamulce: 70% momentu na przód, 30% na tył. Gdy odciążona oś traci docisk, siła na chwilę maleje, żeby auto nie stawało na nosie
    const W0 = this.wheels, lite = (sp >= 0 ? W0[2].load + W0[3].load : W0[0].load + W0[1].load) / (MASS * G), hold = clamp((lite - .07) / .13, .12, 1), BT = brake * hold * 1.2 * MASS * G * R;
    // tył dostaje tyle, żeby naprawdę wychodziło 30%, także gdy ABS odpuszcza przód na śliskim
    const BR = Math.max(.004 * MASS * G * R, Math.min(BT * (1 - BIAS), (Math.abs(W0[0].fx || 0) + Math.abs(W0[1].fx || 0)) * R * (1 - BIAS) / BIAS)) / 2;
    const stop = brake, idle = !inp.gas && !inp.brake && !back; if (idle && !this.winch) brake = as < 1.6 ? .5 : .025; if (inp.hand) thr *= .3;
    this.throttle = Math.abs(thr);
    const top = this.low ? this.s.lowTop : this.s.top * (this.awd ? 1 : 1.04), rev = this.low ? 5 : 10, lim = thr > 0 ? top : rev;
    const awd = this.awd, axF = (this.wheels[0].om + this.wheels[1].om) / 2, axR = (this.wheels[2].om + this.wheels[3].om) / 2, mean = awd ? (axF + axR) / 2 : axR, ws = Math.abs(mean * R);
    // koleina: tam, gdzie auto już przejechało, błoto stawia mniejszy opór, więc bujanie w przód i w tył pomaga
    this.odo += sp * dt; if (this.sunk < .03) this.lo = this.hi = this.odo; const inRut = this.odo > this.lo && this.odo < this.hi;
    this.hi = Math.max(this.hi, this.odo); this.lo = Math.min(this.lo, this.odo); if (this.hi - this.lo > 2.2) { if (this.odo >= this.hi) this.lo = this.hi - 2.2; else if (this.odo <= this.lo) this.hi = this.lo + 2.2; }
    const crawl = this.low && this.softAvg > .3 ? clamp((as + 5.6 - ws) / 1.5) : 1;          // reduktor w błocie: koła mielą równo i powoli, bez wyrywania dziury
    let drive = crawl * thr * Math.min(this.low ? this.s.low : this.s.force, this.s.power / Math.max(ws, 1)) * clamp((lim - ws) / 2.5);
    // hamowanie silnikiem: puszczony gaz, reduktor trzyma auto na zjeździe prawie w miejscu, zwykłe przełożenie tylko lekko przytrzymuje
    if (!thr && !stop && !inp.hand && !this.winch && ws > .8) drive = -Math.sign(mean) * (this.low ? this.s.low * .75 * clamp((ws - .8) / 2.4) : this.s.force * .14 * clamp((ws - 2) / 9));
    // zawieszenie
    const W = this.wheels;
    for (const w of W) {
      const top = rot(q, v3(w.x, REST + BUMP, w.z)); let len = BUMP + DROOP + .02, d = 0, cx, cz, hh;
      const range = len; w.ground = false; d = range;
      for (let it = 0; it < 2; it++) {
        cx = this.p.x + top.x - up.x * d; cz = this.p.z + top.z - up.z * d; t.normal(cx, cz, w.n);
        const px = cx - w.n.x * R, pz = cz - w.n.z * R; w.surf = t.surface(px, pz, 99); const s = SURFACES[w.surf];
        hh = t.height(px, pz) + t.roadLift(px, pz) + noise(px * 1.3, pz * 1.3) * s.bump * clamp(as * .25 + .3) - w.sink;
        const den = dot(up, w.n); if (den < .25) { d = range; break; }
        const cy = this.p.y + top.y, D = (cy - hh) * w.n.y + (this.p.x + top.x - px) * w.n.x + (this.p.z + top.z - pz) * w.n.z;
        d = (D - R) / den; if (d >= range) break; w.ground = true;
        if (it === 1 || d < -.1) break;
      }
      w.rock = false; if (this.near.length) d = this.climb(w, W.indexOf(w), top, up, fwd, left, d, range, F, T);
      if (d >= range) { w.ground = false; d = range; }
      w.pen = d < 0 ? -d : 0; d = Math.max(d, 0);
      w.comp = range - d; w.y = REST + BUMP - d + Math.min(w.pen, .05); w.gy = w.rock ? w.hy : hh + w.sink;
      w.r = rot(q, v3(w.x, w.y, w.z)); w.c = v3(this.p.x + w.r.x, this.p.y + w.r.y, this.p.z + w.r.z); w.ay = w.c.y;
    }
    // zapadanie kół
    let sum = 0, sof = 0, i4 = 0;
    for (const w of W) {
      w.soft = w.ground && !w.rock ? t.softness(w.c.x, w.c.z) : 0; const Q = SURFACES[w.surf], deep = DEEP * w.soft, rest = deep * Q.rest * this.s.float, spin = Math.abs(w.om * R - sp); w.shear = Q.mu < .65 && this.throttle > .05 ? clamp(w.soft * 2.4) : 0;   // błoto, bagno, śnieg i glina ścinają się pod oponą, więc koło buksuje już podczas jazdy
      w.flat = Math.min((w.load || 0) / (this.s.stiff * KM), .1);                      // ugięcie opony pod ciężarem (rysuje je main.js)
      if (w.ground) {
        if (w.surf === 12 || w.rock) w.sink *= 1 - Math.min(1, 12 * dt);            // na asfalcie nic się nie zapada
        const hole = w.surf === 12 || w.rock ? 0 : t.field.depth(w.c.x, w.c.z);                       // koło wpada w to, co już jest wykopane
        if (w.sink < rest) w.sink = Math.min(rest, w.sink + (.22 + as * .12) * dt); else w.sink += (rest - w.sink) * Math.min(1, as * dt / 2.6);
        if (hole > w.sink && !this.winch) w.sink = Math.min(hole, w.sink + (.5 + as * .5) * dt);
        // buksowanie wyrzuca ziemię spod koła, a mocne pchanie bez ruchu ją ścina i też pogłębia dziurę
        const push = w.surf === 7 && !this.low && as < .8 ? this.throttle * .5 : 0, dig = Math.max(clamp((spin - Q.slip - 3.5 * w.shear) / 4) * Q.dig * (this.low ? .06 : 1), push);
        if (dig > 0 && w.sink < deep) w.sink = Math.min(deep, w.sink + (.03 + deep) * .38 * dig * dt * (1.15 - w.sink / deep));
      } else w.sink *= 1 - Math.min(1, 2 * dt);
      if (this.winch && w.sink > rest) w.sink = Math.max(rest, w.sink - .055 * dt);      // lina powoli wyrywa koła z błota
      if (w.ground && w.surf !== 6 && !w.rock) {
        const m = Math.hypot(w.c.x - w.px, w.c.z - w.pz); if (!(m < .05) || w.sink > w.pd + .003) {
          const st = i4 < 2 ? this.steer : 0, c = Math.cos(st), s = Math.sin(st), X = fwd.x * c + left.x * s, Z = fwd.z * c + left.z * s, l = 1 / (Math.hypot(X, Z) || 1), thr = spin > 1.5 && w.sink > .03 ? clamp(spin / 7) * .55 * Math.sign(w.om * R - sp || 1) : 0;
          t.field.stamp(w.c.x, w.c.z, X * l, Z * l, w.sink, this.s.rut || .135, clamp(.35 + w.soft * 1.2), thr); w.px = w.c.x; w.pz = w.c.z; w.pd = w.sink;
        }
      }
      i4++;
      sum += w.sink; sof += w.soft;
    }
    this.sunk = sum / 4; this.softAvg = sof / 4;
    for (let i = 0; i < 4; i++) {
      const w = W[i], o = W[i ^ 1]; w.load = 0;
      const st = i < 2 ? this.steer : 0, cs = Math.cos(st), sn = Math.sin(st), H = v3(fwd.x * cs + left.x * sn, fwd.y * cs + left.y * sn, fwd.z * cs + left.z * sn);
      let grip = 0, vf = 0, vs = 0, f, s, r, sx = 0, sy = 0, k = 0, dx = 1, dy = 1; const S = SURFACES[w.surf];
      if (w.ground) {
        r = v3(w.r.x - w.n.x * R, w.r.y - w.n.y * R, w.r.z - w.n.z * R); const vel = this.velAt(r), vu = dot(vel, w.n);
        let N = spring(this.s, w.comp) + (vu < 0 ? -vu * CB : -vu * CR) * (stop ? 1.35 : 1) + w.pen * 160000 * KM + ARB * (w.comp - (o.ground ? o.comp : 0)) * .5; if (w.rock) N /= clamp(dot(up, w.n), .55, 1);
        if (w.pen > .015 && vu < -1.6) this.hit = Math.max(this.hit, -vu * .75);      // dobicie zawieszenia
        N = clamp(N, 0, 42000 * KM) * clamp((dot(up, w.n) - .25) / .3); w.load = N; this.force(w.r, v3(w.n.x * N, w.n.y * N, w.n.z * N), F, T);      // auto na boku: koło nie wystrzeliwuje go w górę
        const a = dot(H, w.n); f = v3(H.x - w.n.x * a, H.y - w.n.y * a, H.z - w.n.z * a); const l = 1 / (Math.hypot(f.x, f.y, f.z) || 1); f.x *= l; f.y *= l; f.z *= l; s = cross(w.n, f);
        vf = dot(vel, f); vs = dot(vel, s); let mu = S.mu * (TM ? TM[w.surf] : 1) * (w.rock ? 1.2 : 1); if (w.gy < WATER - .1) mu *= .75; if (inp.hand && i > 1) mu *= .8; if (stop) mu *= 1 + stop * (S.mu > .9 ? .26 : .5);
        mu *= 1 - .3 * clamp(w.sink / R); mu *= clamp(1.08 - .08 * N / (MASS * G / 4), .78, 1.06); grip = mu * N;   // przeciążona opona trzyma coraz mniej na każdy kilogram, więc liczy się rozkład ciężaru
        dx = .12 + .09 * Math.abs(vf) + .23 * clamp(as); if (w.shear) { const e = Math.abs(w.om * R - vf), m = w.surf === 3 ? 2.8 : .8, d2 = dx * (1 + 45 * w.shear); dx = 1 / (1 / d2 + Math.max(0, 1 - m * w.shear / Math.max(e, .01)) / (dx * 2)); }   // najpierw ścina się błoto, dopiero potem bieżnik łapie
        dy = .1 + .11 * Math.abs(vf) + .06 * clamp(as);
        sx = (w.om * R - vf) / dx; sy = -vs / dy; const rho = Math.hypot(sx, sy) || 1e-6; w.slip = rho; k = grip * Math.tanh(rho) / rho * (1 - .14 * clamp((rho - 1.5) / 3));
      } else { w.slip = 0; w.fx = 0; }
      const cap = grip;
      // obrót koła rozwiązany półniejawnie, stabilny przy dużej sztywności opony
      const IW = 2.4, kx = k / dx; let tq = 0;
      // napęd: moment dzielony na osie; otwarty dyferencjał daje obu kołom tyle, ile utrzyma słabsze, a nadmiar tylko je rozkręca
      if (awd || i > 1) {
        const half = drive * R * (awd ? .25 : .5), lock = i < 2 ? this.lockF : this.lockR, ax = i < 2 ? axF : axR; tq = half;
        if (!lock) { const lim2 = Math.min(w.cap, o.cap) * R + 70 * KM; if (Math.abs(half) > lim2 && w.cap > o.cap) tq = Math.sign(half) * lim2; tq += (ax - w.om) * 22 * KM; }
        if (awd) tq += (mean - ax) * (stop ? 30 : 300) * KM;               // skrzynia rozdzielcza łączy przód z tyłem
      }
      w.om = (w.om + dt / IW * (tq + kx * vf * R)) / (1 + dt / IW * kx * R * R);
      // ABS zawsze czynny: nie pozwala kołu zwolnić poniżej poślizgu, przy którym opona trzyma najlepiej
      const hb = inp.hand && i > 1, abs = stop && !hb && Math.abs(vf) > 1 ? Math.max(Math.abs(vf) - 1.7 * dx, Math.abs(vf) * .6) / R : 0;
      const bt = ((stop ? (i < 2 ? BT * BIAS / 2 : BR) : brake * 3600 * KM) + (hb ? 5200 * KM : 0)) * dt / (IW + (kx * R * R) * dt), o0 = Math.abs(w.om);
      w.om = Math.sign(w.om) * Math.max(o0 - bt, Math.min(o0, abs)); w.ang += w.om * dt; w.cap = cap;
      if (w.ground) {
        let fx = clamp(kx * (w.om * R - vf), -grip, grip), fy = k * sy * .95; { // stojąca opona trzyma się gruntu sprężyście, więc auto nie zsuwa się powoli po zboczu
          const g = this.throttle > .1 ? 0 : clamp(1.6 - Math.hypot(vf, vs) * 4), h = Math.abs(w.om) < .02 ? g : 0, KS = 70000 * KM, m = grip * .95 / KS; w.by = clamp((w.by || 0) + vs * dt, -m, m) * (g > 0 ? 1 : 0); w.bx = clamp((w.bx || 0) + vf * dt, -m, m) * (h > 0 ? 1 : 0); fy = clamp(fy - KS * w.by * g, -grip, grip); fx = clamp(fx - KS * w.bx * h, -grip, grip); }
        fx -= (awd ? 1 : .85) * S.roll * (TR ? TR[w.surf] : 1) * w.load * clamp(vf * 1.5, -1, 1) * (this.low ? .6 : 1);
        if (w.sink > .01) fx -= w.load * S.res * (.1 * clamp(w.soft * 2.5) + 1.05 * Math.pow(w.sink / R, 1.15)) * (inRut ? .5 : 1) * clamp(vf * 12, -1, 1);   // pchanie błota przed kołem
        w.fx = fx; const ah = stop ? .6 * this.s.H * stop : 0;      // wahacze przeciwdziałają nurkowaniu: część siły hamowania przechodzi na ramę wyżej
        this.force(v3(r.x + up.x * ah, r.y + up.y * ah, r.z + up.z * ah), v3(f.x * fx, f.y * fx, f.z * fx), F, T);
        this.force(v3(r.x + up.x * .22, r.y + up.y * .22, r.z + up.z * .22), v3(s.x * fy, s.y * fy, s.z * fy), F, T);   // wyżej niż opona: mniej wywrotek
      }
    }
    // blokady: oba koła osi kręcą się razem
    if (this.lockR) W[2].om = W[3].om = (W[2].om + W[3].om) / 2;
    if (awd && this.lockF) W[0].om = W[1].om = (W[0].om + W[1].om) / 2;
    // wyciągarka: lina od przedniego zderzaka do kotwicy
    if (this.winch) {
      const r = rot(q, v3(0, .5 - this.s.COM.y, this.s.front + .75)), a = this.winch, dx = a.x - this.p.x - r.x, dy = a.y - this.p.y - r.y, dz = a.z - this.p.z - r.z, L = Math.hypot(dx, dy, dz), vel = this.velAt(r), n = v3(dx / L, dy / L, dz / L), v = dot(vel, n);
      a.len = L; const N = this.s.MASS * 12.5 * clamp((1.1 - v) / .4); this.force(r, v3(n.x * N, n.y * N * .4, n.z * N), F, T);
    }
    if (this.tow) { if (this.rocks) this.rocks.around(this.tow.x, this.tow.z, 2.5, this.tow.near); this.tow.sub(dt, this, F, T, this.obst); }
    // karoseria o ziemię
    for (const b of HULL) {
      const r = rot(q, b), x = this.p.x + r.x, z = this.p.z + r.z, pen = t.height(x, z) - (this.p.y + r.y); if (pen <= 0) continue;
      const n = t.normal(x, z, v3()), vel = this.velAt(r), vn = dot(vel, n), N = Math.max(0, Math.min(pen, .4) * n.y * 110000 * KM - vn * 5500 * KM); if (vn < -1.5) this.hit = Math.max(this.hit, -vn);
      const tv = v3(vel.x - n.x * vn, vel.y - n.y * vn, vel.z - n.z * vn), l = Math.hypot(tv.x, tv.y, tv.z), fr = -.45 * N / Math.max(l, .4);
      this.force(r, v3(n.x * N + tv.x * fr, n.y * N + tv.y * fr, n.z * N + tv.z * fr), F, T);
    }
    // karoseria o skały: te same punkty i podwozie między kołami
    if (this.near.length) for (const b of this.s.BELLY) {
      const r = rot(q, b), x = this.p.x + r.x, z = this.p.z + r.z, y = this.p.y + r.y; let o = null, h = y; for (const a of this.near) { const k = topOf(a, x, z); if (k > h) { h = k; o = a; } } if (!o) continue;
      const e = .06, gx = (topOf(o, x + e, z) - topOf(o, x - e, z)) / (2 * e), gz = (topOf(o, x, z + e) - topOf(o, x, z - e)) / (2 * e), ok = Math.abs(gx) < 50 && Math.abs(gz) < 50, pen = h - y; let n;
      if (o.f) n = side(o, x, z, pen); else if (ok && (pen < .5 || Math.hypot(gx, gz) > .8)) { const l = 1 / Math.hypot(gx, 1, gz); n = v3(-gx * l, l, -gz * l); } else { const ex = x - o.x, ez = z - o.z, l = 1 / Math.hypot(ex, ez, .3); n = v3(ex * l, .3 * l, ez * l); }
      const vel = this.velAt(r), vn = dot(vel, n), N = clamp(Math.min(pen * n.y, .35) * 150000 * KM - vn * 7000 * KM, 0, 90000 * KM); if (N > 400 && (o.surf || 2) === 2) { const sv = Math.hypot(vel.x - n.x * vn, vel.z - n.z * vn) + Math.max(0, -vn); if (sv > .9 && sv > (this.scrape?.v || 0)) this.scrape = { x, y: h, z, v: sv }; } if (vn < -1.5) this.hit = Math.max(this.hit, -vn);
      const tv = v3(vel.x - n.x * vn, vel.y - n.y * vn, vel.z - n.z * vn), fr = -.3 * N / Math.max(Math.hypot(tv.x, tv.y, tv.z), .4); this.force(r, v3(n.x * N + tv.x * fr, n.y * N + tv.y * fr, n.z * N + tv.z * fr), F, T);
    }
    // drzewa i przeszkody (skały mają własny kształt, wyżej)
    if (this.obst) for (const [bz, br] of BODY) {
      const r = rot(q, v3(0, .1, bz)), x = this.p.x + r.x, z = this.p.z + r.z;
      this.obst(x, z, o => {
        if (o.rock) return;
        const ex = x - o.x, ez = z - o.z, d = Math.hypot(ex, ez), pen = br + o.r - d; if (pen <= 0 || this.p.y - .6 > o.top) return;
        const n = v3(ex / (d || 1), 0, ez / (d || 1)), vel = this.velAt(r), vn = dot(vel, n), vt = vel.x * n.z - vel.z * n.x;
        if (o.thin) {                                    // cienkie drzewko: ugina się i pęka, gdy nacisk przekroczy wytrzymałość
          const N = clamp(pen * 90000 * KM - vn * 5000, 0, 13000); this.force(r, v3(n.x * N, 0, n.z * N), F, T); if (N >= 13000 || pen > .16) { const V = Math.hypot(this.v.x, this.v.z), k = Math.max(0, 1 - 620 / MASS / Math.max(V, .5)); this.v.x *= k; this.v.z *= k; this.hit = Math.max(this.hit, Math.min(V * .16, 1.4)); this.fell?.(o, V); } return;
        }
        // gruby pień: blacha zgniata się coraz twardziej i prawie nie oddaje energii, tarcie obraca auto przy uderzeniu bokiem
        const N = clamp(Math.min(pen, .5) * 150000 * KM * (vn > 0 ? .35 : 1 + pen * 5) - vn * 12000 * KM, 0, 460000 * KM), Ft = -clamp(vt * 4000 * KM, -.35 * N, .35 * N); if (vn < -1) { this.hit = Math.max(this.hit, -vn); this.bump?.(o, -vn); }
        this.force(v3(r.x, r.y - .12, r.z), v3(n.x * N + n.z * Ft, 0, n.z * N - n.x * Ft), F, T);
      });
    }
    // powietrze, woda, granica mapy
    const V = Math.hypot(this.v.x, this.v.y, this.v.z); add(F, this.v, -.75 * V);
    this.depth = clamp((WATER - (this.p.y - .35)) / 1.2); if (this.p.y < WATER + 1.4) this.water(dt, q, fwd, left, up, F, T);
    const B = HALF - 14; for (const a of ['x', 'z']) if (Math.abs(this.p[a]) > B) F[a] -= (this.p[a] - Math.sign(this.p[a]) * B) * 30000 + this.v[a] * 6000;
    // całkowanie
    add(this.v, F, dt / MASS); const tl = irot(q, T), wl = irot(q, this.w);
    wl.x += dt * (tl.x - (I.z - I.y) * wl.y * wl.z) / I.x; wl.y += dt * (tl.y - (I.x - I.z) * wl.z * wl.x) / I.y; wl.z += dt * (tl.z - (I.y - I.x) * wl.x * wl.y) / I.z;
    const da = 1 - .25 * dt; wl.x *= da; wl.y *= da; wl.z *= da; this.w = rot(q, wl); const wm = Math.hypot(this.w.x, this.w.y, this.w.z); if (wm > 9) { this.w.x *= 9 / wm; this.w.y *= 9 / wm; this.w.z *= 9 / wm; }
    add(this.p, this.v, dt); const { x, y, z } = this.w, hd = dt / 2;
    const Q = { x: q.x + hd * (x * q.w + y * q.z - z * q.y), y: q.y + hd * (y * q.w + z * q.x - x * q.z), z: q.z + hd * (z * q.w + x * q.y - y * q.x), w: q.w - hd * (x * q.x + y * q.y + z * q.z) }, l = 1 / Math.hypot(Q.x, Q.y, Q.z, Q.w);
    this.q = { x: Q.x * l, y: Q.y * l, z: Q.z * l, w: Q.w * l };
    // skrzynia tylko do dźwięku i zegarów
    const G5 = this.low ? [0, 3.2, 6.2, 9, 14] : [0, 7, 13, 20, 28, 60]; let g = 1; while (g < G5.length - 1 && ws > G5[g]) g++;
    this.gear = sp < -.5 ? -1 : g; const rp = this.dead ? 0 : 850 + clamp((ws - (g > 1 ? G5[g - 1] * .45 : 0)) / (Math.min(G5[g], 40) - (g > 1 ? G5[g - 1] * .45 : 0))) * 3300 + this.throttle * 450; this.rpm += (rp - this.rpm) * Math.min(1, dt * 9);
  }
}
