import * as THREE from 'three';
import { mat } from './gfx.js';
// Spray, simulated on the CPU and drawn as one point cloud. kind: 0 droplet (stretched along its motion), 1 mist, 2 lacy splash sheet
export class Spray {
  constructor(n, tex) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); this.life = new Float32Array(n); this.d0 = new Float32Array(n * 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.aP = new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aV', this.aV = new THREE.BufferAttribute(this.v, 3)); g.setAttribute('aD', this.aD = new THREE.BufferAttribute(this.d, 4)); // size, alpha, kind, seed
    this.m = new THREE.Points(g, mat({ transparent: true, depthWrite: false, uniforms: { uH: { value: 720 }, uV: { value: 1 }, tS: { value: tex }, uVel: { value: new THREE.Vector3() } },
      vertexShader: `in vec4 aD; in vec3 aV; uniform float uH; uniform vec3 uVel; out vec4 D; out vec3 P,S; void main(){ D=aD; P=position; if(aD.y<=0.){ gl_Position=vec4(2,2,2,1); gl_PointSize=1.; return; }
        vec4 v=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; D.y*=smoothstep(.3,1.1,-v.z); float px=uH/max(-v.z,.1); S=vec3(0,1,1);
        if(aD.z<.5){ vec3 r=mat3(viewMatrix)*(aV-uVel); vec2 m=r.xy*.011*px; float w=max(aD.x*px,1.6), l=length(m); S=vec3(l>.01?m/l:vec2(0,1),clamp(1.+l/w,1.,7.)); D.y*=min(1.,aD.x*px/1.6)*mix(1.,.62,min(1.,(S.z-1.)*.3)); gl_PointSize=min(w*S.z,64.); }
        else { gl_PointSize=min(aD.x*px,255.); vec4 c=projectionMatrix*vec4(v.xy,min(v.z+aD.x*.55,-.12),1.); gl_Position.z=c.z/c.w*gl_Position.w; } }`, // pull soft sprites forward so the water never slices them
      fragmentShader: `in vec4 D; in vec3 P,S; uniform float uV; uniform sampler2D tS; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q),a; vec3 L=uSunC*.42*uV+uAmb*.85, c=vec3(.92,.95,.96)*L;
        vec3 vd=normalize(P-uCam); float back=pow(max(dot(vd,uSun),0.),6.);
        if(D.z>1.5){ float an=(fract(D.w*37.)-.5)*2.,cs=cos(an),sn=sin(an); vec2 e=mat2(cs,sn,-sn,cs)*q*.5+.5; if(e.x<0.||e.y<0.||e.x>1.||e.y>1.)discard; float k=floor(D.w*3.999); vec4 t=texture(tS,(vec2(e.x,1.-e.y)*.99+.005+vec2(mod(k,2.),floor(k/2.)))*.5); a=t.a*D.y; c*=t.r*1.18; c+=uSunC*back*.5*uV*t.r; }
        else if(D.z>.5){ float n=vnoise(q*2.1+D.w*40.)*.55+vnoise(q*5.+D.w*70.)*.45; a=pow(max(0.,1.-r),1.35)*smoothstep(.15,.8,n)*D.y; c+=uSunC*back*.35*uV; }
        else { vec2 u=vec2(q.x,-q.y); float al=dot(u,S.xy),ac=dot(u,vec2(-S.y,S.x)); r=length(vec2(al,ac*S.z)); a=smoothstep(1.,.35,r)*D.y; c*=.75+.75*smoothstep(.8,0.,r); c+=uSunC*back*uV; }
        if(a<.01)discard; outC=vec4(fog(c,P),a); }` })); this.m.frustumCulled = false; this.m.renderOrder = 8;
  }
  emit(x, y, z, vx, vy, vz, size, a, kind, life) { const i = this.i = (this.i + 1) % this.n, k = i * 3, j = i * 4; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.d[j] = size; this.d[j + 1] = a; this.d[j + 2] = kind; this.d[j + 3] = Math.random(); this.life[i] = life; this.d0[i * 2] = a; this.d0[i * 2 + 1] = life; }
  burst(x, y, z, vx, vz, pow, n, spread = .3) {
    const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = R() * pow; this.emit(x + (R() - .5) * spread, y + R() * .1, z + (R() - .5) * spread, vx + Math.cos(a) * r * .75, (.5 + R()) * pow, vz + Math.sin(a) * r * .75, .005 + R() ** 3 * .02, .9, 0, 1.3); }
    if (pow > .8) { const m = Math.min(6, 1 + pow * 1.2 | 0); for (let i = 0; i < m; i++) { const a = R() * 6.28; this.sheet(x + (R() - .5) * spread * 1.6, y + .1 * pow, z + (R() - .5) * spread * 1.6, vx + Math.cos(a) * pow * .28, pow * (.45 + R() * .3), vz + Math.sin(a) * pow * .28, .3 + pow * (.09 + .12 * R())); } }
    if (pow > 1.2) for (let i = 0; i < 2; i++) this.emit(x + (R() - .5) * spread * 2, y + .2, z + (R() - .5) * spread * 2, vx * .8, pow * .4, vz * .8, .8 + pow * .25, .16, 1, .9 + R() * .5);
  }
  sheet(x, y, z, vx, vy, vz, size, a = .85) { this.emit(x, y, z, vx, vy, vz, size, a, 2, .4 + size * .22); }
  update(dt) {
    const { p, v, d, life } = this; for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) { d[i * 4 + 1] = 0; continue; } life[i] -= dt; const k = i * 3, K = d[i * 4 + 2], m = K === 1, dr = Math.exp(-(m ? 1.9 : K === 2 ? 1.1 : .35) * dt); v[k] *= dr; v[k + 2] *= dr; v[k + 1] = v[k + 1] * dr - (m ? 1.1 : K === 2 ? 7.2 : 9.8) * dt; p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
      if (K) d[i * 4] += dt * (m ? .9 : 1.15); const f = life[i] / this.d0[i * 2 + 1]; d[i * 4 + 1] = this.d0[i * 2] * (K ? Math.min(1, f * 1.7) * Math.min(1, (1 - f) * 9 + .25) : Math.min(1, f * 1.6));
    } this.aP.needsUpdate = this.aD.needsUpdate = this.aV.needsUpdate = true;
  }
}

const QUAD = `out vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false, vertexShader: QUAD, fragmentShader: 'in vec2 v; out vec4 o;\n' + fragmentShader });
const additive = m => Object.assign(m, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
// Final image: bloom and light shafts, lens water, underwater view, edge smoothing, tone map and grade.
export class Post {
  constructor(renderer, samples) {
    this.r = renderer; const T = (s = 0) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: s, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.lv = [T(), T(), T(), T()]; this.ray = T(); const V2 = () => new THREE.Vector2(), V3 = () => new THREE.Vector3();
    this.u = { t: { value: this.rt.texture }, tB: { value: this.lv[0].texture }, tG: { value: this.ray.texture }, uPx: { value: V2() }, uT: { value: 0 }, uWet: { value: 0 }, uUnd: { value: 0 }, uAsp: { value: 1 }, uExp: { value: .8 }, uWC: { value: V3() }, uFade: { value: 1 }, uSharp: { value: .25 }, uBloom: { value: .1 }, uShaft: { value: 0 }, uTintS: { value: V3() }, uTintH: { value: V3().set(1, 1, 1) }, uSat: { value: 1.06 }, uRush: { value: 0 }, uVig: { value: .4 } };
    this.sc = new THREE.Scene(); this.cam = new THREE.Camera(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q);
    this.down = pass({ t: { value: null }, uPx: { value: V2() }, uK: { value: 0 } }, `uniform sampler2D t; uniform vec2 uPx; uniform float uK; void main(){ vec3 c=texture(t,v+uPx*vec2(-1,-1)).rgb+texture(t,v+uPx*vec2(1,-1)).rgb+texture(t,v+uPx*vec2(-1,1)).rgb+texture(t,v+uPx*vec2(1,1)).rgb; c*=.25; if(uK>0.){ c=clamp(c,vec3(0),vec3(9.)); if(!(c.r+c.g+c.b<99.))c=vec3(0); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uK*.6,uK*1.9,l); } o=vec4(c,1.); }`);
    this.rays = pass({ t: { value: this.lv[2].texture }, uS: { value: V3() }, uAsp: { value: 1 } }, `uniform sampler2D t; uniform vec3 uS; uniform float uAsp; void main(){ vec2 d=(uS.xy-v)/22.; vec2 p=v+d*.5; vec3 c=vec3(0); float w=1.; for(int i=0;i<21;i++){ vec2 e=(p-uS.xy)*vec2(uAsp,1.); c+=texture(t,p).rgb*w*smoothstep(.55,.05,length(e)); w*=.956; p+=d; } o=vec4(c/16.*uS.z,1.); }`);
    this.fin = pass(this.u, `uniform sampler2D t,tB,tG; uniform vec2 uPx; uniform float uT,uWet,uUnd,uAsp,uExp,uFade,uSharp,uBloom,uShaft,uSat,uRush,uVig; uniform vec3 uWC,uTintS,uTintH;
      vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
      vec3 drops(vec2 uv,float sc,float th){ vec2 g=uv*sc,i=floor(g),f=fract(g)-.5; vec3 h=h3(i); float life=fract(h.z*7.+uT*(.12+.12*h.x)); vec3 h2=h3(i+floor(h.z*7.+uT*(.12+.12*h.x))*17.); vec2 c=(h2.xy-.5)*.55; float slide=life*life*.35*step(.6,h.x); vec2 d=f-c; d.y+=slide; float r=(.08+.3*h2.z*h2.z)*(1.-life*.5)*step(h.y,th); float q=length(d*vec2(1.,.86))/max(r,1e-3); float m=smoothstep(1.,.72,q); return vec3(d*m*q*2.2/sc*.55*sc*.12,m*.9); }
      float lu(vec3 c){ float y=dot(c,vec3(.25,.6,.15)); return y/(y+.4); }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 uv=v, k=v-.5; float dm=0.; if(uUnd>.01){ uv+=vec2(sin(uv.y*9.+uT*2.3),cos(uv.x*8.+uT*1.9))*.012*uUnd; } if(uWet>.01){ vec2 q=vec2(v.x*uAsp,v.y); vec3 a=drops(q,5.,uWet*.5),b=drops(q+3.1,11.,uWet*.55); uv-=a.xy+b.xy; dm=max(a.z,b.z*.7); }
        vec3 c=texture(t,uv).rgb, l=texture(t,uv-vec2(uPx.x,0)).rgb,r=texture(t,uv+vec2(uPx.x,0)).rgb,d=texture(t,uv-vec2(0,uPx.y)).rgb,u=texture(t,uv+vec2(0,uPx.y)).rgb; vec3 n=(l+r+d+u)*.25;
        float a=lu(c),L=lu(l),R=lu(r),D=lu(d),T=lu(u),hi=max(a,max(max(L,R),max(D,T))),lo=min(a,min(min(L,R),min(D,T))),ed=smoothstep(.09,.3,hi-lo);
        if(dm>.05)c=mix(c,n,.6)*(1.+.12*dm); else { vec3 sh=c+clamp((c-n)*uSharp*4.,-c*.3,c*.4); vec2 g=vec2(D-T,R-L); vec2 e=g/(max(abs(g.x),abs(g.y))+.02)*uPx*.9; vec3 aa=.5*(texture(t,uv+e*.6).rgb+texture(t,uv-e*.6).rgb); c=mix(sh,min(aa,n*1.6+.05),ed*.8); } // smooth stair-steps, sharpen the rest
        if(uRush>.01){ float rr=smoothstep(.28,.75,length(k)); vec2 s=k*.022*uRush*rr; c=mix(c,(c+texture(t,uv-s).rgb+texture(t,uv-s*2.).rgb+texture(t,uv-s*3.).rgb)*.25,rr); }
        c+=texture(tB,uv).rgb*uBloom*(1.+uWet*.5); if(uShaft>.0)c+=texture(tG,uv).rgb*uShaft;
        if(uUnd>.01){ float b=.5+.5*sin(uv.x*13.+uT*1.7+sin(uv.y*17.+uT)); vec3 w=uWC*(.35+1.1*smoothstep(-.1,1.1,v.y))*(.85+.3*b); c=mix(c,w*.6+c*.55,uUnd*.6); }
        c*=uExp; c*=1.-uVig*smoothstep(.35,.85,length(k*vec2(1.05,.95))); c=aces(c); float y=dot(c,vec3(.3,.59,.11)); c=c*mix(vec3(1.),uTintH,smoothstep(.1,.9,y))+uTintS*(1.-smoothstep(0.,.45,y)); c=pow(max(c,0.),vec3(1./2.2)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat); c+=(h3(gl_FragCoord.xy+fract(uT)*91.).x-.5)*.018; o=vec4(c*uFade,1.); }`);
  }
  size(w, h) { this.rt.setSize(w, h); this.u.uPx.value.set(1 / w, 1 / h); this.u.uAsp.value = this.rays.uniforms.uAsp.value = w / h; let a = w, b = h; this.lv.forEach((t, i) => { const k = i ? 2 : 4; a = Math.max(2, Math.round(a / k)); b = Math.max(2, Math.round(b / k)); t.setSize(a, b); }); this.ray.setSize(this.lv[0].width, this.lv[0].height); }
  _go(m, rt) { this.q.material = m; this.r.setRenderTarget(rt); this.r.render(this.sc, this.cam); }
  render(scene, cam, sun) {
    const r = this.r, L = this.lv, D = this.down.uniforms; r.setRenderTarget(this.rt); r.render(scene, cam); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    D.t.value = this.rt.texture; D.uPx.value.copy(this.u.uPx.value); D.uK.value = this.thr || 1.1; this._go(this.down, L[0]); D.uK.value = 0;
    for (let i = 1; i < 4; i++) { D.t.value = L[i - 1].texture; D.uPx.value.set(1 / L[i - 1].width, 1 / L[i - 1].height); this._go(this.down, L[i]); }
    if (this.u.uShaft.value > 0) { this.rays.uniforms.uS.value.copy(sun); this._go(this.rays, this.ray); }
    // walk back up, adding each blurred level to the sharper one above; ends in L[0] by drawing additively
    this.add ||= additive(pass({ t: { value: null }, uPx: { value: new THREE.Vector2() } }, `uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 c=texture(t,v).rgb*2.; for(int i=0;i<6;i++){ float a=float(i)*1.0472; c+=texture(t,v+uPx*vec2(cos(a),sin(a))*1.4).rgb; } o=vec4(c*.125*.95,1.); }`));
    const ac = r.autoClear; r.autoClear = false; for (let i = 3; i > 0; i--) { this.add.uniforms.t.value = L[i].texture; this.add.uniforms.uPx.value.set(1 / L[i].width, 1 / L[i].height); this._go(this.add, L[i - 1]); } r.autoClear = ac;
    this._go(this.fin, null); r.shadowMap.autoUpdate = au;
  }
  dispose() { this.rt.dispose(); this.ray.dispose(); for (const t of this.lv) t.dispose(); }
}
