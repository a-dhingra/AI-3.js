// ─────────────────────────────────────────────────────────────────────────────
// The ant: procedural model + surface-walking controller.
//
// The ant keeps its own "up" (n). Each step it moves in the tangent plane, then
// gets projected back onto the SDF surface at hover height. The surface normal
// pulls n round smoothly, so walking into a wall becomes walking up it, and
// walking off a table edge wraps you round onto its side. Space lets go.
//
// Whenever n rotates, the same rotation is stored in `frameRot` so the camera
// (and anything else tied to the ant's frame) can be carried along with it.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const SKINS = {
  midnight: { name: 'Midnight', swatch: '#24243a', unlock: null },
  fire:     { name: 'Fire',     swatch: '#e2321f', unlock: { finds: 3, text: 'find 3 things' } },
  toxic:    { name: 'Toxic',    swatch: '#8dff2e', unlock: { crumbs: 20, text: 'collect 20' } },
  gold:     { name: 'Gold',     swatch: '#ffc23a', unlock: { worlds: 3, text: 'visit all 3 worlds' } },
  holo:     { name: 'Holo',     swatch: 'linear-gradient(135deg,#ffb3f0,#9ff3ff,#d7ffa8)', unlock: { crumbs: 60, text: 'collect 60' } },
};

function skinMaterial(id) {
  switch (id) {
    case 'fire': return new THREE.MeshPhysicalMaterial({ color: '#d42a18', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: '#ff9a40' });
    case 'toxic': return new THREE.MeshPhysicalMaterial({ color: '#6fe81c', emissive: '#1f6a00', emissiveIntensity: 0.6, roughness: 0.3, clearcoat: 1 });
    case 'gold': return new THREE.MeshPhysicalMaterial({ color: '#ffbf2e', metalness: 1, roughness: 0.22, clearcoat: 0.6 });
    case 'holo': return new THREE.MeshPhysicalMaterial({ color: '#f2eeff', metalness: 0.35, roughness: 0.18, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [200, 900], clearcoat: 1 });
    default: return new THREE.MeshPhysicalMaterial({ color: '#17172a', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 1, sheenColor: '#5a6cff', sheenRoughness: 0.4 });
  }
}

function seg(a, b, r1, r2, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, 8), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

function buildAntMesh(skin) {
  const root = new THREE.Group();     // positioned/oriented by the controller
  const body = new THREE.Group();     // bobs & squashes
  root.add(body);
  const mat = skinMaterial(skin);
  const S = (geo, sx, sy, sz, x, y, z, m = mat) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.scale.set(sx, sy, sz); mesh.position.set(x, y, z); mesh.castShadow = true; body.add(mesh); return mesh;
  };
  const sph = new THREE.SphereGeometry(1, 24, 16);

  // Gaster (abdomen) with segment stripes, petiole, thorax, head
  const gaster = S(sph, 0.3, 0.26, 0.4, 0, 0.1, -0.58);
  gaster.rotation.x = -0.25;
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#000', transparent: true, opacity: 0.25 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 24), stripeMat);
    s.scale.set(0.27 - i * 0.035, 0.235 - i * 0.03, 1); s.position.set(0, 0.11 + i * 0.03, -0.5 - i * 0.13); s.rotation.x = -0.25;
    body.add(s);
  }
  S(sph, 0.08, 0.09, 0.1, 0, 0.04, -0.2);
  S(sph, 0.08, 0.08, 0.08, 0, 0.07, -0.12);
  S(sph, 0.15, 0.14, 0.28, 0, 0.06, 0.06).rotation.x = 0.15;
  const head = new THREE.Group(); head.position.set(0, 0.12, 0.42); body.add(head);
  const hm = new THREE.Mesh(sph, mat); hm.scale.set(0.23, 0.2, 0.22); hm.castShadow = true; head.add(hm);

  // Big glossy eyes (cute > accurate)
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#05050a', roughness: 0.05, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(sph, eyeMat); e.scale.set(0.085, 0.1, 0.085); e.position.set(s * 0.17, 0.04, 0.1); head.add(e);
    const g = new THREE.Mesh(sph, glint); g.scale.setScalar(0.025); g.position.set(s * 0.2, 0.09, 0.16); head.add(g);
    const g2 = new THREE.Mesh(sph, glint); g2.scale.setScalar(0.012); g2.position.set(s * 0.215, 0.03, 0.175); head.add(g2);
    // mandible
    const md = seg(new THREE.Vector3(s * 0.08, -0.1, 0.16), new THREE.Vector3(s * 0.02, -0.13, 0.28), 0.03, 0.012, mat);
    head.add(md);
  }

  // Antennae (scape + funiculus) with glowing tips for the sniff ability
  const tipMat = new THREE.MeshStandardMaterial({ color: '#c6ff3d', emissive: '#c6ff3d', emissiveIntensity: 0.0 });
  const antennae = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * 0.08, 0.15, 0.12); head.add(g);
    const p0 = new THREE.Vector3(0, 0, 0), p1 = new THREE.Vector3(s * 0.12, 0.3, 0.05), p2 = new THREE.Vector3(s * 0.2, 0.32, 0.42);
    g.add(seg(p0, p1, 0.025, 0.02, mat));
    const f = new THREE.Group(); f.position.copy(p1); g.add(f);
    f.add(seg(new THREE.Vector3(), p2.clone().sub(p1), 0.018, 0.014, mat));
    const tip = new THREE.Mesh(sph, tipMat); tip.scale.setScalar(0.04); tip.position.copy(p2).sub(p1); f.add(tip);
    antennae.push({ g, f, s });
  }

  // Legs: 3 pairs on the thorax. Each = hip group → femur + (knee group → tibia).
  const legs = [];
  const spread = [0.45, 0.0, -0.5];
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.0, 0.16 - i * 0.12); body.add(hip);
      const knee = new THREE.Vector3(s * 0.42, 0.2, spread[i] * 0.45);
      const foot = new THREE.Vector3(s * 0.62, -0.32, spread[i] * 0.95);
      hip.add(seg(new THREE.Vector3(), knee, 0.035, 0.03, mat));
      const kg = new THREE.Group(); kg.position.copy(knee); hip.add(kg);
      kg.add(seg(new THREE.Vector3(), foot.clone().sub(knee), 0.028, 0.012, mat));
      // tripod gait: L1, R2, L3 move together
      const phase = ((i % 2 === 0) === (s < 0)) ? 0 : Math.PI;
      legs.push({ hip, kg, s, phase, i });
    }
  }

  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { root, body, head, legs, antennae, tipMat, mat };
}

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _g = new THREE.Vector3(), _q = new THREE.Quaternion();
const _m4 = new THREE.Matrix4(), _r = new THREE.Vector3();

export class Ant {
  constructor(scene, world, skin = 'midnight') {
    this.world = world;
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.n = new THREE.Vector3(0, 1, 0);
    this.f = new THREE.Vector3(0, 0, 1);
    this.vel = new THREE.Vector3();   // tangential velocity when grounded, full velocity in air
    this.grounded = true;
    this.airT = 0;
    this.hover = 0.33;
    this.walk = 0;
    this.speed01 = 0;
    this.frameRot = new THREE.Quaternion();
    this.surfaceTag = null;
    this.surfacePrim = null;
    this.fallStartY = 0;
    this.squash = 0;  // > 0 while squished
    this.sniffGlow = 0;
    this.setSkin(skin);
  }

  setSkin(id) {
    if (this.parts) { this.scene.remove(this.parts.root); this.parts.root.traverse((m) => m.geometry?.dispose?.()); }
    this.parts = buildAntMesh(id);
    this.scene.add(this.parts.root);
    this.skin = id;
  }

  attach(scene) { this.scene = scene; scene.add(this.parts.root); }

  place(pos, n = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(0, 0, 1)) {
    this.pos.copy(pos); this.n.copy(n).normalize();
    this.f.copy(f).addScaledVector(this.n, -f.dot(this.n)).normalize();
    this.vel.set(0, 0, 0); this.grounded = false; this.airT = 0.2; this.squash = 0;
    this.fallStartY = pos.y;
    this.syncMesh(0);
  }

  // ctrl: { move: Vector3 (world, length ≤ 1), sprint, jump }
  update(dt, ctrl, bounds) {
    this.frameRot.identity();
    // Ride moving platforms (roomba!): apply the platform's motion for this frame
    const sp = this.surfacePrim, p = this.pos;
    if (this.grounded && sp && sp.dynamic) {
      p.x += sp.vx; p.z += sp.vz;
      if (sp.vrot) {
        const a = sp.vrot, dx = p.x - sp.cx, dz = p.z - sp.cz, c = Math.cos(a), s = Math.sin(a);
        p.x = sp.cx + dx * c + dz * s; p.z = sp.cz - dx * s + dz * c;
        _q.setFromAxisAngle(_v2.set(0, 1, 0), a);
        this.f.applyQuaternion(_q); this.vel.applyQuaternion(_q); this.frameRot.premultiply(_q);
      }
    }
    const steps = Math.ceil(dt / (1 / 120));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h, ctrl, i === 0 && ctrl.jump);
    if (bounds) {
      let hit = false;
      if (p.x < bounds.minX) { p.x = bounds.minX; hit = true; }
      if (p.x > bounds.maxX) { p.x = bounds.maxX; hit = true; }
      if (p.z < bounds.minZ) { p.z = bounds.minZ; hit = true; }
      if (p.z > bounds.maxZ) { p.z = bounds.maxZ; hit = true; }
      this.hitBounds = hit;
    }
    this.syncMesh(dt);
  }

  step(dt, ctrl, jump) {
    const W = this.world, p = this.pos;
    W.gather(p.x, p.y, p.z, 6 + this.vel.length() * dt);
    const H = this.hover;

    if (this.grounded) {
      // Tag effects
      const tag = this.zoneTag || this.surfaceTag;
      let mult = ctrl.sprint ? 2.3 : 1;
      if (tag === 'sticky') mult *= 0.22;
      else if (tag === 'water') mult *= 0.55;
      else if (tag === 'grip') mult *= 1.2;
      const max = 5.2 * mult;

      // Desired tangential velocity
      _v.copy(ctrl.move).addScaledVector(this.n, -ctrl.move.dot(this.n));
      const ml = _v.length();
      if (ml > 1) _v.multiplyScalar(1 / ml);
      _v.multiplyScalar(max);
      const accel = ml > 0.01 ? 14 : 18;
      this.vel.lerp(_v, 1 - Math.exp(-accel * dt));
      this.vel.addScaledVector(this.n, -this.vel.dot(this.n));

      p.addScaledVector(this.vel, dt);

      // Stick to the surface: project onto the hover-offset level set
      let d = 0;
      for (let k = 0; k < 2; k++) {
        d = W.dist(p.x, p.y, p.z);
        W.normal(p.x, p.y, p.z, _g);
        if (d > H + 1.1) break;
        p.addScaledVector(_g, -(d - H));
      }
      this.surfacePrim = W.hit;
      this.surfaceTag = W.hit ? W.hit.tag : null;

      if (d > H + 1.1) { // surface vanished under us (moving platform, etc.)
        this.grounded = false; this.airT = 0; this.fallStartY = p.y;
        this.vel.addScaledVector(this.n, 0.5);
      } else {
        this.rotateUp(_g, 1 - Math.exp(-dt * 13));
      }

      if (jump && tag !== 'sticky') {
        this.grounded = false; this.airT = 0; this.fallStartY = p.y;
        this.vel.addScaledVector(this.n, 7.5);
        this.justJumped = true;
      }

      // Facing follows motion
      const sp2 = this.vel.length();
      this.speed01 = Math.min(1, sp2 / 5.2);
      this.curSpeed = sp2;
      if (sp2 > 0.3) {
        _v2.copy(this.vel).multiplyScalar(1 / sp2);
        this.f.lerp(_v2, 1 - Math.exp(-dt * 11));
      }
      this.f.addScaledVector(this.n, -this.f.dot(this.n));
      if (this.f.lengthSq() < 1e-6) this.f.copy(_v2.set(1, 0, 0)).addScaledVector(this.n, -this.n.x);
      this.f.normalize();
      this.walk += sp2 * dt * 3.4;
    } else {
      // Airborne: floaty ant physics (tiny terminal velocity — ants don't get fall damage!)
      this.airT += dt;
      this.vel.y -= 26 * dt;
      _v.copy(ctrl.move); _v.y = 0;
      this.vel.addScaledVector(_v, 10 * dt);
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 7) { this.vel.x *= 7 / hs; this.vel.z *= 7 / hs; }
      if (this.vel.y < -19) this.vel.y = -19;
      p.addScaledVector(this.vel, dt);
      this.speed01 *= 0.98;

      const d = W.dist(p.x, p.y, p.z);
      if (this.airT > 0.1 && d < H) {
        W.normal(p.x, p.y, p.z, _g);
        p.addScaledVector(_g, -(d - H));
        this.grounded = true;
        this.surfacePrim = W.hit; this.surfaceTag = W.hit?.tag ?? null;
        this.lastFall = this.fallStartY - p.y;
        this.landed = true;
        this.vel.addScaledVector(_g, -this.vel.dot(_g)).multiplyScalar(0.3);
        this.rotateUp(_g, 0.6);
      } else {
        // slowly right ourselves toward world up while falling
        this.rotateUp(_v2.set(0, 1, 0), 1 - Math.exp(-dt * 2.5));
      }
    }
  }

  // Rotate n toward target by fraction t; carry f, vel and accumulate frameRot.
  rotateUp(target, t) {
    _r.copy(this.n).lerp(target, t);
    if (_r.lengthSq() < 1e-8) _r.copy(target);
    _r.normalize();
    _q.setFromUnitVectors(this.n, _r);
    this.n.copy(_r);
    this.f.applyQuaternion(_q);
    if (this.grounded) this.vel.applyQuaternion(_q);
    this.frameRot.premultiply(_q);
  }

  syncMesh(dt) {
    const P = this.parts, t = performance.now() / 1000;
    const right = _v.crossVectors(this.n, this.f).normalize();
    const fwd = _v2.crossVectors(right, this.n).normalize();
    _m4.makeBasis(right, this.n, fwd);
    P.root.quaternion.setFromRotationMatrix(_m4);
    P.root.position.copy(this.pos).addScaledVector(this.n, -this.hover + 0.32);

    // Legs: tripod gait
    const amp = this.grounded ? Math.min(1, this.speed01 * 1.4) : 0.25;
    for (const L of P.legs) {
      const ph = this.walk + L.phase;
      L.hip.rotation.y = Math.sin(ph) * 0.42 * amp * L.s;
      L.hip.rotation.z = Math.max(0, Math.cos(ph)) * 0.35 * amp * L.s;
      L.kg.rotation.z = (this.grounded ? 0 : 0.5 * L.s) + Math.max(0, Math.cos(ph)) * 0.2 * amp * L.s;
    }
    // Body bob + squash when squished
    P.body.position.y = this.grounded ? Math.abs(Math.sin(this.walk * 2)) * 0.025 * amp : 0;
    const sq = this.squash;
    P.body.scale.set(1 + sq * 0.9, Math.max(0.12, 1 - sq * 0.88), 1 + sq * 0.5);
    P.head.rotation.x = Math.sin(t * 1.3) * 0.05;
    for (const A of P.antennae) {
      A.g.rotation.x = Math.sin(t * 3 + A.s) * 0.12 - this.speed01 * 0.15;
      A.f.rotation.y = Math.sin(t * 2.2 + A.s * 2) * 0.25;
      A.f.rotation.x = Math.sin(t * 4.1 + A.s) * 0.1;
    }
    this.sniffGlow = Math.max(0, this.sniffGlow - dt * 0.6);
    P.tipMat.emissiveIntensity = this.sniffGlow * 6;
  }
}
