import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '../../vendor/three.core.min.js';
import { makePlanets } from '../../shared/planet.js';

const all = [["harrow", "medium", 1], ["q7", "small", 1]].flatMap(a => makePlanets(...a)).flatMap(p => p.caves().map(c => [p, c]));
test('the rock over a cave is thick enough, and nothing can be pushed out through a wall', () => {
  const g = {}, q = new Vector3(), last = new Vector3();
  for (const [p, c] of all) for (const n of c.nodes) for (let a = 0; a < 6.28; a += 0.4) {
    if (n.x < c.tm + 1) continue; q.copy(c.point(n.x, n.z, n.f + 0.1)); const t = new Vector3().copy(c.X).multiplyScalar(Math.cos(a)).addScaledVector(c.Z, Math.sin(a));
    for (let i = 0; i < 70; i++) { last.copy(q); q.addScaledVector(t, 0.3); p.keepIn(q, 1.75); p.groundAt(q, g); if (!g.cave) { const o = c.local(p.upAt(q, new Vector3()), {}); assert(o.x <= c.tm + 0.1, `${c.id} came out through a wall at ${o.x.toFixed(1)}`); break; } assert(p.hDir(p.upAt(q, new Vector3())) - g.roof > 0.4, `${c.id} thin roof`); q.addScaledVector(p.upAt(q, new Vector3()), -g.clear); if (q.distanceTo(last) < 0.01) break; }
  }
});
