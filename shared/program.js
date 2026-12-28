// The block language. One set of blocks for bots, cars, boats, rockets and machines.
// A program is a list of {b: block name, a: [values], body: [...], other: [...]}.

export const GATHERABLE = { wood: 'wood', stone: 'stone', fiber: 'plant fiber', scrap: 'loose scrap', food: 'food', ore: 'ore & crystal', wreck: 'wreckage' };
export const SENSORS = {
  time: 'hour of day', health: 'health %', carrying: 'items carried', owner: 'metres to owner', enemy: 'metres to nearest robot',
  speed: 'speed', altitude: 'height above ground', fuel: 'fuel %', power: 'battery %', stored: 'items in storage', signal: 'signal in (0 or 1)', timer: 'seconds running',
};
export const PLACES = { owner: 'owner', home: 'starting spot', storage: 'nearest storage', other: 'other planet' };
const OPS = { '<': '<', '>': '>', '=': '=' };
const ON = { on: 'on', off: 'off' };
const DIRS = { forward: 'forward', back: 'backward' };
const TURN = { left: 'left', right: 'right' };

// for: which things may use it. Words in {} are inputs, in order.
const all = ['bot', 'car', 'boat', 'rocket', 'base'];
export const BLOCKS = {
  wait: { c: 'control', t: 'wait {0} seconds', a: [{ n: [0.1, 600, 2] }], for: all },
  repeat: { c: 'control', t: 'repeat {0} times', a: [{ n: [1, 999, 5] }], body: 1, for: all },
  forever: { c: 'control', t: 'repeat forever', a: [], body: 1, for: all },
  if: { c: 'control', t: 'if {0} {1} {2}', a: [{ o: SENSORS, d: 'time' }, { o: OPS, d: '>' }, { n: [-999, 9999, 20] }], body: 1, for: all },
  ifelse: { c: 'control', t: 'if {0} {1} {2}', a: [{ o: SENSORS, d: 'time' }, { o: OPS, d: '>' }, { n: [-999, 9999, 20] }], body: 1, other: 1, for: all },
  until: { c: 'control', t: 'wait until {0} {1} {2}', a: [{ o: SENSORS, d: 'time' }, { o: OPS, d: '<' }, { n: [-999, 9999, 10] }], for: all },
  stop: { c: 'control', t: 'stop program', a: [], for: all },

  gather: { c: 'jobs', t: 'gather {0} until carrying {1}', a: [{ o: GATHERABLE, d: 'wood' }, { n: [1, 200, 40] }], for: ['bot'] },
  priority: { c: 'jobs', t: 'gather for {3} s: first {0}, then {1}, then {2}', a: [{ o: GATHERABLE, d: 'scrap' }, { o: GATHERABLE, d: 'wood' }, { o: GATHERABLE, d: 'stone' }, { n: [5, 600, 60] }], for: ['bot'] },
  deposit: { c: 'jobs', t: 'put items in nearest storage', a: [], for: ['bot'] },
  bring: { c: 'jobs', t: 'bring items to owner', a: [], for: ['bot'] },
  follow: { c: 'jobs', t: 'follow owner for {0} s', a: [{ n: [1, 600, 20] }], for: ['bot'] },
  guard: { c: 'jobs', t: 'guard this spot for {0} s', a: [{ n: [1, 600, 30] }], for: ['bot'] },

  drive: { c: 'motion', t: 'drive {0} at {1} % for {2} s', a: [{ o: DIRS, d: 'forward' }, { n: [1, 100, 60] }, { n: [0.1, 600, 3] }], for: ['car', 'boat'] },
  turn: { c: 'motion', t: 'turn {0} for {1} s', a: [{ o: TURN, d: 'left' }, { n: [0.1, 60, 1] }], for: ['car', 'boat', 'rocket'] },
  brake: { c: 'motion', t: 'brake for {0} s', a: [{ n: [0.1, 60, 1] }], for: ['car', 'boat'] },
  goto: { c: 'motion', t: 'drive to {0}', a: [{ o: { owner: 'owner', home: 'starting spot', storage: 'nearest storage' }, d: 'home' }], for: ['car', 'boat'] },
  climb: { c: 'motion', t: 'fly to height {0} m', a: [{ n: [5, 1000, 60] }], for: ['rocket'] },
  fly: { c: 'motion', t: 'fly {0} for {1} s', a: [{ o: DIRS, d: 'forward' }, { n: [0.1, 120, 4] }], for: ['rocket'] },
  travel: { c: 'motion', t: 'travel to the other planet', a: [], for: ['rocket'] },
  land: { c: 'motion', t: 'land', a: [], for: ['rocket'] },

  output: { c: 'machine', t: 'turn signal out {0}', a: [{ o: ON, d: 'on' }], for: ['car', 'boat', 'rocket', 'base'] },
  doors: { c: 'machine', t: 'turn all doors {0}', a: [{ o: { on: 'open', off: 'closed' }, d: 'off' }], for: ['car', 'boat', 'rocket', 'base'] },
  lamps: { c: 'machine', t: 'turn all lamps {0}', a: [{ o: ON, d: 'on' }], for: ['car', 'boat', 'rocket', 'base'] },
};
export const BLOCK_CATS = { control: ['Control', '#c98a2b'], jobs: ['Jobs', '#4c8f5a'], motion: ['Motion', '#3f7fae'], machine: ['Machines', '#8a63a8'] };
export const MAX_BLOCKS = 120;

export function makeBlock(b) {
  const d = BLOCKS[b], o = { b, a: d.a.map(x => x.n ? x.n[2] : x.d) };
  if (d.body) o.body = []; if (d.other) o.other = [];
  return o;
}

// Rebuild a program from untrusted input, keeping only valid blocks and values.
export function cleanProgram(list, kind, budget = { n: MAX_BLOCKS }, depth = 0) {
  if (!Array.isArray(list) || depth > 8) return [];
  const out = [];
  for (const x of list) {
    if (!x || typeof x !== 'object' || !Object.hasOwn(BLOCKS, x.b) || budget.n-- <= 0) continue;
    const d = BLOCKS[x.b]; if (!d.for.includes(kind)) continue;
    const o = { b: x.b, a: d.a.map((q, i) => {
      const v = Array.isArray(x.a) ? x.a[i] : undefined;
      if (q.n) { const f = Number(v); return Number.isFinite(f) ? Math.min(q.n[1], Math.max(q.n[0], f)) : q.n[2]; }
      return typeof v === 'string' && Object.hasOwn(q.o, v) ? v : q.d;
    }) };
    if (d.body) o.body = cleanProgram(x.body, kind, budget, depth + 1);
    if (d.other) o.other = cleanProgram(x.other, kind, budget, depth + 1);
    out.push(o);
  }
  return out;
}

export const newRun = () => ({ path: [], t: 0, time: 0, done: false });
const listAt = (prog, path, depth) => {
  let l = prog;
  for (let i = 0; i < depth; i++) { const f = path[i], x = l && l[f.i]; l = x && (f.br ? x.other : x.body); }
  return l || [];
};
export function test(ctx, a) {
  const v = Number(ctx.sense(a[0])) || 0, n = a[2];
  return a[1] === '<' ? v < n : a[1] === '>' ? v > n : Math.abs(v - n) < 0.5;
}

// Advance a program. ctx.sense(name) reads a sensor. ctx.act(name, args, elapsed, dt) does one
// step of an action and returns true once that action is finished. Returns the running block.
export function runProgram(prog, run, ctx, dt) {
  if (run.done || !prog.length) return null;
  run.time += dt;
  if (!run.path.length) run.path = [{ i: 0 }];
  for (let guard = 0; guard < 60; guard++) {
    const depth = run.path.length - 1, fr = run.path[depth], list = listAt(prog, run.path, depth);
    if (fr.i >= list.length) { // end of this list
      if (depth === 0) { run.done = true; return null; }
      run.path.pop(); const pf = run.path[depth - 1], owner = listAt(prog, run.path, depth - 1)[pf.i];
      if (owner && owner.b === 'forever') { pf.loops = (pf.loops || 0) + 1; if (!list.length) return owner; run.path.push({ i: 0 }); continue; }
      if (owner && owner.b === 'repeat') { pf.loops = (pf.loops || 0) + 1; if (pf.loops < owner.a[0]) { run.path.push({ i: 0 }); continue; } }
      pf.i++; pf.loops = 0; pf.br = 0; run.t = 0; continue;
    }
    const x = list[fr.i];
    switch (x.b) {
      case 'stop': run.done = true; return null;
      case 'repeat': case 'forever': fr.loops = 0; fr.br = 0; run.path.push({ i: 0 }); run.t = 0; continue;
      case 'if': if (test(ctx, x.a)) { fr.br = 0; run.path.push({ i: 0 }); } else fr.i++; run.t = 0; continue;
      case 'ifelse': fr.br = test(ctx, x.a) ? 0 : 1; run.path.push({ i: 0 }); run.t = 0; continue;
      case 'until': if (test(ctx, x.a)) { fr.i++; run.t = 0; continue; } return x;
      case 'wait': run.t += dt; if (run.t < x.a[0]) return x; fr.i++; run.t = 0; dt = 0; continue;
      default: {
        const fin = ctx.act(x.b, x.a, run.t, dt); run.t += dt;
        if (!fin) return x;
        fr.i++; run.t = 0; dt = 0; continue;
      }
    }
  }
  return null; // spent this turn's budget; carries on next time
}
