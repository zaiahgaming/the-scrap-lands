// Jointed bodies for robots and players, and the movement that drives them.
// A part hangs from its parent at a pivot; its own shape is drawn relative to that pivot.
import * as T from 'three';
import { Geo, item as itemModel, isTool } from './models.js';
import { clamp } from '../shared/noise.js';

const ME = '#7d8286', RU = '#8d5a3c', DK = '#34383b', AL = '#b9c1c4', OR = '#c9762f', W1 = '#8a6440', X = 1.5708;
const cache = new Map(), GUNS = ['boltgun', 'rifle', 'scatter'];
const THIGH = 0.38, SHIN = 0.33, SOLE = 0.07, LEG = THIGH + SHIN + SOLE;

function walker(k) { // two-legged robots
  const c = { gunner: ME, brute: '#6b3f2d', scrapbot: OR, trader: '#4f7f73' }[k], eye = k === 'scrapbot' || k === 'trader' ? '#7de8ff' : '#ff3b22', big = k === 'brute', out = [];
  out.push(['body', null, [0, LEG, 0], g => {
    g.box(0.42, 0.15, 0.28, DK, 0, 0.03, 0); g.cyl(0.13, 0.13, 0.16, ME, 0, 0.14, 0); g.box(0.62, 0.42, 0.4, c, 0, 0.42, 0); g.box(0.5, 0.1, 0.34, c, 0, 0.18, 0); g.box(0.44, 0.24, 0.05, DK, 0, 0.42, -0.2); for (let i = 0; i < 3; i++) g.box(0.36, 0.025, 0.03, ME, 0, 0.35 + i * 0.07, -0.225);
    g.cyl(0.08, 0.08, 0.92, DK, 0, 0.55, 0, 0, 0, X); g.cyl(0.07, 0.09, 0.1, DK, 0, 0.66, 0); g.cyl(0.05, 0.05, 0.3, RU, 0.2, 0.44, 0.22); g.cyl(0.05, 0.05, 0.3, RU, -0.2, 0.44, 0.22);
    if (k === 'trader') { g.box(0.6, 0.7, 0.32, W1, 0, 0.4, 0.38); g.cyl(0.12, 0.12, 0.7, '#c9bd9c', 0, 0.84, 0.38, 0, 0, X); g.box(0.2, 0.2, 0.1, OR, 0.18, 0.25, 0.57); }
    if (big) { g.box(1.05, 0.16, 0.56, RU, 0, 0.7, 0.02); for (const x of [-0.36, 0.36]) g.cone(0.06, 0.2, AL, x, 0.85, 0, 0, 0, 0, 6); g.box(0.5, 0.05, 0.06, OR, 0, 0.24, -0.2); }
  }]);
  out.push(['head', 'body', [0, 0.7, big ? -0.06 : 0], g => { g.box(0.34, 0.24, 0.32, k === 'scrapbot' ? AL : DK, 0, 0.13, 0); g.box(0.26, 0.07, 0.04, eye, 0, 0.16, -0.155); g.box(0.24, 0.07, 0.05, ME, 0, 0.05, -0.16); g.box(0.38, 0.04, 0.2, c, 0, 0.26, 0.02); if (!big) { g.cyl(0.01, 0.014, 0.26, AL, 0.13, 0.36, 0.08); g.ball(0.025, eye, 0.13, 0.5, 0.08); } }]);
  for (const [s, x] of [['L', -1], ['R', 1]]) {
    const t = big ? 1.5 : 1;
    out.push([`arm${s}`, 'body', [x * (big ? 0.55 : 0.44), 0.55, 0], g => { g.ball(0.1 * t, c, 0, 0, 0, 1, 1, 1, 2); g.box(0.1 * t, 0.3, 0.12 * t, DK, 0, -0.16, 0); g.cyl(0.02, 0.02, 0.24, AL, 0, -0.16, 0.08 * t); }]);
    out.push([`fore${s}`, `arm${s}`, [0, -0.32, 0], g => {
      g.ball(0.07 * t, ME, 0, 0, 0, 1, 1, 1, 2); g.box(0.13 * t, 0.26, 0.14 * t, c, 0, -0.16, 0);
      if (k === 'gunner' && x > 0) { g.cyl(0.05, 0.055, 0.42, DK, 0, -0.45, 0); g.cyl(0.03, 0.03, 0.12, AL, 0, -0.7, 0); g.box(0.12, 0.14, 0.12, OR, 0, -0.32, 0.08); }
      else if (big) { g.box(0.26, 0.24, 0.26, ME, 0, -0.4, 0); for (const q of [-0.07, 0.07]) g.cone(0.045, 0.12, AL, q, -0.57, 0, 3.14, 0, 0, 6); }
      else for (const q of [-0.045, 0.045]) g.box(0.03, 0.14, 0.05, AL, q, -0.35, -0.01, 0, 0, q * 2);
    }]);
    out.push([`leg${s}`, null, [x * 0.19, LEG, 0], g => { g.ball(0.09, ME, 0, 0, 0, 1, 1, 1, 2); g.box(0.14, 0.34, 0.16, DK, 0, -0.18, 0); g.box(0.16, 0.2, 0.05, c, 0, -0.18, -0.085); }]);
    out.push([`shin${s}`, `leg${s}`, [0, -0.38, 0], g => { g.cyl(0.065, 0.065, 0.18, ME, 0, 0, 0, 0, 0, X); g.box(0.1, 0.32, 0.12, c, 0, -0.18, 0.01); }]);
    out.push([`foot${s}`, `shin${s}`, [0, -0.33, 0], g => { g.box(0.17, 0.08, 0.3, DK, 0, -0.03, -0.05); g.cyl(0.05, 0.05, 0.14, ME, 0, 0, 0, 0, 0, X); }]);
  }
  return out;
}
function crawler() {
  const out = [['body', null, [0, 0.48, 0], g => { g.box(0.62, 0.22, 0.95, RU, 0, 0.02, 0.05); g.box(0.5, 0.14, 0.7, ME, 0, 0.17, 0.08); for (let i = 0; i < 4; i++) g.box(0.54, 0.04, 0.06, DK, 0, 0.25, -0.18 + i * 0.17); g.cyl(0.05, 0.05, 0.24, DK, 0.16, 0.32, 0.38, 0.4); }], ['head', 'body', [0, 0.04, -0.45], g => { g.box(0.38, 0.2, 0.26, DK, 0, 0, -0.1); g.box(0.26, 0.06, 0.04, '#ff3b22', 0, 0.04, -0.235); g.cyl(0.008, 0.012, 0.3, AL, 0.12, 0.2, -0.05, 0.4); }]];
  for (const x of [-1, 1]) { out.push([x < 0 ? 'jawL' : 'jawR', 'head', [x * 0.13, -0.05, -0.2], g => { g.box(0.05, 0.06, 0.26, AL, 0, 0, -0.12); g.cone(0.035, 0.14, AL, -x * 0.03, 0, -0.29, -X, 0, 0, 5); }]); for (let i = 0; i < 3; i++) out.push([`w${x < 0 ? i : i + 3}`, null, [x * 0.3, 0.46, -0.32 + i * 0.36], g => { g.box(0.36, 0.07, 0.08, DK, x * 0.16, 0.07, 0, 0, 0, x * 0.4); g.ball(0.06, ME, x * 0.32, 0.14, 0); g.box(0.055, 0.62, 0.065, RU, x * 0.41, -0.16, 0, 0, 0, x * 0.28); }]); }
  return out;
}
function drone() { const out = [['body', null, [0, 0, 0], g => { g.ball(0.26, DK, 0, 0, 0, 1, 0.65, 1.15, 2); g.box(0.2, 0.07, 0.04, '#ff3b22', 0, 0.02, -0.29); for (const r of [0.785, -0.785]) g.box(1.1, 0.04, 0.06, ME, 0, 0.06, 0, 0, r); g.box(0.12, 0.06, 0.3, OR, 0, 0.17, 0.05); }], ['gun', 'body', [0, -0.15, -0.05], g => { g.ball(0.08, ME, 0, 0, 0); g.cyl(0.025, 0.03, 0.34, DK, 0, -0.02, -0.18, X); }]]; let i = 0; for (const x of [-0.39, 0.39]) for (const z of [-0.39, 0.39]) out.push([`rot${i++}`, 'body', [x, 0.13, z], g => { g.cyl(0.04, 0.05, 0.08, DK, 0, 0, 0); g.box(0.48, 0.012, 0.05, AL, 0, 0.05, 0, 0.12); }]); return out; }
function sentry() { return [['base', null, [0, 0, 0], g => { for (let i = 0; i < 3; i++) { g.box(0.09, 1.1, 0.1, DK, Math.sin(i * 2.09) * 0.3, 0.45, Math.cos(i * 2.09) * 0.3, Math.cos(i * 2.09) * -0.5, 0, Math.sin(i * 2.09) * 0.5); g.cyl(0.1, 0.12, 0.05, ME, Math.sin(i * 2.09) * 0.55, 0.03, Math.cos(i * 2.09) * 0.55); } g.cyl(0.14, 0.16, 0.14, ME, 0, 0.93, 0); }], ['head', null, [0, 1.02, 0], g => { g.box(0.54, 0.38, 0.56, OR, 0, 0.2, 0.04); g.box(0.58, 0.06, 0.6, DK, 0, 0.08, 0.04); g.box(0.22, 0.07, 0.03, '#ff3b22', 0, 0.32, -0.25); g.box(0.2, 0.26, 0.3, RU, 0.36, 0.18, 0.08); g.cyl(0.01, 0.014, 0.4, AL, -0.2, 0.55, 0.2); }], ['barrel', 'head', [0, 0.16, -0.2], g => { g.cyl(0.05, 0.05, 0.6, DK, 0, 0, -0.3, X); g.cyl(0.07, 0.07, 0.12, ME, 0, 0, -0.56, X); }]]; }
function human(c) {
  const skin = '#b98a68', cloth = '#3a3f45', out = [['body', null, [0, LEG, 0], g => { g.box(0.34, 0.16, 0.23, cloth, 0, 0.02, 0); g.box(0.38, 0.06, 0.25, '#4a3524', 0, 0.12, 0); g.add(new T.CylinderGeometry(0.25, 0.2, 0.5, 10), c, 0, 0.38, 0, 0, 0, 0, 1, 1, 0.62); g.ball(0.13, c, -0.17, 0.57, 0, 1, 0.8, 0.9, 2); g.ball(0.13, c, 0.17, 0.57, 0, 1, 0.8, 0.9, 2); g.box(0.34, 0.42, 0.17, '#5d4634', 0, 0.37, 0.22); g.cyl(0.07, 0.07, 0.38, '#7b8b6a', 0, 0.63, 0.22, 0, 0, X); for (const x of [-0.13, 0.13]) g.box(0.04, 0.45, 0.02, '#4a3524', x, 0.4, -0.155); }], ['head', 'body', [0, 0.68, 0], g => { g.cyl(0.055, 0.06, 0.1, skin, 0, 0, 0); g.ball(0.125, skin, 0, 0.16, 0, 0.92, 1.12, 1, 2); g.ball(0.135, '#3b2a1e', 0, 0.21, 0.025, 0.95, 0.9, 1, 2); g.box(0.2, 0.05, 0.05, '#6b7074', 0, 0.2, -0.115); g.box(0.075, 0.04, 0.02, '#2f5a6b', -0.045, 0.2, -0.142); g.box(0.075, 0.04, 0.02, '#2f5a6b', 0.045, 0.2, -0.142); g.box(0.03, 0.045, 0.04, skin, 0, 0.145, -0.125); }]];
  for (const [s, x] of [['L', -1], ['R', 1]]) {
    out.push([`arm${s}`, 'body', [x * 0.27, 0.56, 0], g => { g.cyl(0.055, 0.068, 0.3, c, 0, -0.14, 0); g.ball(0.068, c, 0, 0, 0, 1, 1, 1, 2); }]); out.push([`fore${s}`, `arm${s}`, [0, -0.29, 0], g => { g.ball(0.056, c, 0, 0, 0, 1, 1, 1, 2); g.cyl(0.052, 0.042, 0.22, c, 0, -0.11, 0); g.ball(0.055, '#6d5236', 0, -0.27, -0.01, 0.85, 1.15, 1, 2); }]);
    out.push([`leg${s}`, null, [x * 0.105, LEG, 0], g => { g.ball(0.095, cloth, 0, 0, 0, 1, 1, 1, 2); g.cyl(0.09, 0.07, 0.38, cloth, 0, -0.19, 0); }]); out.push([`shin${s}`, `leg${s}`, [0, -0.38, 0], g => { g.ball(0.07, cloth, 0, 0, 0, 1, 1, 1, 2); g.cyl(0.068, 0.055, 0.28, cloth, 0, -0.15, 0); g.box(0.11, 0.13, 0.13, '#4a3524', 0, -0.29, 0.005); }]);
    out.push([`foot${s}`, `shin${s}`, [0, -0.33, 0], g => { g.box(0.115, 0.08, 0.27, '#33291f', 0, -0.03, -0.05); }]);
  }
  return out;
}
const SCALE = { brute: 1.45, scrapbot: 0.72 };

export function makeRig(kind, mat, color) {
  const key = `${kind}|${color || ''}`; let def = cache.get(key);
  if (!def) { const l = kind === 'person' ? human(color) : kind === 'crawler' ? crawler() : kind === 'drone' ? drone() : kind === 'sentry' ? sentry() : walker(kind); def = l.map(([name, parent, at, draw]) => { const g = new Geo(); draw(g); return { name, parent, at, geo: g.done() }; }); cache.set(key, def); }
  const o = new T.Group(), root = new T.Group(), p = {}; o.add(root); root.scale.setScalar(SCALE[kind] || 1);
  for (const d of def) { const m = new T.Mesh(d.geo, mat); m.castShadow = m.receiveShadow = true; m.position.fromArray(d.at); m.userData.at = d.at; m.rotation.order = 'YXZ'; (d.parent ? p[d.parent] : root).add(m); p[d.name] = m; }
  o.rig = { kind, p, pose: [], root, mat, ph: Math.random() * 6, speed: 0, side: 0, atk: 9, wind: 0, hurt: 0, t: Math.random() * 9 }; return o;
}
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
