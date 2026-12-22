// main.js — APEX ACORN GP boot: canvas, keyboard, game states
// (title -> countdown -> race -> podium), follow camera, event-to-sound
// wiring, and the deterministic ?shot=1..4&seed=N screenshot scenes the
// entry's four screenshots are rendered from. Static and offline: opening
// game/index.html in a desktop browser is the whole install.

import { TRACK, pointAt, scenery } from './trackLayout.js';
import { createRace, stepRace, playerOf, computePositions } from './raceDirector.js';
import { drawWorld } from './trackRenderer.js';
import { drawHud } from './minimapHud.js';
import { drawTitle, drawPodium } from './podiumReport.js';
import { SoundSynth } from './soundSynth.js';

const VIEW = { w: 1280, h: 720 };
const canvas = document.getElementById('game');
canvas.width = VIEW.w; canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const scene = scenery(7);
const sound = new SoundSynth();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 14);
const shot = params.get('shot');

let state = 'title'; // title | race | podium
let difficulty = 1;
let race = createRace({ seed, difficulty });
let paused = false;
let cam = { x: 1560, y: 1040, zoom: 0.36 };
let lastBeep = 99;
let finishHandled = false;

const keys = new Set();
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  sound.ensure();
  if (e.code === 'KeyM') { status.textContent = sound.toggleMute() ? 'Muted' : 'Sound on'; }
  if (state === 'title') {
    if (e.code === 'ArrowLeft') difficulty = (difficulty + 2) % 3;
    if (e.code === 'ArrowRight') difficulty = (difficulty + 1) % 3;
    if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) difficulty = Number(e.code.slice(-1)) - 1;
    if (e.code === 'Enter') startRace();
  } else if (state === 'race') {
    if (e.code === 'KeyP') paused = !paused;
    if (e.code === 'KeyR') startRace();
  } else if (state === 'podium') {
    if (e.code === 'KeyR' || e.code === 'Enter') startRace();
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));

function startRace() {
  race = createRace({ seed: seed + Math.floor(performance.now() / 1000) % 997, difficulty });
  state = 'race';
  paused = false;
  finishHandled = false;
  lastBeep = 99;
  const p = playerOf(race).phys;
  cam = { x: p.x, y: p.y, zoom: 1.0 };
  status.textContent = 'Race starting: 3 laps, 8 karts. WASD drive, Shift drift, E item.';
}

function playerInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
    useItem: keys.has('KeyE') || keys.has('Enter'),
  };
}

function handleEvents(events) {
  for (const ev of events) {
    const mine = ev.racer?.isPlayer;
    if (ev.type === 'go') sound.beep(true);
    else if (ev.type === 'pickup' && mine) sound.pickup();
    else if ((ev.type === 'boost' || ev.type === 'padBoost' || ev.type === 'tonic') && mine) sound.boost();
    else if (ev.type === 'hit' && (mine || ev.attacker?.isPlayer)) sound.hit();
    else if (ev.type === 'shieldBlock' && mine) sound.shieldBlock();
    else if (ev.type === 'seekerFire' && mine) sound.seeker();
  }
}

function finishRace() {
  race.playerIsAI = true;
  let guard = 0;
  while (race.phase !== 'finished' && guard++ < 30 * 120) stepRace(race, null, 1 / 30);
  state = 'podium';
  sound.jingle();
  sound.engine(0, false, false);
  const me = playerOf(race);
  status.textContent = `Finished ${me.position} of 8. Press R to race again.`;
}

let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  if (shot) { renderShot(time); return; }

  if (state === 'race' && !paused) {
    accumulator += dt;
    const step = 1 / 60;
    while (accumulator >= step) {
      accumulator -= step;
      if (race.phase === 'countdown') {
        const n = Math.ceil(race.countdown);
        if (n !== lastBeep && n >= 1 && n <= 3) { lastBeep = n; sound.beep(false); }
      }
      handleEvents(stepRace(race, playerInput(), step));
      if (playerOf(race).finished && !finishHandled) {
        finishHandled = true;
        finishRace();
        break;
      }
    }
    const p = playerOf(race).phys;
    const lookX = p.x + p.vx * 0.42, lookY = p.y + p.vy * 0.42;
    cam.x += (lookX - cam.x) * Math.min(1, dt * 5);
    cam.y += (lookY - cam.y) * Math.min(1, dt * 5);
    cam.zoom += (1.0 - cam.zoom) * Math.min(1, dt * 3);
    const speedRatio = Math.hypot(p.vx, p.vy) / 482;
    sound.engine(speedRatio, p.drifting, race.phase === 'racing');
  } else if (state === 'title') {
    cam.x = 1560; cam.y = 1040; cam.zoom = 0.36;
  }

  drawWorld(ctx, race, cam, VIEW, time, scene);
  if (state === 'title') drawTitle(ctx, VIEW, difficulty, time);
  else if (state === 'race') {
    drawHud(ctx, race, VIEW, time);
    if (paused) {
      ctx.fillStyle = 'rgba(6,10,16,0.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      ctx.font = '900 56px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff'; ctx.fillText('PAUSED — P to resume', VIEW.w / 2, VIEW.h / 2);
    }
  } else if (state === 'podium') drawPodium(ctx, race, VIEW, time);
}

function place(racer, s, lat, extra = {}) {
  const p = pointAt(s, lat);
  racer.phys.x = p.x; racer.phys.y = p.y; racer.phys.heading = p.heading;
  racer.phys.vx = Math.cos(p.heading) * 300; racer.phys.vy = Math.sin(p.heading) * 300;
  racer.totalS = s; racer.lat = lat;
  Object.assign(racer, extra);
  return racer;
}

function setupShot(n) {
  race = createRace({ seed, difficulty: 1 });
  const L = TRACK.length;
  if (n === 1) {
    state = 'title'; difficulty = 1;
    cam = { x: 1560, y: 990, zoom: 0.36 };
    return;
  }
  state = 'race';
  race.phase = 'racing';
  if (n === 2) {
    const s0 = TRACK.itemBoxRows[1];
    race.time = 14.27;
    place(race.karts[1], s0 + 300, -30, { lap: 1 });
    place(race.karts[3], s0 + 215, 38, { lap: 1 });
    place(race.karts[0], s0 + 120, -12, { lap: 1, item: 'tonic' });
    place(race.karts[4], s0 + 55, 52, { lap: 1 });
    race.karts[4].phys.drifting = true;
    race.karts[4].phys.driftCharge = 1.6;
    race.karts[4].phys.heading += 0.5;
    place(race.karts[2], s0 - 40, -48, { lap: 1 });
    place(race.karts[5], s0 - 150, 20, { lap: 1 });
    place(race.karts[6], s0 - 300, -20, { lap: 1 });
    place(race.karts[7], s0 - 470, 34, { lap: 1 });
    race.karts[0].phys.boostTimer = 0.8; race.karts[0].phys.boostTier = 1;
    race.karts[1].phys.shieldTimer = 6;
    const seekerFrom = pointAt(s0 + 195, 6);
    race.projectiles.push({
      x: seekerFrom.x, y: seekerFrom.y, heading: seekerFrom.heading, speed: 560,
      owner: race.karts[3], target: race.karts[1], age: 0.6, life: 7,
      trail: Array.from({ length: 12 }, (_, i) => {
        const q = pointAt(s0 + 195 - i * 13, 6 + Math.sin(i) * 4);
        return { x: q.x, y: q.y };
      }).reverse(),
    });
    for (const [ds, lat] of [[-95, -38], [185, 55], [420, -15]]) {
      const q = pointAt(s0 + ds, lat);
      race.hazards.push({ x: q.x, y: q.y, owner: race.karts[2], age: 3, life: 22 });
    }
    computePositions(race);
    const p = playerOf(race).phys;
    cam = { x: p.x + 90, y: p.y, zoom: 1.02 };
  } else if (n === 3) {
    race.time = 33.54;
    const s0 = L + L * 0.42;
    place(race.karts[1], s0 + 260, -24, { lap: 2, bestLap: 16.71 });
    place(race.karts[0], s0 + 60, 16, { lap: 2, bestLap: 16.92, item: 'seeker', lastSectorDelta: -0.42 });
    place(race.karts[4], s0 - 90, -40, { lap: 2, bestLap: 17.08 });
    place(race.karts[2], s0 - 330, 30, { lap: 2, bestLap: 17.31 });
    place(race.karts[3], s0 - 610, -14, { lap: 2, bestLap: 17.55 });
    place(race.karts[5], s0 - 980, 42, { lap: 2, bestLap: 17.83 });
    place(race.karts[6], s0 - 1420, -30, { lap: 2, bestLap: 18.04 });
    place(race.karts[7], s0 - 1950, 18, { lap: 2, bestLap: 18.29 });
    race.karts[0].phys.drifting = true;
    race.karts[0].phys.driftCharge = 1.05;
    race.karts[0].phys.heading += 0.42;
    race.banner = { text: 'LAP 2 / 3', until: race.time + 1.2 };
    const g = pointAt(s0 + 150, 8);
    race.ghost.best = { lapTime: 16.92, trace: [{ t: 0, x: g.x, y: g.y, heading: g.heading }] };
    race.ghost.lapClock = 0;
    computePositions(race);
    const p = playerOf(race).phys;
    cam = { x: p.x + 70, y: p.y, zoom: 1.02 };
  } else if (n === 4) {
    state = 'podium';
    race.phase = 'finished';
    race.time = 62.4;
    const finish = [50.82, 52.05, 53.47, 54.9, 56.31, 57.88, 59.65, 62.2];
    const order = [1, 0, 4, 2, 3, 5, 6, 7]; // MIRA wins, YOU 2nd
    order.forEach((kartIdx, pos) => {
      const r = race.karts[kartIdx];
      r.finished = true;
      r.finishTime = finish[pos];
      r.bestLap = 16.35 + pos * 0.34;
      r.lapTimes = [17.9, 16.9, 16.35 + pos * 0.34];
      r.lap = 3;
      place(r, L * 3 + 120 - pos * 60, (pos % 2 ? 34 : -34));
      r.totalS = L * 3 + 120 - pos * 60;
    });
    Object.assign(playerOf(race).stats, {
      drifts: 14, boosts: 9, padBoosts: 4, itemsUsed: 6, itemHits: 3,
      seekersFired: 2, timesHit: 1, overtakes: 11,
    });
    playerOf(race).phys.topSpeedSeen = 471;
    computePositions(race);
    cam = { x: 1560, y: 1040, zoom: 0.36 };
  }
}

function renderShot(time) {
  const fixed = 12.34; // frozen animation clock: screenshots are reproducible
  drawWorld(ctx, race, cam, VIEW, fixed, scene);
  if (state === 'title') drawTitle(ctx, VIEW, difficulty, fixed);
  else if (state === 'race') drawHud(ctx, race, VIEW, fixed);
  else if (state === 'podium') drawPodium(ctx, race, VIEW, fixed);
  void time;
}

if (shot) setupShot(Number(shot));
requestAnimationFrame(frame);
