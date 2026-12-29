// Pure simulation-side river: path, flow, surface height. No three.js here, so the physics
// and the water shader both read exactly the same baked surface.
import { clamp, lerp, sm, rng, noise, fbm, ridge } from './util.js';
export const S0 = -160, TAIL = 700, DS = 0.8, NN = 128;
const G = 9.81;
// Travelling chop. Same table is written into the GLSL. [ks, kn, omega, phase, amp]
export const CHOP = [[0.62, 0.31, 1.7, 0.3, 0.34], [0.93, -0.74, 2.3, 1.9, 0.25], [1.55, 0.95, 3.1, 4.1, 0.17], [-0.7, 1.9, 3.4, 2.2, 0.13], [2.6, -1.3, 4.6, 5.0, 0.09]];
export const PULSE = [0.24, 1.55, 0.19, 0.37]; // amp, omega, ks, kn

export class River {
  constructor(cfg) {
    this.cfg = cfg; this.len = cfg.len; this.s1 = cfg.len + TAIL; const R = rng(cfg.seed); this.R = R;
    this._path(); this._rocks(); this._shoreRocks(); this._collide(); this._bake();
  }
  _path() {
    const c = this.cfg, n = this.n = this.s1 - S0 + 1, F = () => new Float32Array(n);
    this.px = F(); this.pz = F(); this.th = F(); this.kap = F(); this.yb = F(); this.V = F(); this.E = F(); this.hw = F(); this.bL = F(); this.bR = F(); this.phi = F(); this.kw = F(); this.rap = F(); this.line = F();
    let x = 0, z = 0, y = 0, phi = 0;
    for (let i = 0; i < n; i++) {
      const s = i + S0; let th = 0, k = 0;
      for (const [a, L, p] of c.curve) { const w = 2 * Math.PI / L; th += a * Math.sin(s * w + p); k += a * w * Math.cos(s * w + p); }
      this.th[i] = th; this.kap[i] = k; this.px[i] = x; this.pz[i] = z; x += Math.cos(th); z += Math.sin(th);
      let v = c.v0, e = 0, hw = c.hw * (1 + .16 * noise(s / 130, 3.3)), sl = .0012, rp = 0;
      for (const r of c.rapids) {
        const u = s - r.at; if (u < -70 || u > r.L + 130) continue;
        const b = sm(-28, 8, u) * (1 - sm(r.L, r.L + 85, u));
        v += (r.v - c.v0) * b; hw = lerp(hw, r.hw, sm(-60, 0, u) * (1 - sm(r.L, r.L + 90, u)));
        const env = sm(-6, 16, u) * (1 - sm(r.L * .75, r.L + 45, u)) * lerp(1, .6, clamp(u / r.L, 0, 1)); e = Math.max(e, r.A * env); rp = Math.max(rp, sm(-12, 10, u) * (1 - sm(r.L, r.L + 55, u)));
        sl += r.drop / r.L * sm(-14, 14, u) * (1 - sm(r.L - 20, r.L + 14, u));
      }
      this.V[i] = v; this.E[i] = e; this.hw[i] = hw; this.rap[i] = rp; y -= sl; this.yb[i] = y;
      this.bR[i] = hw + 2.6 * fbm(s / 24, 5.1) + 1.2 * noise(s / 6, 1); this.bL[i] = hw + 2.6 * fbm(s / 24, 55.7) + 1.2 * noise(s / 6, 91);
      const k0 = G / (v * v) / .8; this.kw[i] = k0; phi += k0; this.phi[i] = phi;
      this.line[i] = hw * .42 * noise(s / 75, 21 + c.seed);
    }
    this.W = 0; for (let i = 0; i < n; i++) this.W = Math.max(this.W, this.bL[i], this.bR[i]); this.W += 4;
  }
  at(a, s) { const f = clamp(s - S0, 0, this.n - 1.001), i = f | 0; return lerp(a[i], a[i + 1], f - i); }
  toWorld(s, n, o = {}) { const t = this.at(this.th, s); o.x = this.at(this.px, s) - Math.sin(t) * n; o.z = this.at(this.pz, s) + Math.cos(t) * n; o.th = t; return o; }
  toLocal(x, z, s, o = {}) { // Newton from a nearby guess
    let n = 0; for (let k = 0; k < 4; k++) { const t = this.at(this.th, s), dx = x - this.at(this.px, s), dz = z - this.at(this.pz, s), ds = dx * Math.cos(t) + dz * Math.sin(t); n = -dx * Math.sin(t) + dz * Math.cos(t); s = clamp(s + ds / Math.max(.3, 1 - this.at(this.kap, s) * n), S0 + 1, this.s1 - 2); if (Math.abs(ds) < .005) break; } o.s = s; o.n = n; return o;
  }
  _rocks() {
    const c = this.cfg, R = this.R, L = this.rocks = [];
    for (const r of c.rapids) {
      let tries = 0, k = 0;
      while (k < r.rocks && tries++ < 400) {
        const s = r.at - 5 + R() * (r.L + 25), hw = this.at(this.hw, s), rad = lerp(c.rockR[0], c.rockR[1], R() * R()), n = (R() * 2 - 1) * (hw - 1);
        if (Math.abs(n - this.at(this.line, s)) < rad + (c.clear || 4.5)) continue;
        if (L.some(q => Math.hypot(q.s - s, q.n - n) < (q.r + rad) * 1.15 + 3.2)) continue;
        const sub = R() < .3; L.push({ s, n, r: rad, sub, y: this.at(this.yb, s) - rad * (sub ? .92 : .22), river: true }); k++;
      }
    }
    this.holes = []; for (const r of c.rapids) for (let [u, n, w, a] of r.holes) { // always leave a runnable line past the hole
      const s = r.at + u, l = this.at(this.line, s), hw = this.at(this.hw, s); if (Math.abs(n - l) < w + 2.5) { const sg = Math.abs(l + (w + 2.5) * Math.sign(n - l || 1)) < hw - 2 ? Math.sign(n - l || 1) : -Math.sign(l || 1); n = l + sg * (w + 2.5); }
      this.holes.push({ s, n, w, a }); }
  }
  _shoreRocks() { // boulders along both banks, some standing out in the water
    const c = this.cfg, R = rng(c.seed + 5), L = this.shore = [], add = (s, n, y, r) => L.push({ s, n, y, r, sq: .85 });
    for (let s = S0 + 10; s < this.s1 - 60; s += 3) for (const side of [-1, 1]) {
      const near = this.at(this.rap, s), k = c.bankRocks * (.8 + 1.5 * near) * (1 + .8 * noise(s / 25, side * 5)); let cnt = Math.floor(k * 2.3 + R());
      while (cnt-- > 0) { const u = R(), d = -1.4 + u * u * 15, rad = lerp(.3, c.rockR[1] * .8, R() ** 3.2) * (d < 0 ? .7 : 1), b = this.bank(side, s), y = this.at(this.yb, s) + this.prof(side, s, Math.max(d, -1)); if (Math.abs(this.prof(side, s, d + 1) - this.prof(side, s, d - 1)) > 1.7) continue; add(s + R() * 3, side * (b + d + rad * .3), y + rad * .12, rad); }
      if (s > 30 && R() < (c.edgeRocks || .1)) { const rad = lerp(.7, c.rockR[1] * .62, R()), d = -1 - R() * 4; add(s + R() * 3, side * (this.bank(side, s) + d), this.at(this.yb, s) - rad * .15, rad); }
    }
  }
  _collide() { // give every rock its shape once: the renderer draws it and the physics hits it, so what you see is what you bump
    const R = rng(this.cfg.seed + 6), EXT = [[.957, .757, 1.38], [1.083, .666, 1.385], [1.105, .832, 1.088], [.832, .802, 1.497]]; this.rockIdx = new Map();
    for (const q of [...this.rocks, ...this.shore]) {
      q.w = this.toWorld(q.s, q.n); q.k = R() * 4 | 0; const e = q.e = [R() * .5 - .25, R() * 6.28, R() * .5 - .25], v = q.r * (q.river ? 1.06 : 1), c = q.sc = [v * (.9 + R() * .3), v * (q.sq || 1) * (.8 + R() * .3), v * (.9 + R() * .3)]; q.h = EXT[q.k].map((x, i) => x * c[i] * .95);
      const [a, b] = [Math.cos(e[0]), Math.sin(e[0])], [C, d] = [Math.cos(e[1]), Math.sin(e[1])], [E, f] = [Math.cos(e[2]), Math.sin(e[2])]; q.m = [C * E, -C * f, d, a * f + b * E * d, a * E - b * f * d, -b * C, b * f - a * E * d, b * E + a * f * d, a * C]; // same XYZ Euler matrix three.js builds
      const far = Math.max(...q.h); if (!q.river && Math.abs(q.n) - far > this.bank(Math.sign(q.n), q.s) + .5) continue; // up the beach, out of reach
      for (let b = Math.floor((q.s - far - 2) / 16); b <= Math.floor((q.s + far + 2) / 16); b++) { if (!this.rockIdx.has(b)) this.rockIdx.set(b, []); this.rockIdx.get(b).push(q); }
    }
  }
  _bake() {
    const NS = this.NS = Math.floor((this.s1 - S0) / DS), W = this.W, dn = this.dn = 2 * W / (NN - 1), c = this.cfg;
    const A = this.A = new Float32Array(NS * NN * 4), B = this.B = new Float32Array(NS * NN * 4), C = this.C = new Float32Array(NS * NN); // C: hole strength
    const src = new Float32Array(NS * NN);
    for (let i = 0; i < NS; i++) {
      const s = S0 + i * DS, V = this.at(this.V, s), E = this.at(this.E, s), ph = this.at(this.phi, s), kw = this.at(this.kw, s), rp = this.at(this.rap, s), hw = this.at(this.hw, s), line = this.at(this.line, s);
      const crest = 1 + .38 * noise(ph / 6.283, 77), bL = this.at(this.bL, s), bR = this.at(this.bR, s);
      for (let j = 0; j < NN; j++) {
        const n = -W + j * dn, o = (i * NN + j) * 4, b = n < 0 ? bL : bR, e = Math.abs(n) / b; let vs = V * 1.12 * Math.max(0, 1 - e ** 5) - .35 * sm(.8, .98, e), vn = 0;
        // main tongue wave train + two oblique laterals
        const g = Math.exp(-(((n - line) / (hw * .5)) ** 2)), wob = .5 * noise(s / 9, n / 5), p1 = ph + wob + (n - line) * (n - line) * .012, sk = p1 + .3 * Math.cos(p1), q1 = Math.pow(.5 + .5 * Math.sin(sk), 1.7) * 2 - .82;
        const p2 = ph * 1.21 + n * kw * 1.1 + 1, p3 = ph * 1.13 - n * kw * 1.25 + noise(s / 14, n / 7), side = 1 - g * .55;
        let w = E * crest * (.78 * g + .12) * q1 + E * .3 * side * Math.sin(p2) + E * .27 * side * Math.sin(p3); w *= sm(1.04, .8, e);
        let h = 0, turb = (.045 + .3 * rp * (.4 + .6 * E) * sm(1.05, .7, e) + .05 * V / 6) * (c.chop || 1), hole = 0;
        let f = E > .2 ? sm(.55, 1.15, q1 + noise(s / 2.2, n / 2.2) * .5) * g * Math.min(1, E * .85) : 0; f += rp * .05 * (1 + noise(s / 5, n / 3)) + sm(.86, .99, e) * (.03 + .3 * rp) * sm(1.12, 1, e);
        A[o] = h; A[o + 1] = w; A[o + 2] = 0; A[o + 3] = turb; B[o + 2] = vs; B[o + 3] = vn; C[o >> 2] = hole; src[o >> 2] = f;
      }
    }
    const cell = (s, n, rs, rn, fn) => { for (let i = Math.max(0, Math.floor((s - rs[0] - S0) / DS)); i <= Math.min(NS - 1, (s + rs[1] - S0) / DS); i++) for (let j = Math.max(0, Math.floor((n - rn + W) / dn)); j <= Math.min(NN - 1, (n + rn + W) / dn); j++) fn((i * NN + j), S0 + i * DS - s, -W + j * dn - n); };
    for (const q of this.rocks) {
      const V = this.at(this.V, q.s), r = q.r, amp = Math.min(1.5, V * V / (2 * G) * .55) * (q.sub ? .75 : 1);
      cell(q.s, q.n, [r * 6, r * 11], r * 5, (o, x, y) => {
        const d2 = Math.max(x * x + y * y, r * r), k = q.sub ? .3 : .55, a4 = o * 4, wk = x > 0 ? Math.exp(-((y / (r * (.9 + .09 * x / r))) ** 2)) * Math.exp(-x / (r * 4.5)) : 0;
        const v0 = B[a4 + 2]; B[a4 + 2] = v0 * (1 - k * r * r * (x * x - y * y) / (d2 * d2)) * (1 - wk * 1.12 * k) - wk * .25; B[a4 + 3] += -v0 * k * 2 * r * r * x * y / (d2 * d2);
        const up = ((x + r * .85) ** 2 + y * y * .7) / (r * r * .55);
        A[a4] += amp * Math.exp(-up); // pillow
        const dx = x - r * 1.35; A[a4] -= amp * .6 * Math.exp(-(dx * dx + y * y) / (r * r * .7)); // the hole behind
        const bx = x - r * 2.6; A[a4 + 1] += amp * .55 * Math.exp(-(bx * bx + y * y * .6) / (r * r * .6)); // boil line
        A[a4 + 3] += .22 * wk; src[o] += wk * .55 * sm(0, r, x) + Math.exp(-up) * .5 + (q.sub ? .9 * Math.exp(-(dx * dx + y * y) / (r * r)) : 0);
        if (q.sub) { A[a4] += amp * .5 * Math.exp(-(x * x + y * y) / (r * r * .6)); C[o] = Math.max(C[o], .5 * Math.exp(-(dx * dx + y * y) / (r * r))); }
      });
    }
    for (const q of this.holes) cell(q.s, q.n, [7, 16], q.w * 1.5, (o, x, y) => {
      const arc = x + y * y * .035, m = Math.exp(-((y / q.w) ** 4)), a4 = o * 4; // smiling ledge hole: dip, then a steep backwash
      A[a4] -= q.a * .75 * Math.exp(-((arc / 1.9) ** 2)) * m; const f = Math.exp(-(((arc - 3.4 - q.a * .5) / (1.35 + q.a * .75)) ** 2)) * m; A[a4 + 1] += q.a * 1.05 * f + q.a * .3 * Math.exp(-(((arc - 10) / 2.6) ** 2)) * m;
      C[o] = Math.max(C[o], q.a * Math.exp(-(((arc - 2.4) / 1.9) ** 2)) * m); B[a4 + 2] *= 1 - .8 * f; A[a4 + 3] += .3 * f; src[o] += 1.2 * f + .5 * Math.exp(-(((arc - 1) / 1.5) ** 2)) * m;
    });
    // foam: march the sources downstream along the flow
    const cur = new Float32Array(NN), nx = new Float32Array(NN);
    for (let i = 0; i < NS; i++) {
      const s = S0 + i * DS, rp = this.at(this.rap, s), dec = Math.exp(-DS / lerp(30, 11, rp));
      for (let j = 0; j < NN; j++) { const o = (i * NN + j) * 4, vs = B[o + 2], jj = clamp(j - clamp(B[o + 3] / Math.max(.8, vs), -1.2, 1.2) * DS / this.dn, 0, NN - 1.001), a = jj | 0, d = jj - a; nx[j] = (cur[a] * (1 - d) + cur[a + 1] * d) * dec; }
      for (let j = 0; j < NN; j++) { const l = nx[Math.max(0, j - 1)], r = nx[Math.min(NN - 1, j + 1)]; cur[j] = Math.min(1, nx[j] * .94 + (l + r) * .03 + src[i * NN + j] * DS * .3); A[(i * NN + j) * 4 + 2] = cur[j]; }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NN; j++) { // static slopes
      const at = (a, b) => { const o = (clamp(a, 0, NS - 1) * NN + clamp(b, 0, NN - 1)) * 4; return A[o] + A[o + 1]; }, o = (i * NN + j) * 4;
      B[o] = (at(i + 1, j) - at(i - 1, j)) / (2 * DS) + (this.at(this.yb, S0 + i * DS + 1) - this.at(this.yb, S0 + i * DS - 1)) / 2; B[o + 1] = (at(i, j + 1) - at(i, j - 1)) / (2 * dn);
    }
  }
  // Full surface sample. o: {h, vs, vn, gs, gn, ht, foam, turb, hole}
  sample(s, n, t, o) {
    const fi = clamp((s - S0) / DS, 0, this.NS - 1.001), fj = clamp((n + this.W) / this.dn, 0, NN - 1.001), i = fi | 0, j = fj | 0, u = fi - i, v = fj - j;
    const a = (i * NN + j) * 4, b = a + NN * 4, w00 = (1 - u) * (1 - v), w01 = (1 - u) * v, w10 = u * (1 - v), w11 = u * v, A = this.A, B = this.B, C = this.C;
    const g = (T, k) => T[a + k] * w00 + T[a + 4 + k] * w01 + T[b + k] * w10 + T[b + 4 + k] * w11;
    const wave = g(A, 1), turb = g(A, 3), ps = PULSE[1] * t + PULSE[2] * s + PULSE[3] * n, pu = 1 + PULSE[0] * Math.sin(ps);
    let ch = 0, cs = 0, cn = 0, ct = PULSE[0] * PULSE[1] * Math.cos(ps) * wave;
    for (const [ks, kn, om, ph, am] of CHOP) { const p = ks * s + kn * n - om * t + ph, S = Math.sin(p), K = Math.cos(p) * am; ch += am * S; cs += ks * K; cn += kn * K; ct -= turb * om * K; }
    o.h = this.at(this.yb, s) + g(A, 0) + wave * pu + turb * ch; o.gs = g(B, 0) + turb * cs; o.gn = g(B, 1) + turb * cn; o.vs = g(B, 2); o.vn = g(B, 3); o.ht = ct;
    o.foam = g(A, 2); o.turb = turb; o.hole = C[a >> 2] * w00 + C[(a >> 2) + 1] * w01 + C[b >> 2] * w10 + C[(b >> 2) + 1] * w11; return o;
  }
  // Ground height above local water level at distance d from the waterline.
  prof(side, s, d) {
    if (d < 0) return Math.max(-3, d * .55); const c = this.cfg.id, z = side * 40, wall = (a, w, H) => H * sm(a, a + w, d);
    if (c === 'colorado') {
      const g1 = ridge(s / 46, z + 3), n1 = noise(s / 170, z), a = 5 + 15 * sm(-.4, .8, n1) - 5 * g1, but = 13 * ridge(s / 38, z + 9), h1 = 34 + 24 * noise(s / 140, z + 5);
      return 1.5 * sm(0, 7, d) + .16 * d + .8 * fbm(s / 6, d / 6 + z) * sm(1, 8, d) + wall(a, 9, h1) + wall(a + 4 + h1 * .1, 30, h1 * .35) + wall(a + 62 + but * 1.6, 12, 74) + wall(a + 118 + but * 2.2, 14, 62) + .22 * Math.max(0, d - a - 80) + wall(a + 190 + but * 3, 16, 95) + 7 * fbm(s / 30, d / 30 + z) * sm(12, 40, d);
    }
    if (c === 'ganga') {
      const n1 = noise(s / 120, z), be = 6 + 17 * sm(-.1, .8, n1), t = Math.max(0, d - be), cl = sm(.1, -.6, n1);
      return 1.3 * sm(0, 10, d) + .05 * d + .35 * fbm(s / 5, d / 5 + z) * sm(1, 6, d) + wall(be, 5, 3 + 12 * cl) + 300 * (1 - Math.exp(-t * (.62 + .16 * noise(s / 260, z + 4)) / 300)) + 26 * ridge(s / 105 + d / 300, d / 170 + z) * sm(10, 140, t) + 5 * fbm(s / 22, d / 22 + z) * sm(4, 30, t);
    }
    const n1 = noise(s / 90, z), be = 5 + 7 * (n1 + 1); return 1.6 * sm(0, 7, d) + .7 * fbm(s / 4, d / 4 + z) * sm(0, 5, d) + wall(be, 9, 6 + 4 * n1) + .1 * Math.max(0, d - be) + (24 + 30 * noise(s / 330, z + 8)) * sm(be + 10, be + 170, d) + 9 * fbm(s / 50, d / 50 + z) * sm(10, 60, d);
  }
  // Lateral offset for a bank distance; squeezes the inside of bends so the strip never folds.
  squeeze(side, s, b, d) { const k = this.at(this.kap, s) * side, R = k > 1e-5 ? .78 / k : 1e9, n = b + d; return n > R * .5 ? R * .5 + R * .5 * (1 - Math.exp(-(n - R * .5) / (R * .5))) : n; }
  bank(side, s) { return this.at(side < 0 ? this.bL : this.bR, s); }
}
