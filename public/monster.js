// The thing in the woods. It makes no sound, ever.
import * as T from 'three';
import { frame, setWorld, Limb } from './rig.js';
import { STUMP } from './map.js';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const H = 48, N = 96;
export class Nav {                                    // one-metre grid of places it can stand
  constructor(w, ox = 0) {
    this.ox = ox; this.h = new Float32Array(N * N); this.ok = new Uint8Array(N * N); this.w = w;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - H + .5 + ox, z = j - H + .5, k = j * N + i, g = this.ground(x, z); this.h[k] = g;
      this.ok[k] = g > (ox ? -12 : -6) && Math.max(Math.abs(x - ox), Math.abs(z)) < 39 && (ox || Math.hypot(x - STUMP.x, z - STUMP.z) > 4.8) && !w.touches(x, g + .62, z, .3) && !w.touches(x, g + 1.05, z, .28) ? 1 : 0; }
  }
  ground(x, z) { const w = this.w, a = w.ray(x, 14, z, 0, -1, 0, 30); let y = this.ox ? -19 : -9, from = 14, last = 99; // lowest surface with headroom
    if (!a) return y; for (let i = 0; i < 12; i++) { const q = w.ray(x, from, z, 0, -1, 0, 40); if (!q) break; const s = from - q.d; if (last - s >= 1.2 && !w.ray(x, s + .05, z, 0, 1, 0, 1.2) && (last > 90 || w.ray(x, s + .05, z, 0, 1, 0, last - s))) y = s;   // the last test keeps it out of the inside of boulders
      last = s; from = s - .02; } return y; }
  cell(x, z) { return clamp(Math.floor(z + H), 0, N - 1) * N + clamp(Math.floor(x - this.ox + H), 0, N - 1); }
  at(k) { return v(k % N - H + .5 + this.ox, this.h[k], Math.floor(k / N) - H + .5); }
  near(x, z, r = 6) { let b = -1, bd = 1e9; const c = this.cell(x, z), ci = c % N, cj = Math.floor(c / N); for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) if (this.ok[j * N + i]) { const d = (i - H + .5 + this.ox - x) ** 2 + (j - H + .5 - z) ** 2; if (d < bd) { bd = d; b = j * N + i; } } return b; }
  path(from, to) {
    const s = this.near(from.x, from.z), g = this.near(to.x, to.z, 8); if (s < 0 || g < 0) return null;
    const cost = new Float32Array(N * N).fill(1e9), prev = new Int32Array(N * N).fill(-1), heap = [[0, s]], gx = g % N, gz = Math.floor(g / N); cost[s] = 0;
    const up = i => { while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, down = () => { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } };
    while (heap.length) { const k = heap[0][1], e = heap.pop(); if (heap.length) { heap[0] = e; down(); } if (k === g) break; const x = k % N, z = Math.floor(k / N);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const q = nz * N + nx; if (!this.ok[q] || (dx && dz && !(this.ok[z * N + nx] && this.ok[nz * N + x]))) continue; const dh = Math.abs(this.h[q] - this.h[k]); if (dh > 1.7) continue;
        const c = cost[k] + Math.hypot(dx, dz) + dh * .8; if (c < cost[q]) { cost[q] = c; prev[q] = k; heap.push([c + Math.hypot(nx - gx, nz - gz), q]); up(heap.length - 1); } } }
    if (prev[g] < 0 && g !== s) return null; const out = []; for (let k = g; k >= 0 && k !== s; k = prev[k]) out.push(this.at(k)); return out.reverse();
  }
  clear(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d * 2); let y = this.h[this.cell(a.x, a.z)]; for (let i = 1; i <= n; i++) { const k = this.cell(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n); if (!this.ok[k] || Math.abs(this.h[k] - y) > .9) return false; y = this.h[k]; } return true; }
}

const SCALE = 1.12;
export class Monster {
  constructor(gltf, B, nav) {
    this.B = B; this.w = B.solid; this.nav = nav || new Nav(B.solid); this.root = new T.Group(); this.root.add(gltf.scene); this.root.scale.setScalar(SCALE); this.b = {};
    gltf.scene.traverse(o => { this.b[o.name] = o; if (o.isMesh) { o.frustumCulled = false; if (o.material.name === 'eyes') { this.eyes = o.material = new T.MeshBasicMaterial({ color: 0xdfe6dc, fog: false }); } else if (o.material.name === 'kit') this.kit = o.material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); else { this.hide = o.material = new T.MeshLambertMaterial(o.material.map ? { map: o.material.map, side: T.DoubleSide } : { vertexColors: true });      // skin with grain in it, square like everything else here, and a wet shine off the lamps
        const grain = s => { s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB=position;'); s.fragmentShader = 'varying vec3 vB;\nfloat gr(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { float d=1.-smoothstep(3.,11.,vViewPosition.z); float g=gr(floor(vB*150.)+7.)*.5+gr(floor(vB*54.)+3.)*.32+gr(floor(vB*21.))*.18; diffuseColor.rgb*=mix(1.,.58+.86*g,d); }').replace('#include <opaque_fragment>', ' { vec3 vd=normalize(vViewPosition); float f=pow(1.-max(0.,dot(normalize(normal),vd)),3.); outgoingLight+=diffuse*(.045*f)*(.4+gr(floor(vB*54.)+3.)); }\n#include <opaque_fragment>'); }; this.hide.onBeforeCompile = grain; this.grain = grain; const own = !!o.material.map; this.hide.customProgramCacheKey = () => own ? 'hide2' : 'hide'; } } });
    if (this.kit) { this.kit.onBeforeCompile = this.grain; this.kit.customProgramCacheKey = () => 'kit'; }
    this.root.updateMatrixWorld(true); const b = this.b;
    const L = (s, x) => { if (!this.hide.map) return new Limb(b['arm' + s], b['fore' + s], b['hand' + s], v(x * .86, -.51, 0), v(0, 0, -1), v(-x * .51, -.86, 0)); const p = k => b[k + s].getWorldPosition(v(0, 0, 0)), d = p('hand').sub(p('fore')).normalize(); return new Limb(b['arm' + s], b['fore' + s], b['hand' + s], d, v(0, 0, -1), v(d.y, -d.x, 0).multiplyScalar(x), true); }, G = (s, x) => new Limb(b['thigh' + s], b['shin' + s], b['foot' + s], v(0, -1, 0), v(0, 0, 1));
    this.limbs = [{ k: L('L', 1), s: 1, arm: true }, { k: G('R', -1), s: -1 }, { k: L('R', -1), s: -1, arm: true }, { k: G('L', 1), s: 1 }];
    this.pos = v(0, 0, 0); this.f = v(0, 0, 1); this.u = v(0, 1, 0); this.crawl = 0; this.speed = 0; this.vel = v(0, 0, 0); this.jaw = .06; this.t = 0; this.headQ = new Q(); this.tint = new T.Color(.2, .2, .2); this.reset();
  }
  reset() { this.fuses = 0; this.met = false; this.nerve = 0; this.sleep(rnd(16, 24)); }
  sleep(s) { this.state = 'away'; this.wait = s; this.root.visible = false; this.seen = 0; this.path = null; }
  place(p, face) { this.pos.copy(p); if (face) this.f.copy(face).setY(0).normalize(); this.u.set(0, 1, 0); this.limbs.forEach(l => { l.p = null; l.sw = 0; }); this.root.visible = true; this.pose(1e-3); }
  go(s, w = 0) { this.state = s; this.wait = w; this.path = null; this.replan = 0; if (s === 'chase') this.lost = Math.min(this.lost || 0, 1); }
  headPos() { return this.b.head.getWorldPosition(v(0, 0, 0)); }
  los(a, b, leaves) { const d = b.clone().sub(a), L = d.length(); d.divideScalar(L); return !(leaves ? this.B.shade : this.w).ray(a.x, a.y, a.z, d.x, d.y, d.z, L - .1, true); }

  // you = { head, noise, look, safe }
  think(dt, you) {
    const p = this.pos, d = you.head.clone().sub(p), flat = Math.hypot(d.x, d.z), eye = this.root.visible ? this.headPos() : p.clone().setY(p.y + 1.5), gap = eye.distanceTo(you.head);
    const watched = gap < 45 && you.look.dot(eye.clone().sub(you.head).normalize()) > .6 && this.los(you.head, eye, true);
    const ahead = this.f.x * d.x + this.f.z * d.z > flat * -.15 || gap < 3.5, sees = !you.safe && ahead && gap < 26 && this.los(eye, you.head, true);
    this.seen = clamp(this.seen + (sees ? dt * (gap < 9 ? 3.5 : 1.3 * (1.3 - gap / 30)) : -dt * .25) + (you.safe ? 0 : you.noise * (gap < 15 ? .16 : gap < 24 ? .05 : 0)), 0, 1.6);
    if (sees) { this.lastSeen = you.head.clone(); this.lost = 0; } else this.lost = (this.lost || 0) + dt;
    if (this.rage && !you.safe) { this.seen = 1.6; this.lost = 0; this.lastSeen = you.head.clone(); this.met = true; if (this.state === 'away') this.wait = Math.min(this.wait, .4); if (['roam', 'search', 'stare', 'slip'].includes(this.state)) this.go('chase'); }
    this.wait -= dt; this.speed = 0; this.gaze = null; let want = 1;

    if (this.state === 'away') {
      if (this.wait > 0 || you.safe) return;
      for (let i = 0; i < 40; i++) { const a = rnd(0, 6.283), r = rnd(19, 27), k = this.nav.near(you.head.x + Math.sin(a) * r, you.head.z + Math.cos(a) * r, 2); if (k < 0) continue; const q = this.nav.at(k), e = q.clone().setY(q.y + 1.7), dir = e.clone().sub(you.head).normalize(); if (you.look.dot(dir) > .35 && this.los(you.head, e, true)) continue; this.place(q, dir.negate()); this.go('roam'); break; }
      return;
    }
    const calm = ['roam', 'search'].includes(this.state);
    if (calm && this.seen > 1) { if (gap > 11 && Math.random() < (this.met ? .45 : 1)) this.go('stare', this.met ? rnd(1.5, 4) : 7); else this.go('chase'); }

    if (this.state === 'stare') {                                   // stands up and looks at you
      want = 0; this.gaze = you.head; this.face(d, dt * 2);
      if (gap < 9 && !you.safe) this.go('chase');
      else if (this.wait < 0) { if (!this.met && this.fuses === 0 && gap > 9) { this.met = true; this.go('slip', 5); } else if (you.safe) this.go('roam'); else { this.met = true; this.go('chase'); } }
    } else if (this.state === 'slip') {                             // backs off out of sight, once
      const to = p.clone().addScaledVector(d.clone().setY(0).normalize(), -14); this.walk(dt, to, 5.2); if (!watched && this.wait < 3.5 || this.wait < 0) this.sleep(rnd(9, 16));
    } else if (this.state === 'roam' || this.state === 'search') {
      if (!this.goal || this.wait < 0 || Math.hypot(this.goal.x - p.x, this.goal.z - p.z) < 1.4) { const c = this.state === 'search' ? this.lastSeen : you.head, r = this.state === 'search' ? 7 : 20; if (this.pause === undefined) { this.pause = rnd(.6, 2.6); } this.pause -= dt; want = .25; if (this.pause < 0) { this.pause = undefined; const k = this.nav.near(c.x + rnd(-r, r), c.z + rnd(-r, r), 4); if (k >= 0) this.goal = this.nav.at(k); this.path = null; if (this.state === 'search' && ++this.tries > 3) this.state = 'roam'; this.wait = 14; } }
      else { want = this.state === 'search' ? 1 : .55; this.walk(dt, this.goal, this.state === 'search' ? 2.8 : 1.7); }
      if (this.state === 'roam' && gap > 42) this.sleep(rnd(3, 8));
    } else if (this.state === 'chase') {
      this.gaze = you.head; if (you.safe) { this.seen = 0; this.go(gap > 7 ? 'stare' : 'slip', 5); return; }
      if (this.lost > 4.5) { this.tries = 0; this.goal = this.lastSeen; this.go('search', 14); return; }
      const target = this.lost > .8 ? this.lastSeen : you.head, up = target.y - this.nav.h[this.nav.cell(target.x, target.z)];
      if (up > 1.9) {                                               // you went up. so does it.
        let best = null, bd = 6.5; for (const c of this.B.climbs) { const q = Math.hypot(c.x - target.x, c.z - target.z); if (q < bd) { bd = q; best = c; } }
        if (best) { const n = best.nx === undefined ? v(p.x - best.x, 0, p.z - best.z).normalize() : v(best.nx, 0, best.nz), at = v(best.x, 0, best.z).addScaledVector(n, (best.r || .1) + .18), q = Math.hypot(at.x - p.x, at.z - p.z); if (q < 1.7) { this.anchor = { at, n }; this.go('climb', 9); } else this.walk(dt, at, 4.6 + this.fuses * .12); }
        else if (flat < 3) { want = 0; this.face(d, dt * 3); } else this.walk(dt, target, 4.4);
      } else if (flat < 7 && Math.abs(d.y) < 2 && this.nav.clear(p, target)) this.step(dt, d, 5 + this.fuses * .15); else this.walk(dt, target, 4.8 + this.fuses * .15);
    } else if (this.state === 'climb') {
      this.gaze = you.head; const { at, n } = this.anchor; this.f.lerp(v(0, 1, 0), dt * 7).normalize(); this.u.lerp(n, dt * 7).normalize(); p.x += (at.x - p.x) * Math.min(1, dt * 7); p.z += (at.z - p.z) * Math.min(1, dt * 7);
      const dy = you.head.y - .9 - p.y; if (dy > .1) { this.speed = 2.1; p.y += Math.min(dy, 2.1 * dt); }
      if (gap < 4.2 && Math.abs(you.head.y - eye.y) < 1.4 && this.los(eye, you.head)) this.leap(you.head); else if (this.wait < 0 || you.safe || dy < -2.5 || flat > 11) this.leap(p.clone().addScaledVector(n, 1.2));
    } else if (this.state === 'air') {
      this.gaze = you.head; this.vel.y -= 11 * dt; this.f.lerp(v(this.vel.x, 0, this.vel.z).setLength(1), dt * 6).normalize(); this.u.lerp(v(0, 1, 0), dt * 6).normalize();
      const step = this.vel.clone().multiplyScalar(dt), L = step.length(), hit = L > 1e-6 && this.w.ray(p.x, p.y + .3, p.z, step.x / L, step.y / L, step.z / L, L + .3);
      if (hit && hit.ny < .5) { this.vel.x = this.vel.z = 0; } else p.add(step);
      const g = this.w.ray(p.x, p.y + .6, p.z, 0, -1, 0, .65); if (g && this.vel.y < 0) { p.y += .6 - g.d; this.go(p.y - this.nav.h[this.nav.cell(p.x, p.z)] > 1.5 ? 'perch' : 'chase', 4); } if (p.y < (this.nav.ox ? -19 : -9)) this.sleep(5);
    } else if (this.state === 'perch') {                            // up on a branch or platform with you
      this.gaze = you.head; const dir = d.clone().setY(0).normalize(), nx = p.x + dir.x * 3 * dt + dir.x * .3, nz = p.z + dir.z * 3 * dt + dir.z * .3, g = this.w.ray(nx, p.y + .8, nz, 0, -1, 0, 1.6);
      this.face(d, dt * 6); if (g && !you.safe && this.wait > 0 && !this.w.ray(p.x, p.y + .5, p.z, dir.x, 0, dir.z, .5)) { this.speed = 3; p.addScaledVector(dir, 3 * dt); p.y += (p.y + .8 - g.d - p.y) * Math.min(1, dt * 12); } else if (gap < 5 && this.wait > 0 && !you.safe) this.leap(you.head); else this.leap(p.clone().addScaledVector(dir, 2));
    }
    if (['chase', 'climb', 'air', 'perch', 'slip'].includes(this.state)) want = this.runner && (this.state === 'chase' || this.state === 'slip') ? .22 : 1; else if (this.runner) want = Math.min(want, .3);      // this one gets up and runs
    this.crawl += (want - this.crawl) * Math.min(1, dt * (want > this.crawl ? 5 : 2.2));
  }
  bites(head) { const c = this.b.chest.getWorldPosition(v(0, 0, 0)); return this.root.visible && ['chase', 'climb', 'air', 'perch'].includes(this.state) && Math.min(this.headPos().distanceTo(head), c.distanceTo(head)) < 1.2 && this.los(c, head); }
  // online: one player's game runs it, everyone else copies
  pack() { const r = q => q.toArray().map(k => Math.round(k * 100) / 100); return [this.root.visible ? 1 : 0, this.state, r(this.pos), r(this.f), r(this.u), Math.round(this.crawl * 50) / 50, Math.round(this.speed * 10) / 10, this.gaze ? r(this.gaze) : 0]; }
  copy(d, dt) { const [vis, st, p, f, u, c, sp, g] = d, k = Math.min(1, dt * 11), P = v(...p); if (!vis) { this.root.visible = false; return; } if (!this.root.visible || P.distanceTo(this.pos) > 6) this.place(P, null); if (st !== this.state) { this.wait = 3; this.state = st; } this.wait -= dt; this.pos.lerp(P, k); this.f.lerp(v(...f), k).normalize(); this.u.lerp(v(...u), k).normalize(); this.crawl += (c - this.crawl) * k; this.speed = sp; this.gaze = g ? v(...g) : null; }
  leap(to) { const p = this.pos, t = .55; this.vel.set((to.x - p.x) / t, clamp((to.y - .7 - p.y) / t + 5.5 * t, 1, 7), (to.z - p.z) / t); const h = Math.hypot(this.vel.x, this.vel.z); if (h > 9) { this.vel.x *= 9 / h; this.vel.z *= 9 / h; } this.go('air'); }
  face(d, k) { const t = v(d.x, 0, d.z); if (t.lengthSq() < 1e-4) return; t.normalize(); if (t.dot(this.f) < -.95) t.add(v(this.f.z, 0, -this.f.x).multiplyScalar(.4)); this.f.setY(0).lerp(t, Math.min(1, k)).normalize(); this.u.set(0, 1, 0); }
  walk(dt, to, sp) {
    this.replan = (this.replan || 0) - dt; if (!this.path || this.replan < 0) { this.path = this.nav.path(this.pos, to) || []; this.replan = this.state === 'chase' ? .45 : 2.5; if (!this.path.length && this.state !== 'chase') this.wait = -1; }
    while (this.path.length && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < .55) this.path.shift();
    for (let i = Math.min(4, this.path.length - 1); i > 0; i--) if (this.nav.clear(this.pos, this.path[i])) { this.path.splice(0, i); break; }
    if (this.path.length) this.step(dt, this.path[0].clone().sub(this.pos), sp);
  }
  step(dt, d, sp) { this.face(d, dt * (sp > 3 ? 9 : 4)); const l = Math.hypot(d.x, d.z); if (l < .05) return; const m = Math.min(l, sp * dt); this.speed = sp; this.pos.x += d.x / l * m; this.pos.z += d.z / l * m;
    const g = this.w.ray(this.pos.x, this.pos.y + .95, this.pos.z, 0, -1, 0, 3.5); const y = g ? this.pos.y + .95 - g.d : this.nav.h[this.nav.cell(this.pos.x, this.pos.z)]; this.pos.y += (y - this.pos.y) * Math.min(1, dt * 11); }

  // moves that were animated by hand: idle, walk, run, kill. whatever they do not cover (climbing, leaping, a player's own arms) is worked out as usual
  setMoves(m) { this.moves = m; this.mt = 0; this.mq = m.bones.map(() => new Q()); this.kill = 0; }
  which() { if (!this.moves || this.state === 'scare' || this.state === 'pose') return null; if (this.kill > 0) return 'kill'; if (this.state === 'worn') return this.jog && !this.busy ? this.speed > 3 ? 'run' : 'walk' : null; if (['climb', 'air', 'perch'].includes(this.state)) return null; return this.speed > 3 ? 'run' : this.speed > .3 ? 'walk' : 'idle'; }
  play(name, dt) {
    const M = this.moves, c = M.clips[name], W = 3 + M.bones.length * 4, S = SCALE; if (this.mv !== name) { if (!this.mv) M.bones.forEach((b, i) => this.b[b].getWorldQuaternion(this.mq[i])); this.mv = name; this.mt = 0; this.mk = 0; } this.mt += dt * (name === 'run' ? Math.max(.7, this.speed / 5.2) : name === 'walk' ? Math.max(.6, this.speed / 1.6) : 1); this.mk = Math.min(1, this.mk + dt * 5); if (this.kill > 0) this.kill -= dt;
    const once = name === 'kill', p = this.mt / c.t, k = (once ? Math.min(.999, p) : p % 1) * c.n, i = Math.floor(k) % c.n, j = once ? Math.min(c.n - 1, i + 1) : (i + 1) % c.n, u = k - Math.floor(k), d = c.d, A = i * W, B = j * W, face = new Q().setFromAxisAngle(v(0, 1, 0), Math.atan2(this.f.x, this.f.z)), e = this.mk < 1 ? this.mk * .5 : 1;
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(); this.b.hips.position.copy(this.pos).divideScalar(S).add(v(0, 1, 2).set(d[A] + (d[B] - d[A]) * u, d[A + 1] + (d[B + 1] - d[A + 1]) * u, d[A + 2] + (d[B + 2] - d[A + 2]) * u).divideScalar(1000).applyQuaternion(face)); this.b.hips.updateMatrixWorld(true);
    M.bones.forEach((b, n) => { const a = A + 3 + n * 4, q = B + 3 + n * 4, t = new Q(d[a], d[a + 1], d[a + 2], d[a + 3]).normalize().slerp(new Q(d[q], d[q + 1], d[q + 2], d[q + 3]).normalize(), u); this.mq[n].slerp(face.clone().multiply(t), e); setWorld(this.b[b], this.mq[n]); }); this.limbs.forEach(l => { l.p = null; l.sw = 0; }); this.b.head.getWorldQuaternion(this.headQ);
  }
  pose(dt) {
    { const m = this.which(); if (m) { this.t += dt; this.play(m, dt); return; } this.mv = null; }
    this.t += dt; const c = this.crawl, f = this.f.clone(), u = this.u.clone(); u.addScaledVector(f, -u.dot(f)).normalize(); const r = new V().crossVectors(u, f), S = SCALE, t = this.t, run = Math.min(1, this.speed / 5);
    const pitch = .1 + 1.2 * c + (this.runner && c < .55 ? .16 * run : 0), bob = Math.sin(t * 11) * .035 * run * c + (this.runner && c < .55 ? Math.abs(Math.sin(t * (6.5 + this.speed * .9))) * .07 * run : 0), tall = (.99 - .33 * c + bob) * S, cp = Math.cos(pitch), sp = Math.sin(pitch), sway = Math.sin(t * .8) * .035 * (1 - c);
    const y = u.clone().multiplyScalar(cp).addScaledVector(f, sp).addScaledVector(r, sway + Math.sin(t * 5.5) * .07 * run).normalize(), z = f.clone().multiplyScalar(cp).addScaledVector(u, -sp);
    const hips = this.pos.clone().addScaledVector(u, tall).addScaledVector(f, -.34 * c * S), b = this.b;
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(); b.hips.position.copy(hips).divideScalar(S); b.hips.updateMatrixWorld(true); setWorld(b.hips, frame(y, z));
    const breathe = Math.sin(t * 1.7) * .02; b.spine.rotation.set(.12 - .2 * c + breathe, Math.sin(t * 5.5) * .06 * run, 0); b.chest.rotation.set(.16 - .15 * c - breathe, 0, 0); b.neck.rotation.set(-pitch * .42, 0, 0); b.head.rotation.set(-pitch * .42, 0, 0); b.hips.updateMatrixWorld(true);
    const rest = b.head.getWorldQuaternion(new Q()); let aim = rest;
    if (this.gaze) { const d = this.gaze.clone().sub(this.headPos()).normalize(), side = new V().crossVectors(v(0, 1, 0), d), top = new V().crossVectors(d, side).normalize(); aim = frame(top, d); const a = rest.angleTo(aim); if (a > 1.35) aim = rest.clone().slerp(aim, 1.35 / a); if (this.state === 'stare') aim.multiply(new Q().setFromAxisAngle(v(0, 0, 1), .42 * Math.min(1, Math.max(0, 3 - this.wait) / 3))); }
    this.headQ.slerp(aim, Math.min(1, dt * 6)); setWorld(b.head, this.headQ);
    const wantJaw = this.jawTo ?? (this.state === 'stare' ? .02 : ['chase', 'air', 'perch', 'climb'].includes(this.state) ? .42 : .1); this.jaw += (wantJaw - this.jaw) * Math.min(1, dt * 7); b.jaw.rotation.x = this.jaw + breathe;
    const drift = f.clone().multiplyScalar(this.speed), hold = this.state === 'air';
    this.limbs.forEach((l, i) => {
      const home = this.pos.clone().addScaledVector(r, l.s * (l.arm ? .4 : .24 + .1 * c) * S).addScaledVector(f, (l.arm ? .78 * c : -.5 * c) * S); let o = home.clone();
      const q = this.w.ray(home.x + u.x * .9, home.y + u.y * .9, home.z + u.z * .9, -u.x, -u.y, -u.z, 2.1); if (q) o.addScaledVector(u, .9 - q.d); if (!l.p || l.p.distanceTo(o) > 2.2 || hold) { l.p = o.clone(); l.sw = 0; }
      const stride = .16 + .1 * this.speed, dur = clamp(.34 - this.speed * .045, .1, .3), mate = this.limbs[(i + 1) % 4], mate2 = this.limbs[(i + 3) % 4];
      if (!l.sw && l.p.distanceTo(o) > stride && !(mate.sw || mate2.sw)) { l.sw = 1e-4; l.a = l.p.clone(); } 
      let foot = l.p.clone(); if (l.sw) { l.sw += dt / dur; const to = o.clone().addScaledVector(drift, dur * .75), k = Math.min(1, l.sw), e = k * k * (3 - 2 * k); foot = l.a.clone().lerp(to, e).addScaledVector(u, Math.sin(k * Math.PI) * (.1 + .1 * run)); if (l.sw >= 1) { l.sw = 0; l.p = to; } }
      if (l.arm) { const sh = l.k.b[0].getWorldPosition(v(0, 0, 0)), hang = sh.clone().addScaledVector(u, -1.2 * S).addScaledVector(f, .14 + Math.sin(t * .9 + i) * .03).addScaledVector(r, l.s * .13), g = foot.clone().addScaledVector(u, .07); let tg = g.lerp(hang, 1 - Math.min(1, c * 1.6)); const go = this.runner && c < .55 && (!this.reach || this.jog) ? Math.min(1, this.speed / 3.2) : 0, ph = Math.sin(t * (6.5 + this.speed * .9) + (l.s > 0 ? 0 : Math.PI)); if (go) { const pick = l.s < 0, a = sh.clone().addScaledVector(u, (-.62 + .2 * Math.max(0, ph) + (pick ? .16 : 0)) * S).addScaledVector(f, (.16 + ph * .5) * S).addScaledVector(r, l.s * (.1 - .1 * Math.max(0, ph)) * S); tg.lerp(a, go); } else if (this.reach) tg = this.reach[i ? 1 : 0].p.clone();
        l.k.solve(tg, u.clone().multiplyScalar(.75 * c).addScaledVector(f, -.55).addScaledVector(r, l.s * (.5 + .4 * c)), go ? frame(f.clone().multiplyScalar(.8 + ph * .3).addScaledVector(u, .25 + ph * .5), r.clone().multiplyScalar(-l.s)) : this.reach ? frame(this.reach[i ? 1 : 0].dir, this.reach[i ? 1 : 0].palm) : c > .5 ? frame(f.clone().addScaledVector(r, l.s * .25), u.clone().negate()) : frame(u.clone().negate().addScaledVector(f, .15), r.clone().multiplyScalar(-l.s))); }
      else l.k.solve(foot.clone().addScaledVector(u, .075 * S), f.clone().addScaledVector(u, .5 * c).addScaledVector(r, l.s * .55 * c), null), setWorld(l.k.b[2], frame(u, f));
    });
  }
  shade(c) { this.tint.lerp(c, .25); this.hide.color.copy(this.tint); this.kit?.color.copy(this.tint); }
}
