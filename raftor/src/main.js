import * as THREE from 'three';
import { RIVERS, course } from './rivers.js';
import { River } from './river.js';
import { Raft } from './physics.js';
import { World } from './world.js';
import { makeWater } from './water.js';
import { Cockpit } from './cockpit.js';
import { Rider } from './rider.js';
import { Spray, Post } from './fx.js';
import { MOODS, withMood, Rain, Lightning, Birds } from './mood.js';
import { Chart, touchControls } from './hud.js';
import { Sound } from './audio.js';
import { U, loadTex } from './gfx.js';
import { clamp, damp, lerp, sm } from './util.js';

const $ = id => document.getElementById(id), body = document.body, qs = new URLSearchParams(location.search);
const TIERS = {
  low: { low: true, view: 400, veg: .62, aniso: 2, samples: 0, shadow: 0, spray: 900, max: .8, px: .8, cube: 5, rain: 1000 },
  medium: { low: false, view: 540, veg: .85, aniso: 4, samples: 2, shadow: 1024, spray: 1800, max: 1, px: 1, cube: 2, rain: 2400 },
  high: { low: false, view: 680, veg: 1, aniso: 8, samples: 4, shadow: 2048, spray: 3200, max: 1.5, px: 1.5, cube: 1, rain: 4200 },
};
const canvas = $('view'); let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch (e) { body.dataset.state = 'nogl'; throw e; }
renderer.shadowMap.type = THREE.PCFShadowMap;
function autoTier() {
  const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), s = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|intel.*(hd|hsw|haswell|uhd)|mali|adreno|powervr/i.test(s)) return 'low'; if (/nvidia|geforce|rtx|radeon.*(rx|pro)|apple m/i.test(s)) return 'high'; return 'medium';
}
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches || qs.has('touch');

const LEVELS = { beginner: 'Beginner', expert: 'Expert' };
const camera = new THREE.PerspectiveCamera(76, 1, .06, 2600); camera.layers.enable(1);
const sound = new Sound(), keys = new Set(), touch = { f: 0, turn: 0, lean: 0, act: 0, clear() { } }, chart = new Chart($('chart'));
const G = window.raftor = { state: 'menu', river: null, scale: .7, look: { yaw: 0, pitch: -.17 }, fps: 0, view: store.get('raftor-view') === 'chase' ? 'chase' : 'first', vk: 0, zoom: 5.4, cyaw: 0 };
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), a = V(), b = V(), eye = V(), cp = V(), Yq = Q(), Lq = Q(), Tq = Q(), Cq = Q(), M4 = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0), smp = {};
const PITCH = -.17; G.jo = V(); G.jv = V(); G.sunS = V();
const setState = s => { G.state = s; body.dataset.state = s; };
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));

// ---- loading -------------------------------------------------------------------------------
async function load(id) {
  if (G.state === 'load') return; const level = G.level, mood = G.mood; setState('load'); $('loadName').textContent = RIVERS[id].name; $('loadLevel').textContent = `${LEVELS[level]}, ${MOODS[mood].toLowerCase()}.`;
  const prog = p => { $('bar').style.transform = `scaleX(${p})`; }; prog(.02); dispose();
  try {
    const want = $('quality').value, tier = G.tier = want === 'auto' ? autoTier() : want, q = G.q = { ...TIERS[tier] }; G.scale = Math.min(q.max, q.low ? .55 : .85); await wait();
    const cfg = withMood(course(id, level), mood), river = G.river = new River(cfg), scene = G.scene = new THREE.Scene(); await wait();
    const world = G.world = new World(river, scene, q); await world.build(p => prog(.05 + p * .75));
    G.raft = new Raft(river); const c = G.raft.p;
    G.cubeRT = new THREE.WebGLCubeRenderTarget(q.low ? 96 : 192, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); G.cube = new THREE.CubeCamera(.5, 1800, G.cubeRT); scene.add(G.cube);
    G.water = await makeWater(river, world, q, G.cubeRT.texture); G.water.layers.set(1); scene.add(G.water); prog(.88); await wait();
    const cock = G.cock = new Cockpit(q), rider = G.rider = new Rider(); await Promise.all([cock.build(), rider.build()]); for (const g of [cock.g, rider.g]) { g.traverse(o => o.layers.set(1)); scene.add(g); }
    G.spray = new Spray(q.spray, await loadTex('textures/splash.webp', { rep: false, aniso: 1 })); G.rain = cfg.rain ? new Rain(q.rain) : null; for (const o of [G.spray, G.rain]) if (o) { o.m.layers.set(1); scene.add(o.m); }
    G.bolts = cfg.bolts ? new Lightning(scene, cfg, p => sound.thunder(p), (...v) => world.horizon(...v)) : null; G.birds = cfg.birds ? new Birds(river, cfg.seed) : null; if (G.birds) scene.add(G.birds.m);
    U.uFlash.value = 0; U.uCam.value.copy(c); world.update(G.raft.s, c); G.cube.position.set(c.x, c.y + 1.6, c.z); G.cube.update(renderer, scene); const pm = new THREE.PMREMGenerator(renderer); G.env = pm.fromCubemap(G.cubeRT.texture); scene.environment = G.env.texture; pm.dispose();
    const top = Math.max(...cfg.sun), sun = G.sun = new THREE.DirectionalLight(new THREE.Color(cfg.sun[0] / top, cfg.sun[1] / top, cfg.sun[2] / top), 1); G.sunI = top * Math.PI * .8; sun.layers.enable(1); scene.add(sun, sun.target); G.vis = 1;
    renderer.shadowMap.enabled = !!q.shadow; if (q.shadow) { sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); const s = sun.shadow.camera; s.left = s.bottom = -2.4; s.right = s.top = 2.4; s.near = 1; s.far = 16; s.layers.enable(1); sun.shadow.bias = -.0006; sun.shadow.normalBias = .012; }
    const P = G.post = new Post(renderer, q.samples), u = P.u; P.thr = cfg.thr; u.uExp.value = cfg.exposure; u.uWC.value.set(...cfg.scatter).multiplyScalar(1.1); u.uSharp.value = q.low ? .3 : .13; u.uBloom.value = cfg.bloom; u.uTintS.value.set(...cfg.tintS); u.uTintH.value.set(...cfg.tintH); u.uSat.value = cfg.sat; u.uVig.value = cfg.vig; sound.storm = !!cfg.rain; resize(); prog(.95); await wait();
    begin(); G.vk = 1; frame(0); prog(1); await wait(); $('readyName').textContent = cfg.name; $('readyLevel').textContent = `${LEVELS[level]}, ${MOODS[mood].toLowerCase()}`; $('readyPlace').textContent = cfg.place; $('readyFeel').textContent = cfg.feel; setState('ready'); $('go').focus({ preventScroll: true });
  } catch (e) { console.error(e); $('err').textContent = `The river did not load (${e.message || e}). Check your connection and try again.`; dispose(); setState('menu'); }
}
function dispose() {
  if (!G.scene) return; G.scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const k in m.uniforms || {}) { const t = m.uniforms[k].value; if (t?.isTexture) t.dispose(); } for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } });
  G.cubeRT?.dispose(); G.env?.dispose(); G.post?.dispose(); G.post = null; G.scene = null;
}
const wait = () => new Promise(r => setTimeout(r, 20));
function begin(s = 12) {
  G.raft.reset(s); G.raft.ev.length = 0; Object.assign(G, { side: .4, time: 0, wet: 0, cur: -1, mode: 'raft', camQ: null, chP: null, shake: 0, und: 0, top: 0, hits: 0, pud: 0, lift: 0, last: null }); G.look.yaw = 0; G.look.pitch = PITCH; G.jo.set(0, 0, 0); G.jv.set(0, 0, 0); G.cyaw = Math.atan2(-G.raft.fwd.x, -G.raft.fwd.z);
  G.log = G.river.cfg.rapids.map(r => ({ name: r.name, at: r.at, end: r.at + r.L + 25, swam: false, seen: false })); for (const p of G.water.material.uniforms.uPud.value) p.z = 9; G.world.last = -1e9; showRapid(null); tip('');
}
function retry() { const r = G.last; if (!r) return begin(); const k = { time: G.time, top: G.top, hits: G.hits, log: G.log, last: r }, n = G.raft.swims; begin(Math.max(12, r.at - 40)); Object.assign(G, k); G.raft.swims = n; }

// ---- input ---------------------------------------------------------------------------------
const GAME = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
function setView(v) { if (v === G.view) return; G.view = v; store.set('raftor-view', v); const swim = G.raft && G.raft.mode !== 'raft'; G.look.pitch = PITCH; G.look.yaw = v === 'first' && swim ? G.worldYaw || 0 : 0; }
const swapView = () => setView(G.view === 'chase' ? 'first' : 'chase');
function showChart(on) { G.chart = on; store.set('raftor-chart', on ? '1' : '0'); $('dash').hidden = !on; }
function rescue() { if (G.state === 'play' && canRescue() && G.raft.rescue()) { sound.splash(.5); tip(''); } }
const canRescue = () => { const r = G.raft; return r.mode === 'swim' ? r.swimT > 1.5 : r.mode === 'raft' && (r.stuck > 2 || r.surfT > 2.5); };
addEventListener('keydown', e => {
  if (G.state === 'play' && GAME.has(e.code)) { e.preventDefault(); keys.add(e.code); } if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code, play = G.state === 'play';
  if (k === 'KeyM' && sound.c) sound.muted = !sound.muted; if (play && k === 'KeyC') { G.look.yaw = G.raft.mode === 'raft' || G.view === 'chase' ? 0 : G.look.yaw; G.look.pitch = PITCH; } if (play && k === 'KeyV') swapView(); if (play && k === 'KeyH') showChart(!G.chart); if (play && k === 'KeyR') rescue();
  if ((k === 'KeyP' || k === 'Escape') && play) pause(); else if (k === 'KeyP' && G.state === 'pause') resume();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); touch.clear(); if (G.state === 'play' && !qs.has('auto')) pause(); });
const lock = () => { if (coarse) return; try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => { }); } catch { /* drag still works */ } };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.locked && G.state === 'play') pause(); G.locked = !!document.pointerLockElement; });
let drag = null, lx = 0, ly = 0; canvas.addEventListener('pointerdown', e => { if (drag !== null) return; drag = e.pointerId; lx = e.clientX; ly = e.clientY; if (G.state === 'play') lock(); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === drag) drag = null; });
addEventListener('pointermove', e => {
  if (G.state !== 'play' || !(G.locked || drag === e.pointerId)) return; const dx = G.locked ? e.movementX : e.clientX - lx, dy = G.locked ? e.movementY : e.clientY - ly; lx = e.clientX; ly = e.clientY; const k = e.pointerType === 'touch' ? .0052 : .0021;
  G.look.yaw -= clamp(dx, -90, 90) * k; G.look.pitch = clamp(G.look.pitch - clamp(dy, -90, 90) * k, -1.15, .95); if (G.mode === 'raft' && G.view === 'first') G.look.yaw = clamp(G.look.yaw, -2.5, 2.5);
});
canvas.addEventListener('wheel', e => { if (G.state === 'play' && G.view === 'chase') { e.preventDefault(); G.zoom = clamp(G.zoom * Math.exp(clamp(e.deltaY, -100, 100) * .0016), 3.2, 14); } }, { passive: false });
const K = (...k) => k.some(x => keys.has(x)) ? 1 : 0;
function pause() { setState('pause'); keys.clear(); touch.clear(); $('retry').textContent = G.last ? `Back to ${G.last.name}` : ''; $('retry').hidden = !G.last; if (document.pointerLockElement) document.exitPointerLock(); }
function resume() { setState('play'); lock(); last = performance.now(); canvas.focus(); }
function toMenu() { if (document.pointerLockElement) document.exitPointerLock(); setState('menu'); }

// ---- on-river text -------------------------------------------------------------------------
function brief(r) { const riv = G.river, hs = r.holes.map(([u]) => riv.holes.find(h => Math.abs(h.s - r.at - u) < .1)).filter(Boolean).map(h => h.n < riv.at(riv.line, h.s) ? 'left' : 'right'); const side = { left: 'right', right: 'left' }; if (!hs.length) return 'Big waves. Point the bow straight at them.'; if (hs.length === 1) return `Hole on the ${hs[0]}. Keep ${side[hs[0]]}.`; return hs[0] === hs[1] ? `Two holes on the ${hs[0]}. Keep ${side[hs[0]]}.` : `Hole on the ${hs[0]}, then one on the ${hs[1]}.`; }
let rt0; function showRapid(r) { clearTimeout(rt0); if (!r) { $('rapid').classList.remove('on'); return; } $('rapidName').textContent = r.name; $('rapidNote').textContent = brief(r); $('rapid').classList.add('on'); rt0 = setTimeout(() => $('rapid').classList.remove('on'), 6500); }
let tipT = ''; function tip(t, p = 0) { if (t !== tipT) { tipT = t; $('tip').textContent = t; $('tipBox').classList.toggle('on', !!t); } $('hold').style.transform = `scaleX(${p})`; }
const W = coarse ? 'Push the stick up' : 'Hold W', kmh = v => Math.round(v * 3.6);
function dash(force) {
  if (!G.chart || (!force && (fc % 6))) return; const { raft, river } = G, r = river.cfg.rapids, i = r.findIndex(x => raft.s < x.at + x.L + 10); chart.draw(river, raft, river.cfg.level !== 'expert'); $('spd').textContent = kmh(raft.v.length());
  const n = r[i]; const [t1, t2] = !n ? ['Take-out', `in ${Math.max(0, Math.round((river.len - raft.s) / 5) * 5)} m`] : raft.s > n.at - 8 ? [n.name, `${i + 1} of ${r.length}`] : [n.name, `in ${Math.max(5, Math.round((n.at - raft.s) / 5) * 5)} m`]; $('nxt').textContent = t1; $('dst').textContent = t2;
}
function finish() {
  const s = G.raft.swims; setState('end'); if (document.pointerLockElement) document.exitPointerLock(); $('endTitle').textContent = `You ran the ${G.river.cfg.name}`; $('endLevel').textContent = `${LEVELS[G.river.cfg.level]}, ${MOODS[G.river.cfg.mood].toLowerCase()}`; const x = Math.round(G.time);
  $('endStat').textContent = `${Math.floor(x / 60)} min ${x % 60} s on the water, up to ${kmh(G.top)} km/h, ${G.hits} ${G.hits === 1 ? 'rock' : 'rocks'} hit. ${s === 0 ? 'You never left the raft.' : s === 1 ? 'You swam once.' : `You swam ${s} times.`}`;
  $('endList').replaceChildren(...G.log.map(l => { const li = document.createElement('li'), n = document.createElement('span'), r = document.createElement('span'); n.textContent = l.name; r.textContent = l.swam ? 'Swam' : 'Clean'; if (l.swam) li.className = 'swam'; li.append(n, r); return li; }));
}

// ---- frame ---------------------------------------------------------------------------------
function resize() { if (!G.post) return; const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, G.q.px); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; const S = G.scale; G.post.size(Math.max(2, Math.round(w * S)), Math.max(2, Math.round(h * S))); lens(); }
function lens() { const tall = innerWidth < innerHeight, f = lerp((tall ? 90 : 76) + (calm ? 0 : 5 * sm(5, 11, G.spd || 0)), tall ? 78 : 58, sm(0, 1, G.vk)); camera.fov = f; camera.updateProjectionMatrix(); G.spray.m.material.uniforms.uH.value = innerHeight * G.scale / Math.tan(f * Math.PI / 360) * .5; }
addEventListener('resize', resize);
let acc = 0, nf = 0, face = 0, fc = 0;
function adapt(dt) { acc += dt; if (++nf < 40) return; const m = acc / nf; acc = nf = 0; G.fps = 1 / m; const S = G.scale; if (m > 1 / 42) G.scale = Math.max(.36, S * clamp(Math.sqrt(1 / 48 / m), .8, .95)); else if (m < 1 / 56) G.scale = Math.min(G.q.max, S * 1.06); if (Math.abs(G.scale - S) > .01) resize(); }

function events(raft) {
  const P = raft.p, f = raft.fwd, S = G.spray, low = G.q.low; for (const [t, x, nx, nz] of raft.ev) {
    if (t === 'slam') { const p = clamp(x * .95, 1.4, 5); for (const k of [-.6, 0, .6]) { a.set(k * 1.5, .1, -1.6 + Math.abs(k) * .5).applyQuaternion(raft.q).add(P); S.burst(a.x, a.y, a.z, raft.v.x * .75 - f.x * p * .35 - f.z * k * p * .5, raft.v.z * .75 - f.z * p * .35 + f.x * k * p * .5, p, low ? 22 : 55, .6); } sound.splash(clamp((x - .8) * .4, .2, 1.6)); G.shake = Math.max(G.shake, clamp((x - 1.2) * .14, 0, .5)); if (x > 1.9) G.wet = Math.min(1, G.wet + (x - 1.2) * .34); }
    if (t === 'hit') { const j = clamp(.7 + x * .75, .9, 4.2); G.jv.x -= nx * j; G.jv.z -= nz * j; G.jv.y -= j * .25; G.hits++; // the raft stops, you don't
      sound.thud(1 + x); sound.splash(.15 + x * .25); G.shake = Math.max(G.shake, clamp(.12 + x * .16, .2, .8)); a.set(P.x - nx * .9, P.y, P.z - nz * .9); S.burst(a.x, a.y + .1, a.z, raft.v.x * .5, raft.v.z * .5, clamp(x, 1, 3), 24, 1.4); }
    if (t === 'dip') { a.set(raft.side * 1.2, 0, -.62).applyQuaternion(raft.q).add(P); S.burst(a.x, a.y + .05, a.z, raft.v.x, raft.v.z, .75, 9, .16); sound.splash(.22); }
    if (t === 'flip') { sound.splash(1.6, true); sound.thud(2); G.wet = 1; S.burst(P.x, P.y + .2, P.z, raft.v.x * .7, raft.v.z * .7, 3.4, 50, 2); const l = G.log.find(l => raft.s > l.at - 20 && raft.s < l.end + 30); if (l) l.swam = true; }
    if (t === 'climb') sound.splash(.7); if (t === 'back') G.wet = 1;
  } raft.ev.length = 0;
}
function ambient(dt) { // spray thrown by breaking crests and holes around the raft, and water shouldered aside by the bow
  const r = G.river, q = G.raft, S = G.spray, R = Math.random, low = G.q.low, n = low ? 7 : 15;
  for (let i = 0; i < n; i++) {
    const s = q.s - 6 + R() ** 1.5 * 75, k = clamp(q.n + (R() - .5) * 44, -r.W + 3, r.W - 3); r.sample(s, k, q.t, smp); const e = smp.foam * (smp.turb * 1.6 + smp.hole * 1.2); if (e < .3 || R() > e * .85) continue; r.toWorld(s, k, a); const c = Math.cos(a.th), sn = Math.sin(a.th), near = Math.abs(s - q.s) < 26, vx = c * smp.vs, vz = sn * smp.vs;
    if (near) for (let j = 0; j < (low ? 5 : 11); j++) S.emit(a.x + R() * .7, smp.h, a.z + R() * .7, vx * .45 + (R() - .5) * 2.4, 1.2 + R() * 2.8 * (e + .5), vz * .45 + (R() - .5) * 2.4, .005 + R() ** 3 * .017, .9, 0, .9);
    if (R() < .75) S.sheet(a.x, smp.h + .12, a.z, vx * .5, .9 + R() * e * 1.8, vz * .5, .3 + R() ** 2 * .85, .45 + .35 * R()); else S.emit(a.x, smp.h + .3, a.z, vx * .4, .5, vz * .4, 1.2 + R() * 1.3, .1, 1, 1.3);
  }
  const w = G.rel || 0; if (q.mode === 'raft' && w > 1.2 && R() < dt * w * 7) { const s = R() < .5 ? -1 : 1; a.set(s * .75, -.02, -1.35 + R() * .5).applyQuaternion(q.q).add(q.p); S.sheet(a.x, a.y, a.z, q.v.x - q.fwd.z * s * .8, .5 + w * .28, q.v.z + q.fwd.x * s * .8, .3 + w * .08, .6); }
}
function puddles(dt) { // swirls left by the paddle drift off with the current
  const r = G.river, q = G.raft, P = G.water.material.uniforms.uPud.value, S = q.stroke; for (const p of P) if (p.z < 3) { p.z += dt; r.toLocal(p.x, p.y, q.s, smp); const s = smp.s; r.sample(s, smp.n, q.t, smp); const th = r.at(r.th, s); p.x += Math.cos(th) * smp.vs * dt; p.y += Math.sin(th) * smp.vs * dt; }
  if (S && S.dip && !S.pud && q.ph > .5) { S.pud = true; const p = P[G.pud = (G.pud + 1) % 6]; a.set(S.side * 1.15, 0, S.f < 0 ? -.5 : .25).applyQuaternion(q.q).add(q.p); p.set(a.x, a.z, 0, 1); }
}

// First-person view: where the paddler's eyes are.
function firstPerson(dt, md) {
  const { raft, look, river, cock } = G; raft.eye(eye); G.sideX = damp(G.sideX || 0, (raft.stroke ? raft.stroke.side : 0) * .05, 4, dt); a.set(G.sideX, 0, 0).applyQuaternion(raft.q); eye.add(a); const hd = Math.atan2(-raft.fwd.x, -raft.fwd.z);
  if (md === 'raft') { G.hd = hd; E.set(0, hd, 0); Yq.setFromEuler(E); Tq.copy(Yq).slerp(raft.q, .52); E.set(look.pitch, G.view === 'first' ? look.yaw : 0, 0); Lq.setFromEuler(E); Tq.multiply(Lq); if (G.view === 'first') G.worldYaw = hd + look.yaw; }
  else {
    if (G.view === 'first') { if (raft.mode === 'swim' && raft.swimT < 1.5) look.yaw += wrap(Math.atan2(-(raft.p.x - raft.pp.x), -(raft.p.z - raft.pp.z)) - look.yaw) * (1 - Math.exp(-2.4 * dt)); G.worldYaw = look.yaw; }
    const roll = raft.mode === 'swim' ? Math.exp(-raft.swimT * 1.3) * 1.5 * Math.cos(raft.swimT * 3) : 0; E.set(look.pitch * .8 + .1, G.worldYaw || 0, roll); Tq.setFromEuler(E); eye.copy(raft.pp); eye.y += .1;
  }
  if (!G.camQ) { G.camQ = Tq.clone(); G.camP = eye.clone(); } G.camQ.slerp(Tq, 1 - Math.exp(-(md === 'raft' ? 16 : 9) * dt)); if (md === 'raft' && G.camP.distanceTo(eye) < .6) { a.copy(raft.v).multiplyScalar(dt); G.camP.add(a).lerp(eye, 1 - Math.exp(-20 * dt)); } else G.camP.lerp(eye, md === 'raft' ? 1 : 1 - Math.exp(-14 * dt));
  if (md === 'swim') { river.toLocal(G.camP.x, G.camP.z, raft.s, smp); river.sample(smp.s, smp.n, raft.t, smp); const d = G.camP.y - smp.h; if (Math.abs(d) < .13) G.camP.y = smp.h + (d > -.04 ? .13 : -.13); } // never sit exactly on the waterline
}
// Chase view: a boat following behind. It stays in the channel, above the waves and over the rocks.
function chaseCam(dt, md, idle) {
  const { raft, look, river } = G, on = raft.mode === 'raft', L = G.chL ||= V(); if (idle) G.look.yaw += dt * .1;
  if (on) { a.copy(raft.fwd).setY(0).normalize().multiplyScalar(1.6).addScaledVector(raft.v, .3); b.copy(raft.p); b.y += .62; b.addScaledVector(raft.fwd, .7); } else { a.copy(raft.p).sub(raft.pp); b.copy(raft.p).lerp(raft.pp, .55); b.y += .35; }
  G.cyaw += wrap(Math.atan2(-a.x, -a.z) - G.cyaw) * (1 - Math.exp(-(on ? 2.1 : 1.6) * dt)); if (!G.chP) { G.chP = cp.clone(); L.copy(b); G.chP.set(NaN, 0, 0); }
  L.addScaledVector(raft.v, dt); L.lerp(b, 1 - Math.exp(-7 * dt)); if (L.distanceTo(b) > 6) L.copy(b); // follow the raft but let it rise and drop in the frame
  const free = G.view === 'chase' || idle, yaw = G.cyaw + (free ? look.yaw : 0), pit = clamp(-(free ? look.pitch : PITCH) + .01, -.12, 1.3), D = idle ? 5.2 : G.zoom; if (free) G.worldYaw = yaw; cp.set(L.x + Math.sin(yaw) * Math.cos(pit) * D, L.y + Math.sin(pit) * D + .35, L.z + Math.cos(yaw) * Math.cos(pit) * D);
  river.toLocal(cp.x, cp.z, raft.s, smp); const s = smp.s, lim = river.bank(Math.sign(smp.n) || 1, s) - 1.1; if (Math.abs(smp.n) > lim) { const o = river.toWorld(s, Math.sign(smp.n) * lim); cp.x = o.x; cp.z = o.z; }
  let up = 0; for (const f of [0, .3, .55]) { a.copy(cp).lerp(L, f); river.toLocal(a.x, a.z, raft.s, smp); river.sample(smp.s, smp.n, raft.t, smp); up = Math.max(up, (smp.h + .75 - f * .5 - a.y) / (1 - f)); } const near = river.rockIdx.get(Math.floor(s / 16)); if (near) for (const k of near) { const d = Math.hypot(cp.x - k.w.x, cp.z - k.w.z), h = Math.max(...k.h); if (d < h + .8) up = Math.max(up, k.y + h + .5 - cp.y); }
  G.lift = damp(G.lift || 0, up, up > G.lift ? 12 : 2.5, dt || 1); cp.y += Math.max(0, G.lift); if (isNaN(G.chP.x)) G.chP.copy(cp); G.chP.addScaledVector(raft.v, dt).lerp(cp, 1 - Math.exp(-11 * dt)); if (G.chP.distanceTo(cp) > 8) G.chP.copy(cp);
  M4.lookAt(G.chP, L, UP); Cq.setFromRotationMatrix(M4); if (idle || G.side > .001) { G.side = damp(G.side || 0, idle && innerWidth > innerHeight ? .4 : 0, 3, dt); Cq.premultiply(Yq.setFromAxisAngle(UP, G.side)); } // leave room for the card
}

function frame(dt) {
  const { raft, world, river, cock, rider, look } = G, cfg = river.cfg, play = G.state === 'play', idle = G.state === 'ready';
  if (play) {
    const c = raft.ctl; if (!G.bot) { c.f = clamp(K('KeyW', 'ArrowUp') - K('KeyS', 'ArrowDown') + touch.f, -1, 1); c.turn = clamp(K('KeyD', 'ArrowRight') - K('KeyA', 'ArrowLeft') + touch.turn, -1, 1); c.lean = clamp(K('KeyE') - K('KeyQ') + touch.lean, -1, 1); c.act = K('Space') || touch.act; c.yaw = G.worldYaw || 0; } else G.bot(c, raft, river);
    raft.update(dt); G.time += dt; events(raft); ambient(dt); puddles(dt); G.spray.update(dt); G.spd = damp(G.spd || 0, raft.v.length(), 3, dt); G.top = Math.max(G.top, G.spd);
    const r = cfg.rapids, i = r.findIndex(x => raft.s > x.at - 62 && raft.s < x.at + x.L); if (i !== G.cur) { G.cur = i; if (i >= 0) { showRapid(r[i]); G.last = r[i]; } }
    const R = coarse ? 'Tap Rescue' : 'Press R';
    if (raft.mode === 'swim') tip(raft.swimT < 2 ? '' : raft.swimT > 16 ? `${R} for a rescue line` : raft.near ? (coarse ? 'Hold Climb to get back in' : 'Hold Space to climb back in') : coarse ? 'Swim to the raft: push the stick up' : 'Swim to the raft: look at it and hold W', clamp(raft.hold / 1.1, 0, 1)); else if (raft.stuck > 5) tip(`Stuck fast. ${R} for a rescue line`); else if (raft.surfT > 1.4) tip(`The hole has you. Paddle hard to break out.`); else if (raft.stuck > 2.5 && raft.pin > 0) tip('Pinned on a rock. Back off, then turn away.'); else if (raft.mode === 'raft' && G.time < 14 && !raft.strokeN) tip(coarse ? 'Push the stick up to paddle, sideways to turn.' : 'Hold W to paddle. A and D turn you.'); else tip('');
    $('rescue').hidden = !canRescue(); $('climb').hidden = raft.mode !== 'swim'; dash(); if (raft.s > river.len) finish();
  } else if (idle) { raft.t += dt; const h = raft.surf(raft.p.x, raft.p.z, raft.s); raft.p.y = damp(raft.p.y, h.h + .14, 6, dt); }
  const t0 = raft.t; U.uTime.value = t0; const md = raft.mode === 'raft' ? 'raft' : 'swim', on = md === 'raft';
  if (md !== G.mode) { if (G.view === 'first') { if (md === 'swim') look.yaw += G.hd ?? 0; else { look.yaw = 0; look.pitch = PITCH; } } G.mode = md; }
  // the view slides between first person and chase
  const want = idle || G.view === 'chase' ? 1 : 0; G.vk = play || idle ? (Math.abs(want - G.vk) < .002 ? want : damp(G.vk, want, 3.6, dt)) : G.vk; const vk = sm(0, 1, G.vk);
  firstPerson(dt, md); if (vk > 0) chaseCam(dt, md, idle); camera.position.copy(G.camP); camera.quaternion.copy(G.camQ); G.shake = damp(G.shake, 0, 5, dt);
  if (vk < 1) { // body thrown by an impact, then sprung back
    const h = Math.min(dt, .1) / 4; for (let i = 0; i < 4; i++) { G.jv.addScaledVector(G.jo, -95 * h).multiplyScalar(Math.exp(-9 * h)); G.jo.addScaledVector(G.jv, h); } if (on) { a.copy(G.jo).applyQuaternion(Lq.copy(camera.quaternion).invert()); camera.position.add(G.jo); E.set(a.z * .95, 0, -a.x * 1.15); camera.quaternion.multiply(Lq.setFromEuler(E)); }
  } else { G.jo.set(0, 0, 0); G.jv.set(0, 0, 0); }
  if (vk > 0) { camera.position.lerp(G.chP, vk); camera.quaternion.slerp(Cq, vk); } if (G.shake > .003 && play && !calm) { const z = G.shake * lerp(.05, .018, vk); E.set((Math.random() - .5) * z, (Math.random() - .5) * z, (Math.random() - .5) * z * 1.6); camera.quaternion.multiply(Lq.setFromEuler(E)); }
  lens(); camera.updateMatrixWorld(); U.uCam.value.copy(camera.position);
  // raft and paddler
  cock.g.position.copy(raft.p); cock.g.quaternion.copy(raft.q); cock.show(on); rider.g.visible = vk > .3; const sh = rider.pose(raft, raft.stroke, raft.ph, t0, Math.max(dt, .001)); b.set(raft.lean * .3 + (G.sideX || 0), .74, .66); cock.shoulder = (cock.sh ||= V()).copy(b).lerp(sh, vk); if (on) cock.pose(raft.stroke, raft.ph, t0, Math.max(dt, .001));
  if (on) { rider.g.position.copy(raft.p); rider.g.quaternion.copy(raft.q); } else { const y = Math.atan2(-(raft.p.x - raft.pp.x), -(raft.p.z - raft.pp.z)); E.set(-.25 + .1 * Math.sin(t0 * 2.1), y, .12 * Math.sin(t0 * 1.7)); rider.g.quaternion.setFromEuler(E); a.set(0, .74, .7).applyQuaternion(rider.g.quaternion); rider.g.position.copy(raft.pp).sub(a); } cock.g.updateMatrixWorld(true);
  // water
  const w = G.water.material.uniforms; w.uT.value = t0; w.uSN.value.set(raft.s, raft.n); w.uRaft.value.copy(cock.g.matrixWorld).invert(); w.uIn.value = raft.up.y > .2 ? 1 : 0; { const h = raft.surf(raft.p.x, raft.p.z, raft.s), f = raft.fwd, x = h.vx - raft.v.x, z = h.vz - raft.v.z; a.set(x * -f.z + z * f.x, -(x * f.x + z * f.z), 0); const k = 1 - Math.exp(-6 * dt); w.uRel.value.x += (a.x - w.uRel.value.x) * k; w.uRel.value.y += (a.y - w.uRel.value.y) * k; G.rel = w.uRel.value.length(); }
  river.toLocal(camera.position.x, camera.position.z, raft.s, smp); river.sample(smp.s, smp.n, t0, smp); const und = md === 'swim' && smp.h > camera.position.y + .02 ? 1 : 0; G.und = damp(G.und, und, und ? 22 : 9, dt); if (und) G.wet = 1; else G.wet = Math.max(cfg.rain * .2, G.wet - dt * .42); w.uUnder.value = und;
  // light: sun behind the walls, lightning over everything
  if (G.bolts && (play || idle)) G.bolts.update(dt, camera.position, Math.atan2(-camera.matrixWorld.elements[10], -camera.matrixWorld.elements[8]), G.flash); const fl = U.uFlash.value; U.uAmb.value.set(cfg.amb[0] + fl * .8, cfg.amb[1] + fl * .95, cfg.amb[2] + fl * 1.15); const fog = k => U.uFogC.value.set(cfg.fog[0] + fl * .14, cfg.fog[1] + fl * .17, cfg.fog[2] + fl * .22);
  if (fc++ % 8 === 0) G.visT = cfg.overcast ? 1 : world.vis(raft.p.x, raft.p.y + 1, raft.p.z); G.vis = damp(G.vis, G.visT, 3, dt); G.sun.intensity = G.sunI * G.vis; G.scene.environmentIntensity = 1 + fl * 2.2; G.spray.m.material.uniforms.uV.value = G.vis; G.spray.m.material.uniforms.uVel.value.copy(raft.v); if (G.rain) G.rain.m.material.uniforms.uVel.value.copy(raft.v); G.sun.target.position.copy(raft.p); G.sun.position.copy(U.uSun.value).multiplyScalar(8).add(raft.p); fog();
  world.update(raft.s, camera.position); G.birds?.update(raft.s);
  if (fc % G.q.cube === 0) { const cu = G.cube, rt = G.cubeRT; if (face === 0) { cu.position.set(raft.p.x, raft.p.y + 1.6, raft.p.z); cu.updateMatrixWorld(true); } rt.texture.generateMipmaps = face === 5; U.uCam.value.copy(cu.position); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt, face); renderer.render(G.scene, cu.children[face]); renderer.shadowMap.autoUpdate = true; U.uCam.value.copy(camera.position); face = (face + 1) % 6; }
  const p = G.post.u; p.uT.value = t0; p.uWet.value = G.wet * (1 - G.und) * lerp(1, .45, vk); p.uUnd.value = G.und; p.uRush.value = calm ? 0 : sm(7, 12, G.spd || 0) * .55 * (1 - vk); a.copy(U.uSun.value).transformDirection(camera.matrixWorldInverse); const ahead = sm(.05, .35, -a.z); b.copy(U.uSun.value).multiplyScalar(1000).add(camera.position).project(camera); G.sunS.set(b.x * .5 + .5, b.y * .5 + .5, 1); p.uShaft.value = ahead > 0 ? cfg.shaft * ahead * (1 - G.und) * sm(1.1, .5, Math.hypot(b.x, b.y) * .5) : 0;
  if (und) { U.uFogD.value = .32; U.uFogC.value.set(...cfg.scatter).multiplyScalar(.6 + .7 * G.vis); } G.post.render(G.scene, camera, G.sunS); U.uFogD.value = cfg.fogD; fog(); // murk only while the lens is under
  const near = Math.max(river.at(river.rap, raft.s + 45) * .6, river.at(river.rap, raft.s + 90) * .3); sound.update(dt || .016, river.at(river.rap, raft.s), near, raft.v.length(), G.und, cfg.birds, play || idle);
}
let last = performance.now();
renderer.setAnimationLoop(now => { const raw = (now - last) / 1000, dt = Math.min(.1, raw); last = now; if (G.freeze) return; if (G.state === 'play' || G.state === 'ready') { frame(dt); if (!document.hidden && raw < .5) adapt(raw); } else if (['pause', 'end'].includes(G.state) && sound.c) sound.update(dt, 0, 0, 0, 0, 0, false); });

// ---- menu ----------------------------------------------------------------------------------
const pick = (name, v) => { for (const r of document.querySelectorAll(`[name=${name}]`)) r.checked = r.value === v; };
function setLevel(l) { G.level = l; store.set('raftor-level', l); pick('level', l); for (const b of document.querySelectorAll('.river')) { const c = course(b.dataset.id, l); b.querySelector('em').textContent = c.place; b.querySelector('small').textContent = `${c.rapids.length} rapids`; } }
function setMood(m) { G.mood = m; store.set('raftor-mood', m); pick('mood', m); $('menu').dataset.mood = m; $('flashes').hidden = m !== 'storm'; }
$('rivers').replaceChildren(...['ganga', 'colorado', 'congo'].map(id => { const r = RIVERS[id], b = document.createElement('button'); b.type = 'button'; b.className = 'river'; b.dataset.id = id; for (const [t, x] of [['strong', r.name], ['em', r.place], ['span', r.blurb], ['small', '']]) { const e = document.createElement(t); e.textContent = x; b.append(e); } b.addEventListener('click', () => { $('err').textContent = ''; sound.init(); load(id); }); return b; }));
for (const r of document.querySelectorAll('[name=level]')) r.addEventListener('change', () => setLevel(r.value)); for (const r of document.querySelectorAll('[name=mood]')) r.addEventListener('change', () => setMood(r.value));
$('quality').value = store.get('raftor-quality') || 'auto'; $('quality').addEventListener('change', e => store.set('raftor-quality', e.target.value));
{ const f = $('flash'), s = store.get('raftor-flash'); f.checked = G.flash = qs.get('lightning') === 'off' ? false : s ? s === '1' : !calm; f.addEventListener('change', () => { G.flash = f.checked; store.set('raftor-flash', f.checked ? '1' : '0'); }); }
$('go').addEventListener('click', () => { sound.init(); G.look.yaw = 0; G.look.pitch = PITCH; resume(); }); $('resume').addEventListener('click', resume); $('restart').addEventListener('click', () => { begin(); resume(); }); $('retry').addEventListener('click', () => { retry(); resume(); }); $('again').addEventListener('click', () => { begin(); resume(); }); for (const k of ['quit', 'other', 'back']) $(k).addEventListener('click', toMenu);
if (coarse) { body.classList.add('touch'); touchControls($('touch'), touch); $('tPause').addEventListener('click', pause); $('tView').addEventListener('click', swapView); } $('rescue').addEventListener('click', rescue); showChart(store.get('raftor-chart') !== '0');
{ const l = qs.get('level') || store.get('raftor-level'), m = qs.get('mood') || store.get('raftor-mood'); setLevel(LEVELS[l] ? l : 'beginner'); setMood(MOODS[m] ? m : 'day'); if (['chase', 'first'].includes(qs.get('view'))) G.view = qs.get('view'); }
Object.assign(G, { sound, setLevel, setMood, setView, load, begin, retry, frame, setState, resize, camera, renderer, U }); if (RIVERS[qs.get('river')]) load(qs.get('river'));
