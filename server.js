// Last One Up: serves the game and runs its online rooms. One small Node process does both.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 3000, MAX = 10, HOLD = 12000, PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.css': 'text/css' };

/* ---- moderators ----
   Everyone has their own player ID. It is on the NAME page of the computer in the stump.
   In Render, open the Environment tab and add  MODS = K7Q2XM4P, 9FHT3WAC   (the IDs of whoever should be a mod)
   A spare way in, if someone loses their ID: add a name and a secret, like  max:somethinglong1 , and they type MOD on the computer, then the secret.
   An ID is safe to share. It is worked out from a secret that never leaves that player's own headset, so knowing the ID doesn't let anyone pretend. */
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20), sha = s => crypto.createHash('sha256').update(s).digest();
const LIST = (process.env.MODS || process.env.MOD_CODES || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean), IDS = new Set(LIST.filter(x => !x.includes(':')).map(clean));
const pidOf = dev => dev.length < 16 ? '' : [...sha('luo-id ' + dev)].slice(0, 8).map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b & 31]).join('');
const MODS = LIST.filter(x => x.includes(':')).map(x => { const [a, b] = x.split(':'); return { name: clean(a), code: clean(b) }; }).filter(m => { if (m.code && m.code.length < 6) console.log(`The mod code for ${m.name} is too short, so it is off. Use 6 or more letters and numbers.`); return m.code.length >= 6; }).map(m => ({ name: m.name, h: sha(m.code) }));
// always mods, whatever is set on Render: the owner first, then his friend. the codes are only here as fingerprints, so nobody can read them out of this file
const HOME = process.env.NO_HOME ? { ids: [], codes: [] } : { ids: ['TFKY37UH', 'C6RX9H95'], codes: ['0d0375edf8f81eb0024f953e9f0ffbf05dad239a75477531f99a3ce5879aec82', '3f64f646196dc15dd3ac8a35053786c7dadfc586be35ee21da40e6f4966ddd8c'] };
HOME.ids.forEach(i => IDS.add(i)); HOME.codes.forEach((h, i) => MODS.push({ name: i ? 'FRIEND' : 'OWNER', h: Buffer.from(h, 'hex'), boss: !i }));
const isBoss = (pid, m) => HOME.ids.length ? pid === HOME.ids[0] || !!m?.boss : !!LIST[0] && (LIST[0].includes(':') ? !!m && m === MODS[0] : clean(LIST[0]) === pid);
const modFor = c => { const h = sha(clean(c)); let hit = null; for (const m of MODS) if (crypto.timingSafeEqual(h, m.h)) hit = m; return hit; };
const BANFILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bans.json'); let bans = []; try { bans = JSON.parse(fs.readFileSync(BANFILE, 'utf8')); } catch { }
const saveBans = () => fs.writeFile(BANFILE, JSON.stringify(bans), () => {}), banned = (dev, ip, mod) => bans.some(b => (dev && b.dev === dev) || (!mod && b.ip && b.ip === ip));
/* ---- people the owner made a mod, for a while or for good ----
   kept in three places, because this server's disk is wiped whenever it restarts: here, on the owner's headset (he sends it back when he comes on),
   and as a signed slip on the headset of whoever got it */
const MODFILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'mods.json'); let kept = {}; try { kept = JSON.parse(fs.readFileSync(MODFILE, 'utf8')); } catch { } const grants = new Map(Object.entries(kept.list || {})), SECRET = process.env.MOD_SECRET || process.env.RENDER_SERVICE_ID || (kept.key ||= crypto.randomBytes(24).toString('hex')), KEY = sha('luo-mods ' + SECRET);
const saveMods = () => fs.writeFile(MODFILE, JSON.stringify({ key: kept.key, list: Object.fromEntries(grants) }), () => {});
const sign = (pid, until, at) => crypto.createHmac('sha256', KEY).update(pid + '|' + until + '|' + at).digest('hex').slice(0, 40), slip = pid => { const g = grants.get(pid); return g && !g.off ? [g.until, g.at, sign(pid, g.until, g.at)].join('.') : null; };
const good = g => !!g && !g.off && (!g.until || g.until > Date.now());
function takeSlip(pid, s) { const [u, a, h] = String(s || '').split('.'), until = +u, at = +a; if (!pid || !h || !Number.isFinite(until) || !Number.isFinite(at)) return; const w = Buffer.from(sign(pid, until, at)), x = Buffer.from(h); if (w.length !== x.length || !crypto.timingSafeEqual(w, x)) return; const g = grants.get(pid); if (!g || g.at < at) { grants.set(pid, { until, at, name: g?.name || '' }); saveMods(); } }
const ownerId = pid => HOME.ids.length ? pid === HOME.ids[0] : !!LIST[0] && !LIST[0].includes(':') && clean(LIST[0]) === pid;
// is he one right now? the owner's word beats everything else
const rights = p => { p.own = isBoss(p.pid, p.via) || ownerId(p.pid); const g = grants.get(p.pid); p.mod = p.own || !p.quiet && !(g && g.off) && (!!p.via || !!p.pid && IDS.has(p.pid) || good(g)); return p.mod; };
const modMsg = (p, more = {}) => { const g = grants.get(p.pid), timed = p.mod && !p.own && !p.via && !IDS.has(p.pid) && good(g); return { t: 'mod', ok: p.mod, own: p.own, bans: bans.length, ...(timed ? { until: g.until ? g.until - Date.now() : 0, slip: slip(p.pid) } : {}), ...more }; };
const modList = () => { const l = [...grants].map(([pid, g]) => ({ pid, name: g.name, left: g.until ? g.until - Date.now() : 0, until: g.until, at: g.at, off: g.off ? 1 : 0, on: [...people.values()].some(q => q.pid === pid) })); for (const i of IDS) if (!ownerId(i) && !grants.has(i)) l.push({ pid: i, name: '', left: 0, until: 0, at: 0, off: 0, base: 1, on: [...people.values()].some(q => q.pid === i) }); return l; };
const tellOwner = () => { for (const q of people.values()) if (q.own) tell(q, { t: 'mods', list: modList() }); };
const wrong = new Map(), tooMany = ip => { const w = wrong.get(ip); return w && w.n >= 6 && Date.now() - w.t < 600000; }, miss = ip => { const w = wrong.get(ip); if (!w || Date.now() - w.t > 600000) wrong.set(ip, { n: 1, t: Date.now() }); else w.n++; };
const EVENTS = { low: 90000, hunt: 60000, dark: 60000, heads: 120000, freeze: 10000, bring: 0, fog: 60000, rain: 60000, quake: 15000, day: 60000, party: 45000 };
const ZAPS = new Set(['scare0', 'scare1', 'scare2', 'scare3', 'launch', 'blind', 'ice', 'arm', 'drop', 'caps']);      // things a mod can do to one player, or to everybody else at once

/* ---- the Quest app ---- */
const APP = { package: 'com.lastoneup.vr', print: 'D5:D3:95:DD:F4:77:00:AF:64:0E:2D:99:B7:1B:09:3B:8F:A5:DB:86:B3:6F:84:E1:13:35:ED:79:AE:70:2D:63' };

/* ---- the game's files ---- */
const files = new Map();
(function read(dir, at) { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) read(p, at + f.name + '/'); else { const body = fs.readFileSync(p); files.set(at + f.name, { type: TYPES[path.extname(f.name)] || 'application/octet-stream', body, gz: zlib.gzipSync(body), tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' }); } } })(PUB, '/');
const put = (at, type, text) => { const body = Buffer.from(text); files.set(at, { type, body, gz: zlib.gzipSync(body), tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' }); };
put('/.well-known/assetlinks.json', 'application/json', JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP.package, sha256_cert_fingerprints: [APP.print] } }]));
{ // keeps a copy of the game on the headset, so it opens even while this server is still waking up
  const list = [...files.keys()].filter(f => !f.startsWith('/.well-known')), ver = crypto.createHash('sha1').update(list.map(f => files.get(f).tag).join()).digest('hex').slice(0, 10);
  put('/sw.js', 'text/javascript; charset=utf-8', `const V='luo-${ver}',L=${JSON.stringify(list)};
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(L.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data==='go')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;const p=u.pathname==='/'?'/index.html':u.pathname;if(!L.includes(p))return;e.respondWith(caches.open(V).then(c=>c.match(p)).then(r=>r||fetch(e.request)))});`); }
const server = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (p === '/health') { r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, players: people.size, rooms: rooms.size - 1 })); return; }
  const f = files.get(p === '/' ? '/index.html' : p); if (!f) { r.writeHead(404).end('not here'); return; }
  const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h).end(); return; }
  if (/gzip/.test(q.headers['accept-encoding'] || '')) { r.writeHead(200, { ...h, 'content-encoding': 'gzip' }).end(f.gz); } else r.writeHead(200, h).end(f.body);
});

/* ---- rooms ---- */
const people = new Map(), rooms = new Map([['', new Map()]]);      // room '' is the lobby. a room maps a person's id to what they last sent
const evs = new Map(), barred = new Map();      // what a mod has running in each room, and who was kicked from where
const evNow = room => Object.entries(evs.get(room) || {}).filter(([, t]) => t > Date.now()).map(([k, t]) => ({ t: 'ev', room, k, left: t - Date.now() }));
const name = r => typeof r === 'string' && /^[a-z0-9-]{0,24}$/.test(r) ? r : null;
const tell = (p, m) => { if (p?.ws?.readyState === 1) p.ws.send(typeof m === 'string' ? m : JSON.stringify(m)); };
const all = (room, m, not) => { const s = JSON.stringify(m); for (const id of rooms.get(room)?.keys() || []) if (id !== not) tell(people.get(id), s); };
function enter(p, room) { if (!rooms.has(room)) rooms.set(room, new Map()); const R = rooms.get(room); if (room && !R.has(p.id) && R.size >= MAX && !p.own) return false; if (!R.has(p.id)) R.set(p.id, {}); p.rooms.add(room); tell(p, { t: 'room', room, peers: Object.fromEntries(R) }); for (const e of evNow(room)) tell(p, e); all(room, { t: 'in', room, id: p.id }, p.id); return true; }
function exit(p, room) { const R = rooms.get(room); p.rooms.delete(room); if (!R?.delete(p.id)) return; all(room, { t: 'out', room, id: p.id }); if (room && !R.size) { rooms.delete(room); evs.delete(room); for (const k of barred.keys()) if (k.startsWith(room + '|')) barred.delete(k); } }

const wss = new WebSocketServer({ server, path: '/play', maxPayload: 24576 });
wss.on('connection', (ws, rq) => {
  const ip = String(rq.headers['cf-connecting-ip'] || rq.headers['x-forwarded-for']?.split(',')[0] || rq.socket.remoteAddress || '').trim();
  let p = null, budget = 90, last = Date.now(); ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  ws.on('message', raw => {
    const now = Date.now(); budget = Math.min(180, budget + (now - last) * .09); last = now; if (--budget < 0) return;         // about 90 messages a second is plenty
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (!p) { if (m.t !== 'hi') return; const dev = typeof m.dev === 'string' ? m.dev.slice(0, 40) : '', mod = m.code && !tooMany(ip) ? modFor(m.code) : null; if (m.code && !mod) miss(ip);
      const pid = pidOf(dev); if (m.slip) takeSlip(pid, m.slip); const now_ = { pid, via: mod }; rights(now_);
      if (!now_.own && banned(dev, ip, now_.mod)) { ws.send(JSON.stringify({ t: 'kicked', ban: true })); ws.close(); return; }
      const old = typeof m.key === 'string' ? [...people.values()].find(q => q.key === m.key) : null;      // same player back after a dropped line
      if (old) { p = old; clearTimeout(p.bye); const was = p.ws; p.ws = ws; if (was !== ws) was?.close(); } else { p = { id: crypto.randomBytes(8).toString('hex'), key: crypto.randomBytes(16).toString('hex'), ws, rooms: new Set() }; people.set(p.id, p); }
      p.dev = dev; p.ip = ip; p.pid = pid; p.via = mod; p.quiet = false; rights(p);
      tell(p, { t: 'you', id: p.id, key: p.key, back: !!old, pid }); if (m.code || m.slip || p.mod) tell(p, modMsg(p, p.mod ? {} : { slip: null })); if (p.own) tell(p, { t: 'mods', list: modList() }); if (!p.rooms.has('')) enter(p, ''); else for (const r of p.rooms) tell(p, { t: 'room', room: r, peers: Object.fromEntries(rooms.get(r) || []) }); return; }
    if (p.ws !== ws) return;
    if (m.t === 'join') { const r = name(m.room); if (!r) return; if (p.rooms.size > 4) return; if (!p.own && barred.get(r + '|' + p.dev) > Date.now()) { tell(p, { t: 'joined', room: r, ok: false, why: 'kicked' }); return; } tell(p, { t: 'joined', room: r, ok: enter(p, r) }); }
    else if (m.t === 'leave') { const r = name(m.room); if (r) exit(p, r); }
    else if (m.t === 'p') { const r = name(m.room), R = r !== null && rooms.get(r); if (!R?.has(p.id) || !m.d || typeof m.d !== 'object' || raw.length > 5000) return; if (r) { if (p.mod) { m.d.md = p.own ? 2 : 1; if (!p.own && m.d.bd) m.d.bd = 1; } else { delete m.d.md; delete m.d.hm; delete m.d.bd; delete m.d.gh; } } R.set(p.id, m.d); all(r, { t: 'p', room: r, id: p.id, d: m.d }, p.id); }
    else if (m.t === 'mod') { if (tooMany(ip)) { tell(p, { t: 'mod', ok: false, wait: true }); return; } const w = modFor(m.code); if (!w) miss(ip); if (w) p.via = w; p.quiet = false; rights(p); tell(p, modMsg(p)); if (p.own) tell(p, { t: 'mods', list: modList() }); if (w) console.log(w.name + ' is on as a mod'); }
    else if (m.t === 'unmod') { p.quiet = true; p.via = null; rights(p); }
    else if (m.t === 'grant') { if (!p.own) return; const o = m.id ? people.get(m.id) : null, pid = o ? o.pid : clean(m.pid), ms = +m.ms; if (!pid || pid.length !== 8 || !Number.isFinite(ms) || ms > 4e11 || pid === p.pid || o?.own || ownerId(pid)) return; const nm = o ? clean([...o.rooms].map(r => r && rooms.get(r)?.get(o.id)?.n).find(Boolean)).slice(0, 12) : grants.get(pid)?.name || ''; grants.delete(pid); grants.set(pid, ms < 0 ? { until: 0, at: now, name: nm, off: 1 } : { until: ms ? now + ms : 0, at: now, name: nm }); while (grants.size > 300) grants.delete(grants.keys().next().value); saveMods();
      for (const q of people.values()) if (q.pid === pid) { const was = q.mod; if (ms >= 0) q.quiet = false; else if (q.via) q.via = null; rights(q); tell(q, modMsg(q, q.mod ? { news: 'on' } : { slip: null, news: was ? 'off' : undefined })); } tellOwner(); }
    else if (m.t === 'mods') { if (!p.own) return; let ch = false; for (const g of Array.isArray(m.list) ? m.list.slice(0, 300) : []) { const pid = clean(g?.pid), at = +g?.at, until = +g?.until; if (pid.length !== 8 || !(at > 0) || at > now + 6e4 || !Number.isFinite(until) || ownerId(pid) || (grants.get(pid)?.at || 0) >= at) { const g0 = grants.get(pid); if (g0 && !g0.name && g0.at === at && pid.length === 8) { g0.name = clean(g.name).slice(0, 12); ch = true; } continue; } grants.set(pid, { until, at, name: clean(g.name).slice(0, 12), ...(g.off ? { off: 1 } : {}) }); ch = true; } if (ch) { saveMods(); for (const q of people.values()) if (q !== p) { const was = q.mod; if (rights(q) !== was) tell(q, modMsg(q, q.mod ? { news: 'on' } : { slip: null, news: 'off' })); } } tellOwner(); }
    else if (m.t === 'strike') { const o = people.get(m.id), r = [...p.rooms].find(r => r && o?.rooms.has(r)); if (!p.mod || !o || o === p || o.own || o.mod && !p.own || !r) return; all(r, { t: 'bonk', room: r, id: o.id, by: p.id, ban: !!m.ban });
      if (m.ban && o.mod && o.pid) { grants.delete(o.pid); grants.set(o.pid, { until: 0, at: now, name: clean(rooms.get(r)?.get(o.id)?.n).slice(0, 12), off: 1 }); saveMods(); tell(o, { t: 'mod', ok: false, own: false, bans: 0, slip: null }); setTimeout(tellOwner, 50); }
      if (m.ban) { const shared = [...people.values()].some(q => q !== o && q.mod && q.ip === o.ip); bans.push({ dev: o.dev, ip: shared ? '' : o.ip, name: clean(rooms.get(r)?.get(o.id)?.n).slice(0, 12), at: Date.now() }); bans = bans.slice(-500); saveBans(); for (const q of people.values()) if (q.mod) tell(q, modMsg(q)); } else barred.set(r + '|' + o.dev, Date.now() + 300000);
      for (const x of [...o.rooms]) exit(o, x); tell(o, { t: 'kicked', ban: !!m.ban }); people.delete(o.id); o.ws?.close(); }      // either way they are out of the whole game
    else if (m.t === 'fling') { const o = people.get(m.id), r = [...p.rooms].find(r => r && o?.rooms.has(r)); if (!p.mod || !o || !r || o.own && o !== p || !Array.isArray(m.v) || m.v.length !== 3 || !m.v.every(Number.isFinite)) return; const l = Math.hypot(...m.v), k = l > 28 ? 28 / l : 1; tell(o, { t: 'fling', v: m.v.map(x => x * k) }); }
    else if (m.t === 'zap') { const r = [...p.rooms].find(r => r); if (!p.mod || !r || !ZAPS.has(m.k) || m.k === 'arm' && !p.own || now - (p.zapAt || 0) < 250) return; p.zapAt = now; const to = m.id ? [m.id] : [...rooms.get(r).keys()].filter(i => i !== p.id); for (const i of to) if (rooms.get(r).has(i) && (!people.get(i)?.own || m.k === 'caps')) tell(people.get(i), { t: 'zap', k: m.k, by: p.id }); }
    else if (m.t === 'pardon') { if (!p.mod) return; const b = bans.pop(); saveBans(); if (b) console.log('unbanned ' + b.name); for (const q of people.values()) if (q.mod) tell(q, modMsg(q)); }
    else if (m.t === 'ev') { const r = [...p.rooms].find(r => r); if (!p.mod || !r || !Object.hasOwn(EVENTS, m.k)) return; if (m.k === 'bring') { const h = rooms.get(r)?.get(p.id)?.h; if (Array.isArray(h) && h.length === 3 && h.every(Number.isFinite)) { if (m.to) { if (rooms.get(r).has(m.to)) tell(people.get(m.to), { t: 'ev', room: r, k: 'bring', at: h, one: 1 }); } else all(r, { t: 'ev', room: r, k: 'bring', at: h }); } return; } const E = evs.get(r) || {}; E[m.k] = m.on ? Date.now() + EVENTS[m.k] : 0; evs.set(r, E); all(r, { t: 'ev', room: r, k: m.k, left: m.on ? EVENTS[m.k] : 0 }); }
    else if (m.t === 'sig') { const o = people.get(m.to); if (o && [...p.rooms].some(r => r && o.rooms.has(r))) tell(o, { t: 'sig', from: p.id, d: m.d }); }   // voice chat set-up, only between people in the same room
  });
  ws.on('close', () => { if (p && p.ws === ws) p.bye = setTimeout(() => { for (const r of [...p.rooms]) exit(p, r); people.delete(p.id); }, HOLD); });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);
// time runs out
setInterval(() => { let ch = false; for (const p of people.values()) if (p.mod && !p.own) { rights(p); if (!p.mod) { ch = true; tell(p, modMsg(p, { slip: null, news: 'off' })); } } if (ch) tellOwner(); }, 3000);
server.listen(PORT, () => console.log(`Last One Up is on port ${PORT}. Mods: ${IDS.size} by ID, ${MODS.length} by code.`));
