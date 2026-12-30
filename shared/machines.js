// Power, signals, pipes, conveyors, machines, plants, room air and vehicle programs.
import { Vector3 } from '../vendor/three.core.min.js';
import { PIECES, ITEMS, COOK, FUEL, PRESS, RECIPES, CROPS } from './data.js';
import { rooms, roomAt, cellAt, pieceLocal } from './structure.js';
import { give, take, canPay, pay, room, total } from './inv.js';
import { runProgram, newRun } from './program.js';
import { rocketPower } from './vehicle.js';
import { isNight, nearestStorage, nearestFoe } from './robots.js';
import { showPlants } from './world.js';

const v = new Vector3(), w = new Vector3(), u = new Vector3(), sun = new Vector3();
// Under the rock of a cave there is no sun, wind or rain.
const buried = (W, s, p) => s.mobile ? false : p.cv_ ??= !!W.planets[s.planet].caveOf(s.piecePos(p, new Vector3(), 0.5));
export const isAmbient = (W, pos) => { const p = W.planets[0]; return pos.distanceTo(p.center) - p.R < p.atmo; };

const PRESSABLE = i => Object.hasOwn(PRESS, i);
// What a machine lets you (or a conveyor) put in.
export function accepts(p, item) {
  switch (p.t) {
    case 'storage': return true;
    case 'campfire': return Object.hasOwn(FUEL, item) || !!COOK.fire[item];
    case 'furnace': return Object.hasOwn(FUEL, item) || !!COOK.smelt[item];
    case 'generator': return Object.hasOwn(FUEL, item);
    case 'turret': return item === 'round';
    case 'recycler': return PRESSABLE(item);
    case 'oxygen': return item === 'ice';
    case 'crafter': { const r = p.cfg && RECIPES[p.cfg.recipe]; return !!r && Object.hasOwn(r.cost, item) && p.inv.reduce((n, s) => n + (s && s.i === item ? s.n : 0), 0) < Math.max(20, r.cost[item] * 4); }
    default: return false;
  }
}
// A conveyor leaves room for what the machine makes, or a furnace would fill up with wood and stop for good.
const heap = { campfire: 20, furnace: 20, recycler: 40, oxygen: 20 };
const feeds = (p, item) => {
  if (!accepts(p, item) || !(room(p.inv, item) > 0)) return false; const most = heap[p.t]; if (!most) return true;
  const n = p.inv.reduce((k, s) => k + (s && s.i === item ? s.n : 0), 0); if (n >= most) return false; if (n) return true;
  if (FUEL[item] && p.t !== 'recycler' && p.inv.some(s => s && FUEL[s.i])) return false; return p.inv.filter(s => !s).length > (p.t === 'furnace' ? 2 : 1);
};
// What a conveyor may take out.
function gives(p, item) {
  switch (p.t) {
    case 'storage': return true;
    case 'drill': return true;
    case 'campfire': return !COOK.fire[item] && !Object.hasOwn(FUEL, item);
    case 'furnace': return !COOK.smelt[item] && (item === 'coal' ? p.inv.some(s => s && s.i === 'wood') : !Object.hasOwn(FUEL, item)); // coal is its fuel, unless it is making coal
    case 'recycler': return item === 'biofuel';
    case 'crafter': { const r = p.cfg && RECIPES[p.cfg.recipe]; return !!r && item === r.out; }
    default: return false;
  }
}

function graph(W) {
  if (W.graph_ && W.graph_.rev === W.linkRev) return W.graph_;
  const g = W.graph_ = { rev: W.linkRev, nets: [], sig: new Map(), pipes: [], belts: [], all: [] }, parent = new Map();
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; }, at = new Map();
  for (const s of W.structs.values()) {
    let first = null;
    for (const p of s.pieces.values()) {
      const d = PIECES[p.t]; if (d.slot !== 'free' && p.t !== 'door') continue; const k = `${s.id}:${p.id}`; at.set(k, [s, p]); g.all.push([s, p]); parent.set(k, k);
      if (s.mobile && (d.gen || d.store || d.pow || p.t === 'lamp')) { if (first) parent.set(k, find(first)); else first = k; } // vehicles are wired up inside
    }
  }
  for (const l of W.links.values()) {
    const ka = `${l.a[0]}:${l.a[1]}`, kb = `${l.b[0]}:${l.b[1]}`, A = at.get(ka), B = at.get(kb); if (!A || !B) continue;
    if (l.k === 'power') parent.set(find(ka), find(kb)); else if (l.k === 'signal') { if (!g.sig.has(kb)) g.sig.set(kb, []); g.sig.get(kb).push(A[1]); } else if (l.k === 'pipe') g.pipes.push([A, B]); else g.belts.push([A, B, l]);
  }
  const nets = new Map(); for (const [k, x] of at) { const d = PIECES[x[1].t]; if (!(d.gen || d.store || d.pow || x[1].t === 'lamp')) continue; const r = find(k); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(x); }
  g.nets = [...nets.values()]; return g;
}

const setSt = (W, s, p, k, val) => { p.st = p.st || {}; if (p.st[k] === val) return; p.st[k] = val; W.pieceChanged(s, p); };
const roomFor = (inv, list) => list.every(([i, n]) => room(inv, i) >= n);

export function tickMachines(W, dt) {
  const G = graph(W); W.mt = (W.mt || 0) + 1;
  // 1. Signals. Each machine is on unless a signal wire says otherwise.
  for (const [s, p] of G.all) {
    const ins = G.sig.get(`${s.id}:${p.id}`), any = ins && ins.some(x => x.so); p.en = !ins || any;
    switch (p.t) {
      case 'switch': p.so = !!(p.st && p.st.on); break;
      case 'sensor': p.so = sense(W, s, p); setSt(W, s, p, 'w', p.so ? 1 : 0); break;
      case 'logic': { const m = p.cfg && p.cfg.mode || 'and'; p.so = !ins ? m === 'not' : m === 'and' ? ins.every(x => x.so) : m === 'or' ? any : !any; setSt(W, s, p, 'w', p.so ? 1 : 0); break; }
      case 'door': if (ins && !!(p.st && p.st.on) !== any) { p.st = { ...p.st, on: any }; s.touch(); W.pieceChanged(s, p); } break;
      case 'controller': p.sin = !!any; program(W, s, p, dt); break;
    }
  }
  // 2. Power
  for (const net of G.nets) {
    let sup = 0, dem = 0, ch = 0, chMax = 0; const gens = [];
    for (const [s, p] of net) {
      const d = PIECES[p.t];
      if ((p.t === 'solar' || p.t === 'windmill') && buried(W, s, p)) setSt(W, s, p, 'w', 0);
      else if (p.t === 'solar') { const pl = W.planets[s.planet]; s.piecePos(p, v); const e = pl.upAt(v, u).dot(pl.sunDir(W.t, sun)); sup += d.gen * Math.max(0, Math.min(1, e * 2.2)); }
      else if (p.t === 'windmill') { const on = isAmbient(W, s.pos); if (on) sup += d.gen * (0.9 + 0.35 * Math.sin(W.t / 37 + p.id)); setSt(W, s, p, 'w', on ? 1 : 0); }
      else if (p.t === 'generator') gens.push([s, p]);
      else if (d.store) { ch += p.ch || 0; chMax += d.store; }
      else { p.want = p.en && wants(W, s, p) ? d.pow || 0.2 : 0; dem += p.want; }
    }
    // Generators only burn fuel when something needs it.
    for (const [s, p] of gens) {
      const need = p.en !== false && (sup < dem || ch < chMax - 1); let run = false;
      if (need) { if (!(p.burn > 0)) { const f = p.inv[0]; if (p.fl.fuel >= 1) { p.fl.fuel -= 1; p.burn = 9; } else if (f && FUEL[f.i]) { p.burn = (p.burn || 0) + FUEL[f.i]; f.n--; if (!f.n) p.inv[0] = null; } } if (p.burn > 0) { p.burn -= dt; sup += PIECES.generator.gen; run = true; } }
      setSt(W, s, p, 'w', run ? 1 : 0);
    }
    const ok = sup >= dem - 0.01 || ch > (dem - sup) * dt; const info = [Math.round(sup * 10) / 10, Math.round(dem * 10) / 10, Math.round(ch), chMax];
    let left = (ok ? sup - dem : sup) * dt;
    for (const [s, p] of net) {
      const d = PIECES[p.t]; p.net = info;
      if (d.store) { const c0 = p.ch || 0; p.ch = Math.max(0, Math.min(d.store, c0 + left)); left -= p.ch - c0; setSt(W, s, p, 'lv', Math.round(p.ch / d.store * 5)); }
      else if (d.pow || p.t === 'lamp') { p.pw = ok && p.en; if (p.t === 'lamp') { const sig = G.sig.has(`${s.id}:${p.id}`); setSt(W, s, p, 'lit', ok && (sig ? p.en : !(p.st && p.st.on)) ? 1 : 0); } }
    }
  }
  // 3. Machines
  for (const [s, p] of G.all) machine(W, s, p, dt);
  // 4. Pipes and conveyors
  for (const [[, p], [, q]] of G.pipes) for (const k in p.fl) if (PIECES[q.t].cap[k] && p.t !== 'sprinkler' && p.t !== 'planter') { const n = Math.min(4 * dt, p.fl[k], PIECES[q.t].cap[k] - q.fl[k]); if (n > 0) { p.fl[k] -= n; q.fl[k] += n; } }
  if (W.mt % 2 === 0) for (const [[, p], [, q], l] of G.belts) {
    if (p.en === false) continue; const i = p.inv.findIndex(x => x && gives(p, x.i) && feeds(q, x.i)); if (i < 0) { if (l.busy) { l.busy = null; W.all({ t: 'belt', id: l.id, i: null }); } continue; }
    const x = p.inv[i], item = x.i; give(q.inv, item, 1); if (--x.n <= 0) p.inv[i] = null; if (l.busy !== item) { l.busy = item; W.all({ t: 'belt', id: l.id, i: item }); }
  }
  // 5. Air
  for (const s of W.structs.values()) air(W, s, dt);
}

function wants(W, s, p) {
  switch (p.t) {
    case 'drill': return !s.mobile && p.inv.some(x => !x || x.n < 95);
    case 'crafter': { const r = p.cfg && RECIPES[p.cfg.recipe]; return !!r && canPay(p.inv, r.cost) && room(p.inv, r.out) >= r.n; }
    case 'recycler': return p.fl.fuel < 78 && p.inv.some(x => x && PRESSABLE(x.i));
    case 'pump': return p.fl.water < 59 && atSea(W, s, p);
    case 'oxygen': return (p.fl.water > 0 || p.inv.some(x => x && x.i === 'ice')) && (p.fl.o2 < 99 || p.airNeed);
    case 'turret': return true; case 'lamp': return !(p.st && p.st.on); default: return true;
  }
}
function atSea(W, s, p) {
  const pl = W.planets[s.planet]; if (!pl.sea) return false; if (s.kind === 'boat') return s.wet > 0; if (p.sea !== undefined && !s.mobile) return p.sea;
  s.piecePos(p, v); const g = pl.groundAt(v); let ok = g.ground < 0; if (g.alt < 9) for (let i = 0; i < 12 && !ok; i++) { pl.upAt(v, u); w.set(Math.cos(i * 0.524), Math.sin(i * 0.524), Math.cos(i * 1.7)).cross(u).normalize().multiplyScalar(8).add(v); if (pl.groundAt(w).ground < 0) ok = true; } return p.sea = ok;
}

function machine(W, s, p, dt) {
  switch (p.t) {
    case 'campfire': cook(W, s, p, COOK.fire, dt, true); break;
    case 'furnace': cook(W, s, p, COOK.smelt, dt, false); break;
    case 'planter': {
      const amb = isAmbient(W, s.pos), rm = !amb && roomAt(s, s.piecePos(p, v, 0.5)), ok = amb || (rm && (s.air[rm] || 0) > 0.3); let ch = false; const wet = p.fl.water > 0;
      for (const x of p.pl) if (x && x.g < 1 && ok) { const b = Math.floor(x.g * 4); x.g = Math.min(1, x.g + dt / CROPS[x.c].time * (wet ? 1.7 : 1)); if (Math.floor(x.g * 4) !== b) ch = true; } if (wet && p.pl.some(Boolean)) p.fl.water = Math.max(0, p.fl.water - 0.05 * dt);
      if (!!(p.st && p.st.wet) !== wet) { p.st = { ...p.st, wet }; ch = true; } if (ch) { showPlants(p); W.pieceChanged(s, p); } break;
    }
    case 'raincatcher': if (isAmbient(W, s.pos) && !buried(W, s, p)) p.fl.water = Math.min(60, p.fl.water + 0.09 * dt); setSt(W, s, p, 'lv', Math.floor(p.fl.water / 12)); break;
    case 'drill': { const on = p.pw && p.want; setSt(W, s, p, 'w', on ? 1 : 0); if (!on) break; p.pr = (p.pr || 0) + dt / 4; if (p.pr >= 1) { p.pr = 0; const x = Math.random(); give(p.inv, s.planet === 0 ? x < 0.42 ? 'stone' : x < 0.66 ? 'sand' : 'scrap' : x < 0.36 ? 'ice' : x < 0.7 ? 'titan' : x < 0.95 ? 'stone' : 'crystal', 1); } break; }
    case 'crafter': { const on = p.pw && p.want, r = p.cfg && RECIPES[p.cfg.recipe]; setSt(W, s, p, 'w', on ? 1 : 0); if (!on || (r.tech && !W.tech.have.includes(r.tech))) break; p.pr = (p.pr || 0) + dt / 4; if (p.pr >= 1) { p.pr = 0; pay(p.inv, r.cost); give(p.inv, r.out, r.n); } break; }
    case 'recycler': {
      const on = p.pw && p.want; setSt(W, s, p, 'w', on ? 1 : 0);
      if (on) { p.pr = (p.pr || 0) + dt / 1.2; if (p.pr >= 1) { p.pr = 0; const i = p.inv.findIndex(x => x && PRESSABLE(x.i)); p.fl.fuel = Math.min(80, p.fl.fuel + PRESS[p.inv[i].i] * 2); if (--p.inv[i].n <= 0) p.inv[i] = null; } }
      if (p.fl.fuel >= 20 && room(p.inv, 'biofuel') > 0) { p.fl.fuel -= 10; give(p.inv, 'biofuel', 1); } break;
    }
    case 'pump': { const on = p.pw && p.want; setSt(W, s, p, 'w', on ? 1 : 0); if (on) p.fl.water = Math.min(60, p.fl.water + 2.4 * dt); break; }
    case 'sprinkler': {
      const on = p.en && p.fl.water > 0.5; let used = 0; s.piecePos(p, v); if (on) for (const o of W.structs.values()) if (o.pos.distanceTo(v) < o.radius + 9) for (const q of o.of('planter')) if (q.fl.water < 40 && q.pl.some(Boolean) && o.piecePos(q, w).distanceTo(v) < 8) { const n = Math.min(1.2 * dt, p.fl.water - used); q.fl.water += n; used += n; }
      p.fl.water = Math.max(0, p.fl.water - used); setSt(W, s, p, 'w', used > 0 ? 1 : 0); break;
    }
    case 'oxygen': {
      if (p.fl.water < 15) { const i = p.inv.findIndex(x => x && x.i === 'ice'); if (i >= 0) { p.fl.water += 20; if (--p.inv[i].n <= 0) p.inv[i] = null; } }
      const on = p.pw && p.want && p.fl.water > 0; setSt(W, s, p, 'w', on ? 1 : 0); if (on) { const n = Math.min(p.fl.water, 0.35 * dt); p.fl.water -= n; p.fl.o2 = Math.min(100, p.fl.o2 + n * 7); } break;
    }
    case 'turret': setSt(W, s, p, 'w', p.pw && p.inv.some(Boolean) ? 1 : 0); break;
    case 'suitstation': setSt(W, s, p, 'lv', Math.ceil(p.fl.o2 / 40)); break;
    case 'fueltank': setSt(W, s, p, 'lv', Math.ceil(p.fl.fuel / 60)); break;
  }
}

function cook(W, s, p, table, dt, glow) {
  let i = p.inv.findIndex(x => x && table[x.i] && x.i !== 'wood' && x.n >= (table[x.i][2] || 1)); const spare = p.inv.some(x => x && FUEL[x.i] && x.i !== 'wood');
  if (i < 0 && table.wood) i = p.inv.findIndex(x => x && x.i === 'wood' && (spare || p.burn > 0 || x.n > 1));
  const work = i >= 0, air_ = isAmbient(W, s.pos) || !glow; let r = work && table[p.inv[i].i]; const src = work && p.inv[i].i;
  if (!(p.burn > 0) && (work || glow) && air_) for (const f of ['biofuel', 'coal', 'wood']) { const k = p.inv.findIndex(x => x && x.i === f); if (k >= 0) { p.burn = FUEL[f]; if (--p.inv[k].n <= 0) p.inv[k] = null; if (k === i && !p.inv[k]) i = -1; break; } }
  const lit = p.burn > 0 && (glow || work); if (lit) p.burn -= dt; setSt(W, s, p, 'w', lit ? 1 : 0);
  if (!lit || i < 0 || !p.inv[i]) { p.pr = 0; return; }
  p.pr = (p.pr || 0) + dt / r[1]; if (p.pr >= 1) { const slot = p.inv[i]; if (roomFor(p.inv, [[r[0], 1]]) || slot.n === (r[2] || 1)) { p.pr = 0; take(p.inv, src, r[2] || 1); give(p.inv, r[0], 1); } else p.pr = 1; }
}

function sense(W, s, p) {
  s.piecePos(p, v, 1); const m = p.cfg && p.cfg.mode || 'player', pl = W.planets[s.planet];
  switch (m) {
    case 'player': for (const q of W.players.values()) if (q.online && !q.down && q.pos.distanceTo(v) < 6) return true; return false;
    case 'robot': return nearestFoe(W, s.planet, v) < 25;
    case 'night': return isNight(pl.localTime(v, W.t));
    case 'full': { const st = nearestStorage(W, s.planet, v.clone(), 12); return !!st && st[1].inv.every(x => x && x.n >= ITEMS[x.i].stack); }
    case 'lowpower': { const b = s.of('battery'); let c = 0; for (const q of b) c += q.ch || 0; return b.length > 0 && c / (b.length * 400) < 0.25; }
    case 'lowair': { const r = roomAt(s, v.clone()); return !isAmbient(W, s.pos) && (!r || (s.air[r] || 0) < 0.5); }
  } return false;
}

// Air inside sealed rooms. Values run 0..1 per room.
const L = {};
function air(W, s, dt) {
  const interesting = s.kind === 'rocket' || s.of('oxygen').length || s.of('airtank').length || s.planet === 1; if (!interesting) return;
  const R = rooms(s), amb = isAmbient(W, s.pos), next = {};
  for (const rm of R.list) {
    if (amb) { next[rm.id] = 1; continue; } let a = s.air[rm.id] || 0; const cap = rm.size * 25; const inRoom = q => { pieceLocal(q, L); L.pos.y += 0.3; return R.cell.get(cellAt(L.pos)) === rm.id; };
    let users = 0; for (const p of W.players.values()) if (p.online && !p.down && p.pos.distanceTo(s.pos) < s.radius + 2 && roomAt(s, w.copy(p.pos).addScaledVector(u.set(0, 1, 0).applyQuaternion(s.quat), 0.6)) === rm.id) users++;
    a = Math.max(0, a - users * 0.16 * dt / cap);
    for (const t of ['oxygen', 'airtank']) for (const q of s.of(t)) if (inRoom(q)) { q.airNeed = a < 0.98; if (a < 0.98 && q.fl.o2 > 0) { const n = Math.min(q.fl.o2, 3 * dt, (1 - a) * cap); q.fl.o2 -= n; a += n / cap; } }
    next[rm.id] = Math.min(1, a);
  }
  s.air = next; const pub = JSON.stringify([Object.values(next).map(x => Math.round(x * 20)), R.leaks, R.list.length, amb]);
  if (pub !== s.airTold) { s.airTold = pub; W.all({ t: 'air', s: s.id, air: Object.fromEntries(Object.entries(next).map(([k, x]) => [k, Math.round(x * 100) / 100])), leaks: R.leaks, rooms: R.list.length }); }
}

// Program Blocks: run the player's blocks against a base or vehicle.
function program(W, s, p, dt) {
  if (!p.on_ || !p.prog_ || !p.prog_.length) { if (p.st && p.st.w) setSt(W, s, p, 'w', 0); p.so = !!p.out && !!p.on_; return; }
  p.run = p.run || newRun(); if (!p.run.home) p.run.home = [s.pos.x, s.pos.y, s.pos.z]; const manual = !!s.driver; if (s.mobile && !manual) s.ctl = null;
  const pl = W.planets[s.planet], owner = W.players.get(s.owner), ctl = o => { if (!manual) { s.ctl = { ...(s.ctl || {}), ...o, driven: true }; s.sleep = false; } }, clear = () => pl.groundAt(s.pos).clear;
  const steerTo = to => { s.dirToLocal(w.copy(to).sub(s.pos), w); const ang = Math.atan2(w.x, -w.z); return { s: Math.max(-1, Math.min(1, ang * 1.4)), d: Math.hypot(w.x, w.z), ang }; };
  const ctx = {
    sense: k => {
      switch (k) {
        case 'time': return pl.localTime(s.pos, W.t); case 'speed': return s.vel.length(); case 'altitude': return clear(); case 'signal': return p.sin ? 1 : 0; case 'timer': return p.run.time;
        case 'owner': return owner && owner.online ? owner.pos.distanceTo(s.pos) : 9999; case 'enemy': return nearestFoe(W, s.planet, s.pos); case 'stored': return s.of('storage').reduce((n, q) => n + total(q.inv), 0); case 'carrying': return s.of('storage').reduce((n, q) => n + total(q.inv), 0);
        case 'fuel': { const r = rocketPower(s); return r.fuelMax ? r.fuel / r.fuelMax * 100 : 0; } case 'power': { const r = rocketPower(s); return r.chMax ? r.ch / r.chMax * 100 : 0; } case 'health': { let h = 0, m = 0; for (const q of s.pieces.values()) { h += q.hp; m += PIECES[q.t].hp * (PIECES[q.t].units ? [1, 3.2, 9][q.m | 0] : 1); } return m ? h / m * 100 : 0; }
      } return 0;
    },
    act: (k, a, t, d) => {
      switch (k) {
        case 'drive': if (t >= a[2]) return true; ctl({ f: (a[0] === 'back' ? -1 : 1) * a[1] / 100, s: 0 }); return false;
        case 'turn': if (t >= a[1]) return true; ctl({ s: a[0] === 'left' ? -1 : 1, f: s.kind === 'rocket' ? 0 : 0.5 }); return false;
        case 'brake': if (t >= a[0]) return true; ctl({ brake: true, f: 0 }); return false;
        case 'goto': { const st = a[0] === 'storage' && nearestStorage(W, s.planet, s.pos.clone(), 200), to = a[0] === 'owner' ? owner && owner.online && owner.planet === s.planet && owner.pos : a[0] === 'home' ? v.fromArray(p.run.home).clone() : st && st[2]; if (!to) return true; const q = steerTo(to); if (q.d < 6 + s.radius * 0.4 || t > 240) { ctl({ brake: true, f: 0 }); return true; } ctl({ s: q.s, f: Math.abs(q.ang) > 1.6 ? 0.45 : Math.min(1, 0.35 + q.d / 60) }); return false; }
        case 'climb': { const e = a[0] - clear(); if (Math.abs(e) < 3 && t > 0) { ctl({ up: 0 }); return true; } ctl({ up: Math.max(-1, Math.min(1, e / 12)) }); return t > 180; }
        case 'fly': if (t >= a[1]) return true; ctl({ f: a[0] === 'back' ? -1 : 1 }); return false;
        case 'land': if (s.landed && t > 1) { s.ctl = null; return true; } ctl({ up: -1 }); return t > 240;
        case 'travel': if (manual) return true; if (t === 0) { s.auto = { to: 1 - s.planet }; s.sleep = false; return false; } return !s.auto || t > 600;
        case 'output': p.out = a[0] === 'on'; return true;
        case 'doors': case 'lamps': for (const q of s.of(k === 'doors' ? 'door' : 'lamp')) { const on = k === 'doors' ? a[0] === 'on' : a[0] !== 'on'; if (!!(q.st && q.st.on) !== on) { q.st = { ...q.st, on }; if (k === 'doors') s.touch(); W.pieceChanged(s, q); } } return true;
      } return true;
    },
  };
  const now = runProgram(p.prog_, p.run, ctx, dt); if (p.run.done) { p.on_ = false; s.ctl = null; } p.run.now = now ? now.b : null; p.so = !!p.out; setSt(W, s, p, 'w', now ? 1 : 0);
}
