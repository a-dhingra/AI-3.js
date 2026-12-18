// ─────────────────────────────────────────────────────────────────────────────
// THE DUST BIN — the secret room inside the robo-vac. Reached by riding the
// yellow circle on top of it. A round chamber of smoky plastic full of
// everything the vacuum ever swallowed: a coin, a diamond earring, a D20, a hair
// tie, popcorn, glitter everywhere, and the Dust Bunny King who rules it all.
// You can climb the walls and walk on the lid.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { canvasTex, speckle, rng, labelTex } from '../textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WALL_R = 200, H = 170;

function feltTex() {
  const r = rng(61);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#4b4152'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 30000, ['#2f2836', '#6a5f72', '#857a8c', '#3c3443'], [1, 3], [0.25, 0.7]);
    for (let i = 0; i < 900; i++) { // fibres and hairs
      g.strokeStyle = ['#a99fb0', '#2a2430', '#d8cfe0', '#6b5a48'][(r() * 4) | 0]; g.globalAlpha = 0.25 + r() * 0.35; g.lineWidth = 0.6 + r() * 1.2;
      const x = r() * w, y = r() * h, a = r() * 6.3, L = 10 + r() * 40;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 1) * L * 0.5, y + Math.sin(a + 1) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 600; i++) { g.fillStyle = ['#ff7af0', '#2ee6ff', '#c6ff3d', '#ffd23f', '#ffffff'][(r() * 5) | 0]; g.fillRect(r() * w, r() * h, 2, 2); } // glitter
  }, { repeat: [6, 6] });
}

function plasticTex() {
  const r = rng(62);
  return canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5a3a8a'); gr.addColorStop(0.6, '#2b1d44'); gr.addColorStop(1, '#1a1228');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { // streaks of dust on the plastic
      g.fillStyle = `rgba(200,180,230,${0.03 + r() * 0.07})`; g.fillRect(r() * w, 0, 4 + r() * 30, h);
    }
    g.fillStyle = 'rgba(46,230,255,0.25)'; g.fillRect(0, h * 0.06, w, 3); // max-fill line
    g.font = 'bold 22px Bungee, Arial Black, sans-serif'; g.fillStyle = 'rgba(46,230,255,0.5)';
    for (let x = 30; x < w; x += 340) g.fillText('MAX ▲', x, h * 0.06 + 26);
  }, { repeat: [6, 1] });
}

function filterTex() {
  return canvasTex(512, 512, (g, w, h) => {
    for (let x = 0; x < w; x += 32) { // pleats: light/dark zig-zag
      const gr = g.createLinearGradient(x, 0, x + 32, 0);
      gr.addColorStop(0, '#f4efe6'); gr.addColorStop(0.5, '#b9b2a8'); gr.addColorStop(1, '#f4efe6');
      g.fillStyle = gr; g.fillRect(x, 0, 32, h);
    }
    const r = rng(63);
    speckle(g, w, h, r, 9000, ['#6a6070', '#8a8090', '#3a3440'], [1, 4], [0.1, 0.5]); // caked dust
  }, { repeat: [6, 2] });
}

function coinTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.4, h * 0.4, 20, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#ffe7a0'); gr.addColorStop(1, '#b8862a');
    g.fillStyle = gr; g.beginPath(); g.arc(w / 2, h / 2, w / 2, 0, 7); g.fill();
    g.strokeStyle = '#8a6420'; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 26, 0, 7); g.stroke();
    g.fillStyle = '#8a6420'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 170px Bungee, Arial Black, sans-serif'; g.fillText('1¢', w / 2, h / 2 + 6);
    g.font = 'bold 34px Bungee, Arial Black, sans-serif';
    g.save(); g.translate(w / 2, h / 2);
    const txt = 'IN DUST WE TRUST · IN DUST WE TRUST · ';
    for (let i = 0; i < txt.length; i++) { g.save(); g.rotate((i / txt.length) * Math.PI * 2); g.fillText(txt[i], 0, -w / 2 + 58); g.restore(); }
    g.restore();
  }, { wrap: false });
}

function numberTex(n) {
  return canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${n >= 10 ? 54 : 64}px Bungee, Arial Black, sans-serif`;
    g.fillText(String(n), w / 2, h / 2 + 4);
    if (n === 6 || n === 9) g.fillRect(w / 2 - 18, h / 2 + 34, 36, 5);
  }, { wrap: false });
}

export function buildDustbin(ctx) {
  const { scene, world, b } = ctx;
  const R = rng(321);

  // ── Light: purple gloom, daylight through the clear lid, neon from the LEDs ──
  scene.background = new THREE.Color('#140c22');
  scene.fog = new THREE.Fog('#24143a', 140, 620);
  scene.add(new THREE.HemisphereLight('#a68bff', '#1a1024', 0.85));
  const sunDir = V(0.3, 1, 0.2).normalize();
  const sun = new THREE.DirectionalLight('#e8dcff', 1.7);
  scene.add(sun, sun.target);
  const pink = new THREE.PointLight('#ff3ea5', 2.2, 260, 0); pink.position.set(-95, 70, -85); scene.add(pink);
  const cyan = new THREE.PointLight('#2ee6ff', 1.8, 240, 0); cyan.position.set(95, 60, 85); scene.add(cyan);
  const warm = new THREE.PointLight('#ffd27a', 1.0, 200, 0); warm.position.set(-70, 40, 30); scene.add(warm);

  // ── Chamber: dusty floor, smoky plastic walls, clear lid ────────────────
  const floor = new THREE.Mesh(new THREE.CircleGeometry(WALL_R + 2, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: feltTex(), roughness: 1 }));
  floor.receiveShadow = true; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ map: plasticTex(), side: THREE.BackSide, roughness: 0.25, metalness: 0.1, emissive: '#2a1648', emissiveIntensity: 0.6 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(WALL_R, WALL_R, H, 96, 1, true), wallMat);
  wall.position.y = H / 2; wall.receiveShadow = true; scene.add(wall);
  // walls (climbable) + lid (walkable upside down). Cup floor sits below the
  // real floor so the two never blend.
  const cupWall = world.cup(V(0, H / 2 - 8, 0), WALL_R + 6, H, 6); cupWall.noCover = true;
  const lidPrim = world.cyl(V(0, H + 3, 0), WALL_R + 6, 6, null, 0.5); lidPrim.noCover = true;
  const lid = new THREE.Mesh(new THREE.CircleGeometry(WALL_R, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#cbb8ff', transparent: true, opacity: 0.35, roughness: 0.1, emissive: '#6a4aa8', emissiveIntensity: 0.6, side: THREE.DoubleSide }));
  lid.position.y = H; scene.add(lid);
  const lidGlow = new THREE.Mesh(new THREE.CircleGeometry(70, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff4e0', transparent: true, opacity: 0.35, toneMapped: false }));
  lidGlow.position.set(40, H - 0.3, 20); scene.add(lidGlow);
  // LED strip round the base
  const led = new THREE.Mesh(new THREE.TorusGeometry(WALL_R - 1, 0.9, 8, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2ee6ff', toneMapped: false }));
  led.position.y = 2; scene.add(led);

  // ── The lost coin ───────────────────────────────────────────────────────
  const coinM = b.mat('#d8a43a', { metalness: 1, roughness: 0.28 });
  b.cyl({ p: [-70, 1.6, 30], r: 24, h: 3.2, mat: coinM, seg: 64 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(23.6, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: coinTex(), metalness: 0.9, roughness: 0.3 }));
  face.position.set(-70, 3.22, 30); face.rotation.y = 0.4; face.receiveShadow = true; scene.add(face);

  // ── Diamond earring (stud + hook) ───────────────────────────────────────
  const gem = new THREE.MeshPhysicalMaterial({ color: '#e6fbff', metalness: 0, roughness: 0.02, transmission: 0.9, thickness: 6, ior: 2.4, iridescence: 1, iridescenceIOR: 1.8, clearcoat: 1, emissive: '#3a7a9a', emissiveIntensity: 0.25 });
  const dia = new THREE.Mesh(new THREE.OctahedronGeometry(9, 0), gem);
  dia.scale.set(1, 1.35, 1); dia.position.set(80, 10.5, -40); dia.rotation.set(0.5, 0.3, 0.35); dia.castShadow = true; scene.add(dia);
  world.sphere(V(80, 10.5, -40), 8.2);
  const silver = b.mat('#dfe4ee', { metalness: 1, roughness: 0.18 });
  b.cyl({ p: [80, 1.2, -40], r: 4, h: 2.4, mat: silver });
  b.torus({ p: [94, 9, -40], R: 9, r: 0.9, rot: [Math.PI / 2, 0, 0.2], mat: silver });
  const diaL = new THREE.PointLight('#9ff3ff', 1.6, 50, 0); diaL.position.set(80, 22, -40); scene.add(diaL);

  // ── The D20 ─────────────────────────────────────────────────────────────
  const d20 = new THREE.Group();
  const icoGeo = new THREE.IcosahedronGeometry(15, 0);
  const dieMat = new THREE.MeshPhysicalMaterial({ color: '#7b2cff', roughness: 0.15, clearcoat: 1, transmission: 0.35, thickness: 10, flatShading: true, emissive: '#2a0a5a', emissiveIntensity: 0.4 });
  const die = new THREE.Mesh(icoGeo, dieMat); die.castShadow = true; d20.add(die);
  d20.add(new THREE.LineSegments(new THREE.EdgesGeometry(icoGeo), new THREE.LineBasicMaterial({ color: '#d9b8ff' })));
  { // a number on every face; the one facing up is a natural 20
    const pos = icoGeo.attributes.position;
    const faces = [];
    for (let i = 0; i < pos.count; i += 3) {
      const c = V(0, 0, 0);
      for (let k = 0; k < 3; k++) c.add(V(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)));
      c.multiplyScalar(1 / 3);
      faces.push(c);
    }
    faces.sort((a, b2) => a.y - b2.y);
    faces.forEach((c, i) => {
      const n = c.clone().normalize();
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: numberTex(i + 1), transparent: true, depthWrite: false, toneMapped: false }));
      pl.position.copy(c).addScaledVector(n, 0.15);
      pl.lookAt(pl.position.clone().add(n));
      d20.add(pl);
    });
  }
  d20.position.set(95, 12, 85);
  scene.add(d20);
  world.sphere(V(95, 12, 85), 12.4);

  // ── Dust Bunny King ─────────────────────────────────────────────────────
  const kingP = V(-95, 0, -85);
  const fluff = b.mat('#a39aa8', { roughness: 1 });
  const king = b.ellipsoid({ p: [kingP.x, 20, kingP.z], s: [30, 24, 30], mat: fluff });
  const fuzzGeo = new THREE.IcosahedronGeometry(1, 1);
  const fuzz = new THREE.InstancedMesh(fuzzGeo, new THREE.MeshStandardMaterial({ color: '#b5adb9', roughness: 1 }), 420);
  { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    for (let i = 0; i < 420; i++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      const p = V(kingP.x + Math.cos(a) * s * 30, 20 + u * 24, kingP.z + Math.sin(a) * s * 30);
      const k = 2 + R() * 3.5;
      m4.compose(p, q.setFromEuler(new THREE.Euler(R() * 6, R() * 6, 0)), V(k, k * (0.6 + R() * 0.6), k));
      fuzz.setMatrixAt(i, m4);
      col.setHSL(0.8, 0.06, 0.5 + R() * 0.25); fuzz.setColorAt(i, col);
    }
  }
  fuzz.castShadow = true; scene.add(fuzz);
  const faceDir = V(-kingP.x, 0, -kingP.z).normalize();
  const side = V(-faceDir.z, 0, faceDir.x);
  const pupils = [];
  for (const s of [-1, 1]) {
    const ep = kingP.clone().addScaledVector(faceDir, 26).addScaledVector(side, s * 9).setY(28);
    const white = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.2 }));
    white.position.copy(ep); scene.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), new THREE.MeshBasicMaterial({ color: '#08060c' }));
    pupil.position.copy(ep).addScaledVector(faceDir, 4.6); scene.add(pupil);
    pupils.push({ m: pupil, base: pupil.position.clone() });
  }
  const crown = new THREE.Group();
  const goldM = new THREE.MeshStandardMaterial({ color: '#ffc23a', metalness: 1, roughness: 0.25, emissive: '#6a4400', emissiveIntensity: 0.3 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(10, 11, 5, 24, 1, true), goldM); band.material.side = THREE.DoubleSide; crown.add(band);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 8), goldM); spike.position.set(Math.cos(a) * 10, 5, Math.sin(a) * 10); crown.add(spike);
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshStandardMaterial({ color: ['#ff3ea5', '#2ee6ff', '#c6ff3d'][i % 3], emissive: ['#ff3ea5', '#2ee6ff', '#c6ff3d'][i % 3], emissiveIntensity: 1 }));
    jewel.position.set(Math.cos(a) * 10.8, 0, Math.sin(a) * 10.8); crown.add(jewel);
  }
  crown.position.set(kingP.x, 45, kingP.z); crown.rotation.z = 0.18; crown.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  scene.add(crown);

  // ── Hair tie ────────────────────────────────────────────────────────────
  b.torus({ p: [10, 3.2, 120], R: 13, r: 3.2, mat: b.mat('#ff3ea5', { roughness: 0.5 }), seg: 16, tseg: 48 });
  b.torus({ p: [-165, 2.6, 50], R: 10, r: 2.6, rot: [0.15, 0, 0.1], mat: b.mat('#2ee6ff', { roughness: 0.5 }), seg: 16, tseg: 48 });

  // ── Spinning brush roll ─────────────────────────────────────────────────
  const brushY = 18, brushZ = -140;
  world.cyl(V(0, brushY, brushZ), 14, 200, new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), 1);
  const roll = new THREE.Group();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 200, 32), new THREE.MeshStandardMaterial({ color: '#2a2a32', roughness: 0.5 }));
  core.rotation.z = Math.PI / 2; roll.add(core);
  const bristle = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.2, 5, 5).translate(0, 2.5, 0), new THREE.MeshStandardMaterial({ color: '#ff7a2f', roughness: 0.7 }), 480);
  { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(); let i = 0;
    for (const off of [0, Math.PI]) for (let k = 0; k < 240; k++) {
      const x = -98 + k * (196 / 240), a = off + x * 0.045;
      q.setFromAxisAngle(V(1, 0, 0), a);
      const p = V(x, 0, 0).add(V(0, 10.5, 0).applyQuaternion(q));
      m4.compose(p, q, V(1, 1, 1)); bristle.setMatrixAt(i++, m4);
    }
  }
  roll.add(bristle);
  const hairM = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.9 });
  for (let i = 0; i < 9; i++) { const h = new THREE.Mesh(new THREE.TorusGeometry(11.4 + R(), 0.35, 6, 40), hairM); h.rotation.y = Math.PI / 2; h.position.x = -80 + i * 19 + R() * 6; roll.add(h); }
  for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 4, 32), new THREE.MeshStandardMaterial({ color: '#c6ff3d', roughness: 0.4 })); cap.rotation.z = Math.PI / 2; cap.position.x = s * 101; roll.add(cap); }
  roll.position.set(0, brushY, brushZ);
  roll.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  scene.add(roll);

  // ── The filter wall (a pleated climbing wall) ───────────────────────────
  b.box({ p: [154, 72, 0], s: [10, 144, 240], r: 1, mat: new THREE.MeshStandardMaterial({ map: filterTex(), roughness: 1 }) });
  const frameM = b.mat('#3a2a50', { roughness: 0.6 });
  b.box({ p: [150, 146, 0], s: [16, 6, 246], r: 1, mat: frameM });
  const fl = labelTex('HEPA ✦ DO NOT LICK', { font: 'bold 64px Bungee, Arial Black, sans-serif', color: '#2ee6ff', pad: 20 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(14 * fl.aspect, 14), new THREE.MeshBasicMaterial({ map: fl.tex, transparent: true, toneMapped: false }));
  sign.position.set(148.8, 120, 0); sign.rotation.y = -Math.PI / 2; scene.add(sign);

  // ── Popcorn (climbable lumps) ───────────────────────────────────────────
  const pop = b.mat('#fff1c4', { roughness: 0.85 });
  const popHull = b.mat('#d9952f', { roughness: 0.6 });
  const popSpots = [[-20, 40], [40, 10], [-40, -30], [60, 130], [-150, -10], [120, 40], [-30, 150], [60, -100]];
  for (const [x, z] of popSpots) {
    for (let k = 0; k < 4; k++) {
      const r = 3 + R() * 2.5;
      b.sphere({ p: [x + (R() - 0.5) * 6, r * 0.85 + (k === 3 ? 3 : 0), z + (R() - 0.5) * 6], r, mat: pop, seg: 14 });
    }
    b.ellipsoid({ p: [x + 3, 1.2, z + 2], s: [2.2, 1.2, 1.6], rot: [0, R() * 3, 0], mat: popHull });
  }

  // loose glitter flakes on the floor (sparkle as the camera moves)
  const NG = 1600, gp = new Float32Array(NG * 3), gc = new Float32Array(NG * 3);
  const glitterCols = ['#ff7af0', '#2ee6ff', '#c6ff3d', '#ffd23f', '#ffffff'].map((c) => new THREE.Color(c));
  for (let i = 0; i < NG; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (WALL_R - 4);
    gp[i * 3] = Math.cos(a) * d; gp[i * 3 + 1] = 0.25; gp[i * 3 + 2] = Math.sin(a) * d;
    const c = glitterCols[i % 5]; gc[i * 3] = c.r; gc[i * 3 + 1] = c.g; gc[i * 3 + 2] = c.b;
  }
  const gGeo = new THREE.BufferGeometry();
  gGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gGeo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  const glitter = new THREE.Points(gGeo, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(glitter);

  // exit: the intake tube (a glowing hole in the wall)
  const tube = new THREE.Mesh(new THREE.CircleGeometry(16, 40), new THREE.MeshBasicMaterial({ color: '#050308' }));
  tube.position.set(0, 18, WALL_R - 0.6); tube.rotation.y = Math.PI; scene.add(tube);
  const tubeRing = new THREE.Mesh(new THREE.TorusGeometry(16.5, 1.2, 8, 48), new THREE.MeshBasicMaterial({ color: '#2ee6ff', toneMapped: false }));
  tubeRing.position.copy(tube.position); scene.add(tubeRing);

  // ── Discoveries + exit ──────────────────────────────────────────────────
  const discoveries = [
    { id: 'coin', emoji: '🪙', title: 'THE LOST COIN', text: 'A whole coin. To you it\'s a stadium. To the humans it\'s "basically nothing". Rich behaviour.', p: V(-70, 4, 30), r: 24 },
    { id: 'earring', emoji: '💎', title: 'DIAMOND EARRING', text: 'Someone lost a diamond and the robo-vac ate it. Worth more than the entire house. Finders keepers?', p: V(80, 4, -40), r: 18 },
    { id: 'd20', emoji: '🎲', title: 'NATURAL 20', text: 'A gamer is tearing the house apart looking for this. You rolled for perception. Crit success.', p: V(95, 4, 85), r: 20 },
    { id: 'king', emoji: '👑', title: 'DUST BUNNY KING', text: 'Ruler of everything the vacuum swallowed. 40% lint, 30% dog hair, 30% pure ego. Bow.', p: V(-95, 4, -85), r: 38 },
    { id: 'hairtie', emoji: '🩷', title: 'THE HAIR TIE', text: 'The great hair-tie disappearance: solved. There are probably forty more in here somewhere.', p: V(10, 4, 120), r: 16 },
    { id: 'brush', emoji: '🌀', title: 'THE BRUSH ROLL', text: 'The spinning beast that sucked everything in here. Wrapped in hair. Do NOT get tangled.', p: V(0, 4, -122), r: 24 },
    { id: 'filter', emoji: '🧱', title: 'THE FILTER WALL', text: 'A pleated paper mountain that catches the dust. To you? A climbing wall with infinite handholds.', p: V(146, 40, 0), r: 30 },
  ];
  const gateways = [{ to: 'house', label: 'THE FLOOR', p: V(0, 0.3, 172), r: 10 }];

  function update(dt, t, fx) {
    roll.rotation.x -= dt * 2.2;
    if (Math.random() < dt * 10) fx.burst(V((Math.random() - 0.5) * 190, brushY + 12, brushZ + 6), 1, { color: '#b5adb9', speed: 3, life: 1.6, size: 1.2, gravity: -1.5, up: V(0, 0.5, 1) });
    // the King breathes, his crown wobbles, his eyes wander
    const br = 1 + Math.sin(t * 1.1) * 0.025;
    king.mesh.scale.set(30 * br, 24 / br, 30 * br);
    crown.position.y = 45 + Math.sin(t * 1.1) * 0.8; crown.rotation.y = Math.sin(t * 0.4) * 0.3;
    for (const p of pupils) p.m.position.copy(p.base).add(V(Math.sin(t * 0.7) * 1.4, Math.sin(t * 1.3) * 0.8, Math.cos(t * 0.7) * 1.4));
    dia.rotation.y += dt * 0.4;
    if (Math.random() < dt * 4) fx.burst(V(80 + (Math.random() - 0.5) * 14, 6 + Math.random() * 14, -40 + (Math.random() - 0.5) * 14), 1, { color: '#ffffff', speed: 0.3, life: 0.6, size: 1.2, gravity: 0 });
    led.material.color.setHSL((t * 0.08) % 1, 1, 0.6);
    tubeRing.material.color.copy(led.material.color);
    glitter.material.opacity = 0.6 + Math.sin(t * 7) * 0.3;
  }

  return {
    name: 'THE DUST BIN', accent: '#e07bff', crumbLabel: 'glitter', crumbColor: '#ff7af0',
    bounds: { minX: -WALL_R, maxX: WALL_R, minZ: -WALL_R, maxZ: WALL_R },
    spawns: { default: { p: V(0, 1, 140), f: V(0, 0, -1) } },
    discoveries, gateways,
    crumbs: { count: 34, top: H - 12, accept: (p) => Math.hypot(p.x, p.z) < WALL_R - 14, extra: [V(-70, 4, 30), V(95, 26, 85), V(-95, 49, -85), V(150, 150, 60), V(0, 33, -140), V(0, H - 1, 0)] },
    hazard: {},
    rival: { type: 'holo', p: V(20, 0, -70), n: 6 },
    home: { p: V(-110, 0, 95) },
    sun, sunDir, exposure: 1.0, envIntensity: 0.35,
    bloom: { strength: 0.6, radius: 0.55, threshold: 0.75 },
    motes: { count: 600, box: 60, color: '#e8d8ff', size: 0.22, drift: 0.6, opacity: 0.5 },
    zones: [],
    update,
  };
}
