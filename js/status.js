/* =================================================================
   SPIP Hack 2027: Check status page
   Sends the team code + team leader's last name to the SPIP Hack
   Apps Script web app (apps-script/team-status/Code.gs) and shows
   only the payment and selection status it returns.
   ================================================================= */
"use strict";

/* ▼▼▼ ★ EDIT HERE: paste the web app URL from Apps Script (Deploy > Manage deployments).
   It looks like https://script.google.com/macros/s/AKfy.../exec
   While it is empty, the page says the status check opens soon. ▼▼▼ */
const STATUS_API_URL = "https://script.google.com/macros/s/AKfycbzJDckvgqGzzDgHUzsqo-_ZjMltCHBjeRrVWYsNM1W70DrJY2XcrPnsvL89vT14LxXX/exec";

(function () {
  const form = document.getElementById("status-form");
  if (!form) return;
  const codeIn = document.getElementById("st-code");
  const lastIn = document.getElementById("st-last");
  const msg = document.getElementById("status-msg");
  const result = document.getElementById("status-result");
  const btn = form.querySelector("button[type=submit]");

  // Judging starts for every paid team on this date (Bangkok time).
  const JUDGING_STARTS = new Date("2027-02-15T00:00:00+07:00");
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

  const say = (text) => { msg.textContent = text; };

  /** Works out each step's state from the API answer: done, current, upcoming, or no (not selected). */
  function steps(data) {
    const paid = data.paid === true;
    const decided = data.selection === "selected" || data.selection === "not_selected";
    const judging = paid && (decided || Date.now() >= JUDGING_STARTS.getTime());
    const list = [
      { title: "Submitted", state: "done" },
      paid
        ? { title: "Processing payment", state: "done" }
        : { title: "Processing payment", state: "current", note: "We check payment slips every day. You'll get an email once it's confirmed." },
      paid
        ? { title: "Payment confirmed", state: "done", hero: true, note: "Your registration is complete. We've emailed you a confirmation." }
        : { title: "Paid", state: "upcoming" },
      decided
        ? { title: "Judging", state: "done" }
        : judging
          ? { title: "Judging", state: "current", note: "Our judges are reading every idea. Results on 21 February 2027." }
          : { title: "Judging", state: "upcoming", note: paid ? "Starts 15 February 2027." : "" },
    ];
    if (data.selection === "selected") list.push({ title: "Selected", state: "done", note: "Congratulations! Your team is a finalist. Check your email for the next steps." });
    else if (data.selection === "not_selected") list.push({ title: "Not selected", state: "no", note: "Thank you for taking part in the Pre-Hack." });
    else list.push({ title: "Selected / Not selected", state: "upcoming", note: "Announced 21 February 2027." });
    return list;
  }

  function render(data) {
    result.textContent = "";
    steps(data).forEach((st) => {
      const li = document.createElement("li");
      li.className = "track__step is-" + st.state + (st.hero ? " is-hero" : "");
      if (st.state === "current") li.setAttribute("aria-current", "step");
      const node = document.createElement("span");
      node.className = "track__node";
      node.innerHTML = st.state === "done" ? TICK : st.state === "no" ? CROSS : "";
      const title = document.createElement("span");
      title.className = "track__title";
      title.textContent = st.title;
      const sr = document.createElement("span");
      sr.className = "visually-hidden";
      sr.textContent = { done: " (done)", current: " (in progress)", upcoming: " (not yet)", no: "" }[st.state];
      title.appendChild(sr);
      li.append(node, title);
      if (st.note) {
        const note = document.createElement("p");
        note.className = "track__note";
        note.textContent = st.note;
        li.appendChild(note);
      }
      result.appendChild(li);
    });
    result.hidden = false;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const code = codeIn.value.toUpperCase().replace(/[^0-9A-F]/g, "");
    const last = lastIn.value.trim();
    result.hidden = true;
    if (code.length !== 6) { say("Your team code has 6 characters (numbers 0-9 and letters A-F)."); codeIn.focus(); return; }
    if (!/[a-z]{2,}/i.test(last)) { say("Type the team leader's last name in English."); lastIn.focus(); return; }
    if (!STATUS_API_URL) { say("The status check opens soon. Please try again later."); return; }

    btn.disabled = true;
    say("Checking...");
    try {
      const url = STATUS_API_URL + "?code=" + encodeURIComponent(code) + "&last=" + encodeURIComponent(last);
      const res = await fetch(url, { method: "GET", redirect: "follow" });
      const data = await res.json();
      if (!data.ok) {
        say(data.error === "too_many"
          ? "Too many tries for this code. Please wait 10 minutes and try again."
          : "We couldn't find a team with that code and last name. Check your confirmation email and try again.");
        return;
      }
      say("");
      render(data);
    } catch (e) {
      say("Something went wrong. Please check your internet connection and try again.");
    } finally {
      btn.disabled = false;
    }
  });
})();
