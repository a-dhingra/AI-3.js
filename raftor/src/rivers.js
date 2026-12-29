// River definitions. Distances in metres, speeds in m/s. s runs downstream from the put-in;
// n runs across the river (positive = river right when facing downstream).
// Each course is a condensed run: real rapids, in downstream order, with the flat miles between them removed.
export const RIVERS = {
  ganga: {
    id: 'ganga', name: 'Ganga', place: 'Shivpuri to Rishikesh, India',
    blurb: 'Glacial green water between forested Himalayan foothills and white boulder beaches.',
    feel: 'Fast, technical, forgiving between drops',
    seed: 11, len: 1720, hw: 19, v0: 2.5,
    curve: [[0.42, 610, 0.4], [0.24, 330, 2.0]],
    water: [0.05, 0.125, 0.108], scatter: [0.13, 0.31, 0.25], bed: [0.36, 0.38, 0.29],
    sunAz: -0.75, sun: [3.3, 2.95, 2.4], amb: [0.42, 0.5, 0.62], bounce: [0.17, 0.17, 0.13],
    fog: [0.56, 0.64, 0.7], fogD: 0.00165, exposure: 0.74,
    cliff: 'aerial_rocks_02', ground: 'ganges_river_pebbles', soil: 'forest_leaves_02',
    cliffTint: [0.95, 1.05, 0.95], groundTint: [1.9, 1.85, 1.75], soilTint: [0.36, 0.56, 0.24],
    rockTint: [0.92, 0.95, 0.95], rockDesat: 0.85, rockGain: 1.75, bankRocks: 0.95, rockR: [1.1, 2.7],
    veg: [[0, 13, 1], [1, 10, 1.2], [2, 9, 1.1], [3, 3.4, 0.8]],
    birds: 0.35, bridge: 1690,
    rapids: [
      { name: 'Roller Coaster', at: 170, L: 110, v: 5.4, A: 0.95, drop: 2.2, hw: 16, rocks: 3, holes: [] },
      { name: 'Return to Sender', at: 440, L: 85, v: 5.6, A: 0.9, drop: 2.3, hw: 15, rocks: 5, holes: [[46, -4, 6, 0.9]] },
      { name: 'Double Trouble', at: 690, L: 130, v: 5.6, A: 0.95, drop: 2.6, hw: 16, rocks: 6, holes: [[25, 4, 5, 0.9], [88, -4, 5, 1.0]] },
      { name: 'Golf Course', at: 990, L: 140, v: 6.4, A: 1.35, drop: 3.6, hw: 15, rocks: 6, holes: [[34, 3, 7, 1.25], [92, -5, 5, 1.0]] },
      { name: 'Club House', at: 1290, L: 90, v: 5.7, A: 1.0, drop: 2.2, hw: 16, rocks: 4, holes: [[40, -3, 5, 0.9]] },
      { name: 'Terminator', at: 1500, L: 95, v: 6.0, A: 1.15, drop: 2.6, hw: 16, rocks: 5, holes: [[50, 4, 6, 1.1]] },
    ],
  },
  colorado: {
    id: 'colorado', name: 'Colorado', place: 'Grand Canyon, United States',
    blurb: 'Long calm pools that end in short, violent drops, a mile below the canyon rim.',
    feel: 'Big waves, hard canyon walls, desert light',
    seed: 23, len: 1900, hw: 25, v0: 2.2,
    curve: [[0.5, 690, 1.0], [0.2, 380, 0.2]],
    water: [0.075, 0.105, 0.066], scatter: [0.22, 0.28, 0.17], bed: [0.34, 0.25, 0.15],
    sunAz: 0.9, sun: [3.9, 3.35, 2.65], amb: [0.36, 0.44, 0.62], bounce: [0.34, 0.2, 0.12],
    fog: [0.6, 0.63, 0.72], fogD: 0.0008, exposure: 0.7,
    cliff: 'cliff_side', ground: 'sandy_gravel_02', soil: 'red_laterite_soil_stones',
    cliffTint: [1.2, 1.3, 1.36], groundTint: [1.2, 1.17, 1.08], soilTint: [1.9, 1.7, 1.45],
    rockTint: [1.0, 0.86, 0.76], rockDesat: 0.55, rockGain: 1.25, bankRocks: 0.8, rockR: [1.4, 3.2],
    veg: [[0, 3.6, 1], [1, 3.0, 1], [2, 1.3, 1.6], [3, 7, 0.08]],
    birds: 0.08,
    rapids: [
      { name: 'Hance', at: 170, L: 150, v: 6.0, A: 1.05, drop: 3.6, hw: 22, rocks: 11, holes: [[60, 5, 7, 1.0]] },
      { name: 'Sockdolager', at: 510, L: 130, v: 6.6, A: 1.5, drop: 3.6, hw: 18, rocks: 2, holes: [] },
      { name: 'Horn Creek', at: 830, L: 100, v: 6.6, A: 1.4, drop: 3.2, hw: 18, rocks: 4, holes: [[26, -5, 7, 1.2], [58, 5, 6, 1.1]] },
      { name: 'Granite', at: 1110, L: 130, v: 6.7, A: 1.5, drop: 3.5, hw: 18, rocks: 4, holes: [[70, 5, 7, 1.2]] },
      { name: 'Crystal', at: 1390, L: 130, v: 6.9, A: 1.5, drop: 3.8, hw: 19, rocks: 7, holes: [[38, -4, 9, 1.5]] },
      { name: 'Lava Falls', at: 1690, L: 120, v: 7.3, A: 1.75, drop: 4.6, hw: 21, rocks: 6, holes: [[18, 0, 9, 1.55], [62, 6, 7, 1.4]] },
    ],
  },
  congo: {
    id: 'congo', name: 'Congo', place: 'Livingstone Falls, DR Congo',
    blurb: 'More water than any river but the Amazon, forced through black rock under a storm sky.',
    feel: 'Enormous waves, long swims, no small mistakes',
    seed: 37, len: 1900, hw: 46, v0: 3.1,
    curve: [[0.36, 760, 0.2], [0.16, 410, 1.5]],
    water: [0.092, 0.07, 0.038], scatter: [0.26, 0.19, 0.1], bed: [0.2, 0.15, 0.08],
    sunAz: 0.5, sun: [0.85, 0.83, 0.78], amb: [0.78, 0.83, 0.88], bounce: [0.16, 0.17, 0.11],
    fog: [0.62, 0.67, 0.69], fogD: 0.0026, exposure: 0.86,
    cliff: 'lichen_rock', ground: 'coast_sand_rocks_02', soil: 'forest_leaves_02',
    cliffTint: [1.0, 1.0, 1.0], groundTint: [0.95, 0.95, 0.85], soilTint: [0.3, 0.46, 0.17],
    rockTint: [0.8, 0.82, 0.8], rockDesat: 0.9, rockGain: 0.62, bankRocks: 1.0, rockR: [2.0, 4.6],
    veg: [[0, 26, 1.5], [1, 23, 1.5], [2, 8, 1.7], [3, 2.6, 1.7]],
    birds: 0.5,
    rapids: [
      { name: 'Kinsuka', at: 180, L: 170, v: 6.4, A: 1.4, drop: 3.0, hw: 40, rocks: 10, holes: [[80, 8, 9, 1.2]] },
      { name: 'Isangila', at: 570, L: 190, v: 7.0, A: 1.7, drop: 3.8, hw: 38, rocks: 9, holes: [[60, -9, 10, 1.4], [130, 9, 9, 1.4]] },
      { name: 'Inga', at: 1000, L: 280, v: 8.0, A: 2.1, drop: 7.0, hw: 34, rocks: 8, holes: [[70, 7, 12, 1.8], [160, -9, 12, 1.9]] },
      { name: 'Yelala', at: 1530, L: 220, v: 7.6, A: 1.85, drop: 5.5, hw: 36, rocks: 10, holes: [[60, -7, 11, 1.6], [150, 8, 10, 1.6]] },
    ],
  },
};

// Expert: the same rivers with the calm water cut out, extra rapids added, and everything bigger.
// Rapids are laid end to end from `at0` with `gap` metres between them, so only sizes need tuning here.
export const EXPERT = {
  ganga: {
    place: 'The Wall to Rishikesh, India', feel: 'Tight, steep and rocky, one after another',
    v0: 3.4, clear: 3.2, edgeRocks: .2, at0: 130, gap: 78,
    rapids: [
      { name: 'The Wall', L: 120, v: 6.9, A: 2.29, drop: 4.4, hw: 15, rocks: 8, holes: [[42, 3, 7, 1.72]] },
      { name: 'Black Money', L: 80, v: 6.2, A: 1.77, drop: 2.8, hw: 15, rocks: 7, holes: [] },
      { name: 'Three Blind Mice', L: 120, v: 6.4, A: 1.96, drop: 3.4, hw: 15, rocks: 8, holes: [[24, -4, 5, 1.38], [58, 4, 5, 1.38], [92, -4, 5, 1.49]] },
      { name: 'Cross Fire', L: 90, v: 6.3, A: 1.9, drop: 2.8, hw: 15, rocks: 7, holes: [[44, 3, 6, 1.49]] },
      { name: 'Roller Coaster', L: 130, v: 6.8, A: 2.36, drop: 3.6, hw: 16, rocks: 5, holes: [] },
      { name: 'Return to Sender', L: 90, v: 6.4, A: 1.96, drop: 3.2, hw: 14, rocks: 7, holes: [[46, -4, 7, 1.61]] },
      { name: 'Double Trouble', L: 130, v: 6.6, A: 2.1, drop: 3.8, hw: 15, rocks: 8, holes: [[25, 4, 6, 1.61], [88, -4, 6, 1.72]] },
      { name: 'Golf Course', L: 150, v: 7.2, A: 2.55, drop: 5.0, hw: 15, rocks: 8, holes: [[34, 3, 8, 1.95], [96, -5, 6, 1.72]] },
      { name: 'Club House', L: 95, v: 6.5, A: 2.1, drop: 3.2, hw: 15, rocks: 7, holes: [[40, -3, 6, 1.61]] },
      { name: 'Terminator', L: 110, v: 7.0, A: 2.43, drop: 3.8, hw: 15, rocks: 8, holes: [[30, 4, 7, 1.84], [78, -4, 6, 1.72]] },
    ],
  },
  colorado: {
    feel: 'The biggest drops in the canyon, no pools to rest in',
    v0: 3.2, clear: 3.4, edgeRocks: .18, at0: 130, gap: 84,
    rapids: [
      { name: 'Hance', L: 160, v: 7.0, A: 1.7, drop: 5.0, hw: 21, rocks: 15, holes: [[60, 5, 8, 1.5], [115, -5, 7, 1.4]] },
      { name: 'Sockdolager', L: 140, v: 7.5, A: 2.1, drop: 4.8, hw: 18, rocks: 5, holes: [[84, 5, 6, 1.4]] },
      { name: 'Grapevine', L: 120, v: 7.2, A: 1.9, drop: 4.2, hw: 17, rocks: 7, holes: [[50, -4, 7, 1.5]] },
      { name: 'Horn Creek', L: 110, v: 7.5, A: 2.05, drop: 4.4, hw: 17, rocks: 7, holes: [[26, -5, 8, 1.7], [64, 5, 7, 1.6]] },
      { name: 'Salt Creek', L: 85, v: 7.0, A: 1.7, drop: 3.0, hw: 17, rocks: 7, holes: [[42, 4, 6, 1.4]] },
      { name: 'Granite', L: 140, v: 7.6, A: 2.1, drop: 4.8, hw: 17, rocks: 7, holes: [[40, -5, 7, 1.5], [88, 5, 8, 1.7]] },
      { name: 'Hermit', L: 140, v: 7.8, A: 2.35, drop: 4.4, hw: 18, rocks: 3, holes: [] },
      { name: 'Crystal', L: 140, v: 7.8, A: 2.1, drop: 5.2, hw: 18, rocks: 10, holes: [[38, -4, 10, 1.95], [96, 5, 7, 1.6]] },
      { name: 'Upset', L: 105, v: 7.3, A: 1.95, drop: 4.0, hw: 17, rocks: 6, holes: [[62, 3, 9, 1.8]] },
      { name: 'Lava Falls', L: 140, v: 8.3, A: 2.4, drop: 6.4, hw: 20, rocks: 9, holes: [[18, 0, 10, 2.0], [62, 6, 8, 1.8], [104, -5, 7, 1.6]] },
    ],
  },
  congo: {
    feel: 'House-sized waves with almost nothing between them',
    v0: 4.2, clear: 4, edgeRocks: .16, at0: 140, gap: 92,
    rapids: [
      { name: 'Kinsuka', L: 180, v: 7.4, A: 1.79, drop: 4.2, hw: 38, rocks: 15, holes: [[60, 8, 10, 1.6], [125, -8, 9, 1.5]] },
      { name: 'Mowa', L: 150, v: 7.5, A: 1.84, drop: 3.8, hw: 36, rocks: 13, holes: [[70, -7, 10, 1.7]] },
      { name: 'Zinga', L: 160, v: 7.8, A: 1.98, drop: 4.4, hw: 35, rocks: 12, holes: [[50, 8, 10, 1.8], [110, -8, 10, 1.7]] },
      { name: 'Isangila', L: 200, v: 8.0, A: 2.07, drop: 5.2, hw: 35, rocks: 13, holes: [[60, -9, 11, 1.9], [135, 9, 10, 1.8]] },
      { name: 'Inga', L: 300, v: 9.0, A: 2.48, drop: 9.5, hw: 32, rocks: 12, holes: [[70, 7, 13, 2.2], [160, -9, 13, 2.3], [235, 8, 11, 2.0]] },
      { name: 'Yelala', L: 240, v: 8.6, A: 2.25, drop: 7.5, hw: 33, rocks: 15, holes: [[60, -7, 12, 2.0], [150, 8, 12, 2.1]] },
    ],
  },
};
export function course(id, level = 'beginner') {
  const base = RIVERS[id]; if (level !== 'expert') return { ...base, level: 'beginner' };
  const x = EXPERT[id]; let at = x.at0; const rapids = x.rapids.map(r => { const o = { ...r, at }; at += r.L + x.gap; return o; }), len = Math.round(at + 40);
  return { ...base, ...x, level, rapids, len, bridge: base.bridge && len - 30 };
}
