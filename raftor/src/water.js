import * as THREE from 'three';
import { mat, loadTex, v3 } from './gfx.js';
import { S0, DS, NN, CHOP, PULSE } from './river.js';
const f = x => { const s = x.toFixed(4); return x < 0 ? `(${s})` : s; };
export async function makeWater(river, world, q, cube) {
  const c = river.cfg, NS = river.NS, half = THREE.DataUtils.toHalfFloat;
  const tex = (a, comps) => { const h = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) h[i] = half(a[i]); const t = new THREE.DataTexture(h, NN, NS, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const B = new Float32Array(river.B); const tA = tex(river.A), tB = tex(B);
  const vw = 48, vh = Math.floor(NS / 5), vis = new Uint8Array(vw * vh * 4); for (let i = 0; i < vh; i++) for (let j = 0; j < vw; j++) { const s = S0 + (i + .5) / vh * NS * DS, n = (-1 + 2 * (j + .5) / vw) * river.W, o = (i * vw + j) * 4; vis[o] = 255 * world.waterVis(s, n); vis[o + 1] = 255 * Math.max(0, Math.min(1, (river.bank(Math.sign(n) || 1, s) - Math.abs(n)) / 8)); }
  const tV = new THREE.DataTexture(vis, vw, vh); tV.minFilter = tV.magFilter = THREE.LinearFilter; tV.needsUpdate = true;
  const pd = new Float32Array(river.n * 4), per = 2048, rows = Math.ceil(river.n / per), PD = new Float32Array(per * rows * 4); for (let i = 0; i < river.n; i++) { pd[0] = 0; PD[i * 4] = river.px[i]; PD[i * 4 + 1] = river.yb[i]; PD[i * 4 + 2] = river.pz[i]; PD[i * 4 + 3] = river.th[i]; } const tP = new THREE.DataTexture(PD, per, rows, THREE.RGBAFormat, THREE.FloatType); tP.needsUpdate = true;
  const [tF, tR] = await Promise.all([loadTex('textures/foam.webp', { aniso: q.aniso }), loadTex('textures/ripple.webp', { aniso: q.aniso })]);
  // grid concentrated around the raft: x = row offset (m), y = -1..1 lateral parameter
  const so = []; let d = .28; for (let x = 0; x < 640; x += d) { so.push(x); d *= q.low ? 1.043 : 1.03; } const back = []; d = .3; for (let x = .3; x < 95; x += d) { back.push(-x); d *= 1.09; } const S = [...back.reverse(), ...so], K = q.low ? 72 : 110, pos = new Float32Array(S.length * K * 3); let o = 0; for (const s of S) for (let k = 0; k < K; k++) { pos[o++] = s; pos[o++] = k / (K - 1) * 2 - 1; pos[o++] = 0; }
  const ix = []; for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < K - 1; k++) { const a = i * K + k, b = a + K; ix.push(a, a + 1, b, a + 1, b + 1, b); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setIndex(ix);
  const ch = CHOP.map(([a, b, w, p, m]) => `{float p=dot(sn,vec2(${f(a)},${f(b)}))-${f(w)}*t+${f(p)};h+=${f(m)}*sin(p);g+=vec2(${f(a)},${f(b)})*${f(m)}*cos(p);}`).join('');
  const uniforms = { tA: { value: tA }, tB: { value: tB }, tV: { value: tV }, tP: { value: tP }, tF: { value: tF }, tR: { value: tR }, tE: { value: cube }, uSN: { value: new THREE.Vector2() }, uT: { value: 0 }, uRaft: { value: new THREE.Matrix4() }, uIn: { value: 1 }, kW: { value: v3(c.water) }, kS: { value: v3(c.scatter) }, uUnder: { value: 0 }, uRel: { value: new THREE.Vector2() }, uPud: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 9, 0)) }, kB: { value: v3(c.bed) } };
  const m = mat({ uniforms, defines: { ...(q.low ? { LOW: 1 } : {}), ...(c.rain ? { RAIN: 1 } : {}) }, side: THREE.DoubleSide,
    vertexShader: `uniform sampler2D tA,tB,tP; uniform vec2 uSN; uniform float uT; out vec3 P; out vec2 sn,vG; out float vTh,vCr;
    vec4 path(float s){ float x=s-${f(S0)}; int i=int(floor(x)); vec4 a=texelFetch(tP,ivec2(i%${per},i/${per}),0); i++; vec4 b=texelFetch(tP,ivec2(i%${per},i/${per}),0); return mix(a,b,fract(x)); }
    void main(){ float s=clamp(uSN.x+position.x,${f(S0 + 2)},${f(river.s1 - 4)}),u=position.y,W=${f(river.W - .2)}; float e=u<0.?W+uSN.y:W-uSN.y; float a=abs(u); float n=uSN.y+sign(u)*e*(.2*a+.8*pow(a,2.6)); sn=vec2(s,n);
      vec2 uv=vec2((n+${f(river.W)})/${f(river.dn)}+.5,(s-${f(S0)})/${f(DS)}+.5)/vec2(${f(NN)},${f(NS)}); vec4 A=textureLod(tA,uv,0.); float t=uT; float ps=${f(PULSE[1])}*t+${f(PULSE[2])}*s+${f(PULSE[3])}*n; float w=A.y*(1.+${f(PULSE[0])}*sin(ps)); float h=0.; vec2 g=vec2(0); ${ch}
      vec4 q=path(s); float y=q.y+A.x+w+A.w*h; float near=smoothstep(26.,3.,length(position.x))*smoothstep(12.,2.,abs(n-uSN.y));
      y+=near*A.z*A.z*.1*(vnoise(sn*2.3-vec2(t*2.6,0.))+vnoise(sn*5.1-vec2(t*3.7,t))-1.); // churn near the raft
      P=vec3(q.x-sin(q.w)*n,y,q.z+cos(q.w)*n); vG=g*A.w; vTh=q.w; vCr=A.x+w; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
    fragmentShader: `in vec3 P; in vec2 sn,vG; in float vTh,vCr; uniform sampler2D tA,tB,tV,tF,tR; uniform samplerCube tE; uniform float uT,uIn,uUnder; uniform mat4 uRaft; uniform vec3 kW,kS,kB; uniform vec2 uRel; uniform vec4 uPud[6];
    #ifdef RAIN
    vec2 rings(vec2 p,float t){ vec2 i=floor(p),f=fract(p)-.5; float h=hash(i),a=fract(t+h*7.); vec2 c=(vec2(hash(i+3.7+floor(t+h*7.)),hash(i+9.1+floor(t+h*7.)))-.5)*.5; vec2 d=f-c; float l=length(d),w=(l-a*.32)*24.; return d/max(l,.01)*sin(w)*exp(-w*w*.35)*(1.-a); }
    #endif
    void main(){ vec3 lp=(uRaft*vec4(P,1.)).xyz; if(uIn>.5&&lp.y>-.2+.36*pow(clamp((-lp.z-.55)/.87,0.,1.),2.)&&lp.y<.75){ vec2 r=abs(lp.xz)/vec2(.7,1.5); if(pow(r.x,4.)+pow(r.y,4.)<1.)discard; }
      vec2 uv=vec2((sn.y+${f(river.W)})/${f(river.dn)}+.5,(sn.x-${f(S0)})/${f(DS)}+.5)/vec2(${f(NN)},${f(NS)}); vec4 A=texture(tA,uv),B=texture(tB,uv); vec2 vb=texture(tV,vec2((sn.y/${f(river.W)}+1.)*.5,(sn.x-${f(S0)})/${f(NS * DS)})).rg; float vis=vb.r;
      vec3 V=uCam-P; float dist=length(V); V/=dist; float T2=uT*.8; float p0=fract(T2),p1=fract(T2+.5),wt=abs(p0*2.-1.); vec2 vel=B.zw/.8; vec2 a0=sn-vel*(p0-.5),a1=sn-vel*(p1-.5)+vec2(3.7,1.9);
      // rougher water is choppier; ripples ride with the current
      float rough=clamp(.28+A.w*1.7,0.,1.2), fd=1./(1.+dist*.028); vec3 r=mix(texture(tR,a0*.17),texture(tR,a1*.17),wt).xyz-.5;
      #ifndef LOW
      r+=(mix(texture(tR,a0*.53+.3),texture(tR,a1*.53+.3),wt).xyz-.5)*.75; r+=(texture(tR,a0*vec2(.06,.09)+vec2(-uT*.03,.2)).xyz-.5)*.8;
      #else
      r*=1.35;
      #endif
      vec2 g=B.xy+vG+r.xy*rough*1.45*mix(.35,1.,fd);
      #ifdef RAIN
      if(dist<16.){ float k=smoothstep(16.,5.,dist); g+=(rings(sn*2.1,uT*1.7)+rings(sn*3.7+5.3,uT*2.1))*.5*k*(1.-min(A.z,1.)*.7); }
      #endif
      float fo=A.z; fo+=smoothstep(.55,1.5,vCr)*.22; float hull=0., ao=1.;
      if(uIn>.5&&dist<34.&&abs(lp.y)<1.6){ // what the raft and paddle do to the water around them
        vec2 q=lp.xz, e2=abs(q)/vec2(.93,1.72); float e=(pow(pow(e2.x,4.)+pow(e2.y,4.),.25)-1.)*1.1, sp=length(uRel); vec2 rd=uRel/max(sp,.05); float al=dot(q,rd),ac=dot(q,vec2(-rd.y,rd.x)), k=min(sp*.34,1.);
        ao=1.-.62*exp(-max(e,0.)*3.2); hull=exp(-e*e*16.)*(.3+k)+smoothstep(.4,1.6,al)*exp(-max(al-1.,0.)*.42)*exp(-pow((abs(ac)-(.72+.16*max(al,0.)))*2.4,2.))*k*1.1; fo+=hull*.75;
        if(dist<13.)for(int i=0;i<6;i++){ vec4 u=uPud[i]; if(u.z>3.)continue; vec2 d=P.xz-u.xy; float l=length(d),R=.12+u.z*.42,f=(1.-u.z/3.)*u.w; if(l>R+.6)continue; g+=vec2(d.x*cos(vTh)+d.y*sin(vTh),-d.x*sin(vTh)+d.y*cos(vTh))/max(l,.05)*sin((l-R)*17.)*exp(-pow((l-R)*5.,2.))*.42*f; fo+=exp(-l*l*(14.-u.z*4.))*.6*f*f; } }
      vec3 F=mix(texture(tF,a0*vec2(.085,.135)),texture(tF,a1*vec2(.085,.135)),wt).rgb;
      #ifndef LOW
      vec3 F2=mix(texture(tF,a0*.37+.5),texture(tF,a1*.37+.5),wt).rgb; float la=F.g*.55+F2.g*.45, ph=F.r*.45+F2.r*.55;
      #else
      vec3 F2=dist<45.?textureLod(tF,a0*.41+.5,log2(1.+dist*.5)).rgb:F; float la=F.g*.6+F2.g*.4, ph=F.r*.5+F2.r*.5;
      #endif
      la=mix(la,F.b,.25); float cov=min(fo*1.15,.95)*(.68+.62*vnoise(sn*vec2(.32,.55)-vec2(uT*1.1,0.))); float m=smoothstep(1.02-cov,1.38-cov,la+ph*.38); m*=smoothstep(0.,.07,fo); m=mix(m,clamp(fo*fo*.95,0.,.8),smoothstep(60.,260.,dist));
      vec2 fg=g+(vec2(F.b,ph)-.5)*1.9*m; float cs=cos(vTh),sn_=sin(vTh); vec3 Tn=vec3(cs,0,sn_),Rn=vec3(-sn_,0,cs); vec3 N=normalize(vec3(0,1,0)-Tn*g.x-Rn*g.y), Nf=normalize(vec3(0,1,0)-Tn*fg.x-Rn*fg.y); if(!gl_FrontFacing&&uUnder>.5){N=-N;}
      float nv=max(dot(N,V),.02), fr=.02+.98*pow(1.-nv,5.)*(1.-.4*rough); vec3 R=reflect(-V,N); R.y=abs(R.y)+.05; float lod=1.1+rough*1.9+min(dist*.012,1.6);
      #ifdef LOW
      lod+=.7;
      #endif
       vec3 env=min(textureLod(tE,R,lod).rgb,vec3(4.)); 
      #ifndef LOW
      env=mix(env,textureLod(tE,normalize(R+vec3(0,.35,0)),4.6).rgb,.3+.3*rough);
      #endif
      
      vec3 L=uSunC*vis; float ndl=max(dot(N,uSun),0.); float back=pow(max(dot(-V,normalize(uSun+N*.35)),0.),3.); float cr=smoothstep(-.3,1.5,vCr);
      vec3 body=kW*(L*.32*(.4+ndl)+uAmb*.85)+kS*(L*(.09*cr+back*(.14+.85*cr))+uAmb*.3*cr);
      float sh0=(1.-smoothstep(.02,.62,vb.g+(la-.5)*.12))*smoothstep(.12,.55,nv); body=mix(body,kB*(.55+.75*ph)*(L*.4*(.5+ndl)+uAmb*.7),sh0*.72); // the bed shows through near the banks
      body=mix(body,kS*(L*.35+uAmb*.6),clamp(fo*.55,0.,.6)); // aerated water glows
      vec3 H=normalize(V+uSun); float nh=max(dot(N,H),0.), tight=mix(1.,.3,smoothstep(12.,120.,dist)); float sp=(pow(nh,300.*tight)*5.*tight+pow(nh,46.)*.2)*fr*12.; vec3 c=mix(body,env,fr)+L*min(sp,5.)*(1.-m)*(.35+.65*vis); c+=vec3(.75,.88,1.1)*uFlash*pow(max(dot(R,uBolt),0.),24.)*2.2;
      float sh=.26+.86*smoothstep(.16,.86,ph*.6+la*.4)+.18*F.b; vec3 foam=vec3(.82,.85,.85)*sh*(L*(.13+.44*max(dot(Nf,uSun),0.)+.2*back)+uAmb*(.38+.32*Nf.y)); foam=mix(foam,foam*(kS*1.6+.45),.2+.35*(1.-m)); c=mix(c,foam,m*.96);
      c*=ao; outC=vec4(fog(c,P),1.); }` });
  const mesh = new THREE.Mesh(G, m); mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh;
}
