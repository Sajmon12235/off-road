// Holowanie: przyczepa na sztywnym dyszlu i unieruchomione auto na lince. Każde ma własną masę, prędkość i położenie; siła z haka wraca na holującego.
import { SURFACES, clamp } from './terrain.js';

const G = 9.81, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// dom: gdzie stoi na początku; len: długość dyszla od haka do osi albo linki; T: pół rozstawu kół; nose: od środka do ucha z przodu
export const TOWS = [
  { id: 'siano', name: 'przyczepa z sianem', short: 'przyczepę', m: 700, len: 2.7, T: .8, R: .34, home: [74, 262, 0] },
  { id: 'lodz', name: 'przyczepa z łodzią', short: 'przyczepę', m: 480, len: 2.7, T: .8, R: .34, home: [366, -425, 0] },
  { id: 'lazik', name: 'popsuty łazik', short: 'linkę', m: 1150, len: 4.2, T: .72, R: .36, nose: 1.95, base: 2.3, rope: true, home: [-31, 287, 0] },
];
export class Towed {
  constructor(t, rocks, spec) { this.t = t; this.rocks = rocks; this.s = spec; this.near = []; this.z = this.x = this.y = this.yaw = this.u = this.vy = this.roll = this.pitch = this.ang = this.N = this.e = this.steer = this.jolt = 0; this.park(...spec.home); }
  park(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.u = this.vy = this.N = this.e = this.steer = this.jolt = 0; if (this.rocks) this.rocks.around(x, z, 3, this.near); this.y = this.top(x, z, 1e9); this.pose(1); }
  // ucho, za które się zaczepia
  eye() { const d = this.s.rope ? this.s.nose : this.s.len; return { x: this.x + Math.sin(this.yaw) * d, z: this.z + Math.cos(this.yaw) * d }; }
  hook(c) { const s = c.s, q = c.q, x = 0, y = .48 - s.COM.y, z = s.rear - .98, tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); return { x: x + q.w * tx + q.y * tz - q.z * ty, y: y + q.w * ty + q.z * tx - q.x * tz, z: z + q.w * tz + q.x * ty - q.y * tx }; }
  // po przestawieniu auta: ładunek stoi prosto za nim
  reset(c) { const r = this.hook(c), q = c.q, yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), d = this.s.rope ? this.s.nose + this.s.len * .8 : this.s.len; this.park(c.p.x + r.x - Math.sin(yaw) * d, c.p.z + r.z - Math.cos(yaw) * d, yaw); this.y = Math.min(this.y, this.top(this.x, this.z, c.p.y)); }
  top(x, z, y) { let h = this.t.height(x, z) + this.t.roadLift(x, z); for (const o of this.near) if (!o.thin || y > o.y - .5) { if (o.f) h = Math.max(h, o.f(o, x, z)); } return h; }
  pose(k) { const X = Math.sin(this.yaw), Z = Math.cos(this.yaw), T = this.s.T, a = this.top(this.x + Z * T, this.z - X * T, this.y), b = this.top(this.x - Z * T, this.z + X * T, this.y); this.roll += (Math.atan2(a - b, 2 * T) - this.roll) * k; if (this.s.rope) { const h = this.s.base / 2, f = this.top(this.x + X * h, this.z + Z * h, this.y), g = this.top(this.x - X * h, this.z - Z * h, this.y); this.pitch += (-Math.atan2(f - g, 2 * h) - this.pitch) * k; return (f + g) / 2; } return (a + b) / 2; }
  sub(dt, c, F, T, obst) {
    const S = this.s, r = this.hook(c), hx = c.p.x + r.x, hy = c.p.y + r.y, hz = c.p.z + r.z, V = c.velAt(r); let X = Math.sin(this.yaw), Z = Math.cos(this.yaw), N = 0, nx = 0, nz = 0, slope;
    if (S.rope) {
      const dx = hx - this.x - X * S.nose, dz = hz - this.z - Z * S.nose, L = Math.hypot(dx, dz) || 1e-3, ux = dx / L, uz = dz / L, along = ux * X + uz * Z, vr = V.x * ux + V.z * uz - this.u * along, over = L - S.len; this.len = L;
      if (over > 0) N = clamp(over * 42000 + vr * 5200, 0, 34000);                         // linka tylko ciągnie, i to sprężyście
      else this.u *= 1 - Math.min(1, clamp(-over - .3, 0, 1.2) * 4.5 * dt / Math.max(Math.abs(this.u), .4));   // luźna linka: kierowca z tyłu przyhamowuje
      if (dx * X + dz * Z < .55) N = clamp((dx * X + dz * Z - .55) * 90000 + vr * 5000, -16000, 0);   // dojechał do zderzaka holującego
      nx = ux * N; nz = uz * N; const a = wrap(Math.atan2(dx, dz) - this.yaw); this.steer += (clamp(a, -.6, .6) - this.steer) * Math.min(1, 6 * dt); this.yaw += this.u * Math.tan(this.steer) / S.base * dt; slope = -Math.sin(this.pitch); this.gap = over; this.pull = N * along;
    } else {
      this.yaw += (V.x * Z - V.z * X) / S.len * dt;                                          // hak ciągnie w bok, przyczepa obraca się wokół osi
      const q = c.q, cy = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), d = wrap(this.yaw - cy); if (Math.abs(d) > 1.15) this.yaw = cy + Math.sign(d) * 1.15; X = Math.sin(this.yaw); Z = Math.cos(this.yaw);
      const vh = V.x * X + V.z * Z; this.e = clamp(this.e + (vh - this.u) * dt, -.15, .15); N = clamp(this.e * 120000 + (vh - this.u) * 11000, -30000, 30000); nx = X * N; nz = Z * N; this.pull = N; slope = clamp((hy - .5 - this.y) / S.len, -.7, .7); this.pitch = -Math.atan2(hy - .5 - this.y, S.len);
    }
    this.N = N; const Q = SURFACES[this.t.surface(this.x, this.z)], soft = this.t.softness(this.x, this.z), wet = clamp(-this.y / .6), roll = Math.min(S.m * G * (Q.roll * 1.2 + .012 + soft * .1), Math.abs(this.u) * S.m / dt * .5);
    this.u += dt / S.m * (this.pull - S.m * G * slope - Math.sign(this.u) * roll - this.u * Math.abs(this.u) * (1.2 + wet * 320));
    if (S.rope) { this.x += X * this.u * dt; this.z += Z * this.u * dt; } else { this.x = hx - X * (S.len + this.e); this.z = hz - Z * (S.len + this.e); }
    c.force(r, { x: -nx, y: -S.m * G * (S.rope ? 0 : .06), z: -nz }, F, T);
    // resor: skrzynia podąża za kołami; wstrząs liczy się z przyspieszenia
    const g = this.pose(Math.min(1, 12 * dt)), ay = clamp((g - this.y) * 300 - this.vy * 26, -30, 60); this.vy += ay * dt; this.y = Math.max(this.y + this.vy * dt, g - .07); this.jolt = Math.max(this.jolt * (1 - 5 * dt), Math.abs(ay)); this.ang += this.u / S.R * dt;
    if (obst) obst(this.x, this.z, o => { if (o.rock) return; const ex = this.x - o.x, ez = this.z - o.z, l = Math.hypot(ex, ez), p = o.r + .8 - l; if (p <= 0 || this.y > o.top) return; const sd = ex * Z - ez * X, f = -(ex * X + ez * Z); this.yaw += (sd > 0 ? 1 : -1) * p * dt * 2.5; if (S.rope) { this.x += ex / (l || 1) * p * dt * 8; this.z += ez / (l || 1) * p * dt * 8; } if (Math.sign(f) === Math.sign(this.u) && Math.abs(sd) < o.r + .5) this.u *= 1 - Math.min(1, dt * 14); });
  }
}
