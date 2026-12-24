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
  for (const k in MATS) bank[k] = Array.from({ length: 5 }, () => make(MATS[k]));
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
