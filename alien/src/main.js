// ─────────────────────────────────────────────────────────────────────────────
// Entry point: renderer + bloom, follow camera, the character controller
// (movement, jumping, collisions, actions) and the render loop.
//
// v2 "Crystal Hunt": shatter crystals (3 blasts), collect the energy motes
// that burst out, chain pickups for a combo. Hit-stop + camera shake on a
// shatter, synth sound effects, aurora, fireflies and shooting stars.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Alien } from './alien.js';
import { createInput } from './input.js';
import { createWorld, heightAt, WORLD_RADIUS } from './world.js';
import { Shards, Motes, Sfx, createAurora, createFireflies, createMeteors } from './fx.js';

const { damp, clamp } = THREE.MathUtils;

// ── Tunables (also exposed in the GUI) ───────────────────────────────────────
const cfg = {
  walkSpeed: 4,
  runSpeed: 9,
  jumpPower: 9,
  gravity: 26,
  skin: '#6ee05a',
  glow: '#ff4fd8',
  iris: '#7a3cff',
  bloom: 0.7,
};

// ── Renderer, scene, camera ──────────────────────────────────────────────────
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1000);
camera.position.set(0, 4.5, 9);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.enablePan = false;
controls.minDistance = 4;
controls.maxDistance = 22;
controls.maxPolarAngle = Math.PI * 0.47;
controls.target.set(0, 1.6, 0);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), cfg.bloom, 0.5, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ── World + alien + input ────────────────────────────────────────────────────
const world = createWorld(scene);
const alien = new Alien();
scene.add(alien.root);
alien.onStep = (p) => world.spawnDust(p, 2, 0.6);
const input = createInput(canvas);

// ── v2: Crystal Hunt ─────────────────────────────────────────────────────────
const shards = new Shards(scene);
const motes = new Motes(scene);
const sfx = new Sfx();
const aurora = createAurora(scene);
const fireflies = createFireflies(scene);
const meteors = createMeteors(scene);
let score = 0, combo = 0, comboT = 0, shatteredCount = 0;
let best = 0;
try { best = +localStorage.getItem('zib.best') || 0; } catch { /* storage unavailable */ }
let shake = 0, hitstop = 0;
const shakeOffset = new THREE.Vector3();
const ptsEl = document.getElementById('pts'), comboEl = document.getElementById('combo'), scoreEl = document.getElementById('score');
document.getElementById('best').textContent = best;

world.onCrystalHit = (c, at, shattered) => {
  if (!shattered) { sfx.hit(); shake = Math.max(shake, 0.15); return; }
  shards.burst(c.group, c.hue, at);
  motes.spawn(c.group.position, c.hue, 5 + Math.floor(Math.random() * 3));
  world.spawnDust(c.group.position, 14, 2.4, c.hue);
  sfx.shatter();
  shake = 0.7; hitstop = 0.08;
  document.getElementById('shattered').textContent = ++shatteredCount;
};
motes.onCollect = () => {
  combo = comboT > 0 ? combo + 1 : 1;
  comboT = 2.2;
  score += 10 * combo;
  sfx.collect(combo);
  ptsEl.textContent = score;
  scoreEl.classList.remove('bump'); void scoreEl.offsetWidth; scoreEl.classList.add('bump');
  if (combo > 1) { comboEl.textContent = `COMBO ×${combo}`; comboEl.classList.add('on'); }
  if (score > best) { best = score; document.getElementById('best').textContent = best; try { localStorage.setItem('zib.best', best); } catch { /* ignore */ } }
};

// Character state
const pos = new THREE.Vector3(0, heightAt(0, 0), 0);
const vel = new THREE.Vector3();          // horizontal velocity (x, z)
let vy = 0;
let yaw = 0;
let grounded = true;
let airJumps = 1;
let flip = -1;                            // -1 = not flipping, else progress 0..1
let mode = null;                          // 'wave' | 'dance' | null
let modeT = 0;
let blastCooldown = 0;

// ── GUI ──────────────────────────────────────────────────────────────────────
const gui = new GUI({ title: 'Tweak Zib' });
gui.addColor(cfg, 'skin').name('skin').onChange((v) => alien.setSkin(v));
gui.addColor(cfg, 'glow').name('glow').onChange((v) => alien.setGlow(v));
gui.addColor(cfg, 'iris').name('eye').onChange((v) => alien.setIris(v));
gui.add(cfg, 'walkSpeed', 1, 8, 0.1).name('walk speed');
gui.add(cfg, 'runSpeed', 4, 16, 0.1).name('run speed');
gui.add(cfg, 'jumpPower', 4, 16, 0.1).name('jump power');
gui.add(cfg, 'gravity', 8, 50, 0.5);
gui.add(cfg, 'bloom', 0, 2, 0.01).onChange((v) => { bloom.strength = v; });
if (matchMedia('(pointer: coarse)').matches) gui.close();

// ── HUD ──────────────────────────────────────────────────────────────────────
const help = document.getElementById('help');
const stateEl = document.getElementById('state');
let lastLabel = '';
function setLabel(s) { if (s !== lastLabel) { stateEl.textContent = s; lastLabel = s; } }

// ── Helpers ──────────────────────────────────────────────────────────────────
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const wish = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
const prevTarget = new THREE.Vector3();

/** Shortest-path angle easing (avoids spinning the long way round at ±π). */
function dampAngle(a, b, lambda, dt) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * (1 - Math.exp(-lambda * dt));
}

function fireBlast() {
  if (blastCooldown > 0) return;
  blastCooldown = 0.25;
  alien.blast();
  sfx.blast();
  alien.eyeWorldPosition(tmp);
  const dir = new THREE.Vector3(Math.sin(yaw), 0.02, Math.cos(yaw)).normalize();
  tmp.addScaledVector(dir, 0.4);
  world.spawnOrb(tmp, dir, cfg.glow);
}

// ── Main loop ────────────────────────────────────────────────────────────────
const timer = new THREE.Timer();
timer.connect(document); // no huge delta after the tab was hidden

function tick() {
  timer.update();
  let dt = Math.min(timer.getDelta(), 0.05);
  const t = timer.getElapsed();
  // Hit-stop: a few frames of near-frozen time sell the impact of a shatter.
  if (hitstop > 0) { hitstop -= dt; dt *= 0.12; }

  // UI toggles
  if (input.pressed('KeyH')) help.classList.toggle('hidden');

  // Camera-relative movement direction
  const ax = input.axis();
  camera.getWorldDirection(fwd);
  fwd.y = 0; fwd.normalize();
  right.crossVectors(fwd, UP);
  wish.set(0, 0, 0).addScaledVector(fwd, ax.y).addScaledVector(right, ax.x);
  const moving = wish.lengthSq() > 0.0025;
  const running = input.held('ShiftLeft', 'ShiftRight') || input.joyRun();

  // Actions
  if (input.pressed('KeyE')) { mode = 'wave'; modeT = 1.8; }
  if (input.pressed('KeyQ')) { mode = mode === 'dance' ? null : 'dance'; }
  if (input.pressed('KeyF', 'Click')) fireBlast();
  if (mode === 'wave' && (modeT -= dt) <= 0) mode = null;
  if (mode === 'dance' && moving) mode = null; // walking off ends the dance
  blastCooldown -= dt;

  // Jump / double-jump flip
  if (input.pressed('Space')) {
    if (grounded) {
      vy = cfg.jumpPower; grounded = false; airJumps = 1;
      alien.jumpImpulse();
      world.spawnDust(pos, 5, 1.2);
    } else if (airJumps > 0) {
      vy = cfg.jumpPower * 0.85; airJumps--; flip = 0;
      alien.jumpImpulse();
    }
  }

  // Horizontal velocity: snappy on the ground, floaty in the air
  const maxSpeed = running ? cfg.runSpeed : cfg.walkSpeed;
  const accel = grounded ? 10 : 3;
  vel.x = damp(vel.x, wish.x * maxSpeed, accel, dt);
  vel.z = damp(vel.z, wish.z * maxSpeed, accel, dt);
  pos.x += vel.x * dt;
  pos.z += vel.z * dt;

  // Collide with rocks/crystals (push out of circles) and stay inside the world
  for (const o of world.obstacles) {
    if (o.off) continue;
    const dx = pos.x - o.x, dz = pos.z - o.z;
    const d = Math.hypot(dx, dz), min = o.r + 0.55;
    if (d < min && d > 1e-4) { pos.x = o.x + (dx / d) * min; pos.z = o.z + (dz / d) * min; }
  }
  const r = Math.hypot(pos.x, pos.z);
  if (r > WORLD_RADIUS) { pos.x *= WORLD_RADIUS / r; pos.z *= WORLD_RADIUS / r; }

  // Vertical: gravity + terrain following
  const ground = heightAt(pos.x, pos.z);
  if (grounded) {
    pos.y = ground;
  } else {
    vy -= cfg.gravity * dt;
    pos.y += vy * dt;
    if (pos.y <= ground) {
      alien.landImpulse(-vy);
      if (-vy > 6) world.spawnDust(pos, 8, 1.6);
      pos.y = ground; vy = 0; grounded = true; flip = -1;
    }
  }
  if (flip >= 0) flip = Math.min(1, flip + dt / 0.55);

  // Face the direction of travel
  if (moving) yaw = dampAngle(yaw, Math.atan2(wish.x, wish.z), 12, dt);
  alien.root.position.copy(pos);
  alien.root.rotation.y = yaw;

  const speed = Math.hypot(vel.x, vel.z);
  alien.update(dt, t, { speed, grounded, vy, mode, flip: flip >= 1 ? -1 : flip, look: input.pointer });

  // Camera follows: shift both the orbit target and the camera by the same delta
  prevTarget.copy(controls.target);
  controls.target.set(pos.x, pos.y + 1.6, pos.z);
  camera.position.add(tmp.subVectors(controls.target, prevTarget));
  controls.update();

  world.update(t, dt, pos);
  shards.update(dt);
  motes.update(dt, t, pos);
  aurora.update(t, pos);
  fireflies.update(t, dt, pos);
  meteors.update(dt, pos);
  if (comboT > 0 && (comboT -= dt) <= 0) { combo = 0; comboEl.classList.remove('on'); }

  setLabel(!grounded ? (flip >= 0 && flip < 1 ? 'flip!' : 'jumping')
    : mode ?? (speed > cfg.walkSpeed + 0.5 ? 'running' : speed > 0.3 ? 'walking' : 'idle'));

  // Camera shake is added just for this render and removed again, so the
  // orbit controls never see (and accumulate) the offset.
  shake *= Math.exp(-6 * dt);
  shakeOffset.set(Math.sin(t * 61) + Math.sin(t * 27), Math.sin(t * 53) + Math.cos(t * 31), Math.cos(t * 47)).multiplyScalar(shake * 0.12);
  camera.position.add(shakeOffset);
  composer.render();
  camera.position.sub(shakeOffset);
  input.endFrame();
  requestAnimationFrame(tick);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
renderer.setSize(innerWidth, innerHeight);
composer.setSize(innerWidth, innerHeight);
requestAnimationFrame(tick);

// Handle for console tinkering / automated tests.
window.zib = { world, motes, shards, get pos() { return pos; }, get score() { return score; }, get combo() { return combo; }, camera };
