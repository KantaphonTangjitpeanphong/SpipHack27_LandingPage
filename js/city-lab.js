/* =================================================================
   SPIP Hack 2027: the 3D block in "Explore the subthemes" (Home page).
   This file runs the buttons and wording. Each design is its own file and
   loads, with Three.js, only when a visitor scrolls near it.

   Three designs to compare: add ?design=1, 2 or 3 to the address.
   The switcher bar shows only on local and Vercel previews, or when the
   address has ?design= in it. Visitors would get DEFAULT_DESIGN, no bar.

   If the browser has no WebGL 2, data saver is on, or anything fails,
   the 3D block stays hidden and the subtheme text is all there is.
   ================================================================= */
const DEFAULT_DESIGN = "bangkok";

/* ▼▼▼ ★ TEXT: EDIT HERE. Subtheme names and questions come from index.html. ▼▼▼ */
const DESIGNS = {
  1: {
    name: "Living city", load: () => import("./city-lab-scene.js?v=2").then((m) => m.createCity), stack: true,
    start: "This is the city today. Tap a subtheme to change it.",
    health: "Parks grow along the river, and trees shade the streets.",
    green: "Solar roofs and wind power switch on. The smog lifts and the river clears.",
    move: "Trains, boats and safer streets get everyone moving.",
    tech: "Drones, data links and smart buildings light up the skyline.",
  },
  // Detailed Living City, with Bangkok landmarks and the SPIP campus
  bangkok: {
    name: "Bangkok", load: () => import("./city-lab-bangkok.js?v=7").then((m) => m.createCity), stack: true,
    start: "This is Bangkok today. Tap a subtheme to change it.",
    health: "Parks, palms and roof gardens grow, and the riverside fills with runners.",
    green: "Solar roofs and wind power switch on. The smog lifts, the river clears and the lotus comes back.",
    move: "The BTS opens beside the school, express boats run, and the traffic finally moves.",
    tech: "The tangled wires go underground. Drones, data links and smart buildings light up the skyline.",
    visit: ["Visit SPIP", "Back to the city"],
    here: "This is SPIP. The Final happens here on 13\u201314 March.",
    hint: "Tap a landmark to see what it is, or drag to look around.",
    // Name tags: shown above a landmark when it is tapped
    places: {
      spip: ["SPIP", "Satit Prasarnmit International Programme"],
      arun: ["Wat Arun", "The Temple of Dawn. Make a wish, the lanterns are up."],
      mount: ["Golden Mount", "The golden chedi of Wat Saket, on its own hill"],
      swing: ["Giant Swing", "The tall red frame in front of Wat Suthat"],
      elephant: ["Elephant Building", "A tower block shaped like an elephant"],
      maha: ["Mahanakhon", "The skyscraper with the missing pixels"],
      baiyoke: ["Baiyoke Tower II", "Once the tallest building in Thailand"],
      bridge: ["Rama VIII Bridge", "One tower holds up all the cables"],
      sun: ["Easter egg!", "The future is bright, so the sun got sunglasses."],
    },
  },
  2: {
    name: "Tiny planet", load: () => import("./city-lab-planet.js?v=2").then((m) => m.createPlanet),
    start: "One small planet, four districts. Tap a subtheme to visit.",
    health: "Welcome to the park district.", green: "Welcome to the clean energy district.",
    move: "Welcome to the district that never stops moving.", tech: "Welcome to the launch pad.",
  },
  3: {
    name: "Ideas in light", load: () => import("./city-lab-lights.js?v=2").then((m) => m.createLights),
    start: "Every city starts as a spark. Tap a subtheme to see it take shape.",
    health: "A healthy heart.", green: "A new leaf.", move: "The next train.", tech: "A bright chip.",
  },
};
const DONE = "The City of Tomorrow. This one is ours. What would yours look like?";
const EGGS = {
  sun: "Easter egg! The future is bright, so the sun got sunglasses.",
  lanterns: "Easter egg! Make a wish, the lanterns are up.",
  moon: "Easter egg! Tuk-tuk to the moon.",
  you: "Easter egg! The City of Tomorrow starts with you.",
  hack: "Easter egg! Hack mode: every colour at once.",
};
/* ▲▲▲ */

const lab = document.querySelector("[data-lab]");
function supported() {
  if (navigator.connection && navigator.connection.saveData) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch (e) { return false; }
}

/* Local experiment: quieter versions of Living city, each at its own address (?city=dusk, model or line) */
const params = new URLSearchParams(location.search);
const quiet = { dusk: "cards", model: "row", line: "cards" }[params.get("city")];

if (lab && quiet && supported()) {
  const pick = /^(cards|row)$/.test(params.get("pick")) ? params.get("pick") : quiet;
  import("./city-quiet.js").then((m) => m.startQuiet(lab, params.get("city"), pick, params.get("mix") === "1")).catch((e) => console.warn("3D block switched off:", e));
} else if (lab && supported()) {
  const $ = (name) => lab.querySelector(`[data-lab-${name}]`);
  const buttons = [...lab.querySelectorAll("[data-idea]")];
  const cards = [...lab.parentElement.querySelectorAll("dl > div")]; // same order as the buttons
  const say = $("say"), note = $("note"), count = $("count"), cta = $("cta"), pause = $("pause"), bar = $("designs");
  const canvas = lab.querySelector("canvas");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const asked = new URLSearchParams(location.search).get("design");
  const city = params.get("city");
  const key = city === "bangkok" ? "bangkok"
    : city === "original" ? "1"
    : /^[123]$/.test(asked ?? "") ? asked : DEFAULT_DESIGN;
  const design = DESIGNS[key];
  const on = new Set(), seen = new Set();
  let scene = null;

  lab.hidden = false;
  lab.dataset.design = key;
  if (asked) {
    bar.hidden = false;
    bar.querySelectorAll("a").forEach((a) => { if (a.dataset.design === key) a.setAttribute("aria-current", "true"); });
  }
  pause.hidden = calm.matches;
  calm.addEventListener("change", () => { pause.hidden = calm.matches; });

  const show = (last) => {
    const active = design.stack ? on : new Set(last ? [last] : []);
    const score = design.stack ? on.size : seen.size;
    const all = score === buttons.length;
    const i = buttons.findIndex((b) => b.dataset.idea === last);
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(active.has(b.dataset.idea))));
    cards.forEach((c, n) => c.classList.toggle("is-lit", active.has(buttons[n]?.dataset.idea)));
    count.textContent = design.stack ? `${score} of ${buttons.length} subthemes on` : `${score} of ${buttons.length} subthemes explored`;
    say.textContent = i >= 0 ? cards[i].querySelector("dd").textContent : design.start;
    note.textContent = all ? DONE : i >= 0 ? design[last] : design.hint ?? "";
    lab.style.setProperty("--lab-on", design.stack ? score / buttons.length : last ? 0.8 : 0.4);
    cta.classList.toggle("is-on", all);
    scene?.set(on, last);
  };

  buttons.forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.idea;
    if (!design.stack) { on.clear(); on.add(id); seen.add(id); show(id); return; }
    const adding = !on.has(id);
    if (adding) on.add(id); else on.delete(id);
    show(adding ? id : [...on].pop());
  }));

  pause.addEventListener("click", () => {
    const paused = pause.getAttribute("aria-pressed") !== "true";
    pause.setAttribute("aria-pressed", String(paused));
    scene?.pause(paused);
  });

  /* Easter eggs: some live in the designs; "hack" works in all three */
  const onEgg = (id) => { note.textContent = EGGS[id]; };
  const hackMode = () => {
    lab.classList.add("is-hacked");
    onEgg("hack");
    setTimeout(() => lab.classList.remove("is-hacked"), 9000);
  };
  let typed = "", taps = [];
  document.addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || e.target.closest?.("input, textarea")) return;
    typed = (typed + e.key.toLowerCase()).slice(-4);
    if (typed === "hack") hackMode();
  });
  count.addEventListener("click", () => {
    const now = performance.now();
    taps = [...taps.filter((t) => now - t < 3000), now];
    if (taps.length >= 5) { taps = []; hackMode(); }
  });

  /* The detailed Bangkok has one more button: fly to the SPIP campus and back */
  let visit = null, away = false;
  const goTo = (there) => {
    away = there;
    visit.textContent = design.visit[there ? 1 : 0];
    if (there) note.textContent = design.here; else show([...on].pop());
    scene?.visit(there);
  };
  if (design.visit) {
    visit = pause.cloneNode();
    visit.removeAttribute("data-lab-pause"); visit.removeAttribute("aria-pressed");
    visit.hidden = false;
    visit.addEventListener("click", () => goTo(!away));
    pause.before(visit);
    goTo(false);
  }
  /* ...and a name tag that points at the landmark you tapped */
  let tag = null;
  if (design.places) {
    tag = document.createElement("p");
    tag.className = "lab__tag"; tag.hidden = true;
    canvas.after(tag);
  }
  const onPlace = (id) => {
    tag.hidden = !id;
    if (!id) return;
    const name = document.createElement("strong");
    name.textContent = design.places[id][0];
    tag.replaceChildren(name, design.places[id][1]);
  };

  const giveUp = (why) => {
    console.warn("3D block switched off:", why);
    lab.hidden = true;
    cards.forEach((c) => c.classList.remove("is-lit"));
  };
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try {
      const create = await design.load();
      scene = create(canvas, { calm, onEgg, onPlace, tag, onLost: () => giveUp("the graphics context was lost") });
      scene.set(on, [...on].pop());
      scene.pause(pause.getAttribute("aria-pressed") === "true");
      lab.classList.add("is-ready");
    } catch (err) { giveUp(err); }
  }, { rootMargin: "700px 0px" });
  io.observe(lab);
  show();
}
