// Seismophone — WebAudio bell synth + reverb
// Bigger magnitude -> lower pitch, longer sustain, louder.
// Smaller magnitude -> higher, tinkly, short.

let ctx = null;
let master = null;
let reverbSend = null;
let dryGain = null;
let wetGain = null;
let reverbNode = null;
let reverbAmount = 0.4;
let masterVolume = 0.7;

// Minor pentatonic, contemplative
const PENTATONIC = [0, 3, 5, 7, 10];
const ROOT_MIDI = 57; // A3

function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

function makeImpulse(ctx, duration, decay) {
  const rate = ctx.sampleRate;
  const length = rate * duration;
  const impulse = ctx.createBuffer(2, length, rate);
  for (let c = 0; c < 2; c++) {
    const ch = impulse.getChannelData(c);
    for (let i = 0; i < length; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = masterVolume;
  master.connect(ctx.destination);

  reverbNode = ctx.createConvolver();
  reverbNode.buffer = makeImpulse(ctx, 3.2, 2.5);

  dryGain = ctx.createGain();
  wetGain = ctx.createGain();
  dryGain.gain.value = 1 - reverbAmount;
  wetGain.gain.value = reverbAmount;

  dryGain.connect(master);
  wetGain.connect(master);
  reverbNode.connect(wetGain);

  reverbSend = ctx.createGain();
  reverbSend.gain.value = 1;
  reverbSend.connect(reverbNode);

  return ctx;
}

export function resume() {
  if (!ctx) init();
  if (ctx.state === 'suspended') ctx.resume();
}

export function setReverb(v) {
  reverbAmount = Math.max(0, Math.min(1, v));
  if (dryGain && wetGain) {
    dryGain.gain.setTargetAtTime(1 - reverbAmount, ctx.currentTime, 0.05);
    wetGain.gain.setTargetAtTime(reverbAmount, ctx.currentTime, 0.05);
  }
}

export function setVolume(v) {
  masterVolume = Math.max(0, Math.min(1, v));
  if (master) master.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.05);
}

function noteForQuake(mag, hash = 0) {
  const magClamp = Math.max(0.5, Math.min(8.5, mag));
  const octaveShift = Math.round(2 - (magClamp - 2) * (5 / 6));
  const degree = PENTATONIC[Math.abs(hash) % PENTATONIC.length];
  const midi = ROOT_MIDI + degree + octaveShift * 12;
  return midiToFreq(midi);
}

export function playQuake(mag, hash = 0) {
  resume();
  if (!ctx) return;
  const now = ctx.currentTime;

  const magClamp = Math.max(0.5, Math.min(8.5, mag));
  const freq = noteForQuake(magClamp, hash);

  const duration = 0.8 + (magClamp / 7) * 5.5;
  const amp = 0.10 + Math.min(0.6, magClamp / 10);

  const carrier = ctx.createOscillator();
  const modulator = ctx.createOscillator();
  const modGain = ctx.createGain();
  const out = ctx.createGain();

  carrier.type = 'sine';
  modulator.type = 'sine';

  const ratio = 3 + (Math.abs(hash) % 3) * 0.25;
  modulator.frequency.value = freq * ratio;
  carrier.frequency.value = freq;

  const modDepth = freq * (0.8 + magClamp * 0.15);
  modGain.gain.value = modDepth;

  modulator.connect(modGain);
  modGain.connect(carrier.frequency);

  out.gain.setValueAtTime(0.0001, now);
  out.gain.exponentialRampToValueAtTime(amp, now + 0.01);
  out.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1200 + magClamp * 500;
  lp.Q.value = 0.7;

  carrier.connect(lp);
  lp.connect(out);

  const toDry = ctx.createGain();
  const toWet = ctx.createGain();
  toDry.gain.value = 1;
  toWet.gain.value = 1;
  out.connect(toDry); out.connect(toWet);
  toDry.connect(dryGain);
  toWet.connect(reverbSend);

  if (magClamp >= 4.5) {
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.value = freq / 4;
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.exponentialRampToValueAtTime(amp * 0.35, now + 0.03);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.6);
    sub.connect(subG); subG.connect(dryGain);
    sub.start(now); sub.stop(now + duration * 0.7);
  }

  carrier.start(now); modulator.start(now);
  carrier.stop(now + duration + 0.1);
  modulator.stop(now + duration + 0.1);

  return duration;
}
