import test from 'node:test'; import assert from 'node:assert/strict'; import { register } from 'node:module'; import * as T from '../../vendor/three.core.min.js';
import { spawnRobot } from '../../shared/robots.js'; import { game, player, clearGround } from './helpers.js';
const { Vector3 } = T;
// The page finds 'three' through its import map; do the same here.
const core = new URL('../../vendor/three.core.min.js', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, n) => s === 'three' ? { url: ${JSON.stringify(core)}, shortCircuit: true } : n(s, c);`)}`);
const { makeRig, animate } = await import('../../client/rigs.js');
const sole = (o, s) => o.rig.p[`foot${s}`].localToWorld(new T.Vector3(0, -0.07, 0));
for (const [kind, speed] of [['person', 4.4], ['person', 7.2], ['gunner', 2.8], ['brute', 2.1], ['scrapbot', 5.4]]) test(`${kind} at ${speed} m/s keeps planted feet planted`, () => {
  const o = makeRig(kind, new T.MeshBasicMaterial(), '#777777'), dt = 1 / 60; let slip = 0, n = 0, low = 0, high = 0, prev = null; for (let i = 0; i < 400; i++) { o.position.z -= speed * dt; animate(o, { speed }, dt); o.updateMatrixWorld(true); const f = ['L', 'R'].map(s => sole(o, s)); if (i > 100) { const k = f[0].y < f[1].y ? 0 : 1; low = Math.min(low, f[0].y, f[1].y); high = Math.max(high, f[0].y); if (prev && f[k].y < 0.012) { slip += Math.abs(f[k].z - prev[k].z) / dt; n++; } } prev = f; }
  assert.ok(slip / n < speed * 0.2, `foot slides at ${(slip / n).toFixed(2)} m/s`); assert.ok(low > -0.06, `foot sinks ${low.toFixed(2)} m`);
  assert.ok(high > 0.04 && n > 40, 'feet lift and land');
});
test('a brute shows its blow first, and stepping back avoids it', () => {
  for (const dodge of [false, true]) {
    const W = game(), a = player(W), p = a.p, seen = []; clearGround(W, a, 9); W.t += 300; const pl = W.planets[0], u = pl.upAt(p.pos, new Vector3()); p.fwd.set(u.y, u.z, u.x).cross(u).normalize(); const f = W.conns.get(p.id); W.conns.set(p.id, m => { if (m.t === 'fx' && (m.k === 'wind' || m.k === 'slam')) seen.push([m.k, W.t]); f(m); });
    p.immune = 0; p.hp = 100; const b = spawnRobot(W, 'brute', p.pos.clone().addScaledVector(p.fwd, 1.9).addScaledVector(u, 0.1), { planet: 0 }); b.mad = p.id; let hurt = false;
    for (let i = 0; i < 160 && !seen.some(x => x[0] === 'slam'); i++) { if (dodge && seen.some(x => x[0] === 'wind')) p.pos.copy(b.pos).addScaledVector(p.fwd, -5); W.tick(0.05); if (p.hp < 90) hurt = true; }
    assert.deepEqual(seen.map(x => x[0]), ['wind', 'slam']); assert.ok(seen[1][1] - seen[0][1] > 0.5, 'enough warning'); assert.equal(hurt, !dodge);
  }
});
