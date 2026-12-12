// ─────────────────────────────────────────────────────────────────────────────
// Visual effects: persistent skid marks (one InstancedMesh used as a ring
// buffer) and pooled tyre-smoke / dust puffs.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const SKIDS = 6000;
const PUFFS = 90;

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

    this._m = new THREE.Matrix4();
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
