// Robots: raiders, sentries, traders and the players' own Scrap Bots. Also night raids and strikes.
import { Vector3 } from '../vendor/three.core.min.js';
import { BOTS, PIECES, ITEMS, LOOT, TRADES } from './data.js';
import { DAY, girth } from './planet.js';
import { pushSphere, rayStructs, r3 } from './structure.js';
import { give, total, roll } from './inv.js';
import { runProgram } from './program.js';

const a = new Vector3(), b2 = new Vector3(), c = new Vector3(), up = new Vector3(), dir = new Vector3(), dn = new Vector3(), was = new Vector3(), want = new Vector3();
export const NIGHT = [19.4, 5];
export const isNight = lt => lt >= NIGHT[0] || lt < NIGHT[1];
export const untilNight = lt => ((NIGHT[0] - lt + 24) % 24) / 24 * DAY;

export function pubRobot(b) {
  const o = { id: b.id, k: b.type, p: r3(b.pos, 100), f: r3(b.fwd, 100), hp: Math.round(b.hp / BOTS[b.type].hp * 100), pl: b.planet };
  if (b.owner) { o.o = b.owner; o.n = b.name; } if (b.act) o.a = b.act; return o;
}
export function spawnRobot(W, type, pos, x = {}) {
  const T = BOTS[type]; const b = { id: x.id ?? W.nextId++, type, pos: pos.clone(), fwd: new Vector3(1, 0, 0), hp: T.hp * (W.settings.hard && !T.friendly ? 1.3 : 1), planet: x.planet | 0, cool: 1, think: Math.random() * 0.5, stuck: 0, ...x, last: pos.clone() };
  b.pos = pos.clone(); if (type === 'scrapbot') { b.inv = x.inv || Array(12).fill(null); b.home = pos.clone(); b.editors = x.editors || []; b.prog = x.prog || []; }
  if (type === 'trader') { const ids = TRADES.map((_, i) => i).sort(() => Math.random() - 0.5); b.offers = ids.slice(0, 5); }
  W.robots.set(b.id, b); return b;
}
export function hurtRobot(W, b, n, by) {
  if (!W.robots.has(b.id)) return; b.hp -= n; b.mad = by && by.id ? by.id : b.mad;
  if (b.hp > 0) { W.nearTo(b.pos, { t: 'fx', k: 'spark', pos: r3(b.pos), id: b.id }, 120); return; }
  W.robots.delete(b.id); W.nearTo(b.pos, { t: 'fx', k: 'boom', id: b.id, pos: r3(b.pos), r: BOTS[b.type].r }, 260); W.all({ t: 'rx', id: b.id });
  const loot = roll(BOTS[b.type].loot); if (loot.length) W.drop(b.pos, null, 0, loot.map(([i, n2]) => ({ i, n: n2 })), 600);
  if (b.site) W.deadSentries[b.site] = W.t + 2400;
  if (b.owner) { const inv = b.inv.filter(Boolean); if (inv.length) W.drop(b.pos, null, 0, inv, 1800); const p = W.players.get(b.owner); if (p) W.toast(p, `${b.name} was destroyed`, 'bad'); }
}

const d2 = new Vector3(), way = new Vector3();
// Raiders gather outside the cave a base is in.
const gate = (W, s) => { const c = W.planets[s.planet].caveOf(s.pos); return c && !s.mobile ? c.front : s.pos; };
// Head for a place, through a cave if need be.
const toward = (W, b, to) => want.copy(W.planets[b.planet].route(b.pos, to, way) || to).sub(b.pos);
// A spot on dry ground `dist` metres from pos, or null.
export function landNear(W, planet, pos, dist, spread = 0, tries = 24) {
  const at = planet.groundAt(pos), cv = at.cave; if (cv) { // inside a cave: somewhere close by on its floor
    const o = cv.local(planet.upAt(pos, d2), {}); for (let i = 0; i < tries; i++) { const q = Math.random() * 6.283, r = Math.min(5, dist + Math.random() * spread), x = o.x + Math.cos(q) * r, z = o.z + Math.sin(q) * r, s = cv.shape(x, z); if (x > cv.tm && s.u < 0.75 && s.roof - s.floor > 2) return cv.point(x, z, s.floor + 0.1); } return pos.clone();
  }
  const u = planet.upAt(pos, new Vector3()), t = new Vector3(u.y, u.z, u.x).cross(u).normalize(), s = new Vector3().copy(u).cross(t), d = new Vector3();
  for (let i = 0; i < tries; i++) {
    const ang = Math.random() * 6.283, r = dist + Math.random() * spread; d.copy(u).addScaledVector(t, Math.cos(ang) * r / planet.R).addScaledVector(s, Math.sin(ang) * r / planet.R).normalize();
    if (planet.sea && planet.hDir(d) < 0.6) continue; return planet.pointOn(d, 0.1, new Vector3());
  }
  return null;
}

// Move over the ground. Returns the piece in the way, if any.
function walk(W, b, dirv, speed, dt, near) {
  const T = BOTS[b.type], planet = W.planets[b.planet]; planet.upAt(b.pos, up); was.copy(b.pos);
  dirv.addScaledVector(up, -dirv.dot(up)); let block = null;
  if (dirv.lengthSq() > 1e-6) { dirv.normalize(); b.fwd.lerp(dirv, Math.min(1, dt * 8)); b.fwd.addScaledVector(up, -b.fwd.dot(up)); if (b.fwd.lengthSq() < 1e-4) b.fwd.copy(dirv); b.fwd.normalize(); b.pos.addScaledVector(dirv, speed * dt); }
  const mid = T.fly ? 0 : Math.max(T.r, T.tall * 0.4);
  if (near.length) {
    const hit = []; c.copy(b.pos).addScaledVector(up, mid + 0.15); a.copy(c);
    if (pushSphere(near, c, T.r, { hit })) { b.pos.add(c).sub(a); for (const h of hit) if (Math.abs(h.n.dot(up)) < 0.6 && h.part !== 'ladder') block = h; }
  }
  if (planet.sea) for (const g of planet.giants()) if (g.pos.distanceToSquared(b.pos) < 64 && !W.goneMap.has(g.id)) { a.copy(b.pos).sub(g.pos); const al = a.dot(g.dir), r = girth(g, al) + T.r; if (al > 60) continue; a.addScaledVector(g.dir, -al); const d = a.length(); if (d < r && d > 1e-3) { a.multiplyScalar(1 / d); b.pos.addScaledVector(a, r - d); c.set(g.dir.y * a.z - g.dir.z * a.y, g.dir.z * a.x - g.dir.x * a.z, g.dir.x * a.y - g.dir.y * a.x); b.pos.addScaledVector(c, (c.dot(dirv) < 0 ? -1 : 1) * speed * dt * 0.7); } } // around a giant trunk
  planet.keepIn(b.pos, T.fly ? 0.5 : Math.min(2.1, T.tall));
  planet.upAt(b.pos, up); const g = planet.groundAt(b.pos); let floor = g.alt - g.ground, lift = 0;
  if (planet.sea && g.ground < 0) floor = g.alt - 0.05;
  if (near.length && !T.fly) { dn.copy(up).negate(); a.copy(b.pos).addScaledVector(up, 1.1); const h = rayStructs(near, a, dn, 6, null, q => PIECES[q.p.t].slot === 'floor' || PIECES[q.p.t].slot === 'stairs'); if (h) floor = Math.min(floor, h.t - 1.1); }
  if (T.fly) lift = T.fly + (b.rise || 0) + Math.sin(W.t * 1.7 + b.id) * 0.5; if (g.cave && T.fly) lift = Math.min(lift, Math.max(0.6, g.roof - g.ground - 0.8));
  const dy = lift - floor; b.pos.addScaledVector(up, T.fly ? Math.max(-6 * dt, Math.min(6 * dt, dy * Math.min(1, dt * 3))) : dy > 0 ? dy : Math.max(dy, -12 * dt));
  b.moved = b.pos.distanceTo(was) / dt; return block;
}
function sees(W, b, target, near, tallSelf, tallT) {
  const planet = W.planets[b.planet]; planet.upAt(b.pos, up); a.copy(b.pos).addScaledVector(up, tallSelf); b2.copy(target).addScaledVector(up, tallT); dir.copy(b2).sub(a); const d = dir.length(); dir.multiplyScalar(1 / (d || 1));
  if (near.length) { const h = rayStructs(near, a, dir, d - 0.4); if (h) return h; }
  const fine = planet.nearCave(a) || planet.nearCave(b2), e = fine ? 0.8 : 3; for (let t = e; t < d - (fine ? 0.6 : 2); t += e) if (planet.groundAt(c.copy(a).addScaledVector(dir, t)).gap < 0) return { t };
  return null;
}
const nearStructs = (W, pos, r) => { const o = []; for (const s of W.structs.values()) if (s.pos.distanceToSquared(pos) < (s.radius + r) ** 2) o.push(s); return o; };

export function tickRobots(W, dt) {
  const list = [...W.robots.values()];
  for (const b of list) {
    if (!W.robots.has(b.id)) continue; b.cool -= dt; b.think -= dt; b.act = 0;
    if (b.type === 'scrapbot') { scrapbot(W, b, dt); continue; }
    if (b.type === 'trader') { trader(W, b, dt); continue; }
    hostile(W, b, dt, list);
  }
  turrets(W, dt);
}

function hostile(W, b, dt, list) {
  const T = BOTS[b.type], near = nearStructs(W, b.pos, 30);
  if (b.think <= 0) { b.think = 0.4 + Math.random() * 0.3; pickTarget(W, b, T, near); }
  const tg = b.target; let tpos = null, player = null, bot = null;
  if (tg) {
    if (tg.pl) { player = W.players.get(tg.pl); if (!player || !player.online || player.down || player.planet !== b.planet) b.target = player = null; else tpos = player.pos; }
    else if (tg.bot) { bot = W.robots.get(tg.bot); if (!bot) b.target = null; else tpos = bot.pos; }
    else if (tg.pc) { const s = W.structs.get(tg.pc[0]), p = s && s.pieces.get(tg.pc[1]); if (!p) b.target = null; else { tpos = s.piecePos(p, new Vector3(), 0.3); b.tp = [s, p]; } }
  }
  if (T.fly) { const s = !tpos && b.raid != null && W.structs.get(b.raid), at = tpos || (s && s.planet === b.planet ? s.pos : null); b.rise = at ? Math.max(0, Math.min(70, W.planets[b.planet].groundAt(at).clear + 1.5 - T.fly)) : 0; } // up to a treehouse
  if (!tpos) { b.wind = false; // head for the raid's garden, wherever it is now
    const s = b.raid != null && W.structs.get(b.raid); if (T.still) { return; }
    want.set(0, 0, 0); if (s && s.planet === b.planet) toward(W, b, s.pos); else want.copy(b.fwd).applyAxisAngle(W.planets[b.planet].upAt(b.pos, up), (Math.random() - 0.5) * 0.4);
    const bl = walk(W, b, want, T.sp * (s ? 1 : 0.35), dt, near); if (bl && b.cool <= 0) smash(W, b, T, bl.s, bl.p); return;
  }
  const dist = tpos.distanceTo(b.pos), hitR = T.reach + (tg && tg.pc ? 0.9 : 0);
  const pl_ = W.planets[b.planet], apart = pl_.caveOf(tpos) !== pl_.caveOf(b.pos); const wv = (T.still ? want : toward(W, b, tpos)).clone(); want.copy(tpos).sub(b.pos);
  let go = 1, blockSee = null;
  if (T.ranged) { if (dist < T.reach) { blockSee = sees(W, b, tpos, near, T.fly ? 0.2 : T.tall * 0.8, tg.pc ? 0.4 : 1); const mine = blockSee && blockSee.p && tg.pc && blockSee.p.id === tg.pc[1]; if (!blockSee || mine) { blockSee = null; go = dist < T.reach * 0.35 ? -0.6 : 0; } } }
  else if (dist < hitR && !apart || b.wind) go = 0; // planted while winding up, so the blow can be dodged
  // Keep apart from each other
  for (const o of list) if (o !== b && o.planet === b.planet) { a.copy(b.pos).sub(o.pos); const d = a.length(); if (d < 1.6 && d > 0.01) wv.addScaledVector(a, (1.6 - d) * 2.5 * dist / d / 3); }
  if (T.still) { b.fwd.copy(want).addScaledVector(W.planets[b.planet].upAt(b.pos, up), -want.dot(up)).normalize(); }
  else if (go) { if (go < 0) wv.negate(); const bl = walk(W, b, wv, T.sp * Math.abs(go), dt, near); if (b.moved < T.sp * 0.3) b.stuck += dt; else b.stuck = Math.max(0, b.stuck - dt * 2); if (bl && b.stuck > 0.4 && b.cool <= 0) { smash(W, b, T, bl.s, bl.p); return; } b.act = 1; }
  else { walk(W, b, c.set(0, 0, 0), 0, dt, near); b.fwd.copy(want).addScaledVector(up, -want.dot(up)).normalize(); }
  if (b.cool > 0) return;
  if (T.ranged) {
    if (dist > T.reach) return;
    if (blockSee) { if (blockSee.s && b.stuck > 1.2 && blockSee.t < 6) smash(W, b, T, blockSee.s, blockSee.p); return; }
    b.cool = T.rate * (0.85 + Math.random() * 0.3); b.act = 2; let hit = Math.random() < 0.86 - dist / T.reach * 0.35;
    if (player && player.seat) hit = hit && Math.random() < 0.6;
    W.planets[b.planet].upAt(b.pos, up); a.copy(b.pos).addScaledVector(up, T.fly ? 0 : T.tall * 0.75).addScaledVector(b.fwd, T.r); b2.copy(tpos).addScaledVector(up, tg.pc ? 0.3 : 1); if (!hit) b2.add(c.randomDirection().multiplyScalar(1.4));
    W.nearTo(b.pos, { t: 'fx', k: 'zap', o: r3(a), e: r3(b2), id: b.id }, 200); if (hit) harm(W, b, T, player, bot);
  } else if (b.wind) { b.wind = false; b.cool = Math.max(0.2, T.rate - T.wind); b.act = 2; W.nearTo(b.pos, { t: 'fx', k: 'slam', pos: r3(b.pos), id: b.id }, 80); if (dist < hitR + 0.25 && !apart) harm(W, b, T, player, bot); }
  else if (dist < hitR && !apart) { b.wind = true; b.cool = T.wind; W.nearTo(b.pos, { t: 'fx', k: 'wind', id: b.id, d: T.wind + 0.12 }, 80); }
}
function harm(W, b, T, player, bot) {
  const k = W.settings.hard ? 1.35 : 1;
  if (player) W.hurt(player, T.dmg * k, b); else if (bot) hurtRobot(W, bot, T.dmg * k, b); else if (b.tp) W.damagePiece(b.tp[0], b.tp[1], T.bdmg * k);
}
function smash(W, b, T, s, p) { b.cool = T.rate; b.act = 2; b.stuck = 0.3; W.nearTo(b.pos, { t: 'fx', k: 'slam', pos: r3(s.piecePos(p, a, 0.8)), id: b.id }, 90); W.damagePiece(s, p, T.bdmg * (W.settings.hard ? 1.35 : 1)); }

function pickTarget(W, b, T, near) {
  let best = null, bd = 1e9; const see = T.see * (b.raid != null && !T.still ? 0.55 : 1);
  for (const p of W.players.values()) { if (!p.online || p.down || p.planet !== b.planet || p.immune > W.t) continue; let d = p.pos.distanceTo(b.pos); if (b.mad === p.id) d *= 0.4; if (d < see && d < bd) { bd = d; best = { pl: p.id }; } }
  for (const o of W.robots.values()) if (o.owner && o.planet === b.planet) { const d = o.pos.distanceTo(b.pos) * 1.4; if (d < see && d < bd) { bd = d; best = { bot: o.id }; } }
  if (b.raid != null) {
    const s = W.structs.get(b.raid); if (s && s.planet === b.planet) {
      const plants = s.of('planter').filter(q => q.pl && q.pl.some(Boolean)); const pool = b.type !== 'drone' && plants.length ? plants : [...s.pieces.values()].filter(q => PIECES[q.t].slot !== 'under');
      for (const q of pool) { const d = s.piecePos(q, a).distanceTo(b.pos) + 6; if (d < bd && d < 60) { bd = d; best = { pc: [s.id, q.id] }; } }
      const tur = s.of('turret'); for (const q of tur) { const d = s.piecePos(q, a).distanceTo(b.pos); if (d < bd && d < 14) { bd = d; best = { pc: [s.id, q.id] }; } }
    }
  }
  b.target = best;
}

function turrets(W, dt) {
  for (const s of W.structs.values()) for (const p of s.of('turret')) {
    p.cd = (p.cd || 0) - dt; if (p.cd > 0 || !p.pw || !p.en) continue; const slot = p.inv.find(x => x && x.i === 'round'); if (!slot) continue;
    s.piecePos(p, a, 1.05); const from = a.clone(); let best = null, bd = 24;
    for (const b of W.robots.values()) if (!BOTS[b.type].friendly) { const d = b.pos.distanceTo(from); if (d < bd) { W.planets[b.planet].upAt(b.pos, up); b2.copy(b.pos).addScaledVector(up, BOTS[b.type].tall * 0.5); dir.copy(b2).sub(from).normalize(); const h = rayStructs(nearStructs(W, from, 30), c.copy(from).addScaledVector(dir, 0.7), dir, d - 0.9); if (!h) { bd = d; best = b; } } }
    if (!best) { p.cd = 0.3; continue; } p.cd = 0.4; slot.n--; if (!slot.n) p.inv[p.inv.indexOf(slot)] = null;
    b2.copy(best.pos).addScaledVector(up, BOTS[best.type].tall * 0.5); W.nearTo(from, { t: 'fx', k: 'turret', s: s.id, p: p.id, o: r3(from), e: r3(b2) }, 200); if (Math.random() < 0.72) hurtRobot(W, best, 14, null);
  }
}

// ---------- Trader ----------
function trader(W, b, dt) {
  const near = nearStructs(W, b.pos, 8); let best = null, bd = 60;
  for (const p of W.online(b.planet)) { const d = p.pos.distanceTo(b.pos); if (d < bd) { bd = d; best = p; } }
  want.set(0, 0, 0); if (best && bd > 9) want.copy(best.pos).sub(b.pos); else if (best && bd < 6) { b.fwd.copy(best.pos).sub(b.pos).addScaledVector(W.planets[b.planet].upAt(b.pos, up), 0).normalize(); }
  else if (!best) want.copy(b.fwd).applyAxisAngle(W.planets[b.planet].upAt(b.pos, up), (Math.random() - 0.5) * 0.3);
  const bl = walk(W, b, want, BOTS.trader.sp, dt, near); if (bl) b.fwd.applyAxisAngle(up, 0.6); b.act = b.moved > 0.4 ? 1 : 0;
}

// ---------- Scrap Bots ----------
const KIND = { wood: ['tree', 'pick:stick'], stone: ['rock', 'pick:pebble'], fiber: ['pick:fern'], scrap: ['scrap'], food: ['bush'], ore: ['ore'], wreck: ['wreck'] };
function findJob(W, b, what) {
  const ks = KIND[what] || KIND.scrap; let best = null, bd = 60; const pl = W.planets[b.planet], cv = pl.caveOf(b.pos);
  pl.eachNear(b.pos, 44, it => { if ((it.cave || null) !== cv || !ks.includes(it.kind) && !ks.includes(`${it.kind}:${it.type}`) || it.type === 'giant' || W.goneMap.has(it.id) || (pl.sea && it.h < -0.8)) return; if (b.skip && b.skip[it.id] > W.t) return; const d = it.pos.distanceTo(b.pos); if (d < bd) { for (const o of W.robots.values()) if (o !== b && o.job === it.id) return; bd = d; best = it; } });
  return best;
}
function goTo(W, b, pos, stop, dt, near) {
  const d = pos.distanceTo(b.pos); if (d <= stop) { walk(W, b, want.set(0, 0, 0), 0, dt, near); return true; }
  toward(W, b, pos); if (b.dodge > 0) { b.dodge -= dt; want.applyAxisAngle(W.planets[b.planet].upAt(b.pos, up), b.dodgeDir * 1.2); }
  walk(W, b, want, BOTS.scrapbot.sp * (d > 14 ? 1.25 : 1), dt, near); b.act = 1;
  if (b.moved < 1.4) { b.stuck += dt; if (b.stuck > 0.5 && !(b.dodge > 0)) { b.dodge = 0.9; b.dodgeDir = Math.random() < 0.5 ? 1 : -1; } } else b.stuck = Math.max(0, b.stuck - dt * 0.5);
  return false;
}
function scrapbot(W, b, dt) {
  const near = nearStructs(W, b.pos, 6), own = W.players.get(b.owner), here = own && own.online && own.planet === b.planet;
  // Defending comes first: with or without a program.
  if (b.think <= 0) { b.think = 0.35; let bd = BOTS.scrapbot.see, best = null; for (const o of W.robots.values()) if (!BOTS[o.type].friendly && o.planet === b.planet) { const d = o.pos.distanceTo(b.pos); if (d < bd) { bd = d; best = o; } } b.foe = best ? best.id : null; if (b.hp < BOTS.scrapbot.hp) b.hp = Math.min(BOTS.scrapbot.hp, b.hp + 0.25); }
  const foe = b.foe && W.robots.get(b.foe);
  if (foe) {
    const d = foe.pos.distanceTo(b.pos), tooFar = here && own.pos.distanceTo(b.pos) > 38;
    if (d < 24 && !tooFar) {
      const block = d < BOTS.scrapbot.reach ? sees(W, b, foe.pos, near, 0.9, BOTS[foe.type].fly ? 0 : 0.5) : true;
      if (block) goTo(W, b, foe.pos, 3, dt, near); else { walk(W, b, want.set(0, 0, 0), 0, dt, near); W.planets[b.planet].upAt(b.pos, up); b.fwd.copy(foe.pos).sub(b.pos); b.fwd.addScaledVector(up, -b.fwd.dot(up)).normalize(); if (b.cool <= 0) { b.cool = BOTS.scrapbot.rate; b.act = 2; W.nearTo(b.pos, { t: 'fx', k: 'zap', o: r3(a.copy(b.pos).addScaledVector(up, 0.95)), e: r3(b2.copy(foe.pos).addScaledVector(up, 0.4)), id: b.id, good: 1 }, 160); hurtRobot(W, foe, BOTS.scrapbot.dmg, b); } }
      return;
    }
  }
  if (b.on && b.prog && b.prog.length) {
    b.run = b.run || { path: [], t: 0, time: 0 }; const cur = runProgram(b.prog, b.run, botCtx(W, b, near, own, here), dt); if (cur) { b.now = cur.b; return; } if (b.run.done) { b.on = false; b.run = null; }
  }
  b.job = null; follow(W, b, own, here, dt, near);
}
function follow(W, b, own, here, dt, near) {
  if (!own || !own.online) { walk(W, b, want.set(0, 0, 0), 0, dt, near); return; }
  const d = here ? own.pos.distanceTo(b.pos) : 1e9;
  if ((d > 55 || b.stuck > 6) && W.planets[own.planet].groundAt(own.pos).clear < 4 && !own.under) { const p = landNear(W, W.planets[own.planet], own.pos, 3, 2); if (p) { b.pos.copy(p); b.planet = own.planet; b.stuck = 0; W.nearTo(p, { t: 'fx', k: 'spark', pos: r3(p) }, 60); } return; }
  if (here) goTo(W, b, own.pos, 3.6, dt, near);
}
export function nearestStorage(W, planet, pos, max = 80, forItem) {
  let best = null, bd = max; for (const s of W.structs.values()) { if (s.planet !== planet || s.pos.distanceTo(pos) > s.radius + max) continue; for (const q of s.of('storage')) { const d = s.piecePos(q, a).distanceTo(pos); if (d < bd && (!forItem || q.inv.some(x => !x || x.i === forItem))) { bd = d; best = [s, q, a.clone()]; } } } return best;
}
function botCtx(W, b, near, own, here) {
  const gather = (what, dt) => {
    let it = b.job && W.findItem(b.job); if (!it || b.what !== what) { it = findJob(W, b, what); b.job = it ? it.id : null; b.what = what; b.stuck = 0; b.jobT = 0; } if (!it) return false;
    b.jobT = (b.jobT || 0) + dt; if (b.stuck > 4 || b.jobT > 45) { b.skip = b.skip || {}; b.skip[it.id] = W.t + 240; b.job = null; b.stuck = 0; return true; }
    if (goTo(W, b, it.pos, 1.5 + (it.r || 0) * it.scale, dt, near)) { b.act = 3; if (b.cool <= 0) { b.cool = 0.8; const l = LOOT[`${it.kind}:${it.type}`]; let got; if (l) { got = roll(l); W.takeItem(it); b.job = null; } else got = W.chop(it, 1.2); if (!got) { b.skip = b.skip || {}; b.skip[it.id] = W.t + 9999; b.job = null; } else for (const [i, n] of got) { const left = give(b.inv, i, n); if (left) W.drop(b.pos, i, left); } } }
    return true;
  };
  return {
    sense: k => k === 'time' ? W.planets[b.planet].localTime(b.pos, W.t) : k === 'health' ? b.hp / BOTS.scrapbot.hp * 100 : k === 'carrying' ? total(b.inv) : k === 'owner' ? here ? own.pos.distanceTo(b.pos) : 9999 : k === 'enemy' ? nearestFoe(W, b.planet, b.pos) : k === 'stored' ? (x => x ? total(x[1].inv) : 0)(nearestStorage(W, b.planet, b.pos)) : k === 'timer' ? b.run.time : 0,
    act: (k, v, t, dt) => {
      switch (k) {
        case 'gather': if (total(b.inv) >= v[1] || full(b)) { b.job = null; return true; } if (!gather(v[0], dt)) { follow(W, b, own, here, dt, near); return t > 6; } return false;
        case 'priority': if (t >= v[3] || full(b)) { b.job = null; return true; } for (const w of v.slice(0, 3)) if (gather(w, dt)) return false; follow(W, b, own, here, dt, near); return t > 6;
        case 'deposit': { const st = nearestStorage(W, b.planet, b.pos, 200); if (!st) return true; if (!goTo(W, b, st[2], 3.2, dt, near) && b.stuck < 5) return t > 60; unload(b, st[1].inv); b.stuck = 0; return true; }
        case 'bring': if (!here) return true; if (!goTo(W, b, own.pos, 3.4, dt, near)) return t > 60; { const l = b.inv.filter(Boolean).map(s => [s.i, s.n]); b.inv.fill(null); if (l.length) W.award(own, l); return true; }
        case 'follow': follow(W, b, own, here, dt, near); return t >= v[0];
        case 'guard': if (!b.post || t === 0) b.post = b.pos.clone(); goTo(W, b, b.post, 1.5, dt, near); if (t >= v[0]) { b.post = null; return true; } return false;
      } return true;
    },
  };
}
const full = b => b.inv.every(s => s && s.n >= ITEMS[s.i].stack);
function unload(b, inv) { b.inv.forEach((s, i) => { if (!s) return; const left = give(inv, s.i, s.n); if (left) s.n = left; else b.inv[i] = null; }); }
export function nearestFoe(W, planet, pos) { let bd = 9999; for (const o of W.robots.values()) if (!BOTS[o.type].friendly && o.planet === planet) bd = Math.min(bd, o.pos.distanceTo(pos)); return bd; }

// ---------- Raids, strikes, sentries and visitors ----------
const plantsOf = s => s.of('planter').reduce((n, q) => n + (q.pl ? q.pl.filter(Boolean).length : 0), 0);
// The first nights are small. Raids then grow with the garden, the days and the players. test/raids.mjs shows how bases fare.
export function raidSize(plants, online, hard, days = 0) { const d = Math.min(20, days); return Math.max(2, Math.min(40, Math.round((1 + plants * (0.4 + d * 0.06) + online + d * 0.5) * Math.min(1, 0.65 + d * 0.18) * (hard ? 1.35 : 1)))); }

export function tickRaids(W, dt) {
  const online = W.online().length; if (!online) return;
  if (W.settings.raids) {
    for (const s of W.structs.values()) {
      const n = plantsOf(s), r = W.raids.get(s.id), lt = W.planets[s.planet].localTime(s.pos, W.t), left = untilNight(lt), night = isNight(lt);
      if (!r) { if (n && !night && left <= 600) { W.raids.set(s.id, { s: s.id, at: W.t + left, on: false, left: 0, n: 0, planet: s.planet }); W.all({ t: 'raid', r: W.pubRaid() }); W.all({ t: 'toast', m: `Robots are coming for the garden at nightfall, in about ${Math.max(1, Math.round(left / 60))} minutes`, k: 'bad' }); } continue; }
      if (!r.on) {
        if (!n) { W.raids.delete(s.id); W.all({ t: 'raid', r: W.pubRaid() }); W.all({ t: 'toast', m: 'No plants left. Tonight\'s raid is off' }); continue; }
        if (!night) r.at = W.t + left; // a moving garden changes its local nightfall
        else { r.on = true; r.n = r.left = r.todo = raidSize(n, online, W.settings.hard, W.t / DAY); r.next = 0; W.all({ t: 'raid', r: W.pubRaid() }); W.all({ t: 'toast', m: 'The night raid has begun', k: 'bad' }); }
      } else {
        r.next -= dt;
        if (!n || (!night && W.t > r.at + 60)) { endRaid(W, r, n ? 'Sunrise. The raiders shut down' : 'The garden is gone. The raiders withdraw'); continue; }
        if (r.todo > 0 && r.next <= 0) { r.next = 20; let wave = Math.min(r.todo, Math.max(2, Math.ceil(r.n / 3)), 55 - W.robots.size); const side = () => landNear(W, W.planets[s.planet], gate(W, s), 46 + s.radius, 14, 60), sides = wave > 3 ? [side(), side()] : [side()]; while (wave-- > 0) { const from = sides[wave % sides.length]; const at = from && landNear(W, W.planets[s.planet], from, 1, 5, 6); const type = at && !highUp(W, s) ? pickType(n, W.t / DAY) : 'drone'; const pos = at || offshore(W, s); spawnRobot(W, type, pos, { raid: s.id, night: true, planet: s.planet }); r.todo--; } }
        const now = r.todo + [...W.robots.values()].filter(b => b.raid === s.id && b.night).length; if (now !== r.left) { r.left = now; W.all({ t: 'raid', r: W.pubRaid() }); } if (now === 0) endRaid(W, r, 'Raid beaten. The garden is safe tonight');
      }
    }
    for (const [id] of W.raids) if (!W.structs.has(id)) { W.raids.delete(id); W.all({ t: 'raid', r: W.pubRaid() }); }
    if (W.planted && W.t > W.nextStrike) strike(W, online);
  }
  W.guestAcc = (W.guestAcc || 0) + dt; if (W.guestAcc < 2.5) return; W.guestAcc = 0; visitors(W);
}
// Too high for anything that walks: only drones come.
const highUp = (W, s) => !s.mobile && W.planets[s.planet].groundAt(s.pos).clear > 5;
function offshore(W, s) { const pl = W.planets[s.planet], at = gate(W, s), u = pl.upAt(at, new Vector3()), t = new Vector3().randomDirection().cross(u).normalize(); return at.clone().addScaledVector(t, 45 + s.radius).addScaledVector(u, 5); }
function endRaid(W, r, msg) { r.on = false; for (const b of [...W.robots.values()]) if (b.raid === r.s && b.night) { W.robots.delete(b.id); W.nearTo(b.pos, { t: 'fx', k: 'spark', pos: r3(b.pos) }, 150); W.all({ t: 'rx', id: b.id }); } W.raids.delete(r.s); W.all({ t: 'raid', r: W.pubRaid() }); W.all({ t: 'toast', m: msg }); }
function pickType(plants, days) { const x = Math.random(), k = Math.min(1, days / 10); if (days > 2 && x < 0.08 + k * 0.1 + Math.min(0.06, plants * 0.004)) return 'brute'; if (x < 0.26 + k * 0.24) return 'gunner'; if (x < 0.4 + k * 0.26 && days > 0.9) return 'drone'; return 'crawler'; }
export function strike(W, online) {
  W.nextStrike = W.t + 900 + Math.random() * 1500; const pool = [...W.structs.values()].filter(s => s.pieces.size >= 3 && (s.tree || W.planets[s.planet].groundAt(s.pos).clear < 8) && !(W.raids.get(s.id) || {}).on); if (!pool.length) return null;
  const s = pool[Math.floor(Math.random() * pool.length)], n = 2 + Math.floor(Math.random() * 2) + Math.floor(online / 4); const pl = W.planets[s.planet], from = landNear(W, pl, gate(W, s), 40 + s.radius, 12, 40);
  for (let i = 0; i < n; i++) { const at = from && landNear(W, pl, from, 1, 4, 6); spawnRobot(W, at && !highUp(W, s) ? (Math.random() < 0.7 ? 'crawler' : 'gunner') : 'drone', at || offshore(W, s), { raid: s.id, until: W.t + 420, planet: s.planet }); }
  W.all({ t: 'toast', m: `Robots are striking ${!W.multi ? 'your' : s.by ? `${s.by}'s` : 'a'} ${s.kind === 'base' ? 'building' : s.kind}`, k: 'bad' }); return s;
}
function visitors(W) {
  for (const b of [...W.robots.values()]) {
    if (b.owner) continue; let d = 1e9; for (const p of W.online(b.planet)) d = Math.min(d, p.pos.distanceTo(b.pos));
    if ((b.until && b.until < W.t) || (b.raid == null && d > 190) || (b.raid != null && !W.structs.has(b.raid) && d > 60)) { W.robots.delete(b.id); W.all({ t: 'rx', id: b.id }); }
  }
  const mine = [...W.robots.values()]; const start = W.planets[0].pointOn(W.start, 0, new Vector3());
  for (const p of W.online()) {
    const pl = W.planets[p.planet]; if (pl.groundAt(p.pos).clear > 60) continue;
    if (mine.length < 80) pl.eachNear(p.pos, 95, it => { if (it.kind !== 'wreck' || !it.sentry || W.goneMap.has(it.id) || (W.deadSentries[it.id] || 0) > W.t || mine.some(b => b.site === it.id) || p.pos.distanceTo(it.pos) < 30) return; if (p.planet === 0 && it.pos.distanceTo(start) < 70) return; for (const s of W.structs.values()) if (s.pos.distanceTo(it.pos) < s.radius + 28) return; const at = landNear(W, pl, it.pos, 2.6 * it.scale, 0.5); if (at) mine.push(spawnRobot(W, 'sentry', at, { site: it.id, planet: p.planet })); });
    // Some caves have a sentry at the far end.
    if (mine.length < 80) for (const c of pl.caves()) { if (!c.guard || c.guard.distanceToSquared(p.pos) > 4900 || c.guard.distanceToSquared(p.pos) < 200) continue; const id = `${c.id}/g`; if ((W.deadSentries[id] || 0) > W.t || mine.some(b => b.site === id) || [...W.structs.values()].some(s => s.pos.distanceTo(c.guard) < s.radius + 14)) continue; mine.push(spawnRobot(W, 'sentry', c.guard.clone(), { site: id, planet: p.planet })); }
    if (p.planet === 0 && Math.random() < 0.02 && !mine.some(b => b.type === 'trader' && b.pos.distanceTo(p.pos) < 260)) { const at = landNear(W, pl, p.pos, 50, 25); if (at) { mine.push(spawnRobot(W, 'trader', at, { planet: 0 })); W.toast(p, 'A trading robot is nearby'); } }
    if (p.planet === 1 && Math.random() < 0.03 && mine.filter(b => b.roam).length < 4) { const at = landNear(W, pl, p.pos, 60, 20); if (at) mine.push(spawnRobot(W, Math.random() < 0.5 ? 'crawler' : 'gunner', at, { planet: 1, roam: true })); }
  }
}
