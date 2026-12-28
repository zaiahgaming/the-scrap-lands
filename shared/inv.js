// Backpack and container helpers. A slot is null or {i: item, n: count, d: rounds loaded}.
import { ITEMS } from './data.js';

export function give(inv, item, n, from = 0, to = inv.length) {
  const max = ITEMS[item].stack;
  if (max > 1) for (let i = from; i < to && n > 0; i++) { const s = inv[i]; if (s && s.i === item && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; } }
  for (let i = from; i < to && n > 0; i++) if (!inv[i]) { const k = Math.min(n, max); inv[i] = { i: item, n: k }; n -= k; }
  return n; // what did not fit
}
export function room(inv, item) { const max = ITEMS[item].stack; let r = 0; for (const s of inv) r += !s ? max : s.i === item ? max - s.n : 0; return r; }
export function count(inv, item) { let c = 0; for (const s of inv) if (s && s.i === item) c += s.n; return c; }
export function take(inv, item, n) {
  for (let i = inv.length - 1; i >= 0 && n > 0; i--) { const s = inv[i]; if (s && s.i === item) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (s.n <= 0) inv[i] = null; } }
  return n;
}
export const canPay = (inv, cost, k = 1) => Object.entries(cost).every(([i, n]) => count(inv, i) >= n * k);
export const pay = (inv, cost, k = 1) => { for (const i in cost) take(inv, i, cost[i] * k); };
export function roll(table, rnd = Math.random) {
  const out = []; for (const [i, a, b, ch] of table) { if (ch !== undefined && rnd() > ch) continue; out.push([i, a + Math.floor(rnd() * (b - a + 1))]); }
  return out;
}
export const total = inv => inv.reduce((a, s) => a + (s ? s.n : 0), 0);
