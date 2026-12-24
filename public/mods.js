// Moderators: the two hammers, the badge, and the rack in the stump they hang on. The server decides who is one; nothing here can fake it.
import * as T from 'three';
import { write } from './font.js';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z);
// key, name on the computer, what is written on the tape
export const EVENTS = [['low', 'low gravity', 'low grav'], ['hunt', 'monster hunt', 'hunt'], ['dark', 'lights out', 'lights'], ['heads', 'big heads', 'heads'], ['freeze', 'freeze all', 'freeze'], ['bring', 'bring all', 'all here']];

const R = Math.random, hexa = h => '#' + h.toString(16).padStart(6, '0');
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new T.CanvasTexture(c); t.magFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
const specks = (g, w, h, n, cols, l = 1) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[R() * cols.length | 0]; g.fillRect(R() * w | 0, R() * h | 0, 1 + R() * l | 0, 1); } };
// lettering through a stencil that has been used too many times
function stencil(g, s, x, y, col, z, worn) { const c = document.createElement('canvas'); c.width = 200; c.height = 40; const q = c.getContext('2d'); write(q, s, 0, 0, col, z); const n = s.length * 6 * z * 7 * z; q.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n * worn; i++) q.fillRect(R() * s.length * 6 * z | 0, R() * 7 * z | 0, 1 + R() * 2 | 0, 1); g.drawImage(c, Math.round(x - (s.length * 6 * z - z) / 2), y); }
const tape = s => canvas(s.length * 6 + 9, 13, (g, w, h) => { g.fillStyle = '#cbbd95'; g.fillRect(0, 0, w, h); specks(g, w, h, w, ['#bcae85', '#d6c9a4'], 7); for (const x of [0, w - 1]) for (let y = 0; y < h; y++) if (R() < .5) g.clearRect(x, y, 1, 1); write(g, s, 5, 3, '#26221f'); });
const L = o => new T.MeshLambertMaterial(o);

export function makeHammer(kind, tex) {         // grip at 0,0,0, handle up +Y
  const g = new T.Group(), ban = kind === 2, add = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; }, H = ban ? .47 : .42;
  // a handle that was cut by hand: not quite straight, thicker at the end
  const ash = L({ map: canvas(16, 64, (q, w, h) => { q.fillStyle = ban ? '#5a4028' : '#8a6a43'; q.fillRect(0, 0, w, h); for (let i = 0; i < 44; i++) { q.fillStyle = i % 3 ? '#00000024' : '#ffffff1c'; q.fillRect(R() * w | 0, R() * h | 0, 1, 5 + R() * 22 | 0); } }) });
  const curve = new T.CatmullRomCurve3([v(.004, -.11, 0), v(0, -.02, .003), v(-.005, H * .5, -.004), v(0, H + .035, 0)]), shaft = new T.TubeGeometry(curve, 9, .0145, 6); add(shaft, ash); add(new T.CylinderGeometry(.017, .021, .03, 6), ash, .004, -.115, 0);
  // the grip: friction tape on one, cord on the other
  const wrap = L({ color: ban ? 0x1d1b1a : 0xa08a60 }); for (let i = 0; i < 9; i++) { const o = add(new T.CylinderGeometry(ban ? .0185 : .0178, ban ? .0175 : .0178, .0135, 6), wrap, 0, -.075 + i * .0142, 0); o.rotation.set((R() - .5) * .16, R(), .13); }
  if (!ban) {                                   // a barrel mallet, turned from one lump of wood, two iron hoops
    const grain = L({ map: canvas(64, 32, (q, w, h) => { q.fillStyle = '#9a7443'; q.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { q.fillStyle = ['#7f5c32', '#b08a55', '#8b6638'][i % 3]; q.fillRect(R() * w | 0, R() * h | 0, 1, 3 + R() * 14 | 0); } specks(q, w, h, 20, ['#4c351d'], 2); }) }), end = L({ map: canvas(24, 24, (q, w, h) => { q.fillStyle = '#b48d58'; q.fillRect(0, 0, w, h); for (let r = 11; r > 0; r -= 2) { q.strokeStyle = r % 4 === 3 ? '#8a6638' : '#a27b47'; q.strokeRect(12 - r + .5, 12 - r + .5, r * 2 - 1, r * 2 - 1); } specks(q, w, h, 30, ['#6b4c28', '#c9a874'], 2); }) }), hoop = L({ map: tex.metal, color: 0x9d9488 });
    const pr = [[.066, 0], [.075, .03], [.079, .105], [.075, .18], [.066, .21]].map(([r, y]) => new T.Vector2(r, y - .105)); const body = add(new T.LatheGeometry(pr, 10), grain, 0, H, 0); body.rotation.z = Math.PI / 2; for (const x of [-1, 1]) { const e = add(new T.CircleGeometry(.066, 10), end, x * .105, H, 0); e.rotation.y = x * Math.PI / 2; const h = add(new T.CylinderGeometry(.0805, .0805, .017, 10, 1, true), hoop, x * .066, H, 0); h.rotation.z = Math.PI / 2; h.material.side = T.DoubleSide; }
    const mark = canvas(30, 12, q => stencil(q, 'kick', 15, 2, '#2c1a0d', 1, .03)); for (const z of [1, -1]) { const m = add(new T.PlaneGeometry(.105, .042), new T.MeshLambertMaterial({ map: mark, transparent: true, alphaTest: .3 }), 0, H, z * .0815); if (z < 0) m.rotation.y = Math.PI; }
    const thong = add(new T.TorusGeometry(.035, .003, 4, 9), wrap, .005, -.16, 0); thong.scale.y = 1.4;
  } else {                                      // an old sledge head, red paint mostly knocked off it
    const paint = canvas(64, 40, (q, w, h) => { q.fillStyle = '#7c241b'; q.fillRect(0, 0, w, h); specks(q, w, h, 120, ['#8f2f23', '#66190f'], 5); for (let i = 0; i < 15; i++) { const x = R() < .5 ? R() * 9 : w - R() * 9, y = R() * h; q.fillStyle = '#3b3936'; for (let k = 0; k < 9; k++) q.fillRect(x + (R() - .5) * 9 | 0, y + (R() - .5) * 7 | 0, 2 + R() * 3 | 0, 1 + R() * 2 | 0); } specks(q, w, h, 26, ['#8d877c', '#5b2f1c'], 2); }), red = L({ map: paint }), steel = L({ map: canvas(24, 24, (q, w, h) => { q.fillStyle = '#6d6a64'; q.fillRect(0, 0, w, h); specks(q, w, h, 90, ['#86827a', '#57544f', '#a19c92'], 4); specks(q, w, h, 14, ['#5b2b16'], 3); }) });
    const w = .074, l = .125, face = new T.CylinderGeometry(w * .8, w * .86, .022, 8), mid = new T.CylinderGeometry(w, w, l * 1.5, 8); const m = add(mid, red, 0, H, 0); m.rotation.set(0, 0, Math.PI / 2); m.geometry.rotateY(Math.PI / 8); for (const x of [-1, 1]) { const n = add(new T.CylinderGeometry(w * .8, w, .026, 8).rotateY(Math.PI / 8), red, x * (l * .75 + .013), H, 0); n.rotation.z = -x * Math.PI / 2; const f = add(face.clone().rotateY(Math.PI / 8), steel, x * (l * .75 + .037), H, 0); f.rotation.z = -x * Math.PI / 2; }
    const mark = canvas(40, 24, q => { stencil(q, 'ban', 20, 4, '#e6dcc6', 2, .03); q.fillStyle = '#e6dcc6'; for (const [x, n] of [[8, 4], [21, 6], [30, 3]]) q.fillRect(x, 17, 1, n); }); for (const z of [1, -1]) { const d = add(new T.PlaneGeometry(.12, .062), new T.MeshLambertMaterial({ map: mark, transparent: true, alphaTest: .3 }), 0, H - .002, z * (w * .925 + .0015)); if (z < 0) d.rotation.y = Math.PI; }
    add(new T.BoxGeometry(.02, .012, .03), steel, 0, H + w * .93, 0); }
  g.userData.tip = H; g.traverse(o => o.frustumCulled = false); return g;
}
export function makeBadge() {                   // a stamped tin star, ball tips, MOD punched across a bar
  const g = new T.Group(), brass = L({ map: canvas(32, 32, (q, w, h) => { q.fillStyle = '#b48a38'; q.fillRect(0, 0, w, h); specks(q, w, h, 110, ['#c79d49', '#9c7429', '#d9b566'], 4); specks(q, w, h, 20, ['#5f4a1e'], 2); }), emissive: 0x1d1405 }), dull = L({ color: 0x6f5626 });
  const star = (r1, r2) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28319 + Math.PI / 2, r = i & 1 ? r2 : r1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return s; };
  const ex = (s, d, z, m) => { const o = new T.Mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 1 }), m); o.position.z = z; g.add(o); }; ex(star(.225, .108), .022, -.011, brass);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28319 + Math.PI / 2, b = new T.Mesh(new T.IcosahedronGeometry(.027, 1), brass); b.position.set(Math.cos(a) * .238, Math.sin(a) * .238, 0); g.add(b); } for (const k of [1, -1]) { const ring = new T.Mesh(new T.TorusGeometry(.094, .007, 4, 18), dull); ring.position.z = k * .02; g.add(ring); }
  const t = canvas(28, 12, (q, w, h) => { q.fillStyle = '#c79d49'; q.fillRect(0, 0, w, h); q.fillStyle = '#8d6824'; q.fillRect(0, 0, w, 1); q.fillRect(0, h - 1, w, 1); write(q, 'mod', 6, 2, '#2b1f0c'); q.fillStyle = '#5f4a1e'; q.fillRect(2, 5, 1, 1); q.fillRect(25, 5, 1, 1); }), side = brass, front = L({ map: t, emissive: 0x1d1405 }); const bar = new T.Mesh(new T.BoxGeometry(.225, .092, .064), [side, side, side, side, front, front]); g.add(bar); g.traverse(o => o.frustumCulled = false); return g;
}
// puts whatever an ape should be wearing on it
export function dress(ape, tex, hammer, badge) {
  if (ape.hk !== hammer) { ape.hk = hammer; if (ape.ham) { ape.ham.removeFromParent(); ape.ham = null; } if (hammer) { ape.ham = makeHammer(hammer, tex); ape.root.add(ape.ham); ape.ham.scale.setScalar(1 / ape.root.scale.x); } }
  if (!!ape.badge !== !!badge) { if (badge) { ape.badge = makeBadge(); ape.badge.position.set(0, 2.05, 0); ape.badge.scale.setScalar(2.1); ape.b.head.add(ape.badge); } else { ape.badge.removeFromParent(); ape.badge = null; } } if (ape.badge) ape.badge.rotation.y = ape.t * 1.1;
}
export function carryHammer(ape, hand, tip) {   // the handle runs through the right fist
  if (!ape.ham) return; const up = new V().crossVectors(hand.dir, hand.palm), y = (hand.shaft || hand.dir.clone().multiplyScalar(.6).addScaledVector(up, .8)).clone().normalize(), z = hand.palm.clone().addScaledVector(y, -hand.palm.dot(y)); if (z.lengthSq() < 1e-4) z.copy(up); z.normalize();
  const q = new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(y, z), y, z)); ape.root.updateMatrixWorld(true); ape.ham.position.copy(ape.root.worldToLocal(hand.p.clone().addScaledVector(hand.dir, -.02))); ape.ham.quaternion.copy(ape.root.quaternion).invert().multiply(q); tip?.copy(hand.p).addScaledVector(y, ape.ham.userData.tip);
}

export class Rack {
  // a painted tool board: every tool has its outline, so you can see what is missing
  constructor(at, tex, lit, api) {
    this.api = api; const g = this.g = new T.Group(); g.position.copy(at); g.rotation.y = Math.PI; this.hot = []; this.was = [null, null]; g.updateMatrixWorld(true);
    const lamp = (x, y, z = .06) => lit(g.localToWorld(v(x, y, z)), v(0, 0, -1)), flat = (geo, map, x, y, z, rz = 0) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map, color: lamp(x, y), transparent: true, alphaTest: .4 })); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); return m; };
    const W = 1.72, H = .92, Y = .88, PX = 110, X = x => (x + W / 2) * PX, YY = y => (Y + H / 2 - y) * PX, HX = [-.52, -.1], SX = [-.68, -.42, -.16, .1, .36], BY = .6;
    const face = canvas(W * PX | 0, H * PX | 0, (q, w, h) => {
      q.fillStyle = '#4d5a48'; q.fillRect(0, 0, w, h); specks(q, w, h, 900, ['#465343', '#55634f', '#4a5646'], 9); for (let i = 0; i < 12; i++) { q.fillStyle = '#00000012'; q.fillRect(R() * w | 0, 0, 1 + R() * 3 | 0, h * (.3 + R() * .7) | 0); }
      q.fillStyle = '#b9b7a0'; const out = (cx, cy, r, l, H2) => { q.fillRect(X(cx) - 3 | 0, YY(cy + H2) | 0, 6, (H2 + .13) * PX | 0); q.fillRect(X(cx) - l * PX | 0, YY(cy + H2 + r) | 0, l * 2 * PX | 0, r * 2 * PX | 0); }; out(HX[0], .785, .09, .118, .42); out(HX[1], .75, .085, .142, .47);        // the painted shadows
      q.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 - Math.PI / 2, r = (i & 1 ? .07 : .155) * PX; q[i ? 'lineTo' : 'moveTo'](X(.42) + Math.cos(a) * r, YY(1.06) + Math.sin(a) * r); } q.fill();
      for (let i = 0; i < 26; i++) { const e = R() * 4 | 0, x = e < 2 ? (e ? w - R() * 7 : R() * 7) : R() * w, y = e < 2 ? R() * h : e === 2 ? R() * 6 : h - R() * 6; for (let k = 0; k < 7; k++) { q.fillStyle = R() < .6 ? '#5a3a24' : '#8b8b80'; q.fillRect(x + (R() - .5) * 8 | 0, y + (R() - .5) * 6 | 0, 1 + R() * 4 | 0, 1 + R() * 2 | 0); } } specks(q, w, h, 60, ['#6b4a30', '#7d7f70'], 3); for (const x of [4, w - 6]) for (const y of [4, h - 6]) { q.fillStyle = '#23211e'; q.fillRect(x, y, 3, 3); q.fillStyle = '#8e8a7e'; q.fillRect(x, y, 1, 1); } });
    { const geo = new T.PlaneGeometry(W, H, 12, 7), p = geo.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const k = lamp(p.getX(i), Y + p.getY(i), .05); c.push(k.r, k.g, k.b); } geo.setAttribute('color', new T.Float32BufferAttribute(c, 3)); const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: face, vertexColors: true })); m.position.set(0, Y, .034); g.add(m); }
    const nail = (x, y) => { const n = new T.Mesh(new T.CylinderGeometry(.006, .006, .1, 5), L({ color: 0x4c4843 })); n.position.set(x, y, .08); n.rotation.x = Math.PI / 2 - .12; g.add(n); }, item = (id, o, x, y, z, r, dy) => { o.position.set(x, y, z); g.add(o); this.hot.push({ id, o, at: v(x, y + dy, z), r }); };
    for (const [i, x] of HX.entries()) for (const s of [-.028, .028]) nail(x + s, i ? 1.14 : 1.12); nail(.42, 1.17); item(1, makeHammer(1, tex), HX[0], .785, .125, .24, .34); item(2, makeHammer(2, tex), HX[1], .75, .125, .25, .38); const b = makeBadge(); b.scale.setScalar(.66); b.rotation.z = .07; item('badge', b, .42, 1.06, .062, .19, 0);
    // switches off some dead machine, each on its own tin box, with tape under them
    const tin = L({ map: tex.metal, color: 0x9a948a }), black = L({ color: 0x1b1a19 }), steel = L({ color: 0xa8a297 }); this.sw = {};
    EVENTS.forEach(([k, , label], i) => { const push = k === 'bring', x = push ? .655 : SX[i], box = new T.Mesh(new T.BoxGeometry(push ? .19 : .13, push ? .17 : .14, .05), tin), y = BY + (push ? .01 : 0); box.position.set(x, y, .06); box.rotation.z = (R() - .5) * .05; g.add(box);
      if (push) { const ring = new T.Mesh(new T.CylinderGeometry(.075, .08, .02, 12), black), cap = new T.Mesh(new T.CylinderGeometry(.055, .062, .05, 12), L({ color: 0x9c3322 })); for (const o of [ring, cap]) { o.rotation.x = Math.PI / 2; g.add(o); } ring.position.set(x, y, .09); cap.position.set(x, y, .115); this.sw[k] = { cap, p: 0 }; }
      else { const slot = new T.Mesh(new T.BoxGeometry(.03, .085, .006), black); slot.position.set(x, y - .012, .086); g.add(slot); const lev = new T.Group(), rod = new T.Mesh(new T.CylinderGeometry(.007, .009, .09, 6), steel), knob = new T.Mesh(new T.IcosahedronGeometry(.0185, 1), black); rod.position.y = .045; knob.position.y = .094; lev.add(rod, knob); lev.position.set(x, y - .012, .085); g.add(lev); const lens = new T.Mesh(new T.IcosahedronGeometry(.0125, 1), new T.MeshBasicMaterial({ color: 0x35100a })); lens.position.set(x, y + .056, .09); g.add(lens); this.sw[k] = { lev, lens, a: 0 }; }
      const t = tape(label), w = t.image.width * .0031; flat(new T.PlaneGeometry(w, .04), t, x, BY - .112, .037, (R() - .5) * .09); this.hot.push({ id: k, o: box, at: v(x, y, .11), r: push ? .16 : .14 }); });
    g.traverse(o => { if (o.material?.isMeshLambertMaterial && !o.userData.dim) { o.userData.dim = 1; } }); g.updateMatrixWorld(true); this.inv = g.matrixWorld.clone().invert();
  }
  tick(mod, hammer, badge, live, dt) { for (const h of this.hot) { if (h.id === 1 || h.id === 2) h.o.visible = !(mod && hammer === h.id); if (h.id === 'badge') h.o.visible = !(mod && badge); }
    for (const k in this.sw) { const s = this.sw[k], on = !!live[k]; if (s.cap) { s.p *= Math.exp(-dt * 7); s.cap.position.z = .115 - s.p * .028; } else { s.a += ((on ? 1 : 0) - s.a) * Math.min(1, dt * 16); s.lev.rotation.x = 2.05 - s.a * 1.4; s.lens.material.color.setHex(on ? 0xff5a2c : 0x35100a); } } }
  use(id) { if (this.sw[id]?.cap) this.sw[id].p = 1; this.api(id); }
  touch(i, p) { const q = p.clone().applyMatrix4(this.inv), h = this.hot.reduce((b, h) => { const d = q.distanceTo(h.at); return d < h.r * .75 && (!b || d < b.d) ? { h, d } : b; }, null)?.h; if (h !== this.was[i]) { this.was[i] = h; if (h) { this.use(h.id); return true; } } return false; }
  click(ray) { const o = ray.origin.clone().applyMatrix4(this.inv), d = ray.direction.clone().transformDirection(this.inv), t = (.09 - o.z) / d.z; if (!(t > 0 && t < 2.6)) return false; const q = o.addScaledVector(d, t), h = this.hot.reduce((b, h) => { const l = q.distanceTo(h.at); return l < h.r && (!b || l < b.l) ? { h, l } : b; }, null)?.h; if (h) this.use(h.id); return !!h; }
}

// the grate over the vent. it swings open for a mod and stays shut for everybody else
export class Vent {
  constructor(at, tex, lit) {
    const g = this.g = new T.Group(); g.position.copy(at); this.at = at.clone().add(v(0, .6, 0)); this.k = 0; const c = lit(at.clone().add(v(0, .6, -.3)), v(0, 0, -1)), dim = (map, m = 1) => new T.MeshBasicMaterial({ map, color: c.clone().multiplyScalar(m) }), steel = dim(tex.steel, 1.5), under = dim(tex.steel, .8), bolt = new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(.5) });
    const d = this.door = new T.Group(); d.position.set(-.5, 0, -.09); g.add(d); const add = (x, y, z, a, b, e, m = steel) => { const o = new T.Mesh(new T.BoxGeometry(a, b, e), m); o.position.set(x, y, z); d.add(o); return o; };
    for (const x of [.035, .965]) add(x, .6, 0, .07, 1.2, .035); for (const y of [.035, 1.165]) add(.5, y, 0, .93, .07, .035); add(.5, .6, .004, .05, 1.1, .02, under);
    for (let i = 0; i < 11; i++) { const s = add(.5, .125 + i * .095, 0, .87, .075, .01, i === 7 ? under : steel); s.rotation.x = .62; if (i === 7) s.rotation.z = .035; } for (const x of [.035, .965]) for (const y of [.035, .6, 1.165]) { const o = new T.Mesh(new T.CylinderGeometry(.013, .013, .012, 6), bolt); o.rotation.x = Math.PI / 2; o.position.set(x, y, -.022); d.add(o); }
    const s = canvas(84, 21, (q, w, h) => { q.fillStyle = '#6a5136'; q.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { q.fillStyle = i & 1 ? '#59432b' : '#7a6042'; q.fillRect(R() * w | 0, R() * h | 0, 5 + R() * 20 | 0, 1); } stencil(q, 'mods only', 42, 7, '#dcd2b6', 1, .06); q.fillStyle = '#1d1a17'; q.fillRect(41, 1, 2, 2); }), m = new T.Mesh(new T.BoxGeometry(.78, .195, .022), dim(s, 1.3)); m.position.set(.02, 1.45, -.03); m.rotation.z = -.045; g.add(m);
  }
  // true while you can get through
  tick(mod, head, dt) { const want = mod && head.distanceTo(this.at) < 1.9 || head.z > this.at.z ? 1 : 0; this.k += Math.max(-dt * 2.2, Math.min(dt * 2.2, want - this.k)); const k = this.k; this.door.rotation.y = k * k * (3 - 2 * k) * 1.95; return k > .45; }
}
