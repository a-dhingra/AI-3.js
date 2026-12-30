// ─────────────────────────────────────────────────────────────────────────────
// Visual effects, each drawn in a single draw call:
//   Effects  skid marks (ring buffer), pooled tyre-smoke / dust puffs, and
//            collision sparks that fly ballistically and fade out
//   Glow     soft halos around brake lights and the start lights, which are too
//            dim for the bloom pass to pick up on their own
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const SKIDS = 6000;
const PUFFS = 90;
const SPARKS = 400;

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
    this._c = new THREE.Color();
    for (let i = 0; i < PUFFS; i++) this.puffMesh.setColorAt(i, this._c);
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
          vec3 c = vTint * (f * f * 0.75 + pow(f, 7.0) * 0.8);
          gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0); // the composer's target is linear HDR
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
