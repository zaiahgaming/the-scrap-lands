// Plays the whole game with nobody at the keys: from a backpack and a hammer to the second planet and home again.
// It uses only what a player can ask for, walks at a player's speed, sees 45 m, and spends time in menus.
// node test/journey.mjs [seed] [size] [hard]     Prints when each step was reached, and what took longest to find.
import { game, player, place, clearGround } from './unit/helpers.js';
import { RECIPES, COOK, LOOT, CHOP, TECH, PIECES, BOTS, pieceCost, SUIT_AIR } from '../shared/data.js';
import { count, canPay } from '../shared/inv.js'; import { rooms } from '../shared/structure.js'; import { rocketPower } from '../shared/vehicle.js'; import { Vector3 } from '../vendor/three.core.min.js';

const [seed = 'harrow', size = 'small', hard] = process.argv.slice(2), LIMIT = 12 * 3600, SEE = 45;
const W = game({ settings: { seed, size, hard: !!hard } }), a = player(W), P = a.p, t0 = W.t, V = () => new Vector3(), v = V(), w = V(), u = V(); let base = null;
const now = () => W.t - t0, clock = (t = now()) => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`, log = [], spent = {}, sought = {}; let lost = false, doing = 'start', deaths = 0, walked = 0;
const say = m => { log.push([now(), m]); if (!process.send) console.log(clock(), m); };
class Stuck extends Error {}
const wait = sec => { for (let t = 0; t < sec; t += 0.1) W.tick(0.1); spent[doing] = (spent[doing] || 0) + sec; if (P.down) { deaths++; const by = [...W.robots.values()].filter(b => !BOTS[b.type].friendly && b.pos.distanceTo(P.pos) < 50).map(b => b.type); say(`went down (${P.down.why}${by.length ? `, near ${by.join(' and ')}` : ''})`); a.do({ t: 'giveup' }); if (P.planet === 0 && base) lost = true; } if (now() > LIMIT) throw new Stuck(`still ${doing} after ${clock(LIMIT)} hours`); };
const pl = () => W.planets[P.planet], has = i => count(P.inv, i), slot = i => P.inv.findIndex(s => s && s.i === i);
const must = (r, m) => { const e = r && (r.err || (typeof r === 'string' ? r : null)); if (e) throw new Stuck(`${m}: ${e}`); return r; };
// Put something in the hand: the hotbar is the first eight slots.
const hold = i => { let k = slot(i); if (k < 0) return -1; if (k > 7) { let j = P.inv.findIndex((s, n) => n < 8 && (!s || !['hammer', 'hatchet', 'pickaxe', 'shovel'].includes(s.i))); a.do({ t: 'mv', a: 'me', b: 'me', i: k, j }); k = j; wait(1); } P.hot = k; return k; };
// Walk there over the ground. Real paths bend around things, so it covers a fifth more than the straight line.
function go(to, near = 2.5) {
  const down = deaths; for (let i = 0; i < 1500; i++) { if (deaths > down) throw new Stuck('went down on the way'); const d = P.pos.distanceTo(to); if (d < near) return; const swim = pl().sea && pl().hDir(v.copy(P.pos).sub(pl().center).normalize()) < -1, step = Math.min(swim ? 2.2 : 3, Math.max(0.3, d - near + 0.2)); v.copy(to).sub(P.pos); u.copy(P.pos).sub(pl().center).normalize(); v.addScaledVector(u, -v.dot(u)).normalize(); for (const b of W.robots.values()) { const k = BOTS[b.type]; if (i > 200 || k.friendly || b.planet !== undefined && b.planet !== P.planet) continue; const r = b.pos.distanceTo(P.pos); if (r < k.see + 6) { w.copy(P.pos).sub(b.pos); w.addScaledVector(u, -w.dot(u)).normalize(); v.addScaledVector(w, r < k.see ? 1.6 : 0.8); w.cross(u); v.addScaledVector(w, 0.4).normalize(); } } w.copy(P.pos).addScaledVector(v, step).sub(pl().center).normalize(); pl().pointOn(w, 0, w); if (pl().sea && pl().groundAt(w).alt < 0) w.copy(u.copy(w).sub(pl().center).normalize()).multiplyScalar(pl().R - 0.5).add(pl().center); P.pos.copy(w); walked += step; wait(step * 1.2 / (swim ? 4.4 : 5.8)); }
  throw new Stuck('cannot get there');
}

// ---- What is still missing, all the way down to things lying on the ground ----
const avg = l => l.map(([i, lo, hi, p = 1]) => [i, (lo + hi) / 2 * p]);
const made = {}; for (const [k, r] of RECIPES.entries()) made[r.out] ??= { r: k, ...r }; for (const [i, x] of Object.entries(COOK.smelt)) if (x && x[0] !== 'coal') made[x[0]] ??= { smelt: i, n: 1, cost: { [i]: x[2] || 1 } };
made.metal = { smelt: 'scrap', n: 1, cost: { scrap: 2 } }; made.glass = { smelt: 'sand', n: 1, cost: { sand: 1 } }; made.coal = { smelt: 'wood', n: 1, cost: { wood: 1 } }; made.biofuel = { press: true, n: 1, cost: { wood: 7 } }; delete made.hammer;
function missing(need) {
  const inv = {}, raw = {}, any = {}; for (const s of P.inv) if (s) inv[s.i] = (inv[s.i] || 0) + s.n;
  const req = (i, n) => { const h = Math.min(inv[i] || 0, n); inv[i] = (inv[i] || 0) - h; n -= h; if (n <= 0) return; any[i] = (any[i] || 0) + n; const m = made[i]; if (m && !(i === 'alloy' && P.planet)) { const k = Math.ceil(n / m.n); for (const j in m.cost) req(j, m.cost[j] * k); } else raw[i] = (raw[i] || 0) + n; };
  for (const i in need) req(i, need[i]); return { raw, any };
}
const worth = { rubber: 5, circuit: 9, panel: 4, gear: 3, spring: 2, wire: 1.4, scrap: 1, glass: 2, sand: 1.5, fiber: 1.2, wood: 0.8, stone: 0.8, biofuel: 5, cloth: 4, coal: 1, titan: 2, crystal: 6, ice: 1, bottle: 3 };
const lootOf = it => { const l = LOOT[`${it.kind}:${it.type}`]; if (l) return [avg(l), 0.7]; const c = CHOP[it.kind === 'ore' ? `ore:${it.type}` : it.kind]; if (!c || it.type === 'giant') return null; const tool = it.kind === 'tree' ? 'hatchet' : 'pickaxe', pow = has('cutter') ? 3 : has(tool) ? 1.5 : 0; if (!pow) return null; const hits = Math.ceil(it.hp * (0.7 + it.scale * 0.5) / pow); return [[...avg(c.each).map(([i, n]) => [i, n * hits]), ...avg(c.end)], hits * 0.75 + 1, has('cutter') ? 'cutter' : tool]; };
function take(it) {
  go(it.pos, 2.6 + (it.r || 0) * it.scale); const l = LOOT[`${it.kind}:${it.type}`]; if (l) { must(a.do({ t: 'pick', id: it.id }), 'pick up'); wait(0.7); return; }
  const h = hold(lootOf(it)[2]); for (let k = 0; k < 60 && !W.goneMap.has(it.id); k++) { const e = a.do({ t: 'swing', h, id: it.id }); if (e && e !== 'Too soon') break; wait(0.7); }
}
let heading = null; const seenBad = new Set();
const guarded = pos => { for (const b of W.robots.values()) if (!BOTS[b.type].friendly && b.pos.distanceTo(pos) < BOTS[b.type].see + 2) return true; return false; };
function gather(need, label) {
  doing = label; for (let n = 0; ; n++) {
    look(); const { raw, any } = missing(need); if (!Object.keys(raw).length) return; if (P.inv.every(Boolean)) tidy(need); const t1 = now();
    let best = null, bs = 0.05; pl().eachNear(P.pos, SEE, it => { if (W.goneMap.has(it.id) || seenBad.has(it.id) || it.cave || pl().sea && it.h < -0.4) return; const d = it.pos.distanceTo(P.pos); if (d > SEE) return; const l = lootOf(it); if (!l) return; let g = 0; for (const [i, k] of l[0]) if (any[i] || raw[i]) g += Math.min(k, any[i] || raw[i]) * (worth[i] || 1); const s = g / (d / 4.8 + l[1]); if (s > bs && !guarded(it.pos)) { bs = s; best = it; } });
    if (best) { try { take(best); } catch (e) { if (e.message.startsWith('still')) throw e; seenBad.add(best.id); } if (!W.goneMap.has(best.id)) seenBad.add(best.id); }
    else if (raw.sand && has('shovel') && dig()) { /* dug some */ } else explore();
    for (const i in raw) sought[i] = (sought[i] || 0) + (now() - t1) / Object.keys(raw).length;
  }
}
function dig() { if (!pl().sandy(P.pos)) return false; const h = hold('shovel'); const side = V().set(1, 0, 0).cross(P.pos).normalize(); for (let k = 0; k < 4; k++) { a.do({ t: 'dig', h, at: P.pos.clone().addScaledVector(side, 1 + k * 0.5).toArray() }); wait(0.8); } P.pos.addScaledVector(side, 3); pl().pointOn(P.pos.clone().sub(pl().center).normalize(), 0, P.pos); return true; }
// Nothing useful in sight: keep going one way over land, and turn at the coast.
function explore() {
  u.copy(P.pos).sub(pl().center).normalize(); const x = V().set(u.y, u.z, u.x).cross(u).normalize(), z = V().copy(u).cross(x); let best = null, bs = -1e9;
  for (let i = 0; i < 12; i++) { const d = V().copy(x).multiplyScalar(Math.cos(i * 0.5236)).addScaledVector(z, Math.sin(i * 0.5236)), at = P.pos.clone().addScaledVector(d, 35).sub(pl().center).normalize(), h = pl().hDir(at); const s = (heading ? d.dot(heading) : Math.random()) - (pl().sea && h < 0.5 ? 1.6 : 0) - (guarded(pl().pointOn(at)) ? 3 : 0); if (s > bs) { bs = s; best = d; } }
  heading = best; go(pl().pointOn(P.pos.clone().addScaledVector(best, 30).sub(pl().center).normalize()), 3);
}
const tidy = need => { const keep = { ...need, ...missing(need).any, berries: 1, clean_water: 1, dirty_water: 1, bottle: 1, bandage: 1 }; for (let i = 0; i < P.inv.length; i++) { const s = P.inv[i]; if (s && !keep[s.i] && !['tool', 'gun', 'gear'].includes(kind(s.i)) && !(s.i === 'scrap' || s.i === 'wood')) { a.do({ t: 'drop', i }); return; } } };
const kind = i => ({ hammer: 'tool', hatchet: 'tool', pickaxe: 'tool', shovel: 'tool', linker: 'tool', cutter: 'tool', boltgun: 'gun', suit: 'gear', o2can: 'gear' })[i];

// ---- Staying alive ----
let looking = false, meals = 0;
function look() {
  if (looking || P.planet) return; looking = true; const was = doing;
  if (lost) { lost = false; doing = 'fetching what was dropped'; const d = [...W.drops.values()].filter(d => d.bag).at(-1); if (d) { try { go(d.pos, 3); a.do({ t: 'get', id: d.id }); wait(1); } catch (e) { if (e.message.startsWith('still')) throw e; lost = false; /* one try is enough */ } } doing = was; }
  try {
    for (let k = 0; k < 12 && P.food < 55 && ['berries', 'corn', 'tomato', 'potato'].some(has); k++) { a.do({ t: 'use', i: P.inv.findIndex(s => s && ['berries', 'corn', 'tomato', 'potato'].includes(s.i)) }); meals++; wait(1); }
    if (P.water < 50 && has('clean_water')) { a.do({ t: 'use', i: slot('clean_water') }); wait(1); }
    if (P.water < 35) { doing = 'finding water'; const s = shore(); if (s) { go(s, 1); for (let k = 0; k < 12 && P.water < 85; k++) { a.do({ t: 'fill' }); if (has('dirty_water')) a.do({ t: 'use', i: slot('dirty_water') }); wait(1); } } }
    if (P.food < 25) { doing = 'finding food'; for (let k = 0; k < 60 && P.food < 60; k++) { let b = null, bd = 1e9; pl().eachNear(P.pos, SEE, it => { const d = it.pos.distanceTo(P.pos); if (it.kind === 'bush' && !W.goneMap.has(it.id) && d < bd && !guarded(it.pos)) { b = it; bd = d; } }); if (b) take(b); else explore(); for (let j = 0; j < 9 && P.food < 80; j++) { const i = P.inv.findIndex(s => s && ['berries', 'corn', 'tomato', 'potato'].includes(s.i)); if (i < 0) break; a.do({ t: 'use', i }); wait(1); } } }
  } finally { looking = false; doing = was; }
}
function shore() { for (let r = 10; r < 900; r += 14) for (let i = 0; i < 16; i++) { u.copy(P.pos).normalize(); const x = V().set(u.y, u.z, u.x).cross(u).normalize(), z = V().copy(u).cross(x), at = P.pos.clone().addScaledVector(x, Math.cos(i * 0.393) * r).addScaledVector(z, Math.sin(i * 0.393) * r).normalize(), h = pl().hDir(at); if (h < 1 && h > -1) return pl().pointOn(at); } return null; }

// ---- Making things ----
const spot = {}; let ring = 0;
// Machines stand in a circle round the middle of the camp.
const put = t => again(put1)(t), tech = k => again(tech1)(k);
function put1(t) { gather(pieceCost(t), `gathering for ${PIECES[t].n}`); if (Object.keys(missing(pieceCost(t)).any).length) make(pieceCost(t)); go(base, 1); for (let k = 0; k < 40; k++) { const ang = ring++ * 0.7, u0 = pl().upAt(base, V()), x = V().set(u0.y, u0.z, u0.x).cross(u0).normalize(), z = V().copy(u0).cross(x); hold('hammer'); const r = place(W, a, t, { pos: base.clone().addScaledVector(x, Math.cos(ang) * (3.4 + k * 0.05)).addScaledVector(z, Math.sin(ang) * (3.4 + k * 0.05)) }); if (!r.err) { spot[t] = r; say(`built ${PIECES[t].n}`); wait(5); return r; } if (k === 39) throw new Stuck(`${PIECES[t].n}: ${r.err}`); } }
const open = g => { go(g.s.piecePos(g.p, V()), 4); must(a.do({ t: 'act', s: g.s.id, p: g.p.id }), 'open'); wait(1); }, putIn = (i, k) => { while (k > 0 && has(i)) { const s = P.inv[slot(i)], n = Math.min(k, s.n), b = has(i); const e = a.do({ t: 'mv', a: 'me', b: 'pc', i: slot(i), k: n }); if (e || has(i) === b) return e || 'full'; k -= n; } }, takeOut = (g, i) => { g.p.inv.forEach((s, k) => { if (s && (!i || s.i === i)) a.do({ t: 'mv', a: 'pc', b: 'me', i: k }); }); };
function make(need) { // turn raw things into what is needed, deepest first
  for (let round = 0; round < 40; round++) {
    const { any } = missing(need), l = Object.keys(any).filter(i => made[i] && canPay(P.inv, made[i].cost)); if (!Object.keys(any).length) return; if (!l.length) { gather(need, doing); continue; }
    const i = l.sort((p, q) => (made[q].smelt ? 1 : 0) - (made[p].smelt ? 1 : 0))[0], m = made[i]; let k = Math.min(20, Math.ceil(any[i] / m.n)); while (k > 1 && !canPay(P.inv, m.cost, k)) k--;
    if (m.press) press(any[i]); else if (m.smelt) smelt(m, Math.min(any[i], Math.floor(has(m.smelt) / m.cost[m.smelt]))); else { if (m.at === 'bench') go(spot.workbench.s.pos, 3); must(a.do({ t: 'craft', r: m.r, k }), `craft ${i}`); wait(2.5); }
  } throw new Stuck(`cannot make ${JSON.stringify(missing(need).any)}`);
}
function smelt(m, n) {
  const was = doing; doing = 'waiting for the furnace'; const g = spot.furnace, sec = COOK.smelt[m.smelt][1], out = COOK.smelt[m.smelt][0]; n = Math.min(n, 60); const fuel = Math.ceil(n * sec / 22) + 1; doing = was; if (out !== 'coal' && has('wood') < fuel) gather({ wood: fuel + (m.smelt === 'wood' ? n : 0), [m.smelt]: n * m.cost[m.smelt] }, doing); doing = 'waiting for the furnace';
  open(g); takeOut(g); if (!has(m.smelt)) { doing = was; return; } const e = putIn(m.smelt, n * m.cost[m.smelt] + (m.smelt === 'wood' ? fuel : 0)) || (m.smelt !== 'wood' && putIn('wood', fuel)); if (e) throw new Stuck(`furnace: ${e}`); const h = has(out); for (let t = 0; t < n * sec + 40; t += 5) { wait(5); if (count(g.p.inv, out) >= n) break; } open(g); takeOut(g); if (has(out) === h) throw new Stuck(`the furnace made no ${out}`); doing = was;
}
function press(n) {
  const was = doing; if (!spot.recycler) { put('generator'); put('recycler'); if (!has('linker')) { gather({ scrap: 3, wire: 3, spring: 1 }, 'gathering for a Link Tool'); make({ linker: 1 }); } if (!has('wire')) { gather({ wire: 2 }, was); make({ wire: 2 }); } go(base, 1); must(a.do({ t: 'link', k: 'power', a: [spot.generator.s.id, spot.generator.p.id], b: [spot.recycler.s.id, spot.recycler.p.id] }), 'wire'); wait(4); }
  const goal = has('biofuel') + n; gather({ wood: n * 9 + 12 }, 'gathering wood for biofuel'); doing = 'waiting for the press'; open(spot.generator); putIn('wood', 10 + n); open(spot.recycler); for (let k = 0; k < n * 9 + 60 && has('biofuel') < goal; k++) { if (!spot.generator.p.inv[0] && !(spot.generator.p.burn > 0)) { if (!has('wood')) gather({ wood: 20 }, was); open(spot.generator); putIn('wood', 15); open(spot.recycler); } putIn('wood', 60); wait(8); takeOut(spot.recycler, 'biofuel'); if (!has('wood') && !spot.recycler.p.inv.some(s => s && s.i === 'wood')) gather({ wood: 40 }, 'gathering wood for biofuel'); if (!P.panel || P.panel.p !== spot.recycler.p.id || P.pos.distanceTo(spot.recycler.s.pos) > 5) open(spot.recycler); } doing = was;
}
function tech1(k) { const c = TECH[k].cost; for (const n of TECH[k].need || []) if (!W.tech.have.includes(n)) tech(n); if (W.tech.have.includes(k)) return; gather(c, `gathering for ${TECH[k].n}`); make(c); open(spot.techstation); must(a.do({ t: 'give', k }), `tech ${k}`); wait(3); if (!W.tech.have.includes(k)) throw new Stuck(`${k} not unlocked`); say(`unlocked ${TECH[k].n}`); }
// Going down on the way home drops everything carried, so a job may have to be started again.
const again = f => (...x) => { for (let k = 0; ; k++) try { return f(...x); } catch (e) { if (k > 5 || !/went down/.test(e.message)) throw e; } };
const craft = i => { gather({ [i]: 1 }, `gathering for ${i}`); make({ [i]: 1 }); say(`made ${i}`); };

// ---- The whole way ----
let result = 'finished'; const fuel = [];
try {
  P.immune = 0; craft('hatchet'); craft('pickaxe'); { clearGround(W, a, 8); base = P.pos.clone(); } put('campfire'); put('workbench'); again(craft)('shovel'); put('furnace'); put('techstation');
  tech('metalwork'); tech('vehicles'); tech('lifesupport'); tech('rocketry'); again(craft)('suit'); a.do({ t: 'use', i: slot('suit') });
  // The rocket: one cell, metal walls, a door, a roof, an engine, a tank, air and a seat.
  const spec = [['rocketbase'], ['wall', 1, { x: 0, y: 0, z: 0, d: 0 }], ['wall', 1, { x: 1, y: 0, z: 0, d: 0 }], ['wall', 1, { x: 0, y: 0, z: 0, d: 1 }], ['door', 1, { x: 0, y: 0, z: 1, d: 1 }], ['nosecone', 0, { x: 0, y: 1, z: 0 }], ['gasengine', 0, { x: 0, y: 0, z: 0 }], ['fueltank', 0, { p: [0.7, 0, -0.7], r: 0, on: 'f:0,0,0' }], ['airtank', 0, { p: [-0.75, 0, -0.75], r: 0, on: 'f:0,0,0' }], ['seat', 0, { p: [0, 0, 0.1], r: 0, on: 'f:0,0,0' }]];
  let R = null; const part = {}; for (const [t, m = 0, at] of spec) { const c = pieceCost(t, m); for (let k = 0; k < 6; k++) try { gather(c, 'gathering for the rocket'); make(c); if (!R) { go(base, 1); clearGround(W, a, 9); } else go(R.pos, 5); break; } catch (e) { if (k === 5 || !/went down|Not enough|made no|open/.test(e.message)) throw e; } hold('hammer'); const r = must(place(W, a, t, R ? { s: R.id, m, at } : { m }), t); R = r.s; part[t] = r.p; wait(5); }
  if (rooms(R).leaks) throw new Stuck('the rocket leaks'); say('rocket built'); gather({ wood: 80 }, 'gathering wood for biofuel'); again(() => { make({ biofuel: 30, pickaxe: 1 }); go(R.pos, 5); })(); must(a.do({ t: 'act', s: R.id, p: part.fueltank.id }), 'fuel'); say('fuelled'); W.save();
  const fly = to => {
    doing = 'flying'; fuel.push(Math.round(part.fueltank.fl.fuel)); const door = part.door; if (door.st && door.st.on) a.do({ t: 'act', s: R.id, p: door.id }); must(a.do({ t: 'act', s: R.id, p: part.seat.id }), 'sit'); wait(1); R.auto = { to }; let t = 0; while (R.auto && t < 1200) { R.ctl = { driven: true }; wait(1); t++; } if (R.auto) throw new Stuck(`never arrived, fuel ${part.fueltank.fl.fuel | 0}`); while (!(R.landed && t > 1) && t < 1500) { R.ctl = { driven: true, up: -1 }; wait(1); t++; } R.ctl = null; if (!R.landed) throw new Stuck('never landed'); fuel.push(Math.round(part.fueltank.fl.fuel)); say(`landed on ${W.planets[R.planet].name}, ${t} s in the air, fuel ${fuel.at(-2)} to ${fuel.at(-1)}, hull ${Math.round([...R.pieces.values()].reduce((n, p) => n + p.hp, 0))}`); };
  fly(1); a.do({ t: 'exit' }); a.do({ t: 'act', s: R.id, p: part.door.id }); const air0 = P.suit.air; P.pos.copy(R.pos); pl().pointOn(P.pos.clone().sub(pl().center).normalize().addScaledVector(V().randomDirection(), 5 / pl().R).normalize(), 0, P.pos); doing = 'mining on Cinder';
  let trips = 0; const got = () => has('crystal') * 2 + has('titan') + has('ice'); while (got() < 30 && P.suit.air > 110 && trips++ < 200) { let b = null, bd = 1e9; pl().eachNear(P.pos, 90, it => { const d = it.pos.distanceTo(P.pos); if (it.kind === 'ore' && !it.cave && !W.goneMap.has(it.id) && d < bd && !guarded(it.pos)) { b = it; bd = d; } }); if (b) take(b); else explore(); } say(`mined ${has('crystal')} crystal, ${has('titan')} titanium, ${has('ice')} ice, suit air ${Math.round(air0)} to ${Math.round(P.suit.air)}`);
  go(R.pos, 4); fly(0); say(`home. Food ${Math.round(P.food)}, water ${Math.round(P.water)}, health ${Math.round(P.hp)}`);
} catch (e) { if (!(e instanceof Stuck)) console.error(e.stack); result = `STUCK: ${e.message}`; }
const top = (o, n) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, x]) => `${k} ${Math.round(x / 60)} min`).join(', ');
const out = { seed, size, result, hours: +(now() / 3600).toFixed(2), steps: log.map(([t, m]) => [Math.round(t / 60), m]), deaths, km: +(walked / 1000).toFixed(1), meals, fuel, time: top(spent, 9), sought: top(sought, 8), robots: W.robots.size };
if (process.send) process.send(out); else console.log(`${result}\n${out.hours} hours, ${out.km} km on foot, ${deaths} times down, ${meals} snacks\nTime: ${out.time}\nLooking for: ${out.sought}`);
process.exit(result === 'finished' ? 0 : 1);
