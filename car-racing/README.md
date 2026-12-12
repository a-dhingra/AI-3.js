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

Then open http://localhost:8080. three.js r170 loads from the jsDelivr CDN, so you need an internet connection but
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

On touch devices, on-screen steering, gas, brake and drift buttons appear.

## The vehicles

| Vehicle | Character |
|---|---|
| **Vortex GT** (sports coupe) | Balanced and forgiving. The default. |
| **Thunder V8** (muscle car) | Big acceleration and low grip: drifts easily. |
| **Apex F-1** (open-wheel) | Highest top speed and grip, but crawls on grass. |
| **Zip Kart** | Low top speed, but it turns very sharply and nearly matches the GT on twisty tracks. |
| **Bruiser 4x4** (monster truck) | Slowest on tarmac, but barely slowed off-road, so it can cut corners. |

Each vehicle is a set of numbers in `src/vehicles.js`: `maxSpeed`, `accel`, `brake`, `grip`, `steer`, `offroad`,
`wheelbase`. Edit them to retune a car, or copy an entry and a `build*` function to add a new one.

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
    ├── effects.js    skid marks (instanced ring buffer) + smoke/dust puffs
    ├── input.js      keyboard + gamepad + touch, merged into analog controls
    ├── audio.js      synthesised engine note and tyre squeal (Web Audio, no files)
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
- Nitro boost, pickups, or a ghost car of your best lap
- Split-screen two-player using a second input set and `renderer.setScissor`
