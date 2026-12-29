// The rock of a cave: floor, roof and walls, the cutting that leads in, and the face around the mouth.
import * as T from 'three';
import { daylight } from '../shared/caves.js';
import { smooth, mulberry, hashInts } from '../shared/noise.js';
import { soilMat } from './ground.js';

const STEP = 0.45;
// How far to each side the cave draws the open ground at its mouth.
export const PATCH = c => c.w + 7;
// The same painted rock as the ground, but daylight fades with distance from the mouth. `dark` holds how much of it
// reaches the camera, the strength of the open sky's light, and the faint light that eyes make out deep in the rock.
export function caveMat(soil, grain, dark) {
  const mat = soilMat(soil, grain), base = mat.onBeforeCompile;
  mat.onBeforeCompile = s => {
    base(s); s.uniforms.dark = dark; s.vertexShader = s.vertexShader.replace('#include <common>', 'attribute float sky; varying float vSky;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\n vSky = sky;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying float vSky; uniform vec3 dark;\n#include <common>').replace('#include <lights_fragment_begin>', 'float skyV = min(vSky, dark.x), sunK = skyV / max(dark.x, 0.001), skyK = mix(dark.z, dark.y, skyV) / mix(dark.z, dark.y, dark.x);\n' + T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunK;').replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', 'irradiance += skyK * getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );'));
  };
  mat.customProgramCacheKey = () => `cave${mat.defines.FINE}`; return mat;
}

// `paint(planet, dir, height, flat, out)` gives the colour of the open ground.
export function caveGeo(c, pl, paint) {
  const org = c.mouth, pos = [], col = [], tp = [], gk = [], sky = [], idx = [], p = new T.Vector3(), d = new T.Vector3(), C = [0, 0, 0, 0, 0, 0, 0], n1 = pl.n, bx = Math.floor(org.x / 64) * 64, by = Math.floor(org.y / 64) * 64, bz = Math.floor(org.z / 64) * 64;
  const rnd = mulberry(hashInts(pl.seed, c.k, 3, 9)), warm = rnd(), base = pl.sea ? [0.15 + warm * 0.05, 0.135 + warm * 0.025, 0.12] : [0.17, 0.1, 0.075];
  const push = (x, z, h, k, kind, light) => { // kind 0: rock, 1: cave floor, 2: open ground
    c.point(x, z, h, p); pos.push(p.x - org.x, p.y - org.y, p.z - org.z); tp.push(p.x - bx, p.y - by, p.z - bz);
    if (kind === 2) { paint(pl, c.dir(x, z, d), h, k, C); col.push(C[0], C[1], C[2]); gk.push(C[3], C[4], C[5], C[6]); }
    else { const band = 0.86 + 0.2 * Math.sin(h * 2.1 + n1.at(x * 0.12, z * 0.12, 5) * 3) + 0.3 * n1.at(x * 0.4, z * 0.4, h * 0.4), m = kind === 1 ? 0.8 : 1, E = kind === 3 && pl.sea ? smooth(-0.05, 0.35, n1.at(x * 0.5 + z * 0.8, h * 0.45, 11)) * 0.8 : 0; if (E) col.push(base[0] * band * (1 - E) + 0.115 * E, base[1] * band * (1 - E) + 0.09 * E, base[2] * band * (1 - E) + 0.045 * E); else col.push(base[0] * band * m, base[1] * band * m, base[2] * band * m); gk.push(0, 0, kind === 1 ? 0.72 : 1 - E * 0.7, kind === 1 ? 0.9 : E); }
    sky.push(light); return pos.length / 3 - 1;
  };
  const face = (a, b, e, want) => { const A = a * 3, B = b * 3, E = e * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[E] - pos[A], vy = pos[E + 1] - pos[A + 1], vz = pos[E + 2] - pos[A + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-9) return; nx * want.x + ny * want.y + nz * want.z >= 0 ? idx.push(a, b, e) : idx.push(a, e, b); };
  const down = c.U.clone().negate(), out = c.X.clone().negate();

  // Inside. Corners that fall in the rock are pulled back to the wall, where floor and roof meet.
  const [, x1, z0, z1] = c.box, nx = Math.ceil((x1 - c.tm) / STEP), z00 = -Math.ceil(-z0 / STEP) * STEP, nz = Math.ceil((z1 - z00) / STEP), W = nz + 1, U = new Float32Array((nx + 1) * W), V = new Map();
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) U[i * W + j] = c.shape(c.tm + i * STEP, z00 + j * STEP).u;
  const corner = (i, j) => {
    const k = i * W + j; let v = V.get(k); if (v) return v; let x = c.tm + i * STEP, z = z00 + j * STEP, u = U[k];
    if (u >= 1) for (let q = 0; q < 14 && Math.abs(u - 1) > 0.004; q++) { const gx = i ? (c.shape(x + 0.04, z).u - u) / 0.04 : 0, gz = (c.shape(x, z + 0.04).u - u) / 0.04, l = gx * gx + gz * gz || 1, m = Math.max(-0.5, Math.min(0.5, (1 - u) / l)); x += gx * m; z += gz * m; u = c.shape(x, z).u; }
    const o = { ...c.shape(x, z) }, s = daylight(o.s - c.tm), wall = U[k] >= 1; if (wall) { let h = o.mid, w = 0; if (i) { w = 0.04 + 0.3 * Math.max(0, n1.at(x * 0.8, z * 0.8, 6) + 0.25); const gx = c.shape(x + 0.04, z).u - o.u, gz = c.shape(x, z + 0.04).u - o.u, l = Math.hypot(gx, gz) || 1; x += gx / l * w; z += gz / l * w; h += 0.35 * n1.at(x * 0.7, z * 0.7, 8); } const id = push(x, z, h, 1, 0, s); V.set(k, v = [id, id, x, z, h, h]); return v; } let rf = o.roof; if (i) rf += (n1.at(x * 1.1, z * 1.1, 3) * 0.16 + 0.03) * smooth(0, 0.4, u); // rough roof
    V.set(k, v = [push(x, z, o.floor, 1, u > 0.86 ? 0 : 1, s), push(x, z, rf, 1, 0, s), x, z, o.floor, rf]); return v;
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = i * W + j; if (U[k] >= 1 && U[k + 1] >= 1 && U[k + W] >= 1 && U[k + W + 1] >= 1) continue; const a = corner(i, j), b = corner(i, j + 1), e = corner(i + 1, j), f = corner(i + 1, j + 1); face(a[0], b[0], e[0], c.U); face(b[0], f[0], e[0], c.U); face(a[1], b[1], e[1], down); face(b[1], f[1], e[1], down); }

  // The open ground close to the mouth, finer than the land around it.
  const hx = c.tm, zw = Math.ceil(PATCH(c) / STEP), light = 1, top = (x, z) => pl.h(...c.dir(x, z, d).toArray()), slope = (x, z, side) => { const e = 0.25, q = x + side * e, sx = (top(q + e, z) - top(q - e, z)) / (2 * e), sz = (top(q, z + e) - top(q, z - e)) / (2 * e); return 1 / Math.sqrt(1 + sx * sx + sz * sz); };
  for (const side of [-1, 1]) { const rows = []; for (let i = 0; i <= 12; i++) { const x = hx + side * i * 0.5, q = x + (i ? 0 : side * 0.002), r = []; for (let j = -zw; j <= zw; j++) { const z = j * STEP; r.push(push(x, z, top(q, z) + (i === 12 || Math.abs(j) === zw ? -0.3 : 0.004), slope(x, z, side * 1.05), 2, light)); } rows.push(r); } for (let i = 0; i < 12; i++) for (let j = 0; j < zw * 2; j++) { face(rows[i][j], rows[i][j + 1], rows[i + 1][j], c.U); face(rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j], c.U); } }
  // The rock face, with the opening left out. Every column runs from the cutting up to the opening, then from the opening to the brow.
  const cols = []; const column = (z, lo, hi, out_) => { const a = top(hx - 0.002, z) + 0.004, b = top(hx + 0.002, z) + 0.004, rise = b - a, f = Math.max(a, Math.min(b, lo)), r = Math.max(f, Math.min(b, hi)), l = [], u = []; const at = (h, t) => { const e = Math.min(1, rise / 1.2) * Math.sin(Math.PI * t) ** 0.6, k = n1.at(z * 0.55, h * 0.55, c.k + 0.5), k2 = n1.at(z * 1.7, h * 1.7, c.k + 3.5); return push(hx - e * (0.3 + 0.42 * k + 0.2 * k2), z, h, 1, 3, light); }; for (let i = 0; i <= 4; i++) l.push(at(a + (f - a) * i / 4, out_ ? i / 8 : i / 4 * 0.5)); for (let i = 0; i <= 8; i++) u.push(at(r + (b - r) * i / 8, out_ ? 0.5 + i / 16 : i / 8)); cols.push({ z, l, u, rim: null }); };
  for (let j = -zw; j <= zw; j++) { const z = j * STEP, k = Math.round((z - z00) / STEP), o = k >= 0 && k <= nz ? V.get(k) : null, mid = c.shape(hx, z).mid; if (!o) column(z, mid, mid, true); else { if (o[3] > z + 0.02) column(z, mid, mid, true); column(o[3], o[4], o[5], U[k] >= 1); cols.at(-1).rim = o; if (o[3] < z - 0.02) column(z, mid, mid, true); } }
  for (let j = 0; j + 1 < cols.length; j++) for (const k of ['l', 'u']) { const A = cols[j][k], B = cols[j + 1][k]; for (let i = 0; i + 1 < A.length; i++) { face(A[i], B[i], A[i + 1], out); face(B[i], B[i + 1], A[i + 1], out); } }
  // The lip, from the face back to where the tunnel starts.
  for (let j = 0; j + 1 < cols.length; j++) { const A = cols[j], B = cols[j + 1]; if (!A.rim || !B.rim) continue; face(A.l[4], B.l[4], A.rim[0], c.U); face(B.l[4], B.rim[0], A.rim[0], c.U); face(A.u[0], B.u[0], A.rim[1], down); face(B.u[0], B.rim[1], A.rim[1], down); }

  // Hanging stone.
  for (const n of c.nodes) if (n.x > c.tm + 4) for (let i = 0, k = Math.floor(n.r * n.r * 0.55); i < k; i++) {
    const q = rnd() * 6.283, r = Math.sqrt(rnd()) * n.r * 0.85, x = n.x + Math.cos(q) * r, z = n.z + Math.sin(q) * r, o = c.shape(x, z), len = Math.min(o.roof - o.floor - 2.15, 0.35 + rnd() ** 2 * 1.5); if (o.u > 0.9 || len < 0.25) continue; const R = 0.06 + len * 0.1, roof = o.roof + 0.12, s = daylight(o.s - c.tm), rings = [[R * 1.9, 0], [R, len * 0.2], [R * 0.6, len * 0.55], [0.01, len + 0.12]]; let L = null;
    for (const [w, y] of rings) { const ring = []; for (let a = 0; a < 6; a++) ring.push(push(x + Math.cos(a * 1.047) * w, z + Math.sin(a * 1.047) * w, roof - y, 1, 0, s)); if (L) for (let a = 0; a < 6; a++) { const b = (a + 1) % 6, w2 = c.X.clone().multiplyScalar(Math.cos((a + 0.5) * 1.047)).addScaledVector(c.Z, Math.sin((a + 0.5) * 1.047)); face(L[a], L[b], ring[a], w2); face(L[b], ring[b], ring[a], w2); } L = ring; }
  }
  const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['color', col, 3], ['tp', tp, 3], ['gk', gk, 4], ['sky', sky, 1]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
