// ─────────────────────────────────────────────────────────────────────────────
// THIS IS FARTA: a first-person, flatulence-powered zombie survival game.
// Modes: menu → play ⇄ pause · play → super (the kick) → play · play → over
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { GAS, GAS_IDS, MAX_TOOTS, SAFE, MYSTERY, rollMystery, info, foodModel, randomFood } from './foods.js';
import { buildCity, makeContainer, PITCH } from './city.js';
import { Puffs, Bits, Rings, makeAsh } from './fx.js';
import { Zombies } from './zombies.js';
import { makeHuman, warmUp, POSE } from './rig.js';
import { createHands } from './hands.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createRadio } from './radio.js';
import { HATS, HAT_IDS, makeHat } from './hats.js';
import { Dog, DOG_NAME } from './dog.js';

const $ = (id) => document.getElementById(id);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const EYE = 1.62, SAVE = 'farta.v1';

let save = { best: 0, bestDay: 0, spin: true, auto: false, mirror: true, hats: [], hat: null };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE)) }; } catch { /* fresh */ }
save.hats = (save.hats || []).filter((id) => HATS[id]); if (!HATS[save.hat]) save.hat = null;
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* private mode */ } };

// ── Renderer ─────────────────────────────────────────────────────────────────
const canvas = $('c');
const MOBILE = matchMedia('(pointer: coarse)').matches;                 // phones and tablets get lighter settings
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
// Resolution adapts: start a little low on phones, drop a step when frames run slow, creep back up when there's room.
const RES = { cap: Math.min(devicePixelRatio, MOBILE ? 1.25 : 1.5), min: 0.6, n: 0, acc: 0, ceil: 9 };
renderer.setPixelRatio(RES.cap);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene(), FOG = new THREE.Color(0.5, 0.5, 0.5);
scene.background = FOG; scene.fog = new THREE.FogExp2(FOG, 0.0175);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 400); camera.rotation.order = 'YXZ'; scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6a6a, 1.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(MOBILE ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 120 }); scene.add(sun, sun.target);
const SUN = new THREE.Vector3(26, 40, 18);
const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.95, 0.95), fog: false, depthWrite: false })); disc.renderOrder = -1; scene.add(disc);
const gasLight = new THREE.PointLight(0xffffff, 0, 12, 1.4); scene.add(gasLight);

// Grade: grey pixels take the day's single ink; only strongly coloured ones (gas and food) survive.
const INKS = [0xffe8c9, 0xd3e4f5, 0xe8e4d0, 0xe6d9ee, 0xdcecd9].map((c) => new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace));
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, ink: { value: INKS[0].clone() }, t: { value: 0 }, pulse: { value: 0 }, gasCol: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec3 ink, gasCol; uniform float t, pulse; varying vec2 v;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, v).rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      float g = dot(c, vec3(.3,.59,.11)); float s = smoothstep(.08, .3, (mx - mn) / max(mx, .02));
      float k = smoothstep(-.04, .95, g); vec3 mono = mix(vec3(.055) * ink, ink, k);
      vec3 o = mix(mono, c, s); vec2 q = v - .5; float d = dot(q, q);
      o *= 1. - d * .95; o = mix(o, gasCol, pulse * smoothstep(.06, .5, d)); o += (h(v * 900.) - .5) * .045;
      gl_FragColor = vec4(o, 1.);
    }`,
});
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 }));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.5, 0.95)); composer.addPass(new OutputPass()); composer.addPass(grade);
function resize() { renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
function tuneRes(raw) {
  if (g.mode !== 'play' || raw > 0.25) { RES.n = RES.acc = 0; return; }
  RES.n++; RES.acc += raw; if (RES.acc < 2) return;
  const fps = RES.n / RES.acc, pr = renderer.getPixelRatio(); RES.n = RES.acc = 0;
  if (fps < 42 && pr > RES.min) { RES.ceil = pr - 0.1; renderer.setPixelRatio(Math.max(RES.min, pr - 0.2)); resize(); }
  else if (fps > 57 && pr + 0.1 < Math.min(RES.cap, RES.ceil)) { renderer.setPixelRatio(Math.min(RES.cap, RES.ceil, pr + 0.1)); resize(); }
}
const buzz = (p) => { if (MOBILE) try { navigator.vibrate?.(p); } catch { /* no buzzer */ } };

// ── World ────────────────────────────────────────────────────────────────────
await Promise.race([document.fonts?.load('40px Bangers'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});   // signs are painted with it
const city = buildCity(scene), puffs = new Puffs(scene), bits = new Bits(scene), rings = new Rings(scene), ash = makeAsh(scene);
const input = createInput(canvas), audio = createAudio(), hud = createHud(camera), radio = createRadio(audio);

const containers = [];
{
  const spots = city.curb.slice(), kinds = ['bin', 'fridge', 'crate', 'bin', 'crate'];
  for (let i = 0; i < 46; i++) {
    const [x, z, ry] = spots.splice((i * 37 + 11) % spots.length, 1)[0]; if (city.circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.9)) continue;
    const c = makeContainer(kinds[i % 5]); c.g.position.set(x, 0.15, z); c.g.rotation.y = ry; c.pos = new THREE.Vector3(x, 0, z); c.dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    scene.add(c.g); containers.push(c); city.circles.push({ x, z, r: 0.5 });
  }
}
city.rebuildGrid(); city.flow(6, 14);

// Golden beam marking the day's fartichoke
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 70, 16, 1, true), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float t; varying vec2 v; void main(){ float a=(1.-v.y)*(.45+.2*sin(v.y*60.-t*5.)); gl_FragColor=vec4(vec3(1.,.62,.03)*a, a); }',
})); beam.visible = false; scene.add(beam);

// ── First-person hands (see hands.js) ────────────────────────────────────────
const fp = createHands(camera), hands = fp.group, act = { bob: 0, move: 0, run: false, eat: 0, fart: null, after: 0, empty: 0, hurt: 0, reach: 0, full: false };
warmUp();                                                     // sculpt every zombie now, not mid-chase

// ── Contact shadows: soft dark blobs that glue feet and food to the ground ────
const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: 'varying vec2 v; varying float a; void main(){ v=uv-.5; a=instanceColor.r; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 v; varying float a; void main(){ gl_FragColor=vec4(0.,0.,0.,a*smoothstep(.5,.05,length(v))); }',
}), 120); blobs.frustumCulled = false; blobs.setColorAt(0, new THREE.Color()); scene.add(blobs);
const bm = new THREE.Matrix4(), bc = new THREE.Color();
function updateBlobs() {
  let n = 0; const put = (x, z, size, k) => { if (k < 0.02 || n >= 120) return; bm.makeScale(size, 1, size).setPosition(x, city.ground(x, z) + 0.02, z); blobs.setMatrixAt(n, bm); blobs.setColorAt(n++, bc.setRGB(k, k, k)); };
  for (const z of zombies.list) { const l = z.lift || 0, down = Math.abs(z.rig.J.tilt.rotation.x) > 0.8; put(z.pos.x, z.pos.z, (down ? 2.1 : 1.25) * z.rig.scale * (1 + l * 0.2), 0.62 * Math.max(0, 1 - Math.abs(l) / 5)); }
  for (const f of foods) if (f.gr.visible) put(f.pos.x, f.pos.z, 0.7, 0.5);
  if (g.mode === 'super') put(player.pos.x, player.pos.z, 1.25, 0.62);
  if (dog.root.visible) put(dog.pos.x, dog.pos.z, 1.0, 0.55 - Math.max(0, dog.J.body.position.y - 0.46));
  for (const h of hatsOut) if (h.rest) put(h.g.root.position.x, h.g.root.position.z, 0.6, 0.45);
  for (const c of containers) if (c.pos.distanceTo(camera.position) < 30) put(c.pos.x, c.pos.z, 1.9, 0.6);
  blobs.count = n; blobs.instanceMatrix.needsUpdate = blobs.instanceColor.needsUpdate = true;
}

// ── Game state ───────────────────────────────────────────────────────────────
const player = { pos: new THREE.Vector3(6, 0, 14), yaw: 0, pitch: 0, bob: 0, iframe: 0, knock: new THREE.Vector3(), eat: 0 };
const g = { mode: 'menu', day: 1, score: 0, hearts: 5, hunger: 100, toots: {}, sel: 'beans', left: 0, toSpawn: 0, spawnT: 0, breakT: 0, cool: 0, combo: 0, comboT: 0, starve: 0, gassed: 0, kicks: 0, tins: 0, time: 0 };
let fart = null, sup = null, shakeK = 0, slow = 1, foods = [], timers = [], hero = null;

const game = {
  player, city, hud, audio, puffs, bits,
  shake: (k) => { shakeK = Math.max(shakeK, k); },
  canBeHurt: () => player.iframe <= 0 && !fart && g.mode === 'play',
  hurt(z) {
    if (!game.canBeHurt()) return;
    g.hearts--; act.hurt = 0.55; player.iframe = 1.6; player.knock.set(player.pos.x - z.pos.x, 0, player.pos.z - z.pos.z).normalize().multiplyScalar(9);
    audio.hurt(); buzz([70, 40, 70]); hud.flash('ouch'); game.shake(0.6); hud.toast(pick(['OW! MY BRAIN!', 'HEY! NO NIBBLING!', 'BONK!', 'PERSONAL SPACE!']), 'You lost a heart', '#fff', 1.4);
    if (g.hearts <= 0) gameOver('NIBBLED');
  },
  defeated(z, chain = false) {
    g.combo = g.comboT > 0 ? g.combo + 1 : 1; g.comboT = 2.6; g.left = Math.max(0, g.left - 1); g.gassed++;
    const p = z.pts * g.combo; g.score += p; hud.points(p, z.pos.clone().setY(1.9));
    if (g.combo > 1) hud.shout(['DOUBLE TOOT!', 'TRIPLE TOOT!', 'MEGA TOOT!', 'MASS EVACUATION!'][Math.min(3, g.combo - 2)], GAS[z.gas || 'farti'].color, 0.8, 1.3, true);
    else if (!chain) hud.shout(pick(['BRAAAP!', 'PFFFFT!', 'TOOT!', 'PARP!', 'BLORT!', 'THRRRP!']), GAS[z.gas || 'farti'].color, 0.75, 0.9, true);
    if (z.hat) popHat(z);
    if (g.left === 0 && g.breakT <= 0) {
      g.breakT = 10; later(1.5, () => hud.toast(`DAY ${g.day} SURVIVED`, 'The air will never be the same. +1 heart', '#fff', 3)); g.hearts = Math.min(5, g.hearts + 1);
      later(3.2, () => { if (g.mode === 'play' || g.mode === 'super') radio.play({ day: g.day, gassed: g.gassed, kicks: g.kicks, hearts: g.hearts, tins: g.tins }); });   // a word from Radio Rubble before dawn
    }
  },
  intoPit() { g.score += 500; hud.shout('WELL DONE! +500', '#ffc61a', 1); },
  // Some zombies get a hat. Only those whose own hair or hat leaves room on top.
  dress(z) {
    const room = (z.kind === 'shambler' && z.rig.variant !== 2) || z.kind === 'jogger';
    if (!room || Math.random() > 0.32) return;
    const missing = HAT_IDS.filter((id) => !save.hats.includes(id)), id = missing.length && Math.random() < 0.65 ? pick(missing) : pick(HAT_IDS);
    const h = makeHat(id); h.root.position.set(0, z.kind === 'jogger' ? 0.56 : 0.535, 0.01); h.root.rotation.set(-0.1 + Math.random() * 0.15, Math.random() - 0.5, (Math.random() - 0.5) * 0.35);
    z.rig.J.head.add(h.root); z.hat = h;
  },
  stink(p, r = 8) { dog.smell(p, r); },
  dogFound(c) { if (!g.dogTip) { g.dogTip = true; hud.toast(`${DOG_NAME.toUpperCase()} FOUND SNACKS`, `${DOG_NAME} is sitting by a ${c.name} that has food in it. Go and search it!`, '#fff', 3.5); } },
};
const zombies = new Zombies(scene, game), dog = new Dog(scene, game);
const later = (t, fn) => timers.push({ t, fn });

// ── Food in the world ────────────────────────────────────────────────────────
function dropFood(id, pos, from = null) {
  const m = foodModel(id), gr = new THREE.Group(); gr.add(m); gr.position.copy(from || pos);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: info(id).color || '#dddddd', transparent: true, opacity: 0.85, depthWrite: false })); gr.add(halo);
  scene.add(gr); const f = { id, gr, m, halo, pos: pos.clone(), from: from?.clone(), t: 0 }; foods.push(f);
  if (id === 'farti') { m.scale.setScalar(1.5); beam.position.copy(pos).setY(35); beam.visible = true; }
  return f;
}
function removeFood(f) { f.gr.removeFromParent(); f.halo.material.dispose(); f.halo.geometry.dispose(); foods = foods.filter((o) => o !== f); if (f.id === 'farti') beam.visible = foods.some((o) => o.id === 'farti'); }
function restock() {
  for (const c of containers) { c.setOpen(false); c.empty = false; }
  while (foods.filter((f) => f.id !== 'farti').length < 14) { const p = city.openSpot(0, 0, 6, 88); if (p) dropFood(randomFood(), p); else break; }
  if (!foods.some((f) => f.id === 'farti')) { const p = city.openSpot(player.pos.x, player.pos.z, 28, 55); if (p) dropFood('farti', p); }
}
const tummy = () => GAS_IDS.reduce((n, id) => n + g.toots[id], 0);

function eat(f) {
  const def = info(f.id), gas = GAS[f.id]; removeFood(f);
  player.eat = 1.1; fp.hold(foodModel(f.id));
  g.hunger = Math.min(100, g.hunger + def.food); g.score += 25; audio.munch(); later(0.75, () => audio.rumble());
  hud.toast(def.name, pick(def.eat), def.color || '#ddd');
  if (f.id === 'tin') { g.tins++; later(1.3, () => mystery()); }
  if (!gas) return;
  if (f.id === 'farti') { later(0.8, () => { audio.pickup(true); hud.shout('SUPER TOOT READY', gas.color, 0.9, 1.6); }); }
  const room = Math.max(0, MAX_TOOTS - tummy()), n = f.id === 'farti' ? 1 : Math.min(gas.toots, room); g.toots[f.id] += n;
  if (f.id !== 'farti' && n < gas.toots) later(1.1, oopsie);
  if (!g.toots[g.sel] || f.id === 'farti') g.sel = f.id;
}
// Overeating has consequences: the tummy picks its own moment, and everyone hears it.
function oopsie() {
  if (g.mode !== 'play') return;
  const id = GAS_IDS.find((k) => k !== 'farti' && g.toots[k] > 0); if (!id) return;
  g.toots[id]--; audio.fart(GAS[id].synth, 0.8); buzz(60); game.shake(0.3); game.stink(player.pos); hud.shout('OOPSIE!', GAS[id].color, 1); hud.toast('TUMMY TOO FULL', 'Everyone heard that. EVERYONE.', GAS[id].color);
  puffs.burst(new THREE.Vector3(player.pos.x, 0.8, player.pos.z), 24, 3, { color: GAS[id].color, size: 0.6, life: 2 });
  for (let i = 0; i < 2 && g.toSpawn > 0; i++) if (zombies.spawn(g.day)) g.toSpawn--;
}
// A mystery tin rolls its outcome a moment after you eat it (see MYSTERY in foods.js).
function mystery(force) {
  if (g.mode === 'super') { later(1, () => mystery(force)); return; } if (g.mode !== 'play') return;
  const m = MYSTERY.find((o) => o.id === force) || rollMystery(), pink = SAFE.tin.color, here = player.pos.clone().setY(0.8);
  let sub = pick(m.sub);
  if (m.id === 'burp') { audio.burp(); act.empty = 1.1; game.shake(0.15); }
  else if (m.id === 'squeak') {
    audio.squeak(); game.stink(player.pos, 3); puffs.burst(here, 10, 1.2, { color: pink, size: 0.3, life: 1.2, alpha: 0.4 });
    for (const z of zombies.alive()) if (z.state !== 'rise' && z.state !== 'lunge' && z.pos.distanceTo(player.pos) < 4.5) {
      z.vel.copy(z.pos).sub(player.pos).setY(0).normalize().multiplyScalar(4); zombies.set(z, 'stagger'); hud.bubble(pick(['Huh?', 'Was that a duck?', '???', 'Aww.']), (o) => zombies.headPos(z, o), 1.4);
    }
  } else if (m.id === 'trumpet') {
    audio.trumpet(); game.shake(0.35); game.stink(player.pos); puffs.burst(here, 26, 3, { color: pink, size: 0.5, life: 1.6, alpha: 0.45 });
    const id = pick(['beans', 'cabbage', 'cheese', 'prunes']), n = Math.min(2, MAX_TOOTS - tummy());
    g.toots[id] += n; if (n && !g.toots[g.sel]) g.sel = id;
    sub = n ? `+${n} ${GAS[id].name}. The tummy plays jazz now.` : 'Tummy too full to keep any of it. Lovely tune though.';
  } else {                                                        // silent but deadly: everyone close, any direction
    audio.sbd(); game.stink(player.pos, 10); rings.add(player.pos.clone(), GAS.cabbage.color, 10, 1.6);
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; puffs.add(here, new THREE.Vector3(Math.cos(a), 0.05, Math.sin(a)).multiplyScalar(4 + Math.random() * 3), { color: GAS.cabbage.color, size: 0.5, grow: 3, life: 1.8, alpha: 0.18, drag: 1.2 }); }
    for (const z of zombies.alive()) {
      const d = z.pos.distanceTo(player.pos); if (d > 10 || (z.state === 'rise' && z.t < 0.7)) continue;
      later(0.3 + d / 9, () => { if (g.mode === 'play' && zombies.gassed(z, 'cabbage', z.pos.clone().sub(player.pos).setY(0).normalize())) game.defeated(z); });
    }
  }
  hud.toast(m.title, sub, pink, 2.8);
}
function openContainer(c) {
  c.setOpen(true); act.reach = 0.35; audio.open(); g.score += 10;
  const p = c.pos.clone().addScaledVector(c.dir, 1.15); city.resolve(p, 0.25);
  if (!c.dog && Math.random() < 0.14) { c.empty = true; hud.toast('EMPTY!', pick(['Just a sad sock.', 'A moth flew out. It looked hungry too.', 'An IOU from the last survivor.']), '#ddd'); return; }
  dropFood(randomFood(), p, c.pos.clone().setY(0.9));
}

// ── Farting ──────────────────────────────────────────────────────────────────
const fwd = (yaw, o = new THREE.Vector3()) => o.set(-Math.sin(yaw), 0, -Math.cos(yaw));
function target(range = 7, cone = 0.6) {
  const f = fwd(player.yaw); let best = null, bs = 1e9;
  for (const z of zombies.list) {
    if (!z.alive || (z.state === 'rise' && z.t < 0.7)) continue;
    const dx = z.pos.x - player.pos.x, dz = z.pos.z - player.pos.z, d = Math.hypot(dx, dz); if (d > range) continue;
    const a = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / (d || 1)))); if (a > (d < 2.2 ? 1.2 : cone)) continue;
    if (!city.clear(player.pos.x, player.pos.z, z.pos.x, z.pos.z)) continue;
    if (d + a * 4 < bs) { bs = d + a * 4; best = z; }
  }
  return best;
}
function tryFart() {
  if (fart || g.cool > 0 || player.eat > 0.35) return;
  if (!g.toots[g.sel]) { const alt = GAS_IDS.find((k) => k !== 'farti' && g.toots[k] > 0); if (alt) g.sel = alt; }
  const id = g.sel, def = GAS[id], z = target(def.range, def.cone + 0.1);
  if (!g.toots[id]) {                                                   // running on fumes: a squeak that only nudges
    g.cool = 1.1; act.empty = 1.3; audio.squeak(); hud.toast('*squeak*', 'Tummy empty! Find something colourful to eat.', '#ddd', 1.6);
    if (z && z.state !== 'lunge') { z.vel.copy(z.pos).sub(player.pos).setY(0).normalize().multiplyScalar(6); zombies.set(z, 'stagger'); }
    return;
  }
  if (id === 'farti') { if (!z) { g.cool = 0.4; hud.toast('SAVE IT!', 'This one deserves an audience. Get a zombie in front of you.', def.color, 2); return; } g.toots.farti--; startSuper(z); return; }
  g.toots[id]--; const dir = z ? z.pos.clone().sub(player.pos).setY(0).normalize() : fwd(player.yaw);
  fart = { id, def, dir, t: 0, yaw: Math.atan2(-dir.x, -dir.z), out: false, hits: [] }; audio.swoosh(); hud.hush();
}
function emitGas(from, dir, color, n, speed, spread = 0.5, size = 0.45) {
  const v = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.copy(dir).multiplyScalar(speed * (0.35 + Math.random() * 0.9)); v.x += (Math.random() - 0.5) * speed * spread; v.y += (Math.random() - 0.35) * speed * spread * 0.45; v.z += (Math.random() - 0.5) * speed * spread; p.copy(from).addScaledVector(dir, Math.random() * 0.7); puffs.add(p, v, { color, size: size * (0.7 + Math.random() * 0.7), grow: 3.2, life: 1.1 + Math.random() * 1.0, alpha: 0.45, drag: 2.0 }); }
}
const SPIN = 0.2, HOLD = 0.5, BACK = 0.26;
function updateFart(dt) {
  const f = fart; f.t += dt;
  player.yaw += Math.atan2(Math.sin(f.yaw - player.yaw), Math.cos(f.yaw - player.yaw)) * (1 - Math.exp(-18 * dt));
  if (!f.out && f.t >= SPIN) {
    f.out = true; act.after = HOLD + BACK + 0.9; audio.fart(f.def.synth); buzz(45); game.shake(0.45); game.stink(player.pos);
    f.from = player.pos.clone().setY(0.95).addScaledVector(f.dir, 0.75); gasLight.color.set(f.def.color); gasLight.position.copy(f.from).addScaledVector(f.dir, 2.5); gasLight.intensity = 22;
    for (const z of zombies.list) {
      if (!z.alive) continue; const dx = z.pos.x - player.pos.x, dz = z.pos.z - player.pos.z, d = Math.hypot(dx, dz), a = Math.acos(Math.max(-1, Math.min(1, (dx * f.dir.x + dz * f.dir.z) / (d || 1))));
      if (d < f.def.range + 0.5 && a < (d < 2.2 ? 1.2 : f.def.cone) && city.clear(player.pos.x, player.pos.z, z.pos.x, z.pos.z)) f.hits.push({ z, at: SPIN + 0.12 + d / 14 });
    }
    f.any = f.hits.length > 0;
  }
  if (f.out && f.t < SPIN + 0.34) emitGas(f.from, f.dir, f.def.color, Math.max(1, Math.round(190 * dt)), 11, f.def.cone);
  f.hits = f.hits.filter((h) => { if (f.t < h.at) return true; const d = h.z.pos.clone().sub(player.pos).setY(0).normalize(); if (zombies.gassed(h.z, f.id, d)) game.defeated(h.z); return false; });
  if (f.t >= SPIN + HOLD + BACK && !f.hits.length) { if (!f.any) hud.toast('WASTED TOOT', pick(['You gassed a lamp post.', 'The pigeons are furious.', 'Nobody was harmed. Sadly.']), f.def.color, 1.6); fart = null; g.cool = 0.15; }
}
const spinAngle = () => { if (!fart) return 0; const t = fart.t; return t < SPIN ? Math.PI * smooth(t / SPIN) : t < SPIN + HOLD ? Math.PI : Math.PI * (1 + smooth((t - SPIN - HOLD) / BACK)); };

// ── THIS. IS. FARTA. ─────────────────────────────────────────────────────────
function startSuper(z) {
  g.mode = 'super'; hud.cinema(true); hud.clearBubbles(); hud.prompt(''); audio.duck(true); hands.visible = false;
  const dir = z.pos.clone().sub(player.pos).setY(0).normalize(), side = new THREE.Vector3(dir.z, 0, -dir.x);
  player.pos.copy(z.pos).addScaledVector(dir, -1.75); city.resolve(player.pos, 0.4); dir.copy(z.pos).sub(player.pos).setY(0).normalize();
  // film from whichever side has more elbow room
  const room = (s) => { for (let d = 1; d < 8; d += 0.4) if (city.isBlocked(player.pos.x + side.x * s * d, player.pos.z + side.z * s * d)) return d - 0.6; return 8; };
  const a = room(1), b = room(-1); if (b > a) side.negate();
  z.state = 'held'; z.lift = 0; z.alive = false; z.yaw = Math.atan2(-dir.x, -dir.z); z.gas = 'farti'; z.dir = dir.clone(); z.rig.pose({}, 1, 99);
  if (!hero) { hero = makeHuman('hero'); scene.add(hero.root); } hero.root.visible = true; dressHero(); dog.root.visible = false;
  sup = { z, dir, side, dist: Math.max(2.4, Math.min(5, Math.max(a, b))), t: 0, did: {}, heroYaw: Math.atan2(dir.x, dir.z) };
}
function updateSuper(dt) {
  const s = sup, z = s.z, at = (k, t) => s.t >= t && !s.did[k] && (s.did[k] = true); s.t += dt; const t = s.t, gold = GAS.farti.color;
  const heroHead = (o) => hero.J.head.getWorldPosition(o).add(new THREE.Vector3(0, 0.8, 0)), zHead = (o) => zombies.headPos(z, o);
  // script
  if (at('mad', 0.25)) { hud.bubble('This... is... MADNESS!', zHead, 1.25); audio.groan(1); }
  if (at('what', 1.6)) { hud.bubble('Madness?', heroHead, 1.0); audio.drum(); }
  if (at('turn', 2.5)) audio.swoosh();
  if (at('fart', 2.85)) { audio.fart(GAS.farti.synth, 1, true); buzz(220); game.shake(0.8); gasLight.color.set(gold); gasLight.position.copy(player.pos).addScaledVector(s.dir, 1).setY(1.4); z.tint.set(gold); z.tintT = 1; hud.bubble('*GAAAASP*', zHead, 1.4); }
  if (t > 2.85 && t < 4.2) { emitGas(player.pos.clone().setY(0.95).addScaledVector(s.dir, 0.45), s.dir, gold, Math.max(1, Math.round(90 * dt)), 5, 0.9, 0.34); gasLight.intensity = 14; shakeK = Math.max(shakeK, 0.25); }
  if (at('back', 4.55)) audio.swoosh();
  if (at('this', 4.95)) { hud.shout('THIS!', '#fff', 1.5, 0.6); audio.drum(); audio.say('This!'); game.shake(0.3); }
  if (at('is', 5.6)) { hud.shout('IS!', '#fff', 1.8, 0.55); audio.drum(); audio.say('Is!'); game.shake(0.4); }
  if (at('farta', 6.25)) { hud.shout('FARTA!!!', gold, 2.6, 2.4); audio.say('Faaartaaaaa!', { pitch: 0, rate: 0.65 }); audio.drum(); }
  if (at('kick', 6.42)) {
    audio.kick(); game.shake(1.3); slow = 0.22; later(0.9, () => { slow = 1; }); g.kicks++;
    const toPit = z.pos.length(), vel = s.dir.clone().multiplyScalar(17).setY(8.5);
    if (toPit < 34 && z.pos.clone().negate().normalize().dot(s.dir) > 0.35) { const T = 1.3; vel.set(-z.pos.x / T, (16 * T) / 2 - 0.6, -z.pos.z / T); z.toPit = true; }    // right into the well
    z.lift = 0.1; zombies.launch(z, vel, 9); game.defeated(z); hud.shout('FARTA!!!', gold, 2.6, 2.4);
    const c = z.pos.clone(); rings.add(c, gold, 15, 1); rings.add(c, 0xffffff, 9, 0.6); puffs.burst(c.clone().setY(1.1), 60, 9, { color: gold, size: 0.8, grow: 3, life: 2.2, alpha: 0.5, drag: 2.4 }); bits.burst(c.clone().setY(1), 50, 7, [gold, '#ffffff', '#ffe28a'], 0.1);
    // everyone nearby goes bowling
    for (const o of zombies.alive()) { const d = o.pos.distanceTo(c); if (d < 15) { const v = o.pos.clone().sub(c).setY(0).normalize().multiplyScalar(13 - d * 0.5).setY(7); o.lift = 0.1; o.gas = 'farti'; o.tint.set(gold); o.tintT = 1; zombies.launch(o, v, 7); game.defeated(o); } }
    hud.shout('FARTA!!!', gold, 2.6, 2.4);
  }
  // hero acting
  let pose = POSE.stand, yaw = s.heroYaw, rate = 11;
  if (t > 2.5 && t < 4.55) { yaw += Math.PI * smooth((t - 2.5) / 0.3); pose = { ...POSE.fart, hipY: -0.14 + (t > 2.85 && t < 4.3 ? Math.sin(t * 55) * 0.02 : 0) }; }
  else if (t >= 4.55 && t < 6.25) { yaw += Math.PI * (1 + smooth((t - 4.55) / 0.35)); pose = t > 5.75 ? POSE.wind : POSE.hero; }
  else if (t >= 6.25 && t < 7.4) { pose = POSE.kick; rate = 26; } else if (t >= 7.4) pose = POSE.hero;
  hero.pose(pose, dt, rate); hero.mouth(t > 4.9 && t < 7.4 ? 3.5 : 1); hero.root.position.copy(player.pos).setY(city.ground(player.pos.x, player.pos.z)); hero.root.rotation.y = yaw;
  if (t > 6.25 && t < 6.6) hero.root.position.addScaledVector(s.dir, 0.35 * smooth((t - 6.25) / 0.17)); else if (t >= 6.6) hero.root.position.addScaledVector(s.dir, 0.35);
  // victim acting
  if (z.state === 'held') {
    const w = Math.sin(t * 13), gasp = t > 3; z.rig.tongue(gasp); z.rig.bulge(gasp ? 1.6 : 0); z.rig.mouth(t < 1.5 ? 1.5 + Math.abs(Math.sin(t * 9)) * 2 : gasp ? 3 : 1);
    z.rig.pose(gasp ? { armL: -0.62, armR: -0.62, armLz: -0.15, armRz: 0.15, elbL: -2.3, elbR: -2.3, elbLz: -0.8, elbRz: 0.8, handLy: 1.5, handRy: -1.5, torso: -0.15 + w * 0.08, torsoZ: w * 0.08, head: -0.3 } : t < 1.5 ? { armL: -1.3 + w * 0.2, armR: -0.4, elbL: -0.7, headZ: w * 0.08, torso: 0.1 } : { armL: -0.2, armR: -0.2, headZ: 0.3 }, dt, 12);
  }
  // camera work, always from the side so everyone can see the form on that kick
  const mid = player.pos.clone().addScaledVector(s.dir, 0.85), cam = camera.position, look = new THREE.Vector3(), D = s.dist;
  if (t < 1.6) { cam.copy(mid).addScaledVector(s.side, D * 0.8).addScaledVector(s.dir, -1.1).setY(1.75); look.copy(z.pos).setY(1.35); }
  else if (t < 2.5) { cam.copy(mid).addScaledVector(s.side, D * 0.42).addScaledVector(s.dir, 0.7 - (t - 1.6) * 0.3).setY(1.5); look.copy(player.pos).setY(1.5); }
  else if (t < 4.95) { cam.copy(mid).addScaledVector(s.side, D).addScaledVector(s.dir, (t - 2.5) * 0.25).setY(1.2); look.copy(mid).setY(1.05); }
  else if (t < 6.2) { cam.copy(mid).addScaledVector(s.side, D * (0.62 - (t - 4.95) * 0.12)).addScaledVector(s.dir, 0.9).setY(0.85); look.copy(player.pos).setY(1.45); }
  else { const u = smooth((t - 6.6) / 1.2); cam.copy(mid).addScaledVector(s.side, D).addScaledVector(s.dir, -u * 1.6).setY(0.8 + u * 0.8); look.copy(mid).addScaledVector(s.dir, u * 5).setY(1.25 + u * 0.4); }
  cam.y += city.ground(player.pos.x, player.pos.z); camera.lookAt(look); camera.fov += ((t < 2.5 ? 48 : 58) - camera.fov) * 0.2; camera.updateProjectionMatrix();
  if (t > 8.7) { g.mode = 'play'; sup = null; hero.root.visible = false; hands.visible = true; hud.cinema(false); audio.duck(false); player.yaw = Math.atan2(-s.dir.x, -s.dir.z); player.pitch = 0; player.iframe = 2; slow = 1; dog.reset(player.pos, player.yaw); }
}

// ── Hats: they pop off when a zombie is gassed. Walk over one to keep it. ────
let hatsOut = [], heroHat = null;
function popHat(z) {
  const h = z.hat; z.hat = null; scene.attach(h.root); h.root.scale.multiplyScalar(1.25);           // a touch bigger, so it's easy to spot
  const vel = new THREE.Vector3((Math.random() - 0.5) * 3, 5 + Math.random() * 2, (Math.random() - 0.5) * 3); if (z.dir) vel.addScaledVector(z.dir, 1.5);
  hatsOut.push({ g: h, vel, spin: new THREE.Vector3(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4), rest: false, t: 0, yaw: Math.random() * 6 });
  if (hatsOut.length > 8) hatsOut.shift().g.dispose();
}
function updateHats(dt) {
  for (const h of hatsOut) {
    const o = h.g.root, gy = city.ground(o.position.x, o.position.z); h.t += dt;
    if (h.g.spin) h.g.spin.rotation.y += dt * (h.rest ? 6 : 20);
    if (!h.rest) {
      h.vel.y -= 14 * dt; o.position.addScaledVector(h.vel, dt); o.rotation.x += h.spin.x * dt; o.rotation.y += h.spin.y * dt; o.rotation.z += h.spin.z * dt;
      const p = o.position.clone(); city.resolve(p, 0.25); o.position.x = p.x; o.position.z = p.z;
      if (o.position.y < gy + 0.05 && h.vel.y < 0) { if (h.vel.y < -3) { h.vel.y *= -0.35; h.vel.x *= 0.5; h.vel.z *= 0.5; h.spin.multiplyScalar(0.4); o.position.y = gy + 0.05; } else { h.rest = true; h.t = 0; } }
    } else {                                                        // settle upright, then bob and turn so it says "take me"
      o.rotation.x = THREE.MathUtils.damp(o.rotation.x, 0, 10, dt); o.rotation.z = THREE.MathUtils.damp(o.rotation.z, 0, 10, dt); h.yaw += dt * 1.2; o.rotation.y = h.yaw;
      o.position.y = gy + 0.12 + Math.sin(h.t * 3) * 0.05;
      if (Math.random() < dt * 3) bits.burst(o.position.clone().setY(gy + 0.4), 1, 1, ['#ffffff'], 0.05);
    }
  }
}
function collectHat(h) {
  hatsOut = hatsOut.filter((o) => o !== h); h.g.dispose(); const id = h.g.id, name = HATS[id].name;
  if (save.hats.includes(id)) { g.score += 100; audio.pickup(false); hud.toast(name, 'Already got one. Still very stylish. +100', '#fff', 2); return; }
  save.hats.push(id); if (!save.hat) save.hat = id; persist(); g.hatsGot++; g.score += 250; audio.pickup(true);
  hud.shout('NEW HAT!', '#fff', 1, 1.2, true); hud.toast(name, `${save.hats.length}/${HAT_IDS.length} on your hat rack. ${save.hat === id ? 'You will wear it for the big kick!' : 'Pick it in the pause menu to wear it for the big kick.'}`, '#fff', 3.2);
}
function dressHero() {
  if (heroHat?.id === save.hat) return; heroHat?.dispose(); heroHat = null;
  if (save.hat) { heroHat = makeHat(save.hat); heroHat.root.position.set(0, 0.66, 0.0); heroHat.root.rotation.set(-0.12, 0, 0.1); hero.J.head.add(heroHat.root); }
}
function renderRack() {
  for (const el of document.querySelectorAll('.hatrack')) {
    el.innerHTML = ''; const h = document.createElement('p'); h.className = 'rackhead'; h.textContent = `HAT RACK ${save.hats.length}/${HAT_IDS.length}`; el.append(h);
    const sub = document.createElement('span'); sub.textContent = save.hats.length ? 'Pick one to wear for the big kick' : 'Gas a zombie in a hat, then grab the hat'; h.append(sub);
    const chip = (label, id, on, locked) => { const b = document.createElement('button'); b.textContent = label; b.className = 'chip' + (on ? ' on' : '') + (locked ? ' locked' : ''); b.disabled = locked; if (!locked) b.onclick = (e) => { save.hat = id; persist(); renderRack(); e.target.blur(); }; el.append(b); };
    chip('No hat', null, !save.hat, false);
    for (const id of HAT_IDS) save.hats.includes(id) ? chip(HATS[id].name, id, save.hat === id, false) : chip('???', id, false, true);
  }
}

// ── Flow of a run ────────────────────────────────────────────────────────────
const quota = (d) => 5 + d * 3, crowd = (d) => Math.min(13, 3 + Math.floor(d * 1.5));
function newDay(first) {
  if (!first) g.day++;
  g.left = g.toSpawn = quota(g.day); g.spawnT = first ? 3.5 : 2; restock(); audio.day(); grade.uniforms.ink.value.copy(INKS[(g.day - 1) % INKS.length]);
  hud.shout('DAY ' + g.day, '#fff', 1.6, 1.8);
  hud.toast(...(first ? ['FIND FOOD. MAKE GAS.', 'If it has colour, it has gas. Follow the golden beam!'] : g.day === 2 ? ['NEW ZOMBIES', 'Joggers are fast. Nose pegs block cabbage gas.'] : g.day === 3 ? ['CHONKS ARE HERE', 'Big fellas need two toots.'] : ['RESTOCKED', 'More zombies. More snacks. More regret.']), '#fff', 4.5);
}
function start() {
  zombies.clear(); radio.reset(); for (const h of hatsOut) h.g.dispose(); hatsOut = []; for (const f of foods.slice()) removeFood(f); timers = []; fart = sup = null; slow = 1; shakeK = 0; puffs.list.length = 0;
  Object.assign(g, { mode: 'play', day: 1, score: 0, hearts: 5, hunger: 85, toots: { beans: 2, cabbage: 1, cheese: 0, prunes: 0, farti: 0 }, sel: 'beans', breakT: 0, cool: 0, combo: 0, comboT: 0, starve: 0, gassed: 0, kicks: 0, tins: 0, hatsGot: 0, dogTip: false, time: 0 });
  player.pos.set(6, 0, 14); player.yaw = 0.35; player.pitch = 0; player.iframe = 0; player.eat = 0; player.knock.set(0, 0, 0); city.flow(6, 14);
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('pause').classList.add('hidden'); hud.show(true); hud.cinema(false); hands.visible = true; input.active = true; input.lock(); phoneScreen(); audio.start(); audio.duck(false);
  dog.reset(player.pos, player.yaw); for (const c of containers) { c.dog = false; c.empty = false; }
  newDay(true); renderer.setRenderTarget(null); renderer.compile(scene, mirCam);       // the day's fresh snacks, as the mirror will see them
  later(7, () => { if (g.mode === 'play') { hud.toast(`A STRAY DOG!`, `${DOG_NAME} has decided you are their human. ${DOG_NAME} can sniff out food.`, '#fff', 4); audio.bark(); dog.say('Woof!'); } });
}
function pickGas(id) { if (g.toots[id]) g.sel = id; else hud.toast('NONE LEFT', `Find more ${GAS[id].name}`, GAS[id].color, 1.2); }
// On phones: go fullscreen and hold landscape where the browser allows it (Android; iPhones use Add to Home Screen instead)
function phoneScreen() {
  if (!MOBILE || document.fullscreenElement || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
}
function pause() { if (g.mode !== 'play') return; g.mode = 'pause'; input.active = false; input.unlock(); $('pause').classList.remove('hidden'); audio.duck(true); audio.hush(); renderRack(); }
function resume() { if (g.mode !== 'pause') return; g.mode = 'play'; input.active = true; $('pause').classList.add('hidden'); input.lock(); phoneScreen(); audio.duck(false); }
input.onUnlock = pause;
const RANKS = [[0, 'Rookie Tooter'], [1500, 'Apprentice Parper'], [4000, 'Captain Cabbage'], [8000, 'Baron von Bean'], [15000, 'Duchess or Duke of Dutch Ovens'], [28000, 'Grand Wizard of Wind'], [50000, 'SUPREME RULER OF FARTA']];
function gameOver(how) {
  g.mode = 'over'; radio.stop(); input.active = false; input.unlock(); audio.over(); audio.duck(true); hud.prompt(''); fart = null;
  const rec = g.score > save.best; if (rec) save.best = g.score; save.bestDay = Math.max(save.bestDay, g.day); persist();
  $('o-title').textContent = how; $('o-why').textContent = how === 'NIBBLED' ? 'The zombies got a taste of you. They said "needs salt".' : 'Your tummy finally went quiet. Too quiet.';
  $('o-rank').textContent = RANKS.filter((r) => g.score >= r[0]).pop()[1]; $('o-score').textContent = g.score.toLocaleString('en-US'); $('o-stats').textContent = `Day ${g.day} · ${g.gassed} zombies gassed · ${g.kicks} kicked · ${save.hats.length}/${HAT_IDS.length} hats · ${rec ? 'NEW BEST!' : 'best ' + save.best.toLocaleString('en-US')}`;
  setTimeout(() => { $('over').classList.remove('hidden'); $('menu-best').textContent = save.best.toLocaleString('en-US'); }, 900);
}
const cycle = (d) => { const have = GAS_IDS.filter((k) => g.toots[k] > 0); if (!have.length) return; let i = have.indexOf(g.sel); i = i < 0 ? 0 : (i + d + have.length) % have.length; g.sel = have[i]; };

// ── Per-frame ────────────────────────────────────────────────────────────────
function updatePlay(dt) {
  g.time += dt; g.cool -= dt; g.comboT -= dt; player.iframe -= dt; player.eat -= dt;
  if (input.pressed('Escape') || input.pressed('KeyP')) { pause(); return; }
  // look + move
  const l = input.look(), w = input.wheel(); player.yaw -= l.dx * 0.0022; player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - l.dy * 0.0022)); if (w) cycle(Math.sign(w)); if (input.pressed('Next')) cycle(1);
  GAS_IDS.forEach((id, i) => { if (input.pressed('Digit' + (i + 1))) pickGas(id); });
  const a = input.axis(), run = input.run() && a.y > 0, sp = (run ? 6.4 : 4.1) * (fart ? 0.45 : 1), c = Math.cos(player.yaw), s = Math.sin(player.yaw);
  player.pos.x += ((a.x * c - a.y * s) * sp + player.knock.x) * dt; player.pos.z += ((-a.x * s - a.y * c) * sp + player.knock.z) * dt; player.knock.multiplyScalar(Math.exp(-6 * dt)); city.resolve(player.pos, 0.4);
  const mv = Math.hypot(a.x, a.y); player.bob += dt * mv * (run ? 12 : 8.5);
  // hunger
  g.hunger = Math.max(0, g.hunger - dt * (run ? 0.85 : 0.5)); if (g.hunger <= 0) { g.starve += dt; if (g.starve > 8) { g.starve = 0; g.hearts--; audio.rumble(); hud.flash('ouch'); hud.toast('SO HUNGRY', 'Eat something! Anything!', '#fff'); if (g.hearts <= 0) { gameOver('STARVED'); return; } } } else g.starve = 0;
  // spawning + day turnover
  if (g.breakT > 0) { if ((g.breakT -= dt) <= 0) newDay(false); } else if (g.toSpawn > 0 && (g.spawnT -= dt) <= 0 && zombies.alive().length < crowd(g.day)) { if (zombies.spawn(g.day)) g.toSpawn--; g.spawnT = Math.max(0.8, 3.2 - g.day * 0.3) * (0.6 + Math.random() * 0.8); }
  // nearest thing to use
  let use = null, ud = 2.8; const f = fwd(player.yaw), facing = (p) => { const x = p.x - player.pos.x, z = p.z - player.pos.z, d = Math.hypot(x, z); return d < 1 || (x * f.x + z * f.z) / d > 0.35 ? d : 99; };
  for (const q of foods) { const d = facing(q.pos) - 0.4; if (d < ud && q.t > 0.3) { ud = d; use = q; } } if (!use) for (const q of containers) if (!q.isOpen) { const d = facing(q.pos); if (d < ud) { ud = d; use = q; } }
  const def = GAS[g.sel], z = target(def.range, def.cone); hud.reticle(!!z && g.toots[g.sel] > 0, def.color);
  const K = input.isTouch ? 'EAT' : 'E';
  if (use) hud.prompt(use.id ? `[${K}]  Eat ${info(use.id).name}` : `[${K}]  Search the ${use.name}`); else if (z && g.toots[g.sel] && !fart) hud.prompt(input.isTouch ? 'FART!' : g.sel === 'farti' ? '[CLICK]  UNLEASH FARTA' : '[CLICK]  TURN AND TOOT', true); else hud.prompt('');
  if (input.pressed('Use') && use && !fart) (use.id ? eat : openContainer)(use);
  for (const h of hatsOut) if (h.rest && h.t > 0.5 && Math.hypot(h.g.root.position.x - player.pos.x, h.g.root.position.z - player.pos.z) < 1.4) collectHat(h);
  if (input.pressed('Fart') || (save.auto && z && g.sel !== 'farti' && g.toots[g.sel] && z.pos.distanceTo(player.pos) < 4.5)) tryFart();
  if (fart) updateFart(dt);
}
function updateCamera(dt) {
  if (g.mode === 'super') { /* directed in updateSuper */ }
  else if (g.mode === 'menu') { const t = performance.now() / 1000; camera.position.set(Math.sin(t * 0.05) * 15, 4.5, Math.cos(t * 0.05) * 15); camera.lookAt(0, 4, 0); }
  else {
    const spin = save.spin ? spinAngle() : 0, sq = fart && fart.t > SPIN && fart.t < SPIN + HOLD ? 1 : 0;
    camera.position.set(player.pos.x, EYE + city.ground(player.pos.x, player.pos.z) + Math.sin(player.bob * 2) * 0.035 - sq * 0.16, player.pos.z);
    camera.rotation.set(player.pitch * (1 - Math.min(1, spin)) - sq * 0.12, player.yaw + spin, Math.sin(player.bob) * 0.006); camera.fov += ((input.run() && input.axis().y > 0 ? 79 : 72) - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix();
  }
  shakeK *= Math.exp(-4.5 * dt); if (shakeK > 0.01) { camera.position.x += (Math.random() - 0.5) * shakeK * 0.12; camera.position.y += (Math.random() - 0.5) * shakeK * 0.12; camera.rotation.z += (Math.random() - 0.5) * shakeK * 0.05; }
  // hands
  if (g.mode !== 'play') return;
  act.after -= dt; act.empty -= dt; act.hurt -= dt; act.reach -= dt; const ax = input.axis();
  Object.assign(act, { bob: player.bob, move: Math.hypot(ax.x, ax.y), run: input.run() && ax.y > 0, eat: player.eat, fart: !fart ? null : fart.t < SPIN ? 'wind' : fart.t < SPIN + HOLD ? 'push' : null, full: tummy() >= MAX_TOOTS });
  fp.update(dt, act);
}
function update(raw) {
  raw = Math.min(raw, 0.05); const dt = raw * slow;
  if (g.mode === 'pause') return;
  for (const t of timers) t.t -= raw; const due = timers.filter((t) => t.t <= 0); timers = timers.filter((t) => t.t > 0); for (const t of due) t.fn();
  if (g.mode === 'play') updatePlay(raw); if (g.mode === 'super') updateSuper(sup && sup.t > 6.42 ? raw * Math.max(slow, 0.6) : raw);
  if (g.mode === 'play' || g.mode === 'over') zombies.update(dt);
  else if (g.mode === 'super') { const v = zombies.list; for (const z of v) if (z.state === 'held' || !z.alive) { const real = z.state !== 'held'; if (real) { z.t += dt; zombies[z.state](z, dt); } z.tintK += (z.tintT * 0.5 - z.tintK) * Math.min(1, dt * 5); z.rig.tint(z.tint, z.tintK); zombies.place(z); z.rig.root.position.y += z.lift || 0; } zombies.list = v.filter((z) => { if (z.gone) z.rig.dispose(); return !z.gone; }); }
  radio.update(raw); if (g.mode === 'play') dog.update(dt, containers); updateHats(dt); updateCamera(raw); camera.updateMatrixWorld(); updateBlobs();
  for (const f of foods) { f.t += dt; f.gr.visible = g.mode !== 'super' || f.pos.distanceTo(player.pos) > 7;   // keep snacks out of the kick shot
    const u = Math.min(1, f.t / 0.5); if (f.from) f.gr.position.lerpVectors(f.from, f.pos, u); else f.gr.position.copy(f.pos); const gy = city.ground(f.pos.x, f.pos.z); f.gr.position.y = gy + (f.from ? Math.sin(u * Math.PI) * 0.9 + 0.8 * (1 - u) : 0); f.m.position.y = 0.5 + Math.sin(f.t * 2.5) * 0.07; f.m.rotation.y = f.t * 1.3; f.halo.position.y = 0.04; f.halo.scale.setScalar(1 + Math.sin(f.t * 4) * 0.12); }
  for (const c of containers) { c.k += ((c.isOpen ? 1 : 0) - c.k) * Math.min(1, dt * 9); c.lid.rotation[c.axis] = c.k * c.open; if (c.q.visible) { const d = c.pos.distanceTo(player.pos); c.q.material.opacity = Math.max(0, Math.min(1, (24 - d) / 8)); c.q.position.y += Math.sin(performance.now() / 300 + c.pos.x) * 0.0015; } }
  puffs.update(dt); bits.update(dt); rings.update(dt); ash(dt, camera.position); beam.material.uniforms.t.value += dt; gasLight.intensity *= Math.exp(-2.5 * dt);
  const anchor = g.mode === 'menu' ? scene.position : player.pos; sun.target.position.copy(anchor); sun.position.copy(anchor).add(SUN); disc.position.copy(camera.position).addScaledVector(SUN, 4.2).add(new THREE.Vector3(0, -90, 0)); disc.lookAt(camera.position);
  // how deep in your own cloud are you? (a faint coloured haze at the screen edge)
  grade.uniforms.t.value = (grade.uniforms.t.value + raw) % 10; const tgt = fart && fart.out ? 0.35 : 0; grade.uniforms.pulse.value += (tgt - grade.uniforms.pulse.value) * Math.min(1, raw * 6); if (fart) grade.uniforms.gasCol.value.set(fart.def.color).convertLinearToSRGB();
  if (g.mode !== 'menu') { hud.state(g); const gold = foods.find((f) => f.id === 'farti'); hud.locate(g.mode === 'play' && gold ? gold.pos : null, player.pos); } hud.update(raw);
}

// ── Rear-view mirror: a second look at the victim while your back is turned ──
const mirCam = new THREE.PerspectiveCamera(46, 2.4, 0.1, 120);
function render() {
  composer.render();
  const on = fart && save.spin && save.mirror && g.mode === 'play' && fart.t > SPIN * 0.8 && fart.t < SPIN + HOLD + 0.05; $('mirror').classList.toggle('on', !!on); if (!on) return;
  const r = $('mirrorglass').getBoundingClientRect(); mirCam.aspect = r.width / r.height; mirCam.updateProjectionMatrix();
  mirCam.position.set(player.pos.x, 1.6, player.pos.z).addScaledVector(fart.dir, 0.2); mirCam.lookAt(player.pos.x + fart.dir.x * 5, 1.15, player.pos.z + fart.dir.z * 5);
  const ink = grade.uniforms.ink.value; FOG.multiply(ink); scene.fog.color.copy(FOG); hemi.color.copy(ink); sun.color.copy(ink);              // the mirror skips the grade, so tint the light instead
  hands.visible = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(null); renderer.setScissorTest(true);
  const y = innerHeight - r.bottom; renderer.setViewport(r.left, y, r.width, r.height); renderer.setScissor(r.left, y, r.width, r.height); renderer.render(scene, mirCam);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.shadowMap.autoUpdate = true; hands.visible = true; FOG.setRGB(0.5, 0.5, 0.5); scene.fog.color.copy(FOG); hemi.color.set(0xffffff); sun.color.set(0xffffff);
}

// ── Menus ────────────────────────────────────────────────────────────────────
for (const id of GAS_IDS) { const d = document.createElement('div'); d.className = 'food'; d.style.setProperty('--g', GAS[id].color); const b = document.createElement('b'), s = document.createElement('span'); b.textContent = GAS[id].name; s.textContent = GAS[id].blurb; d.append(b, s); $('foods').append(d); }
{ const t = SAFE.tin, d = document.createElement('div'); d.className = 'food'; d.style.setProperty('--g', t.color); const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t.name; s.textContent = t.blurb; d.append(b, s); $('foods').append(d); }
for (const [id, k] of [['opt-spin', 'spin'], ['opt-mirror', 'mirror'], ['opt-auto', 'auto']]) { $(id).checked = save[k]; $(id).onchange = (e) => { save[k] = e.target.checked; persist(); e.target.blur(); }; }
renderRack(); $('menu-best').textContent = save.best.toLocaleString('en-US'); $('start').onclick = start; $('again').onclick = start; $('resume').onclick = resume; $('quit').onclick = () => location.reload();
const mute = () => { const m = audio.toggleMute(); $('mute').textContent = m ? 'Sound: off' : 'Sound: on'; return m; };
addEventListener('keydown', (e) => { if (e.code === 'KeyM') hud.toast(mute() ? 'MUTED' : 'SOUND ON', '', '#fff', 1); });
$('mute').onclick = mute;
$('slots').addEventListener('pointerdown', (e) => { const el = e.target.closest('.slot'); if (el && g.mode === 'play') { e.preventDefault(); pickGas(GAS_IDS[[...el.parentNode.children].indexOf(el)]); } });
matchMedia('(orientation: portrait) and (max-width: 600px)').addEventListener?.('change', (e) => { if (e.matches && MOBILE) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
if (input.isTouch) document.body.classList.add('is-touch');

let last = performance.now();
function frame(now) { requestAnimationFrame(frame); const dt = (now - last) / 1000; last = now; input.begin(); tuneRes(dt); if (g.mode === 'pause' && (input.pressed('Escape') || input.pressed('KeyP'))) resume(); else update(dt); render(); input.end(); }
dog.reset(player.pos, 0.35); dog.update(0.5, []); resize(); restock(); update(0.016); render();
// Build the mirror's shaders now. It draws straight to the screen, which needs its own set, and building
// them mid-game froze phones for a second or two on the very first fart.
// Gas rings and debris only appear mid-fart too, so draw them once behind the loading screen.
{ const keep = new THREE.Mesh(rings.geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); keep.position.y = -40; scene.add(keep);   // stays, so its shader does too
  bits.mesh.count = 1; composer.render();
  const ink = grade.uniforms.ink.value; hemi.color.copy(ink); sun.color.copy(ink); renderer.setRenderTarget(null); renderer.compile(scene, mirCam); hemi.color.set(0xffffff); sun.color.set(0xffffff);
  bits.mesh.count = 0; } $('loading').classList.add('hidden'); requestAnimationFrame(frame);

// Console / test handle:  farta.give('farti'), farta.spawn('chonk'), farta.g.hearts = 5
window.farta = {
  g, player, zombies, city, foods: () => foods, containers, camera, scene, start, tryFart, eat, openContainer, mystery, radio, dropFood, dog, hats: () => hatsOut, popHat, makeHat, update, render, input, renderer, save: () => save, PITCH,
  get fart() { return fart; }, get sup() { return sup; },
  give: (id, n = 1) => { g.toots[id] += n; g.sel = id; },
  spawn: (kind, dist = 4) => { const f = fwd(player.yaw), z = zombies.spawn(g.day, player.pos.clone().addScaledVector(f, dist), kind); z.t = 1.3; return z; },
};
