// ─────────────────────────────────────────────────────────────────────────────
// Vehicle catalogue: handling stats + a procedural model builder for each.
//
// Every model is built from primitives and returned as:
//   root    Group placed at the car's ground position, rotated to its heading
//   body    Group inside root: everything that leans/rolls (not the wheels)
//   wheels  [{ steer, spin, r, w, front }]: steer turns about Y, spin rolls about X.
//           These are empty groups; WheelSet draws all cars' wheels in two draw calls
//   tails   positions of the brake lights inside body, used for their glow
//   rear    { x, z } of the rear wheels, used for skid marks
//   tailMat emissive material of the brake lights (brightens when braking)
//   flames  exhaust-flame groups, shown while the nitro is burning
//
// Convention: the vehicle faces +Z, its left side is +X, ground is y = 0.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeByMaterial } from './merge.js';

/**
 * Stats are in SI-ish arcade units:
 *  maxSpeed  m/s on tarmac          accel   m/s² from standstill
 *  brake     m/s² deceleration      grip    lateral slip decay rate (1/s), higher = more planted
 *  steer     steering lock multiplier
 *  offroad   top-speed multiplier on grass/sand
 *  wheelbase metres (sharper turning when shorter)
 *  radius    collision radius       cam     chase-camera scale (bigger vehicles sit the camera higher)
 *  eye       bonnet-camera height
 *  engine    sound and gear count, a key of ENGINES in engines.js
 */
export const VEHICLES = [
  {
    id: 'gt', name: 'Vortex GT', tag: 'Sports coupe', color: '#e63946',
    desc: 'The all-rounder: quick, stable, forgiving.',
    maxSpeed: 64, accel: 17, brake: 30, grip: 7.5, steer: 1.0, offroad: 0.45,
    wheelbase: 2.7, radius: 1.3, cam: 1, eye: 1.12, engine: 'flat6', build: buildCoupe,
  },
  {
    id: 'muscle', name: 'Thunder V8', tag: 'Muscle car', color: '#f4a261',
    desc: 'Brutal acceleration and a loose rear end. Loves to drift.',
    maxSpeed: 67, accel: 21, brake: 24, grip: 5.2, steer: 0.95, offroad: 0.45,
    wheelbase: 2.9, radius: 1.35, cam: 1.05, eye: 1.3, engine: 'v8', build: buildMuscle,
  },
  {
    id: 'formula', name: 'Apex F-1', tag: 'Open-wheel racer', color: '#2a9df4',
    desc: 'Fastest on tarmac with huge grip, but hopeless off it.',
    maxSpeed: 76, accel: 22, brake: 38, grip: 9.5, steer: 0.9, offroad: 0.3,
    wheelbase: 3.0, radius: 1.3, cam: 0.95, eye: 1.0, engine: 'v10', build: buildFormula,
  },
  {
    id: 'kart', name: 'Zip Kart', tag: 'Go-kart', color: '#8ac926',
    desc: 'Low top speed, but it changes direction instantly.',
    maxSpeed: 48, accel: 24, brake: 34, grip: 11, steer: 1.25, offroad: 0.4,
    wheelbase: 1.5, radius: 1.0, cam: 0.8, eye: 1.3, engine: 'twoStroke', build: buildKart,
  },
  {
    id: 'truck', name: 'Bruiser 4x4', tag: 'Monster truck', color: '#9b5de5',
    desc: 'Slow and heavy, but it barely notices the grass.',
    maxSpeed: 52, accel: 14, brake: 22, grip: 5.8, steer: 0.9, offroad: 0.88,
    wheelbase: 2.9, radius: 1.7, cam: 1.45, eye: 2.55, engine: 'blownV8', build: buildTruck,
  },
];

export const vehicleById = (id) => VEHICLES.find((v) => v.id === id) ?? VEHICLES[0];

/** 0..1 bars for the menu. */
export function vehicleStats(v) {
  return {
    speed: v.maxSpeed / 76,
    accel: v.accel / 24,
    handling: (v.grip / 11) * 0.6 + (v.steer / 1.25) * 0.4 * (2.4 / v.wheelbase) * 0.9,
    offroad: v.offroad / 0.88,
  };
}

// ── Shared materials (one set for all cars) ──────────────────────────────────
const shared = {
  glass: new THREE.MeshStandardMaterial({ color: 0x0d1420, metalness: 0.9, roughness: 0.08 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.3, roughness: 0.6 }),
  tyre: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 1, roughness: 0.25 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4 }),
  head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 3 }),
};

/** Build a vehicle model for the given spec and paint colour. */
export function buildVehicle(spec, color) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  // Clear-coated metallic paint: a glossy lacquer layer over a rougher metallic base.
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.6, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.5 });
  const mats = { ...shared, paint, tail: tailMat };
  const wheels = [];
  const tails = [];
  let rear = { x: 0.8, z: -1.3 };

  const ctx = {
    mats,
    body,
    tails,
    /** Box helper: size (w, h, l), centre (x, y, z), material, optional parent. */
    box(w, h, l, x, y, z, mat, parent = body) {
      // Paint and glass panels get softly rounded edges so highlights roll over them.
      const r = Math.min(w, h, l) * 0.3;
      const soft = (mat === paint || mat === shared.glass) && r > 0.02;
      const geo = soft ? new RoundedBoxGeometry(w, h, l, 2, Math.min(r, 0.14)) : new THREE.BoxGeometry(w, h, l);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    },
    sphere(r, x, y, z, mat) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      body.add(m);
      return m;
    },
    /** A wheel pair mirrored on ±x. */
    axle(x, z, r, w, front) {
      for (const s of [-1, 1]) {
        const steer = new THREE.Group();
        steer.position.set(s * x, r, z);
        const spin = new THREE.Group();
        steer.add(spin);
        root.add(steer);
        wheels.push({ steer, spin, r, w, front });
      }
      if (!front) rear = { x, z };
    },
  };

  spec.build(ctx);
  body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  mergeByMaterial(body);
  // Lamps and trim sit flush with the bodywork, so their shadows would never show.
  const trim = new Set([mats.tail, mats.head, mats.rim, mats.white]);
  for (const m of body.children) if (trim.has(m.material)) m.castShadow = false;

  // Exhaust flames: two additive cones behind the tail lights, hidden until the nitro fires.
  const ex = ctx.exhaust ?? { x: 0.4, y: 0.4, z: -2 };
  const flames = [];
  for (const sx of ex.x > 0.05 ? [-1, 1] : [0]) {
    const f = new THREE.Group();
    f.position.set(sx * ex.x, ex.y, ex.z);
    const outer = new THREE.Mesh(flameGeo, flameOuter);
    const inner = new THREE.Mesh(flameGeo, flameInner);
    inner.scale.setScalar(0.55);
    f.add(outer, inner);
    f.visible = false;
    body.add(f);
    flames.push(f);
  }
  return { root, body, wheels, rear, tailMat, tails, flames };
}

/** Draws every wheel of every car with two instanced meshes (tyres and rims). */
export class WheelSet {
  constructor(parent, cars) {
    this.cars = cars;
    const n = cars.reduce((sum, c) => sum + c.wheels.length, 0);
    const make = (segments, mat, castShadow) => {
      const geo = new THREE.CylinderGeometry(1, 1, 1, segments).rotateZ(Math.PI / 2); // axle along x
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };
    this.tyres = make(22, shared.tyre, true);
    this.rims = make(6, shared.rim, false);
    this.m = new THREE.Matrix4();
    this.s = new THREE.Vector3();
  }

  update() {
    let i = 0;
    for (const c of this.cars) {
      c.root.updateMatrixWorld();
      for (const { spin, r, w } of c.wheels) {
        this.tyres.setMatrixAt(i, this.m.copy(spin.matrixWorld).scale(this.s.set(w, r, r)));
        this.rims.setMatrixAt(i++, this.m.copy(spin.matrixWorld).scale(this.s.set(w + 0.02, r * 0.62, r * 0.62)));
      }
    }
    this.tyres.instanceMatrix.needsUpdate = this.rims.instanceMatrix.needsUpdate = true;
  }
}

// Flame cone points backwards (-Z) from its base at the exhaust tip.
const flameGeo = new THREE.ConeGeometry(0.13, 1, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
const flameOuter = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.2, 4.0), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const flameInner = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.5), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

// ── Individual models ────────────────────────────────────────────────────────
function lights(c, x, y, zf, zr, w = 0.42) {
  if (zf != null) for (const s of [-1, 1]) c.box(w, 0.12, 0.05, s * x, y, zf, c.mats.head);
  for (const s of [-1, 1]) {
    c.box(w, 0.1, 0.05, s * x, y, zr, c.mats.tail);
    c.tails.push(new THREE.Vector3(s * x, y, zr));
  }
  c.exhaust ??= { x: Math.min(x, 0.45), y: Math.max(0.28, y - 0.3), z: zr - 0.04 };
}

function buildCoupe(c) {
  const { paint, glass, dark } = c.mats;
  c.box(1.95, 0.16, 4.35, 0, 0.3, 0, dark);                          // skirts / floor
  c.box(1.9, 0.42, 4.3, 0, 0.56, 0, paint);                          // lower body
  c.box(1.86, 0.16, 1.5, 0, 0.83, 1.3, paint).rotation.x = 0.1;      // sloped hood
  c.box(1.5, 0.42, 1.9, 0, 0.98, -0.3, glass);                       // cabin glass
  c.box(1.46, 0.06, 1.45, 0, 1.21, -0.35, paint);                    // roof
  c.box(1.85, 0.05, 0.36, 0, 1.12, -1.98, dark);                     // spoiler wing
  for (const s of [-1, 1]) c.box(0.07, 0.3, 0.1, s * 0.6, 0.93, -1.95, dark);
  lights(c, 0.62, 0.64, 2.16, -2.16);
  c.axle(0.88, 1.35, 0.36, 0.3, true);
  c.axle(0.88, -1.35, 0.37, 0.32, false);
}

function buildMuscle(c) {
  const { paint, glass, dark, white, rim } = c.mats;
  c.box(2.0, 0.55, 4.8, 0, 0.66, 0, paint);
  c.box(0.6, 0.16, 0.9, 0, 1.0, 1.2, dark);                          // hood scoop
  c.box(1.66, 0.45, 1.8, 0, 1.16, -0.5, glass);
  c.box(1.62, 0.06, 1.4, 0, 1.4, -0.55, paint);
  for (const s of [-1, 1]) {
    c.box(0.22, 0.012, 4.82, s * 0.2, 0.94, 0, white);               // racing stripes
    c.box(0.22, 0.012, 1.42, s * 0.2, 1.44, -0.55, white);
  }
  for (const z of [-2.42, 2.42]) c.box(2.06, 0.15, 0.16, 0, 0.48, z, rim); // chrome bumpers
  c.box(1.9, 0.08, 0.3, 0, 1.0, -2.3, dark);                         // ducktail
  lights(c, 0.68, 0.72, 2.41, -2.41, 0.5);
  c.axle(0.92, 1.5, 0.4, 0.32, true);
  c.axle(0.94, -1.5, 0.44, 0.4, false);
}

function buildFormula(c) {
  const { paint, dark, glass } = c.mats;
  c.box(0.85, 0.42, 3.0, 0, 0.45, -0.2, paint);                      // monocoque
  c.box(0.45, 0.24, 1.5, 0, 0.36, 1.95, paint);                      // nose
  c.box(2.0, 0.05, 0.5, 0, 0.17, 2.6, dark);                         // front wing
  for (const s of [-1, 1]) {
    c.box(0.05, 0.22, 0.55, s * 1.0, 0.24, 2.6, paint);
    c.box(0.5, 0.36, 1.6, s * 0.62, 0.4, -0.35, paint);              // sidepods
    c.box(0.05, 0.5, 0.65, s * 0.66, 0.95, -2.05, paint);            // rear wing endplates
  }
  c.box(0.5, 0.48, 1.5, 0, 0.75, -0.95, paint);                      // engine cover
  c.box(0.3, 0.28, 0.4, 0, 1.0, -0.35, dark);                        // airbox
  c.box(1.3, 0.05, 0.45, 0, 1.02, -2.02, dark);                      // rear wing
  c.box(1.3, 0.05, 0.32, 0, 1.17, -2.15, dark);
  c.sphere(0.19, 0, 0.82, 0.2, c.mats.white);                        // driver helmet
  c.box(0.3, 0.07, 0.05, 0, 0.84, 0.38, glass);                      // visor
  lights(c, 0, 0.5, null, -2.3, 0.22);
  c.axle(0.98, 1.6, 0.36, 0.38, true);
  c.axle(0.96, -1.45, 0.39, 0.46, false);
}

function buildKart(c) {
  const { paint, dark, rim, glass } = c.mats;
  c.box(1.2, 0.1, 1.9, 0, 0.2, 0, dark);                             // chassis
  for (const s of [-1, 1]) c.box(0.24, 0.24, 1.0, s * 0.6, 0.33, 0, paint); // side pods
  c.box(1.0, 0.2, 0.42, 0, 0.3, 0.95, paint);                        // front bumper
  c.box(0.5, 0.1, 0.5, 0, 0.32, -0.25, dark);                        // seat base
  c.box(0.5, 0.45, 0.12, 0, 0.56, -0.5, dark);                       // seat back
  c.box(0.42, 0.5, 0.3, 0, 0.7, -0.28, paint);                       // driver torso
  c.sphere(0.21, 0, 1.12, -0.24, paint);                             // helmet
  c.box(0.3, 0.08, 0.06, 0, 1.13, -0.04, glass);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 20), dark);
  wheel.position.set(0, 0.72, 0.22);
  wheel.rotation.x = -1.0;
  c.body.add(wheel);
  c.box(0.42, 0.3, 0.32, 0.32, 0.4, -0.8, rim);                      // engine
  lights(c, 0.3, 0.32, null, -0.97, 0.18);
  c.axle(0.7, 0.7, 0.22, 0.22, true);
  c.axle(0.74, -0.72, 0.25, 0.3, false);
}

function buildTruck(c) {
  const { paint, dark, glass, rim, head } = c.mats;
  c.box(1.5, 0.3, 3.4, 0, 1.05, 0, dark);                            // frame
  c.box(2.1, 0.6, 3.9, 0, 1.6, 0.1, paint);                          // body
  c.box(1.9, 0.3, 1.6, 0, 2.05, -0.1, paint);                        // cabin base
  c.box(1.84, 0.44, 1.5, 0, 2.42, -0.1, glass);                      // windows
  c.box(1.9, 0.07, 1.6, 0, 2.67, -0.1, paint);                       // roof
  for (let i = 0; i < 4; i++) c.box(0.22, 0.14, 0.1, -0.5 + i * 0.33, 2.78, 0.55, head); // light bar
  c.box(1.9, 0.06, 0.06, 0, 2.72, 0.55, dark);
  for (const s of [-1, 1]) c.box(0.08, 0.7, 0.08, s * 0.85, 2.25, -1.4, rim); // roll bar
  c.box(1.78, 0.08, 0.08, 0, 2.6, -1.4, rim);
  for (const z of [-2.1, 2.2]) c.box(2.2, 0.26, 0.3, 0, 1.2, z, rim);
  lights(c, 0.75, 1.65, 2.06, -1.86, 0.4);
  c.axle(1.2, 1.45, 0.72, 0.6, true);
  c.axle(1.2, -1.45, 0.72, 0.6, false);
}
