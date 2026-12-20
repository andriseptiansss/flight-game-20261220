// Flight model and sortie logic: rings, rivals, fuel, damage, the landing.
import { RINGS_TO_LAND, STALL_SPEED, MAX_SPEED, CEILING, GROUND, SPAWN_Z } from './config.js';
import { clamp } from './input.js';

let seed = 20261220;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function between(lo, hi) { return lo + rnd() * (hi - lo); }

export function createWorld() {
  seed = 20261220;
  const w = {
    mode: 'menu', time: 0, distance: 0, score: 0, rings: 0, kills: 0,
    message: '', messageUntil: 0, shake: 0, flash: 0,
    player: {
      x: 0, alt: 430, speed: 138, throttle: 0.62, bank: 0, pitch: 0,
      heading: 42, fuel: 100, hull: 100, fireCooldown: 0, prop: 0,
    },
    ringsAhead: [], rivals: [], cans: [], tracers: [], particles: [],
    runway: null, spawnTimer: 0, rivalTimer: 4, canTimer: 7,
  };
  for (let i = 0; i < 3; i++) spawnRing(w, 520 + i * 430);
  return w;
}

function spawnRing(w, z = SPAWN_Z) {
  w.ringsAhead.push({ x: between(-46, 46), alt: between(240, 720), z, r: 30, done: false });
}
function spawnRival(w) {
  w.rivals.push({
    x: between(-52, 52), alt: between(260, 700), z: SPAWN_Z,
    hp: 2, phase: between(0, 6.28), shootTimer: between(1.6, 3.2),
  });
}
function spawnCan(w) {
  w.cans.push({ x: between(-48, 48), alt: between(220, 680), z: SPAWN_Z, spin: 0 });
}
function burst(w, x, alt, z, colour, n = 16) {
  for (let i = 0; i < n; i++) {
    w.particles.push({
      x, alt, z, vx: between(-26, 26), va: between(-26, 26), vz: between(-40, 10),
      life: between(0.4, 0.95), colour, size: between(2, 5),
    });
  }
}
function say(w, text, seconds = 2.6) { w.message = text; w.messageUntil = w.time + seconds; }

export function startSortie(w) {
  const fresh = createWorld();
  Object.assign(w, fresh);
  w.mode = 'flying';
  say(w, 'Mail aboard. First ring ahead — thread it clean.', 3.4);
}

export function updateWorld(w, input, steer, dt, audio) {
  const p = w.player;
  w.time += dt;
  p.prop += dt * (14 + p.throttle * 46);
  w.shake = Math.max(0, w.shake - dt * 2.4);
  w.flash = Math.max(0, w.flash - dt * 2.2);
  updateParticles(w, dt);
  if (w.mode !== 'flying') return;

  // Throttle and speed: climbing bleeds speed, diving buys it back.
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.65, 0, 1);
  const target = 58 + p.throttle * (MAX_SPEED - 58) - steer.pitch * 26;
  p.speed += clamp(target - p.speed, -dt * 34, dt * 26);
  const stalled = p.speed < STALL_SPEED;
  const pitchAsk = stalled ? -0.75 : steer.pitch;
  p.bank += clamp(steer.bank - p.bank, -dt * 3.2, dt * 3.2);
  p.pitch += clamp(pitchAsk - p.pitch, -dt * 2.8, dt * 2.8);
  p.x = clamp(p.x + p.bank * dt * (26 + p.speed * 0.16), -78, 78);
  p.alt += p.pitch * dt * (46 + p.speed * 0.55);
  p.heading = (p.heading + p.bank * dt * 13 + 360) % 360;
  if (p.alt > CEILING) { p.alt = CEILING; say(w, 'Ceiling. The mail does not need the moon.', 1.8); }
  if (stalled && w.time % 1 < dt) say(w, 'STALL — nose down, throttle up!', 1.1);

  const closing = p.speed * dt * 2.05;
  w.distance += closing;
  p.fuel = Math.max(0, p.fuel - dt * (0.55 + p.throttle * 1.15));
  if (p.fuel <= 0) { p.throttle = 0; say(w, 'Tanks dry. Glide her home if you can.', 2); }

  spawnLogic(w, dt);
  moveObjects(w, closing, dt, audio);
  fireLogic(w, input, dt, audio);
  landingLogic(w, audio);

  if (p.alt <= GROUND && w.mode === 'flying') {
    if (w.runway && w.runway.z < 130 && Math.abs(p.x) < 20 && p.speed < 136) {
      finishLanding(w, audio);
    } else {
      crash(w, audio, 'You put her into the fields short of the strip.');
    }
  }
  if (p.hull <= 0 && w.mode === 'flying') crash(w, audio, 'The old girl came apart over the coast.');
}

function spawnLogic(w, dt) {
  if (w.rings + w.ringsAhead.length < RINGS_TO_LAND && w.ringsAhead.length < 3) {
    w.spawnTimer -= dt;
    if (w.spawnTimer <= 0) { spawnRing(w); w.spawnTimer = 0.8; }
  }
  w.rivalTimer -= dt;
  if (w.rivalTimer <= 0 && w.mode === 'flying') {
    spawnRival(w);
    w.rivalTimer = Math.max(3.4, 7.5 - w.rings * 0.45);
  }
  w.canTimer -= dt;
  if (w.canTimer <= 0) { spawnCan(w); w.canTimer = between(8, 13); }
  if (w.rings >= RINGS_TO_LAND && !w.runway) {
    w.runway = { z: 1500 };
    say(w, 'All rings done. Strip ahead — slow, low, lined up.', 4);
  }
}

function moveObjects(w, closing, dt, audio) {
  const p = w.player;
  for (const ring of w.ringsAhead) {
    ring.z -= closing;
    if (!ring.done && ring.z <= 0) {
      ring.done = true;
      const miss = Math.hypot(ring.x - p.x, (ring.alt - p.alt) * 0.11);
      if (miss <= ring.r) {
        w.rings += 1; w.score += 500; p.fuel = Math.min(100, p.fuel + 7);
        burst(w, ring.x, ring.alt, 40, '#ffb43a', 22);
        audio.ring();
        say(w, w.rings >= RINGS_TO_LAND ? 'Last ring! Now bring her home.' : `Ring ${w.rings} of ${RINGS_TO_LAND}. +500`, 2.2);
      } else {
        say(w, 'Missed that ring. Another one is coming.', 2);
        if (w.rings + w.ringsAhead.length <= RINGS_TO_LAND) spawnRing(w, SPAWN_Z + 250);
      }
    }
  }
  w.ringsAhead = w.ringsAhead.filter((r) => r.z > -90);

  for (const rival of w.rivals) {
    rival.z -= closing * 0.82;
    rival.x += Math.sin(w.time * 1.7 + rival.phase) * dt * 13;
    rival.alt += Math.cos(w.time * 1.3 + rival.phase) * dt * 26;
    rival.shootTimer -= dt;
    if (rival.shootTimer <= 0 && rival.z > 120 && rival.z < 760) {
      rival.shootTimer = between(1.7, 3.0);
      const aimed = Math.hypot(rival.x - p.x, (rival.alt - p.alt) * 0.11) < 30;
      w.tracers.push({ x: rival.x, alt: rival.alt, z: rival.z, vz: -620, hostile: true, aimed });
    }
    if (rival.z <= 0) {
      const near = Math.hypot(rival.x - p.x, (rival.alt - p.alt) * 0.11) < 22;
      if (near) damage(w, audio, 16, 'Clipped a rival on the pass!');
      rival.z = -999;
    }
  }
  w.rivals = w.rivals.filter((r) => r.z > -120 && r.hp > 0);

  for (const can of w.cans) {
    can.z -= closing; can.spin += dt * 3;
    if (can.z <= 0 && Math.hypot(can.x - p.x, (can.alt - p.alt) * 0.11) <= 30) {
      p.fuel = Math.min(100, p.fuel + 34); w.score += 100;
      burst(w, can.x, can.alt, 40, '#ffe066', 14);
      audio.fuel(); say(w, 'Fuel can snagged. +34 fuel.', 2);
      can.z = -999;
    }
  }
  w.cans = w.cans.filter((c) => c.z > -90);

  for (const t of w.tracers) {
    t.z += t.vz * dt - (t.hostile ? closing * 0.4 : 0);
    if (t.hostile && t.z <= 0 && !t.spent) {
      t.spent = true;
      if (t.aimed) damage(w, audio, 7, 'Taking fire — hull is complaining.');
    }
    if (!t.hostile && !t.spent) {
      for (const rival of w.rivals) {
        if (Math.abs(t.z - rival.z) < 46 &&
            Math.hypot(t.x - rival.x, (t.alt - rival.alt) * 0.11) < 26) {
          t.spent = true; rival.hp -= 1;
          burst(w, rival.x, rival.alt, rival.z, '#ff8a5c', 12);
          if (rival.hp <= 0) {
            w.kills += 1; w.score += 300;
            burst(w, rival.x, rival.alt, rival.z, '#e5484d', 30);
            audio.boom(); say(w, 'Rival down. +300', 2);
          } else audio.hit();
        }
      }
    }
  }
  w.tracers = w.tracers.filter((t) => !t.spent && t.z > -80 && t.z < 1600);
  if (w.runway) w.runway.z -= closing;
}

function fireLogic(w, input, dt, audio) {
  const p = w.player;
  p.fireCooldown -= dt;
  if (input.fire && p.fireCooldown <= 0) {
    p.fireCooldown = 0.16;
    // Shots leave from the wings toward where the nose points.
    const aimX = p.x + p.bank * 16, aimAlt = p.alt + p.pitch * 130;
    w.tracers.push({ x: aimX - 7, alt: aimAlt, z: 30, vz: 980, hostile: false });
    w.tracers.push({ x: aimX + 7, alt: aimAlt, z: 30, vz: 980, hostile: false });
    audio.shoot();
  }
}

function landingLogic(w, audio) {
  const p = w.player;
  if (!w.runway) return;
  if (w.runway.z <= 0) {
    const lined = Math.abs(p.x) < 20, low = p.alt < 190, slow = p.speed < 140;
    if (lined && low && slow) { finishLanding(w, audio); return; }
    if (p.alt <= GROUND + 26) { crash(w, audio, 'Too hot and too crooked. The strip won.'); return; }
    say(w, !lined ? 'Off the centreline — go around.' : !slow ? 'Too fast to land — go around.' : 'Too high — go around.', 3);
    w.runway = { z: 1500 };
    p.fuel = Math.max(0, p.fuel - 6);
  }
}

function finishLanding(w, audio) {
  const p = w.player;
  w.mode = 'landed';
  w.score += 800 + Math.round(p.hull * 4 + p.fuel * 3);
  burst(w, p.x, p.alt + 30, 60, '#19b8a6', 34);
  audio.landed();
  say(w, 'Wheels down. Mail delivered.', 5);
}
function crash(w, audio, why) {
  w.mode = 'crashed'; w.shake = 1; w.flash = 1;
  burst(w, w.player.x, w.player.alt, 40, '#e5484d', 40);
  audio.boom();
  say(w, why, 5);
}
function damage(w, audio, amount, why) {
  w.player.hull = Math.max(0, w.player.hull - amount);
  w.shake = Math.min(1, w.shake + 0.45); w.flash = 0.7;
  audio.hit(); say(w, why, 2);
}
function updateParticles(w, dt) {
  for (const pt of w.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.alt += pt.va * dt; pt.z += pt.vz * dt;
  }
  w.particles = w.particles.filter((pt) => pt.life > 0);
}

// Deterministic tableaux for screenshots: the game's own renderer, posed.
export function setupShot(w, name) {
  startSortie(w);
  const p = w.player;
  if (name === 'menu') { w.mode = 'menu'; return; }
  if (name === 'landing') {
    w.rings = RINGS_TO_LAND; w.score = 4300; w.ringsAhead = [];
    w.runway = { z: 430 };
    p.alt = 215; p.speed = 118; p.throttle = 0.34; p.x = 4; p.fuel = 46; p.hull = 82;
    w.rivals = [{ x: -58, alt: 560, z: 900, hp: 2, phase: 1, shootTimer: 9 }];
    say(w, 'Strip ahead — slow, low, lined up.', 9);
    return;
  }
  if (name === 'end') {
    w.rings = RINGS_TO_LAND; w.score = 6120; w.kills = 3;
    w.ringsAhead = []; w.runway = { z: 240 };
    p.alt = 120; p.speed = 96; p.throttle = 0.12; p.fuel = 38; p.hull = 74;
    w.mode = 'landed';
    say(w, 'Wheels down. Mail delivered.', 9);
    return;
  }
  // Default 'play' cover: ring dead ahead, a rival off the wing, coast below.
  w.rings = 3; w.score = 1850; w.kills = 1;
  p.alt = 470; p.speed = 154; p.throttle = 0.68; p.bank = 0.34; p.pitch = 0.12;
  p.fuel = 71; p.hull = 88; p.heading = 64;
  w.ringsAhead = [
    { x: 4, alt: 505, z: 400, r: 30, done: false },
    { x: -58, alt: 660, z: 950, r: 30, done: false },
  ];
  w.rivals = [{ x: 58, alt: 575, z: 780, hp: 2, phase: 2, shootTimer: 9 }];
  w.cans = [{ x: -42, alt: 385, z: 700, spin: 1 }];
  w.tracers = [{ x: 14, alt: 505, z: 260, vz: 980, hostile: false }];
  say(w, 'Ring 4 ahead — thread it clean.', 9);
}
