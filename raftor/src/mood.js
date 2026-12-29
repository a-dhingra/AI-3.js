// Light and weather. Each mood rewrites a river's light, sky and mist; storm also brings rain, lightning and rougher water.
import * as THREE from 'three';
import { mat, U } from './gfx.js';
export const MOODS = { day: 'Day', golden: 'Golden hour', storm: 'Storm' };
const SKY = { ganga: [.6001, 37.8], colorado: [.5952, 48], congo: [.2554, 60] }; // where the sun sits in each sky photo: turn, elevation
const mul = (a, k) => a.map((x, i) => x * (Array.isArray(k) ? k[i] : k));

export function withMood(cfg, mood = 'day') {
  const c = { ...cfg, mood, overcast: cfg.id === 'congo', sky: 0, skyRot: SKY[cfg.id][0] - cfg.sunAz / (2 * Math.PI), sunEl: SKY[cfg.id][1], chop: 1, rain: 0, bolts: false, shaft: cfg.id === 'congo' ? 0 : .22, bloom: .07, thr: 1.5, tintS: [0, 0, 0], tintH: [1, 1, 1], sat: 1.05, vig: .36, vegK: 1 };
  if (mood === 'golden') Object.assign(c, { overcast: false, sky: 1, sunAz: { ganga: .3, colorado: .42, congo: .2 }[cfg.id], sunEl: { ganga: 21, colorado: 27, congo: 17 }[cfg.id], sun: [4.5, 2.6, 1.15], amb: [.5, .47, .58], bounce: mul(cfg.bounce, [1.3, .95, .7]), fog: [.86, .6, .43], fogD: cfg.fogD * (cfg.id === 'congo' ? .75 : 1.1), exposure: cfg.exposure * .86, shaft: .42, bloom: .11, thr: 1.35, tintS: [.004, .003, .012], tintH: [1.05, .995, .92], sat: 1.08, vig: .46 });
  if (mood === 'golden' && cfg.id === 'colorado') Object.assign(c, { amb: [.74, .64, .7], bounce: [.62, .34, .2], sunEl: 33, exposure: .72 });
  if (mood === 'golden' && cfg.id === 'congo') Object.assign(c, { sun: [3.7, 2.35, 1.2], amb: [.5, .52, .6], fog: [.74, .59, .48], fogD: .0014, shaft: .2, bloom: .08, water: [.075, .07, .045], scatter: [.2, .16, .09] });
  if (mood === 'storm') Object.assign(c, { overcast: true, sky: 2, sunAz: .12, sunEl: 24, sun: [.62, .72, .86], amb: [.3, .36, .43], bounce: mul(cfg.bounce, [.75, .85, 1]), fog: [.2, .245, .285], fogD: Math.max(.0021, cfg.fogD * 1.25), exposure: 1.02, shaft: 0, bloom: .12, thr: 1.0, tintS: [.002, .006, .012], tintH: [.97, 1, 1.02], sat: .96, vig: .5, chop: 1.15, rain: 1, bolts: true, birds: 0, vegK: .9, rapids: cfg.rapids.map(r => ({ ...r, A: r.A * 1.02, v: r.v * 1.01 })) });
  return c;
}

// Rain falls in a box that follows the camera; the shader wraps the drops, so nothing is updated per drop.
export class Rain {
  constructor(n) {
    const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
    this.m = new THREE.LineSegments(g, mat({ transparent: true, depthWrite: false, uniforms: { uVel: { value: new THREE.Vector3() } },
      vertexShader: `in float aE; uniform vec3 uVel; out float a; out vec3 P; void main(){ vec3 B=vec3(22.,13.,22.), w=vec3(1.6,-11.5,.7)*(.85+.3*fract(position.x*17.)); vec3 q=mod(position*B+w*uTime-uCam,B)-.5*B; P=uCam+q+(w-uVel)*.024*aE; a=(.1+.2*fract(position.z*31.))*smoothstep(.6,2.2,length(q))*(1.-smoothstep(6.,11.,length(q.xz)))*(.35+.65*aE); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `in float a; in vec3 P; void main(){ outC=vec4((uAmb*1.5+uSunC*.6),a); }` }));
    this.m.frustumCulled = false; this.m.renderOrder = 9;
  }
}

// Lightning: a jagged bolt behind the hills, a double flash that lights everything, and thunder that arrives late.
export class Lightning {
  constructor(scene, cfg, onThunder, skyline) {
    this.sky = skyline;
    this.cfg = cfg; this.on = onThunder; this.next = 5; this.f = 0; this.t = 99; this.pow = .5; this.max = 420; const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', this.a = new THREE.BufferAttribute(new Float32Array(this.max * 18), 3)); g.setAttribute('aW', this.w = new THREE.BufferAttribute(new Float32Array(this.max * 6), 1));
    this.k = { value: 0 }; this.m = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: this.k }, vertexShader: `in float aW; out float w; void main(){ w=aW; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `in float w; uniform float k; void main(){ float c=1.-abs(w); outC=vec4(vec3(.7,.82,1.)*(c*c*c*26.+c*1.2)*k,1.); }` })); this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.visible = false; scene.add(this.m);
  }
  strike(cam, heading) {
    const R = Math.random; let a = 0, low = 9; for (let i = 0; i < 9; i++) { const t = heading + (R() - .5) * 1.3, h = this.sky(cam.x, cam.z, Math.cos(t), Math.sin(t)) + R() * .12; if (h < low) { low = h; a = t; } }
    const d = 420 + R() * 500,  o = new THREE.Vector3(cam.x + Math.cos(a) * d, cam.y, cam.z + Math.sin(a) * d), rt = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), P = this.a.array, W = this.w.array; let n = 0;
    const seg = (p, q, w) => { if (n >= this.max) return; const k = n++ * 18, x = rt.x * w, z = rt.z * w, V = [p[0] - x, p[1], p[2] - z, p[0] + x, p[1], p[2] + z, q[0] + x, q[1], q[2] + z]; P.set([...V, V[0], V[1], V[2], V[6], V[7], V[8], q[0] - x, q[1], q[2] - z], k); W.set([-1, 1, 1, -1, 1, -1], k / 3); };
    const run = (x, y, end, w, lean, dep) => { while (y > end && n < this.max) { const s = d * (.008 + R() * .017), nx = x + (R() - .5 + lean) * s * 1.6, ny = y - s; seg([o.x + rt.x * x, y, o.z + rt.z * x], [o.x + rt.x * nx, ny - s * .1, o.z + rt.z * nx], w); if (dep < 3 && R() < (dep ? .07 : .16)) run(nx, ny, ny - d * (.06 + R() * .16), Math.max(w * .6, d * .0017), (R() < .5 ? -1 : 1) * (.35 + R() * .5), dep + 1); x = nx; y = ny; } };
    run((R() - .5) * 60, cam.y + d * Math.max(.6, low + .4), cam.y - 5, d * .0036, (R() - .5) * .25, 0); this.g.setDrawRange(0, n * 6); this.a.needsUpdate = this.w.needsUpdate = true; this.t = 0; this.dir = new THREE.Vector3(Math.cos(a), .25, Math.sin(a)).normalize(); this.boom = d / 340; this.pow = 1 - (d - 420) / 900; this.next = 9 + R() * 13;
  }
  update(dt, cam, heading, flashes) {
    this.t += dt; this.next -= dt; if (this.next < 0) this.strike(cam, heading); const t = this.t, e = t < .07 ? 1 : t < .15 ? .22 : t < .22 ? .85 : t < .9 ? .85 * Math.exp(-(t - .22) * 8) : 0; // two pulses, well under three flashes a second
    this.k.value = flashes ? Math.max(e, t < .5 ? .35 * (1 - t * 2) : 0) : t < .5 ? .25 * (1 - t * 2) : 0; this.m.visible = this.k.value > .01; this.f = flashes ? e * (.4 + .6 * this.pow) : 0; if (this.dir) U.uBolt.value.copy(this.dir); U.uFlash.value = this.f; if (this.boom !== undefined && t > this.boom) { this.on(this.pow); this.boom = undefined; }
  }
}

// Birds: egrets on the Congo, condors over the canyon, kites above the Ganga. Flapping happens in the vertex shader.
export class Birds {
  constructor(river, seed = 3) {
    const id = river.cfg.id, K = { congo: { n: 13, y: 15, r: 26, s: .95, v: .16, f: 6, c: [.95, .95, .92], g: .15 }, colorado: { n: 5, y: 62, r: 42, s: 2.7, v: .1, f: 2.2, c: [.05, .045, .04], g: .8 }, ganga: { n: 8, y: 34, r: 34, s: 1.35, v: .15, f: 4, c: [.2, .13, .08], g: .5 } }[id]; this.K = K; this.r = river;
    const base = [], f = []; const tri = (...v) => { for (const p of v) { base.push(p[0], p[1], p[2]); f.push(p[3] || 0); } }; // body, tail and two-part wings along ±x, nose at -z
    tri([0, .03, -.32], [-.05, 0, 0], [.05, 0, 0], [0, .02, .22], [.05, 0, 0], [-.05, 0, 0], [0, 0, .12], [.09, 0, .36], [-.09, 0, .36]);
    for (const s of [-1, 1]) tri([0, .02, -.12], [s * .42, .02, -.17, .45], [0, .02, .1], [0, .02, .1], [s * .42, .02, -.17, .45], [s * .42, .02, .07, .45], [s * .42, .02, -.17, .45], [s * 1, .02, .02, 1], [s * .42, .02, .07, .45]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 1)); g.instanceCount = K.n; const I = new Float32Array(K.n * 4); let q = seed; for (let i = 0; i < I.length; i++) { q = (q * 16807) % 2147483647; I[i] = q / 2147483647; } g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 4));
    this.m = new THREE.Mesh(g, mat({ side: THREE.DoubleSide, uniforms: { uO: this.o = { value: new THREE.Vector4() }, kC: { value: new THREE.Vector3(...K.c) } },
      vertexShader: `in float aF; in vec4 aI; uniform vec4 uO; out vec3 P,N; void main(){ float w=${K.v.toFixed(3)}*(.85+.3*aI.x), a=uTime*w+aI.y*${id === 'congo' ? '1.5' : '6.283'}, R=${K.r.toFixed(1)}*(.7+.6*aI.z); vec2 e=vec2(cos(a),sin(a)); vec3 c=uO.xyz+vec3(e.x*R*1.7,(aI.w-.5)*${(K.y * .4).toFixed(1)}+sin(uTime*.3+aI.x*9.)*1.5,e.y*R); vec2 f=normalize(vec2(-e.y*1.7,e.x)); vec3 F=vec3(f.x,0,f.y),S=vec3(-f.y,0,f.x); float ph=uTime*${K.f.toFixed(1)}*(.85+.3*aI.z)+aI.y*20.; float gl=smoothstep(${K.g.toFixed(2)},1.,sin(uTime*.35+aI.x*30.)*.5+.5)*.0+${(1 - K.g).toFixed(2)}; float fl=(sin(ph)*.55*gl+.18)*aF; vec3 p=position*${K.s.toFixed(2)}; vec3 up=normalize(vec3(0,1,0)+S*.35); vec3 sd=normalize(cross(F,up)); P=c+sd*p.x*(1.-abs(fl)*.25)+up*(p.y+fl*${K.s.toFixed(2)}*.8)-F*p.z; N=up; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `in vec3 P,N; uniform vec3 kC; void main(){ vec3 n=normalize(N); if(dot(n,uCam-P)<0.)n=-n; outC=vec4(fog(kC*(uSunC*(max(dot(n,uSun),0.)*.8+.12)+hemi(n)),P),1.); }` })); this.m.frustumCulled = false;
  }
  update(s, y) { const r = this.r, q = 160, k = Math.floor((s + 60) / q), at = k * q + 70, o = r.toWorld(Math.min(at, r.s1 - 60), 0); this.o.value.set(o.x, r.at(r.yb, at) + this.K.y, o.z, 0); }
}
