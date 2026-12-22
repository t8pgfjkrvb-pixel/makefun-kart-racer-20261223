// podiumReport.js — end-of-race screens: the 3-step podium with the winning
// karts, the full classification table (finish time + best lap per racer),
// and your race report card (best lap, drifts, boosts, item hits, overtakes,
// top speed). Also draws the title screen over the live track overview.

import { raceResults, playerOf } from './raceDirector.js';
import { fmtTime, POSITION_WORDS } from './lapTimer.js';
import { drawKart, roundRect } from './trackRenderer.js';
import { DIFFICULTIES } from './aiDrivers.js';

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(8,12,20,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawTitle(ctx, view, difficulty, time) {
  ctx.fillStyle = 'rgba(6,10,16,0.38)';
  ctx.fillRect(0, 0, view.w, view.h);
  // Title block
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,12,20,0.9)';
  ctx.strokeText('APEX ACORN GP', view.w / 2, 118);
  const g = ctx.createLinearGradient(0, 40, 0, 125);
  g.addColorStop(0, '#ffe259'); g.addColorStop(0.55, '#ffb02e'); g.addColorStop(1, '#ff4f6d');
  ctx.fillStyle = g;
  ctx.fillText('APEX ACORN GP', view.w / 2, 118);
  ctx.restore();
  text(ctx, '8 karts · 3 laps · drift-boost · items · one very smug acorn',
    view.w / 2, 156, 21, '#e2e8f0', 'center', 700);

  // Difficulty chips
  DIFFICULTIES.forEach((d, i) => {
    const x = view.w / 2 - 270 + i * 188, y = view.h - 196;
    const active = i === difficulty;
    ctx.fillStyle = active ? '#ffd23e' : 'rgba(8,12,20,0.78)';
    roundRect(ctx, x, y, 164, 52, 12); ctx.fill();
    if (!active) { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, 164, 52, 12); ctx.stroke(); }
    text(ctx, `${i + 1}  ${d.name}`, x + 82, y + 34, 21, active ? '#231a00' : '#e2e8f0', 'center', 900);
  });

  panel(ctx, view.w / 2 - 330, view.h - 128, 660, 104);
  text(ctx, 'ENTER  start race        ←/→ or 1-3  difficulty', view.w / 2, view.h - 92, 20, '#ffd23e', 'center', 900);
  text(ctx, 'WASD / arrows drive · Shift or Space drift (release = boost) · E item',
    view.w / 2, view.h - 62, 16.5, '#e2e8f0', 'center', 700);
  text(ctx, 'P pause · M mute · R restart · cut the esses via the ACORN CUT',
    view.w / 2, view.h - 38, 16.5, '#9fb4c8', 'center', 700);
  if (Math.sin(time * 3) > -0.2) {
    text(ctx, 'press ENTER', view.w / 2, view.h - 216, 17, '#fff', 'center', 800);
  }
}

export function drawPodium(ctx, race, view, time) {
  ctx.fillStyle = 'rgba(6,10,16,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  const results = raceResults(race);
  const player = playerOf(race);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(8,12,20,0.9)';
  const headline = player.position === 1 ? '🏆 YOU WIN THE ACORN CUP!'
    : `FINISHED ${POSITION_WORDS[player.position - 1].toUpperCase()} — ${results[0].name} TAKES THE CUP`;
  ctx.strokeText(headline, view.w / 2, 74);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(headline, view.w / 2, 74);
  ctx.restore();

  const baseY = 470;
  const steps = [
    { r: results[1], x: view.w / 2 - 330, h: 104, label: '2' },
    { r: results[0], x: view.w / 2 - 110, h: 152, label: '1' },
    { r: results[2], x: view.w / 2 + 110, h: 72, label: '3' },
  ];
  for (const step of steps) {
    if (!step.r) continue;
    const racer = race.karts.find((k) => k.driver.name === step.r.name);
    ctx.fillStyle = step.label === '1' ? '#c9a227' : step.label === '2' ? '#9aa7b4' : '#b0793f';
    roundRect(ctx, step.x, baseY - step.h, 220, step.h, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRect(ctx, step.x, baseY - step.h, 220, 16, 8); ctx.fill();
    text(ctx, step.label, step.x + 110, baseY - step.h + 62, 44, 'rgba(20,16,4,0.75)', 'center', 900);
    const bounce = Math.abs(Math.sin(time * 3.4 + step.h)) * 7;
    drawKart(ctx, {
      phys: { x: step.x + 110, y: baseY - step.h - 34 - bounce, heading: -0.35, boostTimer: 0, drifting: false, shieldTimer: 0, spinTimer: 0 },
      driver: racer.driver, isPlayer: racer.isPlayer,
    }, time, { label: true, scale: 1.55 });
    text(ctx, fmtTime(step.r.finishTime), step.x + 110, baseY + 30, 19, '#e2e8f0', 'center', 800);
  }
  // Confetti
  const cols = ['#ff4f6d', '#ffd23e', '#39c2ff', '#7ee081', '#b388ff'];
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % view.w;
    const y = ((i * 97.7 + time * 55) % (view.h * 0.75));
    ctx.fillStyle = cols[i % cols.length];
    ctx.save(); ctx.translate(x, y); ctx.rotate(i + time * 2);
    ctx.fillRect(-4, -2, 8, 4); ctx.restore();
  }

  panel(ctx, 36, 512, 600, 192);
  text(ctx, 'CLASSIFICATION', 56, 542, 15, '#9fb4c8');
  for (const hx of [56, 344]) {
    text(ctx, 'FINISH', hx + 188, 542, 13, '#9fb4c8', 'right');
    text(ctx, 'BEST LAP', hx + 272, 542, 13, '#9fb4c8', 'right');
  }
  results.forEach((r, i) => {
    const y = 560 + (i % 4) * 36, x = 56 + Math.floor(i / 4) * 288;
    if (r.isPlayer) { ctx.fillStyle = 'rgba(255,210,62,0.2)'; roundRect(ctx, x - 8, y - 4, 284, 32, 7); ctx.fill(); }
    text(ctx, `${r.position}.`, x, y + 19, 17, r.isPlayer ? '#ffd23e' : '#cbd5e1');
    ctx.fillStyle = r.color; roundRect(ctx, x + 34, y + 4, 18, 14, 3); ctx.fill();
    text(ctx, r.name, x + 60, y + 19, 17, r.isPlayer ? '#ffd23e' : '#fff');
    text(ctx, fmtTime(r.finishTime), x + 188, y + 19, 15.5, '#e2e8f0', 'right', 700);
    text(ctx, fmtTime(r.bestLap), x + 272, y + 19, 15.5, '#9fb4c8', 'right', 700);
  });

  const me = results.find((r) => r.isPlayer);
  panel(ctx, 660, 512, 584, 192);
  text(ctx, 'YOUR RACE REPORT', 684, 542, 15, '#9fb4c8');
  const cells = [
    ['BEST LAP', fmtTime(me.bestLap)], ['DRIFTS', `${me.stats.drifts}`],
    ['BOOSTS', `${me.stats.boosts + me.stats.padBoosts}`], ['ITEM HITS', `${me.stats.itemHits}`],
    ['OVERTAKES', `${me.stats.overtakes}`], ['TOP SPEED', `${me.topSpeedKmh} km/h`],
  ];
  cells.forEach(([label, value], i) => {
    const x = 684 + (i % 3) * 192, y = 566 + Math.floor(i / 3) * 66;
    text(ctx, label, x, y, 12.5, '#9fb4c8', 'left', 700);
    text(ctx, value, x, y + 34, 30, '#ffd23e', 'left', 900);
  });
  text(ctx, 'R  race again · ENTER  new race', view.w / 2, view.h - 8, 15, '#e2e8f0', 'center', 700);
}
