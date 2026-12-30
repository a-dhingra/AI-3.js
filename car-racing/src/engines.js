// ─────────────────────────────────────────────────────────────────────────────
// Petrol-engine sound synthesis (Web Audio, no files).
//
// A petrol engine's note is a train of exhaust pulses, one per cylinder firing,
// so each engine is described by *when its cylinders fire*:
//   1. renderCycles() draws several 720° crank cycles of pulses into a loop. No
//      two cycles match exactly, which keeps it from sounding like a synth tone.
//   2. EngineVoice plays the loop at a rate set by RPM, then through a throttle-
//      controlled filter, soft clipping, and fixed exhaust resonances.
// Even firing gives a clean howl (flat-6, V10). A cross-plane V8 fires unevenly
// within each cylinder bank, and that is what makes the burble.
// ─────────────────────────────────────────────────────────────────────────────

const even = (n, ripple = 0) => Array.from({ length: n }, (_, i) => ({ at: i / n, amp: i % 2 ? 1 - ripple : 1 }));
/** Firing order 1-8-4-3-6-5-7-2: banks L R R L R L L R. The far bank is quieter and arrives late. */
const crossplane = (amp, late) => [0, 1, 1, 0, 1, 0, 0, 1].map((far, i) => ({ at: (i + far * late) / 8, amp: far ? amp : 1 }));

/**
 *  idle, redline  rpm                     gears  number of forward gears
 *  fires          firing pulses over one 720° cycle: at 0..1, amp
 *  width          pulse length as a share of the firing interval (short = raspy)
 *  rough          random cycle-to-cycle variation
 *  hiss           turbulent noise carried by each pulse
 *  open           low-pass cutoff in Hz with the throttle [closed, open]
 *  body           exhaust resonances [Hz, dB, Q]
 *  drive          soft clipping           level  loudness trim
 *  whine          supercharger pitch as a multiple of crank speed
 *  pops           how much it crackles when you lift off
 */
export const ENGINES = {
  flat6: {
    label: 'flat-six', idle: 950, redline: 8200, gears: 6, fires: even(6, 0.16), width: 0.42, rough: 0.07, hiss: 0.22,
    open: [700, 5200], body: [[190, 5, 1.2], [620, 6, 1.6], [1900, 4, 1.5]], drive: 1.6, level: 1, pops: 0.5,
  },
  v8: {
    label: 'cross-plane V8', idle: 750, redline: 6600, gears: 5, fires: crossplane(0.6, 0.22), width: 0.6, rough: 0.12, hiss: 0.2,
    open: [480, 3400], body: [[95, 7, 1.1], [260, 6, 1.4], [900, 3, 1.2]], drive: 2.2, level: 0.78, pops: 1,
  },
  v10: {
    label: 'V10', idle: 3800, redline: 17500, gears: 7, fires: even(10, 0.1), width: 0.5, rough: 0.04, hiss: 0.14,
    open: [1800, 9000], body: [[480, 4, 1.2], [1300, 6, 1.4], [3100, 5, 1.6]], drive: 1.5, level: 0.68, pops: 0.3,
  },
  twoStroke: { // one cylinder firing every turn of the crank
    label: 'two-stroke single', idle: 2200, redline: 13500, gears: 1, fires: even(2, 0.05), width: 0.24, rough: 0.14, hiss: 0.35,
    open: [1300, 6500], body: [[420, 7, 2.2], [1150, 8, 2.5], [2700, 4, 2]], drive: 2.4, level: 0.85, pops: 0,
  },
  blownV8: {
    label: 'supercharged big-block V8', idle: 650, redline: 5400, gears: 3, fires: crossplane(0.45, 0.3), width: 0.75, rough: 0.16, hiss: 0.26,
    open: [380, 2600], body: [[68, 8, 1.1], [170, 7, 1.3], [560, 4, 1.2]], drive: 3, level: 0.6, whine: 11, pops: 0.8,
  },
};

const CYCLES = 14;
const cache = new WeakMap(); // audio context → rendered loops

/** Render the exhaust pulses of CYCLES engine cycles as a seamless loop. */
function renderCycles(ctx, spec) {
  if (!cache.has(ctx)) cache.set(ctx, new Map());
  const loops = cache.get(ctx);
  if (loops.has(spec)) return loops.get(spec);

  const refRpm = spec.redline * 0.6; // the loop plays at rate 1 at this speed
  const cycle = (120 / refRpm) * ctx.sampleRate; // samples per 720°
  const n = Math.round(cycle * CYCLES);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const out = buf.getChannelData(0);
  const gap = cycle / spec.fires.length;
  const jitter = () => (Math.random() * 2 - 1) * spec.rough;
  for (let c = 0; c < CYCLES; c++) {
    for (const f of spec.fires) {
      const start = (c + f.at) * cycle + jitter() * gap * 0.25;
      const amp = f.amp * (1 + jitter());
      const tau = gap * spec.width * 0.4;
      const len = Math.ceil(tau * 9);
      let turb = 0;
      for (let i = 0; i < len; i++) {
        const x = i / tau;
        // Blow-down: pressure jumps as the exhaust valve opens, then swings below ambient.
        const pulse = (1 - Math.exp(-x * 6)) * Math.exp(-x) * Math.cos(x * 1.5);
        turb += (Math.random() * 2 - 1 - turb) * 0.45;
        const at = (((Math.floor(start) + i) % n) + n) % n; // wrap so the loop has no seam
        out[at] += amp * (pulse + turb * spec.hiss * Math.exp(-x * 0.8));
      }
    }
  }
  let mean = 0, peak = 0;
  for (const v of out) mean += v / n;
  for (let i = 0; i < n; i++) { out[i] -= mean; peak = Math.max(peak, Math.abs(out[i])); }
  for (let i = 0; i < n; i++) out[i] /= peak;

  const loop = { buf, refRpm };
  loops.set(spec, loop);
  return loop;
}

function softClip(drive) {
  const curve = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * drive) / Math.tanh(drive);
  return curve;
}

/** One running engine. Connect `out` to the mixer and call set() every frame. */
export class EngineVoice {
  constructor(ctx, type) {
    const spec = (this.spec = ENGINES[type]);
    this.ctx = ctx;
    const { buf, refRpm } = renderCycles(ctx, spec);
    this.refRpm = refRpm;
    this.src = ctx.createBufferSource();
    this.src.buffer = buf;
    this.src.loop = true;
    this.trim = 1 + (Math.random() - 0.5) * 0.03; // no two engines are identical

    this.throttle = ctx.createBiquadFilter();
    this.throttle.type = 'lowpass';
    this.throttle.Q.value = 0.6;
    this.throttle.frequency.value = spec.open[0];
    const clip = ctx.createWaveShaper();
    clip.curve = softClip(spec.drive);
    let node = this.src.connect(this.throttle).connect(clip);
    for (const [hz, db, q] of spec.body) {
      const peak = ctx.createBiquadFilter();
      peak.type = 'peaking';
      peak.frequency.value = hz; peak.gain.value = db; peak.Q.value = q;
      node = node.connect(peak);
    }
    const rumble = ctx.createBiquadFilter(); // keep sub-bass from eating the headroom
    rumble.type = 'highpass'; rumble.frequency.value = 38;
    this.load = ctx.createGain(); this.load.gain.value = 0;
    this.cut = ctx.createGain(); // dips briefly during gear changes
    this.out = ctx.createGain();
    node.connect(rumble).connect(this.load).connect(this.cut).connect(this.out);

    if (spec.whine) {
      this.whine = ctx.createOscillator(); this.whine.type = 'triangle';
      this.whineGain = ctx.createGain(); this.whineGain.gain.value = 0;
      this.whine.connect(this.whineGain).connect(this.out);
      this.whine.start();
    }
    this.src.start(0, Math.random() * buf.duration);
    this.rpm = 0;
  }

  /** rev 0..1 of the usable range, throttle 0..1, doppler = pitch multiplier */
  set(rev, throttle, doppler = 1, t = this.ctx.currentTime) {
    const { spec } = this;
    const rpm = spec.idle + (spec.redline - spec.idle) * rev;
    this.rpm = rpm;
    this.src.playbackRate.setTargetAtTime((rpm / this.refRpm) * this.trim * doppler, t, 0.035);
    const [shut, open] = spec.open;
    this.throttle.frequency.setTargetAtTime(shut + (open - shut) * (0.15 * rev + 0.85 * throttle * (0.45 + 0.55 * rev)), t, 0.06);
    this.load.gain.setTargetAtTime(spec.level * (0.3 + 0.2 * rev + 0.5 * throttle), t, 0.06);
    if (this.whine) {
      this.whine.frequency.setTargetAtTime((rpm / 60) * spec.whine * doppler, t, 0.05);
      this.whineGain.gain.setTargetAtTime(0.07 * rev * (0.25 + 0.75 * throttle), t, 0.08);
    }
  }

  /** Ignition cut while the next gear goes in. */
  shift(t = this.ctx.currentTime) {
    this.cut.gain.cancelScheduledValues(t);
    this.cut.gain.setTargetAtTime(0.2, t, 0.012);
    this.cut.gain.setTargetAtTime(1, t + 0.07, 0.03);
  }

  stop() {
    this.src.stop();
    this.whine?.stop();
    this.out.disconnect();
  }
}
