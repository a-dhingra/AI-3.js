// ─────────────────────────────────────────────────────────────────────────────
// The five airframes, built from the parts kit. Each builder fills ctx with
// meshes (on ctx.root) and registers moving parts (control surfaces, props,
// fans, afterburners, lights). Landing gear is added afterwards from specs.js.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { body, surface, hingeLine, hinged, liftingSurface, jetEngine, propeller } from './parts.js';
import { addLights } from './models.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mesh = (ctx, geo, mat) => { const o = new THREE.Mesh(geo, mat); ctx.root.add(o); return o; };

// ── Fuselage surface sampling (for windows, windshields) ─────────────────────
function hullAt(F, z) {
  let i = 0;
  while (i < F.length - 2 && F[i + 1][0] < z) i++;
  const [z0, rx0, ry0, cy0 = 0] = F[i], [z1, rx1, ry1, cy1 = 0] = F[i + 1];
  const t = Math.min(1, Math.max(0, (z - z0) / (z1 - z0)));
  return { rx: rx0 + (rx1 - rx0) * t, ry: ry0 + (ry1 - ry0) * t, cy: cy0 + (cy1 - cy0) * t };
}
function onHull(F, z, a, lift = 0.015) {
  const p = (zz, aa) => { const h = hullAt(F, zz); return V(Math.cos(aa) * h.rx, h.cy + Math.sin(aa) * h.ry, zz); };
  const c = p(z, a);
  const tz = p(z + 0.05, a).sub(p(z - 0.05, a));
  const ta = p(z, a + 0.01).sub(p(z, a - 0.01));
  const n = ta.cross(tz).normalize();
  if (n.dot(V(Math.cos(a), Math.sin(a), 0)) < 0) n.negate();
  return { pos: c.addScaledVector(n, lift), n };
}
/** A flat pane (windshield / window) lying on the hull, invisible from inside. */
function pane(ctx, F, z, a, w, h, mat) {
  const { pos, n } = onHull(F, z, a);
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  o.position.copy(pos);
  o.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  ctx.root.add(o);
  return o;
}
/** Rows of windows (or a cheat-line made of touching panes) on both sides. */
function hullRow(ctx, F, { z0, z1, pitch, a, w, h, mat }) {
  const count = Math.floor((z1 - z0) / pitch);
  const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h), mat, count * 2);
  const o = new THREE.Object3D();
  let k = 0;
  for (const side of [a, Math.PI - a]) {
    for (let i = 0; i < count; i++) {
      const { pos, n } = onHull(F, z0 + i * pitch, side, 0.02);
      o.position.copy(pos);
      o.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      o.updateMatrix();
      inst.setMatrixAt(k++, o.matrix);
    }
  }
  ctx.root.add(inst);
}

const mirrorDef = (d) => ({ ...d, root: [-d.root[0], d.root[1], d.root[2]], tip: [-d.tip[0], d.tip[1], d.tip[2]] });

/** Right + left copies of a lifting surface, routing cuts to the right control lists. */
function pair(ctx, def, cuts, mat) {
  for (const side of ['R', 'L']) {
    const d = side === 'R' ? def : mirrorDef(def);
    const named = cuts.map((c) => ({ ...c, name: c.role }));
    const { group, surfaces } = liftingSurface(d, mat, named);
    ctx.root.add(group);
    for (const [role, mover] of Object.entries(surfaces)) {
      if (role === 'aileron') ctx.surf['aileron' + side].push(mover);
      else ctx.surf[role].push(mover);
    }
  }
}
function fin(ctx, def, cut, mat) {
  const { group, surfaces } = liftingSurface({ ...def, vertical: true }, mat, cut ? [{ ...cut, name: 'rudder' }] : []);
  ctx.root.add(group);
  if (surfaces.rudder) ctx.surf.rudder.push(surfaces.rudder);
}
/** Spoiler plates on top of the wing between span s0..s1. */
function spoilers(ctx, def, s0, s1, n, mat) {
  for (const side of ['R', 'L']) {
    const d = side === 'R' ? def : mirrorDef(def);
    for (let i = 0; i < n; i++) {
      const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 0.95)) / n;
      const [ha, hb] = hingeLine(d, 0.55, a, b);
      const ca = d.rootChord + (d.tipChord - d.rootChord) * a, cb = d.rootChord + (d.tipChord - d.rootChord) * b;
      ha.y += 0.41 * d.thick * ca; hb.y += 0.41 * d.thick * cb;
      const plate = surface({ root: ha.toArray(), tip: hb.toArray(), rootChord: ca * 0.19, tipChord: cb * 0.19, thick: 0.03, n: 3 });
      let [p, q] = [ha, hb];
      if (q.x < p.x) [p, q] = [q, p];
      const h = hinged(new THREE.Mesh(plate, mat), p, q);
      ctx.root.add(h.base);
      ctx.surf['spoiler' + side].push(h.mover);
    }
  }
}
function rod(ctx, a, b, r, mat) {
  const A = V(...a), B = V(...b);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), mat);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize());
  ctx.root.add(o);
}
function addProp(ctx, pos, radius, blades) {
  const p = propeller(ctx.m, radius, blades);
  p.group.position.set(...pos);
  ctx.root.add(p.group);
  ctx.props.push(p);
}
function addJet(ctx, pos, len, r, pylon) {
  const e = jetEngine(ctx.m, len, r, { pylon });
  e.group.position.set(...pos);
  ctx.root.add(e.group);
  ctx.fans.push(e.fan);
}

// ── Builders ─────────────────────────────────────────────────────────────────
export const BUILDERS = {
  skylark(ctx) {
    const { m } = ctx;
    const F = [[-4.0, 0.3, 0.35, -0.05, 0.2], [-3.6, 0.48, 0.5, -0.02, 0.3], [-2.6, 0.56, 0.62, 0.05, 0.4], [-1.5, 0.6, 0.75, 0.15, 0.5],
      [0.3, 0.58, 0.72, 0.15, 0.5], [1.5, 0.42, 0.52, 0.2, 0.4], [3.0, 0.2, 0.3, 0.32, 0.2], [4.2, 0.07, 0.14, 0.42]];
    mesh(ctx, body(F), m.paint);
    const wing = { root: [0.5, 0.95, -0.95], tip: [5.5, 1.05, -0.85], rootChord: 1.55, tipChord: 1.15, thick: 0.13, spanSeg: 2 };
    pair(ctx, wing, [{ role: 'flap', s0: 0, s1: 0.5, u: 0.72 }, { role: 'aileron', s0: 0.55, s1: 0.95, u: 0.74 }], m.paint);
    mesh(ctx, new THREE.BoxGeometry(1.15, 0.16, 1.5), m.paint).position.set(0, 0.97, -0.2);
    for (const s of [-1, 1]) rod(ctx, [s * 0.55, -0.3, -0.4], [s * 2.7, 0.93, -0.55], 0.04, m.paint);
    pair(ctx, { root: [0.1, 0.35, 3.0], tip: [1.75, 0.38, 3.35], rootChord: 1.0, tipChord: 0.62, thick: 0.1 },
      [{ role: 'elevator', s0: 0, s1: 1, u: 0.58 }], m.paint);
    fin(ctx, { root: [0, 0.45, 2.4], tip: [0, 1.7, 3.55], rootChord: 1.7, tipChord: 0.75, thick: 0.1 }, { s0: 0.05, s1: 1, u: 0.6, mat: m.accent }, m.paint);
    addProp(ctx, [0, -0.05, -4.12], 0.95, 2);
    // Cheat-line, windshield and cabin windows
    hullRow(ctx, F, { z0: -3.9, z1: 3.6, pitch: 0.5, a: -0.35, w: 0.5, h: 0.12, mat: m.accent });
    pane(ctx, F, -1.75, Math.PI / 2 - 0.35, 0.65, 0.7, m.glass);
    pane(ctx, F, -1.75, Math.PI / 2 + 0.35, 0.65, 0.7, m.glass);
    for (const a of [0.35, Math.PI - 0.35]) { pane(ctx, F, -0.75, a, 1.1, 0.5, m.glass); pane(ctx, F, 0.6, a, 0.8, 0.42, m.glass); }
    rod(ctx, [0.25, -0.5, -3.1], [0.25, -0.55, -1.8], 0.04, m.dark); // exhaust
    addLights(ctx, { wingTipL: V(-5.52, 1.05, -0.3), wingTipR: V(5.52, 1.05, -0.3), tail: V(0, 0.5, 4.25), beaconTop: V(0, 1.75, 3.6) });
  },

  viper(ctx) {
    const { m } = ctx;
    ctx.flaperon = true;
    const F = [[-8.0, 0.03, 0.03, -0.05], [-7.2, 0.3, 0.32, -0.05], [-6, 0.52, 0.55, 0], [-4.6, 0.68, 0.72, 0.02, 0.15], [-3, 0.85, 0.8, 0, 0.3],
      [-1, 1.05, 0.8, -0.05, 0.45], [2, 1.15, 0.78, -0.05, 0.5], [4.5, 1.0, 0.72, 0, 0.4], [6.4, 0.72, 0.66, 0.05, 0.2], [7.0, 0.64, 0.62, 0.05]];
    mesh(ctx, body(F), m.paint);
    mesh(ctx, body([[-3.1, 0.3, 0.25, 0.55], [-1, 0.45, 0.42, 0.58], [3, 0.3, 0.28, 0.55], [5.2, 0.05, 0.05, 0.5]], 16), m.paint); // spine
    mesh(ctx, body([[-2.7, 0.62, 0.42, -0.85, 0.5], [-1.0, 0.66, 0.45, -0.8, 0.5], [1.5, 0.55, 0.35, -0.55, 0.4], [3, 0.3, 0.2, -0.4]], 18), m.paint);
    const intake = mesh(ctx, new THREE.CircleGeometry(1, 20), m.black);
    intake.scale.set(0.58, 0.38, 1); intake.position.set(0, -0.85, -2.72); intake.rotation.y = Math.PI;
    const canopy = mesh(ctx, new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m.canopy);
    canopy.scale.set(0.56, 0.62, 1.75); canopy.position.set(0, 0.62, -3.9);
    rod(ctx, [0, -0.05, -8.0], [0, -0.05, -8.9], 0.025, m.metal); // pitot probe
    pair(ctx, { root: [0.9, -0.15, -2.4], tip: [4.85, -0.2, 0.9], rootChord: 5.0, tipChord: 1.25, thick: 0.05 },
      [{ role: 'aileron', s0: 0.08, s1: 0.85, u: 0.76 }], m.paint);
    // All-moving stabilators, hinged at 30% chord
    const stab = { root: [1.0, -0.1, 4.4], tip: [3.4, -0.2, 6.3], rootChord: 2.4, tipChord: 0.9, thick: 0.05 };
    for (const d of [stab, mirrorDef(stab)]) {
      let [a, b] = hingeLine(d, 0.3, 0, 1);
      if (b.x < a.x) [a, b] = [b, a];
      const h = hinged(new THREE.Mesh(surface(d), m.paint), a, b);
      ctx.root.add(h.base);
      ctx.surf.elevator.push(h.mover);
    }
    fin(ctx, { root: [0, 0.6, 2.8], tip: [0, 3.5, 5.7], rootChord: 3.4, tipChord: 1.1, thick: 0.05 }, { s0: 0.08, s1: 0.82, u: 0.72 }, m.paint);
    for (const s of [-1, 1]) {
      ctx.root.add(liftingSurface({ root: [s * 0.6, -0.55, 3.9], tip: [s * 0.85, -0.95, 4.5], rootChord: 1.1, tipChord: 0.55, thick: 0.06, vertical: true }, m.paint).group);
      // Wing-tip missiles
      mesh(ctx, body([[-0.7, 0.01, 0.01, -0.2], [-0.4, 0.08, 0.08, -0.2], [2.6, 0.08, 0.08, -0.2]], 10, s * 4.97), m.hub);
      mesh(ctx, new THREE.BoxGeometry(0.4, 0.02, 0.35), m.hub).position.set(s * 4.97, -0.2, 2.4);
    }
    // Nozzle, glowing core and afterburner plume
    const nozzle = mesh(ctx, new THREE.CylinderGeometry(0.52, 0.62, 1.0, 20, 1, true).rotateX(Math.PI / 2), m.dark);
    nozzle.position.z = 7.4;
    nozzle.material = m.dark.clone(); nozzle.material.side = THREE.DoubleSide;
    const core = mesh(ctx, new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.position.z = 7.6;
    const cone = mesh(ctx, new THREE.ConeGeometry(0.48, 5, 18, 1, true).translate(0, 2.5, 0).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.z = 7.7;
    ctx.afterburners.push({ cone, core });
    addLights(ctx, { wingTipL: V(-4.9, -0.2, 0.7), wingTipR: V(4.9, -0.2, 0.7), tail: V(0, 3.5, 6.85), beaconBottom: V(0, -1.0, 0) });
  },

  atlas(ctx) {
    const { m } = ctx;
    const F = [[-14.2, 0.15, 0.15, -0.4], [-13.7, 1.15, 1.15, -0.3, 0.2], [-12.2, 1.9, 1.95, -0.1, 0.3], [-9.5, 2.2, 2.25, 0, 0.35],
      [6, 2.2, 2.25, 0, 0.35], [9.5, 1.95, 1.85, 0.4, 0.3], [13.5, 1.1, 0.95, 1.3, 0.2], [16, 0.35, 0.35, 1.75]];
    mesh(ctx, body(F, 28), m.paint);
    for (const s of [-1, 1]) mesh(ctx, body([[-3.4, 0.15, 0.2, -1.5], [-2.7, 0.7, 0.8, -1.4, 0.5], [2.8, 0.7, 0.8, -1.4, 0.5], [3.8, 0.15, 0.3, -1.2]], 16, s * 2.0), m.paint);
    const wing = { root: [1.2, 2.45, -2.2], tip: [20, 2.75, -1.2], rootChord: 4.6, tipChord: 2.3, thick: 0.15, spanSeg: 2 };
    pair(ctx, wing, [{ role: 'flap', s0: 0.05, s1: 0.58, u: 0.7 }, { role: 'aileron', s0: 0.62, s1: 0.95, u: 0.72 }], m.paint);
    mesh(ctx, new THREE.BoxGeometry(2.6, 0.7, 4.8), m.paint).position.set(0, 2.3, 0.1);
    for (const s of [-1, 1]) for (const x of [6.5, 12.5]) {
      const t = (x - 1.2) / 18.8, le = -2.2 + t, wy = 2.45 + t * 0.3;
      mesh(ctx, body([[-3.4, 0.3, 0.35], [-3.0, 0.6, 0.7], [0, 0.66, 0.78], [3.6, 0.3, 0.4]].map(([z, rx, ry]) => [le + z, rx, ry, wy - 0.4]), 16, s * x), m.paint);
      addProp(ctx, [s * x, wy - 0.4, le - 3.55], 2.0, 4);
    }
    fin(ctx, { root: [0, 1.6, 9.0], tip: [0, 8.6, 13.2], rootChord: 6.2, tipChord: 3.2, thick: 0.1 }, { s0: 0.05, s1: 0.92, u: 0.68 }, m.paint);
    pair(ctx, { root: [0.15, 8.6, 13.0], tip: [8.2, 8.7, 14.6], rootChord: 3.4, tipChord: 1.5, thick: 0.1 }, [{ role: 'elevator', s0: 0, s1: 1, u: 0.66 }], m.paint);
    for (const a of [Math.PI / 2 - 0.33, Math.PI / 2 + 0.33]) pane(ctx, F, -13.15, a, 0.95, 0.7, m.glass);
    for (const a of [0.55, Math.PI - 0.55]) pane(ctx, F, -12.5, a, 0.85, 0.6, m.glass);
    hullRow(ctx, F, { z0: -9, z1: 5, pitch: 2.0, a: 0.25, w: 0.35, h: 0.35, mat: m.window });
    addLights(ctx, { wingTipL: V(-20.05, 2.75, -0.1), wingTipR: V(20.05, 2.75, -0.1), tail: V(0, 1.8, 16.1), beaconTop: V(0, 2.75, 1.5), beaconBottom: V(0, -2.3, -4) });
  },

  skyliner(ctx) {
    const { m } = ctx;
    const F = [[-18.6, 0.08, 0.08, -0.3], [-18.1, 0.75, 0.75, -0.25], [-17.0, 1.4, 1.45, -0.15], [-15.3, 1.82, 1.86, -0.05], [-13.4, 1.98, 2.02, 0],
      [9.2, 1.98, 2.02, 0], [13, 1.72, 1.66, 0.27], [17, 0.92, 0.78, 0.92], [19, 0.28, 0.26, 1.3]];
    mesh(ctx, body(F, 30), m.paint);
    mesh(ctx, body([[-6.5, 0.1, 0.1, -1.6], [-4.8, 2.1, 0.9, -1.5], [3, 2.2, 0.95, -1.45], [5.5, 0.2, 0.3, -1.3]], 20), m.paint);
    const wing = { root: [1.9, -1.25, -4.4], tip: [17, -0.05, 3.6], rootChord: 6.6, tipChord: 1.6, thick: 0.12, spanSeg: 3 };
    pair(ctx, wing, [{ role: 'flap', s0: 0.05, s1: 0.66, u: 0.74 }, { role: 'aileron', s0: 0.72, s1: 0.95, u: 0.78 }], m.paint);
    spoilers(ctx, wing, 0.22, 0.66, 4, m.paint);
    for (const s of [-1, 1]) {
      ctx.root.add(liftingSurface({ root: [s * 16.9, -0.05, 3.7], tip: [s * 17.4, 1.9, 5.1], rootChord: 1.5, tipChord: 0.55, thick: 0.1, vertical: true }, m.accent).group);
      addJet(ctx, [s * 5.8, -2.3, -4.4], 4.4, 1.05, 0.72);
    }
    pair(ctx, { root: [0.5, 0.85, 13.4], tip: [6.4, 1.25, 16.8], rootChord: 3.6, tipChord: 1.3, thick: 0.1 }, [{ role: 'elevator', s0: 0, s1: 1, u: 0.68 }], m.paint);
    fin(ctx, { root: [0, 1.75, 11.4], tip: [0, 7.9, 17.0], rootChord: 5.6, tipChord: 1.9, thick: 0.1 }, { s0: 0.04, s1: 0.95, u: 0.7 }, m.accent);
    hullRow(ctx, F, { z0: -13.5, z1: 11, pitch: 0.53, a: 0.174, w: 0.24, h: 0.32, mat: m.window });
    hullRow(ctx, F, { z0: -16, z1: 13, pitch: 0.5, a: -0.1, w: 0.52, h: 0.2, mat: m.accent });
    for (const a of [Math.PI / 2 - 0.32, Math.PI / 2 + 0.32]) pane(ctx, F, -17.0, a, 0.85, 0.55, m.glass);
    for (const a of [0.55, Math.PI - 0.55]) pane(ctx, F, -16.3, a, 0.75, 0.5, m.glass);
    addLights(ctx, { wingTipL: V(-17.05, -0.05, 3.9), wingTipR: V(17.05, -0.05, 3.9), tail: V(0, 1.3, 19.1), beaconTop: V(0, 2.05, -2), beaconBottom: V(0, -2.05, 4) });
  },

  meridian(ctx) {
    const { m } = ctx;
    const F = [[-35, 0.1, 0.1, -0.5], [-34.4, 1.25, 1.25, -0.45], [-32.8, 2.35, 2.4, -0.28], [-30.4, 3.05, 3.12, -0.1], [-28, 3.25, 3.3, 0],
      [17, 3.25, 3.3, 0], [24, 2.8, 2.7, 0.5], [31, 1.5, 1.3, 1.6], [35, 0.42, 0.4, 2.3]];
    mesh(ctx, body(F, 32), m.paint);
    mesh(ctx, body([[-12, 0.2, 0.2, -2.6], [-9, 3.6, 1.4, -2.4], [5, 3.7, 1.4, -2.35], [8, 0.3, 0.4, -2.1]], 20), m.paint);
    const wing = { root: [3.1, -2.05, -9], tip: [32, -0.4, 10], rootChord: 11, tipChord: 2.4, thick: 0.11, spanSeg: 3 };
    pair(ctx, wing, [{ role: 'flap', s0: 0.04, s1: 0.7, u: 0.76 }, { role: 'aileron', s0: 0.74, s1: 0.95, u: 0.8 }], m.paint);
    spoilers(ctx, wing, 0.2, 0.7, 5, m.paint);
    for (const s of [-1, 1]) {
      ctx.root.add(liftingSurface({ root: [s * 31.9, -0.4, 10.1], tip: [s * 32.6, 3.0, 12.4], rootChord: 2.5, tipChord: 0.9, thick: 0.1, vertical: true }, m.accent).group);
      addJet(ctx, [s * 10.5, -3.5, -6.4], 5.6, 1.35, 1.0);
      addJet(ctx, [s * 19, -2.9, -0.85], 5.4, 1.3, 0.9);
    }
    pair(ctx, { root: [0.8, 1.5, 24.2], tip: [11.5, 2.4, 30.2], rootChord: 6.5, tipChord: 2.2, thick: 0.1 }, [{ role: 'elevator', s0: 0, s1: 1, u: 0.68 }], m.paint);
    fin(ctx, { root: [0, 3.0, 21.2], tip: [0, 13.8, 31.0], rootChord: 9.0, tipChord: 3.2, thick: 0.1 }, { s0: 0.04, s1: 0.95, u: 0.7 }, m.accent);
    hullRow(ctx, F, { z0: -29, z1: 20, pitch: 0.53, a: 0.276, w: 0.28, h: 0.4, mat: m.window });
    hullRow(ctx, F, { z0: -31, z1: 22, pitch: 1.0, a: 0.02, w: 1.02, h: 0.35, mat: m.accent });
    for (const a of [Math.PI / 2 - 0.3, Math.PI / 2 + 0.3]) pane(ctx, F, -33.2, a, 1.1, 0.7, m.glass);
    for (const a of [0.6, Math.PI - 0.6]) pane(ctx, F, -32.2, a, 1.0, 0.6, m.glass);
    addLights(ctx, { wingTipL: V(-32.05, -0.4, 10.3), wingTipR: V(32.05, -0.4, 10.3), tail: V(0, 2.3, 35.1), beaconTop: V(0, 3.3, -5), beaconBottom: V(0, -3.3, 5) });
  },
};
