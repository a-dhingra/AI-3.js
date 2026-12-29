// The paddler's body, seen from the chase camera and in the water. The arms, legs and paddle belong to the cockpit.
import * as THREE from 'three';
import { tube } from './cockpit.js';
import { loadTex } from './gfx.js';
import { damp, sm, lerp } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), se = (a, k) => (Math.abs(Math.cos(a)) ** k + Math.abs(Math.sin(a)) ** k) ** (-1 / k);
const prof = (T, t) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < t) i++; const a = T[i], b = T[i + 1], f = sm(a[0], b[0], t); return [lerp(a[1], b[1], f), lerp(a[2], b[2], f), lerp(a[3], b[3], f)]; };
// a closed body of elliptical rings along y. rows: [height, half-width, half-depth, forward shift]
function loft(rows, k = 2.4, n = 28, m = 36, fold = 0) {
  const y0 = rows[0][0], H = rows[rows.length - 1][0] - y0, g = tube(t => ({ p: V(0, y0 + t * H, 0), o: V(1, 0, 0), u: V(0, 0, 1) }), n, m, () => 1), p = g.attributes.position;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const q = i * (m + 1) + j, a = j / m * 6.28318, y = y0 + i / n * H, [w, d, z] = prof(rows, y), r = se(a, k), f = 1 + fold * Math.sin(y * 70 + 2 * Math.sin(a * 2)) * .5 + fold * Math.sin(y * 41 + a * 3) * .5; p.setXYZ(q, Math.cos(a) * r * w * f, y, Math.sin(a) * r * d * f - z); }
  g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (m + 1), b = a + m, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g;
}
export class Rider {
  constructor() { this.g = new THREE.Group(); this.torso = new THREE.Group(); this.head = new THREE.Group(); this.g.add(this.torso); this.torso.add(this.head); this.tw = this.pi = this.ro = this.hy = 0; }
  async build() {
    const [cloth, drops, wet] = await Promise.all(['cloth_nor', 'drops_nor', 'wet'].map(n => loadTex(`textures/${n}.webp`))), rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
    const M = o => new THREE.MeshStandardMaterial(o), add = (g, m, p = this.torso) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; };
    const navy = M({ color: '#17294f', roughness: .7, normalMap: rep(cloth, 3, 1.4), normalScale: new THREE.Vector2(.3, .3) }), red = M({ color: '#c8321a', roughness: .62, roughnessMap: rep(wet, 2, 2), normalMap: rep(cloth, 5, 3), normalScale: new THREE.Vector2(.22, .22) }), black = M({ color: '#15171a', roughness: .6, normalMap: rep(cloth, 6, 1), normalScale: new THREE.Vector2(.2, .2) }), grey = M({ color: '#c9ced2', roughness: .35, metalness: .3 }), shell = M({ color: '#f1f1ec', roughness: .22, normalMap: rep(drops, 2, 1.5), normalScale: new THREE.Vector2(.25, .25) }), skin = M({ color: '#9a6a4c', roughness: .55 }), glass = M({ color: '#0b0d10', roughness: .08, metalness: .4 });
    // hips at the origin, dry top with a shoulder yoke, neoprene collar
    add(loft([[-.09, .165, .13, 0], [.02, .175, .125, 0], [.16, .16, .11, 0], [.32, .185, .118, .005], [.43, .2, .112, 0], [.49, .165, .088, -.005], [.535, .085, .07, -.01], [.56, .062, .06, -.012]], 2.5, 40, 36, .012), navy);
    add(loft([[.52, .068, .066, -.01], [.55, .062, .062, -.012], [.6, .056, .058, -.012]], 2, 8, 28, .01), black);
    // buoyancy vest: slab foam front and back, black sides, webbing and a reflective strip
    add(loft([[.1, .176, .13, .004], [.125, .19, .148, .006], [.26, .192, .155, .008], [.38, .198, .15, .006], [.44, .176, .132, .002], [.475, .13, .1, -.002], [.49, .1, .08, -.004]], 3.2, 40, 44), red);
    for (const y of [.15, .235]) add(loft([[y, .194, .153, .006], [y + .004, .1965, .1575, .006], [y + .026, .1975, .1585, .007], [y + .03, .195, .156, .007]], 3.2, 6, 44), black);
    for (const s of [-1, 1]) {
      add(loft([[.13, .02, .08, 0], [.15, .024, .092, 0], [.36, .024, .09, 0], [.4, .018, .07, 0]], 2.4, 16, 20), black).position.x = s * .178; // side panels
      const st = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .1, .4, .135), V(s * .108, .475, .098), V(s * .112, .512, .02), V(s * .108, .48, -.07), V(s * .1, .4, -.135)]), 24, .021, 10), red); st.scale.set(1, 1, 1);
      const bk = add(new THREE.BoxGeometry(.034, .026, .014), grey); bk.position.set(s * .045, .163, -.163);
    }
    const rf = add(new THREE.BoxGeometry(.16, .028, .006, 8, 1, 1), grey), rp = rf.geometry.attributes.position; for (let i = 0; i < rp.count; i++) rp.setZ(i, rp.getZ(i) - rp.getX(i) ** 2 * .7); rf.geometry.computeVertexNormals(); rf.position.set(0, .375, .148);
    const lash = add(new THREE.BoxGeometry(.05, .05, .008), black); lash.position.set(0, .32, .153);
    // head: neoprene cap and helmet over a lean face with wraparound glasses
    const H = this.head; H.position.set(0, .6, .005); const el = (x, y, z, sx, sy, sz, m, s = 28) => { const o = add(new THREE.SphereGeometry(1, s, s * .7 | 0), m, H); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o; };
    el(0, .1, -.008, .07, .098, .083, skin); el(0, .045, -.045, .043, .04, .045, skin); el(0, .075, -.093, .012, .02, .017, skin, 14); el(0, .042, -.082, .024, .009, .012, M({ color: '#7d4a3a', roughness: .6 }), 12); for (const s of [-1, 1]) el(s * .069, .09, .01, .011, .022, .015, skin, 12);
    const gl = add(new THREE.SphereGeometry(1, 32, 12, Math.PI * 1.12, Math.PI * .76, 1.28, .5), glass, H); gl.position.set(0, .103, -.004); gl.scale.set(.0765, .09, .094); glass.side = THREE.DoubleSide;
    const dome = new THREE.SphereGeometry(1, 40, 24, 0, 6.2832, 0, 1.86), dp = dome.attributes.position; for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), y = dp.getY(i), z = dp.getZ(i), rib = .022 * Math.exp(-(((Math.abs(x) - .32) / .07) ** 2)) * sm(-.1, .5, y), brow = y < .12 ? sm(.12, -.28, y) * .05 : 0; dp.setXYZ(i, x * (.094 + .094 * rib), (y < 0 && z < -.1 ? y * .25 : y) * (.102 + .1 * rib), z * (.112 + .1 * rib) - (z < 0 ? brow * .1 : 0)); } dome.computeVertexNormals();
    shell.side = THREE.DoubleSide; const hd = add(dome, shell, H); hd.position.set(0, .125, .006);
    const rim = add(new THREE.TorusGeometry(1, .035, 8, 48), black, H); rim.rotation.x = Math.PI / 2 + .02; rim.position.set(0, .121, .004); rim.scale.set(.0945, .1125, .13);
    for (const s of [-1, 0, 1]) for (const z of [-.035, .035]) { const v = el(s * .038, .125 + .1 * Math.sqrt(Math.max(0, 1 - (s * .038 / .094) ** 2 - (z / .112) ** 2)), .006 + z, .009, .004, .019, black, 10); v.rotation.set(z * 8, 0, -s * .42); }
    const stripe = add(new THREE.TorusGeometry(1, .06, 6, 48, Math.PI), red, H); stripe.rotation.y = Math.PI / 2; stripe.position.set(0, .125, .006); stripe.scale.set(.111, .1035, .11);
    for (const s of [-1, 1]) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .083, .1, .01), V(s * .07, .045, -.015), V(s * .035, .008, -.045), V(0, .002, -.05)]), 14, .0042, 6), black, H);
    this.pose({ lean: 0 }, null, 0, 0, 1);
  }
  // Works out how the body moves with the stroke, then returns the shoulder point the arms hang from.
  pose(raft, S, ph, t, dt) {
    const drive = S && S.wait <= 0 ? Math.sin(Math.min(1, ph / .62) * Math.PI) : 0, reach = S && S.wait <= 0 ? sm(0, .16, ph) * (1 - sm(.16, .6, ph)) : 0, s = S ? S.side : 0;
    this.tw = damp(this.tw, s * (reach * .3 - drive * .1), 12, dt); this.pi = damp(this.pi, reach * .17 + .06 + .012 * Math.sin(t * 1.3), 10, dt); this.ro = damp(this.ro, raft.lean * .46 + s * drive * .06, 7, dt);
    const T = this.torso; T.position.set(0, .22, .72); T.rotation.set(-this.pi, this.tw, -this.ro, 'ZXY'); this.head.rotation.set(this.pi * .7 + .03, -this.tw * .8 + (this.look || 0), this.ro * .75); T.updateMatrix(); return V(0, .49, -.09).applyMatrix4(T.matrix);
  }
}
