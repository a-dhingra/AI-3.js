# Skyward ✈️ — three.js flight simulator

Fly five aircraft (civil, military and commercial) around a procedural island with two working airports.
You can fly from the cockpit or watch from outside, where the landing gear, control surfaces, flaps,
spoilers, propellers and fans all move as you fly. Everything is generated in code: models, terrain,
runway markings, instruments and engine sound. There are no asset files.

## Run it

Browsers block ES modules from `file://`, so serve the folder:

```sh
cd "Plane Simulator"
python3 -m http.server 8080
```

Then open http://localhost:8080. three.js r188 loads from the jsDelivr CDN, so you need an internet
connection but nothing to install.

## Aircraft

| Aircraft | Type | Notes |
|---|---|---|
| **Skylark 172** | Civil light trainer | High wing, fixed gear, slow and forgiving. Lifts off at ~57 kt in ~260 m. |
| **F-27 Viper** | Military jet fighter | ~240°/s roll, 9 g, afterburner above 95% throttle, bubble canopy with a working HUD, wing-tip missiles, all-moving tail. |
| **C-40 Atlas** | Military transport | Four turboprops, high wing, T-tail, cargo ramp tail, gear that retracts into side sponsons. |
| **Skyliner 320** | Commercial narrow-body | Twin turbofans, 5 flap settings, spoilers, inward-folding main gear, glass cockpit. |
| **Meridian 900** | Commercial wide-body | Four engines, 300 t, four-wheel bogies (18 wheels), slow and heavy to manoeuvre. |

## Views

| Key | View |
|---|---|
| `1` | **Cockpit** (first person). Each aircraft has a 3D interior: yokes or a centre stick, throttle levers, a flap lever and a gear lever, all moving with your inputs. Live glass displays show the flight display, engines and systems, and a compass with a bearing to the runway. The fighter has a see-through HUD glass. Drag to look around; it springs back when released. The wheel zooms. |
| `2` | **Chase** (third person). Follows your heading but keeps the horizon level. Drag to swing around, wheel to zoom. |
| `3` | **Orbit**. Free camera around the aircraft, the best view for watching gear and control surfaces. |
| `4` | **Tower**. From the nearest control tower, zooming to keep you framed. |
| `5` | **Fly-by**. A fixed spot ahead of you; the aircraft passes the camera. |

`C` cycles through the views and double-click recentres the camera. A bar at the bottom of the screen
shows every control position in all views: stick, rudder, throttle, flap notches, three gear lights,
brakes, spoilers, trim, lights and flight assist.

## Controls

| Keyboard | Gamepad | Action |
|---|---|---|
| `S` / `↓` · `W` / `↑` | Left stick | Pitch up · down. The menu can swap these to "arcade" style. |
| `A` `D` / `←` `→` | Left stick | Roll |
| `Q` `E` | LB / RB | Rudder; also steers the nose wheel on the ground |
| `R` · `F` (hold) | RT · LT | Throttle up · down. `X` cuts to idle. |
| `V` · `B` | D-pad ↓ · ↑ | Flaps extend · retract, one notch |
| `G` | X | Landing gear |
| `Space` (hold) · `P` | A | Wheel brakes · parking brake |
| `K` | L3 | Spoilers / speed brake |
| `[` `]` | | Pitch trim (manual handling) |
| `Y` | | Flight assist on/off |
| `L` | D-pad ← | Lights (nav, strobes, landing light) |
| `N` | | Next destination runway (map line, bearing, glide slope) |
| `I` · `H` · `M` · `Esc` | Back · Start | HUD · help · mute · pause |
| `Backspace` | | Restart the flight |

On touch devices you get a virtual stick, a throttle slider and buttons. Drag the view to look around and pinch to zoom.

### How the controls are smoothed

- Keyboard axes **ramp in** (about 0.4 s to full) and **spring back** to centre, with a response curve.
  A tap gives a small correction and holding gives full deflection. Gamepad sticks get a dead zone and
  the same curve.
- Control surfaces move through actuators (about 70 ms lag), and each airframe has its own rotational
  inertia, so a fighter snaps and a 300 t jet leans into its turns.
- **Flight assist** (on by default) works like airliner fly-by-wire:
  - The stick commands a pitch or roll rate.
  - When you let go, the aircraft **holds its flight path and bank**. It rolls wings-level below 6° of
    bank and returns to 33° if banked further.
  - Turns are **automatically coordinated**.
  - **Stall protection** limits angle of attack to about 80% of the stall angle.
- **Manual** mode gives classic stability instead. The nose settles to the trimmed angle of attack,
  you trim with `[` `]`, and you can stall and spin.
- Nose-wheel steering lock shrinks with ground speed, so taxi turns stay controllable.

## Flying

**Take-off:** release the parking brake (`P`) and apply full throttle (`R`). At rotation speed, gently
pull back, then raise the gear (`G`) once climbing. Airliners should set flaps 1 (`V`) first.

**Landing:** the *Final approach* start puts you 8 km out on a 3° glide slope with gear and flaps down.
Two guides help you stay on it:
- The **PAPI lights** left of the runway show two white and two red lights when you're on the slope;
  more white means you're high.
- The navigation display and HUD show localizer and glide-slope deviation, and "HIGH", "LOW" or
  "ON SLOPE".

Hold the approach speed with the throttle, cut power over the threshold, and flare gently. After each
touchdown you get a rating based on sink rate:

| Sink rate | Rating |
|---|---|
| < 1 m/s | Butter |
| 1–2 m/s | Smooth |
| 2–3 m/s | Firm |
| > 3 m/s | Hard |
| > 1.8 × the aircraft's limit | Gear collapse (crash) |

**Warnings:** STALL (with a horn), PULL UP (terrain ahead within ~10 s), OVERSPEED, FLAP SPEED,
GEAR (low and slow with the gear up), OVER-G, BANK ANGLE and PARKING BRAKE.

**Crashes:** wing-tip or nose impacts, hitting the water, or very hard touchdowns end the flight with a
fireball. Tail strikes and engine-pod scrapes are reported but survivable.

## World

- **Harbor International:** 3,200 m runway, parallel taxiway, apron, terminal, tower and hangars,
  next to a town and the western bay.
- **Ridge Field:** 1,800 m runway on a plateau at 420 m, 14 km north-east among the mountains.
- **Runways** have painted numbers, threshold bars, touchdown-zone and aiming-point markings and rubber
  marks. They also have edge, centre-line, threshold and approach lights, and working PAPIs.
- **Time of day:** dawn, midday, sunset or night (with stars and lit town windows).
- **Weather:** clear, scattered or cloudy.

## How it works

```
Plane Simulator/
├── index.html          menu, HUD, help, pause/crash screens, touch controls
├── style.css
└── src/
    ├── main.js         game states, fixed-step loop, key actions, nav guidance, landing ratings, crash fx
    ├── specs.js        aircraft data: mass, wing area, lift/drag, thrust, rates, gear geometry, eye point
    ├── flight.js       6-DOF flight model + landing-gear / hull contact physics
    ├── parts.js        geometry kit: lofted fuselages, airfoil surfaces, hinged control surfaces, gear, engines
    ├── builds.js       the five airframes built from the kit
    ├── models.js       assembly, collision points from real geometry, animation of every moving part
    ├── cockpit.js      3D cockpit interiors, moving yokes / stick / levers, live screens, fighter HUD glass
    ├── instruments.js  canvas drawing: flight display, engines, nav display, HUD symbology
    ├── camera.js       cockpit / chase / orbit / tower / fly-by cameras
    ├── terrain.js      island height field, exact-match ground sampling, trees, town, sea, airport data
    ├── airports.js     runways, markings, taxiways, buildings, runway lights, PAPI
    ├── sky.js          sky shader, sun/moon, fog, stars, instanced billboard clouds
    ├── input.js        keyboard, mouse, gamepad, touch → smoothed axes
    ├── audio.js        Web Audio engine / jet / wind / stall horn synthesis
    └── hud.js          menu, screen HUD, data panel, controls panel, warnings, map
```

### Flight model (`flight.js`)

The model runs at a fixed 240 Hz.

- **Forces** are computed for real:
  - Lift `½ρV²S·CL(α)`, with a linear lift curve that collapses past the stall.
  - Drag from zero-lift drag, induced drag (reduced in ground effect), flaps, gear, spoilers and
    transonic wave drag.
  - Air density falls with altitude.
  - Thrust: propellers lose thrust with speed; jets spool up slowly and lose thrust with altitude.
- **Rotation** uses a commanded-rate model. Stick and rudder request roll, pitch and yaw rates, scaled
  by control authority, which grows with dynamic pressure. The airframe reaches those rates with its own
  time constant. Weathervane stability, angle-of-attack stability around the trim, stall nose-drop and
  wing-drop are added on top.
- **Landing gear:** every wheel is a spring-damper with rolling resistance, brakes and sideways tyre
  grip, applied as real forces and torques. That gives strut compression, rotation, nose-wheel steering
  and braking.
- **Crashes and scrapes:** collision points (wing tips, nose, belly, tail, engine pods) are read from
  the model's actual vertices.

**Tested in headless simulation** for every aircraft:
- Take-off from the runway.
- Turns with flight assist.
- An 8 km ILS-style approach flown by a test autopilot, landing at 0.2–1 m/s sink (the fighter at
  3 m/s) and braking to a stop on the runway.
- Manual-mode stall and recovery.
- Stall protection with assist on.
- Taxi turns, and the parking brake.

## Ideas to extend

- Wind and turbulence, crosswind landings
- Autopilot modes (heading / altitude hold, auto-land on the existing glide-slope data)
- Aircraft carrier for the fighter, aerial refuelling, formation AI traffic
- Replay of your last landing from the tower camera
