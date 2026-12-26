// Elementy krajobrazu: stosy bali i desek oraz porzucone koła, przy budynkach i dziko w terenie.
import * as T from 'three';
import { HALF, SURF, rng } from './terrain.js';

export async function loadProps(tx) {
  const [J, bale, deski, kolo, mr, nm] = await Promise.all([fetch('dekoracje.json').then(r => { if (!r.ok) throw Error('dekoracje.json ' + r.status); return r.json(); }), tx('dek_bale.webp', true), tx('dek_deski.webp', true), tx('dek_kolo.webp', true), tx('dek_kolo_mr.webp'), tx('dek_kolo_n.webp')]);
  const M = o => new T.MeshStandardMaterial({ roughness: .92, side: T.DoubleSide, ...o }), mats = { bale: M({ map: bale }), deski: M({ map: deski }), lina: M({ color: 0x1a1a1a }), kolo: M({ map: kolo, roughnessMap: mr, metalnessMap: mr, normalMap: nm, normalScale: new T.Vector2(1, -1), roughness: 1, metalness: 1 }) };
  const bin = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, G = {};
  for (const h of J.parts) {
    const g = new T.BufferGeometry(), P = new Float32Array(h.verts * 3), q = new Uint16Array(bin, h.pos, h.verts * 4); for (let i = 0; i < h.verts; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = h.lo[k] + q[i * 4 + k] / 65535 * h.s;
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, h.nor, h.verts * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bin, h.uv, h.verts * 2), 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(bin, h.idx, h.count), 1)); g.computeBoundingSphere(); (G[h.name] ||= []).push([g, mats[h.mat]]);
  }
  return G;
}

// ile czego przy jakim miejscu: [bale, deski, komplet kół, pojedyncze koła]
const AT = { hut: [2, 1, 0, 1], farm: [1, 2, 1, 2], garage: [0, 1, 2, 3], camp: [1, 0, 0, 1], tower: [1, 1, 0, 0], pier: [0, 1, 0, 1], oasis: [0, 0, 0, 1], wreck: [0, 0, 1, 2], truck: [0, 0, 1, 1], quarry: [0, 1, 1, 1], fuel: [0, 1, 1, 2], strip: [0, 1, 1, 1], brick: [1, 2, 0, 1], mast: [0, 1, 0, 0] };
const KIND = ['bale', 'deski', 'kola', 'kolo'], R = { bale: 2.9, deski: 2.3, kola: .85, kolo: .45 }, FAR = { bale: 330, deski: 330, kola: 170, kolo: 130 };
// kółka kolizji: [x, z, promień], wysokość
const HIT = { bale: [[[-1, -1.3, 1], [1, -1.3, 1], [-1, 0, 1], [1, 0, 1], [-1, 1.3, 1], [1, 1.3, 1]], 1.1], deski: [[[0, -1.3, 1], [0, 0, 1], [0, 1.3, 1]], 1.3], kola: [[[0, 0, .62]], .8], kolo: [[[0, 0, .36]], .17] };

export function buildProps(t, sites, scene, plants, G) {
  const r = rng(4711), list = [], n = new T.Vector3(), up = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), S = Object.values(sites);
  const fits = (k, x, z, road) => {
    if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40) return false; const y = t.height(x, z), q = R[k]; if (y < .35 || t.softness(x, z) > .3 || t.rd[t.idx(x, z)] < road + q || t.asphaltAt(x, z) < 7 + q) return false;
    t.normal(x, z, n); if (n.y < (k === 'bale' || k === 'deski' ? .982 : .95)) return false; let lo = 1e9, hi = -1e9; for (let a = 0; a < 6; a++) { const h = t.height(x + Math.cos(a * 1.047) * q, z + Math.sin(a * 1.047) * q) - y + (n.x * Math.cos(a * 1.047) + n.z * Math.sin(a * 1.047)) * q / n.y; lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > (q > 1 ? .4 : .2)) return false;
    let ok = true; plants.obst(x, z, o => { if (Math.hypot(o.x - x, o.z - z) < o.r + q + .5) ok = false; }); return ok && !list.some(o => Math.hypot(o.x - x, o.z - z) < R[o.k] + q + .6);
  };
  const place = (k, x, z) => {
    const y = t.height(x, z), a = r() * 6.283, c = Math.cos(a), s = Math.sin(a), sink = k === 'bale' || k === 'deski' ? .07 : .02; t.normal(x, z, n); Q.setFromUnitVectors(up, n).multiply(new T.Quaternion().setFromAxisAngle(up, a));
    for (const [g, m] of G[k]) { const o = new T.Mesh(g, m); o.position.set(x, y - sink, z); o.quaternion.copy(Q); o.castShadow = o.receiveShadow = true; o.updateMatrixWorld(); o.matrixAutoUpdate = false; o.userData.ball = g.boundingSphere.clone().applyMatrix4(o.matrixWorld); o.userData.far = FAR[k]; scene.add(o); plants.add(o); }
    const [C, h] = HIT[k]; for (const [u, v, w] of C) plants.solid(x + u * c + v * s, z - u * s + v * c, w, y + h); list.push({ k, x, z });
  };
  // środek budowli: średnia z jej kółek kolizji (stoi obok punktu misji)
  const mid = new Map(S.map(s => { let X = 0, Z = 0, c = 0; if (s.kind !== 'garage') plants.obst(s.x, s.z, o => { if (Math.hypot(o.x - s.x, o.z - s.z) < 13) { X += o.x; Z += o.z; c++; } }); return [s, c ? [X / c, Z / c] : [s.x, s.z]]; }));
  const near = (s, a, d) => { const [x, z] = mid.get(s), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; return s.kind !== 'garage' && Math.hypot(X - s.x, Z - s.z) < 8 ? [1e9, 0] : [X, Z]; };
  // przy budynkach: blisko, ale nie w samym środku, gdzie podjeżdża się na misji
  for (const s of S) (AT[s.kind] || [0, 0, 0, 0]).forEach((q, i) => { const k = KIND[i]; for (let c = 0; c < q; c++) for (let e = 0; e < 90; e++) { const a = r() * 6.283, d = (s.kind === 'garage' ? 7 : 4.2) + r() * (4 + e * .13), [bx, bz] = near(s, a, d), x = bx, z = bz; if (s.kind === 'garage') { const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), X = (x - s.x) * cs - (z - s.z) * sn, Z = (x - s.x) * sn + (z - s.z) * cs; if (Math.abs(X) < 6.2 && Z > -8.5) continue; } if (fits(k, x, z, 2.6)) { place(k, x, z); break; } } });
  // dziko: bale w lasach blisko dróg, reszta gdziekolwiek przy trasach
  for (const [k, q] of [['bale', 16], ['deski', 7], ['kola', 6], ['kolo', 18]]) for (let c = 0, e = 0; c < q && e < 6000; e++) {
    const x = (r() * 2 - 1) * (HALF - 60), z = (r() * 2 - 1) * (HALF - 60), i = t.idx(x, z), d = t.rd[i]; if (d > (k === 'bale' ? 22 : 15) || S.some(s => Math.hypot(s.x - x, s.z - z) < 34) || list.some(o => Math.hypot(o.x - x, o.z - z) < 30)) continue;
    if (k === 'bale' && t.y[i * 4 + 3] < 120) continue; if (k === 'deski' && t.surface(x, z) === SURF.sand) continue; if (!fits(k, x, z, 2.6)) continue; place(k, x, z); c++;
  }
  return list;
}
