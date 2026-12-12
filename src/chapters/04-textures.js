export const meta = {
  title: 'Textures',
  blurb: `
<p class="lead">A texture is an image wrapped onto a surface. Here we draw ours with the 2D Canvas API at runtime, so there are no files to load and you can see every pixel being made.</p>
<h3>UVs</h3>
<p>Each vertex carries a (u, v) coordinate in 0..1 that says where on the image it sits. Built-in geometries come with sensible UVs. <code>texture.repeat</code> and <code>wrapS/wrapT = RepeatWrapping</code> let you tile.</p>
<h3>It's not just colour</h3>
<p>PBR materials accept many maps, all sampled with the same UVs:</p>
<ul>
  <li><code>map</code>: base colour (must be <code>SRGBColorSpace</code>).</li>
  <li><code>roughnessMap</code>, <code>metalnessMap</code>: per-pixel surface response.</li>
  <li><code>normalMap</code> / <code>bumpMap</code>: fake small-scale bumps without more triangles.</li>
  <li><code>emissiveMap</code>, <code>aoMap</code>, <code>displacementMap</code>…</li>
</ul>
<p>The sphere here uses the same canvas as colour <i>and</i> bump map. The orange squares are raised and glossier because the second canvas is used as a roughness map.</p>
<h3>Loading real images</h3>
<p>In your own project: <code>new THREE.TextureLoader().load('wood.jpg')</code>. Images must come from the same origin or a CORS-enabled host. Set <code>colorSpace</code> on colour textures or they'll look washed out.</p>
<h3>Try this</h3>
<ul>
  <li>Draw text with <code>ctx2d.fillText</code> in <code>makeCanvas</code>.</li>
  <li>Set <code>texture.magFilter = THREE.NearestFilter</code> for a pixel-art look.</li>
  <li>Animate <code>texture.offset.x += dt * 0.1</code>.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/manual/#en/textures" target="_blank">Manual: Textures</a></li>
  <li><a href="https://polyhaven.com/textures" target="_blank">Poly Haven</a>: free CC0 PBR texture sets</li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui, envMap } = ctx;
  camera.position.set(0, 3, 7);
  scene.environment = envMap;
  scene.background = new THREE.Color(0x0e1018);

  // Draw a texture with the Canvas 2D API. Returns a THREE.CanvasTexture.
  function makeCanvas(draw, size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    draw(canvas.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // Colour: a checkerboard with a hand-drawn "noise" grain.
  const colorMap = makeCanvas((c, s) => {
    const n = 8, cell = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      c.fillStyle = (x + y) % 2 ? '#f4a261' : '#264653';
      c.fillRect(x * cell, y * cell, cell, cell);
    }
    for (let i = 0; i < 20000; i++) {
      c.fillStyle = `rgba(255,255,255,${Math.random() * 0.15})`;
      c.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
  colorMap.colorSpace = THREE.SRGBColorSpace; // colour data lives in sRGB

  // Roughness: white = rough, black = shiny. Same checker, inverted.
  const roughnessMap = makeCanvas((c, s) => {
    const n = 8, cell = s / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      c.fillStyle = (x + y) % 2 ? '#222' : '#eee';
      c.fillRect(x * cell, y * cell, cell, cell);
    }
  });

  const material = new THREE.MeshStandardMaterial({
    map: colorMap, roughnessMap, bumpMap: colorMap, bumpScale: 0.02, metalness: 0.1,
  });

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.1, 64, 32), material);
  sphere.position.x = -1.6;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), material);
  box.position.x = 1.6;
  scene.add(sphere, box);

  // A ground plane with the texture tiled 8× to show repeat.
  const groundTex = colorMap.clone();
  groundTex.repeat.set(8, 8);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.8 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.3;
  scene.add(ground);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 6, 4);
  scene.add(sun);

  const params = { repeat: 1, scroll: 0, bumpScale: 0.02, pixelated: false };
  gui.add(params, 'repeat', 1, 6, 1).onChange((v) => colorMap.repeat.set(v, v));
  gui.add(params, 'scroll', 0, 1, 0.01);
  gui.add(params, 'bumpScale', 0, 0.1, 0.001).onChange((v) => (material.bumpScale = v));
  gui.add(params, 'pixelated').onChange((v) => {
    colorMap.magFilter = v ? THREE.NearestFilter : THREE.LinearFilter;
    colorMap.needsUpdate = true;
  });

  return {
    update(t, dt) {
      colorMap.offset.x += dt * params.scroll;
      sphere.rotation.y += dt * 0.3;
      box.rotation.y -= dt * 0.3;
    },
  };
}
