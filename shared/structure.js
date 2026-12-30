// A structure is anything players build: a base, car, boat or rocket. It is a rigid grid of
// pieces with its own position and rotation, so a moving base works exactly like a still one.
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { PIECES, S, H, pieceMaxHp, ROOTS } from './data.js';

const HS = S / 2;
const _v = new Vector3(), _w = new Vector3(), _d = new Vector3(), _q = new Quaternion();
const Y = new Vector3(0, 1, 0);

export function slotKey(p) {
  const sl = PIECES[p.t].slot;
  if (sl === 'floor') return `f:${p.x},${p.y},${p.z}`;
  if (sl === 'edge') return `e:${p.x},${p.y},${p.z},${p.d}`;
  if (sl === 'stairs') return `s:${p.x},${p.y},${p.z}`;
  if (sl === 'ladder') return `l:${p.x},${p.y},${p.z},${p.r}`;
  if (sl === 'wheel') return `w:${p.x},${p.y},${p.z},${p.d}`;
  if (sl === 'under') return `u:${p.x},${p.y},${p.z}`;
  return `p:${p.id}`;
}

// Where a piece sits in its structure's own space: position and turn about local up.
export function pieceLocal(p, out = {}) {
  const sl = PIECES[p.t].slot;
  const pos = out.pos || (out.pos = new Vector3());
  out.yaw = 0;
  switch (sl) {
    case 'floor': case 'stairs': pos.set(p.x * S, p.y * H, p.z * S); out.yaw = (p.r || 0) * Math.PI / 2; break;
    case 'edge':
      if (p.d === 0) { pos.set(p.x * S - HS, p.y * H, p.z * S); out.yaw = Math.PI / 2; } else pos.set(p.x * S, p.y * H, p.z * S - HS);
      if (p.r) out.yaw += Math.PI; break;
    case 'ladder': pos.set(p.x * S, p.y * H, p.z * S); out.yaw = (p.r || 0) * Math.PI / 2; break;
    case 'wheel': pos.set(p.x * S + p.d * (HS + 0.2), p.y * H - 0.32, p.z * S); out.yaw = p.d > 0 ? 0 : Math.PI; break;
    case 'under': pos.set(p.x * S, p.y * H - 0.3, p.z * S); break;
    default: pos.set(p.p[0], p.p[1], p.p[2]); out.yaw = p.r || 0;
  }
  return out;
}

// Solid boxes for one piece, in structure space: {c: centre, h: half size, q: rotation or null}
const loc = {};
export function pieceBoxes(p, isBase) {
  const d = PIECES[p.t]; pieceLocal(p, loc);
  const pos = loc.pos, yaw = loc.yaw, out = [];
  const q = Math.abs(yaw) > 1e-4 ? new Quaternion().setFromAxisAngle(Y, yaw) : null;
  const add = (x, y, z, hx, hy, hz, tilt, part) => {
    const c = new Vector3(x, y, z); if (q) c.applyQuaternion(q); c.add(pos);
    let qq = q; if (tilt) { qq = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), tilt); if (q) qq.premultiply(q); }
    out.push({ c, h: new Vector3(hx, hy, hz), q: qq, p, part, rad: Math.hypot(hx, hy, hz) });
  };
  switch (p.t) {
    case 'foundation': add(0, isBase ? -0.6 : -0.15, 0, HS, isBase ? 0.6 : 0.15, HS); break;
    case 'treeplat': add(0, -0.1, -0.85, HS, 0.1, 0.4); add(0, -0.1, 0.85, HS, 0.1, 0.4); add(-0.85, -0.1, 0, 0.4, 0.1, 0.45); add(0.85, -0.1, 0, 0.4, 0.1, 0.45); break;
    case 'floor': add(0, -0.1, 0, HS, 0.1, HS); break;
    case 'carbase': add(0, -0.16, 0, HS, 0.16, HS); break;
    case 'rocketbase': add(0, -0.15, 0, HS, 0.15, HS); break;
    case 'hull': add(0, -0.35, 0, HS, 0.35, HS); break;
    case 'roof': add(0, -0.1, 0, HS, 0.1, HS); add(0, 0.62, 0.06, HS, 0.07, Math.hypot(HS, 0.7), Math.atan2(1.4, S)); break;
    case 'nosecone': add(0, 0.05, 0, HS, 0.25, HS); add(0, 0.9, 0, 0.9, 0.6, 0.9); add(0, 1.9, 0, 0.4, 0.5, 0.4); break;
    case 'wall': case 'propeller':
      if (p.t === 'propeller') { add(0, -0.45, -0.25, 0.5, 0.35, 0.3); break; }
      add(0, H / 2 - 0.05, 0, HS, H / 2 - 0.05, 0.08); break;
    case 'window': add(0, H / 2 - 0.05, 0, HS, H / 2 - 0.05, 0.07); break;
    case 'halfwall': add(0, 0.5, 0, HS, 0.5, 0.08); break;
    case 'door':
      add(-0.96, H / 2 - 0.05, 0, 0.29, H / 2 - 0.05, 0.1); add(0.96, H / 2 - 0.05, 0, 0.29, H / 2 - 0.05, 0.1); add(0, 2.42, 0, 0.7, 0.23, 0.1);
      if (!(p.st && p.st.on)) add(0, 1.1, 0, 0.7, 1.1, 0.06, 0, 'leaf'); break;
    case 'stairs': add(0, H / 2 - 0.16, 0, HS * 0.9, 0.1, Math.hypot(HS, H / 2), Math.atan2(H, S)); break;
    case 'ladder': add(0, H / 2, -HS + 0.16, 0.34, H / 2, 0.05, 0, 'ladder'); break;
    case 'wheel': add(0, -0.12, 0, 0.17, 0.42, 0.42); break;
    case 'gasengine': case 'ionengine': add(0, -0.55, 0, 0.55, 0.6, 0.55); break;
    default: {
      const [w, h, l] = d.size; add(0, h / 2, 0, w / 2, h / 2, l / 2);
    }
  }
  return out;
}

export class Structure {
  constructor(data) {
    this.id = data.id; this.planet = data.planet | 0; this.kind = data.kind; this.name = data.name || '';
    this.pos = new Vector3().fromArray(data.pos); this.quat = new Quaternion().fromArray(data.quat);
    this.vel = new Vector3().fromArray(data.vel || [0, 0, 0]); this.ang = new Vector3().fromArray(data.ang || [0, 0, 0]);
    this.pieces = new Map(); this.slots = new Map();
    this.air = data.air || {}; this.owner = data.owner || null; this.by = data.by || ''; this.tree = data.tree || null; this.fuel = 0; this.auto = data.auto ? { to: data.auto.to ? 1 : 0 } : null; this.pads = data.pads || [null, null]; // where a rocket last stood on each planet
    for (const p of data.pieces || []) this.pieces.set(p.id, p);
    this.rev = 0; this.touch();
  }
  get mobile() { return this.kind !== 'base'; }

  touch() {
    this.rev++;
    this.slots.clear(); this.boxes = []; this.radius = 1.5; this.rooms_ = null; this.phys_ = null; this.support_ = null; this.byType_ = null; this.grid_ = null;
    for (const p of this.pieces.values()) {
      this.slots.set(slotKey(p), p);
      for (const b of pieceBoxes(p, this.kind === 'base')) { this.boxes.push(b); const r = b.c.length() + b.rad; if (r > this.radius) this.radius = r; }
    }
  }
  // Boxes near a local point. Large bases use a coarse grid so lookups stay quick.
  near(x, y, z, r) {
    if (this.boxes.length < 60) return this.boxes;
    if (!this.grid_) {
      this.grid_ = new Map();
      for (const b of this.boxes) {
        const x0 = Math.floor((b.c.x - b.rad) / 5), x1 = Math.floor((b.c.x + b.rad) / 5), z0 = Math.floor((b.c.z - b.rad) / 5), z1 = Math.floor((b.c.z + b.rad) / 5);
        for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 4096 + j; let l = this.grid_.get(k); if (!l) this.grid_.set(k, l = []); l.push(b); }
      }
    }
    if (r > 2.4) return this.boxes;
    const i0 = Math.floor((x - r) / 5), i1 = Math.floor((x + r) / 5), j0 = Math.floor((z - r) / 5), j1 = Math.floor((z + r) / 5);
    if (i0 === i1 && j0 === j1) return this.grid_.get(i0 * 4096 + j0) || [];
    const out = new Set(); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const b of this.grid_.get(i * 4096 + j) || []) out.add(b);
    return out;
  }
  has(k) { return this.slots.has(k); }
  toLocal(v, out = new Vector3()) { return out.copy(v).sub(this.pos).applyQuaternion(_q.copy(this.quat).conjugate()); }
  toWorld(v, out = new Vector3()) { return out.copy(v).applyQuaternion(this.quat).add(this.pos); }
  dirToLocal(v, out = new Vector3()) { return out.copy(v).applyQuaternion(_q.copy(this.quat).conjugate()); }
  dirToWorld(v, out = new Vector3()) { return out.copy(v).applyQuaternion(this.quat); }
  piecePos(p, out = new Vector3(), lift = 0) { pieceLocal(p, loc); out.copy(loc.pos); out.y += lift; return this.toWorld(out, out); }
  velAt(world, out = new Vector3()) { return out.copy(world).sub(this.pos).cross(this.ang).negate().add(this.vel); }
  of(t) {
    if (!this.byType_) { this.byType_ = new Map(); for (const p of this.pieces.values()) { let l = this.byType_.get(p.t); if (!l) this.byType_.set(p.t, l = []); l.push(p); } }
    return this.byType_.get(t) || [];
  }
  data(full) {
    return {
      id: this.id, planet: this.planet, kind: this.kind, name: this.name, pos: r3(this.pos, 1e4), quat: this.quat.toArray().map(v => Math.round(v * 1e6) / 1e6),
      vel: r3(this.vel), ang: r3(this.ang), tree: this.tree, pads: this.kind === 'rocket' ? this.pads : undefined, auto: full && this.auto ? { to: this.auto.to } : undefined, air: full ? this.air : undefined,  owner: this.owner, by: this.by,
      pieces: [...this.pieces.values()].map(p => full ? p : pubPiece(p)),
    };
  }
}
export const r3 = (v, k = 1000) => [Math.round(v.x * k) / k, Math.round(v.y * k) / k, Math.round(v.z * k) / k];

// What every player may know about a piece. Contents, programs and permissions stay private.
export function pubPiece(p) {
  const o = { id: p.id, t: p.t, hp: Math.round(p.hp) };
  for (const k of ['m', 'x', 'y', 'z', 'd', 'r', 'p', 'st']) if (p[k] !== undefined) o[k] = p[k];
  return o;
}

// ---- Support: every floor must lead back to a foundation, at most 3 cells out from a wall. ----
const EDGES = [[0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 1, 1]]; // x offset, z offset, d of the four edges of a cell
const isFloor = p => p && PIECES[p.t].slot === 'floor';
const walls = p => p && PIECES[p.t].slot === 'edge' && p.t !== 'halfwall' && p.t !== 'propeller';

export function support(s) {
  if (s.support_) return s.support_;
  const cost = new Map(), queue = [];
  for (const p of s.pieces.values()) if (PIECES[p.t].root) { const k = slotKey(p); cost.set(k, 0); queue.push(k); }
  const relax = (k, c) => { if (s.slots.has(k) && (cost.get(k) ?? 99) > c && c <= 2) { cost.set(k, c); queue.push(k); } };
  for (let qi = 0; qi < queue.length; qi++) {
    const k = queue[qi], p = s.slots.get(k), c = cost.get(k), { x, y, z } = p;
    if (isFloor(p)) {
      if (PIECES[p.t].roof || p.t === 'nosecone') continue;
      for (const [a, b, d] of EDGES) relax(`e:${x + a},${y},${z + b},${d}`, c);
      relax(`f:${x + 1},${y},${z}`, c + 1); relax(`f:${x - 1},${y},${z}`, c + 1); relax(`f:${x},${y},${z + 1}`, c + 1); relax(`f:${x},${y},${z - 1}`, c + 1);
      relax(`s:${x},${y},${z}`, c); relax(`u:${x},${y},${z}`, c); relax(`w:${x},${y},${z},1`, c); relax(`w:${x},${y},${z},-1`, c);
      for (let r = 0; r < 4; r++) relax(`l:${x},${y},${z},${r}`, c);
      // Ladders can also hang below a platform's edge.
      for (let r = 0; r < 4; r++) { const [hx, hz] = SIDE[r]; relax(`l:${x + hx},${y - 1},${z + hz},${(r + 2) % 4}`, c); }
    } else if (PIECES[p.t].slot === 'edge') {
      if (walls(p)) {
        const up = y + 1;
        relax(`e:${x},${up},${z},${p.d}`, c);
        relax(`f:${x},${up},${z}`, c); relax(p.d === 0 ? `f:${x - 1},${up},${z}` : `f:${x},${up},${z - 1}`, c);
      }
    } else if (PIECES[p.t].slot === 'ladder') { relax(`l:${x},${y - 1},${z},${p.r}`, c); relax(`l:${x},${y + 1},${z},${p.r}`, c); }
    else if (PIECES[p.t].slot === 'stairs') relax(`f:${x},${y + 1},${z}`, c + 1);
  }
  return s.support_ = cost;
}
export const SIDE = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // direction a ladder with turn r leans toward

// Would this piece be held up? Returns null if so, or a plain reason if not.
export function supportedAt(s, p) {
  const d = PIECES[p.t], cost = support(s), get = k => cost.get(k) ?? 99, { x, y, z } = p;
  if (d.slot === 'floor') {
    if (d.root) {
      if (y !== 0) return 'Foundations stay on the ground level';
      if (d.root !== s.kind) return s.mobile ? 'Use the same kind of foundation' : 'That foundation is for a vehicle';
      if (p.t === 'treeplat' && !(s.tree && s.tree.endsWith('/g'))) return 'Aim at a tree trunk';
      for (const [a, b] of SIDE) if (get(`f:${x + a},0,${z + b}`) === 0) return null;
      return 'Must touch another foundation';
    }
    if (y <= 0) return 'Needs walls under it';
    for (const [a, b, e] of EDGES) if (walls(s.slots.get(`e:${x + a},${y - 1},${z + b},${e}`)) && get(`e:${x + a},${y - 1},${z + b},${e}`) <= 3) return null;
    if (p.t === 'nosecone' || d.roof) {
      for (const [a, b] of SIDE) { const n = s.slots.get(`f:${x + a},${y},${z + b}`); if (n && get(`f:${x + a},${y},${z + b}`) < 3 && !PIECES[n.t].roof && n.t !== 'nosecone') return null; }
      return 'Needs a wall under it';
    }
    let best = 99;
    for (const [a, b] of SIDE) { const n = s.slots.get(`f:${x + a},${y},${z + b}`); if (n && !PIECES[n.t].roof && n.t !== 'nosecone') best = Math.min(best, get(`f:${x + a},${y},${z + b}`)); }
    if (best <= 1) return null;
    return best < 99 ? 'Too far from a wall. Add support below' : 'Needs a wall under it';
  }
  if (d.slot === 'edge') {
    if (p.t === 'propeller') {
      if (s.kind !== 'boat') return 'Goes on the back of a boat hull';
      const a = !!s.slots.get(`f:${x},0,${z}`), b = !!s.slots.get(`f:${x},0,${z - 1}`);
      return y === 0 && p.d === 1 && a !== b ? null : 'Goes on the front or back edge of a hull';
    }
    if (get(`f:${x},${y},${z}`) <= 3 && !blockedTop(s, x, y, z)) return null;
    const o = p.d === 0 ? [x - 1, z] : [x, z - 1];
    if (get(`f:${o[0]},${y},${o[1]}`) <= 3 && !blockedTop(s, o[0], y, o[1])) return null;
    const u = s.slots.get(`e:${x},${y - 1},${z},${p.d}`);
    if (walls(u) && get(`e:${x},${y - 1},${z},${p.d}`) <= 3) return null;
    return 'Needs a floor or a wall under it';
  }
  if (d.slot === 'stairs') return get(`f:${x},${y},${z}`) <= 3 && !blockedTop(s, x, y, z) ? null : 'Needs a floor under it';
  if (d.slot === 'ladder') {
    if (get(`f:${x},${y},${z}`) <= 3) return null;
    const [hx, hz] = SIDE[p.r];
    if (get(`f:${x + hx},${y + 1},${z + hz}`) <= 3 || get(`l:${x},${y + 1},${z},${p.r}`) <= 3 || get(`l:${x},${y - 1},${z},${p.r}`) <= 3) return null;
    return 'Needs a floor, a platform edge or another ladder';
  }
  if (d.slot === 'wheel') {
    if (s.kind !== 'car') return 'Goes on a vehicle foundation';
    if (!s.slots.get(`f:${x},0,${z}`) || s.slots.get(`f:${x + p.d},0,${z}`)) return 'Goes on the outer side of a vehicle foundation';
    return null;
  }
  if (d.slot === 'under') return s.kind === 'rocket' && s.slots.get(`f:${x},0,${z}`) ? null : 'Goes under a rocket foundation';
  return null;
}
function blockedTop(s, x, y, z) { const f = s.slots.get(`f:${x},${y},${z}`); return !!f && (PIECES[f.t].roof || f.t === 'nosecone'); }

// Pieces that would fall if nothing held them any more.
export function unsupported(s) {
  s.support_ = null;
  const cost = support(s), out = [];
  for (const p of s.pieces.values()) {
    if (PIECES[p.t].slot === 'free') { if (p.on && !s.slots.has(p.on)) out.push(p); continue; }
    if (!cost.has(slotKey(p))) out.push(p);
  }
  return out;
}

// Does a free piece overlap another free piece, a wall or stairs?
export function freeClash(s, p) {
  const [w, h, l] = PIECES[p.t].size, r = Math.max(w, l) / 2, c = Math.cos(p.r || 0), n = Math.sin(p.r || 0);
  const hx = Math.abs(w / 2 * c) + Math.abs(l / 2 * n) - 0.04, hz = Math.abs(w / 2 * n) + Math.abs(l / 2 * c) - 0.04;
  for (const b of s.near(p.p[0], p.p[1], p.p[2], r + 0.2)) {
    if (b.p.id === p.id ) continue;
    const bs = PIECES[b.p.t].slot; if (bs === 'floor' && b.c.y <= p.p[1] + 0.05) continue;
    let bx = b.h.x, bz = b.h.z, by = b.h.y;
    if (b.q) { // bounding box of the turned box
      const ex = _v.set(1, 0, 0).applyQuaternion(b.q), ax = Math.abs(ex.x) * b.h.x, az = Math.abs(ex.z) * b.h.x, ay = Math.abs(ex.y) * b.h.x;
      const ey = _w.set(0, 1, 0).applyQuaternion(b.q), ez = _d.set(0, 0, 1).applyQuaternion(b.q);
      bx = ax + Math.abs(ey.x) * b.h.y + Math.abs(ez.x) * b.h.z; bz = az + Math.abs(ey.z) * b.h.y + Math.abs(ez.z) * b.h.z; by = ay + Math.abs(ey.y) * b.h.y + Math.abs(ez.y) * b.h.z;
    }
    if (Math.abs(b.c.x - p.p[0]) < bx + hx && Math.abs(b.c.z - p.p[2]) < bz + hz && Math.abs(b.c.y - (p.p[1] + h / 2)) < by + h / 2 - 0.04) return true;
  }
  return false;
}

// ---- Sealed rooms. Air spreads between cells until a metal or alloy piece stops it. ----
const holds = p => {
  if (!p) return false; const d = PIECES[p.t];
  if (!d.seal) return false;
  if (p.t === 'door' && p.st && p.st.on) return false;
  if (d.root) return true;
  return !d.units || (p.m | 0) >= 1;
};
export function rooms(s) {
  if (s.rooms_) return s.rooms_;
  let x0 = 1e9, x1 = -1e9, y1 = 0, z0 = 1e9, z1 = -1e9;
  for (const p of s.pieces.values()) if (p.x !== undefined) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y1 = Math.max(y1, p.y); }
  const res = { cell: new Map(), list: [], leaks: 0, inside: 0 };
  if (x0 > x1) return s.rooms_ = res;
  x0--; z0--; x1++; z1++; y1++;
  const y0 = -1, K = (x, y, z) => `${x},${y},${z}`;
  const flood = (sx, sy, sz, id) => {
    const st = [[sx, sy, sz]], cells = []; res.cell.set(K(sx, sy, sz), id);
    const go = (x, y, z, wall) => {
      if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) return;
      const k = K(x, y, z); if (res.cell.has(k) || holds(s.slots.get(wall))) return;
      res.cell.set(k, id); st.push([x, y, z]);
    };
    while (st.length) {
      const [x, y, z] = st.pop(); cells.push([x, y, z]);
      go(x + 1, y, z, `e:${x + 1},${y},${z},0`); go(x - 1, y, z, `e:${x},${y},${z},0`);
      go(x, y, z + 1, `e:${x},${y},${z + 1},1`); go(x, y, z - 1, `e:${x},${y},${z},1`);
      go(x, y + 1, z, `f:${x},${y + 1},${z}`); go(x, y - 1, z, `f:${x},${y},${z}`);
    }
    return cells;
  };
  flood(x0, y0, z0, 'out');
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    const k = K(x, y, z); if (res.cell.has(k)) continue;
    const cells = flood(x, y, z, k);
    for (const c of cells) res.cell.set(K(...c), k);
    res.list.push({ id: k, size: cells.length, cells });
    res.inside += cells.length;
  }
  // Leaks: open sides of floored cells that still touch the outside.
  for (const p of s.pieces.values()) {
    if (!isFloor(p) || PIECES[p.t].roof || p.t === 'nosecone') continue;
    const { x, y, z } = p; if (res.cell.get(K(x, y, z)) !== 'out') continue;
    if (y > 0 && !s.slots.has(`e:${x},${y},${z},0`) && !s.slots.has(`e:${x + 1},${y},${z},0`) && !s.slots.has(`e:${x},${y},${z},1`) && !s.slots.has(`e:${x},${y},${z + 1},1`)) continue; // just a ceiling
    const open = (k, a, b, c) => { if (!holds(s.slots.get(k)) && res.cell.get(K(a, b, c)) === 'out' && !s.slots.has(`f:${a},${y},${c}`)) res.leaks++; };
    open(`e:${x},${y},${z},0`, x - 1, y, z); open(`e:${x + 1},${y},${z},0`, x + 1, y, z); open(`e:${x},${y},${z},1`, x, y, z - 1); open(`e:${x},${y},${z + 1},1`, x, y, z + 1);
    if (!holds(s.slots.get(`f:${x},${y + 1},${z}`))) res.leaks++;
  }
  return s.rooms_ = res;
}
export const cellAt = (l) => `${Math.round(l.x / S)},${Math.floor(l.y / H + 0.04)},${Math.round(l.z / S)}`;
// The sealed room a world position is in, or null.
export function roomAt(s, world) {
  s.toLocal(world, _v); if (_v.length() > s.radius + 2) return null;
  const id = rooms(s).cell.get(cellAt(_v)); return id && id !== 'out' ? id : null;
}

// ---- Collision ----
const _l = new Vector3(), _c = new Vector3(), _n = new Vector3(), _qi = new Quaternion();
// Push a sphere out of every solid box. Returns the total push; `hit` lists what was touched.
export function pushSphere(structs, pos, r, opt = {}) {
  let any = false; const nrm = opt.normal, hit = opt.hit;
  for (const s of structs) {
    if (s === opt.skip) continue;
    const rr = s.radius + r; if (s.pos.distanceToSquared(pos) > rr * rr) continue;
    s.toLocal(pos, _l);
    let moved = false;
    for (const b of s.near(_l.x, _l.y, _l.z, r)) {
      const dx = _l.x - b.c.x, dy = _l.y - b.c.y, dz = _l.z - b.c.z, br = b.rad + r;
      if (dx * dx + dy * dy + dz * dz > br * br) continue;
      _c.set(dx, dy, dz); if (b.q) _c.applyQuaternion(_qi.copy(b.q).conjugate());
      const cx = clampTo(_c.x, b.h.x), cy = clampTo(_c.y, b.h.y), cz = clampTo(_c.z, b.h.z);
      let nx = _c.x - cx, ny = _c.y - cy, nz = _c.z - cz, d2 = nx * nx + ny * ny + nz * nz, push;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); push = r - d; nx /= d; ny /= d; nz /= d; }
      else { // centre is inside the box: leave by the nearest face
        const px = b.h.x - Math.abs(_c.x), py = b.h.y - Math.abs(_c.y), pz = b.h.z - Math.abs(_c.z);
        nx = ny = nz = 0;
        if (py <= px && py <= pz) { ny = Math.sign(_c.y) || 1; push = py + r; } else if (px <= pz) { nx = Math.sign(_c.x) || 1; push = px + r; } else { nz = Math.sign(_c.z) || 1; push = pz + r; }
      }
      _n.set(nx, ny, nz); if (b.q) _n.applyQuaternion(b.q);
      _l.addScaledVector(_n, push); moved = true;
      s.dirToWorld(_n, _d); if (nrm) nrm.push(_d.clone()); if (hit) hit.push({ s, p: b.p, part: b.part, n: _d.clone(), push });
    }
    if (moved) { s.toWorld(_l, pos); any = true; }
  }
  return any;
}
const clampTo = (v, h) => v < -h ? -h : v > h ? h : v;

// First solid box along a ray. Returns {t, s, p, n (world normal), part} or null.
const _o = new Vector3(), _r = new Vector3(), _o2 = new Vector3(), _r2 = new Vector3();
export function rayStructs(structs, origin, dir, max, skip, filter) {
  let best = null, bt = max;
  for (const s of structs) {
    if (s === skip) continue;
    _d.copy(s.pos).sub(origin); const along = _d.dot(dir), d2 = _d.lengthSq() - along * along;
    if (d2 > s.radius * s.radius || along < -s.radius || along - s.radius > bt) continue;
    s.toLocal(origin, _o); s.dirToLocal(dir, _r);
    for (const b of s.boxes) {
      if (filter && !filter(b, s)) continue;
      _o2.copy(_o).sub(b.c); _r2.copy(_r);
      const pr = _o2.dot(_r2); if (_o2.lengthSq() - pr * pr > b.rad * b.rad) continue;
      if (b.q) { _qi.copy(b.q).conjugate(); _o2.applyQuaternion(_qi); _r2.applyQuaternion(_qi); }
      let t0 = -1e9, t1 = 1e9, ax = 0, sg = 0, ok = true;
      for (let a = 0; a < 3 && ok; a++) {
        const o = a === 0 ? _o2.x : a === 1 ? _o2.y : _o2.z, r = a === 0 ? _r2.x : a === 1 ? _r2.y : _r2.z, h = a === 0 ? b.h.x : a === 1 ? b.h.y : b.h.z;
        if (Math.abs(r) < 1e-9) { if (Math.abs(o) > h) ok = false; continue; }
        let a0 = (-h - o) / r, a1 = (h - o) / r, sgn = -1; if (a0 > a1) { const t = a0; a0 = a1; a1 = t; sgn = 1; }
        if (a0 > t0) { t0 = a0; ax = a; sg = sgn; } if (a1 < t1) t1 = a1; if (t0 > t1) ok = false;
      }
      if (!ok || t1 < 0 || t0 < 0 || t0 >= bt) continue;
      bt = t0; const n = new Vector3(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0); if (b.q) n.applyQuaternion(b.q);
      best = { t: t0, s, p: b.p, part: b.part, n: s.dirToWorld(n, n) };
    }
  }
  return best;
}

export function newPiece(id, t, at, tier = 0) {
  const d = PIECES[t], p = { id, t, ...at, hp: pieceMaxHp(t, tier) };
  if (d.units) p.m = tier;
  if (d.inv) p.inv = Array(d.inv).fill(null);
  if (d.cap) { p.fl = {}; for (const k in d.cap) p.fl[k] = d.start && d.start[k] || 0; }
  if (d.store) p.ch = 0;
  if (d.plant) p.pl = Array(d.plant).fill(null);
  return p;
}
export { ROOTS };
