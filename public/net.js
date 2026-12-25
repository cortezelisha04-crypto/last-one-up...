import { connect } from './online.js';

// Playing together. A code is the name of a room; everybody in it sends where they are, twenty times a second.
const num = (x, a = -250, b = 250) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : 0;
const vec = (a, n = 3) => Array.from({ length: n }, (_, i) => num(Array.isArray(a) ? a[i] : 0));
export const cleanName = s => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
export const cleanCode = s => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10);
export const cleanColor = c => vec(c).map(k => Math.round(Math.max(0, Math.min(9, k))));
const beast = m => Array.isArray(m) && (m.length === 8 || m.length === 9) ? [m[0] === 1, ['away', 'roam', 'search', 'stare', 'slip', 'chase', 'climb', 'air', 'perch', 'dig', 'door', 'wall'].includes(m[1]) ? m[1] : 'roam', vec(m[2]), vec(m[3]), vec(m[4]), num(m[5], 0, 1), num(m[6], 0, 9), Array.isArray(m[7]) ? vec(m[7]) : 0, Number.isInteger(m[8]) ? m[8] : -1] : null;
export const MAX = 10, STALE = 5000, GONE = 20000;
const wait = ms => new Promise(r => setTimeout(r, ms));

export class Net {
  constructor(keep) {
    this.keep = keep || (() => null); this.code = ''; this.status = 'out'; this.onNews = () => {}; this.room = null; this.me = 'me'; this.others = new Map(); this.last = 0; this.up = true; this.pub = false; this.turn = 0; this.onLeave = () => {}; this.onJoin = () => {};
    this.ready = Promise.resolve(window.claude?.use ? window.claude.use('room') : connect(window.LUO_SERVER)).catch(() => null).then(a => { this.setApi(a); a?.onNews?.(m => { if (m.t === 'kicked') { this.turn++; this.clear(); this.status = m.ban ? 'banned' : 'kicked'; this.keep('room', ''); } this.onNews(m); }); return a; });
  }
  setApi(a) { this.api = a; if (!a) return; try { a.onPeers(ch => { for (const p of ch.peers) if (p.sameTab) this.me = p.peer; }, () => { this.api = null; }); this.tell(); } catch (e) { } }
  // the lobby everyone shares: says which rooms are going
  tell() { const pub = this.room && this.pub, n = pub ? this.others.size + 1 : 0, k = (pub ? this.code : '') + n; if (!this.api || k === this.told) return; this.told = k; this.api.presence({ code: pub ? this.code : null, n }).catch(() => { this.told = null; }); }
  online() { try { return this.api ? this.api.peers().filter(p => p.kind === 'viewer').length : 1; } catch (e) { return 1; } }
  open() { const m = new Map(); try { for (const p of this.api ? this.api.peers() : []) { const c = cleanCode(p.presence?.code); if (c && !p.sameTab) m.set(c, (m.get(c) || 0) + 1); } } catch (e) { } return [...m].map(([code, n]) => ({ code, n: n + (code === this.code ? 1 : 0) })).sort((a, b) => b.n - a.n || (a.code < b.code ? -1 : 1)); }

  quick() { const r = this.open().find(r => r.n < MAX && r.code !== this.code); return r ? this.join(r.code, false, true) : this.make(true); }
  makeCode() { const used = new Set(this.open().map(r => r.code)); let c; do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPRSTUVWXYZ'[Math.random() * 23 | 0]).join(''); while (used.has(c)); return c; }
  make(pub) { return this.join(this.makeCode(), false, pub); }
  get isOwner() { return !!this.api?.isMod && !!this.api.isOwner; }
  get isMod() { return !!this.api?.isMod; }
  async join(code, again, pub) {
    if (this.status === 'banned') return false;
    code = cleanCode(code); if (!code || code === this.code) return false; pub = pub ?? this.open().some(r => r.code === code); const mine = ++this.turn; const old = this.room; this.clear(); this.status = 'busy'; this.want = code; if (old) old.leave().catch(() => {});
    const api = this.api || await Promise.race([this.ready, wait(window.claude?.use ? 9000 : 80000)]); if (mine !== this.turn) return false; if (!api) { this.status = 'offline'; return false; }
    if (!again && (this.open().find(r => r.code === code)?.n || 0) >= MAX) { this.status = 'full'; return false; }
    for (let i = 0; i < 4; i++) {                       // a bad line gets a few more tries
      try { const room = await api.join('luo-' + code.toLowerCase()); if (mine !== this.turn) { room.leave().catch(() => {}); return false; }
        this.room = room; this.pub = pub; this.code = code; this.status = 'in'; this.up = true; this.keep('room', { code, pub });
        const ended = () => { if (this.room !== room) return; this.clear(); this.join(code, true, pub); };
        this.un = [room.onPeers(ch => { if (this.room !== room) return; const here = new Set(); for (const p of ch.peers) if (p.sameTab) this.me = p.peer; else if (p.kind === 'viewer') { here.add(p.peer); this.hear(p); } for (const k of [...this.others.keys()]) if (!here.has(k)) this.drop(k); this.tell(); }, ended), room.onConnection?.(on => { this.up = on; })]; this.onJoin(!!again); this.tell(); return true;
      } catch (e) { if (mine !== this.turn) return false; if (e?.code === 'not_permitted' || e?.code === 'not_granted' || e?.code === 'revoked') { this.status = 'offline'; return false; } if (e?.code === 'kicked') { this.status = 'kicked'; return false; } if (e?.code === 'limit_reached') { this.status = 'full'; return false; } await wait(900 * (i + 1)); if (mine !== this.turn) return false; }
    }
    this.status = 'lost'; return false;
  }
  clear() { this.un?.forEach(f => f?.()); this.un = null; for (const k of [...this.others.keys()]) this.drop(k); this.room = null; this.code = ''; this.tell(); }
  leave() { this.turn++; const r = this.room; this.clear(); this.status = 'out'; this.keep('room', ''); r?.leave().catch(() => {}); }
  drop(k) { const o = this.others.get(k); if (!o) return; this.others.delete(k); this.onLeave(k, o); }
  // everything in here was sent by somebody else's page, so none of it is trusted
  hear(p) { const d = p.presence || {}; if (!Array.isArray(d.h)) return; let o = this.others.get(p.peer); if (o && o.raw === p.presence) return; if (!o) { if (this.others.size >= MAX + 5) return; this.others.set(p.peer, o = { id: p.peer }); } o.raw = p.presence; o.at = performance.now();
    o.name = cleanName(d.n) || 'APE'; o.color = cleanColor(d.c); o.head = vec(d.h); o.q = vec(d.q, 4); o.yaw = num(d.y, -7, 7); o.vel = vec(d.v); o.hands = [0, 1].map(i => { const a = vec(d.a?.[i], 12); return { p: a.slice(0, 3), dir: a.slice(3, 6), palm: a.slice(6, 9), fing: [9, 10, 11].map(k => num(a[k], 0, 1)) }; }); o.on = d.on === 1; o.talk = d.vo === 1; o.mod = d.md === 1 || d.md === 2; o.owner = d.md === 2; o.hammer = o.mod ? num(d.hm, 0, 3) | 0 : 0; o.badge = o.owner && d.bd === 2 ? 2 : o.mod && d.bd ? 1 : 0; o.noise = num(d.z, 0, 2); o.bit = num(d.b, 0, 1e6); o.ks = Array.isArray(d.ks) && d.ks[0] ? { n: num(d.ks[0], 0, 1e9), p: vec(d.ks.slice(1, 4)), yaw: num(d.ks[4], -7, 7) } : null; o.lt = d.lt === 1; o.mr = d.mr === 1; o.dr = Array.isArray(d.dr) && Array.isArray(d.dr[1]) ? [num(d.dr[0], 0, 1e9), d.dr[1].slice(0, 24).filter(q => Array.isArray(q) && q.length === 5 && q.every(Number.isFinite)).map(q => [q[0] | 0, num(q[1], 0, 1e6) | 0, num(q[2], 0, 3) | 0, num(q[3], -1, 3) | 0, q[4] < 0 ? -1 : 1])] : null; o.fl = Array.isArray(d.fl) && d.fl.length === 4 && d.fl.every(Number.isFinite) && Math.hypot(...d.fl) > .5 ? d.fl : null;
    o.fuses = Array.isArray(d.f) && d.f.length === 4 ? d.f.map(f => ({ s: num(f?.[0], 0, 1e6), at: ['home', 'you', 'in', 'drop'].includes(f?.[1]) ? f[1] : 'home', who: String(f?.[2] || '').slice(0, 40), p: vec(f?.[3]) })) : null; o.wear = Array.from({ length: 5 }, (_, i) => Array.isArray(d.w) && Number.isInteger(d.w[i]) && d.w[i] >= 0 && d.w[i] < 60 ? d.w[i] : -1); o.aim = vec(d.ga); o.shots = num(d.sh, 0, 1e9) | 0; o.hit = Array.isArray(d.hx) ? { n: num(d.hx[0], 0, 1e9) | 0, to: String(d.hx[1] || '').slice(0, 40), x: num(d.hx[2], -1, 1), z: num(d.hx[3], -1, 1), head: d.hx[4] === 1 } : null; o.ko = Array.isArray(d.ko) ? { n: num(d.ko[0], 0, 1e9) | 0, by: String(d.ko[1] || '').slice(0, 40) } : null; o.pt = num(d.pt, 0, 99) | 0; o.gm = Array.isArray(d.g) ? { s: num(d.g[0], 0, 1e6) | 0, who: String(d.g[1] || '').slice(0, 40), c: num(d.g[2], 0, 99) | 0, map: num(d.g[3], 0, 5) | 0, k: num(d.g[4], 0, 3) | 0, game: num(d.g[5], 0, 3) | 0 } : null; o.kind = num(d.pk, 0, 3) | 0; o.site = num(d.si, 0, 5) | 0; o.inf = num(d.inf, 0, 1e6) | 0; o.out = num(d.ot, 0, 1e6) | 0; o.as = d.as ? String(d.as).slice(0, 40) : ''; o.vote = Array.isArray(d.vt) ? [num(d.vt[0], 0, 1e6) | 0, num(d.vt[1], -1, 2) | 0] : [0, -1]; o.lob = Array.isArray(d.lb) ? { n: num(d.lb[0], 0, 1e6) | 0, ph: num(d.lb[1], 0, 2) | 0, left: num(d.lb[2], -1, 900), map: num(d.lb[3], 0, 5) | 0, set: vec(d.lb[4]).map(x => Math.max(0, Math.min(5, x | 0))) } : null; o.dig = beast(d.m2); o.lm = num(d.lm, 0, 3) | 0; o.ghost = o.mod && d.gh === 1; o.mine = [num(d.mk?.[0], 0, 5) | 0, num(d.mk?.[1], 0, 5) | 0]; o.grab = Array.isArray(d.gx) ? { n: num(d.gx[0], 0, 1e9) | 0, id: String(d.gx[1] || '').slice(0, 40), h: d.gx[2] === 1 ? 1 : 0, v: [3, 4, 5].map(i => num(d.gx[i], -15, 15)) } : null; o.rip = Array.isArray(d.rp) ? { n: num(d.rp[0], 0, 1e9) | 0, id: String(d.rp[1] || '').slice(0, 40), what: num(d.rp[2], 0, 4) | 0 } : null; o.round = Array.isArray(d.r) ? [num(d.r[0], 0, 1e6), d.r[1] === 1] : [0, false];
    o.mon = beast(d.m); }
  send(d) { const t = performance.now(); if (!this.room || t - this.last < 50) return; this.last = t; this.room.presence(d).catch(() => {}); for (const o of [...this.others.values()]) if (t - o.at > GONE) this.drop(o.id); }
  fresh() { const t = performance.now(); return [...this.others.values()].filter(o => o.on && t - o.at < STALE); }
  // whoever has the lowest id runs the monster, so there is always exactly one
  get host() { if (!this.room) return this.me; let h = this.me; for (const o of this.fresh()) if (o.id < h) h = o.id; return h; }
}
