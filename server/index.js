// Hosts one shared world. `npm start` and share the address it prints.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { World } from '../shared/world.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
if (arg('help', false)) { console.log('Options: --port 8080 --name "My world" --seed text --size small|medium|large|huge --hard --pvp --noraids --private-builds --players 30 --save name\n--save sandbox starts from the ready-made empire on both planets.'); process.exit(0); }
const port = Number(arg('port', process.env.PORT || 8080)), file = path.join(root, 'saves', `${String(arg('save', 'world')).replace(/[^\w-]/g, '_')}.json`); fs.mkdirSync(path.dirname(file), { recursive: true });
let save = null, salt; if (fs.existsSync(file)) { const d = JSON.parse(fs.readFileSync(file, 'utf8')); save = d.world; salt = d.salt; } else if (arg('save', '') === 'sandbox') { save = (await import('../worlds/sandbox.js')).default; console.log('Starting a new copy of the Sandbox empire.'); } salt ||= crypto.randomBytes(24).toString('hex');
const W = new World(save ? { save, multi: true, maxPlayers: Number(arg('players', 30)) } : { multi: true, maxPlayers: Number(arg('players', 30)), settings: { name: arg('name', 'Scrap Lands world'), seed: arg('seed', ''), size: arg('size', 'medium'), hard: !!arg('hard', false), pvp: !!arg('pvp', false), raids: !arg('noraids', false), open: !arg('private-builds', false) } });
W.onError = e => console.error('World error:', e); W.onDiag = p => { if (p.diag.err) console.log(`[diagnostics] ${p.name}: ${p.diag.fps} fps, ${p.diag.ping} ms, ${p.diag.err}`); };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => {
  const u = decodeURI(new URL(q.url, 'http://x').pathname); if (u === '/info.json') { r.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store', 'access-control-allow-origin': '*' }); r.end(JSON.stringify({ multi: true, name: W.settings.name, players: W.online().length, max: W.maxPlayers })); return; }
  const rel = u === '/' ? 'index.html' : u.slice(1), f = path.join(root, rel); if (!/^(index\.html|(client|shared|vendor)\/[\w.-]+)$/.test(rel) || !fs.existsSync(f)) { r.writeHead(404); r.end('Not found'); return; } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
});
server.on('clientError', (e, s) => s.destroy()); const wss = new WebSocketServer({ server, maxPayload: 256 * 1024, perMessageDeflate: { threshold: 1024 } }), tries = new Map();
wss.on('connection', (ws, q) => {
  const ip = q.socket.remoteAddress; let id = null, busy = false, budget = 200; const bye = err => { ws.send(JSON.stringify({ t: 'refuse', err })); ws.close(); }; const t = setInterval(() => { budget = Math.min(200, budget + 90); }, 1000), late = setTimeout(() => { if (!id) ws.close(); }, 15000);
  ws.on('message', d => {
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; if (id) { if (--budget > 0) W.handle(id, m); return; } if (busy || m.t !== 'hello') return; busy = true;
    const pw = String(m.pw || ''); if (pw.length < 8 || pw.length > 200) return bye('Use a password of 8 characters or more'); const n = (tries.get(ip) || 0) + 1; tries.set(ip, n); if (n > 40) return bye('Too many attempts. Wait a few minutes');
    // Only a slow salted hash is kept, never the password.
    crypto.scrypt(pw, salt, 32, (e, key) => { if (e || ws.readyState !== 1) return; const r = W.join(x => { if (ws.readyState === 1 && (x.t !== 'snap' || ws.bufferedAmount < 2e5)) ws.send(JSON.stringify(x)); }, { key: key.toString('hex'), name: m.name }); if (r.err) return bye(r.err); id = r.id; console.log(`${W.players.get(id).name} joined (${W.online().length} online)`); });
  });
  ws.on('close', () => { clearInterval(t); clearTimeout(late); if (id) { W.leave(id); store(); } }); ws.on('error', () => ws.close());
}); setInterval(() => tries.clear(), 300000).unref();
function store() { const tmp = `${file}.tmp`; fs.writeFileSync(tmp, JSON.stringify({ salt, world: W.save() }), { mode: 0o600 }); fs.renameSync(tmp, file); }
let last = performance.now(), slow = 0; setInterval(() => { const n = performance.now(), dt = Math.min(0.25, (n - last) / 1000); last = n; if (!W.online().length) return; const a = performance.now(); W.tick(dt); slow = Math.max(slow * 0.99, performance.now() - a); server.tickMs = slow; }, 50); setInterval(store, 60000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { store(); process.exit(0); });
server.listen(port, () => { console.log(`${W.settings.name} (seed ${W.settings.seed}) is ready.\n  This computer: http://localhost:${port}`); for (const l of Object.values(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) console.log(`  Same network:  http://${i.address}:${port}`); console.log('For the internet, forward this port or use a tunnel. Ctrl+C saves and stops.'); });
