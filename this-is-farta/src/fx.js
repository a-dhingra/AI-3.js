// Gas, dust, confetti, shockwaves and drifting ash.
import * as THREE from 'three';

// ── Puffs: instanced billboards with a cartoon-cloud shader ─────────────────
const MAX = 1400;
export class Puffs {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const attr = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aPos = attr(3); this.aDat = attr(4); this.aCol = attr(3);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iDat', this.aDat); g.setAttribute('iCol', this.aCol);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec3 iPos; attribute vec4 iDat; attribute vec3 iCol;
        varying vec2 vP; varying vec4 vD; varying vec3 vC;
        void main() {
          vP = position.xy * 2.0; vD = iDat; vC = iCol;
          float c = cos(iDat.z), s = sin(iDat.z);
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          mv.xy += mat2(c, s, -s, c) * position.xy * iDat.x;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vP; varying vec4 vD; varying vec3 vC;
        void main() {
          float a = atan(vP.y, vP.x), r = length(vP), s = vD.w * 40.0;
          float edge = 0.78 + 0.1 * sin(a * 5.0 + s) + 0.06 * sin(a * 9.0 - s * 1.7);   // lumpy cloud outline
          float body = 1.0 - smoothstep(edge - 0.3, edge, r);
          if (body < 0.01) discard;
          float cr = cos(-vD.z), sr = sin(-vD.z);
          float up = dot(vP, vec2(sr, cr));
          float light = smoothstep(-0.5, 0.45, up + 0.15 * sin(vP.x * 6.0 + s));
          vec3 col = vC * mix(0.5, 1.12, light) + vec3(0.16) * smoothstep(0.45, 0.8, up) ;
          gl_FragColor = vec4(col, body * vD.y);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.list = []; this.c = new THREE.Color();
  }
  add(p, v, { color = '#cfcfcf', size = 0.4, grow = 2.5, life = 1.6, alpha = 0.6, drag = 2.2, rise = 0.25 } = {}) {
    if (this.list.length >= MAX) this.list.shift();
    this.c.set(color);
    const k = 0.85 + Math.random() * 0.3;
    this.list.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, r: this.c.r * k, g: this.c.g * k, b: this.c.b * k, size, grow, life, t: 0, alpha, drag, rise, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 1.2, seed: Math.random() });
  }
  burst(p, n, speed, opt = {}) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.8)); if (opt.flat) v.y = Math.abs(v.y) * 0.25; this.add(p, v, opt); }
  }
  update(dt) {
    const L = this.list, P = this.aPos.array, D = this.aDat.array, C = this.aCol.array;
    let n = 0;
    for (const p of L) {
      p.t += dt; if (p.t >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.rise * dt; p.vz *= k;
      p.x += p.vx * dt; p.y = Math.max(0.1, p.y + p.vy * dt); p.z += p.vz * dt; p.rot += p.vr * dt;
      const u = p.t / p.life, i3 = n * 3, i4 = n * 4;
      P[i3] = p.x; P[i3 + 1] = p.y; P[i3 + 2] = p.z;
      D[i4] = p.size * (1 + (p.grow - 1) * (1 - (1 - u) ** 2.5)); D[i4 + 1] = p.alpha * Math.min(1, u * 12) * (1 - u ** 2.2); D[i4 + 2] = p.rot; D[i4 + 3] = p.seed;
      C[i3] = p.r; C[i3 + 1] = p.g; C[i3 + 2] = p.b;
      L[n++] = p;
    }
    L.length = n;
    this.mesh.geometry.instanceCount = n;
    this.aPos.needsUpdate = this.aDat.needsUpdate = this.aCol.needsUpdate = true;
  }
}

// ── Solid bits: confetti and debris ─────────────────────────────────────────
export class Bits {
  constructor(scene, max = 260) {
    this.max = max; this.list = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.8 }), max);
    this.mesh.frustumCulled = false; this.mesh.count = 0; scene.add(this.mesh);
    this.mesh.setColorAt(0, new THREE.Color());                       // allocate instanceColor up front
    this.o = new THREE.Object3D(); this.c = new THREE.Color();
  }
  burst(p, n, speed, colors, size = 0.08) {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.4 + Math.random())); v.y = Math.abs(v.y) + speed * 0.4;
      this.list.push({ p: p.clone(), v, r: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0), t: 2 + Math.random(), s: size * (0.6 + Math.random()), c: colors[i % colors.length] });
    }
  }
  update(dt) {
    let n = 0;
    for (const b of this.list) {
      b.t -= dt; if (b.t <= 0) continue;
      b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.06) { b.p.y = 0.06; b.v.y *= -0.35; b.v.x *= 0.7; b.v.z *= 0.7; }
      b.r.x += b.v.length() * dt * 2; b.r.y += b.v.x * dt;
      this.o.position.copy(b.p); this.o.rotation.set(b.r.x, b.r.y, 0); this.o.scale.setScalar(b.s * Math.min(1, b.t * 2)); this.o.updateMatrix();
      this.mesh.setMatrixAt(n, this.o.matrix); this.mesh.setColorAt(n, this.c.set(b.c));
      this.list[n++] = b;
    }
    this.list.length = n; this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

// ── Expanding ground rings ──────────────────────────────────────────────────
export class Rings {
  constructor(scene) { this.scene = scene; this.list = []; this.geo = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2); }
  add(p, color, radius, life = 0.7) {
    const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(p); m.position.y += 0.2; this.scene.add(m); this.list.push({ m, t: 0, life, radius });
  }
  update(dt) {
    this.list = this.list.filter((r) => {
      r.t += dt / r.life; const u = Math.min(1, r.t);
      r.m.scale.setScalar(0.1 + r.radius * (1 - (1 - u) ** 3)); r.m.material.opacity = (1 - u) * 0.9;
      if (u >= 1) { this.scene.remove(r.m); r.m.material.dispose(); return false; }
      return true;
    });
  }
}

// ── Ash: points wrapped in a box that follows the camera ────────────────────
export function makeAsh(scene) {
  const N = 700, pos = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) pos[i] = Math.random() * 40;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const u = { t: { value: 0 }, cam: { value: new THREE.Vector3() } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `uniform float t; uniform vec3 cam; varying float a;
      void main(){ vec3 p = position + vec3(t*0.5 + sin(t*0.7+position.y)*0.6, -t*0.6, t*0.25);
        p = mod(p - cam, 40.0) - 20.0 + cam; vec4 mv = viewMatrix*vec4(p,1.0); a = 1.0 - smoothstep(12.0,20.0,-mv.z);
        gl_PointSize = clamp(34.0/-mv.z, 1.0, 7.0); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.8),a*.6*(1.-smoothstep(.2,.5,r))); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts);
  return (dt, cam) => { u.t.value += dt; u.cam.value.copy(cam); };
}
