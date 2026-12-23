/* =================================================================
   SPIP Hack 2027: "Reimagine this city" (Home page, subthemes section)
   Small loader and buttons. The 3D scene itself is js/city-lab-scene.js,
   which loads Three.js only when a visitor scrolls near it.

   If the browser has no WebGL 2, data saver is on, or anything fails,
   the 3D block stays hidden and the subtheme text is all there is,
   exactly as before.
   ================================================================= */
const lab = document.querySelector("[data-lab]");

/* ▼▼▼ ★ TEXT: EDIT HERE. The line shown when each idea is switched on. ▼▼▼ */
const SAY = {
  start: "This is the city today. Tap an idea to change it.",
  health: "Parks grow along the river, and trees shade the streets.",
  green: "Solar roofs and wind power switch on. The smog lifts and the river clears.",
  move: "Trains, boats and safer streets get everyone moving.",
  tech: "Drones, data links and smart buildings light up the skyline.",
  all: "The City of Tomorrow. This one is ours. What would yours look like?",
};

function supported() {
  if (navigator.connection && navigator.connection.saveData) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch (e) { return false; }
}

if (lab && supported()) {
  const buttons = [...lab.querySelectorAll("[data-idea]")];
  const say = lab.querySelector("[data-lab-say]");
  const count = lab.querySelector("[data-lab-count]");
  const cta = lab.querySelector("[data-lab-cta]");
  const pause = lab.querySelector("[data-lab-pause]");
  const canvas = lab.querySelector("canvas");
  const cards = [...(lab.parentElement.querySelectorAll("dl > div"))]; // same order as the buttons
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const on = new Set();
  let scene = null;

  lab.hidden = false;
  pause.hidden = calm.matches;
  calm.addEventListener("change", () => { pause.hidden = calm.matches; });

  const show = (last) => {
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(on.has(b.dataset.idea))));
    cards.forEach((c, i) => c.classList.toggle("is-lit", on.has(buttons[i]?.dataset.idea)));
    const all = on.size === buttons.length;
    count.textContent = `${on.size} of ${buttons.length} ideas on`;
    say.textContent = all ? SAY.all : last ? SAY[last] : on.size ? SAY[[...on].pop()] : SAY.start;
    lab.style.setProperty("--lab-on", on.size / buttons.length);
    cta.classList.toggle("is-on", all);
    scene?.set(on);
  };

  buttons.forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.idea;
    const adding = !on.has(id);
    if (adding) on.add(id); else on.delete(id);
    show(adding ? id : null);
  }));

  pause.addEventListener("click", () => {
    const paused = pause.getAttribute("aria-pressed") !== "true";
    pause.setAttribute("aria-pressed", String(paused));
    scene?.pause(paused);
  });

  const giveUp = (why) => {
    console.warn("City lab switched off:", why);
    lab.hidden = true;
  };

  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try {
      const { createCity } = await import("./city-lab-scene.js?v=1");
      scene = createCity(canvas, { calm, onLost: () => giveUp("the graphics context was lost") });
      scene.set(on);
      scene.pause(pause.getAttribute("aria-pressed") === "true");
      lab.classList.add("is-ready");
    } catch (err) { giveUp(err); }
  }, { rootMargin: "700px 0px" });
  io.observe(lab);
  show();
}
