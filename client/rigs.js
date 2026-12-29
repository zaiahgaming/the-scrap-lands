// Jointed bodies for robots and players, and the movement that drives them.
// A part hangs from its parent at a pivot; its own shape is drawn relative to that pivot.
import * as T from 'three';
import { Geo, item as itemModel, isTool } from './models.js';
import { walker, crawler, drone, sentry, human, THIGH, SHIN, SOLE, LEG } from './bodies.js';
import { clamp } from '../shared/noise.js';

// A soft halo round anything that shines, so lit eyes show from far off in the dark.
const dot = new Uint8Array(64 * 64 * 4); for (let i = 0; i < 4096; i++) { const d = Math.hypot(i % 64 - 31.5, (i >> 6) - 31.5) / 31.5, a = Math.max(0, 1 - d); dot.fill(Math.round(255 * a * a * (0.35 + 0.65 * a)), i * 4, i * 4 + 4); }
const tex = new T.DataTexture(dot, 64, 64); tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
const shine = c => new T.SpriteMaterial({ map: tex, color: c, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
export const halo = shine('#ff3a1c'), fireHalo = shine('#ff8428'), lampHalo = shine('#ffdf9e'), softHalo = shine('#7de8ff');
export const glow = (size, mat) => { const s = new T.Sprite(mat); s.scale.setScalar(size); s.renderOrder = 4; return s; };
const EYE = { gunner: [0, 0.165, -0.24], brute: [0, 0.165, -0.24], crawler: [0, 0.04, -0.3], drone: [0, 0, -0.38], sentry: [0, 0.29, -0.34], scrapbot: [0, 0.165, -0.24], trader: [0, 0.15, -0.22] };
const cache = new Map(), GUNS = ['boltgun', 'rifle', 'scatter'];

const SCALE = { brute: 1.45, scrapbot: 0.72 };

export function makeRig(kind, mat, color) {
  const key = `${kind}|${color || ''}`; let def = cache.get(key);
  if (!def) { const l = kind === 'person' ? human(color) : kind === 'crawler' ? crawler() : kind === 'drone' ? drone() : kind === 'sentry' ? sentry() : walker(kind); def = l.map(([name, parent, at, draw]) => { const make = lean => { const g = new Geo(); g.lean = lean; draw(g); return g.done(); }; let lo; return { name, parent, at, geo: make(false), low: () => lo ||= make(true) }; }); cache.set(key, def); }
  const o = new T.Group(), root = new T.Group(), p = {}; o.add(root); root.scale.setScalar(SCALE[kind] || 1);
  for (const d of def) { const m = new T.Mesh(d.geo, mat); m.castShadow = m.receiveShadow = true; m.position.fromArray(d.at); m.userData.at = d.at; m.rotation.order = 'YXZ'; (d.parent ? p[d.parent] : root).add(m); p[d.name] = m; m.userData.def = d; }
  if (EYE[kind]) { const good = kind === 'scrapbot' || kind === 'trader', e = glow(good ? 0.3 : 0.62, good ? softHalo : halo); e.position.fromArray(EYE[kind]); (p.head || p.body).add(e); }
  o.rig = { kind, p, pose: [], root, mat, ph: Math.random() * 6, speed: 0, side: 0, atk: 9, wind: 0, hurt: 0, t: Math.random() * 9, far: false }; return o;
}
// Plainer shapes for bodies that are far off, or for weak graphics chips.
export function detail(o, far) { const r = o.rig; if (r.far === far) return; r.far = far; for (const m of Object.values(r.p)) { const d = m.userData.def; if (d) m.geometry = far ? d.low() : d.geo; } }
// Straight-line keys with eased ends: [[time, value], ...]
export const key = (t, k) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u * u * (3 - 2 * u); } return k[k.length - 1][1]; };

// st: {speed forward, side, gather, look, item, seat, down, air, swim, climb, reload}
export function animate(o, st, dt) {
  const r = o.rig, p = r.p, ez = Math.min(1, dt * 9); r.t += dt; r.atk += dt; r.shot = (r.shot ?? 9) + dt; r.hurt = Math.max(0, r.hurt - dt * 3.5); r.speed += ((st.speed || 0) - r.speed) * ez; r.side += ((st.side || 0) - r.side) * ez; r.wind = Math.max(0, r.wind - dt);
  const sp = Math.hypot(r.speed, r.side), dir = r.speed < -0.3 ? -1 : 1, k = 1 - Math.exp(-dt * 24), to = (m, x = 0, y = 0, z = 0) => { if (!m) return; m.rotation.x += (x - m.rotation.x) * k; m.rotation.y += (y - m.rotation.y) * k; m.rotation.z += (z - m.rotation.z) * k; };
  const jerk = r.hurt * r.hurt; r.root.rotation.z = Math.sin(r.t * 42) * jerk * 0.14; r.root.rotation.x = jerk * 0.18;
  if (r.kind === 'drone') { for (let i = 0; i < 4; i++) p[`rot${i}`].rotation.y += dt * (i % 2 ? 38 : -38); to(p.body, clamp(-r.speed * 0.075, -0.5, 0.5), 0, clamp(-r.side * 0.075, -0.4, 0.4)); p.body.position.y = Math.sin(r.t * 2.6) * 0.07; p.gun.position.z = -0.05 + Math.exp(-r.shot * 12) * 0.12; return; }
  if (r.kind === 'sentry') { const idle = r.shot > 3; to(p.head, idle ? 0.05 : -0.02, idle ? Math.sin(r.t * 0.8) * 0.7 : 0, 0); p.barrel.position.z = -0.2 + Math.exp(-r.shot * 10) * 0.2; return; }
  if (r.kind === 'crawler') {
    r.ph += sp * dt * 8 * dir; const go = Math.min(1, sp / 0.8), w = r.wind > 0 ? 1 : 0, hit = r.atk < 0.45 ? key(r.atk, [[0, 0.2], [0.08, 1], [0.45, 0]]) : 0;
    for (let i = 0; i < 6; i++) { const left = i < 3, f = r.ph + ((i % 3 + (left ? 0 : 1)) % 2) * Math.PI, m = p[`w${i}`], lift = Math.max(0, Math.cos(f)) * 0.34 * go; m.rotation.y = Math.asin(Math.sin(f)) * 0.267 * go * (left ? -1 : 1); m.rotation.z = lift * (left ? -1 : 1) + (w && i % 3 === 0 ? (left ? -0.7 : 0.7) : 0); }
    p.body.position.y = 0.48 + Math.sin(r.ph * 2) * 0.02 * go + w * 0.12; p.body.position.z += ((w * 0.22 - hit * 0.5) - p.body.position.z) * Math.min(1, dt * 26); to(p.body, w * 0.42 - hit * 0.25, Math.sin(r.ph) * 0.06 * go, 0); to(p.head, w * 0.3, sp < 0.3 ? Math.sin(r.t * 1.4) * 0.35 : 0); const jaw = w ? 0.75 : hit > 0.5 ? -0.15 : 0.2 + Math.sin(r.t * 5) * 0.06; to(p.jawL, 0, jaw); to(p.jawR, 0, -jaw); return;
  }

  // Two legs. Each foot is planned first: planted, it moves back exactly as fast as the body moves on; lifted, it swings
  // through to the next step. Hip and knee are then solved to reach it, so feet neither slide nor sink.
  const S = SCALE[r.kind] || 1, pv = sp / S, go = Math.min(1, sp / 0.5), R = Math.min(0.42, 0.16 + pv * 0.09), duty = clamp(0.62 - pv * 0.065, 0.28, 0.62); r.ph += pv * duty / (2 * R) * dt * dir;
  const turn = sp > 0.3 ? clamp(-Math.atan2(r.side * dir, Math.abs(r.speed)), -1.2, 1.2) : 0, s = Math.cos((r.ph - duty / 2 + 0.25) * 2 * Math.PI - Math.PI / 2), amp = Math.min(0.85, 0.16 + pv * 0.1) * go, still = 1 - go, human = r.kind === 'person', gun = human && GUNS.includes(st.item), brute = r.kind === 'brute';
  const foot = u => { u -= Math.floor(u); if (u < duty) return [R * (1 - 2 * u / duty) * go, 0]; const q = (u - duty) / (1 - duty); return [R * (2 * q * q * (3 - 2 * q) - 1) * go, Math.sin(Math.min(1, q * 1.08) * Math.PI) * (0.07 + pv * 0.024) * go]; };
  const air = Math.max(0, 0.5 - duty), beat = Math.abs(Math.sin((r.ph - duty / 2) * 2 * Math.PI));
  let hip = Math.max(SOLE + Math.sqrt((LEG - SOLE) ** 2 - R * R * go), LEG - 0.085) - 0.001 - 0.01 * go + air * beat * 0.3 * go - still * (1 - Math.cos(r.t * 1.7)) * 0.0006, own = false;
  let lL = 0, lR = 0, kL = 0, kR = 0, aL = -s * amp * 0.85, aR = s * amp * 0.85, fL = 0.25 + go * (0.2 + sp * 0.09), fR = fL, zL = -0.07, zR = 0.07, lean = -r.speed * 0.022, twist = s * amp * 0.16, headX = -lean + (st.look || 0) * 0.8, roll = clamp(-r.side * 0.02, -0.12, 0.12);
  if (brute) { zL = -0.22; zR = 0.22; roll += s * go * 0.07; fL += 0.25; fR += 0.25; lean -= 0.08; }
  if (r.kind === 'gunner') { aR = 1.0 + (st.look || 0); fR = 0.55; zR = -0.05; if (r.shot < 0.5) aR += Math.exp(-r.shot * 9) * 0.4; aL = 0.55 + aL * 0.3; fL = 1.1; zL = 0.3; }
  if (r.kind === 'scrapbot' && r.shot < 1.2) { aR = 1.5 + Math.exp(-r.shot * 10) * 0.35; fR = 0.05; }
  if (st.gather) { const q = (r.t * 1.6) % 1; aR = key(q, [[0, 0.7], [0.45, 2.3], [0.62, 0.55], [1, 0.7]]); fR = key(q, [[0, 0.7], [0.45, 1.1], [0.62, 0.25], [1, 0.7]]); lean -= 0.18; aL = 0.6; fL = 0.8; }
  if (r.wind > 0) { aL = aR = brute ? 2.9 : 1.6; fL = fR = 0.45; lean += 0.28; hip -= 0.03; } else if (r.atk < 0.7) { const q = r.atk; aL = aR = key(q, [[0, 1.7], [0.07, 0.35], [0.3, 0.3], [0.7, 0.1]]); fL = fR = key(q, [[0, 0.2], [0.3, 0.1], [0.7, 0.4]]); lean -= key(q, [[0, 0.3], [0.08, 0.6], [0.3, 0.5], [0.7, 0]]); hip -= key(q, [[0, 0.02], [0.08, 0.1], [0.3, 0.09], [0.7, 0]]); }
  if (human) {
    if (st.item && !gun) { aR = aR * 0.45 + 0.25; fR = 1.15; }
    if (gun) { const l = st.look || 0, kick = Math.exp(-r.shot * 14) * 0.16; aR = 0.62 + l * 0.9 + kick; fR = 0.95; zR = -0.12; aL = 1.02 + l * 0.9 + kick; fL = 0.55; zL = 0.5; if (st.reload) { const q = (r.t * 0.8) % 1; aL -= key(q, [[0, 0], [0.4, 0.7], [0.8, 0]]); fL += 0.4; } }
    if (r.swing < 0.5) { const q = r.swing; aR = key(q, [[0, 0.6], [0.13, 2.7], [0.21, 0.75], [0.3, 0.7], [0.5, 0.3]]); fR = key(q, [[0, 1.1], [0.13, 0.9], [0.21, 0.35], [0.5, 1.1]]); twist += key(q, [[0, 0], [0.13, -0.3], [0.21, 0.35], [0.5, 0]]); lean -= key(q, [[0, 0], [0.21, 0.16], [0.5, 0]]); }
    if (st.air) { own = true; lL = 0.35; kL = -0.75; lR = -0.1; kR = -0.5; zL = -0.45; zR = 0.45; }
    if (st.climb) { own = true; const q = r.t * 5; aL = 2.5 + Math.sin(q) * 0.4; aR = 2.5 - Math.sin(q) * 0.4; fL = 0.7; fR = 0.7; lL = 0.7 - Math.sin(q) * 0.4; lR = 0.7 + Math.sin(q) * 0.4; kL = kR = -1; }
    if (st.swim) { own = true; const q = r.t * 4; lean = -1.15; hip = LEG - 0.1; aL = 2.2 + Math.sin(q) * 0.9; aR = 2.2 - Math.sin(q) * 0.9; fL = fR = 0.3; lL = -1.1 + Math.sin(q * 2) * 0.22; lR = -1.1 - Math.sin(q * 2) * 0.22; kL = kR = -0.2; headX = 0.9; }
    if (st.seat) { own = true; hip = 0.52; lL = lR = 1.45; kL = kR = -1.4; aL = aR = 0.75; fL = fR = 0.7; zL = 0.12; zR = -0.12; lean = 0.08; twist = 0; }
    if (st.down) { own = true; hip = 0.12; lean = X; lL = 1.5; lR = 1.62; kL = -0.1; kR = -0.35; aL = 0.4; aR = 0.2; zL = -1; zR = 0.8; fL = fR = 0.3; headX = 0.1; }
  }
  p.body.position.y += (hip - p.body.position.y) * k; p.legL.position.y = p.legR.position.y = p.body.position.y; to(p.body, lean, twist, roll); to(p.head, headX, sp < 0.3 && !human ? Math.sin(r.t * 0.9) * 0.3 : -twist); 
  // Poses that place the legs themselves ease in and out; walking follows the plan exactly.
  r.own = clamp((r.own || 0) + (own ? dt : -dt) * 7, 0, 1); for (const [leg, shin, ankle, u, l0, k0] of [[p.legL, p.shinL, p.footL, r.ph, lL, kL], [p.legR, p.shinR, p.footR, r.ph + 0.5, lR, kR]]) {
    const [f, lift] = foot(u), d = Math.max(0.2, leg.position.y - SOLE - lift), D = Math.min(THIGH + SHIN - 0.0005, Math.hypot(f, d)), up = Math.atan2(f, d) + Math.acos(clamp((THIGH * THIGH + D * D - SHIN * SHIN) / (2 * THIGH * D), -1, 1)), kn = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1)) - Math.PI, w = r.own;
    if (own) { r.pose[u === r.ph ? 0 : 1] = [l0, k0]; } const [L0, K0] = own ? [l0, k0] : r.pose[u === r.ph ? 0 : 1] || [up, kn]; leg.rotation.set(up + (L0 - up) * w, turn * (1 - w), 0); shin.rotation.x = kn + (K0 - kn) * w; ankle.rotation.x = -(leg.rotation.x + shin.rotation.x) * (1 - w) - Math.min(0.5, lift * 3.5) * (1 - w);
  }
  to(p.armL, aL, 0, zL); to(p.armR, aR, 0, zR); to(p.foreL, fL); to(p.foreR, fR);
  if (human) {
    r.swing = (r.swing ?? 9) + dt;
    if (r.item !== st.item) { r.item = st.item; if (p.held) p.foreR.remove(p.held); p.held = null; if (st.item) { const kk = `item|${st.item}`; let geo = cache.get(kk); if (!geo) { const g = new Geo(); itemModel(g, st.item); geo = g.done(); if (!isTool(st.item)) geo.scale(0.16, 0.16, 0.16); cache.set(kk, geo); } p.held = new T.Mesh(geo, r.mat); p.held.castShadow = true; p.held.position.set(0, -0.28, 0); p.foreR.add(p.held); } }
    if (p.held) { p.held.visible = !st.seat && !st.down && !st.swim && !st.climb; p.held.rotation.x = gun ? -1.57 : -1.45; }
  }
}
