// Garaż: wnętrze oraz modele części (terenowe opony ze Sketchfab, zawieszenie zbudowane w kodzie).
import * as T from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { PARTS } from './physics.js';

// ---------- zawieszenie: własny model z prostych brył ----------
// Prawe koło: oś koła w środku układu, +X do środka auta. uv.x wybiera kolor z PAL, waga 0 to rama, 1 to koło.
const PAL = [[.045, .047, .05, .55, .5], [.5, .5, .5, .95, .32], [.75, .3, .02, .25, .42], [.02, .02, .02, 0, .9], [.32, .32, .33, .9, .45], [.45, .03, .02, .1, .45]];   // r, g, b, metal, szorstkość
const V = (x, y, z) => new T.Vector3(x, y, z);
function piece(g, c, weight) { g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, u = g.attributes.uv, m = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { u.setXY(i, (c + .5) / PAL.length, .5); m[i * 3 + 1] = weight(p.getX(i), p.getY(i), p.getZ(i)); } g.userData.m = m; return g; }
function rod(a, b, r0, r1, c, wa = 1, wb = 1, n = 12) { const d = b.clone().sub(a), L = d.length(), g = new T.CylinderGeometry(r1, r0, L, n); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return piece(g, c, (x, y, z) => { const t = Math.min(1, Math.max(0, V(x, y, z).sub(a).dot(d) / (L * L))); return wa + (wb - wa) * t; }); }
const slab = (w, h, d, x, y, z, c, k = 1) => piece(new T.BoxGeometry(w, h, d).translate(x, y, z), c, () => k), ball = (p, r, c, k) => piece(new T.SphereGeometry(r, 12, 8).translate(p.x, p.y, p.z), c, () => k);
function join(l) { const g = mergeGeometries(l), m = new Float32Array(l.reduce((a, q) => a + q.userData.m.length, 0)); let o = 0; for (const q of l) { m.set(q.userData.m, o); o += q.userData.m.length; } g.morphAttributes.position = [new T.BufferAttribute(m, 3)]; g.morphTargetsRelative = true; return g; }
class Coil extends T.Curve { constructor(a, b, r, n) { super(); this.a = a; this.b = b; this.r = r; this.n = n; const d = b.clone().sub(a).normalize(); this.u = V(0, 0, 1).cross(d).normalize(); this.w = d.clone().cross(this.u); } getPoint(t, o = V()) { const q = t * this.n * Math.PI * 2; return o.copy(this.a).lerp(this.b, t).addScaledVector(this.u, Math.cos(q) * this.r).addScaledVector(this.w, Math.sin(q) * this.r); } }
function buildSusp() {
  const lo = V(.05, -.115, 0), up = V(.05, .125, 0), foot = V(.25, -.09, .07), head = V(.33, .5, .07), k = .6, at = t => foot.clone().lerp(head, t), arm = [];
  for (const s of [-1, 1]) {
    const a = V(.5, -.1, s * .19), b = V(.44, .15, s * .19);
    arm.push(rod(lo, a, .021, .026, 0, 1, 0), rod(up, b, .014, .017, 0, 1, 0));
    for (const [p, r] of [[a, .036], [b, .027]]) arm.push(rod(p.clone().add(V(0, 0, -.035)), p.clone().add(V(0, 0, .035)), r, r, 3, 0, 0), rod(p.clone().add(V(0, 0, -.042)), p.clone().add(V(0, 0, .042)), r * .45, r * .45, 1, 0, 0));
  }
  arm.push(ball(lo, .03, 1, 1), ball(up, .025, 1, 1), rod(V(.25, -.105, -.1), V(.25, -.105, .1), .017, .017, 0, k, k));                                     // sworznie i poprzeczka wahacza
  arm.push(rod(foot, at(.5), .03, .03, 4, k, k * .5, 16), rod(at(.5), head, .013, .013, 1, k * .5, 0), rod(at(.1), at(.13), .056, .056, 0, k * .9, k * .87, 18), rod(at(.93), at(.97), .056, .056, 0, k * .07, k * .03, 18), ball(head, .027, 3, 0));   // amortyzator
  arm.push(piece(new T.TubeGeometry(new Coil(at(.13), at(.93), .047, 7), 150, .0085, 6), 2, (x, y, z) => { const d = head.clone().sub(foot); return k * (1 - Math.min(1, Math.max(0, V(x, y, z).sub(foot).dot(d) / d.lengthSq()))); }));   // sprężyna
  arm.push(rod(V(.05, 0, 0), V(.52, .01, 0), .015, .015, 4, 1, 0)); for (let i = 0; i < 4; i++) { arm.push(rod(V(.06 + i * .02, 0, 0), V(.08 + i * .02, 0, 0), .044 - i * .007, .037 - i * .007, 3, 1 - i * .04, .96 - i * .04), rod(V(.43 + i * .02, .008, 0), V(.45 + i * .02, .008, 0), .02 + i * .007, .027 + i * .007, 3, .2 - i * .045, .155 - i * .045)); }   // półoś z osłonami
  const hub = [slab(.045, .25, .06, .045, .005, 0, 4), slab(.05, .05, .15, .05, -.02, -.06, 4), rod(V(-.055, 0, 0), V(.06, 0, 0), .055, .055, 4, 1, 1, 20), rod(V(-.012, 0, 0), V(.012, 0, 0), .155, .155, 1, 1, 1, 36), rod(V(-.02, 0, 0), V(.02, 0, 0), .085, .085, 0, 1, 1, 24), slab(.075, .085, .13, .004, .115, .075, 5)];
  for (let i = 0; i < 5; i++) { const a = i * 1.2566; hub.push(rod(V(-.06, Math.cos(a) * .038, Math.sin(a) * .038), V(0, Math.cos(a) * .038, Math.sin(a) * .038), .008, .008, 1)); }
  const h = join(hub); h.morphAttributes = {}; return { arm: join(arm), hub: h };
}

export async function loadParts(muddy) {
  const J = await fetch('parts.json').then(r => { if (!r.ok) throw Error('parts.json ' + r.status); return r.json(); }), bin = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, G = {}, N = PAL.length;
  for (const h of J.parts) {
    const g = new T.BufferGeometry(), P = new Float32Array(h.verts * 3), U = new Float32Array(h.verts * 2), q = new Uint16Array(bin, h.pos, h.verts * 4);
    for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = h.lo[k] + q[i * 4 + k] / 65535 * h.s; U[i * 2] = U[i * 2 + 1] = .5; }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, h.nor, h.verts * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(bin, h.idx, h.count), 1));
    G[h.name] = g;
  }
  Object.assign(G, buildSusp());
  const strip = (f, srgb) => { const a = new Uint8Array(N * 4).fill(255); PAL.forEach((p, i) => a.set(f(p), i * 4)); const t = new T.DataTexture(a, N, 1); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; }, c = new T.Color(), mr = strip(p => [0, p[4] * 255, p[3] * 255]);
  const metal = muddy(new T.MeshStandardMaterial({ map: strip(p => { c.setRGB(p[0], p[1], p[2]).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, true), roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1, side: T.DoubleSide }));
  const plain = o => muddy(new T.MeshStandardMaterial({ side: T.DoubleSide, map: strip(() => [255, 255, 255]), ...o })), rubber = plain({ color: 0x1b1b1a, roughness: .92 }), rim = plain({}); rubber.metalness = 0;
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  // komplet na cztery koła: L, P przód, potem tył
  const set = [0, 1, 2, 3].map(i => {
    const left = !(i & 1), tire = new T.Group(); tire.add(mesh(G.tire, rubber), mesh(G.rim, rim)); if (!left) tire.rotation.y = Math.PI;
    const hub = new T.Group(), arm = mesh(G.arm, metal), hm = mesh(G.hub, metal); hm.scale.x = arm.scale.x = left ? -1 : 1; hub.add(hm); arm.frustumCulled = false; return { tire, hub, arm };
  });
  return { set, mats: [metal, rubber, rim], paint(i) { const p = PARTS.rim[i][1]; rim.color.setRGB(p[0], p[1], p[2]); rim.metalness = p[3]; rim.roughness = p[4]; }, tire: () => { const g = new T.Group(); g.add(mesh(G.tire, rubber), mesh(G.rim, rim)); return g; } };
}

export function buildRoom(renderer) {
  const s = new T.Scene(); s.background = new T.Color(0x1c1a17);
  const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
  const noise = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,240,215'},${Math.random() * a})`; const r = 1 + Math.random() * 16; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, r, 0, 7); g.fill(); } };
  const floor = cv(512, 512, (g, w, h) => { g.fillStyle = '#8b867c'; g.fillRect(0, 0, w, h); noise(g, w, h, 900, .05); g.strokeStyle = 'rgba(30,26,22,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); }); floor.repeat.set(4, 4);
  const wall = cv(256, 256, (g, w, h) => { g.fillStyle = '#b9ab91'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = 170 + Math.random() * 26; g.fillStyle = `rgb(${v},${v * .92 | 0},${v * .78 | 0})`; g.fillRect(x * 64 + (y & 1) * 32 + 1, y * 32 + 1, 62, 30); } noise(g, w, h, 200, .06); }); wall.repeat.set(5, 2.2);
  const door = cv(64, 256, (g, w, h) => { for (let y = 0; y < h; y += 32) { const q = g.createLinearGradient(0, y, 0, y + 32); q.addColorStop(0, '#a63a24'); q.addColorStop(.8, '#8a2d1b'); q.addColorStop(1, '#431309'); g.fillStyle = q; g.fillRect(0, y, w, 32); } });
  const M = (o) => new T.MeshStandardMaterial({ roughness: .85, ...o }), add = (g, m, x, y, z, ry = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; s.add(o); return o; }, box = (w, h, d, m, x, y, z) => { const o = add(new T.BoxGeometry(w, h, d), m, x, y, z); o.castShadow = true; return o; };
  add(new T.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), M({ map: floor, roughness: .55 }), 0, 0, 0); const wm = M({ map: wall });
  add(new T.PlaneGeometry(16, 5), wm, 0, 2.5, -8); add(new T.PlaneGeometry(16, 5), wm, 0, 2.5, 8, Math.PI); add(new T.PlaneGeometry(16, 5), wm, -8, 2.5, 0, Math.PI / 2); add(new T.PlaneGeometry(16, 5), wm, 8, 2.5, 0, -Math.PI / 2); add(new T.PlaneGeometry(16, 16).rotateX(Math.PI / 2), M({ color: 0x4a443b }), 0, 5, 0);
  add(new T.PlaneGeometry(5, 3.6), M({ map: door, roughness: .5, metalness: .3 }), 0, 1.8, -7.96);
  const wood = M({ color: 0x8a5a30 }), steel = M({ color: 0x3b4043, metalness: .7, roughness: .4 }), red = M({ color: 0xa8341f, roughness: .45, metalness: .2 }), blue = M({ color: 0x2b4f63, roughness: .5 });
  box(4.2, .1, .9, wood, -7.4, .95, -2).rotation.y = Math.PI / 2; for (const z of [-3.9, -.1]) box(.8, .9, .1, steel, -7.4, .45, z);
  box(.7, 1.15, 1, red, -7.5, .58, 1.4); for (let i = 0; i < 4; i++) box(.02, .03, .8, steel, -7.13, .3 + i * .25, 1.4);
  const board = cv(512, 256, (g, w, h) => { g.fillStyle = '#3f4a43'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#d8d2c2'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = 40 + i * 54, l = 150 - i * 11; g.lineWidth = 13 - i * .8; g.beginPath(); g.moveTo(x, 45); g.lineTo(x, 45 + l); g.stroke(); for (const y of [40, 50 + l]) { g.beginPath(); g.arc(x, y, 17 - i, 0, 7); g.fill(); g.save(); g.fillStyle = '#3f4a43'; g.beginPath(); g.arc(x, y - 5, 8 - i * .5, 0, 7); g.fill(); g.restore(); } } });
  add(new T.PlaneGeometry(3.6, 1.5), M({ map: board }), -7.95, 2.3, -2, Math.PI / 2);
  for (const y of [.4, 1.3, 2.2]) box(.7, .06, 4.4, steel, 7.5, y, -1.5); for (const z of [-3.7, .7]) box(.7, 2.4, .06, steel, 7.5, 1.2, z);
  [[blue, .5, .45, .6, .67, -3], [red, .45, .35, .5, .62, -2.1], [wood, .55, .5, .8, .7, -.6], [blue, .5, .4, .5, 1.55, -.3], [wood, .5, .45, .7, 1.57, -1.6], [steel, .4, .5, .4, 1.6, -3.1], [red, .5, .4, .7, 2.45, -2.4]].forEach(([m, w, h, d, y, z]) => box(w, h, d, m, 7.45, y, z));
  const drum = new T.CylinderGeometry(.3, .3, .9, 20); for (const [x, z, m] of [[6.9, 3.4, blue], [7.4, 4.1, red]]) add(drum, m, x, .45, z).castShadow = true;
  const tube = new T.MeshBasicMaterial({ color: new T.Color(9, 8.4, 7.2) }); for (const x of [-2.6, 2.6]) for (const z of [-3, 2.4]) { const l = new T.Mesh(new T.BoxGeometry(.16, .06, 2.6), tube); l.position.set(x, 4.8, z); s.add(l); }
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(s, .02, .1, 40).texture; pm.dispose();
  s.add(new T.HemisphereLight(0xfff1dc, 0x6a6052, 1.5)); for (const [x, z, c, k] of [[2.6, 3.4, true, 95], [-3.4, 2, false, 55]]) { const l = new T.SpotLight(0xffeed2, k, 14, 1.05, .7, 1.7); l.position.set(x, 4.7, z); l.target.position.set(0, .4, 0); if (c) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0006; l.shadow.normalBias = .02; l.shadow.camera.near = 1; } s.add(l, l.target); }
  const work = new T.PointLight(0xfff3e0, 7, 5, 1.6); work.position.set(2.1, .35, 2.0); s.add(work);   // lampa warsztatowa przy przednim kole
  s.environment = env; s.environmentIntensity = .35;
  return { scene: s, env, stack(make) { [0, .3, .6].forEach((y, i) => { const g = make(); g.scale.setScalar(.42); g.rotation.set(0, i, Math.PI / 2); g.position.set(5.6, .14 + y, -5.6); s.add(g); }); } };
}
