// The ground: grass, forest soil, sand, snow and rock, painted once at start and blended by height.
import * as T from 'three';
import { mulberry } from '../shared/noise.js';

const N = 512, M = N - 1;
// Each layer holds slope x, slope y, brightness and height.
export function soilTex(grain) {
  const out = new Uint8Array(N * N * 4 * 5), G = grain.image.data, gw = grain.image.width, rnd = mulberry(91);
  const gr = (x, y, s, c) => { const u = (x * s / N * gw % gw + gw) % gw, v = (y * s / N * gw % gw + gw) % gw, a = u | 0, b = v | 0, p = u - a, q = v - b, a2 = (a + 1) % gw, b2 = (b + 1) % gw, g = (i, j) => G[(j * gw + i) * 4 + c]; return ((g(a, b) * (1 - p) + g(a2, b) * p) * (1 - q) + (g(a, b2) * (1 - p) + g(a2, b2) * p) * q) / 255; };
  const store = (l, h, lum, k) => { const o = l * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = o + i * 4, dx = h[y * N + ((x + 1) & M)] - h[y * N + ((x - 1) & M)], dy = h[((y + 1) & M) * N + x] - h[((y - 1) & M) * N + x]; out[j] = 127.5 - dx * k * 127; out[j + 1] = 127.5 - dy * k * 127; out[j + 2] = Math.max(0, Math.min(255, lum[i] * 255)); out[j + 3] = Math.max(0, Math.min(255, h[i] * 255)); } };
  const paint = draw => { const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d', { willReadFrequently: true }); const wrap = (px, py, r, f) => { for (const ox of [0, px < r ? N : px > N - r ? -N : 0]) for (const oy of [0, py < r ? N : py > N - r ? -N : 0]) { x.save(); x.translate(px + ox, py + oy); f(); x.restore(); if (!oy && !(py < r || py > N - r)) break; } }; draw(x, wrap); const d = x.getImageData(0, 0, N, N).data, h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255; return h; };
  const grey = k => `rgb(${k | 0},${k | 0},${k | 0})`;
  // Grass seen from above: thousands of short blades, later ones on top and brighter.
  { const n = 7600, h = paint((x, wrap) => { x.fillStyle = grey(34); x.fillRect(0, 0, N, N); x.lineCap = 'round'; for (let i = 0; i < n; i++) { const t = i / n, px = rnd() * N, py = rnd() * N, a = rnd() * 6.283, l = 13 + rnd() * 24, b = (rnd() - 0.5) * 12, k = 40 + t * 135 + rnd() * 50; wrap(px, py, 40, () => { x.rotate(a); x.strokeStyle = grey(k * 0.8); x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, b, l * 0.7, b * 1.4); x.stroke(); x.strokeStyle = grey(k); x.lineWidth = 1.5; x.beginPath(); x.moveTo(2, 0); x.quadraticCurveTo(l * 0.5, b, l, b * 2.2); x.stroke(); }); } }); store(0, h, h.map((v, i) => 0.18 + v * 0.78 + (gr(i & M, i >> 9, 1, 1) - 0.5) * 0.3), 1.1); }
  // Forest floor: crumbs, small stones, twigs and dead leaves.
  { const h = paint((x, wrap) => { const im = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const v = 90 + (gr(i & M, i >> 9, 2, 0) - 0.5) * 120 + (gr(i & M, i >> 9, 1, 1) - 0.5) * 110; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0);
    for (let i = 0; i < 420; i++) { const px = rnd() * N, py = rnd() * N, r = 1.5 + rnd() ** 3 * 9, a = rnd() * 6; wrap(px, py, 14, () => { x.rotate(a); x.scale(1, 0.7); x.fillStyle = grey(38); x.beginPath(); x.arc(0, 1.6, r + 1.2, 0, 7); x.fill(); const g = x.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r); g.addColorStop(0, grey(205)); g.addColorStop(1, grey(125)); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill(); }); }
    for (let i = 0; i < 260; i++) { const px = rnd() * N, py = rnd() * N, l = 9 + rnd() * 14, a = rnd() * 6.3, k = 95 + rnd() * 110; wrap(px, py, 26, () => { x.rotate(a); x.fillStyle = grey(k); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0); x.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0); x.fill(); x.strokeStyle = grey(k * 0.6); x.beginPath(); x.moveTo(0, 0); x.lineTo(l, 0); x.stroke(); }); }
    for (let i = 0; i < 46; i++) { const px = rnd() * N, py = rnd() * N, l = 24 + rnd() * 50, a = rnd() * 6.3; wrap(px, py, 80, () => { x.rotate(a); x.strokeStyle = grey(50); x.lineWidth = 5; x.beginPath(); x.moveTo(0, 2); x.lineTo(l, 2 + l * 0.1); x.stroke(); x.strokeStyle = grey(165); x.lineWidth = 3; x.beginPath(); x.moveTo(0, 0); x.lineTo(l, l * 0.1); x.stroke(); }); } }); store(1, h, h.map(v => 0.2 + v * 0.75), 1.0); }
  const fill = f => { const h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = f(x, y); return h; }, A = 6.28318 / N;
  // Sand: wind ripples that wander, over fine grains.
  { const h = fill((x, y) => { const w = (gr(x, y, 1, 2) - 0.5) * 9 + (gr(x, y, 1, 1) - 0.5) * 2.4, s = 0.5 + 0.5 * Math.sin(y * A * 13 + w), k = 0.35 + gr(x + 99, y, 1, 2) * 0.65; return 0.24 + s ** 1.5 * 0.42 * k + (gr(x, y, 4, 0) - 0.5) * 0.12 + (rnd() - 0.5) * 0.07; }); store(2, h, h.map((v, i) => 0.26 + v * 0.62 + (rnd() - 0.5) * 0.16 + (rnd() < 0.012 ? (rnd() - 0.6) * 0.8 : 0) + (gr(i & M, i >> 9, 3, 1) - 0.5) * 0.3), 4.5); }
  // Snow: soft drifts with a light crust.
  { const h = fill((x, y) => 0.5 + (gr(x, y, 1, 2) - 0.5) * 0.7 + (gr(x, y, 2, 1) - 0.5) * 0.34 + (gr(x, y, 4, 0) - 0.5) * 0.16); store(3, h, h.map(v => 0.2 + v * 0.55 + (rnd() < 0.006 ? 0.3 : 0)), 7); }
  // Rock: broken slabs with cracks between them.
  { const cell = (n, seed) => { const p = [], r = mulberry(seed); for (let i = 0; i < n * n; i++) p.push(r(), r(), r()); return (x, y) => { const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, id = 0; for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const k = ((j + q + n) % n * n + (i + w + n) % n) * 3, d = Math.hypot(i + w + p[k] - u, j + q + p[k + 1] - v); if (d < a) { b = a; a = d; id = p[k + 2]; } else if (d < b) b = d; } return [b - a, id]; }; }, big = cell(5, 3), small = cell(13, 8);
    const h = fill((x, y) => { const wx = x + (gr(x, y, 1, 1) - 0.5) * 60, wy = y + (gr(x + 200, y, 1, 1) - 0.5) * 60, [a, i] = big(wx, wy), [b, j] = small(wx, wy); return 0.24 + Math.min(1, a * 7) * 0.24 + i * 0.22 + Math.min(1, b * 5) * 0.09 + j * 0.07 + (gr(x, y, 2, 0) - 0.5) * 0.22; }); store(4, h, h.map((v, i) => 0.22 + v * 0.62 + (gr(i & M, i >> 9, 1, 2) - 0.5) * 0.24), 1.7); }
  const t = new T.DataArrayTexture(out, N, N, 5); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export function soilMat(soil, grain) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }); mat.defines = { FINE: 2 }; // 0 on Low, 1 on Medium, 2 on High
  mat.onBeforeCompile = s => {
    s.uniforms.soil = { value: soil }; s.uniforms.grain = { value: grain };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 tp; attribute vec4 gk; varying vec3 vT, vTn; varying vec4 vGk;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = tp; vTn = normal; vGk = gk;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray soil; uniform sampler2D grain; varying vec3 vT, vTn; varying vec4 vGk; vec3 bw, bent; vec3 dpx, dpy;
      float lodAt; // how blurred the picture should be here, worked out once
      vec4 plane(vec2 p, vec2 a, vec2 b, float l, float s) {
        #if FINE == 2
        if (s > 0.3 && lodAt > 0.0) return textureGrad(soil, vec3(p * s, l), a * s, b * s);
        #endif
        return textureLod(soil, vec3(p * s, l), lodAt + log2(s)); }
      // xyz: how the surface leans; w: packed below
      void layer(float l, float s, out vec3 n, out vec2 v) { n = vec3(0.0); v = vec2(0.0); vec4 t;
        if (bw.x > 0.0) { t = plane(vT.yz, dpx.yz, dpy.yz, l, s); n.yz += (t.xy - 0.5) * bw.x; v += t.zw * bw.x; }
        if (bw.y > 0.0) { t = plane(vT.xz, dpx.xz, dpy.xz, l, s); n.xz += (t.xy - 0.5) * bw.y; v += t.zw * bw.y; }
        if (bw.z > 0.0) { t = plane(vT.xy, dpx.xy, dpy.xy, l, s); n.xy += (t.xy - 0.5) * bw.z; v += t.zw * bw.z; } }
      vec3 wide(float s) { vec3 c = vec3(0.0); float l = lodAt + log2(s) - 1.0; if (bw.x > 0.0) c += textureLod(grain, vT.yz * s, l).rgb * bw.x; if (bw.y > 0.0) c += textureLod(grain, vT.xz * s, l).rgb * bw.y; if (bw.z > 0.0) c += textureLod(grain, vT.xy * s, l).rgb * bw.z; return c; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float glow_ = 0.0, wetK = 0.0; { vec3 nn = normalize(vTn); bw = pow(abs(nn), vec3(9.0)); bw = max(bw - (FINE == 0 ? 0.3 : 0.06) * max(bw.x, max(bw.y, bw.z)), 0.0); bw /= bw.x + bw.y + bw.z; dpx = dFdx(vT); dpy = dFdy(vT); { float a = dot(dpx, dpx), b = dot(dpy, dpy); lodAt = 0.5 * log2(max(min(a, b) * 9.0, max(a, b) * 0.2) * 262144.0 + 1e-9) - 0.4; lodAt = min(lodAt, 0.5 * log2(max(a, b) * 262144.0 + 1e-9)); } float far = length(vViewPosition);
        vec3 m1 = wide(0.03125), m2 = wide(0.125); float patch_ = smoothstep(0.52, 0.66, m1.g * 0.6 + m2.g * 0.4);
        float w[5]; w[3] = vGk.y; w[4] = vGk.z * (1.0 - w[3]); w[2] = vGk.x * (1.0 - w[3]) * (1.0 - w[4]); float rest = max(0.0, 1.0 - w[2] - w[3] - w[4]); w[1] = rest * clamp(vGk.w + patch_ * 0.55, 0.0, 1.0); w[0] = rest - w[1];
        vec3 ns[5]; vec2 vs[5]; float top = 0.0; float mixF = smoothstep(12.0, 26.0, far);
        for (int i = 0; i < 5; i++) { if (w[i] < (FINE == 0 ? 0.2 : 0.07)) { w[i] = 0.0; continue; }
          #if FINE == 0
          layer(float(i), far < 22.0 ? 0.5 : 0.125, ns[i], vs[i]);
          #else
          if (mixF < 0.99) layer(float(i), 0.5, ns[i], vs[i]); else { layer(float(i), 0.125, ns[i], vs[i]); ns[i] *= 0.9; }
          if (mixF > 0.01 && mixF < 0.99) { vec3 n2; vec2 v2; layer(float(i), 0.125, n2, v2); ns[i] = mix(ns[i], n2, mixF); vs[i] = mix(vs[i], v2, mixF); }
          #endif
          w[i] = w[i] + (vs[i].y - 0.5) * 0.55 * min(1.0, w[i] * 4.0) * min(1.0, (1.0 - w[i]) * 4.0); top = max(top, w[i]); }
        float sum = 0.0; bent = vec3(0.0); vec3 tone = vec3(0.0); for (int i = 0; i < 5; i++) { if (w[i] <= 0.0) continue; float k = max(0.0, w[i] - top + 0.22); if (k <= 0.0) continue; sum += k; float l = vs[i].x;
          vec3 c = i == 0 ? mix(vec3(0.42, 0.5, 0.4), vec3(1.75, 1.62, 1.35), l) : i == 1 ? mix(vec3(0.42, 0.34, 0.33), vec3(1.7, 1.36, 1.25), l) : i == 2 ? mix(vec3(0.62, 0.58, 0.52), vec3(1.42), l) : i == 3 ? mix(vec3(0.5, 0.62, 0.86), vec3(1.42, 1.4, 1.36), l) : mix(vec3(0.3), vec3(1.75, 1.68, 1.6), l);
          tone += c * k; bent += ns[i] * (i == 3 ? 0.9 : i == 2 ? 1.1 : i == 0 ? 1.0 : 1.5) * k; if (i == 3) { if (far < 25.0) glow_ += k * step(0.62, wide(1.0).r); } }
        diffuseColor.rgb *= tone / sum * clamp(1.0 + (m1.b - 0.5) * 0.8 + (m1.r - 0.5) * 0.35 + (m2.g - 0.5) * 0.4, 0.45, 1.6); bent *= (1.0 - smoothstep(18.0, 70.0, far) * 0.75) / sum; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.35, min(1.0, glow_));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(normalize(vTn) + bent * 1.5), 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => `soil${mat.defines.FINE}`; return mat;
}

// ---------- Grass ----------
// A tuft of curved blades, dark at the root. `n` blades in `seg` pieces.
export function tuft(n, seg, wide = 1) {
  const p = [], c = [], r = mulberry(n * 31 + 7); for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = 0.02 + r() * 0.13, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.17 + r() * 0.22, lean = 0.05 + r() * 0.15, w = (0.008 + r() * 0.006) * wide, fa = a + (r() - 0.5) * 1.6, sx = Math.cos(fa + 1.57) * w, sz = Math.sin(fa + 1.57) * w, tone = 0.85 + r() * 0.3; const at = (t, s) => { const k = lean * t * t, ww = s * (1 - t * t); return [x + Math.cos(fa) * k + sx * ww, h * t * (1 - t * 0.12), z + Math.sin(fa) * k + sz * ww]; }, col = t => { const k = (0.42 + t * 0.95) * tone; return [k * (1 + t * 0.12), k, k * 0.92]; }; for (let j = 0; j < seg; j++) { const u = j / seg, v = (j + 1) / seg, q = j === seg - 1 ? [[u, -1], [u, 1], [1, 0]] : [[u, -1], [u, 1], [v, -1], [v, -1], [u, 1], [v, 1]]; for (const [t, s] of q) { p.push(...at(t, s)); c.push(...col(t)); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}
export function bloom() { // three small wild flowers
  const p = [], c = [], tri = (a, b, d, col) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) c.push(...col); }; for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09, h = 0.2 + k * 0.05, G = [0.12, 0.2, 0.05]; tri([x - 0.004, 0, z], [x + 0.004, 0, z], [x, h, z], G); tri([x, 0, z - 0.004], [x, 0, z + 0.004], [x, h, z], G); for (let i = 0; i < 6; i++) { const q = i * 1.047, w = 0.38, R = 0.028; tri([x, h, z], [x + Math.cos(q - w) * R, h + 0.008, z + Math.sin(q - w) * R], [x + Math.cos(q + w) * R, h + 0.008, z + Math.sin(q + w) * R], [1, 1, 1]); } for (let i = 0; i < 4; i++) { const q = i * 1.57; tri([x, h + 0.013, z], [x + Math.cos(q) * 0.009, h + 0.006, z + Math.sin(q) * 0.009], [x + Math.cos(q + 1.57) * 0.009, h + 0.006, z + Math.sin(q + 1.57) * 0.009], [0.8, 0.5, 0.06]); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}
