// ─────────────────────────────────────────────────────────────────────────────
// 3D cockpit interiors for the first-person view. Three layouts:
//   ga       — light aircraft: two yokes, glass panel, door frames, roof
//   airliner — flight deck: two yokes, five screens, centre pedestal with
//              throttle levers, flap and gear levers, side walls and roof
//   fighter  — tub with side consoles, centre stick, left-hand throttle,
//              canopy bow and a see-through HUD combiner glass
// The fuselage skin is only visible from outside (front faces), so these
// pieces are what you see around you; the window openings show the world.
// Yoke / stick, throttle, flap and gear levers move with your inputs.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { drawPFD, drawSystems, drawNav, drawHUD } from './instruments.js';

export function buildCockpit(ctx) {
  const { spec, m } = ctx;
  const type = spec.cockpit;
  const group = new THREE.Group();
  group.position.fromArray(spec.eye); // everything below is relative to the pilot's eye
  ctx.root.add(group);

  const box = (w, h, d, x, y, z, mat = m.interior, rx = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, y, z);
    b.rotation.x = rx;
    group.add(b);
    return b;
  };

  // Screen canvas (shared texture across the panel).
  const canvas = document.createElement('canvas');
  canvas.width = 1536; canvas.height = 512;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const screen = (w, h, x, y, z, u0, u1, rx = -0.3) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
    const s = new THREE.Mesh(geo, screenMat);
    s.position.set(x, y, z);
    s.rotation.x = rx;
    group.add(s);
    return s;
  };

  const parts = { yokes: [], stick: null, throttles: [], gearKnob: null, flapLever: null };
  const lever = (x, y, z, h, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, h, 6).translate(0, h / 2, 0), m.metal);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03).translate(0, h, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    pivot.add(rod, knob);
    group.add(pivot);
    return pivot;
  };
  const yoke = (x, y, z, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    // Column rises from the floor to the wheel hub.
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.6).translate(0, -0.3, -0.04), m.dark);
    col.rotation.x = -0.12;
    const wheel = new THREE.Group();
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.11 * scale, 0.014, 8, 24, Math.PI), m.black);
    horn.rotation.z = Math.PI;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26 * scale, 0.035, 0.03), m.black);
    const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12).rotateX(Math.PI / 2), m.accent);
    wheel.add(horn, bar, badge);
    g.add(col, wheel);
    group.add(g);
    parts.yokes.push({ g, wheel, z });
  };

  if (type === 'fighter') {
    // Tub, side consoles, panel, glare shield
    box(0.95, 0.7, 1.6, 0, -0.62, 0.05, m.interiorDark);
    box(0.2, 0.12, 0.9, -0.38, -0.33, 0.1);
    box(0.2, 0.12, 0.9, 0.38, -0.33, 0.1);
    box(0.72, 0.3, 0.08, 0, -0.3, -0.62, m.interiorDark, -0.15);
    box(0.62, 0.05, 0.22, 0, -0.13, -0.66, m.black);
    screen(0.2, 0.18, -0.2, -0.29, -0.575, 0, 1 / 3, -0.15);
    screen(0.2, 0.18, 0.2, -0.29, -0.575, 2 / 3, 1, -0.15);
    screen(0.16, 0.14, 0, -0.33, -0.575, 1 / 3, 2 / 3, -0.15);
    // Canopy bow (front frame)
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 6, 24, Math.PI), m.dark);
    bow.scale.set(1.05, 0.62, 1);
    bow.position.set(0, -0.32, -0.7);
    bow.rotation.x = -0.25;
    group.add(bow);
    // HUD combiner glass with live symbology
    const hc = document.createElement('canvas');
    hc.width = hc.height = 512;
    const htex = new THREE.CanvasTexture(hc);
    const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshBasicMaterial({ map: htex, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    hud.position.set(0, -0.01, -0.62);
    group.add(hud);
    box(0.2, 0.02, 0.12, 0, -0.13, -0.58, m.black);
    parts.hud = { canvas: hc, tex: htex, mesh: hud };
    // Centre stick and left throttle
    const stick = new THREE.Group();
    stick.position.set(0, -0.72, -0.28);
    stick.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.32).translate(0, 0.16, 0), m.dark));
    stick.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.1, 0.05).translate(0, 0.35, 0), m.black));
    group.add(stick);
    parts.stick = stick;
    parts.throttles.push(lever(-0.38, -0.3, 0.05, 0.12, '#222'));
    parts.gearKnob = lever(-0.3, -0.26, -0.52, 0.06, '#e8e8e8');
  } else {
    const ga = type === 'ga';
    const cx = -spec.eye[0]; // aircraft centreline relative to the eye
    const half = ga ? 0.5 : Math.abs(spec.eye[0]) + 0.6; // half-width of the flight deck
    const front = ga ? -0.72 : -0.95;
    // Panel + glare shield
    box(half * 2, 0.42, 0.12, cx, -0.42, front, m.interiorDark, -0.12);
    box(half * 2, 0.06, 0.3, cx, -0.2, front - 0.05, m.black);
    box(half * 2, 0.5, 0.06, cx, -0.85, front - 0.04, m.interiorDark); // below the panel
    // Screens: PFD in front of the pilot, systems in the middle, nav beside the PFD
    if (ga) {
      screen(0.3, 0.2, 0, -0.38, front + 0.07, 0, 1 / 3);
      screen(0.2, 0.2, cx, -0.38, front + 0.07, 1 / 3, 2 / 3);
      screen(0.3, 0.2, cx + 0.32, -0.38, front + 0.07, 2 / 3, 1);
    } else {
      // PFD outboard and navigation display inboard of each yoke, systems in the middle.
      screen(0.25, 0.23, -0.25, -0.38, front + 0.07, 0, 1 / 3);
      screen(0.25, 0.23, 0.18, -0.38, front + 0.07, 2 / 3, 1);
      screen(0.25, 0.25, cx, -0.38, front + 0.07, 1 / 3, 2 / 3);
      screen(0.25, 0.23, cx * 2 + 0.25, -0.38, front + 0.07, 0, 1 / 3);
      screen(0.25, 0.23, cx * 2 - 0.18, -0.38, front + 0.07, 2 / 3, 1);
    }
    // Floor, roof, side walls below and above the windows, rear wall
    box(half * 2, 0.05, 2.4, cx, -1.05, 0.3, m.interiorDark);
    box(half * 2 - (ga ? 0.25 : 0.4), 0.08, 2.6, cx, ga ? 0.3 : 0.4, 0.3); // roof
    for (const s of [-1, 1]) {
      box(0.06, 0.7, 2.4, cx + s * half, -0.62, 0.3);
      box(0.06, 0.6, 1.2, cx + s * (half - 0.04), -0.05, ga ? 0.95 : 0.75); // wall behind the side window
      // Windshield corner pillars
      const p = box(0.06, 0.66, 0.06, cx + s * (half - 0.05), 0.07, front + 0.08, m.interior, 0.35);
      p.rotation.z = s * 0.12;
    }
    if (!ga) box(0.07, 0.62, 0.06, cx, 0.08, front + 0.06, m.interior, 0.35); // centre post
    box(half * 2, 1.5, 0.06, cx, -0.3, ga ? 1.55 : 1.35);
    // Overhead panel (airliner)
    if (!ga) box(0.7, 0.05, 0.6, cx, 0.36, -0.35, m.interiorDark, 0.35);
    // Yokes (pilot and co-pilot)
    yoke(0, -0.33, front + 0.4, ga ? 0.9 : 1);
    yoke(cx * 2, -0.33, front + 0.4, ga ? 0.9 : 1);
    // Pedestal with throttles, flap and gear levers
    box(0.3, 0.3, 0.55, cx, -0.62, front + 0.45, m.interiorDark);
    const n = Math.min(spec.engine.count, 4);
    for (let i = 0; i < Math.max(1, n); i++) parts.throttles.push(lever(cx - 0.06 * (n - 1) / 2 + i * 0.06, -0.47, front + 0.45, 0.13, '#222'));
    parts.flapLever = lever(cx + 0.11, -0.47, front + 0.5, 0.09, '#f2f2f2');
    parts.gearKnob = lever(cx + 0.18, -0.28, front + 0.06, 0.06, '#f2f2f2');
    // Seat backs behind the pilots
    box(0.5, 0.75, 0.12, 0, -0.45, 0.42, m.interiorDark);
    box(0.5, 0.75, 0.12, cx * 2, -0.45, 0.42, m.interiorDark);
  }

  group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });

  let acc = 0;
  return {
    group, parts,
    /** Move levers every frame; redraw screens ~15×/s. */
    update(dt, fm, tel, visible) {
      const sv = fm.surf;
      for (const y of parts.yokes) {
        y.wheel.rotation.z = -sv.ail * 0.9;
        y.g.position.z = y.z + sv.elev * 0.09;
      }
      if (parts.stick) { parts.stick.rotation.x = sv.elev * 0.3; parts.stick.rotation.z = -sv.ail * 0.3; }
      for (const t of parts.throttles) t.rotation.x = 0.5 - fm.throttle * 1.0;
      if (parts.flapLever) parts.flapLever.rotation.x = 0.3 - fm.flapTarget * 0.9;
      if (parts.gearKnob) parts.gearKnob.rotation.x = fm.gearDown ? -0.6 : 0.6;
      if (!visible) return;
      acc += dt;
      if (acc < 1 / 15) return;
      acc = 0;
      const g = canvas.getContext('2d');
      g.fillStyle = '#05070a';
      g.fillRect(0, 0, canvas.width, canvas.height);
      drawPFD(g, 6, 6, 500, 500, tel);
      drawSystems(g, 518, 6, 500, 500, tel);
      drawNav(g, 1030, 6, 500, 500, tel);
      tex.needsUpdate = true;
      if (parts.hud) {
        const hg = parts.hud.canvas.getContext('2d');
        hg.clearRect(0, 0, 512, 512);
        drawHUD(hg, 512, 512, tel, 512 / 0.24 * 0.62 * Math.PI / 180, '#62ff8c', { scale: 1.3, line: 3, shadow: 0 });
        parts.hud.tex.needsUpdate = true;
      }
    },
  };
}
