// ─────────────────────────────────────────────────────────────────────────────
// SIX LEGS — open-world exploration as an ant.
// Game states: menu → play ⇄ pause / photo / dead / travel
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HorizontalTiltShiftShader } from 'three/addons/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/addons/shaders/VerticalTiltShiftShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { World } from './sdf.js';
import { Builder } from './props.js';
import { Ant, SKINS } from './ant.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { Hazards } from './hazards.js';
import { Particles, Motes, Rain, makeBeam, makeRing } from './effects.js';
import { rng, setMaxAniso, textSprite } from './textures.js';
import { BIOMES, BIOME_IDS } from './biomes/index.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ── Save data ─────────────────────────────────────────────────────────────
const SAVE_KEY = 'sixlegs.v1';
const blankSave = () => ({
  disc: { house: [], tree: [], street: [] }, crumbs: { house: [], tree: [], street: [] }, totals: {},
  visited: [], unlocked: ['midnight'], facts: [], skin: 'midnight', biome: 'house',
  opts: { chill: false, tilt: true, hq: true }, stats: { deaths: 0, dist: 0, time: 0 },
});
let save = blankSave();
try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) save = { ...blankSave(), ...s, opts: { ...blankSave().opts, ...s.opts }, stats: { ...blankSave().stats, ...s.stats } }; } catch { /* fresh save */ }
let saveDirty = false;
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } saveDirty = false; };
setInterval(() => { if (saveDirty) persist(); }, 3000);

// ── Renderer + post ───────────────────────────────────────────────────────
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.06, 5000);
let scene = new THREE.Scene();

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.5, 0.85);
const tiltH = new ShaderPass(HorizontalTiltShiftShader);
const tiltV = new ShaderPass(VerticalTiltShiftShader);
composer.addPass(renderPass);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(tiltH);
composer.addPass(tiltV);

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

function applyQuality() {
  const pr = save.opts.hq ? Math.min(devicePixelRatio, 2) : Math.min(devicePixelRatio, 1);
  renderer.setPixelRatio(pr);
  composer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  tiltH.enabled = tiltV.enabled = save.opts.tilt || state === 'photo';
  const blur = 2.4;
  tiltH.uniforms.h.value = blur / innerWidth;
  tiltV.uniforms.v.value = blur / innerHeight;
  tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.48;
  if (cur?.B.sun) {
    const s = save.opts.hq ? 2048 : 1024;
    const sh = cur.B.sun.shadow;
    if (sh.mapSize.x !== s) { sh.mapSize.set(s, s); sh.map?.dispose(); sh.map = null; }
  }
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  applyQuality();
});

// ── Core systems ──────────────────────────────────────────────────────────
const world = new World();
const input = createInput(canvas);
const sfx = createAudio();
const hud = createHud();
let ant = new Ant(scene, world, save.skin);
let fx = null, motes = null, rain = null, hazards = null;

let state = 'menu';
let cur = null;          // { id, B, crumbs[], beacons[], gates[] }
let t = 0;
let checkpoint = null;
let gateT = 0, gateArmed = false;
let sniffCD = 0, sniffRing = null, sniffT = -1;
let deadT = 0;
let shake = 0;
let selectedBiome = BIOME_IDS.includes(save.biome) ? save.biome : 'house';

// camera rig
const camF = new THREE.Vector3(0, 0, -1);
const camUp = new THREE.Vector3(0, 1, 0);
let camPitch = 0.36, camDist = 5.5;
let heading = 0, compassTick = 0;

hud.shake = (k) => { shake = Math.max(shake, k); };
hud.dust = (p, R) => fx?.burst(p.clone().add(new THREE.Vector3(0, 2, 0)), 40, { color: '#d8c8b0', speed: R * 1.4, life: 1.2, size: 2.4, gravity: -2, spread: 1 });

// ── Biome loading ─────────────────────────────────────────────────────────
function disposeScene(s) {
  s.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const k of ['map', 'emissiveMap']) m[k]?.dispose?.();
        m.dispose();
      }
    }
  });
}

const tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3();

function loadBiome(id, from = null) {
  if (cur) {
    hazards?.dispose();
    scene.remove(ant.parts.root);
    disposeScene(scene);
  }
  hud.clearMessages();
  scene = new THREE.Scene();
  renderPass.scene = scene;
  world.clear();
  world.plane(0);
  fx = new Particles(scene);
  const b = new Builder(scene, world);
  const B = BIOMES[id].build({ scene, world, b, fx });
  cur = { id, B, crumbs: [], beacons: [], gates: [] };

  scene.environment = envTex;
  scene.environmentIntensity = B.envIntensity ?? 0.4;
  renderer.toneMappingExposure = B.exposure ?? 1;
  bloom.strength = B.bloom.strength; bloom.radius = B.bloom.radius; bloom.threshold = B.bloom.threshold;

  // Sun casts shadows in a box that follows the ant
  const sun = B.sun;
  sun.castShadow = true;
  const S = 90;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 700 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.25;
  sun.shadow.mapSize.set(save.opts.hq ? 2048 : 1024, save.opts.hq ? 2048 : 1024);

  motes = B.motes ? new Motes(scene, B.motes) : null;
  rain = B.rain ? new Rain(scene) : null;

  // Collectibles: dropped from above so they land on whatever is highest
  const R = rng(id.length * 1000 + 7);
  const crumbGeo = new THREE.OctahedronGeometry(0.42, 0);
  const crumbMat = new THREE.MeshStandardMaterial({ color: B.crumbColor, emissive: B.crumbColor, emissiveIntensity: 0.9, roughness: 0.3 });
  const got = new Set(save.crumbs[id]);
  const placeCrumb = (p, n) => {
    const i = cur.crumbs.length;
    const m = new THREE.Mesh(crumbGeo, crumbMat);
    m.position.copy(p).addScaledVector(n, 0.75);
    m.visible = !got.has(i);
    scene.add(m);
    cur.crumbs.push({ m, base: m.position.clone(), n: n.clone(), got: got.has(i), ph: R() * 6 });
  };
  const down = new THREE.Vector3(0, -1, 0);
  const bd = B.bounds;
  let tries = 0;
  while (cur.crumbs.length < B.crumbs.count && tries++ < B.crumbs.count * 4) {
    const o = new THREE.Vector3(bd.minX + 8 + R() * (bd.maxX - bd.minX - 16), B.crumbs.top, bd.minZ + 8 + R() * (bd.maxZ - bd.minZ - 16));
    const hit = world.raycast(o, down, B.crumbs.top + 10, (p) => !p.noCover || p.type === 'plane');
    if (hit < 0.5) continue; // missed, or started inside something
    const p = o.addScaledVector(down, hit);
    world.gather(p.x, p.y, p.z, 4);
    world.normal(p.x, p.y, p.z, tmpN);
    if (world.hit?.tag === 'hot') continue;
    placeCrumb(p, tmpN);
  }
  for (const e of B.crumbs.extra || []) {
    const p = e.clone();
    world.gather(p.x, p.y, p.z, 10);
    for (let k = 0; k < 4; k++) { const d = world.dist(p.x, p.y, p.z); world.normal(p.x, p.y, p.z, tmpN); p.addScaledVector(tmpN, -d); }
    placeCrumb(p, tmpN);
  }

  // Beacons over undiscovered spots
  const found = new Set(save.disc[id]);
  for (const d of B.discoveries) {
    d.found = found.has(d.id);
    d.revealed = 0;
    d.cur = d.p.clone();
    if (d.found) continue;
    const beam = makeBeam(B.accent, 34, 1.3);
    if (d.up) beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.up);
    beam.position.copy(d.p);
    scene.add(beam);
    d.beam = beam;
    cur.beacons.push(beam);
  }

  // Gateways
  for (const g of B.gateways) {
    const ring = makeRing('#2ee6ff', 0.86, 1); ring.scale.setScalar(g.r); ring.position.copy(g.p).y += 0.2; scene.add(ring);
    const beam = makeBeam('#2ee6ff', 70, g.r * 0.9); beam.position.copy(g.p); scene.add(beam);
    const label = textSprite('→ ' + g.label, 5, { color: '#120d1f', bg: '#2ee6ff', font: 'bold 64px Bungee, Arial Black, sans-serif' });
    label.position.copy(g.p).y += 14; scene.add(label);
    cur.gates.push({ ...g, ring, beam, sprite: label });
  }

  hazards = new Hazards(scene, B.hazard, sfx, hud);

  // Place the ant
  ant.attach(scene);
  const sp = (from && B.spawns[from]) || B.spawns.default;
  const p = sp.p.clone();
  world.gather(p.x, p.y, p.z, 10);
  ant.place(p, new THREE.Vector3(0, 1, 0), sp.f.clone().normalize());
  checkpoint = { p: p.clone(), n: new THREE.Vector3(0, 1, 0), f: sp.f.clone().normalize() };
  camF.copy(ant.f); camUp.set(0, 1, 0); camPitch = 0.36;
  camera.position.copy(ant.pos).addScaledVector(camF, -camDist).add(new THREE.Vector3(0, 2, 0));
  gateT = 0; gateArmed = false;

  save.totals[id] = { d: B.discoveries.length, c: cur.crumbs.length };
  if (!save.visited.includes(id)) save.visited.push(id);
  save.biome = id; selectedBiome = id;
  persist();
  checkUnlocks();

  hud.setBiome(B.name, B.accent);
  refreshStats();
  sfx.ambience(id);
  applyQuality();
}

// ── Helpers ───────────────────────────────────────────────────────────────
function refreshStats() {
  if (!cur) return;
  const B = cur.B;
  hud.setStats(B.discoveries.filter((d) => d.found).length, B.discoveries.length, cur.crumbs.filter((c) => c.got).length, cur.crumbs.length, B.crumbLabel);
}
const totalFinds = () => BIOME_IDS.reduce((s, k) => s + save.disc[k].length, 0);
const totalCrumbs = () => BIOME_IDS.reduce((s, k) => s + save.crumbs[k].length, 0);
function skinUnlocked(id) {
  const u = SKINS[id].unlock;
  if (!u) return true;
  if (u.finds && totalFinds() < u.finds) return false;
  if (u.crumbs && totalCrumbs() < u.crumbs) return false;
  if (u.worlds && save.visited.length < u.worlds) return false;
  return true;
}
function checkUnlocks() {
  for (const id of Object.keys(SKINS)) {
    if (!save.unlocked.includes(id) && skinUnlocked(id)) {
      save.unlocked.push(id);
      hud.toast(`🔓 NEW SKIN UNLOCKED: ${SKINS[id].name.toUpperCase()} — equip it from the main menu`, 5);
      sfx.unlockSkin();
      saveDirty = true;
    }
  }
}
function fact(key, msg) {
  if (save.facts.includes(key)) return;
  save.facts.push(key); saveDirty = true;
  hud.toast(msg, 5.5);
}

function die(reason) {
  if (state !== 'play') return;
  state = 'dead'; deadT = 0;
  sfx.squish();
  shake = Math.max(shake, 0.8);
  save.stats.deaths++; saveDirty = true;
  const quips = ['respawning at your last discovery…', 'the colony will remember you. briefly.', 'skill issue (respawning…)', 'bro got folded 💀', 'it\'s fine. you have like 300,000 siblings.'];
  $('dead-word').textContent = reason;
  $('dead-sub').textContent = quips[(Math.random() * quips.length) | 0];
  $('dead').classList.remove('hidden');
  hud.warn(null);
  fx.burst(ant.pos, 30, { color: '#c6ff3d', speed: 6, life: 0.8, size: 0.6, gravity: -6 });
}
function respawn() {
  $('dead').classList.add('hidden');
  ant.place(checkpoint.p.clone().addScaledVector(checkpoint.n, 0.4), checkpoint.n, checkpoint.f);
  camF.copy(ant.f).addScaledVector(ant.n, -ant.f.dot(ant.n)).normalize();
  camUp.copy(ant.n);
  state = 'play';
  if (!save.opts.chill) fact('cover', '💡 Tip: hide UNDER stuff. Nothing can stomp or peck you if there\'s a roof over your head.');
}

function travel(to) {
  if (state === 'travel') return;
  const from = cur?.id;
  state = 'travel';
  sfx.whoosh();
  $('fade').classList.add('on');
  setTimeout(() => {
    loadBiome(to, from);
    state = 'play';
    $('fade').classList.remove('on');
  }, 420);
}

function snap() {
  sfx.shutter();
  composer.render();
  const url = renderer.domElement.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url; a.download = `six-legs-${cur.id}-${Date.now()}.png`;
  a.click();
  const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 60);
}

// ── Update ────────────────────────────────────────────────────────────────
const _move = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion();
const _dir = new THREE.Vector3(), _tgt = new THREE.Vector3(), _des = new THREE.Vector3(), _f = new THREE.Vector3();
const UPY = new THREE.Vector3(0, 1, 0);

function update(dt) {
  const B = cur.B;
  t += dt;
  B.update(dt, t, fx);

  // Look / zoom
  const look = input.look();
  const z = input.zoom();
  camDist = THREE.MathUtils.clamp(camDist * (1 + z * 0.12), 1.8, state === 'photo' ? 60 : 18);
  _q.setFromAxisAngle(ant.n, -look.dx * 0.0032);
  camF.applyQuaternion(_q);
  camPitch = THREE.MathUtils.clamp(camPitch + look.dy * 0.0026, -0.35, 1.35);

  if (state === 'play') {
    const ax = input.axis();
    _r.crossVectors(camF, ant.n).normalize();
    _move.copy(camF).multiplyScalar(ax.y).addScaledVector(_r, ax.x);
    // zone tags (sticky web/soda, water)
    ant.zoneTag = null;
    let zoneLabel = '';
    for (const zn of B.zones) {
      if (Math.hypot(ant.pos.x - zn.p.x, ant.pos.z - zn.p.z) < zn.r && Math.abs(ant.pos.y - zn.p.y) < 6) { ant.zoneTag = zn.tag; zoneLabel = zn.label; }
    }
    const sprint = input.sprint();
    ant.update(dt, { move: _move, sprint, jump: input.pressed('Space') }, B.bounds);
    if (ant.justJumped) { sfx.jump(); ant.justJumped = false; }
    if (ant.landed) {
      ant.landed = false;
      if (ant.lastFall > 3) sfx.land();
      if (ant.lastFall > 40) fact('fall', '🪂 No fall damage! Ants are so light their terminal velocity is tiny. Physics says you\'re fine.');
    }
    if (sprint && ant.speed01 > 0.5) fact('sprint', '⚡ Sprinting at ~12 body-lengths a second. Human-scale that\'s like 75 km/h.');
    if (ant.grounded && Math.abs(ant.n.y) < 0.35) fact('wall', '🧗 You\'re on a WALL. Real ants grip with tiny hooked claws + sticky foot pads. Built different.');
    if (ant.grounded && ant.n.y < -0.75) fact('ceiling', '🙃 Upside down! Ant feet leak a tiny bit of glue. Gravity can\'t keep up.');
    if (ant.hitBounds) fact('bounds', '🚧 That\'s the edge of this world. Find a glowing gateway to go somewhere new.');
    if (ant.surfaceTag === 'hot') die('BOILED');
    if (ant.pos.y < -40) { ant.place(checkpoint.p.clone(), checkpoint.n, checkpoint.f); }

    // carry the camera frame with the ant's frame
    camF.applyQuaternion(ant.frameRot);
    save.stats.dist += (ant.curSpeed || 0) * dt;

    // surface label
    const tag = ant.zoneTag || ant.surfaceTag;
    const tagTxt = tag === 'sticky' ? ` · ${zoneLabel || 'STUCK'} 🫠` : tag === 'water' ? ` · ${zoneLabel || 'SPLASHING'} 💦` : tag === 'grip' ? ' · GRIP TAPE ⚡' : '';
    const pose = !ant.grounded ? ' · AIRBORNE' : ant.n.y < -0.6 ? ' · UPSIDE DOWN' : Math.abs(ant.n.y) < 0.5 ? ' · CLIMBING' : '';
    hud.surface(`ALT ${Math.max(0, Math.round(ant.pos.y * 0.5))} cm${pose}${tagTxt}`);

    // Collectibles
    for (let i = 0; i < cur.crumbs.length; i++) {
      const c = cur.crumbs[i];
      if (c.got) continue;
      if (c.m.position.distanceToSquared(ant.pos) < 1.9) {
        c.got = true; c.m.visible = false;
        save.crumbs[cur.id].push(i); saveDirty = true;
        sfx.collect();
        fx.burst(c.m.position, 14, { color: B.crumbColor, speed: 3, life: 0.6, size: 0.35, gravity: 2 });
        refreshStats(); checkUnlocks();
        const n = cur.crumbs.filter((x) => x.got).length;
        if (n === cur.crumbs.length) hud.toast(`✨ Every last ${B.crumbLabel} in ${B.name} collected. Absolute legend.`, 5);
      }
    }

    // Discoveries
    for (const d of B.discoveries) {
      if (d.getPos) d.getPos(d.cur); else d.cur.copy(d.p);
      if (d.beam && d.getPos) d.beam.position.copy(d.cur);
      if (d.found) continue;
      if (d.cur.distanceTo(ant.pos) < d.r) {
        d.found = true;
        save.disc[cur.id].push(d.id); saveDirty = true;
        if (d.beam) { scene.remove(d.beam); d.beam = null; }
        const n = B.discoveries.filter((x) => x.found).length;
        hud.card('NEW DISCOVERY', d.emoji, d.title, d.text, `${n}/${B.discoveries.length}`);
        sfx.discover();
        fx.burst(ant.pos, 40, { color: B.accent, speed: 7, life: 1.1, size: 0.5, gravity: -3, up: ant.n });
        checkpoint = { p: ant.pos.clone(), n: ant.n.clone(), f: ant.f.clone() };
        refreshStats(); checkUnlocks();
        if (n === B.discoveries.length) setTimeout(() => hud.toast(`🏆 100% ${B.name}! You found everything here. Try another world →`, 6), 1200);
      }
    }

    // Gateways
    let inGate = null;
    for (const g of cur.gates) if (g.p.distanceTo(ant.pos) < g.r) inGate = g;
    if (!inGate) gateArmed = true;
    if (inGate && gateArmed) {
      if (gateT === 0) sfx.gate();
      gateT += dt;
      hud.gate(Math.min(1, gateT / 1.3), `SQUEEZING THROUGH → ${inGate.label}`);
      if (gateT >= 1.3) { hud.gate(null); gateT = 0; travel(inGate.to); return; }
    } else if (gateT > 0) { gateT = 0; hud.gate(null); }

    // Sniff
    sniffCD -= dt;
    if (input.pressed('KeyQ') && sniffCD <= 0) {
      sniffCD = 4;
      ant.sniffGlow = 1;
      sfx.sniff();
      if (!sniffRing) { sniffRing = makeRing(B.accent, 0.9, 1); }
      sniffRing.material.color.set(B.accent);
      scene.add(sniffRing);
      sniffRing.position.copy(ant.pos);
      sniffRing.quaternion.setFromUnitVectors(UPY, ant.n);
      sniffT = 0;
      const left = B.discoveries.filter((d) => !d.found).sort((a, b) => a.cur.distanceTo(ant.pos) - b.cur.distanceTo(ant.pos));
      if (!left.length) hud.toast('👃 Nothing left to sniff out here. 100%! Try another world.', 4);
      else {
        for (const d of left.slice(0, 3)) d.revealed = t + 25;
        fact('sniff', '👃 Sniffed out the nearest secrets. Check the compass up top: the number is real-world distance.');
      }
    }

    // Hazards
    camera.getWorldDirection(_dir);
    const reason = hazards.update(dt, ant, world, !save.opts.chill, _dir);
    if (reason) die(reason);
  } else if (state === 'dead') {
    deadT += dt;
    ant.squash = Math.min(1, deadT * 8);
    ant.syncMesh(dt);
    hazards.update(dt, ant, world, false);
    if (deadT > 1.9) respawn();
  } else if (state === 'photo') {
    ant.syncMesh(dt);
    if (input.pressed('Space')) snap();
  }

  // keep camF tangent
  camF.addScaledVector(ant.n, -camF.dot(ant.n));
  if (camF.lengthSq() < 0.01) camF.copy(ant.f);
  camF.normalize();

  // Sniff ring anim
  if (sniffT >= 0) {
    sniffT += dt;
    const k = sniffT / 1.3;
    sniffRing.scale.setScalar(1 + k * 90);
    sniffRing.material.opacity = 0.9 * (1 - k);
    if (k >= 1) { scene.remove(sniffRing); sniffT = -1; }
  }

  // Animate crumbs, beacons, gates
  for (const c of cur.crumbs) {
    if (c.got) continue;
    c.m.rotation.y += dt * 2;
    c.m.position.copy(c.base).addScaledVector(c.n, Math.sin(t * 2.5 + c.ph) * 0.18);
  }
  for (const d of B.discoveries) if (d.beam) { d.beam.material.uniforms.time.value = t; d.beam.material.uniforms.boost.value = d.revealed > t ? 2.2 : 1; }
  for (const g of cur.gates) {
    g.ring.rotation.y += dt;
    g.ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.25;
    g.beam.material.uniforms.time.value = t;
    if (Math.random() < dt * 8) fx.burst(g.p.clone().add(new THREE.Vector3((Math.random() - 0.5) * g.r * 1.6, 0.5, (Math.random() - 0.5) * g.r * 1.6)), 1, { color: '#2ee6ff', speed: 1, life: 1.6, size: 0.7, gravity: 3, spread: 0.3 });
  }

  fx.update(dt);
  motes?.update(dt, t, camera.position);
  rain?.update(dt, camera.position);
  hud.update(dt);
  updateCamera(dt);

  // shadow box follows the ant
  const sun = B.sun;
  sun.target.position.copy(ant.pos);
  sun.position.copy(ant.pos).addScaledVector(B.sunDir, 300);

  if ((compassTick = (compassTick + 1) % 3) === 0) updateCompass();
  save.stats.time += dt;
}

function updateCamera(dt) {
  camUp.lerp(ant.n, 1 - Math.exp(-dt * (state === 'photo' ? 3 : 7))).normalize();
  _f.copy(camF).addScaledVector(camUp, -camF.dot(camUp));
  if (_f.lengthSq() < 1e-4) _f.copy(ant.f);
  _f.normalize();
  _tgt.copy(ant.pos).addScaledVector(camUp, 0.75);
  _dir.copy(_f).multiplyScalar(-Math.cos(camPitch)).addScaledVector(camUp, Math.sin(camPitch)).normalize();
  // pull the camera in if something is between it and the ant
  let dist = camDist;
  const hit = world.raycast(_tgt, _dir, camDist + 0.5);
  if (hit >= 0) dist = Math.max(0.7, hit - 0.45);
  _des.copy(_tgt).addScaledVector(_dir, dist);
  camera.position.lerp(_des, 1 - Math.exp(-dt * 16));
  if (hit >= 0 && camera.position.distanceTo(_tgt) > dist + 0.05) camera.position.copy(_des);
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake * 1.2;
    camera.position.y += (Math.random() - 0.5) * shake * 1.2;
    shake = Math.max(0, shake - dt * 2.2);
  }
  camera.up.copy(camUp);
  camera.lookAt(_tgt.x + _f.x * 1.4, _tgt.y + _f.y * 1.4, _tgt.z + _f.z * 1.4);
}

function updateCompass() {
  camera.getWorldDirection(_dir);
  if (Math.hypot(_dir.x, _dir.z) > 0.15) heading = Math.atan2(_dir.x, -_dir.z);
  const markers = [];
  const bearing = (p) => Math.atan2(p.x - ant.pos.x, -(p.z - ant.pos.z));
  for (const g of cur.gates) markers.push({ bearing: bearing(g.p), cls: 'poi gate', html: `⬢<small>${g.label}</small>` });
  for (const d of cur.B.discoveries) {
    const dist = d.cur.distanceTo(ant.pos);
    if (d.found) markers.push({ bearing: bearing(d.cur), cls: 'poi done', html: '✓' });
    else if (d.revealed > t || dist < 110) markers.push({ bearing: bearing(d.cur), cls: 'poi', html: `?<small>${Math.round(dist * 0.5)}cm</small>` });
  }
  hud.compass(heading, markers);
}

// ── Loop ──────────────────────────────────────────────────────────────────
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  input.beginFrame();

  if (input.pressed('KeyM')) { const m = sfx.toggleMute(); hud.toast(m ? '🔇 muted' : '🔊 sound on', 1.5); }
  if (state === 'play' && input.pressed('Escape')) pause();
  else if (state === 'pause' && input.pressed('Escape')) resume();
  if ((state === 'play' || state === 'photo') && input.pressed('KeyP')) togglePhoto();

  if (cur && (state === 'play' || state === 'dead' || state === 'photo')) update(dt);
  else if (cur && state === 'menu') { // idle orbit behind the menu
    t += dt;
    cur.B.update(dt, t, fx); fx.update(dt); motes?.update(dt, t, camera.position); rain?.update(dt, camera.position);
    _q.setFromAxisAngle(ant.n, dt * 0.15); camF.applyQuaternion(_q);
    ant.update(dt, { move: _move.set(0, 0, 0), sprint: false, jump: false }, cur.B.bounds);
    camF.applyQuaternion(ant.frameRot);
    updateCamera(dt);
  }
  if (cur) composer.render();
  input.endFrame();
  if (saveDirty && state !== 'play') persist();
}

// ── Menus ─────────────────────────────────────────────────────────────────
function progressHTML(id) {
  const T = save.totals[id];
  const d = save.disc[id].length, c = save.crumbs[id].length;
  const label = id === 'tree' ? 'honeydew' : id === 'street' ? 'sugar' : 'crumbs';
  return `<div class="prog"><span>✦ ${d}/${T ? T.d : BIOMES[id].finds} finds</span><span>◆ ${c}${T ? '/' + T.c : ''} ${label}</span>${save.visited.includes(id) ? '' : '<span>unexplored</span>'}</div>`;
}
function buildBiomeCards(container, onPick, highlight) {
  container.innerHTML = '';
  for (const id of BIOME_IDS) {
    const bi = BIOMES[id];
    const el = document.createElement('button');
    el.className = `card b-${id}` + (id === highlight ? ' sel' : '');
    el.innerHTML = `<div class="emoji">${bi.emoji}</div><div class="name">${bi.title}</div><div class="desc">${bi.desc}</div>${progressHTML(id)}` + (cur && cur.id === id && state === 'pause' ? '<div class="here">YOU ARE HERE</div>' : '');
    el.onclick = () => onPick(id, el);
    container.appendChild(el);
  }
}
function buildMenu() {
  buildBiomeCards($('biomes'), (id) => { selectedBiome = id; buildMenu(); }, selectedBiome);
  const skins = $('skins');
  skins.innerHTML = '';
  for (const [id, s] of Object.entries(SKINS)) {
    const ok = skinUnlocked(id);
    const el = document.createElement('button');
    el.className = 'skin' + (save.skin === id ? ' sel' : '') + (ok ? '' : ' locked');
    el.innerHTML = `<i style="background:${s.swatch}"></i>${s.name}${ok ? '' : ` <small>🔒 ${s.unlock.text}</small>`}`;
    el.onclick = () => {
      if (!ok) { el.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 200); return; }
      save.skin = id; persist();
      const keep = { p: ant.pos.clone(), n: ant.n.clone(), f: ant.f.clone() };
      ant.setSkin(id); ant.place(keep.p, keep.n, keep.f); ant.grounded = true;
      buildMenu();
    };
    skins.appendChild(el);
  }
  $('opt-chill').checked = save.opts.chill;
  $('opt-tilt').checked = save.opts.tilt;
  $('opt-hq').checked = save.opts.hq;
}
for (const k of ['chill', 'tilt', 'hq']) {
  $('opt-' + k).addEventListener('change', (e) => { save.opts[k] = e.target.checked; persist(); applyQuality(); });
}

function start() {
  sfx.unlock();
  $('menu').classList.add('hidden');
  hud.show(true);
  if (input.isTouch) $('touch').classList.remove('hidden');
  const go = () => { state = 'play'; if (input.wantLock) canvas.requestPointerLock?.(); };
  if (!cur || cur.id !== selectedBiome) { state = 'travel'; $('fade').classList.add('on'); setTimeout(() => { loadBiome(selectedBiome); $('fade').classList.remove('on'); go(); }, 380); }
  else { sfx.ambience(cur.id); go(); }
  if (!save.facts.includes('intro')) {
    save.facts.push('intro');
    setTimeout(() => hud.toast('🐜 Walk straight into anything to climb it. Follow the light beams to find secrets.', 6), 1200);
  }
}
$('start').onclick = start;

function pause() {
  if (state !== 'play') return;
  state = 'pause';
  input.unlock();
  persist();
  buildBiomeCards($('map'), (id) => { if (id === cur.id) resume(); else { resume(); travel(id); } }, cur.id);
  const S = save.stats;
  const m = S.dist * 0.005;
  $('pause-stats').innerHTML = `
    <div><b>${m.toFixed(1)} m</b>walked (≈ ${(m * 260 / 1000).toFixed(1)} km at human scale)</div>
    <div><b>${totalFinds()}</b>discoveries</div>
    <div><b>${totalCrumbs()}</b>goodies collected</div>
    <div><b>${S.deaths}</b>times squished</div>
    <div><b>${Math.floor(S.time / 60)}m ${Math.floor(S.time % 60)}s</b>explored</div>`;
  $('pause').classList.remove('hidden');
}
function resume() {
  $('pause').classList.add('hidden');
  state = 'play';
  if (input.wantLock) canvas.requestPointerLock?.();
}
$('resume').onclick = resume;
$('to-menu').onclick = () => {
  $('pause').classList.add('hidden');
  hud.show(false); hud.clearMessages();
  $('touch').classList.add('hidden');
  state = 'menu';
  buildMenu();
  $('menu').classList.remove('hidden');
};
input.onUnlock = () => { if (state === 'play') pause(); };

function togglePhoto() {
  if (state === 'play') {
    state = 'photo';
    hud.show(false); $('photo').classList.remove('hidden');
    hud.warn(null);
  } else {
    state = 'play';
    hud.show(true); $('photo').classList.add('hidden');
  }
  applyQuality();
}

// ── Boot ──────────────────────────────────────────────────────────────────
// canvas textures use the Bungee web font, so give it a moment to arrive
await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
const auto = params.get('play');
loadBiome(BIOMES[auto] ? auto : selectedBiome);
buildMenu();
$('loading').classList.add('hidden');
if (BIOMES[auto]) {
  $('menu').classList.add('hidden'); hud.show(true); state = 'play';
  if (params.has('chill')) save.opts.chill = true;
}
// a couple of synchronous frames so a first image exists immediately
for (let i = 0; i < 3; i++) { input.beginFrame(); if (state === 'play') update(1 / 60); else updateCamera(1 / 60); composer.render(); input.endFrame(); }
requestAnimationFrame(frame);

// Handle for console tinkering / automated tests:  sixlegs.ant.pos, sixlegs.travel('tree') …
window.sixlegs = {
  get state() { return state; }, get cur() { return cur; }, get ant() { return ant; }, world, camera, renderer, travel, save: () => save,
  input, camF, get hazards() { return hazards; }, update: (dt) => update(dt), render: () => composer.render(),
};
