// ─────────────────────────────────────────────────────────────────────────────
// Sky (physically based Sky shader), sun / moon light, hemisphere light, fog,
// stars and instanced billboard clouds, for four times of day and three
// weather presets.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { fbm } from './terrain.js';

export const TIMES = {
  dawn: { label: 'Dawn', elev: 6, az: 95, turbidity: 6, rayleigh: 2.2, exposure: 0.42, fog: '#c8b8a8', sun: '#ffd2a6', sunI: 2.4, hemiI: 0.7, night: 0.45, cloudLit: '#ffe4cc', cloudShade: '#8c8aa0' },
  noon: { label: 'Midday', elev: 58, az: 160, turbidity: 2.5, rayleigh: 1, exposure: 0.5, fog: '#b9cde2', sun: '#fff5e6', sunI: 3.2, hemiI: 1.0, night: 0, cloudLit: '#ffffff', cloudShade: '#a9b3c2' },
  sunset: { label: 'Sunset', elev: 3.5, az: 262, turbidity: 9, rayleigh: 3, exposure: 0.48, fog: '#d39a7a', sun: '#ffa060', sunI: 2.4, hemiI: 0.6, night: 0.6, cloudLit: '#ffbb88', cloudShade: '#6c5a70' },
  night: { label: 'Night', elev: -14, az: 220, turbidity: 2, rayleigh: 0.4, exposure: 0.5, fog: '#0d1626', sun: '#9fb4e0', sunI: 0.45, hemiI: 0.25, night: 1, cloudLit: '#3a4458', cloudShade: '#141a26', moon: true },
};
export const WEATHER = {
  clear: { label: 'Clear', clouds: 25, base: 2200, fogFar: 60000 },
  scattered: { label: 'Scattered', clouds: 140, base: 1500, fogFar: 42000 },
  overcast: { label: 'Cloudy', clouds: 420, base: 900, fogFar: 22000 },
};

// r188's Sky dropped the gamma curve that older versions applied to the result. The exposures and light
// levels above are tuned for that softer range, so put it back (without it, noon washes out).
function createSky() {
  const sky = new Sky();
  sky.material.fragmentShader = sky.material.fragmentShader.replace(
    'gl_FragColor = vec4( texColor, 1.0 );',
    'gl_FragColor = vec4( pow( max( texColor, vec3( 0.0 ) ), vec3( 1.0 / 2.4 ) ), 1.0 );');
  return sky;
}

export function buildSky(scene, renderer, timeId, weatherId) {
  const T = TIMES[timeId], W = WEATHER[weatherId];
  const sky = createSky();
  sky.scale.setScalar(100000); // corners stay inside the camera far plane (150 km)
  const u = sky.material.uniforms;
  u.rayleigh.value = T.rayleigh;
  u.mieCoefficient.value = 0.005 * (T.turbidity / 2); // r188 folds turbidity into this
  u.cloudCoverage.value = 0; // r188's sky paints its own clouds; we have real ones
  u.mieDirectionalG.value = 0.8;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - T.elev), THREE.MathUtils.degToRad(T.az));
  u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  renderer.toneMappingExposure = T.exposure;

  // Environment map from the sky for reflections on paint and glass.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = createSky();
  envSky.scale.setScalar(1000);
  Object.assign(envSky.material.uniforms.sunPosition.value, sunDir);
  for (const k of ['rayleigh', 'mieCoefficient', 'mieDirectionalG', 'cloudCoverage']) envSky.material.uniforms[k].value = u[k].value;
  if (T.moon) envSky.material.uniforms.sunPosition.value.set(0, 0.2, -1);
  envScene.add(envSky);
  const envTarget = pmrem.fromScene(envScene, 0, 1, 2000);
  scene.environment = envTarget.texture;
  pmrem.dispose();
  envSky.dispose();
  scene.environmentIntensity = T.moon ? 0.15 : 0.8;

  scene.fog = new THREE.Fog(T.fog, 1500, W.fogFar);
  scene.background = new THREE.Color(T.fog);

  // Lights: the sun (or moon) casts shadows in a box that follows the aircraft.
  const lightDir = T.moon ? new THREE.Vector3(-0.4, 0.6, 0.5).normalize() : sunDir.clone();
  const sun = new THREE.DirectionalLight(T.sun, T.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(T.moon ? '#4a5a80' : '#c6d8f0', T.moon ? '#101418' : '#5a5040', T.hemiI);
  scene.add(hemi);

  // Stars at night
  if (T.night > 0.5) {
    const n = 2500, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection();
      v.y = Math.abs(v.y) + 0.02;
      v.normalize().multiplyScalar(90000);
      p.set([v.x, v.y, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
    stars.name = 'stars';
    scene.add(stars);
  }

  const clouds = buildClouds(W, T);
  scene.add(clouds.mesh);

  return {
    sky, sun, hemi, T, W, clouds,
    /** Free the GPU memory when another time of day or weather replaces this one. */
    dispose() {
      sky.dispose();
      sun.dispose();
      envTarget.dispose();
      const stars = this.stars;
      if (stars) { stars.geometry.dispose(); stars.material.dispose(); }
      clouds.mesh.geometry.dispose();
      clouds.mesh.material.uniforms.map.value.dispose();
      clouds.mesh.material.dispose();
    },
    stars: scene.getObjectByName('stars'),
    /** Keep the shadow box and sky centred on the camera / aircraft. */
    follow(target, cam, size) {
      sun.position.copy(target).addScaledVector(lightDir, 2000);
      sun.target.position.copy(target);
      const c = sun.shadow.camera;
      if (c.right !== size) {
        c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 100; c.far = 4000;
        c.updateProjectionMatrix();
      }
      sky.position.copy(cam);
      const stars = scene.getObjectByName('stars');
      if (stars) stars.position.copy(cam);
      clouds.mesh.material.uniforms.fogFar.value = scene.fog.far;
    },
  };
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const dx = (x - 64) / 64, dy = (y - 64) / 64;
    const r = Math.sqrt(dx * dx + dy * dy);
    const n = 0.5 + 0.5 * fbm(x / 18 + 3, y / 18 - 1, 4);
    const a = Math.max(0, 1 - r) ** 1.5 * (0.55 + 0.75 * n);
    const o = (y * 128 + x) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
    img.data[o + 3] = Math.min(255, a * 255);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

function buildClouds(W, T) {
  const r = (() => { let s = 99; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); })();
  const offsets = [], scales = [], shades = [], rots = [];
  for (let c = 0; c < W.clouds; c++) {
    const cx = (r() - 0.5) * 60000 + 6000, cz = (r() - 0.5) * 60000 - 4000;
    const cy = W.base + r() * 500;
    const size = 250 + r() * 700;
    const puffs = 8 + Math.floor(r() * 10);
    for (let i = 0; i < puffs; i++) {
      const dy = r() * size * 0.35;
      offsets.push(cx + (r() - 0.5) * size * 2.2, cy + dy, cz + (r() - 0.5) * size * 1.6);
      scales.push(size * (0.45 + r() * 0.5));
      shades.push(Math.min(1, 0.25 + dy / (size * 0.35) * 0.75 + r() * 0.15));
      rots.push(r() * Math.PI * 2);
    }
  }
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  geo.setAttribute('offset', new THREE.InstancedBufferAttribute(new Float32Array(offsets), 3));
  geo.setAttribute('scale', new THREE.InstancedBufferAttribute(new Float32Array(scales), 1));
  geo.setAttribute('shade', new THREE.InstancedBufferAttribute(new Float32Array(shades), 1));
  geo.setAttribute('rot', new THREE.InstancedBufferAttribute(new Float32Array(rots), 1));
  geo.instanceCount = scales.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: cloudTexture() }, lit: { value: new THREE.Color(T.cloudLit) }, shade: { value: new THREE.Color(T.cloudShade) },
      fogColor: { value: new THREE.Color(T.fog) }, fogFar: { value: W.fogFar },
    },
    vertexShader: `
      attribute vec3 offset; attribute float scale; attribute float shade; attribute float rot;
      varying vec2 vUv; varying float vShade; varying float vFog; varying float vFade;
      uniform float fogFar;
      void main() {
        vUv = uv; vShade = shade;
        vec4 mv = modelViewMatrix * vec4(offset, 1.0);
        float c = cos(rot), s = sin(rot);
        mv.xy += mat2(c, -s, s, c) * position.xy * scale;
        float d = -mv.z;
        vFog = smoothstep(fogFar * 0.15, fogFar, d);
        vFade = smoothstep(scale * 0.15, scale * 0.9, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 lit, shade, fogColor;
      varying vec2 vUv; varying float vShade; varying float vFog; varying float vFade;
      void main() {
        float a = texture2D(map, vUv).a * vFade * 0.85;
        if (a < 0.01) discard;
        vec3 col = mix(shade, lit, vShade);
        col = mix(col, fogColor, vFog);
        gl_FragColor = vec4(col, a * (1.0 - vFog * 0.7));
      }`,
    transparent: true, depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return { mesh };
}
