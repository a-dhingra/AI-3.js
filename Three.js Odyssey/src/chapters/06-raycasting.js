export const meta = {
  title: 'Interaction: Raycasting',
  blurb: `
<p class="lead">Hover the cubes. Click one. Three.js has no "onclick" for meshes; instead you shoot a ray from the camera through the mouse and ask which objects it hits.</p>
<h3>The recipe</h3>
<ol>
  <li>Convert the mouse position to <b>normalised device coordinates</b>: x and y from −1 to +1, y pointing up. The math is in <code>updatePointer</code>.</li>
  <li><code>raycaster.setFromCamera(pointer, camera)</code> builds the ray.</li>
  <li><code>raycaster.intersectObjects(list)</code> returns hits sorted nearest-first, each with <code>object</code>, <code>point</code>, <code>face</code>, <code>distance</code>.</li>
</ol>
<h3>Performance</h3>
<p>Raycasting tests every triangle of every object you pass. Pass only the interactive ones (not the whole scene), and for big meshes consider a BVH (<code>three-mesh-bvh</code>).</p>
<h3>Why <code>pointer</code> events</h3>
<p><code>pointermove</code>/<code>pointerdown</code> unify mouse, touch and pen. Use <code>ctx.listen</code> instead of <code>addEventListener</code> so the shell can remove them when you switch chapters.</p>
<h3>Try this</h3>
<ul>
  <li>On click, spawn a small sphere at <code>hit.point</code> and align it with <code>hit.face.normal</code>.</li>
  <li>Drag a cube: on pointerdown remember it, on pointermove project the ray onto a plane with <code>raycaster.ray.intersectPlane</code>.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/picking" target="_blank">Manual: Picking</a> (includes GPU picking for huge scenes)</li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, canvas, listen } = ctx;
  camera.position.set(0, 8, 12);
  scene.background = new THREE.Color(0x0d1020);

  // A field of cubes, each with its own material so we can tint individually.
  const cubes = [];
  const geo = new THREE.BoxGeometry(1, 1, 1);
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3b4a6b, roughness: 0.6 }));
    mesh.position.set(x * 1.3, 0, z * 1.3);
    mesh.userData.baseY = 0;
    mesh.userData.popped = false;
    scene.add(mesh);
    cubes.push(mesh);
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223355, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(5, 10, 5);
  scene.add(sun);

  // ── Picking ──
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2(-10, -10);   // start off-screen
  let hovered = null;

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }
  listen(canvas, 'pointermove', updatePointer);
  listen(canvas, 'pointerdown', (e) => {
    updatePointer(e);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(cubes)[0];
    if (!hit) return;
    const cube = hit.object;
    cube.userData.popped = !cube.userData.popped;
    cube.userData.baseY = cube.userData.popped ? 1.2 : 0;
    cube.material.color.setHSL(Math.random(), 0.7, 0.55);
    // A ripple: neighbours bounce a little, delayed by distance.
    cubes.forEach((c) => {
      const d = c.position.distanceTo(cube.position);
      c.userData.ripple = { start: performance.now() / 1000 + d * 0.06, amp: Math.max(0, 0.6 - d * 0.08) };
    });
  });

  const params = { hoverColor: '#ffd166', showRay: false };
  gui.addColor(params, 'hoverColor');
  gui.add(params, 'showRay');
  const rayLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff7ab6 }));
  scene.add(rayLine);

  const hoverColor = new THREE.Color();
  return {
    update(t, dt) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(cubes)[0];
      hovered = hit ? hit.object : null;
      canvas.style.cursor = hovered ? 'pointer' : 'default';

      rayLine.visible = params.showRay && !!hit;
      if (hit) rayLine.geometry.setFromPoints([raycaster.ray.origin.clone().add(new THREE.Vector3(0, -0.5, 0)), hit.point]);

      hoverColor.set(params.hoverColor);
      for (const c of cubes) {
        // Hover tint: lerp emissive toward the hover colour, back to black otherwise.
        c.material.emissive.lerp(c === hovered ? hoverColor : new THREE.Color(0), 0.2);
        // Height: ease toward baseY plus a decaying ripple.
        let target = c.userData.baseY;
        const r = c.userData.ripple;
        if (r) {
          const age = performance.now() / 1000 - r.start;
          if (age > 0) target += Math.sin(age * 8) * r.amp * Math.exp(-age * 3);
        }
        c.position.y += (target - c.position.y) * Math.min(1, dt * 10);
        c.scale.y = 1 + c.position.y * 0.3;
      }
    },
  };
}
