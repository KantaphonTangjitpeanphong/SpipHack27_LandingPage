/* =================================================================
   SPIP Hack 2027: the 3D Bangkok behind "Reimagine this city".
   Built from code only (no model files). Colours are the official palette.

   createCity(canvas, { calm, onLost }) returns:
     set(ideas)     a Set with any of: health, green, move, tech
     pause(bool)    stop or restart the movement
   ================================================================= */
import * as THREE from "./vendor/three/three.module.min.js";

// Work directly in screen colours, so the palette matches the CSS exactly
THREE.ColorManagement.enabled = false;

const C = {
  g1: 0x575587, g2: 0xc247a3, g3: 0xea4655, g4: 0xfa5c15,
  night: 0x1e1e2f, ink: 0x1f0b1a, dark: 0x12060f, bronze: 0x825e2c,
  cyan: 0x23ffde, yellow: 0xfff87b, sand: 0xf1c060, sage: 0x8dbeb0,
};
const IDEAS = ["health", "green", "move", "tech"];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2);
const riverX = (z) => 6 * Math.sin(z * 0.1) - 2; // centre line of the river
const RIVER = 3.3;                                // half its width
const GLSL_RIVER = "float riverX(float z){ return 6.0*sin(z*0.1)-2.0; }";
const GLSL_HASH = "float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }";

export function createCity(canvas, { calm, onLost, onEgg = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 220);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xffffff, C.g1, 1.7));
  const key = new THREE.DirectionalLight(C.sand, 1.8);
  key.position.set(-14, 20, 12);
  scene.add(key);

  // Every shader reads the same clock and idea levels (0 = off, 1 = on)
  const U = {
    uTime: { value: 0 }, uRise: { value: 0 }, uSun: { value: 0 },
    uHealth: { value: 0 }, uGreen: { value: 0 }, uMove: { value: 0 }, uTech: { value: 0 },
  };
  const colours = Object.fromEntries(Object.entries(C).map(([k, v]) => [`c_${k}`, { value: new THREE.Color(v) }]));
  const uniforms = { ...U, ...colours };
  const GLSL_U = Object.keys(U).map((k) => `uniform float ${k};`).join("") + Object.keys(colours).map((k) => `uniform vec3 ${k};`).join("");
  const shader = (vertexShader, fragmentShader, extra = {}) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: GLSL_U + vertexShader, fragmentShader: GLSL_U + GLSL_HASH + GLSL_RIVER + fragmentShader, ...extra });

  // Same "random" city for everyone
  let seed = 2027;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + rand() * (b - a);

  /* ---------- Pop: many copies of one shape that grow in one after another ---------- */
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const pops = [];
  function pop(geometry, material, items, level, { grow = "all", spread = 0.6 } = {}) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.frustumCulled = false;
    scene.add(mesh);
    let was = -1;
    const update = () => {
      const t = level();
      if (t === was) return;
      was = t;
      mesh.visible = t > 0;
      items.forEach((it, i) => {
        const k = spring(clamp01((t - it.d * spread) / (1 - spread)));
        const flat = grow === "up" ? 1 : k;
        e.set(it.rx || 0, it.ry || 0, 0);
        m4.compose(p3.set(it.x, it.y, it.z), q.setFromEuler(e), s3.set(Math.max(it.sx * flat, 1e-4), Math.max(it.sy * k, 1e-4), Math.max(it.sz * flat, 1e-4)));
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    pops.push(update);
    return mesh;
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // stands on its base

  /* ---------- Ground: neon street grid, river, riverside parks ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 76).rotateX(-Math.PI / 2), shader(
    "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec2 vP;
    void main(){
      float r=length(vP);
      vec3 col=mix(c_ink,c_night,0.55);
      // streets
      vec2 g=abs(fract(vP/4.0+0.5)-0.5)*4.0;
      vec2 w=fwidth(vP);
      float line=max(1.0-smoothstep(0.03,0.03+w.x*1.6,g.x),1.0-smoothstep(0.03,0.03+w.y*1.6,g.y));
      col+=mix(c_g1,c_g2,uSun)*line*0.55;
      // traffic pulses run along the streets when people can move
      float lx=floor(vP.y/4.0+0.5), lz=floor(vP.x/4.0+0.5);
      float px=smoothstep(0.9,1.0,fract(vP.x*0.06*(mod(lx,2.0)*2.0-1.0)+uTime*0.16+hash(vec2(lx,3.0))));
      float pz=smoothstep(0.9,1.0,fract(vP.y*0.06*(mod(lz,2.0)*2.0-1.0)+uTime*0.13+hash(vec2(lz,9.0))));
      float road=(1.0-smoothstep(0.09,0.2,g.y))*px+(1.0-smoothstep(0.09,0.2,g.x))*pz;
      col+=mix(c_yellow,c_cyan,step(0.5,hash(vec2(lx,lz))))*road*uMove*0.9;
      // riverside parks
      float d=abs(vP.x-riverX(vP.y));
      float bank=smoothstep(5.9,5.3,d)*step(3.3,d);
      col=mix(col,mix(c_sage*0.34,c_sage*0.62,hash(floor(vP*3.0))),bank*uHealth);
      col+=c_yellow*uHealth*0.55*(1.0-smoothstep(0.05,0.12,abs(d-4.35)));
      // river: brown today, clear and bright once it is cleaned up
      if(d<3.3){
        vec2 cell=floor(vec2(vP.x*1.1,vP.y*4.0+uTime*0.5));
        float glint=step(0.82,hash(cell))*(0.4+0.6*sin(uTime*1.4+hash(cell+7.0)*6.28));
        vec3 dirty=c_bronze*0.42+c_bronze*glint*0.35;
        vec3 clean=mix(c_night,c_cyan,0.2)+mix(c_cyan,c_g2,hash(cell+2.0))*glint*0.7;
        col=mix(dirty,clean,uGreen);
        col+=mix(c_bronze,c_cyan,uGreen)*smoothstep(3.16,3.28,d)*0.8;
      }
      float a=(1.0-smoothstep(21.0,31.0,r))*smoothstep(0.0,1.0,uRise*2.0);
      gl_FragColor=vec4(col,a);
    }`, { transparent: true }));
  ground.renderOrder = 0;
  scene.add(ground);

  /* ---------- Buildings ---------- */
  const TOWER = { x: 10, z: -2 }, TEMPLE = { x: -7, z: 10 };
  const blocks = [];
  for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) {
    const cx = i * 4 + 2, cz = j * 4 + 2;
    const r = Math.hypot(cx, cz);
    const river = Math.min(...[-2, 0, 2].map((o) => Math.abs(cx - riverX(cz + o))));
    if (r > 24 || river < 6.6 && river < RIVER + 3.3) continue;
    if (cx === TOWER.x && cz === TOWER.z) continue;
    if (Math.hypot(cx - TEMPLE.x, cz - TEMPLE.z) < 5) continue;
    const downtown = Math.exp(-((cx - 11) ** 2 + (cz + 7) ** 2) / 90);
    const west = Math.exp(-((cx + 14) ** 2 + (cz + 9) ** 2) / 60) * 0.7;
    const tall = 1.1 + 6.6 * Math.max(downtown, west) * between(0.55, 1.1) + between(0, 1.5);
    // Keep the front of the city low, so the river and the temple stay in view
    const h = cz > 6 ? Math.min(tall, between(0.9, 2.2)) : tall;
    if (rand() < 0.42) {
      for (const o of [-0.78, 0.78]) blocks.push({ x: cx + o, z: cz + between(-0.3, 0.3), w: between(1.05, 1.35), dp: between(1.6, 2.7), h: Math.max(0.8, h * between(0.55, 1)) });
    } else {
      const w = between(2, 2.8);
      blocks.push({ x: cx, z: cz, w, dp: between(2, 2.8), h });
      if (h > 4.5) blocks.push({ x: cx, z: cz, w: w * 0.6, dp: w * 0.6, h: h + between(0.7, 1.6), crown: true });
    }
  }
  const buildingGeo = box.clone();
  const sizes = new Float32Array(blocks.length * 3), seeds = new Float32Array(blocks.length);
  blocks.forEach((b, i) => { sizes.set([b.w, b.h, b.dp], i * 3); seeds[i] = rand() * 90; });
  buildingGeo.setAttribute("aSize", new THREE.InstancedBufferAttribute(sizes, 3));
  buildingGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
  const buildingMat = shader(
    `attribute vec3 aSize; attribute float aSeed; varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec3 vW; varying float vSeed;
    void main(){ vL=position*aSize; vS=aSize; vN=normal; vSeed=aSeed; vec4 w=instanceMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*w; }`,
    `varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec3 vW; varying float vSeed;
    void main(){
      float up=vL.y/vS.y;
      vec3 neon=mix(mix(c_g1,c_g2,smoothstep(-22.0,-4.0,vW.x)),mix(c_g3,c_g4,smoothstep(6.0,22.0,vW.x)),smoothstep(-6.0,8.0,vW.x));
      vec3 col;
      if(vN.y>0.5){
        col=mix(c_night,c_g1,0.42);
        vec2 b=vS.xz*0.5-abs(vL.xz);
        col=mix(col,neon,(1.0-smoothstep(0.03,0.09,min(b.x,b.y)))*(0.35+0.65*uTech));
      } else {
        bool side=abs(vN.x)>0.5;
        float u=side?vL.z:vL.x, hw=side?vS.z*0.5:vS.x*0.5;
        col=mix(c_ink,mix(c_night,c_g1,0.5),0.25+up*0.6);
        if(side) col*=0.74;
        // the sunset warms the walls as the sun comes up
        col+=mix(c_g2,c_g4,up)*uSun*(side?0.24:0.12)*(0.3+up);
        vec2 q=vec2(u+hw,vL.y)/vec2(0.34,0.42);
        vec2 id=floor(q), f=fract(q);
        float inside=step(0.12,hw-abs(u))*step(0.15,vL.y)*step(0.12,vS.y-vL.y);
        float pane=step(0.25,f.x)*step(f.x,0.78)*step(0.3,f.y)*step(f.y,0.78)*inside;
        float n=hash(id+floor(vSeed)+(side?17.0:0.0));
        float lit=step(1.0-mix(0.15,0.55,uTech),n);
        vec3 today=mix(c_bronze,c_sand,0.35);
        float pick=hash(id*1.7+vSeed);
        vec3 smart=pick<0.42?c_cyan:(pick<0.8?c_yellow:c_g2);
        float wave=0.72+0.28*sin(uTime*1.3+vL.y*1.2+vSeed);
        col=mix(col,mix(today*0.8,smart*wave,uTech),pane*lit);
        float edge=1.0-smoothstep(0.02,0.075,min(hw-abs(u),vS.y-vL.y));
        col=mix(col,neon,edge*(0.3+0.7*uTech));
      }
      // smog sits low over the city until it is cleaned up
      float smog=(1.0-uGreen)*smoothstep(7.0,0.0,vW.y);
      col=mix(col,c_bronze*0.5,smog*0.42);
      col=mix(col,c_ink,smoothstep(19.0,27.0,length(vW.xz))*0.7);
      gl_FragColor=vec4(col,1.0);
    }`);
  const order = (x, z) => clamp01(Math.hypot(x, z) / 26);
  pop(buildingGeo, buildingMat, blocks.map((b) => ({ x: b.x, y: 0, z: b.z, sx: b.w, sy: b.h, sz: b.dp, d: order(b.x, b.z) })), () => U.uRise.value, { grow: "up", spread: 0.55 });

  /* ---------- Landmarks: Wat Arun, the pixel tower, Rama VIII Bridge ---------- */
  const landmarks = new THREE.Group();
  scene.add(landmarks);
  const wallMat = shader(
    "varying vec3 vW; varying vec3 vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec3 vW; varying vec3 vN; void main(){
      float light=0.5+0.5*dot(normalize(vN),normalize(vec3(-0.5,0.55,0.65)));
      float high=clamp(vW.y/12.0,0.0,1.0);
      vec3 col=mix(c_ink,mix(c_g1,c_g2,high*0.6),light*light*0.62);
      col+=mix(c_g3,c_sand,high)*uSun*light*0.2;
      gl_FragColor=vec4(col,1.0); }`);
  const lineSets = new Map(), solids = [], normals = [];
  function solid(geometry, matrix, colour, angle = 30) {
    const flat = geometry.toNonIndexed().applyMatrix4(matrix);
    flat.computeVertexNormals();
    solids.push(...flat.attributes.position.array);
    normals.push(...flat.attributes.normal.array);
    const lines = new THREE.EdgesGeometry(geometry, angle).applyMatrix4(matrix);
    if (!lineSets.has(colour)) lineSets.set(colour, []);
    lineSets.get(colour).push(...lines.attributes.position.array);
  }
  const at = (x, y, z, s = 1) => new THREE.Matrix4().makeScale(s, s, s).setPosition(x, y, z);

  function prang(x, z, s) {
    let y = 0;
    const tier = (r0, r1, h) => { solid(new THREE.CylinderGeometry(r1 * s, r0 * s, h * s, 8), at(x, y + h * s / 2, z), C.cyan, 50); y += h * s; };
    [[2.3, 2.2, 0.35], [1.95, 1.8, 0.4], [1.55, 1.4, 0.45], [1.2, 1.05, 0.5]].forEach((t) => tier(...t));
    for (let i = 0; i < 9; i++) {
      const r = (k) => 0.92 * (1 - k / 10) ** 1.25 + 0.05;
      tier(r(i), r(i + 0.8), 0.5);
    }
    tier(0.07, 0.02, 0.9);
  }
  prang(TEMPLE.x, TEMPLE.z, 1);
  for (const [dx, dz] of [[-2.7, -2.1], [2.7, -2.1], [-2.7, 2.1], [2.7, 2.1]]) prang(TEMPLE.x + dx, TEMPLE.z + dz, 0.42);

  const TOWER_H = 12.6;
  for (let i = 0; i < 21; i++) {
    // A ribbon of missing cubes winds up the tower
    const bite = i > 3 && i < 19 ? 0.35 + 0.45 * Math.abs(Math.sin(i * 1.9)) : 0;
    const turn = i * 0.33;
    solid(new THREE.BoxGeometry(2.5 - bite, 0.6, 2.5 - bite * 0.6), at(TOWER.x + Math.cos(turn) * bite / 2, 0.3 + i * 0.6, TOWER.z + Math.sin(turn) * bite * 0.3), i % 2 ? C.g2 : C.g4);
  }

  const bz = -8, bx = riverX(bz), foot = bx - 5;
  solid(new THREE.BoxGeometry(17, 0.18, 0.9), at(bx - 0.5, 1.1, bz), C.sand);
  for (const s of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.09, 0.16, 7.6, 5);
    solid(leg, new THREE.Matrix4().makeRotationX(-s * 0.13).setPosition(foot, 3.7, bz + s * 0.5), C.sand, 80);
  }
  const cables = lineSets.get(C.sand);
  for (let i = 0; i < 10; i++) {
    const top = 7.3 - i * 0.18;
    for (const s of [-1, 1]) cables.push(foot, top, bz, foot + 1.6 + i * 1.02, 1.2, bz + s * 0.42);
    if (i < 5) cables.push(foot, top, bz, foot - 0.8 - i * 0.55, 1.2, bz);
  }
  // All landmark walls become one mesh, so they cost a single draw call
  const walls = new THREE.BufferGeometry();
  walls.setAttribute("position", new THREE.Float32BufferAttribute(solids, 3));
  walls.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  landmarks.add(new THREE.Mesh(walls, wallMat));
  const lineMats = [];
  lineSets.forEach((pos, colour) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: colour, transparent: true });
    lineMats.push(mat);
    landmarks.add(new THREE.LineSegments(g, mat));
  });

  /* ---------- HEALTH: trees by the river and streets, roof gardens, joggers ---------- */
  const clear = (x, z) => Math.hypot(x - TEMPLE.x, z - TEMPLE.z) > 4 && Math.abs(z - 4) > 0.8 && Math.abs(z - bz) > 0.9;
  const trees = [];
  const plant = (x, y, z, s) => trees.push({ x, y, z, s, d: order(x, z), ry: rand() * 6 });
  for (let z = -23; z < 23; z += 0.62) for (const side of [-1, 1]) {
    const zz = z + between(-0.3, 0.3), x = riverX(zz) + side * between(4.75, 5.5);
    if (clear(x, zz) && Math.hypot(x, zz) < 24) plant(x, 0, zz, between(0.65, 1.15));
  }
  for (let i = 0; i < 260; i++) {
    const across = rand() < 0.5, street = Math.round(between(-5, 5)) * 4 + (rand() < 0.5 ? -0.55 : 0.55), along = between(-22, 22);
    const x = across ? along : street, z = across ? street : along;
    if (Math.hypot(x, z) < 23 && Math.abs(x - riverX(z)) > 5.8 && clear(x, z) && !blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.2 && Math.abs(z - b.z) < b.dp / 2 + 0.2)) plant(x, 0, z, between(0.45, 0.7));
  }
  const roofs = blocks.filter((b, i) => !b.crown && !(blocks[i + 1] && blocks[i + 1].crown));
  roofs.forEach((b, i) => { if (i % 3 === 0) for (let k = 0; k < 4; k++) plant(b.x + between(-0.38, 0.38) * b.w, b.h, b.z + between(-0.38, 0.38) * b.dp, between(0.35, 0.55)); });
  const health = () => U.uHealth.value;
  pop(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 1.05, 0), new THREE.MeshLambertMaterial({ color: C.sage, emissive: C.cyan, emissiveIntensity: 0.2, flatShading: true }),
    trees.map((t) => ({ ...t, sx: t.s, sy: t.s * 1.15, sz: t.s })), health);
  pop(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 5).translate(0, 0.35, 0), new THREE.MeshBasicMaterial({ color: C.bronze }),
    trees.map((t) => ({ ...t, sx: t.s, sy: t.s, sz: t.s })), health);

  /* ---------- Things that keep moving: one small instanced mesh each ---------- */
  const movers = [];
  function mover(geometry, material, n, level, place) {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.frustumCulled = false;
    scene.add(mesh);
    movers.push((t) => {
      const k = level();
      mesh.visible = k > 0.01;
      if (!mesh.visible) return;
      for (let i = 0; i < n; i++) {
        e.set(0, 0, 0); s3.setScalar(1);
        place(i, t, p3, e, s3);
        s3.multiplyScalar(smooth(k));
        mesh.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e), s3));
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  const loopZ = (v) => ((((v + 22) % 44) + 44) % 44) - 22;
  mover(new THREE.CapsuleGeometry(0.09, 0.2, 2, 6).translate(0, 0.24, 0), new THREE.MeshBasicMaterial({ color: C.yellow }), 22, health, (i, t, p) => {
    const side = i % 2 ? 1 : -1, z = loopZ(i * 4.1 + side * t * (0.7 + (i % 5) * 0.12));
    p.set(riverX(z) + side * 4.35, Math.abs(Math.sin(t * 6 + i)) * 0.07, z);
  });

  /* ---------- SUSTAINABILITY: solar roofs, wind turbines, no more smog ---------- */
  const green = () => U.uGreen.value;
  const panels = [];
  roofs.forEach((b, i) => {
    if (i % 3 === 0) return;
    const nx = Math.max(1, Math.floor((b.w - 0.3) / 0.75)), nz = Math.max(1, Math.floor((b.dp - 0.3) / 0.7));
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++)
      panels.push({ x: b.x + (a - (nx - 1) / 2) * 0.75, y: b.h + 0.16, z: b.z + (c - (nz - 1) / 2) * 0.7, sx: 0.64, sy: 0.05, sz: 0.52, rx: 0.42, d: order(b.x, b.z) });
  });
  pop(box, shader(
    "varying vec3 vL; varying float vX; void main(){ vL=position; vec4 w=instanceMatrix*vec4(position,1.0); vX=w.x+w.z; gl_Position=projectionMatrix*modelViewMatrix*w; }",
    `varying vec3 vL; varying float vX;
    void main(){ vec2 b=0.5-abs(vL.xz); vec2 g=abs(fract(vL.xz*vec2(3.0,2.0))-0.5);
      float line=max(1.0-smoothstep(0.03,0.09,min(b.x,b.y)),step(0.44,max(g.x,g.y))*0.4);
      float glint=smoothstep(0.93,1.0,sin(vX*0.35-uTime*0.9));
      gl_FragColor=vec4(mix(mix(c_g1,c_night,0.25),c_cyan,line)+c_yellow*glint*0.5,1.0); }`), panels, green);

  const spots = [[-22, -9], [-19, -16], [-12, -21], [8, -23], [17, -19], [23, -11]];
  const pale = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: C.g1, emissiveIntensity: 0.5 });
  pop(new THREE.CylinderGeometry(0.07, 0.15, 1, 8).translate(0, 0.5, 0), pale, spots.map(([x, z], i) => ({ x, y: 0, z, sx: 1, sy: 7.2, sz: 1, d: i / 6 })), green, { grow: "up", spread: 0.4 });
  const blade = new THREE.BoxGeometry(0.2, 2.5, 0.05).translate(0, 1.32, 0);
  mover(blade, pale, spots.length * 3, () => clamp01(U.uGreen.value * 2 - 1), (i, t, p, r) => {
    const [x, z] = spots[Math.floor(i / 3)];
    p.set(x, 7.2, z + 0.22);
    r.set(0, 0, (i % 3) * 2.0944 + t * 1.5 + Math.floor(i / 3));
  });

  const puff = document.createElement("canvas");
  puff.width = puff.height = 64;
  const ctx = puff.getContext("2d"), soft = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, "rgba(255,255,255,1)"); soft.addColorStop(0.5, "rgba(255,255,255,.42)"); soft.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = soft; ctx.fillRect(0, 0, 64, 64);
  const puffMap = new THREE.CanvasTexture(puff);
  const smog = Array.from({ length: 9 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, color: C.bronze, transparent: true, depthWrite: false }));
    s.position.set(between(-18, 18), between(2.5, 6.5), between(-14, 9));
    s.scale.set(between(15, 24), between(4.5, 7.5), 1);
    s.userData = { x: s.position.x, i };
    scene.add(s);
    return s;
  });

  /* ---------- MOBILITY: elevated train, river boats, traffic (traffic is in the ground shader) ---------- */
  const move = () => U.uMove.value;
  const railMat = new THREE.MeshLambertMaterial({ color: C.g1 });
  const posts = [], deck = [];
  for (let x = -24; x <= 24; x += 3) posts.push({ x, y: 0, z: 4, sx: 0.22, sy: 2.3, sz: 0.3, d: (x + 24) / 48 });
  for (let x = -25; x < 25; x += 2) deck.push({ x: x + 1, y: 2.3, z: 4, sx: 2, sy: 0.2, sz: 0.9, d: (x + 25) / 50 });
  pop(box, railMat, posts, move, { grow: "up" });
  pop(box, railMat, deck, move, { grow: "all" });
  pop(box, new THREE.MeshBasicMaterial({ color: C.cyan }), deck.flatMap((d) => [-0.44, 0.44].map((o) => ({ ...d, z: 4 + o, y: 2.48, sy: 0.05, sz: 0.05 }))), move);
  const carMat = shader(
    "varying vec3 vL; varying vec3 vN; void main(){ vL=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }",
    `varying vec3 vL; varying vec3 vN; void main(){ vec3 col=vec3(0.96);
      if(abs(vN.z)>0.5){ float w=step(0.42,vL.y)*step(vL.y,0.78)*step(0.2,fract(vL.x*6.0)); col=mix(mix(vec3(0.95),c_g3,step(vL.y,0.26)),c_yellow,w); }
      else if(vN.y<0.5) col=c_g3;
      gl_FragColor=vec4(col,1.0); }`);
  mover(box, carMat, 8, () => clamp01(U.uMove.value * 2 - 1), (i, t, p, r, s) => {
    const train = i < 4 ? 0 : 1, dir = train ? -1 : 1;
    const run = (((t * 4.2 + train * 31) % 62) + 62) % 62 - 31;
    const x = dir * (run - (i % 4) * 2.15);
    p.set(x, 2.52, 4 + (train ? -0.21 : 0.21));
    const fade = smooth(clamp01((25 - Math.abs(x)) / 2));
    s.set(2.05 * fade + 1e-4, 0.72 * fade + 1e-4, 0.36);
  });
  const hull = new THREE.CapsuleGeometry(0.34, 1.5, 3, 8).rotateX(Math.PI / 2).scale(1, 0.55, 1);
  const boat = (i, t, p, r) => {
    const dir = i % 2 ? 1 : -1, z = loopZ(i * 7.4 + dir * t * (1.3 + (i % 3) * 0.25));
    p.set(riverX(z) + dir * 1.35, 0.2, z);
    r.set(0, Math.atan(0.6 * Math.cos(z * 0.1)), 0);
  };
  mover(hull, new THREE.MeshLambertMaterial({ color: C.g4, emissive: C.g3, emissiveIntensity: 0.35 }), 6, move, boat);
  mover(new THREE.BoxGeometry(0.44, 0.3, 1.1).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ color: C.yellow }), 6, move, boat);

  /* ---------- FUTURE TECH: data links, drones, beacon (windows are in the building shader) ---------- */
  const tech = () => U.uTech.value;
  const tops = blocks.filter((b) => b.crown).sort((a, b) => b.h - a.h).slice(0, 9).map((b) => new THREE.Vector3(b.x, b.h, b.z));
  const beacon = new THREE.Vector3(TOWER.x, TOWER_H, TOWER.z);
  const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const linkMat = shader(
    "varying float vU; varying float vS; void main(){ vU=uv.x; vS=position.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying float vU; void main(){ float dash=smoothstep(0.72,1.0,fract(vU*3.0-uTime*0.45)); float drawn=step(vU,uTech*1.05);
      gl_FragColor=vec4(mix(c_g2,c_cyan,dash),(0.28+0.72*dash)*drawn*uTech); }`, glow);
  const links = tops.map((top) => {
    const mid = beacon.clone().add(top).multiplyScalar(0.5);
    mid.y = Math.max(beacon.y, top.y) + beacon.distanceTo(top) * 0.22;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(beacon, mid, top), 36, 0.055, 5), linkMat);
    scene.add(mesh);
    return mesh;
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.25, 9, 20, 1, true).translate(0, 4.5, 0), shader(
    "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    "varying vec2 vU; void main(){ float s=0.55+0.45*sin(vU.y*46.0-uTime*4.0); gl_FragColor=vec4(c_cyan,(1.0-vU.y)*(1.0-vU.y)*0.6*s*uTech); }", { ...glow, side: THREE.DoubleSide }));
  beam.position.copy(beacon);
  scene.add(beam);
  const orbit = (i, t, p, r) => {
    const a = i * 2.39996 + t * (i % 2 ? 0.2 : -0.16), rad = 5 + (i * 3.7) % 13;
    p.set(Math.cos(a) * rad + 2, 8.6 + (i % 5) * 0.85 + Math.sin(t * 1.4 + i) * 0.25, Math.sin(a) * rad * 0.8 - 2);
    r.set(0, a, 0);
  };
  mover(new THREE.OctahedronGeometry(0.2).scale(1.5, 0.6, 1.5), new THREE.MeshBasicMaterial({ color: C.cyan }), 16, tech, orbit);
  mover(new THREE.TorusGeometry(0.42, 0.035, 5, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.yellow }), 16, tech, orbit);

  /* ---------- The striped sun: it climbs a little with every idea ---------- */
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader(
    "varying vec2 vU; void main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec2 vU; void main(){ float r=length(vU); float fw=fwidth(r); float a=1.0-smoothstep(1.0-fw*1.5,1.0,r);
      float y=vU.y*0.5+0.5;
      vec3 col=y>0.6?mix(c_sand,c_yellow,(y-0.6)/0.4):(y>0.3?mix(c_g4,c_sand,(y-0.3)/0.3):mix(c_g2,c_g4,y/0.3));
      float k=(0.7-y)*11.0; if(k>0.0&&fract(k)<0.16+k*0.055) a=0.0; // poster stripes
      gl_FragColor=vec4(col,a*smoothstep(0.0,0.6,uRise)); }`, { transparent: true, depthWrite: false }));
  sun.renderOrder = -1;
  camera.add(sun);

  /* ---------- Easter eggs: sunglasses for the sun, lanterns from Wat Arun ---------- */
  const shades = new THREE.Group();
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), new THREE.MeshBasicMaterial({ color: C.ink, depthTest: false, transparent: true }));
    lens.scale.y = 0.72; lens.position.x = s * 0.33;
    const shine = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.22), new THREE.MeshBasicMaterial({ color: C.cyan, depthTest: false, transparent: true }));
    shine.rotation.z = -0.6; shine.position.x = s * 0.33 - 0.06;
    shades.add(lens, shine);
  }
  const bridge = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.07), new THREE.MeshBasicMaterial({ color: C.ink, depthTest: false, transparent: true }));
  bridge.position.y = 0.11; shades.add(bridge);
  shades.position.set(0, 0.42, 0.01);
  shades.children.forEach((c) => { c.renderOrder = -0.5; });
  shades.visible = false; sun.add(shades);
  const egg = { lanterns: { value: 0 }, want: 0 };
  mover(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 8), new THREE.MeshBasicMaterial({ color: C.sand }), 46, () => egg.lanterns.value, (i, t, p, r, s) => {
    const rise = ((t * (0.5 + (i % 5) * 0.09) + i * 2.31) % 15);
    p.set(TEMPLE.x + Math.sin(i * 2.4) * (1.5 + rise * 0.7) + Math.sin(t * 0.5 + i) * 0.4, 2 + rise, TEMPLE.z + Math.cos(i * 2.4) * (1.5 + rise * 0.5));
    s.setScalar(Math.min(1, (15 - rise) / 3));
  });
  const spot = new THREE.Vector3();
  function tap(ev) {
    const box = canvas.getBoundingClientRect(), x = ev.clientX - box.left, y = ev.clientY - box.top;
    const near = (px) => { spot.project(camera); return Math.hypot((spot.x + 1) / 2 * box.width - x, (1 - spot.y) / 2 * box.height - y) < px; };
    spot.set(TEMPLE.x, 3.2, TEMPLE.z);
    if (near(box.height * 0.13)) { egg.want = egg.want ? 0 : 1; if (egg.want) onEgg("lanterns"); wake(); return; }
    sun.getWorldPosition(spot);
    if (near(box.height * 0.2)) { shades.visible = !shades.visible; if (shades.visible) onEgg("sun"); wake(); }
  }

  /* ---------- Camera, input, size ---------- */
  let drag = 0, dragTo = 0, held = null, dist = 50;
  canvas.addEventListener("pointerdown", (ev) => { held = { x: ev.clientX, from: dragTo }; canvas.setPointerCapture(ev.pointerId); });
  canvas.addEventListener("pointermove", (ev) => { if (held) { dragTo = held.from - (ev.clientX - held.x) * 0.006; wake(); } });
  canvas.addEventListener("pointerup", (ev) => { if (held && Math.abs(ev.clientX - held.x) < 8) tap(ev); });
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { held = null; });

  let ratio = Math.min(window.devicePixelRatio || 1, 1.75), narrow = false;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = camera.aspect < 1.25;
    // Narrow screens stand further back, so the temple, river and tower all fit
    dist = narrow ? 64 : 50;
    camera.updateProjectionMatrix();
    wake();
  }

  /* ---------- Frame loop: only runs while visible and moving ---------- */
  const want = { health: 0, green: 0, move: 0, tech: 0 };
  const level = { health: U.uHealth, green: U.uGreen, move: U.uMove, tech: U.uTech };
  let clock = 0, last = 0, frame = 0, seen = false, paused = false, dead = false, slow = 0, counted = 0;
  const still = () => calm.matches;
  const step = (u, to, amount) => { u.value = to > u.value ? Math.min(to, u.value + amount) : Math.max(to, u.value - amount); return u.value !== to; };

  function draw(now) {
    frame = 0;
    if (dead || !seen || document.hidden) { last = 0; return; }
    const raw = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(raw, 0.06);
    last = now;
    const jump = still() ? 1 : 0;
    if (!paused && !jump) clock += dt;
    U.uTime.value = clock;

    let busy = step(U.uRise, 1, jump || dt / 1.9);
    for (const id of IDEAS) busy = step(level[id], want[id], jump || dt / 1.7) || busy;
    busy = step(U.uSun, IDEAS.reduce((n, id) => n + want[id], 0) / 4, jump || dt / 2.4) || busy;
    busy = step(egg.lanterns, egg.want, jump || dt / 1.5) || busy;
    if (Math.abs(dragTo - drag) > 0.0005) { drag += (dragTo - drag) * (jump || 1 - Math.exp(-dt * 9)); busy = true; }

    pops.forEach((f) => f());
    movers.forEach((f) => f(clock));
    landmarks.scale.y = Math.max(0.001, spring(clamp01(U.uRise.value * 1.6 - 0.6)));
    lineMats.forEach((mat) => { mat.opacity = 0.62 + 0.38 * U.uSun.value; });
    links.forEach((l) => { l.visible = U.uTech.value > 0; });
    beam.visible = U.uTech.value > 0;
    smog.forEach((s) => {
      s.material.opacity = 0.34 * (1 - U.uGreen.value) * U.uRise.value;
      s.visible = s.material.opacity > 0.004;
      s.position.x = s.userData.x + Math.sin(clock * 0.12 + s.userData.i * 1.7) * 2.4;
    });

    const turn = 0.16 + drag + Math.sin(clock * 0.11) * 0.22, tilt = 0.3;
    camera.position.set(Math.sin(turn) * Math.cos(tilt) * dist, 4.6 + Math.sin(tilt) * dist, Math.cos(turn) * Math.cos(tilt) * dist);
    camera.lookAt(0, 4.6, 0);
    const size = narrow ? 13 : 17;
    sun.scale.setScalar(size);
    sun.position.set(0, (narrow ? -7 : -8) + smooth(U.uSun.value) * (narrow ? 20 : 21), -130);

    renderer.render(scene, camera);

    // Under about 25 frames a second: lower the resolution instead of stuttering
    if (raw < 0.25 && ++counted > 20) {
      slow += raw > 0.04 ? 1 : -0.5;
      if (slow < 0) slow = 0;
      if (slow > 40 && ratio > 1) { ratio = Math.max(1, ratio - 0.4); slow = 0; counted = 0; resize(); }
    }
    if (busy || (!paused && !jump)) wake(); else last = 0;
  }
  function wake() { if (!frame && !dead) frame = requestAnimationFrame(draw); }

  // Phones can take the graphics away while the tab is in the background, then give it back.
  // Give up only if it has not come back a few seconds after the visitor returns.
  let giveUp = 0;
  const lost = () => { clearTimeout(giveUp); if (dead && !document.hidden) giveUp = setTimeout(onLost, 4000); };
  canvas.addEventListener("webglcontextlost", () => { dead = true; lost(); });
  canvas.addEventListener("webglcontextrestored", () => { dead = false; clearTimeout(giveUp); resize(); });
  document.addEventListener("visibilitychange", lost);
  document.addEventListener("visibilitychange", wake);
  calm.addEventListener("change", wake);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([en]) => { seen = en.isIntersecting; wake(); }).observe(canvas);
  resize();

  return {
    set(ideas) { IDEAS.forEach((id) => { want[id] = ideas.has(id) ? 1 : 0; }); wake(); },
    pause(on) { paused = on; wake(); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio }),
  };
}
