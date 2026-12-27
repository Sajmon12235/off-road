// Dźwięk: silniki z prawdziwych nagrań (tools/nagrania.py), opony i reszta liczone w grze.
import { clamp, lerp, rng, smooth } from './terrain.js';

// cyl: cylindry, order: nierówność odstępów zapłonu, res: rezonanse wydechu (Hz), knock: klekot diesla, rough: nierówna praca
export const ENGINES = {
  explorer: { cyl: 6, idle: 680, max: 3900, res: [68, 142, 265, 520], tail: .021, knock: .34, rough: .1, gap: 0, turbo: .8, whine: .12, vol: 1, lp: 2300 },      // rzędowa szóstka diesla z turbiną
  u469:     { cyl: 4, idle: 720, max: 4100, res: [94, 205, 410, 880], tail: .014, knock: .05, rough: .42, gap: .06, turbo: 0, whine: .55, vol: .95, lp: 3100, tin: 1 },   // stara benzynowa czwórka, dziurawy tłumik
  niva:     { cyl: 4, idle: 830, max: 5400, res: [118, 248, 520, 1080], tail: .012, knock: .03, rough: .2, gap: .04, turbo: 0, whine: .75, vol: .9, lp: 3900, tin: .7 },   // mała benzynowa czwórka i wyjąca skrzynia
  j33p:     { cyl: 8, idle: 610, max: 3300, res: [54, 116, 220, 430], tail: .026, knock: .5, rough: .14, gap: .08, turbo: 1, whine: .35, vol: 1, lp: 2000 },      // wielki diesel z turbiną
  defender: { cyl: 4, idle: 790, max: 4000, res: [80, 168, 330, 690], tail: .017, knock: .75, rough: .2, gap: .02, turbo: .35, whine: .3, vol: 1, lp: 2700, tin: .5 },   // czterocylindrowy klekoczący diesel
};

// Nagrania: jaguar to Dan_AudioFile (CC BY 4.0), dizel to bojan_t95 (CC0). pitch: tempo pętli od biegu jałowego do pełnych obrotów, syn: ile syntezy zostaje w tle
const REC = {
  explorer: { set: 'dizel', pitch: [.86, 3.3], syn: .16, lp: 5200, vol: 1.3 },
  defender: { set: 'dizel', pitch: [.97, 3.6], syn: .12, lp: 5000, vol: 1.3 },
  j33p: { set: 'dizel', pitch: [.66, 2.7], syn: .22, lp: 4000, vol: 1.3 },
  niva: { set: 'jaguar', pitch: [1.1, 4.5], syn: .1, lp: 6200, vol: 1.35 },
  u469: { set: 'jaguar', pitch: [.86, 3.5], syn: .16, lp: 4300, vol: 1.35 },
};
// pętle: niskie obroty bez gazu i z gazem, wysokie bez gazu i z gazem; k: o ile wyżej brzmią wysokie, x: gdzie następuje przejście
const tape = (n, k, x) => ({ f: ['off', 'on', 'off2', 'on2'].map(e => n + '_' + e), k: [1, 1, k, k], x }), SETS = { jaguar: tape('jaguar', 103 / 33.6, [1.35, 2.5]), dizel: tape('dizel', 2.4, [1.1, 1.95]) };
// długość pętli w sekundach; w pliku jest po pół sekundy zapasu z obu stron
const LEN = { jaguar_off: 14.3866, jaguar_on: 14.3866, jaguar_off2: 12.10451, jaguar_on2: 12.10451, dizel_off: 15.54785, dizel_on: 15.54785, dizel_off2: 13.29023, dizel_on2: 13.29023 };
const TAU = Math.PI * 2;
function ring(b, sr, at, f, decay, amp, ph = 0) { const n = b.length, L = Math.min(n, decay * 6 * sr | 0), w = TAU * f / sr, k = Math.exp(-1 / (decay * sr)); let a = amp, i = Math.round(at * sr); const att = Math.max(3, .0006 * sr); for (let j = 0; j < L; j++) { b[((i + j) % n + n) % n] += a * Math.sin(w * j + ph) * (j < att ? j / att : 1); a *= k; } }
function level(b, rms, drive = 1) { let m = 0, s = 0; for (const x of b) m += x; m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; s += b[i] * b[i]; } const g = rms / Math.sqrt(s / b.length + 1e-12); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * g * drive) / drive; return b; }
// filtr na pętli: drugi przebieg zaczyna tam, gdzie skończył pierwszy, więc nie słychać szwu
function filt(b, sr, type, f, q = .7) { const w = TAU * Math.min(f, sr * .45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; let B; if (type === 'lp') B = [(1 - c) / 2, 1 - c, (1 - c) / 2]; else if (type === 'hp') B = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; else B = [al, 0, -al]; const [b0, b1, b2] = B.map(x => x / a0), a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const o = new Float32Array(b.length); for (let p = 0; p < 2; p++) for (let i = 0; i < b.length; i++) { const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y; } return o; }
const white = (n, r) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = r() * 2 - 1; return b; };
const mixIn = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * k; return a; };

const cyc0 = rpm => 120 / rpm;
export function engineLoop(E, rpm, load, sr) {          // długa pętla z cykli pracy, każdy trochę inny
  const cyc = 120 / rpm, C = Math.round(5.2 / cyc0(rpm)), n = Math.round(cyc * C * sr), b = new Float32Array(n), kn = new Float32Array(n), r = rng(rpm | 0), own = []; for (let i = 0; i < E.cyl; i++) own.push(1 + (r() - .5) * E.rough * 1.6);
  for (let c = 0; c < C; c++) for (let i = 0; i < E.cyl; i++) {
    const t = (c + (i + (i & 1 ? E.gap : 0)) / E.cyl) * cyc + (r() - .5) * E.rough * .05 * cyc / E.cyl, a = own[i] * (1 + (r() - .5) * E.rough) * (load ? 1 : .62), miss = E.rough > .3 && r() < .06 ? .35 : 1;
    E.res.forEach((f, k) => ring(b, sr, t, f * (1 + (r() - .5) * .03), E.tail * (load ? 1 : .8) / (1 + k * .45), a * miss * (load ? [.62, .85, .95, .8] : [.75, .68, .5, .28])[k], k * .7));
    if (load) ring(b, sr, t, E.res[3] * 1.9, .0035, a * .3, 0);
    if (E.knock) for (let q = 0; q < 4; q++) ring(kn, sr, t + .0008 * q, [1150, 1720, 2480, 3350][q] * (1 + (r() - .5) * .1), .0042 - q * .0006, E.knock * (.55 + r() * .7) * (load ? .8 : 1) / (1 + q * .35), r() * 6);
    if (E.tin) for (let q = 0; q < 2; q++) ring(kn, sr, t + r() * .004, 2100 + r() * 2300, .006, E.tin * .12 * r(), 0);          // luźna osłona i zawory
  }
  const no = filt(white(n, r), sr, 'bp', 900, .5); for (let i = 0; i < n; i++) { const p = (i / sr / cyc * E.cyl) % 1; no[i] *= Math.exp(-p * 3.2); }   // powietrze w wydechu w rytmie zapłonów
  mixIn(b, no, load ? .7 : .25); mixIn(b, filt(b, sr, 'hp', 300, .6), load ? 1.9 : 1.3); level(b, .3); mixIn(b, level(kn, .001 + (E.knock * .16 + (E.tin || 0) * .03) * (load ? 1 : .85)), 1);   // więcej środka pasma, bo głośnik telefonu nie gra basu
  return level(b, load ? .27 : .19, load ? 1.7 : 1.1);
}

// opony: 0 to grudy i kamyki pod bieżnikiem, 1 to szum piachu i gumy; głośność faluje powoli, żeby nie było słychać powtórki
function tyreLoop(i, sr) {
  const n = sr * 7, r = rng(501 + i), W = () => white(n, r); let b;
  if (!i) { b = filt(W(), sr, 'bp', 420, .5); level(b, .05); mixIn(b, filt(W(), sr, 'lp', 150), 1.1); for (let k = 0; k < 2600; k++) ring(b, sr, r() * 7, 240 * Math.pow(12, r()), .0016 + r() * .007, .34 * Math.pow(r(), 2.2), r() * 6); }
  else { b = filt(filt(W(), sr, 'lp', 3000), sr, 'hp', 230); mixIn(b, filt(W(), sr, 'bp', 900, .6), .7); }
  const e = filt(W(), sr, 'lp', 2.2); level(e, 1); for (let k = 0; k < n; k++) b[k] *= 1 + clamp(e[k], -1.8, 1.8) * .13; return level(b, .19);
}
function winchLoop(sr) { const n = sr * 2, b = new Float32Array(n); for (const [f, a] of [[196, 1], [392, .7], [588, .5], [1176, .25], [1570, .3]]) for (let i = 0; i < n; i++) b[i] += Math.sin(TAU * f * i / sr) * a * (1 + .2 * Math.sin(TAU * 14 * i / n)); mixIn(b, filt(white(n, rng(1192)), sr, 'bp', 2400, 1), .8); return level(b, .12, 1.8); }
const SR = 28000, made = {};
const motor = id => made['e' + id] ||= (E => { const lo = 1150, hi = E.max * .68; return { lo, hi, d: [[lo, 0], [lo, 1], [hi, 0], [hi, 1]].map(([r, l], i) => made[id + i] ||= engineLoop(E, r, l, SR)) }; })(ENGINES[id]);
// próbki powstają po trochu w tle, kiedy gracz ogląda lobby
export function warm(id) { const E = ENGINES[id], q = [0, 1, 2, 3].map(i => () => { made[id + i] ||= engineLoop(E, i < 2 ? 1150 : E.max * .68, i & 1, SR); }); q.push(() => { made.t0 ||= tyreLoop(0, SR); }, () => { made.t1 ||= tyreLoop(1, SR); }); let n = 0; const next = () => { if (n < q.length) { q[n++](); setTimeout(next, 60); } }; setTimeout(next, 300); }
export function shot(kind, sr) {
  const L = { clunk: .25, rattle: .32, stone: .06, splash: .7, crash: .5, hiss: .4, crank: .85 }[kind], b = new Float32Array(L * sr | 0), r = rng(kind.length * 77 + 5), n = b.length, noise = (f, d, a, ty = 'bp') => { const w = filt(white(n, r), sr, ty, f, .8); for (let i = 0; i < n; i++) b[i] += w[i] * a * Math.exp(-i / sr / d); };
  if (kind === 'clunk') { ring(b, sr, 0, 78, .035, 1); ring(b, sr, .004, 165, .02, .5); noise(500, .012, .9); }
  if (kind === 'rattle') for (let i = 0; i < 9; i++) for (const f of [1450, 2350, 3900]) ring(b, sr, i * .024 * (1 + r() * .4), f * (1 + r() * .05), .007, .4 * Math.exp(-i * .35) * r(), r() * 6);
  if (kind === 'stone') { ring(b, sr, 0, 2600, .004, 1); ring(b, sr, .0004, 4300, .003, .6); }
  if (kind === 'splash') { noise(1400, .16, 1.2); noise(3200, .1, .7, 'hp'); noise(300, .1, .8); }
  if (kind === 'crash') { ring(b, sr, 0, 62, .07, 1.2); noise(420, .06, 1.6); for (const f of [830, 1310, 2140, 2970]) ring(b, sr, .003, f, .05, .22); }
  if (kind === 'hiss') noise(5200, .1, 1, 'hp');
  if (kind === 'crank') for (let i = 0; i < 8; i++) { ring(b, sr, .02 + i * .1, 72, .03, .9); ring(b, sr, .02 + i * .1, 210, .02, .5); for (let q = 0; q < 14; q++) ring(b, sr, .02 + i * .1 + q * .0068, 1500, .002, .16); }
  let m = 0; for (const x of b) m = Math.max(m, Math.abs(x)); const e = Math.min(n, .01 * sr | 0); for (let i = 0; i < n; i++) b[i] = b[i] / m * .9 * Math.min(1, (n - i) / e); return b;
}

// opony na podłożu: [grudy i kamyki, szum piachu, tempo, jasność w Hz], kolejność jak w SURFACES
const TYRES = [[.42, .3, .9, 2000], [.2, .8, .85, 2600], [.7, .3, 1.05, 3600], [.62, .3, .68, 1150], [.18, .75, .78, 2000], [.95, .5, 1.05, 6000], [.3, .75, .72, 1500], [.6, .3, .6, 900], [.55, .4, .8, 1700], [1.05, .5, 1.12, 7500], [.6, .55, 1, 4200], [.7, .3, .88, 2300], [.05, .34, 1.15, 1300], [.5, .1, .8, 1000]];

export class Sound {
  constructor() { this.on = true; this.floor = false;   // floor: odgłosy podłoża i opon
    this.g = {}; this.id = null; this.load = 0; this.boost = 0; this.last = {}; this.t = 0; }
  buf(d) { const b = this.c.createBuffer(1, d.length, this.sr); b.copyToChannel(d, 0); return b; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.sr = SR;
    const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .16; const sh = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.15) / Math.tanh(1.15) * .92; } sh.curve = cv; cp.connect(sh).connect(c.destination); this.post = sh;   // miękki ogranicznik, żeby nic nie trzeszczało this.master = cp;
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.gain = gain; this.out = gain(0, cp); this.ui = gain(1, cp); this.ground = gain(.68, this.out); this.fx = gain(.65, this.out); this.shots = {};
    this.wh = c.createOscillator(); this.wh.type = 'triangle'; this.whg = gain(0, this.out); this.wh.connect(this.whg); this.wh.start(); this.tb = c.createOscillator(); this.tb.type = 'sine'; this.tbg = gain(0, this.out); this.tb.connect(this.tbg); this.tb.start();
  }
  loop(k, kind, to) { const s = this.c.createBufferSource(), g = this.gain(0, to); s.buffer = this.buf(made[kind] ||= winchLoop(SR)); s.loop = true; s.connect(g); s.start(0, Math.random() * 1.9); return this.g[k] = { s, g: g.gain, r: s.playbackRate }; }
  layer(k) { return this.g[k] || this.loop(k, k, this.ground); }
  play1(kind, vol, rate = 1, to = this.fx, when = 0) { if (!this.c || !this.on) return; const b = this.shots[kind] ||= this.buf(shot(kind, this.sr)), s = this.c.createBufferSource(), g = this.gain(vol, to); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(this.c.currentTime + when); s.onended = () => g.disconnect(); }
  rare(kind, gap) { const t = this.c.currentTime; if (t - (this.last[kind] || -9) < gap) return false; this.last[kind] = t; return true; }
  bank(id) { return (this.banks ||= {})[id] ||= (m => ({ lo: m.lo, hi: m.hi, b: m.d.map(d => this.buf(d)) }))(motor(id)); }
  engine(id) {                                 // cztery warstwy: niskie i wysokie obroty, z gazem i bez
    if (this.id === id) return; [...(this.eng || []), ...(this.rec?.l || [])].forEach(e => { try { e.s.stop(this.c.currentTime + .1); } catch {} }); if (this.rec) this.rec.dead = true; this.id = id; const E = ENGINES[id], B = this.bank(id), f = this.lp = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .8; f.frequency.value = E.lp; const h = this.c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 38; this.eg = this.gain(0, this.out); f.connect(h).connect(this.eg);
    this.eng = B.b.map(b => { const s = this.c.createBufferSource(), g = this.gain(0, f); s.buffer = b; s.loop = true; s.connect(g); s.start(); return { s, g: g.gain }; }); this.boost = 0; this.rec = null; { const rf = this.rf = this.c.createBiquadFilter(); rf.type = 'lowpass'; rf.Q.value = .6; rf.frequency.value = REC[id].lp; rf.connect(this.eg); this.rec = this.record(id, rf); }
    const t = this.c.currentTime; this.ready = t + .75; this.play1('crank', .5, id === 'u469' ? .85 : 1, this.fx); this.eg.gain.setValueAtTime(0, t + .6); this.eg.gain.linearRampToValueAtTime(E.vol * .62, t + .95);
  }
  // nagrania wczytane raz, wspólne dla aut z tym samym typem silnika; bez pliku zostaje pełna synteza
  tape(id) { const S = SETS[REC[id].set]; return S.p ||= Promise.all(S.f.map(f => fetch(f + '.mp3').then(r => { if (!r.ok) throw Error(f); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)))).catch(e => { S.p = null; throw e; }); }
  record(id, to, stop) {
    const o = { l: null, dead: false }; this.tape(id).then(b => { if (o.dead) return; o.l = b.map((x, i) => { const s = this.c.createBufferSource(), g = this.gain(0, to), D = LEN[SETS[REC[id].set].f[i]]; s.buffer = x; s.loop = true; s.loopStart = .5; s.loopEnd = .5 + D; s.connect(g); s.start(0, .5 + Math.random() * D * .95); if (stop) s.stop(stop); return { s, g: g.gain }; }); }).catch(e => console.warn('nagranie', e)); return o;
  }
  roll(id, o, r, L, t, k = .035) {              // r: obroty 0..1, L: gaz 0..1
    const Q = REC[id], S = SETS[Q.set], p = Q.pitch[0] * Math.pow(Q.pitch[1] / Q.pitch[0], Math.pow(clamp(r, 0, 1.1), .82)), x = smooth(S.x[0], S.x[1], p), a = Math.cos(x * 1.5708), b = Math.sin(x * 1.5708), on = Math.sqrt(L), off = Math.sqrt(1 - L * .9) * .85, wob = 1 + .005 * Math.sin(t * .83) + .004 * Math.sin(t * 2.17) + .003 * Math.sin(t * 5.1);
    [a * off, a * on, b * off, b * on].forEach((g, i) => { o.l[i].g.setTargetAtTime(g * Q.vol, t, .045); o.l[i].s.playbackRate.setTargetAtTime(clamp(p * wob / S.k[i], .2, 4), t, k); });
  }
  mix(E, B, rpm, L, eng, t, vol = 1) { const x = smooth(B.lo * 1.05, B.hi * .95, rpm), a = Math.cos(x * 1.5708), b = Math.sin(x * 1.5708), on = Math.sqrt(L), off = Math.sqrt(1 - L * .88); [[a * off, B.lo], [a * on, B.lo], [b * off, B.hi], [b * on, B.hi]].forEach(([g, base], i) => { eng[i].g.setTargetAtTime(g * vol, t, .04); eng[i].s.playbackRate.setTargetAtTime(clamp(rpm / base * (1 + .005 * Math.sin(t * .83 + i) + .004 * Math.sin(t * 2.17 + i * 2.3) + .003 * Math.sin(t * 5.1 + i * 4)), .3, 3), t, .03); }); }
  tick(car, sp, paused, id) {
    if (!this.c) return; const t = this.c.currentTime, dt = clamp(t - this.t, .001, .1); this.t = t; const set = (p, v, k = .06) => p.setTargetAtTime(v, t, k); set(this.out.gain, this.on && !paused ? .85 : 0, paused ? .05 : .12); if (paused) return;
    this.engine(id); const E = ENGINES[id], B = this.bank(id), W = car.wheels, wv = W.reduce((a, w) => a + Math.abs(w.om), 0) / 4 * car.s.R, stage = car.s.tune2?.eng || 0;
    // silnik
    this.load += (clamp(car.throttle * (wv > sp + 2 ? 1 : .9)) - this.load) * Math.min(1, dt * 9); const L = this.load, r = clamp((car.rpm - 850) / 3750, 0, 1.1), hunt = E.rough > .3 && r < .08 ? Math.sin(t * 5.3) * 26 + Math.sin(t * 13.7) * 18 : 0, rpm = E.idle + (E.max - E.idle) * r + hunt;
    const Q = REC[id], real = this.rec?.l; this.mix(E, B, rpm, L, this.eng, t, real ? Q.syn : 1); if (real) { this.roll(id, this.rec, r, L, t); set(this.rf.frequency, Q.lp * (.45 + .4 * L + .3 * r) * (1 + stage * .14)); } set(this.lp.frequency, E.lp * (.34 + .5 * L + .4 * r) * (1 + stage * .16)); if (t > (this.ready || 0) + .3) set(this.eg.gain, E.vol * (.4 + .34 * L + .16 * r) * (1 + stage * .1), .08);
    const pb = this.boost; this.boost += (L * clamp(r * 1.6) - this.boost) * Math.min(1, dt * (L > .5 ? 1.5 : 5)); set(this.tb.frequency, 2300 + this.boost * 5200, .08); set(this.tbg.gain, E.turbo * .03 * Math.pow(this.boost, 1.6)); if (E.turbo && pb > .45 && L < .3 && this.rare('hiss', 1.4)) this.play1('hiss', .16 * E.turbo * pb, 1);
    set(this.wh.frequency, 60 + wv * (car.low ? 118 : 46), .05); set(this.whg.gain, E.whine * (car.low ? .085 : .032) * clamp(wv / 5) * (.45 + .55 * L));
    if (car.winch || this.g.winch) { this.layer('winch'); set(this.g.winch.g, car.winch ? .5 : 0, .07); }
    this.tyres(W, sp, car.s.R, set);
  }
  // opony: głośność z prędkości toczenia i poślizgu, barwa z podłoża pod każdym kołem; w powietrzu cisza
  tyres(W, sp, R, set) {
    if (!this.ty) { if (!this.floor) return; const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.connect(this.ground); this.ty = { f, l: [0, 1].map(i => { const s = this.c.createBufferSource(), g = this.gain(0, f); s.buffer = this.buf(made['t' + i] ||= tyreLoop(i, SR)); s.loop = true; s.connect(g); s.start(0, Math.random() * 6.5); return { g: g.gain, r: s.playbackRate }; }) }; }
    const l = this.ty.l; let a = 0, b = 0, q = 0, lp = 0, m = 0;
    if (this.floor) for (const w of W) {
      if (!w.ground) continue; const T = TYRES[w.gy < -.05 ? 6 : w.surf] || TYRES[0], om = Math.abs(w.om) * R, slide = Math.min(Math.abs(om - sp), 9) * clamp((w.slip || 0) - .8), v = clamp((sp + slide * 1.3) / 20), k = Math.pow(v, .85) * (1 + clamp(slide / 5) * .5) * clamp(Math.max(sp, slide) * 1.4 - .25); a += T[0] * k / 4; b += T[1] * k / 4; q += T[2] * (.72 + .5 * v) * (k + .001); lp += T[3] * (.6 + .7 * v) * (k + .001); m += k + .001;
    }
    set(l[0].g, a, .06); set(l[1].g, b, .06); if (m > .01) { set(l[0].r, clamp(q / m, .4, 1.8), .1); set(l[1].r, clamp(q / m * .97, .4, 1.8), .1); set(this.ty.f.frequency, lp / m, .1); }
  }
  rev(id) {                                    // przegazówka w garażu po wybraniu auta
    if (!this.on) return; try { this.start(); } catch { return; } const c = this.c, t = c.currentTime, E = ENGINES[id], B = this.bank(id); this.pv?.g.gain.setTargetAtTime(0, t, .03); const g = this.gain(0, this.ui), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = E.lp * 1.1; f.connect(g); this.pv = { g };
    const eng = B.b.map(b => { const s = c.createBufferSource(), q = this.gain(0, f); s.buffer = b; s.loop = true; s.connect(q); s.start(); s.stop(t + 2.7); return { s, g: q.gain }; }), rec = this.record(id, g, t + 2.8); g.gain.setTargetAtTime(E.vol * .6, t, .08); g.gain.setTargetAtTime(0, t + 2.1, .14);
    const run = real => { for (let i = 0; i <= 26; i++) { const u = i / 10; if (t + u < c.currentTime) continue; const p = u < .35 ? 0 : u < 1 ? smooth(.35, 1, u) : Math.exp(-(u - 1) * 2.4), rpm = lerp(E.idle, E.max * .82, p), L = u > .35 && u < 1 ? 1 : .05; this.mix(E, B, rpm, L, eng, t + u, real ? REC[id].syn : 1); if (real) this.roll(id, rec, p * .86, L, t + u); } };
    run(false); this.tape(id).then(() => { eng.forEach(e => { e.g.cancelScheduledValues(c.currentTime); e.s.playbackRate.cancelScheduledValues(c.currentTime); }); if (rec.l) run(true); }, () => {});
  }
  thump(v) { if (this.c && this.rare('crash', .12)) this.play1('crash', clamp(v * .15), .8 + Math.random() * .3); }
  ding() { if (!this.c || !this.on) return; const c = this.c; [660, 990].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(this.ui); o.start(t); o.stop(t + .55); }); }
}
