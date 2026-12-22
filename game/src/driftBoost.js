// driftBoost.js — drift-to-boost system. Hold drift while steering at speed:
// the kart slides, sparks change colour through three charge tiers
// (SPARK blue -> FLAME orange -> NOVA pink), and releasing the drift fires a
// boost whose length depends on the tier reached. Pure state machine on the
// kart object; kartPhysics.js calls updateDrift every step.

export const DRIFT_TIERS = [
  { charge: 0.65, name: 'SPARK', color: '#39c2ff', boostSeconds: 0.55 },
  { charge: 1.35, name: 'FLAME', color: '#ffb02e', boostSeconds: 0.95 },
  { charge: 2.1, name: 'NOVA', color: '#ff4fd8', boostSeconds: 1.45 },
];

/** Tier index for a charge amount: -1 = no boost yet, 0..2 = SPARK/FLAME/NOVA. */
export function driftTier(charge) {
  let tier = -1;
  for (let i = 0; i < DRIFT_TIERS.length; i++) if (charge >= DRIFT_TIERS[i].charge) tier = i;
  return tier;
}

/** Charge fraction 0..1 toward the next tier (for the HUD drift bar). */
export function driftBarFraction(charge) {
  const tier = driftTier(charge);
  if (tier >= DRIFT_TIERS.length - 1) return 1;
  const lo = tier < 0 ? 0 : DRIFT_TIERS[tier].charge;
  const hi = DRIFT_TIERS[tier + 1].charge;
  return Math.max(0, Math.min(1, (charge - lo) / (hi - lo)));
}

export function initDrift(kart) {
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftDir = 0;
  kart.boostTimer = 0;
  kart.boostTier = -1;
}

/**
 * Advance drift/boost state one step. input = {steer, drift}; speed = forward
 * speed px/s. Returns event names: 'driftStart' | 'boost' (with kart.boostTier).
 */
export function updateDrift(kart, input, speed, dt) {
  const events = [];
  if (kart.boostTimer > 0) kart.boostTimer = Math.max(0, kart.boostTimer - dt);

  const wantsDrift = input.drift && Math.abs(input.steer) > 0.25 && speed > 150 && kart.spinTimer <= 0;
  if (wantsDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
    events.push('driftStart');
  }
  if (kart.drifting) {
    if (!input.drift || speed < 90) {
      const tier = driftTier(kart.driftCharge);
      if (tier >= 0) {
        kart.boostTimer = Math.max(kart.boostTimer, DRIFT_TIERS[tier].boostSeconds);
        kart.boostTier = tier;
        events.push('boost');
      }
      kart.drifting = false;
      kart.driftCharge = 0;
      kart.driftDir = 0;
    } else {
      kart.driftCharge += dt * (0.75 + 0.55 * Math.abs(input.steer));
    }
  }
  return events;
}

/** Fire an external boost (Turbo Tonic item / boost pad). */
export function grantBoost(kart, seconds, tier = 1) {
  kart.boostTimer = Math.max(kart.boostTimer, seconds);
  kart.boostTier = Math.max(kart.boostTier, tier);
}
