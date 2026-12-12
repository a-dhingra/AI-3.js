export const meta = {
  title: 'Overture',
  blurb: `
<p class="lead">This is where you're heading. Everything on screen is built from pieces you'll learn one at a time in the chapters that follow: a custom shader ocean, physically-based crystals, thousands of particles, moving lights and fog.</p>
<h3>How to use this app</h3>
<ul>
  <li><b>Learn</b> tab explains the idea. <b>Code</b> tab shows the <i>exact</i> code running on screen.</li>
  <li>Edit the code and press <b>Run</b> (⌘/Ctrl+Enter). The scene rebuilds instantly. Errors appear at the bottom of the viewport.</li>
  <li>Drag to orbit, scroll to zoom, right-drag to pan. The panel top-right has live knobs.</li>
</ul>
<h3>Every chapter gets a <code>ctx</code></h3>
<p>The shell (<code>src/main.js</code>) creates one renderer, camera and scene and gives them to you as <code>ctx</code>. Your function builds the scene and returns an optional <code>update(t, dt)</code> hook that runs every frame. That's the whole contract.</p>
<h3>Try this</h3>
<ul>
  <li>Change <code>CRYSTALS</code> to 60 and re-run.</li>
  <li>Set the fog colour to something warm.</li>
</ul>
<p>Don't worry about understanding this one yet. Hit → to begin.</p>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, envMap } = ctx;
  camera.position.set(0, 4, 12);
  scene.background = new THREE.Color(0x05060f);
  scene.fog = new THREE.FogExp2(0x05060f, 0.03);
  scene.environment = envMap;

  // 1. A shader-driven ocean grid (chapter 8 teaches how this works)
  const oceanMat = new THREE.ShaderMaterial({
    wireframe: true,
    transparent: true,
    uniforms: { uTime: { value: 0 }, uColorA: { value: new THREE.Color('#1b3cff') }, uColorB: { value: new THREE.Color('#ff3cac') } },
    vertexShader: `
      uniform float uTime; varying float vH;
      void main() {
        vec3 p = position;
        p.z = sin(p.x * 0.6 + uTime) * 0.4 + cos(p.y * 0.8 + uTime * 1.3) * 0.3;
        vH = p.z;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColorA, uColorB; varying float vH;
      void main() { gl_FragColor = vec4(mix(uColorA, uColorB, vH * 0.9 + 0.5), 0.55); }`,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 90, 90), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -1.5;
  scene.add(ocean);

  // 2. Floating crystals (chapter 3: materials and lights)
  const CRYSTALS = 24;
  const crystals = new THREE.Group();
  const crystalGeo = new THREE.OctahedronGeometry(0.5, 0);
  for (let i = 0; i < CRYSTALS; i++) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color().setHSL(i / CRYSTALS, 0.8, 0.55),
      metalness: 0.2, roughness: 0.1, transmission: 0.6, thickness: 1,
      emissive: new THREE.Color().setHSL(i / CRYSTALS, 0.8, 0.3), emissiveIntensity: 0.6,
    });
    const m = new THREE.Mesh(crystalGeo, mat);
    const a = (i / CRYSTALS) * Math.PI * 2, r = 3 + (i % 3) * 1.6;
    m.position.set(Math.cos(a) * r, 0.5 + Math.random() * 2, Math.sin(a) * r);
    m.scale.setScalar(0.6 + Math.random());
    m.userData.phase = Math.random() * 10;
    crystals.add(m);
  }
  scene.add(crystals);

  // 3. The centrepiece
  const knot = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1, 0.32, 220, 32),
    new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.12 })
  );
  knot.position.y = 1.2;
  scene.add(knot);

  // 4. Drifting particles (chapter 7)
  const N = 3000;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) pos[i] = (Math.random() - 0.5) * 40;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.06, color: 0x9bb4ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(particles);

  // 5. Lights: two coloured points that orbit, plus a dim ambient
  scene.add(new THREE.AmbientLight(0x404060, 0.5));
  const lightA = new THREE.PointLight(0xff3cac, 60, 30);
  const lightB = new THREE.PointLight(0x1b9cff, 60, 30);
  scene.add(lightA, lightB);

  const params = { speed: 1, waveColorA: '#1b3cff', waveColorB: '#ff3cac', autoRotate: true };
  gui.add(params, 'speed', 0, 3, 0.01);
  gui.addColor(params, 'waveColorA').onChange((v) => oceanMat.uniforms.uColorA.value.set(v));
  gui.addColor(params, 'waveColorB').onChange((v) => oceanMat.uniforms.uColorB.value.set(v));
  gui.add(params, 'autoRotate');

  return {
    update(t, dt) {
      const time = t * params.speed;
      oceanMat.uniforms.uTime.value = time;
      knot.rotation.y = time * 0.3;
      knot.rotation.x = Math.sin(time * 0.2) * 0.4;
      crystals.children.forEach((c) => {
        c.position.y = 0.8 + Math.sin(time + c.userData.phase) * 0.5;
        c.rotation.y += dt * 0.6; c.rotation.x += dt * 0.3;
      });
      lightA.position.set(Math.cos(time) * 5, 2.5, Math.sin(time) * 5);
      lightB.position.set(Math.cos(time + Math.PI) * 5, 1.5, Math.sin(time + Math.PI) * 5);
      particles.rotation.y = time * 0.02;
      ctx.controls.autoRotate = params.autoRotate;
      ctx.controls.autoRotateSpeed = 0.6;
    },
  };
}
