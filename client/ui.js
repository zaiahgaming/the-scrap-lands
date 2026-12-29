// Panels and heads-up display.
import { ITEMS, PIECES, CATS, TIERS, RECIPES, TECH, TRADES, SENSOR_MODES, SUIT_AIR, pieceCost } from '../shared/data.js';
import { BLOCKS, BLOCK_CATS, makeBlock } from '../shared/program.js';
import { count, canPay } from '../shared/inv.js';
import { pic } from './icons.js';
import { controlsHtml } from './tips.js';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ISSUES = 'https://github.com/zaiahgaming/the-scrap-lands/issues/new';

// Change only what is different, so a button that is being clicked is never swapped for a new one.
function patch(a, b) {
  for (let i = 0; i < b.childNodes.length;) {
    const o = a.childNodes[i], n = b.childNodes[i]; if (!o) { a.append(n.cloneNode(true)); i++; continue; } i++; if (o.isEqualNode(n)) continue;
    if (o.nodeName !== n.nodeName || /^(INPUT|SELECT|TEXTAREA)$/.test(o.nodeName)) { o.replaceWith(n.cloneNode(true)); continue; }
    if (o.nodeType !== 1) { o.data = n.data; continue; }
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name); for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    patch(o, n);
  }
  while (a.childNodes.length > b.childNodes.length) a.lastChild.remove();
}
export class UI {
  constructor(C, api) {
    this.C = C; this.api = api; this.open = null; this.sel = null; this.el = $('panel'); this.cat = 'base'; this.x = null;
    this.el.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [f, ...a] = b.dataset.a.split('|'); this[`do_${f}`](...a, e); });
    this.el.addEventListener('contextmenu', e => { const b = e.target.closest('[data-slot]'); if (b) { e.preventDefault(); const [s, i] = b.dataset.slot.split('|'); this.quick(s, +i); } });
    // Dragging: press on a full slot, move, let go over another. Letting go outside the panel drops the stack.
    let from = null, img = null; const end = () => { if (img) img.remove(); from = img = null; };
    this.el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-slot]'), g = b && b.querySelector('img'); if (e.button || !g || e.shiftKey) return; from = { s: b.dataset.slot.split('|'), src: g.src, x: e.clientX, y: e.clientY }; });
    addEventListener('pointermove', e => { if (!from) return; if (!this.open) { end(); return; } if (!img && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 7) { img = document.createElement('img'); img.id = 'drag'; img.src = from.src; document.body.append(img); this.sel = null; } if (img) img.style.transform = `translate(${e.clientX - 23}px,${e.clientY - 23}px)`; });
    addEventListener('pointerup', e => { if (!img) { from = null; return; } const [s, i] = from.s, at = document.elementFromPoint(e.clientX, e.clientY), b = at && at.closest('[data-slot]'); end(); if (!this.open) return; if (b) { const [t, j] = b.dataset.slot.split('|'); if (s === t && i === j) this.skip = performance.now(); else this.api.ask({ t: 'mv', a: s, b: t, i: +i, j: +j }); } else if (s === 'me' && at && !at.closest('#panel')) this.api.send({ t: 'drop', i: +i }); });
    addEventListener('pointercancel', end); this.el.addEventListener('dragstart', e => e.preventDefault());
    this.el.addEventListener('change', e => { const b = e.target.closest('[data-c]'); if (b) { const [f, ...a] = b.dataset.c.split('|'); this[`set_${f}`](...a, b); } });
  }
  get paused() { return this.open === 'pause' || this.open === 'report'; }
  count(i) { return count(this.C.me.inv, i); }
  cost(c) { return Object.entries(c).map(([i, n]) => `${n} ${ITEMS[i].n.toLowerCase()}`).join(', '); }
  costHtml(c) { return Object.entries(c).map(([i, n]) => { const t = `${n} ${ITEMS[i].n.toLowerCase()}`; const have = this.count(i); return have >= n ? t : `<u>${have}/${t}</u>`; }).join(', '); }
  techName(k) { return TECH[k].n; }
  show(k) { this.open = k; this.el.hidden = false; this.sel = null; this.draw(); }
  close() { this.open = null; this.x = null; this.sel = null; this.el.hidden = true; }
  toast(m, k = '') { const d = document.createElement('div'); d.textContent = m; if (k) d.className = k; const t = $('toasts'); for (const o of t.children) if (o.textContent === m) o.remove(); t.append(d); while (t.children.length > 6) t.firstChild.remove(); setTimeout(() => d.remove(), 6500); }
  chat(m) { const d = document.createElement('div'); if (m.who) { const b = document.createElement('b'); b.textContent = `${m.who}: `; b.style.color = m.c; d.append(b); } d.append(m.m); $('chat').append(d); setTimeout(() => d.remove(), 14000); }
  typeChat(done) { const i = document.createElement('input'); i.maxLength = 160; i.placeholder = 'Say something'; $('chat').append(i); i.focus(); let end = false; const f = t => { if (end) return; end = true; i.remove(); done(t); }; i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') f(i.value); if (e.key === 'Escape') f(''); }; i.onblur = () => f(''); }
  bars() { const m = this.C.me, b = (n, x, c, t = Math.round(x)) => `<div><i style="width:${Math.max(0, Math.min(100, x))}%;background:${c}"></i><span>${n} ${t}</span></div>`; const h = b('Health', m.hp, '#a83f34') + b('Food', m.food, '#a87a2f') + b('Water', m.water, '#33779c') + (m.suit ? b('Suit air', m.suit.air / SUIT_AIR * 100, '#4f9a8b', `${Math.floor(m.suit.air / 60)}:${String(Math.floor(m.suit.air % 60)).padStart(2, '0')}`) : '') + (m.choke > 0 ? b('NO AIR', 100 - m.choke * 4, '#c9502f', '') : ''); if (h !== this.lastBars) $('bars').innerHTML = this.lastBars = h; }
  slot(s, side, i, on) { const g = s && ITEMS[s.i].gun; return `<button class="s ${on ? 'on' : ''} ${this.sel && this.sel[0] === side && this.sel[1] === i ? 'sel' : ''}" data-a="slot|${side}|${i}" data-slot="${side}|${i}" ${s ? `title="${esc(ITEMS[s.i].n)}${ITEMS[s.i].desc ? `. ${esc(ITEMS[s.i].desc)}` : ''}"` : 'aria-label="Empty slot"'}>${s ? `${pic('item', s.i)}<em>${esc(ITEMS[s.i].n)}</em><b>${g ? `${s.d || 0}/${g.mag}` : s.n > 1 ? s.n : ''}</b>` : ''}</button>`; }
  refresh() { const C = this.C; $('hot').innerHTML = C.me.inv.slice(0, 8).map((s, i) => this.slot(s, 'hud', i, i === C.hot)).join(''); const hs = C.me.inv[C.hot]; $('hotname').textContent = hs ? ITEMS[hs.i].n : ''; if (this.open && this.open !== 'prog' && !this.paused) this.draw(); }
  draw() {
    if (!this.open) return; const f = document.activeElement, top = this.el.scrollTop; if (f && this.el.contains(f) && /INPUT|SELECT/.test(f.tagName)) return;
    const h = this[`v_${this.open}`](); if (h === this.last && this.lastOpen === this.open) return; const same = this.lastOpen === this.open; this.last = h; this.lastOpen = this.open; if (same) { const t = document.createElement('div'); t.innerHTML = h; patch(this.el, t); } else this.el.innerHTML = h; this.el.scrollTop = top;
  }
  bagHtml() { const m = this.C.me; return `<div class="inv">${m.inv.map((s, i) => this.slot(s, 'me', i, i === this.C.hot)).join('')}</div><p class="k">Drag things to move them, or outside this window to drop them. The first row is your hotbar.${this.x && this.x.inv ? ' Right-click sends a stack across.' : ''}</p><div class="row"><button data-a="useSel">Use or wear</button><button data-a="half">Move half</button><button data-a="dropSel">Drop</button>${m.suit ? '<button data-a="unsuit">Take off suit</button>' : ''}</div>`; }
  craftHtml() { const C = this.C; return `<div class="list">${RECIPES.map((r, i) => [r, i]).sort((a, b) => !!b[0].top - !!a[0].top).map(([r, i]) => { const lock = r.tech && !C.tech.have.includes(r.tech), at = r.at === 'bench' ? 'Workbench. ' : r.at === 'fire' ? 'Campfire. ' : ''; return `<button data-a="craft|${i}" ${lock || !canPay(C.me.inv, r.cost) ? 'disabled' : ''}>${pic('item', r.out)}${esc(ITEMS[r.out].n)}${r.n > 1 ? ` × ${r.n}` : ''}<small>${lock ? `Needs ${TECH[r.tech].n}` : at + this.costHtml(r.cost)}</small></button>`; }).join('')}</div>`; }

  bag() { this.show('bag'); }
  v_bag() { return `<div class="cols"><div><h2>Backpack</h2>${this.bagHtml()}</div><div><h2>Crafting</h2>${this.craftHtml()}</div></div>`; }
  build(pick) { this.onPick = pick; this.show('build'); }
  v_build() {
    const C = this.C, tierLock = TIERS.map(t => t.tech && !C.tech.have.includes(t.tech)); let h = `<h2>Build</h2><div class="row">${Object.entries(CATS).map(([k, n]) => `<button class="${k === this.cat ? 'cur' : ''}" data-a="cat|${k}">${n}</button>`).join('')}</div>`; if (this.cat === 'base') h += `<div class="row">Material: ${TIERS.map((t, i) => `<button class="${i === C.tier ? 'cur' : ''}" data-a="tier|${i}" ${tierLock[i] ? 'disabled' : ''}>${t.n}${tierLock[i] ? ` (needs ${TECH[t.tech].n})` : ''}</button>`).join('')}</div>`;
    return `${h}<div class="list">${Object.entries(PIECES).filter(([, d]) => d.cat === this.cat).map(([t, d]) => { const lock = d.tech && !C.tech.have.includes(d.tech), c = pieceCost(t, d.units ? C.tier : 0); return `<button data-a="pick|${t}" ${lock ? 'disabled' : ''}>${pic('piece', t, d.units ? C.tier : 0)}${d.n}<small>${lock ? `Needs ${TECH[d.tech].n}` : this.costHtml(c)}</small>${d.desc ? `<small>${esc(d.desc)}</small>` : ''}</button>`; }).join('')}</div>`;
  }
  machine(x) { if (!x) { if (this.x) this.close(); return; } const same = this.x && this.x.p === x.p; this.x = x; if (x.k === 'controller') { if (!same) this.program({ title: 'Program Block', prog: x.prog || [], on: x.on, kind: this.C.structs.get(x.s).kind, save: (prog, on) => this.api.ask({ t: 'prog', s: x.s, p: x.p, prog, on }) }); return; } if (same && this.open === 'mach') this.draw(); else this.show('mach'); }
  v_mach() {
    const x = this.x, d = PIECES[x.k], C = this.C; let h = '';
    if (x.k === 'workbench') return `<div class="cols"><div><h2>Workbench</h2>${this.bagHtml()}</div><div><h2>Crafting</h2>${this.craftHtml()}</div></div>`;
    if (x.k === 'techstation') return `<h2>Shared technology</h2><p class="k">Everyone's materials count toward the same goal. Click one to hand in what you carry.</p><div class="list">${Object.entries(TECH).map(([k, t]) => { const have = C.tech.have.includes(k), g = C.tech.given[k] || {}, need = (t.need || []).filter(n => !C.tech.have.includes(n)); return `<button data-a="tech|${k}" ${have || need.length ? 'disabled' : ''}>${t.n}${have ? ' ✓' : ''}<small>${esc(t.d)}</small><small>${have ? 'Unlocked' : need.length ? `First: ${need.map(n => TECH[n].n).join(', ')}` : Object.entries(t.cost).map(([i, n]) => `${g[i] || 0}/${n} ${ITEMS[i].n.toLowerCase()} (you have ${this.count(i)})`).join('<br>')}</small></button>`; }).join('')}</div>`;
    if (x.inv) h += `<div class="inv">${x.inv.map((s, i) => this.slot(s, 'pc', i)).join('')}</div>`; if (x.pr > 0) h += `<p>Working: ${Math.round(x.pr * 100)}%</p>`; if (x.burn > 0) h += `<p>Fuel burning: ${Math.round(x.burn)} s</p>`;
    if (x.fl) h += Object.entries(x.fl).map(([k, n]) => `<p>${{ water: 'Water', fuel: 'Fuel', o2: 'Air' }[k]}: ${Math.round(n)} / ${d.cap[k]}</p>`).join(''); if (d.store) h += `<p>Charge: ${Math.round(x.ch || 0)} / ${d.store}</p>`; if (x.net) h += `<p>Power made ${x.net[0]}, needed ${x.net[1]}${x.net[3] ? `, stored ${x.net[2]} / ${x.net[3]}` : ''}</p>`; if (d.pow && !x.pw) h += '<p class="bad">Idle: no power, switched off, or nothing to do. Wire it up with a Link Tool.</p>';
    if (x.k === 'sensor') h += `<h3>Signal when</h3>${Object.entries(SENSOR_MODES).map(([k, n]) => `<div class="row"><button class="${(x.cfg && x.cfg.mode || 'player') === k ? 'cur' : ''}" data-a="cfg|${k}">${n}</button></div>`).join('')}`; if (x.k === 'logic') h += `<div class="row">${['and', 'or', 'not'].map(k => `<button class="${(x.cfg && x.cfg.mode || 'and') === k ? 'cur' : ''}" data-a="cfg|${k}">${k.toUpperCase()}</button>`).join('')}</div>`;
    if (x.k === 'crafter') h += `<label>Make <select data-c="recipe"><option value="">Nothing</option>${RECIPES.map((r, i) => r.at === 'fire' || (r.tech && !C.tech.have.includes(r.tech)) ? '' : `<option value="${i}" ${x.cfg && x.cfg.recipe === i ? 'selected' : ''}>${ITEMS[r.out].n} (${this.cost(r.cost)})</option>`).join('')}</select></label>`;
    return `<div class="cols"><div><h2>Backpack</h2>${this.bagHtml()}</div><div><h2>${d.n}</h2>${d.desc ? `<p class="k">${esc(d.desc)}</p>` : ''}${h}</div></div>`;
  }
  trader(id, offers) { this.tr = { id, offers }; this.show('trade'); }
  v_trade() { return `<h2>Trading robot</h2><div class="list">${this.tr.offers.map((o, i) => { const t = TRADES[o]; return `<button data-a="trade|${i}" ${canPay(this.C.me.inv, t.give) ? '' : 'disabled'}>Get ${this.cost(t.get)}<small>for ${this.costHtml(t.give)}</small></button>`; }).join('')}</div>`; }
  bot(b) { this.b = b; this.show('bot'); }
  v_bot() { const b = this.b, C = this.C, got = b.inv.filter(Boolean); return `<h2>${esc(b.name)}</h2><p>Owner: ${esc(b.by)}. Condition ${Math.round(b.hp / 1.6)}%. ${b.on ? 'Running its program.' : 'Following and defending.'}</p><p>Carrying: ${got.length ? got.map(s => `${s.n} ${ITEMS[s.i].n.toLowerCase()}`).join(', ') : 'nothing'}</p><div class="row"><button data-a="botProg" ${b.may ? '' : 'disabled'}>Edit program</button>${b.mine ? '<button data-a="botDo|take">Take items</button>' : ''}<button data-a="botDo|fix">Repair (5 scrap metal)</button>${b.mine ? '<button data-a="botDo|pack">Pack up</button>' : ''}</div>${b.mine && C.multi ? `<h3>Who else may edit the program</h3><div class="row">${[...C.players.values()].filter(p => p.id !== C.id).map(p => `<button class="${b.editors.includes(p.id) ? 'cur' : ''}" data-a="perm|${p.id}">${esc(p.name)}${b.editors.includes(p.id) ? ' ✓' : ''}</button>`).join('') || 'No one else is here'}</div>` : ''}${b.may ? '' : '<p class="k">Its owner has not let you edit the program.</p>'}`; }

  // ---------- Block editor ----------
  program(p) { this.pg = { ...p, prog: structuredClone(p.prog), at: '' }; this.show('prog'); }
  list(path) { let l = this.pg.prog; if (path) for (const s of path.split('.')) { const [i, k] = s.split(':'); l = l[+i][k === 'o' ? 'other' : 'body']; } return l; }
  v_prog() {
    const g = this.pg; const field = (d, val, path, i, n) => d.n ? `<input type="number" step="any" min="${d.n[0]}" max="${d.n[1]}" value="${val}" data-c="arg|${path}|${i}|${n}">` : `<select data-c="arg|${path}|${i}|${n}">${Object.entries(d.o).map(([k, t]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const render = (l, path) => l.map((x, i) => { const d = BLOCKS[x.b], sub = k => `${path ? `${path}.` : ''}${i}:${k}`; const inner = (k, list) => `<div class="in ${g.at === sub(k) ? 'at' : ''}" data-a="at|${sub(k)}">${render(list, sub(k)) || '<span class="k">Click here, then add blocks</span>'}</div>`; return `<div class="blk" style="--c:${BLOCK_CATS[d.c][1]}"><div class="t"><button data-a="bdel|${path}|${i}" aria-label="Remove">×</button><button data-a="bmv|${path}|${i}|1" aria-label="Move down">↓</button><button data-a="bmv|${path}|${i}|-1" aria-label="Move up">↑</button>${esc(d.t).replace(/\{(\d)\}/g, (_, n) => field(d.a[n], x.a[n], path, i, n))}</div>${d.body ? inner('b', x.body) : ''}${d.other ? `else${inner('o', x.other)}` : ''}</div>`; }).join('');
    return `<h2>${esc(g.title)}</h2><p class="k">Click a block to add it to the outlined list. Programs are optional.</p><div class="cols"><div style="width:270px">${Object.entries(BLOCK_CATS).map(([k, [n]]) => { const l = Object.entries(BLOCKS).filter(([, d]) => d.c === k && d.for.includes(g.kind)); return l.length ? `<h3>${n}</h3>${l.map(([b, d]) => `<button class="blk" style="--c:${BLOCK_CATS[k][1]};display:block;width:100%;text-align:left" data-a="badd|${b}">${esc(d.t.replace(/\{\d\}/g, '…'))}${b === 'ifelse' ? ' / else' : ''}</button>`).join('')}` : ''; }).join('')}</div><div><div class="row"><button class="main" data-a="prun|1">Save and run</button><button data-a="prun|">Save and stop</button></div><div class="prog ${g.at === '' ? 'at' : ''}" data-a="at|">${render(g.prog, '') || '<span class="k">Empty program</span>'}</div></div></div>`;
  }
  do_at(p) { if (this.pg.at !== p) { this.pg.at = p; this.draw(); } }
  do_badd(b) { let l; try { l = this.list(this.pg.at); } catch { this.pg.at = ''; l = this.pg.prog; } const x = makeBlock(b); l.push(x); if (x.body) this.pg.at = `${this.pg.at ? `${this.pg.at}.` : ''}${l.length - 1}:b`; this.draw(); }
  do_bdel(p, i) { this.list(p).splice(+i, 1); this.pg.at = ''; this.draw(); }
  do_bmv(p, i, d) { const l = this.list(p), j = +i + +d; if (j >= 0 && j < l.length) { [l[i], l[j]] = [l[j], l[i]]; this.pg.at = ''; this.draw(); } }
  set_arg(p, i, n, el) { const x = this.list(p)[+i], d = BLOCKS[x.b].a[+n]; x.a[+n] = d.n ? Math.min(d.n[1], Math.max(d.n[0], Number(el.value) || 0)) : el.value; }
  do_prun(on) { this.pg.save(this.pg.prog, !!on).then(r => { if (!r.err) { this.toast(on ? 'Program running' : 'Program saved and stopped'); this.api.close(); } }); }
  do_botProg() { const b = this.b; this.program({ title: `${b.name}'s program`, prog: b.prog, kind: 'bot', save: (prog, on) => this.api.ask({ t: 'prog', bot: b.id, prog, on }) }); }
  do_botDo(k) { this.api.ask({ t: 'bot', id: this.b.id, do: k }).then(x => { if (k === 'pack' && !x.err) this.api.close(); else if (x.r) { this.b = x.r; this.draw(); } }); }
  do_perm(id) { this.api.ask({ t: 'bot', id: this.b.id, do: 'perm', who: +id }).then(x => { if (x.r) { this.b = x.r; this.draw(); } }); }

  // ---------- Slots ----------
  quick(side, i) { if (this.x && this.x.inv) this.api.ask({ t: 'mv', a: side, b: side === 'me' ? 'pc' : 'me', i }); }
  do_slot(side, i, e) { i = +i; if (side === 'hud' || performance.now() - (this.skip || -1e9) < 60) return; if (e.shiftKey) { this.quick(side, i); return; } if (!this.sel) { const inv = side === 'me' ? this.C.me.inv : this.x.inv; if (inv[i]) this.sel = [side, i]; } else { const [s, j] = this.sel; this.sel = null; if (s !== side || j !== i) this.api.ask({ t: 'mv', a: s, b: side, i: j, j: i, k: this.splitN }); this.splitN = undefined; } this.draw(); }
  mine() { if (!this.sel || this.sel[0] !== 'me') { this.toast('Click something in your backpack first'); return -1; } return this.sel[1]; }
  do_useSel() { const i = this.mine(); if (i >= 0) { this.api.ask({ t: 'use', i }); this.sel = null; } }
  do_dropSel() { const i = this.mine(); if (i >= 0) { this.api.send({ t: 'drop', i }); this.sel = null; } }
  do_half() { const i = this.mine(); if (i >= 0) { this.splitN = Math.ceil(this.C.me.inv[i].n / 2); this.toast(`Now click where to put ${this.splitN}`); } }
  do_unsuit() { this.api.ask({ t: 'unsuit' }); } do_craft(r) { this.api.ask({ t: 'craft', r: +r }); } do_cat(k) { this.cat = k; this.draw(); } do_tier(i) { this.C.tier = +i; this.draw(); } do_pick(t) { this.onPick(t); } do_tech(k) { this.api.ask({ t: 'give', k }); } do_cfg(m) { this.api.ask({ t: 'cfg', v: m }); } set_recipe(el) { this.api.ask({ t: 'cfg', v: el.value === '' ? null : +el.value }); el.blur(); } do_trade(i) { this.api.ask({ t: 'trade', id: this.tr.id, i: +i }); }

  // ---------- Pause and settings ----------
  pause() { this.show('pause'); }
  v_pause() {
    const p = this.C.prefs, s = this.C.settings, r = (k, n, a, b, st) => `<label class="sl"><span>${n}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${p[k]}" data-c="pref|${k}"><output>${k === 'volume' ? `${Math.round(p[k] * 100)}%` : p[k]}</output></label>`, c = (k, n) => `<label><input type="checkbox" ${p[k] ? 'checked' : ''} data-c="pref|${k}"> ${n}</label>`, w = (k, n) => `<label><input type="checkbox" ${s[k] ? 'checked' : ''} data-c="world|${k}"> ${n}</label>`;
    return `<h2>${this.C.multi ? 'Menu' : 'Paused'}</h2><div class="row"><button class="main" data-a="resume">Back to game</button>${this.C.multi ? '' : '<button data-a="save">Save now</button>'}<button data-a="quit">${this.C.multi ? 'Leave world' : 'Save and quit'}</button><button data-a="report">Report a problem</button></div><div class="cols"><div style="width:300px"><h3>Settings</h3>${r('sens', 'Mouse speed', 0.2, 3, 0.1)}${r('fov', 'Field of view', 60, 105, 1)}${r('volume', 'Sound', 0, 1, 0.05)}<label>Graphics <select data-c="pref|quality">${['auto', 'low', 'medium', 'high'].map(q => `<option value="${q}" ${q === p.quality ? 'selected' : ''}>${q === 'auto' ? 'automatic' : q}</option>`).join('')}</select></label>${c('invert', 'Invert up and down')}${c('shake', 'Camera shake')}${c('tips', 'Tips for new players (H)')}${c('fps', 'Show FPS')}${this.C.multi ? c('diag', 'Share frame rate, ping and errors with the host') : ''}</div><div><h3>Controls</h3>${controlsHtml()}<h3>World: ${esc(s.name)}</h3><p>Seed ${esc(s.seed)}, ${esc(s.size)} planets</p>${this.C.multi ? '<p class="k">Only the host can change world rules.</p>' : w('hard', 'Hard difficulty') + w('raids', 'Robot raids and strikes')}</div></div>`;
  }
  set_pref(k, el) { const p = this.C.prefs; p[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; this.C.applyPrefs(); el.blur(); } set_world(k, el) { this.api.ask({ t: 'set', [k]: el.checked }); el.blur(); }
  do_report() { this.rep = this.api.report(); this.show('report'); const t = this.el.querySelector('textarea'); if (t) t.focus(); }
  v_report() { return `<h2>Report a problem</h2><label>What happened, and what did you expect?<textarea id="note" rows="5" maxlength="1500"></textarea></label><p>This goes with it. Nothing is sent until you send it.</p><pre class="rep">${esc(this.rep)}</pre><div class="row"><button class="main" data-a="repCopy">Copy report</button><a class="btn" href="${esc(ISSUES)}" target="_blank" rel="noopener" data-a="repOpen">Open on GitHub</a><button data-a="repBack">Back</button></div><p class="k">GitHub is public and needs an account. Without one, copy the report and send it to whoever gave you the game.</p>`; }
  repText() { const n = this.el.querySelector('#note').value.trim(); return `${n || '(nothing written)'}\n\n${this.rep}`; }
  async do_repCopy() { const t = this.repText(); try { await navigator.clipboard.writeText(t); this.toast('Report copied'); return; } catch { /* the old way, for frames that refuse */ } const a = document.createElement('textarea'); a.value = t; this.el.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); this.toast(ok ? 'Report copied' : 'This browser would not copy. Select the text and copy it by hand', ok ? '' : 'bad'); }
  do_repOpen(e) { e.target.closest('a').href = `${ISSUES}?title=${encodeURIComponent('Playtest: ')}&body=${encodeURIComponent(this.repText().slice(0, 5000))}`; }
  do_repBack() { this.pause(); }
  do_resume() { this.api.resume(); } do_save() { if (this.api.saveNow()) this.toast('Saved in this browser'); } do_quit() { this.api.leave(); }
}
