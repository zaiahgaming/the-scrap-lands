// Every model is built from simple solids with vertex colours, merged into one mesh.
import * as T from 'three';
import { S, H, PIECES } from '../shared/data.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), col = new T.Color();
// What a colour is made of, so the shader can draw wood grain, worn metal, chipped paint or stone blocks: 1 wood, 2 metal, 3 paint, 4 blocks, 5 clean alloy.
const KIND = {}; for (const [k, l] of [[1, '#8a6440 #6e4d30 #c79a63 #7d5a3a #a07a50'], [2, '#7d8286 #8d5a3c #6b7074 #9ba1a5 #c5cbce #2d3134 #6b737a #4a5055 #e2e6e8'], [3, '#c9762f #34383b #5b7d94 #33779c #4f6b48 #8a3d2c #5f8f9f #2f4a63'], [4, '#77736c'], [5, '#b9c1c4 #8d979c']]) for (const c of l.split(' ')) KIND[c] = k;
// A box with its edges taken off, so edges catch the light the way real ones do.
function chamfer(w, h, d, b) {
  const H = [w / 2, h / 2, d / 2], p = [], n = [], e = [], at = (s, k) => s.map((x, i) => x * (i === k ? H[i] : H[i] - b)), unit = (k, s) => [0, 1, 2].map(i => i === k ? s[k] : 0);
  const tri = (A, B, C, na, nb, nc, w1) => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (f[0] * (na[0] + nb[0] + nc[0]) + f[1] * (na[1] + nb[1] + nc[1]) + f[2] * (na[2] + nb[2] + nc[2]) < 0) [B, C, nb, nc] = [C, B, nc, nb]; p.push(...A, ...B, ...C); n.push(...na, ...nb, ...nc); e.push(w1, w1, w1); };
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => { const x = [0, 0, 0]; x[k] = s; x[(k + 1) % 3] = a; x[(k + 2) % 3] = c; return x; }), P = q.map(x => at(x, k)), N = unit(k, q[0]); tri(P[0], P[1], P[2], N, N, N, 0); tri(P[0], P[2], P[3], N, N, N, 0); }
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; for (const a of [-1, 1]) for (const c of [-1, 1]) { const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[k] = -1; s1[k] = 1; s0[i] = s1[i] = a; s0[j] = s1[j] = c; const ni = unit(i, s0), nj = unit(j, s0); tri(at(s0, i), at(s1, i), at(s1, j), ni, ni, nj, 1); tri(at(s0, i), at(s1, j), at(s0, j), ni, nj, nj, 1); } }
  for (const a of [-1, 1]) for (const c of [-1, 1]) for (const f of [-1, 1]) { const s = [a, c, f]; tri(at(s, 0), at(s, 1), at(s, 2), unit(0, s), unit(1, s), unit(2, s), 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.userData.edge = e; return g;
}
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.s = []; this.sh = 1; this.m = new T.Matrix4(); this.tile = null; this.ctr = null; }
  add(g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (g.index) g = g.toNonIndexed(); const kind = KIND[c] || 0, L = g.attributes.position, solid = g.type !== 'IcosahedronGeometry' && !this.ctr && this.tile === null, edge = g.userData.edge;
    // Where each point sits on its own part, longest side first, so wood grain runs along every plank.
    { g.computeBoundingBox(); const b = g.boundingBox, d = [(b.max.x - b.min.x) * sx, (b.max.y - b.min.y) * sy, (b.max.z - b.min.z) * sz], k = kind === 1 ? d.indexOf(Math.max(...d)) : 1, S3 = [sx, sy, sz], i = (k + 1) % 3, j = (k + 2) % 3, o = Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + this.p.length) * 437.5) % 7; for (let q = 0; q < L.count; q++) { const a = [L.getX(q), L.getY(q), L.getZ(q)]; this.s.push(kind, a[k] * S3[k] + o, a[i] * S3[i] + o * 1.7, a[j] * S3[j]); } }
    M.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new T.Vector3(sx, sy, sz)).premultiply(this.m);
    g.applyMatrix4(M);
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = this.tile !== null && g.attributes.uv.array; col.set(c);
    // Leaves are lit as one soft round crown rather than as separate cards.
    if (this.ctr) for (let i = 0; i < P.length; i += 3) { const a = P[i] - this.ctr[0], b = P[i + 1] - this.ctr[1], d = P[i + 2] - this.ctr[2], l = Math.hypot(a, b, d) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = d / l; }
    for (let i = 0; i < P.length / 3; i++) if (U) this.t.push((this.tile % 2 + 0.01 + U[i * 2] * 0.98) / 2, ((this.tile >> 1) + 0.01 + U[i * 2 + 1] * 0.98) / 2); else this.t.push(0.75, 0.75);
    for (let i = 0; i < P.length; i += 9) {
      const h = solid ? 0 : Math.sin(P[i] * 12.9 + P[i + 1] * 78.2 + P[i + 2] * 37.7) * 43758.5, k = (solid ? 0.96 : 0.9 + (h - Math.floor(h)) * 0.12) * this.sh * (edge && edge[i / 3] ? kind === 2 || kind === 3 ? 1.3 : kind === 5 ? 1.15 : 1.12 : 1);
      for (let j = 0; j < 9; j++) { this.p.push(P[i + j]); this.n.push(N[i + j]); }
      for (let j = 0; j < 3; j++) this.c.push(col.r * k, col.g * k, col.b * k);
    }
    return this;
  }
  box(w, h, d, c, x, y, z, rx, ry, rz) { const m = Math.min(w, h, d); return this.add(m < 0.009 || this.lean ? new T.BoxGeometry(w, h, d) : chamfer(w, h, d, Math.min(m * 0.2, 0.022)), c, x, y, z, rx, ry, rz); }
  raw(w, h, d, c, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz); }
  // A flat outline cut from thick stock and rounded off. pts are [forward, up]; the sheet is w thick, sideways. taper: [from, to, thickness left at `to`].
  side(pts, w, c, x = 0, y = 0, z = 0, b = 0.003, taper = null, rx = 0, ry = 0, rz = 0) {
    const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(s, { depth: Math.max(0.0005, w - b * 2), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -(w - b * 2) / 2);
    if (taper) { const P = g.attributes.position, [f, t, k] = taper; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * (1 + (k - 1) * Math.max(0, Math.min(1, (P.getX(i) - f) / (t - f))))); g.computeVertexNormals(); }
    g.rotateY(Math.PI / 2); return this.add(g, c, x, y, z, rx, ry, rz);
  }
  // A shape turned on a lathe. pts are [radius, height].
  turn(pts, c, x, y, z, rx = 0, ry = 0, rz = 0, n = 14, sx = 1, sz = 1) { return this.add(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n), c, x, y, z, rx, ry, rz, sx, 1, sz); }
  cyl(a, b, h, c, x, y, z, rx, ry, rz, n = 12) { return this.add(new T.CylinderGeometry(a, b, h, n), c, x, y, z, rx, ry, rz); }
  ball(r, c, x, y, z, sx = 1, sy = 1, sz = 1, d = 1) { return this.add(new T.IcosahedronGeometry(r, d), c, x, y, z, 0, 0, 0, sx, sy, sz); }
  tor(r, t, c, x, y, z, rx, ry) { return this.add(new T.TorusGeometry(r, t, 7, 18), c, x, y, z, rx, ry); }
  cone(r, h, c, x, y, z, rx, ry, rz, n = 7) { return this.add(new T.ConeGeometry(r, h, n), c, x, y, z, rx, ry, rz); }
  leaf(w, h, c, x, y, z, rx, ry, rz) { this.tile = 0; this.add(new T.PlaneGeometry(w, h), c, x, y, z, rx, ry, rz); this.tile = null; return this; }
  // A branch that grows outward from a point, rises, then droops. tile 1 is needles, 2 is a frond.
  frond(tile, w, l, rise, droop, c, x, y, z, a, seg = 4) {
    const g = new T.PlaneGeometry(1, 1, 2, seg), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const s = P.getX(i), t = P.getY(i) + 0.5; P.setXYZ(i, s * w, rise * t - droop * t * t - Math.abs(s) * w * 0.3, l * t); }
    g.computeVertexNormals(); this.tile = tile; this.add(g, c, x, y, z, 0, a); this.tile = null; return this;
  }
  done() { const g = new T.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2)); g.setAttribute('sf', new T.Float32BufferAttribute(this.s, 4)); return g; }
}
// Nail and bolt heads: small, so they stay cheap.
const nail = (g, x, y, z, r = 0.017) => g.lean || g.raw(r * 1.7, r * 1.7, 0.012, '#4a5055', x, y, z, 0, 0, 0.5 + x);
const W1 = '#8a6440', W2 = '#6e4d30', ME = '#7d8286', RU = '#8d5a3c', DK = '#34383b', AL = '#b9c1c4', OR = '#c9762f';
const ST = '#6b7074', tierC = [[W1, W2], [ME, RU], [AL, '#8d979c']];
const FRUIT = { berry: '#a32b44', potato: '#c9a56b', tomato: '#d2402b', corn: '#e6bf3f' };

// Parts that move on their own. `at` is the pivot; view.js turns or slides them.
export const MOVE = {
  door: { at: [0, 0, 0], draw(g, [a, b], m) {
    if (!m) { for (let i = 0; i < 5; i++) { g.sh = 0.86 + (i * 7 % 5) * 0.06; g.box(0.276, 2.2, 0.06, a, -0.56 + i * 0.28, 1.1, 0); } g.sh = 1; for (const z of [-0.045, 0.045]) { for (const y of [0.3, 1.1, 1.92]) g.box(1.36, 0.14, 0.035, b, 0, y, z); g.box(0.12, 0.95, 0.03, b, 0, 0.7, z, 0, 0, -0.95); for (const y of [0.3, 1.92]) for (const x of [-0.5, 0, 0.5]) nail(g, x, y, z * 1.42); } }
    else { g.box(1.4, 2.2, 0.06, a, 0, 1.1, 0); for (const z of [-0.035, 0.035]) { for (const [y, h] of [[0.6, 0.95], [1.65, 0.85]]) { g.box(1.16, h, 0.025, m > 1 ? a : b, 0, y, z); g.box(1.0, h - 0.18, 0.03, a, 0, y, z); } for (const x of [-0.64, 0.64]) for (let k = 0; k < 6; k++) nail(g, x, 0.14 + k * 0.385, z); } g.box(1.38, 0.09, 0.09, OR, 0, 0.06, 0); }
    for (const z of [-1, 1]) { g.cyl(0.018, 0.018, 0.42, DK, -0.56, 1.1, z * 0.1, 0, 0, 0, 10); for (const y of [0.92, 1.28]) g.cyl(0.014, 0.014, 0.08, DK, -0.56, y, z * 0.07, 1.571, 0, 0, 8); }
  } },
  windmill: { at: [0, 4, 0.2], draw(g) { for (let i = 0; i < 3; i++) g.box(0.18, 1.4, 0.04, AL, Math.sin(i * 2.09) * 0.7, Math.cos(i * 2.09) * 0.7, 0.05, 0.25, 0, -i * 2.09); g.ball(0.13, OR, 0, 0, 0.08, 1, 1, 1, 2); } },
  propeller: { at: [0, -0.5, 0.4], draw(g) { for (let i = 0; i < 3; i++) g.box(0.16, 0.75, 0.04, OR, Math.sin(i * 2.09) * 0.25, Math.cos(i * 2.09) * 0.25, 0, 0.3, 0, -i * 2.09); g.ball(0.1, DK, 0, 0, 0.03, 1, 1, 1, 2); } },
  drill: { at: [0, 0, 0], draw(g) { g.cone(0.25, 1.4, AL, 0, 0.8, 0, 3.14); for (let i = 0; i < 5; i++) g.box(0.4 - i * 0.055, 0.05, 0.07, DK, 0, 1.35 - i * 0.24, 0, 0, i * 0.8, 0.25); } },
  turret: { at: [0, 0.72, 0], draw(g) { g.box(0.45, 0.35, 0.6, OR, 0, 0.18, 0); for (const x of [-0.09, 0.09]) g.cyl(0.05, 0.05, 0.7, DK, x, 0.23, -0.55, 1.57); g.box(0.12, 0.06, 0.03, '#7de8ff', 0, 0.3, -0.31); } },
  sprinkler: { at: [0, 0.8, 0], draw(g) { g.box(0.5, 0.05, 0.05, OR, 0, 0, 0); for (const x of [-0.25, 0.25]) g.cone(0.05, 0.1, '#33779c', x, 0.05, 0); } },
  crafter: { at: [0.15, 1.36, 0], draw(g) { g.box(0.13, 0.13, 0.55, DK, 0, 0, -0.12); g.box(0.09, 0.4, 0.09, AL, 0, -0.24, 0.12); for (const x of [-0.05, 0.05]) g.box(0.03, 0.14, 0.06, DK, x, -0.48, 0.12); } },
};
export const DOOR = [1.05, 0.13];
// Buildings are redrawn on every change, so each kind of piece is modelled once and then only copied into place.
const stock = new Map();
export function stamp(p, lean) { // lean: plain boxes and no bolts, for weak graphics chips
  const k = `${lean ? 1 : 0}|${p.t}|${p.m | 0}|${JSON.stringify(p.st || 0)}`; let s = stock.get(k); if (s) return s;
  const g = new Geo(); g.lean = lean; piece(g, p, true); s = { n: g.p.length / 3, p: new Float32Array(g.p), nm: new Float32Array(g.n), c: new Float32Array(g.c), s: new Float32Array(g.s) }; if (stock.size > 600) stock.clear(); stock.set(k, s); return s;
}
export function merge(list) { // [[stamp, matrix], ...] into one mesh
  let n = 0; for (const [s] of list) n += s.n; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), F = new Float32Array(n * 4); let o = 0;
  for (const [s, m] of list) {
    const e = m.elements, a = s.p, b = s.nm, q = Math.abs(Math.sin(e[12] * 3.1 + e[13] * 7.7 + e[14] * 5.3) * 97) % 5; C.set(s.c, o * 3); F.set(s.s, o * 4);
    for (let i = 0; i < s.n; i++) { const j = i * 3, k = (o + i) * 3, x = a[j], y = a[j + 1], z = a[j + 2], u = b[j], v = b[j + 1], w = b[j + 2]; P[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; N[k] = e[0] * u + e[4] * v + e[8] * w; N[k + 1] = e[1] * u + e[5] * v + e[9] * w; N[k + 2] = e[2] * u + e[6] * v + e[10] * w; F[(o + i) * 4 + 1] += q; F[(o + i) * 4 + 2] += q; }
    o += s.n;
  }
  const g = new T.BufferGeometry(); for (const [k, x, z] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['sf', F, 4]]) g.setAttribute(k, new T.BufferAttribute(x, z)); return g;
}
export function mover(p) { const g = new Geo(); MOVE[p.t].draw(g, tierC[p.m | 0], p.m | 0); return g.done(); }
export function piece(g, p, split) {
  fixed(g, p); const v = MOVE[p.t]; if (split || !v) return;
  const m = g.m.clone(), o = p.t === 'door' && p.st && p.st.on ? DOOR : [0, 0]; g.m.multiply(new T.Matrix4().makeTranslation(v.at[0] + o[0], v.at[1], v.at[2] + o[1])); v.draw(g, tierC[p.m | 0], p.m | 0); g.m.copy(m);
}
function fixed(g, p) {
  const [a, b] = tierC[p.m | 0], st = p.st || {}, d = PIECES[p.t], wood = !(p.m | 0);
  const alloy = (p.m | 0) === 2, jit = i => 0.84 + (i * 7 % 5) * 0.065;
  // Wall panel. Wood: uneven planks on rails. Metal: ribbed sheet in a bolted frame. Alloy: smooth panels with seams.
  const plate = (w, h, y, z = 0, t = 0.12) => {
    const top = y + h / 2, low = y - h / 2;
    if (wood) {
      const n = 7; for (let i = 0; i < n; i++) { g.sh = jit(i); g.box(w / n - 0.012, h - (i * 3 % 4) * 0.008, t * (i % 3 ? 0.62 : 0.7), i % 4 === 2 ? b : a, -w / 2 + (i + 0.5) * w / n, y, z); } g.sh = 1;
      for (const q of h > 0.7 ? [low + 0.08, top - 0.08] : [y]) { g.box(w, 0.14, t + 0.05, b, 0, q, z); for (const s of [-1, 1]) for (let i = 0; i < n; i += 2) nail(g, -w / 2 + (i + 0.5) * w / n, q + (i % 4 ? 0.025 : -0.02), z + s * (t / 2 + 0.026)); }
      if (h > 2) for (const s of [-1, 1]) { g.sh = 0.92; g.box(0.13, Math.hypot(w - 0.3, h - 0.3), 0.035, b, 0, y, z + s * (t / 2 - 0.005), 0, 0, s * Math.atan2(w - 0.3, h - 0.3)); g.sh = 1; }
    } else if (!alloy) {
      g.raw(w - 0.06, h - 0.06, t * 0.4, a, 0, y, z); const n = 10; for (let i = 0; i < n; i++) { g.sh = jit(i); g.box((w - 0.2) / n * 0.55, h - 0.16, t * 0.72, i === 6 || i === 7 ? b : a, -w / 2 + 0.1 + (i + 0.5) * (w - 0.2) / n, y, z); } g.sh = 1;
      for (const q of [low + 0.06, top - 0.06]) g.box(w, 0.12, t + 0.05, ST, 0, q, z); for (const x of [-1, 1]) g.box(0.1, h, t + 0.05, ST, x * (w / 2 - 0.05), y, z);
      for (const s of [-1, 1]) { for (const q of [low + 0.06, top - 0.06]) for (let i = 0; i < 5; i++) nail(g, -w / 2 + 0.05 + i * (w - 0.1) / 4, q, z + s * (t / 2 + 0.028), 0.024); if (h > 2) g.box(0.62, 0.5, 0.02, b, s * 0.45, y + s * 0.35, z + s * (t / 2 - 0.004), 0, 0, 0.06); }
    } else {
      g.raw(w - 0.04, h - 0.04, t * 0.6, ST, 0, y, z); const rows = h > 2 ? [[low + h * 0.21, h * 0.4], [low + h * 0.7, h * 0.56]] : [[y, h - 0.03]]; for (const [q, k] of rows) for (const x of [-1, 1]) g.box(w / 2 - 0.02, k - 0.02, t, a, x * w / 4, q, z);
      for (const s of [-1, 1]) for (const [q, k] of rows) for (const x of [-1, 1]) { if (h > 2) g.box(w / 2 - 0.34, k - 0.32, 0.02, b, x * w / 4, q, z + s * (t / 2 + 0.004)); for (const c of [-1, 1]) nail(g, x * (w / 2 - 0.07), q + c * (k / 2 - 0.08), z + s * (t / 2 + 0.002), 0.02); }
    }
  };
  // Floor: boards, ribbed plate or smooth panels, with a rim. Its top is y = 0.
  const deck = (c1, c2, th) => {
    const m = c1 === W1 || c1 === W2, n = m ? 6 : 2; g.raw(S - 0.1, th * 0.7, S - 0.1, c2, 0, -th / 2 - 0.02, 0);
    if (m) for (let i = 0; i < n; i++) { g.sh = jit(i + 2); const z = -S / 2 + (i + 0.5) * S / n; g.box(S - 0.012 - (i * 3 % 4) * 0.008, 0.07, S / n - 0.012, i % 4 === 1 ? c2 : c1, 0, -0.035, z); g.sh = 1; for (const x of [-1, 1]) for (const k of [-0.1, 0.1]) g.lean || g.raw(0.026, 0.01, 0.026, '#4a5055', x * (S / 2 - 0.13), 0, z + k, 0, z); }
    else { for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(S / 2 - 0.012, 0.06, S / 2 - 0.012, c1, x * S / 4, -0.03, z * S / 4); for (const x of [-1, 1]) for (const z of [-1, 1]) { if (!alloy && !g.lean) for (let i = 0; i < 9; i++) g.raw(0.16, 0.008, 0.028, c1, x * S / 4 + (i % 3 - 1) * 0.33, 0.002, z * S / 4 + ((i / 3 | 0) - 1) * 0.33, 0, i % 2 ? 0.785 : -0.785); g.cyl(0.028, 0.028, 0.012, '#4a5055', x * (S / 2 - 0.1), 0.001, z * (S / 2 - 0.1), 0, 0, 0, 6); } }
    for (const s of [-1, 1]) { g.sh = 0.9; g.box(S - 0.01, th - 0.05, 0.07, c2, 0, -th / 2 - 0.03, s * (S / 2 - 0.04)); g.box(0.07, th - 0.05, S - 0.01, c2, s * (S / 2 - 0.04), -th / 2 - 0.03, 0); g.sh = 1; }
  };
  switch (p.t) {
    case 'foundation': deck(a, b, 0.2); g.raw(S - 0.08, 3, S - 0.08, '#77736c', 0, -1.7, 0); break;
    case 'treeplat': deck(W1, W2, 0.18); for (let r = 0; r < 4; r++) g.box(0.12, 0.12, 1.5, W2, Math.sin(r * 1.57) * 0.6, -0.6, Math.cos(r * 1.57) * 0.6, 0.75, r * 1.57, 0); break;
    case 'floor': deck(a, b, 0.2); break;
    case 'wall': plate(S, H - 0.1, H / 2 - 0.05); break;
    case 'halfwall': plate(S, 1, 0.5); break;
    case 'window':
      plate(S, 0.9, 0.45); plate(S, 0.55, H - 0.37); for (const x of [-1.05, 1.05]) { g.sh = 0.94; g.box(0.4, 1.32, 0.1, a, x, 1.55, 0); } g.sh = 1;
      for (const x of [-0.84, 0.84]) g.box(0.07, 1.32, 0.19, b, x, 1.55, 0); g.box(1.86, 0.08, 0.27, b, 0, 0.92, 0); g.box(1.75, 0.07, 0.19, b, 0, 2.17, 0); g.box(0.045, 1.24, 0.07, b, 0, 1.55, 0); g.box(1.64, 0.045, 0.07, b, 0, 1.6, 0); break;
    case 'door': {
      for (const x of [-0.975, 0.975]) { g.sh = 0.92; g.box(0.55, H - 0.1, 0.1, a, x, H / 2 - 0.05, 0); g.sh = 1; for (const y of [0.35, 1.35, 2.3]) g.box(0.55, 0.12, 0.15, b, x, y, 0); g.box(0.09, 2.24, 0.17, b, Math.sign(x) * 0.735, 1.12, 0); }
      g.box(1.56, 0.42, 0.12, a, 0, 2.43, 0); g.box(1.56, 0.1, 0.18, b, 0, 2.25, 0); g.box(S - 0.1, 0.05, 0.05, DK, 0, 2.33, 0.13); for (const x of [-1, 0, 1]) g.box(0.05, 0.12, 0.09, DK, x, 2.35, 0.1);
      break;
    }
    case 'roof': {
      const an = Math.atan2(1.4, S), len = 2.87, up = new T.Matrix4().makeRotationX(an).setPosition(0, 0.7, 0), m0 = g.m.clone(); deck(a, b, 0.18); g.m.multiply(up); g.raw(S - 0.02, 0.06, len, b, 0, -0.02, 0);
      if (wood) for (let k = 0; k < 7; k++) for (let i = 0; i < 6; i++) { g.sh = jit(i * 3 + k * 2); const o = k % 2 ? 0.1 : -0.1, x = -S / 2 + (i + 0.5) * S / 6 + o * (i > 0 && i < 5 ? 1 : 0.35); g.raw(S / 6 - 0.012, 0.028, len / 7 + 0.09, (i + k) % 5 ? a : b, x, 0.035, len / 2 - (k + 0.5) * len / 7, 0.09); }
      else for (let i = 0; i < 11; i++) { g.sh = jit(i); g.box(S / 11 * (alloy ? 0.94 : 0.55), alloy ? 0.05 : 0.07, len, i === 3 && !alloy ? b : a, -S / 2 + (i + 0.5) * S / 11, 0.025, 0); }
      g.sh = 1; for (const x of [-1, 1]) g.box(0.07, 0.15, len, b, x * (S / 2 - 0.035), 0.02, 0); g.m.copy(m0);
      g.box(S, 1.3, 0.07, a, 0, 0.66, -1.2); for (const x of [-0.8, 0, 0.8]) g.box(0.1, 1.3, 0.1, b, x, 0.66, -1.2); for (const x of [-1.2, 1.2]) for (let i = 0; i < 5; i++) { g.sh = jit(i); g.box(0.07, 0.14 + i * 0.27, 0.49, wood && i % 2 ? b : a, x, 0.07 + i * 0.135, 1 - i * 0.5); } g.sh = 1; break;
    }
    case 'stairs': for (let i = 0; i < 9; i++) { g.sh = jit(i); g.box(S * 0.86, 0.07, 0.34, a, 0, (i + 0.8) * H / 9, 1.1 - i * S / 9); g.box(S * 0.84, 0.05, 0.05, b, 0, (i + 0.8) * H / 9 - 0.05, 1.24 - i * S / 9); } g.sh = 1; for (const x of [-1, 1]) { g.box(0.09, 0.26, 3.6, b, x, H / 2 - 0.1, 0, Math.atan2(H, S)); for (let i = 0; i < 9; i += 2) g.cyl(0.018, 0.018, 0.012, '#4a5055', x * 1.05, (i + 0.8) * H / 9 - 0.03, 1.1 - i * S / 9, 0, 0, 1.571, 5); } break;
    case 'ladder': for (const x of [-0.3, 0.3]) g.box(0.08, H, 0.09, W2, x, H / 2, -1.09); for (let i = 0; i < 8; i++) { g.sh = jit(i); g.cyl(0.03, 0.03, 0.66, W1, 0, 0.2 + i * 0.34, -1.09, 0, 0, 1.571, 9); g.sh = 1; for (const x of [-0.3, 0.3]) g.box(0.1, 0.05, 0.11, '#4a5055', x, 0.2 + i * 0.34, -1.09); } break;
    case 'carbase': deck(RU, DK, 0.3); g.box(0.12, 0.02, 0.7, OR, 0, 0.012, -0.7); g.box(0.12, 0.02, 0.4, OR, -0.14, 0.012, -0.95, 0, -0.75); g.box(0.12, 0.02, 0.4, OR, 0.14, 0.012, -0.95, 0, 0.75); break;
    case 'hull': deck(W1, W2, 0.2); g.box(S - 0.02, 0.55, S - 0.02, W2, 0, -0.42, 0); g.box(S * 0.75, 0.15, S - 0.02, DK, 0, -0.72, 0); break;
    case 'rocketbase': deck(AL, '#8d979c', 0.3); for (const x of [-1, 1]) for (const z of [-1, 1]) { g.cyl(0.07, 0.07, 1.35, DK, x * 1.1, -0.95, z * 1.1); g.cyl(0.25, 0.3, 0.08, DK, x * 1.1, -1.6, z * 1.1); } break;
    case 'nosecone': g.box(S, 0.3, S, AL, 0, 0, 0); g.add(new T.CylinderGeometry(0.35, 1.7, 1.4, 4, 1).toNonIndexed(), AL, 0, 0.85, 0, 0, 0.785); g.cone(0.36, 1, OR, 0, 2, 0); break;
    case 'wheel': g.cyl(0.45, 0.45, 0.3, '#22211f', 0, -0.12, 0, 0, 0, 1.571, 18); g.cyl(0.2, 0.2, 0.34, RU, 0, -0.12, 0, 0, 0, 1.571); for (let i = 0; i < 9; i++) g.box(0.32, 0.07, 0.1, '#191817', 0, -0.12 + Math.cos(i * 0.698) * 0.44, Math.sin(i * 0.698) * 0.44, i * 0.698); break;
    case 'gasengine': case 'ionengine': g.cyl(0.45, 0.45, 0.35, DK, 0, -0.12, 0); g.cyl(0.25, 0.6, 0.8, p.t === 'gasengine' ? '#5b4a40' : '#4d7f95', 0, -0.7, 0, 0, 0, 0, 18); g.tor(0.47, 0.05, OR, 0, -0.2, 0, 1.57); break;
    case 'propeller': g.cyl(0.08, 0.08, 0.7, DK, 0, -0.5, 0.1, 1.57); break;
    default: device(g, p, st, d);
  }
}
function device(g, p, st, d) {
  const [w, h, l] = d.size, lit = st.lit || st.w;
  switch (p.t) {
    case 'campfire': for (let i = 0; i < 9; i++) g.ball(0.13, '#77736b', Math.cos(i * 0.7) * 0.42, 0.07, Math.sin(i * 0.7) * 0.42); for (let i = 0; i < 4; i++) g.cyl(0.05, 0.06, 0.6, W2, 0, 0.15, 0, 1.2, i * 1.57, 0, 6); if (st.w) for (let i = 0; i < 4; i++) g.cone(0.13, 0.5 + i * 0.08, i % 2 ? '#ffb03a' : '#ff6a1c', Math.cos(i * 1.7) * 0.1, 0.38, Math.sin(i * 1.7) * 0.1, 0, 0, 0, 5); break;
    case 'workbench': g.box(w, 0.12, l, W1, 0, h - 0.06, 0); for (const x of [-0.85, 0.85]) for (const z of [-0.35, 0.35]) g.box(0.12, h, 0.12, W2, x, h / 2, z); g.box(w, 0.08, l * 0.9, W2, 0, 0.3, 0); g.box(0.3, 0.2, 0.2, DK, 0.7, h + 0.1, 0.2); g.box(0.5, 0.03, 0.06, AL, -0.4, h + 0.02, 0, 0, 0.5); break;
    case 'furnace': g.cyl(0.52, 0.6, 1.1, '#77736c', 0, 0.55, 0, 0, 0, 0, 16); g.cyl(0.62, 0.64, 0.14, '#5b5852', 0, 0.07, 0, 0, 0, 0, 16); g.cyl(0.34, 0.54, 0.2, '#5b5852', 0, 1.2, 0, 0, 0, 0, 16); g.cyl(0.2, 0.24, 0.42, '#77736c', 0, 1.47, 0, 0, 0, 0, 12); g.cyl(0.24, 0.24, 0.06, '#5b5852', 0, 1.67, 0, 0, 0, 0, 12); for (const y of [0.32, 0.92]) g.tor(y > 0.5 ? 0.55 : 0.59, 0.022, DK, 0, y, 0, 1.571);
      g.box(0.62, 0.56, 0.16, '#5b5852', 0, 0.5, 0.52); g.box(0.44, 0.38, 0.12, st.w ? '#ff7a22' : '#1a1512', 0, 0.5, 0.56); for (const x of [-0.12, 0, 0.12]) g.cyl(0.014, 0.014, 0.4, DK, x, 0.5, 0.63, 0, 0, 0, 6); g.box(0.6, 0.05, 0.26, DK, 0, 0.22, 0.62); break;
    case 'bed': g.box(w, 0.3, l, W2, 0, 0.2, 0); g.box(w - 0.1, 0.18, l - 0.1, '#7b8b6a', 0, 0.44, 0); g.box(w - 0.3, 0.14, 0.4, '#d8d0bd', 0, 0.56, -0.75); break;
    case 'seat': g.box(0.65, 0.16, 0.65, DK, 0, 0.42, 0); g.box(0.65, 0.75, 0.13, DK, 0, 0.8, 0.3, 0.12); g.box(0.2, 0.36, 0.2, ME, 0, 0.18, 0); break;
    case 'planter':
      g.box(w, 0.42, l, W2, 0, 0.21, 0); g.box(w - 0.12, 0.05, l - 0.12, st.wet ? '#2f2219' : '#51392a', 0, 0.42, 0);
      (st.g || []).forEach((q, i) => { if (!q) return; const [c, k] = q, x = -0.7 + i * 0.7, z = 0.25 + k * 0.2; for (let j = 0; j < 5; j++) g.box(0.07, z, 0.2, j % 2 ? '#4f8a3a' : '#3f7431', x + Math.cos(j * 1.3) * 0.08, 0.42 + z / 2, Math.sin(j * 1.3) * 0.08, 0.35 * Math.sin(j), j, 0); if (k >= 4) for (let j = 0; j < 4; j++) g.ball(0.08, FRUIT[c], x + Math.cos(j * 1.6) * 0.17, 0.75 + j * 0.1, Math.sin(j * 1.6) * 0.17); }); break;
    case 'solar': g.box(0.12, 0.9, 0.12, DK, 0, 0.45, 0); g.box(w, 0.07, l, '#1e3558', 0, 0.95, 0, 0.35); for (let i = 0; i < 4; i++) g.box(0.03, 0.08, l, AL, -0.75 + i * 0.5, 0.96, 0, 0.35); break;
    case 'windmill': g.cyl(0.07, 0.13, 4, ME, 0, 2, 0); g.box(0.25, 0.25, 0.6, OR, 0, 4, -0.05); break;
    case 'lamp': g.cyl(0.04, 0.05, 1.2, DK, 0, 0.6, 0); g.cyl(0.16, 0.18, 0.05, DK, 0, 0.03, 0); g.ball(0.16, st.lit ? '#fff2b8' : '#7c7768', 0, 1.33, 0); break;
    case 'switch': case 'sensor': case 'logic': case 'controller': g.box(0.08, h * 0.7, 0.08, DK, 0, h * 0.35, 0); g.box(w, h * 0.4, l, p.t === 'controller' ? '#4a6675' : ME, 0, h * 0.8, 0); g.box(w * 0.5, 0.12, 0.05, st.on || st.w ? '#74e07b' : '#a33d2c', 0, h * 0.82, l / 2); break;
    case 'turret': g.cyl(0.12, 0.42, 0.7, DK, 0, 0.35, 0, 0, 0, 0, 6); break;
    case 'fueltank': case 'airtank': g.cyl(w / 2, w / 2, h * 0.8, p.t === 'airtank' ? '#5f8f9f' : OR, 0, h / 2, 0, 0, 0, 0, 18); g.ball(w / 2, AL, 0, h * 0.9, 0, 1, 0.3, 1); for (const y of [0.3, 0.7]) g.tor(w / 2, 0.04, DK, 0, h * y, 0, 1.57); break;
    case 'drill': for (let i = 0; i < 4; i++) g.box(0.1, 2.2, 0.1, OR, Math.cos(i * 1.57 + 0.78) * 0.6, 1.1, Math.sin(i * 1.57 + 0.78) * 0.6); g.box(0.8, 0.5, 0.8, DK, 0, 1.9, 0); break;
    case 'storage': g.box(w, h, l, W1, 0, h / 2, 0); for (const y of [0.15, h - 0.12]) g.box(w + 0.05, 0.1, l + 0.05, RU, 0, y, 0); break;
    case 'raincatcher': for (let i = 0; i < 4; i++) g.box(0.07, 1.3, 0.07, W2, Math.cos(i * 1.57 + 0.78) * 0.75, 0.65, Math.sin(i * 1.57 + 0.78) * 0.75); g.box(1.2, 0.04, 0.7, '#c9bd9c', 0, 1.15, -0.28, -0.35); g.box(1.2, 0.04, 0.7, '#c9bd9c', 0, 1.15, 0.28, 0.35 - 0.7 + 0.7); g.cyl(0.35, 0.3, 0.5, RU, 0, 0.25, 0); break;
    case 'generator': g.box(w, 0.12, l, DK, 0, 0.06, 0); g.cyl(0.33, 0.33, 0.72, '#8a3d2c', -0.25, 0.48, 0, 0, 0, 1.571, 16); for (let i = 0; i < 6; i++) g.box(0.03, 0.72, 0.72, DK, -0.55 + i * 0.12, 0.48, 0); g.box(0.42, 0.5, 0.6, ME, 0.42, 0.4, 0); g.box(0.24, 0.14, 0.04, lit ? '#8fe6a0' : DK, 0.42, 0.48, 0.31); g.cyl(0.05, 0.05, 0.5, DK, -0.5, 0.95, -0.2); g.cyl(0.07, 0.07, 0.06, RU, -0.5, 1.2, -0.2); break;
    case 'battery': g.box(w, h * 0.72, l, '#2f4a63', 0, h * 0.36, 0); g.box(w + 0.02, 0.06, l + 0.02, DK, 0, h * 0.72, 0); for (const x of [-0.24, 0.24]) g.cyl(0.07, 0.07, 0.16, x < 0 ? '#b5452f' : AL, x, h * 0.84, 0); g.box(0.1, 0.32, 0.03, '#e0b83c', 0, h * 0.4, l / 2, 0, 0, -0.4); for (let i = 0; i < 4; i++) g.box(0.05, 0.1, 0.03, lit ? '#74e07b' : DK, 0.18 + i * 0.07, 0.12, l / 2); break;
    case 'crafter': g.box(w, 0.7, l, ME, 0, 0.35, 0); g.box(w + 0.05, 0.07, l + 0.05, OR, 0, 0.72, 0); for (const x of [-0.68, 0.68]) g.box(0.1, 0.75, 0.1, DK, x, 1.08, -0.4); g.box(w - 0.1, 0.12, 0.14, OR, 0, 1.4, -0.4); g.box(0.45, 0.22, 0.04, lit ? '#8fe6a0' : DK, -0.4, 0.45, l / 2); break;
    case 'recycler': g.box(w, 0.75, l, '#4f6b48', 0, 0.38, 0); g.add(new T.CylinderGeometry(0.74, 0.42, 0.6, 4, 1), ME, 0, 1.12, 0, 0, 0.785); for (const x of [-0.18, 0.18]) { g.cyl(0.13, 0.13, 0.75, DK, x, 1.32, 0, 1.571); for (let i = 0; i < 6; i++) g.box(0.34, 0.05, 0.06, AL, x, 1.32, -0.32 + i * 0.13, 0, 0, i * 0.6); } g.box(0.6, 0.3, 0.12, DK, 0, 0.25, l / 2); g.box(0.2, 0.08, 0.03, lit ? '#8fe6a0' : '#a33d2c', 0.35, 0.62, l / 2); break;
    case 'pump': g.cyl(0.36, 0.4, 0.14, DK, 0, 0.07, 0); g.cyl(0.24, 0.24, 0.72, '#33779c', 0, 0.48, 0, 0, 0, 0, 16); g.ball(0.24, '#33779c', 0, 0.84, 0, 1, 0.6, 1, 2); g.cyl(0.09, 0.09, 0.75, ME, 0, 0.42, 0, 0, 0, 1.571); for (const x of [-0.36, 0.36]) g.cyl(0.13, 0.13, 0.06, RU, x, 0.42, 0, 0, 0, 1.571); g.tor(0.14, 0.025, OR, 0, 1.03, 0, 1.571); g.cyl(0.02, 0.02, 0.12, DK, 0, 0.98, 0); break;
    case 'sprinkler': g.cyl(0.18, 0.2, 0.06, DK, 0, 0.03, 0); g.cyl(0.04, 0.04, 0.75, ME, 0, 0.4, 0); break;
    case 'booster': g.box(w, 0.1, l, DK, 0, 0.05, 0); g.cyl(0.3, 0.3, 0.8, '#6d4b8a', 0, 0.42, 0, 0, 0, 1.571, 16); for (const x of [-0.42, 0, 0.42]) g.cyl(0.36, 0.36, 0.07, AL, x, 0.42, 0, 0, 0, 1.571, 16); g.ball(0.1, '#d67bff', 0, 0.78, 0); break;
    case 'techstation': g.box(w, 0.8, l * 0.8, ME, 0, 0.4, 0); g.box(w + 0.04, 0.06, l, DK, 0, 0.83, 0.05, 0.15); g.box(1.3, 0.7, 0.08, DK, 0, 1.3, -0.15, -0.1); g.box(1.18, 0.58, 0.03, '#2b7f94', 0, 1.3, -0.1, -0.1); for (let i = 0; i < 4; i++) g.box(0.3 + (i * 7 % 4) * 0.12, 0.05, 0.02, '#a5ecf5', -0.25, 1.48 - i * 0.12, -0.075, -0.1); for (let i = 0; i < 6; i++) g.box(0.12, 0.03, 0.12, AL, -0.45 + i * 0.18, 0.88, 0.12, 0.15); g.cyl(0.015, 0.015, 0.5, AL, 0.6, 1.8, -0.18); break;
    case 'oxygen': g.box(w, 0.5, l, '#5f8f9f', 0, 0.25, 0); for (const x of [-0.27, 0.27]) { g.cyl(0.22, 0.22, 0.95, '#d5e4e6', x, 0.97, 0, 0, 0, 0, 16); g.ball(0.22, '#d5e4e6', x, 1.44, 0, 1, 0.7, 1, 2); g.tor(0.225, 0.025, OR, x, 1.1, 0, 1.571); } g.cyl(0.05, 0.05, 0.55, DK, 0, 1.62, 0, 0, 0, 1.571); g.tor(0.17, 0.03, DK, 0, 0.27, l / 2); g.box(0.28, 0.05, 0.04, lit ? '#8fe6a0' : ME, 0, 0.27, l / 2); break;
    case 'suitstation': g.box(w, h, 0.12, '#5f8f9f', 0, h / 2, -0.19); for (const x of [-0.36, 0.36]) g.box(0.08, h, l, DK, x, h / 2, 0); g.box(w, 0.1, l, OR, 0, h - 0.05, 0); g.box(w, 0.1, l, DK, 0, 0.05, 0); g.m.multiply(new T.Matrix4().makeTranslation(0, 0.45, 0.02)); thing(g, 'suit'); break;
    default: g.box(w, h * 0.85, l, ['oxygen', 'suitstation'].includes(p.t) ? '#5f8f9f' : ME, 0, h * 0.43, 0); g.box(w * 0.7, h * 0.15, l * 0.7, DK, 0, h * 0.9, 0); g.box(w * 0.6, h * 0.25, 0.05, lit ? '#8fe6a0' : DK, 0, h * 0.6, l / 2 + 0.01); g.box(w + 0.05, 0.08, l + 0.05, OR, 0, h * 0.25, 0);
  }
}

export function natural(kind, type) {
  const g = new Geo();
  if (kind === 'tree') tree(g, type);
  else if (kind === 'rock' || kind === 'ore') {
    const c = kind === 'ore' ? { titan: '#5d6f7d', crystal: '#54455f', ice: '#a9c9d4' }[type] : ['#7b7870', '#8b8375', '#6b5248', '#7a5d4e'][type], r = new T.IcosahedronGeometry(0.9, 2), P = r.attributes.position, s = Number(type) || String(type).length;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + Math.sin(x * 4 + s) * 0.12 + Math.sin(y * 5 + z * 3 + s) * 0.13; P.setXYZ(i, x * k * 1.15, y * k * 0.75 + 0.15, z * k); }
    r.computeVertexNormals(); g.add(r, c);
    if (kind === 'ore') for (let i = 0; i < 7; i++) g.cone(0.13, 0.7, { titan: '#c5d4dd', crystal: '#d67bff', ice: '#e8fbff' }[type], Math.cos(i * 0.9) * 0.6, 0.7, Math.sin(i * 0.9) * 0.6, Math.sin(i * 0.9) * 0.6, 0, -Math.cos(i * 0.9) * 0.6, 5);
  } else if (kind === 'bush') {
    g.ctr = [0, -0.2, 0]; for (let i = 0; i < 34; i++) { const a = i * 2.4, r = Math.sqrt(i / 34) * 0.6; g.leaf(0.55, 0.5, i % 2 ? '#56823c' : '#689647', Math.cos(a) * r, 0.15 + (0.7 - r) * (0.4 + (i * 7 % 5) / 7), Math.sin(a) * r, i, i * 2, i); }
    g.ctr = null; for (let i = 0; i < 9; i++) g.ball(0.07, FRUIT[type], Math.cos(i * 2.4) * 0.48, 0.25 + (i % 3) * 0.12, Math.sin(i * 2.4) * 0.48);
  } else scrap(g, type);
  return g.done();
}
function tree(g, type) {
  const leaf = { oak: ['#557a35', '#688f40'], birch: ['#75893c', '#879a48'], pine: ['#457056', '#55805d'], palm: ['#6d9c47', '#5c8a3e'] }[type], bark = type === 'birch' ? '#c9c4b6' : '#5d4634', h = 6.2;
  // A slightly bowed trunk with a flare at the root.
  { const r = new T.CylinderGeometry(0.1, 0.31, h, 10, 6), P = r.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) / h + 0.5, b = Math.sin(t * Math.PI) * 0.09; P.setX(i, P.getX(i) + b); P.setZ(i, P.getZ(i) - b * 0.6); } r.computeVertexNormals(); g.add(r, bark, 0, h / 2, 0); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; g.cone(0.12, 0.75, bark, Math.sin(a) * 0.27, 0.22, Math.cos(a) * 0.27, -0.42, a, 0, 5); }
  if (type === 'pine') { g.ctr = [0, 1, 0]; g.cyl(0.03, 0.1, 2.2, bark, 0.04, 6.9, 0.04, 0, 0, 0, 6); for (let i = 0; i < 74; i++) { const k = i / 74, l = (1 - k) * 2.15 + 0.35; g.frond(1, 0.5 + l * 0.42, l, 0.12, 0.35 + l * 0.22, leaf[i % 2], 0, 1.5 + k * 6.3, 0, i * 2.4, 2); } g.ctr = null; return; }
  if (type === 'palm') { g.ctr = [0, 3.6, 0]; for (let i = 0; i < 15; i++) { const up = i % 3; g.frond(2, 1.15, 2.9 - up * 0.3, 0.5 + up * 0.75, 2.1 - up * 0.25, leaf[i % 2], 0.05, 6.15, 0.05, i * 2.4, 5); } g.ctr = null; for (let i = 0; i < 4; i++) g.ball(0.13, '#6b4a2c', Math.sin(i * 1.6) * 0.2, 6.02, Math.cos(i * 1.6) * 0.2); return; }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; g.cyl(0.03, 0.1, 2.4, bark, Math.sin(a) * 0.8, 3.6 + i * 0.4, Math.cos(a) * 0.8, 0.85, a, 0, 5); }
  if (leaf) { g.ctr = [0, 4.4, 0]; const n = type === 'birch' ? 120 : 150; for (let i = 0; i < n; i++) { const a = i * 2.4, y = 1 - i / (n / 2), r = Math.sqrt(Math.max(0, 1 - y * y)), k = 1.25 + ((i * 37) % 17) / 14, sz = 1.05 + (i % 5) * 0.12; g.leaf(sz, sz, leaf[i % 2], Math.cos(a) * r * k, 5.6 + y * k * 0.95, Math.sin(a) * r * k, i, i * 2.1, i * 0.7); } g.ctr = null; }
}
function scrap(g, t) {
  switch (t) {
    case 'stick': for (let i = 0; i < 3; i++) g.cyl(0.025, 0.045, 0.9, '#7a5a3c', i * 0.1 - 0.1, 0.05 + i * 0.03, 0, 1.57, i * 0.5, 0, 6); break;
    case 'pebble': for (let i = 0; i < 4; i++) g.ball(0.12, '#8a867c', Math.cos(i * 1.6) * 0.17, 0.06, Math.sin(i * 1.9) * 0.17, 1.2, 0.7, 1); break;
    case 'fern': g.ctr = [0, -0.6, 0]; for (let i = 0; i < 9; i++) g.frond(2, 0.3, 0.62 + (i % 3) * 0.1, 0.6, 0.55, i % 2 ? '#6b9a48' : '#5a883e', 0, 0.02, 0, i * 0.7); g.ctr = null; break;
    case 'plate': g.box(0.8, 0.04, 0.6, ME, 0, 0.07, 0, 0.06, 0, 0.08); g.box(0.8, 0.06, 0.06, RU, 0, 0.1, 0.2, 0.06, 0, 0.08); break;
    case 'gear': g.cyl(0.26, 0.26, 0.09, RU, 0, 0.07, 0); for (let i = 0; i < 10; i++) g.box(0.1, 0.09, 0.1, RU, Math.cos(i * 0.628) * 0.29, 0.07, Math.sin(i * 0.628) * 0.29, 0, -i * 0.628); g.cyl(0.08, 0.08, 0.1, DK, 0, 0.075, 0); break;
    case 'spring': for (let i = 0; i < 7; i++) g.tor(0.12, 0.018, AL, -0.24 + i * 0.08, 0.13, 0, 0.15, 1.57); break;
    case 'pipe': g.cyl(0.09, 0.09, 1, ME, 0, 0.1, 0, 1.57); g.cyl(0.13, 0.13, 0.1, RU, 0, 0.1, 0.45, 1.57); break;
    case 'coil': for (let i = 0; i < 4; i++) g.tor(0.2, 0.035, '#c07a42', 0, 0.05 + i * 0.05, 0, 1.57); break;
    case 'board': g.box(0.5, 0.03, 0.35, '#2f6b45', 0, 0.05, 0, 0, 0, 0.05); for (let i = 0; i < 5; i++) g.box(0.08, 0.05, 0.07, i % 2 ? DK : '#c9a94f', -0.18 + i * 0.09, 0.09, (i % 3) * 0.1 - 0.1); break;
    case 'tire': g.tor(0.32, 0.12, '#242321', 0, 0.12, 0, 1.57); break;
    case 'canister': g.cyl(0.17, 0.17, 0.5, OR, 0, 0.17, 0, 1.57); g.cyl(0.06, 0.06, 0.1, DK, 0, 0.17, 0.3, 1.57); break;
    case 'bracket': g.box(0.6, 0.07, 0.12, ME, 0, 0.05, 0); g.box(0.07, 0.4, 0.12, ME, 0.27, 0.22, 0); break;
    case 'antenna': g.cyl(0.015, 0.03, 1.1, AL, 0, 0.12, 0, 1.45); g.cyl(0.25, 0.04, 0.12, AL, 0, 0.14, 0.4, 1.3); break;
    case 'fin': g.box(0.12, 1.8, 2.2, AL, 0, 0.8, 0, 0.3, 0, 0.35); g.box(0.16, 0.2, 2.2, OR, -0.28, 1.55, -0.25, 0.3, 0, 0.35); break;
    case 'nozzle': g.cyl(0.4, 1.1, 1.7, '#5b4a40', 0, 0.8, 0, 0.5, 0, 0, 20); g.tor(0.42, 0.09, DK, 0, 1.55, 0.4, 2.07); break;
    case 'hull': for (let i = 0; i < 6; i++) { const a = -0.8 + i * 0.32; g.box(0.54, 0.07, 2.4, i % 3 ? AL : ME, Math.sin(a) * 1.6, Math.cos(a) * 1.6 - 0.9, 0, 0, 0, -a); } g.box(2.2, 0.1, 0.12, RU, 0, 0.5, 0.6, 0, 0, 0.05); break;
    case 'tank': g.cyl(0.65, 0.65, 2, ME, 0, 0.5, 0, 1.57, 0, 0, 16); g.ball(0.65, RU, 0, 0.5, 1, 1, 1, 0.5); break;
    default: for (let i = 0; i < 3; i++) g.box(0.12, 0.12, 2.3, RU, i * 0.4 - 0.4, 0.4 + (i % 2) * 0.35, 0, 0.18); for (let i = 0; i < 5; i++) g.box(0.9, 0.07, 0.07, DK, 0, 0.5, -0.9 + i * 0.45, 0, 0, i % 2 ? 0.4 : -0.4);
  }
}
// First-person gloved hands and whatever they hold. The tool points up, its head faces away (-z).
function glove(g, x, y, z) { g.ball(0.052, '#6d5236', x, y, z, 1, 0.85, 1.15, 3); for (let k = 0; k < 4; k++) g.ball(0.018, '#5f4730', x - 0.036 + k * 0.024, y + 0.018, z - 0.048, 0.8, 1.3, 1.2, 2); g.ball(0.02, '#5f4730', x - 0.05, y + 0.015, z - 0.01, 0.9, 1.1, 1.8, 2); }
export function offhand() { const g = new Geo(); glove(g, 0, 0, 0); return g.done(); }
// A forearm from the wrist back along +z. view.js keeps it pointing at an elbow out of sight.
export function sleeve() { const g = new Geo(); g.cyl(0.036, 0.04, 0.07, '#6d5236', 0, 0, 0.05, 1.5708, 0, 0, 14); g.cyl(0.05, 0.052, 0.05, '#3c352c', 0, 0, 0.1, 1.5708, 0, 0, 16); g.cyl(0.046, 0.075, 0.75, '#59624a', 0, 0, 0.49, 1.5708, 0, 0, 16); return g.done(); }
export function held(i) {
  const g = new Geo(); glove(g, 0, 0, 0);
  if (i && TOOLS.includes(i)) item(g, i); else if (i) { g.m.makeScale(0.15, 0.15, 0.15).setPosition(0, 0.05, -0.05); item(g, i); }
  return g.done();
}
const TOOLS = ['hammer', 'hatchet', 'pickaxe', 'shovel', 'cutter', 'linker', 'lamp_hand', 'boltgun', 'rifle', 'scatter'];
export const isTool = i => TOOLS.includes(i);
// One model per item, used in the hand, on the ground and for its picture.
export function item(g, i) {
  const HD = '#33291f', IR = '#6b7074', SL = '#9ba1a5', PO = '#c5cbce', GU = '#2d3134', GR = '#4a5055', WD = '#7d5a3a', Z = -0.04;
  // A turned handle: swells at the end and the grip, thinner below the head, with a leather wrap.
  const stick = (l, wrap = true) => { g.turn([[0, -0.092], [0.02, -0.092], [0.0235, -0.082], [0.022, -0.06], [0.0175, -0.03], [0.018, 0.02], [0.019, 0.07], [0.0155, 0.13], [0.0145, l * 0.6], [0.0165, l - 0.1], [0.0165, l - 0.085], [0, l - 0.083]], '#8a6440', 0, 0, Z, 0, 0, 0, 16, 0.86, 1.12); if (wrap) for (let k = 0; k < 8; k++) g.turn([[0.0205, 0], [0.0232, 0.004], [0.0232, 0.013], [0.0205, 0.017]], HD, 0, -0.058 + k * 0.0165, Z, 0.09, k, 0, 14); };
  const screw = (x, y, z, r = 0.005) => { g.cyl(r, r, 0.004, PO, x, y, z, 0, 0, 1.571, 8); g.raw(0.005, r * 0.35, r * 1.5, GU, x, y, z, 0.6); };
  if (i === 'hammer') {
    stick(0.42); g.side([[-0.026, 0.283], [0.022, 0.281], [0.03, 0.29], [0.03, 0.327], [0.02, 0.335], [-0.02, 0.337], [-0.03, 0.326]], 0.044, IR, 0, 0, Z, 0.005); g.box(0.02, 0.012, 0.028, '#c79a63', 0, 0.338, Z);
    g.turn([[0.0165, 0], [0.0145, 0.018], [0.0155, 0.032], [0.026, 0.044], [0.0285, 0.05]], IR, 0, 0.308, -0.062, -1.571, 0, 0, 8); g.turn([[0.0285, 0], [0.0305, 0.004], [0.0305, 0.024], [0.027, 0.029], [0, 0.0305]], SL, 0, 0.308, -0.112, -1.571, 0, 0, 20);
    for (const x of [-1, 1]) g.side([[-0.02, 0.294], [-0.02, 0.331], [-0.05, 0.331], [-0.085, 0.32], [-0.115, 0.296], [-0.132, 0.264], [-0.126, 0.262], [-0.106, 0.284], [-0.078, 0.299], [-0.048, 0.302]], 0.017, SL, x * 0.0125, 0, Z, 0.0028, null, 0, x * 0.07);
  } else if (i === 'hatchet') {
    stick(0.45); g.side([[-0.045, 0.29], [-0.052, 0.3], [-0.052, 0.345], [-0.045, 0.355], [0.025, 0.35], [0.06, 0.36], [0.1, 0.385], [0.1, 0.24], [0.062, 0.275], [0.025, 0.292]], 0.034, IR, 0, 0, Z, 0.004, [0.0, 0.1, 0.42]);
    g.side([[0.092, 0.381], [0.112, 0.391], [0.127, 0.36], [0.132, 0.315], [0.127, 0.27], [0.112, 0.232], [0.092, 0.243], [0.1, 0.28], [0.103, 0.315], [0.1, 0.35]], 0.015, PO, 0, 0, Z, 0.001, [0.09, 0.13, 0.12]); g.box(0.012, 0.01, 0.045, '#c79a63', 0, 0.366, Z); for (const x of [-1, 1]) g.cyl(0.008, 0.008, 0.004, SL, x * 0.0175, 0.32, Z, 0, 0, 1.571, 10);
  } else if (i === 'pickaxe') {
    stick(0.48); g.box(0.045, 0.075, 0.062, IR, 0, 0.365, Z); g.box(0.016, 0.012, 0.03, '#c79a63', 0, 0.404, Z);
    g.side([[0.02, 0.345], [0.02, 0.388], [0.09, 0.38], [0.16, 0.357], [0.225, 0.315], [0.25, 0.288], [0.215, 0.305], [0.15, 0.333], [0.085, 0.347]], 0.032, SL, 0, 0, Z, 0.004, [0.05, 0.25, 0.28]);
    g.side([[-0.02, 0.388], [-0.02, 0.345], [-0.085, 0.343], [-0.15, 0.325], [-0.2, 0.298], [-0.208, 0.312], [-0.16, 0.352], [-0.09, 0.378]], 0.032, IR, 0, 0, Z, 0.004); g.box(0.058, 0.012, 0.022, PO, 0, 0.306, 0.164, 0.55); for (const x of [-1, 1]) screw(x * 0.0235, 0.365, Z, 0.008);
  } else if (i === 'shovel') {
    g.m = g.m.clone().multiply(new T.Matrix4().makeTranslation(0, -0.17, 0));
    g.turn([[0, -0.2], [0.0165, -0.2], [0.0165, 0.1], [0.0175, 0.34], [0, 0.35]], '#8a6440', 0, 0, Z, 0, 0, 0, 14); g.turn([[0.0215, 0], [0.0235, 0.004], [0.0235, 0.115], [0.0195, 0.13]], IR, 0, 0.3, Z, 0, 0, 0, 14); for (const y of [0.33, 0.39]) screw(0.0235, y, Z, 0.006);
    for (const x of [-1, 1]) g.box(0.014, 0.095, 0.018, IR, x * 0.033, -0.23, Z, 0, 0, x * 0.55); g.cyl(0.0135, 0.0135, 0.125, HD, 0, -0.268, Z, 0, 0, 1.571, 12);
    const b = new T.BoxGeometry(0.19, 0.27, 0.007, 10, 9, 1), P = b.attributes.position; for (let k = 0; k < P.count; k++) { const u = P.getX(k) / 0.095, t = P.getY(k) / 0.27 + 0.5, q = Math.max(0, (t - 0.45) / 0.55), wd = Math.sqrt(1 - Math.min(0.995, q ** 1.8)); P.setXYZ(k, u * 0.095 * wd, P.getY(k), P.getZ(k) - (1 - u * u) * 0.024 * (1 - q * q) + t * t * 0.01 + 0.01); } b.computeVertexNormals(); g.add(b, IR, 0, 0.545, Z);
    g.turn([[0.012, 0], [0.017, 0.02], [0.009, 0.12], [0.002, 0.16]], IR, 0, 0.42, Z - 0.006, 0.04, 0, 0, 10); for (const x of [-1, 1]) g.box(0.072, 0.012, 0.022, SL, x * 0.056, 0.413, Z + 0.004);
  } else if (i === 'cutter') {
    g.side([[-0.03, 0.02], [-0.03, 0.105], [0, 0.125], [0.12, 0.125], [0.165, 0.105], [0.165, 0.045], [0.13, 0.025]], 0.062, OR, 0, 0, 0, 0.007); g.side([[-0.045, -0.085], [-0.02, 0.03], [0.03, 0.03], [0.012, -0.085]], 0.034, HD, 0, 0, 0, 0.006);
    g.cyl(0.036, 0.036, 0.1, GU, 0, 0.115, -0.05, 1.571, 0, 0, 16); for (let k = 0; k < 5; k++) g.cyl(0.039, 0.039, 0.006, GR, 0, 0.115, -0.015 - k * 0.018, 1.571, 0, 0, 16); for (const x of [-1, 1]) for (const [y, z] of [[0.045, 0.005], [0.045, -0.13], [0.1, -0.14]]) screw(x * 0.032, y, z);
    g.box(0.022, 0.045, 0.12, GR, 0.028, 0.085, -0.2); g.cyl(0.095, 0.095, 0.005, PO, 0, 0.09, -0.25, 0, 0, 1.571, 36); for (let k = 0; k < 18; k++) g.raw(0.007, 0.017, 0.014, '#e2e6e8', 0, 0.09 + Math.cos(k * 0.349) * 0.096, -0.25 + Math.sin(k * 0.349) * 0.096, k * 0.349 + 0.5); g.cyl(0.028, 0.028, 0.02, GU, 0, 0.09, -0.25, 0, 0, 1.571, 14); screw(-0.012, 0.09, -0.25, 0.01);
    const n = 9; for (let k = 0; k < n; k++) { const a = -0.5 + k * 0.24; g.box(0.03, 0.029, 0.012, OR, 0, 0.09 + Math.cos(a) * 0.112, -0.25 + Math.sin(a) * 0.112, a); } g.tor(0.03, 0.005, GR, 0, 0.005, -0.045, 0, 1.571);
  } else if (i === 'rifle') {
    // Receiver, dust cover, wooden handguard and stock, curved magazine, gas tube, sights and muzzle brake.
    g.side([[-0.075, 0.05], [-0.075, 0.1], [-0.055, 0.112], [0.17, 0.112], [0.185, 0.1], [0.185, 0.052]], 0.04, IR, 0, 0, 0, 0.004); g.side([[-0.055, 0.105], [-0.045, 0.128], [0.12, 0.128], [0.13, 0.105]], 0.031, GR, 0, 0, 0, 0.006); for (let k = 0; k < 5; k++) g.raw(0.0325, 0.003, 0.008, GU, 0, 0.124, 0.03 - k * 0.026);
    g.box(0.004, 0.02, 0.07, GU, 0.0205, 0.092, -0.06); g.cyl(0.005, 0.005, 0.028, PO, 0.033, 0.094, -0.035, 0, 0, 1.571, 10); g.ball(0.008, GU, 0.048, 0.094, -0.035, 1, 1, 1, 2);
    g.side([[0.185, 0.052], [0.185, 0.095], [0.2, 0.101], [0.36, 0.098], [0.375, 0.09], [0.372, 0.06], [0.35, 0.05]], 0.044, WD, 0, 0, 0, 0.006); for (let k = 0; k < 4; k++) for (const x of [-1, 1]) g.raw(0.003, 0.01, 0.026, GU, x * 0.0215, 0.08, -0.215 - k * 0.04); g.box(0.047, 0.05, 0.012, GR, 0, 0.075, -0.186); g.box(0.043, 0.042, 0.012, GR, 0, 0.076, -0.374);
    g.cyl(0.0095, 0.0095, 0.36, GU, 0, 0.083, -0.5, 1.571, 0, 0, 14); g.cyl(0.0075, 0.0075, 0.16, GR, 0, 0.107, -0.4, 1.571, 0, 0, 12); g.box(0.02, 0.045, 0.02, GR, 0, 0.095, -0.48); g.cyl(0.0145, 0.0145, 0.06, GR, 0, 0.083, -0.69, 1.571, 0, 0, 14); for (const z of [-0.675, -0.69, -0.705]) g.raw(0.031, 0.008, 0.006, GU, 0, 0.083, z);
    g.box(0.018, 0.02, 0.018, GR, 0, 0.098, -0.61); g.box(0.0035, 0.028, 0.004, GU, 0, 0.12, -0.61); for (const x of [-1, 1]) g.box(0.003, 0.026, 0.014, GR, x * 0.011, 0.118, -0.61); g.box(0.024, 0.014, 0.028, GR, 0, 0.128, -0.14); for (const x of [-1, 1]) g.raw(0.007, 0.01, 0.005, GU, x * 0.007, 0.139, -0.13);
    g.side([[0.075, 0.055], [0.138, 0.055], [0.146, 0.0], [0.166, -0.06], [0.185, -0.092], [0.13, -0.115], [0.108, -0.07], [0.085, -0.01]], 0.027, GR, 0, 0, 0, 0.003); for (const [f, y] of [[0.115, 0.012], [0.124, -0.025], [0.14, -0.06]]) g.box(0.03, 0.004, 0.05, GU, 0, y, -f, 0.22);
    g.tor(0.026, 0.0035, GR, 0, 0.042, -0.045, 0, 1.571); g.box(0.005, 0.024, 0.007, GU, 0, 0.042, -0.042, 0.25); g.side([[-0.03, -0.055], [-0.018, 0.055], [0.018, 0.055], [0.004, -0.06]], 0.03, WD, 0, 0, 0, 0.007);
    g.side([[-0.07, 0.055], [-0.07, 0.098], [-0.13, 0.092], [-0.25, 0.082], [-0.25, -0.02], [-0.225, -0.022], [-0.12, 0.038]], 0.033, WD, 0, 0, 0, 0.007); g.box(0.035, 0.104, 0.012, GU, 0, 0.031, 0.254);  for (const x of [-1, 1]) for (const z of [0.05, -0.02, -0.155]) screw(x * 0.0205, 0.068, z);
  } else if (i === 'scatter') {
    // Pump gun: barrel over a tube magazine, ribbed wooden pump, steel receiver, full stock.
    g.side([[-0.08, 0.052], [-0.08, 0.1], [-0.05, 0.124], [0.13, 0.124], [0.15, 0.114], [0.15, 0.044], [-0.02, 0.044]], 0.044, IR, 0, 0, 0, 0.006); g.box(0.004, 0.026, 0.085, GU, 0.0225, 0.098, -0.075); g.cyl(0.0115, 0.0115, 0.062, '#a83f34', 0.0175, 0.098, -0.072, 1.571, 0, 0, 10);
    g.cyl(0.0155, 0.0155, 0.5, GU, 0, 0.106, -0.39, 1.571, 0, 0, 16); g.cyl(0.0185, 0.0185, 0.022, GR, 0, 0.106, -0.637, 1.571, 0, 0, 16); g.cyl(0.0115, 0.0115, 0.01, '#101214', 0, 0.106, -0.645, 1.571, 0, 0, 12); g.cyl(0.0135, 0.0135, 0.42, GR, 0, 0.07, -0.35, 1.571, 0, 0, 14); g.cyl(0.0165, 0.0165, 0.026, SL, 0, 0.07, -0.565, 1.571, 0, 0, 14); g.box(0.026, 0.066, 0.016, GR, 0, 0.09, -0.535);
    g.turn([[0.015, 0], [0.026, 0.006], [0.028, 0.02], [0.028, 0.13], [0.025, 0.148], [0.015, 0.152]], WD, 0, 0.07, -0.225, -1.571, 0, 0, 16); for (let k = 0; k < 7; k++) g.turn([[0.027, 0], [0.0305, 0.002], [0.0305, 0.007], [0.027, 0.009]], '#6e4d30', 0, 0.07, -0.245 - k * 0.0158, -1.571, 0, 0, 16);
    g.ball(0.0045, '#e0b83c', 0, 0.125, -0.635, 1, 1, 1, 2); g.box(0.008, 0.005, 0.43, GR, 0, 0.123, -0.4); g.tor(0.027, 0.0035, GR, 0, 0.036, -0.045, 0, 1.571); g.box(0.005, 0.024, 0.007, GU, 0, 0.036, -0.042, 0.25);
    g.side([[-0.075, 0.05], [-0.075, 0.104], [-0.12, 0.094], [-0.26, 0.09], [-0.26, -0.035], [-0.23, -0.035], [-0.13, 0.012], [-0.06, 0.0], [-0.03, -0.045], [0.0, -0.045], [0.0, 0.045]], 0.036, WD, 0, 0, 0, 0.008); g.box(0.038, 0.128, 0.016, HD, 0, 0.0275, 0.266); for (const x of [-1, 1]) for (const [y, z] of [[0.065, 0.04], [0.065, -0.115], [0.106, 0.02]]) screw(x * 0.0225, y, z, 0.006);
  } else if (i === 'boltgun') {
    // Crossbow: wooden stock, spring-steel limbs, string, loaded bolt, foot loop.
    g.side([[-0.25, 0.09], [-0.12, 0.088], [-0.06, 0.1], [0.44, 0.1], [0.455, 0.09], [0.45, 0.06], [0.3, 0.052], [0.03, 0.05], [0.0, -0.055], [-0.034, -0.055], [-0.028, 0.03], [-0.12, 0.022], [-0.23, -0.02], [-0.25, -0.02]], 0.038, '#8a6440', 0, 0, 0, 0.007); g.box(0.04, 0.112, 0.014, HD, 0, 0.034, 0.254); g.raw(0.012, 0.004, 0.42, GU, 0, 0.1, -0.23); for (const x of [-1, 1]) g.box(0.006, 0.008, 0.36, GR, x * 0.011, 0.102, -0.25);
    g.box(0.056, 0.06, 0.05, IR, 0, 0.078, -0.42); for (const x of [-1, 1]) { let px = 0.02, pz = -0.43, an = 0.12; for (let k = 0; k < 7; k++) { const l = 0.04; g.box(l + 0.006, 0.026 - k * 0.0022, 0.011 - k * 0.0006, k ? SL : IR, x * (px + Math.cos(an) * l / 2), 0.09, pz + Math.sin(an) * l / 2, 0, -x * an); px += Math.cos(an) * l; pz += Math.sin(an) * l; an += 0.1; } g.cyl(0.006, 0.006, 0.03, GU, x * px, 0.09, pz, 0, 0, 0, 8); const dx = px, dz = -0.13 - pz, L = Math.hypot(dx, dz); g.cyl(0.0022, 0.0022, L, '#d8cdb0', x * px / 2, 0.106, (pz - 0.13) / 2, 1.571, x * Math.atan2(-dx, dz), 0, 5); for (const z of [-0.2, -0.3]) screw(x * 0.0195, 0.075, z, 0.006); }
    g.cyl(0.0048, 0.0048, 0.33, '#c79a63', 0, 0.109, -0.3, 1.571, 0, 0, 8); g.cone(0.0095, 0.035, PO, 0, 0.109, -0.48, -1.571, 0, 0, 6); for (const a of [0.6, 2.5, 4.7]) g.raw(0.0015, 0.014, 0.045, OR, Math.sin(a) * 0.01, 0.109 + Math.cos(a) * 0.01, -0.165, 0, 0, -a);
    g.tor(0.036, 0.005, GR, 0, 0.062, -0.485, 1.571); g.box(0.022, 0.022, 0.03, GR, 0, 0.108, -0.12); g.tor(0.026, 0.0035, GR, 0, 0.032, -0.05, 0, 1.571); g.box(0.005, 0.024, 0.007, GU, 0, 0.032, -0.047, 0.25); g.box(0.012, 0.03, 0.006, GR, 0, 0.126, -0.07);
  }
  else if (i === 'linker' || i === 'lamp_hand') { g.box(0.05, 0.07, 0.16, OR, 0, 0.055, -0.08); g.cyl(0.03, 0.02, 0.05, i === 'linker' ? '#5fc4d6' : '#fff2b8', 0, 0.055, -0.18, 1.57); }
  else thing(g, i);
}
const bar = (g, c, n = 3) => { for (let k = 0; k < n; k++) g.box(0.32, 0.16, 0.9, c, k === 2 ? 0 : k * 0.4 - 0.2, k === 2 ? 0.26 : 0.08, 0, 0, k === 2 ? 0.3 : 0); };
const heap = (g, c, r = 0.2, n = 9) => { for (let k = 0; k < n; k++) g.ball(r, c, Math.cos(k * 2.4) * 0.12 * Math.sqrt(k), r * 0.8 + (n - k) * 0.035, Math.sin(k * 2.4) * 0.12 * Math.sqrt(k), 1, 0.85, 1); };
const flask = (g, c) => { g.cyl(0.24, 0.24, 0.62, c, 0, 0.31, 0, 0, 0, 0, 14); g.cyl(0.1, 0.22, 0.16, c, 0, 0.7, 0, 0, 0, 0, 14); g.cyl(0.11, 0.11, 0.1, DK, 0, 0.82, 0); g.cyl(0.25, 0.25, 0.1, '#e4dcc8', 0, 0.3, 0, 0, 0, 0, 14); };
function thing(g, i) {
  const seed = i.startsWith('seed_') && FRUIT[i.slice(5)];
  if (seed) { g.box(0.6, 0.76, 0.1, '#c9b68c', 0, 0.38, 0, -0.12); g.box(0.6, 0.1, 0.12, '#8f7b52', 0, 0.74, -0.09, -0.12); g.ball(0.17, seed, 0, 0.36, 0.09, 1, 1, 0.4, 2); return; }
  switch (i) {
    case 'wood': for (let k = 0; k < 3; k++) { const x = k === 2 ? 0 : k * 0.36 - 0.18, y = k === 2 ? 0.46 : 0.17; g.cyl(0.17, 0.17, 1, W2, x, y, 0, 1.571, 0, 0, 12); g.cyl(0.14, 0.14, 1.02, '#c79a63', x, y, 0, 1.571, 0, 0, 12); } break;
    case 'stone': for (const [x, y, z, r] of [[-0.24, 0.2, 0, 0.27], [0.25, 0.17, 0.08, 0.23], [0.02, 0.42, -0.04, 0.2]]) g.ball(r, '#8a867c', x, y, z, 1.15, 0.85, 1); break;
    case 'fiber': for (let k = 0; k < 13; k++) g.cyl(0.02, 0.03, 1, k % 2 ? '#7da552' : '#5f8a3f', Math.sin(k * 2.4) * 0.12, 0.5, Math.cos(k * 2.4) * 0.12, Math.cos(k * 2.4) * 0.22, 0, -Math.sin(k * 2.4) * 0.22, 5); g.cyl(0.17, 0.17, 0.12, '#a98b5c', 0, 0.45, 0); break;
    case 'scrap': g.box(0.7, 0.05, 0.5, RU, 0, 0.1, 0, 0.1, 0.3, 0.1); g.box(0.5, 0.05, 0.6, ME, 0.06, 0.2, 0.05, -0.15, -0.5, 0.15); g.box(0.12, 0.3, 0.1, DK, -0.2, 0.28, 0, 0.2, 0, 0.5); g.cyl(0.07, 0.07, 0.6, ME, 0.1, 0.32, -0.05, 1.3, 0.8); break;
    case 'panel': for (let k = 0; k < 3; k++) g.box(0.9, 0.05, 0.7, k % 2 ? ME : AL, 0, 0.06 + k * 0.09, 0, 0, k * 0.12); break;
    case 'gear': case 'spring': g.m.multiply(new T.Matrix4().makeRotationX(0.7)); scrap(g, i); break; case 'wire': scrap(g, 'coil'); break; case 'circuit': scrap(g, 'board'); break; case 'rubber': scrap(g, 'tire'); break;
    case 'coal': heap(g, '#2b2a29', 0.19); break; case 'sand': g.cone(0.5, 0.5, '#d9c08a', 0, 0.25, 0, 0, 0, 0, 14); break; case 'metal': bar(g, '#8f979c'); break; case 'alloy': bar(g, '#d3dee4', 3); g.box(0.34, 0.03, 0.3, OR, 0, 0.35, 0, 0, 0.3); break;
    case 'glass': for (let k = 0; k < 2; k++) g.box(0.8, 0.8, 0.05, k ? '#bfe3ea' : '#94c4d0', k * 0.12, 0.42, k * -0.14, -0.2); break;
    case 'titan': case 'crystal': case 'ice': { const [a, b] = { titan: ['#5d6f7d', '#c5d4dd'], crystal: ['#54455f', '#d67bff'], ice: ['#a9c9d4', '#e8fbff'] }[i]; g.ball(0.3, a, 0, 0.18, 0, 1.2, 0.7, 1); for (let k = 0; k < 5; k++) g.cone(0.1, 0.6, b, Math.cos(k * 1.26) * 0.18, 0.45, Math.sin(k * 1.26) * 0.18, Math.sin(k * 1.26) * 0.45, 0, -Math.cos(k * 1.26) * 0.45, 5); break; }
    case 'cloth': for (let k = 0; k < 4; k++) g.box(0.8, 0.09, 0.6, k % 2 ? '#cfc4a6' : '#b9ad8d', 0, 0.05 + k * 0.1, 0, 0, k * 0.05); break; case 'biofuel': g.cyl(0.3, 0.3, 0.8, '#5f8a3f', 0, 0.4, 0, 0, 0, 0, 16); for (const y of [0.2, 0.6]) g.tor(0.3, 0.03, DK, 0, y, 0, 1.571); g.cyl(0.07, 0.07, 0.08, OR, 0.12, 0.84, 0); break;
    case 'berries': heap(g, FRUIT.berry, 0.15, 10); g.box(0.2, 0.02, 0.1, '#5f8a3f', 0, 0.62, 0, 0, 0.5, 0.3); break; case 'potato': case 'baked_potato': g.ball(0.33, i === 'potato' ? FRUIT.potato : '#9a6a35', 0, 0.28, 0, 1.4, 0.85, 0.95, 2); if (i !== 'potato') g.box(0.5, 0.06, 0.12, '#f0dfa4', 0, 0.55, 0); break;
    case 'tomato': g.ball(0.36, FRUIT.tomato, 0, 0.33, 0, 1.1, 0.9, 1.1, 2); for (let k = 0; k < 5; k++) g.box(0.07, 0.02, 0.24, '#4f7836', Math.sin(k * 1.26) * 0.1, 0.65, Math.cos(k * 1.26) * 0.1, 0.25, k * 1.26); break;
    case 'corn': case 'roast_corn': g.ball(0.2, i === 'corn' ? FRUIT.corn : '#c58a2c', 0, 0.5, 0, 1, 2.5, 1, 2); for (const x of [-1, 1]) g.box(0.2, 0.62, 0.05, '#5f8a3f', x * 0.17, 0.27, 0, 0, 0, x * -0.25); break;
    case 'stew': g.cyl(0.45, 0.28, 0.32, W2, 0, 0.16, 0, 0, 0, 0, 16); g.cyl(0.4, 0.4, 0.03, '#a8552a', 0, 0.32, 0, 0, 0, 0, 16); for (const [x, z, c] of [[0.1, 0.1, FRUIT.corn], [-0.14, 0.05, FRUIT.tomato], [0, -0.16, FRUIT.potato]]) g.ball(0.08, c, x, 0.34, z); break;
    case 'bottle': flask(g, '#c4d6da'); break; case 'dirty_water': flask(g, '#8a7a4c'); break; case 'clean_water': flask(g, '#4fa3d6'); break;
    case 'bandage': g.cyl(0.33, 0.33, 0.4, '#e9e2d3', 0, 0.33, 0, 0, 0, 1.571, 18); g.box(0.41, 0.1, 0.24, '#c0392b', 0, 0.62, 0); g.box(0.12, 0.1, 0.5, '#c0392b', 0, 0.61, 0); break;
    case 'bolt': case 'round': case 'shell': for (let k = 0; k < 3; k++) { const x = k * 0.24 - 0.24; if (i === 'bolt') { g.cyl(0.03, 0.03, 0.9, W1, x, 0.45, 0); g.cone(0.07, 0.18, AL, x, 0.98, 0); g.box(0.16, 0.16, 0.02, OR, x, 0.1, 0); } else { g.cyl(0.09, 0.09, 0.5, i === 'round' ? '#c79b45' : '#a83f34', x, 0.25, 0); if (i === 'round') g.cone(0.085, 0.24, '#b5703a', x, 0.62, 0, 0, 0, 0, 12); else g.cyl(0.1, 0.1, 0.12, '#c79b45', x, 0.06, 0); } } break;
    case 'suit': g.box(0.6, 0.7, 0.32, '#d8d4c8', 0, 0.35, 0); g.ball(0.27, '#d8d4c8', 0, 0.92, 0, 1, 1, 1, 2); g.box(0.36, 0.2, 0.1, '#2f5a6b', 0, 0.94, 0.22); for (const x of [-1, 1]) g.box(0.17, 0.62, 0.22, '#c4bfb0', x * 0.4, 0.36, 0, 0, 0, x * 0.12); g.box(0.24, 0.16, 0.05, OR, 0, 0.42, 0.17); break;
    case 'o2can': g.cyl(0.24, 0.24, 0.75, '#4f9a8b', 0, 0.38, 0, 0, 0, 0, 16); g.ball(0.24, '#4f9a8b', 0, 0.75, 0, 1, 0.6, 1, 2); g.cyl(0.07, 0.07, 0.16, DK, 0, 0.93, 0); g.cyl(0.25, 0.25, 0.12, '#e9e2d3', 0, 0.4, 0, 0, 0, 0, 16); break;
    case 'botkit': g.box(0.8, 0.5, 0.55, ME, 0, 0.25, 0); g.box(0.82, 0.08, 0.57, OR, 0, 0.5, 0); g.box(0.4, 0.12, 0.05, '#7de8ff', 0, 0.28, 0.28); g.box(0.3, 0.06, 0.06, DK, 0, 0.6, 0); break;
    default: g.box(0.7, 0.55, 0.6, '#a98b5c', 0, 0.28, 0); g.box(0.72, 0.1, 0.62, '#7d6238', 0, 0.3, 0);
  }
}
