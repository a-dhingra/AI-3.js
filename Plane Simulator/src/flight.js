// ─────────────────────────────────────────────────────────────────────────────
// Flight model (6 degrees of freedom, fixed 1/240 s steps).
//
// Translational: real forces. Lift and drag from CL(α)/CD with dynamic
// pressure, air density falling with altitude, flaps, spoilers, gear drag,
// ground effect and transonic wave drag; engine thrust; gravity; and spring /
// damper / friction forces from each landing-gear wheel and hull point.
//
// Rotational: a "commanded rate" model. Stick and rudder ask for a roll /
// pitch / yaw rate scaled by control authority (which grows with dynamic
// pressure); the airframe approaches that rate with its own time constant
// (inertia). Aerodynamic stability is folded into the command: the nose
// weathervanes into the airflow and seeks the trimmed angle of attack, and
// the tail keeps sideslip small. Ground contacts add true torques on top.
//
// Flight assist (default on) behaves like a fly-by-wire airliner: with the
// stick released the aircraft holds its flight-path angle and bank (wings level
// below 6°, max 33°), and angle of attack is limited short of the stall.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const G = 9.81;
const D = Math.PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const approach = (x, target, rate, dt) => x + clamp(target - x, -rate * dt, rate * dt);

const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

export const DT = 1 / 240;

export class FlightModel {
  /** world: { ground(x, z) → { h, water, runway } } */
  constructor(spec, world, hull) {
    this.spec = spec;
    this.world = world;
    this.hull = hull; // [{ p: Vector3 (body), kind }]
    const s = spec;
    this.I = new THREE.Vector3(
      s.mass * (0.28 * s.length) ** 2,
      s.mass * (0.3 * Math.max(s.length, s.span)) ** 2,
      s.mass * (0.22 * s.span) ** 2,
    );
    this.qRef = 0.5 * 1.225 * s.vRef ** 2;
    this.nGear = s.gear.length;
    this.comp0 = s.gear.map((g) => Math.min(0.18, g.len * 0.16)); // static strut compression
    this.assist = true;
    this.reset(new THREE.Vector3(), 0, 0, { ground: true });
  }

  // ── Setup ──────────────────────────────────────────────────────────────────
  /** heading: radians, 0 = north (−Z), positive clockwise (toward +X / east). */
  reset(pos, heading, speed, { ground = false, gamma = 0, flaps = 0 } = {}) {
    const s = this.spec;
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.w = new THREE.Vector3();
    this.surf = { elev: 0, ail: 0, rud: 0 };
    this.flapIdx = flaps;
    this.flap = this.flapTarget;
    this.gearDown = ground || flaps > 0 || !s.gearRetract;
    this.gearPos = this.gearDown ? 0 : 1;
    this.spoilerTarget = 0; this.spoiler = 0;
    this.parking = ground;
    this.lights = true;
    this.trim = 0;
    this.throttle = 0; this.spool = 0; this.ab = 0;
    this.gearState = s.gear.map(() => ({ compression: 0, steer: 0, wheelSpeed: 0, contact: false }));
    this.crashed = null;
    this.onGround = ground;
    this.airTime = ground ? 0 : 10;
    this.gammaHold = gamma;
    this.gammaRate = 0; this.prevGamma = null;
    this.bankHold = 0;
    this.holding = { pitch: false, roll: false };
    this.touchdown = null; // { sink, time } of the last landing
    this.events = [];
    this.wingDrop = 1;
    // heading is read (camera, menu) before the first physics step of an airborne start
    this.tel = { groundSpeed: 0, heading: ((heading % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) };

    if (ground) {
      this.quat.setFromAxisAngle(Y, -heading);
      // Drop onto the gear and let the springs settle.
      const low = Math.min(...s.gear.map((g) => g.pos[1] - g.len - g.r));
      this.pos.y = this.world.ground(pos.x, pos.z).h - low;
      for (let i = 0; i < 480; i++) this.step(DT, { pitch: 0, roll: 0, yaw: 0, brake: 1 });
      this.vel.set(0, 0, 0); this.w.set(0, 0, 0);
      this.events.length = 0;
      return;
    }
    // Airborne: trim for steady flight along flight-path angle gamma.
    const rho = this.rho(pos.y);
    const qbar = 0.5 * rho * speed * speed;
    const flapF = this.flap;
    const cl = (s.mass * G * Math.cos(gamma)) / (qbar * s.S);
    const alpha = clamp((cl - s.CL0 - s.flapsCL * flapF) / s.CLa, -0.05, s.alphaStall * 0.8);
    this.quat.setFromEuler(new THREE.Euler(gamma + alpha, -heading, 0, 'YXZ'));
    const dir = new THREE.Vector3(0, 0, -1).applyAxisAngle(X, gamma).applyAxisAngle(Y, -heading);
    this.vel.copy(dir).multiplyScalar(speed);
    this.trim = alpha;
    const cd = this.dragCoef(cl, 0.5, pos.y + 1000);
    const drag = qbar * s.S * cd + s.mass * G * Math.sin(gamma);
    this.throttle = this.spool = clamp(drag / Math.max(1, this.thrust(1, speed, pos.y, 0)), 0.05, 0.95);
    this.surf = { elev: 0, ail: 0, rud: 0 };
  }

  get flapTarget() { const n = this.spec.flapNotches; return n.length > 1 ? this.flapIdx / (n.length - 1) : 0; }
  get flapDeg() { return this.spec.flapNotches[this.flapIdx]; }
  setFlaps(delta) { this.flapIdx = clamp(this.flapIdx + delta, 0, this.spec.flapNotches.length - 1); }
  toggleGear() {
    if (!this.spec.gearRetract) return 'FIXED GEAR';
    if (this.gearDown && this.onGround) return 'GEAR LOCKED · ON GROUND';
    this.gearDown = !this.gearDown;
    return this.gearDown ? 'GEAR DOWN' : 'GEAR UP';
  }

  rho(alt) { return 1.225 * Math.exp(-Math.max(0, alt) / 9000); }

  liftCoef(a) {
    const s = this.spec;
    const as = s.alphaStall - this.flap * 2 * D, an = -s.alphaStall * 0.8;
    const lin = (x) => s.CL0 + s.CLa * x;
    if (a > as) {
      const peak = lin(as);
      return Math.max(peak * (1 - 2.2 * (a - as)), 0.55 * peak, Math.sin(2 * a) * 0.9 * (a < Math.PI / 2 ? 1 : 0));
    }
    if (a < an) { const peak = lin(an); return Math.min(peak * (1 - 2.2 * (an - a)), 0.55 * peak); }
    return lin(a);
  }

  dragCoef(cl, mach, agl) {
    const s = this.spec;
    const ge = agl < s.span ? ((16 * agl / s.span) ** 2) / (1 + (16 * agl / s.span) ** 2) : 1;
    const wave = 0.055 * smooth((mach - 0.82) / 0.28) * (s.category === 'military' && s.engine.type === 'jet' ? 0.7 : 1.4);
    return s.CD0 + wave + s.k * cl * cl * Math.max(ge, 0.3) + s.flapsCD * this.flap + s.CDgear * (1 - this.gearPos) + 0.07 * this.spoiler;
  }

  thrust(spool, V, alt, ab) {
    const e = this.spec.engine;
    const sigma = this.rho(alt) / 1.225;
    if (e.type === 'jet') {
      const mach = V / 340;
      let t = e.thrust * (0.04 + 0.96 * spool) * (1 - 0.22 * Math.min(mach, 1.3)) * sigma ** 0.75;
      if (e.afterburner) t += e.afterburner * ab * sigma ** 0.75;
      return t;
    }
    return e.thrust * spool * Math.max(0.05, 1 - V / e.vmax) * sigma ** 0.85;
  }

  // ── Main step ──────────────────────────────────────────────────────────────
  /** ctl: { pitch, roll, yaw (−1..1, + = nose up / roll right / nose right), brake 0..1 } */
  step(dt, ctl) {
    if (this.crashed) return;
    const s = this.spec;
    this.events.length = 0;

    // Actuators and engines
    const e = s.engine;
    const spoolRate = this.throttle > this.spool ? 1 / e.spool : 1.5 / e.spool;
    this.spool = approach(this.spool, this.throttle, spoolRate * (0.4 + this.spool), dt);
    const abWanted = e.afterburner && this.throttle > 0.95 ? (this.throttle - 0.95) / 0.05 : 0;
    this.ab = approach(this.ab, abWanted, 2, dt);
    this.flap = approach(this.flap, this.flapTarget, 0.22, dt);
    if (s.gearRetract) this.gearPos = approach(this.gearPos, this.gearDown ? 0 : 1, 1 / s.gearTime, dt);
    this.spoiler = approach(this.spoiler, s.spoilers ? this.spoilerTarget : 0, 1.5, dt);
    const act = 1 - Math.exp(-dt / 0.07);
    this.surf.elev += (ctl.pitch - this.surf.elev) * act;
    this.surf.ail += (ctl.roll - this.surf.ail) * act;
    this.surf.rud += (ctl.yaw - this.surf.rud) * act;

    // Air data in the body frame
    const q = this.quat;
    _qi.copy(q).invert();
    const vb = _v.copy(this.vel).applyQuaternion(_qi);
    const V = vb.length();
    const u = -vb.z;
    const alpha = V > 2 ? Math.atan2(-vb.y, Math.max(u, 0.1)) : 0;
    const beta = V > 2 ? Math.asin(clamp(vb.x / V, -1, 1)) : 0;
    const alt = this.pos.y;
    const ground = this.world.ground(this.pos.x, this.pos.z);
    const agl = alt - ground.h - this.lowestOffset();
    const rho = this.rho(alt);
    const qbar = 0.5 * rho * V * V;
    const mach = V / (340 - Math.min(alt, 11000) * 0.004);

    let cl = this.liftCoef(alpha) + s.flapsCL * this.flap * (alpha < s.alphaStall ? 1 : 0.6);
    cl *= 1 - 0.4 * this.spoiler;
    if (agl < s.span) cl *= 1 + 0.08 * (1 - agl / s.span);
    const cd = this.dragCoef(cl, mach, agl);

    // Aerodynamic + thrust forces in the body frame
    const F = _f.set(0, 0, 0);
    if (V > 0.5) {
      const vdir = _a.copy(vb).divideScalar(V);
      const liftDir = _b.crossVectors(X, vdir).normalize();
      F.addScaledVector(liftDir, qbar * s.S * cl);
      F.addScaledVector(vdir, -qbar * s.S * cd);
      F.x += -qbar * s.S * 0.5 * beta; // side force from the fuselage / fin
    }
    const T = this.thrust(this.spool, V, alt, this.ab);
    F.z -= T;
    const loadY = F.y; // body-axis aerodynamic force → load factor
    F.applyQuaternion(q);
    F.y -= s.mass * G;

    // ── Rotation: commanded rates ────────────────────────────────────────────
    const eff = clamp(qbar / this.qRef, 0, 1.15);
    const wv = clamp(V / (0.6 * s.vRef), 0, 1);
    const euler = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const bank = -euler.z; // + = right wing down
    const gamma = V > 5 ? Math.asin(clamp(this.vel.y / V, -1, 1)) : 0;
    this.gammaRate += ((gamma - (this.prevGamma ?? gamma)) / dt - this.gammaRate) * 0.05;
    this.prevGamma = gamma;
    const airborne = this.airTime > 0.4;
    const assist = this.assist && airborne;
    const kA = s.rates.pitch / (s.alphaStall * 1.1);
    const Vs = Math.max(V, 25);

    // Pitch (q > 0 = nose up)
    let qT;
    const pitching = Math.abs(ctl.pitch) > 0.03;
    if (assist) {
      if (pitching) qT = eff * ctl.pitch * s.rates.pitch;
      else {
        if (this.holding.pitch) this.gammaHold = gamma; // capture on release
        const cb = Math.max(0.35, Math.cos(bank));
        // PD on flight-path angle (the rate term damps the path response) + the pitch rate a level turn needs.
        qT = clamp(1.3 * (this.gammaHold - gamma) - 0.9 * this.gammaRate, -0.15, 0.15) / cb + (G * Math.tan(clamp(bank, -1.2, 1.2)) * Math.sin(bank)) / Vs;
      }
      // Stall protection: never pitch faster than the flight path is turning
      // plus what is needed to bring α back to 80% of the stall angle.
      qT = Math.min(qT, this.gammaRate + 3 * kA * (s.alphaStall * 0.8 - alpha));
      qT = Math.max(qT, this.gammaRate + 3 * kA * (-s.alphaStall * 0.55 - alpha));
    } else {
      qT = eff * ctl.pitch * s.rates.pitch + wv * kA * (this.trim - alpha);
    }
    this.holding.pitch = pitching;
    if (alpha > s.alphaStall && airborne) qT -= 1.2 * (alpha - s.alphaStall) * wv; // stall nose drop
    if (V > 20) qT = clamp(qT, -(s.gLimit * 0.5 * G) / V, (s.gLimit * G) / V);

    // Roll (p > 0 = roll right)
    let pT;
    const rolling = Math.abs(ctl.roll) > 0.03;
    if (assist && !rolling) {
      if (this.holding.roll) this.bankHold = Math.abs(bank) < 6 * D ? 0 : clamp(bank, -33 * D, 33 * D);
      pT = clamp(1.6 * (this.bankHold - bank), -s.rates.roll * 0.4, s.rates.roll * 0.4) * Math.min(1, eff * 2);
    } else {
      pT = eff * ctl.roll * s.rates.roll - wv * 0.4 * beta;
    }
    this.holding.roll = rolling;
    if (alpha > s.alphaStall && airborne) {
      if (!this.stalled) this.wingDrop = Math.random() < 0.5 ? -1 : 1;
      pT += this.wingDrop * (alpha - s.alphaStall) * 4 * wv;
    }
    this.stalled = alpha > s.alphaStall && airborne;

    // Yaw (r > 0 = nose right): rudder + weathervane + turn coordination
    let rT = eff * ctl.yaw * s.rates.yaw + wv * 2.2 * beta;
    if (airborne) rT += (G * Math.sin(bank) * Math.cos(euler.x)) / Vs;

    const pull = (tau, k) => 1 - Math.exp(-(dt * k) / tau);
    const gk = this.onGround ? wv : 1;
    this.w.x += (qT - this.w.x) * pull(s.tau.pitch, 1);
    this.w.z += (-pT - this.w.z) * pull(s.tau.roll, Math.max(gk, 0.15));
    this.w.y += (-rT - this.w.y) * pull(s.tau.yaw, Math.max(gk, 0.03));

    // ── Ground contact (gear + hull) ─────────────────────────────────────────
    const torque = _t.set(0, 0, 0);
    const contact = this.contacts(ctl, F, torque, ground);
    if (contact && this.airTime > 0.5 && !this.crashed) {
      // First contact after flight: rate the landing (or the crash).
      const sink = -this.vel.y;
      this.touchdown = { sink };
      this.events.push({ type: 'touchdown', sink });
      if (sink > s.maxSink * 1.8) this.crash(`Landing gear collapsed (sink ${sink.toFixed(1)} m/s)`);
    }
    this.onGround = contact;
    this.airTime = contact ? 0 : this.airTime + dt;

    // Integrate
    torque.applyQuaternion(_qi);
    this.w.x += (torque.x / this.I.x) * dt;
    this.w.y += (torque.y / this.I.y) * dt;
    this.w.z += (torque.z / this.I.z) * dt;
    const wl = this.w.length();
    if (wl > 1e-6) {
      _q.setFromAxisAngle(_a.copy(this.w).divideScalar(wl), wl * dt);
      q.multiply(_q).normalize();
    }
    this.vel.addScaledVector(F, dt / s.mass);
    this.pos.addScaledVector(this.vel, dt);

    // Telemetry
    const tel = this.tel;
    tel.V = V; tel.ias = V * Math.sqrt(rho / 1.225); tel.mach = mach; tel.alt = alt; tel.agl = agl;
    tel.vs = this.vel.y; tel.alpha = alpha; tel.beta = beta; tel.bank = bank; tel.pitch = euler.x;
    tel.heading = ((-euler.y % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    tel.gamma = gamma; tel.thrust = T; tel.cl = cl;
    tel.g = loadY / (s.mass * G);
    tel.stall = airborne && alpha > s.alphaStall - 2 * D;
    tel.groundSpeed = Math.hypot(this.vel.x, this.vel.z);
  }

  /** Lowest point of the extended gear below the CG (positive number). */
  lowestOffset() {
    if (this._low == null) this._low = -Math.min(...this.spec.gear.map((g) => g.pos[1] - g.len - g.r), ...this.hull.map((h) => h.p.y));
    return this._low;
  }

  contacts(ctl, F, torque, groundHere) {
    const s = this.spec;
    const q = this.quat;
    const down = _c.set(0, -1, 0).applyQuaternion(q);
    let any = false;
    const wWorld = _r.copy(this.w).applyQuaternion(q);
    const brake = this.parking ? 1 : ctl.brake;
    const gearOut = this.gearPos < 0.15;

    const applyAt = (r, fx, fy, fz) => {
      F.x += fx; F.y += fy; F.z += fz;
      // torque += r × f
      torque.x += r.y * fz - r.z * fy;
      torque.y += r.z * fx - r.x * fz;
      torque.z += r.x * fy - r.y * fx;
    };
    const pointVel = (r) => new THREE.Vector3().crossVectors(wWorld, r).add(this.vel);

    // Gear
    s.gear.forEach((g, i) => {
      const gs = this.gearState[i];
      gs.contact = false;
      if (!gearOut) { gs.compression = 0; gs.wheelSpeed *= 0.995; return; }
      const r = new THREE.Vector3(g.pos[0], g.pos[1] - g.len - g.r, g.pos[2]).applyQuaternion(q);
      const wx = this.pos.x + r.x, wz = this.pos.z + r.z;
      const gr = this.world.ground(wx, wz);
      const comp = (gr.h - (this.pos.y + r.y)) / Math.max(0.3, -down.y);
      // Nose-wheel lock shrinks with speed so turns stay below ~0.25 g sideways.
      const gsp = this.tel.groundSpeed;
      const steerMax = g.steer ? Math.min(0.9, Math.atan((2.5 * s.wheelbase) / Math.max(gsp * gsp, 1))) : 0;
      gs.steer = g.steer ? ctl.yaw * steerMax : 0;
      if (comp <= 0) { gs.compression = 0; gs.wheelSpeed *= 0.995; return; }
      any = gs.contact = true;
      if (gr.water) this.crash('Ditched in the water');
      const vp = pointVel(r);
      const n = this.nGear;
      const k = (s.mass * G) / (n * this.comp0[i]);
      const c = 2 * 0.7 * Math.sqrt((k * s.mass) / n);
      let N = k * comp - c * vp.y;
      const travel = g.len * 0.5;
      if (comp > travel) N += k * 12 * (comp - travel);
      N = Math.max(0, N);
      gs.compression = Math.min(comp, travel);
      // Wheel rolling direction (with steering), flattened to the ground plane.
      const roll = new THREE.Vector3(Math.sin(gs.steer), 0, -Math.cos(gs.steer)).applyQuaternion(q);
      roll.y = 0; roll.normalize();
      const lat = new THREE.Vector3(-roll.z, 0, roll.x);
      const vRoll = vp.dot(roll), vLat = vp.dot(lat);
      const mu = gr.runway ? 0.85 : 0.6;
      const rr = gr.runway ? 0.012 : 0.05;
      const fLat = -mu * N * clamp(vLat / 0.4, -1, 1);
      const bk = g.steer ? 0 : brake * (gr.runway ? 0.55 : 0.35);
      const fRoll = -(rr + bk) * N * clamp(vRoll / 0.3, -1, 1);
      applyAt(r, lat.x * fLat + roll.x * fRoll, N, lat.z * fLat + roll.z * fRoll);
      gs.wheelSpeed = vRoll;
    });

    // Hull points (wing tips, nose, tail, belly)
    for (const hp of this.hull) {
      const r = hp.p.clone().applyQuaternion(q);
      const gr = this.world.ground(this.pos.x + r.x, this.pos.z + r.z);
      const pen = gr.h - (this.pos.y + r.y);
      if (pen <= 0) continue;
      any = true;
      const vp = pointVel(r);
      const speed = vp.length();
      if (gr.water) { this.crash('Ditched in the water'); return any; }
      if (hp.kind === 'tip' && speed > 3) { this.crash('Wing tip struck the ground'); return any; }
      if (hp.kind === 'nose' && speed > 3) { this.crash('Nose impact'); return any; }
      if ((hp.kind === 'belly' || hp.kind === 'tail') && -vp.y > s.maxSink * 1.6) { this.crash('Fuselage impact'); return any; }
      if (hp.kind === 'tail') this.events.push({ type: 'tailstrike' });
      if (hp.kind === 'belly' && !gearOut) this.events.push({ type: 'belly' });
      const k = (s.mass * G) / 0.15;
      const N = Math.max(0, k * pen - 2 * Math.sqrt(k * s.mass) * vp.y * 0.5);
      const hv = Math.hypot(vp.x, vp.z) || 1;
      const fr = 0.45 * N * Math.min(1, hv / 0.5);
      applyAt(r, (-vp.x / hv) * fr, N, (-vp.z / hv) * fr);
    }
    return any;
  }

  crash(reason) {
    if (this.crashed) return;
    this.crashed = reason;
    this.events.push({ type: 'crash', reason });
  }

  /** Visual state for animateAircraft(). */
  visual(t) {
    return {
      surf: this.surf, flap: this.flap, spoiler: this.spoiler, gearPos: this.gearPos, gear: this.gearState,
      rpm: this.spool, afterburner: this.ab, lights: this.lights, t, night: this.night ?? 0,
    };
  }
}
