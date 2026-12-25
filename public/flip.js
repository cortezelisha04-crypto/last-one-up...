// Turning over in the air, and going limp. Both come down to one thing: which way up the body is.
import * as T from 'three';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z), UP = v(0, 1, 0), ID = new Q();
export class Tumble {
  constructor(world) { this.w = world; this.q = new Q(); this.spin = v(0, 0, 0); this.air = 0; this.rag = null; this.used = false; }
  get turned() { return 2 * Math.acos(Math.min(1, Math.abs(this.q.w))); }
  get busy() { return !!this.rag || this.turned > .06; }
  reset() { this.q.identity(); this.spin.set(0, 0, 0); this.air = 0; this.rag = null; }
  // stick: x to the right, y toward you. f: which way you look, flat
  fly(dt, free, x, y, f) {
    this.air = free ? this.air + dt : 0; const push = Math.hypot(x, y), on = free && this.air > .07 && push > .3, r = v(-f.z, 0, f.x);
    if (on) { const d = f.clone().multiplyScalar(-y).addScaledVector(r, x).normalize(), want = new V().crossVectors(UP, d).multiplyScalar(9.2 * Math.min(1, push * 1.15)); this.spin.lerp(want, 1 - Math.exp(-dt * 16)); this.used = true; }
    else { // let go, or landed: the short way back to feet down
      const a = this.turned; if (a < .02) { this.q.identity(); this.spin.set(0, 0, 0); if (push < .3) this.used = false; return; }
      const s = this.q.w < 0 ? -1 : 1, ax = v(this.q.x * s, this.q.y * s, this.q.z * s).normalize(), sp = free ? Math.min(9.2, 3 + a * 5) : 15; const step = Math.min(a, sp * dt); this.q.premultiply(new Q().setFromAxisAngle(ax, -step)).normalize(); this.spin.copy(ax).multiplyScalar(-sp * .6); return; }
    const l = this.spin.length(); if (l > 1e-4) this.q.premultiply(new Q().setFromAxisAngle(this.spin.clone().divideScalar(l), l * dt)).normalize();
  }
  // eight weights on sticks: head, hips, two shoulders, two elbows, two hands
  limp(h, yaw, hands, vel) {
    const f = v(Math.sin(yaw), 0, Math.cos(yaw)).applyQuaternion(this.q), l = v(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(this.q), u = UP.clone().applyQuaternion(this.q), at = (x, y, z) => h.clone().addScaledVector(l, x).addScaledVector(u, y).addScaledVector(f, z);
    const P = [h.clone(), at(0, -.42, 0), at(.17, -.2, -.03), at(-.17, -.2, -.03)]; for (const i of [0, 1]) { const s = P[2 + i], d = hands[i].p.clone().sub(s); if (d.length() > .64) d.setLength(.64); if (d.length() < .1) d.copy(u).multiplyScalar(-.4); P.push(s.clone().addScaledVector(d, .5).addScaledVector(f, -.04), s.clone().add(d)); }
    const w = this.spin.clone().multiplyScalar(.7).add(v(Math.random() - .5, 0, Math.random() - .5).multiplyScalar(2.4)).add(new V().crossVectors(UP, vel).multiplyScalar(.55)); this.P = P; this.vs = P.map((p, i) => vel.clone().add(w.clone().cross(p.clone().sub(P[1]))).add(i > 3 ? v(Math.random() - .5, Math.random() - .5, Math.random() - .5) : v(0, 0, 0)));
    this.R = [.14, .16, .1, .1, .055, .055, .055, .055]; const D = (a, b, k = 1) => ({ a, b, l: P[a].distanceTo(P[b]), k }); this.C = [D(0, 1), D(0, 2), D(0, 3), D(1, 2), D(1, 3), D(2, 3)]; for (const i of [0, 1]) this.C.push({ a: 2 + i, b: 4 + i * 2, l: .33, k: 1 }, { a: 4 + i * 2, b: 5 + i * 2, l: .33, k: 1 }); for (let k = 0; k < 14; k++) this.hold(); this.acc = 0; this.yaw = yaw; this.rag = { t: 0, still: 0 };
    // which way round the shoulders are made the front, so it can be told again later
    this.off = this.frame().invert().multiply(new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(l, u, f)));
  }
  hold() { const P = this.P; for (const c of this.C) { const d = P[c.b].clone().sub(P[c.a]), l = d.length() || 1e-4, e = (l - c.l) / l * .5, wa = c.a < 4 && c.b > 3 ? .35 : 1, wb = 2 - wa; P[c.a].addScaledVector(d, e * wa); P[c.b].addScaledVector(d, -e * wb); } }
  frame() { const P = this.P, x = P[2].clone().sub(P[3]).normalize(), y = P[0].clone().sub(P[1]); y.addScaledVector(x, -y.dot(x)).normalize(); return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new V().crossVectors(x, y))); }
  shove(d) { if (this.rag) for (const q of this.vs) q.addScaledVector(d, .8 + Math.random() * .4); }
  tick(dt, g) {
    const P = this.P, vs = this.vs, h = 1 / 170; this.acc = Math.min(.1, (this.acc || 0) + dt); const n = Math.floor(this.acc / h); this.acc -= n * h; this.rag.t += dt; let hit = 0;
    for (let s = 0; s < n; s++) { const was = P.map(p => p.clone()); P.forEach((p, i) => { vs[i].y -= g * h; const l = vs[i].length(); if (l > 19) vs[i].multiplyScalar(19 / l); p.addScaledVector(vs[i], h); });
      for (let k = 0; k < 6; k++) { this.hold();
        // hands do not go through the chest
        for (const i of [4, 5, 6, 7]) { const m = P[1].clone().lerp(P[0], .45), d = P[i].clone().sub(m), l = d.length(); if (l < .17 && l > 1e-4) P[i].addScaledVector(d, (.17 - l) / l); } }
      const touch = P.map(() => null); P.forEach((p, i) => this.w.push(p, this.R[i], (x, y, z) => { touch[i] = v(x, y, z); }));
      P.forEach((p, i) => { const u = p.clone().sub(was[i]).divideScalar(h), c = touch[i]; if (c) { const d = u.dot(c), sp = vs[i].dot(c); if (sp < -2.5) hit = Math.max(hit, -sp); const t = u.clone().addScaledVector(c, -d).multiplyScalar(Math.exp(-h * 7)); u.copy(t).addScaledVector(c, Math.max(0, d) * .1 + Math.max(0, -sp) * .22); } else u.multiplyScalar(Math.exp(-h * .25)); const j = u.clone().sub(vs[i]), jl = j.length(); if (jl > 4.5) u.copy(vs[i]).addScaledVector(j, 4.5 / jl); vs[i].copy(u); }); }
    const F = this.frame().multiply(this.off).multiply(new Q().setFromAxisAngle(UP, -this.yaw)); if (F.dot(this.q) < 0) F.set(-F.x, -F.y, -F.z, -F.w); this.q.slerp(F, 1 - Math.exp(-dt * 11)); this.spin.set(0, 0, 0); return hit;
  }
  hand(i) { const P = this.P, a = P[4 + i * 2], b = P[5 + i * 2], d = b.clone().sub(a).normalize(), y = this.frame(), x = v(i ? 1 : -1, 0, 0).applyQuaternion(y); return { p: b.clone(), dir: d, palm: x.addScaledVector(d, -x.dot(d)).normalize(), fing: [.25, .3, .4] }; }
  up() { const u = this.vs[0].clone(); this.rag = null; return u; }
}
// an ape is always worked out standing, then turned over as one piece about its head
export function poseOver(ape, F, dt, h, yaw, headQ, hands, vel, back) {
  ape.root.rotation.set(0, 0, 0); if (!F || Math.abs(F.w) > .9995) { ape.pose(dt, h, yaw, headQ, hands, vel, back); return; } const I = F.clone().invert(), r = p => p.clone().applyQuaternion(I);
  ape.pose(dt, h, yaw, headQ && I.clone().multiply(headQ), hands.map(a => ({ ...a, p: r(a.p.clone().sub(h)).add(h), dir: r(a.dir), palm: r(a.palm) })), null, back); const o = ape.root; o.position.sub(h).applyQuaternion(F).add(h); o.quaternion.premultiply(F); o.updateMatrixWorld(true);
}
