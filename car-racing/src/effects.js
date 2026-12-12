// ─────────────────────────────────────────────────────────────────────────────
// Visual effects: persistent skid marks (one InstancedMesh used as a ring
// buffer), pooled tyre-smoke / dust puffs, and (v2) collision sparks: one
// additive Points cloud whose particles fly ballistically and fade out.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const SKIDS = 6000;
const PUFFS = 90;
const SPARKS = 400;

export class Effects {
  constructor(parent) {
    this.parent = parent;

    const geo = new THREE.PlaneGeometry(0.34, 0.8);
    geo.rotateX(-Math.PI / 2);
    this.skids = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
      color: 0x111111, transparent: true, opacity: 0.45, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), SKIDS);
    this.skids.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < SKIDS; i++) this.skids.setMatrixAt(i, zero);
    this.skidIdx = 0;
    parent.add(this.skids);

    const puffGeo = new THREE.SphereGeometry(0.5, 8, 6);
    this.puffs = Array.from({ length: PUFFS }, () => {
      const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      parent.add(m);
      return { m, life: 0, v: new THREE.Vector3() };
    });
    this.puffIdx = 0;

    // Sparks
    const sg = new THREE.BufferGeometry();
    this.sparkPos = new Float32Array(SPARKS * 3);
    this.sparkCol = new Float32Array(SPARKS * 3);
    this.sparkVel = new Float32Array(SPARKS * 3);
    this.sparkLife = new Float32Array(SPARKS);
    this.sparkPos.fill(-9999);
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 0.22, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    this.sparks.frustumCulled = false;
    this.sparkIdx = 0;
    this.sparksLive = 0;
    parent.add(this.sparks);

    this._m = new THREE.Matrix4();
  }

  /** A burst of `n` sparks at p, thrown mostly along (dx, dz). */
  spark(p, n, dx = 0, dz = 0) {
    for (let k = 0; k < n; k++) {
      const i = this.sparkIdx, j = i * 3;
      this.sparkIdx = (i + 1) % SPARKS;
      this.sparkPos[j] = p.x; this.sparkPos[j + 1] = 0.5 + Math.random() * 0.4; this.sparkPos[j + 2] = p.z;
      const sp = 4 + Math.random() * 9;
      this.sparkVel[j] = dx * sp + (Math.random() - 0.5) * 7;
      this.sparkVel[j + 1] = 2 + Math.random() * 5;
      this.sparkVel[j + 2] = dz * sp + (Math.random() - 0.5) * 7;
      this.sparkLife[i] = 0.4 + Math.random() * 0.5;
    }
    this.sparksLive = 1.2;
  }

  skid(p, heading) {
    this._m.makeRotationY(heading).setPosition(p.x, 0.04, p.z);
    this.skids.setMatrixAt(this.skidIdx, this._m);
    this.skidIdx = (this.skidIdx + 1) % SKIDS;
    this.skids.instanceMatrix.needsUpdate = true;
  }

  puff(p, color = 0xdddddd, size = 1, rise = 1.2) {
    const d = this.puffs[this.puffIdx];
    this.puffIdx = (this.puffIdx + 1) % PUFFS;
    d.m.position.set(p.x, 0.4, p.z);
    d.m.material.color.set(color);
    d.v.set((Math.random() - 0.5) * 2, rise * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 2);
    d.life = 1;
    d.size = size;
    d.m.visible = true;
  }

  update(dt) {
    if (this.sparksLive > 0) {
      this.sparksLive -= dt;
      const P = this.sparkPos, V = this.sparkVel, C = this.sparkCol, L = this.sparkLife;
      for (let i = 0; i < SPARKS; i++) {
        const j = i * 3;
        if (L[i] <= 0) { P[j + 1] = -9999; continue; }
        L[i] -= dt;
        V[j + 1] -= 22 * dt;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (P[j + 1] < 0.03) { P[j + 1] = 0.03; V[j + 1] *= -0.35; V[j] *= 0.6; V[j + 2] *= 0.6; }
        const h = Math.min(1, L[i] * 2.2); // white-hot → orange → gone
        C[j] = 3 * h; C[j + 1] = 1.6 * h * h + 0.2 * h; C[j + 2] = 0.6 * h * h * h;
      }
      this.sparks.geometry.attributes.position.needsUpdate = true;
      this.sparks.geometry.attributes.color.needsUpdate = true;
    }
    for (const d of this.puffs) {
      if (d.life <= 0) continue;
      d.life -= dt * 1.1;
      d.m.position.addScaledVector(d.v, dt);
      d.m.scale.setScalar(d.size * (0.6 + (1 - d.life) * 2.6));
      d.m.material.opacity = Math.max(0, d.life) * 0.35;
      if (d.life <= 0) d.m.visible = false;
    }
  }
}
