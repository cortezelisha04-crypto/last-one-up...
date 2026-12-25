// Talks to the game's own server. Has the same calls as the room Claude gives a page, so the rest of the game can't tell which one it is on.
export function connect(address) {
  let s = String(address || '').trim().replace(/\/+$/, ''); if (!s) { if (!/^https?:$/.test(location.protocol)) return Promise.resolve(null); s = location.origin; }
  if (!/^[a-z]+:\/\//i.test(s)) s = (/^(localhost|127\.|192\.168\.|10\.)/.test(s) ? 'http://' : 'https://') + s; const url = s.replace(/^http/, 'ws') + '/play';
  let dev = ''; try { dev = localStorage.getItem('luo-dev') || ''; if (dev.length < 12) { dev = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('luo-dev', dev); } } catch (e) { }
  let code = ''; try { code = localStorage.getItem('luo-mod') || ''; } catch (e) { } let slip = ''; try { slip = localStorage.getItem('luo-slip') || ''; } catch (e) { } let modW = null, out = false; const heard = new Set();
  let ws = null, key = null, id = null, up = false, tries = 0, first, sigs = []; const R = new Map(), wait = new Map(), conn = new Set(), ready = new Promise(r => first = r);
  const put = m => { if (up) ws.send(JSON.stringify(m)); };
  const room = name => { let q = R.get(name); if (!q) R.set(name, q = { m: new Map(), fs: new Set(), pr: {}, last: Object.freeze([]), due: 0, end: new Set() }); return q; };
  const fire = q => { q.last = Object.freeze([...q.m].map(([k, v]) => v.id ? v : v)); if (q.go) return; q.go = true; queueMicrotask(() => { q.go = false; for (const f of [...q.fs]) f({ peers: q.last, left: [] }); }); };
  const peer = (k, d) => Object.freeze({ peer: k, kind: 'viewer', sameTab: k === id, isMe: k === id, guest: false, by: null, presence: Object.freeze(d) });
  function open() {
    try { ws = new WebSocket(url); } catch (e) { first(null); return; }
    const me = ws; ws.onopen = () => me.send(JSON.stringify({ t: 'hi', key, dev, code, slip }));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'you') { const fresh = id && id !== m.id; id = m.id; key = m.key; api.pid = m.pid || ''; up = true; tries = 0; conn.forEach(f => f(true)); if (fresh) for (const n of R.keys()) if (n) put({ t: 'join', room: n }); for (const [n, q] of R) if (Object.keys(q.pr).length) put({ t: 'p', room: n, d: q.pr }); first(api); return; }
      if (m.t === 'mod') { api.isMod = m.ok; api.isOwner = !!(m.ok && m.own); api.bans = m.bans || 0; api.until = m.until ? performance.now() + m.until : 0; if (m.slip !== undefined) { slip = m.slip || ''; try { slip ? localStorage.setItem('luo-slip', slip) : localStorage.removeItem('luo-slip'); } catch (x) { } } if (m.news) heard.forEach(f => f({ t: 'made', on: m.news === 'on', left: m.until || 0 })); if (api.isOwner && !api.synced) { api.synced = true; try { const l = JSON.parse(localStorage.getItem('luo-mods') || '[]'); if (l.length) put({ t: 'mods', list: l }); } catch (x) { } } if (!m.ok && !m.old) code = ''; try { m.ok ? code && localStorage.setItem('luo-mod', code) : m.old || localStorage.removeItem('luo-mod'); } catch (x) { } modW?.(m); modW = null; return; }
      if (m.t === 'mods') { const t = performance.now(); api.mods = m.list.map(g => ({ ...g, end: g.until ? t + g.left : 0 })); try { localStorage.setItem('luo-mods', JSON.stringify(m.list.filter(g => !g.base).map(({ pid, name, until, at, off }) => ({ pid, name, until, at, off })))); } catch (x) { } return; }
      if (m.t === 'kicked') { for (const n of [...R.keys()]) if (n) R.delete(n); out = true; if (m.ban) { first(api); setTimeout(() => heard.forEach(f => f(m)), 60); return; } }
      if (m.t === 'kicked' || m.t === 'bonk' || m.t === 'fling' || m.t === 'zap' || m.t === 'ev') { heard.forEach(f => f(m)); return; }
      const q = m.room !== undefined ? room(m.room) : null;
      if (m.t === 'room') { q.m = new Map(Object.entries(m.peers).map(([k, d]) => [k, peer(k, d)])); fire(q); } else if (m.t === 'in') { q.m.set(m.id, peer(m.id, {})); fire(q); } else if (m.t === 'out') { q.m.delete(m.id); fire(q); } else if (m.t === 'p') { q.m.set(m.id, peer(m.id, m.d)); fire(q); }
      else if (m.t === 'joined') { const w = wait.get(m.room); wait.delete(m.room); w?.(m.ok ? true : m.why || false); } else if (m.t === 'sig') sigs.forEach(f => f(m.from, m.d)); };
    ws.onclose = () => { if (ws !== me) return; if (out) { up = false; conn.forEach(f => f(false)); return; } if (up) conn.forEach(f => f(false)); up = false; api.synced = false; setTimeout(open, Math.min(5000, 400 * 2 ** Math.min(4, tries++))); };
  }
  const calls = name => ({ name, peers: () => room(name).last, connected: () => up,
    onPeers(f) { const q = room(name); q.fs.add(f); queueMicrotask(() => q.fs.has(f) && f({ peers: q.last, left: [] })); return () => q.fs.delete(f); }, onConnection(f) { conn.add(f); queueMicrotask(() => f(up)); return () => conn.delete(f); },
    async presence(d) { const q = room(name); for (const k in d) if (d[k] === null) delete q.pr[k]; else q.pr[k] = d[k]; if (!q.due) q.due = setTimeout(() => { q.due = 0; if (R.get(name) === q) put({ t: 'p', room: name, d: q.pr }); }, 15); },
    async leave() { put({ t: 'leave', room: name }); R.delete(name); } });
  const api = { ...calls(''), signal: (to, d) => put({ t: 'sig', to, d }), onSignal: f => sigs.push(f), onNews: f => heard.add(f), isMod: false, bans: 0, pid: '', mods: [], until: 0, grant: (id, pid, ms) => put({ t: 'grant', id, pid, ms }),
    mod(c) { code = String(c); return new Promise(r => { modW = r; put({ t: 'mod', code }); setTimeout(r, 6000, null); }); }, unmod() { code = ''; try { localStorage.removeItem('luo-mod'); } catch (e) { } api.isMod = false; put({ t: 'unmod' }); }, strike: (id, ban) => put({ t: 'strike', id, ban }), event: (k, on, to) => put({ t: 'ev', k, on, to }), fling: (id, v) => put({ t: 'fling', id, v }), zap: (k, id) => put({ t: 'zap', k, id }), pardon: () => put({ t: 'pardon' }),
    async join(name) { if (!up) throw { code: 'upstream_error' }; const q = room(name); const ok = await Promise.race([new Promise(r => { wait.set(name, r); put({ t: 'join', room: name }); }), new Promise(r => setTimeout(r, 7000, null))]); if (ok !== true) { R.delete(name); throw { code: ok === 'kicked' ? 'kicked' : ok === false ? 'limit_reached' : 'upstream_error' }; } return calls(name); } };
  open(); return ready;
}
