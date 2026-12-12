// ─────────────────────────────────────────────────────────────────────────────
// AI driver. Produces the same {throttle, brake, steer, handbrake} controls a
// human would, so AI cars use the exact same physics as the player.
//
//   Steering: aim at a point further along the track (further at higher speed),
//             offset into a personal lane and biased toward the inside of turns.
//   Speed:    for each upcoming sample, the max cornering speed is
//             v = sqrt(aLat / curvature); we can only be going as fast as
//             sqrt(v² + 2·brake·distance) now, so braking starts in time.
//   Recovery: if stuck against something, reverse briefly with opposite lock.
//   Nitro:    fired on long straights once the tank is half full.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const { clamp } = THREE.MathUtils;
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class AIDriver {
  constructor(car, track, skill = 0.95, seed = Math.random()) {
    this.car = car;
    this.track = track;
    this.skill = skill;
    this.lane = (seed * 2 - 1) * track.halfWidth * 0.35;
    this.wobble = seed * 100;
    this.stuckT = 0;
    this.reverseT = 0;
  }

  control(dt, rubber = 1) {
    const c = this.car, s = c.spec, T = this.track;
    const speed = Math.max(c.vf, 0);

    // Reverse-out manoeuvre when stuck.
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      return { throttle: 0, brake: 1, steer: -Math.sign(T.lateral(c.pos, c.trackIndex)) || 1, handbrake: false };
    }

    // Target point ahead, in our lane, cutting toward the apex of the coming turn.
    const ahead = Math.round((7 + speed * 0.42) / T.spacing);
    const i = T.wrap(c.trackIndex + ahead);
    this.wobble += dt * 0.25;
    const apex = T.turn[i] * clamp(T.curv[i] * 40, 0, 1) * T.halfWidth * 0.55;
    const lane = clamp(this.lane + Math.sin(this.wobble) * 1.5 + apex, -T.halfWidth + 1.8, T.halfWidth - 1.8);
    const p = T.points[i], sd = T.sides[i];
    const desired = Math.atan2(p.x + sd.x * lane - c.pos.x, p.z + sd.z * lane - c.pos.z);
    const err = wrapAngle(desired - c.heading);
    const steer = clamp(-err * 2.4, -1, 1);

    // Speed planning
    const aLat = s.grip * 3.0 * this.skill;
    let target = s.maxSpeed * (c.onRoad ? 1 : s.offroad) * this.skill * rubber;
    let straight = true;
    for (let k = 2; k < 110; k += 3) {
      const curv = T.curv[T.wrap(c.trackIndex + k)];
      if (k < 70 && curv > 0.004) straight = false;
      if (curv < 1e-4) continue;
      const vCorner = Math.sqrt(aLat / curv);
      const allowed = Math.sqrt(vCorner * vCorner + 2 * s.brake * 0.6 * k * T.spacing);
      if (allowed < target) target = allowed;
    }
    // Ease off when pointing badly off-line (e.g. after a spin).
    target *= 1 - clamp(Math.abs(err) - 0.35, 0, 0.6);

    let throttle = 0, brake = 0;
    if (c.vf < target - 1) throttle = 1;
    else if (c.vf > target + 2.5) brake = clamp((c.vf - target) / 10, 0.25, 1);
    else throttle = 0.4;

    // Stuck detection
    if (throttle > 0 && Math.abs(c.vf) < 1.2) this.stuckT += dt; else this.stuckT = 0;
    if (this.stuckT > 1.6) { this.stuckT = 0; this.reverseT = 1.1; }

    const boost = straight && c.onRoad && throttle === 1 && Math.abs(err) < 0.15 && (c.boosting || c.nitro > 0.5);
    return { throttle, brake, steer, handbrake: false, boost };
  }
}
