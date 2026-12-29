// Trees grown from a trunk into limbs and twigs, with leaves where the twigs end. Three shapes of each kind.
import * as T from 'three';
import { mulberry } from '../shared/noise.js';
import { girth, GIANT } from '../shared/planet.js';
const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);

// A tapering limb through points; pale picks the birch bark half of the texture.
function limb(g, pts, r0, r1, c, pale, sides = 8, flare = 0) {
  const cur = new T.CatmullRomCurve3(pts), n = Math.max(2, Math.round((pts.length - 1) * (g.lean ? 1 : 2.5))), P = [], N = [], U = [], ring = [], u0 = pale ? 0.42 : 0.01, uw = 0.38; const side = V(0, 0, 0), up2 = V(0, 0, 0), d = V(0, 0, 0), len = cur.getLength();
  for (let j = 0; j <= n; j++) { const t = j / n, p = cur.getPoint(t); cur.getTangent(t, d); side.crossVectors(Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP, d).normalize(); if (j && side.dot(ring[j - 1].side) < 0) side.negate(); up2.crossVectors(d, side); const r = r0 + (r1 - r0) * t; ring.push({ side: side.clone(), v: Array.from({ length: sides + 1 }, (_, i) => { const a = i / sides * 6.2832, f = flare && t < 0.14 ? 1 + flare * (1 - t / 0.14) ** 2 * (0.75 + 0.5 * Math.cos(a * 5)) : 1, x = Math.cos(a), y = Math.sin(a); const nn = side.clone().multiplyScalar(x).addScaledVector(up2, y); return { p: p.clone().addScaledVector(nn, r * f), n: nn, u: u0 + uw * Math.abs(1 - (i / sides * (r0 > 0.12 ? 4 : 2)) % 2) }; }) }); }
  const rep = Math.max(1, Math.round(len / 1.1 / n * 2) / 2); for (let j = 0; j < n; j++) for (let i = 0; i < sides; i++) { const a = ring[j].v[i], b = ring[j].v[i + 1], e = ring[j + 1].v[i], f = ring[j + 1].v[i + 1], v0 = j % 2 ? 0.95 : 0.03, v1 = j % 2 ? 0.03 : 0.95; for (const [q, v] of [[a, v0], [b, v0], [e, v1], [e, v1], [b, v0], [f, v1]]) { P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); U.push(q.u, v * Math.min(1, rep)); } }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); b.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); const ctr = g.ctr; g.ctr = null; g.tile = 3; g.add(b, c); g.tile = null; g.ctr = ctr; return cur;
}
// Leaves deep inside the crown and low down get less light.
function shade(g, from, c, rx, ry, low = 0.55) { for (let i = from; i < g.p.length; i += 3) { const d = Math.hypot((g.p[i] - c[0]) / rx, (g.p[i + 1] - c[1]) / ry, (g.p[i + 2] - c[2]) / rx), h = (g.p[i + 1] - c[1]) / ry, k = Math.min(1.25, low + 0.72 * Math.min(1, d) ** 1.8 + 0.16 * h); g.c[i] *= k * (1 + Math.max(0, h) * 0.08); g.c[i + 1] *= k; g.c[i + 2] *= k; } }

const LEAF = { oak: ['#5b7f38', '#6d9442', '#4f7434'], birch: ['#8a9a45', '#9fab52', '#77893c'], pine: ['#3f6b4c', '#4d7a55', '#365f45'], palm: ['#6d9c47', '#5c8a3e', '#7ba850'] };
const crownOf = (g, type, tips, c, rx, ry, size, per) => { const from = g.p.length, L = LEAF[type], r = mulberry(tips.length * 13 + per); g.ctr = [c[0], c[1] - ry * 1.25, c[2]]; tips.forEach((p, i) => { for (let k = 0; k < per; k++) { const s = size * (0.8 + r() * 0.45), o = k ? size * 0.42 : 0; g.leaf(s, s, L[(i + k) % 3], p.x + (r() - 0.5) * 2 * o, p.y + (r() - 0.4) * 1.5 * o, p.z + (r() - 0.5) * 2 * o, r() * 3 - 1.5, r() * 6.3, r() * 6.3); } }); g.ctr = null; shade(g, from, c, rx, ry); };

// A giant: a trunk as thick as a hut with spreading roots, bare for the first thirty metres, then heavy boughs.
function giant(g, variant) {
  const R = mulberry(4001 + variant * 77), lean = g.lean, n = lean ? 12 : 42, rings = lean ? 12 : 40, me = { type: 'giant', scale: 1 }, P = [], N = [], U = [], bark = '#7b6249', j = k => (R() - 0.5) * 2 * k, H = GIANT.tall, fold = lean ? 2 : 3;
  const at = (i, k) => { const y = -1.2 + (H + 1.2) * (k / rings) ** 1.12, a = i / n * 6.2832, r = girth(me, y) * (y > H - 1 ? 0.35 : 1), root = Math.exp(-Math.max(0, y) / 2.1); return { p: V(Math.cos(a) * r * (1 + root * 0.16 * Math.cos(a * 7 + variant) + 0.035 * Math.sin(a * 5 + y * 0.35)), y, Math.sin(a) * r * (1 + root * 0.16 * Math.cos(a * 7 + variant) + 0.035 * Math.sin(a * 5 + y * 0.35))), n: V(Math.cos(a), root * 0.7, Math.sin(a)).normalize(), u: 0.01 + 0.38 * Math.abs(((i / fold) % 2) - 1) }; };
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { const a = at(i, k), b = at(i + 1, k), e = at(i, k + 1), f = at(i + 1, k + 1), v0 = k % 2 ? 0.95 : 0.03, v1 = k % 2 ? 0.03 : 0.95; for (const [q, v] of [[a, v0], [e, v1], [b, v0], [e, v1], [f, v1], [b, v0]]) { P.push(q.p.x, q.p.y, q.p.z); N.push(q.n.x, q.n.y, q.n.z); U.push(q.u, v); } }
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(P, 3)); b.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); b.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.tile = 3; const c0 = g.c.length; g.add(b, bark); g.tile = null;
  // Moss low down and on one side, darker in the folds between the roots.
  for (let i = c0; i < g.c.length; i += 3) { const x = g.p[i], y = g.p[i + 1], z = g.p[i + 2], a = Math.atan2(z, x), m = Math.max(0, Math.min(1, (0.55 + 0.45 * Math.cos(a - 1)) * Math.exp(-Math.max(0, y) / 7) + 0.18 * Math.sin(y * 1.3 + a * 3) * Math.exp(-Math.max(0, y) / 12))), d = 1 - Math.exp(-Math.max(0, y) / 1.8) * 0.3 * (0.5 - 0.5 * Math.cos(a * 7 + variant)); g.c[i] = (g.c[i] * (1 - m) + 0.075 * m) * d; g.c[i + 1] = (g.c[i + 1] * (1 - m) + 0.115 * m) * d; g.c[i + 2] = (g.c[i + 2] * (1 - m) + 0.035 * m) * d; }
  if (!lean) for (let i = 0; i < 7; i++) { const a = (i * 6.2832 - variant) / 7, l = 5.5 + j(0.8), w = a + j(0.25); limb(g, [V(Math.cos(a) * 3, 1.15, Math.sin(a) * 3), V(Math.cos(a) * 4.3, 0.5, Math.sin(a) * 4.3), V(Math.cos(w) * l, 0.12, Math.sin(w) * l), V(Math.cos(w + j(0.2)) * (l + 1.5), -0.6, Math.sin(w) * (l + 1.5))], 0.85, 0.12, bark, false, 7); }
  const tips = [], main = variant ? 20 : 23, spin = R() * 6.28;
  for (let i = 0; i < main; i++) {
    const t = i / (main - 1), y = 28 + (H - 30) * t, a = spin + i * 2.4 + j(0.35), l = (variant ? 13 : 11.2) * (1 - t * 0.52) * (0.85 + R() * 0.35) * (i < 2 ? 0.72 : 1), d = V(Math.cos(a), 0.2 + t * 0.75, Math.sin(a)).normalize(), p = V(Math.cos(a) * girth(me, y) * 0.7, y, Math.sin(a) * girth(me, y) * 0.7), q = p.clone().addScaledVector(d, l).add(V(0, 0.8, 0)), mid = p.clone().addScaledVector(d, l * 0.5).add(V(j(0.6), -0.25, j(0.6))), r = 0.6 * (1 - t * 0.55);
    limb(g, [p, mid, q], r, 0.07, bark, false, lean ? 4 : 7); tips.push([q, 1]);
    for (let k = 0; k < 5; k++) { const s = 0.34 + k * 0.15, b0 = p.clone().lerp(q, s).add(V(0, -0.25 * Math.sin(s * 3.14), 0)), a2 = a + (k % 2 ? 1 : -1) * (0.6 + R() * 0.6), l2 = l * (0.46 - k * 0.045), e = b0.clone().add(V(Math.cos(a2) * l2, l2 * (0.2 + R() * 0.45), Math.sin(a2) * l2)); if (!lean) limb(g, [b0, b0.clone().lerp(e, 0.5).add(V(0, 0.15, 0)), e], r * 0.4, 0.035, bark, false, 4); tips.push([e, 0.85]); }
  }
  for (let i = 0; i < 5; i++) tips.push([V(j(2), H + 0.6 + j(1.2), j(2)), 1]);
  const from = g.p.length, L = ['#4f7836', '#5f8a3e', '#456b30'], per = lean ? 5 : 17, size = lean ? 4.2 : 2; g.ctr = [0, 26, 0];
  tips.forEach(([p, k], i) => { for (let m = 0; m < per; m++) { const s = size * (0.8 + R() * 0.5), o = 2.25 * k * Math.cbrt(R()), a = R() * 6.28, h = R() * 2 - 1, c = Math.sqrt(1 - h * h); g.leaf(s, s, L[(i + m) % 3], p.x + Math.cos(a) * c * o, p.y + h * o * 0.62 + 0.3, p.z + Math.sin(a) * c * o, R() * 3 - 1.5, R() * 6.3, R() * 6.3); } });
  g.ctr = null; shade(g, from, [0, 43, 0], 14, 16, 0.5);
}

export function tree(g, type, variant = 0) {
  if (type === 'giant') return giant(g, variant);
  const R = mulberry(variant * 977 + type.length * 131 + type.charCodeAt(0)), lean = g.lean, pale = type === 'birch', bark = pale ? '#d8d4c8' : type === 'palm' ? '#8a7355' : type === 'dead' ? '#8d8172' : type === 'pine' ? '#7a5a45' : '#75604a', sd = lean ? 5 : 9, j = k => (R() - 0.5) * 2 * k;
  if (type === 'pine') {
    const H = 7.6 + [0, 0.9, -0.9][variant] + j(0.3), slim = [1, 0.8, 1.08][variant]; limb(g, [V(0, -0.2, 0), V(j(0.05), H * 0.4, j(0.05)), V(0, H, 0)], 0.25, 0.03, bark, false, sd, 0.7); const from = g.p.length, L = LEAF.pine, W = lean ? 12 : 14; g.ctr = [0, 1, 0];
    for (let w = 0; w < W; w++) { const t = w / (W - 1), y = 1.35 + (H - 1.9) * t ** 0.93, len = (1 - t) ** 0.85 * 2.05 * slim + 0.32, n = lean ? 7 : Math.round(8 - t * 3), off = R() * 6; for (let i = 0; i < n; i++) { const a = off + i / n * 6.283 + j(0.18), l = len * (0.78 + R() * 0.34), wd = (0.55 + l * 0.36) * (lean ? 1.5 : 1); g.frond(1, wd, l, 0.1 + t * 0.5 + j(0.08), 0.3 + l * 0.24, L[(i + w) % 3], 0, y + j(0.1), 0, a, lean ? 1 : 3); if (!lean && l > 0.9) for (const s of [-1, 1]) g.frond(1, wd * 0.55, l * 0.55, 0.12, 0.3, L[(i + w + 1) % 3], Math.sin(a) * l * 0.35, y - l * 0.02, Math.cos(a) * l * 0.35, a + s * 0.75, 2); } }
    for (let i = 0; i < 4; i++) g.frond(1, 0.3, 0.45, 0.65, 0.1, L[i % 3], 0, H - 0.5, 0, i * 1.57, 2); g.ctr = null;
    for (let i = from; i < g.p.length; i += 3) { const y = g.p[i + 1], t = Math.max(0, Math.min(1, (y - 1.2) / (H - 1.5))), edge = Math.min(1, Math.hypot(g.p[i], g.p[i + 2]) / ((1 - t) ** 0.85 * 1.9 + 0.35)), k = 0.42 + edge ** 1.4 * 0.72 + t * 0.1; g.c[i] *= k; g.c[i + 1] *= k; g.c[i + 2] *= k; } return;
  }
  if (type === 'palm') {
    const la = R() * 6.28, lk = [0.15, 0.55, 0.35][variant], bx = Math.cos(la) * lk, bz = Math.sin(la) * lk, H = 6.1 + [0, 0.5, -0.6][variant], top = V(bx * 1.6, H, bz * 1.6); limb(g, [V(0, -0.2, 0), V(bx * 0.15, H * 0.3, bz * 0.15), V(bx * 0.75, H * 0.7, bz * 0.75), top], 0.2, 0.13, bark, false, sd, 0.55); if (!lean) for (let i = 1; i < 17; i++) { const t = i / 17, x = bx * 1.6 * t ** 1.9, z = bz * 1.6 * t ** 1.9; g.sh = 0.75; g.cyl(0.215 - t * 0.055, 0.185 - t * 0.055, 0.05, bark, x, H * t, z, 0, 0, 0, 9); } g.sh = 1;
    const from = g.p.length, n = lean ? 11 : 19; g.ctr = [top.x, top.y - 2.2, top.z]; for (let i = 0; i < n; i++) { const u = i / n, l = 2.95 - u * 0.75 + j(0.2); g.frond(2, 1.2, l, 0.15 + u * 2.1 + j(0.1), 2.35 - u * 0.75, LEAF.palm[i % 3], top.x, top.y + 0.05, top.z, i * 2.4 + j(0.15), lean ? 3 : 7); } g.ctr = null; for (let i = from; i < g.p.length; i += 3) { const k = 0.55 + Math.min(1, Math.hypot(g.p[i] - top.x, g.p[i + 2] - top.z) / 1.6) * 0.55; g.c[i] *= k; g.c[i + 1] *= k; g.c[i + 2] *= k; }
    if (!lean) for (let i = 0; i < 5; i++) g.ball(0.115, i % 2 ? '#6b4a2c' : '#7d6a35', top.x + Math.sin(i * 1.3) * 0.2, top.y - 0.12 - (i % 2) * 0.08, top.z + Math.cos(i * 1.3) * 0.2, 1, 1.15, 1, 2); return;
  }
  // Broad-leaved trees and bare dead ones.
  const birch = pale, dead = type === 'dead', H = (birch ? 7.4 : dead ? 5.6 : 5.3) + [0, 0.75, -0.55][variant] + j(0.25), bow = [j(0.24), j(0.24)], trunk = limb(g, [V(0, -0.2, 0), V(bow[0] * 0.3, H * 0.3, bow[1] * 0.3), V(bow[0], H * 0.66, bow[1]), V(bow[0] * 1.5, H, bow[1] * 1.5)], birch ? 0.19 : 0.29, birch ? 0.03 : 0.07, bark, pale, sd, birch ? 0.35 : 0.75), tips = [], main = (birch ? 9 : dead ? 6 : 8) + (variant === 1 ? 1 : 0), spin = R() * 6.28, wide = [1, 0.82, 1.18][variant] || 1, lop = R() * 6.28;
  for (let i = 0; i < main; i++) {
    const t = birch ? 0.36 + i / main * 0.56 : 0.42 + i / main * 0.5, p = trunk.getPoint(t), a = spin + i * 2.4 + j(0.45), l = wide * (1 + 0.22 * Math.cos(spin + i * 2.4 - lop)) * (birch ? 1.75 * (1.1 - Math.abs(t - 0.55)) + j(0.2) : (dead ? 1.5 : 2.15) * (1.12 - (t - 0.42) * 0.9) + j(0.25)), rise = birch ? 0.75 : dead ? 0.8 : 0.42 + (t - 0.42) * 1.5, d = V(Math.sin(a), rise, Math.cos(a)).normalize(), q = p.clone().addScaledVector(d, l), mid = p.clone().addScaledVector(d, l * 0.5).add(V(j(0.14), birch ? 0.1 : -0.12, j(0.14))); if (birch) q.y -= 0.35;
    if (!lean || i % 2 === 0 || dead) limb(g, [p, mid, q], birch ? 0.045 : 0.1, 0.018, bark, pale, lean ? 3 : 5); tips.push(q);
    for (let k = 0; k < (dead ? 3 : birch ? 2 : 3); k++) { const u = 0.45 + k * 0.2, b = p.clone().lerp(q, u), a2 = a + (k % 2 ? 1 : -1) * (0.7 + R() * 0.5), l2 = l * (0.5 - k * 0.05), e = b.clone().add(V(Math.sin(a2) * l2, l2 * (birch ? -0.12 : 0.35 + R() * 0.5), Math.cos(a2) * l2)); if (!lean || dead) limb(g, [b, b.clone().lerp(e, 0.5).add(V(0, 0.06, 0)), e], birch ? 0.02 : 0.04, 0.008, bark, pale, 3); tips.push(e); }
  }
  tips.push(trunk.getPoint(1)); if (dead) { limb(g, [V(0.12, 0.05, 0.1), V(0.5, 0.1, 0.35), V(0.95, -0.12, 0.6)], 0.09, 0.03, bark, false, 5); return; }
  if (!birch) for (let i = 0; i < 6; i++) { const a = i * 1.047 + R(); tips.push(V(bow[0] + Math.sin(a) * 1.0, H + 0.25 + R() * 0.55, bow[1] + Math.cos(a) * 1.0)); }
  if (birch) crownOf(g, type, tips, [bow[0], H * 0.72, bow[1]], 1.9, 2.9, lean ? 1.35 : 0.88, lean ? 2 : 5); else crownOf(g, type, tips, [bow[0], H * 0.88, bow[1]], 2.6, 2.1, lean ? 1.75 : 1.12, lean ? 2 : 5);
}
