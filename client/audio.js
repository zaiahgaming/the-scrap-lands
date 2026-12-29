// All sound is made on the fly: no audio files. Sounds come from where they happen, and dull with distance.
import * as T from 'three';
import { S, H } from '../shared/data.js';
import { daylight } from '../shared/caves.js';
const v = new T.Vector3(), r = new T.Vector3(), L = new T.Vector3(), rand = (a, b) => a + Math.random() * (b - a);
// What each machine sounds like while it runs.
const HUM = { campfire: 'fire', furnace: 'fire', generator: 'motor', drill: 'motor', recycler: 'motor', pump: 'hum', crafter: 'hum', battery: null, oxygen: 'hum', techstation: 'hum', turret: 'hum', booster: 'hum', windmill: 'blade', sprinkler: 'spray' };
// How loud each sound is next to the others.
const LEVEL = { whoosh: 9, pick: 7, build: 1.7, good: 1.9, no: 2.2, alarm: 2.4, door: 1.9, hurt: 4, hit: 6, thud: 3.2, brute: 1.7, claw: 6, servo: 5, eat: 3.4, drink: 2.4, boom: 2.6, click: 4, stone: 4.5, chop: 4.2, clang: 4.2, drip: 13 }, STEP = { grass: 13, sand: 10, stone: 9, snow: 5, metal: 5, wood: 3, water: 5 };
const REACH = { fire: 14, motor: 34, hum: 11, blade: 24, spray: 12, drone: 42 };
export class Sound {
  constructor(C) { this.C = C; this.vol = 0.6; this.scan = 0; this.bus = 0; this.made = 0; }
  volume(x) { this.vol = x; if (this.out) this.out.gain.value = x; }
  wake() {
    if (this.x) { this.x.resume(); return; } const X = this.x = new (window.AudioContext || window.webkitAudioContext)();
    this.out = X.createGain(); this.out.gain.value = this.vol; const lim = X.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = 0.003; lim.release.value = 0.2; const soft = X.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1); cv[i] = Math.tanh(x * 1.5) / Math.tanh(1.5) * 0.92; } soft.curve = cv; this.out.connect(lim).connect(soft).connect(X.destination); // never harsh, however much is going on
    const noise = (n, f) => { const b = X.createBuffer(1, X.sampleRate * n, X.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / X.sampleRate, i); return b; };
    this.nz = noise(2, () => Math.random() * 2 - 1); let fl = 0; this.fireBuf = noise(4, () => { if (Math.random() < 0.00035) fl = rand(-1, 1); fl *= 0.985; return fl * (Math.random() * 1.4) + (Math.random() * 2 - 1) * 0.05; });
    // Echo off the land: a short, dark tail.
    { const n = X.sampleRate * 1.6, b = X.createBuffer(2, n, X.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += ((Math.random() * 2 - 1) * (1 - t) ** 3.2 - y) * (0.5 - t * 0.38); d[i] = y; } } this.room = X.createConvolver(); this.room.buffer = b; const g = X.createGain(); g.gain.value = 0.5; this.room.connect(g).connect(this.out); }
    const loop = (f, buf = this.nz, type = 'lowpass', q = 0.7) => { const s = X.createBufferSource(), l = X.createBiquadFilter(), g = X.createGain(), p = X.createStereoPanner(); s.buffer = buf; s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; s.connect(l).connect(g).connect(p).connect(this.out); s.start(0, Math.random()); return { l, g, p }; };
    const drone = (freqs, type, f, trem = 0, rate = 1) => { const g = X.createGain(), l = X.createBiquadFilter(), p = X.createStereoPanner(), m = X.createGain(); l.type = 'lowpass'; l.frequency.value = f; g.gain.value = 0; for (const k of freqs) { const o = X.createOscillator(); o.type = type; o.frequency.value = k; o.connect(m); o.start(); } m.gain.value = 1 / freqs.length; if (trem) { const o = X.createOscillator(), a = X.createGain(); o.frequency.value = rate; o.type = 'triangle'; a.gain.value = trem / freqs.length; o.connect(a).connect(m.gain); o.start(); } m.connect(l).connect(g).connect(p).connect(this.out); return { l, g, p }; };
    this.wind = loop(380); this.leaves = loop(2600, this.nz, 'bandpass', 0.5); this.sea = loop(700); this.eng = loop(160); this.under = loop(210);
    this.loops = { fire: loop(1900, this.fireBuf), motor: drone([46, 46.7, 92.5, 139], 'sawtooth', 420, 0.6, 23), hum: drone([60, 120.4, 180], 'sine', 500, 0.12, 5), blade: loop(420, this.nz, 'bandpass', 1.4), spray: loop(4200, this.nz, 'bandpass', 0.8), drone: drone([172, 176, 345, 519], 'sawtooth', 1500, 0.25, 31) }; this.want = {};
  }
  // Loudness, left or right, and how muffled, for something at a place.
  spot(pos, far = 70) {
    const P = this.P; if (!pos || !P) return { g: 1, pan: 0, cut: 18000 }; v.set(pos[0] ?? pos.x, pos[1] ?? pos.y, pos[2] ?? pos.z).sub(P.pos); const d = v.length(); r.copy(P.fwd); if (P.seat) r.applyQuaternion(P.seat.s.quat); r.cross(P.up).normalize();
    return { g: Math.max(0, 1 - d / far) ** 2, pan: d < 0.6 ? 0 : Math.max(-1, Math.min(1, v.dot(r) / d)) * 0.8 * Math.min(1, d / 3), cut: 18000 * Math.exp(-d / 24) + 600 };
  }
  chain(p, wet = 0) { const X = this.x, l = X.createBiquadFilter(), s = X.createStereoPanner(), g = X.createGain(); l.type = 'lowpass'; l.frequency.value = p.cut; s.pan.value = p.pan; g.gain.value = p.g; l.connect(g).connect(s).connect(this.out); if (wet) { const w = X.createGain(); w.gain.value = wet; s.connect(w).connect(this.room); } return l; }
  tone(f, t, type = 'sine', g = 0.2, f2 = f, at = 0) { const X = this.x, o = X.createOscillator(), a = X.createGain(), n = X.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); a.gain.setValueAtTime(0.0001, n); a.gain.exponentialRampToValueAtTime(g, n + 0.002); a.gain.exponentialRampToValueAtTime(0.0004, n + t); o.connect(a).connect(this.to); o.start(n); o.stop(n + t); }
  hiss(f, t, g = 0.3, q = 1, type = 'bandpass', at = 0, f2 = f) { const X = this.x, s = X.createBufferSource(), l = X.createBiquadFilter(), a = X.createGain(), n = X.currentTime + at; s.buffer = this.nz; l.type = type; l.frequency.setValueAtTime(f, n); if (f2 !== f) l.frequency.exponentialRampToValueAtTime(f2, n + t); l.Q.value = q; a.gain.setValueAtTime(0.0001, n); a.gain.exponentialRampToValueAtTime(g, n + 0.0015); a.gain.exponentialRampToValueAtTime(0.0004, n + t); s.connect(l).connect(a).connect(this.to); s.start(n, Math.random() * 1.5, t + 0.02); }
  // Struck metal rings at several pitches that do not line up.
  ring(f, t, g) { for (const [k, a, b] of [[1, 1, 1], [2.76, 0.6, 0.7], [5.4, 0.35, 0.45], [8.93, 0.2, 0.25]]) this.tone(f * k * rand(0.99, 1.01), t * b, 'sine', g * a, f * k * 0.995); }
  play(k, pos, how) {
    if (!this.x) return; const loud = k === 'gun' || k === 'boom', p = this.spot(pos, loud ? 190 : 70); if (p.g < 0.004) return; this.made++; p.g *= k === 'step' ? STEP[how] || STEP.grass : LEVEL[k] || 3.4; this.to = this.chain(p, loud ? 0.8 : ['clang', 'chop', 'thud', 'build', 'brute'].includes(k) ? 0.22 : 0.06 + (this.cave || 0) * 0.5); const q = rand(0.92, 1.08);
    switch (k) {
      case 'step': this.step(how || 'grass', q); break;
      case 'whoosh': this.hiss(500 * q, 0.2, 0.16, 1.2, 'bandpass', 0, 1500); break;
      case 'chop': this.hiss(1800 * q, 0.035, 0.6); this.hiss(520 * q, 0.1, 0.55, 1.5); this.tone(165 * q, 0.14, 'triangle', 0.4, 85); this.hiss(3200, 0.12, 0.06, 1, 'highpass', 0.05); break;
      case 'stone': this.hiss(2900 * q, 0.03, 0.5); this.tone(1900 * q, 0.05, 'triangle', 0.12, 1500); this.hiss(700 * q, 0.09, 0.4, 1.5); for (let i = 0; i < 4; i++) this.hiss(rand(1500, 3500), 0.025, 0.07, 3, 'bandpass', rand(0.08, 0.3)); break;
      case 'clang': this.ring(430 * q, 0.5, 0.11); this.hiss(3000, 0.03, 0.35); this.hiss(700, 0.06, 0.3); break;
      case 'build': for (const i of [0, 0.15, 0.31]) { this.hiss(1500 * q, 0.03, 0.4, 1, 'bandpass', i); this.tone((230 + i * 90) * q, 0.09, 'triangle', 0.24, 130, i); this.tone(2100 * q, 0.05, 'sine', 0.04, 2050, i); } break;
      case 'gun': { const B = { boltgun: [0.5, 1400, 0.12, 210], rifle: [0.95, 2000, 0.26, 150], scatter: [1.1, 1100, 0.36, 105] }[how] || [0.8, 1700, 0.22, 150]; this.hiss(5200, 0.012, 0.7 * B[0], 0.5, 'highpass'); this.hiss(B[1] * q, B[2], 1 * B[0], 0.4, 'lowpass', 0, 240); this.tone(B[3] * q, 0.11, 'sine', 0.8 * B[0], 42); if (how !== 'boltgun') this.hiss(420, 0.5, 0.16 * B[0], 0.4, 'lowpass', 0.03, 120); else this.ring(900 * q, 0.09, 0.05); this.hiss(3800, 0.02, 0.09, 4, 'bandpass', 0.1); this.hiss(3000, 0.02, 0.08, 4, 'bandpass', 0.15); break; }
      case 'zap': this.tone(1500 * q, 0.13, 'sawtooth', 0.12, 190); this.tone(760 * q, 0.1, 'square', 0.05, 120); this.hiss(4200, 0.06, 0.14, 1, 'highpass'); break;
      case 'boom': this.hiss(1800, 0.05, 1, 0.4, 'lowpass'); this.hiss(520, 1.3, 1, 0.3, 'lowpass', 0, 60); this.tone(95 * q, 0.8, 'sine', 0.95, 24); for (let i = 0; i < 9; i++) this.hiss(rand(900, 3600), 0.05, rand(0.05, 0.16), 3, 'bandpass', rand(0.2, 1)); break;
      case 'crash': this.hiss(1400, 0.09, 0.5); for (let i = 0; i < 6; i++) { this.hiss(rand(500, 1700), 0.07, rand(0.12, 0.35), 1.6, 'bandpass', rand(0, 0.4)); this.tone(rand(110, 260), 0.09, 'triangle', 0.12, 80, rand(0, 0.35)); } break;
      case 'pick': this.hiss(1300 * q, 0.05, 0.16, 0.8); this.tone(480 * q, 0.06, 'triangle', 0.07, 690, 0.02); break;
      case 'good': [523, 659, 784].forEach((f, i) => { this.tone(f, 0.5, 'sine', 0.12, f, i * 0.1); this.tone(f * 2, 0.25, 'sine', 0.03, f * 2, i * 0.1); }); break; case 'no': this.tone(170, 0.09, 'triangle', 0.13, 150); this.tone(140, 0.12, 'triangle', 0.13, 120, 0.1); break;
      case 'hurt': this.tone(150 * q, 0.16, 'sine', 0.5, 58); this.hiss(700, 0.09, 0.35, 0.8, 'lowpass'); break; case 'hit': this.tone(1750, 0.035, 'sine', 0.13, 1500); this.tone(2600, 0.03, 'sine', 0.06, 2400, 0.03); break;
      case 'thud': this.hiss(340, 0.5, 0.9, 0.4, 'lowpass', 0, 80); this.tone(72, 0.4, 'sine', 0.7, 30); for (let i = 0; i < 6; i++) this.hiss(rand(1200, 3000), 0.06, 0.1, 1, 'bandpass', rand(0.02, 0.5)); break;
      case 'alarm': for (let i = 0; i < 3; i++) { this.tone(392, 0.32, 'triangle', 0.16, 466, i * 0.42); this.tone(196, 0.32, 'sawtooth', 0.03, 233, i * 0.42); } break;
      case 'door': this.hiss(260, 0.42, 0.4, 2, 'bandpass', 0, 420); this.tone(120, 0.3, 'triangle', 0.05, 160, 0.05); this.hiss(1500, 0.04, 0.4, 1, 'bandpass', 0.42); this.tone(180, 0.08, 'triangle', 0.24, 100, 0.42); break;
      case 'click': this.hiss(3400, 0.012, 0.45, 2); this.tone(1200, 0.02, 'square', 0.04, 700); break; case 'reload': this.hiss(2600, 0.03, 0.3, 2); this.ring(1300, 0.05, 0.03); this.hiss(1900, 0.04, 0.35, 2, 'bandpass', 0.35); this.hiss(3100, 0.03, 0.4, 2, 'bandpass', 0.55); this.ring(1000, 0.07, 0.04); break;
      case 'eat': for (const i of [0, 0.17, 0.33]) this.hiss(rand(1100, 1900), 0.06, 0.2, 1.2, 'bandpass', i, 700); break; case 'drink': for (const i of [0, 0.2, 0.4]) this.tone(300, 0.1, 'sine', 0.16, 540, i); break;
      case 'servo': this.tone(rand(210, 250), 0.12, 'sawtooth', 0.025, rand(300, 380)); this.hiss(520 * q, 0.05, 0.3); this.tone(210, 0.05, 'triangle', 0.12, 120); break;
      case 'brute': this.tone(rand(120, 140), 0.2, 'sawtooth', 0.05, 190); this.hiss(300, 0.16, 0.85, 0.5, 'lowpass', 0.04); this.tone(66, 0.18, 'sine', 0.75, 36, 0.04); this.hiss(1900, 0.04, 0.12, 2, 'bandpass', 0.05); break;
      case 'claw': this.hiss(rand(2400, 3600), 0.014, 0.16, 3); this.hiss(rand(1800, 3000), 0.014, 0.12, 3, 'bandpass', 0.045); break;
      case 'growl': this.tone(95 * q, 0.38, 'sawtooth', 0.2, 210); this.hiss(900, 0.3, 0.1, 3, 'bandpass', 0, 2100); break;
      case 'drip': { const f = rand(900, 1700); this.tone(f, 0.05, 'sine', 0.05, f * 1.6); this.hiss(f * 2, 0.02, 0.02, 2); break; }
      case 'splash': this.hiss(1100, 0.32, 0.5, 0.6, 'bandpass', 0, 420); for (let i = 0; i < 5; i++) this.tone(rand(500, 1100), 0.05, 'sine', 0.05, rand(900, 1500), rand(0.1, 0.45)); break;
    }
  }
  step(on, q) {
    switch (on) {
      case 'wood': this.tone(145 * q, 0.08, 'triangle', 0.24, 85); this.hiss(850 * q, 0.045, 0.16, 1.4); if (Math.random() < 0.1) this.tone(rand(330, 420), 0.13, 'sawtooth', 0.012, 480, 0.03); break;
      case 'metal': this.ring(300 * q, 0.16, 0.028); this.hiss(1300 * q, 0.04, 0.16, 1.5); this.tone(115, 0.07, 'triangle', 0.14, 70); break;
      case 'sand': this.hiss(1700 * q, 0.13, 0.075, 0.6); this.hiss(420, 0.09, 0.1, 0.6); break; case 'snow': for (const i of [0, 0.035, 0.07]) this.hiss(rand(2200, 3200), 0.04, 0.075, 1.2, 'bandpass', i); this.hiss(500, 0.09, 0.09); break;
      case 'stone': this.hiss(2100 * q, 0.028, 0.15, 1.3); this.hiss(520 * q, 0.06, 0.15); for (let i = 0; i < 2; i++) this.hiss(rand(2500, 4200), 0.018, 0.035, 3, 'bandpass', rand(0.03, 0.1)); break;
      case 'water': this.hiss(900 * q, 0.2, 0.17, 0.7, 'bandpass', 0, 420); this.tone(rand(500, 800), 0.06, 'sine', 0.035, 1100, 0.05); break;
      default: this.hiss(420 * q, 0.09, 0.13); this.hiss(3000 * q, 0.1, 0.03, 0.6, 'bandpass', 0.015);
    }
  }
  frame(dt, P, C, G) {
    this.P = P; if (!this.x) return; const cave = this.cave = 1 - daylight(P.planet.depth(P.pos)), open = 1 - cave;
    if (cave > 0.5 && Math.random() < dt * 0.45) this.play('drip'); const n = this.x.currentTime, air = P.planet.index === 0 && G.alt < 260, to = (o, g, t = 0.4) => o.g.gain.setTargetAtTime(g, n, t), wet = P.planet.index === 0 && G.alt < -0.2, gust = 0.75 + 0.5 * Math.sin(n * 0.21) * Math.sin(n * 0.37 + 1) + 0.18 * Math.sin(n * 0.9);
    to(this.wind, air && !wet ? (0.035 + Math.min(0.12, Math.max(0, G.alt) * 0.001)) * gust * 1.25 * (0.12 + 0.88 * open) : 0, 0.5); to(this.under, wet ? 0.35 : 0, 0.15); if ((this.bus -= dt) <= 0) { this.bus = 1; this.woods = Math.min(1, C.trees ? C.trees() / 14 : 0); } to(this.leaves, air && !wet ? this.woods * 0.02 * gust * gust * open : 0, 0.6);
    to(this.sea, air && !wet ? Math.max(0, 1 - Math.abs(G.ground) / 5) * (0.06 + 0.045 * Math.sin(n * 0.7) * Math.sin(n * 0.31)) * open : 0);
    const s = P.seat && P.seat.s, e = s ? s.kind === 'rocket' ? (s.burn || 0) * 0.9 : Math.min(0.35, 0.05 + s.vel.length() * 0.014) : 0; to(this.eng, e, 0.1); this.eng.l.frequency.setTargetAtTime(s ? 90 + s.vel.length() * (s.kind === 'rocket' ? 1 : 12) : 100, n, 0.1);
    if ((this.scan -= dt) <= 0) this.listen(C, n);
  }
  // Which running machines and flying robots are close enough to hear. One voice per kind, set by the nearest.
  listen(C, n) {
    this.scan = 0.12; const best = {}, pos = new T.Vector3(), try_ = (k, p) => { const x = this.spot(p, REACH[k]); if (x.g > 0 && (!best[k] || x.g > best[k].g)) best[k] = x; };
    if ((this.tick_ = (this.tick_ || 0) + 1) % 5 === 1 || !this.run) { this.run = []; for (const s of C.structs.values()) if (s.pos.distanceTo(this.P.pos) < s.radius + 36) for (const p of s.pieces.values()) { const h = HUM[p.t]; if (h && p.st && (p.st.w || p.st.lit)) this.run.push([h, s, p]); } }
    for (const [h, s, p] of this.run) if (s.pieces.has(p.id)) try_(h, s.piecePos(p, pos, p.t === 'windmill' ? 4 : 0.6)); for (const b of C.robots.values()) if (b.k === 'drone' && b.pos) try_('drone', b.pos);
    const G = { fire: 0.5, motor: 0.13, hum: 0.05, blade: 0.16, spray: 0.05, drone: 0.09 }; for (const k in this.loops) { const l = this.loops[k], b = best[k]; l.g.gain.setTargetAtTime(b ? b.g * G[k] * (k === 'blade' ? 0.55 + 0.45 * Math.sin(n * 5.7) : 1) : 0, n, k === 'blade' ? 0.05 : 0.12); if (b) l.p.pan.setTargetAtTime(b.pan, n, 0.08); }
    this.hears = best;
  }
}
// What is under a pair of feet, for footsteps.
export function surface(P, C, G) {
  if (P.planet.index === 0 && G.alt < 0.1 && G.ground < 0.05) return 'water';
  for (const s of P.on ? [P.on] : C.structs.values()) { if (s.pos.distanceTo(P.pos) > s.radius + 2) continue; s.toLocal(P.pos, L); const y = Math.round(L.y / H); if (Math.abs(L.y - y * H) > 0.7) continue; const p = s.slots.get(`f:${Math.round(L.x / S)},${y},${Math.round(L.z / S)}`); if (p) return p.m > 0 || p.t === 'rocketbase' || p.t === 'carbase' ? 'metal' : 'wood'; }
  if (P.planet.index || G.cave || P.planet.caveOf(P.pos)) return 'stone'; if (P.planet.sandy(P.pos)) return 'sand'; const c = P.planet.climate(P.planet.upAt(P.pos, v), G.ground); return c.cold > 0.6 ? 'snow' : c.dry > 0.7 ? 'sand' : 'grass';
}
