# SIX LEGS 🐜

*The world is huge. You are not.*

An open-world three.js exploration game played as an ant. Crawl across three giant worlds (and one secret one), climb
**anything** (walls, table legs, a sleeping dog, a 3 m lamp post) and find hidden discoveries. Carry food home to grow
your colony, fight rival colonies, and outrun a spider that climbs as well as you do. Everything is procedural: models,
textures and sound are generated in code, and there are no asset files.

## Run it

Browsers block ES modules from `file://`, so serve this folder with any static server:

```sh
cd six-legs
python3 -m http.server 8080
```

Then open http://localhost:8080. three.js r188 and the fonts load from CDNs, so you need an internet connection but
nothing to install.

Shortcut for development: `?play=tree` (or `house` / `street` / `dustbin`) skips the menu. Add `&chill` to turn off
every attack.

## Controls

| Keyboard / mouse | Gamepad | Action |
|---|---|---|
| `W A S D` | Left stick | Crawl (relative to the camera) |
| Mouse (click to lock) / `←` `→` | Right stick | Look around |
| Wheel | | Zoom |
| `Shift` | L3 / RT | Sprint |
| `Space` | A | Jump, or let go of a wall/ceiling |
| `Q` | X | **Sniff**: reveals the nearest 3 secrets on the compass |
| `E` | B | **Bite**: knocks out an enemy ant in front of you (short cooldown) |
| `F` | RB / LB | **Power**: your skin's special move (see below). Hold it as Fire… |
| `R` | LT | **Lock on** to the enemy nearest the middle of the screen (again to let go). The camera tracks it, and bite, spit, dash and fire all aim at it |
| `Space` (mash) | A (mash) | Struggle free when the spider wraps you or a bird grabs you |
| `P` | Y | **Photo mode**: hides the HUD; `Space` saves a PNG |
| `Esc` | Start | Pause + world map (fast travel) |
| `M` | | Mute |

On touch devices you get a joystick, drag-to-look, pinch-to-zoom, photo and pause buttons, and four big buttons: BITE, POWER, RUN and JUMP (it turns into MASH!
when something has you). Tap the compass to sniff, and tap an enemy to lock on (tap empty space to let go). The first
time the game runs on a phone or a low-end computer it starts in the light quality preset (no tilt-shift, lower
resolution, fewer shadows and workers); switch *High quality* back on in the menu if your device can take it.

A **GOAL** line under your hearts always says what to do next: bring food home, follow a light beam, raid a colony,
or *MASH!* when something has you. It turns red when you're under attack. One-time tips wait for a calm moment instead
of popping up mid-fight.

## Ant powers (F)

Every skin has its own power. The ring in the bottom-right shows it and its cooldown, and the skin cards on the menu
list them too.

| Skin | Power | What it does |
|---|---|---|
| **Midnight** | 💨 SHADOW DASH | A fast burst forward that bowls over any enemy ant in the way |
| **Fire** | 🔥 FIRE BLOW | A flame cone that knocks out enemies in front of you. *Secret tactics:* there's more if you experiment… (hint: it involves holding F) |
| **Toxic** | 🧪 ACID SPIT | A glob of acid (with a little aim assist) that knocks out what it hits |
| **Gold** | 🛡️ GOLD ARMOR | 5 s of total invincibility: bites, birds, the spider, even stomps and cars bounce off |
| **Holo** | 👻 GHOST MODE | 6 s invisible: guards, the spider and birds ignore you |

<details><summary>Spoiler: Fire's secret tactics</summary>

Hold `F` for about a second to charge **INFERNO**, a 360° blast with a 20 s cooldown. It knocks out everything around
you, stuns the spider, and scares off a bird that's diving at you. Pressing `F` while a bird is carrying you burns you
free instantly. The game hints at this after your 4th Fire Blow.
</details>

## Hearts and dangers

You start with **3 hearts** (your colony can raise that to 5). They come back slowly on their own, and standing on your
colony hill refills them instantly. Getting hit flashes the screen red, knocks you back and gives you a moment of
invulnerability. **Chill mode** turns off every attack.

| Danger | Where | What happens |
|---|---|---|
| 👣 Giant sock stomp | THE FLOOR | Instant squish (telegraphed by a red ring: move, or get under something) |
| 🚗 Car | THE STREET road | Instant flattening |
| 🐦 Pigeon peck | THE STREET | −1 heart |
| 🦅 Bird | THE TREE | Grabs you and carries you off. **Mash Space** within ~3.6 s to drop free (no fall damage); fail and it drops you in its nest at the top of the tree |
| 🕷️ The spider | THE TREE | Waits in its web, leaps at you if you come within ~42 units, then chases (faster than you walk, slower than you sprint). If it catches you it wraps you in silk: **mash Space** within ~3 s or it's *WRAPPED UP*. Break free and it's stunned. It gives up after ~30 s or if you get ~110 units away, and climbs back to its web on a silk line |
| ⚠️ Rival colony guards | Every world | Red-eyed guards chase you when you get close. Before a bite they **rear up with glowing jaws** for about half a second: jump, dash, step back or bite first. If the lunge lands it's −1 heart and they back off. Outrun them and they give up |
| ☕ The coffee | THE FLOOR | Boiled |

## Colonies

**Rival colonies.** Every world has an enemy colony mound with 6–7 guards: **Gold** on THE FLOOR, **Fire** in THE TREE,
**Toxic** on THE STREET and **Holo** in the secret room. Wear the matching skin and they treat you as family. Knock out
**8 guards** (bite, powers or your escorts) and the colony surrenders for good, becomes your ally and pays you
**15 food**. Hostile colonies show ⚠️ on the compass.

**Your colony.** Every world has a 🏠 home hill (it's on the compass) with workers trundling around it. Food you pick
up rides on your back until you walk onto the hill to deliver it. You can only carry so much (you'll see *FULL*), and
dying drops what you carried back where you found it. While you carry food, glowing green pheromone dots drift off
toward home. Long trip? Any **friendly colony** (one you've raided, or one that matches your skin) will take your food
home for you at its mound, and when your back is full and you're far from home a **courier** worker tunnels up beside
you: walk into it to hand everything over (once every 40 s). Nothing can attack you at your hill. Delivered food levels the
colony up, the hill grows and more workers move in:

| Level | Food delivered | Perk |
|---|---|---|
| 1 | 0 | Carry 10 |
| 2 | 10 | Carry 15 |
| 3 | 25 | +1 heart (4) |
| 4 | 45 | 2 soldier escorts follow you and fight enemy ants and the spider |
| 5 | 70 | +1 heart (5), carry 25 |
| 6 | 100 | 4 soldier escorts |
| 7 | 140 | **Queen's Blessing**: super-fast sniff and fast heart regeneration |

The pause screen has a *Your colony* panel: level, population, food, hearts, carry capacity, escorts and progress to
the next level.

## The worlds

| World | Vibe | Highlights | Danger |
|---|---|---|---|
| **THE FLOOR** 🛋️ | Sunny living room | Sofa underworld, cereal-ring planets, the glowing phone, Mount Fluffy (a sleeping dog), a **rideable robo-vac**, the ceiling | 👣 Giant striped-sock footsteps; ☕ the coffee |
| **THE TREE** 🌳 | Golden-hour backyard | Root maze, glowing shrooms, worm, aphid ranch, the caterpillar, ladybug, spider web (sticky!), bird's nest, canopy summit | 🐦 Dive-bombing birds |
| **THE STREET** 🌃 | Rainy neon night | The legendary fry, oil-rainbow puddle, the drain (something blinks), skateboard grip tape (speed boost), gum (sticky), neon sign, lamp-post summit | 🚗 Cars on the road, 🐦 pigeons |
| **???** 🌀 | *Secret* | Hidden from the world map until you find it. The robo-vac's discovery card has a hint… | |

Each world has 11–12 discoveries (the secret one has 7) and ~50 glowing collectibles. Light beams mark undiscovered spots, and the compass shows
the real-world distance to them. Glowing cyan **gateways** (the gap under a door, a gap in the fence, the park) take you
between worlds. Danger is always telegraphed: a red ring locks onto your spot, so move away or **get under something**.
Nothing can hit you with a roof over your head.

Progress saves to `localStorage`, including colony food and which rival colonies you've raided. Saves from older
versions are migrated automatically, so your skins, finds and collectibles carry over. Skins unlock as you play:
**Fire** (3 finds), **Toxic** (20 collectibles delivered), **Gold** (visit 3 worlds), **Holo** (60 collectibles).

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
    ├── hazards.js      telegraphed strikes: sock stomp, bird grab/carry, pigeon peck, rolling tyre
    ├── spider.js       the 8-legged spider: same controller as the ant, plus its hunt state machine
    ├── colonies.js     rival colonies (guards AI, surrender) + your home hill (levels, workers, escorts)
    ├── powers.js       bite + the five skin powers (dash, fire/inferno, acid spit, gold armor, ghost)
    ├── effects.js      particles, ambient motes/pollen, rain, light beams, rings
    ├── hud.js          stats, compass, discovery cards, toasts, warnings
    ├── input.js        keyboard, pointer-lock mouse, gamepad, touch
    ├── audio.js        Web Audio ambience + SFX (synthesised)
    ├── textures.js     canvas textures, seeded RNG, sky dome
    └── biomes/         house.js · tree.js · street.js · dustbin.js — each returns a self-contained world description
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

The `Ant` class takes options (speed, hover height, scale, glowing eyes, physics rate), so the same controller drives
the spider (`Spider extends Ant` with its own 8-legged mesh), rival guards, workers and your soldier escorts. That's
why the spider can chase you up a branch: it climbs exactly the way you do. Enemies steer by projecting "towards the
target" onto the surface they're standing on, and the spider re-leaps when it gets stuck on the wrong side of a
branch.

### Building a world

```js
b.box({ p: [x, y, z], s: [w, h, d], rot: [rx, ry, rz], r: round, mat: '#hex', tag: 'sticky' });
b.capsule({ a: [...], b: [...], ra: 9, rb: 3, mat: bark });     // branches, table legs
b.cup({ p, r, h, t, mat });                                     // hollow: walk inside the mug
```

A biome's `build()` returns its name, colours, spawns, `discoveries` (`{ id, emoji, title, text, p, r }`), `gateways`,
collectible settings, hazard config, lights and an `update()` for its critters. Optional keys add the newer systems:
`rival: { type, p }` and `home: { p }` place the colonies, `spider: { web, n }` adds the spider, `nest` is where the
bird drops you, and `secret` is a hidden gateway on a moving prim (the robo-vac's yellow circle). Copy one to make a
new world and add it to `biomes/index.js` (set `hidden: true` to keep it off the map until it's visited).

### Look

ACES tone mapping, soft shadows from a sun whose shadow box follows the ant, bloom for neon and glow, and a
**tilt-shift "macro lens"** pass that makes everything look miniature (toggle it in the menu).

## Debugging

`window.sixlegs` exposes the live game: `sixlegs.ant.pos`, `sixlegs.travel('street')`, `sixlegs.hazards.timer = 0`
(force a strike), `sixlegs.save()`, `sixlegs.player` (hearts, mode, carry), `sixlegs.spider`, `sixlegs.rival`,
`sixlegs.home`, `sixlegs.addFood(45)` (jump the colony to level 4).

## Ideas to extend

- Another world: the kitchen counter, a garden pond with surface-tension walking, the inside of a backpack
- Pheromone trails you lay down and can follow back home
- Colony upgrades you choose (tunnels, a fungus farm, a bigger queen)
- More critters to befriend or fight
