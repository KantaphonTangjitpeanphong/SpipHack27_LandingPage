/* Design 3, "Ideas in light": thousands of glowing dots that gather into
   a different picture for each subtheme, and scatter away from the pointer. */
import { createStage, C } from "./city-lab-stage.js";

const W = 240, H = 150; // size of the small drawings the dots copy
const DRAW = {
  start(g) { // skyline and sun
    g.beginPath(); g.arc(120, 72, 42, Math.PI, 0); g.fill();
    [[14, 60], [34, 84], [52, 46], [72, 96], [92, 70], [140, 78], [158, 104], [178, 56], [196, 88], [214, 40]].forEach(([x, h]) => g.fillRect(x, 142 - h, 14, h));
    g.fillRect(8, 143, 226, 3);
    g.globalCompositeOperation = "destination-out"; for (let y = 50; y < 74; y += 8) g.fillRect(74, y, 92, 2.5);
  },
  health(g) { // heart with a pulse line
    g.beginPath(); g.moveTo(120, 48); g.bezierCurveTo(112, 6, 46, 8, 52, 62); g.bezierCurveTo(56, 98, 104, 122, 120, 144); g.bezierCurveTo(136, 122, 184, 98, 188, 62); g.bezierCurveTo(194, 8, 128, 6, 120, 48); g.fill();
    g.globalCompositeOperation = "destination-out"; g.lineWidth = 6; g.lineJoin = "round"; g.beginPath(); [[46, 74], [92, 74], [103, 54], [118, 98], [131, 62], [139, 74], [194, 74]].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
  },
  green(g) { // leaf
    g.beginPath(); g.moveTo(66, 134); g.bezierCurveTo(48, 60, 104, 14, 192, 12); g.bezierCurveTo(196, 92, 150, 140, 66, 134); g.fill();
    g.globalCompositeOperation = "destination-out"; g.lineWidth = 5; g.beginPath(); g.moveTo(66, 134); g.quadraticCurveTo(112, 74, 176, 28);
    [[96, 99, 90, 66], [122, 74, 120, 42], [106, 90, 142, 98], [134, 63, 168, 66]].forEach(([a, b, c, d]) => { g.moveTo(a, b); g.lineTo(c, d); }); g.stroke();
    g.globalCompositeOperation = "source-over"; g.beginPath(); g.moveTo(68, 132); g.lineTo(48, 148); g.stroke();
  },
  move(g) { // elevated train
    g.beginPath(); g.roundRect(14, 40, 212, 62, [14, 40, 8, 8]); g.fill(); g.fillRect(4, 112, 232, 6); [40, 116, 192].forEach((x) => g.fillRect(x, 118, 10, 30));
    g.globalCompositeOperation = "destination-out"; [28, 62, 130, 164].forEach((x) => g.fillRect(x, 52, 26, 20)); g.fillRect(98, 52, 22, 44); g.beginPath(); g.moveTo(198, 52); g.lineTo(211, 52); g.lineTo(221, 73); g.lineTo(198, 73); g.fill(); g.fillRect(14, 84, 80, 3); g.fillRect(124, 84, 102, 3);
    g.globalCompositeOperation = "source-over"; g.fillRect(108, 52, 2, 44);
  },
  tech(g) { // computer chip
    g.beginPath(); g.roundRect(76, 32, 88, 88, 10); g.fill(); for (let i = 0; i < 5; i++) { const p = 41 + i * 16; g.fillRect(54, p, 18, 6); g.fillRect(168, p, 18, 6); g.fillRect(p + 44, 10, 6, 18); g.fillRect(p + 44, 124, 6, 18); }
    g.globalCompositeOperation = "destination-out"; g.lineWidth = 4; g.strokeRect(92, 48, 56, 56);
    g.beginPath(); g.moveTo(125, 56); g.lineTo(108, 80); g.lineTo(119, 80); g.lineTo(114, 97); g.lineTo(133, 71); g.lineTo(121, 71); g.closePath(); g.fill();
  },
  you(g) { g.font = "800 92px Kanit, sans-serif"; g.textAlign = "center"; g.fillText("YOU", 120, 108); g.fillRect(48, 122, 144, 5); },
};
const TINT = { start: [C.g2, C.yellow], health: [C.g2, C.g3], green: [C.sage, C.cyan], move: [C.g4, C.yellow], tech: [C.g2, C.cyan], you: [C.g4, C.yellow] };

export function createLights(canvas, { calm, onLost, onEgg }) {
  const N = Math.min(innerWidth, innerHeight) < 700 ? 6500 : 11000;
  let mix = 1, shown = "start", taps = [];
  const S = createStage(canvas, {
    calm, onLost, fov: 32, frame,
    layout(cam, aspect) { cam.position.set(0, 0, Math.max(22, 27 / aspect)); u.uSize.value = canvas.clientHeight * Math.min(devicePixelRatio || 1, 1.75) * 0.36; },
    tap() {
      const now = performance.now(); taps = [...taps.filter((x) => now - x < 2500), now];
      if (taps.length >= 5) { taps = []; show("you"); onEgg("you"); }
    },
  });
  const { THREE, scene } = S;
  const u = { uTime: { value: 0 }, uMix: { value: 1 }, uSize: { value: 200 }, uPoint: { value: new THREE.Vector2(99, 99) }, uA: { value: new THREE.Color(TINT.start[0]) }, uB: { value: new THREE.Color(TINT.start[1]) } };

  const cache = {};
  function sample(name) {
    if (cache[name]) return cache[name];
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.fillStyle = g.strokeStyle = "#fff"; DRAW[name](g);
    const px = g.getImageData(0, 0, W, H).data, on = [];
    for (let i = 0; i < W * H; i++) if (px[i * 4 + 3] > 120) on.push(i);
    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const p = on[Math.floor(Math.random() * on.length)];
      out[i * 3] = ((p % W) + Math.random() - W / 2) * 0.072; out[i * 3 + 1] = (H / 2 - Math.floor(p / W) - Math.random()) * 0.072; out[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
      if (i % 14 === 0) { const a = Math.random() * 6.283, r = 9 + Math.random() * 9; out[i * 3] = Math.cos(a) * r * 1.3; out[i * 3 + 1] = Math.sin(a) * r * 0.6; out[i * 3 + 2] = -4 + Math.random() * 6; }
    }
    return (cache[name] = out);
  }
  const geo = new THREE.BufferGeometry(), first = sample("start");
  geo.setAttribute("position", new THREE.BufferAttribute(first.slice(), 3));
  geo.setAttribute("aTo", new THREE.BufferAttribute(first.slice(), 3));
  geo.setAttribute("aR", new THREE.BufferAttribute(Float32Array.from({ length: N }, Math.random), 1));
  const dots = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aTo; attribute float aR; uniform float uTime,uMix,uSize; uniform vec2 uPoint; varying float vR,vY;
      void main(){ float k=clamp(uMix*1.6-aR*0.6,0.0,1.0); k=k*k*(3.0-2.0*k); vec3 p=mix(position,aTo,k); float fly=sin(k*3.14159);
        p+=fly*vec3(sin(aR*91.0),cos(aR*57.0),sin(aR*33.0))*3.2; p+=0.06*vec3(sin(uTime*1.3+aR*40.0),cos(uTime*1.1+aR*70.0),0.0);
        vec4 w=modelMatrix*vec4(p,1.0); vec2 d=w.xy-uPoint; float l=length(d); w.xy+=normalize(d+0.001)*1.7*exp(-l*l*0.45);
        vR=aR; vY=clamp(p.y/10.0+0.5,0.0,1.0); vec4 v=viewMatrix*w; gl_Position=projectionMatrix*v; gl_PointSize=uSize*(0.3+aR*0.55)/-v.z; }`,
    fragmentShader: `uniform vec3 uA,uB; uniform float uTime; varying float vR,vY; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.08,d);
        vec3 c=mix(uA,uB,clamp(vY+(vR-0.5)*0.5,0.0,1.0)); gl_FragColor=vec4(c,a*(0.5+0.3*sin(uTime*2.0+vR*80.0))); }`,
  }));
  dots.frustumCulled = false; scene.add(dots);

  const to = { a: new THREE.Color(TINT.start[0]), b: new THREE.Color(TINT.start[1]) };
  function show(name) {
    if (name === shown) return;
    shown = name;
    // Freeze the dots where they are now, then send them to the new picture
    const p = geo.attributes.position, q = geo.attributes.aTo, r = geo.attributes.aR.array;
    for (let i = 0; i < N; i++) { let k = Math.min(1, Math.max(0, mix * 1.6 - r[i] * 0.6)); k = k * k * (3 - 2 * k); for (let j = i * 3; j < i * 3 + 3; j++) p.array[j] += (q.array[j] - p.array[j]) * k; }
    q.array.set(sample(name)); p.needsUpdate = q.needsUpdate = true; mix = 0;
    to.a.set(TINT[name][0]); to.b.set(TINT[name][1]); S.wake();
  }
  function frame(t, dt, still) {
    mix = still ? 1 : Math.min(1, mix + dt / 1.5);
    u.uMix.value = mix; u.uTime.value = t;
    const k = still ? 1 : 1 - Math.exp(-dt * 3); u.uA.value.lerp(to.a, k); u.uB.value.lerp(to.b, k);
    const h = Math.tan((S.camera.fov * Math.PI) / 360) * S.camera.position.z;
    u.uPoint.value.set(S.drag.px * h * S.camera.aspect, S.drag.py * h);
    dots.rotation.y = S.drag.x + Math.sin(t * 0.4) * 0.22;
    return mix < 1;
  }
  S.start();
  return { set(ideas, last) { show(last || "start"); }, pause: S.pause };
}
