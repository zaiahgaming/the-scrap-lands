// The player's side: input, movement, building, driving, and the link to the world.
import * as T from 'three';
import { World } from '../shared/world.js';
import { DAY, makePlanets, gravityAt, UP, girth, hitTrunk, GIANT } from '../shared/planet.js';
import { Structure, pushSphere, rayStructs, slotKey, SIDE, r3, rooms, cellAt } from '../shared/structure.js';
import { checkPlace, checkDig, deckAt, seatFoundation, LIFT } from '../shared/place.js';
import { stepVehicle, phys, rocketPower } from '../shared/vehicle.js';
import { PIECES, ITEMS, S, H, REACH, ROOTS, DIG, BOTS, TIERS, pieceCost, pieceMaxHp, linkOk, LINKS, VERSION } from '../shared/data.js';
import { canPay } from '../shared/inv.js';
import { clamp } from '../shared/noise.js';
import { View, makeRig, animate, detail, itemModel, Geo } from './view.js';
import { UI } from './ui.js';
import { STEPS, ALERTS, controlsHtml } from './tips.js';
import { Sound, surface } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), $ = id => document.getElementById(id);
const v = V(), w = V(), a = V(), b = V(), q = new T.Quaternion(), m4 = new T.Matrix4();
const SLOTS = Array.from({ length: 20 }, (_, i) => `scraplands-save-${i + 1}`), PREFS = 'scraplands-prefs';
// Storage can be missing or refuse, for example inside a locked-down frame.
const stored = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, t) => { try { localStorage.setItem(k, t); return true; } catch { return false; } };
const load = (k, d) => { try { return JSON.parse(stored(k)) || d; } catch { return d; } };

export const C = {
  planets: null, structs: new Map(), links: new Map(), gone: { has: id => goneSet.has(id) }, robots: new Map(), players: new Map(), drops: new Map(), me: { inv: [], hp: 100, food: 80, water: 80 }, id: 0, t: 0, raids: [], tech: { have: [], given: {} }, settings: {}, multi: false,
  prefs: { sens: 1, fov: 75, quality: 'auto', tips: true, volume: 0.6, fps: false, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, invert: false, diag: true, ...load(PREFS, {}) }, build: null, tier: 0, rot: 0, hot: 0, linkKind: 'power', linkFrom: null, debug: false, held: () => C.me.inv[C.hot] && C.me.inv[C.hot].i,
};
const goneSet = new Set(), pend = new Map(); let sendRaw = null, seq = 0, world = null, playing = false, ws = null, ping = 0;
const view = new View($('c'), C), ui = new UI(C, { send, ask, close: closePanel, resume, saveNow, leave, report: reportText }), snd = new Sound(C);
window.__game = { C, view, ui, P: null, get world() { return world; }, send, ask };

view.onThud = pos => snd.play('thud', pos.toArray());
// The player's own body
const P = window.__game.P = { pos: V(), vel: V(), fwd: V(1, 0, 0), up: V(0, 1, 0), pitch: 0, planet: null, ground: false, on: null, seat: null, drive: false, eye: 1.62, bob: 0, swim: false, climb: false, cool: 0, reload: 0, look: new T.Vector2(), thr: 0, third: false };
const keys = new Set(); let mouse = false, aim = null, ghost = null, acc = 0, sendAcc = 0, vehAcc = 0, fps = 60, lastErr = '';
// Errors are kept so a player can hand them over, and mentioned once.
const errs = []; function oops(e) { const s = String(e && e.stack || e && e.message || e).slice(0, 700); lastErr = s.split('\n')[0]; const o = errs.find(x => x.s === s); if (o) { o.n++; return; } errs.push({ s, n: 1, at: Math.round(performance.now() / 1000) }); if (errs.length > 6) errs.shift(); if (playing && errs.length === 1) ui.toast('Something went wrong in the game. If it misbehaves, press Esc and use Report a problem', 'bad'); }
addEventListener('error', e => oops(e.error || e.message)); addEventListener('unhandledrejection', e => oops(e.reason));
$('c').addEventListener('webglcontextlost', () => { saveNow(); oops('The graphics card stopped drawing (context lost)'); });
function reportText() {
  let gpu = 'unknown'; try { const g = view.r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); } catch { /* not told */ }
  return [`${VERSION}, ${C.multi ? 'shared world' : 'solo'}, seed ${C.settings.seed}, ${C.settings.size}, ground ${C.settings.gen}`, `World time ${Math.round(C.t)} s, ${P.planet.name}, at ${r3(P.pos, 10).join(' ')}, holding ${C.held() || 'nothing'}`, `${Math.round(fps)} fps, graphics ${C.prefs.quality}${C.prefs.quality === 'auto' ? ` (${autoQ})` : ''}, ${innerWidth}x${innerHeight} at ${devicePixelRatio}`, `Buildings ${C.structs.size}, robots ${C.robots.size}`, `Graphics card: ${gpu}`, `Browser: ${navigator.userAgent}`, errs.length ? `Errors:\n${errs.map(e => `[${e.at} s, ${e.n} times] ${e.s}`).join('\n')}` : 'No errors seen'].join('\n');
}
// "Automatic" graphics start at medium and drop to low once if the computer cannot keep up.
let autoQ = 'medium', slowT = 0, slowN = 0;
function watchSpeed(real) {
  if (C.prefs.quality !== 'auto' || autoQ === 'low' || ui.open || document.hidden || real > 1 || performance.now() - began < 8000) return; slowT += real; slowN++; if (slowT < 6) return;
  if (slowN / slowT < 28) { autoQ = 'low'; applyPrefs(); ui.toast('Graphics turned down to keep the game smooth. You can change that in Esc'); } slowT = slowN = 0;
}

function send(m) { if (sendRaw) sendRaw(m); }
function ask(m) { return new Promise(r => { const n = ++seq; pend.set(n, r); send({ ...m, n }); }).then(x => { if (x.err && x.err !== 'Too soon') { ui.toast(x.err, 'bad'); snd.play('no'); } return x; }); }

// ---------- Starting ----------
function applyPrefs() { view.cam.fov = C.prefs.fov; view.quality(C.prefs.quality === 'auto' ? autoQ : C.prefs.quality); snd.volume(C.prefs.volume); keep(PREFS, JSON.stringify(C.prefs)); }
C.applyPrefs = applyPrefs;
function startSolo(opts) {
  try { world = new World(opts); } catch (e) { $('err').textContent = `That save could not be opened: ${e.message}`; return; } world.onError = e => { console.error(e); lastErr = String(e.message); };
  const r = world.join(m => receive(JSON.parse(JSON.stringify(m))), { key: 'solo', name: 'You' }); sendRaw = m => world.handle(r.id, JSON.parse(JSON.stringify(m)));
}
// Every world has its own place in the browser's storage, and a new one never takes another's.
let slot = null, warned = false; const pack = () => JSON.stringify({ ...world.save(), at: Date.now() });
function saveNow() { if (!world) return; if (slot && keep(slot, pack())) return true; if (!warned) ui.toast(SLOTS.some(stored) ? 'This browser has no room left for this world. Delete another one from the menu, or closing the page loses it' : 'This browser will not store saves here. Closing the page loses this world', 'bad'); warned = true; return false; }
function leave() { saveNow(); location.reload(); }
function startNet() {
  $('err').textContent = 'Connecting…'; ws = new WebSocket(location.href.replace(/^http/, 'ws').replace(/[#?].*/, '')); ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', pw: $('pw').value, name: $('name').value })); sendRaw = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'refuse') { $('err').textContent = m.err; ws.onclose = null; ws.close(); return; } receive(m); }; ws.onclose = () => { if (playing) { playing = false; unlock(); ui.close(); $('hud').hidden = true; $('menu').hidden = false; $('err').textContent = 'The connection to the host was lost. Reload the page to join again.'; $('go').disabled = true; } else $('err').textContent = 'The host did not answer.'; };
}
const freeSlot = () => SLOTS.find(k => stored(k) === null), say = m => { $('err').textContent = m; };
$('new').onclick = () => { slot = freeSlot(); if (!slot) { say(`There is room for ${SLOTS.length} worlds. Delete one first.`); return; } loading(() => { startSolo({ settings: { name: $('wname').value.trim(), seed: $('seed').value, size: $('size').value, hard: $('hard').checked } }); if (world) keep(slot, pack()); }); };
function worlds() {
  const l = SLOTS.map((key, i) => { const text = stored(key); if (text === null) return null; const s = load(key, null), g = s && s.settings; if (!g) return { key, text, at: 0, name: `World ${i + 1}`, info: 'damaged' }; const day = Math.floor((s.t || 0) / DAY) + 1, h = (Date.now() - s.at) / 36e5; return { key, text, at: s.at || 0, name: g.name && g.name !== 'New world' ? g.name : `Seed ${g.seed}`, info: `${g.size} planet${g.hard ? ', hard' : ''}, day ${day}${s.at ? `, played ${h < 1 ? 'just now' : h < 24 ? 'today' : h < 48 ? 'yesterday' : `${Math.floor(h / 24)} days ago`}` : ''}` }; }).filter(Boolean).sort((x, y) => y.at - x.at);
  $('cont').hidden = !l.length; $('new').classList.toggle('main', !l.length); if (l.length) { $('cont').textContent = `Continue ${l[0].name}`; $('cont').onclick = () => play(l[0]); }
  $('worlds').replaceChildren(...l.map(x => {
    const row = document.createElement('div'), n = document.createElement('span'), b = document.createElement('b'), i = document.createElement('small'); b.textContent = x.name; i.textContent = x.info; n.append(b, i); row.append(n);
    const but = (t, f) => { const e = document.createElement('button'); e.textContent = t; e.setAttribute('aria-label', `${t}: ${x.name}`); e.onclick = () => f(e); row.append(e); };
    but('Play', () => play(x)); but('Save to file', () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([x.text], { type: 'application/json' })); a.href = u; a.download = `scrap-lands-${x.name.replace(/[^\w-]+/g, '-').slice(0, 40)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); });
    but('Delete', e => { if (e.dataset.sure) { localStorage.removeItem(x.key); worlds(); return; } e.dataset.sure = 1; e.textContent = 'Really delete?'; e.className = 'main'; setTimeout(() => { delete e.dataset.sure; e.textContent = 'Delete'; e.className = ''; }, 4000); });
    return row;
  }));
}
function play(x) { const save = load(x.key, null); if (!save || !save.settings) { say('The saved world is damaged and cannot be opened.'); return; } slot = x.key; loading(() => startSolo({ save })); }
// The ready-made empire. Every click adds a fresh copy, in a place of its own.
$('sand').onclick = async () => {
  const key = freeSlot(), b = $('sand'); if (!key) { say(`There is room for ${SLOTS.length} worlds. Delete one first.`); return; } b.disabled = true; say('Fetching the Sandbox…');
  try { const save = (await import('../worlds/sandbox.js')).default; say(keep(key, JSON.stringify({ ...save, at: Date.now() })) ? '' : 'This browser has no room for that world.'); } catch { say('The Sandbox world could not be loaded. Check your connection and try again.'); }
  b.disabled = false; worlds();
};
$('open').onclick = () => $('file').click(); $('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return; const text = await f.text(); let s = null; try { s = JSON.parse(text); } catch { /* said below */ }
  if (!s || !s.v || !s.settings || !Array.isArray(s.structs) || !Array.isArray(s.players)) { say('That file is not a saved world.'); return; }
  const key = freeSlot(); say(!key ? `There is room for ${SLOTS.length} worlds. Delete one first.` : keep(key, text) ? '' : 'This browser has no room for that world.'); worlds();
};
worlds();
$('keys').innerHTML = controlsHtml(); $('ver').textContent = VERSION; if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) $('err').textContent = 'This needs a keyboard and mouse, so it will not work on a phone or tablet.';
// Making a world blocks the page for a moment, so the message has to be on screen first.
let began = 0; function loading(go) { if (playing || !$('veil').hidden) return; $('err').textContent = ''; $('veil').hidden = false; $('veil').className = ''; let gone = false; const run = () => { if (gone) return; gone = true; go(); if (!playing) $('veil').hidden = true; }; requestAnimationFrame(() => setTimeout(run, 20)); setTimeout(run, 400); } // the timer is for a tab that is hidden or too busy to draw
function unveil() { if ($('veil').hidden || $('veil').className) return; $('veil').className = 'gone'; setTimeout(() => { $('veil').hidden = true; }, 700); }
$('go').onclick = () => { if ($('pw').value.length < 8) { $('err').textContent = 'Use at least 8 characters.'; return; } C.prefs.diag = $('diag').checked; startNet(); };
fetch('info.json').then(r => r.ok ? r.json() : null).then(i => { if (i && i.multi) { $('solo').hidden = true; $('join').hidden = false; document.querySelector('#menu h1').textContent = i.name; } }).catch(() => {});

function begin(m) {
  C.id = m.you; C.multi = m.multi; C.settings = m.settings; C.t = m.tm; C.tech = m.tech; C.raids = m.raid || []; C.planets = makePlanets(m.settings.seed, m.settings.size, m.settings.gen); C.place = { planets: C.planets, structs: C.structs, gone: id => goneSet.has(id) };
  if (m.shut) m.shut.forEach((l, i) => C.planets[i].setShut(l)); if (m.digs) m.digs.forEach((l, i) => { for (const x of l) C.planets[i].setDig(...x); }); for (const id of m.gone) goneSet.add(id); for (const s of m.structs) C.structs.set(s.id, netStruct(s)); for (const l of m.links) C.links.set(l.id, l); for (const d of m.drops) C.drops.set(d.id, d); for (const p of m.players) C.players.set(p.id, { ...p }); view.setPlanets(C.planets);
  teleport(m.pos); P.fwd.fromArray(m.fwd); $('menu').hidden = true; $('hud').hidden = false; playing = true; applyPrefs(); lock(); last = began = performance.now(); if (m.fresh) Object.assign(C.prefs, { tip: 0, told: [] }); walked.copy(P.pos);
  if (C.multi && C.prefs.diag) ui.toast('Frame rate, ping and errors are shared with this host. Turn it off in Esc settings');
}
function netStruct(d) { const s = new Structure(d); s.net = { p: s.pos.clone(), q: s.quat.clone() }; return s; }
function teleport(pos) { P.pos.fromArray(pos); P.vel.set(0, 0, 0); P.planet = near(P.pos); P.planet.upAt(P.pos, P.up); P.on = null; view.arrive(P.pos); }
const near = p => { const [x, y] = C.planets; return p.distanceTo(x.center) - x.R < p.distanceTo(y.center) - y.R ? x : y; };

// ---------- Messages from the world ----------
const REC = {
  init: begin,
  ack(m) { const f = pend.get(m.n); pend.delete(m.n); if (f) f(m); },
  me(m) { const was = C.me.down; C.me = m; if (m.down && !was) { C.build = null; ui.close(); } ui.refresh(); },
  snap(m) {
    C.t = m.tm; for (const p of m.pl) { const o = C.players.get(p.id); if (o) Object.assign(o, p); else C.players.set(p.id, p); }
    const seen = new Set(); for (const r of m.bt) { const o = C.robots.get(r.id); seen.add(r.id); if (o) { Object.assign(o, r); o.a = r.a; } else C.robots.set(r.id, { ...r, pos: V().fromArray(r.p), dir: V().fromArray(r.f) }); } for (const id of C.robots.keys()) if (!seen.has(id)) C.robots.delete(id);
    for (const x of m.ve) { const s = C.structs.get(x.id); if (!s) continue; s.tank = x.tk; s.autoOn = x.au; s.driver = x.dr; s.planet = x.pl; s.sleep = x.sl; if (P.drive && P.seat && P.seat.s === s) continue; s.net.p.fromArray(x.p); s.net.q.fromArray(x.q); s.vel.fromArray(x.v); s.ang.fromArray(x.w); s.burn = x.b; }
  },
  pj(m) { C.players.set(m.p.id, { ...C.players.get(m.p.id), ...m.p }); }, pl(m) { C.players.delete(m.id); },
  st(m) { C.structs.set(m.s.id, netStruct(m.s)); }, stx(m) { C.structs.delete(m.id); view.killStruct(m.id); if (P.on && P.on.id === m.id) P.on = null; },
  pc(m) { const s = C.structs.get(m.s); if (s) { s.pieces.set(m.p.id, m.p); s.touch(); } }, pcx(m) { const s = C.structs.get(m.s); if (s) { for (const id of m.ids) s.pieces.delete(id); s.touch(); } },
  ln(m) { C.links.set(m.l.id, m.l); }, lnx(m) { C.links.delete(m.id); view.unlink(m.id); }, belt(m) { const l = C.links.get(m.id); if (l) l.busy = m.i; },
  dug(m) {
    const pl = C.planets[m.p], at = pl.pointOn(v.fromArray(m.d), 0, V()); pl.setDig(m.id, ...m.d, m.k); view.dug(pl, at); if (!m.by || P.pos.distanceTo(at) > 90) return; const up = pl.upAt(at, V());
    view.burst(at.addScaledVector(up, 0.1), 12, m.s === 'sand' ? '#c9b07c' : '#5d4630', m.up ? 1.6 : 2.6, 0.06, up); snd.play('step', at.toArray(), m.s === 'sand' || m.up ? 'sand' : 'grass'); if (m.by === C.id) { view.hit(0.2); if (!C.dugOnce && !m.up) { C.dugOnce = true; ui.toast(m.s === 'sand' ? 'Put sand in a Furnace with wood or charcoal to make glass' : 'Right-click with the shovel to fill ground in again'); } }
  },
  gone(m) { goneSet.add(m.id); view.dirty = true; }, back(m) { for (const id of m.ids) goneSet.delete(id); view.dirty = true; }, drop(m) { C.drops.set(m.d.id, m.d); }, dropx(m) { C.drops.delete(m.id); }, rx(m) { C.robots.delete(m.id); },
  tp(m) { leaveSeat(); teleport(m.pos); }, toast(m) { ui.toast(m.m, m.k); if (m.k === 'bad') snd.play('alarm'); }, chat(m) { ui.chat(m); }, got(m) { ui.toast(m.l.map(([i, n]) => `+${n} ${ITEMS[i].n}`).join(', ')); snd.play('pick'); },
  ouch(m) { $('hurt').style.opacity = clamp(m.n / 25, 0.25, 0.9); setTimeout(() => $('hurt').style.opacity = 0, 120); view.jolt(clamp(m.n / 40, 0.15, 0.7)); snd.play('hurt'); }, raid(m) { C.raids = m.r; }, tech(m) { C.tech = m.tech; if (m.new) { ui.toast(`Technology unlocked: ${ui.techName(m.new)}`); snd.play('good'); } ui.refresh(); }, settings(m) { C.settings = m.settings; ui.refresh(); },
  panel(m) { ui.machine(m.x); if (m.x) unlock(); }, air(m) { const s = C.structs.get(m.s); if (s) { s.airNow = m.air; s.leaks = m.leaks; s.roomN = m.rooms; } }, pong(m) { ping = performance.now() - m.c; },
  seat(m) { if (m.s == null) { leaveSeat(true); return; } const s = C.structs.get(m.s), p = s && s.pieces.get(m.p); if (!p) return; P.seat = { s, p }; if (m.pads) s.pads = m.pads; P.drive = m.drive; P.on = null; P.thr = 0; C.build = null; P.fwd.set(0, 0, -1).applyAxisAngle(UP, p.r || 0); P.pitch = 0; P.third = m.drive && s.kind !== 'base' ? P.third : false; ui.close(); },
  fx(m) {
    const up = P.up, rig = m.id != null && view.bots.get(m.id) && view.bots.get(m.id).rig, man = m.by != null && view.people.get(m.by) && view.people.get(m.by).rig, close = p => clamp(1 - P.pos.distanceTo(v.fromArray(p)) / 16, 0, 1);
    if (m.k === 'wind') { if (rig) { rig.wind = m.d; snd.play('growl', C.robots.get(m.id).p); } return; } if (m.k === 'swing') { if (man) man.swing = 0; return; } if (m.k === 'shot' && man) man.shot = 0; if (m.k === 'zap' && rig) rig.shot = 0; if (m.k === 'slam' && rig) { rig.wind = 0; rig.atk = 0; view.jolt(close(m.pos) * (rig.kind === 'brute' ? 0.55 : 0.22)); } if (m.k === 'spark' && rig) rig.hurt = 1;
    if (m.k === 'boom') { view.jolt(close(m.pos) * 0.7); if (m.id != null && C.robots.has(m.id)) view.shatter(view.bots.get(m.id), C.planets[C.robots.get(m.id).pl]); } if (m.k === 'turret') { const s = C.structs.get(m.s), p = s && s.pieces.get(m.p); if (p) view.aimTurret(s, p, m.o, m.e); } if (m.k === 'chop' && view.swing < 0.6 && P.lastAim === m.id) view.hit(m.end ? 0.5 : 0.24); if (m.k === 'chop') { view.burst(v.fromArray(m.pos).addScaledVector(up, 0.8), m.end ? 26 : 9, { tree: '#9a7447', rock: '#8d8980', ore: '#a9c9d4', wreck: '#ffb45e' }[m.m], 3, 0.09, up); snd.play({ tree: 'chop', rock: 'stone', ore: 'stone' }[m.m] || 'clang', m.pos); if (m.end && m.m === 'tree') { const pl = C.planets[+m.id[0]], it = pl.item(m.id); if (it) view.fell(it, pl, P.pos); } }
    else if (m.k === 'shot') { for (const e of m.e) { view.tracer(m.o, e, '#ffe2a0'); view.burst(e, 3, '#d8c7a0', 2, 0.04, up); } if (m.by !== C.id) snd.play('gun', m.o, m.g); else if (m.hit) snd.play('hit'); }
    else if (m.k === 'zap' || m.k === 'turret') { view.tracer(m.o, m.e, m.good || m.k === 'turret' ? '#8fe8ff' : '#ff6a4a'); view.burst(m.e, 4, '#ffb070', 2, 0.04, up); snd.play('zap', m.o); }
    else if (m.k === 'boom') { view.burst(m.pos, 40, '#ff9a3c', 6, 0.13, up); view.burst(m.pos, 16, '#4a4a4a', 4, 0.16, up); snd.play('boom', m.pos); } else if (m.k === 'break') { view.burst(m.pos, 22, '#8a6440', 4, 0.12, up); snd.play('crash', m.pos); } else if (m.k === 'spark') { view.burst(m.pos, 9, '#ffd27a', 4, 0.05, up); } else if (m.k === 'slam') snd.play('clang', m.pos);
    else if (m.k === 'build') { const s = C.structs.get(m.s), p = s && s.pieces.get(m.id); if (p) { const at = s.piecePos(p, v, 0.6); view.burst(at, 10, '#d8c7a0', 2, 0.05, up); snd.play('build', at.toArray()); } } else if (m.k === 'door' || m.k === 'click') snd.play(m.k, m.pos); else if (m.k === 'eat') { view.eat = 1; snd.play(m.w ? 'drink' : 'eat'); }
  },
};
function receive(m) { const f = REC[m.t]; if (f) f(m); }

// ---------- Input ----------
let locked = false, filling = false, unlockedAt = 0; const free = () => playing && !ui.open && !C.me.down;
function lock() { try { const r = $('c').requestPointerLock?.(); if (r && r.catch) r.catch(() => {}); } catch { /* drag to look instead */ } } function unlock() { if (document.pointerLockElement) document.exitPointerLock(); mouse = filling = false; }
function closePanel() { send({ t: 'close' }); ui.close(); lock(); } function resume() { ui.close(); unlockedAt = performance.now(); lock(); }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = !!document.pointerLockElement; unlockedAt = performance.now(); if (locked && ui.open) { unlock(); return; } if (was && !locked && playing && !ui.open && document.hasFocus()) { if (C.build) C.build = null; ui.pause(); saveNow(); } });
addEventListener('mousemove', e => {
  if (!free() || (!locked && !(e.buttons & 1))) return; const k = 0.0021 * C.prefs.sens * (view.cam.fov / 75), dx = clamp(e.movementX, -300, 300), dy = clamp(e.movementY, -300, 300); P.fwd.applyAxisAngle(P.seat ? UP : P.up, -dx * k); P.pitch = clamp(P.pitch - dy * k * (C.prefs.invert ? -1 : 1), -1.53, 1.53); P.look.set(clamp(dx * 0.05, -1, 1), clamp(dy * 0.05, -1, 1));
});
$('c').addEventListener('mousedown', e => { if (!free()) return; snd.wake(); if (e.button === 2) { if (C.linkFrom) C.linkFrom = null; else if (C.held() === 'hammer' && !P.drive) { C.build = null; openBuild(); } else if (C.held() === 'shovel' && !P.drive) { filling = true; swing(true); } return; } if (!locked) lock(); if (e.button === 0) { mouse = true; click(); } });
addEventListener('mouseup', () => { mouse = filling = false; }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!free()) return; if (C.build && e.shiftKey) { turn(Math.sign(e.deltaY || e.deltaX)); return; } hot((C.hot + (e.deltaY > 0 ? 1 : 7)) % 8); }, { passive: true });
addEventListener('blur', () => { keys.clear(); mouse = false; });
function hot(i) { if (C.hot === i) return; C.hot = i; C.build = null; C.linkFrom = null; P.reload = 0; ui.refresh(); }
const turn = d => { const sl = PIECES[C.build].slot; C.rot = C.rot + d; if (sl === 'edge') C.rot &= 1; };
addEventListener('keydown', e => {
  if (!playing || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { if (e.code === 'Escape' && playing) e.target.blur(); return; } if (['Tab', 'Space', 'F3', 'Quote', 'Slash'].includes(e.code)) e.preventDefault(); if (e.repeat) return;
  if (e.code === 'KeyH' && ui.open !== 'prog') { C.prefs.tips = !C.prefs.tips; applyPrefs(); ui.toast(C.prefs.tips ? 'Tips on' : 'Tips off. H brings them back'); return; }
  if (ui.open) { if (['Escape', 'Tab', 'KeyE'].includes(e.code)) closePanel(); return; } keys.add(e.code); if (e.code === 'F3') { C.debug = !C.debug; return; }
  if (C.me.down) { if (e.code === 'KeyG') send({ t: 'giveup' }); if (e.code === 'Escape') { ui.pause(); unlock(); } return; }
  switch (e.code) {
    case 'Escape': if (C.build) C.build = null; else { ui.pause(); unlock(); saveNow(); } break; case 'Tab': case 'KeyI': ui.bag(); unlock(); break; case 'KeyT': if (C.multi) { unlock(); ui.typeChat(m => { if (m) send({ t: 'chat', m }); lock(); }); } break;
    case 'KeyE': use(); break; case 'KeyR': if (C.build) turn(1); else if (C.held() === 'linker') { const k = Object.keys(LINKS); C.linkKind = k[(k.indexOf(C.linkKind) + 1) % k.length]; C.linkFrom = null; } else reload(); break;
    case 'KeyX': if (aim && aim.piece && C.held() === 'hammer') { view.swing = 0; ask({ t: 'remove', s: aim.s.id, p: aim.piece.id }); } break; case 'KeyF': if (aim && aim.piece && C.held() === 'hammer') { view.swing = 0; ask({ t: 'repair', s: aim.s.id, p: aim.piece.id }); } break;
    case 'KeyV': if (P.seat) P.third = !P.third; break; case 'KeyG': if (P.drive && P.seat.s.kind === 'rocket') { const s = P.seat.s; s.auto = s.auto ? null : { to: 1 - s.planet }; ui.toast(s.auto ? `Autopilot to ${C.planets[s.auto.to].name}` : 'Autopilot off'); } break;
    case 'KeyQ': if (C.me.inv[C.hot]) send({ t: 'drop', i: C.hot, k: e.shiftKey ? 999 : 1 }); break; default: if (/^Digit[1-8]$/.test(e.code)) hot(+e.code[5] - 1);
  }
}); addEventListener('keyup', e => keys.delete(e.code));
function openBuild() { ui.build(t => { C.build = t; C.rot = 0; resume(); }); unlock(); }

function eye(out = V()) { return out.copy(P.pos).addScaledVector(P.up, P.seat ? 0.72 : P.eye); }
function dirNow(out = V()) { const f = P.seat ? v.copy(P.fwd).applyQuaternion(P.seat.s.quat) : v.copy(P.fwd); return out.copy(f).multiplyScalar(Math.cos(P.pitch)).addScaledVector(P.up, Math.sin(P.pitch)).normalize(); }

function click() {
  const it = C.held(), d = it && ITEMS[it];
  if (P.drive && !(d && d.gun)) return; if (C.build) { if (ghost && !ghost.err) { view.swing = 0; const g = ghost; ask({ t: 'build', t2: g.t, m: g.m, s: g.s, at: g.at, pos: g.pos.toArray(), quat: g.quat.toArray(), tree: g.tree }); } else { ui.toast(ghost ? ghost.err : 'Aim at a place to build', 'bad'); snd.play('no'); } return; }
  if (it === 'linker') { linkClick(); return; } if (d && d.gun) return; if (d && !d.tool) { send({ t: 'use', i: C.hot }); return; } swing();
}
function swing(fill) {
  if (P.cool > 0) return; P.lastAim = aim && aim.item ? aim.item.id : null; const it = C.held(), tool = it && ITEMS[it].tool || { rate: 0.5 }; P.cool = tool.rate; view.swing = 0; snd.play('whoosh'); const g = aim;
  if (it === 'shovel' && (!g || fill)) { const at = groundAim(); if (at) setTimeout(() => ask({ t: 'dig', h: C.hot, at: at.toArray(), fill: !!fill }).then(x => { if (x.err && x.err !== 'Too soon') mouse = filling = false; }), 260); if (at || fill) return; }
  setTimeout(() => { if (!g) return; send(g.robot ? { t: 'swing', h: C.hot, b: g.robot.id } : g.player ? { t: 'swing', h: C.hot, pl: g.player.id } : g.item ? { t: 'swing', h: C.hot, id: g.item.id, n: undefined } : { t: 'swing', h: C.hot }); }, 170);
}
// Where the crosshair meets open ground, if it is in reach.
function groundAim() { const o = eye(a).clone(), d = dirNow(b).clone(), g = {}; for (let k = 0.3; k < REACH; k += Math.max(0.05, g.gap * 0.6)) { const at = v.copy(o).addScaledVector(d, k); if (P.planet.groundAt(at, g).gap < 0.04) return at.clone(); } return null; }
function shoot() { const s = C.me.inv[C.hot], g = s && ITEMS[s.i].gun; if (!g || P.cool > 0 || P.reload > 0) return; if (!(s.d > 0)) { reload(); return; } P.cool = g.rate; s.d--; view.kick = 1; view.jolt(0.12 + g.rate * 0.35); P.pitch += 0.006 + g.rate * 0.012; snd.play('gun', null, s.i); const o = eye(), d = dirNow(); send({ t: 'fire', h: C.hot, o: o.toArray(), d: d.toArray() }); if (!g.auto) mouse = false; ui.refresh(); }
function reload() { const s = C.me.inv[C.hot], g = s && ITEMS[s.i].gun; if (!g || P.reload > 0) return; ask({ t: 'reload', h: C.hot }).then(x => { if (!x.err) { P.reload = g.reload; snd.play('reload'); } }); mouse = false; }
function linkClick() { if (!aim || !aim.piece) { ui.toast('Aim at a machine', 'bad'); return; } if (!C.linkFrom) { const ok = Object.keys(PIECES).some(t => linkOk(C.linkKind, aim.piece.t, t) || linkOk(C.linkKind, t, aim.piece.t)); if (!ok) { ui.toast(`A ${LINKS[C.linkKind].n.toLowerCase()} cannot attach there`, 'bad'); return; } C.linkFrom = [aim.s.id, aim.piece.id]; snd.play('click'); return; } const from = C.linkFrom; C.linkFrom = null; ask({ t: 'link', k: C.linkKind, a: from, b: [aim.s.id, aim.piece.id] }).then(x => { if (!x.err) snd.play('build'); }); }
function use() {
  if (P.seat) { exitSeat(); return; } const g = aim;
  if (g) { if (g.player && g.player.dn) { ask({ t: 'revive', id: g.player.id }); return; } if (g.robot && g.robot.k === 'trader') { ask({ t: 'offers', id: g.robot.id }).then(x => { if (x.r) { ui.trader(g.robot.id, x.r.offers); unlock(); } }); return; } if (g.robot && g.robot.k === 'scrapbot') { ask({ t: 'bot', id: g.robot.id }).then(x => { if (x.r) { ui.bot(x.r); unlock(); } }); return; } if (g.drop) { view.grab = 0; ask({ t: 'get', id: g.drop.id }); return; } if (g.item) { view.grab = 0; ask({ t: 'pick', id: g.item.id }); return; } if (g.piece && (PIECES[g.piece.t].act || PIECES[g.piece.t].use)) { view.grab = 0; ask({ t: 'act', s: g.s.id, p: g.piece.id, h: C.hot }); return; } }
  if (P.planet.sea && P.planet.groundAt(P.pos).alt < 1.6) ask({ t: 'fill' });
}
function exitSeat() { const { s, p } = P.seat; leaveSeat(true, s, p); send({ t: 'exit' }); }
function leaveSeat(jump) {
  if (!P.seat) return; const { s, p } = P.seat; const f = w.copy(P.fwd).applyQuaternion(s.quat); P.seat = null; P.drive = false; if (!jump || !p) return;
  P.planet = near(s.pos); P.planet.upAt(s.pos, P.up); P.fwd.copy(f).addScaledVector(P.up, -f.dot(P.up)).normalize(); const inside = s.kind === 'rocket' || s.has(`f:${p.x ?? 0},1,0`), at = V(); s.piecePos(p, at, 0.05); const side = a.set(1, 0, 0).applyQuaternion(s.quat); const list = [...C.structs.values()];
  for (const k of [[0, 0], [1, 0.1], [-1, 0.1], [2.2, 0.4], [-2.2, 0.4], [0, 1.6]]) { if (k[0] === 0 && !k[1] && !inside) continue; P.pos.copy(at).addScaledVector(side, k[0]).addScaledVector(P.up, k[1]); if (!list.some(o => [0.45, 1.3].some(h => pushSphere([o], w.copy(P.pos).addScaledVector(P.up, h), 0.3)))) break; } P.vel.copy(s.velAt(P.pos, v)); P.on = null;
}

// ---------- What is under the crosshair ----------
function findAim() {
  const o = eye(a).clone(), d = dirNow(b).clone(); let best = null, bt = REACH; const list = [...C.structs.values()];
  const hit = rayStructs(list, o, d, C.held() === 'hammer' ? 7 : 5, null); if (hit) { bt = Math.min(bt, hit.t); best = { t: hit.t, s: hit.s, piece: hit.p, n: hit.n }; }
  const sph = (c, r, x, max = REACH) => { v.copy(c).sub(o); const k = v.dot(d); if (k < 0 || k > max) return; const e = Math.sqrt(Math.max(0, v.lengthSq() - k * k)); if (e < r && k - r * 0.5 < bt) { bt = k - r * 0.5; best = { t: k, ...x }; } };
  for (const r of C.robots.values()) if (r.pos.distanceToSquared(o) < 64) { const B = BOTS[r.k]; for (let h = 0.4; h < Math.max(0.8, B.tall); h += 0.6) sph(w.copy(r.pos).addScaledVector(P.up, h), B.r + 0.12, { robot: r }, REACH + 0.6); }
  for (const p of C.players.values()) if (p.id !== C.id && p.at) for (const h of p.dn ? [0.3] : [0.5, 1.2]) sph(w.copy(p.at).addScaledVector(P.up, h), 0.5, { player: p });
  for (const x of C.drops.values()) sph(w.fromArray(x.pos).addScaledVector(P.up, 0.15), 0.4, { drop: x });
  for (const it of view.near) { if (goneSet.has(it.id)) continue; const tr = it.kind === 'tree'; if (it.type === 'giant') { const t = hitTrunk(it, o, d, Math.min(bt, C.held() === 'hammer' ? 7 : REACH)); if (t >= 0) { bt = t; best = { t, item: it }; } } else if (tr) for (let h = 0.5; h < 3; h += 0.5) sph(w.copy(it.pos).addScaledVector(P.up, h), 0.42 * it.scale, { item: it }); else sph(w.copy(it.pos).addScaledVector(P.up, it.r ? 0.4 * it.scale : 0.15), it.r ? it.r * it.scale : 0.42, { item: it }); }
  // Rock is in the way of things on the other side of it.
  if (best && P.planet.nearCave(P.pos)) for (let k = 0.3; k < best.t - 0.45; k += 0.15) if (P.planet.groundAt(v.copy(o).addScaledVector(d, k), G).gap < 0) { best = null; break; }
  aim = best;
}
const NAMES = { stick: 'sticks', pebble: 'stones', fern: 'plant fiber', plate: 'metal plate', gear: 'gear', spring: 'spring', pipe: 'pipe', coil: 'copper coil', board: 'circuit board', tire: 'tire', canister: 'canister', bracket: 'bracket', antenna: 'antenna', berry: 'berries', potato: 'potatoes', tomato: 'tomatoes', corn: 'corn' };
const foodHint = d => !d || !d.eat ? '' : C.held() === 'dirty_water' ? 'Click to drink. It will make you a little sick unless you boil it' : C.held() === 'bandage' ? 'Click to bandage yourself' : d.eat.f ? 'Click to eat' : 'Click to drink';
// The tip line. The list only moves forward, so an old world skips straight to what it has not done.
const walked = V(); let moved = 0, alertNow = null;
function tip() {
  if (!C.prefs.tips || C.me.down || ui.open) return ''; const d = walked.distanceTo(P.pos); if (d > 0.5) { if (d < 6) moved += d; walked.copy(P.pos); }
  const g = { me: C.me, moved, deep: P.planet.depth(P.pos), count: i => ui.count(i), has: k => { for (const s of C.structs.values()) if (s.of(k).length) return true; return false; } }, told = C.prefs.told ||= [];
  if (alertNow && (alertNow.done ? alertNow.done(g) : C.t > alertNow.end)) alertNow = null; if (!alertNow) { const x = ALERTS.find(x => !told.includes(x.k) && x.when(g)); if (x) { told.push(x.k); alertNow = { ...x, end: C.t + (x.secs || 0) }; } }
  if (alertNow) return alertNow.t(g); let k = C.prefs.tip || 0; while (STEPS[k] && STEPS[k].done(g)) k++; if (k !== C.prefs.tip) { C.prefs.tip = k; keep(PREFS, JSON.stringify(C.prefs)); if (k === STEPS.length) ui.toast('That covers the basics. The rest is up to you. Controls are listed under Esc'); } return STEPS[k] ? STEPS[k].t(g) : '';
}
function prompt() {
  if (C.me.down) return C.me.down.why === 'air' ? `You ran out of oxygen and are unconscious.\n${C.multi ? 'A friend can bring you round with an Oxygen Can or food.' : ''} Press G to wake ${C.me.bed ? 'at your bed' : 'where you started'} (${C.me.down.left})` : `You are down. ${C.multi ? 'A friend can revive you with food.\n' : ''}Press G to give up and wake ${C.me.bed ? 'at your bed' : 'where you started'} (${C.me.down.left})`;
  if (C.build) { const g = ghost, cost = pieceCost(C.build, C.tier), miss = Object.entries(cost).filter(([i, n]) => ui.count(i) < n).map(([i, n]) => `${n - ui.count(i)} more ${ITEMS[i].n.toLowerCase()}`); return `${g && !g.err ? 'Click to place' : g ? g.err : 'Aim at the ground or a building'}\n${PIECES[C.build].n}: ${ui.cost(cost)}${miss.length ? `\nMissing ${miss.join(', ')}` : ''}\nR turns, right-click for the menu`; }
  if (P.seat) return ''; if (C.held() === 'linker') { const L = LINKS[C.linkKind]; return `${L.n} (${ui.cost(L.cost)}). R changes type\n${C.linkFrom ? 'Click the second machine' : aim && aim.piece ? `Click to start from ${PIECES[aim.piece.t].n}` : 'Click the first machine'}`; }
  const g = aim; if (!g && C.held() === 'shovel') { const at = groundAim(); if (at) { const no = checkDig(C.place, P.planet, at), back = checkDig(C.place, P.planet, at, true) ? '' : `\nRight-click to fill in (${DIG.fill} dirt or sand)`; return (no || `Click to dig ${P.planet.sandy(at) ? 'sand' : 'dirt'}`) + back; } } if (!g) return P.planet.sea && P.planet.groundAt(P.pos).alt < 1.6 ? 'E  Drink, or fill a bottle' : C.held() === 'hammer' && !C.structs.size && canPay(C.me.inv, pieceCost('foundation', 0)) ? 'Right-click to build' : foodHint(ITEMS[C.held()]);
  if (g.player) return g.player.dn ? `E  Revive ${g.player.name} with food` : g.player.name; if (g.robot) return g.robot.k === 'trader' ? 'E  Trade' : g.robot.k === 'scrapbot' ? `E  ${g.robot.n}` : `${BOTS[g.robot.k].n}  ${g.robot.hp}%`; if (g.drop) return `E  Pick up ${g.drop.i ? `${g.drop.n} ${ITEMS[g.drop.i].n}` : 'bundle'}`;
  if (g.item) { const i = g.item; if (i.type === 'giant') return `Giant tree. Nothing can cut it down\n${P.trunk ? 'W climbs, look down or S to go down, Space lets go' : `Walk into it and hold W to climb${C.held() === 'hammer' ? '. Right-click for a Tree Platform' : ''}`}`; if (i.kind === 'tree') return C.held() === 'hatchet' || C.held() === 'cutter' ? 'Click to chop' : 'Tree. A hatchet is best'; if (i.kind === 'rock' || i.kind === 'ore') return `${i.kind === 'ore' ? { coal: 'Coal', titan: 'Titanium ore', crystal: 'Power crystal', ice: 'Ice' }[i.type] : 'Rock'}${C.held() === 'pickaxe' || C.held() === 'cutter' ? '. Click to break' : '. A pickaxe is best'}`; if (i.kind === 'wreck') return `Rocket wreckage${['pickaxe', 'cutter', 'hatchet'].includes(C.held()) ? '. Click to salvage' : '. A pickaxe can salvage it'}`; return `E  Take ${NAMES[i.type] || i.type}`; }
  const p = g.piece, D = PIECES[p.t]; let s = p.t === 'door' ? `E  ${p.st && p.st.on ? 'Close' : 'Open'}` : p.t === 'seat' ? `E  ${g.s.of('seat')[0] === p ? 'Drive' : 'Ride'}` : p.t === 'planter' ? (p.st && p.st.g && p.st.g.some(x => x && x[1] >= 4) ? 'E  Harvest' : 'E  Plant or water') : D.act || D.use ? `E  ${D.n}` : C.held() === 'hammer' ? D.n : ''; if (C.held() === 'hammer') s += `\nX  Take apart   F  ${p.hp < pieceMaxHp(p.t, p.m | 0) ? `Repair (${Math.round(p.hp / pieceMaxHp(p.t, p.m | 0) * 100)}%)` : D.units && (p.m | 0) < 2 ? `Upgrade to ${TIERS[(p.m | 0) + 1].n}` : 'Repair'}`; return s;
}

// ---------- Where the chosen piece would go ----------
function findGhost() {
  const t = C.build, D = PIECES[t], o = eye(V()), d = dirNow(V()), m = D.units ? C.tier : 0; const cost = canPay(C.me.inv, pieceCost(t, m)) ? null : 'Not enough materials', near_ = [...C.structs.values()].filter(s => s.pos.distanceTo(P.pos) < s.radius + 9);
  const done = g => { g.t = t; g.m = m; g.err = checkPlace(C.place, { t, m, s: g.s, at: g.at, pos: g.pos.toArray(), quat: g.quat.toArray(), tree: g.tree, planet: P.planet.index }) || cost; ghost = g; };
  const rayGround = (max = 9) => { let k = 0; const g = {}; for (let i = 0; i < 60 && k < max; i++) { P.planet.groundAt(v.copy(o).addScaledVector(d, k), g); const c = D.root === 'boat' && P.planet.sea ? g.alt - Math.max(0, g.ground) : g.gap; if (c < 0.03) return v.clone(); k += Math.max(0.08, c * 0.6); } return null; };
  if (t === 'treeplat') { const it = aim && aim.item && aim.item.kind === 'tree' ? aim.item : null; if (it) { const up = P.planet.upAt(it.pos, V()), hgt = v.copy(o).addScaledVector(d, aim.t).sub(it.pos).dot(up), pos = it.pos.clone().addScaledVector(up, hgt), quat = q.clone().setFromUnitVectors(UP, up); let out = null;
      if (it.type === 'giant') { out = v.copy(o).addScaledVector(d, aim.t).sub(it.pos).addScaledVector(up, -hgt).normalize().clone(); pos.addScaledVector(out, deckAt(it, hgt)); quat.setFromRotationMatrix(m4.makeBasis(V().crossVectors(up, out), up, out)); }
      done({ s: null, at: {}, pos, quat, tree: it.id }); if (!out || !ghost.err || ghost.err === cost) return; }
    else ghost = null; if (!near_.some(onGiant)) return; const g0 = ghost; joinDeck(); ghost ||= g0; return; }
  if (D.slot === 'free') {
    const h = rayStructs(near_, o, d, 8, null, x => PIECES[x.p.t].slot === 'floor'); const g = rayGround(h ? h.t : 8); const yaw = C.rot * Math.PI / 8;
    if (h && !g) { if (h.n.dot(v.copy(UP).applyQuaternion(h.s.quat)) < 0.7) { ghost = null; return; } const l = h.s.toLocal(v.copy(o).addScaledVector(d, h.t), V()); const f = h.s.dirToLocal(P.seat ? d : P.fwd, w), base = Math.round((Math.atan2(-f.x, -f.z)) / (Math.PI / 8)) * Math.PI / 8; const p = [Math.round(l.x * 8) / 8, Math.round(l.y * 1000) / 1000, Math.round(l.z * 8) / 8]; const p0 = h.p; p[1] = p0.y * H; done({ s: h.s.id, at: { p, r: base + yaw, on: slotKey(p0) }, pos: h.s.toWorld(v.fromArray(p), V()), quat: h.s.quat.clone().multiply(new T.Quaternion().setFromAxisAngle(UP, base + yaw)) }); return; }
    if (g) { newAt(g, yaw); return; } ghost = null; return;
  }
  joinDeck(); function joinDeck() {
  // Snap: gather every open socket near the crosshair and take the closest.
  const c = new Map(), add = (s, at, lift = 0) => { const pc = { id: -1, t, ...at }, k = `${s.id}|${slotKey(pc)}`; if (c.has(k) || s.has(slotKey(pc))) return; const pos = s.piecePos(pc, V()), mid = v.copy(pos).addScaledVector(P.up, lift).sub(o), al = mid.dot(d); if (al < 0.3 || al > 9) return; const off = Math.sqrt(Math.max(0, mid.lengthSq() - al * al)); if (off < 1.7) c.set(k, { s, at, pos, score: off + al * 0.09 }); };
  const r4 = ((C.rot % 4) + 4) % 4;
  for (const s of near_) for (const p of s.pieces.values()) {
    const sl = PIECES[p.t].slot, { x, y, z } = p, fl = sl === 'floor';
    if (D.slot === 'floor') { if (fl && (t === 'treeplat' ? onGiant(s) && y === 0 : D.root ? s.kind === D.root && y === 0 : y > 0)) for (const [i, j] of SIDE) add(s, { x: x + i, y, z: z + j, r: D.turn ? r4 : 0 }); if (!D.root && sl === 'edge') { add(s, { x, y: y + 1, z, r: D.turn ? r4 : 0 }); add(s, { x: p.d ? x : x - 1, y: y + 1, z: p.d ? z - 1 : z, r: D.turn ? r4 : 0 }); } }
    else if (D.slot === 'edge') { const L = t === 'propeller' ? -0.4 : 1.2, r = C.rot & 1; if (fl) { if (t !== 'propeller') { add(s, { x, y, z, d: 0, r }, L); add(s, { x: x + 1, y, z, d: 0, r }, L); } add(s, { x, y, z, d: 1, r: t === 'propeller' ? 1 : r }, L); add(s, { x, y, z: z + 1, d: 1, r: t === 'propeller' ? 0 : r }, L); } else if (sl === 'edge' && t !== 'propeller') add(s, { x, y: y + 1, z, d: p.d, r }, L); }
    else if (D.slot === 'stairs' && fl) add(s, { x, y, z, r: r4 }, 0.8); else if (D.slot === 'ladder' && fl) { for (let r = 0; r < 4; r++) { add(s, { x, y, z, r }, 1.2); const [i, j] = SIDE[r]; add(s, { x: x + i, y: y - 1, z: z + j, r: (r + 2) % 4 }, 1.6); } } else if (D.slot === 'ladder' && sl === 'ladder') add(s, { x, y: y - 1, z, r: p.r }, 1.2);
    else if (D.slot === 'wheel' && fl) for (const e of [1, -1]) add(s, { x, y, z, d: e }); else if (D.slot === 'under' && fl) add(s, { x, y, z }, -0.4);
  }
  let first = null; for (const x of [...c.values()].sort((i, j) => i.score - j.score).slice(0, 8)) { const g = { s: x.s.id, at: x.at, pos: x.pos, quat: x.s.quat.clone().multiply(new T.Quaternion().setFromAxisAngle(UP, yawOf({ t, ...x.at }))) }; done(g); if (!g.err || g.err === cost) return; first ||= g; }
  if (D.root && t !== 'treeplat') { const g = rayGround(); if (g) { newAt(g, C.rot * Math.PI / 12); if (!ghost.err || ghost.err === cost || !first) return; } } ghost = first;
  }
  function newAt(pos, yaw) { const up = P.planet.upAt(pos, V()), f = V().copy(P.fwd).addScaledVector(up, -P.fwd.dot(up)).normalize(), rt = V().crossVectors(f, up); const quat = new T.Quaternion().setFromRotationMatrix(m4.makeBasis(rt, up, f.negate())).multiply(new T.Quaternion().setFromAxisAngle(UP, yaw)); if (t === 'foundation') seatFoundation(P.planet, pos, quat); else if (LIFT[t]) pos.addScaledVector(up, LIFT[t]); done({ s: null, at: {}, pos, quat }); }
}
const onGiant = s => !!s.tree && s.tree.endsWith('/g');
const yawOf = p => { const sl = PIECES[p.t].slot; return sl === 'edge' ? (p.d === 0 ? Math.PI / 2 : 0) + (p.r ? Math.PI : 0) : sl === 'wheel' ? (p.d > 0 ? 0 : Math.PI) : (p.r || 0) * Math.PI / 2; };

// ---------- Walking, swimming, climbing ----------
const G = {}, grav = V(), wish = V(), was = V();
function walk(dt) {
  const active = free(), k = c => active && keys.has(c); P.planet = near(P.pos); const g = gravityAt(C.planets, P.pos, grav), list = [...C.structs.values()].filter(s => s.pos.distanceToSquared(P.pos) < (s.radius + 5) ** 2);
  // In a rocket away from the ground, the cabin floor is down.
  const ship = P.on && P.on.kind === 'rocket' && P.planet.groundAt(P.pos, G).clear > 12 ? P.on : null; if (ship) { v.copy(UP).applyQuaternion(ship.quat); grav.copy(v).multiplyScalar(-9.5); } else P.planet.upAt(P.pos, v); P.up.lerp(v, ship ? Math.min(1, dt * 6) : 1).normalize(); P.fwd.addScaledVector(P.up, -P.fwd.dot(P.up)); if (P.fwd.lengthSq() < 1e-6) P.fwd.set(P.up.y, P.up.z, P.up.x).cross(P.up); P.fwd.normalize();
  const right = a.crossVectors(P.fwd, P.up), fz = (k('KeyW') ? 1 : 0) - (k('KeyS') ? 1 : 0), fx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0); wish.set(0, 0, 0).addScaledVector(P.fwd, fz).addScaledVector(right, fx); if (wish.lengthSq()) wish.normalize(); const run = k('ShiftLeft') || k('ShiftRight'); P.planet.groundAt(P.pos, G);
  const swam = P.swim; P.swim = P.planet.sea && G.alt < -1.05 && !(P.on && roomDry()); if (P.swim && !swam && P.vel.dot(P.up) < -1.5) snd.play('splash'); const slow = C.me.down ? 0 : 1; const steps = Math.max(1, Math.min(5, Math.ceil(P.vel.length() * dt / 0.25))), h = dt / steps; let hold = (!wish.lengthSq() || !slow) && !P.swim && !P.climb && !k('Space') && P.planet.slopeAt(P.pos, w).dot(P.up) > (P.on ? -2 : 0.6);
  if (P.letGo > 0) P.letGo -= dt; if (!fz) P.noClimb = false; const down = fz < 0 || P.pitch < -0.5, through = deckBy(list, P.climb && fz && down); let solid = through ? list.filter(s => s !== through) : list;
  if (P.wasIn && !through && P.trunk && !down) P.noClimb = true; P.wasIn = !!through; // up through the deck: stand on it
  for (let i = 0; i < steps; i++) {
    if (P.swim) { const d = dirNow(b); wish.set(0, 0, 0).addScaledVector(d, fz).addScaledVector(right, fx); if (k('Space')) wish.addScaledVector(P.up, 1); if (k('KeyC')) wish.addScaledVector(P.up, -1); if (wish.lengthSq() > 1) wish.normalize(); P.vel.addScaledVector(v.copy(wish).multiplyScalar(run ? 5.4 : 3.6).sub(P.vel), Math.min(1, h * 3)); if (G.alt > -1.3 && P.vel.dot(P.up) > 0 && !k('Space')) P.vel.addScaledVector(P.up, -P.vel.dot(P.up)); if (!wish.lengthSq() && G.alt < -1.2) P.vel.addScaledVector(P.up, h * 0.7); P.ground = false; }
    else {
      const sp = (run && fz > 0 ? 7.2 : 4.4) * slow, vu = P.vel.dot(P.up); v.copy(P.vel).addScaledVector(P.up, -vu); w.copy(wish).multiplyScalar(sp).sub(v); if (P.ground || P.trunk) P.vel.addScaledVector(w, Math.min(1, h * 11)); else if (wish.lengthSq()) P.vel.addScaledVector(w, Math.min(1, h * 1.6 * (v.dot(wish) > sp ? 0.1 : 1)));
      if (P.trunk && !P.ground && k('Space')) { P.letGo = 0.5; P.vel.addScaledVector(P.fwd, -2.5).addScaledVector(P.up, 1.5); P.trunk = null; P.climb = false; }
      if (P.climb && fz && !P.noClimb && !(down && G.clear < 0.3)) P.vel.addScaledVector(P.up, (down ? -3 : 3.2) - P.vel.dot(P.up)); else if (P.trunk && !P.ground && !fz && !P.deck) P.vel.addScaledVector(P.up, -P.vel.dot(P.up)); else P.vel.addScaledVector(grav, h); if (P.ground && k('Space') && slow) { P.vel.addScaledVector(P.up, 4.9 - Math.min(0, P.vel.dot(P.up))); P.ground = false; P.jumped = 0.2; snd.play('step', null, surface(P, C, G)); }
    }
    // Feet grip the ground: with no keys held, gravity must not creep you down a slope or off a sloping roof.
    if (hold) { v.copy(P.vel).addScaledVector(P.up, -P.vel.dot(P.up)); hold = P.ground && v.lengthSq() < 0.25; if (hold) { P.vel.sub(v); was.copy(P.pos); } }
    P.pos.addScaledVector(P.vel, h); collide(solid, h, fz || fx);
    if (hold && P.ground) { v.copy(P.pos).sub(was); v.addScaledVector(P.up, -v.dot(P.up)); if (v.lengthSq() < 1.6e-5) P.pos.sub(v); v.copy(P.vel).addScaledVector(P.up, -P.vel.dot(P.up)); if (v.lengthSq() < 0.25) P.vel.sub(v); }
  }
  P.jumped = Math.max(0, (P.jumped || 0) - dt); const sp = v.copy(P.vel).addScaledVector(P.up, -P.vel.dot(P.up)).length(); P.speed = P.ground ? sp : 0; P.bob += P.speed * dt * 2.1; if (P.ground && Math.floor(P.bob / Math.PI) !== P.stepN) { P.stepN = Math.floor(P.bob / Math.PI); if (sp > 1) snd.play('step', null, surface(P, C, G)); }
}
// Climbing a trunk goes through the treehouse decks around it. Returns the building to pass through, and notes a deck just underfoot.
function deckBy(list, going) {
  P.deck = false; if (!P.trunk) return null; let pass = null;
  for (const s of list) if (s.tree === P.trunk.id) { s.toLocal(P.pos, w); for (const [i, j] of [[0, 0], [0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) for (let y = Math.floor(w.y / H); y < w.y / H + 1; y++) if (s.has(`f:${Math.round((w.x + i) / S)},${y},${Math.round((w.z + j) / S)}`)) { const gap = y * H - w.y; if (gap > 0.03 && gap < 1.95 || going && gap <= 0.03 && gap > -0.35) pass = s; else if (gap <= 0.03 && gap > -1.3) P.deck = true; } }
  return pass;
}
const roomDry = () => { const id = rooms(P.on).cell.get(cellAt(P.on.toLocal(P.pos, v))); return id && id !== 'out'; };
function collide(list, h, moving) {
  let floor = false, touch = null, climb = false, rose = false; const vn0 = P.vel.dot(P.up);
  for (let pass = 0; pass < 2; pass++) for (const y of [0.34, 0.9, 1.42]) {
    const c = v.copy(P.pos).addScaledVector(P.up, y).clone(), was = c.clone(), hit = []; if (!pushSphere(list, c, 0.33, { hit })) continue; let up = 0, wall = false; for (const x of hit) { const n = x.n.dot(P.up); up = Math.max(up, n); if (Math.abs(n) <= 0.5) { wall = true; if (x.part === 'ladder') climb = true; } if (n > 0.5) { floor = true; touch = x.s; } }
    // Step onto low ledges, rising no more than the ledge needs
    if (wall && y < 0.5 && moving && (P.ground || P.swim) && !climb) { const free = r => { const lift = P.pos.clone().addScaledVector(P.up, r).addScaledVector(wish, 0.14); return ![0.34, 0.9, 1.42].some(k => pushSphere(list, w.copy(lift).addScaledVector(P.up, k), 0.32)); }, r = free(0.62) && [0.2, 0.34, 0.48, 0.62].find(free); if (r) { P.pos.addScaledVector(P.up, Math.min(r, h * 7)); floor = rose = true; continue; } }
    P.pos.add(c).sub(was); for (const x of hit) { const rel = x.s.mobile && P.on !== x.s ? x.s.velAt(P.pos, w) : w.set(0, 0, 0), vn = P.vel.dot(x.n) - rel.dot(x.n); if (vn < 0) P.vel.addScaledVector(x.n, -vn); }
  }
  let trunk = null;
  for (const it of view.near) if (it.r && !goneSet.has(it.id)) {
    v.copy(P.pos).sub(it.pos); const big = it.type === 'giant', al = v.dot(P.up), rr = 0.3 + (big ? girth(it, al) : it.r * it.scale * (it.kind === 'tree' ? 0.8 : 0.85)); if (al > (big ? GIANT.tall * it.scale : it.kind === 'tree' ? 6 : it.scale * 0.85) || al < -2) continue; v.addScaledVector(P.up, -al); const d = v.length(); if (d < 1e-4) continue; v.multiplyScalar(1 / d);
    // Bark can be climbed: walk into it to take hold, and stay on until you let go.
    if (big && !(P.letGo > 0) && !P.swim && al < GIANT.climb * it.scale) { const on = P.trunk === it && !P.ground; if (d < rr + (on ? 0.3 : 0.05) && (on || moving && P.fwd.dot(v) < -0.6)) { trunk = it; climb = true; if (on && d > rr) P.pos.addScaledVector(v, rr - d); } }
    if (d < rr) { P.pos.addScaledVector(v, rr - d); const n = P.vel.dot(v); if (n < 0) P.vel.addScaledVector(v, -n); }
  }
  P.trunk = trunk;
  { const k = P.planet.keepIn(P.pos, 1.78, a); if (k & 1) { const vn = P.vel.dot(a); if (vn < 0) P.vel.addScaledVector(a, -vn); } if (k & 2) { const vu = P.vel.dot(P.up); if (vu > 0) P.vel.addScaledVector(P.up, -vu); } }
  P.climb = climb; P.planet.groundAt(P.pos, G); const stick = P.ground && !P.jumped && !touch && !rose && G.clear < 0.35 && vn0 <= 0.5; if (G.clear <= 0.01 || stick) { P.pos.addScaledVector(P.up, -G.clear); floor = true; const n = P.planet.slopeAt(P.pos, a), vn = P.vel.dot(n); if (vn < 0 || stick) P.vel.addScaledVector(n, -vn); }
  // Walking off the top of a stair is not a jump. Where gravity is weak it would throw you over the railing.
  if (!floor && P.ground && !P.jumped && !climb && !P.swim && !P.on) { const vu = P.vel.dot(P.up); if (vu > 0) P.vel.addScaledVector(P.up, -vu); }
  if (floor && !P.ground && vn0 < -14 && !P.swim) send({ t: 'fall', d: (-vn0 - 14) * 7 }); if (P.swim) floor = false; if (floor && vn0 > 0.6 && P.jumped > 0) floor = false; if (floor && !P.ground && vn0 < -2.5) { P.dipV = Math.max(-3.2, vn0 * 0.3); snd.play('step', null, surface(P, C, G)); if (vn0 < -9) view.jolt(0.35); } P.ground = floor;
  // Riding on something that moves: keep its speed when stepping on or off
  const on = touch && touch.mobile ? touch : P.on && !floor && G.clear > 0.1 && P.pos.distanceTo(P.on.pos) < P.on.radius + 1.2 && insideOf(P.on) ? P.on : null; if (on !== P.on) { if (P.on) P.vel.add(P.on.velAt(P.pos, w)); if (on) P.vel.sub(on.velAt(P.pos, w)); P.on = on; }
}
function insideOf(s) { s.toLocal(P.pos, w); const c = cellAt(w).split(','); return s.has(`f:${c[0]},0,${c[2]}`) && w.y > -0.2 && w.y < 5; }

// ---------- Vehicles ----------
function vehicles(dt) {
  const keep = P.on ? { s: P.on, l: P.on.toLocal(P.pos, V()), f: P.on.dirToLocal(P.fwd, V()) } : null;
  for (const s of C.structs.values()) {
    if (!s.mobile) continue; if (P.drive && P.seat.s === s) { drive(s, dt); continue; }
    if (!s.sleep) { s.net.p.addScaledVector(s.vel, dt); } const k = 1 - Math.exp(-dt * 11); if (s.pos.distanceToSquared(s.net.p) > 900) { s.pos.copy(s.net.p); s.quat.copy(s.net.q); } else { s.pos.addScaledVector(s.vel, s.sleep ? 0 : dt).lerp(s.net.p, k); s.quat.slerp(s.net.q, k); } if (s.kind === 'car') phys(s);
  }
  if (keep && C.structs.has(keep.s.id)) { keep.s.toWorld(keep.l, P.pos); P.fwd.copy(keep.s.dirToWorld(keep.f, v)); }
  if (P.seat) { const { s, p } = P.seat; if (!C.structs.has(s.id) || !s.pieces.has(p.id)) { leaveSeat(true); return; } s.piecePos(p, P.pos, 0.45); P.up.copy(UP).applyQuaternion(s.quat); P.planet = near(P.pos); P.vel.set(0, 0, 0); P.ground = false; P.speed = 0; }
}
C.trees = () => view.near.reduce((n, i) => n + (i.kind === 'tree'), 0);
const trees = s => view.near.filter(i => i.r && !goneSet.has(i.id));
function drive(s, dt) {
  const k = c => free() && keys.has(c) ? 1 : 0, hard = C.settings.hard, inp = { driven: true, f: k('KeyW') - k('KeyS'), s: k('KeyD') - k('KeyA'), brake: s.kind !== 'rocket' && !!k('Space'), up: k('Space') - k('KeyC'), roll: k('ArrowRight') - k('ArrowLeft'), boost: !!k('ShiftLeft') };
  if (s.kind === 'rocket') { if (hard) { P.thr = clamp(P.thr + (k('Space') - k('KeyC')) * dt * 0.7, 0, 1); inp.thr = P.thr; } if (s.auto) { inp.auto = s.auto; if (inp.f || inp.up || inp.s) { s.auto = null; inp.auto = null; ui.toast('Autopilot off'); } } } P.input = inp;
  stepVehicle(s, inp, { planets: C.planets, hard, structs: [...C.structs.values()].filter(o => o !== s && o.pos.distanceToSquared(s.pos) < (o.radius + s.radius + 8) ** 2), trees }, dt); if (s.auto && s.auto.done) { s.auto = null; ui.toast('Arrived above your landing place. Hold C to land'); }
  if (s.hitSpeed > 4) snd.play('clang'); const hit = s.hitSpeed || 0; s.hitSpeed = 0; s.net.p.copy(s.pos); s.net.q.copy(s.quat); vehAcc += dt; if (vehAcc > 0.07 || hit > 9) { vehAcc = 0; send({ t: 'veh', p: r3(s.pos), q: s.quat.toArray(), v: r3(s.vel), w: r3(s.ang), b: s.burn || 0, l: s.landed ? 1 : 0, a: s.auto ? s.auto.to : null, hit }); }
}

// ---------- Everyone and everything else ----------
function others(dt) {
  const k = 1 - Math.exp(-dt * 10);
  // Forward and sideways speed as seen on screen, which is what the legs must match.
  const pace = (o, at, up, f, right) => { const l = o.last ||= at.clone(); a.copy(at).sub(l); l.copy(at); if (a.lengthSq() > 9 || dt < 1e-4) return [0, 0]; a.addScaledVector(up, -a.dot(up)).multiplyScalar(1 / dt); return [a.dot(f), a.dot(right)]; };
  const stand = (o, at, up, f) => { const right = o.right ||= V(); right.crossVectors(f, up); o.quaternion.setFromRotationMatrix(m4.makeBasis(right, up, b.copy(f).negate())); o.position.copy(at); return right; }, F = V();
  for (const r of C.robots.values()) {
    r.pos.lerp(v.fromArray(r.p), k); r.dir.lerp(v.fromArray(r.f), k); const o = view.mob(view.bots, r.id, () => makeRig(r.k, view.mat)), up = C.planets[r.pl].upAt(r.pos, w); F.copy(r.dir).addScaledVector(up, -r.dir.dot(up)).normalize(); const right = stand(o, r.pos, up, F), [s, sd] = pace(o, r.pos, up, F, right);
    if (r.hp < (o.hp ?? r.hp)) o.rig.hurt = 1; o.hp = r.hp; const D2 = r.pos.distanceToSquared(P.pos), far = D2 > 14400; detail(o, view.q === 'low' || D2 > (o.rig.far ? 484 : 625)); if (!far) { animate(o, { speed: s, side: sd, gather: r.a === 3 }, dt); const n = Math.floor(o.rig.ph * (r.k === 'crawler' ? 1 : 2)); if (n !== o.foot) { if (o.foot != null && Math.hypot(s, sd) > 0.5 && r.k !== 'drone' && r.k !== 'sentry') snd.play(r.k === 'brute' ? 'brute' : r.k === 'crawler' ? 'claw' : 'servo', r.pos); o.foot = n; } }
  }
  for (const p of C.players.values()) {
    if (p.id === C.id && !(P.third && P.seat)) continue; const s = p.on && C.structs.get(p.on) || p.seat && C.structs.get(p.seat[0]), sit = p.seat && s && s.pieces.get(p.seat[1]); p.at ||= V().fromArray(p.pos); if (sit) s.piecePos(sit, p.at, -0.05); else if (p.on && s && p.lp) { p.la ||= V().fromArray(p.lp); p.la.lerp(v.fromArray(p.lp), k); s.toWorld(p.la, p.at); } else { p.la = null; p.at.lerp(v.fromArray(p.pos), p.at.distanceTo(v) > 30 ? 1 : k); }
    const o = view.mob(view.people, p.id, () => makeRig('person', view.mat, p.color)), up = C.planets[p.pl | 0].upAt(p.at, w); if (sit) { up.copy(UP).applyQuaternion(s.quat); F.set(0, 0, -1).applyAxisAngle(UP, sit.r || 0).applyQuaternion(s.quat); } else { F.fromArray(p.f).addScaledVector(up, -v.fromArray(p.f).dot(up)); if (F.lengthSq() < 1e-4) F.set(up.y, up.z, up.x).cross(up); F.normalize(); (p.face ||= F.clone()).lerp(F, k); F.copy(p.face).addScaledVector(up, -p.face.dot(up)).normalize(); }
    detail(o, view.q === 'low' || p.at.distanceToSquared(P.pos) > (o.rig.far ? 484 : 625)); const right = stand(o, p.at, up, F), local = p.on && s && p.la ? pace(o, s.toWorld(p.la, V()).sub(s.pos), up, F, right) : pace(o, p.at, up, F, right); if (p.hp < (o.hp ?? p.hp) - 2) o.rig.hurt = 0.7; o.hp = p.hp;
    animate(o, { speed: sit ? 0 : local[0], side: sit ? 0 : local[1], look: p.pi || 0, item: p.it, seat: !!sit, down: !!p.dn, swim: p.an === 1, climb: p.an === 2, reload: p.an === 3, air: p.an === 4 }, dt);
  }
  for (const d of C.drops.values()) { const o = view.mob(view.drops, d.id, () => { const k = `i:${d.i || 'bundle'}`, tool = d.i && ITEMS[d.i].stack === 1 && (ITEMS[d.i].tool || ITEMS[d.i].gun); if (!view.geos[k]) { const g = new Geo(); itemModel(g, d.i || 'bundle'); view.geos[k] = g.done(); if (tool) view.geos[k].rotateZ(1.5).translate(0.15, 0.06, 0); else view.geos[k].scale(0.45, 0.45, 0.45); } return view.solid(view.geos[k]); }); o.position.fromArray(d.pos); o.quaternion.setFromUnitVectors(UP, near(o.position).upAt(o.position, v)); }
  view.sweep(view.bots); view.sweep(view.people); view.sweep(view.drops); for (const s of C.structs.values()) if (s.pos.distanceTo(P.pos) < 900 + s.radius || s === P.on) { view.struct(s); view.structs.get(s.id).g.visible = true; } else { const o = view.structs.get(s.id); if (o) o.g.visible = false; } for (const l of C.links.values()) view.link(l, C);
}

// ---------- The frame ----------
let last = 0, hudAcc = 0, saveAcc = 0, aimAcc = 0, simAcc = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000; last = now; if (!playing) return; watchSpeed(real); if (now - began > 600) unveil(); const dt = clamp(real, 0.001, 0.1); fps += (1 / Math.max(real, 0.001) - fps) * 0.05;
  const stop = !C.multi && ui.paused; if (!stop) {
    if (world) { simAcc += dt; while (simAcc >= 0.05) { world.tick(0.05); simAcc -= 0.05; } } C.t += 0; P.cool -= dt; P.reload -= dt; vehicles(dt); if (!P.seat) walk(dt);
    sendAcc += dt; if (sendAcc > 0.08) { sendAcc = 0; const f = P.seat ? v.copy(P.fwd).applyQuaternion(P.seat.s.quat) : P.fwd; send({ t: 'move', pos: r3(P.pos), f: r3(f), pi: P.pitch, h: C.hot, an: P.seat ? 0 : P.swim ? 1 : P.climb ? 2 : P.reload > 0 ? 3 : !P.ground ? 4 : 0, on: P.on ? P.on.id : null }); }
    aimAcc += dt; if (aimAcc > 0.05) { aimAcc = 0; findAim(); if (C.build && free()) findGhost(); else ghost = null; view.showGhost(ghost); } if (mouse && free() && !C.build) { const it = C.held(), d = it && ITEMS[it]; if (d && d.gun) shoot(); else if (!P.drive && (!d || (d.tool && !d.tool.link))) swing(); } if (filling && free() && C.held() === 'shovel' && !P.drive) swing(true);
  }
  others(dt); { const h = Math.min(dt, 0.033); P.dipV = (P.dipV || 0) + (-(P.dip || 0) * 170 - (P.dipV || 0) * 19) * h; P.dip = (P.dip || 0) + P.dipV * h; } const e = eye(V()), d = dirNow(V()), up = P.up; if (P.third && P.seat) { const R = P.seat.s.radius * 1.6 + 5; e.addScaledVector(up, 1.5); let k = R; while (k > 2 && P.planet.groundAt(v.copy(e).addScaledVector(d, -k)).gap < 0.5) k -= 0.5; e.addScaledVector(d, -k); } if (P.ground) e.addScaledVector(up, Math.abs(Math.sin(P.bob * 0.5)) * Math.min(P.speed, 7) * 0.006); if (!P.seat) e.addScaledVector(up, P.dip); if (C.me.down) e.addScaledVector(up, -1.2);
  a.crossVectors(d, up).normalize(); b.crossVectors(a, d); view.cam.position.copy(e); view.cam.quaternion.setFromRotationMatrix(m4.makeBasis(a, b, v.copy(d).negate())); view.shake(dt); P.look.multiplyScalar(Math.exp(-dt * 8));
  const alt = P.planet.groundAt(e, G); view.hands(C.held(), dt, { walk: P.bob, speed: P.speed || 0, look: P.look, reload: P.reload > 0 && ITEMS[C.held()] && ITEMS[C.held()].gun ? clamp(1 - P.reload / ITEMS[C.held()].gun.reload, 0.001, 1) : 0, dip: P.dip, air: !P.ground && !P.seat && !P.swim && !P.climb, swim: P.swim, hide: !!(P.drive && !(C.held() && ITEMS[C.held()].gun)) || P.third && P.seat || C.me.down }); view.frame(dt, { planet: P.planet, t: C.t, alt });
  hudAcc += dt; if (hudAcc > 0.1) { hudAcc = 0; hud(); } saveAcc += dt; if (saveAcc > 20) { saveAcc = 0; if (world) saveNow(); send({ t: 'ping', c: performance.now() }); if (C.multi && C.prefs.diag) send({ t: 'diag', fps, ping, err: lastErr }); }
  snd.frame(dt, P, C, G);
}
let shownTip = '';
function hud() {
  $('prompt').textContent = ui.open ? '' : prompt(); ui.bars(); const tp = tip(); if (tp !== shownTip) { shownTip = tp; $('tip').hidden = !tp; $('tip').firstElementChild.textContent = tp; } $('look').hidden = !free() || locked || performance.now() - unlockedAt < 900; const p = P.planet, lt = p.localTime(P.pos, C.t), lines = [`${p.name}, ${String(Math.floor(lt)).padStart(2, '0')}:${String(Math.floor(lt % 1 * 60)).padStart(2, '0')}`]; for (const r of C.raids) { const s = C.structs.get(r.s), l = Math.max(0, r.at - C.t); lines.push(r.on ? `Night raid: ${r.left} robots left` : `Raid on ${s ? 'the garden' : 'a garden'} in ${Math.floor(l / 60)}:${String(Math.floor(l % 60)).padStart(2, '0')}`); }
  for (const o of C.players.values()) if (o.id !== C.id && o.at) { v.copy(o.at).sub(P.pos); const dist = v.length(); v.addScaledVector(P.up, -v.dot(P.up)); const f = P.seat ? w.copy(P.fwd).applyQuaternion(P.seat.s.quat) : w.copy(P.fwd), ang = Math.atan2(v.dot(a.crossVectors(f, P.up)), v.dot(f)); lines.push(`${'↑↗→↘↓↙←↖'[(Math.round(ang / (Math.PI / 4)) + 8) % 8]} ${o.name} ${(o.pl | 0) !== p.index ? 'on the other planet' : `${Math.round(dist)} m`}, ${o.dn ? 'NEEDS HELP' : `${o.hp}%`}`); } $('top').textContent = lines.join('\n'); $('top').className = C.raids.length ? 'bad' : '';
  let vt = ''; const s = P.seat && P.seat.s || (P.on && P.on.kind === 'rocket' ? P.on : null); if (s) { vt = `${Math.round(s.vel.length() * 3.6)} km/h`; if (s.kind === 'rocket') { const R = rocketPower(s), R0 = rooms(s); vt += `\nHeight ${Math.round(p.groundAt(s.pos).clear)} m\nFuel ${Math.round(R.fuel)} / ${R.fuelMax}${R.chMax ? `\nBattery ${Math.round(R.ch)} / ${R.chMax}` : ''}\nLift ${R.twr.toFixed(1)}× weight${R.twr < 1.05 ? ' (too heavy or no fuel)' : ''}\n${R0.leaks ? `NOT SEALED: ${R0.leaks} opening${R0.leaks > 1 ? 's' : ''}` : 'Sealed'}`; if (C.settings.hard) vt += `\nThrottle ${Math.round(P.thr * 100)}%`; if (P.drive) vt += C.settings.hard ? '\nSpace/C throttle, W/S pitch, A/D turn, arrows roll\nG autopilot, V view, E leave' : '\nSpace up, C down, WASD fly, Shift faster\nG autopilot to other planet, V view, E leave'; } else if (P.drive) vt += s.kind === 'car' ? `${s.of('wheel').length ? '' : '\nNo wheels yet'}\nWASD drive, Space brake, V view, E leave` : `${s.of('propeller').length ? '' : '\nNo propeller yet'}\nWASD steer, Space brake, V view, E leave`; } $('veh').textContent = vt;
  $('dbg').textContent = C.debug ? `${VERSION}\n${Math.round(fps)} fps, ${Math.round(ping)} ms\n${view.r.info.render.calls} calls, ${(view.r.info.render.triangles / 1000).toFixed(0)}k tris\npos ${r3(P.pos, 10).join(' ')}\nheight ${G.alt.toFixed(1)}  ground ${G.ground.toFixed(1)}\nground ${P.ground} on ${P.on ? P.on.id : '-'} speed ${P.vel.length().toFixed(1)}\nbuildings ${C.structs.size} robots ${C.robots.size}\nseed ${C.settings.seed}\n${lastErr}` : C.prefs.fps ? `${Math.round(fps)} fps` : '';
}
// Robots are built while nothing much is happening, so the first one to turn up does not cause a stutter.
{ const kinds = Object.keys(BOTS); const next = () => { if (C.id == null) { setTimeout(next, 500); return; } const k = kinds.shift(); if (!k) return; const o = makeRig(k, view.mat); setTimeout(() => { detail(o, true); setTimeout(next, 150); }, 150); }; setTimeout(next, 2500); }
addEventListener('pagehide', () => { if (world) saveNow(); }); window.__game.ready = true; requestAnimationFrame(t => { last = t; frame(t); });
