// itemSystem.js — item boxes and the four original items, with a rubber-band
// loot table: leaders mostly draw defence, the back of the field draws the
// race-changers. Items: Turbo Tonic (boost), Slip Peel (dropped hazard),
// Seeker Spark (homing shot at the kart ahead), Bubble Shield (blocks one hit).

import { grantBoost } from './driftBoost.js';
import { TRACK, pointAt } from './trackLayout.js';

export const ITEMS = {
  tonic: { name: 'Turbo Tonic', blurb: 'instant boost', color: '#ff8a2a' },
  peel: { name: 'Slip Peel', blurb: 'drop a spin hazard', color: '#ffd23e' },
  seeker: { name: 'Seeker Spark', blurb: 'homing shot ahead', color: '#ff4f6d' },
  shield: { name: 'Bubble Shield', blurb: 'blocks one hit', color: '#39c2ff' },
};

const TABLE = [
  { tonic: 1, peel: 5, seeker: 0, shield: 6 },
  { tonic: 3, peel: 4, seeker: 1, shield: 4 },
  { tonic: 4, peel: 3, seeker: 2, shield: 3 },
  { tonic: 5, peel: 2, seeker: 3, shield: 2 },
  { tonic: 5, peel: 2, seeker: 4, shield: 1 },
  { tonic: 5, peel: 1, seeker: 5, shield: 1 },
  { tonic: 4, peel: 1, seeker: 6, shield: 1 },
  { tonic: 4, peel: 0, seeker: 7, shield: 1 },
];

export function itemWeights(position) {
  return TABLE[Math.max(0, Math.min(TABLE.length - 1, position - 1))];
}

export function rollItem(position, rng) {
  const w = itemWeights(position);
  let total = 0;
  for (const k in w) total += w[k];
  let r = rng() * total;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return 'tonic';
}

/** Fresh item boxes: 5 rows x 4 across the road, respawn 6s after pickup. */
export function createItemBoxes() {
  const boxes = [];
  for (const s of TRACK.itemBoxRows) {
    for (const lat of [-63, -21, 21, 63]) {
      const p = pointAt(s, lat);
      boxes.push({ x: p.x, y: p.y, s, lat, active: true, timer: 0, spin: (s + lat) % 6.28 });
    }
  }
  return boxes;
}

/** Racers pick up boxes by driving through them (only if hands are empty). */
export function stepItemBoxes(race, dt) {
  const events = [];
  for (const box of race.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
      continue;
    }
    for (const r of race.karts) {
      if (r.item || r.finished) continue;
      const dx = r.phys.x - box.x, dy = r.phys.y - box.y;
      if (dx * dx + dy * dy < 34 * 34) {
        r.item = rollItem(r.position, race.rng);
        box.active = false;
        box.timer = 6;
        events.push({ type: 'pickup', racer: r, item: r.item });
        break;
      }
    }
  }
  return events;
}

/** Use the held item. Returns an event or null. */
export function useItem(race, racer) {
  const item = racer.item;
  if (!item) return null;
  racer.item = null;
  racer.stats.itemsUsed++;
  const p = racer.phys;
  if (item === 'tonic') {
    grantBoost(p, 1.5, 1);
    return { type: 'tonic', racer };
  }
  if (item === 'shield') {
    p.shieldTimer = 9;
    return { type: 'shield', racer };
  }
  if (item === 'peel') {
    const bx = p.x - Math.cos(p.heading) * 34, by = p.y - Math.sin(p.heading) * 34;
    race.hazards.push({ x: bx, y: by, owner: racer, age: 0, life: 22 });
    return { type: 'peelDrop', racer };
  }
  let target = null;
  for (const r of race.karts) {
    if (r === racer || r.finished) continue;
    if (r.totalS > racer.totalS && (!target || r.totalS < target.totalS)) target = r;
  }
  if (!target) { // already leading: fire it forward as a dumb spark
    target = null;
  }
  race.projectiles.push({
    x: p.x + Math.cos(p.heading) * 26, y: p.y + Math.sin(p.heading) * 26,
    heading: p.heading, speed: 560, owner: racer, target, age: 0, life: 7,
    trail: [],
  });
  racer.stats.seekersFired++;
  return { type: 'seekerFire', racer, target };
}

function hitRacer(race, victim, attacker, events, via) {
  if (victim.phys.shieldTimer > 0) {
    victim.phys.shieldTimer = 0;
    events.push({ type: 'shieldBlock', racer: victim, attacker, via });
    return;
  }
  victim.phys.spinTimer = 1.15;
  victim.phys.spinDir = race.rng() < 0.5 ? -1 : 1;
  victim.phys.drifting = false;
  victim.phys.driftCharge = 0;
  victim.stats.timesHit++;
  if (attacker) attacker.stats.itemHits++;
  events.push({ type: 'hit', racer: victim, attacker, via });
}

/** Advance homing seekers and dropped peels; resolve hits. */
export function stepProjectilesAndHazards(race, dt) {
  const events = [];
  for (const pr of race.projectiles) {
    pr.age += dt;
    if (pr.target && !pr.target.finished) {
      const t = pr.target.phys;
      const want = Math.atan2(t.y - pr.y, t.x - pr.x);
      let diff = want - pr.heading;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      pr.heading += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    pr.x += Math.cos(pr.heading) * pr.speed * dt;
    pr.y += Math.sin(pr.heading) * pr.speed * dt;
    pr.trail.push({ x: pr.x, y: pr.y });
    if (pr.trail.length > 14) pr.trail.shift();
    for (const r of race.karts) {
      if (r === pr.owner || r.finished || pr.age < 0.25) continue;
      const dx = r.phys.x - pr.x, dy = r.phys.y - pr.y;
      if (dx * dx + dy * dy < 30 * 30) {
        hitRacer(race, r, pr.owner, events, 'seeker');
        pr.life = 0;
        break;
      }
    }
  }
  race.projectiles = race.projectiles.filter((pr) => pr.age < pr.life);

  for (const hz of race.hazards) {
    hz.age += dt;
    if (hz.age < 0.6) continue; // grace for the dropper
    for (const r of race.karts) {
      if (r.finished) continue;
      const dx = r.phys.x - hz.x, dy = r.phys.y - hz.y;
      if (dx * dx + dy * dy < 24 * 24) {
        hitRacer(race, r, hz.owner, events, 'peel');
        hz.life = 0;
        break;
      }
    }
  }
  race.hazards = race.hazards.filter((hz) => hz.age < hz.life);
  return events;
}
