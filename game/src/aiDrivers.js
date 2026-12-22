// aiDrivers.js — the 8-driver field: you plus 7 AI rivals, each with a name,
// kart colour and personality (aggression / steadiness / item love / drift
// love / raw skill). AI steering chases a lookahead point on the racing line
// with a personal lateral offset, lifts for curvature, drifts hairpins,
// spends items on a personality timer, and rubber-bands gently toward the

import { TRACK, pointAt } from './trackLayout.js';
import { forwardSpeed } from './kartPhysics.js';

export const DRIVERS = [
  { name: 'YOU', color: '#ffd23e', dark: '#b8860b', helmet: '#fff3c4', ai: null },
  { name: 'MIRA', color: '#ff4f6d', dark: '#a11c38', helmet: '#ffe3ea',
    ai: { aggression: 0.9, steadiness: 0.45, itemLove: 0.6, driftLove: 0.85, skill: 0.988, line: -18 } },
  { name: 'BORO', color: '#39c2ff', dark: '#1668a0', helmet: '#e0f4ff',
    ai: { aggression: 0.35, steadiness: 0.95, itemLove: 0.35, driftLove: 0.3, skill: 0.985, line: 14 } },
  { name: 'PIP', color: '#7ee081', dark: '#2e7d32', helmet: '#eaffea',
    ai: { aggression: 0.55, steadiness: 0.6, itemLove: 1.0, driftLove: 0.5, skill: 0.978, line: 30 } },
  { name: 'ZARA', color: '#b388ff', dark: '#5e35b1', helmet: '#f1eaff',
    ai: { aggression: 0.8, steadiness: 0.55, itemLove: 0.7, driftLove: 0.95, skill: 0.986, line: -30 } },
  { name: 'OTTO', color: '#ff8a2a', dark: '#b45309', helmet: '#fff0e0',
    ai: { aggression: 0.5, steadiness: 0.8, itemLove: 0.45, driftLove: 0.45, skill: 0.98, line: 4 } },
  { name: 'LULU', color: '#ff7ad9', dark: '#ad2a86', helmet: '#ffe8f7',
    ai: { aggression: 0.65, steadiness: 0.5, itemLove: 0.85, driftLove: 0.65, skill: 0.976, line: -6 } },
  { name: 'KOBO', color: '#4dd0c4', dark: '#147a70', helmet: '#e0fffb',
    ai: { aggression: 0.42, steadiness: 0.88, itemLove: 0.3, driftLove: 0.25, skill: 0.99, line: 22 } },
];

export const DIFFICULTIES = [
  { name: 'ROOKIE', aiSpeed: 0.905, rubber: 0.5 },
  { name: 'CLUB', aiSpeed: 0.965, rubber: 1.0 },
  { name: 'PRO', aiSpeed: 1.015, rubber: 1.35 },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Curvature ahead: heading change of the centreline over the next stretch. */
function curvatureAhead(s, dist) {
  const a = pointAt(s), b = pointAt(s + dist);
  return Math.abs(angleDiff(b.heading, a.heading));
}

/**
 * One AI decision step. Mutates racer.aiState (item timer, wander phase).
 * Returns input {throttle, steer, drift, useItem}.
 */
export function aiInput(race, racer, dt) {
  const ai = racer.driver.ai;
  const p = racer.phys;
  const st = racer.aiState;
  const speed = forwardSpeed(p);
  st.wander += dt * (0.25 + ai.aggression * 0.3);

  const look = 120 + Math.abs(speed) * 0.55;
  let lat = ai.line + Math.sin(st.wander) * 16 * (1.1 - ai.steadiness);
  if (!racer.item && ai.itemLove > 0.55) {
    let bestBox = null, bestDs = 420;
    for (const box of race.boxes) {
      if (!box.active) continue;
      let ds = box.s - (((racer.totalS % TRACK.length) + TRACK.length) % TRACK.length);
      if (ds < -TRACK.length / 2) ds += TRACK.length;
      if (ds > 0 && ds < bestDs) { bestDs = ds; bestBox = box; }
    }
    if (bestBox) lat = bestBox.lat;
  }
  const target = pointAt(racer.totalS + look, clamp(lat, -62, 62));
  const want = Math.atan2(target.y - p.y, target.x - p.x);
  const diff = angleDiff(want, p.heading);
  const steer = clamp(diff * 2.1, -1, 1);

  const bend = curvatureAhead(racer.totalS + 60, 380);
  const bendLimit = 235 + ai.aggression * 130;
  let throttle = 1;
  if (bend > 0.85 && speed > bendLimit) throttle = ai.steadiness > 0.7 ? -0.55 : 0.15;
  else if (Math.abs(diff) > 1.15 && speed > 200) throttle = -0.4;
  if (speed < 40) throttle = 1; // always get rolling again after a spin

  if (!st.driftLatch && ai.driftLove > 0.4 && bend > 0.8 && speed > 215 && Math.abs(diff) > 0.3) st.driftLatch = true;
  if (st.driftLatch && (bend < 0.35 || speed < 150)) st.driftLatch = false;
  const drift = !!st.driftLatch;

  let useItem = false;
  if (racer.item) {
    st.itemTimer -= dt * (0.5 + ai.itemLove);
    if (st.itemTimer <= 0) {
      useItem = true;
      st.itemTimer = 1.2 + race.rng() * 3.2;
    }
  } else {
    st.itemTimer = Math.max(st.itemTimer, 0.7 + race.rng() * 1.6);
  }
  return { throttle, steer, drift, useItem };
}

/** Rubber-band + difficulty speed multiplier for an AI racer. */
export function aiSpeedMul(race, racer) {
  const diff = DIFFICULTIES[race.difficulty];
  const ref = race.playerIsAI
    ? race.karts.reduce((a, b) => (b.totalS > a.totalS ? b : a))
    : race.karts[0];
  const gap = ref.totalS - racer.totalS; // >0 means AI is behind
  const band = clamp(gap * 0.00009 * diff.rubber, -0.06, 0.105);
  return diff.aiSpeed * racer.driver.ai.skill + band;
}
