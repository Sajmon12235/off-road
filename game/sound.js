// Dźwięk liczony w grze, bez nagrań: silniki z pojedynczych zapłonów, podłoża z ziaren i szumu.
import { clamp, lerp, rng, smooth } from './terrain.js';

// cyl: cylindry, order: nierówność odstępów zapłonu, res: rezonanse wydechu (Hz), knock: klekot diesla, rough: nierówna praca
export const ENGINES = {
  explorer: { cyl: 6, idle: 680, max: 3900, res: [68, 142, 265, 520], tail: .021, knock: .34, rough: .1, gap: 0, turbo: .8, whine: .12, vol: 1, lp: 2300 },      // rzędowa szóstka diesla z turbiną
  u469:     { cyl: 4, idle: 720, max: 4100, res: [94, 205, 410, 880], tail: .014, knock: .05, rough: .42, gap: .06, turbo: 0, whine: .55, vol: .95, lp: 3100, tin: 1 },   // stara benzynowa czwórka, dziurawy tłumik
  niva:     { cyl: 4, idle: 830, max: 5400, res: [118, 248, 520, 1080], tail: .012, knock: .03, rough: .2, gap: .04, turbo: 0, whine: .75, vol: .9, lp: 3900, tin: .7 },   // mała benzynowa czwórka i wyjąca skrzynia
  j33p:     { cyl: 8, idle: 610, max: 3300, res: [54, 116, 220, 430], tail: .026, knock: .5, rough: .14, gap: .08, turbo: 1, whine: .35, vol: 1, lp: 2000 },      // wielki diesel z turbiną
  defender: { cyl: 4, idle: 790, max: 4000, res: [80, 168, 330, 690], tail: .017, knock: .75, rough: .2, gap: .02, turbo: .35, whine: .3, vol: 1, lp: 2700, tin: .5 },   // czterocylindrowy klekoczący diesel
};

// Nagrania gracza (ElevenLabs), pocięte na pętle przez tools/nagrania.py. base: tempo, przy którym pętla brzmi jak w nagraniu.
// [plik bez gazu, plik z gazem, niżej; to samo wyżej], lo/hi: zakres tempa od biegu jałowego do pełnych obrotów, syn: ile dawnej syntezy zostaje w tle
const REC = {
  explorer: { set: 'diesel1', pitch: [.54, 1.65], syn: .07, lp: 4600 },
  defender: { set: 'diesel2', pitch: [.74, 2.15], syn: .09, lp: 4000 },
  j33p: { set: 'diesel2', pitch: [.5, 1.6], syn: .08, lp: 3500 },
  niva: { set: 'benzyna1', pitch: [.6, 2.2], syn: .08, lp: 5600 },
  u469: { set: 'benzyna2', pitch: [.58, 1.9], syn: .1, lp: 4200 },
};
const SETS = Object.fromEntries(['diesel1', 'diesel2', 'benzyna1', 'benzyna2'].map(n => [n, { f: [n + '_off', n + '_on', n + '_off2', n + '_on2'], k: n[0] === 'd' ? [1, 1, 1.7, 1.7] : [1, 1, 1, 1], x: [1, 1.7] }]));
// długość pętli w sekundach; w pliku jest po pół sekundy zapasu z obu stron
const LEN = { diesel1_off: 8.94712, diesel1_on: 8.94712, diesel1_off2: 12.89728, diesel1_on2: 12.89728, diesel2_off: 13.54667, diesel2_on: 13.54667, diesel2_off2: 13.49732, diesel2_on2: 13.49732, benzyna1_off: 7.84472, benzyna1_on: 7.84472, benzyna1_off2: 18.90912, benzyna1_on2: 18.90912, benzyna2_off: 8.06277, benzyna2_on: 8.06277, benzyna2_off2: 19.18435, benzyna2_on2: 19.18435 };
const TAU = Math.PI * 2;
function ring(b, sr, at, f, decay, amp, ph = 0) { const n = b.length, L = Math.min(n, decay * 6 * sr | 0), w = TAU * f / sr, k = Math.exp(-1 / (decay * sr)); let a = amp, i = Math.round(at * sr); const att = Math.max(3, .0006 * sr); for (let j = 0; j < L; j++) { b[((i + j) % n + n) % n] += a * Math.sin(w * j + ph) * (j < att ? j / att : 1); a *= k; } }
function level(b, rms, drive = 1) { let m = 0, s = 0; for (const x of b) m += x; m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; s += b[i] * b[i]; } const g = rms / Math.sqrt(s / b.length + 1e-12); for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * g * drive) / drive; return b; }
// filtr na pętli: drugi przebieg zaczyna tam, gdzie skończył pierwszy, więc nie słychać szwu
function filt(b, sr, type, f, q = .7) { const w = TAU * Math.min(f, sr * .45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; let B; if (type === 'lp') B = [(1 - c) / 2, 1 - c, (1 - c) / 2]; else if (type === 'hp') B = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; else B = [al, 0, -al]; const [b0, b1, b2] = B.map(x => x / a0), a1 = -2 * c / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const o = new Float32Array(b.length); for (let p = 0; p < 2; p++) for (let i = 0; i < b.length; i++) { const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y; } return o; }
const white = (n, r) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = r() * 2 - 1; return b; };
const mixIn = (a, b, k) => { for (let i = 0; i < a.length; i++) a[i] += b[i] * k; return a; };

export function engineLoop(E, rpm, load, sr) {          // 26 cykli pracy, każdy trochę inny
  const cyc = 120 / rpm, C = 26, n = Math.round(cyc * C * sr), b = new Float32Array(n), kn = new Float32Array(n), r = rng(rpm | 0), own = []; for (let i = 0; i < E.cyl; i++) own.push(1 + (r() - .5) * E.rough * 1.6);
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

export function groundLoop(kind, sr) {                  // dwusekundowa pętla danego podłoża
  const n = sr * 2, r = rng(kind.length * 131 + kind.charCodeAt(0)), W = () => white(n, r); let b;
  const grains = (o, count, f0, f1, d0, d1, amp, pw = 2) => { for (let i = 0; i < count; i++) { const f = f0 * Math.pow(f1 / f0, r()); ring(o, sr, r() * 2, f, lerp(d0, d1, r()), amp * Math.pow(r(), pw), r() * 6); } return o; };
  if (kind === 'asphalt') { b = filt(W(), sr, 'bp', 420, .45); mixIn(b, filt(W(), sr, 'bp', 1150, .8), .5); mixIn(b, filt(W(), sr, 'lp', 130), 1.3); return level(b, .16); }
  if (kind === 'gravel') { b = filt(W(), sr, 'bp', 650, .5); level(b, .05); grains(b, 1500, 900, 5200, .0012, .005, .5, 2.4); grains(b, 260, 300, 900, .004, .012, .42, 2); return level(b, .17); }
  if (kind === 'sand') { b = filt(filt(W(), sr, 'lp', 2600), sr, 'hp', 260); mixIn(b, filt(W(), sr, 'lp', 190), 1.1); for (let i = 0; i < n; i++) b[i] *= .75 + .25 * Math.sin(TAU * i / n * 5 + Math.sin(TAU * i / n * 3) * 2); return level(b, .13); }
  if (kind === 'grass') { b = filt(filt(W(), sr, 'hp', 1500), sr, 'lp', 5200); const e = filt(W(), sr, 'lp', 9); level(e, .5); for (let i = 0; i < n; i++) b[i] *= .35 + Math.abs(e[i]) * 1.3; mixIn(b, filt(W(), sr, 'lp', 160), .9); return level(b, .11); }
  if (kind === 'twigs') { b = filt(W(), sr, 'lp', 200); level(b, .03); grains(b, 110, 1100, 4200, .001, .004, .75, 1.5); for (let i = 0; i < 26; i++) { const t = r() * 2; for (let q = 0; q < 4; q++) ring(b, sr, t + q * .004 * r(), 700 + r() * 1700, .004, .6 * r(), 0); } return level(b, .11); }
  if (kind === 'rock') { b = filt(W(), sr, 'bp', 300, .7); level(b, .05); grains(b, 120, 75, 260, .012, .04, .8, 1.6); grains(b, 300, 1200, 3600, .001, .003, .22, 2); return level(b, .17); }
  if (kind === 'snow') { b = filt(W(), sr, 'bp', 1500, .7); level(b, .035); grains(b, 2600, 700, 2300, .0015, .004, .3, 1.4); const e = filt(W(), sr, 'lp', 14); level(e, .5); for (let i = 0; i < n; i++) b[i] *= .5 + Math.abs(e[i]); return level(b, .14); }
  if (kind === 'mud' || kind === 'squelch') {           // mlaskanie: krótkie bąble o rosnącym tonie i zasysanie
    const q = kind === 'squelch'; b = filt(W(), sr, 'bp', q ? 380 : 560, .7); const e = filt(W(), sr, 'lp', 7); level(e, .55); for (let i = 0; i < n; i++) b[i] *= Math.pow(Math.abs(e[i]), 1.4) * 1.6; level(b, .08);
    for (let i = 0; i < (q ? 46 : 70); i++) { const at = r() * n | 0, L = (.03 + r() * (q ? .1 : .055)) * sr | 0, f0 = 110 + r() * 260, f1 = f0 * (1.5 + r() * 1.6), a = (q ? .75 : .5) * r(); let ph = 0; for (let j = 0; j < L; j++) { const u = j / L; ph += TAU * lerp(f0, f1, u * u) / sr; b[(at + j) % n] += Math.sin(ph) * a * Math.sin(Math.PI * Math.pow(u, .6)); } }
    return level(b, .17);
  }
  if (kind === 'water') { b = filt(filt(W(), sr, 'hp', 500), sr, 'lp', 6500); const e = filt(W(), sr, 'lp', 11); level(e, .5); for (let i = 0; i < n; i++) b[i] *= .4 + Math.abs(e[i]); level(b, .09); grains(b, 260, 500, 1700, .004, .014, .28, 1.8); return level(b, .16); }
  if (kind === 'spray') { b = filt(W(), sr, 'hp', 1800); level(b, .035); grains(b, 700, 260, 2600, .002, .008, .5, 2.2); return level(b, .16); }      // ziemia i kamyki bijące w nadkola
  if (kind === 'squeal') { b = new Float32Array(n); for (const [f, a] of [[880, 1], [1165, .6], [1760, .35], [2330, .2]]) { let ph = r() * 6; const F = Math.round(f * 2) / 2; for (let i = 0; i < n; i++) { ph += TAU * F * (1 + .012 * Math.sin(TAU * i / n * 22) + .008 * Math.sin(TAU * i / n * 37)) / sr; b[i] += Math.sin(ph) * a; } } for (let i = 0; i < 900; i++) { const k = i / 900, j = n - 900 + i; b[j] = b[j] * (1 - k) + b[i] * k; } mixIn(b, filt(W(), sr, 'bp', 1400, 1.2), 1.4); return level(b, .14, 1.6); }
  if (kind === 'wind') { b = filt(filt(W(), sr, 'lp', 900), sr, 'hp', 120); return level(b, .14); }
  if (kind === 'winch') { b = new Float32Array(n); for (const [f, a] of [[196, 1], [392, .7], [588, .5], [1176, .25], [1570, .3]]) for (let i = 0; i < n; i++) b[i] += Math.sin(TAU * f * i / sr) * a * (1 + .2 * Math.sin(TAU * 14 * i / n)); mixIn(b, filt(W(), sr, 'bp', 2400, 1), .8); return level(b, .12, 1.8); }
  return level(W(), .1);
}
const SR = 28000, KINDS = ['asphalt', 'gravel', 'mud', 'sand', 'grass', 'squelch', 'twigs', 'rock', 'snow', 'water', 'spray', 'squeal', 'wind', 'winch'], made = {};
const ground = k => made[k] ||= groundLoop(k, SR), motor = id => made['e' + id] ||= (E => { const lo = 1150, hi = E.max * .68; return { lo, hi, d: [[lo, 0], [lo, 1], [hi, 0], [hi, 1]].map(([r, l], i) => made[id + i] ||= engineLoop(E, r, l, SR)) }; })(ENGINES[id]);
// próbki powstają po trochu w tle, kiedy gracz ogląda lobby
export function warm(id, ground2) { const E = ENGINES[id], q = [0, 1, 2, 3].map(i => () => { made[id + i] ||= engineLoop(E, i < 2 ? 1150 : E.max * .68, i & 1, SR); }); if (ground2) for (const k of KINDS) q.push(() => ground(k)); let n = 0; const next = () => { if (n < q.length) { q[n++](); setTimeout(next, 60); } }; setTimeout(next, 300); }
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

//         [pętla, głośność, tempo], ...   kolejność jak w SURFACES
const GROUND = [[['grass', .5, 1]], [['sand', .75, .95]], [['rock', .8, 1]], [['mud', .85, 1]], [['snow', .8, 1]], [['gravel', .55, 1.1]], [['water', .95, 1]], [['mud', .7, .8], ['squelch', .7, .9]], [['mud', .3, .75], ['sand', .4, .8]], [['gravel', 1, .82]], [['sand', .28, 1.2], ['gravel', .26, 1.3]], [['grass', .3, .8], ['twigs', .75, 1]], [['asphalt', .7, 1]]];
const HARD = new Set([2, 10, 12]);

export class Sound {
  constructor() { this.on = true; this.floor = false;   // floor: odgłosy podłoża i opon
    this.g = {}; this.id = null; this.load = 0; this.boost = 0; this.pc = [0, 0, 0, 0]; this.last = {}; this.t = 0; this.wet = false; }
  buf(d) { const b = this.c.createBuffer(1, d.length, this.sr); b.copyToChannel(d, 0); return b; }
  start() {
    if (this.c) { this.c.resume(); return; } const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.sr = SR;
    const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .16; const sh = c.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.15) / Math.tanh(1.15) * .92; } sh.curve = cv; cp.connect(sh).connect(c.destination); this.post = sh;   // miękki ogranicznik, żeby nic nie trzeszczało this.master = cp;
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.gain = gain; this.out = gain(0, cp); this.ui = gain(1, cp); this.ground = gain(.8, this.out); this.fx = gain(.65, this.out); this.shots = {};
    this.wh = c.createOscillator(); this.wh.type = 'triangle'; this.whg = gain(0, this.out); this.wh.connect(this.whg); this.wh.start(); this.tb = c.createOscillator(); this.tb.type = 'sine'; this.tbg = gain(0, this.out); this.tb.connect(this.tbg); this.tb.start();
  }
  loop(k, kind, to) { const s = this.c.createBufferSource(), g = this.gain(0, to); s.buffer = this.buf(ground(kind)); s.loop = true; s.connect(g); s.start(0, Math.random() * 1.9); return this.g[k] = { s, g: g.gain, r: s.playbackRate }; }
  layer(k) { return this.g[k] || this.loop(k, k, this.ground); }
  play1(kind, vol, rate = 1, to = this.fx, when = 0) { if (!this.c || !this.on) return; const b = this.shots[kind] ||= this.buf(shot(kind, this.sr)), s = this.c.createBufferSource(), g = this.gain(vol, to); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(this.c.currentTime + when); s.onended = () => g.disconnect(); }
  rare(kind, gap) { const t = this.c.currentTime; if (t - (this.last[kind] || -9) < gap) return false; this.last[kind] = t; return true; }
  bank(id) { return (this.banks ||= {})[id] ||= (m => ({ lo: m.lo, hi: m.hi, b: m.d.map(d => this.buf(d)) }))(motor(id)); }
  engine(id) {                                 // cztery warstwy: niskie i wysokie obroty, z gazem i bez
    if (this.id === id) return; [...(this.eng || []), ...(this.rec?.l || [])].forEach(e => { try { e.s.stop(this.c.currentTime + .1); } catch {} }); if (this.rec) this.rec.dead = true; this.id = id; const E = ENGINES[id], B = this.bank(id), f = this.lp = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .8; f.frequency.value = E.lp; const h = this.c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 38; this.eg = this.gain(0, this.out); f.connect(h).connect(this.eg);
    this.eng = B.b.map(b => { const s = this.c.createBufferSource(), g = this.gain(0, f); s.buffer = b; s.loop = true; s.connect(g); s.start(); return { s, g: g.gain }; }); this.boost = 0; const rf = this.rf = this.c.createBiquadFilter(); rf.type = 'lowpass'; rf.Q.value = .6; rf.frequency.value = REC[id].lp; rf.connect(this.eg); this.rec = this.record(id, rf);
    const t = this.c.currentTime; this.ready = t + .75; this.play1('crank', .5, id === 'u469' ? .85 : 1, this.fx); this.eg.gain.setValueAtTime(0, t + .6); this.eg.gain.linearRampToValueAtTime(E.vol * .62, t + .95);
  }
  // nagrania: wczytane raz, wspólne dla aut z tym samym typem silnika
  tape(id) {
    const S = SETS[REC[id].set]; this.files ||= {}; const g = f => this.files[f] ||= fetch(f + '.mp3').then(r => { if (!r.ok) throw Error(f); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)); return S.b ? Promise.resolve(S.b) : Promise.all(S.f.map(g)).then(b => S.b = b);
  }
  // warstwy z nagrania dołączone do silnika; bez pliku zostaje pełna synteza
  record(id, to, stop) {
    const o = { l: null, dead: false }; this.tape(id).then(b => { if (o.dead) return; o.l = b.map((x, i) => { const s = this.c.createBufferSource(), g = this.gain(0, to); s.buffer = x; s.loop = true; const D = LEN[SETS[REC[id].set].f[i]]; s.loopStart = .5; s.loopEnd = .5 + D; s.connect(g); s.start(0, .5 + Math.random() * D * .95); if (stop) s.stop(stop); return { s, g: g.gain }; }); }).catch(e => console.warn('nagranie', e)); return o;
  }
  roll(id, o, r, L, t, k = .035) {              // r: obroty 0..1, L: gaz 0..1
    const Q = REC[id], S = SETS[Q.set], p = lerp(Q.pitch[0], Q.pitch[1], Math.pow(clamp(r, 0, 1.1), .9)), x = smooth(S.x[0], S.x[1], p), a = Math.cos(x * 1.5708), b = Math.sin(x * 1.5708), on = Math.sqrt(L), off = Math.sqrt(1 - L * .9) * .85, wob = i => 1 + .005 * Math.sin(t * .83 + i) + .004 * Math.sin(t * 2.17 + i * 2.3) + .003 * Math.sin(t * 5.1 + i * 4);   // silnik nigdy nie trzyma idealnie równych obrotów
    [a * off, a * on, b * off, b * on].forEach((g, i) => { o.l[i].g.setTargetAtTime(g, t, .045); o.l[i].s.playbackRate.setTargetAtTime(clamp(p * wob(i) / S.k[i], .3, 3), t, k); });
  }
  mix(E, B, rpm, L, eng, t, vol = 1) { const x = smooth(B.lo * 1.05, B.hi * .95, rpm), a = Math.cos(x * 1.5708), b = Math.sin(x * 1.5708), on = Math.sqrt(L), off = Math.sqrt(1 - L * .88); [[a * off, B.lo], [a * on, B.lo], [b * off, B.hi], [b * on, B.hi]].forEach(([g, base], i) => { eng[i].g.setTargetAtTime(g * vol, t, .04); eng[i].s.playbackRate.setTargetAtTime(clamp(rpm / base, .3, 3), t, .03); }); }
  tick(car, sp, paused, id) {
    if (!this.c) return; const t = this.c.currentTime, dt = clamp(t - this.t, .001, .1); this.t = t; const set = (p, v, k = .06) => p.setTargetAtTime(v, t, k); set(this.out.gain, this.on && !paused ? .85 : 0, paused ? .05 : .12); if (paused) return;
    this.engine(id); const E = ENGINES[id], B = this.bank(id), W = car.wheels, wv = W.reduce((a, w) => a + Math.abs(w.om), 0) / 4 * car.s.R, stage = car.s.tune2?.eng || 0;
    // silnik
    this.load += (clamp(car.throttle * (wv > sp + 2 ? 1 : .9)) - this.load) * Math.min(1, dt * 9); const L = this.load, r = clamp((car.rpm - 850) / 3750, 0, 1.1), hunt = E.rough > .3 && r < .08 ? Math.sin(t * 5.3) * 26 + Math.sin(t * 13.7) * 18 : 0, rpm = E.idle + (E.max - E.idle) * r + hunt;
    const Q = REC[id], real = this.rec.l; this.mix(E, B, rpm, L, this.eng, t, real ? Q.syn : 1); if (real) { this.roll(id, this.rec, r + hunt / (E.max - E.idle), L, t); set(this.rf.frequency, Q.lp * (.42 + .45 * L + .3 * r) * (1 + stage * .14)); } set(this.lp.frequency, E.lp * (.34 + .5 * L + .4 * r) * (1 + stage * .16)); if (t > (this.ready || 0) + .3) set(this.eg.gain, E.vol * (.4 + .34 * L + .16 * r) * (1 + stage * .1), .08);
    const pb = this.boost; this.boost += (L * clamp(r * 1.6) - this.boost) * Math.min(1, dt * (L > .5 ? 1.5 : 5)); set(this.tb.frequency, 2300 + this.boost * 5200, .08); set(this.tbg.gain, E.turbo * .03 * Math.pow(this.boost, 1.6)); if (E.turbo && pb > .45 && L < .3 && this.rare('hiss', 1.4)) this.play1('hiss', .16 * E.turbo * pb, 1);
    set(this.wh.frequency, 60 + wv * (car.low ? 118 : 46), .05); set(this.whg.gain, E.whine * (car.low ? .085 : .032) * clamp(wv / 5) * (.45 + .55 * L));
    // podłoże: każde koło dokłada swoją nawierzchnię
    if (!this.floor) { for (const k in this.g) if (k !== 'winch') set(this.g[k].g, 0, .05); if (car.winch || this.g.winch) { this.layer('winch'); set(this.g.winch.g, car.winch ? .5 : 0, .07); } this.pc = W.map(w => w.comp); return; }
    const want = {}, add = (k, g, q) => { const w = want[k] ||= [0, 0]; w[0] += g; w[1] += g * q; }; let slipL = 0, slipH = 0, n = 0;
    for (const w of W) {
      if (!w.ground) continue; n++; const s = w.gy < -.05 ? 6 : w.surf, v = Math.max(sp, Math.abs(w.om) * car.s.R * (w.soft > .3 ? .8 : .25)), k = Math.pow(clamp(v / 17), .75); for (const [q, g, rt] of GROUND[s]) add(q, g * k / 4, rt * (.72 + clamp(v / 24) * .62));
      if (w.sink > .09) add('squelch', clamp(w.sink * 2.4) * clamp(v / 4) * .3, .7 + clamp(v / 9) * .5);
      const over = clamp((w.slip - 1.5) / 2.5) * clamp(Math.max(sp, Math.abs(w.om) * car.s.R) / 5); HARD.has(s) ? slipH += over * (s === 12 ? 1 : .45) / 4 : slipL += over / 4;
    }
    if (car.s.tune2?.tire && want.asphalt) { want.asphalt[0] *= car.s.tune2.tire === 2 ? 1.2 : 1.5; want.asphalt[1] *= 1.5 * 1.12; }              // kostka terenowa buczy na asfalcie
    if (slipL > .02) add('spray', slipL * 1.1, .8 + clamp(wv / 14) * .6); if (slipH > .03) add('squeal', slipH * .75, .82 + clamp(sp / 26) * .3); if (sp > 9) add('wind', clamp((sp - 9) / 26) * .75, .8 + sp / 50); if (car.winch) add('winch', .5, clamp(.9 + (car.v ? Math.hypot(car.v.x, car.v.z) : 0) * .15, .8, 1.2));
    for (const k in want) this.layer(k); for (const k in this.g) { const w = want[k]; set(this.g[k].g, w ? w[0] : 0, .07); if (w && w[0] > .001) set(this.g[k].r, clamp(w[1] / w[0], .4, 2.2), .08); }
    // pojedyncze odgłosy: zawieszenie, kamyki, chlupnięcia
    W.forEach((w, i) => { const v = (w.comp - this.pc[i]) / dt; this.pc[i] = w.comp; if (v > .95 && w.ground && this.rare('clunk' + i, .16)) { const a = clamp((v - .8) / 2.4); this.play1('clunk', a * .55, .85 + Math.random() * .3); if (E.tin && a > .15) this.play1('rattle', a * .38 * E.tin, .9 + Math.random() * .3); } });
    const s0 = W[2].ground ? W[2].surf : -1; if ((s0 === 9 || s0 === 5) && sp > 5 && Math.random() < dt * sp * (s0 === 9 ? .22 : .09)) this.play1('stone', .08 + Math.random() * .16, .7 + Math.random() * .9);
    const wet = W.some(w => w.ground && w.gy < -.05); if (wet && !this.wet && sp > 2 && this.rare('splash', .6)) this.play1('splash', clamp(sp / 11) * .7 + .1, .85 + Math.random() * .3); this.wet = wet;
  }
  rev(id) {                                    // przegazówka w garażu po wybraniu auta
    if (!this.on) return; try { this.start(); } catch { return; } const c = this.c, t = c.currentTime, E = ENGINES[id], B = this.bank(id); this.pv?.g.gain.setTargetAtTime(0, t, .03); const g = this.gain(0, this.ui), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = E.lp * 1.1; f.connect(g); this.pv = { g };
    const eng = B.b.map(b => { const s = c.createBufferSource(), q = this.gain(0, f); s.buffer = b; s.loop = true; s.connect(q); s.start(); s.stop(t + 2.7); return { s, g: q.gain }; }), rec = this.record(id, g, t + 2.8); rec.t = t; g.gain.setTargetAtTime(E.vol * .6, t, .08); g.gain.setTargetAtTime(0, t + 2.1, .14);
    const run = real => { for (let i = 0; i <= 26; i++) { const u = i / 10; if (t + u < c.currentTime) continue; const p = u < .35 ? 0 : u < 1 ? smooth(.35, 1, u) : Math.exp(-(u - 1) * 2.4), rpm = lerp(E.idle, E.max * .82, p), L = u > .35 && u < 1 ? 1 : .05; this.mix(E, B, rpm, L, eng, t + u, real ? REC[id].syn : 1); if (real) this.roll(id, rec, p * .86, L, t + u); } }; run(false); this.tape(id).then(() => { eng.forEach(e => { e.g.cancelScheduledValues(c.currentTime); e.s.playbackRate.cancelScheduledValues(c.currentTime); }); if (rec.l) run(true); }, () => {});
  }
  thump(v) { if (this.c && this.rare('crash', .12)) this.play1('crash', clamp(v * .15), .8 + Math.random() * .3); }
  ding() { if (!this.c || !this.on) return; const c = this.c; [660, 990].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(this.ui); o.start(t); o.stop(t + .55); }); }
}
