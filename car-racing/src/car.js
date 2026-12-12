// ─────────────────────────────────────────────────────────────────────────────
// Car: arcade vehicle physics + visual state (wheels, body roll, brake lights).
//
// The model is a "bicycle" car in 2D (x, z):
//   • velocity is split into a forward part (vf) and a sideways part (vl)
//   • throttle/brake change vf; drag and an off-road penalty slow it down
//   • steering turns the heading at  yawRate = vf / wheelbase · tan(steerAngle)
//   • tyres kill sideways velocity exponentially (rate = grip). Because the
//     heading turns before the velocity catches up, the car slides a little in
//     every corner. Lower grip or the handbrake make that slide a drift.
//   • nitro (v2): a 0..1 tank. Drifting and slipstreaming fill it; burning it
//     raises both acceleration and top speed.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { buildVehicle } from './vehicles.js';

const { clamp, damp } = THREE.MathUtils;

export class Car {
  constructor(spec, color, name, isPlayer = false) {
    Object.assign(this, buildVehicle(spec, color));
    this.spec = spec;
    this.color = color;
    this.name = name;
    this.isPlayer = isPlayer;

    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.vx = 0; this.vz = 0;
    this.vf = 0; this.vl = 0;
    this.yawRate = 0;
    this.steerAngle = 0;
    this.accelLong = 0;
    this.ctl = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

    // Nitro
    this.nitro = 0.3;         // tank level 0..1
    this.boosting = false;
    this.drafting = 0;        // 0..1, set each frame by the race from the car ahead
    this.drifting = false;

    // Race bookkeeping
    this.trackIndex = 0;
    this.progress = 0;        // samples travelled since the start line (negative on the grid)
    this.lateral = 0;
    this.onRoad = true;
    this.lapsDone = 0;
    this.lapStart = 0;
    this.lapTimes = [];
    this.finished = false;
    this.finishTime = 0;
  }

  /** Put the car on the track at sample i, `lat` metres left of centre, at rest. */
  place(track, i, lat = 0) {
    i = track.wrap(i);
    const p = track.points[i], s = track.sides[i];
    this.pos.set(p.x + s.x * lat, 0, p.z + s.z * lat);
    this.heading = track.heading(i);
    this.vx = this.vz = this.vf = this.vl = this.yawRate = this.steerAngle = 0;
    this.trackIndex = i;
    this.syncVisuals(0);
  }

  get speed() { return Math.hypot(this.vx, this.vz); }

  physics(dt, ctl, track) {
    const s = this.spec;
    this.ctl = ctl;

    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -fz, rz = fx; // right-hand vector
    let vf = this.vx * fx + this.vz * fz;
    let vl = this.vx * rx + this.vz * rz;
    const prevVf = vf;

    // Where are we on the track?
    const idx = track.nearest(this.pos, this.trackIndex);
    let d = idx - this.trackIndex;
    if (d > track.N / 2) d -= track.N; else if (d < -track.N / 2) d += track.N;
    this.progress += d;
    this.trackIndex = idx;
    this.lateral = track.lateral(this.pos, idx);
    this.onRoad = Math.abs(this.lateral) < track.halfWidth + 1.4;

    // Nitro: burn while held with the throttle down; earn by drifting and drafting.
    this.boosting = !!ctl.boost && ctl.throttle > 0 && this.nitro > 0.005 && vf > -1;
    this.drifting = this.onRoad && Math.abs(vl) > 2.6 && vf > 11;
    if (this.boosting) this.nitro -= dt * 0.3;
    if (this.drifting) this.nitro += dt * 0.2;
    this.nitro = clamp(this.nitro + dt * 0.09 * this.drafting, 0, 1);
    const boostK = this.boosting ? 1 : 0;

    const top = s.maxSpeed * (this.onRoad ? 1 : s.offroad) * (1 + 0.17 * boostK + 0.05 * this.drafting);

    // Engine: strong at low speed, tapering to zero at top speed.
    if (ctl.throttle > 0) {
      const r = clamp(vf / top, 0, 1);
      vf += s.accel * ctl.throttle * (1 - r * r) * (1 + 0.85 * boostK) * dt;
    }
    // Brake, then reverse once (nearly) stopped.
    if (ctl.brake > 0) {
      if (vf > 0.5) vf = Math.max(0, vf - s.brake * ctl.brake * dt);
      else vf = Math.max(-s.maxSpeed * 0.25, vf - s.accel * 0.6 * ctl.brake * dt);
    }
    // Aero + rolling resistance; grass/sand scrubs speed hard.
    vf -= vf * (0.08 + (this.onRoad ? 0 : 0.5)) * dt;
    if (vf > top) vf -= (vf - top) * 1.8 * dt;
    if (!ctl.throttle && !ctl.brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.5 * dt);
    if (ctl.handbrake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 7 * dt);

    // Tyre grip: bleed off sideways velocity. Handbrake lets the rear break loose.
    const grip = s.grip * (ctl.handbrake ? 0.2 : 1) * (this.onRoad ? 1 : 0.65);
    vl *= Math.exp(-grip * dt);

    // Steering lock shrinks with speed so the car stays drivable at 250 km/h.
    const lock = (0.55 * s.steer) / (1 + Math.abs(vf) / 24);
    this.steerAngle = damp(this.steerAngle, -ctl.steer * lock, 12, dt);
    this.yawRate = (vf / s.wheelbase) * Math.tan(this.steerAngle) * (ctl.handbrake ? 1.4 : 1);
    this.heading += this.yawRate * dt;

    // Recompose with the *old* axes: the new heading now disagrees with the velocity = slip.
    this.vx = fx * vf + rx * vl;
    this.vz = fz * vf + rz * vl;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;

    // Invisible wall well beyond the run-off so nobody gets lost.
    const limit = track.halfWidth + 24;
    if (Math.abs(this.lateral) > limit) {
      const sd = track.sides[idx], sg = Math.sign(this.lateral);
      const excess = Math.abs(this.lateral) - limit;
      this.pos.x -= sd.x * sg * excess; this.pos.z -= sd.z * sg * excess;
      const out = (this.vx * sd.x + this.vz * sd.z) * sg;
      if (out > 0) { this.vx -= sd.x * sg * out * 1.3; this.vz -= sd.z * sg * out * 1.3; }
      this.vx *= 0.97; this.vz *= 0.97;
    }

    this.vf = vf;
    this.vl = vl;
    this.accelLong = damp(this.accelLong, (vf - prevVf) / Math.max(dt, 1e-4), 6, dt);
  }

  /** Is the car visibly sliding / locking up? (for skid marks, smoke, tyre squeal) */
  get skidding() {
    return this.onRoad && (Math.abs(this.vl) > 3.5 || (this.ctl.handbrake && Math.abs(this.vf) > 6) ||
      (this.ctl.brake > 0.6 && this.vf > 22));
  }

  syncVisuals(dt) {
    this.root.position.set(this.pos.x, 0, this.pos.z);
    this.root.rotation.y = this.heading;

    // Body roll (outward in corners) and pitch (squat under power, dive under braking).
    const roll = clamp(this.vf * this.yawRate * 0.006, -0.09, 0.09);
    const pitch = clamp(-this.accelLong * 0.004, -0.06, 0.06);
    this.body.rotation.z = damp(this.body.rotation.z, roll, 8, dt || 1);
    this.body.rotation.x = damp(this.body.rotation.x, pitch, 8, dt || 1);

    for (const w of this.wheels) {
      w.spin.rotation.x += (this.vf / w.r) * dt;
      if (w.front) w.steer.rotation.y = this.steerAngle;
    }
    this.tailMat.emissiveIntensity = this.ctl.brake > 0.05 && this.vf > 0.5 ? 3.5 : 0.5;

    // Exhaust flames flicker and stretch while the nitro burns.
    for (const f of this.flames) {
      f.visible = this.boosting;
      if (this.boosting) f.scale.set(1, 1, 0.8 + Math.random() * 0.9);
    }
  }

  /** World positions of the two rear contact patches → out[0], out[1]. */
  rearWheels(out) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const lx = fz, lz = -fx; // left vector
    const { x, z } = this.rear;
    out[0].set(this.pos.x + fx * z + lx * x, 0, this.pos.z + fz * z + lz * x);
    out[1].set(this.pos.x + fx * z - lx * x, 0, this.pos.z + fz * z - lz * x);
    return out;
  }
}
