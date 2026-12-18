// ─────────────────────────────────────────────────────────────────────────────
// Biscuit, a scruffy stray who has decided you are their human.
//   follow  trots after you, sits and wags when you stop
//   seek    every so often, runs to a bin that has food in it
//   point   sits by that bin, barking, until you search it
//   gross   you farted nearby: lies down, paws over nose
// Zombies ignore Biscuit. Biscuit ignores zombies. Nobody is hurt.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sculpt } from './sculpt.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const turn = (a, b, r, dt) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return a + d * (1 - Math.exp(-r * dt)); };
export const DOG_NAME = 'Biscuit';

let baked = null;
function sculptDog() {
  const S = new Sculpt(), fur = (p) => 0.7 + 0.06 * Math.sin(p.x * 60 + p.z * 40) * Math.sin(p.y * 50);
  S.joint('body', null, 0, 0.46, 0); S.joint('head', 'body', 0, 0.16, 0.3); S.joint('tail', 'body', 0, 0.06, -0.29);
  for (const [s, q] of [['L', 1], ['R', -1]]) S.joint('ear' + s, 'head', q * 0.1, 0.12, -0.02);
  for (const [n, x, z] of [['fl', 0.095, 0.19], ['fr', -0.095, 0.19], ['bl', 0.095, -0.2], ['br', -0.095, -0.2]]) S.joint(n, 'body', x, -0.02, z);
  // body, with a dark saddle patch and a fluffy chest
  S.ball(0, 0.47, 0, 0.16, 0.15, 0.31, 'body', (p) => (p.y > 0.52 && p.z < 0.08 && p.z > -0.22 && p.x > -0.06 ? 0.3 : fur(p)), { w: 28, h: 18, form: (d) => d.multiplyScalar(1 + 0.06 * Math.sin(d.x * 13 + d.z * 7) * Math.sin(d.y * 11)) });
  S.ball(0, 0.43, 0.22, 0.12, 0.13, 0.1, 'body', 0.86, { form: (d) => d.multiplyScalar(1 + 0.1 * Math.sin(d.x * 17) * Math.sin(d.y * 13)) });
  S.ball(0, 0.57, 0.24, 0.09, 0.12, 0.09, (p) => [['body', 0.5], ['head', 0.5]], fur);
  // head: one dark eye patch, scruffy tuft, big snout
  S.ball(0, 0.68, 0.32, 0.125, 0.115, 0.12, 'head', (p) => (p.x < -0.015 && p.y > 0.675 && p.z > 0.36 ? 0.3 : fur(p)), { w: 22, h: 16 });
  for (let i = 0; i < 5; i++) S.ball((i - 2) * 0.03, 0.79 - Math.abs(i - 2) * 0.012, 0.3 + (i % 2) * 0.03, 0.035, 0.045, 0.035, 'head', 0.62, { w: 8, h: 6, rot: [0.3, 0, (i - 2) * 0.3], line: 0.005 });
  S.ball(0, 0.645, 0.45, 0.068, 0.058, 0.09, 'head', 0.84); S.ball(0, 0.67, 0.535, 0.033, 0.026, 0.024, 'head', 0.03, { tint: 0, line: 0.004 });
  S.ball(0, 0.605, 0.47, 0.045, 0.012, 0.05, 'head', 0.45, { line: 0.003 });
  for (const q of [1, -1]) {
    S.ball(q * 0.055, 0.712, 0.43, 0.025, 0.027, 0.018, 'head', 0.02, { tint: 0, line: 0.004 }); S.ball(q * 0.055 + 0.008, 0.722, 0.446, 0.008, 0.008, 0.004, 'head', 1, { tint: 0, line: 0, w: 8, h: 6 });
    S.block(q * 0.055, 0.748, 0.43, 0.045, 0.012, 0.015, 'head', 0.22, { rot: [0, 0, q * 0.25], line: 0.003 });
    S.ball(q * 0.125, 0.69, 0.3, 0.035, 0.1, 0.065, 'ear' + (q > 0 ? 'L' : 'R'), 0.28, { rot: [0, 0, q * 0.35] });
  }
  // a bandana, because every survivor needs one
  S.loft([[0.6, 0.1, 0.1, 0, 0.24], [0.585, 0.116, 0.112, 0, 0.25], [0.55, 0.116, 0.112, 0, 0.25], [0.54, 0.1, 0.1, 0, 0.24]], 'body', 0.14, { segs: 20, rows: 6 });
  S.ball(0, 0.51, 0.335, 0.075, 0.075, 0.02, 'body', 0.14, { rot: [0.35, 0, 0], form: (d) => { if (d.y < 0) d.x *= 1 + d.y; } });
  for (const [n, x, z] of [['fl', 0.095, 0.19], ['fr', -0.095, 0.19], ['bl', 0.095, -0.2], ['br', -0.095, -0.2]])
    S.loft([[0.47, 0.055, 0.06, x, z], [0.3, 0.045, 0.048, x, z], [0.1, 0.038, 0.042, x, z], [0.05, 0.043, 0.05, x, z + 0.015], [0.0, 0.046, 0.06, x, z + 0.02]], n, (p) => (p.y < 0.12 && z > 0 ? 0.9 : fur(p)), { segs: 12, rows: 12 });
  S.loft([[0.22, 0.014, 0.014], [0.12, 0.03, 0.03], [0, 0.036, 0.036]], 'tail', 0.6, { segs: 10, rows: 8, at: new THREE.Vector3(0, 0.51, -0.29), rot: [-0.7, 0, 0] });
  return S.bake();
}

export class Dog {
  constructor(scene, game) {
    baked ||= sculptDog();
    const { root, J } = baked.make(1.2); this.root = root; this.J = J; this.game = game; scene.add(root);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.state = 'follow'; this.t = 0; this.phase = 0; this.speed = 0; this.sniffT = 12; this.barkT = 0; this.stuckT = 0; this.target = null; this.prev = null;
  }
  headPos(o) { return this.J.head.getWorldPosition(o).add(V2.set(0, 0.35, 0)); }
  say(text, dur = 1.5) { this.game.hud.bubble(text, (o) => this.headPos(o), dur); }
  set(s) { this.state = s; this.t = 0; }
  // Drop Biscuit just behind the player.
  reset(near, yaw = 0) {
    const { city } = this.game; this.pos.set(near.x + Math.sin(yaw) * 2 + 0.8, 0, near.z + Math.cos(yaw) * 2); city.resolve(this.pos, 0.3);
    this.yaw = yaw + Math.PI; this.set('follow'); this.target = null; this.sniffT = 10 + Math.random() * 8; this.root.visible = true;
  }
  // Somebody farted at `p`. Biscuit has a very good nose.
  smell(p, r = 8) {
    if (!this.root.visible || this.state === 'gross' || Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > r) return;
    this.prev = this.state === 'point' || this.state === 'seek' ? this.state : null; this.set('gross');
    setTimeout(() => this.game.audio.whimper(), 250); setTimeout(() => this.say(pick(['*whimper*', 'Ugh!', '*cough cough*', 'Bad human!', 'My NOSE!', '...why?'])), 350);
  }
  // You searched the bin Biscuit found.
  found() { this.target = null; this.set('follow'); this.say(pick(['Woof!', 'Good human!', 'Share?', '*happy wiggle*'])); this.game.audio.bark(); this.sniffT = 18 + Math.random() * 12; }

  // field: a city.fieldTo() for the goal, or null to use the zombies' walk-to-player field
  move(tx, tz, sp, dt, field = null) {
    const { city } = this.game, dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz) || 1;
    if (city.clear(this.pos.x, this.pos.z, tx, tz)) V.set(dx / d, 0, dz / d); else (field || city).steer(this.pos.x, this.pos.z, V);
    const bx = this.pos.x, bz = this.pos.z; this.pos.x += V.x * sp * dt; this.pos.z += V.z * sp * dt; city.resolve(this.pos, 0.3);
    this.yaw = turn(this.yaw, Math.atan2(V.x, V.z), 8, dt); this.speed = damp(this.speed, sp, 8, dt);
    return Math.hypot(this.pos.x - bx, this.pos.z - bz) / Math.max(dt, 1e-4);
  }

  update(dt, containers) {
    const { player, city, audio } = this.game, J = this.J; this.t += dt;
    const pd = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
    if (pd > 32 && this.state !== 'point') this.reset(player.pos, player.yaw);                         // got lost: catches up off screen
    let pose = 'stand';
    if (this.state === 'follow') {
      // keep a spot just behind and to the side of you
      const tx = player.pos.x + Math.sin(player.yaw) * 1.6 + Math.cos(player.yaw) * 1.1, tz = player.pos.z + Math.cos(player.yaw) * 1.6 - Math.sin(player.yaw) * 1.1, td = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      if (td > 0.7) { this.move(tx, tz, td > 6 ? 6.8 : td > 2.5 ? 4.6 : 2.4, dt); pose = 'walk'; }
      else { this.speed = damp(this.speed, 0, 8, dt); this.yaw = turn(this.yaw, Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z), 4, dt); pose = 'sit'; }
      if ((this.sniffT -= dt) <= 0) {
        this.sniffT = 6;
        let best = null, bd = 22; for (const c of containers) if (!c.isOpen && !c.empty) { const d = c.pos.distanceTo(player.pos); if (d < bd && d > 4) { bd = d; best = c; } }
        if (best) { this.target = best; best.dog = true; this.field = city.fieldTo(best.pos.x + best.dir.x * 1.1, best.pos.z + best.dir.z * 1.1); this.set('seek'); this.say(pick(['*sniff sniff*', 'Snacks?!', '!!!']), 1.2); }
      }
    } else if (this.state === 'seek') {
      const c = this.target, tx = c.pos.x + c.dir.x * 1.1, tz = c.pos.z + c.dir.z * 1.1, td = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      if (c.isOpen) { c.dog = false; this.found(); }
      else if (td < 0.5) { this.set('point'); this.barkT = 0; this.game.dogFound?.(c); }
      else { const v = this.move(tx, tz, 6.2, dt, this.field); pose = 'walk'; this.stuckT = v < 1 ? this.stuckT + dt : 0; if (this.stuckT > 2.5 || this.t > 14) { c.dog = false; this.target = null; this.set('follow'); this.sniffT = 8; } }
    } else if (this.state === 'point') {
      const c = this.target; pose = 'sit'; this.speed = damp(this.speed, 0, 8, dt);
      this.yaw = turn(this.yaw, Math.atan2(c.pos.x - this.pos.x, c.pos.z - this.pos.z) * 0.5 + Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z) * 0.5, 3, dt);
      if ((this.barkT -= dt) <= 0) { this.barkT = 3.2; if (pd < 26) { audio.bark(Math.max(0.2, 1 - pd / 26)); this.say(pick(['Woof!', 'WOOF!', 'Arf!', 'Here! HERE!']), 1.1); } }
      if (c.isOpen) { c.dog = false; this.found(); } else if (this.t > 30) { c.dog = false; this.target = null; this.set('follow'); this.sniffT = 10; }
    } else if (this.state === 'gross') {
      pose = 'gross'; this.speed = damp(this.speed, 0, 8, dt);
      if (this.t > 2.8) { if (this.prev && this.target && !this.target.isOpen) this.set(this.prev); else { this.target = null; this.set('follow'); } }
    }

    // ── acting ──
    const k = Math.min(1, this.speed / 5), r = 12;
    this.phase += dt * (4 + this.speed * 2.2);
    const s = Math.sin(this.phase), wagF = this.state === 'point' ? 22 : pose === 'sit' ? 14 : 9;
    let body = { y: 0.46, x: 0 }, head = { x: 0, y: 0 }, legs = { fl: s * 0.75 * k, br: s * 0.75 * k, fr: -s * 0.75 * k, bl: -s * 0.75 * k }, tail = { x: 0, y: Math.sin(this.t * wagF) * 0.6 };
    if (pose === 'walk') body.y = 0.46 + Math.abs(Math.cos(this.phase)) * 0.025 * k;
    if (pose === 'sit') { body = { y: 0.37, x: -0.42 }; legs = { fl: 0.42, fr: 0.42, bl: -1.0, br: -1.0 }; head = { x: 0.25 + Math.sin(this.t * 1.7) * 0.05, y: Math.sin(this.t * 0.7) * 0.25 }; tail.x = 0.6; }
    if (pose === 'gross') { const w = Math.sin(this.t * 20) * 0.05; body = { y: 0.25, x: 0.1 }; legs = { fl: -1.75 + w, fr: -1.75 - w, bl: -1.35, br: -1.35 }; head = { x: 0.85, y: w }; tail = { x: 1.1, y: 0 }; }          // face down behind crossed paws
    J.body.position.y = damp(J.body.position.y, body.y, r, dt); J.body.rotation.x = damp(J.body.rotation.x, body.x, r, dt);
    J.head.rotation.x = damp(J.head.rotation.x, head.x, r, dt); J.head.rotation.y = damp(J.head.rotation.y, head.y, r, dt);
    for (const n in legs) J[n].rotation.x = damp(J[n].rotation.x, legs[n], pose === 'walk' ? 30 : r, dt);
    const cross = pose === 'gross' ? 0.32 : 0; J.fl.rotation.z = damp(J.fl.rotation.z, -cross, r, dt); J.fr.rotation.z = damp(J.fr.rotation.z, cross, r, dt);
    J.tail.rotation.x = damp(J.tail.rotation.x, tail.x, r, dt); J.tail.rotation.y = tail.y;
    for (const [sd, q] of [['L', 1], ['R', -1]]) J['ear' + sd].rotation.z = q * (pose === 'gross' ? -0.5 : 0.15 + Math.abs(Math.cos(this.phase)) * 0.25 * k);
    this.root.position.set(this.pos.x, city.ground(this.pos.x, this.pos.z), this.pos.z); this.root.rotation.y = this.yaw;
  }
}
