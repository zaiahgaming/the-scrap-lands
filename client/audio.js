// All sound is made on the fly: no audio files.
const near = (P, p) => { if (!p) return 1; const d = Math.hypot(P.pos.x - p[0], P.pos.y - p[1], P.pos.z - p[2]); return Math.max(0, 1 - d / 70) ** 2; };
export class Sound {
  constructor(C) { this.C = C; this.vol = 0.6; }
  volume(v) { this.vol = v; if (this.out) this.out.gain.value = v; }
  wake() {
    if (this.x) { this.x.resume(); return; } const X = this.x = new (window.AudioContext || window.webkitAudioContext)(); this.out = X.createGain(); this.out.gain.value = this.vol; this.out.connect(X.destination); const b = this.nz = X.createBuffer(1, X.sampleRate * 2, X.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = f => { const s = X.createBufferSource(), l = X.createBiquadFilter(), g = X.createGain(); s.buffer = b; s.loop = true; l.type = 'lowpass'; l.frequency.value = f; g.gain.value = 0; s.connect(l).connect(g).connect(this.out); s.start(); return { l, g }; }; this.wind = loop(380); this.sea = loop(700); this.eng = loop(160);
  }
  tone(f, t, type = 'sine', g = 0.2, f2 = f) { const X = this.x, o = X.createOscillator(), a = X.createGain(), n = X.currentTime; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(0.0006, n + t); o.connect(a).connect(this.out); o.start(); o.stop(n + t); }
  hiss(f, t, g = 0.3, q = 1, type = 'bandpass') { const X = this.x, s = X.createBufferSource(), l = X.createBiquadFilter(), a = X.createGain(), n = X.currentTime; s.buffer = this.nz; l.type = type; l.frequency.value = f; l.Q.value = q; a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(0.0006, n + t); s.connect(l).connect(a).connect(this.out); s.start(n, Math.random()); s.stop(n + t); }
  play(k, pos) {
    if (!this.x) return; const g = this.P ? near(this.P, pos) : 1; if (g < 0.01) return; const r = 0.92 + Math.random() * 0.16;
    switch (k) {
      case 'step': this.hiss(420 * r, 0.09, 0.09); break; case 'whoosh': this.hiss(900 * r, 0.16, 0.08, 0.7); break; case 'chop': this.hiss(700 * r, 0.12, 0.5 * g); this.tone(150 * r, 0.12, 'triangle', 0.3 * g, 80); break;
      case 'clang': this.tone(820 * r, 0.22, 'triangle', 0.13 * g, 760); this.tone(1370 * r, 0.14, 'sine', 0.08 * g); this.hiss(2400, 0.05, 0.25 * g); break; case 'build': for (const i of [0, 0.13]) setTimeout(() => { this.hiss(1100 * r, 0.06, 0.4 * g); this.tone(240 * r, 0.08, 'square', 0.06 * g, 130); }, i * 1000); break;
      case 'gun': this.hiss(1300 * r, 0.22, 0.75 * g, 0.4, 'lowpass'); this.tone(170, 0.14, 'sawtooth', 0.25 * g, 45); break; case 'zap': this.tone(900 * r, 0.14, 'sawtooth', 0.07 * g, 220); break; case 'boom': this.hiss(320, 0.8, 1 * g, 0.3, 'lowpass'); this.tone(90, 0.6, 'sine', 0.5 * g, 28); break;
      case 'pick': this.tone(520 * r, 0.07, 'triangle', 0.09, 700); break; case 'good': [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.3, 'triangle', 0.13), i * 110)); break; case 'no': this.tone(170, 0.12, 'square', 0.04, 140); break; case 'hurt': this.tone(130, 0.2, 'sawtooth', 0.18, 70); break; case 'hit': this.tone(1250, 0.05, 'square', 0.05); break;
      case 'thud': this.hiss(260, 0.6, 0.9 * g, 0.4, 'lowpass'); this.tone(75, 0.35, 'sine', 0.4 * g, 35); break; case 'alarm': for (const i of [0, 0.35]) setTimeout(() => this.tone(430, 0.28, 'square', 0.06, 390), i * 1000); break; case 'door': this.hiss(500, 0.35, 0.25 * g, 2); break; case 'click': this.hiss(2600, 0.03, 0.35 * g); break; case 'eat': for (const i of [0, 0.15, 0.3]) setTimeout(() => this.hiss(1500, 0.06, 0.16), i * 1000); break;
    }
  }
  frame(dt, P, C, G) { this.P = P; if (!this.x) return; const n = this.x.currentTime, air = P.planet.index === 0 && G.alt < 260; this.wind.g.gain.setTargetAtTime(air ? 0.035 + Math.min(0.12, Math.max(0, G.alt) * 0.001) : 0, n, 0.5); this.sea.g.gain.setTargetAtTime(air ? Math.max(0, 1 - Math.abs(G.ground) / 5) * (0.05 + 0.03 * Math.sin(n * 0.7)) : 0, n, 0.4); const s = P.seat && P.seat.s, e = s ? s.kind === 'rocket' ? (s.burn || 0) * 0.9 : Math.min(0.35, 0.05 + s.vel.length() * 0.014) : 0; this.eng.g.gain.setTargetAtTime(e, n, 0.1); this.eng.l.frequency.setTargetAtTime(s ? 90 + s.vel.length() * (s.kind === 'rocket' ? 1 : 12) : 100, n, 0.1); }
}
