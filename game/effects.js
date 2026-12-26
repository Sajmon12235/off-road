// Kurz, ślady opon, dźwięk.
import * as T from 'three';
import { SURFACES, SURF } from './terrain.js';

export function dust(scene, max) {
  const g = new T.BufferGeometry(), p = new Float32Array(max * 3), c = new Float32Array(max * 4), s = new Float32Array(max), L = Array.from({ length: max }, () => ({ l: 0 })), lit = { value: new T.Color(1, 1, 1) }; let k = 0;
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aC', new T.BufferAttribute(c, 4)); g.setAttribute('aS', new T.BufferAttribute(s, 1));
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 }, lit }, vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 c;uniform float uH;void main(){c=aC;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(aS*uH/max(-v.z,.5),420.);}', fragmentShader: `varying vec4 c;uniform vec3 lit;void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.,a=c.a*smoothstep(1.,.15,r+.05*sin(atan(q.y,q.x)*5.));if(a<.004)discard;gl_FragColor=vec4(c.rgb*c.rgb*lit*(1.08-.35*gl_PointCoord.y),a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
  return {
    m, lit,
    emit(x, y, z, vx, vy, vz, col, size, life, a, grav) { const q = L[k]; p.set([x, y, z], k * 3); Object.assign(q, { vx, vy, vz, col, size, l: life, life, a, grav }); k = (k + 1) % max; },
    tick(dt) {
      for (let i = 0; i < max; i++) { const q = L[i]; if (q.l <= 0) { s[i] = 0; c[i * 4 + 3] = 0; continue; } q.l -= dt; const f = Math.max(q.l / q.life, 0), d = q.grav > 1 ? 1 : 1 - 1.8 * dt; q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.grav * dt; p[i * 3] += q.vx * dt; p[i * 3 + 1] += q.vy * dt; p[i * 3 + 2] += q.vz * dt; s[i] = q.size * (q.grav > 1 ? 1 : 1 + (1 - f) * 2.6); c[i * 4] = q.col[0]; c[i * 4 + 1] = q.col[1]; c[i * 4 + 2] = q.col[2]; c[i * 4 + 3] = q.a * Math.min(1, f * 1.6) * Math.min(1, (1 - f) * 8 + .15); }
      for (const n of ['position', 'aC', 'aS']) g.attributes[n].needsUpdate = true;
    },
  };
}

export function tracks(scene, t, dig) {
  const M = 340, W = 4, p = new Float32Array(M * W * 6), c = new Float32Array(M * W * 8), ix = [], S = [0, 1, 2, 3].map(() => ({ k: 0, x: 1e9, z: 0, on: false }));
  for (let w = 0; w < W; w++) for (let i = 0; i < M; i++) { const a = (w * M + i) * 2, b = (w * M + (i + 1) % M) * 2; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(c, 4)); g.setIndex(ix);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: T.DoubleSide })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  // blisko auta ślady są wyżłobione w ziemi, płaskie wstążki widać dopiero dalej
  m.material.onBeforeCompile = s => { s.uniforms.uPc = dig.uPc; s.uniforms.uPr = dig.uPr; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;uniform vec2 uPc;uniform float uPr;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat md=max(abs(vQ.x-uPc.x),abs(vQ.y-uPc.y));diffuseColor.a*=smoothstep(uPr-1.4,uPr,md);'); };
  const A = [.2, .42, 0, .55, .4, .24, 0, .75, .45, .22, .2, .35, .3];
  return (car, fx, fz) => {
    let ch = false;
    car.wheels.forEach((w, i) => {
      const s = S[i], x = w.c.x - w.n.x * car.s.R, z = w.c.z - w.n.z * car.s.R; if (Math.hypot(x - s.x, z - s.z) < .45) return; const jump = Math.hypot(x - s.x, z - s.z) > 3; s.x = x; s.z = z; ch = true;
      const k = i * M + s.k, y = t.height(x, z) + .025, al = w.ground && !jump && y > .05 ? A[w.surf] : 0, H = .13;
      for (let e = 0; e < 2; e++) { const q = k * 2 + e, sg = e ? -H : H, X = x + fz * sg, Z = z - fx * sg; p.set([X, t.height(X, Z) + .03, Z], q * 3); c.set([.03, .02, .012, al], q * 4); c[(i * M + (s.k + 1) % M) * 8 + e * 4 + 3] = 0; }
      const n = (i * M + (s.k + 1) % M) * 6; p.set(p.subarray(k * 6, k * 6 + 6), n); s.k = (s.k + 1) % M; const f = (i * M + (s.k + 1) % M) * 8; c[f + 3] = c[f + 7] = 0;
    });
    if (ch) { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
  };
}

export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) return this.c.resume(); const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), o = this.out = c.createGain(); o.gain.value = 0; o.connect(c.destination);
    const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 1.2; const eg = this.eg = c.createGain(); eg.gain.value = .2; lp.connect(eg).connect(o);
    this.osc = [['sawtooth', 1, .5], ['square', .5, .34], ['sawtooth', 2.01, .12]].map(([t, k, a]) => { const s = c.createOscillator(), g = c.createGain(); s.type = t; g.gain.value = a; s.connect(g).connect(lp); s.start(); return [s, k]; });
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const n = c.createBufferSource(); n.buffer = b; n.loop = true; this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.Q.value = .5; this.ng = c.createGain(); this.ng.gain.value = 0; n.connect(this.nf).connect(this.ng).connect(o); n.start(); this.buf = b;
  }
  tick(car, sp, paused) {
    if (!this.c) return; const t = this.c.currentTime, set = (p, v, k = .05) => p.setTargetAtTime(v, t, k); set(this.out.gain, this.on && !paused ? .55 : 0, .08); const f = car.rpm / 60 * 2 * car.s.tune; for (const [s, k] of this.osc) set(s.frequency, f * k, .03);
    set(this.lp.frequency, 220 + car.rpm * .22 + car.throttle * 700); set(this.eg.gain, .11 + car.throttle * .13); const g = car.wheels.filter(w => w.ground).length / 4, sl = Math.max(...car.wheels.map(w => Math.min(w.slip, 4))) - 1, sf = car.wheels[0].surf;
    set(this.ng.gain, g * (Math.min(sp / 26, 1) * .3 + Math.max(sl, 0) * .06)); set(this.nf.frequency, [500, 900, 420, 260, 1500, 760, 1200, 210, 380, 980, 620, 340, 1700][sf] + sp * 18);
  }
  thump(v) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; s.buffer = this.buf; g.gain.setValueAtTime(Math.min(v * .16, 1), c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .25); s.connect(f).connect(g).connect(this.out); s.start(0, Math.random()); s.stop(c.currentTime + .3); }
  ding() { if (!this.c || !this.on) return; const c = this.c; [660, 990].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .5); o.connect(g).connect(this.out); o.start(t); o.stop(t + .55); }); }
}
