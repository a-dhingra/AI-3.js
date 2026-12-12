export const meta = {
  title: 'Shaders',
  blurb: `
<p class="lead">Every material you've used so far is a shader someone else wrote. Now you write one. Two tiny GLSL programs run on the GPU: the <b>vertex shader</b> once per vertex, the <b>fragment shader</b> once per pixel.</p>
<h3>The three kinds of variables</h3>
<ul>
  <li><code>attribute</code>: per-vertex data from the geometry (<code>position</code>, <code>uv</code>, <code>normal</code>). Three.js declares the standard ones for you.</li>
  <li><code>uniform</code>: a value you set from JavaScript that is the same for every vertex and pixel this frame (<code>uTime</code>, <code>uAmplitude</code>). Change <code>material.uniforms.uTime.value</code> and the GPU sees it.</li>
  <li><code>varying</code>: computed in the vertex shader, interpolated across the triangle, read in the fragment shader (<code>vElevation</code> here).</li>
</ul>
<h3>The one line that matters</h3>
<p><code>gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);</code> moves a vertex from model space to the screen. Everything before it is where you deform the shape. Here we add two sine waves to z before that line.</p>
<h3>Fragment shader</h3>
<p>Outputs <code>gl_FragColor</code>, an RGBA colour. We <code>mix</code> two colours by the elevation varying, and <code>smoothstep</code> the UVs to draw a soft grid.</p>
<h3>Why bother?</h3>
<p>Shaders are the only way to animate a million vertices at 60 fps, and the only way to get looks Three.js doesn't ship. They are also just fun.</p>
<h3>Try this</h3>
<ul>
  <li>Replace the sine wave with <code>length(uv - 0.5)</code> based rings.</li>
  <li>Colour by the normal instead: pass <code>normal</code> as a varying.</li>
  <li>Use <code>ShaderMaterial</code>'s big sibling <code>onBeforeCompile</code> to inject code into a MeshStandardMaterial and keep lighting.</li>
</ul>
<h3>Dig deeper</h3>
<ul>
  <li><a href="https://thebookofshaders.com/" target="_blank">The Book of Shaders</a>, the best gentle introduction to GLSL</li>
  <li><a href="https://threejs.org/docs/#api/en/materials/ShaderMaterial" target="_blank">ShaderMaterial docs</a> (lists the built-in uniforms and attributes)</li>
  <li><a href="https://www.shadertoy.com/" target="_blank">Shadertoy</a>, for inspiration and intimidation</li>
</ul>`
};

export function setup(ctx) {
  const { THREE, scene, camera, gui } = ctx;
  camera.position.set(0, 3.5, 5);
  scene.background = new THREE.Color(0x0a0c14);

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uAmplitude;
    uniform vec2 uFrequency;
    varying float vElevation;
    varying vec2 vUv;

    void main() {
      vec3 p = position;
      float elevation = sin(p.x * uFrequency.x + uTime) * cos(p.y * uFrequency.y + uTime * 0.7);
      p.z += elevation * uAmplitude;

      vElevation = elevation;   // hand it to the fragment shader
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform vec3 uColorLow;
    uniform vec3 uColorHigh;
    uniform float uGrid;
    varying float vElevation;
    varying vec2 vUv;

    void main() {
      // elevation is -1..1; remap to 0..1 and blend the two colours
      vec3 color = mix(uColorLow, uColorHigh, vElevation * 0.5 + 0.5);

      // a soft grid: how close are we to a line in each axis?
      vec2 g = abs(fract(vUv * uGrid) - 0.5);
      float line = smoothstep(0.42, 0.5, max(g.x, g.y));
      color = mix(color, vec3(1.0), line * 0.35);

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAmplitude: { value: 0.35 },
      uFrequency: { value: new THREE.Vector2(3, 2) },
      uColorLow: { value: new THREE.Color('#1d3557') },
      uColorHigh: { value: new THREE.Color('#ff6b6b') },
      uGrid: { value: 12 },
    },
  });

  // Lots of subdivisions: the vertex shader can only move vertices that exist.
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(5, 5, 160, 160), material);
  plane.rotation.x = -Math.PI / 2.4;
  scene.add(plane);

  // The same material on a sphere, just to prove the shader doesn't care about the shape.
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.7, 96, 48), material);
  ball.position.set(0, 1.8, -1.5);
  scene.add(ball);

  const u = material.uniforms;
  const params = { low: '#1d3557', high: '#ff6b6b', wireframe: false, speed: 1 };
  gui.add(u.uAmplitude, 'value', 0, 1, 0.01).name('amplitude');
  gui.add(u.uFrequency.value, 'x', 0, 10, 0.1).name('frequency x');
  gui.add(u.uFrequency.value, 'y', 0, 10, 0.1).name('frequency y');
  gui.add(u.uGrid, 'value', 1, 40, 1).name('grid');
  gui.add(params, 'speed', 0, 4, 0.1);
  gui.addColor(params, 'low').onChange((v) => u.uColorLow.value.set(v));
  gui.addColor(params, 'high').onChange((v) => u.uColorHigh.value.set(v));
  gui.add(params, 'wireframe').onChange((v) => (material.wireframe = v));

  return {
    update(t, dt) {
      u.uTime.value += dt * params.speed;   // the GPU reads this next frame
      ball.rotation.y += dt * 0.4;
    },
  };
}
