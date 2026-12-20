// Keyboard, mouse and touch, folded into one small state object.
export function createInput(canvas, hooks) {
  const input = {
    left: false, right: false, up: false, down: false,
    throttleUp: false, throttleDown: false, fire: false,
    mouseX: 0, mouseY: 0, mouseSeen: false, touchX: null, touchY: null,
  };
  const keys = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', ArrowDown: 'down',
    KeyW: 'throttleUp', ShiftLeft: 'throttleUp', ShiftRight: 'throttleUp',
    KeyS: 'throttleDown', ControlLeft: 'throttleDown',
    Space: 'fire',
  };
  addEventListener('keydown', (e) => {
    if (keys[e.code]) { input[keys[e.code]] = true; e.preventDefault(); }
    if (e.code === 'Enter') hooks.confirm();
    if (e.code === 'KeyP' || e.code === 'Escape') hooks.pause();
    if (e.code === 'KeyM') hooks.mute();
    if (e.code === 'KeyR') hooks.restart();
  });
  addEventListener('keyup', (e) => { if (keys[e.code]) input[keys[e.code]] = false; });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    input.mouseY = ((e.clientY - r.top) / r.height) * 2 - 1;
    input.mouseSeen = true;
    if (e.pointerType === 'touch') { input.touchX = input.mouseX; input.touchY = input.mouseY; }
  });
  canvas.addEventListener('pointerdown', (e) => {
    hooks.confirm();
    if (e.pointerType !== 'touch') input.fire = true;
    else { input.touchX = input.mouseX; input.touchY = input.mouseY; }
  });
  addEventListener('pointerup', () => { input.fire = false; input.touchX = null; input.touchY = null; });
  // A second finger held down fires on touch screens.
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length > 1) input.fire = true; }, { passive: true });
  canvas.addEventListener('touchend', (e) => { if (e.touches.length < 2) input.fire = false; }, { passive: true });
  return input;
}

// What the pilot is asking for this frame: bank and pitch in -1..1.
export function steerFrom(input) {
  let bank = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let pitch = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  if (bank === 0 && pitch === 0 && input.mouseSeen) {
    bank = clamp(input.mouseX * 1.15, -1, 1);
    pitch = clamp(-input.mouseY * 1.05, -1, 1);
    if (Math.abs(bank) < 0.08) bank = 0;
    if (Math.abs(pitch) < 0.08) pitch = 0;
  }
  return { bank, pitch };
}
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
