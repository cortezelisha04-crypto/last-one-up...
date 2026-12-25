// The thing in the woods. It makes no sound, ever.
import * as T from 'three';
import { frame, setWorld, Limb } from './rig.js';
import { STUMP } from './map.js';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const H = 48, N = 96;
export class Nav {                                    // one-metre grid of places it can stand
  constructor(w, ox = 0, oz = 0, lim = 39) {
    this.ox = ox; this.oz = oz; this.h = new Float32Array(N * N); this.ok = new Uint8Array(N * N); this.w = w;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i - H + .5 + ox, z = j - H + .5 + oz, k = j * N + i, g = this.ground(x, z); this.h[k] = g;
      this.ok[k] = g > (ox ? -12 : -6) && Math.max(Math.abs(x - ox), Math.abs(z - oz)) < lim && (ox || oz || Math.hypot(x - STUMP.x, z - STUMP.z) > 4.2) && !w.touches(x, g + .62, z, .3) && !w.touches(x, g + 1.05, z, .28) ? 1 : 0; }
  }
  ground(x, z) { const w = this.w, a = w.ray(x, 14, z, 0, -1, 0, 30); let y = this.ox ? -19 : -9, from = 14, last = 99; // lowest surface with headroom
    if (!a) return y; for (let i = 0; i < 12; i++) { const q = w.ray(x, from, z, 0, -1, 0, 40); if (!q) break; const s = from - q.d; if (last - s >= 1.2 && !w.ray(x, s + .05, z, 0, 1, 0, 1.2) && (last > 90 || w.ray(x, s + .05, z, 0, 1, 0, last - s))) y = s;   // the last test keeps it out of the inside of boulders
      last = s; from = s - .02; } return y; }
  cell(x, z) { return clamp(Math.floor(z - this.oz + H), 0, N - 1) * N + clamp(Math.floor(x - this.ox + H), 0, N - 1); }
  at(k) { return v(k % N - H + .5 + this.ox, this.h[k], Math.floor(k / N) - H + .5 + this.oz); }
  near(x, z, r = 6) { let b = -1, bd = 1e9; const c = this.cell(x, z), ci = c % N, cj = Math.floor(c / N); for (let j = Math.max(0, cj - r); j <= Math.min(N - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(N - 1, ci + r); i++) if (this.ok[j * N + i]) { const d = (i - H + .5 + this.ox - x) ** 2 + (j - H + .5 + this.oz - z) ** 2; if (d < bd) { bd = d; b = j * N + i; } } return b; }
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
// how much hair each of them has, and where
export const COAT = {
  coco: { id: 'coco', kit: true, n: 6, len: .042, dense: 118, tint: '1.', mask: '(t.r-t.g>.3&&t.g<.25?0.:mix(1.,.2,smoothstep(.34,.52,(t.r+t.g)*.5)))' },
  brute: { id: 'brute', n: 6, len: .052, dense: 120, tint: 'vec3(.46,.40,.36)', mask: 'clamp(smoothstep(.0,.65,-vBn.z+vBn.y*.5+.1)*1.3*smoothstep(.3,.5,vn(vB*4.+3.)),0.,1.)*step(t.r-t.g*1.6,.1)' } };
const FIST = .92;
export class Monster {
  constructor(gltf, B, nav) {
    this.B = B; this.S = gltf.scene.userData.size || SCALE; this.w = B.solid; this.nav = nav || new Nav(B.solid); this.root = new T.Group(); this.root.add(gltf.scene); this.root.scale.setScalar(this.S); this.b = {};
    gltf.scene.traverse(o => { this.b[o.name] = o; if (o.isMesh) { o.frustumCulled = false; if (o.material.name === 'eyes') { this.eyes = o.material = new T.MeshBasicMaterial({ color: 0xdfe6dc, fog: false }); } else if (o.material.name === 'kit') this.kit = o.material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); else { this.hide = o.material = new T.MeshLambertMaterial(o.material.map ? { map: o.material.map, side: T.DoubleSide } : { vertexColors: true });      // skin with grain in it, square like everything else here, and a wet shine off the lamps
        this.vein ||= { value: 1 }; this.gore ||= { value: 0 }; this.aura ||= { value: new T.Vector4(0, 0, 0, 0) }; const grain = s => { s.uniforms.aura = this.aura; s.uniforms.gore = this.gore ||= { value: 0 }; s.uniforms.vein = this.vein ||= { value: 1 }; s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB=position;'); s.fragmentShader = 'uniform vec4 aura;uniform float vein,gore;varying vec3 vB;\nfloat gr(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gr(i),gr(i+vec3(1,0,0)),f.x),mix(gr(i+vec3(0,1,0)),gr(i+vec3(1,1,0)),f.x),f.y),mix(mix(gr(i+vec3(0,0,1)),gr(i+vec3(1,0,1)),f.x),mix(gr(i+vec3(0,1,1)),gr(i+vec3(1,1,1)),f.x),f.y),f.z);}\nfloat hS=0.;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if(vViewPosition.z<12.){ float d=1.-smoothstep(4.,12.,vViewPosition.z); float a=vn(vB*vec3(34.,20.,34.)),b=vn(vB*95.+a*2.),c=vn(vB*210.); hS=a*.5+b*.34+c*.16; float v=1.-smoothstep(.0,.1,abs(vn(vB*17.+3.)-.5)); diffuseColor.rgb*=mix(1.,mix(.86+.28*hS,(.5+.95*hS)*(1.-.3*v),vein),d);  hS*=d; if(gore>0.){ float m=vn(vB*vec3(7.,8.,7.)+11.)*.62+vn(vB*24.)*.38,w=gore*(.38+.62*smoothstep(-.06,.22,vB.z)),q=smoothstep(0.,.09,m-(1.-w*.74)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.115,.0065,.005)*(.5+.9*a),q*.94); hS+=q*.5; } }').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); float hx=dFdx(hS),hy=dFdy(hS); vec3 r1=cross(py,normal),r2=cross(normal,px); float dt=dot(px,r1); normal=normalize(abs(dt)*normal-sign(dt)*(hx*r1+hy*r2)*.0011); }').replace('#include <opaque_fragment>', ' { vec3 vd=normalize(vViewPosition),nn=normalize(normal),vn2=normalize(vNormal)*(gl_FrontFacing?1.:-1.); float nv=max(0.,dot(nn,vd)),rim=1.-max(0.,dot(vn2,vd)),f=pow(1.-nv,3.); outgoingLight+=diffuse*(.05*f)*(.5+hS); vec3 hv=normalize(vd+normalize(vec3(.25,.9,.35))); outgoingLight+=diffuse*pow(max(0.,dot(nn,hv)),22.)*.09*(.35+hS); outgoingLight+=aura.rgb*aura.a*(pow(rim,4.6)*.5); }\n#include <opaque_fragment>'); }; if (o.material.map) { o.material.map.magFilter = T.LinearFilter; o.material.map.anisotropy = 4; } this.hide.onBeforeCompile = grain; this.grain = grain; const own = !!o.material.map; this.hide.customProgramCacheKey = () => own ? 'hide2' : 'hide'; } } });
    if (this.kit) { this.kit.onBeforeCompile = this.grain; this.kit.customProgramCacheKey = () => 'kit'; }
    this.root.updateMatrixWorld(true); const b = this.b;
    const L = (s, x) => { if (!this.hide.map) return new Limb(b['arm' + s], b['fore' + s], b['hand' + s], v(x * .86, -.51, 0), v(0, 0, -1), v(-x * .51, -.86, 0)); const p = k => b[k + s].getWorldPosition(v(0, 0, 0)), d = p('hand').sub(p('fore')).normalize(); return new Limb(b['arm' + s], b['fore' + s], b['hand' + s], d, v(0, 0, -1), v(d.y, -d.x, 0).multiplyScalar(x), true); }, G = (s, x) => new Limb(b['thigh' + s], b['shin' + s], b['foot' + s], v(0, -1, 0), v(0, 0, 1));
    this.fing = ['L', 'R'].map(S => [0, 1, 2, 3, 4].filter(i => b['f' + i + 'a' + S]).map(i => { const p = b['f' + i + 'a' + S], q = b['f' + i + 'b' + S]; return { p, q, ax: new V(...p.userData.axis), th: !!p.userData.thumb, c: .2, i }; }));
    this.limbs = [{ k: L('L', 1), s: 1, arm: true }, { k: G('R', -1), s: -1 }, { k: L('R', -1), s: -1, arm: true }, { k: G('L', 1), s: 1 }];
    this.pos = v(0, 0, 0); this.f = v(0, 0, 1); this.u = v(0, 1, 0); this.crawl = 0; this.speed = 0; this.vel = v(0, 0, 0); this.jaw = .06; this.t = 0; this.headQ = new Q(); this.tint = new T.Color(.2, .2, .2); this.reset();
  }
  // real fur: the same skin again and again, each a little further out and with less left of it
  fur(o) {
    const src = []; this.root.traverse(m => { if (m.isSkinnedMesh && (m.material === this.hide || o.kit && m.material === this.kit)) src.push(m); }); const E = [new T.Vector4(0, -9, 0, 0), new T.Vector4(0, -9, 0, 0)]; this.root.traverse(m => { if (!m.isMesh || m.material !== this.eyes) return; const P = m.geometry.attributes.position, c = [new T.Box3(), new T.Box3()], q = v(0, 0, 0); for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i); c[q.x > 0 ? 0 : 1].expandByPoint(q); } c.forEach((b, i) => { if (b.isEmpty()) return; const g = b.getCenter(v(0, 0, 0)), z = b.getSize(v(0, 0, 0)); E[i].set(g.x, g.y, g.z, Math.max(z.x, z.y) * .5); }); }); this.coat_ = []; const G = this.gore ||= { value: 0 };
    for (const base of o.kit && this.kit ? [this.hide, this.kit] : [this.hide]) for (let i = 1; i <= o.n; i++) { const k = i / o.n, mat = new T.MeshLambertMaterial(base.map ? { map: base.map } : { vertexColors: true }); mat.color = base.color; mat.onBeforeCompile = s => { Object.assign(s.uniforms, { gore: G, eY: { value: E }, kF: { value: k }, lF: { value: o.len } }); s.vertexShader = 'uniform float kF,lF;varying vec3 vB,vBn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB=position;vBn=normal; transformed+=normal*lF*kF+vec3(0.,-1.,0.)*lF*kF*kF*.45;'); s.fragmentShader = `uniform float kF,gore;uniform vec4 eY[2];varying vec3 vB,vBn;
float h1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 t=diffuseColor.rgb/max(diffuse,vec3(.001)); float len=${o.mask}; for(int i=0;i<2;i++){ vec3 e=vB-eY[i].xyz; len*=smoothstep(1.02,1.5,length(e.xy)/max(eY[i].w,.001)+step(e.z,-eY[i].w*2.2)*9.); } vec3 g=vB*${o.dense.toFixed(1)}+vec3(0.,kF*.9,0.),c=floor(g),f=fract(g)-.5; float r=h1(c),tuft=vn(vB*21.); len*=.55+.6*tuft; if(kF>len*(.35+.65*r)) discard; vec3 q=f-(vec3(h1(c+7.),h1(c+3.),h1(c+11.))-.5)*.5; if(length(q)>.62*(1.-kF*.55)) discard;
 diffuseColor.rgb*=${o.tint}*mix(.5,1.32,kF)*(.72+.5*h1(c+19.)); if(gore>0.){ float m=vn(vB*vec3(7.,8.,7.)+11.)*.62+vn(vB*24.)*.38,w=gore*(.38+.62*smoothstep(-.06,.22,vB.z)),z=smoothstep(0.,.09,m-(1.-w*.74)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*vec3(.13,.008,.006),z*.92); } }`); }; mat.customProgramCacheKey = () => 'fur' + o.id + !!base.map;
      for (const m of src) { if (m.material !== base) continue; const c = new T.SkinnedMesh(m.geometry, mat); c.bind(m.skeleton, m.bindMatrix); c.frustumCulled = false; c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); m.parent.add(c); this.coat_.push([c, i]); } } this.coatN = o.n; }
  // only as much of it as you could make out from there
  groom(eye) { if (!this.coat_) return; const d = this.root.visible ? this.pos.distanceTo(eye) : 99, q = Monster.q ?? 1, n = d < (q > .7 ? 2.6 : 0) ? this.coatN : d < (q > .3 ? 3.4 : 2) ? Math.ceil(this.coatN * .5) : d < 6 ? 2 : 0; if (n === this.gN) return; this.gN = n; for (const [c, i] of this.coat_) c.visible = n === this.coatN ? true : n ? i % Math.round(this.coatN / n) === 0 && i / Math.round(this.coatN / n) <= n : false; }
  reset() { this.fuses = 0; this.met = false; this.nerve = 0; this.sleep(rnd(16, 24)); }
  sleep(s) { this.state = 'away'; this.wait = s; this.root.visible = false; this.seen = 0; this.path = null; }
  place(p, face) { this.pos.copy(p); if (face) this.f.copy(face).setY(0).normalize(); this.u.set(0, 1, 0); this.limbs.forEach(l => { l.p = null; l.sw = 0; }); this.root.visible = true; this.pose(1e-3); }
  go(s, w = 0) { this.state = s; this.wait = w; this.path = null; this.replan = 0; if (s === 'chase') this.lost = Math.min(this.lost || 0, 1); }
  headPos() { return this.b.head.getWorldPosition(v(0, 0, 0)); }
  los(a, b, leaves) { const d = b.clone().sub(a), L = d.length(); d.divideScalar(L); return !(leaves ? this.B.shade : this.w).ray(a.x, a.y, a.z, d.x, d.y, d.z, L - .1, true); }

  // you = { head, noise, look, safe }
  think(dt, you) {
    const p = this.pos, d = you.head.clone().sub(p), flat = Math.hypot(d.x, d.z), eye = this.root.visible ? this.headPos() : p.clone().setY(p.y + 1.5), gap = eye.distanceTo(you.head);
    { const o = this.wasAt; this.hv ||= v(0, 0, 0); if (o && this.wasId === you.id && dt > .001) { const q = you.head.clone().sub(o).divideScalar(dt); if (q.lengthSq() < 200) this.hv.lerp(q, Math.min(1, dt * 4)); else this.hv.set(0, 0, 0); } this.wasAt = you.head.clone(); this.wasId = you.id; }
    const watched = gap < 45 && you.look.dot(eye.clone().sub(you.head).normalize()) > .6 && this.los(you.head, eye, true);
    const ahead = this.f.x * d.x + this.f.z * d.z > flat * -.15 || gap < 3.5, sees = !you.safe && ahead && gap < 26 && this.los(eye, you.head, true);
    this.seen = clamp(this.seen + (sees ? dt * (gap < 9 ? 3.5 : 1.3 * (1.3 - gap / 30)) : -dt * .25) + (you.safe ? 0 : you.noise * (gap < 15 ? .16 : gap < 24 ? .05 : 0)), 0, 1.6);
    if (sees) { this.lastSeen = you.head.clone(); this.lost = 0; } else this.lost = (this.lost || 0) + dt;
    if (this.rage && !you.safe) { this.seen = 1.6; this.lost = 0; this.lastSeen = you.head.clone(); this.met = true; if (this.state === 'away') this.wait = Math.min(this.wait, .4); if (['roam', 'search', 'stare', 'slip'].includes(this.state)) this.go('chase'); }
    this.wait -= dt; this.speed = 0; this.gaze = null; let want = 1; this.cool = (this.cool ?? 4) - dt; this.charge = Math.max(0, (this.charge || 0) - dt);
    // busy with a door
    if (this.state === 'door') { const o = this.doors?.guide(this); if (!o) { this.door = null; this.reach = null; this.jawTo = undefined; this.go(this.lastSeen ? 'chase' : 'roam'); this.lost = 0; if (this.lastSeen) this.seen = Math.max(this.seen, 1.2); return; } p.x += (o.pos.x - p.x) * Math.min(1, dt * 14); p.z += (o.pos.z - p.z) * Math.min(1, dt * 14); this.face(o.f, dt * 12); this.crawl += (o.crawl - this.crawl) * Math.min(1, dt * 9); this.gaze = o.gaze; this.cool = Math.max(this.cool, 1); return; }
    // the driller goes under and comes up somewhere closer
    if (this.state === 'dig') { const t = 1.7 - this.wait, to = this.digTo; if (t < .75) p.y -= dt * 3.2; else if (t < .85) { p.copy(to); p.y -= 2.4; this.face(you.head.clone().sub(p), 9); } else p.y = Math.min(to.y, p.y + dt * 3.2); this.limbs.forEach(l => { l.p = null; }); if (this.wait < 0) { p.y = to.y; this.go('chase'); } this.crawl += (.2 - this.crawl) * Math.min(1, dt * 5); return; }
    if (this.state === 'chase' && !you.safe && this.cool < 0) {
      if (this.big && sees && gap > 3.5 && gap < 15) { this.charge = 1.5; this.cool = 7; }                                              // the brute puts its head down and runs
      else if (this.slow && gap > 7) { const a = Math.atan2(-you.look.x, -you.look.z) + rnd(-1, 1), k = this.nav.near(you.head.x + Math.sin(a) * 4.5, you.head.z + Math.cos(a) * 4.5, 3); this.cool = 5; if (k >= 0) { const q = this.nav.at(k); if (q.distanceTo(you.head) > 3 && Math.abs(q.y - you.head.y) < 3) { this.digTo = q; this.cool = 13; this.go('dig', 1.7); return; } } }
      else if (this.gallop && sees && gap > 3 && gap < 7.5 && Math.abs(d.y) < 3) { this.cool = 3.5; this.leap(you.head); return; } }           // coco jumps at you

    // bong takes to the wall whenever there is one going his way: he is a good deal quicker up there
    if (this.gallop && this.state === 'chase' && !you.safe && (this.wallT = (this.wallT ?? 1) - dt) < 0) { this.wallT = .25; const up = you.head.y - p.y > 2.1, way = this.path?.[0] ? this.path[0].clone().sub(p).setY(0).normalize() : d.clone().setY(0).normalize(); if (up ? flat < 4.5 : gap > 3.4) { const w = this.wallBy(p, up ? 2.2 : 1.9, up ? null : way); if (w) { this.wn = w.n; this.wside = way; this.go('wall', up ? 7 : 4.5); this.wallUp = up; } } }
    if (this.state === 'wall') { this.onWall(dt, you, d, flat, gap, eye); this.crawl += (1 - this.crawl) * Math.min(1, dt * 7); return; }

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
      // it runs to where you are going to be. the crawler never comes straight at you
      const aim = you.head.clone(); if (gap > 2.4) aim.addScaledVector(this.hv.clone().setY(0), Math.min(.75, gap * .07)); if (this.swift && gap > 5.5) aim.add(v(-d.z, 0, d.x).normalize().multiplyScalar(Math.sin(this.t * 1.55) * Math.min(3, gap * .22)));
      // a lamp full in the face: the crawler and coco slow right down, the big ones only get angrier
      if (you.lit && watched && gap < 13) { if (this.big || this.slow) this.cool = Math.min(this.cool, 1.2); else if ((this.bored ?? 0) < 3.5) { this.daze = .25; this.bored = (this.bored ?? 0) + dt; } } else this.bored = Math.max(0, (this.bored ?? 0) - dt * .6); this.daze = Math.max(0, (this.daze || 0) - dt);
      const target = this.lost > .8 ? this.lastSeen : this.nav.ok[this.nav.cell(aim.x, aim.z)] ? aim : you.head, up = target.y - this.nav.h[this.nav.cell(target.x, target.z)];
      if (up > 1.9) {                                               // you went up. so does it.
        let best = null, bd = 6.5; for (const c of this.B.climbs) { const q = Math.hypot(c.x - target.x, c.z - target.z); if (q < bd) { bd = q; best = c; } }
        if (best) { const n = best.nx === undefined ? v(p.x - best.x, 0, p.z - best.z).normalize() : v(best.nx, 0, best.nz), at = v(best.x, 0, best.z).addScaledVector(n, (best.r || .1) + .18), q = Math.hypot(at.x - p.x, at.z - p.z); if (q < 1.7) { this.anchor = { at, n }; this.go('climb', 9); } else this.walk(dt, at, 4.6 + this.fuses * .12); }
        else if (flat < 3) { want = 0; this.face(d, dt * 3); } else this.walk(dt, target, 4.4);
      } else if (flat < 7 && Math.abs(d.y) < 2 && this.nav.clear(p, target)) this.step(dt, d, 5 + this.fuses * .15); else this.walk(dt, target, 4.8 + this.fuses * .15);
    } else if (this.state === 'climb') {
      this.gaze = you.head; const { at, n } = this.anchor; this.f.lerp(v(0, 1, 0), dt * 7).normalize(); this.u.lerp(n, dt * 7).normalize(); p.x += (at.x - p.x) * Math.min(1, dt * 7); p.z += (at.z - p.z) * Math.min(1, dt * 7);
      const dy = you.head.y - .9 - p.y; if (dy > .1) { const up_ = this.swift ? 4.6 : 2.1; this.speed = up_; p.y += Math.min(dy, up_ * dt); }
      if (gap < (this.swift ? 5.6 : 4.2) && Math.abs(you.head.y - eye.y) < (this.swift ? 2 : 1.4) && this.los(eye, you.head)) this.leap(you.head); else if (this.wait < 0 || you.safe || dy < -2.5 || flat > 11) this.leap(p.clone().addScaledVector(n, 1.2));
    } else if (this.state === 'air') {
      this.gaze = you.head; this.vel.y -= 11 * dt; this.f.lerp(v(this.vel.x, 0, this.vel.z).setLength(1), dt * 6).normalize(); this.u.lerp(v(0, 1, 0), dt * 6).normalize();
      const step = this.vel.clone().multiplyScalar(dt), L = step.length(), hit = L > 1e-6 && this.w.ray(p.x, p.y + .3, p.z, step.x / L, step.y / L, step.z / L, L + .3);
      if (hit && hit.ny < .5) { this.vel.x = this.vel.z = 0; } else p.add(step);
      const g = this.w.ray(p.x, p.y + .6, p.z, 0, -1, 0, .65); if (g && this.vel.y < 0) { p.y += .6 - g.d; this.go(p.y - this.nav.h[this.nav.cell(p.x, p.z)] > 1.5 ? 'perch' : 'chase', 4); } if (p.y < (this.nav.ox ? -19 : -9)) this.sleep(5);
    } else if (this.state === 'perch') {                            // up on a branch or platform with you
      this.gaze = you.head; const dir = d.clone().setY(0).normalize(), nx = p.x + dir.x * 3 * dt + dir.x * .3, nz = p.z + dir.z * 3 * dt + dir.z * .3, g = this.w.ray(nx, p.y + .8, nz, 0, -1, 0, 1.6);
      this.face(d, dt * 6); if (g && !you.safe && this.wait > 0 && !this.w.ray(p.x, p.y + .5, p.z, dir.x, 0, dir.z, .5)) { this.speed = 3; p.addScaledVector(dir, 3 * dt); p.y += (p.y + .8 - g.d - p.y) * Math.min(1, dt * 12); } else if (gap < 5 && this.wait > 0 && !you.safe) this.leap(you.head); else this.leap(p.clone().addScaledVector(dir, 2));
    }
    if (['chase', 'climb', 'air', 'perch', 'slip', 'wall'].includes(this.state)) want = this.runner && (this.state === 'chase' || this.state === 'slip') ? .22 : 1; else if (this.runner) want = Math.min(want, .3);      // this one gets up and runs
    this.crawl += (want - this.crawl) * Math.min(1, dt * (want > this.crawl ? 5 : 2.2));
  }
  // the nearest upright wall round p. way: only one that runs in that direction
  wallBy(p, r, way) { let b = null; for (let i = 0; i < 12; i++) { const a = i * .5236, x = Math.sin(a), z = Math.cos(a), h = this.w.ray(p.x, p.y + 1.1, p.z, x, 0, z, r); if (!h || Math.abs(h.ny) > .35 || b && h.d >= b.d) continue; const n = v(h.nx, h.ny, h.nz); if (n.x * x + n.z * z > 0) n.negate(); if (way && Math.abs(n.x * way.x + n.z * way.z) > .55) continue; if (!this.w.ray(p.x, p.y + 2, p.z, x, 0, z, h.d + .5)) continue; b = { d: h.d, n }; } return b; }
  onWall(dt, you, d, flat, gap, eye) {
    const p = this.pos, n = this.wn, sp = (this.speed = 8.4 * (this.daze > 0 ? .55 : 1)); this.gaze = you.head; const c = p.clone().addScaledVector(n, .75), roof = this.w.ray(c.x, c.y, c.z, 0, 1, 0, 3), floor = this.nav.h[this.nav.cell(p.x, p.z)], top = roof ? c.y + roof.d - .75 : 99;
    const h = Math.min(top, Math.max(floor + 1.55, this.wallUp ? you.head.y - .3 : Math.min(floor + 2.1, you.head.y + 1))), to = v(d.x, 0, d.z); to.addScaledVector(n, -to.dot(n)); const side = Math.hypot(to.x, to.z); if (side > .01) to.divideScalar(side); if (!this.wallUp && this.wside && this.wside.dot(to) < -.2 && side < 6) to.copy(this.wside).addScaledVector(n, -this.wside.dot(n)).normalize();
    const dy = h - p.y, go = to.multiplyScalar(side > .3 ? 1 : side / .3).add(v(0, clamp(dy * 1.6, -1, 1) * (Math.abs(dy) > .06 ? 1 : 0), 0)); if (go.lengthSq() > 1) go.normalize(); const ahead = go.lengthSq() > .01 && this.w.ray(c.x, c.y, c.z, go.x, go.y, go.z, .8);
    if (ahead && Math.abs(ahead.ny) < .4) { n.lerp(v(ahead.nx, 0, ahead.nz), Math.min(1, dt * 14)).normalize(); } else p.addScaledVector(go, sp * dt);
    const q = p.clone().addScaledVector(n, .8), s = this.w.ray(q.x, q.y + Math.max(0, floor + .9 - q.y), q.z, -n.x, -n.y, -n.z, 3.3); if (s && Math.abs(s.ny) < .5) { const m = v(s.nx, s.ny, s.nz); if (m.dot(n) > .2) n.lerp(m, Math.min(1, dt * 12)).normalize(); const at = q.clone().addScaledVector(n, -s.d + .1); at.y = p.y; p.lerp(at, Math.min(1, dt * 12)); } else { this.wallT = .5; this.leap(gap < 8 ? you.head : p.clone().addScaledVector(go, 2.4).setY(floor + .7)); return; }
    this.u.lerp(n, Math.min(1, dt * 9)).normalize(); if (go.lengthSq() > .02) this.f.lerp(go.clone().normalize(), Math.min(1, dt * 9)).normalize(); this.f.addScaledVector(this.u, -this.f.dot(this.u)).normalize();
    if (gap < 4.6 && this.los(eye, you.head) || this.wait < 0 || you.safe || this.lost > 3) { this.wallT = 1.2; this.leap(gap < 7 && !you.safe ? you.head : p.clone().addScaledVector(n, 1.4).setY(floor + .7)); } else if (!this.wallUp && side < 1 && gap > 5) { this.wallT = 1.5; this.leap(p.clone().addScaledVector(n, 1.4).setY(floor + .7)); }
  }
  // the fingers. flat on what they stand on, curling as the hand comes up, hooked when it is after you, and yours when you are wearing it
  fistH() { return this.fh ||= (this.b.kL.position.length() + Math.max(...this.fing[0].filter(f => !f.th).map(f => f.p.position.length())) * .62) * this.S * FIST; }
  curlUp(dt) {
    const t = this.t, st = this.state, busy = ['chase', 'climb', 'wall', 'perch'].includes(st); [0, 2].forEach((n, h) => { const l = this.limbs[n], R_ = this.reach?.[h], up = l.sw > 0 ? Math.sin(Math.min(1, l.sw) * Math.PI) : 0; let sum = 0, cnt = 0; this.fing[h].forEach((f, k) => {
      let c; if (R_?.fing) c = R_.fing[f.th ? 0 : k === (this.fing[h][0].th ? 1 : 0) ? 1 : 2]; else if (R_) c = this.punchy ? 1 : st === 'door' || st === 'worn' ? .12 : .28 + .5 * Math.max(0, Math.sin(t * 11 + k * .7 + h * 2)); else if (st === 'air') c = .04 + .06 * Math.sin(t * 20 + k); else if (['climb', 'wall', 'perch'].includes(st)) c = .1 + up * .8; else c = 1 - (this.crawl < .45 ? .3 * Math.max(0, Math.sin(t * .7 + h * 1.9 - k * .35)) ** 3 : up * .12);
      f.c += (c - f.c) * Math.min(1, dt * (R_?.fing ? 24 : 15)); if (!f.th) { sum += f.c; cnt++; } const e = f.c - (this.big ? .12 : .03); f.p.quaternion.setFromAxisAngle(f.ax, e * (f.th ? .85 : 1.42)); f.q.quaternion.setFromAxisAngle(f.ax, e * (f.th ? 1.1 : 1.72)); }); const K = this.b['k' + 'LR'[h]]; if (K && cnt) K.quaternion.setFromAxisAngle(K.userData.ax ||= new V(...K.userData.axis), Math.max(0, sum / cnt - .15) * 1.05); });;
  }
  bites(head) { const c = this.b.chest.getWorldPosition(v(0, 0, 0)); return this.root.visible && ['chase', 'climb', 'air', 'perch', 'wall'].includes(this.state) && Math.min(this.headPos().distanceTo(head), c.distanceTo(head)) < 1.2 && this.los(c, head); }
  // online: one player's game runs it, everyone else copies
  pack() { const r = q => q.toArray().map(k => Math.round(k * 100) / 100); return [this.root.visible ? 1 : 0, this.state, r(this.pos), r(this.f), r(this.u), Math.round(this.crawl * 50) / 50, Math.round(this.speed * 10) / 10, this.gaze ? r(this.gaze) : 0, this.state === 'door' && this.door ? this.door.i : -1]; }
  copy(d, dt) { const [vis, st, p, f, u, c, sp, g, di] = d, k = Math.min(1, dt * 11), P = v(...p); if (!vis) { this.root.visible = false; return; } if (!this.root.visible || P.distanceTo(this.pos) > 6) this.place(P, null); if (st !== this.state) { this.wait = 3; this.state = st; } this.doorI = di; if (st === 'door') this.door = this.doors?.l[di] || null; this.wait -= dt; this.pos.lerp(P, k); this.f.lerp(v(...f), k).normalize(); this.u.lerp(v(...u), k).normalize(); this.crawl += (c - this.crawl) * k; this.speed = sp; this.gaze = g ? v(...g) : null; }
  leap(to) { const p = this.pos, t = .55; this.vel.set((to.x - p.x) / t, clamp((to.y - .7 - p.y) / t + 5.5 * t, 1, 7), (to.z - p.z) / t); const h = Math.hypot(this.vel.x, this.vel.z); if (h > 9) { this.vel.x *= 9 / h; this.vel.z *= 9 / h; } this.go('air'); }
  face(d, k) { const t = v(d.x, 0, d.z); if (t.lengthSq() < 1e-4) return; t.normalize(); if (t.dot(this.f) < -.95) t.add(v(this.f.z, 0, -this.f.x).multiplyScalar(.4)); this.f.setY(0).lerp(t, Math.min(1, k)).normalize(); this.u.set(0, 1, 0); }
  walk(dt, to, sp) {
    this.replan = (this.replan || 0) - dt; if (!this.path || this.replan < 0) { this.path = this.nav.path(this.pos, to) || []; this.replan = this.state === 'chase' ? .45 : 2.5; if (!this.path.length && this.state !== 'chase') this.wait = -1; }
    while (this.path.length && Math.hypot(this.path[0].x - this.pos.x, this.path[0].z - this.pos.z) < .55) this.path.shift();
    for (let i = Math.min(4, this.path.length - 1); i > 0; i--) if (this.nav.clear(this.pos, this.path[i])) { this.path.splice(0, i); break; }
    if (this.path.length) this.step(dt, this.path[0].clone().sub(this.pos), sp);
  }
  step(dt, d, sp) { if (this.doors?.block(this, d)) return; if (this.charge > 0) sp *= 1.8; if (this.daze > 0) sp *= .55; if (this.slow) sp *= .5; else if (this.gallop) sp *= 1.12; this.face(d, dt * (sp > 3 ? 9 : 4)); const l = Math.hypot(d.x, d.z); if (l < .05) return; const m = Math.min(l, sp * dt); this.speed = sp; this.pos.x += d.x / l * m; this.pos.z += d.z / l * m;
    const g = this.w.ray(this.pos.x, this.pos.y + .95, this.pos.z, 0, -1, 0, 3.5); const y = g ? this.pos.y + .95 - g.d : this.nav.h[this.nav.cell(this.pos.x, this.pos.z)]; this.pos.y += (y - this.pos.y) * Math.min(1, dt * 11); }

  // moves that were animated by hand: idle, walk, run, kill. whatever they do not cover (climbing, leaping, a player's own arms) is worked out as usual
  setMoves(m) { this.moves = m; this.mt = 0; this.mq = m.bones.map(() => new Q()); this.kill = 0; }
  which() { if (!this.moves || this.state === 'scare' || this.state === 'pose') return null; if (this.kill > 0) return 'kill'; if (this.state === 'worn') return this.jog && !this.busy ? this.speed > 3 ? 'run' : 'walk' : null; if (['climb', 'air', 'perch'].includes(this.state)) return null; return this.speed > 3 ? 'run' : this.speed > .3 ? 'walk' : 'idle'; }
  play(name, dt) {
    const M = this.moves, c = M.clips[name], W = 3 + M.bones.length * 4, S = this.S; if (this.mv !== name) { if (!this.mv) M.bones.forEach((b, i) => this.b[b].getWorldQuaternion(this.mq[i])); this.mv = name; this.mt = 0; this.mk = 0; } this.mt += dt * (name === 'run' ? Math.max(.7, this.speed / 5.2) : name === 'walk' ? Math.max(.6, this.speed / 1.6) : 1); this.mk = Math.min(1, this.mk + dt * 5); if (this.kill > 0) this.kill -= dt;
    const once = name === 'kill', p = this.mt / c.t, k = (once ? Math.min(.999, p) : p % 1) * c.n, i = Math.floor(k) % c.n, j = once ? Math.min(c.n - 1, i + 1) : (i + 1) % c.n, u = k - Math.floor(k), d = c.d, A = i * W, B = j * W, face = new Q().setFromAxisAngle(v(0, 1, 0), Math.atan2(this.f.x, this.f.z)), e = this.mk < 1 ? this.mk * .5 : 1;
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(); this.b.hips.position.copy(this.pos).divideScalar(S).add(v(0, 1, 2).set(d[A] + (d[B] - d[A]) * u, d[A + 1] + (d[B + 1] - d[A + 1]) * u, d[A + 2] + (d[B + 2] - d[A + 2]) * u).divideScalar(1000).applyQuaternion(face)); this.b.hips.updateMatrixWorld(true);
    M.bones.forEach((b, n) => { const a = A + 3 + n * 4, q = B + 3 + n * 4, t = new Q(d[a], d[a + 1], d[a + 2], d[a + 3]).normalize().slerp(new Q(d[q], d[q + 1], d[q + 2], d[q + 3]).normalize(), u); this.mq[n].slerp(face.clone().multiply(t), e); setWorld(this.b[b], this.mq[n]); }); this.limbs.forEach(l => { l.p = null; l.sw = 0; }); this.b.head.getWorldQuaternion(this.headQ);
  }
  pose(dt) {
    if (this.state === 'door' && this.doors) { this.door ||= this.doors.l[this.doorI] || null; const o = this.doors.guide(this); if (o) { this.reach = o.hands; this.jawTo = o.jaw; this.byDoor = true; } } else if (this.byDoor) { this.byDoor = false; this.door = null; this.reach = null; this.jawTo = undefined; }
    { const m = this.which(); if (m) { this.t += dt; this.play(m, dt); return; } this.mv = null; }
    this.t += dt; const c = this.crawl, f = this.f.clone(), u = this.u.clone(); u.addScaledVector(f, -u.dot(f)).normalize(); const r = new V().crossVectors(u, f), S = this.S, t = this.t, run = Math.min(1, this.speed / 5);
    const pitch = .1 + 1.2 * c + (this.runner && c < .55 ? .16 * run : 0), bob = Math.sin(t * 11) * .035 * run * c + (this.runner && c < .55 ? Math.abs(Math.sin(t * (6.5 + this.speed * .9))) * .07 * run : 0), tall = (.99 - .33 * c + bob) * S, cp = Math.cos(pitch), sp = Math.sin(pitch), sway = Math.sin(t * .8) * .035 * (1 - c);
    const y = u.clone().multiplyScalar(cp).addScaledVector(f, sp).addScaledVector(r, sway + Math.sin(t * 5.5) * .07 * run).normalize(), z = f.clone().multiplyScalar(cp).addScaledVector(u, -sp);
    const hips = this.pos.clone().addScaledVector(u, tall).addScaledVector(f, -.34 * c * S), b = this.b;
    this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(); b.hips.position.copy(hips).divideScalar(S); b.hips.updateMatrixWorld(true); setWorld(b.hips, frame(y, z));
    const breathe = Math.sin(t * 1.7) * .02; b.spine.rotation.set(.12 - .2 * c + breathe, Math.sin(t * 5.5) * .06 * run, 0); b.chest.rotation.set(.16 - .15 * c - breathe, 0, 0); b.neck.rotation.set(-pitch * .42, 0, 0); b.head.rotation.set(-pitch * .42, 0, 0); b.hips.updateMatrixWorld(true);
    const rest = b.head.getWorldQuaternion(new Q()); let aim = rest;
    if (this.gaze) { const d = this.gaze.clone().sub(this.headPos()).normalize(), side = new V().crossVectors(v(0, 1, 0), d), top = new V().crossVectors(d, side).normalize(); aim = frame(top, d); const a = rest.angleTo(aim); if (a > 1.35) aim = rest.clone().slerp(aim, 1.35 / a); if (this.state === 'stare') aim.multiply(new Q().setFromAxisAngle(v(0, 0, 1), .42 * Math.min(1, Math.max(0, 3 - this.wait) / 3))); }
    this.headQ.slerp(aim, Math.min(1, dt * 6)); { this.tick_ = (this.tick_ ?? 2) - dt; if (this.tick_ < 0) { this.tick_ = this.jerk > 0 ? rnd(.05, .16) : rnd(.8, 5); this.jerk = Math.random() < .6 ? rnd(2, 6) | 0 : 0; this.tw = this.jerk ? new Q().setFromEuler(new T.Euler(rnd(-.18, .1), rnd(-.35, .35), rnd(-.55, .55))) : new Q(); this.jerk--; } this.twN = (this.twN || new Q()).slerp(this.tw || new Q(), Math.min(1, dt * 26)); setWorld(b.head, this.state === 'scare' || this.gallop ? this.headQ : this.headQ.clone().multiply(this.twN)); }      // its neck does not work like yours
    const wantJaw = this.jawTo ?? (this.state === 'stare' ? .02 : ['chase', 'air', 'perch', 'climb', 'wall'].includes(this.state) ? this.gallop ? .26 : .62 + Math.sin(t * 23) * .06 : this.gallop ? .02 : .12); this.jaw += (wantJaw - this.jaw) * Math.min(1, dt * 7); b.jaw.rotation.x = this.jaw + breathe;
    this.kn = (this.kn ?? 1) + ((['climb', 'wall', 'perch', 'air'].includes(this.state) ? 0 : 1) - (this.kn ?? 1)) * Math.min(1, dt * 12); const drift = f.clone().multiplyScalar(this.speed), hold = this.state === 'air';
    this.gp = ((this.gp || 0) + dt * (7 + this.speed * 1.1)) % 6.2832;
    this.limbs.forEach((l, i) => {
      const home = this.pos.clone().addScaledVector(r, l.s * (l.arm ? .4 : .24 + .1 * c) * S).addScaledVector(f, (l.arm ? .78 * c : -.5 * c) * S); let o = home.clone();
      const q = this.w.ray(home.x + u.x * .9, home.y + u.y * .9, home.z + u.z * .9, -u.x, -u.y, -u.z, 2.1); if (q) o.addScaledVector(u, .9 - q.d); if (!l.p || l.p.distanceTo(o) > 2.2 || hold) { l.p = o.clone(); l.sw = 0; }
      const lazy = this.gallop && !l.arm ? 1.9 : 1, stride = (.16 + .1 * this.speed), dur = clamp(.34 - this.speed * .045, .1, .3), mate = this.limbs[(i + 1) % 4], mate2 = this.limbs[(i + 3) % 4];
      if (!l.sw && l.p.distanceTo(o) > stride && !(mate.sw || mate2.sw)) { l.sw = 1e-4; l.a = l.p.clone(); } 
      let foot = l.p.clone(); const gal = this.gallop && !l.arm ? clamp((this.speed - 2.8) / 1.6, 0, 1) : 0; if (l.sw) { l.sw += dt / dur; const to = o.clone().addScaledVector(drift, dur * .75), k = Math.min(1, l.sw), e = k * k * (3 - 2 * k); foot = l.a.clone().lerp(to, e).addScaledVector(u, Math.sin(k * Math.PI) * (.1 + .1 * run) * (lazy > 1 ? .45 : 1)); if (l.sw >= 1) { l.sw = 0; l.p = to; } }
      if (l.arm) { const sh = l.k.b[0].getWorldPosition(v(0, 0, 0)), hang = sh.clone().addScaledVector(u, -1.2 * S).addScaledVector(f, .14 + Math.sin(t * .9 + i) * .03).addScaledVector(r, l.s * .13), kn = this.fing[i ? 1 : 0].length ? this.kn : 0, g = foot.clone().addScaledVector(u, .07 + kn * this.fistH()); let tg = g.lerp(hang, 1 - Math.min(1, c * 1.6)); const go = this.runner && c < .55 && (!this.reach || this.jog) ? Math.min(1, this.speed / 3.2) : 0, ph = Math.sin(t * (6.5 + this.speed * .9) + (l.s > 0 ? 0 : Math.PI)); if (go) { const pick = l.s < 0, a = sh.clone().addScaledVector(u, (-.62 + .2 * Math.max(0, ph) + (pick ? .16 : 0)) * S).addScaledVector(f, (.16 + ph * .5) * S).addScaledVector(r, l.s * (.1 - .1 * Math.max(0, ph)) * S); tg.lerp(a, go); } else if (this.reach) tg = this.reach[i ? 1 : 0].p.clone();
        l.k.solve(tg, u.clone().multiplyScalar(.75 * c).addScaledVector(f, -.55).addScaledVector(r, l.s * (.5 + .4 * c)), go ? frame(f.clone().multiplyScalar(.8 + ph * .3).addScaledVector(u, .25 + ph * .5), r.clone().multiplyScalar(-l.s)) : this.reach ? frame(this.reach[i ? 1 : 0].dir, this.reach[i ? 1 : 0].palm) : c > .5 ? frame(f.clone().addScaledVector(r, l.s * .25), u.clone().negate()).slerp(frame(u.clone().negate().addScaledVector(f, .42), f.clone().negate().addScaledVector(u, -.42)), kn) : frame(u.clone().negate().addScaledVector(f, .15), r.clone().multiplyScalar(-l.s))); }
      else if (this.gallop && !hold && this.state !== 'climb') { const ph = this.gp + (l.s > 0 ? 0 : .7), to = o.clone().addScaledVector(f, (Math.sin(ph) * .62 - .12) * S).addScaledVector(u, Math.max(0, Math.cos(ph)) * .42 * S); foot.lerp(o, .68 * (1 - gal)).lerp(to, gal); l.k.solve(foot.addScaledVector(u, .075 * S), f.clone().addScaledVector(u, .5 * c).addScaledVector(r, l.s * .35), null); setWorld(l.k.b[2], frame(u.clone().addScaledVector(f, Math.min(0, Math.sin(ph)) * -.9 * gal), f)); }
      else l.k.solve(foot.clone().addScaledVector(u, .075 * S), f.clone().addScaledVector(u, .5 * c).addScaledVector(r, l.s * .55 * c), null), setWorld(l.k.b[2], frame(u, f));
    });
    if (this.fing) this.curlUp(dt);
  }
  shade(c) { this.tint.lerp(c, .25); this.hide.color.copy(this.tint); this.kit?.color.copy(this.tint); }
}
