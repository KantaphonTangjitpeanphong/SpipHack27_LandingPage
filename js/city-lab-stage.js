/* Shared stage for the alternative 3D designs: renderer, size, drag, taps and a frame
   loop that stops when the picture is off screen, paused or reduced motion is on. */
import * as THREE from "./vendor/three/three.module.min.js";
THREE.ColorManagement.enabled = false;

export const C = {
  g1: 0x575587, g2: 0xc247a3, g3: 0xea4655, g4: 0xfa5c15, night: 0x1e1e2f, ink: 0x1f0b1a,
  bronze: 0x825e2c, cyan: 0x23ffde, yellow: 0xfff87b, sand: 0xf1c060, sage: 0x8dbeb0,
};

export function createStage(canvas, { calm, onLost, fov = 30, frame, layout, tap }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, 0.5, 300);
  const drag = { x: 0, to: 0, px: 9, py: 9 };
  let held = null, seen = false, paused = false, dead = false, id = 0, last = 0, clock = 0, giveUp = 0;

  const wake = () => { if (!id && !dead) id = requestAnimationFrame(draw); };
  function draw(now) {
    id = 0;
    if (dead || !seen || document.hidden) { last = 0; return; }
    const dt = last ? Math.min((now - last) / 1000, 0.06) : 1 / 60, still = calm.matches;
    last = now;
    if (!paused && !still) clock += dt;
    drag.x += (drag.to - drag.x) * (still ? 1 : 1 - Math.exp(-dt * 8));
    const busy = frame(clock, dt, still) || Math.abs(drag.to - drag.x) > 0.0005;
    renderer.render(scene, camera);
    if (busy || (!paused && !still)) wake(); else last = 0;
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    layout(camera, camera.aspect);
    camera.updateProjectionMatrix();
    wake();
  }
  const ndc = (ev) => { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2); };
  canvas.addEventListener("pointerdown", (ev) => { held = { x: ev.clientX, y: ev.clientY, from: drag.to }; canvas.setPointerCapture(ev.pointerId); });
  canvas.addEventListener("pointermove", (ev) => {
    const p = ndc(ev); drag.px = p.x; drag.py = p.y;
    if (held) drag.to = held.from + (ev.clientX - held.x) * 0.006;
    wake();
  });
  canvas.addEventListener("pointerup", (ev) => {
    if (held && Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < 8) tap?.(ndc(ev));
    held = null; wake();
  });
  canvas.addEventListener("pointercancel", () => { held = null; });
  canvas.addEventListener("pointerleave", () => { drag.px = drag.py = 9; });
  const lost = () => { clearTimeout(giveUp); if (dead && !document.hidden) giveUp = setTimeout(onLost, 4000); };
  canvas.addEventListener("webglcontextlost", () => { dead = true; lost(); });
  canvas.addEventListener("webglcontextrestored", () => { dead = false; clearTimeout(giveUp); resize(); });
  document.addEventListener("visibilitychange", () => { lost(); wake(); });
  calm.addEventListener("change", wake);
  const start = () => {
    new ResizeObserver(resize).observe(canvas);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(canvas);
    resize();
  };
  return { THREE, scene, camera, renderer, drag, wake, start, pause(on) { paused = on; wake(); } };
}

/* The striped REIMAGINE sun as a flat disc */
export function stripedSun() {
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(C.yellow) }, b: { value: new THREE.Color(C.sand) }, c: { value: new THREE.Color(C.g4) }, d: { value: new THREE.Color(C.g2) } },
    vertexShader: "varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `varying vec2 v; uniform vec3 a,b,c,d; void main(){ float r=length(v), f=fwidth(r), al=1.0-smoothstep(1.0-f*1.5,1.0,r), y=v.y*0.5+0.5;
      vec3 col=y>0.6?mix(b,a,(y-0.6)/0.4):(y>0.3?mix(c,b,(y-0.3)/0.3):mix(d,c,y/0.3)); float k=(0.7-y)*11.0; if(k>0.0&&fract(k)<0.16+k*0.055) al=0.0; gl_FragColor=vec4(col,al); }`,
  }));
}
