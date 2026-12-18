// ─────────────────────────────────────────────────────────────────────────────
// All sound is synthesised. The important part is synthFart(): a train of
// decaying pulses (a flapping valve) whose rate wanders, mixed with gated noise.
// ─────────────────────────────────────────────────────────────────────────────
export function createAudio() {
  let ctx = null, master, music, wet, muted = false, noiseBuf, timer = null, step = 0, nextT = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
    music = ctx.createGain(); music.gain.value = 0.32; music.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // echoey-canyon reverb for the big moments
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3; }
    const conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.35; wet.connect(conv).connect(master);
    // wind
    const w = ctx.createBufferSource(); w.buffer = noiseBuf; w.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 160; lfo.connect(lg).connect(f.frequency); lfo.start();
    w.connect(f).connect(g).connect(master); w.start();
    return true;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.2, to = 0, delay = 0, at = 0, attack = 0.006, out = master, lp = 0, vib = 0 } = {}) {
    if (!ctx) return;
    const t = (at || ctx.currentTime) + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = freq * 0.06; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 3; o.connect(f).connect(g); } else o.connect(g);
    g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, { vol = 0.3, freq = 800, to = 0, q = 1, type = 'lowpass', delay = 0, at = 0, out = master } = {}) {
    if (!ctx) return;
    const t = (at || ctx.currentTime) + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  function synthFart({ dur, f0, f1, wob, air, stutter }) {
    const sr = ctx.sampleRate, n = Math.floor(sr * dur), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    let ph = 0, amp = 1, walk = 0, lp = 0, jit = 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      let f = f0 * Math.pow(f1 / f0, t) * (1 + walk) * jit;
      if (t > 0.82) f *= 1 - (t - 0.82) * 2.6;                       // the sad little sputter at the end
      ph += f / sr;
      if (ph >= 1) {
        ph -= 1;
        walk = Math.max(-wob, Math.min(wob, walk + (Math.random() - 0.5) * wob * 0.7));
        jit = 1 + (Math.random() - 0.5) * 0.14;
        amp = Math.random() < stutter ? 0.08 : 0.65 + Math.random() * 0.35;
      }
      const flap = Math.exp(-ph * 5);
      const buzz = flap * (Math.sin(ph * 6.283) + 0.6 * Math.sin(ph * 18.85) + 0.4 * Math.sin(ph * 37.7));
      lp += ((Math.random() * 2 - 1) - lp) * 0.35;
      const env = Math.min(1, i / (sr * 0.012)) * Math.min(1, (1 - t) * 7);
      d[i] = Math.tanh((buzz * amp * 1.5 + lp * air * (0.35 + flap)) * 1.4) * env;
    }
    return buf;
  }
  function fart(recipe, vol = 0.7, big = false) {
    if (!ensure()) return;
    const r = { ...recipe }, k = 0.88 + Math.random() * 0.26; r.f0 *= k; r.f1 *= k;
    const s = ctx.createBufferSource(); s.buffer = synthFart(r);
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 340; body.Q.value = 1.2; body.gain.value = 8;
    const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 2600;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(body).connect(top).connect(g); g.connect(master); if (big) g.connect(wet);
    s.start();
    if (big) { tone(55, 1.6, { vol: 0.6, to: 26 }); noise(1.2, { vol: 0.35, freq: 180, out: wet }); }
  }

  // ── Music: a tuba and some plucky strings sneaking through the rubble ──────
  const BASS = [0, null, 7, null, 0, null, 7, 5, 3, null, 10, null, 2, null, 7, null];
  const PLUCK = [null, 12, 15, 12, null, 19, null, 12, null, 15, 19, 15, null, 14, 17, 11];
  const hz = (n) => 65.41 * Math.pow(2, n / 12);
  function schedule() {
    if (!ctx || muted) return;
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.3) {
      const bar = Math.floor(step / 16) % 4, sh = bar === 2 ? 5 : bar === 3 ? -2 : 0, i = step % 16;
      if (BASS[i] != null) tone(hz(BASS[i] + sh), 0.26, { type: 'sawtooth', vol: 0.5, lp: 320, attack: 0.03, at: nextT, out: music });
      if (PLUCK[i] != null && bar !== 0) tone(hz(PLUCK[i] + 12 + sh), 0.16, { type: 'triangle', vol: 0.28, at: nextT, out: music });
      if (i % 4 === 2) noise(0.05, { vol: 0.12, freq: 6000, type: 'highpass', at: nextT, out: music });
      nextT += 0.19; step++;
    }
  }

  function say(text, { pitch = 0.1, rate = 0.85 } = {}) {
    if (muted || !window.speechSynthesis) return false;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.pitch = pitch; u.rate = rate; u.volume = 1;
    speechSynthesis.speak(u); return true;
  }

  return {
    start() { if (ensure() && !timer) timer = setInterval(schedule, 100); },
    stopMusic() { clearInterval(timer); timer = null; },
    toggleMute() { muted = !muted; if (ctx) master.gain.value = muted ? 0 : 0.8; if (muted) window.speechSynthesis?.cancel(); return muted; },
    duck(on) { if (ctx) music.gain.setTargetAtTime(on ? 0.02 : 0.32, ctx.currentTime, 0.1); },
    fart, say, hush() { window.speechSynthesis?.cancel(); },
    squeak() { if (ensure()) fart({ dur: 0.22, f0: 380, f1: 640, wob: 0.1, air: 0.1, stutter: 0 }, 0.35); },
    raspberry(v = 0.4) { if (ensure()) fart({ dur: 0.9, f0: 300, f1: 110, wob: 0.5, air: 0.2, stutter: 0.1 }, v); },
    munch() { for (let i = 0; i < 4; i++) { noise(0.09, { vol: 0.4, freq: 1400 - i * 120, to: 500, delay: i * 0.17, q: 2 }); tone(150, 0.07, { vol: 0.15, to: 90, delay: i * 0.17 }); } },
    rumble() { for (let i = 0; i < 5; i++) tone(60 + Math.random() * 50, 0.25, { type: 'sawtooth', vol: 0.22, to: 45 + Math.random() * 70, lp: 260, delay: i * 0.13 }); },
    groan(v) { if (v > 0.01) { const f = 75 + Math.random() * 50; tone(f, 1.1, { type: 'sawtooth', vol: 0.3 * v, to: f * 0.7, lp: 560, attack: 0.25, vib: 6 }); } },
    cough(v = 1) { for (let i = 0; i < 3; i++) { noise(0.12, { vol: 0.35 * v, freq: 900, type: 'bandpass', q: 2, delay: i * 0.28 }); tone(190, 0.12, { type: 'sawtooth', vol: 0.16 * v, to: 110, lp: 800, delay: i * 0.28 }); } },
    freeze() { tone(900, 0.14, { type: 'square', vol: 0.08, to: 1500 }); },
    fall() { tone(900, 0.6, { vol: 0.14, to: 180 }); },
    thud(v = 1) { tone(110, 0.3, { vol: 0.7 * v, to: 34 }); noise(0.2, { vol: 0.4 * v, freq: 300 }); },
    inflate() { tone(220, 1.3, { type: 'square', vol: 0.06, to: 900, vib: 13 }); },
    pop() { noise(0.08, { vol: 0.8, freq: 5000 }); tone(500, 0.1, { vol: 0.3, to: 80 }); },
    kick() { tone(170, 0.5, { vol: 1, to: 28 }); noise(0.35, { vol: 0.9, freq: 1200, to: 120 }); noise(1.3, { vol: 0.6, freq: 700, out: wet }); },
    swoosh() { noise(0.22, { vol: 0.22, freq: 500, to: 2600, type: 'bandpass', q: 2 }); },
    hurt() { tone(330, 0.3, { type: 'square', vol: 0.18, to: 110 }); noise(0.14, { vol: 0.4, freq: 900 }); },
    open() { noise(0.12, { vol: 0.3, freq: 1800, type: 'bandpass', q: 5 }); tone(240, 0.2, { type: 'triangle', vol: 0.2, to: 520 }); },
    pickup(gold) { (gold ? [0, 4, 7, 12, 16, 19, 24] : [0, 7, 12]).forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.3, { type: 'triangle', vol: 0.18, delay: i * 0.07 })); },
    day() { [0, 0, 0, 5, 7, 12].forEach((n, i) => tone(196 * Math.pow(2, n / 12), 0.35, { type: 'sawtooth', vol: 0.16, lp: 1300, delay: i * 0.14 })); },
    over() { [7, 6, 5, 4].forEach((n, i) => tone(196 * Math.pow(2, n / 12), i === 3 ? 1.2 : 0.35, { type: 'sawtooth', vol: 0.22, lp: 900, delay: i * 0.38, vib: 6 })); },
    burp() { if (!ensure()) return; tone(92, 0.55, { type: 'sawtooth', vol: 0.4, to: 70, lp: 420, attack: 0.03, vib: 9 }); noise(0.5, { vol: 0.2, freq: 300, type: 'bandpass', q: 3 }); },
    trumpet() { if (!ensure()) return; fart({ dur: 1.0, f0: 230, f1: 240, wob: 0.04, air: 0.05, stutter: 0 }, 0.6); [0, 4, 7, 12].forEach((n, i) => tone(349 * Math.pow(2, n / 12), i === 3 ? 0.5 : 0.16, { type: 'sawtooth', vol: 0.14, lp: 1800, delay: 0.9 + i * 0.13 })); },
    sbd() { noise(1.6, { vol: 0.05, freq: 3000, type: 'highpass' }); tone(50, 2, { vol: 0.25, to: 40, delay: 0.6 }); },
    radio(v = 1) { if (!ensure()) return; noise(0.35 * v, { vol: 0.18, freq: 2400, type: 'bandpass', q: 0.7 }); tone(1400, 0.08, { type: 'square', vol: 0.03, to: 700, delay: 0.25 * v }); },
    bark(v = 1) { if (!ensure()) return; for (let i = 0; i < 2; i++) { tone(560, 0.09, { type: 'square', vol: 0.12 * v, to: 330, lp: 1500, delay: i * 0.16 }); noise(0.07, { vol: 0.12 * v, freq: 900, type: 'bandpass', q: 2, delay: i * 0.16 }); } },
    whimper() { if (!ensure()) return; tone(950, 0.45, { vol: 0.07, to: 620, vib: 9, attack: 0.05 }); tone(820, 0.35, { vol: 0.05, to: 560, vib: 9, delay: 0.5 }); },
    drum() { tone(95, 0.45, { vol: 0.9, to: 40 }); noise(0.5, { vol: 0.4, freq: 240, out: wet }); },
  };
}
