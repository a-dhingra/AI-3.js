// ─────────────────────────────────────────────────────────────────────────────
// Visual effects, each drawn in a single instanced draw call:
//   Effects  skid marks (ring buffer) and pooled tyre-smoke / dust puffs
//   Glow     soft halos around brake lights and the start lights. They give the
//            look of bloom without the cost of full-screen post-processing.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const SKIDS = 6000;
const PUFFS = 90;

export class Effects {
  constructor(parent) {
    const geo = new THREE.PlaneGeometry(0.34, 0.8);
    geo.rotateX(-Math.PI / 2);
    this.skids = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
      color: 0x111111, transparent: true, opacity: 0.45, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), SKIDS);
    this.skids.frustumCulled = false;
    this.skids.count = 0; // grows as marks are laid
    this.skidIdx = 0;
    parent.add(this.skids);

    const puffGeo = new THREE.SphereGeometry(0.5, 8, 6);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1);
    puffGeo.setAttribute('puffAlpha', this.alpha);
    const puffMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    puffMat.onBeforeCompile = (s) => { // per-puff opacity, which instancing lacks
      s.vertexShader = `attribute float puffAlpha;\nvarying float vPuff;\n${s.vertexShader}`
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPuff = puffAlpha;');
      s.fragmentShader = `varying float vPuff;\n${s.fragmentShader}`
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vPuff;');
    };
    this.puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, PUFFS);
    this.puffMesh.frustumCulled = false;
    this.puffMesh.visible = false;
    parent.add(this.puffMesh);
    this.puffs = Array.from({ length: PUFFS }, () => ({ life: 0, size: 1, p: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.puffIdx = 0;

    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();
    for (let i = 0; i < PUFFS; i++) this.puffMesh.setColorAt(i, this._c);
  }

  skid(p, heading) {
    this._m.makeRotationY(heading).setPosition(p.x, 0.04, p.z);
    const { skids } = this;
    skids.setMatrixAt(this.skidIdx, this._m);
    skids.instanceMatrix.addUpdateRange(this.skidIdx * 16, 16); // upload only the new mark
    skids.instanceMatrix.needsUpdate = true;
    this.skidIdx = (this.skidIdx + 1) % SKIDS;
    skids.count = Math.min(SKIDS, Math.max(skids.count, this.skidIdx || SKIDS));
  }

  puff(p, color = 0xdddddd, size = 1, rise = 1.2) {
    const i = this.puffIdx, d = this.puffs[i];
    this.puffIdx = (i + 1) % PUFFS;
    d.p.set(p.x, 0.4, p.z);
    d.v.set((Math.random() - 0.5) * 2, rise * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 2);
    d.life = 1;
    d.size = size;
    this.puffMesh.setColorAt(i, this._c.set(color));
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    let any = false;
    this.puffs.forEach((d, i) => {
      if (d.life > 0) {
        any = true;
        d.life -= dt * 1.1;
        d.p.addScaledVector(d.v, dt);
      }
      const s = d.life > 0 ? d.size * (0.6 + (1 - d.life) * 2.6) : 0;
      this.puffMesh.setMatrixAt(i, this._m.makeScale(s, s, s).setPosition(d.p));
      this.alpha.array[i] = Math.max(0, d.life) * 0.35;
    });
    this.puffMesh.visible = any;
    if (any) this.puffMesh.instanceMatrix.needsUpdate = this.alpha.needsUpdate = true;
  }
}

export class Glow {
  constructor(parent, max) {
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2);
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    this.spot = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // xyz + radius
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    geo.setAttribute('spot', this.spot);
    geo.setAttribute('tint', this.tint);
    geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 spot; attribute vec3 tint; varying vec2 vP; varying vec3 vTint;
        void main() {
          vP = position.xy; vTint = tint;
          vec4 mv = viewMatrix * vec4(spot.xyz, 1.0);
          mv.xyz *= 1.0 - min(0.5, spot.w * 0.6 / length(mv.xyz)); // towards the camera, clear of the bodywork
          mv.xy += position.xy * spot.w;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec2 vP; varying vec3 vTint;
        void main() {
          float f = max(0.0, 1.0 - length(vP));
          gl_FragColor = vec4(vTint * (f * f * 0.75 + pow(f, 7.0) * 0.8), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.max = max;
    parent.add(this.mesh);
  }

  begin() { this.n = 0; }
  add(p, radius, r, g, b) {
    if (this.n >= this.max) return;
    this.spot.setXYZW(this.n, p.x, p.y, p.z, radius);
    this.tint.setXYZ(this.n++, r, g, b);
  }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    this.spot.needsUpdate = this.tint.needsUpdate = true;
  }
}
