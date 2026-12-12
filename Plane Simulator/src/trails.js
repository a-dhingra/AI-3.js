// ─────────────────────────────────────────────────────────────────────────────
// Vapour trails (v2): camera-facing ribbons that stream from the wing tips
// when the wing is working hard (high G or high angle of attack), the white
// threads you see on fighters in a hard turn or airliners flaring on a humid day.
//
// Each trail keeps a short list of points sampled at a fixed rate (not per
// metre, so a fighter at 300 m/s doesn't flood it). Every frame the ribbon is
// rebuilt: each point is pushed sideways, perpendicular to both the trail and
// the view direction, so the ribbon always faces the camera. Opacity fades
// with age and with the emitter's intensity, and the width grows as the
// vortex diffuses.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const MAX = 90;
const RATE = 1 / 30; // seconds between samples
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _side = new THREE.Vector3(), _toCam = new THREE.Vector3();

class Trail {
  constructor(parent) {
    this.pts = []; // { p: Vector3, a: intensity, age }
    this.timer = 0;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 2 * 3);
    this.alpha = new Float32Array(MAX * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < MAX - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, trailMaterial);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  /** p: world position of the emitter; a: 0..1 intensity this frame. */
  update(dt, p, a, life, w0, w1, camPos) {
    for (const q of this.pts) q.age += dt;
    while (this.pts.length && this.pts[0].age > life) this.pts.shift();
    this.timer -= dt;
    const head = this.pts.at(-1);
    if (this.timer <= 0 && (a > 0.01 || (head && head.a > 0.01))) {
      this.timer = RATE;
      if (this.pts.length >= MAX) this.pts.shift();
      this.pts.push({ p: p.clone(), a, age: 0 });
    } else if (head && head.age < RATE * 1.5) {
      head.p.copy(p); head.a = a; // the newest point rides on the wing tip
    }

    const n = this.pts.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const q = this.pts[i];
      _a.copy(this.pts[Math.max(0, i - 1)].p);
      _b.copy(this.pts[Math.min(n - 1, i + 1)].p);
      _toCam.subVectors(camPos, q.p);
      _side.subVectors(_b, _a).cross(_toCam).normalize();
      const k = q.age / life;
      const w = w0 + (w1 - w0) * k;
      const j = i * 6;
      this.pos[j] = q.p.x + _side.x * w; this.pos[j + 1] = q.p.y + _side.y * w; this.pos[j + 2] = q.p.z + _side.z * w;
      this.pos[j + 3] = q.p.x - _side.x * w; this.pos[j + 4] = q.p.y - _side.y * w; this.pos[j + 5] = q.p.z - _side.z * w;
      // fade in over the first few samples so the ribbon doesn't start with a hard edge
      const al = q.a * (1 - k) * (1 - k) * Math.min(1, (n - 1 - i) / 3 + 0.25);
      this.alpha[i * 2] = this.alpha[i * 2 + 1] = al;
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.alpha.needsUpdate = true;
    g.setDrawRange(0, (n - 1) * 6);
  }

  clear() { this.pts.length = 0; this.mesh.visible = false; }
}

const trailMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute float alpha; varying float vA;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      // fade out close to the camera, where a chase view would otherwise see a huge wedge
      vA = alpha * smoothstep(6.0, 40.0, -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying float vA;
    void main() { gl_FragColor = vec4(vec3(0.97, 0.98, 1.0), vA * 0.55); }`,
});

/** Two wing-tip trails for one aircraft. */
export class WingTrails {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.trails = [new Trail(this.group), new Trail(this.group)];
    this.tip = new THREE.Vector3();
  }

  /**
   * tips: [Vector3, Vector3] in aircraft-local coordinates; root: aircraft Object3D.
   * intensity: 0..1 how hard the wing is working; span: wingspan in metres.
   */
  update(dt, tips, root, intensity, span, camPos) {
    const w0 = Math.max(0.08, span * 0.006), w1 = Math.max(0.6, span * 0.05);
    this.trails.forEach((t, i) => {
      this.tip.copy(tips[i]).applyMatrix4(root.matrixWorld);
      t.update(dt, this.tip, intensity, 2.2, w0, w1, camPos);
    });
  }

  clear() { for (const t of this.trails) t.clear(); }
}
