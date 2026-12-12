// ─────────────────────────────────────────────────────────────────────────────
// Zib, a procedurally built and procedurally animated alien.
//
// Rig hierarchy (every joint is a THREE.Group so it can rotate independently):
//
//   root            world position + heading (driven by main.js)
//   └─ spin         pivot at belly height, used for the mid-air flip
//      └─ body      origin at the feet: squash & stretch, lean, bob, dance sway
//         ├─ torso, belly
//         ├─ neck ─ head ─ skull, eyes (blink + look), mouth, spots, antennae
//         ├─ shoulder ×2 ─ arm, hand, fingers
//         └─ hip ×2 ─ leg, foot
//
// No keyframes or imported models. Each frame update() computes a target pose
// from the alien's state (speed, airborne, mode) and eases every joint toward
// it, so switching between walk, jump, wave and dance blends smoothly.
// Antennae and squash use small springs for bouncy secondary motion.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const { damp, clamp } = THREE.MathUtils;
const SIDES = [-1, 1]; // index 0 = left (-x), index 1 = right (+x). The alien faces +z.
const HIP_HEIGHT = 1.2;

export class Alien {
  constructor() {
    this.mats = {
      skin: new THREE.MeshStandardMaterial({ color: 0x6ee05a, roughness: 0.42, metalness: 0.05 }),
      belly: new THREE.MeshStandardMaterial({ color: 0xd4f9b4, roughness: 0.6 }),
      spot: new THREE.MeshStandardMaterial({ color: 0x3e9a3a, roughness: 0.5 }),
      eyeWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 }),
      iris: new THREE.MeshStandardMaterial({ color: 0x7a3cff, roughness: 0.2 }),
      pupil: new THREE.MeshStandardMaterial({ color: 0x0b0b18, roughness: 0.05 }),
      mouth: new THREE.MeshStandardMaterial({ color: 0x2a0d2e, roughness: 0.8 }),
      glow: new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xff4fd8, emissiveIntensity: 2 }),
    };

    this.root = new THREE.Group();
    this.spin = new THREE.Group();
    this.spin.position.y = HIP_HEIGHT;
    this.body = new THREE.Group();
    this.body.position.y = -HIP_HEIGHT;
    this.root.add(this.spin);
    this.spin.add(this.body);

    this.#buildTorso();
    this.#buildHead();
    this.#buildLimbs();

    // Animation state
    this.phase = 0;              // walk cycle
    this.bob = 0;
    this.sq = 0; this.sqV = 0;   // squash spring (negative = squashed, positive = stretched)
    this.blinkT = 2; this.blinkP = 1;
    this.flash = 0;              // glow boost after a blast
    this.onStep = null;          // callback(worldFootPosition) for dust puffs
  }

  // ── Construction ───────────────────────────────────────────────────────────
  #mesh(geo, mat, parent) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent?.add(m);
    return m;
  }

  #buildTorso() {
    const torso = this.#mesh(new THREE.SphereGeometry(0.6, 32, 24), this.mats.skin, this.body);
    torso.scale.set(1, 1.15, 0.9);
    torso.position.y = 1.15;
    const belly = this.#mesh(new THREE.SphereGeometry(0.45, 32, 16), this.mats.belly, this.body);
    belly.scale.set(1, 1.2, 0.5);
    belly.position.set(0, 1.08, 0.34);
  }

  #buildHead() {
    this.neck = new THREE.Group();
    this.neck.position.y = 1.75;
    this.body.add(this.neck);
    this.head = new THREE.Group();
    this.head.position.y = 0.45;
    this.neck.add(this.head);

    const R = new THREE.Vector3(0.8, 0.63, 0.7); // skull radii
    const skull = this.#mesh(new THREE.SphereGeometry(1, 48, 32), this.mats.skin, this.head);
    skull.scale.copy(R);

    // Freckle-like spots placed on the skull surface.
    const onSkull = (x, y, z) => new THREE.Vector3(x, y, z).normalize().multiply(R);
    for (const [x, y, z, s] of [[-0.6, 0.6, 0.1, 0.12], [0.5, 0.75, -0.2, 0.1], [0.2, 0.9, 0.3, 0.07],
                                [-0.3, 0.5, -0.7, 0.11], [0.75, 0.2, -0.5, 0.09], [-0.8, 0.1, -0.3, 0.08]]) {
      const spot = this.#mesh(new THREE.SphereGeometry(s, 16, 8), this.mats.spot, this.head);
      spot.position.copy(onSkull(x, y, z));
      spot.scale.z = 0.35;
      spot.lookAt(spot.position.clone().multiplyScalar(2));
    }

    // Eyes: one big central eye, two small ones beside it.
    this.eyes = [];
    this.lookers = [];
    this.eyeMain = this.#makeEye(0.28, new THREE.Vector3(0, 0.05, 0.56), 0);
    this.#makeEye(0.13, new THREE.Vector3(-0.4, 0.3, 0.48), -0.55);
    this.#makeEye(0.13, new THREE.Vector3(0.4, 0.3, 0.48), 0.55);

    // Smile: the lower half of a torus.
    this.mouth = this.#mesh(new THREE.TorusGeometry(0.16, 0.035, 10, 28, Math.PI), this.mats.mouth, this.head);
    this.mouth.rotation.z = Math.PI;
    this.mouth.position.set(0, -0.24, 0.63);

    // Glow light so the antennae tint the face and the ground around Zib.
    this.glowLight = new THREE.PointLight(0xff4fd8, 2, 5, 2);
    this.glowLight.position.set(0, 1.2, 0.2);
    this.head.add(this.glowLight);

    // Antennae: two segments each, so they can bend like springy stalks.
    this.antennae = SIDES.map((s) => {
      const base = new THREE.Group();
      base.position.set(s * 0.28, 0.5, -0.05);
      this.head.add(base);
      this.#mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.45, 10), this.mats.skin, base).position.y = 0.22;
      const mid = new THREE.Group();
      mid.position.y = 0.44;
      base.add(mid);
      this.#mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.38, 10), this.mats.skin, mid).position.y = 0.19;
      const tip = this.#mesh(new THREE.SphereGeometry(0.09, 20, 14), this.mats.glow, mid);
      tip.position.y = 0.42;
      tip.castShadow = false;
      const baseZ = -s * 0.38;
      return { s, base, mid, baseZ, x: 0, z: baseZ, vx: 0, vz: 0 };
    });
  }

  /** An eye: white sphere + iris + pupil. `outer` positions/scales it, `blink`
   *  squashes it vertically, `look` slides the iris+pupil around. */
  #makeEye(r, pos, yaw) {
    const outer = new THREE.Group();
    outer.position.copy(pos);
    outer.rotation.y = yaw;
    outer.scale.setScalar(r);
    this.head.add(outer);
    const blink = new THREE.Group();
    outer.add(blink);
    this.#mesh(new THREE.SphereGeometry(1, 32, 24), this.mats.eyeWhite, blink);
    const look = new THREE.Group();
    blink.add(look);
    this.#mesh(new THREE.SphereGeometry(0.54, 24, 16), this.mats.iris, look).position.z = 0.57;
    this.#mesh(new THREE.SphereGeometry(0.29, 16, 12), this.mats.pupil, look).position.z = 0.9;
    this.eyes.push(blink);
    this.lookers.push(look);
    return outer;
  }

  #buildLimbs() {
    this.arms = SIDES.map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.56, 1.45, 0);
      this.body.add(pivot);
      this.#mesh(new THREE.CapsuleGeometry(0.1, 0.42, 6, 12), this.mats.skin, pivot).position.y = -0.32;
      const hand = new THREE.Group();
      hand.position.y = -0.66;
      pivot.add(hand);
      this.#mesh(new THREE.SphereGeometry(0.14, 16, 12), this.mats.skin, hand);
      for (const a of [-0.5, 0, 0.5]) { // three stubby fingers
        const f = this.#mesh(new THREE.CapsuleGeometry(0.04, 0.1, 4, 8), this.mats.skin, hand);
        f.position.set(Math.sin(a) * 0.12, -0.14 * Math.cos(a), 0.03);
        f.rotation.z = a;
      }
      return { s, pivot };
    });

    this.legs = SIDES.map((s) => {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.27, 0.72, 0);
      this.body.add(pivot);
      this.#mesh(new THREE.CapsuleGeometry(0.13, 0.3, 6, 12), this.mats.skin, pivot).position.y = -0.27;
      const foot = this.#mesh(new THREE.SphereGeometry(0.2, 20, 12), this.mats.skin, pivot);
      foot.scale.set(1, 0.5, 1.4);
      foot.position.set(0, -0.6, 0.08);
      return { s, pivot, foot };
    });
  }

  // ── Public helpers ─────────────────────────────────────────────────────────
  setSkin(hex) { this.mats.skin.color.set(hex); }
  setGlow(hex) {
    this.mats.glow.color.set(hex);
    this.mats.glow.emissive.set(hex);
    this.glowLight.color.set(hex);
  }
  setIris(hex) { this.mats.iris.color.set(hex); }

  eyeWorldPosition(target) { return this.eyeMain.getWorldPosition(target); }

  /** Called on take-off: stretch upward and flick the antennae. */
  jumpImpulse() {
    this.sqV += 4;
    for (const a of this.antennae) a.vx += 4;
  }

  /** Called on landing with the downward speed at impact. */
  landImpulse(impact) {
    this.sq = -clamp(impact * 0.022, 0.06, 0.32);
    this.sqV = 0;
    for (const a of this.antennae) a.vx -= impact * 0.5;
  }

  blast() { this.flash = 1; }

  // ── Per-frame animation ────────────────────────────────────────────────────
  /**
   * @param {number} dt seconds since last frame
   * @param {number} t  elapsed seconds
   * @param {{speed:number, grounded:boolean, vy:number, mode:string|null, flip:number, look:{x:number,y:number}}} st
   */
  update(dt, t, st) {
    const move = clamp(st.speed / 7, 0, 1.3); // 0 = standing, ~0.5 walking, ~1.3 sprinting

    // Walk cycle phase advances with speed. Each half-cycle is one footstep.
    const prev = this.phase;
    if (st.grounded && move > 0.02) this.phase += dt * (3 + st.speed * 1.5);
    const stepped = Math.floor(this.phase / Math.PI) !== Math.floor(prev / Math.PI);
    if (stepped && move > 0.35 && this.onStep) {
      const leg = this.legs[Math.floor(this.phase / Math.PI) % 2];
      this.onStep(leg.foot.getWorldPosition(new THREE.Vector3()));
    }

    // 1) Base pose: idle breathing + walk/run cycle.
    const sw = Math.sin(this.phase);
    const idle = 1 - clamp(move * 2, 0, 1);
    const P = {
      legX: [sw * 0.75 * move, -sw * 0.75 * move],
      armX: [-sw * 0.7 * move, sw * 0.7 * move],
      armZ: [-0.22 - move * 0.12 - Math.sin(t * 2) * 0.03 * idle, 0.22 + move * 0.12 + Math.sin(t * 2) * 0.03 * idle],
      bob: Math.abs(Math.cos(this.phase)) * 0.1 * move + Math.sin(t * 2) * 0.015,
      lean: move * 0.16,
      roll: sw * 0.06 * move,
      yaw: 0,
      headYaw: (Math.sin(t * 0.7) * 0.35 + Math.sin(t * 0.23) * 0.2) * idle + st.look.x * 0.35,
      headPitch: -st.look.y * 0.15,
      headRoll: 0,
      mouthX: 1, mouthY: 1,
    };

    // 2) Overrides for special states.
    if (!st.grounded) {
      const flap = Math.sin(t * 18) * 0.25;
      P.legX = [-0.7, 0.35];
      P.armX = [-0.3, -0.3];
      P.armZ = [-1.6 - flap, 1.6 + flap];
      P.bob = 0; P.roll = 0; P.lean = 0.1;
      P.mouthX = 0.6; P.mouthY = 2.6; // "Oooh!"
    }
    if (st.mode === 'wave') {
      P.armZ[1] = 2.6 + Math.sin(t * 14) * 0.35;
      P.armX[1] = -0.2;
      P.headRoll = 0.18;
      P.mouthY = 2;
    } else if (st.mode === 'dance' && st.grounded) {
      const d = t * 7;
      P.yaw = Math.sin(d * 0.5) * 0.5;
      P.bob = Math.abs(Math.sin(d)) * 0.18;
      P.armZ = [-(2.0 + Math.sin(d) * 0.6), 2.0 - Math.sin(d) * 0.6];
      P.armX = [Math.cos(d) * 0.4, -Math.cos(d) * 0.4];
      P.legX = [Math.sin(d) * 0.35, -Math.sin(d) * 0.35];
      P.headRoll = Math.sin(d) * 0.25;
      P.roll = Math.sin(d) * 0.12;
      P.lean = 0;
      P.mouthY = 2.2;
    }

    // 3) Ease every joint toward its target so states blend instead of snapping.
    const L = 16;
    this.legs.forEach((l, i) => { l.pivot.rotation.x = damp(l.pivot.rotation.x, P.legX[i], L, dt); });
    this.arms.forEach((a, i) => {
      a.pivot.rotation.x = damp(a.pivot.rotation.x, P.armX[i], L, dt);
      a.pivot.rotation.z = damp(a.pivot.rotation.z, P.armZ[i], L, dt);
    });
    this.bob = damp(this.bob, P.bob, L, dt);
    this.body.position.y = -HIP_HEIGHT + this.bob;
    this.body.rotation.x = damp(this.body.rotation.x, P.lean, 8, dt);
    this.body.rotation.z = damp(this.body.rotation.z, P.roll, 10, dt);
    this.body.rotation.y = damp(this.body.rotation.y, P.yaw, 10, dt);
    this.neck.rotation.y = damp(this.neck.rotation.y, P.headYaw, 6, dt);
    this.head.rotation.x = damp(this.head.rotation.x, P.headPitch, 6, dt);
    this.head.rotation.z = damp(this.head.rotation.z, P.headRoll, 8, dt);
    this.mouth.scale.x = damp(this.mouth.scale.x, P.mouthX, 12, dt);
    this.mouth.scale.y = damp(this.mouth.scale.y, P.mouthY, 12, dt);

    // 4) Squash & stretch spring (scales from the feet, so they stay planted).
    const stretch = st.grounded ? 0 : clamp(Math.abs(st.vy) * 0.012, 0, 0.15);
    this.sqV += ((stretch - this.sq) * 260 - this.sqV * 14) * dt;
    this.sq = clamp(this.sq + this.sqV * dt, -0.4, 0.4);
    this.body.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5);

    // 5) Front flip (double jump): rotate around the belly.
    if (st.flip >= 0) {
      const e = st.flip * st.flip * (3 - 2 * st.flip); // smoothstep
      this.spin.rotation.x = e * Math.PI * 2;
    } else {
      this.spin.rotation.x = 0;
    }

    // 6) Antennae: springs that lag behind the body's motion.
    for (const a of this.antennae) {
      const tx = -0.28 * move + clamp(st.vy * 0.04, -0.5, 0.5) + Math.sin(t * 2.2 + a.s) * 0.06 - this.sqV * 0.03;
      const tz = a.baseZ + Math.sin(t * 1.7 + a.s * 2) * 0.05 - this.body.rotation.z;
      a.vx += ((tx - a.x) * 90 - a.vx * 5) * dt; a.x += a.vx * dt;
      a.vz += ((tz - a.z) * 90 - a.vz * 5) * dt; a.z += a.vz * dt;
      a.base.rotation.set(a.x, 0, a.z);
      a.mid.rotation.set(a.x * 0.8, 0, (a.z - a.baseZ) * 0.8);
    }

    // 7) Blinking at random intervals.
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blinkT = 1.5 + Math.random() * 3.5; this.blinkP = 0; }
    if (this.blinkP < 1) this.blinkP = Math.min(1, this.blinkP + dt / 0.16);
    const open = 1 - Math.sin(this.blinkP * Math.PI) * 0.92;
    for (const e of this.eyes) e.scale.y = open;

    // 8) Pupils follow the mouse pointer.
    for (const l of this.lookers) {
      l.position.x = damp(l.position.x, st.look.x * 0.3, 10, dt);
      l.position.y = damp(l.position.y, st.look.y * 0.25, 10, dt);
    }

    // 9) Pulsing glow, boosted briefly after a blast.
    this.flash = Math.max(0, this.flash - dt * 3);
    this.mats.glow.emissiveIntensity = 1.6 + Math.sin(t * 3) * 0.5 + this.flash * 4;
    this.glowLight.intensity = 2 + Math.sin(t * 3) * 0.5 + this.flash * 12;
  }
}
