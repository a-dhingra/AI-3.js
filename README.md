# AI-3.js ✦

Eight [three.js](https://threejs.org) apps with no build step and no framework. In the first six, every model, texture,
track, island and sound is generated in code. Raftor and Lost-at-Sea also use image, model or audio files. Open `index.html` for a launcher gallery.

| App | Folder | What it is |
|---|---|---|
| **Three.js Odyssey** | [`Three.js Odyssey/`](./Three.js%20Odyssey/) | An interactive course: 13 chapters, each a live scene with an explanation and the running code in an editor you can change and re-run. |
| **Zib the Alien** 👽 | [`alien/`](./alien/) | A procedurally animated alien on a small planet, now with a Crystal Hunt score loop. |
| **Apex Rush** 🏁 | [`car-racing/`](./car-racing/) | Arcade racing: five vehicles, up to seven AI rivals, two circuits, keyboard, gamepad or touch. |
| **Skyward** ✈️ | [`Plane Simulator/`](./Plane%20Simulator/) | Flight sim: five aircraft, an island with two airports, live 3D cockpits and five camera views. |
| **Six Legs** 🐜 | [`six-legs/`](./six-legs/) | Open-world exploration as an ant: climb anything across three giant worlds. |
| **This is Farta** 💨 | [`this-is-farta/`](./this-is-farta/) | First-person comedy survival: scavenge dodgy food in a ruined city and gas the zombies with the results. |
| **Raftor** 🛶 | [`raftor/`](./raftor/) | Solo whitewater rafting on the Ganga, the Colorado and the Congo, in daylight, golden hour or a storm. |
| **Lost-at-Sea** ⛵ | [`lost-at-sea/`](./lost-at-sea/) | Arcade survival in a small boat: supplies, wreckage, sea life and steadily worse weather. |

Each folder has its own README with controls and an explanation of how it works.

## Run it

Browsers block ES modules from `file://`, so serve the repository root with any static server:

```sh
python3 -m http.server 8000
# or: npx serve .
```

Then open http://localhost:8000 for the launcher, or go straight to an app's folder. three.js loads from the
jsDelivr CDN (Raftor carries its own copy), so you need an internet connection but nothing to install.

**Play online:** https://a-dhingra.github.io/AI-3.js/ (GitHub Pages, served from the `main` branch).

## What's new in v2

**Apex Rush**
- **Nitro.** You fill the tank by drifting and by slipstreaming close behind a rival. `Shift` (gamepad LB/RB, touch Nitro) burns it for more acceleration and top speed. The AI fires it on straights.
- Exhaust flames, collision sparks, camera shake on impacts, a wider field of view and speed lines while boosting.
- Bloom, plus a sky with a sun disc and drifting clouds. Car bodies have rounded panels and clear-coat paint.
- **Fix:** the bonnet camera was buried in the car's bonnet, so the view was filled by a red blob.
- **Engine sounds.** Each vehicle now sounds like its own petrol engine: flat-six, cross-plane V8, V10, two-stroke and supercharged V8. You hear rivals pass, with Doppler shift.
- Cones and barriers you can knock over, a new menu and HUD, and about half as many draw calls.

**Skyward**
- Wingtip vapour trails when the wing is loaded (high G or near the stall). They're thicker in humid weather.
- Camera shake from stall buffet, G strain, runway roll, afterburner rumble, touchdowns and crashes.
- Bloom that follows the time of day: only the sun glows by day, and lights get halos at night.
- **Fix:** the runway numbers were blurry smears, because a 3 km runway is painted on one 256×4096 texture. They're now separate high-resolution decals.
- **Fix:** the orbit camera went blank (its position became NaN) after you changed aircraft.

**Zib the Alien: Crystal Hunt**
- Crystals take three eye blasts, tremble when damaged, shatter into tumbling physics shards and regrow after 25 s.
- Energy motes burst out and home in on Zib. Quick pickups chain a combo multiplier, and your best score is saved.
- Hit-stop and camera shake on a shatter, synthesized sound effects, an animated aurora, fireflies and shooting stars.

**Three.js Odyssey**
- New chapter 11, **Dynamics: Springs & Cloth**: semi-implicit Euler, damped springs with squash and stretch, and a Verlet cloth with constraints, wind, pins and a sphere collider. The capstone is now chapter 12.

**Six Legs**
- **Fix:** compass labels overlapped. The compass now has two lanes, and crowded markers collapse to icons.

**Repository**
- The root used to hold a duplicate copy of Three.js Odyssey. It's now a launcher gallery for every app.
- Every game exposes a small debug handle for tinkering in the console and for automated tests: `apexRush`, `__sim`, `zib`, `sixlegs`, `farta`.
