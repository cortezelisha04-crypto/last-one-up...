// Talks to the game's own server. Has the same calls as the room Claude gives a page, so the rest of the game can't tell which one it is on.
export function connect(address) {
  let s = String(address || '').trim().replace(/\/+$/, ''); if (!s) { if (!/^https?:$/.test(location.protocol)) return Promise.resolve(null); s = location.origin; }
  if (!/^[a-z]+:\/\//i.test(s)) s = (/^(localhost|127\.|192\.168\.|10\.)/.test(s) ? 'http://' : 'https://') + s; const url = s.replace(/^http/, 'ws') + '/play';
  let ws = null, key = null, id = null, up = false, tries = 0, first, sigs = []; const R = new Map(), wait = new Map(), conn = new Set(), ready = new Promise(r => first = r);
  const put = m => { if (up) ws.send(JSON.stringify(m)); };
  const room = name => { let q = R.get(name); if (!q) R.set(name, q = { m: new Map(), fs: new Set(), pr: {}, last: Object.freeze([]), due: 0, end: new Set() }); return q; };
  const fire = q => { q.last = Object.freeze([...q.m].map(([k, v]) => v.id ? v : v)); if (q.go) return; q.go = true; queueMicrotask(() => { q.go = false; for (const f of [...q.fs]) f({ peers: q.last, left: [] }); }); };
  const peer = (k, d) => Object.freeze({ peer: k, kind: 'viewer', sameTab: k === id, isMe: k === id, guest: false, by: null, presence: Object.freeze(d) });
  function open() {
    try { ws = new WebSocket(url); } catch (e) { first(null); return; }
    const me = ws; ws.onopen = () => me.send(JSON.stringify({ t: 'hi', key }));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'you') { const fresh = id && id !== m.id; id = m.id; key = m.key; up = true; tries = 0; conn.forEach(f => f(true)); if (fresh) for (const n of R.keys()) if (n) put({ t: 'join', room: n }); for (const [n, q] of R) if (Object.keys(q.pr).length) put({ t: 'p', room: n, d: q.pr }); first(api); return; }
      const q = m.room !== undefined ? room(m.room) : null;
      if (m.t === 'room') { q.m = new Map(Object.entries(m.peers).map(([k, d]) => [k, peer(k, d)])); fire(q); } else if (m.t === 'in') { q.m.set(m.id, peer(m.id, {})); fire(q); } else if (m.t === 'out') { q.m.delete(m.id); fire(q); } else if (m.t === 'p') { q.m.set(m.id, peer(m.id, m.d)); fire(q); }
      else if (m.t === 'joined') { const w = wait.get(m.room); wait.delete(m.room); w?.(m.ok); } else if (m.t === 'sig') sigs.forEach(f => f(m.from, m.d)); };
    ws.onclose = () => { if (ws !== me) return; if (up) conn.forEach(f => f(false)); up = false; if (!key && ++tries > 3) { first(null); return; } setTimeout(open, Math.min(5000, 400 * 2 ** Math.min(4, tries++))); };
  }
  const calls = name => ({ name, peers: () => room(name).last, connected: () => up,
    onPeers(f) { const q = room(name); q.fs.add(f); queueMicrotask(() => q.fs.has(f) && f({ peers: q.last, left: [] })); return () => q.fs.delete(f); }, onConnection(f) { conn.add(f); queueMicrotask(() => f(up)); return () => conn.delete(f); },
    async presence(d) { const q = room(name); for (const k in d) if (d[k] === null) delete q.pr[k]; else q.pr[k] = d[k]; if (!q.due) q.due = setTimeout(() => { q.due = 0; if (R.get(name) === q) put({ t: 'p', room: name, d: q.pr }); }, 15); },
    async leave() { put({ t: 'leave', room: name }); R.delete(name); } });
  const api = { ...calls(''), signal: (to, d) => put({ t: 'sig', to, d }), onSignal: f => sigs.push(f),
    async join(name) { if (!up) throw { code: 'upstream_error' }; const q = room(name); const ok = await Promise.race([new Promise(r => { wait.set(name, r); put({ t: 'join', room: name }); }), new Promise(r => setTimeout(r, 7000, null))]); if (!ok) { R.delete(name); throw { code: ok === false ? 'limit_reached' : 'upstream_error' }; } return calls(name); } };
  open(); return ready;
}
