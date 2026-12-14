// ─────────────────────────────────────────────────────────────────────────────
// Sculpt: builds one continuous, bendable body out of simple parts.
//
//   joint(name, parent, x, y, z)   add a joint. Rest pose has no rotations, so
//                                  positions are easy to reason about.
//   loft(rings, opts)              a skin pulled over horizontal rings (limbs, torsos)
//   ball / block / add             solid bits that ride on one joint
//   chain(a, b, y, blend)          weights: above y follow joint a, below follow b,
//                                  with a soft blend between. This is what makes an
//                                  elbow bend like an elbow instead of a hinge.
//   make()                         → { root, J, mat } ready to pose
//
// Every vertex also carries `fx`: x = how much gas tints it, y = outline width.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ramp = new THREE.DataTexture(new Uint8Array([88, 88, 88, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 4, 1); ramp.needsUpdate = true;

// Dark shell drawn behind everything: the same mesh, pushed out along its normals, inside out.
const outline = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.012, 0.012), side: THREE.BackSide });
outline.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec2 fx;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * fx.y;'); };
outline.customProgramCacheKey = () => 'farta-outline';

function skinMaterial() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }), u = { uT: { value: new THREE.Color() }, uK: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec2 fx; varying float vT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = fx.x;');
    s.fragmentShader = 'uniform vec3 uT; uniform float uK; varying float vT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, uT * (0.22 + 1.25 * diffuseColor.r), uK * vT);');
  };
  m.customProgramCacheKey = () => 'farta-skin'; m.userData.u = u;
  return m;
}

const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = new THREE.Vector3(), N = new THREE.Vector3();

export class Sculpt {
  constructor() { this.joints = []; this.id = {}; this.P = {}; this.pos = []; this.nor = []; this.col = []; this.fx = []; this.si = []; this.sw = []; this.idx = []; }
  joint(name, parent, x, y, z) {
    const p = parent ? this.P[parent] : new THREE.Vector3(); this.id[name] = this.joints.length;
    this.joints.push({ name, parent, x, y, z }); this.P[name] = p.clone().add(V.set(x, y, z)); return this.P[name];
  }
  chain(a, b, y, blend = 0.05) { return (p) => { const t = ss(y + blend, y - blend, p.y); return [[a, 1 - t], [b, t]]; }; }

  // weight: joint name or fn(p) → [[joint, w]...]; shade: grey 0..1 or fn(p, n)
  add(geo, weight, shade, { tint = 1, line = 0.009 } = {}) {
    const p = geo.attributes.position, n = geo.attributes.normal, base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i);
      this.pos.push(V.x, V.y, V.z); this.nor.push(N.x, N.y, N.z);
      const c = typeof shade === 'function' ? shade(V, N) : shade; this.col.push(c, c, c); this.fx.push(tint, line);
      const w = typeof weight === 'string' ? [[weight, 1]] : weight(V), s = w.reduce((a, q) => a + q[1], 0) || 1;
      for (let k = 0; k < 4; k++) { this.si.push(w[k] ? this.id[w[k][0]] : 0); this.sw.push(w[k] ? w[k][1] / s : 0); }
    }
    for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    return this;
  }
  // rings: [y, rx, rz, x?, z?] from top to bottom
  loft(rings, weight, shade, { segs = 18, rows = 22, ragged = 0, folds = 0, foldAt = [], square = 1, seed = 1, rot = null, at = null, ...o } = {}) {
    const P = [], I = [], at4 = (i, k) => rings[Math.max(0, Math.min(rings.length - 1, i))][k] || 0;
    const cr = (u, k) => { const f = u * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(f)), t = f - i, a = at4(i - 1, k), b = at4(i, k), c = at4(i + 1, k), d = at4(i + 2, k); return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
    for (let r = 0; r <= rows; r++) {
      const u = r / rows, y = cr(u, 0); let k = 1;
      for (const f of foldAt) k += folds * Math.sin((y - f) * 150) * Math.exp(-(((y - f) / 0.06) ** 2));
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * 6.28319, c = Math.cos(a), n = Math.sin(a), q = (v) => Math.sign(v) * Math.abs(v) ** square;
        const jag = r === rows && ragged ? (Math.sin(s * 12.9898 * seed + seed) * 0.5 + (s % 2 ? 0.5 : -0.5)) * ragged : 0;
        P.push(cr(u, 3) + q(c) * Math.max(0.0005, cr(u, 1)) * k, y + jag, cr(u, 4) + q(n) * Math.max(0.0005, cr(u, 2)) * k);
      }
    }
    for (let r = 0; r < rows; r++) for (let s = 0; s < segs; s++) { const a = r * segs + s, b = r * segs + ((s + 1) % segs), c = a + segs, d = b + segs; I.push(a, b, c, b, d, c); }
    const top = P.length / 3; P.push(cr(0, 3), cr(0, 0), cr(0, 4), cr(1, 3), cr(1, 0) + ragged * 0.6, cr(1, 4));
    for (let s = 0; s < segs; s++) { const t = (s + 1) % segs; I.push(top, t, s, top + 1, rows * segs + s, rows * segs + t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); if (at) g.translate(at.x, at.y, at.z);
    g.computeVertexNormals(); return this.add(g, weight, shade, o);
  }
  // sphere that can be reshaped: form(d) edits the unit direction in place
  ball(x, y, z, sx, sy, sz, weight, shade, { form = null, rot = null, w = 16, h = 12, ...o } = {}) {
    let g = new THREE.SphereGeometry(1, w, h); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
    const p = g.attributes.position; if (form) for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); form(V); p.setXYZ(i, V.x, V.y, V.z); }
    g.scale(sx, sy, sz); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(x, y, z); g.computeVertexNormals();
    return this.add(g, weight, shade, o);
  }
  // box with soft corners (sharp ones would split the outline)
  block(x, y, z, sx, sy, sz, weight, shade, o = {}) {
    const q = (v) => Math.sign(v) * Math.abs(v) ** 0.3;
    return this.ball(x, y, z, sx / 2, sy / 2, sz / 2, weight, shade, { w: 12, h: 8, ...o, form: (d) => d.set(q(d.x), q(d.y), q(d.z)) });
  }

  bake() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('fx', this.fx, 2); f('skinWeight', this.sw, 4);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx); this.geo = g;
    this.pos = this.nor = this.col = this.fx = this.si = this.sw = this.idx = null; return this;
  }
  // geometry is shared; each call returns an independent skeleton
  make(radius = 2.6) {
    if (!this.geo) this.bake();
    const root = new THREE.Group(), J = {}, list = [], mat = skinMaterial();
    for (const j of this.joints) { const b = new THREE.Bone(); b.position.set(j.x, j.y, j.z); (j.parent ? J[j.parent] : root).add(b); J[j.name] = b; list.push(b); }
    root.updateMatrixWorld(true); const sk = new THREE.Skeleton(list), I = new THREE.Matrix4();
    for (const m of [mat, outline]) { const s = new THREE.SkinnedMesh(this.geo, m); s.bind(sk, I); s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), radius); s.castShadow = m === mat; root.add(s); }
    return { root, J, mat, skeleton: sk };
  }
}

// ── A proper hand ────────────────────────────────────────────────────────────
// Hangs down -y from joint `wrist`. palm: which way the palm faces on z (+1/-1),
// thumb: which way the thumb points on x. With `joints`, every knuckle can bend;
// without, the fingers are baked into a claw (cheaper, for zombies).
export const FINGERS = [[0.066, 0.0118], [0.077, 0.0124], [0.071, 0.0118], [0.054, 0.0102]];
export function sculptHand(S, wrist, { palm = 1, thumb = 1, size = 1, joints = false, skin = 0.5, glove = null, trim = 0.5, nails = 0.75, line = 0.004, claw = 0.6 }) {
  const o = S.P[wrist], k = size, id = wrist, segs = joints ? 14 : 8;
  const pal = [[0.03, 0.026, 0.02], [0, 0.029, 0.021], [-0.03, 0.04, 0.023], [-0.065, 0.047, 0.021], [-0.09, 0.046, 0.017], [-0.103, 0.034, 0.01]];
  const scale = (R, g) => R.map((r) => [r[0] * k, r[1] * k + g, r[2] * k + g, (r[3] || 0) * k, (r[4] || 0) * k]);
  S.loft(scale(pal, 0), id, skin, { segs: segs + 4, rows: 12, at: o, line });
  S.ball(o.x + thumb * 0.026 * k, o.y - 0.038 * k, o.z + palm * 0.012 * k, 0.02 * k, 0.034 * k, 0.018 * k, id, glove ?? skin, { line });          // thumb muscle
  if (glove != null) { S.loft(scale(pal, 0.0032 * k), id, glove, { segs: segs + 4, rows: 12, at: o, line }); S.loft(scale([[0.036, 0.03, 0.024], [0.03, 0.034, 0.028], [0.012, 0.034, 0.028], [0.006, 0.03, 0.024]], 0.002 * k), id, trim, { segs: segs + 4, rows: 5, at: o, line }); }
  for (let i = 0; i < 4; i++) {
    const [len, r] = FINGERS[i], x = thumb * (1.5 - i) * 0.0235, y0 = -0.09 - [0.002, 0.008, 0.005, -0.005][i], j = `${wrist}f${i}`;
    if (joints) { S.joint(j + 'a', wrist, x * k, y0 * k, 0); S.joint(j + 'b', j + 'a', 0, -len * 0.45 * k, 0); S.joint(j + 'c', j + 'b', 0, -len * 0.3 * k, 0); }
    const bend = (t) => (joints ? 0 : palm * claw * len * t * t), ring = (t, f) => [y0 - len * t * (joints ? 1 : 1 - 0.25 * t * claw), r * f, r * f * 0.95, x, bend(Math.max(0, t))];
    const full = [ring(-0.2, 0.8), ring(0, 1.12), ring(0.2, 0.96), ring(0.42, 1.1), ring(0.6, 0.9), ring(0.75, 1), ring(0.92, 0.86), ring(1.02, 0.5), ring(1.05, 0.05)];
    const A = S.P[j + 'a'], yb = joints ? S.P[j + 'b'].y : 0, yc = joints ? S.P[j + 'c'].y : 0, B = 0.006 * k;
    const w = joints ? (p) => { const a = ss(A.y + B * 1.6, A.y - B, p.y), b = ss(yb + B, yb - B, p.y), c = ss(yc + B, yc - B, p.y); return [[wrist, 1 - a], [j + 'a', a * (1 - b)], [j + 'b', b * (1 - c)], [j + 'c', c]]; } : id;
    S.loft(scale(full, 0), w, skin, { segs, rows: joints ? 22 : 9, at: o, line: line * 0.8 });
    if (glove != null) { S.loft(scale([ring(-0.2, 0.9), ring(0, 1.15), ring(0.2, 1.02), ring(0.36, 1.1)], 0.0022 * k), w, glove, { segs, rows: joints ? 14 : 4, at: o, line: line * 0.8 }); S.loft(scale([ring(0.32, 1.1), ring(0.34, 1.22), ring(0.39, 1.22), ring(0.41, 1.1)], 0.0024 * k), w, trim, { segs, rows: 4, at: o, line: line * 0.6 }); }
    S.ball(o.x + x * k, o.y + (y0 - len * 0.9) * k, o.z + (bend(0.9) - palm * r * 0.74) * k, r * 0.62 * k, r * 0.85 * k, r * 0.3 * k, joints ? j + 'c' : id, nails, { w: 8, h: 6, line: line * 0.4, tint: 0.5 });
    if (glove != null) S.ball(o.x + x * k, o.y + (y0 + 0.004) * k, o.z - palm * 0.0135 * k, 0.0085 * k, 0.008 * k, 0.006 * k, id, trim, { w: 8, h: 6, line: line * 0.6 });      // knuckle studs
  }
  // thumb: splayed out to the side, two knuckles
  const tz = thumb * 0.62, dir = new THREE.Vector3(Math.sin(tz), -Math.cos(tz), palm * 0.12), b0 = new THREE.Vector3(thumb * 0.03, -0.028, palm * 0.006), ta = wrist + 'ta', tb = wrist + 'tb', L = 0.072;
  if (joints) { S.joint(ta, wrist, b0.x * k, b0.y * k, b0.z * k); S.joint(tb, ta, dir.x * L * 0.52 * k, dir.y * L * 0.52 * k, dir.z * L * 0.52 * k); }
  const tw = joints ? (p) => { const d = (p.x - o.x - b0.x * k) * dir.x + (p.y - o.y - b0.y * k) * dir.y, a = ss(-0.012 * k, 0.012 * k, d), b = ss(L * 0.52 * k - 0.007 * k, L * 0.52 * k + 0.007 * k, d); return [[wrist, 1 - a], [ta, a * (1 - b)], [tb, b]]; } : id;
  const T = (g) => scale([[0.015, 0.012, 0.012], [0, 0.0165, 0.0155], [-L * 0.3, 0.0145, 0.014], [-L * 0.52, 0.0152, 0.0145], [-L * 0.8, 0.0145, 0.0125], [-L * 0.98, 0.009, 0.008], [-L * 1.02, 0.001, 0.001]], g), org = o.clone().addScaledVector(b0, k), rot = [-palm * 0.12, 0, tz];
  S.loft(T(0), tw, skin, { segs, rows: joints ? 18 : 8, at: org, rot, line: line * 0.8 });
  if (glove != null) S.loft(scale([[0.015, 0.014, 0.013], [0, 0.0175, 0.0165], [-L * 0.3, 0.0155, 0.015], [-L * 0.44, 0.0165, 0.0155]], 0.002 * k), tw, glove, { segs, rows: 8, at: org, rot, line: line * 0.8 });
  const n = org.clone().addScaledVector(dir, L * 0.84 * k); S.ball(n.x, n.y, n.z - palm * 0.0105 * k, 0.0085 * k, 0.0105 * k, 0.004 * k, joints ? tb : id, nails, { w: 8, h: 6, line: line * 0.4, tint: 0.5, rot: [0, 0, tz] });
}
