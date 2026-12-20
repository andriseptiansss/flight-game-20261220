// Canvas renderer: sunset coast, chase-view plane, lit instruments, HUD.
import { VIEW_W as W, VIEW_H as H, RINGS_TO_LAND, STALL_SPEED, COLOURS } from './config.js';
import { clamp } from './input.js';

export function drawGame(ctx, w) {
  const p = w.player;
  const shakeX = w.shake ? (Math.random() - 0.5) * 14 * w.shake : 0;
  const shakeY = w.shake ? (Math.random() - 0.5) * 10 * w.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky(ctx, w);
  ctx.save();
  ctx.translate(W / 2, H * 0.46);
  ctx.rotate(-p.bank * 0.055);
  ctx.translate(-W / 2, -H * 0.46);
  drawTerrain(ctx, w);
  drawObjects(ctx, w);
  ctx.restore();
  drawPlaneShadow(ctx, w);
  drawPlayerPlane(ctx, w);
  ctx.restore();
  if (w.flash > 0) {
    ctx.fillStyle = `rgba(229,72,77,${w.flash * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  drawHud(ctx, w);
  if (w.mode === 'menu') drawMenu(ctx, w);
  if (w.mode === 'paused') overlay(ctx, 'PAUSED', 'P to keep flying · M sound · R restart');
  if (w.mode === 'crashed') drawEnd(ctx, w, 'SORTIE LOST');
  if (w.mode === 'landed') drawEnd(ctx, w, 'MAIL DELIVERED');
}

function horizon(w) { return H * 0.44 - w.player.pitch * 46; }
function project(w, x, alt, z) {
  const p = w.player;
  const s = 920 / (z + 90);
  return { x: W / 2 + (x - p.x) * s, y: horizon(w) + (p.alt - alt) * s * 0.52, s };
}

function drawSky(ctx, w) {
  const g = ctx.createLinearGradient(0, 0, 0, horizon(w) + 90);
  g.addColorStop(0, '#2456a6'); g.addColorStop(0.55, '#7fb2dd'); g.addColorStop(1, COLOURS.skyLow);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low over the water, with a soft halo.
  const sunX = W * 0.78 - w.player.bank * 26, sunY = horizon(w) - 118;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,214,140,0.95)'); halo.addColorStop(0.25, 'rgba(255,180,90,0.45)');
  halo.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 6.29); ctx.fill();
  // Clouds drift with distance flown; two layers for depth.
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? 'rgba(255,250,240,0.92)' : 'rgba(255,240,220,0.55)';
    for (let i = 0; i < 9; i++) {
      const speed = layer ? 0.012 : 0.005;
      const cx = ((i * 173 + layer * 90 - w.distance * speed - w.player.x * (2 + layer * 3)) % (W + 260) + W + 260) % (W + 260) - 130;
      const cy = 52 + ((i * 67 + layer * 44) % 190);
      const s = (layer ? 1 : 0.62) * (0.8 + (i % 3) * 0.22);
      cloud(ctx, cx, cy, s);
    }
  }
  // Far headlands on the horizon.
  ctx.fillStyle = '#4a6b8a';
  ridge(ctx, horizon(w), 54, 0.9, w.player.x * 1.4);
  ctx.fillStyle = '#38597a';
  ridge(ctx, horizon(w) + 8, 34, 1.7, w.player.x * 2.6 + 300);
}
function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 17 * s, 0, 0, 6.29);
  ctx.ellipse(x - 34 * s, y + 5 * s, 36 * s, 13 * s, 0, 0, 6.29);
  ctx.ellipse(x + 38 * s, y + 4 * s, 40 * s, 14 * s, 0, 0, 6.29);
  ctx.ellipse(x + 4 * s, y - 12 * s, 34 * s, 15 * s, 0, 0, 6.29);
  ctx.fill();
}
function ridge(ctx, base, height, freq, shift) {
  ctx.beginPath(); ctx.moveTo(-40, base + 4);
  for (let x = -40; x <= W + 40; x += 40) {
    const y = base - Math.abs(Math.sin((x + shift) * 0.004 * freq)) * height
      - Math.abs(Math.sin((x + shift) * 0.011 * freq)) * height * 0.4;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 40, base + 4); ctx.closePath(); ctx.fill();
}

function drawTerrain(ctx, w) {
  const p = w.player, hz = horizon(w);
  // Land base first so no sky ever shows below the horizon.
  const land = ctx.createLinearGradient(0, hz, 0, H);
  land.addColorStop(0, '#8fbf72'); land.addColorStop(1, '#4c8a52');
  ctx.fillStyle = land; ctx.fillRect(-80, hz, W + 160, H - hz + 40);
  // Sea on the left, land on the right, coastline sliding with the plane.
  const coastTop = W * 0.30 - p.x * 2.2, coastBot = W * 0.10 - p.x * 7;
  const sea = ctx.createLinearGradient(0, hz, 0, H);
  sea.addColorStop(0, '#3d9dbd'); sea.addColorStop(1, '#14607f');
  ctx.fillStyle = sea;
  ctx.beginPath();
  ctx.moveTo(0, hz); ctx.lineTo(coastTop, hz); ctx.lineTo(coastBot, H); ctx.lineTo(0, H);
  ctx.closePath(); ctx.fill();
  // Sun glitter on the water.
  ctx.strokeStyle = 'rgba(255,220,150,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const t = i / 26, y = hz + 14 + t * t * (H - hz);
    const x = W * 0.16 + Math.sin(i * 7.3 + w.distance * 0.01) * 46 * t;
    ctx.beginPath(); ctx.moveTo(x - 14 - t * 40, y); ctx.lineTo(x + 14 + t * 40, y); ctx.stroke();
  }
  // Field bands rushing under the plane.
  const bands = 26, phase = (w.distance % 90) / 90;
  for (let i = bands - 1; i >= 0; i--) {
    const t0 = Math.pow((i + phase) / bands, 2.15), t1 = Math.pow((i + 1 + phase) / bands, 2.15);
    const y0 = hz + t0 * (H - hz + 60), y1 = hz + t1 * (H - hz + 60);
    const shift = -p.x * (2 + t0 * 9);
    const row = Math.floor(w.distance / 90) + i;
    for (let col = -2; col < 13; col++) {
      const palette = ['#67a75f', '#76b168', '#93ba6d', '#5c9a5c', '#b3ac6e', '#6fae6b'];
      ctx.fillStyle = palette[Math.abs(row * 3 + col * 7) % palette.length];
      const x0 = coastTop + (coastBot - coastTop) * t0 + col * (W * 0.16) * (0.25 + t0) + shift * t0;
      const x1 = coastTop + (coastBot - coastTop) * t1 + col * (W * 0.16) * (0.25 + t1) + shift * t1;
      const wid0 = W * 0.16 * (0.25 + t0), wid1 = W * 0.16 * (0.25 + t1);
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + wid0, y0); ctx.lineTo(x1 + wid1, y1); ctx.lineTo(x1, y1);
      ctx.closePath(); ctx.fill();
    }
  }
  // A road and a river threading the fields, plus a village of lit roofs.
  ctx.strokeStyle = 'rgba(240,230,205,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, y = hz + Math.pow(t, 2) * (H - hz);
    const x = W * 0.62 + Math.sin(t * 5 + w.distance * 0.002) * 130 * t - p.x * 6 * t;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,180,215,0.9)'; ctx.lineWidth = 7;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, y = hz + Math.pow(t, 2) * (H - hz);
    const x = W * 0.44 + Math.cos(t * 4.2 + 1) * 110 * t - p.x * 6 * t;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 22; i++) {
    const z = ((i * 211 - w.distance) % 1400 + 1400) % 1400;
    const pt = project(w, 48 + (i % 5) * 14, 40, z);
    if (pt.y < hz || pt.y > H) continue;
    const s = clamp(pt.s, 0.2, 3.2);
    ctx.fillStyle = i % 3 ? '#f2e3c8' : '#d98c5f';
    ctx.fillRect(pt.x, pt.y - 7 * s, 11 * s, 7 * s);
    ctx.fillStyle = '#a34a3a';
    ctx.beginPath();
    ctx.moveTo(pt.x - 1.5 * s, pt.y - 7 * s); ctx.lineTo(pt.x + 5.5 * s, pt.y - 12 * s);
    ctx.lineTo(pt.x + 12.5 * s, pt.y - 7 * s); ctx.closePath(); ctx.fill();
  }
  if (w.runway) drawRunway(ctx, w);
}

function drawRunway(ctx, w) {
  const p = w.player, z = Math.max(0, w.runway.z);
  const near = project(w, 0, 42, Math.max(0, z - 240));
  const far = project(w, 0, 42, z + 260);
  const nw = clamp(30 * near.s, 30, 360), fw = clamp(30 * far.s, 8, 90);
  ctx.fillStyle = '#39424e';
  ctx.beginPath();
  ctx.moveTo(near.x - nw, near.y); ctx.lineTo(near.x + nw, near.y);
  ctx.lineTo(far.x + fw, far.y); ctx.lineTo(far.x - fw, far.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(near.x - nw, near.y); ctx.lineTo(far.x - fw, far.y);
  ctx.moveTo(near.x + nw, near.y); ctx.lineTo(far.x + fw, far.y); ctx.stroke();
  // Centreline dashes and threshold bars.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = clamp(3 * near.s, 2, 9);
  ctx.setLineDash([18, 16]);
  ctx.beginPath(); ctx.moveTo(near.x, near.y); ctx.lineTo(far.x, far.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff';
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(far.x + i * fw * 0.34 - 3, far.y - 4, 6, 12);
  }
  // Approach lights blinking toward the pilot.
  for (let i = 0; i < 6; i++) {
    const pt = project(w, 0, 46, z + 320 + i * 55);
    ctx.fillStyle = (Math.floor(w.time * 3) + i) % 2 ? '#ffe066' : '#ff9f43';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, clamp(3.2 * pt.s, 2, 7), 0, 6.29); ctx.fill();
  }
  label(ctx, 'LAND HERE', far.x, far.y - 52, '#ffe066', 19);
  void p;
}

function drawObjects(ctx, w) {
  const sorted = [
    ...w.ringsAhead.map((o) => ({ kind: 'ring', o })),
    ...w.rivals.map((o) => ({ kind: 'rival', o })),
    ...w.cans.map((o) => ({ kind: 'can', o })),
  ].sort((a, b) => b.o.z - a.o.z);
  for (const { kind, o } of sorted) {
    if (o.z < -40) continue;
    if (kind === 'ring') drawRing(ctx, w, o);
    if (kind === 'rival') drawRival(ctx, w, o);
    if (kind === 'can') drawCan(ctx, w, o);
  }
  for (const t of w.tracers) {
    const a = project(w, t.x, t.alt, t.z);
    const b = project(w, t.x, t.alt, t.z - Math.sign(t.vz) * 55);
    ctx.strokeStyle = t.hostile ? '#ff6b6b' : '#ffe066';
    ctx.lineWidth = clamp(2.6 * a.s, 1.5, 6); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const pt of w.particles) {
    const s = project(w, pt.x, pt.alt, Math.max(0, pt.z));
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.colour;
    ctx.beginPath(); ctx.arc(s.x, s.y, pt.size * clamp(s.s, 0.4, 2.4), 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRing(ctx, w, ring) {
  const pt = project(w, ring.x, ring.alt, ring.z);
  const r = ring.r * pt.s;
  if (r < 4) return;
  const pulse = 1 + Math.sin(w.time * 4 + ring.z * 0.01) * 0.03;
  ctx.save(); ctx.translate(pt.x, pt.y); ctx.scale(pulse, pulse * 0.94);
  ctx.strokeStyle = 'rgba(120,60,0,0.55)'; ctx.lineWidth = clamp(r * 0.17, 3, 22);
  ctx.beginPath(); ctx.arc(0, 5, r, 0, 6.29); ctx.stroke();
  const g = ctx.createLinearGradient(-r, -r, r, r);
  g.addColorStop(0, '#ffd166'); g.addColorStop(0.5, '#ff9f43'); g.addColorStop(1, '#ffe9a8');
  ctx.strokeStyle = g; ctx.lineWidth = clamp(r * 0.14, 3, 18);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = clamp(r * 0.035, 1, 4);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.93, 0, 6.29); ctx.stroke();
  // Chevrons on the ring point the way through.
  ctx.fillStyle = '#fff3d6';
  for (const a of [0, 1.57, 3.14, 4.71]) {
    ctx.save(); ctx.rotate(a); ctx.translate(r, 0); ctx.rotate(1.57);
    const s = clamp(r * 0.16, 4, 20);
    ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, s * 0.6); ctx.lineTo(-s * 0.7, s * 0.6);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ctx.restore();
  if (ring.z < 700) label(ctx, 'RING', pt.x, pt.y - r - 14, '#ffe9a8', clamp(r * 0.32, 12, 20));
}

function drawRival(ctx, w, rival) {
  const pt = project(w, rival.x, rival.alt, rival.z);
  const s = clamp(pt.s * 0.72, 0.18, 1.7);
  ctx.save(); ctx.translate(pt.x, pt.y);
  ctx.rotate(Math.sin(w.time * 1.7 + rival.phase) * 0.28);
  ctx.scale(s, s * 0.78);
  planeShape(ctx, '#7a2e35', '#c94f4f', '#2b2b33', true);
  ctx.restore();
  if (rival.z < 800) label(ctx, rival.hp > 1 ? 'RIVAL' : 'RIVAL · HURT', pt.x, pt.y - 44 * s, '#ffb3ab', 14);
}

function drawCan(ctx, w, can) {
  const pt = project(w, can.x, can.alt, can.z);
  const s = clamp(pt.s * 0.8, 0.24, 2);
  ctx.save(); ctx.translate(pt.x, pt.y + Math.sin(can.spin) * 4); ctx.scale(s, s);
  ctx.fillStyle = '#f4b41a';
  roundRect(ctx, -13, -17, 26, 34, 5); ctx.fill();
  ctx.fillStyle = '#c47f0a'; ctx.fillRect(-13, -17, 26, 7);
  ctx.fillStyle = '#10233b'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillText('F', 0, 7);
  ctx.restore();
  if (can.z < 700) label(ctx, 'FUEL', pt.x, pt.y - 34 * s, '#ffe066', 14);
}

// One aeroplane silhouette, nose away from us, reused for player and rivals.
function planeShape(ctx, body, wing, dark, rival = false) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 16, 58, 10, 0, 0, 6.29); ctx.fill();
  // Wings with rounded tips and aileron lines.
  const wg = ctx.createLinearGradient(-62, 0, 62, 0);
  wg.addColorStop(0, wing); wg.addColorStop(0.5, body); wg.addColorStop(1, wing);
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(-64, 8); ctx.quadraticCurveTo(-66, -4, -52, -6); ctx.lineTo(-12, -10);
  ctx.lineTo(12, -10); ctx.lineTo(52, -6); ctx.quadraticCurveTo(66, -4, 64, 8);
  ctx.quadraticCurveTo(40, 14, 12, 12); ctx.lineTo(-12, 12);
  ctx.quadraticCurveTo(-40, 14, -64, 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-58, 2); ctx.lineTo(-16, 0); ctx.moveTo(58, 2); ctx.lineTo(16, 0); ctx.stroke();
  // Tailplane and fin.
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-26, 34); ctx.lineTo(26, 34); ctx.lineTo(18, 43); ctx.lineTo(-18, 43);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(7, 42); ctx.lineTo(-7, 42); ctx.closePath(); ctx.fill();
  // Fuselage tapering to the nose, canopy glass catching the sun.
  const fg = ctx.createLinearGradient(-13, 0, 13, 0);
  fg.addColorStop(0, dark); fg.addColorStop(0.45, body); fg.addColorStop(1, dark);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, -46); ctx.quadraticCurveTo(11, -30, 12, -4); ctx.lineTo(8, 38);
  ctx.quadraticCurveTo(0, 45, -8, 38); ctx.lineTo(-12, -4);
  ctx.quadraticCurveTo(-11, -30, 0, -46); ctx.closePath(); ctx.fill();
  const glass = ctx.createLinearGradient(-8, -26, 8, -2);
  glass.addColorStop(0, '#bfe9ff'); glass.addColorStop(1, '#2d6f9f');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -15, 6.2, 11.5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-2.5, -20, 2.4, 6, -0.3, 0, 6.29); ctx.fill();
  if (rival) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(-52, 1, 4, 0, 6.29); ctx.arc(52, 1, 4, 0, 6.29); ctx.fill();
  }
}

function drawPlaneShadow(ctx, w) {
  const p = w.player;
  const t = clamp(1 - (p.alt - 50) / 900, 0.15, 1);
  ctx.fillStyle = `rgba(10,30,20,${0.32 * t})`;
  ctx.beginPath();
  ctx.ellipse(W / 2 + p.bank * 40 + 60, H - 118, 150 * t + 40, 20 * t + 6, 0, 0, 6.29);
  ctx.fill();
}

function drawPlayerPlane(ctx, w) {
  const p = w.player;
  const x = W / 2 + p.bank * 34;
  const y = H * 0.70 - p.pitch * 34 + Math.sin(w.time * 2.1) * 3;
  ctx.save(); ctx.translate(x, y); ctx.rotate(p.bank * 0.42); ctx.scale(3.0, 2.05);
  // Exhaust wisps.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse((i - 1) * 5, 46 + i * 7, 4 + i * 2.4, 3 + i * 1.6, 0, 0, 6.29); ctx.fill();
  }
  planeShape(ctx, '#177e89', '#f2a541', '#0d4a56');
  // Mail satchel stripe and registration on the wing.
  ctx.fillStyle = '#fff7e6'; ctx.fillRect(-58, -2, 22, 6); ctx.fillRect(36, -2, 22, 6);
  ctx.fillStyle = '#10233b'; ctx.font = 'bold 6px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('MAIL', -47, 3); ctx.fillText('S-7', 47, 3);
  // Propeller blur at the nose.
  ctx.save(); ctx.translate(0, -46); ctx.rotate(p.prop);
  ctx.fillStyle = 'rgba(30,30,40,0.55)';
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 3.4, 0, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, -46, 4, 0, 6.29); ctx.fill();
  // Wingtip lights: red left, green right, both lit.
  ctx.fillStyle = '#ff5252'; ctx.beginPath(); ctx.arc(-64, 4, 3.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#39e07a'; ctx.beginPath(); ctx.arc(64, 4, 3.2, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawHud(ctx, w) {
  const p = w.player;
  // Compass strip across the top.
  ctx.fillStyle = 'rgba(10,24,42,0.62)';
  roundRect(ctx, W / 2 - 190, 14, 380, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,230,0.35)'; ctx.stroke();
  const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const heading = ((Math.round(p.heading / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + (heading - p.heading > 180 ? heading - p.heading - 360
      : heading - p.heading < -180 ? heading - p.heading + 360 : heading - p.heading) * 3;
    if (x < W / 2 - 182 || x > W / 2 + 182) continue;
    const named = points.find(([deg]) => deg === heading);
    ctx.fillStyle = named ? '#ffd166' : 'rgba(255,247,230,0.75)';
    ctx.font = named ? 'bold 17px system-ui, sans-serif' : '12px system-ui, sans-serif';
    ctx.fillText(named ? named[1] : String(heading).padStart(3, '0'), x, 40);
  }
  ctx.fillStyle = '#ff9f43';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 14); ctx.lineTo(W / 2 + 7, 14); ctx.lineTo(W / 2, 24); ctx.closePath(); ctx.fill();
  label(ctx, `HDG ${String(Math.round(p.heading)).padStart(3, '0')}°`, W / 2, 72, '#fff7e6', 15);

  panel(ctx, 18, 14, 238, 92);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px system-ui, sans-serif'; ctx.fillText('SALTWIND COURIER', 34, 40);
  ctx.fillStyle = '#fff7e6'; ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText(`SCORE ${w.score}`, 34, 72);
  ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
  ctx.fillText(`Rings ${Math.min(w.rings, RINGS_TO_LAND)}/${RINGS_TO_LAND} · Rivals down ${w.kills}`, 34, 96);

  panel(ctx, W - 256, 14, 238, 92);
  bar(ctx, W - 240, 34, 206, 15, p.fuel / 100, p.fuel < 25 ? COLOURS.red : '#f4b41a', `FUEL ${Math.round(p.fuel)}`);
  bar(ctx, W - 240, 66, 206, 15, p.hull / 100, p.hull < 30 ? COLOURS.red : COLOURS.teal, `HULL ${Math.round(p.hull)}`);

  // Speed and altitude tapes either side of the nose.
  tape(ctx, 56, H * 0.34, 'SPD', `${Math.round(p.speed)} kt`, p.speed < STALL_SPEED ? COLOURS.red : '#fff7e6');
  tape(ctx, W - 56, H * 0.34, 'ALT', `${Math.round(p.alt)} ft`, p.alt < 130 ? '#ffb43a' : '#fff7e6');

  // Crosshair where the guns point.
  const cx = W / 2 + p.bank * 60, cy = H * 0.40 - p.pitch * 70;
  ctx.strokeStyle = 'rgba(255,247,230,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 27, cy); ctx.lineTo(cx - 10, cy); ctx.moveTo(cx + 10, cy); ctx.lineTo(cx + 27, cy);
  ctx.moveTo(cx, cy - 27); ctx.lineTo(cx, cy - 10); ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy + 27);
  ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, 6.29); ctx.fill();

  drawInstruments(ctx, w);
  if (w.message && w.time < w.messageUntil && w.mode === 'flying') {
    ctx.fillStyle = 'rgba(10,24,42,0.66)';
    const text = w.message;
    ctx.font = 'bold 21px system-ui, sans-serif';
    const width = ctx.measureText(text).width + 44;
    roundRect(ctx, W / 2 - width / 2, 92, width, 40, 12); ctx.fill();
    label(ctx, text, W / 2, 119, '#fff7e6', 21);
  }
  if (p.speed < STALL_SPEED && w.mode === 'flying') {
    label(ctx, '⚠ STALL', W / 2, 168, COLOURS.red, 30);
  }
  ctx.fillStyle = 'rgba(255,247,230,0.82)';
  ctx.font = '14px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Arrows / mouse steer · W/S throttle · Space fire · P pause · M sound', W / 2, H - 14);
}

function drawInstruments(ctx, w) {
  const p = w.player;
  // Lit instrument cluster along the bottom edge, like a real panel.
  const g = ctx.createLinearGradient(0, H - 118, 0, H);
  g.addColorStop(0, 'rgba(16,32,52,0.88)'); g.addColorStop(1, 'rgba(8,18,32,0.96)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(120, H); ctx.lineTo(190, H - 104); ctx.quadraticCurveTo(W / 2, H - 138, W - 190, H - 104);
  ctx.lineTo(W - 120, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  gauge(ctx, W / 2 - 250, H - 56, 40, p.throttle, 'THR', '#ffb43a');
  gauge(ctx, W / 2 - 128, H - 62, 44, p.speed / 240, 'KNOTS', '#bfe9ff', Math.round(p.speed));
  gauge(ctx, W / 2, H - 66, 48, clamp(p.alt / 1000, 0, 1), 'ALT FT', '#ffd166', Math.round(p.alt));
  gauge(ctx, W / 2 + 128, H - 62, 44, p.fuel / 100, 'FUEL', p.fuel < 25 ? COLOURS.red : '#f4b41a', Math.round(p.fuel));
  gauge(ctx, W / 2 + 250, H - 56, 40, p.hull / 100, 'HULL', p.hull < 30 ? COLOURS.red : COLOURS.teal, Math.round(p.hull));
}
function gauge(ctx, x, y, r, frac, name, colour, value) {
  ctx.fillStyle = '#0d1d30';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,230,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = colour; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r - 6, Math.PI * 0.78, Math.PI * (0.78 + 1.44 * clamp(frac, 0, 1))); ctx.stroke();
  const a = Math.PI * (0.78 + 1.44 * clamp(frac, 0, 1));
  ctx.strokeStyle = '#fff7e6'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.29); ctx.fill();
  label(ctx, name, x, y + r - 8, 'rgba(255,247,230,0.85)', 11);
  if (value !== undefined) label(ctx, String(value), x, y + 18, '#fff7e6', 15);
}
function tape(ctx, x, y, name, value, colour) {
  ctx.fillStyle = 'rgba(10,24,42,0.66)';
  roundRect(ctx, x - 52, y - 34, 104, 68, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,230,0.35)'; ctx.stroke();
  label(ctx, name, x, y - 10, '#ffd166', 13);
  label(ctx, value, x, y + 20, colour, 23);
}
function panel(ctx, x, y, width, height) {
  ctx.fillStyle = 'rgba(10,24,42,0.62)';
  roundRect(ctx, x, y, width, height, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,247,230,0.3)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function bar(ctx, x, y, width, height, frac, colour, text) {
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, width, height, 7); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x, y, width * clamp(frac, 0, 1), height, 7); ctx.fill(); }
  ctx.fillStyle = '#10233b'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(text, x + 8, y + 12);
}
function label(ctx, text, x, y, colour, size) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,18,32,0.75)';
  ctx.fillText(text, x + 1.5, y + 1.5);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
function roundRect(ctx, x, y, width, height, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
function overlay(ctx, title, sub) {
  ctx.fillStyle = 'rgba(8,18,32,0.55)'; ctx.fillRect(0, 0, W, H);
  label(ctx, title, W / 2, H * 0.44, '#fff7e6', 58);
  label(ctx, sub, W / 2, H * 0.44 + 46, '#bfe9ff', 21);
}
function drawMenu(ctx, w) {
  ctx.fillStyle = 'rgba(8,18,32,0.38)'; ctx.fillRect(0, 0, W, H);
  label(ctx, 'SALTWIND COURIER', W / 2, 196, '#fff7e6', 72);
  label(ctx, 'Eight rings over the coast, rivals on your wing, one strip to land on.', W / 2, 240, '#ffe9a8', 23);
  ctx.fillStyle = 'rgba(10,24,42,0.78)';
  roundRect(ctx, W / 2 - 330, 272, 660, 178, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  const lines = [
    'Steer    Arrow keys or mouse (drag on touch)',
    'Throttle  W / S  —  mind the stall below 72 kt',
    'Guns     Space or click  —  second finger on touch',
    'Sortie    Thread 8 rings, grab fuel, then land slow and low',
  ];
  ctx.font = '20px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff7e6';
  lines.forEach((line, i) => ctx.fillText(line, W / 2 - 292, 316 + i * 36));
  const pulse = 0.75 + Math.sin(w.time * 3.4) * 0.25;
  ctx.globalAlpha = pulse;
  label(ctx, 'Press ENTER or click to take off', W / 2, 512, '#ffd166', 30);
  ctx.globalAlpha = 1;
}
function drawEnd(ctx, w, title) {
  ctx.fillStyle = 'rgba(8,18,32,0.52)'; ctx.fillRect(0, 0, W, H);
  label(ctx, title, W / 2, 232, title === 'MAIL DELIVERED' ? '#7bf0c9' : '#ff9d9d', 64);
  if (w.message) label(ctx, w.message, W / 2, 282, '#fff7e6', 24);
  ctx.fillStyle = 'rgba(10,24,42,0.82)';
  roundRect(ctx, W / 2 - 250, 318, 500, 168, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  const rows = [
    ['Score', w.score], ['Rings', `${Math.min(w.rings, RINGS_TO_LAND)} / ${RINGS_TO_LAND}`],
    ['Rivals down', w.kills], ['Hull / fuel left', `${Math.round(w.player.hull)} / ${Math.round(w.player.fuel)}`],
  ];
  ctx.font = '21px system-ui, sans-serif';
  rows.forEach(([name, value], i) => {
    ctx.textAlign = 'left'; ctx.fillStyle = '#bfe9ff';
    ctx.fillText(name, W / 2 - 205, 360 + i * 36);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff7e6';
    ctx.fillText(String(value), W / 2 + 205, 360 + i * 36);
  });
  label(ctx, 'Press ENTER or R to fly again', W / 2, 548, '#ffd166', 27);
}
