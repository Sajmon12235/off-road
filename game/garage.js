// Garaż: wnętrze oraz modele części (terenowe opony i niezależne zawieszenie).
import * as T from 'three';
import { PARTS } from './physics.js';

export async function loadParts(muddy) {
  const J = await fetch('parts.json').then(r => { if (!r.ok) throw Error('parts.json ' + r.status); return r.json(); }), bin = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, G = {}, N = J.palette.length;
  for (const h of J.parts) {
    const g = new T.BufferGeometry(), P = new Float32Array(h.verts * 3), U = new Float32Array(h.verts * 2), M = new Float32Array(h.verts * 3), q = new Uint16Array(bin, h.pos, h.verts * 4), pal = new Uint8Array(bin, h.pal, h.verts), w = new Uint8Array(bin, h.w, h.verts);
    for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = h.lo[k] + q[i * 4 + k] / 65535 * h.s; U[i * 2] = (pal[i] + .5) / N; U[i * 2 + 1] = .5; M[i * 3 + 1] = w[i] / 255; }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, h.nor, h.verts * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(bin, h.idx, h.count), 1));
    if (h.name === 'arm') { g.morphAttributes.position = [new T.BufferAttribute(M, 3)]; g.morphTargetsRelative = true; }   // waga ruchu: 0 przy ramie, 1 przy kole
    G[h.name] = g;
  }
  const strip = (f, srgb) => { const a = new Uint8Array(N * 4).fill(255); J.palette.forEach((p, i) => a.set(f(p), i * 4)); const t = new T.DataTexture(a, N, 1); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; }, c = new T.Color(), mr = strip(p => [0, p[4] * 255, p[3] * 255]);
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
