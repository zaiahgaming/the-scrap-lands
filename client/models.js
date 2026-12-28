// Every model is built from simple solids with vertex colours, merged into one mesh.
import * as T from 'three';
import { S, H, PIECES } from '../shared/data.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), col = new T.Color();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.m = new T.Matrix4(); this.tile = null; this.ctr = null; }
  add(g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (g.index) g = g.toNonIndexed();
    M.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new T.Vector3(sx, sy, sz)).premultiply(this.m);
    g.applyMatrix4(M);
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = this.tile !== null && g.attributes.uv.array; col.set(c);
    // Leaves are lit as one soft round crown rather than as separate cards.
    if (this.ctr) for (let i = 0; i < P.length; i += 3) { const a = P[i] - this.ctr[0], b = P[i + 1] - this.ctr[1], d = P[i + 2] - this.ctr[2], l = Math.hypot(a, b, d) || 1; N[i] = a / l; N[i + 1] = b / l; N[i + 2] = d / l; }
    for (let i = 0; i < P.length / 3; i++) if (U) this.t.push((this.tile % 2 + 0.01 + U[i * 2] * 0.98) / 2, ((this.tile >> 1) + 0.01 + U[i * 2 + 1] * 0.98) / 2); else this.t.push(0.75, 0.75);
    for (let i = 0; i < P.length; i += 9) {
      const h = Math.sin(P[i] * 12.9 + P[i + 1] * 78.2 + P[i + 2] * 37.7) * 43758.5, k = 0.9 + (h - Math.floor(h)) * 0.12;
      for (let j = 0; j < 9; j++) { this.p.push(P[i + j]); this.n.push(N[i + j]); }
      for (let j = 0; j < 3; j++) this.c.push(col.r * k, col.g * k, col.b * k);
    }
    return this;
  }
  box(w, h, d, c, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz); }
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
  done() { const g = new T.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2)); return g; }
}
const W1 = '#8a6440', W2 = '#6e4d30', ME = '#7d8286', RU = '#8d5a3c', DK = '#34383b', AL = '#b9c1c4', OR = '#c9762f';
const tierC = [[W1, W2], [ME, RU], [AL, '#8d979c']];
const FRUIT = { berry: '#a32b44', potato: '#c9a56b', tomato: '#d2402b', corn: '#e6bf3f' };

export function piece(g, p) {
  const [a, b] = tierC[p.m | 0], st = p.st || {}, d = PIECES[p.t], wood = !(p.m | 0);
  const plate = (w, h, y, z = 0, t = 0.12) => {
    const n = wood ? 6 : 2; for (let i = 0; i < n; i++) g.box(w / n - 0.02, h, t, wood && i % 2 ? b : a, -w / 2 + (i + 0.5) * w / n, y, z);
    g.box(w, 0.13, t + 0.07, b, 0, y - h / 2 + 0.07, z); g.box(w, 0.13, t + 0.07, b, 0, y + h / 2 - 0.07, z);
    if (!wood) for (const x of [-1, 1]) for (const q of [-1, 1]) g.box(0.07, 0.07, t + 0.05, DK, x * (w / 2 - 0.12), y + q * (h / 2 - 0.25), z);
  };
  const deck = (c1, c2, th) => { for (let i = 0; i < 5; i++) g.box(S - 0.01, th, S / 5 - 0.02, i % 2 ? c1 : c2, 0, -th / 2, -S / 2 + (i + 0.5) * S / 5); g.box(S * 0.98, th * 0.8, S * 0.98, c2, 0, -th / 2 - 0.02, 0); };
  switch (p.t) {
    case 'foundation': deck(a, b, 0.2); g.box(S - 0.06, 3, S - 0.06, '#77736b', 0, -1.7, 0); break;
    case 'treeplat': deck(W1, W2, 0.18); for (let r = 0; r < 4; r++) g.box(0.12, 0.12, 1.5, W2, Math.sin(r * 1.57) * 0.6, -0.6, Math.cos(r * 1.57) * 0.6, 0.75, r * 1.57, 0); break;
    case 'floor': deck(a, b, 0.2); break;
    case 'wall': plate(S, H - 0.1, H / 2 - 0.05); break;
    case 'halfwall': plate(S, 1, 0.5); break;
    case 'window': plate(S, 0.9, 0.45); plate(S, 0.55, H - 0.37); for (const x of [-1.05, 1.05]) g.box(0.4, 1.3, 0.12, a, x, 1.55, 0); g.box(0.05, 1.3, 0.06, b, 0, 1.55, 0); break;
    case 'door': {
      for (const x of [-0.96, 0.96]) g.box(0.58, H - 0.1, 0.14, a, x, H / 2 - 0.05, 0); g.box(1.4, 0.45, 0.14, b, 0, 2.42, 0);
      const x = st.on ? 1.05 : 0, z = st.on ? 0.13 : 0; g.box(1.4, 2.2, 0.08, b, x, 1.1, z); g.box(1.1, 0.08, 0.11, a, x, 0.5, z); g.box(1.1, 0.08, 0.11, a, x, 1.7, z); g.box(0.07, 0.4, 0.16, OR, x - 0.55, 1.1, z); break;
    }
    case 'roof': deck(a, b, 0.18); g.box(S, 0.12, 2.87, a, 0, 0.7, 0, Math.atan2(1.4, S)); g.box(S, 1.35, 0.08, a, 0, 0.68, -1.2); for (const x of [-1.2, 1.2]) for (let i = 0; i < 5; i++) g.box(0.08, 0.14 + i * 0.27, 0.5, b, x, 0.07 + i * 0.135, 1 - i * 0.5); break;
    case 'stairs': for (let i = 0; i < 9; i++) g.box(S * 0.88, 0.09, 0.34, i % 2 ? a : b, 0, (i + 0.8) * H / 9, 1.1 - i * S / 9); for (const x of [-1, 1]) g.box(0.1, 0.22, 3.6, b, x, H / 2 - 0.1, 0, Math.atan2(H, S)); break;
    case 'ladder': for (const x of [-0.3, 0.3]) g.box(0.08, H, 0.08, W2, x, H / 2, -1.09); for (let i = 0; i < 8; i++) g.box(0.6, 0.06, 0.06, W1, 0, 0.2 + i * 0.34, -1.09); break;
    case 'carbase': deck(RU, DK, 0.3); g.box(0.12, 0.02, 0.7, OR, 0, 0.012, -0.7); g.box(0.12, 0.02, 0.4, OR, -0.14, 0.012, -0.95, 0, -0.75); g.box(0.12, 0.02, 0.4, OR, 0.14, 0.012, -0.95, 0, 0.75); break;
    case 'hull': deck(W1, W2, 0.2); g.box(S - 0.02, 0.55, S - 0.02, W2, 0, -0.42, 0); g.box(S * 0.75, 0.15, S - 0.02, DK, 0, -0.72, 0); break;
    case 'rocketbase': deck(AL, '#8d979c', 0.3); for (const x of [-1, 1]) for (const z of [-1, 1]) { g.cyl(0.07, 0.07, 1.35, DK, x * 1.1, -0.95, z * 1.1); g.cyl(0.25, 0.3, 0.08, DK, x * 1.1, -1.6, z * 1.1); } break;
    case 'nosecone': g.box(S, 0.3, S, AL, 0, 0, 0); g.add(new T.CylinderGeometry(0.35, 1.7, 1.4, 4, 1).toNonIndexed(), AL, 0, 0.85, 0, 0, 0.785); g.cone(0.36, 1, OR, 0, 2, 0); break;
    case 'wheel': g.cyl(0.45, 0.45, 0.3, '#22211f', 0, -0.12, 0, 0, 0, 1.571, 18); g.cyl(0.2, 0.2, 0.34, RU, 0, -0.12, 0, 0, 0, 1.571); for (let i = 0; i < 9; i++) g.box(0.32, 0.07, 0.1, '#191817', 0, -0.12 + Math.cos(i * 0.698) * 0.44, Math.sin(i * 0.698) * 0.44, i * 0.698); break;
    case 'gasengine': case 'ionengine': g.cyl(0.45, 0.45, 0.35, DK, 0, -0.12, 0); g.cyl(0.25, 0.6, 0.8, p.t === 'gasengine' ? '#5b4a40' : '#4d7f95', 0, -0.7, 0, 0, 0, 0, 18); g.tor(0.47, 0.05, OR, 0, -0.2, 0, 1.57); break;
    case 'propeller': g.cyl(0.08, 0.08, 0.7, DK, 0, -0.5, 0.1, 1.57); for (let i = 0; i < 3; i++) g.box(0.16, 0.75, 0.04, OR, Math.sin(i * 2.09) * 0.25, -0.5 + Math.cos(i * 2.09) * 0.25, 0.4, 0.3, 0, -i * 2.09); break;
    default: device(g, p, st, d);
  }
}
function device(g, p, st, d) {
  const [w, h, l] = d.size, lit = st.lit || st.w;
  switch (p.t) {
    case 'campfire': for (let i = 0; i < 9; i++) g.ball(0.13, '#77736b', Math.cos(i * 0.7) * 0.42, 0.07, Math.sin(i * 0.7) * 0.42); for (let i = 0; i < 4; i++) g.cyl(0.05, 0.06, 0.6, W2, 0, 0.15, 0, 1.2, i * 1.57, 0, 6); if (st.w) for (let i = 0; i < 4; i++) g.cone(0.13, 0.5 + i * 0.08, i % 2 ? '#ffb03a' : '#ff6a1c', Math.cos(i * 1.7) * 0.1, 0.38, Math.sin(i * 1.7) * 0.1, 0, 0, 0, 5); break;
    case 'workbench': g.box(w, 0.12, l, W1, 0, h - 0.06, 0); for (const x of [-0.85, 0.85]) for (const z of [-0.35, 0.35]) g.box(0.12, h, 0.12, W2, x, h / 2, z); g.box(w, 0.08, l * 0.9, W2, 0, 0.3, 0); g.box(0.3, 0.2, 0.2, DK, 0.7, h + 0.1, 0.2); g.box(0.5, 0.03, 0.06, AL, -0.4, h + 0.02, 0, 0, 0.5); break;
    case 'furnace': g.cyl(0.5, 0.6, 1.2, '#77736b', 0, 0.6, 0, 0, 0, 0, 9); g.cyl(0.2, 0.3, 0.6, '#5b5852', 0, 1.45, 0); g.box(0.5, 0.45, 0.1, st.w ? '#ff7a22' : '#1a1512', 0, 0.45, 0.56); break;
    case 'bed': g.box(w, 0.3, l, W2, 0, 0.2, 0); g.box(w - 0.1, 0.18, l - 0.1, '#7b8b6a', 0, 0.44, 0); g.box(w - 0.3, 0.14, 0.4, '#d8d0bd', 0, 0.56, -0.75); break;
    case 'seat': g.box(0.65, 0.16, 0.65, DK, 0, 0.42, 0); g.box(0.65, 0.75, 0.13, DK, 0, 0.8, 0.3, 0.12); g.box(0.2, 0.36, 0.2, ME, 0, 0.18, 0); break;
    case 'planter':
      g.box(w, 0.42, l, W2, 0, 0.21, 0); g.box(w - 0.12, 0.05, l - 0.12, st.wet ? '#2f2219' : '#51392a', 0, 0.42, 0);
      (st.g || []).forEach((q, i) => { if (!q) return; const [c, k] = q, x = -0.7 + i * 0.7, z = 0.25 + k * 0.2; for (let j = 0; j < 5; j++) g.box(0.07, z, 0.2, j % 2 ? '#4f8a3a' : '#3f7431', x + Math.cos(j * 1.3) * 0.08, 0.42 + z / 2, Math.sin(j * 1.3) * 0.08, 0.35 * Math.sin(j), j, 0); if (k >= 4) for (let j = 0; j < 4; j++) g.ball(0.08, FRUIT[c], x + Math.cos(j * 1.6) * 0.17, 0.75 + j * 0.1, Math.sin(j * 1.6) * 0.17); }); break;
    case 'solar': g.box(0.12, 0.9, 0.12, DK, 0, 0.45, 0); g.box(w, 0.07, l, '#1e3558', 0, 0.95, 0, 0.35); for (let i = 0; i < 4; i++) g.box(0.03, 0.08, l, AL, -0.75 + i * 0.5, 0.96, 0, 0.35); break;
    case 'windmill': g.cyl(0.07, 0.13, 4, ME, 0, 2, 0); for (let i = 0; i < 3; i++) g.box(0.18, 1.4, 0.04, AL, Math.sin(i * 2.09) * 0.7, 4 + Math.cos(i * 2.09) * 0.7, 0.2, 0.25, 0, -i * 2.09); g.box(0.25, 0.25, 0.6, OR, 0, 4, -0.05); break;
    case 'lamp': g.cyl(0.04, 0.05, 1.2, DK, 0, 0.6, 0); g.cyl(0.16, 0.18, 0.05, DK, 0, 0.03, 0); g.ball(0.16, st.lit ? '#fff2b8' : '#7c7768', 0, 1.33, 0); break;
    case 'switch': case 'sensor': case 'logic': case 'controller': g.box(0.08, h * 0.7, 0.08, DK, 0, h * 0.35, 0); g.box(w, h * 0.4, l, p.t === 'controller' ? '#4a6675' : ME, 0, h * 0.8, 0); g.box(w * 0.5, 0.12, 0.05, st.on || st.w ? '#74e07b' : '#a33d2c', 0, h * 0.82, l / 2); break;
    case 'turret': g.cyl(0.12, 0.42, 0.7, DK, 0, 0.35, 0, 0, 0, 0, 6); g.box(0.45, 0.35, 0.6, OR, 0, 0.9, 0); for (const x of [-0.09, 0.09]) g.cyl(0.05, 0.05, 0.7, DK, x, 0.95, -0.55, 1.57); break;
    case 'fueltank': case 'airtank': g.cyl(w / 2, w / 2, h * 0.8, p.t === 'airtank' ? '#5f8f9f' : OR, 0, h / 2, 0, 0, 0, 0, 18); g.ball(w / 2, AL, 0, h * 0.9, 0, 1, 0.3, 1); for (const y of [0.3, 0.7]) g.tor(w / 2, 0.04, DK, 0, h * y, 0, 1.57); break;
    case 'drill': for (let i = 0; i < 4; i++) g.box(0.1, 2.2, 0.1, OR, Math.cos(i * 1.57 + 0.78) * 0.6, 1.1, Math.sin(i * 1.57 + 0.78) * 0.6); g.box(0.8, 0.5, 0.8, DK, 0, 1.9, 0); g.cone(0.25, 1.4, AL, 0, 0.8, 0, 3.14); break;
    case 'storage': g.box(w, h, l, W1, 0, h / 2, 0); for (const y of [0.15, h - 0.12]) g.box(w + 0.05, 0.1, l + 0.05, RU, 0, y, 0); break;
    case 'raincatcher': for (let i = 0; i < 4; i++) g.box(0.07, 1.3, 0.07, W2, Math.cos(i * 1.57 + 0.78) * 0.75, 0.65, Math.sin(i * 1.57 + 0.78) * 0.75); g.box(1.2, 0.04, 0.7, '#c9bd9c', 0, 1.15, -0.28, -0.35); g.box(1.2, 0.04, 0.7, '#c9bd9c', 0, 1.15, 0.28, 0.35 - 0.7 + 0.7); g.cyl(0.35, 0.3, 0.5, RU, 0, 0.25, 0); break;
    case 'generator': g.box(w, 0.12, l, DK, 0, 0.06, 0); g.cyl(0.33, 0.33, 0.72, '#8a3d2c', -0.25, 0.48, 0, 0, 0, 1.571, 16); for (let i = 0; i < 6; i++) g.box(0.03, 0.72, 0.72, DK, -0.55 + i * 0.12, 0.48, 0); g.box(0.42, 0.5, 0.6, ME, 0.42, 0.4, 0); g.box(0.24, 0.14, 0.04, lit ? '#8fe6a0' : DK, 0.42, 0.48, 0.31); g.cyl(0.05, 0.05, 0.5, DK, -0.5, 0.95, -0.2); g.cyl(0.07, 0.07, 0.06, RU, -0.5, 1.2, -0.2); break;
    case 'battery': g.box(w, h * 0.72, l, '#2f4a63', 0, h * 0.36, 0); g.box(w + 0.02, 0.06, l + 0.02, DK, 0, h * 0.72, 0); for (const x of [-0.24, 0.24]) g.cyl(0.07, 0.07, 0.16, x < 0 ? '#b5452f' : AL, x, h * 0.84, 0); g.box(0.1, 0.32, 0.03, '#e0b83c', 0, h * 0.4, l / 2, 0, 0, -0.4); for (let i = 0; i < 4; i++) g.box(0.05, 0.1, 0.03, lit ? '#74e07b' : DK, 0.18 + i * 0.07, 0.12, l / 2); break;
    case 'crafter': g.box(w, 0.7, l, ME, 0, 0.35, 0); g.box(w + 0.05, 0.07, l + 0.05, OR, 0, 0.72, 0); for (const x of [-0.68, 0.68]) g.box(0.1, 0.75, 0.1, DK, x, 1.08, -0.4); g.box(w - 0.1, 0.12, 0.14, OR, 0, 1.4, -0.4); g.box(0.13, 0.13, 0.55, DK, 0.15, 1.36, -0.12); g.box(0.09, 0.4, 0.09, AL, 0.15, 1.12, 0.12); for (const x of [-0.05, 0.05]) g.box(0.03, 0.14, 0.06, DK, 0.15 + x, 0.88, 0.12); g.box(0.45, 0.22, 0.04, lit ? '#8fe6a0' : DK, -0.4, 0.45, l / 2); break;
    case 'recycler': g.box(w, 0.75, l, '#4f6b48', 0, 0.38, 0); g.add(new T.CylinderGeometry(0.74, 0.42, 0.6, 4, 1), ME, 0, 1.12, 0, 0, 0.785); for (const x of [-0.18, 0.18]) { g.cyl(0.13, 0.13, 0.75, DK, x, 1.32, 0, 1.571); for (let i = 0; i < 6; i++) g.box(0.34, 0.05, 0.06, AL, x, 1.32, -0.32 + i * 0.13, 0, 0, i * 0.6); } g.box(0.6, 0.3, 0.12, DK, 0, 0.25, l / 2); g.box(0.2, 0.08, 0.03, lit ? '#8fe6a0' : '#a33d2c', 0.35, 0.62, l / 2); break;
    case 'pump': g.cyl(0.36, 0.4, 0.14, DK, 0, 0.07, 0); g.cyl(0.24, 0.24, 0.72, '#33779c', 0, 0.48, 0, 0, 0, 0, 16); g.ball(0.24, '#33779c', 0, 0.84, 0, 1, 0.6, 1, 2); g.cyl(0.09, 0.09, 0.75, ME, 0, 0.42, 0, 0, 0, 1.571); for (const x of [-0.36, 0.36]) g.cyl(0.13, 0.13, 0.06, RU, x, 0.42, 0, 0, 0, 1.571); g.tor(0.14, 0.025, OR, 0, 1.03, 0, 1.571); g.cyl(0.02, 0.02, 0.12, DK, 0, 0.98, 0); break;
    case 'sprinkler': g.cyl(0.18, 0.2, 0.06, DK, 0, 0.03, 0); g.cyl(0.04, 0.04, 0.75, ME, 0, 0.4, 0); g.box(0.5, 0.05, 0.05, OR, 0, 0.8, 0); for (const x of [-0.25, 0.25]) g.cone(0.05, 0.1, '#33779c', x, 0.85, 0); break;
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
export function robot(k) {
  const g = new Geo(), eye = k === 'scrapbot' || k === 'trader' ? '#7de8ff' : '#ff3b22';
  if (k === 'crawler') { g.box(0.8, 0.3, 1, RU, 0, 0.5, 0); g.box(0.6, 0.12, 0.7, ME, 0, 0.7, 0.05); g.box(0.4, 0.2, 0.3, DK, 0, 0.55, -0.6); for (const x of [-1, 1]) for (const z of [-0.4, 0, 0.4]) g.box(0.5, 0.07, 0.07, DK, x * 0.58, 0.32, z, 0, 0, x * -0.9); g.box(0.24, 0.07, 0.03, eye, 0, 0.57, -0.76); }
  else if (k === 'drone') { g.ball(0.28, DK, 0, 0, 0, 1, 0.7, 1); for (const x of [-1, 1]) for (const z of [-1, 1]) g.cyl(0.22, 0.22, 0.03, ME, x * 0.4, 0.1, z * 0.4); g.box(0.16, 0.07, 0.03, eye, 0, 0, -0.28); }
  else if (k === 'sentry') { for (let i = 0; i < 3; i++) g.box(0.1, 1.1, 0.1, DK, Math.sin(i * 2.09) * 0.3, 0.45, Math.cos(i * 2.09) * 0.3, Math.cos(i * 2.09) * -0.5, 0, Math.sin(i * 2.09) * 0.5); g.box(0.6, 0.45, 0.6, OR, 0, 1.2, 0); g.cyl(0.05, 0.05, 0.7, DK, 0, 1.2, -0.6, 1.57); g.box(0.2, 0.07, 0.03, eye, 0, 1.36, -0.31); }
  else {
    const s = k === 'brute' ? 1.45 : k === 'scrapbot' ? 0.72 : 1, c = { gunner: ME, brute: '#6b3f2d', scrapbot: OR, trader: '#4f7f73' }[k]; g.m.makeScale(s, s, s);
    for (const x of [-0.2, 0.2]) { g.box(0.13, 0.75, 0.15, DK, x, 0.375, 0); g.box(0.18, 0.08, 0.3, ME, x, 0.04, -0.05); } g.box(0.7, 0.65, 0.45, c, 0, 1.07, 0); g.box(0.5, 0.35, 0.05, DK, 0, 1.1, -0.23); g.box(0.36, 0.28, 0.34, DK, 0, 1.55, 0); g.box(0.24, 0.07, 0.03, eye, 0, 1.57, -0.18); for (const x of [-0.45, 0.45]) g.box(0.13, 0.6, 0.15, DK, x, 1.05, -0.08, 0.4);
    if (k === 'gunner') g.cyl(0.05, 0.05, 0.7, DK, 0.45, 0.95, -0.4, 1.57); if (k === 'trader') g.box(0.6, 0.7, 0.35, W1, 0, 1.15, 0.4); if (k === 'brute') g.box(0.95, 0.2, 0.6, RU, 0, 1.45, 0);
  }
  return g.done();
}
export function person(c) { const g = new Geo(); for (const x of [-0.12, 0.12]) g.box(0.17, 0.8, 0.2, '#3a3f45', x, 0.4, 0); g.box(0.48, 0.62, 0.28, c, 0, 1.12, 0); g.box(0.4, 0.5, 0.18, '#5d4634', 0, 1.14, 0.22); g.ball(0.17, '#b98a68', 0, 1.62, 0); for (const x of [-0.31, 0.31]) g.box(0.13, 0.58, 0.16, c, x, 1.12, -0.05, 0.3); return g.done(); }

// First-person gloved hands and whatever they hold. The tool points up, its head faces away (-z).
export function held(i) {
  const g = new Geo();
  const arm = (x, y, z, ry) => { g.cyl(0.043, 0.062, 0.44, '#59624a', x + Math.sin(ry) * 0.25, y - 0.06, z + 0.26, 1.42, ry, 0, 16); g.cyl(0.05, 0.05, 0.05, '#3c352c', x + Math.sin(ry) * 0.06, y - 0.025, z + 0.07, 1.42, ry, 0, 16); g.ball(0.052, '#6d5236', x, y, z, 1, 0.85, 1.15, 3); for (let k = 0; k < 4; k++) g.ball(0.018, '#5f4730', x - 0.036 + k * 0.024, y + 0.018, z - 0.048, 0.8, 1.3, 1.2, 2); g.ball(0.02, '#5f4730', x - 0.05, y + 0.015, z - 0.01, 0.9, 1.1, 1.8, 2); };
  arm(0, 0, 0, 0.12); if (['boltgun', 'rifle', 'scatter'].includes(i)) arm(-0.03, 0.03, -0.3, -0.5);
  if (i && TOOLS.includes(i)) item(g, i); else if (i) { g.m.makeScale(0.15, 0.15, 0.15).setPosition(0, 0.05, -0.05); item(g, i); }
  return g.done();
}
const TOOLS = ['hammer', 'hatchet', 'pickaxe', 'cutter', 'linker', 'lamp_hand', 'boltgun', 'rifle', 'scatter'];
// One model per item, used in the hand, on the ground and for its picture.
export function item(g, i) {
  const gun = ['boltgun', 'rifle', 'scatter'].includes(i);
  const stick = l => { g.cyl(0.015, 0.02, l, '#8a6440', 0, l / 2 - 0.09, -0.04, 0, 0, 0, 14); g.cyl(0.022, 0.024, 0.13, '#33291f', 0, 0.0, -0.04, 0, 0, 0, 14); };
  if (i === 'hammer') { stick(0.42); g.box(0.05, 0.055, 0.11, '#6b7074', 0, 0.31, -0.04); g.cyl(0.024, 0.024, 0.03, '#6b7074', 0, 0.31, -0.105, 1.57, 0, 0, 18); g.cyl(0.035, 0.035, 0.035, '#9ba1a5', 0, 0.31, -0.135, 1.57, 0, 0, 18); for (const x of [-0.014, 0.014]) { g.box(0.016, 0.026, 0.06, '#7d8286', x, 0.306, 0.035, 0.25); g.box(0.013, 0.016, 0.055, '#9ba1a5', x * 1.2, 0.29, 0.083, 0.55); } }
  else if (i === 'hatchet') { stick(0.45); g.box(0.028, 0.08, 0.13, '#7d8286', 0, 0.32, -0.09); g.box(0.01, 0.13, 0.04, '#c5cbce', 0, 0.32, -0.17); }
  else if (i === 'cutter') { g.box(0.06, 0.09, 0.2, OR, 0, 0.07, -0.08); g.box(0.045, 0.03, 0.12, DK, 0, 0.13, -0.06); g.cyl(0.095, 0.095, 0.012, '#c5cbce', 0, 0.09, -0.24, 0, 0, 1.571, 20); g.cyl(0.03, 0.03, 0.03, DK, 0, 0.09, -0.24, 0, 0, 1.571); for (let k = 0; k < 12; k++) g.box(0.012, 0.02, 0.02, '#e2e6e8', 0, 0.09 + Math.cos(k * 0.524) * 0.095, -0.24 + Math.sin(k * 0.524) * 0.095, k * 0.524); }
  else if (i === 'pickaxe') { stick(0.48); g.box(0.032, 0.042, 0.4, '#7d8286', 0, 0.36, -0.04); g.cone(0.024, 0.12, '#c5cbce', 0, 0.355, -0.3, -1.57, 0, 0, 6); }
  else if (gun) { g.box(0.045, 0.08, 0.42, i === 'boltgun' ? '#8a6440' : i === 'rifle' ? '#6b737a' : '#7a5238', 0, 0.075, -0.15); g.cyl(0.015, 0.015, 0.4, '#2d3134', 0, 0.1, -0.48, 1.57); g.box(0.01, 0.03, 0.01, '#2d3134', 0, 0.125, -0.64); if (i === 'scatter') g.cyl(0.015, 0.015, 0.4, '#2d3134', 0.033, 0.1, -0.48, 1.57); if (i === 'boltgun') { g.box(0.25, 0.015, 0.03, '#7d8286', -0.12, 0.1, -0.36, 0, 0.25); g.box(0.25, 0.015, 0.03, '#7d8286', 0.12, 0.1, -0.36, 0, -0.25); } else g.box(0.035, 0.14, 0.055, '#2d3134', 0, 0.0, -0.18, 0.15); }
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
