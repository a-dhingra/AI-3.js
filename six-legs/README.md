# SIX LEGS 🐜

*The world is huge. You are not.*

An open-world three.js exploration game played as an ant. Crawl across three giant worlds, climb **anything** (walls,
table legs, a sleeping dog, a 3 m lamp post) and find hidden discoveries. Dodge the things that don't notice you're
there. Everything is procedural: models, textures and sound are generated in code, and there are no asset files.

## Run it

Browsers block ES modules from `file://`, so serve this folder with any static server:

```sh
cd six-legs
python3 -m http.server 8080
```

Then open http://localhost:8080. three.js r170 and the fonts load from CDNs, so you need an internet connection but
nothing to install.

Shortcut for development: `?play=tree` (or `house` / `street`) skips the menu. Add `&chill` to turn off hazards.

## Controls

| Keyboard / mouse | Gamepad | Action |
|---|---|---|
| `W A S D` | Left stick | Crawl (relative to the camera) |
| Mouse (click to lock) / `←` `→` | Right stick | Look around |
| Wheel | | Zoom |
| `Shift` | L3 / RT | Sprint |
| `Space` | A | Jump, or let go of a wall/ceiling |
| `Q` | X | **Sniff**: reveals the nearest 3 secrets on the compass |
| `P` | Y | **Photo mode**: hides the HUD; `Space` saves a PNG |
| `Esc` | Start | Pause + world map (fast travel) |
| `M` | | Mute |

On touch devices you get a joystick, drag-to-look, and SNIFF / RUN / JUMP buttons.

## The worlds

| World | Vibe | Highlights | Danger |
|---|---|---|---|
| **THE FLOOR** 🛋️ | Sunny living room | Sofa underworld, cereal-ring planets, the glowing phone, Mount Fluffy (a sleeping dog), a **rideable robo-vac**, the ceiling | 👣 Giant striped-sock footsteps; ☕ the coffee |
| **THE TREE** 🌳 | Golden-hour backyard | Root maze, glowing shrooms, worm, aphid ranch, the caterpillar, ladybug, spider web (sticky!), bird's nest, canopy summit | 🐦 Dive-bombing birds |
| **THE STREET** 🌃 | Rainy neon night | The legendary fry, oil-rainbow puddle, the drain (something blinks), skateboard grip tape (speed boost), gum (sticky), neon sign, lamp-post summit | 🚗 Cars on the road, 🐦 pigeons |

Each world has 11–12 discoveries and ~50 glowing collectibles. Light beams mark undiscovered spots, and the compass shows
the real-world distance to them. Glowing cyan **gateways** (the gap under a door, a gap in the fence, the park) take you
between worlds. Danger is always telegraphed: a red ring locks onto your spot, so move away or **get under something**.
Nothing can hit you with a roof over your head.

Progress saves to `localStorage`. Skins unlock as you play: **Fire** (3 finds), **Toxic** (20 collectibles), **Gold**
(visit all 3 worlds), **Holo** (60 collectibles, iridescent).

## How it works

```
six-legs/
├── index.html          menu, HUD, pause/map, photo mode, touch controls, import map
├── style.css           sticker/Y2K UI
└── src/
    ├── main.js         game states, biome loading, camera rig, discoveries, gateways, sniff, save data
    ├── sdf.js          signed-distance collision world (the heart of climbing)
    ├── ant.js          procedural ant (tripod gait, antennae) + surface-walking controller + skins
    ├── props.js        Builder: one call makes a mesh AND its matching collider
    ├── hazards.js      telegraphed strikes: sock stomp, bird dive, pigeon peck, rolling tyre
    ├── effects.js      particles, ambient motes/pollen, rain, light beams, rings
    ├── hud.js          stats, compass, discovery cards, toasts, warnings
    ├── input.js        keyboard, pointer-lock mouse, gamepad, touch
    ├── audio.js        Web Audio ambience + SFX (synthesised)
    ├── textures.js     canvas textures, seeded RNG, sky dome
    └── biomes/         house.js · tree.js · street.js — each returns a self-contained world description
```

### Climbing anything (`sdf.js`, `ant.js`)

Every solid object is a primitive with a signed distance function: plane, box, cylinder, tapered capsule, ellipsoid,
torus, bowl or cup. The world's distance is a **smooth union** of all of them, so every inside corner (floor → wall,
trunk → branch) gets a small rounded fillet.

The ant keeps its own "up" vector. Each physics step (120 Hz) it:

1. moves in the plane tangent to its current up,
2. gets projected back onto the surface at hover height (`p -= normal × (dist − hover)`),
3. turns its up vector smoothly toward the surface normal.

Walking into a wall therefore rolls you up its fillet and onto the wall. Walking off a table edge wraps you round onto
its side. Every rotation of the ant's frame is also applied to the camera, so "forward" stays forward on walls and
ceilings. `Space` detaches you. Falling is floaty because, like real ants, you have no fall damage.

Moving primitives record their motion, so the ant rides them; that's how the robo-vac works. Each primitive can also
carry a `tag` (`sticky`, `water`, `grip`, `hot`) that changes speed or kills you.

### Building a world

```js
b.box({ p: [x, y, z], s: [w, h, d], rot: [rx, ry, rz], r: round, mat: '#hex', tag: 'sticky' });
b.capsule({ a: [...], b: [...], ra: 9, rb: 3, mat: bark });     // branches, table legs
b.cup({ p, r, h, t, mat });                                     // hollow: walk inside the mug
```

A biome's `build()` returns its name, colours, spawns, `discoveries` (`{ id, emoji, title, text, p, r }`), `gateways`,
collectible settings, hazard config, lights and an `update()` for its critters. Copy one to make a new world and add it to
`biomes/index.js`.

### Look

ACES tone mapping, soft shadows from a sun whose shadow box follows the ant, bloom for neon and glow, and a
**tilt-shift "macro lens"** pass that makes everything look miniature (toggle it in the menu).

## Debugging

`window.sixlegs` exposes the live game: `sixlegs.ant.pos`, `sixlegs.travel('street')`, `sixlegs.hazards.timer = 0`
(force a strike), `sixlegs.save()`.

## Ideas to extend

- A 4th world: the kitchen counter, a garden pond with surface-tension walking, the inside of a backpack
- Carry crumbs home to a colony nest that grows as you deliver them
- Pheromone trails you lay down and can follow back
- More critters to befriend, or an NPC ant that follows you
