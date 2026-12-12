// ─────────────────────────────────────────────────────────────────────────────
// Synthesised engine + tyre squeal with the Web Audio API (no audio files).
//   Engine: two detuned oscillators → low-pass filter. Pitch follows RPM;
//           the filter opens and volume rises with throttle.
//   Squeal: looping white noise → band-pass, volume follows tyre slip.
// The AudioContext can only start after a user gesture, so start() is called
// from the menu's Start button.
// ─────────────────────────────────────────────────────────────────────────────
export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.35;
    this.master.connect(ctx.destination);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 800;
    this.filter.Q.value = 3;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.filter.connect(this.engineGain).connect(this.master);

    this.osc1 = ctx.createOscillator(); this.osc1.type = 'sawtooth';
    this.osc2 = ctx.createOscillator(); this.osc2.type = 'square';
    this.osc1.connect(this.filter);
    const sub = ctx.createGain(); sub.gain.value = 0.5;
    this.osc2.connect(sub).connect(this.filter);
    this.osc1.start(); this.osc2.start();

    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 2200; band.Q.value = 6;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    noise.connect(band).connect(this.skidGain).connect(this.master);
    noise.start();
  }

  /** rpm 0..1, throttle 0..1, skid 0..1 */
  update(rpm, throttle, skid) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 42 + rpm * 200;
    this.osc1.frequency.setTargetAtTime(f, t, 0.04);
    this.osc2.frequency.setTargetAtTime(f * 0.5 + 1.5, t, 0.04);
    this.filter.frequency.setTargetAtTime(350 + throttle * 1500 + rpm * 900, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.12 + throttle * 0.13, t, 0.05);
    this.skidGain.gain.setTargetAtTime(skid * 0.22, t, 0.05);
  }

  idle() { this.update(0.05, 0, 0); }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.35, this.ctx.currentTime, 0.05);
  }

  pause() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
}
