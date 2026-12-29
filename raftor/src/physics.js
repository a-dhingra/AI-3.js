import { Vector3 as V3, Quaternion } from 'three';
import { clamp, sm, damp, lerp } from './util.js';
const G = 9.81, R = .27, HX = .72, HZ = 1.42; // tube radius, half-width / half-length to tube centre
const PTS = []; // points around the tube, bow (-z) kicked up
for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.abs(c) ** 4 + Math.abs(s) ** 4, -.25); const z = -c * k * HZ; PTS.push(new V3(s * k * HX, z < -.9 ? .2 * (-z - .9) / .52 : z > 1.1 ? .08 : 0, z)); }
const NP = PTS.length, BUOY = 1.9 * 1000 * G / NP, MASS = 210, IX = 190, IY = 210, IZ = 95;
const H = {}, L = {}, v = new V3(), w = new V3(), p = new V3(), F = new V3(), Tq = new V3(), nrm = new V3(), qi = new Quaternion(), dq = new Quaternion(), UP = new V3(0, 1, 0), P0 = new V3(), HN = new V3(), HR = new V3(); // last contact: normal and lever arm

export class Raft {
  constructor(river) { this.r = river; this.p = new V3(); this.q = new Quaternion(); this.v = new V3(); this.w = new V3(); this.up = new V3(); this.fwd = new V3(); this.ev = []; this.reset(20); }
  reset(s, n = this.r.at(this.r.line, s)) {
    const o = this.r.toWorld(s, n), h = this.r.sample(s, n, 0, H); this.t = 0; this.s = s; this.n = n; this.p.set(o.x, h.h + .22, o.z); this.q.setFromAxisAngle(UP, -o.th - Math.PI / 2);
    this.v.set(Math.cos(o.th), 0, Math.sin(o.th)).multiplyScalar(h.vs * .8); this.w.set(0, 0, 0);
    Object.assign(this, { mode: 'raft', side: -1, stroke: null, ph: 0, lean: 0, leanT: 0, flipT: 0, wet: 0, swims: 0, tilt: 0, stuck: 0, pin: 0, slam: 0, righting: 0, hold: 0, strokeN: 0, under: 0, hitT: 0, prog: 2, surfT: 0, grip: 1, done: false, swimT: 0 }); this.ctl = { f: 0, turn: 0, lean: 0, act: 0, yaw: 0 }; this.pv = new V3(); this.pp = new V3(); this._ax();
  }
  rescue() { // a line from the bank: hauls a swimmer aboard, or pulls a stranded raft back to clear water
    if (this.mode === 'swim') { if (this.swimT > 1.5) this.hold = 1.2; return this.swimT > 1.5; } if (this.mode !== 'raft') return false;
    const s = this.s + 3, n = this.r.at(this.r.line, s), o = this.r.toWorld(s, n), h = this.r.sample(s, n, this.t, H); this.s = s; this.n = n; this.p.set(o.x, h.h + .25, o.z); this.q.setFromAxisAngle(UP, -o.th - Math.PI / 2); this.v.set(Math.cos(o.th), 0, Math.sin(o.th)).multiplyScalar(h.vs * .7); this.w.set(0, 0, 0); this.stuck = this.surfT = this.pin = this.flipT = 0; this.prog = 2; this._ax(); return true;
  }
  _ax() { this.up.set(0, 1, 0).applyQuaternion(this.q); this.fwd.set(0, 0, -1).applyQuaternion(this.q); }
  surf(x, z, s) { this.r.toLocal(x, z, s, L); this.r.sample(L.s, L.n, this.t, H); const t = this.r.at(this.r.th, L.s); H.c = Math.cos(t); H.sn = Math.sin(t); H.s = L.s; H.n = L.n; H.vx = H.vs * H.c - H.vn * H.sn; H.vz = H.vs * H.sn + H.vn * H.c; H.vy = H.vs * H.gs + H.vn * H.gn + H.ht; nrm.set(-(H.gs * H.c - H.gn * H.sn), 1, -(H.gs * H.sn + H.gn * H.c)).normalize(); return H; }
  update(dt) { dt = Math.min(dt, .1); const n = Math.ceil(dt / .0084); for (let i = 0; i < n; i++) this._step(dt / n); this._person(dt); }
  _paddle(dt) { // discrete strokes: catch, drive, recover
    const c = this.ctl; let S = this.stroke;
    if (S && c.turn && c.turn !== S.turn) { this.side = S.side; S = this.stroke = null; } // a new turn cuts the current stroke short
    if (this.mode !== 'raft') { this.stroke = null; this.ph = 0; return; }
    if (!S && (c.f || c.turn)) { const side = c.turn ? (c.f < 0 ? c.turn : -c.turn) : this.side; const sw = side !== this.side; this.side = side; S = this.stroke = { side, f: c.f || (c.turn ? 1 : 0), turn: c.turn, wait: sw && c.turn ? .1 : 0, dip: false }; this.ph = 0; }
    if (!S) { this.ph = 0; return; } if (S.wait > 0) { S.wait -= dt; return; }
    this.ph += dt / (S.turn ? .92 : .86); if (this.ph >= 1) { this.stroke = null; this.ph = 0; this.strokeN++; this.side = -S.side; return; }
    if (this.ph > .16 && this.ph < .58) {
      p.set(S.side * 1.12, 0, -.35).applyQuaternion(this.q).add(this.p); const h = this.surf(p.x, p.z, this.s), wet = sm(-.62, -.12, h.h - p.y); if (wet > .1) {
        if (!S.dip) { S.dip = true; this.ev.push(['dip', wet]); }
        const e = Math.sin((this.ph - .16) / .42 * Math.PI) * wet; F.copy(this.fwd).setY(0).normalize().multiplyScalar(S.f * (S.turn ? 260 : 460) * e); this.v.addScaledVector(F, dt / MASS);
        this.w.y += (S.turn ? -S.turn * 560 : S.side * S.f * 45) * e * dt / IY; }
    }
  }
  _step(dt) {
    this.t += dt; const { p: P, q, v: V, w: W } = this, on = this.mode === 'raft'; this._ax(); this._paddle(dt);
    this.leanT = on ? this.ctl.lean : 0; this.lean = damp(this.lean, this.leanT, 5, dt);
    F.set(0, -MASS * G, 0); Tq.set(0, 0, 0);
    if (on) { v.set(this.lean * .55, .42, .25).applyQuaternion(q); w.set(0, -85 * G, 0); Tq.add(p.copy(v).cross(w)); } // rider weight above the floor: high-siding matters
    let sub = 0, tilt = 0, hit = 0;
    for (let i = 0; i < NP; i++) {
      v.copy(PTS[i]).applyQuaternion(q); const rx = v.x, ry = v.y, rz = v.z, x = P.x + rx, y = P.y + ry, z = P.z + rz, h = this.surf(x, z, this.s);
      const vx = V.x + W.y * rz - W.z * ry, vy = V.y + W.z * rx - W.x * rz, vz = V.z + W.x * ry - W.y * rx; let fx = 0, fy = 0, fz = 0;
      const d = clamp((h.h - (y - R)) / (2 * R), 0, 1.6); if (d > 0) {
        sub += d; const d1 = Math.min(1, d), B = BUOY * d1, c = sm(0, .3, d); fx += nrm.x * B; fy += nrm.y * B; fz += nrm.z * B;
        const ux = h.vx - vx, uy = h.vy - vy, uz = h.vz - vz, k = 24 * c * (1 + .12 * Math.hypot(ux, uz)); fx += ux * k; fz += uz * k; fy += uy * (uy > 0 ? 135 : 175) * c;
        if (h.hole > .12) { const up = -(rx * h.c + rz * h.sn), hg = h.hole * this.grip, g = hg * sm(.15, .8, up); fy -= 620 * g * d1; fx -= h.c * 200 * hg * d1; fz -= h.sn * 200 * hg * d1; } // the hole grabs the upstream tube
        if (-uy * -1 > 1.4 && d < .7) { const sl = uy * c; if (sl > this.slam) this.slam = sl; }
      }
      // banks
      const bk = this.r.bank(h.n, h.s) - .35, over = Math.abs(h.n) - bk; if (over > 0 && y < h.h + 2.2) { const sg = Math.sign(h.n), nx = h.sn * sg, nz = -h.c * sg, vn = vx * nx + vz * nz, f = Math.max(0, over * 5200 - vn * 210); fx += nx * f - vx * 34; fz += nz * f - vz * 34; fy += f * .25; if (-vn > hit) { hit = -vn; HN.set(nx, 0, nz); HR.set(rx, ry, rz); } }
      // boulders, as spheres: the raft can ride up on them
      const bs = this.r.rockIdx.get(Math.floor(h.s / 16)); if (bs) for (const k of bs) {
        const dx = x - k.w.x, dy = y - k.y, dz = z - k.w.z, M = k.m, lx = M[0] * dx + M[3] * dy + M[6] * dz, ly = M[1] * dx + M[4] * dy + M[7] * dz, lz = M[2] * dx + M[5] * dy + M[8] * dz; // into the rock's own frame
        const ax = k.h[0] + R * .85, ay = k.h[1] + R * .85, az = k.h[2] + R * .85, Q = Math.sqrt((lx / ax) ** 2 + (ly / ay) ** 2 + (lz / az) ** 2); if (Q < 1) {
          let gx = lx / (ax * ax), gy = ly / (ay * ay), gz = lz / (az * az); const gl = Math.hypot(gx, gy, gz) || 1, pen = Math.min(.6, (1 - Q) * Math.max(.2, Q) / gl); gx /= gl; gy /= gl; gz /= gl;
          const nx = M[0] * gx + M[1] * gy + M[2] * gz, ny = M[3] * gx + M[4] * gy + M[5] * gz, nz = M[6] * gx + M[7] * gy + M[8] * gz, vn = vx * nx + vy * ny + vz * nz, f = Math.max(0, pen * 9500 - vn * 330), tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz, m = Math.min(50, .22 * f / (Math.hypot(tx, ty, tz) + .05));
          fx += nx * f - tx * m; fy += ny * f - ty * m; fz += nz * f - tz * m; if (-vn > hit) { hit = -vn; HN.set(nx, ny, nz); HR.set(rx, ry, rz); } this.pin = .4; } }
      F.x += fx; F.y += fy; F.z += fz; Tq.x += ry * fz - rz * fy; Tq.y += rz * fx - rx * fz; Tq.z += rx * fy - ry * fx;
    }
    V.addScaledVector(F, dt / MASS); qi.copy(q).invert(); Tq.applyQuaternion(qi); w.copy(W).applyQuaternion(qi); w.x += Tq.x / IX * dt; w.y += Tq.y / IY * dt; w.z += Tq.z / IZ * dt;
    const wd = sub > .5 ? 1 : .2; w.x *= Math.exp(-1.6 * wd * dt); w.z *= Math.exp(-1.5 * wd * dt); w.y *= Math.exp(-.9 * wd * dt); w.clampLength(0, 7); W.copy(w).applyQuaternion(q);
    if (V.length() > 14) V.setLength(14); P.addScaledVector(V, dt); dq.set(W.x * dt / 2, W.y * dt / 2, W.z * dt / 2, 0).multiply(q); q.set(q.x + dq.x, q.y + dq.y, q.z + dq.z, q.w + dq.w).normalize();
    this.r.toLocal(P.x, P.z, this.s, L); this.s = L.s; this.n = L.n; this.sub = sub / NP; this._ax();
    this.hitT -= dt; if (hit > .55 && this.hitT < 0) { // rubber on rock: the raft kicks back off it and slews round
      const j = Math.min(3.2, .3 + hit * .5), l = Math.hypot(HN.x, HN.z) || 1, nx = HN.x / l, nz = HN.z / l; V.x += nx * j; V.z += nz * j; V.y += Math.min(.9, hit * .16); W.y += clamp((HR.z * nx - HR.x * nz) * j * .55, -1.6, 1.6);
      this.ev.push(['hit', hit, nx, nz]); this.hitT = .4; } this.pin -= dt;
    if (this.slam > 1.4 && !this._sl) { this._sl = .28; this.ev.push(['slam', this.slam]); } if (this._sl) { this._sl -= dt; if (this._sl <= 0) { this._sl = 0; this.slam = 0; } } else this.slam *= .9;
    // pinned on a rock or bank: current builds and works it loose
    const sp = Math.hypot(V.x, V.z); this.stuck = sp < .45 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 3) { const h = this.surf(P.x, P.z, this.s), a = Math.min(1, (this.stuck - 3) / 3), dir = this.r.at(this.r.line, this.s + 6) > this.n ? 1 : -1; V.x += (h.c * .5 - h.sn * dir) * 3.2 * a * dt; V.z += (h.sn * .5 + h.c * dir) * 3.2 * a * dt; V.y += 1.2 * a * dt; }
    // surfing a hole: it holds you for a few seconds, then the raft fills, sits deep and flushes out
    const h1 = this.surf(P.x, P.z, this.s), along = V.x * h1.c + V.z * h1.sn; this.prog = damp(this.prog, along, .5, dt); this.held = this.prog < .7 && this.r.at(this.r.V, this.s) > 4;
    this.surfT = this.held ? (this.surfT || 0) + dt : Math.max(0, (this.surfT || 0) - dt * .7); this.grip = 1 - sm(3, 6, this.surfT); const fl = sm(3, 7, this.surfT) * 5.5; V.x += h1.c * fl * dt; V.z += h1.sn * fl * dt;
    if (on) { this.flipT = this.up.y < .12 ? this.flipT + dt : 0; if (this.flipT > .22) this._capsize(); }
  }
  _capsize() {
    this.mode = 'swim'; this.swims++; this.swimT = 0; this.hold = 0; this.ev.push(['flip', 1]); const h = this.surf(this.p.x, this.p.z, this.s);
    this.pp.copy(this.p); this.pp.y = h.h - .5; this.pv.copy(this.v).multiplyScalar(.7); this.pv.y = -1.4; v.set(1, 0, 0).applyQuaternion(this.q); this.pp.addScaledVector(v.setY(0), 1.3 * (this.up.dot(v) || this.side) > 0 ? 1.3 : -1.3);
  }
  _person(dt) {
    if (this.mode === 'swim') {
      this.swimT += dt; const c = this.ctl, h = this.surf(this.pp.x, this.pp.z, this.s), pp = this.pp, pv = this.pv, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), tr = -c.turn;
      const ax = (-sy * c.f - cy * tr) * 1.75, az = (-cy * c.f + sy * tr) * 1.75, k = 1 - Math.exp(-1.5 * dt); pv.x += (h.vx + ax - pv.x) * k; pv.z += (h.vz + az - pv.z) * k;
      const hold = 1.7, up = this.swimT < hold ? -.75 : .1 - .42 * Math.max(0, Math.sin(this.t * .9)) * clamp(h.turb * 2.2 - .25 + h.hole, 0, 1); pv.y += ((h.h + up - pp.y) * 9 + (h.vy - pv.y) * 4) * dt; pp.addScaledVector(pv, dt);
      const bk = this.r.bank(h.n, h.s) - .5; if (Math.abs(h.n) > bk) { const sg = Math.sign(h.n), e = Math.abs(h.n) - bk; pp.x += h.sn * sg * e; pp.z -= h.c * sg * e; }
      const bs = this.r.rockIdx.get(Math.floor(h.s / 16)); if (bs) for (const q of bs) { const dx = pp.x - q.w.x, dy = pp.y - q.y, dz = pp.z - q.w.z, D = Math.hypot(dx, dy, dz) || 1, e = q.r + .4 - D; if (e > 0) { pp.x += dx / D * e; pp.z += dz / D * e; pp.y += dy / D * e; } }
      { const rt = v.set(1, 0, 0).applyQuaternion(this.q).setY(0).normalize(), dx = pp.x - this.p.x, dz = pp.z - this.p.z, x = dx * rt.x + dz * rt.z, z = dx * -rt.z + dz * rt.x; if (Math.abs(x) < 1.12 && Math.abs(z) < 1.9) { const e = ((x < 0 ? -1 : 1) * 1.12 - x) * Math.min(1, dt * 6); pp.x += rt.x * e; pp.z += rt.z * e; } } // beside the raft, never inside it
      this.under = clamp((h.h - pp.y + .02) * 6, 0, 1);
      v.copy(this.p).sub(pp); v.y = 0; const d = v.length(); this.dist = d; const reach = c.act && d < 4.5 ? 1.7 : 3; if (d > reach) { v.multiplyScalar(Math.min(6, d - reach) * (c.act ? 3.5 : 1.3) * dt / d); this.v.sub(v); pv.addScaledVector(v, .7); } // still on the flip line; holding on hauls you in
      const near = d < 3.1 && this.swimT > hold + .5; this.near = near; this.hold = near && c.act ? this.hold + dt : Math.max(0, this.hold - dt * .8);
      if (this.hold > 1.1) { this.mode = 'climb'; this.righting = 0; this.q0 = this.q.clone(); const f = this.fwd.clone().setY(0); if (f.lengthSq() < .05) f.set(h.c, 0, h.sn); this.q1 = new Quaternion().setFromAxisAngle(UP, Math.atan2(-f.x, -f.z)); this.p0 = pp.clone(); this.ev.push(['climb', 1]); }
    } else if (this.mode === 'climb') {
      this.righting += dt / 2.1; const k = sm(0, .55, this.righting); this.q.slerpQuaternions(this.q0, this.q1, k); this.w.set(0, 0, 0); const h = this.surf(this.p.x, this.p.z, this.s); this.p.y = Math.max(this.p.y, h.h + .15); this.pp.lerpVectors(this.p0, this.eye(P0), sm(.4, 1, this.righting)); this.under = 0;
      if (this.righting >= 1) { this.mode = 'raft'; this.flipT = -1.5; this.ev.push(['back', 1]); }
    } else this.under = 0;
  }
  eye(o) { return o.set(this.lean * .3, 1.0, .62).applyQuaternion(this.q).add(this.p); }
}
