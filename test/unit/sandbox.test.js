import test from 'node:test'; import assert from 'node:assert/strict';
import { World } from '../../shared/world.js'; import { unsupported } from '../../shared/structure.js'; import { TECH } from '../../shared/data.js'; import save from '../../worlds/sandbox.js';

const load = o => { const W = new World({ save: structuredClone(save), ...o }); W.onError = e => { throw e; }; return W; }, count = W => [...W.structs.values()].reduce((n, s) => n + s.pieces.size, 0);
const inside = (W, name) => { const o = {}; for (const s of W.structs.values()) if (s.name === name) for (const p of s.pieces.values()) for (const i of p.inv || []) if (i) o[i.i] = (o[i.i] || 0) + i.n; return o; };

test('the Sandbox is an empire on both planets that stands up', () => {
  const W = load(); assert.equal(W.settings.name, 'Sandbox'); assert.equal(W.settings.raids, false); assert.equal(W.tech.have.length, Object.keys(TECH).length); assert.ok(count(W) > 14000);
  for (const p of [0, 1]) assert.ok([...W.structs.values()].filter(s => s.planet === p).length > 15, `planet ${p}`); for (const s of W.structs.values()) assert.equal(unsupported(s).length, 0, `${s.name} would fall down`);
});
test('the Sandbox runs itself: goods are made, turrets have power, the ferry flies and nothing breaks', () => {
  const W = load(), n = count(W), a = inside(W, 'The Works'), ferry = [...W.structs.values()].find(s => s.name === 'Imperial Ferry'), seen = new Set(); for (let i = 0; i < 6000; i++) { W.tick(0.1); if (i % 100 === 0 && ferry.vel.length() < 0.3) seen.add(ferry.planet); } const b = inside(W, 'The Works');
  for (const k of ['circuit', 'round', 'panel', 'gear', 'spring', 'alloy']) assert.ok((b[k] || 0) > (a[k] || 0), `makes ${k}`); assert.deepEqual([...seen].sort(), [0, 1], 'the ferry lands on both planets'); assert.equal(count(W), n, 'no piece was lost');
  for (const s of W.structs.values()) for (const p of s.pieces.values()) if (p.t === 'turret' && s.kind === 'base') { assert.ok(p.st.w, `${s.name} turret has power`); assert.ok(p.inv.some(i => i && i.i === 'round'), 'and rounds'); }
  for (const s of W.structs.values()) if (s.kind === 'boat') assert.ok(s.wet > 0, `${s.name} is afloat`);
  const colony = [...W.structs.values()].find(s => s.name === 'Colony'); assert.ok(Object.values(colony.air).every(x => x > 0.95), 'the colony holds its air');
});
test('the Sandbox takes players, and saves and loads again', () => {
  const W = load({ multi: true }), got = []; for (let i = 0; i < 4; i++) assert.ok(!W.join(m => got.push(m), { key: `k${i}`, name: `P${i}` }).err); for (let i = 0; i < 20; i++) W.tick(0.1); assert.equal(W.online().length, 4); const V = new World({ save: JSON.parse(JSON.stringify(W.save())) }); assert.equal(count(V), count(W)); assert.equal(V.links.size, W.links.size);
});
test('a furnace keeps its coal to burn, but gives up coal it made from wood', () => {
  const W = new World({ settings: { seed: 'coal', size: 'small' } }), at = W.planets[0].pointOn(W.start, 1).toArray(), pc = (id, t, x, inv) => ({ id, t, p: [x, 0, 0], r: 0, hp: 100, on: 'f:0,0,0', inv: [...inv, ...Array(6 - inv.length).fill(null)] });
  const s = W.addStruct({ planet: 0, kind: 'base', pos: at, quat: [0, 0, 0, 1], pieces: [{ id: 901, t: 'foundation', x: 0, y: 0, z: 0, r: 0, hp: 100, m: 0 }, pc(902, 'furnace', -0.6, [{ i: 'coal', n: 5 }]), { ...pc(903, 'storage', 0.6, []), inv: Array(20).fill(null) }], tree: null, owner: null, by: 'x' });
  W.links.set(904, { id: 904, k: 'belt', a: [s.id, 902], b: [s.id, 903] }); W.linkRev++; const out = () => s.pieces.get(903).inv.reduce((n, i) => n + (i && i.i === 'coal' ? i.n : 0), 0); for (let i = 0; i < 100; i++) W.tick(0.1); assert.equal(out(), 0); s.pieces.get(902).inv[1] = { i: 'wood', n: 10 }; for (let i = 0; i < 200; i++) W.tick(0.1); assert.ok(out() > 0);
});
