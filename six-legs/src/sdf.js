// ─────────────────────────────────────────────────────────────────────────────
// Signed-distance collision world.
//
// Every solid thing the ant can touch is a primitive with an exact (or close)
// signed distance function. The world distance is a *smooth* union of all of
// them, so every inside corner (floor → wall, branch → trunk) gets a small
// fillet. That fillet is what lets the ant walk straight into a wall and roll
// up onto it, exactly like a real ant.
//
//   world.gather(x, y, z, R)   pick candidate prims near a point (cheap culling)
//   world.dist(x, y, z)        smooth-union distance over the candidates
//   world.normal(x, y, z, out) gradient (central differences)
//   world.raycast(o, d, maxT)  sphere-traced ray → t or -1
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const _m = new THREE.Matrix4();

class Prim {
  constructor(type) {
    this.type = type;
    this.cx = 0; this.cy = 0; this.cz = 0; // centre (also bounding sphere centre)
    this.br = Infinity;                    // bounding radius
    this.rot = null;                       // world → local rotation (row-major 3×3)
    this.tag = null;                       // 'sticky' | 'water' | 'hot' | 'grip' | …
    this.dynamic = false;
    this.vx = 0; this.vz = 0; this.vrot = 0; // per-frame motion (rideable platforms)
    this.noCover = false;                  // ignored by "is the sky open above me?" tests
  }
  setRotation(q) {
    _m.makeRotationFromQuaternion(q);
    const e = _m.elements;
    this.rot = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
    return this;
  }
}

// Local coordinate scratch (avoids allocations in the hot path)
let LX = 0, LY = 0, LZ = 0;
function toLocal(p, x, y, z) {
  const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
  const r = p.rot;
  if (!r) { LX = dx; LY = dy; LZ = dz; return; }
  LX = r[0] * dx + r[1] * dy + r[2] * dz;
  LY = r[3] * dx + r[4] * dy + r[5] * dz;
  LZ = r[6] * dx + r[7] * dy + r[8] * dz;
}

function primDist(p, x, y, z) {
  switch (p.type) {
    case 'plane': return y - p.h;
    case 'sphere': {
      const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - p.r;
    }
    case 'box': {
      toLocal(p, x, y, z);
      const rr = p.round;
      const qx = Math.abs(LX) - p.hx + rr, qy = Math.abs(LY) - p.hy + rr, qz = Math.abs(LZ) - p.hz + rr;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - rr;
    }
    case 'cyl': {
      toLocal(p, x, y, z);
      const rr = p.round;
      const dx = Math.sqrt(LX * LX + LZ * LZ) - p.r + rr, dy = Math.abs(LY) - p.hh + rr;
      const ox = Math.max(dx, 0), oy = Math.max(dy, 0);
      return Math.min(Math.max(dx, dy), 0) + Math.sqrt(ox * ox + oy * oy) - rr;
    }
    case 'capsule': {
      const pax = x - p.ax, pay = y - p.ay, paz = z - p.az;
      let h = (pax * p.bax + pay * p.bay + paz * p.baz) * p.invLen2;
      h = h < 0 ? 0 : h > 1 ? 1 : h;
      const dx = pax - p.bax * h, dy = pay - p.bay * h, dz = paz - p.baz * h;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.ra + (p.rb - p.ra) * h);
    }
    case 'ellipsoid': {
      toLocal(p, x, y, z);
      const ax = LX / p.ex, ay = LY / p.ey, az = LZ / p.ez;
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const bx = LX / (p.ex * p.ex), by = LY / (p.ey * p.ey), bz = LZ / (p.ez * p.ez);
      const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
      return k1 < 1e-6 ? -Math.min(p.ex, p.ey, p.ez) : (k0 * (k0 - 1)) / k1;
    }
    case 'torus': {
      toLocal(p, x, y, z);
      const qx = Math.sqrt(LX * LX + LZ * LZ) - p.R;
      return Math.sqrt(qx * qx + LY * LY) - p.r;
    }
    case 'bowl': { // lower part of a spherical shell (a bowl / nest)
      toLocal(p, x, y, z);
      const shell = Math.abs(Math.sqrt(LX * LX + LY * LY + LZ * LZ) - p.R) - p.t;
      return Math.max(shell, LY - p.cut);
    }
    case 'cup': { // hollow cylinder with a floor (mug, can, bottle cap)
      toLocal(p, x, y, z);
      const rad = Math.sqrt(LX * LX + LZ * LZ);
      const d1x = rad - p.r, d1y = Math.abs(LY) - p.hh;
      const outer = Math.min(Math.max(d1x, d1y), 0) + Math.hypot(Math.max(d1x, 0), Math.max(d1y, 0));
      const iy = LY - p.t; // inner cavity starts `t` above the bottom
      const d2x = rad - (p.r - p.t), d2y = Math.abs(iy) - p.hh;
      const inner = Math.min(Math.max(d2x, d2y), 0) + Math.hypot(Math.max(d2x, 0), Math.max(d2y, 0));
      return Math.max(outer, -inner);
    }
  }
  return 1e9;
}

export class World {
  constructor() {
    this.prims = [];
    this.cand = [];
    this.k = 1.6;        // smooth-union radius (fillet size)
    this.hit = null;     // nearest prim of the last dist() call
  }

  clear() { this.prims.length = 0; this.cand.length = 0; this.hit = null; }

  add(p) { this.prims.push(p); return p; }

  // ── Constructors ────────────────────────────────────────────────────────
  plane(h = 0) { const p = new Prim('plane'); p.h = h; p.br = Infinity; return this.add(p); }

  sphere(c, r) {
    const p = new Prim('sphere'); p.cx = c.x; p.cy = c.y; p.cz = c.z; p.r = r; p.br = r; return this.add(p);
  }

  box(c, size, q = null, round = 0.3) {
    const p = new Prim('box'); p.cx = c.x; p.cy = c.y; p.cz = c.z;
    p.hx = size.x / 2; p.hy = size.y / 2; p.hz = size.z / 2; p.round = Math.min(round, p.hx, p.hy, p.hz);
    p.br = Math.hypot(p.hx, p.hy, p.hz);
    if (q) p.setRotation(q);
    return this.add(p);
  }

  cyl(c, r, h, q = null, round = 0.2) {
    const p = new Prim('cyl'); p.cx = c.x; p.cy = c.y; p.cz = c.z;
    p.r = r; p.hh = h / 2; p.round = Math.min(round, r, h / 2); p.br = Math.hypot(r, h / 2);
    if (q) p.setRotation(q);
    return this.add(p);
  }

  capsule(a, b, ra, rb = ra) {
    const p = new Prim('capsule');
    p.ax = a.x; p.ay = a.y; p.az = a.z;
    p.bax = b.x - a.x; p.bay = b.y - a.y; p.baz = b.z - a.z;
    const l2 = p.bax * p.bax + p.bay * p.bay + p.baz * p.baz;
    p.invLen2 = l2 > 0 ? 1 / l2 : 0;
    p.ra = ra; p.rb = rb;
    p.cx = (a.x + b.x) / 2; p.cy = (a.y + b.y) / 2; p.cz = (a.z + b.z) / 2;
    p.br = Math.sqrt(l2) / 2 + Math.max(ra, rb);
    return this.add(p);
  }

  ellipsoid(c, radii, q = null) {
    const p = new Prim('ellipsoid'); p.cx = c.x; p.cy = c.y; p.cz = c.z;
    p.ex = radii.x; p.ey = radii.y; p.ez = radii.z; p.br = Math.max(radii.x, radii.y, radii.z);
    if (q) p.setRotation(q);
    return this.add(p);
  }

  torus(c, R, r, q = null) {
    const p = new Prim('torus'); p.cx = c.x; p.cy = c.y; p.cz = c.z; p.R = R; p.r = r; p.br = R + r;
    if (q) p.setRotation(q);
    return this.add(p);
  }

  bowl(c, R, t, cut, q = null) {
    const p = new Prim('bowl'); p.cx = c.x; p.cy = c.y; p.cz = c.z; p.R = R; p.t = t; p.cut = cut; p.br = R + t;
    if (q) p.setRotation(q);
    return this.add(p);
  }

  cup(c, r, h, t, q = null) {
    const p = new Prim('cup'); p.cx = c.x; p.cy = c.y; p.cz = c.z; p.r = r; p.hh = h / 2; p.t = t; p.br = Math.hypot(r, h / 2);
    if (q) p.setRotation(q);
    return this.add(p);
  }

  // Move a dynamic prim (roomba, etc.). Records its motion so riders follow it.
  moveTo(p, x, y, z, yaw = null) {
    p.vx = x - p.cx; p.vz = z - p.cz;
    p.cx = x; p.cy = y; p.cz = z;
    if (yaw !== null) {
      p.vrot = yaw - (p.yaw ?? yaw);
      p.yaw = yaw;
      p.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    }
  }

  // ── Queries ─────────────────────────────────────────────────────────────
  gather(x, y, z, R, out = this.cand) {
    out.length = 0;
    for (const p of this.prims) {
      if (p.br === Infinity) { out.push(p); continue; }
      const dx = x - p.cx, dy = y - p.cy, dz = z - p.cz;
      const lim = p.br + R;
      if (dx * dx + dy * dy + dz * dz < lim * lim) out.push(p);
    }
    return out;
  }

  dist(x, y, z, list = this.cand) {
    const k = this.k;
    let d = 1e9, best = 1e9, hit = null;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const di = primDist(p, x, y, z);
      if (di < best) { best = di; hit = p; }
      // polynomial smooth min
      const h = Math.max(k - Math.abs(d - di), 0) / k;
      d = Math.min(d, di) - h * h * k * 0.25;
    }
    this.hit = hit;
    return d;
  }

  normal(x, y, z, out, eps = 0.22, list = this.cand) {
    const hit = this.hit;
    const nx = this.dist(x + eps, y, z, list) - this.dist(x - eps, y, z, list);
    const ny = this.dist(x, y + eps, z, list) - this.dist(x, y - eps, z, list);
    const nz = this.dist(x, y, z + eps, list) - this.dist(x, y, z - eps, list);
    this.hit = hit;
    out.set(nx, ny, nz);
    const l = out.length();
    if (l < 1e-8) out.set(0, 1, 0); else out.multiplyScalar(1 / l);
    return out;
  }

  // Sphere-trace a ray. Returns hit distance or -1.
  raycast(o, d, maxT, filter = null) {
    const list = this._rayList || (this._rayList = []);
    list.length = 0;
    for (const p of this.prims) {
      if (filter && !filter(p)) continue;
      if (p.br === Infinity) { list.push(p); continue; }
      const cx = p.cx - o.x, cy = p.cy - o.y, cz = p.cz - o.z;
      let t = cx * d.x + cy * d.y + cz * d.z;
      t = t < 0 ? 0 : t > maxT ? maxT : t;
      const ex = cx - d.x * t, ey = cy - d.y * t, ez = cz - d.z * t;
      const lim = p.br + 2;
      if (ex * ex + ey * ey + ez * ez < lim * lim) list.push(p);
    }
    if (!list.length) return -1;
    let t = 0;
    for (let i = 0; i < 160; i++) {
      const dd = this.dist(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, list);
      if (dd < 0.04) return t;
      t += Math.max(dd * 0.9, 0.03);
      if (t > maxT) return -1;
    }
    return -1;
  }
}
