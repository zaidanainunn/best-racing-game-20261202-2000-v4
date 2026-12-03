// audio.js — one job: small WebAudio sounds, created only after the
// player first presses a key (browsers block audio before a gesture).
// In screenshot mode the game never creates audio at all.
let ctx = null;
let engineOsc = null;
let engineGain = null;

export function ensureAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  } catch (e) {
    ctx = null;
  }
}

export function engineSound(speed, topSpeed, boosting) {
  if (!ctx || !engineOsc) return;
  const frac = Math.max(0, Math.min(1, speed / topSpeed));
  engineOsc.frequency.value = 55 + frac * 165 + (boosting ? 30 : 0);
  engineGain.gain.value = 0.035 + frac * 0.03;
}

function blip(freq, seconds, type, volume) {
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    gain.gain.value = volume ?? 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.stop(ctx.currentTime + seconds);
  } catch (e) { /* silent */ }
}

export function countBeep(final) {
  blip(final ? 880 : 440, 0.18, 'square', 0.09);
}
export function nitroSound() {
  blip(220, 0.35, 'sawtooth', 0.07);
}
export function finishJingle() {
  [523, 659, 784, 1046].forEach((f, i) => {
    setTimeout(() => blip(f, 0.22, 'triangle', 0.1), i * 130);
  });
}
export function stopEngine() {
  if (engineGain) engineGain.gain.value = 0;
}
