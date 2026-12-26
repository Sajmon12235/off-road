// Mosty, zawieszenie i wały napędowe: części z mosty.json, poruszane razem z kołami.
import * as T from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';
import { PARTS } from './physics.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Z = V(0, 0, 1), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TURN = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI), PIN = [-.022, -.049, .296];    // przegub wału przy moście, w układzie mostu
const HALF = .716, TALL = 1.5, RATIO = 3.7;                                                           // połowa belki z pliku, wydłużenie sprężyny, przełożenie mostu
const CASE = { explorer: [.5, .1], u469: [.37, -.02], defender: [.45, .34], niva: [.36, .05], j33p: [.5, .05] };                                // skrzynia rozdzielcza: wysokość nad ziemią, przesunięcie do przodu od środka rozstawu osi

// pogrubienie części z modelu: mosty z półosiami, wały i drążek
const SR = 1.85, SZ = 1.15, shaft = (P, i) => { P[i] *= SR; P[i + 1] *= SR; P[i + 2] *= SZ; };
const FAT = {
  most(P, i) { const x = Math.abs(P[i]), k = x > .585 ? 1.5 : x > .14 && Math.hypot(P[i + 1], P[i + 2]) < .03 ? 2.15 : 1.4; P[i + 1] *= k; P[i + 2] *= k; },
  wal: shaft, krzyzak_a: shaft, krzyzak_b: shaft,
  drazek(P, i) { P[i + 1] = -.11 + (P[i + 1] + .11) * 1.35; P[i + 2] = .103 + (P[i + 2] - .103) * 1.35; },
};
export async function loadAxles(muddy, tx) {
  const [J, map, mr, nm] = await Promise.all([fetch('mosty.json').then(r => { if (!r.ok) throw Error('mosty.json ' + r.status); return r.json(); }), tx('wal_color.webp', true), tx('wal_mr.webp'), tx('wal_normal.webp')]);
  const bin = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer, G = {}, N = J.palette.length;
  for (const h of J.parts) {
    const g = new T.BufferGeometry(), P = new Float32Array(h.verts * 3), M = new Float32Array(h.verts * 3), q = new Uint16Array(bin, h.pos, h.verts * 4), w = new Int8Array(bin, h.w, h.verts), ax = 'xyz'.indexOf(h.mv);
    for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = h.lo[k] + q[i * 4 + k] / 65535 * h.s; M[i * 3 + ax] = w[i] / 127; FAT[h.name]?.(P, i * 3); }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, h.nor, h.verts * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bin, h.uv, h.verts * 2), 2)); g.setIndex(new T.BufferAttribute(new Uint16Array(bin, h.idx, h.count), 1));
    g.morphAttributes.position = [new T.BufferAttribute(M, 3)]; g.morphTargetsRelative = true; G[h.name] = g;
  }
  const c = new T.Color(), strip = (pal, f, srgb) => { const a = new Uint8Array(N * 4).fill(255); pal.forEach((p, i) => a.set(f(p), i * 4)); const t = new T.DataTexture(a, N, 1); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  const paint = pal => { const s = strip(pal, p => [0, p[4] * 255, p[3] * 255]); return muddy(new T.MeshStandardMaterial({ map: strip(pal, p => { c.setRGB(p[0], p[1], p[2]).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, true), roughnessMap: s, metalnessMap: s, roughness: 1, metalness: 1, side: T.DoubleSide })); };
  const red = paint(J.palette), plain = paint(J.palette.map((p, i) => i === 3 ? [.05, .05, .055, .4, .5] : p)), steel = muddy(new T.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, normalMap: nm, normalScale: new T.Vector2(1, -1), roughness: 1, metalness: 1, side: T.DoubleSide }));
  const mesh = (g, m) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; return o; };
  // własne drobiazgi: piasta z tarczą i zaciskiem oraz skrzynia rozdzielcza
  const dye = (g, i) => { g = g.index ? g.toNonIndexed() : g; const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (i + .5) / N, .5); return g; }, box = (w, h, d, x, y, z, i) => dye(new T.BoxGeometry(w, h, d).translate(x, y, z), i), rod = (r, l, ax, x, y, z, i, n = 20) => { const g = new T.CylinderGeometry(r, r, l, n); ax === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2); return dye(g.translate(x, y, z), i); };
  const hubG = mergeGeometries([rod(.058, .1, 'x', 0, 0, 0, 5), rod(.15, .022, 'x', 0, 0, 0, 1, 36), rod(.085, .036, 'x', 0, 0, 0, 6, 24), box(.07, .08, .13, .002, .11, .072, 6), box(.05, .27, .06, .045, 0, 0, 6), rod(.024, .075, 'x', .03, .12, 0, 1), rod(.024, .075, 'x', .03, -.11, 0, 1)]);   // zwrotnica ze sworzniami obu wahaczy
  const steerG = mergeGeometries([box(.032, .03, .17, .045, -.112, .075, 6), rod(.02, .05, 'z', .045, -.11, .148, 1)]);                    // ramię zwrotnicy, do którego dochodzi drążek
  // mocowanie do ramy w osi wewnętrznych sworzni wahacza (x = 0): kielich amortyzatora i gniazda wahaczy; +X do środka auta
  const towerG = mergeGeometries([box(.045, .36, .03, .004, .29, -.108, 6), box(.045, .36, .03, .004, .29, .108, 6), box(.1, .03, .246, 0, .462, 0, 6), box(.05, .07, .66, .045, .34, 0, 6), box(.05, .05, .05, .045, .29, -.09, 6), box(.05, .05, .05, .045, .29, .09, 6)]);
  const mountG = mergeGeometries([-1, 1].flatMap(s => [box(.05, .37, .022, .012, .045, s * .11, 6), rod(.017, .05, 'z', 0, .027, s * .086, 1), rod(.02, .05, 'z', 0, -.108, s * .086, 1)]));
  const seatG = mergeGeometries([box(.085, .05, .1, 0, .055, 0, 6), box(.012, .07, .05, -.032, .085, 0, 6), box(.012, .07, .05, .032, .085, 0, 6), rod(.011, .085, 'x', 0, .098, 0, 1)]);    // ucho amortyzatora przyspawane do mostu
  const crossG = dye(new T.BoxGeometry(1, .05, .06), 6);
  const caseG = mergeGeometries([box(.2, .2, .17, 0, .005, 0, 6), box(.14, .26, .1, 0, .03, 0, 6), rod(.062, .26, 'z', 0, 0, 0, 0), rod(.085, .19, 'z', 0, .02, 0, 0, 24), box(.44, .035, .06, 0, .13, 0, 6)]);

  const group = new T.Group(), hubs = [], coils = [], arms = [], towers = [], mounts = [], seats = [], cross = [0, 1].map(() => mesh(crossG, plain)); group.add(...cross);
  for (let i = 0; i < 4; i++) {                     // L, P przód, potem tył
    const sg = i & 1 ? -1 : 1, hub = mesh(hubG, plain), coil = mesh(G.sprezyna, plain), arm = mesh(G.wahacz, red); hub.scale.x = -sg; coil.scale.set(1.25 * sg, TALL, 1.25); arm.scale.x = sg; hub.rotation.order = 'YXZ'; if (i < 2) hub.add(mesh(steerG, plain));
    const tower = mesh(towerG, plain), mount = mesh(mountG, plain), seat = mesh(seatG, plain); tower.scale.x = mount.scale.x = -sg; towers.push(tower); mounts.push(mount); seats.push(seat); group.add(tower, mount);
    hubs.push(hub); coils.push(coil); arms.push(arm); group.add(hub, coil, arm);
  }
  const box4 = mesh(caseG, plain), brace = mesh(G.rozporka, plain), link = mesh(G.drazek, plain); box4.scale.setScalar(1.2); group.add(box4, brace);
  const axles = [0, 1].map(k => {                   // 0 przód (wałkiem do tyłu), 1 tył
    const g = new T.Group(), beam = mesh(G.most, plain); if (!k) { beam.quaternion.copy(TURN); g.add(link); } g.add(beam);
    const a = mesh(G.krzyzak_a, steel), m = mesh(G.wal, steel), b = mesh(G.krzyzak_b, steel); g.add(seats[k * 2], seats[k * 2 + 1]); group.add(g, a, m, b); return { g, beam, a, m, b, phi: k * .6 };
  });

  const A = V(), B = V(), D = V(), qr = new T.Quaternion(), qd = new T.Quaternion(), base = new T.Quaternion(); let drop = 0, mid = CASE.explorer;
  return {
    group, mats: [red, plain, steel],
    // które części widać i z czego są
    fit(car, id) { const t = car.s.tune2; drop = PARTS.lift[t.lift][1]; mid = CASE[id] || CASE.explorer; for (let i = 0; i < 4; i++) { arms[i].visible = mounts[i].visible = !!t.susp; towers[i].visible = seats[i].visible = cross[i >> 1].visible = !!t.susp || id !== 'u469'; coils[i].visible = !!t.susp || id !== 'u469'; coils[i].material = t.susp ? red : plain; } brace.visible = !!t.susp; },
    tick(car, y, dt, bay) {                         // y: wysokość środka każdego koła względem środka ciężkości
      const W = car.wheels, R = car.s.REST, top = R + drop;
      for (let i = 0; i < 4; i++) { const w = W[i], sg = Math.sign(w.x), h = hubs[i]; h.position.set(w.x - sg * .065, y[i], w.z); h.rotation.y = i < 2 && !bay ? car.steer : 0; }
      const zc = (W[0].z + W[2].z) / 2 + mid[1], yc = mid[0] - car.s.COM.y; box4.position.set(PIN[0], yc, zc);
      axles.forEach((x, k) => {
        const l = W[k * 2], r = W[k * 2 + 1], yl = y[k * 2], yr = y[k * 2 + 1], L = l.x - .045, tilt = Math.atan2(yl - yr, l.x - r.x), cy = (yl + yr) / 2, dir = k ? 1 : -1;
        x.g.position.set(0, cy, l.z); x.g.rotation.z = tilt; x.g.updateMatrix(); x.beam.morphTargetInfluences[0] = L / Math.cos(tilt) - HALF;
        if (!k) { link.position.set(bay ? 0 : Math.sin(car.steer) * .148, 0, .045); link.morphTargetInfluences[0] = L - .065 - .515; }
        for (const i of [k * 2, k * 2 + 1]) {
          const sg = i & 1 ? -1 : 1, IN = L - .265, cx = sg * IN, yb = cy + cx * Math.tan(tilt); coils[i].position.set(cx, top, l.z);   // IN: sworznie wahacza przy ramie
          seats[i].position.set(cx, 0, 0); towers[i].position.set(cx, top, l.z); mounts[i].position.set(cx, R, l.z); mounts[i].scale.y = 1; coils[i].morphTargetInfluences[0] = (yb - top) / TALL;
          arms[i].position.set(sg * (L - .02), R, l.z); arms[i].morphTargetInfluences[0] = y[i] - R;
        }
        cross[k].position.set(0, top + .34, l.z + dir * .27); cross[k].scale.x = 2 * (L - .29);
        if (!k) { brace.position.set(0, top + .455 - .3, l.z + .02); brace.morphTargetInfluences[0] = L - .265 - .45; }
        // wał: przegub przy skrzyni A, przegub przy moście B; oś +Z części biegnie od skrzyni do mostu
        A.set(PIN[0], yc, zc - dir * .27); B.set(PIN[0], PIN[1], PIN[2] * dir).applyMatrix4(x.g.matrix); D.copy(B).sub(A); const len = D.length(); D.divideScalar(len);
        if (!bay) x.phi = (x.phi + clamp((l.om + r.om) / 2 * dt * RATIO, -.55, .55)) % 6.28318; qr.setFromAxisAngle(Z, x.phi * -dir);
        if (k) base.copy(TURN); else base.identity(); x.a.position.copy(A); x.a.quaternion.copy(base).multiply(qr);
        qd.copy(base).invert(); D.applyQuaternion(qd); qd.setFromUnitVectors(Z, D); x.m.position.copy(A); x.m.quaternion.copy(base).multiply(qd).multiply(qr); x.m.morphTargetInfluences[0] = len - J.len * SZ;
        x.b.position.copy(B); x.b.quaternion.copy(x.g.quaternion).multiply(base).multiply(qr);
      });
    },
  };
}
