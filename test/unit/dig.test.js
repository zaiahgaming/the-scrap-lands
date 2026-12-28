import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from '../../vendor/three.core.min.js';
import { RECIPES, DIG } from '../../shared/data.js'; import { game, player, clearGround, place, run } from './helpers.js';
const find = (pl, want) => { const d = new Vector3(); for (let i = 0; i < 20000; i++) { const p = pl.pointOn(d.randomDirection(), 0); if (pl.hDir(d) > 0.5 && pl.sandy(p) === want) return p; } throw new Error('none'); };
test('craft a shovel, dig sand, melt it into glass', () => {
  const W = game(), a = player(W), pl = W.planets[0]; a.give('wood', 60); a.give('scrap', 20); a.give('stone', 40); assert.equal(a.do({ t: 'craft', r: RECIPES.findIndex(r => r.out === 'shovel') }), null);
  let k = a.p.inv.findIndex(s => s && s.i === 'shovel'); if (k > 7) { [a.p.inv[0], a.p.inv[k]] = [a.p.inv[k], a.p.inv[0]]; k = 0; } const dig = at => { W.t += 1; return a.do({ t: 'dig', h: k, at: at.toArray() }); };
  const dirt = find(pl, false); a.p.pos.copy(dirt); assert.match(dig(dirt), /No sand/); assert.equal(a.has('sand'), 0);
  const sand = find(pl, true); assert.match(dig(sand), /Too far/); a.p.pos.copy(sand); for (let i = 0; i < DIG.max; i++) assert.equal(dig(sand), null); const n = a.has('sand'); assert.ok(n >= DIG.max * DIG.give[0] && n <= DIG.max * DIG.give[1], `${n} sand`); assert.match(dig(sand), /dug out/); W.t += DIG.back + 5; assert.equal(dig(sand), null);
  assert.match(a.do({ t: 'dig', h: k === 7 ? 6 : 7, at: sand.toArray() }), /shovel/);
  a.p.hot = a.p.inv.findIndex(s => s && s.i === 'hammer'); clearGround(W, a); const f = place(W, a, 'furnace'); assert.equal(f.err, undefined, f.err); assert.equal(a.do({ t: 'act', s: f.s.id, p: f.p.id }), null); for (const i of ['sand', 'wood']) assert.equal(a.do({ t: 'mv', a: 'me', b: 'pc', i: a.p.inv.findIndex(s => s && s.i === i), k: 8 }), null, i);
  run(W, 60); assert.equal(f.p.inv.find(s => s && s.i === 'glass')?.n, 8);
});
test('beaches are sandy, the deep sea and the second planet are not', () => {
  const W = game(), pl = W.planets[0], d = new Vector3(); let beach = 0, sandy = 0, land = 0; for (let i = 0; i < 6000; i++) { const p = pl.pointOn(d.randomDirection(), 0), h = pl.hDir(d); if (h < -2) assert.ok(!pl.sandy(p)); if (h > 0) { land++; if (pl.sandy(p)) sandy++; } if (h > 0.2 && h < 1.2 && pl.climate(d, h).cold < 0.2 && pl.normalAt(d).dot(d) > 0.9) { beach++; assert.ok(pl.sandy(p)); } }
  assert.ok(beach > 5); assert.ok(sandy / land > 0.05 && sandy / land < 0.6, `${(sandy / land).toFixed(2)} of land`); assert.ok(!W.planets[1].sandy(W.planets[1].pointOn(d, 0))); console.log('sandy land', (sandy / land).toFixed(2));
});
