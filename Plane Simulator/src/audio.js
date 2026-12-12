// ─────────────────────────────────────────────────────────────────────────────
// Synthesised sound (Web Audio, no files):
//   piston / turboprop — sawtooth + square through a low-pass, pitch follows rpm
//   jet               — band-passed noise roar + a turbine whine
//   afterburner       — extra low rumble
//   wind              — noise whose pitch and level rise with airspeed
//   stall horn, warning chime, tyre chirp and gear thump one-shots
// Starts on the first user gesture (the Fly button).
// ─────────────────────────────────────────────────────────────────────────────
export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; this.type = 'prop'; }

  start(engineType) {
    this.type = engineType;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) this.build(new AC());
    this.ctx.resume();
  }

  build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = noiseBuf;
    const noise = () => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(); return n; };
    const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

    // Piston / prop
    this.propF = filter('lowpass', 600, 2);
    this.propG = gain();
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = ctx.createOscillator(); this.o2.type = 'square';
    const sub = gain(0.45);
    this.o1.connect(this.propF); this.o2.connect(sub).connect(this.propF);
    this.propF.connect(this.propG).connect(this.master);
    this.o1.start(); this.o2.start();
    // Jet roar + whine
    this.jetF = filter('bandpass', 500, 0.6);
    this.jetG = gain();
    noise().connect(this.jetF).connect(this.jetG).connect(this.master);
    this.whine = ctx.createOscillator(); this.whine.type = 'sine';
    this.whineG = gain();
    this.whine.connect(this.whineG).connect(this.master);
    this.whine.start();
    // Afterburner rumble
    this.abF = filter('lowpass', 180, 0.7);
    this.abG = gain();
    noise().connect(this.abF).connect(this.abG).connect(this.master);
    // Wind
    this.windF = filter('bandpass', 400, 0.5);
    this.windG = gain();
    noise().connect(this.windF).connect(this.windG).connect(this.master);
    // Stall horn
    this.horn = ctx.createOscillator(); this.horn.type = 'square'; this.horn.frequency.value = 520;
    this.hornG = gain();
    this.horn.connect(filter('lowpass', 1600)).connect(this.hornG).connect(this.master);
    this.horn.start();
  }

  /** rpm 0..1, ab 0..1, speed m/s, stall bool, inside = cockpit view */
  update(rpm, ab, speed, stall, inside) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 0.08;
    const damp = inside ? 0.55 : 1;
    const isJet = this.type === 'jet', isTurbo = this.type === 'turboprop';
    // Prop note
    const f = isTurbo ? 60 + rpm * 70 : 28 + rpm * 85;
    this.o1.frequency.setTargetAtTime(f, t, k);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, k);
    this.propF.frequency.setTargetAtTime((inside ? 350 : 500) + rpm * 1400, t, k);
    this.propG.gain.setTargetAtTime(isJet ? 0 : (0.05 + rpm * 0.16) * damp, t, k);
    // Jet
    this.jetF.frequency.setTargetAtTime(250 + rpm * 900, t, k);
    this.jetG.gain.setTargetAtTime(isJet ? (0.04 + rpm * 0.35) * damp : isTurbo ? rpm * 0.08 : 0, t, k);
    this.whine.frequency.setTargetAtTime(900 + rpm * 2600, t, k);
    this.whineG.gain.setTargetAtTime(isJet || isTurbo ? (0.006 + rpm * 0.012) * damp : 0, t, k);
    this.abG.gain.setTargetAtTime(ab * 0.6 * damp, t, 0.1);
    // Wind
    const s = Math.min(1, speed / 250);
    this.windF.frequency.setTargetAtTime(250 + s * 1400, t, k);
    this.windG.gain.setTargetAtTime(s * s * (inside ? 0.12 : 0.3), t, k);
    // Stall horn pulses
    const on = stall && (t * 4) % 1 < 0.6;
    this.hornG.gain.setTargetAtTime(on ? 0.08 : 0, t, 0.01);
  }

  /** Short filtered noise burst (gear thump, tyre chirp). */
  burst(freq, dur, vol) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random()); n.stop(t + dur);
  }

  /** Two-tone chime (warnings, gear locked). */
  chime(f1 = 880, f2 = 660) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (const [f, dt] of [[f1, 0], [f2, 0.18]]) {
      const o = this.ctx.createOscillator(); o.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(0.12, t + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.4);
      o.connect(g).connect(this.master);
      o.start(t + dt); o.stop(t + dt + 0.45);
    }
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; }
  pause() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
}
