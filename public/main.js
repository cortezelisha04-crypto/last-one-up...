import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Gorilla, G, TALL } from './physics.js';
import { buildMap, bake, meshes, lightAt, height, MOON, STUMP } from './map.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Ape } from './rig.js';
import { Net, cleanName, cleanColor } from './net.js';
import { Computer } from './computer.js';
import { write } from './font.js';
import { Voice } from './voice.js';
import { EVENTS, PERKS, Rack, Perks, Vent, dress, carryHammer } from './mods.js';
import { Monster } from './monster.js';
import { Shop, Mirror, ITEMS, wear, hold, bang, guns } from './wear.js';
import { startSound, shot, step as footstep } from './sound.js';
const V = T.Vector3, Q = T.Quaternion, v = (x, y, z) => new V(x, y, z), $ = i => document.getElementById(i), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), UP = v(0, 1, 0);

/* ---- setup ---- */
const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
const FLAT = location.hostname === 'localhost';      // a screen and a mouse are only for testing it
/* opened as the installed Quest app: go straight into the headset, under the night sky, while the rest loads */
const APP = new URLSearchParams(location.search).has('app'); let appXR = null;
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio)); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFoveation(1);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(74, 1, .03, 220), rig = new T.Group(); rig.add(camera); scene.add(rig); camera.rotation.order = 'YXZ';
const NIGHT = new T.Color(0x10191a), DAWN = new T.Color(0xa58c78); scene.fog = new T.FogExp2(NIGHT.clone(), .037);
const day = { value: new T.Vector4(0, 0, 0, 1) }, spot = { value: new T.Vector4(0, 0, 0, 0) };
const hemi = new T.HemisphereLight(0xffffff, 0x5a5f58, 2.1), sun = new T.DirectionalLight(0xffffff, 1.5); sun.position.copy(MOON); scene.add(hemi, sun);
const resize = () => { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 88 : 74; camera.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
const veil = new T.Mesh(new T.SphereGeometry(.2, 12, 8), new T.MeshBasicMaterial({ color: 0, side: T.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false })); veil.renderOrder = 99; veil.frustumCulled = false; camera.add(veil);

/* sky: a dome, a square moon, square stars */
const sky = new T.Group(); scene.add(sky);
const clouds = (() => { const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), lay = [[7, .55], [17, .28], [41, .17]].map(([n, a]) => { const r = Array.from({ length: n * n }, () => Math.random()), s = t => t * t * (3 - 2 * t); return (x, y) => { x = x / N * n; y = y / N * n; const i = x | 0, j = y | 0, u = s(x - i), w = s(y - j), q = (a, b) => r[(b % n) * n + a % n]; return a * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w); }; }); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = lay.reduce((a, f) => a + f(x, y), 0), v = Math.floor(Math.max(0, Math.min(1, (k - .5) / .24)) * 5) / 5 * 255; im.data.set([v, v, v, 255], (y * N + x) * 4); } g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; })();
const dome = new T.Mesh(new T.SphereGeometry(180, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { lo: { value: NIGHT.clone() }, hi: { value: new T.Color(0x05090d) }, md: { value: MOON.clone() }, t: { value: 0 }, cl: { value: clouds } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 lo,hi,md;uniform float t;uniform sampler2D cl;varying vec3 p;void main(){vec3 d=normalize(p);float b=floor(smoothstep(.02,.75,d.y)*14.)/14.;vec3 c=mix(lo,hi,b);float m=max(0.,dot(d,md)),m4=m*m*m*m,m16=m4*m4*m4*m4;c+=vec3(.05,.062,.06)*m16+vec3(.09,.1,.09)*pow(m,220.);vec2 q=d.xz/(max(d.y,.02)+.22);float n=texture2D(cl,q*.11+t*.0005).r*smoothstep(.04,.2,d.y);c=mix(c,lo*1.5+vec3(.05,.06,.06)*m4,n*.75);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` })); sky.add(dome); dome.renderOrder = 1;      // last of the solid things, so it is only drawn where you can see it

const stars = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: 0x8fa3a0, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false })); { const p = []; for (let i = 0; i < 420; i++) { const y = .16 + Math.random() * .84, a = Math.random() * 6.283, r = Math.sqrt(1 - y * y); p.push(Math.sin(a) * r * 170, y * 170, Math.cos(a) * r * 170); } stars.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); } sky.add(stars);
const moon = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 7.4) { g.fillStyle = [[4, 5], [5, 5], [9, 8], [10, 8], [10, 9], [6, 11], [11, 4]].some(q => q[0] === x && q[1] === y) ? '#a9b3a6' : d > 6.4 ? '#b9c2b3' : '#dbe0cf'; g.fillRect(x, y, 1, 1); } } const t = new T.CanvasTexture(c); t.magFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(13, 13), new T.MeshBasicMaterial({ map: t, transparent: true, fog: false, depthWrite: false })); m.position.copy(MOON).multiplyScalar(165); m.lookAt(0, 0, 0); sky.add(m); return m; })();

/* controllers: listening before any headset session starts, or the first ones to connect are missed */
let squeeze = false; const grips = [0, 1].map(i => { const g = renderer.xr.getControllerGrip(i); g.addEventListener('connected', e => { g.userData.side = e.data.handedness === 'right' ? 1 : e.data.handedness === 'left' ? 0 : -1; g.userData.src = e.data; g.userData.ray = renderer.xr.getController(i); }); g.addEventListener('disconnected', () => { g.userData.src = null; }); rig.add(g); const c = renderer.xr.getController(i); c.addEventListener('selectstart', () => squeeze = true); c.addEventListener('selectend', () => squeeze = false); return g; });
let loop = () => renderer.render(scene, camera);      // the one loop there is. it only ever swaps what it calls, so a slow headset can not put the loading one back
if (APP) renderer.setAnimationLoop((...a) => loop(...a));
if (APP && navigator.xr) appXR = navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }).then(async s => { let over = false; s.addEventListener('end', () => over = true); rig.position.set(STUMP.x + .3, height(0, 33), STUMP.z + .9); rig.rotation.y = Math.PI; await renderer.xr.setSession(s); return { s, over: () => over }; }).catch(() => null);

/* ---- load ---- */
const say = t => { $('play').textContent = t; };
const glb = new GLTFLoader(), noCredit = () => null, bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)), model = f => fetch(f).then(r => r.json()).then(j => glb.parseAsync(bytes(j.glb).buffer, ''));
const [apeG, monG, gunG, saved] = await Promise.all([model('./ape.json'), model('./monster.json'), fetch('./gun.json').then(r => r.json()), new URLSearchParams(location.search).has('bake') ? null : fetch('./light.json').then(r => r.json()).then(j => bytes(j.rgb)).catch(noCredit)]);
const { B, glow, fuses: fuseAt, g0, gateTris, desk, rack: rackAt, perks: perksAt, vent: ventAt, ventTris, shop: shopAt, mirrors: mirrorAt } = buildMap(), world = B.solid;
const baked = await bake(B, p => say('Loading ' + Math.round(p * 100) + '%'), saved);
const map = meshes(B, day, spot); scene.add(map.group);

for (const l of glow) { const m = new T.Mesh(new T.IcosahedronGeometry(l.size, 0), new T.MeshBasicMaterial({ color: new T.Color(...l.col).multiplyScalar(1.25).addScalar(.2), fog: false })); m.position.set(l.x, l.y, l.z); scene.add(m); }

/* light hanging in the air under the street lamps, fireflies, and the creek running */
for (const l of glow) if (l.cone) { const m = new T.Mesh(new T.CylinderGeometry(.1, 1.7, l.cone, 18, 1, true), new T.ShaderMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying float y,e;varying vec3 w;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);e=abs(dot(n,normalize(p.xyz)));w=position;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y,e;varying vec3 w;void main(){float a=pow(y,1.7)*smoothstep(.05,.95,e)*.1;gl_FragColor=vec4(vec3(1.,.6,.25)*a,1.);\n#include <colorspace_fragment>\n}' })); m.position.set(l.x, l.y - l.cone / 2, l.z); m.renderOrder = 2; scene.add(m); }
const flies = (() => { const n = 46, p = new Float32Array(n * 3), s = []; for (let i = 0; i < n; i++) { const a = i * 2.4, r = 6 + (i * 37 % 29), x = Math.sin(a) * r, z = Math.cos(a) * r; s.push([x, height(x, z) + .5 + (i % 5) * .3, z, i * 1.7]); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3)); const m = new T.Points(g, new T.PointsMaterial({ size: .035, vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); m.frustumCulled = false; scene.add(m); return { m, s }; })();
// if the headset can not keep up, the small stuff on the ground goes first
let slow = 0, slowN = 0, trimmed = 0; function pace(ms) { if (!vrLive() || mode !== 'play' || trimmed > 1 || ms > 200) return; slow += ms; if (++slowN < 400) return; const avg = slow / slowN; slow = slowN = 0; if (avg < 17.6) return; const off = trimmed++ ? ['tuft', 'fern', 'shroom'] : ['litter', 'sprig']; map.group.children.forEach(o => { if (off.includes(o.name)) o.visible = false; }); }
function air(dt) { const e = me.head(), inn = mode === 'title' ? 99 : Math.hypot(e.x, e.z - 33), room = Math.hypot(e.x, e.z - 39.3); shopping.g.visible = inn < 5; for (const o of [rack.g, perks.g]) o.visible = room < 4.2; vent.g.visible = inn < 6 || room < 4.2; for (const g of glasses) g.mesh.visible = inn < 5 || room < 4.2;
   const t = performance.now() / 1000; dome.material.uniforms.t.value = t; map.tex.water.offset.set(t * .035 % 1, Math.sin(t * .4) * .03); const p = flies.m.geometry.attributes.position, c = flies.m.geometry.attributes.color; flies.m.visible = !isDay; flies.s.forEach(([x, y, z, k], i) => { p.setXYZ(i, x + Math.sin(t * .31 + k) * 1.4 + Math.sin(t * .9 + k * 3) * .3, y + Math.sin(t * .5 + k * 2) * .35, z + Math.cos(t * .27 + k) * 1.4); const b = Math.max(0, Math.sin(t * 1.3 + k * 5)) ** 3; c.setXYZ(i, .75 * b, .85 * b, .28 * b); }); p.needsUpdate = c.needsUpdate = true; }

/* painted board in the stump */
{  const c = document.createElement('canvas'); c.width = 192; c.height = 144; const g = c.getContext('2d'), X = x => 96 + x * 1.5, Z = z => 66 + z * 1.3; g.fillStyle = '#5b4a36'; g.fillRect(0, 0, 192, 144); for (let y = 0; y < 144; y += 36) { g.fillStyle = '#2a2018'; g.fillRect(0, y, 192, 1); for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#665440' : '#4f402e'; g.fillRect(Math.random() * 192, y + 2 + Math.random() * 33, 6 + Math.random() * 26, 1); } }
  g.strokeStyle = g.fillStyle = '#d9d0b8'; g.lineWidth = 2; const line = (...p) => { g.beginPath(); p.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x) + Math.random(), Z(z) + Math.random())); g.stroke(); };
  line([0, 31], [5, 14], [2, 2], [2, -18], [0, -38]); line([1, -24], [-10, -17], [-19, -16]); g.strokeStyle = '#7d9490'; line([-46, -8], [-30, -2], [-14, -6], [2, -1], [16, 1], [30, -4], [46, -7]); g.strokeStyle = '#d9d0b8'; g.strokeRect(X(-27), Z(-26), 15, 11); line([-28, -26], [-22, -31], [-16, -26]); g.strokeRect(X(21), Z(-30), 9, 8); line([22, -23], [21, -16]); line([26, -23], [27, -16]); for (const [x, z] of [[27, 9], [33, 16], [26, 21]]) { g.beginPath(); g.arc(X(x), Z(z), 4, 0, 7); g.stroke(); } g.beginPath(); g.arc(X(-32), Z(11), 9, Math.PI, 0); g.stroke(); g.strokeRect(X(-4), Z(-43), 12, 7); g.beginPath(); g.arc(X(0), Z(33), 5, 0, 7); g.stroke();
  g.strokeStyle = '#c9482b'; for (const [x, z] of [[-21, -12], [30, -22], [34, 25], [-32, 17], [6, -3]]) { line([x - 2, z - 2], [x + 2, z + 2]); line([x + 2, z - 2], [x - 2, z + 2]); }
  write(g, 'gate needs', 10, 118, '#d9d0b8', 2); write(g, '4 fuses', 10, 134 - 1, '#d9d0b8', 1); write(g, 'it climbs', 10, 8, '#c9482b', 1);
  const t = new T.CanvasTexture(c); t.magFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; const o = v(STUMP.x - 1.55, height(0, 33) + 1.15, STUMP.z - 1.5), m = new T.Mesh(new T.BoxGeometry(1.6, 1.2, .05), new T.MeshBasicMaterial({ map: t, color: 0x9a8a72 })); m.position.copy(o); m.lookAt(STUMP.x, o.y, STUMP.z); scene.add(m); }

const apeBase = clone(apeG.scene), ape = new Ape(apeG.scene, map.tex), monster = new Monster(monG, B); scene.add(ape.root, monster.root);

/* fuses */
const fuseMat = { cap: new T.MeshLambertMaterial({ color: 0xb08a4a }), glass: new T.MeshLambertMaterial({ color: 0xcfd8cc, emissive: 0x4a3c1c }), wire: new T.MeshBasicMaterial({ color: 0xe0a24a }) };
function makeFuse() { const g = new T.Group(), c = new T.CylinderGeometry(.036, .036, .055, 8), a = new T.Mesh(c, fuseMat.cap), b = new T.Mesh(c, fuseMat.cap), d = new T.Mesh(new T.CylinderGeometry(.029, .029, .13, 8), fuseMat.glass), w = new T.Mesh(new T.BoxGeometry(.062, .1, .012), fuseMat.wire); a.position.y = .085; b.position.y = -.085; g.add(a, b, d, w); return g; }
const fuses = fuseAt.map((p, i) => ({ i, spots: p.map(q => q.clone().setY(q.y + .05)), home: p[0], g: makeFuse(), at: 'home', s: 0, who: '' })), slots = [0, 1, 2, 3].map(i => v(2.83 + i * .25, g0 + 1.35, -39.76));
const gate = new T.Group(); { const m = new T.MeshLambertMaterial({ color: 0x2f3335 }), bars = []; for (let i = 0; i < 13; i++) bars.push([-1.74 + i * .29, 1.6, .06, 3.2]); for (const y of [.15, 1.15, 2.15, 3.05]) bars.push([0, y, 3.56, .09]); const im = new T.InstancedMesh(new T.BoxGeometry(1, 1, .06), m, bars.length); bars.forEach((b, i) => im.setMatrixAt(i, new T.Matrix4().compose(v(b[0], b[1], 0), new Q(), v(b[2], b[3], 1)))); im.computeBoundingSphere(); gate.add(im); gate.position.set(0, g0, -40.55); scene.add(gate); }
const gateLamp = new T.Mesh(new T.BoxGeometry(.13, .16, .13), new T.MeshBasicMaterial({ color: 0x1c1512 })); gateLamp.position.set(3.2, g0 + 2.8, -39.6); scene.add(gateLamp);
const tris0 = gateTris.map(i => [1, 4, 7].map(k => world.t[i * 12 + k]));
for (const p of slots) { const m = new T.Mesh(new T.BoxGeometry(.13, .4, .03), new T.MeshBasicMaterial({ color: 0x07090a })); m.position.copy(p); m.position.z -= .06; scene.add(m); }
function gateSolid(on) { gateTris.forEach((i, n) => [1, 4, 7].forEach((k, j) => { world.t[i * 12 + k] = tris0[n][j] + (on ? 0 : 500); })); }

/* ---- you ---- */
const tris1 = ventTris.map(i => [1, 4, 7].map(k => world.t[i * 12 + k])); let ventOpen = false; function ventSolid(on) { ventTris.forEach((i, n) => [1, 4, 7].forEach((k, j) => { world.t[i * 12 + k] = tris1[n][j] + (on ? 0 : 500); })); }
const me = new Gorilla(world), SPAWN = v(STUMP.x + .3, height(0, 33) + 1.1, STUMP.z + .9);
let mode = 'title', yaw = Math.PI, pitch = -.05, noise = 0, scare = 0, open = 0, powered = false, isDay = false, dayK = 0, fadeTo = 0, fade = 0, after = null, coyote = 0;
const keys = {}, stick = { x: 0, y: 0, id: null }, touch = matchMedia('(pointer:coarse)').matches;
const gait = [0, 1].map(() => ({ p: null, sw: 0, a: v(0, 0, 0), to: v(0, 0, 0), n: v(0, 1, 0), surf: 'dirt', land: false }));
const HAND_NOISE = { leaves: 1.3, metal: 1.4, wood: 1.1 };
function heard(surf, speed, side) { footstep(surf, .2 + speed * .13, side); noise = Math.min(2, noise + (.15 + speed * .11) * (HAND_NOISE[surf] || 1)); }
const lastTouch = [0, 0];
me.onTouch = (i, surf, speed) => { const t = performance.now(); if (speed < .35 || t - lastTouch[i] < 90) return; lastTouch[i] = t; heard(surf, Math.min(7, speed), i ? 1 : -1); };

const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('luo-' + k)); localStorage.setItem('luo-' + k, JSON.stringify(v)); } catch (e) { } return null; };
const net = new Net(store), voice = new Voice(net), pals = new Map(); let round = [0, false], bitten = 0, seed = Math.random() * 1e6 | 0;
const mix = (a, b) => { let h = Math.imul(a + 1, 0x9E3779B1) ^ Math.imul(b + 7, 0x85EBCA6B); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); return (h ^ h >>> 13) >>> 0; };
function hide() { const k = net.code ? [...net.code].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) + round[0] : seed + round[0]; fuses.forEach((f, i) => { f.home = f.spots[mix(k, i) % f.spots.length]; if (f.at === 'home') f.g.position.copy(f.home); }); }
function setFuse(f, at, who = '', p = null) {
  f.at = at; f.who = who; f.g.removeFromParent(); f.g.scale.setScalar(1); f.g.rotation.set(0, 0, 0); scene.add(f.g);
  if (at === 'home') { f.g.position.copy(f.home); f.g.rotation.set(0, f.home.x, 1.5708); } else if (at === 'drop') { f.g.position.copy(p); f.g.rotation.set(0, 1, 1.57); }
  else if (at === 'you') { const o = who === net.me ? ape : pals.get(who)?.ape; if (o) { o.belt.add(f.g); f.g.scale.setScalar(3.9); f.g.position.set(-.45 + f.i * .3, 1.02 + (f.i & 1) * .1, .62); f.g.rotation.z = .4; } else f.g.position.copy(f.home); }
}
const mine = (f, at, p) => { f.s++; setFuse(f, at, net.me, p); };
function fresh(next = round[0] + 1) { monster.reach = null; monster.jawTo = undefined; monster.b.head.scale.setScalar(1); round = [next, false]; hide(); fuses.forEach(f => { f.s = 0; setFuse(f, 'home'); }); powered = false; open = 0; gate.position.y = g0; gateSolid(true); gateLamp.material.color.set(0x1c1512); spot.value.w = 0; isDay = false; dayK = 0; monster.reset(); }
function spawn() { if (!vrLive()) me.headLocal.set(0, 0, 0); const am = amMon(), ringy = pvpOn() && net.room, ri = RING[(Math.random() * RING.length) | 0], at = am ? lair() : ringy ? v(ri[0], height(...ri) + 1.2, ri[1]) : SPAWN, Y = am || ringy ? Math.atan2(-at.x, 20 - at.z) : Math.PI; me.hang = am ? TALL : me.hangs; me.teleport(at); me.lost = false; gait.forEach(g => g.p = null); yaw = Y; if (vrLive()) { vrYaw = Y - headYawLocal(); readVR(); me.teleport(at); hadHands = false; } pitch = 0; noise = 0; }
/* ---- what you wear, what you own, and what is in your hand ---- */
let caps = +store('caps') || 0, mine2 = new Set(Array.isArray(store('own')) ? store('own') : []), boss = !!store('boss'), shots = 0, shotAt = 0, wasTrig = false; let on = Array.isArray(store('wear')) && store('wear').length === 5 ? store('wear').map(n => Number.isInteger(n) && n < ITEMS.length ? n : -1) : [-1, -1, -1, -1, -1];
const all = () => { if (net.isOwner && !boss) store('boss', boss = true); return boss; }, owns = id => all() || mine2.has(id), earn = n => { caps += n; store('caps', caps); };
function pick(i) { const d = ITEMS[i]; if (!owns(d.id)) { if (caps < d.price) return; caps -= d.price; store('caps', caps); mine2.add(d.id); store('own', [...mine2]); } on[d.slot] = on[d.slot] === i ? -1 : i; store('wear', on); }
const armed = () => on[4] === 10 && !hammer && !amMon(), aim = v(0, 0, 1), aimUp = v(0, 1, 0);
function shoot() { const t = performance.now(); if (!armed() || mode !== 'play' || t - shotAt < 170) return; shotAt = t; shots++; bang(ape, scene); shot(); handsVR[1]?.src.gamepad?.hapticActuators?.[0]?.pulse?.(1, 55); }
/* ---- pvp: fists only. six hits' worth of health, first to five ---- */
let hp = 6, hurt = 0, sore = 0, pts = 0, ko = [0, ''], hx = [0, '', 0, 0, 0], pvpS = -1; const pvpOn = () => gm.who === 'pvp', wasH = [v(0, 0, 0), v(0, 0, 0)], punched = new Map(), HX = new Map(), KO = new Map();
const RING = [[4, 14], [-6, 12], [2, -2], [-12, -12], [14, 8], [10, -14], [-20, 4], [18, 22], [-14, 24], [0, -26]];
function punch(id, dx, dz, head) { const t = performance.now(); if (t - (punched.get(id) || 0) < 330) return; punched.set(id, t); hx = [hx[0] + 1, id, dx, dz, head ? 1 : 0]; }
function pvpNight(dt, h, tracked) {
  if (pvpS !== gm.s) { pvpS = gm.s; pts = 0; hp = 6; } monster.root.visible = false; hurt = Math.max(0, hurt - dt * 1.6); sore += dt; if (sore > 6) hp = Math.min(6, hp + dt); const inside = safe(h);
  if (tracked && !inside && mode === 'play') for (const i of [0, 1]) { const vel = me.handLocal[i].clone().sub(wasH[i]).divideScalar(Math.max(dt, .004)), sp = vel.length(); wasH[i].copy(me.handLocal[i]); if (!handsVR[i] || sp < 1.9 || sp > 40) continue; for (const [id, p] of pals) { if (!p.ape.root.visible) continue; const a = me.last[i], head = a.distanceTo(p.head) < .27; if (!head && a.distanceTo(p.head.clone().add(v(0, -.33, 0))) > .32) continue; const d = p.head.clone().sub(h).setY(0).normalize(); if (vel.dot(p.head.clone().sub(a)) < -.4) continue; punch(id, d.x, d.z, head); handsVR[i].src.gamepad?.hapticActuators?.[0]?.pulse?.(.9, 60); } }
  for (const o of net.fresh()) { if (o.hit) { const n = HX.get(o.id); HX.set(o.id, o.hit.n); if (n !== undefined && o.hit.n > n && o.hit.to === net.me && !inside && mode === 'play' && !after) { hp -= o.hit.head ? 2 : 1; hurt = 1; sore = 0; me.vel.add(v(o.hit.x * 3.4, 1.6, o.hit.z * 3.4)); flung = Math.max(flung, .16); for (const k of handsVR) k?.src.gamepad?.hapticActuators?.[0]?.pulse?.(1, 90); if (hp <= 0) { ko = [ko[0] + 1, o.id]; hp = 6; fadeTo = 1; after = { t: .8, go: () => { spawn(); fadeTo = 0; hurt = 0; } }; } } }
    if (o.ko) { const n = KO.get(o.id); KO.set(o.id, o.ko.n); if (n !== undefined && o.ko.n > n && o.ko.by === net.me) { pts++; earn(5); for (const k of handsVR) k?.src.gamepad?.hapticActuators?.[0]?.pulse?.(.7, 140); if (pts >= 5) { earn(15); setTimeout(() => { if (pvpOn() && pts >= 5) deal('pvp', 1.6); }, 2500); } } } }
}
function pvp() { if (net.room && mode === 'play') deal(pvpOn() ? '' : 'pvp'); }
/* ---- be the monster: one of you is it. it changes hands every night ---- */
let gm = { s: 0, who: '', c: 0 }, gmCode = '', gone2 = 0, quit = 0; me.hangs = me.hang;
const amMon = () => !!gm.who && gm.who === net.me, need = () => 2 + Math.max(1, net.fresh().length);
const LAIRS = [[-3, -27], [-30, -28], [30, -14], [-38, 14], [34, -32]], lair = () => { const [x, z] = LAIRS[(round[0] * 7 + gm.s) % LAIRS.length], k = monster.nav.near(x, z, 9), p = k < 0 ? v(x, height(x, z), z) : monster.nav.at(k); p.y += 1.25; return p; };
const nextUp = () => { const l = [net.me, ...net.fresh().map(o => o.id)].sort(), i = l.indexOf(gm.who); return l[(i + 1) % l.length]; };
function deal(who, t = 1) { if (after) return; const g = { s: gm.s + 1, who, c: 0 }; fadeTo = 1; after = { t, go: () => { gm = g; nextRound([round[0] + 1, false]); } }; }
function beMonster() { if (net.room && mode === 'play') deal(gm.who && !pvpOn() ? '' : net.me); }
// put a player inside the monster's body
function embody(dt, head, look, by, hands, vel, fp) {
  const M = monster, f = v(Math.sin(by), 0, Math.cos(by)); if (M.state !== 'worn') { M.state = 'worn'; M.f.copy(f); M.crawl = .8; M.limbs.forEach(l => { l.p = null; l.sw = 0; }); } M.root.visible = true;
  const at = head.clone().addScaledVector(f, fp ? -.2 : -.04); if (fp) at.y -= .1; const q = world.ray(at.x, at.y + .05, at.z, 0, -1, 0, 2.6), gy = q ? at.y + .05 - q.d : at.y - 1.3;
  M.crawl += (clamp((2.05 - (at.y - gy)) / 1.05, .15, 1) - M.crawl) * Math.min(1, dt * 6); M.speed = Math.min(6, Math.hypot(vel.x, vel.z)); M.f.lerp(f, Math.min(1, dt * 9)).setY(0).normalize(); M.u.set(0, 1, 0); M.gaze = head.clone().addScaledVector(v(0, 0, 1).applyQuaternion(look), 5);
  let near = 99; if (!fp) near = head.distanceTo(me.head()); M.jawTo = near < 7 ? .6 : .14; M.reach = hands.map(h => ({ p: h.p.clone(), dir: h.dir, palm: h.palm }));
  if (M.pos.distanceTo(at) > 4) M.limbs.forEach(l => { l.p = null; }); M.pos.set(at.x, gy, at.z); M.pose(dt); M.pos.add(at.clone().sub(M.headPos())); M.pose(1e-4); M.b.head.scale.setScalar(fp ? .001 : 1);
}
function monsterNight(dt, h, lq, by, hands, tracked) {
  if (pvpOn()) { pvpNight(dt, h, tracked); return; }
  if (amMon()) {                                // it can not get into the stump or out of the gate
    embody(dt, h, lq, by, hands, me.vel, true); const d = h.clone().sub(STUMP).setY(0), l = d.length(); if (l < 4.3) { d.normalize(); me.pos.addScaledVector(d, 4.3 - l); const k = me.vel.dot(d); if (k < 0) me.vel.addScaledVector(d, -k); } if (h.z < -39.6) { me.pos.z += -39.6 - h.z; me.vel.z = Math.max(0, me.vel.z); }
    quit = handsVR.some(k => k?.src.gamepad?.buttons[5]?.pressed) ? quit + dt : 0; if (quit > 1.5) { quit = 0; for (const k of handsVR) k?.src.gamepad?.hapticActuators?.[0]?.pulse?.(.6, 80); deal(''); }      // holding b or y gives it up: it can not reach the computer
    if (net.fresh().length && gm.c >= need()) deal(nextUp(), 1.6); return;
  }
  const p = pals.get(gm.who), o = net.others.get(gm.who); if (!p || !o) { monster.root.visible = false; gone2 += dt; if (gone2 > 3 && net.host === net.me) { gone2 = 0; deal(net.fresh().length ? nextUp() : ''); } return; } gone2 = 0;
  embody(dt, p.head, p.q, p.yaw, p.hands, p.vel, false); monster.root.visible = o.on;
  if (mode !== 'play' || after || safe(h) || h.z < -41 || !o.on || performance.now() - o.at > 3000) return; const c = h.clone().add(v(0, -.3, 0)); if (p.hands.some(a => Math.min(a.p.distanceTo(h), a.p.distanceTo(c)) < .4) || p.head.distanceTo(h) < .75) caught();
}
const safe = h => Math.hypot(h.x - STUMP.x, h.z - STUMP.z) < 2.9 || Math.abs(h.x) < 2 && h.z > 35 && h.z < 41.4;

/* ---- VR ---- */
let vrYaw = 0, snapped = false, hadHands = false;
const headP = v(0, 1.4, 0), headR = new Q(); const vrLive = () => renderer.xr.isPresenting;
const headYawLocal = () => { const d = v(0, 0, -1).applyQuaternion(headR); return Math.atan2(d.x, d.z); };
let handsVR = [null, null];
function readVR() {
  const fr = renderer.xr.getFrame(), rs = renderer.xr.getReferenceSpace(), p = fr && rs && fr.getViewerPose(rs); if (p) { headP.copy(p.transform.position); headR.copy(p.transform.orientation); }
  const ry = new Q().setFromAxisAngle(UP, vrYaw); me.headLocal.copy(headP).applyQuaternion(ry); handsVR = [null, null];
  for (const g of grips) { const s = g.userData.side; if (!g.userData.src || s < 0 || s === undefined || !g.visible) continue; handsVR[s] = { q: ry.clone().multiply(g.quaternion), src: g.userData.src, ray: g.userData.ray?.visible ? ry.clone().multiply(g.userData.ray.quaternion) : null }; me.handLocal[s].copy(g.position).applyQuaternion(ry); const far = amMon() ? 1.8 : perk.arms && net.isMod ? 1.55 : 0; if (far) me.handLocal[s].sub(me.headLocal).multiplyScalar(far).add(me.headLocal); }
  if (!handsVR[0] !== !handsVR[1]) { const m = handsVR[0] ? 1 : 0; me.handLocal[m].copy(me.headLocal).add(v(0, -.5, 0)); }
}
$('vr').onclick = async () => { startSound(); try { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); s.addEventListener('end', () => { toMenu(); resize(); }); await renderer.xr.setSession(s); if (mode === 'title') begin(); } catch (e) { $('keys').textContent = 'The headset did not start: ' + e.message; } };
const flatNote = () => { $('keys').textContent = 'This one is VR only. Open it on your headset.'; };
navigator.xr?.isSessionSupported ? navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('vr').hidden = !ok; if (gone) { $('vr').hidden = true; return; } if (ok) $('keys').textContent = 'Push off things with your hands to move. Right stick turns.'; else flatNote(); }).catch(flatNote) : flatNote();

/* ---- screen controls ---- */
if (touch) $('keys').textContent = 'Left thumb walks, drag to look. Hold Jump against anything to climb.';
let myName = cleanName(store('name')) || 'APE' + (100 + Math.random() * 900 | 0), myColor = cleanColor(store('color') || [3, 2, 1]);
const setColor = c => { myColor = cleanColor(c); ape.color(myColor); store('color', myColor); }, setName = n => { myName = cleanName(n) || myName; ape.name(myName); store('name', myName); }; setColor(myColor); setName(myName);
const pcLight = new T.Color(...lightAt(B, desk.x - .3, desk.y + .75, desk.z, 0, 1, 0, [0, 0, 0], true)).multiplyScalar(1.5);
const pc = new Computer(desk, pcLight, { name: () => myName, setName, color: () => myColor, setColor, net: () => net, voice, join: c => net.join(c), quick: () => net.quick(), host: p => net.make(p), gm: () => ({ ...gm, need: need(), pt: pts }), beMonster: () => beMonster(), pvp: () => pvp(), mod: d => modDo(d), modTo: (w, id) => modTo(w, id), events: EVENTS, span: { low: 90000, hunt: 60000, dark: 60000, heads: 120000, freeze: 10000 }, live: () => live(), hammer: () => hammer, badge: () => badge, tag: () => tag, perks: PERKS, perk: () => perk, leave: () => { net.leave(); fresh(); } });
net.onJoin = again => { if (!again) fresh(0); net.since = 0; }; scene.add(pc.g);
/* mods */
let tag = store('tag') !== false, flung = 0, gone = false; const perk = { arms: false, speed: false, fly: false }, worn = () => !net.isMod ? 0 : net.isOwner && tag ? 2 : badge ? 1 : 0;
const BLOOD = new T.Color(0x3a0b07), ICE = new T.Color(.42, .72, .95); let redK = 0, darkK = 0, hammer = 0, badge = store('badge') !== false, swing = 0, struck = 0; const tip = v(0, 0, 0), tipWas = v(0, 0, 0), until = {}, flying = [];
const live = () => { const t = performance.now(), o = {}; for (const k in until) if (until[k] > t) o[k] = until[k] - t; return o; };
// out of the room, out of the headset, out of the app
function throwOut(ban) { fresh(); mode = 'title'; fade = fadeTo = 1; $('menu').hidden = false; $('touch').style.display = 'none'; $('vr').hidden = $('play').hidden = true; $('keys').textContent = ban ? 'You are banned.' : 'A mod kicked you out. Close the game and open it again to play.'; const s = renderer.xr.getSession(), bye = () => { try { window.close(); } catch (e) { } }; s ? s.end().then(bye, bye) : bye(); }
function modDo(id) { if (!net.isMod) { pc.page = 'mod'; pc.typed = ''; pc.draw(); return; } if (id in perk) perk[id] = !perk[id]; else if (id === 'tag') { if (net.isOwner) store('tag', tag = !tag); } else if (id > 0) hammer = hammer === id ? 0 : id; else if (id === 'badge') { if (worn() === 2) { store('tag', tag = false); store('badge', badge = true); } else store('badge', badge = !badge); } else if (id === 'pardon') net.api.pardon(); else if (net.room) net.api.event(id, !live()[id]); pc.draw(); }
function modTo(what, id) { const p = pals.get(id); if (!net.isMod || !p) return; if (what === 'go') { me.teleport(p.head.clone().add(v(Math.sin(p.yaw + 2.6) * .7, .15, Math.cos(p.yaw + 2.6) * .7))); gait.forEach(g => g.p = null); } else if (what === 'here') net.api.event('bring', true, id); else net.api.strike(id, what === 'ban'); }
const perks = new Perks(perksAt, map.tex, (p, n) => new T.Color(...lightAt(B, p.x, p.y, p.z, n.x, n.y, n.z, [0, 0, 0], false)).multiplyScalar(1.35), modDo); scene.add(perks.g);
const litAt = (p, n) => new T.Color(...lightAt(B, p.x, p.y, p.z, n.x, n.y, n.z, [0, 0, 0], false)), store2 = (h, tracked, dt) => { if (h.y < shopAt.y - .3 || h.distanceTo(v(STUMP.x, h.y, STUMP.z)) > 3) return; shopping.tick(dt); if (tracked) for (const i of [0, 1]) if (shopping.touch(i, me.last[i])) handsVR[i]?.src.gamepad?.hapticActuators?.[0]?.pulse?.(.5, 30); }, shopping = new Shop(shopAt, map.tex, gunG, (p, n) => litAt(p, n).multiplyScalar(1.5), { owns, all, caps: () => caps, on: i => on[ITEMS[i].slot] === i, pick }), glasses = mirrorAt.map(m => new Mirror(m, litAt(m.p.clone().addScaledVector(m.n, .2), m.n))); scene.add(shopping.g, ...glasses.map(g => g.mesh));
const rack = new Rack(rackAt, map.tex, (p, n) => new T.Color(...lightAt(B, p.x, p.y, p.z, n.x, n.y, n.z, [0, 0, 0], false)).multiplyScalar(1.35), modDo), vent = new Vent(ventAt, map.tex, (p, n) => new T.Color(...lightAt(B, p.x, p.y, p.z, n.x, n.y, n.z, [0, 0, 0], false))); scene.add(rack.g, vent.g); vent.strips(37.33, map.tex, litAt);
net.onNews = m => {
  if (m.t === 'bonk') { const p = pals.get(m.id), by = m.by === net.me ? me.head() : pals.get(m.by)?.head; if (p) p.bonk = { from: by?.clone() || p.head.clone().add(v(0, 0, 1)) }; }
  else if (m.t === 'fling') { if (mode === 'play') { me.vel.set(...m.v); flung = .7; me.pos.y += .06; } }
  else if (m.t === 'kicked') { for (const k in until) delete until[k]; hammer = 0; gone = true; fadeTo = 1; after = { t: .9, go: () => throwOut(m.ban) }; }
  else if (m.t === 'ev') { if (m.k === 'bring') { if ((m.one || !net.isMod) && mode === 'play' && Array.isArray(m.at)) { const a = Math.random() * 6.28; me.teleport(v(m.at[0] + Math.sin(a) * .5, m.at[1] + .15, m.at[2] + Math.cos(a) * .5)); gait.forEach(g => g.p = null); } } else until[m.k] = performance.now() + (m.left || 0); }
};
function strike(id) { const t = performance.now(); if (t - struck < 700) return; struck = t; if (hammer === 3) { const p = pals.get(id), d = p.head.clone().sub(me.head()).setY(0), sw = tip.clone().sub(tipWas).setY(0); d.normalize(); if (vrLive() && sw.lengthSq() > 1e-5) d.add(sw.normalize().multiplyScalar(.9)).normalize(); net.api.fling(id, [d.x * 21, 13.5, d.z * 21]); } else net.api.strike(id, hammer === 2); }      // the fling goes the way you swung
function swingAt(h, f, tracked, dt) {        // did the hammer land on somebody?
  if (!hammer || !net.isMod) return; if (tracked) { const sp = tip.distanceTo(tipWas) / Math.max(dt, .004); if (sp > 1.4 && sp < 60) for (const [id, p] of pals) if (Math.min(tip.distanceTo(p.head), tip.distanceTo(p.head.clone().add(v(0, -.32, 0)))) < .34) strike(id); }
  else if (swing > .45 && !swingAt.done) { swingAt.done = true; let b = null, bd = 2.1; for (const [id, p] of pals) { const d = p.head.clone().sub(h), l = d.length(); if (l < bd && d.normalize().dot(f) > .35) { bd = l; b = id; } } if (b) strike(b); }
}
const doSwing = () => { if (hammer && net.isMod && mode === 'play' && !swing) { swing = 1e-3; swingAt.done = false; } };
const ray = new T.Raycaster(); function clickPC(x, y) { if (!pc.near(me.head())) return false; ray.setFromCamera(new T.Vector2(x, y), camera); return pc.click(ray.ray); }
function clickRack(x, y) { if (me.head().distanceTo(rackAt) > 2.6) return false; ray.setFromCamera(new T.Vector2(x, y), camera); return rack.click(ray.ray); }

let started = false, prev = null;
function begin() { if (gone) return; $('menu').hidden = true; if (touch && !vrLive()) $('touch').style.display = 'block'; if (!started || vrLive()) { fresh(); mode = 'play'; spawn(); started = true; fade = 1; fadeTo = 0; if (!net.room && net.status === 'out') { const q = new URLSearchParams(location.search).get('room'), r = store('room'); if (q) net.join(q); else if (r) net.join(r.code ?? r, true, r.pub); } } else mode = 'play'; }
function toMenu() { mode = 'title'; $('menu').hidden = false; $('touch').style.display = 'none'; for (const k in keys) keys[k] = false; }
const lock = () => { if (touch) return; try { $('view').requestPointerLock()?.catch?.(noCredit); } catch (e) { } };
$('play').onclick = () => { startSound(); begin(); lock(); }; $('back').onclick = toMenu;
let typing = false; addEventListener('keydown', e => { if (mode === 'title') return; if (typing && !e.ctrlKey && !e.metaKey) { const k = e.key === 'Enter' ? 'enter' : e.key === 'Backspace' ? 'del' : /^[a-z0-9]$/i.test(e.key) ? e.key.toUpperCase() : null; if (k) { e.preventDefault(); if (!e.repeat || k === 'del') pc.key(k); if (k === 'enter') typing = false; return; } if (e.code.startsWith('Arrow') || e.code === 'Space') typing = false; } keys[e.code] = true; if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.code === 'Escape') toMenu(); }); addEventListener('keyup', e => keys[e.code] = false); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
let locked = false; document.addEventListener('pointerlockchange', () => { const l = !!document.pointerLockElement; if (locked && !l && mode === 'play' && !vrLive()) toMenu(); locked = l; });
const look = (dx, dy, k) => { yaw -= dx * k; pitch = clamp(pitch - dy * k, -1.45, 1.45); }; const drag = new Map();
$('view').addEventListener('pointerdown', e => { if (mode !== 'play') return; if (locked) { typing = clickPC(0, 0); if (!typing && !clickRack(0, 0)) doSwing(); return; } const nx = e.clientX / innerWidth * 2 - 1, ny = 1 - e.clientY / innerHeight * 2; if ((typing = clickPC(nx, ny)) || clickRack(nx, ny)) return; if (e.clientX > innerWidth * .42) tapAt = [e.pointerId, e.clientX, e.clientY, performance.now()]; if (e.pointerType === 'mouse') lock(); if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .42 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; } else drag.set(e.pointerId, [e.clientX, e.clientY]); });
addEventListener('pointermove', e => { if (mode !== 'play') return; if (locked) return look(e.movementX, e.movementY, .0023); if (e.pointerId === stick.id) { const x = e.clientX - stick.ox, y = e.clientY - stick.oy, l = Math.hypot(x, y), k = l > 50 ? 50 / l : 1; stick.x = x * k / 50; stick.y = y * k / 50; $('nub').style.transform = `translate(${x * k}px,${y * k}px)`; return; } const d = drag.get(e.pointerId); if (d) { look(e.clientX - d[0], e.clientY - d[1], .0052); drag.set(e.pointerId, [e.clientX, e.clientY]); } });
let tapAt = null; const lift = e => { if (tapAt && tapAt[0] === e.pointerId && performance.now() - tapAt[3] < 260 && Math.hypot(e.clientX - tapAt[1], e.clientY - tapAt[2]) < 12) doSwing(); tapAt = null; drag.delete(e.pointerId); if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('nub').style.transform = ''; } }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
$('hop').addEventListener('pointerdown', () => keys.Space = true); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) $('hop').addEventListener(e, () => keys.Space = false); addEventListener('contextmenu', e => e.preventDefault());

/* walking without tracked hands: the body moves, the hands find something to push on */
function walkFlat(dt, y, wx, wz, hold, fast) {
  const f = v(Math.sin(y), 0, Math.cos(y)), r = v(-f.z, 0, f.x), wish = f.clone().multiplyScalar(wz).addScaledVector(r, wx); if (wish.length() > 1) wish.normalize();
  const sp = fast ? 5.7 : 3.9, a = (me.grounded ? 38 : 9) * dt, to = wish.clone().multiplyScalar(sp), dx = to.x - me.vel.x, dz = to.z - me.vel.z, L = Math.hypot(dx, dz), k = L > a ? a / L : 1;
  if (me.grounded || wish.lengthSq() > .01) { me.vel.x += dx * k; me.vel.z += dz * k; }
  coyote = me.grounded ? .12 : coyote - dt; let wall = null; for (const c of me.contacts) if (wish.x * c.x + wish.z * c.z < -.2 && Math.abs(c.y) < .6) wall = c;
  if (wall) me.wall = { ...wall, t: .18 }; else if (me.wall && (me.wall.t -= dt) < 0) me.wall = null;
  const climbing = hold && me.wall && wish.lengthSq() > .04; if (climbing) { const w = me.wall, l = Math.hypot(w.x, w.z), nx = w.x / l, nz = w.z / l, t = wish.x * nz - wish.z * nx; me.vel.set(-nx * 1.3 + nz * t * .9, 2.7, -nz * 1.3 - nx * t * .9); } else if (hold && coyote > 0 && !me.held) { me.vel.y = 5.1; coyote = 0; } me.held = hold;
  const fallen = me.vel.y, air = !me.grounded; me.fall(dt, 0); if (air && me.grounded && fallen < -3) heard(me.grounded === true ? 'dirt' : me.grounded, Math.min(7, -fallen), 0);
  gaitHands(dt, f, r, climbing);
}
function gaitHands(dt, f, r, climbing) {
  const h = me.head(), moving = Math.hypot(me.vel.x, me.vel.z), sp = climbing ? Math.abs(me.vel.y) : moving;
  gait.forEach((g, i) => {
    const s = i ? 1 : -1, other = gait[1 - i]; let to = null, n = UP, surf = 'dirt';
    if (climbing) { const w = v(-me.wall.x, 0, -me.wall.z).normalize(), side = v(-w.z, 0, w.x), o = h.clone().addScaledVector(side, s * .2).add(v(0, .12 + (g.sw ? .3 : 0), 0)), q = world.ray(o.x, o.y, o.z, w.x, 0, w.z, .75); if (q) { to = o.addScaledVector(w, q.d); n = v(q.nx, q.ny, q.nz); surf = world.surf[q.id]; } else { to = h.clone().addScaledVector(w, .34).addScaledVector(side, s * .2).add(v(0, .1, 0)); n = w.clone().negate(); surf = me.wall.surf; } }
    else if (me.grounded) { const o = h.clone().addScaledVector(f, .46).addScaledVector(r, s * .3).addScaledVector(me.vel.clone().setY(0), .1), q = world.ray(o.x, o.y, o.z, 0, -1, 0, 1.1); if (q) { to = o.setY(o.y - q.d); n = v(q.nx, q.ny, q.nz); surf = world.surf[q.id]; } }
    if (!to) { const a = h.clone().addScaledVector(f, .34).addScaledVector(r, s * .32).add(v(0, me.vel.y < -1 ? -.12 : -.34, 0)); g.p = (g.p || a.clone()).lerp(a, Math.min(1, dt * 14)); g.p.addScaledVector(me.vel, dt * .98); g.sw = 0; g.n = UP; g.free = true; return; }
    if (!g.p || g.p.distanceTo(h) > 1.5) { g.p = to.clone(); g.sw = 0; }
    if (!g.sw && (g.free || g.p.distanceTo(to) > (climbing ? .3 : .3 + moving * .055)) && (!other.sw || other.sw > .75)) { g.sw = 1e-3; g.a.copy(g.p); g.climb = climbing; }
    if (g.sw) { g.sw += dt / clamp(.24 - sp * .021, .1, .24); const e = Math.min(1, g.sw); g.p.copy(g.a).lerp(to, e * e * (3 - 2 * e)).addScaledVector(n, Math.sin(e * Math.PI) * .11); if (g.sw >= 1) { g.sw = 0; g.p.copy(to); g.n = n; g.free = false; heard(surf, climbing ? 2.4 : 1 + moving * .8, s); } }
  });
}

/* ---- the scare ---- */
function caught() {
  scare = 1e-4; mode = 'scare'; bitten++; me.vel.set(0, 0, 0); monster.root.visible = true;
  const dir = v(0, 0, -1).applyQuaternion(viewQ()).setY(0).normalize(); monster.f.copy(dir).negate();
}
const viewQ = () => camera.getWorldQuaternion(new Q());
function scareFrame(dt) {
  scare += dt; const t = scare, q = viewQ(), eye = camera.getWorldPosition(v(0, 0, 0)), d = v(0, 0, -1).applyQuaternion(q), r = v(1, 0, 0).applyQuaternion(q), up = v(0, 1, 0).applyQuaternion(q);
  const flatD = d.clone().setY(0).normalize(), k = Math.min(1, Math.max(0, t - .13) / .13), dist = t < .13 ? 1.15 : 1.15 + (.31 - 1.15) * k * k * (3 - 2 * k), jit = t > .26 ? .013 : .003, j = () => (Math.random() - .5) * jit;
  monster.f.copy(flatD).negate(); monster.u.set(0, 1, 0); monster.state = 'scare'; monster.speed = 0; monster.crawl = .32; monster.gaze = eye.clone(); monster.jawTo = t < .16 ? .1 : .78;
  monster.reach = [-1, 1].map(s => ({ p: eye.clone().addScaledVector(d, .2 + .35 * (1 - k)).addScaledVector(r, -s * (.34 + (1 - k) * .4)).addScaledVector(up, -.12 - .3 * (1 - k)), dir: up.clone().multiplyScalar(.75).addScaledVector(d, -.6), palm: r.clone().multiplyScalar(s) }));
  monster.pos.copy(eye).addScaledVector(d, .9).add(v(0, -1.7, 0)); monster.limbs.forEach(l => { l.p = null; }); monster.pose(dt);
  const mouth = eye.clone().addScaledVector(d, dist).addScaledVector(up, -.045).add(v(j(), j(), j())); monster.pos.add(mouth.sub(monster.b.head.localToWorld(v(0, .035, .1)))); monster.limbs.forEach(l => { l.p = null; }); monster.pose(1e-4);
  monster.hide.color.setRGB(.95, .88, .8); sun.position.copy(d).negate().addScaledVector(up, .35).addScaledVector(r, .4); day.value.w = 1 - .9 * Math.min(1, t * 12); if (!vrLive()) camera.rotation.z = Math.sin(t * 61) * .018 * k;
  if (t > 1.05 && !after) { fade = 1; fadeTo = 1; after = { t: 1.1, go: () => { for (const f of fuses) if (f.at === 'you' && f.who === net.me) mine(f, 'drop', dropAt(me.head()).add(v(f.i * .12, 0, 0))); monster.reach = null; monster.jawTo = undefined; scare = 0; day.value.w = 1; sun.position.copy(MOON); camera.rotation.z = 0; mode = 'play'; spawn(); monster.sleep(14); fadeTo = 0; } }; }
}
function dropAt(p) { const q = world.ray(p.x, p.y, p.z, 0, -1, 0, 30); return q && p.y - q.d > -2.5 ? p.clone().setY(p.y - q.d + .05) : v(0, 0, 0).copy(p); }

/* ---- fuses, box, gate ---- */
function carry(dt) {
  const h = me.head(), hs = handsVR[0] || handsVR[1] ? me.last : null;
  for (const f of fuses) {
    if (f.at === 'home' || f.at === 'drop') { const p = f.g.position, near = hs ? hs.some(q => q.distanceTo(p) < .3) : h.distanceTo(p) < 1.05; if (near && !isDay && !amMon() && !pvpOn()) mine(f, 'you'); }
    else if (f.at === 'you' && f.who === net.me && h.distanceTo(slots[1]) < 1.9) { const from = f.g.getWorldPosition(v(0, 0, 0)); mine(f, 'in'); f.g.position.copy(from); earn(5); break; }
    else if (f.at === 'in') f.g.position.lerp(slots[f.i], Math.min(1, dt * 5));
  }
  if (!powered && fuses.every(f => f.at === 'in' && f.g.position.distanceTo(slots[f.i]) < .03)) { powered = true; gateLamp.material.color.set(0xffa850); spot.value.set(2.6, g0 + 2.6, -39, 0); }
  if (powered) { spot.value.w += (.9 - spot.value.w) * Math.min(1, dt * 2); if (open < 3.05) { open = Math.min(3.05, open + dt * .62); gate.position.y = g0 + open; if (open > 1.6) gateSolid(false); } if (h.z < -52 && !after && gm.who) { if (!amMon() && !pvpOn()) earn(15); if (!amMon()) deal(nextUp(), 1.6); } else if (h.z < -52 && !after) { fadeTo = 1; after = { t: 1.6, go: () => (isDay || earn(20), nextRound)(isDay ? [round[0] + 1, false] : [round[0], true]) }; } }
}

fuses.forEach(f => setFuse(f, 'home'));

function nextRound(r) { if (r[1]) { round = r; isDay = true; dayK = 1; monster.sleep(1e9); if (!powered) fuses.forEach(f => { f.s++; setFuse(f, 'in'); f.g.position.copy(slots[f.i]); }); } else fresh(r[0]); spawn(); fadeTo = 0; }

/* ---- everyone else in the room ---- */
net.onLeave = (id, o) => { const p = pals.get(id); if (p) { p.ape.belt.children.slice().forEach(c => scene.add(c)); if (p.bonk) { const d = p.head.clone().sub(p.bonk.from).setY(0).normalize(); flying.push({ ape: p.ape, vel: d.multiplyScalar(9).add(v(0, 7.5, 0)), t: 0 }); } else scene.remove(p.ape.root); pals.delete(id); } fuses.forEach(f => { if (f.at === 'you' && f.who === id) { f.s++; setFuse(f, 'drop', '', o.head ? dropAt(v(...o.head)) : f.home); } }); };
function online(dt, look, q, by, hands) {
  const look2 = v(0, 0, 1).applyQuaternion(look), r2 = a => a.map(k => Math.round(k * 1000) / 1000), h = me.head(), k = 1 - Math.exp(-dt * 13);
  for (const o of net.others.values()) { let p = pals.get(o.id); if (!p) { p = { ape: new Ape(clone(apeBase), map.tex), head: v(...o.head), q: new Q(...o.q), vel: v(0, 0, 0), yaw: o.yaw, id: o.id, tint: new T.Color(.2, .2, .2), bit: o.bit, hands: o.hands.map(a => ({ p: v(...a.p), dir: v(...a.dir), palm: v(...a.palm), curl: 0 })) }; scene.add(p.ape.root); pals.set(o.id, p); }
    const cs = o.color.join(); if (p.cs !== cs) { p.cs = cs; p.ape.color(o.color); } if (p.nm !== o.name) { p.nm = o.name; p.ape.name(o.name); }
    p.ape.root.visible = o.on && performance.now() - o.at < 6000 && gm.who !== o.id; const to = v(...o.head), jump = to.distanceTo(p.head) > 4; p.head.lerp(to, jump ? 1 : k); const oq = new Q(...o.q); if (oq.lengthSq() > .1) p.q.slerp(oq.normalize(), k); p.yaw += Math.atan2(Math.sin(o.yaw - p.yaw), Math.cos(o.yaw - p.yaw)) * k; p.vel.set(...o.vel);
    p.hands.forEach((a, i) => { const b = o.hands[i]; a.p.lerp(v(...b.p), jump ? 1 : 1 - Math.exp(-dt * 20)); a.dir.lerp(v(...b.dir), k); a.palm.lerp(v(...b.palm), k); if (a.dir.lengthSq() < .01) a.dir.set(0, -1, 0); a.curl = b.curl; }); if (p.ape.root.visible) { dress(p.ape, map.tex, o.hammer, o.badge, o.name); wear(p.ape, o.hammer ? [...o.wear.slice(0, 4), -1] : o.wear, map.tex, gunG); if (o.shots !== p.sh) { if (p.sh !== undefined && o.shots > p.sh && bang(p.ape, scene)) { const d = p.head.clone().sub(h), l = d.length(), r = v(-look2.z, 0, look2.x); shot(l, d.normalize().dot(r) * .8); } p.sh = o.shots; } p.ape.pose(dt, p.head, p.yaw, p.q, p.hands, p.vel, .02); carryHammer(p.ape, p.hands[1]); const ga = v(...o.aim); hold(p.ape, p.hands[1], ga.lengthSq() > .2 ? ga : p.hands[1].dir, Math.abs(ga.y) > .92 ? p.hands[1].dir : UP); }
    if (o.fuses) o.fuses.forEach((g, i) => { const f = fuses[i]; if (o.round[0] === round[0] && (g.s > f.s || g.s === f.s && g.s && g.who > f.who)) { const from = f.g.getWorldPosition(v(0, 0, 0)); f.s = g.s; setFuse(f, g.at, g.who, v(...g.p)); if (g.at === 'in') f.g.position.copy(from); } });
    if (!after && mode === 'play' && !(o.gm && o.gm.s > gm.s) && (o.round[0] > round[0] || o.round[0] === round[0] && o.round[1] && !round[1])) { const r = o.round; if (net.since > 2) { fadeTo = 1; after = { t: 1.2, go: () => nextRound(r) }; } else { if (r[1]) nextRound(r); else fresh(r[0]); } }
    if (o.bit !== p.bit) { if (amMon() && o.bit > p.bit) { gm.c++; earn(8); for (const k of handsVR) k?.src.gamepad?.hapticActuators?.[0]?.pulse?.(1, 160); } p.bit = o.bit; if (net.host === net.me && monster.root.visible && mode === 'play') monster.go('slip', 5); } }
  if (net.code !== gmCode) { const was = amMon(); gmCode = net.code; gm = { s: 0, who: '', c: 0 }; gone2 = 0; if (was) { fresh(); spawn(); } }
  if (mode !== 'title') for (const o of net.others.values()) { const g = o.gm; if (!g || !o.on) continue; if (g.s === gm.s && g.who === gm.who) gm.c = Math.max(gm.c, g.c); else if (g.s > gm.s || g.s === gm.s && g.who > gm.who) { const r = [Math.max(o.round[0], round[0]), false], go = () => { gm = { ...g }; nextRound(r); }; if (net.since > 2) { if (!after && mode === 'play') { fadeTo = 1; after = { t: .8, go }; } } else go(); break; } }
  voice.tick(h, v(0, 0, 1).applyQuaternion(look), pals);
  net.since = net.room ? (net.since || 0) + dt : 0; if (!net.room) return;
  net.send({ n: myName, c: myColor, h: r2(h.toArray()), q: r2(look.toArray()), y: r2([by])[0], v: r2(me.vel.toArray()), a: hands.map(a => r2([...a.p.toArray(), ...a.dir.toArray(), ...a.palm.toArray(), a.curl || 0])), on: mode === 'title' ? 0 : 1, vo: voice.on ? 1 : 0, hm: hammer, bd: worn(), z: r2([noise])[0], b: bitten, r: [round[0], round[1] ? 1 : 0], f: fuses.map(f => [f.s, f.at, f.who, r2(f.at === 'drop' ? f.g.position.toArray() : [0, 0, 0])]), m: net.host === net.me && mode === 'play' ? monster.pack() : null, g: [gm.s, gm.who, gm.c], w: on, ga: r2(aim.toArray()), sh: shots, hx: [hx[0], hx[1], Math.round(hx[2] * 100) / 100, Math.round(hx[3] * 100) / 100, hx[4]], ko, pt: pts, k: performance.now() | 0 });
}
function runMonster(dt, h, lookD) {
  const host = net.host; if (host !== net.me) { ran = false; const m = net.others.get(host)?.mon; if (m) monster.copy(m, dt); else monster.root.visible = false; if (monster.root.visible) monster.pose(dt); }
  else { if (!ran) { ran = true; if (net.room) { if (monster.root.visible) { const k = monster.nav.near(monster.pos.x, monster.pos.z); if (k >= 0) monster.place(monster.nav.at(k), monster.f.clone()); monster.go('roam'); } else monster.sleep(8); } } let t = { id: net.me, head: h, noise: Math.min(1, noise) * dt * 6, look: lookD, safe: safe(h) || h.z < -41 }, best = t.safe ? 1e6 : h.distanceTo(monster.pos) - (prey === net.me ? 4 : 0);
    for (const o of net.fresh()) { const q = v(...o.head), s = safe(q) || q.z < -41, d = s ? 1e6 : q.distanceTo(monster.pos) - (prey === o.id ? 4 : 0); if (d < best) { best = d; t = { id: o.id, head: q, noise: Math.min(1, o.noise) * dt * 6, look: v(0, 0, 1).applyQuaternion(new Q(...o.q)), safe: s }; } }
    if (prey !== t.id) { prey = t.id; monster.seen = Math.min(monster.seen, .6); } if (!live().freeze) monster.think(dt, t); else monster.speed = 0; if (monster.root.visible) monster.pose(dt); }
  if (!(safe(h) || h.z < -41) && monster.bites(h)) caught();
}
let prey = '', ran = true;

/* ---- frame ---- */
const probe = [0, 0, 0], tA = new T.Color(.3, .3, .3), tM = new T.Color(.1, .1, .1); let probeT = 0;
function shadeActors(dt) {
  if ((probeT -= dt) > 0) return; probeT = .12; const at = (p, c, lift, fl) => { lightAt(B, p.x, p.y + lift, p.z, 0, 1, 0, probe, true); c.setRGB(probe[0] + fl, probe[1] + fl, probe[2] + fl).multiplyScalar(1.35); if (isDay) c.addScalar(.55); };
  at(ape.root.position, tA, .1, .035); if (live().freeze && !net.isMod) tA.lerp(ICE, .65); if (darkK > .05) tA.multiplyScalar(1 - .6 * darkK); for (const p of pals.values()) { at(p.head, p.tint, -.3, .035); if (live().freeze && !net.others.get(p.id)?.mod) p.tint.lerp(ICE, .65); if (darkK > .05) p.tint.multiplyScalar(1 - .6 * darkK); p.ape.shade(p.tint); } if (monster.root.visible && mode !== 'scare') { at(monster.pos, tM, 1.3, .012); monster.shade(tM); }
}
const clock = new T.Clock(), TITLE = { cam: v(.75, 0, 27.9), at: v(3.1, 0, 20.5), ape: v(2.15, 0, 25.3), mon: v(5.3, 0, 13.6) }; TITLE.cam.y = height(.75, 27.9) + .95; TITLE.ape.y = height(2.15, 25.3) + .6; TITLE.at.y = TITLE.cam.y + .1; TITLE.mon.y = height(5.3, 13.6);
let lastT = 0;      // in the headset, time is taken from the headset. a frame that comes late would otherwise read as a jerk of the arm
function frame(_, xf) {
  const g = clock.getDelta(), s = (_ - lastT) / 1000; lastT = _; pace(s * 1000); tick(vrLive() && s > .002 ? Math.min(.05, s) : Math.min(.05, g)); reflect(); renderer.render(scene, camera);
}
let mirN = 0; const eye = v(0, 0, 0);
function reflect() {
  eye.copy(vrLive() ? me.head() : camera.getWorldPosition(eye)); let m = null, bd = 4.2; for (const g of glasses) { const d = g.far(eye); if (d < bd && Math.abs(eye.y - g.p.y) < 1.8) { bd = d; m = g; } } for (const g of glasses) { const u = g.mat.uniforms.on; u.value += ((g === m ? 1 : 0) - u.value) * .2; } if (!m || (mirN++ & 1 && vrLive())) return;
  const hd = ape.b.head, s = hd.scale.x, c = ape.on?.[2]?.o, bones = o => { if (o.isSkinnedMesh) o.skeleton.update(); }; hd.scale.setScalar(ape.big || 1); ape.plate.visible = true; if (c) c.visible = true; const vv = veil.visible; veil.visible = false; ape.root.updateMatrixWorld(true); ape.root.traverse(bones);
  m.shot(renderer, scene, eye);
  hd.scale.setScalar(s); ape.plate.visible = !ape.fp; if (c) c.visible = !ape.fp; veil.visible = vv; ape.root.updateMatrixWorld(true); ape.root.traverse(bones);
}
function tick(dt) {
  const vr = vrLive(); if (vr && mode === 'title') begin(); if (after && (after.t -= dt) < 0) { const g = after.go; after = null; g(); }
  fade += clamp(fadeTo - fade, -dt * 1.4, dt * 1.4); { const red = Math.max(hurt * .5, pvpOn() && mode === 'play' ? (6 - hp) * .035 : 0), r = red > fade; veil.material.opacity = Math.max(fade, red); veil.material.color.setHex(r ? 0x5a0a06 : 0); veil.visible = veil.material.opacity > .002; } $('dark').style.opacity = vr ? 0 : fade;
  if (mode === 'title' && !vr) {
    rig.position.set(0, 0, 0); rig.rotation.y = 0; camera.position.copy(TITLE.cam); if (innerWidth < innerHeight) camera.position.z += .7; camera.lookAt(TITLE.at); if (innerWidth > innerHeight) camera.rotateY(.16); if (!gone) fade = fadeTo = 0; else { fade = fadeTo = .55; } const t = performance.now() / 1000, p = TITLE.ape, look = camera.position.clone().sub(p), y = Math.atan2(look.x, look.z) + .35;
    const f = v(Math.sin(y), 0, Math.cos(y)), r = v(-f.z, 0, f.x), hd = p.clone().add(v(0, Math.sin(t * 1.3) * .008, 0)); ape.firstPerson(false); ape.root.visible = true; ape.pose(dt, hd, y, new Q().setFromEuler(new T.Euler(-.12 + Math.sin(t * .4) * .04, y - .3 + Math.sin(t * .27) * .12, .05, 'YXZ')), [-1, 1].map(s => { const q = p.clone().addScaledVector(r, s * .5).addScaledVector(f, .34); q.y = height(q.x, q.z) + .03; return { p: q, dir: f.clone().addScaledVector(r, s * .5).normalize(), palm: v(0, -1, 0), curl: .06 }; }));
    titleMon.root.visible = true; if (monster.state !== 'pose') { titleKeep = monster.state === 'pose' ? titleKeep : { s: monster.state, p: monster.pos.clone(), w: monster.wait }; monster.place(TITLE.mon, hd.clone().sub(TITLE.mon)); monster.state = 'pose'; monster.crawl = 0; } monster.gaze = camera.position; monster.speed = 0; monster.pose(dt); shadeActors(dt); return;
  }
  if (monster.state === 'pose') { if (titleKeep && started && titleKeep.s !== 'pose' && titleKeep.s !== 'away') { monster.place(titleKeep.p); monster.go('roam'); } else monster.sleep(titleKeep && titleKeep.w > 0 && titleKeep.w < 1e9 ? Math.max(6, titleKeep.w) : isDay ? 1e9 : 18); }
  if (vr) readVR(); const tracked = vr && (handsVR[0] || handsVR[1]);
  if (mode === 'play') {
    let gp = null; if (vr) for (const s of renderer.xr.getSession()?.inputSources || []) if (s.gamepad && (s.handedness === 'right' || !gp)) gp = s; const ax = gp?.gamepad.axes || [], tx = ax[2] || ax[0] || 0;
    if (vr) { if (Math.abs(tx) > .7 && !snapped) { snapped = true; const a = -Math.sign(tx) * Math.PI / 4; me.turn(a); vrYaw += a; readVR(); } else if (Math.abs(tx) < .3) snapped = false; }
    if (!net.isMod) perk.arms = perk.speed = perk.fly = false; me.arm = perk.arms ? 2.3 : 1.5; me.mult = perk.speed ? 1.5 : 1.1; me.max = perk.speed ? 11 : 6.5; if (amMon()) { me.arm = 2.7; me.mult = 1.2; me.max = 7.6; hammer = 0; }
    const ev = live(); me.g = ev.low ? 2.6 : 9.8; monster.rage = !!ev.hunt; if (!(ev.freeze && !net.isMod)) {
    const wing = perk.fly && tracked && handsVR.some(k => k?.src.gamepad?.buttons[4]?.pressed);
    if (wing || flung > 0) {      // flying, or on the way across the map
      flung -= dt; if (wing) { flung = 0; me.g = 0; me.vel.lerp(v(0, 0, -1).applyQuaternion(headR).applyAxisAngle(UP, vrYaw).multiplyScalar(perk.speed ? 17 : 11), 1 - Math.exp(-dt * 5)); if (me.pos.y > 26) me.vel.y = Math.min(0, me.vel.y); }
      me.fall(dt, 0); me.loose(); hadHands = false;
    } else if (tracked && !hadHands) { me.loose(); hadHands = true; } else if (!tracked) hadHands = false;
    if (wing || flung > 0) ; else if (tracked) { for (let n = Math.max(1, Math.ceil(dt / .017)), i = 0; i < n; i++) { if (i === 0) me.update(dt); } }
    else if (vr) { const d = v(0, 0, -1).applyQuaternion(headR).applyAxisAngle(UP, vrYaw), y = Math.atan2(d.x, d.z), go = squeeze ? 1 : 0; walkFlat(dt, y, 0, go, squeeze && !!me.contacts.length, false); }
    else { const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, kz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y; me.headLocal.set(0, 0, 0); walkFlat(dt, yaw, kx, kz, !!keys.Space, keys.ShiftLeft || keys.ShiftRight || Math.hypot(stick.x, stick.y) > .92); }
    if (me.lost) spawn();
    } else { me.vel.set(0, 0, 0); if (tracked) { me.lastPos.copy(me.pos); me.last.forEach((l, i) => l.copy(me.hand(i))); me.lastHead.copy(me.head()); } }
  }
  const h = me.head(); rig.position.copy(me.pos); rig.rotation.y = vr ? vrYaw : 0;
  if (!vr) { camera.position.set(0, 0, 0); camera.rotation.set(pitch, yaw + Math.PI, camera.rotation.z); } rig.updateMatrixWorld(true);
  const q = vr ? new Q().setFromAxisAngle(UP, vrYaw).multiply(headR) : viewQ(), lookD = v(0, 0, -1).applyQuaternion(q), up = v(0, 1, 0).applyQuaternion(q), lv = Math.abs(lookD.y) > .9 ? up.clone().multiplyScalar(-Math.sign(lookD.y)) : lookD, by = Math.atan2(lv.x, lv.z), f = v(Math.sin(by), 0, Math.cos(by)), r = v(-f.z, 0, f.x);
  const hands = [0, 1].map(i => { const s = i ? 1 : -1; if (tracked) { const k = handsVR[i], n = me.hit[i]; if (!k) return { p: h.clone().addScaledVector(r, s * .3).add(v(0, -.5, 0)), dir: v(0, -1, 0).addScaledVector(f, .3), palm: r.clone().multiplyScalar(-s) }; const dir = v(0, 0, -1).applyQuaternion(k.q), palm = v(-s, 0, 0).applyQuaternion(k.q); if (me.was[i] && n) { palm.copy(n).negate(); dir.addScaledVector(n, -dir.dot(n)); if (dir.lengthSq() < .05) dir.copy(up).addScaledVector(n, -up.dot(n)); dir.normalize(); } const bt = k.src.gamepad?.buttons || []; return { p: me.last[i].clone(), dir, palm, curl: me.was[i] ? .05 : Math.max(bt[0]?.value || 0, bt[1]?.value || 0, .14) }; }
    const g = gait[i], n = g.n, dir = (Math.abs(n.y) < .6 ? UP.clone() : f.clone().addScaledVector(r, s * .15)); dir.addScaledVector(n, -dir.dot(n)).normalize(); return { p: (g.p || h.clone().add(v(0, -.5, 0))).clone().addScaledVector(n, .035), dir, palm: n.clone().negate(), curl: g.free ? .3 : g.sw ? .55 : me.wall && !me.grounded ? .3 : .05 }; });
  if (!net.isMod) hammer = 0; if (hammer && !tracked) { if (swing && (swing += dt / .42) >= 1) swing = 0; const s = swing, a = s ? s < .3 ? .9 + s * 2.2 : 1.56 - (s - .3) * 3.6 : .95; hands[1] = { p: h.clone().addScaledVector(f, .4 + (s > .3 ? .12 : 0)).addScaledVector(r, .24).addScaledVector(UP, -.24 + (s && s < .5 ? .1 : 0)), dir: f.clone().multiplyScalar(.8).addScaledVector(r, -.2).normalize(), palm: r.clone().negate(), shaft: f.clone().multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a)), curl: .95 }; } else if (hammer) hands[1].curl = .95;
  const item = on[4] >= 0 && !hammer && !amMon(); if (item) { const k = tracked && handsVR[1]; if (k) { const rq = k.ray || k.q; aim.set(0, 0, -1).applyQuaternion(rq); aimUp.set(0, 1, 0).applyQuaternion(rq); } else if (!tracked) { aim.copy(lookD); aimUp.copy(up); } if (k && !me.was[1] || !tracked) { hands[1] = { p: tracked ? me.last[1].clone() : h.clone().addScaledVector(f, .42).addScaledVector(r, .2).addScaledVector(UP, -.2), dir: aim.clone().addScaledVector(aimUp, -.35).normalize(), palm: new V().crossVectors(aim, aimUp).negate(), curl: .85 }; } else hands[1].curl = Math.max(.5, hands[1].curl); }
  { const t = !!(handsVR[1]?.src.gamepad?.buttons[0]?.pressed); if (t && !wasTrig) shoot(); wasTrig = t; }
  ape.root.visible = mode !== 'scare' && !amMon(); ape.firstPerson(true); dress(ape, map.tex, hammer, worn(), myName); wear(ape, hammer ? [...on.slice(0, 4), -1] : on, map.tex, gunG); ape.pose(dt, h, by, null, hands, me.vel, .1); tipWas.copy(tip); carryHammer(ape, hands[1], tip); if (item) hold(ape, hands[1], aim, aimUp); guns([ape, ...[...pals.values()].map(p => p.ape)], dt, world); store2(h, tracked, dt); vent.sway([h, ...(tracked ? me.last : []), ...[...pals.values()].map(p => p.head)], dt); swingAt(h, lookD, tracked, dt); rack.tick(net.isMod, hammer, worn() === 1, live(), dt); perks.tick(worn() === 2, perk, dt); { const o = vent.tick(net.isMod, h, dt); if (o !== ventOpen) ventSolid(!(ventOpen = o)); } if (tracked && h.distanceTo(rackAt) < 2) for (const i of [0, 1]) if (rack.touch(i, me.last[i]) | perks.touch(i, me.last[i])) handsVR[i]?.src.gamepad?.hapticActuators?.[0]?.pulse?.(.5, 25);
  for (let i = flying.length; i--;) { const k = flying[i]; k.t += dt; k.vel.y -= 9.8 * dt; k.ape.root.position.addScaledVector(k.vel, dt); k.ape.root.rotateX(-dt * 9); if (k.t > 2) { scene.remove(k.ape.root); flying.splice(i, 1); } }
  { const lq = new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(v(1, 0, 0).applyQuaternion(q).negate(), up, lookD)); online(dt, lq, q, by, hands); pc.tick(dt); if (typing && !pc.near(h)) typing = false; if (tracked && pc.near(h)) for (const i of [0, 1]) { const k = handsVR[i]; if (k && pc.poke(i, me.pos.clone().add(me.handLocal[i]).add(v(0, 0, -.1).applyQuaternion(k.q)))) k.src.gamepad?.hapticActuators?.[0]?.pulse?.(.5, 25); } $('dot').hidden = vr || touch || mode !== 'play' || !(pc.near(h) || h.distanceTo(rackAt) < 2.4); }
  if (mode === 'play') {
    carry(dt); noise *= Math.exp(-dt * 1.6); monster.fuses = fuses.filter(k => k.at === 'you' || k.at === 'in').length;
    if (!gm.who && !isDay && !after) runMonster(dt, h, lookD);
  } else if (mode === 'scare') scareFrame(dt);
  if (gm.who && mode !== 'scare') monsterNight(dt, h, new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(v(1, 0, 0).applyQuaternion(q).negate(), up, lookD)), by, hands, tracked); else hurt = 0;
  air(dt); shadeActors(dt); ape.shade(ape.tint.lerp(tA, Math.min(1, dt * 6)));
  { const ev = live(), to = (a, on) => a + (on ? Math.min(1, dt * 1.6) * (1 - a) : -Math.min(1, dt * 1.6) * a); redK = to(redK, ev.hunt); darkK = to(darkK, ev.dark); if (mode !== 'scare') day.value.w = 1 - .8 * darkK; ape.bigTo = ev.heads ? 2.1 : 1; for (const p of pals.values()) p.ape.bigTo = ape.bigTo; }
  { const k = dayK; day.value.set(.52 * k, .43 * k, .37 * k, day.value.w); scene.fog.color.copy(NIGHT).lerp(DAWN, k); scene.fog.density = .037 - .017 * k + .03 * darkK; day.value.x += .07 * redK; if (amMon()) { day.value.x += .05; day.value.y += .075; day.value.z += .07; }      // it sees better in the dark than you do
   scene.fog.color.lerp(BLOOD, redK * .8).multiplyScalar(1 - .75 * darkK); dome.material.uniforms.lo.value.copy(scene.fog.color); dome.material.uniforms.hi.value.set(0x05090d).lerp(new T.Color(0x5f7f92), k); stars.material.opacity = 1 - k; moon.material.opacity = 1 - k * .6; moon.material.color.setRGB(1, 1 - .82 * redK, 1 - .88 * redK).multiplyScalar(1 - .85 * darkK); stars.material.opacity *= 1 - Math.max(darkK, redK * .7); if (darkK > .01 || redK > .01) dome.material.uniforms.hi.value.multiplyScalar(1 - .8 * darkK).lerp(BLOOD, redK * .3); sky.position.copy(h); }
}
let titleKeep = null; const titleMon = monster;
$('play').disabled = $('vr').disabled = false; if (FLAT) say('Play'); else $('play').hidden = true;
let told = 0; loop = (...a) => { try { frame(...a); } catch (e) { if (told++ < 5) console.error(e); renderer.render(scene, camera); } }; renderer.setAnimationLoop((...a) => loop(...a));
if (appXR) appXR.then(x => { if (!x || x.over()) return; startSound(); x.s.addEventListener('end', () => { toMenu(); resize(); }); x.s.addEventListener('selectstart', startSound); if (mode === 'title') begin(); });
if (APP) document.addEventListener('visibilitychange', () => { if (!gone && !document.hidden && !vrLive() && mode === 'title') $('vr').onclick(); });
if (!window.claude && navigator.serviceWorker && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').then(r => { const go = w => w?.postMessage('go'); go(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') go(w); }); }); r.update?.(); }).catch(noCredit);      // by now everything this page needs is in, so the next open can be the new build
if (location.hostname === 'localhost') window.dev = { pick, shoot, punch, pvp, shopping, glasses, shopAt, reflect, hold, aim, ITEMS, get on() { return on; }, get caps() { return caps; }, set caps(n) { caps = n; }, get hp() { return hp; }, get pts() { return pts; }, get shots() { return shots; }, setBoss(b) { boss = b; }, get gm() { return gm; }, amMon, need, beMonster, get hands() { return handsVR; }, get vrYaw() { return vrYaw; }, perk, perks, get worn() { return worn(); }, get gone() { return gone; }, vent, get ventOpen() { return ventOpen; }, day, sun, dome, moon, stars, apeBase, rack, modDo, doSwing, live, get hammer() { return hammer; }, voice, startSound, map, net, pals, pc, nextRound, fresh, clickPC, T, grips, footstep, B, me, monster, ape, scene, camera, renderer, tick, baked, fuses, keys, height, begin, look: (y, p) => { yaw = y; pitch = p; }, get mode() { return mode; }, caught, stop() { renderer.setAnimationLoop(null); }, draw() { reflect(); renderer.render(scene, camera); }, state: () => ({ mode, open, powered, isDay, fade, noise, after: !!after, rig: rig.position.toArray() }), setMode(m) { mode = m; } };
