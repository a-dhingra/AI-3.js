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
      } else if (biome === 'dustbin') {
        loopNoise(0.08, 90, 'lowpass', true);                     // muffled motor rumble
        const w = loopNoise(0.05, 700, 'bandpass', false, 2);     // airflow whistle
        let ph = 0;
        amb = { timer: setInterval(() => {
          ph += 0.2; w.f.frequency.value = 650 + Math.sin(ph) * 200;
          if (Math.random() < 0.15) tone(3000 + Math.random() * 2000, 0.05, { vol: 0.02, type: 'triangle' }); // glitter tinkle
        }, 300) };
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

    // ── combat + colony ──
    bite() { noise(0.05, { vol: 0.25, freq: 2600, type: 'bandpass', q: 2 }); tone(900, 0.06, { type: 'square', vol: 0.05, slide: 0.5 }); },
    hurt() { tone(220, 0.25, { type: 'sawtooth', vol: 0.1, slide: 0.5 }); noise(0.15, { vol: 0.2, freq: 1200 }); },
    ko() { [880, 660, 440].forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.07, delay: i * 0.07 })); tone(1760, 0.3, { vol: 0.03, delay: 0.2 }); },
    alarm() { for (let i = 0; i < 3; i++) { tone(1100, 0.08, { type: 'square', vol: 0.05, delay: i * 0.14 }); tone(800, 0.08, { type: 'square', vol: 0.05, delay: i * 0.14 + 0.07 }); } },
    hiss() { noise(0.7, { vol: 0.25, freq: 4500, type: 'highpass', slide: 0.7 }); tone(140, 0.5, { type: 'sawtooth', vol: 0.04, slide: 0.7 }); },
    fire() { noise(0.45, { vol: 0.35, freq: 700, type: 'bandpass', q: 0.8, slide: 2.2 }); tone(160, 0.3, { type: 'sawtooth', vol: 0.05, slide: 0.6 }); },
    inferno() { noise(1.3, { vol: 0.5, freq: 300, slide: 6, type: 'bandpass', q: 0.7 }); tone(60, 1, { vol: 0.35, slide: 0.5 }); tone(1200, 0.6, { type: 'sawtooth', vol: 0.03, slide: 0.3 }); },
    spit() { tone(700, 0.1, { type: 'square', vol: 0.05, slide: 2.2 }); noise(0.12, { vol: 0.15, freq: 1800, type: 'bandpass', q: 3 }); },
    armor() { [1318, 1568, 2093].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.06, delay: i * 0.04 })); noise(0.1, { vol: 0.15, freq: 5000, type: 'highpass' }); },
    ghost() { tone(500, 0.9, { vol: 0.07, slide: 2 }); tone(750, 0.9, { vol: 0.04, slide: 2, delay: 0.1 }); },
    dash() { noise(0.35, { vol: 0.35, freq: 900, slide: 4, type: 'bandpass', q: 1.5 }); },
    struggle() { tone(300 + Math.random() * 200, 0.07, { type: 'square', vol: 0.05, slide: 1.5 }); },
    breakFree() { noise(0.3, { vol: 0.3, freq: 2000, type: 'highpass' }); [523, 784, 1046].forEach((f, i) => tone(f, 0.25, { type: 'square', vol: 0.05, delay: i * 0.06 })); },
    deliver() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.09, delay: i * 0.05 })); },
    levelUp() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.45, { type: 'square', vol: 0.05, delay: i * 0.1 })); tone(2093, 1, { vol: 0.04, delay: 0.5 }); },
    heal() { [784, 988, 1175].forEach((f, i) => tone(f, 0.3, { vol: 0.06, delay: i * 0.08 })); },
    windup() { tone(180, 0.38, { type: 'sawtooth', vol: 0.05, slide: 2.2 }); noise(0.3, { vol: 0.08, freq: 3000, type: 'bandpass', q: 4, slide: 1.5 }); },
    dig() { noise(0.5, { vol: 0.25, freq: 250, slide: 0.5 }); tone(600, 0.15, { type: 'triangle', vol: 0.06, delay: 0.35 }); tone(900, 0.2, { type: 'triangle', vol: 0.06, delay: 0.45 }); },
    lock() { tone(1400, 0.06, { type: 'square', vol: 0.04 }); tone(2100, 0.08, { type: 'square', vol: 0.04, delay: 0.06 }); },
    lockOff() { tone(1400, 0.08, { type: 'square', vol: 0.03, slide: 0.5 }); },
    denied() { tone(160, 0.08, { type: 'square', vol: 0.03 }); },
  };
  return api;
}
