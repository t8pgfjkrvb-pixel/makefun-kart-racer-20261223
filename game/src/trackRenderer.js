// trackRenderer.js — top-down canvas rendering of Acorn Harbor: mow-striped
// grass, pond, red/white curbs, chevron boost pads, mud, the cone-lined
// Acorn Cut shortcut, item boxes, hazards, seekers, ghost kart and eight
// detailed karts with drift sparks, boost flames and shield bubbles.
// All vector shapes, no image assets.

import { TRACK, ROAD_HALF, pointAt } from './trackLayout.js';
import { DRIFT_TIERS, driftTier } from './driftBoost.js';

function pathCentreline(ctx) {
  const S = TRACK.samples;
  ctx.beginPath();
  ctx.moveTo(S[0].x, S[0].y);
  for (let i = 1; i < S.length; i++) ctx.lineTo(S[i].x, S[i].y);
  ctx.closePath();
}

function strokeRoad(ctx, width, style, dash = null, dashOffset = 0) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset; }
  pathCentreline(ctx);
  ctx.stroke();
  ctx.restore();
}

function drawGrass(ctx, cam, view) {
  const x0 = cam.x - view.w / 2 / cam.zoom - 60, x1 = cam.x + view.w / 2 / cam.zoom + 60;
  const y0 = cam.y - view.h / 2 / cam.zoom - 60, y1 = cam.y + view.h / 2 / cam.zoom + 60;
  ctx.fillStyle = '#2e7d46';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  const band = 150;
  for (let d = Math.floor((x0 + y0) / band) * band; d < x1 + y1; d += band * 2) {
    ctx.beginPath();
    ctx.moveTo(d - y1, y1); ctx.lineTo(d + band - y1, y1);
    ctx.lineTo(d + band - y0, y0); ctx.lineTo(d - y0, y0);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawPond(ctx, pond, time) {
  ctx.save();
  ctx.fillStyle = '#1d6fb8';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, -0.25, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2a8fd6';
  ctx.beginPath(); ctx.ellipse(pond.x - 20, pond.y - 14, pond.rx * 0.86, pond.ry * 0.84, -0.25, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const y = pond.y - 90 + i * 44 + Math.sin(time * 1.4 + i * 2.1) * 4;
    ctx.beginPath();
    ctx.moveTo(pond.x - 190 + (i % 2) * 70, y);
    ctx.lineTo(pond.x - 60 + (i % 2) * 70, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShortcut(ctx) {
  const sc = TRACK.shortcut;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#c9b18c'; ctx.lineWidth = sc.half * 2 + 14;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.strokeStyle = '#dcc49c'; ctx.lineWidth = sc.half * 2;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  // Cones down both edges + label.
  for (let t = 0.06; t < 1; t += 0.11) {
    for (const side of [-1, 1]) {
      const x = sc.ax + (sc.bx - sc.ax) * t + side * (sc.half + 8);
      const y = sc.ay + (sc.by - sc.ay) * t;
      ctx.fillStyle = '#ff6a1a';
      ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x - 7, y + 8); ctx.lineTo(x + 7, y + 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 4.5, y - 1, 9, 3.5);
    }
  }
  ctx.save();
  ctx.translate((sc.ax + sc.bx) / 2, (sc.ay + sc.by) / 2);
  ctx.rotate(Math.PI / 2);
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(90,62,20,0.85)';
  ctx.fillText('ACORN CUT →', 0, 8);
  ctx.restore();
  ctx.restore();
}

function drawStartLine(ctx) {
  const p = pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.heading);
  const cols = 8, rows = 3, cw = (ROAD_HALF * 2) / cols, ch = 13;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#14181f' : '#f5f7fa';
    ctx.fillRect(-ch * rows / 2 + j * ch, -ROAD_HALF + i * cw, ch, cw);
  }
  ctx.restore();
  for (const side of [-1, 1]) {
    const q = pointAt(0, side * (ROAD_HALF + 22));
    ctx.fillStyle = '#374151';
    ctx.fillRect(q.x - 7, q.y - 7, 14, 14);
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of TRACK.boostPads) {
    const p = pointAt(pad.s, pad.lat);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.heading);
    ctx.fillStyle = '#8a3c00';
    roundRect(ctx, -42, -40, 84, 80, 10); ctx.fill();
    const glow = 0.75 + 0.25 * Math.sin(time * 6);
    ctx.fillStyle = `rgba(255,150,30,${glow})`;
    for (let i = 0; i < 3; i++) {
      const x = -26 + i * 24;
      ctx.beginPath();
      ctx.moveTo(x, -30); ctx.lineTo(x + 20, 0); ctx.lineTo(x, 30); ctx.lineTo(x + 9, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawMud(ctx) {
  for (const mud of TRACK.mudZones) {
    const p = pointAt(mud.s, mud.lat);
    ctx.save();
    ctx.fillStyle = '#6b4a26';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, mud.r, mud.r * 0.72, p.heading, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#7d5830';
    ctx.beginPath(); ctx.ellipse(p.x - 14, p.y - 10, mud.r * 0.66, mud.r * 0.46, p.heading, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(60,38,16,0.8)';
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, d = 18 + (i * 13) % 46;
      ctx.beginPath(); ctx.ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7, 13, 8, a, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.spin) * 3;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(time * 1.6 + box.spin);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundRect(ctx, -15, -11, 32, 32, 7); ctx.fill();
  const grad = ctx.createLinearGradient(-16, -16, 16, 16);
  grad.addColorStop(0, '#ffe259'); grad.addColorStop(0.5, '#ffa751'); grad.addColorStop(1, '#ff4f6d');
  ctx.fillStyle = grad;
  roundRect(ctx, -16, -16, 32, 32, 7); ctx.fill();
  ctx.strokeStyle = '#fff7d6'; ctx.lineWidth = 2.5;
  roundRect(ctx, -16, -16, 32, 32, 7); ctx.stroke();
  ctx.rotate(-(time * 1.6 + box.spin));
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5b2d00';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawPeel(ctx, hz) {
  ctx.save();
  ctx.translate(hz.x, hz.y);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(2, 4, 15, 8, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const a of [-0.9, -0.3, 0.35, 0.95]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * 13, Math.sin(a) * 13 - 3, Math.cos(a) * 19, Math.sin(a) * 19 + 4);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a6d1a';
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawSeeker(ctx, pr, time) {
  ctx.save();
  for (let i = 0; i < pr.trail.length; i++) {
    const t = pr.trail[i], f = i / pr.trail.length;
    ctx.fillStyle = `rgba(255,79,109,${f * 0.45})`;
    ctx.beginPath(); ctx.arc(t.x, t.y, 3 + f * 8, 0, 6.29); ctx.fill();
  }
  const pulse = 1 + Math.sin(time * 18) * 0.15;
  ctx.fillStyle = '#ff4f6d';
  ctx.beginPath(); ctx.arc(pr.x, pr.y, 13 * pulse, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe3ea';
  ctx.beginPath(); ctx.arc(pr.x, pr.y, 6.5 * pulse, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(pr.x, pr.y, 17 * pulse, time * 9, time * 9 + 4.2); ctx.stroke();
  ctx.restore();
}

/** One kart, drawn facing +x in local space. opts: {ghost, label, scale}. */
export function drawKart(ctx, racer, time, opts = {}) {
  const p = racer.phys ?? racer;
  const d = racer.driver ?? { color: '#ccc', dark: '#666', helmet: '#fff', name: '' };
  ctx.save();
  ctx.translate(p.x, p.y);
  if (opts.ghost) ctx.globalAlpha = 0.42;
  const scale = opts.scale ?? 1;
  ctx.scale(scale, scale);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 6, 24, 15, 0, 0, 6.29); ctx.fill();
  ctx.rotate(p.heading);

  // Boost flames
  if (p.boostTimer > 0) {
    const fl = 26 + Math.sin(time * 42 + p.x) * 8;
    for (const side of [-8, 8]) {
      const g = ctx.createLinearGradient(-20, side, -20 - fl, side);
      g.addColorStop(0, '#fff3c4'); g.addColorStop(0.4, '#ffb02e'); g.addColorStop(1, 'rgba(255,79,109,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-19, side - 5); ctx.lineTo(-20 - fl, side); ctx.lineTo(-19, side + 5);
      ctx.closePath(); ctx.fill();
    }
  }
  if (p.drifting) {
    const tier = Math.max(0, driftTier(p.driftCharge));
    ctx.fillStyle = DRIFT_TIERS[tier].color;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (Math.sin(time * 31 + i * 2.7) * 0.55);
      const dist = 16 + ((time * 260 + i * 17) % 30);
      ctx.beginPath();
      ctx.arc(-14 + Math.cos(a) * dist, (i % 2 ? 13 : -13) + Math.sin(a) * dist * 0.6, 2.6, 0, 6.29);
      ctx.fill();
    }
  }
  // Wheels
  ctx.fillStyle = '#15181d';
  for (const [wx, wy] of [[13, -15], [13, 15], [-13, -16], [-13, 16]]) {
    roundRect(ctx, wx - 7, wy - 4.5, 14, 9, 3); ctx.fill();
  }
  ctx.fillStyle = d.dark;
  roundRect(ctx, -20, -14, 42, 28, 9); ctx.fill();
  ctx.fillStyle = d.color;
  roundRect(ctx, -19, -13, 40, 26, 8); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -8); ctx.lineTo(30, 0); ctx.lineTo(20, 8); ctx.closePath();
  ctx.fillStyle = d.color; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, 4, -3.2, 17, 6.4, 3); ctx.fill(); // racing stripe
  ctx.fillStyle = d.dark;
  roundRect(ctx, -20, -15, 7, 30, 3); ctx.fill(); // rear wing
  ctx.fillStyle = '#23272f';
  ctx.beginPath(); ctx.ellipse(-6, 0, 11, 9.5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = d.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 8.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = d.color;
  ctx.fillRect(-12.6, -2.4, 17.2, 4.8);
  ctx.fillStyle = 'rgba(20,24,32,0.9)';
  ctx.beginPath(); ctx.ellipse(2.5, 0, 3.4, 5.6, 0, 0, 6.29); ctx.fill(); // visor

  ctx.rotate(-p.heading);
  // Shield bubble
  if (p.shieldTimer > 0) {
    ctx.strokeStyle = 'rgba(57,194,255,0.9)'; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(57,194,255,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 30 + Math.sin(time * 7) * 2, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  // Spin stars
  if (p.spinTimer > 0) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 9 + i * 2.1;
      ctx.fillText('★', Math.cos(a) * 20, -18 + Math.sin(a) * 6);
    }
  }
  ctx.restore();

  if (opts.label && d.name) {
    ctx.save();
    ctx.font = racer.isPlayer ? '900 16px system-ui, sans-serif' : '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(d.name).width + 14;
    ctx.fillStyle = racer.isPlayer ? 'rgba(255,210,62,0.95)' : 'rgba(10,14,20,0.62)';
    roundRect(ctx, p.x - w / 2, p.y - 52 * scale, w, 20, 6); ctx.fill();
    ctx.fillStyle = racer.isPlayer ? '#231a00' : '#fff';
    ctx.fillText(d.name, p.x, p.y - 52 * scale + 15);
    if (racer.isPlayer) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - 30 * scale); ctx.lineTo(p.x + 7, p.y - 30 * scale); ctx.lineTo(p.x, p.y - 21 * scale);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawTrees(ctx, trees) {
  const stand = pointAt(-160, -(ROAD_HALF + 165));
  for (const t of trees) {
    if (Math.abs(t.x - stand.x) < 190 && Math.abs(t.y - stand.y) < 120) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(t.x + 5, t.y + 7, t.r, t.r * 0.8, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = t.hue < 0.5 ? '#1f5c33' : '#276b3c';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 6.29); ctx.fill();
    ctx.fillStyle = t.hue < 0.5 ? '#2c7a44' : '#35854e';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.28, t.y - t.r * 0.3, t.r * 0.66, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,220,0.20)';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.4, t.y - t.r * 0.45, t.r * 0.3, 0, 6.29); ctx.fill();
  }
}

function drawGrandstand(ctx) {
  const p = pointAt(-160, -(ROAD_HALF + 165));
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(p.heading);
  ctx.fillStyle = '#334155';
  roundRect(ctx, -140, -48, 280, 96, 10); ctx.fill();
  const cols = ['#ff4f6d', '#ffd23e', '#39c2ff', '#7ee081', '#ff8a2a', '#b388ff'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = cols[(i * 7 + row * 3) % cols.length];
      ctx.beginPath();
      ctx.arc(-128 + i * 7.8, -33 + row * 16, 3.4, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 21px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ACORN HARBOR GRAND PRIX', 0, 62);
  ctx.restore();
}

/** Draw the whole world. cam {x,y,zoom}; view {w,h} in screen px. */
export function drawWorld(ctx, race, cam, view, time, scene) {
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGrass(ctx, cam, view);
  drawPond(ctx, scene.pond, time);
  drawShortcut(ctx);
  strokeRoad(ctx, ROAD_HALF * 2 + 26, '#c0392b');
  strokeRoad(ctx, ROAD_HALF * 2 + 26, '#f5f7fa', [46, 46]);
  strokeRoad(ctx, ROAD_HALF * 2, '#333a45');
  strokeRoad(ctx, ROAD_HALF * 2 - 14, '#3b434f');
  strokeRoad(ctx, 5, 'rgba(255,255,255,0.55)', [34, 30]);
  drawMud(ctx);
  drawBoostPads(ctx, time);
  drawStartLine(ctx);
  drawGrandstand(ctx);
  // Tire stacks
  for (const t of scene.tires) {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? '#e8ecf1' : '#c0392b';
      ctx.beginPath(); ctx.arc(t.x + (i - 1) * 15, t.y, 11, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#22262e';
      ctx.beginPath(); ctx.arc(t.x + (i - 1) * 15, t.y, 5, 0, 6.29); ctx.fill();
    }
  }
  drawTrees(ctx, scene.trees);

  for (const hz of race.hazards) drawPeel(ctx, hz);
  for (const box of race.boxes) if (box.active) drawItemBox(ctx, box, time);

  const ghost = race.ghost?.ghostAt();
  if (ghost && race.phase === 'racing') {
    drawKart(ctx, { phys: { ...ghost, boostTimer: 0, drifting: false, shieldTimer: 0, spinTimer: 0 },
      driver: { color: '#e8f6ff', dark: '#9db8cc', helmet: '#ffffff', name: 'GHOST' } },
      time, { ghost: true, label: true });
  }
  const sorted = [...race.karts].sort((a, b) => a.phys.y - b.phys.y);
  for (const r of sorted) drawKart(ctx, r, time, { label: cam.zoom > 0.55 });
  for (const pr of race.projectiles) drawSeeker(ctx, pr, time);

  ctx.restore();
}
