import { buildHouse } from './house.js';
import { buildTree } from './tree.js';
import { buildStreet } from './street.js';
import { buildDustbin } from './dustbin.js';

// hidden: stays off the world-select menu until you've found it
export const BIOMES = {
  house: { finds: 12, label: 'crumbs', build: buildHouse, emoji: '🛋️', title: 'THE FLOOR', desc: 'A living room. Sofa underworld, a sleeping dog, cereal planets and a robo-vac you can ride.' },
  tree: { finds: 11, label: 'honeydew', build: buildTree, emoji: '🌳', title: 'THE TREE', desc: 'Golden hour in the backyard. Climb 3 m of bark, meet the locals, dodge the birds. Avoid the spider.' },
  street: { finds: 11, label: 'sugar', build: buildStreet, emoji: '🌃', title: 'THE STREET', desc: 'Rainy neon night. A legendary fry, an oil-rainbow puddle, a lamp post summit. Cars!' },
  dustbin: { finds: 7, label: 'glitter', build: buildDustbin, emoji: '🌀', title: 'THE DUST BIN', desc: 'SECRET: inside the robo-vac. Everything it ever swallowed, ruled by the Dust Bunny King.', hidden: true },
};
export const BIOME_IDS = ['house', 'tree', 'street', 'dustbin'];
