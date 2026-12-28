import { World } from '../../shared/world.js';
import { Vector3, Quaternion } from '../../vendor/three.core.min.js';
import { UP } from '../../shared/planet.js';
import { seatFoundation, LIFT } from '../../shared/place.js';
import { give, count } from '../../shared/inv.js';
import { TECH } from '../../shared/data.js';

export function game(opts = {}) {
  const W = new World({ settings: { seed: 'test', size: 'small', ...opts.settings }, ...opts });
  W.onError = e => { throw e; };
  return W;
}
export function player(W, key = 'a', name) {
  const box = []; const r = W.join(m => box.push(JSON.parse(JSON.stringify(m))), { key, name }); if (r.err) return r;
  const p = W.players.get(r.id); p.immune = 0; let n = 0;
  return { p, box, id: r.id, do: m => { const k = ++n; W.handle(r.id, { ...m, n: k }); const a = box.findLast(x => x.t === 'ack' && x.n === k); return a.err || a.r || null; }, give: (i, k = 1) => give(p.inv, i, k), has: i => count(p.inv, i) };
}
export const run = (W, sec, dt = 0.05) => { for (let t = 0; t < sec; t += dt) W.tick(dt); };
export const allTech = W => { W.tech.have = Object.keys(TECH); };
// Find a free, flat spot close to the player and stand there.
export function clearGround(W, a, r = 14) {
  const pl = W.planets[a.p.planet], d = new Vector3(), n = new Vector3(), home = W.start;
  for (let i = 0; i < 60000; i++) {
    d.randomDirection().multiplyScalar(0.25).add(a.p.planet ? n.set(0, 1, 0).multiplyScalar(0) : home).normalize(); const h = pl.hDir(d); if (pl.sea && (h < 2.5 || h > 25)) continue;
    if (pl.normalAt(d, n, 4).dot(d) < 0.994) continue; const pos = pl.pointOn(d, 0); let ok = true; pl.eachNear(pos, r, it => { if (it.r && it.pos.distanceTo(pos) < r) ok = false; }); if (!ok) continue; a.p.pos.copy(pos); return pos;
  } throw new Error('no clear ground');
}
export function place(W, a, t, x = {}) { // x: {s, at, m, pos, dist}
  const pl = W.planets[a.p.planet]; const m = { t: 'build', t2: t, m: x.m || 0, s: x.s ?? null, at: x.at || {} };
  if (m.s == null) {
    const u = pl.upAt(a.p.pos, new Vector3()), side = new Vector3(u.y, u.z, u.x).cross(u).normalize(); const pos = (x.pos || a.p.pos.clone().addScaledVector(side, x.dist ?? 3)).clone(); const up = pl.upAt(pos, new Vector3()), q = new Quaternion().setFromUnitVectors(UP, up);
    pl.pointOn(up.clone(), 0, pos); if (t === 'foundation') seatFoundation(pl, pos, q); else if (LIFT[t]) pos.addScaledVector(up, LIFT[t]); m.pos = pos.toArray(); m.quat = q.toArray();
  }
  const before = new Set(W.structs.keys()); const err = a.do(m); if (err) return { err };
  const s = m.s != null ? W.structs.get(m.s) : W.structs.get([...W.structs.keys()].find(k => !before.has(k))); return { s, p: [...s.pieces.values()].at(-1) };
}
