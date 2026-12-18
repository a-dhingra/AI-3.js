// ─────────────────────────────────────────────────────────────────────────────
// Hazards: telegraphed "strikes" that keep exploring spicy.
//
// Every so often, if the ant is out in the open (nothing solid overhead), a
// red ring locks onto its spot. A couple of seconds later something lands there:
//   stomp  – a giant striped sock (house)
//   bird   – a dive-bombing bird (tree)
//   pigeon – a pecking pigeon (street)
//   car    – a tyre rolls down the lane the ant is standing in (street road)
// Move away or get under cover. Chill mode turns all of this off.
//
// update() returns an event or null:
//   { kill: 'SQUISHED' }  stomps and cars are instant
//   { hurt: 'PECKED' }    pigeon pecks cost a heart
//   { grab: true }        the bird grabs you and carries you off (main.js runs
//                         the struggle; carry()/release() pose the bird)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { makeRing } from './effects.js';
import { canvasTex } from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

function sockMesh() {
  const stripes = canvasTex(64, 256, (g, w, h) => {
    const cols = ['#fffdf5', '#ff3ea5', '#fffdf5', '#2ee6ff', '#fffdf5', '#c6ff3d'];
    for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(0, (i * h) / 12, w, h / 12 + 1); }
  });
  const m = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.95 });
  const sole = new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 1 });
  const g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), sole);
  foot.scale.set(16, 9, 34); foot.position.set(0, 9, 8); g.add(foot);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 260, 32), m);
  leg.position.set(0, 140, -12); g.add(leg);
  const heel = new THREE.Mesh(new THREE.SphereGeometry(15.5, 24, 16), m);
  heel.position.set(0, 16, -12); g.add(heel);
  g.traverse((x) => { if (x.isMesh) { x.castShadow = true; } });
  return g;
}

function birdMesh(color = '#3b2f2a', belly = '#e9c39b') {
  const g = new THREE.Group();
  const bm = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), bm); body.scale.set(9, 9, 18); g.add(body);
  const bel = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: belly })); bel.scale.set(7.5, 7, 14); bel.position.set(0, -2.5, 2); g.add(bel);
  const head = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), bm); head.position.set(0, 6, 17); g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(2.4, 9, 12), new THREE.MeshStandardMaterial({ color: '#ffb21f' }));
  beak.rotation.x = Math.PI / 2; beak.position.set(0, 5, 26); g.add(beak);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), new THREE.MeshBasicMaterial({ color: '#000' })); eye.position.set(s * 5, 8, 21); g.add(eye);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), bm); wing.scale.set(22, 2, 11); wing.position.set(s * 20, 3, 0);
    wing.userData.side = s; g.add(wing);
  }
  const tail = new THREE.Mesh(new THREE.BoxGeometry(10, 1.5, 14), bm); tail.position.set(0, 2, -22); g.add(tail);
  g.traverse((x) => { if (x.isMesh) x.castShadow = true; });
  return g;
}

function pigeonMesh() {
  const g = birdMesh('#6c7486', '#8c94a8');
  // iridescent neck flash
  const neck = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#5b8f7a', iridescence: 1, roughness: 0.4 }));
  neck.position.set(0, 3, 12); g.add(neck);
  g.children.forEach((c) => { if (c.userData.side) { c.scale.set(10, 2.5, 16); c.position.x = c.userData.side * 8; } });
  return g;
}

function carMesh() {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(48, 20, 20, 48), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.9 }));
  g.add(tyre);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 30, 32), new THREE.MeshStandardMaterial({ color: '#c9ced8', metalness: 1, roughness: 0.25 }));
  hub.rotation.x = Math.PI / 2; g.add(hub);
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(6, 58, 32), new THREE.MeshStandardMaterial({ color: '#23252b', metalness: 0.6 }));
    sp.rotation.z = (i / 5) * Math.PI * 2; g.add(sp);
  }
  g.userData.spin = g;
  const wrap = new THREE.Group();
  wrap.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(900, 160, 420), new THREE.MeshStandardMaterial({ color: '#ff2f6d', metalness: 0.6, roughness: 0.3 }));
  body.position.set(-200, 130, -170); wrap.add(body);
  const light = new THREE.Mesh(new THREE.BoxGeometry(10, 26, 90), new THREE.MeshBasicMaterial({ color: '#fffbe0' }));
  light.position.set(255, 110, -90); wrap.add(light);
  wrap.traverse((x) => { if (x.isMesh) x.castShadow = true; });
  wrap.userData.wheel = g;
  return wrap;
}

export class Hazards {
  constructor(scene, cfg, sfx, hud) {
    this.scene = scene; this.cfg = cfg || {}; this.sfx = sfx; this.hud = hud;
    this.timer = 12 + Math.random() * 8;
    this.state = 'idle';
    this.target = new THREE.Vector3();
    this.ring = makeRing('#ff1f4b', 0.82, 1); this.ring.visible = false; scene.add(this.ring);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    this.shadow.renderOrder = 4; this.shadow.visible = false; scene.add(this.shadow);
    this.striker = null;
    const t = this.cfg.type;
    if (t === 'stomp') this.striker = sockMesh();
    else if (t === 'bird') this.striker = birdMesh();
    else if (t === 'pigeon') this.striker = pigeonMesh();
    if (this.striker) { this.striker.visible = false; scene.add(this.striker); }
    if (this.cfg.car) {
      this.car = carMesh(); this.car.visible = false; scene.add(this.car);
      this.lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.lane.visible = false; this.lane.renderOrder = 4; scene.add(this.lane);
      this.carTimer = 9 + Math.random() * 6;
      this.carState = 'idle';
    }
  }

  // o: { enabled: new strikes allowed, ghost: strikers can't see you, safe: impacts can't hurt you, view }
  update(dt, ant, world, o = {}) {
    const enabled = !!o.enabled, view = o.view || null;
    let ev = null;
    if (this.cfg.car) { const r = this.updateCar(dt, ant, enabled && !o.safe); if (r && !o.safe) ev = { kill: r }; }
    if (!this.striker) return ev;
    const t = this.cfg.type;

    if (this.state === 'idle') {
      this.striker.visible = false; this.ring.visible = false; this.shadow.visible = false;
      if (!enabled) return ev;
      this.timer -= dt;
      if (this.timer <= 0) {
        if (!o.ghost && this.canTarget(ant, world)) {
          this.state = 'tele'; this.t = 0;
          this.T = this.cfg.tele ?? 2.0;
          this.R = this.cfg.radius ?? 10;
          this.target.copy(ant.pos).addScaledVector(ant.n, -ant.hover);
          this.ring.visible = true; this.shadow.visible = true;
          this.ring.position.copy(this.target).y += 0.15;
          this.shadow.position.copy(this.target).y += 0.1;
          this.hud.warn(this.cfg.warn || 'MOVE!');
          this.sfx.warn();
          if (t === 'bird') this.sfx.screech();
          // strikes come in from where the camera is looking, so you can see them coming
          this.fwd = new THREE.Vector3(view ? view.x : 0, 0, view ? view.z : 1);
          if (this.fwd.lengthSq() < 1e-4) this.fwd.set(0, 0, 1);
          this.fwd.normalize();
          this.yaw = Math.atan2(this.fwd.z, this.fwd.x);
        } else this.timer = 2;
      }
    } else if (this.state === 'tele') {
      this.t += dt;
      const k = this.t / this.T;
      const pulse = 1 + Math.sin(this.t * 18) * 0.05;
      this.ring.scale.setScalar(this.R * (1.6 - k * 0.6) * pulse);
      this.ring.material.opacity = 0.5 + k * 0.5;
      this.shadow.scale.setScalar(this.R * (0.3 + k * 0.9));
      this.shadow.material.opacity = 0.2 + k * 0.45;
      this.poseStriker(k);
      if (this.t >= this.T) {
        // impact!
        const dx = ant.pos.x - this.target.x, dz = ant.pos.z - this.target.z;
        const dy = Math.abs(ant.pos.y - this.target.y);
        const hit = Math.hypot(dx, dz) < this.R && dy < 6 && !o.safe;
        this.state = 'after'; this.t = 0;
        if (hit) ev = t === 'bird' ? { grab: true } : t === 'pigeon' ? { hurt: this.cfg.death || 'PECKED' } : { kill: this.cfg.death || 'SQUISHED' };
        this.ring.visible = false;
        if (ev?.grab) { this.state = 'carry'; this.shadow.visible = false; }
        if (t === 'stomp') { this.sfx.stomp(); this.hud.shake(1); this.hud.dust?.(this.target, this.R); }
        else this.sfx.screech();
        this.hud.warn(null);
      }
    } else if (this.state === 'after') {
      this.t += dt;
      const k = Math.min(1, this.t / 1.4);
      this.shadow.material.opacity = 0.65 * (1 - k);
      this.poseStriker(1 + k);
      if (k >= 1) { this.state = 'idle'; this.timer = (this.cfg.every ?? 22) * (0.7 + Math.random() * 0.6); }
    } else if (this.state === 'carry') {
      this.flap(1.6);
    } else if (this.state === 'leave') {
      // fly off up and away from wherever it is
      this.t += dt;
      const s = this.striker;
      s.position.addScaledVector(this.leaveDir, dt * 160);
      s.position.y += dt * 120;
      s.lookAt(s.position.clone().add(this.leaveDir).add(new THREE.Vector3(0, 0.6, 0)));
      this.flap(1.3);
      this.shadow.material.opacity *= 0.9;
      if (this.t > 2.2) { this.state = 'idle'; this.timer = (this.cfg.every ?? 22) * (0.8 + Math.random() * 0.5); }
    }
    return ev;
  }

  flap(speed = 1) {
    const flap = Math.sin(performance.now() / (60 / speed));
    this.striker.children.forEach((c) => { if (c.userData.side) c.rotation.z = flap * 0.5 * c.userData.side; });
  }

  // The bird has you: hover just above the ant, talons first, flying along dir.
  carry(antPos, dir) {
    this.state = 'carry';
    this.ring.visible = false; this.shadow.visible = false;
    const s = this.striker;
    s.visible = true;
    s.position.copy(antPos).add(new THREE.Vector3(0, 10.5, 0)).addScaledVector(dir, -2);
    s.lookAt(s.position.x + dir.x * 10, s.position.y + 1.5, s.position.z + dir.z * 10);
  }

  // Let go (you escaped, or it dropped you in the nest) and fly away.
  release() {
    if (this.state !== 'carry') return;
    this.state = 'leave'; this.t = 0;
    this.leaveDir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    this.hud.warn(null);
  }

  // INFERNO: a diving bird bails out. Returns true if there was one to scare.
  scare() {
    if (this.cfg.type !== 'bird' || this.state !== 'tele') return false;
    this.state = 'leave'; this.t = 0;
    this.leaveDir = this.fwd ? this.fwd.clone().negate() : new THREE.Vector3(1, 0, 0);
    this.ring.visible = false;
    this.hud.warn(null);
    this.sfx.screech();
    return true;
  }

  canTarget(ant, world) {
    if (!ant.grounded || ant.n.y < 0.6) return false;
    if (this.cfg.maxY !== undefined && ant.pos.y > this.cfg.maxY) return false;
    if (this.cfg.minY !== undefined && ant.pos.y < this.cfg.minY) return false;
    // Open sky? Cast straight up and look for anything solid overhead.
    const o = ant.pos.clone().addScaledVector(ant.n, 1.2);
    const hit = world.raycast(o, UP, this.cfg.coverHeight ?? 220, (p) => !p.noCover && p.type !== 'plane');
    return hit < 0;
  }

  poseStriker(k) {
    const s = this.striker, T = this.target, t = this.cfg.type;
    s.visible = true;
    if (t === 'stomp') {
      // looms in ahead of you, lines up, then slams down; lifts straight up after
      const F = this.fwd;
      let fwd, y;
      // a real footstep: swings in low across the floor, then plants on you
      if (k < 0.8) { const u = k / 0.8; fwd = 190 - u * 150; y = 16 + Math.sin(k * 14) * 2; }
      else if (k <= 1) { const u = (k - 0.8) / 0.2; fwd = 40 * (1 - u); y = 16 * (1 - u) + Math.sin(u * Math.PI) * 10; }
      else { fwd = -(k - 1) * 60; y = (k - 1) * 330; }
      s.position.set(T.x + F.x * fwd, T.y + Math.max(0, y), T.z + F.z * fwd);
      s.rotation.y = Math.atan2(F.x, F.z);
    } else if (t === 'bird') {
      // swoop: come in on an arc, skim the target, leave
      const a = this.yaw;
      const u = k < 1 ? Math.pow(k, 2.2) : 1 + (k - 1);
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const pos = T.clone().addScaledVector(dir, (1 - u) * 260).add(new THREE.Vector3(0, Math.max(2, (1 - u) * 180 + (u > 1 ? (u - 1) * 160 : 0)), 0));
      if (u > 1) pos.addScaledVector(dir, -(u - 1) * 200);
      s.position.copy(pos);
      s.lookAt(T.x - dir.x * 100, pos.y - (u < 1 ? 40 : -40), T.z - dir.z * 100);
      const flap = Math.sin(performance.now() / 60);
      s.children.forEach((c) => { if (c.userData.side) c.rotation.z = flap * 0.5 * c.userData.side; });
    } else if (t === 'pigeon') {
      // walk in, then peck
      const a = this.yaw;
      const off = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const walk = k < 0.6 ? (1 - k / 0.6) * 120 : 0;
      s.position.copy(T).addScaledVector(off, 26 + walk);
      s.position.y = T.y + 26;
      s.lookAt(T.x, T.y + 26, T.z);
      let peck = 0;
      if (k > 0.85 && k < 1.25) peck = Math.sin(((k - 0.85) / 0.4) * Math.PI);
      s.rotation.x += peck * 0.9;
      s.position.y -= peck * 18;
    }
  }

  updateCar(dt, ant, enabled) {
    if (this.carState === 'idle') {
      this.car.visible = false; this.lane.visible = false;
      if (!enabled) return null;
      this.carTimer -= dt;
      const onRoad = ant.pos.z > this.cfg.car.minZ && ant.pos.y < 4;
      if (this.carTimer <= 0 && onRoad) {
        this.carState = 'tele'; this.ct = 0;
        this.laneZ = ant.pos.z;
        this.dirX = Math.random() < 0.5 ? 1 : -1;
        this.lane.visible = true;
        this.lane.position.set(ant.pos.x, 0.2, this.laneZ);
        this.lane.scale.set(900, 1, 44);
        this.hud.warn('🚗 CAR INCOMING!');
        this.sfx.horn();
      } else if (this.carTimer <= 0) this.carTimer = 2;
    } else if (this.carState === 'tele') {
      this.ct += dt;
      this.lane.material.opacity = 0.12 + Math.abs(Math.sin(this.ct * 9)) * 0.22;
      if (this.ct > 2.0) {
        this.carState = 'drive'; this.cx = ant.pos.x - this.dirX * 900; this.hud.warn(null); this.sfx.whoosh();
        this.car.visible = true;
      }
    } else if (this.carState === 'drive') {
      this.cx += this.dirX * 1100 * dt;
      this.lane.material.opacity *= 0.9;
      this.car.position.set(this.cx, 68, this.laneZ);
      this.car.rotation.y = this.dirX > 0 ? 0 : Math.PI;
      this.car.userData.wheel.rotation.z -= this.dirX * dt * 25 * (this.dirX > 0 ? 1 : -1);
      if (Math.abs(this.cx - ant.pos.x) < 30 && Math.abs(ant.pos.z - this.laneZ) < 22 && ant.pos.y < 8) {
        this.carState = 'idle'; this.carTimer = 14 + Math.random() * 10; this.hud.shake(1);
        return 'FLATTENED';
      }
      if (Math.abs(this.cx - ant.pos.x) > 1000) { this.carState = 'idle'; this.carTimer = 14 + Math.random() * 10; }
    }
    return null;
  }

  dispose() {
    for (const o of [this.ring, this.shadow, this.striker, this.car, this.lane]) if (o) this.scene.remove(o);
  }
}
