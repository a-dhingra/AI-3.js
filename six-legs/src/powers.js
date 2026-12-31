// ─────────────────────────────────────────────────────────────────────────────
// Combat: everyone can BITE (E). Each skin has its own POWER (F).
//
//   Midnight  SHADOW DASH  burst forward, bowling ants over
//   Fire      FIRE BLOW    flame cone.  SECRET: hold F ≈1 s → INFERNO, a 360°
//                          blast (long cooldown) that also scares off a diving
//                          bird. F while a bird has you burns you free.
//   Toxic     ACID SPIT    a glob that knocks out whatever it hits
//   Gold      GOLD ARMOR   5 s of invincibility
//   Holo      GHOST MODE   6 s invisible: enemies and birds ignore you
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { makeRing } from './effects.js';

export const POWERS = {
  midnight: { name: 'SHADOW DASH', icon: '💨', cd: 3, desc: 'burst forward, bowl ants over' },
  fire: { name: 'FIRE BLOW', icon: '🔥', cd: 2.2, desc: 'flame cone · secret tactics…' },
  toxic: { name: 'ACID SPIT', icon: '🧪', cd: 1.4, desc: 'ranged acid glob' },
  gold: { name: 'GOLD ARMOR', icon: '🛡️', cd: 16, dur: 5, desc: '5 s invincible' },
  holo: { name: 'GHOST MODE', icon: '👻', cd: 16, dur: 6, desc: '6 s invisible' },
};
export const INFERNO = { name: 'INFERNO', icon: '☄️', cd: 20, hold: 1.0 };
const BITE_CD = 0.55, BITE_R = 2.6;

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Powers {
  constructor(G) {
    this.G = G;
    this.reset();
  }

  reset() {
    this.cd = 0; this.biteCD = 0; this.infernoCD = 0;
    this.holdT = -1; this.charge = 0; this.dashT = 0;
    this.blows = 0;
    this.clear();
  }

  // Scene was rebuilt: drop anything that lived in the old one.
  clear() {
    for (const p of this.shots || []) this.G.scene.remove(p.m);
    this.shots = [];
    this.shell = null; this.infernoRing = null; this.ringT = -1;
  }

  get skin() { return this.G.ant.skin; }
  get def() { return POWERS[this.skin] || POWERS.midnight; }

  // Boost to feed into the ant controller while dashing.
  get dashing() { return this.dashT > 0; }

  update(dt, input) {
    const G = this.G, P = G.player;
    this.cd = Math.max(0, this.cd - dt);
    this.biteCD = Math.max(0, this.biteCD - dt);
    this.infernoCD = Math.max(0, this.infernoCD - dt);
    const free = G.state === 'play' && P.mode === 'free';

    // Burn free from a bird's talons
    if (G.state === 'play' && P.mode === 'grabbed' && this.skin === 'fire' && input.pressed('KeyF')) {
      G.sfx.fire();
      this.flame(G.ant.n, 30, 0.6);
      G.escapeGrab('burn');
    }

    if (free) {
      if (input.pressed('KeyE') && this.biteCD <= 0) this.bite();
      if (this.skin === 'fire') this.fireInput(dt, input);
      else if (input.pressed('KeyF')) {
        if (this.cd > 0) G.sfx.denied?.();
        else this.activate();
      }
    } else { this.holdT = -1; this.charge = 0; }

    // Dash in progress: knock over anything in the way
    if (this.dashT > 0) {
      this.dashT -= dt;
      G.fx.burst(G.ant.pos, 3, { color: '#7b6cff', speed: 1, life: 0.5, size: 0.5, gravity: 0, spread: 0.4 });
      for (const tg of G.targets()) if (tg.pos.distanceTo(G.ant.pos) < 2.8) tg.hit('dash');
    }

    this.updateShots(dt);
    this.updateFx(dt);
    this.hud();
  }

  fireInput(dt, input) {
    const G = this.G;
    if (input.pressed('KeyF')) {
      this.holdT = 0;
      if (this.cd <= 0) this.activate(); else G.sfx.denied?.();
    }
    if (this.holdT >= 0) {
      if (!input.held('KeyF')) { this.holdT = -1; this.charge = 0; return; }
      this.holdT += dt;
      if (this.infernoCD <= 0 && this.holdT > 0.2) {
        this.charge = Math.min(1, (this.holdT - 0.2) / (INFERNO.hold - 0.2));
        if (Math.random() < dt * 30) G.fx.burst(G.ant.pos.clone().addScaledVector(G.ant.n, 0.4), 1, { color: '#ff9a2a', speed: 2, life: 0.4, size: 0.4, gravity: 2, up: G.ant.n });
        if (this.charge >= 1) { this.inferno(); this.holdT = -1; this.charge = 0; }
      }
    }
  }

  // ── E: bite ─────────────────────────────────────────────────────────────
  bite() {
    const G = this.G, A = G.ant;
    this.biteCD = BITE_CD;
    A.biteT = 0.25;
    G.sfx.bite();
    let best = null, bd = 1e9;
    for (const tg of G.targets()) {
      _v.subVectors(tg.pos, A.pos);
      const d = _v.length();
      const r = tg.kind === 'spider' ? BITE_R + 1.6 : BITE_R;
      if (d > r) continue;
      if (d > 1 && _v.dot(A.f) / d < -0.2) continue; // has to be roughly in front
      const sc = d - (tg.threat ? 1.5 : 0); // the guard about to bite you comes first
      if (sc < bd) { bd = sc; best = tg; }
    }
    const L = G.lockTarget();
    if (L && L.pos.distanceTo(A.pos) < (L.kind === 'spider' ? BITE_R + 2.4 : BITE_R + 0.8)) best = L; // locked: bite that one
    if (best) best.hit('bite');
    G.fact('bite', '🦷 Bite (E) knocks out enemy ants. Your skin\'s power is on F.');
  }

  // ── F: skin power ───────────────────────────────────────────────────────
  // Turn to face the locked target (dash / fire aim where you locked on).
  faceLock(maxD) {
    const G = this.G, A = G.ant, L = G.lockTarget();
    if (!L || L.pos.distanceTo(A.pos) > maxD) return;
    _v.subVectors(L.pos, A.pos).addScaledVector(A.n, -_v.dot(A.n));
    if (_v.lengthSq() > 1e-4) A.f.copy(_v.normalize());
  }

  activate() {
    const G = this.G, A = G.ant, D = this.def;
    this.cd = D.cd;
    if (this.skin === 'midnight') this.faceLock(20);
    if (this.skin === 'fire') this.faceLock(14);
    switch (this.skin) {
      case 'midnight': {
        this.dashT = 0.32;
        G.sfx.dash();
        if (A.grounded) A.vel.copy(A.f).multiplyScalar(A.maxSpeed * 4);
        break;
      }
      case 'fire': {
        G.sfx.fire();
        this.flame(A.f, 40, 0.35);
        this.blows++;
        for (const tg of G.targets()) {
          _v.subVectors(tg.pos, A.pos);
          const d = _v.length();
          if (d < 10 && (d < 1.5 || _v.dot(A.f) / d > 0.78)) tg.hit('fire');
        }
        if (this.blows === 4) G.fact('inferno-hint', '🔥 SECRET TACTICS: your flames feel like they want more… try HOLDING F.');
        break;
      }
      case 'toxic': {
        G.sfx.spit();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: '#9bff3a' }));
        m.position.copy(A.pos).addScaledVector(A.n, 0.5).addScaledVector(A.f, 0.6);
        G.scene.add(m);
        // aim along the camera, but never into the ground
        G.camera.getWorldDirection(_w);
        const dir = _w.clone().addScaledVector(A.f, 0.8).normalize();
        if (dir.dot(A.n) < 0.05) dir.addScaledVector(A.n, 0.05 - dir.dot(A.n)).normalize();
        // gentle aim assist: lock onto a hostile roughly where you're aiming
        let lock = null, best = 0.8;
        const L = G.lockTarget();
        if (L && L.pos.distanceTo(m.position) < 32) { lock = L; best = 2; }
        for (const tg of G.targets()) {
          _v.subVectors(tg.pos, m.position);
          const d = _v.length();
          if (d > 16 || d < 0.5 || best > 1) continue;
          const c = _v.dot(dir) / d;
          if (c > best) { best = c; lock = tg; }
        }
        const SPEED = 36;
        if (lock) {
          _v.subVectors(lock.pos, m.position);
          const T = _v.length() / SPEED;
          this.shots.push({ m, vel: _v.multiplyScalar(1 / T).add(new THREE.Vector3(0, 7 * T, 0)), life: 1.6 }); // 7 = ½·gravity: arc lands on target
        } else this.shots.push({ m, vel: dir.multiplyScalar(SPEED).addScaledVector(A.n, 3), life: 1.6 });
        break;
      }
      case 'gold': {
        G.player.armorT = D.dur;
        G.sfx.armor();
        G.hud.toast('🛡️ GOLD ARMOR: invincible for 5 s', 2, true);
        break;
      }
      case 'holo': {
        G.player.ghostT = D.dur;
        A.setAlpha(0.28);
        G.sfx.ghost();
        G.hud.toast('👻 GHOST MODE: nothing can see you for 6 s', 2, true);
        break;
      }
    }
  }

  inferno() {
    const G = this.G, A = G.ant;
    this.infernoCD = INFERNO.cd;
    G.sfx.inferno();
    G.hud.shake(0.6);
    for (let i = 0; i < 4; i++) G.fx.burst(A.pos.clone().addScaledVector(A.n, 0.5), 60, { color: ['#ff3a1a', '#ff9a2a', '#ffd23f', '#fff1a0'][i], speed: 16, life: 0.9, size: 1.1, gravity: 1, spread: 1 });
    if (!this.infernoRing) { this.infernoRing = makeRing('#ff7a2a', 0.7, 1); }
    G.scene.add(this.infernoRing);
    this.infernoRing.position.copy(A.pos);
    this.infernoRing.quaternion.setFromUnitVectors(_w.set(0, 1, 0), A.n);
    this.ringT = 0;
    let n = 0;
    for (const tg of G.targets()) if (tg.pos.distanceTo(A.pos) < 18 && tg.hit('inferno')) n++;
    if (G.hazards?.scare()) G.hud.toast('☄️ INFERNO! The bird noped right out of there.', 3, true);
    else G.hud.toast(n ? `☄️ INFERNO! ${n} down.` : '☄️ INFERNO!', 2.5, true);
    G.fact('inferno', '☄️ You found SECRET TACTICS: INFERNO. Hold your power button to charge it. It even scares off diving birds.');
  }

  flame(dir, n, spread) {
    const G = this.G, A = G.ant;
    const o = A.pos.clone().addScaledVector(A.n, 0.35).addScaledVector(A.f, 0.5);
    const up = dir.clone().multiplyScalar(1.6);
    G.fx.burst(o, n, { color: '#ff5a1a', speed: 14, life: 0.55, size: 0.9, gravity: 2, up, spread });
    G.fx.burst(o, n / 2, { color: '#ffd23f', speed: 11, life: 0.4, size: 0.7, gravity: 2, up, spread: spread * 0.7 });
  }

  updateShots(dt) {
    const G = this.G, W = G.world;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.vel.y -= 14 * dt;
      s.m.position.addScaledVector(s.vel, dt);
      const p = s.m.position;
      let done = s.life <= 0;
      if (Math.random() < 0.6) G.fx.burst(p, 1, { color: '#9bff3a', speed: 0.5, life: 0.35, size: 0.35, gravity: -2 });
      for (const tg of G.targets()) if (tg.pos.distanceTo(p) < (tg.kind === 'spider' ? 2.8 : 1.6)) { tg.hit('acid'); done = true; break; }
      if (!done && s.life < 1.52) { W.gather(p.x, p.y, p.z, 2); if (W.dist(p.x, p.y, p.z) < 0.3) done = true; } // short grace so it clears the ground
      if (done) {
        G.fx.burst(p, 16, { color: '#9bff3a', speed: 4, life: 0.6, size: 0.45, gravity: -6 });
        G.scene.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose();
        this.shots.splice(i, 1);
      }
    }
  }

  updateFx(dt) {
    const G = this.G, P = G.player, A = G.ant;
    // gold shell
    if (P.armorT > 0) {
      if (!this.shell) {
        this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffc23a', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      }
      if (!this.shell.parent) G.scene.add(this.shell);
      this.shell.position.copy(A.pos).addScaledVector(A.n, 0.15);
      this.shell.scale.setScalar(1.05 + Math.sin(G.t * 12) * 0.05);
      this.shell.material.opacity = P.armorT < 1.2 ? (Math.sin(G.t * 30) > 0 ? 0.3 : 0.08) : 0.3;
    } else if (this.shell?.parent) this.shell.parent.remove(this.shell);
    // inferno ring
    if (this.ringT >= 0) {
      this.ringT += dt;
      const k = this.ringT / 0.7;
      this.infernoRing.scale.setScalar(1 + k * 18);
      this.infernoRing.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { this.infernoRing.parent?.remove(this.infernoRing); this.ringT = -1; }
    }
  }

  hud() {
    const D = this.def;
    const fire = this.skin === 'fire';
    const active = this.skin === 'gold' ? this.G.player.armorT : this.skin === 'holo' ? this.G.player.ghostT : 0;
    this.G.hud.power({
      icon: D.icon, name: D.name,
      frac: D.cd ? this.cd / D.cd : 0, cd: this.cd,
      active: active > 0 ? active : 0,
      charge: fire && this.charge > 0 ? this.charge : 0,
      inferno: fire && this.G.save.facts.includes('inferno') ? (this.infernoCD > 0 ? this.infernoCD : 0) : null,
      bite: this.biteCD / BITE_CD,
    });
  }
}
