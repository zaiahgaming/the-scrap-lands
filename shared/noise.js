// Seeded randomness and 3D gradient noise. Same results in the browser and in Node.

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInts(a, b, c, d) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ b, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15) ^ c, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 13) ^ d, 0x165667b1);
  return (h ^ (h >>> 16)) >>> 0;
}

const GRAD = new Float32Array([
  1,1,0, -1,1,0, 1,-1,0, -1,-1,0, 1,0,1, -1,0,1, 1,0,-1, -1,0,-1,
  0,1,1, 0,-1,1, 0,1,-1, 0,-1,-1, 1,1,0, -1,1,0, 0,-1,1, 0,-1,-1]);

export class Noise {
  constructor(seed) {
    const rnd = mulberry(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }

  // Classic improved Perlin noise, roughly -1..1.
  at(x, y, z) {
    const p = this.p;
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    const X = fx & 255, Y = fy & 255, Z = fz & 255;
    x -= fx; y -= fy; z -= fz;
    const u = x * x * x * (x * (x * 6 - 15) + 10);
    const v = y * y * y * (y * (y * 6 - 15) + 10);
    const w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
    const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    const g = (h, a, b, c) => { h = (h & 15) * 3; return GRAD[h] * a + GRAD[h + 1] * b + GRAD[h + 2] * c; };
    const x1 = x - 1, y1 = y - 1, z1 = z - 1;
    const a0 = g(p[AA], x, y, z), a1 = g(p[BA], x1, y, z);
    const b0 = g(p[AB], x, y1, z), b1 = g(p[BB], x1, y1, z);
    const c0 = g(p[AA + 1], x, y, z1), c1 = g(p[BA + 1], x1, y, z1);
    const d0 = g(p[AB + 1], x, y1, z1), d1 = g(p[BB + 1], x1, y1, z1);
    const l0 = a0 + u * (a1 - a0), l1 = b0 + u * (b1 - b0);
    const l2 = c0 + u * (c1 - c0), l3 = d0 + u * (d1 - d0);
    const m0 = l0 + v * (l1 - l0), m1 = l2 + v * (l3 - l2);
    return m0 + w * (m1 - m0);
  }

  fbm(x, y, z, oct, gain = 0.5, lac = 2.03) {
    let s = 0, a = 1, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.at(x, y, z); n += a;
      a *= gain; x = x * lac + 17.3; y = y * lac - 9.1; z = z * lac + 4.7;
    }
    return s / n;
  }

  ridged(x, y, z, oct) {
    let s = 0, a = 1, n = 0, prev = 1;
    for (let i = 0; i < oct; i++) {
      let v = 1 - Math.abs(this.at(x, y, z)); v *= v;
      s += v * a * prev; n += a; prev = v;
      a *= 0.5; x = x * 2.07 + 11.3; y = y * 2.07 + 5.1; z = z * 2.07 - 7.7;
    }
    return s / n;
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
