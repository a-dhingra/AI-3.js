// ─────────────────────────────────────────────────────────────────────────────
// SIX LEGS — open-world exploration as an ant.
// Game states: menu → play ⇄ pause / photo / dead / travel
// While playing, the player is 'free', 'wrapped' (spider) or 'grabbed' (bird).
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
import { SpiderAI } from './spider.js';
import { RivalColony, HomeColony, LEVELS, levelFor, population } from './colonies.js';
import { Powers, POWERS } from './powers.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ── Save data ─────────────────────────────────────────────────────────────
// crumbs[biome] = indices of collectibles DELIVERED to your colony (v1 saves:
// collected), colonyFood = total delivered, raided = colonies that surrendered.
const SAVE_KEY = 'sixlegs.v1';
const perBiome = () => Object.fromEntries(BIOME_IDS.map((k) => [k, []]));
const blankSave = () => ({
  v: 2, disc: perBiome(), crumbs: perBiome(), totals: {},
  visited: [], unlocked: ['midnight'], facts: [], skin: 'midnight', biome: 'house',
  opts: { chill: false, tilt: true, hq: true }, stats: { deaths: 0, dist: 0, time: 0 },
  colonyFood: 0, raided: [], raidKO: {},
});
// Older saves keep every skin, find and collectible; new fields get defaults.
function migrate(s) {
  const b = blankSave();
  if (!s || typeof s !== 'object') return b;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const out = { ...b, ...s, v: 2 };
  out.opts = { ...b.opts, ...obj(s.opts) };
  out.stats = { ...b.stats, ...obj(s.stats) };
  for (const k of ['disc', 'crumbs']) {
    out[k] = perBiome();
    for (const [id, v] of Object.entries(obj(s[k]))) out[k][id] = arr(v);
  }
  out.totals = obj(s.totals);
  out.visited = arr(s.visited); out.facts = arr(s.facts);
  out.unlocked = arr(s.unlocked).length ? arr(s.unlocked) : ['midnight'];
  out.colonyFood = Math.max(0, Math.floor(Number(s.colonyFood) || 0));
  out.raided = arr(s.raided);
  out.raidKO = obj(s.raidKO);
  if (!SKINS[out.skin]) out.skin = 'midnight';
  if (!BIOMES[out.biome]) out.biome = 'house';
  return out;
}
let save = blankSave();
let freshSave = true;
try { const raw = localStorage.getItem(SAVE_KEY); if (raw) { save = migrate(JSON.parse(raw)); freshSave = false; } } catch { /* fresh save */ }
// First run on a phone or a low-end machine: start in the light preset (toggle in the menu).
if (freshSave && (matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4)) {
  save.opts.hq = false; save.opts.tilt = false;
}
let saveDirty = false;
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } saveDirty = false; };
setInterval(() => { if (saveDirty) persist(); }, 3000);

// ── Renderer + post ───────────────────────────────────────────────────────
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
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
let spider = null, rival = null, home = null;

let state = 'menu';
let cur = null;          // { id, B, crumbs[], beacons[], gates[] }
let t = 0;
let checkpoint = null;
let gateT = 0, gateArmed = false;
let sniffCD = 0, sniffRing = null, sniffT = -1;
let deadT = 0;
let shake = 0;
let selectedBiome = BIOME_IDS.includes(save.biome) ? save.biome : 'house';

// The player: hearts, power timers, what's on your back, spider/bird state
const player = {
  hearts: 3, maxHearts: 3, invulnT: 0, armorT: 0, ghostT: 0, regenT: 0,
  mode: 'free',   // 'free' | 'wrapped' | 'grabbed'
  safe: false,    // standing at your colony: nothing can attack
  carry: [],      // [{ biome, idx }] food riding on your back
};
let struggle = null;  // { kind, t, limit, meter, gain, title }
let grab = null;      // bird carry path
let cocoon = null;
let wrapPull = 0, fullToastT = 0;
let hitstop = 0;         // brief freeze on big hits
let calmT = 0;           // seconds since anything was attacking you (tips wait for calm)
const pendingTips = [];
let goalT = 0;
let lock = null, lockMark = null; // lock-on: { ref } of a target, + its reticle
let trailT = 0;

// camera rig
const camF = new THREE.Vector3(0, 0, -1);
const camUp = new THREE.Vector3(0, 1, 0);
let camPitch = 0.36, camDist = 5.5;
let heading = 0, compassTick = 0;

hud.shake = (k) => { shake = Math.max(shake, k); };
hud.dust = (p, R) => fx?.burst(p.clone().add(new THREE.Vector3(0, 2, 0)), 40, { color: '#d8c8b0', speed: R * 1.4, life: 1.2, size: 2.4, gravity: -2, spread: 1 });
if (input.isTouch) document.body.classList.add('touch');

// Shared game context for the spider, colonies and powers (live getters, so
// they always see the current scene / world after a biome switch).
const G = {
  get scene() { return scene; }, world, get fx() { return fx; }, sfx, hud, camera,
  get ant() { return ant; }, get t() { return t; }, get cur() { return cur; }, get save() { return save; },
  get state() { return state; }, player, get bounds() { return cur.B.bounds; },
  get hazards() { return hazards; }, get spider() { return spider; },
  // can anything attack you right now?
  canBeAttacked: () => state === 'play' && player.mode === 'free' && player.ghostT <= 0 && !player.safe && !save.opts.chill,
  targets: () => targets(), hurt: (...a) => hurt(...a), fact: (k, m, u) => fact(k, m, u),
  hitStop: (s) => { hitstop = Math.max(hitstop, s); },
  get lowQ() { return !save.opts.hq; },
  carryCap: () => colonyLevel().carry,
  deliver: (via, at) => deliver(via, at),
  lockTarget: () => lockTarget(),
  startWrap: (sp) => startWrap(sp), endWrap: (ok) => endWrap(ok), escapeGrab: (how) => endGrab(true, how),
  addFood: (n) => addFood(n), markDirty: () => { saveDirty = true; },
};
const powers = new Powers(G);
const MASH = input.isTouch ? 'TAP MASH' : 'MASH SPACE';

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
    powers.clear();
    scene.remove(ant.parts.root);
    disposeScene(scene);
  }
  spider = rival = home = null; cocoon = null; lock = null; lockMark = null;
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
  bloom.strength = B.bloom.strength * 0.5; // r188's bloom spreads about twice as wide; halved to keep the haze down
  bloom.radius = B.bloom.radius; bloom.threshold = B.bloom.threshold;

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
  const carried = new Set(player.carry.filter((c) => c.biome === id).map((c) => c.idx));
  const placeCrumb = (p, n) => {
    const i = cur.crumbs.length;
    const m = new THREE.Mesh(crumbGeo, crumbMat);
    m.position.copy(p).addScaledVector(n, 0.75);
    m.visible = !got.has(i) && !carried.has(i);
    scene.add(m);
    cur.crumbs.push({ m, base: m.position.clone(), n: n.clone(), got: got.has(i), carried: carried.has(i), ph: R() * 6 });
  };
  const down = new THREE.Vector3(0, -1, 0);
  const bd = B.bounds;
  let tries = 0;
  while (cur.crumbs.length < B.crumbs.count && tries++ < B.crumbs.count * 4) {
    const o = new THREE.Vector3(bd.minX + 8 + R() * (bd.maxX - bd.minX - 16), B.crumbs.top, bd.minZ + 8 + R() * (bd.maxZ - bd.minZ - 16));
    const hit = world.raycast(o, down, B.crumbs.top + 10, (p) => !p.noCover || p.type === 'plane');
    if (hit < 0.5) continue; // missed, or started inside something
    const p = o.addScaledVector(down, hit);
    if (B.crumbs.accept && !B.crumbs.accept(p)) continue;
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

  // Colonies + spider (built after the collectibles so saved indices stay put)
  if (B.rival) rival = new RivalColony(G, b, B.rival, id);
  if (B.home) { home = new HomeColony(G, b, B.home); home.setLevel(colonyLevel()); }
  if (B.spider) spider = new SpiderAI(G, B.spider);
  settleCrumbs();

  // Place the ant
  ant.attach(scene);
  const sp = (from && B.spawns[from]) || B.spawns.default;
  const p = sp.p.clone();
  world.gather(p.x, p.y, p.z, 10);
  ant.place(p, new THREE.Vector3(0, 1, 0), sp.f.clone().normalize());
  checkpoint = { p: p.clone(), n: new THREE.Vector3(0, 1, 0), f: sp.f.clone().normalize() };
  player.mode = 'free'; struggle = null; grab = null; player.safe = false;
  home?.regroup();
  updateCarryVisual();
  camF.copy(ant.f); camUp.set(0, 1, 0); camPitch = 0.36;
  camera.position.copy(ant.pos).addScaledVector(camF, -camDist).add(new THREE.Vector3(0, 2, 0));
  gateT = 0; gateArmed = false;

  save.totals[id] = { d: B.discoveries.length, c: cur.crumbs.length };
  const firstVisit = !save.visited.includes(id);
  if (firstVisit) save.visited.push(id);
  if (firstVisit && BIOMES[id].hidden) {
    setTimeout(() => { hud.card('SECRET WORLD FOUND', BIOMES[id].emoji, BIOMES[id].title, 'You got sucked into the robo-vac. Everything it ever ate is in here. It\'s now on your world map.'); sfx.unlockSkin(); }, 700);
  }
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
// One-time tips. They wait for a calm moment instead of piling up mid-fight
// (urgent ones, like "RUN from the spider", show straight away).
function fact(key, msg, urgent = false) {
  if (save.facts.includes(key)) return;
  save.facts.push(key); saveDirty = true;
  if (urgent) hud.toast(msg, 5, true);
  else pendingTips.push(msg);
}
function underAttack() {
  return player.mode !== 'free' || player.invulnT > 0 || !!spider?.chasing || !!(rival && rival.attackers().length);
}

// ── Colony level, food and hearts ─────────────────────────────────────────
const colonyLevel = () => levelFor(save.colonyFood);
function applyPerks() {
  const L = colonyLevel(), old = player.maxHearts;
  player.maxHearts = L.hearts;
  if (L.hearts > old) player.hearts += L.hearts - old;
  player.hearts = Math.min(player.hearts, player.maxHearts);
}
function checkLevelUp(before) {
  const L = colonyLevel();
  if (L.lv <= before.lv) return;
  applyPerks();
  home?.setLevel(L);
  settleCrumbs();
  sfx.levelUp();
  fx.burst(home ? home.p.clone().add(new THREE.Vector3(0, home.H + 2, 0)) : ant.pos, 60, { color: '#c6ff3d', speed: 9, life: 1.3, size: 0.8, gravity: -3, up: UPY });
  hud.card('COLONY LEVEL UP', '👑', `LEVEL ${L.lv}`, L.perk, `${save.colonyFood} food`);
}
function addFood(n) {
  const before = colonyLevel();
  save.colonyFood += n; saveDirty = true;
  checkLevelUp(before);
}
// via: 'home' (your hill), 'ally' (a friendly colony's mound) or 'courier' (a worker that tunnelled up to you)
function deliver(via = 'home', at = null) {
  const n = player.carry.length;
  if (!n) return;
  const before = colonyLevel();
  for (const it of player.carry) {
    if (!save.crumbs[it.biome].includes(it.idx)) save.crumbs[it.biome].push(it.idx);
    if (it.biome === cur.id && cur.crumbs[it.idx]) { cur.crumbs[it.idx].got = true; cur.crumbs[it.idx].carried = false; }
  }
  player.carry.length = 0;
  save.colonyFood += n; saveDirty = true;
  sfx.deliver();
  const burstAt = at ? at.clone() : home ? home.p.clone().add(new THREE.Vector3(0, home.H + 1, 0)) : ant.pos.clone();
  fx.burst(burstAt, 24, { color: cur.B.crumbColor, speed: 5, life: 0.9, size: 0.5, gravity: -4, up: UPY });
  const next = LEVELS[colonyLevel().lv];
  const how = via === 'ally' ? `🤝 The ${rival.info.name} colony hauls it home for you: +${n} food!` : via === 'courier' ? `🐜 Courier takes it home: +${n} food!` : `🏠 +${n} food delivered!`;
  hud.toast(`${how} Colony: ${save.colonyFood}${next ? ` / ${next.food} for level ${next.lv}` : ' (MAX LEVEL)'}`, 3, true);
  updateCarryVisual(); refreshStats(); checkUnlocks();
  if (cur.crumbs.every((c) => c.got)) hud.toast(`✨ Every last ${cur.B.crumbLabel} in ${cur.B.name} delivered. Absolute legend.`, 5);
  checkLevelUp(before);
}
// You died: carried food goes back where you found it.
function dropCarried() {
  const n = player.carry.length;
  for (const it of player.carry) {
    const c = it.biome === cur.id && cur.crumbs[it.idx];
    if (c) { c.carried = false; c.m.visible = true; }
  }
  player.carry.length = 0;
  updateCarryVisual();
  if (n) setTimeout(() => hud.toast(`🎒 You dropped ${n} food. It went back where you found it.`, 3, true), 900);
}
function updateCarryVisual() {
  ant.setCarry(player.carry.length, cur?.B.crumbColor);
  hud.carry(player.carry.length, colonyLevel().carry);
}
// New colliders (mounds, a growing hill) may have swallowed a collectible: push it back out.
function settleCrumbs() {
  if (!cur) return;
  const q = new THREE.Vector3(), n = new THREE.Vector3();
  for (const c of cur.crumbs) {
    if (c.got) continue;
    world.gather(c.base.x, c.base.y, c.base.z, 6);
    if (world.dist(c.base.x, c.base.y, c.base.z) > 0.5) continue;
    q.copy(c.base);
    for (let k = 0; k < 6; k++) { const d = world.dist(q.x, q.y, q.z); world.normal(q.x, q.y, q.z, n); q.addScaledVector(n, -d); }
    c.base.copy(q).addScaledVector(n, 0.75); c.n.copy(n); c.m.position.copy(c.base);
  }
}

// Everything bites/powers can hit: hostile guards, plus the spider when it's out of its web.
function spiderTarget() { return { pos: spider.pos, kind: 'spider', ref: spider, hit: () => spider.hit() }; }

// ── Lock-on (R / LT / tap an enemy) ───────────────────────────────────────
function lockTarget() {
  if (!lock) return null;
  return targets().find((x) => x.ref === lock.ref) || null;
}
function setLock(tg) {
  if (tg) { lock = { ref: tg.ref }; sfx.lock(); fact('lock', '🎯 Locked on! The camera tracks it, and bite, spit, dash and fire all aim at it. R again (or tap empty ground) to let go.'); }
  else if (lock) { lock = null; sfx.lockOff(); }
}
// Best thing to lock: close, and near the middle of the screen.
function pickLock() {
  camera.getWorldDirection(_dir);
  let best = null, score = 1e9;
  for (const tg of targets()) {
    _k.subVectors(tg.pos, camera.position);
    const d = tg.pos.distanceTo(ant.pos);
    if (d > 32) continue;
    const ang = 1 - _k.normalize().dot(_dir); // 0 = dead centre
    if (ang > 0.7) continue;                  // behind the camera / way off to the side
    const sc = d + ang * 60;
    if (sc < score) { score = sc; best = tg; }
  }
  return best;
}
input.onTap = (x, y) => {
  if (state !== 'play') return;
  let best = null, bd = 70;
  for (const tg of targets()) {
    _k.copy(tg.pos).project(camera);
    if (_k.z > 1) continue;
    const sx = (_k.x * 0.5 + 0.5) * innerWidth, sy = (-_k.y * 0.5 + 0.5) * innerHeight;
    const d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = tg; }
  }
  setLock(best);
};
function updateLock(dt) {
  if (input.pressed('KeyR')) {
    if (lock) setLock(null);
    else { const tg = pickLock(); if (tg) setLock(tg); else sfx.denied(); }
  }
  let tg = lockTarget();
  if (lock && (!tg || tg.pos.distanceTo(ant.pos) > 42 || state !== 'play')) { setLock(null); tg = null; } // KO'd, gone or too far
  if (!lockMark) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.strokeStyle = '#ff2f5b'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ff2f5b';
    for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, -30); g.lineTo(-11, -58); g.lineTo(11, -58); g.fill(); g.restore(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    lockMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, depthWrite: false, transparent: true, fog: false }));
    lockMark.renderOrder = 20;
  }
  if (!tg) { lockMark.parent?.remove(lockMark); return; }
  if (!lockMark.parent) scene.add(lockMark);
  const big = tg.kind === 'spider';
  lockMark.position.copy(tg.pos).addScaledVector(UPY, big ? 2.5 : 0.9);
  const s = (big ? 4.5 : 2.2) * (1 + Math.sin(t * 8) * 0.08);
  lockMark.scale.set(s, s, 1);
  lockMark.material.rotation += dt * 1.5;
  // swing the camera round to keep it in view
  if (player.mode === 'free') {
    _k.subVectors(tg.pos, ant.pos).addScaledVector(ant.n, -_k.dot(ant.n));
    if (_k.lengthSq() > 1) camF.lerp(_k.normalize(), 1 - Math.exp(-dt * 5));
  }
}
function targets() {
  const out = rival ? rival.targets() : [];
  if (spider && spider.state !== 'web' && spider.state !== 'return') out.push(spiderTarget());
  return out;
}
// What your soldier escorts go after: guards attacking you, a chasing spider.
function escortTargets() {
  const out = [];
  if (rival) for (const g of rival.attackers()) out.push({ pos: g.ant.pos, kind: 'ant', hit: () => rival.knockOut(g) });
  if (spider && spider.chasing) out.push(spiderTarget());
  return out;
}

const _k = new THREE.Vector3();
// Lose hearts. Stomps and cars don't come through here: they're instant.
function hurt(n, from, reason) {
  if (state !== 'play' || player.mode !== 'free' || save.opts.chill) return false;
  if (player.armorT > 0) { sfx.armor(); fx.burst(ant.pos, 10, { color: '#ffc23a', speed: 4, life: 0.4, size: 0.4, gravity: 0 }); return false; }
  if (player.invulnT > 0) return false;
  player.hearts = Math.max(0, player.hearts - n);
  player.invulnT = 1.2; player.regenT = 0;
  sfx.hurt(); hud.hurtFlash(); shake = Math.max(shake, 0.35); hitstop = Math.max(hitstop, 0.05);
  if (from) { // knockback
    _k.subVectors(ant.pos, from).addScaledVector(ant.n, -_k.dot(ant.n));
    if (_k.lengthSq() < 1e-4) _k.copy(ant.f).negate();
    _k.normalize();
    if (ant.grounded && ant.n.y > 0.6) { ant.vel.copy(_k).multiplyScalar(8).addScaledVector(ant.n, 5); ant.grounded = false; ant.airT = 0; ant.fallStartY = ant.pos.y; }
    else ant.vel.addScaledVector(_k, 10);
  }
  if (player.hearts <= 0) { die(reason); return true; }
  fact('hearts', '❤️ Hearts come back slowly on their own, and your 🏠 colony hill refills them instantly.');
  return true;
}

// ── Spider wrap / bird grab: mash SPACE ───────────────────────────────────
function startWrap() {
  player.mode = 'wrapped';
  struggle = { kind: 'wrap', t: 0, limit: 3, meter: 0, gain: 0.085, title: `🕸️ WRAPPED! ${MASH}!` };
  ant.vel.set(0, 0, 0);
  setCocoon(true);
  sfx.hiss(); shake = Math.max(shake, 0.4);
  hud.warn(null);
}
function endWrap(escaped) {
  if (player.mode !== 'wrapped') return;
  player.mode = 'free'; struggle = null; hud.struggle(null); setCocoon(false);
  spider?.release(escaped);
  if (escaped) {
    sfx.breakFree(); player.invulnT = 1.5;
    fx.burst(ant.pos, 30, { color: '#ffffff', speed: 5, life: 0.7, size: 0.4, gravity: -4, up: ant.n });
    hud.toast('💪 BROKE FREE! The spider is stunned. RUN!', 2.5, true);
  } else die('WRAPPED UP');
}
function startGrab() {
  player.mode = 'grabbed';
  struggle = { kind: 'grab', t: 0, limit: 3.6, meter: 0, gain: 0.075, title: `🦅 GRABBED! ${MASH}!` };
  const nest = cur.B.nest ? cur.B.nest.clone() : ant.pos.clone().add(new THREE.Vector3(0, 150, 0));
  const dir = new THREE.Vector3(nest.x - ant.pos.x, 0, nest.z - ant.pos.z);
  if (dir.lengthSq() < 1) dir.copy(ant.f).setY(0);
  dir.normalize();
  grab = { start: ant.pos.clone(), nest, dir };
  ant.vel.set(0, 0, 0); ant.grounded = false;
  sfx.screech(); shake = Math.max(shake, 0.5);
  hud.warn(null);
  if (ant.skin === 'fire') fact('burnfree', '🔥 Tip: as a Fire ant, use your power while grabbed to burn yourself free instantly.', true);
}
function endGrab(escaped, how) {
  if (player.mode !== 'grabbed') return;
  player.mode = 'free'; struggle = null; hud.struggle(null);
  hazards.release();
  const g = grab; grab = null;
  if (escaped) {
    ant.place(ant.pos.clone(), UPY, g.dir);
    player.invulnT = 2;
    sfx.breakFree();
    hud.toast(how === 'burn' ? '🔥 You BURNED your way out. The bird regrets everything.' : '💪 Wriggled free! Enjoy the fall: ants take zero fall damage.', 3, true);
  } else {
    ant.place(g.nest.clone().add(new THREE.Vector3(0, 7, 0)), UPY, g.dir);
    sfx.land();
    hud.toast('🪺 Dropped in the bird\'s nest. Awkward. Climb down before mom gets back!', 4);
  }
}
function updateStruggle(dt) {
  const s = struggle;
  s.t += dt;
  const mash = Math.min(3, input.presses('Space'));
  if (mash) {
    s.meter += s.gain * mash; sfx.struggle(); shake = Math.max(shake, 0.12);
    fx.burst(ant.pos, 3, { color: s.kind === 'wrap' ? '#ffffff' : '#c9a27a', speed: 3, life: 0.4, size: 0.3, gravity: -4 });
  }
  s.meter = Math.max(0, s.meter - dt * 0.1);
  hud.struggle({ title: s.title, meter: Math.min(1, s.meter), time: Math.max(0, 1 - s.t / s.limit) });
  const done = s.meter >= 1 ? true : s.t >= s.limit ? false : null;
  if (done !== null) { if (s.kind === 'wrap') endWrap(done); else endGrab(done); }
}
function setCocoon(on) {
  if (on && !cocoon) {
    const tex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 64, 128); g.strokeStyle = '#c9c2b6'; g.lineWidth = 3; for (let i = 0; i < 18; i++) { g.beginPath(); g.moveTo(0, i * 8 + Math.random() * 4); g.lineTo(64, i * 8 + 6 + Math.random() * 4); g.stroke(); } const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; })();
    cocoon = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, transparent: true, opacity: 0.92 }));
  }
  if (!cocoon) return;
  if (on) { scene.add(cocoon); cocoon.scale.setScalar(0.01); } else cocoon.parent?.remove(cocoon);
}

function die(reason) {
  if (state !== 'play') return;
  if (player.mode === 'wrapped') spider?.release(false);
  if (player.mode === 'grabbed') hazards.release();
  player.mode = 'free'; struggle = null; grab = null; hud.struggle(null); setCocoon(false);
  dropCarried();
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
  player.hearts = player.maxHearts; player.invulnT = 2; player.regenT = 0;
  home?.regroup();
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
const _sp = new THREE.Vector3();

// While you carry food, glowing pheromone dots drift off toward your hill.
function pheromoneTrail(dt) {
  trailT -= dt;
  if (trailT > 0) return;
  trailT = 0.18;
  _sp.subVectors(home.p, ant.pos).addScaledVector(ant.n, -_sp.dot(ant.n));
  if (_sp.lengthSq() < 30) return;
  _sp.normalize();
  const k = 1.5 + Math.random() * 4;
  const p = ant.pos.clone().addScaledVector(_sp, k).addScaledVector(ant.n, 0.15);
  fx.burst(p, 1, { color: '#c6ff3d', speed: 1.2, life: 1.1, size: 0.45, gravity: 0, up: _sp.clone().multiplyScalar(2), spread: 0.15 });
}

// What should you do next? First match wins.
function currentGoal() {
  const B = cur.B, L = colonyLevel(), next = LEVELS[L.lv], n = player.carry.length, cap = L.carry;
  const found = B.discoveries.filter((d) => d.found).length, total = B.discoveries.length;
  if (player.mode === 'wrapped') return { text: `🕸️ ${MASH} to break the silk!`, urgent: true };
  if (player.mode === 'grabbed') return { text: ant.skin === 'fire' ? `🦅 ${MASH}, or ${input.isTouch ? 'POWER' : 'F'} to burn free!` : `🦅 ${MASH} to wriggle free!`, urgent: true };
  if (spider?.chasing) return { text: '🕷️ Sprint away, or turn and stun it (E / F)!', urgent: true };
  if (rival?.attackers().length) return { text: `⚔️ Guards! Bite first (E) or run. They rear up before they bite.`, urgent: true };
  if (n >= cap) return { text: home?.courier ? '🐜 Hand your food to the courier!' : `🎒 FULL! Take ${n} food home to 🏠${rival && !rival.hostile ? ' (or an ally)' : ''}`, urgent: false };
  if (n >= 5) return { text: `🏠 Deliver ${n} food to your colony (follow the green dots)`, urgent: false };
  if (L.lv < 2) return { text: `🍞 Collect food and bring it home: ${save.colonyFood + n}/10`, urgent: false };
  if (found < Math.min(3, total)) return { text: `✦ Follow a light beam to a discovery (${found}/${total})`, urgent: false };
  if (rival?.hostile && !save.opts.chill) return { text: `⚠️ Raid the ${rival.info.name} colony: KO guards (${rival.kos}/8)`, urgent: false };
  if (cur.id === 'house' && !save.visited.includes('dustbin')) return { text: '🌀 Psst… ride the yellow circle on the robo-vac', urgent: false };
  if (found < total) return { text: `✦ Find every secret here (${found}/${total}) · Q sniffs them out`, urgent: false };
  if (next) return { text: `👑 Grow your colony to LV${next.lv}: ${save.colonyFood + n}/${next.food} food`, urgent: false };
  return { text: '🌍 Explore another world (Esc → map)', urgent: false };
}

// Timers: invulnerability, armor, ghost, slow heart regen.
function tickPlayer(dt) {
  player.invulnT = Math.max(0, player.invulnT - dt);
  player.armorT = Math.max(0, player.armorT - dt);
  fullToastT -= dt;
  if (player.ghostT > 0) { player.ghostT -= dt; if (player.ghostT <= 0) { player.ghostT = 0; ant.setAlpha(1); } }
  if (player.hearts > 0 && player.hearts < player.maxHearts) {
    player.regenT += dt;
    if (player.regenT >= (colonyLevel().blessing ? 6 : 22)) { player.hearts++; player.regenT = 0; }
  } else player.regenT = 0;
}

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
    tickPlayer(dt);
    const free = player.mode === 'free';
    if (free) {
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
      const dash = powers.dashing;
      if (dash) _move.copy(ant.f);
      ant.update(dt, { move: _move, sprint: sprint && !dash, jump: input.pressed('Space'), boost: dash ? 3.4 : 1 }, B.bounds);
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

      // Collectibles: picked up onto your back, delivered at your colony hill
      const cap = colonyLevel().carry;
      for (let i = 0; i < cur.crumbs.length; i++) {
        const c = cur.crumbs[i];
        if (c.got || c.carried) continue;
        if (c.m.position.distanceToSquared(ant.pos) < 1.9) {
          if (player.carry.length >= cap) {
            if (fullToastT <= 0) { hud.toast(`🎒 FULL (${cap}/${cap})! Take it home to your 🏠 colony: follow the compass.`, 3, true); fullToastT = 6; sfx.denied(); }
            continue;
          }
          c.carried = true; c.m.visible = false;
          player.carry.push({ biome: cur.id, idx: i });
          sfx.collect();
          fx.burst(c.m.position, 14, { color: B.crumbColor, speed: 3, life: 0.6, size: 0.35, gravity: 2 });
          updateCarryVisual();
          fact('carry', `🎒 Food rides on your back (max ${cap}). Walk onto your 🏠 colony hill to deliver it and grow the colony.`);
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
      const sec = B.secret; // the yellow circle on the robo-vac
      if (!inGate && sec && ant.grounded && ant.surfacePrim === sec.prim) {
        sec.getPos(_sp);
        if (Math.hypot(ant.pos.x - _sp.x, ant.pos.z - _sp.z) < sec.r) inGate = sec;
      }
      if (!inGate) gateArmed = true;
      if (inGate && gateArmed) {
        if (gateT === 0) sfx.gate();
        gateT += dt;
        hud.gate(Math.min(1, gateT / 1.3), inGate === sec ? `GETTING SUCKED IN → ${inGate.label} ???` : `SQUEEZING THROUGH → ${inGate.label}`);
        if (gateT >= 1.3) { hud.gate(null); gateT = 0; travel(inGate.to); return; }
      } else if (gateT > 0) { gateT = 0; hud.gate(null); }

      // Sniff
      sniffCD -= dt;
      if (input.pressed('KeyQ') && sniffCD <= 0) {
        sniffCD = colonyLevel().blessing ? 1.2 : 4;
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

    } else if (player.mode === 'wrapped') {
      // stuck in silk: wiggle in place
      ant.vel.set(0, 0, 0);
      ant.walk += dt * (struggle ? 2 + struggle.meter * 20 : 0); ant.speed01 = 0.4;
      ant.syncMesh(dt);
      if (cocoon && struggle) {
        const k = Math.min(1, struggle.t / 0.6), w = 1 + Math.sin(t * 40) * 0.04 * struggle.meter;
        cocoon.position.copy(ant.pos).addScaledVector(ant.n, 0.12);
        cocoon.quaternion.copy(ant.parts.root.quaternion);
        cocoon.scale.set(0.55 * k * w, 0.45 * k, 0.95 * k * w);
      }
    } else if (player.mode === 'grabbed') {
      // carried off toward the nest in the bird's talons
      const k = Math.min(1, struggle.t / struggle.limit), e = k * k * (3 - 2 * k);
      _sp.copy(grab.nest).y += 30;
      ant.pos.lerpVectors(grab.start, _sp, e).y += Math.sin(k * Math.PI) * 25;
      ant.n.set(0, 1, 0); ant.f.copy(grab.dir); ant.vel.set(0, 0, 0); ant.grounded = false;
      ant.walk += dt * 14; ant.speed01 = 0.7;
      ant.syncMesh(dt);
      hazards.carry(ant.pos, grab.dir);
      hud.surface(`ALT ${Math.round(ant.pos.y * 0.5)} cm · IN A BIRD 😱`);
    }
    if (struggle) updateStruggle(dt);

    // Your colony: deliver food, heal, safe zone
    player.safe = !!home && home.isOn(ant.pos, 7);
    if (rival && !rival.hostile && player.mode === 'free' && player.carry.length && rival.isOn(ant.pos)) {
      deliver('ally', rival.p.clone().add(new THREE.Vector3(0, 11, 0)));
      fact('ally', `🤝 Allied colonies take your food home for you. Handy when your own hill is far away.`);
    }
    if (home && player.mode === 'free' && player.carry.length) pheromoneTrail(dt);
    if (home && player.mode === 'free' && home.isOn(ant.pos, 2)) {
      if (player.carry.length) deliver();
      if (player.hearts < player.maxHearts) { player.hearts = player.maxHearts; sfx.heal(); hud.toast('❤️ Hearts refilled. Home sweet hill.', 2, true); }
      fact('home', '🏠 This is YOUR colony. Nothing can attack you here, and it heals you. Bring food to level it up.');
    }

    // Tips wait for a calm moment; the goal line always says what to do next
    calmT = underAttack() ? 0 : calmT + dt;
    if (pendingTips.length && calmT > 2.5 && hud.toastIdle && !struggle) hud.toast(pendingTips.shift(), 5.5);
    goalT -= dt;
    if (goalT <= 0) { goalT = 0.3; const g = currentGoal(); hud.goal(g.text, g.urgent); }

    // Critters with opinions
    spider?.update(dt);
    rival?.update(dt);
    home?.update(dt, escortTargets());
    updateLock(dt);
    powers.update(dt, input);

    // Hazards
    camera.getWorldDirection(_dir);
    const ev = hazards.update(dt, ant, world, { enabled: !save.opts.chill && player.mode === 'free', ghost: player.ghostT > 0, safe: player.safe || player.mode !== 'free', view: _dir });
    if (ev && state === 'play') {
      if (player.armorT > 0) { if (ev.grab) hazards.release(); sfx.armor(); hud.toast('🛡️ BLOCKED by your gold armor!', 2, true); }
      else if (ev.kill) die(ev.kill);
      else if (ev.hurt) hurt(1, hazards.target, ev.hurt);
      else if (ev.grab) startGrab();
    }
    hud.hearts(player.hearts, player.maxHearts, player.invulnT > 0);
    updateCarryVisual();
  } else if (state === 'dead') {
    deadT += dt;
    ant.squash = Math.min(1, deadT * 8);
    ant.syncMesh(dt);
    hazards.update(dt, ant, world, { enabled: false, safe: true });
    spider?.update(dt); rival?.update(dt); home?.update(dt, []); powers.update(dt, input);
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
  // pull back while you're wrapped / carried so you can see what's happening
  const wantPull = state === 'play' && player.mode !== 'free' ? 1 : 0;
  wrapPull += (wantPull - wrapPull) * (1 - Math.exp(-dt * 3));
  // pull the camera in if something is between it and the ant
  let dist = camDist + wrapPull * Math.max(0, 13 - camDist);
  const hit = world.raycast(_tgt, _dir, dist + 0.5);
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
  const cm = (p) => `${Math.round(p.distanceTo(ant.pos) * 0.5)}cm`;
  if (home) markers.push({ bearing: bearing(home.p), cls: 'home' + (player.carry.length && (t * 2.5) % 1 < 0.5 ? ' pulse' : ''), html: `🏠<small>${cm(home.p)}</small>` });
  if (rival && rival.hostile && !save.opts.chill) markers.push({ bearing: bearing(rival.p), cls: 'rival', html: `⚠️<small>${rival.info.name}</small>` });
  if (spider?.chasing && (t * 3) % 1 < 0.7) markers.push({ bearing: bearing(spider.pos), cls: 'spider', html: `🕷️<small>${cm(spider.pos)}</small>` });
  hud.compass(heading, markers);
}

// ── Loop ──────────────────────────────────────────────────────────────────
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  // `now` can predate `last` on a slow first frame; a negative dt would fling the camera away
  let dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (hitstop > 0) { hitstop -= dt; dt *= 0.06; } // a few frames of near-freeze sells a big hit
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
  const label = BIOMES[id].label;
  return `<div class="prog"><span>✦ ${d}/${T ? T.d : BIOMES[id].finds} finds</span><span>◆ ${c}${T ? '/' + T.c : ''} ${label}</span>${save.visited.includes(id) ? '' : '<span>unexplored</span>'}</div>`;
}
function buildBiomeCards(container, onPick, highlight) {
  container.innerHTML = '';
  for (const id of BIOME_IDS) {
    const bi = BIOMES[id];
    if (bi.hidden && !save.visited.includes(id)) continue; // secret until found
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
    const pw = POWERS[id];
    el.innerHTML = `<i style="background:${s.swatch}"></i><span>${s.name}${ok ? '' : ` <small>🔒 ${s.unlock.text}</small>`}<small class="pw">${pw.icon} ${pw.name} · ${pw.desc}</small></span>`;
    el.onclick = () => {
      if (!ok) { el.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 200); return; }
      save.skin = id; persist();
      const keep = { p: ant.pos.clone(), n: ant.n.clone(), f: ant.f.clone() };
      ant.setSkin(id); ant.place(keep.p, keep.n, keep.f); ant.grounded = true;
      player.ghostT = 0; ant.setAlpha(1); powers.reset();
      rival?.refresh(); home?.reskin(id);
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
  const go = () => { state = 'play'; if (input.wantLock) canvas.requestPointerLock?.()?.catch?.(() => {}); };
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
    <div><b>${Math.floor(S.time / 60)}m ${Math.floor(S.time % 60)}s</b>explored</div>
    <div><b>${save.raided.length}</b>colonies raided</div>`;
  const L = colonyLevel(), next = LEVELS[L.lv], food = save.colonyFood;
  const prog = next ? (food - L.food) / (next.food - L.food) : 1;
  $('colony-panel').innerHTML = `
    <div><b>LV ${L.lv}</b>colony level</div>
    <div><b>${population(food).toLocaleString()}</b>ants</div>
    <div><b>${food}</b>food delivered</div>
    <div><b>${player.maxHearts} ❤</b>hearts</div>
    <div><b>${L.carry}</b>carry capacity</div>
    <div><b>${L.escorts}</b>soldier escorts</div>
    <div class="next">${next ? `Next: <b>LV ${next.lv}</b> at ${next.food} food (${next.food - food} to go): ${next.perk}` : '<b>MAX LEVEL</b> Queen\'s Blessing is active: super-fast sniff and fast healing.'}
      <div class="bar"><i style="width:${(prog * 100).toFixed(0)}%"></i></div>
      ${player.carry.length ? `🎒 You're carrying ${player.carry.length} food. Walk onto your 🏠 hill to deliver it.` : ''}</div>`;
  $('pause').classList.remove('hidden');
}
function resume() {
  $('pause').classList.add('hidden');
  state = 'play';
  if (input.wantLock) canvas.requestPointerLock?.()?.catch?.(() => {});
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
  $('touch').classList.toggle('photo', state === 'photo');
  applyQuality();
}

// ── Boot ──────────────────────────────────────────────────────────────────
// canvas textures use the Bungee web font, so give it a moment to arrive
await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
applyPerks(); player.hearts = player.maxHearts;
const auto = params.get('play');
loadBiome(BIOMES[auto] ? auto : selectedBiome);
buildMenu();
$('loading').classList.add('hidden');
if (BIOMES[auto]) {
  $('menu').classList.add('hidden'); hud.show(true); state = 'play';
  if (input.isTouch) $('touch').classList.remove('hidden');
  if (params.has('chill')) save.opts.chill = true;
}
// a couple of synchronous frames so a first image exists immediately
for (let i = 0; i < 3; i++) { input.beginFrame(); if (state === 'play') update(1 / 60); else updateCamera(1 / 60); composer.render(); input.endFrame(); }
requestAnimationFrame(frame);

// Handle for console tinkering / automated tests:  sixlegs.ant.pos, sixlegs.travel('tree') …
window.sixlegs = {
  get state() { return state; }, get cur() { return cur; }, get ant() { return ant; }, world, camera, renderer, travel, save: () => save,
  input, camF, get hazards() { return hazards; }, update: (dt) => update(dt), render: () => composer.render(),
  player, powers, G, get spider() { return spider; }, get rival() { return rival; }, get home() { return home; },
  get hitstop() { return hitstop; }, get pendingTips() { return pendingTips; },
  hurt, deliver, addFood, startGrab, colonyLevel, migrate, die, currentGoal, setLock, pickLock, get lock() { return lockTarget(); },
};
