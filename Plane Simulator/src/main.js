// ─────────────────────────────────────────────────────────────────────────────
// Skyward: game states (menu, flying, paused, crashed), world setup, the
// fixed-step physics loop, key actions, navigation guidance, landing
// ratings, crash effects and per-frame updates of model, cockpit, camera,
// HUD and audio.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { aircraftById } from './specs.js';
import { buildAircraft, animateAircraft } from './models.js';
import { buildCockpit } from './cockpit.js';
import { FlightModel, DT } from './flight.js';
import { buildTerrain, ground, AIRPORTS, apToWorld } from './terrain.js';
import { buildAirports, RUNWAY_ENDS } from './airports.js';
import { buildSky, TIMES } from './sky.js';
import { createInput } from './input.js';
import { FlightAudio } from './audio.js';
import { CameraRig, VIEWS } from './camera.js';
import { glowTexture } from './parts.js';
import * as HUD from './hud.js';

const D = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ── Settings ─────────────────────────────────────────────────────────────────
const DEFAULTS = { aircraft: 'skylark', start: 'runway', airport: 'harbor', time: 'noon', weather: 'scattered', assist: 'on', invert: 'sim' };
const settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('skyward.settings') || '{}')); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem('skyward.settings', JSON.stringify(settings)); } catch { /* ignore */ } };
const inputSettings = { get invertPitch() { return settings.invert === 'arcade'; } };

// ── Renderer / scene ─────────────────────────────────────────────────────────
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 150000);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

const terrain = buildTerrain();
scene.add(terrain);
const airports = buildAirports();
scene.add(airports.group);
const towers = AIRPORTS.map((a) => a.tower);
const town = terrain.getObjectByName('town');
const sea = terrain.getObjectByName('sea');

const input = createInput(canvas, inputSettings);
const audio = new FlightAudio();
const rig = new CameraRig(camera);

// ── Per-flight state ─────────────────────────────────────────────────────────
let env = null;          // sky / lights for the chosen time and weather
let craft = null;        // { spec, ctx (model), cockpit, fm }
let state = 'menu';
let navIdx = 0;
let showHud = true;
let crashFx = null;
let crashTimer = 0;
let simTime = 0, acc = 0;
const world = { ground };

function setEnvironment() {
  if (env && env.key === settings.time + settings.weather) return;
  if (env) for (const o of env.objects) scene.remove(o);
  const before = new Set(scene.children);
  const sky = buildSky(scene, renderer, settings.time, settings.weather);
  env = { ...sky, key: settings.time + settings.weather, objects: scene.children.filter((o) => !before.has(o)) };
  const night = TIMES[settings.time].night;
  town.material.emissive.set(night > 0.3 ? '#ffffff' : '#000000');
  town.material.emissiveIntensity = night * 0.9;
  sea.material.color.set(night > 0.8 ? '#0a1a28' : '#1d4a66');
}

function disposeCraft() {
  if (!craft) return;
  scene.remove(craft.ctx.root);
  craft.ctx.root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
  craft = null;
}

function loadCraft() {
  const spec = aircraftById(settings.aircraft);
  if (craft && craft.spec === spec) return;
  disposeCraft();
  const ctx = buildAircraft(spec);
  const cockpit = buildCockpit(ctx);
  scene.add(ctx.root);
  const fm = new FlightModel(spec, world, ctx.hull);
  craft = { spec, ctx, cockpit, fm };
}

/** Put the aircraft at the start position chosen in the menu. */
function placeCraft(start = settings.start) {
  const { spec, fm } = craft;
  const ap = AIRPORTS.find((a) => a.id === settings.airport) ?? AIRPORTS[0];
  const endIdx = RUNWAY_ENDS.findIndex((e) => e.ap === ap && e.sign === 1);
  navIdx = endIdx;
  const end = RUNWAY_ENDS[endIdx];
  fm.assist = settings.assist === 'on';
  if (start === 'runway') {
    fm.reset(apToWorld(ap, -ap.length / 2 + 40 + spec.length * 0.6, 0), ap.heading, 0, { ground: true });
  } else if (start === 'approach') {
    const d = 8000;
    const p = end.threshold.clone().addScaledVector(end.dir, -d);
    p.y = ap.elev + Math.tan(3 * D) * (d + 300) + fm.lowestOffset();
    fm.reset(p, end.heading, spec.vApproach * 1.08, { gamma: -3 * D, flaps: spec.flapNotches.length - 1 });
    fm.gearDown = true; fm.gearPos = 0;
  } else {
    const p = end.threshold.clone().addScaledVector(end.dir, -9000);
    p.y = ap.elev + 1500;
    fm.reset(p, end.heading, Math.min(spec.vNe * 0.62, spec.vApproach * 2), {});
  }
  fm.lights = true;
  fm.night = TIMES[settings.time].night;
  syncModel(0);
}

function syncModel(dt) {
  const { ctx, fm } = craft;
  ctx.root.position.copy(fm.pos);
  ctx.root.quaternion.copy(fm.quat);
  animateAircraft(ctx, fm.visual(simTime), dt);
}

// ── Navigation guidance (bearing, localizer, glide slope) ───────────────────
function computeNav(fm) {
  const e = RUNWAY_ENDS[navIdx];
  const rel = new THREE.Vector3().subVectors(fm.pos, e.threshold);
  const along = -(rel.x * e.dir.x + rel.z * e.dir.z); // > 0 while approaching
  const right = new THREE.Vector3(-e.dir.z, 0, e.dir.x);
  const cross = rel.x * right.x + rel.z * right.z;
  const dist = Math.hypot(rel.x, rel.z);
  const bearing = Math.atan2(-rel.x, rel.z);
  const locDev = -Math.atan2(cross, Math.max(along, 1)) / D; // + = centre line is to your right
  const gsDev = Math.atan2(fm.pos.y - fm.lowestOffset() - e.ap.elev, Math.max(along + 300, 1)) / D - 3;
  const ils = along > 0 && along < 30000 && Math.abs(locDev) < 12;
  return { ...e, dist, bearing: (bearing + Math.PI * 2) % (Math.PI * 2), locDev, gsDev, ils, short: e.short };
}

// ── Flight control ───────────────────────────────────────────────────────────
function startFlight() {
  save();
  setEnvironment();
  loadCraft();
  placeCraft();
  audio.start(craft.spec.engine.type);
  rig.set(1);
  rig.smoothYaw = null;
  rig.orbit.yaw = -craft.fm.tel.heading + 2.4;
  clearCrash();
  state = 'flying';
  acc = 0;
  HUD.showScreen(null);
  HUD.toast(settings.start === 'runway' ? 'Release the parking brake (P), then full throttle (R)' : `${craft.spec.name} · ${STARTS_LABEL[settings.start]}`, 4000);
}
const STARTS_LABEL = { approach: 'cleared to land', cruise: 'you have control' };

function toMenu() {
  state = 'menu';
  clearCrash();
  setEnvironment();
  loadCraft();
  placeCraft('runway');
  rig.set(2);
  rig.orbit = { yaw: -craft.fm.tel.heading + 2.3, pitch: 0.12, zoom: 1.1 };
  audio.pause();
  HUD.showScreen('menu');
}

function togglePause() {
  if (state === 'flying') { state = 'paused'; audio.pause(); HUD.showScreen('pause'); }
  else if (state === 'paused') { state = 'flying'; audio.resume(); HUD.showScreen(null); }
}

function handleKeys(fm) {
  const p = (...k) => input.pressed(...k);
  if (p('Escape')) togglePause();
  if (state !== 'flying') return;
  if (p('KeyG')) { const msg = fm.toggleGear(); HUD.toast(msg); audio.burst(180, 0.5, 0.25); }
  if (p('KeyV')) { fm.setFlaps(1); HUD.toast(`FLAPS ${fm.flapDeg}°`); }
  if (p('KeyB')) { fm.setFlaps(-1); HUD.toast(`FLAPS ${fm.flapDeg}°`); }
  if (p('KeyK')) {
    if (!fm.spec.spoilers) HUD.toast('No spoilers on this aircraft');
    else { fm.spoilerTarget = fm.spoilerTarget ? 0 : 1; HUD.toast(fm.spoilerTarget ? 'SPOILERS EXTENDED' : 'SPOILERS RETRACTED'); }
  }
  if (p('KeyP')) { fm.parking = !fm.parking; HUD.toast(fm.parking ? 'PARKING BRAKE SET' : 'PARKING BRAKE RELEASED'); }
  if (p('KeyL')) { fm.lights = !fm.lights; HUD.toast(fm.lights ? 'LIGHTS ON' : 'LIGHTS OFF'); }
  if (p('KeyY')) { fm.assist = !fm.assist; fm.trim = clamp(fm.tel.alpha ?? 0, -0.1, 0.2); HUD.toast(fm.assist ? 'FLIGHT ASSIST ON' : 'FLIGHT ASSIST OFF · use trim [ ]'); }
  if (p('BracketLeft')) fm.trim -= 0.25 * D;
  if (p('BracketRight')) fm.trim += 0.25 * D;
  if (p('KeyX')) fm.throttle = 0;
  if (p('KeyC')) { rig.next(); HUD.cameraLabel(rig.name); }
  for (let i = 0; i < VIEWS.length; i++) if (p(`Digit${i + 1}`)) { rig.set(i); HUD.cameraLabel(rig.name); }
  if (p('KeyO')) rig.resetView();
  if (p('KeyH')) HUD.toggleHelp();
  if (p('KeyI')) showHud = !showHud;
  if (p('KeyM')) { audio.setMuted(!audio.muted); HUD.toast(audio.muted ? 'SOUND OFF' : 'SOUND ON'); }
  if (p('KeyN')) { navIdx = (navIdx + 1) % RUNWAY_ENDS.length; HUD.toast(`Destination: ${RUNWAY_ENDS[navIdx].name}`); }
  if (p('Backspace')) startFlight();
}

function onEvent(ev, fm) {
  if (ev.type === 'touchdown') {
    const fpm = Math.round(ev.sink * 196.85);
    let r = ['Butter! Perfect landing', 'good'];
    if (ev.sink > 3) r = ['Hard landing', 'bad'];
    else if (ev.sink > 2) r = ['Firm landing', ''];
    else if (ev.sink > 1) r = ['Smooth landing', 'good'];
    const onRunway = ground(fm.pos.x, fm.pos.z).runway;
    HUD.toast(`${r[0]} · ${fpm} ft/min${onRunway ? '' : ' · off the runway!'}`, 3500, r[1]);
    audio.burst(1400, 0.35, Math.min(0.6, 0.15 + ev.sink * 0.1));
    audio.burst(120, 0.3, Math.min(0.8, ev.sink * 0.2));
  } else if (ev.type === 'tailstrike') {
    if (!fm._tailWarned) { HUD.toast('TAIL STRIKE · less pitch on rotation/flare', 2500, 'bad'); fm._tailWarned = true; setTimeout(() => { fm._tailWarned = false; }, 3000); }
  } else if (ev.type === 'crash') {
    startCrash(ev.reason, fm);
  }
}

// ── Crash effect: fireball + smoke ───────────────────────────────────────────
function startCrash(reason, fm) {
  state = 'crashed';
  crashTimer = 0;
  const group = new THREE.Group();
  group.position.copy(fm.pos);
  const puffs = [];
  const n = 26;
  for (let i = 0; i < n; i++) {
    const fire = i < 12;
    const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: fire ? 0xffa040 : 0x2a2a2a, transparent: true, depthWrite: false,
      blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: fire ? 1 : 0.8 });
    const s = new THREE.Sprite(mat);
    const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.2 + 0.3, (Math.random() - 0.5) * 2).multiplyScalar(craft.spec.span * (fire ? 0.6 : 0.3));
    puffs.push({ s, v, fire, delay: fire ? Math.random() * 0.2 : 0.2 + Math.random() * 0.8 });
    group.add(s);
  }
  scene.add(group);
  crashFx = { group, puffs };
  if (rig.mode === 0) rig.set(2);
  fm.vel.set(0, 0, 0);
  audio.burst(80, 1.8, 1.0);
  audio.burst(400, 1.0, 0.5);
  $('crashReason').textContent = reason;
}
function updateCrash(dt) {
  if (!crashFx) return;
  crashTimer += dt;
  const size = craft.spec.span;
  for (const p of crashFx.puffs) {
    const t = crashTimer - p.delay;
    p.s.visible = t > 0;
    if (t <= 0) continue;
    p.s.position.addScaledVector(p.v, dt);
    p.v.multiplyScalar(1 - dt * 0.8);
    p.v.y += dt * (p.fire ? 2 : 6);
    const k = p.fire ? Math.min(1, t * 3) : Math.min(1, t * 0.5);
    p.s.scale.setScalar(size * (p.fire ? 0.6 + k * 0.8 : 0.5 + t * 0.5));
    p.s.material.opacity = p.fire ? Math.max(0, 1 - t * 0.5) : Math.max(0, 0.75 - t * 0.08);
  }
  if (crashTimer > 1.6 && $('crash').classList.contains('hidden') && state === 'crashed') { HUD.showScreen('crash'); audio.pause(); }
}
function clearCrash() {
  if (crashFx) { scene.remove(crashFx.group); crashFx = null; }
}

// ── Menu wiring ──────────────────────────────────────────────────────────────
HUD.buildMenu(settings, (k, v) => {
  settings[k] = v;
  save();
  if (state === 'menu') toMenu();
}, startFlight);
$('resumeBtn').onclick = togglePause;
$('restartBtn').onclick = startFlight;
$('quitBtn').onclick = toMenu;
$('retryBtn').onclick = startFlight;
$('crashMenuBtn').onclick = toMenu;

// ── Main loop ────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
toMenu();

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const { fm, ctx, cockpit, spec } = craft;
  const ax = input.axes(dt);
  handleKeys(fm);

  if (state === 'flying') {
    if (ax.throttleSet != null) fm.throttle = ax.throttleSet;
    fm.throttle = clamp(fm.throttle + ax.throttleRate * dt * 0.45, 0, 1);
    const ctl = { pitch: ax.pitch, roll: ax.roll, yaw: ax.yaw, brake: ax.brake };
    acc += dt;
    let steps = 0;
    while (acc >= DT && steps < 14 && state === 'flying') {
      fm.step(DT, ctl);
      for (const ev of fm.events) onEvent(ev, fm);
      acc -= DT; steps++;
      simTime += DT;
    }
    if (steps >= 14) acc = 0;
    syncModel(dt);
  } else if (state === 'menu') {
    simTime += dt;
    rig.orbit.yaw += dt * 0.12;
    syncModel(dt);
  } else if (state === 'crashed') {
    simTime += dt;
    updateCrash(dt);
    ctx.root.visible = crashTimer < 0.15;
  }
  if (state !== 'crashed') ctx.root.visible = true;

  const tel = fm.tel;
  tel.fm = fm;
  tel.spec = spec;
  tel.braking = ax.brake > 0;
  tel.nav = computeNav(fm);

  rig.update(dt, fm, spec, ctx.root, input.look, ground, towers);
  cockpit.update(dt, fm, tel, rig.mode === 0 && state !== 'menu');

  const shadowSize = Math.max(30, spec.shadow * (rig.mode === 0 ? 0.6 : 1));
  env.follow(fm.pos, camera.position, shadowSize);
  sea.position.set(Math.round(camera.position.x / 1000) * 1000, 0.05, Math.round(camera.position.z / 1000) * 1000);
  const pxScale = renderer.domElement.height / (2 * Math.tan((camera.fov * D) / 2));
  airports.update(rig.mode === 0 ? camera.position : fm.pos, TIMES[settings.time].night, pxScale);

  if (state !== 'menu') {
    // Ground proximity: will we hit terrain within ~10 s on this path?
    let pullUp = false;
    if (!fm.onGround && fm.tel.agl < 1500 && !(fm.gearDown && fm.flap > 0.2 && fm.vel.y > -8)) {
      for (const t of [3, 6, 10]) {
        const x = fm.pos.x + fm.vel.x * t, z = fm.pos.z + fm.vel.z * t, y = fm.pos.y + fm.vel.y * t;
        if (y < ground(x, z).h + 30) { pullUp = true; break; }
      }
    }
    const lookingAhead = Math.abs(rig.look.yaw) < 0.05 && Math.abs(rig.look.pitch) < 0.05;
    HUD.updateHud(dt, {
      tel, fm, nav: tel.nav, braking: ax.brake > 0, pullUp,
      showScreenHud: showHud && rig.mode === 0 && spec.cockpit !== 'fighter' && lookingAhead,
      fov: camera.fov, hudYOffset: 0,
    });
    $('hud').style.opacity = showHud ? 1 : 0;
    audio.update(fm.spool, fm.ab, fm.tel.V ?? 0, fm.tel.stall, rig.mode === 0);
  }

  renderer.render(scene, camera);
  input.endFrame();
}
frame();

// Debug hook for automated tests.
window.__sim = { get craft() { return craft; }, get state() { return state; }, settings, startFlight, toMenu, placeCraft, computeNav, rig, scene, camera, renderer };
