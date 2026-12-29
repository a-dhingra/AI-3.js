# Raftor (version 10)

Solo rafting in the browser on the Ganga, the Colorado and the Congo. Plain static files: no build step, no server code, no external requests.

## Play locally

    python3 -m http.server 8000

Open http://localhost:8000. Opening `index.html` directly from disk will not work, because browsers block JavaScript modules on `file://`.

## Play online

https://a-dhingra.github.io/AI-3.js/raftor/

Add `?river=ganga`, `?river=colorado` or `?river=congo` to link straight to one river, `&level=expert` for the harder version, `&mood=golden` or `&mood=storm` for the light, and `&view=chase` for the outside camera. `&lightning=off` removes lightning flashes, and `&touch` shows the touch controls on a computer.

## Light and weather

- **Day:** each river's own light. The Congo is overcast.
- **Golden hour:** a low sun ahead of you, glitter on the water and light shafts through spray.
- **Storm:** rain, wind, thunder and rougher water. Lightning flashes can be turned off on the menu, and start off if your system asks for reduced motion.

Moods are tuned in `src/mood.js`.

## Levels

- **Beginner:** long recovery stretches between rapids, and a dashed line on the chart showing the best route.
- **Expert:** no guide line on the chart; the calm water is cut out, extra rapids are added, and waves, holes, current and rock count all go up.

Both are tuned in `src/rivers.js` (`RIVERS` and `EXPERT`).

## Controls

| Key | Action |
| --- | --- |
| W / S | Paddle forward / back |
| A / D | Turn left / right |
| Q / E | Throw your weight left / right |
| V | First person or chase view |
| Mouse | Look around (wheel zooms the chase view) |
| Space (in the water) | Climb back in |
| R | Rescue line, when you are swimming or stuck |
| H | Show or hide the river chart |
| C / M / P | Centre view / mute / pause |

Phones and tablets get a stick and buttons. The pause menu can take you back to the start of the last rapid.

## Where things are

| File | What it does |
| --- | --- |
| `src/rivers.js` | Every tunable per river: rapids, wave height, speed, holes, colours, light |
| `src/river.js` | Path, current, standing waves, holes, foam. Shared by physics and water shader |
| `src/physics.js` | Raft buoyancy, paddling, collisions, capsizing, swimming |
| `src/world.js`, `src/water.js` | Terrain, rocks, plants, sky, water rendering |
| `src/cockpit.js` | Raft, double-bladed paddle, gloves, sleeves and stroke animation |
| `src/rider.js` | The paddler seen from the chase view |
| `src/mood.js` | Light, storm, rain, lightning, birds |
| `src/hud.js` | River chart and touch controls |
| `src/fx.js`, `src/audio.js` | Spray, bloom, light shafts, lens water, final image, sound |

Detail is chosen from the graphics card, and render resolution then adjusts to keep the frame rate up.

## About the rivers

The named rapids are real, but each course is a condensed, invented run: long flat stretches are removed, and channel shapes, wave sizes and rock positions are designed for play. Do not use it to plan a trip.

## Credits

- Reference photos, plus the whitewater and wet-surface textures cut from them: supplied by the project owner (Gemini-generated).
- Rock scans, ground textures, plants and skies: [Poly Haven](https://polyhaven.com), CC0.
- River, bird and splash recordings: [Wikimedia Commons](https://commons.wikimedia.org), public domain (`Shallow small river with stony riverbed`, `Birds forest`, `Bathtub water splashes`).
- Hand models: [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles), MIT, see `models/LICENSE-hands.txt`.
- Ideas for the storm light, chase view, chart and rescue came from [Coastliner: Nabeul Edition](https://github.com/Bechir-Lahoueg/Coastliner-NabeulEdition). No code or images were taken from it.
- [three.js](https://threejs.org), MIT. Barlow Condensed, SIL Open Font License. Licences are in `vendor/`.
