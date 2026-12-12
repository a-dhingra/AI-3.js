export const meta = {
  title: 'Dynamics: Springs & Cloth',
  blurb: `
<p class="lead">Things that <em>move by themselves</em>. No physics engine: just a time step, a few forces and two tiny integrators you can read in full on the Code tab. Move the mouse over the floor and the ball chases it on a spring. The cloth hangs from its top edge, blows in the wind and drapes over a sweeping sphere.</p>
<h3>The game loop is an integrator</h3>
<p>Every frame you know where something is (<code>x</code>) and how fast it's going (<code>v</code>). Physics turns forces into the next <code>x</code> and <code>v</code>. The simplest stable recipe is <b>semi-implicit Euler</b>: update the velocity first, then move with the <em>new</em> velocity.</p>
<pre>v += a * dt;   // a = F / m
x += v * dt;</pre>
<p>Doing it the other way round (move, <em>then</em> update the velocity) gains energy every step and springs explode.</p>
<h3>A damped spring</h3>
<p><code>a = k·(target − x) − c·v</code>. <b>k</b> is stiffness (how hard it pulls), <b>c</b> is damping (how fast the wobble dies). Low <code>c</code> gives a bouncy jelly; <code>c ≈ 2√k</code> is <em>critically damped</em>: it arrives as fast as possible without overshooting. This one line is behind most "juicy" UI and camera motion.</p>
<p>The ball also squashes and stretches along its velocity. It's pure decoration, but it sells the motion.</p>
<h3>Verlet cloth</h3>
<p>The cloth is a grid of particles. <b>Verlet integration</b> doesn't store velocity at all: it keeps the current and the previous position, and the difference <em>is</em> the velocity:</p>
<pre>next = x + (x − prev) * drag + a * dt²</pre>
<p>Then <b>constraints</b> pull every pair of neighbours back to their rest distance. Each pass only fixes a pair locally, so you repeat it several times (<b>iterations</b>); more iterations make stiffer cloth. Pinned particles never move, and collisions just push particles out of the sphere and above the floor. Turn iterations down to 2 and watch the cloth turn to rubber.</p>
<h3>Fixed time steps</h3>
<p>Both simulations run in fixed sub-steps of 1/120 s whatever the frame rate, so they behave the same at 30 Hz or 144 Hz. A frame's <code>dt</code> is spent in whole sub-steps, and the remainder carries over to the next frame.</p>
<h3>Try this</h3>
<ul>
  <li>Set <b>damping</b> to 0 and stiffness to 120. Then set damping to <code>2·√120 ≈ 22</code>.</li>
  <li>Press <b>drop cloth</b>, then <b>reset cloth</b>.</li>
  <li>In the code, add the shear constraints' diagonals both ways, or pin only the two top corners.</li>
  <li>Give the wind a direction that changes over time.</li>
</ul>`,
};

export function setup(ctx) {
  const { THREE, scene, camera, controls, gui, envMap, listen, canvas } = ctx;
  camera.position.set(1.5, 3.4, 9.5);
  controls.target.set(0, 1.8, 0);
  scene.background = new THREE.Color(0x0d1020);
  scene.environment = envMap;
  scene.fog = new THREE.Fog(0x0d1020, 14, 32);

  // ── Lights + floor ─────────────────────────────────────────────────────────
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  scene.add(sun, new THREE.HemisphereLight(0x8899ff, 0x221a33, 0.7));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x1a1f36, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const params = { wind: 1.6, gravity: 9.8, iterations: 12, stiffness: 60, damping: 7, dropCloth() { pinned.fill(0); }, resetCloth() { resetCloth(); } };
  gui.add(params, 'wind', 0, 6, 0.1);
  gui.add(params, 'gravity', 0, 20, 0.1);
  gui.add(params, 'iterations', 1, 30, 1).name('cloth iterations');
  gui.add(params, 'stiffness', 5, 200, 1).name('spring k');
  gui.add(params, 'damping', 0, 30, 0.1).name('spring c');
  gui.add(params, 'dropCloth').name('drop cloth');
  gui.add(params, 'resetCloth').name('reset cloth');

  // ── Cloth: particles (Verlet) + distance constraints ───────────────────────
  const NX = 32, NY = 22, W = 4.2, H = 2.9, TOP = 4.3;
  const geo = new THREE.PlaneGeometry(W, H, NX, NY);
  const n = (NX + 1) * (NY + 1);
  const pos = geo.attributes.position;          // the mesh reads straight from here
  const prev = new Float32Array(n * 3);
  const pinned = new Uint8Array(n);
  const rest0 = new Float32Array(pos.array);    // initial layout, for reset

  function resetCloth() {
    for (let i = 0; i < n; i++) {
      const x = rest0[i * 3], y = rest0[i * 3 + 1] + TOP - H / 2;
      pos.setXYZ(i, x, y, 0);
      prev[i * 3] = x; prev[i * 3 + 1] = y; prev[i * 3 + 2] = 0;
      pinned[i] = i <= NX ? 1 : 0;              // PlaneGeometry's first row is the top edge
    }
  }
  resetCloth();

  const cons = [];                              // [i, j, restLength]
  const id = (x, y) => y * (NX + 1) + x;
  const link = (a, b) => {
    const dx = pos.getX(a) - pos.getX(b), dy = pos.getY(a) - pos.getY(b);
    cons.push([a, b, Math.hypot(dx, dy)]);
  };
  for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
    if (x < NX) link(id(x, y), id(x + 1, y));             // structural
    if (y < NY) link(id(x, y), id(x, y + 1));
    if (x < NX && y < NY) link(id(x, y), id(x + 1, y + 1)); // shear (one diagonal)
  }

  // A canvas texture so you can see the cloth fold.
  const tc = document.createElement('canvas');
  tc.width = tc.height = 256;
  const g = tc.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ff4f7b' : '#ffd23f'; g.fillRect(i * 32, 0, 32, 256); }
  g.fillStyle = '#ffffff22';
  for (let i = 0; i < 16; i++) g.fillRect(0, i * 16, 256, 2);
  const map = new THREE.CanvasTexture(tc);
  map.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, side: THREE.DoubleSide, roughness: 0.85, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.5 }));
  cloth.castShadow = cloth.receiveShadow = true;
  scene.add(cloth);

  // Collider: a chrome sphere sweeping through the cloth.
  const R = 0.7;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24), new THREE.MeshStandardMaterial({ color: 0xdfe6ff, metalness: 1, roughness: 0.12 }));
  ball.castShadow = true;
  scene.add(ball);

  // ── Spring follower: chases the pointer on the floor ───────────────────────
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 16), new THREE.MeshStandardMaterial({ color: 0x7c9cff, emissive: 0x2233aa, emissiveIntensity: 0.6, roughness: 0.3 }));
  blob.castShadow = true;
  scene.add(blob);
  const target = new THREE.Vector3(2.5, 0.35, 3);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
  scene.add(marker);
  const springLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.6 }));
  scene.add(springLine);
  const bx = target.clone(), bv = new THREE.Vector3();
  let pointerActive = false;

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.35);
  listen(canvas, 'pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(floorPlane, target)) {
      target.x = THREE.MathUtils.clamp(target.x, -8, 8);
      target.z = THREE.MathUtils.clamp(target.z, -3, 8);
      pointerActive = true;
    }
  });
  listen(canvas, 'pointerleave', () => { pointerActive = false; });

  // ── Simulation ─────────────────────────────────────────────────────────────
  const STEP = 1 / 120;
  let acc = 0, simT = 0;
  const vel = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();

  function stepCloth(h) {
    const P = pos.array, gy = -params.gravity * h * h;
    for (let i = 0; i < n; i++) {
      if (pinned[i]) continue;
      const j = i * 3;
      const x = P[j], y = P[j + 1], z = P[j + 2];
      // gusty wind along +z, varying over time and across the cloth
      const gust = params.wind * (0.6 + 0.4 * Math.sin(simT * 1.7 + x * 1.3) * Math.sin(simT * 0.9 + y * 0.7));
      P[j] += (x - prev[j]) * 0.99;
      P[j + 1] += (y - prev[j + 1]) * 0.99 + gy;
      P[j + 2] += (z - prev[j + 2]) * 0.99 + gust * h * h;
      prev[j] = x; prev[j + 1] = y; prev[j + 2] = z;
    }
    for (let it = 0; it < params.iterations; it++) {
      for (const [a, b, rest] of cons) {
        const ja = a * 3, jb = b * 3;
        const dx = P[jb] - P[ja], dy = P[jb + 1] - P[ja + 1], dz = P[jb + 2] - P[ja + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const wa = pinned[a] ? 0 : 1, wb = pinned[b] ? 0 : 1;
        if (wa + wb === 0) continue;
        const k = (d - rest) / d / (wa + wb);
        P[ja] += dx * k * wa; P[ja + 1] += dy * k * wa; P[ja + 2] += dz * k * wa;
        P[jb] -= dx * k * wb; P[jb + 1] -= dy * k * wb; P[jb + 2] -= dz * k * wb;
      }
    }
    // collisions: sphere (pushed slightly larger so the cloth doesn't clip) and floor
    const c = ball.position, rr = R + 0.06;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      const dx = P[j] - c.x, dy = P[j + 1] - c.y, dz = P[j + 2] - c.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < rr && d > 1e-6) { const s = rr / d; P[j] = c.x + dx * s; P[j + 1] = c.y + dy * s; P[j + 2] = c.z + dz * s; }
      if (P[j + 1] < 0.02) P[j + 1] = 0.02;
    }
  }

  function stepSpring(h) {
    // semi-implicit Euler: velocity first, then position with the new velocity
    bv.x += (params.stiffness * (target.x - bx.x) - params.damping * bv.x) * h;
    bv.z += (params.stiffness * (target.z - bx.z) - params.damping * bv.z) * h;
    bx.addScaledVector(bv, h);
  }

  return {
    update(t, dt) {
      if (!pointerActive) target.set(Math.cos(t * 0.8) * 3, 0.35, 3 + Math.sin(t * 1.6) * 1.2);
      ball.position.set(Math.sin(t * 0.5) * 1.2, 2.3, Math.sin(t * 0.8) * 1.8);

      acc += Math.min(dt, 0.1);
      while (acc >= STEP) { simT += STEP; stepCloth(STEP); stepSpring(STEP); acc -= STEP; }
      pos.needsUpdate = true;
      geo.computeVertexNormals();

      // squash & stretch along the velocity (volume-preserving)
      blob.position.copy(bx);
      const sp = bv.length();
      const stretch = 1 + Math.min(sp * 0.06, 0.6);
      if (sp > 0.01) q.setFromUnitVectors(up, vel.copy(bv).normalize()); else q.identity();
      blob.quaternion.copy(q);
      blob.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      marker.position.set(target.x, 0.02, target.z);
      const lp = springLine.geometry.attributes.position;
      lp.setXYZ(0, bx.x, bx.y, bx.z); lp.setXYZ(1, target.x, 0.05, target.z); lp.needsUpdate = true;
    },
  };
}
