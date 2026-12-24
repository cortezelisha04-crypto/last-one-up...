// The whole place, built from code: ground, trees, stump, lodge, water tower, tree platforms, cave and gate.
import * as T from 'three';
import { World } from './physics.js';
import { makeTextures, seeded } from './textures.js';
import { buildFacility, buildMine } from './places.js';
const V = T.Vector3, v = (x, y, z) => new V(x, y, z), PI = Math.PI;
const SURF = { grass: 'grass', dirt: 'dirt', rock: 'rock', bark: 'bark', leaf: 'leaves', pine: 'leaves', plank: 'wood', plastic: 'wood', dark: 'wood', shingle: 'wood', concrete: 'rock', metal: 'metal', steel: 'metal', water: 'water', tile: 'rock', lino: 'rock', paint: 'rock', ceil: 'rock', flesh: 'dirt', glass: 'metal', rack: 'metal', vend: 'metal', crystal: 'rock', haz: 'rock' };
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const STUMP = v(0, 0, 33), GATE = v(0, 0, -40), LODGE = v(-22, 0, -22), TOWER = v(24, 0, -23), PIT = v(-8.6, 0, 24.6), CAMP = v(9.6, 0, 22.4), BUNK = v(13, 0, -30.5);
const ROAD = [[0, -44], [-1, -30], [2, -19], [2.5, -8], [2.5, 3], [5, 14], [1.5, 25], [0, 29]], ROAD2 = [[0, -26], [-9, -17], [-21.5, -14.5]];
const FLAT = [[0, 33, 5, .5], [-22, -21, 9, 1.1], [24, -23, 4.5, 1.4], [0, -40, 5, .2], [-32, 7.5, 9, .7], [0, 39, 4.5, .35], [-8.6, 24.6, 3.6, .25], [9.6, 22.4, 2.6, .2], [13, -30, 4.2, .3]];
const CAVE = [[-25.5, 13], [-29, 14.2], [-33, 13.4], [-35.6, 10], [-35.4, 6], [-33, 2.6], [-29, 1.6], [-25.5, 2.6]];
const HALF = 48;
const yard = (x, z) => Math.max(Math.abs(x) - 2.3, Math.abs(z - 39.2) - 2.5, 0);      // the bank is dug out round the steel box

function segDist(p, x, z) { let d = 1e9; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return d; }
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), w = s(z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - w) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * w; }
const ravine = x => -3 + 3.5 * Math.sin(x * .11 + .4) + Math.sin(x * .31) * .8;
export const WATER_Y = -2.55;
export function height(x, z) {
  let h = noise(x / 13 + 9, z / 13 + 4) * 2.4 - .7 + noise(x / 4.5, z / 4.5) * .5;
  for (const [fx, fz, r, fh] of FLAT) { const k = 1 - smooth(r * .72, r * 1.35, Math.hypot(x - fx, z - fz)); h += (fh - h) * k; }
  const rd = Math.min(segDist(ROAD, x, z), segDist(ROAD2, x, z)); h -= .18 * (1 - smooth(.8, 2, rd));
  const c = Math.abs(z - ravine(x)); h -= (3.7 + h * .5) * (1 - smooth(1.1, 4.3, c));
  const d = Math.max(Math.abs(x), Math.abs(z)) + noise(x / 5 + 40, z / 5) * 3.5 - 1.5, notch = 1 - (1 - smooth(3.4, 5, Math.abs(x))) * smooth(-34, -37, z);
  h += (smooth(39, 46, d) * 12 + smooth(39, 43, d) * noise(x / 3, z / 3) * 2.5) * notch * smooth(0, 3.3, yard(x, z));
  return h;
}

export class Builder {
  constructor() { this.parts = {}; this.solid = new World(200); this.shade = new World(200); this.lamps = []; this.climbs = []; }
  part(m) { return this.parts[m] ||= { p: [], n: [], uv: [], w: [] }; }
  tri(m, a, b, c, ua, ub, uc, na, nb, nc) {
    const q = this.part(m), n = na || new V().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    for (const [p, u, k] of [[a, ua, na || n], [b, ub, nb || n], [c, uc, nc || n]]) { q.p.push(p.x, p.y, p.z); q.n.push(k.x, k.y, k.z); q.uv.push(u[0], u[1]); }
  }
  collide(a, b, c, surf, solid = true) { if (solid === null) return; if (solid) this.solid.add(a, b, c, surf); this.shade.add(a, b, c, surf); }
  // a quad, counter-clockwise from the outside, cut up small enough to hold light
  quad(m, a, b, c, d, o = {}) {
    const w = a.distanceTo(b), h = a.distanceTo(d), nu = Math.min(24, Math.max(1, Math.round(w / (o.cut || 1.1)))), nv = Math.min(24, Math.max(1, Math.round(h / (o.cut || 1.1))));
    const P = (i, j) => { const u = i / nu, k = j / nv; return a.clone().multiplyScalar((1 - u) * (1 - k)).addScaledVector(b, u * (1 - k)).addScaledVector(c, u * k).addScaledVector(d, (1 - u) * k); };
    const turn = o.turn ?? ((m === 'plank') && h > w), s = .5, ou = o.ou || 0, ov = o.ov || 0;
    const U = (i, j) => { const x = i / nu * w * s + ou, y = j / nv * h * s + ov; return turn ? [y, x] : [x, y]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { this.tri(m, P(i, j), P(i + 1, j), P(i + 1, j + 1), U(i, j), U(i + 1, j), U(i + 1, j + 1)); this.tri(m, P(i, j), P(i + 1, j + 1), P(i, j + 1), U(i, j), U(i + 1, j + 1), U(i, j + 1)); }
    if (o.solid !== null) { const f = o.surf || SURF[m]; this.collide(a, b, c, f, o.solid !== false); this.collide(a, c, d, f, o.solid !== false); }
  }
  box(m, x, y, z, sx, sy, sz, o = {}) {
    const M = new T.Matrix4().compose(v(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), v(1, 1, 1));
    const p = (i, j, k) => v(i * sx / 2, j * sy / 2, k * sz / 2).applyMatrix4(M), r = hash(Math.round(x * 97), Math.round(z * 89 + y * 53)), q = { ...o, ou: r, ov: Math.floor(r * 4) / 4 };
    this.quad(m, p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), q); this.quad(m, p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), q);
    this.quad(m, p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), q); this.quad(m, p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), q);
    this.quad(m, p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), q); this.quad(m, p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), q);
  }
  tube(m, pts, rad, sides, o = {}) {
    let u = null; const rings = pts.map((p, i) => {
      const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      u = (u || (Math.abs(t.y) > .9 ? v(1, 0, 0) : v(0, 1, 0))).clone(); u.addScaledVector(t, -u.dot(t)).normalize(); const w = new V().crossVectors(t, u);
      return Array.from({ length: sides }, (_, k) => { const a = k / sides * 2 * PI, r = rad[i] * (o.lump ? 1 + (hash(k * 7 + i, Math.round(p.x * 31 + p.z * 17)) - .5) * o.lump : 1); return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); });
    });
    let run = 0; const f = o.surf || SURF[m];
    for (let i = 1; i < pts.length; i++) {
      const len = pts[i].distanceTo(pts[i - 1]), wide = Math.max(1, Math.round(Math.max(...rad) * 2 * PI / 2));
      for (let k = 0; k < sides; k++) { const a = rings[i - 1][k], b = rings[i - 1][(k + 1) % sides], c = rings[i][(k + 1) % sides], d = rings[i][k], u0 = k / sides * wide, u1 = (k + 1) / sides * wide, v0 = run / 2, v1 = (run + len) / 2;
        this.tri(m, a, b, c, [u0, v0], [u1, v0], [u1, v1]); this.tri(m, a, c, d, [u0, v0], [u1, v1], [u0, v1]); this.collide(a, b, c, f, o.solid === null ? null : o.solid !== false); this.collide(a, c, d, f, o.solid === null ? null : o.solid !== false); }
      run += len;
    }
    for (const [i, flip] of [[0, true], [pts.length - 1, false]]) if (!(o.open && !flip) && rad[i] > .02) for (let k = 0; k < sides; k++) { const a = rings[i][k], b = rings[i][(k + 1) % sides], c = pts[i]; const q = flip ? [c, b, a] : [c, a, b]; this.tri(o.cap || m, ...q, [.5, .5], [k & 1, 0], [1 - (k & 1), 1]); this.collide(...q, f, o.solid === null ? null : o.solid !== false); }
  }
  lump(m, c, rx, ry, rz, seed, o = {}) { if (m === 'leaf') (this.crowns ||= []).push({ c: c.clone(), rx, ry, rz, s: seed });      // a rough low-poly ball: boulders and leaf clumps
    const g = new T.IcosahedronGeometry(1, o.detail ?? 1).getAttribute('position'), P = [];
    for (let i = 0; i < g.count; i++) { const x = g.getX(i), y = g.getY(i), z = g.getZ(i), k = 1 + (hash(Math.round(x * 40 + .137) + seed * 13, Math.round(y * 40 + .137) * 3 + Math.round(z * 40 + .137) * 7) - .5) * (o.rough ?? .4); P.push(v(c.x + x * rx * k, c.y + Math.max(y, o.floor ?? -2) * ry * k, c.z + z * rz * k)); }
    for (let i = 0; i < P.length; i += 3) { const [a, b, d] = [P[i], P[i + 1], P[i + 2]], n = new V().crossVectors(b.clone().sub(a), d.clone().sub(a)), ax = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z)) ? 1 : Math.abs(n.x) > Math.abs(n.z) ? 0 : 2; const U = p => ax === 1 ? [p.x / 2, p.z / 2] : ax === 0 ? [p.z / 2, p.y / 2] : [p.x / 2, p.y / 2]; this.tri(m, a, b, d, U(a), U(b), U(d)); this.collide(a, b, d, SURF[m], o.solid !== false); }
  }
  lamp(x, y, z, col, power, range) { this.lamps.push({ x, y, z, r: col[0] * power, g: col[1] * power, b: col[2] * power, range }); }
}
const SODIUM = [1, .55, .2], BULB = [1, .74, .42], COLD = [.62, .85, .8];

export function buildMap() {
  const B = new Builder(), rnd = seeded(2024), glow = [], fuses = [];
  const bulb = (x, y, z, col, power, range, size = .09) => { B.lamp(x, y, z, col, power, range); glow.push({ x, y, z, col, size }); };

  /* ground */
  { const H = new Map(), h = (i, j) => { const k = i * 1000 + j; if (!H.has(k)) H.set(k, height(i, j)); return H.get(k); };
    const nrm = (x, z) => v(h(x - 1, z) - h(x + 1, z), 2, h(x, z - 1) - h(x, z + 1)).normalize();
    for (let z = -HALF; z < HALF; z++) for (let x = -HALF; x < HALF; x++) {
      const P = [[x, z + 1], [x + 1, z + 1], [x + 1, z], [x, z]].map(([a, b]) => v(a, h(a, b), b)), cx = x + .5, cz = z + .5;
      if (Math.abs(cx) < 2 && cz < -40) continue;
      const lo = Math.min(...P.map(p => p.y)), hi = Math.max(...P.map(p => p.y));
      const kind = (x, z) => { const road = Math.min(segDist(ROAD, x, z), segDist(ROAD2, x, z)); return hi - lo > 1.15 ? 'rock' : road < 1.2 + noise(x, z) * .8 || Math.abs(z - ravine(x)) < 2 || Math.hypot(x, z - 33) < 2.8 || segDist(CAVE, x, z) < 1.7 ? 'dirt' : 'grass'; };
      const ns = P.map(p => nrm(p.x, p.z)), u = P.map(p => [p.x / 2, p.z / 2]), wet = (lo + hi) / 2 < WATER_Y;
      const wt = P.map((p, i) => { const road = Math.min(segDist(ROAD, p.x, p.z), segDist(ROAD2, p.x, p.z)), k = 1 - smooth(.75, 2.15, road - (noise(p.x * .8, p.z * .8) - .5) * .9), w = 1 - smooth(1.6, 2.9, Math.abs(p.z - ravine(p.x))), s = 1 - smooth(2.3, 3.6, Math.hypot(p.x, p.z - 33)), c = 1 - smooth(1.2, 2.2, segDist(CAVE, p.x, p.z)); return [Math.max(k, w, s, c), 1 - smooth(.6, .8, ns[i].y)]; });
      for (const [a, b, c] of hash(x, z) < .5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) { const m = kind((P[a].x + P[b].x + P[c].x) / 3, (P[a].z + P[b].z + P[c].z) / 3), surf = wet ? 'water' : SURF[m]; B.tri('ground', P[a], P[b], P[c], u[a], u[b], u[c], ns[a], ns[b], ns[c]); B.part('ground').w.push(...wt[a], ...wt[b], ...wt[c]); B.collide(P[a], P[b], P[c], surf); }
    }
    for (let x = -46; x < 46; x += 2) { const w = 3.2, a = ravine(x), b = ravine(x + 2); B.quad('water', v(x, WATER_Y, a + w), v(x + 2, WATER_Y, b + w), v(x + 2, WATER_Y, b - w), v(x, WATER_Y, a - w), { solid: null }); }
    for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {     // unseen walls at the top of the cliffs, open at the gate
      const e = 46.5, A = v(a * e, 0, b * e), C = v(c * e, 0, d * e); const put = (p, q) => { const t = p.clone(), w = q.clone(); t.y = w.y = 40; p.y = q.y = b === -1 && d === -1 ? 7 : -8; B.solid.add(q, p, t, 'rock'); B.solid.add(q, t, w, 'rock'); }; put(A, C); }
  }

  const shop = {}, mirrors = [], F = height(0, 33) + .5;      // floor of the vent and the mods' room
  /* the hollow stump you start in */
  { const { x: sx, z: sz } = STUMP, n = 16, y0 = height(sx, sz) - .3, top = Array.from({ length: n }, (_, i) => y0 + 5.7 + hash(i, 5) * 1.7), P = (i, r, y) => { const a = (i + .5) / n * 2 * PI; return v(sx + Math.sin(a) * r, y, sz + Math.cos(a) * r); };
    const out = (i, y) => 3.05 + .95 * Math.exp(-(y - y0) * 1.5) + (hash(i % n, 9) - .5) * .28, IN = 2.65, hole = i => i === 7 || i === 6;
    for (let i = 0; i < n; i++) { const j = i + 1, T0 = top[i], T1 = top[j % n], uo = i * .625;
      const wall = (a0, a1, b0, b1) => { const m1 = (a0 + b0) / 2, m2 = (a1 + b1) / 2;
        B.quad('bark', P(i, out(i, a0), a0), P(j, out(j, a1), a1), P(j, out(j, m2), m2), P(i, out(i, m1), m1), { ou: uo, turn: false }); B.quad('bark', P(i, out(i, m1), m1), P(j, out(j, m2), m2), P(j, out(j, b1), b1), P(i, out(i, b0), b0), { ou: uo, turn: false });
        B.quad('plank', P(j, IN, a1), P(i, IN, a0), P(i, IN, b0), P(j, IN, b1), { ou: uo, turn: true }); };
      const cap = (a, b, up) => up ? B.quad('plank', P(i, out(i, a), a), P(j, out(j, b), b), P(j, IN, b), P(i, IN, a)) : B.quad('plank', P(i, IN, a), P(j, IN, b), P(j, out(j, b), b), P(i, out(i, a), a));
      if (hole(i)) { const s = y0 + 1.05, l = y0 + 2.75; wall(y0, y0, s, s); cap(s, s, true); wall(l, l, T0, T1); cap(l, l, false);
        for (const [k, side] of [[i, i === 6], [j, i === 7]]) if (side) { const a = P(k, IN, s), b = P(k, out(k, s), s), c = P(k, out(k, l), l), d = P(k, IN, l); k === 6 ? B.quad('plank', b, a, d, c) : B.quad('plank', a, b, c, d); } }
      else if (i === 15) { const s = F - .03, l = F + 1.23; wall(y0, y0, s, s); wall(l, l, T0, T1); cap(s, s, true); cap(l, l, false); }
      else wall(y0, y0, T0, T1);
      cap(T0, T1, true); }
    for (let i = 0; i < 7; i++) { const a = [0.78, 1.2, 2.1, 4.2, 5, 5.8, 2.6][i], d = v(Math.sin(a), 0, Math.cos(a)), s = v(sx, y0, sz); const pt = (r, h) => { const p = s.clone().addScaledVector(d, r); p.y = height(p.x, p.z) + h; return p; }; B.tube('bark', [pt(3, .9), pt(4, .35), pt(5.2, .05), pt(6.4, -.25)], [.5, .36, .22, .08], 6); }
    { // upstairs: a plank floor with a hole for the stairs, and the stairs round the back wall
      const D = PI / 180, U = y0 + 3.17, at = (a, r, y) => v(sx + Math.sin(a * D) * r, y, sz + Math.cos(a * D) * r), open = i => i >= 12 && i <= 14, R1 = 1.32, fan = (pts, up) => { for (let i = 1; i < pts.length - 1; i++) { const t = up ? [pts[0], pts[i], pts[i + 1]] : [pts[0], pts[i + 1], pts[i]]; B.tri('plank', ...t, ...t.map(p => [p.x / 2, p.z / 2])); B.collide(...t, 'wood'); } };
      for (let i = 0; i < n; i++) { const a = (i + .5) * 22.5, b = a + 22.5, W = 2.68; for (const [y, up] of [[U, true], [U - .12, false]]) { fan([at(0, 0, y), at(a, R1 / 2, y), at(b, R1 / 2, y)], up); fan([at(a, R1 / 2, y), at(a, R1, y), at(b, R1, y), at(b, R1 / 2, y)], up); if (!open(i)) { fan([at(a, R1, y), at(a, 2, y), at(b, 2, y), at(b, R1, y)], up); fan([at(a, 2, y), at(a, W, y), at(b, W, y), at(b, 2, y)], up); } }
        if (open(i)) B.quad('plank', at(b, R1, U - .12), at(a, R1, U - .12), at(a, R1, U), at(b, R1, U)); }
      B.quad('plank', at(281.25, 2.68, U - .12), at(281.25, R1, U - .12), at(281.25, R1, U), at(281.25, 2.68, U)); B.quad('plank', at(348.75, R1, U - .12), at(348.75, 2.68, U - .12), at(348.75, 2.68, U), at(348.75, R1, U));
      for (const a of [30, 105, 160]) { const p = at(a, 1.33, 0); B.box('plank', p.x, U - .19, p.z, .13, .14, 2.66, { ry: a * D }); }
      const N = 11, a0 = 247, a1 = 343, g = y0 + .3, up = i => g + (i + 1) * (U - g) / (N + 1); for (let i = 0; i < N; i++) { const a = a0 + (a1 - a0) * i / (N - 1), p = at(a, 2.0, up(i)); B.box('plank', p.x, p.y - .035, p.z, .4, .07, 1.24, { ry: a * D, turn: true }); const q = at(a, 1.46, 0); if (i % 2 === 0) B.box('plank', q.x, (g + p.y) / 2 - .05, q.z, .08, p.y - g, .08, { ry: a * D }); }
      for (let i = -1; i < N; i++) { const st = (a1 - a0) / (N - 1), a = a0 + st * (i - .5), b = a + st, ya = i < 0 ? g - .02 : up(i), yb = up(i + 1), A = at(a, 1.38, ya), Bb = at(a, 2.6, ya), C = at(b, 2.6, yb), E = at(b, 1.38, yb); B.solid.add(A, Bb, C, 'wood'); B.solid.add(A, C, E, 'wood'); }      // your belly slides up a slope, not a saw
      // rails: round the hole, and up the open side of the stairs
      const post = (a, r, y, h) => { const p = at(a, r, y + h / 2); B.box('plank', p.x, p.y, p.z, .07, h, .07, { ry: a * D }); }, bar = (p, q) => { const m = p.clone().add(q).multiplyScalar(.5), d = q.clone().sub(p), l = d.length(); B.box('plank', m.x, m.y, m.z, .055, .055, l + .05, { ry: Math.atan2(d.x, d.z), rx: -Math.asin(d.y / l) }); };
      for (const a of [281, 304, 326, 347]) post(a, 1.27, U, .52); for (const [a, b] of [[281, 304], [304, 326], [326, 347]]) for (const h of [.27, .5]) bar(at(a, 1.27, U + h), at(b, 1.27, U + h)); post(281, 2.0, U, .52); for (const h of [.27, .5]) bar(at(281, 1.27, U + h), at(281, 2.62, U + h));
      for (const i of [0, 3, 6]) post(a0 + (a1 - a0) * i / (N - 1), 1.42, up(i), .5); bar(at(a0, 1.42, up(0) + .48), at(a0 + (a1 - a0) * .3, 1.42, up(3) + .48)); bar(at(a0 + (a1 - a0) * .3, 1.42, up(3) + .48), at(a0 + (a1 - a0) * .6, 1.42, up(6) + .48));
      // light: one bulb under the floor, a string of them above it
      B.box('metal', sx, U - .24, sz + .3, .2, .04, .2, { solid: false }); bulb(sx, y0 + 2.72, sz + .3, BULB, .66, 7); const S = [20, 100, 190, 265].map(a => at(a, 2.55, U + 2.35)); for (let i = 0; i < 3; i++) { const m = S[i].clone().add(S[i + 1]).multiplyScalar(.5); m.y -= .3; const c = new T.QuadraticBezierCurve3(S[i], m, S[i + 1]).getPoints(8); B.tube('dark', c, c.map(() => .008), 4, { solid: null }); for (const k of [2, 6]) { const p = c[k]; bulb(p.x, p.y - .07, p.z, BULB, .27, 5, .045); } } B.box('plank', sx, y0 + 5.75, sz - .4, 5.3, .16, .2, { ry: .5 });
      // shelves and pegs for the shop, and the mirror's frame
      for (const a of [18, 47, 76, 105, 134, 225, 254]) { const p = at(a, 2.4, U + .56), q = at(a, 2.53, U + 1.06); B.box('plank', p.x, p.y, p.z, .62, .04, .3, { ry: a * D, cut: .4 }); for (const s of [-.22, .22]) B.box('plank', p.x + Math.cos(a * D) * s, p.y - .08, p.z - Math.sin(a * D) * s, .04, .14, .2, { ry: a * D, solid: false }); B.box('plank', q.x, q.y, q.z, .5, .2, .05, { ry: a * D, cut: .4 }); }
      shop.y = U; shop.at = at; mirrors.push({ p: at(180, 2.47, U + .84), n: v(0, 0, 1), w: 1.06, h: 1.42 }); { const p = at(180, 2.52, U + .84); for (const s of [-1, 1]) B.box('plank', p.x + s * .58, p.y, p.z, .1, 1.62, .1, { cut: .5 }); for (const s of [-1, 1]) B.box('plank', p.x, p.y + s * .76, p.z, 1.06, .1, .1, { cut: .5 }); B.box('plank', p.x, p.y, p.z - .03, 1.1, 1.5, .03); } }
    B.tube('bark', [v(sx + 1.6, y0 + .2, sz + 1.2), v(sx + 1.6, y0 + .78, sz + 1.2)], [.36, .33], 9, { cap: 'plank' });
    B.box('plank', sx + 1.1, y0 + .9, sz - 2.1, 1.5, .1, .5, { ry: .5 });
  }

  /* the computer: desk, base unit, monitor and keyboard shell. computer.js adds the keys and the picture */
  const desk = v(STUMP.x + 1.9, height(STUMP.x + 1.6, STUMP.z - .3), STUMP.z - .3);
  { const ry = -PI / 2, L = (x, y, z) => v(desk.x - z, desk.y + y, desk.z + x), w = (m, x, y, z, a, b, c, o) => B.box(m, desk.x - z, desk.y + y, desk.z + x, a, b, c, { ry, cut: .35, ...o }), no = { solid: null, cut: .3 }, vis = { solid: null };
    w('plank', 0, .33, 0, 1.3, .07, .78); for (const x of [-.58, .58]) for (const z of [-.3, .3]) w('plank', x, .13, z, .09, .36, .09); w('plank', 0, .2, -.3, 1.1, .14, .04);
    // a loop of points with its corners cut off, then skins between loops
    const loop = (x, y, z, a, b, c) => [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([p, q]) => L(x + p, y + q, z)), skin = (m, A, C) => A.forEach((p, i) => { const j = (i + 1) % 8; B.quad(m, p, A[j], C[j], C[i], no); }), lid = (m, A, flip) => { for (let i = 1; i < 7; i++) { const t = flip ? [A[0], A[i + 1], A[i]] : [A[0], A[i], A[i + 1]]; B.tri(m, ...t, ...t.map(p => [p.z / 2, p.y / 2])); } };
    const solid = (m, rings, open) => { const Q = rings.map(r => loop(...r)); for (let i = 1; i < Q.length; i++) skin(m, Q[i - 1], Q[i]); lid(m, Q[0], true); if (!open) lid(m, Q.at(-1), false); return Q; };
    // base unit
    solid('plastic', [[0, .437, -.36, .33, .068, .012], [0, .437, .03, .33, .068, .012], [0, .437, .042, .322, .06, .012]]);
    w('dark', .17, .452, .043, .2, .014, .006, vis); w('plastic', .17, .432, .045, .06, .012, .01, vis); w('dark', -.2, .437, .043, .13, .05, .004, vis); for (let i = 0; i < 5; i++) w('plastic', -.25 + i * .025, .437, .046, .012, .046, .006, vis); w('plastic', .285, .412, .046, .034, .02, .012, vis);
    for (let i = 0; i < 7; i++) for (const x of [-.331, .331]) w('dark', x, .44, -.28 + i * .03, .003, .07, .012, vis);
    // foot, then the monitor: deep front bezel, body narrowing to the tube at the back
    solid('plastic', [[0, .512, -.28, .13, .01, .008], [0, .512, -.04, .13, .01, .008]]); solid('plastic', [[0, .534, -.24, .09, .016, .008], [0, .534, -.08, .09, .016, .008]]);
    const y = .785; solid('plastic', [[0, y + .01, -.47, .13, .11, .03], [0, y + .01, -.36, .16, .14, .035], [0, y, -.16, .295, .222, .03], [0, y, -.02, .345, .25, .022], [0, y, .0, .345, .25, .022]], true);
    const F = loop(0, y, .0, .345, .25, .022), F2 = loop(0, y, .012, .333, .238, .02), I = loop(0, y + .018, .012, .272, .196, .03), I2 = loop(0, y + .018, -.022, .248, .176, .03); skin('plastic', F, F2); skin('plastic', F2, I); skin('dark', I, I2);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) w('dark', s * .245, y + .09, -.29 + i * .016, .12, .003, .006, { solid: null, rz: 0 }); for (let i = 0; i < 10; i++) w('dark', -.16 + i * .035, y + .226 - .0, -.17 + .0, .014, .006, .1, vis);
    for (const [x, r] of [[.2, .011], [.235, .011]]) B.tube('dark', [L(x, y - .212, .01), L(x, y - .212, .026)], [r, r * .9], 7, { solid: null });
    w('dark', .29, y - .212, .016, .03, .018, .012, vis);
    // keyboard shell: a wedge
    { const K = .555, a = [L(-K, .366, .4), L(K, .366, .4), L(K, .366, .06), L(-K, .366, .06)], t = [L(-K + .008, .386, .394), L(K - .008, .386, .394), L(K - .008, .452, .066), L(-K + .008, .452, .066)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; B.quad('plastic', a[i], a[j], t[j], t[i], no); } B.quad('plastic', t[0], t[1], t[2], t[3], no); }
    // cables
    const wire = (pts, r) => { const c = new T.CatmullRomCurve3(pts).getPoints(pts.length * 5); B.tube('dark', c, c.map(() => r), 5, { solid: null }); };
    wire(Array.from({ length: 34 }, (_, i) => L(.43 + Math.cos(i * 1.25) * .014 - i * .0035, .385 + Math.sin(i * 1.25) * .014, .06 - i * .0075)), .0045); wire([L(-.1, .45, -.36), L(-.2, .4, -.42), L(-.5, .39, -.41), L(-.7, .1, -.42), L(-.72, 0, -.5)], .009); wire([L(.05, .72, -.47), L(.12, .5, -.5), L(.1, .44, -.38)], .009);
    // somebody's cup
    B.tube('metal', [L(-.52, .366, -.12), L(-.52, .46, -.12)], [.036, .042], 9, { solid: null }); }

  /* the mods' room: a steel box dug into the bank behind the stump. the only way in is the vent */
  const rack = v(0, F, 41.02), perks = v(1.72, F, 39.75), vent = v(0, F, 35.5), ventTris = [];
  { const Z0 = 37.4, Z1 = 41.2, W = 1.9, H = 2.3, D = (m, x0, x1, y0, y1, z0, z1, o) => B.box(m, (x0 + x1) / 2, F + (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, { cut: .5, turn: false, ...o }), h = .5, t = .06, vh = 1.2;
    D('steel', -h - t, h + t, -t, 0, 35.5, Z0); D('steel', -h - t, h + t, vh, vh + t, 35.5, Z0); for (const s of [-1, 1]) D('steel', ...(s < 0 ? [-h - t, -h] : [h, h + t]), 0, vh, 35.5, Z0);       // the vent
    for (const z of [36.15, 36.85]) { D('steel', -h, h, 0, .014, z, z + .07); D('steel', -h, h, vh - .03, vh, z, z + .07); for (const s of [-1, 1]) D('steel', ...(s < 0 ? [-h, -h + .03] : [h - .03, h]), 0, vh, z, z + .07); }   // where the sections join
    for (const s of [-1, 1]) D('steel', ...(s < 0 ? [-h - .15, -h] : [h, h + .15]), -.1, vh + .1, 35.42, 35.5); D('steel', -h, h, -.1, 0, 35.42, 35.5); D('steel', -h, h, vh, vh + .1, 35.42, 35.5);
    D('steel', -W, W, -.12, 0, Z0, Z1); D('steel', -W - .08, W + .08, H, H + .1, Z0 - .08, Z1 + .08); D('steel', -W, W, 0, H, Z1, Z1 + .08); for (const s of [-1, 1]) D('steel', ...(s < 0 ? [-W - .08, -W] : [W, W + .08]), -.12, H, Z0 - .08, Z1 + .08);
    D('steel', -W, -h, 0, H, Z0 - .08, Z0); D('steel', h, W, 0, H, Z0 - .08, Z0); D('steel', -h, h, vh, H, Z0 - .08, Z0);
    for (let z = Z0 + .2; z < Z1; z += .42) for (const s of [-1, 1]) { D('metal', ...(s < 0 ? [-W - .14, -W - .08] : [W + .08, W + .14]), -.1, H, z, z + .2); D('steel', ...(s < 0 ? [-W, -W + .035] : [W - .035, W]), 0, H, z + .1, z + .22); }                         // pressed steel sides
    for (const x of [-1.6, 1.6]) for (const z of [Z0 + .2, Z1 - .3]) D('concrete', x - .2, x + .2, -.9, -.12, z - .2, z + .2); B.lump('rock', v(2.5, F - .3, 38), .6, .5, .7, 611); B.lump('rock', v(-2.7, F - .3, 40), .8, .6, .7, 612); B.lump('rock', v(-1.2, F - .35, 36.7), .4, .3, .45, 613);
    // what they keep in there
    mirrors.push({ p: v(-1.8, F + .84, 39.75), n: v(1, 0, 0), w: 1.06, h: 1.42 }); for (const s of [-1, 1]) { D('metal', -1.88, -1.77, .04, 1.64, 39.75 + s * .57 - .04, 39.75 + s * .57 + .04); D('metal', -1.88, -1.77, .84 + s * .75 - .04, .84 + s * .75 + .04, 39.18, 40.32); } D('steel', -1.88, -1.83, .1, 1.58, 39.2, 40.3);
    B.box('plank', 1.5, F + .24, 38.0, .6, .48, .5, { ry: .12 }); B.box('plank', 1.46, F + .62, 38.02, .42, .28, .4, { ry: -.3 }); B.tube('metal', [v(1.6, F, 38.75), v(1.6, F + .42, 38.75)], [.15, .15], 9);
    B.box('steel', 0, F + H - .03, 39.3, .3, .06, .16, { solid: false }); bulb(0, F + H - .16, 39.3, BULB, .72, 7, .07); B.lamp(0, F + .95, 36.4, BULB, .1, 2.4);
    const c = { cut: .4 }, P = (x, y, a, b, k = .05) => B.box('plank', rack.x + x, rack.y + y, rack.z + .02, a, b, k, c); P(0, .88, 1.74, .94, .06); P(-.91, .69, .1, 1.38, .09); P(.91, .69, .1, 1.38, .09); P(0, .385, 1.92, .09, .1); P(.01, 1.375, 1.96, .08, .1);
    { const X = perks.x + .02, Z = perks.z, Q = (z, y, b, a, k = .05) => B.box('plank', X, F + y, Z + z, k, b, a, c); Q(0, .88, .94, 1.32, .06); for (const s of [-1, 1]) Q(s * .7, .69, 1.38, .1, .09); Q(0, .385, .09, 1.5, .1); Q(0, 1.375, .08, 1.54, .1); }
    const n0 = B.solid.surf.length, q = [v(h, F, 35.52), v(-h, F, 35.52), v(-h, F + vh, 35.52), v(h, F + vh, 35.52)]; B.solid.add(q[0], q[1], q[2], 'metal'); B.solid.add(q[0], q[2], q[3], 'metal'); for (let i = n0; i < B.solid.surf.length; i++) ventTris.push(i); }

  /* lodge */
  { const { x: X, z: Z } = LODGE, F = height(X, Z) + .32, W = 5, D = 4, Hh = 2.8; const w = (x, y, z, sx, sy, sz, o) => B.box('plank', X + x, F + y, Z + z, sx, sy, sz, o);
    w(0, -.4, 1.1, 10.2, .8, 10.4);                                                    // floor and porch
    const run = (axis, at, a, b, holes) => { let p = a; const put = (s, e, y0, y1) => { if (e - s < .01) return; axis === 'x' ? w((s + e) / 2, (y0 + y1) / 2, at, e - s, y1 - y0, .2) : w(at, (y0 + y1) / 2, (s + e) / 2, .2, y1 - y0, e - s); };
      for (const [s, e, y0, y1] of holes) { put(p, s, 0, Hh); if (y0 > 0) put(s, e, 0, y0); put(s, e, y1, Hh); p = e; } put(p, b, 0, Hh); };
    run('x', D, -W, W, [[-3.4, -2.1, 1, 2], [-.35, 1.35, 0, 2.2], [2.6, 3.9, 1, 2]]); run('x', -D, -W, W, [[-3.2, -1.9, 1, 2]]); run('z', -W, -D, D, [[-.8, .6, 1, 2]]); run('z', W, -D, D, [[-2.35, -.65, 0, 2.2]]);
    w(.5, 2.28, D + .13, 2, .16, .08); w(.5 - .95, 1.1, D + .13, .16, 2.3, .08); w(.5 + .95, 1.1, D + .13, .16, 2.3, .08);
    w(-1.2, 1.42, 0, .18, 2.8, .18); w(-1.2, 1.4, -2.9, .18, 2.8, 2.05);               // half wall inside
    w(-3.1, 2.62, 0, 3.8, .14, 7.9);                                                    // loft
    for (let i = 0; i < 6; i++) w(-1.12, .35 + i * .42, 1.6, .08, .07, .8); w(-1.12, 1.5, 1.2, .08, 3, .08); w(-1.12, 1.5, 2, .08, 3, .08);
    const R = 5.2, rise = 2.3, ry = Math.atan2(rise, D + .7), L = Math.hypot(rise, D + .7);
    for (const s of [1, -1]) B.box('shingle', X, F + Hh + rise / 2 - .1, Z + s * (D + .7) / 2, 11.2, .16, L + .12, { rx: s * ry, turn: false });
    for (const s of [1, -1]) for (const o of [.1, -.1]) { const g = (z, y) => v(X + s * (W + o), F + y, Z + z), q = [g(-D, Hh), g(D, Hh), g(D, 3.02), g(0, 4.97), g(-D, 3.02)], flip = s * o > 0; for (const [i, j, k] of [[0, 1, 2], [0, 2, 4], [2, 3, 4]]) { const t = flip ? [q[i], q[k], q[j]] : [q[i], q[j], q[k]], U = p => [(p.z - Z) / 2, (p.y - F) / 2]; B.tri('plank', ...t, ...t.map(U)); B.collide(...t, 'wood'); } }
    for (const s of [1, -1]) w(0, 2.92, s * D, 10.2, .26, .2);                          // closes the wall up to the roof
    B.box('shingle', X, F + 2.85, Z + D + 1.35, 10.6, .12, 2.7, { rx: .16, turn: false }); for (const x of [-4.8, -1.6, 1.6, 4.8]) w(x, 1.3, D + 2.35, .16, 2.75, .16); w(-3.2, .75, D + 2.35, 3.2, .1, .1); w(3.2, .75, D + 2.35, 3.2, .1, .1);
    w(2.2, .72, .8, 1.7, .08, .95); for (const [a, b] of [[-.7, -.35], [.7, -.35], [-.7, .35], [.7, .35]]) w(2.2 + a, .35, .8 + b, .08, .7, .08); w(2.6, .22, 2.3, .5, .44, .5, { rz: 1.35, ry: .4 }); w(1.2, .28, -.4, .45, .5, .45, { ry: .3 });
    w(3.9, .9, -3.65, 1.8, .06, .4); w(3.9, 1.5, -3.65, 1.8, .06, .4); w(3.05, .95, -3.65, .06, 1.9, .4); w(4.8, .95, -3.65, .06, 1.9, .4); w(-3.9, .35, -3, 1.9, .3, 1.1); w(-3.9, .55, -3, 1.8, .16, 1);
    B.box('metal', X + .6, F + .5, Z - 3.4, .9, 1, .8); B.tube('metal', [v(X + .6, F + 1, Z - 3.5), v(X + .6, F + 6.4, Z - 3.5)], [.13, .13], 7);
    bulb(X + 2.2, F + 2.25, Z + .8, BULB, .8, 8); bulb(X + .5, F + 2.5, Z + D + .5, SODIUM, .75, 11); B.box('metal', X + 2.2, F + 2.6, Z + .8, .02, .6, .02, { solid: false });
    fuses.push([v(X - 3.9, F + 2.69, Z - 2.7), v(X + 4.1, F + .93, Z - 3.6)]); bulb(X - 4.3, F + 3.15, Z - 3, BULB, .55, 6, .06); B.climbs.push({ x: X - .9, z: Z + 1.6, nx: 1, nz: 0 });
    for (let i = 0; i < 9; i++) B.tube('bark', [v(X + 5.5 + (i % 3) * .34 + (i > 5 ? .17 : 0) * 0, F - .45 + (i / 3 | 0) * .3, Z + .2), v(X + 5.5 + (i % 3) * .34, F - .45 + (i / 3 | 0) * .3, Z + 2)], [.16, .16], 6, { cap: 'plank' });
  }

  /* water tower */
  { const { x: X, z: Z } = TOWER, G0 = height(X, Z), D = 8.4; for (const a of [-1, 1]) for (const b of [-1, 1]) B.tube('metal', [v(X + a * 2.3, G0 - .5, Z + b * 2.3), v(X + a * 1.75, G0 + D, Z + b * 1.75)], [.16, .13], 6);
    for (const y of [1.2, 4.6]) for (const s of [1, -1]) { const k = 2.25 - y * .06, l = Math.hypot(k * 2, 3), an = Math.atan2(3, k * 2); B.box('metal', X, G0 + y + 1.5, Z + s * (k - .1), l, .08, .06, { rz: an }); B.box('metal', X, G0 + y + 1.5, Z + s * (k - .1), l, .08, .06, { rz: -an }); B.box('metal', X + s * (k - .1), G0 + y + 1.5, Z, .06, .08, l, { rx: an }); B.box('metal', X + s * (k - .1), G0 + y + 1.5, Z, .06, .08, l, { rx: -an }); }
    B.box('metal', X, G0 + 4.4, Z, 4.1, .12, 4.1, { turn: false }); B.box('metal', X, G0 + D, Z, 5.8, .14, 5.8, { turn: false });
    for (let i = 0; i < 20; i++) B.box('metal', X, G0 + .4 + i * .43, Z + 3.05, .62, .06, .06); for (const s of [-.33, .33]) B.box('metal', X + s, G0 + 4.6, Z + 3.05, .06, 9.4, .06); for (const y of [2.5, 6.5]) B.box('metal', X, G0 + y, Z + 2.6, .06, .06, .9);
    const tank = 1.95; B.tube('plank', [v(X, G0 + D + .35, Z), v(X, G0 + D + 1.8, Z), v(X, G0 + D + 3.3, Z)], [tank, tank * 1.03, tank * .98], 12, { cap: 'shingle' }); B.tube('shingle', [v(X, G0 + D + 3.3, Z), v(X, G0 + D + 4.5, Z)], [tank + .25, .05], 12); for (const y of [.7, 1.8, 2.9]) B.tube('metal', [v(X, G0 + D + y, Z), v(X, G0 + D + y + .09, Z)], [tank * 1.05, tank * 1.05], 12);
    for (const s of [1, -1]) { B.box('metal', X + s * 2.85, G0 + D + .85, Z, .05, .05, 5.7); B.box('metal', X, G0 + D + .85, Z - 2.85, 5.7, .05, .05); B.box('metal', X + s * 1.65, G0 + D + .85, Z + 2.85, 2.4, .05, .05); for (const t of [-2.85, -1, 1, 2.85]) B.box('metal', X + s * 2.85, G0 + D + .45, Z + t, .05, .85, .05); }
    fuses.push([v(X - 2.45, G0 + D + .08, Z - 2.35), v(X + 1.2, G0 + 4.46, Z - 1.1)]); bulb(X - 2.6, G0 + D + 1.15, Z - 2.6, SODIUM, .6, 9); B.climbs.push({ x: X, z: Z + 3.05, nx: 0, nz: 1 });
  }

  /* trees */
  const spots = [], free = (x, z, r) => Math.hypot(x - 13, z + 29.5) > r + 4.8 && Math.hypot(x + 8.6, z - 24.6) > r + 4.6 && Math.hypot(x - 9.6, z - 22.4) > r + 3.4 && segDist(ROAD, x, z) > r + 1.2 && segDist(ROAD2, x, z) > r + 1.2 && segDist(CAVE, x, z) > 4 && Math.abs(z - ravine(x)) > 3.4 && Math.hypot(x, z - 33) > 8.5 && !(Math.abs(x + 22) < 8.5 && Math.abs(z + 20.5) < 9) && Math.hypot(x - 24, z + 23) > 6 && !(Math.abs(x) < 6 && z < -33) && spots.every(s => Math.hypot(s[0] - x, s[1] - z) > r + 3);
  const branch = (o, a, up, len, r, leaf, s) => { const d = v(Math.sin(a), up, Math.cos(a)), m = o.clone().addScaledVector(d, len * .5); m.y -= .1; const e = o.clone().addScaledVector(d, len); e.y += len * .16; B.tube('bark', [o, m, e], [r, r * .75, r * .42], 5); if (leaf) { const c = e.clone(); c.y += leaf * .25; B.lump('leaf', c, leaf, leaf * .62, leaf, s, { solid: false, rough: .5 }); } return e; };
  const trunk = (x, z, r, h, bend, s) => { const p = [], q = [], g = height(x, z), n = Math.ceil(h / 1.5); for (let i = 0; i <= n; i++) { const t = i / n; p.push(v(x + Math.sin(s + t * 2.1) * bend * t, g - .45 + t * (h + .45), z + Math.cos(s * 1.7 + t * 2) * bend * t)); q.push(r * (1 - t * .55) * (i === 0 ? 1.75 : i === 1 ? 1.08 : 1)); } B.tube('bark', p, q, 8, { lump: .16 }); B.climbs.push({ x, z, r }); return i => { const t = i * n, a = Math.min(n - 1, Math.floor(t)); return p[a].clone().lerp(p[a + 1], t - a); }; };
  const oak = (x, z, s) => { const r = .42 + rnd() * .26, h = 7.5 + rnd() * 3.5, at = trunk(x, z, r, h, .9, s); let a = rnd() * 6; const k = 4 + rnd() * 2 | 0; for (let i = 0; i < k; i++) { a += 2.2 + rnd() * .7; const t = .3 + i / k * .6; branch(at(t), a, .32 + rnd() * .3, 2 + rnd() * 1.2, r * .42, 1.15 + rnd() * .7, i + s * 9 | 0); } const e = at(.999); e.y += .5; B.lump('leaf', e, 2.3, 1.5, 2.3, s * 11 | 0, { solid: false, rough: .5 }); };
  const pine = (x, z, s) => { const r = .3 + rnd() * .14, h = 10 + rnd() * 4, at = trunk(x, z, r, h, .3, s); for (let i = 0; i < 4; i++) branch(at(.14 + i * .07), i * 2.4 + s, .08, .8 + rnd() * .5, .08, 0); for (let i = 0; i < 5; i++) { const t = .36 + i * .13, c = at(t), w = 2.35 * (1 - i * .165), n = 9; for (let k = 0; k < n; k++) { const P = (j, rr, y) => { const a = j / n * 2 * PI + i * .7, q = 1 + (hash(j % n + i * 20, s * 50 | 0) - .5) * .5; return v(c.x + Math.sin(a) * rr * q, c.y + y - (rr > .3 ? q * .45 : 0), c.z + Math.cos(a) * rr * q); }; const a = P(k, w, -.35), b = P(k + 1, w, -.35), d = P(k, .04, 1.7), m = v(c.x, c.y + .1, c.z); B.tri('pine', a, b, d, [k * .5, 0], [k * .5 + .5, 0], [k * .5 + .25, 1]); B.collide(a, b, d, 'leaves', false); B.tri('pine', b, a, m, [k * .5 + .5, 0], [k * .5, 0], [k * .5 + .25, .5]); } } };
  const dead = (x, z, s) => { const r = .36 + rnd() * .2, at = trunk(x, z, r, 6 + rnd() * 3, .8, s); for (let i = 0; i < 6; i++) { const e = branch(at(.3 + i * .11), i * 2.3 + s, .5, 1.3 + rnd() * 1.3, r * .34, 0); branch(e, i * 2.3 + s + .9, .7, .7, .05, 0); } };

  /* three tree platforms joined by plank bridges */
  { const P = [[28, 9, 4.6], [34, 16, 6], [25.5, 20.5, 7.4]]; P.forEach(([x, z, y], i) => { spots.push([x, z]); const g = height(x, z), at = trunk(x, z, .55, 12.5, .12, i + 2), _ = B.climbs.pop(), Y = g + y; P[i].Y = Y; B.box('plank', x, Y, z, 3.8, .16, 3.8, { ry: i * .5 }); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + i * .5 + .78; B.tube('bark', [v(x + Math.sin(a) * .4, Y - 1.4, z + Math.cos(a) * .4), v(x + Math.sin(a) * 2, Y - .06, z + Math.cos(a) * 2)], [.09, .08], 5); }
      { const a = i * .5, dx = Math.sin(a), dz = Math.cos(a), lx = x + dx * 2.02, lz = z + dz * 2.02, lg = height(lx, lz), top = Y + .95 - lg; for (const q of [-.3, .3]) B.box('plank', lx + dz * q, lg + top / 2 - .1, lz - dx * q, .08, top + .2, .08, { ry: a }); for (let k = 0; k * .42 + .35 < top; k++) B.box('plank', lx, lg + .35 + k * .42, lz, .64, .07, .07, { ry: a }); B.climbs.push({ x: lx, z: lz, nx: dx, nz: dz }); }
      for (let k = 0; k < 3; k++) branch(at(.72 + k * .1), k * 2.1 + i, .4, 2.2, .16, 1.7, k + i * 5); const e = at(.999); B.lump('leaf', e, 2.6, 1.6, 2.6, i + 70, { solid: false, rough: .5 }); });
    for (const [a, b] of [[0, 1], [1, 2]]) { const A = v(P[a][0], P[a].Y, P[a][1]), C = v(P[b][0], P[b].Y, P[b][1]), d = C.clone().sub(A).setY(0).normalize(); A.addScaledVector(d, 1.8); C.addScaledVector(d, -1.8); const L = A.distanceTo(C), n = Math.round(L / .46), an = Math.atan2(d.x, d.z), pt = t => { const p = A.clone().lerp(C, t); p.y -= Math.sin(t * PI) * .45; return p; };
      for (let i = 0; i < n; i++) { if (hash(i, a + 3) < .13) continue; const p = pt((i + .5) / n); B.box('plank', p.x, p.y, p.z, 1.15, .07, .36, { ry: an + (hash(i, a) - .5) * .12, rz: (hash(i, a + 9) - .5) * .08 }); }
      const side = v(d.z, 0, -d.x); for (const s of [-.62, .62]) { B.tube('plank', Array.from({ length: 7 }, (_, i) => pt(i / 6).addScaledVector(side, s).add(v(0, .75 - Math.sin(i / 6 * PI) * .15, 0))), Array(7).fill(.028), 4); B.tube('plank', Array.from({ length: 7 }, (_, i) => pt(i / 6).addScaledVector(side, s * .85).add(v(0, -.07, 0))), Array(7).fill(.03), 4); } }
    const [x, z] = P[2], Y = P[2].Y; for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const c = Math.cos(1), s = Math.sin(1); B.box('plank', x + a * c + b * s, Y + 1.05, z - a * s + b * c, .12, 2.1, .12, { ry: 1 }); } B.box('shingle', x, Y + 2.2, z, 4.1, .12, 4.1, { ry: 1, rx: .13, turn: false });
    fuses.push([v(x + 1.1, Y + .1, z + .9), v(P[1][0] - 1.1, P[1].Y + .1, P[1][1] + 1.2)]); bulb(x + .75, Y + 1.85, z + .35, BULB, .5, 8); }

  for (let i = 0, t = 0; i < 48 && t < 4000; t++) { const x = (rnd() * 2 - 1) * 39, z = (rnd() * 2 - 1) * 39; if (!free(x, z, .8) || height(x, z) > 4) continue; spots.push([x, z]); const k = noise(x / 11 + 3, z / 11), s = rnd() * 6; k < .4 ? pine(x, z, s) : k < .82 || rnd() < .6 ? oak(x, z, s) : dead(x, z, s); i++; }

  /* bridge, logs, rocks */
  { const X = 2.5, a = ravine(X) - 5.2, b = ravine(X) + 5.2, y = Math.min(height(X, a), height(X, b)) + .12; for (const s of [-.8, .8]) B.box('bark', X + s, y - .2, (a + b) / 2, .22, .24, b - a, { turn: false }); for (let z = a + .2, i = 0; z < b; z += .4, i++) if (![9, 10, 15].includes(i)) B.box('plank', X + (hash(i, 2) - .5) * .12, y, z, 2.1, .08, .34, { ry: (hash(i, 1) - .5) * .08 }); for (const s of [-1.05, 1.05]) for (let i = 0; i < 4; i++) B.box('plank', X + s, y + .4, a + .5 + i * (b - a - 1) / 3, .12, 1.1, .12, { rz: (hash(i, s * 9 | 0) - .5) * .15 }); B.box('plank', X - 1.05, y + .85, (a + b) / 2, .08, .1, b - a - .8); }
  for (const [x, r, k] of [[-13, .45, .5], [19, .5, -.6], [-31, .4, .3]]) { const z0 = ravine(x) - 5.5, z1 = ravine(x) + 5.5; B.tube('bark', [v(x - k * 2, height(x - k * 2, z0) + r * .5, z0), v(x, (height(x - k * 2, z0) + height(x + k * 2, z1)) / 2 + r * .5, (z0 + z1) / 2), v(x + k * 2, height(x + k * 2, z1) + r * .6, z1)], [r * 1.1, r, r * .8], 9, { cap: 'plank', lump: .12 }); }
  for (let i = 0; i < 34; i++) { const x = (rnd() * 2 - 1) * 40, z = i % 3 ? (rnd() * 2 - 1) * 40 : ravine(x) + (rnd() - .5) * 5; if (segDist(ROAD, x, z) < 2.4 || segDist(ROAD2, x, z) < 2.4 || segDist(CAVE, x, z) < 4 || Math.hypot(x, z - 33) < 7 || (Math.abs(x + 22) < 7 && Math.abs(z + 21) < 8)) continue; const r = .35 + rnd() * rnd() * 1.5; if (yard(x, z) < 1.2 || Math.hypot(x - 13, z + 30) < 5.4 || Math.hypot(x + 8.6, z - 24.6) < 5 || Math.hypot(x - 9.6, z - 22.4) < 4) continue; B.lump('rock', v(x, height(x, z) + r * .2, z), r, r * .75, r * 1.1, i + 200, { rough: .35 }); }

  /* cave: a tunnel under a heap of rock */
  { const pts = []; const cv = new T.CatmullRomCurve3(CAVE.map(([x, z]) => v(x, 0, z))); for (let i = 0; i <= 20; i++) pts.push(cv.getPoint(i / 20)); const seg = 8, ring = (i, r, lift, o) => { const p = pts[i], t = cv.getTangent(i / 20), s = v(t.z, 0, -t.x), g = height(p.x, p.z); return Array.from({ length: seg + 1 }, (_, k) => { const a = k / seg * PI, q = r * (1 + (hash(i * 11 + k, o) - .5) * .26); return v(p.x + s.x * Math.cos(a) * q, g - .3 + Math.sin(a) * q * 1.02 + (k && k < seg ? lift : o === 2 ? -4 : -1.6), p.z + s.z * Math.cos(a) * q); }); };
    for (let i = 0; i < 20; i++) { const a = ring(i, 1.65, .3, 1), b = ring(i + 1, 1.65, .3, 1), c = ring(i, 3, .2, 2), d = ring(i + 1, 3, .2, 2); for (let k = 0; k < seg; k++) { B.quad('rock', a[k + 1], a[k], b[k], b[k + 1], { ou: i * .5, ov: k * .4, cut: .8 }); B.quad('rock', c[k], c[k + 1], d[k + 1], d[k], { ou: i * .7, ov: k * .6 }); } }
    for (const [i, f] of [[0, 0], [20, 1]]) { const a = ring(i, 1.65, .3, 1), c = ring(i, 3, .2, 2); for (let k = 0; k < seg; k++) f ? B.quad('rock', a[k + 1], a[k], c[k], c[k + 1]) : B.quad('rock', a[k], a[k + 1], c[k + 1], c[k]); }
    B.lump('rock', v(-29.8, .3, 7.8), 3.4, 3, 4.4, 301, { rough: .3 }); B.lump('rock', v(-34.6, .5, 1), 2, 2.2, 2, 302, { rough: .4 });
    const m = pts[10], g = height(m.x, m.z); fuses.push([v(m.x - .7, g + .42, m.z), v(1.5, height(1.5, ravine(1.5) - 2.3) + .16, ravine(1.5) - 2.3)]); B.box('plank', 1.5, height(1.5, ravine(1.5) - 2.3) + .02, ravine(1.5) - 2.3, .7, .2, .5, { ry: .3 }); bulb(2.5, height(2.5, ravine(2.5) - 5.2) - .35, ravine(2.5) - 2.4, SODIUM, .45, 6, .06); B.box('plank', m.x - .75, g + .18, m.z, .8, .4, .6, { ry: .2 }); bulb(m.x - .9, g + .75, m.z + .22, BULB, .9, 8, .06); for (const i of [2, 18]) { const q = pts[i], y = height(q.x, q.z); bulb(q.x, y + 1.35, q.z, SODIUM, .4, 6, .06); B.box('metal', q.x, y + 1.6, q.z, .02, .5, .02, { solid: false }); } }

  /* the way out: a gate in the north cliff */
  const g0 = height(0, -39.5), gateTris = [];
  { const z = -40; for (const s of [1, -1]) { B.box('concrete', s * 3.4, g0 + 2, z - 8, 3.2, 5, 16); B.box('concrete', s * 5.4, g0 + 1.2, z + .25, .9, 3.4, 1); } B.box('concrete', 0, g0 + 4, z - 8, 3.6, 1.4, 16); B.box('concrete', 0, g0 - .5, z - 8, 3.6, 1, 16.2); B.box('concrete', 0, g0 + 4.75, z + .1, 10.4, .35, .8); B.box('rock', 0, g0 + 9.6, z - 8, 10, 9.4, 15.6); for (const [x, y, r] of [[-6.8, 1, 1.8], [7, .8, 2], [-4.2, 5.6, 1.5], [3.6, 5.5, 1.3], [-5.2, 9, 2.6], [5.4, 9.5, 2.8], [-1, 13.6, 3.4], [2.4, 7.4, 1.7], [-3, 11, 2]]) B.lump('rock', v(x, g0 + y, z - .4), r, r, r, 400 + x | 0);
    B.box('metal', 3.2, g0 + 1.35, z + .08, 1.15, .75, .16); B.box('metal', 3.2, g0 + 2.9, z + .2, .07, .07, .4); bulb(-3, g0 + 3.4, z + .35, COLD, .6, 9); 
    const n0 = B.solid.surf.length; for (const zz of [z - .55]) { const p = (x, y, q) => v(x, g0 + y, zz + q); for (const q of [[p(-1.8, 0, .06), p(1.8, 0, .06), p(1.8, 3.3, .06), p(-1.8, 3.3, .06)], [p(1.8, 0, -.06), p(-1.8, 0, -.06), p(-1.8, 3.3, -.06), p(1.8, 3.3, -.06)]]) { B.solid.add(q[0], q[1], q[2], 'metal'); B.solid.add(q[0], q[2], q[3], 'metal'); } } for (let i = n0; i < B.solid.surf.length; i++) gateTris.push(i); }

  /* lamp posts along the road */
  for (const [x, z, on] of [[4.2, 26.5, 1], [7.4, 12.5, 0], [.3, 4.6, 1], [4.6, -13, 0], [-3.2, -29, 1]]) { const y = height(x, z); B.tube('metal', [v(x, y - .3, z), v(x, y + 3.5, z)], [.075, .055], 6); B.box('metal', x - .35, y + 3.5, z, .8, .06, .06); B.box('metal', x - .7, y + 3.42, z, .34, .1, .24); if (on) { bulb(x - .7, y + 3.32, z, SODIUM, .95, 12, .11); glow.at(-1).cone = 3.3; } }

  /* grass clumps */
  for (let i = 0; i < 1500; i++) { const x = (rnd() * 2 - 1) * 40, z = (rnd() * 2 - 1) * 40; if (Math.hypot(x - 13, z + 30) < 4 || Math.hypot(x + 8.6, z - 24.6) < 3 || Math.hypot(x - 9.6, z - 22.4) < 2 || segDist(ROAD, x, z) < 1.7 || segDist(ROAD2, x, z) < 1.7 || Math.abs(z - ravine(x)) < 2.4 || Math.hypot(x, z - 33) < 4 || segDist(CAVE, x, z) < 3 || (Math.abs(x + 22) < 5.3 && z > -26.3 && z < -15.4) || noise(x / 6, z / 6) < .32) continue; const y = height(x, z) - .04, a = rnd() * PI, h = .3 + rnd() * .38, w = h * .62; if (yard(x, z) < .4) continue; for (const b of [a, a + PI / 2]) { const c = Math.cos(b) * w, s = Math.sin(b) * w, up = v(0, 1, 0), P = [v(x - c, y, z - s), v(x + c, y, z + s), v(x + c, y + h, z + s), v(x - c, y + h, z - s)]; B.tri('tuft', P[0], P[1], P[2], [0, 0], [1, 0], [1, 1], up, up, up); B.tri('tuft', P[0], P[2], P[3], [0, 0], [1, 1], [0, 1], up, up, up); } }

  /* undergrowth. its own dice, so the trees stay where they were */
  { const q = seeded(808), clear = (x, z, r) => Math.hypot(x - 13, z + 30) > 4.4 && Math.hypot(x + 8.6, z - 24.6) > 3.4 && Math.hypot(x - 9.6, z - 22.4) > 2.6 && Math.min(segDist(ROAD, x, z), segDist(ROAD2, x, z)) > r && Math.abs(z - ravine(x)) > 2.6 && Math.hypot(x, z - 33) > 4.6 && yard(x, z) > .8 && segDist(CAVE, x, z) > 3.2 && !(Math.abs(x + 22) < 6.2 && z > -27 && z < -14.6) && !(Math.abs(x) < 4 && z < -37) && Math.max(Math.abs(x), Math.abs(z)) < 41, up = v(0, 1, 0);
    const card = (m, x, y, z, w, h, a) => { const c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, P = [v(x - c, y, z - s), v(x + c, y, z + s), v(x + c, y + h, z + s), v(x - c, y + h, z - s)]; B.tri(m, P[0], P[1], P[2], [0, 0], [1, 0], [1, 1], up, up, up); B.tri(m, P[0], P[2], P[3], [0, 0], [1, 1], [0, 1], up, up, up); };
    const flat = (x, z, r, a) => { const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => { const X = x + (i * Math.cos(a) - j * Math.sin(a)) * r, Z = z + (i * Math.sin(a) + j * Math.cos(a)) * r; return v(X, height(X, Z) + .02, Z); }); B.tri('litter', P[0], P[1], P[2], [0, 0], [1, 0], [1, 1], up, up, up); B.tri('litter', P[0], P[2], P[3], [0, 0], [1, 1], [0, 1], up, up, up); };
    const near = spots.filter(([x, z]) => clear(x, z, 1)); for (const [x, z] of near) { for (let i = 0; i < 3; i++) { const a = q() * 6.283, r = .9 + q() * 1.9, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (clear(X, Z, 1.4)) { const h = .42 + q() * .34, y = height(X, Z) - .05, b = q() * PI; for (let k = 0; k < 3; k++) card('fern', X, y, Z, h * 1.25, h, b + k * PI / 3); } } for (let i = 0; i < 5; i++) { const a = q() * 6.283, r = .8 + q() * 2.8, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (Math.abs(Z - ravine(X)) > 3) flat(X, Z, .4 + q() * .35, q() * 6); }
      if (q() < .45) { const a = q() * 6.283; for (let i = 0; i < 4; i++) { const X = x + Math.sin(a + i * .35) * (.75 + q() * .3), Z = z + Math.cos(a + i * .35) * (.75 + q() * .3), y = height(X, Z) - .02, h = .07 + q() * .1, w = .045 + q() * .05; const ring = (r, yy, n = 6) => Array.from({ length: n }, (_, k) => v(X + Math.sin(k / n * 6.283) * r, y + yy, Z + Math.cos(k / n * 6.283) * r)), A = ring(w * .3, 0), C = ring(w * .26, h), E = ring(w, h), Tt = v(X, y + h + w * .7, Z); for (let k = 0; k < 6; k++) { const j = (k + 1) % 6, u = k / 6; B.tri('shroom', A[k], A[j], C[j], [u, 0], [u + .16, 0], [u + .16, .4]); B.tri('shroom', A[k], C[j], C[k], [u, 0], [u + .16, .4], [u, .4]); B.tri('shroom', E[k], E[j], Tt, [u, .55], [u + .16, .55], [u + .08, .95]); B.tri('shroom', E[j], E[k], v(X, y + h, Z), [u, .1], [u + .16, .1], [u + .08, .4]); } } } }
    for (let i = 0, t = 0; i < 70 && t < 900; t++) { const x = (q() * 2 - 1) * 39, z = (q() * 2 - 1) * 39; if (!clear(x, z, 2) || height(x, z) > 3.5) continue; i++; if (i < 26) { const r = .45 + q() * .4, c = v(x, height(x, z) + r * .35, z); B.lump('leaf', c, r, r * .8, r, 900 + i, { solid: false, rough: .5 }); } else { const h = .4 + q() * .35, b = q() * PI; for (let k = 0; k < 3; k++) card('fern', x, height(x, z) - .05, z, h * 1.25, h, b + k * PI / 3); } }
    for (const R of [ROAD, ROAD2]) for (let i = 1; i < R.length; i++) { const [ax, az] = R[i - 1], [bx, bz] = R[i], l = Math.hypot(bx - ax, bz - az); for (let d = 0; d < l; d += .8) { const s = q() < .5 ? -1 : 1, k = d / l, o = (1.5 + q() * .7) * s, x = ax + (bx - ax) * k - (bz - az) / l * o, z = az + (bz - az) * k + (bx - ax) / l * o; if (Math.abs(z - ravine(x)) < 3 || Math.hypot(x, z - 33) < 4.4 || z < -38) continue; const r = .07 + q() * q() * .2; B.lump('rock', v(x, height(x, z) + r * .2, z), r, r * .7, r * 1.1, 1200 + d * 10 + i * 100 | 0, { solid: false, detail: 0, rough: .5 }); if (q() < .3) flat(x + o * .5, z, .4, q() * 6); } }
    // leaves that stick out, so a tree is not a potato
    for (const L of B.crowns) { const m = Math.round(5 + L.rx * 4); for (let i = 0; i < m; i++) { const y = 1 - 2 * (i + .5) / m, a = i * 2.39996 + L.s, r = Math.sqrt(1 - y * y), d = v(Math.cos(a) * r, y * .9, Math.sin(a) * r).normalize(), c = v(L.c.x + d.x * L.rx * .92, L.c.y + d.y * L.ry * .92, L.c.z + d.z * L.rz * .92), w = Math.min(.95, .42 + L.rx * .3), t = new V().crossVectors(d, v(.3, 1, .2)).normalize(), b = new V().crossVectors(d, t), k = q() * 6; const f = t.clone().multiplyScalar(Math.cos(k)).addScaledVector(b, Math.sin(k)).addScaledVector(d, .45), e = new V().crossVectors(d, f).normalize().addScaledVector(d, .2), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => c.clone().addScaledVector(f, i * w * .62).addScaledVector(e, j * w * .62)), nn = d.clone().addScaledVector(up, .35).normalize(); B.tri('sprig', P[0], P[1], P[2], [0, 0], [1, 0], [1, 1], nn, nn, nn); B.tri('sprig', P[0], P[2], P[3], [0, 0], [1, 1], [0, 1], nn, nn, nn); } }
  }
  /* the shaft down to the mine: a headframe with a wheel, a cage under it, a spoil heap */
  { const { x, z } = PIT, y = height(x, z), b = (m, X, Y, Z, a, c, d, o) => B.box(m, x + X, y + Y, z + Z, a, c, d, { cut: 1.2, ...o }), t = (m, p, r, n = 6, o) => B.tube(m, p.map(q => v(x + q[0], y + q[1], z + q[2])), p.map(() => r), n, o);
    b('plank', 0, .05, 0, 3.4, .14, 3.4); for (const i of [-1, 1]) for (const k of [-1, 1]) t('plank', [[i * 1.75, -.2, k * 1.75], [i * .72, 6.2, k * .72]], .13, 5); for (const [h, w] of [[2.55, 1.32], [4.4, 1.02], [6.1, .78]]) for (const k of [-1, 1]) { b('plank', 0, h, k * w, w * 2 + .3, .15, .13); b('plank', k * w, h - .16, 0, .13, .15, w * 2 + .3); } for (const k of [-1, 1]) { t('plank', [[-1.32, 2.6, k * 1.36], [1.02, 4.35, k * 1.08]], .05, 4); t('plank', [[1.02, 4.45, k * 1.02], [-.78, 6.05, k * .82]], .05, 4); }
    const rim = Array.from({ length: 15 }, (_, i) => [0, 6.75 + Math.cos(i / 14 * 6.283) * .72, Math.sin(i / 14 * 6.283) * .72]); t('metal', rim, .05, 5); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; t('metal', [[0, 6.75, 0], [0, 6.75 + Math.cos(a) * .7, Math.sin(a) * .7]], .025, 4, { solid: null }); } t('metal', [[-.75, 6.75, 0], [.75, 6.75, 0]], .05, 6); for (const k of [-1, 1]) b('plank', k * .62, 6.45, 0, .16, .8, .16); t('dark', [[0, 6.75, .7], [0, 2.5, .3]], .014, 4, { solid: null }); t('dark', [[0, 6.8, -.7], [0, .9, -4.2]], .014, 4, { solid: null });
    cage(B, bulb, x, y + .12, z); b('metal', -2.6, .5, -4.2, 1.2, .8, .9, { ry: .2 }); t('metal', [[-.5, .8, -4.2], [.5, .8, -4.2]], .34, 9); for (const k of [-1, 1]) b('plank', k * .62, .5, -4.2, .12, 1.1, .5); for (let i = 0; i < 9; i++) { const a = 1.9 + i * .22, r = 3.6 + (i % 3) * .5; B.lump('rock', v(x + Math.sin(a) * r, height(x + Math.sin(a) * r, z + Math.cos(a) * r) + .1, z + Math.cos(a) * r), .3 + (i % 4) * .13, .26, .34, 640 + i, { rough: .5 }); }
    b('plank', 2.15, .75, 1.9, .12, 1.7, .12); b('plank', 2.15, 1.4, 1.98, 1.5, .5, .07, { ry: 0 }); bulb(x + 1.5, y + 2.35, z + 1.55, BULB, .85, 8, .07); }
  /* a bunker nobody put on the painted map. the door wants a card */
  { const { x, z } = BUNK, y = height(x, z), b = (m, X, Y, Z, a, c, d, o) => B.box(m, x + X, y + Y, z + Z, a, c, d, { cut: 1.2, ...o }); b('concrete', 0, .02, .5, 4.6, .3, 5); for (const s of [-1, 1]) { b('concrete', s * 1.55, 1.35, -.2, 1.3, 2.7, 3); b('concrete', s * 2.0, .7, 2.1, .4, 1.3, 1.8); } b('concrete', 0, 2.55, -.2, 1.9, .5, 3); b('concrete', 0, 1.2, -1.5, 2, 2.6, .4); b('concrete', 0, 2.95, -.1, 4.9, .34, 3.7); for (const s of [-1, 1]) { b('steel', s * .455, 1.25, .95, .9, 2.24, .12); for (const h of [.5, 1.25, 2]) b('metal', s * .455, h, 1.02, .84, .07, .05); b('haz', s * .455, .2, 1.03, .86, .16, .03); } b('metal', 0, 1.25, 1.03, .05, 2.2, .05); b('metal', 1.3, 1.22, 1.34, .3, .42, .1); B.tube('metal', [v(x - 1.7, y + 2.9, z - .8), v(x - 1.7, y + 4.6, z - .8)], [.05, .04], 6); for (const h of [3.6, 4, 4.4]) b('metal', -1.7, h, -.8, .7 - (h - 3.6) * .4, .03, .03, { solid: false }); b('metal', 1.4, 3.35, -.6, .8, .5, .7); B.tube('metal', [v(x + 1.4, y + 3.6, z - .6), v(x + 1.4, y + 3.95, z - .6)], [.2, .2], 9, { cap: 'dark' }); bulb(x, y + 2.5, z + 1.42, [1, .2, .1], .9, 9, .07); b('metal', 0, 2.6, 1.36, .2, .08, .16, { solid: false });
    for (const [X, Z, r, h] of [[3.4, 1.6, .3, .9], [3.1, 2.3, .3, .9]]) { const g = height(x + X, z + Z); B.tube('metal', [v(x + X, g - .05, z + Z), v(x + X, g + h, z + Z)], [r, r], 10, { cap: 'steel' }); } B.tube('metal', [v(x + 2.6, height(x + 2.6, z + 3.2) + .28, z + 3), v(x + 3.4, height(x + 3.4, z + 3.6) + .28, z + 3.7)], [.3, .3], 10, { cap: 'dark' }); }
  /* a fire somebody left going, logs round it, a tent that did not help them */
  { const { x, z } = CAMP, y = height(x, z); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; B.lump('rock', v(x + Math.sin(a) * .55, y + .06, z + Math.cos(a) * .55), .16, .12, .15, 660 + i, { rough: .5, detail: 0 }); } for (let i = 0; i < 5; i++) { const a = i * 1.26; B.tube('bark', [v(x + Math.sin(a) * .42, y + .03, z + Math.cos(a) * .42), v(x - Math.sin(a) * .06, y + .38, z - Math.cos(a) * .06)], [.055, .045], 5); } B.lamp(x, y + .7, z, [1, .5, .16], 1.7, 11); for (const [a, r, l] of [[.7, 1.7, 1.7], [2.7, 1.8, 1.5], [4.4, 1.7, 1.8]]) { const X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, dx = Math.cos(a) * l / 2, dz = -Math.sin(a) * l / 2; B.tube('bark', [v(X - dx, height(X - dx, Z - dz) + .15, Z - dz), v(X + dx, height(X + dx, Z + dz) + .15, Z + dz)], [.19, .17], 8, { cap: 'plank' }); }
    { const X = x + 3.7, Z = z - 1.9, Y = height(X, Z) - .05, a = -1.1, c = Math.cos(a), s = Math.sin(a), P = (i, h, k) => v(X + i * c + k * s, Y + h, Z - i * s + k * c); for (const [p, q, r, t] of [[P(-.95, 0, -1.2), P(-.95, 0, 1.2), P(.12, 1.3, 1.25), P(0, 1.15, -1.2)], [P(.95, 0, 1.2), P(.95, 0, -1.2), P(0, 1.15, -1.2), P(.12, 1.3, 1.25)]]) { B.quad('canvas', p, q, r, t); B.quad('canvas', q, p, t, r, { solid: null }); } B.quad('canvas', P(-.95, 0, -1.2), P(0, 1.15, -1.2), P(0, 1.14, -1.2), P(.95, 0, -1.2)); B.tube('plank', [P(.12, -.1, 1.24), P(.12, 1.42, 1.24)], [.03, .03], 5); }
  }
  /* old fence along the road, and a painted sign where it splits */
  { const q = seeded(909); for (const [x0, z0, x1, z1] of [[4.2, 4.8, 6.6, 12.2], [3.4, -9.6, 3.5, -17.6], [-2.8, -20.4, -8.6, -14.6]]) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.7), a = Math.atan2(x1 - x0, z1 - z0); let was = null; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, y = height(x, z), t = (q() - .5) * .22; B.box('plank', x, y + .4, z, .11, 1.05, .11, { ry: a, rz: t }); const now = v(x, y, z); if (was && q() > .22) for (const h of [.38, .74]) { if (q() < .15) continue; const dip = q() < .2 ? -.3 : 0; B.tube('plank', [was.clone().setY(was.y + h), now.clone().setY(y + h + dip)], [.045, .04], 4); } was = now; } }
    const x = -2.6, z = -22.4, y = height(x, z); B.box('plank', x, y + .8, z, .12, 2, .12); for (const [h, r, w] of [[1.5, .5, 1.1], [1.18, 2.2, .95]]) B.box('plank', x + Math.sin(r) * .3, y + h, z + Math.cos(r) * .3, .05, .24, w, { ry: r }); }
  const facility = buildFacility(B, bulb, glow), mine = buildMine(B, bulb, glow, noise); cage(B, bulb, mine.lift.x, mine.lift.y + .06, mine.lift.z);
  B.solid.finish(); B.shade.finish();
  return { B, glow, fuses, g0, gateTris, desk, rack, perks, vent, ventTris, shop, mirrors, places: [null, facility, mine], pit: v(PIT.x, height(PIT.x, PIT.z) + .12, PIT.z), bunk: v(BUNK.x, height(BUNK.x, BUNK.z), BUNK.z), camp: v(CAMP.x, height(CAMP.x, CAMP.z), CAMP.z) };
}

// the lift is the same iron cage at both ends
function cage(B, bulb, x, y, z) { const b = (m, X, Y, Z, a, c, d, o) => B.box(m, x + X, y + Y, z + Z, a, c, d, { cut: 1.2, ...o }); b('steel', 0, .03, 0, 1.7, .08, 1.7); b('steel', 0, 2.36, 0, 1.7, .07, 1.7); for (const i of [-1, 1]) for (const k of [-1, 1]) b('metal', i * .8, 1.2, k * .8, .08, 2.3, .08); for (const i of [-1, 1]) { for (const h of [.5, 1.05]) b('metal', i * .8, h, 0, .05, .06, 1.55); for (let k = -3; k < 4; k++) b('metal', i * .8, .78, k * .2, .025, .55, .025, { solid: false }); } for (const h of [.5, 1.05]) b('metal', 0, h, .8, 1.55, .06, .05); for (let k = -3; k < 4; k++) b('metal', k * .2, .78, .8, .025, .55, .025, { solid: false }); b('metal', .62, 1.32, .72, .26, .36, .1); bulb(x, y + 2.22, z, BULB, .8, 5, .05); }
/* ---- light: moon, sky and lamps, worked out once per vertex ---- */
export const MOON = v(-.46, .72, .52).normalize();
const MOONC = [.38, .49, .54], SKYC = [.08, .11, .12], FACC = [.04, .058, .056], MINEC = [.05, .042, .036];
const HEMI = Array.from({ length: 9 }, (_, i) => { const a = i * 2.39996, y = .25 + .7 * ((i + .5) / 9), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
export function lightAt(B, x, y, z, nx, ny, nz, out, soft) {
  const w = B.shade, o = .04, ox = x + nx * o, oy = y + ny * o, oz = z + nz * o; let sky = 0, tot = 0; const in_ = x > 90 ? FACC : x < -90 ? MINEC : null;
  for (const [a, b, c] of HEMI) { let dx = a, dy = b, dz = c; const d = dx * nx + dy * ny + dz * nz; if (d < 0) { dx -= 2 * d * nx; dy -= 2 * d * ny; dz -= 2 * d * nz; } const k = Math.max(.15, dx * nx + dy * ny + dz * nz); tot += k; if (!w.ray(ox, oy, oz, dx, dy, dz, 5, true)) sky += k * (.45 + .55 * Math.max(0, dy)); }
  sky = .3 + .7 * sky / tot; const S0 = in_ || SKYC; out[0] = S0[0] * sky; out[1] = S0[1] * sky; out[2] = S0[2] * sky;
  const m = soft ? .6 : nx * MOON.x + ny * MOON.y + nz * MOON.z;
  if (!in_ && m > 0 && !w.ray(ox, oy, oz, MOON.x, MOON.y, MOON.z, 40, true)) for (let i = 0; i < 3; i++) out[i] += MOONC[i] * m;
  for (const l of B.lamps) { const dx = l.x - ox, dy = l.y - oy, dz = l.z - oz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.range * l.range) continue; const d = Math.sqrt(d2) + 1e-6, k = soft ? .6 : .15 + .85 * (dx * nx + dy * ny + dz * nz) / d; if (k <= 0) continue; if (d > .25 && w.ray(ox, oy, oz, dx / d, dy / d, dz / d, d - .2, true)) continue; const f = k * (1 - d2 / (l.range * l.range)) ** 2 * 2.6 / (1 + d2 * .22); out[0] += l.r * f; out[1] += l.g * f; out[2] += l.b * f; }
  return out;
}
export async function bake(B, progress, saved) {
  const total = Object.values(B.parts).reduce((a, p) => a + p.p.length / 3, 0); let done = 0, at = 0, t0 = performance.now(); const memo = new Map(), c = [0, 0, 0];
  const raw = saved && saved.length === total * 3 ? saved : null, all = raw ? null : new Uint8Array(total * 3);
  for (const name in B.parts) { const p = B.parts[name], n = p.p.length / 3, col = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++, at += 3) {
      if (raw) { col[i * 3] = raw[at]; col[i * 3 + 1] = raw[at + 1]; col[i * 3 + 2] = raw[at + 2]; continue; }
      const k = i * 3, key = `${p.p[k].toFixed(2)},${p.p[k + 1].toFixed(2)},${p.p[k + 2].toFixed(2)},${p.n[k].toFixed(1)},${p.n[k + 1].toFixed(1)},${p.n[k + 2].toFixed(1)}`; let e = memo.get(key);
      if (!e) { const leafy = name === 'leaf' || name === 'pine' || name === 'sprig', soft = name === 'tuft' || name === 'fern' || name === 'litter'; lightAt(B, p.p[k], p.p[k + 1] + (soft ? .06 : 0), p.p[k + 2], p.n[k], p.n[k + 1], p.n[k + 2], c, soft); if (leafy) { c[0] = c[0] * .9 + .004; c[1] = c[1] * .9 + .006; c[2] = c[2] * .9 + .006; } memo.set(key, e = c.map(q => Math.round(255 * Math.sqrt(Math.min(1, q / 1.6))))); }   // square root keeps the dark end smooth
      col[k] = all[at] = e[0]; col[k + 1] = all[at + 1] = e[1]; col[k + 2] = all[at + 2] = e[2];
      if (!(++done & 511) && performance.now() - t0 > 30) { progress(done / total); await new Promise(r => setTimeout(r)); t0 = performance.now(); }
    } p.c = col; }
  progress(1); return all || raw;
}

export function meshes(B, day, spot) {
  const tex = makeTextures(), g = new T.Group();
  for (const name in B.parts) { const p = B.parts[name];
    const holes = ['tuft', 'fern', 'sprig', 'litter', 'blood', 'slime', 'papers', 'fire'].includes(name), land = name === 'ground' || name === 'cavern', glows = { crystal: 185, rack: 176, vend: 165, fire: 201 }[name], m = new T.MeshBasicMaterial({ map: tex[land ? 'grass' : name], vertexColors: true, side: holes ? T.DoubleSide : T.FrontSide, alphaTest: holes ? .5 : 0, transparent: name === 'glass', depthWrite: name !== 'glass', polygonOffset: ['blood', 'slime', 'papers'].includes(name), polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); if (glows) p.c.fill(glows);
    m.onBeforeCompile = s => { s.uniforms.day = day; s.uniforms.spot = spot; s.vertexShader = 'uniform vec4 spot;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = vColor.rgb*vColor.rgb*1.6;\n { float q = max(0., 1. - distance(position, spot.xyz) / 9.); vColor.rgb += vec3(1., .62, .28) * spot.w * q * q; }'); s.fragmentShader = 'uniform vec4 day;\n' + s.fragmentShader.replace('#include <color_fragment>', 'vec3 lit=vColor.rgb; float sky=dot(lit,vec3(.2,.5,.3)); diffuseColor.rgb*=lit*day.w+day.rgb*(.35+2.6*min(sky,.4));');
      // grass, dirt and rock meet in a ragged edge, a pixel at a time, and rock is laid on from the side where it is steep
      if (land) { s.uniforms.tDirt = { value: tex.dirt }; s.uniforms.tRock = { value: tex.rock }; s.vertexShader = 'attribute vec2 mixw;varying vec2 vW;varying vec3 vP,vN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=mixw;vP=position;vN=normal;');
        s.fragmentShader = 'uniform sampler2D tDirt,tRock;varying vec2 vW;varying vec3 vP,vN;\nfloat hh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\n' + s.fragmentShader.replace('#include <map_fragment>', `float far=clamp((vViewZ-9.)/16.,0.,1.);float nz=mix(hh(floor(vP*24.))*.55+hh(floor(vP*5.)+7.)*.45,.5,far);
 vec3 a3=abs(vN);vec2 ru=a3.y>max(a3.x,a3.z)?vP.xz:a3.x>a3.z?vP.zy:vP.xy;vec4 g4=texture2D(map,vP.xz*.5),d4=texture2D(tDirt,vP.xz*.5),r4=texture2D(tRock,ru*.36);
 float kd=smoothstep(.46-far*.2,.54+far*.2,vW.x+(nz-.5)*.75),kr=smoothstep(.46-far*.2,.54+far*.2,vW.y+(nz-.5)*.6);float patchy=hh(floor(vec3(vP.xz*.6,1.)));
 vec3 gc=g4.rgb*mix(vec3(1.),vec3(1.12,1.02,.72),step(.72,patchy+(nz-.5)*.8)*.6*(1.-far*.6));diffuseColor.rgb*=mix(mix(gc,d4.rgb,kd),r4.rgb,kr);`);
        if (name === 'cavern') s.fragmentShader = s.fragmentShader.replace('float patchy=', 'float bed=hh(vec3(floor((vP.y+sin(vP.x*.35)*.6+sin(vP.z*.27)*.7+(nz-.5)*.16)*1.7),3.,1.));r4.rgb*=mix(.62,1.22,bed)*mix(vec3(1.),vec3(1.15,.93,.74),step(.62,bed));float patchy=');
        s.vertexShader = s.vertexShader.replace('varying vec3 vP,vN;', 'varying vec3 vP,vN;varying float vViewZ;').replace('#include <project_vertex>', '#include <project_vertex>\n vViewZ=-mvPosition.z;'); s.fragmentShader = s.fragmentShader.replace('varying vec3 vP,vN;', 'varying vec3 vP,vN;varying float vViewZ;'); }
    };
    m.customProgramCacheKey = () => land ? name : 'map';
    // cut into nine squares, so what is behind you is not drawn
    const cell = new Map(), n = p.p.length / 9; for (let t = 0; t < n; t++) { const k = t * 9, pl = p.p[k] > 90 ? 1 : p.p[k] < -90 ? 2 : 0, q = [0, 2].map(a => Math.max(0, Math.min(2, Math.floor(((p.p[k + a] + p.p[k + a + 3] + p.p[k + a + 6]) / 3 - (a ? 0 : [0, 150, -150][pl]) + 48) / 32)))), id = pl * 9 + q[0] * 3 + q[1]; if (!cell.has(id)) cell.set(id, []); cell.get(id).push(t); }
    for (const [id, ts] of cell) { const geo = new T.BufferGeometry(), take = (src, w, A) => { const o = new A(ts.length * 3 * w); ts.forEach((t, i) => { for (let j = 0; j < 3 * w; j++) o[i * 3 * w + j] = src[t * 3 * w + j]; }); return o; };
      geo.setAttribute('position', new T.BufferAttribute(take(p.p, 3, Float32Array), 3)); geo.setAttribute('uv', new T.BufferAttribute(take(p.uv, 2, Float32Array), 2)); geo.setAttribute('color', new T.BufferAttribute(take(p.c, 3, Uint8Array), 3, true)); if (land) { geo.setAttribute('normal', new T.BufferAttribute(take(p.n, 3, Float32Array), 3)); geo.setAttribute('mixw', new T.BufferAttribute(take(p.w, 2, Float32Array), 2)); }
      const mesh = new T.Mesh(geo, m); mesh.name = name; mesh.userData.place = id / 9 | 0; mesh.matrixAutoUpdate = false; mesh.renderOrder = land ? .5 : name === 'glass' ? 3 : 0; g.add(mesh); } }
  return { group: g, tex };
}
