export const meta = {
  title: 'Scene, Camera, Renderer',
  blurb: `
<p class="lead">Every Three.js app, no matter how fancy, is these three objects plus a loop.</p>
<h3>The trinity</h3>
<ul>
  <li><code>Scene</code> is a container. Add things to it. It's a tree (chapter 5 goes deep on that).</li>
  <li><code>PerspectiveCamera(fov, aspect, near, far)</code> is your eye. Things closer than <code>near</code> or further than <code>far</code> are not drawn.</li>
  <li><code>WebGLRenderer</code> takes a scene and a camera and paints pixels on a <code>&lt;canvas&gt;</code>.</li>
</ul>
<p>The shell already created all three for you; you receive them in <code>ctx</code>. If you want to see them built from scratch, open <code>src/main.js</code>, it's about ten lines.</p>
<h3>A Mesh = Geometry + Material</h3>
<p><code>Geometry</code> is the shape (vertices). <code>Material</code> is how its surface looks. A <code>Mesh</code> binds them and gives you <code>position</code>, <code>rotation</code> and <code>scale</code>.</p>
<h3>The render loop</h3>
<p>Nothing animates by itself. Your <code>update(t, dt)</code> runs every frame (about 60× per second). <code>t</code> is elapsed seconds, <code>dt</code> is the seconds since the last frame. Multiply speeds by <code>dt</code> and your animation runs at the same pace on a 30 Hz or 144 Hz screen.</p>
<h3>Try this</h3>
<ul>
  <li>Swap <code>BoxGeometry</code> for <code>SphereGeometry(1, 32, 16)</code>.</li>
  <li>Replace <code>MeshStandardMaterial</code> with <code>MeshNormalMaterial</code> and delete the lights. Why does it still look fine?</li>
  <li>Set <code>cube.position.x = Math.sin(t)</code> in update.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/fundamentals" target="_blank">Three.js manual: Fundamentals</a></li>
  <li><a href="https://threejs.org/docs/#api/en/cameras/PerspectiveCamera" target="_blank">PerspectiveCamera docs</a></li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui } = ctx;

  // The camera sits a little back and up, looking at the origin.
  camera.position.set(3, 2, 5);

  // Geometry = shape. Material = surface. Mesh = both, placed in the world.
  const geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
  const material = new THREE.MeshStandardMaterial({ color: 0x7c9cff, roughness: 0.4 });
  const cube = new THREE.Mesh(geometry, material);
  scene.add(cube);

  // Materials that react to light need lights. (MeshBasicMaterial does not.)
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(5, 8, 4);
  scene.add(sun, new THREE.AmbientLight(0xffffff, 0.3));

  // A grid helper gives your eye a sense of the ground plane.
  scene.add(new THREE.GridHelper(10, 10, 0x4a5578, 0x2a3150));

  // lil-gui: one line per knob. Bind to a plain object or directly to the mesh.
  const params = { speed: 1, wireframe: false, color: '#7c9cff' };
  gui.add(params, 'speed', 0, 5, 0.1);
  gui.add(params, 'wireframe').onChange((v) => (material.wireframe = v));
  gui.addColor(params, 'color').onChange((v) => material.color.set(v));
  gui.add(cube.scale, 'y', 0.2, 3, 0.1).name('scale y');

  return {
    update(t, dt) {
      // dt-scaled so the speed is independent of frame rate.
      cube.rotation.y += dt * params.speed;
      cube.rotation.x += dt * params.speed * 0.5;
    },
  };
}
