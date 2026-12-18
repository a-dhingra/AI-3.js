// ─────────────────────────────────────────────────────────────────────────────
// The spider (THE TREE). An 8-legged boss that uses the same surface-walking
// controller as you, so it climbs bark, branches and leaves exactly like you do.
//
//   web     → hangs in its web, watching
//   leap    → you came within ~42 units: it jumps at you
//   chase   → faster than your walk, slower than your sprint
//   wrap    → it caught you; main.js runs the struggle meter
//   stunned → you broke free, or something hit it
//   return  → gave up (≈30 s, or you got ≈110 units away): reels itself back up
//             to the web on a silk line
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Ant, seg } from './ant.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AGGRO = 42, GIVE_UP_DIST = 110, GIVE_UP_T = 30, CATCH = 3.1;

function buildSpiderMesh() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const mk = (o) => { const m = new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6, transparent: true, ...o }); m.userData.keepT = true; return m; };
  const mat = mk({ color: '#1b1420', sheen: 1, sheenColor: '#6a3a8a' });
  const sph = new THREE.SphereGeometry(1, 24, 16);
  const S = (sx, sy, sz, x, y, z, m = mat, parent = body) => {
    const o = new THREE.Mesh(sph, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
  };
  // cephalothorax + big abdomen
  S(0.85, 0.55, 0.95, 0, 0.15, 0.45);
  const abd = S(1.25, 1.05, 1.55, 0, 0.5, -1.35);
  abd.rotation.x = -0.2;
  // red hourglass mark on top of the abdomen
  const red = mk({ color: '#ff1a2e', emissive: '#ff0018', emissiveIntensity: 1.6, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 3), red);
    c.position.set(0, 1.55, -1.35 + s * 0.26); c.rotation.x = s > 0 ? Math.PI / 2 + 0.2 : -Math.PI / 2 + 0.2; c.scale.z = 0.35;
    body.add(c);
  }
  // head with 8 red eyes and fangs
  const head = new THREE.Group(); head.position.set(0, 0.25, 1.2); body.add(head);
  S(0.55, 0.42, 0.5, 0, 0, 0, mat, head);
  const eye = mk({ color: '#ff2a2a', emissive: '#ff0010', emissiveIntensity: 2.4, roughness: 0.1 });
  for (const s of [-1, 1]) {
    S(0.13, 0.13, 0.13, s * 0.17, 0.2, 0.42, eye, head);
    S(0.09, 0.09, 0.09, s * 0.38, 0.17, 0.32, eye, head);
    S(0.07, 0.07, 0.07, s * 0.1, 0.36, 0.36, eye, head);
    S(0.06, 0.06, 0.06, s * 0.3, 0.33, 0.24, eye, head);
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 6), mk({ color: '#2a1a14' }));
    fang.position.set(s * 0.15, -0.3, 0.42); fang.rotation.x = Math.PI + 0.3; head.add(fang);
  }
  // 8 legs: hip → femur up and out → knee → tibia down to the ground
  const legs = [];
  const zs = [0.85, 0.5, 0.1, -0.3];
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.45, 0.1, zs[i]); body.add(hip);
      const fwd = [1.3, 0.5, -0.4, -1.2][i];
      const knee = V(s * 1.7, 1.4, fwd * 0.8);
      const foot = V(s * 3.3, -0.9, fwd * 1.6);
      hip.add(seg(V(0, 0, 0), knee, 0.13, 0.11, mat));
      const kg = new THREE.Group(); kg.position.copy(knee); hip.add(kg);
      kg.add(seg(V(0, 0, 0), foot.clone().sub(knee), 0.1, 0.04, mat));
      const ball = new THREE.Mesh(sph, mat); ball.scale.setScalar(0.13); kg.add(ball);
      const phase = ((i % 2 === 0) === (s < 0)) ? 0 : Math.PI;
      legs.push({ hip, kg, s, phase, i });
    }
  }
  const carry = new THREE.Group(); body.add(carry);
  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { root, body, head, legs, antennae: [], tipMat: new THREE.MeshBasicMaterial(), mat, carry, glints: [] };
}

export class Spider extends Ant {
  constructor(scene, world) {
    super(scene, world, 'spider', { speed: 8, hz: 60, hover: 1.0, airMaxH: 36, terminal: 50 });
    this.footY = 0.9;
  }
  buildMesh() { return buildSpiderMesh(); }
}

export class SpiderAI {
  // cfg: { web: Vector3 (web centre), n: Vector3 (web normal) }
  constructor(G, cfg) {
    this.G = G;
    this.web = cfg.web.clone();
    this.webN = cfg.n.clone().normalize();
    this.home = this.web.clone().addScaledVector(this.webN, 1.2);
    this.s = new Spider(G.scene, G.world);
    this.state = 'web';
    this.t = 0; this.chaseT = 0; this.cool = 4; this.stuckT = 0; this.lastD = 1e9; this.leapCD = 0;
    this.silk = new THREE.Line(new THREE.BufferGeometry().setFromPoints([this.web, this.web.clone()]), new THREE.LineBasicMaterial({ color: '#fff6e0', transparent: true, opacity: 0.8 }));
    this.silk.frustumCulled = false; this.silk.visible = false;
    G.scene.add(this.silk);
    this.hang();
  }

  get chasing() { return this.state === 'leap' || this.state === 'chase' || this.state === 'wrap'; }
  get pos() { return this.s.pos; }

  hang() {
    const s = this.s;
    s.pos.copy(this.home); s.n.copy(this.webN);
    s.f.set(0, -1, 0).addScaledVector(s.n, -s.n.y).normalize();
    s.vel.set(0, 0, 0); s.grounded = false; s.koT = 0;
  }

  // Can it go after you right now?
  canHunt() { return this.G.canBeAttacked(); }

  leapAt(target) {
    const s = this.s, g = 26;
    const d = target.clone().sub(s.pos);
    const T = THREE.MathUtils.clamp(d.length() / 26, 0.45, 1.5);
    s.vel.copy(d).multiplyScalar(1 / T); s.vel.y += 0.5 * g * T;
    s.grounded = false; s.airT = 0; s.fallStartY = s.pos.y;
    this.leapCD = 2.5;
    this.G.sfx.hiss();
  }

  startChase() {
    this.state = 'leap'; this.t = 0; this.chaseT = 0; this.stuckT = 0; this.lastD = 1e9;
    const p = this.G.ant.pos;
    this.leapAt(p.clone().addScaledVector(this.G.ant.vel, 0.5));
    this.G.hud.warn('🕷️ THE SPIDER IS COMING!');
    setTimeout(() => this.G.hud.warn(null), 1600);
    this.G.fact('spider', '🕷️ RUN! Sprint (Shift) is faster than the spider. Bite (E), your power (F) or your colony\'s soldiers can stun it.', true);
  }

  giveUp() {
    if (this.state === 'return' || this.state === 'web') return;
    this.state = 'return'; this.t = 0; this.s.koT = 0;
    this.silk.visible = true;
  }

  stun(sec = 3.5) {
    if (this.state === 'web' || this.state === 'return') return false;
    this.state = 'stunned'; this.t = sec; this.s.koT = sec;
    this.G.sfx.ko();
    this.G.fx.burst(this.s.pos.clone().addScaledVector(this.s.n, 1.5), 18, { color: '#fff36b', speed: 3, life: 0.9, size: 0.5, gravity: -2, up: this.s.n });
    return true;
  }

  // Bitten / burned / spat on / an escort jumped it.
  hit() {
    this.G.hitStop(0.08); this.G.hud.shake(0.3);
    if (this.state === 'wrap') { this.G.endWrap(true); return true; }
    return this.stun();
  }

  // Called by main.js when the struggle ends.
  release(escaped) {
    if (escaped) this.stun(3.5);
    else { this.state = 'chase'; this.giveUp(); this.cool = 18; } // you respawn near the web: give you time to leave
  }

  update(dt) {
    const G = this.G, s = this.s, pl = G.ant.pos;
    const B = G.bounds;
    this.cool -= dt; this.leapCD -= dt;
    const d = s.pos.distanceTo(pl);
    const move = _m.set(0, 0, 0);

    switch (this.state) {
      case 'web': {
        s.pos.copy(this.home).addScaledVector(this.webN, Math.sin(G.t * 0.8) * 0.3);
        s.walk += dt * 0.6; s.speed01 = 0.15;
        s.syncMesh(dt);
        if (this.cool <= 0 && d < AGGRO && this.canHunt()) this.startChase();
        break;
      }
      case 'leap':
      case 'chase': {
        this.chaseT += dt;
        if (this.state === 'leap' && s.grounded) this.state = 'chase';
        if (this.chaseT > GIVE_UP_T || d > GIVE_UP_DIST || !this.canHunt()) {
          if (G.player.mode === 'free') { this.giveUp(); break; }
        }
        if (s.grounded) move.subVectors(pl, s.pos).normalize();
        s.update(dt, { move, sprint: false, jump: false }, B);
        // stuck (wrong side of a branch)? leap again
        this.stuckT += dt;
        if (this.stuckT > 1.3) {
          if (d > this.lastD - 1.5 && d < AGGRO * 1.1 && s.grounded && this.leapCD <= 0) this.leapAt(pl.clone().addScaledVector(G.ant.n, 1));
          this.lastD = d; this.stuckT = 0;
        }
        if (d < CATCH && G.player.mode === 'free' && G.canBeAttacked()) {
          if (G.player.armorT > 0) { G.sfx.armor(); this.stun(2.5); G.hud.toast('🛡️ CLANG! The spider bounced off your gold armor.', 2.5, true); break; }
          this.state = 'wrap'; this.t = 0;
          G.startWrap(this);
        }
        break;
      }
      case 'wrap': {
        // sit on top of you, spinning silk
        _a.subVectors(s.pos, pl); _a.addScaledVector(G.ant.n, -_a.dot(G.ant.n));
        if (_a.lengthSq() < 0.01) _a.copy(G.ant.f);
        _a.normalize();
        s.pos.copy(pl).addScaledVector(_a, 2.4).addScaledVector(G.ant.n, 0.7);
        s.n.lerp(G.ant.n, 0.2).normalize();
        s.f.copy(_a).negate().addScaledVector(s.n, -_a.dot(s.n)).normalize();
        s.walk += dt * 9; s.speed01 = 0.6; s.grounded = true;
        s.syncMesh(dt);
        if (Math.random() < dt * 20) G.fx.burst(pl.clone().addScaledVector(G.ant.n, 0.4), 1, { color: '#ffffff', speed: 1.5, life: 0.5, size: 0.3, gravity: 0 });
        break;
      }
      case 'stunned': {
        this.t -= dt; s.koT = this.t;
        s.update(dt, { move, sprint: false, jump: false }, B);
        if (this.t <= 0) {
          s.koT = 0;
          if (this.chaseT < GIVE_UP_T && d < GIVE_UP_DIST && this.canHunt()) { this.state = 'chase'; this.stuckT = 0; this.lastD = 1e9; }
          else this.giveUp();
        }
        break;
      }
      case 'return': {
        // reel up the silk line, straight back to the web
        this.t += dt;
        _a.subVectors(this.home, s.pos);
        const L = _a.length();
        const step = Math.min(L, dt * (14 + this.t * 10));
        if (L > 0.01) s.pos.addScaledVector(_a, step / L);
        s.n.lerp(this.webN, Math.min(1, dt * 3)).normalize();
        s.f.set(0, -1, 0).addScaledVector(s.n, -s.n.dot(_b.set(0, -1, 0))).normalize();
        s.grounded = false; s.walk += dt * 3; s.speed01 = 0.3;
        s.syncMesh(dt);
        const a = this.silk.geometry.attributes.position;
        a.setXYZ(0, this.web.x, this.web.y + 0.5, this.web.z); a.setXYZ(1, s.pos.x, s.pos.y, s.pos.z); a.needsUpdate = true;
        if (L < 0.3) { this.state = 'web'; this.cool = Math.max(this.cool, 6); this.silk.visible = false; this.hang(); }
        break;
      }
    }

    // Fade out when it is right up against the camera so it never fills the screen
    const cd = G.camera.position.distanceTo(s.pos);
    s.setAlpha(THREE.MathUtils.clamp((cd - 2.5) / 5, 0.12, 1));
  }

  dispose() { this.s.detach(); this.G.scene.remove(this.silk); }
}

const _m = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
