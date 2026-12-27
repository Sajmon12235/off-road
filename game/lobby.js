// Lobby: nowa gra, zapisy, ustawienia, aktualizacja z GitHuba (w aplikacji na Androida).
const app = window.BezdrozaApp, mem = {};
export const store = {
  get(k) { try { return app ? app.get(k) : localStorage.getItem(k); } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = String(v); try { app ? app.set(k, String(v)) : localStorage.setItem(k, v); } catch {} },
  json(k) { try { return JSON.parse(this.get(k)) || {}; } catch { return {}; } },
};
const KEY = 'bezdroza-zapisy', MAX = 6, $ = i => document.getElementById(i);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k in e ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids.filter(k => k != null)); return e; };
const row = (...k) => el('div', { className: 'row' }, ...k);
const num = (v, d) => v.toFixed(d).replace('.', ',');

// autorzy modeli: wymagane przez licencje, nie usuwać
const CREDITS = [
  ['A Land Explorer (Free)', 'https://sketchfab.com/3d-models/a-land-explorer-free-343551d39d87444997962ed73a924917', 'Danila Davydov', 'https://sketchfab.com/daniladavydov', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['U469', 'https://sketchfab.com/3d-models/u469-b5a9f983a5a143f2a6994e083ef2b867', 'buh', 'https://sketchfab.com/buh-late', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Land Rover Defender', 'https://sketchfab.com/3d-models/land-rover-defender-7c482fc5dffa419888482d104e1621d2', 'zhe_kan', 'https://sketchfab.com/zhe_kan', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Lada NIVA (1600)', 'https://sketchfab.com/3d-models/lada-niva-1600-2c50095886bd4b679f06b3d85225b999', 'zhe_kan', 'https://sketchfab.com/zhe_kan', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Military-J33P-III', 'https://sketchfab.com/3d-models/military-j33p-iii-8b0600622fa44ae28da0f8c03c7576a9', '-X-ScornGames', 'https://sketchfab.com/XX-XX', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['My Suspension', 'https://sketchfab.com/3d-models/my-suspension-1869f20769984799b007e16e7416aa5c', 'DRIVER-FIRE', 'https://sketchfab.com/DRIVER-FIRE', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Wood Pile Prop Shooting Game Lowpoly', 'https://sketchfab.com/3d-models/wood-pile-prop-shooting-game-lowpoly-04d22ab1931345b58768a365c568cb29', '00amza', 'https://sketchfab.com/00amza', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Wheels YA-101 for GAZ-69', 'https://sketchfab.com/3d-models/wheels-ya-101-for-gaz-69-6ca384946eb14582bfb88c8dc935e4b3', 'dimal965', 'https://sketchfab.com/dimal965', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['3D Modeled Black Rims and Mud Tires', 'https://sketchfab.com/3d-models/3d-modeled-black-rims-and-mud-tires-3d816cd7e1e34efbb68bce8e9eb8c9f0', 'bunnellrl1', 'https://sketchfab.com/bunnellrl1', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Driveshaft', 'https://sketchfab.com/3d-models/driveshaft-09b38796c78e49d6bbaf6b7fa63b856f', 'PolyPhantom', 'https://sketchfab.com/PolyPhantom', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Off-road Tires', 'https://sketchfab.com/3d-models/off-road-tires-187ec95da53843cb83b0412bcd97e836', 'ROY', 'https://sketchfab.com/roy.gearloft.in', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['Diesel car engine (silniki diesla)', 'https://freesound.org/people/bojan_t95/sounds/507014/', 'bojan_t95', 'https://freesound.org/people/bojan_t95/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['E-type Jaguar, car engine, rev, idle, mono.wav (silniki benzynowe)', 'https://freesound.org/people/dan_audiofile/sounds/614700/', 'Dan_AudioFile', 'https://freesound.org/people/dan_audiofile/', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
];

export class Lobby {
  constructor(g) {
    this.g = g; this.view = 'main'; this.place = 0; this.ver = null; this.up = { s: 'idle' };
    const l = store.json(KEY); this.saves = Array.isArray(l) ? l.filter(s => s && Array.isArray(s.p) && s.p.every(Number.isFinite)) : [];
    fetch('version.json').then(r => r.json()).then(v => { this.ver = v; if (app) this.check(); this.draw(); }).catch(() => {});
    window.onApp = (t, d) => this.event(t, d);
  }
  // ---------- zapisy ----------
  sorted() { return [...this.saves].sort((a, b) => b.ts - a.ts); }
  latest() { return this.sorted()[0]; }
  write() { store.set(KEY, JSON.stringify(this.saves)); }
  put(id, data) { const s = this.saves.find(s => s.id === id); if (s) { Object.assign(s, data); this.write(); } }
  create() { let n = 1; while (this.saves.some(s => s.name.startsWith(`Wyprawa ${n},`))) n++; const s = { id: Date.now().toString(36), name: `Wyprawa ${n}, ${this.g.places[this.place].toLowerCase()}`, ts: Date.now(), p: [0, 60, 0] }; this.saves.push(s); return s.id; }
  resume(s) { if (this.g.state().slot !== s.id) this.g.restore(s); this.g.begin(s.id); }

  // ---------- widoki ----------
  open() { this.door = false; if (this.view === 'garage') this.g.garage(false); this.view = 'main'; $('menu').hidden = false; this.draw(); }
  go(v) { const g = this.view === 'garage'; this.view = v; if (v === 'garage') { this.tab = 'car'; this.g.garage(true); } else if (g) this.g.garage(false); this.draw(); $('menu').scrollTop = 0; }
  back() { if (this.door) { this.door = false; this.go('main'); this.g.driveOut(); return true; } if ($('menu').hidden || this.view === 'main') return false; this.leaveNew(); this.go('main'); return true; }
  leaveNew() { if (this.view !== 'new') return; const id = this.g.state().slot, s = this.saves.find(s => s.id === id) || this.latest(); s ? this.g.restore(s) : this.g.spawn(0); }
  marks() { if (!$('menu').hidden && this.view !== 'main') this.draw(); }
  draw() {
    const low = $('low'); if ($('menu').hidden) return; $('menu').classList.toggle('sub', this.view !== 'main'); low.replaceChildren(...this[this.view]().filter(Boolean));
  }
  tog(text, on, fn) { return el('button', { textContent: text, 'aria-pressed': on, onclick: fn }); }
  backBtn() { return el('button', { textContent: 'Wróć', onclick: () => this.back() }); }

  main() {
    const last = this.latest(), cur = this.g.state().slot;
    return [
      row(last && el('button', { id: 'go', textContent: cur ? 'Jedź dalej' : 'Kontynuuj', onclick: () => this.resume(this.saves.find(s => s.id === cur) || last) }),
        el('button', { id: 'new', className: last ? 'big' : 'big red', textContent: 'Nowa gra', onclick: () => this.startNew() })),
      row(this.saves.length ? el('button', { id: 'saves', textContent: `Zapisy (${this.saves.length})`, onclick: () => this.go('list') }) : null, el('button', { id: 'mis', textContent: `Misje (${this.g.progress().done.length} z ${this.g.missions.length})`, onclick: () => this.go('missions') }), el('button', { id: 'car', textContent: 'Garaż', onclick: () => this.go('garage') }), el('button', { id: 'opts', textContent: 'Opcje gry', onclick: () => this.go('options') }),
        app && el('button', { id: 'upd', className: this.newer() ? 'new' : '', textContent: 'Aktualizacja', onclick: () => { this.go('update'); if (this.up.s !== 'busy' && !this.newer()) this.check(); } })),
      el('div', { id: 'cred' }, this.ver ? `Wersja ${this.ver.version}. ` : '', 'Modele: ', ...CREDITS.flatMap(([t, u, a, au, lic, lu], i) => [i ? '; ' : '', el('a', { href: u, textContent: t }), ', ', el('a', { href: au, textContent: a }), ', ', el('a', { href: lu, textContent: lic })]), '. Dostosowane na potrzeby gry.'),
    ];
  }
  // ---------- misje ----------
  missions() {
    const { done, m } = this.g.progress(), S = this.g.sites, start = id => { this.g.choose(id); const cur = this.g.state().slot, s = this.saves.find(s => s.id === cur) || this.latest(); if (cur) { this.view = 'main'; this.g.begin(cur); } else if (s) { this.put(s.id, { m: id ? { id, step: -1, t: 0, got: [], run: {} } : null }); this.view = 'main'; this.resume(s); } else { this.g.spawn(0); this.g.choose(id); this.view = 'main'; this.g.begin(this.create()); } };
    const cards = [...this.g.missions].sort((a, b) => done.includes(a.id) - done.includes(b.id)).map(q => { const on = m?.id === q.id, ok = done.includes(q.id); return el('div', { className: 'mis' + (ok ? ' ok' : '') }, el('b', { textContent: q.name + (q.limit ? `, ${Math.floor(q.limit / 60)}:${String(q.limit % 60).padStart(2, '0')}` : q.fragile ? ', kruchy ładunek' : q.tow !== undefined ? ', holowanie' : q.shake ? ', nie trząść' : q.night ? ', noc' : '') }), el('p', { textContent: q.text }), el('p', { className: 'way', textContent: [q.from, ...q.steps].map(i => typeof i === 'string' ? S[i].name : i.collect ? `${i.collect} (${i.n})` : i.hook !== undefined ? this.g.tows[i.hook].name : 'podłoża').join(' → ') }), el('button', { className: on ? '' : ok ? '' : 'red', textContent: on ? 'Porzuć' : ok ? 'Powtórz' : 'Jedź', onclick: () => { if (on) { this.g.choose(null); const c = this.g.state().slot; if (c) this.put(c, { m: null, time: this.g.state().time }); this.draw(); } else start(q.id); } })); });
    return [el('div', { className: 'row' }, this.backBtn(), el('h2', { textContent: `Misje: ${done.length} z ${this.g.missions.length}` })), el('div', { id: 'mlist' }, ...cards)];
  }

  // ---------- auta ----------
  fail(t = 'Nie udało się wczytać tego auta. Sprawdź połączenie i spróbuj ponownie.') { this.err = t; this.draw(); }
  cars(pick) { const c = this.g.state().car, e = this.err; this.err = ''; return [row(...Object.entries(this.g.cars).map(([id, k]) => this.tog(k.name, id === c, () => { pick(id); this.draw(); this.g.rev(id); }))), el('div', { className: 'info', role: 'status', textContent: e || this.g.cars[c].info })]; }
  get focus() { return this.view === 'garage' ? { tire: 1, susp: 2 }[this.tab] || 0 : 0; }
  garage() {
    const id = this.g.state().car, t = this.g.tuneOf(id), P = this.g.parts, e = this.err; this.tab ??= 'car';
    const set = ch => { this.last = Object.keys(ch)[0]; this.g.tune(id, ch); this.draw(); }, pick = k => row(...P[k].map(([n], i) => this.tog(n, t[k] === i, () => set({ [k]: i })))), info = s => el('div', { className: 'info', role: 'status', textContent: e || s });
    const tabs = el('div', { className: 'row tabs' }, this.door ? el('button', { id: 'out', className: 'red', textContent: 'Wyjedź', onclick: () => this.back() }) : this.backBtn(), ...[['car', 'Auto'], ['tire', 'Koła'], ['susp', 'Zawieszenie'], ['eng', 'Silnik']].map(([k, n]) => el('button', { textContent: n, 'aria-pressed': this.tab === k, onclick: () => { this.tab = k; this.draw(); } })));
    let body; if (this.tab !== 'car') this.err = '';
    if (this.tab === 'car') body = this.cars(c => { this.g.swapCar(c); const s = this.saves.find(s => s.id === this.g.state().slot) || this.latest(); if (s) this.put(s.id, { car: c }); });
    else if (this.tab === 'tire') body = [pick('tire'), t.tire ? pick('size') : null, t.tire ? pick('rim') : null, pick('psi'), info(this.last === 'psi' ? P.psi[t.psi][1] : t.tire && t.size ? `Rozmiar ${P.size[t.size][0]} wymaga podniesienia ${P.lift[t.size][0]}, więc zawieszenie zostało dobrane.` : P.tire[t.tire][1])];
    else if (this.tab === 'susp') body = [el('div', { className: 'row' }, ...P.susp.map(([n], i) => this.tog(n, t.susp === i, () => set(i ? { susp: 1 } : { susp: 0, lift: 0, size: 0 })))), t.susp ? el('div', { className: 'row' }, ...P.lift.map(([n], i) => this.tog(n, t.lift === i, () => set({ lift: i, size: Math.min(t.size, i) })))) : null, info(P.susp[t.susp][1])];
    else body = [el('div', { className: 'row' }, ...P.eng.map(([n], i) => this.tog(n, t.eng === i, () => { set({ eng: i }); this.g.rev(id); }))), info(['Fabryczna moc', 'Moc większa o 20%', 'Moc większa o 45%'][t.eng] + `: ${this.g.hp(id)} KM.`)];
    const now = this.g.stats(id), was = this.g.stats(id, true), bars = el('div', { id: 'stats' }, ...Object.keys(now).map(k => { const lab = k === 'Moc' ? `Moc ${this.g.hp(id)} KM` : k, a = Math.round(Math.min(now[k], 1) * 100), b = Math.round(Math.min(was[k], 1) * 100); return el('div', {}, el('span', { textContent: lab }), el('div', { className: 'bar', role: 'img', 'aria-label': `${k}: ${a} na 100, seryjnie ${b}` }, el('i', { style: `width:${a}%` }), el('u', { style: `width:${Math.min(a, b)}%` }))); }));
    return [tabs, ...body, bars];
  }
  startNew() { if (this.saves.length >= MAX) { this.full = true; return this.go('list'); } this.view = 'new'; this.g.spawn(this.place); this.draw(); }
  new() {
    const s = this.g.state();
    return [el('h2', { textContent: 'Nowa gra' }), ...this.cars(id => { this.g.useCar(id); this.g.spawn(this.place); }), 
      row(...this.g.places.map((p, i) => this.tog(p, i === this.place, () => { this.place = i; this.g.spawn(i); this.draw(); }))),
      row(el('button', { id: 'start', className: 'big red', textContent: 'Rozpocznij', onclick: () => { this.view = 'main'; this.g.begin(this.create()); } }), this.backBtn())];
  }
  list() {
    const f = this.full; this.full = false; if (!this.saves.length) { this.view = 'main'; return this.main(); }
    const cards = this.sorted().map(s => el('div', { className: 'slot' },
      el('button', { className: 'load', onclick: () => this.resume(s) }, /^data:image\/jpeg;base64,/.test(s.pic || '') ? el('img', { src: s.pic, alt: '' }) : el('i'),
        el('span', {}, el('b', { textContent: s.name }), el('span', { textContent: new Date(s.ts).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }), el('span', { textContent: `${(this.g.cars[s.car] || this.g.cars.explorer).name}, ${num(+s.km || 0, 1)} km, misje: ${(s.done || []).length} z ${this.g.missions.length}` }))),
      el('button', { className: 'del', textContent: 'Usuń', onclick: e => { const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Na pewno?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sure'); b.textContent = 'Usuń'; } }, 3000); return; } this.saves = this.saves.filter(x => x !== s); if (this.g.state().slot === s.id) this.g.forget(); this.write(); this.draw(); } })));
    return [el('h2', { textContent: f ? `Masz już ${MAX} zapisów. Usuń jeden, żeby zacząć nową grę` : 'Zapisy' }), el('div', { id: 'slots' }, ...cards), row(this.backBtn())];
  }
  options() {
    const s = this.g.state(), t = (n, k, f) => this.tog(n, s[k], () => { f(!s[k]); this.draw(); });
    return [el('h2', { textContent: 'Opcje gry' }), row(t('Światła', 'lights', this.g.setLights), t('Dźwięk', 'sound', this.g.setSound), t('Odgłosy opon', 'ground', this.g.setGround)),
      el('div', { className: 'lab', textContent: 'Grafika' }), row(...Object.entries(this.g.quals).map(([id, q]) => this.tog(q.name, id === s.gfx, () => { this.g.setGfx(id); this.draw(); }))),
      el('div', { id: 'info', className: 'box', textContent: this.g.touch ? 'Kamera: przesuń palcem po ekranie, żeby ją obrócić, dwoma palcami przybliż lub oddal.' : 'WSAD lub strzałki: jazda. X: wsteczny. Spacja: ręczny (włącz i wyłącz). Mysz: obrót kamery. Kółko lub Q i E: oddalenie. C: kamera. R: na koła. G: napęd 4x4. F: reduktor. T i Y: blokady tyłu i przodu. V: wyciągarka. M: misje. L: światła. Esc: lobby.' }), row(this.backBtn())];
  }

  // ---------- aktualizacja ----------
  newer() { const m = this.up.m; return m && this.ver && m.build > this.ver.build ? m : null; }
  check() { if (this.up.s === 'busy') return; this.up = { s: 'check' }; app.check(); }
  event(t, d) {
    if (t === 'manifest') { try { const m = JSON.parse(d); if (!Number.isInteger(m.build) || !Array.isArray(m.files)) throw 0; this.up = { s: 'ok', m }; } catch { this.up = { s: 'error', e: 'Plik aktualizacji na GitHubie jest uszkodzony' }; } }
    else if (t === 'progress') { this.up.p = +d; const b = $('prog')?.firstChild; if (b) { b.style.width = d + '%'; $('pct').textContent = `Pobieranie: ${d}%`; return; } }
    else if (t === 'done') { this.up.s = 'done'; } else if (t === 'error') this.up = { s: 'error', e: d, m: this.up.m };
    if (this.view === 'update' || this.view === 'main') this.draw();
  }
  update() {
    const u = this.up, m = this.newer(), out = [el('h2', { textContent: 'Aktualizacja' })], oldApp = m && m.minShell > app.shell();
    const box = (...k) => el('div', { className: 'box', role: 'status' }, ...k), btn = (t, f) => el('button', { className: 'big red', textContent: t, onclick: f });
    out.push(el('div', { className: 'lab', textContent: `Masz wersję ${this.ver?.version ?? '?'}` }));
    if (u.s === 'check') out.push(box('Sprawdzam na GitHubie'));
    else if (u.s === 'error') out.push(box(u.e), row(btn('Spróbuj ponownie', () => { this.check(); this.draw(); }), this.backBtn()));
    else if (u.s === 'busy') out.push(el('div', { id: 'pct', role: 'status', textContent: `Pobieranie: ${u.p || 0}%` }), el('div', { id: 'prog' }, el('i', { style: `width:${u.p || 0}%` })));
    else if (u.s === 'done') out.push(box('Nowa wersja jest gotowa. Zapisy zostają bez zmian.'), row(btn('Uruchom nową wersję', () => app.reload())));
    else if (m) {
      out.push(box(el('b', { textContent: `Nowa wersja ${m.version}` }), el('ul', {}, ...(m.notes || []).slice(0, 8).map(n => el('li', { textContent: n })))));
      out.push(oldApp ? row(el('a', { className: 'big', href: 'https://github.com/Sajmon12235/off-road/raw/main/android/bezdroza.apk', textContent: 'Ta wersja wymaga nowej aplikacji. Pobierz ją z GitHuba' }), this.backBtn()) : row(btn('Pobierz i zainstaluj', () => { this.up = { s: 'busy', m: this.up.m, p: 0 }; app.install(); this.draw(); }), this.backBtn()));
    } else out.push(box(u.s === 'ok' ? 'To najnowsza wersja.' : 'Nie sprawdzono jeszcze aktualizacji.'), row(el('button', { textContent: 'Sprawdź ponownie', onclick: () => { this.check(); this.draw(); } }), this.backBtn()));
    if (['check'].includes(u.s)) out.push(row(this.backBtn()));
    return out;
  }
}
