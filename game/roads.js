// Asfalt z pasami, słupki, drogowskazy przy zjazdach i zapory na końcach trasy.
import * as T from 'three';
import { HALF, rng } from './terrain.js';

const SIDE = -1;                             // znaki stoją po prawej stronie jadącego
export function buildRoads(t, sites, scene, solid) {
  const A = t.asphalt, n = A.length, W = 3.6, X = 6, pos = [], uv = [], ix = [], side = [];
  for (let i = 0; i < n; i++) { const a = A[Math.max(0, i - 1)], b = A[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); side.push([(b.z - a.z) / l, -(b.x - a.x) / l]); }
  let s = 0; for (let i = 0; i < n; i++) {
    if (i) s += Math.hypot(A[i].x - A[i - 1].x, A[i].z - A[i - 1].z); const [sx, sz] = side[i];
    for (let q = 0; q <= X; q++) { const u = q / X * 2 - 1, x = A[i].x + sx * u * W, z = A[i].z + sz * u * W; pos.push(x, t.height(x, z) + .045 + (1 - u * u) * .035, z); uv.push(q / X, s / 12); if (i && q) { const k = i * (X + 1) + q; ix.push(k - X - 2, k - 1, k - X - 1, k - X - 1, k - 1, k); } }
  }
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; { const g = c.getContext('2d'), r = rng(9); g.fillStyle = '#46484a'; g.fillRect(0, 0, 256, 512); for (let i = 0; i < 9000; i++) { const v = 45 + r() * 75 | 0; g.fillStyle = `rgba(${v},${v},${v + 2},.5)`; g.fillRect(r() * 256, r() * 512, 1.6, 1.6); } for (const x of [70, 186]) { const q = g.createLinearGradient(x - 26, 0, x + 26, 0); q.addColorStop(0, 'rgba(20,20,20,0)'); q.addColorStop(.5, 'rgba(20,20,20,.28)'); q.addColorStop(1, 'rgba(20,20,20,0)'); g.fillStyle = q; g.fillRect(x - 26, 0, 52, 512); } g.strokeStyle = 'rgba(22,22,22,.7)'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { let x = 20 + r() * 216, y = r() * 400; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += (r() - .5) * 26, y += 6 + r() * 12); g.stroke(); } g.fillStyle = 'rgba(232,228,214,.92)'; g.fillRect(9, 0, 5, 512); g.fillRect(242, 0, 5, 512); g.fillRect(125.5, 0, 5, 200); }
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.ClampToEdgeWrapping; tx.wrapT = T.RepeatWrapping; tx.anisotropy = 8;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); if (g.attributes.normal.getY(20) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: tx, roughness: .88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; scene.add(m);

  // słupki co 36 m, z odblaskiem
  const M = (col, o) => new T.MeshStandardMaterial({ color: col, roughness: .8, ...o }), P = []; for (let i = 12; i < n; i += 24) for (const q of [-1, 1]) { const x = A[i].x + side[i][0] * q * 4.6, z = A[i].z + side[i][1] * q * 4.6; if (Math.abs(x) < HALF - 20 && !t.exits.some(e => Math.hypot(e.x - x, e.z - z) < 9) && t.ways.every(w => w.kind === 'asphalt' || !w.pts.some(p => Math.hypot(p.x - x, p.z - z) < 4))) P.push([x, z]); }
  const post = new T.InstancedMesh(new T.BoxGeometry(.13, 1, .08), M(0xeeeae0), P.length), band = new T.InstancedMesh(new T.BoxGeometry(.135, .16, .085), M(0xd8432b, { emissive: 0x5a1408 }), P.length), mt = new T.Matrix4(); P.forEach(([x, z], i) => { const y = t.height(x, z); post.setMatrixAt(i, mt.makeTranslation(x, y + .45, z)); band.setMatrixAt(i, mt.makeTranslation(x, y + .78, z)); }); post.computeBoundingSphere(); band.computeBoundingSphere(); post.castShadow = true; scene.add(post, band);

  const signs = roadSigns(t, sites, scene, solid);
  // zapory na końcach
  for (const sg of [-1, 1]) { let b = 0, d = 1e9; A.forEach((p, i) => { const q = Math.abs(p.x - sg * (HALF - 24)); if (q < d) { d = q; b = i; } }); for (let q = -1; q <= 1; q++) { const x = A[b].x + side[b][0] * q * 2.5, z = A[b].z + side[b][1] * q * 2.5, y = t.height(x, z), gr = new T.Group(); for (let i = 0; i < 6; i++) { const o = new T.Mesh(new T.BoxGeometry(.4, .3, .1), M(i & 1 ? 0xf2efe6 : 0xc23a22)); o.position.set(-1 + i * .4, 1, 0); o.castShadow = true; gr.add(o); } for (const e of [-.9, .9]) { const l = new T.Mesh(new T.BoxGeometry(.08, 1.1, .5), M(0x55585a)); l.position.set(e, .55, 0); gr.add(l); } gr.position.set(x, y, z); gr.rotation.y = Math.atan2(side[b][0], side[b][1]) - Math.PI / 2; scene.add(gr); solid(x, z, 1.1, y + 1.5); } }
  return signs;
}
// drogowskazy: zjazdy blisko siebie dzielą jeden słup; extra: [id, x, z] dla zjazdów do nowych miejsc
export function roadSigns(t, sites, scene, solid, extra) {
  const A = t.asphalt, n = A.length, side = A.map((_, i) => { const a = A[Math.max(0, i - 1)], b = A[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return [(b.z - a.z) / l, -(b.x - a.x) / l]; }), M = (col, o) => new T.MeshStandardMaterial({ color: col, roughness: .8, ...o });
  const out = [], groups = []; for (const e of extra ? extra.map(([id, x, z]) => ({ id, x, z })) : t.exits) { const q = groups.find(o => Math.hypot(o.x - e.x, o.z - e.z) < 24); q ? q.ids.push(e.id) : groups.push({ x: e.x, z: e.z, ids: [e.id] }); }
  for (const o of groups) {
    let b = 0, d = 1e9; A.forEach((p, i) => { const q = Math.hypot(p.x - o.x, p.z - o.z); if (q < d) { d = q; b = i; } }); const [sx, sz] = side[b], fx = -sz, fz = sx, H = Math.ceil(o.ids.length) * 88 + 20;
    for (const dir of [1, -1]) {   // po tablicy z obu stron jazdy
      const k = document.createElement('canvas'); k.width = 640; k.height = H; const q = k.getContext('2d'); q.fillStyle = '#1f5b3a'; q.fillRect(0, 0, 640, H); q.strokeStyle = '#f4f1e6'; q.lineWidth = 7; q.strokeRect(9, 9, 622, H - 18); q.textBaseline = 'middle'; q.font = '800 54px "Saira Condensed","Arial Narrow",sans-serif'; q.fillStyle = '#f7f4ea';
      o.ids.forEach((id, i) => { const e = sites[id], right = ((e.x - o.x) * -fz + (e.z - o.z) * fx) * dir > 0, y = 54 + i * 88, km = Math.hypot(e.x - o.x, e.z - o.z); q.textAlign = right ? 'right' : 'left'; q.fillText(`${e.name}  ${km < 950 ? Math.max(1, Math.round(km / 50)) * 50 + ' m' : (km / 1000).toFixed(1) + ' km'}`, right ? 545 : 95, y, 460); const ax = right ? 590 : 50, s = right ? 1 : -1; q.beginPath(); q.moveTo(ax + 22 * s, y); q.lineTo(ax - 8 * s, y - 24); q.lineTo(ax - 8 * s, y - 8); q.lineTo(ax - 28 * s, y - 8); q.lineTo(ax - 28 * s, y + 8); q.lineTo(ax - 8 * s, y + 8); q.lineTo(ax - 8 * s, y + 24); q.closePath(); q.fill(); });
      const tt = new T.CanvasTexture(k); tt.colorSpace = T.SRGBColorSpace; tt.anisotropy = 4; const i2 = Math.max(0, Math.min(n - 1, b - dir * (extra ? 24 : 12))), [qx, qz] = side[i2], ox = A[i2].x + qx * SIDE * dir * 7.2, oz = A[i2].z + qz * SIDE * dir * 7.2, y = t.height(ox, oz), h = H / 640 * 4.6;
      const gr = new T.Group(), pl = new T.Mesh(new T.PlaneGeometry(4.6, h), new T.MeshStandardMaterial({ map: tt, roughness: .6 })), bk = new T.Mesh(new T.BoxGeometry(4.64, h + .04, .05), M(0x8c9296, { metalness: .5 })); pl.position.set(0, 1.6 + h / 2, .031); bk.position.set(0, 1.6 + h / 2, 0); gr.add(pl, bk); for (const x of [-1.6, 1.6]) { const l = new T.Mesh(new T.CylinderGeometry(.05, .05, 1.8 + h, 8), M(0x8c9296, { metalness: .5 })); l.position.set(x, (1.8 + h) / 2 - .2, -.06); l.castShadow = true; gr.add(l); }
      bk.castShadow = true; gr.position.set(ox, y, oz); const tgx = A[Math.max(0, Math.min(n - 1, i2 + dir * 4))], ang = Math.atan2(tgx.x - A[i2].x, tgx.z - A[i2].z); gr.rotation.y = ang + Math.PI; scene.add(gr); solid(ox, oz, .5, y + 3); out.push({ gr, x: ox, z: oz, i: i2, dir });
    }
  }
  return out;
}
// drogowskaz stojący na środku drogi polnej przy skrzyżowaniu: przestawiony wzdłuż asfaltu na pobocze (po ułożeniu reszty świata)
export function clearSigns(t, list, plants) {
  const A = t.asphalt, dirt = t.ways.filter(w => w.kind !== 'asphalt'), on = (x, z) => dirt.some(w => w.pts.some(p => Math.hypot(p.x - x, p.z - z) < 4.6)); let n = 0;
  for (const s of list) { if (!on(s.x, s.z)) continue; for (let k = 2; k < 30; k++) { const i = s.i - s.dir * k, a = A[i - 1], b = A[i + 1]; if (!a || !b) break; const l = Math.hypot(b.x - a.x, b.z - a.z), x = A[i].x + (b.z - a.z) / l * SIDE * s.dir * 7.2, z = A[i].z - (b.x - a.x) / l * SIDE * s.dir * 7.2; if (on(x, z) || !plants.free(x, z, 2)) continue; plants.obst(s.x, s.z, o => { if (o.x === s.x && o.z === s.z) o.r = -9; }); s.gr.position.set(x, t.height(x, z), z); s.gr.rotation.y = Math.atan2((b.x - a.x) * s.dir, (b.z - a.z) * s.dir) + Math.PI; plants.solid(x, z, .5, t.height(x, z) + 3); n++; break; } }
  return n;
}
