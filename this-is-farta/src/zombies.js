// ─────────────────────────────────────────────────────────────────────────────
// Zombies: shuffle, lunge, and react very badly to gas.
// Alive:   rise → walk ⇄ lunge, stagger (chonks take two hits)
// Gassed:  stiff | choke | balloon | runs | fly (kicked) → out (sinks away)
// Nobody is hurt. They are just SO embarrassed.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { makeHuman } from './rig.js';
import { GAS } from './foods.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const turn = (a, b, r, dt) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return a + d * (1 - Math.exp(-r * dt)); };

const TALK = {
  walk: ['Braaains...', 'Grooooan...', 'Is it lunchtime?', 'Uuuugh, Mondays', 'Got brains?', 'Hhhhhnnng', 'Wait for meee', 'I used to be an accountant'],
  stiff: ['!!!', 'WHAT DIED?!', 'I can TASTE it', 'Nope.'],
  choke: ["CAN'T... BREATHE...", 'AIR! AIRRR!', 'MY NOSE!', 'OPEN A WINDOW!'],
  balloon: ['Wheeeee!', 'Put me DOWN!', 'I feel... puffy', 'Uh oh. Up oh.'],
  runs: ['WHERE IS THE LOO?!', 'CODE BROWN!', 'GOTTA GO GOTTA GO', 'EXCUSE ME!!'],
  peg: ["Can't smell a thing!", 'Nice try, stinky!', 'Peg life.'],
  chonk: ['Is that all you got?', 'I have smelled worse', 'Needs more garlic'],
};
const TYPE = { shambler: { speed: 1.35, hp: 1, pts: 100 }, jogger: { speed: 2.9, hp: 1, pts: 150 }, peg: { speed: 1.6, hp: 1, pts: 175 }, chonk: { speed: 1.05, hp: 2, pts: 250 } };

export class Zombies {
  constructor(scene, game) { this.scene = scene; this.game = game; this.list = []; this.flowT = 0; }
  clear() { for (const z of this.list) z.rig.dispose(); this.list = []; }
  alive() { return this.list.filter((z) => z.alive); }

  spawn(day, at = null, kind = null) {
    const { city, player } = this.game, p = at || city.openSpot(player.pos.x, player.pos.z, 14, 30);
    if (!p) return null;
    const r = Math.random();
    kind ||= day >= 3 && r < 0.14 ? 'chonk' : day >= 2 && r < 0.36 ? 'jogger' : day >= 2 && r < 0.54 ? 'peg' : 'shambler';
    const rig = makeHuman(kind), t = TYPE[kind];
    const z = { rig, kind, hp: t.hp, pts: t.pts, speed: t.speed * (0.9 + Math.random() * 0.2) * (1 + Math.min(0.5, (day - 1) * 0.05)), pos: p.clone(), yaw: Math.random() * 6, state: 'rise', t: 0, alive: true, phase: Math.random() * 6, talkT: 2 + Math.random() * 9, vel: new THREE.Vector3(), tintK: 0, tintT: 0, tint: new THREE.Color(), seed: Math.random() * 10 };
    this.scene.add(rig.root); this.list.push(z); this.place(z); this.game.dress?.(z);
    this.game.puffs.burst(p, 8, 1.5, { color: '#8a8a8a', size: 0.4, life: 1.1, alpha: 0.5, flat: true });
    return z;
  }
  place(z) { z.rig.root.position.copy(z.pos); z.rig.root.position.y += this.game.city.ground(z.pos.x, z.pos.z); z.rig.root.rotation.y = z.yaw; }
  headPos(z, out) { return z.rig.J.head.getWorldPosition(out).add(V2.set(0, 0.75, 0)); }
  say(z, set, dur = 1.8) { this.game.hud.bubble(pick(TALK[set]), (o) => this.headPos(z, o), dur); }
  set(z, s) { z.state = s; z.t = 0; z.did = {}; }
  once(z, key, at) { if (z.t >= at && !z.did[key]) { z.did[key] = true; return true; } return false; }

  // A cloud of `gas` reached this zombie, travelling along dir. True if defeated.
  gassed(z, gas, dir, chained = false) {
    if (!z.alive) return false;
    const { audio, puffs } = this.game, def = GAS[gas];
    z.tint.set(def.color); z.tintK = Math.max(z.tintK, 0.01); z.tintT = 1;
    const c = V.copy(z.pos).setY(1.1 * z.rig.scale);
    puffs.burst(c, chained ? 5 : 12, 1.5, { color: def.color, size: 0.6, grow: 2.2, life: 1.6, alpha: 0.42, drag: 2.5 });
    if (z.kind === 'peg' && gas === 'cabbage') { this.say(z, 'peg'); z.tintT = 0; return false; }
    if (gas !== 'farti' && --z.hp > 0) { this.say(z, 'chonk'); z.vel.copy(dir).multiplyScalar(4); this.set(z, 'stagger'); audio.cough(0.8); return false; }
    z.alive = false; z.lift = 0; z.gas = gas; z.yaw = Math.atan2(-dir.x, -dir.z); z.dir = dir.clone();
    const eff = gas === 'farti' ? 'choke' : def.effect; this.set(z, eff);
    if (TALK[eff]) this.say(z, eff, 1.9);
    if (eff === 'stiff') audio.freeze(); if (eff === 'choke') audio.cough(); if (eff === 'balloon') audio.inflate();
    return true;
  }
  launch(z, vel, spin = 9) { z.alive = false; z.vel.copy(vel); z.spin = spin; this.set(z, 'fly'); z.rig.xEyes(true); }

  update(dt) {
    const { player, city } = this.game;
    if ((this.flowT -= dt) <= 0) { this.flowT = 0.4; city.flow(player.pos.x, player.pos.z); }
    for (const z of this.list) { z.t += dt; this[z.state](z, dt); z.tintK = damp(z.tintK, z.tintT * 0.5, 5, dt); if (z.tintK > 0.005) z.rig.tint(z.tint, z.tintK); this.place(z); if (z.lift) z.rig.root.position.y += z.lift; }
    // keep them from standing inside each other
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j]; if (!a.alive || !b.alive) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d < 0.85 && d > 0.001) { const k = (0.85 - d) / d / 2; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
    }
    this.list = this.list.filter((z) => { if (z.gone) z.rig.dispose(); return !z.gone; });
  }

  // ── Alive ──────────────────────────────────────────────────────────────────
  rise(z, dt) {
    const u = Math.min(1, z.t / 1.3); z.lift = -1.9 * (1 - u) ** 2;
    z.rig.pose({ armL: -2.9, armR: -2.7 + Math.sin(z.t * 9) * 0.3, head: -0.3 }, dt, 20);
    if (u >= 1) { z.lift = 0; this.set(z, 'walk'); }
  }
  walk(z, dt) {
    const { player, city, audio } = this.game, dx = player.pos.x - z.pos.x, dz = player.pos.z - z.pos.z, d = Math.hypot(dx, dz);
    const see = d < 30 && city.clear(z.pos.x, z.pos.z, player.pos.x, player.pos.z);
    if (see) V.set(dx / d, 0, dz / d); else city.steer(z.pos.x, z.pos.z, V);
    z.yaw = turn(z.yaw, Math.atan2(V.x, V.z) + Math.sin(z.t * 1.3 + z.seed) * 0.2, 5, dt);
    const lurch = z.kind === 'jogger' ? 1 : 0.55 + 0.9 * Math.max(0, Math.sin(z.phase));
    const sp = d > 1.3 ? z.speed * lurch : 0;
    z.pos.x += V.x * sp * dt; z.pos.z += V.z * sp * dt; city.resolve(z.pos, 0.4);
    z.phase += dt * (z.kind === 'jogger' ? 9 : 3.2 + z.speed);
    const s = Math.sin(z.phase), near = Math.max(0, 1 - d / 12);
    z.rig.pose(z.kind === 'jogger'
      ? { legL: s * 0.9, legR: -s * 0.9, kneeL: 0.5 - s * 0.5, kneeR: 0.5 + s * 0.5, armL: -s * 1.1, armR: s * 1.1, elbL: -1.5, elbR: -1.5, torso: 0.2, headZ: 0.4, head: -0.2 }
      : { legL: s * 0.45, legR: -s * 0.25, kneeL: Math.max(0, -s) * 0.6, kneeR: 0.1, torso: 0.15 + 0.05 * s, torsoZ: s * 0.12, headZ: Math.sin(z.phase * 0.5) * 0.35, head: -0.1, armL: -0.5 - near * 1.0 + s * 0.1, armR: -0.35 - near * 0.8 - s * 0.1, elbL: -0.3, elbR: -0.6 }, dt);
    z.rig.mouth(1 + Math.max(0, Math.sin(z.t * 2)) * 1.4);
    if ((z.talkT -= dt) < 0 && d < 18) { z.talkT = 7 + Math.random() * 12; audio.groan(1 - d / 20); if (see) this.say(z, 'walk'); }
    if (d < 1.75 && see && this.game.canBeHurt()) this.set(z, 'lunge');
  }
  lunge(z, dt) {
    const { player } = this.game, dx = player.pos.x - z.pos.x, dz = player.pos.z - z.pos.z;
    z.yaw = turn(z.yaw, Math.atan2(dx, dz), 8, dt);
    z.rig.pose(z.t < 0.5 ? { armL: -2.8, armR: -2.8, torso: -0.35, head: -0.2 } : { armL: -1.2, armR: -1.2, torso: 0.7, head: -0.6 }, dt, z.t < 0.5 ? 9 : 22);
    z.rig.mouth(3);
    if (this.once(z, 'bite', 0.6) && Math.hypot(dx, dz) < 2.1) this.game.hurt(z);
    if (z.t > 1.2) this.set(z, 'walk');
  }
  stagger(z, dt) {
    z.vel.multiplyScalar(Math.exp(-3 * dt)); z.pos.addScaledVector(z.vel, dt); this.game.city.resolve(z.pos, 0.4);
    z.rig.pose({ torso: -0.4, armL: -1.2, armR: 0.5, armLz: 0.9, armRz: -0.9, headZ: Math.sin(z.t * 14) * 0.4, legL: Math.sin(z.t * 9) * 0.5, legR: -Math.sin(z.t * 9) * 0.5 }, dt);
    if (z.t > 1.5) { z.tintT = 0.35; this.set(z, 'walk'); }
  }

  // ── Beans: frozen stiff, then a plank going over backwards ─────────────────
  stiff(z, dt) {
    const { audio, puffs } = this.game, T = 1.15, F = 0.7;
    z.rig.pose({ armLz: 0.06, armRz: -0.06, head: -0.06 }, dt, 30); z.rig.bulge(1); z.rig.mouth(2.5);
    if (z.t < T) { z.rig.J.tilt.rotation.z = Math.sin(z.t * 75) * 0.035 * (1 - z.t / T); return; }
    z.rig.J.tilt.rotation.z = 0;
    if (this.once(z, 'x', T)) { z.rig.xEyes(true); audio.fall(); }
    const u = Math.min(1, (z.t - T) / F), a = u * u * u; let ang = a * 1.5;
    if (z.t > T + F) { const b = z.t - T - F; ang = 1.5 - Math.abs(Math.sin(b * 11)) * 0.16 * Math.exp(-b * 6); }
    z.rig.J.tilt.rotation.x = -ang; z.lift = a * 0.2;
    if (this.once(z, 'thud', T + F)) { audio.thud(); this.game.shake(0.25); V.copy(z.pos).addScaledVector(z.dir, 0.9).setY(0.2); puffs.burst(V, 16, 2.4, { color: '#a5a5a5', size: 0.4, life: 1, alpha: 0.5, flat: true }); }
    if (z.t > T + F + 2.2) this.set(z, 'out');
  }
  // ── Cabbage: hands to throat, wobble, knees, face-plant ────────────────────
  choke(z, dt) {
    const { audio, puffs } = this.game, w = Math.sin(z.t * 13), r = z.rig; r.tongue(true); r.bulge(1.6); r.mouth(2.6 + w * 0.5);
    const hands = { armL: -0.62, armR: -0.62, armLz: -0.15, armRz: 0.15, elbL: -2.3, elbR: -2.3, elbLz: -0.8, elbRz: 0.8, handLy: 1.5, handRy: -1.5 };
    if (z.t < 1.7) {
      r.pose({ ...hands, torso: -0.15 + w * 0.1, torsoZ: Math.sin(z.t * 5) * 0.3, head: -0.35 + w * 0.12, headZ: w * 0.15, legL: Math.sin(z.t * 7) * 0.45, legR: -Math.sin(z.t * 7) * 0.45, kneeL: 0.3, kneeR: 0.3 }, dt, 14);
      z.pos.x += Math.cos(z.yaw) * Math.sin(z.t * 5) * 0.9 * dt; z.pos.z -= Math.sin(z.yaw) * Math.sin(z.t * 5) * 0.9 * dt; this.game.city.resolve(z.pos, 0.4);
      if (Math.random() < dt * 9) { this.headPos(z, V); V.y -= 0.6; puffs.add(V, V2.set(0, 0.5, 0), { color: GAS[z.gas].color, size: 0.2, life: 1, alpha: 0.6 }); }
    } else if (z.t < 2.7) {
      if (this.once(z, 'knees', 1.95)) audio.thud(0.5);
      r.pose({ ...hands, hipY: -0.42, legL: 0, legR: 0, kneeL: 1.57, kneeR: 1.57, torso: 0.1, head: -0.5 + w * 0.1, headZ: 0.2 }, dt, 9);
    } else {
      if (this.once(z, 'x', 2.7)) r.xEyes(true);
      const u = Math.min(1, (z.t - 2.7) / 0.45); r.J.tilt.rotation.x = u * u * 1.45; z.lift = u * 0.16;
      r.pose({ armL: -2.8, armR: -2.6, hipY: -0.42 * (1 - u), kneeL: 1.57 * (1 - u), kneeR: 1.57 * (1 - u) }, dt, 10);
      if (this.once(z, 'thud', 3.15)) { audio.thud(); this.game.shake(0.15); V.copy(z.pos).setY(0.2); puffs.burst(V, 12, 2, { color: '#a5a5a5', size: 0.4, life: 1, alpha: 0.5, flat: true }); }
      if (z.t > 5) this.set(z, 'out');
    }
  }
  // ── Cheese: inflate, float, pop, raspberry around the sky ──────────────────
  balloon(z, dt) {
    const { audio, puffs, bits } = this.game, r = z.rig, u = Math.min(1, z.t / 1.1);
    if (z.t < 3) {
      r.inflate(u * (1 + Math.sin(z.t * 10) * 0.05));
      r.pose({ armLz: 1.5 + Math.sin(z.t * 12) * 0.35, armRz: -1.5 - Math.sin(z.t * 12) * 0.35, legLz: 0.5, legRz: -0.5, legL: Math.sin(z.t * 6) * 0.3, legR: -Math.sin(z.t * 6) * 0.3, head: -0.2 }, dt); r.bulge(1);
      const f = Math.max(0, z.t - 0.8); z.lift = f * f * 1.1; z.yaw += dt * f * 1.6; r.J.tilt.rotation.z = Math.sin(z.t * 2) * 0.2 * u;
    } else {
      if (this.once(z, 'pop', 3)) { audio.pop(); audio.raspberry(); V.copy(z.pos).setY(z.lift + 1); bits.burst(V, 26, 4, ['#58b8ff', '#ffffff', '#9ed6ff']); puffs.burst(V, 14, 3, { color: '#58b8ff', size: 0.6, life: 1.2 }); r.inflate(-0.2); z.vel.set(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize().multiplyScalar(11); }
      const k = z.t - 3; z.vel.applyAxisAngle(V2.set(0, 1, 0), dt * 5); z.pos.x += z.vel.x * dt; z.pos.z += z.vel.z * dt; z.lift += (4 + Math.sin(k * 8) * 7) * dt;
      r.J.tilt.rotation.x += dt * 15; r.pose({ armLz: 2, armRz: -2 }, dt); r.root.scale.setScalar(Math.max(0.01, r.scale * (1 - k / 1.3)));
      puffs.add(V.copy(z.pos).setY(z.lift + 0.8), V2.copy(z.vel).multiplyScalar(-0.2), { color: '#58b8ff', size: 0.3, life: 0.8, alpha: 0.6 });
      if (k > 1.25) z.gone = true;
    }
  }
  // ── Prunes: clutch the bum, sprint for a bathroom, infect everyone ─────────
  runs(z, dt) {
    const { city, puffs, audio } = this.game, r = z.rig, col = GAS.prunes.color, clutch = { armL: 0.75, armR: 0.75, elbL: 0.5, elbR: 0.5, elbLz: -0.5, elbRz: 0.5 };
    if (z.t < 0.7) { r.pose({ ...clutch, legLz: -0.16, legRz: 0.16, kneeL: 0.35, kneeR: 0.35, legL: -0.3, legR: -0.3, hipY: -0.05, torso: 0.3, headZ: Math.sin(z.t * 40) * 0.1 }, dt, 18); r.bulge(1.5); r.mouth(3); return; }
    if (z.t < 4) {
      const a = Math.atan2(z.dir.x, z.dir.z) + Math.sin(z.t * 3 + z.seed) * 0.9; z.yaw = turn(z.yaw, a, 10, dt);
      const bx = z.pos.x, bz = z.pos.z; z.pos.x += Math.sin(z.yaw) * 6 * dt; z.pos.z += Math.cos(z.yaw) * 6 * dt; city.resolve(z.pos, 0.4);
      if (Math.hypot(z.pos.x - bx, z.pos.z - bz) < 2.5 * dt) z.dir.applyAxisAngle(V2.set(0, 1, 0), dt * 7);          // slid into a wall: pick another way
      const s = Math.sin(z.t * 24); r.pose({ ...clutch, legL: s * 0.8, legR: -s * 0.8, kneeL: 0.9, kneeR: 0.9, torso: 0.35, head: -0.4 }, dt, 30);
      if (Math.random() < dt * 18) puffs.add(V.copy(z.pos).setY(0.8), V2.set(0, 0.3, 0), { color: col, size: 0.35, life: 1.1, alpha: 0.6 });
      for (const o of this.list) if (o.alive && o.state !== 'rise' && Math.hypot(o.pos.x - z.pos.x, o.pos.z - z.pos.z) < 1.3) { const d = z.dir.clone().applyAxisAngle(V2.set(0, 1, 0), Math.random() * 2 - 1); if (this.gassed(o, 'prunes', d, true)) this.game.defeated(o, true); }
    } else {
      V.copy(z.pos).setY(0.9); audio.fart(GAS.prunes.synth, 0.35); puffs.burst(V, 22, 3, { color: col, size: 0.8, life: 1.6, alpha: 0.7 }); this.game.bits.burst(V, 10, 3, ['#ffffff', '#dddddd'], 0.12); z.gone = true;
    }
  }
  // ── Kicked ─────────────────────────────────────────────────────────────────
  fly(z, dt) {
    const { puffs, audio, city } = this.game; z.lift = z.lift || 0;
    z.vel.y -= 16 * dt; z.pos.x += z.vel.x * dt; z.pos.z += z.vel.z * dt; z.lift += z.vel.y * dt;
    z.rig.J.tilt.rotation.x -= z.spin * dt; z.rig.pose({ armL: -2.5, armR: -2, armLz: 0.6, armRz: -0.6, legL: -0.5, legR: 0.4 }, dt);
    if (z.gas === 'farti') puffs.add(V.copy(z.pos).setY(z.lift + 0.9), V2.set(0, 0, 0), { color: GAS.farti.color, size: 0.6, life: 1.1, alpha: 0.6 });
    const inPit = Math.hypot(z.pos.x, z.pos.z) < 3;
    if (inPit && z.lift < -2.5) { z.gone = true; audio.thud(0.6); this.game.intoPit(z); return; }
    if (z.lift < 0.25 && !inPit) {
      if (z.vel.y < -5) { audio.thud(0.7); puffs.burst(V.copy(z.pos).setY(0.2), 10, 2.5, { color: '#a5a5a5', size: 0.4, life: 1, flat: true }); z.vel.y *= -0.35; z.vel.x *= 0.5; z.vel.z *= 0.5; z.lift = 0.25; z.spin *= 0.5; }
      else { z.lift = 0.2; z.rig.J.tilt.rotation.x = -1.5; this.set(z, 'out'); z.t = -1; }
    }
    if (z.lift < 6 && !z.toPit) city.resolve(z.pos, 0.35);
    if (z.t > 8) z.gone = true;
  }
  held() {}
  out(z, dt) { if (z.t > 0) { z.lift = (z.lift || 0) - 0.7 * dt; if (z.t > 1) z.gone = true; } }
}
