// ─────────────────────────────────────────────────────────────────────────────
// Aircraft model assembly + per-frame animation of every moving part:
// ailerons, elevators, rudder, flaps, spoilers, landing-gear retraction,
// strut compression, nose-wheel steering, wheel spin, propellers, fan blades,
// afterburner glow and navigation / strobe / beacon / landing lights.
// The actual shapes of each aircraft live in builds.js.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { makeMaterials, gearUnit, navLight } from './parts.js';
import { BUILDERS } from './builds.js';

const D = Math.PI / 180;

export function buildAircraft(spec) {
  const m = makeMaterials(spec);
  const root = new THREE.Group();
  root.name = spec.id;
  const ctx = {
    spec, m, root,
    surf: { aileronL: [], aileronR: [], elevator: [], rudder: [], flap: [], spoilerL: [], spoilerR: [] },
    flaperon: false,
    props: [], fans: [], afterburners: [],
    nav: [], strobes: [], beacons: [],
    gear: [],
  };
  BUILDERS[spec.id](ctx);
  ctx.hull = computeHull(ctx);

  for (const g of spec.gear) {
    const unit = gearUnit(g, m);
    root.add(unit.pivot);
    ctx.gear.push(unit);
  }

  // Landing light (one spotlight, aimed slightly down the nose).
  const nose = spec.gear.find((g) => g.id === 'nose');
  const land = new THREE.SpotLight(0xfff4e0, 0, spec.length * 30, 0.32, 0.5, 1.2);
  land.position.set(0, nose.pos[1] - 0.2, nose.pos[2] - 0.5);
  land.target.position.set(0, nose.pos[1] - 6, nose.pos[2] - 80);
  root.add(land, land.target);
  ctx.landingLight = land;

  root.traverse((o) => {
    if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; }
  });
  return ctx;
}

/**
 * Collision points for the flight model, taken from the real geometry
 * (before the gear is attached): wing tips, nose, lowest belly points front /
 * middle / rear (tail strike), and the lowest points outboard (engine pods).
 */
function computeHull(ctx) {
  const L = ctx.spec.length;
  ctx.root.updateMatrixWorld(true);
  const best = {};
  const consider = (key, v, score) => { if (!best[key] || score < best[key].score) best[key] = { p: v.clone(), score }; };
  const v = new THREE.Vector3();
  ctx.root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      consider('tipL', v, v.x);
      consider('tipR', v, -v.x);
      consider('nose', v, v.z);
      if (v.z < -0.2 * L) consider('front', v, v.y);
      else if (v.z > 0.2 * L) consider('tail', v, v.y);
      else consider('belly', v, v.y);
      if (v.x < -0.12 * ctx.spec.span) consider('podL', v, v.y);
      if (v.x > 0.12 * ctx.spec.span) consider('podR', v, v.y);
    }
  });
  const kind = { tipL: 'tip', tipR: 'tip', nose: 'nose', front: 'belly', belly: 'belly', tail: 'tail', podL: 'pod', podR: 'pod' };
  return Object.entries(best).map(([k, b]) => ({ p: b.p, kind: kind[k], name: k }));
}

/** Add the standard light set at given body positions. */
export function addLights(ctx, { wingTipL, wingTipR, tail, beaconTop, beaconBottom }) {
  const s = Math.max(0.1, ctx.spec.span / 140);
  const add = (color, pos, list) => {
    const l = navLight(color, s);
    l.position.copy(pos);
    ctx.root.add(l);
    list.push(l);
    return l;
  };
  add(0xff2a2a, wingTipL, ctx.nav);
  add(0x2aff5a, wingTipR, ctx.nav);
  add(0xffffff, tail, ctx.nav);
  add(0xffffff, wingTipL.clone().add(new THREE.Vector3(0, 0, 0.3)), ctx.strobes);
  add(0xffffff, wingTipR.clone().add(new THREE.Vector3(0, 0, 0.3)), ctx.strobes);
  if (beaconTop) add(0xff2020, beaconTop, ctx.beacons);
  if (beaconBottom) add(0xff2020, beaconBottom, ctx.beacons);
}

const MAX = { aileron: 20 * D, elevator: 24 * D, rudder: 25 * D, flap: 38 * D, spoiler: 50 * D };

/**
 * st: the flight model's visual state:
 *   surf {elev, ail, rud} (−1..1, already smoothed), flap 0..1, spoiler 0..1,
 *   gearPos 0 (down) .. 1 (up), gear[] {compression, steer, wheelSpeed},
 *   rpm 0..1, afterburner 0..1, lights bool, t (seconds)
 */
export function animateAircraft(ctx, st, dt) {
  const { surf } = ctx;
  const flapMix = ctx.flaperon ? st.flap * 0.45 : 0;
  for (const s of surf.aileronR) s.rotation.x = -st.surf.ail * MAX.aileron + flapMix;
  for (const s of surf.aileronL) s.rotation.x = st.surf.ail * MAX.aileron + flapMix;
  for (const s of surf.elevator) s.rotation.x = -st.surf.elev * MAX.elevator;
  for (const s of surf.rudder) s.rotation.x = st.surf.rud * MAX.rudder;
  for (const s of surf.flap) s.rotation.x = st.flap * MAX.flap;
  // Spoilers: speed brake / ground spoilers, plus roll spoilers on the down-going wing.
  const sp = st.spoiler * MAX.spoiler;
  for (const s of surf.spoilerL) s.rotation.x = -Math.max(sp, Math.max(0, -st.surf.ail - 0.3) * 0.6 * MAX.spoiler);
  for (const s of surf.spoilerR) s.rotation.x = -Math.max(sp, Math.max(0, st.surf.ail - 0.3) * 0.6 * MAX.spoiler);

  // Landing gear
  ctx.gear.forEach((u, i) => {
    const g = u.spec;
    const gs = st.gear[i];
    const r = g.retract;
    const k = st.gearPos;
    if (r) {
      // Ease the motion so it starts and ends gently.
      const e = k * k * (3 - 2 * k);
      if (r.lift) u.pivot.position.y = g.pos[1] + e * r.lift;
      else u.pivot.rotation[r.axis] = e * r.angle;
    }
    u.pivot.visible = k < 0.999;
    u.slide.position.y = Math.min(gs.compression, g.len * 0.5);
    if (g.steer) u.steer.rotation.y = -gs.steer;
    for (const w of u.wheels) w.rotation.x -= (gs.wheelSpeed / g.r) * dt;
  });

  // Engines
  for (const p of ctx.props) {
    p.group.rotation.z += (8 + st.rpm * 160) * dt;
    const blur = st.rpm > 0.25;
    p.blades.visible = !blur;
    p.disc.visible = blur;
  }
  for (const f of ctx.fans) f.rotation.z += (3 + st.rpm * 70) * dt;
  for (const ab of ctx.afterburners) {
    const flicker = 0.9 + Math.random() * 0.2;
    ab.cone.visible = st.afterburner > 0.02;
    ab.cone.scale.set(1, 1, 0.3 + st.afterburner * flicker);
    ab.cone.material.opacity = st.afterburner * 0.85;
    ab.core.material.opacity = 0.25 + st.rpm * 0.5 + st.afterburner * 0.25;
  }

  // Lights: nav steady, strobes double-flash, beacons rotate-blink.
  const t = st.t;
  for (const l of ctx.nav) l.visible = st.lights;
  const strobeOn = st.lights && (t % 1.2 < 0.05 || (t % 1.2 > 0.15 && t % 1.2 < 0.2));
  for (const l of ctx.strobes) l.visible = strobeOn;
  const beaconOn = (t + 0.5) % 1.0 < 0.12;
  for (const l of ctx.beacons) l.visible = beaconOn && st.rpm > 0.05;
  ctx.landingLight.intensity = st.lights && st.gearPos < 0.5 ? (150 + ctx.spec.length * 25) * (0.15 + 0.85 * (st.night ?? 0)) * 6 : 0;
}
