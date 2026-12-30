// ─────────────────────────────────────────────────────────────────────────────
// Race sound mixer, built on the Web Audio API (no audio files).
//   Engines:   one EngineVoice per car (see engines.js), each with its own type
//              of engine. Opponents fade and dull with distance, pan left and
//              right, and shift in pitch as they come past (Doppler).
//   Overrun:   exhaust pops when you lift off at high revs.
//   Squeal:    looping white noise → band-pass, volume follows tyre slip.
//   Thump:     short noise burst when a car hits a cone or barrier.
// The AudioContext can only start after a user gesture, so start() is called
// from the menu's Start button.
// ─────────────────────────────────────────────────────────────────────────────
import { EngineVoice } from './engines.js';

const HEARING = 90;       // metres beyond which opponents are silent
const SOUND_SPEED = 343;  // m/s

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.mine = null;  // the player's engine
    this.rivals = [];  // opponents' engines, in grid order
    this.gear = 'N';
    this.lastThrottle = 0;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.35;
    // Seven engines close together would clip without a limiter.
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noise; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 2200; band.Q.value = 6;
    this.skidGain = ctx.createGain(); this.skidGain.gain.value = 0;
    noise.connect(band).connect(this.skidGain).connect(this.master);
    noise.start();
  }

  /** Give every car on the grid its own engine. Arguments are ENGINES keys. */
  setGrid(mine, rivals) {
    if (!this.ctx) return;
    this.mine?.stop();
    for (const v of this.rivals) v.engine.stop();
    this.mine = new EngineVoice(this.ctx, mine);
    this.mine.out.gain.value = 0.42;
    this.mine.out.connect(this.master);
    this.rivals = rivals.map((type) => {
      const engine = new EngineVoice(this.ctx, type);
      engine.out.gain.value = 0;
      const air = this.ctx.createBiquadFilter(); air.type = 'lowpass'; // distance dulls the sound
      const pan = this.ctx.createStereoPanner();
      engine.out.connect(air).connect(pan).connect(this.master);
      return { engine, air, pan };
    });
    this.gear = 'N';
    this.lastThrottle = 0;
  }

  /** The player's car: rpm 0..1, throttle 0..1, skid 0..1, gear as shown on the HUD. */
  update(rpm, throttle, skid, gear) {
    if (!this.mine) return;
    const t = this.ctx.currentTime;
    if (+gear > +this.gear && +this.gear > 0) this.mine.shift();
    this.gear = gear;
    if (throttle < 0.2 && this.lastThrottle >= 0.2 && rpm > 0.5) this.#overrun(this.mine.spec.pops * rpm);
    this.lastThrottle = throttle;
    this.mine.set(rpm, throttle);
    this.skidGain.gain.setTargetAtTime(skid * 0.22, t, 0.05);
  }

  /** Unburnt fuel going off in the exhaust: a few irregular pops. */
  #overrun(amount) {
    if (amount < 0.05) return;
    for (let i = 0, at = 0.06; i < 2 + amount * 6; i++, at += 0.04 + Math.random() * 0.09) {
      this.#burst(at, amount * (0.25 + Math.random() * 0.45), 500 + Math.random() * 900, 0.05);
    }
  }

  /** Filtered noise burst `delay` seconds from now. */
  #burst(delay, volume, cutoff, length) {
    const { ctx } = this, t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(tone).connect(gain).connect(this.master);
    src.start(t, Math.random() * 0.5, length + 0.05);
  }

  /** Volume of an engine `d` metres away, 0..1. */
  static loudness(d) { return d >= HEARING ? 0 : (1 / (1 + (d / 9) ** 2)) * (1 - d / HEARING); }

  /**
   * Opponents as heard from the player's car, in the order given to setGrid().
   * list: [{ rpm 0..1, throttle 0..1, dist m, closing m/s (+ = approaching), pan -1..1 (+ = right) }]
   */
  updateRivals(list) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rivals.forEach(({ engine, air, pan }, i) => {
      const c = list[i];
      const loud = RaceAudio.loudness(c.dist);
      engine.out.gain.setTargetAtTime(loud * 0.5, t, 0.05);
      const doppler = SOUND_SPEED / (SOUND_SPEED - Math.max(-120, Math.min(120, c.closing)));
      engine.set(c.rpm, c.throttle, doppler);
      air.frequency.setTargetAtTime(500 + loud * 11000, t, 0.05);
      pan.pan.setTargetAtTime(c.pan * 0.85, t, 0.05);
    });
  }

  /** Impact sound; strength 0..1, heavy = barrier rather than cone. */
  thump(strength, heavy) {
    if (!this.ctx || strength < 0.02) return;
    this.#burst(0, strength * (heavy ? 1.6 : 0.8), heavy ? 420 : 1100, heavy ? 0.3 : 0.14);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.35, this.ctx.currentTime, 0.05);
  }

  pause() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
}
