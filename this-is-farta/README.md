# This is Farta 💨

A first-person zombie survival game for pre-teens, with one weapon. Scavenge a ruined, single-ink city for food. Most of
it is past its best, which is the point: whatever you eat becomes gas. When a zombie gets in front of you, you turn
around and let it have it.

No blood and no gore. Zombies end up stiff, gasping, floating, sprinting for a bathroom, or down a well.

## Run it

Browsers block ES modules from `file://`, so serve this folder with any static server:

```sh
cd this-is-farta
python3 -m http.server 8080
```

Then open http://localhost:8080. three.js r170 and the fonts load from CDNs, so you need an internet connection but
nothing to install.

## Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Walk |
| `Shift` | Run (makes you hungry faster) |
| Mouse | Look. Click once to capture the mouse |
| Click / `Space` | Turn around and toot |
| `E` | Search a container, eat food |
| `1`–`5`, `Q`, wheel | Choose your gas |
| `Esc` / `P` | Pause |
| `M` | Mute |

Gamepads work (right trigger toots, `A` eats, `Y` swaps), and touch devices get a stick and buttons.

### On a phone or tablet

Open the same page on a phone and the game switches to touch controls by itself: a thumb stick on the left (push it to the edge to run), swipe anywhere else to look, and **FART**, **EAT** and **SWAP** buttons on the right. Tap a gas slot to pick it, and the **❚❚** button pauses (sound on/off lives in the pause menu). Hold the phone sideways.

- **Android (Chrome):** the game goes fullscreen and locks to landscape when you press LET IT RIP. The phone buzzes when you toot or get bitten.
- **iPhone / iPad (Safari):** tap Share, then **Add to Home Screen**. Opened from the home screen icon it runs fullscreen, without the browser bars.
- Graphics are lighter on phones, and the resolution steps down by itself if the frame rate drops.

Menu options: **Spin camera** (turn it off if the 180° whip makes you dizzy), **Rear-view mirror**, and **Auto-toot**,
which fires by itself when a zombie is close.

## The menu

The world is drawn in one ink per day. Only food and gas have colour, so **if it has colour, it has gas**.

| Food | Gas | What happens to the zombie |
|---|---|---|
| Old Beans | light red | Stunned. Goes rigid, then topples backwards like a plank |
| Swamp Cabbage | green | Grabs its throat, gasps, drops to its knees, face-plants |
| Very Blue Cheese | blue | Inflates, floats away, pops, and raspberries around the sky |
| Power Prunes | purple | Gets the runs. Anyone it bumps into catches them too |
| **The Fartichoke** | gold | Fart, turn, *"THIS! IS! FARTA!"*, kick. Nearby zombies go bowling |
| Plain Cracker | none | Nothing. Very filling, though |
| Mystery Tin | pink "?" | Eaten on the spot, then a surprise: a burp (nothing), a squeak that confuses nearby zombies, a trumpet blast worth two free toots, or a rare **silent but deadly** that gasses every zombie within 10 m |

The fartichoke is real: it's a common nickname for the Jerusalem artichoke, a root packed with inulin, which people
can't digest and gut bacteria turn into a lot of gas. One appears each day under a golden beam. Use it near the plaza
facing the well for a bonus.

## Rules

- Gas every zombie to finish the day. Food and containers then restock, and you get a heart back.
- **Hats:** some zombies wear one. Gas them and it pops off; walk over it to keep it. Collect all 12 on the hat rack
  (menu or pause) and pick one for your hero to wear in the kick. Your collection is saved in the browser.
- **Biscuit**, a stray dog, follows you around. Every so often Biscuit sniffs out a bin that has food in it and sits
  beside it barking. Fart nearby and Biscuit lies down with paws over nose.
- Between days, **Radio Rubble** crackles on with a short survivor broadcast, read aloud. Add your own lines in `src/radio.js`.
- Your tummy holds 9 toots. Overeat and you have an **oopsie**: you lose a toot and it may attract more zombies.
- Out of gas? You can still squeak, which only pushes a zombie back.
- An empty food bar costs a heart every 8 seconds.
- Quick toots chain into a score multiplier.
- **Joggers** are fast (day 2). **Nose pegs** are immune to cabbage (day 2). **Chonks** need two toots (day 3).

## How it works

```
this-is-farta/
├── index.html      page, HUD, menus, import map
├── style.css
└── src/
    ├── main.js     renderer, colour grade, game loop, farting, the kick cinematic
    ├── foods.js    every food: stats, jokes, sound recipe and model. Start here to add one
    ├── zombies.js  AI and the reaction animations
    ├── sculpt.js   turns rings and blobs into one bendable, outlined mesh
    ├── rig.js      the skeleton, faces and costumes, plus the hero's poses
    ├── hands.js    your gloved hands and their gestures
    ├── city.js     procedural city, collision, flow-field navigation, containers
    ├── fx.js       gas puffs, confetti, shockwaves, ash
    ├── audio.js    synthesised sound and music
    ├── radio.js    the between-days radio messages
    ├── hats.js     the collectable hats. Add one by adding an entry
    ├── dog.js      Biscuit: model, following, sniffing, reactions
    ├── hud.js      meters, shouts, speech bubbles
    └── input.js    keyboard / mouse / gamepad / touch
```

- **One ink, plus gas.** The city uses only grey materials. The last pass maps low-saturation pixels to the day's ink
  and leaves saturated ones alone, which is why gas stands out.
- **Characters** are sculpted in code. Limbs are skins stretched over rings, and each point follows a blend of nearby
  joints (a `SkinnedMesh`), so elbows bend without gaps. A second, slightly larger inside-out copy draws the comic
  outline. There are ten zombie looks, all built while the page loads.
- **Your hands** have three joints per finger. Each gesture in `hands.js` is a position, a turn and four finger curls,
  and the hand eases from one to the next.
- **The fart sound** is a train of decaying pulses whose rate wanders at random, mixed with gated noise. Each food has
  its own recipe (start and end pitch, wobble, air, stutter), and no two come out the same.
- **The turn.** The view whips 180°, the cloud is emitted behind you, and a second camera draws the victim in a
  rear-view mirror before you whip back to see the reaction.
- **Zombies** walk straight at you when they can see you. Otherwise they follow a breadth-first distance field, rebuilt
  from your position every 0.4 s, so they come around buildings.
- **The shout** uses the browser's built-in speech synthesis, so the voice varies by device.

`window.farta` is a console handle: try `farta.give('farti')` then `farta.spawn('chonk')`.
