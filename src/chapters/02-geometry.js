export const meta = {
  title: 'Geometry Zoo',
  blurb: `
<p class="lead">Three.js ships a dozen parametric shapes. Under the hood every one of them is the same thing: a <code>BufferGeometry</code> holding typed arrays of vertex positions, normals and UVs.</p>
<h3>What you're seeing</h3>
<p>A grid of every built-in primitive. Toggle <b>wireframe</b> to see the triangles: a sphere is just a lot of flat triangles with normals that pretend otherwise. Toggle <b>flatShading</b> to drop that pretence.</p>
<h3>Segments</h3>
<p>Most constructors take segment counts. More segments = smoother shape but more triangles. A 32×16 sphere is 1,024 triangles; a 128×64 one is 16,384. Spend triangles where the camera gets close.</p>
<h3>Normals</h3>
<p>A normal is the "which way is out" vector at each vertex. Lighting is computed from it. <code>MeshNormalMaterial</code> paints normals as RGB, which is why it looks like a rainbow and is the single most useful debug material.</p>
<h3>Try this</h3>
<ul>
  <li>Bump the <code>TorusKnotGeometry</code> p and q values (the last two numbers) to 3, 7.</li>
  <li>Use <code>new THREE.MeshNormalMaterial()</code> for every shape.</li>
  <li>Add a <code>LatheGeometry</code> built from a few <code>Vector2</code> points to make a vase.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/primitives" target="_blank">Manual: Primitives</a></li>
  <li><a href="https://threejs.org/docs/#api/en/core/BufferGeometry" target="_blank">BufferGeometry docs</a> (chapter 7 builds one by hand)</li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui } = ctx;
  camera.position.set(0, 6, 11);

  const geometries = [
    ['Box',         new THREE.BoxGeometry(1.2, 1.2, 1.2)],
    ['Sphere',      new THREE.SphereGeometry(0.8, 32, 16)],
    ['Cylinder',    new THREE.CylinderGeometry(0.5, 0.8, 1.4, 24)],
    ['Cone',        new THREE.ConeGeometry(0.8, 1.4, 24)],
    ['Torus',       new THREE.TorusGeometry(0.6, 0.25, 16, 48)],
    ['TorusKnot',   new THREE.TorusKnotGeometry(0.5, 0.18, 120, 16, 2, 3)],
    ['Icosahedron', new THREE.IcosahedronGeometry(0.85, 0)],
    ['Dodecahedron',new THREE.DodecahedronGeometry(0.85, 0)],
    ['Octahedron',  new THREE.OctahedronGeometry(0.9, 0)],
    ['Capsule',     new THREE.CapsuleGeometry(0.45, 0.8, 8, 16)],
    ['Ring',        new THREE.RingGeometry(0.3, 0.9, 32)],
    ['Plane',       new THREE.PlaneGeometry(1.4, 1.4)],
  ];

  const material = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide });
  const meshes = [];
  const cols = 4, spacing = 2.6;
  geometries.forEach(([name, geo], i) => {
    const mesh = new THREE.Mesh(geo, material);
    const col = i % cols, row = Math.floor(i / cols);
    mesh.position.set((col - (cols - 1) / 2) * spacing, 0, (row - 1) * spacing);
    mesh.name = name;
    scene.add(mesh);
    meshes.push(mesh);
  });

  // Hemisphere light: sky colour from above, ground colour from below. Cheap and pretty.
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334466, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(4, 10, 6);
  scene.add(key);

  const params = { wireframe: false, flatShading: false, spin: true, material: 'Standard' };
  gui.add(params, 'wireframe').onChange((v) => (material.wireframe = v));
  gui.add(params, 'flatShading').onChange((v) => { material.flatShading = v; material.needsUpdate = true; });
  gui.add(params, 'spin');
  gui.add(params, 'material', ['Standard', 'Normal']).onChange((v) => {
    const m = v === 'Normal' ? new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }) : material;
    meshes.forEach((mesh) => (mesh.material = m));
  });

  return {
    update(t, dt) {
      if (!params.spin) return;
      meshes.forEach((m, i) => { m.rotation.y += dt * 0.5; m.rotation.x = Math.sin(t + i) * 0.4; });
    },
  };
}
