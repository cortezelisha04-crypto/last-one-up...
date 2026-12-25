// The only sounds in the game: your own hands hitting the ground, wood, rock and metal.
let ctx = null, out; const bank = {};
const rnd = (a, b) => a + Math.random() * (b - a);

const MATS = {   // thump: body of the hit. grains: grit. modes: ringing.
  grass: { thump: .55, f: 95, grains: 34, len: .17, lo: 1400, hi: 5200, g: .30 },
  dirt:  { thump: .85, f: 82, grains: 20, len: .11, lo: 500, hi: 2400, g: .34 },
  leaves:{ thump: .35, f: 100, grains: 46, len: .24, lo: 2200, hi: 7800, g: .34 },
  wood:  { thump: .7, f: 120, grains: 7, len: .05, lo: 700, hi: 2600, g: .2, modes: [[172, .09, .5], [291, .06, .34], [468, .04, .2], [803, .022, .1]] },
  bark:  { thump: .6, f: 105, grains: 26, len: .16, lo: 700, hi: 3400, g: .36, modes: [[148, .05, .25]] },
  rock:  { thump: .6, f: 130, grains: 12, len: .07, lo: 1300, hi: 4800, g: .34 },
  metal: { thump: .6, f: 118, grains: 7, len: .035, lo: 1800, hi: 4600, g: .2, modes: [[196, .24, .34], [343, .3, .3], [571, .22, .2], [902, .16, .12], [1483, .11, .07], [2310, .06, .035]] },
  water: { thump: .5, f: 110, grains: 40, len: .3, lo: 500, hi: 2600, g: .4 }
};

function make(m) {
  const sr = ctx.sampleRate, n = Math.floor(sr * .5), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const f = m.f * rnd(.9, 1.1); let ph = 0, lp = 0;
  for (let i = 0; i < n; i++) {               // soft low thump with a noisy front edge
    const t = i / sr, e = Math.min(1, t / .003) * Math.exp(-t / .034);
    ph += 2 * Math.PI * (f * (1 + 1.1 * Math.exp(-t / .012))) / sr;
    lp += (rnd(-1, 1) - lp) * .09;
    d[i] += m.thump * e * (Math.sin(ph) * .6 + lp * 1.9);
  }
  for (let k = 0; k < m.grains; k++) {        // each grain is one blade, chip or bit of grit
    const at = Math.floor(sr * m.len * Math.pow(Math.random(), 1.7)), fc = rnd(m.lo, m.hi), q = rnd(.5, .85), dec = rnd(.002, .011), a = m.g * rnd(.25, 1) * Math.exp(-at / sr / (m.len * .6));
    let x1 = 0, x2 = 0; const w = 2 * Math.PI * fc / sr, c = 2 * q * Math.cos(w), r2 = q * q;
    for (let i = 0; i < sr * dec * 6 && at + i < n; i++) { const s = rnd(-1, 1) * Math.exp(-i / sr / dec) * Math.min(1, i / 12), y = s * (1 - q) + c * x1 - r2 * x2; x2 = x1; x1 = y; d[at + i] += y * a * 1.6; }
  }
  for (const [hz, dec, a] of m.modes || []) { const h = hz * rnd(.96, 1.04), p = rnd(0, 6); for (let i = 0; i < n; i++) { const t = i / sr; d[i] += a * Math.sin(2 * Math.PI * h * t + p) * Math.exp(-t / dec) * Math.min(1, t / .002); } }
  let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) d[i] *= .8 / pk * Math.min(1, (n - i) / (sr * .03));
  return b;
}
export function startSound() {
  if (ctx) { ctx.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  ctx = new A(); out = ctx.createGain(); out.gain.value = .75; out.connect(ctx.destination);
  loadNoise(); for (const k in MATS) bank[k] = Array.from({ length: 5 }, () => make(MATS[k]));
}
// a pistol going off: the crack, the thump in your chest, the woods answering, then the slide coming home
let shots = null;
function makeShot(k) { const sr = ctx.sampleRate, n = Math.floor(sr * 1.5), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let l1 = 0, l2 = 0, l3 = 0, ph = 0; const taps = [.09, .17, .29, .46, .7].map(t => [t * rnd(.9, 1.1), rnd(.5, 1)]);
  for (let i = 0; i < n; i++) { const t = i / sr, w = rnd(-1, 1), at = Math.min(1, t / .0006); l1 += (w - l1) * .55; l2 += (w - l2) * .13; l3 += (w - l3) * .035; ph += 2 * Math.PI * (52 + 120 * Math.exp(-t / .018)) / sr; let x = at * ((w * .55 + l1 * .7) * Math.exp(-t / .011) * 1.5 + l2 * 2.6 * Math.exp(-t / .045) + Math.sin(ph) * .95 * Math.exp(-t / .06)); for (const [q, a] of taps) if (t > q) x += (l3 * 2.4 + l2 * .35) * a * .34 * Math.exp(-(t - q) / .13) * (1 - q); x += l3 * .9 * Math.exp(-t / .42) * Math.min(1, t / .03); d[i] = x; }
  for (const [at, hz, g] of [[.052, 2600, .2], [.128, 1900, .3], [.133, 3300, .16]]) for (let i = 0; i < sr * .03; i++) { const t = i / sr; d[Math.floor(at * sr) + i] += g * Math.exp(-t / .006) * (Math.sin(6.283 * hz * t) * .5 + rnd(-.6, .6)); }
  for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 1.5) * .8 * Math.min(1, (n - i) / (sr * .1)); return b; }
export function shot(dist = 0, pan = 0) { if (!ctx) return; shots ||= [0, 1, 2].map(makeShot); const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.(); s.buffer = shots[Math.random() * 3 | 0]; s.playbackRate.value = rnd(.96, 1.04); f.type = 'lowpass'; f.frequency.value = 15000 / (1 + dist * .14); g.gain.value = .9 / (1 + dist * .13); s.connect(f); f.connect(g); if (p) { p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(out); } else g.connect(out); s.start(); }
const lastPick = {};
export function step(surf, strength, side) {
  if (!ctx) return; const set = bank[surf] || bank.dirt;
  let i; do i = Math.floor(Math.random() * set.length); while (i === lastPick[surf]); lastPick[surf] = i;
  const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null, f = ctx.createBiquadFilter();
  s.buffer = set[i]; s.playbackRate.value = rnd(.9, 1.1);
  const v = Math.max(.12, Math.min(1, strength)); g.gain.value = v * .8; f.type = 'lowpass'; f.frequency.value = 1500 + 9000 * v;
  s.connect(f); f.connect(g); if (p) { p.pan.value = side * .35; g.connect(p); p.connect(out); } else g.connect(out);
  s.start();
}
export const audio = () => ctx;

// coco's two sounds, from files: one while he is after you, one while he has you
const noise = {}; let asked = false; async function loadNoise() { if (asked) return; asked = true; try { const j = await (await fetch('./noise.json')).json(); for (const k in j) noise[k] = await ctx.decodeAudioData(Uint8Array.from(atob(j[k]), c => c.charCodeAt(0)).buffer); } catch (e) { asked = false; } }
let voice = null; export const heardLog = { chase: 0, gore: 0 };
// called every frame. on: is he after somebody near enough to hear
export function chase(on, dist = 0, pan = 0) {
  if (!ctx || !noise.chase) return; const t = ctx.currentTime;
  if (!voice) { if (!on) return; const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.(); s.buffer = noise.chase; s.loop = true; s.loopStart = .05; s.loopEnd = noise.chase.duration - .06; f.type = 'lowpass'; g.gain.value = 0; s.connect(f); f.connect(g); if (p) { g.connect(p); p.connect(out); } else g.connect(out); s.start(0, .05); voice = { s, g, f, p, off: 0 }; heardLog.chase++; }
  const v = on ? 1.15 / (1 + (dist * .16) ** 1.5) : 0; voice.g.gain.setTargetAtTime(v, t, on ? .12 : .16); voice.f.frequency.setTargetAtTime(14000 / (1 + dist * .13), t, .1); voice.p?.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, pan)), t, .06); heardLog.now = v;
  if (on) voice.off = 0; else if (!voice.off) voice.off = t; else if (t - voice.off > 1.2) { voice.s.stop(); voice = null; }
}
export function tearing(dist = 0, pan = 0) { if (!ctx || !noise.gore) return; const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.(); s.buffer = noise.gore; f.type = 'lowpass'; f.frequency.value = 15000 / (1 + dist * .15); g.gain.value = 1 / (1 + dist * .16); s.connect(f); f.connect(g); if (p) { p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(out); } else g.connect(out); s.start(); heardLog.gore++; }

// the brute, once he is through a door
let roars = null; function makeRoar() { const sr = ctx.sampleRate, n = Math.floor(sr * 1.7), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), F = [[240, 90, .5], [610, 130, 1.15], [1150, 220, 1.1], [2300, 420, .7]].map(([f, w, g]) => ({ f, w, g, a: 0, b: 0 })); let ph = 0, sub = 0, lp = 0, hp = 0, hq = 0; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / .09) * Math.pow(Math.max(0, 1 - t / 1.68), .75), f0 = (92 - 34 * t + 16 * Math.exp(-(((t - .28) / .16) ** 2))) * (1 + .035 * Math.sin(t * 61) + .05 * (Math.random() - .5)); ph += f0 / sr; sub += f0 * .5 / sr; const saw = (ph % 1) * 2 - 1, noise = Math.random() * 2 - 1; lp += (noise - lp) * .3; const flut = .62 + .38 * Math.sin(6.283 * (27 + 5 * Math.sin(t * 9)) * t), src = (saw * .55 + ((sub % 1) * 2 - 1) * .5 + lp * 1.1) * flut, open = 1 + .32 * Math.sin(Math.min(1, t / .5) * 3.14); let y = 0; for (const q of F) { const r = Math.exp(-Math.PI * q.w / sr), c = 2 * r * Math.cos(6.283 * q.f * open / sr), z = src * (1 - r) * 2 + c * q.a - r * r * q.b; q.b = q.a; q.a = z; y += z * q.g; } hp += (y - hp) * .034; hq += (y - hp - hq) * .034; d[i] = Math.tanh((y - hp - hq) * 9) * e * .9; } return b; }
export function roar(dist = 0, pan = 0) { if (!ctx) return; roars ||= makeRoar(); const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.(); s.buffer = roars; s.playbackRate.value = rnd(.92, 1.03); f.type = 'lowpass'; f.frequency.value = 9000 / (1 + dist * .1); g.gain.value = 1 / (1 + dist * .09); s.connect(f); f.connect(g); if (p) { p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(out); } else g.connect(out); s.start(); }
// a fist going into something wet. only the brute makes this one
let guts = null; function makeGut() { const sr = ctx.sampleRate, n = Math.floor(sr * .55), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); let lp = 0, lp2 = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = Math.random() * 2 - 1; lp += (w - lp) * .09; lp2 += (w - lp2) * .32; d[i] = Math.sin(6.283 * (58 * t + 26 * (1 - Math.exp(-t * 24)) / 24)) * Math.exp(-t / .07) * 1.1 + lp * 2.6 * Math.exp(-t / .05) + lp2 * .5 * Math.exp(-t / .016); }
  for (let k = 0; k < 16; k++) { const at = Math.floor(sr * (.02 + Math.random() ** 1.6 * .34)), f = rnd(240, 900), len = Math.floor(sr * rnd(.01, .035)), g = rnd(.08, .34) * (1 - at / n); let q = 0, y = 0; for (let i = 0; i < len && at + i < n; i++) { const e = Math.sin(Math.PI * i / len), x = Math.random() * 2 - 1, w = 6.283 * f * (1 + .7 * i / len) / sr; q += w * (x - y - q * .35) ; y += w * q; d[at + i] += Math.tanh(y * 1.6) * e * g; } }
  for (let k = 0; k < 4; k++) { const at = Math.floor(sr * rnd(.004, .05)); for (let i = 0; i < sr * .006; i++) d[at + i] += (Math.random() * 2 - 1) * .5 * Math.exp(-i / (sr * .0016)); } for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * 1.25) * .85 * Math.min(1, (n - i) / (sr * .08)); return b; }
export function gut(dist = 0, pan = 0, loud = 1) { if (!ctx) return; guts ||= [0, 1, 2].map(makeGut); const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.(); s.buffer = guts[Math.random() * 3 | 0]; s.playbackRate.value = rnd(.88, 1.08); f.type = 'lowpass'; f.frequency.value = 7000 / (1 + dist * .2); g.gain.value = loud * .95 / (1 + dist * .22); s.connect(f); f.connect(g); if (p) { p.pan.value = Math.max(-.8, Math.min(.8, pan)); g.connect(p); p.connect(out); } else g.connect(out); s.start(); }
