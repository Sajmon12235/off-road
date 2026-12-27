import * as T from 'three';
import { Terrain, SURFACES, SURF, HALF, WATER, clamp, lerp, rng } from './terrain.js';
import { loadAxles } from './axles.js';
import { Car, CARS, PARTS, STOCK, fixTune, rating, rot, tuned } from './physics.js';
import { skyAt, NIGHT, detailTexture, buildPatch, buildTerrain, buildPlants, buildGrass, buildWater, buildSky, see, CLOUD } from './world.js';
import { dust, tracks, LEAF as LISC, SPARK, SMOKE, MIST, PUFF } from './effects.js';
import { Sound, warm } from './sound.js';
import { buildRoom, loadParts } from './garage.js';
import { TOWS, Towed } from './trailer.js';
import { buildRope, buildTowed } from './trailermesh.js';
import { MISSIONS, buildLoot, buildSites, placeSites, scatter } from './missions.js';
import { buildRoads, clearSigns, roadSigns } from './roads.js';
import { loadRocks } from './rockmesh.js';
import { buildProps, loadProps } from './props.js';
import { NEW_SITES, sculpt, objects, details } from './places.js';
import { buildPlaces, signs } from './placesmesh.js';
import { Lobby, store } from './lobby.js';

const $ = i => document.getElementById(i);
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window; if (touch) document.body.classList.add('touch');
const canvas = $('c'), R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping;
let dpr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
const QUAL = {
  low:  { name: 'Niska',   dpr: .7,  shadow: 0,    grass: .15, view: 330, dust: .4, parts: 200, dig: [96, .1875] },
  mid:  { name: 'Średnia', dpr: 1.2, shadow: 1024, grass: .5,  view: 560, dust: .65, parts: 400, dig: [136, .125] },
  high: { name: 'Wysoka',  dpr: 2,   shadow: 2048, grass: 1,   view: 900, dust: 1, parts: 700, dig: [184, .125] },
};
const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 1, .15, 1100), wait = () => new Promise(r => setTimeout(r));
const load = (t) => { $('go').textContent = t; return wait(); };

// ---------- wczytanie auta ----------
async function bytes(u, cb) { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); if (!r.body) return r.arrayBuffer(); const d = r.body.getReader(), P = []; let n = 0; for (;;) { const { done, value } = await d.read(); if (done) break; P.push(value); n += value.length; cb(n); } const o = new Uint8Array(n); n = 0; for (const p of P) { o.set(p, n); n += p.length; } return o.buffer; }
const dirt = { value: 0 };
// wygląd aut: pliki, tekstury, światła, kamera na masce (względem środka ciężkości)
const LOOK = {
  explorer: { file: 'car.json', body: 'car', wheel: 'car', lamp: [.55, .22, 2.0], tail: [.5, -2.5], eye: [0, .98, .95] },
  u469: { file: 'u469.json', body: 'u469', wheel: 'u469w', light: 1.7, lamp: [.55, .3, 1.8], tail: [.35, -2.1], eye: [0, .95, .75] },
  defender: { file: 'defender.json', lamp: [.58, .27, 1.8], tail: [.35, -2.3], eye: [0, .95, .65] },
  niva: { file: 'niva.json', lamp: [.55, .2, 1.76], tail: [.4, -2.0], eye: [0, .82, .55] },
  j33p: { file: 'j33p.json', lamp: [.62, .32, 2.05], tail: [.5, -2.4], eye: [0, .95, .75] },
};
const tx = (u, srgb) => new T.TextureLoader().loadAsync(u).then(t => { t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; });
const rocksReady = loadRocks(tx); rocksReady.catch(() => {}); const propsReady = loadProps(tx); propsReady.catch(() => {});
async function skin(n, light = 1) {
  const [map, mr, nm] = await Promise.all([tx(n + '_color.webp', true), tx(n + '_mr.webp'), tx(n + '_normal.webp')]);
  const mat = muddy(new T.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, metalness: 1, roughness: 1, normalMap: nm, normalScale: new T.Vector2(1, -1), alphaTest: .4, side: T.DoubleSide }));
  mat.color.setScalar(light); return mat;
}
// brud: powtarzalna bez szwu tekstura z szumem. R: duże plamy, G: drobna faktura, B: krople i zacieki
const splat = (() => {
  const S = 512, a = new Uint8Array(S * S * 4), r = rng(77), dots = new Float32Array(S * S), grid = {};
  const val = (x, y, p, k) => { const g = grid[k] ||= Float32Array.from({ length: p * p }, () => r()), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = (a, b) => g[(b % p) * p + a % p]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
  const fbm = (x, y, p, o, k) => { let s = 0, w = .5, n = 0; for (let i = 0; i < o; i++) { s += w * val(x / S * p, y / S * p, p, k + i); n += w; w *= .52; p *= 2; } return s / n; };
  for (let n = 0; n < 3200; n++) { const x = r() * S, y = r() * S, q = .8 + r() ** 5 * 4.6, l = r() < .25 ? 1 + r() * 2.5 : 1, e = Math.ceil(q * l + 1), h = .55 + r() * .45; for (let j = -e; j <= e; j++) for (let i = -Math.ceil(q) - 1; i <= q + 1; i++) { const d = Math.hypot(i / q, j / (q * l)); if (d < 1) { const k = ((y + j + S | 0) % S) * S + (x + i + S | 0) % S; dots[k] = Math.max(dots[k], h * Math.min(1, (1 - d) * 2.5)); } } }
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) { a[k * 4] = 255 * clamp((fbm(x, y, 5, 5, 'a') - .5) * 1.9 + .5); a[k * 4 + 1] = 255 * clamp((fbm(x, y, 24, 4, 'b') - .5) * 1.8 + .5); a[k * 4 + 2] = 255 * dots[k]; a[k * 4 + 3] = 255; }
  const t = new T.DataTexture(a, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return { value: t };
})(), axleZ = { value: new T.Vector2(1.2, -1.2) };
// flat: ugięta opona koła i, [promień, ugięcie, normalna gruntu]: dół się spłaszcza, a boki wybrzuszają
const FLAT = [0, 1, 2, 3].map(() => ({ r: { value: new T.Vector2(.4, 0) }, n: { value: new T.Vector3(0, 1, 0) } })), SQUASH = `
{mat3 wm=mat3(modelMatrix);vec3 q=wm*transformed;float lim=uFl.x-uFl.y,h=-dot(q,uFn),ax=length(q-uFn*dot(q,uFn));float k=smoothstep(lim-uFl.x*.42,lim,h);
vec3 sd=normalize(wm[0]);q+=sd*sign(dot(q,sd))*k*uFl.y*.75*smoothstep(.04,.1,abs(dot(q,sd)));if(h>lim)q+=uFn*(h-lim);transformed=inverse(wm)*q;}`;
function soft(mat, i) { const m = muddy(mat.clone(), FLAT[i]); return m; }
function muddy(mat, flat) {
  mat.onBeforeCompile = s => { s.uniforms.uM = dirt; s.uniforms.uSp = splat; s.uniforms.uAx = axleZ; if (flat) { s.uniforms.uFl = flat.r; s.uniforms.uFn = flat.n; } s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;' + (flat ? 'uniform vec2 uFl;uniform vec3 uFn;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vON=normal;' + (flat ? SQUASH : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vON;uniform float uM;uniform sampler2D uSp;uniform vec2 uAx;float mudK;').replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 w=pow(abs(vON)+.001,vec3(3.));w/=w.x+w.y+w.z;vec3 p=vO*.62;
  vec3 n=texture2D(uSp,p.zy+vec2(vO.x>0.?.37:0.,0.)).rgb*w.x+texture2D(uSp,p.xz+.21).rgb*w.y+texture2D(uSp,p.xy+.53).rgb*w.z;
  // najwięcej brudu na dole i za kołami, skąd leci spod opon
  vec2 d=(vO.z-uAx+vec2(.28))/vec2(.62);float sp=(exp(-d.x*d.x)+exp(-d.y*d.y))*.32;
  float e=uM*1.75-vO.y*.95-.42+sp*smoothstep(0.,.3,uM)+(n.r-.5)*1.25+(n.g-.5)*.35;
  float film=smoothstep(-.15,.7,e),drop=smoothstep(.3,.6,n.b*clamp(e+.95,0.,1.)*(.55+n.g*.9));
  mudK=max(film*(.72+.28*n.g),drop*.92)*smoothstep(0.,.08,uM);
  vec3 c=mix(vec3(.2,.145,.092),vec3(.085,.056,.033),clamp(film*.75+(n.g-.5)*.9+drop*.65,0.,1.));
  diffuseColor.rgb=mix(diffuseColor.rgb,c,mudK*.94); }`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-mudK;roughnessFactor=mix(roughnessFactor,.9,mudK);'); };
  mat.customProgramCacheKey = () => flat ? 'brud-opona' : 'brud'; return mat;
}
// materiały opisane w pliku auta: tekstury, szyby i paleta jednolitych kolorów
async function fromFile(d) {
  if (d.glass) return new T.MeshPhysicalMaterial({ color: new T.Color(...d.rgb), roughness: .05, metalness: 0, transparent: true, opacity: d.opacity, side: T.DoubleSide });
  if (d.palette) {
    const strip = (f, srgb) => { const a = new Uint8Array(128).fill(255); d.palette.forEach((p, i) => a.set(f(p), i * 4)); const t = new T.DataTexture(a, 32, 1); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; }, c = new T.Color(), mr = strip(p => [0, p[4] * 255, p[3] * 255]);
    return muddy(new T.MeshStandardMaterial({ map: strip(p => { c.setRGB(p[0], p[1], p[2]).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; }, true), roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1, side: T.DoubleSide }));
  }
  const [map, mr, nm] = await Promise.all([tx(d.color, true), d.mr ? tx(d.mr) : null, d.normal ? tx(d.normal) : null]);
  return muddy(new T.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, metalness: d.metal, roughness: d.rough, normalMap: nm, normalScale: new T.Vector2(1, -1), alphaTest: .4, side: T.DoubleSide }));
}
async function loadCar(id, cb = () => {}) {
  const L = LOOK[id], COM = CARS[id].COM, two = L.wheel !== L.body;
  const [file, mat, wmat] = await Promise.all([bytes(L.file, cb), L.body ? skin(L.body, L.light) : null, two ? skin(L.wheel, L.light) : null]);
  const J = JSON.parse(new TextDecoder().decode(file)), meta = J.parts, bin = Uint8Array.from(atob(J.bin), c => c.charCodeAt(0)).buffer;
  const own = J.mats ? await Promise.all(J.mats.map(fromFile)) : null;
  const glass = new T.MeshPhysicalMaterial({ color: 0x10181a, roughness: .05, metalness: 0, transparent: true, opacity: .55, side: T.DoubleSide }), root = new T.Group(), wheels = [0, 1, 2, 3].map(() => { const g = new T.Group(); g.rotation.order = 'YXZ'; root.add(g); return g; });
  for (const h of meta) {
    const g = new T.BufferGeometry(), P = new Float32Array(h.verts * 3), U = new Float32Array(h.verts * 2), q = new Uint16Array(bin, h.pos, h.verts * 4), u = h.uvf ? null : new Uint16Array(bin, h.uv, h.verts * 2); if (h.uvf) U.set(new Float32Array(bin, h.uv, h.verts * 2));
    for (let i = 0; i < h.verts; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = h.lo[k] + q[i * 4 + k] / 65535 * h.s; if (u) { U[i * 2] = h.ulo[0] + u[i * 2] / 65535 * h.us; U[i * 2 + 1] = h.ulo[1] + u[i * 2 + 1] / 65535 * h.us; } }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(bin, h.nor, h.verts * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(h.big ? new Uint32Array(bin, h.idx, h.count) : new Uint16Array(bin, h.idx, h.count), 1));
    const m = new T.Mesh(g, own ? own[h.mat] : h.name === 'glass' ? glass : two && /^(w|spare)/.test(h.name) ? wmat : mat); m.castShadow = !m.material.transparent; m.receiveShadow = true; m.userData.axle = h.name === 'axle';
    if (h.name[0] === 'w') wheels[['wFL', 'wFR', 'wRL', 'wRR'].indexOf(h.name)].add(m); else { m.position.set(-COM.x, -COM.y, -COM.z); root.add(m); }
  }
  const mats = own || [mat, wmat, glass].filter(Boolean), more = []; wheels.forEach((w, i) => { const c = new Map(); for (const o of w.children) { if (o.material.transparent) continue; if (!c.has(o.material)) { c.set(o.material, soft(o.material, i)); more.push(c.get(o.material)); } o.material = c.get(o.material); } });
  return { id, root, wheels, mats: [...mats, ...more] };
}

// ---------- start ----------
async function init(saved) {
  await load('Rzeźbienie terenu'); const ter = new Terrain().build(), det = detailTexture(); await load('Sadzenie lasu');
  const sites = placeSites(ter), rockTex = await rocksReady, plants = buildPlants(ter, scene, sites, rockTex, R), grass = buildGrass(ter, scene, 5200), water = buildWater(scene, det), sky = buildSky(scene, R); CLOUD.uCd.value = det; await document.fonts?.load('800 54px "Saira Condensed"', 'Żółw').catch(() => {}); buildSites(sites, ter, scene, plants.solid); const guide = buildRoads(ter, sites, scene, plants.solid); const props = buildProps(ter, sites, scene, plants, await propsReady);
  // świat 4.0: nowe miejsca dokładane na końcu, stare zostają tam, gdzie były
  let breaks; plants.finish(() => {
    const S = sculpt(ter), O = objects(ter), P = Object.values(sites); for (const [id, name, x, z, kind] of NEW_SITES) sites[id] = { id, name, kind, x, z, y: ter.height(x, z) };
    const zone = (x, z) => S.road(x, z) < 5 || Math.abs(S.dh(x, z)) > .35 || Math.abs(x + 10) < 52 && Math.abs(z + 190) < 26 || Math.hypot(x + 262, z - 172) < 19;
    // głaz zostaje, chyba że leży na nowej drodze, na przejeździe toru, w ruinach albo na świeżej skarpie
    const stone = o => S.road(o.x, o.z) < 3.4 + o.R * .8 || Math.hypot(o.x + 262, o.z - 172) < 19 || Math.abs(o.x + 10) < 54 && Math.min(Math.abs(o.z + 178), Math.abs(o.z + 202)) < 4.4 + o.R * .6 || Math.abs(S.dh(o.x, o.z)) > .4 && ter.normal(o.x, o.z, {}).y < .8;
    return { dh: S.dh, gone: zone, stone, add() {
      for (const o of O.ride) plants.rocks.shape(o); for (const o of O.rocks) plants.boulder(...o); for (const o of O.solid) plants.solid(...o);
      const D = details(ter, sites, (x, z, m) => plants.free(x, z, m) && !props.some(o => Math.hypot(o.x - x, o.z - z) < 3 + m)); for (const o of [...D.logs, ...D.stumps]) plants.rocks.shape(o);
      breaks = buildPlaces(ter, O, D, scene, plants, sites, rockTex); signs(sites, ter, scene, plants); guide.push(...roadSigns(ter, sites, scene, plants.solid, [['tor', -62, -83], ['wawoz', 101, -46]])); clearSigns(ter, guide, plants);
    } };
  });
  scene.add(buildTerrain(ter, det)); const ground = scene.children.at(-1), patch = buildPatch(ter, det); scene.add(patch.mesh);
  const wish = store.json('bezdroza-opcje').car, first = CARS[wish] ? wish : 'explorer';
  const rig = new T.Group(), models = {}, model = { root: rig, wheels: [], mats: [], id: null }; scene.add(rig);
  models[first] = loadCar(first, n => { $('go').textContent = `Auto ${(n / 1e6).toFixed(1)} MB`.replace('.', ','); }); const [firstModel, under] = await Promise.all([models[first], loadAxles(muddy, tx)]); rig.add(under.group); await load('Rozgrzewanie silnika');
  const car = new Car(ter, first), road = ter.road, M = road.length; car.rocks = plants.rocks;
  // to, co da się holować: stoi w świecie, a zaczepione jedzie za autem
  const tows = TOWS.map(s => { const o = new Towed(ter, plants.rocks, s); o.look = buildTowed(s.id); scene.add(o.look.g); return o; }), line = buildRope(); scene.add(line.m);
  car.obst = (x, z, fn) => { plants.obst.call(plants, x, z, fn); for (const o of tows) if (o !== car.tow && Math.abs(o.x - x) + Math.abs(o.z - z) < 12) for (const e of o.s.rope ? [-1.2, 0, 1.2] : [-.8, .5]) fn({ x: o.x + Math.sin(o.yaw) * e, z: o.z + Math.cos(o.yaw) * e, r: .75, top: o.y + 1.3 }); };
  const parts = dust(scene, 700, (x, z) => plants.top(x, z, car.p.y), det), trk = tracks(scene, ter, patch.uniforms), snd = new Sound();
  const lamp = new T.SpotLight(0xfff0d0, 0, 120, .62, .6, 1.3), tail = new T.PointLight(0xff2a12, 0, 7, 1.6); lamp.target.position.set(0, -1.2, 16); model.root.add(lamp, lamp.target, tail);
  const glow = [.55, -.55].map(x => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,248,225,1)'); q.addColorStop(.25, 'rgba(255,235,190,.55)'); q.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(.8); s.userData.side = Math.sign(x); s.visible = false; model.root.add(s); return s; });

  // plama cienia pod autem, gdy prawdziwe cienie są wyłączone
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64; { const g = blobC.getContext('2d'), q = g.createRadialGradient(32, 32, 6, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.62)'); q.addColorStop(.6, 'rgba(0,0,0,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const blob = new T.Mesh(new T.PlaneGeometry(3, 6.2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blobC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), blobN = new T.Vector3(), blobF = new T.Vector3(), blobM = new T.Matrix4(); blob.renderOrder = 2; scene.add(blob);
  // zmiana auta: fizyka od razu, wygląd po wczytaniu
  let envNow = null, ready = Promise.resolve(), kit = null, kitP = null, room = null;
  const tunes = store.json('bezdroza-tuning'), tuneOf = id => fixTune(tunes[id]);
  const inRoom = () => st.mode === 'menu' && lobby?.view === 'garage', view = () => inRoom() && room ? room.scene : scene;
  // montaż części: seryjne koła albo terenowe, do tego zawieszenie z axles.js
  function needKit() { return kitP ??= loadParts(muddy, tx, soft).then(k => { kit = k; room?.stack(k.tire); fit(); shine(); }, e => { kitP = null; throw e; }); }
  function fit() {
    const t = car.s.tune2; model.wheels.forEach((w, i) => { const own = !!(t.tire && kit); w.children.forEach(o => { if (!o.userData.kit) o.visible = !own; }); kit?.sets.forEach((l, k) => { if (own && k === t.tire - 1) { w.add(l[i]); l[i].scale.setScalar(car.s.R); } else l[i].removeFromParent(); }); });
    model.part?.children.forEach(o => { if (o.userData.axle) o.visible = !t.susp; }); kit?.paint(t.rim); under.fit(car, model.id); axleZ.value.set(car.wheels[0].z, car.wheels[2].z);
  }
  const wantKit = id => { const t = tuneOf(id); return t.tire ? needKit() : null; };
  function tune(id, ch) {
    tunes[id] = fixTune({ ...tuneOf(id), ...ch }); store.set('bezdroza-tuning', JSON.stringify(tunes)); if (id !== st.car) return; const y = yawOf(); car.use(id, tunes[id]); car.place(car.p.x, car.p.z, y); settle(); fit();
    const n = wantKit(id); if (n) ready = Promise.all([models[id], n]).then(() => {}, e => { console.error(e); if (!kit) { tunes[id] = { ...STOCK, eng: tunes[id].eng }; tune(id, {}); lobby.fail('Nie udało się wczytać części. Sprawdź połączenie i spróbuj ponownie.'); } });
  }
  const shine = () => { const g = inRoom() && room, e = g ? { env: room.env, k: .75 } : envNow; if (e) for (const x of [...model.mats, ...under.mats, ...(kit ? kit.mats : [])]) { x.envMap = e.env; x.envMapIntensity = e.k * 1.3; } };
  function dress(m) { if (model.part) rig.remove(model.part); rig.add(m.root); Object.assign(model, { part: m.root, wheels: m.wheels, mats: m.mats, id: m.id }); const L = LOOK[m.id]; lamp.position.set(0, L.lamp[1] + .13, L.lamp[2] + .15); tail.position.set(0, ...L.tail); glow.forEach(g => g.position.set(L.lamp[0] * g.userData.side, L.lamp[1], L.lamp[2])); model.eye = L.eye; fit(); shine(); }
  function useCar(id) {
    if (!CARS[id]) id = 'explorer'; if (st.car === id) return; const old = model.id; st.car = opt.car = id; car.use(id, tuneOf(id)); saveOpt(); models[id] ??= loadCar(id);
    ready = Promise.all([models[id], wantKit(id)]).then(([m]) => { if (st.car === id) dress(m); }, e => { console.error(e); delete models[id]; if (st.car === id) { const y = yawOf(); useCar(old); car.place(car.p.x, car.p.z, y); lobby.fail(); } });
  }
  function swapCar(id) { const y = yawOf(); useCar(id); car.place(car.p.x, car.p.z, y); settle(); }

  // cel misji: słup światła
  const beam = new T.Mesh(new T.CylinderGeometry(4.6, 4.6, 60, 28, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { a: { value: 1 } }, vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;uniform float a;void main(){gl_FragColor=vec4(1.,.42,.22,(.34*pow(1.-h,2.2))*a+.45*(1.-a)*smoothstep(.03,.0,abs(h-.045)));}' })); scene.add(beam);

  const opt = Object.assign({ yaw: 2.4, pitch: .22, dist: 11, cam: 0, sound: true }, store.json('bezdroza-opcje'));
  if (opt.v !== 2) { opt.v = 2; opt.dist = 11; opt.pitch = .22; }          // wersja 1.2: auto tak duże jak w lobby
  if (!QUAL[opt.gfx]) opt.gfx = opt.eco ? 'low' : touch ? 'mid' : 'high'; delete opt.eco;
  if (!(opt.cam in [0, 1, 2])) opt.cam = 0;
  const saveOpt = () => store.set('bezdroza-opcje', JSON.stringify(opt));
  const WHITE = new T.Color(1, 1, 1), litS = new T.Color(), st = { car: first, mode: 'menu', time: 18.8, lights: false, m: null, done: [], seen: [], offer: null, stuck: 0, clock: 0, flip: 0, ox: 0, oy: 0, oT: 9, km: 0, play: 0, slot: null, auto: 0 };
  // ---------- misje ----------
  // st.m: { id, step } (step -1: dojazd na start), st.done: ukończone, st.seen: odkryte miejsca
  const mission = id => MISSIONS.find(m => m.id === id), REACH = 9;
  const near = () => { let b = null, d = 1e9; for (const m of MISSIONS) if (!st.done.includes(m.id)) { const s = sites[m.from], e = Math.hypot(s.x - car.p.x, s.z - car.p.z); if (e < d) { d = e; b = m; } } return b; };
  // krok misji to id miejsca albo { collect, n, at, r } (zbieranie) lub { ground, m } (jazda po podłożach)
  const stepOf = () => { const m = st.m && mission(st.m.id); return m && st.m.step >= 0 ? m.steps[st.m.step] : null; }, lootG = new T.Group(); scene.add(lootG); let lootKey = '';
  function loot() {                             // punkty bieżącego zbierania, zawsze te same dla danej misji
    const s = stepOf(), key = s?.collect ? st.m.id + st.m.step : ''; if (key === lootKey) return loot.pts || []; lootKey = key; lootG.clear(); loot.pts = null; if (!key) return [];
    let h = 7; for (const c of key) h = h * 31 + c.charCodeAt(0) | 0; loot.pts = s.pts ? s.pts.map(([x, z, ...look], i) => { const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(s.pts.length - 1, i + 1)]; return { x, z, look, y: plants.top(x, z, ter.height(x, z) + 2), a: look.length ? Math.atan2(look[0] - x, look[2] - z) : Math.atan2(b[0] - a[0], b[1] - a[1]) }; }) : scatter(ter, (x, z) => plants.clear(x, z), sites[s.at], s, h); loot.pts.forEach((p, i) => { const o = buildLoot(s.collect); o.position.set(p.x, p.y, p.z); o.rotation.y = p.a ?? i * 2.1; o.visible = !st.m.got.includes(i); lootG.add(o); }); return loot.pts;
  }
  const needTow = m => m.tow !== undefined && st.m.step >= 0 && car.tow !== tows[m.tow];
  // podczepianie: hak auta najwyżej 2,6 m od ucha przyczepy, linka sięga dalej
  const hookable = () => { if (car.tow) return null; const r = Towed.prototype.hook.call(null, car), x = car.p.x + r.x, z = car.p.z + r.z; return tows.find(o => { const e = o.eye(); return Math.hypot(e.x - x, e.z - z) < (o.s.rope ? 5 : 2.6) && Math.abs(car.speed) < 2.5; }) || null; };
  function tow() {
    if (car.tow) { const o = car.tow; car.tow = null; o.u = 0; say(o.s.rope ? 'Linka odpięta' : 'Przyczepa odczepiona', 1300); mark(); return; }
    const o = hookable(); if (!o) return; car.tow = o; if (!o.s.rope) { const e = o.eye(), r = o.hook(car); const d = Math.atan2(car.p.x + r.x - o.x, car.p.z + r.z - o.z); if (Math.hypot(e.x - car.p.x - r.x, e.z - car.p.z - r.z) > .01) o.yaw = d; } o.u = 0; o.e = 0; try { snd.play1('clunk', .6, .9); } catch {} say(o.s.rope ? 'Linka zaczepiona. Ruszaj łagodnie' : 'Przyczepa na haku', 1800); const m = st.m && mission(st.m.id); if (m && stepOf()?.hook !== undefined && tows[m.tow] === o) advance(); else mark();
  }
  const goal = () => {
    const m = st.m && mission(st.m.id); if (!m) { const n = near(); return n ? sites[n.from] : null; } if (st.m.step < 0) return sites[m.from]; const s = m.steps[st.m.step]; if (needTow(m)) { const o = tows[m.tow]; return { x: o.x, z: o.z, y: o.y, name: o.s.name, tow: true }; } if (typeof s === 'string') return sites[s]; if (s.ground) return null;
    let b = null, d = 1e9; loot().forEach((p, i) => { if (st.m.got.includes(i) || (s.order && b)) return; const e = Math.hypot(p.x - car.p.x, p.z - car.p.z); if (e < d || s.order) { d = e; b = { ...p, i, name: s.collect, loot: true }; } }); return b;
  };
  function mark() { const g = goal(); beam.visible = !!g; if (g) { beam.position.set(g.x, g.y + 28, g.z); const k = (g.loot ? 4.5 : REACH) / 4.6; beam.scale.set(k, 1, k); } loot(); }
  function choose(id) { st.m = id ? { id, step: -1, t: 0, got: [], run: {} } : null; mark(); $('take').hidden = true; st.offer = null; }
  const cleanM = m => { const q = m && mission(m.id); return q && Number.isInteger(m.step) && m.step >= -1 && m.step < q.steps.length ? { id: m.id, step: m.step, t: +m.t || 0, got: Array.isArray(m.got) ? m.got.filter(Number.isInteger) : [], run: m.run && typeof m.run === 'object' ? { ...m.run } : {}, q: Number.isFinite(m.q) ? m.q : 1 } : null; };
  const fmt = s => `${s / 60 | 0}:${(s % 60).toFixed(1).padStart(4, '0')}`.replace('.', ',');
  let msgT; const say = (t, ms = 1800) => { const m = $('msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), ms); };
  const yawOf = () => { const f = rot(car.q, { x: 0, y: 0, z: 1 }); return Math.atan2(f.x, f.z); };
  const PLACES = [['Asfalt', 0, -60], ['Pustynia', 350, 95], ['Góry', 235, -395], ['Las', -330, -330], ['Bagna', -300, 405]];
  // najbliższa droga dowolnego rodzaju: punkt i kierunek jazdy
  const nearRoad = (x, z, kind) => { let b = null, d = 1e9; for (const w of ter.ways) if (!kind || w.kind === kind) w.pts.forEach((r, i) => { if (Math.abs(r.x) > HALF - 40 || Math.abs(r.z) > HALF - 40) return; const e = Math.hypot(r.x - x, r.z - z); if (e < d) { const a = w.pts[Math.max(0, i - 2)], c = w.pts[Math.min(w.pts.length - 1, i + 2)]; d = e; b = { x: r.x, z: r.z, yaw: Math.atan2(c.x - a.x, c.z - a.z) }; } }); return b; };
  function spawn(n) { setHand(false, true); setTime(9); towState(null); ter.field.clear(); const a = nearRoad(PLACES[n][1], PLACES[n][2], n ? null : 'asphalt'); car.place(a.x, a.z, a.yaw); drive({ awd: true, low: false, lockR: false, lockF: false }, true); st.m = null; st.done = []; st.seen = []; st.km = st.play = 0; dirt.value = .08; mark(); settle(); opt.yaw = yawOf() + Math.PI; }
  function settle() { const k = inp.hand; inp.gas = inp.brake = inp.rev = inp.steer = 0; inp.hand = true; for (let i = 0; i < 90; i++) car.update(1 / 60, inp); inp.hand = k; snapCam(); }
  const state = () => ({ car: st.car, time: st.time, p: [car.p.x, car.p.z, yawOf(), car.p.y], m: st.m, tow: { on: tows.indexOf(car.tow), p: tows.map(o => [o.x, o.z, o.yaw]) }, done: st.done, seen: st.seen, d: dirt.value, km: st.km, play: st.play, low: car.low, awd: car.awd, lockR: car.lockR, lockF: car.lockF, lights: st.lights });
  // zapis z holowaniem: najpierw położenia, potem hak; stare albo popsute zapisy stawiają wszystko na swoje miejsce
  function towState(w) { car.tow = null; tows.forEach((o, i) => { const p = w?.p?.[i], ok = Array.isArray(p) && p.every(Number.isFinite) && p.length === 3 && Math.abs(p[0]) < HALF && Math.abs(p[1]) < HALF; o.park(...(ok ? p : TOWS[i].home)); o.back = false; }); const o = tows[w?.on]; if (o) { car.tow = o; o.reset(car); } }
  function restore(s) { setHand(false, true); ter.field.clear(); st.shop = false; useCar(s.car); car.tow = null; car.place(s.p[0], s.p[1], s.p[2], +s.p[3] || undefined); st.m = cleanM(s.m); towState(s.tow); st.done = (Array.isArray(s.done) ? s.done : []).filter(mission); st.seen = (Array.isArray(s.seen) ? s.seen : []).filter(x => sites[x]); dirt.value = +s.d || 0; st.km = +s.km || 0; st.play = +s.play || 0; Object.assign(car, { awd: s.awd !== false, low: false, lockR: false, lockF: false }); drive({ low: !!s.low, lockR: !!s.lockR, ...(s.lockF ? { lockF: true } : {}) }, true); setTime(s.time); setLights(!!s.lights); mark(); settle(); opt.yaw = yawOf() + Math.PI; }
  function shot() { try { cam.updateMatrixWorld(); R.render(view(), cam); const c = document.createElement('canvas'), s = canvas, w = Math.min(s.width, s.height * 1.6), h = w / 1.6; c.width = 192; c.height = 120; c.getContext('2d').drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 192, 120); return c.toDataURL('image/jpeg', .72); } catch { return ''; } }
  function save(pic) { if (st.slot == null) return; lobby.put(st.slot, { ...state(), ts: Date.now(), ...(pic ? { pic: shot() } : {}) }); st.auto = 0; }
  function recover() {                          // na koła w tym samym miejscu, przy drzewie kilka metrów obok, a na drogę dopiero gdy nie ma gdzie stanąć
    const { x, z, y } = car.p, ok = (X, Z) => ter.height(X, Z) > .1 && ter.normal(X, Z, {}).y > .8 && plants.clear(X, Z, 1.4);
    if (ok(x, z)) car.place(x, z, yawOf(), y);
    else {
      let hit = null; for (let i = 0; i < 48 && !hit; i++) { const a = i * 2.4, d = 2 + i * .28, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (ok(X, Z)) hit = [X, Z]; }
      if (hit) car.place(hit[0], hit[1], yawOf()); else { const a = nearRoad(x, z); car.place(a.x, a.z, a.yaw); say('Z powrotem na drodze'); }
    } snapCam();
  }
  // zegar: doba trwa ok. 25 minut, noc mija dwa razy szybciej niż dzień
  const NAMED = { dawn: 6.2, day: 12, sunset: 18.8, night: 23 }, isNight = h => h >= NIGHT[0] || h < NIGHT[1], clock = h => `${Math.floor(h)}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; let envT = 0, envH = -9;
  function setTime(h) { h = NAMED[h] ?? +h; st.time = Number.isFinite(h) ? ((h % 24) + 24) % 24 : 9; relight(true); setLights(isNight(st.time)); }
  function relight(now) {
    const P = skyAt(st.time); sky.set(P); parts.lit.value.copy(P.sun).lerp(WHITE, .35).multiplyScalar(lerp(.95, .12, P.night)).add(litS.copy(P.sky).multiplyScalar(.25));
    const e = Math.abs(st.time - envH); if (now || !envNow || envT > 9 && Math.min(e, 24 - e) > (st.time > 4 && st.time < 8 || st.time > 18 && st.time < 22 ? .12 : .8)) { const n = sky.env(); envNow = { env: n.t, k: P.env }; envT = 0; envH = st.time; shine(); water.mesh.material.envMap = n.t; water.mesh.material.envMapIntensity = P.env * 1.4; n.drop(); }
  }
  function passTime(dt) {
    const was = isNight(st.time), hold = st.m?.step >= 0 && mission(st.m.id)?.night; envT += dt; let h = st.time + dt / (was ? 38 : 72); if (hold && h > 3.8 && h < 12) h = 3.8;      // w nocnej misji świt zaczeka na jej koniec
    st.time = h % 24; relight(); const n = isNight(st.time); if (n !== was) { if (st.lights !== n) setLights(n); say(n ? 'Zapadła noc, światła włączone' : 'Świta, światła wyłączone', 2400); }
  }
  function setLights(on) { st.lights = on; lamp.intensity = on ? 260 : 0; tail.intensity = on ? 1 : 0; glow.forEach(g => g.visible = on); $('bs').setAttribute('aria-pressed', on); lobby?.marks(); }
  // ---------- napęd: na tył, 4x4, reduktor i blokady ----------
  function drive(ch, quiet) {
    document.querySelectorAll('.hint').forEach(e => e.classList.remove('hint')); const w = car.awd, l = car.low; if ('awd' in ch) { car.awd = ch.awd; if (!ch.awd) car.low = car.lockF = false; } if ('low' in ch) { car.low = ch.low; if (ch.low) car.awd = true; } if ('lockR' in ch) car.lockR = ch.lockR; if ('lockF' in ch) { car.lockF = ch.lockF; if (ch.lockF) car.awd = true; }
    for (const [b, on] of [['b4', car.awd], ['bl', car.low], ['bt', car.lockR], ['bp', car.lockF]]) $(b).setAttribute('aria-pressed', on); if (quiet) return; try { snd.play1('clunk', .4, 1.3); } catch {}
    say('awd' in ch ? (car.awd ? 'Napęd 4x4' : 'Napęd na tył: lżej i szybciej na twardym') : 'low' in ch ? (car.low ? (w ? 'Reduktor: więcej siły, wolniejsza jazda' : 'Reduktor i napęd 4x4') : 'Zwykłe przełożenie') : 'lockR' in ch ? (car.lockR ? 'Blokada tyłu: oba tylne koła ciągną razem' : 'Tył odblokowany') : car.lockF ? 'Blokada przodu: ciągnie mocniej, gorzej skręca' : 'Przód odblokowany', 1900);
  }
  const setLow = on => drive({ low: on });

  // ---------- sterowanie ----------
  const keys = {}, inp = { gas: 0, brake: 0, rev: 0, steer: 0, hand: false }, pad = {};
  const map = { KeyW: 'G', ArrowUp: 'G', KeyS: 'B', ArrowDown: 'B', KeyX: 'Bk', KeyA: 'L', ArrowLeft: 'L', KeyD: 'Rr', ArrowRight: 'Rr' };
  // ręczny: pierwsze wciśnięcie zaciąga, drugie zwalnia
  function setHand(on, quiet) { st.hand = !!on; $('H').classList.toggle('on', st.hand); $('H').setAttribute('aria-pressed', st.hand); if (!quiet) say(st.hand ? 'Ręczny zaciągnięty' : 'Ręczny zwolniony', 900); }
  addEventListener('keydown', e => { if (st.mode !== 'play') { if (e.code === 'Escape') back(); return; } if (map[e.code]) { keys[map[e.code]] = 1; e.preventDefault(); } if (e.code === 'Space') e.preventDefault(); if (e.repeat) return; ({ Space: () => setHand(!st.hand), KeyC: camNext, KeyR: recover, KeyV: winch, KeyH: tow, KeyM: () => $('bj').click(), Enter: () => { if (!$('take').hidden) $('take').click(); }, KeyF: () => setLow(!car.low), KeyG: () => drive({ awd: !car.awd }), KeyT: () => drive({ lockR: !car.lockR }), KeyY: () => drive({ lockF: !car.lockF }), KeyL: () => setLights(!st.lights), Escape: menu, KeyQ: () => zoom(1.15), KeyE: () => zoom(1 / 1.15) })[e.code]?.(); });
  addEventListener('keyup', e => { if (map[e.code]) keys[map[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in pad) pad[k] = 0; });
  $('H').addEventListener('pointerdown', e => { e.preventDefault(); setHand(!st.hand); }); $('H').addEventListener('contextmenu', e => e.preventDefault());
  for (const id of ['L', 'Rr', 'G', 'B', 'Bk']) { const b = $(id), set = v => e => { e.preventDefault(); pad[id] = v; b.classList.toggle('on', !!v); if (v) try { b.setPointerCapture(e.pointerId); } catch {} }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  // ---------- wyciągarka: drzewo lub głaz przed autem, a gdy ich brak, kotwica wbita w twardszy grunt ----------
  const rope = new T.Mesh(new T.CylinderGeometry(.018, .018, 1, 5).translate(0, .5, 0).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0xc9c2b2, roughness: .6 })), hook = new T.Mesh(new T.CylinderGeometry(.09, .02, .7, 7), new T.MeshStandardMaterial({ color: 0xc23a22, roughness: .5 })), ra = new T.Vector3(); rope.visible = hook.visible = false; rope.frustumCulled = false; scene.add(rope, hook);
  function winch() {
    if (car.winch) { car.winch = null; say('Wyciągarka zwolniona', 900); return; }
    const y = yawOf(); let best = null, bs = 1e9;
    for (let a = -1; a <= 1.01; a += .125) for (let d = 7; d < 27; d += 2) {
      const x = car.p.x + Math.sin(y + a) * d, z = car.p.z + Math.cos(y + a) * d; plants.obst(x, z, o => { const dx = o.x - car.p.x, dz = o.z - car.p.z, L = Math.hypot(dx, dz), off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - y), Math.cos(Math.atan2(dx, dz) - y))); if (L < 7 || L > 27 || off > 1) return; const s = off * 6 + Math.abs(L - 14) * .08 + ter.softness(o.x, o.z) * 5 - 2; if (s < bs) { bs = s; best = { x: o.x, z: o.z, y: Math.min(o.top - .1, ter.height(o.x, o.z) + .6) }; } });
      const s = Math.abs(a) * 6 + ter.softness(x, z) * 9 - d * .06; if (d > 13 && ter.height(x, z) > -.2 && s < bs) { bs = s; best = { x, z, y: ter.height(x, z) + .25, pin: true }; }
    }
    if (!best) return say('Nie ma o co zaczepić liny'); best.x0 = car.p.x; best.z0 = car.p.z; best.t = 0; car.winch = best; say(best.pin ? 'Kotwica wbita, wyciągam' : 'Lina zaczepiona, wyciągam', 1500); $('bw').setAttribute('aria-pressed', true);
  }
  function drawWinch(dt) {
    const w = car.winch; if (rope.visible !== !!w) { rope.visible = !!w; $('bw').setAttribute('aria-pressed', !!w); } hook.visible = !!w?.pin; if (!w) return;
    ra.set(0, .5 - car.s.COM.y, car.s.front + .78).applyQuaternion(model.root.quaternion).add(model.root.position); rope.position.copy(ra); rope.lookAt(w.x, w.y, w.z); rope.scale.z = Math.hypot(w.x - ra.x, w.y - ra.y, w.z - ra.z); hook.position.set(w.x, w.y + .05, w.z);
    w.t += dt; if (w.len < 4.2 || w.t > 40) { car.winch = null; say(car.sunk > .06 ? 'Koniec liny. Zaczep ją jeszcze raz' : 'Wyciągnięty!', 1800); }
  }

  // jeden palec obraca kamerę, dwa przybliżają
  const fing = new Map(); let pinch = 0;
  const zoom = k => { opt.dist = clamp(opt.dist * k, 6, 80); };
  canvas.addEventListener('pointerdown', e => { fing.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; try { canvas.setPointerCapture(e.pointerId); } catch {} });
  canvas.addEventListener('pointermove', e => {
    const f = fing.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY;
    if (fing.size === 2) { const [a, b] = [...fing.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / Math.max(d, 10)); pinch = d; return; }
    if (fing.size > 1) return;
    if (st.mode === 'play' && opt.cam === 0) { opt.yaw -= dx * .006; opt.pitch = clamp(opt.pitch + dy * .005, .06, 1.45); } else { st.ox -= dx * .006; st.oy = clamp(st.oy + dy * .004, -.25, .9); st.oT = 0; }
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { fing.delete(e.pointerId); pinch = 0; saveOpt(); });
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (st.mode === 'play') zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0012)); }, { passive: false });
  function camNext() { opt.cam = (opt.cam + 1) % 3; st.ox = st.oy = 0; saveOpt(); snapCam(); say(['Kamera niezależna', 'Kamera za autem', 'Kamera na masce'][opt.cam], 1100); }
  function menu() { if (st.mode !== 'play') return; save(true); saveOpt(); st.mode = 'menu'; $('hud').hidden = true; for (const k in keys) keys[k] = 0; lobby.open(); snapCam(); }
  // ---------- warsztat przy asfalcie ----------
  const shop = sites.garaz, shopD = () => Math.hypot(shop.x - car.p.x, shop.z - car.p.z);
  function enterShop() { menu(); lobby.door = true; lobby.go('garage'); }
  function driveOut() { const f = 11; car.place(shop.x + Math.sin(shop.yaw) * f, shop.z + Math.cos(shop.yaw) * f, shop.yaw); settle(); opt.yaw = shop.yaw + 2.2; st.shop = false; st.hintShop = st.slot; ready.then(() => { if (st.mode !== 'play') { save(); play(); say('Szerokiej drogi!', 1400); } }); }
  function back() { if (st.mode === 'play') { menu(); return true; } return lobby.back(); }
  function play() { st.mode = 'play'; $('hud').hidden = false; $('menu').hidden = true; try { snd.start(); } catch {} st.ox = st.oy = 0; snapCam(); canvas.focus({ preventScroll: true }); if (!st.m && !st.done.length) say('Jedź, gdzie chcesz. Strzałka wskazuje najbliższą misję', 3600); }
  function setGfx(id) { const q = QUAL[opt.gfx = id]; sky.shadows(q.shadow); sky.quality = { low: 0, mid: 1, high: 2 }[id]; patch.detail(...q.dig); blob.visible = !q.shadow; plants.range(q.view); grass.amount(q.grass); parts.limit(q.parts); dpr = id === 'low' ? q.dpr : Math.min(devicePixelRatio || 1, q.dpr); size(); saveOpt(); }
  $('bm').onclick = menu; $('bc').onclick = camNext; $('br').onclick = recover; $('bw').onclick = winch; $('bh').onclick = tow; $('bs').onclick = () => { setLights(!st.lights); say(st.lights ? 'Światła włączone' : 'Światła wyłączone', 900); }; $('bj').onclick = () => { menu(); lobby.go('missions'); }; $('take').onclick = () => { if (st.offer) { const id = st.offer; choose(id); advance(); } }; $('bl').onclick = () => setLow(!car.low); $('b4').onclick = () => drive({ awd: !car.awd }); $('bt').onclick = () => drive({ lockR: !car.lockR }); $('bp').onclick = () => drive({ lockF: !car.lockF });
  // drugi palec na ekranie nie daje zdarzenia click, więc przyciski reagują już na oderwanie palca
  for (const id of ['bm', 'bc', 'br', 'bw', 'bh', 'bs', 'bj', 'take', 'bl', 'b4', 'bt', 'bp']) { const e = $(id); e.addEventListener('touchend', v => { if (v.cancelable) v.preventDefault(); const c = v.changedTouches[0], r = e.getBoundingClientRect(); if (!e.disabled && c.clientX > r.left - 8 && c.clientX < r.right + 8 && c.clientY > r.top - 8 && c.clientY < r.bottom + 8) e.onclick(); }, { passive: false }); }
  if (!opt.opony) { opt.opony = 1; opt.ground = true; saveOpt(); }      // odgłosy opon: raz włączone u wszystkich, potem decyduje gracz
  snd.on = opt.sound; snd.floor = !!opt.ground;
  const lobby = new Lobby({
    missions: MISSIONS, tows: TOWS, sites, choose, progress: () => ({ done: st.done, m: st.m }), cars: CARS, parts: PARTS, tuneOf, tune, hp: id => tuned(id, tuneOf(id)).hp, stats: (id, stock) => rating(tuned(id, stock ? STOCK : tuneOf(id))), garage(on) { if (on) { dirt.value = 0; needKit().catch(e => { console.error(e); lobby.fail('Nie udało się wczytać części. Sprawdź połączenie i spróbuj ponownie.'); }); if (!room) { room = buildRoom(R); if (kit) room.stack(kit.tire); } } (on ? room.scene : scene).add(rig); st.ox = st.oy = 0; shine(); snapCam(); }, rev: id => snd.rev(id), driveOut, swapCar, useCar, places: PLACES.map(p => p[0]), touch, state: () => ({ car: st.car, time: st.time, lights: st.lights, sound: opt.sound, ground: !!opt.ground, gfx: opt.gfx, slot: st.slot }),
    setLights, setGround: v => { snd.floor = opt.ground = v; saveOpt(); }, setSound: v => { snd.on = opt.sound = v; saveOpt(); }, quals: QUAL, setGfx, spawn, restore, play,
    begin(slot) { ready.then(() => { if (st.mode === 'play') return; st.slot = slot; step(1 / 60); if (slot != null) save(true); play(); }); }, forget() { st.slot = null; },
  });

  // ---------- kamera ----------
  const cp = new T.Vector3(), ct = new T.Vector3(), tp = new T.Vector3(), tt = new T.Vector3(), cq = new T.Vector3(); let snap = true, cy = 0; function snapCam() { snap = true; }
  function camera(dt) {
    const p = model.root.position, q = model.root.quaternion, wide = cam.aspect < .8, lob = st.mode === 'menu', mode = lob ? 0 : opt.cam; st.oT += dt; if (st.oT > 1.6 && Math.abs(car.speed) > 2) { const k = Math.exp(-dt * 2.5); st.ox *= k; st.oy *= k; }
    if (inRoom() && room) {                    // garaż: zbliżenie na to, co jest zmieniane
      const w = lobby.focus, a = (w === 2 ? .95 : w ? 1.12 : .72) + Math.sin(st.clock * .16) * (w ? .1 : .3) + st.ox, d = (w === 2 ? 2.2 : w ? 2.7 : 5.6) * (wide ? 1.35 : 1); if (w) tt.set(car.s.track * .8, car.s.R * (w === 2 ? 1.25 : 1), car.s.front); else tt.set(0, .85, 0);
      tp.set(clamp(tt.x + Math.sin(a) * d, -7.4, 7.4), clamp(tt.y + (w ? .35 : .75) + st.oy * 3, .2, 4.4), clamp(tt.z + Math.cos(a) * d, -7.4, 7.4));
    } else if (st.mode === 'menu') { const a = yawOf() + .75 + Math.sin(st.clock * .09) * .5 + st.ox, d = wide ? 14 : 11; tp.set(p.x + Math.sin(a) * d, p.y + 2 + st.oy * 6, p.z + Math.cos(a) * d); tt.set(p.x, p.y + (wide ? .3 : .75), p.z); }
    else if (mode === 0) {                      // niezależna: podąża za położeniem auta, nigdy za jego obrotem
      const d = opt.dist * (wide ? 1.27 : 1), h = Math.cos(opt.pitch) * d; tp.set(p.x + Math.sin(opt.yaw) * h, p.y + .6 + Math.sin(opt.pitch) * d, p.z + Math.cos(opt.yaw) * h); tt.set(p.x, p.y + .6, p.z);
    } else if (mode === 1) {
      const vx = car.v.x, vz = car.v.z, sp = Math.hypot(vx, vz), yaw = car.speed > 4 ? Math.atan2(vx, vz) : yawOf(), dy = Math.atan2(Math.sin(yaw - cy), Math.cos(yaw - cy)); cy += snap ? dy : dy * (1 - Math.exp(-dt * 3.6)); const a = cy + st.ox + Math.PI, far = wide ? 12.5 : 10, d = (far + sp * .07) * Math.cos(clamp(st.oy, 0, 1)), e = 3.4 + st.oy * far;
      tp.set(p.x + Math.sin(a) * d, p.y + e, p.z + Math.cos(a) * d); tt.set(p.x - Math.sin(a) * 2.5, p.y + 1.0, p.z - Math.cos(a) * 2.5);
    } else { tp.set(...model.eye).applyQuaternion(q).add(p); tt.set(Math.sin(st.ox) * 9, -.6 - st.oy * 5, Math.cos(st.ox) * 9).applyQuaternion(q).add(tp); cp.copy(tp); ct.copy(tt); }
    if (st.pose && !lob) { const g = st.pose.g, a = Math.atan2(p.x - g.look[0], p.z - g.look[2]), k = clamp(st.pose.t * 1.6), e = k * k * (3 - 2 * k); tp.lerp(tt.set(p.x + Math.sin(a + .35) * 8, p.y + 3.6, p.z + Math.cos(a + .35) * 8), e); tt.set(p.x, p.y + .6, p.z).lerp(cq.set(...g.look), e); if (st.pose.hold && (st.pose.hold -= dt) <= 0) st.pose = null; }
    if (snap) { cp.copy(tp); ct.copy(tt); snap = false; } else { cp.x = tp.x; cp.z = tp.z; cp.y = lerp(cp.y, tp.y, 1 - Math.exp(-dt * 7)); ct.x = tt.x; ct.z = tt.z; ct.y = lerp(ct.y, tt.y, 1 - Math.exp(-dt * 10)); if (mode === 2) { cp.copy(tp); ct.copy(tt); } }
    if (mode < 2 && !(inRoom() && room)) { let g = -99; for (let k = 0; k < 9; k++) { const f = 1 - k * .1; g = Math.max(g, (plants.top(lerp(p.x, cp.x, f), lerp(p.z, cp.z, f), p.y) + .55 - p.y) / f + p.y); } cp.y = Math.max(cp.y, g, WATER + .5); }
    if (st.jolt > .005) { const a = st.jolt; cp.y += Math.sin(st.clock * 61) * a; ct.y += Math.cos(st.clock * 53) * a * .6; ct.x += Math.sin(st.clock * 47) * a * .6; st.jolt *= Math.exp(-dt * 7); }
    cam.up.set(0, 1, 0); if (mode === 2) cam.up.applyQuaternion(q); cam.position.copy(cp); cam.lookAt(ct); const F = (wide ? 70 : 56) + (mode ? Math.min(Math.abs(car.speed), 35) * .35 : 0); if (Math.abs(cam.fov - F) > .1) { cam.fov = F; cam.updateProjectionMatrix(); }
    const side = lob && lobby?.view !== 'main' && cam.aspect > 1.2;          // w podmenu auto stoi po prawej, obok przycisków
    if (side !== !!cam.view?.enabled) side ? cam.setViewOffset(100, 100, -20, 0, 100, 100) : cam.clearViewOffset(); if (cam.aspect !== innerWidth / innerHeight) { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); see.value.copy(p); see.value.y += .3; see.value.applyMatrix4(cam.matrixWorldInverse); if (mode === 2) see.value.z = 0;
  }

  // ---------- mapa ----------
  const base = document.createElement('canvas'); base.width = base.height = 512; { const g = base.getContext('2d'), im = g.createImageData(512, 512), K = [[96, 112, 56], [214, 170, 108], [132, 122, 110], [88, 66, 46]]; for (let j = 0, k = 0; j < 512; j++) for (let i = 0; i < 512; i++, k += 4) { const x = (i + .5) / 512 * HALF * 2 - HALF, z = (j + .5) / 512 * HALF * 2 - HALF, q = ter.idx(x, z) * 4, h = ter.height(x, z), sh = clamp(1 + (h - ter.height(x + 5, z + 5)) * .09, .6, 1.4), sn = ter.x[q] / 255; for (let c = 0; c < 3; c++) { let v = 0; for (let m = 0; m < 4; m++) v += K[m][c] * ter.w[q + m] / 255; const Y = ter.y; v = v * (1 - (Y[q] + Y[q + 1] + Y[q + 2] + Y[q + 3]) / 255) + ([150, 78, 46][c] * Y[q] + [150, 146, 138][c] * Y[q + 1] + [178, 146, 98][c] * Y[q + 2] + [74, 74, 40][c] * Y[q + 3]) / 255; v = lerp(v, 238, sn) * sh; v = lerp(v, [52, 50, 26][c] * sh, ter.x[q + 3] / 255 * .85); if (h < 0) v = [58, 104, 116][c]; im.data[k + c] = v; } im.data[k + 3] = 255; } g.putImageData(im, 0, 0); g.lineJoin = g.lineCap = 'round'; const line = (w, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); w.pts.forEach((r, i) => g[i ? 'lineTo' : 'moveTo']((r.x + HALF) / HALF * 256, (r.z + HALF) / HALF * 256)); if (w.closed) g.closePath(); g.stroke(); }; for (const w of ter.ways) if (w.kind !== 'asphalt') line(w, '#fff3d6', w.kind === 'loop' ? 2.4 : 1.8); line(ter.ways[0], '#fff', 6); line(ter.ways[0], '#33363a', 4); }
  const mg = $('map').getContext('2d'), k = 512 / (HALF * 2), Z = 1.75;
  function minimap() {
    mg.fillStyle = '#6d6250'; mg.fillRect(0, 0, 256, 256); mg.save(); mg.translate(128, 128); mg.scale(Z, Z); mg.drawImage(base, -(car.p.x + HALF) * k, -(car.p.z + HALF) * k); mg.restore();
    const dot = (s, col, r, edge) => { let dx = (s.x - car.p.x) * k * Z, dz = (s.z - car.p.z) * k * Z; const l = Math.hypot(dx, dz); if (l > 110) { if (!edge) return; dx *= 110 / l; dz *= 110 / l; } mg.fillStyle = col; mg.strokeStyle = '#2a241a'; mg.lineWidth = 3; mg.beginPath(); mg.arc(128 + dx, 128 + dz, r, 0, 7); mg.fill(); mg.stroke(); };
    for (const id of st.seen) if (id !== 'garaz') dot(sites[id], '#f6efe0', 6); dot(shop, '#4fa3d8', 8); if (stepOf()?.collect && !stepOf().order) loot().forEach((p, i) => { if (!st.m.got.includes(i)) dot(p, '#e8875f', 6); }); if (!st.m) for (const m of MISSIONS) if (!st.done.includes(m.id)) dot(sites[m.from], '#f2b632', 9); const g = goal(); if (g) dot(g, st.m ? '#d8432b' : '#f2b632', 11, true);
    mg.save(); mg.translate(128, 128); mg.rotate(Math.PI - yawOf()); mg.fillStyle = '#fff'; mg.strokeStyle = '#2a241a'; mg.beginPath(); mg.moveTo(0, -17); mg.lineTo(12, 13); mg.lineTo(0, 6); mg.lineTo(-12, 13); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  }
  let hudT = 0;
  function hud(dt) {
    const g = goal(), M0 = st.m && mission(st.m.id); const gs = stepOf(), gr = gs?.ground; $('goal').hidden = !g && !gr; $('arr').parentNode.style.display = $('dist').style.display = g ? '' : 'none'; if (g) { const a = Math.atan2(g.x - cam.position.x, g.z - cam.position.z), cd = cam.getWorldDirection(tt), rel = Math.atan2(cd.x, cd.z) - a; $('arr').setAttribute('transform', `rotate(${rel * 57.2958})`); } if ((hudT += dt) < .08) return; hudT = 0;
    $('v').textContent = Math.round(Math.abs(car.speed) * 3.6); const s = car.wheels.find(w => w.ground); $('inf').textContent = `${car.depth > .1 ? `Woda ${Math.round(Math.max(0, ...car.wheels.map(w => -w.c.y + car.s.R)) * 10) * 10} cm` : s ? SURFACES[s.gy < -.05 ? 6 : s.surf].name : 'W powietrzu'}${car.sunk > .05 ? `, koła ${Math.round(car.sunk * 100)} cm w ziemi` : `, bieg ${car.gear < 0 ? 'R' : car.gear}`}`; $('clk').textContent = clock(st.time); $('inf').classList.toggle('bad', car.sunk > .12);
    if (gr) $('lap').textContent = gr.map(q => { const r = gs.m - (st.m.run[q] || 0); return `${SURFACES[q].name}: ${r <= 0 ? 'gotowe' : Math.ceil(r) + ' m'}`; }).join('\n');
    if (g) { $('dist').textContent = `${Math.round(Math.hypot(g.x - car.p.x, g.z - car.p.z))} m`; const nm = g.name[0].toUpperCase() + g.name.slice(1); $('lap').textContent = M0 ? `${g.loot ? `${nm}: ${st.m.got.length} z ${loot().length}` : nm}\n${st.m.step < 0 ? 'start misji' : M0.limit ? fmt(Math.max(0, M0.limit - st.m.t)) : M0.fragile ? 'kruchy ładunek' : M0.shake ? `ładunek ${Math.ceil((st.m.q ?? 1) * 100)}%` : M0.steps.length > 1 ? `etap ${st.m.step + 1} z ${M0.steps.length}` : M0.name}` : `Misja:\n${near().name}`; }
    const f = rot(car.q, { x: 0, y: 0, z: 1 }), l = rot(car.q, { x: 1, y: 0, z: 0 }), u = rot(car.q, { x: 0, y: 1, z: 0 }), P = Math.asin(clamp(f.y, -1, 1)) * 57.3, Q = Math.atan2(l.y, u.y) * 57.3; $('ts').setAttribute('transform', `rotate(${-P})`); $('tf').setAttribute('transform', `rotate(${Q})`); $('tp').textContent = Math.round(P) + '°'; $('tr').textContent = Math.round(Math.abs(Q)) + '°'; minimap();
    const on = (id, v) => $(id).setAttribute('class', v ? 'on' : ''), A = car.awd;
    car.wheels.forEach((w, i) => { const dr = A || i > 1; $('w' + i).setAttribute('class', dr && w.ground && Math.abs(w.om) * car.s.R > Math.abs(car.speed) + (w.soft > .2 ? 1 : 1.6) ? 'spin' : dr ? 'on' : ''); }); on('sf', A); on('af', A); on('df', car.lockF); on('dr', car.lockR); on('tc', car.low);
    const dm = (A ? '4x4' : 'Tył') + (car.low ? ' L' : ''); if ($('dm').textContent !== dm) { $('dm').textContent = dm; } $('ds').setAttribute('aria-label', `Napęd: ${A ? '4x4' : 'na tył'}, reduktor ${car.low ? 'włączony' : 'wyłączony'}, blokada tyłu ${car.lockR ? 'włączona' : 'wyłączona'}, blokada przodu ${car.lockF ? 'włączona' : 'wyłączona'}`);
  }

  function fail(M1) { st.m = { id: M1.id, step: -1, t: 0, got: [], run: {} }; mark(); }
  const stepName = s => typeof s === 'string' ? sites[s].name : s.hook !== undefined ? 'zaczep: ' + tows[s.hook].s.name : s.collect ? `zbierz ${s.collect}` : 'jazda po podłożach';
  function advance() {
    const M1 = mission(st.m.id); snd.ding(); st.m.step++; st.m.got = []; st.m.run = {}; const wait = M1.night && st.m.step === 0 && !isNight(st.time); if (wait) setTime(22); if (st.m.step === 0) { st.m.t = 0; st.m.q = 1; if (M1.tow !== undefined && car.tow !== tows[M1.tow]) { if (car.tow) car.tow = null; tows[M1.tow].park(...TOWS[M1.tow].home); tows[M1.tow].back = false; } say(M1.limit ? `${M1.name}: masz ${fmt(M1.limit)}` : M1.fragile || M1.shake ? `${M1.name}: jedź ostrożnie` : `Misja: ${M1.name}`, 3000); if (wait) say(`${M1.name}: czekasz do ${clock(st.time)}`, 3000); }
    else if (st.m.step >= M1.steps.length) { if (M1.tow !== undefined) { tows[M1.tow].back = true; if (car.tow === tows[M1.tow]) car.tow = null; st.shop = false; } if (!st.done.includes(M1.id)) st.done.push(M1.id); st.m = null; say(st.done.length === MISSIONS.length ? 'Wszystkie misje wykonane!' : `Misja wykonana! ${st.done.length} z ${MISSIONS.length}`, 4500); save(); }
    else say(`Dalej: ${stepName(M1.steps[st.m.step])}`, 2600); mark();
  }
  function rules(dt) {
    const sd = shopD(); if (sd > 9) st.shop = true; shop.top.visible = sd > 4.6;      // dach znika, gdy auto stoi w środku
    if (st.shop && car.tow && sd < 7 && (st.clock | 0) % 4 === 0) say('Z holowanym autem lub przyczepą nie wjedziesz. Odczep je najpierw', 2200);
    if (st.shop && !car.winch && !car.tow && sd < 3 && (Math.abs(car.speed) < 5 || sd < 1.2) && rot(car.q, { x: 0, y: 1, z: 0 }).y > .6) { st.shop = false; enterShop(); return; }
    if (st.shop && sd < 26 && st.hintShop !== st.slot) { st.hintShop = st.slot; say('Garaż: wjedź do środka, żeby zmienić części', 3200); }
    passTime(dt); st.km += Math.abs(car.speed) * dt / 1000; st.play += dt; if ((st.auto += dt) > 8) save();
    for (const id in sites) { const s = sites[id], d = Math.hypot(s.x - car.p.x, s.z - car.p.z); if (d < 28 && id !== 'garaz' && !st.seen.includes(id)) { st.seen.push(id); say(`Odkryto: ${s.name}`, 2200); } }
    if (st.m) { const M1 = mission(st.m.id), g = goal(); if (st.m.step >= 0) { st.m.t += dt; if (M1.limit && st.m.t > M1.limit) { say('Za późno. Wróć na start i spróbuj jeszcze raz', 3500); fail(M1); return; } } 
      const s = stepOf(), up1 = rot(car.q, { x: 0, y: 1, z: 0 }).y; if (M1.fragile && st.m.step >= 0 && (car.hit > M1.fragile || up1 < .45)) { say('Ładunek rozbity! Wróć na start po nowy', 3800); snd.thump(5); fail(M1); return; }
      // ładunek czuły na wstrząsy: liczy się szarpnięcie nadwozia ponad zwykłe kołysanie
      if (M1.shake && st.m.step >= 0) { const a = Math.abs(car.v.y - (st.vy ?? car.v.y)) / dt; st.vy = car.v.y; if (a > 5) st.m.q = (st.m.q ?? 1) - Math.min(a - 5, 25) * dt * .035 * M1.shake; if (st.m.q <= 0 || up1 < .3) { say('Nic nie zostało z ładunku. Wróć na start po nowy', 3800); snd.thump(5); fail(M1); return; } }
      if (s?.ground) { const q = car.wheels.find(w => w.ground)?.surf; if (s.ground.includes(q) && Math.abs(car.speed) > .3) { const o = st.m.run[q] || 0, n = o + Math.abs(car.speed) * dt; st.m.run[q] = n; if (o < s.m && n >= s.m) { snd.ding(); say(`${SURFACES[q].name}: gotowe`, 1600); } } if (s.ground.every(q => (st.m.run[q] || 0) >= s.m)) advance(); }
      else if (g?.tow) { if ((st.clock * 2 | 0) !== ((st.clock - dt) * 2 | 0)) mark(); }
      else if (g?.loot) { const d = Math.hypot(g.x - car.p.x, g.z - car.p.z); if (s.photo ? photo(g, d, dt) : d < (s.gate ? 5.2 : 4.5)) { st.m.got.push(g.i); lootG.children[g.i].visible = false; snd.ding(); const n = st.m.got.length; if (n >= loot().length) advance(); else { say(`${s.collect[0].toUpperCase() + s.collect.slice(1)}: ${n} z ${loot().length}`, 1400); mark(); } } else if ((st.clock * 2 | 0) !== ((st.clock - dt) * 2 | 0)) mark(); }
      else if (g && Math.hypot(g.x - car.p.x, g.z - car.p.z) < REACH) advance(); else if (!g) advance(); }
    else { const n = near(), s = n && sites[n.from], on = !!s && Math.hypot(s.x - car.p.x, s.z - car.p.z) < 14; if (on !== !$('take').hidden || (on && st.offer !== n.id)) { st.offer = on ? n.id : null; $('take').hidden = !on; if (on) $('take').textContent = `Przyjmij: ${n.name}`; } if ((st.clock * 2 | 0) !== ((st.clock - dt) * 2 | 0)) mark(); }
    // zakopany: gaz wciśnięty, a auto stoi
    st.stuck = car.sunk > .1 && Math.abs(car.speed) < .45 && (inp.gas || inp.rev) && !car.winch ? st.stuck + dt : Math.max(0, st.stuck - dt * 2); if (st.stuck > 1.8) { st.stuck = -9; hint(!car.awd ? 'b4' : !car.low ? 'bl' : !car.lockR ? 'bt' : !car.lockF ? 'bp' : 'bw'); say('Zakopany! ' + (!car.awd ? 'Włącz napęd 4x4 i reduktor' : !car.low ? 'Włącz reduktor' : !car.lockR ? 'Włącz blokadę tyłu' : !car.lockF ? 'Włącz też blokadę przodu' : 'Bujaj autem w przód i w tył albo użyj wyciągarki') + (car.lockF ? '' : ' albo użyj wyciągarki'), 4200); }
    beam.material.uniforms.a.value = clamp((Math.hypot(beam.position.x - cam.position.x, beam.position.z - cam.position.z) - 24) / 30);   // z bliska zostaje tylko krąg przy ziemi
    // auto stoi, choć nie jest zakopane: za mało siły albo koła kręcą się w miejscu
    const spins = car.wheels.filter((w, i) => (car.awd || i > 1) && Math.abs(w.om) * car.s.R > Math.abs(car.speed) + 1.8).length; st.weak = car.sunk < .12 && inp.gas && Math.abs(car.speed) < 1.1 && !car.winch && !(car.low && car.lockR && car.lockF) ? (st.weak || 0) + dt : Math.min(0, (st.weak || 0) + dt);
    if (st.weak > 2.2) { st.weak = -20; hint(!car.awd ? 'b4' : spins && !car.lockR ? 'bt' : spins && !car.lockF ? 'bp' : !car.low ? 'bl' : 'bw'); say(!car.awd ? 'Tył nie daje rady. Włącz napęd 4x4' : spins && !car.lockR ? 'Koła buksują. Włącz blokadę tyłu' : spins && !car.lockF ? 'Nadal buksuje. Włącz blokadę przodu' : !car.low ? 'Za słaby na ten podjazd. Włącz reduktor' : 'Spróbuj z rozpędu albo użyj wyciągarki', 2800); }
    { const h = hookable(), b = $('bh'), on = !!(car.tow || h); if (b.hidden === on) b.hidden = !on; if (on) { const tx = car.tow ? 'Odczep' : `Zaczep ${h.s.short}`; if (b.textContent !== tx) { b.textContent = tx; b.setAttribute('aria-pressed', !!car.tow); b.classList.toggle('hint', !car.tow); } } }
    for (const o of tows) if (o.back && o !== car.tow && Math.hypot(o.x - car.p.x, o.z - car.p.z) > 70) { o.back = false; o.park(...o.s.home); }
    drawWinch(dt); const up = rot(car.q, { x: 0, y: 1, z: 0 }).y; st.flip = up < .35 && Math.abs(car.speed) < 2 ? st.flip + dt : 0; if (st.flip > 1.2) { say(touch ? 'Auto leży. Dotknij „Na koła”' : 'Auto leży. Naciśnij R'); st.flip = -2; }
    // wlot powietrza pod wodą gasi silnik; po chwili auto samo wraca na brzeg, więc nigdzie nie da się utknąć
    if (car.dead) { if (!st.wet) { say(touch ? 'Silnik zalany! Dotknij „Na koła”, wrócisz na brzeg' : 'Silnik zalany! Naciśnij R, wrócisz na brzeg', 4500); hint('br'); } st.wet = (st.wet || 0) + dt; if (st.wet > 6) { recover(); say('Auto wyciągnięte na brzeg', 2200); } }
    else { st.wet = 0; if (car.air < .16 && car.wade > .2) { if ((st.warn || 0) <= 0) { say('Woda sięga wlotu powietrza. Cofnij!', 1800); st.warn = 4; } } st.warn = Math.max(0, (st.warn || 0) - dt); }
  }
  // zdjęcie: auto stoi w kółku, kamera sama odwraca się w stronę widoku, błysk i gotowe
  function photo(g, d, dt) { if (d > 5.5 || Math.abs(car.speed) > 1.2) { if (!st.pose?.hold) st.pose = null; return false; } if (!st.pose || st.pose.g.x !== g.x) st.pose = { t: 0, g }; st.pose.t += dt; if (st.pose.t < 1.2) return false; const pic = shot(), f = $('flash'); st.pose.hold = 1.1; f.style.backgroundImage = `url(${pic})`; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); snd.thump(.6); return true; }
  const hint = b => { const e = $(b); if (!e) return; e.classList.add('hint'); setTimeout(() => e.classList.remove('hint'), 4500); };
  const LITTER = [[.5, .34, .17], [.62, .43, .18], [.42, .3, .17], [.7, .55, .22]], SPLASH = [.86, .93, .97], r1 = () => Math.random() - .5;
  function spray(dt) {
    const sp = Math.abs(car.speed), n = QUAL[opt.gfx].dust;
    const fw = rot(car.q, { x: 0, y: 0, z: 1 });
    for (const w of car.wheels) { if (!w.ground) continue; const wet = w.gy < -.05, S = SURFACES[wet ? 6 : w.surf], k = clamp(sp / 16) + clamp((w.slip - 1) / 2) * clamp(Math.abs(w.om) / 14), mud = w.surf === SURF.mud || w.surf === SURF.bog || wet, r = () => Math.random() - .5, over = w.om * car.s.R - car.speed;
      // buksujące koło wyrzuca grudy do tyłu (na wstecznym do przodu)
      if ((mud || S.deep > .1) && Math.abs(over) > 1 && Math.random() < clamp(Math.abs(over) / 6, .3, 1) * dt * 42 * n) { const b = -Math.sign(over), q = Math.min(Math.abs(over), 11); for (let i = 0; i < 3; i++) { const v = q * (.25 + Math.random() * .45); parts.emit(w.c.x + fw.x * b * .3 + r() * .25, (wet ? 0 : w.gy) + .12, w.c.z + fw.z * b * .3 + r() * .25, fw.x * b * v + r() * 1.3, 1.4 + v * .55 + Math.random() * 1.6, fw.z * b * v + r() * 1.3, S.dust, .07 + Math.random() * .13, .95, wet ? .5 : .95, 9); } }
      if (Math.random() > k * S.dustAmt * dt * 34 * n) continue;
      if (mud) for (let i = 0; i < 3; i++) parts.emit(w.c.x + r() * .4, (wet ? 0 : w.gy) + .15, w.c.z + r() * .4, car.v.x * .35 + r() * 3.5, 2 + Math.random() * 3.2, car.v.z * .35 + r() * 3.5, S.dust, wet ? .07 : .11, .9, wet ? .6 : .95, 9); else parts.emit(w.c.x + r() * .4, w.gy + .2, w.c.z + r() * .4, car.v.x * .2 + r() * 1.6, .5 + Math.random(), car.v.z * .2 + r() * 1.6, S.dust, .95 + Math.random() * .8, 1.5 + Math.random(), .5 * S.dustAmt * clamp(k + .2), -.1);
      // śnieg sypie się płatkami, ze ściółki lecą liście
      if (w.surf === SURF.snow && !wet) for (let i = 0; i < 2; i++) parts.emit(w.c.x + r() * .5, w.gy + .15, w.c.z + r() * .5, car.v.x * .3 + r() * 2.4, 1.2 + Math.random() * 2, car.v.z * .3 + r() * 2.4, [.97, .98, 1], .05 + Math.random() * .06, 1.3, .9, 6);
      if ((w.surf === SURF.forest || w.surf === SURF.grass && Math.random() < .3) && !wet) parts.emit(w.c.x + r() * .5, w.gy + .12, w.c.z + r() * .5, car.v.x * .35 + r() * 2.6, 1 + Math.random() * 1.8, car.v.z * .35 + r() * 2.6, w.surf === SURF.forest ? LITTER[Math.random() * 4 | 0] : [.5, .55, .28], .08 + Math.random() * .06, 2.4, .95, 1.4, LISC); }
    // rozbryzgi: ściany wody spod przednich kół i mgiełka za autem
    if (car.wade > .02 || car.depth > .12 && car.wheels.some(w => w.c.y - car.s.R < -.1)) { const q = clamp((sp - 1) / 7), L = Math.hypot(fw.x, fw.z) || 1, X = fw.x / L, Z = fw.z / L, sg = Math.sign(car.speed) || 1; if (Math.random() < q * dt * 46 * n) for (const e of [-1, 1]) { const w = car.wheels[(sg > 0 ? 0 : 2) + (e < 0 ? 1 : 0)], x = w.c.x + X * sg * .4 + Z * e * .25, z = w.c.z + Z * sg * .4 - X * e * .25; if (ter.height(x, z) > -.05) continue; for (let i = 0; i < 3; i++) { const v = q * (2 + Math.random() * 3.5); parts.emit(x, .05, z, car.v.x * .75 + Z * e * v, 1.2 + q * 3.4 * Math.random(), car.v.z * .75 - X * e * v, SPLASH, .025 + Math.random() * .055, .9, .8, 9); } parts.emit(x, .15, z, car.v.x * .55 + Z * e * q * 2.4, .9 + q * 1.4, car.v.z * .55 - X * e * q * 2.4, SPLASH, .5 + Math.random() * .5, .7, .34 * q, 2.2, MIST); } }
    // dym z rury: bieg jałowy ledwo widać, pełny gaz diesla daje ciemny obłok
    st.puff = (st.puff || 0) + dt * (car.dead ? 0 : 5 + car.throttle * 17) * n; if (st.puff > 1) { st.puff = 0; const L = LOOK[st.car].tail, D = /explorer|defender|j33p/.test(st.car), e = rot(car.q, { x: -.55, y: .34 - car.s.H, z: L[1] + .25 }), y = car.p.y + e.y, v = .5 + car.throttle * 1.6, q = D ? .52 - car.throttle * .3 : .72; if (y > .06) parts.emit(car.p.x + e.x, y, car.p.z + e.z, car.v.x * .6 - fw.x * v + r1() * .3, .25 + Math.random() * .35, car.v.z * .6 - fw.z * v + r1() * .3, [q, q, q * 1.03], .2 + Math.random() * .1, 1.2 + Math.random() * .8, (D ? .24 : .13) + car.throttle * (D ? .42 : .16), -.35, SMOKE); }
    // iskry, gdy podwozie szoruje o skałę
    if (car.scrape) { const c = car.scrape; car.scrape = null; if (Math.random() < clamp(c.v / 3) * dt * 60 * n) for (let i = 0; i < 2 + c.v; i++) parts.emit(c.x + r1() * .2, c.y + .04, c.z + r1() * .2, car.v.x * .5 + r1() * 3.5, .6 + Math.random() * 2.4, car.v.z * .5 + r1() * 3.5, [1, .7, .3], .035 + Math.random() * .035, .35 + Math.random() * .35, 1, 7, SPARK); if (Math.random() < dt * 14 * n) parts.emit(c.x, c.y + .1, c.z, r1(), .5, r1(), [.62, .59, .55], .5, .8, .3, -.1, PUFF); }
    const mud = car.wheels.filter(w => w.ground && (w.surf === SURF.mud || w.surf === SURF.bog)).length / 4, dst = car.wheels.some(w => w.surf === SURF.sand || w.surf === SURF.road) ? .0012 : 0; dirt.value = clamp(dirt.value + dt * (mud * .05 + dst) * clamp(sp / 8) - (car.depth > .05 ? dt * .12 : 0), 0, 1);
  }

  // przewrócony płot: trochę hamuje, leci parę drzazg
  function smash(o, sp) { const f = o.k === 'plot', k = 1 - (f ? .06 : .01) * 1600 / car.s.MASS; car.v.x *= k; car.v.z *= k; snd.thump(f ? 1.8 + Math.min(sp, 12) * .2 : .8); for (let i = 0; i < (f ? 9 : 2); i++) parts.emit(o.x + (Math.random() - .5) * 2, o.y + .3 + Math.random() * .6, o.z + (Math.random() - .5) * 2, car.v.x * .5 + (Math.random() - .5) * 3, 1 + Math.random() * 2.5, car.v.z * .5 + (Math.random() - .5) * 3, f ? [.5, .38, .25] : [.6, .5, .4], .07 + Math.random() * .1, .9, .95, 9); }
  // drzewka i krzaki: łamią się z trzaskiem, grube drzewa trzęsą się po uderzeniu
  const litter = (x, y, z, n, h, c) => { for (let i = 0; i < n * QUAL[opt.gfx].dust; i++) parts.emit(x + (Math.random() - .5) * 2.6, y + h * (.4 + Math.random() * .7), z + (Math.random() - .5) * 2.6, (Math.random() - .5) * 2.4, -.2 + Math.random(), (Math.random() - .5) * 2.4, c, .09 + Math.random() * .07, 2.2 + Math.random() * 1.6, .95, .55, LISC); }, LEAF = [[.3, .4, .22], [.36, .46, .26], [.6, .66, .3], [.48, .55, .25], [.45, .36, .26]];
  const leafOf = o => LEAF[o.kind > 4 ? [0, 2, 3][o.kind - 5] : o.kind];
  car.fell = (h, v) => { const o = h.tree; if (!o || h.r < 0) return; plants.trees.fall(o, Math.atan2(car.v.x, car.v.z), v); snd.thump(2 + Math.min(v, 12) * .25); try { snd.play1('stone', .5, .5); } catch {} litter(o.x, o.y, o.z, 14, 3 * o.s, leafOf(o)); };
  let bumpT = 0; car.bump = (h, v) => { if (st.clock - bumpT < .4 || v < 1.5) return; bumpT = st.clock; st.jolt = Math.min(v * .035, .4); const o = h.tree; if (o) { plants.trees.shake(o.x, o.z, Math.min(v * .28, 2.6)); litter(o.x, o.y, o.z, 5 + v * 2, 5 * o.s, leafOf(o)); } };
  function step(dt) {
    st.clock += dt; const run = st.mode === 'play';
    if (run) { const o = i => keys[i] || pad[i] ? 1 : 0; inp.gas = o('G'); inp.brake = o('B'); inp.rev = o('Bk'); inp.steer = o('L') - o('Rr'); inp.hand = !!st.hand; const gp = navigator.getGamepads?.()[0]; if (gp) { const x = gp.axes[0]; if (Math.abs(x) > .12) inp.steer = -x; inp.gas = Math.max(inp.gas, gp.buttons[7]?.value || 0); inp.brake = Math.max(inp.brake, gp.buttons[6]?.value || 0); inp.rev = Math.max(inp.rev, gp.buttons[4]?.value || 0); const hb = !!gp.buttons[0]?.pressed; if (hb && !st.gpH) setHand(!st.hand); st.gpH = hb; } if (st.hand && (inp.gas || inp.rev) && (st.hw = (st.hw || 0) + dt) > .6) { st.hw = -5; hint('H'); say('Zaciągnięty ręczny. Wciśnij „Ręczny”, żeby zwolnić', 2200); } } else { inp.gas = inp.brake = inp.rev = inp.steer = 0; inp.hand = true; }
    if (run) car.update(dt, inp); if (car.hit > 1.5 && run) snd.thump(car.hit); if (run) { rules(dt); spray(dt); breaks.tick(car, dt, smash); plants.press(car, o => litter(o.x, o.y, o.z, 4, .5, [.55, .5, .32])); } plants.trees.fallen(car.p, dt);
    const m = model.root; m.position.set(car.p.x, car.p.y, car.p.z); m.quaternion.set(car.q.x, car.q.y, car.q.z, car.q.w); const bay = inRoom() && room; if (bay) { m.position.set(0, car.s.H, 0); m.quaternion.identity(); }
    // przy szybkim obrocie szprychy w kolejnych klatkach trafiają w to samo miejsce i koło wygląda, jakby stało; dlatego na ekranie ma ograniczony krok
    car.wheels.forEach(w => { w.rot = ((w.rot || 0) + clamp((w.ang - (w.seen ?? w.ang)), -.43, .43)) % 6.28318; w.seen = w.ang; });
    if (model.id === st.car) car.wheels.forEach((w, i) => { const o = model.wheels[i]; o.visible = !(bay && !i && lobby.focus === 2); o.position.set(w.x, bay ? car.s.REST : lerp(o.position.y, w.y - (w.flat || 0), w.surf === SURF.asphalt ? 1 : .8), w.z); FLAT[i].r.value.set(car.s.R, bay ? .012 : w.ground ? w.flat || 0 : 0); FLAT[i].n.value.set(w.n.x, w.n.y, w.n.z); o.rotation.set(bay ? 0 : w.rot, i < 2 && !bay ? car.steer : 0, 0); });
    for (const o of tows) { o.look.g.visible = Math.hypot(o.x - cp.x, o.z - cp.z) < 260; if (o.look.g.visible) o.look.place(o); } { const o = car.tow, r = !!o?.s.rope && !bay; line.m.visible = r; if (r) { const h = o.hook(car), e = o.eye(); line.set({ x: car.p.x + h.x, y: car.p.y + h.y, z: car.p.z + h.z }, { x: e.x, y: o.y + .55, z: e.z }, o.s.len); } }
    under.tick(car, car.wheels.map((w, i) => bay ? car.s.REST : model.id === st.car ? model.wheels[i].position.y : w.y), dt, bay || !run);
    const f = rot(car.q, { x: 0, y: 0, z: 1 }); trk(car, f.x, f.z);
    if (blob.visible && !bay) { ter.normal(car.p.x, car.p.z, blobN); const h = ter.height(car.p.x, car.p.z); blobF.set(f.x, f.y, f.z).cross(blobN).normalize(); blobM.makeBasis(blobF.clone().negate(), blobN, blobF.clone().negate().cross(blobN)); blob.quaternion.setFromRotationMatrix(blobM); blob.position.set(car.p.x, h + .05, car.p.z); blob.material.opacity = clamp(1.3 - (car.p.y - h) * .35); } parts.tick(dt, .7 + Math.sin(st.clock * .3) * .5); camera(dt); water.tick(st.clock); { const w = plants.trees.wind; w.uT.value = st.clock; w.uHit.value.w += dt; } grass(tt.copy(m.position).lerp(cp, .3), st.clock); ground.userData.lod(car.p); patch.follow(car.p); plants.cull(cp); sky.follow(m.position, cam.position, st.clock); tail.color.setHex(0xff2a12); tail.intensity = (inp.brake || inp.rev && car.speed > 1.2) && run ? 3 : st.lights ? 1 : 0; snd.tick(car, Math.abs(car.speed), !run || car.dead, st.car); { const w = clamp(car.depth * 6) * (car.p.y < WATER + 1.4 ? 1 : 0); water.car(car.p.x, car.p.z, Math.abs(car.speed), w, f.x * (car.speed < 0 ? -1 : 1), f.z * (car.speed < 0 ? -1 : 1)); } if (run) hud(dt);
  }
  function size() { const w = innerWidth, h = innerHeight; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); parts.m.uniforms.uH.value = h * dpr; }
  car.use(first, tuneOf(first)); dress(firstModel); if (wantKit(first)) ready = kitP.catch(e => { console.error(e); });
  addEventListener('resize', size); size(); setTime('sunset'); setGfx(opt.gfx);
  addEventListener('contextmenu', e => e.preventDefault());
  if (saved?.p) { restore(saved); st.slot = saved.slot ?? null; } else lobby.latest() ? restore(lobby.latest()) : spawn(0);
  const leave = () => { if (st.mode === 'play') { save(true); for (const k in keys) keys[k] = 0; for (const k in pad) pad[k] = 0; } };
  window.claude?.hot?.snapshot?.(() => ({ ...state(), slot: st.slot }));
  let last = 0, acc = 0, cnt = 0, slow = 0;
  const frame = n => { requestAnimationFrame(frame); if (window.game.hold) { last = n; return; } const dt = Math.min((n - last) / 1000, .05); last = n; if (dt <= 0 || document.hidden) return; step(dt); R.render(view(), cam); acc += dt; if (++cnt === 45) { const a = acc / 45; slow = a > .027 ? slow + 1 : 0; if (slow > 1 && dpr > .8 && opt.gfx === 'mid') { dpr = Math.max(.8, dpr * .85); size(); slow = 0; } acc = cnt = 0; } };
  window.game = { st, tows, tow, setGfx, car, step, R, scene, cam, keys, setTime, play, road, ter, model, recover, plants, props, sites, choose, advance, winch, goal, snd, opt, lobby, back, leave, menu, save, spawn, drive, dirt, draw: () => R.render(view(), cam) }; step(1 / 60); R.render(scene, cam); requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); snd.c?.suspend(); } else snd.c?.resume(); });
  lobby.open(); window.BezdrozaApp?.ready(); warm(st.car);
}
const boot = s => init(s && s.p ? s : null).catch(e => { console.error(e); $('go').textContent = 'Nie udało się wczytać gry. Odśwież stronę.'; });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
