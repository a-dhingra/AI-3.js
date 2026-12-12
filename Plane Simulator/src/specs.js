// ─────────────────────────────────────────────────────────────────────────────
// Aircraft data. Every number the flight model and the model builder need.
//
// Body frame (metres, origin at the centre of gravity):
//   +X = right wing, +Y = up, −Z = nose (forward).
//
// Aerodynamics: lift coefficient CL = CL0 + CLa·α up to alphaStall, then it
// collapses. Drag CD = CD0 + k·CL² + gear/flaps/spoiler extras.
// Rates are the maximum commanded rotation rates (rad/s) at full authority,
// tau the time constants (s) with which the airframe reaches them (inertia).
// vRef is the airspeed (m/s) at which control surfaces reach full authority.
// ─────────────────────────────────────────────────────────────────────────────
const D = Math.PI / 180;

export const AIRCRAFT = [
  {
    id: 'skylark', name: 'Skylark 172', role: 'Civil · light trainer', category: 'civil',
    desc: 'Forgiving high-wing four-seater. Slow, stable, fixed gear. The best plane to learn on.',
    color: '#e8eef5', accent: '#c8102e',
    mass: 1100, S: 16.2, span: 11, length: 8.3,
    CL0: 0.35, CLa: 4.8, alphaStall: 15 * D, CD0: 0.032, k: 0.055,
    CDgear: 0.006, flapsCL: 0.6, flapsCD: 0.045, flapNotches: [0, 10, 20, 30], spoilers: false,
    engine: { type: 'prop', thrust: 3000, vmax: 85, spool: 0.6, count: 1 },
    rates: { pitch: 1.0, roll: 1.6, yaw: 0.6 }, tau: { pitch: 0.25, roll: 0.22, yaw: 0.35 },
    vRef: 30, vRotate: 28, vApproach: 33, vNe: 82, gLimit: 4.4,
    gearRetract: false, gearTime: 0, maxSink: 3.5,
    gear: [
      { id: 'nose', pos: [0, -0.45, -1.95], len: 0.6, r: 0.2, wheels: 1, steer: true },
      { id: 'left', pos: [-1.25, -0.5, 0.35], len: 0.62, r: 0.24, wheels: 1 },
      { id: 'right', pos: [1.25, -0.5, 0.35], len: 0.62, r: 0.24, wheels: 1 },
    ],
    eye: [-0.3, 0.42, -0.55], cockpit: 'ga',
    chase: { dist: 13, height: 3.2 }, shadow: 30, wheelbase: 2.3,
  },
  {
    id: 'viper', name: 'F-27 Viper', role: 'Military · jet fighter', category: 'military',
    desc: 'Single-seat multirole fighter. Huge roll rate, afterburner past 95% throttle, bubble canopy.',
    color: '#7c8796', accent: '#3a4452',
    mass: 12000, S: 28, span: 9.6, length: 15,
    CL0: 0.12, CLa: 3.6, alphaStall: 24 * D, CD0: 0.022, k: 0.12,
    CDgear: 0.02, flapsCL: 0.45, flapsCD: 0.03, flapNotches: [0, 20], spoilers: true,
    engine: { type: 'jet', thrust: 76000, afterburner: 54000, spool: 2.2, count: 1 },
    rates: { pitch: 1.3, roll: 4.2, yaw: 0.6 }, tau: { pitch: 0.13, roll: 0.1, yaw: 0.25 },
    vRef: 85, vRotate: 68, vApproach: 76, vNe: 420, gLimit: 9,
    gearRetract: true, gearTime: 3, maxSink: 5,
    gear: [
      { id: 'nose', pos: [0, -0.75, -4.6], len: 1.15, r: 0.3, wheels: 1, steer: true, retract: { axis: 'x', angle: 1.6 } },
      { id: 'left', pos: [-1.25, -0.75, 0.6], len: 1.2, r: 0.38, wheels: 1, retract: { axis: 'z', angle: 1.55 } },
      { id: 'right', pos: [1.25, -0.75, 0.6], len: 1.2, r: 0.38, wheels: 1, retract: { axis: 'z', angle: -1.55 } },
    ],
    eye: [0, 1.0, -4.15], cockpit: 'fighter',
    chase: { dist: 20, height: 4.5 }, shadow: 40, wheelbase: 5.2,
  },
  {
    id: 'atlas', name: 'C-40 Atlas', role: 'Military · tactical airlifter', category: 'military',
    desc: 'Four-turboprop cargo hauler. High wing, T-tail, rugged gear in side sponsons. Short-field capable.',
    color: '#6b7a5e', accent: '#4a553f',
    mass: 60000, S: 160, span: 40, length: 30,
    CL0: 0.4, CLa: 5.0, alphaStall: 14 * D, CD0: 0.028, k: 0.045,
    CDgear: 0.012, flapsCL: 0.85, flapsCD: 0.05, flapNotches: [0, 15, 30, 45], spoilers: false,
    engine: { type: 'turboprop', thrust: 190000, vmax: 230, spool: 1.4, count: 4 },
    rates: { pitch: 0.5, roll: 0.65, yaw: 0.28 }, tau: { pitch: 0.55, roll: 0.5, yaw: 0.8 },
    vRef: 60, vRotate: 55, vApproach: 62, vNe: 175, gLimit: 3,
    gearRetract: true, gearTime: 6, maxSink: 3.5,
    gear: [
      { id: 'nose', pos: [0, -1.9, -10.8], len: 1.0, r: 0.5, wheels: 2, steer: true, retract: { axis: 'x', angle: 1.55 } },
      { id: 'left1', pos: [-2.25, -1.85, -0.6], len: 0.95, r: 0.62, wheels: 1, retract: { lift: 1.5 } },
      { id: 'right1', pos: [2.25, -1.85, -0.6], len: 0.95, r: 0.62, wheels: 1, retract: { lift: 1.5 } },
      { id: 'left2', pos: [-2.25, -1.85, 1.2], len: 0.95, r: 0.62, wheels: 1, retract: { lift: 1.5 } },
      { id: 'right2', pos: [2.25, -1.85, 1.2], len: 0.95, r: 0.62, wheels: 1, retract: { lift: 1.5 } },
    ],
    eye: [-0.75, 1.25, -12.6], cockpit: 'airliner',
    chase: { dist: 52, height: 11 }, shadow: 70, wheelbase: 11.4,
  },
  {
    id: 'skyliner', name: 'Skyliner 320', role: 'Commercial · narrow-body twinjet', category: 'commercial',
    desc: 'The short-haul workhorse: 180 seats, two turbofans, spoilers and a full glass cockpit.',
    color: '#f2f4f7', accent: '#1d5fbf',
    mass: 65000, S: 122, span: 34, length: 37.6,
    CL0: 0.3, CLa: 5.5, alphaStall: 14 * D, CD0: 0.024, k: 0.045,
    CDgear: 0.015, flapsCL: 1.0, flapsCD: 0.06, flapNotches: [0, 10, 15, 25, 40], spoilers: true,
    engine: { type: 'jet', thrust: 240000, spool: 3.5, count: 2 },
    rates: { pitch: 0.5, roll: 0.75, yaw: 0.3 }, tau: { pitch: 0.5, roll: 0.45, yaw: 0.7 },
    vRef: 75, vRotate: 72, vApproach: 70, vNe: 260, gLimit: 2.5,
    gearRetract: true, gearTime: 6, maxSink: 3.2,
    gear: [
      { id: 'nose', pos: [0, -1.6, -12.6], len: 1.75, r: 0.38, wheels: 2, steer: true, retract: { axis: 'x', angle: 1.6 } },
      { id: 'left', pos: [-3.0, -1.35, 1.6], len: 2.25, r: 0.57, wheels: 2, retract: { axis: 'z', angle: 1.57 } },
      { id: 'right', pos: [3.0, -1.35, 1.6], len: 2.25, r: 0.57, wheels: 2, retract: { axis: 'z', angle: -1.57 } },
    ],
    eye: [-0.55, 0.95, -16.0], cockpit: 'airliner',
    chase: { dist: 60, height: 12 }, shadow: 80, wheelbase: 14.2,
  },
  {
    id: 'meridian', name: 'Meridian 900', role: 'Commercial · wide-body four-jet', category: 'commercial',
    desc: 'Long-haul giant: four engines, 18 main wheels, 300 tonnes. Plan every turn early.',
    color: '#f4f2ee', accent: '#b8862b',
    mass: 300000, S: 525, span: 64, length: 70,
    CL0: 0.3, CLa: 5.5, alphaStall: 14 * D, CD0: 0.024, k: 0.043,
    CDgear: 0.015, flapsCL: 1.05, flapsCD: 0.06, flapNotches: [0, 10, 20, 25, 30], spoilers: true,
    engine: { type: 'jet', thrust: 1040000, spool: 4.5, count: 4 },
    rates: { pitch: 0.38, roll: 0.55, yaw: 0.22 }, tau: { pitch: 0.8, roll: 0.75, yaw: 1.0 },
    vRef: 80, vRotate: 78, vApproach: 75, vNe: 270, gLimit: 2.5,
    gearRetract: true, gearTime: 8, maxSink: 3.0,
    gear: [
      { id: 'nose', pos: [0, -2.6, -25.5], len: 2.4, r: 0.62, wheels: 2, steer: true, retract: { axis: 'x', angle: 1.6 } },
      { id: 'bodyL', pos: [-1.9, -2.6, 3.2], len: 2.6, r: 0.62, wheels: 4, retract: { axis: 'z', angle: 1.5 } },
      { id: 'bodyR', pos: [1.9, -2.6, 3.2], len: 2.6, r: 0.62, wheels: 4, retract: { axis: 'z', angle: -1.5 } },
      { id: 'wingL', pos: [-5.8, -2.4, 0.8], len: 2.8, r: 0.62, wheels: 4, retract: { axis: 'z', angle: 1.55 } },
      { id: 'wingR', pos: [5.8, -2.4, 0.8], len: 2.8, r: 0.62, wheels: 4, retract: { axis: 'z', angle: -1.55 } },
    ],
    eye: [-0.65, 1.55, -31.0], cockpit: 'airliner',
    chase: { dist: 105, height: 20 }, shadow: 130, wheelbase: 28,
  },
];

export const aircraftById = (id) => AIRCRAFT.find((a) => a.id === id) ?? AIRCRAFT[0];

/** 0..1 bars for the menu cards. */
export function aircraftStats(a) {
  const tw = (a.engine.thrust + (a.engine.afterburner ?? 0)) / (a.mass * 9.81);
  return {
    speed: Math.min(1, a.vNe / 420),
    climb: Math.min(1, tw / 1.1),
    agility: Math.min(1, a.rates.roll / 4.2),
    size: Math.min(1, Math.log10(a.mass / 500) / Math.log10(300000 / 500)),
  };
}

/** Stall speed (m/s, sea level) for a given flap fraction, used for HUD hints. */
export function stallSpeed(a, flap = 0) {
  const clMax = a.CL0 + a.CLa * a.alphaStall + a.flapsCL * flap;
  return Math.sqrt((2 * a.mass * 9.81) / (1.225 * a.S * clMax));
}
