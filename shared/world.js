// The world simulation. It runs in a browser tab for single-player and in Node for a shared world.
// It owns every rule: clients ask, this decides.
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import * as D from './data.js';
import { makePlanets, DAY, SIZES, hitTrunk } from './planet.js';
import { Structure, newPiece, pubPiece, unsupported, roomAt, rayStructs, r3 } from './structure.js';
import { checkPlace, checkDig } from './place.js';
import { give, count, take, canPay, pay, roll } from './inv.js';
import { stepVehicle, drainRocket, rocketPower } from './vehicle.js';
import { cleanProgram, newRun } from './program.js';
import { tickRobots, tickRaids, spawnRobot, hurtRobot, pubRobot } from './robots.js';
import { tickMachines, accepts, isAmbient } from './machines.js';

const { PIECES, ITEMS, BAG } = D;
const v = new Vector3(), w = new Vector3(), v2 = new Vector3();
const num = (x, a, b, d = 0) => { x = Number(x); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
const vec = a => Array.isArray(a) && a.length === 3 && a.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e6);
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const SETTINGS = { name: 'New world', seed: '', size: 'medium', hard: false, pvp: false, open: true, raids: true };
const COLORS = ['#e0913c', '#4fa3c7', '#7bb662', '#c9635b', '#a47cc4', '#d6c04f', '#58b8a3', '#c77ba0'];

export function cleanSettings(s = {}) {
  return {
    name: String(s.name || SETTINGS.name).slice(0, 40), seed: String(s.seed || Math.random().toString(36).slice(2, 8)).slice(0, 40),
    size: own(SIZES, s.size) ? s.size : 'medium', hard: !!s.hard, pvp: !!s.pvp, open: s.open !== false, raids: s.raids !== false,
  };
}

export class World {
  constructor(opts = {}) {
    const save = opts.save;
    this.settings = cleanSettings(save ? save.settings : opts.settings);
    this.multi = !!opts.multi; this.maxPlayers = opts.maxPlayers || 30;
    this.settings.gen = save ? save.settings.gen || 1 : 2;
    this.planets = makePlanets(this.settings.seed, this.settings.size, this.settings.gen);
    // Local time 8:00 at the starting place on day one.
    this.start = this.planets[0].findStart();
    const p0 = this.planets[0].pointOn(this.start);
    this.t = 0; const lt = this.planets[0].localTime(p0, 0); this.t0 = ((8 - lt + 24) % 24) / 24 * DAY;
    this.players = new Map(); this.links = new Map(); this.conns = new Map();
    this.structs = new Map(); this.robots = new Map(); this.drops = new Map();
    this.goneMap = new Map(); this.dmg = new Map(); this.nextId = 1;
    this.tech = { have: [], given: {} }; this.planted = false; this.raids = new Map(); this.nextStrike = 0; this.deadSentries = {};
    this.linkRev = 0; this.acc = 0; this.snapAcc = 0; this.slowAcc = 0; this.botAcc = 0; this.log = [];
    if (save) this.load(save); else { this.t = this.t0; }
    this.env = { planets: this.planets, hard: this.settings.hard, structs: [], trees: s => this.treesNear(s) };
    this.place = { planets: this.planets, structs: this.structs, gone: id => this.goneMap.has(id) };
  }

  // ---------- Saving ----------
  save() {
    return {
      v: 3, shut: this.planets.map(p => p.shut), digs: this.pubDigs(), settings: this.settings, t: this.t, nextId: this.nextId, tech: this.tech, planted: this.planted, nextStrike: this.nextStrike, deadSentries: this.deadSentries,
      gone: [...this.goneMap], structs: [...this.structs.values()].map(s => ({ ...s.data(true), used: undefined })), links: [...this.links.values()],
      drops: [...this.drops.values()].map(d => ({ ...d, pos: r3(d.pos) })),
      robots: [...this.robots.values()].filter(b => b.type === 'scrapbot').map(b => ({ id: b.id, type: b.type, planet: b.planet, pos: r3(b.pos), hp: b.hp, owner: b.owner, name: b.name, inv: b.inv, prog: b.prog, on: b.on, editors: b.editors })),
      players: [...this.players.values()].map(p => ({ id: p.id, key: p.key, name: p.name, color: p.color, planet: p.planet, pos: r3(p.pos), fwd: r3(p.fwd), hp: p.hp, food: p.food, water: p.water, inv: p.inv, suit: p.suit, bed: p.bed, seen: p.seen })),
    };
  }
  pubDigs() { return this.planets.map(p => [...p.digs].map(([id, o]) => [id, o.x, o.y, o.z, o.k])); }
  load(d) {
    if (d.digs) d.digs.forEach((l, i) => { for (const x of l) this.planets[i].setDig(...x); });
    Object.assign(this, { t: d.t, nextId: d.nextId, tech: d.tech, planted: d.planted, nextStrike: d.nextStrike || 0, deadSentries: d.deadSentries || {} });
    this.goneMap = new Map(d.gone); for (const s of d.structs) this.structs.set(s.id, new Structure(s)); for (const l of d.links) this.links.set(l.id, l);
    for (const x of d.drops) this.drops.set(x.id, { ...x, pos: new Vector3().fromArray(x.pos) });
    for (const p of d.players) this.players.set(p.id, this.wake({ ...p }));
    for (const b of d.robots) { const r = spawnRobot(this, b.type, new Vector3().fromArray(b.pos), { ...b, planet: b.planet }); r.hp = b.hp; }
    if (d.shut) d.shut.forEach((l, i) => this.planets[i].setShut(l));
    // Worlds from before there were caves: none open up under or beside anything people have built or dug.
    else for (const pl of this.planets) { const used = [...this.structs.values()].filter(s => s.planet === pl.index).map(s => [s.pos, s.radius + 5]); for (const o of pl.digs.values()) used.push([v.set(o.x, o.y, o.z).multiplyScalar(pl.R).add(pl.center).clone(), 5]); for (const p of this.players.values()) if (p.planet === pl.index) used.push([p.pos, 5]); pl.setShut(used.length ? pl.caves().filter(c => c.near(used)).map(c => c.k) : []); }
    // Worlds from before giant trees: none may grow through what people already built.
    if (d.v < 2) for (const g of this.planets[0].giants()) for (const s of this.structs.values()) if (s.planet === 0 && s.pos.distanceTo(g.pos) < s.radius + 6) this.goneMap.set(g.id, 1e12);
  }
  wake(p) { p.pos = new Vector3().fromArray(p.pos); p.fwd = new Vector3().fromArray(p.fwd || [1, 0, 0]); p.vel = new Vector3(); p.online = false; p.pitch = 0; p.hot = 0; p.down = null; p.seat = null; p.on = null; p.last = {}; p.air = 1; return p; }

  // ---------- People ----------
  join(send, { key, name }) {
    let p = null; for (const q of this.players.values()) if (q.key === key) p = q;
    if (p && p.online) return { err: 'That player is already in this world' };
    if ([...this.players.values()].filter(q => q.online).length >= this.maxPlayers) return { err: 'This world is full' };
    const fresh = !p;
    if (!p) {
      p = this.wake({ id: this.nextId++, key, name: '', color: COLORS[this.players.size % COLORS.length], planet: 0, pos: [0, 0, 0], fwd: [1, 0, 0], hp: 100, food: 80, water: 80, inv: Array(BAG).fill(null), suit: null, bed: null });
      p.inv[0] = { i: 'hammer', n: 1 }; give(p.inv, 'berries', 4); give(p.inv, 'bottle', 1);
      this.spawnAt(p); this.players.set(p.id, p);
    }
    p.name = String(name || p.name || `Player ${p.id}`).replace(/[<>&\n\r]/g, '').trim().slice(0, 18) || `Player ${p.id}`;
    p.online = true; p.seen = Date.now(); p.dirty = true; p.panel = null; p.immune = this.t + 5;
    if (p.hp <= 0) this.respawn(p);
    this.conns.set(p.id, send);
    send({
      t: 'init', ver: D.VERSION, you: p.id, fresh, multi: this.multi, settings: this.settings, tm: this.t, planted: this.planted, tech: this.tech, raid: this.pubRaid(), shut: this.planets.map(p => p.shut), digs: this.pubDigs(),
      gone: [...this.goneMap.keys()], structs: [...this.structs.values()].map(s => s.data(false)), links: [...this.links.values()], drops: [...this.drops.values()].map(d => ({ ...d, pos: r3(d.pos) })),
      players: [...this.players.values()].filter(q => q.online).map(q => this.pubPlayer(q)), robots: [...this.robots.values()].map(pubRobot), pos: r3(p.pos), fwd: r3(p.fwd),
    });
    this.all({ t: 'pj', p: this.pubPlayer(p) }, p.id); this.sendMe(p);
    if (this.multi) this.all({ t: 'chat', m: `${p.name} joined` });
    return { id: p.id };
  }
  leave(id) {
    const p = this.players.get(id); if (!p || !p.online) return;
    this.unseat(p); if (p.down) this.respawn(p);
    p.online = false; p.panel = null; p.seen = Date.now(); this.conns.delete(id); this.all({ t: 'pl', id }); if (this.multi) this.all({ t: 'chat', m: `${p.name} left` });
  }
  spawnAt(p) {
    let bed = null; if (p.bed) { const s = this.structs.get(p.bed[0]), b = s && s.pieces.get(p.bed[1]); if (b) bed = s.piecePos(b, new Vector3(), 0.7); else p.bed = null; }
    if (bed) { p.pos.copy(bed); p.planet = this.structs.get(p.bed[0]).planet; }
    else { this.openSpot(p); p.planet = 0; }
  }
  // A clear bit of ground close to the start, facing the most open way, so nobody begins with their nose in a tree.
  openSpot(p) {
    const pl = this.planets[0], home = pl.pointOn(this.start, 0, new Vector3()), x = new Vector3(this.start.y, this.start.z, this.start.x).cross(this.start).normalize(), z = new Vector3().crossVectors(this.start, x), at = new Vector3(), up = new Vector3(), way = new Vector3(), near = [];
    pl.eachNear(home, 50, it => { if (it.r && !this.goneMap.has(it.id)) near.push(it); }); let best = -1e9;
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * 6.28, r = 2 + Math.random() * 13; up.copy(home).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r).sub(pl.center).normalize(); const h = pl.hDir(up); if (h < 1.5) continue; pl.pointOn(up, 0.2, at);
      let gap = 9; for (const it of near) gap = Math.min(gap, it.pos.distanceTo(at) - it.r * it.scale - (it.type === 'pine' ? 2 : 0)); for (const s of this.structs.values()) if (s.planet === 0) gap = Math.min(gap, s.pos.distanceTo(at) - s.radius); const flat = pl.normalAt(up, v, 1).dot(up); const spot = Math.min(gap, 5) + (flat < 0.95 ? -4 : 0) - r * 0.05; if (spot < best - 2.5) continue;
      for (let i = 0; i < 12; i++) { way.copy(x).multiplyScalar(Math.cos(i * 0.5236)).addScaledVector(z, Math.sin(i * 0.5236)); way.addScaledVector(up, -way.dot(up)).normalize(); let open = 25; for (const it of near) { v2.copy(it.pos).sub(at); const f = v2.dot(way); if (f > 0 && f < open && Math.sqrt(Math.max(0, v2.lengthSq() - f * f)) < 1.6 + f * 0.25) open = f; } const rise = pl.hDir(w.copy(at).addScaledVector(way, 15).sub(pl.center).normalize()) - h, q = spot + open * 0.1 - Math.max(0, Math.abs(rise) - 1.5) * 0.4; if (q > best) { best = q; p.pos.copy(at); p.fwd.copy(way); } }
    }
    if (best < -1e8) pl.pointOn(this.start, 0.2, p.pos);
  }
  respawn(p) { p.hp = 100; p.food = Math.max(p.food, 55); p.water = Math.max(p.water, 55); p.down = null; if (p.suit) p.suit.air = Math.max(p.suit.air, 150); this.unseat(p); this.spawnAt(p); p.air = 1; p.choke = 0; p.immune = this.t + 6; p.dirty = true; this.to(p.id, { t: 'tp', pos: r3(p.pos), planet: p.planet }); }
  online(planet) { const o = []; for (const p of this.players.values()) if (p.online && (planet === undefined || p.planet === planet)) o.push(p); return o; }

  // ---------- Messages ----------
  to(id, m) { const c = this.conns.get(id); if (c) c(m); }
  all(m, except) { for (const [id, c] of this.conns) if (id !== except) c(m); }
  nearTo(pos, m, r = 220, except) { for (const [id, c] of this.conns) if (id !== except && this.players.get(id).pos.distanceToSquared(pos) < r * r) c(m); }
  toast(p, m, k = '') { this.to(p.id, { t: 'toast', m, k }); }
  pubPlayer(p) { return { id: p.id, name: p.name, color: p.color, pos: r3(p.pos), f: r3(p.fwd), pi: Math.round(p.pitch * 100) / 100, hp: Math.round(p.hp), it: p.inv[p.hot] ? p.inv[p.hot].i : null, st: p.suit ? 1 : 0, dn: p.down ? p.down.why : 0, seat: p.seat, on: p.on, lp: p.on ? p.lp : undefined, an: p.an | 0, pl: p.planet }; }
  sendMe(p) { p.dirty = false; this.to(p.id, { t: 'me', hp: Math.round(p.hp * 10) / 10, food: Math.round(p.food), water: Math.round(p.water), inv: p.inv, suit: p.suit, down: p.down ? { why: p.down.why, left: Math.max(0, Math.round(p.down.until - this.t)) } : null, bed: p.bed, air: Math.round(p.air * 100) / 100, choke: p.choke || 0, seat: p.seat }); if (p.panel) this.sendPanel(p); }
  pieceChanged(s, p) { this.all({ t: 'pc', s: s.id, p: pubPiece(p) }); }

  // ---------- Main loop ----------
  tick(dt) {
    this.t += dt;
    this.env.structs = [...this.structs.values()];
    this.tickVehicles(dt);
    this.botAcc += dt; if (this.botAcc >= 0.099) { tickRobots(this, this.botAcc); this.botAcc = 0; }
    this.slowAcc += dt; if (this.slowAcc >= 0.5) { this.tickPlayers(this.slowAcc); tickMachines(this, this.slowAcc); tickRaids(this, this.slowAcc); this.tickThings(); this.slowAcc = 0; }
    this.snapAcc += dt; if (this.snapAcc >= 0.083) { this.snapAcc = 0; this.snapshot(); }
  }
  snapshot() {
    const pl = [], ve = [];
    for (const p of this.players.values()) if (p.online) pl.push(this.pubPlayer(p));
    for (const s of this.structs.values()) if (s.mobile && (!s.sleep || s.told !== s.rev || this.t - (s.toldAt || 0) > 4)) { s.told = s.rev; s.toldAt = this.t; ve.push({ d: s, m: { id: s.id, p: r3(s.pos), q: s.quat.toArray().map(x => Math.round(x * 1e5) / 1e5), v: r3(s.vel, 100), w: r3(s.ang, 100), b: Math.round((s.burn || 0) * 100) / 100, dr: s.driver || 0, sl: s.sleep ? 1 : 0, pl: s.planet, tk: s.kind === 'rocket' ? tankOf(s) : undefined, au: s.auto ? 1 : 0 } }); }
    for (const [id, c] of this.conns) {
      const me = this.players.get(id);
      const bt = []; for (const b of this.robots.values()) if (b.pos.distanceToSquared(me.pos) < 200 * 200) bt.push(pubRobot(b));
      c({ t: 'snap', tm: Math.round(this.t * 100) / 100, pl, bt, ve: ve.map(x => x.m) });
      if (me.dirty) this.sendMe(me);
    }
  }
  tickThings() {
    const back = []; for (const [id, at] of this.goneMap) if (at < this.t) {
      const it = this.planets[+id[0]].item(id); let busy = !it;
      if (it) { for (const s of this.structs.values()) if (s.pos.distanceTo(it.pos) < s.radius + 2) busy = true; if (it.kind !== 'scrap') for (const p of this.online()) if (p.pos.distanceTo(it.pos) < 5) busy = true; }
      if (busy && it) this.goneMap.set(id, this.t + 120); else { this.goneMap.delete(id); this.dmg.delete(id); back.push(id); }
    }
    if (back.length) this.all({ t: 'back', ids: back });
    for (const d of this.drops.values()) if (d.until < this.t) this.dropGone(d.id);
  }

  tickPlayers(dt) {
    for (const p of this.players.values()) {
      if (!p.online) continue;
      const before = `${Math.round(p.hp)},${Math.round(p.food)},${Math.round(p.water)},${p.suit ? Math.round(p.suit.air) : 0},${Math.round(p.air * 20)}`;
      if (p.down) { p.dirty = true; if (this.t > p.down.until) { this.killed(p); } continue; }
      p.food = Math.max(0, p.food - dt * 100 / 2700); p.water = Math.max(0, p.water - dt * 100 / 2000);
      // Breathing
      let air = 0; const planet = this.planets[p.planet];
      if (isAmbient(this, p.pos)) air = planet.sea && planet.groundAt(p.pos).alt < -1.55 ? 0 : 1;
      if (air < 1) for (const s of this.structs.values()) { const r = roomAt(s, v.copy(p.pos).addScaledVector(planet.upAt(p.pos, w), p.seat ? 0.4 : 1)); if (r) { const a = isAmbient(this, s.pos) ? 1 : s.air[r] || 0; if (a > air) { air = a; } } }
      p.air = air; p.under = air < 0.15;
      if (air < 0.15) {
        if (p.suit && p.suit.air > 0) { p.suit.air = Math.max(0, p.suit.air - dt); p.choke = 0; if (p.suit.air < 60 && !p.warnAir) { p.warnAir = 1; this.toast(p, 'One minute of oxygen left in your suit', 'bad'); } }
        else { p.choke = (p.choke || 0) + dt; if (p.choke > 25) this.down(p, 'air'); }
      } else { p.choke = Math.max(0, (p.choke || 0) - dt * 4); if (p.suit && air >= 0.9 && p.suit.air < 60) p.suit.air = Math.min(60, p.suit.air + dt * 3); if (p.suit && p.suit.air > 65) p.warnAir = 0; }
      if (p.food <= 0 || p.water <= 0) this.hurt(p, dt * 0.55, null, 'hunger');
      else if (p.food > 35 && p.water > 35 && p.hp < 100 && this.t - (p.hitAt || 0) > 6) p.hp = Math.min(100, p.hp + dt * 1.1);
      if (before !== `${Math.round(p.hp)},${Math.round(p.food)},${Math.round(p.water)},${p.suit ? Math.round(p.suit.air) : 0},${Math.round(p.air * 20)}` || p.choke) p.dirty = true;
      if (p.panel && this.t - (p.panelAt || 0) > 0.45) this.sendPanel(p);
    }
  }
  hurt(p, n, by, why = 'hit') {
    if (p.down || p.hp <= 0 || !p.online) return; if (p.immune > this.t && why !== 'hunger') return;
    p.hp -= n; p.hitAt = this.t; p.dirty = true;
    if (why !== 'hunger') this.to(p.id, { t: 'ouch', from: by && by.pos ? r3(by.pos) : null, n: Math.round(n) });
    if (p.hp <= 0) this.down(p, why);
  }
  down(p, why) {
    if (p.down) return; p.hp = 0; this.unseat(p); p.down = { why: why === 'air' ? 'air' : 'hurt', until: this.t + 120 }; p.panel = null; p.dirty = true;
    if (this.multi) this.all({ t: 'chat', m: why === 'air' ? `${p.name} ran out of air and is unconscious` : `${p.name} is down and needs help` });
  }
  // Giving up drops carried materials in one bundle; tools, weapons and seeds stay with you.
  killed(p) {
    const keep = [], bag = [];
    p.inv.forEach((s, i) => { if (!s) return; if (['tool', 'gun', 'seed', 'gear'].includes(ITEMS[s.i].cat)) keep.push(i); else { bag.push(s); p.inv[i] = null; } });
    if (bag.length) this.drop(p.pos, null, 0, bag, 3600);
    this.respawn(p); if (bag.length) this.toast(p, 'You left your materials in a bundle where you fell');
  }

  // ---------- Items on the ground ----------
  drop(pos, i, n, bag, life = 900) {
    const planet = this.nearPlanet(pos), g = planet.groundAt(pos), u = planet.upAt(pos, new Vector3()), at = pos.clone();
    const hit = rayStructs(this.structs.values(), v2.copy(pos).addScaledVector(u, 0.8), w.copy(u).negate(), 6, null, b => b.part !== 'ladder');
    let fall = g.clear; if (hit && hit.t - 0.8 < fall) fall = hit.t - 0.8; if (planet.sea && g.alt - fall < 0) fall = Math.min(fall, g.alt + 0.1);
    at.addScaledVector(u, -Math.min(fall, 60) + 0.05);
    const d = { id: this.nextId++, pos: at, i, n, bag, until: this.t + life, planet: planet.index }; this.drops.set(d.id, d);
    if (this.drops.size > 400) this.dropGone(this.drops.keys().next().value);
    this.all({ t: 'drop', d: { ...d, pos: r3(at), bag: bag ? bag.length : undefined } }); return d;
  }
  dropGone(id) { if (this.drops.delete(id)) this.all({ t: 'dropx', id }); }
  nearPlanet(pos) { const [a, b] = this.planets; return pos.distanceTo(a.center) - a.R < pos.distanceTo(b.center) - b.R ? a : b; }
  // Change how deep one dug spot is. What lies on it moves with it.
  setDig(pl, id, o, k, by) {
    const at = pl.pointOn(v.set(o.x, o.y, o.z), 0, new Vector3()), lying = [...this.drops.values()].filter(d => d.planet === pl.index && d.pos.distanceTo(at) < D.DIG.r + 4 && Math.abs(pl.groundAt(d.pos).clear) < 0.3);
    k = Math.max(0, Math.round(k * 100) / 100); pl.setDig(id, o.x, o.y, o.z, k); this.all({ t: 'dug', p: pl.index, id, d: [o.x, o.y, o.z], k, ...by });
    for (const d of lying) { const c = pl.groundAt(d.pos).clear; if (Math.abs(c - 0.05) < 0.02) continue; d.pos.addScaledVector(pl.upAt(d.pos, w), 0.05 - c); this.all({ t: 'drop', d: { ...d, pos: r3(d.pos), bag: d.bag ? d.bag.length : undefined } }); }
    for (const s of this.structs.values()) if (s.mobile && s.pos.distanceTo(at) < s.radius + 5) s.sleep = false;
  }
  // Give items to a player; anything that does not fit lands at their feet.
  award(p, list) {
    const got = []; for (const [i, n] of list) { if (n <= 0) continue; const left = give(p.inv, i, n); if (n - left > 0) got.push([i, n - left]); if (left > 0) { this.drop(p.pos, i, left); this.toast(p, 'Backpack full', 'bad'); } }
    if (got.length) this.to(p.id, { t: 'got', l: got }); p.dirty = true;
  }

  // ---------- Gathering ----------
  itemReach(p, it) { return p.pos.distanceTo(it.pos) < D.REACH + 1.8 + (it.r || 0) * it.scale; }
  pick(p, id) { // pick up by hand
    const it = this.findItem(id); if (!it || !this.itemReach(p, it)) return 'Too far away';
    const loot = D.LOOT[`${it.kind}:${it.type}`]; if (!loot) return 'Needs a tool';
    this.takeItem(it); this.award(p, roll(loot)); return null;
  }
  findItem(id) { if (typeof id !== 'string' || this.goneMap.has(id)) return null; const pl = this.planets[+id[0]]; return pl ? pl.item(id) : null; }
  takeItem(it) { const mins = { scrap: 24, pick: 10, bush: 14, tree: 35, rock: 35, ore: 30, wreck: 50 }[it.kind] || 30; this.goneMap.set(it.id, this.t + mins * 60 * (0.8 + Math.random() * 0.4)); this.dmg.delete(it.id); this.all({ t: 'gone', id: it.id }); }
  // One tool blow. Returns loot, or null if it had no effect.
  chop(it, power) {
    if (it.type === 'giant') return null;
    const tbl = D.CHOP[it.kind === 'ore' ? `ore:${it.type}` : it.kind]; if (!tbl) return null;
    for (const s of this.structs.values()) if (s.tree === it.id) return null;
    const left = (this.dmg.get(it.id) ?? it.hp * (0.7 + it.scale * 0.5)) - power; const out = power >= 1 || Math.random() < power ? roll(tbl.each) : [];
    if (left <= 0) { out.push(...roll(tbl.end)); this.takeItem(it); } else this.dmg.set(it.id, left);
    this.nearTo(it.pos, { t: 'fx', k: 'chop', id: it.id, pos: r3(it.pos), m: it.kind, end: left <= 0 ? 1 : 0 }, 90);
    return out;
  }

  // ---------- Structures ----------
  addStruct(data) { const s = new Structure({ id: this.nextId++, ...data }); this.structs.set(s.id, s); this.all({ t: 'st', s: s.data(false) }); this.linkRev++; return s; }
  killStruct(s) { for (const p of this.players.values()) if (p.seat && p.seat[0] === s.id) this.unseat(p); this.structs.delete(s.id); this.dropLinks(l => l.a[0] === s.id || l.b[0] === s.id); this.all({ t: 'stx', id: s.id }); this.linkRev++; }
  dropLinks(f) { for (const l of [...this.links.values()]) if (f(l)) { this.links.delete(l.id); this.all({ t: 'lnx', id: l.id }); this.linkRev++; } }
  removePieces(s, ids, spill = true) {
    for (const id of ids) {
      const p = s.pieces.get(id); if (!p) continue;
      for (const q of this.players.values()) if (q.seat && q.seat[0] === s.id && q.seat[1] === id) this.unseat(q);
      if (spill && p.inv) { const bag = p.inv.filter(Boolean); if (bag.length) this.drop(s.piecePos(p, new Vector3(), 0.4), null, 0, bag, 1800); }
      s.pieces.delete(id);
    }
    this.dropLinks(l => (l.a[0] === s.id && ids.includes(l.a[1])) || (l.b[0] === s.id && ids.includes(l.b[1])));
    s.touch(); s.sleep = false; this.linkRev++; this.all({ t: 'pcx', s: s.id, ids });
    const fall = s.pieces.size ? unsupported(s).map(p => p.id) : [];
    const root = [...s.pieces.values()].some(p => PIECES[p.t].root);
    if (fall.length) return this.removePieces(s, fall); if (!s.pieces.size || (s.mobile && !root)) { if (s.pieces.size) this.removePieces(s, [...s.pieces.keys()]); else if (this.structs.has(s.id)) this.killStruct(s); }
  }
  damagePiece(s, p, n) {
    if (!s.pieces.has(p.id)) return; p.hp -= n; s.sleep = false; if (p.hp <= 0) { this.nearTo(s.piecePos(p, v), { t: 'fx', k: 'break', pos: r3(v) }); this.removePieces(s, [p.id]); } else if (!p.told || this.t - p.told > 0.4) { p.told = this.t; this.pieceChanged(s, p); }
  }
  mayEdit(p, s) { return this.settings.open || !s.owner || s.owner === p.id; }

  build(p, m) {
    if (!own(PIECES, m.t2)) return 'Unknown piece'; const d = PIECES[m.t2], tier = d.units ? num(m.m, 0, 2) | 0 : 0;
    const tk = d.tech || (d.units && D.TIERS[tier].tech); if (tk && !this.tech.have.includes(tk)) return `Needs ${D.TECH[tk].n}`;
    const slot = p.inv[p.hot]; if (!slot || slot.i !== 'hammer') return 'Hold your hammer to build';
    const cost = D.pieceCost(m.t2, tier); if (!canPay(p.inv, cost)) return 'Not enough materials';
    const a = m.at || {}, at = {}; for (const k of ['x', 'y', 'z']) if (a[k] !== undefined) at[k] = num(a[k], -99, 99) | 0;
    if (d.slot === 'edge') { at.d = a.d ? 1 : 0; at.r = a.r ? 1 : 0; } else if (d.slot === 'wheel') at.d = a.d > 0 ? 1 : -1; else if (d.slot === 'free') { at.p = vec(a.p) ? a.p : [0, 0, 0]; at.r = num(a.r, -50, 50); if (typeof a.on === 'string') at.on = a.on.slice(0, 24); } else at.r = num(a.r, 0, 3) | 0;
    const spec = { t: m.t2, m: tier, s: m.s ?? null, at, pos: m.pos, quat: m.quat, tree: m.tree, planet: p.planet };
    if (spec.s == null && !(vec(m.pos) && Array.isArray(m.quat) && m.quat.length === 4 && m.quat.every(Number.isFinite))) return 'Bad position';
    const s0 = spec.s != null ? this.structs.get(spec.s) : null; if (s0 && !this.mayEdit(p, s0)) return `This belongs to ${s0.by}`;
    const err = checkPlace(this.place, spec); if (err) return err;
    if (d.slot === 'free' && spec.s == null) at.p = [0, 0, 0];
    const pc = newPiece(this.nextId++, m.t2, at, tier); if (at.on) pc.on = at.on;
    let s = s0;
    if (s) { s.piecePos(pc, v); if (v.distanceTo(p.pos) > 11) return 'Too far away'; s.pieces.set(pc.id, pc); s.touch(); s.sleep = false; this.linkRev++; this.pieceChanged(s, pc); }
    else {
      v.fromArray(m.pos); if (v.distanceTo(p.pos) > 11) return 'Too far away';
      if (d.root) { at.x = 0; at.y = 0; at.z = 0; at.r = 0; Object.assign(pc, at); }
      const q = new Quaternion().fromArray(m.quat).normalize();
      s = this.addStruct({ planet: p.planet, kind: D.ROOTS[m.t2] || 'base', pos: m.pos, quat: q.toArray(), pieces: [pc], tree: m.t2 === 'treeplat' ? m.tree : null, owner: p.id, by: p.name });
    }
    pay(p.inv, cost); p.dirty = true; this.nearTo(p.pos, { t: 'fx', k: 'build', s: s.id, id: pc.id, by: p.id }, 60); return null;
  }

  // ---------- Vehicles ----------
  treesNear(s) {
    if (!s.trees_ || s.pos.distanceToSquared(s.treesAt) > 25) { s.treesAt = s.pos.clone(); s.trees_ = []; const pl = this.planets[s.planet]; if (s.pos.distanceTo(pl.center) - pl.R < 90) pl.eachNear(s.pos, s.radius + 9, it => { if (it.r) s.trees_.push(it); }); }
    return s.trees_.filter(t => !this.goneMap.has(t.id));
  }
  tickVehicles(dt) {
    for (const s of this.structs.values()) {
      if (!s.mobile) continue;
      const drv = s.driver && this.players.get(s.driver); if (s.driver && !drv) s.driver = 0;
      if (drv) { s.sleep = false; if (this.t - (s.remote || 0) < 1.5) { if (s.kind === 'rocket') { s.used = (s.used || 0) + (s.burn || 0) * dt; drainRocket(s); } this.carry(s); continue; } }
      const inp = s.ctl || {};
      if (s.auto) inp.auto = s.auto;
      if (s.sleep && !s.ctl && !s.auto) { this.carry(s); continue; }
      const here = [...this.structs.values()].filter(o => o !== s && o.pos.distanceToSquared(s.pos) < (o.radius + s.radius + 8) ** 2);
      stepVehicle(s, inp, { ...this.env, structs: here }, dt); if (s.kind === 'rocket') drainRocket(s);
      if (s.auto && s.auto.done) { s.auto = null; this.nearTo(s.pos, { t: 'toast', m: 'Arrived. Hovering above the surface' }, 40); }
      this.carry(s);
      if (!s.ctl && !s.auto && s.vel.lengthSq() < 0.03 && s.ang.lengthSq() < 0.01 && (s.grounded || s.wet || s.landed)) { s.still = (s.still || 0) + dt; if (s.still > 1.5) s.sleep = true; } else { s.still = 0; s.sleep = false; }
      if (s.hitSpeed > 9) this.damagePiece(s, [...s.pieces.values()][0], s.hitSpeed * 3); s.hitSpeed = 0;
    }
  }
  carry(s) { for (const p of this.players.values()) { if (p.seat && p.seat[0] === s.id) { const pc = s.pieces.get(p.seat[1]); if (pc) { s.piecePos(pc, p.pos, 0.45); p.planet = s.planet; } } else if (p.on === s.id && p.lp) { s.toWorld(v.fromArray(p.lp), p.pos); p.planet = s.planet; } } }
  seatOf(s, pid) { const seats = s.of('seat'); return seats.findIndex(q => q.id === pid); }
  sit(p, s, pc) {
    for (const q of this.players.values()) if (q.online && q.seat && q.seat[0] === s.id && q.seat[1] === pc.id) return 'Someone is sitting there';
    this.unseat(p); p.seat = [s.id, pc.id]; p.on = null; p.panel = null;
    if (this.seatOf(s, pc.id) === 0) { s.driver = p.id; s.remote = 0; s.sleep = false; s.auto = null; }
    p.dirty = true; this.to(p.id, { t: 'seat', s: s.id, p: pc.id, drive: s.driver === p.id, pads: s.kind === 'rocket' ? s.pads : undefined }); return null;
  }
  unseat(p) {
    if (!p.seat) return; const s = this.structs.get(p.seat[0]); p.seat = null; p.dirty = true;
    if (s && s.driver === p.id) { s.driver = 0; s.sleep = false; }
    this.to(p.id, { t: 'seat', s: null });
  }

  // ---------- What a player can ask for ----------
  handle(id, m) {
    const p = this.players.get(id); if (!p || !p.online || !m || typeof m !== 'object') return;
    const f = typeof m.t === 'string' && Object.hasOwn(CMD, m.t) ? CMD[m.t] : null; if (!f) return;
    if (p.down && !['giveup', 'chat', 'ping', 'admin'].includes(m.t)) return m.n && this.to(id, { t: 'ack', n: m.n, err: 'You are down' });
    let err; try { err = f(this, p, m); } catch (e) { err = 'That did not work'; this.log.push(String(e && e.stack || e)); if (this.log.length > 50) this.log.shift(); if (this.onError) this.onError(e); }
    if (m.n) this.to(id, { t: 'ack', n: m.n, err: typeof err === 'string' ? err : undefined, r: err && typeof err === 'object' ? err : undefined });
  }
  piece(p, m, reach = 6) { const s = this.structs.get(m.s), pc = s && s.pieces.get(m.p); if (!pc) return null; if (s.piecePos(pc, v).distanceTo(p.pos) > reach) return null; return [s, pc]; }
  station(p, kind) { for (const s of this.structs.values()) { if (s.pos.distanceTo(p.pos) > s.radius + 6) continue; for (const q of s.of(kind === 'fire' ? 'campfire' : 'workbench')) if (s.piecePos(q, v).distanceTo(p.pos) < 5.5) return true; } return false; }

  sendPanel(p) {
    const got = this.piece(p, p.panel, 9); if (!got) { p.panel = null; this.to(p.id, { t: 'panel', x: null }); return; }
    const [s, q] = got; p.panelAt = this.t;
    this.to(p.id, { t: 'panel', x: { s: s.id, p: q.id, k: q.t, inv: q.inv, fl: q.fl, ch: q.ch, cfg: q.cfg, prog: q.prog_, on: q.on_, run: q.run && q.run.now, burn: q.burn, pr: q.pr, pw: q.pw, net: q.net, pl: q.pl, water: q.fl && q.fl.water } });
  }
  pubRaid() { return [...this.raids.values()].map(r => ({ s: r.s, at: r.at, on: r.on, left: r.left, n: r.n })); }
  unlock(k) { if (!this.tech.have.includes(k)) this.tech.have.push(k); this.all({ t: 'tech', tech: this.tech, new: k }); }
}
const tankOf = s => { const r = rocketPower(s); return [Math.round(r.fuel), r.fuelMax, Math.round(r.ch), r.chMax]; };

const sideOf = (w0, p, c) => c === 'me' ? p.inv : p.panel ? (w0.piece(p, p.panel, 9) || [0, {}])[1].inv : null;

const CMD = {
  ping(W, p, m) { W.to(p.id, { t: 'pong', c: m.c }); },
  move(W, p, m) {
    if (!vec(m.pos) || !vec(m.f)) return;
    if (p.seat) { p.fwd.fromArray(m.f); p.pitch = num(m.pi, -1.6, 1.6); p.hot = num(m.h, 0, 7) | 0; return; }
    v.fromArray(m.pos); const dt = Math.max(0.03, W.t - (p.moveAt ?? W.t - 0.1)); p.moveAt = W.t;
    const on = m.on != null ? W.structs.get(m.on) : null, jump = v.distanceTo(p.pos);
    // Anti-cheat: nobody moves faster than a fast vehicle fling or a long fall allows.
    if (jump > 12 + 90 * dt && !(on && on.mobile)) { p.bad = (p.bad || 0) + 1; if (p.bad > 4 || jump > 60) { W.to(p.id, { t: 'tp', pos: r3(p.pos), planet: p.planet }); return; } } else p.bad = 0;
    p.pos.copy(v); p.fwd.fromArray(m.f); if (!p.fwd.lengthSq()) p.fwd.set(1, 0, 0); p.pitch = num(m.pi, -1.6, 1.6); p.hot = num(m.h, 0, 7) | 0; p.an = num(m.an, 0, 15) | 0; p.planet = W.nearPlanet(p.pos).index;
    p.on = on && on.mobile ? on.id : null; p.lp = p.on ? r3(on.toLocal(p.pos, w)) : null;
  },
  fall(W, p, m) { const n = num(m.d, 0, 200); if (n > 0) W.hurt(p, n, null, 'fall'); },
  chat(W, p, m) { const s = String(m.m || '').slice(0, 160).trim(); if (s) W.all({ t: 'chat', who: p.name, c: p.color, m: s }); },
  giveup(W, p) { if (p.down) W.killed(p); },
  name(W, p, m) { p.name = String(m.name || '').replace(/[<>&\n\r]/g, '').trim().slice(0, 18) || p.name; W.all({ t: 'pj', p: W.pubPlayer(p) }); },
  pick(W, p, m) { return W.pick(p, m.id); },
  get(W, p, m) {
    const d = W.drops.get(m.id); if (!d || d.pos.distanceTo(p.pos) > D.REACH + 2) return 'Too far away'; const got = [];
    if (d.bag) { d.bag = d.bag.filter(s => { const left = give(p.inv, s.i, s.n); if (s.n > left) got.push([s.i, s.n - left]); s.n = left; return left > 0; }); if (!d.bag.length) W.dropGone(d.id); }
    else { const left = give(p.inv, d.i, d.n); if (d.d !== undefined && left < d.n) { const k = p.inv.find(s => s && s.i === d.i && s.d === undefined); if (k) k.d = d.d; } if (d.n > left) got.push([d.i, d.n - left]); d.n = left; if (!left) W.dropGone(d.id); }
    p.dirty = true; if (got.length) W.to(p.id, { t: 'got', l: got }); else return 'Backpack full';
  },
  drop(W, p, m) { const i = num(m.i, 0, BAG - 1) | 0, s = p.inv[i]; if (!s) return; const n = Math.max(1, Math.min(s.n, num(m.k, 1, 999, s.n) | 0)); s.n -= n; if (s.n <= 0) p.inv[i] = null; const u = W.planets[p.planet].upAt(p.pos, new Vector3()); const at = p.pos.clone().addScaledVector(u, 0.6).addScaledVector(p.fwd, 1.1); const d = W.drop(at, s.i, n); if (s.d !== undefined) d.d = s.d; p.dirty = true; },
  // Tool swing. m.id natural thing, m.b robot, m.pl player, m.s + m.p piece
  swing(W, p, m) {
    const s = p.inv[p.hot = num(m.h, 0, 7, p.hot) | 0], tool = s && ITEMS[s.i].tool || { tree: 0.35, rock: 0.2, wreck: 0.2, dmg: 6, rate: 0.5 };
    if (W.t < (p.swingAt || 0)) return 'Too soon'; p.swingAt = W.t + tool.rate * 0.8; W.nearTo(p.pos, { t: 'fx', k: 'swing', by: p.id }, 60, p.id);
    if (m.b != null) { const b = W.robots.get(m.b); if (b && b.pos.distanceTo(p.pos) < D.REACH + 1.8) hurtRobot(W, b, tool.dmg, p); return; }
    if (m.pl != null) { const q = W.players.get(m.pl); if (W.settings.pvp && q && q !== p && q.pos.distanceTo(p.pos) < D.REACH + 1) W.hurt(q, tool.dmg, p); return; }
    const it = W.findItem(m.id); if (!it) return 'Nothing there'; if (it.type === 'giant') return 'This tree is too big to cut down'; if (!W.itemReach(p, it)) return 'Too far away';
    if (D.LOOT[`${it.kind}:${it.type}`]) return W.pick(p, m.id);
    const power = tool[it.kind === 'ore' ? 'rock' : it.kind]; const loot = W.chop(it, power);
    if (!loot) return 'A treehouse stands here'; if (loot.length) W.award(p, loot);
  },
  // Shovel on open ground at m.at: dig it lower, or with m.fill put soil back.
  dig(W, p, m) {
    const s = p.inv[p.hot = num(m.h, 0, 7, p.hot) | 0], tool = s && ITEMS[s.i].tool, fill = !!m.fill; if (!tool || !tool.dig || !vec(m.at)) return 'You need a shovel';
    if (W.t < (p.swingAt || 0)) return 'Too soon'; const pl = W.planets[p.planet], at = new Vector3().fromArray(m.at); if (at.distanceTo(p.pos) > D.REACH + 1.5) return 'Too far away'; if (pl.caveOf(at)) return checkDig(W.place, pl, at, fill); const d = at.sub(pl.center).normalize().clone(); pl.pointOn(d, 0, at);
    p.swingAt = W.t + tool.rate * 0.8; W.nearTo(p.pos, { t: 'fx', k: 'swing', by: p.id }, 60, p.id); const err = checkDig(W.place, pl, at, fill); if (err) return err;
    const G = D.DIG, sandy = pl.sandy(at); let id = pl.digNear(d.x, d.y, d.z, fill ? G.r : 0.75), o = id == null ? null : pl.digs.get(id);
    if (fill) { const with_ = ['dirt', 'sand'].find(i => count(p.inv, i) >= G.fill); if (!o) return 'Nothing to fill in here'; if (!with_) return `Needs ${G.fill} dirt or sand`; take(p.inv, with_, G.fill); p.dirty = true; W.setDig(pl, id, o, o.k - G.step, { by: p.id, s: with_, up: 1 }); return; }
    if (!o) { id = W.nextId++; const r = n => Math.round(n * 1e7) / 1e7; o = { x: r(d.x), y: r(d.y), z: r(d.z), k: 0 }; }
    W.setDig(pl, id, o, o.k + G.step, { by: p.id, s: sandy ? 'sand' : 'dirt' }); const got = [sandy ? ['sand', G.give[0] + Math.floor(Math.random() * (G.give[1] - G.give[0] + 1))] : ['dirt', G.dirt]]; if (!sandy && Math.random() < 0.2) got.push(['stone', 1]); W.award(p, got);
    if (pl.digs.size > G.cap) { const [old, q] = pl.digs.entries().next().value; W.setDig(pl, old, q, 0); }
  },
  fire(W, p, m) {
    const s = p.inv[p.hot = num(m.h, 0, 7, p.hot) | 0], g = s && ITEMS[s.i].gun; if (!g || !vec(m.o) || !vec(m.d)) return 'No weapon';
    if (W.t < (p.fireAt || 0)) return 'Too soon'; if (!(s.d > 0)) return 'Reload'; p.fireAt = W.t + g.rate * 0.75; s.d--; p.dirty = true;
    const o = new Vector3().fromArray(m.o); if (o.distanceTo(p.pos) > 5) return 'Bad shot'; const d0 = new Vector3().fromArray(m.d).normalize(), ends = [], hits = new Map(); let bot = false;
    for (let k = 0; k < g.pellets; k++) {
      const d = d0.clone().add(v.randomDirection().multiplyScalar(Math.random() * g.spread)).normalize();
      const hit = W.trace(o, d, g.range, p); ends.push(r3(v.copy(o).addScaledVector(d, hit.t), 100));
      if (hit.bot) { hits.set(hit.bot, (hits.get(hit.bot) || 0) + g.dmg); bot = true; } else if (hit.player && W.settings.pvp) W.hurt(hit.player, g.dmg, p);
    }
    for (const [b, n] of hits) hurtRobot(W, b, n, p);
    W.nearTo(p.pos, { t: 'fx', k: 'shot', o: r3(o), e: ends, by: p.id, g: s.i, hit: bot ? 1 : 0 }, 260);
  },
  reload(W, p, m) {
    const s = p.inv[p.hot = num(m.h, 0, 7, p.hot) | 0], g = s && ITEMS[s.i].gun; if (!g) return; const need = g.mag - (s.d || 0), have = count(p.inv, g.ammo);
    if (need <= 0) return 'Already loaded'; if (!have) return `No ${ITEMS[g.ammo].n.toLowerCase()} left`; const k = Math.min(need, have); take(p.inv, g.ammo, k); s.d = (s.d || 0) + k; p.fireAt = W.t + g.reload * 0.8; p.dirty = true;
  },
  use(W, p, m) {
    const i = num(m.i, 0, BAG - 1) | 0, s = p.inv[i]; if (!s) return; const it = ITEMS[s.i]; const eat = () => { s.n--; if (s.n <= 0) p.inv[i] = null; if (it.back) W.award(p, [[it.back, 1]]); p.dirty = true; };
    if (it.eat) { if (s.i === 'bandage' && p.hp >= 99) return 'You are not hurt'; p.food = Math.min(100, p.food + it.eat.f); p.water = Math.min(100, p.water + it.eat.w); if (it.eat.h > 0) p.hp = Math.min(100, p.hp + it.eat.h); else if (it.eat.h < 0 && p.hp > 12) p.hp += it.eat.h; eat(); W.to(p.id, { t: 'fx', k: 'eat', w: it.eat.w > it.eat.f ? 1 : 0 }); return; }
    if (s.i === 'suit') { const old = p.suit; p.suit = { air: s.d ?? D.SUIT_AIR }; p.inv[i] = old ? { i: 'suit', n: 1, d: old.air } : null; p.dirty = true; return; }
    if (s.i === 'o2can') { if (!p.suit) return 'You are not wearing a suit'; if (p.suit.air > D.SUIT_AIR - 5) return 'Your suit is full'; p.suit.air = Math.min(D.SUIT_AIR, p.suit.air + D.SUIT_AIR * 0.4); eat(); return; }
    if (s.i === 'botkit') { if ([...W.robots.values()].filter(b => b.owner === p.id).length >= 6) return 'You can run six Scrap Bots at once'; const u = W.planets[p.planet].upAt(p.pos, new Vector3()); spawnRobot(W, 'scrapbot', p.pos.clone().addScaledVector(p.fwd, 1.8).addScaledVector(u, 0.5), { owner: p.id, planet: p.planet, name: `Scrap Bot ${1 + [...W.robots.values()].filter(b => b.owner === p.id).length}` }); eat(); return; }
    if (it.stack === 20 && s.i === 'bottle') return CMD.fill(W, p, m);
  },
  unsuit(W, p) { if (!p.suit) return; const left = give(p.inv, 'suit', 1); if (left) return 'Backpack full'; p.inv.find(s => s && s.i === 'suit' && s.d === undefined).d = p.suit.air; p.suit = null; p.dirty = true; },
  fill(W, p) { // bottle or drink from the sea
    const pl = W.planets[p.planet], g = pl.groundAt(p.pos); if (!pl.sea || g.alt > 1.6) return 'No water here';
    if (count(p.inv, 'bottle')) { take(p.inv, 'bottle', 1); W.award(p, [['dirty_water', 1]]); } else { p.water = Math.min(100, p.water + 14); if (p.hp > 12) p.hp -= 3; p.dirty = true; W.to(p.id, { t: 'fx', k: 'eat', w: 1 }); }
  },
  craft(W, p, m) {
    const r = D.RECIPES[num(m.r, 0, 999) | 0]; if (!r) return 'Unknown recipe'; const k = Math.max(1, num(m.k, 1, 20, 1) | 0);
    if (r.tech && !W.tech.have.includes(r.tech)) return `Needs ${D.TECH[r.tech].n}`; if (r.at && !W.station(p, r.at)) return r.at === 'fire' ? 'Stand near a campfire' : 'Stand near a workbench';
    if (!canPay(p.inv, r.cost, k)) return 'Not enough materials'; pay(p.inv, r.cost, k); W.award(p, [[r.out, r.n * k]]); if (r.back) W.award(p, Object.entries(r.back).map(([i, n]) => [i, n * k]));
    const g = ITEMS[r.out].gun; if (g) for (const s of p.inv) if (s && s.i === r.out && s.d === undefined) s.d = 0;
  },
  build(W, p, m) { return W.build(p, m); },
  remove(W, p, m) {
    const g = W.piece(p, m, 9); if (!g) return 'Too far away'; const [s, q] = g; if (!W.mayEdit(p, s)) return `This belongs to ${s.by}`; if (!p.inv.some(x => x && x.i === 'hammer')) return 'You need a hammer';
    const cost = D.pieceCost(q.t, q.m | 0), f = Math.max(0.5, q.hp / D.pieceMaxHp(q.t, q.m | 0)) * 0.8, back = Object.entries(cost).map(([i, n]) => [i, Math.max(1, Math.round(n * f))]);
    if (PIECES[q.t].root && s.pieces.size > 1 && [...s.pieces.values()].filter(x => PIECES[x.t].root).length === 1) return 'Take the rest apart first';
    if (q.inv && q.inv.some(Boolean)) { W.award(p, q.inv.filter(Boolean).map(x => [x.i, x.n])); q.inv.fill(null); }
    W.removePieces(s, [q.id]); W.award(p, back); W.nearTo(p.pos, { t: 'fx', k: 'break', pos: r3(s.piecePos(q, v)), soft: 1 }, 60);
  },
  repair(W, p, m) { // repairs, or strengthens a healthy wood piece to the next tier
    const g = W.piece(p, m, 9); if (!g) return 'Too far away'; const [s, q] = g; if (!W.mayEdit(p, s)) return `This belongs to ${s.by}`; const max = D.pieceMaxHp(q.t, q.m | 0);
    if (q.hp < max) { const cost = D.pieceCost(q.t, q.m | 0), need = {}; const f = (1 - q.hp / max) * 0.5; for (const i in cost) { const n = Math.ceil(cost[i] * f); if (n) need[i] = n; } if (!canPay(p.inv, need)) return 'Not enough materials to repair'; pay(p.inv, need); q.hp = max; W.pieceChanged(s, q); p.dirty = true; W.nearTo(p.pos, { t: 'fx', k: 'build', s: s.id, id: q.id, by: p.id }, 60); return; }
    if (!PIECES[q.t].units || q.m >= 2) return 'Already in good shape'; const nt = (q.m | 0) + 1, T = D.TIERS[nt]; if (!W.tech.have.includes(T.tech)) return `Needs ${D.TECH[T.tech].n}`;
    const cost = D.pieceCost(q.t, nt); if (!canPay(p.inv, cost)) return `Upgrade costs ${costText(cost)}`; pay(p.inv, cost); q.m = nt; q.hp = D.pieceMaxHp(q.t, nt); s.touch(); W.pieceChanged(s, q); p.dirty = true; W.nearTo(p.pos, { t: 'fx', k: 'build', s: s.id, id: q.id, by: p.id }, 60);
  },
  act(W, p, m) { // E on a built piece
    const g = W.piece(p, m, 7); if (!g) return 'Too far away'; const [s, q] = g, held = p.inv[num(m.h, 0, 7, p.hot) | 0];
    switch (q.t) {
      case 'door': case 'switch': case 'lamp': q.st = { ...q.st, on: !(q.st && q.st.on) }; if (q.t === 'door') { s.rooms_ = null; s.touch(); } W.pieceChanged(s, q); W.nearTo(p.pos, { t: 'fx', k: q.t === 'door' ? 'door' : 'click', pos: r3(s.piecePos(q, v)) }, 50); return;
      case 'bed': p.bed = [s.id, q.id]; p.dirty = true; W.toast(p, 'You will wake up here from now on'); return;
      case 'seat': return W.sit(p, s, q);
      case 'planter': {
        const ripe = q.pl.findIndex(x => x && x.g >= 1);
        if (ripe >= 0) { const c = D.CROPS[q.pl[ripe].c], n = c.give[0] + Math.floor(Math.random() * (c.give[1] - c.give[0] + 1)); q.pl[ripe] = null; W.award(p, [[c.item, n], [c.seed, 1 + (Math.random() < 0.5 ? 1 : 0)]]); showPlants(q); W.pieceChanged(s, q); return; }
        const seed = held && ITEMS[held.i].plant;
        if (seed) { const i = q.pl.indexOf(null); if (i < 0) return 'This planter is full'; q.pl[i] = { c: seed, g: 0 }; held.n--; if (!held.n) p.inv[p.inv.indexOf(held)] = null; p.dirty = true; showPlants(q); W.pieceChanged(s, q); if (!W.planted) { W.planted = true; W.nextStrike = W.t + 900 + Math.random() * 900; W.all({ t: 'toast', m: 'The first seed is planted. Robots will come for gardens at night, and may strike buildings at any time.', k: 'bad' }); } return; }
        if (held && (held.i === 'dirty_water' || held.i === 'clean_water')) { if (q.fl.water > 45) return 'Already well watered'; held.n--; const h = p.inv.indexOf(held); if (!held.n) p.inv[h] = null; q.fl.water = Math.min(60, q.fl.water + 30); W.award(p, [['bottle', 1]]); W.toast(p, 'Watered. Plants grow faster while the soil is wet'); return; }
        return q.pl.some(Boolean) ? 'Not ripe yet' : 'Hold seeds to plant them';
      }
      case 'raincatcher': if (q.fl.water < 10) return 'Not enough water yet'; q.fl.water -= 10; if (count(p.inv, 'bottle')) { take(p.inv, 'bottle', 1); W.award(p, [['clean_water', 1]]); } else { p.water = Math.min(100, p.water + 35); p.dirty = true; W.to(p.id, { t: 'fx', k: 'eat', w: 1 }); } return;
      case 'suitstation': if (!p.suit) return 'You are not wearing a suit'; { const n = Math.min(q.fl.o2, (D.SUIT_AIR - p.suit.air) / 5); if (n < 0.5) return q.fl.o2 < 1 ? 'The station is out of air' : 'Your suit is full'; q.fl.o2 -= n; p.suit.air += n * 5; p.dirty = true; W.toast(p, 'Suit refilled'); } return;
      case 'fueltank': { const n = Math.min(count(p.inv, 'biofuel'), Math.floor((300 - q.fl.fuel) / 10)); if (n > 0) { take(p.inv, 'biofuel', n); q.fl.fuel += n * 10; p.dirty = true; W.toast(p, `Added ${n * 10} fuel. Tank: ${Math.round(q.fl.fuel)} / 300`); } else return q.fl.fuel >= 291 ? 'The tank is full' : `Tank: ${Math.round(q.fl.fuel)} / 300. Bring biofuel to fill it`; return; }
      default: if (!PIECES[q.t].act) return 'Nothing to do here'; p.panel = { s: s.id, p: q.id }; W.sendPanel(p);
    }
  },
  close(W, p) { p.panel = null; },
  mv(W, p, m) { // move items between slots
    const A = sideOf(W, p, m.a), B = sideOf(W, p, m.b), i = num(m.i, 0, 99) | 0; if (!A || !B || !A[i]) return; const pc = p.panel && (m.a !== 'me' || m.b !== 'me') ? W.piece(p, p.panel, 9)[1] : null; const s = A[i]; let n = Math.max(1, Math.min(s.n, num(m.k, 1, 999, s.n) | 0));
    if (m.b !== 'me' && pc && !accepts(pc, s.i)) return `${PIECES[pc.t].n} does not take ${ITEMS[s.i].n.toLowerCase()}`;
    p.dirty = true;
    if (m.j == null) { // quick move
      const left = give(B, s.i, n, 0, B.length); if (n - left > 0 && s.d !== undefined) { const k = B.find(x => x && x.i === s.i && x.d === undefined); if (k) k.d = s.d; } s.n -= n - left; if (s.n <= 0) A[i] = null; return left === n ? 'No room' : null;
    }
    const j = num(m.j, 0, B.length - 1) | 0, t = B[j]; if (A === B && i === j) return;
    if (t && t.i === s.i && ITEMS[s.i].stack > 1) { n = Math.min(n, ITEMS[s.i].stack - t.n); t.n += n; s.n -= n; if (s.n <= 0) A[i] = null; }
    else if (!t) { B[j] = n === s.n ? s : { ...s, n }; s.n -= n === s.n ? 0 : n; if (B[j] === s) A[i] = null; }
    else if (n === s.n) { if (m.a !== 'me' && pc && !accepts(pc, t.i)) return 'That cannot go there'; A[i] = t; B[j] = s; }
  },
  cfg(W, p, m) { // settings of the machine whose panel is open
    const g = p.panel && W.piece(p, p.panel, 9); if (!g) return; const [s, q] = g, c = q.cfg = { ...q.cfg };
    if (q.t === 'sensor' && own(D.SENSOR_MODES, m.v)) c.mode = m.v; else if (q.t === 'logic' && ['and', 'or', 'not'].includes(m.v)) c.mode = m.v; else if (q.t === 'crafter') c.recipe = m.v == null ? null : num(m.v, 0, D.RECIPES.length - 1) | 0;
    q.pr = 0; W.sendPanel(p);
  },
  prog(W, p, m) { // save or start/stop a block program on a Program Block or a Scrap Bot
    if (m.bot != null) { const b = W.robots.get(m.bot); if (!b || b.type !== 'scrapbot') return 'That bot is gone'; if (b.owner !== p.id && !(b.editors || []).includes(p.id)) return 'Its owner has not given you permission'; if (m.prog) b.prog = cleanProgram(m.prog, 'bot'); b.on = !!m.on; b.run = b.on ? newRun() : null; return { prog: b.prog, on: b.on }; }
    const g = W.piece(p, m, 9); if (!g || g[1].t !== 'controller') return 'Too far away'; const [s, q] = g; if (!W.mayEdit(p, s)) return `This belongs to ${s.by}`; if (m.prog) q.prog_ = cleanProgram(m.prog, s.kind); q.on_ = !!m.on; q.run = q.on_ ? newRun() : null; if (!q.on_ && s.mobile) { s.ctl = null; s.auto = null; } if (p.panel) W.sendPanel(p);
  },
  bot(W, p, m) { // read or manage a Scrap Bot
    const b = W.robots.get(m.id); if (!b || b.type !== 'scrapbot' || b.pos.distanceTo(p.pos) > 12) return 'Too far away'; const mine = b.owner === p.id;
    if (m.do === 'take') { if (!mine) return 'This is not your bot'; const l = b.inv.filter(Boolean).map(s => [s.i, s.n]); b.inv.fill(null); W.award(p, l); }
    else if (m.do === 'perm') { if (!mine) return 'Only its owner can do that'; const id = num(m.who, 0, 1e9) | 0; b.editors = b.editors || []; b.editors = b.editors.includes(id) ? b.editors.filter(x => x !== id) : [...b.editors, id].slice(-40); }
    else if (m.do === 'name') { if (!mine) return 'Only its owner can do that'; b.name = String(m.v || '').replace(/[<>&]/g, '').slice(0, 18) || b.name; }
    else if (m.do === 'fix') { if (b.hp >= D.BOTS.scrapbot.hp) return 'No repairs needed'; if (count(p.inv, 'scrap') < 5) return 'Repair needs 5 scrap metal'; take(p.inv, 'scrap', 5); b.hp = D.BOTS.scrapbot.hp; p.dirty = true; }
    else if (m.do === 'pack') { if (!mine) return 'Only its owner can do that'; W.award(p, [...b.inv.filter(Boolean).map(s => [s.i, s.n]), ['botkit', 1]]); W.robots.delete(b.id); W.all({ t: 'rx', id: b.id }); return {}; }
    const owner = W.players.get(b.owner); return { id: b.id, name: b.name, owner: b.owner, by: owner ? owner.name : '', mine, may: mine || (b.editors || []).includes(p.id), editors: b.editors || [], inv: b.inv, prog: b.prog || [], on: !!b.on, hp: Math.round(b.hp) };
  },
  trade(W, p, m) { const b = W.robots.get(m.id), i = num(m.i, 0, 99) | 0; if (!b || b.type !== 'trader' || b.pos.distanceTo(p.pos) > 8) return 'Too far away'; const t = D.TRADES[b.offers[i]]; if (!t) return; if (!canPay(p.inv, t.give)) return 'You do not have enough'; pay(p.inv, t.give); W.award(p, Object.entries(t.get)); },
  offers(W, p, m) { const b = W.robots.get(m.id); return b && b.type === 'trader' ? { offers: b.offers } : 'Too far away'; },
  link(W, p, m) {
    if (!own(D.LINKS, m.k)) return; const L = D.LINKS[m.k], a = W.piece(p, { s: m.a[0], p: m.a[1] }, 30), b = W.piece(p, { s: m.b[0], p: m.b[1] }, 9); if (!a || !b) return 'Too far away';
    if (!p.inv.some(s => s && s.i === 'linker')) return 'You need a Link Tool'; if (a[1] === b[1]) return 'Pick a different machine'; if (!W.mayEdit(p, a[0]) || !W.mayEdit(p, b[0])) return 'This belongs to someone else';
    if (a[0] !== b[0] && (a[0].mobile || b[0].mobile)) return 'Vehicles can only be linked inside themselves';
    if (!D.linkOk(m.k, a[1].t, b[1].t)) return D.linkOk(m.k, b[1].t, a[1].t) ? 'Start from the other one' : `A ${L.n.toLowerCase()} does not fit between those`;
    if (a[0].piecePos(a[1], v).distanceTo(b[0].piecePos(b[1], w)) > L.max) return `Too long. ${L.n} reaches ${L.max} m`;
    for (const l of W.links.values()) if (l.k === m.k && ((l.a[1] === a[1].id && l.b[1] === b[1].id) || (l.a[1] === b[1].id && l.b[1] === a[1].id))) { W.dropLinks(x => x === l); W.toast(p, `${L.n} removed`); return; }
    if (!canPay(p.inv, L.cost)) return `Costs ${costText(L.cost)}`; pay(p.inv, L.cost); p.dirty = true;
    const l = { id: W.nextId++, k: m.k, a: [a[0].id, a[1].id], b: [b[0].id, b[1].id] }; W.links.set(l.id, l); W.linkRev++; W.all({ t: 'ln', l });
  },
  give(W, p, m) { // hand materials to shared research
    const g = p.panel && W.piece(p, p.panel, 9); if (!g || g[1].t !== 'techstation') return 'Stand at a Tech Station'; if (!own(D.TECH, m.k)) return; const T = D.TECH[m.k]; if (W.tech.have.includes(m.k)) return 'Already unlocked';
    if ((T.need || []).some(k => !W.tech.have.includes(k))) return `First: ${T.need.filter(k => !W.tech.have.includes(k)).map(k => D.TECH[k].n).join(', ')}`;
    const got = W.tech.given[m.k] = W.tech.given[m.k] || {}; let any = false, done = true; for (const i in T.cost) { const need = T.cost[i] - (got[i] || 0), k = Math.min(need, count(p.inv, i)); if (k > 0) { take(p.inv, i, k); got[i] = (got[i] || 0) + k; any = true; } if ((got[i] || 0) < T.cost[i]) done = false; }
    p.dirty = true; if (done) W.unlock(m.k); else { W.all({ t: 'tech', tech: W.tech }); if (!any) return 'You have none of what is still needed'; }
  },
  revive(W, p, m) {
    const q = W.players.get(m.id); if (!q || !q.down || q.pos.distanceTo(p.pos) > 5) return 'Too far away'; const cans = count(p.inv, 'o2can');
    if (q.down.why === 'air' && cans) { take(p.inv, 'o2can', 1); if (q.suit) q.suit.air = Math.max(q.suit.air, 120); }
    else { const f = p.inv.find(s => s && ITEMS[s.i].cat === 'food' && ITEMS[s.i].eat && ITEMS[s.i].eat.f > 0); if (!f) return 'You need food to revive a friend'; take(p.inv, f.i, 1); }
    q.down = null; q.hp = 35; q.food = Math.max(q.food, 30); q.water = Math.max(q.water, 30); q.choke = 0; if (q.suit) q.suit.air = Math.max(q.suit.air, 45); q.immune = W.t + 4; q.dirty = p.dirty = true; W.all({ t: 'chat', m: `${p.name} got ${q.name} back up` });
  },
  exit(W, p) { W.unseat(p); },
  veh(W, p, m) { // the driver's own simulation of the vehicle they are driving
    const s = p.seat && W.structs.get(p.seat[0]); if (!s || s.driver !== p.id || !vec(m.p) || !vec(m.v) || !vec(m.w) || !Array.isArray(m.q) || m.q.length !== 4 || !m.q.every(Number.isFinite)) return;
    v.fromArray(m.p); const dt = Math.max(0.05, W.t - (s.remote || W.t)); if (s.remote && v.distanceTo(s.pos) > 25 + 420 * dt) return;
    s.pos.copy(v); s.quat.fromArray(m.q).normalize(); s.vel.fromArray(m.v); s.ang.fromArray(m.w); s.burn = num(m.b, 0, 1); s.remote = W.t; s.planet = W.nearPlanet(s.pos).index; s.sleep = false; s.landed = !!m.l;
    if (m.a !== undefined) s.auto = m.a === null ? null : { to: m.a ? 1 : 0 };
    if (m.hit > 9) W.damagePiece(s, [...s.pieces.values()][Math.floor(Math.random() * s.pieces.size)], num(m.hit, 0, 60) * 3);
  },
  set(W, p, m) { if (W.multi && !p.host) return 'Only the host can change that'; for (const k of ['pvp', 'open', 'raids', 'hard']) if (typeof m[k] === 'boolean') W.settings[k] = m[k]; W.env.hard = W.settings.hard; W.all({ t: 'settings', settings: W.settings }); },
  diag(W, p, m) { p.diag = { fps: num(m.fps, 0, 999) | 0, ping: num(m.ping, 0, 9999) | 0, err: String(m.err || '').slice(0, 300), at: Date.now() }; if (W.onDiag) W.onDiag(p); },
};
export const costText = c => Object.entries(c).map(([i, n]) => `${n} ${ITEMS[i].n.toLowerCase()}`).join(', ');
export function showPlants(q) { q.st = { ...q.st, g: q.pl.map(x => x ? [x.c, Math.min(4, Math.floor(x.g * 4)) ] : 0) }; }

// What a shot hits first: ground, building, robot or player.
World.prototype.trace = function (o, d, max, by) {
  let best = { t: max }; const hit = rayStructs(this.structs.values(), o, d, max, null, b => b.part !== 'ladder'); if (hit) best = { t: hit.t, piece: hit };
  const planet = this.nearPlanet(o); if (planet.groundAt(o).alt < 160) { let t = 0; const p = new Vector3(); while (t < best.t) { p.copy(o).addScaledVector(d, t); const c = planet.groundAt(p).gap; if (c < 0.02) { best = { t, ground: true }; break; } t += Math.max(0.35, c * 0.55); } }
  if (planet.sea) for (const g of planet.giants()) if (g.pos.distanceToSquared(o) < (best.t + 60) ** 2 && !this.goneMap.has(g.id)) { const t = hitTrunk(g, o, d, best.t); if (t >= 0) best = { t, ground: true }; }
  const sph = (c, r, tag, obj) => { v.copy(c).sub(o); const a = v.dot(d); if (a < 0 || a - r > best.t) return; const q = v.lengthSq() - a * a; if (q < r * r) { const t = a - Math.sqrt(r * r - q); if (tag === 'player' && t < 0.3) return; if (t < best.t) best = { t: Math.max(0, t), [tag]: obj }; } };
  for (const b of this.robots.values()) { if (b.pos.distanceToSquared(o) > (max + 5) ** 2 || (by && b.owner === by.id)) continue; const T = D.BOTS[b.type], u = planet.upAt(b.pos, w); const n = Math.max(1, Math.round(T.tall / (T.r * 1.6))); for (let i = 0; i < n; i++) sph(v2.copy(b.pos).addScaledVector(u, T.r + i * T.r * 1.5), T.r * 1.12, 'bot', b); }
  for (const q of this.players.values()) if (q.online && q !== by && !q.down && q.pos.distanceToSquared(o) < (max + 5) ** 2) { const u = planet.upAt(q.pos, w); sph(v2.copy(q.pos).addScaledVector(u, 0.5), 0.42, 'player', q); sph(v2.copy(q.pos).addScaledVector(u, 1.25), 0.42, 'player', q); }
  return best;
};
