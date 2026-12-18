// ─────────────────────────────────────────────────────────────────────────────
// THE STREET — a rainy night outside a corner shop. Neon, puddles, a lamp post
// you can climb, and traffic that does NOT see you.
//   sidewalk: z ∈ [-170, 0], 30 units high (a 15 cm curb)
//   road:     z > 0, y = 0
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { canvasTex, speckle, rng, skyDome, labelTex } from '../textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function asphaltTex() {
  const r = rng(13);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2a2830'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 40000, ['#121116', '#4a4752', '#5d5a66', '#1b1a20'], [1, 4], [0.3, 0.8]);
    for (let i = 0; i < 18; i++) { // tar seams
      g.strokeStyle = 'rgba(8,8,10,0.6)'; g.lineWidth = 2 + r() * 3;
      g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); }
      g.stroke();
    }
  }, { repeat: [8, 8] });
}

function sidewalkTex() {
  const r = rng(21);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8d8a92'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 26000, ['#6f6c75', '#a9a6ae', '#5a5860'], [1, 3], [0.2, 0.6]);
    g.strokeStyle = '#4a4850'; g.lineWidth = 6;
    for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * w / 2, 0); g.lineTo(i * w / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 2); g.lineTo(w, i * h / 2); g.stroke(); }
    for (let i = 0; i < 6; i++) { // cracks
      g.strokeStyle = 'rgba(30,28,34,0.8)'; g.lineWidth = 1.5;
      g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(255,62,165,0.08)'; g.fillRect(0, 0, w, h);
  }, { repeat: [5, 2] });
}

function brickTex() {
  const r = rng(31);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#2b1c24'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 28;
    for (let y = 0; y < h / bh; y++) for (let x = -1; x < w / bw + 1; x++) {
      g.fillStyle = `hsl(${350 + r() * 20} ${30 + r() * 20}% ${22 + r() * 10}%)`;
      g.fillRect(x * bw + (y % 2) * 32 + 3, y * bh + 3, bw - 6, bh - 6);
    }
  }, { repeat: [10, 12] });
}

function graffitiTex() {
  return canvasTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const blob = (x, y, rr, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); };
    for (let i = 0; i < 30; i++) blob(80 + Math.random() * 860, 60 + Math.random() * 380, 20 + Math.random() * 60, ['#7b2cff55', '#2ee6ff44', '#ff3ea544'][i % 3]);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.08);
    g.font = '150px Bungee, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 26; g.strokeStyle = '#120d1f'; g.lineJoin = 'round'; g.strokeText('TINY BUT', 0, -70);
    g.fillStyle = '#c6ff3d'; g.fillText('TINY BUT', 0, -70);
    g.strokeText('MIGHTY', 0, 90); const gr = g.createLinearGradient(-300, 0, 300, 0); gr.addColorStop(0, '#ff3ea5'); gr.addColorStop(1, '#ff8a1f'); g.fillStyle = gr; g.fillText('MIGHTY', 0, 90);
    g.restore();
    g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h, 3, 3); // spray specks
    g.fillStyle = '#c6ff3d'; for (let i = 0; i < 6; i++) g.fillRect(300 + i * 90, 380 + Math.random() * 20, 6, 40 + Math.random() * 70); // drips
  }, { wrap: false });
}

function canLabel() {
  return canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#2ee6ff'); gr.addColorStop(0.5, '#7b2cff'); gr.addColorStop(1, '#2ee6ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c6ff3d'; g.font = 'bold 110px Bungee, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('FIZZ', w * 0.3, h / 2); g.fillStyle = '#fff'; g.font = 'bold 28px sans-serif'; g.fillText('EXTREME CITRUS', w * 0.75, h / 2);
  });
}

function gripTex() {
  const r = rng(51);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#16151a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 30000, ['#2c2a33', '#0a0a0c'], [1, 2], [0.4, 0.9]);
    g.save(); g.translate(w * 0.5, h * 0.5); g.rotate(0.3);
    g.fillStyle = '#ff3ea5'; g.beginPath(); g.roundRect(-150, -60, 300, 120, 30); g.fill();
    g.fillStyle = '#120d1f'; g.font = 'bold 64px Bungee, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SK8', 0, 4);
    g.restore();
  });
}

export function buildStreet(ctx) {
  const { scene, world, b } = ctx;
  const R = rng(99);

  // ── Night sky + lights ──────────────────────────────────────────────────
  const moonDir = V(-0.35, 1, 0.55).normalize();
  scene.add(skyDome('#0c0726', '#5b2a7a', '#08060f', 2400, V(0.2, 0.35, 1), '#ffb3f0'));
  scene.background = new THREE.Color('#2a1840');
  scene.fog = new THREE.Fog('#2a1840', 120, 1000);
  scene.add(new THREE.HemisphereLight('#6a5ab8', '#1b1024', 0.6));
  const sun = new THREE.DirectionalLight('#a9b8ff', 0.9);
  scene.add(sun, sun.target);
  const lampLight = new THREE.PointLight('#ffc27a', 1.5, 650, 0); lampLight.position.set(90, 560, 45); scene.add(lampLight);
  const neonPink = new THREE.PointLight('#ff3ea5', 1.4, 240, 0); neonPink.position.set(-60, 190, -130); scene.add(neonPink);
  const shopL = new THREE.PointLight('#ffe0a0', 0.9, 200, 0); shopL.position.set(120, 90, -120); scene.add(shopL);
  const cyanL = new THREE.PointLight('#2ee6ff', 0.9, 160, 0); cyanL.position.set(230, 60, -90); scene.add(cyanL);

  // ── Ground: road, curb/sidewalk, building ───────────────────────────────
  const road = new THREE.Mesh(new THREE.PlaneGeometry(2400, 1400).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: asphaltTex(), roughness: 0.38, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  road.material.map.repeat.set(40, 24);
  road.position.z = 700; road.receiveShadow = true; scene.add(road);
  for (let x = -260; x < 260; x += 70) { // dashed centre line
    const d = new THREE.Mesh(new THREE.PlaneGeometry(40, 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.6 }));
    d.position.set(x, 0.05, 210); d.receiveShadow = true; scene.add(d);
  }
  const swMat = new THREE.MeshStandardMaterial({ map: sidewalkTex(), roughness: 0.6, metalness: 0.05 });
  b.box({ p: [0, 15, -95], s: [560, 30, 190], r: 1.5, mat: swMat, shadow: false });
  const brick = new THREE.MeshStandardMaterial({ map: brickTex(), roughness: 0.9 });
  b.box({ p: [0, 330, -192], s: [600, 600, 44], r: 0, mat: brick, noCover: true, shadow: false }).mesh.castShadow = false;

  // ── Graffiti + neon + shop window ───────────────────────────────────────
  const graf = new THREE.Mesh(new THREE.PlaneGeometry(180, 90), new THREE.MeshStandardMaterial({ map: graffitiTex(), transparent: true, roughness: 0.8 }));
  graf.position.set(-150, 85, -169.6); scene.add(graf);
  const neon = labelTex('24/7 SNAX', { font: 'bold 120px Bungee, Arial Black, sans-serif', color: '#ffe6f6', stroke: '#ff3ea5', pad: 40 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(60 * neon.aspect, 60), new THREE.MeshBasicMaterial({ map: neon.tex, transparent: true, toneMapped: false, color: '#ffffff' }));
  sign.position.set(-60, 200, -168.8); scene.add(sign);
  b.box({ p: [-60, 200, -170], s: [60 * neon.aspect + 12, 72, 3], r: 1, mat: '#1a1022', collide: true, noCover: true });
  const winMat = new THREE.MeshBasicMaterial({ map: canvasTex(512, 384, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe3a8'); gr.addColorStop(1, '#ff9f5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c0502a55'; for (let i = 0; i < 5; i++) g.fillRect(20 + i * 100, 200, 70, 184); // shelves
    g.fillStyle = '#2ee6ff'; g.font = 'bold 70px Bungee, Arial Black, sans-serif'; g.textAlign = 'center'; g.fillText('OPEN', w / 2, 120);
  }, { wrap: false }), toneMapped: false });
  const shopWin = new THREE.Mesh(new THREE.PlaneGeometry(200, 150), winMat);
  shopWin.position.set(110, 120, -169.6); scene.add(shopWin);
  b.box({ p: [110, 42, -166], s: [210, 6, 10], r: 1, mat: '#3a2a40', noCover: true }); // window ledge

  // ── Lamp post (climbable all the way up) ────────────────────────────────
  const metal = b.mat('#3a3f4a', { metalness: 0.8, roughness: 0.35 });
  b.cyl({ p: [90, 37, -20], r: 11, rt: 9, h: 14, mat: metal });
  b.cyl({ p: [90, 310, -20], r: 5, h: 560, mat: metal, seg: 24 });
  b.capsule({ a: [90, 588, -20], b: [90, 584, 42], r: 3.5, mat: metal });
  const head = new THREE.Mesh(new THREE.CylinderGeometry(6, 16, 12, 24), new THREE.MeshStandardMaterial({ color: '#2a2e36', metalness: 0.8, roughness: 0.4 }));
  head.position.set(90, 578, 45); scene.add(head);
  const bulb = new THREE.Mesh(new THREE.CircleGeometry(14, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false }));
  bulb.position.set(90, 571.8, 45); scene.add(bulb);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(120, 430, 40, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color('#ffc27a') } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 c; varying float vY; void main(){ gl_FragColor = vec4(c, 0.10 * pow(vY, 1.5)); }',
  }));
  cone.position.set(90, 571 - 215, 45); scene.add(cone);
  const moths = new THREE.Group(); scene.add(moths);
  const mothM = new THREE.MeshBasicMaterial({ color: '#fff4dc' });
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 4), mothM); m.userData = { r: 12 + Math.random() * 20, s: 1 + Math.random() * 2, o: Math.random() * 6, h: Math.random() * 30 }; moths.add(m); }

  // ── Road + sidewalk junk ────────────────────────────────────────────────
  // soda can lying on its side (+ sticky spill)
  b.cyl({ p: [-10, 6.6, 70], r: 6.6, h: 24, rot: [0, 0, Math.PI / 2], mat: new THREE.MeshStandardMaterial({ map: canLabel(), metalness: 0.7, roughness: 0.25 }) });
  const spill = new THREE.Mesh(new THREE.CircleGeometry(26, 40).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#d9ff6a', transparent: true, opacity: 0.35, roughness: 0.05, clearcoat: 1 }));
  spill.position.set(-4, 0.08, 74); scene.add(spill);

  // oil-rainbow puddle
  const puddleTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#06060a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const gr = g.createRadialGradient(w * (0.3 + Math.random() * 0.4), h * (0.3 + Math.random() * 0.4), 10, w / 2, h / 2, w * 0.45);
      ['#ff3ea5', '#2ee6ff', '#c6ff3d', '#7b2cff', '#ff8a1f'].forEach((c, k) => gr.addColorStop(k / 5, c + '33'));
      gr.addColorStop(1, '#0000');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  }, { wrap: false });
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(48, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: puddleTex, roughness: 0.02, metalness: 0.6, clearcoat: 1, emissive: '#ffffff', emissiveMap: puddleTex, emissiveIntensity: 0.5 }));
  puddle.position.set(70, 0.06, 130); puddle.receiveShadow = true; scene.add(puddle);
  const ripples = [];
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0, depthWrite: false }));
    r.position.y = 0.1; scene.add(r); ripples.push({ m: r, t: Math.random() });
  }

  // THE fry + carton
  const fryM = b.mat('#f2c14e', { roughness: 0.7 });
  b.box({ p: [140, 1.6, 26], s: [3.2, 3.2, 28], rot: [0, 0.5, 0], r: 0.8, mat: fryM });
  b.box({ p: [158, 38, -14], s: [30, 16, 38], rot: [0, 0.3, 0], r: 1.2, mat: b.mat('#e8262f', { roughness: 0.6 }) });
  for (let i = 0; i < 3; i++) b.box({ p: [150 - i * 5, 33.6, 6 + i * 3], s: [3.2, 3.2, 22], rot: [0, 0.2 + i * 0.3, 0], r: 0.8, mat: fryM });

  // gum (sticky)
  b.ellipsoid({ p: [-20, 30.4, -60], s: [10, 1.1, 8], rot: [0, 0.6, 0], mat: b.mat('#ff7ad0', { roughness: 0.4 }), tag: 'sticky' });

  // skateboard
  const deckRot = 0.25;
  b.box({ p: [20, 43, -112], s: [40, 2.4, 160], rot: [0, deckRot, 0], r: 1.1, mat: new THREE.MeshStandardMaterial({ map: gripTex(), roughness: 1 }), tag: 'grip' });
  const wheelM = b.mat('#c6ff3d', { roughness: 0.5 });
  const truckM = b.mat('#c9ced8', { metalness: 1, roughness: 0.3 });
  const c = Math.cos(deckRot), s = Math.sin(deckRot);
  for (const lz of [-55, 55]) {
    const tx = 20 + lz * s, tz = -112 + lz * c;
    b.box({ p: [tx, 38.5, tz], s: [30, 3, 6], rot: [0, deckRot, 0], r: 1, mat: truckM });
    for (const lx of [-15, 15]) b.cyl({ p: [tx + lx * c, 35.5, tz - lx * s], r: 5.5, h: 6, rot: [0, deckRot, Math.PI / 2], mat: wheelM });
  }

  // bottle cap hot-tub (with rainwater)
  b.cup({ p: [-90, 0.8, 150], r: 6.5, h: 1.6, t: 0.4, mat: b.mat('#ff2f3b', { metalness: 0.8, roughness: 0.3 }) });
  b.cyl({ p: [-90, 1.1, 150], r: 6.0, h: 0.2, mat: b.mat('#7fd8ff', { roughness: 0.05, transparent: true, opacity: 0.6 }), tag: 'water' });

  // pizza crust
  const crust = b.mat('#d9953f', { roughness: 0.8 });
  b.capsule({ a: [-128, 33.4, -100], b: [-108, 33.4, -92], r: 3.4, mat: crust });
  b.capsule({ a: [-108, 33.4, -92], b: [-92, 33.4, -78], r: 3.4, mat: crust });

  // receipt + leaves
  b.box({ p: [40, 30.3, -40], s: [14, 0.3, 36], rot: [0, -0.4, 0], r: 0.1, mat: new THREE.MeshStandardMaterial({ map: canvasTex(128, 320, (g, w, h) => { g.fillStyle = '#f5f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#555'; for (let i = 0; i < 18; i++) g.fillRect(12, 20 + i * 16, 40 + Math.random() * 60, 5); g.font = 'bold 18px monospace'; g.fillText('TOTAL $4.20', 12, 310); }, { wrap: false }), roughness: 0.9 }) });
  const leafM = [b.mat('#9c5a1e', { roughness: 0.8 }), b.mat('#c9822f', { roughness: 0.8 }), b.mat('#6b4a24', { roughness: 0.8 })];
  for (let i = 0; i < 16; i++) {
    const onSide = R() < 0.4;
    const x = (R() - 0.5) * 440, z = onSide ? -150 + R() * 140 : 15 + R() * 220;
    b.ellipsoid({ p: [x, (onSide ? 30 : 0) + 0.5, z], s: [6 + R() * 4, 0.5, 11 + R() * 5], rot: [0, R() * 6, 0], mat: leafM[i % 3] });
  }

  // drain grate in the road at the curb
  const grate = new THREE.Group();
  const gm = new THREE.MeshStandardMaterial({ color: '#1a1c22', metalness: 0.9, roughness: 0.4 });
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(70, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000' }));
  hole.position.y = 0.04; grate.add(hole);
  for (let i = 0; i < 9; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.6, 28), gm); bar.position.set(-32 + i * 8, 0.3, 0); grate.add(bar); }
  grate.position.set(-60, 0, 16); scene.add(grate);
  const curbHole = new THREE.Mesh(new THREE.PlaneGeometry(70, 12), new THREE.MeshBasicMaterial({ color: '#000' }));
  curbHole.position.set(-60, 7, 0.4); scene.add(curbHole);
  const drainEyes = new THREE.Group();
  for (const sx of [-1, 1]) { const ey = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), new THREE.MeshBasicMaterial({ color: '#ffe14a' })); ey.position.set(-60 + sx * 2.4, 6, 0.6); drainEyes.add(ey); }
  scene.add(drainEyes);

  // ── Gateways: house front door + park gate ──────────────────────────────
  b.box({ p: [-200, 145, -169], s: [100, 230, 4], r: 0.8, mat: b.mat('#ff8a1f', { roughness: 0.6 }), collide: false });
  const dGap = new THREE.Mesh(new THREE.PlaneGeometry(96, 3), new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }));
  dGap.position.set(-200, 31.5, -166.9); scene.add(dGap);
  b.box({ p: [232, 31, -90], s: [40, 2, 150], r: 0.5, mat: b.mat('#3f8f3a', { roughness: 1 }) });
  for (let i = 0; i < 40; i++) { const bl = new THREE.Mesh(new THREE.ConeGeometry(1.4, 14 + Math.random() * 16, 4), new THREE.MeshStandardMaterial({ color: '#58b043' })); bl.position.set(215 + Math.random() * 35, 38, -160 + Math.random() * 140); scene.add(bl); }

  // ── Discoveries ─────────────────────────────────────────────────────────
  const discoveries = [
    { id: 'fry', emoji: '🍟', title: 'THE FRY', text: 'One single, perfect french fry. Golden. Salted. A legendary drop.', p: V(140, 4, 26), r: 14 },
    { id: 'can', emoji: '🥤', title: 'FIZZ CAN', text: 'The spill around it is basically 90% sugar. Sticky-sweet paradise. Watch your feet.', p: V(-10, 2, 72), r: 22 },
    { id: 'puddle', emoji: '🌈', title: 'OIL RAINBOW', text: 'A puddle with a rainbow trapped inside it. Gorgeous. Also, definitely toxic.', p: V(70, 1, 130), r: 30 },
    { id: 'gum', emoji: '🩷', title: 'THE GUM', text: 'Pink. Ancient. Extremely stuck. Do not step in it. (You stepped in it.)', p: V(-20, 31, -60), r: 12 },
    { id: 'drain', emoji: '👀', title: 'THE DRAIN', text: 'It echoes. Something down there is blinking at you. Nope. Nope nope nope.', p: V(-60, 1, 14), r: 22 },
    { id: 'deck', emoji: '🛹', title: 'ABANDONED DECK', text: 'Grip tape is the best floor ever. Kickflip status: impossible. You have six feet.', p: V(20, 45, -112), r: 30 },
    { id: 'neon', emoji: '💡', title: 'NEON SIGN', text: '24/7 SNAX. You climbed a brick wall for this glow. Worth it. The moths agree.', p: V(-60, 200, -167), r: 50 },
    { id: 'lamp', emoji: '🗼', title: 'LAMP SUMMIT', text: 'Three metres up a lamp post. That\'s 600 of you stacked. Moth rave in progress.', p: V(90, 592, -10), r: 26 },
    { id: 'graffiti', emoji: '🎨', title: 'WALL ART', text: 'Someone sprayed "TINY BUT MIGHTY". They get it. They really get it.', p: V(-150, 32, -150), r: 30 },
    { id: 'cap', emoji: '🛁', title: 'BOTTLE CAP SPA', text: 'Rainwater hot tub. Well, cold tub. Spa day, ant edition.', p: V(-90, 2, 150), r: 12 },
    { id: 'pizza', emoji: '🍕', title: 'PIZZA CRUST', text: 'Food for a week. Or for a whole colony for a day. Bring friends.', p: V(-108, 35, -92), r: 18 },
  ];
  const gateways = [
    { to: 'house', label: 'THE FLOOR', p: V(-200, 30.3, -160), r: 10 },
    { to: 'tree', label: 'THE TREE', p: V(226, 32.3, -90), r: 12 },
  ];

  function update(dt, t, fx) {
    for (const m of moths.children) {
      const u = m.userData;
      m.position.set(90 + Math.cos(t * u.s + u.o) * u.r, 555 + Math.sin(t * u.s * 1.7 + u.o) * 10 - u.h * 0.3, 45 + Math.sin(t * u.s + u.o) * u.r);
    }
    for (const r of ripples) {
      r.t += dt * 0.8;
      if (r.t > 1) { r.t = 0; const a = Math.random() * 6.28, d = Math.random() * 40; r.m.position.x = 70 + Math.cos(a) * d; r.m.position.z = 130 + Math.sin(a) * d; }
      r.m.scale.setScalar(1 + r.t * 7); r.m.material.opacity = (1 - r.t) * 0.5;
    }
    // neon flicker
    const fl = Math.random() < 0.02 ? 0.3 : 1;
    sign.material.color.setScalar(fl); neonPink.intensity = 1.4 * fl;
    drainEyes.visible = Math.sin(t * 0.7) > -0.2 && (t % 4 > 0.2);
  }

  return {
    name: 'THE STREET', accent: '#ff3ea5', crumbLabel: 'sugar', crumbColor: '#ff9bea',
    bounds: { minX: -236, maxX: 245, minZ: -173, maxZ: 250 },
    spawns: { default: { p: V(0, 1, 40), f: V(0, 0, -1) }, house: { p: V(-200, 31, -132), f: V(0, 0, 1) }, tree: { p: V(198, 31, -90), f: V(-1, 0, 0) } },
    discoveries, gateways,
    crumbs: { count: 40, top: 200, extra: [V(90, 593, 0), V(90, 588, 30), V(-60, 237, -170), V(110, 46, -166), V(20, 44.5, -150), V(158, 47, -14)] },
    hazard: { type: 'pigeon', tele: 1.9, radius: 9, every: 28, maxY: 34, coverHeight: 250, warn: '🐦 PIGEON INCOMING!', death: 'PECKED', car: { minZ: 12 } },
    sun, sunDir: moonDir, exposure: 1.0, envIntensity: 0.2,
    bloom: { strength: 0.75, radius: 0.6, threshold: 0.72 },
    rain: true,
    rival: { type: 'toxic', p: V(-172, 30, -40) },
    home: { p: V(150, 30, -100) },
    zones: [{ p: V(-4, 0, 74), r: 24, tag: 'sticky', label: 'STICKY SODA' }, { p: V(70, 0, 130), r: 46, tag: 'water', label: 'SPLASHING' }],
    update,
  };
}
