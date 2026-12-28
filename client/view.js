// Everything that is drawn: planets, sky, sea, plants, scrap, buildings, robots and effects.
import * as T from 'three';
import { faceToDir, UP } from '../shared/planet.js';
import { mulberry, hashInts, Noise, smooth, clamp } from '../shared/noise.js';
import { pieceLocal } from '../shared/structure.js';
import { PIECES, LINKS, CROPS } from '../shared/data.js';
import { Geo, piece as pieceModel, natural, robot as robotModel, person, held, item as itemModel } from './models.js';

const v = new T.Vector3(), w = new T.Vector3(), u = new T.Vector3(), q = new T.Quaternion(), m4 = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
const N = 24;
export const time = { value: 0 };

function noiseTex(size = 256) { // seamless grain: r fine, g medium, b coarse
  const n = new Noise(7), d = new Uint8Array(size * size * 4), k = Math.PI * 2 / size;
  const at = (x, y, f, o) => { const a = x * k, b = y * k, r = f / 6.283; let s = 0, am = 1, t = 0; for (let i = 0; i < o; i++) { const R = r * 2 ** i; s += am * n.at(Math.cos(a) * R + 9 * i, Math.sin(a) * R + Math.cos(b) * R * 1.3, Math.sin(b) * R * 1.3); t += am; am *= 0.6; } return s / t; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; d[i] = 128 + at(x, y, 40, 3) * 200; d[i + 1] = 128 + at(x + 50, y, 12, 4) * 200; d[i + 2] = 128 + at(x, y + 90, 4, 4) * 200; d[i + 3] = 255; }
  const t = new T.DataTexture(d, size, size); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Cut-out leaf shapes in four tiles: broad leaves, needles, a frond, and plain white for bark.
function leafTex() {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n * 2; const x = cv.getContext('2d'), rnd = mulberry(5), tone = () => { const k = 165 + rnd() * 90 | 0; return `rgb(${k},${k},${k})`; };
  const leaf = (px, py, a, l, w) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = tone(); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -w, l, 0); x.quadraticCurveTo(l * 0.45, w, 0, 0); x.fill(); x.strokeStyle = 'rgba(95,95,95,.55)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * 0.9, 0); x.stroke(); x.restore(); };
  x.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * 0.7 + rnd() * 0.3; x.strokeStyle = '#777'; x.lineWidth = 3; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78); x.stroke(); for (let r = 22; r < 92; r += 17) for (const s of [-1, 1]) leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, a + s * (0.5 + rnd() * 0.6), 30 + rnd() * 8, 13); }
  x.strokeStyle = '#8a8a8a'; x.lineWidth = 5; x.beginPath(); x.moveTo(384, 0); x.lineTo(384, 248); x.stroke(); for (let y = 2; y < 248; y += 3) { const l = 118 * Math.min(1, 0.45 + y / 90) * Math.min(1, (262 - y) / 120); for (const s of [-1, 1]) { x.strokeStyle = tone(); x.lineWidth = 3.4; x.beginPath(); x.moveTo(384, y); x.lineTo(384 + s * l * (0.82 + rnd() * 0.18), Math.min(253, y + l * 0.42)); x.stroke(); } }
  x.strokeStyle = '#a5a5a5'; x.lineWidth = 6; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 506); x.stroke(); for (let y = 268; y < 500; y += 9) { const l = 120 * Math.min(1, 0.35 + (y - 256) / 80) * Math.min(1, (530 - y) / 110); for (const s of [-1, 1]) leaf(128, y, Math.PI / 2 - s * 1.0, l, 7); }
  x.fillStyle = '#fff'; x.fillRect(256, 256, 256, 256); const px = x.getImageData(0, 0, n * 2, n * 2).data; for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 40) px[i] = px[i + 1] = px[i + 2] = 200;
  const t = new T.DataTexture(new Uint8Array(px.buffer), n * 2, n * 2); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export class View {
  constructor(canvas, C) {
    this.C = C; const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(75, 1, 0.12, 30000); this.scene.fog = new T.FogExp2('#a8bccb', 0.004); this.scene.add(this.cam);
    this.sun = new T.DirectionalLight('#fff1dc', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); Object.assign(this.sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 260 }); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    this.hemi = new T.HemisphereLight('#bcd2e6', '#6b5b48', 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.lights = Array.from({ length: 4 }, () => { const l = new T.PointLight('#ffc988', 0, 17, 1.6); this.scene.add(l); return l; }); this.handLamp = new T.SpotLight('#fff0cc', 0, 45, 0.55, 0.5, 1.1); this.cam.add(this.handLamp, this.handLamp.target); this.handLamp.target.position.set(0, -0.1, -5);
    this.grain = noiseTex(); this.mats(); this.sky();
    this.structs = new Map(); this.bots = new Map(); this.people = new Map(); this.drops = new Map(); this.links = new Map(); this.geos = {}; this.pools = new Map(); this.grass = new Map(); this.bits = []; this.tracers = []; this.falling = [];
    this.floraAt = new T.Vector3(1e9, 0, 0); this.near = []; this.dirty = true; this.resize(); addEventListener('resize', () => this.resize());
    this.fxMesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ fog: true }), 300); this.fxMesh.frustumCulled = false; this.fxMesh.count = 0; this.fxMesh.setColorAt(0, new T.Color()); this.scene.add(this.fxMesh);
    this.hand = new T.Group(); this.cam.add(this.hand); this.handMesh = new T.Mesh(new T.BufferGeometry(), this.mat); this.handMesh.frustumCulled = false; this.hand.add(this.handMesh); this.heldNow = undefined; this.swing = 9; this.kick = 0; this.sway = new T.Vector2();
    this.ghost = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#7fe08a', transparent: true, opacity: 0.42, depthWrite: false })); this.ghost.visible = false; this.scene.add(this.ghost);
  }
  setPlanets(planets) { this.planets = planets; this.trees = planets.map(p => { const t = { p, roots: [0, 1, 2, 3, 4, 5].map(f => ({ f, x: 0, y: 0, d: 0 })), group: new T.Group() }; this.scene.add(t.group); return t; }); this.makeSea(planets[0]); this.queue = []; }
  quality(k) { this.q = k; this.r.setPixelRatio(Math.min(devicePixelRatio, k === 'low' ? 0.7 : k === 'high' ? 2 : 1.25)); this.sun.castShadow = k !== 'low'; this.far = k === 'low' ? 90 : k === 'high' ? 190 : 140; this.dirty = true; this.resize(); }
  resize() { this.r.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }

  // Adds triplanar grain and bump to a material, so flat colour reads as rough, worn surface.
  grit(mat, ground) {
    mat.onBeforeCompile = s => {
      if (mat.userData.wind) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;');
      s.uniforms.grain = { value: this.grain }; s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ground ? 'attribute vec3 tp;' : ''} uniform float time; varying vec3 vT; varying vec3 vTn;`).replace('#include <begin_vertex>', `#include <begin_vertex>\n vT = ${ground ? 'tp' : 'position * 2.2'}; vTn = normal;
        ${mat.userData.wind ? 'float wv = max(0.0, position.y - 1.0); vec4 ip = instanceMatrix[3]; transformed.xz += vec2(sin(time * 1.3 + ip.x), cos(time * 1.1 + ip.z)) * wv * 0.012 + sin(time * 3.7 + position.zx * 2.0) * wv * 0.004;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n uniform sampler2D grain; varying vec3 vT; varying vec3 vTn;
        vec3 tri(float s) { vec3 b = pow(abs(normalize(vTn)), vec3(4.0)); b /= b.x + b.y + b.z; vec3 p = vT * s; return texture2D(grain, p.yz).rgb * b.x + texture2D(grain, p.xz).rgb * b.y + texture2D(grain, p.xy).rgb * b.z; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 g1 = tri(0.25), g2 = tri(${ground ? '0.03125' : '0.0625'}); float gr = (g1.r - 0.5) * ${ground ? '0.75' : '0.4'} + (g1.g - 0.5) * 0.55 + (g2.b - 0.5) * ${ground ? '0.8' : '0.35'}; diffuseColor.rgb *= clamp(1.0 + gr, 0.35, 1.7);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n { float hh = (g1.r * 0.6 + g1.g) * ${ground ? '0.06' : '0.014'}; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); vec3 gd = sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2); vec3 nn = normalize(abs(det) * normal - gd); float fade = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition)); normal = normalize(mix(normal, nn, fade)); }`);
    };
    mat.customProgramCacheKey = () => `${ground}|${!!mat.userData.wind}`; return mat;
  }
  mats() {
    this.mat = this.grit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12 }));
    this.leafMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, map: leafTex(), alphaTest: 0.36 }); this.leafMat.userData.wind = true; this.grit(this.leafMat);
    this.ground = this.grit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), true);
    this.glass = new T.MeshStandardMaterial({ color: '#a9d3df', transparent: true, opacity: 0.28, roughness: 0.08, metalness: 0.4, side: T.DoubleSide, depthWrite: false });
    this.grassMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: T.DoubleSide }); this.grassMat.onBeforeCompile = s => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += sin(time * 1.8 + instanceMatrix[3].x + instanceMatrix[3].z) * position.y * position.y * 0.35;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;'); };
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
          float fg = 1.0 - exp(-fogd * fogd * ds * ds); c = mix(c, fogc, fg); gl_FragColor = vec4(c, mix(.78 + f * .2, 1.0, fg));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.sea.position.copy(p.center); this.sea.renderOrder = 2; this.scene.add(this.sea);
  }

  // ---------- Ground: finer patches near the camera ----------
  chunk(t, n) {
    const p = t.p, s = 2 / 2 ** n.d, x0 = -1 + n.x * s, y0 = -1 + n.y * s, W = N + 3, P = new Float64Array(W * W * 3), hs = new Float32Array(W * W), d = new T.Vector3();
    const c = faceToDir(n.f, x0 + s / 2, y0 + s / 2, new T.Vector3()); const org = p.pointOn(c, 0);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { faceToDir(n.f, x0 + (i - 1) / N * s, y0 + (j - 1) / N * s, d); const h = p.hDir(d), k = j * W + i, r = p.R + h; hs[k] = h; P[k * 3] = d.x * r + p.center.x; P[k * 3 + 1] = d.y * r + p.center.y; P[k * 3 + 2] = d.z * r + p.center.z; }
    const cnt = (N + 1) ** 2 + (N + 1) * 4, pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), col = new Float32Array(cnt * 3), tp = new Float32Array(cnt * 3), idx = [], cl = {}, C = [0, 0, 0];
    const bx = Math.floor(org.x / 64) * 64, by = Math.floor(org.y / 64) * 64, bz = Math.floor(org.z / 64) * 64, size = p.R * 1.57 * s / 2; let o = 0; const A = new T.Vector3(), B = new T.Vector3();
    const put = (i, j, drop) => {
      const k = (j + 1) * W + i + 1, g = a => P[k * 3 + a]; const ex = (a, b2) => v.set(P[a * 3] - P[b2 * 3], P[a * 3 + 1] - P[b2 * 3 + 1], P[a * 3 + 2] - P[b2 * 3 + 2]);
      A.copy(ex(k + 1, k - 1)); B.copy(ex(k + W, k - W)); u.crossVectors(A, B).normalize(); d.set(g(0) - p.center.x, g(1) - p.center.y, g(2) - p.center.z).normalize(); if (u.dot(d) < 0) u.negate();
      pos[o * 3] = g(0) - org.x - d.x * drop; pos[o * 3 + 1] = g(1) - org.y - d.y * drop; pos[o * 3 + 2] = g(2) - org.z - d.z * drop; nor[o * 3] = u.x; nor[o * 3 + 1] = u.y; nor[o * 3 + 2] = u.z;
      tp[o * 3] = g(0) - bx; tp[o * 3 + 1] = g(1) - by; tp[o * 3 + 2] = g(2) - bz; tint(p, d, hs[k], u.dot(d), cl, C); col[o * 3] = C[0]; col[o * 3 + 1] = C[1]; col[o * 3 + 2] = C[2]; return o++;
    };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) put(i, j, 0);
    const M = N + 1; let flip = null; const tri = (a, b, c2) => { if (flip === null) { A.fromArray(pos, a * 3); B.fromArray(pos, b * 3).sub(A); v.fromArray(pos, c2 * 3).sub(A); flip = B.cross(v).dot(c) < 0; } flip ? idx.push(a, c2, b) : idx.push(a, b, c2); };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * M + i; tri(a, a + 1, a + M); tri(a + 1, a + M + 1, a + M); }
    const drop = Math.max(0.6, size * 0.03); const edge = f => { const s0 = o; for (let i = 0; i <= N; i++) put(...f(i), drop); for (let i = 0; i < N; i++) { const [a, b] = f(i), [e, g2] = f(i + 1), k = b * M + a, l = g2 * M + e; idx.push(k, l, s0 + i, l, s0 + i + 1, s0 + i, k, s0 + i, l, l, s0 + i, s0 + i + 1); } };
    edge(i => [i, 0]); edge(i => [i, N]); edge(i => [0, i]); edge(i => [N, i]);
    const g = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['tp', tp]]) g.setAttribute(k, new T.BufferAttribute(a, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const mesh = new T.Mesh(g, this.ground); mesh.position.copy(org); mesh.receiveShadow = true; mesh.visible = false; t.group.add(mesh); n.mesh = mesh; n.org = org; n.size = size;
  }
  terrain(cam) {
    let left = 5; this.building = false;
    for (const t of this.trees) {
      const p = t.p, far = cam.distanceTo(p.center) - p.R; let maxD = 0; while (p.R * 1.57 / 2 ** maxD > 26) maxD++; if (far > 1200) maxD = 2;
      const seen = [];
      const vis = n => {
        if (!n.mesh) { if (left-- <= 0 && n.d > 0) { this.building = true; return false; } this.chunk(t, n); } n.used = time.value;
        const d = n.org.distanceTo(cam); let split = n.d < maxD && d < n.size * 1.75;
        if (split) { n.kids ||= [0, 1, 2, 3].map(k => ({ f: n.f, d: n.d + 1, x: n.x * 2 + (k & 1), y: n.y * 2 + (k >> 1) })); let ok = true; for (const k of n.kids) if (!k.mesh) { if (left-- > 0) this.chunk(t, k); else { ok = false; this.building = true; } } if (ok) { for (const k of n.kids) vis(k); return true; } }
        else if (n.kids && n.kids.every(k => !k.used || time.value - k.used > 12)) { const kill = k => { if (k.kids) k.kids.forEach(kill); if (k.mesh) { t.group.remove(k.mesh); k.mesh.geometry.dispose(); } }; n.kids.forEach(kill); n.kids = null; }
        seen.push(n.mesh); return true;
      };
      for (const c of t.group.children) c.visible = false; for (const n of t.roots) vis(n); for (const m of seen) m.visible = true;
    }
  }

  // ---------- Things lying about ----------
  pool(key, geo, mat, n) { let p = this.pools.get(key); if (!p || p.instanceMatrix.count < n) { if (p) { this.scene.remove(p); p.dispose(); } p = new T.InstancedMesh(geo, mat, Math.max(32, Math.ceil(n * 1.5))); p.castShadow = p.receiveShadow = true; p.frustumCulled = false; this.scene.add(p); this.pools.set(key, p); } return p; }
  flora(pos, planet) {
    if (!this.dirty && this.floraAt.distanceToSquared(pos) < 64) return; this.dirty = false; this.floraAt.copy(pos); this.near = []; const by = new Map();
    for (const p of this.pools.values()) p.count = 0; if (planet.groundAt(pos).clear > 260) return;
    planet.eachNear(pos, this.far, it => { if (this.C.gone.has(it.id)) return; const d = it.pos.distanceTo(pos), big = ['tree', 'wreck', 'rock', 'ore'].includes(it.kind); if (d > (big ? this.far : 65)) return; if (d < 22) this.near.push(it); const k = `${it.kind}:${it.type}`; let l = by.get(k); if (!l) by.set(k, l = []); l.push(it); });
    for (const [k, l] of by) { const [kind, type] = k.split(':'); this.geos[k] ||= natural(kind, kind === 'rock' ? +type : type); const p = this.pool(k, this.geos[k], kind === 'tree' || kind === 'bush' || type === 'fern' ? this.leafMat : this.mat, l.length); l.forEach((it, i) => { it.q_ ||= planet.orient(it); p.setMatrixAt(i, m4.compose(it.pos, it.q_, v.setScalar(it.scale))); }); p.count = l.length; p.instanceMatrix.needsUpdate = true; }
    if (planet.index === 0 && this.q !== 'low') this.turf(pos, planet);
  }
  turf(pos, planet) {
    if (!this.blade) { const P = [], n = 5; for (let i = 0; i < n; i++) { const a = i * 1.26, x = Math.cos(a) * 0.09, z = Math.sin(a) * 0.09, c = Math.cos(a + 1) * 0.022, s = Math.sin(a + 1) * 0.022, h = 0.24 + (i % 3) * 0.08; P.push(x - c, 0, z - s, x + c, 0, z + s, x * 2.3, h, z * 2.3); } this.blade = new T.BufferGeometry(); this.blade.setAttribute('position', new T.Float32BufferAttribute(P, 3)); this.blade.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); }
    const list = [], d = new T.Vector3(), cl = {}, c = new T.Color(), cells = planet.cellsNear(pos, this.q === 'high' ? 42 : 30);
    for (const [f, i, j] of cells) { const k = `${f},${i},${j}`; let g = this.grass.get(k); if (!g) { g = []; const rnd = mulberry(hashInts(planet.seed, f * 7 + 1, i, j)), n = planet.cellsPerEdge; for (let a = 0; a < 230; a++) { faceToDir(f, (i + rnd()) / n * 2 - 1, (j + rnd()) / n * 2 - 1, d); const h = planet.hDir(d), r = rnd(), r2 = rnd(); if (h < 2.6 || h > 42) continue; planet.climate(d, h, cl); if (r < cl.dry * 0.75 + cl.cold) continue; q.setFromUnitVectors(UP, d).multiply(new T.Quaternion().setFromAxisAngle(UP, r2 * 6.3)); tint(planet, d, h, 1, cl, CT); g.push([new T.Matrix4().compose(planet.pointOn(d, -0.02, new T.Vector3()), q, v.setScalar(0.7 + r2 * 0.9)), CT[0] * 1.35, CT[1] * 1.45, CT[2] * 1.2]); } this.grass.set(k, g); } for (const x of g) list.push(x); }
    if (this.grass.size > 400) this.grass.clear(); const p = this.pool('turf', this.blade, this.grassMat, list.length); p.castShadow = false; list.forEach((x, i) => { p.setMatrixAt(i, x[0]); p.setColorAt(i, c.setRGB(x[1], x[2], x[3])); }); p.count = list.length; p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true;
  }

  // ---------- Buildings and vehicles ----------
  struct(s) {
    let o = this.structs.get(s.id); if (!o) { o = { g: new T.Group(), rev: -1, wheels: [] }; this.scene.add(o.g); this.structs.set(s.id, o); }
    if (o.rev !== s.rev || o.vis !== s.vis) {
      o.rev = s.rev; o.vis = s.vis; for (const c of [...o.g.children]) { o.g.remove(c); if (c.geometry && !c.userData.keep) c.geometry.dispose(); } o.wheels = []; o.lit = []; o.fire = []; const g = new Geo(), gl = new Geo(), L = {};
      for (const p of s.pieces.values()) { pieceLocal(p, L); m4.compose(L.pos, q.setFromAxisAngle(UP, L.yaw), one); if (p.t === 'wheel') { const wg = new Geo(); pieceModel(wg, p); const m = this.solid(wg.done()); m.position.copy(L.pos); o.g.add(m); o.wheels.push([m, p]); continue; } g.m.copy(m4); pieceModel(g, p); if (p.t === 'window') { gl.m.copy(m4); gl.box(1.7, 1.3, 0.03, '#ffffff', 0, 1.55, 0); } if (p.st && (p.st.lit || (p.st.w && (p.t === 'campfire' || p.t === 'furnace')))) o.lit.push([L.pos.clone().add(v.set(0, p.t === 'lamp' ? 1.35 : 0.7, 0)), p.t === 'lamp' ? 26 : 16]); if (PIECES[p.t].slot === 'under') o.fire.push(L.pos.clone()); }
      if (g.p.length) o.g.add(this.solid(g.done())); if (gl.p.length) { const m = new T.Mesh(gl.done(), this.glass); m.renderOrder = 3; o.g.add(m); }
      o.flames = o.fire.map(p => { const m = new T.Mesh(new T.ConeGeometry(0.42, 2.4, 10, 1, true).rotateX(Math.PI).translate(0, -1.2, 0), new T.MeshBasicMaterial({ color: '#ffb45e', transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false })); m.position.copy(p).y -= 1; o.g.add(m); return m; });
    }
    o.g.position.copy(s.pos); o.g.quaternion.copy(s.quat); if (o.flames) for (const f of o.flames) { const b = s.burn || 0; f.visible = b > 0.02; f.scale.set(1, 0.4 + b * (1 + Math.random() * 0.3), 1); }
    if (o.wheels.length) { const f = s.vel.dot(v.set(0, 0, -1).applyQuaternion(s.quat)); o.roll = (o.roll || 0) - f / 0.45 * this.dt; const ph = s.phys_; for (const [m, p] of o.wheels) { const wh = ph && ph.wheels.find(x => x.id === p.id); m.rotation.set(o.roll * (p.d > 0 ? 1 : -1), 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = (p.d > 0 ? 0 : Math.PI) + (wh && wh.steer || 0); } }
  }
  solid(g) { const m = new T.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; return m; }
  link(l, C) {
    const a = C.structs.get(l.a[0]), b = C.structs.get(l.b[0]), pa = a && a.pieces.get(l.a[1]), pb = b && b.pieces.get(l.b[1]); let o = this.links.get(l.id); if (!pa || !pb) return; if (!o) { o = { key: '' }; this.links.set(l.id, o); }
    if (o.m && o.key === `${a.rev},${b.rev},${l.busy}`) { o.m.position.copy(a.pos); o.m.quaternion.copy(a.quat); return; } o.key = `${a.rev},${b.rev},${l.busy}`; if (o.m) { this.scene.remove(o.m); o.m.geometry.dispose(); }
    const top = p => Math.min(1.1, (PIECES[p.t].size || [0, 2])[1] * 0.75), A = a.toLocal(a.piecePos(pa, w, top(pa)), new T.Vector3()), B = a.toLocal(b.piecePos(pb, w, top(pb)), new T.Vector3()), mid = A.clone().lerp(B, 0.5), sag = l.k === 'power' || l.k === 'signal'; mid.y -= sag ? 0.35 : 0;
    const r = { power: 0.022, signal: 0.016, pipe: 0.09, belt: 0.16 }[l.k], g = new Geo(); g.add(new T.TubeGeometry(new T.QuadraticBezierCurve3(A, mid, B), sag ? 12 : 2, r, 7), l.busy ? '#a5803f' : LINKS[l.k].color); o.m = this.solid(g.done()); o.m.position.copy(a.pos); o.m.quaternion.copy(a.quat); this.scene.add(o.m);
  }
  unlink(id) { const o = this.links.get(id); if (o && o.m) this.scene.remove(o.m); this.links.delete(id); }
  killStruct(id) { const o = this.structs.get(id); if (o) this.scene.remove(o.g); this.structs.delete(id); }
  mob(map, id, make) { let o = map.get(id); if (!o) { o = make(); this.scene.add(o); map.set(id, o); } o.seen = time.value; return o; }
  sweep(map) { for (const [id, o] of map) if (o.seen !== time.value) { this.scene.remove(o); map.delete(id); } }

  // ---------- Effects ----------
  // A felled tree tips over away from whoever cut it.
  fell(it, planet, from) {
    const geo = this.geos[`tree:${it.type}`]; if (!geo) return; const m = new T.InstancedMesh(geo, this.leafMat, 1); m.castShadow = true; m.frustumCulled = false; const up = planet.upAt(it.pos, new T.Vector3()), away = it.pos.clone().sub(from); away.addScaledVector(up, -away.dot(up)).normalize();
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
  // The hands: idle sway, walking bob, tool swing with wind-up and follow-through, recoil, raise.
  hands(item, dt, st) {
    if (this.heldNow !== item) { this.heldNow = item; this.handMesh.geometry.dispose(); this.handMesh.geometry = held(item); this.raise = 0; } this.raise = Math.min(1, (this.raise ?? 1) + dt * 4.5); this.swing += dt; this.kick = Math.max(0, this.kick - dt * 6); this.eat = Math.max(0, (this.eat || 0) - dt * 1.6);
    const gun = ['boltgun', 'rifle', 'scatter'].includes(item), b = st.walk, amp = st.speed * 0.0035; this.sway.lerp(st.look, Math.min(1, dt * 9)); const D = 0.42, s = this.swing / D; let pitch = 0, fwd = 0, side = 0;
    if (s < 1) { const k = s < 0.28 ? -Math.sin(s / 0.28 * 1.57) * 0.55 : s < 0.5 ? -0.55 + smooth(0.28, 0.5, s) * 1.95 : 1.4 * (1 - smooth(0.5, 1, s)); pitch = -k; fwd = Math.max(0, k) * 0.1; side = -Math.max(0, k) * 0.07; }
    const drop = (1 - smooth(0, 1, this.raise)) * 0.4 + (st.reload ? 0.14 : 0); this.hand.visible = !st.hide;
    this.hand.position.set((gun ? 0.17 : 0.24) + side + Math.cos(b * 0.5) * amp * 2 - this.sway.x * 0.03, -0.25 - drop + Math.abs(Math.sin(b * 0.5)) * amp * 2 + Math.sin(time.value * 1.6) * 0.003 + this.sway.y * 0.03 + this.eat * 0.1, -0.42 - fwd + this.kick * 0.07 + this.eat * 0.12);
    this.hand.rotation.set(pitch + (gun ? 0.02 : -0.12) + this.kick * 0.12 + (st.reload ? -0.5 : 0), (gun ? 0.03 : 0.22) - this.sway.x * 0.12, (gun ? 0 : 0.1) + side, 'YXZ'); this.handLamp.intensity = item === 'lamp_hand' ? 60 : 0;
  }
  showGhost(g) { if (!g) { this.ghost.visible = false; return; } const k = `${g.t}|${g.m}`; if (this.ghostKey !== k) { this.ghostKey = k; const b = new Geo(); pieceModel(b, { t: g.t, m: g.m, x: 0, y: 0, z: 0 }); this.ghost.geometry.dispose(); this.ghost.geometry = b.done(); } this.ghost.visible = true; this.ghost.position.copy(g.pos); this.ghost.quaternion.copy(g.quat); this.ghost.material.color.set(g.err ? '#ff6a55' : '#7fe08a'); }

  frame(dt, st) { // st: {planet, up, t, head: under water}
    this.dt = dt; time.value += dt; const p = st.planet, cam = this.cam.position, alt = cam.distanceTo(p.center) - p.R, air = p.index === 0 ? clamp(1 - (alt - 60) / 420, 0, 1) : 0; p.sunDir(st.t, this.skyU.sun.value); const sun = this.skyU.sun.value, up = p.upAt(cam, u.clone()), day = up.dot(sun);
    this.skyU.up.value.copy(up); this.skyU.air.value = air; this.skyU.day.value = day; this.skyMesh.position.copy(cam); const dk = smooth(-0.14, 0.2, day), space = 1 - air; const f = this.scene.fog, under = p.sea && alt < -0.02;
    f.color.setRGB(0.02, 0.03, 0.055).lerp(v2c.setRGB(0.5, 0.63, 0.74), dk).lerp(v2c.setRGB(0.85, 0.42, 0.2), Math.exp(-((day * 5) ** 2)) * 0.45); f.density = air * 0.0042; if (p.index === 1) { f.color.setRGB(0, 0, 0); f.density = 0; } if (under) { f.color.setRGB(0.008, 0.075, 0.1).multiplyScalar(0.3 + dk); f.density = 0.055; }
    this.skyMesh.visible = !under; this.r.setClearColor(f.color); this.seaU.fogc.value.copy(f.color); this.seaU.fogd.value = f.density; this.seaU.sky.value.copy(f.color).multiplyScalar(0.8);
    const lit = alt > 500 ? 1 : p.index === 0 && air > 0 ? smooth(-0.06, 0.16, day) : day > -0.05 ? 1 : 0; this.sun.intensity = Math.max(lit * 3.1, 0) + (1 - lit) * 0.0; this.sun.color.setRGB(1, 0.62 + 0.33 * smooth(0, 0.35, day), 0.35 + 0.52 * smooth(0, 0.4, day)); this.hemi.position.copy(up); this.hemi.intensity = 1.15 * (1 - dk) + 0.32 + dk * (0.85 * air + 0.12) + space * 0.12; this.hemi.color.setRGB(0.45, 0.58, 0.85).lerp(v2c.setRGB(0.74, 0.84, 0.95), dk);
    v.copy(cam); const snap = 2; v.set(Math.round(v.x / snap) * snap, Math.round(v.y / snap) * snap, Math.round(v.z / snap) * snap); this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(sun, 130); this.sun.visible = this.sun.intensity > 0.01;
    this.terrain(cam); this.flora(cam, p); this.effects(dt); this.fallTrees(dt);
    const lamps = []; for (const o of this.structs.values()) if (o.lit) for (const [lp, k] of o.lit) { v.copy(lp).applyQuaternion(o.g.quaternion).add(o.g.position); lamps.push([v.distanceToSquared(cam), v.clone(), k]); } lamps.sort((a, b) => a[0] - b[0]); this.lights.forEach((l, i) => { const x = lamps[i]; l.intensity = x && x[0] < 3600 ? x[2] * (0.93 + Math.sin(time.value * 11 + i) * 0.07) : 0; if (x) l.position.copy(x[1]); });
    this.r.render(this.scene, this.cam);
  }
}
const v2c = new T.Color(), CT = [0, 0, 0];
// Ground colour from climate, height and steepness (linear RGB).
function tint(p, d, h, flat, cl, o) {
  const mix = (r, g, b, k) => { o[0] += (r - o[0]) * k; o[1] += (g - o[1]) * k; o[2] += (b - o[2]) * k; };
  if (p.index === 1) { const k = p.n2.at(d.x * p.R / 60, d.y * p.R / 60, d.z * p.R / 60); o[0] = 0.2; o[1] = 0.115; o[2] = 0.08; mix(0.27, 0.19, 0.14, smooth(-0.3, 0.4, k)); mix(0.1, 0.075, 0.07, smooth(0.93, 0.75, flat)); return; }
  p.climate(d, h, cl); const k = p.n2.at(d.x * p.R / 34, d.y * p.R / 34, d.z * p.R / 34); o[0] = 0.085; o[1] = 0.125; o[2] = 0.036; mix(0.15, 0.155, 0.05, smooth(-0.2, 0.5, k)); mix(0.055, 0.08, 0.028, cl.woods * 0.55); mix(0.27, 0.215, 0.11, cl.dry * 0.8); mix(0.13, 0.09, 0.055, smooth(0.93, 0.84, flat) * 0.85); mix(0.16, 0.15, 0.14, smooth(0.86, 0.72, flat)); mix(0.72, 0.76, 0.8, cl.cold * smooth(0.68, 0.84, flat)); mix(0.42, 0.34, 0.21, cl.beach * (1 - cl.cold * 0.7)); if (h < 0) mix(0.12, 0.13, 0.09, smooth(0, -9, h));
}
export { person, robotModel, itemModel, held, Geo, pieceModel, CROPS };
