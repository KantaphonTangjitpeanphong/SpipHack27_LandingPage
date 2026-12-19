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
const STATUS_API_URL = "https://script.google.com/macros/s/AKfycbz7peBZvc4Mq1KZw84i5A4TTM1PT4RrSqNeLM4-ALEA-GdxZPNx5oagY5HQ0r29Yda1rg/exec";

(function () {
  const form = document.getElementById("status-form");
  if (!form) return;
  const codeIn = document.getElementById("st-code");
  const lastIn = document.getElementById("st-last");
  const msg = document.getElementById("status-msg");
  const result = document.getElementById("status-result");
  const paidOut = document.getElementById("st-paid");
  const selOut = document.getElementById("st-sel");
  const btn = form.querySelector("button[type=submit]");

  const say = (text) => { msg.textContent = text; };
  const show = (el, cls, title, note) => {
    el.className = cls;
    el.textContent = title;
    if (note) { const s = document.createElement("small"); s.textContent = note; el.appendChild(s); }
  };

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
      if (data.paid) show(paidOut, "is-yes", "Confirmed", "We have received your registration fee.");
      else show(paidOut, "is-wait", "Being checked", "We check payment slips every day. You'll get an email once it's confirmed.");
      if (data.selection === "selected") show(selOut, "is-yes", "Finalist!", "Congratulations! Check your email for the next steps.");
      else if (data.selection === "not_selected") show(selOut, "is-no", "Not selected", "Thank you for taking part in the Pre-Hack.");
      else show(selOut, "is-wait", "Pending", "Results are announced on 21 February 2027.");
      say("");
      result.hidden = false;
    } catch (e) {
      say("Something went wrong. Please check your internet connection and try again.");
    } finally {
      btn.disabled = false;
    }
  });
})();
