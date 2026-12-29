# Lost-at-Sea ⛵

Arcade survival in a small boat with no radio and no coordinates. Pick a sailboat or one of two motorboats, then stay
afloat as the sea goes from calm to rough, chaotic and stormy.

**Play online:** https://a-dhingra.github.io/AI-3.js/lost-at-sea/

## Run it

Serve the repository root with any static server, then open `/lost-at-sea/`:

```sh
python3 -m http.server 8000
```

three.js r187 loads from the jsDelivr CDN, so you need an internet connection but nothing to install.

## Controls

| Input | Action |
|---|---|
| `A` / `D` or left / right | Steer |
| `W` / `S` or up / down | Faster, slower and reverse (opens and furls the sail on the sailboat) |
| Mouse or finger | Hold on the sea to steer towards that spot |
| `C` | Over-the-shoulder or wider view |
| `P` | Pause |

Touch devices get on-screen buttons.

## How to last longer

- Collect crates, bottles, life rings and compasses. Motorboats also need the red fuel cans.
- Avoid planks, barrels, rocks and whirlpools.
- Meet big waves bow first, above all the rogue wave in a storm.

## Options

Add `?quality=low`, `medium` or `high` for the water, and `?fx=0`, `1` or `2` for shadows and glow. Both adjust themselves
by default.

## Files

| File | What it is |
|---|---|
| `index.html` | The game. Tuning constants are at the top of the script |
| `shared/textures.js`, `shared/boats.js` | Packed textures, icons and boat pictures |
| `shared/cozywater.js` | Water library |

## Credits

- Water: [Cozywater](https://github.com/LeanEntropy/cozywater) 0.4.2 by Ohad Barzilay (Civax), MIT. The licence is at the top of `shared/cozywater.js`.
- [three.js](https://threejs.org), MIT.
- Textures, icons and boat pictures are made from Gemini-generated reference images.
