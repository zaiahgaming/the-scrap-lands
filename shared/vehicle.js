// Physics for cars, boats and rockets. The same code runs for the driver and on the host.
import { Vector3, Quaternion } from '../vendor/three.core.min.js';
import { PIECES, S } from './data.js';
import { gravityAt, UP, girth, GIANT } from './planet.js';
import { pieceLocal, pushSphere, rayStructs } from './structure.js';

const V = () => new Vector3();
const F = V(), T = V(), up = V(), fwd = V(), right = V(), p = V(), r = V(), v = V(), f = V(), g = V(), a = V(), b = V(), c = V(), gn = V(), com = V(), des = V();
const q = new Quaternion(), dq = new Quaternion();
const MASS = { carbase: 260, hull: 170, rocketbase: 520, wheel: 40, gasengine: 300, ionengine: 260, booster: 90, fueltank: 90, battery: 80, seat: 25, nosecone: 90 };
const TIER_MASS = [55, 80, 45];

export function phys(s) {
  if (s.phys_) return s.phys_;
  let m = 0; const cm = V(), wheels = [], cells = [], engines = [], props = []; const L = {};
  let boost = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const pc of s.pieces.values()) {
    const d = PIECES[pc.t], w = MASS[pc.t] || (d.units ? TIER_MASS[pc.m | 0] : 45); pieceLocal(pc, L);
    m += w; cm.addScaledVector(L.pos, w);
    if (pc.t === 'wheel') wheels.push({ p: L.pos.clone(), side: pc.d, id: pc.id, rest: 0.55, comp: 0, spin: 0 });
    if (d.root) { cells.push(L.pos.clone()); x0 = Math.min(x0, L.pos.x); x1 = Math.max(x1, L.pos.x); z0 = Math.min(z0, L.pos.z); z1 = Math.max(z1, L.pos.z); }
    if (d.slot === 'under') engines.push(pc); if (pc.t === 'propeller') props.push(L.pos.clone()); if (pc.t === 'booster') boost++;
  }
  cm.multiplyScalar(1 / m); cm.y = s.kind === 'rocket' ? 0.3 : -0.25;
  const sx = (x1 - x0 + S) / 2, sz = (z1 - z0 + S) / 2, rad2 = Math.max(3.2, sx * sx + sz * sz);
  const foot = [], fy = s.kind === 'rocket' ? -1.62 : s.kind === 'boat' ? -0.7 : -0.34;
  for (const x of [x0 - S / 2 + 0.1, x1 + S / 2 - 0.1]) for (const z of [z0 - S / 2 + 0.1, z1 + S / 2 - 0.1]) foot.push(new Vector3(x, fy, z));
  return s.phys_ = { m, com: cm, I: 0.36 * m * rad2, wheels, cells, engines, props, boost, foot, nose: s.of('nosecone').length };
}

// Fuel and thrust available right now.
export function rocketPower(s) {
  const P = phys(s); let gas = 0, ion = 0, fuel = 0, fuelMax = 0, ch = 0, chMax = 0;
  for (const e of P.engines) e.t === 'gasengine' ? gas++ : ion++;
  for (const t of s.of('fueltank')) { fuel += t.fl ? t.fl.fuel : 0; fuelMax += 300; }
  for (const t of s.of('battery')) { ch += t.ch || 0; chMax += 400; }
  if (s.tank) { fuel = s.tank[0]; fuelMax = s.tank[1]; ch = s.tank[2]; chMax = s.tank[3]; } // host's numbers, on a client
  const thrust = (fuel > 0.01 ? gas * PIECES.gasengine.thrust : 0) + (ch > 0.01 ? ion * PIECES.ionengine.thrust : 0);
  return { gas, ion, fuel, fuelMax, ch, chMax, thrust, twr: thrust / (P.m * 9.8), full: gas * PIECES.gasengine.thrust + ion * PIECES.ionengine.thrust };
}

const wrapped = {};
export function stepVehicle(s, inp, env, dt) {
  const n = Math.max(1, Math.min(6, Math.ceil(dt / 0.0171))), h = dt / n;
  for (let i = 0; i < n; i++) sub(s, inp, env, h);
}

function sub(s, inp, env, dt) {
  const P = phys(s), m = P.m, planet = gravityAt(env.planets, s.pos, g);
  s.planet = planet.index;
  F.copy(g).multiplyScalar(m); T.set(0, 0, 0);
  up.copy(UP).applyQuaternion(s.quat); fwd.set(0, 0, -1).applyQuaternion(s.quat); right.set(1, 0, 0).applyQuaternion(s.quat);
  com.copy(P.com).applyQuaternion(s.quat).add(s.pos);
  const pup = a.copy(s.pos).sub(planet.center); const alt = pup.length() - planet.R; pup.normalize(); const PU = c.copy(pup).clone();
  const near = alt < 110;
  const speed = s.vel.dot(fwd);
  s.grounded = 0;
  const apply = (at, force) => { F.add(force); r.copy(at).sub(com); T.add(r.cross(force)); };
  const vAt = (at, out) => out.copy(at).sub(com).cross(s.ang).negate().add(s.vel);

  // Air and water drag
  const airD = planet.air ? Math.max(0, 1 - alt / 400) : 0;
  F.addScaledVector(s.vel, -m * (0.012 + 0.0012 * s.vel.length() * (P.nose ? 0.5 : 1)) * airD);

  if (s.kind === 'car' && near) {
    const wn = P.wheels.length, drive = inp.f || 0, top = (P.boost ? 27 : 18) * (drive < 0 ? 0.45 : 1), acc = P.boost ? 9 : 6;
    for (const w of P.wheels) {
      s.toWorld(w.p, p); const wr = 0.45;
      const gr = planet.groundAt(p, wrapped); let clear = gr.clear, nrm = null;
      if (env.structs.length) { const hit = rayStructs(env.structs, b.copy(p).addScaledVector(PU, 0.8), v.copy(PU).negate(), 2.2, s, floorish); if (hit && hit.t - 0.8 < clear) { clear = hit.t - 0.8; nrm = hit.n; } }
      const len = clear - wr, comp = w.rest - 0.32 - len;     // spring squash; small numbers = on the ground
      w.comp = Math.max(-0.2, Math.min(0.3, comp)); const wet = planet.sea && gr.alt < -0.5;
      if (comp > -0.12) {
        s.grounded++;
        if (!nrm) nrm = planet.slopeAt(p, gn, 1.2);
        vAt(p, v); const vn = v.dot(nrm), load = m / wn;
        let N = load * (9.8 + (comp) * 78 - vn * 9); if (N < 0) N = 0; N = Math.min(N, load * 70);
        f.copy(nrm).multiplyScalar(N);
        const front = w.p.z < P.com.z - 0.1, back = w.p.z > P.com.z + 0.1, steer = (inp.s || 0) * 0.55 / (1 + Math.abs(speed) * 0.045);
        const ang = front ? -steer : back && P.wheels.length > 2 ? 0 : -steer;
        const wf = b.copy(fwd).applyAxisAngle(up, ang); wf.addScaledVector(nrm, -wf.dot(nrm)).normalize();
        const wl = a.copy(nrm).cross(wf);
        const vf = v.dot(wf), vl = v.dot(wl); w.spin += vf / wr * dt; w.steer = ang;
        let fx = 0; if (!wet) fx = drive * load * acc * Math.max(0, 1 - (vf * Math.sign(drive || 1)) / top);
        fx -= vf * load * (inp.brake ? 5 : drive ? 0.06 : inp.driven ? 0.45 : 6);
        const grip = 11 * load; fx = Math.max(-grip, Math.min(grip, fx)); const fl = Math.max(-grip, Math.min(grip, -vl * load * 8));
        f.addScaledVector(wf, fx).addScaledVector(wl, fl); apply(p, f);
      }
    }
    // Keep it from ending up on its roof.
    const tilt = up.dot(PU); if (tilt < 0.75 && (inp.driven || s.grounded === 0)) { a.copy(up).cross(PU); T.addScaledVector(a, P.I * (tilt < 0.3 ? 14 : 5)); }
    T.addScaledVector(s.ang, -P.I * (s.grounded ? 1.6 : 0.5));
  }
  if (planet.sea && alt < 6) {
    if (s.kind === 'boat') {
      const cells = P.cells, k = cells.length * 4; let wetN = 0;
      for (const cell of cells) for (let i = 0; i < 4; i++) {
        p.set(cell.x + (i & 1 ? 1.05 : -1.05), -0.7, cell.z + (i & 2 ? 1.05 : -1.05)); s.toWorld(p, p);
        const d = planet.R - p.distanceTo(planet.center); if (d <= 0) continue; wetN++;
        vAt(p, v); const vu = v.dot(PU); f.copy(PU).multiplyScalar(m / k * (Math.min(d, 1.1) * 28 - vu * 5)); apply(p, f);
      }
      const wet = wetN / k; s.wet = wet;
      if (wet > 0) {
        const vl = s.vel.dot(right); F.addScaledVector(right, -vl * m * 1.5 * wet); F.addScaledVector(fwd, -speed * m * 0.16 * wet);
        T.addScaledVector(s.ang, -P.I * 1.9 * wet);
        const pr = P.props.length, drive = inp.f || 0;
        if (pr) { const top = P.boost ? 21 : 13, acc = Math.min(7, 2.6 + pr * 1.2 + P.boost); F.addScaledVector(fwd, drive * m * acc * Math.max(0, 1 - speed * Math.sign(drive || 1) / top) * wet + speed * m * 0.16 * wet * Math.abs(drive)); }
        T.addScaledVector(up, -(inp.s || 0) * P.I * 1.5 * wet * (pr ? 0.35 + Math.min(1, Math.abs(speed) / 5) : 0.3));
        a.copy(up).cross(PU); T.addScaledVector(a, P.I * 3 * wet);
        if (inp.brake) F.addScaledVector(s.vel, -m * 0.8 * wet);
      }
    } else if (s.kind === 'rocket') { // a rocket floats, upright, with its door just above the water
      const d = Math.min(1.6, 0.9 - alt); if (d > 0) { F.addScaledVector(PU, m * (d * 11 - s.vel.dot(PU) * 3)); F.addScaledVector(s.vel, -m * 0.9 * Math.min(1, d)); a.copy(up).cross(PU); T.addScaledVector(a, P.I * 4).addScaledVector(s.ang, -P.I * 2); }
    } else if (alt < 0.4) { F.addScaledVector(s.vel, -m * 1.4); T.addScaledVector(s.ang, -P.I * 2); F.addScaledVector(PU, m * 4.5 * Math.min(1, -alt + 0.4)); }
  }
  if (s.kind === 'rocket') rocket(s, P, inp, env, dt, planet, alt, PU, m);

  // Body touching the ground
  if (near) for (const ft of P.foot) {
    s.toWorld(ft, p); const gr = planet.groundAt(p, wrapped); let pen = -gr.clear, nrm = PU;
    if (env.structs.length && s.kind === 'rocket') { const hit = rayStructs(env.structs, b.copy(p).addScaledVector(PU, 1.2), v.copy(PU).negate(), 1.2, s, floorish); if (hit) { pen = Math.max(pen, 1.2 - hit.t); } }
    if (pen > 0) {
      s.grounded++; vAt(p, v); const vn = v.dot(nrm); const k = m / 4;
      const N = Math.max(0, k * (Math.min(pen, 1.2) * 190 - vn * 13)); f.copy(nrm).multiplyScalar(N);
      v.addScaledVector(nrm, -vn); const fr = Math.min(N * 0.8, v.length() * k * 9); if (v.lengthSq() > 1e-6) f.addScaledVector(v.normalize(), -fr); apply(p, f);
      if (pen > 1.2) s.pos.addScaledVector(PU, (pen - 1.2) * 0.5);
    }
  }
  s.vel.addScaledVector(F, dt / m); s.ang.addScaledVector(T, dt / P.I);
  const w = s.ang.length(); if (w > 5) s.ang.multiplyScalar(5 / w);
  if (!Number.isFinite(s.vel.x + s.ang.x)) { s.vel.set(0, 0, 0); s.ang.set(0, 0, 0); }
  // Turn about the centre of mass.
  if (w > 1e-5) {
    dq.setFromAxisAngle(a.copy(s.ang).normalize(), Math.min(w, 5) * dt);
    r.copy(com).sub(s.pos); s.quat.premultiply(dq).normalize(); b.copy(r).applyQuaternion(dq); s.pos.add(r).sub(b);
  }
  s.pos.addScaledVector(s.vel, dt);
  if (near && planet.nearCave(s.pos)) walls(s, P, planet);

  // Other buildings and trees
  if (near && s.vel.lengthSq() > 0.01) {
    for (const cell of P.cells) {
      p.copy(cell); p.y += 0.75; s.toWorld(p, p); b.copy(p); const ns = [];
      if (env.structs.length && pushSphere(env.structs, p, 1.05, { skip: s, normal: ns })) bump(s, p, b, ns);
      if (env.trees) for (const t of env.trees(s)) {
        v.copy(p).sub(t.pos); const al = v.dot(PU); if (al < -2 || al > (t.type === 'giant' ? GIANT.tall * 0.9 : 6)) continue; v.addScaledVector(PU, -al); const d = v.length(), rr = 1.05 + girth(t, al); if (d < rr && d > 1e-3) { v.multiplyScalar(1 / d); b.copy(p); p.addScaledVector(v, rr - d); bump(s, p, b, [v.clone()]); }
      }
    }
  }
}
// The walls and roof of a cave stop a vehicle. One too wide for the way in stays outside.
function walls(s, P, planet) {
  const way = V(); let hits = 0, c = null; const n = V(), at = V(), all = V(), ns = [];
  for (const ft of P.foot) for (const y of [0.4, 2]) { at.copy(ft); at.y += y; s.toWorld(at, at); const g = planet.groundAt(at, wrapped); if (!g.cave) continue; const cv = g.cave, was = at.clone(); if (!planet.keepIn(at, 0.1, n.set(0, 0, 0))) continue; c = cv; hits++; at.sub(was); if (at.lengthSq() > all.lengthSq()) all.copy(at); if (n.lengthSq()) { for (const o of ns) if (o.dot(n) < -0.3) way.copy(cv.X).negate(); ns.push(n.clone()); } }
  if (!hits) return; if (way.lengthSq()) { ns.length = 0; ns.push(way.clone()); all.copy(way).multiplyScalar(0.12); } const was = s.pos.clone(); s.pos.add(all); bump(s, s.pos.clone(), s.pos.clone(), ns); if (all.dot(s.vel) < 0) { all.normalize(); s.vel.addScaledVector(all, -all.dot(s.vel)); }
}
const floorish = b2 => PIECES[b2.p.t].slot === 'floor' || PIECES[b2.p.t].slot === 'stairs';
function bump(s, now, was, ns) {
  s.pos.add(now).sub(was);
  for (const n of ns) { const vn = s.vel.dot(n); if (vn < 0) { s.hitSpeed = Math.max(s.hitSpeed || 0, -vn); s.vel.addScaledVector(n, -vn * 1.15); } }
  s.ang.multiplyScalar(0.9);
}

function rocket(s, P, inp, env, dt, planet, alt, PU, m) {
  const R = rocketPower(s), flying = !s.grounded_; s.grounded_ = false;
  const damp = env.hard ? 0.35 : 2.6; T.addScaledVector(s.ang, -P.I * damp);
  let use = 0; const maxA = R.thrust / m; s.burn = 0;
  const floor = planet.hDir(p.copy(s.pos).sub(planet.center).normalize()), ground = alt - (planet.sea ? Math.max(floor, 0) : floor);
  const landed = ground < 2.2 && s.vel.length() < 1.2;
  if (landed && !(planet.sea && floor < 0.5)) { const o = s.pads[planet.index]; if (!o || (PU.x - o[0]) ** 2 + (PU.y - o[1]) ** 2 + (PU.z - o[2]) ** 2 > (1.5 / planet.R) ** 2) s.pads[planet.index] = [PU.x, PU.y, PU.z]; }
  if (env.hard && !inp.auto) {
    const thr = Math.max(0, Math.min(1, inp.thr || 0));
    F.addScaledVector(up, R.thrust * thr); use = thr;
    if (inp.driven) { T.addScaledVector(right, -(inp.f || 0) * P.I * 1.1); T.addScaledVector(up, -(inp.s || 0) * P.I * 1.1); T.addScaledVector(fwd, (inp.roll || 0) * P.I * 1.1); }
  } else if (maxA > 0 && (inp.driven || inp.auto || !landed)) {
    // Flight assist: ask for a speed and the thrusters work out the rest.
    const other = env.planets[1 - planet.index]; des.set(0, 0, 0);
    let face = null;
    if (inp.auto) {
      const tgt = env.planets[inp.auto.to]; a.copy(s.pos).sub(tgt.center); const dist = a.length() - tgt.R;
      const mine = planet.index === inp.auto.to;
      if (!mine && ground < 260) { des.copy(PU).multiplyScalar(20 + ground * 0.3); }
      else {
        a.normalize(); const over = tgt.sea ? Math.max(0, tgt.hDir(a)) : tgt.hDir(a);
        const gap = dist - over - 130;
        if (mine && inp.auto.low) { // over the ground: go to the landing place, then come down to 25 m above it
          inp.auto.site ||= new Vector3().fromArray(s.pads[planet.index] || planet.landingNear(PU)); const far = Math.acos(Math.min(1, inp.auto.site.dot(PU))) * planet.R, want = far > 12 ? 130 : 25;
          b.copy(inp.auto.site).addScaledVector(PU, -inp.auto.site.dot(PU)); if (b.lengthSq() > 1e-12) des.copy(b.normalize()).multiplyScalar(Math.min(far * 0.5, Math.sqrt(7 * planet.R))); des.addScaledVector(PU, Math.max(-22, Math.min(30, (want - ground) * 0.5)));
          if (far < 2.5 && ground < 30 && s.vel.length() < 3) inp.auto.done = true;
        } else if (gap > 25 || !mine) {
          const vmax = Math.min(300, Math.sqrt(2 * Math.max(2, maxA * 0.45) * Math.max(gap, 0)) + 6);
          des.copy(a).multiplyScalar(-vmax);
          // Steer around the planet we are leaving if it is in the way.
          if (!mine && des.dot(PU) < 0) { des.addScaledVector(PU, -des.dot(PU)).normalize().multiplyScalar(Math.min(120, vmax)).addScaledVector(PU, 8); }
        } else inp.auto.low = true;
      }
    } else {
      const k = Math.max(1, Math.min(9, ground / 60));
      fwd.set(0, 0, -1).applyQuaternion(s.quat); b.copy(fwd).addScaledVector(PU, -fwd.dot(PU)).normalize(); c.copy(b).cross(PU);
      des.addScaledVector(b, (inp.f || 0) * 15 * k).addScaledVector(c, (inp.roll || 0) * 11 * k);
      let lift = (inp.up || 0) * 13 * k; if (lift < 0) lift = Math.max(lift, -(1.6 + ground * 0.45)); des.addScaledVector(PU, lift);
      if (inp.boost) des.multiplyScalar(1.7);
    }
    const idle = landed && des.dot(PU) <= 0.1;
    if (!idle) {
      f.copy(des).sub(s.vel).multiplyScalar(1.4).sub(g); const need = f.length(); if (need > maxA) f.multiplyScalar(maxA / need);
      F.addScaledVector(f, m); use = Math.min(1, need / Math.max(maxA, 0.01));
      // Lean gently into the push, and stay upright.
      a.copy(PU).multiplyScalar(9).addScaledVector(f, 0.25).normalize(); b.copy(up).cross(a); T.addScaledVector(b, P.I * 7);
      const rate = -(inp.s || 0) * 0.9; T.addScaledVector(up, P.I * 4 * (rate - s.ang.dot(up)));
    }
  }
  s.burn = use; s.landed = landed;
  if (use > 0) s.used = (s.used || 0) + use * dt;
}

// Take what the engines used out of tanks and batteries (host only).
export function drainRocket(s) {
  const use = s.used || 0; s.used = 0; if (use <= 0) return;
  const P = phys(s); let gas = 0, ion = 0; for (const e of P.engines) e.t === 'gasengine' ? gas++ : ion++;
  let nf = gas * use * 1.1, nc = ion * use * 5;
  for (const t of s.of('fueltank')) { const k = Math.min(nf, t.fl.fuel); t.fl.fuel -= k; nf -= k; }
  for (const t of s.of('battery')) { const k = Math.min(nc, t.ch || 0); t.ch -= k; nc -= k; }
}
