import test from 'node:test'; import assert from 'node:assert/strict'; import { Vector3 } from '../../vendor/three.core.min.js';
import { World } from '../../shared/world.js'; import { makePlanets } from '../../shared/planet.js';
// The biggest step in the ground over 30 cm, at many random spots.
const step = (gen, seeds, n) => { let worst = 0; const d = new Vector3(), e = new Vector3(), t = new Vector3(); let k = 7; const r = () => (k = (k * 16807) % 2147483647) / 2147483647 * 2 - 1; for (const s of seeds) for (const p of makePlanets(s, 'medium', gen)) for (let i = 0; i < n; i++) { d.set(r(), r(), r()).normalize(); e.copy(d).addScaledVector(t.set(r(), r(), r()).normalize(), 0.3 / p.R).normalize(); worst = Math.max(worst, Math.abs(p.hBase(d.x, d.y, d.z) - p.hBase(e.x, e.y, e.z))); } return worst; };
// Cave mouths are meant to be walls, so this looks at the land without them.
test('new worlds have no sheer walls in the ground', () => { const w = step(2, ['harrow', 'abc', 'x1', 'x2'], 40000); assert.ok(w < 1.2, `${w} m`); });
test('a saved world keeps the ground it was made with', () => {
  const W = new World({ settings: { seed: 'harrow', size: 'small' } }); assert.equal(W.settings.gen, 2); const s = JSON.parse(JSON.stringify(W.save())); assert.equal(new World({ save: s }).planets[0].gen, 2);
  delete s.settings.gen; const old = new World({ save: s }); assert.equal(old.planets[0].gen, 1); assert.equal(new World({ save: JSON.parse(JSON.stringify(old.save())) }).planets[0].gen, 1);
});
test('people start on clear ground with a view', () => {
  for (let i = 0; i < 12; i++) { const W = new World({ settings: { seed: `p${i}`, size: 'small' } }), r = W.join(() => {}, { key: 'a' }), p = W.players.get(r.id), pl = W.planets[0]; assert.ok(pl.hDir(pl.upAt(p.pos, new Vector3())) > 1); assert.ok(Math.abs(p.fwd.dot(pl.upAt(p.pos, new Vector3()))) < 0.01); pl.eachNear(p.pos, 12, it => { if (it.r) assert.ok(it.pos.distanceTo(p.pos) - it.r * it.scale > 2, `p${i} ${it.type}`); }); }
});
