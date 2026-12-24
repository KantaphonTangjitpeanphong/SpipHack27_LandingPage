/* Design 2, "Tiny planet": one small world with a district for each subtheme.
   Choosing a subtheme rolls the planet until that district is on top. */
import { createStage, stripedSun, C } from "./city-lab-stage.js";

const ORDER = ["health", "green", "move", "tech"], R = 6;

export function createPlanet(canvas, { calm, onLost, onEgg }) {
  let pick = null, turn = 0, turnTo = 0, egg = 0, eggTo = 0;
  const S = createStage(canvas, {
    calm, onLost, fov: 30, frame,
    layout(cam, aspect) { cam.position.set(0, 13, aspect < 1.25 ? 29 : 23); cam.lookAt(0, 4, 0); },
    tap(p) {
      ray.setFromCamera(p, S.camera);
      if (ray.intersectObject(moon).length) { eggTo = 1; onEgg("moon"); S.wake(); }
    },
  });
  const { THREE, scene } = S, ray = new THREE.Raycaster(), world = new THREE.Group();
  scene.add(world);
  scene.add(new THREE.HemisphereLight(0xffffff, C.g2, 1.9));
  const key = new THREE.DirectionalLight(C.sand, 2); key.position.set(-8, 14, 14); scene.add(key);
  let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, between = (a, b) => a + rnd() * (b - a);
  const lam = (color, glow = 0.18) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow, flatShading: true });
  const flat = (color) => new THREE.MeshBasicMaterial({ color });

  const sun = stripedSun(); sun.scale.setScalar(10); sun.position.set(0, 3.5, -30); sun.rotation.x = -0.35; scene.add(sun);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(R, 5), lam(C.g1, 0.12)); world.add(ball);
  const net = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R * 1.004, 28, 16).rotateX(Math.PI / 2)), new THREE.LineBasicMaterial({ color: C.g2, transparent: true, opacity: 0.45 }));
  world.add(net);

  // a = angle round the rim (0 is the top), b = towards (+) or away from (-) the viewer
  const Y = new THREE.Vector3(0, 1, 0);
  function at(obj, a, b, lift = 0, spin = 0) {
    const n = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b));
    obj.position.copy(n).multiplyScalar(R + lift);
    obj.quaternion.setFromUnitVectors(Y, n).multiply(new THREE.Quaternion().setFromAxisAngle(Y, spin));
    return obj;
  }
  const dummy = new THREE.Object3D();
  function many(geo, mat, list) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([a, b, sx, sy, sz, lift = 0], i) => { at(dummy, a, b, lift); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
    m.frustumCulled = false; world.add(m); return m;
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const Q = Math.PI / 2, scatter = (q, n, wide = 0.6) => Array.from({ length: n }, () => [q * Q + between(-wide, wide), between(-0.5, 1)]);

  // Little towers everywhere, tallest between the districts and in Future Technology
  const towers = [];
  for (let i = 0; i < 330; i++) {
    const a = rnd() * Math.PI * 2, b = between(-0.75, 1.3), q = Math.round(a / Q) % 4, off = Math.abs(a / Q - Math.round(a / Q));
    const h = q === 3 ? between(0.7, 2.1) : off > 0.3 ? between(0.6, 1.7) : q === 0 ? 0 : between(0.25, 0.6);
    if (h) towers.push([a, b, between(0.28, 0.5), h, between(0.28, 0.5)]);
  }
  many(box, lam(C.g2, 0.1), towers.filter((_, i) => i % 3 === 0));
  many(box, lam(C.g1, 0.35), towers.filter((_, i) => i % 3 === 1));
  many(box, lam(C.g3, 0.1), towers.filter((_, i) => i % 3 === 2));
  many(box, flat(C.yellow), towers.flatMap(([a, b, w, h, d]) => [0.3, 0.55, 0.8].map((k) => [a, b, w * 1.03, 0.05, d * 1.03, h * k])));

  // Health & Wellbeing: a park and a beating heart
  const trees = scatter(0, 80).map(([a, b]) => [a, b, 1, 1, 1].map((v, i) => (i > 1 ? between(0.5, 1) : v)));
  many(new THREE.IcosahedronGeometry(0.33, 1).translate(0, 0.62, 0), lam(C.sage, 0.3), trees);
  many(new THREE.CylinderGeometry(0.05, 0.07, 0.45, 5).translate(0, 0.2, 0), flat(C.bronze), trees);
  const hs = new THREE.Shape(); hs.moveTo(0, 0.35); hs.bezierCurveTo(0, 0.75, -0.75, 0.8, -0.75, 0.25); hs.bezierCurveTo(-0.75, -0.2, -0.2, -0.45, 0, -0.8); hs.bezierCurveTo(0.2, -0.45, 0.75, -0.2, 0.75, 0.25); hs.bezierCurveTo(0.75, 0.8, 0, 0.75, 0, 0.35);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: 0.3, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }).translate(0, 0, -0.15), lam(C.g3, 0.5));

  // Sustainability & Environment: turbines and solar fields
  const spinners = [];
  function turbine(a, b, s) {
    const g = new THREE.Group(), hub = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 2.4, 7).translate(0, 1.2, 0), lam(0xffffff, 0.35)));
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.15, 0.04).translate(0, 0.6, 0), lam(0xffffff, 0.35)); m.rotation.z = i * 2.0944; hub.add(m); }
    hub.position.set(0, 2.4, 0.12); g.add(hub); g.scale.setScalar(s * 1.15); at(g, a, b); world.add(g); spinners.push(hub); return g;
  }
  [[-0.42, -0.1, 0.8], [0.4, -0.2, 0.85], [-0.2, 0.32, 0.62], [0.24, 0.25, 0.68]].forEach(([a, b, s]) => turbine(Q + a, b, s));
  const panels = scatter(1, 46, 0.5);
  many(new THREE.BoxGeometry(0.44, 0.04, 0.32).rotateX(0.4).translate(0, 0.24, 0), lam(C.cyan, 0.15), panels.map(([a, b]) => [a, b, 1, 1, 1]));
  const bigTurbine = turbine(Q, 0.05, 1.35);

  // Mobility & Urban Living: a railway round the whole planet, plus streets of tuk-tuks
  const RAIL = 0.95, rail = new THREE.Mesh(new THREE.TorusGeometry((R + RAIL) * Math.cos(0.4), 0.05, 6, 120), flat(C.cyan));
  rail.position.z = (R + RAIL) * Math.sin(0.4); world.add(rail);
  many(new THREE.CylinderGeometry(0.03, 0.04, RAIL, 5).translate(0, RAIL / 2, 0), lam(C.g1, 0.4), Array.from({ length: 36 }, (_, i) => [(i / 36) * Math.PI * 2, 0.4, 1, 1, 1]));
  const cars = Array.from({ length: 10 }, (_, i) => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.36, 0.3).translate(0, 0.24, 0), flat(0xffffff)), new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.13, 0.32).translate(0, 0.29, 0), flat(C.g3))); world.add(g); return g; });
  function tukTuk(s) {
    const g = new THREE.Group(), add = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(c, 0.4)); m.position.set(x, y, z); g.add(m); };
    add(1.3, 0.34, 0.7, 0, 0.35, 0, C.g3); add(0.4, 0.3, 0.5, 0.72, 0.32, 0, C.cyan); add(1.15, 0.09, 0.78, -0.05, 1.08, 0, C.yellow);
    for (const [x, z] of [[0.45, 0.32], [0.45, -0.32], [-0.55, 0.32], [-0.55, -0.32]]) add(0.06, 0.6, 0.06, x, 0.78, z, C.sand);
    for (const [x, z] of [[0.75, 0], [-0.4, 0.34], [-0.4, -0.34]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 12).rotateX(Q), lam(C.night, 0.3)); w.position.set(x, 0.17, z); g.add(w); }
    g.scale.setScalar(s); return g;
  }
  const tuks = Array.from({ length: 7 }, () => { const t = tukTuk(0.52); world.add(t); return t; });
  const bigTuk = tukTuk(1.5);

  // Future Technology: a rocket on its pad and rings of satellites
  const rocket = new THREE.Group();
  rocket.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 1.5, 12).translate(0, 1.1, 0), lam(0xffffff, 0.35)), new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.65, 12).translate(0, 2.17, 0), lam(C.g3, 0.5)), new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 6, 18).rotateX(Q).translate(0, 1.45, 0), flat(C.cyan)));
  for (let i = 0; i < 3; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.6, 0.45).translate(0, 0.55, 0.42), lam(C.g4, 0.4)); fin.rotation.y = i * 2.0944; rocket.add(fin); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1, 10).rotateX(Math.PI).translate(0, -0.2, 0), flat(C.yellow)); rocket.add(flame);
  const sats = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), flat(C.cyan)); world.add(m); return m; });

  const stars = [heart, bigTurbine, bigTuk, rocket];
  world.add(heart, bigTuk, rocket);
  const grow = [0, 0, 0, 0];

  // Easter egg: tap the little moon and a tuk-tuk goes into orbit
  const moon = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), lam(C.sand, 0.3)); scene.add(moon);
  const orbiter = tukTuk(1.1); orbiter.visible = false; scene.add(orbiter);

  function frame(t, dt, still) {
    const k = still ? 1 : 1 - Math.exp(-dt * 3.2);
    turn += (turnTo - turn) * k; egg += (eggTo - egg) * k;
    world.rotation.z = turn - S.drag.x + (pick ? 0 : t * 0.07);
    ORDER.forEach((id, i) => { grow[i] += ((pick === id ? 1 : 0) - grow[i]) * k; });
    const beat = 1 + Math.max(0, Math.sin(t * 4.4)) ** 6 * 0.16;
    at(heart, 0, 0.12, 1.2 + grow[0] * 1.2, still ? 0 : Math.sin(t * 0.8) * 0.4); heart.scale.setScalar((0.7 + grow[0] * 0.75) * beat);
    bigTurbine.scale.setScalar(0.75 + grow[1] * 0.75);
    at(bigTuk, Q * 2 + Math.sin(t * 0.7) * 0.14, 0.16, 0.02 + Math.abs(Math.sin(t * 7)) * 0.05); bigTuk.scale.setScalar(0.6 + grow[2] * 1.1);
    at(rocket, Q * 3, 0.1, grow[3] * (0.9 + Math.sin(t * 1.6) * 0.18), t * 0.4); rocket.scale.setScalar(0.75 + grow[3] * 0.5);
    flame.scale.set(1, grow[3] * (0.9 + Math.sin(t * 31) * 0.2) + 0.001, 1);
    spinners.forEach((h, i) => { h.rotation.z = t * 1.6 + i; });
    cars.forEach((c, i) => { at(c, t * 0.32 + (i < 5 ? 0 : Math.PI) + (i % 5) * 0.133, 0.4, RAIL); });
    tuks.forEach((c, i) => { at(c, Q * 2 + Math.sin(t * 0.25 + i * 2.1) * 0.62, 0.2 + i * 0.085, 0.02); });
    sats.forEach((m, i) => { at(m, Q * 3 + Math.sin(t * 0.5 + i * 0.7) * 0.7, -0.4 + i * 0.12, 2.5 + (i % 3) * 0.45); });
    const o = t * 0.16 + 0.9; moon.position.set(Math.cos(o) * 2.2 + (S.camera.aspect < 1.25 ? -2.6 : 8.5) /* left on phones, clear of the pause button */, 9.4 + Math.sin(o) * 0.6, -1); moon.rotation.y = t * 0.3;
    orbiter.visible = egg > 0.02;
    const q = t * 0.9; orbiter.position.set(Math.cos(q) * 8.6, 3.4 + Math.sin(q) * 7.2, 4); orbiter.rotation.z = q + Q; orbiter.scale.setScalar(1.1 * egg);
    return Math.abs(turnTo - turn) > 0.002 || Math.abs(eggTo - egg) > 0.01 || ORDER.some((id, i) => Math.abs((pick === id ? 1 : 0) - grow[i]) > 0.01);
  }
  S.start();
  return {
    set(ideas, last) {
      const i = ORDER.indexOf(last);
      if (i >= 0) {
        const from = world.rotation.z, full = Math.PI * 2;
        S.drag.x = S.drag.to = 0; turn = from;
        turnTo = i * Q + full * Math.round((from - i * Q) / full); pick = last;
      }
      S.wake();
    },
    pause: S.pause,
  };
}
