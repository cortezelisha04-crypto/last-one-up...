// Small textures painted pixel by pixel, a few flat colours each.
import * as T from 'three';

export function seeded(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const N = 64;
function tileNoise(seed, cells) {       // smooth noise that wraps at the edges
  const r = seeded(seed), g = Array.from({ length: cells * cells }, r), s = t => t * t * (3 - 2 * t);
  return (x, y) => { x = x / N * cells; y = y / N * cells; const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j), a = (p, q) => g[((q % cells + cells) % cells) * cells + (p % cells + cells) % cells];
    return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; };
}
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const pick = (pal, v) => hex(pal[Math.max(0, Math.min(pal.length - 1, Math.floor(v * pal.length)))]);

function paint(fn, seed, alpha) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), r = seeded(seed);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = fn(x, y, r), o = (y * N + x) * 4; im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = p[3] ?? 255; }
  g.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.NearestFilter; t.minFilter = alpha ? T.NearestMipmapLinearFilter : T.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}

export function makeTextures() {
  const n = (s, c) => tileNoise(s, c), out = {};
  { const a = n(1, 5), b = n(2, 16); const blades = seeded(4), mark = new Map(); for (let i = 0; i < 190; i++) { const x = blades() * N | 0, y = blades() * N | 0, l = 2 + blades() * 4 | 0, v = blades() < .5 ? .2 : -.2; for (let k = 0; k < l; k++) mark.set(((y + k) % N) * N + x, v * (1 - k / l)); }
    out.grass = paint((x, y, r) => pick([0x2f3826, 0x39442b, 0x455031, 0x525c38, 0x606841], a(x, y) * .55 + b(x, y) * .4 + (mark.get(y * N + x) || 0) + r() * .08), 3); }
  { const a = n(5, 6), b = n(6, 20); out.dirt = paint((x, y, r) => r() < .012 ? hex(0x8a7a66) : pick([0x3f3126, 0x4b3a2c, 0x574433, 0x644e3a], a(x, y) * .6 + b(x, y) * .45), 7); }
  { const a = n(8, 5), b = n(9, 13), c = n(10, 7); out.rock = paint((x, y, r) => { const k = Math.abs(c(x, y) - .5); return k < .018 ? hex(0x2f2f2d) : pick([0x4a4a46, 0x585751, 0x67655d, 0x77746a], a(x, y) * .65 + b(x, y) * .38 + (k < .04 ? .12 : 0)); }, 11); }
  { const a = n(12, 4), b = n(13, 16); const w = n(14, 4); out.bark = paint((x, y) => { const u = x + w(x, y) * 7, k = (u % 8 + 8) % 8; return k < 1.6 ? hex(0x2a1f17) : pick([0x3d2d20, 0x4b3828, 0x5a4431, 0x69513a], b(x * 2, y * .5) * .7 + a(x, y) * .3 + (k < 3 ? .18 : 0) - (((y + (u / 8 | 0) * 13) % 21) < 1 ? .4 : 0)); }, 15); }
  { const a = n(16, 9), b = n(17, 22); out.leaf = paint((x, y, r) => pick([0x1c2a18, 0x26381e, 0x324826, 0x40582c, 0x506a35], a(x, y) * .6 + b(x, y) * .5 - .05 + r() * .06), 18); }
  { const a = n(19, 7), b = n(20, 32); out.pine = paint((x, y, r) => pick([0x15231c, 0x1c2f24, 0x263d2d, 0x314b35], a(x, y) * .35 + b(x * 2, y * .6) * .65 + ((x + (y >> 3) * 3) % 5 === 0 ? -.25 : .02) + r() * .05), 21); }
  { const a = n(22, 5), b = n(23, 32); const tone = [.1, -.08, .04, -.02]; out.plank = paint((x, y) => { const i = y >> 4, k = y & 15; if (k === 0) return hex(0x201812); const seam = (x + i * 23) % 64; if (seam === 0) return hex(0x2a2018); if ((seam === 3 || seam === 61) && (k === 4 || k === 12)) return hex(0x1b1613); return pick([0x4d3c2b, 0x5b4733, 0x6a543c, 0x786146, 0x867052], b(x * .35, y * 2) * .7 + a(x, y) * .25 + tone[i] + (k === 1 ? .15 : 0)); }, 24); }
  { const a = n(25, 6); out.shingle = paint((x, y, r) => { const i = y >> 3, k = y & 7, s = (x + (i & 1) * 5) % 10; if (k === 7 || s === 0) return hex(0x1d1b1a); const h = seeded(i * 31 + ((x + (i & 1) * 5) / 10 | 0) * 7)(); return pick([0x34302d, 0x403a35, 0x4b433c, 0x574c42], h * .6 + a(x, y) * .3 + r() * .1); }, 26); }
  { const a = n(27, 4), b = n(28, 24), s = n(29, 8); out.concrete = paint((x, y, r) => { if (y === 0 || x === 0) return hex(0x3c3b38); const st = s(x, y * .2); return pick([0x4f4e49, 0x5f5d57, 0x6e6b64, 0x7c7971], a(x, y) * .5 + b(x, y) * .35 + .12 - (st > .68 ? .3 : 0) + r() * .05); }, 30); }
  // things with holes in them: leaves on a twig, a fern, dead leaves on the ground
  { const g = new Map(), r = seeded(61), leaf = (x, y, a, l, w, c) => { for (let t = 0; t < l; t += .5) { const h = Math.sin(t / l * Math.PI) * w; for (let k = -h; k <= h; k += .5) { const px = Math.round(x + Math.cos(a) * t - Math.sin(a) * k), py = Math.round(y + Math.sin(a) * t + Math.cos(a) * k); if (px >= 0 && py >= 0 && px < 64 && py < 64) g.set(py * 64 + px, Math.abs(k) < .4 ? c + 1 : c); } } };
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = 4 + r() * 19; leaf(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, a + (r() - .5) * 1.7, 6 + r() * 4, 1.8 + r() * 1.4, r() * 3 | 0); } const pal = [0x26381e, 0x324826, 0x40582c, 0x54703a]; out.sprig = paint((x, y) => { const k = g.get(y * 64 + x); return k === undefined ? [0x2a, 0x3a, 0x20, 0] : hex(pal[k]); }, 62, true); }
  { const g = new Map(), set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 64 && y < 64) g.set(y * 64 + x, c); }; for (const [bx, lean, len] of [[32, 0, 60], [30, -.42, 50], [34, .42, 50]]) for (let t = 0; t < len; t += .5) { const x = bx + lean * t + lean * t * t * .009, y = 63 - t * (1 - Math.abs(lean) * .22), w = Math.sin(Math.min(1, t / len + .12) * Math.PI) * 9 + 1; set(x, y, 0); if ((t * 2 | 0) % 7 < 4) for (let k = 1; k < w; k += .5) { set(x - k, y - k * .55, k > w * .6 ? 2 : 1); set(x + k, y - k * .55, k > w * .6 ? 2 : 1); } } const pal = [0x2b3a1e, 0x3a5128, 0x4c6833]; out.fern = paint((x, y) => { const k = g.get(y * 64 + x); return k === undefined ? [0x35, 0x4a, 0x26, 0] : hex(pal[k]); }, 63, true); }
  { const g = new Map(), r = seeded(65), pal = [0x5a4326, 0x6b4d28, 0x4b3a24, 0x7a5a2c, 0x574a2b]; for (let i = 0; i < 34; i++) { const x = 5 + r() * 54, y = 5 + r() * 54, a = r() * 6.283, l = 4 + r() * 4, c = r() * 5 | 0; if (Math.hypot(x - 32, y - 32) > 29) continue; for (let t = 0; t < l; t += .5) { const h = Math.sin(t / l * Math.PI) * (1.2 + (i % 3) * .5); for (let k = -h; k <= h; k += .5) g.set(Math.round(y + Math.sin(a) * t + Math.cos(a) * k) * 64 + Math.round(x + Math.cos(a) * t - Math.sin(a) * k), c); } } out.litter = paint((x, y) => { const k = g.get(y * 64 + x); return k === undefined ? [0x50, 0x3e, 0x26, 0] : hex(pal[k]); }, 66, true); }
  { const a = n(67, 10); out.shroom = paint((x, y, r) => y < 32 ? (r() < .07 ? hex(0xb9ab8c) : pick([0x5f2c1c, 0x74371f, 0x864527], a(x, y))) : pick([0x9c9078, 0xaea287, 0xbdb298], a(x, y) + (x % 5 === 0 ? -.3 : 0)), 68); }
  { const a = n(51, 4), b = n(52, 32), c = n(53, 9); out.steel = paint((x, y, r) => { const e = Math.min(x, 63 - x), f = Math.min(y, 63 - y), d = Math.min(e, f);      // folded sheet, one plate a tile
    if (x === 0 || y === 0) return hex(0x15181a); if (x === 1 || y === 1) return hex(0x6d7475); if ((x % 12 === 6 && (y === 4 || y === 59)) || (y % 12 === 6 && (x === 4 || x === 59))) return hex(0x7b8181); if ((x % 12 === 6 && (y === 5 || y === 60)) || (y % 12 === 6 && (x === 5 || x === 60))) return hex(0x23282a);
    if (c(x, y) > .6 + d * .022 && r() < .8) return pick([0x4c3a2e, 0x5b4231, 0x67503a], r()); return pick([0x3b4142, 0x434a4b, 0x4b5253, 0x535a5a], a(x, y) * .6 + b(x * .25, y * 2) * .42 + r() * .05); }, 54); }
  { const a = n(31, 5), b = n(32, 14); out.metal = paint((x, y, r) => { const v = a(x, y) * .6 + b(x, y) * .4; if (v > .56) return pick([0x4a2a1c, 0x5e3521, 0x73432a], (v - .56) * 4 + r() * .3); if (x % 32 === 0) return hex(0x24282a); return pick([0x3f4547, 0x4b5254, 0x586062], b(x, y) + r() * .12 - .1); }, 33); }
  { const a = n(34, 6), b = n(35, 14); out.water = paint((x, y) => { const v = a(x, y) * .6 + b(x, y * 2) * .4; return v > .62 ? hex(0x4a5a58) : pick([0x141d1e, 0x1a2526, 0x223031], v * 1.5); }, 36); }
  { const a = n(50, 9), b = n(51, 32); out.fur = paint((x, y, r) => pick([0xb4b4b4, 0xcacaca, 0xdedede, 0xf0f0f0], a(x, y) * .35 + b(x * 2, y * .7) * .6 + r() * .06), 52); }
  { const a = n(60, 3), b = n(61, 32); out.plastic = paint((x, y, r) => pick([0x9a9078, 0xa0967e, 0xa69c84, 0xaba189], a(x, y) * .45 + b(x, y) * .2 + .2 + r() * .1 - (r() < .006 ? .5 : 0)), 62); }
  out.dark = paint((x, y, r) => pick([0x161715, 0x1b1c1a, 0x20211e], r()), 66);
  { const a = n(63, 7), b = n(64, 20); out.face = paint((x, y, r) => {       // nostrils, mouth, a bit of shade round the eyes
      const Y = 63 - y, X = Math.abs(x - 31.5); if (Y > 17 && Y < 21 && X > 2 && X < 5) return hex(0x3a322d); const m = 8 + (X < 13 ? 0 : (X - 13) * .5); if (X < 17 && Math.abs(Y - m) < .8) return hex(0x453b35);
      const k = Math.hypot((X - 12) / 1.1, (Y - 41) / 1.25); return pick([0x8f8f8f, 0xb0b0b0, 0xc8c8c8, 0xdcdcdc], a(x, y) * .4 + b(x, y) * .35 + .22 - (k < 9.5 ? .3 : 0) + r() * .05); }, 65); }
  { // a clump of grass, see-through around the blades
    const r = seeded(40), px = new Map(); for (let i = 0; i < 26; i++) { let x = 10 + r() * 44, h = 18 + r() * 40, lean = (x - 32) * .012 + (r() - .5) * .35; const c = [0x33432a, 0x40522f, 0x4e6236, 0x5d6f3e][r() * 4 | 0]; for (let k = 0; k < h; k++) { const w = k < h * .5 ? 2 : 1; for (let j = 0; j < w; j++) px.set((63 - k) * N + ((x + lean * k * k / h * 1.2 + j) | 0), c); } }
    out.tuft = paint((x, y) => { const c = px.get(y * N + x); return c === undefined ? [60, 76, 46, 0] : [...hex(c), 255]; }, 41, true); }
  return out;
}
