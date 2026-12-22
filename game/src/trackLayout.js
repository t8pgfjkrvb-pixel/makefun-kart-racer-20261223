// trackLayout.js — the one circuit, "Acorn Harbor": a closed Catmull-Rom spline
// resampled into arc-length samples. Everything spatial lives here: racing line,
// road surface (asphalt / grass / mud / boost pads / the Acorn Cut shortcut),
// item-box rows, start grid, scenery anchors. Pure math, no DOM: the headless
// sim and the tests import this file directly.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONTROL = [
  [546, 1716], [1274, 1820], [1950, 1742], [2444, 1508], [2704, 1118],
  [2548, 754], [2106, 650], [2158, 364], [1690, 221], [1222, 364],
  [949, 650], [1274, 910], [949, 1196], [520, 1274], [403, 1508],
];
export const ROAD_HALF = 96;          // half road width in px
const SAMPLES = 720;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 60; j++) raw.push(catmull(p0, p1, p2, p3, j / 60));
  }
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[cum.length - 1];
  const samples = [];
  let seg = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const s = (i / SAMPLES) * length;
    while (seg < raw.length - 1 && cum[seg + 1] < s) seg++;
    const a = raw[seg % raw.length], b = raw[(seg + 1) % raw.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (s - cum[seg]) / span;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s });
  }
  for (let i = 0; i < SAMPLES; i++) {
    const p = samples[i], q = samples[(i + 1) % SAMPLES], r = samples[(i - 1 + SAMPLES) % SAMPLES];
    let tx = q.x - r.x, ty = q.y - r.y;
    const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
    p.tx = tx; p.ty = ty; p.nx = -ty; p.ny = tx; // normal = left of travel
    p.heading = Math.atan2(ty, tx);
  }
  return { samples, length };
}

const built = buildSamples();
export const TRACK = {
  samples: built.samples,
  length: built.length,
  halfWidth: ROAD_HALF,
  boostPads: [0.16, 0.385, 0.585, 0.845].map((f, i) => ({ s: f * built.length, lat: [0, -38, 34, 0][i] })),
  mudZones: [0.265, 0.52, 0.755].map((f, i) => ({ s: f * built.length, lat: [52, -55, 48][i], r: 88 })),
  itemBoxRows: [0.07, 0.315, 0.555, 0.79, 0.945].map((f) => f * built.length),
  shortcut: { ax: 968, ay: 708, bx: 968, by: 1176, half: 62 },
  bounds: { x0: 150, y0: 50, x1: 2970, y1: 2030 },
};

/** Point on the racing line at arc length s (wraps), shifted laterally by lat. */
export function pointAt(s, lat = 0) {
  const L = TRACK.length;
  const w = ((s % L) + L) % L;
  const f = (w / L) * SAMPLES;
  const i = Math.floor(f) % SAMPLES, j = (i + 1) % SAMPLES, g = f - Math.floor(f);
  const a = TRACK.samples[i], b = TRACK.samples[j];
  const x = a.x + (b.x - a.x) * g, y = a.y + (b.y - a.y) * g;
  const nx = a.nx + (b.nx - a.nx) * g, ny = a.ny + (b.ny - a.ny) * g;
  return { x: x + nx * lat, y: y + ny * lat, heading: a.heading, tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny };
}

/** Nearest centreline sample to (x,y). hintIdx keeps the search local & fast;
 *  a far hint (shortcut jump, respawn) falls back to a full scan. */
export function nearestOnTrack(x, y, hintIdx = -1) {
  const S = TRACK.samples;
  let best = -1, bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % SAMPLES) + SAMPLES) % SAMPLES;
      const dx = x - S[i].x, dy = y - S[i].y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  };
  if (hintIdx >= 0) scan(hintIdx - 26, hintIdx + 26);
  if (bestD > 230 * 230) { best = -1; bestD = Infinity; scan(0, SAMPLES - 1); }
  const p = S[best];
  const lat = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, s: p.s, lat, dist: Math.sqrt(bestD) };
}

function distToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
}

/** Surface under a kart: kind + speed cap multiplier + grip multiplier.
 *  Boost pads and mud are checked against the nearest sample's arc position. */
export function surfaceAt(x, y, near) {
  const sc = TRACK.shortcut;
  if (distToSegment(x, y, sc.ax, sc.ay, sc.bx, sc.by) <= sc.half) {
    return { kind: 'shortcut', capMul: 0.97, gripMul: 0.92 };
  }
  if (Math.abs(near.lat) <= ROAD_HALF) {
    for (const pad of TRACK.boostPads) {
      let ds = Math.abs(near.s - pad.s);
      ds = Math.min(ds, TRACK.length - ds);
      if (ds < 46 && Math.abs(near.lat - pad.lat) < 44) return { kind: 'boost', capMul: 1, gripMul: 1 };
    }
    for (const mud of TRACK.mudZones) {
      const c = pointAt(mud.s, mud.lat);
      if (Math.hypot(x - c.x, y - c.y) < mud.r) return { kind: 'mud', capMul: 0.38, gripMul: 0.55 };
    }
    return { kind: 'road', capMul: 1, gripMul: 1 };
  }
  return { kind: 'grass', capMul: 0.46, gripMul: 0.8 };
}

/** Start grid: 8 slots, 2 columns, staggered, just behind the start line (s=0). */
export function gridSlot(i) {
  const row = Math.floor(i / 2), col = i % 2;
  const s = -70 - row * 78 - col * 34;
  const lat = col === 0 ? -42 : 42;
  const p = pointAt(s, lat);
  return { x: p.x, y: p.y, heading: p.heading, s };
}

/** Deterministic scenery: trees, pond, grandstand, tire stacks (render-only). */
export function scenery(seed = 7) {
  const rng = makeRng(seed);
  const trees = [];
  let guard = 0;
  while (trees.length < 150 && guard++ < 4000) {
    const x = 180 + rng() * 2760, y = 80 + rng() * 1920;
    const near = nearestOnTrack(x, y);
    const sc = TRACK.shortcut;
    if (near.dist < ROAD_HALF + 55) continue;
    if (distToSegment(x, y, sc.ax, sc.ay, sc.bx, sc.by) < sc.half + 45) continue;
    if (((x - 1760) / 400) ** 2 + ((y - 1160) / 260) ** 2 < 1) continue;
    trees.push({ x, y, r: 16 + rng() * 26, hue: rng() });
  }
  const tires = [];
  for (const f of [0.21, 0.345, 0.47, 0.63, 0.72, 0.88]) {
    for (const side of [-1, 1]) {
      const p = pointAt(f * TRACK.length, side * (ROAD_HALF + 26));
      tires.push({ x: p.x, y: p.y });
    }
  }
  return { trees, tires, pond: { x: 1760, y: 1160, rx: 380, ry: 240 } };
}
