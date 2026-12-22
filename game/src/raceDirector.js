// raceDirector.js — the race itself: 8 karts, 3 laps, countdown start,
// live positions, lap/sector timing, overtake counting, finish order and
// the post-race report numbers. stepRace() is the single simulation entry
// used by the browser loop, the 500-seed sim and the tests alike.

import { TRACK, gridSlot, nearestOnTrack, surfaceAt, makeRng } from './trackLayout.js';
import { createKartState, stepKart, resolveKartCollisions } from './kartPhysics.js';
import { createItemBoxes, stepItemBoxes, useItem, stepProjectilesAndHazards } from './itemSystem.js';
import { DRIVERS, aiInput, aiSpeedMul } from './aiDrivers.js';
import { createGhostRecorder, sectorIndex } from './lapTimer.js';

export const TOTAL_LAPS = 3;

function freshStats() {
  return {
    drifts: 0, boosts: 0, itemsUsed: 0, itemHits: 0, seekersFired: 0,
    timesHit: 0, overtakes: 0, padBoosts: 0,
  };
}

export function createRace({ seed = 1, difficulty = 1, playerIsAI = false } = {}) {
  const rng = makeRng(seed);
  const karts = DRIVERS.map((driver, i) => {
    const slot = gridSlot(i);
    const phys = createKartState(slot.x, slot.y, slot.heading);
    const near = nearestOnTrack(slot.x, slot.y);
    return {
      index: i, driver, phys,
      isPlayer: i === 0,
      totalS: slot.s, nearIdx: near.idx, lat: near.lat,
      lap: 1, lapStart: 0, lapTimes: [], bestLap: Infinity,
      sector: 0, sectorStart: 0, sectorTimes: [], lastSectorDelta: null,
      item: null, position: i + 1, prevPosition: i + 1,
      finished: false, finishTime: null,
      stats: freshStats(),
      aiState: { wander: rng() * 6.28, itemTimer: 1 + rng() * 2 },
      padCooldown: 0,
    };
  });
  return {
    seed, difficulty, playerIsAI, rng,
    karts, boxes: createItemBoxes(), projectiles: [], hazards: [],
    time: 0, phase: 'countdown', countdown: 3.4,
    ghost: createGhostRecorder(),
    banner: null, // {text, until} centre-screen announcements
    events: [],
  };
}

export function playerOf(race) { return race.karts[0]; }

/** Sort racers into race order: finishers by time, then by track progress. */
export function computePositions(race) {
  const order = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalS - a.totalS;
  });
  order.forEach((r, i) => { r.position = i + 1; });
  return order;
}

function announce(race, text, seconds = 1.6) {
  race.banner = { text, until: race.time + seconds };
}

function crossLapLine(race, r) {
  const lapTime = race.time - r.lapStart;
  r.lapTimes.push(lapTime);
  r.bestLap = Math.min(r.bestLap, lapTime);
  r.lapStart = race.time;
  r.sector = 0; r.sectorStart = race.time; r.sectorTimes = [];
  if (r.isPlayer) {
    const newBest = race.ghost.closeLap(lapTime);
    if (r.lapTimes.length === TOTAL_LAPS - 1) announce(race, 'FINAL LAP!');
    else if (newBest && r.lapTimes.length > 0) announce(race, 'BEST LAP!');
    else announce(race, `LAP ${r.lapTimes.length + 1} / ${TOTAL_LAPS}`);
  }
  if (r.lapTimes.length >= TOTAL_LAPS) {
    r.finished = true;
    r.finishTime = race.time;
    if (r.isPlayer) announce(race, 'FINISH!', 2.4);
  } else {
    r.lap = r.lapTimes.length + 1;
  }
}

function trackProgress(race, r, dt) {
  const near = nearestOnTrack(r.phys.x, r.phys.y, r.nearIdx);
  r.nearIdx = near.idx;
  r.lat = near.lat;
  const L = TRACK.length;
  const prevS = ((r.totalS % L) + L) % L;
  let delta = near.s - prevS;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  const before = r.totalS;
  r.totalS += delta;

  const sec = sectorIndex(r.totalS, L);
  if (sec !== r.sector && delta > 0 && !r.finished) {
    const t = race.time - r.sectorStart;
    r.sectorTimes.push(t);
    if (r.isPlayer && race.ghost.best) {
      const bestSector = race.ghost.best.lapTime / 3;
      r.lastSectorDelta = t - bestSector;
    }
    r.sector = sec;
    r.sectorStart = race.time;
  }

  const lapBefore = Math.floor(before / L), lapAfter = Math.floor(r.totalS / L);
  if (lapAfter > lapBefore && lapAfter >= 1 && !r.finished) crossLapLine(race, r);
  if (r.isPlayer && !r.finished && race.phase === 'racing') {
    race.ghost.record(r.phys.x, r.phys.y, r.phys.heading, dt);
  }
}

/**
 * Advance the whole race. playerInput drives kart 0 unless race.playerIsAI
 * (sim mode: kart 0 gets a stand-in AI personality so all 8 race).
 */
export function stepRace(race, playerInput, dt) {
  race.events = [];
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.time = 0;
      for (const r of race.karts) { r.lapStart = 0; r.sectorStart = 0; }
      announce(race, 'GO!', 0.9);
      race.events.push({ type: 'go' });
    }
    return race.events;
  }
  race.time += dt;

  for (const r of race.karts) {
    let input;
    if (r.isPlayer && !race.playerIsAI) {
      input = playerInput;
      if (input.useItem) {
        const ev = useItem(race, r);
        if (ev) race.events.push(ev);
      }
    } else {
      if (r.isPlayer && !r.driver.ai) {
        r.driver = { ...r.driver, ai: { aggression: 0.62, steadiness: 0.62, itemLove: 0.7, driftLove: 0.6, skill: 0.972, line: 0 } };
      }
      input = aiInput(race, r, dt);
      if (input.useItem) {
        const ev = useItem(race, r);
        if (ev) race.events.push(ev);
      }
    }
    if (r.finished) input = { throttle: 0.35, steer: input.steer, drift: false };

    const near = nearestOnTrack(r.phys.x, r.phys.y, r.nearIdx);
    const env = surfaceAt(r.phys.x, r.phys.y, near);
    if (env.kind === 'boost' && r.padCooldown <= 0 && !r.finished) {
      r.phys.boostTimer = Math.max(r.phys.boostTimer, 0.85);
      r.phys.boostTier = Math.max(r.phys.boostTier, 1);
      r.padCooldown = 1.2;
      r.stats.padBoosts++;
      race.events.push({ type: 'padBoost', racer: r });
    }
    r.padCooldown = Math.max(0, r.padCooldown - dt);

    const speedMul = r.isPlayer && !race.playerIsAI ? 1 : aiSpeedMul(race, r);
    const physEvents = stepKart(r.phys, input, dt, env, speedMul);
    for (const name of physEvents) {
      if (name === 'driftStart') r.stats.drifts++;
      if (name === 'boost') r.stats.boosts++;
      race.events.push({ type: name, racer: r });
    }
    trackProgress(race, r, dt);
  }

  resolveKartCollisions(race.karts.map((r) => r.phys));
  race.events.push(...stepItemBoxes(race, dt));
  race.events.push(...stepProjectilesAndHazards(race, dt));

  const order = computePositions(race);
  race.overtakeTimer = (race.overtakeTimer ?? 0) + dt;
  if (race.overtakeTimer >= 1) {
    race.overtakeTimer = 0;
    for (const r of race.karts) {
      if (r.position < r.prevPosition && race.time > 2 && !r.finished) {
        r.stats.overtakes += r.prevPosition - r.position;
      }
      r.prevPosition = r.position;
    }
  }
  if (order.every((r) => r.finished)) race.phase = 'finished';
  return race.events;
}

/** Final classification + report numbers for the podium screen. */
export function raceResults(race) {
  return computePositions(race).map((r) => ({
    position: r.position,
    name: r.driver.name,
    color: r.driver.color,
    isPlayer: r.isPlayer,
    finishTime: r.finishTime,
    bestLap: r.bestLap,
    lapTimes: [...r.lapTimes],
    stats: { ...r.stats },
    topSpeedKmh: Math.round(r.phys.topSpeedSeen * 0.36),
  }));
}
