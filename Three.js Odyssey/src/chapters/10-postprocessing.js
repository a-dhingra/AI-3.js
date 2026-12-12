export const meta = {
  title: 'Post-processing: Bloom',
  blurb: `
<p class="lead">Neon. Instead of drawing straight to the screen, the scene is rendered to a texture and then run through a chain of full-screen image effects.</p>
<h3>EffectComposer</h3>
<p>A list of passes. <code>RenderPass</code> draws the scene into an off-screen buffer. Each following pass reads the previous result and writes a new one. <code>OutputPass</code> applies tone mapping and colour space conversion at the very end (without it your colours will look wrong).</p>
<h3>UnrealBloomPass</h3>
<p>Finds pixels brighter than <code>threshold</code>, blurs them in several octaves, and adds the blur back. Because the dark scene has only a few very bright emissive pixels, only those glow. <code>strength</code> is how much; <code>radius</code> is how far.</p>
<h3>The render hook</h3>
<p>Notice this chapter returns a <code>render()</code> function. The shell calls it instead of <code>renderer.render</code>. Also notice <code>resize()</code>: the composer owns its own buffers and must be told about size changes.</p>
<h3>Other passes worth knowing</h3>
<p><code>SSAOPass</code> (contact shadows), <code>BokehPass</code> (depth of field), <code>GlitchPass</code>, <code>FilmPass</code>, <code>SMAAPass</code> (anti-aliasing, since MSAA is lost once you render to a texture), and <code>ShaderPass</code> for your own full-screen fragment shader.</p>
<h3>Try this</h3>
<ul>
  <li>Add a <code>FilmPass</code> after bloom: <code>import</code> it in <code>src/main.js</code>, expose via <code>ctx.addons</code>.</li>
  <li>Set <code>threshold</code> to 0 and watch everything bloom.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/post-processing" target="_blank">Manual: Post-processing</a></li>
  <li><a href="https://threejs.org/examples/?q=postprocessing" target="_blank">Official post-processing examples</a></li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, renderer, controls } = ctx;
  const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = ctx.addons;
  camera.position.set(0, 2, 9);
  scene.background = new THREE.Color(0x020308);
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.5;

  // Dark, matte "world" objects that should NOT glow...
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x0a0c16, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  scene.add(floor, new THREE.GridHelper(40, 40, 0x1a2040, 0x121630));

  // ...and bright emissive objects that should. Emissive intensity > 1 pushes them over the threshold.
  const neon = [];
  const palette = [0xff2a6d, 0x05d9e8, 0xd1f7ff, 0xf9f871, 0x9d4edd];
  for (let i = 0; i < 12; i++) {
    const c = palette[i % palette.length];
    const geo = i % 2 ? new THREE.TorusGeometry(0.6, 0.06, 16, 80) : new THREE.IcosahedronGeometry(0.32, 1);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x000000, emissive: c, emissiveIntensity: 1.6, roughness: 0.4 }));
    const a = (i / 12) * Math.PI * 2;
    mesh.position.set(Math.cos(a) * 3.5, Math.sin(i * 1.7) * 1.2, Math.sin(a) * 3.5);
    mesh.userData.a = a;
    scene.add(mesh);
    neon.push(mesh);
  }
  // Light tubes
  for (let i = 0; i < 6; i++) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6, 8), new THREE.MeshBasicMaterial({ color: palette[i % palette.length] }));
    tube.position.set(Math.cos(i) * 7, 1, Math.sin(i) * 7);
    scene.add(tube);
  }
  scene.add(new THREE.AmbientLight(0xffffff, 0.3));

  // ── Composer chain: scene → bloom → output ──
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(size, 0.9, 0.25, 0.5);   // strength, radius, threshold
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const params = { enabled: true };
  gui.add(params, 'enabled').name('bloom on');
  gui.add(bloom, 'strength', 0, 3, 0.01);
  gui.add(bloom, 'radius', 0, 1.5, 0.01);
  gui.add(bloom, 'threshold', 0, 1.5, 0.01);

  return {
    update(t, dt) {
      neon.forEach((m, i) => {
        m.rotation.x += dt * 0.6; m.rotation.y += dt * 0.4;
        m.position.y = Math.sin(t * 0.8 + i) * 1.2;
      });
    },
    render() {
      if (params.enabled) composer.render();
      else renderer.render(scene, camera);
    },
    resize(w, h) { composer.setSize(w, h); },
    dispose() { composer.dispose(); },
  };
}
