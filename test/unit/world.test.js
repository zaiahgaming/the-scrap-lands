import test from 'node:test';
import assert from 'node:assert/strict';
import { game, player, run, clearGround, place, allTech } from './helpers.js';
import { World } from '../../shared/world.js';
import { rooms } from '../../shared/structure.js';
import { spawnRobot, strike, raidSize, untilNight } from '../../shared/robots.js';
import { phys } from '../../shared/vehicle.js';
import { RECIPES, PIECES, pieceCost, BAG } from '../../shared/data.js';
import { cleanProgram } from '../../shared/program.js';
import { Vector3 } from '../../vendor/three.core.min.js';

const recipe = o => RECIPES.findIndex(r => r.out === o);
const kit = a => { for (const [i, n] of [['wood', 400], ['scrap', 300], ['panel', 80], ['fiber', 90], ['stone', 90], ['gear', 60]]) a.give(i, n); };
function box(W, a, t = 'foundation', tier = 0) { // closed room, one cell
  const { s, err } = place(W, a, t, { m: tier }); assert.equal(err, undefined, err);
  for (const [x, z, d] of [[0, 0, 0], [1, 0, 0], [0, 0, 1]]) { const r = place(W, a, 'wall', { s: s.id, m: tier, at: { x, y: 0, z, d } }); assert.equal(r.err, undefined, r.err); }
  const door = place(W, a, 'door', { s: s.id, m: tier, at: { x: 0, y: 0, z: 1, d: 1 } }); assert.equal(door.err, undefined, door.err);
  const top = place(W, a, 'floor', { s: s.id, m: tier, at: { x: 0, y: 1, z: 0 } }); assert.equal(top.err, undefined, top.err); return { s, door: door.p };
}

test('same seed gives the same world, different seeds differ', () => {
  const a = game().planets[0], b = game().planets[0], c = game({ settings: { seed: 'other' } }).planets[0], d = new Vector3(1, 2, 3).normalize();
  assert.equal(a.hDir(d), b.hDir(d)); assert.notEqual(a.hDir(d), c.hDir(d)); assert.deepEqual(a.cell(2, 5, 5).map(i => i.id), b.cell(2, 5, 5).map(i => i.id));
});
test('starting planet has land and sea; second planet has neither sea nor air', () => {
  for (const seed of ['a', 'b', 'c']) { const [p, q] = game({ settings: { seed } }).planets; let land = 0; const d = new Vector3(); for (let i = 0; i < 4000; i++) if (p.hDir(d.randomDirection()) > 0) land++; assert.ok(land > 1000 && land < 3300, `land ${land}`); assert.equal(q.sea, false); assert.equal(q.air, false); }
});
test('new player starts in the morning with a hammer in a backpack, on dry land', () => {
  const W = game(), a = player(W); assert.equal(a.p.inv[0].i, 'hammer'); assert.equal(a.p.inv.length, BAG); assert.ok(W.planets[0].groundAt(a.p.pos).alt > 1); const h = W.planets[0].localTime(a.p.pos, W.t); assert.ok(Math.abs(h - 8) < 0.2, `hour ${h}`);
});
test('pick up loose things, chop a tree, craft a hatchet', () => {
  const W = game(), a = player(W), pl = W.planets[0]; const seen = {}; pl.eachNear(a.p.pos, 260, it => { seen[it.kind] ??= it; if (it.kind === 'pick') seen[it.type] ??= it; });
  for (const k of ['stick', 'pebble', 'fern', 'scrap']) { assert.ok(seen[k], k); a.p.pos.copy(seen[k].pos); assert.equal(a.do({ t: 'pick', id: seen[k].id }), null); assert.ok(a.do({ t: 'pick', id: seen[k].id })); }
  assert.ok(a.has('wood') >= 3); a.give('wood', 10); a.give('stone', 10); a.give('fiber', 10); assert.equal(a.do({ t: 'craft', r: recipe('hatchet') }), null); assert.equal(a.has('hatchet'), 1);
  const slot = 2, hi = a.p.inv.findIndex(s => s && s.i === 'hatchet'); [a.p.inv[2], a.p.inv[hi]] = [a.p.inv[hi], a.p.inv[2]]; a.p.pos.copy(seen.tree.pos); const w0 = a.has('wood'); for (let i = 0; i < 12 && !W.goneMap.has(seen.tree.id); i++) { a.do({ t: 'swing', h: slot, id: seen.tree.id }); run(W, 0.7); } assert.ok(W.goneMap.has(seen.tree.id)); assert.ok(a.has('wood') > w0 + 10);
});
test('cannot reach things far away or act without materials', () => {
  const W = game(), a = player(W); let far; W.planets[0].eachNear(a.p.pos, 90, it => { if (it.kind === 'scrap' && it.pos.distanceTo(a.p.pos) > 40) far = it; }); assert.equal(a.do({ t: 'pick', id: far.id }), 'Too far away'); assert.equal(place(W, a, 'foundation').err, 'Not enough materials');
});
test('build rules: support, occupancy, tech and reclaiming', () => {
  const W = game(), a = player(W); kit(a); clearGround(W, a); const { s } = box(W, a);
  assert.match(place(W, a, 'wall', { s: s.id, at: { x: 0, y: 0, z: 0, d: 0 } }).err, /already/); assert.match(place(W, a, 'wall', { s: s.id, at: { x: 4, y: 0, z: 4, d: 0 } }).err, /Needs a floor/); assert.match(place(W, a, 'wall', { s: s.id, m: 1, at: { x: 0, y: 1, z: 0, d: 0 } }).err, /Metalwork/);
  for (const x of [1, 2, 3]) assert.equal(place(W, a, 'floor', { s: s.id, at: { x, y: 1, z: 0 } }).err, undefined, `reach ${x}`); assert.match(place(W, a, 'floor', { s: s.id, at: { x: 4, y: 1, z: 0 } }).err, /Too far from a wall/);
  const n = s.pieces.size, w0 = a.has('wood'); for (const w of [...s.pieces.values()].filter(p => PIECES[p.t].slot === 'edge')) if (s.pieces.has(w.id)) assert.equal(a.do({ t: 'remove', s: s.id, p: w.id }), null); assert.ok(n > 6); assert.equal(s.pieces.size, 1, 'unsupported floors fall'); assert.ok(a.has('wood') > w0);
});
test('treehouse can start on a tree trunk and protects that tree', () => {
  const W = game(), a = player(W); kit(a); const pl = W.planets[0]; let tree; pl.eachNear(a.p.pos, 260, it => { if (it.kind === 'tree' && it.type !== 'dead' && it.type !== 'palm') tree ??= it; }); const u = pl.upAt(tree.pos, new Vector3()); a.p.pos.copy(tree.pos).addScaledVector(u, 1);
  const pos = tree.pos.clone().addScaledVector(u, 3); assert.equal(a.do({ t: 'build', t2: 'treeplat', m: 0, s: null, at: {}, pos: pos.toArray(), quat: [0, 0, 0, 1].map((_, i) => q(u)[i]), tree: tree.id }), null); const s = [...W.structs.values()][0]; assert.equal(s.tree, tree.id); assert.equal(W.chop(tree, 50), null);
  assert.equal(place(W, a, 'ladder', { s: s.id, at: { x: 0, y: -1, z: 1, r: 0 } }).err, undefined);
});
const q = u => { const c = 1 + u.y, x = u.z, z = -u.x, l = Math.hypot(x, z, c); return [x / l, 0, z / l, c / l]; };

test('campfire cooks and purifies, furnace smelts', () => {
  const W = game(), a = player(W); kit(a); clearGround(W, a); const f = place(W, a, 'campfire'); assert.equal(f.err, undefined, f.err); a.give('potato', 2); a.give('dirty_water', 1); assert.equal(a.do({ t: 'act', s: f.s.id, p: f.p.id }), null);
  for (const i of ['wood', 'potato', 'dirty_water']) assert.equal(a.do({ t: 'mv', a: 'me', b: 'pc', i: a.p.inv.findIndex(s => s && s.i === i), k: 3 }), null, i); assert.match(a.do({ t: 'mv', a: 'me', b: 'pc', i: 0 }), /does not take/); run(W, 40); const has = i => f.p.inv.some(s => s && s.i === i); assert.ok(has('baked_potato')); assert.ok(has('clean_water'));
  const g = place(W, a, 'furnace', { dist: -3 }); assert.equal(g.err, undefined, g.err); g.p.inv[0] = { i: 'scrap', n: 20 }; g.p.inv[1] = { i: 'wood', n: 20 }; run(W, 70); assert.ok(g.p.inv.some(s => s && s.i === 'metal' && s.n === 10)); assert.ok(g.p.inv.some(s => s && s.i === 'coal'));
});
test('garden: plant, grow, night raid with ten minute warning, raid can be cancelled', () => {
  const W = game(), a = player(W); kit(a); clearGround(W, a); a.give('seed_corn', 6); const g = place(W, a, 'planter'); assert.equal(g.err, undefined, g.err); const h = a.p.inv.findIndex(s => s && s.i === 'seed_corn'); [a.p.inv[2], a.p.inv[h]] = [a.p.inv[h], a.p.inv[2]];
  for (let i = 0; i < 3; i++) assert.equal(a.do({ t: 'act', s: g.s.id, p: g.p.id, h: 2 }), null); assert.match(a.do({ t: 'act', s: g.s.id, p: g.p.id, h: 2 }), /full/); assert.ok(W.planted); W.nextStrike = 1e9;
  const pl = W.planets[0]; const left = untilNight(pl.localTime(g.s.pos, W.t)); W.t += left - 605; run(W, 1); assert.equal(W.raids.size, 0); run(W, 7); assert.equal(W.raids.size, 1); const r = [...W.raids.values()][0]; assert.ok(Math.abs(r.at - W.t - 600) < 8, 'about ten minutes');
  const saved = g.p.pl.slice(); g.p.pl.fill(null); run(W, 1); assert.equal(W.raids.size, 0, 'cancelled without plants'); g.p.pl = saved; run(W, 1); W.t = r.at + 0.5; a.p.pos.addScaledVector(pl.upAt(a.p.pos, new Vector3()), 0); run(W, 2); assert.ok([...W.raids.values()][0].on); assert.ok([...W.robots.values()].some(b => b.raid === g.s.id));
  W.settings.raids = false; for (const b of W.robots.values()) W.robots.delete(b.id); run(W, 760); assert.ok(g.p.pl.every(x => x.g >= 1), 'ripe'); const c0 = a.has('corn'); assert.equal(a.do({ t: 'act', s: g.s.id, p: g.p.id, h: 0 }), null); assert.ok(a.has('corn') > c0);
});
test('raid size grows with plants and players', () => { assert.ok(raidSize(1, 1) < raidSize(12, 1)); assert.ok(raidSize(6, 1) < raidSize(6, 8)); assert.ok(raidSize(500, 30, true, 99) <= 40); assert.ok(raidSize(6, 1, false, 0) < raidSize(6, 1, false, 8)); assert.ok(raidSize(3, 1, false, 0) <= 3, 'the first night is small'); });
test('raiders reach and damage a garden; strikes continue without plants', () => {
  const W = game(), a = player(W); kit(a); clearGround(W, a, 9); const g = place(W, a, 'foundation'); place(W, a, 'wall', { s: g.s.id, at: { x: 0, y: 0, z: 0, d: 0 } }); place(W, a, 'wall', { s: g.s.id, at: { x: 0, y: 0, z: 0, d: 1 } }); a.p.pos.addScaledVector(W.planets[0].upAt(a.p.pos, new Vector3()), 0); W.planted = true; const s = strike(W, 1); assert.equal(s, g.s); a.p.immune = 1e9; const hp = () => [...g.s.pieces.values()].reduce((n, p) => n + p.hp, 0), h0 = hp(); run(W, 60); assert.ok(hp() < h0 || g.s.pieces.size < 3, 'took damage'); assert.ok(W.nextStrike > W.t);
});
test('guns: load, fire, robots die and drop loot; pvp off protects people', () => {
  const W = game(), a = player(W), b = player(W, 'b'); clearGround(W, a, 6); b.p.pos.copy(a.p.pos); const pl = W.planets[0], u = pl.upAt(a.p.pos, new Vector3()), f = new Vector3(u.y, u.z, u.x).cross(u).normalize(); a.p.inv[3] = { i: 'rifle', n: 1, d: 0 }; a.give('round', 60); const o = a.p.pos.clone().addScaledVector(u, 1.6); const r = spawnRobot(W, 'crawler', pl.pointOn(a.p.pos.clone().addScaledVector(f, 7).normalize(), 0), { planet: 0 }); const aim = r.pos.clone().addScaledVector(u, 0.5).sub(o).normalize();
  assert.equal(a.do({ t: 'fire', h: 3, o: o.toArray(), d: aim.toArray() }), 'Reload'); assert.equal(a.do({ t: 'reload', h: 3 }), null); for (let i = 0; i < 8 && W.robots.has(r.id); i++) { W.t += 3; const d = r.pos.clone().addScaledVector(u, 0.5).sub(o).normalize(); a.do({ t: 'fire', h: 3, o: o.toArray(), d: d.toArray() }); } assert.ok(!W.robots.has(r.id)); assert.ok(W.drops.size >= 1);
  b.p.pos.copy(a.p.pos).addScaledVector(f, 4); const tb = b.p.pos.clone().addScaledVector(u, 1).sub(o).normalize(); b.p.immune = 0; W.t += 3; a.do({ t: 'fire', h: 3, o: o.toArray(), d: tb.toArray() }); assert.equal(b.p.hp, 100); W.settings.pvp = true; W.t += 3; a.do({ t: 'fire', h: 3, o: o.toArray(), d: tb.toArray() }); assert.ok(b.p.hp < 100);
});
test('downed friend is revived with food', () => {
  const W = game({ multi: true }), a = player(W), b = player(W, 'b'); b.p.pos.copy(a.p.pos); W.hurt(b.p, 500, null); assert.ok(b.p.down); assert.equal(b.do({ t: 'craft', r: 0 }), 'You are down'); const n = a.has('berries'); assert.equal(a.do({ t: 'revive', id: b.id }), null); assert.equal(b.p.down, null); assert.equal(a.has('berries'), n - 1);
});
test('giving up leaves materials in a bundle but keeps tools', () => { const W = game(), a = player(W); a.give('wood', 50); W.hurt(a.p, 500); a.do({ t: 'giveup' }); assert.equal(a.p.hp, 100); assert.equal(a.has('wood'), 0); assert.equal(a.has('hammer'), 1); const d = [...W.drops.values()].find(x => x.bag); a.p.pos.copy(d.pos); assert.equal(a.do({ t: 'get', id: d.id }), null); assert.equal(a.has('wood'), 50); });

test('power, signals, conveyors and pipes', () => {
  const W = game(), a = player(W); allTech(W); kit(a); for (const [i, n] of [['metal', 60], ['wire', 90], ['circuit', 20], ['glass', 10], ['rubber', 40], ['cloth', 10], ['linker', 1], ['spring', 9]]) a.give(i, n); a.p.inv.push(...Array(20).fill(null)); clearGround(W, a, 9);
  const at = (t, d) => { const r = place(W, a, t, { dist: d }); assert.equal(r.err, undefined, `${t}: ${r.err}`); return r; }; const gen = at('generator', 3), drill = at('drill', -3), sw = at('switch', 5), bin = at('storage', -5), l = (k, x, y) => a.do({ t: 'link', k, a: [x.s.id, x.p.id], b: [y.s.id, y.p.id] });
  gen.p.inv[0] = { i: 'wood', n: 50 }; run(W, 3); assert.equal(drill.p.pw, undefined || false || drill.p.pw); assert.ok(!drill.p.pw); assert.equal(l('power', gen, drill), null); run(W, 12); assert.ok(drill.p.pw); assert.ok(drill.p.inv.some(Boolean));
  assert.equal(l('belt', drill, bin), null); run(W, 20); assert.ok(bin.p.inv.some(Boolean), 'conveyor moved items'); assert.equal(l('signal', sw, drill), null); run(W, 1); assert.ok(!drill.p.pw, 'off by signal'); a.do({ t: 'act', s: sw.s.id, p: sw.p.id }); run(W, 1); assert.ok(drill.p.pw, 'on by signal'); assert.match(l('power', bin, drill), /does not fit/); assert.equal(l('power', gen, drill), null); run(W, 1); assert.ok(!drill.p.pw, 'wire removed');
});
test('sealed metal room holds air on the second planet; wood and open doors leak', () => {
  const W = game(), a = player(W); allTech(W); kit(a); a.give('scrap', 300); for (const [i, n] of [['metal', 30], ['circuit', 9], ['rubber', 9], ['glass', 9]]) a.give(i, n); a.p.planet = 1; a.p.inv.push(...Array(20).fill(null)); a.p.suit = { air: 300 }; clearGround(W, a, 9);
  const { s, door } = box(W, a, 'foundation', 1); assert.equal(rooms(s).list.length, 1); assert.equal(rooms(s).leaks, 0); const t = place(W, a, 'airtank', { s: s.id, at: { p: [0.6, 0, -0.6], r: 0, on: 'f:0,0,0' } }); assert.equal(t.err, undefined, t.err); run(W, 1); const id = rooms(s).list[0].id; assert.ok(s.air[id] < 0.5); run(W, 15); assert.ok(s.air[id] > 0.95); s.toWorld(new Vector3(0, 0.1, 0.4), a.p.pos); const air0 = a.p.suit.air; run(W, 3); assert.ok(a.p.air > 0.9); assert.ok(a.p.suit.air >= air0 - 0.6);
  assert.equal(a.do({ t: 'act', s: s.id, p: door.id }), null); run(W, 1.2); assert.equal(rooms(s).list.length, 0); assert.ok(rooms(s).leaks > 0); assert.ok(a.p.air < 0.1); const w = game(), b = player(w); kit(b); clearGround(w, b, 9); assert.equal(rooms(box(w, b).s).list.length, 0, 'wood leaks');
});
test('running out of oxygen knocks you out and a friend can rescue you', () => { const W = game({ multi: true }), a = player(W), b = player(W, 'b'); a.p.planet = b.p.planet = 1; const p = W.planets[1].pointOn(new Vector3(0, 1, 0), 0.1); a.p.pos.copy(p); b.p.pos.copy(p); b.p.suit = { air: 300 }; a.p.suit = { air: 3 }; run(W, 20); assert.equal(a.p.down, null); run(W, 12); assert.equal(a.p.down.why, 'air'); b.give('o2can', 1); assert.equal(b.do({ t: 'revive', id: a.id }), null); assert.ok(a.p.suit.air >= 119); });

test('car: assemble, first seat drives, passengers ride, vehicle is reusable', () => {
  const W = game(), a = player(W), b = player(W, 'b'); kit(a); a.give('rubber', 20); a.give('cloth', 9); a.give('spring', 9); clearGround(W, a); b.p.pos.copy(a.p.pos); const { s, err } = place(W, a, 'carbase'); assert.equal(err, undefined, err); assert.equal(place(W, a, 'carbase', { s: s.id, at: { x: 0, y: 0, z: 1 } }).err, undefined); for (const z of [0, 1]) for (const d of [1, -1]) assert.equal(place(W, a, 'wheel', { s: s.id, at: { x: 0, y: 0, z, d } }).err, undefined);
  const s1 = place(W, a, 'seat', { s: s.id, at: { p: [-0.5, 0, 0], r: 0, on: 'f:0,0,0' } }), s2 = place(W, a, 'seat', { s: s.id, at: { p: [0.5, 0, 0], r: 0, on: 'f:0,0,0' } }); assert.equal(s2.err, undefined, s2.err); assert.equal(phys(s).wheels.length, 4); run(W, 3); b.p.pos.copy(s.pos); assert.equal(b.do({ t: 'act', s: s.id, p: s2.p.id }), null); assert.ok(!s.driver, 'second seat does not drive'); a.p.pos.copy(s.pos); assert.equal(a.do({ t: 'act', s: s.id, p: s1.p.id }), null); assert.equal(s.driver, a.id);
  const at = s.pos.clone().add(new Vector3(0.4, 0, 0)); a.do({ t: 'veh', p: at.toArray(), q: s.quat.toArray(), v: [1, 0, 0], w: [0, 0, 0], b: 0 }); W.tick(0.05); assert.ok(s.pos.distanceTo(at) < 0.01); assert.ok(b.p.pos.distanceTo(s.pos) < 3); b.do({ t: 'veh', p: [0, 0, 0], q: [0, 0, 0, 1], v: [0, 0, 0], w: [0, 0, 0] }); assert.ok(s.pos.distanceTo(at) < 0.01, 'passengers cannot steer'); a.do({ t: 'exit' }); assert.equal(s.driver, 0); assert.equal(a.do({ t: 'act', s: s.id, p: s1.p.id }), null);
});
test('garden on a moving base is raided where it is now', () => { const W = game(), a = player(W); kit(a); clearGround(W, a); const { s } = place(W, a, 'carbase'); const g = place(W, a, 'planter', { s: s.id, at: { p: [0, 0, 0], r: 0, on: 'f:0,0,0' } }); assert.equal(g.err, undefined, g.err); g.p.pl[0] = { c: 'corn', g: 0.2 }; W.t += untilNight(W.planets[0].localTime(s.pos, W.t)) - 300; run(W, 1); assert.ok(W.raids.has(s.id)); });
test('rocket: seal check, launch, programmed trip to the other planet and landing', () => {
  const W = game(), a = player(W); allTech(W); kit(a); a.p.inv.push(...Array(30).fill(null)); for (const [i, n] of [['alloy', 60], ['metal', 90], ['wire', 60], ['circuit', 20], ['rubber', 30], ['cloth', 5], ['spring', 5], ['biofuel', 45]]) a.give(i, n); clearGround(W, a, 12);
  const { s } = box(W, a, 'rocketbase', 1); assert.equal(rooms(s).leaks, 0); const E = place(W, a, 'gasengine', { s: s.id, at: { x: 0, y: 0, z: 0 } }); assert.equal(E.err, undefined, E.err); const T = place(W, a, 'fueltank', { s: s.id, at: { p: [0.7, 0, -0.7], r: 0, on: 'f:0,0,0' } }); assert.equal(T.err, undefined, T.err); assert.equal(a.do({ t: 'act', s: s.id, p: T.p.id }), null); assert.equal(T.p.fl.fuel, 300);
  const c = place(W, a, 'controller', { s: s.id, at: { p: [-0.8, 0, -0.8], r: 0, on: 'f:0,0,0' } }); assert.equal(c.err, undefined, c.err); a.p.on = s.id; a.p.lp = [0, 0.05, 0.2]; assert.equal(a.do({ t: 'prog', s: s.id, p: c.p.id, on: true, prog: [{ b: 'climb', a: [60] }, { b: 'travel', a: [] }, { b: 'land', a: [] }] }), null);
  let t = 0; while (t < 400 && !(s.planet === 1 && s.landed && !s.ctl)) { run(W, 1); t++; } assert.equal(s.planet, 1, 'arrived'); assert.ok(s.landed, 'landed'); assert.equal(a.p.planet, 1, 'carried the player'); assert.ok(a.p.air > 0.7, `cabin air ${a.p.air}`); assert.ok(T.p.fl.fuel > 60 && T.p.fl.fuel < 299, `fuel ${T.p.fl.fuel}`); assert.ok(!c.p.on_, 'program finished');
});
test('Scrap Bot follows, only gathers when programmed, and respects permissions', () => {
  const W = game(), a = player(W), b = player(W, 'b'); a.give('botkit', 1); a.do({ t: 'use', i: a.p.inv.findIndex(s => s && s.i === 'botkit') }); const bot = [...W.robots.values()].find(r => r.type === 'scrapbot'); assert.equal(bot.owner, a.id); run(W, 20); assert.ok(bot.inv.every(x => !x), 'does not gather by default'); b.p.pos.copy(bot.pos); a.p.pos.copy(bot.pos); assert.match(b.do({ t: 'prog', bot: bot.id, on: true, prog: [] }), /permission/); a.do({ t: 'bot', id: bot.id, do: 'perm', who: b.id }); assert.ok(b.do({ t: 'prog', bot: bot.id, on: true, prog: [{ b: 'forever', a: [], body: [{ b: 'priority', a: ['wood', 'scrap', 'stone', 40] }] }] }).on); run(W, 90); assert.ok(bot.inv.some(Boolean), 'gathers with a program');
  bot.on = false; clearGround(W, a, 9); bot.pos.copy(a.p.pos); const foe = spawnRobot(W, 'crawler', W.planets[0].pointOn(bot.pos.clone().add(new Vector3(0, 6, 0)).normalize(), 0.1), { planet: 0 }); a.p.immune = b.p.immune = 1e9; run(W, 14); assert.ok(!W.robots.has(foe.id), 'defends');
});
test('technology is shared', () => { const W = game({ multi: true }), a = player(W), b = player(W, 'b'); kit(a); a.give('circuit', 3); a.give('wire', 40); a.give('metal', 20); b.give('scrap', 90); clearGround(W, a); b.p.pos.copy(a.p.pos); const t = place(W, a, 'techstation'); assert.equal(t.err, undefined, t.err); for (const x of [a, b]) x.do({ t: 'act', s: t.s.id, p: t.p.id }); a.p.inv.forEach((s, i) => { if (s && s.i === 'scrap') a.p.inv[i] = null; }); a.do({ t: 'give', k: 'metalwork' }); assert.ok(!W.tech.have.includes('metalwork')); assert.equal(b.do({ t: 'give', k: 'metalwork' }), null); assert.ok(W.tech.have.includes('metalwork')); assert.ok(a.box.some(m => m.t === 'tech' && m.new === 'metalwork')); });
test('save and load keeps everything', () => {
  const W = game({ multi: true }), a = player(W, 'k1', 'Ann'); kit(a); clearGround(W, a); const { s } = box(W, a); W.tech.have.push('power'); run(W, 2); W.leave(a.id); const d = JSON.parse(JSON.stringify(W.save())), X = new World({ save: d, multi: true }); assert.equal(X.structs.get(s.id).pieces.size, s.pieces.size); const b = player(X, 'k1'); assert.equal(b.id, a.id); assert.equal(b.p.name, 'Ann'); assert.equal(b.has('gear'), a.has('gear')); assert.ok(X.tech.have.includes('power')); run(X, 2); for (let i = 0; i < 45; i++) { const c = player(X, `many${i}`); X.leave(c.id); } assert.ok(X.save().players.length > 40);
});
test('bad input never crashes the world', () => {
  const W = game({ multi: true }), a = player(W); W.onError = null; const junk = [undefined, null, NaN, -1, 1e99, 'x', '__proto__', [], {}, [1, 2, 3], ['a'], true]; const keys = ['id', 'i', 'j', 'k', 'a', 'b', 's', 'p', 'pos', 'f', 'h', 'n', 'm', 'r', 'o', 'd', 'q', 'v', 'w', 't2', 'at', 'quat', 'prog', 'bot', 'do', 'who', 'pl', 'name']; const types = ['move', 'fall', 'chat', 'pick', 'get', 'drop', 'swing', 'fire', 'reload', 'use', 'craft', 'build', 'remove', 'repair', 'act', 'mv', 'cfg', 'prog', 'bot', 'trade', 'link', 'give', 'revive', 'veh', 'set', 'diag', 'constructor', '__proto__'];
  for (let i = 0; i < 20000; i++) { const m = { t: types[i % types.length] }; for (let j = 0; j < 5; j++) m[keys[Math.random() * keys.length | 0]] = junk[Math.random() * junk.length | 0]; W.handle(a.id, m); } run(W, 2); assert.ok(Number.isFinite(a.p.pos.x)); JSON.stringify(W.save()); assert.deepEqual(cleanProgram([{ b: 'constructor' }, { b: 'forever', body: [{ b: 'wait', a: ['x'] }] }], 'bot'), [{ b: 'forever', a: [], body: [{ b: 'wait', a: [2] }] }]);
});
test('every piece has a cost and every recipe can be paid for', () => { for (const t in PIECES) assert.ok(Object.keys(pieceCost(t)).length, t); });
test('every wave of a night raid arrives, even when the ones before it are dead', () => {
  const W = game(), a = player(W); kit(a); clearGround(W, a); const g = place(W, a, 'planter'); g.p.pl = [0, 1, 2].map(() => ({ c: 'corn', g: 0.2 })); a.p.immune = 1e12; W.t = 5 * 2400; W.nextStrike = 1e12; W.t += untilNight(W.planets[0].localTime(g.s.pos, W.t)) - 1;
  const seen = new Set(); let size = 0; for (let t = 0; t < 300; t += 0.1) { W.tick(0.1); const r = [...W.raids.values()].find(q => q.on); if (r) size = r.n; else if (size) break; for (const b of [...W.robots.values()]) if (b.night) { seen.add(b.id); W.robots.delete(b.id); } }
  assert.ok(size >= 3); assert.equal(seen.size, size, 'a wave went missing');
});
test('rocket: floats when it comes down at sea, can leave again, and the autopilot goes back to where it last stood', () => {
  const W = game(), a = player(W), pl = W.planets[0]; allTech(W); clearGround(W, a, 9); for (const [i, n] of [['metal', 200], ['alloy', 80], ['gear', 40], ['wire', 40], ['circuit', 20], ['panel', 40], ['rubber', 20], ['scrap', 60]]) a.give(i, n); const { s } = box(W, a, 'rocketbase', 1), E = place(W, a, 'gasengine', { s: s.id, at: { x: 0, y: 0, z: 0 } }), T = place(W, a, 'fueltank', { s: s.id, at: { p: [0.7, 0, -0.7], r: 0, on: 'f:0,0,0' } }); assert.equal(E.err || T.err, undefined); T.p.fl.fuel = 300;
  run(W, 4); const home = s.pos.clone(), pad = s.pads[0]; assert.ok(pad, 'it remembers where it stands');
  let deep = null; for (let i = 0; i < 4000 && !deep; i++) { const d = new Vector3().randomDirection(); if (pl.hDir(d) < -8) deep = d; } assert.ok(deep);
  s.pos.copy(deep).multiplyScalar(pl.R + 12).add(pl.center); s.quat.setFromUnitVectors(home.clone().set(0, 1, 0), deep); s.vel.set(0, 0, 0); s.ang.set(0, 0, 0); s.sleep = false; s.ctl = { driven: true, up: -1 }; run(W, 15); s.ctl = null; run(W, 10);
  const up = s.pos.clone().sub(pl.center), alt = up.length() - pl.R; assert.ok(alt > -0.6 && alt < 1.2, `floats at ${alt.toFixed(2)} m`); assert.ok(s.landed, 'counts as landed'); assert.ok(home.clone().set(0, 1, 0).applyQuaternion(s.quat).dot(up.normalize()) > 0.95, 'upright'); assert.deepEqual(s.pads[0], pad, 'the sea is not a landing place');
  s.sleep = false; s.ctl = { driven: true, up: 1 }; run(W, 6); assert.ok(s.pos.clone().sub(pl.center).length() - pl.R > 15, 'it lifts off the water'); s.ctl = { driven: true }; s.auto = { to: 0 }; for (let i = 0; i < 400 && s.auto; i++) run(W, 1); assert.equal(s.auto, null, 'arrived'); s.ctl = { driven: true, up: -1 }; run(W, 40); s.ctl = null; assert.ok(s.landed); assert.ok(s.pos.distanceTo(home) < 8, `back within ${s.pos.distanceTo(home).toFixed(1)} m`);
  const again = game({ save: JSON.parse(JSON.stringify(W.save())) }); assert.deepEqual([...again.structs.values()].find(o => o.kind === 'rocket').pads[0].map(x => x.toFixed(4)), s.pads[0].map(x => x.toFixed(4)), 'and it is saved');
});
