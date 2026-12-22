// kartPhysics.js — arcade kart handling: velocity-vector model with lateral
// grip, so drifting is a real slide (heading turns faster than travel).
// Surfaces cap top speed (grass/mud), boost raises it, spin-outs kill control.
// Pure math: raceDirector and the headless sim step karts through here.

import { initDrift, updateDrift } from './driftBoost.js';

export const KART = {
  maxSpeed: 348,        // px/s on asphalt
  boostSpeed: 482,      // px/s while boosting
  accel: 272,
  boostAccel: 430,
  brake: 460,
  reverseMax: 125,
  turnRate: 2.6,        // rad/s at full lock, scaled by speed
  driftTurnRate: 3.55,
  grip: 7.5,            // lateral velocity kill rate /s
  driftGrip: 2.1,
  radius: 17,
};

export function createKartState(x, y, heading) {
  const kart = {
    x, y, heading, vx: 0, vy: 0,
    spinTimer: 0, spinDir: 1, shieldTimer: 0,
    surface: 'road', topSpeedSeen: 0,
  };
  initDrift(kart);
  return kart;
}

export function forwardSpeed(kart) {
  return kart.vx * Math.cos(kart.heading) + kart.vy * Math.sin(kart.heading);
}

export function speedOf(kart) {
  return Math.hypot(kart.vx, kart.vy);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Step one kart. input {throttle -1..1, steer -1..1, drift bool}.
 * env {capMul, gripMul} from trackLayout.surfaceAt; speedMul is the
 * difficulty / rubber-band multiplier on top speed and acceleration.
 * Returns event names from the drift system.
 */
export function stepKart(kart, input, dt, env, speedMul = 1) {
  const events = updateDrift(kart, input, forwardSpeed(kart), dt);
  if (kart.shieldTimer > 0) kart.shieldTimer = Math.max(0, kart.shieldTimer - dt);

  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;

  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    kart.heading += kart.spinDir * 9.5 * dt * Math.min(1, kart.spinTimer + 0.25);
    fwd *= Math.exp(-2.6 * dt);
    lat *= Math.exp(-2.6 * dt);
  } else {
    const authority = clamp(Math.abs(fwd) / 130, 0, 1) * (1 - 0.22 * clamp(Math.abs(fwd) / KART.boostSpeed, 0, 1));
    const rate = kart.drifting ? KART.driftTurnRate : KART.turnRate;
    kart.heading += input.steer * rate * authority * dt * (fwd < -5 ? -1 : 1);

    const boosting = kart.boostTimer > 0;
    const cap = (boosting ? KART.boostSpeed : KART.maxSpeed) * env.capMul * speedMul;
    if (boosting) {
      fwd += KART.boostAccel * dt;
    } else if (input.throttle > 0) {
      fwd += KART.accel * speedMul * input.throttle * dt * (fwd < cap ? 1 : 0);
    } else if (input.throttle < 0) {
      fwd += (fwd > 12 ? -KART.brake : -KART.accel * 0.62) * -input.throttle * dt;
    }
    if (fwd > cap) fwd = Math.max(cap, fwd - 340 * dt);
    else fwd -= fwd * 0.32 * dt * (input.throttle > 0 || boosting ? 0.25 : 1);
    fwd = clamp(fwd, -KART.reverseMax, KART.boostSpeed * 1.06);

    const grip = (kart.drifting ? KART.driftGrip : KART.grip) * env.gripMul;
    lat *= Math.exp(-grip * dt);
    if (kart.drifting) fwd -= fwd * 0.16 * dt; // sliding scrubs a little speed
  }

  const nfx = Math.cos(kart.heading), nfy = Math.sin(kart.heading);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.surface = env.kind;
  kart.topSpeedSeen = Math.max(kart.topSpeedSeen, speedOf(kart));
  return events;
}

/** Simple kart-vs-kart push: overlapping karts shove apart, faster one wins. */
export function resolveKartCollisions(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = KART.radius * 2;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= ux * impulse; a.vy -= uy * impulse;
        b.vx += ux * impulse; b.vy += uy * impulse;
      }
    }
  }
}
