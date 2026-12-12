# Three.js Odyssey

An interactive, self-contained introduction to [Three.js](https://threejs.org). Thirteen chapters, each a live
3D scene with an explanation beside it and the exact running code in an editor you can change and re-run.

## Run it

Browsers block ES modules from `file://`, so serve the folder with any static server:

```sh
python3 -m http.server 8080
# or
npx serve .
```

Then open http://localhost:8080. Three.js is loaded from a CDN (pinned to r170), so you need an internet connection
but nothing to install.

## Chapters

| # | Chapter | What you learn |
|---|---------|----------------|
| 00 | Overture | A preview of everything, as a single scene |
| 01 | Scene, Camera, Renderer | The three core objects, Mesh = Geometry + Material, the render loop, lil-gui |
| 02 | Geometry Zoo | Every built-in primitive, segments, normals, wireframe and flat shading |
| 03 | Lights & Materials | Basic/Lambert/Phong/Standard/Physical, four light types, shadows, environment maps |
| 04 | Textures | Canvas-drawn textures, UVs, repeat/offset, roughness and bump maps, colour spaces |
| 05 | Hierarchy & Animation | Groups as pivots, local vs world space, a solar system, camera following |
| 06 | Interaction: Raycasting | Pointer to NDC, Raycaster, hover and click, ripple effects |
| 07 | Particles & BufferGeometry | Hand-built geometry, typed arrays, Points, additive blending, a galaxy generator |
| 08 | Shaders | ShaderMaterial, uniforms, varyings, vertex displacement, fragment colouring |
| 09 | Instancing | InstancedMesh, 20k animated objects in one draw call |
| 10 | Post-processing | EffectComposer, RenderPass, UnrealBloomPass, OutputPass |
| 11 | Dynamics: Springs & Cloth | Semi-implicit Euler, damped springs, Verlet cloth with constraints, fixed time steps |
| 12 | Capstone | A starter scene, six challenges, and where to go next |

## How it's built

- `index.html`, `style.css`: layout. No framework, no build step.
- `src/main.js`: the shell. Creates the renderer, camera, OrbitControls and render loop once, and gives every
  chapter a `ctx` object. Handles chapter switching, GPU memory disposal, the code editor and live re-running.
- `src/chapters/NN-name.js`: one chapter each. Exports `meta` (title and explanation) and `setup(ctx)`.
  `setup` builds the scene and returns optional hooks: `update(t, dt)`, `render()`, `resize(w, h)`, `dispose()`.

The editor shows `setup.toString()`, so what you read is exactly what runs. Edited code is evaluated with
`new Function` and given the same `ctx`.

## Adding a chapter

1. Copy `src/chapters/12-capstone.js` to `13-whatever.js`.
2. Edit `meta` and `setup`.
3. Import it in `src/chapters/index.js` and add it to the array.
