export const meta = {
  title: 'Lights & Materials',
  blurb: `
<p class="lead">Same shape, five materials, four lights. Toggle each light on and off and watch how the materials respond.</p>
<h3>The materials, left to right</h3>
<ul>
  <li><code>MeshBasicMaterial</code>: ignores light entirely. Flat colour. Great for UI, glow, wireframes.</li>
  <li><code>MeshLambertMaterial</code>: matte diffuse lighting. Cheap.</li>
  <li><code>MeshPhongMaterial</code>: adds specular highlights. The 2005 look.</li>
  <li><code>MeshStandardMaterial</code>: physically-based (PBR). <code>roughness</code> and <code>metalness</code> are the two knobs you'll use 90% of the time.</li>
  <li><code>MeshPhysicalMaterial</code>: Standard plus <code>clearcoat</code>, <code>transmission</code> (glass), <code>sheen</code>, <code>iridescence</code>.</li>
</ul>
<h3>The lights</h3>
<ul>
  <li><code>AmbientLight</code>: everywhere, no direction, no shadows. A floor, not a light.</li>
  <li><code>DirectionalLight</code>: parallel rays, like the sun. Casts shadows.</li>
  <li><code>PointLight</code>: a bulb. Falls off with distance.</li>
  <li><code>SpotLight</code>: a cone. Has <code>angle</code> and <code>penumbra</code>.</li>
</ul>
<h3>Shadows cost three things</h3>
<p><code>renderer.shadowMap.enabled</code>, <code>light.castShadow</code>, and per-mesh <code>castShadow</code>/<code>receiveShadow</code>. Forget any one and you get nothing. The shadow is a depth texture rendered from the light's point of view, so its <code>shadow.mapSize</code> is a resolution.</p>
<h3>Environment maps</h3>
<p>Metal looks black without something to reflect. <code>scene.environment = ctx.envMap</code> provides a pre-rendered room. Toggle it off and watch the metal sphere die.</p>
<h3>Try this</h3>
<ul>
  <li>Set the physical material's <code>transmission</code> to 1 for glass.</li>
  <li>Move the spotlight with <code>spot.position.x = Math.sin(t) * 4</code>.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/materials" target="_blank">Manual: Materials</a>, <a href="https://threejs.org/manual/#en/lights" target="_blank">Lights</a>, <a href="https://threejs.org/manual/#en/shadows" target="_blank">Shadows</a></li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, envMap } = ctx;
  camera.position.set(0, 3.5, 11.5);
  scene.background = new THREE.Color(0x101420);
  scene.environment = envMap;
  scene.environmentIntensity = 0.4;   // it lights every material here except Basic; keep the lamps in charge

  const geo = new THREE.SphereGeometry(0.75, 48, 24);
  const materials = [
    new THREE.MeshBasicMaterial({ color: 0xff7ab6 }),
    new THREE.MeshLambertMaterial({ color: 0xff7ab6 }),
    new THREE.MeshPhongMaterial({ color: 0xff7ab6, shininess: 80, specular: 0xffffff }),
    new THREE.MeshStandardMaterial({ color: 0xff7ab6, roughness: 0.3, metalness: 0.9 }),
    new THREE.MeshPhysicalMaterial({ color: 0xff7ab6, roughness: 0.1, clearcoat: 1, transmission: 0.3, thickness: 1 }),
  ];
  materials.forEach((m, i) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set((i - 2) * 2.1, 0.75, 0);
    mesh.castShadow = true;
    scene.add(mesh);
  });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0x1c2233, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ── Lights ──
  const ambient = new THREE.AmbientLight(0xffffff, 0.2);
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(5, 8, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -8;
  sun.shadow.camera.right = sun.shadow.camera.top = 8;
  const bulb = new THREE.PointLight(0x7c9cff, 30, 20);
  bulb.position.set(-3, 3, 3);
  bulb.castShadow = true;
  const spot = new THREE.SpotLight(0xffcc66, 80, 25, Math.PI / 7, 0.4);
  spot.position.set(3, 7, 4);
  spot.castShadow = true;
  scene.add(ambient, sun, bulb, spot);

  // Helpers draw the light's position and direction. Invaluable while laying out a scene.
  const helpers = [new THREE.DirectionalLightHelper(sun, 1), new THREE.PointLightHelper(bulb, 0.3), new THREE.SpotLightHelper(spot)];
  helpers.forEach((h) => { h.visible = false; scene.add(h); });

  const params = { ambient: true, sun: true, bulb: true, spot: true, helpers: false, environment: true };
  const f = gui.addFolder('Lights');
  f.add(params, 'ambient').onChange((v) => (ambient.visible = v));
  f.add(params, 'sun').onChange((v) => (sun.visible = v));
  f.add(params, 'bulb').onChange((v) => (bulb.visible = v));
  f.add(params, 'spot').onChange((v) => (spot.visible = v));
  f.add(params, 'helpers').onChange((v) => helpers.forEach((h) => (h.visible = v)));
  f.add(params, 'environment').onChange((v) => (scene.environment = v ? envMap : null));
  const g = gui.addFolder('Standard material');
  g.add(materials[3], 'roughness', 0, 1, 0.01);
  g.add(materials[3], 'metalness', 0, 1, 0.01);
  const h = gui.addFolder('Physical material');
  h.add(materials[4], 'transmission', 0, 1, 0.01);
  h.add(materials[4], 'clearcoat', 0, 1, 0.01);
  h.add(materials[4], 'iridescence', 0, 1, 0.01);
  g.close(); h.close();   // keep the viewport clear; open the folders to play

  return {
    update(t) {
      bulb.position.x = Math.sin(t * 0.8) * 4;
      helpers.forEach((h) => h.update?.());
    },
  };
}
