/* =================================================================
   SPIP Hack 2027: the building blocks of the detailed Bangkok.
   Everything here is shape only: landmarks, vehicles, boats, plants, people.
   city-lab-bangkok.js places them and brings them to life.
   ================================================================= */
import * as THREE from "./vendor/three/three.module.min.js";

export const C = {
  g1: 0x575587, g2: 0xc247a3, g3: 0xea4655, g4: 0xfa5c15,
  night: 0x1e1e2f, ink: 0x1f0b1a, dark: 0x12060f, bronze: 0x825e2c,
  cyan: 0x23ffde, yellow: 0xfff87b, sand: 0xf1c060, sage: 0x8dbeb0,
  white: 0xfffffe, tint: 0xffffff, grey: 0xb9b9c6,
};
export const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
export const WINDOWS = -1; // use as "glow": the shader draws lit windows on that surface

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();

/* A kit collects many coloured shapes and turns them into one mesh, so a whole
   landmark costs a single draw call. glow: 0 = lit by the sun, 1 = shines. */
export function kit() {
  const P = [], N = [], K = [], G = [];
  const api = {
    add(geometry, colour, { at = [0, 0, 0], rot = [0, 0, 0], s = 1, glow = 0 } = {}) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      const size = Array.isArray(s) ? s : [s, s, s];
      g.applyMatrix4(m4.compose(p3.set(...at), q.setFromEuler(e.set(...rot)), s3.set(...size)));
      g.computeVertexNormals();
      const pos = g.attributes.position.array, nor = g.attributes.normal.array;
      col.set(colour);
      for (let i = 0; i < pos.length; i += 3) {
        P.push(pos[i], pos[i + 1], pos[i + 2]); N.push(nor[i], nor[i + 1], nor[i + 2]);
        K.push(col.r, col.g, col.b); G.push(glow);
      }
      return api;
    },
    // A box that stands on (x, y, z)
    box: (w, h, d, x, y, z, colour, o = {}) => api.add(new THREE.BoxGeometry(w, h, d), colour, { ...o, at: [x, y + h / 2, z] }),
    // A cylinder that stands on (x, y, z)
    tube: (r0, r1, h, x, y, z, colour, o = {}) => api.add(new THREE.CylinderGeometry(r1, r0, h, o.n || 8), colour, { ...o, at: [x, y + h / 2, z] }),
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute("aCol", new THREE.Float32BufferAttribute(K, 3));
      g.setAttribute("aGlow", new THREE.Float32BufferAttribute(G, 1));
      return g;
    },
  };
  return api;
}

/* ---------- Thai temple roof: stacked tiers, orange field, green border, gold finials ---------- */
const gable = (len, d, h) => {
  const s = new THREE.Shape([[-d / 2, 0], [-d * 0.27, h * 0.4], [0, h], [d * 0.27, h * 0.4], [d / 2, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2);
};
export function hall(k, x, y, z, len, d, turn = 0, tiers = 3) {
  const put = (lx, ly, lz) => [x + lx * Math.cos(turn) + lz * Math.sin(turn), y + ly, z - lx * Math.sin(turn) + lz * Math.cos(turn)];
  const rot = [0, turn, 0], wall = 0.42 * d;
  k.add(new THREE.BoxGeometry(len * 1.08, 0.14, d * 1.12), C.grey, { at: put(0, 0.07, 0), rot });
  k.add(new THREE.BoxGeometry(len * 0.82, wall, d * 0.66), mix(C.grey, C.sand, 0.25), { at: put(0, 0.14 + wall / 2, 0), rot, glow: 0.12 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const lx = (i / 5 - 0.5) * len * 0.94;
    k.add(new THREE.BoxGeometry(0.06, wall, 0.06), C.sand, { at: put(lx, 0.14 + wall / 2, s * d * 0.44), rot, glow: 0.25 });
    if (i < 5) k.add(new THREE.BoxGeometry(len * 0.07, wall * 0.62, 0.02), C.yellow, { at: put(lx + len * 0.094, 0.14 + wall * 0.42, s * d * 0.336), rot, glow: 0.85 });
  }
  for (let i = 0; i < tiers; i++) {
    const l = len * (1 - i * 0.2), dd = d * (1 - i * 0.12), h = d * 0.62 * (1 - i * 0.05), base = 0.14 + wall + i * d * 0.17;
    k.add(gable(l, dd, h), mix(C.sage, C.cyan, 0.22), { at: put(0, base, 0), rot });
    k.add(gable(l * 0.93, dd * 0.9, h * 0.9), C.g4, { at: put(0, base + h * 0.1 + 0.02, 0), rot, glow: 0.18 });
    for (const s of [-1, 1]) {
      k.add(gable(0.03, dd * 0.8, h * 0.8), C.sand, { at: put(s * (l / 2 + 0.01), base + h * 0.06, 0), rot, glow: 0.45 }); // gilded gable
      k.add(new THREE.ConeGeometry(0.035, 0.34, 4), C.yellow, { at: put(s * (l / 2 + 0.03), base + h + 0.13, 0), rot: [0, turn, -s * 0.35], glow: 0.7 }); // chofa
      for (const b of [-1, 1]) k.add(new THREE.ConeGeometry(0.03, 0.2, 4), C.yellow, { at: put(s * (l / 2 + 0.02), base + 0.06, b * dd * 0.5), rot: [0, turn, -s * 0.7], glow: 0.6 });
    }
  }
}

/* ---------- Wat Arun: a prang with the real stepped, many-cornered plan ---------- */
const CORNER = [[1, 0.42], [0.87, 0.42], [0.87, 0.6], [0.74, 0.6], [0.74, 0.74], [0.6, 0.74], [0.6, 0.87], [0.42, 0.87], [0.42, 1]];
const PLAN = [0, 1, 2, 3].flatMap((t) => CORNER.map(([x, z]) => { const a = t * Math.PI / 2; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; }));
function loft(rings) {
  const pos = [], n = PLAN.length;
  for (let i = 0; i < rings.length - 1; i++) {
    const [r0, y0] = rings[i], [r1, y1] = rings[i + 1];
    for (let j = 0; j < n; j++) {
      const a = PLAN[j], b = PLAN[(j + 1) % n];
      const A = [a[0] * r0, y0, a[1] * r0], B = [b[0] * r0, y0, b[1] * r0], D = [a[0] * r1, y1, a[1] * r1], E = [b[0] * r1, y1, b[1] * r1];
      pos.push(...A, ...D, ...B, ...B, ...D, ...E);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
export function prang(k, lines, x, z, s, fine = true) {
  const at = [x, 0, z], ring = (r, y, c) => {
    const a = lines.get(c) || lines.set(c, []).get(c);
    PLAN.forEach((p, j) => { const n = PLAN[(j + 1) % PLAN.length]; a.push(x + p[0] * r * s, y * s, z + p[1] * r * s, x + n[0] * r * s, y * s, z + n[1] * r * s); });
  };
  let y = 0;
  const band = (r0, r1, h, c, glow = 0.1) => { k.add(loft([[r0, y], [r1, y + h], [Math.max(r1 - 0.5, 0), y + h]]), c, { at, s, glow }); y += h; };
  const stone = (t) => mix(mix(C.g1, C.g2, 0.35), C.sand, t);
  // Three wide terraces, each with a coloured porcelain band and a bright rim
  [[2.6, 2.42, 0.5], [2.1, 1.92, 0.55], [1.66, 1.48, 0.6]].forEach(([r0, r1, h], i) => {
    band(r0, r0 - 0.04, h * 0.22, stone(0.55), 0.2);
    band(r0 - 0.14, r1, h * 0.56, stone(0.12 + i * 0.1), 0.06);
    band(r1 + 0.09, r1 + 0.09, h * 0.22, stone(0.7), 0.3);
    ring(r1 + 0.09, y, C.cyan);
  });
  // The body, then the ribbed, corn-shaped top
  band(1.24, 1.06, 0.34, stone(0.3)); band(1.12, 1.12, 0.08, C.g4, 0.5); band(1.0, 0.9, 0.5, stone(0.25), 0.1);
  band(0.98, 0.98, 0.08, C.sage, 0.6); ring(0.98, y, C.cyan);
  const rows = fine ? 11 : 6, top = 4.1;
  for (let i = 0; i < rows; i++) {
    const r = (t) => 0.86 * Math.pow(1 - t, 0.62) + 0.1, t0 = i / rows, t1 = (i + 1) / rows, h = top / rows;
    band(r(t0) * 0.96, r(t1) * 0.94, h * 0.72, stone(0.15 + t0 * 0.5), 0.08);
    band(r(t1) + 0.05, r(t1) + 0.02, h * 0.28, i % 3 === 0 ? C.sand : i % 3 === 1 ? mix(C.sage, C.cyan, 0.3) : C.g2, 0.45);
    if (fine || i % 2) ring(r(t1) + 0.05, y - h * 0.14, C.cyan);
  }
  k.tube(0.1 * s, 0.03 * s, 0.5 * s, x, y * s, z, C.sand, { glow: 0.7, n: 6 });
  k.tube(0.03 * s, 0.01 * s, 0.7 * s, x, (y + 0.5) * s, z, C.yellow, { glow: 1, n: 5 });
  for (const t of fine ? [-1, 0, 1] : []) k.add(new THREE.ConeGeometry(0.03 * s, 0.34 * s, 4), C.yellow, { at: [x + t * 0.11 * s, (y + 0.62) * s, z], rot: [0, 0, -t * 0.35], glow: 1 });
  if (!fine) return;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a);
    // steep stairs on every side, then a lit niche
    for (let j = 0; j < 13; j++) { const d = 2.95 - j * 0.115; k.add(new THREE.BoxGeometry(0.56, 0.135, 0.17), j % 2 ? C.grey : C.white, { at: [x + dx * d * s, (0.07 + j * 0.128) * s, z + dz * d * s], rot: [0, a, 0], s, glow: 0.12 }); }
    k.add(new THREE.BoxGeometry(0.5, 0.62, 0.2), stone(0.6), { at: [x + dx * 1.02 * s, 2.4 * s, z + dz * 1.02 * s], rot: [0, a, 0], s, glow: 0.2 });
    k.add(new THREE.BoxGeometry(0.24, 0.42, 0.04), C.yellow, { at: [x + dx * 1.13 * s, 2.34 * s, z + dz * 1.13 * s], rot: [0, a, 0], s, glow: 1 });
    k.add(new THREE.ConeGeometry(0.34, 0.46, 4), C.g4, { at: [x + dx * 1.02 * s, 2.93 * s, z + dz * 1.02 * s], rot: [0, a + Math.PI / 4, 0], s, glow: 0.3 });
  }
}

/* ---------- Golden Mount: a planted hill with a spiral path and a golden bell ---------- */
export function goldenMount(k, x, z, rand) {
  [[2.5, 2.2, 0.7], [2.05, 1.75, 0.65], [1.6, 1.35, 0.6]].forEach(([r0, r1, h], i) => {
    const y = [0, 0.7, 1.35][i];
    k.tube(r0, r1, h, x, y, z, mix(C.bronze, C.ink, 0.35), { n: 14 });
    k.add(new THREE.TorusGeometry(r1 + 0.05, 0.05, 4, 28), C.white, { at: [x, y + h, z], rot: [Math.PI / 2, 0, 0], glow: 0.4 });
  });
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, t = (i % 3), r = [2.35, 1.95, 1.55][t] + rand() * 0.2, s = 0.24 + rand() * 0.2;
    k.add(new THREE.IcosahedronGeometry(1, 0), mix(C.sage, C.ink, 0.25 + rand() * 0.35), { at: [x + Math.cos(a) * r, [0.25, 0.95, 1.55][t] + rand() * 0.25, z + Math.sin(a) * r], s });
  }
  k.tube(1.25, 1.25, 0.5, x, 1.95, z, C.white, { n: 16, glow: 0.15 });
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(0.13, 0.3, 0.04, x + Math.sin(a) * 1.25, 2.03, z + Math.cos(a) * 1.25, C.yellow, { rot: [0, a, 0], glow: 0.9 }); }
  const bell = [[1.12, 0], [1.12, 0.12], [1.0, 0.16], [1.02, 0.3], [0.9, 0.34], [0.92, 0.46], [0.8, 0.5], [0.76, 0.72], [0.66, 1.05], [0.5, 1.28], [0.34, 1.36], [0.34, 1.52], [0.2, 1.56], [0.24, 1.66], [0.16, 1.7], [0.19, 1.82], [0.12, 1.86], [0.14, 1.98], [0.08, 2.05], [0.02, 2.95]];
  k.add(new THREE.LatheGeometry(bell.map(([r, y]) => new THREE.Vector2(r, y)), 28), C.sand, { at: [x, 2.45, z], glow: 0.42 });
  k.add(new THREE.IcosahedronGeometry(0.07, 0), C.yellow, { at: [x, 5.42, z], glow: 1 });
}

/* ---------- Giant Swing ---------- */
export function giantSwing(k, x, z, turn = 0.3) {
  const dx = Math.cos(turn), dz = -Math.sin(turn), red = C.g3;
  k.tube(0.95, 0.9, 0.12, x, 0, z, C.grey, { n: 16 }); k.tube(0.75, 0.7, 0.12, x, 0.12, z, C.white, { n: 16, glow: 0.1 });
  for (const s of [-1, 1]) {
    k.add(new THREE.CylinderGeometry(0.055, 0.1, 2.9, 7), red, { at: [x + dx * s * 0.4, 1.6, z + dz * s * 0.4], rot: [0, turn, s * 0.06], glow: 0.25 });
    k.add(new THREE.CylinderGeometry(0.045, 0.07, 0.8, 6), red, { at: [x + dx * s * 0.52, 0.62, z + dz * s * 0.52], rot: [0, turn, s * 0.16], glow: 0.25 });
    k.add(new THREE.ConeGeometry(0.05, 0.3, 4), C.sand, { at: [x + dx * s * 0.62, 3.3, z + dz * s * 0.62], rot: [0, turn, -s * 0.5], glow: 0.7 });
  }
  k.add(new THREE.BoxGeometry(1.0, 0.09, 0.12), red, { at: [x, 2.72, z], rot: [0, turn, 0], glow: 0.3 });
  k.add(new THREE.BoxGeometry(1.22, 0.12, 0.14), red, { at: [x, 3.08, z], rot: [0, turn, 0], glow: 0.3 });
  k.add(new THREE.ConeGeometry(0.3, 0.26, 4), C.sand, { at: [x, 3.24, z], rot: [0, turn + Math.PI / 4, 0], s: [1.2, 1, 0.5], glow: 0.6 });
}

/* ---------- Baiyoke Tower II ---------- */
export function baiyoke(k, x, z) {
  const wall = mix(C.sand, C.g1, 0.62);
  k.box(3, 1.3, 2.8, x, 0, z, wall, { glow: WINDOWS });
  k.tube(1.35, 1.3, 1.6, x, 1.3, z, wall, { n: 12, glow: WINDOWS });
  k.tube(1.12, 1.02, 6.4, x, 2.9, z, wall, { n: 12, glow: WINDOWS });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; k.box(0.34, 7.2, 0.34, x + Math.cos(a) * 1.06, 2.6, z + Math.sin(a) * 1.06, C.sand, { rot: [0, -a, 0], glow: 0.12 }); }
  k.tube(1.02, 0.86, 1.2, x, 9.3, z, mix(C.sand, C.g1, 0.3), { n: 12, glow: WINDOWS });
  k.tube(0.98, 0.98, 0.14, x, 10.2, z, C.yellow, { n: 16, glow: 0.8 });
  k.tube(0.8, 0.5, 0.7, x, 10.5, z, C.sand, { n: 12, glow: 0.35 });
  k.tube(0.62, 0.62, 0.1, x, 11.1, z, C.g3, { n: 16, glow: 0.9 });
  k.tube(0.07, 0.02, 2.3, x, 11.2, z, C.white, { n: 5, glow: 0.4 });
}

/* ---------- Elephant Building: three legs, one body, an eye and a tusk ---------- */
export function elephant(k, x, z) {
  const skin = mix(C.grey, C.g1, 0.62);
  for (const [i, h] of [[-1, 3.4], [0, 3.4], [1, 3.4]]) k.box(1.15, h, 1.3, x + i * 1.95, 0, z, skin, { glow: WINDOWS });
  k.box(5.05, 1.55, 1.3, x, 3.4, z, skin, { glow: WINDOWS });
  k.box(5.15, 0.1, 1.4, x, 4.95, z, C.g2, { glow: 0.6 });
  k.tube(0.3, 0.3, 0.06, x + 1.9, 4.05, z + 0.66, C.ink, { n: 20, rot: [Math.PI / 2, 0, 0] });
  k.tube(0.17, 0.17, 0.08, x + 1.9, 4.05, z + 0.67, C.yellow, { n: 16, rot: [Math.PI / 2, 0, 0], glow: 1 });
  k.box(0.5, 0.95, 0.4, x + 2.65, 2.55, z + 0.2, C.sand, { glow: 0.55 }); // tusk
  k.box(0.7, 1.3, 0.08, x + 0.95, 3.55, z + 0.68, mix(skin, C.g2, 0.35), { glow: 0.12 }); // ear
}

/* ---------- Rama VIII Bridge: one tall gold-tipped pylon and a fan of gold cables ---------- */
export function ramaBridge(k, lines, bx, bz) {
  const foot = bx - 5.2, gold = lines.get(C.sand) || lines.set(C.sand, []).get(C.sand);
  const from = bx - 9, to = bx + 8;
  k.box(to - from, 0.16, 1.05, (from + to) / 2, 1.1, bz, mix(C.grey, C.g1, 0.45));
  for (const s of [-1, 1]) k.box(to - from, 0.1, 0.05, (from + to) / 2, 1.26, bz + s * 0.5, C.sand, { glow: 0.55 });
  for (let x = from + 0.7; x < to; x += 1.4) {
    if (Math.abs(x - bx) > 3.2) k.box(0.16, 1.1, 0.7, x, 0, bz, mix(C.grey, C.g1, 0.6));
    for (const s of [-1, 1]) { k.box(0.025, 0.42, 0.025, x, 1.26, bz + s * 0.5, C.grey); k.box(0.08, 0.05, 0.08, x, 1.68, bz + s * 0.47, C.yellow, { glow: 1 }); }
  }
  for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.1, 0.17, 5.2, 6), mix(C.grey, C.sand, 0.4), { at: [foot, 2.55, bz + s * 0.42], rot: [-s * 0.13, 0, 0], glow: 0.18 });
  k.box(0.18, 0.12, 0.95, foot, 2.3, bz, C.sand, { glow: 0.4 });
  k.tube(0.16, 0.11, 3.1, foot, 4.9, bz, mix(C.grey, C.sand, 0.55), { n: 6, glow: 0.25 });
  k.tube(0.13, 0.17, 0.3, foot, 8.0, bz, C.sand, { n: 8, glow: 0.7 }); k.tube(0.16, 0.01, 0.6, foot, 8.3, bz, C.yellow, { n: 8, glow: 1 });
  for (let i = 0; i < 24; i++) {
    const top = 7.9 - i * 0.1, x = foot + 1.2 + i * 0.48;
    for (const s of [-1, 1]) gold.push(foot, top, bz, x, 1.3, bz + s * 0.46);
    if (i < 14) gold.push(foot, top, bz, foot - 0.5 - i * 0.24, 1.3, bz);
  }
}

/* ---------- BTS station: concourse, platforms, the curved roofs, stairs ---------- */
export function btsStation() {
  const k = kit(), L = 5.4, steel = mix(C.grey, C.white, 0.4);
  k.box(L, 0.12, 2.1, 0, 1.28, 0, mix(C.grey, C.g1, 0.4)); // concourse under the track
  k.box(L * 0.92, 0.5, 1.9, 0, 1.4, 0, mix(C.g1, C.grey, 0.3), { glow: 0.2 });
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) k.box(0.3, 0.26, 0.03, (i - 5.5) * 0.41, 1.5, s * 0.96, i % 4 === 0 ? C.cyan : C.yellow, { glow: 0.9 });
  for (const s of [-1, 1]) {
    k.box(L, 0.16, 0.62, 0, 2.34, s * 0.78, mix(C.grey, C.g1, 0.2)); // platform
    k.box(L, 0.03, 0.06, 0, 2.5, s * 0.5, C.yellow, { glow: 0.8 });
    k.box(L, 0.22, 0.04, 0, 2.5, s * 1.07, mix(C.sage, C.g1, 0.2), { glow: 0.2 }); // green railing
    for (let i = 0; i < 6; i++) k.box(0.06, 1.05, 0.06, (i - 2.5) * 0.98, 2.5, s * 0.92, steel);
    // two wings of roof that sweep up from the middle
    for (let j = 0; j < 6; j++) k.add(new THREE.BoxGeometry(L * 1.08, 0.04, 0.23), j % 2 ? steel : C.grey, { at: [0, 3.5 + Math.sin(j / 5 * 1.5) * 0.24, s * (1.28 - j * 0.2)], rot: [s * (0.5 - j * 0.1), 0, 0], glow: 0.1 });
    k.box(L * 1.08, 0.03, 0.03, 0, 3.46, s * 1.38, C.cyan, { glow: 1 });
    for (let j = 0; j < 8; j++) k.box(0.34, 0.1, 0.2, s * (L / 2 + 0.1 + j * 0.17), 1.28 - j * 0.17, s * 0.85, C.grey); // stairs
  }
  for (const x of [-1.8, 0, 1.8]) k.box(0.34, 1.3, 0.4, x, 0, 0, mix(C.grey, C.g1, 0.5));
  k.box(1.5, 0.3, 0.05, 0, 1.78, 1.02, C.g3, { glow: 0.55 });
  return k.build();
}

/* ---------- Traffic. Every vehicle points along +x. Pure white parts take the vehicle's own colour. ---------- */
const wheels = (k, xs, r, w) => { for (const x of xs) for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(r, r, 0.03, 8), C.dark, { at: [x, r, s * w], rot: [Math.PI / 2, 0, 0] }); };
export function taxi() {
  const k = kit();
  k.box(0.56, 0.1, 0.24, 0, 0.05, 0, C.tint, { glow: 0.12 }); k.box(0.3, 0.09, 0.21, -0.02, 0.15, 0, C.night); k.box(0.26, 0.025, 0.2, -0.02, 0.235, 0, C.tint, { glow: 0.12 });
  k.box(0.07, 0.035, 0.1, -0.02, 0.26, 0, C.yellow, { glow: 1 });
  for (const s of [-1, 1]) { k.box(0.02, 0.04, 0.06, 0.285, 0.085, s * 0.08, C.yellow, { glow: 1 }); k.box(0.02, 0.04, 0.06, -0.285, 0.085, s * 0.08, C.g3, { glow: 1 }); }
  wheels(k, [-0.17, 0.17], 0.05, 0.12);
  return k.build();
}
export function tukTuk() {
  const k = kit();
  k.box(0.34, 0.1, 0.22, -0.06, 0.06, 0, C.tint, { glow: 0.15 }); k.box(0.12, 0.12, 0.13, 0.15, 0.06, 0, C.tint, { glow: 0.15 }); // body and nose
  k.box(0.1, 0.12, 0.2, -0.17, 0.14, 0, C.g3, { glow: 0.2 }); k.box(0.06, 0.12, 0.08, 0.02, 0.15, 0, C.sand); // seat, driver
  for (const s of [-1, 1]) for (const x of [-0.21, 0.1]) k.box(0.015, 0.19, 0.015, x, 0.14, s * 0.1, C.sand, { glow: 0.4 });
  k.box(0.4, 0.03, 0.25, -0.05, 0.32, 0, C.sand, { glow: 0.3 }); k.box(0.34, 0.03, 0.2, -0.05, 0.35, 0, C.tint, { glow: 0.3 });
  k.box(0.02, 0.05, 0.05, 0.215, 0.11, 0, C.yellow, { glow: 1 }); k.box(0.02, 0.04, 0.2, -0.24, 0.08, 0, C.g3, { glow: 1 }); k.box(0.015, 0.025, 0.2, 0.15, 0.3, 0, C.cyan, { glow: 1 });
  wheels(k, [-0.15], 0.045, 0.11); k.add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), C.dark, { at: [0.17, 0.045, 0], rot: [Math.PI / 2, 0, 0] });
  return k.build();
}
export function bus() {
  const k = kit();
  k.box(0.98, 0.3, 0.28, 0, 0.06, 0, C.tint, { glow: 0.1 }); k.box(0.99, 0.06, 0.285, 0, 0.1, 0, C.sand, { glow: 0.2 });
  for (let i = 0; i < 6; i++) k.box(0.12, 0.1, 0.29, -0.38 + i * 0.15, 0.21, 0, i % 3 ? C.yellow : C.night, { glow: i % 3 ? 0.8 : 0 });
  k.box(0.9, 0.03, 0.24, 0, 0.36, 0, C.white); k.box(0.02, 0.05, 0.2, 0.495, 0.1, 0, C.yellow, { glow: 1 }); k.box(0.02, 0.05, 0.22, -0.495, 0.1, 0, C.g3, { glow: 1 });
  wheels(k, [-0.32, 0.3], 0.06, 0.14);
  return k.build();
}

/* ---------- Boats. Every boat points along +z. ---------- */
export function longTail() {
  const k = kit();
  k.box(0.3, 0.12, 1.5, 0, 0.02, 0, mix(C.bronze, C.g4, 0.35)); k.box(0.32, 0.03, 1.5, 0, 0.13, 0, C.cyan, { glow: 0.35 });
  k.add(new THREE.BoxGeometry(0.2, 0.1, 0.5), C.g4, { at: [0, 0.17, 0.95], rot: [-0.35, 0, 0], glow: 0.15 }); k.add(new THREE.BoxGeometry(0.08, 0.08, 0.36), C.g3, { at: [0, 0.34, 1.27], rot: [-0.75, 0, 0], glow: 0.4 });
  k.box(0.13, 0.12, 0.05, 0, 0.36, 1.26, C.g2, { glow: 0.8 }); k.box(0.12, 0.1, 0.03, 0, 0.27, 1.22, C.yellow, { glow: 0.9 }); // ribbons on the prow
  for (const s of [-1, 1]) for (const z of [-0.45, 0, 0.45]) k.box(0.02, 0.24, 0.02, s * 0.13, 0.15, z, C.grey);
  k.box(0.34, 0.03, 1.1, 0, 0.39, 0, C.g4, { glow: 0.25 }); k.box(0.2, 0.1, 0.9, 0, 0.16, 0, C.yellow, { glow: 0.5 });
  k.add(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), C.grey, { at: [0, 0.12, -1.05], rot: [1.25, 0, 0] });
  return k.build();
}
export function expressBoat() {
  const k = kit();
  k.box(0.5, 0.16, 2.3, 0, 0.02, 0, C.white, { glow: 0.12 }); k.box(0.52, 0.05, 2.3, 0, 0.1, 0, C.g4, { glow: 0.4 });
  k.add(new THREE.ConeGeometry(0.35, 0.6, 4), C.white, { at: [0, 0.1, 1.42], rot: [Math.PI / 2, Math.PI / 4, 0], s: [1, 1, 0.35], glow: 0.1 });
  for (let i = 0; i < 9; i++) k.box(0.47, 0.17, 0.17, 0, 0.18, -0.95 + i * 0.22, C.yellow, { glow: 0.75 });
  k.box(0.56, 0.05, 2.2, 0, 0.37, -0.02, C.g4, { glow: 0.2 }); k.box(0.42, 0.05, 2.0, 0, 0.42, -0.02, C.g3, { glow: 0.2 });
  k.box(0.38, 0.16, 0.34, 0, 0.42, 0.86, C.white, { glow: 0.2 }); k.box(0.34, 0.07, 0.35, 0, 0.47, 0.87, C.night);
  return k.build();
}
export function barge() {
  const k = kit();
  for (let i = 0; i < 3; i++) { const z = -i * 1.75; k.box(0.62, 0.2, 1.5, 0, 0.0, z, mix(C.bronze, C.ink, 0.35)); k.add(new THREE.CylinderGeometry(0.3, 0.3, 1.3, 8, 1, false, 0, Math.PI), mix(C.bronze, C.sand, 0.25), { at: [0, 0.17, z], rot: [Math.PI / 2, -Math.PI / 2, 0], s: [1, 1, 0.55] }); k.box(0.08, 0.08, 0.08, 0, 0.3, z - 0.7, C.g3, { glow: 1 }); }
  k.box(0.3, 0.22, 0.6, 0, 0, 1.5, C.g3); k.box(0.2, 0.2, 0.26, 0, 0.2, 1.45, C.white, { glow: 0.3 }); k.box(0.21, 0.08, 0.16, 0, 0.27, 1.48, C.yellow, { glow: 1 });
  return k.build();
}

/* ---------- Plants, people, street furniture ---------- */
export function palm() {
  const k = kit();
  for (let i = 0; i < 5; i++) k.tube(0.05 - i * 0.004, 0.045 - i * 0.004, 0.36, 0.012 * i * i, i * 0.35, 0, i % 2 ? C.bronze : mix(C.bronze, C.ink, 0.4), { n: 5 });
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, up = (i % 3) * 0.16; // three layers of fronds that arch and droop
    let r = 0.02, y = 1.8;
    for (let j = 0; j < 4; j++) {
      const tilt = [0.75, 0.25, -0.45, -1.05][j] + up, len = [0.18, 0.2, 0.2, 0.17][j];
      k.add(new THREE.BoxGeometry(len * 1.12, 0.015, [0.07, 0.13, 0.11, 0.05][j]), mix(mix(C.sage, C.g1, 0.35), C.cyan, 0.1 + j * 0.2), { at: [0.19 + Math.cos(a) * (r + Math.cos(tilt) * len / 2), y + Math.sin(tilt) * len / 2, Math.sin(a) * (r + Math.cos(tilt) * len / 2)], rot: [0, -a, tilt], glow: 0.1 + j * 0.12 });
      r += Math.cos(tilt) * len; y += Math.sin(tilt) * len;
    }
  }
  return k.build();
}
export function person() { // white parts (the shirt) take the person's own colour
  const k = kit();
  k.box(0.07, 0.12, 0.06, 0, 0, 0, C.night); k.box(0.1, 0.13, 0.07, 0, 0.12, 0, C.tint, { glow: 0.35 });
  k.box(0.065, 0.07, 0.065, 0, 0.26, 0, C.sand, { glow: 0.1 }); k.box(0.075, 0.03, 0.075, 0, 0.32, 0, C.ink);
  return k.build();
}
export function umbrella() {
  const k = kit();
  k.box(0.02, 0.44, 0.02, 0, 0, 0, C.grey); k.add(new THREE.ConeGeometry(0.34, 0.16, 8), C.tint, { at: [0, 0.5, 0], glow: 0.3 });
  k.box(0.34, 0.17, 0.2, 0.05, 0.02, 0.05, mix(C.grey, C.g1, 0.3)); k.box(0.3, 0.05, 0.17, 0.05, 0.19, 0.05, C.yellow, { glow: 0.95 }); // food cart
  return k.build();
}
export function pole() {
  const k = kit();
  k.box(0.05, 1.5, 0.05, 0, 0, 0, mix(C.grey, C.g1, 0.5)); k.box(0.04, 0.04, 0.42, 0, 1.38, 0, C.grey); k.box(0.04, 0.04, 0.34, 0, 1.2, 0, C.grey);
  k.tube(0.07, 0.07, 0.2, 0.08, 1.0, 0, mix(C.grey, C.g1, 0.3), { n: 6 }); k.box(0.1, 0.03, 0.05, 0.08, 1.46, 0, C.sand, { glow: 1 });
  return k.build();
}
export function roofKit() { // water tank, air conditioners, aerial
  const k = kit();
  k.tube(0.13, 0.13, 0.26, -0.18, 0.05, 0.1, C.grey, { n: 8 }); k.tube(0.13, 0.03, 0.06, -0.18, 0.31, 0.1, C.grey, { n: 8 }); k.box(0.24, 0.05, 0.24, -0.18, 0, 0.1, C.g1);
  for (let i = 0; i < 2; i++) { k.box(0.17, 0.12, 0.09, 0.16, 0, -0.12 + i * 0.2, C.grey, { glow: 0.1 }); k.box(0.07, 0.07, 0.01, 0.16, 0.025, -0.07 + i * 0.2, C.ink); }
  k.box(0.012, 0.5, 0.012, 0.02, 0, -0.2, C.grey); k.box(0.2, 0.01, 0.012, 0.02, 0.4, -0.2, C.grey); k.box(0.14, 0.01, 0.012, 0.02, 0.46, -0.2, C.grey);
  return k.build();
}

/* ---------- SPIP: the Satit Prasarnmit campus on Sukhumvit 23 ----------
   Drawn from the photo on spip.in.th: a curved front that rises to a tall pointed
   wall with the school seal, red bands, blue windows with golden frames, a round
   entrance hall on columns, the white tower behind, and the hall with the swept roof. */
export const SPIP_H = 6.8; // height that the painted front covers
export const spipTop = (u) => (u < 0.27 ? 5.12 + 1.5 * Math.pow(1 - u / 0.27, 1.5) : 4.98 - 0.66 * Math.pow((u - 0.27) / 0.73, 1.15));
const W = 4.8, spipX = (u) => (u - 0.5) * W, spipZ = (u) => 0.55 * Math.sin(Math.PI * (0.1 + u * 0.8)) + (u < 0.27 ? 0.16 : 0);
export function spipFront() {
  const pos = [], uv = [], us = [...Array.from({ length: 12 }, (_, i) => i / 11 * 0.2699), ...Array.from({ length: 28 }, (_, i) => 0.2701 + i / 27 * 0.7299)];
  const back = -1.5, plain = [0.985, 3.0 / SPIP_H];
  const quad = (a, b, c, d, ta, tb, tc, td) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...ta, ...tb, ...tc, ...ta, ...tc, ...td); };
  for (let i = 0; i < us.length - 1; i++) {
    const u0 = us[i], u1 = us[i + 1], x0 = spipX(u0), x1 = spipX(u1), z0 = spipZ(u0), z1 = spipZ(u1), t0 = spipTop(u0), t1 = spipTop(u1);
    quad([x0, 0, z0], [x1, 0, z1], [x1, t1, z1], [x0, t0, z0], [u0, 0], [u1, 0], [u1, t1 / SPIP_H], [u0, t0 / SPIP_H]);
    const deep = u0 < 0.27 ? z0 - 0.5 : back, deep1 = u0 < 0.27 ? z1 - 0.5 : back; // the pointed wall is a thin fin, the rest is a full building
    quad([x0, t0, z0], [x1, t1, z1], [x1, t1, deep1], [x0, t0, deep], plain, plain, plain, plain);
    quad([x1, 0, back], [x0, 0, back], [x0, Math.min(t0, 4.98), back], [x1, Math.min(t1, 4.98), back], plain, plain, plain, plain);
    if (u0 < 0.27) { quad([x1, 0, deep1], [x0, 0, deep], [x0, t0, deep], [x1, t1, deep1], plain, plain, plain, plain); quad([x0, 4.98, deep], [x1, 4.98, deep1], [x1, 4.98, back], [x0, 4.98, back], plain, plain, plain, plain); }
  }
  for (const [u, s] of [[0, 1], [1, 0]]) {
    const x = spipX(u), z = spipZ(u), t = Math.min(spipTop(u), 4.98), a = [x, 0, back], b = [x, 0, z], c = [x, t, z], d = [x, t, back];
    if (s) quad(a, b, c, d, plain, plain, plain, plain); else quad(b, a, d, c, plain, plain, plain, plain);
  }
  quad([spipX(0), 4.98, spipZ(0) - 0.5], [spipX(0), 4.98, spipZ(0)], [spipX(0), spipTop(0), spipZ(0)], [spipX(0), spipTop(0), spipZ(0) - 0.5], plain, plain, plain, plain);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
export function paintSpip(ctx, w, h, seal) {
  const X = (u) => u * w, Y = (y) => h - y / SPIP_H * h, rect = (u0, y0, u1, y1, c) => { ctx.fillStyle = c; ctx.fillRect(X(u0), Y(y1), X(u1) - X(u0), Y(y0) - Y(y1)); };
  const blue = "#2f55c8", gold = "#f1c060", red = "#ea4655", wall = "#e9e9f0", shade = "#a9a9ba", dark = "#35304a";
  rect(0, 0, 1, SPIP_H, wall);
  rect(0, 0, 0.27, SPIP_H, "#d2d2dc"); // the pointed wall is bare concrete
  for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(80,80,110,${0.03 + (i % 5) * 0.012})`; ctx.fillRect((i * 97) % w, (i * 53) % h, 2 + (i % 3), 40 + (i * 31) % 160); }
  // The hall under the building: dark, with warm light inside
  rect(0.03, 0, 0.99, 0.98, dark); for (let i = 0; i < 9; i++) rect(0.08 + i * 0.1, 0.12, 0.13 + i * 0.1, 0.7, "#c98a3a");
  // Five floors of blue windows in golden frames, with ledges and air conditioners
  const bays = [[0.075, 0.215], [0.315, 0.5], [0.565, 0.745], [0.81, 0.955]];
  rect(0.06, 1.9, 0.23, 4.62, shade);
  ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(X(0.06), Y(4.6)); ctx.lineTo(X(0.09), Y(4.82)); ctx.lineTo(X(0.2), Y(4.82)); ctx.lineTo(X(0.23), Y(4.6)); ctx.fill();
  bays.forEach(([a, b], bay) => {
    for (let f = 0; f < 5; f++) {
      const y = 1.98 + f * 0.485; 
      rect(a - 0.012, y - 0.06, b + 0.012, y, "#ffffff"); rect(a - 0.012, y - 0.09, b + 0.012, y - 0.06, "#77778c"); // ledge and its shadow
      rect(a, y + 0.17, b, y + 0.38, blue);
      for (let j = 0; j <= 9; j++) rect(a + (b - a) * j / 9 - 0.0022, y + 0.17, a + (b - a) * j / 9 + 0.0022, y + 0.38, gold);
      for (let j = 0; j < 3; j++) { const ax = a + (b - a) * (0.1 + j * 0.27 + ((f + bay) % 2) * 0.08); rect(ax, y + 0.015, ax + 0.03, y + 0.13, "#ffffff"); ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(X(ax + 0.015), Y(y + 0.073), w * 0.0085, 0, 7); ctx.fill(); }
    }
  });
  for (const u of [0.525, 0.77]) for (let y = 2; y < 4.3; y += 0.075) for (let j = 0; j < 3; j++) rect(u + j * 0.006, y, u + j * 0.006 + 0.0035, y + 0.045, "#6a6a80"); // vent blocks
  rect(0.03, 1.84, 0.99, 1.9, red); rect(0.03, 1.36, 0.99, 1.62, red); rect(0.05, 1.05, 0.98, 1.3, blue); rect(0.05, 1.67, 0.98, 1.8, blue); // red bands and the first floor
  for (let i = 0; i < 26; i++) { rect(0.05 + i * 0.0372, 1.05, 0.055 + i * 0.0372, 1.3, "#ffffff"); rect(0.05 + i * 0.0372, 1.67, 0.055 + i * 0.0372, 1.8, "#ffffff"); }
  // The school's name along the sloping top
  ctx.save(); ctx.translate(X(0.3), Y(4.66)); ctx.rotate(0.115); ctx.fillStyle = "#5a5a70";
  ctx.font = `600 ${h * 0.027}px "Noto Sans Thai", Thonburi, sans-serif`; ctx.fillText("โรงเรียนสาธิต มศว ประสานมิตร", 0, 0, w * 0.62);
  ctx.restore();
  // The seal, high on the pointed wall: sized and placed so its whole red border clears the sloping edge
  const r = w * 0.06, ry = r * (W * 1.03 / w) / (SPIP_H / h), cx = X(0.0896), cy = Y(5.3); // ry keeps it round on the curved wall
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(cx, cy, r, ry, 0, 0, 7); ctx.fill();
  if (seal) ctx.drawImage(seal, 0, 0, seal.naturalHeight, seal.naturalHeight, cx - r * 1.12, cy - ry * 1.12, r * 2.24, ry * 2.24);
}
export function spipCampus() {
  const k = kit(), white = mix(C.grey, C.white, 0.9), blue = 0x2f55c8;
  // Forecourt
  k.box(8.8, 0.05, 5.4, 0.5, 0, 0.7, mix(C.g1, C.grey, 0.25)); for (let i = 0; i < 7; i++) k.box(8.8, 0.01, 0.03, 0.5, 0.05, -1.4 + i * 0.7, C.sand, { glow: 0.25 });
  for (let i = 0; i < 12; i++) k.box(0.03, 0.01, 5.4, -3.6 + i * 0.75, 0.05, 0.7, mix(C.g1, C.grey, 0.5));
  // Round entrance hall on columns
  const drum = (r, h, y, c, glow = 0.12) => k.add(new THREE.CylinderGeometry(r, r, h, 26, 1, false, -Math.PI / 2, Math.PI), c, { at: [0.55, y + h / 2, 0.42], glow });
  drum(1.52, 0.2, 0.92, white); drum(1.46, 0.24, 1.12, blue, 0.35); drum(1.52, 0.28, 1.36, C.g3, 0.45); drum(1.47, 0.14, 1.64, blue, 0.35); drum(1.52, 0.1, 1.78, white); drum(1.53, 0.05, 1.88, C.g3, 0.6); drum(1.45, 0.04, 1.91, C.grey);
  for (let i = 0; i < 15; i++) { const a = -Math.PI / 2 + (i + 0.5) / 15 * Math.PI; k.box(0.05, 0.24, 0.03, 0.55 + Math.sin(a) * 1.47, 1.12, 0.42 + Math.cos(a) * 1.47, C.white, { rot: [0, a, 0] }); if (i % 2) k.box(0.16, 0.18, 0.02, 0.55 + Math.sin(a) * 1.475, 1.15, 0.42 + Math.cos(a) * 1.475, C.yellow, { rot: [0, a, 0], glow: 0.9 }); }
  for (let i = 0; i < 6; i++) { const a = -1.25 + i * 0.5; k.tube(0.085, 0.085, 0.92, 0.55 + Math.sin(a) * 1.32, 0, 0.42 + Math.cos(a) * 1.32, C.sand, { n: 10, glow: 0.25 }); }
  for (let i = 0; i < 3; i++) k.add(new THREE.CylinderGeometry(1.75 + i * 0.14, 1.75 + i * 0.14, 0.05, 26, 1, false, -Math.PI / 2, Math.PI), C.grey, { at: [0.55, 0.12 - i * 0.04, 0.42] });
  k.add(new THREE.BoxGeometry(0.06, 6.3, 0.5), C.sand, { at: [-2.42, 3.15, 0.12], glow: 0.35 }); // golden edge of the pointed wall
  // White tower behind, with sunshades and a steel frame on top
  k.box(1.5, 6.3, 1.5, 3.05, 0, -1.6, white, { glow: 0.22 }); k.box(0.5, 6.7, 1.56, 2.4, 0, -1.6, white, { glow: 0.3 });
  for (let f = 0; f < 11; f++) {
    for (let j = 0; j < 3; j++) k.box(0.26, 0.24, 0.03, 2.86 + j * 0.36, 0.6 + f * 0.52, -0.84, (f * 3 + j) % 4 ? blue : C.yellow, { glow: (f * 3 + j) % 4 ? 0.3 : 0.9 });
    k.box(1.1, 0.04, 0.24, 3.28, 0.53 + f * 0.52, -0.76, C.white, { glow: 0.12 });
    k.box(0.24, 0.16, 0.03, 2.4, 0.66 + f * 0.52, -0.81, f % 3 ? blue : C.yellow, { glow: f % 3 ? 0.3 : 0.9 });
  }
  for (let i = 0; i < 7; i++) k.box(0.04, 0.04, 1.7, 2.7 + i * 0.2, 6.75, -1.45, C.white, { glow: 0.3 }); for (const z of [-2.2, -0.75]) k.box(1.5, 0.05, 0.05, 3.3, 6.68, z, C.white, { glow: 0.3 });
  for (const x of [2.75, 3.75]) k.box(0.05, 0.45, 0.05, x, 6.3, -0.85, C.white);
  // The hall with the roof that sweeps up like a wing
  k.box(2.5, 1.95, 1.7, 3.5, 0, 0.5, white, { glow: 0.24 });
  for (let i = 0; i < 12; i++) { const t = i / 11, y = 2.02 + t * t * 0.95; k.add(new THREE.BoxGeometry(0.3, 0.07, 2.0), i % 2 ? C.grey : C.white, { at: [2.1 + t * 3.0, y, 0.5], rot: [0, 0, Math.atan(t * 0.72)], glow: 0.2 }); if (i < 10) k.box(0.27, y - 1.9, 1.66, 2.1 + t * 3.0, 1.9, 0.5, white, { glow: 0.24 }); }
  k.box(1.9, 0.26, 0.04, 3.5, 1.55, 1.37, C.g3, { glow: 0.6 });
  for (let i = 0; i < 5; i++) { k.box(0.26, 0.36, 0.03, 2.74 + i * 0.38, 1.04, 1.36, i === 1 || i === 4 ? C.yellow : blue, { glow: i === 1 || i === 4 ? 0.9 : 0.35 }); k.box(0.3, 0.14, 0.03, 2.74 + i * 0.38, 0.62, 1.36, blue, { glow: 0.3 }); }
  k.box(2.6, 0.06, 0.5, 3.5, 0.5, 1.6, C.g3, { glow: 0.3 }); for (let i = 0; i < 4; i++) k.box(0.05, 0.5, 0.05, 2.35 + i * 0.77, 0, 1.8, C.white);
  // Steps between the two buildings, hedges, gate posts
  for (let i = 0; i < 5; i++) k.box(0.6, 0.06, 0.16, 2.45, 0.05 + i * 0.06, 1.7 - i * 0.16, C.grey);
  for (const [x, z, w] of [[-2.6, 2.4, 1.6], [-0.4, 3.0, 1.2], [3.4, 2.5, 2.2]]) { k.box(w, 0.2, 0.26, x, 0.05, z, mix(C.sage, C.ink, 0.25)); for (let i = 0; i < w * 5; i++) k.box(0.07, 0.05, 0.07, x - w / 2 + 0.1 + i * 0.2, 0.24, z + (i % 2 ? 0.05 : -0.05), i % 3 ? C.g2 : C.yellow, { glow: 0.5 }); }
  return k.build();
}

/* ---------- "SPIP" in blocks. Used for the big letters by the gate and for the drone show. ---------- */
const FONT = { S: ["1111", "1000", "1111", "0001", "1111"], P: ["1111", "1001", "1111", "1000", "1000"], I: ["111", "010", "010", "010", "111"] };
export const SPIP_DOTS = (() => {
  const dots = []; let x = 0;
  for (const ch of "SPIP") { FONT[ch].forEach((row, r) => [...row].forEach((on, c) => { if (on === "1") dots.push([x + c, 4 - r]); })); x += FONT[ch][0].length + 1; }
  return dots.map(([a, b]) => [a - (x - 2) / 2, b]);
})();
