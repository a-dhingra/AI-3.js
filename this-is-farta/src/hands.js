// ─────────────────────────────────────────────────────────────────────────────
// Your own two hands. Fully jointed (three bones a finger), gloved, and they act:
// relax, pump when running, clench before a toot, pinch your nose after one, grip
// snacks, reach for lids, shrug when you're empty, rub a tummy that's too full.
//
// A gesture is just numbers: where the hand is, how it's turned, how curled each
// finger is. Written for the right hand; the left one mirrors it.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sculpt, sculptHand } from './sculpt.js';

//            position              rotation             curl: index…pinky        thumb
const G = {
  relax:  { p: [0.205, -0.2, -0.43], r: [0.5, 0.22, -0.28], c: [0.3, 0.42, 0.52, 0.62], t: 0.25 },
  pump:   { p: [0.21, -0.2, -0.4], r: [0.55, 0.25, -1.1], c: [1.2, 1.3, 1.35, 1.4], t: 0.8 },
  fist:   { p: [0.17, -0.165, -0.4], r: [0.6, 0.35, -0.55], c: [1.45, 1.5, 1.5, 1.5], t: 1.0 },
  grip:   { p: [0.15, -0.185, -0.4], r: [0.75, 0.5, -1.35], c: [0.65, 0.7, 0.75, 0.8], t: 0.45 },
  reach:  { p: [0.1, -0.13, -0.56], r: [0.35, 0.15, -0.2], c: [0.12, 0.08, 0.12, 0.2], t: 0.0 },
  pinch:  { p: [0.13, -0.2, -0.3], r: [0.95, 0.75, -0.75], c: [0.8, 1.25, 1.4, 1.5], t: 0.55 },
  wave:   { p: [0.25, -0.13, -0.43], r: [1.25, 0.15, 0.1], c: [0.1, 0.06, 0.08, 0.14], t: 0.05 },
  shrug:  { p: [0.23, -0.17, -0.43], r: [0.45, -0.35, -2.75], c: [0.35, 0.3, 0.35, 0.45], t: 0.0 },
  rub:    { p: [0.15, -0.215, -0.4], r: [0.3, 0.75, -0.25], c: [0.2, 0.2, 0.25, 0.3], t: 0.1 },
  shield: { p: [0.13, -0.09, -0.36], r: [1.35, 0.35, -0.1], c: [0.15, 0.1, 0.15, 0.25], t: 0.0 },
};

function sculptArm(side) {
  const S = new Sculpt(), thumb = -side, id = 'wrist', skin = 0.62, cloth = 0.17;
  S.joint('arm', null, 0, 0, 0); S.joint(id, 'arm', 0, 0, 0);
  sculptHand(S, id, { palm: 1, thumb, joints: true, skin, glove: 0.1, trim: 0.42, nails: 0.86, line: 0.0021 });
  const o = { segs: 22, line: 0.0021 };
  S.loft([[0.2, 0.04, 0.036], [0.1, 0.034, 0.029], [0.03, 0.0285, 0.0215], [-0.01, 0.028, 0.02]], S.chain('arm', id, 0.02, 0.025), skin, o);
  // frayed hoodie sleeve: ribbed cuff, folds, a patch that doesn't match
  S.loft([[0.62, 0.075, 0.07], [0.42, 0.068, 0.062], [0.3, 0.061, 0.056], [0.2, 0.056, 0.051], [0.13, 0.052, 0.046], [0.112, 0.041, 0.036]], 'arm', (p) => cloth * (0.86 + 0.14 * Math.sin(p.y * 41 + p.x * 60)), { ...o, segs: 26, rows: 44, folds: 0.045, foldAt: [0.17, 0.27, 0.4] });
  S.loft([[0.122, 0.04, 0.035], [0.116, 0.045, 0.039], [0.07, 0.042, 0.036], [0.06, 0.036, 0.031]], 'arm', (p) => cloth * (Math.sin(Math.atan2(p.z, p.x) * 22) > 0 ? 1.7 : 1.1), { ...o, segs: 66, rows: 10, ragged: 0.006, seed: 3 });
  if (side > 0) {
    S.block(0.004, 0.2, -0.0535, 0.052, 0.05, 0.008, 'arm', 0.6, { line: 0.0015 }); for (let i = 0; i < 6; i++) S.block(-0.02 + (i % 3) * 0.024, i < 3 ? 0.228 : 0.172, -0.0565, 0.004, 0.014, 0.005, 'arm', 0.9, { line: 0.0006 });           // patch, badly sewn
    const b = S.P[id + 'f0b']; S.loft([[0.007, 0.0105, 0.0105], [0.006, 0.0136, 0.0132], [-0.007, 0.0132, 0.0128], [-0.008, 0.0105, 0.0105]], id + 'f0b', 0.93, { segs: 16, rows: 6, at: b.clone().add(new THREE.Vector3(0, -0.011, 0)), line: 0.0012 }); S.block(b.x, b.y - 0.0115, -0.0128, 0.0085, 0.0085, 0.002, id + 'f0b', 0.62, { line: 0 });        // sticking plaster
  } else {
    S.loft([[0.054, 0.032, 0.026], [0.051, 0.0345, 0.0285], [0.034, 0.0335, 0.0275], [0.031, 0.031, 0.025]], 'arm', 0.07, { ...o, rows: 6 });                                                                            // wristwatch, stopped at lunchtime
    S.loft([[0.005, 0.02, 0.02], [0.004, 0.0215, 0.0215], [-0.005, 0.0215, 0.0215], [-0.006, 0.019, 0.019]], 'arm', (p) => (p.z < -0.0345 && Math.hypot(p.x, p.y - 0.043) < 0.0175 ? 0.92 : 0.5), { segs: 28, rows: 8, rot: [-Math.PI / 2, 0, 0], at: new THREE.Vector3(0, 0.043, -0.031), line: 0.0015 });
    S.ball(0, 0.043, -0.037, 0.0165, 0.0165, 0.001, 'arm', 0.95, { line: 0 }); S.block(0, 0.0475, -0.0385, 0.0022, 0.011, 0.0015, 'arm', 0.02, { line: 0 }); S.block(0.003, 0.047, -0.0385, 0.002, 0.009, 0.0015, 'arm', 0.02, { line: 0, rot: [0, 0, 0] });
  }
  return S;
}

export function createHands(camera) {
  const group = new THREE.Group(); group.visible = false; camera.add(group);
  const hand = (side) => {
    const pivot = new THREE.Group(), rig = sculptArm(side).make(3), held = new THREE.Group(); rig.root.rotation.x = Math.PI / 2; pivot.rotation.order = 'YXZ';
    rig.root.traverse((m) => { m.frustumCulled = false; m.castShadow = false; }); held.position.set(-side * 0.012, -0.066, -0.1); pivot.add(rig.root, held); group.add(pivot);
    return { side, pivot, held, J: rig.J, cur: { p: [side * 0.2, -0.5, -0.4], r: [0, 0, 0], c: [0, 0, 0, 0], t: 0 } };
  };
  const L = hand(-1), R = hand(1); let t = 0, food = null;

  function ease(h, g, dt, rate, add = {}) {
    const k = 1 - Math.exp(-rate * dt), c = h.cur, s = h.side, f = [s, 1, 1], q = [1, s, s], a = add.p || [0, 0, 0], b = add.r || [0, 0, 0];
    for (let i = 0; i < 3; i++) { c.p[i] += ((g.p[i] + a[i]) * f[i] - c.p[i]) * k; c.r[i] += ((g.r[i] + b[i]) * q[i] - c.r[i]) * k; }
    for (let i = 0; i < 4; i++) c.c[i] += (g.c[i] + (add.c ? add.c(i) : 0) - c.c[i]) * k; c.t += (g.t - c.t) * k;
    h.pivot.position.set(...c.p); h.pivot.rotation.set(...c.r);
    for (let i = 0; i < 4; i++) { const n = 'wristf' + i, v = c.c[i]; h.J[n + 'a'].rotation.x = -v * 0.95; h.J[n + 'b'].rotation.x = -v * 1.1; h.J[n + 'c'].rotation.x = -v * 0.75; h.J[n + 'a'].rotation.z = -s * (1.5 - i) * 0.07 * Math.max(0, 1 - v); }
    h.J.wristta.rotation.set(-c.t * 0.75, 0, s * c.t * 0.5); h.J.wristtb.rotation.set(-c.t * 0.5, 0, s * c.t * 0.75);
  }
  return {
    group,
    hold(model) { if (food) food.removeFromParent(); food = model; if (food) { food.scale.setScalar(0.34); R.held.add(food); } },
    // s: { bob, move, run, eat, fart: null|'wind'|'push', after, empty, hurt, reach, full }  (seconds left for the timed ones)
    update(dt, s) {
      t += dt; const b = s.bob, breathe = Math.sin(t * 1.7) * 0.004, fidget = (i) => Math.sin(t * 1.3 + i * 0.8) * 0.05;
      let l = G.relax, r = G.relax, rate = 11; const la = { p: [0, breathe + Math.sin(b) * 0.012 * s.move, Math.cos(b) * 0.018 * s.move], c: fidget }, ra = { p: [0, breathe - Math.sin(b) * 0.012 * s.move, -Math.cos(b) * 0.018 * s.move], c: fidget };
      if (s.full) { l = r = G.rub; la.p = [Math.cos(t * 5) * 0.022, Math.sin(t * 5) * 0.014, 0]; ra.p = [-Math.cos(t * 5) * 0.022, Math.sin(t * 5) * 0.014, 0]; }
      if (s.run) { l = r = G.pump; la.p = [0, Math.sin(b) * 0.035, Math.sin(b) * 0.07]; ra.p = [0, -Math.sin(b) * 0.035, -Math.sin(b) * 0.07]; }
      if (s.after > 0) { r = G.pinch; l = G.wave; la.r = [0, 0, Math.sin(t * 17) * 0.5]; la.p = [Math.sin(t * 17) * 0.03, 0, 0]; }
      if (s.empty > 0) { l = r = G.shrug; la.p = ra.p = [0, Math.sin(s.empty * 9) * 0.015, 0]; }
      if (s.reach > 0) { l = G.reach; rate = 15; }
      if (s.eat > 0) { r = G.grip; const u = Math.min(1, (1.1 - s.eat) * 4) * Math.min(1, s.eat * 4), bite = Math.abs(Math.sin(s.eat * 18)); ra.p = [-0.075 * u, u * 0.1 + bite * 0.012 * u, 0.13 * u + bite * 0.018 * u]; ra.r = [0.35 * u, 0.2 * u, 0]; rate = 16; }
      if (s.hurt > 0) { l = r = G.shield; rate = 20; }
      if (s.fart) { l = r = G.fist; const j = s.fart === 'push' ? 0.007 : 0.002; la.p = [(Math.random() - 0.5) * j, (s.fart === 'push' ? 0.035 : -0.02) + (Math.random() - 0.5) * j, 0]; ra.p = [(Math.random() - 0.5) * j, la.p[1], 0]; rate = 24; }
      ease(L, l, dt, rate, la); ease(R, r, dt, rate, ra);
      if (food) { food.scale.setScalar(0.34 * Math.max(0.12, Math.min(1, s.eat * 1.05))); if (s.eat <= 0.06) this.hold(null); }
    },
  };
}
