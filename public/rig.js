// Bending arms and legs to reach a point, and the player's ape.
import * as T from 'three';
import { write, hi } from './font.js';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z);

export function frame(dir, pole) {            // rotation whose Y runs along dir and whose Z leans toward pole
  const y = dir.clone().normalize(), z = pole.clone().addScaledVector(y, -pole.dot(y));
  if (z.lengthSq() < 1e-6) z.set(y.z, y.x, y.y).addScaledVector(y, -(y.z * y.x + y.x * y.y + y.y * y.z)); z.normalize();
  return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(new V().crossVectors(y, z), y, z));
}
const pq = new Q();
export function setWorld(bone, q) { bone.parent.getWorldQuaternion(pq); bone.quaternion.copy(pq.invert().multiply(q)); bone.updateMatrixWorld(true); }

export class Limb {
  // root: the un-rotated model. dir/pole/palm describe the resting pose.
  constructor(a, b, c, dir, pole, palm, bent) {
    this.b = [a, b, c]; const p = [a, b, c].map(k => k.getWorldPosition(v(0, 0, 0)));
    this.l = [p[0].distanceTo(p[1]), p[1].distanceTo(p[2])]; this.rest = [b.position.clone(), c.position.clone()];
    const ds = bent ? [p[1].clone().sub(p[0]), p[2].clone().sub(p[1])] : [dir, dir], H = palm && frame(dir, palm).invert();
    this.off = [a, b, c].map((k, i) => (i < 2 || !H ? frame(ds[Math.min(i, 1)], pole).invert() : H).clone().multiply(k.getWorldQuaternion(new Q())));
  }
  solve(target, pole, handQ) {
    const [a, b, c] = this.b, S = a.getWorldPosition(v(0, 0, 0)), d = target.clone().sub(S); let D = Math.max(.02, d.length());
    const full = (this.l[0] + this.l[1]) * .995, k = Math.max(1, D / full), l1 = this.l[0] * k, l2 = this.l[1] * k; D = Math.max(D, Math.abs(l1 - l2) + .01); d.normalize();
    b.position.copy(this.rest[0]).multiplyScalar(k); c.position.copy(this.rest[1]).multiplyScalar(k);      // reaches a little further than the bones if it must
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const e = S.clone().addScaledVector(d, x).addScaledVector(n, h);
    setWorld(a, frame(e.clone().sub(S), n).multiply(this.off[0])); setWorld(b, frame(target.clone().sub(e), n).multiply(this.off[1]));
    if (handQ) setWorld(c, handQ.clone().multiply(this.off[2]));
  }
}

const SC = .205, FINGERS = ['thumb', 'one', 'two'];
export const furColor = c => new T.Color().setRGB(...c.map(k => .07 + k / 9 * .88), T.SRGBColorSpace);
// up close the coat has strands in it, and the edge of it catches light
const coat = (m, k) => { m.onBeforeCompile = s => { s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB=position;'); s.fragmentShader = 'varying vec3 vB;\nfloat gr(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\nfloat vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gr(i),gr(i+vec3(1,0,0)),f.x),mix(gr(i+vec3(0,1,0)),gr(i+vec3(1,1,0)),f.x),f.y),mix(mix(gr(i+vec3(0,0,1)),gr(i+vec3(1,0,1)),f.x),mix(gr(i+vec3(0,1,1)),gr(i+vec3(1,1,1)),f.x),f.y),f.z);}\nfloat hS=.5;\n' + s.fragmentShader
  .replace('#include <color_fragment>', `#include <color_fragment>\n if(vViewPosition.z<7.){ float d=1.-smoothstep(2.5,7.,vViewPosition.z),w=vn(vB*vec3(5.,3.,5.)+7.); vec3 q=vB+(w-.5)*.12; float a=vn(q*${k ? 'vec3(34.,8.,34.)' : 'vec3(26.)'}),b=vn(q*${k ? 'vec3(80.,17.,80.)' : 'vec3(70.)'}); hS=mix(.5,a*.6+b*.4,d); diffuseColor.rgb*=mix(1.,${k ? '.5+1.*hS' : '.78+.44*hS'},d)*(.9+.2*w); }`)
  .replace('#include <opaque_fragment>', `{ float f=1.-max(0.,dot(normalize(vNormal),normalize(vViewPosition))); f*=f*f; outgoingLight+=(outgoingLight*1.1+diffuseColor.rgb*.02)*f*(.4+1.2*hS)*${k ? '1.' : '.4'}; }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'coat' + k; return m; };
export class Ape {
  constructor(scene, tex) {
    this.root = new T.Group(); this.root.add(scene); this.root.scale.setScalar(SC); this.mats = {}; const b = this.b = {};
    scene.traverse(o => { b[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; const n = o.material.name;
      o.material = n === 'glint' ? new T.MeshBasicMaterial({ color: 0xffffff }) : n === 'eye' ? new T.MeshLambertMaterial() : coat(new T.MeshLambertMaterial({ map: n === 'face' ? tex.face : tex.fur }), n === 'fur' || n === 'belly' ? 1 : 0); this.mats[n] = { m: o.material, base: new T.Color() }; });
    this.root.updateMatrixWorld(true); this.tint = new T.Color(1, 1, 1);
    this.arms = [['L', 1], ['R', -1]].map(([s, x]) => new Limb(b['arm' + s], b['fore' + s], b['hand' + s], v(x, 0, 0), v(0, 0, -1), v(0, -1, 0), true));
    this.belt = new T.Group(); this.root.add(this.belt); this.t = Math.random() * 9; this.blink = 2; this.ear = 0; this.curl = [0, 1].map(() => [0, 0, 0]); this.sway = v(0, 0, 0); this.headQ = new Q();
    const c = document.createElement('canvas'); hi(c, 128, 32); this.tag = c; const t = this.tagTex = new T.CanvasTexture(c); t.magFilter = T.LinearFilter; t.colorSpace = T.SRGBColorSpace;
    const bent = new T.PlaneGeometry(.92, .23, 8, 1), bp = bent.attributes.position; for (let i = 0; i < bp.count; i++) bp.setZ(i, -.55 * bp.getX(i) ** 2);      // follows the curve of the chest
    this.plate = new T.Mesh(bent, new T.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .4 })); this.plate.position.set(0, .02, .775); this.plate.rotation.x = -.22; b.chest.add(this.plate); this.color([4, 2, 1]);
  }
  color(c) { const f = furColor(c), h = {}; f.getHSL(h); const M = this.mats; M.fur.base.copy(f).multiplyScalar(1.25); M.face.base.setHSL(h.h, h.s * .25, .30); M.belly.base.setHSL(h.h, h.s * .3, .17); M.skin.base.setHSL(h.h, h.s * .25, .15); M.eye.base.set(0x120e0c); M.glint.base.set(0xffffff); this.shade(this.tint); }
  name(s) { const g = this.tag.getContext('2d'), z = s.length > 9 ? 1 : s.length > 6 ? 2 : 3; g.clearRect(0, 0, 128, 32); write(g, s, 64, 16 - z * 4, '#e9e2d0', z, .5); this.tagTex.needsUpdate = true; }
  shade(c) { this.tint.copy(c); for (const k in this.mats) this.mats[k].m.color.copy(this.mats[k].base).multiply(c); this.plate?.material.color.copy(c).multiplyScalar(1.1); }
  tip(i, out) { const S = i ? 'R' : 'L', a = this.b['one3' + S], b = this.b['one2' + S]; a.getWorldPosition(out); const p = b.getWorldPosition(new V()); return out.add(out.clone().sub(p).multiplyScalar(.75)); }
  firstPerson(on) { this.fp = on; this.plate.visible = !on; }
  // hands: [{ p, dir, palm, curl }] left then right
  pose(dt, head, yaw, headQ, hands, vel, back = .06) {
    const b = this.b, f = v(Math.sin(yaw), 0, Math.cos(yaw)), r = v(f.z, 0, -f.x); this.t += dt;
    this.root.position.copy(head).addScaledVector(f, -back); this.root.position.y -= 3.42 * SC; this.root.rotation.y = yaw;
    // the body trails behind the head and leans into movement
    if (vel) { const x = Math.max(-.32, Math.min(.32, vel.dot(f) * .055)), z = Math.max(-.28, Math.min(.28, vel.dot(r) * .05)); this.sway.lerp(v(x, 0, z), Math.min(1, dt * 7)); }
    const s = this.sway, br = Math.sin(this.t * 1.9) * .018, reach = hands[0].p.clone().sub(hands[1].p).dot(f) * .5, tw = Math.max(-.45, Math.min(.45, reach));
    this.big = (this.big ?? 1) + ((this.bigTo ?? 1) - (this.big ?? 1)) * Math.min(1, dt * 5); b.head.scale.setScalar(this.fp ? .001 : this.big); b.hips.position.set(0, 1, 0); b.hips.rotation.set(s.x * .9, 0, -s.z * .9); b.spine.rotation.set(-s.x * .3 + br, -tw * .35, s.z * .3); b.chest.rotation.set(-s.x * .3 - br, -tw * .45, s.z * .3); b.neck.rotation.set(-s.x * .2, tw * .4, s.z * .2);
    this.root.updateMatrixWorld(true); const dy = (b.head.getWorldPosition(v(0, 0, 0)).sub(this.root.position)).sub(v(0, 2.75 * SC, 0)); this.root.position.sub(dy); this.root.updateMatrixWorld(true);
    if (headQ) { setWorld(b.head, headQ); }
    if ((this.blink -= dt) < 0) this.blink = 1.5 + Math.random() * 4; const lid = this.blink < .13 ? .12 : 1; b.eyeL.scale.y = b.eyeR.scale.y = lid;
    if (Math.random() < dt * .25) this.ear = 1; this.ear *= Math.exp(-dt * 6); const e = Math.sin(this.t * 34) * this.ear * .28; b.earL.rotation.set(0, e - s.x * .5, 0); b.earR.rotation.set(0, -e + s.x * .5, 0);
    hands.forEach((h, i) => { const k = i ? -1 : 1, S = i ? 'R' : 'L', wrist = h.p.clone().addScaledVector(h.dir, -.1); this.arms[i].solve(wrist, v(0, .12, 0).addScaledVector(r, k * .9).addScaledVector(f, -.55), frame(h.dir, h.palm));
      const to = h.fing || [h.curl || 0, h.curl || 0, h.curl || 0]; FINGERS.forEach((n, j) => { const c = this.curl[i][j] += (to[j] - this.curl[i][j]) * Math.min(1, dt * 22); for (let q = 1; q < 4; q++) b[n + q + S].rotation.z = -k * c * (j ? [.75, 1.1, .8] : [.5, .7, .6])[q - 1]; }); });
  }
}
