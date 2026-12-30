// ─────────────────────────────────────────────────────────────────────────────
// Apex Rush: entry point.
//
// Game states:  menu → countdown → race → finished (results over a live scene)
//                          ↘ paused ↙
//
// Each frame: read input → step physics in fixed sub-steps (player + AI share
// the same Car physics) → car-vs-car collisions → laps/positions → effects →
// camera → HUD → render (through a bloom composer).
//
// Nitro (earned by drifting / slipstreaming), exhaust flames, collision
// sparks, camera shake, speed lines, bloom, a sky with a sun and clouds, cones
// and barriers to knock over, and a different petrol engine sound per vehicle.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TRACKS, Track, buildTrackScene } from './track.js';
import { VEHICLES, WheelSet, vehicleById } from './vehicles.js';
import { Car } from './car.js';
import { AIDriver } from './ai.js';
import { Effects, Glow } from './effects.js';
import { Props } from './props.js';
import { createInput } from './input.js';
import { RaceAudio } from './audio.js';
import { ENGINES } from './engines.js';
import * as hud from './hud.js';

const { clamp, damp } = THREE.MathUtils;

// ── Settings (remembered between visits) ─────────────────────────────────────
const STORE = 'apexrush.settings';
const settings = { vehicle: 'gt', track: 'coastal', laps: 3, opponents: 5, difficulty: 'normal', field: 'mixed' };
try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE)) || {}); } catch { /* storage unavailable */ }
if (!TRACKS[settings.track]) settings.track = 'coastal';
if (!VEHICLES.some((v) => v.id === settings.vehicle)) settings.vehicle = 'gt';
if (!hud.DIFFICULTY[settings.difficulty]) settings.difficulty = 'normal';
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* ignore */ } };

const recordKey = () => `apexrush.record.${settings.track}.${settings.vehicle}`;
const loadRecord = () => { try { return parseFloat(localStorage.getItem(recordKey())) || null; } catch { return null; } };
const saveRecord = (t) => { try { localStorage.setItem(recordKey(), String(t)); } catch { /* ignore */ } };

// ── Renderer / scene ─────────────────────────────────────────────────────────
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas }); // edges are smoothed by the composer's multisampled target
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment();
room.position.y = 0; // three.js now lowers the room by default, which washes out the car paint
scene.environment = pmrem.fromScene(room, 0.04).texture; // reflections on car paint
scene.environmentIntensity = 0.35;
scene.fog = new THREE.Fog(0xffffff, 180, 1100);

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3000);

// Post-processing: render into a multisampled HDR target so bloom only catches
// genuinely bright things (sun, lights, flames, sparks) and edges stay smooth.
const pixelRatio = Math.min(devicePixelRatio, 2);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * pixelRatio, innerHeight * pixelRatio, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(pixelRatio);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
// Threshold sits above sunlit white paint (~1.3) so only real light sources glow.
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.45, 1.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Sky dome: vertical gradient + sun disc and glow + slowly drifting fbm clouds.
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1500, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(1, 1, 1).normalize() }, sunColor: { value: new THREE.Color(1, 1, 1) },
      time: { value: 0 }, cloudiness: { value: 0.5 },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 top, bottom, sunDir, sunColor; uniform float time, cloudiness; varying vec3 vP;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
      void main(){
        vec3 d = normalize(vP);
        float h = clamp(d.y * 2.2, 0.0, 1.0);
        vec3 col = mix(bottom, top, pow(h, 0.8));
        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 900.0) * 14.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.4 + vec2(time * 0.012, time * 0.004);
          float n = fbm(uv);
          float c = smoothstep(1.0 - cloudiness, 1.15 - cloudiness * 0.6, n) * smoothstep(0.0, 0.18, d.y);
          vec3 cloudCol = mix(bottom * 1.05, vec3(1.0), 0.6) + sunColor * pow(s, 6.0) * 0.6;
          col = mix(col, cloudCol, c * 0.8);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }),
);
scene.add(sky);

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
const sunDir = new THREE.Vector3(1, 1, 1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const input = createInput();
const audio = new RaceAudio();

// ── Race construction ────────────────────────────────────────────────────────
const AI_NAMES = ['Nova', 'Blaze', 'Kite', 'Rook', 'Vega', 'Juno', 'Orbit'];
const AI_COLORS = ['#ff4d6d', '#4cc9f0', '#ffd23f', '#06d6a0', '#f77f00', '#b388ff', '#ff7ab6', '#e9ecef', '#3a86ff', '#8338ec', '#8d99ae', '#c1121f'];

let race = null;
let state = 'menu';
let pausedFrom = null;
let camMode = 0;
const CAMS = ['Chase', 'Far chase', 'Bonnet'];
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
let camYaw = 0;
let shake = 0;          // camera shake energy, kicked by impacts, decays quickly
let boostVis = 0;       // smoothed 0..1 "boost feel" for FOV and speed lines
const impacts = [];     // collision events gathered during physics sub-steps

function disposeTree(obj) {
  obj.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

function buildRace() {
  if (race) { scene.remove(race.group); disposeTree(race.group); }
  const def = TRACKS[settings.track];
  const track = new Track(def);
  const group = new THREE.Group();
  scene.add(group);
  const ts = buildTrackScene(track, def);
  group.add(ts.group);

  // Atmosphere for this track
  sky.material.uniforms.top.value.set(def.sky[0]);
  sky.material.uniforms.bottom.value.set(def.sky[1]);
  scene.fog.color.set(def.fog);
  hemi.color.set(def.hemi[0]); hemi.groundColor.set(def.hemi[1]); hemi.intensity = def.hemi[2];
  sun.color.set(def.sun.color); sun.intensity = def.sun.intensity;
  sunDir.set(...def.sun.dir).normalize();
  sky.material.uniforms.sunDir.value.copy(sunDir);
  sky.material.uniforms.sunColor.value.set(def.sun.color);
  sky.material.uniforms.cloudiness.value = def.clouds ?? 0.5;

  // Grid: opponents in front, the player starts at the back.
  const playerSpec = vehicleById(settings.vehicle);
  // Keep AI paint visibly different from the player's (RGB distance, not just exact matches).
  const mine = new THREE.Color(playerSpec.color);
  const palette = AI_COLORS.filter((c) => {
    const o = new THREE.Color(c);
    return Math.hypot(o.r - mine.r, o.g - mine.g, o.b - mine.b) > 0.45;
  });
  const cars = [];
  for (let k = 0; k < settings.opponents; k++) {
    const spec = settings.field === 'same' ? playerSpec : VEHICLES[(VEHICLES.indexOf(playerSpec) + 1 + k) % VEHICLES.length];
    cars.push(new Car(spec, palette[k % palette.length], AI_NAMES[k], false));
  }
  const player = new Car(playerSpec, playerSpec.color, 'You', true);
  cars.push(player);
  cars.forEach((c, k) => {
    const row = Math.floor(k / 2), col = k % 2;
    const back = 6 + row * 8 + col * 3;
    c.place(track, -back, (col ? -1 : 1) * track.halfWidth * 0.42);
    c.progress = -back;
    group.add(c.root);
  });

  const skill = hud.DIFFICULTY[settings.difficulty].skill;
  const drivers = cars.map((c, k) => new AIDriver(c, track, skill * (0.97 + (k % 3) * 0.025), (k + 0.5) / cars.length));
  drivers.at(-1).skill = 0.9; // the player's autopilot after the flag

  race = {
    def, track, group, cars, player, drivers,
    effects: new Effects(group),
    props: new Props(group, track),
    wheels: new WheelSet(group, cars),
    glow: new Glow(group, cars.length * 2 + ts.lamps.length),
    lamps: ts.lamps,
    setLights: ts.setLights,
    raceTime: 0, countdown: 0, stage: 0,
    record: loadRecord(), rpm: 0, resultsT: 0,
    skidPts: [new THREE.Vector3(), new THREE.Vector3()],
  };
  ts.setLights(0);
  hud.setMinimapTrack(track);
  updateCamera(0, true);
}

function startRace() {
  save();
  buildRace();
  state = 'countdown';
  hud.showScreen(null);
  hud.hideBanner();
  audio.start();
  audio.setGrid(race.player.spec.engine, race.cars.filter((c) => !c.isPlayer).map((c) => c.spec.engine));
}

function toMenu() {
  state = 'menu';
  audio.pause();
  buildRace();
  hud.hideBanner();
  hud.showScreen('menu');
}

// ── Menu wiring ──────────────────────────────────────────────────────────────
hud.buildMenu(settings, (key, value) => {
  settings[key] = value;
  save();
  if (key !== 'laps' && key !== 'difficulty') buildRace(); // show the new car/track/grid behind the menu
}, startRace);
document.getElementById('resumeBtn').onclick = () => togglePause();
document.getElementById('restartBtn').onclick = startRace;
document.getElementById('quitBtn').onclick = toMenu;
document.getElementById('againBtn').onclick = startRace;
document.getElementById('menuBtn').onclick = toMenu;

function togglePause() {
  if (state === 'paused') {
    state = pausedFrom;
    hud.showScreen(state === 'finished' ? 'results' : null);
    audio.resume();
  } else if (state === 'race' || state === 'countdown') {
    pausedFrom = state;
    state = 'paused';
    hud.showScreen('pause');
    audio.pause();
  }
}

// ── Race logic ───────────────────────────────────────────────────────────────
function standings() {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
}

/** Two circles per car (front + rear) approximate its length for collisions. */
const circleA = [new THREE.Vector2(), new THREE.Vector2()];
const circleB = [new THREE.Vector2(), new THREE.Vector2()];
function carCircles(c, out) {
  const r = c.spec.radius * 0.85;
  const fx = Math.sin(c.heading) * r, fz = Math.cos(c.heading) * r;
  out[0].set(c.pos.x + fx, c.pos.z + fz);
  out[1].set(c.pos.x - fx, c.pos.z - fz);
  return r;
}
function collide(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (Math.abs(a.pos.x - b.pos.x) > 8 || Math.abs(a.pos.z - b.pos.z) > 8) continue;
      const ra = carCircles(a, circleA), rb = carCircles(b, circleB);
      for (const pa of circleA) for (const pb of circleB) {
        let nx = pb.x - pa.x, nz = pb.y - pa.y;
        const d = Math.hypot(nx, nz), min = ra + rb;
        if (d >= min || d < 1e-4) continue;
        nx /= d; nz /= d;
        const push = (min - d) / 2;
        a.pos.x -= nx * push; a.pos.z -= nz * push;
        b.pos.x += nx * push; b.pos.z += nz * push;
        const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rv < -2.5 && impacts.length < 16) {
          impacts.push({ x: (pa.x + pb.x) / 2, z: (pa.y + pb.y) / 2, nx: -nz, nz: nx, s: -rv, player: a.isPlayer || b.isPlayer });
        }
        if (rv < 0) {
          const imp = (-(1 + 0.3) * rv) / 2;
          a.vx -= nx * imp; a.vz -= nz * imp;
          b.vx += nx * imp; b.vz += nz * imp;
        }
      }
    }
  }
}

function checkLaps(c) {
  const R = race, N = R.track.N;
  while (!c.finished && c.progress >= (c.lapsDone + 1) * N) {
    c.lapsDone++;
    const lapTime = R.raceTime - c.lapStart;
    c.lapTimes.push(lapTime);
    c.lapStart = R.raceTime;
    if (c.lapsDone >= settings.laps) { c.finished = true; c.finishTime = R.raceTime; }
    if (!c.isPlayer) continue;

    let isRecord = false;
    if (!R.record || lapTime < R.record) { R.record = lapTime; saveRecord(lapTime); isRecord = true; }
    if (c.finished) {
      state = 'finished';
      const place = standings().indexOf(c) + 1;
      hud.banner(place === 1 ? 'You won!' : `P${place}`, 2200);
      R.resultsT = 2.0;
    } else if (c.lapsDone === settings.laps - 1) {
      hud.banner(isRecord ? 'Final lap, new record' : 'Final lap', 1800, isRecord);
    } else {
      hud.banner(`Lap ${c.lapsDone + 1}${isRecord ? ', new record' : ''}`, 1500, isRecord);
    }
  }
}

function gearbox(c) {
  const r = clamp(Math.abs(c.vf) / c.spec.maxSpeed, 0, 1);
  if (c.vf < -0.5) return { gear: 'R', rpm: 0.25 + r * 2.5 };
  if (Math.abs(c.vf) < 0.5) return { gear: 'N', rpm: c.ctl.throttle * 0.75 };
  // Within a gear, revs follow road speed; each upshift drops them less than the one before.
  const G = ENGINES[c.spec.engine].gears;
  const g = Math.min(G - 1, Math.floor(r * G));
  const rev = (r * G) / (g + 1);
  return { gear: String(g + 1), rpm: g === 0 ? Math.max(rev, 0.35 * c.ctl.throttle) : rev }; // clutch slip off the line
}

const SUB = 1 / 120;
function stepRace(dt) {
  const R = race, T = R.track;
  R.raceTime += dt;

  // Decide controls once per frame.
  const playerCtl = input.controls(dt);
  const controls = R.cars.map((c, k) => {
    if (c.isPlayer && !c.finished) return playerCtl;
    const gap = (R.player.progress - c.progress) / T.N; // >0 when AI is behind the player
    const rubber = c.isPlayer || R.player.finished ? 1 : 1 + clamp(gap * 0.5, -0.05, 0.07);
    const ctl = R.drivers[k].control(dt, rubber);
    if (c.finished) ctl.throttle *= 0.55; // cool-down lap
    return ctl;
  });

  // Slipstream: a car close behind another, roughly in line, gets a tow.
  for (const c of R.cars) {
    c.drafting = 0;
    if (c.vf < 18) continue;
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    for (const o of R.cars) {
      if (o === c) continue;
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z;
      const along = dx * fx + dz * fz;
      if (along < 3 || along > 20 || Math.abs(dx * fz - dz * fx) > 2.2) continue;
      c.drafting = Math.max(c.drafting, 1 - (along - 3) / 17);
    }
  }

  // Fixed physics sub-steps keep handling identical at 30 or 144 fps.
  const steps = Math.ceil(dt / SUB);
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    R.cars.forEach((c, k) => c.physics(h, controls[k], T));
    collide(R.cars);
    R.props.step(h, R.cars, propHit);
  }
  R.props.sync();

  for (const c of R.cars) {
    checkLaps(c);
    c.syncVisuals(dt);
    emitEffects(c, dt);
  }
  for (const im of impacts) {
    const side = Math.random() < 0.5 ? 1 : -1;
    R.effects.spark(im, Math.min(36, 6 + im.s * 3), im.nx * side, im.nz * side);
    if (im.player) shake = Math.min(1.2, shake + im.s * 0.08);
  }
  impacts.length = 0;
  R.effects.update(dt);
}

function propHit(prop, speed, car) {
  const heavy = prop.shape.drag > 0.01;
  const dist = car.isPlayer ? 0 : car.pos.distanceTo(race.player.pos);
  audio.thump(clamp(speed / 30, 0.15, 1) * RaceAudio.loudness(dist), heavy);
  if (heavy && car.isPlayer) shake = Math.min(1.2, shake + speed * 0.03);
  if (heavy) race.effects.puff(prop.pos, race.def.groundDark, 1.2);
}

// ── Lamp glow and opponents' engines ─────────────────────────────────────────
const lampPos = new THREE.Vector3();
function updateGlow() {
  const g = race.glow;
  g.begin();
  for (const c of race.cars) {
    const braking = c.tailMat.emissiveIntensity > 1;
    for (const p of c.tails) {
      lampPos.copy(p).applyMatrix4(c.body.matrixWorld);
      if (braking) g.add(lampPos, 0.85, 1, 0.1, 0.05); else g.add(lampPos, 0.4, 0.3, 0.02, 0.02);
    }
  }
  for (const { mat, pos } of race.lamps) {
    if (mat.emissiveIntensity > 0) g.add(pos, 1.7, mat.emissive.r, mat.emissive.g, mat.emissive.b);
  }
  g.end();
}

/** What the player hears of each opponent: distance, side, and closing speed for the Doppler shift. */
function hearRivals() {
  const me = race.player;
  const rx = -Math.cos(me.heading), rz = Math.sin(me.heading); // the player's right
  audio.updateRivals(race.cars.filter((c) => c !== me).map((c) => {
    const dx = c.pos.x - me.pos.x, dz = c.pos.z - me.pos.z, dist = Math.max(1, Math.hypot(dx, dz));
    return {
      rpm: gearbox(c).rpm, throttle: c.ctl.throttle, dist,
      closing: -((c.vx - me.vx) * dx + (c.vz - me.vz) * dz) / dist,
      pan: (dx * rx + dz * rz) / dist,
    };
  }));
}

function emitEffects(c, dt) {
  const fx = race.effects;
  if (c.skidding) {
    const [l, r] = c.rearWheels(race.skidPts);
    if (!c.lastSkid || c.lastSkid.distanceToSquared(l) > 0.5) {
      fx.skid(l, c.heading); fx.skid(r, c.heading);
      (c.lastSkid ??= new THREE.Vector3()).copy(l);
    }
    if (Math.random() < dt * 16) fx.puff(Math.random() < 0.5 ? l : r, 0xe8e8e8, 1.2);
  } else if (!c.onRoad && Math.abs(c.vf) > 6 && Math.random() < dt * 14) {
    fx.puff(c.rearWheels(race.skidPts)[Math.random() < 0.5 ? 0 : 1], race.def.groundDark, 1.5, 1.6);
  }
}

function updateCountdown(dt) {
  const R = race;
  R.countdown += dt;
  const stage = Math.floor(R.countdown - 0.5) + 1; // 1,2,3 = red lights, 4 = GO
  if (stage !== R.stage && stage >= 1) {
    R.stage = stage;
    if (stage <= 3) { R.setLights(stage); hud.banner(String(4 - stage), 900); }
    else { R.setLights(3, true); hud.banner('Go!', 900); state = 'race'; R.raceTime = 0; }
  }
  // Let the player rev the engine on the grid.
  const ctl = input.controls(dt);
  R.player.ctl = { throttle: ctl.throttle, brake: 0, steer: 0, handbrake: false };
}

// ── Camera ───────────────────────────────────────────────────────────────────
function updateCamera(dt, snap = false) {
  const c = race.player, s = c.spec.cam;
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  const speedK = clamp(Math.abs(c.vf) / 70, 0, 1);
  boostVis = snap ? 0 : damp(boostVis, c.boosting ? 1 : 0, c.boosting ? 6 : 2.5, dt);
  let fov = 60 + speedK * 16 + boostVis * 12;

  if (CAMS[camMode] === 'Bonnet') {
    // Sit just ahead of the windscreen, above the bonnet, and look out level:
    // only a sliver of bonnet stays at the bottom of the frame.
    const fwd = c.spec.wheelbase * 0.55;
    camera.position.set(c.pos.x + fx * fwd, c.spec.eye + 0.1, c.pos.z + fz * fwd);
    camLook.set(c.pos.x + fx * 40, c.spec.eye * 0.92, c.pos.z + fz * 40);
    camPos.copy(camera.position);
    fov += 8;
  } else {
    // Smooth the camera's *angle* around the car, not its world position: a
    // position lerp would trail further behind the faster the car goes.
    const far = CAMS[camMode] === 'Far chase';
    const back = (far ? 11 : 6.6) * s + speedK * 1.2, up = (far ? 4.8 : 2.6) * s;
    const dh = Math.atan2(Math.sin(c.heading - camYaw), Math.cos(c.heading - camYaw));
    camYaw = snap ? c.heading : camYaw + dh * (1 - Math.exp(-5 * dt));
    const bx = Math.sin(camYaw), bz = Math.cos(camYaw);
    camPos.set(c.pos.x - bx * back, up, c.pos.z - bz * back);
    camera.position.copy(camPos);
    camLook.set(c.pos.x + fx * 4, 1.1 * s, c.pos.z + fz * 4);
  }
  // Shake: smooth pseudo-noise rather than per-frame jitter, scaled by energy.
  shake = snap ? 0 : shake * Math.exp(-5 * dt);
  const k = (shake + boostVis * 0.06) * (CAMS[camMode] === 'Bonnet' ? 0.5 : 1);
  if (k > 0.002) {
    const t = timer.getElapsed();
    camera.position.x += (Math.sin(t * 47.3) + Math.sin(t * 23.1)) * 0.09 * k;
    camera.position.y += (Math.sin(t * 39.7) + Math.cos(t * 17.9)) * 0.07 * k;
    camera.position.z += Math.cos(t * 41.9) * 0.09 * k;
  }
  if (camera.view?.enabled) camera.clearViewOffset();
  camera.lookAt(camLook);
  camera.fov = snap ? fov : damp(camera.fov, fov, 4, dt);
  camera.updateProjectionMatrix();
}

function menuCamera(t) {
  const p = race.player.pos;
  const a = t * 0.12 + 0.6;
  camera.position.set(p.x + Math.cos(a) * 11, 3.2, p.z + Math.sin(a) * 11);
  camera.lookAt(p.x, 0.9, p.z);
  camera.fov = 50;
  // Centre the car in the space beside the menu panel.
  const panel = innerWidth > 900 ? hud.MENU_WIDTH : 0;
  camera.setViewOffset(innerWidth, innerHeight, -panel / 2, 0, innerWidth, innerHeight);
}

// ── Main loop ────────────────────────────────────────────────────────────────
const timer = new THREE.Timer();
timer.connect(document); // no time jump after the tab was hidden

function frame() {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1); // real-time speed down to 10 fps
  const t = timer.getElapsed();
  const R = race;

  // Global keys
  if (input.pressed('Escape', 'KeyP')) togglePause();
  if (input.pressed('KeyM')) { audio.setMuted(!audio.muted); if (state !== 'menu') hud.banner(audio.muted ? 'Sound off' : 'Sound on', 800, true); }
  if (state !== 'menu' && state !== 'paused' && input.pressed('KeyC')) {
    camMode = (camMode + 1) % CAMS.length;
    hud.cameraLabel(CAMS[camMode]);
    updateCamera(dt, true);
  }
  if (state === 'race' && input.pressed('KeyR') && !R.player.finished) {
    const p = R.player;
    p.place(R.track, p.trackIndex, clamp(p.lateral, -R.track.halfWidth + 2, R.track.halfWidth - 2));
  }

  if (state === 'menu') {
    menuCamera(t);
  } else if (state !== 'paused') {
    if (state === 'countdown') updateCountdown(dt);
    else stepRace(dt);
    updateCamera(dt);

    const p = R.player;
    const gb = gearbox(p);
    R.rpm = damp(R.rpm, Math.min(gb.rpm, 1), 12, dt);
    const ahead = R.track.tangents[p.trackIndex];
    const wrongWay = state === 'race' && Math.abs(p.vf) > 3 && (Math.sin(p.heading) * ahead.x + Math.cos(p.heading) * ahead.z) < -0.3;
    hud.updateHud(dt, { player: p, order: standings(), laps: settings.laps, raceTime: R.raceTime, record: R.record, gear: gb.gear, rpm: R.rpm, wrongWay, boostVis });
    hearRivals();
    audio.update(R.rpm, p.ctl.throttle, p.skidding ? clamp((Math.abs(p.vl) - 2) / 8 + (p.ctl.handbrake ? 0.4 : 0), 0, 1) : 0, gb.gear);

    if (state === 'finished') {
      R.resultsT -= dt;
      if (R.resultsT <= 0) {
        R.resultsT = 0.5;
        const order = standings();
        hud.showResults(order, p, settings.laps, order[0].finishTime);
        hud.showScreen('results');
      }
    }
  }

  // Keep the shadow camera centred on what we're looking at.
  const focus = R.player.pos;
  sun.position.copy(focus).addScaledVector(sunDir, 150);
  sun.target.position.copy(focus);
  sky.position.copy(camera.position);
  sky.material.uniforms.time.value = t;
  if (state === 'menu') hud.updateSpeedLines(0);

  R.wheels.update();
  updateGlow();
  composer.render();
  input.endFrame();
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

buildRace();
hud.showScreen('menu');
renderer.setAnimationLoop(frame);

// Handle for console tinkering / automated tests: apexRush.race.player.nitro = 1
window.apexRush = { get race() { return race; }, get state() { return state; }, settings, scene, camera, renderer };
