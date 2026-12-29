import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion, Matrix4 } from '../../vendor/three.core.min.js';
import { makePlanets, DAY } from '../../shared/planet.js';
import { spawnRobot, tickRobots, untilNight } from '../../shared/robots.js';
import { stepVehicle } from '../../shared/vehicle.js';
import { PIECES } from '../../shared/data.js';
import { World } from '../../shared/world.js';
import { checkDig } from '../../shared/place.js';
import { game, player } from './helpers.js';

const solo = o => { const W = game({ settings: { size: 'small', ...o } }), a = player(W); return { W, p: a.p, cmd: a.do, a }; };

const worlds = [['cave', 'small'], ['harrow', 'small'], ['deep', 'medium'], ['harrow', 'medium', 1]].map(a => makePlanets(...a)); // the last on the ground of the first saves
const all = worlds.flat().flatMap(p => p.caves().map(c => [p, c]));
// Nodes from the way in to the far end.
const line = c => { const l = []; for (let n = c.end; n; n = n.from) l.unshift(n); return l; };

test('every planet has caves, the same ones each time, and one is a short walk from the start', () => {
  for (const [A, B] of worlds) { assert(A.caves().length > 20 && B.caves().length > 20, `${A.caves().length} ${B.caves().length}`); const S = A.pointOn(A.findStart(), 0); assert(Math.min(...A.caves().map(c => c.front.distanceTo(S))) < 330, 'one near the start'); }
  const [A] = makePlanets('cave', 'small'); assert.deepEqual(A.caves().map(c => c.items.map(i => [i.id, i.type, i.pos.x])), worlds[0][0].caves().map(c => c.items.map(i => [i.id, i.type, i.pos.x])));
});

test('a person can walk from the open to the far end of every cave and back', () => {
  let low = 9, steep = 0; const g = {}, pos = new Vector3(), was = new Vector3(), up = new Vector3();
  for (const [p, c] of all) {
    const go = line(c); let { x, z } = { x: -3, z: 0 }; p.pointOn(c.dir(x, z), 0, pos); let inside = false;
    for (const n of [...go.slice(1), ...go.slice(0, -1).reverse(), { x: -3, z: 0 }]) for (let i = 0; i < 400; i++) {
      p.upAt(pos, up); const o = c.local(up.clone(), {}), dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz); if (d < 0.25) break; assert(i < 399, `${c.id} stuck on the way to node ${n.i}`);
      was.copy(pos); const h0 = p.groundAt(pos, g).ground; pos.addScaledVector(c.X, dx / d * 0.12).addScaledVector(c.Z, dz / d * 0.12); p.keepIn(pos, 1.75); p.groundAt(pos, g); p.upAt(pos, up); pos.addScaledVector(up, -g.clear);
      if (g.cave) { inside = true; low = Math.min(low, g.roof - g.ground); } steep = Math.max(steep, Math.abs(g.ground - h0) / 0.12); assert(Math.abs(g.ground - h0) < 0.3, `${c.id} step of ${(g.ground - h0).toFixed(2)} m at ${o.x.toFixed(1)}, mouth ${c.tm.toFixed(1)}`);
    }
    assert(inside, c.id);
  }
  console.log(`  ${all.length} caves, lowest head room ${low.toFixed(2)} m, steepest step ${steep.toFixed(2)}`); assert(low > 1.85);
});

test('digging stops at a cave, and ore inside can be mined', () => {
  const { W, p, cmd } = solo({ seed: 'cave' }), pl = W.planets[0], c = pl.caves()[0], n = c.end; p.pos.copy(c.point(n.x, n.z, n.f));
  assert.match(checkDig(W.place, pl, c.point(n.x, n.z, n.f), false), /Solid rock/); assert.match(checkDig(W.place, pl, pl.pointOn(c.dir(n.x, n.z), 0), false), /cave under/);
  const it = c.items.find(i => i.kind === 'ore'); assert(W.findItem(it.id) === it); p.pos.copy(it.pos); p.inv[1] = { i: 'pickaxe', n: 1, d: 100 }; for (let i = 0; i < 40 && !W.goneMap.has(it.id); i++) { cmd({ t: 'swing', h: 1, id: it.id }); W.t += 2; } assert(W.goneMap.has(it.id)); assert(p.inv.some(s => s && s.i === (it.type)));
});

test('a robot finds its way in to someone hiding at the far end', () => {
  const { W, p } = solo({ seed: 'cave' }), pl = W.planets[0]; let ok = 0; const cs = pl.caves().slice(0, 8);
  for (const c of cs) { W.robots.clear(); p.pos.copy(c.point(c.end.x, c.end.z, c.shape(c.end.x, c.end.z).floor)); p.hp = 100; p.down = null; const b = spawnRobot(W, 'crawler', pl.pointOn(c.dir(-14, 6), 0.1), { planet: 0 }); b.target = { pl: p.id };
    for (let i = 0; i < 1200; i++) { b.think = 9; b.target = { pl: p.id }; p.hp = 100; tickRobots(W, 0.05); if (b.pos.distanceTo(p.pos) < 3) { ok++; break; } } }
  assert.equal(ok, cs.length);
});

test('an old world keeps its ground where people have built or dug, and gets caves everywhere else', () => {
  const { W } = solo({ seed: 'cave' }), pl = W.planets[0], c = pl.caves()[2], c2 = pl.caves()[4], old = W.save(); delete old.shut; old.v = 2;
  W.setDig(pl, 9999, c2.dir(c2.end.x, c2.end.z), 0.8, {}); old.digs = W.pubDigs(); const s = W.addStruct({ planet: 0, kind: 'base', pos: c.front.toArray(), quat: [0, 0, 0, 1], pieces: [{ id: 5000, t: 'foundation', x: 0, y: 0, z: 0, r: 0, m: 0, hp: 100 }] }); old.structs = [{ ...s.data(true) }];
  const N = new World({ save: old }), shut = N.planets[0].shut; assert(shut.includes(c.k) && shut.includes(c2.k)); assert(shut.length < 6); assert.equal(N.planets[0].caves().length, pl.caves().length - shut.length); assert.equal(N.planets[0].hollow(c.dir(2, 0)), false);
  const again = new World({ save: JSON.parse(JSON.stringify(N.save())) }); assert.deepEqual(again.planets[0].shut, shut);
});

test('nothing lying in a cave blocks the way through it', () => {
  for (const [, c] of all) for (const g of c.segs) for (let l = 0; l <= g.l; l += 0.5) { // some way past, beside anything in the middle
    const things = c.items.filter(i => i.r), free = []; for (let o = -4; o <= 4; o += 0.2) { const x = g.a.x + g.x * l - g.z * o, z = g.a.z + g.z * l + g.x * o, s = c.shape(x, z); if (x > 0 && (s.u > 0.85 || s.roof - s.floor < 1.8)) continue; const at = c.point(x, z, s.floor); if (things.every(i => { const d = i.pos.clone().sub(at), h = d.dot(c.U); return Math.abs(h) > 2.2 || Math.sqrt(Math.max(0, d.lengthSq() - h * h)) > i.r * i.scale * 0.85 + 0.32; })) free.push(o); }
    assert(free.length >= 2, `${c.id} blocked at ${(g.a.x + g.x * l).toFixed(1)}, ${(g.a.z + g.z * l).toFixed(1)}`);
  }
});

// Steers at the middle of the way in, then along the first stretch.
const steer = (s, c) => { const l = c.local(s.pos.clone().sub(c.pl.center).normalize(), {}), at = c.point(l.x + 5, 0, c.f0).sub(s.pos), f = new Vector3(0, 0, -1).applyQuaternion(s.quat), r = new Vector3(1, 0, 0).applyQuaternion(s.quat); return Math.max(-1, Math.min(1, Math.atan2(at.dot(r), at.dot(f)) * 1.5)); };
test('a car driven at a cave stays on the ground: one wide enough to fit goes in, a wide one stops', () => {
  const { W } = solo({ seed: 'cave' }), pl = W.planets[0]; W.settings.raids = false; let entered = 0; const g = {};
  for (const wide of [0, 1]) for (const c of pl.caves().slice(0, 6)) {
    const at = pl.pointOn(c.dir(-7, 0), 1.2), u = pl.upAt(at, new Vector3()), f = c.X.clone().addScaledVector(u, -c.X.dot(u)).normalize(), m = new Matrix4().makeBasis(new Vector3().crossVectors(f, u), u, f.clone().negate()), q = new Quaternion().setFromRotationMatrix(m), pieces = []; let id = 7000;
    for (const z of [0, 1]) { for (const x of wide ? [-1, 0, 1] : [0]) pieces.push({ id: id++, t: 'carbase', x, y: 0, z, r: 0, hp: 300 }); for (const d of [-1, 1]) pieces.push({ id: id++, t: 'wheel', x: wide ? d : 0, y: 0, z, d, hp: 90 }); }
    const s = W.addStruct({ planet: 0, kind: 'car', pos: at.toArray(), quat: q.toArray(), pieces }); let top = 0, deep = 0;
    for (let i = 0; i < 700; i++) { stepVehicle(s, { f: 0.9, s: steer(s, c), driven: true }, W.env, 0.0167); pl.groundAt(s.pos, g); top = Math.max(top, g.clear, s.vel.length() / 6); deep = Math.max(deep, pl.depth(s.pos)); assert(Number.isFinite(s.pos.x)); assert(g.clear > -0.9, `${c.id} under the ground ${g.clear.toFixed(1)}`); }
    assert(top < 6, `${c.id} thrown ${top.toFixed(1)} m up`); if (!wide && deep > 3) entered++; if (wide) assert(deep < 4, `${c.id} a wide car got ${deep.toFixed(1)} m in`); W.structs.delete(s.id);
  }
  assert(entered >= 4, `${entered} of 6 small cars got in`);
});

test('a garden in a cave can be built, and raiders come in through the mouth for it', () => {
  const { W, p, cmd } = solo({ seed: 'cave' }), pl = W.planets[0], c = pl.caves().find(c => c.nodes.some(n => n.r > 5)), n = c.nodes.find(n => n.r > 5), pos = c.point(n.x, n.z, n.f + 0.3), u = pl.upAt(pos, new Vector3()), quat = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), u);
  for (const [i, k] of [['wood', 200], ['stone', 200], ['scrap', 100], ['fiber', 60]]) p.inv[p.inv.findIndex(x => !x)] = { i, n: k }; p.pos.copy(pos); p.hot = 0; const err = cmd({ t: 'build', t2: 'foundation', m: 0, s: null, at: {}, pos: pos.toArray(), quat: quat.toArray() }); assert.equal(err, null); const s = [...W.structs.values()].at(-1);
  assert.match(String(cmd({ t: 'build', t2: 'rocketbase', m: 0, s: null, at: {}, pos: c.point(n.x + 3, n.z, n.f + 1.7).toArray(), quat: quat.toArray() })), /cave|metal|tech|unlock|Needs|need/i);
  assert.equal(cmd({ t: 'build', t2: 'planter', m: 0, s: s.id, at: { p: [0, 0, 0], r: 0, on: 'f:0,0,0' } }), null); const g = s.of('planter')[0]; g.pl = [0, 1, 2].map(() => ({ c: 'corn', g: 0.5 }));
  W.nextStrike = 1e12; p.immune = 1e12; W.t = 3 * DAY; W.t += untilNight(pl.localTime(s.pos, W.t)) - 1; const inside = new Set(); let eaten = false;
  for (let i = 0; i < 20 * 240 && !eaten; i++) { W.tick(0.05); for (const b of W.robots.values()) if (b.raid === s.id) { if (pl.caveOf(b.pos) === c) inside.add(b.id); } eaten = !s.pieces.has(g.id) || g.hp < PIECES.planter.hp || !g.pl || g.pl.some(x => !x); }
  assert(inside.size >= 1, 'raiders got in'); assert(eaten, 'and reached the garden');
});
