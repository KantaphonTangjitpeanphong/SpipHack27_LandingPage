/* =================================================================
   SPIP Hack 2027: Living city, quieter versions (local experiment).
   One simple Bangkok: a river, Wat Arun, the pixel tower, Rama VIII Bridge
   and a low skyline. The same city is drawn in three ways:
     dusk   silhouettes and soft haze at sunset
     model  a pale architect's model on a round base
     line   a front-on line drawing
   Only one subtheme shows at a time, and the camera moves to what changed.
   ================================================================= */
import { createStage, stripedSun, C } from "./city-lab-stage.js";

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const pop3 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 3);
const riverX = (z) => 2.6 * Math.sin(z * 0.085 + 0.4);
const RIVER = 3.1, RAIL = -2.3, BRIDGE = -11.5, R = 23;
const TEMPLE = { x: -8.6, z: 4.4 }, TOWER = { x: 9.4, z: -5 };
const IDEAS = ["health", "green", "move", "tech"];

/* Camera for each look, then how it moves for each subtheme:
   [turn, tilt, distance, target x, y, z]. The second list is for phones. */
const LOOKS = {
  dusk: {
    fov: 28, sun: { x: -15, y: 6, s: 15 }, phoneSun: { x: -9, y: 12, s: 11 },
    today: [0, 0.13, 45, 0, 4.4, 0], health: [-0.12, 0.3, 30, -0.5, 1.6, 5], green: [0.1, 0.26, 41, 1, 3.8, -4],
    move: [-0.1, 0.19, 34, 1, 3.9, -1], tech: [-0.16, 0.14, 35, 7, 5.6, -5],
    phone: { today: [0, 0.15, 58, 0, 5, 0], health: [-0.1, 0.32, 40, -0.5, 2, 5], green: [0.1, 0.28, 52, 1.5, 4.5, -4], move: [-0.1, 0.22, 42, 1, 3, -1], tech: [-0.16, 0.16, 46, 7, 6, -5] },
  },
  model: {
    fov: 24, sun: { x: 0, y: 17, s: 15 }, phoneSun: { x: 0, y: 20, s: 11 },
    today: [0.3, 0.5, 80, 0, -0.4, 0], health: [0.12, 0.62, 46, -0.5, 0.6, 5], green: [0.42, 0.56, 62, 0, 2, -2],
    move: [0.16, 0.42, 48, 0.5, 1.6, -1], tech: [0.02, 0.4, 52, 6, 4, -5],
    phone: { today: [0.3, 0.56, 118, 0, 2, 0], health: [0.12, 0.66, 68, -0.5, 1, 5], green: [0.42, 0.6, 96, 0, 2.5, -2], move: [0.16, 0.46, 72, 0.5, 2, -1], tech: [0.02, 0.44, 78, 6, 4.5, -5] },
  },
  line: {
    fov: 14, sun: { x: 7, y: 7, s: 8 }, phoneSun: { x: 4, y: 8, s: 6 },
    today: [0, 0.05, 88, 0, 5, 0], health: [0, 0.16, 62, -1, 3, 4], green: [0, 0.12, 80, 0, 4.6, -3],
    move: [0, 0.08, 62, 1, 3.6, -1], tech: [0, 0.05, 68, 6.5, 5.8, -5],
    phone: { today: [0, 0.07, 122, 0, 6, 0], health: [0, 0.18, 84, -1, 3.4, 4], green: [0, 0.14, 108, 0.5, 5.4, -3], move: [0, 0.1, 84, 1, 4, -1], tech: [0, 0.07, 94, 6.5, 6.4, -5] },
  },
};

export function createQuietCity(canvas, { calm, onLost, onEgg, look = "dusk", mix = false }) {
  const L = LOOKS[look], N = { dusk: 0, model: 1, line: 2 }[look];
  let phone = false, fresh = 3;
  const stage = createStage(canvas, {
    calm, onLost, fov: L.fov, frame, tap,
    layout: (cam, aspect) => { phone = aspect < 1.25; fresh = 3; },
  });
  const { THREE, scene, camera, renderer, drag } = stage;
  scene.add(camera);
  canvas.addEventListener("webglcontextrestored", () => { fresh = 3; });

  const sunLight = new THREE.DirectionalLight(N === 1 ? 0xffe9c9 : C.sand, N === 1 ? 2.3 : 1.5);
  sunLight.position.set(-20, 26, 12);
  scene.add(sunLight, new THREE.HemisphereLight(0xffffff, N === 1 ? 0x8a7aa8 : C.g1, N === 1 ? 1.35 : 1.6));
  if (N === 1) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.radius = 4; sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.05;
    Object.assign(sunLight.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
  }

  const U = { uTime: { value: 0 }, uHealth: { value: 0 }, uGreen: { value: 0 }, uMove: { value: 0 }, uTech: { value: 0 }, uDim: { value: 0 } };
  const cols = Object.fromEntries(Object.entries(C).map(([k, v]) => [`c_${k}`, { value: new THREE.Color(v) }]));
  const head = `#define LOOK ${N}\n` + Object.keys(U).map((k) => `uniform float ${k};`).join("") + Object.keys(cols).map((k) => `uniform vec3 ${k};`).join("")
    + "float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float riverX(float z){ return 2.6*sin(z*0.085+0.4); }";
  const shader = (v, f, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...cols }, vertexShader: head + v, fragmentShader: head + f, ...extra });
  const lit = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
  const flat = (color) => new THREE.MeshBasicMaterial({ color });

  let seed = 2027;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + rand() * (b - a);

  /* ---------- Instances that grow in, and instances that move ---------- */
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const pops = [], movers = [];
  function pop(geo, mat, items, level, up = false) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = N === 1;
    scene.add(mesh);
    let was = -1;
    pops.push(() => {
      const t = level();
      if (t === was) return;
      was = t; mesh.visible = t > 0; fresh = Math.max(fresh, 1);
      items.forEach((it, i) => {
        const k = Math.max(1e-4, pop3(clamp01((t - it.d * 0.6) / 0.4))), w = up ? 1 : k;
        mesh.setMatrixAt(i, m4.compose(p3.set(it.x, it.y, it.z), q.setFromEuler(e.set(it.rx || 0, it.ry || 0, 0)), s3.set(it.sx * w, it.sy * k, it.sz * w)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    return mesh;
  }
  function mover(geo, mat, n, level, place) {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false; scene.add(mesh);
    movers.push((t) => {
      const k = level();
      mesh.visible = k > 0.01;
      if (!mesh.visible) return;
      for (let i = 0; i < n; i++) {
        e.set(0, 0, 0); s3.setScalar(1);
        place(i, t, p3, e, s3);
        mesh.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e), s3.multiplyScalar(Math.max(1e-4, smooth(k)))));
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const one = () => 1, health = () => U.uHealth.value, green = () => U.uGreen.value, move = () => U.uMove.value, tech = () => U.uTech.value;

  /* ---------- Ground, river and banks ---------- */
  if (N === 1) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 0.5, 1.3, 128).translate(0, -0.66, 0), lit(0xd9cfe2));
    base.receiveShadow = true; scene.add(base);
  } else if (N === 0) {
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(110, 80).rotateX(-Math.PI / 2).translate(0, -0.02, -6), shader(
      "varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      `varying vec2 v; void main(){ float far=smoothstep(14.0,-26.0,v.y); vec3 col=mix(c_ink*1.05,mix(c_g1,c_g2,0.4)*0.55,far*0.8);
        gl_FragColor=vec4(col,(1.0-smoothstep(16.0,40.0,length(v*vec2(0.8,1.2))))); }`, { transparent: true, depthWrite: false })));
    scene.children.at(-1).renderOrder = -0.4;
  }
  // A strip that follows the river, from offset a to offset b
  function ribbon(a, b, y) {
    const pos = [], idx = [], n = 90, z0 = N === 1 ? 23 : 26;
    for (let i = 0; i <= n; i++) { const z = z0 - (i / n) * (z0 * 2 + (N === 1 ? 0 : 14)); pos.push(riverX(z) + a, y, z, riverX(z) + b, y, z); }
    for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }
  const strip = (f) => shader("varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec3 v; void main(){ float r=length(v.xz); ${N === 1 ? `if(r>${R - 0.05}) discard;` : ""} float d=v.x-riverX(v.z); vec3 col; float a=1.0; ${f}
 gl_FragColor=vec4(col,a); }`,
    { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(ribbon(-RIVER, RIVER, 0.02), strip(`
    vec2 cell=floor(vec2(v.x*0.8,v.z*1.6+uTime*0.22)); float h=hash(cell); float glint=step(0.8,h)*(0.55+0.45*sin(uTime*0.8+h*40.0));
    #if LOOK==0
      float far=smoothstep(16.0,-20.0,v.z); vec3 sky=mix(c_g2*0.45,mix(c_g4,c_sand,0.35)*0.8,far);
      // calm water: short, uneven streaks of sunset that drift slowly
      float row=floor(v.z*1.5), hr=hash(vec2(row,3.0)); float mid=(hr-0.5)*4.4+0.5*sin(uTime*0.35+hr*30.0), len=0.35+1.1*hash(vec2(row,8.0));
      float ln=smoothstep(0.62,0.8,fract(v.z*1.5))*smoothstep(len,len*0.55,abs(d-mid))*step(0.3,hr);
      float shore=smoothstep(3.1,1.2,abs(d));
      vec3 today=mix(c_bronze*0.2,sky*0.5,0.6+0.25*shore)+mix(c_g4,c_sand,far)*ln*0.34; vec3 clean=mix(c_cyan*0.5,sky,0.18)+mix(c_cyan,vec3(1.0),0.35)*ln*0.5;
      col=mix(today,clean,uGreen); a=1.0-smoothstep(13.0,29.0,r);
    #elif LOOK==1
      col=mix(mix(c_bronze,vec3(1.0),0.42),mix(c_cyan,c_g1,0.22),uGreen)+glint*mix(0.03,0.16,uGreen);
    #else
      float ln=smoothstep(0.62,0.72,fract(v.z*0.5))*step(0.35,hash(floor(vec2(v.x*0.7+uTime*0.12,v.z*0.5)))); 
      col=mix(c_bronze*0.9,c_cyan,uGreen); a=ln*(1.0-smoothstep(14.0,30.0,r))*0.9;
    #endif`)));
  for (const s of [-1, 1]) scene.add(new THREE.Mesh(ribbon(s * (RIVER + 0.1), s * (RIVER + 2), 0.03), strip(`
    float k=clamp(uHealth*1.6-smoothstep(0.0,34.0,abs(v.z-8.0))*0.6,0.0,1.0); float path=1.0-smoothstep(0.1,0.16,abs(abs(d)-3.75));
    col=mix(mix(c_sage*0.6,c_sage*0.75,hash(floor(v.xz*2.0))),c_yellow,path); a=k*${N === 1 ? "1.0" : "(1.0-smoothstep(16.0,32.0,r))"};`)));

  /* ---------- Buildings and landmarks share one material per look ---------- */
  const cityMat = N === 1 ? lit(0xece5f0) : shader(
    `varying vec3 vL,vN,vS,vW; void main(){ vec4 w=vec4(position,1.0); vS=vec3(0.0); vN=normal;
      #ifdef USE_INSTANCING
        vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); w=instanceMatrix*w;
      #endif
      vL=position*vS; vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*w; }`,
    `varying vec3 vL,vN,vS,vW; void main(){
      bool side=abs(vN.x)>0.5, top=vN.y>0.5, plain=vS.y<0.01; vec3 col;
      float u=side?vL.z:vL.x, hw=(side?vS.z:vS.x)*0.5; vec2 g=vec2(u+hw,vL.y)/vec2(0.52,0.66), id=floor(g), f=fract(g);
      float pane=(plain||top)?0.0:step(0.28,f.x)*step(f.x,0.72)*step(0.3,f.y)*step(f.y,0.7)*step(0.14,hw-abs(u))*step(0.2,vL.y)*step(0.2,vS.y-vL.y);
      float n=hash(id+floor(vW.zz*0.0)+vS.xz*7.0+(side?9.0:0.0));
      #if LOOK==0
        float far=smoothstep(12.0,-22.0,vW.z), high=clamp(vW.y/9.0,0.0,1.0);
        col=mix(c_ink*1.25,mix(c_g1,c_g2,0.45)*0.78,far)*(0.8+0.35*high);
        col+=mix(c_g3,c_g4,0.6)*(plain?max(0.0,dot(normalize(vN),vec3(-0.72,0.45,0.2)))*0.62:(top?0.26:(side&&vN.x<0.0?0.2:0.0)))*(0.5+0.5*high);
        col=mix(col,mix(c_bronze,c_g1,0.45)*0.55,(1.0-uGreen)*smoothstep(5.5,0.0,vW.y)*0.72); // today's haze
        col*=1.0-0.22*uDim;
        col=mix(col,c_sand*0.78,pane*step(0.88,n)*(1.0-uTech)*(1.0-0.5*uDim));
        col=mix(col,n>0.62?c_yellow:c_cyan,pane*step(0.42,n)*uTech*step(hash(vS.xy)*0.7,uTech));
      #else
        col=c_ink*0.9; if(plain) col=c_ink*1.15;
        float edge=(plain||top)?0.0:1.0-smoothstep(0.035,0.06,min(hw-abs(u),vS.y-vL.y));
        col=mix(col,mix(c_g1,vec3(1.0),0.32)*(1.0-0.45*uDim)*mix(1.0,0.5,smoothstep(2.0,-20.0,vW.z)),edge);
        col=mix(col,n>0.62?c_yellow:c_cyan,pane*step(0.4,n)*uTech*step(hash(vS.xy)*0.7,uTech));
      #endif
      gl_FragColor=vec4(col,1.0); }`);
  const blocks = [];
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 3; j++) {
    const x = i * 4.2, z = j * 4.6 - (j < 0 ? 0 : 0);
    const chance = rand(), h0 = rand(), w = between(1.9, 2.8), dp = between(1.9, 2.7);
    if (Math.hypot(x, z) > R - 2.6 || Math.abs(x - riverX(z)) < RIVER + 3.4) continue;
    if (Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < 5.6 || Math.hypot(x - TOWER.x, z - TOWER.z) < 3) continue;
    if (z > 3 && (chance < 0.45 || (N !== 1 && (z > 6 || Math.abs(x) < 11)))) continue; // an open foreground is quieter
    if (N !== 1 && j === 0 && x > 6 && x < 10) continue; // keeps the train and the tower in clear view
    const centre = Math.exp(-((x - 11) ** 2 + (z + 10) ** 2) / 80) + 0.55 * Math.exp(-((x + 13) ** 2 + (z + 13) ** 2) / 50);
    const h = z > 3 ? 0.8 + h0 * 0.9 : 1.2 + h0 * 1.3 + centre * (3.4 + h0 * 3);
    blocks.push({ x, z, w, dp, h });
    if (h > 4.6) blocks.push({ x, z, w: w * 0.58, dp: dp * 0.58, h: h + 1.1, crown: true });
  }
  pop(box, cityMat, blocks.map((b) => ({ x: b.x, y: 0, z: b.z, sx: b.w, sy: b.h, sz: b.dp, d: 0 })), one);

  const solids = [], normals = [], lines = [];
  const solid = (geo, mat, angle = 30) => {
    const g = geo.toNonIndexed().applyMatrix4(mat); g.computeVertexNormals();
    solids.push(...g.attributes.position.array); normals.push(...g.attributes.normal.array);
    lines.push(...new THREE.EdgesGeometry(geo, angle).applyMatrix4(mat).attributes.position.array);
  };
  const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  function prang(x, z, s) {
    let y = 0;
    const tier = (a, b, h) => { solid(new THREE.CylinderGeometry(b * s, a * s, h * s, 8), at(x, y + h * s / 2, z), 50); y += h * s; };
    [[2.3, 2.2, 0.35], [1.95, 1.8, 0.4], [1.55, 1.4, 0.45], [1.2, 1.05, 0.5]].forEach((t) => tier(...t));
    const r = (k) => 0.92 * (1 - k / 10) ** 1.25 + 0.05;
    for (let i = 0; i < 9; i++) tier(r(i), r(i + 0.8), 0.5);
    tier(0.07, 0.02, 0.9);
  }
  prang(TEMPLE.x, TEMPLE.z, 1.18);
  for (const [a, b] of [[-3.1, -2.2], [3.1, -2.2], [-3.1, 2.2], [3.1, 2.2]]) prang(TEMPLE.x + a, TEMPLE.z + b, 0.5);
  for (let i = 0; i < 18; i++) {
    const bite = i > 3 && i < 16 ? 0.35 + 0.45 * Math.abs(Math.sin(i * 1.9)) : 0, a = i * 0.36;
    solid(new THREE.BoxGeometry(2.4 - bite, 0.6, 2.4 - bite * 0.6), at(TOWER.x + Math.cos(a) * bite / 2, 0.3 + i * 0.6, TOWER.z + Math.sin(a) * bite * 0.3));
  }
  const bx = riverX(BRIDGE), foot = bx - 4.6;
  solid(new THREE.BoxGeometry(15, 0.2, 0.9), at(bx, 1.1, BRIDGE));
  solid(new THREE.CylinderGeometry(0.12, 0.26, 7.6, 6), at(foot, 3.8, BRIDGE), 80);
  for (let i = 0; i < 8; i++) lines.push(foot, 7.3 - i * 0.2, BRIDGE, foot + 1.8 + i * 1.15, 1.2, BRIDGE);
  for (let i = 0; i < 3; i++) lines.push(foot, 7.2 - i * 0.3, BRIDGE, foot - 1 - i * 0.6, 1.2, BRIDGE);
  const walls = new THREE.BufferGeometry();
  walls.setAttribute("position", new THREE.Float32BufferAttribute(solids, 3));
  walls.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  const land = new THREE.Mesh(walls, N === 1 ? lit(0xf6eee4) : cityMat);
  land.castShadow = land.receiveShadow = N === 1;
  const wire = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
  const wireMat = new THREE.LineBasicMaterial({ color: N === 1 ? C.g1 : C.sand, transparent: true, opacity: [0.34, 0.3, 0.95][N] });
  scene.add(land, new THREE.LineSegments(wire, wireMat));

  /* ---------- HEALTH: a riverside park, spreading from the front ---------- */
  const trees = [];
  const plant = (x, y, z, s) => trees.push({ x, y, z, sx: s, sy: s * 1.12, sz: s, ry: rand() * 6, d: clamp01(Math.hypot(x, z - 8) / 34) });
  for (let z = -18; z < 19; z += 0.95) for (const s of [-1, 1]) {
    const x = riverX(z) + s * between(4.4, 5), zz = z + between(-0.25, 0.25);
    if (Math.abs(z - RAIL) > 0.8 && Math.abs(z - BRIDGE) > 0.8 && Math.hypot(x, z) < R - 1.5 && !(s < 0 && Math.abs(z - TEMPLE.z) < 3.4)) plant(x, 0, zz, between(0.85, 1.35));
  }
  const roofs = blocks.filter((b, i) => !b.crown && !blocks[i + 1]?.crown);
  roofs.forEach((b, i) => { if (i % 2) for (let k = 0; k < 3; k++) plant(b.x + (k - 1) * b.w * 0.28, b.h, b.z + between(-0.25, 0.25) * b.dp, between(0.5, 0.7)); });
  pop(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.95, 0), lit(C.sage, { emissive: C.sage, emissiveIntensity: N === 1 ? 0 : 0.28, flatShading: true }), trees, health);
  pop(new THREE.CylinderGeometry(0.06, 0.09, 0.6, 5).translate(0, 0.3, 0), flat(C.bronze), trees, health);

  /* ---------- SUSTAINABILITY: clean river, solar roofs, wind power ---------- */
  const panels = [];
  roofs.forEach((b, i) => { if (mix && i % 2) return; /* those roofs have trees */ const nx = Math.max(1, Math.floor(b.w / 0.9)); for (let a = 0; a < nx; a++) for (const c of [-0.5, 0.5]) panels.push({ x: b.x + (a - (nx - 1) / 2) * 0.86, y: b.h + 0.2, z: b.z + c, sx: 0.74, sy: 0.06, sz: 0.74, rx: 0.45, d: clamp01(Math.hypot(b.x, b.z) / 24) }); });
  pop(box, lit(N === 1 ? 0x2b6f86 : C.cyan, { emissive: C.cyan, emissiveIntensity: N === 1 ? 0.25 : 0.2 }), panels, green);
  const spots = [[-17, -7], [-13.5, -14.5], [15.5, -13]];
  const pale = lit(0xffffff, { emissive: 0xffffff, emissiveIntensity: N === 1 ? 0 : 0.25 });
  pop(new THREE.CylinderGeometry(0.08, 0.17, 1, 8).translate(0, 0.5, 0), pale, spots.map(([x, z], i) => ({ x, y: 0, z, sx: 1, sy: 8.4, sz: 1, d: i / 5 })), green, true);
  mover(new THREE.BoxGeometry(0.24, 2.9, 0.06).translate(0, 1.5, 0), pale, 9, () => clamp01(U.uGreen.value * 2 - 1), (i, t, p, r) => {
    const [x, z] = spots[Math.floor(i / 3)];
    p.set(x, 8.4, z + 0.24); r.set(0, 0, (i % 3) * 2.0944 + t * 0.9 + Math.floor(i / 3));
  });

  /* ---------- MOBILITY: one train line and river boats ---------- */
  const deck = [], posts = [], reach = 20.5;
  for (let x = -reach; x < reach; x += 2) deck.push({ x: x + 1, y: 2.4, z: RAIL, sx: 2.02, sy: 0.24, sz: 1, d: (x + reach) / 41 });
  for (let x = -reach + 1; x < reach; x += 4) posts.push({ x, y: 0, z: RAIL, sx: 0.28, sy: 2.4, sz: 0.4, d: (x + reach) / 41 });
  const rail = N === 1 ? lit(0xcabfd6) : lit(C.g1, { emissive: C.g1, emissiveIntensity: 0.35 });
  pop(box, rail, posts, move, true); pop(box, rail, deck, move);
  const orange = lit(C.g4, { emissive: C.g4, emissiveIntensity: N === 1 ? 0.12 : 0.55 });
  const bend = (t) => Math.sin(t * 0.17) * 15; // the train crosses the river and comes back
  const ride = () => clamp01(U.uMove.value * 2 - 1);
  mover(box, orange, 4, ride, (i, t, p, r, s) => { p.set(bend(t) + (i - 1.5) * 2.1, 2.66, RAIL); s.set(2, 0.95, 0.8); });
  mover(box, flat(C.yellow), 4, ride, (i, t, p, r, s) => { p.set(bend(t) + (i - 1.5) * 2.1, 3.06, RAIL); s.set(1.6, 0.26, 0.84); });
  const boat = (i, t, p, r) => {
    const dir = i % 2 ? 1 : -1, z = ((((i * 11 + 4 + dir * t * 0.9 + 17) % 34) + 34) % 34) - 17;
    p.set(riverX(z) + dir * 1.3, 0.22, z); r.set(0, Math.atan(0.22 * Math.cos(z * 0.085 + 0.4)), 0);
  };
  mover(new THREE.CapsuleGeometry(0.42, 1.9, 3, 8).rotateX(Math.PI / 2).scale(1, 0.55, 1), orange, 3, move, boat);
  mover(new THREE.BoxGeometry(0.55, 0.34, 1.3).translate(0, 0.38, 0), flat(C.yellow), 3, move, boat);

  /* ---------- FUTURE TECH: the tower sends live data to the buildings around it ---------- */
  const beacon = new THREE.Vector3(TOWER.x, 10.9, TOWER.z);
  const near = blocks.filter((b, i) => !blocks[i + 1]?.crown && b.x > 3).sort((a, b) => Math.hypot(a.x - TOWER.x, a.z - TOWER.z) - Math.hypot(b.x - TOWER.x, b.z - TOWER.z));
  const dash = N === 1 ? "mix(c_g2,c_g3,k)" : "mix(c_g2,c_cyan,k)";
  const linkMat = shader("varying float v; void main(){ v=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying float v; void main(){ float k=smoothstep(0.7,1.0,fract(v*2.0-uTime*0.3)); gl_FragColor=vec4(${dash},(0.45+0.55*k)*step(v,uTech*1.05)); }`, { transparent: true, depthWrite: false });
  const targets = [near[1], near[4], near[7], near[10], near[13]].filter(Boolean);
  const links = targets.map((b) => {
    const end = new THREE.Vector3(b.x, b.h, b.z), mid = beacon.clone().add(end).multiplyScalar(0.5);
    mid.y = 11.6 + beacon.distanceTo(end) * 0.16;
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(beacon, mid, end), 30, 0.075, 6), linkMat);
    scene.add(m); return m;
  });
  if (N === 1) {
    const bands = [];
    for (const b of near.slice(0, 16)) for (let y = 0.6; y < b.h - 0.2; y += 0.9) bands.push({ x: b.x, y, z: b.z, sx: b.w * (b.crown ? 1.74 : 1) + 0.05, sy: 0.14, sz: b.dp * (b.crown ? 1.74 : 1) + 0.05, d: clamp01(Math.hypot(b.x - TOWER.x, b.z - TOWER.z) / 24) });
    pop(box, flat(0x12b9a4), bands, tech);
  }
  mover(new THREE.OctahedronGeometry(0.34), flat(N === 1 ? C.g2 : C.yellow), targets.length, () => clamp01(U.uTech.value * 2 - 1), (i, t, p, r) => {
    const b = targets[i]; p.set(b.x, b.h + 1 + Math.sin(t * 0.9 + i) * 0.16, b.z); r.set(0, t * 0.6 + i, 0);
  });

  /* ---------- The sun, and the two hidden surprises ---------- */
  const sun = stripedSun();
  sun.renderOrder = -1; camera.add(sun);
  const shades = new THREE.Group(), glass = { depthTest: false, transparent: true };
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), new THREE.MeshBasicMaterial({ color: C.ink, ...glass }));
    lens.scale.y = 0.72; lens.position.x = s * 0.33; shades.add(lens);
  }
  const nose = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.07), new THREE.MeshBasicMaterial({ color: C.ink, ...glass }));
  nose.position.y = 0.11; shades.add(nose);
  shades.children.forEach((c) => { c.renderOrder = -0.5; });
  shades.position.set(0, 0.42, 0.01); shades.visible = false; sun.add(shades);
  let lanterns = 0, wantLanterns = 0;
  mover(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 8), flat(N === 1 ? C.g4 : C.sand), 14, () => lanterns, (i, t, p, r, s) => {
    const rise = (t * (0.4 + (i % 4) * 0.08) + i * 1.07) % 13;
    p.set(TEMPLE.x + Math.sin(i * 2.4) * (1.4 + rise * 0.4), 3 + rise, TEMPLE.z + Math.cos(i * 2.4) * (1.4 + rise * 0.3));
    s.setScalar(Math.min(1, (13 - rise) / 3));
  });
  const spot = new THREE.Vector3();
  function tap(at) {
    const near = (px) => { spot.project(camera); return Math.hypot((spot.x - at.x) * camera.aspect, spot.y - at.y) < px; };
    spot.set(TEMPLE.x, 4, TEMPLE.z);
    if (near(0.3)) { wantLanterns = wantLanterns ? 0 : 1; if (wantLanterns) onEgg("lanterns"); stage.wake(); return; }
    sun.getWorldPosition(spot);
    if (near((phone ? L.phoneSun : L.sun).s * 0.031)) { // the size of the sun on screen
      shades.visible = !shades.visible; if (shades.visible) onEgg("sun"); stage.wake(); }
  }

  /* ---------- Each frame ---------- */
  const want = { health: 0, green: 0, move: 0, tech: 0 };
  const level = { health: U.uHealth, green: U.uGreen, move: U.uMove, tech: U.uTech };
  let chosen = null, view = null, wasPhone = null;
  const toward = (v, to, by) => (to > v ? Math.min(to, v + by) : Math.max(to, v - by));

  function frame(clock, dt, still) {
    U.uTime.value = clock;
    let busy = false;
    for (const id of IDEAS) {
      const u = level[id];
      u.value = toward(u.value, want[id], still ? 1 : dt / (want[id] ? 1.5 : 0.7));
      busy ||= u.value !== want[id];
    }
    U.uDim.value = toward(U.uDim.value, chosen && chosen !== "tech" && chosen !== "all" ? 1 : 0, still ? 1 : dt / 0.8);
    lanterns = toward(lanterns, wantLanterns, still ? 1 : dt / 1.2);
    busy ||= lanterns !== wantLanterns;
    pops.forEach((f) => f());
    movers.forEach((f) => f(clock));
    links.forEach((l) => { l.visible = U.uTech.value > 0; });

    // Ease the camera to whatever has just changed
    const goal = (phone ? L.phone : L)[chosen === "all" ? "green" : chosen || "today"];
    if (!view || still || wasPhone !== phone) view = [...goal]; else {
      const k = 1 - Math.exp(-dt * 2.6);
      view = view.map((v, i) => { const d = goal[i] - v; if (Math.abs(d) > 0.002) busy = true; return v + d * k; });
    }
    wasPhone = phone;
    drag.to = Math.max(-0.6, Math.min(0.6, drag.to));
    const [turn, tilt, dist, x, y, z] = view, a = turn + drag.x;
    camera.position.set(x + Math.sin(a) * Math.cos(tilt) * dist, y + Math.sin(tilt) * dist, z + Math.cos(a) * Math.cos(tilt) * dist);
    camera.lookAt(x, y, z);
    const s = phone ? L.phoneSun : L.sun, f = Math.tan((14 * Math.PI) / 180) / Math.tan((L.fov * Math.PI) / 360);
    sun.position.set(s.x / f, s.y / f, -130); sun.scale.setScalar(s.s / f);
    if (N === 1 && fresh > 0) renderer.shadowMap.needsUpdate = true;
    if (fresh > 0) { fresh--; busy = true; }
    return busy;
  }
  stage.start();
  return {
    // A new choice starts from a clean view: no drag, no leftover surprise
    set(id) { chosen = id; drag.to = 0; wantLanterns = 0; shades.visible = false; IDEAS.forEach((k) => { want[k] = k === id ? 1 : 0; }); stage.wake(); },
    // A/B test: several subthemes at once, seen from one steady wide view
    setMany(ids) { this.set(ids.length > 1 ? "all" : ids[0] || null); IDEAS.forEach((k) => { want[k] = ids.includes(k) ? 1 : 0; }); },
    pause: stage.pause,
  };
}
