// ─────────────────────────────────────────────────────────────────────────────
// Cones and barriers that cars can knock over.
//
// A tiny rigid-body solver: each prop has a position, orientation, velocity and
// spin, and touches the ground at a few contact points (impulses + friction).
// Props sleep until a car hits them, so untouched ones cost almost nothing.
// They stand outside the kerbs, clear of the AI racing line.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './track.js';

const GRAVITY = 9.81;
const BUMPER = 0.45; // height at which cars hit things

// y values are relative to the centre of mass, `com` metres above the ground.
// k2 = squared radius of gyration, drag = share of the impact speed the car loses.
const CONE = {
  com: 0.2, k2: 0.06, drag: 0.004, half: new THREE.Vector3(0.22, 0.38, 0.22), boxY: 0.18,
  contacts: [[-0.23, -0.2, -0.23], [0.23, -0.2, -0.23], [-0.23, -0.2, 0.23], [0.23, -0.2, 0.23], [0, 0.56, 0]],
};
const BARRIER = {
  com: 0.36, k2: 0.3, drag: 0.05, half: new THREE.Vector3(0.24, 0.43, 0.95), boxY: 0.07,
  contacts: [-0.24, 0.24].flatMap((x) => [-0.95, 0.95].flatMap((z) => [[x, -0.36, z], [x * 0.55, 0.5, z]])),
};
for (const s of [CONE, BARRIER]) s.contacts = s.contacts.map((c) => new THREE.Vector3(...c));

function tint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
function coneGeometry() {
  const ring = (r1, r0, h, y, hex) => tint(new THREE.CylinderGeometry(r1, r0, h, 12).translate(0, y, 0), hex);
  return mergeGeometries([
    tint(new THREE.BoxGeometry(0.46, 0.05, 0.46).translate(0, 0.025, 0), 0x22252b),
    ring(0.125, 0.18, 0.28, 0.19, 0xff5a1f),
    ring(0.085, 0.125, 0.2, 0.43, 0xffffff),
    ring(0.035, 0.085, 0.23, 0.645, 0xff5a1f),
  ]).translate(0, -CONE.com, 0);
}
function barrierGeometry() {
  return mergeGeometries([
    new THREE.BoxGeometry(0.48, 0.3, 1.88).translate(0, 0.15, 0),
    new THREE.BoxGeometry(0.27, 0.56, 1.8).translate(0, 0.58, 0),
  ]).translate(0, -BARRIER.com, 0);
}

const r = new THREE.Vector3(), vel = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3();
const tmp = new THREE.Vector3(), centre = new THREE.Vector3(), near = new THREE.Vector3();
const dq = new THREE.Quaternion(), inv = new THREE.Quaternion(), mat = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);

/** Velocity of the point at offset `r` from the centre of mass → vel. */
const pointVel = (p) => vel.crossVectors(p.w, r).add(p.v);
/** How strongly a unit-mass prop resists an impulse along `dir` applied at `r`. */
const resist = (p, dir) => 1 + tmp.crossVectors(r, dir).lengthSq() / p.shape.k2;
function impulse(p, dir, j) {
  p.v.addScaledVector(dir, j);
  p.w.addScaledVector(tmp.crossVectors(r, dir), j / p.shape.k2);
}

export class Props {
  constructor(parent, track) {
    this.list = [];
    const rand = rng(track.N * 31 + 7);
    this.#place(track, rand);
    const cones = this.list.filter((p) => p.shape === CONE), barriers = this.list.filter((p) => p.shape === BARRIER);
    this.sets = [
      [cones, new THREE.InstancedMesh(coneGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), cones.length)],
      [barriers, new THREE.InstancedMesh(barrierGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.5 }), barriers.length)],
    ];
    barriers.forEach((p, i) => this.sets[1][1].setColorAt(i, new THREE.Color(p.red ? 0xd62828 : 0xf2f4f6)));
    for (const [list, mesh] of this.sets) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false; // props move, so the initial bounds go stale
      list.forEach((p, i) => { p.i = i; p.mesh = mesh; this.#write(p); });
      parent.add(mesh);
    }
  }

  #add(shape, track, i, lat, yaw, extra = {}) {
    const p = track.points[track.wrap(i)], s = track.sides[track.wrap(i)];
    const x = p.x + s.x * lat, z = p.z + s.z * lat;
    // Another part of the lap may pass close by: never put a prop on the road.
    if (track.distance(x, z) < track.halfWidth + 1.6) return;
    this.list.push({
      shape, pos: new THREE.Vector3(x, shape.com, z), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
      v: new THREE.Vector3(), w: new THREE.Vector3(), awake: false, still: 0, cool: 0, ...extra,
    });
  }

  /** Cones mark the way into each corner, barriers line the outside of it. */
  #place(track, rand) {
    const N = track.N, hw = track.halfWidth;
    let i = 25;
    while (i < N - 25) {
      if (track.curv[i] < 0.012) { i++; continue; }
      let end = i, peak = i;
      while (end < N - 25 && track.curv[end] >= 0.012) { if (track.curv[end] > track.curv[peak]) peak = end; end++; }
      const inside = track.turn[peak] || 1;
      for (let k = i - 8; k < peak; k += 4) this.#add(CONE, track, k, -inside * (hw + 2.3), rand() * 6);
      for (let k = peak - 6; k <= peak + 6; k += 3) this.#add(CONE, track, k, inside * (hw + 2.1), rand() * 6);
      for (let k = 0; k < 8; k++) {
        const at = peak + 4 + Math.round(k * 1.4);
        this.#add(BARRIER, track, at, -inside * (hw + 5), track.heading(at), { red: k % 2 === 0 });
      }
      i = end + 12;
    }
  }

  /** Advance awake props and test every car against nearby ones. onHit(prop, speed, car) */
  step(h, cars, onHit) {
    for (const p of this.list) {
      p.cool -= h;
      for (const c of cars) {
        const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
        if (dx * dx + dz * dz < 20) this.#hitCar(p, c, onHit);
      }
      if (p.awake) this.#integrate(p, h);
    }
  }

  #hitCar(p, c, onHit) {
    const rad = c.spec.radius * 0.85, fx = Math.sin(c.heading) * rad, fz = Math.cos(c.heading) * rad;
    for (const s of [1, -1]) { // the car's front and rear circles
      centre.set(c.pos.x + fx * s, BUMPER, c.pos.z + fz * s);
      // Closest point of the prop's box to that circle's centre.
      near.copy(centre).sub(p.pos).applyQuaternion(inv.copy(p.q).invert());
      const { half, boxY } = p.shape;
      near.y -= boxY;
      near.clamp(tmp.copy(half).negate(), half);
      near.y += boxY;
      r.copy(near).applyQuaternion(p.q);
      near.copy(r).add(p.pos);
      if (near.y > 1.4) continue; // flying over the car
      n.set(near.x - centre.x, 0, near.z - centre.z);
      const d = n.length();
      if (d >= rad) continue;
      if (d > 1e-3) n.divideScalar(d); else n.set(Math.sin(c.heading) * s, 0, Math.cos(c.heading) * s);
      p.pos.addScaledVector(n, rad - d);
      p.awake = true; p.still = 0;
      pointVel(p);
      const closing = (c.vx - vel.x) * n.x + (c.vz - vel.z) * n.z;
      if (closing <= 0) continue;
      impulse(p, n, (closing * 0.9) / resist(p, n));
      p.v.y += Math.min(closing * 0.1, 2.4);
      p.w.y += (Math.random() - 0.5) * closing * 0.4;
      p.w.clampLength(0, 22);
      c.vx -= n.x * closing * p.shape.drag; c.vz -= n.z * closing * p.shape.drag;
      if (closing > 1.5 && p.cool <= 0) { p.cool = 0.25; onHit?.(p, closing, c); }
    }
  }

  #integrate(p, h) {
    p.v.y -= GRAVITY * h;
    p.pos.addScaledVector(p.v, h);
    const spin = p.w.length();
    if (spin > 1e-5) p.q.premultiply(dq.setFromAxisAngle(tmp.copy(p.w).divideScalar(spin), spin * h)).normalize();

    let lowest = 0;
    for (const c of p.shape.contacts) {
      r.copy(c).applyQuaternion(p.q);
      const y = p.pos.y + r.y;
      if (y >= 0) continue;
      lowest = Math.min(lowest, y);
      pointVel(p);
      if (vel.y >= 0) continue;
      n.set(0, 1, 0);
      const jn = (-vel.y * (vel.y < -1 ? 1.25 : 1)) / resist(p, n);
      impulse(p, n, jn);
      // Coulomb friction, limited by the normal impulse.
      pointVel(p);
      t.set(vel.x, 0, vel.z);
      const slip = t.length();
      if (slip > 1e-4) { t.divideScalar(-slip); impulse(p, t, Math.min(0.55 * jn, slip / resist(p, t))); }
    }
    p.pos.y -= lowest;
    p.w.multiplyScalar(Math.exp(-(lowest < 0 ? 2.5 : 0.3) * h));

    const quiet = p.v.x ** 2 + p.v.z ** 2 < 0.02 && Math.abs(p.v.y) < 0.25 && p.w.lengthSq() < 0.08;
    p.still = quiet ? p.still + h : 0;
    if (p.still > 0.4) { p.awake = false; p.v.set(0, 0, 0); p.w.set(0, 0, 0); }
    p.dirty = true;
  }

  #write(p) {
    p.mesh.setMatrixAt(p.i, mat.compose(p.pos, p.q, ONE));
    p.mesh.instanceMatrix.needsUpdate = true;
    p.dirty = false;
  }

  /** Copy moved props to the GPU (once per rendered frame). */
  sync() { for (const p of this.list) if (p.dirty) this.#write(p); }
}
