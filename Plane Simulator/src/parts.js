// ─────────────────────────────────────────────────────────────────────────────
// Procedural geometry kit used to build every aircraft:
//   loft()      skin a list of rings (same vertex count) into a closed mesh
//   body()      fuselage / nacelle from elliptical stations along Z
//   surface()   tapered, swept airfoil panel (wings, tails, fins) or a chord
//               slice of one (ailerons, flaps, elevators, rudders)
//   hinged()    wraps a control-surface mesh in a pivot on its hinge line so
//               mover.rotation.x is the deflection (+ = trailing edge down /
//               right for a vertical surface)
//   gearUnit()  retractable strut with compression, steering and spinning wheels
//   jetEngine() / propeller()
// Body frame: +X right, +Y up, −Z forward (nose).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ── Materials ────────────────────────────────────────────────────────────────
export function makeMaterials(spec) {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...o });
  return {
    paint: std(spec.color, { roughness: 0.35, metalness: 0.3 }),
    accent: std(spec.accent, { roughness: 0.4 }),
    metal: std(0xb8bec7, { roughness: 0.3, metalness: 0.85 }),
    dark: std(0x2a2e35, { roughness: 0.6 }),
    black: std(0x111317, { roughness: 0.7, metalness: 0.1 }),
    tire: std(0x161616, { roughness: 0.95, metalness: 0 }),
    hub: std(0xd0d4da, { roughness: 0.35, metalness: 0.8 }),
    strut: std(0xc9ced6, { roughness: 0.25, metalness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.45, depthWrite: false }),
    canopy: new THREE.MeshPhysicalMaterial({ color: 0x9fb8c9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    window: std(0x18212c, { roughness: 0.15, metalness: 0.6 }),
    interior: std(0x3b4049, { roughness: 0.85, metalness: 0.05 }),
    interiorDark: std(0x22252b, { roughness: 0.9, metalness: 0.05 }),
    propDisc: new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }),
  };
}

// ── Loft ─────────────────────────────────────────────────────────────────────
/** rings: Vector3[][] — each ring a closed loop, all rings the same length. */
export function loft(rings, { capStart = true, capEnd = true } = {}) {
  const M = rings[0].length;
  const pos = [];
  const idx = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + ((j + 1) % M), c = (i + 1) * M + ((j + 1) % M), d = (i + 1) * M + j;
      idx.push(a, c, b, a, d, c);
    }
  }
  // Fix winding so normals point outward: compare face normals with the
  // direction from the shape's centre to the face.
  const centre = V();
  for (const r of rings) for (const p of r) centre.add(p);
  centre.divideScalar(rings.length * M);
  orient(pos, idx, 0, idx.length, centre);

  const cap = (ring, other) => {
    const base = pos.length / 3;
    const c = V();
    for (const p of ring) { c.add(p); pos.push(p.x, p.y, p.z); }
    c.divideScalar(M);
    pos.push(c.x, c.y, c.z);
    const start = idx.length;
    for (let j = 0; j < M; j++) idx.push(base + M, base + j, base + ((j + 1) % M));
    const oc = V();
    for (const p of other) oc.add(p);
    oc.divideScalar(M);
    // Outward = away from the neighbouring ring.
    orient(pos, idx, start, idx.length, oc);
  };
  if (capStart) cap(rings[0], rings[1]);
  if (capEnd) cap(rings.at(-1), rings.at(-2));

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const _a = V(), _b = V(), _c = V(), _n = V(), _m = V();
function orient(pos, idx, from, to, inside) {
  let score = 0;
  for (let t = from; t < to; t += 3) {
    _a.fromArray(pos, idx[t] * 3); _b.fromArray(pos, idx[t + 1] * 3); _c.fromArray(pos, idx[t + 2] * 3);
    _n.subVectors(_b, _a).cross(_m.subVectors(_c, _a));
    _m.copy(_a).add(_b).add(_c).divideScalar(3).sub(inside);
    score += _n.dot(_m);
  }
  if (score < 0) for (let t = from; t < to; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
}

// ── Fuselage-like bodies ─────────────────────────────────────────────────────
/**
 * stations: [z, rx, ry, cy = 0, squareness = 0] along the body (sorted by z).
 * squareness 0 = ellipse, toward 1 = rounded box (cargo fuselages).
 */
export function body(stations, seg = 24, x = 0) {
  const rings = stations.map(([z, rx, ry, cy = 0, sq = 0]) => {
    const ring = [];
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      let c = Math.cos(a), s = Math.sin(a);
      if (sq > 0) {
        const e = 2 / (2 + sq * 6); // superellipse exponent
        c = Math.sign(c) * Math.abs(c) ** e;
        s = Math.sign(s) * Math.abs(s) ** e;
      }
      ring.push(V(x + c * Math.max(rx, 1e-3), cy + s * Math.max(ry, 1e-3), z));
    }
    return ring;
  });
  return loft(rings);
}

// ── Airfoil surfaces ─────────────────────────────────────────────────────────
// NACA-00xx half thickness at chord fraction u (closed trailing edge).
const naca = (u, t) => 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);

/**
 * A tapered, swept panel. root/tip are leading-edge points; chord runs +Z.
 * thick = thickness ratio. vertical = thickness along X (fins) instead of Y.
 * [u0,u1] chord slice, [s0,s1] span slice.
 */
export function surface({ root, tip, rootChord, tipChord, thick = 0.12, vertical = false, u0 = 0, u1 = 1, s0 = 0, s1 = 1, spanSeg = 1, n = 9 }) {
  const P0 = V(...root), P1 = V(...tip);
  const us = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    us.push(u0 + (u1 - u0) * (u0 === 0 ? (1 - Math.cos(t * Math.PI / 2)) : t));
  }
  const rings = [];
  for (let k = 0; k <= spanSeg; k++) {
    const s = s0 + (s1 - s0) * (k / spanSeg);
    const le = P0.clone().lerp(P1, s);
    const c = rootChord + (tipChord - rootChord) * s;
    const ring = [];
    const push = (u, sign) => {
      const h = Math.max(naca(u, thick), 0.004) * c * sign;
      ring.push(vertical ? V(le.x + h, le.y, le.z + u * c) : V(le.x, le.y + h, le.z + u * c));
    };
    for (let i = us.length - 1; i >= 0; i--) push(us[i], 1); // top: TE → LE
    for (let i = 1; i < us.length - 1; i++) push(us[i], -1); // bottom: LE → TE
    rings.push(ring);
  }
  return loft(rings);
}

/** Hinge points (u along chord, s0/s1 along span) for a surface() definition. */
export function hingeLine(def, u, s0, s1) {
  const P0 = V(...def.root), P1 = V(...def.tip);
  const at = (s) => {
    const c = def.rootChord + (def.tipChord - def.rootChord) * s;
    return P0.clone().lerp(P1, s).add(V(0, 0, u * c));
  };
  return [at(s0), at(s1)];
}

/**
 * Put a mesh on a hinge running a → b. Returns { base, mover }; set
 * mover.rotation.x to deflect. For a hinge pointing +X, + = trailing edge down.
 */
export function hinged(mesh, a, b) {
  const base = new THREE.Group();
  base.position.copy(a);
  base.quaternion.setFromUnitVectors(V(1, 0, 0), b.clone().sub(a).normalize());
  base.updateMatrix();
  mesh.geometry.applyMatrix4(base.matrix.clone().invert());
  const mover = new THREE.Group();
  mover.add(mesh);
  base.add(mover);
  return { base, mover };
}

/**
 * A wing / tailplane half (or a fin when vertical) with an optional
 * control surface cut out of the trailing edge between s0..s1.
 * Returns { group, surfaces: { name: mover } }.
 */
export function liftingSurface(def, mat, cuts = []) {
  const group = new THREE.Group();
  const movers = {};
  // Main box: full chord except where cuts are; build span pieces.
  const breaks = new Set([0, 1]);
  for (const c of cuts) { breaks.add(c.s0); breaks.add(c.s1); }
  const bs = [...breaks].sort((a, b) => a - b);
  for (let i = 0; i < bs.length - 1; i++) {
    const s0 = bs[i], s1 = bs[i + 1];
    const cut = cuts.find((c) => c.s0 <= s0 && c.s1 >= s1);
    group.add(new THREE.Mesh(surface({ ...def, s0, s1, u1: cut ? cut.u : 1 }), mat));
    if (cut) {
      const mesh = new THREE.Mesh(surface({ ...def, s0, s1, u0: cut.u, u1: 1 }), cut.mat ?? mat);
      let [a, b] = hingeLine(def, cut.u, s0, s1);
      // Keep hinge axes pointing +X (horizontal) or +Y (vertical) for a consistent sign convention.
      if (def.vertical ? b.y < a.y : b.x < a.x) [a, b] = [b, a];
      const h = hinged(mesh, a, b);
      group.add(h.base);
      movers[cut.name] = h.mover;
    }
  }
  return { group, surfaces: movers };
}

// ── Landing gear ─────────────────────────────────────────────────────────────
/**
 * Hierarchy: pivot (retraction) → steer (yaw) → slide (compression, +y) → wheels.
 */
export function gearUnit(g, m) {
  const pivot = new THREE.Group();
  pivot.position.fromArray(g.pos);
  const steer = new THREE.Group();
  pivot.add(steer);
  const slide = new THREE.Group();
  steer.add(slide);

  const sr = Math.max(0.05, g.r * 0.22);
  const upper = new THREE.Mesh(new THREE.CylinderGeometry(sr * 1.3, sr * 1.3, g.len * 0.65, 10), m.strut);
  upper.position.y = -g.len * 0.325;
  steer.add(upper);
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr, g.len * 0.6, 10), m.metal);
  lower.position.y = -g.len * 0.7;
  slide.add(lower);
  // Torque link / small brace for detail
  const brace = new THREE.Mesh(new THREE.BoxGeometry(sr * 0.8, g.len * 0.45, sr * 0.8), m.dark);
  brace.position.set(0, -g.len * 0.35, g.r * 0.45);
  brace.rotation.x = 0.35;
  steer.add(brace);

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(g.r, g.r, g.r * 0.62, 20).rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(g.r * 0.55, g.r * 0.55, g.r * 0.66, 12).rotateZ(Math.PI / 2);
  const addWheel = (x, z) => {
    const w = new THREE.Group();
    w.position.set(x, -g.len, z);
    const tire = new THREE.Mesh(wheelGeo, m.tire);
    tire.castShadow = true;
    w.add(tire, new THREE.Mesh(hubGeo, m.hub));
    // A spoke so spinning is visible
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(g.r * 0.68, g.r * 0.9, g.r * 0.12), m.dark);
    w.add(spoke);
    slide.add(w);
    wheels.push(w);
  };
  const dx = g.r * 0.45 + 0.08;
  if (g.wheels === 1) addWheel(0, 0);
  else if (g.wheels === 2) { addWheel(-dx, 0); addWheel(dx, 0); }
  else {
    const dz = g.r * 1.15;
    for (const z of [-dz, dz]) { addWheel(-dx, z); addWheel(dx, z); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(sr * 1.4, sr * 1.4, dz * 2.3), m.strut);
    beam.position.y = -g.len;
    slide.add(beam);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.6, sr * 0.6, g.wheels === 1 ? g.r * 0.7 : dx * 2 + g.r * 0.6, 8).rotateZ(Math.PI / 2), m.strut);
  axle.position.y = -g.len;
  slide.add(axle);

  pivot.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { spec: g, pivot, steer, slide, wheels };
}

// ── Engines ──────────────────────────────────────────────────────────────────
/** Under-wing / podded turbofan. Returns { group, fan }. */
export function jetEngine(m, len, r, { pylon = 0, pylonMat } = {}) {
  const group = new THREE.Group();
  const nac = new THREE.Mesh(body([
    [-len * 0.5, r * 0.92, r * 0.92], [-len * 0.45, r, r], [-len * 0.1, r * 1.02, r * 1.02],
    [len * 0.3, r * 0.85, r * 0.85], [len * 0.5, r * 0.55, r * 0.55],
  ], 22), m.paint);
  nac.castShadow = true;
  group.add(nac);
  const intake = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 24), m.black);
  intake.position.z = -len * 0.5 - 0.01;
  intake.rotation.y = Math.PI;
  group.add(intake);
  const fan = new THREE.Group();
  fan.position.z = -len * 0.47;
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.25, r * 0.45, 14).rotateX(-Math.PI / 2), m.metal);
  spinner.position.z = -r * 0.15;
  fan.add(spinner);
  for (let i = 0; i < 12; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(r * 0.12, r * 0.78, 0.04), m.metal);
    blade.position.y = r * 0.42;
    blade.rotation.y = 0.5;
    const holder = new THREE.Group();
    holder.rotation.z = (i / 12) * Math.PI * 2;
    holder.add(blade);
    fan.add(holder);
  }
  group.add(fan);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.5, len * 0.25, 16).rotateX(Math.PI / 2), m.dark);
  exhaust.position.z = len * 0.55;
  group.add(exhaust);
  if (pylon) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(r * 0.25, pylon, len * 0.7), pylonMat ?? m.paint);
    p.position.set(0, r + pylon * 0.5 - 0.1, len * 0.05);
    p.castShadow = true;
    group.add(p);
  }
  return { group, fan };
}

/** Propeller with spinner. Blades hide and a blur disc shows at high rpm. */
export function propeller(m, radius, blades = 3) {
  const group = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.13, radius * 0.35, 16).rotateX(-Math.PI / 2), m.accent);
  spinner.position.z = -radius * 0.1;
  group.add(spinner);
  const bladeGroup = new THREE.Group();
  for (let i = 0; i < blades; i++) {
    const holder = new THREE.Group();
    holder.rotation.z = (i / blades) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.13, radius * 0.95, 0.04), m.black);
    b.position.y = radius * 0.52;
    b.rotation.y = 0.35;
    const tipPaint = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.135, radius * 0.08, 0.045), m.accent);
    tipPaint.position.y = radius * 0.95;
    tipPaint.rotation.y = 0.35;
    holder.add(b, tipPaint);
    bladeGroup.add(holder);
  }
  group.add(bladeGroup);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), m.propDisc);
  disc.visible = false;
  group.add(disc);
  return { group, blades: bladeGroup, disc };
}

/** A row of small dark windows along one side of a cylindrical fuselage. */
export function windowRow(m, { x, y, z0, z1, pitch, w, h, side }) {
  const count = Math.max(1, Math.floor((z1 - z0) / pitch));
  const geo = new THREE.PlaneGeometry(w, h);
  const inst = new THREE.InstancedMesh(geo, m.window, count);
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    o.position.set(x * side, y, z0 + i * pitch);
    o.rotation.set(0, (side * Math.PI) / 2, 0);
    o.updateMatrix();
    inst.setMatrixAt(i, o.matrix);
  }
  return inst;
}

/** Nav lights / beacons: small unlit spheres that bloom-ish via additive sprites. */
export function navLight(color, size = 0.12) {
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), mat);
  const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(size * 6);
  mesh.add(glow);
  return mesh;
}

let _glow;
export function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c);
  _glow.colorSpace = THREE.SRGBColorSpace;
  return _glow;
}
