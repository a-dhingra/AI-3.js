// ─────────────────────────────────────────────────────────────────────────────
// Colonies.
//
// RivalColony – a dirt mound with 6–7 red-eyed guards. They chase and bite you
//   when you get near, back off after a bite and give up if you run far enough.
//   Wear the colony's skin and they're friendly. Knock out 8 guards and the
//   colony surrenders for good (saved) and pays you 15 food.
//
// HomeColony – YOUR hill. Workers circle it, it grows as you deliver food, it
//   heals you, nothing attacks you on it, and from level 4 soldier escorts follow
//   you around and fight enemy ants and the spider.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Ant } from './ant.js';
import { textSprite } from './textures.js';
import { makeRing } from './effects.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const COLONY_TYPES = {
  gold: { name: 'GOLD', icon: '👑', color: '#ffc23a' },
  fire: { name: 'FIRE', icon: '🔥', color: '#ff5a2a' },
  toxic: { name: 'TOXIC', icon: '☣️', color: '#8dff2e' },
  holo: { name: 'HOLO', icon: '💎', color: '#d9b8ff' },
};

// Colony levels: food delivered → perks
export const LEVELS = [
  { lv: 1, food: 0, carry: 10, hearts: 3, escorts: 0, perk: 'A tiny hill. Bring food home to grow it.' },
  { lv: 2, food: 10, carry: 15, hearts: 3, escorts: 0, perk: 'Bigger back: carry 15 food at once.' },
  { lv: 3, food: 25, carry: 15, hearts: 4, escorts: 0, perk: '+1 heart. Tougher ant, more drama.' },
  { lv: 4, food: 45, carry: 15, hearts: 4, escorts: 2, perk: '2 soldier escorts now follow you and fight for you.' },
  { lv: 5, food: 70, carry: 25, hearts: 5, escorts: 2, perk: '+1 heart and carry 25 food at once.' },
  { lv: 6, food: 100, carry: 25, hearts: 5, escorts: 4, perk: '4 soldier escorts. You have a squad now.' },
  { lv: 7, food: 140, carry: 25, hearts: 5, escorts: 4, blessing: true, perk: 'QUEEN\'S BLESSING: super-fast sniff and fast healing.' },
];
export const levelFor = (food) => { let L = LEVELS[0]; for (const l of LEVELS) if (food >= l.food) L = l; return L; };
export const population = (food) => 12 + Math.floor(food * 9.5);

const KO_TIME = 11, AGGRO = 26, SURRENDER = 8;
// Guard bite: rear up for WINDUP seconds (your window to jump, dash or bite
// first), then lunge. Only lands if you're still within LUNGE_R.
const WINDUP = 0.42, START_R = 2.7, LUNGE_R = 2.3;

function moundMat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 1 });
}

// ─────────────────────────────────────────────────────────────────────────────
export class RivalColony {
  // cfg: { type, p: Vector3 (ground point), n?: guard count }
  constructor(G, b, cfg, biome) {
    this.G = G; this.biome = biome; this.type = cfg.type; this.p = cfg.p.clone();
    const T = this.info = COLONY_TYPES[cfg.type];
    // the mound (climbable)
    b.ellipsoid({ p: [this.p.x, this.p.y, this.p.z], s: [15, 10, 15], mat: moundMat('#6b4a2a') });
    b.ellipsoid({ p: [this.p.x + 9, this.p.y, this.p.z - 5], s: [8, 5.5, 8], mat: moundMat('#5c3f24') });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20), new THREE.MeshBasicMaterial({ color: '#0a0604' }));
    hole.position.set(this.p.x, this.p.y + 9.6, this.p.z); hole.rotation.x = -Math.PI / 2 + 0.1; G.scene.add(hole);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 4), new THREE.MeshStandardMaterial({ color: T.color, emissive: T.color, emissiveIntensity: 0.8 }));
    flag.position.set(this.p.x, this.p.y + 12, this.p.z); G.scene.add(flag);
    this.flag = flag;
    this.label = null;
    this.guards = [];
    const n = cfg.n ?? 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const ant = new Ant(G.scene, G.world, cfg.type, { eyes: '#ff2030', speed: 6.6, hz: 60, scale: 1.15, noShadow: G.lowQ });
      const home = this.p.clone().add(V(Math.cos(a) * 21, 0, Math.sin(a) * 21));
      ant.place(home.clone().add(V(0, 1, 0)), V(0, 1, 0), V(Math.cos(a + 1.6), 0, Math.sin(a + 1.6)));
      this.guards.push({ ant, state: 'idle', t: Math.random() * 3, wander: home.clone(), home, i });
    }
    this.alarmT = 0;
    this.refresh();
  }

  get raided() { return this.G.save.raided.includes(this.biome); }
  get kin() { return this.G.ant.skin === this.type; }
  get hostile() { return !this.raided && !this.kin; }
  get kos() { return this.G.save.raidKO[this.biome] || 0; }

  // Update the label / eye colour after skin changes or a surrender.
  refresh() {
    const T = this.info, hostile = this.hostile;
    if (this.label) { this.G.scene.remove(this.label); this.label.material.map.dispose(); }
    const txt = this.raided ? `${T.icon} ${T.name} COLONY · ALLIES 🤝` : this.kin ? `${T.icon} ${T.name} COLONY · KIN 🤝` : `${T.icon} ${T.name} COLONY ⚠️ ${this.kos}/${SURRENDER}`;
    this.label = textSprite(txt, 3.6, { color: '#120d1f', bg: hostile ? '#ff4060' : T.color, font: 'bold 56px Bungee, Arial Black, sans-serif' });
    this.label.position.set(this.p.x, this.p.y + 19, this.p.z);
    this.G.scene.add(this.label);
    for (const g of this.guards) {
      g.ant.setEyes(hostile ? '#ff2030' : null);
      if (!hostile && (g.state === 'chase' || g.state === 'retreat' || g.state === 'windup')) { g.state = 'home'; g.ant.rear = 0; }
    }
  }

  // Guards that powers / bites can knock out.
  targets() {
    if (!this.hostile) return [];
    return this.guards.filter((g) => g.state !== 'ko').map((g) => ({ pos: g.ant.pos, kind: 'ant', ref: g, threat: g.state === 'windup', hit: () => this.knockOut(g) }));
  }
  // Guards currently attacking (escorts go after these).
  attackers() { return this.hostile ? this.guards.filter((g) => g.state === 'chase' || g.state === 'retreat' || g.state === 'windup') : []; }

  // Allies (raided or kin) take food off your hands at their mound.
  isOn(pos) {
    const dx = pos.x - this.p.x, dz = pos.z - this.p.z;
    return Math.hypot(dx, dz) < 17 && pos.y - this.p.y < 14 && pos.y - this.p.y > -3;
  }

  knockOut(g) {
    if (g.state === 'ko' || !this.hostile) return false;
    const G = this.G;
    g.state = 'ko'; g.ant.koT = KO_TIME; g.ant.rear = 0;
    G.sfx.ko();
    G.hitStop(0.07); G.hud.shake(0.22);
    G.fx.burst(g.ant.pos.clone().addScaledVector(g.ant.n, 0.8), 14, { color: '#fff36b', speed: 2.5, life: 0.8, size: 0.35, gravity: -2, up: g.ant.n });
    G.save.raidKO[this.biome] = this.kos + 1; G.markDirty();
    if (this.kos >= SURRENDER) this.surrender();
    else { this.refresh(); G.hud.toast(`💫 KO! ${this.info.name} guards down: ${this.kos}/${SURRENDER}`, 2, true); }
    return true;
  }

  surrender() {
    const G = this.G;
    if (!G.save.raided.includes(this.biome)) G.save.raided.push(this.biome);
    G.markDirty();
    for (const g of this.guards) if (g.state !== 'ko') g.state = 'home';
    this.refresh();
    G.sfx.levelUp();
    G.hud.card('COLONY SURRENDERED', '🏳️', `${this.info.name} COLONY`, `They wave a tiny white flag and hand over 15 food as tribute. They're your allies now. Forever.`);
    G.addFood(15, 'tribute');
  }

  update(dt) {
    const G = this.G, pl = G.ant.pos;
    const canAttack = this.hostile && G.canBeAttacked();
    this.alarmT -= dt;
    this.flag.rotation.y += dt * 1.5;
    const plFromHome = pl.distanceTo(this.p);
    for (const g of this.guards) {
      const a = g.ant, d = a.pos.distanceTo(pl);
      const vis = a.updateLod(G.camera.position);
      if (g.state === 'idle' && d > 230) continue; // far away: freeze
      const move = _m.set(0, 0, 0);
      let boost = 1;
      switch (g.state) {
        case 'idle': {
          g.t -= dt;
          if (g.t <= 0 || a.pos.distanceTo(g.wander) < 2) {
            const ang = Math.random() * Math.PI * 2, r = 12 + Math.random() * 16;
            g.wander.set(this.p.x + Math.cos(ang) * r, this.p.y, this.p.z + Math.sin(ang) * r);
            g.t = 3 + Math.random() * 4;
          }
          move.subVectors(g.wander, a.pos); boost = 0.4;
          if (canAttack && d < AGGRO) this.aggro(g, true);
          break;
        }
        case 'chase': {
          if (!canAttack || d > 55 || plFromHome > 100) { g.state = 'home'; break; }
          move.subVectors(pl, a.pos);
          if (d < START_R) { g.state = 'windup'; g.t = WINDUP; G.sfx.windup(); }
          break;
        }
        case 'windup': {
          // stop, face you, rear up with glowing jaws… then lunge
          if (!canAttack) { g.state = 'home'; a.rear = 0; break; }
          g.t -= dt;
          a.rear = Math.min(1, a.rear + dt / WINDUP * 1.3);
          _f.subVectors(pl, a.pos).addScaledVector(a.n, -_f.dot(a.n));
          if (_f.lengthSq() > 1e-4) a.f.copy(_f.normalize());
          a.parts.eyeMat.emissiveIntensity = 2.2 + a.rear * 5;
          if (Math.random() < dt * 25) G.fx.burst(a.pos.clone().addScaledVector(a.n, 0.5).addScaledVector(a.f, 0.5), 1, { color: '#ff3040', speed: 1, life: 0.3, size: 0.25, gravity: 0 });
          if (g.t <= 0) {
            a.rear = 0; a.biteT = 0.25; a.parts.eyeMat.emissiveIntensity = 2.2;
            if (a.grounded) a.vel.copy(a.f).multiplyScalar(9); // the lunge
            G.sfx.bite();
            const hit = d < LUNGE_R && G.hurt(1, a.pos, 'BITTEN');
            if (!hit && d >= LUNGE_R) G.fact('dodge', '💨 Dodged! Guards rear up before they bite: jump, dash or bite first.');
            g.state = 'retreat'; g.t = hit ? 1.8 : 0.9;
          }
          break;
        }
        case 'retreat': {
          g.t -= dt;
          move.subVectors(a.pos, pl); boost = 0.8;
          if (g.t <= 0) g.state = canAttack && d < 50 ? 'chase' : 'home';
          break;
        }
        case 'ko': {
          a.koT -= dt;
          if (a.koT <= 0) { a.koT = 0; g.state = 'home'; }
          break;
        }
        case 'home': {
          move.subVectors(g.home, a.pos); boost = 0.7;
          if (a.pos.distanceTo(g.home) < 6) { g.state = 'idle'; g.t = 0; }
          if (canAttack && d < AGGRO * 0.7) this.aggro(g, false);
          break;
        }
      }
      if (move.lengthSq() > 1e-4) move.normalize();
      if (vis || g.state !== 'idle') a.update(dt, { move, sprint: false, jump: false, boost }, G.bounds);
    }
  }

  aggro(g, spread) {
    const G = this.G;
    g.state = 'chase';
    if (this.alarmT <= 0) {
      this.alarmT = 4;
      G.sfx.alarm();
      G.hud.toast(`⚠️ ${this.info.name} COLONY GUARDS SPOTTED YOU!`, 2.2, true);
      G.fact('rival', `⚔️ Rival colony! Bite (E) or use your power (F) to KO guards. KO ${SURRENDER} and they surrender. Or wear the ${this.info.name} skin and they'll think you're family.`);
    }
    if (spread) for (const o of this.guards) if (o !== g && o.state === 'idle' && o.ant.pos.distanceTo(g.ant.pos) < 35) o.state = 'chase';
  }

  dispose() { for (const g of this.guards) g.ant.detach(); }
}

// ─────────────────────────────────────────────────────────────────────────────
export class HomeColony {
  // cfg: { p: Vector3 (ground point) }
  constructor(G, b, cfg) {
    this.G = G; this.p = cfg.p.clone();
    const r = b.ellipsoid({ p: [this.p.x, this.p.y, this.p.z], s: [10, 6, 10], mat: moundMat('#8a5d34') });
    this.mesh = r.mesh; this.prim = r.prim;
    this.hole = new THREE.Mesh(new THREE.CircleGeometry(1.8, 20), new THREE.MeshBasicMaterial({ color: '#0a0604' }));
    this.hole.rotation.x = -Math.PI / 2; G.scene.add(this.hole);
    this.ring = makeRing('#c6ff3d', 0.92, 1); G.scene.add(this.ring);
    this.label = null;
    this.workers = [];
    this.escorts = [];
    this.level = 0;
    this.R = 10; this.H = 6;
    this.courier = null; this.courierCD = 8; this.fullT = 0;
  }

  setLevel(L) {
    const G = this.G;
    const grew = L.lv !== this.level;
    this.level = L.lv;
    this.R = 9 + L.lv * 1.8; this.H = 5 + L.lv * 1.3;
    this.prim.ex = this.prim.ez = this.R; this.prim.ey = this.H; this.prim.br = this.R;
    this.mesh.scale.set(this.R, this.H, this.R);
    this.hole.position.set(this.p.x, this.p.y + this.H - 0.05, this.p.z);
    this.ring.position.set(this.p.x, this.p.y + 0.3, this.p.z); this.ring.scale.setScalar(this.R + 4);
    if (this.label) { G.scene.remove(this.label); this.label.material.map.dispose(); }
    this.label = textSprite(`🏠 YOUR COLONY · LV${L.lv}`, 3.6, { color: '#120d1f', bg: '#c6ff3d', font: 'bold 56px Bungee, Arial Black, sans-serif' });
    this.label.position.set(this.p.x, this.p.y + this.H + 9, this.p.z); G.scene.add(this.label);
    // workers: more as the colony grows
    const want = Math.min(G.lowQ ? 8 : 18, 3 + L.lv * 2);
    while (this.workers.length < want) {
      const a = new Ant(G.scene, G.world, G.ant.skin, { lite: true, hz: 30 });
      this.workers.push({ ant: a, ang: Math.random() * Math.PI * 2, sp: (0.25 + Math.random() * 0.25) * (Math.random() < 0.5 ? -1 : 1), lane: Math.random() * 6, carry: Math.random() < 0.5 });
      a.setCarry(this.workers.at(-1).carry ? 1 : 0, '#ffcf6b');
    }
    if (grew) this.spawnEscorts(L.escorts);
  }

  spawnEscorts(n) {
    const G = this.G;
    while (this.escorts.length > n) this.escorts.pop().ant.detach();
    while (this.escorts.length < n) {
      const i = this.escorts.length;
      const a = new Ant(G.scene, G.world, G.ant.skin, { soldier: true, scale: 1.3, speed: 7.2, hz: 60, noShadow: G.lowQ });
      a.parts.root.traverse((o) => { if (o.isMesh) { o.material.userData.keepT = true; o.material.transparent = true; } }); // fades near the camera without shader swaps
      const p = G.ant.pos.clone().add(V((i % 2 ? 1 : -1) * 2, 1, -2 - i));
      a.place(p, V(0, 1, 0), G.ant.f.clone());
      this.escorts.push({ ant: a, i, biteT: 0 });
    }
  }

  // Put the escorts back at your side (new world, respawn).
  regroup() {
    const P = this.G.ant;
    for (const e of this.escorts) e.ant.place(P.pos.clone().addScaledVector(P.f, -2 - e.i).add(V((e.i % 2 ? 1 : -1) * 1.5, 0.6, 0)), V(0, 1, 0), P.f.clone());
  }

  // Re-skin workers/escorts after the player changes skin.
  reskin(skin) {
    for (const w of [...this.workers, ...this.escorts]) if (w.ant.skin !== skin) { const keep = w.ant.carryN; w.ant.setSkin(skin); w.ant.setCarry(keep, '#ffcf6b'); }
    for (const e of this.escorts) e.ant.parts.root.traverse((o) => { if (o.isMesh) { o.material.userData.keepT = true; o.material.transparent = true; } });
  }

  isOn(pos, pad = 3) {
    const dx = pos.x - this.p.x, dz = pos.z - this.p.z;
    return Math.hypot(dx, dz) < this.R + pad && pos.y - this.p.y < this.H + 4 && pos.y - this.p.y > -3;
  }

  update(dt, targets) {
    const G = this.G, t = G.t;
    this.ring.material.opacity = 0.35 + Math.sin(t * 3) * 0.2;
    this.ring.material.color.set(G.player.carry.length ? '#c6ff3d' : '#ffffff');
    // workers trundle around the hill (no physics needed: they live on flat ground)
    const camP = G.camera.position;
    for (const w of this.workers) {
      const a = w.ant;
      w.ang += (w.sp * dt * 12) / (this.R + 4 + w.lane);
      const r = this.R + 3 + w.lane;
      const y = this.p.y;
      a.pos.set(this.p.x + Math.cos(w.ang) * r, y + a.hover, this.p.z + Math.sin(w.ang) * r);
      a.n.set(0, 1, 0);
      const s = Math.sign(w.sp);
      a.f.set(-Math.sin(w.ang) * s, 0, Math.cos(w.ang) * s);
      a.grounded = true; a.speed01 = 0.8; a.walk += Math.abs(w.sp) * dt * 40;
      if (a.updateLod(camP, 40, 150)) a.syncMesh(dt);
    }
    this.updateEscorts(dt, targets);
    this.updateCourier(dt);
  }

  // ── Courier: when your back is FULL and you're far from home, a worker tunnels
  // up next to you to take the food. Walk into it to hand everything over.
  updateCourier(dt) {
    const G = this.G, P = G.ant, pl = G.player;
    this.courierCD -= dt;
    const full = pl.carry.length >= G.carryCap() && pl.mode === 'free' && G.state === 'play';
    this.fullT = full ? this.fullT + dt : 0;
    const c = this.courier;
    if (!c) {
      if (this.fullT > 2.5 && this.courierCD <= 0 && P.grounded && P.n.y > 0.6 && P.pos.distanceTo(this.p) > 55) {
        const ant = new Ant(G.scene, G.world, P.skin, { hz: 60, noShadow: G.lowQ });
        const spot = P.pos.clone().addScaledVector(P.f, 3.5).addScaledVector(P.n, 0.4);
        ant.place(spot, P.n.clone(), P.f.clone().negate());
        ant.parts.root.scale.setScalar(0.01);
        this.courier = { ant, state: 'up', t: 0 };
        G.sfx.dig();
        G.fx.burst(spot, 24, { color: '#8a5d34', speed: 4, life: 0.8, size: 0.5, gravity: -8, up: P.n });
        G.hud.toast('🐜 A courier from your colony tunnelled up to meet you! Walk into it to hand over your food.', 4, true);
      }
      return;
    }
    const a = c.ant;
    c.t += dt;
    if (c.state === 'up' || c.state === 'wait') {
      // pop out of the ground, then wait, facing you, waving its antennae
      const k = Math.min(1, c.t / 0.5);
      a.update(dt, { move: _m.set(0, 0, 0), sprint: false, jump: false }, G.bounds);
      a.parts.root.scale.setScalar(k);
      if (c.state === 'up' && k >= 1) c.state = 'wait';
      _f.subVectors(P.pos, a.pos).addScaledVector(a.n, -_f.dot(a.n));
      if (_f.lengthSq() > 1e-4) a.f.copy(_f.normalize());
      if (c.state === 'wait' && a.pos.distanceTo(P.pos) < 2.2 && pl.carry.length && pl.mode === 'free') {
        a.setCarry(pl.carry.length, G.cur.B.crumbColor);
        G.deliver('courier', a.pos);
        c.state = 'down'; c.t = 0;
      } else if (c.t > 25 || !pl.carry.length) { c.state = 'down'; c.t = 0; }
    } else if (c.state === 'down') {
      // burrow back home with the goods
      const k = Math.max(0, 1 - c.t / 0.6);
      a.parts.root.scale.setScalar(Math.max(0.001, k));
      a.syncMesh(dt);
      if (Math.random() < 0.5) G.fx.burst(a.pos, 2, { color: '#8a5d34', speed: 3, life: 0.6, size: 0.4, gravity: -8, up: a.n });
      if (k <= 0) { a.detach(); this.courier = null; this.courierCD = 40; }
    }
  }

  updateEscorts(dt, targets) {
    const G = this.G, P = G.ant;
    const right = _r.crossVectors(P.f, P.n).normalize();
    for (const e of this.escorts) {
      const a = e.ant;
      // pick a fight: the closest attacker near you
      let tgt = null, best = 30;
      for (const tg of targets) {
        const dd = tg.pos.distanceTo(P.pos);
        if (dd < best) { best = dd; tgt = tg; }
      }
      const move = _m.set(0, 0, 0);
      let sprint = false;
      if (tgt) {
        const dd = a.pos.distanceTo(tgt.pos);
        move.subVectors(tgt.pos, a.pos); sprint = dd > 6;
        if (dd < (tgt.kind === 'spider' ? 3.4 : 2.1)) {
          e.biteT += dt;
          if (e.biteT > 0.35) { e.biteT = 0; a.biteT = 0.25; G.sfx.bite(); tgt.hit('escort'); }
        } else e.biteT = 0;
      } else {
        // flank you on both sides (never directly behind, where the camera is)
        const row = Math.floor(e.i / 2);
        const side = (e.i % 2 ? 1 : -1) * (2.4 + row * 1.4);
        _s.copy(P.pos).addScaledVector(P.f, 0.4 - row * 1.6).addScaledVector(right, side);
        const dd = a.pos.distanceTo(_s);
        if (dd > 1.5) { move.subVectors(_s, a.pos); sprint = dd > 7; }
      }
      if (move.lengthSq() > 1e-4) move.normalize();
      a.update(dt, { move, sprint, jump: false }, G.bounds);
      a.setAlpha(THREE.MathUtils.clamp((a.pos.distanceTo(G.camera.position) - 1.2) / 2.5, 0.15, 1));
      // lost? catch up instantly
      if (a.pos.distanceTo(P.pos) > 45 && G.player.mode === 'free' && P.grounded) {
        a.place(P.pos.clone().addScaledVector(P.n, 0.4).addScaledVector(P.f, -1.5), P.n, P.f);
      }
    }
  }

  dispose() {
    for (const w of [...this.workers, ...this.escorts]) w.ant.detach();
    this.courier?.ant.detach();
  }
}

const _m = new THREE.Vector3(), _r = new THREE.Vector3(), _s = new THREE.Vector3(), _f = new THREE.Vector3();
