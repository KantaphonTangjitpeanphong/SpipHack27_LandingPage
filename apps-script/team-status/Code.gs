/* =================================================================
   SPIP Hack 2027: team codes, auto emails and the status lookup
   -----------------------------------------------------------------
   Lives inside the "SPIP Hack 2027 Pre-Hack Idea Submission Form
   (Responses)" Google Sheet (Extensions > Apps Script).
   Install it while signed in as hackathon@spip.in.th: every email
   is sent from the account that installs it.

   What it does
   1. Form submit: gives the team a 6-character code, writes it in
      "Team ID" on the Pre-Hack Registration tab and emails it to
      the team leader right away.
   2. Finance ticks "Paid" on the Payment tab. The script stamps
      "Verified At" (and "Checked By" if empty).
   3. Every morning at about 8 AM (Bangkok) it emails:
      - "payment confirmed" to teams with Paid ticked and an empty
        "Paid Email Sent", then writes the send time there;
      - the selection result to teams whose "Selection" is set and
        whose "Result Email Sent" is empty, once results are
        released (or straight away for the test teams).
      A team that has not paid never gets an email about payment.
   4. The website's Check status page asks this script (as a web
      app) for a team's status with the team code + the team
      leader's last name. It answers only "paid" and "selection".

   See README.md in this folder for the step-by-step setup.
   ================================================================= */

/* ▼▼▼ ★ SETTINGS: EDIT HERE ▼▼▼ */
const CONFIG = {
  REG_SHEET: "Pre-Hack Registration",
  PAY_SHEET: "Payment",
  SETTINGS_SHEET: "Settings",

  // Code style: "number" = 2-digit team number + 4 random hex (07B4E9 = 7th team),
  // "year" = "27" + 4 random hex, "random" = 6 random hex characters.
  CODE_STYLE: "random",

  SENDER_NAME: "SPIP Hack 2027",
  REPLY_TO: "hackathon@spip.in.th",
  STATUS_URL: "https://hackathon.spip.in.th/status.html",
  INSTAGRAM: "@spip.hack",

  // Wrong code / last-name tries allowed per team code in 10 minutes.
  MAX_TRIES: 8,
};

// Payment tab columns (1 = A). Must match the header row.
const PAY = {
  ID: 1, TEAM: 2, LEADER: 3, EMAIL: 4,
  PAID: 8, CHECKED_BY: 9, VERIFIED_AT: 10, PAID_SENT: 11, NOTES: 12,
  SELECTION: 13, RESULT_SENT: 14,
};
const SELECTED = "Selected";
const NOT_SELECTED = "Not selected";

/* =================================================================
   MENU AND ONE-TIME SETUP
   ================================================================= */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("SPIP Hack")
    .addItem("1. Run setup (once)", "setup")
    .addItem("Send due emails now", "sendDailyEmails")
    .addItem("Give codes to rows without one", "fillMissingCodes")
    .addItem("Resend team code for selected row", "resendCodeForActiveRow")
    .addToUi();
}

/** Adds the Selection columns, the Settings tab and the three triggers. Safe to run again. */
function setup() {
  const ss = SpreadsheetApp.getActive();

  // Payment tab: Selection (dropdown) and Result Email Sent.
  const pay = ss.getSheetByName(CONFIG.PAY_SHEET);
  if (!pay) throw new Error('No "' + CONFIG.PAY_SHEET + '" tab found.');
  pay.getRange(1, PAY.SELECTION, 1, 2).setValues([["Selection", "Result Email Sent"]]).setFontWeight("bold");
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList([SELECTED, NOT_SELECTED], true).setAllowInvalid(false).build();
  pay.getRange(2, PAY.SELECTION, pay.getMaxRows() - 1, 1).setDataValidation(rule);

  // Settings tab.
  let set = ss.getSheetByName(CONFIG.SETTINGS_SHEET);
  if (!set) {
    set = ss.insertSheet(CONFIG.SETTINGS_SHEET);
    set.getRange("A1:C3").setValues([
      ["Setting", "Value", "What it does"],
      ["Results released", false, "Tick when every team should see its selection result (page and email). Until then only the test teams below see theirs."],
      ["Test team IDs", "", "Team codes, separated by commas, that see their selection result straight away (for testing)."],
    ]);
    set.getRange("A1:C1").setFontWeight("bold");
    set.getRange("B2").insertCheckboxes();
    set.setColumnWidth(1, 160); set.setColumnWidth(2, 220); set.setColumnWidth(3, 560);
  }

  // Triggers (removes old copies first so nothing runs twice).
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("onFormSubmitTrigger").forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger("onEditTrigger").forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger("sendDailyEmails").timeBased().everyDays(1).atHour(8).create();

  SpreadsheetApp.getActive().toast("Setup done: Selection columns, Settings tab and triggers are ready.", "SPIP Hack", 8);
}

/* =================================================================
   1. FORM SUBMIT: TEAM CODE + EMAIL
   ================================================================= */
function onFormSubmitTrigger(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.REG_SHEET) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const code = giveCode_(sheet, e.range.getRow());
    if (code) sendCodeEmail_(sheet, e.range.getRow());
  } finally {
    lock.releaseLock();
  }
}

/** Menu: gives a code (and sends the code email) to every response row that has none. */
function fillMissingCodes() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(CONFIG.REG_SHEET);
  const last = sheet.getLastRow();
  let n = 0;
  for (let r = 2; r <= last; r++) {
    if (!String(sheet.getRange(r, 2).getValue()).trim()) continue; // no Timestamp = empty row
    if (giveCode_(sheet, r)) { sendCodeEmail_(sheet, r); n++; }
  }
  SpreadsheetApp.getActive().toast(n + " team(s) got a code.", "SPIP Hack", 6);
}

/** Menu: resends the code email for the row selected on the Pre-Hack Registration tab. */
function resendCodeForActiveRow() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const row = sheet.getActiveRange().getRow();
  if (sheet.getName() !== CONFIG.REG_SHEET || row < 2) {
    SpreadsheetApp.getUi().alert('Select a team\'s row on the "' + CONFIG.REG_SHEET + '" tab first.');
    return;
  }
  giveCode_(sheet, row);
  sendCodeEmail_(sheet, row);
  SpreadsheetApp.getActive().toast("Code email sent again.", "SPIP Hack", 5);
}

/** Writes a new unique code into column A if it is empty. Returns the new code, or "" if it had one. */
function giveCode_(sheet, row) {
  const cell = sheet.getRange(row, 1);
  if (String(cell.getValue()).trim()) return "";
  const used = new Set(sheet.getRange(2, 1, Math.max(sheet.getLastRow() - 1, 1), 1)
    .getValues().map((v) => String(v[0]).trim().toUpperCase()).filter(String));
  let code;
  do { code = makeCode_(used.size + 1); } while (used.has(code));
  cell.setValue(code);
  SpreadsheetApp.flush();
  return code;
}

function makeCode_(teamNumber) {
  const hex = (n) => Array.from({ length: n }, () => "0123456789ABCDEF"[Math.floor(Math.random() * 16)]).join("");
  if (CONFIG.CODE_STYLE === "year") return "27" + hex(4);
  if (CONFIG.CODE_STYLE === "random") return hex(6);
  return String(Math.min(teamNumber, 99)).padStart(2, "0") + hex(4);
}

function sendCodeEmail_(sheet, row) {
  const t = readRegRow_(sheet, row);
  if (!t.email) throw new Error("Row " + row + " has no team leader email.");
  sendMail_(t.email, EMAILS.code, t);
}

/* =================================================================
   2. FINANCE TICKS "PAID": STAMP THE TIME
   ================================================================= */
function onEditTrigger(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.PAY_SHEET || e.range.getColumn() !== PAY.PAID || e.range.getRow() < 2) return;
  const row = e.range.getRow();
  if (e.range.getValue() === true) {
    const at = sheet.getRange(row, PAY.VERIFIED_AT);
    if (!at.getValue()) at.setValue(new Date());
    const by = sheet.getRange(row, PAY.CHECKED_BY);
    const who = e.user && e.user.getEmail ? e.user.getEmail() : "";
    if (!by.getValue() && who) by.setValue(who);
  }
}

/* =================================================================
   3. DAILY 8 AM EMAILS
   ================================================================= */
function sendDailyEmails() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const pay = SpreadsheetApp.getActive().getSheetByName(CONFIG.PAY_SHEET);
    const last = pay.getLastRow();
    if (last < 2) return;
    const rows = pay.getRange(2, 1, last - 1, PAY.RESULT_SENT).getValues();
    const s = readSettings_();
    let sent = 0;
    rows.forEach((v, i) => {
      const r = i + 2;
      const code = String(v[PAY.ID - 1]).trim().toUpperCase();
      const email = String(v[PAY.EMAIL - 1]).trim();
      if (!code || !email) return;
      const t = { code, team: v[PAY.TEAM - 1], leader: v[PAY.LEADER - 1], email };

      // Payment confirmed: only when Paid is ticked. Never a "not paid" email.
      if (v[PAY.PAID - 1] === true && !v[PAY.PAID_SENT - 1]) {
        sendMail_(email, EMAILS.paid, t);
        pay.getRange(r, PAY.PAID_SENT).setValue(new Date());
        SpreadsheetApp.flush(); // written right after each send, so no one gets it twice
        sent++;
      }

      // Selection result: only once results are released (or for a test team).
      const sel = v[PAY.SELECTION - 1];
      if ((sel === SELECTED || sel === NOT_SELECTED) && !v[PAY.RESULT_SENT - 1] && resultsVisible_(code, s)) {
        sendMail_(email, sel === SELECTED ? EMAILS.selected : EMAILS.notSelected, t);
        pay.getRange(r, PAY.RESULT_SENT).setValue(new Date());
        SpreadsheetApp.flush();
        sent++;
      }
    });
    console.log("Daily run: " + sent + " email(s) sent.");
  } finally {
    lock.releaseLock();
  }
}

/* =================================================================
   4. STATUS LOOKUP (web app for the website's Check status page)
   GET ?code=07B4E9&last=Smith  ->  {"ok":true,"paid":true,"selection":"pending"}
   ================================================================= */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const code = String(p.code || "").toUpperCase().replace(/[^0-9A-F]/g, "");
  const last = normName_(p.last);
  if (code.length !== 6 || last.length < 2) return json_({ ok: false, error: "missing" });

  const cache = CacheService.getScriptCache();
  const key = "tries_" + code;
  const tries = Number(cache.get(key) || 0);
  if (tries >= CONFIG.MAX_TRIES) return json_({ ok: false, error: "too_many" });

  const pay = SpreadsheetApp.getActive().getSheetByName(CONFIG.PAY_SHEET);
  const lastRow = pay.getLastRow();
  const rows = lastRow < 2 ? [] : pay.getRange(2, 1, lastRow - 1, PAY.RESULT_SENT).getValues();
  const v = rows.find((r) => String(r[PAY.ID - 1]).trim().toUpperCase() === code);
  const fullName = v ? normName_(v[PAY.LEADER - 1]) : "";

  if (!v || !fullName.endsWith(last)) {
    cache.put(key, String(tries + 1), 600);
    return json_({ ok: false, error: "not_found" });
  }

  const sel = v[PAY.SELECTION - 1];
  let selection = "pending";
  if (resultsVisible_(code, readSettings_())) {
    if (sel === SELECTED) selection = "selected";
    else if (sel === NOT_SELECTED) selection = "not_selected";
  }
  return json_({ ok: true, paid: v[PAY.PAID - 1] === true, selection });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* =================================================================
   HELPERS
   ================================================================= */
/** Lower-case English letters only, so "  Van Der-Berg " and "vanderberg" match. */
function normName_(s) {
  return String(s || "").toLowerCase().replace(/[^a-z]/g, "");
}

function readSettings_() {
  const set = SpreadsheetApp.getActive().getSheetByName(CONFIG.SETTINGS_SHEET);
  if (!set) return { released: false, testIds: [] };
  return {
    released: set.getRange("B2").getValue() === true,
    testIds: String(set.getRange("B3").getValue()).toUpperCase().split(/[\s,]+/).filter(String),
  };
}

function resultsVisible_(code, s) {
  return s.released || s.testIds.indexOf(code) !== -1;
}

/**
 * Reads one response row. The form was edited several times, so some questions appear in
 * more than one column with the same title: take the first column that has a value.
 */
function readRegRow_(sheet, row) {
  const width = sheet.getLastColumn();
  const head = sheet.getRange(1, 1, 1, width).getValues()[0].map((h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const vals = sheet.getRange(row, 1, 1, width).getValues()[0];
  const pick = (...names) => {
    for (const n of names) {
      for (let i = 0; i < head.length; i++) {
        if (head[i] === n && String(vals[i]).trim()) return String(vals[i]).trim();
      }
    }
    return "";
  };
  return {
    code: String(vals[0]).trim(),
    team: pick("teamname"),
    leader: pick("teamleaderfullname"),
    email: pick("teamleadersemailaddress", "emailaddress"),
  };
}

function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/** Fills {team}, {leader}, {code}, {statusUrl} into a template and sends it as a dark SPIP Hack card. */
function sendMail_(to, tpl, t) {
  const fill = (s, html) => String(s || "")
    .replace(/\{team\}/g, html ? esc_(t.team) : t.team)
    .replace(/\{leader\}/g, html ? esc_(t.leader) : t.leader)
    .replace(/\{code\}/g, t.code)
    .replace(/\{statusUrl\}/g, CONFIG.STATUS_URL)
    .replace(/\{instagram\}/g, esc_(CONFIG.INSTAGRAM));
  const C = THEME;
  const codeBlock = tpl.bigCode
    ? '<p style="margin:28px 0 4px;font:700 12px/1.4 Arial,Helvetica,sans-serif;letter-spacing:3px;color:' + C.muted + '">TEAM CODE · รหัสทีม</p>' +
      '<p style="margin:0 0 28px;font:700 56px/1.1 \'Courier New\',Courier,monospace;letter-spacing:10px;color:#ffffff">' + esc_(t.code) + '</p>'
    : '<p style="margin:20px 0 0"><span style="display:inline-block;padding:6px 14px;border:1px solid ' + C.line + ';border-radius:999px;font:700 14px/1.4 \'Courier New\',Courier,monospace;letter-spacing:3px;color:#ffffff">TEAM ' + esc_(t.code) + '</span></p>';
  const body = (s) => '<div style="font:16px/1.65 Arial,Helvetica,sans-serif;color:' + C.text + '">' +
    fill(s, true).replace(/<a /g, '<a style="color:' + C.link + '" ') + '</div>';
  const html =
    '<div style="margin:0;padding:24px 12px;background:' + C.page + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background:' + C.card + ';border-radius:14px;border-collapse:separate">' +
    '<tr><td style="padding:0"><div style="height:8px;border-radius:14px 14px 0 0;background:' + C.g3 + ';background-image:' + C.gradient + '"></div></td></tr>' +
    '<tr><td style="padding:36px 40px 40px">' +
    '<img src="cid:spiplogo" width="220" alt="SPIP Hack 2027" style="display:block;width:220px;max-width:70%;height:auto;border:0">' +
    '<div style="height:4px;width:96px;margin:28px 0 24px;border-radius:2px;background:' + C.g3 + ';background-image:' + C.gradient + '"></div>' +
    '<h1 style="margin:0;font:700 32px/1.2 Arial,Helvetica,sans-serif;color:#ffffff">' + fill(tpl.title, true) + '</h1>' +
    '<p style="margin:6px 0 0;font:400 18px/1.4 Arial,Helvetica,sans-serif;color:' + C.muted + '">' + fill(tpl.titleTh, true) + '</p>' +
    codeBlock +
    body(tpl.en) +
    '<div style="height:1px;margin:28px 0;background:' + C.line + '"></div>' +
    body(tpl.th) +
    '<div style="height:1px;margin:32px 0 20px;background:' + C.line + '"></div>' +
    '<p style="margin:0;font:13px/1.6 Arial,Helvetica,sans-serif;color:' + C.muted + '">SPIP Hack 2027 · Satit Prasarnmit International Programme<br>' +
    '<a href="mailto:hackathon@spip.in.th" style="color:' + C.link + '">hackathon@spip.in.th</a> · Instagram ' + esc_(CONFIG.INSTAGRAM) + '</p>' +
    '</td></tr></table></div>';
  MailApp.sendEmail({
    to,
    subject: fill(tpl.subject, false),
    htmlBody: html,
    inlineImages: { spiplogo: logoBlob_() },
    name: CONFIG.SENDER_NAME,
    replyTo: CONFIG.REPLY_TO,
  });
}

/* Colours from the website. Gmail shows the gradient; email apps that can't fall back to the red. */
const THEME = {
  page: "#0A0A10", card: "#0B0A0E", text: "#D6D1DA", muted: "#8B8790", line: "#2A2730", link: "#2EE6C8",
  g3: "#E04F6A",
  gradient: "linear-gradient(90deg,#5A5FA8 0%,#B54F9A 35%,#E04F6A 70%,#EC7A3C 100%)",
};

/** SPIP Hack logo (PNG, 600 px wide), sent inside each email so it shows without loading anything. */
function logoBlob_() {
  return Utilities.newBlob(Utilities.base64Decode(LOGO_PNG_BASE64), "image/png", "spip-hack-logo.png");
}

/* ▼▼▼ ★ EMAIL WORDING: EDIT HERE ▼▼▼
   {leader} team leader's name, {team} team name, {code} team code, {statusUrl} status page.
   title / titleTh: the big heading. bigCode: true shows the team code in large type under the heading.
   Each email has an English part (en) and a Thai part (th), sent together in one email. */
const EMAILS = {
  code: {
    subject: "SPIP Hack 2027: your team code {code} | รหัสทีมของคุณ",
    title: "Your team code",
    titleTh: "รหัสทีมของคุณ",
    bigCode: true,
    en:
      "<p>Hi {leader},</p>" +
      "<p>Thank you for submitting team <b>{team}</b>'s Pre-Hack idea to SPIP Hack 2027. Your team code is shown above. Please keep it safe.</p>" +
      "<p>To check your team's payment and selection status, go to " +
      '<a href="{statusUrl}">{statusUrl}</a> and enter this code with the team leader\'s last name (in English).</p>' +
      "<p>We will check your payment slip and email you once your payment is confirmed.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอบคุณที่ส่งไอเดียรอบ Pre-Hack ของทีม <b>{team}</b> เข้าร่วม SPIP Hack 2027 รหัสทีมของคุณแสดงอยู่ด้านบน กรุณาเก็บรหัสนี้ไว้</p>" +
      "<p>หากต้องการตรวจสอบสถานะการชำระเงินและผลการคัดเลือก ให้เข้าไปที่ " +
      '<a href="{statusUrl}">{statusUrl}</a> แล้วกรอกรหัสนี้พร้อมนามสกุลของหัวหน้าทีม (ภาษาอังกฤษ)</p>' +
      "<p>ทีมงานจะตรวจสอบสลิปการโอนเงิน และแจ้งให้ทราบทางอีเมลเมื่อยืนยันการชำระเงินแล้ว</p>",
  },
  paid: {
    subject: "SPIP Hack 2027: payment confirmed for {team} | ยืนยันการชำระเงิน",
    title: "Payment confirmed",
    titleTh: "ยืนยันการชำระเงินแล้ว",
    bigCode: false,
    en:
      "<p>Hi {leader},</p>" +
      "<p>We have received team <b>{team}</b>'s registration fee. Your Pre-Hack registration is now complete.</p>" +
      "<p>Pre-Hack ideas are judged from 15 to 21 February 2027, and the 15 finalist teams are announced on 21 February. " +
      'You can check your status any time at <a href="{statusUrl}">{statusUrl}</a> with team code <b>{code}</b>.</p>',
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ทีมงานได้รับค่าสมัครของทีม <b>{team}</b> เรียบร้อยแล้ว การลงทะเบียนรอบ Pre-Hack ของทีมเสร็จสมบูรณ์</p>" +
      "<p>การตัดสินรอบ Pre-Hack จะมีขึ้นระหว่างวันที่ 15 ถึง 21 กุมภาพันธ์ 2570 และจะประกาศ 15 ทีมที่ผ่านเข้ารอบสุดท้ายในวันที่ 21 กุมภาพันธ์ " +
      'ตรวจสอบสถานะได้ตลอดเวลาที่ <a href="{statusUrl}">{statusUrl}</a> ด้วยรหัสทีม <b>{code}</b></p>',
  },
  selected: {
    subject: "SPIP Hack 2027: {team} is a finalist! | ทีมของคุณผ่านเข้ารอบสุดท้าย",
    title: "You're a finalist!",
    titleTh: "ทีมของคุณผ่านเข้ารอบสุดท้าย",
    bigCode: false,
    en:
      "<p>Hi {leader},</p>" +
      "<p>Congratulations! Team <b>{team}</b> has been selected as one of the 15 finalist teams of SPIP Hack 2027.</p>" +
      "<p>The Final takes place on-site at SPIP on 13 and 14 March 2027. We will email you the details of the finalist briefing soon.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอแสดงความยินดี! ทีม <b>{team}</b> ได้รับการคัดเลือกเป็น 1 ใน 15 ทีมที่ผ่านเข้ารอบสุดท้ายของ SPIP Hack 2027</p>" +
      "<p>รอบสุดท้ายจะจัดขึ้นที่ SPIP ในวันที่ 13 และ 14 มีนาคม 2570 ทีมงานจะแจ้งรายละเอียดการประชุมชี้แจงสำหรับทีมที่เข้ารอบทางอีเมลเร็ว ๆ นี้</p>",
  },
  notSelected: {
    subject: "SPIP Hack 2027: Pre-Hack result for {team} | ผลการคัดเลือกรอบ Pre-Hack",
    title: "Your Pre-Hack result",
    titleTh: "ผลการคัดเลือกรอบ Pre-Hack",
    bigCode: false,
    en:
      "<p>Hi {leader},</p>" +
      "<p>Thank you for taking part in the SPIP Hack 2027 Pre-Hack. After careful judging, team <b>{team}</b> was not selected for the Final this time.</p>" +
      "<p>We really enjoyed reading your idea, and we hope to see your team again. Follow {instagram} for future events.</p>",
    th:
      "<p>สวัสดี {leader}</p>" +
      "<p>ขอบคุณที่เข้าร่วมรอบ Pre-Hack ของ SPIP Hack 2027 หลังจากการพิจารณาอย่างรอบคอบ ทีม <b>{team}</b> ไม่ได้รับการคัดเลือกเข้ารอบสุดท้ายในครั้งนี้</p>" +
      "<p>ทีมงานชื่นชมไอเดียของทีมคุณ และหวังว่าจะได้พบกันอีกครั้ง ติดตามกิจกรรมต่อไปได้ที่ {instagram}</p>",
  },
};

/* Logo image data (do not edit). */
const LOGO_PNG_BASE64 =
  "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";
