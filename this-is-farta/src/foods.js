// ─────────────────────────────────────────────────────────────────────────────
// The menu. Rule of the wasteland: if a food has COLOUR, it has GAS.
//   toots   charges added to the tummy       food    hunger restored
//   range   metres the cloud reaches         cone    half-angle, radians
//   effect  which zombie reaction it causes (see zombies.js)
//   synth   recipe for the sound (see audio.js)
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const GAS = {
  beans: {
    name: 'Old Beans', fart: 'The Bean Blast', color: '#ff8f8f', toots: 3, food: 16, range: 7, cone: 0.55, effect: 'stiff',
    blurb: 'Stuns zombies stiff. Timberrrr!',
    eat: ['Best before: the apocalypse.', 'Crunchy. Beans should not be crunchy.', 'The can growled at me first.'],
    synth: { dur: 0.75, f0: 105, f1: 62, wob: 0.25, air: 0.15, stutter: 0.12 },
  },
  cabbage: {
    name: 'Swamp Cabbage', fart: 'The Green Mist', color: '#7dff5a', toots: 2, food: 20, range: 7, cone: 0.7, effect: 'choke',
    blurb: 'Zombies grab their throats. No air left!',
    eat: ['It was warm. Why was it warm?', 'Tastes like wet socks and regret.', 'My tummy just said a bad word.'],
    synth: { dur: 1.15, f0: 150, f1: 85, wob: 0.15, air: 0.75, stutter: 0.02 },
  },
  cheese: {
    name: 'Very Blue Cheese', fart: 'The Floaty One', color: '#58b8ff', toots: 2, food: 18, range: 6.5, cone: 0.55, effect: 'balloon',
    blurb: 'Puffs zombies up like balloons. Bye!',
    eat: ['It has fur. I ate the fur.', 'This cheese is older than me.', 'Squeaky going in. Squeakier coming out.'],
    synth: { dur: 0.95, f0: 130, f1: 420, wob: 0.12, air: 0.1, stutter: 0.03 },
  },
  prunes: {
    name: 'Power Prunes', fart: 'The Purple Panic', color: '#c77dff', toots: 2, food: 14, range: 6, cone: 0.6, effect: 'runs',
    blurb: 'Gives zombies the runs. It is contagious!',
    eat: ['Grandma warned me about these.', 'One prune is plenty. I had nine.', 'I should find a bathroom. Or a zombie.'],
    synth: { dur: 1.0, f0: 85, f1: 125, wob: 0.6, air: 0.25, stutter: 0.35 },
  },
  farti: {
    name: 'THE FARTICHOKE', fart: 'THIS IS FARTA', color: '#ffc61a', toots: 1, food: 40, range: 8, cone: 0.6, effect: 'kick',
    blurb: 'A real root, really nicknamed the fartichoke. Fart. Turn. KICK.',
    eat: ['I can feel it. I can feel EVERYTHING.', 'Scientists begged me not to.', 'The ground is shaking. No wait. That is me.'],
    synth: { dur: 2.0, f0: 74, f1: 38, wob: 0.3, air: 0.3, stutter: 0.08 },
  },
};
export const GAS_IDS = Object.keys(GAS);
export const MAX_TOOTS = 9;

// No colour, no gas. Boring, but it fills you up.
export const SAFE = {
  cracker: { name: 'Plain Cracker', food: 38, eat: ['Dry. Beige. Zero toots.', 'A very sensible cracker.', 'My tummy feels... fine? Boring.'] },
  tin: { name: 'Mystery Tin', food: 14, color: '#ff5fd2', blurb: 'No label. Could be anything. Eaten on the spot.',
    eat: ['No label. What could possibly go wrong?', 'The tin just said "Contents: Yes".', 'Tastes like... a surprise.', 'It was humming before I opened it.'] },
};
// What a mystery tin does, about a second after you eat it. Weights add up to 100.
export const MYSTERY = [
  { id: 'burp', w: 30, title: '*BURP*', sub: ['That\'s it? That\'s all you\'ve got?', 'Excuse me. Nothing else happened.', 'A burp. The tin was mostly air.'] },
  { id: 'squeak', w: 25, title: '*squeak*', sub: ['That was adorable. Nearby zombies are confused.', 'Like a tiny duck. Zombies looked around.'] },
  { id: 'trumpet', w: 30, title: 'TRUMPET BLAST!', sub: ['Two free toots! The tummy plays jazz now.'] },
  { id: 'sbd', w: 15, title: 'SILENT... BUT DEADLY', sub: ['Nobody heard it. EVERYBODY smelled it.', 'Not a sound. The whole street fell over.'] },
];
export function rollMystery() { let r = Math.random() * 100; for (const m of MYSTERY) if ((r -= m.w) < 0) return m; return MYSTERY[0]; }
export const info = (id) => GAS[id] || SAFE[id];

// What containers and the street hand out (the fartichoke is placed separately).
export function randomFood() {
  const r = Math.random();
  return r < 0.3 ? 'beans' : r < 0.48 ? 'cabbage' : r < 0.63 ? 'cheese' : r < 0.78 ? 'prunes' : r < 0.89 ? 'tin' : 'cracker';
}

// ── Models ───────────────────────────────────────────────────────────────────
const cache = new Map();
const mat = (color, emissive = 0.25) => {
  const k = color + emissive;
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.6, emissive: color, emissiveIntensity: emissive, flatShading: true }));
  return cache.get(k);
};
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };

const BUILD = {
  beans(g) {
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.36, 14), mat('#b9b9b9', 0)));
    g.add(mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.22, 14), mat('#ff6b6b')));
    const lid = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 14), mat('#d8d8d8', 0), 0.12, 0.26, 0); lid.rotation.z = -1.1; g.add(lid);
    for (let i = 0; i < 7; i++) { const b = mesh(new THREE.SphereGeometry(0.045, 6, 5), mat('#ff8f8f'), Math.cos(i * 2.4) * 0.08, 0.19 + (i % 2) * 0.02, Math.sin(i * 2.4) * 0.08); b.scale.x = 1.5; g.add(b); }
  },
  cabbage(g) {
    g.add(mesh(new THREE.IcosahedronGeometry(0.2, 1), mat('#a5f07a')));
    for (let i = 0; i < 6; i++) {
      const l = mesh(new THREE.SphereGeometry(0.205 + i * 0.011, 7, 5, 0, 1.9, 0.45, 1.75), mat(i % 2 ? '#4fae3a' : '#6fd14f'));
      l.rotation.set(0.25 * Math.sin(i * 3), i * 2.1, 0.15 + i * 0.04); g.add(l);
    }
  },
  cheese(g) {
    const s = new THREE.Shape(); s.moveTo(-0.24, -0.16); s.lineTo(0.28, 0); s.lineTo(-0.24, 0.16);
    const w = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); w.rotateX(-Math.PI / 2); w.translate(0, -0.1, 0);
    g.add(mesh(w, mat('#9ed6ff')));
    [[-0.1, 0.1, 0.02], [0.05, 0.1, -0.01], [-0.17, 0.1, -0.07], [-0.24, 0, 0.05], [-0.02, 0, 0.09], [-0.24, 0.04, -0.07]].forEach((p, i) => g.add(mesh(new THREE.SphereGeometry(0.035 + (i % 3) * 0.01, 7, 6), mat('#2f7fd0'), ...p)));
  },
  prunes(g) {
    for (let i = 0; i < 8; i++) {
      const p = mesh(new THREE.DodecahedronGeometry(0.1), mat(i % 2 ? '#9a4fd6' : '#b768f0'), Math.cos(i * 1.26) * (i < 5 ? 0.15 : 0.07), i < 5 ? -0.08 : 0.05, Math.sin(i * 1.26) * (i < 5 ? 0.15 : 0.07));
      p.scale.set(1.25, 0.85, 1); p.rotation.set(i, i * 2, 0); g.add(p);
    }
  },
  farti(g) {
    const m = mat('#ffb800', 0.7), m2 = mat('#ffd75e', 0.7);
    g.add(mesh(new THREE.IcosahedronGeometry(0.2, 1), m));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, y = -0.14 + (i / 9) * 0.3;
      g.add(mesh(new THREE.IcosahedronGeometry(0.08 + (i % 3) * 0.025, 0), i % 2 ? m : m2, Math.cos(a) * 0.17, y, Math.sin(a) * 0.17));
    }
    for (let i = 0; i < 4; i++) { const l = mesh(new THREE.ConeGeometry(0.035, 0.24, 4), mat('#ffe9a0', 0.6), Math.cos(i * 1.57) * 0.05, 0.28, Math.sin(i * 1.57) * 0.05); l.rotation.set(Math.sin(i * 1.57) * 0.4, 0, -Math.cos(i * 1.57) * 0.4); g.add(l); }
  },
  tin(g) {   // a dented, label-less can with a scribbled question mark
    const can = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.32, 14), mat('#b4b4b4', 0)); can.rotation.z = 0.12; g.add(can);
    const dent = mesh(new THREE.SphereGeometry(0.06, 6, 5), mat('#8a8a8a', 0), 0.12, 0.03, 0.04); dent.scale.set(0.4, 1, 1); g.add(dent);
    for (const y of [0.165, -0.165]) { const r = mesh(new THREE.TorusGeometry(0.14, 0.012, 5, 16), mat('#d0d0d0', 0), y * 0.12, y, 0); r.rotation.x = Math.PI / 2; g.add(r); }
    const q = new THREE.Group(), pink = mat('#ff5fd2', 0.6);
    const hook = mesh(new THREE.TorusGeometry(0.05, 0.018, 5, 12, Math.PI * 1.4), pink, 0, 0.04, 0); hook.rotation.z = -0.5; q.add(hook);
    q.add(mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), pink, 0.005, -0.03, 0), mesh(new THREE.SphereGeometry(0.02, 6, 5), pink, 0.005, -0.09, 0));
    for (let i = 0; i < 2; i++) { const c = q.clone(); c.position.set(0, 0.02, 0); c.rotation.y = i * Math.PI; c.children.forEach((m) => { m.position.z += 0.145; }); g.add(c); }
  },
  cracker(g) {
    for (let i = 0; i < 3; i++) { const c = mesh(new THREE.BoxGeometry(0.32, 0.03, 0.32), mat('#cfcfcf', 0.1), i * 0.02, i * 0.045 - 0.04, 0); c.rotation.y = i * 0.5; g.add(c); }
  },
};
export function foodModel(id) { const g = new THREE.Group(); BUILD[id](g); return g; }
