# Zib the Alien 👽

A three.js character you control yourself: a three-eyed alien built entirely from primitive shapes and animated
procedurally (no models and no keyframes). Walk Zib around a small alien planet, jump, do front flips, wave, dance and
blast glowing crystals with eye beams.

## Run it

Browsers block ES modules from `file://`, so serve this folder with any static server:

```sh
cd alien
python3 -m http.server 8080
# or: npx serve .
```

Then open http://localhost:8080. three.js r170 loads from the jsDelivr CDN, so you need an internet connection but
nothing to install.

## Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` / arrow keys | Move (relative to the camera) |
| `Shift` (hold) | Run |
| `Space` | Jump. Press again in mid-air to double-jump with a front flip |
| `E` | Wave |
| `Q` | Toggle dance (moving also ends it) |
| `F` or left-click | Eye blast. Three hits shatter a crystal (see **Crystal Hunt** below) |
| Mouse drag / scroll | Orbit / zoom the camera |
| Mouse position | Zib's pupils and head follow your cursor |
| `H` | Show/hide the controls panel |

**Touch devices:** a virtual joystick appears bottom-left (push it to the rim to run), with Jump / Blast / Wave /
Dance buttons bottom-right.

The **Tweak Zib** panel (top-right) changes skin, glow and eye colours, walk/run speed, jump power, gravity and bloom
while the scene runs.

## Crystal Hunt (v2)

Every crystal takes three eye blasts. It glows hotter and trembles as it weakens, then shatters into tumbling shards
and releases 5–7 glowing energy motes. Walk near a mote and it homes in on Zib. Each pickup is worth 10 × your combo,
and the combo grows if you grab the next one within about 2 seconds. Shattered crystals regrow after 25 seconds. Your
best score is saved in the browser.

## How it works

```
alien/
├── index.html      page, HUD, touch controls, import map for three.js
├── style.css
└── src/
    ├── main.js     renderer + bloom, follow camera, character controller, game loop, GUI
    ├── alien.js    the Alien class: builds the rig and animates it every frame
    ├── world.js    terrain, sky, crystals/rocks (with collision circles), dust + blast effects
    └── input.js    keyboard / mouse / touch → a small polling API (axis, held, pressed)
```

### The rig (`alien.js`)

Every joint is a `THREE.Group`, so it can rotate on its own:

```
root ─ spin ─ body ─┬─ torso, belly
 (pos/heading)      ├─ neck ─ head ─ skull, 3 eyes (blink ▸ look), mouth, 2 antennae (base ▸ mid ▸ tip)
  (flip pivot)      ├─ shoulder ×2 ─ arm, hand, fingers
  (squash/lean)     └─ hip ×2 ─ leg, foot
```

### Procedural animation

Each frame, `Alien.update()` works out a **target pose** from the current state, then eases every joint toward it
with `MathUtils.damp`. Walk, run, jump, wave and dance therefore blend into each other instead of snapping.

- **Walk/run cycle:** a phase value advances in proportion to speed. Legs and arms swing on `sin(phase)` in
  opposition, with a body bob on `|cos(phase)|`, forward lean and slight roll. A footstep fires every half-cycle and
  kicks up dust.
- **Squash & stretch:** a damped spring on the body's scale. It squashes on landing (harder for higher falls) and
  stretches on take-off and while airborne. Volume is roughly preserved.
- **Antennae:** two-segment stalks driven by springs, so they lag, overshoot and wobble when Zib starts, stops,
  jumps or lands.
- **Face:** random blinking (the eye squashes vertically), pupils that track the mouse, an idle look-around, and a
  mouth that opens for "Oooh!" mid-jump and while waving or dancing.
- **Flip:** the double jump spins the `spin` group (pivoted at belly height) a full 360° on a smoothstep curve.
- **Glow:** the antenna tips are emissive, pulse over time, flare when Zib fires and carry a small point light. Bloom
  post-processing makes them glow.

### Character controller (`main.js`)

- Movement is relative to the camera: input is projected onto the camera's forward and right vectors on the ground
  plane. Zib turns toward the direction of travel along the shortest angle.
- Velocity is eased toward the target: snappy on the ground, floaty in the air.
- A shared `heightAt(x, z)` function shapes the terrain mesh and keeps Zib's feet on the ground.
- Collision is a simple push-out from circles around each rock and crystal, plus a circular world boundary.
- The camera is an `OrbitControls` rig whose target follows Zib. The camera moves by the same delta, so your chosen
  orbit angle is kept. The sun's shadow camera also follows Zib to keep shadows sharp.

## Ideas to extend

- Collectibles and a score, or crystals that shatter after several hits
- Swap the primitive body for a rigged glTF model, using `AnimationMixer` for clips
- Gamepad support via `navigator.getGamepads()` in `input.js`
- Sound effects with `THREE.AudioListener` / `PositionalAudio`
