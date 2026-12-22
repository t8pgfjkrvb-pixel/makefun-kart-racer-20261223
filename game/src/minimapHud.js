// minimapHud.js — every race readout on one screen: live standings tower,
// lap + clock + best lap, big position, held-item slot, drift charge bar,
// speed, sector delta vs best lap, countdown / banner announcements and a
// minimap with all 8 karts (plus your best-lap ghost dot) in real time.

import { TRACK } from './trackLayout.js';
import { ITEMS } from './itemSystem.js';
import { DRIFT_TIERS, driftTier, driftBarFraction } from './driftBoost.js';
import { fmtTime, fmtDelta, POSITION_WORDS } from './lapTimer.js';
import { computePositions, playerOf, TOTAL_LAPS } from './raceDirector.js';
import { roundRect } from './trackRenderer.js';

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8,12,20,${alpha})`;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawStandings(ctx, race, x, y) {
  const order = computePositions(race);
  panel(ctx, x, y, 196, 34 + order.length * 27);
  text(ctx, 'STANDINGS', x + 14, y + 24, 14, '#9fb4c8');
  order.forEach((r, i) => {
    const ry = y + 34 + i * 27;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,62,0.22)';
      roundRect(ctx, x + 6, ry + 2, 184, 24, 6); ctx.fill();
    }
    text(ctx, `${i + 1}`, x + 16, ry + 20, 16, r.isPlayer ? '#ffd23e' : '#cbd5e1');
    ctx.fillStyle = r.driver.color;
    roundRect(ctx, x + 38, ry + 7, 16, 13, 3); ctx.fill();
    text(ctx, r.driver.name, x + 62, ry + 20, 15, r.isPlayer ? '#ffd23e' : '#fff');
    const gap = r.finished ? fmtTime(r.finishTime)
      : i === 0 ? 'LEADER' : `-${Math.max(0, (order[0].totalS - r.totalS) / 330).toFixed(1)}s`;
    text(ctx, gap, x + 184, ry + 20, 13, '#9fb4c8', 'right', 700);
  });
}

export function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.66);
  text(ctx, 'ACORN HARBOR', x + 12, y + 20, 12, '#9fb4c8');
  const b = TRACK.bounds;
  const sx = (wx) => x + 14 + ((wx - b.x0) / (b.x1 - b.x0)) * (w - 28);
  const sy = (wy) => y + 30 + ((wy - b.y0) / (b.y1 - b.y0)) * (h - 44);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.samples.forEach((p, i) => { if (i % 4 === 0) { if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y)); } });
  ctx.closePath(); ctx.stroke();
  const ghost = race.ghost?.ghostAt();
  if (ghost) {
    ctx.fillStyle = 'rgba(232,246,255,0.9)';
    ctx.beginPath(); ctx.arc(sx(ghost.x), sy(ghost.y), 4, 0, 6.29); ctx.fill();
  }
  for (const r of race.karts) {
    ctx.fillStyle = r.driver.color;
    ctx.strokeStyle = r.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = r.isPlayer ? 2.5 : 1.2;
    ctx.beginPath(); ctx.arc(sx(r.phys.x), sy(r.phys.y), r.isPlayer ? 6.5 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawItemSlot(ctx, race, x, y) {
  const player = playerOf(race);
  panel(ctx, x, y, 208, 86);
  text(ctx, 'ITEM  [E]', x + 14, y + 22, 12, '#9fb4c8');
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.color;
    roundRect(ctx, x + 14, y + 32, 44, 44, 9); ctx.fill();
    ctx.font = '900 26px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#14181f';
    ctx.fillText({ tonic: '»', peel: '◍', seeker: '✦', shield: '◎' }[player.item], x + 36, y + 64);
    text(ctx, item.name, x + 68, y + 52, 17, '#fff');
    text(ctx, item.blurb, x + 68, y + 71, 12.5, '#9fb4c8', 'left', 600);
  } else {
    text(ctx, '— empty —', x + 14, y + 60, 16, '#64748b', 'left', 700);
    text(ctx, 'grab a ? box', x + 110, y + 60, 12.5, '#64748b', 'left', 600);
  }
}

function drawDriftBar(ctx, race, x, y, w) {
  const p = playerOf(race).phys;
  panel(ctx, x, y, w, 46);
  const tier = driftTier(p.driftCharge);
  const label = p.boostTimer > 0 ? `BOOST! ${DRIFT_TIERS[Math.max(0, p.boostTier)].name}`
    : p.drifting ? `DRIFT ${tier >= 0 ? DRIFT_TIERS[tier].name : 'charging…'}` : 'DRIFT  [Shift]';
  text(ctx, label, x + 14, y + 20, 13, p.drifting || p.boostTimer > 0 ? '#ffd23e' : '#9fb4c8');
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 14, y + 27, w - 28, 10, 5); ctx.fill();
  const frac = p.boostTimer > 0 ? 1 : driftBarFraction(p.driftCharge);
  if (frac > 0) {
    ctx.fillStyle = DRIFT_TIERS[Math.max(0, tier)].color;
    roundRect(ctx, x + 14, y + 27, (w - 28) * frac, 10, 5); ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = tier >= i ? DRIFT_TIERS[i].color : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x + w - 52 + i * 17, y + 15, 5.5, 0, 6.29); ctx.fill();
  }
}

export function drawHud(ctx, race, view, time) {
  const player = playerOf(race);
  drawStandings(ctx, race, 16, 16);

  // Top centre: lap + clock + best.
  panel(ctx, view.w / 2 - 170, 16, 340, 64);
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, view.w / 2 - 150, 58, 30, '#fff');
  text(ctx, fmtTime(race.time), view.w / 2 + 22, 44, 21, '#ffd23e', 'left');
  text(ctx, `BEST ${fmtTime(player.bestLap)}`, view.w / 2 + 22, 67, 15, '#9fb4c8', 'left', 700);
  if (player.lastSectorDelta != null && race.phase === 'racing') {
    const d = player.lastSectorDelta;
    text(ctx, `SECTOR ${fmtDelta(d)}`, view.w / 2, 104, 16, d <= 0 ? '#7ee081' : '#ff8a8a', 'center');
  }

  // Top right: big position.
  panel(ctx, view.w - 196, 16, 180, 84);
  text(ctx, POSITION_WORDS[player.position - 1], view.w - 106, 66, 46, '#ffd23e', 'center', 900);
  text(ctx, `of ${race.karts.length} racers`, view.w - 106, 90, 14, '#9fb4c8', 'center', 700);

  drawItemSlot(ctx, race, 16, view.h - 102);
  drawDriftBar(ctx, race, 16, view.h - 156, 208);
  drawMinimap(ctx, race, view.w - 286, view.h - 216, 270, 200);

  // Speed readout above minimap.
  const kmh = Math.round(Math.hypot(player.phys.vx, player.phys.vy) * 0.36);
  panel(ctx, view.w - 196, view.h - 272, 180, 46);
  text(ctx, `${kmh}`, view.w - 150, view.h - 240, 28, '#fff', 'right', 900);
  text(ctx, 'km/h', view.w - 140, view.h - 240, 14, '#9fb4c8', 'left', 700);

  if (race.banner && race.time < race.banner.until && race.phase === 'racing') {
    const f = Math.min(1, (race.banner.until - race.time) / 0.35);
    ctx.save();
    ctx.globalAlpha = f;
    ctx.font = '900 54px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(8,12,20,0.85)';
    ctx.strokeText(race.banner.text, view.w / 2, 168);
    ctx.fillStyle = '#ffd23e';
    ctx.fillText(race.banner.text, view.w / 2, 168);
    ctx.restore();
  }

  // Countdown lights.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown);
    ctx.save();
    ctx.font = '900 120px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,12,20,0.85)';
    const label = race.countdown > 0.4 ? String(Math.min(3, n)) : 'GO!';
    ctx.strokeText(label, view.w / 2, view.h / 2 - 40);
    ctx.fillStyle = label === 'GO!' ? '#7ee081' : '#ffd23e';
    ctx.fillText(label, view.w / 2, view.h / 2 - 40);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = race.countdown <= 3 - i ? '#ff4f6d' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(view.w / 2 - 52 + i * 52, view.h / 2 + 6, 17, 0, 6.29); ctx.fill();
    }
    text(ctx, 'W / ↑ throttle · A D steer · Shift drift · E item', view.w / 2, view.h / 2 + 56, 18, '#e2e8f0', 'center', 700);
    ctx.restore();
  }
  void time;
}
