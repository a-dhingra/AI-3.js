export const meta = {
  title: 'Hierarchy & Animation',
  blurb: `
<p class="lead">The scene is a tree. A child's position, rotation and scale are relative to its parent. That one idea gives you solar systems, robot arms, cameras on rails and character rigs.</p>
<h3>Groups as pivots</h3>
<p>Here each planet sits inside an empty <code>Group</code> placed at the sun. Rotating the <i>group</i> swings the planet around the sun; rotating the <i>planet</i> spins it on its axis. Moons repeat the trick one level down. No trigonometry anywhere in the orbit code.</p>
<h3>Local vs world</h3>
<p><code>mesh.position</code> is local. To learn where something really is, call <code>mesh.getWorldPosition(vec)</code>. The camera's <code>lookAt</code> is in world space. Mixing these up is the classic beginner bug.</p>
<h3>Time</h3>
<p>Use elapsed time <code>t</code> for anything you want to be deterministic (<code>angle = t * speed</code>). Use <code>dt</code> for incremental motion (<code>x += v * dt</code>). Both come from <code>THREE.Clock</code>.</p>
<h3>Easing</h3>
<p>Linear motion looks robotic. <code>Math.sin</code> is the cheapest ease. For real tweens look at GSAP or <code>THREE.AnimationMixer</code> for baked clips from Blender.</p>
<h3>Try this</h3>
<ul>
  <li>Add a second moon to the blue planet.</li>
  <li>Tilt a planet's orbit: <code>pivot.rotation.x = 0.4</code>.</li>
  <li>Set <code>followPlanet</code> in the panel and see <code>getWorldPosition</code> at work.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/scenegraph" target="_blank">Manual: Scene graph</a> (same solar system idea, explained at length)</li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, controls } = ctx;
  camera.position.set(0, 14, 18);
  scene.background = new THREE.Color(0x03040a);

  // Star field
  const starGeo = new THREE.BufferGeometry();
  const stars = new Float32Array(2000 * 3).map(() => (Math.random() - 0.5) * 200);
  starGeo.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.25, color: 0xaaaaff })));

  // Sun: emissive so it glows without needing a light to hit it, plus a point light inside.
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 24), new THREE.MeshBasicMaterial({ color: 0xffb703 }));
  const sunLight = new THREE.PointLight(0xffd27f, 300, 100);
  scene.add(sun, sunLight, new THREE.AmbientLight(0xffffff, 0.05));

  // A planet is: pivot (Group at the sun) → planet mesh (offset by orbit radius) → optional moon pivot.
  const pivots = [];
  function addPlanet({ radius, distance, color, speed, moons = 0, ring = false }) {
    const pivot = new THREE.Group();
    scene.add(pivot);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    planet.position.x = distance;
    pivot.add(planet);
    // Orbit path: a thin ring in the pivot's plane. Visual aid only.
    const path = new THREE.Mesh(new THREE.RingGeometry(distance - 0.02, distance + 0.02, 128), new THREE.MeshBasicMaterial({ color: 0x2f3a66, side: THREE.DoubleSide }));
    path.rotation.x = -Math.PI / 2;
    scene.add(path);
    if (ring) {
      const r = new THREE.Mesh(new THREE.RingGeometry(radius * 1.4, radius * 2.2, 64), new THREE.MeshStandardMaterial({ color: 0xd9c8a9, side: THREE.DoubleSide, roughness: 0.9 }));
      r.rotation.x = -Math.PI / 2.4;
      planet.add(r);               // child of the planet, so it travels with it
    }
    const moonPivots = [];
    for (let i = 0; i < moons; i++) {
      const mp = new THREE.Group();
      planet.add(mp);              // the moon orbits the planet, not the sun
      const moon = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.25, 16, 8), new THREE.MeshStandardMaterial({ color: 0xcccccc }));
      moon.position.x = radius * 2 + i * 0.6;
      mp.add(moon);
      moonPivots.push({ mp, speed: 3 + i });
    }
    pivots.push({ pivot, planet, speed, moonPivots });
    return planet;
  }
  addPlanet({ radius: 0.35, distance: 3.2, color: 0xb5b5b5, speed: 1.6 });
  const blue = addPlanet({ radius: 0.6, distance: 5.5, color: 0x3a86ff, speed: 1.0, moons: 1 });
  addPlanet({ radius: 0.5, distance: 7.8, color: 0xe76f51, speed: 0.7, moons: 2 });
  addPlanet({ radius: 1.1, distance: 11.5, color: 0xf4a261, speed: 0.35, ring: true });

  const params = { timeScale: 1, followPlanet: false };
  gui.add(params, 'timeScale', 0, 5, 0.05);
  gui.add(params, 'followPlanet').name('camera follows blue planet');

  const worldPos = new THREE.Vector3();
  return {
    update(t, dt) {
      const time = t * params.timeScale;
      sun.rotation.y = time * 0.1;
      for (const { pivot, planet, speed, moonPivots } of pivots) {
        pivot.rotation.y = time * speed * 0.4;     // orbit
        planet.rotation.y = time * 2;              // day/night spin
        for (const { mp, speed: s } of moonPivots) mp.rotation.y = time * s * 0.5;
      }
      if (params.followPlanet) {
        blue.getWorldPosition(worldPos);           // local → world
        controls.target.lerp(worldPos, 0.1);       // ease the orbit target toward it
      } else {
        controls.target.lerp(new THREE.Vector3(0, 0, 0), 0.05);
      }
    },
  };
}
