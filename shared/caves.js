// Caves. The ground is one height per direction; a cave adds a second layer below it with its own floor and roof.
// Each is a path of nodes seen from above: x runs in through the mouth, z to the side, in metres from where the way in begins.
import { Vector3 } from '../vendor/three.core.min.js';
import { mulberry, hashInts, clamp, smooth } from './noise.js';

const K = 14, LOW = 0.4, KEY = 24; // how sharply passages join, how high the side walls reach before the vault, size of a lookup cell
const a = new Vector3(), b = new Vector3();

// How much daylight reaches this many metres past the mouth.
export const daylight = m => m <= 0 ? 1 : m > 26 ? 0 : Math.exp(-((m / 8.5) ** 1.5));

export class Cave {
  constructor(pl, k, d, fwd) { this.pl = pl; this.k = k; this.id = `${pl.index}/c/${k}`; this.U = d.clone(); this.X = fwd.clone().addScaledVector(d, -fwd.dot(d)).normalize(); this.Z = new Vector3().crossVectors(this.U, this.X); this.nodes = []; this.segs = []; this.tm = 1e9; this.o = {}; }
  node(x, z, f, r, h, from) { const n = { x, z, f, r, h, s: 0, i: this.nodes.length, from }; this.nodes.push(n); if (from) { const l = Math.hypot(x - from.x, z - from.z); n.s = from.s + l; this.segs.push({ a: from, b: n, x: (x - from.x) / l, z: (z - from.z) / l, l, far: (4 * Math.max(r, from.r)) ** 2 }); } return n; }
  local(d, o) { o.x = d.dot(this.X) * this.pl.R; o.z = d.dot(this.Z) * this.pl.R; return o; }
  dir(x, z, out = new Vector3()) { const p = x / this.pl.R, q = z / this.pl.R; return out.copy(this.U).multiplyScalar(Math.sqrt(Math.max(0, 1 - p * p - q * q))).addScaledVector(this.X, p).addScaledVector(this.Z, q); }
  point(x, z, h, out = new Vector3()) { return this.dir(x, z, out).multiplyScalar(this.pl.R + h).add(this.pl.center); }
  // Floor and roof at a spot. u is 0 in the middle of a passage and 1 at the wall, where floor and roof meet.
  shape(x, z, o = this.o) {
    let sum = 0, F = 0, H = 0, S = 0;
    for (const g of this.segs) {
      const l = clamp((x - g.a.x) * g.x + (z - g.a.z) * g.z, 0, g.l), dx = x - g.a.x - g.x * l, dz = z - g.a.z - g.z * l, dd = dx * dx + dz * dz; if (dd > g.far) continue; // too far off to matter
      const t = l / g.l, tt = g.b.r > g.a.r ? smooth(0.35, 1, t) : smooth(0, 0.65, t), r = g.a.r + (g.b.r - g.a.r) * tt, w = Math.exp(-K * Math.sqrt(dd) / r); sum += w; F += w * (g.a.f + (g.b.f - g.a.f) * t); H += w * (g.a.h + (g.b.h - g.a.h) * tt); S += w * (g.a.s + g.l * t);
    }
    if (!(sum > 1e-30)) { o.u = 99; return o; } F /= sum; H /= sum; o.s = S / sum; const n = this.pl.n, rough = smooth(0.5, 6, x - this.tm), q = this.k * 7.3 + 0.5;
    let u = Math.max(0, -Math.log(sum) / K); u /= 1 + 0.2 * rough * n.at(x * 0.21, z * 0.21, q); o.u = u; o.h = H; const mid = o.mid = F + LOW * H;
    if (u >= 1) { o.floor = o.roof = mid; return o; } const v = 1 - u * u;
    o.floor = Math.min(mid, F + LOW * H * smooth(0.74, 1, u) + 0.16 * rough * v * n.at(x * 0.55, z * 0.55, q + 9)); o.roof = Math.max(mid, mid + (1 - LOW) * H * Math.sqrt(v) * (1 + 0.22 * rough * n.at(x * 0.33, z * 0.33, q + 21))); return o;
  }
  // The way in: a cutting that runs down to the mouth, and the brow of rock over it. Gives the new height of the open ground.
  carve(x, z, h) {
    const w = this.w, az = Math.abs(z); if (x < -4 || x > this.tm + 7 || az > 11) return h; const F = this.f0 - this.g * Math.max(0, x) + (x < 0 ? -x * 0.8 : 0), side = 1.3 * Math.max(0, az - 0.85 * w);
    return Math.min(h, x <= this.tm ? F + side : F + Math.max(side, (this.h0 + 1 + 0.6 * this.pl.n.at(z * 0.45, x * 0.45, this.k + 40)) * (1 - smooth(w + 0.4, w + 1.4, az))) + 1.6 * (x - this.tm));
  }
  // Finding the way, for robots. Gives the next place to head for on the way from one spot to another, or null to go straight there.
  open(x, z, X, Z) { const n = Math.ceil(Math.hypot(X - x, Z - z) / 0.7); for (let i = 1; i < n; i++) if (this.shape(x + (X - x) * i / n, z + (Z - z) * i / n).u > 0.8) return false; return true; }
  on(x, z) { let best = null, bd = 1e9; for (const g of this.segs) { const l = clamp((x - g.a.x) * g.x + (z - g.a.z) * g.z, 0, g.l), d = Math.hypot(x - g.a.x - g.x * l, z - g.a.z - g.z * l) / (g.a.r + (g.b.r - g.a.r) * l / g.l); if (d < bd) { bd = d; best = g; } } return best; }
  way(from, to, out = new Vector3()) {
    const p = this.local(a.copy(from).sub(this.pl.center).normalize(), {}), q = this.local(a.copy(to).sub(this.pl.center).normalize(), {}); if (this.open(p.x, p.z, q.x, q.z)) return null;
    const up = g => { const l = [g.b]; for (let n = g.a; n; n = n.from) l.push(n); return l; }, A = up(this.on(p.x, p.z)), B = up(this.on(q.x, q.z)), i = A.findIndex(n => B.includes(n)), j = B.indexOf(A[i]), list = [...A.slice(i ? 1 : 0, i + 1), ...B.slice(1, Math.max(1, j)).reverse()];
    let go = list[0]; for (const n of list) if (this.open(p.x, p.z, n.x, n.z)) go = n; return this.point(go.x, go.z, go.f, out);
  }
  // Does any of these [place, distance] lie over this cave or its way in? Height does not count.
  near(list) { const e = {}; for (const [pos, r] of list) { if (pos.distanceTo(this.mid) > this.rad + r + 60) continue; this.local(a.copy(pos).sub(this.pl.center).normalize(), e); const x0 = clamp(e.x, -4, this.tm + 7), z0 = clamp(e.z, -8, 8); if (Math.hypot(e.x - x0, e.z - z0) < r) return true; for (const g of this.segs) { const l = clamp((e.x - g.a.x) * g.x + (e.z - g.a.z) * g.z, 0, g.l); if (Math.hypot(e.x - g.a.x - g.x * l, e.z - g.a.z - g.z * l) < Math.max(g.a.r, g.b.r) * 1.3 + r) return true; } } return false; }
  // The land above, as it was before the cave.
  top(x, z) { const d = this.dir(x, z, b); return this.pl.hBase(d.x, d.y, d.z); }
}

// Try to lay a cave out from here. Null if the land does not suit one.
function lay(pl, k, d, h0, rnd) {
  const n = pl.normalAt(d, a, 5), flat = n.dot(d), up = new Vector3().copy(n).addScaledVector(d, -flat).negate(); // uphill
  if (flat > 0.995 || rnd() < 0.15) up.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5); const c = new Cave(pl, k, d, up), low = pl.sea ? 1.7 : -1e9;
  c.f0 = h0; c.w = 1.9 + rnd() * 0.5; c.h0 = 3 + rnd() * 0.5; c.g = 0.1 + rnd() * 0.3; const w = c.w, H = c.h0, roomy = (x, z, f, h, r, more) => { for (let i = 0; i < 9; i++) { const q = i ? r * 1.05 : 0; if (c.top(x + Math.cos(i * 0.785) * q, z + Math.sin(i * 0.785) * q) - f - h < more) return false; } return true; };
  // The mouth sits where the hill has risen high enough over the way in.
  let tm = 0; for (let x = 3; x < 17 && !tm; x += 0.7) { const f = h0 - c.g * x; if (f < low) return null; if ([0, -w - 1, w + 1].every(z => c.top(x, z) - f > H + 1 && c.top(x + 4, z) - f + c.g * 4 > H + 1.2)) tm = x; } if (!tm) return null; c.tm = tm;
  // The cutting has to run out into the open ground all round, without a step.
  for (let z = -11; z <= 11; z += 2) { const s = 1.3 * Math.max(0, Math.abs(z) - 0.85 * w); if (c.top(-4, z) > h0 + 3.2 + s || c.top(tm + 7, z) > h0 - c.g * (tm + 7) + s + 11) return null; if (z < -10 || z > 10) for (let x = -4; x <= tm + 7; x += 2) if (c.top(x, z) > h0 - c.g * Math.max(0, x) + s - 0.1) return null; }
  let at = c.node(0, 0, h0, w, H), x = tm + 5.5, f = h0 - c.g * x; if (f < low || !roomy(x, 0, f, H, w, 0.9)) return null; at = c.node(x, 0, f, w, H, at);
  let ang = 0, turn = rnd() < 0.5 ? 1 : -1, big = null; const free = (x, z, r, from) => { if (x - r < tm + 3) return false; for (const g of c.segs) { if (g.a === from || g.b === from) continue; const l = clamp((x - g.a.x) * g.x + (z - g.a.z) * g.z, 0, g.l); if (Math.hypot(x - g.a.x - g.x * l, z - g.a.z - g.z * l) < r + Math.max(g.a.r, g.b.r) + 2.5) return false; } return true; };
  const grow = (from, dirn, bend, r, h, len) => { for (let i = 0; i < 9; i++) { const q = dirn + bend * (i < 5 ? 1 : -1) * (0.5 + rnd() * 0.7), l = len * (0.85 + rnd() * 0.3), x = from.x + Math.cos(q) * l, z = from.z + Math.sin(q) * l; for (const s of [-0.1, -0.22, -0.34, 0.08]) { const f = from.f + s * l * (0.7 + rnd() * 0.3); if (f < low || !free(x, z, r, from) || !roomy(x, z, f, h, r, 1.7) || !roomy((x + from.x) / 2, (z + from.z) / 2, (f + from.f) / 2, Math.max(2.9, (h + from.h) / 2), (r + from.r) / 2, 1.4)) continue; return [c.node(x, z, f, r, h, from), q]; } } return null; };
  const want = 4 + Math.floor(rnd() * 4); for (let i = 0; i < want; i++) {
    const hall = i % 3 === 1 || i === want - 1; let r = hall ? 4.6 + rnd() * 3.4 : 2 + rnd() * 0.8, h = hall ? 4.4 + rnd() * 2.4 : 2.9 + rnd() * 0.9, got = grow(at, ang, turn * (i ? 0.75 : 0.95), r, h, hall ? 7 + r : 8 + rnd() * 4); if (!got && hall) got = grow(at, ang, turn, r = 3.6, 3.8, 10); if (!got) break;
    [at, ang] = got; if (hall && r > 4) { if (big && rnd() < 0.75) { const s = grow(big[0], big[1], turn * 1.7, 2.1, 3, 8 + big[0].r); if (s) grow(s[0], s[1], -turn * 0.5, 3.8 + rnd() * 1.6, 4.2, 10); } big = got; } if (rnd() < 0.6) turn = -turn;
  }
  const end = c.nodes.reduce((p, q) => q.s > p.s ? q : p); if (end.s - tm < 26 || !big) return null; c.end = end;
  let x0 = -4, x1 = tm + 7, z0 = -11, z1 = 11; for (const q of c.nodes) { x0 = Math.min(x0, q.x - q.r * 1.8); x1 = Math.max(x1, q.x + q.r * 1.8); z0 = Math.min(z0, q.z - q.r * 1.8); z1 = Math.max(z1, q.z + q.r * 1.8); } c.box = [x0, x1, z0, z1]; c.rad = Math.hypot(x1 - x0, z1 - z0) / 2; c.mid = c.point((x0 + x1) / 2, (z0 + z1) / 2, h0); c.mouth = c.point(tm, 0, h0 - c.g * tm); c.front = c.point(-1, 0, h0);
  for (let x = tm + 0.5; x < x1; x += 1.3) for (let z = z0; z < z1; z += 1.3) { const o = c.shape(x, z); if (o.u < 1 && c.carve(x, z, c.top(x, z)) - o.roof < 0.55 || o.u >= 1 && o.u < 2 && x > tm + 7 && c.top(x, z) - o.roof < 0.55) return null; }
  return c;
}

// All the caves of a planet, the same for everyone with the same world. The last few planets are remembered, because the
// host and the picture each have their own copy of the same one.
const made = new Map();
export function makeCaves(pl) { const k = `${pl.seed}/${pl.index}/${pl.R}/${pl.gen}`; let l = made.get(k); if (!l) { made.set(k, l = findCaves(pl)); if (made.size > 6) made.delete(made.keys().next().value); } return l; }
function findCaves(pl) {
  const out = [], d = new Vector3(), m = new Vector3(), t = new Vector3(), start = pl.sea ? pl.findStart() : null, S0 = start && pl.pointOn(start, 0), giants = pl.giants();
  const add = (d, rnd, far) => { const h = pl.hDir(d); if (h < (pl.sea ? 5 : -40) || h > 55) return false; const p = pl.pointOn(d, 0, m); if (S0 && p.distanceTo(S0) < 42) return false; for (const g of giants) if (g.pos.distanceToSquared(p) < 700) return false; const c = lay(pl, out.length, d, h, rnd); if (!c || S0 && c.mid.distanceTo(S0) < c.rad + 14 || giants.some(g => g.pos.distanceTo(c.mid) < c.rad + 9) || out.some(o => o.mid.distanceTo(c.mid) < o.rad + c.rad + 6)) return false; out.push(c); return true; };
  // One within a short walk of the start.
  if (start) { const rnd = mulberry(hashInts(pl.seed, 5, 5, 41)); t.set(start.y, start.z, start.x).cross(start).normalize(); const s = new Vector3().crossVectors(start, t); for (let i = 0; i < 5000 && !out.length; i++) { const r = (55 + i * 0.06) / pl.R, q = rnd() * 6.283; add(d.copy(start).addScaledVector(t, Math.cos(q) * r).addScaledVector(s, Math.sin(q) * r).normalize().clone(), rnd); } if (out[0]) out[0].home = true; }
  const N = Math.max(3, Math.min(11, Math.round(pl.R * Math.PI / 2 / 165)));
  for (let f = 0; f < 6; f++) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const rnd = mulberry(hashInts(pl.seed ^ 0x3ca7e, f, i * 64 + j, 7)); for (let k = 0; k < 7; k++) if (add(pl.faceDir(f, (i + 0.1 + rnd() * 0.8) / N * 2 - 1, (j + 0.1 + rnd() * 0.8) / N * 2 - 1), rnd)) break; }
  for (const c of out) furnish(c); return out;
}

// What is inside. New kinds go at the end: a thing is known by its place in the list.
function furnish(c) {
  const pl = c.pl, rnd = mulberry(hashInts(pl.seed, c.k, 88, 2)), L = c.items = [], o = {};
  // Boulders about the way in.
  for (const [x, z, s] of [[c.tm + 0.5, -c.w - 0.5, 1.5], [c.tm + 0.6, c.w + 0.7, 1.7], [c.tm + 0.5, -0.9, 0.75], [c.tm + 0.7, 1.2, 0.95], [c.tm - 1.1, -c.w - 1.1, 1.1], [c.tm - 0.9, c.w + 1.2, 0.95], [c.tm - 3, (rnd() < 0.5 ? -1 : 1) * (c.w + 0.8), 0.6]]) { const scale = s * (0.8 + rnd() * 0.4), X = x + rnd() * 0.5, Z = z * (1 + rnd() * 0.15), d = c.dir(X, Z), h = c.carve(X, Z, c.top(X, Z)); L.push({ id: `${c.id}/${L.length}`, kind: 'rock', type: pl.sea ? 0 : 2, r: 1, hp: 7, scale, spin: rnd() * 6.283, dir: d, nrm: d, h, planet: pl.index, pos: c.point(X, Z + (Math.abs(z) > c.w ? Math.sign(z) * 0.3 * scale : 0), h - 0.4 * scale), cave: null }); }
  const put = (x, z, it) => { c.shape(x, z, o); const e = 0.3, fl = (p, q) => c.shape(p, q).floor, nx = -(fl(x + e, z) - fl(x - e, z)) / (2 * e), nz = -(fl(x, z + e) - fl(x, z - e)) / (2 * e), dir = c.dir(x, z), f = c.shape(x, z).floor; L.push({ scale: 1, spin: rnd() * 6.283, ...it, id: `${c.id}/${L.length}`, dir, h: f, planet: pl.index, cave: c, deep: o.s - c.tm, pos: c.point(x, z, f + (it.lift || 0)), nrm: dir.clone().addScaledVector(c.X, nx).addScaledVector(c.Z, nz).normalize() }); };
  // From the middle of a hall towards its wall, as far as there is head room.
  const wall = (n, q, room, back) => { let r = 0.4; while (r < 11) { const s = c.shape(n.x + Math.cos(q) * r, n.z + Math.sin(q) * r); if (s.u >= 0.93 || s.roof - s.floor < room) break; r += 0.2; } r = Math.max(0.3, r - back); return [n.x + Math.cos(q) * r, n.z + Math.sin(q) * r]; };
  const halls = c.nodes.filter(n => n.r > 3.4), solid = [], clearOf = (p, r) => solid.every(s => Math.hypot(s[0] - p[0], s[1] - p[1]) > s[2] + r);
  const ore = (n, type, scale) => { for (let i = 0; i < 12; i++) { const q = rnd() * 6.283, p = wall(n, q, 1.5, 0.25); if (c.shape(...p).u < 0.55 || !clearOf(p, scale)) continue; solid.push([...p, scale]); put(...p, { kind: 'ore', type, scale, r: 0.7, hp: 8, lift: -0.08 }); return; } };
  for (const n of halls) { const k = 1 + Math.floor(rnd() * 3); for (let i = 0; i < k; i++) ore(n, pl.sea ? 'coal' : ['crystal', 'ice', 'titan'][Math.floor(rnd() * 3)], 0.75 + rnd() * 0.45); }
  for (let i = 0; i < (pl.sea ? 2 : 3); i++) ore(c.end, pl.sea ? 'titan' : 'crystal', 0.7 + rnd() * 0.4);
  for (const n of halls) for (let i = 0, k = Math.floor(n.r * 0.9); i < k; i++) { const p = wall(n, rnd() * 6.283, 1.9, 0.4 + rnd() * n.r * 0.35), s = 0.6 + rnd() * 0.7; if (!clearOf(p, 1.1) || Math.hypot(p[0] - n.x, p[1] - n.z) < 1.6) continue; solid.push([...p, 0.5]); put(...p, { kind: 'rock', type: 4, scale: s, r: 0.42, hp: 4, lift: -0.06 }); }
  for (const n of c.nodes.slice(1)) if (rnd() < 0.75) { const p = wall(n, rnd() * 6.283, 1.8, 0.3 + rnd()); if (clearOf(p, 0.4)) put(...p, { kind: 'pick', type: 'pebble', scale: 0.85 + rnd() * 0.4 }); }
  c.guard = !c.home && c.end.r > 3.4 && rnd() < 0.45 ? c.point(c.end.x, c.end.z, c.shape(c.end.x, c.end.z).floor + 0.05) : null;
}

// Which caves lie under each patch of ground.
export function caveMap(pl, list) {
  const map = new Map(); for (const c of list) { const [x0, x1, z0, z1] = c.box, near = new Set(); for (let x = x0 - 3; x <= x1 + 3; x += 5) for (let z = z0 - 3; z <= z1 + 3; z += 5) { if (!(x < c.tm + 11 && Math.abs(z) < 15) && c.shape(x, z).u > 3.4) continue; const d = c.dir(x, z, a); for (const i of [-4, 4]) for (const j of [-4, 4]) for (const k of [-4, 4]) near.add(caveKey(d.x * pl.R + i, d.y * pl.R + j, d.z * pl.R + k)); } for (const k of near) { let l = map.get(k); if (!l) map.set(k, l = []); l.push(c); } } return map;
}
export const caveKey = (x, y, z) => ((Math.floor(x / KEY) + 512) * 1024 + Math.floor(y / KEY) + 512) * 1024 + Math.floor(z / KEY) + 512;
