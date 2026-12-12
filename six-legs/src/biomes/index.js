import { buildHouse } from './house.js';
import { buildTree } from './tree.js';
import { buildStreet } from './street.js';

export const BIOMES = {
  house: { finds: 12, build: buildHouse, emoji: '🛋️', title: 'THE FLOOR', desc: 'A living room. Sofa underworld, a sleeping dog, cereal planets and a robo-vac you can ride.' },
  tree: { finds: 11, build: buildTree, emoji: '🌳', title: 'THE TREE', desc: 'Golden hour in the backyard. Climb 3 m of bark, meet the locals, dodge the birds.' },
  street: { finds: 11, build: buildStreet, emoji: '🌃', title: 'THE STREET', desc: 'Rainy neon night. A legendary fry, an oil-rainbow puddle, a lamp post summit. Cars!' },
};
export const BIOME_IDS = ['house', 'tree', 'street'];
