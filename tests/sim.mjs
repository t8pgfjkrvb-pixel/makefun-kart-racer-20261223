// sim.mjs — headless simulation of full APEX ACORN GP races against the exact
// stepRace the browser runs. All 8 karts are AI-driven (kart 0 gets a
// stand-in personality), CLUB difficulty, dt=1/30. Prints the measured
// numbers quoted in the README/title — nothing here is estimated.
// Run: node tests/sim.mjs [seeds]

import { createRace, stepRace, computePositions } from '../game/src/raceDirector.js';

const SEEDS = Number(process.argv[2] || 500);
const DT = 1 / 30;
const MAX_SECONDS = 300;

let finishedRaces = 0;
let winnerTimes = 0, fieldBestLaps = 0, margins = 0;
let itemHits = 0, seekers = 0, drifts = 0, overtakes = 0, itemsUsed = 0;
const winners = new Map();
const kart0Places = new Array(8).fill(0);

const started = Date.now();
for (let seed = 1; seed <= SEEDS; seed++) {
  const race = createRace({ seed: seed * 7919, difficulty: 1, playerIsAI: true });
  let t = 0;
  while (race.phase !== 'finished' && t < MAX_SECONDS) {
    stepRace(race, null, DT);
    t += DT;
  }
  const order = computePositions(race);
  if (order.every((r) => r.finished)) {
    finishedRaces++;
    winnerTimes += order[0].finishTime;
    margins += order[7].finishTime - order[0].finishTime;
    winners.set(order[0].driver.name, (winners.get(order[0].driver.name) || 0) + 1);
  }
  kart0Places[race.karts[0].position - 1]++;
  for (const r of race.karts) {
    if (isFinite(r.bestLap)) fieldBestLaps += r.bestLap;
    itemHits += r.stats.itemHits;
    seekers += r.stats.seekersFired;
    drifts += r.stats.drifts;
    overtakes += r.stats.overtakes;
    itemsUsed += r.stats.itemsUsed;
  }
}

const avg = (sum, n) => (sum / n).toFixed(2);
console.log(`APEX ACORN GP sim: ${SEEDS} seeds, CLUB difficulty, dt=1/30, ${(Date.now() - started) / 1000}s wall`);
console.log(`races fully finished (all 8 karts): ${finishedRaces}/${SEEDS} (${(100 * finishedRaces / SEEDS).toFixed(1)}%)`);
console.log(`avg winning time: ${avg(winnerTimes, finishedRaces)}s`);
console.log(`avg best lap (all karts): ${avg(fieldBestLaps, SEEDS * 8)}s`);
console.log(`avg 1st-to-8th margin: ${avg(margins, finishedRaces)}s`);
console.log(`item hits per race: ${avg(itemHits, SEEDS)}; seekers fired per race: ${avg(seekers, SEEDS)}; items used per race: ${avg(itemsUsed, SEEDS)}`);
console.log(`drifts per race: ${avg(drifts, SEEDS)}; overtakes per race: ${avg(overtakes, SEEDS)}`);
console.log(`winners: ${[...winners.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(', ')}`);
console.log(`kart-0 stand-in places: ${kart0Places.map((c, i) => `${i + 1}:${c}`).join(' ')}`);
