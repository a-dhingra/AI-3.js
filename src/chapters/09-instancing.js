export const meta = {
  title: 'Instancing: 20,000 Things',
  blurb: `
<p class="lead">Twenty thousand animated cubes in a single draw call. The GPU is bored. This is how you render forests, crowds and data visualisations without melting the frame rate.</p>
<h3>The problem</h3>
<p>Each <code>Mesh</code> you add costs a draw call. A few hundred is fine. Ten thousand and your JavaScript thread, not the GPU, becomes the bottleneck. Check with <code>renderer.info.render.calls</code> (shown in the panel).</p>
<h3>InstancedMesh</h3>
<p>One geometry, one material, N transforms. You fill a <code>Matrix4</code> per instance with <code>setMatrixAt(i, matrix)</code> and flag <code>instanceMatrix.needsUpdate = true</code>. Optionally <code>setColorAt</code> for per-instance colour. The GPU draws all N in one go.</p>
<h3>The dummy object trick</h3>
<p>Composing a matrix from position/rotation/scale by hand is fiddly. Instead keep one throwaway <code>Object3D</code>, set its transform, call <code>updateMatrix()</code> and copy <code>dummy.matrix</code>. Allocate nothing inside the loop.</p>
<h3>When instancing isn't enough</h3>
<p>Here we update every matrix on the CPU each frame. For millions, move the animation into a vertex shader using <code>instanceMatrix</code> and a custom attribute (chapter 8 meets chapter 9).</p>
<h3>Try this</h3>
<ul>
  <li>Swap the wave for a <code>Math.hypot</code> ripple from the centre.</li>
  <li>Raycast against the InstancedMesh: the hit returns an <code>instanceId</code>. Colour that one red.</li>
  <li>Try a 200×200 grid. Watch the fps counter.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/docs/#api/en/objects/InstancedMesh" target="_blank">InstancedMesh docs</a></li>
  <li><a href="https://threejs.org/manual/#en/optimize-lots-of-objects" target="_blank">Manual: Optimising lots of objects</a></li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, renderer } = ctx;
  camera.position.set(0, 18, 26);
  scene.background = new THREE.Color(0x0b0e18);
  scene.fog = new THREE.Fog(0x0b0e18, 30, 70);

  const SIDE = 140;                     // 140 × 140 = 19,600 instances
  const COUNT = SIDE * SIDE;
  const geometry = new THREE.BoxGeometry(0.3, 1, 0.3);
  geometry.translate(0, 0.5, 0);        // pivot at the bottom so scaling y grows upward
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);   // hint: we update every frame
  scene.add(mesh);

  // Per-instance colour, set once.
  const color = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const x = i % SIDE, z = Math.floor(i / SIDE);
    color.setHSL(0.55 + (x / SIDE) * 0.3, 0.7, 0.5 + (z / SIDE) * 0.2);
    mesh.setColorAt(i, color);
  }
  mesh.instanceColor.needsUpdate = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x223355, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(10, 20, 10);
  scene.add(sun);

  const params = { amplitude: 2.5, wavelength: 8, speed: 1.2, drawCalls: 0 };
  gui.add(params, 'amplitude', 0, 6, 0.1);
  gui.add(params, 'wavelength', 2, 30, 0.5);
  gui.add(params, 'speed', 0, 4, 0.1);
  gui.add(params, 'drawCalls').listen().disable();
  gui.add(renderer.info.render, 'triangles').listen().disable();

  const dummy = new THREE.Object3D();   // reused every frame, never reallocated
  return {
    update(t) {
      const time = t * params.speed;
      for (let i = 0; i < COUNT; i++) {
        const x = (i % SIDE) - SIDE / 2, z = Math.floor(i / SIDE) - SIDE / 2;
        const d = Math.hypot(x, z);
        const h = 1 + (Math.sin(d / params.wavelength * Math.PI - time) + Math.sin(x / params.wavelength * 2 + time * 0.7)) * params.amplitude * 0.5;
        dummy.position.set(x * 0.35, 0, z * 0.35);
        dummy.scale.set(1, Math.max(0.1, h), 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      params.drawCalls = renderer.info.render.calls;
    },
  };
}
