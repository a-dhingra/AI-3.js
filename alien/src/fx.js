// ─────────────────────────────────────────────────────────────────────────────
// v2 effects and game feel for Zib's planet:
//   Shards     physics debris from a shattered crystal (gravity, spin, bounces)
//   Motes      glowing energy pickups; they pop out, hover, then home in on Zib
//   Aurora     animated curtains of light on a huge open cylinder
//   Fireflies  drifting glow points that follow the player around
//   Meteors    the occasional shooting star
//   Sfx        tiny WebAudio synth for blasts, hits, shatters and pickups
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { heightAt } from './world.js';

const G = 22;
const _v = new THREE.Vector3();

// ── Shards ───────────────────────────────────────────────────────────────────
const chipGeo = new THREE.TetrahedronGeometry(0.16, 0);

export class Shards {
  constructor(scene) { this.scene = scene; this.list = []; }

  /** Blow a crystal group apart: its own cones plus a spray of small chips. */
  burst(group, color, from) {
    group.updateMatrixWorld(true);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.2, flatShading: true, transparent: true });
    const add = (geo, matrix, size, speed) => {
      const m = new THREE.Mesh(geo, mat);
      matrix.decompose(m.position, m.quaternion, m.scale);
      m.scale.multiplyScalar(size);
      m.castShadow = true;
      this.scene.add(m);
      _v.subVectors(m.position, from).setY(0).normalize();
      const v = new THREE.Vector3(_v.x * speed * (0.6 + Math.random()), 4 + Math.random() * 6, _v.z * speed * (0.6 + Math.random()));
      const w = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14);
      this.list.push({ m, v, w, life: 2.6 + Math.random(), s0: m.scale.x, mat });
    };
    for (const cone of group.children) add(cone.geometry, cone.matrixWorld, 1, 4);
    const base = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) {
      base.makeTranslation(group.position.x + (Math.random() - 0.5), group.position.y + 0.4 + Math.random() * 2.2, group.position.z + (Math.random() - 0.5));
      add(chipGeo, base, 0.6 + Math.random() * 1.2, 7);
    }
    this.lastMat = mat;
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      s.life -= dt;
      s.v.y -= G * dt;
      s.m.position.addScaledVector(s.v, dt);
      s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt;
      const g = heightAt(s.m.position.x, s.m.position.z) + 0.05;
      if (s.m.position.y < g) {
        s.m.position.y = g;
        if (s.v.y < 0) s.v.y *= -0.35;
        s.v.x *= 0.6; s.v.z *= 0.6; s.w.multiplyScalar(0.6);
      }
      if (s.life < 0.7) s.m.scale.setScalar(s.s0 * Math.max(0.001, s.life / 0.7));
      if (s.life <= 0) {
        this.scene.remove(s.m);
        this.list.splice(i, 1);
        if (!this.list.some((o) => o.mat === s.mat)) s.mat.dispose();
      }
    }
    // the shared glow fades as the debris settles
    for (const mat of new Set(this.list.map((s) => s.mat))) mat.emissiveIntensity = Math.max(0.3, mat.emissiveIntensity - dt * 0.8);
  }
}

// ── Motes (collectibles) ─────────────────────────────────────────────────────
const moteGeo = new THREE.OctahedronGeometry(0.17, 0);
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
export { haloTex };

export class Motes {
  constructor(scene) { this.scene = scene; this.list = []; this.onCollect = null; }

  spawn(at, color, n) {
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(moteGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), toneMapped: false }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(1.1);
      g.add(core, halo);
      g.position.copy(at).add(new THREE.Vector3(0, 1.2, 0));
      this.scene.add(g);
      const a = Math.random() * Math.PI * 2, sp = 2.5 + Math.random() * 3;
      this.list.push({ g, core, halo, v: new THREE.Vector3(Math.cos(a) * sp, 6 + Math.random() * 4, Math.sin(a) * sp), age: 0, settled: false, phase: Math.random() * 6 });
    }
  }

  update(dt, t, player) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i], p = m.g.position;
      m.age += dt;
      m.core.rotation.y += dt * 3; m.core.rotation.x += dt * 1.7;
      const dx = player.x - p.x, dy = player.y + 1.1 - p.y, dz = player.z - p.z;
      const d = Math.hypot(dx, dy, dz);
      if (m.age > 0.5 && d < 4.5) {
        // magnet: pull harder the closer it gets
        const pull = 30 / Math.max(d, 0.6);
        m.v.x += (dx / d) * pull * dt; m.v.y += (dy / d) * pull * dt; m.v.z += (dz / d) * pull * dt;
        m.v.multiplyScalar(1 - dt * 3);
        p.addScaledVector(m.v, dt);
        if (d < 0.75) {
          this.onCollect?.(m.core.material.color, p);
          this.scene.remove(m.g);
          m.core.material.dispose(); m.halo.material.dispose();
          this.list.splice(i, 1);
          continue;
        }
      } else if (!m.settled) {
        m.v.y -= G * 0.6 * dt;
        p.addScaledVector(m.v, dt);
        const hover = heightAt(p.x, p.z) + 0.9;
        if (p.y < hover && m.v.y < 0) { m.settled = true; m.base = hover; }
      } else {
        p.y = m.base + Math.sin(t * 2.5 + m.phase) * 0.18;
      }
      // fade out if ignored for a long time
      if (m.age > 25) {
        const k = Math.max(0, 1 - (m.age - 25) / 3);
        m.g.scale.setScalar(k);
        if (k === 0) { this.scene.remove(m.g); m.core.material.dispose(); m.halo.material.dispose(); this.list.splice(i, 1); }
      }
    }
  }
}

// ── Aurora ───────────────────────────────────────────────────────────────────
export function createAurora(scene) {
  const geo = new THREE.CylinderGeometry(260, 260, 150, 128, 1, true);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float time; varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float a = vUv.x * 6.2831;
        // curtains: a wavy band whose base height drifts around the sky
        float wave = sin(a * 3.0 + time * 0.15) * 0.08 + sin(a * 7.0 - time * 0.23) * 0.04 + noise(a * 5.0 + time * 0.1) * 0.08;
        float y = vUv.y - (0.18 + wave);
        float band = smoothstep(0.0, 0.05, y) * exp(-y * 4.0);
        float rays = 0.55 + 0.45 * noise(a * 60.0 + time * 0.6) * noise(a * 23.0 - time * 0.3);
        float patchy = smoothstep(0.25, 0.75, noise(a * 2.0 + time * 0.05));
        vec3 green = vec3(0.15, 1.0, 0.55), violet = vec3(0.7, 0.25, 1.0);
        vec3 col = mix(green, violet, smoothstep(0.05, 0.45, y));
        gl_FragColor = vec4(col * band * rays * patchy * 0.55, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 70;
  scene.add(m);
  return { mesh: m, update(t, focus) { mat.uniforms.time.value = t; m.position.x = focus.x; m.position.z = focus.z; } };
}

// ── Fireflies ────────────────────────────────────────────────────────────────
export function createFireflies(scene, n = 220, R = 22) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 2 * R; pos[i * 3 + 2] = (Math.random() - 0.5) * 2 * R;
    pos[i * 3 + 1] = 0.5 + Math.random() * 4; seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: haloTex, color: new THREE.Color(0.7, 1.6, 1.2), size: 0.35, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  pts.frustumCulled = false;
  scene.add(pts);
  return {
    update(t, dt, focus) {
      for (let i = 0; i < n; i++) {
        const j = i * 3, s = seed[i];
        pos[j] += Math.sin(t * 0.5 + s) * dt * 0.6;
        pos[j + 2] += Math.cos(t * 0.4 + s * 1.3) * dt * 0.6;
        // wrap around the player so the swarm always surrounds them
        let dx = pos[j] - focus.x, dz = pos[j + 2] - focus.z;
        if (dx > R) pos[j] -= 2 * R; else if (dx < -R) pos[j] += 2 * R;
        if (dz > R) pos[j + 2] -= 2 * R; else if (dz < -R) pos[j + 2] += 2 * R;
        pos[j + 1] = heightAt(pos[j], pos[j + 2]) + 0.6 + (Math.sin(t * 0.7 + s) * 0.5 + 0.5) * 3.5;
      }
      geo.attributes.position.needsUpdate = true;
      pts.material.opacity = 0.65 + Math.sin(t * 3) * 0.1;
    },
  };
}

// ── Meteors ──────────────────────────────────────────────────────────────────
export function createMeteors(scene) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]);
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(2, 2, 2.4), transparent: true, opacity: 0, fog: false, toneMapped: false });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  scene.add(line);
  let next = 3, life = 0;
  const p0 = new THREE.Vector3(), dir = new THREE.Vector3();
  const arr = geo.attributes.position.array;
  return {
    update(dt, focus) {
      next -= dt;
      if (next <= 0 && life <= 0) {
        next = 4 + Math.random() * 7; life = 1;
        const a = Math.random() * Math.PI * 2;
        p0.set(focus.x + Math.cos(a) * 200, 120 + Math.random() * 80, focus.z + Math.sin(a) * 200);
        dir.set(-Math.cos(a) + (Math.random() - 0.5), -0.35, -Math.sin(a) + (Math.random() - 0.5)).normalize();
      }
      if (life <= 0) { mat.opacity = 0; return; }
      life -= dt * 1.4;
      const head = p0.clone().addScaledVector(dir, (1 - life) * 160);
      const tail = head.clone().addScaledVector(dir, -30 * Math.min(1, (1 - life) * 3));
      arr[0] = head.x; arr[1] = head.y; arr[2] = head.z; arr[3] = tail.x; arr[4] = tail.y; arr[5] = tail.z;
      geo.attributes.position.needsUpdate = true;
      mat.opacity = Math.sin(Math.max(0, life) * Math.PI);
    },
  };
}

// ── Sfx ──────────────────────────────────────────────────────────────────────
export class Sfx {
  constructor() {
    this.ctx = null;
    const unlock = () => {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.out = this.ctx.createGain(); this.out.gain.value = 0.35; this.out.connect(this.ctx.destination);
      }
      this.ctx.resume?.();
    };
    addEventListener('keydown', unlock); addEventListener('pointerdown', unlock);
  }

  tone(f0, f1, dur, type = 'sine', vol = 0.3, delay = 0) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, vol = 0.3, cutoff = 1800) {
    const c = this.ctx; if (!c) return;
    const buf = c.createBuffer(1, c.sampleRate * dur, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
    src.connect(f).connect(g).connect(this.out); src.start();
  }

  blast() { this.tone(1300, 380, 0.16, 'square', 0.08); }
  hit() { this.tone(700, 520, 0.12, 'triangle', 0.18); }
  shatter() {
    this.noise(0.5, 0.45, 2600);
    [1568, 1319, 1047, 784].forEach((f, i) => this.tone(f, f * 0.98, 0.5, 'triangle', 0.12, i * 0.045));
  }
  collect(combo) {
    const f = 660 * Math.pow(2, Math.min(combo, 12) / 12);
    this.tone(f, f * 1.5, 0.14, 'sine', 0.16);
    this.tone(f * 1.5, f * 2, 0.12, 'sine', 0.08, 0.05);
  }
}
