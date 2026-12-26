// Otwarty świat: miejsca na mapie, ich budowle i misje.
import * as T from 'three';
import { HALF, rng } from './terrain.js';

// miejsce: [id, nazwa, x, z, budowla, czy ma stać w bagnie]
const SITES = [
  ['oboz', 'Obóz', 30, 20, 'camp'], ['wieza', 'Wieża widokowa', 170, 150, 'tower'], ['przystan', 'Przystań', -95, 70, 'pier'], ['oaza', 'Oaza', 440, 180, 'oasis'],
  ['wrak', 'Wrak w wydmach', 330, -60, 'wreck'], ['schronisko', 'Schronisko', 150, -470, 'hut'], ['maszt', 'Maszt', -30, -510, 'mast'], ['kamieniolom', 'Kamieniołom', 330, -400, 'quarry'],
  ['lesniczowka', 'Leśniczówka', -390, -270, 'hut'], ['chata', 'Chata na bagnach', -350, 350, 'hut'], ['ciezarowka', 'Zatopiona ciężarówka', -200, 270, 'truck', true], ['biwak', 'Biwak', 330, 400, 'camp'],
];
export const MISSIONS = [
  { id: 'start', name: 'Pierwsze kilometry', from: 'oboz', steps: ['wieza', 'oboz'], text: 'Zobacz okolicę z wieży i wróć do obozu.' },
  { id: 'paczka', name: 'Paczka dla leśniczego', from: 'przystan', steps: ['lesniczowka'], text: 'Odbierz paczkę na przystani i zawieź ją do lasu.' },
  { id: 'woda', name: 'Woda na pustyni', from: 'wieza', steps: ['przystan', 'oaza'], text: 'Napełnij kanistry nad jeziorem i dowieź je przez wydmy.' },
  { id: 'wrak', name: 'Ślady w wydmach', from: 'oaza', steps: ['wrak', 'oaza'], text: 'Odszukaj stary wrak i wróć po własnych śladach.' },
  { id: 'bagno', name: 'Droga przez bagno', from: 'przystan', steps: ['chata'], text: 'Dotrzyj do chaty na bagnach. Grząsko!' },
  { id: 'ciezarowka', name: 'Zatopiona ciężarówka', from: 'chata', steps: ['ciezarowka', 'chata'], text: 'Dojedź do ciężarówki w samym środku bagna i wróć z ładunkiem.' },
  { id: 'lekarstwa', name: 'Lekarstwa na czas', from: 'oboz', steps: ['schronisko'], limit: 200, text: 'Zawieź lekarstwa do schroniska, zanim minie czas.' },
  { id: 'maszt', name: 'Awaria masztu', from: 'schronisko', steps: ['maszt', 'schronisko'], text: 'Dojedź pod maszt między skałami i wróć do schroniska.' },
  { id: 'kamien', name: 'Dostawa kamienia', from: 'kamieniolom', steps: ['oaza', 'biwak'], text: 'Rozwieź ładunek z gór na pustynię i na biwak.' },
  { id: 'biwak', name: 'Kolacja na biwaku', from: 'lesniczowka', steps: ['oboz', 'biwak'], limit: 300, text: 'Ciepła kolacja nie poczeka. Jedź przez całą mapę.' },
  { id: 'blotny', name: 'Błotny kurier', from: 'biwak', steps: ['ciezarowka', 'chata', 'lesniczowka'], text: 'Trzy przystanki, dwa razy przez bagno.' },
  { id: 'wielka', name: 'Wielka wyprawa', from: 'oboz', steps: ['oaza', 'kamieniolom', 'schronisko', 'lesniczowka', 'chata', 'oboz'], text: 'Objedź cały świat i wróć do obozu.' },
];

export function placeSites(t) {               // równe, suche i dostępne miejsce najbliżej zaplanowanego
  const n = {}, out = {}, C = 4.8, K = Math.floor(HALF * 2 / C), ok = new Uint8Array(K * K), q = [], P = i => i * C - HALF;
  // zalewanie od drogi: dokąd da się dojechać podjazdami do 24 stopni
  for (const r of t.road) { const k = Math.round((r.z + HALF) / C) * K + Math.round((r.x + HALF) / C); if (!ok[k]) { ok[k] = 1; q.push(k); } }
  while (q.length) { const k = q.pop(), i = k % K, j = k / K | 0, h = t.height(P(i), P(j)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b, m = J * K + I; if (I < 0 || J < 0 || I >= K || J >= K || ok[m]) continue; const y = t.height(P(I), P(J)); if (Math.abs(y - h) < C * .44 && y > -.35) { ok[m] = 1; q.push(m); } } }
  for (const [id, name, x0, z0, kind, wet] of SITES) {
    let best = null, bs = 1e9;
    for (let r = 0; r < 95; r += 4) for (let a = 0; a < 6.28; a += r ? Math.min(1, 5 / r) : 7) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (Math.abs(x) > HALF - 95 || Math.abs(z) > HALF - 95) continue;
      if (!ok[Math.round((z + HALF) / C) * K + Math.round((x + HALF) / C)]) continue; const y = t.height(x, z); if (y < (wet ? -.15 : .8)) continue; let s = 0, so = 0; for (let q = 0; q < 8; q++) { const X = x + Math.cos(q * .785) * 7, Z = z + Math.sin(q * .785) * 7; s = Math.max(s, 1 - t.normal(X, Z, n).y); so += t.softness(X, Z) / 8; }
      const rd = t.rd[t.idx(x, z)], sc = r * .012 + s * 9 + (wet ? (1 - so) * 6 : so * 6) + (rd < 14 ? 3 : 0) - (kind === 'mast' ? y * .07 : kind === 'tower' ? y * .03 : 0); if (sc < bs) { bs = sc; best = { x, z }; }
    }
    out[id] = { id, name, kind, x: best.x, z: best.z, y: t.height(best.x, best.z) };
  }
  return out;
}

export function buildSites(sites, t, scene, solid) {
  const M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .9, side: T.DoubleSide, ...o }), wood = M(0x7a5433), dark = M(0x4a3524), roof = M(0x5c2f22), canvas = M(0xb39a63), green = M(0x4c5a3a), metal = M(0x8c9296, { metalness: .6, roughness: .45 }), rust = M(0x7c4526, { metalness: .3 }), glass = M(0x1c2a30, { roughness: .1 }), stone = M(0x8a8073), white = M(0xe6dfcf), red = M(0xc23a22), leaf = M(0x4f6a28);
  for (const id in sites) {
    const s = sites[id], g = new T.Group(), r = rng(id.length * 97 + id.charCodeAt(0)), ox = 6.5;
    g.position.set(s.x, 0, s.z); scene.add(g); const face = r() * 6.28, ca = Math.cos(face), sa = Math.sin(face);
    // budowla stoi obok punktu, żeby dało się w niego wjechać
    const at = (o, x, y, z, ry = 0, h0) => { const X = x * ca + z * sa, Z = -x * sa + z * ca, b = h0 ?? t.height(s.x + X, s.z + Z); o.position.set(X, b + y, Z); o.rotation.y += ry + face; o.traverse(m => { m.castShadow = m.receiveShadow = true; }); g.add(o); return o; };
    const hit = (x, z, rad, top = 4) => { const X = s.x + x * ca + z * sa, Z = s.z - x * sa + z * ca; solid(X, Z, rad, t.height(X, Z) + top); };
    const box = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m), cyl = (a, b, h, m, n = 10) => new T.Mesh(new T.CylinderGeometry(a, b, h, n), m), put = (p, o, x, y, z) => { o.position.set(x, y, z); p.add(o); return o; };
    if (s.kind === 'camp') {
      for (const [x, z, m] of [[ox + 1, -2.5, canvas], [ox + 1.5, 2.5, green]]) { const q = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, 3, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI), m); q.scale.y = .95; at(q, x, .8, z); hit(x, z, 1.5, 2); }
      const f = new T.Group(); for (let i = 0; i < 5; i++) { const l = cyl(.07, .07, .9, dark, 6); l.rotation.set(1.1, i * 1.25, 0); f.add(l); } for (let i = 0; i < 9; i++) put(f, new T.Mesh(new T.IcosahedronGeometry(.16, 0), stone), Math.cos(i * .7) * .75, 0, Math.sin(i * .7) * .75); at(f, ox - 1.2, .1, 0); at(box(1, .8, .7, wood), ox + 3, .4, 0);
    } else if (s.kind === 'hut') {
      const h = new T.Group(); put(h, box(5, 2.6, 4, wood), 0, 1.3, 0); for (let i = 0; i < 6; i++) put(h, box(5.06, .05, 4.06, dark), 0, .35 + i * .42, 0); const rf = new T.Mesh(new T.CylinderGeometry(3.2, 3.2, 5.8, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), roof); rf.scale.set(1, .52, 1); put(h, rf, 0, 3.4, 0); put(h, box(.06, 1.9, .95, dark), -2.53, .98, .8); put(h, box(.05, .8, .9, glass), -2.53, 1.6, -.9); put(h, box(.5, 1.6, .5, stone), 1.2, 4.4, .8); put(h, box(6.2, .5, 5, stone), 0, -.12, 0); at(h, ox + 3, .15, 0); for (const z of [-1.4, 0, 1.4]) for (const x of [1.6, 3, 4.4]) hit(ox + x, z, 1.2);
    } else if (s.kind === 'tower' || s.kind === 'mast') {
      const w = s.kind === 'tower', H = w ? 9 : 19, b = w ? 1.7 : 1, u = w ? 1.2 : .22, h = new T.Group(), m = w ? wood : red; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const l = new T.Mesh(new T.TubeGeometry(new T.LineCurve3(new T.Vector3(x * b, -.6, z * b), new T.Vector3(x * u, H, z * u)), 1, w ? .11 : .06, 6), m); h.add(l); }
      const n = w ? 4 : 11; for (let i = 0; i < n; i++) { const k = b + (u - b) * (i + .6) / n, y = H * (i + .6) / n; for (let q = 0; q < 4; q++) { const l = box(k * 2.1, .07, .07, i & 1 && !w ? white : m); l.position.set(q < 2 ? 0 : (q & 1 ? k : -k), y, q < 2 ? (q ? k : -k) : 0); if (q > 1) l.rotation.y = Math.PI / 2; h.add(l); } }
      if (w) { put(h, box(3.4, .15, 3.4, wood), 0, H, 0); for (const q of [-1, 1]) { put(h, box(3.4, .9, .06, wood), 0, H + .5, q * 1.65); put(h, box(.06, .9, 3.4, wood), q * 1.65, H + .5, 0); } put(h, new T.Mesh(new T.ConeGeometry(2.7, 1.3, 4).rotateY(.785), roof), 0, H + 3, 0); for (const [x, z] of [[1.5, 1.5], [1.5, -1.5], [-1.5, 1.5], [-1.5, -1.5]]) put(h, cyl(.07, .07, 2.4, wood, 6), x, H + 1.2, z); } else { put(h, new T.Mesh(new T.SphereGeometry(.22, 10, 8), new T.MeshBasicMaterial({ color: 0xff3a22 })), 0, H + .2, 0); put(h, new T.Mesh(new T.SphereGeometry(.9, 14, 8, 0, 6.3, 0, 1), white), .7, H * .7, 0).rotation.z = -1.5; at(box(1.6, 1.8, 1.3, metal), ox + 2.8, .9, 0); hit(ox + 2.8, 0, 1); }
      at(h, ox, 0, 0); hit(ox, 0, b + .2, H);
    } else if (s.kind === 'pier') {
      const h = new T.Group(); for (let i = 0; i < 16; i++) put(h, box(2.2, .09, .42, wood), 0, .7, i * .5); for (let i = 0; i < 5; i++) for (const x of [-1, 1]) put(h, cyl(.09, .09, 2.6, dark, 7), x, .1, i * 1.9); at(h, ox, 0, -3); for (let i = 0; i < 4; i++) hit(ox, -2.5 + i * 2, 1.1, 1.2); for (const [x, z] of [[ox - 2.4, -2], [ox - 2, -2.9]]) at(cyl(.3, .3, .85, x > ox - 2.2 ? red : green, 14), x, .42, z);
    } else if (s.kind === 'oasis') {
      for (let i = 0; i < 6; i++) { const a = i * 1.05, d = 6.8 + r() * 3, x = Math.cos(a) * d, z = Math.sin(a) * d, H = 4.5 + r() * 2, h = new T.Group(), c = new T.QuadraticBezierCurve3(new T.Vector3(0, -.3, 0), new T.Vector3(.1, H * .6, 0), new T.Vector3(.9, H, 0)); h.add(new T.Mesh(new T.TubeGeometry(c, 7, .16, 7), dark)); for (let k = 0; k < 9; k++) { const p = []; const L = 2.3; for (let q = 0; q < 6; q++) { const u0 = q / 6, u1 = (q + 1) / 6, f = u => [u * L, .55 * Math.sin(u * 2.2) - u * u * 1.25], w = u => .3 * Math.sin(Math.min(1, u * 1.15 + .12) * 3.0), A = f(u0), B = f(u1); p.push(A[0], A[1], -w(u0), A[0], A[1], w(u0), B[0], B[1], w(u1), A[0], A[1], -w(u0), B[0], B[1], w(u1), B[0], B[1], -w(u1)); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(p, 3)); q.computeVertexNormals(); const o = new T.Mesh(q, leaf); o.rotation.y = k * .7; put(h, o, .9, H, 0); } at(h, x, 0, z, r() * 6); hit(x, z, .3, 5); }
      at(new T.Mesh(new T.CylinderGeometry(1.1, 1.2, .8, 18, 1, true), stone), ox + 5, .3, 5);
    } else if (s.kind === 'wreck' || s.kind === 'truck') {
      const tr = s.kind === 'truck', m = tr ? green : rust, h = new T.Group(); put(h, box(2, 1.3, tr ? 1.7 : 3.6, m), 0, 1.1, tr ? 2.3 : 0); put(h, box(1.9, .9, tr ? 1.3 : 1.7, m), 0, 2.1, tr ? 2.1 : -.3); put(h, box(1.95, .55, tr ? .9 : 1.2, glass), 0, 2.15, tr ? 2.4 : -.3); if (tr) { put(h, box(2.3, .2, 4.4, dark), 0, 1, -1); const c = new T.Mesh(new T.CylinderGeometry(1.15, 1.15, 4.3, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), canvas); put(h, c, 0, 1.6, -1); }
      for (const z of tr ? [2.4, -.4, -2.2] : [1.2, -1.2]) for (const x of [-1, 1]) { const w = cyl(.5, .5, .35, dark, 14); w.rotation.z = Math.PI / 2; put(h, w, x, .45, z); } h.rotation.set(.12, 0, .2); at(h, ox + .6, tr ? -.75 : -.35, 0, .5); for (const z of [-1.8, 0, 1.8]) hit(ox + .6, z, 1.2, 3);
    } else if (s.kind === 'quarry') {
      for (let i = 0; i < 9; i++) { const q = .6 + r() * .9, x = ox + r() * 4, z = (r() - .5) * 8, o = box(q * 1.5, q, q, stone); at(o, x, q * .4, z, r() * 3); hit(x, z, q * .75, q); } const h = new T.Group(); put(h, box(.3, 5, .3, metal), 0, 2.5, 0); put(h, box(4.6, .3, .3, metal), -1.4, 5, 0); put(h, cyl(.02, .02, 2.4, dark, 4), -3.3, 3.8, 0); put(h, box(.7, .5, .5, stone), -3.3, 2.5, 0); at(h, ox + 5, 0, 0); hit(ox + 5, 0, .4, 5);
    }
    // tablica z nazwą
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const q = c.getContext('2d'); q.fillStyle = '#5d4027'; q.fillRect(0, 0, 512, 112); q.strokeStyle = '#f0e4c8'; q.lineWidth = 6; q.strokeRect(9, 9, 494, 94); q.fillStyle = '#f6efe0'; q.font = '800 54px "Saira Condensed","Arial Narrow",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s.name, 256, 60, 470); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const b = new T.Group(), pl = new T.Mesh(new T.BoxGeometry(2.4, .53, .07), [wood, wood, wood, wood, M(0xffffff, { map: tx }), M(0xffffff, { map: tx })]); put(b, pl, 0, 1.55, 0); for (const x of [-.95, .95]) put(b, cyl(.05, .05, 2.1, dark, 6), x, .75, 0); at(b, -1, 0, 6.8, r() < .5 ? .4 : -.4);
  }
}
