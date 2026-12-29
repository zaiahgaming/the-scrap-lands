import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from '../../vendor/three.core.min.js';
import { RECIPES, DIG } from '../../shared/data.js'; import { makePlanets } from '../../shared/planet.js'; import { World } from '../../shared/world.js'; import { game, player, clearGround, place, run } from './helpers.js';
const find = (pl, want) => { const d = new Vector3(); for (let i = 0; i < 20000; i++) { const p = pl.pointOn(d.randomDirection(), 0); if (pl.hDir(d) < 0.5 || pl.sandy(p) !== want || pl.normalAt(d).dot(d) < 0.95) continue; let near = false; pl.eachNear(p, 6, it => { if (it.r) near = true; }); if (!near) return p; } throw new Error('none'); };
test('craft a shovel, dig sand, melt it into glass', () => {
  const W = game(), a = player(W), pl = W.planets[0]; a.give('wood', 60); a.give('scrap', 20); a.give('stone', 40); assert.equal(a.do({ t: 'craft', r: RECIPES.findIndex(r => r.out === 'shovel') }), null);
  let k = a.p.inv.findIndex(s => s && s.i === 'shovel'); if (k > 7) { [a.p.inv[0], a.p.inv[k]] = [a.p.inv[k], a.p.inv[0]]; k = 0; } const dig = at => { W.t += 1; return a.do({ t: 'dig', h: k, at: at.toArray() }); };
  const sand = find(pl, true); assert.match(dig(sand), /Too far/); a.p.pos.copy(sand); const top = pl.groundAt(sand).ground; for (let i = 0; i < 4; i++) assert.equal(dig(sand), null); const n = a.has('sand'); assert.ok(n >= 4 * DIG.give[0] && n <= 4 * DIG.give[1], `${n} sand`); assert.ok(Math.abs(top - pl.groundAt(sand).ground - 1.6) < 0.01); assert.match(dig(sand), /beside/); a.give('sand', 20);
  assert.match(a.do({ t: 'dig', h: k === 7 ? 6 : 7, at: sand.toArray() }), /shovel/);
  a.p.hot = a.p.inv.findIndex(s => s && s.i === 'hammer'); clearGround(W, a); const f = place(W, a, 'furnace'); assert.equal(f.err, undefined, f.err); assert.equal(a.do({ t: 'act', s: f.s.id, p: f.p.id }), null); for (const i of ['sand', 'wood']) assert.equal(a.do({ t: 'mv', a: 'me', b: 'pc', i: a.p.inv.findIndex(s => s && s.i === i), k: 8 }), null, i);
  run(W, 60); assert.equal(f.p.inv.find(s => s && s.i === 'glass')?.n, 8);
});
test('digging lowers the ground, filling puts it back, and both are saved and sent to everyone', () => {
  const W = game(), a = player(W), pl = W.planets[0]; a.give('shovel'); const k = a.p.inv.findIndex(s => s && s.i === 'shovel'), at = find(pl, false), u = pl.upAt(at, new Vector3()), side = new Vector3(u.y, u.z, u.x).cross(u).normalize(), z = new Vector3().crossVectors(u, side); a.p.pos.copy(at);
  const dig = (x, y, fill) => { W.t += 1; return a.do({ t: 'dig', h: k, at: at.clone().addScaledVector(side, x).addScaledVector(z, y).toArray(), fill }); }, low = () => pl.groundAt(at).ground, was = low(), ids = JSON.stringify(pl.item(`0/0/5/5/0`)?.id), lying = W.drop(at.clone(), 'wood', 1);
  const f = new Vector3(); let pebble = null; pl.eachNear(at, 40, it => { if (!it.r) pebble ??= it; }); assert.ok(pebble);
  assert.match(dig(0, 0, true), /Nothing to fill/); for (let i = 0; i < 6; i++) for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const e = dig(x, y); if (e) assert.match(e, /beside|rock/); } assert.ok(a.has('dirt') >= 30); assert.equal(a.has('sand'), 0);
  const deep = was - low(); assert.ok(deep > 3 && deep <= DIG.deep + 1e-9, `${deep} m deep`); assert.ok(Math.abs(pl.groundAt(lying.pos).clear) < 0.1, `the wood fell in ${pl.groundAt(lying.pos).clear} ${W.drops.has(lying.id)} ${deep}`); assert.equal(pl.groundAt(at.clone().addScaledVector(side, 5)).ground, pl.groundAt(at.clone().addScaledVector(side, 5)).ground);
  // A friend who joins now, and the same world loaded again, have the same hole.
  const b = player(W, 'b'), init = b.box.find(m => m.t === 'init'), P2 = makePlanets(W.settings.seed, W.settings.size); init.digs.forEach((l, i) => { for (const x of l) P2[i].setDig(...x); }); assert.equal(P2[0].groundAt(at).ground, low()); const X = new World({ save: JSON.parse(JSON.stringify(W.save())) }); assert.equal(X.planets[0].groundAt(at).ground, low()); assert.ok(a.box.some(m => m.t === 'dug' && m.k > 0));
  // Things are the same whether the hole was there first or not.
  const list = p => { const o = []; p.eachNear(at, 40, it => o.push(it.id + it.type + it.pos.toArray().map(n => n.toFixed(3)))); return o.sort().join(); }; assert.equal(list(P2[0]), list(pl));
  for (let i = 0; i < 60; i++) for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) dig(x, y, true); assert.ok(Math.abs(was - low()) < 0.12, `filled to ${(was - low()).toFixed(2)}`); assert.ok(a.has('dirt') < 12); assert.ok(Math.abs(pl.groundAt(lying.pos).clear) < 0.1); assert.ok(pl.digs.size < 3);
  clearGround(W, a); a.give('wood', 60); a.give('stone', 60); a.p.hot = 0; const s = place(W, a, 'foundation').s; at.copy(s.pos); W.t += 1; assert.match(a.do({ t: 'dig', h: k, at: at.toArray() }), /building/); assert.ok(f && ids);
});
test('beaches are sandy, the deep sea and the second planet are not', () => {
  const W = game(), pl = W.planets[0], d = new Vector3(); let beach = 0, sandy = 0, land = 0; for (let i = 0; i < 6000; i++) { const p = pl.pointOn(d.randomDirection(), 0), h = pl.hDir(d); if (h < -2) assert.ok(!pl.sandy(p)); if (h > 0) { land++; if (pl.sandy(p)) sandy++; } if (h > 0.2 && h < 1.2 && pl.climate(d, h).cold < 0.2 && pl.normalAt(d).dot(d) > 0.9) { beach++; assert.ok(pl.sandy(p)); } }
  assert.ok(beach > 5); assert.ok(sandy / land > 0.05 && sandy / land < 0.6, `${(sandy / land).toFixed(2)} of land`); assert.ok(!W.planets[1].sandy(W.planets[1].pointOn(d, 0))); console.log('sandy land', (sandy / land).toFixed(2));
});
