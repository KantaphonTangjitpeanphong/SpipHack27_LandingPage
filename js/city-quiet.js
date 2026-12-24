/* =================================================================
   Living city, quieter versions (local experiment, not live).
   One city, one set of controls, one subtheme at a time.
     ?city=dusk | model | line    how Bangkok is drawn
     &pick=cards | row            cards: the four official subtheme cards are the buttons
                                  row: four short buttons, with one description shown
   ================================================================= */
/* ▼▼▼ ★ TEXT: EDIT HERE. Subtheme names and descriptions come from index.html. ▼▼▼ */
const START = "This is the city today. Pick a subtheme.";
const CHANGES = {
  health: "Parks and trees line the river.",
  green: "Clear air, a clean river and solar roofs.",
  move: "A new train line, and boats on the river.",
  tech: "Buildings light up and share live data.",
};
const EGGS = { sun: "The future is bright.", lanterns: "Make a wish.", hack: "Hack mode." };
/* ▲▲▲ */

export function startQuiet(lab, look, pick, mix = false) {
  const $ = (n) => lab.querySelector(`[data-lab-${n}]`);
  const dl = lab.parentElement.querySelector("dl"), cards = [...dl.children];
  const row = lab.querySelector(".lab__ideas"), rowButtons = [...row.children], ids = rowButtons.map((b) => b.dataset.idea);
  const say = $("say"), note = $("note"), pause = $("pause"), canvas = lab.querySelector("canvas");
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), byCards = pick === "cards";
  let scene = null, chosen = null, buttons = rowButtons;

  lab.classList.add("lab--quiet", `lab--${look}`, byCards ? "lab--cards" : "lab--row");
  $("count").hidden = $("cta").hidden = true;
  if (byCards) {
    // The names in the existing cards become buttons. Without 3D they stay plain text.
    row.hidden = say.hidden = true;
    dl.classList.add("is-picker");
    buttons = cards.map((c, i) => {
      const dt = c.querySelector("dt"), dd = c.querySelector("dd"), b = document.createElement("button");
      b.type = "button"; b.textContent = dt.textContent; b.dataset.idea = ids[i];
      dd.id ||= `subtheme-${ids[i]}`; b.setAttribute("aria-describedby", dd.id);
      dt.replaceChildren(b);
      return b;
    });
  } else dl.classList.add("visually-hidden");
  lab.hidden = false;
  pause.hidden = calm.matches;
  calm.addEventListener("change", () => { pause.hidden = calm.matches; });

  const show = () => {
    const i = ids.indexOf(chosen);
    buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
    cards.forEach((c, n) => c.classList.toggle("is-lit", n === i));
    say.textContent = i < 0 ? "" : cards[i].querySelector("dd").textContent;
    note.textContent = i < 0 ? START : CHANGES[chosen];
    lab.style.setProperty("--lab-on", i < 0 ? 0.35 : 0.6);
    scene?.set(chosen);
  };
  /* A/B test (&mix=1): each card switches on and off by itself */
  const on = new Set();
  const showMix = (last) => {
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(on.has(b.dataset.idea))));
    cards.forEach((c, n) => c.classList.toggle("is-lit", on.has(ids[n])));
    note.textContent = on.size === 4 ? "All four together: the City of Tomorrow." : on.size ? CHANGES[last] : START;
    scene?.setMany([...on]);
  };
  buttons.forEach((b) => b.addEventListener("click", () => {
    if (!mix) return;
    const id = b.dataset.idea;
    if (!on.delete(id)) on.add(id);
    showMix(on.has(id) ? id : [...on].pop());
  }));
  buttons.forEach((b) => b.addEventListener("click", () => { if (mix) return; chosen = chosen === b.dataset.idea ? null : b.dataset.idea; show(); }));
  pause.addEventListener("click", () => {
    const paused = pause.getAttribute("aria-pressed") !== "true";
    pause.setAttribute("aria-pressed", String(paused)); scene?.pause(paused);
  });

  /* Hidden surprises: the sun, Wat Arun, and typing "hack" (or tapping the caption five times) */
  const onEgg = (id) => { note.textContent = EGGS[id]; };
  const hack = () => { lab.classList.add("is-hacked"); onEgg("hack"); setTimeout(() => lab.classList.remove("is-hacked"), 9000); };
  let typed = "", taps = [];
  document.addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || e.target.closest?.("input, textarea")) return;
    typed = (typed + e.key.toLowerCase()).slice(-4); if (typed === "hack") hack();
  });
  note.addEventListener("click", () => { const now = performance.now(); taps = [...taps.filter((t) => now - t < 3000), now]; if (taps.length >= 5) { taps = []; hack(); } });

  const giveUp = (why) => {
    console.warn("3D block switched off:", why);
    lab.hidden = true;
    dl.classList.remove("is-picker", "visually-hidden");
    cards.forEach((c, i) => { c.classList.remove("is-lit"); if (byCards) c.querySelector("dt").textContent = buttons[i].textContent; });
  };
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    try {
      const { createQuietCity } = await import("./city-quiet-scene.js");
      scene = createQuietCity(canvas, { calm, look, mix, onEgg, onLost: () => giveUp("the graphics context was lost") });
      if (mix) scene.setMany([...on]); else scene.set(chosen); scene.pause(pause.getAttribute("aria-pressed") === "true");
      lab.classList.add("is-ready");
    } catch (err) { giveUp(err); }
  }, { rootMargin: "700px 0px" });
  io.observe(lab);
  show();
}
