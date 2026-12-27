// Kurz i ślady opon.
import * as T from 'three';
import { SURFACES, SURF } from './terrain.js';

// rodzaje cząsteczek: 0 obłok, 1 kropla albo grudka, 2 liść, 3 iskra, 4 dym, 5 mgiełka wodna
export const PUFF = 0, DROP = 1, LEAF = 2, SPARK = 3, SMOKE = 4, MIST = 5;
export function dust(scene, max, ground, det) {
  const g = new T.BufferGeometry(), p = new Float32Array(max * 3), c = new Float32Array(max * 4), s = new Float32Array(max * 4), L = Array.from({ length: max }, () => ({ l: 0 })), lit = { value: new T.Color(1, 1, 1) }; let k = 0, cap = max;
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('aC', new T.BufferAttribute(c, 4)); g.setAttribute('aS', new T.BufferAttribute(s, 4));   // aS: rozmiar, rodzaj, obrót, wysokość gruntu
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 }, lit, uD: { value: det } }, vertexShader: `attribute vec4 aC,aS;varying vec4 c,q;varying vec3 e;uniform float uH;
void main(){c=aC;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float z=max(-v.z,.3);gl_PointSize=min(aS.x*uH/z,420.);q=vec4(aS.yz,position.y-aS.w,aS.x);e=vec3(viewMatrix[1].y,smoothstep(.6,2.2,z),aS.w);}`, fragmentShader: `varying vec4 c,q;varying vec3 e;uniform vec3 lit;uniform sampler2D uD;
void main(){vec2 u=gl_PointCoord-.5;float co=cos(q.y),si=sin(q.y),a=c.a;vec2 r=vec2(u.x*co-u.y*si,u.x*si+u.y*co);float d=length(r)*2.;vec3 k=c.rgb*c.rgb*lit;
if(q.x<.5||q.x>3.5){float n=texture2D(uD,r*.34+q.y*.31).a*.65+texture2D(uD,r*.9+q.y).a*.45;float f=smoothstep(1.,.1,d+(n-.55)*1.15);a*=f*f*smoothstep(-.02,.2+q.w*.16,q.z-u.y*q.w*e.x);k*=.82+.42*n-.3*u.y;if(q.x>4.5)k=mix(k,lit*.9,.35);}
else if(q.x<1.5){a*=smoothstep(1.,.62,length(vec2(r.x*1.25,r.y))*2.+.05*sin(atan(r.y,r.x)*3.+q.y*7.));k*=1.1-.5*(u.y+.5);k+=lit*.25*smoothstep(.35,.0,length(u+vec2(.14,.16)))*step(.6,c.b);}
else if(q.x<2.5){float w=.26*(1.-pow(abs(r.x*2.),1.8))*(.45+.55*abs(cos(q.y*1.7)));a*=smoothstep(w,w-.06,abs(r.y))*step(abs(r.x),.49);k*=.8+.5*step(0.,r.y);}
else{a*=smoothstep(1.,.0,d)*1.3;k=mix(vec3(1.7,.42,.05),vec3(3.2,1.7,.45),smoothstep(.6,.0,d))*c.a;}
a*=e.y;if(a<.004)discard;gl_FragColor=vec4(k,min(a,1.));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
  return {
    m, lit, limit(n) { cap = Math.min(max, n); k = 0; for (let i = cap; i < max; i++) L[i].l = 0; g.setDrawRange(0, cap); },
    emit(x, y, z, vx, vy, vz, col, size, life, a, grav, kind = grav > 1 ? DROP : PUFF) { const q = L[k]; p.set([x, y, z], k * 3); Object.assign(q, { vx, vy, vz, col, size, l: life, life, a, grav, kind, rot: Math.random() * 6.28, spin: (Math.random() - .5) * (kind === LEAF ? 9 : 1.2), gr: Math.max(ground(x, z), 0) }); k = (k + 1) % cap; },
    tick(dt, wind = 0) {
      for (let i = 0; i < cap; i++) { const q = L[i], j = i * 4; if (q.l <= 0) { s[j] = 0; c[j + 3] = 0; continue; } q.l -= dt; const f = Math.max(q.l / q.life, 0), hard = q.kind === DROP || q.kind === SPARK, d = hard ? 1 - .15 * dt : 1 - (q.kind === LEAF ? 2.6 : 1.8) * dt; q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.grav * dt; if (!hard) { q.vx += wind * dt * (q.kind === LEAF ? 1.6 : .8); if (q.kind === LEAF) q.vx += Math.sin(q.l * 5 + i) * dt * 3; }
        p[i * 3] += q.vx * dt; p[i * 3 + 1] += q.vy * dt; p[i * 3 + 2] += q.vz * dt; q.rot += q.spin * dt; if (p[i * 3 + 1] < q.gr + .02 && q.vy < 0) { p[i * 3 + 1] = q.gr + .02; if (q.kind === SPARK) { q.vy *= -.4; q.vx *= .6; q.vz *= .6; } else if (hard) { q.l = Math.min(q.l, .12); q.vx = q.vz = q.vy = 0; } else { q.vy = 0; if (q.kind === LEAF) { q.vx = q.vz = q.spin = 0; } } }
        s[j] = q.size * (hard || q.kind === LEAF ? 1 : 1 + (1 - f) * (q.kind === SMOKE ? 4.5 : 2.6)); s[j + 1] = q.kind; s[j + 2] = q.rot; s[j + 3] = q.gr; c[j] = q.col[0]; c[j + 1] = q.col[1]; c[j + 2] = q.col[2]; c[j + 3] = q.a * Math.min(1, f * 1.6) * (hard ? 1 : Math.min(1, (1 - f) * 8 + .15)); }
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
  const A = [.2, .42, 0, .55, .4, .24, 0, .75, .45, .22, .2, .35, .3, 0];
  return (car, fx, fz) => {
    let ch = false;
    car.wheels.forEach((w, i) => {
      const s = S[i], x = w.c.x - w.n.x * car.s.R, z = w.c.z - w.n.z * car.s.R; if (Math.hypot(x - s.x, z - s.z) < .45) return; const jump = Math.hypot(x - s.x, z - s.z) > 3; s.x = x; s.z = z; ch = true;
      const k = i * M + s.k, y = t.height(x, z) + .025, al = w.ground && !w.rock && !jump && y > .05 ? A[w.surf] : 0, H = .13;
      for (let e = 0; e < 2; e++) { const q = k * 2 + e, sg = e ? -H : H, X = x + fz * sg, Z = z - fx * sg; p.set([X, t.height(X, Z) + .03, Z], q * 3); c.set([.03, .02, .012, al], q * 4); c[(i * M + (s.k + 1) % M) * 8 + e * 4 + 3] = 0; }
      const n = (i * M + (s.k + 1) % M) * 6; p.set(p.subarray(k * 6, k * 6 + 6), n); s.k = (s.k + 1) % M; const f = (i * M + (s.k + 1) % M) * 8; c[f + 3] = c[f + 7] = 0;
    });
    if (ch) { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
  };
}
