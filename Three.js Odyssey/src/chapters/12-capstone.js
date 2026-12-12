export const meta = {
  title: 'Capstone: Your Turn',
  blurb: `
<p class="lead">A clean starter scene with a floor, one light and one object. Everything from the previous chapters is available through <code>ctx</code>. The rest is yours.</p>
<h3>Challenges, roughly in order of difficulty</h3>
<ol>
  <li><b>Lamp.</b> Add a <code>PointLight</code> inside a small emissive sphere. Make it float in a circle.</li>
  <li><b>Rain.</b> 5,000 <code>Points</code> falling; reset each one to the top when y &lt; 0. (Chapter 7.)</li>
  <li><b>Clicker.</b> Raycast the floor; spawn a random geometry where you click. (Chapters 2 and 6.)</li>
  <li><b>Robot arm.</b> Three nested groups, each rotated by a GUI slider. (Chapter 5.)</li>
  <li><b>Breathing shader.</b> A <code>ShaderMaterial</code> sphere whose vertices pulse along their normals. (Chapter 8.)</li>
  <li><b>Hero shot.</b> Neon + bloom + instanced floor tiles that light up near the mouse. (Chapters 6, 9, 10.)</li>
</ol>
<h3>Taking it out of the sandbox</h3>
<p>To build a real project: <code>npm create vite@latest</code>, then <code>npm i three</code>, then copy the ten lines from <code>src/main.js</code> that make the renderer, camera and loop. Any chapter's <code>setup</code> function drops straight in.</p>
<h3>Where to go next</h3>
<ul>
  <li><a href="https://threejs.org/manual/" target="_blank">The official manual</a>: the single best free resource. Read it start to finish.</li>
  <li><a href="https://threejs.org/examples/" target="_blank">The examples gallery</a>: every effect you've ever seen, with source.</li>
  <li><a href="https://threejs-journey.com/" target="_blank">Three.js Journey</a> (paid course by Bruno Simon; the galaxy chapter here is a homage to it).</li>
  <li><a href="https://discoverthreejs.com/" target="_blank">Discover three.js</a>: free book, strong on project structure.</li>
  <li><a href="https://thebookofshaders.com/" target="_blank">The Book of Shaders</a> for GLSL.</li>
  <li><a href="https://docs.pmnd.rs/react-three-fiber" target="_blank">React Three Fiber</a> if you live in React; <a href="https://threlte.xyz/" target="_blank">Threlte</a> for Svelte.</li>
  <li>Physics: <a href="https://rapier.rs/" target="_blank">Rapier</a> or <a href="https://pmndrs.github.io/cannon-es/" target="_blank">cannon-es</a>. Models: Blender → glTF → <code>GLTFLoader</code>.</li>
</ul>
<p>Go make something nobody asked for.</p>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, envMap, listen, canvas } = ctx;
  camera.position.set(4, 3, 6);
  scene.background = new THREE.Color(0x0f1220);
  scene.environment = envMap;

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x1b2135, roughness: 0.8 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // One object. Replace me.
  const hero = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.7, 0.25, 160, 24),
    new THREE.MeshStandardMaterial({ color: 0x7c9cff, metalness: 0.6, roughness: 0.25 })
  );
  hero.position.y = 1.3;
  hero.castShadow = true;
  scene.add(hero);

  // Lights
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(5, 8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, new THREE.AmbientLight(0xffffff, 0.2));

  // GUI
  const params = { speed: 0.6 };
  gui.add(params, 'speed', 0, 3, 0.1);

  // Example of a pointer listener that is cleaned up automatically.
  listen(canvas, 'dblclick', () => hero.material.color.setHSL(Math.random(), 0.7, 0.6));

  return {
    update(t, dt) {
      hero.rotation.y += dt * params.speed;
    },
  };
}
