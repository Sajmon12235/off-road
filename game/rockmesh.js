// Skały na ekranie: bitmapy nakładane z trzech stron, mech, śnieg i piasek na wierzchu, przybrudzony dół i cień styku z ziemią.
import * as T from 'three';
import { shape, KINDS } from './rocks.js';

export const loadRocks = async tx => { const [map, nrm] = await Promise.all([tx('skala.webp', true), tx('skala_n.webp')]); for (const t of [map, nrm]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; } return { map, nrm }; };
const geom = s => { const g = new T.BufferGeometry(), c = new Float32Array(s.ao.length * 3); s.ao.forEach((a, i) => c.fill(a, i * 3, i * 3 + 3)); g.setAttribute('position', new T.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(s.nor, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(s.idx); return g; };

function material({ map, nrm }, near) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .93 });
  m.onBeforeCompile = s => {
    s.uniforms.uA = { value: map }; s.uniforms.uB = { value: nrm };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aG,aT;varying vec4 vT;varying vec3 vRP,vRN;varying float vGr;').replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 rp=instanceMatrix*vec4(position,1.);vRP=rp.xyz;vRN=mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz)));
vGr=rp.y-(aG.x+aG.y*(rp.x-instanceMatrix[3].x)+aG.z*(rp.z-instanceMatrix[3].z));vT=aT;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uA,uB;varying vec4 vT;varying vec3 vRP,vRN;varying float vGr;vec3 rN,rW;float rS;
vec3 tri(sampler2D t,float k){return texture2D(t,vRP.zy*k).rgb*rW.x+texture2D(t,vRP.xz*k).rgb*rW.y+texture2D(t,vRP.xy*k).rgb*rW.z;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
rN=normalize(vRN);rW=pow(abs(rN),vec3(6.));rW/=rW.x+rW.y+rW.z;vec3 rc=tri(uA,.36);float big=texture2D(uA,(vRP.xz+vRP.y)*.061).g;float lu=dot(rc,vec3(.33));
diffuseColor.rgb*=rc*(.75+big*2.4)*1.75;
float mp=texture2D(uB,vRP.xz*.13).b;rS=smoothstep(.62,.9,rN.y*.75+vT.a*.38+(lu-.16)*1.2+(big-.16)*2.2+(mp-.8)*.8-.1);diffuseColor.rgb=mix(diffuseColor.rgb,vT.rgb*(.45+lu*2.6+big),rS*min(1.,vT.a+.25));
float gd=vGr+(lu-.16)*.7;diffuseColor.rgb=mix(diffuseColor.rgb,vT.rgb*.55,smoothstep(.32,.02,gd)*.6);diffuseColor.rgb*=mix(.38,1.,smoothstep(-.04,.42,gd));`)
      .replace('#include <normal_fragment_maps>', near ? `{vec3 a=texture2D(uB,vRP.zy*.36).rgb,b=texture2D(uB,vRP.xz*.36).rgb,c=texture2D(uB,vRP.xy*.36).rgb;float k=1.5*(1.-rS*.6);
vec3 q=rN+k*(vec3(0.,a.y*2.-1.,a.x*2.-1.)*rW.x+vec3(b.x*2.-1.,0.,b.y*2.-1.)*rW.y+vec3(c.xy*2.-1.,0.)*rW.z);normal=normalize((viewMatrix*vec4(q,0.)).xyz);
diffuseColor.rgb*=mix(1.,.35+.75*dot(vec3(a.z,b.z,c.z),rW),1.-rS*.6);}` : '');
  };
  m.customProgramCacheKey = () => 'skala' + near; return m;
}

// Cała mapa w kawałkach po 154 m z uproszczonych brył; najbliższe głazy podmieniane na dokładne w miarę jazdy.
export function buildRocks(R, tex, scene, SZ, HALF, look) {
  const far = Array.from({ length: KINDS }, (_, i) => geom(shape(i, 5))), mat = material(tex, false), bins = new Map(), out = [], CAP = 40;
  for (const o of R.list) { const k = [Math.floor((o.x + HALF) / SZ), Math.floor((o.z + HALF) / SZ), o.kind].join(); (bins.get(k) || bins.set(k, []).get(k)).push(o); }
  const Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), P = new T.Vector3(), S = new T.Vector3(), C = new T.Color(), Z = new T.Matrix4().makeScale(0, 0, 0);
  const inst = (g0, m0, n) => { const g = g0.clone(); g.setAttribute('aG', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aT', new T.InstancedBufferAttribute(new Float32Array(n * 4), 4)); const m = new T.InstancedMesh(g, m0, n); m.setColorAt(0, C.set(1, 1, 1)); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  const put = (m, i, o) => { const L = o.look; m.setMatrixAt(i, o.M); m.setColorAt(i, C.setRGB(...L.tint)); m.geometry.attributes.aG.set(L.ground, i * 4); m.geometry.attributes.aT.set(L.top, i * 4); };
  for (const l of bins.values()) {
    const m = inst(far[l[0].kind], mat, l.length);
    l.forEach((o, i) => { o.look = look(o); o.M = new T.Matrix4().compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(Y, o.a), S.set(o.s, o.sy, o.s)); o.far = m; o.i = i; put(m, i, o); });
    m.computeBoundingSphere(); m.userData.far = 420; out.push(m);
  }
  const close = R.near.map(s => { const m = inst(geom(s), material(tex, true), CAP); m.count = 0; m.frustumCulled = false; return m; }), NEAR = 46; let set = new Set(), px = 1e9, pz = 1e9;
  const tick = p => {
    if (Math.hypot(p.x - px, p.z - pz) < 5) return; px = p.x; pz = p.z; const n = close.map(() => 0), next = new Set(), hot = new Set();
    const l = R.list.map(o => [Math.hypot(o.x - px, o.z - pz), o]).filter(e => e[0] < NEAR).sort((a, b) => a[0] - b[0]);
    for (const [, o] of l) if (n[o.kind] < CAP) { put(close[o.kind], n[o.kind]++, o); next.add(o); if (!set.has(o)) { o.far.setMatrixAt(o.i, Z); hot.add(o.far); } }
    for (const o of set) if (!next.has(o)) { o.far.setMatrixAt(o.i, o.M); hot.add(o.far); } set = next; for (const m of hot) m.instanceMatrix.needsUpdate = true;
    close.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aG.needsUpdate = m.geometry.attributes.aT.needsUpdate = true; });
  };
  return { sec: out, tick };
}
