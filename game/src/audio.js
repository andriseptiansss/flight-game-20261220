// Tiny WebAudio synth: engine hum, shots, ring chime, thumps. No audio files.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx || muted) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator(); engine.type = 'sawtooth'; engine.frequency.value = 62;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
    } catch { ctx = null; }
  }
  function blip(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
  }
  return {
    start: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    setEngine(throttle, flying) {
      if (!ctx || !engine) return;
      engine.frequency.value = 52 + throttle * 74;
      engineGain.gain.value = muted || !flying ? 0 : 0.018 + throttle * 0.03;
    },
    shoot() { blip(880, 0.09, 'square', 0.05, -520); },
    ring() { blip(784, 0.16, 'sine', 0.14); setTimeout(() => blip(1175, 0.22, 'sine', 0.12), 70); },
    fuel() { blip(523, 0.14, 'triangle', 0.13, 260); },
    hit() { blip(140, 0.18, 'sawtooth', 0.16, -80); },
    boom() { blip(90, 0.55, 'sawtooth', 0.22, -55); },
    landed() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.14), i * 130)); },
  };
}
