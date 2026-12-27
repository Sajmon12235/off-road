// Otwarty świat: miejsca na mapie, ich budowle i misje.
import * as T from 'three';
import { HALF, SPOTS, rng } from './terrain.js';
import { TOR } from './places.js';

// miejsce: [id, nazwa, x, z, budowla, czy ma stać w bagnie]
const SITES = [
  ['oboz', 'Obóz', 30, 20, 'camp'], ['wieza', 'Wieża widokowa', 170, 150, 'tower'], ['przystan', 'Przystań', -95, 70, 'pier'], ['oaza', 'Oaza', 440, 180, 'oasis'],
  ['wrak', 'Wrak w wydmach', 330, -60, 'wreck'], ['schronisko', 'Schronisko', 150, -470, 'hut'], ['maszt', 'Maszt', -30, -510, 'mast'], ['kamieniolom', 'Kamieniołom', 330, -400, 'quarry'],
  ['lesniczowka', 'Leśniczówka', -390, -270, 'hut'], ['chata', 'Chata na bagnach', -350, 350, 'hut'], ['ciezarowka', 'Zatopiona ciężarówka', -200, 270, 'truck', true], ['biwak', 'Biwak', 330, 400, 'camp'],
  ['farma', 'Farma', 60, 300, 'farm'], ['stacja', 'Stacja paliw', 215, 25, 'fuel'], ['lotnisko', 'Stare lądowisko', 120, -130, 'strip'], ['cegielnia', 'Cegielnia', -240, -120, 'brick'], ['zwirownia', 'Żwirownia', -160, -330, 'quarry'], ['mysliwi', 'Obóz myśliwych', -430, 60, 'camp'], ['garaz', 'Garaż', -22, -98, 'garage'],
];
// punkty stałe: bramki [x, z] ustawione po kolei, zdjęcia [x, z, na co patrzeć: x, wysokość, z]
const A = TOR.a, B = TOR.b, gates = pts => ({ collect: 'bramki', n: pts.length, order: true, gate: true, pts });
const TRACK = [[-44, A], [-24.5, A], [-2, A], [16.2, A], [34, TOR.z], [9, B], [-10, B], [-29.5, B], [-48, B]], CANYON = [[121, -190], [120, -224], [116.5, -262], [108, -288], [101, -312], [95.5, -342]], FORD = [[30, 297.8], [12, 297], [-6, 297]], DUNES = [[455, 10], [400, -120], [440, -235], [320, -300], [235, -395]];
export const MISSIONS = [
  { id: 'start', name: 'Pierwsze kilometry', from: 'oboz', steps: ['wieza', 'oboz'], text: 'Zobacz okolicę z wieży i wróć do obozu.' },
  { id: 'paczka', name: 'Paczka dla leśniczego', from: 'przystan', steps: ['lesniczowka'], text: 'Odbierz paczkę na przystani i zawieź ją do lasu.' },
  { id: 'woda', name: 'Woda na pustyni', from: 'wieza', steps: ['przystan', 'oaza'], text: 'Napełnij kanistry nad jeziorem i dowieź je przez wydmy.' },
  { id: 'wrak', name: 'Ślady w wydmach', from: 'oaza', steps: ['wrak', 'oaza'], text: 'Odszukaj stary wrak i wróć po własnych śladach.' },
  { id: 'bagno', name: 'Droga przez bagno', from: 'przystan', steps: ['chata'], text: 'Dotrzyj do chaty na bagnach. Grząsko!' },
  { id: 'ciezarowka', name: 'Zatopiona ciężarówka', from: 'chata', steps: ['ciezarowka', 'chata'], text: 'Dojedź do ciężarówki w samym środku bagna i wróć z ładunkiem.' },
  { id: 'lekarstwa', name: 'Lekarstwa na czas', from: 'oboz', steps: ['schronisko'], limit: 150, text: 'Zawieź lekarstwa do schroniska, zanim minie czas.' },
  { id: 'maszt', name: 'Awaria masztu', from: 'schronisko', steps: ['maszt', 'schronisko'], text: 'Dojedź pod maszt między skałami i wróć do schroniska.' },
  { id: 'kamien', name: 'Dostawa kamienia', from: 'kamieniolom', steps: ['oaza', 'biwak'], text: 'Rozwieź ładunek z gór na pustynię i na biwak.' },
  { id: 'biwak', name: 'Kolacja na biwaku', from: 'lesniczowka', steps: ['oboz', 'biwak'], limit: 220, text: 'Ciepła kolacja nie poczeka. Jedź przez całą mapę.' },
  { id: 'blotny', name: 'Błotny kurier', from: 'biwak', steps: ['ciezarowka', 'chata', 'lesniczowka'], text: 'Trzy przystanki, dwa razy przez bagno.' },
  { id: 'wielka', name: 'Wielka wyprawa', from: 'oboz', steps: ['oaza', 'kamieniolom', 'schronisko', 'lesniczowka', 'chata', 'oboz'], text: 'Objedź cały świat i wróć do obozu.' },
  { id: 'paliwo', name: 'Paliwo dla lądowiska', from: 'stacja', steps: ['lotnisko'], limit: 60, text: 'Samolot czeka z pustym bakiem. Dowieź kanistry na czas.' },
  { id: 'jajka', name: 'Skrzynka jajek', from: 'farma', steps: ['oboz'], fragile: 2.6, text: 'Kruchy ładunek: bez uderzeń, wywrotek i twardych lądowań.' },
  { id: 'szyby', name: 'Szyby do schroniska', from: 'cegielnia', steps: ['schronisko'], fragile: 2.2, text: 'Długa droga w góry z szybami na pace. Jedź delikatnie.' },
  { id: 'zrzut', name: 'Zrzut na pustyni', from: 'lotnisko', steps: [{ collect: 'skrzynki', n: 5, at: 'wrak', r: 110 }, 'oaza'], text: 'Samolot zgubił ładunek nad wydmami. Zbierz skrzynki i zawieź je do oazy.' },
  { id: 'drewno', name: 'Drewno na zimę', from: 'lesniczowka', steps: [{ collect: 'kłody', n: 6, at: 'lesniczowka', r: 95 }, 'schronisko'], text: 'Pozbieraj ścięte kłody w lesie i zawieź je do schroniska.' },
  { id: 'probki', name: 'Próbki gruntu', from: 'cegielnia', steps: [{ ground: [8, 9, 10, 11], m: 80 }, 'cegielnia'], text: 'Przejedź po 80 metrów gliny, żwiru, suchej ziemi i ściółki. Mapa pokazuje podłoża kolorami.' },
  { id: 'opony', name: 'Test opon', from: 'stacja', steps: [{ ground: [1, 3, 7], m: 60 }, 'stacja'], text: 'Sprawdź opony: po 60 metrów piasku, błota i bagna. Weź wyciągarkę.' },
  { id: 'cegly', name: 'Transport cegieł', from: 'cegielnia', steps: ['farma', 'mysliwi'], text: 'Śliska glina i ciężki ładunek. Dwa przystanki.' },
  { id: 'krowy', name: 'Zgubione stado', from: 'farma', steps: [{ collect: 'krowy', n: 4, at: 'przystan', r: 130 }, 'farma'], text: 'Krowy rozeszły się po łąkach nad jeziorem. Podjedź do każdej, a wróci do domu.' },
  { id: 'zwir', name: 'Żwir na drogę', from: 'zwirownia', steps: ['lotnisko', 'stacja', 'farma'], limit: 170, text: 'Trzy dostawy, jeden zegar.' },
  { id: 'poszukiwania', name: 'Zaginiony turysta', from: 'mysliwi', steps: [{ collect: 'ślady', n: 4, at: 'chata', r: 120, order: true }, 'ciezarowka', 'schronisko'], text: 'Idź po śladach przez bagna, znajdź turystę i zawieź go w góry.' },
  { id: 'nocna', name: 'Nocny patrol', from: 'mysliwi', steps: ['cegielnia', 'zwirownia', 'lesniczowka', 'mysliwi'], night: true, text: 'Objazd zachodniej części po ciemku. Gra zapali światła.' },
  // wersja 4.0
  { id: 'torproba', name: 'Próba toru', from: 'tor', steps: [gates(TRACK)], text: 'Kłody, wykrzyż, pomost, przechył, koleiny i głazy. Przejedź przez wszystkie bramki po kolei, bez pośpiechu.' },
  { id: 'torczas', name: 'Tor na czas', from: 'tor', steps: [gates(TRACK)], limit: 75, text: 'Ten sam tor, tym razem z zegarem. Zwolnij przed pomostem.' },
  { id: 'dnem', name: 'Dnem wąwozu', from: 'lotnisko', steps: [gates(CANYON), 'schronisko'], limit: 150, text: 'Skrótem przez grań: między skalnymi ścianami, pod mostem i do schroniska.' },
  { id: 'deski', name: 'Deski na most', from: 'lesniczowka', steps: ['most', 'punkt'], text: 'Zawieź deski na most wysoko nad wąwozem, a potem zajrzyj na punkt widokowy.' },
  { id: 'miod', name: 'Miód z pasieki', from: 'farma', steps: ['brod', 'ruiny'], shake: 5, text: 'Słoiki tłuką się od wstrząsów. Każde szarpnięcie odbiera trochę ładunku, więc jedź płynnie.' },
  { id: 'pocztowki', name: 'Pocztówki z Bezdroży', from: 'punkt', steps: [{ collect: 'zdjęcia', n: 4, order: true, photo: true, pts: [[-19, -247, -10, 15, -188], [135, -237, 112, 19, -238], [-94, 84, -150, 2, 15], [-285, 173.6, -262, 17, 171]] }, 'oboz'], text: 'Stań w zaznaczonym miejscu, a aparat sam zrobi zdjęcie: tor z góry, most, jezioro i ruiny.' },
  { id: 'rajd', name: 'Rajd przez wydmy', from: 'oaza', steps: [gates(DUNES)], limit: 120, text: 'Pięć bramek na krętej drodze przez pustynię, aż w góry.' },
  { id: 'skarb', name: 'Skarb w ruinach', from: 'ruiny', steps: [{ collect: 'wskazówki', n: 3, order: true, pts: [[-203, 118], [-20, 296], [96, -330]] }, 'ruiny', 'cegielnia'], text: 'Trzy stare wskazówki prowadzą z powrotem do ruin. Znajdź je po kolei i zawieź skarb do cegielni.' },
  { id: 'przeprawa', name: 'Nocna przeprawa', from: 'farma', steps: [gates(FORD), 'chata'], night: true, text: 'Po ciemku przez bród, między tyczkami, a dalej bagnami do chaty.' },
  { id: 'objazd', name: 'Nowe szlaki', from: 'tor', steps: ['punkt', 'most', 'wawoz', 'brod', 'ruiny', 'tor'], text: 'Objedź wszystkie nowe miejsca jednym długim kółkiem.' },
  // holowanie: { hook } to numer z TOWS (trailer.js), dalsze cele liczą się tylko z ładunkiem na haku
  { id: 'siano', name: 'Siano dla koni', from: 'farma', steps: [{ hook: 0 }, 'mysliwi'], tow: 0, text: 'Podjedź tyłem do przyczepy, zaczep ją i zawieź siano. Skręcaj szeroko i hamuj wcześniej, bo pcha z tyłu.' },
  { id: 'lodz', name: 'Łódź na przystań', from: 'kamieniolom', steps: [{ hook: 1 }, 'przystan'], tow: 1, text: 'Zwieź łódkę z gór nad jezioro. Na zjazdach włącz reduktor: silnik przytrzyma zestaw.' },
  { id: 'pomoc', name: 'Pomoc drogowa', from: 'brod', steps: [{ hook: 2 }, 'garaz'], tow: 2, text: 'Łazik zdechł zaraz za brodem. Weź go na linkę i ściągnij do garażu. Ruszaj łagodnie, bez szarpania.' },
];

let reach = null;                            // siatka miejsc, do których da się dojechać
export const canReach = (x, z) => !!reach && reach.ok[Math.round((z + HALF) / reach.C) * reach.K + Math.round((x + HALF) / reach.C)] === 1;
export function scatter(t, clear, s, st, seed) {   // stałe, losowo rozrzucone punkty wokół miejsca
  const r = rng(seed), out = []; for (let k = 0; k < 4000 && out.length < st.n; k++) { const a = r() * 6.283, d = 25 + Math.sqrt(r()) * (st.r - 25), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (Math.abs(x) > HALF - 70 || Math.abs(z) > HALF - 70 || !canReach(x, z) || t.height(x, z) < .3 || t.softness(x, z) > .75 || !clear(x, z) || out.some(o => Math.hypot(o.x - x, o.z - z) < st.r * .33)) continue; out.push({ x, z, y: t.height(x, z) }); } return out;
}
export function placeSites(t) {               // równe, suche i dostępne miejsce najbliżej zaplanowanego
  const n = {}, out = {}, C = 4.8, K = Math.floor(HALF * 2 / C), ok = new Uint8Array(K * K), q = []; reach = { ok, C, K }; const P = i => i * C - HALF;
  // zalewanie od drogi: dokąd da się dojechać podjazdami do 24 stopni
  for (const w of t.ways) for (const r of w.pts) { if (Math.abs(r.x) > HALF - 20 || Math.abs(r.z) > HALF - 20) continue; const k = Math.round((r.z + HALF) / C) * K + Math.round((r.x + HALF) / C); if (!ok[k]) { ok[k] = 1; q.push(k); } }
  while (q.length) { const k = q.pop(), i = k % K, j = k / K | 0, h = t.height(P(i), P(j)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b, m = J * K + I; if (I < 0 || J < 0 || I >= K || J >= K || ok[m]) continue; const y = t.height(P(I), P(J)); if (Math.abs(y - h) < C * .44 && y > -.35) { ok[m] = 1; q.push(m); } } }
  for (const [id, name, x0, z0, kind, wet] of SITES) {
    if (SPOTS[id]) { const [x, z] = SPOTS[id]; out[id] = { id, name, kind, x, z, y: t.height(x, z) }; continue; }
    let best = null, bs = 1e9;
    for (let r = 0; r < 95; r += 4) for (let a = 0; a < 6.28; a += r ? Math.min(1, 5 / r) : 7) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r; if (Math.abs(x) > HALF - 95 || Math.abs(z) > HALF - 95) continue;
      if (!ok[Math.round((z + HALF) / C) * K + Math.round((x + HALF) / C)]) continue; const y = t.height(x, z); if (y < (wet ? -.15 : .8)) continue; let s = 0, so = 0; for (let q = 0; q < 8; q++) { const X = x + Math.cos(q * .785) * 7, Z = z + Math.sin(q * .785) * 7; s = Math.max(s, 1 - t.normal(X, Z, n).y); so += t.softness(X, Z) / 8; }
      const rd = t.rd[t.idx(x, z)], sc = r * .012 + s * 9 + (wet ? (1 - so) * 6 : so * 6) + (rd < 14 ? 3 : 0) + (kind === 'brick' ? 1 - t.y[t.idx(x, z) * 4] / 255 : kind === 'quarry' ? 1 - t.y[t.idx(x, z) * 4 + 1] / 255 : 0) * .5 + (Object.values(out).some(o => Math.hypot(o.x - x, o.z - z) < 45) ? 5 : 0) - (kind === 'mast' ? y * .07 : kind === 'tower' ? y * .03 : 0); if (sc < bs) { bs = sc; best = { x, z }; }
    }
    out[id] = { id, name, kind, x: best.x, z: best.z, y: t.height(best.x, best.z) };
  }
  return out;
}

export function buildSites(sites, t, scene, solid) {
  const M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .9, side: T.DoubleSide, ...o }), wood = M(0x7a5433), dark = M(0x4a3524), roof = M(0x5c2f22), canvas = M(0xb39a63), green = M(0x4c5a3a), metal = M(0x8c9296, { metalness: .6, roughness: .45 }), rust = M(0x7c4526, { metalness: .3 }), glass = M(0x1c2a30, { roughness: .1 }), stone = M(0x8a8073), white = M(0xe6dfcf), red = M(0xc23a22), blue = M(0x2f5f7c), leaf = M(0x4f6a28);
  for (const id in sites) {
    const s = sites[id], g = new T.Group(), r = rng(id.length * 97 + id.charCodeAt(0)), ox = 6.5;
    if (s.kind === 'garage') { buildGarage(s, t, scene, solid); continue; }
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
      // głazy obok żurawia stawia buildPlants (world.js), razem z innymi skałami
      const h = new T.Group(); put(h, box(.3, 5, .3, metal), 0, 2.5, 0); put(h, box(4.6, .3, .3, metal), -1.4, 5, 0); put(h, cyl(.02, .02, 2.4, dark, 4), -3.3, 3.8, 0); put(h, box(.7, .5, .5, stone), -3.3, 2.5, 0); at(h, ox + 5, 0, 0); hit(ox + 5, 0, .4, 5);
    } else if (s.kind === 'farm') {
      const h = new T.Group(); put(h, box(6, 3.2, 8, red), 0, 1.6, 0); for (const q of [-1, 1]) { const a = box(3.9, .14, 8.6, roof); a.rotation.z = -q * .62; put(h, a, q * 1.55, 4.15, 0); } const gb = new T.Mesh(new T.CylinderGeometry(3.05, 3.05, 7.9, 3, 1).rotateX(-Math.PI / 2), red); gb.scale.set(1.13, .66, 1); put(h, gb, 0, 4.2, 0); put(h, box(.08, 2.6, 2.8, white), -3.03, 1.3, 0); for (const q of [-1, 1]) { const x = box(.05, .16, 3.5, red); x.rotation.x = q * .75; put(h, x, -3.08, 1.3, 0); } at(h, ox + 5, 0, 1); for (const z of [-2.4, .8, 4]) for (const x of [3.4, 6.4]) hit(ox + x, z, 1.7);
      const sl = new T.Group(); put(sl, cyl(1.3, 1.3, 6.5, metal, 18), 0, 3.2, 0); put(sl, new T.Mesh(new T.SphereGeometry(1.3, 18, 8, 0, 6.3, 0, 1.57), metal), 0, 6.45, 0); at(sl, ox + 4, 0, -6.5); hit(ox + 4, -6.5, 1.4, 7); for (let i = 0; i < 5; i++) { const b = new T.Mesh(new T.CylinderGeometry(.7, .7, 1.1, 14).rotateZ(Math.PI / 2), canvas); at(b, -5 - r() * 3, .65, -5 + i * 2.4, r()); hit(-6.5, -5 + i * 2.4, .7, 1.2); }
    } else if (s.kind === 'fuel') {
      const h = new T.Group(); put(h, box(5, .35, 6.5, red), 0, 3.6, 0); put(h, box(5.05, .12, 6.55, white), 0, 3.42, 0); for (const z of [-2.4, 2.4]) put(h, box(.25, 3.5, .25, metal), 0, 1.75, z); for (const z of [-1, 1]) { put(h, box(.6, 1.5, .8, white), 0, .75, z); put(h, box(.62, .4, .6, glass), 0, 1.15, z); put(h, box(.64, .25, .82, red), 0, 1.6, z); } put(h, box(1.4, .15, 5.6, stone), 0, .07, 0); at(h, ox, 0, 0); for (const z of [-2.4, -1, 1, 2.4]) hit(ox, z, .55, 3); const b = new T.Group(); put(b, box(4, 2.7, 6, white), 0, 1.35, 0); put(b, box(4.3, .2, 6.3, red), 0, 2.8, 0); put(b, box(.05, 1.2, 3.4, glass), -2.03, 1.5, .8); put(b, box(.06, 2, .9, dark), -2.03, 1, -2); at(b, ox + 6.5, 0, 0); for (const z of [-2, 0, 2]) hit(ox + 6.5, z, 2);
    } else if (s.kind === 'strip') {
      const pl = new T.Group(), fu = new T.Mesh(new T.CylinderGeometry(.55, .16, 5.4, 12).rotateX(Math.PI / 2), white); put(pl, fu, 0, 1.25, -.4); put(pl, new T.Mesh(new T.SphereGeometry(.55, 12, 8), red), 0, 1.25, 2.3); put(pl, box(8.6, .12, 1.25, white), 0, 1.95, .9); put(pl, box(2.6, .08, .7, white), 0, 1.45, -2.9); put(pl, box(.08, 1.1, .8, red), 0, 1.95, -2.9); put(pl, box(.85, .55, 1.1, glass), 0, 1.65, .8); put(pl, box(.16, 1.7, .06, dark), 0, 1.25, 2.9); for (const x of [-.8, .8]) { const w = cyl(.28, .28, .18, dark, 12); w.rotation.z = Math.PI / 2; put(pl, w, x, .28, 1.1); put(pl, box(.07, .9, .07, metal), x * .8, .75, 1.1); } at(pl, ox + 1.5, 0, 1.5, -.5); hit(ox + 1.5, 1.5, 1.3, 2.2); hit(ox - 1, 2.5, .7, 2); hit(ox + 4, .5, .7, 2);
      const k = new T.Group(); put(k, cyl(.05, .07, 5, metal, 8), 0, 2.5, 0); const c = new T.Mesh(new T.CylinderGeometry(.34, .16, 1.9, 10, 1, true).rotateZ(Math.PI / 2 - .25), M(0xe2662c)); put(k, c, 1, 4.75, 0); at(k, ox, 0, -6.5); hit(ox, -6.5, .2, 5); for (let i = 0; i < 4; i++) { at(cyl(.3, .3, .85, i & 1 ? red : blue, 14), ox + 2.6 + (i & 1) * .75, .42, -5 + (i >> 1) * .75); } hit(ox + 3, -4.6, .8, 1); for (let i = -4; i <= 4; i++) at(box(.7, .5, .12, white), -7, .25, i * 5);
    } else if (s.kind === 'brick') {
      const bk = M(0x9a4a2e), h = new T.Group(); put(h, box(5, 3, 7, bk), 0, 1.5, 0); for (const z of [-2.2, 0, 2.2]) { const a = new T.Mesh(new T.CylinderGeometry(.75, .75, .1, 16).rotateZ(Math.PI / 2), dark); put(h, a, -2.5, 1.2, z); put(h, box(.1, 1.2, 1.5, dark), -2.5, .6, z); } put(h, box(5.4, .25, 7.4, roof), 0, 3.1, 0); put(h, cyl(.55, .95, 11, bk, 14), 1, 5.5, -2); put(h, cyl(.62, .62, .5, dark, 14), 1, 11, -2); at(h, ox + 4, 0, 0); for (const z of [-2.4, 0, 2.4]) for (const x of [2.8, 5.2]) hit(ox + x, z, 1.5); for (let i = 0; i < 5; i++) { const x = ox - 1 + r() * 1.5, z = -8 + r() * 2 + i * .2, q = .7 + r() * .4; if (i < 4) { at(box(1.1, q, .8, bk), x + (i & 1) * 1.6, q / 2, z - (i >> 1) * 1.3); } } hit(ox + .5, -8, 1.4, 1);
    }
    // tablica z nazwą
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const q = c.getContext('2d'); q.fillStyle = '#5d4027'; q.fillRect(0, 0, 512, 112); q.strokeStyle = '#f0e4c8'; q.lineWidth = 6; q.strokeRect(9, 9, 494, 94); q.fillStyle = '#f6efe0'; q.font = '800 54px "Saira Condensed","Arial Narrow",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(s.name, 256, 60, 470); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const b = new T.Group(), pl = new T.Mesh(new T.BoxGeometry(2.4, .53, .07), [wood, wood, wood, wood, M(0xffffff, { map: tx }), M(0xffffff, { map: tx })]); put(b, pl, 0, 1.55, 0); for (const x of [-.95, .95]) put(b, cyl(.05, .05, 2.1, dark, 6), x, .75, 0); at(b, -1, 0, 6.8, r() < .5 ? .4 : -.4);
  }
}

// rzeczy do zebrania w misjach
export function buildLoot(kind) {
  const g = new T.Group(), M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .9, ...o }), put = (geo, m, x, y, z, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (kind === 'bramki') { const m = M(0xe2662c, { emissive: 0x5a1a06 }), w = M(0xf2efe6); for (const e of [-1, 1]) { for (let i = 0; i < 5; i++) put(new T.CylinderGeometry(.05, .05, .5, 7), i & 1 ? w : m, e * 2.7, .25 + i * .5, 0); put(new T.PlaneGeometry(.7, .42), M(e > 0 ? 0x2f8a4a : 0xc23a22, { side: T.DoubleSide, emissive: e > 0 ? 0x0a2a14 : 0x3a0c06 }), e * 2.7 - .36, 2.25, 0); } }
  else if (kind === 'zdjęcia') { const d = M(0x2c2c2e, { roughness: .6 }); for (let i = 0; i < 3; i++) { const a = i * 2.09, l = put(new T.CylinderGeometry(.022, .028, 1.35, 6), d, Math.cos(a) * .24, .62, Math.sin(a) * .24); l.rotation.set(Math.sin(a) * -.36, 0, Math.cos(a) * .36); } put(new T.BoxGeometry(.36, .24, .2), d, 0, 1.35, 0); put(new T.CylinderGeometry(.09, .1, .18, 14).rotateX(Math.PI / 2), M(0x15303a, { roughness: .2, metalness: .5 }), 0, 1.35, .18); for (const c of g.children) c.position.x += 2.2; }
  else if (kind === 'wskazówki') { put(new T.CylinderGeometry(.05, .06, 1.5, 7), M(0x4a3524), 0, .7, 0); put(new T.BoxGeometry(.75, .5, .04), M(0xd8c79c), 0, 1.35, .05); put(new T.CylinderGeometry(.04, .04, .85, 7), M(0x9a6f3f), 0, 1.62, .05, Math.PI / 2); put(new T.BoxGeometry(.62, .5, .42), M(0x5c2f22), .7, .25, 0); }
  else if (kind === 'krowy') { const w = M(0xe9e2d4), b = M(0x2c2320), p = M(0xc79a8a); put(new T.BoxGeometry(.75, .8, 1.7), w, 0, 1.05, 0); put(new T.BoxGeometry(.78, .5, .6), b, 0, 1.2, .3); put(new T.BoxGeometry(.77, .45, .4), b, 0, 1, -.5); put(new T.BoxGeometry(.4, .45, .6), b, 0, 1.45, 1.1); put(new T.BoxGeometry(.32, .22, .16), p, 0, 1.33, 1.42); for (const x of [-.27, .27]) { for (const z of [-.65, .65]) put(new T.BoxGeometry(.17, .7, .17), w, x, .35, z); put(new T.BoxGeometry(.2, .07, .1), b, x * 1.1, 1.62, .98); put(new T.ConeGeometry(.04, .2, 6), p, x * .5, 1.76, 1.05); } }
  else if (kind === 'kłody') { const w = M(0x6b4a2c), e = M(0xc9a26a); for (const [x, y] of [[-.3, .28], [.3, .28], [0, .78]]) { put(new T.CylinderGeometry(.28, .28, 2.6, 12).rotateX(Math.PI / 2), w, x, y, 0); for (const z of [-1.31, 1.31]) put(new T.CylinderGeometry(.24, .24, .02, 12).rotateX(Math.PI / 2), e, x, y, z); } }
  else if (kind === 'ślady') { put(new T.CylinderGeometry(.03, .03, 1.7, 6), M(0x4a3524), 0, .85, 0); put(new T.BoxGeometry(.6, .4, .02), M(0xe2662c), .3, 1.45, 0); put(new T.BoxGeometry(.5, .35, .35), M(0x2f5f7c), .5, .18, .2); }
  else { put(new T.BoxGeometry(1, .9, 1), M(0x9a6f3f), 0, .45, 0); for (const y of [.12, .78]) put(new T.BoxGeometry(1.04, .1, 1.04), M(0x5d4027), 0, y, 0); put(new T.ConeGeometry(1.5, .8, 12, 1, true), M(0xe9e0cc, { side: T.DoubleSide }), .9, .4, .6, 1.2); }
  return g;
}

// warsztat przy asfalcie: otwarta brama od strony drogi, auto mieści się w środku
function buildGarage(s, t, scene, solid) {
  let a = null, d = 1e9; for (const p of t.asphalt) { const e = Math.hypot(p.x - s.x, p.z - s.z); if (e < d) { d = e; a = p; } }
  s.yaw = Math.atan2(a.x - s.x, a.z - s.z);                  // kierunek wyjazdu
  const g = new T.Group(), top = new T.Group(), M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .85, side: T.DoubleSide, ...o }), put = (p, geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; }, B = (w, h, l) => new T.BoxGeometry(w, h, l);
  const wall = M(0xd9cfb8), red = M(0xb23a24), dark = M(0x3b4043, { metalness: .5, roughness: .5 }), floor = M(0x85827a), wood = M(0x8a5a30), blue = M(0x2f5f7c), rubber = M(0x1b1b1a), W = 3.5, L = 4.8, H = 3.9;   // połowa szerokości i długości
  put(g, B(W * 2 + .6, .16, L * 2 + 3), floor, 0, -.045, 1.2); put(g, B(.2, H, L * 2), wall, -W, H / 2, 0); put(g, B(.2, H, L * 2), wall, W, H / 2, 0); put(g, B(W * 2, H, .2), wall, 0, H / 2, -L); for (const q of [-1, 1]) put(g, B(1, H, .2), wall, q * 3.05, H / 2, L); put(g, B(.22, .55, L * 2 + .1), red, -W, .3, 0); put(g, B(.22, .55, L * 2 + .1), red, W, .3, 0);
  put(top, B(5.1, .75, .2), wall, 0, H - .37, L); put(top, B(W * 2 + .7, .22, L * 2 + 1), red, 0, H + .1, .2); put(top, B(4.9, .5, .5), dark, 0, H - .95, L - .3); for (const x of [-1.6, 1.6]) { const l = put(top, B(.18, .07, 3), new T.MeshBasicMaterial({ color: 0xfff3d8 }), x, H - .12, -.5); l.castShadow = false; }
  const c = document.createElement('canvas'); c.width = 768; c.height = 160; const q = c.getContext('2d'); q.fillStyle = '#b23a24'; q.fillRect(0, 0, 768, 160); q.strokeStyle = '#f6efe0'; q.lineWidth = 8; q.strokeRect(10, 10, 748, 140); q.fillStyle = '#f6efe0'; q.font = '800 104px "Saira Condensed","Arial Narrow",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('GARAŻ 4x4', 384, 86); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
  put(top, B(5.4, 1.12, .12), [red, red, red, red, M(0xffffff, { map: tx }), red], 0, H + .85, L + .45); for (const x of [-2.2, 2.2]) put(top, B(.1, .8, .1), dark, x, H + .5, L + .35);
  put(g, B(.7, .95, 3.4), wood, -W + .5, .48, -1.6); put(g, B(.6, 1.2, .9), red, -W + .45, .6, 1.4); for (const y of [.5, 1.3, 2.1]) put(g, B(.5, .06, 3.2), dark, W - .4, y, -1.8); [[.5, blue, -2.9], [.5, red, -1.6], [1.3, wood, -2.3], [1.3, blue, -.9], [2.1, wood, -1.5]].forEach(([y, m, z]) => put(g, B(.4, .4, .6), m, W - .4, y + .23, z));
  const tire = new T.TorusGeometry(.3, .13, 8, 18).rotateX(Math.PI / 2); for (const [x, z, n] of [[W + .8, L - .6, 4], [W + .85, L - 1.7, 2], [-W - .8, L - .5, 3]]) { for (let i = 0; i < n; i++) put(g, tire, rubber, x, .13 + i * .25, z); } put(g, new T.CylinderGeometry(.3, .3, .85, 14), blue, -W - .85, .42, L - 1.6);
  g.add(top); g.position.set(s.x, t.height(s.x, s.z), s.z); g.rotation.y = s.yaw; scene.add(g); s.top = top;
  const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw), hit = (x, z, r, h = H) => solid(s.x + x * cs + z * sn, s.z - x * sn + z * cs, r, s.y + h); for (let z = -L; z <= L + .01; z += .8) { hit(-W, z, .22); hit(W, z, .22); } for (let x = -W; x <= W; x += .8) hit(x, -L - .1, .25); for (const x of [-3.05, 3.05]) hit(x, L, .45); hit(W + .8, L - .8, .6, 1); hit(-W - .8, L - .9, .6, 1);
}
