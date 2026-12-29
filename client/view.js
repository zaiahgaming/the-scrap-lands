// Everything that is drawn: planets, sky, sea, plants, scrap, buildings, robots and effects.
import * as T from 'three';
import { faceToDir, UP } from '../shared/planet.js';
import { caveGeo, caveMat, PATCH } from './caves.js';
import { daylight } from '../shared/caves.js';
import { mulberry, hashInts, Noise, smooth, clamp } from '../shared/noise.js';
import { pieceLocal } from '../shared/structure.js';
import { S, PIECES, LINKS, CROPS } from '../shared/data.js';
import { Geo, piece as pieceModel, natural, held, item as itemModel, MOVE, DOOR, mover, stamp, merge } from './models.js';
import { soilTex, soilMat, tuft, bloom } from './ground.js';
import { makeRig, animate, detail, key, glow, halo, fireHalo, lampHalo, softHalo } from './rigs.js';

const v = new T.Vector3(), w = new T.Vector3(), u = new T.Vector3(), q = new T.Quaternion(), m4 = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
const N = 24;
export const time = { value: 0 };

function noiseTex(size = 256) { // seamless grain: r fine, g medium, b coarse
  const n = new Noise(7), d = new Uint8Array(size * size * 4), k = Math.PI * 2 / size;
  const at = (x, y, f, o) => { const a = x * k, b = y * k, r = f / 6.283; let s = 0, am = 1, t = 0; for (let i = 0; i < o; i++) { const R = r * 2 ** i; s += am * n.at(Math.cos(a) * R + 9 * i, Math.sin(a) * R + Math.cos(b) * R * 1.3, Math.sin(b) * R * 1.3); t += am; am *= 0.6; } return s / t; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; d[i] = 128 + at(x, y, 40, 3) * 200; d[i + 1] = 128 + at(x + 50, y, 12, 4) * 200; d[i + 2] = 128 + at(x, y + 90, 4, 4) * 200; d[i + 3] = 255; }
  const t = new T.DataTexture(d, size, size); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Cut-out leaf shapes in four tiles: broad leaves, needles, a frond, and bark.
function leafTex() {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n * 2; const x = cv.getContext('2d'), rnd = mulberry(5), tone = () => { const k = 165 + rnd() * 90 | 0; return `rgb(${k},${k},${k})`; };
  const leaf = (px, py, a, l, w) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = tone(); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill(); x.strokeStyle = 'rgba(95,95,95,.55)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * 0.9, 0); x.stroke(); x.restore(); };
  x.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * 0.7 + rnd() * 0.3; x.strokeStyle = '#777'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78); x.stroke(); for (let r = 22; r < 92; r += 17) for (const s of [-1, 1]) leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, a + s * (0.5 + rnd() * 0.6), 30 + rnd() * 8, 13); }
  x.strokeStyle = '#8a8a8a'; x.lineWidth = 5; x.beginPath(); x.moveTo(384, 0); x.lineTo(384, 248); x.stroke(); for (let y = 2; y < 248; y += 3) { const l = 118 * Math.min(1, 0.45 + y / 90) * Math.min(1, (262 - y) / 120); for (const s of [-1, 1]) { x.strokeStyle = tone(); x.lineWidth = 3.4; x.beginPath(); x.moveTo(384, y); x.lineTo(384 + s * l * (0.82 + rnd() * 0.18), Math.min(253, y + l * 0.42)); x.stroke(); } }
  x.strokeStyle = '#a5a5a5'; x.lineWidth = 6; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 506); x.stroke(); for (let y = 268; y < 500; y += 9) { const l = 120 * Math.min(1, 0.35 + (y - 256) / 80) * Math.min(1, (530 - y) / 110); for (const s of [-1, 1]) leaf(128, y, Math.PI / 2 - s * 1.0, l, 7); }
  x.fillStyle = '#fff'; x.fillRect(256, 256, 256, 256);
  // Bark: ridged on the left, birch in the middle, plain white at the right edge for anything untextured.
  x.save(); x.beginPath(); x.rect(256, 256, 206, 256); x.clip(); x.fillStyle = '#8c8c8c'; x.fillRect(256, 256, 104, 256); for (let i = 0; i < 420; i++) { const px = 256 + rnd() * 104, py = 236 + rnd() * 280, l = 14 + rnd() * 44, k = 50 + rnd() * 185 | 0; x.strokeStyle = `rgb(${k},${k},${k})`; x.lineWidth = 1.5 + rnd() * 4; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + rnd() * 9 - 4, py + l / 2, px + rnd() * 6 - 3, py + l); x.stroke(); }
  x.fillStyle = '#e2e2e2'; x.fillRect(361, 256, 101, 256); for (let i = 0; i < 120; i++) { const k = 195 + rnd() * 60 | 0; x.fillStyle = `rgba(${k},${k},${k},.5)`; x.fillRect(361 + rnd() * 90, 256 + rnd() * 256, 8 + rnd() * 30, 2 + rnd() * 9); } for (let i = 0; i < 46; i++) { const k = 25 + rnd() * 60 | 0; x.fillStyle = `rgb(${k},${k},${k})`; x.beginPath(); x.ellipse(361 + rnd() * 101, 256 + rnd() * 256, 3 + rnd() ** 2 * 17, 0.8 + rnd() * 2.4, rnd() * 0.2 - 0.1, 0, 7); x.fill(); } x.restore(); const px = x.getImageData(0, 0, n * 2, n * 2).data; for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 40) px[i] = px[i + 1] = px[i + 2] = 200;
  const t = new T.DataTexture(new Uint8Array(px.buffer), n * 2, n * 2); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Which of its three shapes a tree has. Everyone sees the same one.
const shapeOf = it => { if (it.form === undefined) { let n = 0; for (const c of String(it.id)) n = (n * 31 + c.charCodeAt(0)) | 0; it.form = Math.abs(n) % 3; } return it.form; };
export class View {
  constructor(canvas, C) {
    this.C = C; const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(75, 1, 0.12, 30000); this.scene.fog = new T.FogExp2('#a8bccb', 0.004); this.scene.add(this.cam);
    this.sun = new T.DirectionalLight('#fff1dc', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 260 }); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    this.hemi = new T.HemisphereLight('#bcd2e6', '#6b5b48', 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.lights = Array.from({ length: 4 }, () => { const l = new T.PointLight('#ffc988', 0, 17, 1.6); this.scene.add(l); return l; }); this.handLamp = new T.SpotLight('#fff0cc', 0, 45, 0.7, 0.85, 0.9); this.cam.add(this.handLamp, this.handLamp.target); this.handLamp.target.position.set(0, -0.1, -5);
    this.grain = noiseTex(); this.mats(); this.sky();
    this.structs = new Map(); this.bots = new Map(); this.people = new Map(); this.drops = new Map(); this.links = new Map(); this.geos = {}; this.pools = new Map(); this.grass = new Map(); this.bits = []; this.tracers = []; this.falling = [];
    this.floraAt = new T.Vector3(1e9, 0, 0); this.near = []; this.dirty = true; this.resize(); addEventListener('resize', () => this.resize());
    this.fxMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ fog: true }), 300); this.fxMesh.frustumCulled = false; this.fxMesh.count = 0; this.fxMesh.setColorAt(0, new T.Color()); this.scene.add(this.fxMesh);
    this.hand = new T.Group(); this.cam.add(this.hand); this.handMesh = new T.Mesh(new T.BufferGeometry(), this.handMat); this.handMesh.frustumCulled = false; this.hand.add(this.handMesh); this.trauma = 0; this.stop = 0; this.grab = 9; this.wreck = []; this.heldNow = undefined; this.swing = 9; this.kick = 0; this.sway = new T.Vector2();
    this.ghost = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#7fe08a', transparent: true, opacity: 0.42, depthWrite: false })); this.ghost.visible = false; this.scene.add(this.ghost);
  }
  setPlanets(planets) { this.planets = planets; this.trees = planets.map(p => { const t = { p, roots: [0, 1, 2, 3, 4, 5].map(f => ({ f, x: 0, y: 0, d: 0 })), group: new T.Group() }; this.scene.add(t.group); return t; }); this.makeSea(planets[0]); this.queue = []; }
  quality(k) { if (this.q !== k) for (const o of this.structs.values()) o.rev = -1; this.q = k; if (this.ground) { const f = k === 'low' ? 0 : k === 'high' ? 2 : 1; for (const m of [this.ground, this.rock]) if (m.defines.FINE !== f) { m.defines.FINE = f; m.needsUpdate = true; } } this.r.setPixelRatio(Math.min(devicePixelRatio, k === 'low' ? 0.7 : k === 'high' ? 2 : 1.25)); this.sun.castShadow = k !== 'low'; this.far = k === 'low' ? 90 : k === 'high' ? 190 : 140; this.dirty = true; this.resize(); }
  resize() { this.r.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }

  // Adds grain, bump and material detail, so flat colour reads as worn wood, scuffed metal, chipped paint or stone blocks.
  // `sf` on a vertex is what it is made of, then where it sits on its own part (see models.js). `fine` is for things held close to the eye.
  grit(mat, ground, fine) {
    const F = (fine || 1).toFixed(1), solid = !ground && !mat.userData.wind;
    mat.onBeforeCompile = s => {
      if (mat.userData.wind) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
      s.uniforms.grain = { value: this.grain }; s.uniforms.time = time; Object.assign(s.uniforms, this.glint);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ground ? 'attribute vec3 tp;' : ''} ${solid ? 'attribute vec4 sf; varying vec4 vSf;' : ''} uniform float time; varying vec3 vT; varying vec3 vTn;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vT = ${ground ? 'tp' : `position * ${(2.2 * (fine || 1)).toFixed(1)}`}; vTn = normal; ${solid ? 'vSf = sf;' : ''}
        ${mat.userData.wind ? 'float wv = max(0.0, position.y - 1.0); vec4 ip = instanceMatrix[3];' + (mat.userData.still ? ' wv = 5.0 * step(uv.y, 0.5) * step(uv.x, 0.5);' : '') + ' transformed.xz += vec2(sin(time * 1.3 + ip.x), cos(time * 1.1 + ip.z)) * wv * 0.012 + sin(time * 3.7 + position.zx * 2.0) * wv * 0.004;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n uniform sampler2D grain; varying vec3 vT; varying vec3 vTn; ${solid ? 'varying vec4 vSf; uniform vec3 gUp, gSky, gLand;' : ''}
        vec3 tri(float s) { vec3 b = pow(abs(normalize(vTn)), vec3(4.0)); b /= b.x + b.y + b.z; vec3 p = vT * s; return texture2D(grain, p.yz).rgb * b.x + texture2D(grain, p.xz).rgb * b.y + texture2D(grain, p.xy).rgb * b.z; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 g1 = tri(0.25), g2 = tri(${ground ? '0.03125' : '0.0625'}); float gr = (g1.r - 0.5) * ${ground ? '0.75' : '0.4'} + (g1.g - 0.5) * 0.55 + (g2.b - 0.5) * ${ground ? '0.8' : '0.35'}, rough = 0.0, shine = 0.0, lift = 0.0, bm = 1.0;
        ${solid ? `int kd = int(vSf.x + 0.5); vec3 lp = vSf.yzw * ${F};
        if (kd == 1) { vec2 a = vec2((lp.y + lp.z * 0.83) * 1.5 + (g2.g - 0.5) * 0.12, lp.x * 0.07); float st = texture2D(grain, a).r, fi = texture2D(grain, a * vec2(2.7, 2.0)).r, kn = texture2D(grain, vec2(a.x * 0.35, lp.x * 0.22)).b; float cut = smoothstep(0.42, 0.3, fi); gr = 0.16 + (st - 0.5) * 0.95 + (fi - 0.5) * 0.5 - cut * 0.28 - smoothstep(0.62, 0.74, kn) * 0.35 + (g1.g - 0.5) * 0.18; lift = (st * 0.6 + fi * 0.5) - cut * 0.5; rough = 0.08; }
        else if (kd == 2 || kd == 5) { float al = kd == 5 ? 0.25 : 1.0; bm = kd == 5 ? 0.05 : ${fine ? '0.06' : '0.3'}; vec2 a = vec2(lp.y + lp.z, lp.x) * 0.9; float sc = texture2D(grain, a * vec2(0.5, 3.0)).r, wear = smoothstep(0.5, 0.74, g2.g * 0.55 + g1.g * 0.45) * al; gr = ((g2.b - 0.5) * 0.3 + (sc - 0.5) * 0.28 + (g1.r - 0.5) * 0.14) * (0.4 + al * 0.6); shine = 1.0 - wear * 0.8; rough = (g1.g - 0.5) * 0.35 * al + (sc - 0.5) * 0.25 + ${fine ? '0.0' : '0.22'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.055, 0.025) * (0.6 + g1.r * 1.2), wear * ${fine ? '0.25' : '0.7'}); lift = (wear * 0.18 + sc * 0.08) * al; }
        else if (kd == 3) { float chip = smoothstep(0.6, 0.64, g1.g * 0.65 + g2.g * 0.4); gr = (g2.b - 0.5) * 0.35 + (g1.g - 0.5) * 0.2; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.11), chip * 0.8); shine = 0.25 + chip * 0.4; rough = -0.1; lift = -chip * 0.7; }
        else if (kd == 4) { vec3 op = vT / ${(2.2 * (fine || 1)).toFixed(1)}, n = abs(vTn); vec2 c = vec2((n.x > n.z ? op.z : op.x) + 40.0, op.y + 40.0) / vec2(0.62, 0.31); c.x += 0.5 * mod(floor(c.y), 2.0) + sin(floor(c.y) * 7.3) * 0.2; vec2 id = floor(c), f = fract(c); f += (g1.gg - 0.5) * 0.12; float m = min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y)); float in_ = smoothstep(0.03, 0.11, m), h = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5); if (n.y > 0.7) { in_ = 1.0; h = 0.5; } gr = gr * 0.9 + (h - 0.5) * 0.42 - (1.0 - in_) * 0.55; lift = in_ * 1.6 + g1.g * 0.5; }` : ''}
        diffuseColor.rgb *= clamp(1.0 + gr, 0.25, 1.75);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n ${solid ? 'if (vSf.x > 5.5) { totalEmissiveRadiance += vColor * 1.5; diffuseColor.rgb *= 0.3; }' : ''}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n roughnessFactor = clamp(mix(roughnessFactor, 0.36, shine) + rough * 0.6, 0.16, 1.0); metalnessFactor = mix(metalnessFactor, 0.62, shine);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { float hh = (g1.r * 0.6 + g1.g) * ${ground ? '0.06' : `${(0.014 / (fine ? fine * 1.6 : 1)).toFixed(4)} * bm`} + lift * ${(0.0045 / (fine ? fine * 2.2 : 1)).toFixed(5)}; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gd = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); vec3 nn = normalize(abs(det) * normal - gd); float fade = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition)); normal = normalize(mix(normal, nn, fade)); }`);
      // Bare metal mirrors a simple sky and ground, or it would look black between highlights.
      if (solid) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n if (shine > 0.0) { vec3 rd = reflect(-geometryViewDir, geometryNormal); float ry = dot(rd, gUp), sf_ = 0.12 + material.roughness * 0.6; vec3 ev = mix(gLand, gSky, smoothstep(-sf_, sf_, ry)) + gSky * 0.7 * exp(-abs(ry - 0.12) * 7.0) * (1.0 - material.roughness); reflectedLight.indirectSpecular += ev * mix(diffuseColor.rgb, vec3(1.0), 0.12) * shine * ${fine ? '0.75' : '0.42'} * (0.55 + 0.9 * pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 4.0)); }`);
    };
    mat.customProgramCacheKey = () => `${ground}|${!!mat.userData.wind}|${!!mat.userData.still}|${F}`; return mat;
  }
  mats() {
    this.glint = { gUp: { value: new T.Vector3(0, 1, 0) }, gSky: { value: new T.Color() }, gLand: { value: new T.Color() } };
    this.mat = this.grit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12 })); this.handMat = this.grit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.08 }), false, 5);
    this.leafMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, map: leafTex(), alphaTest: 0.36 }); this.leafMat.userData.wind = true; this.grit(this.leafMat);
    this.bigMat = this.leafMat.clone(); this.bigMat.userData = { wind: true, still: true }; this.grit(this.bigMat); // giants: leaves stir, the trunk stands still under a treehouse
    this.ground = soilMat(this.soil = soilTex(this.grain), this.grain); this.rock = caveMat(this.soil, this.grain, this.dark = { value: new T.Vector3(1, 1, 0.42) });
    this.glass = new T.MeshStandardMaterial({ color: '#a9d3df', transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.4, side: T.DoubleSide, depthWrite: false });
    this.reach_ = { value: 42 }; this.grassMat = new T.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, side: T.DoubleSide }); this.grassMat.onBeforeCompile = s => { s.uniforms.time = time; s.uniforms.reach = this.reach_; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, reach;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += sin(time * 1.8 + instanceMatrix[3].x + instanceMatrix[3].z) * position.y * position.y * 0.35; transformed *= 1.0 - smoothstep(reach * 0.62, reach, length((modelViewMatrix * instanceMatrix[3]).xyz));').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;'); };
  }
  sky() {
    this.skyU = { up: { value: new T.Vector3(0, 1, 0) }, sun: { value: new T.Vector3(1, 0, 0) }, air: { value: 1 }, day: { value: 1 }, time };
    this.skyMesh = new T.Mesh(new T.IcosahedronGeometry(100, 4), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform vec3 up, sun; uniform float air, day, time;
        float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float ns(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 n = normalize(d); float e = dot(n, up), s = max(dot(n, sun), 0.0); float dk = smoothstep(-0.18, 0.22, day);
          vec3 zen = mix(vec3(.006,.01,.028), vec3(.10,.27,.60), dk), hor = mix(vec3(.018,.026,.05), vec3(.52,.66,.78), dk); float dusk = exp(-pow(day * 5.0, 2.0)); hor = mix(hor, vec3(.95,.42,.16), dusk * (.3 + .7 * pow(s, 3.0)));
          vec3 c = mix(hor, zen, pow(clamp(e, 0.0, 1.0), .5)); float cl = 0.0; if (e > 0.02) { vec3 cp = (n / (e + .12)) * 2.2 + vec3(time * .006); cl = smoothstep(.5, .85, ns(cp) * .55 + ns(cp * 2.3) * .3 + ns(cp * 5.1) * .15) * smoothstep(.02, .25, e); } c = mix(c, mix(vec3(.03,.035,.05), mix(vec3(.9,.92,.95), vec3(1.,.6,.4), dusk * .8), dk), cl * .75);
          c += vec3(1.,.75,.45) * pow(s, 40.0) * .35 * dk; c *= air; vec3 sp = floor(n * 210.0); float st = step(.9983, h3(sp)) * h3(sp + 7.0) * (1.0 - air * dk) * (1.0 - cl * air); c += vec3(st);
          c += vec3(1.,.93,.8) * smoothstep(.99955, .9998, dot(n, sun)) * 14.0 * (1.0 - cl * air * .8); gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -10; this.scene.add(this.skyMesh);
  }
  makeSea(p) {
    this.seaU = { time, sun: this.skyU.sun, day: this.skyU.day, fogc: { value: new T.Color() }, fogd: { value: 0.004 }, sky: { value: new T.Color() }, ctr: { value: p.center } };
    const g = new T.SphereGeometry(p.R, 320, 200); this.sea = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: this.seaU,
      vertexShader: 'varying vec3 wp; varying vec3 vp; uniform float time; void main(){ vec3 p = position; wp = p; vec4 m = modelViewMatrix * vec4(p, 1.0); vp = m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 wp; varying vec3 vp; uniform vec3 sun, fogc, sky, ctr; uniform float time, day, fogd;
        float wv(vec3 p){ return sin(p.x * 1.1 + p.y * .6 + time * 1.3) + sin(p.z * 1.4 - p.x * .5 + time * 1.7) * .7 + sin((p.x + p.z - p.y) * 2.7 + time * 2.6) * .3 + sin((p.y - p.z) * 4.9 - time * 3.1) * .16; }
        void main(){ vec3 n = normalize(wp); vec3 V = normalize(cameraPosition - ctr - wp); float ds = length(vp), a = 1.0 / (1.0 + ds * .02); float e = .06; float h = wv(wp); vec3 gr = vec3(wv(wp + vec3(e,0,0)) - h, wv(wp + vec3(0,e,0)) - h, wv(wp + vec3(0,0,e)) - h) / e; n = normalize(n - gr * .055 * a);
          float f = pow(1.0 - abs(dot(V, n)), 4.0); float dk = smoothstep(-.15, .25, day); vec3 c = mix(mix(vec3(.004,.012,.02), vec3(.018,.115,.145), dk), sky, clamp(.08 + f * .85, 0., 1.)); float sp = pow(max(dot(reflect(-sun, n), V), 0.0), 180.0); c += vec3(1.,.85,.6) * sp * 2.2 * dk;
          float fg = 1.0 - exp(-fogd * fogd * ds * ds);
          // From below: a bright round window straight up, dim teal elsewhere.
          bool under = length(cameraPosition - ctr) < length(wp) - .02; if (under) { float up = clamp(-dot(V, n), 0., 1.), win = smoothstep(.5, .82, up), rip = clamp(.5 + h * .16, 0., 1.); vec3 deep = mix(vec3(.004,.02,.03), vec3(.02,.17,.21), dk); c = mix(deep * (.75 + rip * .5), sky * (.75 + rip * .5) + vec3(.02,.08,.08) * dk, win); c += vec3(1.,.9,.7) * pow(max(dot(-V, sun), 0.0), 60.0) * dk * (.4 + rip); fg = 1.0 - exp(-ds * .035); c = mix(c, deep, fg); f = 1.0; fg = 1.0; }
          if (!under) c = mix(c, fogc, fg); gl_FragColor = vec4(c, mix(.78 + f * .2, 1.0, fg));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.sea.position.copy(p.center); this.sea.renderOrder = 2; this.scene.add(this.sea);
  }

  // ---------- Ground: finer patches near the camera ----------
  chunk(t, n) {
    const p = t.p, s = 2 / 2 ** n.d, x0 = -1 + n.x * s, y0 = -1 + n.y * s, W = N + 3, P = new Float64Array(W * W * 3), hs = new Float32Array(W * W), d = new T.Vector3();
    const c = faceToDir(n.f, x0 + s / 2, y0 + s / 2, new T.Vector3()); const org = p.pointOn(c, 0);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { faceToDir(n.f, x0 + (i - 1) / N * s, y0 + (j - 1) / N * s, d); const h = p.hDir(d), k = j * W + i, r = p.R + h; hs[k] = h; P[k * 3] = d.x * r + p.center.x; P[k * 3 + 1] = d.y * r + p.center.y; P[k * 3 + 2] = d.z * r + p.center.z; }
    const cnt = (N + 1) ** 2 + (N + 1) * 4, pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), tp = new Float32Array(cnt * 3), gk = new Float32Array(cnt * 4), idx = [], cl = {}, C = [0, 0, 0];
    const bx = Math.floor(org.x / 64) * 64, by = Math.floor(org.y / 64) * 64, bz = Math.floor(org.z / 64) * 64, size = p.R * 1.57 * s / 2; let o = 0; const A = new T.Vector3(), B = new T.Vector3();
    const dug = p.pits.size > 0; const put = (i, j, drop) => {
      const k = (j + 1) * W + i + 1, g = a => P[k * 3 + a]; const ex = (a, b2) => v.set(P[a * 3] - P[b2 * 3], P[a * 3 + 1] - P[b2 * 3 + 1], P[a * 3 + 2] - P[b2 * 3 + 2]);
      A.copy(ex(k + 1, k - 1)); B.copy(ex(k + W, k - W)); u.crossVectors(A, B).normalize(); d.set(g(0) - p.center.x, g(1) - p.center.y, g(2) - p.center.z).normalize(); if (u.dot(d) < 0) u.negate();
      pos[o * 3] = g(0) - org.x - d.x * drop; pos[o * 3 + 1] = g(1) - org.y - d.y * drop; pos[o * 3 + 2] = g(2) - org.z - d.z * drop; nor[o * 3] = u.x; nor[o * 3 + 1] = u.y; nor[o * 3 + 2] = u.z;
      tp[o * 3] = g(0) - bx; tp[o * 3 + 1] = g(1) - by; tp[o * 3 + 2] = g(2) - bz; const sk = (dug ? p.sunk(d.x, d.y, d.z) : 0) + p.cut(d); tint(p, d, hs[k] + sk, u.dot(d), cl, C); const soil = p.index && dug ? p.sunk(d.x, d.y, d.z) : p.index ? 0 : sk; if (soil > 0.02) freshSoil(C, soil); col[o * 3] = C[0]; col[o * 3 + 1] = C[1]; col[o * 3 + 2] = C[2]; gk[o * 4] = C[3]; gk[o * 4 + 1] = C[4]; gk[o * 4 + 2] = C[5]; gk[o * 4 + 3] = C[6]; return o++;
    };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) put(i, j, 0);
    // Triangles across a cave mouth are left out. The cave draws that ground itself.
    const M = N + 1, hole = size * 2 / N < 5 ? this.mouths(p, org, size) : [], side = hole.map(cv => { const l = {}, a = new Float32Array(cnt * 3), Z = PATCH(cv) - 0.7; for (let k = 0; k < M * M; k++) { cv.local(d.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]).add(org).sub(p.center).normalize(), l); a[k * 3] = l.x - cv.tm; a[k * 3 + 1] = Math.abs(l.z) - cv.w - 1.45; a[k * 3 + 2] = Math.max(Math.abs(l.x - cv.tm) - 5.3, Math.abs(l.z) - Z); } return a; }), cutBy = (...v3) => side.some(a => v3.every(k => a[k * 3 + 2] < 0) || v3.some(k => a[k * 3] <= 0) && v3.some(k => a[k * 3] > 0) && v3.some(k => a[k * 3 + 1] < 0));
    let flip = null; const tri = (a, b, c2) => { if (flip === null) { A.fromArray(pos, a * 3); B.fromArray(pos, b * 3).sub(A); v.fromArray(pos, c2 * 3).sub(A); flip = B.cross(v).dot(c) < 0; } if (side.length && cutBy(a, b, c2)) return; flip ? idx.push(a, c2, b) : idx.push(a, b, c2); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * M + i; tri(a, a + 1, a + M); tri(a + 1, a + M + 1, a + M); }
    const drop = Math.max(0.6, size * 0.03); const edge = f => { const s0 = o; for (let i = 0; i <= N; i++) put(...f(i), drop); for (let i = 0; i < N; i++) { const [a, b] = f(i), [e, g2] = f(i + 1), k = b * M + a, l = g2 * M + e; if (side.length && cutBy(k, l)) continue; idx.push(k, l, s0 + i, l, s0 + i + 1, s0 + i, k, s0 + i, l, l, s0 + i, s0 + i + 1); } };
    edge(i => [i, 0]); edge(i => [i, N]); edge(i => [0, i]); edge(i => [N, i]);
    const g = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['tp', tp]]) g.setAttribute(k, new T.BufferAttribute(a, 3)); g.setAttribute('gk', new T.BufferAttribute(gk, 4)); g.setIndex(idx); g.computeBoundingSphere();
    if (n.mesh) { t.group.remove(n.mesh); n.mesh.geometry.dispose(); } n.stale = false; const mesh = new T.Mesh(g, this.ground); mesh.position.copy(org); mesh.receiveShadow = true; mesh.visible = false; t.group.add(mesh); n.mesh = mesh; n.org = org; n.size = size;
  }
  // All the ground around a place at once, for arriving somewhere. About 70 ms.
  arrive(at) { const p = this.planets.find(q => at.distanceTo(q.center) < q.R + 300); if (p) for (let i = 0; i < 2; i++) this.caverns(p, at); for (let i = 0; i < 80; i++) { this.terrain(at); if (!this.building) break; } }
  // A slow computer draws few frames, so it builds more ground in each.
  terrain(cam, dt = 0) {
    let left = Math.min(16, Math.max(5, Math.round(dt * 200))); this.building = false;
    for (const t of this.trees) {
      const p = t.p, far = cam.distanceTo(p.center) - p.R; let maxD = 0; while (p.R * 1.57 / 2 ** maxD > 26) maxD++; if (far > 1200) maxD = 2;
      const seen = [];
      const vis = n => {
        if (!n.mesh) { if (left-- <= 0 && n.d > 0) { this.building = true; return false; } this.chunk(t, n); } n.used = time.value;
        const d = n.org.distanceTo(cam); let split = d < n.size * 1.75 && (n.d < maxD || n.d < maxD + 2 && (this.dugIn(p, n) || d < 40 && this.mouths(p, n.org, n.size * 0.8).length));
        if (split) { n.kids ||= [0, 1, 2, 3].map(k => ({ f: n.f, d: n.d + 1, x: n.x * 2 + (k & 1), y: n.y * 2 + (k >> 1) })); let ok = true; for (const k of n.kids) if (!k.mesh) { if (left-- > 0) this.chunk(t, k); else { ok = false; this.building = true; } } if (ok) { for (const k of n.kids) vis(k); return true; } }
        else if (n.kids && n.kids.every(k => !k.used || time.value - k.used > 12)) { const kill = k => { if (k.kids) k.kids.forEach(kill); if (k.mesh) { t.group.remove(k.mesh); k.mesh.geometry.dispose(); } }; n.kids.forEach(kill); n.kids = null; }
        if (n.stale) this.chunk(t, n); seen.push(n.mesh); return true;
      };
      for (const c of t.group.children) c.visible = false; for (const n of t.roots) vis(n); for (const m of seen) m.visible = true;
    }
  }

  // Caves whose mouth is on this piece of ground.
  mouths(p, at, size) { return p.caves().filter(c => c.mouth.distanceToSquared(at) < (size * 1.45 + 4) ** 2); }
  // The caves close enough to see, one built at a time.
  caverns(p, cam) {
    this.cavesUp ||= new Map(); let made = false;
    for (const c of p.caves()) { const d = c.mid.distanceTo(cam) - c.rad, up = this.cavesUp.get(c); if (up) { if (d > 330 || up.old && !made) { this.scene.remove(up.m); up.m.geometry.dispose(); this.cavesUp.delete(c); } else continue; } if (d > 250 || made) continue; made = true; const m = new T.Mesh(caveGeo(c, p, (pl, d2, h, flat, out) => { tint(pl, d2, h + pl.cut(d2), flat, {}, out); const s = pl.index ? 0 : pl.cut(d2); if (s > 0.02) freshSoil(out, s); }), this.rock); m.position.copy(c.mouth); m.receiveShadow = true; this.scene.add(m); this.cavesUp.set(c, { m, p }); }
    for (const [c, up] of this.cavesUp) if (up.p !== p) { this.scene.remove(up.m); up.m.geometry.dispose(); this.cavesUp.delete(c); }
  }

  // Ground with holes in it is drawn finer.
  dugIn(p, n) { if (n.digRev !== p.digRev) { n.digRev = p.digRev; n.dug = false; const r = n.size * 0.75 + 2.5; for (const o of p.digs.values()) if (v.set(o.x, o.y, o.z).multiplyScalar(p.R).add(p.center).distanceTo(n.org) < r + Math.abs(n.org.distanceTo(p.center) - p.R)) { n.dug = true; break; } } return n.dug; }
  // The ground changed here: redraw the pieces that show it, and the grass and loose things on it.
  dug(planet, at) {
    const mark = n => { if (n.org && n.org.distanceTo(at) > n.size * 0.75 + 3) return; if (n.mesh) n.stale = true; if (n.kids) n.kids.forEach(mark); }; for (const t of this.trees) if (t.p === planet) t.roots.forEach(mark);
    for (const [f, i, j] of planet.cellsNear(at, 3)) this.grass.delete(`${f},${i},${j}`); this.dirty = true;
    if (this.cavesUp) for (const [c, up] of this.cavesUp) if (up.p === planet && c.mouth.distanceTo(at) < PATCH(c) + 8) up.old = true; // a cave draws the ground at its own mouth
  }

  // ---------- Things lying about ----------
  pool(key, geo, mat, n) { let p = this.pools.get(key); if (!p || p.instanceMatrix.count < n) { if (p) { this.scene.remove(p); p.dispose(); } p = new T.InstancedMesh(geo, mat, Math.max(32, Math.ceil(n * 1.5))); p.castShadow = p.receiveShadow = true; p.frustumCulled = false; this.scene.add(p); this.pools.set(key, p); } return p; }
  flora(pos, planet) {
    if (!this.dirty && this.floraAt.distanceToSquared(pos) < (this.deep > 0 ? 5 : 64)) return; this.dirty = false; this.floraAt.copy(pos); this.near = []; const by = new Map(), floors = this.floors(pos, this.far), kinds = ['rock', 'ore', 'wreck', 'scrap'];
    const { y: sky, z: least } = this.dark.value, glow = k => least + (sky - least) * k;
    for (const p of this.pools.values()) p.count = 0; if (planet.groundAt(pos).clear > 260) return;
    if (planet.sea) for (const it of planet.giants()) { if (this.C.gone.has(it.id)) continue; const d = v.copy(pos).sub(it.pos).addScaledVector(it.dir, -v.dot(it.dir)).length(); if (d > 480) continue; if (d < 30) this.near.push(it); const k = `tree:giant:${shapeOf(it)}${d > (this.q === 'low' ? 45 : 85) ? ':far' : ''}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); }
    planet.eachNear(pos, this.far, it => { if (it.type === 'giant' || this.C.gone.has(it.id)) return; const d = it.pos.distanceTo(pos), big = ['tree', 'wreck', 'rock', 'ore'].includes(it.kind); if (d > (big ? this.far : 65)) return; if (!big && this.floored(floors, it.pos)) return; if (d < 22) this.near.push(it); const tree = it.kind === 'tree', far = !it.cave && tree ? d > (this.q === 'low' ? 14 : 44) : kinds.includes(it.kind) && (d > 38 || this.q === 'low'), k = `${it.kind}:${it.type}:${tree ? shapeOf(it) : ''}:${far ? 'far' : ''}${it.cave ? ':cave' : ''}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); });
    for (const [k, l] of by) { const [kind, type, form, far, dim] = k.split(':'); this.geos[k] ||= natural(kind, kind === 'rock' ? +type : type, !!far, +form); const p = this.pool(k, this.geos[k], type === 'giant' ? this.bigMat : kind === 'tree' || kind === 'bush' || type === 'fern' ? this.leafMat : this.mat, l.length); l.forEach((it, i) => { it.q_ ||= planet.orient(it); p.setMatrixAt(i, m4.compose(it.pos, it.q_, v.setScalar(it.scale))); if (dim) p.setColorAt(i, v2c.setScalar(Math.min(1, glow(daylight(it.deep)) / glow(this.dark.value.x)))); }); if (dim) p.instanceColor.needsUpdate = true; p.count = l.length; if (far) p.castShadow = false; p.instanceMatrix.needsUpdate = true; }
    if (planet.index === 0 && this.q !== 'low') this.turf(pos, planet);
  }
  // Nothing small grows up through a floor.
  floors(pos, far) { return [...this.C.structs.values()].filter(s => !s.mobile && s.pos.distanceTo(pos) < s.radius + far); }
  floored(list, p) { return list.some(s => { s.toLocal(p, w); return Math.abs(w.y) < 3 && s.has(`f:${Math.round(w.x / S)},0,${Math.round(w.z / S)}`); }); }
  turf(pos, planet) {
    this.blade ||= [tuft(9, 3), tuft(5, 1, 1.9), bloom()];
    const floors = this.floors(pos, 60);
    const list = [], d = new T.Vector3(), cl = {}, c = new T.Color(), cells = planet.cellsNear(pos, this.q === 'high' ? 42 : 30);
    for (const [f, i, j] of cells) { const k = `${f},${i},${j}`; let g = this.grass.get(k); if (!g) { g = []; const rnd = mulberry(hashInts(planet.seed, f * 7 + 1, i, j)), n = planet.cellsPerEdge; for (let a = 0; a < 230; a++) { faceToDir(f, (i + rnd()) / n * 2 - 1, (j + rnd()) / n * 2 - 1, d); const h = planet.hDir(d), r = rnd(), r2 = rnd(); if (h < 2.6 || h > 42 || planet.cut(d) > 0.04 || planet.pits.size && planet.sunk(d.x, d.y, d.z) > 0.04) continue; planet.climate(d, h, cl); if (r < cl.dry * 0.75 + cl.cold) continue; q.setFromUnitVectors(UP, d).multiply(new T.Quaternion().setFromAxisAngle(UP, r2 * 6.3)); tint(planet, d, h, 1, cl, CT); g.push([new T.Matrix4().compose(planet.pointOn(d, -0.02, new T.Vector3()), q, v.setScalar(0.7 + r2 * 0.9)), CT[0] * 1.35, CT[1] * 1.45, CT[2] * 1.2]); if (r2 > 0.975) g.at(-1).splice(1, 4, ...[[0.9, 0.88, 0.8], [0.9, 0.7, 0.12], [0.5, 0.36, 0.78]][Math.floor(r2 * 4000) % 3], 1); } this.grass.set(k, g); } for (const x of g) { if (floors.length) { const e = x[0].elements; if (this.floored(floors, v.set(e[12], e[13], e[14]))) continue; } list.push(x); } }
    if (this.grass.size > 400) this.grass.clear(); this.reach_.value = this.q === 'high' ? 42 : 30;
    // Close tufts have curved blades, far ones are plain, and a few are flowers.
    const sets = [[], [], []]; for (const x of list) { v.setFromMatrixPosition(x[0]); sets[x[4] ? 2 : v.distanceToSquared(pos) < 400 ? 0 : 1].push(x); }
    sets.forEach((l, k) => { const p = this.pool(`turf${k}`, this.blade[k], this.grassMat, l.length); p.castShadow = false; l.forEach((x, i) => { p.setMatrixAt(i, x[0]); p.setColorAt(i, c.setRGB(x[1], x[2], x[3])); }); p.count = l.length; p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; });
  }

  // ---------- Buildings and vehicles ----------
  struct(s) {
    let o = this.structs.get(s.id); if (!o) { o = { g: new T.Group(), rev: -1, wheels: [] }; this.scene.add(o.g); this.structs.set(s.id, o); }
    if (o.rev !== s.rev || o.vis !== s.vis) {
      if (!s.mobile && o.size !== s.pieces.size) { o.size = s.pieces.size; this.dirty = true; } o.rev = s.rev; o.vis = s.vis; for (const c of [...o.g.children]) { o.g.remove(c); if (c.geometry && !c.userData.keep && !c.isSprite) c.geometry.dispose(); } o.wheels = []; o.movers = []; o.door ||= {}; o.aim ||= {}; o.lit = []; o.fire = []; const put = [], gl = new Geo(), L = {};
      for (const p of s.pieces.values()) { pieceLocal(p, L); m4.compose(L.pos, q.setFromAxisAngle(UP, L.yaw), one); if (p.t === 'wheel') { const wg = new Geo(); pieceModel(wg, p); const m = this.solid(wg.done()); m.position.copy(L.pos); o.g.add(m); o.wheels.push([m, p]); continue; } put.push([stamp(p, this.q === 'low'), m4.clone()]); if (MOVE[p.t]) { const mk = `mv:${p.t}:${p.m | 0}`, m = this.solid(this.geos[mk] ||= mover(p)); m.userData.keep = true; m.rotation.order = 'YXZ'; o.g.add(m); o.movers.push({ m, p, yaw: L.yaw, at: L.pos.clone().add(v.fromArray(MOVE[p.t].at).applyAxisAngle(UP, L.yaw)) }); } if (p.t === 'window') { gl.m.copy(m4); gl.box(1.7, 1.3, 0.03, '#ffffff', 0, 1.55, 0); } if (p.st && (p.st.lit || (p.st.w && (p.t === 'campfire' || p.t === 'furnace')))) o.lit.push([L.pos.clone().add(v.set(0, p.t === 'lamp' ? 1.35 : 0.7, 0)), p.t === 'lamp' ? 20 : 15, p.t === 'lamp' ? '#ffdf9e' : '#ff8a3a', p.t === 'lamp' ? 1.5 : p.t === 'campfire' || p.t === 'furnace' ? 1.9 : 0]); if (PIECES[p.t].slot === 'under') o.fire.push(L.pos.clone()); }
      if (put.length) o.g.add(this.solid(merge(put))); if (gl.p.length) { const m = new T.Mesh(gl.done(), this.glass); m.renderOrder = 3; o.g.add(m); }
      for (const [lp, , c, size] of o.lit) if (size) { const h = glow(size, c === '#ffdf9e' ? lampHalo : fireHalo); h.position.copy(lp); o.g.add(h); }
      o.flames = o.fire.map(p => { const m = new T.Mesh(this.jet ||= jet(), this.jetMat ||= new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })), h = glow(2.6, this.jetGlow ||= Object.assign(fireHalo.clone(), { opacity: 0.55 })); m.userData.keep = true; h.position.y = -0.3; m.add(h); m.position.copy(p).y -= 1; o.g.add(m); return m; });
    }
    o.g.position.copy(s.pos); o.g.quaternion.copy(s.quat); if (o.flames) for (const f of o.flames) { const b = s.burn || 0; f.visible = b > 0.02; f.scale.set(1, 0.4 + b * (1 + Math.random() * 0.3), 1); }
    if (o.movers.length) this.moveParts(s, o);
    if (o.wheels.length) { const f = s.vel.dot(v.set(0, 0, -1).applyQuaternion(s.quat)); o.roll = (o.roll || 0) - f / 0.45 * this.dt; const ph = s.phys_; for (const [m, p] of o.wheels) { const wh = ph && ph.wheels.find(x => x.id === p.id); m.rotation.set(o.roll * (p.d > 0 ? 1 : -1), 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = (p.d > 0 ? 0 : Math.PI) + (wh && wh.steer || 0); } }
  }
  // Doors slide, blades spin, turrets turn to face what they shoot.
  moveParts(s, o) {
    const dt = this.dt || 0, t = time.value; for (const { m, p, yaw, at } of o.movers) {
      const st = p.st || {}, on = st.w || st.lit; m.position.copy(at); m.rotation.y = yaw;
      if (p.t === 'door') { const to = st.on ? 1 : 0; let k = o.door[p.id] ?? to; k = k < to ? Math.min(to, k + dt * 2.6) : Math.max(to, k - dt * 2.6); o.door[p.id] = k; m.position.add(v.set(smooth(0.12, 1, k) * DOOR[0], 0, smooth(0, 0.2, k) * DOOR[1]).applyAxisAngle(UP, yaw)); }
      else if (p.t === 'windmill') m.rotation.z = s.planet === 0 ? t * (1.9 + Math.sin(t * 0.23 + p.id) * 0.5) : 0;
      else if (p.t === 'propeller') { o.prop = (o.prop || 0) + dt * Math.min(34, s.vel.length() * 4) / Math.max(1, o.movers.length); m.rotation.z = o.prop; }
      else if (p.t === 'drill') { m.rotation.y = yaw + (on ? t * 9 : 0); m.position.y -= on ? 0.12 + Math.sin(t * 2.2) * 0.12 : 0; }
      else if (p.t === 'sprinkler') m.rotation.y = yaw + (on ? t * 5 : 0);
      else if (p.t === 'crafter') { if (on) { m.position.add(v.set(Math.sin(t * 1.7) * 0.42, 0, 0).applyAxisAngle(UP, yaw)); m.position.y += Math.max(0, Math.sin(t * 6.8)) * 0.07; } }
      else if (p.t === 'turret') { const q2 = o.aim[p.id] ||= { yaw: 0, pitch: 0, now: 0, np: 0, t: 9 }; q2.t += dt; const idle = q2.t > 3, ty = idle ? Math.sin(t * 0.6 + p.id) * 0.8 : q2.yaw, d = Math.atan2(Math.sin(ty - q2.now), Math.cos(ty - q2.now)), k = 1 - Math.exp(-dt * (idle ? 3 : 22)); q2.now += d * k; q2.np += ((idle ? 0 : q2.pitch) - q2.np) * k; m.rotation.y = yaw + q2.now; m.rotation.x = q2.np; m.position.add(v.set(0, 0, Math.exp(-q2.t * 14) * 0.12).applyAxisAngle(UP, yaw + q2.now)); }
    }
  }
  aimTurret(s, p, from, to) { const o = this.structs.get(s.id); if (!o || !o.aim) return; const d = s.dirToLocal(v.fromArray(to).sub(w.fromArray(from)), new T.Vector3()), L = pieceLocal(p, {}), a = o.aim[p.id] ||= { now: 0, np: 0 }; a.yaw = Math.atan2(-d.x, -d.z) - L.yaw; a.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); a.t = 0; }
  // A destroyed robot comes apart into its own pieces.
  shatter(o, planet) {
    if (!o || !o.rig || this.wreck.length > 70) return; o.updateMatrixWorld(true); const up = planet.upAt(o.position, new T.Vector3());
    for (const p of Object.values(o.rig.p)) { const m = this.solid(p.geometry); p.matrixWorld.decompose(m.position, m.quaternion, m.scale); this.scene.add(m); this.wreck.push({ m, up, planet, t: 0, v: m.position.clone().sub(o.position).addScaledVector(up, -0.6).multiplyScalar(1.6).add(u.randomDirection().multiplyScalar(1.6)).addScaledVector(up, 2.4 + Math.random() * 2), ax: new T.Vector3().randomDirection(), w: 3 + Math.random() * 8 }); }
  }
  wrecks(dt) { const G = {}; this.wreck = this.wreck.filter(b => { b.t += dt; if (b.t > 7) { this.scene.remove(b.m); return false; } b.v.addScaledVector(b.up, -12 * dt); b.m.position.addScaledVector(b.v, dt); const c = b.planet.groundAt(b.m.position, G).clear - 0.1; if (b.t > 5.5) { b.m.position.addScaledVector(b.up, -dt * 0.35); return true; } if (c < 0) { b.m.position.addScaledVector(b.up, -c); const n = b.v.dot(b.up); if (n < 0) b.v.addScaledVector(b.up, -n * 1.35); b.v.multiplyScalar(0.62); b.w *= 0.5; } if (b.w > 0.05) b.m.quaternion.premultiply(q.setFromAxisAngle(b.ax, b.w * dt)); return true; }); }
  // A blow that connects: the tool checks for an instant and the view jolts.
  hit(k = 0.22) { this.stop = 0.055; this.jolt(k); }
  jolt(k) { this.trauma = Math.min(1, this.trauma + k); }
  shake(dt) { this.trauma = Math.max(0, this.trauma - dt * 1.9); const k = this.trauma * this.trauma * (this.C.prefs.shake === false ? 0 : 1), t = time.value * 31; if (k > 0.0005) this.cam.quaternion.multiply(q.setFromEuler(EU.set((Math.sin(t) + Math.sin(t * 2.3)) * 0.022 * k, (Math.sin(t * 1.3 + 2) + Math.sin(t * 2.9)) * 0.022 * k, Math.sin(t * 1.7 + 4) * 0.03 * k))); }
  solid(g) { const m = new T.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; return m; }
  link(l, C) {
    const a = C.structs.get(l.a[0]), b = C.structs.get(l.b[0]), pa = a && a.pieces.get(l.a[1]), pb = b && b.pieces.get(l.b[1]); let o = this.links.get(l.id); if (!pa || !pb) return; if (!o) { o = { key: '' }; this.links.set(l.id, o); }
    if (o.m && o.key === `${a.rev},${b.rev},${l.busy}`) { o.m.position.copy(a.pos); o.m.quaternion.copy(a.quat); return; } o.key = `${a.rev},${b.rev},${l.busy}`; if (o.m) { this.scene.remove(o.m); o.m.geometry.dispose(); }
    const top = p => Math.min(1.1, (PIECES[p.t].size || [0, 2])[1] * 0.75), A = a.toLocal(a.piecePos(pa, w, top(pa)), new T.Vector3()), B = a.toLocal(b.piecePos(pb, w, top(pb)), new T.Vector3()), mid = A.clone().lerp(B, 0.5), sag = l.k === 'power' || l.k === 'signal'; mid.y -= sag ? 0.35 : 0;
    const r = { power: 0.022, signal: 0.016, pipe: 0.09, belt: 0.16 }[l.k], g = new Geo(); g.add(new T.TubeGeometry(new T.QuadraticBezierCurve3(A, mid, B), sag ? 12 : 2, r, 7), l.busy ? '#a5803f' : LINKS[l.k].color); o.m = this.solid(g.done()); o.m.position.copy(a.pos); o.m.quaternion.copy(a.quat); this.scene.add(o.m);
  }
  unlink(id) { const o = this.links.get(id); if (o && o.m) this.scene.remove(o.m); this.links.delete(id); }
  killStruct(id) { this.dirty = true; const o = this.structs.get(id); if (o) this.scene.remove(o.g); this.structs.delete(id); }
  mob(map, id, make) { let o = map.get(id); if (!o) { o = make(); this.scene.add(o); map.set(id, o); } o.seen = time.value; return o; }
  sweep(map) { for (const [id, o] of map) if (o.seen !== time.value) { this.scene.remove(o); map.delete(id); } }

  // ---------- Effects ----------
  // A felled tree tips over away from whoever cut it.
  fell(it, planet, from) {
    const geo = this.geos[`tree:${it.type}:${shapeOf(it)}`] ||= natural('tree', it.type, false, shapeOf(it)); const m = new T.InstancedMesh(geo, this.leafMat, 1); m.castShadow = true; m.frustumCulled = false; const up = planet.upAt(it.pos, new T.Vector3()), away = it.pos.clone().sub(from); away.addScaledVector(up, -away.dot(up)).normalize();
    this.falling.push({ m, it, up, axis: new T.Vector3().crossVectors(up, away).normalize(), away, q0: planet.orient(it).clone(), a: 0.03, v: 0.12, t: 0 }); this.scene.add(m);
  }
  fallTrees(dt) {
    this.falling = this.falling.filter(f => { f.t += dt; if (f.a < 1.5) { f.v += Math.sin(f.a) * 2.6 * dt; f.a += f.v * dt; if (f.a >= 1.5) { f.a = 1.5; f.t = 0; for (let i = 2; i < 7; i++) this.burst(w.copy(f.it.pos).addScaledVector(f.away, i * f.it.scale).addScaledVector(f.up, 0.4), 6, i > 3 ? '#5f7d3a' : '#a08a68', 2.4, 0.1, f.up); if (this.onThud) this.onThud(f.it.pos); } }
      const sink = f.a >= 1.5 ? Math.max(0, f.t - 1.6) * 0.9 : 0; f.m.setMatrixAt(0, m4.compose(v.copy(f.it.pos).addScaledVector(f.up, -sink), q.setFromAxisAngle(f.axis, f.a).multiply(f.q0), w.setScalar(f.it.scale))); f.m.instanceMatrix.needsUpdate = true; if (sink > 1.8) { this.scene.remove(f.m); f.m.dispose(); return false; } return true; });
  }
  burst(pos, n, color, speed = 3, size = 0.06, up = null) { for (let i = 0; i < n && this.bits.length < 300; i++) this.bits.push({ p: new T.Vector3().fromArray(pos.toArray ? pos.toArray() : pos), v: new T.Vector3().randomDirection().multiplyScalar(speed * (0.4 + Math.random())).addScaledVector(up || u.set(0, 0, 0), speed * 0.6), t: 0.4 + Math.random() * 0.5, s: size * (0.5 + Math.random()), c: new T.Color(color), up }); }
  tracer(a, b, color) { const g = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, 0), new T.Vector3().fromArray(b).sub(v.fromArray(a))]); const l = new T.Line(g, new T.LineBasicMaterial({ color, transparent: true })); l.position.fromArray(a); l.t = 0.1; this.scene.add(l); this.tracers.push(l); }
  effects(dt) {
    let i = 0; this.bits = this.bits.filter(b => { b.t -= dt; if (b.up) b.v.addScaledVector(b.up, -9 * dt); b.p.addScaledVector(b.v, dt); return b.t > 0; }); for (const b of this.bits) { this.fxMesh.setMatrixAt(i, m4.compose(b.p, q.identity(), v.setScalar(b.s * Math.min(1, b.t * 4)))); this.fxMesh.setColorAt(i++, b.c); } this.fxMesh.count = i; this.fxMesh.instanceMatrix.needsUpdate = true; if (this.fxMesh.instanceColor) this.fxMesh.instanceColor.needsUpdate = true;
    this.tracers = this.tracers.filter(l => { l.t -= dt; l.material.opacity = l.t * 10; if (l.t <= 0) { this.scene.remove(l); l.geometry.dispose(); l.material.dispose(); } return l.t > 0; });
  }
  // The tool in view: idle sway, walking bob, a swing per tool, recoil, reload, raise and lower.
  hands(item, dt, st) {
    if (this.heldNow !== item) { this.heldNow = item; this.handMesh.geometry.dispose(); this.handMesh.geometry = held(item); this.raise = 0; } this.raise = Math.min(1, this.raise + dt * 3.6); if (this.stop > 0) this.stop -= dt; else this.swing += dt; this.grab += dt; this.kick = Math.max(0, this.kick - dt * 6); this.eat = Math.max(0, (this.eat || 0) - dt * 1.6); this.run = (this.run || 0) + ((st.speed > 5.6 ? 1 : 0) - (this.run || 0)) * Math.min(1, dt * 7); this.fall = (this.fall || 0) + ((st.air ? 1 : 0) - (this.fall || 0)) * Math.min(1, dt * 6);
    const gun = ['boltgun', 'rifle', 'scatter'].includes(item), b = st.walk * 0.5, amp = Math.min(st.speed, 7.5) * 0.0036; this.sway.lerp(st.look, Math.min(1, dt * 9)); const A = SWING[item] || (item ? SWING.hammer : SWING.fist), s = this.swing / A.t; let [rx, ry, rz, x, y, z] = [0, 0, 0, 0, 0, 0];
    if (s < 1) { const g = i => key(s, A.k.map(f => [f[0], f[i]])); rx = g(1); ry = g(2); rz = g(3); x = g(4); y = g(5); z = g(6); if (item === 'cutter') { x += Math.sin(time.value * 90) * 0.004; y += Math.sin(time.value * 77) * 0.004; } }
    if (this.grab < 0.42) { const g = Math.sin(this.grab / 0.42 * Math.PI); z -= g * 0.2; y -= g * 0.06; x -= g * 0.12; rx -= g * 0.5; }
    if (this.eat > 0) { const c = Math.sin(Math.min(1, this.eat * 1.4) * Math.PI * 0.5); x -= c * 0.17; y += c * 0.13 + Math.sin(time.value * 22) * 0.008 * c; z += c * 0.12; rx += c * 0.5; }
    const r = st.reload, up = 1 - (1 - this.raise) ** 3; let tilt = 0; if (r > 0) { tilt = key(r, [[0, 0], [0.14, 1], [0.8, 1], [1, 0]]); y -= key(r, [[0.58, 0], [0.66, -0.022], [0.76, 0]]); }
    if (st.swim) { const q2 = time.value * 2.6; x += Math.sin(q2) * 0.09; z -= Math.max(0, Math.cos(q2)) * 0.12; y -= 0.05; rz += Math.sin(q2) * 0.25; }
    this.hand.visible = !st.hide && !!item; const run = this.run;
    this.hand.position.set((gun ? 0.17 : 0.24) + x + Math.cos(b) * amp * (2 + run * 2) - this.sway.x * 0.03 - run * (gun ? 0.05 : 0.02), -0.25 - (1 - up) * 0.42 + y + tilt * 0.03 - Math.abs(Math.sin(b)) * amp * 2.4 + Math.sin(time.value * 1.6) * 0.003 + this.sway.y * 0.03 + this.fall * 0.025 + (st.dip || 0) * 0.7 - run * 0.03, -0.42 + z + this.kick * 0.075);
    this.hand.rotation.set(rx + (gun ? 0.02 : -0.12) + this.kick * 0.1 + tilt * 0.22 - (1 - up) * 0.7 - run * (gun ? 0.25 : 0.3) + (st.dip || 0) * 1.5, ry + (gun ? 0.03 : 0.22) - this.sway.x * 0.12 + run * (gun ? 0.55 : 0.1), rz + (gun ? 0 : 0.1) + tilt * -0.45 + Math.cos(b) * amp * 3, 'YXZ');
    this.handLamp.intensity = item === 'lamp_hand' ? 32 : 0;
  }
  showGhost(g) { if (!g) { this.ghost.visible = false; return; } const k = `${g.t}|${g.m}`; if (this.ghostKey !== k) { this.ghostKey = k; const b = new Geo(); pieceModel(b, { t: g.t, m: g.m, x: 0, y: 0, z: 0 }); this.ghost.geometry.dispose(); this.ghost.geometry = b.done(); } this.ghost.visible = true; this.ghost.position.copy(g.pos); this.ghost.quaternion.copy(g.quat); this.ghost.material.color.set(g.err ? '#ff6a55' : '#7fe08a'); }

  frame(dt, st) { // st: {planet, up, t, head: under water}
    this.dt = dt; time.value += dt; const p = st.planet, cam = this.cam.position, alt = cam.distanceTo(p.center) - p.R, air = p.index === 0 ? clamp(1 - (alt - 60) / 420, 0, 1) : 0; p.sunDir(st.t, this.skyU.sun.value); const sun = this.skyU.sun.value, up = p.upAt(cam, u.clone()), day = up.dot(sun);
    this.skyU.up.value.copy(up); this.skyU.air.value = air; this.skyU.day.value = day; this.skyMesh.position.copy(cam); const dk = smooth(-0.14, 0.2, day), space = 1 - air; const f = this.scene.fog, under = p.sea && alt < -0.02;
    this.deep = p.depth(cam); const D = this.dark.value.x = daylight(this.deep);
    f.color.setRGB(0.02, 0.03, 0.055).lerp(v2c.setRGB(0.5, 0.63, 0.74), dk).lerp(v2c.setRGB(0.85, 0.42, 0.2), Math.exp(-((day * 5) ** 2)) * 0.45); f.density = air * 0.0042; if (p.index === 1) { f.color.setRGB(0, 0, 0); f.density = 0; } if (under) { f.color.setRGB(0.008, 0.075, 0.1).multiplyScalar(0.3 + dk); f.density = 0.055; }
    f.color.multiplyScalar(D); this.skyMesh.visible = !under; this.r.setClearColor(f.color); this.seaU.fogc.value.copy(f.color); this.seaU.fogd.value = f.density; this.seaU.sky.value.copy(f.color).multiplyScalar(0.8);
    const lit = alt > 500 ? 1 : p.index === 0 && air > 0 ? smooth(-0.06, 0.16, day) : day > -0.05 ? 1 : 0; this.sun.intensity = Math.max(lit * 3.1, 0) + (1 - lit) * 0.0; this.sun.color.setRGB(1, 0.62 + 0.33 * smooth(0, 0.35, day), 0.35 + 0.52 * smooth(0, 0.4, day)); this.hemi.position.copy(up); this.hemi.intensity = 1.15 * (1 - dk) + 0.32 + dk * (0.85 * air + 0.12) + space * 0.12; this.hemi.color.setRGB(0.45, 0.58, 0.85).lerp(v2c.setRGB(0.74, 0.84, 0.95), dk);
    { const A = this.dark.value; A.y = Math.max(A.z, this.hemi.intensity); this.sun.intensity *= D; this.hemi.intensity = A.z + (A.y - A.z) * D; this.hemi.color.lerp(v2c.setRGB(0.72, 0.68, 0.62), 1 - D); }
    this.glint.gUp.value.copy(up).transformDirection(this.cam.matrixWorldInverse); this.glint.gSky.value.copy(this.hemi.color).lerp(v2c.setScalar(0.62), 0.65).multiplyScalar(this.hemi.intensity * 0.55 + this.sun.intensity * 0.09); this.glint.gLand.value.copy(this.hemi.groundColor).multiplyScalar(this.hemi.intensity * 0.3 + this.sun.intensity * 0.04);
    v.copy(cam); const snap = 2; v.set(Math.round(v.x / snap) * snap, Math.round(v.y / snap) * snap, Math.round(v.z / snap) * snap); this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(sun, 130); this.sun.visible = this.sun.intensity > 0.01;
    this.terrain(cam, dt); if (alt < 500) this.caverns(p, cam); this.flora(cam, p); this.effects(dt); this.fallTrees(dt); this.wrecks(dt);
    const lamps = [], dim = 1 - 0.85 * D * Math.max(0, Math.min(1, (this.skyU.day.value + 0.1) / 0.35)); for (const o of this.structs.values()) if (o.lit) for (const [lp, k, c] of o.lit) { v.copy(lp).applyQuaternion(o.g.quaternion).add(o.g.position); lamps.push([v.distanceToSquared(cam), v.clone(), k, c]); } lamps.sort((a, b) => a[0] - b[0]); this.lights.forEach((l, i) => { const x = lamps[i]; l.intensity = x && x[0] < 3600 ? x[2] * dim * (0.93 + Math.sin(time.value * 11 + i) * 0.07) : 0; if (x) { l.position.copy(x[1]); l.color.set(x[3]); } }); halo.opacity = 0.1 + 0.6 * dim; softHalo.opacity = 0.08 + 0.4 * dim; fireHalo.opacity = lampHalo.opacity = 0.08 + 0.42 * dim;
    this.r.render(this.scene, this.cam);
  }
}
// First-person swings. Each key: time 0-1, turn x y z, shift x y z. The blow lands near 0.4.
const SWING = {
  hammer: { t: 0.42, k: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0.5, 0.05, -0.1, 0.02, 0.05, 0.05], [0.42, -1.15, 0.1, 0.12, -0.08, 0.0, -0.13], [0.55, -0.95, 0.08, 0.1, -0.07, 0.01, -0.1], [1, 0, 0, 0, 0, 0, 0]] },
  hatchet: { t: 0.52, k: [[0, 0, 0, 0, 0, 0, 0], [0.24, 0.45, -0.45, -0.65, 0.12, 0.07, 0.06], [0.38, -0.95, 0.55, 0.75, -0.17, -0.01, -0.15], [0.52, -0.85, 0.5, 0.7, -0.16, -0.02, -0.12], [1, 0, 0, 0, 0, 0, 0]] },
  pickaxe: { t: 0.58, k: [[0, 0, 0, 0, 0, 0, 0], [0.24, 0.85, 0, -0.12, -0.05, 0.13, 0.09], [0.36, -1.3, 0.05, 0.05, -0.14, -0.03, -0.17], [0.52, -1.2, 0.05, 0.05, -0.14, -0.05, -0.14], [1, 0, 0, 0, 0, 0, 0]] },
  shovel: { t: 0.72, k: [[0, 0, 0, 0, 0, 0, 0], [0.2, -0.75, 0.1, 0, -0.06, 0.12, 0.08], [0.38, -1.3, 0.12, 0, -0.14, 0.0, -0.3], [0.5, -1.36, 0.12, 0, -0.14, -0.03, -0.3], [0.68, -0.85, 0.05, 0.1, -0.1, 0.08, -0.16], [0.8, -0.75, -0.35, -0.4, -0.02, 0.1, -0.12], [1, 0, 0, 0, 0, 0, 0]] },
  cutter: { t: 0.5, k: [[0, 0, 0, 0, 0, 0, 0], [0.3, -0.12, 0.12, 0.1, -0.12, 0.03, -0.2], [0.75, -0.16, 0.16, 0.12, -0.13, 0.0, -0.22], [1, 0, 0, 0, 0, 0, 0]] },
  fist: { t: 0.36, k: [[0, 0, 0, 0, 0, 0, 0], [0.22, 0.15, -0.1, 0, 0.03, -0.01, 0.1], [0.45, -0.25, 0.3, 0.25, -0.16, 0.07, -0.28], [1, 0, 0, 0, 0, 0, 0]] },
};
const EU = new T.Euler(), v2c = new T.Color(), CT = [0, 0, 0];
// Ground colour from climate, height and steepness (linear RGB).
function tint(p, d, h, flat, cl, o) {
  const mix = (r, g, b, k) => { o[0] += (r - o[0]) * k; o[1] += (g - o[1]) * k; o[2] += (b - o[2]) * k; };
  if (p.index === 1) { const k = p.n2.at(d.x * p.R / 60, d.y * p.R / 60, d.z * p.R / 60); o[0] = 0.2; o[1] = 0.115; o[2] = 0.08; mix(0.27, 0.19, 0.14, smooth(-0.3, 0.4, k)); const st = smooth(0.95, 0.78, flat); mix(0.1, 0.075, 0.07, st); o[3] = 1; o[4] = 0; o[5] = Math.max(st, smooth(0.1, 0.5, k) * 0.55); o[6] = 0; return; }
  p.climate(d, h, cl); const k = p.n2.at(d.x * p.R / 34, d.y * p.R / 34, d.z * p.R / 34); o[0] = 0.085; o[1] = 0.125; o[2] = 0.036; mix(0.15, 0.155, 0.05, smooth(-0.2, 0.5, k)); mix(0.055, 0.08, 0.028, cl.woods * 0.55); mix(0.27, 0.215, 0.11, cl.dry * 0.8); mix(0.13, 0.09, 0.055, smooth(0.93, 0.84, flat) * 0.85); mix(0.16, 0.15, 0.14, smooth(0.86, 0.72, flat)); mix(0.72, 0.76, 0.8, cl.cold * smooth(0.68, 0.84, flat)); mix(0.42, 0.34, 0.21, cl.beach * (1 - cl.cold * 0.7)); if (h < 0) mix(0.12, 0.13, 0.09, smooth(0, -9, h));
  o[3] = Math.max(cl.beach * (1 - cl.cold * 0.7), smooth(0.25, 0.8, cl.dry) * 0.9); o[4] = cl.cold * smooth(0.68, 0.84, flat); o[5] = smooth(0.87, 0.74, flat); o[6] = Math.min(1, smooth(0.94, 0.85, flat) * 0.8 + cl.woods * 0.32); // sand, snow, rock, bare soil
}
// Dug ground: bare damp soil, darker further down.
function freshSoil(o, s) { const k = smooth(0.02, 0.22, s), d = 1 - 0.35 * smooth(0.4, 2.6, s); o[0] = (o[0] + (0.13 - o[0]) * k) * d; o[1] = (o[1] + (0.09 - o[1]) * k) * d; o[2] = (o[2] + (0.055 - o[2]) * k) * d; o[4] *= 1 - k; o[5] *= 1 - k * 0.9; o[6] = Math.max(o[6], k * (1 - o[3])); }
// Rocket exhaust: a white-hot core inside orange, fading to nothing at the end.
function jet() {
  const p = [], c = [], n = 16, rows = 9; for (const [r0, len, a, b] of [[0.5, 3.4, '#ff7a24', '#a02a08'], [0.36, 2.5, '#ffb45e', '#ff5a14'], [0.2, 1.5, '#fff3d8', '#ffb45e']]) { const A = new T.Color(a), B = new T.Color(b), at = (j, i) => { const t = j / rows, r = r0 * (1 + t * 0.5 - t * t * 1.3), q = i / n * 6.2832; return [Math.cos(q) * r, -t * len, Math.sin(q) * r]; }, co = j => { const t = j / rows, k = (1 - t) ** 1.7 * 0.55; return [(A.r + (B.r - A.r) * t) * k, (A.g + (B.g - A.g) * t) * k, (A.b + (B.b - A.b) * t) * k]; }; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { p.push(...at(j + x, i + y)); c.push(...co(j + x)); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}
export { makeRig, animate, detail, itemModel, held, Geo, pieceModel, CROPS };
