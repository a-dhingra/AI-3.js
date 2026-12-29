import * as THREE from 'three';
// Uniforms shared by every world material, and the common lighting/fog chunk.
export const U = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uBounce: { value: new THREE.Vector3() }, uFogC: { value: new THREE.Vector3() }, uFogD: { value: .001 }, uCam: { value: new THREE.Vector3() }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector3(0, 1, 0) } };
export const COMMON = /* glsl */`
uniform float uTime,uFogD,uFlash; uniform vec3 uSun,uSunC,uAmb,uBounce,uFogC,uCam,uBolt;
vec3 hemi(vec3 n){ return mix(uBounce*(uSunC*.3+uAmb),uAmb,n.y*.5+.5); }
vec3 fog(vec3 c,vec3 p){ vec3 d=p-uCam; float l=length(d); d/=l; float f=1.-exp(-l*uFogD*exp(-max(d.y*l,0.)*.0022)); float s=pow(max(dot(d,uSun),0.),5.); return mix(c,uFogC*(.8+.2*uSunC.x/3.)+uSunC*.1*s,f); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm3(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;
export function mat(o) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o, uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: COMMON + o.vertexShader, fragmentShader: 'layout(location=0) out vec4 outC;\n' + COMMON + o.fragmentShader }); }
export const v3 = a => new THREE.Vector3(...a);
const loader = new THREE.TextureLoader();
export const loadTex = (u, { srgb = false, rep = true, aniso = 4 } = {}) => loader.loadAsync(u).then(t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; });
