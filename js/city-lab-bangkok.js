/* =================================================================
   SPIP Hack 2027: Living city, the detailed Bangkok with SPIP in it.
   Same four subthemes and controls as city-lab-scene.js (the original).
   Built from code only: shapes are in city-bangkok-parts.js. Official palette.

   createCity(canvas, { calm, onLost, onPlace, tag }) returns:
     set(ideas)     a Set with any of: health, green, move, tech
     visit(bool)    fly to the SPIP campus, or back to the whole city
     pause(bool)    stop or restart the movement
   ================================================================= */
import * as THREE from "./vendor/three/three.module.min.js";
import * as B from "./city-bangkok-parts.js?v=2";

THREE.ColorManagement.enabled = false; // work directly in screen colours, so the palette matches the CSS
const { C, mix: blend } = B;
const IDEAS = ["health", "green", "move", "tech"];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2);
const riverX = (z) => 6 * Math.sin(z * 0.1) - 2; // centre line of the river, 3.3 to each bank
const wrap = (v, n) => ((v % n) + n) % n;

const GLSL_HELP = `
float riverX(float z){ return 6.0*sin(z*0.1)-2.0; }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// Keep the city's silhouettes readable in cool twilight. Each theme
// restores a quarter of the missing colour, including the brightest signs.
vec3 twilight(vec3 col, float accent){
  float light=dot(col,vec3(0.2126,0.7152,0.0722));
  vec3 slate=light*vec3(0.87,0.90,1.04)*(1.0-0.20*smoothstep(0.28,0.95,light));
  return mix(slate,col,mix(0.34,1.0,max(uBloom,accent)));
}
// Smog sits low until the city is cleaned up; the edge of the city fades into the night
vec3 air(vec3 col, vec3 w, float shine){
  col=mix(col,c_bronze*0.5,(1.0-uGreen)*smoothstep(6.5,0.0,w.y)*0.34*(1.0-shine*0.75));
  return mix(col,c_ink,smoothstep(19.5,27.0,length(w.xz))*0.72);
}
`;

export function createCity(canvas, { calm, onLost, onPlace = () => {}, tag = null }) {
  const lite = Math.min(window.innerWidth, screen.width) < 700; // phones get fewer extras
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
    uBloom: { value: 0 }, uTime: { value: 0 }, uRise: { value: 0 }, uSun: { value: 0 }, uAll: { value: 0 },
    uHealth: { value: 0 }, uGreen: { value: 0 }, uMove: { value: 0 }, uTech: { value: 0 },
  };
  const colours = Object.fromEntries(["g1", "g2", "g3", "g4", "night", "ink", "bronze", "cyan", "yellow", "sand", "sage"].map((k) => [`c_${k}`, { value: new THREE.Color(C[k]) }]));
  const uniforms = { ...U, ...colours };
  const GLSL_U = Object.keys(U).map((k) => `uniform float ${k};`).join("") + Object.keys(colours).map((k) => `uniform vec3 ${k};`).join("") + "\n";
  const shader = (vertexShader, fragmentShader, extra = {}) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: GLSL_U + vertexShader, fragmentShader: GLSL_U + GLSL_HELP + fragmentShader, ...extra });

  let seed = 2027; // the same "random" city for everyone
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + rand() * (b - a);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  /* ---------- Paint: the material for everything made with a kit ---------- */
  const paint = shader(`
    attribute vec3 aCol; attribute float aGlow;
    varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vG;
    void main(){
      mat4 m=modelMatrix;
      #ifdef USE_INSTANCING
      m=modelMatrix*instanceMatrix;
      #endif
      vec4 w=m*vec4(position,1.0);
      vC=aCol;
      #ifdef USE_INSTANCING_COLOR
      if(min(aCol.r,min(aCol.g,aCol.b))>0.9985) vC=instanceColor;
      #endif
      vW=w.xyz; vN=mat3(m)*normal; vG=aGlow; gl_Position=projectionMatrix*viewMatrix*w;
    }`, `
    varying vec3 vC; varying vec3 vN; varying vec3 vW; varying float vG;
    void main(){
      vec3 n=normalize(vN);
      float l=0.5+0.5*dot(n,normalize(vec3(-0.5,0.6,0.65)));
      vec3 col=vC*(0.24+0.62*l*l);
      col+=vC*mix(c_g2,c_g4,clamp(vW.y/9.0,0.0,1.0))*uSun*0.45*l;
      float shine=max(vG,0.0);
      if(vG<-0.5&&abs(n.y)<0.6){ // lit windows on large landmarks
        vec2 q=vec2(dot(vW.xz,normalize(vec2(-n.z,n.x)+1e-4)),vW.y)/vec2(0.27,0.36);
        vec2 f=fract(q), id=floor(q);
        float pane=step(0.2,f.x)*step(f.x,0.8)*step(0.28,f.y)*step(f.y,0.78), r=hash(id+3.0);
        vec3 lamp=mix(mix(c_bronze,c_sand,0.75),r<0.75?c_cyan:c_yellow,uTech);
        shine=pane*step(1.0-mix(0.34,0.62,uTech),hash(id+11.0))*0.95;
        col=mix(mix(col,c_night*0.7,pane*0.75),lamp,shine);
      } else col=mix(col,vC*1.06,shine);
      gl_FragColor=vec4(air(twilight(col,0.0),vW,shine),1.0);
    }`);

  // New features and the school retain their own palette against the muted city.
  // Share the shader and animation uniforms, overriding only the colour level.
  const accentPaint = paint.clone();
  accentPaint.uniforms = { ...uniforms, uBloom: { value: 1 } };

  /* ---------- Pop: many copies of one shape that grow in one after another ---------- */
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), tint = new THREE.Color();
  const pops = [];
  function instanced(geometry, material, n, colour) {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    mesh.frustumCulled = false;
    if (colour) for (let i = 0; i < n; i++) mesh.setColorAt(i, tint.set(colour(i)));
    scene.add(mesh);
    return mesh;
  }
  function pop(geometry, material, items, level, { grow = "all", spread = 0.6 } = {}) {
    const mesh = instanced(geometry, material, items.length, items[0]?.c !== undefined && ((i) => items[i].c));
    let was = -1;
    pops.push(() => {
      const t = level();
      if (t === was) return;
      was = t;
      mesh.visible = t > 0;
      items.forEach((it, i) => {
        const k = spring(clamp01((t - it.d * spread) / (1 - spread))), flat = grow === "up" ? 1 : k;
        e.set(it.rx || 0, it.ry || 0, 0);
        m4.compose(p3.set(it.x, it.y, it.z), q.setFromEuler(e), s3.set(Math.max(it.sx * flat, 1e-4), Math.max(it.sy * k, 1e-4), Math.max(it.sz * flat, 1e-4)));
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    return mesh;
  }
  const same = (s) => ({ sx: s, sy: s, sz: s });
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); // stands on its base
  const order = (x, z) => clamp01(Math.hypot(x, z) / 26);
  const rise = () => U.uRise.value, health = () => U.uHealth.value, green = () => U.uGreen.value, move = () => U.uMove.value, tech = () => U.uTech.value;

  /* ---------- Where everything stands ---------- */
  const TOWER = { x: 10, z: -2 }, TEMPLE = { x: -7, z: 10 }, SPIP = { x: 12.7, z: 10.3, s: 0.9, turn: -0.05 };
  const BRIDGE_Z = -8, RAIL_Z = 4, STATION_X = 7.4;
  const kept = [ // x, z, half width, half depth: no ordinary buildings here
    [13.2, 11.2, 5.0, 4.2], [TEMPLE.x, TEMPLE.z, 4.4, 4.2], [-8, 16.4, 3.4, 1.7], [-17, 8.7, 2.9, 2.9], [-12.9, 14.2, 1.4, 1.4],
    [-18, -3, 3.3, 1.5], [6, -14, 1.9, 1.8], [TOWER.x, TOWER.z, 1.7, 1.7], [12.6, 18.4, 3.3, 1.5], [8, 5.8, 3.4, 1.0],
  ];
  const isKept = (x, z, px, pz = px) => kept.some(([a, b, w, d]) => Math.abs(x - a) < w + px && Math.abs(z - b) < d + pz);
  const bank = (x, z) => Math.abs(x - riverX(z));

  /* ---------- Ground: asphalt, pavements, crossings, river, riverside parks ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(76, 76).rotateX(-Math.PI / 2), shader(
    "varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec2 vP;
    float edge(float at, float v, float w){ return 1.0-smoothstep(at-w,at+w,v); }
    void main(){
      float r=length(vP);
      vec2 w=fwidth(vP)*0.75+0.004;
      vec2 g=abs(fract(vP/4.0+0.5)-0.5)*4.0; // distance to the nearest street in each direction
      float gw=max(w.x,w.y), near=min(g.x,g.y);
      // blocks are paved yards, then a pavement, then asphalt
      vec3 col=mix(c_ink,c_night,0.55)*(0.85+0.3*hash(floor(vP*2.0)));
      col=mix(col,mix(c_g1,c_night,0.42),edge(0.66,near,gw));
      col=mix(col,c_night*0.72,edge(0.5,near,gw));
      vec3 kerb=mix(c_g1,c_g2,0.25+uSun*0.6);
      col+=kerb*edge(0.03,abs(near-0.52),gw)*0.75;
      float cross=step(g.x,0.5)*step(g.y,0.5);
      float dash=max(edge(0.018,g.y,gw)*step(0.45,fract(vP.x*1.25)),edge(0.018,g.x,gw)*step(0.45,fract(vP.y*1.25)));
      col+=c_sand*dash*(1.0-cross)*0.5;
      float zebra=max(step(g.y,0.44)*step(0.56,g.x)*step(g.x,0.8)*step(0.5,fract(vP.y*5.5)),step(g.x,0.44)*step(0.56,g.y)*step(g.y,0.8)*step(0.5,fract(vP.x*5.5)));
      col=mix(col,vec3(0.62,0.62,0.72),zebra*0.55);
      // light trails when people can move
      float lx=floor(vP.y/4.0+0.5), lz=floor(vP.x/4.0+0.5);
      float px=smoothstep(0.86,1.0,fract(vP.x*0.06*(mod(lx,2.0)*2.0-1.0)+uTime*0.16+hash(vec2(lx,3.0))));
      float pz=smoothstep(0.86,1.0,fract(vP.y*0.06*(mod(lz,2.0)*2.0-1.0)+uTime*0.13+hash(vec2(lz,9.0))));
      col+=mix(c_yellow,c_cyan,step(0.5,hash(vec2(lx,lz))))*(edge(0.06,abs(g.y-0.44),gw)*px+edge(0.06,abs(g.x-0.44),gw)*pz)*uMove*0.8;
      // the riverside: a tiled walk today, a park once people have room to be healthy
      float d=abs(vP.x-riverX(vP.y)), dw=fwidth(d)*0.75+0.004;
      float side=edge(5.85,d,dw)*step(3.3,d);
      vec2 tile=abs(fract(vP*1.6)-0.5);
      vec3 walk=mix(c_g1,c_night,0.7)*(0.88+0.24*hash(floor(vP*3.2)))+c_g1*step(0.46,max(tile.x,tile.y))*0.1;
      vec3 park=mix(c_sage*0.3,c_sage*0.58,hash(floor(vP*3.5)));
      park=mix(park,c_sand*0.62,edge(0.32,abs(d-4.35),dw)); // the path
      col=mix(col,mix(walk,park,uHealth),side);
      col+=c_yellow*uHealth*0.5*edge(0.03,abs(abs(d-4.35)-0.34),dw)*side;
      col+=mix(c_g1,c_sand,0.6)*edge(0.05,abs(d-3.36),dw)*0.7; // river wall
      // river: brown today, clear and bright once it is cleaned up
      if(d<3.3){
        vec2 cell=floor(vec2(vP.x*1.6,vP.y*5.0+uTime*0.5));
        float glint=step(0.8,hash(cell))*(0.4+0.6*sin(uTime*1.4+hash(cell+7.0)*6.28));
        float ripple=0.5+0.5*sin(vP.y*7.0+sin(vP.x*2.4+uTime*0.7)*1.6+uTime*0.8);
        vec3 dirty=c_bronze*(0.36+0.08*ripple)+c_bronze*glint*0.4;
        vec3 clean=mix(c_night,c_cyan,0.17+0.07*ripple)+mix(c_cyan,c_g2,hash(cell+2.0))*glint*0.7;
        col=mix(dirty,clean,uGreen);
        // the sun and the city lights reflect in long streaks
        float streak=smoothstep(0.55,1.0,sin(vP.x*9.0+sin(vP.y*0.9)*2.0))*smoothstep(0.35,1.0,ripple);
        col+=mix(c_g4,c_sand,0.5)*streak*(0.12+0.3*uSun);
        col+=mix(c_bronze,c_cyan,uGreen)*smoothstep(3.12,3.28,d)*0.6;
      }
      // Let the restored river, park and street lights lead the surroundings.
      float localColour=d<3.3?uGreen:max(side*uHealth,uMove*edge(0.5,near,gw));
      gl_FragColor=vec4(twilight(col,localColour),(1.0-smoothstep(21.0,31.0,r))*smoothstep(0.0,1.0,uRise*2.0));
    }`, { transparent: true }));
  scene.add(ground);

  /* ---------- Buildings: shophouse rows, condos, offices, glass towers ---------- */
  const OFFICE = 0, SHOP = 1, CONDO = 2, GLASS = 3;
  const blocks = [], roofs = [], shops = [], tops = [], clutter = [];
  const walls = [blend(C.sand, C.ink, 0.45), blend(C.sage, C.ink, 0.5), blend(C.g1, C.ink, 0.2), blend(C.g2, C.ink, 0.62), blend(C.grey, C.ink, 0.42), blend(C.g3, C.ink, 0.62)];
  for (let i = -6; i < 6; i++) for (let j = -6; j < 6; j++) {
    const cx = i * 4 + 2, near = j * 4 + 2, cz = near === 2 && cx > 4 && cx < 12 ? 1.45 : near; // leave room for the station
    const river = Math.min(...[-2, 0, 2].map((o) => bank(cx, cz + o)));
    if (Math.hypot(cx, cz) > 24.5 || river < 6.6 || isKept(cx, cz, 1.2)) continue;
    const downtown = Math.exp(-((cx - 11) ** 2 + (cz + 7) ** 2) / 90), west = Math.exp(-((cx + 14) ** 2 + (cz + 9) ** 2) / 60) * 0.7;
    const tall = 1.1 + 6.6 * Math.max(downtown, west) * between(0.55, 1.1) + between(0, 1.5);
    if (tall < 3 || cz > 5) { // a block of shophouses: two rows, back to back
      for (const face of [1, -1]) for (let n = 0, x = cx - 1.32; n < 4; n++) {
        const w = between(0.6, 0.7), floors = pick([2, 3, 3, 4]), h = 0.42 + floors * 0.36, dp = between(1.05, 1.22), z = cz + face * 0.7;
        const b = { x: x + w / 2, z, w: w - 0.02, dp, h, kind: SHOP, c: pick(walls), face };
        blocks.push(b); shops.push(b); roofs.push(b); x += w;
        if (rand() < 0.62) clutter.push({ x: b.x, y: h, z: b.z + between(-0.2, 0.2), ry: between(0, 6), ...same(between(0.8, 1.1)), d: order(cx, cz) });
      }
    } else {
      const w = between(1.7, 2.3), dp = between(1.7, 2.3), kind = pick([OFFICE, CONDO, CONDO, GLASS]), c = pick(walls);
      blocks.push({ x: cx, z: cz, w: 2.75, dp: 2.75, h: between(0.62, 0.95), kind: SHOP, c: pick(walls) }); // podium
      if (rand() < 0.3) { // twin towers
        for (const o of [-0.68, 0.68]) { const h = tall * between(0.75, 1.05), b = { x: cx + o, z: cz + o * 0.35, w: 1.12, dp: 1.5, h, kind, c }; blocks.push(b); roofs.push(b); clutter.push({ x: b.x, y: h, z: b.z, ry: 0.4, ...same(1.3), d: order(cx, cz) }); }
      } else {
        const b = { x: cx, z: cz, w, dp, h: tall, kind, c };
        blocks.push(b);
        if (tall > 4.2) {
          const cap = { x: cx, z: cz, w: w * 0.62, dp: dp * 0.62, h: tall + between(0.6, 1.7), kind, c };
          blocks.push(cap); tops.push(cap); clutter.push({ x: cx, y: cap.h, z: cz, ry: between(0, 6), ...same(1.3), d: order(cx, cz) });
        } else { roofs.push(b); clutter.push({ x: cx, y: tall, z: cz, ry: between(0, 6), ...same(1.4), d: order(cx, cz) }); }
      }
    }
  }
  const buildingGeo = box.clone();
  const per = (n, f) => new THREE.InstancedBufferAttribute(new Float32Array(blocks.flatMap(f)), n);
  buildingGeo.setAttribute("aSize", per(3, (b) => [b.w, b.h, b.dp]));
  buildingGeo.setAttribute("aInfo", per(2, (b) => [b.kind, rand() * 90]));
  buildingGeo.setAttribute("aWall", per(3, (b) => tint.set(b.c).toArray()));
  const buildingMat = shader(
    `attribute vec3 aSize; attribute vec2 aInfo; attribute vec3 aWall;
    varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec3 vW; varying vec2 vI; varying vec3 vC;
    void main(){ vL=position*aSize; vS=aSize; vN=normal; vI=aInfo; vC=aWall; vec4 w=instanceMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*w; }`,
    `varying vec3 vL; varying vec3 vN; varying vec3 vS; varying vec3 vW; varying vec2 vI; varying vec3 vC;
    void main(){
      float up=vL.y/vS.y, kind=vI.x, id0=floor(vI.y), shine=0.0;
      vec3 neon=mix(mix(c_g1,c_g2,smoothstep(-22.0,-4.0,vW.x)),mix(c_g3,c_g4,smoothstep(6.0,22.0,vW.x)),smoothstep(-6.0,8.0,vW.x));
      vec3 col;
      if(vN.y>0.5){
        vec2 b=vS.xz*0.5-abs(vL.xz);
        float rim=min(b.x,b.y);
        col=mix(c_night,vC,0.45)*(0.8+0.25*hash(floor(vL.xz*6.0)+id0));
        col=mix(col,vC*1.25,1.0-smoothstep(0.05,0.08,rim)); // parapet
        col=mix(col,neon,(1.0-smoothstep(0.015,0.04,rim))*(0.4+0.6*uTech));
      } else {
        bool side=abs(vN.x)>0.5;
        float u=side?vL.z:vL.x, hw=side?vS.z*0.5:vS.x*0.5, x=u+hw, tall=vS.y;
        col=mix(c_ink,vC,0.42+up*0.58)*(side?0.62:0.9);
        col+=vC*mix(c_g2,c_g4,up)*uSun*(side?0.75:0.4)*(0.3+up);
        vec3 warm=mix(c_bronze,c_sand,0.72);
        if(kind<1.5&&kind>0.5){
          // shophouse: a bright open shop below, two shuttered windows on every floor above
          float shop=step(vL.y,0.36);
          float bay=fract(x/0.33), n=hash(vec2(floor(x/0.33),id0+(side?5.0:0.0)));
          if(shop>0.5){
            float open=step(0.1,bay)*step(bay,0.92)*step(vL.y,0.29)*(side?0.0:1.0);
            vec3 inside=mix(warm,n<0.3?c_cyan:(n<0.5?c_g2:c_yellow),0.55)*(0.65+0.35*step(0.5,fract(vL.y*14.0+n*3.0)));
            float shut=step(0.72,n);
            col=mix(col,mix(inside,vec3(0.32)*(0.8+0.2*step(0.5,fract(vL.y*22.0))),shut),open);
            shine=open*(1.0-shut);
          } else {
            float fl=(vL.y-0.42)/0.36; vec2 f=vec2(bay,fract(fl)); float r=hash(vec2(floor(x/0.33)+7.0,floor(fl)+id0+(side?9.0:0.0)));
            float pane=step(0.2,f.x)*step(f.x,0.82)*step(0.26,f.y)*step(f.y,0.8)*step(fl,floor((tall-0.42)/0.36));
            float lit=step(1.0-mix(0.4,0.6,uTech),r);
            col=mix(col,mix(c_ink,c_night,0.6),pane*0.85);
            col=mix(col,mix(warm,r>0.8?c_cyan:c_yellow,uTech*0.8),pane*lit*(0.55+0.45*step(0.5,fract(f.x*3.2))));
            col*=1.0-0.4*step(f.y,0.07); // floor line
            col=mix(col,vC*0.3+vec3(0.12),step(0.55,hash(vec2(r,3.0)))*step(0.86,f.x)*step(0.3,f.y)*step(f.y,0.62)); // air conditioner
            shine=pane*lit*0.8;
          }
        } else {
          vec2 size=kind>2.5?vec2(0.2,0.3):(kind>1.5?vec2(0.36,0.3):vec2(0.26,0.33));
          vec2 g=vec2(x,vL.y)/size, id=floor(g), f=fract(g);
          float inside=step(0.05,hw-abs(u))*step(0.1,tall-vL.y);
          float n=hash(id+id0+(side?17.0:0.0)), chosen=hash(id*1.7+id0);
          float lit=step(1.0-mix(0.3,0.6,uTech),n);
          vec3 smart=chosen<0.42?c_cyan:(chosen<0.8?c_yellow:c_g2);
          vec3 lamp=mix(warm*(0.75+0.35*chosen),smart*(0.74+0.26*sin(uTime*1.3+vL.y*1.2+id0)),uTech);
          if(kind>2.5){
            // glass tower: reflects the sky, thin frames
            vec3 sky=mix(mix(c_g1,c_g2,up*0.7),c_night,0.45)+c_g4*uSun*0.22*up;
            sky*=0.72+0.38*step(0.5,fract((x+vL.y*0.6)*0.45+id0));
            col=mix(sky,col*0.6,step(f.x,0.09)+step(f.y,0.1)*(1.0-step(f.x,0.09)));
            float pane=step(0.09,f.x)*step(0.1,f.y)*inside;
            col=mix(col,lamp,pane*lit*0.8); shine=pane*lit*0.8;
          } else if(kind>1.5){
            // condo: every floor has a pale balcony with a dark room behind it
            float slab=step(f.y,0.16), rail=step(0.16,f.y)*step(f.y,0.42);
            float room=step(0.42,f.y)*step(0.1,f.x)*step(f.x,0.9)*inside;
            col=mix(col,c_ink,room*0.75);
            col=mix(col,lamp,room*lit*step(0.18,f.x)*step(f.x,0.82)); shine=room*lit*0.9;
            col=mix(col,vC*1.35+0.07,slab*inside); col*=1.0-0.28*rail*step(0.5,fract(f.x*6.0));
            col*=1.0-0.35*step(f.x,0.07);
          } else {
            float pane=step(0.16,f.x)*step(f.x,0.86)*step(0.3,f.y)*step(f.y,0.82)*inside;
            col=mix(col,c_ink,pane*0.7); col=mix(col,lamp,pane*lit); shine=pane*lit*0.9;
            col+=vC*0.3*step(f.x,0.08);
          }
          float rim=min(hw-abs(u),tall-vL.y);
          col=mix(col,neon,(1.0-smoothstep(0.015,0.05,rim))*(0.35+0.65*uTech));
        }
      }
      gl_FragColor=vec4(air(twilight(col,0.0),vW,shine),1.0);
    }`);
  pop(buildingGeo, buildingMat, blocks.map((b) => ({ x: b.x, y: 0, z: b.z, sx: b.w, sy: b.h, sz: b.dp, d: order(b.x, b.z) })), rise, { grow: "up", spread: 0.55 });
  pop(B.roofKit(), paint, clutter, rise, { spread: 0.7 });

  // Awnings and neon signs on the shophouses
  const bright = [C.g3, C.g4, C.yellow, C.cyan, C.g2, C.sand, C.sage];
  const fronts = shops.filter((b) => b.face === 1);
  pop(new THREE.BoxGeometry(1, 0.03, 0.26).rotateX(0.42), paintBox(0.16), fronts.map((b) => ({ x: b.x, y: 0.4, z: b.z + b.dp / 2 + 0.11, sx: b.w * 0.94, sy: 1, sz: 1, c: pick(bright), d: order(b.x, b.z) })), rise);
  function paintBox(glow, base = paint) { // a plain shape that takes its colour from each copy
    const mat = base.clone();
    mat.uniforms = base.uniforms;
    mat.vertexShader = mat.vertexShader.replace("attribute vec3 aCol; attribute float aGlow;", `const vec3 aCol=vec3(1.0); const float aGlow=${glow.toFixed(2)};`);
    return mat;
  }
  const signs = [];
  shops.forEach((b) => { if (rand() < (b.face === 1 ? 0.6 : 0.2)) { const h = between(0.55, 1.0); signs.push({ x: b.x + between(-0.16, 0.16), y: between(0.5, 0.75), z: b.z + b.face * (b.dp / 2 + 0.06), sx: between(0.17, 0.26), sy: h, sz: 0.06, c: pick(bright), d: order(b.x, b.z) }); } });
  roofs.forEach((b, i) => { if (b.kind === SHOP && i % 9 === 0) signs.push({ x: b.x, y: b.h + 0.1, z: b.z + 0.2, sx: 0.62, sy: 0.42, sz: 0.05, c: pick(bright), d: order(b.x, b.z) }); });
  pop(box, shader(
    `varying vec3 vL; varying vec3 vC; varying vec3 vW; varying float vR; void main(){ vL=position; vC=instanceColor; vec4 w=instanceMatrix*vec4(position,1.0); vW=w.xyz; vR=length(instanceMatrix[1].xyz)/length(instanceMatrix[0].xyz); gl_Position=projectionMatrix*modelViewMatrix*w; }`,
    `varying vec3 vL; varying vec3 vC; varying vec3 vW; varying float vR;
    void main(){ // made-up characters, stacked like the signs on Yaowarat Road
      float rows=max(1.0,floor(vR+0.4)), cols=max(1.0,floor(1.0/vR+0.4));
      vec2 u=vec2(vL.x+0.5,vL.y)*vec2(cols,rows), id=floor(u), f=(fract(u)-0.14)/0.72;
      float ins=step(0.0,min(f.x,f.y))*step(max(f.x,f.y),1.0);
      vec2 c=floor(f*5.0); float ink=ins*max(step(0.5,hash(c+id*7.0+floor(vW.xz*3.0))),step(abs(c.y-2.0),0.1)*step(0.3,hash(id+c.yy)));
      float flip=step(0.5,hash(floor(vW.xz*5.0)));
      float rim=step(0.44,abs(vL.x))+step(0.96,vL.y)+step(vL.y,0.04);
      vec3 col=mix(mix(vC*0.3,vC,max(ink,min(rim,1.0))),mix(vC*0.92,c_ink,ink),flip)*(0.82+0.3*uTech);
      gl_FragColor=vec4(air(twilight(col,uTech*0.65),vW,0.95),1.0); }`), signs, rise);

  /* ---------- Landmarks ---------- */
  const landmarks = new THREE.Group();
  scene.add(landmarks);
  const lines = new Map(), k = B.kit();
  B.prang(k, lines, TEMPLE.x, TEMPLE.z, 1.12);
  for (const [dx, dz] of [[-2.9, -2.7], [2.9, -2.7], [-2.9, 2.7], [2.9, 2.7]]) B.prang(k, lines, TEMPLE.x + dx, TEMPLE.z + dz, 0.4, false);
  k.box(8.4, 0.06, 8.0, TEMPLE.x, 0, TEMPLE.z, blend(C.grey, C.g1, 0.55));
  for (let i = 0; i < 44; i++) { const t = (i % 11) / 10 - 0.5, s = Math.floor(i / 11), [x, z] = [[t * 8.4, 4], [t * 8.4, -4], [4.2, t * 8], [-4.2, t * 8]][s]; k.box(0.09, 0.3, 0.09, TEMPLE.x + x, 0, TEMPLE.z + z, C.grey); k.box(0.1, 0.05, 0.1, TEMPLE.x + x, 0.3, TEMPLE.z + z, C.sand, { glow: 0.8 }); if (s < 2) k.box(0.84, 0.13, 0.05, TEMPLE.x + x * 0.95, 0.03, TEMPLE.z + z, C.white); }
  B.hall(k, -8.2, 0, 16.3, 5.2, 1.9);
  B.hall(k, -2.95, 0, 13.6, 1.3, 0.8, Math.PI / 2, 2); B.hall(k, -3.35, 0, 7.0, 1.3, 0.8, Math.PI / 2, 2); // river pavilions
  B.goldenMount(k, -17, 8.7, rand);
  B.giantSwing(k, -12.9, 14.2);
  B.baiyoke(k, 6, -14);
  B.elephant(k, -18, -3);
  B.ramaBridge(k, lines, riverX(BRIDGE_Z), BRIDGE_Z);
  // Piers with little roofs, on both banks
  for (const [z, s] of [[14.8, 1], [6.4, 1], [10, -1], [-2, 1], [1, -1], [-14, 1]]) {
    const x = riverX(z) + s * 2.95;
    k.box(1.0, 0.1, 1.2, x, 0.02, z, blend(C.bronze, C.grey, 0.3)); k.box(0.8, 0.05, 1.0, x, 0.72, z, C.g3, { glow: 0.25 }); k.box(0.5, 0.05, 0.7, x, 0.77, z, C.g4, { glow: 0.25 });
    for (const a of [-0.35, 0.35]) for (const b of [-0.42, 0.42]) k.box(0.035, 0.62, 0.035, x + a, 0.12, z + b, C.grey);
    k.box(0.5, 0.05, 0.04, x, 0.62, z + 0.45, C.yellow, { glow: 1 });
  }
  landmarks.add(new THREE.Mesh(k.build(), paint));
  const lineMats = [];
  lines.forEach((pos, colour) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: colour, transparent: true });
    lineMats.push(mat);
    landmarks.add(new THREE.LineSegments(g, mat));
  });

  // Mahanakhon: a glass tower with a ribbon of missing pixels winding up it
  const TOWER_H = 14.2, pixels = [], FLOORS = 46, SIDE = 6, PX = 0.37;
  for (let f = 0; f < FLOORS; f++) for (let a = 0; a < SIDE * 4 - 4; a++) {
    const n = SIDE - 1, s = Math.floor(a / n), t = a % n, [px, pz] = [[t, 0], [n, t], [n - t, n], [0, n - t]][s];
    const around = a / (SIDE * 4 - 4), gap = Math.abs(wrap(around - f / FLOORS * 2.3 + 0.32 + 0.5, 1) - 0.5);
    if (f > 3 && f < FLOORS - 1 && gap < 0.1 + 0.05 * Math.sin(f * 0.8) && rand() < 0.93) continue;
    const out = gap < 0.17 && rand() < 0.3 ? 1.1 : 1;
    pixels.push({ x: TOWER.x + (px - n / 2) * PX * out, y: f * TOWER_H / FLOORS, z: TOWER.z + (pz - n / 2) * PX * out, sx: PX * 0.98, sy: TOWER_H / FLOORS * 0.97, sz: PX * 0.98, d: f / FLOORS });
  }
  pop(box, shader(
    "varying vec3 vL; varying vec3 vN; varying vec3 vW; void main(){ vL=position; vN=normal; vec4 w=instanceMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*w; }",
    `varying vec3 vL; varying vec3 vN; varying vec3 vW;
    void main(){ float up=vW.y/14.2; vec2 id=floor(vec2((vW.x+vW.z*1.7)*2.7,vW.y*3.24)); float n=hash(id), u=abs(vN.x)>0.5?vL.z:vL.x;
      vec3 rim=mix(c_g2,c_g4,up);
      vec3 col=mix(mix(c_night,c_g1,0.4+0.5*up),c_g2,0.12+uSun*0.25*up)*(abs(vN.x)>0.5?0.72:1.0);
      float lit=step(1.0-mix(0.24,0.6,uTech),n)*step(abs(vN.y),0.5);
      col=mix(col,mix(mix(c_bronze,c_sand,0.8),n>0.8?c_cyan:(n>0.55?c_yellow:c_g2),uTech),lit*step(abs(u),0.4)*step(0.18,vL.y)*step(vL.y,0.86));
      col=mix(col,rim,max(step(0.46,abs(u)),step(0.93,vL.y))*(0.45+0.35*uTech));
      if(vN.y>0.5) col=mix(c_night,rim,0.55);
      gl_FragColor=vec4(air(twilight(col,0.0),vW,lit),1.0); }`), pixels, rise, { grow: "up", spread: 0.5 });
  pop(box, paintBox(0.05), [{ x: TOWER.x, y: 0, z: TOWER.z, sx: 1.12, sy: TOWER_H - 0.1, sz: 1.12, c: blend(C.ink, C.g2, 0.3), d: 0 }], rise, { grow: "up" });

  /* ---------- SPIP ---------- */
  const spip = new THREE.Group();
  spip.position.set(SPIP.x, 0, SPIP.z); spip.scale.setScalar(SPIP.s); spip.rotation.y = SPIP.turn;
  landmarks.add(spip);
  spip.add(new THREE.Mesh(B.spipCampus(), accentPaint));
  const board = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return { ctx: c.getContext("2d"), t, w, h }; };
  const front = board(lite ? 768 : 1536, lite ? 1024 : 2048), screenArt = board(1024, 356);
  const withMap = (map, v, f) => shader(v, `uniform sampler2D uMap;\n${f}`, { uniforms: { ...uniforms, uMap: { value: map } } });
  spip.add(new THREE.Mesh(B.spipFront(), withMap(front.t,
    "varying vec2 vU; varying vec3 vN; varying vec3 vW; void main(){ vU=uv; vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    `varying vec2 vU; varying vec3 vN; varying vec3 vW;
    void main(){
      vec3 t=texture2D(uMap,vU).rgb; float l=0.5+0.5*dot(normalize(vN),normalize(vec3(-0.5,0.6,0.65)));
      float glass=smoothstep(0.2,0.36,t.b-t.r), red=smoothstep(0.3,0.45,t.r-t.g)*step(t.g,0.5);
      vec3 col=t*(0.44+0.58*l*l)+t*mix(c_g2,c_g4,clamp(vW.y/5.0,0.0,1.0))*uSun*0.35*l;
      col+=t*c_sand*(1.0-smoothstep(0.0,5.5,vW.y))*0.22; // floodlights
      vec2 id=floor(vU*vec2(43.0,14.02)); float n=hash(id), lit=step(1.0-mix(0.2,0.6,uTech),n);
      col=mix(col,mix(t*0.95+vec3(0.0,0.04,0.1),mix(c_yellow,n>0.7?c_cyan:c_yellow,uTech)*0.96,lit),glass);
      col=mix(col,t,red*0.8);
      gl_FragColor=vec4(air(col,vW,max(glass*lit,red)),1.0); }`)));
  const led = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.2), withMap(screenArt.t,
    "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec2 vU; void main(){ vec3 t=texture2D(uMap,vU).rgb; float sweep=smoothstep(0.93,1.0,sin(vU.x*3.0+vU.y-uTime*0.9));
      gl_FragColor=vec4(t*(0.86+0.2*uTech)+c_cyan*sweep*0.18*uTech,1.0); }`));
  led.position.set(4.15, 3.98, 0.95); led.rotation.y = 0.06;
  const stand = B.kit().box(3.66, 1.36, 0.1, 4.15, 3.3, 0.88, C.g3, { glow: 0.55, rot: [0, 0.06, 0] });
  for (const x of [3.0, 4.1, 5.0]) stand.box(0.07, 1.2, 0.07, x, 2.2, 0.75, C.grey);
  // "SPIP" in blocks by the gate
  stand.box(3.2, 0.1, 0.4, 0.3, 0.05, 3.1, C.g3, { glow: 0.5 });
  for (const [x, y] of B.SPIP_DOTS) stand.box(0.15, 0.15, 0.18, 0.3 + x * 0.163, 0.15 + y * 0.163, 3.1, C.white, { glow: 0.92 });
  spip.add(led, new THREE.Mesh(stand.build(), accentPaint));
  const art = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = new URL(`../assets/logo/${src}`, import.meta.url).href; });
  const paintBoards = (seal, logo) => {
    B.paintSpip(front.ctx, front.w, front.h, seal);
    const { ctx, w, h } = screenArt, sky = ctx.createLinearGradient(0, 0, w, 0);
    ["#26264a", "#3a1c4e", "#3a1230"].forEach((c, i) => sky.addColorStop(i / 2, c));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    if (logo) ctx.drawImage(logo, w * 0.07, h / 2 - w * 0.86 * 230 / 800 / 2, w * 0.86, w * 0.86 * 230 / 800);
    front.t.needsUpdate = screenArt.t.needsUpdate = true;
  };
  paintBoards();
  Promise.all([art("satit-logo.svg"), art("spip-hack-logo.svg")]).then((pair) => { paintBoards(...pair); wake(); });
  const onCampus = (x, z) => { const c = Math.cos(SPIP.turn), s = Math.sin(SPIP.turn); return [SPIP.x + (x * c + z * s) * SPIP.s, SPIP.z + (-x * s + z * c) * SPIP.s]; };

  /* ---------- Overhead wires: today they hang everywhere, Future Technology puts them underground ---------- */
  const inBlock = (x, z, pad = 0.05) => blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.dp / 2 + pad);
  const gateView = (x, z) => Math.abs(x - 13) < 5 && z > 14 && z < 17; // nothing tall in front of the school gate
  const free = (x, z) => bank(x, z) > 6 && Math.hypot(x, z) < 22.5 && !isKept(x, z, 0.1);
  const poles = [], wire = [];
  const tangled = () => Math.min(U.uRise.value, 1 - U.uTech.value);
  for (let n = -5; n <= 5; n++) for (const across of [true, false]) {
    if (across ? n === 1 : n % 2 === 0) continue; // the BTS runs above the street at n = 1
    let last = null;
    for (let t = -22; t <= 22; t += 2.2) {
      const x = across ? t : n * 4 + 0.6, z = across ? n * 4 + 0.6 : t;
      if (!free(x, z) || gateView(x, z)) { last = null; continue; }
      poles.push({ x, y: 0, z, ry: across ? 0 : Math.PI / 2, ...same(1), d: order(x, z) });
      if (last) for (let w = 0; w < (lite ? 4 : 7); w++) {
        const off = [-0.2, -0.1, 0, 0.1, 0.2, 0.05, -0.06][w], y = [1.4, 1.4, 1.42, 1.4, 1.4, 1.2, 1.08][w], sag = 0.06 + w * 0.035 + rand() * 0.12;
        for (let s = 0; s < 6; s++) for (const a of [s / 6, (s + 1) / 6]) {
          const y1 = y - 4 * a * (1 - a) * sag;
          wire.push(across ? last + (t - last) * a : x + off, y1, across ? z + off : last + (t - last) * a);
        }
      }
      last = t;
    }
  }
  pop(B.pole(), paint, poles, tangled, { grow: "up" });
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute("position", new THREE.Float32BufferAttribute(wire, 3));
  const wires = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: blend(C.ink, C.g1, 0.35), transparent: true }));
  scene.add(wires);

  /* ---------- Things that keep moving: one small instanced mesh each ---------- */
  const movers = [];
  function mover(geometry, material, n, level, place, colour) {
    const mesh = instanced(geometry, material, n, colour);
    movers.push((t) => {
      const lv = level();
      mesh.visible = lv > 0.01;
      if (!mesh.visible) return;
      for (let i = 0; i < n; i++) {
        e.set(0, 0, 0); s3.setScalar(1);
        place(i, t, p3, e, s3);
        s3.multiplyScalar(Math.max(smooth(lv), 1e-4));
        mesh.setMatrixAt(i, m4.compose(p3, q.setFromEuler(e), s3));
      }
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  const settled = () => clamp01(U.uRise.value * 3 - 2);

  // Traffic: crawls today, flows once Mobility is on
  let flow = 0;
  const lanes = [];
  for (let n = -5; n <= 5; n++) for (const across of [true, false]) {
    let from = null;
    for (let t = -22; t <= 22.01; t += 0.25) {
      const x = across ? t : n * 4, z = across ? n * 4 : t, ok = free(x, z) && t < 22 && !(across && Math.abs(z - BRIDGE_Z) < 1 && Math.abs(x - riverX(BRIDGE_Z)) < 10);
      if (ok && from === null) from = t;
      if (!ok && from !== null) { if (t - from > 5) for (const dir of [-1, 1]) lanes.push({ across, at: n * 4, from, len: t - from, dir, speed: between(0.75, 1.1) }); from = null; }
    }
  }
  const fleet = { taxi: [], tuk: [], bus: [] };
  lanes.forEach((lane) => {
    const n = Math.floor(lane.len / (lane.across ? 1.25 : 2.6) * (lite ? 0.6 : 1));
    for (let i = 0; i < n; i++) { const r = rand(); (r < 0.58 ? fleet.taxi : r < 0.9 ? fleet.tuk : fleet.bus).push({ lane, start: (i + rand() * 0.25) * lane.len / n }); }
  });
  const drive = (list) => (i, t, p, r, s) => {
    const { lane, start } = list[i], a = wrap(start + flow * lane.speed, lane.len), v = lane.dir > 0 ? lane.from + a : lane.from + lane.len - a, off = 0.26 * lane.dir;
    p.set(lane.across ? v : lane.at - off, 0.02, lane.across ? lane.at + off : v);
    r.set(0, lane.across ? (lane.dir > 0 ? 0 : Math.PI) : (lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
    s.setScalar(1.12 * smooth(clamp01(Math.min(a, lane.len - a) / 0.7)) + 1e-4);
  };
  const cars = [C.g2, C.g2, C.g2, blend(C.sage, C.yellow, 0.45), C.g3, C.white, C.g4, C.yellow];
  mover(B.taxi(), paint, fleet.taxi.length, settled, drive(fleet.taxi), (i) => cars[(i * 5) % cars.length]);
  mover(B.tukTuk(), paint, fleet.tuk.length, settled, drive(fleet.tuk), (i) => [0x2f55c8, C.g3, C.g4, C.sage][i % 4]);
  mover(B.bus(), paint, fleet.bus.length, settled, drive(fleet.bus), (i) => [C.g3, C.g4, C.g2][i % 3]);

  // People: students at SPIP in school colours, then everyone else
  const shirts = [blend(C.g3, C.ink, 0.35), C.white, blend(C.g3, C.ink, 0.35), C.white, C.g3], human = B.person();
  const students = Array.from({ length: lite ? 22 : 46 }, (_, i) => ({ x: between(-3.4, 4.6), z: between(2.0, 3.6) * (i % 4 ? 1 : 0.85), r: between(0.1, 0.5), v: between(0.25, 0.6) * (i % 2 ? 1 : -1) }));
  mover(human, paint, students.length, settled, (i, t, p, r, s) => {
    const a = students[i], turn = t * a.v + i * 2.1, [x, z] = onCampus(a.x + Math.cos(turn) * a.r, a.z + Math.sin(turn) * a.r * 0.5);
    p.set(x, 0.06 + Math.abs(Math.sin(t * 5 + i)) * 0.012, z); r.set(0, -turn, 0); s.setScalar(0.95);
  }, (i) => shirts[i % shirts.length]);
  const walkers = [];
  for (let i = 0; i < 900 && walkers.length < (lite ? 70 : 170); i++) {
    const across = rand() < 0.6, street = Math.round(between(-5, 5)) * 4 + (rand() < 0.5 ? -0.58 : 0.58), along = between(-21, 21), x = across ? along : street, z = across ? street : along;
    if (free(x, z) && !inBlock(x, z, 0.02)) walkers.push({ x, z, across, v: between(0.12, 0.3), r: between(0.3, 1.1) });
  }
  mover(human, paint, walkers.length, settled, (i, t, p, r, s) => {
    const a = walkers[i], sway = Math.sin(t * a.v + i) * a.r;
    p.set(a.x + (a.across ? sway : 0), 0.03 + Math.abs(Math.sin(t * 5 + i)) * 0.012, a.z + (a.across ? 0 : sway)); s.setScalar(0.95);
  }, (i) => bright[(i * 3) % bright.length]);

  // Street food: umbrellas along the pavements and a night market in front of SPIP
  const stalls = [];
  for (let i = 0; i < 500 && stalls.length < (lite ? 40 : 80); i++) {
    const x = between(-21, 21), z = Math.round(between(-5, 5)) * 4 + 0.6 * (rand() < 0.3 ? -1 : 1);
    if (free(x, z) && Math.abs(wrap(x + 2, 4) - 2) > 0.8 && !gateView(x, z) && !stalls.some((a) => Math.hypot(a.x - x, a.z - z) < 0.75)) stalls.push({ x, y: 0, z, ry: between(-0.3, 0.3), ...same(between(0.85, 1.1)), c: pick(bright), d: order(x, z) });
  }
  for (let a = 0; a < 8; a++) for (let b = 0; b < 3; b++) stalls.push({ x: 9.9 + a * 0.76, y: 0, z: 17.3 + b * 0.85, ry: 0, ...same(1.05), c: bright[(a + b * 3) % bright.length], d: 0.8 });
  pop(B.umbrella(), paint, stalls, rise, { spread: 0.7 });

  /* ---------- HEALTH: trees, palms, flowers, roof gardens, joggers ---------- */
  const clear = (x, z) => !isKept(x, z, 0.15) && !gateView(x, z) && Math.abs(z - RAIL_Z) > 0.8 && Math.abs(z - BRIDGE_Z) > 0.9;
  const trees = [], palms = [], flowers = [];
  const plant = (x, y, z, s) => trees.push({ x, y, z, s, d: order(x, z), ry: rand() * 6, c: blend(blend(0x4f9d86, C.cyan, rand() * 0.22), C.ink, rand() * 0.3) });
  for (let z = -23; z < 23; z += 0.62) for (const side of [-1, 1]) {
    const zz = z + between(-0.3, 0.3), x = riverX(zz) + side * between(4.85, 5.5);
    if (Math.abs(zz - RAIL_Z) < 0.8 || Math.abs(zz - BRIDGE_Z) < 0.9 || Math.hypot(x, zz) > 24) continue;
    if (rand() < 0.3) palms.push({ x, y: 0, z: zz, ry: rand() * 6, ...same(between(0.75, 1.05)), d: order(x, zz) }); else plant(x, 0, zz, between(0.6, 1.05));
    for (let n = 0; n < 2; n++) flowers.push({ x: riverX(zz) + side * between(3.55, 3.85), y: 0, z: zz + between(-0.25, 0.25), ry: rand() * 6, ...same(between(0.13, 0.22)), c: pick([C.g2, C.g2, C.g3, C.yellow, C.sage]), d: order(x, zz) });
  }
  for (let i = 0; i < 420; i++) {
    const across = rand() < 0.5, street = Math.round(between(-5, 5)) * 4 + (rand() < 0.5 ? -0.62 : 0.62), along = between(-22, 22), x = across ? along : street, z = across ? street : along;
    if (Math.hypot(x, z) < 23 && bank(x, z) > 5.9 && clear(x, z) && !inBlock(x, z, 0.02) && !stalls.some((a) => Math.hypot(a.x - x, a.z - z) < 0.4)) plant(x, 0, z, between(0.36, 0.56));
  }
  const gardens = roofs.filter((_, i) => i % 3 === 0), solar = roofs.filter((_, i) => i % 3);
  gardens.forEach((b) => { for (let n = 0; n < (b.kind === SHOP ? 2 : 6); n++) plant(b.x + between(-0.34, 0.34) * b.w, b.h, b.z + between(-0.36, 0.36) * b.dp, between(0.26, 0.42)); });
  for (const [x, z, s] of [[-2.9, 3.9, 0.9], [3.4, 3.8, 0.6], [4.7, 2.9, 0.9], [-3.9, 1.2, 0.8]]) { const [a, b] = onCampus(x, z); plant(a, 0, b, s); }
  const crown = new THREE.IcosahedronGeometry(0.5, 1);
  { // lumpy, so trees do not look like balls
    const a = crown.attributes.position;
    for (let i = 0; i < a.count; i++) { const n = 1 + 0.16 * Math.sin(a.getX(i) * 13 + a.getY(i) * 9) * Math.cos(a.getZ(i) * 11); a.setXYZ(i, a.getX(i) * n, a.getY(i) * n + 1.05, a.getZ(i) * n); }
    crown.computeVertexNormals();
  }
  pop(crown, paintBox(0.1, accentPaint), trees.map((t) => ({ ...t, sx: t.s, sy: t.s * 1.15, sz: t.s })), health);
  pop(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 5).translate(0, 0.35, 0), new THREE.MeshBasicMaterial({ color: C.bronze }), trees.map(({ c, ...t }) => ({ ...t, sx: t.s, sy: t.s, sz: t.s })), health);
  pop(B.palm(), accentPaint, palms, health);
  pop(new THREE.IcosahedronGeometry(1, 0), paintBox(0.35, accentPaint), flowers, health);
  const gate = [[-3.7, 3.3, 1.25], [-3.3, 2.7, 0.95], [5.0, 3.5, 1.2], [1.95, 3.35, 0.9]].map(([x, z, s]) => { const [a, b] = onCampus(x, z); return { x: a, y: 0, z: b, ry: x, ...same(s), d: 0.5 }; });
  pop(B.palm(), accentPaint, gate, rise); // the palms from the SPIP Hack poster are always there
  const loopZ = (v) => wrap(v + 22, 44) - 22;
  mover(human, accentPaint, 40, health, (i, t, p, r, s) => {
    const side = i % 2 ? 1 : -1, z = loopZ(i * 4.1 + side * t * (0.7 + (i % 5) * 0.12));
    p.set(riverX(z) + side * (4.35 + (i % 3 - 1) * 0.18), 0.02 + Math.abs(Math.sin(t * 6 + i)) * 0.06, z); s.setScalar(1.15);
  }, (i) => bright[i % bright.length]);

  /* ---------- SUSTAINABILITY: solar roofs, wind turbines, lotus, no more smog ---------- */
  const panels = [];
  solar.forEach((b) => {
    const nx = Math.max(1, Math.floor((b.w - 0.1) / 0.55)), nz = Math.max(1, Math.floor((b.dp - 0.2) / 0.5));
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) panels.push({ x: b.x + (a - (nx - 1) / 2) * 0.55, y: b.h + 0.14, z: b.z + (c - (nz - 1) / 2) * 0.48, sx: 0.5, sy: 0.04, sz: 0.4, rx: 0.42, d: order(b.x, b.z) });
  });
  pop(box, shader(
    "varying vec3 vL; varying vec3 vW; void main(){ vL=position; vec4 w=instanceMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*w; }",
    `varying vec3 vL; varying vec3 vW;
    void main(){ vec2 b=0.5-abs(vL.xz); vec2 g=abs(fract(vL.xz*vec2(4.0,3.0))-0.5);
      float line=max(1.0-smoothstep(0.03,0.09,min(b.x,b.y)),step(0.44,max(g.x,g.y))*0.4);
      float glint=smoothstep(0.93,1.0,sin((vW.x+vW.z)*0.35-uTime*0.9));
      gl_FragColor=vec4(air(mix(mix(c_g1,c_night,0.25),c_cyan,line)+c_yellow*glint*0.5,vW,0.5),1.0); }`), panels, green);
  const spots = [[-22, -9], [-19, -16], [-12, -21], [8, -23], [17, -19], [23, -11]];
  const pale = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: C.g1, emissiveIntensity: 0.5 });
  pop(new THREE.CylinderGeometry(0.07, 0.15, 1, 8).translate(0, 0.5, 0), pale, spots.map(([x, z], i) => ({ x, y: 0, z, sx: 1, sy: 7.2, sz: 1, d: i / 6 })), green, { grow: "up", spread: 0.4 });
  mover(new THREE.CylinderGeometry(0.02, 0.13, 2.5, 4).scale(1, 1, 0.35).translate(0, 1.32, 0), pale, spots.length * 3, () => clamp01(U.uGreen.value * 2 - 1), (i, t, p, r) => {
    const [x, z] = spots[Math.floor(i / 3)];
    p.set(x, 7.2, z + 0.22); r.set(0, 0, (i % 3) * 2.0944 + t * 1.5 + Math.floor(i / 3));
  });
  const lotus = [];
  for (let i = 0; i < 110; i++) { const z = between(-20, 20), side = rand() < 0.5 ? -1 : 1; lotus.push({ x: riverX(z) + side * between(2.35, 3.1), y: 0.02, z, ry: rand() * 6, ...same(between(0.1, 0.2)), d: order(0, z) }); }
  const pad = B.kit().tube(1, 1, 0.12, 0, 0, 0, C.sage, { n: 8, glow: 0.2 }).add(new THREE.ConeGeometry(0.42, 0.7, 6), C.g2, { at: [0.2, 0.42, 0], glow: 0.55 }).build();
  pop(pad, accentPaint, lotus, green);

  const puff = document.createElement("canvas");
  puff.width = puff.height = 64;
  const ctx = puff.getContext("2d"), soft = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, "rgba(255,255,255,1)"); soft.addColorStop(0.5, "rgba(255,255,255,.42)"); soft.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = soft; ctx.fillRect(0, 0, 64, 64);
  const puffMap = new THREE.CanvasTexture(puff);
  const smog = Array.from({ length: 9 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffMap, color: C.bronze, transparent: true, depthWrite: false }));
    s.position.set(between(-18, 18), between(3, 6.5), between(-16, 3));
    s.scale.set(between(15, 24), between(4.5, 7.5), 1);
    s.userData = { x: s.position.x, i };
    scene.add(s);
    return s;
  });

  /* ---------- MOBILITY: the BTS with its station, express boats, faster streets ---------- */
  const railMat = new THREE.MeshLambertMaterial({ color: blend(C.g1, C.grey, 0.3) });
  const posts = [], deck = [];
  for (let x = -24; x <= 24; x += 3) if (Math.abs(x - STATION_X) > 2.4 && bank(x, RAIL_Z) > 3.4) posts.push({ x, y: 0, z: RAIL_Z, sx: 0.24, sy: 2.1, sz: 0.24, d: (x + 24) / 48 }, { x, y: 2.05, z: RAIL_Z, sx: 0.3, sy: 0.25, sz: 0.95, d: (x + 24) / 48 });
  for (let x = -25; x < 25; x += 2) deck.push({ x: x + 1, y: 2.3, z: RAIL_Z, sx: 2, sy: 0.2, sz: 0.95, d: (x + 25) / 50 });
  pop(box, railMat, posts, move, { grow: "up" });
  pop(box, railMat, deck, move);
  pop(box, new THREE.MeshBasicMaterial({ color: C.cyan }), deck.flatMap((d) => [-0.46, 0.46].map((o) => ({ ...d, z: RAIL_Z + o, y: 2.48, sy: 0.06, sz: 0.04 }))), move);
  pop(box, new THREE.MeshBasicMaterial({ color: C.grey }), deck.flatMap((d) => [-0.31, -0.11, 0.11, 0.31].map((o) => ({ ...d, z: RAIL_Z + o, y: 2.5, sy: 0.03, sz: 0.025 }))), move);
  pop(B.btsStation(), accentPaint, [{ x: STATION_X, y: 0, z: RAIL_Z, ...same(1), d: 0.62 }], move, { spread: 0.7 });
  const carMat = shader(
    "varying vec3 vL; varying vec3 vN; void main(){ vL=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0); }",
    `varying vec3 vL; varying vec3 vN; void main(){ vec3 col=vec3(0.96);
      if(abs(vN.z)>0.5){ float x=fract((vL.x+0.5)*4.0), door=step(0.4,x)*step(x,0.6);
        col=mix(vec3(0.95),c_g3,step(vL.y,0.2)); col=mix(col,c_g1,step(0.2,vL.y)*step(vL.y,0.27));
        col=mix(col,c_yellow,step(0.42,vL.y)*step(vL.y,0.78)*step(0.12,x)*step(x,0.88)*(1.0-door)); col=mix(col,mix(c_yellow,c_sand,0.5),door*step(0.12,vL.y)*step(vL.y,0.82)*step(0.04,abs(x-0.5))); }
      else if(vN.y<0.5) col=mix(c_g3,c_night,step(0.4,vL.y)*step(vL.y,0.8));
      else col=mix(vec3(0.85),c_g1,step(0.3,abs(vL.x))*0.5);
      gl_FragColor=vec4(col,1.0); }`);
  mover(box, carMat, 8, () => clamp01(U.uMove.value * 2 - 1), (i, t, p, r, s) => {
    const train = i < 4 ? 0 : 1, dir = train ? -1 : 1, run = wrap(t * 4.2 + train * 31, 62) - 31, x = dir * (run - (i % 4) * 2.15);
    p.set(x, 2.52, RAIL_Z + (train ? -0.21 : 0.21));
    const fade = smooth(clamp01((25 - Math.abs(x)) / 2));
    s.set(2.08 * fade + 1e-4, 0.7 * fade + 1e-4, 0.36);
  });
  const sail = (gap, speed, lane, size) => (i, t, p, r, s) => {
    const dir = i % 2 ? 1 : -1, z = loopZ(i * gap + dir * (t * speed + flow * 0.4) + lane * 9);
    p.set(riverX(z) + dir * lane + 0.12, Math.sin(t * 1.6 + i) * 0.015, z);
    r.set(0, Math.atan(0.6 * Math.cos(z * 0.1)) + (dir > 0 ? 0 : Math.PI), 0);
    s.setScalar(size * smooth(clamp01((21.5 - Math.abs(z)) / 2)) + 1e-4);
  };
  mover(B.longTail(), paint, 5, settled, sail(8.6, 0.45, 1.75, 0.95));
  mover(B.barge(), paint, 2, settled, sail(20, 0.16, 0.45, 0.85));
  mover(B.expressBoat(), accentPaint, 4, move, sail(11.3, 1.2, 1.1, 0.95));

  /* ---------- FUTURE TECH: data links, drones, beacon ---------- */
  const beacon = new THREE.Vector3(TOWER.x, TOWER_H, TOWER.z), glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const hub = new THREE.Vector3(...((p) => [p[0], 6.1 * SPIP.s, p[1]])(onCampus(3.0, -1.6)));
  const ends = tops.sort((a, b) => b.h - a.h).slice(0, 9).map((b) => new THREE.Vector3(b.x, b.h, b.z));
  const arcs = [...ends.map((t) => [beacon, t]), [hub, beacon], [hub, new THREE.Vector3(TEMPLE.x, 9.2, TEMPLE.z)], ...ends.slice(0, 3).map((t) => [hub, t])];
  const arcPos = [], arcUv = [];
  arcs.forEach(([a, b]) => {
    const mid = a.clone().add(b).multiplyScalar(0.5); mid.y = Math.max(a.y, b.y) + a.distanceTo(b) * 0.2;
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 32, 0.045, 5).toNonIndexed();
    for (const v of g.attributes.position.array) arcPos.push(v);
    for (const v of g.attributes.uv.array) arcUv.push(v);
  });
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute("position", new THREE.Float32BufferAttribute(arcPos, 3)); arcGeo.setAttribute("uv", new THREE.Float32BufferAttribute(arcUv, 2));
  const links = new THREE.Mesh(arcGeo, shader(
    "varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying float vU; void main(){ float dash=smoothstep(0.72,1.0,fract(vU*3.0-uTime*0.45)); float drawn=step(vU,uTech*1.05);
      gl_FragColor=vec4(mix(c_g2,c_cyan,dash),(0.28+0.72*dash)*drawn*uTech); }`, glow));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.25, 9, 20, 1, true).translate(0, 4.5, 0), shader(
    "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    "varying vec2 vU; void main(){ float s=0.55+0.45*sin(vU.y*46.0-uTime*4.0); gl_FragColor=vec4(c_cyan,(1.0-vU.y)*(1.0-vU.y)*0.6*s*uTech); }", { ...glow, side: THREE.DoubleSide }));
  beam.position.copy(beacon);
  scene.add(links, beam);
  // Drones patrol the city. When all four subthemes are on, they spell SPIP in the sky.
  let narrow = false;
  const dots = B.SPIP_DOTS, home = 0.16;
  const orbit = (i, t, p, r, s) => {
    const a = i * 2.39996 + t * (i % 2 ? 0.2 : -0.16), rad = 5 + (i * 3.7) % 13, show = smooth(clamp01(U.uAll.value * 1.5 - (i % 9) / 18));
    p.set(Math.cos(a) * rad + 2, 8.6 + (i % 5) * 0.85 + Math.sin(t * 1.4 + i) * 0.25, Math.sin(a) * rad * 0.8 - 2);
    r.set(0, a * (1 - show), 0);
    if (i >= 16) s.setScalar(show + 1e-4);
    if (!show) return;
    const [dx, dy] = dots[i % dots.length], gap = narrow ? 0.4 : 0.52, cx = narrow ? -7.2 : -15.5, cy = narrow ? 14.6 : 11.7;
    p.lerp(spot.set(cx + dx * gap * Math.cos(home), cy + dy * gap + Math.sin(t * 1.2 + dx * 0.4) * 0.06, -2 - dx * gap * Math.sin(home)), show);
    s.multiplyScalar(1 - show * (narrow ? 0.45 : 0.2));
  };
  const spot = new THREE.Vector3();
  mover(new THREE.OctahedronGeometry(0.2).scale(1.5, 0.6, 1.5), new THREE.MeshBasicMaterial({ color: C.cyan }), dots.length, tech, (i, t, p, r, s) => { orbit(i, t, p, r, s); s.y *= 1 + 1.6 * smooth(U.uAll.value); });
  mover(new THREE.TorusGeometry(0.42, 0.035, 5, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.yellow }), 16, () => U.uTech.value * (1 - U.uAll.value), orbit);

  /* ---------- The striped sun: it climbs a little with every idea ---------- */
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader(
    "varying vec2 vU; void main(){ vU=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    `varying vec2 vU; void main(){ float r=length(vU); float fw=fwidth(r); float a=1.0-smoothstep(1.0-fw*1.5,1.0,r);
      float y=vU.y*0.5+0.5;
      vec3 col=y>0.6?mix(c_sand,c_yellow,(y-0.6)/0.4):(y>0.3?mix(c_g4,c_sand,(y-0.3)/0.3):mix(c_g2,c_g4,y/0.3));
      float k=(0.7-y)*11.0; if(k>0.0&&fract(k)<0.16+k*0.055) a=0.0; // poster stripes
      gl_FragColor=vec4(twilight(col,0.45+0.55*uBloom),a*smoothstep(0.0,0.6,uRise)); }`, { transparent: true, depthWrite: false }));
  sun.renderOrder = -1;
  camera.add(sun);

  /* ---------- Easter eggs: sunglasses for the sun, lanterns and krathongs from Wat Arun ---------- */
  const shades = new THREE.Group(), flat = (c) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
  for (const s of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), flat(C.ink)), shine = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.22), flat(C.cyan));
    lens.scale.y = 0.72; lens.position.x = s * 0.33; shine.rotation.z = -0.6; shine.position.x = s * 0.33 - 0.06;
    shades.add(lens, shine);
  }
  const nose = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.07), flat(C.ink));
  nose.position.y = 0.11; shades.add(nose);
  shades.position.set(0, 0.42, 0.01);
  shades.children.forEach((c) => { c.renderOrder = -0.5; });
  shades.visible = false; sun.add(shades);
  const egg = { lanterns: { value: 0 }, want: 0 }, wish = () => egg.lanterns.value;
  mover(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 8), new THREE.MeshBasicMaterial({ color: C.sand }), 60, wish, (i, t, p, r, s) => {
    const up = (t * (0.5 + (i % 5) * 0.09) + i * 2.31) % 15;
    p.set(TEMPLE.x + Math.sin(i * 2.4) * (1.5 + up * 0.7) + Math.sin(t * 0.5 + i) * 0.4, 2 + up, TEMPLE.z + Math.cos(i * 2.4) * (1.5 + up * 0.5));
    s.setScalar(Math.min(1, (15 - up) / 3));
  });
  const krathong = B.kit().tube(0.13, 0.17, 0.07, 0, 0, 0, C.sage, { n: 8, glow: 0.3 }).tube(0.09, 0.05, 0.08, 0, 0.07, 0, C.g2, { n: 6, glow: 0.7 }).box(0.03, 0.14, 0.03, 0, 0.12, 0, C.yellow, { glow: 1 }).build();
  mover(krathong, accentPaint, 70, wish, (i, t, p) => { const z = loopZ(i * 2.7 + t * 0.35); p.set(riverX(z) + Math.sin(i * 5.3) * 2.7, 0.03, z); });

  /* ---------- Camera, input, size ---------- */
  /* Clicks: what is under the pointer? Each landmark has boxes that follow its shape [x, x, y, y, z, z];
     ordinary buildings block what is behind them. */
  const solid = (id, ...sizes) => sizes.map(([a, b, c, d, f, g]) => ({ id, box: new THREE.Box3(new THREE.Vector3(a, c, f), new THREE.Vector3(b, d, g)) }));
  const targets = [
    ...solid("spip", [10.5, 17.3, 0, 4.3, 8.2, 12.1], [10.5, 11.5, 4.2, 5.7, 10.2, 11], [14.6, 16.1, 0, 6.1, 8.2, 9.5], [14.8, 18.1, 2.9, 4.2, 10.9, 11.3], [11.5, 14.4, 0, 1, 12.9, 13.3]),
    ...solid("arun", [-10.4, -3.6, 0, 1.6, 6.6, 13.4], [-8.4, -5.6, 1.6, 4.4, 8.6, 11.4], [-7.9, -6.1, 4.4, 8.9, 9.1, 10.9], [-10.9, -5.5, 0, 2.1, 15.2, 17.4]),
    ...solid("mount", [-19.6, -14.2, 0, 1.4, 5.9, 11.4], [-19, -15.2, 1.4, 2.7, 6.8, 10.6], [-18, -16, 2.7, 5.5, 7.7, 9.7]),
    ...solid("swing", [-13.9, -11.9, 0, 3.5, 13.3, 15.2]),
    ...solid("elephant", [-20.6, -15.1, 0, 5.1, -3.7, -2.2]),
    ...solid("maha", [TOWER.x - 1.15, TOWER.x + 1.15, 0, TOWER_H, TOWER.z - 1.15, TOWER.z + 1.15]),
    ...solid("baiyoke", [4.7, 7.3, 0, 13.5, -15.2, -12.8]),
    ...solid("bridge", [-12.1, -10.9, 0, 8.9, -8.6, -7.4], [-11, -7, 1, 6.2, -8.6, -7.4], [-7, -3, 1, 4, -8.6, -7.4], [-15.3, 1.7, 0.9, 2.2, -8.6, -7.4]),
    ...blocks.map((b) => solid(null, [b.x - b.w / 2, b.x + b.w / 2, 0, b.h, b.z - b.dp / 2, b.z + b.dp / 2])[0]),
  ];
  // Where each name tag points
  const peaks = { spip: [13.6, 5.3, 10.4], arun: [TEMPLE.x, 8.9, TEMPLE.z], mount: [-17, 5.6, 8.7], swing: [-12.9, 3.6, 14.2], elephant: [-18, 5.1, -3], maha: [TOWER.x, TOWER_H, TOWER.z], baiyoke: [6, 12, -14], bridge: [-11.5, 8.9, BRIDGE_Z] };
  const caster = new THREE.Raycaster(), at = new THREE.Vector2(), hitPoint = new THREE.Vector3(), wide = new THREE.Box3();
  const openSky = (ray) => !(ray.direction.y < 0 && Math.hypot(ray.origin.x - ray.direction.x * ray.origin.y / ray.direction.y, ray.origin.z - ray.direction.z * ray.origin.y / ray.direction.y) < 27);
  const aim = (x, y) => { caster.setFromCamera(at.set(x, y), camera); return caster.ray; };
  const glasses = () => { shades.getWorldPosition(spot).project(camera); return openSky(aim(spot.x, spot.y)); }; // is the sun high enough to wear them?
  function under(ev) {
    const area = canvas.getBoundingClientRect(), x = (ev.clientX - area.left) / area.width * 2 - 1, y = 1 - (ev.clientY - area.top) / area.height * 2;
    const ray = aim(x, y), extra = ev.pointerType === "touch" ? 0.4 : 0.08; // fingers get a little more room
    let best = Infinity, id = null, blocked = false;
    for (const t of targets) {
      if (!ray.intersectBox(t.id ? wide.copy(t.box).expandByScalar(extra) : t.box, hitPoint)) continue;
      const d = hitPoint.distanceTo(ray.origin);
      if (d < best) { best = d; id = t.id; blocked = true; }
    }
    if (blocked || !openSky(ray)) return id;
    sun.getWorldPosition(spot).project(camera);
    const half = Math.tan(camera.fov * Math.PI / 360) * 130; // the sun stands 130 away from the camera
    return Math.hypot((x - spot.x) * half * camera.aspect, (y - spot.y) * half) < sun.scale.y && glasses() ? "sun" : null;
  }
  // One landmark at a time shows its name. Wat Arun also releases lanterns, and the sun puts on sunglasses.
  let picked = null, tagW = 0, tagH = 0;
  function choose(id) {
    picked = id;
    egg.want = id === "arun" ? 1 : 0;
    shades.visible = id === "sun";
    onPlace(id);
    if (tag && id) { tagW = tag.offsetWidth; tagH = tag.offsetHeight; }
    wake();
  }
  function placeTag() {
    if (!tag || !picked) return;
    if (picked === "sun") { if (!glasses()) { choose(null); return; } spot.set(0, 0.95, 0); sun.localToWorld(spot); } else spot.set(...peaks[picked]);
    spot.project(camera);
    const w = canvas.clientWidth, h = canvas.clientHeight, x = (spot.x + 1) / 2 * w, y = (1 - spot.y) / 2 * h, left = Math.min(Math.max(x, tagW / 2 + 8), w - tagW / 2 - 8);
    tag.style.opacity = spot.z < 1 && x > 0 && x < w && y < h ? 1 : 0;
    tag.style.setProperty("--tip", `${Math.max(-tagW / 2 + 18, Math.min(tagW / 2 - 18, x - left))}px`);
    tag.style.transform = `translate(${left - tagW / 2}px, ${Math.max(56, y - tagH - 12)}px)`;
  }

  let drag = 0, dragTo = 0, held = null;
  canvas.addEventListener("pointerdown", (ev) => {
    if (!ev.isPrimary || ev.button) return;
    held = { x: ev.clientX, y: ev.clientY, from: dragTo, moving: false };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener("pointermove", (ev) => {
    if (!held) { if (ev.pointerType === "mouse") canvas.style.cursor = under(ev) ? "pointer" : ""; return; }
    // A shaky click is still a click: the city turns only after a clear pull
    if (!held.moving) { if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < 7) return; held.moving = true; held.x = ev.clientX; canvas.style.cursor = ""; }
    dragTo = held.from - (ev.clientX - held.x) * 0.006;
    if (away) dragTo = Math.max(-0.7, Math.min(0.7, dragTo)); // stay in front of the school
    wake();
  });
  canvas.addEventListener("pointerup", (ev) => {
    if (held && !held.moving) { const id = under(ev); choose(id === picked ? null : id); }
  });
  for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, () => { held = null; });

  let ratio = Math.min(window.devicePixelRatio || 1, 2);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = camera.aspect < 1.25;
    camera.updateProjectionMatrix();
    wake();
  }

  /* ---------- Frame loop: only runs while visible and moving ---------- */
  const want = { health: 0, green: 0, move: 0, tech: 0 };
  const level = { health: U.uHealth, green: U.uGreen, move: U.uMove, tech: U.uTech };
  const trip = { value: 0 }, look = new THREE.Vector3();
  let away = 0, clock = 0, last = 0, frame = 0, seen = false, paused = false, dead = false, slow = 0, counted = 0;
  const step = (u, to, amount) => { u.value = to > u.value ? Math.min(to, u.value + amount) : Math.max(to, u.value - amount); return u.value !== to; };

  function draw(now) {
    frame = 0;
    if (dead || !seen || document.hidden) { last = 0; return; }
    const raw = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(raw, 0.06), jump = calm.matches ? 1 : 0;
    last = now;
    if (!paused && !jump) { clock += dt; flow += dt * (0.16 + 1.25 * U.uMove.value); }
    U.uTime.value = clock;

    const on = IDEAS.reduce((n, id) => n + want[id], 0);
    let busy = step(U.uRise, 1, jump || dt / 1.9);
    for (const id of IDEAS) busy = step(level[id], want[id], jump || dt / 1.7) || busy;
    // Follow the actual growth animation, including reversals and reduced motion.
    U.uBloom.value = (smooth(health()) + smooth(green()) + smooth(move()) + smooth(tech())) / IDEAS.length;
    busy = step(U.uSun, on / 4, jump || dt / 2.4) || busy;
    busy = step(U.uAll, on === 4 ? 1 : 0, jump || dt / 2.6) || busy;
    busy = step(egg.lanterns, egg.want, jump || dt / 1.5) || busy;
    busy = step(trip, away, jump || dt / 1.8) || busy;
    if (Math.abs(dragTo - drag) > 0.0005) { drag += (dragTo - drag) * (jump || 1 - Math.exp(-dt * 9)); busy = true; }

    pops.forEach((f) => f());
    movers.forEach((f) => f(clock));
    landmarks.scale.y = Math.max(0.001, spring(clamp01(U.uRise.value * 1.6 - 0.6)));
    lineMats.forEach((mat) => { mat.opacity = 0.5 + 0.4 * U.uSun.value; });
    wires.material.opacity = 0.9 * clamp01(tangled() * 3 - 2); wires.visible = wires.material.opacity > 0.01;
    links.visible = beam.visible = U.uTech.value > 0;
    smog.forEach((s) => {
      s.material.opacity = 0.24 * (1 - U.uGreen.value) * U.uRise.value * (1 - trip.value * 0.8);
      s.visible = s.material.opacity > 0.004;
      s.position.x = s.userData.x + Math.sin(clock * 0.12 + s.userData.i * 1.7) * 2.4;
    });

    // Home shows the whole city; a visit flies down to the campus gate
    const f = smooth(trip.value), go = (a, b) => a + (b - a) * f;
    const turn = go(home + Math.sin(clock * 0.11) * 0.2, -0.16 + Math.sin(clock * 0.14) * 0.12) + drag, tilt = go(0.3, 0.2), dist = go(narrow ? 62 : 48, narrow ? 25 : 16.5);
    look.set(go(narrow ? 2.1 : 0.4, SPIP.x + 0.75), go(narrow ? 4.2 : 3.1, 2.75), go(narrow ? 0 : 1.6, SPIP.z + 0.6));
    camera.position.set(look.x + Math.sin(turn) * Math.cos(tilt) * dist, look.y + Math.sin(tilt) * dist, look.z + Math.cos(turn) * Math.cos(tilt) * dist);
    camera.lookAt(look);
    sun.scale.setScalar(narrow ? 13 : 17);
    sun.position.set(0, (narrow ? -7 : -8) + smooth(U.uSun.value) * (narrow ? 20 : 21) + f * 6, -130);

    renderer.render(scene, camera);
    placeTag();

    // Under about 25 frames a second: lower the resolution instead of stuttering
    if (raw < 0.25 && ++counted > 20) {
      slow = Math.max(0, slow + (raw > 0.04 ? 1 : -0.5));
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
    visit(on) { away = on ? 1 : 0; dragTo = drag = 0; choose(null); },
    pause(on) { paused = on; wake(); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio, blocks: blocks.length, drones: dots.length }),
  };
}
