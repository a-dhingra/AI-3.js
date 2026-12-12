// Particles (bursts), ambient motes/pollen/rain around the camera, beacons, sniff pulse.
import * as THREE from 'three';

const PVERT = `
  attribute float size; attribute float alpha; attribute vec3 pcol;
  varying float vA; varying vec3 vC;
  void main(){
    vA = alpha; vC = pcol;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (420.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const PFRAG = `
  varying float vA; varying vec3 vC;
  void main(){
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.0, r);
    gl_FragColor = vec4(vC, vA * a);
  }`;

export class Particles {
  constructor(scene, N = 500) {
    this.N = N;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3);
    this.col = new Float32Array(N * 3);
    this.size = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.vel = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.max = new Float32Array(N);
    this.grav = new Float32Array(N);
    this.s0 = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.i = 0;
  }

  burst(p, n, { color = '#fff', speed = 3, life = 0.8, size = 0.25, gravity = -4, up = null, spread = 1 } = {}) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.N;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      let vx = (Math.random() * 2 - 1) * spread, vy = (Math.random() * 2 - 1) * spread, vz = (Math.random() * 2 - 1) * spread;
      if (up) { vx += up.x; vy += up.y; vz += up.z; }
      const l = Math.hypot(vx, vy, vz) || 1, s = speed * (0.4 + Math.random() * 0.8);
      this.vel[i * 3] = (vx / l) * s; this.vel[i * 3 + 1] = (vy / l) * s; this.vel[i * 3 + 2] = (vz / l) * s;
      this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
      this.max[i] = this.life[i] = life * (0.6 + Math.random() * 0.6);
      this.s0[i] = size * (0.6 + Math.random() * 0.8);
      this.grav[i] = gravity;
    }
  }

  update(dt) {
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const t = Math.max(0, this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      const drag = Math.exp(-dt * 2);
      this.vel[i * 3] *= drag; this.vel[i * 3 + 1] *= drag; this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = t;
      this.size[i] = this.s0[i] * (0.5 + t * 0.5);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.alpha.needsUpdate = a.size.needsUpdate = a.pcol.needsUpdate = true;
  }
}

// Floating motes (house dust in sunbeams, tree pollen) that wrap around the camera.
export class Motes {
  constructor(scene, { count = 400, box = 40, color = '#fff6d0', size = 0.12, drift = 0.3, fall = 0, opacity = 0.7 } = {}) {
    this.box = box; this.drift = drift; this.fall = fall;
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(count * 3);
    this.seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.p[i * 3] = (Math.random() - 0.5) * box; this.p[i * 3 + 1] = (Math.random() - 0.5) * box; this.p[i * 3 + 2] = (Math.random() - 0.5) * box;
      this.seed[i] = Math.random() * 100;
    }
    const sizes = new Float32Array(count).map(() => size * (0.5 + Math.random()));
    const alphas = new Float32Array(count).fill(opacity);
    const c = new THREE.Color(color), cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b; }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
    g.setAttribute('pcol', new THREE.BufferAttribute(cols, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.center = new THREE.Vector3();
  }
  update(dt, t, camPos) {
    const B = this.box, h = B / 2, p = this.p;
    for (let i = 0; i < this.seed.length; i++) {
      const s = this.seed[i];
      p[i * 3] += Math.sin(t * 0.3 + s) * this.drift * dt;
      p[i * 3 + 1] += (Math.cos(t * 0.21 + s * 1.3) * this.drift - this.fall) * dt;
      p[i * 3 + 2] += Math.sin(t * 0.17 + s * 0.7) * this.drift * dt;
      // wrap into box around camera
      for (let k = 0; k < 3; k++) {
        const c = camPos.getComponent(k);
        let v = p[i * 3 + k] - c;
        if (v > h) v -= B; else if (v < -h) v += B;
        p[i * 3 + k] = c + v;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

// Rain streaks around the camera.
export class Rain {
  constructor(scene, count = 900, box = 60) {
    this.box = box; this.count = count;
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(count * 6);
    this.base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.base[i * 3] = (Math.random() - 0.5) * box; this.base[i * 3 + 1] = Math.random() * box; this.base[i * 3 + 2] = (Math.random() - 0.5) * box;
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.35, depthWrite: false }));
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }
  update(dt, camPos) {
    const B = this.box;
    for (let i = 0; i < this.count; i++) {
      let y = this.base[i * 3 + 1] - 70 * dt;
      if (y < 0) y += B;
      this.base[i * 3 + 1] = y;
      const x = camPos.x + this.base[i * 3], z = camPos.z + this.base[i * 3 + 2];
      let wy = camPos.y - B / 2 + y;
      this.p[i * 6] = x; this.p[i * 6 + 1] = wy; this.p[i * 6 + 2] = z;
      this.p[i * 6 + 3] = x + 0.15; this.p[i * 6 + 4] = wy + 2.2; this.p[i * 6 + 5] = z;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}

// Vertical light beam marking an undiscovered spot.
const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0);
export function makeBeam(color, height = 60, radius = 1.6) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, boost: { value: 1 } },
    vertexShader: `varying vec2 vUv; varying float vDepth; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float time, boost; varying vec2 vUv; varying float vDepth;
      void main(){
        float a = pow(1.0 - vUv.y, 1.6) * (0.55 + 0.45 * sin(vUv.y * 30.0 - time * 4.0));
        float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
        a *= smoothstep(4.0, 40.0, vDepth); // don't wash out the screen when the camera is inside the beam
        gl_FragColor = vec4(color * boost, a * 0.55 * boost);
      }`,
  });
  const m = new THREE.Mesh(beamGeo, mat);
  m.scale.set(radius, height, radius);
  return m;
}

// Expanding ring used for the sniff pulse and hazard markers.
export function makeRing(color, inner = 0.8, outer = 1) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }),
  );
  m.renderOrder = 5;
  return m;
}
