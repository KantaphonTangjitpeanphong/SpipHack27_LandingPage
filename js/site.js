/* =================================================================
   SPIP Hack 2027: shared code for the redesigned pages
   (index.html, rules.html, timeline.html, status.html).
   Header menu, Register / rulebook links, key dates, countdown,
   road-to-the-final timeline, FAQ accordion and scroll reveal.
   ================================================================= */
"use strict";

const $  = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
document.documentElement.classList.replace("no-js", "js");

/* ▼▼▼ ★ LINKS: EDIT HERE ▼▼▼ */
const SITE = {
  // The Pre-Hack submission form (Google Forms). This is the form's public "viewform"
  // address, not the /edit one, so anyone can open it. If it is emptied, every Register
  // button goes to the "How do we register?" FAQ answer instead.
  REGISTER_URL: "https://docs.google.com/forms/d/1lhr6hq8SEx5Mb8Eyuez7zE1BIL3yduJbYvxj2LiocHg/viewform",
  // ★ TODO: save the approved rulebook PDF at this path (or paste a full Google Drive link).
  RULEBOOK_URL: "assets/rulebook/spip-hack-2027-rulebook.pdf",
  INSTAGRAM_URL: "https://instagram.com/spip.hack",
};

/* ▼▼▼ ★ KEY DATES (Bangkok time, UTC+7). The countdown and timeline read these. ▼▼▼
   `at` is the moment the countdown counts to. `end` (optional) is when a date range ends,
   so the timeline keeps it as "Happening now" until then. Keep in step with the FAQ. */
const KEY_DATES = [
  { id: "open",      at: "2026-12-20T12:00:00+07:00",                                   label: "Pre-Hack opens",              cd: "until the Pre-Hack opens" },
  // Deadline 14 Feb 2027, confirmed by Kasira 19 Dec (rulebook v3 said 13 Feb). ★ TODO: confirm the closing time; 23:59 is a guess.
  { id: "deadline",  at: "2027-02-14T23:59:00+07:00",                                   label: "Pre-Hack submission deadline", cd: "until Pre-Hack submissions close" },
  { id: "judging",   at: "2027-02-15T00:00:00+07:00", end: "2027-02-21T00:00:00+07:00", label: "Pre-Hack judging",             cd: "until Pre-Hack judging starts" },
  { id: "finalists", at: "2027-02-21T00:00:00+07:00",                                   label: "15 finalist teams announced",  cd: "until the finalists are announced" },
  { id: "briefing",  at: "2027-02-22T00:00:00+07:00", end: "2027-03-01T00:00:00+07:00", label: "Finalist briefing",            cd: "until the finalist briefing" },
  { id: "final",     at: "2027-03-13T09:00:00+07:00", end: "2027-03-15T00:00:00+07:00", label: "The Final, on-site at SPIP",   cd: "until the Final" },
];

/* ---------- Register and rulebook links ---------- */
function initLinks() {
  const reg = /^https:\/\/\S+$/.test(SITE.REGISTER_URL);
  $$("a[data-register]").forEach((a) => {
    if (reg) {
      a.href = SITE.REGISTER_URL;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    } else {
      a.href = "timeline.html#faq-register";
    }
  });
  $$("a[data-rulebook]").forEach((a) => { a.href = SITE.RULEBOOK_URL; });
}

/* ---------- Header: scrolled state and mobile menu ---------- */
function initHeader() {
  const header = $(".site-header");
  if (!header) return;
  const toggle = $(".nav-toggle", header);
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const setOpen = (open) => {
    header.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    document.body.classList.toggle("is-locked", open);
  };
  toggle.addEventListener("click", () => setOpen(!header.classList.contains("is-open")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && header.classList.contains("is-open")) { setOpen(false); toggle.focus(); }
  });
  $$(".nav a", header).forEach((a) => a.addEventListener("click", () => setOpen(false)));
  window.matchMedia("(min-width: 960px)").addEventListener("change", () => setOpen(false));
}

/* ---------- Countdown to the next key date ---------- */
// Any element with data-countdown gets filled in. It counts to the next date in KEY_DATES
// that hasn't happened yet, and moves on to the following one by itself.
function nextDate(now = Date.now()) {
  return KEY_DATES.find((d) => new Date(d.at).getTime() > now) || null;
}

function formatBkk(iso, withTime) {
  const opts = { timeZone: "Asia/Bangkok", day: "numeric", month: "long", year: "numeric" };
  if (withTime) Object.assign(opts, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return new Intl.DateTimeFormat("en-GB", opts).format(new Date(iso)).replace(" at ", ", ");
}

// The tile countdown (kept from the old site, in the new colours): one square per day from
// COUNTDOWN_START to the date it counts to, 19 to a row. Days gone by are lit in the gradient
// colour of their column, today's square has a glowing outline, days to come stay dark.
// The colons blink and each seconds digit drops in from the top.
const COUNTDOWN_START = "2026-09-17T00:00:00+07:00"; // first organiser meeting
const CD_COLS = 19; // 10 on phones, so the squares stay big enough to see
const CD_STOPS = [[87, 85, 135], [194, 71, 163], [234, 70, 85], [250, 92, 21]]; // #575587 #c247a3 #ea4655 #fa5c15

function cdColour(t) {
  const x = t * (CD_STOPS.length - 1);
  const i = Math.min(Math.floor(x), CD_STOPS.length - 2);
  const f = x - i;
  return CD_STOPS[i].map((v, k) => Math.round(v + (CD_STOPS[i + 1][k] - v) * f));
}

function initCountdowns() {
  const roots = $$("[data-countdown]");
  if (!roots.length) return;
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  const DAY = 86400000;
  const start = new Date(COUNTDOWN_START).getTime();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let target = null;

  const stateOf = new Map(); // per root: grid cells, seconds slots, last day
  roots.forEach((root) => {
    const st = { cells: [], lastDay: -1, slots: null, targetId: null };
    const sec = $("[data-cd=seconds]", root);
    if (root.hasAttribute("data-tiles") && sec) {
      st.slots = [0, 1].map(() => {
        const slot = document.createElement("span");
        slot.className = "cd-digit";
        slot.append(document.createElement("span"));
        return slot;
      });
      sec.replaceChildren(...st.slots);
    }
    stateOf.set(root, st);
  });

  function buildGrid(root, st) {
    const grid = $("[data-cd-grid]", root);
    if (!grid) return;
    const total = Math.max(1, Math.ceil((new Date(target.at).getTime() - start) / DAY));
    const cols = window.matchMedia("(max-width: 600px)").matches ? 10 : CD_COLS;
    grid.style.setProperty("--cd-cols", cols);
    st.cells = Array.from({ length: total }, (_, i) => {
      const cell = document.createElement("span");
      cell.className = "cd-cell";
      const [r, g, b] = cdColour((i % cols) / (cols - 1));
      cell.dataset.past = `rgb(${r}, ${g}, ${b})`;
      return cell;
    });
    grid.replaceChildren(...st.cells);
    st.lastDay = -1;
    const when = $("[data-cd-when]", root);
    if (when) {
      const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(target.at));
      const p = (t) => parts.find((x) => x.type === t).value;
      when.textContent = `${p("day")}.${p("month")}.${p("year")} ${p("hour")}:${p("minute")} ICT`;
    }
    const title = $("[data-cd-title]", root);
    if (title) title.textContent = target.label;
  }

  function setSeconds(st, el, text, animate) {
    if (!st.slots) { el.textContent = text; return; }
    [...text].forEach((ch, i) => {
      const slot = st.slots[i];
      $$(".is-out", slot).forEach((x) => x.remove());
      const cur = slot.lastElementChild;
      if (cur.textContent === ch) return;
      if (!animate || reduceMotion.matches || document.hidden) { cur.textContent = ch; return; }
      cur.className = "is-out";
      cur.setAttribute("aria-hidden", "true");
      cur.addEventListener("animationend", () => cur.remove(), { once: true });
      const nxt = document.createElement("span");
      nxt.className = "is-in";
      nxt.textContent = ch;
      slot.append(nxt);
    });
  }

  function tick(animate) {
    const now = Date.now();
    if (!target || new Date(target.at).getTime() <= now) target = nextDate(now);
    roots.forEach((root) => {
      const st = stateOf.get(root);
      if (!target) {
        root.classList.add("is-done");
        $("[data-cd-label]", root).textContent = "SPIP Hack 2027 has happened. Thank you for taking part!";
        return;
      }
      if (st.targetId !== target.id) { st.targetId = target.id; buildGrid(root, st); }
      const left = new Date(target.at).getTime() - now;
      const s = Math.max(0, Math.floor(left / 1000));
      const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
      $("[data-cd=days]", root).textContent = st.slots ? pad(d, 3) : pad(d);
      $("[data-cd=hours]", root).textContent = pad(h);
      $("[data-cd=minutes]", root).textContent = pad(m);
      setSeconds(st, $("[data-cd=seconds]", root), pad(s % 60), animate);
      const label = $("[data-cd-label]", root);
      const text = `${target.label} · ${formatBkk(target.at, true)} (Bangkok time)`;
      if (label.textContent !== text) label.textContent = text;
      const clock = $("[data-cd-clock]", root);
      const aria = `${d} days, ${h} hours and ${m} minutes ${target.cd}`;
      if (clock.getAttribute("aria-label") !== aria) clock.setAttribute("aria-label", aria);
      if (st.cells.length) {
        const day = Math.min(st.cells.length, Math.max(0, Math.floor((now - start) / DAY)));
        if (day !== st.lastDay) {
          st.cells.forEach((cell, i) => {
            cell.style.background = i < day ? cell.dataset.past : "";
            cell.classList.toggle("is-today", i === day);
          });
          st.lastDay = day;
        }
      }
    });
  }
  tick(false);
  // Tick just after each second turns over, so the digits change in time with the colons
  $$("[data-cd-clock]").forEach((c) => c.style.setProperty("--cd-blink-delay", -(Date.now() % 1000) + "ms"));
  const loop = () => setTimeout(() => { tick(true); loop(); }, 1000 - (Date.now() % 1000) + 15);
  loop();
}

/* ---------- Timeline: mark past, current and next dates ---------- */
function initTimelines() {
  const now = Date.now();
  const next = nextDate(now);
  $$("[data-timeline] [data-date]").forEach((li) => {
    const d = KEY_DATES.find((k) => k.id === li.dataset.date);
    if (!d) return;
    const start = new Date(d.at).getTime();
    const end = d.end ? new Date(d.end).getTime() : start;
    let state = "upcoming";
    if (now >= start && now < end) state = "now";
    else if (now >= end) state = "done";
    else if (next && next.id === d.id) state = "next";
    li.dataset.state = state;
    const tag = $(".tl__state", li);
    if (tag) tag.textContent = { done: "Done", now: "Happening now", next: "Up next", upcoming: "" }[state];
  });
}

/* ---------- FAQ accordion (native <details>, one open at a time per group) ---------- */
function initAccordion() {
  $$("[data-accordion]").forEach((group) => {
    const items = $$("details", group);
    items.forEach((det) => det.addEventListener("toggle", () => {
      if (det.open) items.forEach((o) => { if (o !== det) o.open = false; });
    }));
  });
  // Open the answer a link points at (e.g. timeline.html#faq-register)
  const openFromHash = () => {
    const el = location.hash && document.getElementById(location.hash.slice(1));
    if (el && el.tagName === "DETAILS") { el.open = true; el.scrollIntoView({ block: "center" }); }
  };
  openFromHash();
  window.addEventListener("hashchange", openFromHash);
}

/* ---------- Scroll reveal (skipped when reduced motion is on) ---------- */
function initReveal() {
  const els = $$("[data-reveal]");
  if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    els.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach((el) => io.observe(el));
}

/* ---------- Rubric bars: tabs between Pre-Hack and Final ---------- */
function initTabs() {
  $$("[data-tabs]").forEach((root) => {
    const tabs = $$("[role=tab]", root);
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      // Morphing pill (rules page round switch): slide toward the chosen tab.
      const sw = tab.closest(".round-switch");
      if (sw) {
        const fin = tabs.indexOf(tab) === 1;
        if (fin !== sw.classList.contains("is-fin")) {
          sw.classList.toggle("to-right", fin);
          sw.classList.toggle("to-left", !fin);
        }
        sw.classList.toggle("is-fin", fin);
      }
    };
    root.querySelector(".round-switch")?.classList.add("is-js");
    // Deep links: rules.html#prehack or rules.html#final opens that round.
    const fromHash = () => {
      const h = location.hash.slice(1);
      const t = tabs.find((x) => x.dataset.hash === h);
      if (t) { select(t); root.closest("section")?.scrollIntoView({ block: "start" }); }
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => {
        select(t);
        if (t.dataset.hash) history.replaceState(null, "", "#" + t.dataset.hash);
      });
      t.addEventListener("keydown", (e) => {
        const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!dir) return;
        const n = tabs[(i + dir + tabs.length) % tabs.length];
        select(n); n.focus();
      });
    });
  });
}

/* ---------- Hero banner: switch to the "Pre-Hack is open" artwork once it opens ---------- */
function initBanner() {
  const open = KEY_DATES.find((d) => d.id === "open");
  if (!open || Date.now() < new Date(open.at).getTime()) return;
  $$("source[data-open-srcset]").forEach((s) => { s.srcset = s.dataset.openSrcset; });
}

/* ---------- Before / after the Pre-Hack opens: swap [data-phase] text ---------- */
function initPhase() {
  const open = KEY_DATES.find((d) => d.id === "open");
  const isOpen = Boolean(open) && Date.now() >= new Date(open.at).getTime();
  $$("[data-phase]").forEach((el) => { el.hidden = (el.dataset.phase === "after") !== isOpen; });
}

/* ---------- Footer year ---------- */
/* ---------- Team photos: shimmering skeleton until each photo has loaded ---------- */
// CSS (.is-skel) paints a shimmer behind every team photo. Once a photo has loaded it gets
// .is-loaded, which stops the shimmer; a photo that fails keeps a plain dark circle.
function initSkeletons() {
  $$(".member__photo, .branch__lead img, .mini img, .team-sec__p img").forEach((img) => {
    const done = () => img.classList.add("is-loaded");
    img.classList.add("is-skel");
    if (img.complete && img.naturalWidth) done();
    else {
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", () => img.classList.add("is-broken"), { once: true });
    }
  });
}

function initYear() {
  $$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
}

/* Pre-Hack popup: the "Apply now" poster. Shows once per visitor, 1.5 s after the page loads,
   and not again after it is closed (remembered in this browser only). Home page only. */
function initPopup() {
  const pop = $("[data-popup]");
  if (!pop) return;
  const KEY = "spiphack-prehack-popup-v1";
  try { if (localStorage.getItem(KEY)) return; } catch (e) { /* private mode: just show it */ }
  const card = $(".popup__card", pop);
  const img = $(".popup__poster", pop);
  let lastFocus = null;
  const close = () => {
    pop.hidden = true;
    document.documentElement.classList.remove("popup-open");
    try { localStorage.setItem(KEY, "1"); } catch (e) { /* ignore */ }
    document.removeEventListener("keydown", onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Tab") {
      const f = $$("a[href], button", card).filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  $$("[data-popup-close]", pop).forEach((el) => el.addEventListener("click", close));
  $$("a[data-register]", pop).forEach((a) => a.addEventListener("click", () => { try { localStorage.setItem(KEY, "1"); } catch (e) { /* ignore */ } }));
  setTimeout(() => {
    if (!img.getAttribute("src")) img.src = img.dataset.src;
    lastFocus = document.activeElement;
    pop.hidden = false;
    document.documentElement.classList.add("popup-open");
    card.focus();
    document.addEventListener("keydown", onKey);
  }, 1500);
}

initLinks();
initBanner();
initPhase();
initHeader();
initCountdowns();
initTimelines();
initAccordion();
initTabs();
initReveal();
initSkeletons();
initYear();
initPopup();
