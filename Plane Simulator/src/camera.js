// ─────────────────────────────────────────────────────────────────────────────
// Camera rig with five views:
//   COCKPIT  first person from the pilot's seat; drag to look around (springs
//            back when released), wheel zooms; slight G and runway shake
//   CHASE    third person behind the aircraft; follows heading and some pitch
//            but keeps the horizon level; drag to swing around, wheel zooms
//   ORBIT    free orbit around the aircraft in world space (great for
//            watching gear and control surfaces move)
//   TOWER    from the nearest control tower, zooming to keep the plane framed
//   FLY-BY   a fixed spot ahead of the aircraft; it roars past
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const VIEWS = ['COCKPIT', 'CHASE', 'ORBIT', 'TOWER', 'FLY-BY'];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const damp = (k, dt) => 1 - Math.exp(-k * dt);

export class CameraRig {
  constructor(camera) {
    this.cam = camera;
    this.mode = 1;
    this.look = { yaw: 0, pitch: 0 };
    this.orbit = { yaw: 2.4, pitch: 0.18, zoom: 1 };
    this.chase = { yaw: 0, pitch: 0, zoom: 1 };
    this.cockpitFov = 68;
    this.smoothYaw = null;
    this.smoothPitch = 0;
    this.flyby = null;
    this.shake = 0;
  }

  get name() { return VIEWS[this.mode]; }
  set(i) { this.mode = (i + VIEWS.length) % VIEWS.length; this.flyby = null; this.look.yaw = this.look.pitch = 0; }
  next() { this.set(this.mode + 1); }
  resetView() { this.look.yaw = this.look.pitch = 0; this.chase.yaw = this.chase.pitch = 0; this.chase.zoom = this.orbit.zoom = 1; this.cockpitFov = 68; }

  /** fm: FlightModel; spec; model root; look: input.look; ground(x,z); towers: Vector3[] */
  update(dt, fm, spec, root, look, ground, towers) {
    const cam = this.cam;
    const tel = fm.tel;
    if (look.reset) this.resetView();
    const P = fm.pos;
    let fov = 60, near = 0.5;
    const size = Math.max(spec.length, spec.span);

    if (this.mode === 0) {
      // ── Cockpit ──
      this.look.yaw = clamp(this.look.yaw - look.dx * 0.005, -2.7, 2.7);
      this.look.pitch = clamp(this.look.pitch - look.dy * 0.004, -1.1, 1.2);
      if (!look.dragging && Math.abs(look.dx) + Math.abs(look.dy) < 0.01) {
        this.look.yaw *= 1 - damp(2.5, dt);
        this.look.pitch *= 1 - damp(2.5, dt);
      }
      this.cockpitFov = clamp(this.cockpitFov + look.wheel * 4, 28, 95);
      const eye = new THREE.Vector3(...spec.eye);
      // Head sinks a little under G; runway roughness shakes the view.
      eye.y -= clamp((tel.g ?? 1) - 1, -1, 6) * 0.012;
      if (fm.onGround) {
        const s = Math.min(1, (tel.groundSpeed ?? 0) / 60) * 0.004;
        eye.x += (Math.random() - 0.5) * s; eye.y += (Math.random() - 0.5) * s;
      }
      cam.position.copy(eye.applyQuaternion(fm.quat).add(P));
      cam.quaternion.copy(fm.quat).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch, this.look.yaw, 0, 'YXZ')));
      cam.up.set(0, 1, 0).applyQuaternion(fm.quat);
      fov = this.cockpitFov;
      near = 0.05;
    } else if (this.mode === 1 || this.mode === 2) {
      const o = this.mode === 1 ? this.chase : this.orbit;
      o.yaw -= look.dx * 0.006;
      o.pitch = clamp(o.pitch + look.dy * 0.004, -0.6, 1.35);
      o.zoom = clamp(o.zoom * 1.1 ** look.wheel, 0.25, 6);
      let yaw, pitch;
      const dist = (spec.chase.dist) * o.zoom;
      if (this.mode === 1) {
        // Follow heading (and a little of the pitch) with lag; never roll.
        const hd = -tel.heading;
        if (this.smoothYaw === null) this.smoothYaw = hd;
        let d = hd - this.smoothYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.smoothYaw += d * damp(3.5, dt);
        this.smoothPitch += ((tel.pitch ?? 0) * 0.6 - this.smoothPitch) * damp(3, dt);
        yaw = this.smoothYaw + o.yaw;
        pitch = -this.smoothPitch + o.pitch + Math.atan2(spec.chase.height, spec.chase.dist);
      } else {
        yaw = o.yaw; pitch = o.pitch;
      }
      const off = new THREE.Vector3(0, 0, dist).applyEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
      cam.position.copy(P).add(off);
      cam.up.set(0, 1, 0);
      cam.lookAt(P.x, P.y + size * 0.04, P.z);
      near = clamp(dist * 0.01, 0.2, 3);
    } else if (this.mode === 3) {
      // ── Tower ──
      let best = towers[0];
      for (const t of towers) if (t.distanceToSquared(P) < best.distanceToSquared(P)) best = t;
      cam.position.copy(best);
      cam.up.set(0, 1, 0);
      cam.lookAt(P);
      const d = best.distanceTo(P);
      fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan((size * 2.2) / d)), 1.2, 60);
      near = 1;
    } else {
      // ── Fly-by ──
      const V = fm.vel.length();
      const behind = this.flyby ? new THREE.Vector3().subVectors(P, this.flyby).dot(fm.vel) > 0 && this.flyby.distanceTo(P) > size * 6 + 60 : true;
      if (!this.flyby || behind) {
        const ahead = fm.vel.clone().setY(0);
        if (ahead.lengthSq() < 1) ahead.set(0, 0, -1).applyQuaternion(fm.quat).setY(0);
        ahead.normalize();
        const side = new THREE.Vector3(-ahead.z, 0, ahead.x);
        this.flyby = P.clone().addScaledVector(ahead, Math.max(V * 4, size * 3)).addScaledVector(side, size * 0.9 + 10);
        this.flyby.y += size * 0.15 + 3;
      }
      cam.position.copy(this.flyby);
      cam.up.set(0, 1, 0);
      cam.lookAt(P);
      fov = 50;
      near = 0.5;
    }
    // Keep external cameras above the ground.
    if (this.mode !== 0) {
      const g = ground(cam.position.x, cam.position.z).h + 1.5;
      if (cam.position.y < g) { cam.position.y = g; if (this.mode !== 3) cam.lookAt(P); }
    }
    if (cam.fov !== fov || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
  }
}
