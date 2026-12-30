// The two round, generated planets: terrain height, climate and where things lie.
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { DIG } from './data.js';
import { makeCaves, caveMap, caveKey } from './caves.js';
import { Noise, hashString, hashInts, mulberry, clamp, smooth } from './noise.js';

export const DAY = 2400;            // seconds in one full day and night
export const SIZES = { small: 520, medium: 900, large: 1500, huge: 2400 };
export const UP = new Vector3(0, 1, 0);

const Q4 = Math.PI / 4;
export function faceToDir(face, u, v, out) {
  const a = Math.tan(u * Q4), b = Math.tan(v * Q4);
  switch (face) {
    case 0: out.set(1, b, -a); break;
    case 1: out.set(-1, b, a); break;
    case 2: out.set(a, 1, -b); break;
    case 3: out.set(a, -1, b); break;
    case 4: out.set(a, b, 1); break;
    default: out.set(-a, b, -1);
  }
  return out.normalize();
}
export function dirToFace(d) {
  const x = d.x, y = d.y, z = d.z, ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let f, a, b;
  if (ax >= ay && ax >= az) { if (x > 0) { f = 0; a = -z / ax; b = y / ax; } else { f = 1; a = z / ax; b = y / ax; } }
  else if (ay >= az) { if (y > 0) { f = 2; a = x / ay; b = -z / ay; } else { f = 3; a = x / ay; b = z / ay; } }
  else if (z > 0) { f = 4; a = x / az; b = y / az; } else { f = 5; a = -x / az; b = y / az; }
  return [f, Math.atan(a) / Q4, Math.atan(b) / Q4];
}

const CELL = 15;
export const SCRAP_TYPES = ['plate', 'gear', 'spring', 'pipe', 'coil', 'board', 'tire', 'canister', 'bracket', 'antenna'];
export const WRECK_TYPES = ['fin', 'nozzle', 'hull', 'tank', 'strut'];

// Giant trees: about 56 m tall, never felled, made for treehouses. Trunk radius `y` metres up.
export const GIANT = { tall: 56, climb: 38, deck: 37 };
export const girth = (it, y) => { if (it.type !== 'giant') return it.r * it.scale; const k = Math.max(0, y) / it.scale; return it.scale * (2.7 - 1.7 * Math.min(1, k / GIANT.tall) + 1.7 * Math.exp(-k / 1.7)); };
// Distance along a ray to a giant trunk, or -1.
export function hitTrunk(it, o, d, max) {
  const u = it.dir, x = o.x - it.pos.x, y = o.y - it.pos.y, z = o.z - it.pos.z, al = x * u.x + y * u.y + z * u.z, da = d.x * u.x + d.y * u.y + d.z * u.z;
  const px = x - u.x * al, py = y - u.y * al, pz = z - u.z * al, qx = d.x - u.x * da, qy = d.y - u.y * da, qz = d.z - u.z * da, a = qx * qx + qy * qy + qz * qz, b = px * qx + py * qy + pz * qz, pp = px * px + py * py + pz * pz; if (a < 1e-6 || b >= 0) return -1;
  let t = 0; for (let k = 0; k < 4; k++) { const R = girth(it, al + da * t), q = b * b - a * (pp - R * R); if (q < 0) return -1; t = (-b - Math.sqrt(q)) / a; if (t < 0) t = 0; }
  const h = al + da * t; return t > max || h < -1 || h > GIANT.tall * it.scale ? -1 : t;
}

const _t = new Vector3(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3();

const _h = new Vector3(), _e = new Vector3(), _l = {}, _m = {}, _o = {}; const _d = new Vector3(), _g = new Vector3(), _s = new Vector3(), _n = new Vector3();
export class Planet {
  constructor(index, seed, radius, center, gen = 2) {
    this.index = index; this.gen = gen; // which version of the ground a world was made with
    this.R = radius;
    this.center = center;
    this.seed = hashInts(seed, index + 1, 77, 5);
    this.n = new Noise(this.seed);
    this.n2 = new Noise(hashInts(this.seed, 3, 1, 4));
    this.air = index === 0;
    this.sea = index === 0;
    this.g = index === 0 ? 9.8 : 6.2;
    this.atmo = index === 0 ? 220 : 0;      // breathable up to this height
    this.name = index === 0 ? 'Harrow' : 'Cinder';
    this.cellsPerEdge = Math.max(8, Math.round((radius * Math.PI / 2) / CELL));
    this.cells = new Map();
    this.digs = new Map(); this.pits = new Map(); this.raw = false; this.digRev = 0; // what players have dug: spots by id, and by place
    this.shut = []; // caves left out of this world, because people had already built there
  }

  // ---------- Digging ----------
  // Each spot is a round bowl. Where spots overlap they add up, down to solid rock.
  pitKey(x, y, z) { const c = DIG.r * 2; return ((Math.floor(x / c) + 4096) * 8192 + Math.floor(y / c) + 4096) * 8192 + Math.floor(z / c) + 4096; }
  setDig(id, x, y, z, k) {
    let o = this.digs.get(id); const R = this.R; this.digRev++;
    if (!o && k > 0) { o = { x, y, z, k }; this.digs.set(id, o); for (const key of this.pitKeys(o)) { let l = this.pits.get(key); if (!l) this.pits.set(key, l = []); l.push(o); } }
    else if (o) { o.k = k; if (k <= 0) { this.digs.delete(id); for (const key of this.pitKeys(o)) { const l = this.pits.get(key).filter(q => q !== o); l.length ? this.pits.set(key, l) : this.pits.delete(key); } } }
    if (o) for (const [f, i, j] of this.cellsNear(_d.set(o.x, o.y, o.z).multiplyScalar(R).add(this.center), DIG.r + 1)) { const c = this.cells.get(this.cellKey(f, i, j)); if (c) for (const it of c) this.settle(it); }
  }
  pitKeys(o) { const s = new Set(), r = DIG.r, R = this.R; for (const a of [-r, r]) for (const b of [-r, r]) for (const c of [-r, r]) s.add(this.pitKey(o.x * R + a, o.y * R + b, o.z * R + c)); return s; }
  // How far the ground has been lowered in this direction.
  sunk(x, y, z) {
    const l = this.pits.get(this.pitKey(x * this.R, y * this.R, z * this.R)); if (!l) return 0; let s = 0; const k = (this.R / DIG.r) ** 2;
    for (const o of l) { const q = ((x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2) * k; if (q < 1) s += o.k * (1 - q) * (1 - q); } return Math.min(s, DIG.deep);
  }
  // The spot a shovel at this point works on.
  digNear(x, y, z, reach) { let best = null, bd = (reach / this.R) ** 2; for (const [id, o] of this.digs) { const q = (x - o.x) ** 2 + (y - o.y) ** 2 + (z - o.z) ** 2; if (q < bd) { bd = q; best = id; } } return best; }
  sunkAt(pos) { if (!this.digs.size) return 0; _d.copy(pos).sub(this.center).normalize(); return this.sunk(_d.x, _d.y, _d.z); }
  // Small things lying on dug ground drop with it.
  settle(it) { if (!it.r && !it.off) { this.pointOn(it.dir, it.lift || 0, it.pos); it.q_ = null; } }

  // ---------- Caves ----------
  faceDir(f, u, v) { return faceToDir(f, u, v, new Vector3()); }
  caves() { if (!this.allCaves) { const was = this.raw; this.raw = true; this.allCaves = makeCaves(this); this.raw = was; } if (!this.caveMap) { this.openCaves = this.allCaves.filter(c => !this.shut.includes(c.k)); this.caveMap = caveMap(this, this.openCaves); } return this.openCaves; }
  setShut(l) { this.shut = [...l]; this.caveMap = null; this.cells.clear(); this.digRev++; }
  cavesAt(x, y, z) { if (!this.caveMap) this.caves(); return this.caveMap.get(caveKey(x * this.R, y * this.R, z * this.R)); }
  // How much a cave's way in has taken off the ground here.
  cut(d) { const l = this.cavesAt(d.x, d.y, d.z); if (!l) return 0; const h = this.hBase(d.x, d.y, d.z); let q = h; for (const c of l) { c.local(d, _l); q = c.carve(_l.x, _l.z, q); } return h - q; }
  // Is there a cave under this direction, or a way into one?
  hollow(d) { const l = this.cavesAt(d.x, d.y, d.z); if (!l) return false; if (this.cut(d) > 0.02) return true; for (const c of l) { c.local(d, _l); if (_l.x > c.tm && c.shape(_l.x, _l.z).u < 1.25) return true; } return false; }
  caveOf(pos) { return this.groundAt(pos, _o).cave; }
  // How far into a cave someone is, in metres past its mouth. 0 in the open.
  depth(pos) { const c = this.groundAt(pos, _o).cave; return c ? Math.max(0.01, _o.s - c.tm) : 0; }
  // Hold something `tall` metres high between the walls and under the roof of the cave it is in. `out` gets the way it was pushed.
  keepIn(pos, tall, out) {
    const g = this.groundAt(pos, _o), c = g.cave; if (!c) return 0; _t.copy(pos).sub(this.center).normalize(); c.local(_t, _l); let { x, z } = _l, alt = g.alt, hit = 0; const x0 = x, z0 = z;
    for (let i = 0; i < 60; i++) { const s = c.shape(x, z); if (s.roof - s.floor >= tall && s.u < 0.96 || x < c.tm) break; const u = Math.min(s.u, 50), gx = c.shape(x + 0.05, z).u - u, gz = c.shape(x, z + 0.05).u - u, l = Math.hypot(gx, gz) || 1; x -= gx / l * 0.04; z -= gz / l * 0.04; hit = 1; }
    if (x > c.tm) { const s = c.shape(x, z); if (alt + tall > s.roof && alt > s.floor) { alt = Math.max(s.floor, s.roof - tall); hit |= 2; } }
    if (hit) { c.point(x, z, alt, pos); if (out && hit & 1) out.copy(c.X).multiplyScalar(x - x0).addScaledVector(c.Z, z - z0).normalize(); } return hit;
  }
  // Where a robot has to go first to get from one place to another when a cave is involved. null means straight there.
  route(from, to, out) {
    const A = this.caveOf(from), B = this.caveOf(to); if (!A && !B) return null; if (A && A !== B) return A.way(from, A.front, out) || out.copy(A.front); if (A) return A.way(from, to, out);
    const alt = this.groundAt(from, _o).alt; B.local(_t.copy(from).sub(this.center).normalize(), _l); return _l.x > -3 && _l.x <= B.tm + 0.5 && Math.abs(_l.z) < B.w + 0.6 && alt < B.f0 + 2 ? B.way(from, to, out) || null : out.copy(B.front);
  }
  // The closest flat, dry, open ground to a direction, for a rocket to come down on.
  landingNear(dir) {
    const x = new Vector3(dir.y, dir.z, dir.x).cross(dir).normalize(), z = new Vector3().copy(dir).cross(x), d = new Vector3(), n = new Vector3(), at = new Vector3(); let best = null, bs = 0;
    for (let r = 0; r < this.R * 3; r += 10) for (let i = 0, k = Math.max(1, Math.min(40, Math.round(r / 5))); i < k; i++) {
      const t = i / k * 6.2832, e = r / this.R; d.copy(dir).multiplyScalar(Math.cos(e)).addScaledVector(x, Math.cos(t) * Math.sin(e)).addScaledVector(z, Math.sin(t) * Math.sin(e)).normalize(); const h = this.hDir(d); if (this.sea && (h < 1.8 || h > 45)) continue;
      const flat = this.normalAt(d, n, 3).dot(d); if (flat < 0.95 || flat <= bs || this.hollow(d)) continue; this.pointOn(d, 0, at); let free = true; this.eachNear(at, 24, it => { if (it.r && it.pos.distanceTo(at) < (it.type === 'giant' ? 24 : it.kind === 'tree' ? 7 : 4)) free = false; }); if (!free) continue;
      best = d.toArray(); bs = flat; if (flat > 0.985) return best;
    } return best || dir.toArray();
  }
  // Is there a cave close by, so that a straight line has to be checked in small steps?
  nearCave(pos) { _t.copy(pos).sub(this.center).normalize(); return !!this.cavesAt(_t.x, _t.y, _t.z); }
  // Which way the ground or cave floor under something faces.
  slopeAt(pos, out = new Vector3(), e = 0.8) {
    const g = this.groundAt(pos, _o), c = g.cave; _t.copy(pos).sub(this.center).normalize(); if (!c) return this.normalAt(_e.copy(_t), out, e);
    const { x, z } = c.local(_t, _l), k = 0.3, f = (p, q) => c.shape(p, q).floor; return out.copy(_t).addScaledVector(c.X, (f(x - k, z) - f(x + k, z)) / (2 * k)).addScaledVector(c.Z, (f(x, z - k) - f(x, z + k)) / (2 * k)).normalize();
  }

  // ---------- Giant trees ----------
  giants() {
    if (this.giants_) return this.giants_; const out = this.giants_ = []; this.giantAt = new Map(); if (!this.sea) return out; const was = this.raw; this.raw = true;
    const n = this.cellsPerEdge, cl = {}, m = new Vector3(), start = this.findStart(), S0 = this.pointOn(start, 0);
    const add = (f, i, j, d, h) => { const pos = this.pointOn(d, -0.3); if (out.some(o => o.pos.distanceTo(pos) < 60) || pos.distanceTo(S0) < 26) return false; const r = hashInts(this.seed, f, i * 4096 + j, 77) >>> 0; const it = { kind: 'tree', type: 'giant', id: `${this.index}/${f}/${i}/${j}/g`, dir: d.clone(), h, pos, spin: (r % 628) / 100, form: (r >>> 9) % 2, scale: 0.9 + ((r >>> 12) % 100) / 100 * 0.25, r: 2.7, lift: -0.3, hp: 1e12, planet: this.index }; out.push(it); this.giantAt.set(this.cellKey(f, i, j), it); return true; };
    const ok = (d, h, lim) => h > 3.2 && h < 34 && this.normalAt(d, m, 3).dot(d) > lim && this.climate(d, h, cl).cold < 0.4 && cl.dry < 0.6, d = new Vector3();
    // One always stands within sight of where people first wake up.
    for (let a = 0; a < 480 && !out.length; a++) { const ang = a * 2.4, r = (48 + (a % 240) * 0.4) / this.R, t = _g.set(start.y, start.z, start.x).cross(start).normalize(); d.copy(start).addScaledVector(t, Math.cos(ang) * r).addScaledVector(m.copy(start).cross(t), Math.sin(ang) * r).normalize(); const h = this.hDir(d); if (a < 240 ? ok(d, h, a < 120 ? 0.95 : 0.88) : h > 2 && this.normalAt(d, m, 3).dot(d) > 0.8) { const c = this.cellOf(d); add(c[0], c[1], c[2], d, h); } }
    for (let f = 0; f < 6; f++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const r = hashInts(this.seed ^ 0x6719, f, i * 4096 + j, 3) >>> 0; if (r % 1000 >= 26) continue; faceToDir(f, ((i + 0.3 + (r >>> 10) % 100 / 250) / n) * 2 - 1, ((j + 0.3 + (r >>> 18) % 100 / 250) / n) * 2 - 1, d); const h = this.hDir(d); if (ok(d, h, 0.94) && cl.woods > 0.2) add(f, i, j, d, h); }
    this.raw = was; return out;
  }

  // Terrain height in metres above the reference radius. Sea level is 0.
  h(x, y, z) {
    let b = this.hBase(x, y, z); if (this.raw) return b; if (this.pits.size) b -= this.sunk(x, y, z);
    const l = this.cavesAt(x, y, z); if (l) for (const c of l) { c.local(_h.set(x, y, z), _l); b = c.carve(_l.x, _l.z, b); } return b;
  }
  // The same, as it was before anyone dug.
  hBase(x, y, z) { return this.index === 0 ? this.h0(x, y, z) : this.h1(x, y, z); }

  h0(x, y, z) {
    const n = this.n, m = this.n2, R = this.R;
    const wx = n.at(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.28, wy = n.at(x * 2.1, y * 2.1 + 9, z * 2.1) * 0.28;
    let c = n.fbm(x * 1.55 + wx, y * 1.55 + wy, z * 1.55 - wx, 4, 0.52) * 1.75 + 0.06;
    const s1 = R / 210;
    const isl = m.at(x * s1 + 3.3, y * s1, z * s1);
    // The first version stopped raising islands at a line, which left sheer walls along it. Old saves keep that ground.
    if (this.gen < 2) { if (c < 0.03) c += smooth(0.26, 0.62, isl) * 0.42 * smooth(-0.75, -0.1, c); }
    else if (c < 0.8) c += smooth(0.26, 0.62, isl) * 0.42 * smooth(-0.75, -0.1, c) * (1 - smooth(0.03, 0.8, c));
    const s2 = R / 95, s3 = R / 230, s4 = R / 22, s5 = R / 6.5;
    const roll = n.fbm(x * s2, y * s2, z * s2, 3);
    if (c <= 0) {
      const d = -c;
      return -Math.min(46, d * 95) + roll * 5 * smooth(0.03, 0.2, d) + m.at(x * s4, y * s4, z * s4) * 0.6 * smooth(0, 0.05, d);
    }
    const inland = smooth(0.02, 0.2, c);
    let h = c * 20 * smooth(0, 0.12, c) + c * 7;
    h += inland * (roll * 9 + 1.5);
    const mt = smooth(0.2, 0.6, c + 0.25 * m.at(x * 2.3, y * 2.3, z * 2.3));
    if (mt > 0) { const r = m.ridged(x * s3, y * s3, z * s3, 4); h += mt * r * r * 62; }
    h += inland * m.at(x * s4, y * s4, z * s4) * 1.1;
    h += inland * m.at(x * s5, y * s5, z * s5) * 0.16;
    return Math.max(h, c * 6);
  }

  h1(x, y, z) {
    const n = this.n, m = this.n2, R = this.R;
    const s1 = R / 260, s2 = R / 70, s3 = R / 16;
    let h = n.fbm(x * s1, y * s1, z * s1, 4) * 34;
    const r = m.ridged(x * s1 * 1.6 + 4, y * s1 * 1.6, z * s1 * 1.6, 4);
    h += r * r * 22 * smooth(-0.1, 0.4, n.at(x * 2, y * 2, z * 2));
    h += m.fbm(x * s2, y * s2, z * s2, 3) * 5 + n.at(x * s3, y * s3, z * s3) * 0.9;
    h += this.craters(x * R / 105, y * R / 105, z * R / 105, 15) + this.craters(x * R / 38 + 9, y * R / 38, z * R / 38, 4);
    return h;
  }

  craters(x, y, z, depth) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let out = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const h = hashInts(this.seed ^ (ix + a), iy + b, iz + c, 31);
      if ((h & 255) > 110) continue;
      const px = ix + a + ((h >>> 8) & 255) / 255, py = iy + b + ((h >>> 16) & 255) / 255, pz = iz + c + ((h >>> 24) & 255) / 255;
      const rad = 0.28 + (h & 63) / 63 * 0.3;
      const d = Math.sqrt((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) / rad;
      if (d < 1.6) {
        const bowl = d < 1 ? (d * d - 1) * 0.8 : 0;
        const rim = Math.exp(-((d - 1) ** 2) * 14) * 0.38;
        out += (bowl + rim) * depth * rad * 1.8;
      }
    }
    return out;
  }

  hDir(d) { return this.h(d.x, d.y, d.z); }

  // Height at a world position, plus how far that position is above it. Inside a cave that means its floor:
  // `cave` and `roof` are set, and `gap` is the distance to the nearest of the two (below 0 inside rock).
  groundAt(pos, out = {}) {
    _t.copy(pos).sub(this.center);
    const r = _t.length() || 1; _t.multiplyScalar(1 / r);
    out.ground = this.h(_t.x, _t.y, _t.z);
    out.alt = r - this.R;                 // above sea level
    out.cave = null; const l = this.raw ? null : this.cavesAt(_t.x, _t.y, _t.z);
    if (l) for (const c of l) { c.local(_t, _m); if (_m.x <= c.tm) continue; const s = c.shape(_m.x, _m.z); if (s.u > 1.8 || out.alt > (s.roof + out.ground) / 2) continue; out.ground = s.floor; out.roof = s.roof; out.cave = c; out.s = s.s; out.u = s.u; break; }
    out.clear = out.alt - out.ground;     // above ground
    out.gap = out.cave ? Math.min(out.clear, out.roof - out.alt) : out.clear; return out;
  }

  upAt(pos, out = new Vector3()) { return out.copy(pos).sub(this.center).normalize(); }

  pointOn(dir, lift = 0, out = new Vector3()) {
    return out.copy(dir).multiplyScalar(this.R + this.hDir(dir) + lift).add(this.center);
  }

  // Ground normal, from four nearby height samples.
  normalAt(dir, out = new Vector3(), e = 0.8) {
    const t = _a.set(dir.y, dir.z, dir.x).cross(dir).normalize();
    const b = _b.copy(dir).cross(t);
    const k = e / this.R;
    const s = (p, q) => { _c.copy(dir).addScaledVector(t, p * k).addScaledVector(b, q * k).normalize(); return this.hDir(_c); };
    const dx = (s(1, 0) - s(-1, 0)) / (2 * e), dy = (s(0, 1) - s(0, -1)) / (2 * e);
    return out.copy(dir).addScaledVector(t, -dx).addScaledVector(b, -dy).normalize();
  }

  // Climate: how cold (snow), how wooded and how dry a spot is.
  climate(d, h, out = {}) {
    const n = this.n2;
    const lat = Math.abs(d.y);
    out.cold = clamp(smooth(0.74, 0.93, lat + n.at(d.x * 6, d.y * 6, d.z * 6) * 0.08) + smooth(36, 54, h + n.at(d.x * 20, d.y * 20, d.z * 20) * 8), 0, 1);
    const s = this.R / 120;
    out.woods = smooth(-0.12, 0.35, n.fbm(d.x * s + 7, d.y * s, d.z * s, 2));
    out.dry = smooth(0.1, 0.4, n.at(d.x * 2.7 + 2, d.y * 2.7, d.z * 2.7 + 8) - lat * 0.25);
    out.beach = 1 - smooth(1.2, 3.4, h);
    return out;
  }

  // Is the ground here loose sand? Beaches and dry land, but not under deep water, snow or on cliffs.
  sandy(pos) {
    if (!this.sea) return false; const d = _s.copy(pos).sub(this.center).normalize(), h = this.hBase(d.x, d.y, d.z); if (h < -1.2) return false;
    const c = this.climate(d, h); if (c.cold >= 0.6 || Math.max(c.beach, c.dry) <= 0.55) return false; const was = this.raw; this.raw = true; const flat = this.normalAt(d, _n).dot(d); this.raw = was; return flat > 0.8;
  }

  // Local time of day 0..24 for a place, given the world clock.
  localTime(pos, t) {
    _t.copy(pos).sub(this.center);
    const lon = Math.atan2(_t.z, _t.x) / (Math.PI * 2);
    const v = (t / DAY + lon + 2) % 1;
    return v * 24;
  }
  sunDir(t, out = new Vector3()) {
    // The sun is overhead (noon) where local time is 12.
    const lon = (0.5 - (t / DAY)) * Math.PI * 2;
    return out.set(Math.cos(lon), 0, Math.sin(lon));
  }

  cellOf(dir) {
    const [f, u, v] = dirToFace(dir), n = this.cellsPerEdge;
    return [f, clamp(Math.floor((u + 1) / 2 * n), 0, n - 1), clamp(Math.floor((v + 1) / 2 * n), 0, n - 1)];
  }
  cellKey(f, i, j) { return (f * 1048576 + i) * 4096 + j; }

  // Everything growing or lying in one patch of ground. Always the same for the same seed.
  cell(f, i, j) {
    const key = this.cellKey(f, i, j);
    let c = this.cells.get(key);
    if (c) return c;
    // Things are laid out on the ground as it was, so that they are the same for everyone whatever has been dug.
    const giants = this.giants(), was = this.raw; this.raw = true; c = this.index === 0 ? this.makeCell0(f, i, j) : this.makeCell1(f, i, j); this.raw = was;
    if (giants.length) { for (const it of c) for (const g of giants) if (g.dir.dot(it.dir) > 0.9 && g.pos.distanceTo(it.pos) < 6.4 * g.scale + (it.r || 0) * it.scale) it.off = true; const g = this.giantAt.get(key); if (g) c.push(g); }
    // Nothing grows in the way into a cave.
    for (const it of c) { const l = this.cavesAt(it.dir.x, it.dir.y, it.dir.z); if (l && !it.off && it.type !== 'giant') for (const v of l) { v.local(it.dir, _l); if (_l.x > -5 && _l.x < v.tm + 2.5 && Math.abs(_l.z) < v.w + 2 + (it.r || 0) * it.scale || this.cut(it.dir) > 0.12) it.off = true; } }
    if (this.pits.size) for (const it of c) this.settle(it);
    if (this.cells.size > 9000) { let k = 0; for (const q of this.cells.keys()) { this.cells.delete(q); if (++k > 2500) break; } }
    this.cells.set(key, c);
    return c;
  }

  put(list, f, i, j, rnd, make) {
    const n = this.cellsPerEdge, dir = new Vector3();
    faceToDir(f, ((i + rnd()) / n) * 2 - 1, ((j + rnd()) / n) * 2 - 1, dir);
    const h = this.hDir(dir), spin = rnd() * Math.PI * 2, r1 = rnd(), r2 = rnd(), r3 = rnd();
    const it = make(dir, h, r1, r2, r3);
    if (!it) return;
    it.id = `${this.index}/${f}/${i}/${j}/${list.length}`;
    it.dir = dir; it.h = h; it.spin = spin; it.planet = this.index;
    it.pos = this.pointOn(dir, it.lift || 0);
    list.push(it);
  }

  orient(it, out = new Quaternion()) {
    const lay = it.kind === 'scrap' || it.kind === 'wreck' || it.kind === 'rock';
    const nrm = it.nrm && lay ? it.nrm : lay ? this.normalAt(it.dir, _t) : it.dir;
    out.setFromUnitVectors(UP, nrm);
    return out.multiply(new Quaternion().setFromAxisAngle(UP, it.spin));
  }

  makeCell0(f, i, j) {
    const rnd = mulberry(hashInts(this.seed, f, i, j)), list = [], cl = {};
    const mid = faceToDir(f, ((i + 0.5) / this.cellsPerEdge) * 2 - 1, ((j + 0.5) / this.cellsPerEdge) * 2 - 1, new Vector3());
    const mh = this.hDir(mid); this.climate(mid, mh, cl);
    const slopeOk = (dir, lim) => this.normalAt(dir, _t).dot(dir) > lim;
    if (mh > 0.5) {
      const nt = Math.floor(cl.woods * 4.6 * (1 - cl.dry * 0.6) + rnd() * 1.1);
      for (let k = 0; k < nt; k++) this.put(list, f, i, j, rnd, (dir, h, a, b) => {
        if (h < 2.2 || h > 52 || !slopeOk(dir, 0.8)) return null;
        this.climate(dir, h, cl);
        let type = cl.cold > 0.45 ? 'pine' : cl.dry > 0.6 ? (a < 0.5 ? 'dead' : 'oak') : a < 0.3 ? 'pine' : a < 0.64 ? 'oak' : a < 0.95 ? 'birch' : 'dead';
        if (h < 4.2 && cl.cold < 0.3) type = 'palm';
        return { kind: 'tree', type, scale: 0.8 + b * 0.55, r: 0.32, lift: -0.15, hp: 6 };
      });
      if (rnd() < 0.62) this.put(list, f, i, j, rnd, (dir, h, a, b) => h > 0.6 && slopeOk(dir, 0.7) ? { kind: 'rock', type: a < 0.5 ? 0 : 1, scale: 0.45 + b * b * 1.5, r: 0.8, hp: 6 } : null);
      if (rnd() < 0.6) this.put(list, f, i, j, rnd, (dir, h, a, b) => h > 2.4 && h < 40 ? { kind: 'pick', type: a < 0.5 ? 'stick' : a < 0.78 ? 'pebble' : 'fern', scale: 0.85 + b * 0.4 } : null);
      if (rnd() < 0.45) this.put(list, f, i, j, rnd, (dir, h, a, b) => h > 2.4 && h < 40 ? { kind: 'pick', type: a < 0.55 ? 'fern' : 'pebble', scale: 0.85 + b * 0.4 } : null);
      if (rnd() < 0.24) this.put(list, f, i, j, rnd, (dir, h, a, b) => {
        if (h < 2.6 || h > 36 || this.climate(dir, h, cl).cold > 0.6) return null;
        return { kind: 'bush', type: a < 0.62 ? 'berry' : a < 0.75 ? 'potato' : a < 0.88 ? 'tomato' : 'corn', scale: 0.85 + b * 0.35 };
      });
    }
    // Loose scrap: always single pieces, richer under water.
    const wet = mh < -1.5, ns = Math.floor((wet ? 0.7 : 0.62) + rnd() * 1.15);
    for (let k = 0; k < ns; k++) this.put(list, f, i, j, rnd, (dir, h, a, b) => {
      if (h > -0.4 && h < 0.3) return null;
      return { kind: 'scrap', type: SCRAP_TYPES[(a * SCRAP_TYPES.length) | 0], scale: 0.85 + b * 0.4, lift: 0.02 };
    });
    if (rnd() < (wet ? 0.05 : 0.036)) this.put(list, f, i, j, rnd, (dir, h, a, b, c) => slopeOk(dir, 0.86) && Math.abs(h) > 1
      ? { kind: 'wreck', type: WRECK_TYPES[(a * WRECK_TYPES.length) | 0], scale: 0.85 + b * 0.5, r: 1.3, hp: 14, lift: -0.12, sentry: h > 3 && c < 0.2 } : null);
    return list;
  }

  makeCell1(f, i, j) {
    const rnd = mulberry(hashInts(this.seed, f, i, j)), list = [];
    const n = Math.floor(rnd() * 2.2);
    for (let k = 0; k < n; k++) this.put(list, f, i, j, rnd, (dir, h, a, b) => ({ kind: 'rock', type: a < 0.5 ? 2 : 3, scale: 0.4 + b * b * 2, r: 0.8, hp: 6 }));
    if (rnd() < 0.3) this.put(list, f, i, j, rnd, (dir, h, a, b) => ({ kind: 'ore', type: a < 0.42 ? 'titan' : a < 0.7 ? 'crystal' : 'ice', scale: 0.8 + b * 0.5, r: 0.7, hp: 8 }));
    if (rnd() < 0.25) this.put(list, f, i, j, rnd, (dir, h, a, b) => ({ kind: 'scrap', type: SCRAP_TYPES[(a * SCRAP_TYPES.length) | 0], scale: 0.85 + b * 0.4, lift: 0.02 }));
    if (rnd() < 0.03) this.put(list, f, i, j, rnd, (dir, h, a, b, c) => ({ kind: 'wreck', type: WRECK_TYPES[(a * WRECK_TYPES.length) | 0], scale: 0.9 + b * 0.5, r: 1.3, hp: 14, lift: -0.12, sentry: c < 0.35 }));
    return list;
  }

  // Calls fn(item) for things within `range` metres (by cell, so slightly further too).
  eachNear(pos, range, fn) {
    for (const [f, i, j] of this.cellsNear(pos, range)) for (const it of this.cell(f, i, j)) if (!it.off) fn(it);
    for (const c of this.caves()) if (c.mid.distanceToSquared(pos) < (c.rad + range + 12) ** 2) for (const it of c.items) if (it.pos.distanceToSquared(pos) < (range + 4) ** 2) fn(it);
  }
  cellsNear(pos, range) {
    const up = this.upAt(pos, new Vector3());
    const t = new Vector3(up.y, up.z, up.x).cross(up).normalize(), b = new Vector3().copy(up).cross(t);
    const step = CELL * 0.62, m = Math.ceil(range / step), seen = new Set(), out = [], d = new Vector3();
    for (let x = -m; x <= m; x++) for (let y = -m; y <= m; y++) {
      if (x * x + y * y > (m + 0.5) * (m + 0.5)) continue;
      d.copy(up).addScaledVector(t, x * step / this.R).addScaledVector(b, y * step / this.R).normalize();
      const c = this.cellOf(d), k = this.cellKey(c[0], c[1], c[2]);
      if (!seen.has(k)) { seen.add(k); out.push(c); }
    }
    return out;
  }

  item(id) {
    if (id[2] === 'c') { const [, , k, i] = id.split('/').map(Number), c = this.caves().find(c => c.k === k); return c && c.items[i] || null; }
    const [, f, i, j, k] = id.split('/').map(Number);
    const n = this.cellsPerEdge;
    if (!(f >= 0 && f < 6 && i >= 0 && i < n && j >= 0 && j < n)) return null;
    if (id.endsWith('/g')) { this.giants(); return this.giantAt.get(this.cellKey(f, i, j)) || null; } const it = this.cell(f, i, j)[k]; return it && !it.off ? it : null;
  }

  // A pleasant place to start: gentle land close to a coast, not under trees.
  findStart() {
    if (this.start_) return this.start_.clone(); const was = this.raw; this.raw = true; this.start_ = this.seekStart(); this.raw = was; return this.start_.clone();
  }
  seekStart() {
    const rnd = mulberry(hashInts(this.seed, 9, 9, 9)), d = new Vector3(), e = new Vector3();
    let best = null, bs = -1e9;
    for (let k = 0; k < 2500; k++) {
      d.set(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.55, rnd() * 2 - 1).normalize();
      const h = this.hDir(d); if (h < 3 || h > 14) continue;
      const flat = this.normalAt(d, _t, 4).dot(d); if (flat < 0.985) continue;
      let coast = 0, cl = this.climate(d, h);
      for (let a = 0; a < 8; a++) {
        e.set(Math.cos(a * 0.785), Math.sin(a * 0.785), Math.sin(a * 1.3)).cross(d).normalize();
        e.multiplyScalar(75 / this.R).add(d).normalize(); if (this.hDir(e) < -1) coast++;
      }
      const s = flat * 60 + Math.min(coast, 3) * 2 - cl.cold * 12 - cl.dry * 3 + cl.woods * 2;
      if (s > bs) { bs = s; best = d.clone(); }
    }
    if (!best) for (let k = 0; k < 4000 && !best; k++) { d.set(rnd() * 2 - 1, rnd() - 0.5, rnd() * 2 - 1).normalize(); if (this.hDir(d) > 1.5) best = d.clone(); }
    return best || new Vector3(1, 0, 0);
  }
}

export function makePlanets(seedText, size, gen = 2) {
  const seed = hashString(String(seedText));
  const R = SIZES[size] || SIZES.medium;
  const R2 = Math.round(R * 0.6);
  const dist = 5200 + R * 2.4;
  const a = new Planet(0, seed, R, new Vector3(0, 0, 0), gen);
  const b = new Planet(1, seed, R2, new Vector3(dist * 0.86, dist * 0.34, dist * 0.38), gen);
  return [a, b];
}

// Which planet's pull is strongest here, and the summed gravity vector.
export function gravityAt(planets, pos, out) {
  out.set(0, 0, 0);
  let best = planets[0], bg = -1;
  for (const p of planets) {
    _t.copy(p.center).sub(pos);
    const r = Math.max(_t.length(), p.R * 0.5), g = p.g * (p.R / r) ** 2;
    out.addScaledVector(_t.multiplyScalar(1 / r), g);
    if (g > bg) { bg = g; best = p; }
  }
  return best;
}
