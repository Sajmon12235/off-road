import * as T from 'three';
import { Terrain, SURFACES, SURF, HALF, WATER, clamp, lerp } from './terrain.js';
import { Car, CARS, PARTS, STOCK, fixTune, rating, rot, tuned } from './physics.js';
import { TIMES, detailTexture, buildTerrain, buildPlants, buildGrass, buildWater, buildSky, see } from './world.js';
import { dust, tracks, Sound } from './effects.js';
import { buildRoom, loadParts } from './garage.js';
import { Lobby, store } from './lobby.js';

const $ = i => document.getElementById(i);
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window; if (touch) document.body.classList.add('touch');
const canvas = $('c'), R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping;
let dpr = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2);
const QUAL = {
  low:  { name: 'Niska',   dpr: .7,  shadow: 0,    grass: .15, view: 330, dust: .4 },
  mid:  { name: 'Średnia', dpr: 1.2, shadow: 1024, grass: .5,  view: 560, dust: .65 },
  high: { name: 'Wysoka',  dpr: 2,   shadow: 2048, grass: 1,   view: 900, dust: 1 },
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
  wrangler: { file: 'wrangler.json', lamp: [.5, .33, 1.72], tail: [.35, -2.2], eye: [0, .95, .6] },
};
const tx = (u, srgb) => new T.TextureLoader().loadAsync(u).then(t => { t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; });
async function skin(n, light = 1) {
  const [map, mr, nm] = await Promise.all([tx(n + '_color.webp', true), tx(n + '_mr.webp'), tx(n + '_normal.webp')]);
  const mat = muddy(new T.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, metalness: 1, roughness: 1, normalMap: nm, normalScale: new T.Vector2(1, -1), alphaTest: .4, side: T.DoubleSide }));
  mat.color.setScalar(light); return mat;
}
function muddy(mat) {
  mat.onBeforeCompile = s => { s.uniforms.uM = dirt; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform float uM;float mudK;').replace('#include <map_fragment>', '#include <map_fragment>\n{vec3 p=vO*7.;float n=sin(p.x*1.7+sin(p.z*2.3))*sin(p.y*2.1+sin(p.x*1.9))*sin(p.z*1.3+p.y)+.5*sin(p.x*6.1+p.y*3.)*sin(p.z*5.3-p.y*4.);mudK=smoothstep(-.25,.35,uM*1.7-vO.y*.95+n*.3-.35)*.88*smoothstep(0.,.1,uM);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.088,.052),mudK);}').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-mudK;roughnessFactor=mix(roughnessFactor,.85,mudK);'); };
  return mat;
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
  return { id, root, wheels, mats: own || [mat, wmat, glass].filter(Boolean) };
}

// ---------- start ----------
async function init(saved) {
  await load('Rzeźbienie terenu'); const ter = new Terrain().build(), det = detailTexture(); await load('Sadzenie lasu');
  scene.add(buildTerrain(ter, det)); const ground = scene.children.at(-1), plants = buildPlants(ter, scene), grass = buildGrass(ter, scene, 5200), water = buildWater(scene), sky = buildSky(scene, R); sky.u.uD.value = det;
  const wish = store.json('bezdroza-opcje').car, first = CARS[wish] ? wish : 'explorer';
  const rig = new T.Group(), models = {}, model = { root: rig, wheels: [], mats: [], id: null }; scene.add(rig);
  models[first] = loadCar(first, n => { $('go').textContent = `Auto ${(n / 1e6).toFixed(1)} MB`.replace('.', ','); }); const firstModel = await models[first]; await load('Rozgrzewanie silnika');
  const car = new Car(ter, first), road = ter.road, M = road.length; car.obst = plants.obst;
  const parts = dust(scene, 460), trk = tracks(scene, ter), snd = new Sound();
  const lamp = new T.SpotLight(0xfff0d0, 0, 120, .62, .6, 1.3), tail = new T.PointLight(0xff2a12, 0, 7, 1.6); lamp.target.position.set(0, -1.2, 16); model.root.add(lamp, lamp.target, tail);
  const glow = [.55, -.55].map(x => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,248,225,1)'); q.addColorStop(.25, 'rgba(255,235,190,.55)'); q.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(.8); s.userData.side = Math.sign(x); s.visible = false; model.root.add(s); return s; });

  // plama cienia pod autem, gdy prawdziwe cienie są wyłączone
  const blobC = document.createElement('canvas'); blobC.width = blobC.height = 64; { const g = blobC.getContext('2d'), q = g.createRadialGradient(32, 32, 6, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.62)'); q.addColorStop(.6, 'rgba(0,0,0,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const blob = new T.Mesh(new T.PlaneGeometry(3, 6.2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blobC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), blobN = new T.Vector3(), blobF = new T.Vector3(), blobM = new T.Matrix4(); blob.renderOrder = 2; scene.add(blob);
  // zmiana auta: fizyka od razu, wygląd po wczytaniu
  let envNow = null, ready = Promise.resolve(), kit = null, kitP = null, room = null;
  const tunes = store.json('bezdroza-tuning'), tuneOf = id => fixTune(tunes[id]);
  const inRoom = () => st.mode === 'menu' && lobby?.view === 'garage', view = () => inRoom() && room ? room.scene : scene;
  // montaż części: seryjne koła albo terenowe, do tego wahacze i amortyzatory
  const corners = [0, 1, 2, 3].map(() => { const c = { hub: new T.Group(), arm: new T.Group() }; rig.add(c.hub, c.arm); return c; });
  function needKit() { return kitP ??= loadParts(muddy).then(k => { kit = k; room?.stack(k.tire); fit(); shine(); }, e => { kitP = null; throw e; }); }
  function fit() {
    const t = car.s.tune2; model.wheels.forEach((w, i) => { const own = !!(t.tire && kit); w.children.forEach(o => { if (!o.userData.kit) o.visible = !own; }); if (kit) { const k = kit.set[i]; k.tire.userData.kit = true; if (own) { w.add(k.tire); k.tire.scale.setScalar(car.s.R); } else k.tire.removeFromParent(); if (t.susp) { corners[i].hub.add(k.hub); corners[i].arm.add(k.arm); } else { k.hub.removeFromParent(); k.arm.removeFromParent(); } } });
    model.part?.children.forEach(o => { if (o.userData.axle) o.visible = !(t.susp && kit); }); kit?.paint(t.rim);
  }
  const wantKit = id => { const t = tuneOf(id); return t.tire || t.susp ? needKit() : null; };
  function tune(id, ch) {
    tunes[id] = fixTune({ ...tuneOf(id), ...ch }); store.set('bezdroza-tuning', JSON.stringify(tunes)); if (id !== st.car) return; const y = yawOf(); car.use(id, tunes[id]); car.place(car.p.x, car.p.z, y); st.t = -1; settle(); fit();
    const n = wantKit(id); if (n) ready = Promise.all([models[id], n]).then(() => {}, e => { console.error(e); if (!kit) { tunes[id] = { ...STOCK, eng: tunes[id].eng }; tune(id, {}); lobby.fail('Nie udało się wczytać części. Sprawdź połączenie i spróbuj ponownie.'); } });
  }
  const shine = () => { const g = inRoom() && room, e = g ? { env: room.env, k: .75 } : envNow; if (e) for (const x of [...model.mats, ...(kit ? kit.mats : [])]) { x.envMap = e.env; x.envMapIntensity = e.k * 1.3; } };
  function dress(m) { if (model.part) rig.remove(model.part); rig.add(m.root); Object.assign(model, { part: m.root, wheels: m.wheels, mats: m.mats, id: m.id }); const L = LOOK[m.id]; lamp.position.set(0, L.lamp[1] + .13, L.lamp[2] + .15); tail.position.set(0, ...L.tail); glow.forEach(g => g.position.set(L.lamp[0] * g.userData.side, L.lamp[1], L.lamp[2])); model.eye = L.eye; fit(); shine(); }
  const bestKey = () => 'bezdroza-best' + (st.car === 'explorer' ? '' : '-' + st.car);
  function useCar(id) {
    if (!CARS[id]) id = 'explorer'; if (st.car === id) return; const old = model.id; st.car = opt.car = id; car.use(id, tuneOf(id)); st.best = +store.get(bestKey()) || 0; saveOpt(); models[id] ??= loadCar(id);
    ready = Promise.all([models[id], wantKit(id)]).then(([m]) => { if (st.car === id) dress(m); }, e => { console.error(e); delete models[id]; if (st.car === id) { const y = yawOf(); useCar(old); car.place(car.p.x, car.p.z, y); lobby.fail(); } });
  }
  function swapCar(id) { const y = yawOf(); useCar(id); car.place(car.p.x, car.p.z, y); st.t = -1; settle(); }

  // bramki
  const GN = 12, gates = [], pole = new T.CylinderGeometry(.09, .09, 5, 8), red = new T.MeshStandardMaterial({ color: 0xc23a22, roughness: .7, side: T.DoubleSide }), dim = new T.MeshStandardMaterial({ color: 0xe9e0cc, roughness: .8, side: T.DoubleSide });
  for (let i = 0; i < GN; i++) { const k = Math.round(i / GN * M) % M, a = road[k], b = road[(k + 3) % M], yaw = Math.atan2(b.x - a.x, b.z - a.z), g = new T.Group(), S = [];
    for (const s of [-1, 1]) { const x = a.x + Math.cos(yaw) * 5 * s, z = a.z - Math.sin(yaw) * 5 * s, y = ter.height(x, z), p = new T.Mesh(pole, red), f = new T.Mesh(new T.PlaneGeometry(1.1, 3.4, 5, 1), red); p.position.set(x, y + 2.3, z); f.geometry.translate(.6, 0, 0); const q = f.geometry.attributes.position; for (let n = 0; n < q.count; n++) q.setZ(n, Math.sin(q.getX(n) * 4) * .13); f.geometry.computeVertexNormals(); f.position.set(x, y + 3, z); f.rotation.y = yaw + (s < 0 ? Math.PI : 0); p.castShadow = f.castShadow = true; g.add(p, f); S.push(p, f); }
    scene.add(g); gates.push({ k, x: a.x, z: a.z, y: a.y, yaw, S }); }
  const beam = new T.Mesh(new T.CylinderGeometry(4.6, 4.6, 60, 28, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;void main(){gl_FragColor=vec4(1.,.42,.22,.34*pow(1.-h,2.2));}' })); scene.add(beam);

  const opt = Object.assign({ yaw: 2.4, pitch: .22, dist: 11, cam: 0, sound: true }, store.json('bezdroza-opcje'));
  if (opt.v !== 2) { opt.v = 2; opt.dist = 11; opt.pitch = .22; }          // wersja 1.2: auto tak duże jak w lobby
  if (!QUAL[opt.gfx]) opt.gfx = opt.eco ? 'low' : touch ? 'mid' : 'high'; delete opt.eco;
  if (!(opt.cam in [0, 1, 2])) opt.cam = 0;
  const saveOpt = () => store.set('bezdroza-opcje', JSON.stringify(opt));
  const st = { car: first, mode: 'menu', time: 'sunset', lights: false, next: 0, first: 0, t: -1, best: 0, clock: 0, flip: 0, ox: 0, oy: 0, oT: 9, km: 0, play: 0, slot: null, auto: 0 };
  st.best = +store.get(bestKey()) || 0;
  const mark = () => { gates.forEach((g, i) => g.S.forEach(m => m.material = i === st.next ? red : dim)); const g = gates[st.next]; beam.position.set(g.x, g.y + 28, g.z); };
  const fmt = s => `${s / 60 | 0}:${(s % 60).toFixed(1).padStart(4, '0')}`.replace('.', ',');
  let msgT; const say = (t, ms = 1800) => { const m = $('msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), ms); };
  const yawOf = () => { const f = rot(car.q, { x: 0, y: 0, z: 1 }); return Math.atan2(f.x, f.z); };
  const PLACES = [['Łąki', 0, 60], ['Pustynia', 350, 95], ['Góry', 235, -395], ['Las', -330, -330], ['Bagna', -300, 405]];
  const nearRoad = (x, z) => { let b = 0, d = 1e9; road.forEach((r, i) => { const e = Math.hypot(r.x - x, r.z - z); if (e < d) { d = e; b = i; } }); return b; };
  function spawn(n) { const i = (nearRoad(PLACES[n][1], PLACES[n][2]) + M - 14) % M, a = road[i], b = road[(i + 3) % M]; car.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z)); st.next = st.first = gates.reduce((q, g, k) => (g.k - i + M) % M < (gates[q].k - i + M) % M ? k : q, 0); st.t = -1; st.km = st.play = 0; dirt.value = .08; mark(); settle(); opt.yaw = yawOf() + Math.PI; }
  function settle() { const k = inp.hand; inp.gas = inp.brake = inp.steer = 0; inp.hand = true; for (let i = 0; i < 90; i++) car.update(1 / 60, inp); inp.hand = k; snapCam(); }
  const state = () => ({ car: st.car, time: st.time, p: [car.p.x, car.p.z, yawOf()], next: st.next, first: st.first, t: st.t, d: dirt.value, km: st.km, play: st.play, low: car.low, lights: st.lights });
  function restore(s) { useCar(s.car); car.place(s.p[0], s.p[1], s.p[2]); st.next = clamp(s.next | 0, 0, GN - 1); st.first = clamp(s.first | 0, 0, GN - 1); st.t = +s.t; dirt.value = +s.d || 0; st.km = +s.km || 0; st.play = +s.play || 0; car.low = !!s.low; $('bl').setAttribute('aria-pressed', car.low); setTime(s.time in TIMES ? s.time : 'sunset'); setLights(!!s.lights); mark(); settle(); opt.yaw = yawOf() + Math.PI; }
  function shot() { try { cam.updateMatrixWorld(); R.render(view(), cam); const c = document.createElement('canvas'), s = canvas, w = Math.min(s.width, s.height * 1.6), h = w / 1.6; c.width = 192; c.height = 120; c.getContext('2d').drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 192, 120); return c.toDataURL('image/jpeg', .72); } catch { return ''; } }
  function save(pic) { if (st.slot == null) return; lobby.put(st.slot, { ...state(), ts: Date.now(), ...(pic ? { pic: shot() } : {}) }); st.auto = 0; }
  function recover() {
    const p = car.p, n = ter.normal(p.x, p.z, {}); if (ter.height(p.x, p.z) > .1 && n.y > .8 && plants.clear(p.x, p.z)) car.place(p.x, p.z, yawOf());
    else { const b = nearRoad(p.x, p.z), a = road[b], c = road[(b + 3) % M]; car.place(a.x, a.z, Math.atan2(c.x - a.x, c.z - a.z)); say('Z powrotem na drodze'); } snapCam();
  }
  function setTime(id) { st.time = id; const e = sky.set(id); envNow = e; shine(); water.mesh.material.envMap = e.env; water.mesh.material.envMapIntensity = e.k * 1.4; const P = TIMES[id]; parts.lit.value.set(P.sun).lerp(new T.Color(1, 1, 1), .35).multiplyScalar(id === 'night' ? .12 : .95).add(new T.Color(P.sky).multiplyScalar(.25)); setLights(id === 'night'); lobby?.marks(); }
  function setLights(on) { st.lights = on; lamp.intensity = on ? 260 : 0; tail.intensity = on ? 1 : 0; glow.forEach(g => g.visible = on); lobby?.marks(); }
  function setLow(on) { car.low = on; $('bl').setAttribute('aria-pressed', on); say(on ? 'Reduktor: więcej siły, do 40 km/h' : 'Zwykłe przełożenie'); }

  // ---------- sterowanie ----------
  const keys = {}, inp = { gas: 0, brake: 0, steer: 0, hand: false }, pad = {};
  const map = { KeyW: 'G', ArrowUp: 'G', KeyS: 'B', ArrowDown: 'B', KeyA: 'L', ArrowLeft: 'L', KeyD: 'Rr', ArrowRight: 'Rr', Space: 'H' };
  addEventListener('keydown', e => { if (st.mode !== 'play') { if (e.code === 'Escape') back(); return; } if (map[e.code]) { keys[map[e.code]] = 1; e.preventDefault(); } if (e.repeat) return; ({ KeyC: camNext, KeyR: recover, KeyF: () => setLow(!car.low), KeyL: () => setLights(!st.lights), Escape: menu, KeyQ: () => zoom(1.15), KeyE: () => zoom(1 / 1.15) })[e.code]?.(); });
  addEventListener('keyup', e => { if (map[e.code]) keys[map[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in pad) pad[k] = 0; });
  for (const id of ['L', 'Rr', 'G', 'B', 'H']) { const b = $(id), set = v => e => { e.preventDefault(); pad[id] = v; b.classList.toggle('on', !!v); if (v) try { b.setPointerCapture(e.pointerId); } catch {} }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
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
  function back() { if (st.mode === 'play') { menu(); return true; } return lobby.back(); }
  function play() { st.mode = 'play'; $('hud').hidden = false; $('menu').hidden = true; try { snd.start(); } catch {} st.ox = st.oy = 0; snapCam(); canvas.focus({ preventScroll: true }); if (st.t < 0) say('Czas ruszy na pierwszej bramce', 2600); }
  function setGfx(id) { const q = QUAL[opt.gfx = id]; sky.shadows(q.shadow); blob.visible = !q.shadow; plants.range(q.view); grass.amount(q.grass); dpr = id === 'low' ? q.dpr : Math.min(devicePixelRatio || 1, q.dpr); size(); saveOpt(); }
  $('bm').onclick = menu; $('bc').onclick = camNext; $('br').onclick = recover; $('bl').onclick = () => setLow(!car.low);
  snd.on = opt.sound;
  const lobby = new Lobby({
    cars: CARS, parts: PARTS, tuneOf, tune, stats: (id, stock) => rating(tuned(id, stock ? STOCK : tuneOf(id))), garage(on) { if (on) { dirt.value = 0; needKit().catch(e => { console.error(e); lobby.fail('Nie udało się wczytać części. Sprawdź połączenie i spróbuj ponownie.'); }); if (!room) { room = buildRoom(R); if (kit) room.stack(kit.tire); } } (on ? room.scene : scene).add(rig); st.ox = st.oy = 0; shine(); snapCam(); }, swapCar, useCar, times: TIMES, places: PLACES.map(p => p[0]), touch, state: () => ({ car: st.car, time: st.time, lights: st.lights, sound: opt.sound, gfx: opt.gfx, slot: st.slot }),
    setTime, setLights, setSound: v => { snd.on = opt.sound = v; saveOpt(); }, quals: QUAL, setGfx, spawn, restore, play,
    begin(slot) { ready.then(() => { if (st.mode === 'play') return; st.slot = slot; step(1 / 60); if (slot != null) save(true); play(); }); }, forget() { st.slot = null; },
  });

  // ---------- kamera ----------
  const cp = new T.Vector3(), ct = new T.Vector3(), tp = new T.Vector3(), tt = new T.Vector3(); let snap = true, cy = 0; function snapCam() { snap = true; }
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
    if (snap) { cp.copy(tp); ct.copy(tt); snap = false; } else { cp.x = tp.x; cp.z = tp.z; cp.y = lerp(cp.y, tp.y, 1 - Math.exp(-dt * 7)); ct.x = tt.x; ct.z = tt.z; ct.y = lerp(ct.y, tt.y, 1 - Math.exp(-dt * 10)); if (mode === 2) { cp.copy(tp); ct.copy(tt); } }
    if (mode < 2 && !(inRoom() && room)) { let g = -99; for (let k = 0; k < 9; k++) { const f = 1 - k * .1; g = Math.max(g, (ter.height(lerp(p.x, cp.x, f), lerp(p.z, cp.z, f)) + .55 - p.y) / f + p.y); } cp.y = Math.max(cp.y, g, WATER + .5); }
    cam.up.set(0, 1, 0); if (mode === 2) cam.up.applyQuaternion(q); cam.position.copy(cp); cam.lookAt(ct); const F = (wide ? 70 : 56) + (mode ? Math.min(Math.abs(car.speed), 35) * .35 : 0); if (Math.abs(cam.fov - F) > .1) { cam.fov = F; cam.updateProjectionMatrix(); }
    const side = lob && lobby?.view !== 'main' && cam.aspect > 1.2;          // w podmenu auto stoi po prawej, obok przycisków
    if (side !== !!cam.view?.enabled) side ? cam.setViewOffset(100, 100, -20, 0, 100, 100) : cam.clearViewOffset(); if (cam.aspect !== innerWidth / innerHeight) { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); see.value.copy(p); see.value.y += .3; see.value.applyMatrix4(cam.matrixWorldInverse); if (mode === 2) see.value.z = 0;
  }

  // ---------- mapa ----------
  const base = document.createElement('canvas'); base.width = base.height = 512; { const g = base.getContext('2d'), im = g.createImageData(512, 512), K = [[96, 112, 56], [214, 170, 108], [132, 122, 110], [88, 66, 46]]; for (let j = 0, k = 0; j < 512; j++) for (let i = 0; i < 512; i++, k += 4) { const x = (i + .5) / 512 * HALF * 2 - HALF, z = (j + .5) / 512 * HALF * 2 - HALF, q = ter.idx(x, z) * 4, h = ter.height(x, z), sh = clamp(1 + (h - ter.height(x + 5, z + 5)) * .09, .6, 1.4), sn = ter.x[q] / 255; for (let c = 0; c < 3; c++) { let v = 0; for (let m = 0; m < 4; m++) v += K[m][c] * ter.w[q + m] / 255; v = lerp(v, 238, sn) * sh; if (h < 0) v = [58, 104, 116][c]; im.data[k + c] = v; } im.data[k + 3] = 255; } g.putImageData(im, 0, 0); g.strokeStyle = '#fff3d6'; g.lineWidth = 3; g.beginPath(); road.forEach((r, i) => g[i ? 'lineTo' : 'moveTo']((r.x + HALF) / HALF * 256, (r.z + HALF) / HALF * 256)); g.closePath(); g.stroke(); }
  const mg = $('map').getContext('2d'), k = 512 / (HALF * 2), Z = 1.75;
  function minimap() {
    mg.fillStyle = '#6d6250'; mg.fillRect(0, 0, 256, 256); mg.save(); mg.translate(128, 128); mg.scale(Z, Z); mg.drawImage(base, -(car.p.x + HALF) * k, -(car.p.z + HALF) * k); mg.restore();
    const g = gates[st.next]; let dx = (g.x - car.p.x) * k * Z, dz = (g.z - car.p.z) * k * Z; const l = Math.hypot(dx, dz); if (l > 108) { dx *= 108 / l; dz *= 108 / l; } mg.fillStyle = '#d8432b'; mg.strokeStyle = '#fff'; mg.lineWidth = 4; mg.beginPath(); mg.arc(128 + dx, 128 + dz, 11, 0, 7); mg.fill(); mg.stroke();
    mg.save(); mg.translate(128, 128); mg.rotate(Math.PI - yawOf()); mg.fillStyle = '#fff'; mg.strokeStyle = '#2a241a'; mg.beginPath(); mg.moveTo(0, -17); mg.lineTo(12, 13); mg.lineTo(0, 6); mg.lineTo(-12, 13); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  }
  let hudT = 0;
  function hud(dt) {
    const g = gates[st.next], a = Math.atan2(g.x - cam.position.x, g.z - cam.position.z), cd = cam.getWorldDirection(tt), rel = Math.atan2(cd.x, cd.z) - a; $('arr').setAttribute('transform', `rotate(${rel * 57.2958})`); if ((hudT += dt) < .08) return; hudT = 0;
    $('v').textContent = Math.round(Math.abs(car.speed) * 3.6); const s = car.wheels.find(w => w.ground); $('inf').textContent = `${car.depth > .1 ? 'Woda' : s ? SURFACES[s.gy < -.05 ? 6 : s.surf].name : 'W powietrzu'}, bieg ${car.gear < 0 ? 'R' : car.gear}`;
    $('dist').textContent = `${Math.round(Math.hypot(g.x - car.p.x, g.z - car.p.z))} m`; $('lap').textContent = st.t >= 0 ? `${fmt(st.t)}\nbramka ${(st.next - st.first + GN) % GN || GN}/${GN}` : st.best ? `rekord\n${fmt(st.best)}` : 'start';
    const f = rot(car.q, { x: 0, y: 0, z: 1 }), l = rot(car.q, { x: 1, y: 0, z: 0 }), u = rot(car.q, { x: 0, y: 1, z: 0 }), P = Math.asin(clamp(f.y, -1, 1)) * 57.3, Q = Math.atan2(l.y, u.y) * 57.3; $('ts').setAttribute('transform', `rotate(${-P})`); $('tf').setAttribute('transform', `rotate(${Q})`); $('tp').textContent = Math.round(P) + '°'; $('tr').textContent = Math.round(Math.abs(Q)) + '°'; minimap();
  }

  function rules(dt) {
    st.km += Math.abs(car.speed) * dt / 1000; st.play += dt; if ((st.auto += dt) > 8) save();
    if (st.t >= 0) st.t += dt; const g = gates[st.next];
    if (Math.hypot(g.x - car.p.x, g.z - car.p.z) < 6.5) { snd.ding(); if (st.t < 0) st.first = st.next; if (st.next === st.first) { if (st.t > 0) { const rec = !st.best || st.t < st.best; if (rec) { st.best = st.t; store.set(bestKey(), st.t); } say(`${rec ? 'Nowy rekord' : 'Okrążenie'}: ${fmt(st.t)}`, 4000); } else say('Start'); st.t = 0; } else say(`Bramka ${(st.next - st.first + GN) % GN}/${GN}`, 900); st.next = (st.next + 1) % GN; mark(); }
    const up = rot(car.q, { x: 0, y: 1, z: 0 }).y; st.flip = up < .35 && Math.abs(car.speed) < 2 ? st.flip + dt : 0; if (st.flip > 1.2) { say(touch ? 'Auto leży. Dotknij „Na koła”' : 'Auto leży. Naciśnij R'); st.flip = -2; }
    if (car.depth > .85) { st.wet = (st.wet || 0) + dt; if (st.wet > 1.6) { st.wet = 0; say('Silnik zalany'); recover(); } } else st.wet = 0;
  }
  function spray(dt) {
    const sp = Math.abs(car.speed), n = QUAL[opt.gfx].dust;
    for (const w of car.wheels) { if (!w.ground) continue; const wet = w.gy < -.05, S = SURFACES[wet ? 6 : w.surf], k = clamp(sp / 16) + clamp((w.slip - 1) / 2) * clamp(Math.abs(w.om) / 14), mud = w.surf === SURF.mud || wet; if (Math.random() > k * S.dustAmt * dt * 34 * n) continue; const r = () => Math.random() - .5;
      if (mud) for (let i = 0; i < 3; i++) parts.emit(w.c.x + r() * .4, (wet ? 0 : w.gy) + .15, w.c.z + r() * .4, car.v.x * .35 + r() * 3.5, 2 + Math.random() * 3.2, car.v.z * .35 + r() * 3.5, S.dust, wet ? .22 : .13, .9, wet ? .5 : .95, 9); else parts.emit(w.c.x + r() * .4, w.gy + .2, w.c.z + r() * .4, car.v.x * .2 + r() * 1.6, .5 + Math.random(), car.v.z * .2 + r() * 1.6, S.dust, .95 + Math.random() * .8, 1.5 + Math.random(), .5 * S.dustAmt * clamp(k + .2), -.1); }
    const mud = car.wheels.filter(w => w.ground && w.surf === SURF.mud).length / 4, dst = car.wheels.some(w => w.surf === SURF.sand || w.surf === SURF.road) ? .0012 : 0; dirt.value = clamp(dirt.value + dt * (mud * .05 + dst) * clamp(sp / 8) - (car.depth > .05 ? dt * .12 : 0), 0, 1);
  }

  function step(dt) {
    st.clock += dt; const run = st.mode === 'play';
    if (run) { const o = i => keys[i] || pad[i] ? 1 : 0; inp.gas = o('G'); inp.brake = o('B'); inp.steer = o('L') - o('Rr'); inp.hand = !!o('H'); const gp = navigator.getGamepads?.()[0]; if (gp) { const x = gp.axes[0]; if (Math.abs(x) > .12) inp.steer = -x; inp.gas = Math.max(inp.gas, gp.buttons[7]?.value || 0); inp.brake = Math.max(inp.brake, gp.buttons[6]?.value || 0); inp.hand ||= !!gp.buttons[0]?.pressed; } } else { inp.gas = inp.brake = inp.steer = 0; inp.hand = true; }
    if (run) car.update(dt, inp); if (car.hit > 1.5 && run) snd.thump(car.hit); if (run) { rules(dt); spray(dt); }
    const m = model.root; m.position.set(car.p.x, car.p.y, car.p.z); m.quaternion.set(car.q.x, car.q.y, car.q.z, car.q.w); const bay = inRoom() && room; if (bay) { m.position.set(0, car.s.H, 0); m.quaternion.identity(); }
    car.wheels.forEach((w, i) => { const y = bay ? car.s.REST : w.y, c = corners[i], g = c.arm.children[0], t = car.s.tune2; if (!t.susp || !g) return; const sg = Math.sign(w.x), x = w.x - sg * .06; c.hub.position.set(x, y, w.z); c.hub.rotation.y = i < 2 && !bay ? car.steer : 0; c.arm.position.set(x, car.s.REST, w.z); g.morphTargetInfluences[0] = y - car.s.REST; });
    if (model.id === st.car) car.wheels.forEach((w, i) => { const o = model.wheels[i]; o.visible = !(bay && !i && lobby.focus === 2 && car.s.tune2.susp); o.position.set(w.x, bay ? car.s.REST : lerp(o.position.y, w.y, .6), w.z); o.rotation.set(bay ? 0 : w.ang % 6.28318, i < 2 && !bay ? car.steer : 0, 0); });
    const f = rot(car.q, { x: 0, y: 0, z: 1 }); trk(car, f.x, f.z);
    if (blob.visible && !bay) { ter.normal(car.p.x, car.p.z, blobN); const h = ter.height(car.p.x, car.p.z); blobF.set(f.x, f.y, f.z).cross(blobN).normalize(); blobM.makeBasis(blobF.clone().negate(), blobN, blobF.clone().negate().cross(blobN)); blob.quaternion.setFromRotationMatrix(blobM); blob.position.set(car.p.x, h + .05, car.p.z); blob.material.opacity = clamp(1.3 - (car.p.y - h) * .35); } parts.tick(dt); camera(dt); water.tick(st.clock); grass(tt.copy(m.position).lerp(cp, .3), st.clock); ground.userData.lod(m.position); plants.cull(cp); sky.follow(m.position, cam.position, st.clock); tail.color.setHex(0xff2a12); tail.intensity = inp.brake && run ? 3 : st.lights ? 1 : 0; snd.tick(car, Math.abs(car.speed), !run); if (run) hud(dt);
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
  window.game = { st, car, step, R, scene, cam, keys, setTime, play, road, ter, model, recover, gates, opt, lobby, back, leave, menu, save, spawn, draw: () => R.render(view(), cam) }; step(1 / 60); R.render(scene, cam); requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); snd.c?.suspend(); } else snd.c?.resume(); });
  lobby.open(); window.BezdrozaApp?.ready();
}
const boot = s => init(s && s.p ? s : null).catch(e => { console.error(e); $('go').textContent = 'Nie udało się wczytać gry. Odśwież stronę.'; });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
