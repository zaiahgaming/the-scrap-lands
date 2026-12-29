// Rules for where a building piece may go. The client uses this for the preview, the host to decide.
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { PIECES, S, H, ROOTS, DIG } from './data.js';
import { girth, GIANT } from './planet.js';
import { slotKey, supportedAt, freeClash, pushSphere, rayStructs } from './structure.js';

const v = new Vector3(), w = new Vector3(), up = new Vector3(), q = new Quaternion();
export const LIFT = { carbase: 0.95, hull: 0.35, rocketbase: 1.68 };

// spec: {t, m, s: structure id or null, at: slot fields, pos, quat, tree}
export function checkPlace(env, spec) {
  const d = PIECES[spec.t]; if (!d) return 'Unknown piece';
  const at = spec.at || {};
  if (spec.s != null) {
    const s = env.structs.get(spec.s); if (!s) return 'That building is gone';
    if (s.pieces.size >= 1500) return 'This building has reached its size limit';
    const p = { id: -1, t: spec.t, ...at };
    if (d.slot === 'free') {
      if (!inBounds(p.p)) return 'Too far away';
      if ((spec.t === 'drill' || spec.t === 'furnace' || spec.t === 'windmill') && s.mobile && spec.t === 'drill') return 'Drills need solid ground, not a vehicle';
      if (spec.t === 'seat' && !s.mobile) return 'Seats go on a car, boat or rocket';
      if ((spec.t === 'booster') && s.kind !== 'car' && s.kind !== 'boat') return 'Motors go on a car or boat';
      if (p.on && !s.slots.has(p.on)) return 'Nothing to stand on';
      return freeClash(s, p) ? 'Something is in the way' : null;
    }
    if (![p.x, p.y, p.z].every(n => Number.isInteger(n) && Math.abs(n) < 60)) return 'Too far away';
    if (s.mobile && (Math.abs(p.x) > 6 || Math.abs(p.z) > 6 || p.y > 5)) return 'Too big for one vehicle';
    if (s.has(slotKey(p))) return 'Something is already there';
    if (spec.t === 'propeller' && s.kind !== 'boat') return 'Goes on the back of a boat hull';
    if (d.rocket && s.kind !== 'rocket') return 'Goes on a rocket';
    if ((d.slot === 'wheel') && s.kind !== 'car') return 'Goes on a vehicle foundation';
    if (d.root === 'base' && spec.t === 'foundation' && !s.mobile) { const e = groundFit(env, s, p); if (e) return e; }
    if (d.slot === 'floor' && !s.mobile) { let bad = false; s.toWorld(v.set(p.x * S, p.y * H, p.z * S), v); for (const g of env.planets[s.planet].giants()) if (!bad && g.pos.distanceToSquared(v) < 4900 && !env.gone(g.id)) { w.copy(v).sub(g.pos); const al = w.dot(g.dir); if (al < 60 && w.addScaledVector(g.dir, -al).length() < girth(g, al) * 0.75) bad = true; } if (bad) return 'The trunk is in the way'; }
    if (spec.t === 'treeplat' && s.tree) { const tree = env.planets[s.planet].item(s.tree); if (!tree || tree.type !== 'giant') return 'Aim at a tree trunk'; s.toWorld(v.set(p.x * S, 0, p.z * S), v).sub(tree.pos); const al = v.dot(tree.dir); if (v.addScaledVector(tree.dir, -al).length() > girth(tree, al) + S * 3) return 'Too far from the trunk'; }
    if (!s.mobile && s.kind === 'base') { const e = headroom(env.planets[s.planet], s.piecePos(p, v, d.slot === 'edge' ? 1 : 0.3)); if (e) return e; }
    return supportedAt(s, p);
  }
  // Starting something new
  const pos = v.fromArray(spec.pos), planet = env.planets[spec.planet | 0]; planet.upAt(pos, up);
  w.set(0, 1, 0).applyQuaternion(q.fromArray(spec.quat)); if (w.dot(up) < 0.97) return 'Not level';
  const g = planet.groundAt(pos), p0 = pos.clone(), u0 = up.clone();
  if (spec.t === 'treeplat') {
    const tree = spec.tree && planet.item(spec.tree); if (!tree || tree.kind !== 'tree' || env.gone(tree.id)) return 'Aim at a tree trunk';
    if (g.clear < 1.4) return 'Aim higher up the trunk'; const big = tree.type === 'giant'; if (g.clear > (big ? GIANT.deck : 4.4) * tree.scale) return 'Aim lower on the trunk';
    v.copy(p0).sub(tree.pos); const al = v.dot(u0); v.addScaledVector(u0, -al); if (big ? Math.abs(v.length() - deckAt(tree, al)) > 0.3 : v.length() > 0.4) return 'Aim at a tree trunk';
    return pushSphere(env.structs.values(), p0.clone(), 1) ? 'Something is in the way' : null;
  }
  if (!ROOTS[spec.t] && d.slot !== 'free') return d.slot === 'edge' || d.slot === 'floor' ? 'Aim at a building. Start with a foundation' : 'Aim at a building it can attach to';
  if (spec.t === 'seat' || spec.t === 'booster') return 'Goes on a vehicle';
  const wet = planet.sea && g.ground < -0.3;
  if (spec.t === 'hull') { if (!planet.sea || g.ground > 1.6) return 'Boats start on or right beside water'; }
  else if (wet && g.ground < -1.4) return 'The water is too deep here';
  if (g.clear < -1.6 || g.clear > (spec.t === 'hull' ? 60 : 3.4)) return 'Needs solid ground';
  if (g.cave && ['carbase', 'hull', 'rocketbase'].includes(spec.t)) return 'There is no room for that in a cave'; { const e = headroom(planet, w.copy(p0).addScaledVector(u0, d.slot === 'free' ? d.size[1] * 0.9 : 1)); if (e) return e; }
  if (d.slot === 'free') {
    const flat = planet.slopeAt(p0, w, 0.8).dot(u0); if (flat < 0.82) return 'Too steep here';
    if (pushSphere(env.structs.values(), p0.clone().addScaledVector(u0, 0.75), Math.min(0.6, d.size[0] / 2))) return 'Something is in the way';
  } else {
    let lo = 1e9, hi = -1e9; q.fromArray(spec.quat);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { v.set(x * S / 2, 0, z * S / 2).applyQuaternion(q).add(p0); const c = planet.groundAt(v).clear; lo = Math.min(lo, c); hi = Math.max(hi, c); }
    if (spec.t !== 'hull' && hi - lo > (spec.t === 'foundation' ? 1.5 : 1)) return 'Too steep here';
    if (spec.t === 'foundation' && lo < -0.05) return 'The ground is in the way';
    if (pushSphere(env.structs.values(), p0.clone().addScaledVector(u0, 0.9), 0.85)) return 'Too close to something else';
  }
  return treeNear(env, planet, p0, u0, d.slot === 'free' ? 0.5 : 1.35);
}
// Inside a cave, a piece has to fit under the roof and between the walls.
const headroom = (planet, at) => { const g = planet.groundAt(at); return g.cave && (g.roof - g.alt < 0.05 || g.u > 1.02) ? 'The rock is in the way' : null; };
// A platform on a giant tree sits against the bark: how far its middle is from the middle of the trunk.
export const deckAt = (tree, y) => girth(tree, y) + S / 2 - 0.12;
const inBounds = p => Array.isArray(p) && p.length === 3 && p.every(n => Number.isFinite(n) && Math.abs(n) < 150);

function treeNear(env, planet, pos, u, r) {
  let bad = null;
  planet.eachNear(pos, 6, it => {
    if (bad || !it.r || env.gone(it.id)) return; const a = new Vector3().copy(it.pos).sub(pos); a.addScaledVector(u, -a.dot(u));
    if (a.length() < r + (it.type === 'giant' ? girth(it, 1) : it.r * it.scale * (it.kind === 'tree' ? 0.6 : 0.8))) bad = it.kind === 'tree' ? 'A tree is in the way' : 'A rock is in the way';
  });
  return bad;
}
function groundFit(env, s, p) {
  const planet = env.planets[s.planet]; let lo = 1e9, hi = -1e9;
  for (const x of [-1, 1]) for (const z of [-1, 1]) { s.toWorld(v.set((p.x + x / 2) * S, 0, (p.z + z / 2) * S), v); const c = planet.groundAt(v).clear; lo = Math.min(lo, c); hi = Math.max(hi, c); }
  if (lo < -0.6) return 'The ground is in the way'; if (hi > 4.5) return 'Too high above the ground here';
  s.toWorld(v.set(p.x * S, 0, p.z * S), v); return treeNear(env, planet, v.clone(), planet.upAt(v, new Vector3()), 1.3);
}

// Height for a new foundation so that it clears its highest corner.
export function seatFoundation(planet, pos, quat) {
  let hi = -1e9; const u = planet.upAt(pos, new Vector3());
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) { v.set(x * S / 2, 0, z * S / 2).applyQuaternion(quat).add(pos); hi = Math.max(hi, -planet.groundAt(v).clear); }
  return pos.addScaledVector(u, hi + 0.1);
}
// May the shovel work here? Says why not. `at` is on the ground.
export function checkDig(env, planet, at, fill) {
  if (planet.caveOf(at)) return 'Solid rock. A shovel is no use here';
  const d = planet.upAt(at, new Vector3()), base = planet.hBase(d.x, d.y, d.z), down = planet.sunk(d.x, d.y, d.z);
  if (fill) { if (down < 0.06) return 'Nothing to fill in here'; }
  else {
    if (planet.sea && base < -1.2) return 'Too deep under water to dig'; if (down > DIG.deep - 0.1) return 'Solid rock. This is as deep as it goes';
    if (planet.hollow(d)) return 'Rock. There is a cave under here';
    const o = planet.digs.get(planet.digNear(d.x, d.y, d.z, 0.75)); if (o && o.k > DIG.steep - 0.05) return 'Too narrow. Dig beside it to go deeper';
    const was = planet.raw; planet.raw = true; const flat = planet.normalAt(d, w).dot(d); planet.raw = was; if (flat < 0.72) return 'Too steep and rocky to dig';
    const bad = treeNear(env, planet, at, d, 0.7); if (bad) return bad;
  }
  // Ground that holds a building up stays as it is.
  for (const s of env.structs.values()) if (!s.mobile && s.pos.distanceTo(at) < s.radius + 4) for (const p of s.pieces.values()) { const sl = PIECES[p.t].slot; if (sl !== 'floor' && sl !== 'free') continue; s.piecePos(p, v).sub(at); const al = v.dot(d); if (al > 4 || al < -4) continue; if (v.addScaledVector(d, -al).length() < (sl === 'floor' ? S * 0.6 : 0.6) + DIG.r * 0.8) return 'Too close to a building'; }
  return null;
}
export { rayStructs };
