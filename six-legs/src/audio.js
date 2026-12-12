// Synthesised sound (Web Audio). Ambience per world + punchy little SFX. No files.
export function createAudio() {
  let ctx = null, master = null, amb = null, muted = false;
  const nodes = [];

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(sec = 2, brown = false) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }

  function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0, attack = 0.005 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, { vol = 0.3, freq = 800, q = 1, type = 'lowpass', delay = 0, slide = 1 } = {}) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(master); s.start(t0); s.stop(t0 + dur + 0.1);
  }

  function stopAmbience() {
    for (const n of nodes) { try { n.stop?.(); n.disconnect?.(); } catch { /* already stopped */ } }
    nodes.length = 0;
    if (amb) { clearInterval(amb.timer); amb = null; }
  }

  function loopNoise(vol, freq, type = 'lowpass', brown = false, q = 0.7) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(4, brown); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f).connect(g).connect(master); s.start();
    nodes.push(s, f, g);
    return { g, f };
  }

  const api = {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.7; return muted; },

    ambience(biome) {
      if (!ensure()) return;
      stopAmbience();
      if (biome === 'house') {
        loopNoise(0.12, 180, 'lowpass', true);                   // room tone / fridge hum
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 58; g.gain.value = 0.025; o.connect(g).connect(master); o.start(); nodes.push(o, g);
        amb = { timer: setInterval(() => { if (Math.random() < 0.5) tone(2400, 0.03, { type: 'square', vol: 0.02 }); }, 1000) }; // clock tick
      } else if (biome === 'tree') {
        const w = loopNoise(0.09, 500, 'bandpass', false, 0.4);   // wind
        let ph = 0;
        amb = { timer: setInterval(() => {
          ph += 0.25; w.f.frequency.value = 380 + Math.sin(ph) * 180;
          if (Math.random() < 0.18) { // bird chirp
            const base = 2200 + Math.random() * 1600, n = 2 + (Math.random() * 3 | 0);
            for (let i = 0; i < n; i++) tone(base, 0.09, { vol: 0.05, slide: 1.4, delay: i * 0.12, type: 'sine' });
          }
        }, 250) };
      } else if (biome === 'street') {
        loopNoise(0.16, 2600, 'highpass', false, 0.3);            // rain hiss
        loopNoise(0.1, 140, 'lowpass', true);                     // distant traffic rumble
        amb = { timer: setInterval(() => {
          if (Math.random() < 0.08) noise(1.6, { vol: 0.08, freq: 300, slide: 2.5 }); // passing car far away
          if (Math.random() < 0.25) tone(1800 + Math.random() * 600, 0.03, { vol: 0.03, type: 'triangle' }); // drip
        }, 400) };
      }
    },
    stopAmbience,

    collect() { tone(880, 0.12, { type: 'triangle', vol: 0.12 }); tone(1320, 0.16, { type: 'triangle', vol: 0.1, delay: 0.06 }); },
    discover() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.1, delay: i * 0.08 })); tone(2093, 0.8, { vol: 0.04, delay: 0.32 }); },
    jump() { tone(420, 0.12, { type: 'square', vol: 0.05, slide: 1.8 }); },
    land() { noise(0.08, { vol: 0.08, freq: 600 }); },
    sniff() { noise(0.5, { vol: 0.12, freq: 600, slide: 4, type: 'bandpass', q: 3 }); tone(300, 0.5, { vol: 0.05, slide: 3 }); },
    warn() { tone(660, 0.12, { type: 'square', vol: 0.06 }); tone(660, 0.12, { type: 'square', vol: 0.06, delay: 0.18 }); },
    stomp() { tone(70, 0.5, { vol: 0.5, slide: 0.5 }); noise(0.4, { vol: 0.4, freq: 400 }); },
    screech() { tone(1800, 0.5, { type: 'sawtooth', vol: 0.06, slide: 0.6 }); },
    horn() { tone(330, 0.6, { type: 'sawtooth', vol: 0.06 }); tone(415, 0.6, { type: 'sawtooth', vol: 0.05 }); },
    whoosh() { noise(0.9, { vol: 0.3, freq: 300, slide: 8, type: 'bandpass', q: 1.2 }); },
    squish() { tone(300, 0.4, { type: 'square', vol: 0.08, slide: 0.2 }); noise(0.25, { vol: 0.2, freq: 900 }); },
    shutter() { noise(0.06, { vol: 0.3, freq: 3000, type: 'highpass' }); noise(0.05, { vol: 0.2, freq: 2000, type: 'highpass', delay: 0.08 }); },
    gate() { [392, 523, 659].forEach((f, i) => tone(f, 0.3, { vol: 0.06, delay: i * 0.05 })); },
    unlockSkin() { [659, 784, 988, 1318].forEach((f, i) => tone(f, 0.35, { type: 'square', vol: 0.05, delay: i * 0.09 })); },
  };
  return api;
}
