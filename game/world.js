// Świat na ekranie: siatka terenu, roślinność, woda, niebo, światło.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rocks, KINDS, RAMPS, top as topOf } from './rocks.js';
import { buildTrees } from './trees.js';
import { buildRocks } from './rockmesh.js';
import { CELL, N, STEP, HALF, V, WATER, SURF, clamp, smooth, lerp, rng, noise, fbm } from './terrain.js';

const C = (r, g, b) => new T.Color(r, g, b);
// mgła: zwykła w dal i niska, zbierająca się w dolinach; część całkowita fogDensity to 16 razy siła tej drugiej, żeby nie dodawać uniformów wszystkim materiałom
T.ShaderChunk.fog_pars_vertex = T.ShaderChunk.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;varying float vFogY;'); T.ShaderChunk.fog_pars_fragment = T.ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;varying float vFogY;');
T.ShaderChunk.fog_vertex = T.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;vFogY=dot(viewMatrix[1].xyz,mvPosition.xyz);');
T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
float fgS=floor(fogDensity)/16.,fgD=fract(fogDensity),fgY=vFogY+cameraPosition.y,fgL=(exp(-max(fgY,-1.)*.17)+exp(-max(cameraPosition.y,0.)*.17))*.5;
float fogFactor=1.-exp(-fgD*fgD*vFogDepth*vFogDepth-fgS*.0011*fgL*max(vFogDepth-14.,0.));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*(1.+.12*min(fgS*.1,1.)),fogFactor);
#endif`;
// chmury: ta sama funkcja maluje niebo i rzuca cienie na ziemię; pułap 500 m
export const CLOUD = { uCl: { value: new T.Vector4() }, uCd: { value: null }, uCs: { value: new T.Vector2() } }, CLOUD_G = `uniform vec4 uCl;uniform vec2 uCs;uniform sampler2D uCd;
float cloudN(vec2 p){return texture2D(uCd,p*.11).a*.6+texture2D(uCd,p*.29+.37).a*.3+texture2D(uCd,p.yx*.83).a*.17;}
float cloudK(float n){return smoothstep(.53,.68,n);}
float cloudSh(vec2 w){return 1.-uCl.z*cloudK(cloudN((w+uCs+uCl.xy)/500.));}`;
// Doba: ustawienia w kluczowych godzinach, pomiędzy nimi wszystko płynnie przechodzi. Słońce świeci od RISE do SET, potem księżyc.
export const RISE = 5, SET = 20.5, NIGHT = [20.2, 5];
const NGT = { sun: 0x8fb0e8, si: 1, sky: 0x060d1e, hor: 0x1a2a42, gnd: 0x0c1016, hi: 1.5, exp: 1.05, fog: .0028, low: 6, env: .25, shade: .3 }, D = { sun: 0xfff1d8, si: 3.6, sky: 0x4d86c4, hor: 0xc9d8de, gnd: 0x8a7a5c, hi: 1.6, exp: .95, fog: .0017, low: 1, env: .75, shade: .5 };
const NGT_SUN = C().set(NGT.sun), HOURS = [[0, NGT], [3.9, NGT],
  [4.8, { sun: 0xff9a78, si: 2.4, sky: 0x33507f, hor: 0x9a90a4, gnd: 0x4c4a50, hi: 2.7, exp: 1.08, fog: .0025, low: 10, env: .45, shade: .15 }],
  [6.2, { sun: 0xffc69a, si: 3, sky: 0x6d8fba, hor: 0xe3cdc0, gnd: 0x7a6d5c, hi: 1.8, exp: 1.05, fog: .0021, low: 11, env: .7, shade: .25 }],
  [9, D], [16.8, D],
  [19.1, { sun: 0xffb271, si: 3.9, sky: 0x4a6a9c, hor: 0xeebb92, gnd: 0x7d6350, hi: 1.9, exp: 1.12, fog: .0021, low: 4, env: .7, shade: .35 }],
  [20.6, { sun: 0xff7a4a, si: 2.6, sky: 0x33487a, hor: 0xb98676, gnd: 0x57494a, hi: 2.9, exp: 1.1, fog: .0024, low: 5, env: .45, shade: .15 }],
  [21.7, NGT], [24, NGT]].map(([h, o]) => [h, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'sun' || k === 'sky' || k === 'hor' || k === 'gnd' ? C().set(v) : v]))]);
export function skyAt(h) {
  h = ((h % 24) + 24) % 24; const i = Math.max(1, HOURS.findIndex(q => q[0] >= h)), [h0, a] = HOURS[i - 1], [h1, b] = HOURS[i], k = smooth(h0, h1, h), P = {}; for (const n in a) P[n] = typeof a[n] === 'number' ? lerp(a[n], b[n], k) : C().copy(a[n]).lerp(b[n], k);
  const el = h > RISE - 1.5 && h < SET + 1.5 ? 50 * Math.sin(Math.PI * (h - RISE) / (SET - RISE)) : -30, m = ((h - SET + 24) % 24) / (24 - SET + RISE);
  P.moon = el < -4; P.night = clamp((-el - 1.5) / 4); P.el = P.moon ? 9 + 32 * Math.sin(Math.PI * clamp(m)) : el; P.az = P.moon ? 60 + 130 * clamp(m) : 72 + 206 * (h - RISE) / (SET - RISE);
  P.lit = P.moon ? clamp((-el - 4) / 1.2) : smooth(-.5, 5, el); P.disc = P.moon ? P.lit : clamp((el + 4) / 3); if (P.moon) P.sun.copy(NGT_SUN); return P;                       // przy zamianie słońca na księżyc oba są zgaszone
}

function detailTexture() {                    // R trawa, G piasek, B skała, A błoto; kafelkuje się
  const S = 256, d = new Uint8Array(S * S * 4), P = [], r = rng(5); for (let i = 0; i < 4096; i++) P.push(r() * 2 - 1);
  const tn = (x, y, p, s) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (i, j) => P[(((i % p + p) % p) * 71 + ((j % p + p) % p) * 173 + s * 37) & 4095]; return lerp(lerp(g(a, b), g(a + 1, b), u), lerp(g(a, b + 1), g(a + 1, b + 1), u), v); };
  const f = (u, v, p, o, s) => { let a = .5, t = 0; while (o--) { t += a * tn(u * p, v * p, p, s + o); p *= 2; a *= .55; } return t; };
  for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k += 4) {
    const u = i / S, v = j / S;
    const gr = .5 + f(u, v, 24, 3, 1) * .6 + tn(u * 90, v * 30, 30, 4) * .12;
    const rp = (v * 14 + f(u, v, 4, 3, 7) * 1.5) % 1, q = rp < 0 ? rp + 1 : rp, sa = (q < .72 ? q / .72 : (1 - q) / .28) * .7 + .15 + f(u, v, 64, 1, 9) * .22;
    let c = 1; for (let o = 0, p = 5; o < 3; o++, p *= 2) c -= (1 - Math.min(1, Math.abs(f(u, v, p, 2, 20 + o)) * 7)) * .3 / (o + 1);
    const ro = c * .75 + f(u, v, 16, 4, 30) * .5, mu = .5 + f(u, v, 10, 4, 40) * .9;
    d[k] = 255 * clamp(gr); d[k + 1] = 255 * clamp(sa); d[k + 2] = 255 * clamp(ro); d[k + 3] = 255 * clamp(mu);
  }
  const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// rozkopany grunt: dokładna łata siatki jedzie razem z autem, a zwykły teren ma w tym miejscu dziurę
const DIG = { uF: { value: null }, uPc: { value: new T.Vector2(1e6, 1e6) }, uPr: { value: 1 }, uH: { value: null }, uWt: { value: null }, uXt: { value: null }, uYt: { value: null }, uNt: { value: null } };
const PATCH_V = `
uniform highp sampler2D uH;uniform sampler2D uWt,uXt,uYt,uNt,uF;uniform vec2 uPc;uniform float uPr;
float hg(ivec2 i){return texelFetch(uH,clamp(i,ivec2(0),ivec2(${N})),0).r;}
float baseH(vec2 p){vec2 g=(p+${HALF.toFixed(1)})/${STEP.toFixed(1)};ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);float a=hg(i),b=hg(i+ivec2(1,0)),c=hg(i+ivec2(0,1)),d=hg(i+ivec2(1,1));return f.x+f.y<=1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}
`;
function terrainMaterial(det, patch) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.customProgramCacheKey = () => patch ? 'grunt-lata' : 'grunt';
  m.onBeforeCompile = s => {
    s.uniforms.uD = { value: det }; Object.assign(s.uniforms, DIG, CLOUD);
    s.vertexShader = patch
      ? s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vW,vX,vY;varying vec3 vP,vN3;' + PATCH_V)
        .replace('#include <beginnormal_vertex>', 'vec2 pw=position.xz+uPc;vec2 uv0=((pw+' + HALF.toFixed(1) + ')/' + STEP.toFixed(1) + '+.5)/' + V.toFixed(1) + ';vec2 nn=texture2D(uNt,uv0).rg*2.-1.;vec3 objectNormal=normalize(vec3(nn.x,sqrt(max(.01,1.-dot(nn,nn))),nn.y));')
        .replace('#include <begin_vertex>', `vec2 ed=abs(position.xz);float fade=smoothstep(uPr,uPr-1.4,max(ed.x,ed.y));
float dp=(texture2D(uF,(pw/${CELL}+.5)/256.).r*255.-73.)/300.;vec3 transformed=vec3(pw.x,baseH(pw)-dp*fade,pw.y);vW=texture2D(uWt,uv0);vX=texture2D(uXt,uv0);vY=texture2D(uYt,uv0);vP=transformed;vN3=objectNormal;`)
      : s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW,aX,aY;varying vec4 vW,vX,vY;varying vec3 vP,vN3;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW;vX=aX;vY=aY;vP=(modelMatrix*vec4(position,1.)).xyz;vN3=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uD;${CLOUD_G}varying vec4 vW,vX,vY;varying vec3 vP,vN3;vec4 gW;float gS,gR,gWet;vec2 gUv;uniform vec2 uPc;uniform float uPr;${patch ? 'uniform sampler2D uF;vec2 fld(vec2 p){vec2 t=texture2D(uF,(p/' + CELL + '+.5)/256.).rg*255.;return vec2((t.x-73.)/300.,t.y/255.);}' : ''}
float hgt(vec2 u){vec4 d=texture2D(uD,u);return dot(d*vec4(.55,.3,1.15,.7),gW)*(1.-gR*.65)*(1.-gS*.8);}`)
      .replace('#include <color_fragment>', `
${patch ? '' : 'if(max(abs(vP.x-uPc.x),abs(vP.z-uPc.y))<uPr-.015)discard;'}
vec3 an=abs(vN3);gUv=(an.y>.62?vP.xz:(an.x>an.z?vP.zy:vP.xy))/6.5;
vec4 d1=texture2D(uD,gUv),d2=texture2D(uD,vP.zx/37.),d3=texture2D(uD,vP.xz/171.);
vec4 w=max(vW,0.)*(.35+d1*1.1+(d2-.5)*.5);w=pow(w,vec4(2.2));w/=dot(w,vec4(1.))+1e-5;gW=w;
gR=smoothstep(.3,.7,vX.g+(d1.b-.5)*.4+(d2.r-.5)*.3);gS=smoothstep(.35,.65,vX.r+(d1.b-.5)*.5);
float ao=mix(1.12,.62,clamp((vX.b-.5)*1.6+.5,0.,1.));
vec3 cg=mix(vec3(.105,.135,.036),vec3(.235,.215,.075),smoothstep(.35,.7,d3.a*.6+d2.r*.45))*(.55+d1.r*.9);
vec3 cs=mix(vec3(.60,.385,.195),vec3(.74,.53,.30),d3.a)*(.78+d1.g*.34);
vec3 cr=mix(vec3(.20,.175,.15),vec3(.36,.315,.265),d2.b)*(.4+d1.b*.95);
vec3 cm=mix(vec3(.075,.05,.03),vec3(.16,.112,.068),d1.a)*(.8+d2.a*.4);cm=mix(cm,mix(vec3(.05,.04,.022),vec3(.10,.115,.036),smoothstep(.45,.75,d2.r*.5+d1.a*.5)),vX.a);
vec3 c=cg*w.x+cs*w.y+cr*w.z+cm*w.w;
// glina, żwir, sucha ziemia, ściółka: ostre płaty o nierównej krawędzi
vec4 y4=smoothstep(.32,.62,vY+(d1.b-.5)*.28+(d2.r-.5)*.3);vec4 dF=texture2D(uD,gUv*2.7);
vec3 kc=mix(vec3(.25,.12,.065),vec3(.37,.195,.11),d1.a*.6+d2.a*.4)*(.8+d1.g*.25);
vec3 kg=mix(vec3(.13,.125,.12),vec3(.50,.47,.43),smoothstep(.35,.95,mix(dF.b,texture2D(uD,gUv.yx*1.13).b,.4)))*(.6+.7*d2.r);
vec3 kd=mix(vec3(.33,.235,.135),vec3(.50,.385,.24),d2.a*.7+d3.r*.3)*(.38+.62*smoothstep(.42,.72,d1.b));
vec3 kf=mix(vec3(.075,.048,.026),vec3(.20,.125,.06),dF.r)*(.7+.5*d1.a);
c=mix(c,kc,y4.x);c=mix(c,kg,y4.y);c=mix(c,kd,y4.z);c=mix(c,kf,y4.w*.88);
vec3 rd=mix(vec3(.27,.20,.13),vec3(.40,.315,.215),d1.b*.6+d2.a*.4);rd=mix(rd,rd*vec3(1.35,1.2,1.),vW.g);
c=mix(c,rd,gR);c=mix(c,vec3(.80,.84,.90)*(.88+d1.g*.12),gS);
{ // z bliska: drobna faktura gruntu, żeby ziemia nie była rozmyta
float nr=smoothstep(42.,5.,length(vViewPosition));vec4 df=texture2D(uD,gUv.yx*6.3);float dk=mix(dot(df*vec4(.9,.5,1.,1.),w)/.75,df.b*1.35,max(gR*.6,clamp(dot(y4,vec4(1.)),0.,1.)*.8));c*=mix(1.,clamp(.52+dk*.66,.45,1.5),nr*(1.-gS*.6));}
float wet=smoothstep(.9,-.1,vP.y);gWet=max(wet,w.w*smoothstep(mix(.52,.7,vX.a),mix(.3,.45,vX.a),d1.a)*(1.-gR));c*=mix(1.,.45,wet);c*=ao;
${patch ? `vec2 ed=abs(vP.xz-uPc);float fd=smoothstep(uPr,uPr-1.4,max(ed.x,ed.y));vec2 q=fld(vP.xz)*fd;float raw=max(w.y,gS);
vec3 soil=mix(mix(mix(mix(vec3(.19,.128,.072),vec3(.34,.16,.085),y4.x),vec3(.30,.28,.25),y4.y),mix(vec3(.12,.078,.043),vec3(.06,.044,.024),vX.a),w.w),c*mix(.8,.9,gS),raw);float turned=smoothstep(.1,.5,q.y)*(.75+.4*d1.a)*(1.-gR*.55)*(1.-w.z*.7);c=mix(c,soil*(.55+.8*d1.a),clamp(turned,0.,1.));
float hole=clamp(q.x/.36,0.,1.);c*=1.-.62*smoothstep(0.,1.,hole)*(1.-raw*.4);c*=1.+clamp(-q.x*4.,0.,.4)*(1.-.7*w.w);gWet=max(gWet*(1.-turned*.4),w.w*smoothstep(.35,.85,hole+(1.-d1.a)*.25));` : ''}
if(uCl.z>0.)c*=cloudSh(vP.xz);
diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.97,.6,gS),.16,smoothstep(.55,.72,gWet));')
      .replace('#include <normal_fragment_maps>', `
{float e=1./256.;float dist=length(vViewPosition);float k=2.1*smoothstep(130.,12.,dist)*(1.-smoothstep(0.,.45,gWet)*.93);
if(k>.01){float h0=hgt(gUv);vec2 g=vec2(hgt(gUv+vec2(e,0.))-h0,hgt(gUv+vec2(0.,e))-h0)*k;
vec3 a=abs(vN3);vec3 o=a.y>.62?vec3(g.x,0.,g.y):(a.x>a.z?vec3(0.,g.y,g.x):vec3(g.x,g.y,0.));
normal=normalize(normal-(viewMatrix*vec4(o,0.)).xyz);}
${patch ? `float e2=.1;vec2 ed=abs(vP.xz-uPc);float fd=smoothstep(uPr,uPr-1.4,max(ed.x,ed.y));vec2 gd=vec2(fld(vP.xz+vec2(e2,0.)).x-fld(vP.xz-vec2(e2,0.)).x,fld(vP.xz+vec2(0.,e2)).x-fld(vP.xz-vec2(0.,e2)).x)/(2.*e2)*fd;normal=normalize(normal+(viewMatrix*vec4(gd.x,0.,gd.y,0.)).xyz);` : ''}}`);
  };
  return m;
}

export function buildPatch(t, det) {
  const tex = (d, f, ty, lin) => { const x = new T.DataTexture(d, V, V, f, ty); x.magFilter = x.minFilter = lin ? T.LinearFilter : T.NearestFilter; x.needsUpdate = true; return x; }, nm = new Uint8Array(V * V * 2), h = t.h;
  for (let j = 0, k = 0; j < V; j++) for (let i = 0; i < V; i++, k++) { const nx = h[k - (i > 0)] - h[k + (i < N)], nz = h[k - (j > 0 ? V : 0)] - h[k + (j < N ? V : 0)], l = 1 / Math.hypot(nx, 2 * STEP, nz); nm[k * 2] = 127.5 + 127.5 * nx * l; nm[k * 2 + 1] = 127.5 + 127.5 * nz * l; }
  DIG.uH.value = tex(h, T.RedFormat, T.FloatType); DIG.uWt.value = tex(t.w, T.RGBAFormat, T.UnsignedByteType, true); DIG.uXt.value = tex(t.x, T.RGBAFormat, T.UnsignedByteType, true); DIG.uYt.value = tex(t.y, T.RGBAFormat, T.UnsignedByteType, true); DIG.uNt.value = tex(nm, T.RGFormat, T.UnsignedByteType, true);
  const F = new T.DataTexture(t.field.tex, 256, 256, T.RGFormat); F.magFilter = F.minFilter = T.LinearFilter; F.wrapS = F.wrapT = T.RepeatWrapping; DIG.uF.value = F;
  const m = new T.Mesh(new T.BufferGeometry(), terrainMaterial(det, true)); m.frustumCulled = false; m.receiveShadow = true;
  return {
    mesh: m, uniforms: DIG,
    detail(n, step) { const v = n + 1, p = new Float32Array(v * v * 3), ix = new Uint32Array(n * n * 6), r = n * step / 2; for (let j = 0, k = 0; j < v; j++) for (let i = 0; i < v; i++, k += 3) { p[k] = i * step - r; p[k + 2] = j * step - r; } for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * v + i, c = a + v; ix.set([a, c, a + 1, a + 1, c, c + 1], k); k += 6; } m.geometry.dispose(); m.geometry = new T.BufferGeometry(); m.geometry.setAttribute('position', new T.BufferAttribute(p, 3)); m.geometry.setIndex(new T.BufferAttribute(ix, 1)); DIG.uPr.value = r; },
    follow(p) { t.field.center(p.x, p.z); const s = .5; DIG.uPc.value.set(Math.round(p.x / s) * s, Math.round(p.z / s) * s); if (t.field.dirty) { F.needsUpdate = true; t.field.dirty = false; } },
  };
}

export function buildTerrain(t, det) {
  const Q = 48, K = N / Q, g = new T.Group(), mat = terrainMaterial(det), shade = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), q1 = Q + 1, ring = [];
  for (let i = 0; i < Q; i++) ring.push(i); for (let i = 0; i < Q; i++) ring.push(i * q1 + Q); for (let i = Q; i > 0; i--) ring.push(Q * q1 + i); for (let i = Q; i > 0; i--) ring.push(i * q1);
  const B = q1 * q1, nv = B + ring.length, idx = [1, 2, 4].map(s => {
    const a = []; for (let j = 0; j < Q; j += s) for (let i = 0; i < Q; i += s) { const p = j * q1 + i, b = p + s, c = p + s * q1, d = c + s; a.push(p, c, b, b, c, d); }
    const L = ring.length; for (let i = 0; i < L; i += s) { const n = (i + s) % L; a.push(ring[i], ring[n], B + i, ring[n], B + n, B + i); }
    return new T.BufferAttribute(new Uint16Array(a), 1);
  });
  for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) {
    const P = new Float32Array(nv * 3), No = new Int8Array(nv * 4), W = new Uint8Array(nv * 4), X = new Uint8Array(nv * 4), Y = new Uint8Array(nv * 4), ox = (ci + .5) * Q * STEP - HALF, oz = (cj + .5) * Q * STEP - HALF;
    const put = (v, i, j, dy) => {
      const gi = ci * Q + i, gj = cj * Q + j, k = gj * V + gi, h = t.h, nx = h[k - (gi > 0)] - h[k + (gi < N)], nz = h[k - (gj > 0 ? V : 0)] - h[k + (gj < N ? V : 0)], l = 127 / Math.hypot(nx, 2 * STEP, nz);
      P[v * 3] = gi * STEP - HALF - ox; P[v * 3 + 1] = h[k] - dy; P[v * 3 + 2] = gj * STEP - HALF - oz; No[v * 4] = nx * l; No[v * 4 + 1] = 2 * STEP * l; No[v * 4 + 2] = nz * l;
      for (let q = 0; q < 4; q++) { W[v * 4 + q] = t.w[k * 4 + q]; X[v * 4 + q] = t.x[k * 4 + q]; Y[v * 4 + q] = t.y[k * 4 + q]; }
    };
    for (let j = 0; j < q1; j++) for (let i = 0; i < q1; i++) put(j * q1 + i, i, j, 0); ring.forEach((r, n) => put(B + n, r % q1, r / q1 | 0, 2.5));
    const A = { position: new T.BufferAttribute(P, 3), normal: new T.BufferAttribute(No, 4, true), aW: new T.BufferAttribute(W, 4, true), aX: new T.BufferAttribute(X, 4, true), aY: new T.BufferAttribute(Y, 4, true) };
    const L = idx.map(ix => { const b = new T.BufferGeometry(); for (const n in A) b.setAttribute(n, A[n]); b.setIndex(ix); return b; });
    L[0].computeBoundingSphere(); L[1].boundingSphere = L[2].boundingSphere = L[0].boundingSphere;
    const m = new T.Mesh(L[0], mat); m.customDepthMaterial = shade; m.position.set(ox, 0, oz); m.receiveShadow = true; m.userData.L = L; m.updateMatrix(); m.matrixAutoUpdate = false; g.add(m);
  }
  shade.onBeforeCompile = s => { s.uniforms.uPc = DIG.uPc; s.uniforms.uPr = DIG.uPr; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=(modelMatrix*vec4(position,1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;uniform vec2 uPc;uniform float uPr;').replace('#include <clipping_planes_fragment>', 'if(max(abs(vQ.x-uPc.x),abs(vQ.y-uPc.y))<uPr)discard;'); };
  g.userData.lod = p => { for (const m of g.children) { const d = Math.max(Math.abs(m.position.x - p.x), Math.abs(m.position.z - p.z)); m.geometry = m.userData.L[d < 95 ? 0 : d < 230 ? 1 : 2]; m.castShadow = d < 95; } };
  return g;
}

// ---------- roślinność ----------
const tint = (g, fn) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const p = g.attributes.position, c = new Float32Array(p.count * 3), k = C(); for (let i = 0; i < p.count; i++) { fn(k, p.getX(i), p.getY(i), p.getZ(i), i); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
const warp = (g, a, f, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + a * noise(x * f + s, y * f + z * f * 1.7 + s); p.setXYZ(i, x * n, y * n, z * n); } g.computeVertexNormals(); return g; };
function cactus() {
  const col = (k, x, y, z) => { const a = Math.sin(Math.atan2(z, x) * 9) * .5 + .5; k.setRGB(lerp(.05, .13, a), lerp(.09, .18, a), lerp(.045, .085, a)); }, cap = (r, l, x, y) => tint(new T.CapsuleGeometry(r, l, 4, 14).translate(0, y, 0), col).translate(x, 0, 0);
  const arm = (x, y, l) => [tint(new T.CapsuleGeometry(.15, Math.abs(x) - .1, 3, 9).rotateZ(Math.PI / 2).translate(x / 2, y, 0), k => k.setRGB(.08, .13, .06)), cap(.15, l, x, y + l / 2)];
  return mergeGeometries([cap(.24, 3.6, 0, 1.8), ...arm(.75, 1.7, 1.2), ...arm(-.7, 2.2, .8)]);
}
function tuft(n, h, w, spread, lean, c0, c1, seed) {
  const r = rng(seed), p = [], c = []; for (let i = 0; i < n; i++) { const a = r() * 6.28, d = r() * spread, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28, H = h * (.6 + r() * .6), dx = Math.cos(b) * w, dz = Math.sin(b) * w, l = lean * (.3 + r()), tx = x + Math.cos(a) * l, tz = z + Math.sin(a) * l; p.push(x - dx, -.08, z - dz, x + dx, -.08, z + dz, tx, H, tz); c.push(...c0, ...c0, ...c1); }
  const g = new T.BufferGeometry(), no = []; for (let i = 0; i < p.length / 3; i++) no.push(0, 1, 0); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(no, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}

// roślina stojąca między kamerą a autem robi się ażurowa
export const see = { value: new T.Vector3(0, 0, -1) };
const airy = s => { s.uniforms.uSee = see; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSee;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{float cz=-uSee.z,z=vViewPosition.z;if(cz>4.&&z<cz-1.5){float r=length(-vViewPosition.xy/z-uSee.xy/cz)*cz;ivec2 q=ivec2(gl_FragCoord.xy)&3;float b=float((q.x*7+q.y*5+q.x*q.y*3)&15)/16.;if(smoothstep(6.5,3.,r)*.93>b)discard;}}`); };
// liście i źdźbła: jedna normalna dla obu stron, żeby tył nie czerniał
const flat = (m, extra) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;'); extra?.(s); }; return m; };
export function buildPlants(t, scene, sites, rockTex, renderer) {
  const spots = Object.values(sites);
  const view = 900;
  const r = rng(2024), L = { fir1: [], fir2: [], leaf1: [], leaf2: [], cact: [], bush: [], reed: [] }, grid = new Map(), key = (i, j) => i * 4096 + j;
  const solid = (x, z, rad, top, rock) => { const k = key(Math.floor((x + HALF) / 8), Math.floor((z + HALF) / 8)); (grid.get(k) || grid.set(k, []).get(k)).push(last = { x, z, r: rad, top, rock }); }; let last = null;
  const add = (n, x, y, z, s, sy, col) => L[n].push({ x, y, z, s, sy, a: r() * 6.283, col });
  // skały: osobny los, żeby układ reszty świata został taki jak był
  const R = new Rocks(), rr = rng(77), boulder = (x, y, z, s, biome) => { r(); const a = r() * 6.283, big = s > 1.1, k = big ? RAMPS[Math.pow(rr(), 1.5) * RAMPS.length | 0] : rr() * KINDS | 0; const N = t.normal(x, z, {}), sl = Math.hypot(N.x, N.z) / N.y; Object.assign(R.add(x, y - s * (.06 + Math.min(sl, 1.2) * .22), z, s * (.95 + rr() * .2), s * (.85 + rr() * .3), a, k), { biome }); };
  const G = 7.5, S = Math.floor(HALF * 2 / G);
  for (let j = 1; j < S; j++) for (let i = 1; i < S; i++) {
    const x = i * G - HALF + (r() - .5) * 7, z = j * G - HALF + (r() - .5) * 7, k = t.idx(x, z), y = t.height(x, z), d = t.rd[k], w = t.w, q = k * 4; if (d < 6.5 || y < .25 || spots.some(s => Math.hypot(s.x - x, s.z - z) < 14)) continue;
    const gr = w[q] / 255, sa = w[q + 1] / 255, ro = w[q + 2] / 255, mu = w[q + 3] / 255, sn = t.x[q] / 255, f = fbm(x * .011 + 5, z * .011, 3), b = t.biome(x, z), u = r();
    if (gr > .5 && y < 48) {
      const cold = smooth(10, 19, y) + b.mount, dens = smooth(-.02, .3, f + b.mount * .16) * .62 + .02;
      if (u < dens) { const s = .75 + r() * .65; if (r() < .25 + cold) add(r() < .5 ? 'fir1' : 'fir2', x, y - .15, z, s, s * (.9 + r() * .35), .75 + r() * .5); else add(r() < .5 ? 'leaf1' : 'leaf2', x, y - .1, z, s, s * (.85 + r() * .3), .8 + r() * .5); solid(x, z, .3 * s, y + 6); { const o = (L.fir1.at(-1)?.x === x ? L.fir1 : L.fir2.at(-1)?.x === x ? L.fir2 : L.leaf1.at(-1)?.x === x ? L.leaf1 : L.leaf2).at(-1); o.hit = last; last.tree = o; } continue; }
      if (u > .955 - t.y[q + 1] / 255 * .12) { const s = .25 + r() * .9; boulder(x, y, z, s, 0); if (s > .5) solid(x, z, s * .85, y + s * .6, true); }
      else if (u > .86) add('bush', x, y, z, .7 + r() * .6, .8, .55);
    } else if (sa > .5) {
      if (b.desert > .5 && u < .045) { const s = .75 + r() * .6; add('cact', x, y - .1, z, s, s, .9 + r() * .3); solid(x, z, .28 * s, y + 4); }
      else if (u < .1 && f > -.1) add('bush', x, y, z, .6 + r() * .9, .8, 1.25); else if (u > .975) { const s = .4 + r() * 1.7; boulder(x, y - s * .06, z, s, 1); if (s > .5) solid(x, z, s * .85, y + s * .55, true); }
    } else if (ro > .4) { if (u < .17) { const s = .3 + r() * r() * 2.6; boulder(x, y, z, s, 2); if (s > .5) solid(x, z, s * .85, y + s * .6, true); } }
    if (y < 1.5 && y > .1 && b.marsh > .3) for (let n = 0; n < 2; n++) { const X = x + r() * 3, Z = z + r() * 3; if (t.rd[t.idx(X, Z)] > 5) add('reed', X, t.height(X, Z), Z, .8 + r() * .6, .9 + r() * .5, 1); }
  }
  for (const id in sites) if (sites[id].kind === 'quarry') {      // hałda w kamieniołomie: to samo ustawienie stron co w buildSites
    const s = sites[id], r = rng(id.length * 97 + id.charCodeAt(0)), face = r() * 6.28, ca = Math.cos(face), sa = Math.sin(face);
    for (let i = 0; i < 9; i++) { const q = .6 + r() * .9, x = 6.5 + r() * 4, z = (r() - .5) * 8, a = r() * 6.28, X = s.x + x * ca + z * sa, Z = s.z - x * sa + z * ca, y = t.height(X, Z); Object.assign(R.add(X, y - q * .05, Z, q * 1.1, q * 1.15, a, rr() * KINDS | 0), { biome: 2 }); solid(X, Z, q * .75, y + q * .7, true); }
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }), lmat = flat(new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide }), airy); mat.onBeforeCompile = airy;
  const geo = { cact: cactus(), bush: tuft(34, .75, .02, .12, .55, [.09, .07, .035], [.3, .23, .11], 4), reed: tuft(22, 1.7, .035, .5, .25, [.06, .07, .025], [.3, .27, .12], 9) };
  const far = { fir1: view, fir2: view, leaf1: view, leaf2: view, cact: 420, bush: 150, reed: 200 }, sec = [], M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), Pp = new T.Vector3(), Sc = new T.Vector3(), SZ = 154;
  for (const n in L) {
    if (/fir|leaf/.test(n)) continue;                       // drzewa buduje trees.js, w finish()
    const bins = new Map(); for (const o of L[n]) { const k = key(Math.floor((o.x + HALF) / SZ), Math.floor((o.z + HALF) / SZ)); (bins.get(k) || bins.set(k, []).get(k)).push(o); }
    for (const l of bins.values()) {
      const m = new T.InstancedMesh(geo[n], /leaf|bush|reed/.test(n) ? lmat : mat, l.length), col = C();
      l.forEach((o, i) => { E.set(0, o.a, 0); M.compose(Pp.set(o.x, o.y, o.z), Q.setFromEuler(E), Sc.set(o.s, o.sy, o.s)); m.setMatrixAt(i, M); col.setRGB(o.col, o.col, o.col); m.setColorAt(i, col); });
      l.forEach((o, i) => { o.m = m; o.i = i; }); m.computeBoundingSphere(); m.castShadow = n !== 'bush' && n !== 'reed'; m.receiveShadow = true; m.userData.far = far[n]; scene.add(m); sec.push(m);
    }
  }
  let rocks; const bushes = new Map(), flat1 = new Set(); for (const o of L.bush) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const k = key(Math.floor((o.x + HALF) / 8) + i, Math.floor((o.z + HALF) / 8) + j); (bushes.get(k) || bushes.set(k, []).get(k)).push(o); }
  // skupiska skał do wspinaczki: na płaskim, blisko dróg; na samym końcu, żeby nie przesuwać niczego innego
  function outcrops() {
    const q = rng(4242), done = []; let n = 0; const free = (x, z, m) => { let ok = Math.abs(x) < HALF - 60 && Math.abs(z) < HALF - 60 && t.rd[t.idx(x, z)] > m + 4.5 && t.height(x, z) > .5; if (ok) for (let i = -1; i < 2 && ok; i++) for (let j = -1; j < 2 && ok; j++) { const l = grid.get(key(Math.floor((x + HALF) / 8) + i, Math.floor((z + HALF) / 8) + j)); if (l && l.some(o => Math.hypot(o.x - x, o.z - z) < o.r + m)) ok = false; } return ok; };
    for (let k = 0; k < 40000 && done.length < 26; k++) {
      const x = (q() - .5) * 2 * (HALF - 80), z = (q() - .5) * 2 * (HALF - 80), rd = t.rd[t.idx(x, z)]; if (rd < 13 || rd > 34 || t.softness(x, z) > .3 || t.normal(x, z, {}).y < .965 || spots.some(s => Math.hypot(s.x - x, s.z - z) < 24) || done.some(o => Math.hypot(o[0] - x, o[1] - z) < 90)) continue;
      const s = 2.1 + q() * 1.5; if (!free(x, z, s * 1.5)) continue; done.push([x, z]); const biome = t.biome(x, z).desert > .5 ? 1 : 2, one = (x, z, s, kind) => { const y = t.height(x, z); Object.assign(R.add(x, y - s * .06, z, s * (1 + q() * .15), s * (.85 + q() * .25), q() * 6.283, kind), { biome }); if (s > .5) solid(x, z, s * .85, y + s * .6, true); n++; };
      one(x, z, s, RAMPS[done.length % 4]);
      for (let i = 0, m = 5 + q() * 6 | 0; i < m; i++) { const a = q() * 6.283, d = s * (1.35 + q() * 1.5), u = .3 + q() * q() * 1.5, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (t.rd[t.idx(X, Z)] > u * 1.5 + 4.5 && t.height(X, Z) > .3) one(X, Z, u, q() * KINDS | 0); }
    }
    return done;
  }
  return {
    // grow: dokładane miejsca. Zwraca gone(x, z), a rośliny i głazy stamtąd znikają; reszta dostaje nową wysokość gruntu
    finish(grow) { this.crags = outcrops(); const g = grow?.(), dead = new Set(); if (g) {
      for (const n in L) for (const o of L[n]) if (/fir|leaf/.test(n)) { if (g.gone(o.x, o.z)) { o.gone = true; dead.add(o.x + ' ' + o.z); } else { const d = g.dh(o.x, o.z); o.y += d; if (o.hit) o.hit.top += d; } } else if (g.gone(o.x, o.z)) { M.makeScale(0, 0, 0); o.m.setMatrixAt(o.i, M); o.gone = true; dead.add(o.x + ' ' + o.z); } else { const d = g.dh(o.x, o.z); if (d) { o.y += d; o.m.getMatrixAt(o.i, M); M.elements[13] += d; o.m.setMatrixAt(o.i, M); } }
      for (const o of R.list) o.y += g.dh(o.x, o.z); for (const o of R.list) if (g.stone(o)) dead.add(o.x + ' ' + o.z); R.drop(o => !dead.has(o.x + ' ' + o.z)); for (const [k, l] of grid) grid.set(k, l.filter(o => !dead.has(o.x + ' ' + o.z))); g.add();
    }
    // gatunek zależy od miejsca: sosny na suchym i piasku, świerki w górach, brzozy na łąkach i przy wodzie, suche drzewa na bagnach
    const all = []; for (const n of ['fir1', 'fir2', 'leaf1', 'leaf2']) for (const o of L[n]) { if (o.gone) continue; const k = t.idx(o.x, o.z) * 4, h = Math.abs(Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453) % 1, f = noise(o.x * .02 + 40, o.z * .02), b = t.biome(o.x, o.z), dry = (t.y[k] * .4 + t.y[k + 2] + t.w[k + 1]) / 255;
      if (h < (b.marsh > .4 ? .3 : .025)) o.kind = 4; else if (n[0] === 'f') o.kind = f * .8 + dry * .7 + (h - .5) * .5 - b.mount * .55 > .12 ? 1 : h > .5 ? 0 : 5; else o.kind = f + (h - .5) * .7 + (o.y < 5 ? .25 : 0) > 0 ? (h > .5 ? 2 : 6) : h > .5 ? 3 : 7;
      if (o.s < .97) { o.thin = o.hit.thin = true; o.hit.r = .09; o.sy *= .62; o.s *= .52; } else o.hit.r = (o.kind === 3 || o.kind === 7 ? .36 : o.kind === 2 || o.kind === 6 ? .17 : .22) * o.s; all.push(o); }
    this.trees = buildTrees(renderer, scene, all, airy, CLOUD, CLOUD_G); sec.push(...this.trees.sec);
    const nn = {}, V3 = (a, b, q) => a.map((v, i) => lerp(v, b[i], q));
    rocks = buildRocks(R, rockTex, scene, SZ, HALF, o => {
      const k = t.idx(o.x, o.z) * 4, sn = t.x[k] / 255, sa = t.w[k + 1] / 255, n = t.normal(o.x, o.z, nn), d = .88 + rr() * .24, w = rr();
      const tint = o.biome === 1 ? [1.5 * d, 1.12 * d, .8 * d] : V3([.98 * d, .96 * d, .92 * d], [1.22 * d, 1.04 * d, .86 * d], w * w);           // piaskowiec na pustyni, gdzie indziej szary granit i trochę cieplejszego
      const top = sn > .12 ? [.8, .84, .9, clamp(.5 + sn * .6)] : sa > .4 || o.biome === 1 ? [.5, .33, .175, .55] : o.biome === 2 ? [.13, .125, .06, .1 + w * .35] : [.085, .1, .035, .3 + w * .4];
      return { tint, top, ground: [t.height(o.x, o.z), -n.x / n.y, -n.z / n.y, 0] };
    }); sec.push(...rocks.sec);
    },
    // krzaki pod kołami kładą się i wstają dopiero daleko
    press(car, on) { const p = car.p, cell = bushes.get(key(Math.floor((p.x + HALF) / 8), Math.floor((p.z + HALF) / 8))); if (cell) for (const o of cell) if (!o.flat && !o.gone && Math.hypot(o.x - p.x, o.z - p.z) < 1.9 && Math.abs(o.y - p.y) < 2) { o.flat = 1; flat1.add(o); const a = Math.atan2(car.v.x, car.v.z); o.m.getMatrixAt(o.i, M); o.M0 = M.clone(); Q.setFromAxisAngle(Pp.set(Math.cos(a), 0, -Math.sin(a)), 1.25); M.compose(Sc.set(o.x, o.y + .05, o.z), Q, Pp.set(o.s, o.sy * .9, o.s)); o.m.setMatrixAt(o.i, M); o.m.instanceMatrix.needsUpdate = true; on(o); }
      for (const o of flat1) if (Math.hypot(o.x - p.x, o.z - p.z) > 170) { o.flat = 0; o.m.setMatrixAt(o.i, o.M0); o.m.instanceMatrix.needsUpdate = true; flat1.delete(o); } },
    rocks: R, top(x, z, y = 1e9) { let h = t.height(x, z); for (const o of R.around(x, z, 0, this.tmp ||= [])) if (!o.thin || y > o.y - .5) h = Math.max(h, topOf(o, x, z)); return h; },
    solid, boulder(x, y, z, s, sy, a, kind) { const b = t.biome(x, z); Object.assign(R.add(x, y, z, s, sy, a, kind), { biome: b.desert > .5 ? 1 : 2 }); if (s > .5) solid(x, z, s * .85, y + s * .6, true); },
    free(x, z, m) { for (const l of [R.around(x, z, m)]) if (l.length) return false; let ok = true; this.obst(x, z, o => { if (Math.hypot(o.x - x, o.z - z) < o.r + m) ok = false; }); return ok; }, add: m => sec.push(m),
    range(v) { this.trees.range(v > 800 ? 62 : v > 500 ? 46 : 30); for (const m of sec) { const u = m.userData; u.far0 ??= u.far; u.far = Math.min(u.far0 === 900 ? v : u.far0 * Math.min(1, v / 560), u.far0); } },
    cull(p) { rocks.tick(p); this.trees.tick(p); for (const m of sec) { const s = m.userData.ball || m.boundingSphere; const d = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius; m.visible = d < m.userData.far; } },
    obst(x, z, fn) { const i = Math.floor((x + HALF) / 8), j = Math.floor((z + HALF) / 8); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = grid.get(key(i + a, j + b)); if (l) for (const o of l) fn(o); } },
    clear(x, z, m = 3) { let ok = true; this.obst(x, z, o => { if (!o.rock && Math.hypot(o.x - x, o.z - z) < o.r + m) ok = false; }); return ok; },
  };
}

export function buildGrass(t, scene, count) {   // kępki tylko wokół auta, przesuwają się razem z nim
  const W = 84, r = rng(11), g = tuft(15, .46, .028, .26, .24, [.09, .115, .03], [.3, .33, .1], 2), u = { value: 0 }, m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide });
  flat(m, s => { s.uniforms.uT = u; Object.assign(s.uniforms, CLOUD); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;' + CLOUD_G).replace('#include <color_vertex>', '#include <color_vertex>\nif(uCl.z>0.)vColor.rgb*=cloudSh(instanceMatrix[3].xz);').replace('#include <begin_vertex>', 'vec3 transformed=position;{float k=max(position.y,0.);transformed.xz+=vec2(sin(uT*1.7+instanceMatrix[3][0]*.35),cos(uT*1.3+instanceMatrix[3][2]*.3))*k*k*.55;}'); });
  const im = new T.InstancedMesh(g, m, count), O = [], M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), P = new T.Vector3(), S = new T.Vector3(), col = C(); im.frustumCulled = false; im.receiveShadow = true;
  for (let i = 0; i < count; i++) { O.push({ x: r() * W, z: r() * W, a: r() * 6.28, s: .6 + r() * .9, cx: 1e9, cz: 1e9 }); im.setColorAt(i, C(1, 1, 1)); } scene.add(im);
  const tick = (p, time) => {
    u.value = time; let ch = false;
    for (let i = 0; i < im.count; i++) {
      const o = O[i], x = o.x + W * Math.round((p.x - o.x) / W), z = o.z + W * Math.round((p.z - o.z) / W); if (x === o.cx && z === o.cz) continue; o.cx = x; o.cz = z; ch = true;
      const k = t.idx(x, z) * 4, sy = t.y, w = t.w[k] / 255 * (1 - t.x[k] / 255) * (1 - Math.min(1, (sy[k] + sy[k + 1] + sy[k + 2] * .7 + sy[k + 3] * .55) / 255)), sn = t.x[k + 1] / 255; let s = w > .3 && t.rd[k / 4] > 3.4 ? o.s * w * (1 - sn * .5) : 0; const h = t.height(x, z); if (h < .15) s = 0;
      M.compose(P.set(x, h, z), Q.setFromAxisAngle(Y, o.a), S.set(s, s * (.8 + .5 * noise(x * .07, z * .07)), s)); im.setMatrixAt(i, M); const d = .8 + .35 * noise(x * .05 + 9, z * .05); im.setColorAt(i, col.setRGB(d * 1.05, d, d * .8));
    }
    if (ch) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  };
  tick.amount = k => { im.count = Math.round(count * k); im.visible = k > 0; };
  return tick;
}

export function buildWater(scene, det) {
  const S = 128, d = new Uint8Array(S * S * 4), H = (i, j) => { const u = i / S * 6.2832, v = j / S * 6.2832; return Math.sin(u * 3 + Math.sin(v * 2) * 1.2) + Math.sin(v * 4 + Math.sin(u * 3)) * .8 + Math.sin((u + v) * 7 + Math.sin(u * 2)) * .4 + Math.sin(u * 11 - v * 9) * .25; };
  for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k += 4) { const x = (H(i - 1, j) - H(i + 1, j)) * .55, y = (H(i, j - 1) - H(i, j + 1)) * .55, l = 127 / Math.hypot(x, y, 1); d[k] = 128 + x * l; d[k + 1] = 128 + y * l; d[k + 2] = 128 + l; d[k + 3] = 255; }
  const n = new T.DataTexture(d, S, S); n.wrapS = n.wrapT = T.RepeatWrapping; n.repeat.set(75, 75); n.magFilter = T.LinearFilter; n.minFilter = T.LinearMipmapLinearFilter; n.generateMipmaps = true; n.needsUpdate = true;
  // głębokość z mapy terenu: przy brzegu woda jest przejrzysta i jasna, dalej ciemna, a na styku z lądem faluje piana
  const uT = { value: 0 }, uCar = { value: new T.Vector4(1e6, 1e6, 0, 0) }, uDir = { value: new T.Vector2(0, 1) }, mat = new T.MeshStandardMaterial({ color: 0x24403c, roughness: .08, metalness: 0, transparent: true, opacity: 1, normalMap: n, normalScale: new T.Vector2(.2, .2) });
  mat.onBeforeCompile = s => {
    s.uniforms.uH = DIG.uH; s.uniforms.uT = uT; s.uniforms.uCar = uCar; s.uniforms.uD = { value: det }; s.uniforms.uDir = uDir; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uH;uniform sampler2D uD;uniform float uT;uniform vec4 uCar;uniform vec2 uDir;varying vec2 vWp;float wF;
float hgw(ivec2 i){return texelFetch(uH,clamp(i,ivec2(0),ivec2(${N})),0).r;}
float bed(vec2 p){vec2 g=(p+${HALF.toFixed(1)})/${STEP.toFixed(1)};ivec2 i=ivec2(floor(g));vec2 f=g-vec2(i);return mix(mix(hgw(i),hgw(i+ivec2(1,0)),f.x),mix(hgw(i+ivec2(0,1)),hgw(i+ivec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `float dep=max(0.,-bed(vWp));vec3 rn=texture2D(normalMap,vWp*.09+uT*.02).rgb*2.-1.;
diffuseColor.rgb=mix(vec3(.10,.17,.13),vec3(.012,.045,.05),smoothstep(.1,1.6,dep));float al=mix(.3,.93,smoothstep(0.,1.1,dep));
float ed=dep+rn.x*.05+.018*sin(uT*1.3+vWp.x*.7+vWp.y*.5);wF=smoothstep(.1,.02,ed)*.55+smoothstep(.03,.0,abs(ed-.17-.03*sin(uT*.8)))*.22*smoothstep(-.2,.5,rn.y+.2);
vec3 wk=wake(vWp);wF=max(wF,wk.x);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.62),wF);vec3 vd=normalize(vViewPosition);float fr=pow(1.-clamp(dot(vd,normalize(vNormal)),0.,1.),4.);diffuseColor.a=clamp(max(al+fr*.5,wF),0.,1.)*smoothstep(0.,.03,dep);`)
      .replace('#include <normalmap_pars_fragment>', `#include <normalmap_pars_fragment>
// fala dziobowa i kilwater auta: x piana, yz pochylenie powierzchni
vec3 wake(vec2 p){vec2 r=p-uCar.xy;float d2=dot(r,r);if(uCar.w<=0.||d2>500.)return vec3(0.);float f=dot(r,uDir),l=dot(r,vec2(uDir.y,-uDir.x)),a=abs(l),v=min(uCar.z,9.),pw=uCar.w*smoothstep(.4,4.,v);
float nz=texture2D(uD,p*.19).a*.5+texture2D(uD,p.yx*.63+uT*.04).b*.62;float bow=exp(-pow((length(vec2(a*1.1,max(f-1.2,-9.)))-1.15)*2.6,2.))*smoothstep(-.5,1.3,f)*pw;
float back=2.1-f,arm=.8+back*(.16+.9/(1.5+v)),wd=.18+back*.035;float v1=exp(-pow((a-arm)/wd,2.))*smoothstep(0.,.8,back)*smoothstep(17.,5.,back)*pw;
float tr=smoothstep(1.1,.2,a)*smoothstep(1.4,2.6,back)*smoothstep(13.,3.,back)*pw*.8;float ring=sin(sqrt(d2)*3.2-uT*7.)*exp(-sqrt(d2)*.45)*uCar.w*.5*smoothstep(1.2,2.2,sqrt(d2));
vec2 n=vec2(uDir.y,-uDir.x)*sign(l)*(v1*1.1*(a-arm)/wd)+uDir*bow*.8+normalize(r+1e-4)*ring*.35;return vec3(clamp((bow+v1*.8+tr*.7)*smoothstep(.42,.78,nz+bow*.22),0.,.85),n);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.8,min(1.,wF*1.6));')
      .replace('#include <normal_fragment_maps>', 'vec3 n1=texture2D(normalMap,vNormalMapUv).xyz*2.-1.,n2=texture2D(normalMap,vWp.yx*.031-uT*.011).xyz*2.-1.;vec2 nq=(n1.xy*.6+n2.xy)*normalScale*smoothstep(120.,8.,length(vViewPosition));normal=normalize((viewMatrix*vec4(nq.x-wk.y,1.,nq.y-wk.z,0.)).xyz);');
  };
  const m = new T.Mesh(new T.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), mat); m.position.y = WATER; m.receiveShadow = true; scene.add(m); return { mesh: m, car: (x, z, v, w, dx, dz) => { uCar.value.set(x, z, v, w); uDir.value.set(dx, dz); }, tick: t => { uT.value = t; n.offset.set(t * .035, t * .022); } };
}

export function buildSky(scene, renderer) {
  const u = { sun: { value: new T.Vector3() }, sky: { value: C() }, hor: { value: C() }, sc: { value: C() }, night: { value: 0 }, disc: { value: 1 }, uT: { value: 0 }, uQ: { value: 1 }, uCam: { value: new T.Vector2() }, ...CLOUD };
  const mat = new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `
varying vec3 d;uniform vec3 sun,sky,hor,sc;uniform float night,disc,uT,uQ;uniform vec2 uCam;${CLOUD_G}
float h(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sun),0.);
vec3 c=mix(hor,sky,1.-pow(1.-y,3.2));c+=disc*sc*(pow(s,6.)*.16+pow(s,60.)*.3)*(1.-night*.75);c+=disc*sc*smoothstep(.9994,.9997,s)*mix(9.,1.6,night);
if(v.y>.012){vec2 p=v.xz/(v.y+.05*exp(-v.y*6.))+(uCam+uCl.xy)/500.;float n=cloudN(p);if(uQ>.5)n+=(texture2D(uCd,p*2.3).b-.62)*.07+(texture2D(uCd,p.yx*5.1).a-.5)*.05;
float k=cloudK(n)*smoothstep(.012,.16,v.y),th=smoothstep(.55,.86,n);
// oświetlenie: gęstość w stronę słońca zasłania, cienkie brzegi świecą
float ld=.5;if(uQ>.5){vec2 q=sun.xz/max(sun.y,.2)*.09;ld=clamp(.62+(n-cloudN(p+q))*3.4,0.,1.);}
vec3 dark=mix(hor,sky,.45)*mix(.78,.5,th),lit=hor*.5+sc*mix(.62,.3,night)*(.25+.75*disc);vec3 cc=mix(dark,lit,clamp(ld*(1.15-th*.55),0.,1.));cc+=disc*sc*pow(s,10.)*(1.-th)*.55*(1.-night*.6);
c=mix(c,mix(cc,hor,smoothstep(.22,.02,v.y)*.75),k*mix(.93,.8,night));
vec3 q3=v*210.;c+=night*step(.9975,h(q3))*(1.-k)*smoothstep(.02,.3,v.y)*h(q3+3.)*.9;}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const dome = new T.Mesh(new T.SphereGeometry(1000, 32, 20), mat); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);
  const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xffffff, 0x888888, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const c = sun.shadow.camera; c.left = c.bottom = -58; c.right = c.top = 58; c.near = 1; c.far = 330; sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target, hemi); scene.fog = new T.FogExp2(0xffffff, .002);
  const pm = new T.PMREMGenerator(renderer), dir = new T.Vector3(0, 1, 0), UP = new T.Vector3(0, 1, 0), es = new T.Scene(), gr = new T.Mesh(new T.CircleGeometry(900, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial()), dm = dome.clone(); gr.position.y = -30; es.add(dm, gr); let rt = null;
  const R = new T.Matrix4(), I = new T.Matrix4(), tv = new T.Vector3();
  return {
    u, sun,
    shadows(n) { sun.castShadow = n > 0; if (n && sun.shadow.mapSize.x !== n) { sun.shadow.mapSize.set(n, n); sun.shadow.map?.dispose(); sun.shadow.map = null; } },
    set(P) {                                    // P: skyAt(godzina)
      const vec = (v, el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return v.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); }; vec(u.sun.value, P.el, P.az); vec(dir, Math.max(P.el, 5), P.az);      // światło nigdy nie pada całkiem poziomo, bo cienie nie miałyby końca
      u.sky.value.copy(P.sky); u.hor.value.copy(P.hor); u.sc.value.copy(P.sun); u.night.value = P.night; u.disc.value = P.disc; sun.color.copy(P.sun); sun.intensity = P.si * P.lit; hemi.color.copy(P.sky).lerp(P.hor, .55); hemi.groundColor.copy(P.gnd); hemi.intensity = P.hi; scene.fog.color.copy(P.hor).multiplyScalar(.93); scene.fog.density = P.fog + Math.round(P.low * 16); this.shade = P.shade * P.lit; renderer.toneMappingExposure = P.exp;
      const k = 1 / Math.max(dir.y, .3); this.sun2 = [dir.x * k, dir.z * k]; gr.material.color.copy(P.gnd).multiplyScalar(.6); R.lookAt(dir, tv.set(0, 0, 0), UP); I.copy(R).invert();
    },
    env() { const old = rt; rt = pm.fromScene(es, .01, 1, 2000); return { t: rt.texture, drop: () => old?.dispose() }; },      // odbicia nieba w lakierze i wodzie; droższe, więc co jakiś czas
    quality: 2, follow(p, cam, t) { dome.position.copy(cam); u.uT.value = t; u.uCam.value.set(cam.x, cam.z); u.uQ.value = this.quality > 0 ? 1 : 0; CLOUD.uCs.value.set(this.sun2[0] * 500, this.sun2[1] * 500); CLOUD.uCl.value.set(t * 5.5, t * 2.4, this.quality > 0 ? this.shade : 0, 0); tv.copy(p).applyMatrix4(I); const s = 116 / sun.shadow.mapSize.x; tv.x = Math.round(tv.x / s) * s; tv.y = Math.round(tv.y / s) * s; tv.applyMatrix4(R); sun.target.position.copy(tv); sun.position.copy(tv).addScaledVector(dir, 170); },
  };
}
export { detailTexture };
