// Last One Up: serves the game and runs its online rooms. One small Node process does both.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 3000, MAX = 10, HOLD = 12000, PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.css': 'text/css' };

/* ---- the game's files ---- */
const files = new Map();
(function read(dir, at) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) read(p, at + f.name + '/'); else { const body = fs.readFileSync(p); files.set(at + f.name, { type: TYPES[path.extname(f.name)] || 'application/octet-stream', body, gz: zlib.gzipSync(body), tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' }); } } })(PUB, '/');
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (p === '/health') { r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, players: people.size, rooms: rooms.size - 1 })); return; }
  const f = files.get(p === '/' ? '/index.html' : p); if (!f) { r.writeHead(404).end('not here'); return; }
  const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h).end(); return; }
  if (/gzip/.test(q.headers['accept-encoding'] || '')) { r.writeHead(200, { ...h, 'content-encoding': 'gzip' }).end(f.gz); } else r.writeHead(200, h).end(f.body);
});

/* ---- rooms ---- */
const people = new Map(), rooms = new Map([['', new Map()]]);      // room '' is the lobby. a room maps a person's id to what they last sent
const name = r => typeof r === 'string' && /^[a-z0-9-]{0,24}$/.test(r) ? r : null;
const tell = (p, m) => { if (p?.ws?.readyState === 1) p.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const all = (room, m, not) => { const s = JSON.stringify(m); for (const id of rooms.get(room)?.keys() || []) if (id !== not) tell(people.get(id), s); };
function enter(p, room) { if (!rooms.has(room)) rooms.set(room, new Map()); const R = rooms.get(room); if (room && !R.has(p.id) && R.size >= MAX) return false; if (!R.has(p.id)) R.set(p.id, {}); p.rooms.add(room); tell(p, { t: 'room', room, peers: Object.fromEntries(R) }); all(room, { t: 'in', room, id: p.id }, p.id); return true; }
function exit(p, room) { const R = rooms.get(room); p.rooms.delete(room); if (!R?.delete(p.id)) return; all(room, { t: 'out', room, id: p.id }); if (room && !R.size) rooms.delete(room); }

const wss = new WebSocketServer({ server, path: '/play', maxPayload: 24576 });
wss.on('connection', ws => {
  let p = null, budget = 90, last = Date.now(); ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  ws.on('message', raw => {
    const now = Date.now(); budget = Math.min(180, budget + (now - last) * .09); last = now; if (--budget < 0) return;         // about 90 messages a second is plenty
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (!p) { if (m.t !== 'hi') return; const old = typeof m.key === 'string' ? [...people.values()].find(q => q.key === m.key) : null;      // same player back after a dropped line
      if (old) { p = old; clearTimeout(p.bye); const was = p.ws; p.ws = ws; if (was !== ws) was?.close(); } else { p = { id: crypto.randomBytes(8).toString('hex'), key: crypto.randomBytes(16).toString('hex'), ws, rooms: new Set() }; people.set(p.id, p); }
      tell(p, { t: 'you', id: p.id, key: p.key, back: !!old }); if (!p.rooms.has('')) enter(p, ''); else for (const r of p.rooms) tell(p, { t: 'room', room: r, peers: Object.fromEntries(rooms.get(r) || []) }); return; }
    if (p.ws !== ws) return;
    if (m.t === 'join') { const r = name(m.room); if (!r) return; if (p.rooms.size > 4) return; tell(p, { t: 'joined', room: r, ok: enter(p, r) }); }
    else if (m.t === 'leave') { const r = name(m.room); if (r) exit(p, r); }
    else if (m.t === 'p') { const r = name(m.room), R = r !== null && rooms.get(r); if (!R?.has(p.id) || !m.d || typeof m.d !== 'object' || raw.length > 5000) return; R.set(p.id, m.d); all(r, { t: 'p', room: r, id: p.id, d: m.d }, p.id); }
    else if (m.t === 'sig') { const o = people.get(m.to); if (o && [...p.rooms].some(r => r && o.rooms.has(r))) tell(o, { t: 'sig', from: p.id, d: m.d }); }   // voice chat set-up, only between people in the same room
  });
  ws.on('close', () => { if (p && p.ws === ws) p.bye = setTimeout(() => { for (const r of [...p.rooms]) exit(p, r); people.delete(p.id); }, HOLD); });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);
server.listen(PORT, () => console.log('Last One Up is on port ' + PORT));
