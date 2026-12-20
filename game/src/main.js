// Saltwind Courier entry: canvas sizing, the frame loop, mode switches.
import { VIEW_W, VIEW_H } from './config.js';
import { createInput, steerFrom } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, startSortie, updateWorld, setupShot } from './world.js';
import { drawGame } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const world = createWorld();
const audio = createAudio();
const shot = new URLSearchParams(location.search).get('shot');

const input = createInput(canvas, {
  confirm() {
    audio.start();
    if (world.mode === 'menu' || world.mode === 'crashed' || world.mode === 'landed') {
      startSortie(world);
      status.textContent = 'Sortie started. Fly through eight rings, then land.';
    }
  },
  pause() {
    if (world.mode === 'flying') world.mode = 'paused';
    else if (world.mode === 'paused') world.mode = 'flying';
  },
  mute() { status.textContent = audio.toggleMute() ? 'Sound off.' : 'Sound on.'; },
  restart() { audio.start(); startSortie(world); },
});

if (shot) setupShot(world, shot);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
let announced = '';
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    if (world.mode === 'paused') {
      // Frozen world, still drawn so the pause card sits over the coast.
    } else if (world.mode === 'menu') {
      world.time += dt;
      world.distance += dt * 46;
      world.player.prop += dt * 18;
      world.player.bank = Math.sin(world.time * 0.5) * 0.16;
    } else {
      updateWorld(world, input, steerFrom(input), dt, audio);
    }
    audio.setEngine(world.player.throttle, world.mode === 'flying');
    if (world.message && world.message !== announced) {
      announced = world.message;
      status.textContent = world.message;
    }
  }
  // Letterbox the 1280x720 stage into whatever window we get.
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1626';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  ctx.beginPath(); ctx.rect(0, 0, VIEW_W, VIEW_H); ctx.clip();
  drawGame(ctx, world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
