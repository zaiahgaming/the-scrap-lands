// Draws buildings and vehicles. A building is cut into blocks of a few cells. Each block is modelled in full close by, plainer further
// off and as bare boxes in the distance, and only the block that changed is made again. That is what lets a city stand.
import * as T from 'three';
import { UP } from '../shared/planet.js';
import { pieceLocal, pieceBoxes } from '../shared/structure.js';
import { S, H, PIECES } from '../shared/data.js';
import { Geo, piece as pieceModel, MOVE, mover, stamp, merge } from './models.js';
import { glow, fireHalo, lampHalo } from './rigs.js';

const CELLS = 5, FAR = 140, L = {}, m4 = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), v = new T.Vector3(), eye = new T.Vector3();
const boxes = new Map(), FULL = { windmill: 1, solar: 1 };
// A piece as the plain boxes that stop you walking through it, in its own average colour.
function block(p) {
  if (FULL[p.t]) return stamp(p, true); const k = `${p.t}|${p.m | 0}`; let s = boxes.get(k); if (s) return s;
  const like = stamp({ t: p.t, m: p.m, st: {} }, true), c = [0, 0, 0], g = []; for (let i = 0; i < like.c.length; i++) c[i % 3] += like.c[i] / like.n;
  const fake = { t: p.t, m: p.m, x: 0, y: 0, z: 0, d: 0, r: 0, p: [0, 0, 0], st: {} }; pieceLocal(fake, L); const back = new T.Matrix4().compose(L.pos, new T.Quaternion().setFromAxisAngle(UP, L.yaw), one).invert();
  for (const b of pieceBoxes(fake, true)) { const deep = p.t === 'foundation', a = new T.BoxGeometry(b.h.x * 2, deep ? 3.2 : b.h.y * 2, b.h.z * 2).toNonIndexed(); if (b.q) a.applyQuaternion(b.q); a.translate(b.c.x, deep ? -1.6 : b.c.y, b.c.z).applyMatrix4(back); g.push(a); }
  if (p.t === 'window') g.push(new T.BoxGeometry(1.7, 1.3, 0.3).toNonIndexed().translate(0, 1.55, 0)); // a dark pane, or a far tower looks blank
  const n = g.reduce((x, a) => x + a.attributes.position.count, 0); s = { n, p: new Float32Array(n * 3), nm: new Float32Array(n * 3), c: new Float32Array(n * 3), s: new Float32Array(n * 4) }; let o = 0;
  for (const a of g) { s.p.set(a.attributes.position.array, o * 3); s.nm.set(a.attributes.normal.array, o * 3); o += a.attributes.position.count; } const pane = p.t === 'window' ? n - 36 : n; for (let i = 0; i < n; i++) { s.c.set(i < pane ? c : [0.045, 0.075, 0.09], i * 3); s.s.set([like.s[0], s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2]], i * 4); }
  boxes.set(k, s); return s;
}
const place = p => { pieceLocal(p, L); return m4.compose(L.pos, q.setFromAxisAngle(UP, L.yaw), one); };
const burns = p => p.t === 'campfire' || p.t === 'furnace', light = p => p.st && (p.st.lit || (p.st.w && burns(p)));
const lamp = p => { pieceLocal(p, L); const at = L.pos.clone(); at.y += p.t === 'lamp' ? 1.35 : 0.7; return [at, p.t === 'lamp' ? 20 : 15, p.t === 'lamp' ? '#ffdf9e' : '#ff8a3a', p.t === 'lamp' ? 1.5 : burns(p) ? 1.9 : 0]; };
const shine = (g, l) => { if (!l[3]) return; const h = glow(l[3], l[2] === '#ffdf9e' ? lampHalo : fireHalo); h.position.copy(l[0]); g.add(h); };
const empty = g => { for (const c of [...g.children]) { g.remove(c); if (c.geometry && !c.userData.keep && !c.isSprite) c.geometry.dispose(); } };

function build(view, o, c, lod) {
  empty(c.g); c.lod = lod; c.stale = false; c.movers = []; c.lit = []; const put = [], gl = new Geo();
  for (const p of c.ps) {
    place(p); put.push([lod === 2 ? block(p) : stamp(p, lod === 1), m4.clone()]);
    if (MOVE[p.t] && (lod < 2 || p.t === 'windmill')) { const m = view.solid(view.geos[`mv:${p.t}:${p.m | 0}`] ||= mover(p)); m.userData.keep = true; m.rotation.order = 'YXZ'; c.g.add(m); c.movers.push({ m, p, yaw: L.yaw, at: L.pos.clone().add(v.fromArray(MOVE[p.t].at).applyAxisAngle(UP, L.yaw)) }); }
    if (p.t === 'window' && lod < 2) { gl.m.copy(m4); gl.box(1.7, 1.3, 0.03, '#ffffff', 0, 1.55, 0); }
    if (light(p)) { const l = lamp(p); c.lit.push(l); shine(c.g, l); }
  }
  if (put.length) c.g.add(view.solid(merge(put))); if (gl.p.length) { const m = new T.Mesh(gl.done(), view.glass); m.renderOrder = 3; c.g.add(m); }
  o.sum = true;
}

function regroup(view, s, o) {
  if (!s.mobile && o.size !== s.pieces.size) { o.size = s.pieces.size; view.dirty = true; } o.rev = s.rev; const groups = new Map(), loose = []; let shape = '', lit = '';
  for (const p of s.pieces.values()) {
    if (p.t === 'wheel' || PIECES[p.t].slot === 'under') loose.push(p); shape += `${p.id}.${p.m | 0},`; if (light(p)) lit += `${p.id},`; if (p.t === 'wheel') continue;
    pieceLocal(p, L); const k = `${Math.round(L.pos.x / S / CELLS)},${Math.floor((L.pos.y + 0.1) / H / CELLS)},${Math.round(L.pos.z / S / CELLS)}`; let l = groups.get(k); if (!l) groups.set(k, l = []); l.push(p);
  }
  if (o.shape !== shape) { o.shape = shape; o.farOld = true; } if (o.litSig !== lit) { o.litSig = lit; o.glowOld = true; }
  for (const [k, c] of o.parts) if (!groups.has(k)) { empty(c.g); o.g.remove(c.g); o.parts.delete(k); o.sum = true; }
  for (const [k, ps] of groups) {
    const sig = ps.map(p => `${p.id}.${p.m | 0}${p.st ? JSON.stringify(p.st) : ''}`).join(); let c = o.parts.get(k); if (!c) { c = { g: new T.Group(), movers: [], lit: [], mid: new T.Vector3() }; o.parts.set(k, c); o.g.add(c.g); }
    if (c.sig === sig) continue; c.sig = sig; c.ps = ps; c.stale = true; const b = new T.Box3(); for (const p of ps) { pieceLocal(p, L); b.expandByPoint(L.pos); } b.getCenter(c.mid); c.rad = b.max.distanceTo(b.min) / 2 + 1.5;
  }
  const run = loose.map(p => p.id).join(); if (o.run !== run) { // wheels and rocket flames
    o.run = run; empty(o.own); o.wheels = []; o.flames = [];
    for (const p of loose) { pieceLocal(p, L); if (p.t === 'wheel') { const wg = new Geo(); pieceModel(wg, p); const m = view.solid(wg.done()); m.position.copy(L.pos); o.own.add(m); o.wheels.push([m, p]); } else { const m = view.flame(); m.position.copy(L.pos).y -= 1; o.own.add(m); o.flames.push(m); } }
  }
}

export function drawBuild(view, s) {
  let o = view.structs.get(s.id); if (!o) { o = { g: new T.Group(), own: new T.Group(), farG: new T.Group(), glowG: new T.Group(), parts: new Map(), rev: -1, wheels: [], flames: [], movers: [], lit: [], door: {}, aim: {} }; o.g.add(o.own, o.farG); o.farG.add(o.glowG); view.scene.add(o.g); view.structs.set(s.id, o); }
  if (o.q !== view.q) { o.q = view.q; for (const c of o.parts.values()) c.stale = true; } if (o.rev !== s.rev) regroup(view, s, o);
  o.g.position.copy(s.pos); o.g.quaternion.copy(s.quat); s.toLocal(view.cam.position, eye); const gap = eye.length() - s.radius, far = gap > (o.far ? FAR - 15 : FAR);
  if (far !== o.far) { o.far = far; o.farG.visible = far; if (far) for (const c of o.parts.values()) { empty(c.g); c.lod = undefined; c.movers = []; c.lit = []; } o.sum = true; }
  if (far) {
    if (o.farOld) { o.farOld = false; if (o.farM) { o.farG.remove(o.farM); o.farM.geometry.dispose(); } const put = []; for (const p of s.pieces.values()) if (p.t !== 'wheel') { place(p); put.push([block(p), m4.clone()]); } o.farM = view.solid(merge(put)); o.farM.castShadow = false; o.farG.add(o.farM); }
    if (o.glowOld) { o.glowOld = false; empty(o.glowG); for (const p of s.pieces.values()) if (light(p)) shine(o.glowG, lamp(p)); }
  } else {
    const low = view.q === 'low', small = s.pieces.size < 90; if (view.told !== view.now) { view.told = view.now; view.spare = 2; }
    for (const c of o.parts.values()) {
      const d = eye.distanceTo(c.mid) - c.rad, lim = low ? [-99, 30] : [14, 55]; let want = d < lim[0] ? 0 : d < lim[1] ? 1 : 2; if (c.lod < want && d < lim[c.lod] * 1.3) want = c.lod;
      if (c.lod === undefined) build(view, o, c, small ? want : 2); else if (c.stale) build(view, o, c, want); else if (c.lod !== want && view.spare > 0) { view.spare--; build(view, o, c, want); }
    }
  }
  if (o.sum) { o.sum = false; o.movers = []; o.lit = []; for (const c of o.parts.values()) { o.movers.push(...c.movers); o.lit.push(...c.lit); } }
  return o;
}
