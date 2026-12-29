import * as THREE from 'three';
import { mat, loadTex, v3, U } from './gfx.js';
import { clamp, lerp, sm, rng, noise, fbm } from './util.js';
import { S0 } from './river.js';
const ROWS = 3, M = 46;

export class World {
  constructor(river, scene, q) { this.r = river; this.cfg = river.cfg; this.scene = scene; this.q = q; this.group = new THREE.Group(); scene.add(this.group); this.last = -1e9; }
  async build(progress) {
    const c = this.cfg, T = n => `textures/${n}.webp`;
    U.uSunC.value.set(...c.sun); U.uAmb.value.set(...c.amb); U.uBounce.value.set(...c.bounce); U.uFogC.value.set(...c.fog); U.uFogD.value = c.fogD;
    const a = this.q.aniso, j = [
      loadTex(T(c.cliff + '_diff'), { srgb: true, aniso: a }), loadTex(T(c.cliff + '_nor'), { aniso: a }), loadTex(T(c.ground + '_diff'), { srgb: true, aniso: a }), loadTex(T(c.ground + '_nor'), { aniso: a }), loadTex(T(c.soil + '_diff'), { srgb: true, aniso: a }),
      loadTex(T('rocks_diff'), { srgb: true, rep: false }), loadTex(T('rocks_nor'), { rep: false }), loadTex(T('veg_' + c.id), { srgb: true, rep: false, aniso: 2 }), loadTex(T(`veg_${c.id}_n`), { rep: false, aniso: 1 }), loadTex(`textures/sky_${c.id}.jpg`, { srgb: true, rep: false, aniso: 1 }), fetch('models/rocks.json').then(r => r.json())];
    let k = 0; j.forEach(p => p.then(() => progress(++k / j.length * .6)));
    [this.tCliff, this.tCliffN, this.tGr, this.tGrN, this.tSoil, this.tRock, this.tRockN, this.tVeg, this.tVegN, this.tSky, this.rockGeo] = await Promise.all(j);
    this._sky(); await this._terrain(); progress(.75); await tick(); this._rocks(); this._veg(); if (c.bridge) this._bridge(); progress(.9);
  }
  _sky() {
    const c = this.cfg, el = c.sunEl * Math.PI / 180; U.uSun.value.set(Math.cos(c.sunAz) * Math.cos(el), Math.sin(el), Math.sin(c.sunAz) * Math.cos(el));
    this.tSky.wrapS = THREE.RepeatWrapping; this.tSky.generateMipmaps = false; this.tSky.minFilter = THREE.LinearFilter; this.tSky.needsUpdate = true;
    const m = mat({ uniforms: { t: { value: this.tSky }, kW: { value: v3(c.water) }, uRot: { value: c.skyRot } }, defines: { SKY: c.sky }, side: THREE.BackSide, depthWrite: false,
      vertexShader: `out vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `in vec3 d; uniform sampler2D t; uniform float uRot; uniform vec3 kW; void main(){ vec3 n=normalize(d),s; float sd=dot(n,uSun);
        #if SKY==2
        vec2 q=n.xz/(max(n.y,0.)+.16)*.85; float w=fbm3(q*.7+uTime*.006),f=fbm3(q*1.3+w*1.9-uTime*.014),g=fbm3(q*3.1+f*2.2); float k=smoothstep(.22,.72,f*.75+g*.32); vec2 a=normalize(n.xz+1e-4),b=normalize(uSun.xz); float rift=pow(max(dot(a,b),0.),5.)*exp(-max(n.y,0.)*3.6);
        s=mix(vec3(.022,.03,.042),vec3(.17,.205,.245),k)*(.65+.6*smoothstep(.0,.5,n.y)); s+=vec3(.56,.64,.68)*rift*(.28+1.05*smoothstep(.45,.2,f)+.35*g); float bl=pow(max(dot(n,uBolt),0.),7.); s+=vec3(.75,.88,1.1)*uFlash*(.05+1.5*bl)*(.12+1.2*k*g); s=mix(s,uFogC,smoothstep(.16,-.02,n.y)*(.7-.4*rift));
        #else
        float a=atan(n.z,n.x)/6.2831853+uRot, e=acos(clamp(n.y,-1.,1.))/3.1415927/.53; s=textureGrad(t,vec2(a,1.-clamp(e,0.,.995)),vec2(0),vec2(0)).rgb; float h=smoothstep(.2,-.02,n.y);
        #if SKY==1
        float l=dot(s,vec3(.3,.55,.15)),cl=${c.id === 'congo' ? 'smoothstep(.25,.75,l)' : 'smoothstep(.55,.95,s.r/max(s.b,.02))'}, sg=max(sd,0.); vec3 z=mix(vec3(.13,.24,.46),vec3(1.05,.6,.3),pow(1.-clamp(n.y,0.,1.),3.2)*(.55+.45*sg)); s=mix(z,mix(vec3(.5,.42,.5),vec3(1.7,.95,.5),.25+.75*sg*sg)*(.25+1.1*l),cl*.8); s+=uSunC*(.11*pow(sg,7.)+.4*pow(sg,60.)+9.*smoothstep(.9988,.9996,sd)); s=mix(s,uFogC+uSunC*.14*pow(sg,6.),h*.7);
        #else
        s*=s*.35+.95; s=mix(s*1.15,uFogC,h*${c.id === 'congo' ? '.85' : '.6'}); s+=uSunC*${c.id === 'congo' ? '.0' : '4.'}*smoothstep(.9994,.9998,sd);
        #endif
        #endif
        s=mix(s,kW*(uAmb+uSunC*.2),smoothstep(-.04,-.16,n.y)); if(uFogD>.05)s=uFogC*(.55+.7*smoothstep(-.6,.9,n.y)); outC=vec4(s,1.); }` });
    const s = this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); s.frustumCulled = false; s.renderOrder = 5; this.scene.add(s);
  }
  async _terrain() {
    const r = this.r, c = this.cfg, n0 = Math.floor((r.s1 - S0 - 2) / ROWS), count = n0 * M, sides = [-1, 1], far = c.id === 'congo' ? 420 : 400;
    const D = [], W8 = [], NF = 110; for (let i = 0; i < NF; i++) { const t = i / (NF - 1); D.push(-4 + (far + 4) * (t * .22 + .78 * t ** 2.4)); }
    const cell = this.cell = 10; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.n; i += 10) { x0 = Math.min(x0, r.px[i]); x1 = Math.max(x1, r.px[i]); z0 = Math.min(z0, r.pz[i]); z1 = Math.max(z1, r.pz[i]); } x0 -= 460; z0 -= 460; x1 += 460; z1 += 460;
    const gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((z1 - z0) / cell), H = new Float32Array(gw * gh).fill(-1e3); this.grid = { x0, z0, gw, gh, H };
    this.sideGeo = [];
    const o = {}, Y = new Float64Array(NF), De = new Float64Array(NF), A = new Float64Array(NF);
    for (const side of sides) {
      const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), th = new Float32Array(count), dy = new Float32Array(count);
      for (let i = 0; i < n0; i++) {
        const s = S0 + 1 + i * ROWS, b = r.bank(side, s), yb = r.at(r.yb, s), n_ = 0; let acc = 0;
        for (let k = 0; k < NF; k++) { De[k] = r.squeeze(side, s, b, D[k]) - b; Y[k] = r.prof(side, s, De[k]); if (k) acc += Math.hypot(De[k] - De[k - 1], Y[k] - Y[k - 1]) / (1 + Math.max(0, D[k]) / 55); A[k] = acc; }
        let k = 0, arc = 0, pd = De[0], py = Y[0];
        for (let m = 0; m < M; m++) {
          const a = acc * m / (M - 1); while (k < NF - 2 && A[k + 1] < a) k++; const f = clamp((a - A[k]) / (A[k + 1] - A[k] || 1), 0, 1); let d = lerp(De[k], De[k + 1], f), y = lerp(Y[k], Y[k + 1], f); arc += Math.hypot(d - pd, y - py); pd = d; py = y;
          const steep = Math.abs(Y[k + 1] - Y[k]) / Math.max(.05, De[k + 1] - De[k]), ex = sm(1, 3, steep) * (2.6 * fbm(s / 9, y / 9 + side * 9, 3) + 1.2 * noise(s / 3.1, y / 4)); // rough up the cliff faces
          const n = b + d - ex; r.toWorld(s, n * side, o);
          const q = i * M + m; pos[q * 3] = o.x; pos[q * 3 + 1] = yb + y; pos[q * 3 + 2] = o.z; uv[q * 2] = s; uv[q * 2 + 1] = arc; th[q] = o.th; dy[q] = y;
          const gx = (o.x - x0) / cell | 0, gz = (o.z - z0) / cell | 0; if (gx >= 0 && gz >= 0 && gx < gw && gz < gh) { const g = gz * gw + gx; if (yb + y > H[g]) H[g] = yb + y; }
        }
      }
      const idx = new Uint32Array((n0 - 1) * (M - 1) * 6); let t = 0; for (let i = 0; i < n0 - 1; i++) for (let m = 0; m < M - 1; m++) { const a = i * M + m, b = a + 1, d = a + M, e = d + 1; if (side > 0) { idx[t++] = a; idx[t++] = b; idx[t++] = d; idx[t++] = b; idx[t++] = e; idx[t++] = d; } else { idx[t++] = a; idx[t++] = d; idx[t++] = b; idx[t++] = b; idx[t++] = d; idx[t++] = e; } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aTh', new THREE.BufferAttribute(th, 1)); g.setAttribute('aY', new THREE.BufferAttribute(dy, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); this.sideGeo.push({ g, n0 }); await tick();
    }
    for (let k = 0; k < 4; k++) { const h2 = H.slice(); for (let z = 1; z < gh - 1; z++) for (let x = 1; x < gw - 1; x++) { const i = z * gw + x; if (h2[i] < -900) { let m = 0, c = 0; for (const j of [i - 1, i + 1, i - gw, i + gw]) if (h2[j] > -900) { m += h2[j]; c++; } if (c) H[i] = m / c; } } }
    // sun visibility baked per vertex
    const S = U.uSun.value;
    const vis = this.vis = (x, y, z) => { let v = 1; for (let t = 14; t < 620; t *= 1.13) { const gx = ((x + S.x * t - x0) / cell) | 0, gz = ((z + S.z * t - z0) / cell) | 0; if (gx < 0 || gz < 0 || gx >= gw || gz >= gh) break; const d = (y + S.y * t - H[gz * gw + gx]) / t; v = Math.min(v, sm(-.05, .06, d)); if (v < .01) return 0; } return v; };
    const overc = c.overcast ? 1 : 0;
    const m = this.tMat = mat({ side: THREE.DoubleSide, uniforms: { tC: { value: this.tCliff }, tCN: { value: this.tCliffN }, tG: { value: this.tGr }, tGN: { value: this.tGrN }, tS: { value: this.tSoil }, kC: { value: v3(c.cliffTint) }, kG: { value: v3(c.groundTint) }, kS: { value: v3(c.soilTint) } }, defines: { [c.id.toUpperCase()]: 1 },
      vertexShader: `in float aTh,aY,aV; out vec3 P,N; out vec2 vU; out float vT,vY,vV; void main(){ P=position; N=normal; vU=uv; vT=aTh; vY=aY; vV=aV; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `in vec3 P,N; in vec2 vU; in float vT,vY,vV; uniform sampler2D tC,tCN,tG,tGN,tS; uniform vec3 kC,kG,kS;
      void main(){ vec3 n=normalize(N); vec3 T=normalize(vec3(cos(vT),0,sin(vT))); T=normalize(T-n*dot(T,n)); vec3 B=cross(n,T); if(B.y<0.)B=-B;
        float dist=length(P-uCam), mac=vnoise(vU*.045)*.6+vnoise(vU*.17)*.4;
        #ifdef COLORADO
        vec2 cu=vU*vec2(.075,.085); vec2 gu=vU*.22;
        #else
        vec2 cu=vU*vec2(.085,.085); vec2 gu=vU*.26;
        #endif
        float rock=smoothstep(.86,.68,n.y+(mac-.5)*.22);
        vec3 a=texture(tC,cu).rgb*kC; a*=mix(vec3(1.),texture(tC,cu*.23+.37).rgb*2.6*kC,.45);
        vec3 g=texture(tG,gu).rgb*kG; vec3 so=texture(tS,vU*.12).rgb*kS*(.55+.9*vnoise(vU*.09));
        vec3 nt=mix(texture(tGN,gu).xyz,texture(tCN,cu).xyz,rock)*2.-1.;
        #ifdef COLORADO
        float st=sin(vY*.21+mac*2.)*.5+.5; a=mix(a,a*mix(vec3(1.12,.92,.8),vec3(.8,.72,.72),st),.55); a=mix(a*vec3(.52,.5,.56),a,smoothstep(18.,58.,vY+mac*22.)); a=mix(a,a*vec3(1.35,1.32,1.2),smoothstep(140.,250.,vY));
        a=mix(a,vec3(dot(a,vec3(.4,.45,.15))),.24); float sw=smoothstep(30.,90.,vY+mac*30.);
        #elif defined(GANGA)
        float sw=smoothstep(2.,7.,vY+mac*3.); g=mix(g,vec3(.62,.57,.47)*(.75+.5*vnoise(vU*3.)),smoothstep(.45,.75,vnoise(vU*vec2(.05,.12)))*.75);
        rock*=smoothstep(.95,.35,vnoise(vU*.03)+smoothstep(20.,90.,vY)*.35);
        #else
        float sw=smoothstep(1.5,5.,vY+mac*3.); rock*=1.-smoothstep(8.,22.,vY);
        #endif
        vec3 al=mix(mix(g,so,sw),a,rock); float far=smoothstep(60.,260.,dist);
        al*=.72+.56*mac; nt.xy*=mix(1.5,.6,far); vec3 nn=normalize(T*nt.x+B*nt.y+n*max(nt.z,.25));
        float wet=smoothstep(1.5,.15,vY+(mac-.5)*1.4); al*=mix(1.,.42,wet);
        float ndl=max(dot(nn,uSun),0.); vec3 V=normalize(uCam-P),h=normalize(V+uSun); float sp=pow(max(dot(nn,h),0.),60.)*wet*.7;
        float ao=mix(.55,1.,smoothstep(-.2,.8,n.y))*mix(.75,1.,smoothstep(0.,14.,vY));
        vec3 c=al*(uSunC*ndl*vV+hemi(nn)*ao)+uSunC*sp*vV+uFogC*wet*.05*pow(1.-max(dot(nn,V),0.),4.);
        outC=vec4(fog(c,P),1.); }` });
    for (const { g, n0 } of this.sideGeo) {
      const p = g.attributes.position.array, N = g.attributes.normal.array, V = new Float32Array(p.length / 3); for (let i = 0; i < V.length; i++) V[i] = overc ? 1 : vis(p[i * 3] + N[i * 3] * 3, p[i * 3 + 1] + 2 + N[i * 3 + 1] * 2, p[i * 3 + 2] + N[i * 3 + 2] * 3); g.setAttribute('aV', new THREE.BufferAttribute(V, 1));
      const full = g.index.array, step = 36; // 108 m chunks
      for (let i = 0; i < n0 - 1; i += step) { const e = Math.min(n0 - 1, i + step), h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(full.subarray(i * (M - 1) * 6, e * (M - 1) * 6), 1)); const b = new THREE.Box3(), t = new THREE.Vector3(); for (let q = i * M; q < (e + 1) * M; q++) b.expandByPoint(t.fromArray(p, q * 3)); h.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); h.boundingBox = b; this.group.add(new THREE.Mesh(h, m)); }
      await tick();
    }
    this.waterVis = (s, n) => { r.toWorld(s, n, o); return overc ? 1 : vis(o.x, r.at(r.yb, s) + 1, o.z); };
  }
  horizon(x, z, dx, dz) { // steepest skyline in a direction: lightning looks for the gap
    const { x0, z0, gw, gh, H } = this.grid; let m = -1; for (let t = 20; t < 460; t *= 1.1) { const a = ((x + dx * t - x0) / this.cell) | 0, b = ((z + dz * t - z0) / this.cell) | 0; if (a < 0 || b < 0 || a >= gw || b >= gh) break; const h = H[b * gw + a]; if (h > -900) m = Math.max(m, (h - this.wy) / t); } return m;
  }
  _rocks() {
    const r = this.r, c = this.cfg, R = rng(c.seed + 9), L = this.rk = [];
    for (const q of [...r.rocks, ...r.shore]) L.push({ s: q.s, x: q.w.x, z: q.w.z, y: q.y, rad: q.r, m: new THREE.Matrix4().compose(new THREE.Vector3(q.w.x, q.y, q.w.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...q.e)), new THREE.Vector3(...q.sc)), k: q.k, vis: 1, wy: 0, t: .8 + R() * .4 });
    for (const k of L) { k.vis = c.overcast ? 1 : this.vis(k.x, k.y + k.rad, k.z); k.wy = r.at(r.yb, k.s); }
    L.sort((a, b) => a.s - b.s);
    const m = mat({ uniforms: { tD: { value: this.tRock }, tN: { value: this.tRockN }, kT: { value: v3(c.rockTint).multiplyScalar(c.rockGain) }, kD: { value: c.rockDesat } },
      vertexShader: `in vec3 aI; out vec3 P,N,vI; out vec2 vU; void main(){ vec4 w=instanceMatrix*vec4(position,1.); P=w.xyz; N=normalize(mat3(instanceMatrix)*normal); vU=uv; vI=aI; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `in vec3 P,N,vI; in vec2 vU; uniform sampler2D tD,tN; uniform vec3 kT; uniform float kD; void main(){
        vec3 al=texture(tD,vU).rgb; float l=dot(al,vec3(.35,.5,.15)); al=mix(al,vec3(l),kD)*kT*vI.z; vec3 n=normalize(N);
        vec3 q0=dFdx(P),q1=dFdy(P); vec2 s0=dFdx(vU),s1=dFdy(vU); float det=s0.x*s1.y-s1.x*s0.y; vec3 T=(q0*s1.y-q1*s0.y)*sign(det); T=normalize(T-n*dot(T,n)+1e-6); vec3 B=cross(n,T); vec3 t=texture(tN,vU).xyz*2.-1.; vec3 nn=normalize(T*t.x*1.2+B*t.y*1.2+n*t.z);
        float h=P.y-vI.y, wet=smoothstep(1.1,.25,h+vnoise(P.xz*1.7)*.7-.35); al*=mix(1.,.33,wet); vec3 V=normalize(uCam-P),H=normalize(V+uSun);
        float sp=pow(max(dot(nn,H),0.),mix(18.,90.,wet))*mix(.03,1.1,wet), fr=pow(1.-max(dot(nn,V),0.),5.)*wet;
        vec3 c=al*(uSunC*max(dot(nn,uSun),0.)*vI.x+hemi(nn)*mix(.45,1.,smoothstep(-.4,.7,nn.y))*mix(.6,1.,smoothstep(0.,1.4,h)))+uSunC*sp*vI.x+uFogC*fr*.4; outC=vec4(fog(c,P),1.); }` });
    this.rockMesh = []; this.rockGeo.forEach((lods, k) => lods.forEach((g, l) => {
      const G = new THREE.InstancedBufferGeometry(), P = Float32Array.from(g.p); let b = new THREE.Box3().setFromArray(P), ce = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), f = 2 / Math.cbrt(sz.x * sz.y * sz.z); for (let i = 0; i < P.length; i += 3) { P[i] = (P[i] - ce.x) * f; P[i + 1] = (P[i + 1] - ce.y) * f; P[i + 2] = (P[i + 2] - ce.z) * f; }
      const uv = Float32Array.from(g.u); for (let i = 0; i < uv.length; i += 2) { uv[i] = (clamp(uv[i], .002, .998) + k % 2) / 2; uv[i + 1] = 1 - (clamp(uv[i + 1], .002, .998) + (k >> 1)) / 2; } // textures are uploaded flipped
      G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(g.n), 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setIndex(g.i); const max = [60, 260, 900][l], I = new THREE.InstancedMesh(G, m, max); G.setAttribute('aI', I.userData.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)); I.frustumCulled = false; I.count = 0; (this.rockMesh[k] ||= [])[l] = I; this.group.add(I);
    }));
  }
  _veg() {
    const r = this.r, c = this.cfg, R = rng(c.seed + 9), L = this.vg = [], o = {}, id = c.id;
    const add = (s, side, d, t, sc) => { const b = r.bank(side, s); d = r.squeeze(side, s, b, d) - b; let y = r.prof(side, s, d), e = Math.abs(r.prof(side, s, d + 1) - y); if (e > (id === 'colorado' ? .7 : 1.6)) return; const n = b + d; r.toWorld(s, n * side, o); const v = c.veg[t], h = v[1] * sc * (.65 + R() * .7); y += r.at(r.yb, s) - h * .03; L.push({ s, x: o.x, y, z: o.z, h, t: v[0], f: R() < .5 ? -1 : 1, tint: .75 + R() * .5, v: c.overcast ? 1 : this.vis(o.x, y + h * .6, o.z), d }); };
    const dens = this.q.veg;
    for (let s = S0 + 5; s < r.s1 - 40; s += 2) for (const side of [-1, 1]) {
      const z = side * 31;
      if (id === 'colorado') { const p = sm(-.1, .7, noise(s / 30, z)); if (R() < p * .8) add(s, side, 4 + R() * 9, R() < .55 ? 0 : 1, 1); if (R() < p * .5) add(s, side, 3 + R() * 24, 2, 1); if (R() < .3) add(s, side, 25 + R() * 60, 2, 1); if (R() < p * .02) add(s, side, 9 + R() * 6, 3, 1); }
      else if (id === 'ganga') { const n1 = noise(s / 120, side * 40), be = 6 + 17 * sm(-.1, .8, n1); let k = 4.8 * dens + R(); while (k-- > 1) { const u = R(), d = be + 4 + u ** 1.6 * 190; if (fbm(s / 40, d / 40 + z) < -.3) continue; add(s + R() * 2, side, d, R() < .42 ? 0 : R() < .6 ? 2 : 1, d < be + 12 ? .6 : 1); } if (R() < .65) add(s, side, be - 1 + R() * 8, 3, .9); }
      else { const be = 5 + 7 * (noise(s / 90, side * 40) + 1); let k = 4.2 * dens + R(); while (k-- > 1) { const d = be + 7 + R() ** 1.9 * 170; add(s + R() * 2, side, d, R() < .55 ? 0 : 1, .75 + .45 * R()); } for (let i = 0; i < 2; i++) if (R() < .85) add(s + R() * 2, side, be + 1 + R() * 11, R() < .5 ? 2 : 0, R() < .5 ? .9 : .4); if (R() < .9) add(s, side, 3 + R() * be, 3, 1); }
    }
    L.sort((a, b) => a.s - b.s);
    const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); G.setIndex([0, 1, 2, 0, 2, 3]); const max = this.vmax = 5200; this.vA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.vB = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); G.setAttribute('aA', this.vA); G.setAttribute('aB', this.vB); G.instanceCount = 0; this.vG = G;
    const m = mat({ uniforms: { tV: { value: this.tVeg }, tN: { value: this.tVegN }, kV: { value: v3(id === 'congo' ? [.62, .8, .45] : id === 'ganga' ? [.85, .95, .62] : [1.05, 1.05, .85]) } }, side: THREE.DoubleSide,
      vertexShader: `in vec4 aA,aB; out vec2 vU; out vec3 P,vR; out vec3 vI; void main(){ vec3 b=aA.xyz; float h=aA.w; vec3 d=uCam-b; vec3 r=normalize(vec3(d.z,0,-d.x)+1e-4); vR=r*sign(aB.y); vec3 p=b+r*position.x*h+vec3(0,position.y*h,0); float w=position.y*position.y*h*.018; p.x+=sin(uTime*1.1+b.x*.3+position.y*3.)*w; p.z+=cos(uTime*.9+b.z*.3)*w; P=p; float t=aB.x; vec2 q=vec2(position.x*sign(aB.y)+.5,position.y); vU=(q*.985+.0075+vec2(mod(t,2.),1.-floor(t/2.)))*.5; vI=vec3(aB.z,aB.w,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `in vec2 vU; in vec3 P,vR,vI; uniform sampler2D tV,tN; uniform vec3 kV; void main(){ vec4 t=texture(tV,vU); vec2 dx=dFdx(vU)*1024.,dy=dFdy(vU)*1024.; float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); if(t.a*(1.+lod*.28)<.42)discard;
        vec3 q=texture(tN,vU).xyz*2.-1.; vec3 F=normalize(cross(vR,vec3(0,1,0))); if(dot(F,uCam-P)<0.)F=-F; vec3 n=normalize(vR*q.x+vec3(0,1,0)*(q.y+.35)+F*max(q.z,.1)); vec3 al=t.rgb*kV*vI.x; float dn=dot(n,uSun); vec3 V=normalize(P-uCam);
        float tr=pow(max(dot(V,uSun),0.),4.)*.6+.25*max(-dn,0.); float ao=mix(.45,1.,smoothstep(0.,.55,vI.z)); vec3 c=al*1.35*(uSunC*(max(dn,0.)*.85+tr*vec3(1.1,1.2,.5))*vI.y+hemi(n)*ao); outC=vec4(fog(c,P),1.); }` });
    const v = this.veg = new THREE.Mesh(G, m); v.frustumCulled = false; this.group.add(v);
  }
  _bridge() { // the footbridge that marks the end of the Rishikesh run
    const r = this.r, s = this.cfg.bridge, a = r.toWorld(s, -r.bank(-1, s) - 16), b = r.toWorld(s, r.bank(1, s) + 16), y = r.at(r.yb, s) + 17, A = new THREE.Vector3(a.x, y, a.z), B = new THREE.Vector3(b.x, y, b.z), L = A.distanceTo(B), g = [];
    const box = (w, h, d, p, ax) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ax); m.position.copy(p); this.brG.add(m); return m; }; this.brG = new THREE.Group(); this.group.add(this.brG); const steel = plain([.32, .3, .27]), conc = plain([.62, .55, .45]);
    const dir = B.clone().sub(A).normalize(), yaw = Math.atan2(-dir.z, dir.x), mid = A.clone().lerp(B, .5), rt = new THREE.Vector3(-dir.z, 0, dir.x);
    box(L, .35, 2.2, mid, steel).rotation.y = yaw; for (const e of [A, B]) for (const k of [-1, 1]) { box(1.1, 34, 1.1, e.clone().addScaledVector(rt, k * 1.8).add(new THREE.Vector3(0, -5, 0)), conc).rotation.y = yaw; box(1.6, .6, 5, e.clone().setY(y + 11.5), conc).rotation.y = yaw; }
    for (const k of [-1, 1]) { const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(A.clone().lerp(B, t).addScaledVector(rt, k * 1.3).add(new THREE.Vector3(0, 1.4 + 10 * (2 * t - 1) ** 2, 0))); } this.brG.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .09, 5), steel)); for (let i = 1; i < 44; i++) { const t = i / 44, h = 1.4 + 10 * (2 * t - 1) ** 2, p = A.clone().lerp(B, t).addScaledVector(rt, k * 1.3); p.y += h / 2; box(.05, h, .05, p, steel); } }
  }
  update(s, cam) { // refill instance buffers as the raft moves
    if (Math.abs(s - this.last) < 5) return; this.last = s; this.wy = cam.y; const V = this.q.view, cnt = this.rockMesh.map(a => a.map(() => 0));
    for (const k of this.rk) { if (k.s < s - 90) continue; if (k.s > s + V * .8) break; const d = Math.hypot(k.x - cam.x, k.z - cam.z) / Math.max(.6, k.rad); if (d > 330) continue; const l = d < 11 ? 0 : d < 48 ? 1 : 2, I = this.rockMesh[k.k][l], i = cnt[k.k][l]; if (i >= I.instanceMatrix.count) continue; cnt[k.k][l]++; I.setMatrixAt(i, k.m); I.userData.a.setXYZ(i, k.vis, k.wy, k.t); }
    this.rockMesh.forEach((a, i) => a.forEach((I, l) => { I.count = cnt[i][l]; I.instanceMatrix.needsUpdate = true; I.userData.a.needsUpdate = true; }));
    let n = 0; const A = this.vA.array, B = this.vB.array; for (const k of this.vg) { if (k.s < s - 110) continue; if (k.s > s + V || n >= this.vmax) break; const o = n * 4; A[o] = k.x; A[o + 1] = k.y; A[o + 2] = k.z; A[o + 3] = k.h; B[o] = k.t; B[o + 1] = k.f; B[o + 2] = k.tint; B[o + 3] = k.v; n++; } this.vG.instanceCount = n; this.vA.needsUpdate = this.vB.needsUpdate = true;
  }
}
export const plain = c => mat({ uniforms: { k: { value: v3(c) } }, vertexShader: `out vec3 P,N; void main(){ vec4 w=modelMatrix*vec4(position,1.); P=w.xyz; N=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `in vec3 P,N; uniform vec3 k; void main(){ vec3 n=normalize(N); outC=vec4(fog(k*(.75+.4*vnoise(P.xy*2.))*(uSunC*max(dot(n,uSun),0.)+hemi(n)),P),1.); }` });
const tick = () => new Promise(r => setTimeout(r));
