// Collision against the map's triangles, and the Gorilla Locomotion movement on top of it.
import { Vector3 as V } from 'three';

const CELL = 2;

export class World {
  constructor(half) {
    this.half = half; this.n = Math.ceil(half * 2 / CELL);
    this.cells = Array.from({ length: this.n * this.n }, () => []);
    this.t = [];      // 12 numbers a triangle: a, b, c, normal
    this.surf = [];   // what each triangle is made of, for footsteps
    this.stamp = null; this.tick = 0;
  }
  ci(v) { return Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / CELL))); }
  add(a, b, c, surf) {
    if (this.warp) [a, b, c] = [a, b, c].map(this.warp);
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const id = this.surf.length;
    this.t.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, nx, ny, nz); this.surf.push(surf);
    const x0 = this.ci(Math.min(a.x, b.x, c.x)), x1 = this.ci(Math.max(a.x, b.x, c.x));
    const z0 = this.ci(Math.min(a.z, b.z, c.z)), z1 = this.ci(Math.max(a.z, b.z, c.z));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[z * this.n + x].push(id);
  }
  grow() { this.stamp = new Int32Array(this.surf.length + 200000); }
  finish() { this.t = new Float32Array(this.t); this.stamp = new Int32Array(this.surf.length); }

  near(x0, x1, z0, z1, fn) {
    const k = ++this.tick, s = this.stamp;
    const a = this.ci(x0), b = this.ci(x1), c = this.ci(z0), d = this.ci(z1);
    for (let z = c; z <= d; z++) for (let x = a; x <= b; x++)
      for (const i of this.cells[z * this.n + x]) if (s[i] !== k) { s[i] = k; fn(i * 12, i); }
  }

  // Nearest front-facing hit along unit (dx,dy,dz) within len, or null. Walks the grid cell by cell.
  ray(ox, oy, oz, dx, dy, dz, len, any = false) {
    const n = this.n, t = this.t, k = ++this.tick, st = this.stamp;
    let cx = Math.floor((ox + this.half) / CELL), cz = Math.floor((oz + this.half) / CELL);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ix = Math.abs(dx) < 1e-9 ? 1e9 : CELL / Math.abs(dx), iz = Math.abs(dz) < 1e-9 ? 1e9 : CELL / Math.abs(dz);
    let tx = Math.abs(dx) < 1e-9 ? 1e9 : ((cx + (sx > 0 ? 1 : 0)) * CELL - this.half - ox) / dx;
    let tz = Math.abs(dz) < 1e-9 ? 1e9 : ((cz + (sz > 0 ? 1 : 0)) * CELL - this.half - oz) / dz;
    let best = len, hit = -1;
    for (let guard = 0; guard < 200; guard++) {
      if (cx >= 0 && cz >= 0 && cx < n && cz < n) {
        for (const i of this.cells[cz * n + cx]) {
          if (st[i] === k) continue; st[i] = k;
          const o = i * 12, nx = t[o + 9], ny = t[o + 10], nz = t[o + 11];
          const dn = dx * nx + dy * ny + dz * nz; if (dn > -1e-7) continue;
          const d = ((t[o] - ox) * nx + (t[o + 1] - oy) * ny + (t[o + 2] - oz) * nz) / dn;
          if (d < 0 || d > best) continue;
          if (!inside(t, o, ox + dx * d, oy + dy * d, oz + dz * d)) continue;
          best = d; hit = i; if (any) return RAY.set(hit, best, t);
        }
      }
      const next = Math.min(tx, tz);
      if (next > best) break;
      if (tx < tz) { cx += sx; tx += ix; } else { cz += sz; tz += iz; }
    }
    return hit < 0 ? null : RAY.set(hit, best, t);
  }

  // Same rules as Unity's SphereCast: one-sided, and anything already touched at the start is ignored.
  sphereCast(o, r, move, len) {
    const L = move.length(); if (L < 1e-7) return null;
    const dx = move.x / L, dy = move.y / L, dz = move.z / L, t = this.t;
    let best = len, id = -1, px = 0, py = 0, pz = 0;
    const ex = o.x + dx * len, ez = o.z + dz * len, ylo = Math.min(o.y, o.y + dy * len) - r, yhi = Math.max(o.y, o.y + dy * len) + r;
    this.near(Math.min(o.x, ex) - r, Math.max(o.x, ex) + r, Math.min(o.z, ez) - r, Math.max(o.z, ez) + r, (k, i) => {
      if (Math.min(t[k + 1], t[k + 4], t[k + 7]) > yhi || Math.max(t[k + 1], t[k + 4], t[k + 7]) < ylo) return;
      const nx = t[k + 9], ny = t[k + 10], nz = t[k + 11], dn = dx * nx + dy * ny + dz * nz;
      if (dn >= -1e-7) return;
      const h = (o.x - t[k]) * nx + (o.y - t[k + 1]) * ny + (o.z - t[k + 2]) * nz;
      if (h < 0 || h + dn * len > r) return;
      closest(t, k, o.x, o.y, o.z); if (CP.d2 < r * r) return;
      const d = Math.max(0, (h - r) / -dn), cx = o.x + dx * d - nx * r, cy = o.y + dy * d - ny * r, cz = o.z + dz * d - nz * r;
      if (h >= r && inside(t, k, cx, cy, cz)) { if (d < best) { best = d; id = i; px = cx; py = cy; pz = cz; } return; }
      for (let e = 0; e < 3; e++) {
        const a = k + e * 3, b = k + ((e + 1) % 3) * 3;
        const ax = t[a], ay = t[a + 1], az = t[a + 2], ux = t[b] - ax, uy = t[b + 1] - ay, uz = t[b + 2] - az;
        const mx = o.x - ax, my = o.y - ay, mz = o.z - az, uu = ux * ux + uy * uy + uz * uz;
        const du = dx * ux + dy * uy + dz * uz, mu = mx * ux + my * uy + mz * uz, md = mx * dx + my * dy + mz * dz, mm = mx * mx + my * my + mz * mz;
        const A = uu - du * du, B = uu * md - du * mu, C = uu * (mm - r * r) - mu * mu;
        if (A > 1e-9) { const q = B * B - A * C; if (q >= 0) { const s = (-B - Math.sqrt(q)) / A, w = (mu + s * du) / uu; if (s >= 0 && s < best && w >= 0 && w <= 1) { best = s; id = i; px = ax + ux * w; py = ay + uy * w; pz = az + uz * w; } } }
        const q = md * md - (mm - r * r); if (q >= 0) { const s = -md - Math.sqrt(q); if (s >= 0 && s < best) { best = s; id = i; px = ax; py = ay; pz = az; } }
      }
    });
    if (id < 0) return null;
    const p = new V(px, py, pz), n = new V(o.x + dx * best, o.y + dy * best, o.z + dz * best).sub(p).normalize();
    return { point: p, normal: n, distance: best, surf: this.surf[id] };
  }

  // Push a sphere out of whatever it overlaps. Calls back with each contact normal.
  push(c, r, onHit) {
    const t = this.t;
    for (let it = 0; it < 3; it++) {
      let bd = 0, bx = 0, by = 0, bz = 0, bi = -1;
      this.near(c.x - r, c.x + r, c.z - r, c.z + r, (k, i) => {
        const h = (c.x - t[k]) * t[k + 9] + (c.y - t[k + 1]) * t[k + 10] + (c.z - t[k + 2]) * t[k + 11];
        if (h < -r * .8 || h > r) return;
        closest(t, k, c.x, c.y, c.z); if (CP.d2 >= r * r) return;
        const d = Math.sqrt(CP.d2), depth = h < 0 ? r + d : r - d;
        if (h < 0 && d > -h + .02) return;
        if (depth > bd) {
          bd = depth; bi = i;
          if (h > 1e-4 && d > 1e-5) { bx = (c.x - CP.x) / d; by = (c.y - CP.y) / d; bz = (c.z - CP.z) / d; } else { bx = t[k + 9]; by = t[k + 10]; bz = t[k + 11]; }
        }
      });
      if (bi < 0) return;
      c.x += bx * bd; c.y += by * bd; c.z += bz * bd;
      onHit && onHit(bx, by, bz, this.surf[bi]);
    }
  }
  touches(x, y, z, r) {
    let hit = false; const t = this.t;
    this.near(x - r, x + r, z - r, z + r, k => { if (hit) return; closest(t, k, x, y, z); if (CP.d2 < r * r) hit = true; });
    return hit;
  }
}

const RAY = { d: 0, id: 0, nx: 0, ny: 0, nz: 0, set(i, d, t) { this.id = i; this.d = d; this.nx = t[i * 12 + 9]; this.ny = t[i * 12 + 10]; this.nz = t[i * 12 + 11]; return this; } };
const CP = { x: 0, y: 0, z: 0, d2: 0 };

function inside(t, o, x, y, z) {
  const nx = t[o + 9], ny = t[o + 10], nz = t[o + 11];
  for (let e = 0; e < 3; e++) {
    const a = o + e * 3, b = o + ((e + 1) % 3) * 3;
    const ux = t[b] - t[a], uy = t[b + 1] - t[a + 1], uz = t[b + 2] - t[a + 2], wx = x - t[a], wy = y - t[a + 1], wz = z - t[a + 2];
    if ((uy * wz - uz * wy) * nx + (uz * wx - ux * wz) * ny + (ux * wy - uy * wx) * nz < -1e-6) return false;
  }
  return true;
}
function closest(t, o, x, y, z) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2], h = (x - ax) * t[o + 9] + (y - ay) * t[o + 10] + (z - az) * t[o + 11];
  const px = x - h * t[o + 9], py = y - h * t[o + 10], pz = z - h * t[o + 11];
  if (inside(t, o, px, py, pz)) { CP.x = px; CP.y = py; CP.z = pz; CP.d2 = h * h; return; }
  CP.d2 = Infinity;
  for (let e = 0; e < 3; e++) {
    const a = o + e * 3, b = o + ((e + 1) % 3) * 3;
    const ux = t[b] - t[a], uy = t[b + 1] - t[a + 1], uz = t[b + 2] - t[a + 2];
    const w = Math.max(0, Math.min(1, ((x - t[a]) * ux + (y - t[a + 1]) * uy + (z - t[a + 2]) * uz) / (ux * ux + uy * uy + uz * uz)));
    const qx = t[a] + ux * w, qy = t[a + 1] + uy * w, qz = t[a + 2] + uz * w, d = (x - qx) ** 2 + (y - qy) ** 2 + (z - qz) ** 2;
    if (d < CP.d2) { CP.x = qx; CP.y = qy; CP.z = qz; CP.d2 = d; }
  }
}

/* ------------------------------------------------------------------
   Gorilla Locomotion. A line-for-line port of Player.cs, with the numbers
   saved in "Gorilla Rig.prefab".
------------------------------------------------------------------- */
const MAX_ARM = 1.5, UNSTICK = 1, VEL_LIMIT = .4, MAX_JUMP = 6.5, JUMP_MULT = 1.1, HAND_R = .05, SLIDE = .03, PREC = .995, SPAN = 8 / 72;
export const HEAD_R = .15, G = 9.8;
export const TALL = [[0, HEAD_R], [-.35, .19], [-.86, .19]];        // the monster's body, when a player is in it
const HANG = [[.0, HEAD_R], [-.14, .15], [-.34, .15]];   // head, then the body capsule under it

export class Gorilla {
  constructor(world) {
    this.w = world; this.pos = new V(); this.vel = new V();       // pos is the rig (play-space) origin
    this.headLocal = new V(0, 1, 0); this.handLocal = [new V(), new V()];
    this.last = [new V(), new V()]; this.lastHead = new V(); this.lastPos = new V();
    this.was = [false, false]; this.hit = [null, null]; this.hist = []; this.avg = new V();
    this.hang = HANG; this.arm = MAX_ARM; this.mult = JUMP_MULT; this.max = MAX_JUMP;      // the mods can turn these up
    this.g = G; this.grounded = false; this.contacts = []; this.onTouch = () => {};
  }
  head(o = new V()) { return o.copy(this.pos).add(this.headLocal); }
  hand(i) {
    const h = this.head(), p = this.pos.clone().add(this.handLocal[i]), d = p.clone().sub(h);
    return d.length() < this.arm ? p : h.add(d.setLength(this.arm));
  }
  teleport(p) {
    this.pos.copy(p).sub(this.headLocal); this.vel.set(0, 0, 0); this.lastPos.copy(this.pos); this.head(this.lastHead);
    for (const i of [0, 1]) { this.last[i].copy(this.hand(i)); this.was[i] = false; }
    this.rest();
  }
  // how fast you are going is how far you went over how long it took, across the last ninth of a second. counting frames instead made every late or short frame throw you
  rest() { this.hist = [{ d: new V(), t: SPAN }]; this.avg.set(0, 0, 0); }
  // pick up again from here, hands and all, after something else has been moving you
  loose() { this.lastPos.copy(this.pos); this.head(this.lastHead); for (const i of [0, 1]) { this.last[i].copy(this.hand(i)); this.was[i] = false; this.hit[i] = null; } this.rest(); }
  turn(rad) {
    const h = this.head(), y = new V(0, 1, 0);
    this.pos.sub(h).applyAxisAngle(y, rad).add(h); this.avg.applyAxisAngle(y, rad); this.hist.forEach(q => q.d.applyAxisAngle(y, rad)); this.vel.applyAxisAngle(y, rad);
    this.lastPos.copy(this.pos);
  }

  update(dt, real = dt) {
    const col = [false, false], first = [new V(), new V()], before = [this.vel.length(), 0], speed = [0, 0], surf = [null, null];
    const drop = new V(0, -2 * this.g * dt * dt, 0);
    for (const i of [0, 1]) {
      const cur = this.hand(i), move = cur.clone().sub(this.last[i]).add(drop), hit = this.iter(this.last[i], HAND_R, move, PREC, true);
      if (hit) {
        first[i].copy(this.was[i] ? this.last[i] : hit.end).sub(cur);
        speed[i] = move.length() / dt; surf[i] = hit;
        this.vel.set(0, 0, 0); col[i] = true;
      }
    }
    const both = (col[0] || this.was[0]) && (col[1] || this.was[1]);
    const mv = first[0].clone().add(first[1]); if (both) mv.multiplyScalar(.5);

    const h = this.head(), hm = h.clone().add(mv).sub(this.lastHead), hh = this.iter(this.lastHead, HEAD_R, hm, PREC, false);
    if (hh) {
      mv.copy(hh.end).sub(this.lastHead);
      const d = h.clone().sub(this.lastHead).add(mv), L = d.length();
      if (L > 1e-7 && this.w.ray(this.lastHead.x, this.lastHead.y, this.lastHead.z, d.x / L, d.y / L, d.z / L, L + HEAD_R * PREC * .999)) mv.copy(this.lastHead).sub(h);
    }
    this.pos.add(mv); this.head(this.lastHead);

    for (const i of [0, 1]) {
      const cur = this.hand(i), hit = this.iter(this.last[i], HAND_R, cur.clone().sub(this.last[i]), PREC, !((col[0] || this.was[0]) && (col[1] || this.was[1])));
      if (hit) { this.last[i].copy(hit.end); col[i] = true; surf[i] ||= hit; } else this.last[i].copy(cur);
    }

    // store velocities
    this.hist.push({ d: this.pos.clone().sub(this.lastPos), t: real }); this.lastPos.copy(this.pos); let T = 0; this.avg.set(0, 0, 0); for (const q of this.hist) T += q.t; while (this.hist.length > 3 && T - this.hist[0].t >= SPAN) T -= this.hist.shift().t; for (const q of this.hist) this.avg.add(q.d); this.avg.divideScalar(Math.max(T, .02));
    if (col[0] || col[1]) {
      const m = this.avg.length();
      if (m > VEL_LIMIT) this.vel.copy(this.avg).multiplyScalar(m * this.mult > this.max ? this.max / m : this.mult);
    }
    for (const i of [0, 1]) {
      if (!col[i]) continue;
      const cur = this.hand(i); if (cur.distanceTo(this.last[i]) <= UNSTICK) continue;
      const hd = this.head(), d = cur.clone().sub(hd);
      if (!this.w.sphereCast(hd, HAND_R * PREC, d, d.length() - HAND_R)) { this.last[i].copy(cur); col[i] = false; }
    }
    for (const i of [0, 1]) {
      if (col[i] && !this.was[i] && surf[i]) this.onTouch(i, surf[i].surf, Math.max(speed[i], before[0]), surf[i].normal);
      if (surf[i]) this.hit[i] = surf[i].normal; else if (!col[i]) this.hit[i] = null;
      this.was[i] = col[i];
    }
    this.fall(dt, col[0] || col[1] ? .6 : .95); if (this.grounded && !col[0] && !col[1] && Math.hypot(this.vel.x, this.vel.z) < .12) this.vel.x = this.vel.z = 0;
    this.head(this.lastHead);      // lastPos stays where the hands left it, as in Player.cs: speed kept in the air has to count toward the next push
  }

  // The rigidbody part: gravity, and the head and body colliders.
  fall(dt, friction) {
    this.vel.y -= this.g * dt; const sp = this.vel.length(), n = Math.min(8, Math.max(1, Math.ceil(sp * dt / .08)));
    this.grounded = false; this.contacts.length = 0;
    for (let s = 0; s < n; s++) {
      this.pos.addScaledVector(this.vel, dt / n);
      for (const [y, r] of this.hang) {
        const c = this.head(); c.y += y; const b = c.clone();
        this.w.push(c, r, (x, yy, z, surf) => {
          const d = this.vel.x * x + this.vel.y * yy + this.vel.z * z;
          if (d < 0) { this.vel.x -= x * d; this.vel.y -= yy * d; this.vel.z -= z * d; }
          if (yy > .55) this.grounded = surf || true; else this.contacts.push({ x, y: yy, z, surf });
        });
        this.pos.add(c.sub(b));
      }
    }
    if (this.grounded && friction) { const f = Math.hypot(this.vel.x, this.vel.z); if (f > 0) { const k = Math.max(0, f - friction * G * dt) / f; this.vel.x *= k; this.vel.z *= k; } }
    if (this.pos.y + this.headLocal.y < -20) this.lost = true;
  }

  iter(start, r, move, p, single) {
    const a = this.cast(start, r * p, move, p);
    if (a) {
      const firstPos = a.end, n = a.normal, slip = single ? .001 : SLIDE;
      const proj = start.clone().add(move).sub(firstPos); proj.addScaledVector(n, -proj.dot(n)).multiplyScalar(slip);
      const b = this.cast(firstPos, r, proj, p * p); if (b) return b.surf ||= a.surf, b;
      const from = proj.clone().add(firstPos), c = this.cast(from, r, start.clone().add(move).sub(from), p * p * p);
      if (c) return c;
      return { end: firstPos, normal: n, surf: a.surf };
    }
    const L = move.length(); if (L < 1e-9) return null;
    const c = this.cast(start, r * p * .66, move.clone().setLength(L + r * p * .34), p * .66);
    return c ? { end: start.clone(), normal: c.normal, surf: c.surf } : null;
  }
  cast(start, r, move, p) {
    const L = move.length(); if (L < 1e-9) return null;
    const w = this.w, h = w.sphereCast(start, r * p, move, L + r * (1 - p));
    const line = (d, len) => { const l = d.length(); if (l < 1e-9) return null; const q = w.ray(start.x, start.y, start.z, d.x / l, d.y / l, d.z / l, len); return q && { end: start.clone(), normal: new V(q.nx, q.ny, q.nz), surf: w.surf[q.id] }; };
    if (h) {
      const end = h.point.clone().addScaledVector(h.normal, r), d = end.clone().sub(start), l = d.length();
      const inner = w.sphereCast(start, r * p * p, d, l + r * (1 - p * p));
      if (inner) return { end: start.clone().add(l > 1e-9 ? d.setLength(Math.max(0, h.distance - r * (1 - p * p))) : d), normal: inner.normal, surf: inner.surf };
      return line(d, l + r * p * p * .999) || { end, normal: h.normal, surf: h.surf };
    }
    return line(move, L + r * p * .999);
  }
}
