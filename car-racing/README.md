# Apex Rush 🏁

A three.js arcade racing game. Pick one of five vehicles with different handling and race up to seven AI
opponents on two circuits. Everything is procedural: car models, tracks, scenery and engine sound are all generated
in code, with no asset files.

## Run it

Browsers block ES modules from `file://`, so serve this folder with any static server:

```sh
cd car-racing
python3 -m http.server 8080
# or: npx serve .
```

Then open http://localhost:8080. three.js r188 and the fonts load from the jsDelivr CDN, so you need an internet connection but
nothing to install.

## Controls

| Keyboard | Gamepad | Action |
|---|---|---|
| `W` / `↑` | RT | Throttle |
| `S` / `↓` | LT | Brake, then reverse once stopped |
| `A` `D` / `←` `→` | Left stick / D-pad | Steer |
| `Space` | A | Handbrake (drift) |
| `Shift` / `N` | LB / RB | **Nitro.** Fill the tank (gauge under the speedo) by drifting and slipstreaming |
| `C` | Y | Cycle camera: chase, far chase, bonnet |
| `R` | X | Reset the car onto the track |
| `Esc` / `P` | Start | Pause |
| `M` | Back | Mute |

On touch devices, on-screen steering, gas, brake, drift and nitro buttons appear.

## The vehicles

| Vehicle | Character |
|---|---|
| **Vortex GT** (sports coupe) | Balanced and forgiving. The default. |
| **Thunder V8** (muscle car) | Big acceleration and low grip: drifts easily. |
| **Apex F-1** (open-wheel) | Highest top speed and grip, but crawls on grass. |
| **Zip Kart** | Low top speed, but it turns very sharply and nearly matches the GT on twisty tracks. |
| **Bruiser 4x4** (monster truck) | Slowest on tarmac, but barely slowed off-road, so it can cut corners. |

Each vehicle is a set of numbers in `src/vehicles.js`: `maxSpeed`, `accel`, `brake`, `grip`, `steer`, `offroad`,
`wheelbase`, `engine`. Edit them to retune a car, or copy an entry and a `build*` function to add a new one.

## Race options

- **Track:** *Coastal Circuit* (fast sweepers and a chicane, ~1.4 km) or *Canyon Ring* (twisty desert loop at
  sunset with a hairpin, ~1.5 km)
- **Laps:** 1, 2, 3 or 5
- **Opponents:** 0 (time trial), 1, 3, 5 or 7
- **AI skill:** Easy, Normal or Hard
- **Opponent cars:** a *mixed* field of every vehicle type, or the *same* vehicle as yours for a fair fight

Your best lap for each track + vehicle pair is saved in `localStorage` and shown as the RECORD.

## How it works

```
car-racing/
├── index.html        menu, HUD, pause/results screens, touch controls, import map
├── style.css
└── src/
    ├── main.js       game states, race loop, collisions, laps & positions, cameras, countdown
    ├── track.js      track definitions → spline → road/curb meshes, start gantry, scenery
    ├── vehicles.js   vehicle stats + procedural models
    ├── car.js        vehicle physics (shared by player and AI)
    ├── ai.js         AI driver: produces throttle/brake/steer like a human would
    ├── props.js      cones and barriers you can knock over (small rigid-body solver)
    ├── effects.js    skid marks, smoke/dust puffs, collision sparks, brake and start light glow
    ├── merge.js      bakes static meshes together to cut draw calls
    ├── input.js      keyboard + gamepad + touch, merged into analog controls
    ├── engines.js    petrol-engine synthesis: a different engine for each vehicle
    ├── audio.js      sound mixer: engines, opponents passing, tyre squeal, impacts (Web Audio, no files)
    └── hud.js        menu builder, HUD, minimap, banners, results table
```

### Tracks

A track is a list of about a dozen control points. They feed a closed `CatmullRomCurve3`, which is resampled into
evenly spaced points about 1.5 m apart. For each sample the code stores the tangent, a sideways vector and the
curvature. Everything else comes from those samples:

- **Road and curbs** are ribbons extruded sideways from the samples, with canvas-drawn textures (asphalt with lines,
  red/white curbs, checkered start line).
- **Lap progress:** each car tracks its nearest sample, searching only a small window around the last one, which is
  fast and can't jump across the map. A running "samples travelled" counter gives laps, positions and wrong-way
  detection.
- **Scenery** is scattered with a seeded RNG and rejected if it lands too close to the road. Trees, cacti and rocks
  are `InstancedMesh`es, so hundreds of them draw in a few calls.

### Physics (`car.js`)

This is an arcade "bicycle model" in 2D. Velocity is split into a forward and a sideways part:

- **Throttle** adds forward speed and tapers off toward top speed. **Brake** slows the car, then reverses it.
- **Steering** turns the heading at `speed / wheelbase × tan(steerAngle)`. The steering lock shrinks at high speed
  so the car stays controllable.
- **Grip** removes sideways velocity exponentially. The heading turns before the velocity catches up, so cars
  slide a little in every corner. Low-grip cars and the **handbrake** turn that slide into a drift.
- **Off-road** (beyond the curbs) lowers top speed by the vehicle's `offroad` factor and adds drag.
- Physics runs in fixed 1/120 s sub-steps, so handling is the same at any frame rate.
- **Car-to-car collisions** use two circles per car (front and rear) to approximate its length. Overlapping cars
  are pushed apart and exchange momentum.

### Nitro and slipstreaming

Drifting and following close behind another car fill the nitro tank. Burning it raises acceleration and top speed, lights
the exhausts and widens the camera. The AI uses it on long straights. A tow alone also adds up to 5% top speed.

### Cones and barriers (`props.js`)

Cones lead into each corner and barriers line the outside. Each is a small rigid body that sleeps until a car hits it,
then tumbles, slides and comes to rest. Barriers cost you a little speed, cones almost none. Restarting puts them back.

### Engine sounds (`engines.js`)

Each engine is built from its exhaust pulses, one per cylinder firing, in that engine's real firing pattern. The pulses
then pass through a throttle-controlled filter and fixed exhaust resonances. Revs follow road speed through the gears.

| Vehicle | Engine | Redline | Gears |
|---|---|---|---|
| Vortex GT | Flat-six | 8,200 rpm | 6 |
| Thunder V8 | Cross-plane V8 | 6,600 rpm | 5 |
| Apex F-1 | V10 | 17,500 rpm | 7 |
| Zip Kart | Two-stroke single | 13,500 rpm | 1 |
| Bruiser 4x4 | Supercharged big-block V8 | 5,400 rpm | 3 |

### Performance

Static scenery and car bodies are merged into one mesh per material (`merge.js`). Wheels, props, smoke, skid marks and
lamp glows are each drawn as instanced batches. The scene renders into a multisampled HDR target, and a bloom pass makes
the sun, headlights, flames and sparks glow.

### AI (`ai.js`)

AI cars run the same physics as yours. They only produce controls:

- **Steering:** aim at a point further ahead the faster they go, in a personal lane, biased toward the inside of
  upcoming corners.
- **Braking:** for every upcoming sample, the safe cornering speed is `√(lateralGrip / curvature)`. The car can only
  be going `√(v² + 2·brake·distance)` now, so it starts braking early enough.
- **Recovery:** if stuck, it reverses briefly with opposite lock.
- **Light rubber-banding:** AI cars far behind you gain up to 7% speed, and those far ahead lose up to 5%.

The AI was tuned with headless simulations of every vehicle on both tracks. Each one laps cleanly without leaving
the road.

## Ideas to extend

- More tracks: add an entry to `TRACKS` in `track.js` (control points, colours, scenery type)
- Elevation changes (give control points a `y` and tilt the cars to the road)
- Pickups, or a ghost car of your best lap
- Split-screen two-player using a second input set and `renderer.setScissor`
