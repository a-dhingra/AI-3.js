// ─────────────────────────────────────────────────────────────────────────────
// Builder: makes a visible mesh AND its matching collision primitive in one call,
// so what you see is what the ant can walk on.
//
//   b.box({ p:[x,y,z], s:[w,h,d], rot:[rx,ry,rz], r:round, mat, tag })
//   b.cyl({ p, r, h, rot, mat })            (axis = local Y)
//   b.capsule({ a, b, ra, rb, mat })        (tapered: trunks, branches, legs)
//   b.sphere / b.ellipsoid / b.torus / b.bowl / b.cup
//
// Pass collide:false for decoration only. Everything is added to b.root.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (a) => (a instanceof THREE.Vector3 ? a : new THREE.Vector3(a[0], a[1], a[2]));
const Q = (rot) => (rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')) : null);
const UP = new THREE.Vector3(0, 1, 0);

export class Builder {
  constructor(root, world) {
    this.root = root;
    this.world = world;
    this.mats = new Map();
  }

  // Cached standard material from a colour string or options object.
  mat(c, o = {}) {
    if (c && c.isMaterial) return c;
    const key = c + JSON.stringify(o);
    if (!this.mats.has(key)) {
      this.mats.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0, ...o }));
    }
    return this.mats.get(key);
  }

  _add(geo, m, p, q, o) {
    const mesh = new THREE.Mesh(geo, this.mat(m ?? '#888'));
    mesh.position.copy(p);
    if (q) mesh.quaternion.copy(q);
    mesh.castShadow = o.shadow !== false;
    mesh.receiveShadow = true;
    (o.parent || this.root).add(mesh);
    return mesh;
  }

  _prim(prim, o) {
    if (!prim) return prim;
    if (o.tag) prim.tag = o.tag;
    if (o.noCover) prim.noCover = true;
    return prim;
  }

  box(o) {
    const p = V(o.p), s = V(o.s), q = Q(o.rot), r = o.r ?? 0.4;
    const geo = r > 0.01 ? new RoundedBoxGeometry(s.x, s.y, s.z, 3, Math.min(r, s.x / 2, s.y / 2, s.z / 2)) : new THREE.BoxGeometry(s.x, s.y, s.z);
    if (o.uv) scaleUV(geo, o.uv);
    const mesh = this._add(geo, o.mat, p, q, o);
    const prim = o.collide === false ? null : this._prim(this.world.box(p, s, q, r), o);
    return { mesh, prim };
  }

  cyl(o) {
    const p = V(o.p), q = Q(o.rot);
    const geo = new THREE.CylinderGeometry(o.rt ?? o.r, o.r, o.h, o.seg ?? 32, 1, !!o.open);
    const mesh = this._add(geo, o.mat, p, q, o);
    const prim = o.collide === false ? null : this._prim(this.world.cyl(p, Math.max(o.r, o.rt ?? 0), o.h, q, o.round ?? 0.3), o);
    return { mesh, prim };
  }

  capsule(o) {
    const a = V(o.a), b = V(o.b), ra = o.ra ?? o.r, rb = o.rb ?? ra;
    const dir = b.clone().sub(a), len = dir.length();
    dir.normalize();
    const group = new THREE.Group();
    const m = this.mat(o.mat ?? '#888');
    const seg = o.seg ?? 20;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rb, ra, len, seg, Math.max(1, Math.round(len / 20)), true), m);
    if (o.uv) scaleUV(cyl.geometry, o.uv);
    cyl.position.copy(a).addScaledVector(dir, len / 2);
    cyl.quaternion.setFromUnitVectors(UP, dir);
    group.add(cyl);
    if (o.caps !== false) {
      const sa = new THREE.Mesh(new THREE.SphereGeometry(ra, seg, Math.max(6, seg / 2)), m); sa.position.copy(a); group.add(sa);
      const sb = new THREE.Mesh(new THREE.SphereGeometry(rb, seg, Math.max(6, seg / 2)), m); sb.position.copy(b); group.add(sb);
    }
    group.traverse((x) => { if (x.isMesh) { x.castShadow = o.shadow !== false; x.receiveShadow = true; } });
    (o.parent || this.root).add(group);
    const prim = o.collide === false ? null : this._prim(this.world.capsule(a, b, ra, rb), o);
    return { mesh: group, prim, dir, len };
  }

  sphere(o) {
    const p = V(o.p);
    const mesh = this._add(new THREE.SphereGeometry(o.r, o.seg ?? 28, Math.max(8, (o.seg ?? 28) / 2)), o.mat, p, null, o);
    const prim = o.collide === false ? null : this._prim(this.world.sphere(p, o.r), o);
    return { mesh, prim };
  }

  ellipsoid(o) {
    const p = V(o.p), s = V(o.s), q = Q(o.rot);
    const mesh = this._add(new THREE.SphereGeometry(1, o.seg ?? 32, Math.max(8, (o.seg ?? 32) / 2)), o.mat, p, q, o);
    mesh.scale.copy(s);
    const prim = o.collide === false ? null : this._prim(this.world.ellipsoid(p, s, q), o);
    return { mesh, prim };
  }

  torus(o) {
    const p = V(o.p);
    // TorusGeometry lies in local XY; our SDF torus lies in local XZ → pre-rotate geometry.
    const geo = new THREE.TorusGeometry(o.R, o.r, o.seg ?? 16, o.tseg ?? 40);
    geo.rotateX(Math.PI / 2);
    const q = Q(o.rot);
    const mesh = this._add(geo, o.mat, p, q, o);
    const prim = o.collide === false ? null : this._prim(this.world.torus(p, o.R, o.r, q), o);
    return { mesh, prim };
  }

  // Bowl: lower cap of a sphere shell of radius R, thickness t, cut at local y = cut.
  bowl(o) {
    const p = V(o.p), q = Q(o.rot), R = o.R, t = o.t, cut = o.cut;
    const pts = [];
    const a0 = Math.asin(Math.max(-1, Math.min(1, cut / (R + t))));
    const N = 24;
    for (let i = 0; i <= N; i++) { // outer surface, bottom → rim
      const a = -Math.PI / 2 + (i / N) * (a0 + Math.PI / 2);
      pts.push(new THREE.Vector2(Math.cos(a) * (R + t), Math.sin(a) * (R + t)));
    }
    const ai = Math.asin(Math.max(-1, Math.min(1, cut / (R - t))));
    for (let i = N; i >= 0; i--) { // inner surface, rim → bottom
      const a = -Math.PI / 2 + (i / N) * (ai + Math.PI / 2);
      pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * (R - t)), Math.sin(a) * (R - t)));
    }
    const geo = new THREE.LatheGeometry(pts, o.seg ?? 48);
    const mesh = this._add(geo, o.mat, p, q, o);
    if (mesh.material.side !== THREE.DoubleSide) { mesh.material = mesh.material.clone(); mesh.material.side = THREE.DoubleSide; }
    const prim = o.collide === false ? null : this._prim(this.world.bowl(p, R, t, cut, q), o);
    return { mesh, prim };
  }

  // Cup: hollow cylinder radius r, height h, wall/floor thickness t (open top).
  cup(o) {
    const p = V(o.p), q = Q(o.rot), r = o.r, h = o.h, t = o.t;
    const hh = h / 2;
    const pts = [
      new THREE.Vector2(0.001, -hh), new THREE.Vector2(r - 0.3, -hh), new THREE.Vector2(r, -hh + 0.3),
      new THREE.Vector2(r, hh), new THREE.Vector2(r - t, hh), new THREE.Vector2(r - t, -hh + t), new THREE.Vector2(0.001, -hh + t),
    ];
    const geo = new THREE.LatheGeometry(pts, o.seg ?? 48);
    const mesh = this._add(geo, o.mat, p, q, o);
    const prim = o.collide === false ? null : this._prim(this.world.cup(p, r, h, t, q), o);
    return { mesh, prim };
  }
}

function scaleUV(geo, [u, v]) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  uv.needsUpdate = true;
}

export { V, Q };
