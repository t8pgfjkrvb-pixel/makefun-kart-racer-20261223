// soundSynth.js — all audio synthesized with WebAudio, zero audio files:
// a two-oscillator engine whose pitch tracks speed, drift screech, item
// pickup blip, boost whoosh, hit thud, countdown beeps and a finish jingle.
// Created lazily on first user gesture; M toggles mute.

export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.engineSub.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineSub.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedRatio * 210 + (drifting ? 26 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5 + 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + speedRatio * 0.05 : 0, t, 0.09);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, freqFrom, freqTo) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(freqFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  pickup() { this.tone(880, 0.12, 'sine', 0.14, 1320); }
  boost() { this.noise(0.45, 0.2, 500, 2400); this.tone(220, 0.4, 'sawtooth', 0.05, 660); }
  hit() { this.noise(0.25, 0.28, 900, 160); this.tone(140, 0.3, 'triangle', 0.2, 60); }
  shieldBlock() { this.tone(1180, 0.18, 'sine', 0.14, 760); }
  seeker() { this.tone(1500, 0.35, 'sawtooth', 0.06, 500); }
  beep(final) { this.tone(final ? 1046 : 587, final ? 0.5 : 0.18, 'square', 0.1); }
  jingle() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.16, null, i * 0.14));
  }
}
