// Renders every sound to numbers: each must be audible, must not clip, and must come from the right side.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname, port = 8127, srv = spawn('python3', ['-m', 'http.server', port, '--directory', root], { stdio: 'ignore' });
let bad = 0; const check = (n, ok, x = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n} ${x}`); if (!ok) bad++; };
await new Promise(r => setTimeout(r, 800)); const br = await chromium.launch(), pg = await br.newPage(); pg.on('pageerror', e => check('no page errors', false, e.message));
await pg.route('**/blank.html', r => r.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>' })); await pg.goto(`http://localhost:${port}/blank.html`);
const out = await pg.evaluate(async () => {
  const { Sound, surface } = await import('/client/audio.js'), T = await import('three'), V = (x, y, z) => new T.Vector3(x, y, z), real = window.AudioContext, src = await (await fetch('/client/audio.js')).text();
  const P = { pos: V(0, 0, 0), fwd: V(0, 0, -1), up: V(0, 1, 0), planet: { index: 1 } }, C = { structs: new Map(), robots: new Map() }, G = { alt: 5, ground: 5, clear: 0 };
  const render = async (secs, go) => { let X; window.AudioContext = function () { return X = new OfflineAudioContext(2, 44100 * secs, 44100); }; const s = new Sound(C); s.P = P; s.wake(); s.volume(0.6); go(s); const b = await X.startRendering(); window.AudioContext = real; const m = [0, 1].map(c => { const d = b.getChannelData(c); let p = 0, e = 0; for (const x of d) { p = Math.max(p, Math.abs(x)); e += x * x; } return { p, e }; }); return { peak: Math.max(m[0].p, m[1].p), l: m[0].e, r: m[1].e }; };
  const names = [...new Set([...src.matchAll(/case '(\w+)':/g)].map(m => m[1]))], floor = ['wood', 'metal', 'sand', 'snow', 'stone', 'water', 'grass'], res = {};
  for (const k of names) if (!floor.includes(k) || k === 'stone') res[k] = await render(2.2, s => s.play(k)); for (const k of floor) res[`step on ${k}`] = await render(0.6, s => s.play('step', null, k)); for (const k of ['boltgun', 'rifle', 'scatter']) res[`gun ${k}`] = await render(1.5, s => s.play('gun', null, k));
  const quiet = await render(1, () => {}), right = await render(1, s => s.play('chop', [6, 0, 0])), left = await render(1, s => s.play('chop', [-6, 0, 0])), far = await render(1, s => s.play('chop', [45, 0, 0])), many = await render(2, s => { for (let i = 0; i < 25; i++) s.play('gun', null, 'rifle'); });
  const base = { pos: V(0, 0, 0), radius: 5, planet: 1, pieces: new Map([[1, { id: 1, t: 'generator', st: { w: 1 } }]]), piecePos: (p, o) => o.set(5, 0, 0) }; C.structs.set(1, base); const run = await render(1.5, s => s.frame(0.2, P, C, G)); base.pieces.get(1).st.w = 0; const off = await render(1.5, s => s.frame(0.2, P, C, G)); C.structs.clear(); C.robots.set(1, { k: 'drone', pos: V(-8, 3, 0) }); const drone = await render(1.5, s => s.frame(0.2, P, C, G));
  const planet = { index: 0, sandy: () => false, climate: () => ({ cold: 0, dry: 0 }), upAt: (p, o) => o.set(0, 1, 0) }, on = (m, y) => surface({ pos: V(0.4, y, 0.3), planet }, { structs: new Map([[1, { pos: V(0, 0, 0), radius: 4, toLocal: (p, o) => o.copy(p), slots: new Map([['f:0,0,0', { t: 'foundation', m }]]) }]]) }, { alt: 9, ground: 9, clear: 0.3 });
  return { res, quiet, right, left, far, many, run, off, drone, floors: [on(0, 0), on(1, 0), on(0, 9)] };
});
for (const [k, m] of Object.entries(out.res)) check(k, m.peak > 0.03 && m.peak < 0.95, m.peak.toFixed(3));
check('silent when nothing happens', out.quiet.peak < 1e-4); check('a sound on the right is louder on the right', out.right.r > out.right.l * 3); check('and on the left, the left', out.left.l > out.left.r * 3); check('far things are quieter', out.far.peak < out.right.peak * 0.4, `${out.far.peak.toFixed(3)} against ${out.right.peak.toFixed(3)}`); check('25 guns at once do not clip', out.many.peak < 0.95, out.many.peak.toFixed(2));
check('a running generator can be heard on its side', out.run.peak > 0.01 && out.run.r > out.run.l * 1.5, out.run.peak.toFixed(3)); check('a stopped one cannot', out.off.peak < 1e-3); check('a drone can be heard coming', out.drone.peak > 0.004 && out.drone.l > out.drone.r * 1.5, out.drone.peak.toFixed(3)); check('footsteps know the floor', out.floors.join() === 'wood,metal,grass', out.floors.join());
await br.close(); srv.kill(); process.exit(bad ? 1 : 0);
