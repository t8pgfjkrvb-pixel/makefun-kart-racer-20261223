// logic.test.mjs — unit tests for the pure race logic (no DOM).
// Run: node --test tests/logic.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { TRACK, pointAt, nearestOnTrack, surfaceAt, gridSlot, makeRng } from '../game/src/trackLayout.js';
import { DRIFT_TIERS, driftTier, driftBarFraction, initDrift, updateDrift } from '../game/src/driftBoost.js';
import { createKartState, stepKart, forwardSpeed, KART } from '../game/src/kartPhysics.js';
import { itemWeights, rollItem } from '../game/src/itemSystem.js';
import { createRace, stepRace, computePositions, TOTAL_LAPS } from '../game/src/raceDirector.js';
import { fmtTime, createGhostRecorder, sectorIndex } from '../game/src/lapTimer.js';
import { aiSpeedMul } from '../game/src/aiDrivers.js';

test('drift tiers: SPARK/FLAME/NOVA thresholds and bar fraction', () => {
  assert.equal(driftTier(0), -1);
  assert.equal(driftTier(DRIFT_TIERS[0].charge), 0);
  assert.equal(driftTier(DRIFT_TIERS[1].charge + 0.01), 1);
  assert.equal(driftTier(99), 2);
  assert.equal(driftBarFraction(99), 1);
  assert.ok(driftBarFraction(0.3) > 0 && driftBarFraction(0.3) < 1);
});

test('drift release converts charge into a timed boost', () => {
  const kart = createKartState(0, 0, 0);
  initDrift(kart);
  for (let i = 0; i < 90; i++) updateDrift(kart, { steer: 1, drift: true }, 300, 1 / 60);
  assert.equal(kart.drifting, true);
  const events = updateDrift(kart, { steer: 0, drift: false }, 300, 1 / 60);
  assert.ok(events.includes('boost'));
  assert.ok(kart.boostTimer > 0.5);
  assert.equal(kart.drifting, false);
});

test('item table: leaders get defence, back markers get seekers', () => {
  assert.equal(itemWeights(1).seeker, 0);
  assert.ok(itemWeights(8).seeker > itemWeights(4).seeker);
  assert.ok(itemWeights(1).shield > itemWeights(8).shield);
  const rng = makeRng(42);
  for (let i = 0; i < 500; i++) assert.notEqual(rollItem(1, rng), 'seeker');
  let seekers = 0;
  for (let i = 0; i < 500; i++) if (rollItem(8, rng) === 'seeker') seekers++;
  assert.ok(seekers > 150, `8th place seeker rate too low: ${seekers}/500`);
});

test('surfaces: road, grass, mud, boost pad and shortcut caps', () => {
  const road = pointAt(TRACK.length * 0.1, 0);
  assert.equal(surfaceAt(road.x, road.y, nearestOnTrack(road.x, road.y)).kind, 'road');
  const grass = pointAt(TRACK.length * 0.1, 260);
  const g = surfaceAt(grass.x, grass.y, nearestOnTrack(grass.x, grass.y));
  assert.equal(g.kind, 'grass');
  assert.ok(g.capMul < 0.5);
  const pad = TRACK.boostPads[0];
  const pp = pointAt(pad.s, pad.lat);
  assert.equal(surfaceAt(pp.x, pp.y, nearestOnTrack(pp.x, pp.y)).kind, 'boost');
  const mud = TRACK.mudZones[0];
  const mp = pointAt(mud.s, mud.lat);
  assert.equal(surfaceAt(mp.x, mp.y, nearestOnTrack(mp.x, mp.y)).kind, 'mud');
  const sc = TRACK.shortcut;
  const mid = { x: (sc.ax + sc.bx) / 2, y: (sc.ay + sc.by) / 2 };
  assert.equal(surfaceAt(mid.x, mid.y, nearestOnTrack(mid.x, mid.y)).kind, 'shortcut');
});

test('physics: top speed is capped, grass caps lower, reverse is limited', () => {
  const road = { kind: 'road', capMul: 1, gripMul: 1 };
  const kart = createKartState(0, 0, 0);
  for (let i = 0; i < 60 * 6; i++) stepKart(kart, { throttle: 1, steer: 0, drift: false }, 1 / 60, road);
  assert.ok(forwardSpeed(kart) <= KART.maxSpeed + 1);
  assert.ok(forwardSpeed(kart) > KART.maxSpeed * 0.92);
  const grassKart = createKartState(0, 0, 0);
  const grass = { kind: 'grass', capMul: 0.46, gripMul: 0.8 };
  for (let i = 0; i < 60 * 6; i++) stepKart(grassKart, { throttle: 1, steer: 0, drift: false }, 1 / 60, grass);
  assert.ok(forwardSpeed(grassKart) < KART.maxSpeed * 0.55);
  const rev = createKartState(0, 0, 0);
  for (let i = 0; i < 60 * 4; i++) stepKart(rev, { throttle: -1, steer: 0, drift: false }, 1 / 60, road);
  assert.ok(forwardSpeed(rev) >= -KART.reverseMax - 1);
});

test('start grid: 8 distinct slots behind the line', () => {
  const slots = Array.from({ length: 8 }, (_, i) => gridSlot(i));
  assert.equal(new Set(slots.map((s) => `${s.x.toFixed(0)},${s.y.toFixed(0)}`)).size, 8);
  for (const s of slots) assert.ok(s.s < 0);
});

test('positions: finishers first by time, then by progress', () => {
  const race = createRace({ seed: 5 });
  race.karts[3].finished = true; race.karts[3].finishTime = 120;
  race.karts[1].finished = true; race.karts[1].finishTime = 118;
  race.karts[0].totalS = 9000;
  race.karts[2].totalS = 9500;
  const order = computePositions(race);
  assert.equal(order[0].driver.name, 'MIRA');
  assert.equal(order[1].driver.name, 'PIP');
  assert.equal(order[2].driver.name, 'BORO');
  assert.equal(order[3].driver.name, 'YOU');
  assert.equal(order[0].position, 1);
});

test('lap counting: crossing the line records laps and finishes at 3', () => {
  const race = createRace({ seed: 9, playerIsAI: true });
  race.phase = 'racing';
  const r = race.karts[0];
  // Teleport just before the line on lap 3 and drive over it.
  const p = pointAt(TRACK.length - 30, 0);
  r.phys.x = p.x; r.phys.y = p.y; r.phys.heading = p.heading;
  r.phys.vx = Math.cos(p.heading) * 320; r.phys.vy = Math.sin(p.heading) * 320;
  r.totalS = TRACK.length * (TOTAL_LAPS - 1) + (TRACK.length - 30);
  r.lapTimes = [40, 39];
  r.lapStart = race.time - 38;
  for (let i = 0; i < 120 && !r.finished; i++) stepRace(race, null, 1 / 60);
  assert.equal(r.finished, true);
  assert.equal(r.lapTimes.length, TOTAL_LAPS);
  assert.ok(r.finishTime > 0);
});

test('rubber band: a trailing AI gets more speed than a leading AI', () => {
  const race = createRace({ seed: 3, difficulty: 1 });
  const ai = race.karts[1];
  race.karts[0].totalS = 5000;
  ai.totalS = 3800; // 1200px behind the player
  const behind = aiSpeedMul(race, ai);
  ai.totalS = 6200; // 1200px ahead
  const ahead = aiSpeedMul(race, ai);
  assert.ok(behind > ahead, `${behind} should exceed ${ahead}`);
});

test('ghost recorder keeps only the best lap trace', () => {
  const ghost = createGhostRecorder();
  for (let i = 0; i < 50; i++) ghost.record(i * 10, 0, 0, 0.1);
  assert.equal(ghost.closeLap(40), true);
  for (let i = 0; i < 50; i++) ghost.record(i * 10, 5, 0, 0.1);
  assert.equal(ghost.closeLap(42), false); // slower lap does not replace
  assert.equal(ghost.best.lapTime, 40);
  ghost.lapClock = 1;
  assert.ok(ghost.ghostAt());
});

test('clock formatting and sectors', () => {
  assert.equal(fmtTime(65.25), '1:05.25');
  assert.equal(fmtTime(Infinity), '--:--.--');
  assert.equal(sectorIndex(0, 900), 0);
  assert.equal(sectorIndex(450, 900), 1);
  assert.equal(sectorIndex(899, 900), 2);
});
