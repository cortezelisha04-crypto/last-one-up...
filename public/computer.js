// The computer in the stump. Poke the keys with a finger, click them, or click once and type.
import * as T from 'three';
import { cleanName, cleanCode } from './net.js';
import { furColor } from './rig.js';
import { write, wide } from './font.js';
const v = (x, y, z) => new T.Vector3(x, y, z), U = .074, W = 13.9, H = 4.05, PX = 40, SW = 168, SH = 120;
const INK = '#c9d3c0', DIM = '#7f9288', BACK = '#131c1b', HOT = '#cf8350';

const KEYS = []; { const row = (y, x, s) => [...s].forEach((c, i) => KEYS.push({ k: c, t: c, x: x + i, y, w: 1 })); row(0, 0, '1234567890'); row(1, .4, 'QWERTYUIOP'); row(2, .7, 'ASDFGHJKL'); row(3, 1.2, 'ZXCVBNM');
  KEYS.push({ k: 'del', t: 'DEL', x: 10, y: 0, w: 1.45, d: 1 }, { k: 'enter', t: 'ENTER', x: 9.7, y: 2, w: 1.75, d: 2 }); ['name', 'color', 'room', 'leave'].forEach((k, i) => KEYS.push({ k, t: k.toUpperCase(), x: 11.95, y: i, w: 1.8, d: 1 })); }

export class Computer {
  constructor(desk, light, api) {
    this.api = api; this.page = 'name'; this.typed = null; this.slot = 0; this.t = 0; this.down = [null, null]; this.cool = 0; this.note = null;
    const g = this.g = new T.Group(); g.position.copy(desk); g.rotation.y = -Math.PI / 2;
    const c = this.c = document.createElement('canvas'); c.width = SW; c.height = SH; this.tex = new T.CanvasTexture(c); this.tex.magFilter = T.NearestFilter; this.tex.minFilter = T.LinearMipmapLinearFilter; this.tex.anisotropy = 4; this.tex.colorSpace = T.SRGBColorSpace;
    { // bulging glass, darker toward the corners
      const s = new T.PlaneGeometry(.5, .356, 14, 10), p = s.attributes.position, col = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / .25, y = p.getY(i) / .178, r = x * x + y * y; p.setZ(i, .02 * (1 - r * .5)); const k = 1.12 - r * .17 - Math.pow(Math.max(Math.abs(x), Math.abs(y)), 10) * .4; col.push(k, k, k); } s.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      const m = new T.Mesh(s, new T.MeshBasicMaterial({ map: this.tex, vertexColors: true })); m.position.set(0, .803, -.024); g.add(m);
      const gl = new T.Mesh(new T.PlaneGeometry(.5, .356, 14, 10), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;vec3 p=position;vec2 q=uv*2.-1.;p.z=.021*(1.-dot(q,q)*.5);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying vec2 u;void main(){float a=step(.74,u.y+u.x*.12)*step(u.x,.42)*step(.06,u.x)*step(u.y,.93);gl_FragColor=vec4(.75,.8,.74,a*.05);}' })); gl.position.copy(m.position); g.add(gl); }
    { const led = new T.Mesh(new T.BoxGeometry(.012, .006, .004), new T.MeshBasicMaterial({ color: 0x7fae52 })); led.position.set(.25, .412, .045); g.add(led); const led2 = led.clone(); led2.material = new T.MeshBasicMaterial({ color: 0xb7592e }); led2.position.set(.29, .59, .013); g.add(led2); this.disk = led2; }
    { // masking tape with marker on it
      const t = document.createElement('canvas'); t.width = 96; t.height = 16; const q = t.getContext('2d'); q.fillStyle = '#c8b98f'; q.fillRect(0, 0, 96, 16); q.fillStyle = '#b9a97e'; for (let i = 0; i < 26; i++) q.fillRect(Math.random() * 96, Math.random() * 16, 9, 1); q.clearRect(0, 3, 1, 4); q.clearRect(95, 8, 1, 5); q.clearRect(94, 0, 2, 2); write(q, 'dont unplug', 13, 5, '#2a2623'); const x = new T.CanvasTexture(t); x.magFilter = T.NearestFilter; x.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(.2, .033), new T.MeshBasicMaterial({ map: x, transparent: true, color: light })); m.position.set(-.17, .577, .0145); m.rotation.z = .035; g.add(m); }
    const kb = this.kb = new T.Group(); kb.position.set(0, .419, .23); kb.rotation.x = Math.atan2(.066, .328); g.add(kb);
    const k = document.createElement('canvas'); k.width = Math.ceil(W * PX); k.height = Math.ceil(H * PX) + 8; const q = k.getContext('2d'); q.fillStyle = '#8d846e'; q.fillRect(0, 0, k.width, k.height);
    const P = [], UV = [], N = [], C = [];
    for (const e of KEYS) { const x0 = Math.round(e.x * PX) + 4, y0 = e.y * PX + 3, w = Math.round(e.w * PX) - 3, h = PX - 3, base = e.d === 2 ? '#8a3f2c' : e.d ? '#6f7168' : '#beb59c', ink = e.d ? '#e2dcc9' : '#2b2722'; q.fillStyle = base; q.fillRect(x0, y0, w, h); q.fillStyle = e.d ? '#ffffff14' : '#ffffff30'; q.fillRect(x0 + 3, y0 + 3, w - 6, 1); q.fillStyle = '#0000001c'; q.fillRect(x0 + 3, y0 + h - 4, w - 6, 1);
      if (e.t.length > 1) write(q, e.t, x0 + w / 2, y0 + 11, ink, 2 > (w - 4) / wide(e.t) ? 1 : 2, .5); else write(q, e.t, x0 + 9, y0 + 7, ink, 3);
      if ('FJ'.includes(e.t)) { q.fillStyle = '#5e574a'; q.fillRect(x0 + w / 2 - 4, y0 + h - 7, 8, 1); }
      const X = u => (u / PX - W / 2) * U, Z = u => (u / PX - H / 2) * U, a = X(x0), b = X(x0 + w), f = Z(y0), d = Z(y0 + h), t = [.036, .033, .032, .034][e.y], o = .002, s = .0075; e.cx = (a + b) / 2; e.cz = (f + d) / 2; e.hw = (b - a) / 2; e.hd = (d - f) / 2; e.i = P.length / 3; e.p = 0; e.top = t;
      const u0 = x0 / k.width, u1 = (x0 + w) / k.width, v0 = 1 - (y0 + h) / k.height, v1 = 1 - y0 / k.height, edge = [(x0 + 1.5) / k.width, 1 - (y0 + 1.5) / k.height], B = [[a, o, d], [b, o, d], [b, o, f], [a, o, f]], Tp = [[a + s, t, d - s], [b - s, t, d - s], [b - s, t + .002, f + s * .6], [a + s, t + .002, f + s * .6]];
      const quad = (A, c, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...A[i]); C.push(c, c, c); UV.push(...(uv ? uv[i] : edge)); } }; quad(Tp, 1, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); [.62, .5, .3, .5].forEach((c, i) => { const j = (i + 1) % 4; quad([B[i], B[j], Tp[j], Tp[i]], c); }); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    const kt = new T.CanvasTexture(k); kt.colorSpace = T.SRGBColorSpace; kt.anisotropy = 8; kt.magFilter = T.NearestFilter; this.keys = new T.Mesh(geo, new T.MeshBasicMaterial({ map: kt, vertexColors: true, color: light })); this.keys.frustumCulled = false; this.rest = Float32Array.from(P); kb.add(this.keys);
    this.g.updateMatrixWorld(true); this.inv = kb.matrixWorld.clone().invert(); this.draw();
  }
  at(x, z, slack = .004) { return KEYS.find(e => Math.abs(x - e.cx) < e.hw + slack && Math.abs(z - e.cz) < e.hd + slack); }
  near(p) { return p.distanceTo(this.g.position) < 2; }
  // a fingertip going down through a key
  poke(i, tip) { const p = tip.clone().applyMatrix4(this.inv), e = p.y < .045 && p.y > -.12 && this.at(p.x, p.z); if (p.y > .058 || !e) { this.down[i] = null; return false; } if (this.down[i]) { this.down[i].p = 1; return false; } this.down[i] = e; this.press(e); return true; }
  // true when the ray lands on any part of the machine
  click(ray) { const o = ray.origin.clone().applyMatrix4(this.inv), d = ray.direction.clone().transformDirection(this.inv); if (d.y < -.05) { const t = (.034 - o.y) / d.y; if (t > 0 && t < 2.2) { const e = this.at(o.x + d.x * t, o.z + d.z * t, .006); if (e) { this.press(e); return true; } } }
    const a = ray.origin.clone(), m = this.g.matrixWorld.clone().invert(); a.applyMatrix4(m); const b = ray.direction.clone().transformDirection(m), t = (.0 - a.z) / b.z, x = a.x + b.x * t, y = a.y + b.y * t; return t > 0 && t < 2.2 && Math.abs(x) < .36 && y > .52 && y < 1.05; }
  key(k) { const e = KEYS.find(q => q.k === k); if (e) { this.cool = 0; this.press(e); } }
  press(e) {
    if (this.cool > 0) return; this.cool = .07; e.p = 1; const A = this.api, k = e.k, n = A.net(); this.note = null;
    if (k === 'name' || k === 'color' || k === 'room') { this.page = k; this.typed = null; this.slot = 0; this.list = false; }
    else if (k === 'leave') { this.page = 'room'; this.typed = null; if (n.status !== 'out') A.leave(); }
    else if (this.page === 'color') { if (k >= '0' && k <= '9') { const c = [...A.color()]; c[this.slot] = +k; A.setColor(c); this.slot = (this.slot + 1) % 3; } else if (k === 'del') this.slot = (this.slot + 2) % 3; else if (k === 'enter') this.slot = (this.slot + 1) % 3; }
    else if (this.page === 'name') { const now = this.typed ?? A.name(); if (k === 'del') this.typed = now.slice(0, -1); else if (k === 'enter') { if (now && this.typed !== null) { A.setName(now); this.note = 'saved'; } this.typed = null; } else this.typed = cleanName((this.typed ?? '') + k); }
    else if (k >= '0' && k <= '9') { const d = +k; if (this.typed) { } else if (this.list) { const r = n.open()[d - 1]; if (r) { this.list = false; A.join(r.code); } } else if (d === 5) { if (A.voice.can) A.voice.toggle().then(() => this.draw()); } else if (n.status !== 'in') { if (d === 1) A.quick(); if (d === 2) A.host(true); if (d === 3) A.host(false); if (d === 4) this.list = true; } }
    else if (k === 'del') { if (this.typed) this.typed = this.typed.slice(0, -1) || null; else this.list = false; } else if (k === 'enter') { if (this.typed) A.join(this.typed); this.typed = null; } else { this.list = false; this.typed = cleanCode((this.typed ?? '') + k); }
    this.draw();
  }
  tick(dt) { this.t += dt; this.cool -= dt; const a = this.keys.geometry.attributes.position; let ch = false; for (const e of KEYS) { if (!e.p) continue; ch = true; e.p = Math.max(0, e.p - dt * 7); for (let i = 0; i < 30; i++) a.array[(e.i + i) * 3 + 1] = Math.max(.001, this.rest[(e.i + i) * 3 + 1] - e.p * .016); } if (ch) a.needsUpdate = true; this.disk.visible = this.api.net().status !== 'busy' || this.t % .3 < .15; if ((this.next = (this.next ?? 0) - dt) < 0) { this.next = .25; this.draw(); } }
  draw() {
    const g = this.c.getContext('2d'), A = this.api, n = A.net(), cur = this.t % 1 < .5, line = y => { g.fillStyle = DIM; for (let x = 8; x < SW - 8; x += 2) g.fillRect(x, y, 1, 1); }, foot = (s, c = DIM) => write(g, s, 10, 104, c);
    g.fillStyle = BACK; g.fillRect(0, 0, SW, SH); write(g, this.page, 10, 10, INK, 1); const on = n.online(); write(g, n.status === 'in' ? n.code : on > 1 ? on + ' online' : 'by yourself', SW - 10, 10, DIM, 1, 1); line(21);
    const field = (s, y, z) => { write(g, s, 10, y, INK, z); if (cur) { g.fillStyle = INK; g.fillRect(10 + (s ? wide(s, z) + z : 0), y, 5 * z, 7 * z); } };
    if (this.page === 'name') { field(this.typed ?? A.name(), 44, (this.typed ?? A.name()).length > 8 ? 2 : 3); foot(this.note === 'saved' ? 'saved' : this.typed === null ? 'type a new one' : 'enter keeps it', this.note ? HOT : DIM); }
    else if (this.page === 'color') { const c = A.color(); ['red', 'green', 'blue'].forEach((s, i) => { const y = 32 + i * 22, me = i === this.slot; write(g, s, 20, y + 4, me ? INK : DIM); if (me) write(g, '>', 10, y + 4, INK); for (let j = 0; j < 9; j++) { g.fillStyle = j < c[i] ? (me ? INK : '#8e9b8d') : '#26322f'; g.fillRect(56 + j * 5, y + 2, 4, 11); } write(g, c[i], 106, y + 4, me ? INK : DIM); }); const f = '#' + furColor(c).getHexString(); g.fillStyle = f; g.fillRect(124, 32, 34, 58); g.fillStyle = '#00000030'; for (let i = 0; i < 16; i++) g.fillRect(124 + (i * 13) % 32, 34 + (i * 29) % 54, 3, 1); foot('0 to 9 sets it'); }
    else if (this.typed !== null) { field(this.typed, 44, this.typed.length > 8 ? 2 : 3); foot('enter goes in'); }
    else if (n.status === 'in') { const who = [[A.name(), A.color(), 1], ...[...n.others.values()].map(o => [o.name, o.color])]; who.slice(0, 10).forEach(([s, c, me], i) => { const x = 10 + (i > 4 ? 76 : 0), y = 29 + (i % 5) * 14; g.fillStyle = '#' + furColor(c).getHexString(); g.fillRect(x, y, 7, 7); write(g, s.slice(0, 10), x + 11, y, me ? INK : '#93a092'); }); foot(!n.live ? 'reconnecting' : A.voice.state ? A.voice.state : (n.pub ? 'public' : 'private') + (A.voice.can ? '  5 voice ' + (A.voice.on ? 'on' : 'off') : '  ' + who.length + ' in here'), n.live && !A.voice.state ? DIM : HOT); }
    else if (n.status === 'busy') { write(g, 'dialing ' + n.want, 10, 44, INK, 1); g.fillStyle = INK; for (let i = 0; i < (this.t * 6 | 0) % 12; i++) g.fillRect(10 + i * 6, 58, 4, 4); }
    else if (this.list) { const list = n.open(); if (!list.length) { write(g, 'no public rooms yet', 10, 30, '#93a092'); write(g, 'host one', 10, 44, '#93a092'); } list.slice(0, 5).forEach((r, i) => { const y = 29 + i * 14; write(g, i + 1, 10, y, HOT); write(g, r.code, 22, y, INK); write(g, r.n + '/10', SW - 10, y, DIM, 1, 1); }); foot(list.length ? 'number joins. del back' : 'del goes back'); }
    else { const bad = { offline: 'no line here. sign in', lost: 'the line dropped', full: 'that room is full' }[n.status], r = n.open().length; ['quick match', 'host public', 'host private', 'find rooms', ...(A.voice.can ? ['voice ' + (A.voice.on ? 'on' : 'off')] : [])].forEach((s, i) => { const y = 27 + i * 14; write(g, i + 1, 10, y, HOT); write(g, s, 22, y, INK); if (i === 3 && r) write(g, r, SW - 10, y, DIM, 1, 1); }); foot(bad || A.voice.state || 'or type a code', bad || A.voice.state ? HOT : DIM); }
    g.fillStyle = 'rgba(0,0,0,.13)'; for (let y = 0; y < SH; y += 2) g.fillRect(0, y, SW, 1); this.tex.needsUpdate = true;
  }
}
