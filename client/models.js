// Every model is built from simple solids with vertex colours, merged into one mesh.
import * as T from 'three';
import { S, H, PIECES } from '../shared/data.js';

const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(0, 0, 0, 'YXZ'), col = new T.Color();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = new T.Matrix4(); }
  add(g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (g.index) g = g.toNonIndexed();
    M.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new T.Vector3(sx, sy, sz)).premultiply(this.m);
    g.applyMatrix4(M);
    const P = g.attributes.position.array, N = g.attributes.normal.array; col.set(c);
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
  leaf(w, h, c, x, y, z, rx, ry, rz) { return this.add(new T.PlaneGeometry(w, h), c, x, y, z, rx, ry, rz); }
  done() { const g = new T.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); return g; }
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
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 0.6; g.leaf(0.26, 0.19, i % 2 ? '#4b7434' : '#5c873e', Math.cos(a) * r, 0.15 + (0.7 - r) * (0.4 + (i * 7 % 5) / 7), Math.sin(a) * r, i, i * 2, i); }
    for (let i = 0; i < 9; i++) g.ball(0.07, FRUIT[type], Math.cos(i * 2.4) * 0.48, 0.25 + (i % 3) * 0.12, Math.sin(i * 2.4) * 0.48);
  } else scrap(g, type);
  return g.done();
}
function tree(g, type) {
  const leaf = { oak: ['#4d6b30', '#5d7d38'], birch: ['#75893c', '#879a48'], pine: ['#2f4d38', '#3a5b40'], palm: ['#5f8a3c', '#4f7a35'] }[type], bark = type === 'birch' ? '#c9c4b6' : '#5d4634', h = 6.2;
  g.cyl(0.12, 0.32, h, bark, 0, h / 2, 0, 0, 0, 0, 8);
  if (type === 'pine') { for (let i = 0; i < 90; i++) { const y = i / 90, r = (1 - y) * 1.9 + 0.15, a = i * 2.4; g.leaf(0.7 - y * 0.25, r, leaf[i % 2], Math.sin(a) * r * 0.5, 1.7 + y * 6, Math.cos(a) * r * 0.5, 1.95, a, 0); } return; }
  if (type === 'palm') { for (let i = 0; i < 9; i++) { const a = i * 0.7; for (let j = 0; j < 3; j++) g.box(0.5 - j * 0.1, 0.05, 1, leaf[i % 2], Math.sin(a) * (0.45 + j * 0.8), 6.3 - j * j * 0.28, Math.cos(a) * (0.45 + j * 0.8), 0.15 + j * 0.35, a, 0); } return; }
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; g.cyl(0.03, 0.1, 2.4, bark, Math.sin(a) * 0.8, 3.6 + i * 0.4, Math.cos(a) * 0.8, 0.85, a, 0, 5); }
  if (leaf) for (let i = 0; i < 170; i++) { const a = i * 2.4, y = 1 - i / 85, r = Math.sqrt(Math.max(0, 1 - y * y)), k = 1.5 + ((i * 37) % 17) / 17; g.leaf(0.7, 0.56, leaf[i % 2], Math.cos(a) * r * k, 5.6 + y * k * 0.95, Math.sin(a) * r * k, i, i * 2.1, i * 0.7); }
}
function scrap(g, t) {
  switch (t) {
    case 'stick': for (let i = 0; i < 3; i++) g.cyl(0.025, 0.045, 0.9, '#7a5a3c', i * 0.1 - 0.1, 0.05 + i * 0.03, 0, 1.57, i * 0.5, 0, 6); break;
    case 'pebble': for (let i = 0; i < 4; i++) g.ball(0.12, '#8a867c', Math.cos(i * 1.6) * 0.17, 0.06, Math.sin(i * 1.9) * 0.17, 1.2, 0.7, 1); break;
    case 'fern': for (let i = 0; i < 9; i++) g.box(0.1, 0.02, 0.6, i % 2 ? '#5f8a3f' : '#4f7836', Math.sin(i * 0.7) * 0.25, 0.22, Math.cos(i * 0.7) * 0.25, -0.6, i * 0.7, 0); break;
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
  const gun = ['boltgun', 'rifle', 'scatter'].includes(i); arm(0, 0, 0, 0.12);
  const stick = l => { g.cyl(0.015, 0.02, l, '#8a6440', 0, l / 2 - 0.09, -0.04, 0, 0, 0, 14); g.cyl(0.022, 0.024, 0.13, '#33291f', 0, 0.0, -0.04, 0, 0, 0, 14); };
  if (i === 'hammer') { stick(0.42); g.box(0.05, 0.055, 0.11, '#6b7074', 0, 0.31, -0.04); g.cyl(0.024, 0.024, 0.03, '#6b7074', 0, 0.31, -0.105, 1.57, 0, 0, 18); g.cyl(0.035, 0.035, 0.035, '#9ba1a5', 0, 0.31, -0.135, 1.57, 0, 0, 18); g.box(0.042, 0.018, 0.1, '#7d8286', 0, 0.318, 0.06, 0.3); }
  else if (i === 'hatchet') { stick(0.45); g.box(0.028, 0.08, 0.13, '#7d8286', 0, 0.32, -0.09); g.box(0.01, 0.13, 0.04, '#c5cbce', 0, 0.32, -0.17); }
  else if (i === 'pickaxe' || i === 'cutter') { stick(0.48); g.box(0.032, 0.042, 0.4, '#7d8286', 0, 0.36, -0.04); g.cone(0.024, 0.12, '#c5cbce', 0, 0.355, -0.3, -1.57, 0, 0, 6); }
  else if (gun) { arm(-0.03, 0.03, -0.3, -0.5); g.box(0.045, 0.08, 0.42, i === 'boltgun' ? '#8a6440' : '#4a5055', 0, 0.075, -0.15); g.cyl(0.015, 0.015, 0.4, '#2d3134', 0, 0.1, -0.48, 1.57); g.box(0.01, 0.03, 0.01, '#2d3134', 0, 0.125, -0.64); if (i === 'scatter') g.cyl(0.015, 0.015, 0.4, '#2d3134', 0.033, 0.1, -0.48, 1.57); if (i === 'boltgun') { g.box(0.25, 0.015, 0.03, '#7d8286', -0.12, 0.1, -0.36, 0, 0.25); g.box(0.25, 0.015, 0.03, '#7d8286', 0.12, 0.1, -0.36, 0, -0.25); } else g.box(0.035, 0.14, 0.055, '#2d3134', 0, 0.0, -0.18, 0.15); }
  else if (i === 'linker' || i === 'lamp_hand') { g.box(0.05, 0.07, 0.16, OR, 0, 0.055, -0.08); g.cyl(0.03, 0.02, 0.05, i === 'linker' ? '#5fc4d6' : '#fff2b8', 0, 0.055, -0.18, 1.57); }
  else if (i) g.box(0.09, 0.08, 0.09, '#a98b5c', 0, 0.07, -0.05, 0.2, 0.4);
  return g.done();
}
