export const meta = {
  title: 'Particles & BufferGeometry',
  blurb: `
<p class="lead">Fifty thousand points, one draw call. This is the classic "galaxy generator" and it's the best way to understand what a geometry actually is: a bag of typed arrays.</p>
<h3>BufferGeometry by hand</h3>
<p>We allocate a <code>Float32Array</code> of 3 × count numbers, fill it with x, y, z triples, and attach it as the <code>position</code> attribute. A second array becomes the <code>color</code> attribute. <code>PointsMaterial({ vertexColors: true })</code> reads it. That is literally all a geometry is; <code>SphereGeometry</code> just fills the arrays for you.</p>
<h3>Points vs Mesh</h3>
<p><code>THREE.Points</code> draws one square per vertex, always facing the camera. No triangles, no lighting. <code>sizeAttenuation</code> makes far points smaller. <code>AdditiveBlending</code> makes overlapping points brighten, which is what gives the glow.</p>
<h3>The spiral math</h3>
<p>Each star picks a random radius, a branch angle (<code>2π × branch / branches</code>) and a spin that grows with radius. Then random scatter in x, y, z, cubed so most stars hug the arm. Colour is lerped from inside to outside by radius.</p>
<h3>Regenerating</h3>
<p>Changing <code>count</code> needs new arrays, so we dispose the old geometry and build a fresh one. Forgetting to dispose is the #1 source of GPU memory leaks.</p>
<h3>Try this</h3>
<ul>
  <li>Animate the galaxy in the <i>vertex shader</i> instead of rotating the whole object (next chapter shows how).</li>
  <li>Give each star a random size via a custom <code>aSize</code> attribute and a <code>ShaderMaterial</code>.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://threejs.org/docs/#api/en/core/BufferGeometry" target="_blank">BufferGeometry</a>, <a href="https://threejs.org/docs/#api/en/core/BufferAttribute" target="_blank">BufferAttribute</a></li>
  <li><a href="https://threejs.org/manual/#en/custom-buffergeometry" target="_blank">Manual: Custom BufferGeometry</a></li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui } = ctx;
  camera.position.set(4, 4, 6);
  scene.background = new THREE.Color(0x02030a);

  const params = {
    count: 50000, radius: 5, branches: 3, spin: 1, randomness: 0.3, randomnessPower: 3,
    insideColor: '#ff6030', outsideColor: '#1b3984', size: 0.02, rotateSpeed: 0.05,
  };

  let points = null;
  function generate() {
    if (points) { points.geometry.dispose(); points.material.dispose(); scene.remove(points); }

    const positions = new Float32Array(params.count * 3);
    const colors = new Float32Array(params.count * 3);
    const inside = new THREE.Color(params.insideColor);
    const outside = new THREE.Color(params.outsideColor);
    const scatter = () => Math.pow(Math.random(), params.randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * params.randomness;

    for (let i = 0; i < params.count; i++) {
      const i3 = i * 3;
      const r = Math.random() * params.radius;
      const branchAngle = ((i % params.branches) / params.branches) * Math.PI * 2;
      const spinAngle = r * params.spin;
      positions[i3 + 0] = Math.cos(branchAngle + spinAngle) * r + scatter() * r;
      positions[i3 + 1] = scatter() * r * 0.5;
      positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * r + scatter() * r;
      const c = inside.clone().lerp(outside, r / params.radius);
      colors[i3 + 0] = c.r; colors[i3 + 1] = c.g; colors[i3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size: params.size, sizeAttenuation: true, depthWrite: false,
      blending: THREE.AdditiveBlending, vertexColors: true,
    });
    points = new THREE.Points(geometry, material);
    scene.add(points);
  }
  generate();

  gui.add(params, 'count', 1000, 200000, 1000).onFinishChange(generate);
  gui.add(params, 'radius', 1, 15, 0.1).onFinishChange(generate);
  gui.add(params, 'branches', 2, 12, 1).onFinishChange(generate);
  gui.add(params, 'spin', -3, 3, 0.01).onFinishChange(generate);
  gui.add(params, 'randomness', 0, 1, 0.01).onFinishChange(generate);
  gui.add(params, 'randomnessPower', 1, 8, 0.1).onFinishChange(generate);
  gui.addColor(params, 'insideColor').onFinishChange(generate);
  gui.addColor(params, 'outsideColor').onFinishChange(generate);
  gui.add(params, 'size', 0.005, 0.1, 0.001).onChange((v) => (points.material.size = v));
  gui.add(params, 'rotateSpeed', -0.5, 0.5, 0.01);

  return {
    update(t, dt) { points.rotation.y += dt * params.rotateSpeed; },
  };
}
